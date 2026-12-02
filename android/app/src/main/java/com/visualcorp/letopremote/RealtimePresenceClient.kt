package com.visualcorp.letopremote

import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

enum class RealtimeConnectionState {
    DISCONNECTED,
    CONNECTING,
    CONNECTED,
    ERROR
}

class RealtimePresenceClient(
    private val configStore: ConfigStore,
    private val listener: Listener
) {
    interface Listener {
        fun onConnectionStateChanged(state: RealtimeConnectionState, detail: String)
        fun onPrintersUpdated(printers: List<PrinterNode>)
        fun onAckReceived(ack: AckEvent)
        fun onAlertReceived(alert: WatchdogAlert)
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val scheduler = Executors.newSingleThreadScheduledExecutor()
    private val refCounter = AtomicInteger(1)

    private val okHttpClient = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .writeTimeout(10, TimeUnit.SECONDS)
        .pingInterval(20, TimeUnit.SECONDS)
        .build()

    private val lock = Any()
    private data class PresenceNodeKey(
        val presenceKey: String,
        val targetKey: String
    )

    private val presencesByKey = LinkedHashMap<PresenceNodeKey, PrinterNode>()

    private var webSocket: WebSocket? = null
    private var heartbeatFuture: ScheduledFuture<*>? = null
    private var reconnectFuture: ScheduledFuture<*>? = null
    private var shouldReconnect = false
    private var reconnectAttempt = 0
    private var activeTopic: String = ""
    private var joinRef: String = ""
    private var connectionToken: Int = 0
    private var currentState: RealtimeConnectionState = RealtimeConnectionState.DISCONNECTED
    private var lastImmediateReconnectMs: Long = 0L
    private var authRequestInFlight = false
    private var authRefreshFuture: ScheduledFuture<*>? = null
    private var lastControllerPresenceFingerprint = ""
    private var lastDeviceHeartbeatElapsedMs: Long = 0L

    fun updateControllerPresence() {
        synchronized(lock) {
            val ws = webSocket ?: return
            if (currentState != RealtimeConnectionState.CONNECTED) return
            trackControllerPresenceLocked(ws)
        }
    }

    fun connect() {
        synchronized(lock) {
            if (scheduler.isShutdown) return
            shouldReconnect = true
            reconnectAttempt = 0
            lastControllerPresenceFingerprint = ""
            cancelTimersLocked()
            closeSocketLocked(cancelImmediately = false)
            when {
                configStore.hasPendingEnrollment() -> startEnrollmentLocked()
                !configStore.isPaired() -> disconnectLocked("Empareja este teléfono con un código vigente de la sucursal.")
                else -> ensureSessionAndConnectLocked()
            }
        }
    }

    /**
     * Reconecta de inmediato al detectar cambio de red (Wi-Fi <-> 4G) o recuperación de cobertura,
     * evitando esperar el temporizador de backoff de hasta 30 s.
     */
    fun reconnectImmediately(force: Boolean = false, reason: String = "Red disponible. Reconectando…") {
        val now = SystemClock.elapsedRealtime()
        synchronized(lock) {
            if (!shouldReconnect || scheduler.isShutdown) return
            if (!force && currentState == RealtimeConnectionState.CONNECTED && webSocket != null) {
                return
            }
            if (now - lastImmediateReconnectMs < NETWORK_RECONNECT_DEBOUNCE_MS) {
                return
            }
            lastImmediateReconnectMs = now
            reconnectAttempt = 0
            cancelTimersLocked()
            closeSocketLocked(cancelImmediately = true)
            notifyState(RealtimeConnectionState.CONNECTING, reason)
            when {
                configStore.hasPendingEnrollment() -> startEnrollmentLocked()
                configStore.isPaired() -> ensureSessionAndConnectLocked()
                else -> notifyState(RealtimeConnectionState.DISCONNECTED, "Empareja este teléfono con un código vigente de la sucursal.")
            }
        }
    }

    fun disconnect() {
        synchronized(lock) {
            shouldReconnect = false
            disconnectLocked("Desconectado.")
        }
    }

    private fun disconnectLocked(reason: String) {
        connectionToken += 1
        cancelTimersLocked()
        closeSocketLocked(cancelImmediately = false)
        presencesByKey.clear()
        lastControllerPresenceFingerprint = ""
        notifyState(RealtimeConnectionState.DISCONNECTED, reason)
    }

    private fun startEnrollmentLocked() {
        if (authRequestInFlight) return
        authRequestInFlight = true
        notifyState(RealtimeConnectionState.CONNECTING, "Autorizando este teléfono para la sucursal…")
        DeviceEnrollmentClient.enroll(configStore) { ok, detail ->
            mainHandler.post {
                synchronized(lock) {
                    authRequestInFlight = false
                    if (!shouldReconnect) return@synchronized
                    if (ok && configStore.isPaired()) {
                        notifyState(RealtimeConnectionState.CONNECTING, detail)
                        ensureSessionAndConnectLocked()
                    } else {
                        notifyState(RealtimeConnectionState.ERROR, detail)
                    }
                }
            }
        }
    }

    private fun ensureSessionAndConnectLocked() {
        if (!shouldReconnect || scheduler.isShutdown || authRequestInFlight) return
        if (!configStore.isPaired()) {
            notifyState(RealtimeConnectionState.ERROR, "La autorización no está completa. Vuelve a emparejar el teléfono.")
            return
        }
        if (configStore.accessTokenExpiresAt <= System.currentTimeMillis() + TOKEN_REFRESH_MARGIN_MS) {
            authRequestInFlight = true
            DeviceEnrollmentClient.refresh(configStore) { ok, detail ->
                mainHandler.post {
                    synchronized(lock) {
                        authRequestInFlight = false
                        if (!shouldReconnect) return@synchronized
                        if (!ok) {
                            notifyState(RealtimeConnectionState.ERROR, detail)
                            scheduleReconnect(connectionToken)
                        } else {
                            openSocketLocked()
                        }
                    }
                }
            }
            return
        }
        openSocketLocked()
    }

    fun shutdown() {
        disconnect()
        mainHandler.removeCallbacksAndMessages(null)
        scheduler.shutdownNow()
        okHttpClient.dispatcher.executorService.shutdown()
        okHttpClient.connectionPool.evictAll()
    }

    private fun openSocketLocked() {
        val token = ++connectionToken
        val organizationId = configStore.organizationId
        val branchId = configStore.branchId
        val supabaseUrl = configStore.supabaseUrl
        val supabaseKey = configStore.supabaseKey
        val accessToken = configStore.accessToken
        activeTopic = "realtime:printer-control:$organizationId:$branchId"
        val wsUrl = buildWebSocketUrl(supabaseUrl, supabaseKey)
        if (wsUrl == null) {
            notifyState(RealtimeConnectionState.ERROR, "URL de Supabase inválida para WebSocket.")
            return
        }

        notifyState(RealtimeConnectionState.CONNECTING, "Conectando al canal privado de la sucursal…")

        val request = Request.Builder()
            .url(wsUrl)
            .build()

        webSocket = okHttpClient.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(ws: WebSocket, response: Response) {
                synchronized(lock) {
                    if (token != connectionToken) {
                        ws.close(1000, "stale")
                        return
                    }
                    reconnectAttempt = 0
                    sendJoinLocked(ws, accessToken)
                    startHeartbeatLocked(token)
                }
            }

            override fun onMessage(ws: WebSocket, text: String) {
                handleIncomingMessage(token, text)
            }

            override fun onClosing(ws: WebSocket, code: Int, reason: String) {
                ws.close(code, reason)
            }

            override fun onClosed(ws: WebSocket, code: Int, reason: String) {
                handleDisconnect(token, "Conexión cerrada ($code).")
            }

            override fun onFailure(ws: WebSocket, t: Throwable, response: Response?) {
                val detail = t.message ?: t.javaClass.simpleName
                handleDisconnect(token, "Conexión perdida: $detail")
            }
        })
    }

    private fun sendJoinLocked(ws: WebSocket, accessToken: String) {
        val ref = refCounter.getAndIncrement().toString()
        joinRef = ref

        val presenceCfg = JSONObject().apply {
            put("key", "android-${configStore.deviceId}")
        }
        val broadcastCfg = JSONObject().apply {
            put("self", false)
            put("ack", false)
        }
        val configObj = JSONObject().apply {
            put("broadcast", broadcastCfg)
            put("presence", presenceCfg)
            put("private", true)
        }
        val payloadObj = JSONObject().apply {
            put("config", configObj)
            put("access_token", accessToken)
        }
        val joinMsg = JSONObject().apply {
            put("topic", activeTopic)
            put("event", "phx_join")
            put("payload", payloadObj)
            put("ref", ref)
            put("join_ref", ref)
        }
        ws.send(joinMsg.toString())
    }

    private fun trackControllerPresenceLocked(ws: WebSocket) {
        val selected = configStore.selectedPrinter()
        val controllerId = configStore.deviceId
        val controllerName = listOfNotNull(Build.MANUFACTURER, Build.MODEL)
            .map { it.trim() }
            .filter { it.isNotBlank() }
            .distinct()
            .joinToString(" ")
            .ifBlank { "Android" }
        val metadata = JSONObject().apply {
            put("role", "controller")
            put("clientType", "android")
            put("deviceId", controllerId)
            put("controllerDeviceId", controllerId)
            put("deviceName", controllerName)
            put("machineName", controllerName)
            put("branchId", configStore.branchId)
            if (!selected?.printerId.isNullOrBlank()) put("selectedPrinterId", selected?.printerId)
            if (!selected?.deviceId.isNullOrBlank()) put("selectedBridgeDeviceId", selected?.deviceId)
        }
        val fingerprint = metadata.toString()
        if (fingerprint == lastControllerPresenceFingerprint) return

        if (lastControllerPresenceFingerprint.isNotBlank()) {
            val untrack = JSONObject().apply {
                put("topic", activeTopic)
                put("event", "presence")
                put("payload", JSONObject().put("event", "untrack").put("payload", JSONObject()))
                put("ref", refCounter.getAndIncrement().toString())
                put("join_ref", joinRef)
            }
            ws.send(untrack.toString())
        }

        val track = JSONObject().apply {
            put("topic", activeTopic)
            put("event", "presence")
            put("payload", JSONObject().put("event", "track").put("payload", metadata))
            put("ref", refCounter.getAndIncrement().toString())
            put("join_ref", joinRef)
        }
        if (ws.send(track.toString())) lastControllerPresenceFingerprint = fingerprint
    }

    private fun refreshRealtimeAuthLocked(token: Int) {
        if (authRequestInFlight || !shouldReconnect || token != connectionToken) return
        authRequestInFlight = true
        DeviceEnrollmentClient.refresh(configStore) { ok, detail ->
            mainHandler.post {
                synchronized(lock) {
                    authRequestInFlight = false
                    if (!shouldReconnect || token != connectionToken) return@synchronized
                    if (!ok) {
                        notifyState(RealtimeConnectionState.ERROR, detail)
                        if (configStore.accessTokenExpiresAt <= System.currentTimeMillis()) {
                            closeSocketLocked(cancelImmediately = true)
                            scheduleReconnect(token)
                        } else {
                            scheduleAuthRefreshLocked(token, AUTH_REFRESH_RETRY_MS)
                        }
                        return@synchronized
                    }

                    val ws = webSocket ?: return@synchronized
                    val update = JSONObject().apply {
                        put("topic", activeTopic)
                        put("event", "access_token")
                        put("payload", JSONObject().put("access_token", configStore.accessToken))
                        put("ref", refCounter.getAndIncrement().toString())
                        put("join_ref", joinRef)
                    }
                    ws.send(update.toString())
                    scheduleAuthRefreshLocked(token)
                }
            }
        }
    }

    private fun scheduleAuthRefreshLocked(token: Int, delayMs: Long? = null) {
        authRefreshFuture?.cancel(false)
        if (scheduler.isShutdown) return
        val untilExpiry = (configStore.accessTokenExpiresAt - System.currentTimeMillis() - TOKEN_REFRESH_MARGIN_MS)
            .coerceAtLeast(1000L)
        authRefreshFuture = try {
            scheduler.schedule(
                { synchronized(lock) { refreshRealtimeAuthLocked(token) } },
                delayMs ?: untilExpiry,
                TimeUnit.MILLISECONDS
            )
        } catch (_: RejectedExecutionException) {
            null
        }
    }

    private fun startHeartbeatLocked(token: Int) {
        heartbeatFuture?.cancel(false)
        if (scheduler.isShutdown) return
        heartbeatFuture = try {
            scheduler.scheduleAtFixedRate({
                synchronized(lock) {
                    if (token != connectionToken) return@synchronized
                    val ws = webSocket ?: return@synchronized
                    val hb = JSONObject().apply {
                        put("topic", "phoenix")
                        put("event", "heartbeat")
                        put("payload", JSONObject())
                        put("ref", refCounter.getAndIncrement().toString())
                    }
                    ws.send(hb.toString())
                    if (currentState == RealtimeConnectionState.CONNECTED) {
                        val now = SystemClock.elapsedRealtime()
                        if (now - lastDeviceHeartbeatElapsedMs >= DEVICE_HEARTBEAT_INTERVAL_MS) {
                            lastDeviceHeartbeatElapsedMs = now
                            SupabaseBroadcaster.sendHeartbeatBestEffort(configStore)
                        }
                    }
                }
            }, HEARTBEAT_INTERVAL_SEC, HEARTBEAT_INTERVAL_SEC, TimeUnit.SECONDS)
        } catch (_: RejectedExecutionException) {
            null
        }
    }

    private fun handleIncomingMessage(token: Int, rawText: String) {
        val json = try {
            JSONObject(rawText)
        } catch (_: Exception) {
            return
        }

        val event = json.safeString("event")
        val topic = json.safeString("topic")
        val ref = json.safeString("ref")
        val payload = json.optJSONObject("payload")

        synchronized(lock) {
            if (token != connectionToken) return
        }

        when (event) {
            "phx_reply" -> {
                if (topic == activeTopic && ref == joinRef) {
                    val status = payload?.safeString("status").orEmpty()
                    if (status.equals("ok", ignoreCase = true)) {
                        val ws = synchronized(lock) { webSocket }
                        if (ws != null) {
                            synchronized(lock) {
                                if (token == connectionToken) {
                                    trackControllerPresenceLocked(ws)
                                    scheduleAuthRefreshLocked(token)
                                }
                            }
                        }
                        notifyState(
                            RealtimeConnectionState.CONNECTED,
                            "En vivo en canal privado de la sucursal."
                        )
                        synchronized(lock) {
                            lastDeviceHeartbeatElapsedMs = SystemClock.elapsedRealtime()
                        }
                        SupabaseBroadcaster.sendHeartbeatBestEffort(configStore)
                    } else {
                        notifyState(
                            RealtimeConnectionState.ERROR,
                            "Error al suscribirse al canal ($status). Reintentando…"
                        )
                        scheduleReconnect(token)
                    }
                }
            }

            "presence_state" -> {
                if (payload != null) {
                    applyPresenceState(token, payload)
                }
            }

            "presence_diff" -> {
                if (payload != null) {
                    applyPresenceDiff(token, payload)
                }
            }

            "broadcast" -> {
                if (payload != null) {
                    handleBroadcastPayload(payload)
                }
            }

            "phx_error", "phx_close" -> {
                if (topic == activeTopic) {
                    handleDisconnect(token, "Canal Realtime cerrado ($event). Reconectando…")
                }
            }
        }
    }

    private fun applyPresenceState(token: Int, stateObj: JSONObject) {
        val snapshot: List<PrinterNode>
        synchronized(lock) {
            if (token != connectionToken) return
            presencesByKey.clear()
            val keys = stateObj.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                val entry = stateObj.optJSONObject(key) ?: continue
                val meta = extractLatestMeta(entry) ?: continue
                replacePresenceNodesLocked(key, meta)
            }
            snapshot = sortedPrintersLocked()
        }
        configStore.saveCachedPrinters(snapshot)
        mainHandler.post {
            listener.onPrintersUpdated(snapshot)
            updateControllerPresence()
        }
    }

    private fun applyPresenceDiff(token: Int, diffObj: JSONObject) {
        val snapshot: List<PrinterNode>
        synchronized(lock) {
            if (token != connectionToken) return
            val leaves = diffObj.optJSONObject("leaves")
            val joins = diffObj.optJSONObject("joins")

            if (leaves != null) {
                val leaveKeys = leaves.keys()
                while (leaveKeys.hasNext()) {
                    val key = leaveKeys.next()
                    if (joins == null || !joins.has(key)) {
                        removePresenceNodesLocked(key)
                    }
                }
            }

            if (joins != null) {
                val joinKeys = joins.keys()
                while (joinKeys.hasNext()) {
                    val key = joinKeys.next()
                    removePresenceNodesLocked(key)
                    val entry = joins.optJSONObject(key) ?: continue
                    val meta = extractLatestMeta(entry) ?: continue
                    replacePresenceNodesLocked(key, meta)
                }
            }
            snapshot = sortedPrintersLocked()
        }
        if (snapshot.isNotEmpty()) {
            configStore.saveCachedPrinters(snapshot)
        }
        mainHandler.post {
            listener.onPrintersUpdated(snapshot)
            updateControllerPresence()
        }
    }

    private fun extractLatestMeta(entry: JSONObject): JSONObject? {
        val metas = entry.optJSONArray("metas") ?: return null
        if (metas.length() == 0) return null
        return metas.optJSONObject(metas.length() - 1) ?: metas.optJSONObject(0)
    }

    /**
     * A bridge can publish one presence containing multiple printer targets. Keep each target
     * as its own selectable PrinterNode, while retaining the Phoenix presence key on every node
     * so a later update or leave from that bridge replaces/removes the complete target set.
     */
    private fun replacePresenceNodesLocked(presenceKey: String, meta: JSONObject) {
        removePresenceNodesLocked(presenceKey)

        if (meta.has("targets") && !meta.isNull("targets")) {
            val targets = meta.optJSONArray("targets") ?: return
            for (index in 0 until targets.length()) {
                val targetMeta = targets.optJSONObject(index) ?: continue
                val mergedMeta = JSONObject(targetMeta.toString())

                // These identify the bridge/scope and may be shared at the root when omitted
                // from a target. Printer/profile/action fields remain target-specific.
                for (field in listOf("branchId", "deviceId", "machineName", "appVersion", "updatedAt")) {
                    if (mergedMeta.safeString(field).isBlank()) {
                        val sharedValue = meta.safeString(field)
                        if (sharedValue.isNotBlank()) mergedMeta.put(field, sharedValue)
                    }
                }
                if (!mergedMeta.has("customMacros") && !mergedMeta.has("macros")) {
                    val rootMacros = meta.optJSONArray("customMacros") ?: meta.optJSONArray("macros")
                    if (rootMacros != null) mergedMeta.put("macros", rootMacros)
                }
                if (!mergedMeta.has("macroSequences") && !mergedMeta.has("sequences")) {
                    val rootSequences = meta.optJSONArray("macroSequences") ?: meta.optJSONArray("sequences")
                    if (rootSequences != null) mergedMeta.put("sequences", rootSequences)
                }

                addPresenceNodeLocked(presenceKey, mergedMeta, multiTarget = true)
            }
            return
        }

        addPresenceNodeLocked(presenceKey, meta, multiTarget = false)
    }

    private fun addPresenceNodeLocked(presenceKey: String, meta: JSONObject, multiTarget: Boolean) {
        val node = PrinterNode.fromPresenceMeta(presenceKey, meta, online = true) ?: return
        if (node.branchId.isNotBlank() && node.branchId != configStore.branchId) return

        val targetKey = if (multiTarget) node.targetId.ifBlank { node.printerId } else ""
        presencesByKey[PresenceNodeKey(presenceKey = presenceKey, targetKey = targetKey)] = node
    }

    private fun removePresenceNodesLocked(presenceKey: String) {
        val staleKeys = presencesByKey.keys.filter { it.presenceKey == presenceKey }
        staleKeys.forEach { presencesByKey.remove(it) }
    }

    private fun handleBroadcastPayload(payload: JSONObject) {
        val innerEvent = payload.safeString("event")
        when {
            innerEvent.equals("ack", ignoreCase = true) -> {
                val ackPayload = payload.optJSONObject("payload") ?: payload
                val ack = AckEvent.fromJson(ackPayload)
                mainHandler.post { listener.onAckReceived(ack) }
            }
            innerEvent.equals("screenshot", ignoreCase = true) -> {
                val shotPayload = payload.optJSONObject("payload") ?: payload
                val ack = AckEvent.fromJson(shotPayload).copy(
                    action = shotPayload.safeString("action").ifBlank { "capture_screenshot" },
                    ok = true,
                    message = shotPayload.safeString("message").ifBlank { "Captura recibida." }
                )
                if (ack.screenshotDataUrl.isNotBlank()) {
                    mainHandler.post { listener.onAckReceived(ack) }
                }
            }
            innerEvent.equals("alert", ignoreCase = true) ||
                innerEvent.equals("watchdog_alert", ignoreCase = true) -> {
                val alertPayload = payload.optJSONObject("payload") ?: payload
                val alert = WatchdogAlert.fromJson(alertPayload)
                if (alert != null) {
                    mainHandler.post { listener.onAlertReceived(alert) }
                }
            }
        }
    }

    private fun handleDisconnect(token: Int, reason: String) {
        val willReconnect: Boolean
        synchronized(lock) {
            if (token != connectionToken) return
            heartbeatFuture?.cancel(false)
            heartbeatFuture = null
            webSocket = null
            willReconnect = shouldReconnect
        }
        if (willReconnect) {
            notifyState(RealtimeConnectionState.ERROR, reason)
            scheduleReconnect(token)
        } else {
            notifyState(RealtimeConnectionState.DISCONNECTED, reason)
        }
    }

    private fun scheduleReconnect(token: Int) {
        synchronized(lock) {
            if (!shouldReconnect || token != connectionToken || scheduler.isShutdown) return
            reconnectFuture?.cancel(false)
            val delayMs = calculateBackoffMs(reconnectAttempt)
            reconnectAttempt = (reconnectAttempt + 1).coerceAtMost(8)

            reconnectFuture = try {
                scheduler.schedule({
                    synchronized(lock) {
                        if (!shouldReconnect || token != connectionToken || scheduler.isShutdown) return@synchronized
                        closeSocketLocked(cancelImmediately = true)
                        when {
                            configStore.hasPendingEnrollment() -> startEnrollmentLocked()
                            configStore.isPaired() -> ensureSessionAndConnectLocked()
                            else -> notifyState(RealtimeConnectionState.DISCONNECTED, "Vuelve a emparejar el teléfono para conectar.")
                        }
                    }
                }, delayMs, TimeUnit.MILLISECONDS)
            } catch (_: RejectedExecutionException) {
                null
            }
        }
    }

    private fun calculateBackoffMs(attempt: Int): Long {
        val factor = 1L shl attempt.coerceIn(0, 5)
        return (BASE_RECONNECT_MS * factor).coerceAtMost(MAX_RECONNECT_MS)
    }

    private fun sortedPrintersLocked(): List<PrinterNode> {
        return presencesByKey.values.sortedWith(
            compareByDescending<PrinterNode> { it.appRunning }
                .thenBy { it.printerName.lowercase() }
        )
    }

    private fun cancelTimersLocked() {
        heartbeatFuture?.cancel(false)
        heartbeatFuture = null
        reconnectFuture?.cancel(false)
        reconnectFuture = null
        authRefreshFuture?.cancel(false)
        authRefreshFuture = null
    }

    private fun closeSocketLocked(cancelImmediately: Boolean = false) {
        val ws = webSocket
        webSocket = null
        if (ws != null) {
            try {
                if (cancelImmediately) {
                    ws.cancel()
                } else {
                    ws.close(1000, "reconnect")
                }
            } catch (_: Exception) {
            }
        }
    }

    private fun notifyState(state: RealtimeConnectionState, detail: String) {
        synchronized(lock) {
            currentState = state
        }
        mainHandler.post { listener.onConnectionStateChanged(state, detail) }
    }

    private fun buildWebSocketUrl(supabaseUrl: String, supabaseKey: String): String? {
        val cleaned = supabaseUrl.trim().trimEnd('/')
        val wsBase = when {
            cleaned.startsWith("https://", ignoreCase = true) ->
                "wss://" + cleaned.substring(8)
            cleaned.startsWith("http://", ignoreCase = true) ->
                "ws://" + cleaned.substring(7)
            else -> return null
        }
        val encodedKey = Uri.encode(supabaseKey)
        return "$wsBase/realtime/v1/websocket?apikey=$encodedKey&vsn=1.0.0"
    }

    companion object {
        private const val HEARTBEAT_INTERVAL_SEC = 25L
        private const val DEVICE_HEARTBEAT_INTERVAL_MS = 60_000L
        private const val BASE_RECONNECT_MS = 1500L
        private const val MAX_RECONNECT_MS = 30000L
        private const val NETWORK_RECONNECT_DEBOUNCE_MS = 400L
        private const val TOKEN_REFRESH_MARGIN_MS = 60_000L
        private const val AUTH_REFRESH_RETRY_MS = 15_000L
    }
}

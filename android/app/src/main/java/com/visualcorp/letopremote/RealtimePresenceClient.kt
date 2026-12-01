package com.visualcorp.letopremote

import android.net.Uri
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
    private val presencesByKey = LinkedHashMap<String, PrinterNode>()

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

    fun connect() {
        val pairCode = configStore.pairCode
        val supabaseUrl = configStore.supabaseUrl
        val supabaseKey = configStore.supabaseKey

        if (pairCode.isEmpty() || supabaseUrl.isEmpty() || supabaseKey.isEmpty()) {
            disconnect()
            notifyState(RealtimeConnectionState.DISCONNECTED, "Falta configurar clave rápida.")
            return
        }

        synchronized(lock) {
            if (scheduler.isShutdown) return
            shouldReconnect = true
            reconnectAttempt = 0
            cancelTimersLocked()
            closeSocketLocked(cancelImmediately = false)
            openSocketLocked(pairCode, supabaseUrl, supabaseKey)
        }
    }

    /**
     * Reconecta de inmediato al detectar cambio de red (Wi-Fi <-> 4G) o recuperación de cobertura,
     * evitando esperar el temporizador de backoff de hasta 30 s.
     */
    fun reconnectImmediately(force: Boolean = false, reason: String = "Red disponible. Reconectando…") {
        val pairCode = configStore.pairCode
        val supabaseUrl = configStore.supabaseUrl
        val supabaseKey = configStore.supabaseKey
        if (pairCode.isEmpty() || supabaseUrl.isEmpty() || supabaseKey.isEmpty()) {
            return
        }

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
            openSocketLocked(pairCode, supabaseUrl, supabaseKey)
        }
    }

    fun disconnect() {
        synchronized(lock) {
            shouldReconnect = false
            connectionToken += 1
            cancelTimersLocked()
            closeSocketLocked(cancelImmediately = false)
            presencesByKey.clear()
        }
        notifyState(RealtimeConnectionState.DISCONNECTED, "Desconectado.")
    }

    fun shutdown() {
        disconnect()
        mainHandler.removeCallbacksAndMessages(null)
        scheduler.shutdownNow()
        okHttpClient.dispatcher.executorService.shutdown()
        okHttpClient.connectionPool.evictAll()
    }

    private fun openSocketLocked(pairCode: String, supabaseUrl: String, supabaseKey: String) {
        val token = ++connectionToken
        activeTopic = "realtime:letop-bridge:$pairCode"
        val wsUrl = buildWebSocketUrl(supabaseUrl, supabaseKey)
        if (wsUrl == null) {
            notifyState(RealtimeConnectionState.ERROR, "URL de Supabase inválida para WebSocket.")
            return
        }

        notifyState(RealtimeConnectionState.CONNECTING, "Conectando en vivo al canal letop-bridge:$pairCode…")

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
                    sendJoinLocked(ws)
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

    private fun sendJoinLocked(ws: WebSocket) {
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
        }
        val payloadObj = JSONObject().apply {
            put("config", configObj)
        }
        val joinMsg = JSONObject().apply {
            put("topic", activeTopic)
            put("event", "phx_join")
            put("payload", payloadObj)
            put("ref", ref)
        }
        ws.send(joinMsg.toString())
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
                        notifyState(
                            RealtimeConnectionState.CONNECTED,
                            "En vivo en canal letop-bridge:${configStore.pairCode}"
                        )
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
                val node = PrinterNode.fromPresenceMeta(key, meta, online = true)
                if (node != null) {
                    presencesByKey[key] = node
                }
            }
            snapshot = sortedPrintersLocked()
        }
        configStore.saveCachedPrinters(snapshot)
        mainHandler.post { listener.onPrintersUpdated(snapshot) }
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
                        presencesByKey.remove(key)
                    }
                }
            }

            if (joins != null) {
                val joinKeys = joins.keys()
                while (joinKeys.hasNext()) {
                    val key = joinKeys.next()
                    val entry = joins.optJSONObject(key) ?: continue
                    val meta = extractLatestMeta(entry) ?: continue
                    val node = PrinterNode.fromPresenceMeta(key, meta, online = true)
                    if (node != null) {
                        presencesByKey[key] = node
                    }
                }
            }
            snapshot = sortedPrintersLocked()
        }
        if (snapshot.isNotEmpty()) {
            configStore.saveCachedPrinters(snapshot)
        }
        mainHandler.post { listener.onPrintersUpdated(snapshot) }
    }

    private fun extractLatestMeta(entry: JSONObject): JSONObject? {
        val metas = entry.optJSONArray("metas") ?: return null
        if (metas.length() == 0) return null
        return metas.optJSONObject(metas.length() - 1) ?: metas.optJSONObject(0)
    }

    private fun handleBroadcastPayload(payload: JSONObject) {
        val innerEvent = payload.safeString("event")
        when {
            innerEvent.equals("ack", ignoreCase = true) -> {
                val ackPayload = payload.optJSONObject("payload") ?: payload
                val ack = AckEvent.fromJson(ackPayload)
                mainHandler.post { listener.onAckReceived(ack) }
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
                        val pairCode = configStore.pairCode
                        val supabaseUrl = configStore.supabaseUrl
                        val supabaseKey = configStore.supabaseKey
                        if (pairCode.isEmpty() || supabaseUrl.isEmpty() || supabaseKey.isEmpty()) {
                            return@synchronized
                        }
                        closeSocketLocked(cancelImmediately = true)
                        openSocketLocked(pairCode, supabaseUrl, supabaseKey)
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
        private const val BASE_RECONNECT_MS = 1500L
        private const val MAX_RECONNECT_MS = 30000L
        private const val NETWORK_RECONNECT_DEBOUNCE_MS = 400L
    }
}

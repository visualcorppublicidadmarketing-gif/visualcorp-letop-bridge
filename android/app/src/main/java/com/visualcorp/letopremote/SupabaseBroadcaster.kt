package com.visualcorp.letopremote

import android.os.Handler
import android.os.Looper
import okhttp3.ConnectionPool
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Persists each command first, then broadcasts only its id as a private-channel wake-up. */
object SupabaseBroadcaster {

    private const val BROADCAST_ATTEMPTS = 2
    private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()
    private val ALLOWED_SOURCES = setOf(
        "android-button",
        "android-volume-1x",
        "android-volume-2x",
        "android-volume-3x"
    )
    private val UUID_PATTERN = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")

    private val executor = Executors.newFixedThreadPool(2)
    private val mainHandler = Handler(Looper.getMainLooper())
    private val okHttpClient: OkHttpClient = OkHttpClient.Builder()
        .connectionPool(ConnectionPool(5, 5, TimeUnit.MINUTES))
        .connectTimeout(7, TimeUnit.SECONDS)
        .readTimeout(8, TimeUnit.SECONDS)
        .writeTimeout(8, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .build()

    private val lanHttpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(3, TimeUnit.SECONDS)
        .readTimeout(5, TimeUnit.SECONDS)
        .writeTimeout(5, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .build()

    fun sendCommand(
        configStore: ConfigStore,
        action: String,
        source: String = "android-button",
        targetPrinterId: String? = configStore.selectedPrinterId,
        targetBranchId: String? = null,
        targetDeviceId: String? = null,
        triggerKey: String? = null,
        macroId: String? = null,
        macroLabel: String? = null,
        sequenceId: String? = null,
        sequenceLabel: String? = null,
        operatorName: String? = configStore.operatorName,
        commandId: String = UUID.randomUUID().toString(),
        refreshAttempted: Boolean = false,
        callback: (ok: Boolean, statusCode: Int, detail: String) -> Unit
    ): String {
        val stableCommandId = commandId.trim().ifEmpty { UUID.randomUUID().toString() }
        val supabaseUrl = configStore.supabaseUrl
        val supabaseKey = configStore.supabaseKey
        val accessToken = configStore.accessToken
        val phoneId = configStore.deviceId
        val isEnrolledDevice = configStore.isEnrolledControllerDevice()
        val resolvedAssetId = targetPrinterId?.trim().orEmpty()
        val selectedTarget = configStore.loadCachedPrinters()
            .firstOrNull { it.printerId == resolvedAssetId }
        val branchId = targetBranchId?.trim().orEmpty()
            .ifBlank { selectedTarget?.branchId.orEmpty() }
            .ifBlank { configStore.branchId }
        val bridgeId = targetDeviceId?.trim().orEmpty()
            .ifBlank { selectedTarget?.deviceId.orEmpty() }
        val assetId = selectedTarget?.printerAssetId?.trim().orEmpty().ifBlank { resolvedAssetId }
        val userId = configStore.authUserId
        val sourceKey = source.trim().lowercase()
        val actionData = normalizeAction(action, macroId, sequenceId, triggerKey, operatorName)

        fun fail(status: Int, message: String): String {
            mainHandler.post { callback(false, status, message) }
            return stableCommandId
        }

        if (!configStore.isPaired() || supabaseUrl.isBlank() || supabaseKey.isBlank() || accessToken.isBlank()) {
            return fail(401, "Este teléfono no está autorizado. Vuelve a emparejarlo con un código vigente.")
        }
        if (resolvedAssetId.isBlank() || resolvedAssetId.equals(ConfigStore.ALL_PRINTERS_ID, ignoreCase = true)) {
            return fail(0, "Selecciona una impresora específica antes de enviar comandos. No se permiten destinos ALL.")
        }
        if (selectedTarget == null) {
            return fail(0, "La impresora seleccionada no está disponible en esta sucursal. Actualiza la lista y vuelve a elegir.")
        }
        if (branchId.isBlank() || branchId != configStore.branchId) {
            return fail(0, "La impresora seleccionada no pertenece a la sucursal autorizada para este teléfono.")
        }
        if (bridgeId.isBlank() || !UUID_PATTERN.matches(bridgeId)) {
            return fail(0, "El puente de esta impresora no tiene una identidad válida. No se envió el comando.")
        }
        if (!UUID_PATTERN.matches(assetId) || !UUID_PATTERN.matches(stableCommandId) ||
            (isEnrolledDevice && !UUID_PATTERN.matches(phoneId)) || !UUID_PATTERN.matches(userId) ||
            !UUID_PATTERN.matches(configStore.organizationId) || !UUID_PATTERN.matches(branchId)
        ) {
            return fail(0, "La identidad de la impresora, del teléfono o de la sesión no es válida.")
        }
        if (sourceKey !in ALLOWED_SOURCES) {
            return fail(0, "El disparador no está habilitado para comandos de este teléfono.")
        }
        if (actionData == null) {
            return fail(0, "La acción configurada no es compatible o le falta su identificador.")
        }
        val programProfileId = selectedTarget.programProfileId.trim()
        if (actionData.requiresProgramProfile && !UUID_PATTERN.matches(programProfileId)) {
            return fail(0, "El puente no publicó un perfil de programa válido para esta macro o secuencia.")
        }

        if (configStore.accessTokenExpiresAt <= System.currentTimeMillis() + TOKEN_REFRESH_MARGIN_MS) {
            if (refreshAttempted) {
                return fail(401, "La sesión del teléfono no pudo renovarse. Vuelve a emparejarlo.")
            }
            DeviceEnrollmentClient.refresh(configStore) { refreshed, detail ->
                if (!refreshed) {
                    if (configStore.hasLanConfig() && detail.contains("conexión", ignoreCase = true)) {
                        executor.execute {
                            val lanRes = trySendViaLan(
                                configStore = configStore,
                                action = actionData.actionKey,
                                macroId = macroId,
                                sequenceId = sequenceId,
                                operatorName = operatorName
                            )
                            if (lanRes.ok) {
                                postSuccess(callback, lanRes.statusCode, "Ejecutado por Red Local (LAN)")
                            } else {
                                postFailure(callback, 401, "$detail · LAN: ${lanRes.message}")
                            }
                        }
                        return@refresh
                    }
                    mainHandler.post { callback(false, 401, detail) }
                    return@refresh
                }
                sendCommand(
                    configStore = configStore,
                    action = action,
                    source = source,
                    targetPrinterId = targetPrinterId,
                    targetBranchId = targetBranchId,
                    targetDeviceId = targetDeviceId,
                    triggerKey = triggerKey,
                    macroId = macroId,
                    macroLabel = macroLabel,
                    sequenceId = sequenceId,
                    sequenceLabel = sequenceLabel,
                    operatorName = operatorName,
                    commandId = stableCommandId,
                    refreshAttempted = true,
                    callback = callback
                )
            }
            return stableCommandId
        }

        if (accessToken.isBlank()) {
            return fail(401, "La sesión del teléfono venció. Vuelve a emparejarlo.")
        }

        val commandPayload = actionData.payload
        val expectedControllerId = if (isEnrolledDevice) phoneId else ""
        val rowWithoutTarget = JSONObject().apply {
            put("id", stableCommandId)
            put("organization_id", configStore.organizationId)
            put("branch_id", branchId)
            put("printer_asset_id", assetId)
            put("device_id", bridgeId)
            put("controller_device_id", if (isEnrolledDevice) phoneId else JSONObject.NULL)
            put("requested_by", userId)
            put("source", sourceKey)
            put("action_key", actionData.actionKey)
            put("payload", commandPayload)
            if (UUID_PATTERN.matches(programProfileId)) put("program_profile_id", programProfileId)
        }

        executor.execute {
            try {
                // Resolve the active target row against all four identities. Presence is only a cache.
                val targetRow = resolveTargetRow(
                    configStore = configStore,
                    accessToken = accessToken,
                    organizationId = configStore.organizationId,
                    branchId = branchId,
                    assetId = assetId,
                    bridgeId = bridgeId
                )
                val announcedTargetId = selectedTarget.targetId.trim()
                if (announcedTargetId.isNotBlank() && announcedTargetId != targetRow.id) {
                    postFailure(callback, 409, "La impresora cambió de configuración. Actualiza la lista antes de enviar.")
                    return@execute
                }

                val row = JSONObject(rowWithoutTarget.toString()).put("target_id", targetRow.id)
                val persisted = insertCommand(
                    configStore = configStore,
                    accessToken = accessToken,
                    row = row,
                    expectedId = stableCommandId
                )
                if (!persisted) {
                    val existing = findExistingCommand(
                        configStore = configStore,
                        accessToken = accessToken,
                        commandId = stableCommandId,
                        expectedTargetId = targetRow.id,
                        expectedAssetId = assetId,
                        expectedBridgeId = bridgeId,
                        expectedBranchId = branchId,
                        expectedControllerId = expectedControllerId,
                        expectedUserId = userId,
                        expectedActionKey = actionData.actionKey,
                        expectedSource = sourceKey
                    )
                    if (existing == null) {
                        postFailure(callback, 0, "No se pudo guardar el comando en la cola segura. No se envió a la impresora.")
                        return@execute
                    }
                    if (existing.status != "queued") {
                        if (existing.status in setOf("delivered", "running", "completed", "succeeded", "failed", "acked")) {
                            postSuccess(callback, 200, "Este comando ya estaba registrado y el puente ya lo recibió.")
                        } else {
                            postFailure(callback, 409, "Este comando ya no está pendiente y no se volvió a enviar.")
                        }
                        return@execute
                    }
                }

                val broadcastOk = broadcastCommandId(
                    configStore = configStore,
                    accessToken = accessToken,
                    commandId = stableCommandId,
                    assetId = assetId,
                    branchId = branchId,
                    bridgeId = bridgeId,
                    controllerId = expectedControllerId,
                    source = sourceKey,
                    triggerKey = triggerKey
                )
                if (!broadcastOk.ok) {
                    postFailure(callback, broadcastOk.statusCode, "El comando quedó registrado, pero no se confirmó el aviso al puente. Verifica el estado antes de reenviar.")
                    return@execute
                }
                postSuccess(callback, broadcastOk.statusCode, "Comando guardado y enviado al puente (${broadcastOk.statusCode}).")
                if (isEnrolledDevice) {
                    sendHeartbeatSync(configStore, accessToken)
                }
            } catch (ex: TargetResolutionException) {
                postFailure(callback, ex.statusCode, ex.message ?: "No se encontró un destino activo para la impresora seleccionada.")
            } catch (_: IOException) {
                if (configStore.hasLanConfig()) {
                    val lanRes = trySendViaLan(
                        configStore = configStore,
                        action = actionData.actionKey,
                        macroId = macroId,
                        sequenceId = sequenceId,
                        operatorName = operatorName
                    )
                    if (lanRes.ok) {
                        postSuccess(callback, lanRes.statusCode, "Ejecutado por Red Local (LAN)")
                    } else {
                        postFailure(callback, lanRes.statusCode, "Sin internet y falló respaldo LAN: ${lanRes.message}")
                    }
                } else {
                    postFailure(callback, 0, "No hay conexión para registrar el comando. No se confirmó su envío.")
                }
            } catch (_: Exception) {
                postFailure(callback, 0, "No se pudo preparar el comando seguro para esta impresora.")
            }
        }

        return stableCommandId
    }

    fun testLanHealth(
        lanHost: String,
        lanToken: String = "",
        callback: (ok: Boolean, statusCode: Int, detail: String) -> Unit
    ) {
        val url = normalizeLanUrl(lanHost, "/api/health")
        if (url == null) {
            postFailure(callback, 0, "Ingresa IP:Puerto LAN válido (ej. 192.168.1.50:47821).")
            return
        }
        executor.execute {
            try {
                val reqBuilder = Request.Builder()
                    .url(url)
                    .get()
                    .header("Accept", "application/json")
                if (lanToken.isNotBlank()) {
                    reqBuilder.header("X-VC-LAN-Token", lanToken.trim())
                }
                lanHttpClient.newCall(reqBuilder.build()).execute().use { response ->
                    val raw = response.body?.string().orEmpty()
                    if (!response.isSuccessful) {
                        postFailure(callback, response.code, "PC LAN respondió HTTP ${response.code}.")
                        return@execute
                    }
                    val json = JSONObject(raw)
                    val ok = json.optBoolean("ok", false)
                    val printer = json.optString("printerName", "").ifBlank { json.optString("hostname", "PC") }
                    val targetFound = json.optBoolean("targetFound", false)
                    val targetTitle = json.optString("targetTitle", "")
                    val ver = json.optString("appVersion", "")
                    if (ok) {
                        val targetInfo = if (targetFound) {
                            " · Ventana: ${targetTitle.ifBlank { "activa" }}"
                        } else {
                            " · Programa cerrado"
                        }
                        val verSuffix = if (ver.isNotBlank()) " v$ver" else ""
                        postSuccess(callback, response.code, "LAN OK · $printer$verSuffix$targetInfo")
                    } else {
                        postFailure(callback, response.code, "El servidor LAN no confirmó estado saludable.")
                    }
                }
            } catch (ex: IOException) {
                postFailure(callback, 0, "No se pudo conectar por LAN (${ex.message ?: "timeout/red"}). Verifica Wi‑Fi e IP.")
            } catch (_: Exception) {
                postFailure(callback, 0, "Respuesta LAN inválida.")
            }
        }
    }

    private fun trySendViaLan(
        configStore: ConfigStore,
        action: String,
        macroId: String?,
        sequenceId: String?,
        operatorName: String?
    ): LanCallResult {
        val normalizedAction = action.trim().lowercase()
        if (normalizedAction !in LAN_ALLOWED_ACTIONS) {
            return LanCallResult(false, 400, "Acción \"$normalizedAction\" no soportada en modo LAN.")
        }
        val url = normalizeLanUrl(configStore.lanHost, "/api/command")
            ?: return LanCallResult(false, 0, "IP:Puerto LAN inválido.")
        val token = configStore.lanToken.trim()
        if (token.isBlank()) {
            return LanCallResult(false, 401, "Falta el Token LAN.")
        }

        val payload = JSONObject().apply {
            put("action", normalizedAction)
            put("source", "android-lan")
            if (!macroId.isNullOrBlank()) put("macroId", macroId.trim())
            if (!sequenceId.isNullOrBlank()) put("sequenceId", sequenceId.trim())
            val op = operatorName?.trim().orEmpty().ifBlank { configStore.operatorName }
            if (op.isNotBlank()) put("operatorName", op.take(40))
        }

        return try {
            val request = Request.Builder()
                .url(url)
                .post(payload.toString().toRequestBody(JSON_MEDIA_TYPE))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .header("X-VC-LAN-Token", token)
                .build()
            lanHttpClient.newCall(request).execute().use { response ->
                val raw = response.body?.string().orEmpty()
                val parsed = try {
                    if (raw.isNotBlank()) JSONObject(raw) else null
                } catch (_: Exception) {
                    null
                }
                val msg = parsed?.optString("message", "").orEmpty()
                if (response.isSuccessful && parsed?.optBoolean("ok", true) == true) {
                    LanCallResult(true, response.code, "Ejecutado por Red Local (LAN)")
                } else {
                    LanCallResult(false, response.code, msg.ifBlank { "HTTP ${response.code}" })
                }
            }
        } catch (ex: IOException) {
            LanCallResult(false, 0, ex.message ?: "Sin respuesta LAN")
        } catch (ex: Exception) {
            LanCallResult(false, 0, ex.message ?: "Error LAN")
        }
    }

    private fun normalizeLanUrl(rawHost: String, path: String): HttpUrl? {
        val cleaned = rawHost.trim()
            .removePrefix("http://")
            .removePrefix("https://")
            .trimEnd('/')
        if (cleaned.isBlank()) return null
        val hostWithPort = if (':' in cleaned) cleaned else "$cleaned:47821"
        return "http://$hostWithPort$path".toHttpUrlOrNull()
    }

    private data class LanCallResult(val ok: Boolean, val statusCode: Int, val message: String)
    private data class ActionData(
        val actionKey: String,
        val payload: JSONObject,
        val requiresProgramProfile: Boolean = false
    )
    private data class TargetRow(val id: String)
    private data class ExistingCommand(val status: String)
    private data class BroadcastResult(val ok: Boolean, val statusCode: Int)
    private class TargetResolutionException(val statusCode: Int, message: String) : Exception(message)

    private fun normalizeAction(
        rawAction: String,
        macroId: String?,
        sequenceId: String?,
        triggerKey: String?,
        operatorName: String?
    ): ActionData? {
        val action = rawAction.trim().lowercase()
        val macro = macroId?.trim().orEmpty()
        val sequence = sequenceId?.trim().orEmpty()
        val key = when {
            macro.isNotBlank() -> "custom_macro"
            sequence.isNotBlank() -> "run_sequence"
            action in setOf("play", "pause_resume", "cancel", "ping", "capture_screenshot") -> action
            action == "custom_macro" && macro.isNotBlank() -> "custom_macro"
            action == "run_sequence" && sequence.isNotBlank() -> "run_sequence"
            else -> return null
        }
        val payload = JSONObject()
        if (key == "custom_macro") payload.put("macroId", macro)
        if (key == "run_sequence") payload.put("sequenceId", sequence)
        if (!triggerKey.isNullOrBlank()) payload.put("triggerKey", triggerKey.trim())
        if (!operatorName.isNullOrBlank()) payload.put("operatorName", operatorName.trim().take(40))
        return ActionData(
            actionKey = key,
            payload = payload,
            requiresProgramProfile = key == "custom_macro" || key == "run_sequence"
        )
    }

    private fun resolveTargetRow(
        configStore: ConfigStore,
        accessToken: String,
        organizationId: String,
        branchId: String,
        assetId: String,
        bridgeId: String
    ): TargetRow {
        val url = endpoint(configStore, "printer_control_targets")
            .addQueryParameter("select", "id,printer_asset_id,bridge_device_id")
            .addQueryParameter("organization_id", "eq.$organizationId")
            .addQueryParameter("branch_id", "eq.$branchId")
            .addQueryParameter("printer_asset_id", "eq.$assetId")
            .addQueryParameter("bridge_device_id", "eq.$bridgeId")
            .addQueryParameter("active", "eq.true")
            .addQueryParameter("limit", "2")
            .build()
        val request = authorizedRequest(configStore, accessToken, url).get().build()
        okHttpClient.newCall(request).execute().use { response ->
            if (!response.isSuccessful) {
                throw TargetResolutionException(response.code, "No se pudo verificar la impresora activa (HTTP ${response.code}).")
            }
            val rows = JSONArray(response.body?.string().orEmpty())
            if (rows.length() != 1) {
                throw TargetResolutionException(409, "No hay un destino activo único para esta impresora y sucursal.")
            }
            val row = rows.optJSONObject(0)
                ?: throw TargetResolutionException(409, "La impresora no tiene un destino válido registrado.")
            val id = row.safeString("id")
            if (!UUID_PATTERN.matches(id) ||
                row.safeString("printer_asset_id") != assetId ||
                row.safeString("bridge_device_id") != bridgeId
            ) throw TargetResolutionException(409, "La identidad de la impresora no coincide con el puente activo.")
            return TargetRow(id)
        }
    }

    private fun insertCommand(
        configStore: ConfigStore,
        accessToken: String,
        row: JSONObject,
        expectedId: String
    ): Boolean {
        val url = endpoint(configStore, "printer_remote_commands")
            .addQueryParameter("select", "id")
            .build()
        val request = authorizedRequest(configStore, accessToken, url)
            .post(row.toString().toRequestBody(JSON_MEDIA_TYPE))
            .header("Prefer", "return=representation")
            .header("Content-Type", "application/json")
            .build()
        okHttpClient.newCall(request).execute().use { response ->
            if (!response.isSuccessful) return false
            val rows = JSONArray(response.body?.string().orEmpty())
            return rows.length() == 1 && rows.optJSONObject(0)?.safeString("id") == expectedId
        }
    }

    private fun findExistingCommand(
        configStore: ConfigStore,
        accessToken: String,
        commandId: String,
        expectedTargetId: String,
        expectedAssetId: String,
        expectedBridgeId: String,
        expectedBranchId: String,
        expectedControllerId: String,
        expectedUserId: String,
        expectedActionKey: String,
        expectedSource: String
    ): ExistingCommand? {
        val url = endpoint(configStore, "printer_remote_commands")
            .addQueryParameter("select", "id,target_id,printer_asset_id,device_id,branch_id,controller_device_id,requested_by,action_key,source,status")
            .addQueryParameter("id", "eq.$commandId")
            .addQueryParameter("limit", "1")
            .build()
        val request = authorizedRequest(configStore, accessToken, url).get().build()
        return try {
            okHttpClient.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return null
                val rows = JSONArray(response.body?.string().orEmpty())
                val row = rows.optJSONObject(0) ?: return null
                if (row.safeString("id") != commandId ||
                    row.safeString("target_id") != expectedTargetId ||
                    row.safeString("printer_asset_id") != expectedAssetId ||
                    row.safeString("device_id") != expectedBridgeId ||
                    row.safeString("branch_id") != expectedBranchId ||
                    row.safeString("controller_device_id") != expectedControllerId ||
                    row.safeString("requested_by") != expectedUserId ||
                    row.safeString("action_key") != expectedActionKey ||
                    row.safeString("source") != expectedSource
                ) return null
                ExistingCommand(row.safeString("status").lowercase())
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun broadcastCommandId(
        configStore: ConfigStore,
        accessToken: String,
        commandId: String,
        assetId: String,
        branchId: String,
        bridgeId: String,
        controllerId: String,
        source: String,
        triggerKey: String?
    ): BroadcastResult {
        val payload = JSONObject().apply {
            put("id", commandId)
            put("commandId", commandId)
            put("targetPrinterId", assetId)
            put("branchId", branchId)
            put("deviceId", bridgeId)
            if (controllerId.isNotBlank()) put("controllerDeviceId", controllerId)
            put("source", source)
            if (!triggerKey.isNullOrBlank()) put("triggerKey", triggerKey.trim())
        }
        val message = JSONObject().apply {
            put("topic", "printer-control:${configStore.organizationId}:$branchId")
            put("event", "command")
            // The database row is authoritative. This private broadcast only wakes the target bridge.
            put("payload", payload)
        }
        val body = JSONObject().put("messages", JSONArray().put(message)).toString()
        val request = authorizedRequest(
            configStore,
            accessToken,
            endpoint(configStore, "../realtime/v1/api/broadcast").build()
        ).post(body.toRequestBody(JSON_MEDIA_TYPE))
            .header("Content-Type", "application/json")
            .build()

        var lastStatus = 0
        for (attempt in 0 until BROADCAST_ATTEMPTS) {
            try {
                okHttpClient.newCall(request).execute().use { response ->
                    lastStatus = response.code
                    if (response.isSuccessful) return BroadcastResult(true, response.code)
                    if (response.code < 500 && response.code != 408 && response.code != 429) {
                        return BroadcastResult(false, response.code)
                    }
                }
            } catch (_: IOException) {
                lastStatus = 0
            }
            if (attempt + 1 < BROADCAST_ATTEMPTS) {
                try {
                    Thread.sleep(BROADCAST_RETRY_DELAY_MS)
                } catch (_: InterruptedException) {
                    Thread.currentThread().interrupt()
                    break
                }
            }
        }
        return BroadcastResult(false, lastStatus)
    }

    fun sendHeartbeatBestEffort(configStore: ConfigStore) {
        if (!configStore.isPaired() || !configStore.isEnrolledControllerDevice() ||
            configStore.supabaseUrl.isBlank() || configStore.supabaseKey.isBlank() ||
            configStore.accessToken.isBlank()
        ) {
            return
        }
        val accessToken = configStore.accessToken
        executor.execute {
            sendHeartbeatSync(configStore, accessToken)
        }
    }

    private fun sendHeartbeatSync(configStore: ConfigStore, accessToken: String) {
        if (configStore.supabaseUrl.isBlank() || configStore.supabaseKey.isBlank() || accessToken.isBlank()) {
            return
        }
        try {
            val url = endpoint(configStore, "rpc/touch_printer_device_heartbeat").build()
            val request = authorizedRequest(configStore, accessToken, url)
                .post("{}".toRequestBody(JSON_MEDIA_TYPE))
                .header("Content-Type", "application/json")
                .build()
            okHttpClient.newCall(request).execute().use { _ -> }
        } catch (_: Exception) {
            // Best-effort heartbeat; ignore if offline or SQL migration pending.
        }
    }

    private fun endpoint(configStore: ConfigStore, table: String): HttpUrl.Builder {
        val base = configStore.supabaseUrl.toHttpUrlOrNull()
            ?: throw IOException("Supabase URL invalid")
        val path = if (table.startsWith("../")) {
            val suffix = table.removePrefix("../")
            base.newBuilder().addPathSegments(suffix)
        } else {
            base.newBuilder().addPathSegment("rest").addPathSegment("v1").addPathSegment(table)
        }
        return path
    }

    private fun authorizedRequest(configStore: ConfigStore, accessToken: String, url: HttpUrl): Request.Builder {
        return Request.Builder()
            .url(url)
            .header("apikey", configStore.supabaseKey)
            .header("Authorization", "Bearer $accessToken")
            .header("Accept", "application/json")
    }

    private fun postFailure(callback: (Boolean, Int, String) -> Unit, status: Int, detail: String) {
        mainHandler.post { callback(false, status, detail) }
    }

    private fun postSuccess(callback: (Boolean, Int, String) -> Unit, status: Int, detail: String) {
        mainHandler.post { callback(true, status, detail) }
    }

    private const val TOKEN_REFRESH_MARGIN_MS = 30_000L
    private const val BROADCAST_RETRY_DELAY_MS = 350L
    private val LAN_ALLOWED_ACTIONS = setOf(
        "play", "pause_resume", "cancel", "focus_app", "ping", "custom_macro", "run_sequence"
    )
}

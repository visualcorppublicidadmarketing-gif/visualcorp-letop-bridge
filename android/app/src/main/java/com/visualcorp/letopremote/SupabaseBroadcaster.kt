package com.visualcorp.letopremote

import android.os.Handler
import android.os.Looper
import okhttp3.ConnectionPool
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

object SupabaseBroadcaster {

    private const val RETRY_DELAY_MS = 350L
    private const val MAX_ATTEMPTS = 2
    private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()

    private val executor = Executors.newFixedThreadPool(2)
    private val mainHandler = Handler(Looper.getMainLooper())

    private val okHttpClient: OkHttpClient = OkHttpClient.Builder()
        .connectionPool(ConnectionPool(5, 5, TimeUnit.MINUTES))
        .connectTimeout(5, TimeUnit.SECONDS)
        .readTimeout(5, TimeUnit.SECONDS)
        .writeTimeout(5, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .build()

    fun sendCommand(
        configStore: ConfigStore,
        action: String,
        source: String = "android-volume",
        targetPrinterId: String? = configStore.selectedPrinterId,
        macroId: String? = null,
        macroLabel: String? = null,
        sequenceId: String? = null,
        sequenceLabel: String? = null,
        operatorName: String? = configStore.operatorName,
        commandId: String = UUID.randomUUID().toString(),
        callback: (ok: Boolean, statusCode: Int, detail: String) -> Unit
    ): String {
        val pairCode = configStore.pairCode
        val supabaseUrl = configStore.supabaseUrl
        val supabaseKey = configStore.supabaseKey

        if (pairCode.isEmpty() || supabaseUrl.isEmpty() || supabaseKey.isEmpty()) {
            mainHandler.post {
                callback(false, 0, "Falta aplicar la clave rápida de emparejamiento.")
            }
            return commandId
        }

        val resolvedTarget = targetPrinterId?.trim().orEmpty().ifEmpty { ConfigStore.ALL_PRINTERS_ID }
        val resolvedOperator = operatorName?.trim().orEmpty()
        val stableCommandId = commandId.trim().ifEmpty { UUID.randomUUID().toString() }

        executor.execute {
            val payloadObj = JSONObject().apply {
                put("id", stableCommandId)
                put("action", action)
                put("source", source)
                put("targetPrinterId", resolvedTarget)
                if (resolvedTarget.equals(ConfigStore.ALL_PRINTERS_ID, ignoreCase = true)) {
                    put("broadcastAll", true)
                }
                if (!macroId.isNullOrBlank()) {
                    put("macroId", macroId)
                }
                if (!macroLabel.isNullOrBlank()) {
                    put("macroLabel", macroLabel)
                }
                if (!sequenceId.isNullOrBlank()) {
                    put("sequenceId", sequenceId)
                }
                if (!sequenceLabel.isNullOrBlank()) {
                    put("sequenceLabel", sequenceLabel)
                }
                if (resolvedOperator.isNotBlank()) {
                    put("operatorName", resolvedOperator)
                }
                put("sentAt", Instant.now().toString())
            }

            val messageObj = JSONObject().apply {
                put("topic", "letop-bridge:$pairCode")
                put("event", "command")
                put("payload", payloadObj)
            }

            val bodyJson = JSONObject().apply {
                put("messages", JSONArray().put(messageObj))
            }.toString()

            val endpoint = "$supabaseUrl/realtime/v1/api/broadcast"
            val request = try {
                Request.Builder()
                    .url(endpoint)
                    .post(bodyJson.toRequestBody(JSON_MEDIA_TYPE))
                    .header("apikey", supabaseKey)
                    .header("Authorization", "Bearer $supabaseKey")
                    .header("Content-Type", "application/json")
                    .build()
            } catch (ex: Exception) {
                val msg = ex.message ?: ex.javaClass.simpleName
                mainHandler.post {
                    callback(false, 0, "URL inválida al enviar \"$action\": $msg")
                }
                return@execute
            }

            var lastStatusCode = 0
            var lastDetail = "Error de red al enviar \"$action\""
            var succeeded = false

            for (attempt in 0 until MAX_ATTEMPTS) {
                try {
                    okHttpClient.newCall(request).execute().use { response ->
                        val statusCode = response.code
                        val responseText = response.body?.string().orEmpty().trim()
                        lastStatusCode = statusCode

                        if (statusCode in 200..299) {
                            succeeded = true
                            val retryTag = if (attempt > 0) " · reintento OK" else ""
                            lastDetail = "Comando \"$action\" enviado ($statusCode$retryTag)."
                            return@use
                        }

                        lastDetail = "Error HTTP $statusCode${if (responseText.isNotBlank()) ": $responseText" else ""}"
                        val retryableHttp = statusCode >= 500 || statusCode == 408 || statusCode == 429
                        if (!retryableHttp) {
                            // Error de cliente (4xx no recuperable): no reintentar
                            mainHandler.post { callback(false, lastStatusCode, lastDetail) }
                            return@execute
                        }
                    }

                    if (succeeded) {
                        mainHandler.post { callback(true, lastStatusCode, lastDetail) }
                        return@execute
                    }
                } catch (ex: IOException) {
                    val msg = ex.message ?: ex.javaClass.simpleName
                    lastStatusCode = 0
                    lastDetail = "Error de red al enviar \"$action\": $msg"
                } catch (ex: Exception) {
                    val msg = ex.message ?: ex.javaClass.simpleName
                    mainHandler.post {
                        callback(false, 0, "Error al enviar \"$action\": $msg")
                    }
                    return@execute
                }

                if (attempt + 1 < MAX_ATTEMPTS) {
                    try {
                        Thread.sleep(RETRY_DELAY_MS)
                    } catch (_: InterruptedException) {
                        Thread.currentThread().interrupt()
                        break
                    }
                }
            }

            mainHandler.post { callback(false, lastStatusCode, lastDetail) }
        }

        return stableCommandId
    }
}

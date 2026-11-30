package com.visualcorp.letopremote

import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Executors

object SupabaseBroadcaster {

    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    fun sendCommand(
        configStore: ConfigStore,
        action: String,
        source: String = "android-volume",
        callback: (ok: Boolean, statusCode: Int, detail: String) -> Unit
    ) {
        val pairCode = configStore.pairCode
        val supabaseUrl = configStore.supabaseUrl
        val supabaseKey = configStore.supabaseKey

        if (pairCode.isEmpty() || supabaseUrl.isEmpty() || supabaseKey.isEmpty()) {
            mainHandler.post {
                callback(false, 0, "Falta aplicar la clave rápida de emparejamiento.")
            }
            return
        }

        executor.execute {
            var connection: HttpURLConnection? = null
            try {
                val endpoint = URL("$supabaseUrl/realtime/v1/api/broadcast")
                connection = (endpoint.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 5000
                    readTimeout = 5000
                    doOutput = true
                    setRequestProperty("apikey", supabaseKey)
                    setRequestProperty("Authorization", "Bearer $supabaseKey")
                    setRequestProperty("Content-Type", "application/json")
                }

                val payloadObj = JSONObject().apply {
                    put("id", UUID.randomUUID().toString())
                    put("action", action)
                    put("source", source)
                    put("sentAt", Instant.now().toString())
                }

                val messageObj = JSONObject().apply {
                    put("topic", "letop-bridge:$pairCode")
                    put("event", "command")
                    put("payload", payloadObj)
                }

                val bodyObj = JSONObject().apply {
                    put("messages", JSONArray().put(messageObj))
                }

                OutputStreamWriter(connection.outputStream, Charsets.UTF_8).use { writer ->
                    writer.write(bodyObj.toString())
                    writer.flush()
                }

                val statusCode = connection.responseCode
                val stream = if (statusCode in 200..299) {
                    connection.inputStream
                } else {
                    connection.errorStream
                }

                val responseText = if (stream != null) {
                    BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
                } else {
                    ""
                }

                val ok = statusCode in 200..299
                val detail = if (ok) {
                    "Comando \"$action\" enviado ($statusCode)."
                } else {
                    "Error HTTP $statusCode${if (responseText.isNotBlank()) ": $responseText" else ""}"
                }

                mainHandler.post { callback(ok, statusCode, detail) }
            } catch (ex: Exception) {
                val msg = ex.message ?: ex.javaClass.simpleName
                mainHandler.post {
                    callback(false, 0, "Error de red al enviar \"$action\": $msg")
                }
            } finally {
                connection?.disconnect()
            }
        }
    }
}

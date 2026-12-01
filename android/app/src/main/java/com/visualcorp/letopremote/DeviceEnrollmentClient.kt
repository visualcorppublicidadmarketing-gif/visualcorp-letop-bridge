package com.visualcorp.letopremote

import android.os.Build
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** One-time phone enrollment and Supabase Auth token refresh. Never logs or returns credentials. */
object DeviceEnrollmentClient {

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val executor = Executors.newSingleThreadExecutor()
    private val client = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .writeTimeout(8, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .build()

    fun enroll(configStore: ConfigStore, callback: (ok: Boolean, detail: String) -> Unit) {
        val url = configStore.supabaseUrl
        val anonKey = configStore.supabaseKey
        val code = configStore.pendingEnrollmentCode
        if (url.isBlank() || anonKey.isBlank() || code.isBlank()) {
            callback(false, "Falta una clave de emparejamiento válida.")
            return
        }

        executor.execute {
            val requestBody = JSONObject().apply {
                put("code", code)
                put("deviceType", "android_controller")
                put("deviceId", configStore.deviceId)
                put("deviceLabel", deviceLabel())
            }.toString()
            val request = try {
                Request.Builder()
                    .url("${url.trimEnd('/')}/functions/v1/printer-device-enroll")
                    .post(requestBody.toRequestBody(jsonMediaType))
                    .header("apikey", anonKey)
                    .header("Authorization", "Bearer $anonKey")
                    .header("Content-Type", "application/json")
                    .build()
            } catch (_: Exception) {
                callback(false, "No se pudo preparar la solicitud de emparejamiento.")
                return@execute
            }

            try {
                client.newCall(request).execute().use { response ->
                    val body = response.body?.string().orEmpty()
                    if (!response.isSuccessful) {
                        callback(false, safeErrorMessage(body, "Emparejamiento rechazado (${response.code})."))
                        return@execute
                    }
                    val data = try {
                        JSONObject(body)
                    } catch (_: Exception) {
                        callback(false, "La respuesta de emparejamiento no tiene un formato válido.")
                        return@execute
                    }
                    val accessToken = data.readAny("accessToken", "access_token")
                    val refreshToken = data.readAny("refreshToken", "refresh_token")
                    val organizationId = data.readAny("organizationId", "organization_id")
                    val branchId = data.readAny("branchId", "branch_id")
                    val enrolledDeviceId = data.readAny("controllerDeviceId", "controller_device_id")
                        .ifBlank { data.readAny("deviceId", "device_id") }
                        .ifBlank { configStore.deviceId }
                    val responseUrl = data.readAny("supabaseUrl", "supabase_url")
                        .ifBlank { url }
                    val responseAnonKey = data.readAny("anonKey", "anon_key")
                        .ifBlank { data.readAny("supabaseKey", "supabase_key") }
                        .ifBlank { anonKey }
                    val expiresIn = data.optLong("expires_in", data.optLong("expiresIn", 3600L))
                    val printerId = data.readAny("printerId", "printer_id")

                    if (accessToken.isBlank() || refreshToken.isBlank() ||
                        organizationId.isBlank() || branchId.isBlank()
                    ) {
                        callback(false, "La respuesta de emparejamiento está incompleta.")
                        return@execute
                    }
                    if (enrolledDeviceId != configStore.deviceId) {
                        callback(false, "El servidor devolvió otra identidad de teléfono. No se guardó la sesión.")
                        return@execute
                    }
                    val stored = configStore.completeEnrollment(
                        accessToken = accessToken,
                        refreshToken = refreshToken,
                        expiresInSeconds = expiresIn,
                        organizationId = organizationId,
                        branchId = branchId,
                        enrolledDeviceId = enrolledDeviceId,
                        supabaseUrl = responseUrl,
                        anonKey = responseAnonKey,
                        printerId = printerId
                    )
                    if (!stored) {
                        callback(false, "No se pudo proteger la sesión con Android Keystore.")
                        return@execute
                    }
                    callback(true, "Teléfono autorizado para la sucursal.")
                }
            } catch (_: IOException) {
                callback(false, "No hay conexión para completar el emparejamiento.")
            } catch (_: Exception) {
                callback(false, "No se pudo completar el emparejamiento.")
            }
        }
    }

    fun refresh(configStore: ConfigStore, callback: (ok: Boolean, detail: String) -> Unit) {
        val url = configStore.supabaseUrl
        val anonKey = configStore.supabaseKey
        if (url.isBlank() || anonKey.isBlank() || configStore.refreshToken.isBlank()) {
            callback(false, "La sesión del teléfono expiró. Vuelve a emparejarlo.")
            return
        }

        executor.execute {
            // Read after entering the single-thread executor so queued refreshes use the latest rotated token.
            val refreshToken = configStore.refreshToken
            if (refreshToken.isBlank()) {
                callback(false, "La sesión del teléfono expiró. Vuelve a emparejarlo.")
                return@execute
            }
            val body = JSONObject().put("refresh_token", refreshToken).toString()
            val request = try {
                Request.Builder()
                    .url("${url.trimEnd('/')}/auth/v1/token?grant_type=refresh_token")
                    .post(body.toRequestBody(jsonMediaType))
                    .header("apikey", anonKey)
                    .header("Authorization", "Bearer $anonKey")
                    .header("Content-Type", "application/json")
                    .build()
            } catch (_: Exception) {
                callback(false, "No se pudo preparar la renovación de sesión.")
                return@execute
            }

            try {
                client.newCall(request).execute().use { response ->
                    val responseBody = response.body?.string().orEmpty()
                    if (!response.isSuccessful) {
                        configStore.clearAuthSession()
                        callback(false, "La sesión venció. Vuelve a emparejar el teléfono.")
                        return@execute
                    }
                    val data = try {
                        JSONObject(responseBody)
                    } catch (_: Exception) {
                        callback(false, "La renovación de sesión respondió con un formato inválido.")
                        return@execute
                    }
                    val accessToken = data.readAny("access_token", "accessToken")
                    val renewedRefreshToken = data.readAny("refresh_token", "refreshToken").ifBlank { refreshToken }
                    val expiresIn = data.optLong("expires_in", data.optLong("expiresIn", 3600L))
                    if (!configStore.updateAuthTokens(accessToken, renewedRefreshToken, expiresIn)) {
                        callback(false, "No se pudo proteger la sesión renovada.")
                        return@execute
                    }
                    callback(true, "Sesión renovada.")
                }
            } catch (_: IOException) {
                callback(false, "No hay conexión para renovar la sesión.")
            } catch (_: Exception) {
                callback(false, "No se pudo renovar la sesión.")
            }
        }
    }

    private fun deviceLabel(): String {
        return listOfNotNull(Build.MANUFACTURER, Build.MODEL)
            .map { it.trim() }
            .filter { it.isNotBlank() }
            .distinct()
            .joinToString(" ")
            .ifBlank { "Android" }
            .take(80)
    }

    private fun safeErrorMessage(body: String, fallback: String): String {
        return try {
            val json = JSONObject(body)
            json.readAny("message", "error_description", "error")
                .takeIf { it.isNotBlank() && it.length <= 180 }
                ?: fallback
        } catch (_: Exception) {
            fallback
        }
    }

    private fun JSONObject.readAny(vararg keys: String): String {
        for (key in keys) {
            if (!has(key) || isNull(key)) continue
            val value = optString(key, "").trim()
            if (value.isNotBlank() && value != "null") return value
        }
        return ""
    }
}

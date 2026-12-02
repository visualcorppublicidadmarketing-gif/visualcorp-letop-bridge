package com.visualcorp.letopremote

import android.os.Build
import android.util.Base64
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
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

    fun exchangeGooglePkceAndDiscoverScope(
        configStore: ConfigStore,
        authCode: String,
        codeVerifier: String,
        callback: (ok: Boolean, detail: String) -> Unit
    ) {
        val url = configStore.supabaseUrl
        val anonKey = configStore.supabaseKey
        val code = authCode.trim()
        val verifier = codeVerifier.trim()
        if (url.isBlank() || anonKey.isBlank() || code.isBlank() || verifier.isBlank()) {
            callback(false, "Faltan datos de verificación PKCE para completar el acceso con Google.")
            return
        }

        executor.execute {
            try {
                val tokenBody = JSONObject().apply {
                    put("auth_code", code)
                    put("code_verifier", verifier)
                }.toString()
                val tokenReq = Request.Builder()
                    .url("${url.trimEnd('/')}/auth/v1/token?grant_type=pkce")
                    .post(tokenBody.toRequestBody(jsonMediaType))
                    .header("apikey", anonKey)
                    .header("Content-Type", "application/json")
                    .build()

                val accessToken: String
                val refreshToken: String
                val expiresIn: Long
                val userIdFromToken: String

                client.newCall(tokenReq).execute().use { response ->
                    val raw = response.body?.string().orEmpty()
                    if (!response.isSuccessful) {
                        callback(false, safeErrorMessage(raw, "No se pudo validar la sesión de Google (${response.code})."))
                        return@execute
                    }
                    val tokenJson = JSONObject(raw)
                    accessToken = tokenJson.readAny("access_token", "accessToken")
                    refreshToken = tokenJson.readAny("refresh_token", "refreshToken")
                    expiresIn = tokenJson.optLong("expires_in", tokenJson.optLong("expiresIn", 3600L))
                    val userObj = tokenJson.optJSONObject("user")
                    userIdFromToken = userObj?.readAny("id").orEmpty()
                        .ifBlank { extractSubFromJwt(accessToken) }
                }

                if (accessToken.isBlank() || refreshToken.isBlank() || userIdFromToken.isBlank()) {
                    callback(false, "Google no devolvió una sesión de usuario válida.")
                    return@execute
                }

                val baseHttp = url.trimEnd('/').toHttpUrlOrNull()
                    ?: throw IOException("URL de Supabase inválida")
                val membersUrl = baseHttp.newBuilder()
                    .addPathSegments("rest/v1/organization_memberships")
                    .addQueryParameter("select", "organization_id,role,branch_id")
                    .addQueryParameter("user_id", "eq.$userIdFromToken")
                    .addQueryParameter("active", "eq.true")
                    .build()
                val membersReq = Request.Builder()
                    .url(membersUrl)
                    .get()
                    .header("apikey", anonKey)
                    .header("Authorization", "Bearer $accessToken")
                    .header("Accept", "application/json")
                    .build()

                var organizationId = ""
                var branchId = ""
                client.newCall(membersReq).execute().use { response ->
                    val raw = response.body?.string().orEmpty()
                    if (!response.isSuccessful) {
                        callback(false, safeErrorMessage(raw, "No se pudo consultar la organización del usuario (${response.code})."))
                        return@execute
                    }
                    val rows = JSONArray(raw)
                    if (rows.length() == 0) {
                        callback(false, "Tu cuenta Google no pertenece a ninguna organización en Visual Corp.")
                        return@execute
                    }
                    var chosen = rows.optJSONObject(0)
                    for (i in 0 until rows.length()) {
                        val candidate = rows.optJSONObject(i) ?: continue
                        if (candidate.readAny("branch_id").isNotBlank()) {
                            chosen = candidate
                            break
                        }
                    }
                    organizationId = chosen?.readAny("organization_id").orEmpty()
                    branchId = chosen?.readAny("branch_id").orEmpty()
                }

                if (organizationId.isBlank()) {
                    callback(false, "No se encontró una organización autorizada para tu cuenta.")
                    return@execute
                }

                if (branchId.isBlank()) {
                    val branchesUrl = baseHttp.newBuilder()
                        .addPathSegments("rest/v1/branches")
                        .addQueryParameter("select", "id,name")
                        .addQueryParameter("organization_id", "eq.$organizationId")
                        .addQueryParameter("limit", "1")
                        .build()
                    val branchesReq = Request.Builder()
                        .url(branchesUrl)
                        .get()
                        .header("apikey", anonKey)
                        .header("Authorization", "Bearer $accessToken")
                        .header("Accept", "application/json")
                        .build()
                    client.newCall(branchesReq).execute().use { response ->
                        val raw = response.body?.string().orEmpty()
                        if (response.isSuccessful) {
                            val rows = JSONArray(raw)
                            branchId = rows.optJSONObject(0)?.readAny("id").orEmpty()
                        }
                    }
                }

                if (branchId.isBlank()) {
                    callback(false, "No se encontró una sucursal asignada. Configura la sucursal manualmente en Ajustes.")
                    return@execute
                }

                val saved = configStore.completeGoogleStaffSignIn(
                    accessToken = accessToken,
                    refreshToken = refreshToken,
                    expiresInSeconds = expiresIn,
                    organizationId = organizationId,
                    branchId = branchId,
                    supabaseUrl = url,
                    anonKey = anonKey
                )
                if (!saved) {
                    callback(false, "No se pudo proteger la sesión de Google en Android Keystore.")
                    return@execute
                }
                callback(true, "Sesión Google conectada a tu sucursal.")
            } catch (_: IOException) {
                callback(false, "Sin conexión para completar el acceso con Google.")
            } catch (_: Exception) {
                callback(false, "No se pudo completar el inicio de sesión con Google.")
            }
        }
    }

    private fun extractSubFromJwt(token: String): String {
        return try {
            val claimsPart = token.split('.').getOrNull(1).orEmpty().trim().trimEnd('=')
            if (claimsPart.isBlank()) return ""
            val decoded = Base64.decode(claimsPart, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            JSONObject(String(decoded, Charsets.UTF_8)).optString("sub", "").trim()
        } catch (_: Exception) {
            ""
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

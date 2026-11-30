package com.visualcorp.letopremote

import android.content.Context
import android.net.Uri
import android.util.Base64
import org.json.JSONObject

class ConfigStore(context: Context) {

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    var pairCode: String
        get() = prefs.getString(KEY_PAIR_CODE, "").orEmpty().trim()
        set(value) {
            prefs.edit().putString(KEY_PAIR_CODE, value.trim()).apply()
        }

    var supabaseUrl: String
        get() = prefs.getString(KEY_SUPABASE_URL, "").orEmpty().trim().trimEnd('/')
        set(value) {
            prefs.edit().putString(KEY_SUPABASE_URL, value.trim().trimEnd('/')).apply()
        }

    var supabaseKey: String
        get() = prefs.getString(KEY_SUPABASE_KEY, "").orEmpty().trim()
        set(value) {
            prefs.edit().putString(KEY_SUPABASE_KEY, value.trim()).apply()
        }

    var webUrl: String
        get() = prefs.getString(KEY_WEB_URL, "").orEmpty().trim()
        set(value) {
            prefs.edit().putString(KEY_WEB_URL, value.trim()).apply()
        }

    fun isPaired(): Boolean {
        return pairCode.isNotEmpty() && supabaseUrl.isNotEmpty() && supabaseKey.isNotEmpty()
    }

    /**
     * Decodes a setup link (`vc-letop://setup?d=<base64url>`) containing UTF-8 JSON
     * with `code`, `url`, `key` (and optional `webUrl`), validates it, and persists it.
     */
    fun importSetupPayload(raw: String): Boolean {
        val cleaned = raw.trim().trim('"', '\'')
        if (cleaned.isEmpty()) {
            return false
        }

        val jsonText = try {
            when {
                cleaned.startsWith("vc-letop://", ignoreCase = true) -> {
                    val uri = Uri.parse(cleaned)
                    val hostPath = "${uri.host.orEmpty()}${uri.path.orEmpty()}".lowercase()
                    if (!hostPath.contains("setup")) {
                        return false
                    }
                    val encoded = uri.getQueryParameter("d")?.trim().orEmpty()
                    if (encoded.isEmpty()) {
                        return false
                    }
                    decodeBase64Url(encoded)
                }
                cleaned.startsWith("{") -> cleaned
                else -> decodeBase64Url(cleaned)
            }
        } catch (_: Exception) {
            return false
        }

        if (jsonText.isEmpty()) {
            return false
        }

        return try {
            val json = JSONObject(jsonText)
            val code = json.optString("code", json.optString("pairCode", "")).trim()
            val url = json.optString("url", json.optString("supabaseUrl", "")).trim().trimEnd('/')
            val key = json.optString("key", json.optString("supabaseKey", "")).trim()
            val optionalWeb = json.optString("webUrl", "").trim()

            if (code.isEmpty() || key.isEmpty()) {
                return false
            }
            if (!url.startsWith("https://", ignoreCase = true) && !url.startsWith("http://", ignoreCase = true)) {
                return false
            }

            val editor = prefs.edit()
                .putString(KEY_PAIR_CODE, code)
                .putString(KEY_SUPABASE_URL, url)
                .putString(KEY_SUPABASE_KEY, key)

            if (optionalWeb.startsWith("https://", ignoreCase = true) || optionalWeb.startsWith("http://", ignoreCase = true)) {
                editor.putString(KEY_WEB_URL, optionalWeb)
            }
            editor.apply()
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun decodeBase64Url(token: String): String {
        val unpadded = token.trim().trimEnd('=')
        if (unpadded.isEmpty()) {
            return ""
        }
        val decodedBytes = Base64.decode(
            unpadded,
            Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING
        )
        return String(decodedBytes, Charsets.UTF_8)
    }

    companion object {
        private const val PREFS_NAME = "letop_remote_prefs"
        private const val KEY_PAIR_CODE = "pair_code"
        private const val KEY_SUPABASE_URL = "supabase_url"
        private const val KEY_SUPABASE_KEY = "supabase_key"
        private const val KEY_WEB_URL = "web_url"
    }
}

package com.visualcorp.letopremote

import android.content.Context
import android.net.Uri
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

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

    var operatorName: String
        get() = prefs.getString(KEY_OPERATOR_NAME, "").orEmpty().trim()
        set(value) {
            prefs.edit().putString(KEY_OPERATOR_NAME, value.trim()).apply()
        }

    var ttsEnabled: Boolean
        get() = prefs.getBoolean(KEY_TTS_ENABLED, false)
        set(value) {
            prefs.edit().putBoolean(KEY_TTS_ENABLED, value).apply()
        }

    /**
     * Acción para doble toque rápido en el botón de volumen:
     * - "play": Play / Imprimir
     * - "first_macro": Primera macro personalizada de la impresora activa
     * - "custom_macro": Macro personalizada específica (usa volumeDoubleTapTargetId)
     * - "run_sequence": Secuencia multi-paso específica (usa volumeDoubleTapTargetId)
     * - "capture_screenshot": Capturar pantalla de PC
     * - "none": Desactivado
     */
    var volumeDoubleTapAction: String
        get() = prefs.getString(KEY_VOLUME_DOUBLE_TAP, DOUBLE_TAP_PLAY).orEmpty().trim()
            .ifEmpty { DOUBLE_TAP_PLAY }
        set(value) {
            prefs.edit().putString(KEY_VOLUME_DOUBLE_TAP, value.trim().ifEmpty { DOUBLE_TAP_PLAY }).apply()
        }

    var volumeDoubleTapTargetId: String
        get() = prefs.getString(KEY_VOLUME_DOUBLE_TAP_TARGET_ID, "").orEmpty().trim()
        set(value) {
            prefs.edit().putString(KEY_VOLUME_DOUBLE_TAP_TARGET_ID, value.trim()).apply()
        }

    var volumeDoubleTapTargetLabel: String
        get() = prefs.getString(KEY_VOLUME_DOUBLE_TAP_TARGET_LABEL, "").orEmpty().trim()
        set(value) {
            prefs.edit().putString(KEY_VOLUME_DOUBLE_TAP_TARGET_LABEL, value.trim()).apply()
        }

    fun setVolumeDoubleTapConfig(action: String, targetId: String = "", targetLabel: String = "") {
        val normalizedAction = action.trim().ifEmpty { DOUBLE_TAP_PLAY }
        prefs.edit()
            .putString(KEY_VOLUME_DOUBLE_TAP, normalizedAction)
            .putString(KEY_VOLUME_DOUBLE_TAP_TARGET_ID, targetId.trim())
            .putString(KEY_VOLUME_DOUBLE_TAP_TARGET_LABEL, targetLabel.trim())
            .apply()
    }

    val deviceId: String
        get() {
            val existing = prefs.getString(KEY_DEVICE_ID, "").orEmpty().trim()
            if (existing.isNotEmpty()) {
                return existing
            }
            val generated = UUID.randomUUID().toString().replace("-", "").take(12)
            prefs.edit().putString(KEY_DEVICE_ID, generated).apply()
            return generated
        }

    var selectedPrinterId: String
        get() = prefs.getString(KEY_SELECTED_PRINTER_ID, ALL_PRINTERS_ID).orEmpty().trim()
            .ifEmpty { ALL_PRINTERS_ID }
        set(value) {
            val normalized = value.trim().ifEmpty { ALL_PRINTERS_ID }
            prefs.edit().putString(KEY_SELECTED_PRINTER_ID, normalized).apply()
        }

    var selectedPrinterName: String
        get() = prefs.getString(KEY_SELECTED_PRINTER_NAME, DEFAULT_ALL_PRINTERS_NAME).orEmpty().trim()
            .ifEmpty { DEFAULT_ALL_PRINTERS_NAME }
        set(value) {
            val normalized = value.trim().ifEmpty { DEFAULT_ALL_PRINTERS_NAME }
            prefs.edit().putString(KEY_SELECTED_PRINTER_NAME, normalized).apply()
        }

    fun selectPrinter(printerId: String, printerName: String) {
        val normalizedId = printerId.trim().ifEmpty { ALL_PRINTERS_ID }
        val normalizedName = printerName.trim().ifEmpty {
            if (normalizedId == ALL_PRINTERS_ID) DEFAULT_ALL_PRINTERS_NAME else normalizedId
        }
        prefs.edit()
            .putString(KEY_SELECTED_PRINTER_ID, normalizedId)
            .putString(KEY_SELECTED_PRINTER_NAME, normalizedName)
            .apply()
    }

    fun saveCachedPrinters(printers: List<PrinterNode>) {
        try {
            val arr = JSONArray()
            printers.forEach { arr.put(it.toJson()) }
            prefs.edit().putString(KEY_CACHED_PRINTERS, arr.toString()).apply()
        } catch (_: Exception) {
        }
    }

    fun loadCachedPrinters(): List<PrinterNode> {
        val raw = prefs.getString(KEY_CACHED_PRINTERS, "").orEmpty().trim()
        if (raw.isEmpty()) return emptyList()
        return try {
            val arr = JSONArray(raw)
            val result = mutableListOf<PrinterNode>()
            for (i in 0 until arr.length()) {
                val node = PrinterNode.fromCachedJson(arr.optJSONObject(i))
                if (node != null) {
                    result.add(node)
                }
            }
            result
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun findFirstMacroForSelectedPrinter(): CustomMacro? {
        val printers = loadCachedPrinters()
        val selected = selectedPrinterId
        val target = if (selected == ALL_PRINTERS_ID) {
            printers.firstOrNull { it.customMacros.isNotEmpty() }
        } else {
            printers.firstOrNull { it.printerId == selected }
        }
        return target?.customMacros?.firstOrNull()
    }

    fun findMacroForSelectedPrinter(macroId: String): CustomMacro? {
        val cleanId = macroId.trim()
        if (cleanId.isEmpty()) return null
        val printers = loadCachedPrinters()
        val selected = selectedPrinterId
        if (selected != ALL_PRINTERS_ID) {
            val match = printers.firstOrNull { it.printerId == selected }
                ?.customMacros
                ?.firstOrNull { it.id == cleanId }
            if (match != null) return match
        }
        return printers.asSequence()
            .flatMap { it.customMacros.asSequence() }
            .firstOrNull { it.id == cleanId }
    }

    fun findSequenceForSelectedPrinter(sequenceId: String): MacroSequence? {
        val cleanId = sequenceId.trim()
        if (cleanId.isEmpty()) return null
        val printers = loadCachedPrinters()
        val selected = selectedPrinterId
        if (selected != ALL_PRINTERS_ID) {
            val match = printers.firstOrNull { it.printerId == selected }
                ?.macroSequences
                ?.firstOrNull { it.id == cleanId }
            if (match != null) return match
        }
        return printers.asSequence()
            .flatMap { it.macroSequences.asSequence() }
            .firstOrNull { it.id == cleanId }
    }

    fun isPaired(): Boolean {
        return pairCode.isNotEmpty() && supabaseUrl.isNotEmpty() && supabaseKey.isNotEmpty()
    }

    /**
     * Decodes a setup link (`vc-impresoras://setup?d=<base64url>` or `vc-letop://setup?d=<base64url>`)
     * containing UTF-8 JSON with `code`, `url`, `key` (and optional `webUrl`), validates it, and persists it.
     */
    fun importSetupPayload(raw: String): Boolean {
        val cleaned = raw.trim().trim('"', '\'')
        if (cleaned.isEmpty()) {
            return false
        }

        val jsonText = try {
            when {
                cleaned.startsWith("vc-letop://", ignoreCase = true) ||
                    cleaned.startsWith("vc-impresoras://", ignoreCase = true) -> {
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
        const val ALL_PRINTERS_ID = "ALL"
        const val DEFAULT_ALL_PRINTERS_NAME = "Todas las impresoras"

        const val DOUBLE_TAP_PLAY = "play"
        const val DOUBLE_TAP_FIRST_MACRO = "first_macro"
        const val DOUBLE_TAP_CUSTOM_MACRO = "custom_macro"
        const val DOUBLE_TAP_SEQUENCE = "run_sequence"
        const val DOUBLE_TAP_SCREENSHOT = "capture_screenshot"
        const val DOUBLE_TAP_NONE = "none"

        private const val PREFS_NAME = "letop_remote_prefs"
        private const val KEY_PAIR_CODE = "pair_code"
        private const val KEY_SUPABASE_URL = "supabase_url"
        private const val KEY_SUPABASE_KEY = "supabase_key"
        private const val KEY_WEB_URL = "web_url"
        private const val KEY_OPERATOR_NAME = "operator_name"
        private const val KEY_TTS_ENABLED = "tts_enabled"
        private const val KEY_VOLUME_DOUBLE_TAP = "volume_double_tap_action"
        private const val KEY_VOLUME_DOUBLE_TAP_TARGET_ID = "volume_double_tap_target_id"
        private const val KEY_VOLUME_DOUBLE_TAP_TARGET_LABEL = "volume_double_tap_target_label"
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_SELECTED_PRINTER_ID = "selected_printer_id"
        private const val KEY_SELECTED_PRINTER_NAME = "selected_printer_name"
        private const val KEY_CACHED_PRINTERS = "cached_printers"
    }
}

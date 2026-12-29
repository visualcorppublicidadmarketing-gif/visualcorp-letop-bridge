package com.visualcorp.letopremote

import android.content.Context
import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import java.util.UUID

data class VolumeGestureBinding(
    val action: String,
    val targetId: String = "",
    val targetLabel: String = ""
)

class ConfigStore(context: Context) {

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    init {
        // Remove the former plaintext pair code. New enrollment codes are Keystore-encrypted.
        prefs.edit().remove(KEY_PAIR_CODE).apply()
    }

    var pairCode: String
        get() = pendingEnrollmentCode
        set(value) {
            pendingEnrollmentCode = value
        }

    var pendingEnrollmentCode: String
        get() = getEncryptedSecret(KEY_PENDING_ENROLLMENT_CODE)
        private set(value) {
            putEncryptedSecret(KEY_PENDING_ENROLLMENT_CODE, value)
        }

    var supabaseUrl: String
        get() = prefs.getString(KEY_SUPABASE_URL, "").orEmpty().trim().trimEnd('/')
            .ifEmpty { DEFAULT_SUPABASE_URL }
        set(value) {
            prefs.edit().putString(KEY_SUPABASE_URL, value.trim().trimEnd('/')).apply()
        }

    var supabaseKey: String
        get() = prefs.getString(KEY_SUPABASE_KEY, "").orEmpty().trim()
            .ifEmpty { DEFAULT_SUPABASE_KEY }
        set(value) {
            prefs.edit().putString(KEY_SUPABASE_KEY, value.trim()).apply()
        }

    var authMode: String
        get() = prefs.getString(KEY_AUTH_MODE, AUTH_MODE_PAIRED_DEVICE).orEmpty().trim()
            .ifEmpty { AUTH_MODE_PAIRED_DEVICE }
        set(value) {
            val normalized = if (value.trim() == AUTH_MODE_GOOGLE_STAFF) {
                AUTH_MODE_GOOGLE_STAFF
            } else {
                AUTH_MODE_PAIRED_DEVICE
            }
            prefs.edit().putString(KEY_AUTH_MODE, normalized).apply()
        }

    fun isGoogleStaffMode(): Boolean = authMode == AUTH_MODE_GOOGLE_STAFF

    var pendingPkceVerifier: String
        get() = getEncryptedSecret(KEY_PENDING_PKCE_VERIFIER)
        set(value) {
            putEncryptedSecret(KEY_PENDING_PKCE_VERIFIER, value.trim())
        }

    val accessToken: String
        get() = getEncryptedSecret(KEY_ACCESS_TOKEN)

    /** Supabase Auth user id from the signed access token; never stored separately. */
    val authUserId: String
        get() = try {
            val token = accessToken
            val claimsPart = token.split('.').getOrNull(1).orEmpty()
            if (claimsPart.isBlank()) "" else JSONObject(decodeBase64Url(claimsPart)).optString("sub", "").trim()
        } catch (_: Exception) {
            ""
        }

    val refreshToken: String
        get() = getEncryptedSecret(KEY_REFRESH_TOKEN)

    val accessTokenExpiresAt: Long
        get() = prefs.getLong(KEY_ACCESS_TOKEN_EXPIRES_AT, 0L)

    var organizationId: String
        get() = prefs.getString(KEY_ORGANIZATION_ID, "").orEmpty().trim()
        set(value) {
            prefs.edit().putString(KEY_ORGANIZATION_ID, value.trim()).apply()
        }

    var branchId: String
        get() = prefs.getString(KEY_BRANCH_ID, "").orEmpty().trim()
        set(value) {
            prefs.edit().putString(KEY_BRANCH_ID, value.trim()).apply()
        }

    val enrolledDeviceId: String
        get() = prefs.getString(KEY_ENROLLED_DEVICE_ID, "").orEmpty().trim()

    fun isEnrolledControllerDevice(): Boolean {
        return !isGoogleStaffMode() &&
            enrolledDeviceId.isNotBlank() &&
            enrolledDeviceId == deviceId &&
            UUID_PATTERN.matches(deviceId)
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

    var lanHost: String
        get() = prefs.getString(KEY_LAN_HOST, "").orEmpty().trim()
        set(value) {
            val cleaned = value.trim()
                .removePrefix("http://")
                .removePrefix("https://")
                .trimEnd('/')
            prefs.edit().putString(KEY_LAN_HOST, cleaned).apply()
        }

    var lanToken: String
        get() = getEncryptedSecret(KEY_LAN_TOKEN)
        set(value) {
            putEncryptedSecret(KEY_LAN_TOKEN, value.trim())
        }

    fun hasLanConfig(): Boolean {
        return lanHost.isNotBlank() && lanToken.isNotBlank()
    }

    var ttsEnabled: Boolean
        get() = prefs.getBoolean(KEY_TTS_ENABLED, false)
        set(value) {
            prefs.edit().putBoolean(KEY_TTS_ENABLED, value).apply()
        }

    /** Legacy accessors remain mapped to the 2x gesture so existing installations keep their choice. */
    var volumeDoubleTapAction: String
        get() = volumeGestureBinding(2).action
        set(value) {
            setVolumeGestureBinding(2, value)
        }

    var volumeDoubleTapTargetId: String
        get() = volumeGestureBinding(2).targetId
        set(value) {
            setVolumeGestureBinding(2, volumeDoubleTapAction, value, volumeDoubleTapTargetLabel)
        }

    var volumeDoubleTapTargetLabel: String
        get() = volumeGestureBinding(2).targetLabel
        set(value) {
            setVolumeGestureBinding(2, volumeDoubleTapAction, volumeDoubleTapTargetId, value)
        }

    fun setVolumeDoubleTapConfig(action: String, targetId: String = "", targetLabel: String = "") {
        setVolumeGestureBinding(2, action, targetId, targetLabel)
    }

    fun volumeGestureBinding(taps: Int): VolumeGestureBinding {
        val normalizedTaps = taps.coerceIn(1, 3)
        val defaultAction = when (normalizedTaps) {
            1 -> ACTION_PAUSE_RESUME
            2 -> DOUBLE_TAP_PLAY
            else -> DOUBLE_TAP_NONE
        }
        val actionKey = gestureActionKey(normalizedTaps)
        val targetIdKey = gestureTargetIdKey(normalizedTaps)
        val targetLabelKey = gestureTargetLabelKey(normalizedTaps)
        return VolumeGestureBinding(
            action = prefs.getString(actionKey, defaultAction).orEmpty().trim().ifEmpty { defaultAction },
            targetId = prefs.getString(targetIdKey, "").orEmpty().trim(),
            targetLabel = prefs.getString(targetLabelKey, "").orEmpty().trim()
        )
    }

    fun setVolumeGestureBinding(
        taps: Int,
        action: String,
        targetId: String = "",
        targetLabel: String = ""
    ) {
        val normalizedTaps = taps.coerceIn(1, 3)
        val normalizedAction = action.trim().ifEmpty {
            if (normalizedTaps == 3) DOUBLE_TAP_NONE else ACTION_PAUSE_RESUME
        }
        prefs.edit()
            .putString(gestureActionKey(normalizedTaps), normalizedAction)
            .putString(gestureTargetIdKey(normalizedTaps), targetId.trim())
            .putString(gestureTargetLabelKey(normalizedTaps), targetLabel.trim())
            .apply()
    }

    val deviceId: String
        get() {
            val existing = prefs.getString(KEY_DEVICE_ID, "").orEmpty().trim()
            if (UUID_PATTERN.matches(existing)) {
                return existing
            }
            val generated = UUID.randomUUID().toString()
            prefs.edit().putString(KEY_DEVICE_ID, generated).apply()
            return generated
        }

    var selectedPrinterId: String
        get() = prefs.getString(KEY_SELECTED_PRINTER_ID, "").orEmpty().trim()
            .takeUnless { it.equals(ALL_PRINTERS_ID, ignoreCase = true) }.orEmpty()
        set(value) {
            val normalized = value.trim().takeUnless { it.equals(ALL_PRINTERS_ID, ignoreCase = true) }.orEmpty()
            prefs.edit().putString(KEY_SELECTED_PRINTER_ID, normalized).apply()
        }

    var selectedPrinterName: String
        get() {
            val selectedId = selectedPrinterId
            if (selectedId.isBlank()) return DEFAULT_NO_PRINTER_NAME
            return prefs.getString(KEY_SELECTED_PRINTER_NAME, "").orEmpty().trim().ifEmpty { selectedId }
        }
        set(value) {
            val normalized = value.trim().ifEmpty { DEFAULT_NO_PRINTER_NAME }
            prefs.edit().putString(KEY_SELECTED_PRINTER_NAME, normalized).apply()
        }

    fun selectPrinter(printerId: String, printerName: String) {
        val requestedId = printerId.trim()
        val normalizedId = requestedId.takeUnless { it.isEmpty() || it.equals(ALL_PRINTERS_ID, ignoreCase = true) }.orEmpty()
        val normalizedName = if (normalizedId.isEmpty()) DEFAULT_NO_PRINTER_NAME else printerName.trim().ifEmpty { normalizedId }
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
        if (selected.isBlank()) return null
        return printers.firstOrNull { it.printerId == selected }?.customMacros?.firstOrNull()
    }

    fun findMacroForSelectedPrinter(macroId: String): CustomMacro? {
        val cleanId = macroId.trim()
        if (cleanId.isEmpty()) return null
        val printers = loadCachedPrinters()
        val selected = selectedPrinterId
        if (selected.isBlank()) return null
        return printers.firstOrNull { it.printerId == selected }
            ?.customMacros
            ?.firstOrNull { it.id == cleanId }
    }

    fun findSequenceForSelectedPrinter(sequenceId: String): MacroSequence? {
        val cleanId = sequenceId.trim()
        if (cleanId.isEmpty()) return null
        val printers = loadCachedPrinters()
        val selected = selectedPrinterId
        if (selected.isBlank()) return null
        return printers.firstOrNull { it.printerId == selected }
            ?.macroSequences
            ?.firstOrNull { it.id == cleanId }
    }

    fun selectedPrinter(): PrinterNode? {
        val selectedId = selectedPrinterId
        if (selectedId.isBlank()) return null
        return loadCachedPrinters().firstOrNull { it.printerId == selectedId }
    }

    private fun gestureActionKey(taps: Int): String = when (taps) {
        1 -> KEY_VOLUME_SINGLE_TAP
        2 -> KEY_VOLUME_DOUBLE_TAP
        else -> KEY_VOLUME_TRIPLE_TAP
    }

    private fun gestureTargetIdKey(taps: Int): String = when (taps) {
        1 -> KEY_VOLUME_SINGLE_TAP_TARGET_ID
        2 -> KEY_VOLUME_DOUBLE_TAP_TARGET_ID
        else -> KEY_VOLUME_TRIPLE_TAP_TARGET_ID
    }

    private fun gestureTargetLabelKey(taps: Int): String = when (taps) {
        1 -> KEY_VOLUME_SINGLE_TAP_TARGET_LABEL
        2 -> KEY_VOLUME_DOUBLE_TAP_TARGET_LABEL
        else -> KEY_VOLUME_TRIPLE_TAP_TARGET_LABEL
    }

    fun isPaired(): Boolean {
        val hasScopeAndSession = organizationId.isNotEmpty() && branchId.isNotEmpty() &&
            supabaseUrl.isNotEmpty() && supabaseKey.isNotEmpty() &&
            accessToken.isNotEmpty() && refreshToken.isNotEmpty()
        if (!hasScopeAndSession) return false
        return if (isGoogleStaffMode()) {
            UUID_PATTERN.matches(authUserId)
        } else {
            enrolledDeviceId == deviceId
        }
    }

    fun hasPendingEnrollment(): Boolean {
        return pendingEnrollmentCode.isNotEmpty() && supabaseUrl.isNotEmpty() && supabaseKey.isNotEmpty()
    }

    fun completeGoogleStaffSignIn(
        accessToken: String,
        refreshToken: String,
        expiresInSeconds: Long,
        organizationId: String,
        branchId: String,
        supabaseUrl: String = this.supabaseUrl,
        anonKey: String = this.supabaseKey
    ): Boolean {
        if (accessToken.isBlank() || refreshToken.isBlank() ||
            organizationId.isBlank() || branchId.isBlank() ||
            supabaseUrl.isBlank() || anonKey.isBlank()
        ) return false

        val previousBranchId = this.branchId
        prefs.edit()
            .putString(KEY_SUPABASE_URL, supabaseUrl.trim().trimEnd('/'))
            .putString(KEY_SUPABASE_KEY, anonKey.trim())
            .putString(KEY_AUTH_MODE, AUTH_MODE_GOOGLE_STAFF)
            .putString(KEY_ORGANIZATION_ID, organizationId.trim())
            .putString(KEY_BRANCH_ID, branchId.trim())
            .remove(KEY_ENROLLED_DEVICE_ID)
            .putLong(KEY_ACCESS_TOKEN_EXPIRES_AT, System.currentTimeMillis() + expiresInSeconds.coerceAtLeast(0L) * 1000L)
            .apply()
        val secretsSaved = putEncryptedSecret(KEY_ACCESS_TOKEN, accessToken) &&
            putEncryptedSecret(KEY_REFRESH_TOKEN, refreshToken)
        if (!secretsSaved) {
            clearAuthSession()
            return false
        }
        pendingEnrollmentCode = ""
        pendingPkceVerifier = ""
        if (previousBranchId.isNotBlank() && previousBranchId != branchId) {
            selectPrinter("", "")
            saveCachedPrinters(emptyList())
        }
        return true
    }

    fun importLanQrUri(raw: String): Boolean {
        val cleaned = raw.trim().trim('"', '\'')
        if (!cleaned.startsWith("vc-lan://", ignoreCase = true)) return false
        return try {
            val uri = Uri.parse(cleaned)
            val host = uri.host?.trim().orEmpty()
            if (host.isBlank()) return false
            val port = if (uri.port in 1..65535) uri.port else 47821
            val token = uri.getQueryParameter("token")?.trim().orEmpty()
            if (token.isBlank()) return false
            lanHost = "$host:$port"
            lanToken = token
            true
        } catch (_: Exception) {
            false
        }
    }

    fun completeEnrollment(
        accessToken: String,
        refreshToken: String,
        expiresInSeconds: Long,
        organizationId: String,
        branchId: String,
        enrolledDeviceId: String,
        supabaseUrl: String = this.supabaseUrl,
        anonKey: String = this.supabaseKey,
        printerId: String = ""
    ): Boolean {
        if (accessToken.isBlank() || refreshToken.isBlank() ||
            organizationId.isBlank() || branchId.isBlank() ||
            supabaseUrl.isBlank() || anonKey.isBlank()
        ) return false

        val previousBranchId = this.branchId
        val editor = prefs.edit()
            .putString(KEY_SUPABASE_URL, supabaseUrl.trim().trimEnd('/'))
            .putString(KEY_SUPABASE_KEY, anonKey.trim())
            .putString(KEY_AUTH_MODE, AUTH_MODE_PAIRED_DEVICE)
            .putString(KEY_ORGANIZATION_ID, organizationId.trim())
            .putString(KEY_BRANCH_ID, branchId.trim())
            .putString(KEY_ENROLLED_DEVICE_ID, enrolledDeviceId.trim().ifBlank { deviceId })
            .putLong(KEY_ACCESS_TOKEN_EXPIRES_AT, System.currentTimeMillis() + expiresInSeconds.coerceAtLeast(0L) * 1000L)
        editor.apply()
        val secretsSaved = putEncryptedSecret(KEY_ACCESS_TOKEN, accessToken) &&
            putEncryptedSecret(KEY_REFRESH_TOKEN, refreshToken)
        if (!secretsSaved) {
            clearAuthSession()
            return false
        }
        pendingEnrollmentCode = ""
        if (previousBranchId.isNotBlank() && previousBranchId != branchId) {
            selectPrinter("", "")
        }
        if (printerId.isNotBlank()) {
            val knownPrinter = loadCachedPrinters().firstOrNull {
                it.printerId == printerId.trim() && (it.branchId.isBlank() || it.branchId == branchId)
            }
            selectPrinter(printerId.trim(), knownPrinter?.printerName ?: printerId.trim())
        }
        return true
    }

    fun updateAuthTokens(accessToken: String, refreshToken: String, expiresInSeconds: Long): Boolean {
        if (accessToken.isBlank() || refreshToken.isBlank()) return false
        val saved = putEncryptedSecret(KEY_ACCESS_TOKEN, accessToken) &&
            putEncryptedSecret(KEY_REFRESH_TOKEN, refreshToken)
        if (!saved) return false
        prefs.edit()
            .putLong(KEY_ACCESS_TOKEN_EXPIRES_AT, System.currentTimeMillis() + expiresInSeconds.coerceAtLeast(0L) * 1000L)
            .apply()
        return true
    }

    fun clearAuthSession() {
        putEncryptedSecret(KEY_ACCESS_TOKEN, "")
        putEncryptedSecret(KEY_REFRESH_TOKEN, "")
        putEncryptedSecret(KEY_PENDING_PKCE_VERIFIER, "")
        prefs.edit()
            .remove(KEY_ACCESS_TOKEN_EXPIRES_AT)
            .remove(KEY_ORGANIZATION_ID)
            .remove(KEY_BRANCH_ID)
            .remove(KEY_ENROLLED_DEVICE_ID)
            .remove(KEY_AUTH_MODE)
            .apply()
    }

    private fun putEncryptedSecret(preferenceKey: String, value: String): Boolean {
        if (value.isBlank()) {
            prefs.edit().remove(preferenceKey).apply()
            return true
        }
        return try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateEncryptionKey())
            val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
            val combined = cipher.iv + encrypted
            prefs.edit()
                .putString(preferenceKey, Base64.encodeToString(combined, Base64.NO_WRAP))
                .apply()
            true
        } catch (_: Exception) {
            prefs.edit().remove(preferenceKey).apply()
            false
        }
    }

    private fun getEncryptedSecret(preferenceKey: String): String {
        val encoded = prefs.getString(preferenceKey, "").orEmpty()
        if (encoded.isBlank()) return ""
        return try {
            val combined = Base64.decode(encoded, Base64.NO_WRAP)
            if (combined.size <= GCM_IV_LENGTH_BYTES) return ""
            val iv = combined.copyOfRange(0, GCM_IV_LENGTH_BYTES)
            val ciphertext = combined.copyOfRange(GCM_IV_LENGTH_BYTES, combined.size)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateEncryptionKey(), GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
            String(cipher.doFinal(ciphertext), Charsets.UTF_8)
        } catch (_: Exception) {
            prefs.edit().remove(preferenceKey).apply()
            ""
        }
    }

    private fun getOrCreateEncryptionKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        (keyStore.getKey(KEYSTORE_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                KEYSTORE_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }

    /**
     * Decodes a setup link (`vc-control://setup?d=<base64url>`, `vc-impresoras://setup?d=<base64url>`, or `vc-letop://setup?d=<base64url>`)
     * containing UTF-8 JSON with `code`, `url`, `key` (and optional `webUrl`), validates it, and stages it for one-time enrollment.
     */
    fun importSetupPayload(raw: String): Boolean {
        val cleaned = raw.trim().trim('"', '\'')
        if (cleaned.isEmpty()) {
            return false
        }

        val jsonText = try {
            when {
                cleaned.startsWith("vc-control://", ignoreCase = true) ||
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
                .putString(KEY_SUPABASE_URL, url)
                .putString(KEY_SUPABASE_KEY, key)

            if (optionalWeb.startsWith("https://", ignoreCase = true) || optionalWeb.startsWith("http://", ignoreCase = true)) {
                editor.putString(KEY_WEB_URL, optionalWeb)
            }
            editor.apply()
            clearAuthSession()
            // Do not expose a previous branch's selection while this phone is being paired again.
            selectPrinter("", "")
            saveCachedPrinters(emptyList())
            pendingEnrollmentCode = code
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
        const val DEFAULT_SUPABASE_URL = "https://iomdmclkimfmvlzcrkyz.supabase.co"
        const val DEFAULT_SUPABASE_KEY = "sb_publishable_3NXz4lgwzTae9dC2S5NMLA_EOFQedMc"
        const val AUTH_MODE_PAIRED_DEVICE = "paired_device"
        const val AUTH_MODE_GOOGLE_STAFF = "google_staff"

        const val ALL_PRINTERS_ID = "ALL"
        const val DEFAULT_ALL_PRINTERS_NAME = "Todas las impresoras"
        const val DEFAULT_NO_PRINTER_NAME = "Selecciona una impresora"

        const val ACTION_PAUSE_RESUME = "pause_resume"
        const val ACTION_PLAY = "play"
        const val ACTION_CANCEL = "cancel"
        const val ACTION_CAPTURE_SCREENSHOT = "capture_screenshot"

        const val DOUBLE_TAP_PLAY = "play"
        const val DOUBLE_TAP_FIRST_MACRO = "first_macro"
        const val DOUBLE_TAP_CUSTOM_MACRO = "custom_macro"
        const val DOUBLE_TAP_SEQUENCE = "run_sequence"
        const val DOUBLE_TAP_SCREENSHOT = "capture_screenshot"
        const val DOUBLE_TAP_NONE = "none"

        private const val PREFS_NAME = "letop_remote_prefs"
        private const val KEY_PAIR_CODE = "pair_code"
        private const val KEY_PENDING_ENROLLMENT_CODE = "pending_enrollment_code_enc"
        private const val KEY_SUPABASE_URL = "supabase_url"
        private const val KEY_SUPABASE_KEY = "supabase_key"
        private const val KEY_ACCESS_TOKEN = "access_token_enc"
        private const val KEY_REFRESH_TOKEN = "refresh_token_enc"
        private const val KEY_ACCESS_TOKEN_EXPIRES_AT = "access_token_expires_at"
        private const val KEY_ORGANIZATION_ID = "organization_id"
        private const val KEY_BRANCH_ID = "branch_id"
        private const val KEY_ENROLLED_DEVICE_ID = "enrolled_device_id"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEYSTORE_ALIAS = "visualcorp_printer_controller_session_v1"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val GCM_IV_LENGTH_BYTES = 12
        private const val GCM_TAG_LENGTH_BITS = 128
        private const val KEY_WEB_URL = "web_url"
        private const val KEY_OPERATOR_NAME = "operator_name"
        private const val KEY_TTS_ENABLED = "tts_enabled"
        private const val KEY_VOLUME_DOUBLE_TAP = "volume_double_tap_action"
        private const val KEY_VOLUME_DOUBLE_TAP_TARGET_ID = "volume_double_tap_target_id"
        private const val KEY_VOLUME_DOUBLE_TAP_TARGET_LABEL = "volume_double_tap_target_label"
        private const val KEY_VOLUME_SINGLE_TAP = "volume_single_tap_action"
        private const val KEY_VOLUME_SINGLE_TAP_TARGET_ID = "volume_single_tap_target_id"
        private const val KEY_VOLUME_SINGLE_TAP_TARGET_LABEL = "volume_single_tap_target_label"
        private const val KEY_VOLUME_TRIPLE_TAP = "volume_triple_tap_action"
        private const val KEY_VOLUME_TRIPLE_TAP_TARGET_ID = "volume_triple_tap_target_id"
        private const val KEY_VOLUME_TRIPLE_TAP_TARGET_LABEL = "volume_triple_tap_target_label"
        private const val KEY_DEVICE_ID = "device_id"
        private val UUID_PATTERN = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
        private const val KEY_SELECTED_PRINTER_ID = "selected_printer_id"
        private const val KEY_SELECTED_PRINTER_NAME = "selected_printer_name"
        private const val KEY_CACHED_PRINTERS = "cached_printers"
        private const val KEY_LAN_HOST = "lan_host"
        private const val KEY_LAN_TOKEN = "lan_token_enc"
        private const val KEY_AUTH_MODE = "auth_mode"
        private const val KEY_PENDING_PKCE_VERIFIER = "pending_pkce_verifier_enc"
        private const val KEY_THEME_MODE = "theme_mode"
        private const val KEY_BG_NOTIFS_ENABLED = "bg_notifications_enabled"
        private const val KEY_LAST_NOTIFIED_ART_IDS = "last_notified_art_ids"
        private const val KEY_LAST_NOTIFIED_NOTIF_IDS = "last_notified_notif_ids"
        private const val KEY_LAST_SLA_ALERTED_IDS = "last_sla_alerted_ids"
        private const val KEY_LIVE_ROUTE_LABEL = "live_route_label"
        private const val KEY_VOLUME_BUTTON_FILTER = "volume_button_filter"
        private const val KEY_VOLUME_TAP_WINDOW_MS = "volume_tap_window_ms"
        private const val KEY_VOLUME_COOLDOWN_MS = "volume_cooldown_ms"
        private const val KEY_VOLUME_VIBRATE_ENABLED = "volume_vibrate_enabled"
        private const val KEY_AUTO_UPDATE_ENABLED = "auto_update_enabled"
        private const val KEY_LAST_NOTIFIED_UPDATE_VERSION = "last_notified_update_version"
        private const val KEY_VOLUME_MODULE_ENABLED = "volume_module_enabled"
    }

    var volumeModuleEnabled: Boolean
        get() = prefs.getBoolean(KEY_VOLUME_MODULE_ENABLED, true)
        set(value) {
            prefs.edit().putBoolean(KEY_VOLUME_MODULE_ENABLED, value).apply()
        }

    var autoUpdateEnabled: Boolean
        get() = prefs.getBoolean(KEY_AUTO_UPDATE_ENABLED, true)
        set(value) {
            prefs.edit().putBoolean(KEY_AUTO_UPDATE_ENABLED, value).apply()
        }

    var lastNotifiedUpdateVersion: String
        get() = prefs.getString(KEY_LAST_NOTIFIED_UPDATE_VERSION, "").orEmpty()
        set(value) {
            prefs.edit().putString(KEY_LAST_NOTIFIED_UPDATE_VERSION, value.trim()).apply()
        }

    var volumeButtonFilter: String
        get() = prefs.getString(KEY_VOLUME_BUTTON_FILTER, "both").orEmpty().ifBlank { "both" }
        set(value) {
            val clean = when (value) {
                "up", "down", "both" -> value
                else -> "both"
            }
            prefs.edit().putString(KEY_VOLUME_BUTTON_FILTER, clean).apply()
        }

    var volumeTapWindowMs: Long
        get() = prefs.getLong(KEY_VOLUME_TAP_WINDOW_MS, 420L).coerceIn(260L, 900L)
        set(value) {
            prefs.edit().putLong(KEY_VOLUME_TAP_WINDOW_MS, value.coerceIn(260L, 900L)).apply()
        }

    var volumeCooldownMs: Long
        get() = prefs.getLong(KEY_VOLUME_COOLDOWN_MS, 550L).coerceIn(300L, 4000L)
        set(value) {
            prefs.edit().putLong(KEY_VOLUME_COOLDOWN_MS, value.coerceIn(300L, 4000L)).apply()
        }

    var volumeVibrateEnabled: Boolean
        get() = prefs.getBoolean(KEY_VOLUME_VIBRATE_ENABLED, true)
        set(value) {
            prefs.edit().putBoolean(KEY_VOLUME_VIBRATE_ENABLED, value).apply()
        }

    var themeMode: String
        get() = prefs.getString(KEY_THEME_MODE, "dark").orEmpty().ifBlank { "dark" }
        set(value) {
            val clean = when (value) {
                "light", "dark", "system" -> value
                else -> "dark"
            }
            prefs.edit().putString(KEY_THEME_MODE, clean).apply()
        }

    var bgNotificationsEnabled: Boolean
        get() = prefs.getBoolean(KEY_BG_NOTIFS_ENABLED, true)
        set(value) {
            prefs.edit().putBoolean(KEY_BG_NOTIFS_ENABLED, value).apply()
        }

    var liveRouteLabel: String
        get() = prefs.getString(KEY_LIVE_ROUTE_LABEL, "").orEmpty()
        set(value) {
            prefs.edit().putString(KEY_LIVE_ROUTE_LABEL, value.trim().take(120)).apply()
        }

    private fun readIdSet(key: String): MutableSet<String> {
        val raw = prefs.getString(key, "").orEmpty()
        if (raw.isBlank()) return LinkedHashSet()
        return raw.split(",").map { it.trim() }.filter { it.isNotEmpty() }.toMutableSet()
    }

    private fun writeIdSet(key: String, ids: Set<String>, maxSize: Int = 200) {
        val trimmed = ids.toList().takeLast(maxSize)
        prefs.edit().putString(key, trimmed.joinToString(",")).apply()
    }

    fun getLastNotifiedArtIds(): MutableSet<String> = readIdSet(KEY_LAST_NOTIFIED_ART_IDS)
    fun saveLastNotifiedArtIds(ids: Set<String>) = writeIdSet(KEY_LAST_NOTIFIED_ART_IDS, ids)

    fun getLastNotifiedNotifIds(): MutableSet<String> = readIdSet(KEY_LAST_NOTIFIED_NOTIF_IDS)
    fun saveLastNotifiedNotifIds(ids: Set<String>) = writeIdSet(KEY_LAST_NOTIFIED_NOTIF_IDS, ids)

    fun getLastSlaAlertedIds(): MutableSet<String> = readIdSet(KEY_LAST_SLA_ALERTED_IDS)
    fun saveLastSlaAlertedIds(ids: Set<String>) = writeIdSet(KEY_LAST_SLA_ALERTED_IDS, ids)
}

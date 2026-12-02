package com.visualcorp.letopremote

import org.json.JSONArray
import org.json.JSONObject

data class CustomMacro(
    val id: String,
    val label: String,
    val action: String = "custom_macro",
    val type: String = "click",
    val icon: String = "zap",
    val color: String = "cyan",
    val pinned: Boolean = true,
    val systemAction: String = "",
    val ready: Boolean = true
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("label", label)
        if (action.isNotBlank()) put("action", action)
        if (type.isNotBlank()) put("type", type)
        if (icon.isNotBlank()) put("icon", icon)
        if (color.isNotBlank()) put("color", color)
        put("pinned", pinned)
        if (systemAction.isNotBlank()) put("systemAction", systemAction)
        put("ready", ready)
    }

    companion object {
        fun fromJson(obj: JSONObject?): CustomMacro? {
            if (obj == null) return null
            val id = obj.safeString("id").ifBlank { obj.safeString("key") }
            val label = obj.safeString("label").ifBlank { obj.safeString("name") }.ifBlank { id }
            if (id.isBlank() && label.isBlank()) return null
            val action = obj.safeString("action").ifBlank { "custom_macro" }
            val type = obj.safeString("type").ifBlank { "click" }
            val icon = obj.safeString("icon").ifBlank { "zap" }
            val color = obj.safeString("color").ifBlank { "cyan" }
            val pinned = if (obj.has("pinned") && !obj.isNull("pinned")) obj.optBoolean("pinned", true) else true
            val systemAction = obj.safeString("systemAction")
            val ready = if (obj.has("ready") && !obj.isNull("ready")) obj.optBoolean("ready", true) else true
            return CustomMacro(
                id = id.ifBlank { label },
                label = label,
                action = action,
                type = type,
                icon = icon,
                color = color,
                pinned = pinned,
                systemAction = systemAction,
                ready = ready
            )
        }
    }
}

typealias RemoteMacro = CustomMacro

data class MacroSequence(
    val id: String,
    val name: String,
    val description: String = "",
    val stepsCount: Int = 0,
    val icon: String = "sparkles",
    val color: String = "violet",
    val pinned: Boolean = true
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("name", name)
        if (description.isNotBlank()) put("description", description)
        if (stepsCount > 0) put("stepsCount", stepsCount)
        if (icon.isNotBlank()) put("icon", icon)
        if (color.isNotBlank()) put("color", color)
        put("pinned", pinned)
    }

    companion object {
        fun fromJson(obj: JSONObject?): MacroSequence? {
            if (obj == null) return null
            val id = obj.safeString("id").ifBlank { obj.safeString("sequenceId") }
            val name = obj.safeString("name")
                .ifBlank { obj.safeString("label") }
                .ifBlank { obj.safeString("title") }
                .ifBlank { id }
            if (id.isBlank() && name.isBlank()) return null
            val stepsArr = obj.optJSONArray("steps")
            val stepsCount = when {
                stepsArr != null -> stepsArr.length()
                !obj.isNull("stepsCount") -> obj.optInt("stepsCount", 0)
                else -> 0
            }
            val icon = obj.safeString("icon").ifBlank { "sparkles" }
            val color = obj.safeString("color").ifBlank { "violet" }
            val pinned = if (obj.has("pinned") && !obj.isNull("pinned")) obj.optBoolean("pinned", true) else true
            return MacroSequence(
                id = id.ifBlank { name },
                name = name,
                description = obj.safeString("description").ifBlank { obj.safeString("summary") },
                stepsCount = stepsCount.coerceAtLeast(0),
                icon = icon,
                color = color,
                pinned = pinned
            )
        }
    }
}

typealias RemoteSequence = MacroSequence

data class WatchdogAlert(
    val id: String = "",
    val title: String = "",
    val message: String = "",
    val severity: String = "critical",
    val printerId: String = "",
    val printerName: String = "",
    val machineName: String = "",
    val timestamp: String = ""
) {
    fun hasContent(): Boolean = title.isNotBlank() || message.isNotBlank()

    fun displayHeadline(): String {
        val origin = printerName.ifBlank { machineName }
        val main = title.ifBlank { message }.ifBlank { "Alerta de impresora" }
        return if (origin.isNotBlank()) "$origin · $main" else main
    }

    fun displayBody(): String {
        return when {
            title.isNotBlank() && message.isNotBlank() && title != message -> "$title — $message"
            message.isNotBlank() -> message
            title.isNotBlank() -> title
            else -> "El Watchdog detectó una ventana o error en la impresora."
        }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("title", title)
        put("message", message)
        put("severity", severity)
        put("printerId", printerId)
        put("printerName", printerName)
        put("machineName", machineName)
        put("timestamp", timestamp)
    }

    companion object {
        fun fromAny(
            raw: Any?,
            fallbackPrinterId: String = "",
            fallbackPrinterName: String = "",
            fallbackMachineName: String = ""
        ): WatchdogAlert? {
            return when (raw) {
                is JSONObject -> fromJson(raw, fallbackPrinterId, fallbackPrinterName, fallbackMachineName)
                is String -> {
                    val trimmed = raw.trim()
                    if (trimmed.isEmpty() || trimmed == "null") null
                    else WatchdogAlert(
                        id = trimmed.hashCode().toString(),
                        title = "Alerta Watchdog",
                        message = trimmed,
                        severity = "critical",
                        printerId = fallbackPrinterId,
                        printerName = fallbackPrinterName,
                        machineName = fallbackMachineName
                    )
                }
                else -> null
            }
        }

        fun fromJson(
            obj: JSONObject?,
            fallbackPrinterId: String = "",
            fallbackPrinterName: String = "",
            fallbackMachineName: String = ""
        ): WatchdogAlert? {
            if (obj == null) return null
            val title = obj.safeString("title")
                .ifBlank { obj.safeString("windowTitle") }
                .ifBlank { obj.safeString("type") }
                .ifBlank { obj.safeString("code") }
            val message = obj.safeString("message")
                .ifBlank { obj.safeString("detail") }
                .ifBlank { obj.safeString("text") }
                .ifBlank { obj.safeString("reason") }
            if (title.isBlank() && message.isBlank()) return null

            val machine = obj.safeString("machineName").ifBlank { fallbackMachineName }
            val printerId = obj.safeString("printerId").ifBlank { fallbackPrinterId }.ifBlank { machine }
            val printerName = obj.safeString("printerName")
                .ifBlank { fallbackPrinterName }
                .ifBlank { machine }
                .ifBlank { printerId }
            val severity = obj.safeString("severity").ifBlank { obj.safeString("level") }.ifBlank { "critical" }
            val timestamp = obj.safeString("timestamp").ifBlank { obj.safeString("detectedAt") }
            val id = obj.safeString("id").ifBlank { "$printerId:$title:$message".hashCode().toString() }

            return WatchdogAlert(
                id = id,
                title = title,
                message = message,
                severity = severity,
                printerId = printerId,
                printerName = printerName,
                machineName = machine,
                timestamp = timestamp
            )
        }
    }
}

data class PrinterTelemetry(
    val state: String = "",
    val jobName: String = "",
    val progressPercent: Int? = null,
    val etaMinutes: Int? = null,
    val metersToday: Double? = null,
    val needsMaintenance: Boolean = false,
    val maintenanceMessage: String = "",
    val copies: String = "",
    val speed: String = "",
    val inkSummary: String = "",
    val summary: String = ""
) {
    fun hasVisibleData(): Boolean {
        return state.isNotBlank() ||
            jobName.isNotBlank() ||
            progressPercent != null ||
            etaMinutes != null ||
            metersToday != null ||
            needsMaintenance ||
            maintenanceMessage.isNotBlank() ||
            copies.isNotBlank() ||
            speed.isNotBlank() ||
            inkSummary.isNotBlank() ||
            summary.isNotBlank()
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("state", state)
        put("jobName", jobName)
        if (progressPercent != null) put("progressPercent", progressPercent)
        if (etaMinutes != null) put("etaMinutes", etaMinutes)
        if (metersToday != null) put("metersToday", metersToday)
        put("needsMaintenance", needsMaintenance)
        if (maintenanceMessage.isNotBlank()) put("maintenanceMessage", maintenanceMessage)
        put("copies", copies)
        put("speed", speed)
        put("inkSummary", inkSummary)
        put("summary", summary)
    }

    companion object {
        fun fromJson(obj: JSONObject?, parentMeta: JSONObject? = null): PrinterTelemetry? {
            val src = obj ?: parentMeta ?: return null
            val state = src.safeString("state")
                .ifBlank { src.safeString("detectedStatusText") }
                .ifBlank { src.safeString("status") }
                .ifBlank { src.safeString("printState") }
            val jobName = src.safeString("jobName")
                .ifBlank { src.safeString("activeJobTitle") }
                .ifBlank { src.safeString("currentJob") }
                .ifBlank { src.safeString("fileName") }
                .ifBlank { src.safeString("job") }

            val progressPercent = readOptionalInt(obj, parentMeta, "progressPercent", "progress", "percent")
                ?.coerceIn(0, 100)
            val etaMinutes = readOptionalInt(obj, parentMeta, "etaMinutes", "eta", "remainingMinutes")
                ?.coerceAtLeast(0)
            val metersToday = readOptionalDouble(obj, parentMeta, "metersToday", "dailyMeters", "printedMetersToday")
                ?.takeIf { it >= 0.0 }
            val needsMaintenance = readOptionalBoolean(obj, parentMeta, "needsMaintenance", "maintenanceRequired")
            val maintenanceMessage = (obj?.safeString("maintenanceMessage").orEmpty())
                .ifBlank { obj?.safeString("maintenanceReason").orEmpty() }
                .ifBlank { parentMeta?.safeString("maintenanceMessage").orEmpty() }

            val copies = src.safeString("copies")
            val speed = src.safeString("speed")
            val inkFromReadings = formatReadingsArray(src.optJSONArray("inkReadings"))
            val metersFromReadings = formatReadingsArray(src.optJSONArray("metersReadings"))
            val inkSummary = src.safeString("inkSummary")
                .ifBlank { src.safeString("ink") }
                .ifBlank { inkFromReadings }
            val summary = listOf(
                src.safeString("summary")
                    .ifBlank { src.safeString("message") }
                    .ifBlank { src.safeString("detail") },
                if (metersFromReadings.isNotBlank()) "Metros: $metersFromReadings" else "",
                src.safeString("lastLogLine")
            ).filter { it.isNotBlank() }.joinToString(" · ")

            val telemetry = PrinterTelemetry(
                state = state,
                jobName = jobName,
                progressPercent = progressPercent,
                etaMinutes = etaMinutes,
                metersToday = metersToday,
                needsMaintenance = needsMaintenance,
                maintenanceMessage = maintenanceMessage,
                copies = copies,
                speed = speed,
                inkSummary = inkSummary,
                summary = summary
            )
            return if (telemetry.hasVisibleData()) telemetry else null
        }

        private fun readOptionalInt(primary: JSONObject?, fallback: JSONObject?, vararg keys: String): Int? {
            for (source in listOfNotNull(primary, fallback)) {
                for (key in keys) {
                    if (source.has(key) && !source.isNull(key)) {
                        val value = source.optDouble(key, Double.NaN)
                        if (!value.isNaN()) return value.toInt()
                    }
                }
            }
            return null
        }

        private fun readOptionalDouble(primary: JSONObject?, fallback: JSONObject?, vararg keys: String): Double? {
            for (source in listOfNotNull(primary, fallback)) {
                for (key in keys) {
                    if (source.has(key) && !source.isNull(key)) {
                        val value = source.optDouble(key, Double.NaN)
                        if (!value.isNaN()) return value
                    }
                }
            }
            return null
        }

        private fun readOptionalBoolean(primary: JSONObject?, fallback: JSONObject?, vararg keys: String): Boolean {
            for (source in listOfNotNull(primary, fallback)) {
                for (key in keys) {
                    if (source.has(key) && !source.isNull(key)) {
                        if (source.optBoolean(key, false)) return true
                    }
                }
            }
            return false
        }

        private fun formatReadingsArray(arr: JSONArray?): String {
            if (arr == null || arr.length() == 0) return ""
            val parts = mutableListOf<String>()
            val limit = minOf(arr.length(), 4)
            for (i in 0 until limit) {
                val item = arr.opt(i)
                when (item) {
                    is JSONObject -> {
                        val label = item.safeString("label")
                        val value = item.safeString("value")
                        val combined = listOf(label, value).filter { it.isNotBlank() }.joinToString(": ")
                        if (combined.isNotBlank()) parts.add(combined)
                    }
                    is String -> if (item.isNotBlank()) parts.add(item.trim())
                }
            }
            return parts.joinToString(", ")
        }
    }
}

data class PrinterNode(
    val presenceKey: String,
    val printerId: String,
    val branchId: String = "",
    val deviceId: String = "",
    /** UUID row in printer_control_targets; optional for bridges that require REST resolution. */
    val targetId: String = "",
    /** Equipment asset UUID; defaults to the bridge's printerId for the current protocol. */
    val printerAssetId: String = "",
    /** Active program profile UUID; required by durable macro and sequence commands. */
    val programProfileId: String = "",
    val printerName: String,
    val machineName: String,
    val targetProcessName: String,
    val targetWindowTitle: String,
    val appRunning: Boolean,
    val uipiBlocked: Boolean,
    val allCalibrated: Boolean,
    val appVersion: String = "",
    val updatedAt: String = "",
    val customMacros: List<CustomMacro> = emptyList(),
    val macroSequences: List<MacroSequence> = emptyList(),
    val activeAlert: WatchdogAlert? = null,
    val telemetry: PrinterTelemetry? = null,
    val online: Boolean = true
) {
    val progressPercent: Int?
        get() = telemetry?.progressPercent

    val etaMinutes: Int?
        get() = telemetry?.etaMinutes

    val metersToday: Double?
        get() = telemetry?.metersToday

    val needsMaintenance: Boolean
        get() = telemetry?.needsMaintenance == true

    fun toJson(): JSONObject = JSONObject().apply {
        put("presenceKey", presenceKey)
        put("printerId", printerId)
        if (branchId.isNotBlank()) put("branchId", branchId)
        if (deviceId.isNotBlank()) put("deviceId", deviceId)
        if (targetId.isNotBlank()) put("targetId", targetId)
        if (printerAssetId.isNotBlank()) put("printerAssetId", printerAssetId)
        if (programProfileId.isNotBlank()) put("programProfileId", programProfileId)
        put("printerName", printerName)
        put("machineName", machineName)
        put("targetProcessName", targetProcessName)
        put("targetWindowTitle", targetWindowTitle)
        put("appRunning", appRunning)
        put("uipiBlocked", uipiBlocked)
        put("allCalibrated", allCalibrated)
        put("appVersion", appVersion)
        put("updatedAt", updatedAt)
        val macrosArr = JSONArray()
        customMacros.forEach { macrosArr.put(it.toJson()) }
        put("customMacros", macrosArr)
        val seqArr = JSONArray()
        macroSequences.forEach { seqArr.put(it.toJson()) }
        put("macroSequences", seqArr)
        if (activeAlert != null) {
            put("activeAlert", activeAlert.toJson())
        }
        if (telemetry != null) {
            put("telemetry", telemetry.toJson())
        }
    }

    companion object {
        fun fromPresenceMeta(presenceKey: String, meta: JSONObject, online: Boolean = true): PrinterNode? {
            val role = meta.safeString("role").lowercase()
            val clientType = meta.safeString("clientType").lowercase()
            if (presenceKey.startsWith("android-", ignoreCase = true) ||
                presenceKey.startsWith("web-", ignoreCase = true) ||
                presenceKey.startsWith("remote-", ignoreCase = true) ||
                role in setOf("remote", "controller", "android", "web") ||
                clientType in setOf("android", "web", "remote")
            ) {
                return null
            }

            val machineName = meta.safeString("machineName")
                .ifBlank { presenceKey.removePrefix("bridge-") }
            val printerId = meta.safeString("printerId")
                .ifBlank { machineName }
                .ifBlank { presenceKey }
            val branchId = meta.safeString("branchId")
            val deviceId = meta.safeString("deviceId")
            val targetId = meta.safeString("targetId")
            val printerAssetId = meta.safeString("printerAssetId").ifBlank { printerId }
            val programProfileId = meta.safeString("programProfileId")
            val printerName = meta.safeString("printerName")
                .ifBlank { machineName }
                .ifBlank { printerId }

            val targetProcessName = meta.safeString("targetProcessName")
                .ifBlank { meta.safeString("processName") }
                .ifBlank { "LETOP" }
            val targetWindowTitle = meta.safeString("targetWindowTitle")
                .ifBlank { meta.safeString("letopTitle") }
                .ifBlank { meta.safeString("windowTitle") }

            val appRunning = if (meta.has("appRunning")) {
                meta.optBoolean("appRunning", false)
            } else {
                meta.optBoolean("letopRunning", false)
            }

            val uipiBlocked = meta.optBoolean("uipiBlocked", false) ||
                meta.optBoolean("requiresAdmin", false)

            val calibratedObj = meta.optJSONObject("calibrated")
            val allCalibrated = if (meta.has("allCalibrated")) {
                meta.optBoolean("allCalibrated", false)
            } else if (calibratedObj != null) {
                calibratedObj.optBoolean("play", false) &&
                    calibratedObj.optBoolean("pause_resume", false) &&
                    calibratedObj.optBoolean("cancel", false)
            } else {
                false
            }

            val macros = mutableListOf<CustomMacro>()
            val macrosArr = meta.optJSONArray("customMacros") ?: meta.optJSONArray("macros")
            if (macrosArr != null) {
                for (i in 0 until macrosArr.length()) {
                    val m = CustomMacro.fromJson(macrosArr.optJSONObject(i))
                    if (m != null) macros.add(m)
                }
            }

            val sequences = mutableListOf<MacroSequence>()
            val seqArr = meta.optJSONArray("macroSequences") ?: meta.optJSONArray("sequences")
            if (seqArr != null) {
                for (i in 0 until seqArr.length()) {
                    val s = MacroSequence.fromJson(seqArr.optJSONObject(i))
                    if (s != null) sequences.add(s)
                }
            }

            val rawAlert = if (meta.has("activeAlert") && !meta.isNull("activeAlert")) {
                meta.opt("activeAlert")
            } else if (meta.has("watchdogAlert") && !meta.isNull("watchdogAlert")) {
                meta.opt("watchdogAlert")
            } else {
                null
            }
            val activeAlert = WatchdogAlert.fromAny(
                raw = rawAlert,
                fallbackPrinterId = printerId,
                fallbackPrinterName = printerName,
                fallbackMachineName = machineName
            )

            val telemetry = PrinterTelemetry.fromJson(meta.optJSONObject("telemetry"), parentMeta = meta)

            return PrinterNode(
                presenceKey = presenceKey,
                printerId = printerId,
                branchId = branchId,
                deviceId = deviceId,
                targetId = targetId,
                printerAssetId = printerAssetId,
                programProfileId = programProfileId,
                printerName = printerName,
                machineName = machineName,
                targetProcessName = targetProcessName,
                targetWindowTitle = targetWindowTitle,
                appRunning = appRunning,
                uipiBlocked = uipiBlocked,
                allCalibrated = allCalibrated,
                appVersion = meta.safeString("appVersion"),
                updatedAt = meta.safeString("updatedAt"),
                customMacros = macros,
                macroSequences = sequences,
                activeAlert = activeAlert,
                telemetry = telemetry,
                online = online
            )
        }

        fun fromCachedJson(obj: JSONObject?): PrinterNode? {
            if (obj == null) return null
            val key = obj.safeString("presenceKey").ifBlank { obj.safeString("printerId") }
            if (key.isBlank()) return null
            return fromPresenceMeta(key, obj, online = false)
        }
    }
}

data class AckEvent(
    val commandId: String,
    val action: String,
    val ok: Boolean,
    val message: String,
    val printerId: String,
    val printerName: String,
    val machineName: String,
    val timestamp: String,
    val screenshotDataUrl: String = ""
) {
    companion object {
        fun fromJson(obj: JSONObject): AckEvent {
            val machine = obj.safeString("machineName")
            val printerId = obj.safeString("printerId").ifBlank { machine }
            val printerName = obj.safeString("printerName").ifBlank { machine }.ifBlank { printerId }
            val screenshot = obj.safeString("screenshotDataUrl")
                .ifBlank { obj.safeString("screenshot") }
                .ifBlank { obj.safeString("imageDataUrl") }
                .ifBlank { obj.safeString("dataUrl") }
            return AckEvent(
                commandId = obj.safeString("commandId").ifBlank { obj.safeString("id") },
                action = obj.safeString("action"),
                ok = obj.optBoolean("ok", false),
                message = obj.safeString("message"),
                printerId = printerId,
                printerName = printerName,
                machineName = machine,
                timestamp = obj.safeString("timestamp"),
                screenshotDataUrl = screenshot
            )
        }
    }
}

internal fun JSONObject.safeString(key: String): String {
    if (!has(key) || isNull(key)) return ""
    val value = optString(key, "")
    return if (value == "null") "" else value.trim()
}

package com.visualcorp.letopremote

import android.os.Handler
import android.os.Looper
import android.util.Base64
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

data class ExecutiveSummary(
    val ok: Boolean,
    val salesCount: Int = 0,
    val salesTotal: Double = 0.0,
    val paidToday: Double = 0.0,
    val openCashSessions: Int = 0,
    val artPending: Int = 0,
    val artUrgent: Int = 0,
    val artPrinted7d: Int = 0,
    val onlinePcs: Int = 0,
    val message: String = "",
)

data class FleetPcNode(
    val deviceId: String,
    val displayName: String,
    val assignedPerson: String,
    val assignedArea: String,
    val stationRole: String,
    val hostname: String,
    val bridgeVersion: String,
    val lanIp: String,
    val tailscaleIp: String,
    val cpuPercent: Int?,
    val ramPercent: Int?,
    val diskFreeGb: Double?,
    val mountedDrives: List<String>,
    val online: Boolean,
    val updatedAt: String,
    val linkedTargetId: String = "",
    val linkedPrinterAssetId: String = "",
)

data class RemoteScriptPreset(
    val key: String,
    val label: String,
    val title: String,
    val scriptBody: String,
    val runAsAdmin: Boolean = true,
)

data class RemoteScriptResult(
    val id: String,
    val status: String,
    val exitCode: Int?,
    val stdout: String,
    val stderr: String,
)

object FleetAdminClient {

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val executor = Executors.newFixedThreadPool(3)

    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(10, TimeUnit.SECONDS)
        .build()

    val PRESETS: List<RemoteScriptPreset> = listOf(
        RemoteScriptPreset(
            key = "smb_win11",
            label = "SMB Win11 + Montar W:",
            title = "Habilitar SMB Win11 y montar W:",
            scriptBody = "Set-SmbClientConfiguration -EnableInsecureGuestLogons \$true -RequireSecuritySignature \$false -Force; New-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanWorkstation\\Parameters' -Name 'AllowInsecureGuestAuth' -PropertyType DWord -Value 1 -Force | Out-Null; Remove-SmbMapping -LocalPath 'W:' -Force -UpdateProfile -ErrorAction SilentlyContinue; New-SmbMapping -LocalPath 'W:' -RemotePath '\\\\192.168.0.102\\NEW ARTES FINALES' -Persistent \$true",
            runAsAdmin = true,
        ),
        RemoteScriptPreset(
            key = "mouse",
            label = "Reparar Mouse / USB",
            title = "Reparar Mouse / USB y HID",
            scriptBody = "Get-PnpDevice -Class Mouse,HIDClass | Where-Object { \$_.Status -ne 'OK' } | Disable-PnpDevice -Confirm:\$false -ErrorAction SilentlyContinue; Get-PnpDevice -Class Mouse,HIDClass | Enable-PnpDevice -Confirm:\$false -ErrorAction SilentlyContinue; pnputil /scan-devices",
            runAsAdmin = true,
        ),
        RemoteScriptPreset(
            key = "optimize",
            label = "Optimizar Windows",
            title = "Limpiar temporales y optimizar RAM",
            scriptBody = "Remove-Item \"\$env:TEMP\\*\" -Recurse -Force -ErrorAction SilentlyContinue; ipconfig /flushdns; [System.GC]::Collect(); Get-PSDrive C | Select-Object Name,@{N='LibreGB';E={[math]::Round(\$_.Free/1GB,2)}}",
            runAsAdmin = true,
        ),
        RemoteScriptPreset(
            key = "spooler",
            label = "Reiniciar Spooler",
            title = "Reiniciar cola de impresión (Spooler)",
            scriptBody = "Restart-Service -Name Spooler -Force; Get-Service Spooler | Format-Table Name,Status -AutoSize",
            runAsAdmin = true,
        ),
        RemoteScriptPreset(
            key = "tailscale",
            label = "Reconectar Tailscale",
            title = "Reconectar Tailscale y listar discos",
            scriptBody = "tailscale status; tailscale up --unattended; net use",
            runAsAdmin = true,
        ),
        RemoteScriptPreset(
            key = "procs",
            label = "Top Procesos CPU/RAM",
            title = "Top procesos por CPU y RAM",
            scriptBody = "Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 10 Name,Id,@{N='RAM_MB';E={[math]::Round(\$_.WorkingSet64/1MB,1)}},@{N='CPU_s';E={[math]::Round(\$_.CPU,1)}} | Format-Table -AutoSize",
            runAsAdmin = false,
        ),
    )

    private fun extractSubFromJwt(token: String): String {
        return try {
            val part = token.split('.').getOrNull(1).orEmpty().trim().trimEnd('=')
            if (part.isBlank()) return ""
            val decoded = Base64.decode(part, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            JSONObject(String(decoded, Charsets.UTF_8)).optString("sub", "").trim()
        } catch (_: Exception) {
            ""
        }
    }

    private fun safeErr(raw: String, fallback: String): String {
        return try {
            val obj = JSONObject(raw)
            obj.optString("message").ifBlank { obj.optString("error_description") }.ifBlank { fallback }
        } catch (_: Exception) {
            fallback
        }
    }

    fun fetchExecutiveSummary(
        configStore: ConfigStore,
        onResult: (ExecutiveSummary) -> Unit,
    ) {
        if (!configStore.isPaired()) {
            mainHandler.post { onResult(ExecutiveSummary(ok = false, message = "Sin sesión activa.")) }
            return
        }
        executor.execute {
            if (!ArtQueueClient.ensureFreshToken(configStore)) {
                mainHandler.post { onResult(ExecutiveSummary(ok = false, message = "Sesión expirada.")) }
                return@execute
            }
            val urlBase = configStore.supabaseUrl.trimEnd('/')
            val body = JSONObject().apply {
                put("p_organization_id", configStore.organizationId)
                put("p_branch_id", configStore.branchId.ifBlank { JSONObject.NULL })
            }.toString()
            val req = Request.Builder()
                .url("$urlBase/rest/v1/rpc/get_admin_executive_summary_for_bridge")
                .post(body.toRequestBody(jsonMediaType))
                .header("apikey", configStore.supabaseKey)
                .header("Authorization", "Bearer ${configStore.accessToken}")
                .header("Content-Type", "application/json")
                .build()
            try {
                client.newCall(req).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        val msg = safeErr(raw, "Resumen solo disponible para Admin (${resp.code}).")
                        mainHandler.post { onResult(ExecutiveSummary(ok = false, message = msg)) }
                        return@execute
                    }
                    val obj = JSONObject(raw)
                    val summary = ExecutiveSummary(
                        ok = obj.optBoolean("ok", true),
                        salesCount = obj.optInt("salesCount", 0),
                        salesTotal = obj.optDouble("salesTotal", 0.0),
                        paidToday = obj.optDouble("paidToday", 0.0),
                        openCashSessions = obj.optInt("openCashSessions", 0),
                        artPending = obj.optInt("artPending", 0),
                        artUrgent = obj.optInt("artUrgent", 0),
                        artPrinted7d = obj.optInt("artPrinted7d", 0),
                        onlinePcs = obj.optInt("onlinePcs", 0),
                        message = obj.optString("message", ""),
                    )
                    mainHandler.post { onResult(summary) }
                }
            } catch (e: Exception) {
                mainHandler.post {
                    onResult(ExecutiveSummary(ok = false, message = e.message ?: "Error consultando resumen."))
                }
            }
        }
    }

    fun fetchFleetNodes(
        configStore: ConfigStore,
        onResult: (ok: Boolean, nodes: List<FleetPcNode>, error: String) -> Unit,
    ) {
        if (!configStore.isPaired()) {
            mainHandler.post { onResult(false, emptyList(), "Empareja o inicia sesión primero.") }
            return
        }
        executor.execute {
            if (!ArtQueueClient.ensureFreshToken(configStore)) {
                mainHandler.post { onResult(false, emptyList(), "Sesión expirada.") }
                return@execute
            }
            val urlBase = configStore.supabaseUrl.trimEnd('/')
            val anonKey = configStore.supabaseKey
            val token = configStore.accessToken
            val orgId = configStore.organizationId
            val branchId = configStore.branchId

            try {
                val devUrl = "$urlBase/rest/v1/printer_controller_devices".toHttpUrlOrNull()?.newBuilder()
                    ?.addQueryParameter("select", "id,device_type,display_name,assigned_person,assigned_area,station_role,status,last_seen_at")
                    ?.addQueryParameter("organization_id", "eq.$orgId")
                    ?.addQueryParameter("branch_id", "eq.$branchId")
                    ?.addQueryParameter("status", "eq.active")
                    ?.build()
                val telUrl = "$urlBase/rest/v1/fleet_device_telemetry".toHttpUrlOrNull()?.newBuilder()
                    ?.addQueryParameter("select", "*")
                    ?.addQueryParameter("organization_id", "eq.$orgId")
                    ?.addQueryParameter("branch_id", "eq.$branchId")
                    ?.build()
                val tgtUrl = "$urlBase/rest/v1/printer_control_targets".toHttpUrlOrNull()?.newBuilder()
                    ?.addQueryParameter("select", "id,printer_asset_id,bridge_device_id,active")
                    ?.addQueryParameter("organization_id", "eq.$orgId")
                    ?.addQueryParameter("branch_id", "eq.$branchId")
                    ?.addQueryParameter("active", "eq.true")
                    ?.build()

                if (devUrl == null || telUrl == null || tgtUrl == null) {
                    mainHandler.post { onResult(false, emptyList(), "URL de Supabase inválida.") }
                    return@execute
                }

                fun getJsonArray(url: okhttp3.HttpUrl): JSONArray {
                    val req = Request.Builder()
                        .url(url)
                        .get()
                        .header("apikey", anonKey)
                        .header("Authorization", "Bearer $token")
                        .build()
                    client.newCall(req).execute().use { resp ->
                        val raw = resp.body?.string().orEmpty()
                        if (!resp.isSuccessful) throw IllegalStateException(safeErr(raw, "Error ${resp.code}"))
                        return if (raw.isBlank()) JSONArray() else JSONArray(raw)
                    }
                }

                val devArr = getJsonArray(devUrl)
                val telArr = getJsonArray(telUrl)
                val tgtArr = getJsonArray(tgtUrl)

                val telByDev = LinkedHashMap<String, JSONObject>()
                for (i in 0 until telArr.length()) {
                    val obj = telArr.optJSONObject(i) ?: continue
                    val did = obj.optString("device_id", "")
                    if (did.isNotBlank()) telByDev[did] = obj
                }

                val tgtByDev = LinkedHashMap<String, Pair<String, String>>()
                for (i in 0 until tgtArr.length()) {
                    val obj = tgtArr.optJSONObject(i) ?: continue
                    val did = obj.optString("bridge_device_id", "")
                    val tid = obj.optString("id", "")
                    val paid = obj.optString("printer_asset_id", "")
                    if (did.isNotBlank() && tid.isNotBlank() && !tgtByDev.containsKey(did)) {
                        tgtByDev[did] = tid to paid
                    }
                }

                val nowMs = System.currentTimeMillis()
                val nodes = ArrayList<FleetPcNode>()
                for (i in 0 until devArr.length()) {
                    val dev = devArr.optJSONObject(i) ?: continue
                    if (dev.optString("device_type") != "windows_bridge") continue
                    val did = dev.optString("id", "").trim()
                    if (did.isBlank()) continue
                    val tel = telByDev[did]
                    val updatedAt = tel?.optString("updated_at").orEmpty()
                        .ifBlank { dev.optString("last_seen_at").orEmpty() }
                    val updatedMs = ArtQueueClient.parseIsoMillis(updatedAt) ?: 0L
                    val online = updatedMs > 0L && (nowMs - updatedMs) < 3 * 60_000L

                    val mountedArr = tel?.optJSONArray("mounted_drives")
                    val mounted = ArrayList<String>()
                    if (mountedArr != null) {
                        for (j in 0 until mountedArr.length()) {
                            val d = mountedArr.optJSONObject(j) ?: continue
                            val letter = d.optString("letter", "").trim()
                            val st = d.optString("status", "").trim()
                            if (letter.isNotBlank()) {
                                mounted.add(if (st.isNotBlank() && st != "OK") "$letter($st)" else letter)
                            }
                        }
                    }

                    val targetPair = tgtByDev[did]
                    nodes.add(
                        FleetPcNode(
                            deviceId = did,
                            displayName = dev.optString("display_name").ifBlank { tel?.optString("hostname").orEmpty() }.ifBlank { "PC Taller" },
                            assignedPerson = dev.optString("assigned_person").orEmpty(),
                            assignedArea = dev.optString("assigned_area").orEmpty(),
                            stationRole = dev.optString("station_role").orEmpty(),
                            hostname = tel?.optString("hostname").orEmpty(),
                            bridgeVersion = tel?.optString("bridge_version").orEmpty(),
                            lanIp = tel?.optString("lan_ip").orEmpty(),
                            tailscaleIp = tel?.optString("tailscale_ip").orEmpty(),
                            cpuPercent = if (tel != null && tel.has("cpu_percent") && !tel.isNull("cpu_percent")) tel.optInt("cpu_percent") else null,
                            ramPercent = if (tel != null && tel.has("ram_percent") && !tel.isNull("ram_percent")) tel.optInt("ram_percent") else null,
                            diskFreeGb = if (tel != null && tel.has("disk_free_gb") && !tel.isNull("disk_free_gb")) tel.optDouble("disk_free_gb") else null,
                            mountedDrives = mounted,
                            online = online,
                            updatedAt = updatedAt,
                            linkedTargetId = targetPair?.first.orEmpty(),
                            linkedPrinterAssetId = targetPair?.second.orEmpty(),
                        )
                    )
                }

                nodes.sortWith(compareByDescending<FleetPcNode> { it.online }.thenBy { it.displayName.lowercase(Locale.ROOT) })
                mainHandler.post { onResult(true, nodes, "") }
            } catch (e: Exception) {
                mainHandler.post { onResult(false, emptyList(), e.message ?: "Error cargando flota de PCs.") }
            }
        }
    }

    fun dispatchRemoteScript(
        configStore: ConfigStore,
        targetDeviceId: String,
        title: String,
        scriptBody: String,
        runAsAdmin: Boolean = true,
        onResult: (ok: Boolean, scriptId: String, message: String) -> Unit,
    ) {
        if (!configStore.isPaired()) {
            mainHandler.post { onResult(false, "", "Inicia sesión primero.") }
            return
        }
        executor.execute {
            if (!ArtQueueClient.ensureFreshToken(configStore)) {
                mainHandler.post { onResult(false, "", "Sesión expirada.") }
                return@execute
            }
            val urlBase = configStore.supabaseUrl.trimEnd('/')
            val token = configStore.accessToken
            val sub = extractSubFromJwt(token)
            if (sub.isBlank()) {
                mainHandler.post { onResult(false, "", "Inicia sesión con Google Admin para enviar comandos PowerShell.") }
                return@execute
            }
            val payload = JSONObject().apply {
                put("organization_id", configStore.organizationId)
                put("branch_id", configStore.branchId)
                put("target_device_id", targetDeviceId)
                put("title", title.trim().ifBlank { "PowerShell desde móvil" }.take(100))
                put("shell", "powershell")
                put("script_body", scriptBody)
                put("run_as_admin", runAsAdmin)
                put("timeout_seconds", 90)
                put("requested_by", sub)
                put("requested_by_name", configStore.operatorName.ifBlank { "Admin Móvil" })
            }.toString()
            val req = Request.Builder()
                .url("$urlBase/rest/v1/fleet_remote_scripts")
                .post(payload.toRequestBody(jsonMediaType))
                .header("apikey", configStore.supabaseKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .header("Prefer", "return=representation")
                .build()
            try {
                client.newCall(req).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        mainHandler.post { onResult(false, "", safeErr(raw, "Error ${resp.code} enviando script.")) }
                        return@execute
                    }
                    val arr = JSONArray(raw)
                    val id = arr.optJSONObject(0)?.optString("id", "").orEmpty()
                    mainHandler.post { onResult(true, id, "Script enviado a la PC. Esperando respuesta…") }
                }
            } catch (e: Exception) {
                mainHandler.post { onResult(false, "", e.message ?: "Error de red.") }
            }
        }
    }

    fun pollRemoteScript(
        configStore: ConfigStore,
        scriptId: String,
        onResult: (ok: Boolean, result: RemoteScriptResult?, error: String) -> Unit,
    ) {
        if (scriptId.isBlank() || !configStore.isPaired()) {
            mainHandler.post { onResult(false, null, "ID de script inválido.") }
            return
        }
        executor.execute {
            if (!ArtQueueClient.ensureFreshToken(configStore)) {
                mainHandler.post { onResult(false, null, "Sesión expirada.") }
                return@execute
            }
            val urlBase = configStore.supabaseUrl.trimEnd('/')
            val httpUrl = "$urlBase/rest/v1/fleet_remote_scripts".toHttpUrlOrNull()?.newBuilder()
                ?.addQueryParameter("select", "id,status,exit_code,stdout_log,stderr_log")
                ?.addQueryParameter("id", "eq.$scriptId")
                ?.addQueryParameter("limit", "1")
                ?.build()
            if (httpUrl == null) {
                mainHandler.post { onResult(false, null, "URL inválida.") }
                return@execute
            }
            val req = Request.Builder()
                .url(httpUrl)
                .get()
                .header("apikey", configStore.supabaseKey)
                .header("Authorization", "Bearer ${configStore.accessToken}")
                .build()
            try {
                client.newCall(req).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        mainHandler.post { onResult(false, null, safeErr(raw, "Error ${resp.code}")) }
                        return@execute
                    }
                    val row = JSONArray(raw).optJSONObject(0)
                    if (row == null) {
                        mainHandler.post { onResult(false, null, "Script no encontrado.") }
                        return@execute
                    }
                    val res = RemoteScriptResult(
                        id = row.optString("id"),
                        status = row.optString("status"),
                        exitCode = if (row.has("exit_code") && !row.isNull("exit_code")) row.optInt("exit_code") else null,
                        stdout = row.optString("stdout_log").orEmpty(),
                        stderr = row.optString("stderr_log").orEmpty(),
                    )
                    mainHandler.post { onResult(true, res, "") }
                }
            } catch (e: Exception) {
                mainHandler.post { onResult(false, null, e.message ?: "Error de red.") }
            }
        }
    }

    fun sendFleetMessage(
        configStore: ConfigStore,
        targetDeviceId: String,
        targetLabel: String,
        message: String,
        onResult: (ok: Boolean, detail: String) -> Unit,
    ) {
        if (!configStore.isPaired() || message.isBlank()) {
            mainHandler.post { onResult(false, "Escribe un mensaje.") }
            return
        }
        executor.execute {
            if (!ArtQueueClient.ensureFreshToken(configStore)) {
                mainHandler.post { onResult(false, "Sesión expirada.") }
                return@execute
            }
            val urlBase = configStore.supabaseUrl.trimEnd('/')
            val token = configStore.accessToken
            val sub = extractSubFromJwt(token)
            val body = JSONObject().apply {
                put("organization_id", configStore.organizationId)
                put("branch_id", configStore.branchId)
                put("sender_type", if (sub.isNotBlank()) "user" else "device")
                put("sender_name", configStore.operatorName.ifBlank { "Móvil Visual Corp" })
                if (sub.isNotBlank()) put("sender_user_id", sub)
                if (targetDeviceId.isNotBlank()) put("target_device_id", targetDeviceId)
                put("priority", "normal")
                put("body", message.trim().take(500))
            }.toString()
            val req = Request.Builder()
                .url("$urlBase/rest/v1/fleet_messages")
                .post(body.toRequestBody(jsonMediaType))
                .header("apikey", configStore.supabaseKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .build()
            try {
                client.newCall(req).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        mainHandler.post { onResult(false, safeErr(raw, "Error ${resp.code} enviando aviso.")) }
                        return@execute
                    }
                    mainHandler.post { onResult(true, "Aviso enviado a $targetLabel.") }
                }
            } catch (e: Exception) {
                mainHandler.post { onResult(false, e.message ?: "Error enviando mensaje.") }
            }
        }
    }

    fun sendAdminCommand(
        configStore: ConfigStore,
        targetId: String,
        printerAssetId: String,
        deviceId: String,
        actionKey: String,
        params: JSONObject = JSONObject(),
        onResult: (ok: Boolean, detail: String) -> Unit,
    ) {
        if (!configStore.isPaired() || targetId.isBlank() || printerAssetId.isBlank() || deviceId.isBlank()) {
            mainHandler.post { onResult(false, "Estación sin impresora/target vinculado.") }
            return
        }
        executor.execute {
            if (!ArtQueueClient.ensureFreshToken(configStore)) {
                mainHandler.post { onResult(false, "Sesión expirada.") }
                return@execute
            }
            val urlBase = configStore.supabaseUrl.trimEnd('/')
            val token = configStore.accessToken
            val sub = extractSubFromJwt(token)
            if (sub.isBlank()) {
                mainHandler.post { onResult(false, "Inicia sesión con Google Admin para ejecutar acciones remotas.") }
                return@execute
            }
            val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            val expiresIso = sdf.format(Date(System.currentTimeMillis() + 60_000L))
            val cmdPayload = JSONObject(params.toString()).apply {
                put("requestedFrom", "visual-corp-android")
            }
            val body = JSONObject().apply {
                put("id", UUID.randomUUID().toString())
                put("organization_id", configStore.organizationId)
                put("branch_id", configStore.branchId)
                put("target_id", targetId)
                put("printer_asset_id", printerAssetId)
                put("device_id", deviceId)
                put("controller_device_id", JSONObject.NULL)
                put("requested_by", sub)
                put("source", "web")
                put("action_key", actionKey)
                put("payload", cmdPayload)
                put("status", "queued")
                put("expires_at", expiresIso)
            }.toString()

            val req = Request.Builder()
                .url("$urlBase/rest/v1/printer_remote_commands")
                .post(body.toRequestBody(jsonMediaType))
                .header("apikey", configStore.supabaseKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .build()
            try {
                client.newCall(req).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        mainHandler.post { onResult(false, safeErr(raw, "Error ${resp.code} enviando orden.")) }
                        return@execute
                    }
                    mainHandler.post { onResult(true, "Orden \"$actionKey\" enviada a la PC.") }
                }
            } catch (e: Exception) {
                mainHandler.post { onResult(false, e.message ?: "Error de red.") }
            }
        }
    }
}

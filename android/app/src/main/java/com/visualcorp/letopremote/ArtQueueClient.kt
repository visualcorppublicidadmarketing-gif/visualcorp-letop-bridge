package com.visualcorp.letopremote

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.util.LruCache
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

data class ArtNoteItem(
    val id: String,
    val text: String,
    val author: String,
    val at: String,
)

data class ArtSlaInfo(
    val level: String,
    val minutesRemaining: Long,
    val label: String,
)

data class ArtQueueItem(
    val id: String,
    val queueDate: String,
    val fileKey: String,
    val fileName: String,
    val fileExt: String,
    val fileSizeBytes: Long,
    val detectedAt: String,
    val printedAt: String,
    val printedFolder: String,
    val materialCode: String,
    val materialLabel: String,
    val jobTitle: String,
    val widthCm: Double?,
    val heightCm: Double?,
    val copies: Int,
    val totalSqm: Double?,
    val advisorName: String,
    val designerName: String,
    val sourceHostname: String,
    val isUrgent: Boolean,
    val deliveryTimeText: String,
    val finishTags: List<String>,
    val status: String,
    val thumbPath: String,
    val workerHostname: String,
    val lastError: String,
    val orderCode: String = "",
    val customerName: String = "",
    val customerPhone: String = "",
    val paymentStatus: String = "",
    val saleBalance: Double? = null,
    val preflightWarnings: List<String> = emptyList(),
    val reviewStatus: String = "none",
    val reviewReason: String = "",
    val reviewUpdatedBy: String = "",
    val reviewNotes: List<ArtNoteItem> = emptyList(),
    val rawTiffMetaJson: String = "{}",
) {
    fun isPrinted(): Boolean = status == "printed"

    fun estimatedSqm(): Double {
        val direct = totalSqm ?: 0.0
        if (direct > 0.0) return direct
        val w = widthCm ?: 0.0
        val h = heightCm ?: 0.0
        if (w > 0.0 && h > 0.0) return (w * h * copies.coerceAtLeast(1)) / 10000.0
        return 0.0
    }

    fun waitingMinutes(nowMs: Long = System.currentTimeMillis()): Long {
        if (isPrinted() || status == "archived") return 0L
        val ms = ArtQueueClient.parseIsoMillis(detectedAt) ?: return 0L
        return ((nowMs - ms).coerceAtLeast(0L)) / 60000L
    }

    fun waitingLabel(nowMs: Long = System.currentTimeMillis()): String {
        val m = waitingMinutes(nowMs)
        if (m >= 1440L) {
            val d = m / 1440L
            val h = (m % 1440L) / 60L
            return if (h > 0) "${d}d ${h}h" else "${d}d"
        }
        if (m >= 60L) {
            val h = m / 60L
            val rem = m % 60L
            return if (rem > 0) "${h}h ${rem}m" else "${h}h"
        }
        return "${m}m"
    }

    fun deliverySla(nowMs: Long = System.currentTimeMillis()): ArtSlaInfo? {
        if (isPrinted() || status == "archived") return null
        val mins = ArtQueueClient.parseDeliveryTimeMinutes(deliveryTimeText) ?: return null
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMs
            set(Calendar.HOUR_OF_DAY, mins / 60)
            set(Calendar.MINUTE, mins % 60)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val remaining = ((cal.timeInMillis - nowMs) / 60000.0).roundToInt().toLong()
        val estMin = max(5L, (estimatedSqm().coerceAtLeast(0.5) * 4.0).roundToInt().toLong())
        val absStr = ArtQueueClient.formatMinutesShort(abs(remaining))
        return when {
            remaining < 0L -> ArtSlaInfo("overdue", remaining, "Atrasado $absStr")
            remaining <= estMin + 10L -> ArtSlaInfo("critical", remaining, "Riesgo atraso · faltan $absStr")
            remaining <= max(45L, estMin * 2L) -> ArtSlaInfo("soon", remaining, "Entrega en $absStr")
            else -> ArtSlaInfo("ok", remaining, "Entrega en $absStr")
        }
    }
}

data class ArtNotificationItem(
    val id: Long,
    val artQueueId: String,
    val recipientUserId: String,
    val advisorName: String,
    val notificationType: String,
    val title: String,
    val message: String,
    val createdAt: String,
    val readAt: String,
)

object ArtQueueClient {

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val networkExecutor = Executors.newFixedThreadPool(3)
    private val thumbExecutor = Executors.newFixedThreadPool(3)
    private val bitmapCache = LruCache<String, Bitmap>(96)
    private val signedUrlCache = LinkedHashMap<String, Pair<String, Long>>()

    private const val MAX_DISK_THUMB_BYTES = 25L * 1024L * 1024L
    private const val RETENTION_60D_MS = 60L * 86400_000L

    @Volatile
    private var vaultFile: File? = null

    @Volatile
    private var thumbCacheDir: File? = null

    @Volatile
    var lastVaultSavedAt: String = ""
        private set

    @Volatile
    var lastLoadWasOffline: Boolean = false
        private set

    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(10, TimeUnit.SECONDS)
        .build()

    fun initDiskCache(context: Context) {
        val appCtx = context.applicationContext
        vaultFile = File(appCtx.filesDir, "art_vault_v1.json")
        val dir = File(appCtx.cacheDir, "art_thumbs")
        if (!dir.exists()) dir.mkdirs()
        thumbCacheDir = dir
    }

    private fun thumbCacheFileFor(thumbPath: String): File? {
        val dir = thumbCacheDir ?: return null
        if (!dir.exists()) dir.mkdirs()
        val digest = MessageDigest.getInstance("SHA-256").digest(thumbPath.toByteArray(Charsets.UTF_8))
        val hex = digest.take(12).joinToString("") { "%02x".format(it) }
        val ext = thumbPath.substringAfterLast('.', "webp").lowercase(Locale.US).take(5)
        val safeExt = if (ext in setOf("webp", "jpg", "jpeg", "png")) ext else "webp"
        return File(dir, "$hex.$safeExt")
    }

    private fun enforceDiskThumbBudget() {
        val dir = thumbCacheDir ?: return
        try {
            val files = dir.listFiles()?.filter { it.isFile }?.toMutableList() ?: return
            var total = files.sumOf { it.length() }
            if (total <= MAX_DISK_THUMB_BYTES) return
            files.sortBy { it.lastModified() }
            for (f in files) {
                if (total <= MAX_DISK_THUMB_BYTES) break
                val sz = f.length()
                if (f.delete()) total -= sz
            }
        } catch (_: Exception) {
        }
    }

    private fun saveVaultJson(rawArrayJson: String) {
        val vf = vaultFile ?: return
        try {
            val savedAt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date())
            lastVaultSavedAt = savedAt
            val payload = JSONObject().apply {
                put("version", 1)
                put("savedAt", savedAt)
                put("raw", rawArrayJson)
            }.toString()
            val tmp = File(vf.parentFile, "${vf.name}.tmp")
            tmp.writeText(payload, Charsets.UTF_8)
            if (!tmp.renameTo(vf)) {
                vf.writeText(payload, Charsets.UTF_8)
                tmp.delete()
            }
        } catch (_: Exception) {
        }
    }

    fun loadCachedVault(): List<ArtQueueItem> {
        val vf = vaultFile ?: return emptyList()
        if (!vf.exists()) return emptyList()
        return try {
            val obj = JSONObject(vf.readText(Charsets.UTF_8))
            lastVaultSavedAt = obj.optString("savedAt", "")
            val raw = obj.optString("raw", "[]")
            parseArtQueueArray(JSONArray(raw))
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun getDiskThumbBase64(thumbPath: String): String {
        if (thumbPath.isBlank()) return ""
        return try {
            val f = thumbCacheFileFor(thumbPath) ?: return ""
            if (!f.exists() || f.length() < 32L || f.length() > 400_000L) return ""
            val bytes = f.readBytes()
            val mime = when (f.extension.lowercase(Locale.US)) {
                "png" -> "image/png"
                "jpg", "jpeg" -> "image/jpeg"
                else -> "image/webp"
            }
            "data:$mime;base64,${Base64.encodeToString(bytes, Base64.NO_WRAP)}"
        } catch (_: Exception) {
            ""
        }
    }

    fun parseDeliveryTimeMinutes(text: String): Int? {
        val raw = text.trim().uppercase(Locale.ROOT)
        if (raw.isEmpty()) return null
        val regex = Regex("""\b(\d{1,2})(?:[:.H](\d{2}))?\s*(A\.?\s*M\.?|P\.?\s*M\.?|H)?\b""")
        val m = regex.find(raw) ?: return null
        var hour = m.groupValues[1].toIntOrNull() ?: return null
        val minText = m.groupValues[2]
        val minute = if (minText.isNotEmpty()) (minText.toIntOrNull() ?: return null) else 0
        val suffix = m.groupValues[3].replace(".", "").replace(" ", "")
        if (minute !in 0..59) return null
        if (minText.isEmpty() && suffix.isEmpty()) return null
        if (suffix == "PM" && hour in 1..11) hour += 12
        else if (suffix == "AM" && hour == 12) hour = 0
        if (hour !in 0..23) return null
        return hour * 60 + minute
    }

    fun formatMinutesShort(totalMin: Long): String {
        val absM = abs(totalMin)
        if (absM < 60L) return "${absM}m"
        val h = absM / 60L
        val rem = absM % 60L
        return if (rem > 0L) "${h}h ${rem}m" else "${h}h"
    }

    fun parseIsoMillis(iso: String): Long? {
        val clean = iso.trim()
        if (clean.isEmpty()) return null
        val patterns = listOf(
            "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
            "yyyy-MM-dd'T'HH:mm:ssXXX",
            "yyyy-MM-dd'T'HH:mm:ss.SSSX",
            "yyyy-MM-dd'T'HH:mm:ssX",
            "yyyy-MM-dd HH:mm:ss.SSSXXX",
            "yyyy-MM-dd HH:mm:ssXXX",
        )
        for (pat in patterns) {
            try {
                val sdf = SimpleDateFormat(pat, Locale.US).apply {
                    timeZone = TimeZone.getTimeZone("UTC")
                }
                val parsed = sdf.parse(clean)
                if (parsed != null) return parsed.time
            } catch (_: Exception) {
            }
        }
        return null
    }

    private fun JSONObject.optCleanString(key: String, default: String = ""): String {
        if (isNull(key)) return default
        val raw = optString(key, default)
        return if (raw.equals("null", ignoreCase = true)) default else raw
    }

    internal fun parseArtQueueArray(arr: JSONArray): List<ArtQueueItem> {
        val list = ArrayList<ArtQueueItem>(arr.length())
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val finishes = mutableListOf<String>()
            val fArr = o.optJSONArray("finish_tags")
            if (fArr != null) {
                for (j in 0 until fArr.length()) {
                    val s = fArr.optString(j, "").trim()
                    if (s.isNotEmpty() && !s.equals("null", ignoreCase = true)) finishes.add(s)
                }
            }
            val preWarnings = mutableListOf<String>()
            val wArr = o.optJSONArray("preflight_warnings")
            if (wArr != null) {
                for (j in 0 until wArr.length()) {
                    val s = wArr.optString(j, "").trim()
                    if (s.isNotEmpty() && !s.equals("null", ignoreCase = true)) preWarnings.add(s)
                }
            }
            val metaObj = o.optJSONObject("tiff_meta")
            val revObj = metaObj?.optJSONObject("review")
            val revStatusRaw = revObj?.optCleanString("status", "none").orEmpty()
            val revStatus = if (revStatusRaw == "approved" || revStatusRaw == "rejected") revStatusRaw else "none"
            val revReason = revObj?.optCleanString("reason", "").orEmpty().trim()
            val revBy = revObj?.optCleanString("updatedBy", "").orEmpty().trim()
            val revNotes = mutableListOf<ArtNoteItem>()
            val nArr = revObj?.optJSONArray("notes")
            if (nArr != null) {
                for (j in 0 until nArr.length()) {
                    val no = nArr.optJSONObject(j) ?: continue
                    val txt = no.optCleanString("text", "").trim()
                    if (txt.isEmpty()) continue
                    revNotes.add(
                        ArtNoteItem(
                            id = no.optCleanString("id", "n-$j"),
                            text = txt,
                            author = no.optCleanString("author", "Equipo"),
                            at = no.optCleanString("at", ""),
                        )
                    )
                }
            }
            list.add(
                ArtQueueItem(
                    id = o.optCleanString("id", ""),
                    queueDate = o.optCleanString("queue_date", ""),
                    fileKey = o.optCleanString("file_key", ""),
                    fileName = o.optCleanString("file_name", ""),
                    fileExt = o.optCleanString("file_ext", ""),
                    fileSizeBytes = o.optLong("file_size_bytes", 0L),
                    detectedAt = o.optCleanString("detected_at", ""),
                    printedAt = o.optCleanString("printed_at", ""),
                    printedFolder = o.optCleanString("printed_folder", ""),
                    materialCode = o.optCleanString("material_code", ""),
                    materialLabel = o.optCleanString("material_label", ""),
                    jobTitle = o.optCleanString("job_title", ""),
                    widthCm = if (o.isNull("width_cm")) null else o.optDouble("width_cm"),
                    heightCm = if (o.isNull("height_cm")) null else o.optDouble("height_cm"),
                    copies = o.optInt("copies", 1).coerceAtLeast(1),
                    totalSqm = if (o.isNull("total_sqm")) null else o.optDouble("total_sqm"),
                    advisorName = o.optCleanString("advisor_name", ""),
                    designerName = o.optCleanString("designer_name", ""),
                    sourceHostname = o.optCleanString("source_hostname", ""),
                    isUrgent = o.optBoolean("is_urgent", false),
                    deliveryTimeText = o.optCleanString("delivery_time_text", ""),
                    finishTags = finishes,
                    status = o.optCleanString("status", "pending").ifBlank { "pending" },
                    thumbPath = o.optCleanString("thumb_path", ""),
                    workerHostname = o.optCleanString("worker_hostname", ""),
                    lastError = o.optCleanString("last_error", ""),
                    orderCode = o.optCleanString("order_code", ""),
                    customerName = o.optCleanString("customer_name", ""),
                    customerPhone = o.optCleanString("customer_phone", ""),
                    paymentStatus = o.optCleanString("payment_status", ""),
                    saleBalance = if (o.isNull("sale_balance")) null else o.optDouble("sale_balance"),
                    preflightWarnings = preWarnings,
                    reviewStatus = revStatus,
                    reviewReason = revReason,
                    reviewUpdatedBy = revBy,
                    reviewNotes = revNotes,
                    rawTiffMetaJson = metaObj?.toString() ?: "{}",
                )
            )
        }
        return list
    }

    internal fun ensureFreshToken(configStore: ConfigStore): Boolean {
        if (!configStore.isPaired()) return false
        val expiresAt = configStore.accessTokenExpiresAt
        if (expiresAt <= 0L || System.currentTimeMillis() < expiresAt - 45_000L) {
            return configStore.accessToken.isNotBlank()
        }
        val latch = CountDownLatch(1)
        var refreshed = false
        DeviceEnrollmentClient.refresh(configStore) { ok, _ ->
            refreshed = ok
            latch.countDown()
        }
        try {
            latch.await(10, TimeUnit.SECONDS)
        } catch (_: Exception) {
        }
        return refreshed || configStore.accessToken.isNotBlank()
    }

    fun fetchArtQueue(
        configStore: ConfigStore,
        onResult: (ok: Boolean, items: List<ArtQueueItem>, error: String) -> Unit
    ) {
        if (!configStore.isPaired()) {
            val cached = loadCachedVault()
            if (cached.isNotEmpty()) {
                lastLoadWasOffline = true
                mainHandler.post { onResult(true, cached, "Modo Bóveda Offline") }
            } else {
                mainHandler.post { onResult(false, emptyList(), "Empareja o inicia sesión primero.") }
            }
            return
        }
        networkExecutor.execute {
            if (!ensureFreshToken(configStore)) {
                val cached = loadCachedVault()
                lastLoadWasOffline = cached.isNotEmpty()
                mainHandler.post {
                    if (cached.isNotEmpty()) onResult(true, cached, "Modo Bóveda Offline")
                    else onResult(false, emptyList(), "Sesión expirada.")
                }
                return@execute
            }
            val urlBase = configStore.supabaseUrl
            val anonKey = configStore.supabaseKey
            val token = configStore.accessToken
            val orgId = configStore.organizationId
            val branchId = configStore.branchId
            val cutoffSdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            val cutoffIso = cutoffSdf.format(Date(System.currentTimeMillis() - RETENTION_60D_MS))
            val selectCols = "id,queue_date,file_key,file_name,file_ext,file_size_bytes,detected_at,printed_at,printed_folder,material_code,material_label,job_title,width_cm,height_cm,copies,total_sqm,advisor_name,designer_name,source_hostname,is_urgent,delivery_time_text,finish_tags,status,thumb_path,worker_hostname,last_error,order_code,customer_name,customer_phone,payment_status,sale_balance,preflight_warnings,tiff_meta"

            fun fetchRows(filterByBranch: Boolean, isPrintedQuery: Boolean): Pair<Int, JSONArray?> {
                val builder = "$urlBase/rest/v1/fleet_art_queue".toHttpUrlOrNull()?.newBuilder()
                    ?.addQueryParameter("select", selectCols)
                    ?.addQueryParameter("organization_id", "eq.$orgId")
                if (filterByBranch && branchId.isNotBlank()) {
                    builder?.addQueryParameter("branch_id", "eq.$branchId")
                }
                if (isPrintedQuery) {
                    builder?.addQueryParameter("status", "eq.printed")
                    builder?.addQueryParameter("or", "(printed_at.gte.$cutoffIso,printed_at.is.null)")
                    builder?.addQueryParameter("order", "printed_at.desc.nullslast,detected_at.desc")
                    builder?.addQueryParameter("limit", "1000")
                } else {
                    builder?.addQueryParameter("status", "in.(pending,processing,ready,failed)")
                    builder?.addQueryParameter("order", "is_urgent.desc,detected_at.desc")
                    builder?.addQueryParameter("limit", "500")
                }
                val httpUrl = builder?.build() ?: return 0 to null
                val req = Request.Builder()
                    .url(httpUrl)
                    .get()
                    .header("apikey", anonKey)
                    .header("Authorization", "Bearer $token")
                    .build()
                return client.newCall(req).execute().use { resp ->
                    val body = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) resp.code to null
                    else resp.code to JSONArray(body)
                }
            }

            try {
                // Separate queries guarantee pending items are never pushed out by printed history
                var (codeP, pendingArr) = fetchRows(filterByBranch = true, isPrintedQuery = false)
                var (codeR, printedArr) = fetchRows(filterByBranch = true, isPrintedQuery = true)

                val branchFailed = pendingArr == null && printedArr == null
                if (branchFailed) {
                    val cached = loadCachedVault()
                    lastLoadWasOffline = cached.isNotEmpty()
                    val errCode = if (codeP != 200) codeP else codeR
                    mainHandler.post {
                        if (cached.isNotEmpty()) onResult(true, cached, "Modo Bóveda Offline (HTTP $errCode)")
                        else onResult(false, emptyList(), "Error HTTP $errCode")
                    }
                    return@execute
                }

                // Match web CloudArtQueuePanel: if Google Staff sees 0 rows in branch, query org-wide
                val initialTotal = (pendingArr?.length() ?: 0) + (printedArr?.length() ?: 0)
                if (initialTotal == 0 && configStore.isGoogleStaffMode()) {
                    val (_, orgPending) = fetchRows(filterByBranch = false, isPrintedQuery = false)
                    val (_, orgPrinted) = fetchRows(filterByBranch = false, isPrintedQuery = true)
                    if (orgPending != null) pendingArr = orgPending
                    if (orgPrinted != null) printedArr = orgPrinted
                }

                val mergedJson = JSONArray()
                val seenKeys = HashSet<String>()
                fun appendUnique(src: JSONArray?) {
                    if (src == null) return
                    for (i in 0 until src.length()) {
                        val o = src.optJSONObject(i) ?: continue
                        val key = o.optCleanString("id").ifBlank { o.optCleanString("file_key") }
                        if (key.isNotBlank() && !seenKeys.add(key)) continue
                        mergedJson.put(o)
                    }
                }
                appendUnique(pendingArr)
                appendUnique(printedArr)

                val list = parseArtQueueArray(mergedJson)
                saveVaultJson(mergedJson.toString())
                lastLoadWasOffline = false
                mainHandler.post { onResult(true, list, "") }
            } catch (e: Exception) {
                val cached = loadCachedVault()
                lastLoadWasOffline = cached.isNotEmpty()
                mainHandler.post {
                    if (cached.isNotEmpty()) onResult(true, cached, "Modo Bóveda Offline (sin red)")
                    else onResult(false, emptyList(), e.message ?: "Error de red")
                }
            }
        }
    }

    fun updateArtReview(
        configStore: ConfigStore,
        item: ArtQueueItem,
        action: String,
        status: String = "none",
        reason: String = "",
        noteText: String = "",
        author: String = "Móvil",
        onDone: (ok: Boolean, updated: ArtQueueItem?, error: String) -> Unit
    ) {
        if (!configStore.isPaired() || item.id.isBlank()) {
            mainHandler.post { onDone(false, null, "Conéctate primero para actualizar este arte.") }
            return
        }
        networkExecutor.execute {
            if (!ensureFreshToken(configStore)) {
                mainHandler.post { onDone(false, null, "Sesión expirada.") }
                return@execute
            }
            val nowIso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date())
            val metaObj = try { JSONObject(item.rawTiffMetaJson) } catch (_: Exception) { JSONObject() }
            val prevRev = metaObj.optJSONObject("review") ?: JSONObject()
            var nextStatus = prevRev.optString("status", "none").takeIf { it == "approved" || it == "rejected" } ?: "none"
            var nextReason = prevRev.optString("reason", "")
            var nextBy = prevRev.optString("updatedBy", "")
            val notesArr = prevRev.optJSONArray("notes") ?: JSONArray()
            val nextNotes = mutableListOf<ArtNoteItem>()
            for (i in 0 until notesArr.length()) {
                val no = notesArr.optJSONObject(i) ?: continue
                val t = no.optString("text", "").trim()
                if (t.isNotEmpty()) {
                    nextNotes.add(ArtNoteItem(no.optString("id", "n-$i"), t, no.optString("author", author), no.optString("at", "")))
                }
            }

            if (action == "status") {
                nextStatus = if (status in setOf("approved", "rejected", "none")) status else "none"
                nextReason = if (nextStatus == "rejected") reason.trim().take(220) else ""
                nextBy = author.trim().take(60).ifBlank { "Móvil" }
            } else if (action == "add_note") {
                val cleanNote = noteText.trim().take(320)
                if (cleanNote.isEmpty()) {
                    mainHandler.post { onDone(false, null, "Escribe una nota primero.") }
                    return@execute
                }
                nextNotes.add(ArtNoteItem("n-${System.currentTimeMillis()}", cleanNote, author.trim().ifBlank { "Móvil" }, nowIso))
            }
            val trimmedNotes = nextNotes.takeLast(30)
            val newNotesJson = JSONArray()
            for (n in trimmedNotes) {
                newNotesJson.put(
                    JSONObject().apply {
                        put("id", n.id)
                        put("text", n.text)
                        put("author", n.author)
                        put("at", n.at)
                    }
                )
            }
            val nextRevObj = JSONObject().apply {
                put("status", nextStatus)
                put("reason", nextReason)
                put("updatedBy", nextBy)
                put("updatedAt", nowIso)
                put("notes", newNotesJson)
            }
            metaObj.put("review", nextRevObj)

            val urlBase = configStore.supabaseUrl
            val anonKey = configStore.supabaseKey
            val token = configStore.accessToken
            val patchUrl = "$urlBase/rest/v1/fleet_art_queue?id=eq.${item.id}"
            val body = JSONObject().apply {
                put("tiff_meta", metaObj)
                put("updated_at", nowIso)
            }.toString()

            val req = Request.Builder()
                .url(patchUrl)
                .patch(body.toRequestBody(jsonMediaType))
                .header("apikey", anonKey)
                .header("Authorization", "Bearer $token")
                .header("Prefer", "return=minimal")
                .header("Content-Type", "application/json")
                .build()
            try {
                client.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) {
                        mainHandler.post { onDone(false, null, "HTTP ${resp.code}") }
                        return@execute
                    }
                    val updated = item.copy(
                        reviewStatus = nextStatus,
                        reviewReason = nextReason,
                        reviewUpdatedBy = nextBy,
                        reviewNotes = trimmedNotes,
                        rawTiffMetaJson = metaObj.toString(),
                    )
                    mainHandler.post { onDone(true, updated, "") }
                }
            } catch (e: Exception) {
                mainHandler.post { onDone(false, null, e.message ?: "Sin red") }
            }
        }
    }

    internal fun approveArtByIdSync(configStore: ConfigStore, artId: String, author: String): Boolean {
        if (!configStore.isPaired() || artId.isBlank()) return false
        if (!ensureFreshToken(configStore)) return false
        val urlBase = configStore.supabaseUrl
        val anonKey = configStore.supabaseKey
        val token = configStore.accessToken
        val getUrl = "$urlBase/rest/v1/fleet_art_queue?select=id,tiff_meta&id=eq.$artId&limit=1"
        val getReq = Request.Builder()
            .url(getUrl)
            .get()
            .header("apikey", anonKey)
            .header("Authorization", "Bearer $token")
            .build()
        val metaObj = try {
            client.newCall(getReq).execute().use { resp ->
                if (!resp.isSuccessful) return false
                val arr = JSONArray(resp.body?.string().orEmpty())
                val first = arr.optJSONObject(0) ?: return false
                first.optJSONObject("tiff_meta") ?: JSONObject()
            }
        } catch (_: Exception) {
            return false
        }
        val nowIso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }.format(Date())
        val existingRev = metaObj.optJSONObject("review") ?: JSONObject()
        val nextRev = JSONObject().apply {
            put("status", "approved")
            put("reason", "")
            put("updatedBy", author.ifBlank { "Móvil" })
            put("updatedAt", nowIso)
            put("notes", existingRev.optJSONArray("notes") ?: JSONArray())
        }
        metaObj.put("review", nextRev)

        val patchUrl = "$urlBase/rest/v1/fleet_art_queue?id=eq.$artId"
        val body = JSONObject().apply {
            put("tiff_meta", metaObj)
            put("updated_at", nowIso)
        }.toString()
        val patchReq = Request.Builder()
            .url(patchUrl)
            .patch(body.toRequestBody(jsonMediaType))
            .header("apikey", anonKey)
            .header("Authorization", "Bearer $token")
            .header("Prefer", "return=minimal")
            .header("Content-Type", "application/json")
            .build()
        return try {
            client.newCall(patchReq).execute().use { resp -> resp.isSuccessful }
        } catch (_: Exception) {
            false
        }
    }

    fun getCachedThumbnail(thumbPath: String): Bitmap? {
        if (thumbPath.isBlank()) return null
        val mem = bitmapCache.get(thumbPath)
        if (mem != null && !mem.isRecycled) return mem
        return null
    }

    fun loadThumbnail(
        configStore: ConfigStore,
        thumbPath: String,
        onLoaded: (Bitmap?) -> Unit
    ) {
        if (thumbPath.isBlank()) {
            mainHandler.post { onLoaded(null) }
            return
        }
        val cached = bitmapCache.get(thumbPath)
        if (cached != null && !cached.isRecycled) {
            mainHandler.post { onLoaded(cached) }
            return
        }

        thumbExecutor.execute {
            // Disk-first cache lookup (instant offline display)
            val diskFile = thumbCacheFileFor(thumbPath)
            if (diskFile != null && diskFile.exists() && diskFile.length() > 32L) {
                try {
                    val bmp = BitmapFactory.decodeFile(diskFile.absolutePath)
                    if (bmp != null) {
                        bitmapCache.put(thumbPath, bmp)
                        mainHandler.post { onLoaded(bmp) }
                        return@execute
                    }
                } catch (_: Exception) {
                }
            }

            if (!ensureFreshToken(configStore)) {
                mainHandler.post { onLoaded(null) }
                return@execute
            }
            val urlBase = configStore.supabaseUrl
            val anonKey = configStore.supabaseKey
            val token = configStore.accessToken

            var signedUrl: String? = synchronized(signedUrlCache) {
                val entry = signedUrlCache[thumbPath]
                if (entry != null && entry.second > System.currentTimeMillis() + 30_000L) entry.first else null
            }

            if (signedUrl == null) {
                val signEndpoint = "$urlBase/storage/v1/object/sign/art-queue-thumbs/${thumbPath.trimStart('/')}"
                val signBody = JSONObject().put("expiresIn", 3600).toString()
                val signReq = Request.Builder()
                    .url(signEndpoint)
                    .post(signBody.toRequestBody(jsonMediaType))
                    .header("apikey", anonKey)
                    .header("Authorization", "Bearer $token")
                    .header("Content-Type", "application/json")
                    .build()
                try {
                    client.newCall(signReq).execute().use { resp ->
                        val body = resp.body?.string().orEmpty()
                        if (resp.isSuccessful) {
                            val relOrFull = JSONObject(body).optString("signedURL", "").ifBlank {
                                JSONObject(body).optString("signedUrl", "")
                            }
                            if (relOrFull.isNotBlank()) {
                                val full = when {
                                    relOrFull.startsWith("http", ignoreCase = true) -> relOrFull
                                    relOrFull.startsWith("/storage/v1") -> "$urlBase$relOrFull"
                                    relOrFull.startsWith("/") -> "$urlBase/storage/v1$relOrFull"
                                    else -> "$urlBase/storage/v1/$relOrFull"
                                }
                                signedUrl = full
                                synchronized(signedUrlCache) {
                                    signedUrlCache[thumbPath] = Pair(full, System.currentTimeMillis() + 3600_000L)
                                }
                            }
                        }
                    }
                } catch (_: Exception) {
                }
            }

            val finalUrl = signedUrl
            if (finalUrl.isNullOrBlank()) {
                mainHandler.post { onLoaded(null) }
                return@execute
            }

            try {
                val imgReq = Request.Builder().url(finalUrl).get().build()
                client.newCall(imgReq).execute().use { imgResp ->
                    val bytes = if (imgResp.isSuccessful) imgResp.body?.bytes() else null
                    val bmp = if (bytes != null && bytes.isNotEmpty()) {
                        if (diskFile != null) {
                            try {
                                diskFile.writeBytes(bytes)
                                enforceDiskThumbBudget()
                            } catch (_: Exception) {
                            }
                        }
                        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                    } else null
                    if (bmp != null) {
                        bitmapCache.put(thumbPath, bmp)
                    }
                    mainHandler.post { onLoaded(bmp) }
                }
            } catch (_: Exception) {
                mainHandler.post { onLoaded(null) }
            }
        }
    }

    fun retryThumbnailJob(configStore: ConfigStore, artId: String, onDone: (Boolean) -> Unit) {
        if (!configStore.isPaired() || artId.isBlank()) {
            mainHandler.post { onDone(false) }
            return
        }
        networkExecutor.execute {
            ensureFreshToken(configStore)
            val urlBase = configStore.supabaseUrl
            val anonKey = configStore.supabaseKey
            val token = configStore.accessToken
            val patchUrl = "$urlBase/rest/v1/fleet_art_queue?id=eq.$artId"
            val body = JSONObject().apply {
                put("status", "pending")
                put("attempts", 0)
                put("last_error", "")
                put("lease_expires_at", JSONObject.NULL)
            }.toString()

            val req = Request.Builder()
                .url(patchUrl)
                .patch(body.toRequestBody(jsonMediaType))
                .header("apikey", anonKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .build()
            var ok = false
            try {
                client.newCall(req).execute().use { resp -> ok = resp.isSuccessful }
            } catch (_: Exception) {
            }
            mainHandler.post { onDone(ok) }
        }
    }

    fun fetchNotifications(
        configStore: ConfigStore,
        onResult: (List<ArtNotificationItem>) -> Unit
    ) {
        if (!configStore.isPaired()) return
        networkExecutor.execute {
            if (!ensureFreshToken(configStore)) return@execute
            val urlBase = configStore.supabaseUrl
            val anonKey = configStore.supabaseKey
            val token = configStore.accessToken
            val orgId = configStore.organizationId
            val branchId = configStore.branchId
            val uid = configStore.authUserId

            val builder = "$urlBase/rest/v1/fleet_art_notifications".toHttpUrlOrNull()?.newBuilder()
                ?.addQueryParameter("select", "id,art_queue_id,recipient_user_id,advisor_name,notification_type,title,message,created_at,read_at")
                ?.addQueryParameter("organization_id", "eq.$orgId")
                ?.addQueryParameter("branch_id", "eq.$branchId")
                ?.addQueryParameter("order", "created_at.desc")
                ?.addQueryParameter("limit", "25")
            if (uid.isNotBlank() && configStore.isGoogleStaffMode()) {
                builder?.addQueryParameter("recipient_user_id", "eq.$uid")
            }
            val httpUrl = builder?.build() ?: return@execute

            val req = Request.Builder()
                .url(httpUrl)
                .get()
                .header("apikey", anonKey)
                .header("Authorization", "Bearer $token")
                .build()

            try {
                client.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return@execute
                    val arr = JSONArray(resp.body?.string().orEmpty())
                    val out = ArrayList<ArtNotificationItem>(arr.length())
                    for (i in 0 until arr.length()) {
                        val o = arr.optJSONObject(i) ?: continue
                        out.add(
                            ArtNotificationItem(
                                id = o.optLong("id", 0L),
                                artQueueId = o.optString("art_queue_id", ""),
                                recipientUserId = o.optString("recipient_user_id", ""),
                                advisorName = o.optString("advisor_name", ""),
                                notificationType = o.optString("notification_type", ""),
                                title = o.optString("title", ""),
                                message = o.optString("message", ""),
                                createdAt = o.optString("created_at", ""),
                                readAt = o.optString("read_at", ""),
                            )
                        )
                    }
                    mainHandler.post { onResult(out) }
                }
            } catch (_: Exception) {
            }
        }
    }

    fun markNotificationsRead(configStore: ConfigStore, ids: List<Long>, onDone: (Boolean) -> Unit = {}) {
        if (!configStore.isPaired() || ids.isEmpty()) return
        networkExecutor.execute {
            ensureFreshToken(configStore)
            val urlBase = configStore.supabaseUrl
            val anonKey = configStore.supabaseKey
            val token = configStore.accessToken
            val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            val nowIso = sdf.format(Date())
            val inClause = ids.joinToString(",")
            val url = "$urlBase/rest/v1/fleet_art_notifications?id=in.($inClause)"
            val body = JSONObject().put("read_at", nowIso).toString()
            val req = Request.Builder()
                .url(url)
                .patch(body.toRequestBody(jsonMediaType))
                .header("apikey", anonKey)
                .header("Authorization", "Bearer $token")
                .header("Content-Type", "application/json")
                .build()
            var ok = false
            try {
                client.newCall(req).execute().use { ok = it.isSuccessful }
            } catch (_: Exception) {
            }
            mainHandler.post { onDone(ok) }
        }
    }
}

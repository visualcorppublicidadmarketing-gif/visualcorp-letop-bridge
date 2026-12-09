package com.visualcorp.letopremote

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Handler
import android.os.Looper
import android.util.LruCache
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
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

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
) {
    fun isPrinted(): Boolean = status == "printed"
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
    private val bitmapCache = LruCache<String, Bitmap>(48)
    private val signedUrlCache = LinkedHashMap<String, Pair<String, Long>>()

    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(10, TimeUnit.SECONDS)
        .build()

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
            mainHandler.post { onResult(false, emptyList(), "Empareja o inicia sesión primero.") }
            return
        }
        networkExecutor.execute {
            if (!ensureFreshToken(configStore)) {
                mainHandler.post { onResult(false, emptyList(), "Sesión expirada.") }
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
            val cutoffIso = cutoffSdf.format(Date(System.currentTimeMillis() - 7L * 86400_000L))
            val orFilter = "(status.in.(pending,processing,ready,failed),and(status.eq.printed,printed_at.gte.$cutoffIso))"

            val httpUrl = "$urlBase/rest/v1/fleet_art_queue".toHttpUrlOrNull()?.newBuilder()
                ?.addQueryParameter(
                    "select",
                    "id,queue_date,file_key,file_name,file_ext,file_size_bytes,detected_at,printed_at,printed_folder,material_code,material_label,job_title,width_cm,height_cm,copies,total_sqm,advisor_name,designer_name,source_hostname,is_urgent,delivery_time_text,finish_tags,status,thumb_path,worker_hostname,last_error,order_code,customer_name,customer_phone,payment_status,sale_balance,preflight_warnings"
                )
                ?.addQueryParameter("organization_id", "eq.$orgId")
                ?.addQueryParameter("branch_id", "eq.$branchId")
                ?.addQueryParameter("or", orFilter)
                ?.addQueryParameter("order", "is_urgent.desc,detected_at.desc")
                ?.addQueryParameter("limit", "250")
                ?.build()

            if (httpUrl == null) {
                mainHandler.post { onResult(false, emptyList(), "URL de Supabase inválida.") }
                return@execute
            }

            val req = Request.Builder()
                .url(httpUrl)
                .get()
                .header("apikey", anonKey)
                .header("Authorization", "Bearer $token")
                .build()

            try {
                client.newCall(req).execute().use { resp ->
                    val body = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        mainHandler.post { onResult(false, emptyList(), "Error HTTP ${resp.code}") }
                        return@execute
                    }
                    val arr = JSONArray(body)
                    val list = ArrayList<ArtQueueItem>(arr.length())
                    for (i in 0 until arr.length()) {
                        val o = arr.optJSONObject(i) ?: continue
                        val finishes = mutableListOf<String>()
                        val fArr = o.optJSONArray("finish_tags")
                        if (fArr != null) {
                            for (j in 0 until fArr.length()) {
                                val s = fArr.optString(j, "").trim()
                                if (s.isNotEmpty()) finishes.add(s)
                            }
                        }
                        val preWarnings = mutableListOf<String>()
                        val wArr = o.optJSONArray("preflight_warnings")
                        if (wArr != null) {
                            for (j in 0 until wArr.length()) {
                                val s = wArr.optString(j, "").trim()
                                if (s.isNotEmpty()) preWarnings.add(s)
                            }
                        }
                        list.add(
                            ArtQueueItem(
                                id = o.optString("id", ""),
                                queueDate = o.optString("queue_date", ""),
                                fileKey = o.optString("file_key", ""),
                                fileName = o.optString("file_name", ""),
                                fileExt = o.optString("file_ext", ""),
                                fileSizeBytes = o.optLong("file_size_bytes", 0L),
                                detectedAt = o.optString("detected_at", ""),
                                printedAt = o.optString("printed_at", ""),
                                printedFolder = o.optString("printed_folder", ""),
                                materialCode = o.optString("material_code", ""),
                                materialLabel = o.optString("material_label", ""),
                                jobTitle = o.optString("job_title", ""),
                                widthCm = if (o.isNull("width_cm")) null else o.optDouble("width_cm"),
                                heightCm = if (o.isNull("height_cm")) null else o.optDouble("height_cm"),
                                copies = o.optInt("copies", 1).coerceAtLeast(1),
                                totalSqm = if (o.isNull("total_sqm")) null else o.optDouble("total_sqm"),
                                advisorName = o.optString("advisor_name", ""),
                                designerName = o.optString("designer_name", ""),
                                sourceHostname = o.optString("source_hostname", ""),
                                isUrgent = o.optBoolean("is_urgent", false),
                                deliveryTimeText = o.optString("delivery_time_text", ""),
                                finishTags = finishes,
                                status = o.optString("status", "pending"),
                                thumbPath = o.optString("thumb_path", ""),
                                workerHostname = o.optString("worker_hostname", ""),
                                lastError = o.optString("last_error", ""),
                                orderCode = o.optString("order_code", ""),
                                customerName = o.optString("customer_name", ""),
                                customerPhone = o.optString("customer_phone", ""),
                                paymentStatus = o.optString("payment_status", ""),
                                saleBalance = if (o.isNull("sale_balance")) null else o.optDouble("sale_balance"),
                                preflightWarnings = preWarnings,
                            )
                        )
                    }
                    mainHandler.post { onResult(true, list, "") }
                }
            } catch (e: Exception) {
                mainHandler.post { onResult(false, emptyList(), e.message ?: "Error de red") }
            }
        }
    }

    fun getCachedThumbnail(thumbPath: String): Bitmap? {
        if (thumbPath.isBlank()) return null
        return bitmapCache.get(thumbPath)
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

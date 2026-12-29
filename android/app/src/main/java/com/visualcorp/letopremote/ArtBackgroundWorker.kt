package com.visualcorp.letopremote

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

class ArtBackgroundWorker(
    appContext: Context,
    params: WorkerParameters
) : Worker(appContext, params) {

    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .build()

    override fun doWork(): Result {
        val ctx = applicationContext
        val store = ConfigStore(ctx)
        if (!store.isPaired() || !store.bgNotificationsEnabled) return Result.success()
        if (!canPostNotifications(ctx)) return Result.success()

        NotificationChannels.ensureAll(ctx)
        if (!ArtQueueClient.ensureFreshToken(store)) return Result.retry()

        val urlBase = store.supabaseUrl
        val anonKey = store.supabaseKey
        val token = store.accessToken
        val orgId = store.organizationId
        val branchId = store.branchId

        try {
            val cutoffSdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            val cutoff7d = cutoffSdf.format(Date(System.currentTimeMillis() - 7L * 24L * 3600L * 1000L))
            val artUrl = "$urlBase/rest/v1/fleet_art_queue".toHttpUrlOrNull()?.newBuilder()
                ?.addQueryParameter(
                    "select",
                    "id,queue_date,file_key,file_name,file_ext,file_size_bytes,detected_at,printed_at,printed_folder,material_code,material_label,job_title,width_cm,height_cm,copies,total_sqm,advisor_name,designer_name,source_hostname,is_urgent,delivery_time_text,finish_tags,status,thumb_path,worker_hostname,last_error,order_code,customer_name,customer_phone,payment_status,sale_balance,preflight_warnings,tiff_meta"
                )
                ?.addQueryParameter("organization_id", "eq.$orgId")
                ?.addQueryParameter("branch_id", "eq.$branchId")
                ?.addQueryParameter("status", "in.(pending,processing,ready,failed)")
                ?.addQueryParameter("detected_at", "gte.$cutoff7d")
                ?.addQueryParameter("order", "is_urgent.desc,detected_at.desc")
                ?.addQueryParameter("limit", "60")
                ?.build()

            if (artUrl != null) {
                val req = Request.Builder()
                    .url(artUrl)
                    .get()
                    .header("apikey", anonKey)
                    .header("Authorization", "Bearer $token")
                    .build()
                client.newCall(req).execute().use { resp ->
                    if (resp.isSuccessful) {
                        val items = ArtQueueClient.parseArtQueueArray(JSONArray(resp.body?.string().orEmpty()))
                        processArtAlerts(ctx, store, items)
                    }
                }
            }

            val notifUrl = "$urlBase/rest/v1/fleet_art_notifications".toHttpUrlOrNull()?.newBuilder()
                ?.addQueryParameter("select", "id,title,message,notification_type,read_at,created_at")
                ?.addQueryParameter("organization_id", "eq.$orgId")
                ?.addQueryParameter("branch_id", "eq.$branchId")
                ?.addQueryParameter("read_at", "is.null")
                ?.addQueryParameter("order", "created_at.desc")
                ?.addQueryParameter("limit", "10")
                ?.build()
            if (notifUrl != null) {
                val nReq = Request.Builder()
                    .url(notifUrl)
                    .get()
                    .header("apikey", anonKey)
                    .header("Authorization", "Bearer $token")
                    .build()
                client.newCall(nReq).execute().use { resp ->
                    if (resp.isSuccessful) {
                        val arr = JSONArray(resp.body?.string().orEmpty())
                        processSystemNotifications(ctx, store, arr)
                    }
                }
            }
        } catch (_: Exception) {
            return Result.retry()
        }
        return Result.success()
    }

    private fun processArtAlerts(ctx: Context, store: ConfigStore, items: List<ArtQueueItem>) {
        val seenArts = store.getLastNotifiedArtIds()
        val seenSla = store.getLastSlaAlertedIds()
        val isFirstSeed = seenArts.isEmpty()

        for (item in items) {
            if (item.id.isBlank()) continue
            val sla = item.deliverySla()
            if (sla != null && (sla.level == "overdue" || sla.level == "critical")) {
                val slaKey = "${item.id}:${sla.level}"
                if (seenSla.add(slaKey)) {
                    postArtNotification(
                        ctx = ctx,
                        channelId = NotificationChannels.CHANNEL_SLA_CRITICAL,
                        notifId = ("sla_${item.id}").hashCode(),
                        title = "SLA ${sla.label}",
                        body = "${item.jobTitle.ifBlank { item.fileName }} · ${item.materialLabel.ifBlank { "Arte" }}",
                        artId = item.id,
                        showApprove = item.reviewStatus != "approved",
                        priority = NotificationCompat.PRIORITY_HIGH
                    )
                }
            }

            if (item.reviewStatus == "rejected") {
                val rejKey = "rej_${item.id}"
                if (!isFirstSeed && seenArts.add(rejKey)) {
                    postArtNotification(
                        ctx = ctx,
                        channelId = NotificationChannels.CHANNEL_RETURNED_ARTS,
                        notifId = rejKey.hashCode(),
                        title = "Arte devuelto a diseño",
                        body = "${item.jobTitle.ifBlank { item.fileName }}: ${item.reviewReason.ifBlank { "Revisar ajustes" }}",
                        artId = item.id,
                        showApprove = false,
                        priority = NotificationCompat.PRIORITY_HIGH
                    )
                } else {
                    seenArts.add(rejKey)
                }
            }

            if (seenArts.add(item.id) && !isFirstSeed) {
                postArtNotification(
                    ctx = ctx,
                    channelId = NotificationChannels.CHANNEL_NEW_ARTS,
                    notifId = ("art_${item.id}").hashCode(),
                    title = if (item.isUrgent) "Nuevo arte URGENTE" else "Nuevo arte en cola",
                    body = "${item.jobTitle.ifBlank { item.fileName }} · ${item.copies}V · ${item.materialLabel.ifBlank { "Sin material" }}",
                    artId = item.id,
                    showApprove = item.reviewStatus != "approved",
                    priority = if (item.isUrgent) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT
                )
            }
        }
        store.saveLastNotifiedArtIds(seenArts)
        store.saveLastSlaAlertedIds(seenSla)
    }

    private fun processSystemNotifications(ctx: Context, store: ConfigStore, arr: JSONArray) {
        val seen = store.getLastNotifiedNotifIds()
        val isFirstSeed = seen.isEmpty()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val idStr = o.optString("id", "").trim()
            if (idStr.isEmpty() || !seen.add(idStr) || isFirstSeed) continue
            val nType = o.optString("notification_type", "")
            val ch = if (nType.contains("reject", true) || nType.contains("return", true)) {
                NotificationChannels.CHANNEL_RETURNED_ARTS
            } else {
                NotificationChannels.CHANNEL_RIP_ALERTS
            }
            postArtNotification(
                ctx = ctx,
                channelId = ch,
                notifId = ("sys_$idStr").hashCode(),
                title = o.optString("title", "Alerta de Taller").ifBlank { "Alerta de Taller" },
                body = o.optString("message", "").ifBlank { "Revisa la Cola de Artes." },
                artId = "",
                showApprove = false,
                priority = NotificationCompat.PRIORITY_HIGH
            )
        }
        store.saveLastNotifiedNotifIds(seen)
    }

    private fun postArtNotification(
        ctx: Context,
        channelId: String,
        notifId: Int,
        title: String,
        body: String,
        artId: String,
        showApprove: Boolean,
        priority: Int
    ) {
        val openIntent = Intent(ctx, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("open_tab", "taller")
        }
        val openPending = PendingIntent.getActivity(
            ctx,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val builder = NotificationCompat.Builder(ctx, channelId)
            .setSmallIcon(R.drawable.ic_notification_letop)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(priority)
            .setAutoCancel(true)
            .setContentIntent(openPending)
            .addAction(0, "Ver cola", openPending)

        if (showApprove && artId.isNotBlank()) {
            val approveIntent = Intent(ctx, NotificationActionReceiver::class.java).apply {
                action = NotificationActionReceiver.ACTION_APPROVE_ART
                putExtra(NotificationActionReceiver.EXTRA_ART_ID, artId)
                putExtra(NotificationActionReceiver.EXTRA_NOTIFICATION_ID, notifId)
            }
            val approvePending = PendingIntent.getBroadcast(
                ctx,
                notifId + 77,
                approveIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.addAction(0, "Aprobar", approvePending)
        }

        if (canPostNotifications(ctx)) {
            try {
                NotificationManagerCompat.from(ctx).notify(notifId, builder.build())
            } catch (_: SecurityException) {
            }
        }
    }

    private fun canPostNotifications(ctx: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    companion object {
        private const val WORK_NAME = "vc_art_bg_notifications"

        fun schedule(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = PeriodicWorkRequestBuilder<ArtBackgroundWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context.applicationContext).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                req
            )
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context.applicationContext).cancelUniqueWork(WORK_NAME)
        }
    }
}

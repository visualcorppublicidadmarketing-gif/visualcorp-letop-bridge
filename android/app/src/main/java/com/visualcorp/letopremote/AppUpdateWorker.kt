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
import java.util.concurrent.TimeUnit

class AppUpdateWorker(
    appContext: Context,
    params: WorkerParameters
) : Worker(appContext, params) {

    override fun doWork(): Result {
        val ctx = applicationContext
        val store = ConfigStore(ctx)
        if (!store.autoUpdateEnabled) return Result.success()

        NotificationChannels.ensureAll(ctx)
        val (info, _) = AppUpdater.checkForUpdateSync(ctx)
        if (info == null) return Result.success()

        val apkFile = AppUpdater.downloadApkSilentlySync(ctx, info)
        if (apkFile == null) return Result.retry()

        if (store.lastNotifiedUpdateVersion != info.latestVersion) {
            store.lastNotifiedUpdateVersion = info.latestVersion
            postUpdateReadyNotification(ctx, info.latestVersion)
        }
        return Result.success()
    }

    private fun postUpdateReadyNotification(ctx: Context, version: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val openIntent = Intent(ctx, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("trigger_install_update", version)
        }
        val pending = PendingIntent.getActivity(
            ctx,
            NOTIF_ID,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notif = NotificationCompat.Builder(ctx, NotificationChannels.CHANNEL_APP_UPDATES)
            .setSmallIcon(R.drawable.ic_notification_letop)
            .setContentTitle("Visual Corp v$version lista")
            .setContentText("Ya se descargó en segundo plano. Toca para instalar en 1 toque.")
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pending)
            .addAction(0, "Instalar ahora", pending)
            .build()
        try {
            NotificationManagerCompat.from(ctx).notify(NOTIF_ID, notif)
        } catch (_: SecurityException) {
        }
    }

    companion object {
        private const val WORK_NAME = "vc_app_auto_update"
        private const val NOTIF_ID = 4910

        fun schedule(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = PeriodicWorkRequestBuilder<AppUpdateWorker>(2, TimeUnit.HOURS)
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

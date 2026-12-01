package com.visualcorp.letopremote

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.widget.RemoteViews

class ImpresorasWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        val statusText = context.getString(R.string.widget_status_ready)
        for (appWidgetId in appWidgetIds) {
            updateWidgetView(context, appWidgetManager, appWidgetId, statusText)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action != ACTION_WIDGET_PAUSE_RESUME) {
            return
        }

        val pendingResult = goAsync()
        val appContext = context.applicationContext
        val configStore = ConfigStore(appContext)
        val manager = AppWidgetManager.getInstance(appContext)
        val widgetIds = manager.getAppWidgetIds(ComponentName(appContext, ImpresorasWidgetProvider::class.java))

        if (!configStore.isPaired()) {
            widgetIds.forEach { id ->
                updateWidgetView(appContext, manager, id, "Sin emparejar")
            }
            pendingResult.finish()
            return
        }
        if (configStore.selectedPrinterId.isBlank()) {
            widgetIds.forEach { id ->
                updateWidgetView(appContext, manager, id, "Selecciona una impresora")
            }
            pendingResult.finish()
            return
        }

        vibrateBrief(appContext)
        widgetIds.forEach { id ->
            updateWidgetView(appContext, manager, id, "Enviando…")
        }

        SupabaseBroadcaster.sendCommand(
            configStore = configStore,
            action = "pause_resume",
            source = "android-button",
            targetPrinterId = configStore.selectedPrinterId
        ) { ok, _, _ ->
            val status = if (ok) "Pausa enviada ✓" else "Error de red"
            widgetIds.forEach { id ->
                updateWidgetView(appContext, manager, id, status)
            }
            pendingResult.finish()
        }
    }

    private fun vibrateBrief(context: Context) {
        try {
            val effect = VibrationEffect.createOneShot(55L, VibrationEffect.DEFAULT_AMPLITUDE)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val manager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                manager?.defaultVibrator?.vibrate(effect)
            } else {
                @Suppress("DEPRECATION")
                val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                vibrator?.vibrate(effect)
            }
        } catch (_: Exception) {
        }
    }

    companion object {
        const val ACTION_WIDGET_PAUSE_RESUME = "com.visualcorp.letopremote.ACTION_WIDGET_PAUSE_RESUME"

        fun refreshAllWidgets(context: Context, statusOverride: String? = null) {
            try {
                val appContext = context.applicationContext
                val manager = AppWidgetManager.getInstance(appContext)
                val ids = manager.getAppWidgetIds(
                    ComponentName(appContext, ImpresorasWidgetProvider::class.java)
                )
                if (ids.isEmpty()) return
                val status = statusOverride ?: appContext.getString(R.string.widget_status_ready)
                for (id in ids) {
                    updateWidgetView(appContext, manager, id, status)
                }
            } catch (_: Exception) {
            }
        }

        fun requestUpdate(context: Context, statusOverride: String? = null) {
            refreshAllWidgets(context, statusOverride)
        }

        private fun updateWidgetView(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int,
            statusText: String
        ) {
            val configStore = ConfigStore(context.applicationContext)
            val views = RemoteViews(context.packageName, R.layout.widget_impresoras)
            views.setTextViewText(R.id.tvWidgetPrinterName, configStore.selectedPrinterName)
            views.setTextViewText(R.id.tvWidgetStatus, statusText)

            val pauseIntent = Intent(context, ImpresorasWidgetProvider::class.java).apply {
                action = ACTION_WIDGET_PAUSE_RESUME
            }
            val pausePendingIntent = PendingIntent.getBroadcast(
                context,
                appWidgetId + 1000,
                pauseIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.btnWidgetPause, pausePendingIntent)

            val openIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val openPendingIntent = PendingIntent.getActivity(
                context,
                appWidgetId + 2000,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.btnWidgetOpen, openPendingIntent)
            views.setOnClickPendingIntent(R.id.tvWidgetPrinterName, openPendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}

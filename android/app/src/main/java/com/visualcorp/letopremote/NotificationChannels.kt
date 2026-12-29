package com.visualcorp.letopremote

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build

object NotificationChannels {
    const val CHANNEL_SLA_CRITICAL = "vc_sla_critical"
    const val CHANNEL_NEW_ARTS = "vc_new_arts"
    const val CHANNEL_RETURNED_ARTS = "vc_returned_arts"
    const val CHANNEL_RIP_ALERTS = "vc_rip_alerts"
    const val CHANNEL_LIVE_LOCATION = "vc_live_location"
    const val CHANNEL_APP_UPDATES = "vc_app_updates"

    fun ensureAll(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

        val channels = listOf(
            NotificationChannel(
                CHANNEL_SLA_CRITICAL,
                "SLA Crítico y Atrasos",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Alertas urgentes cuando un arte está atrasado o por vencer."
                enableVibration(true)
            },
            NotificationChannel(
                CHANNEL_NEW_ARTS,
                "Nuevos Artes en Cola",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Aviso cuando ingresan nuevos artes pendientes de impresión."
            },
            NotificationChannel(
                CHANNEL_RETURNED_ARTS,
                "Artes Devueltos a Diseño",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Aviso inmediato cuando un arte es devuelto a diseño."
            },
            NotificationChannel(
                CHANNEL_RIP_ALERTS,
                "Alertas de Impresora / RIP",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Alertas operativas de cola, pausas, errores de cabezal o desconexiones."
            },
            NotificationChannel(
                CHANNEL_LIVE_LOCATION,
                "Ubicación en Vivo (En Ruta)",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Notificación persistente mientras compartes tu ubicación de instalación o entrega."
                setShowBadge(false)
            },
            NotificationChannel(
                CHANNEL_APP_UPDATES,
                "Actualizaciones de la App",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Avisa cuando hay una nueva versión lista para instalar en 1 toque."
            }
        )
        nm.createNotificationChannels(channels)
    }
}

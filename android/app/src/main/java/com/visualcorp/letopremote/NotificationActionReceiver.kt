package com.visualcorp.letopremote

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import java.util.concurrent.Executors

class NotificationActionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action == ACTION_STOP_LOCATION) {
            val stopIntent = Intent(context, LiveLocationService::class.java).apply {
                this.action = LiveLocationService.ACTION_STOP
            }
            context.startService(stopIntent)
            return
        }
        if (action != ACTION_APPROVE_ART) return

        val artId = intent.getStringExtra(EXTRA_ART_ID).orEmpty().trim()
        val notifId = intent.getIntExtra(EXTRA_NOTIFICATION_ID, 0)
        if (artId.isEmpty()) return

        val pending = goAsync()
        val appCtx = context.applicationContext
        executor.execute {
            try {
                val store = ConfigStore(appCtx)
                val author = store.operatorName.ifBlank { "Móvil" }
                val ok = ArtQueueClient.approveArtByIdSync(store, artId, author)
                if (ok && notifId != 0) {
                    val nm = appCtx.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                    nm?.cancel(notifId)
                }
                mainHandler.post {
                    Toast.makeText(
                        appCtx,
                        if (ok) "Arte aprobado desde notificación." else "No se pudo aprobar (sin conexión).",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            } finally {
                pending.finish()
            }
        }
    }

    companion object {
        const val ACTION_APPROVE_ART = "com.visualcorp.letopremote.ACTION_APPROVE_ART"
        const val ACTION_STOP_LOCATION = "com.visualcorp.letopremote.ACTION_STOP_LOCATION"
        const val EXTRA_ART_ID = "art_id"
        const val EXTRA_NOTIFICATION_ID = "notification_id"
        private val executor = Executors.newSingleThreadExecutor()
        private val mainHandler = Handler(Looper.getMainLooper())
    }
}

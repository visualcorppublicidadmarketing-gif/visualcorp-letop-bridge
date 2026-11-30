package com.visualcorp.letopremote

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.media.VolumeProviderCompat

class VolumeTriggerService : Service() {

    private lateinit var configStore: ConfigStore
    private var audioTrack: AudioTrack? = null
    private var mediaSession: MediaSessionCompat? = null
    private var wakeLock: PowerManager.WakeLock? = null

    @Volatile
    private var lastTriggerElapsedMs: Long = 0L

    override fun onCreate() {
        super.onCreate()
        configStore = ConfigStore(applicationContext)
        isRunning = true

        createNotificationChannel()
        val notification = buildNotification()
        ServiceCompat.startForeground(
            this,
            NOTIFICATION_ID,
            notification,
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
        )

        acquireWakeLock()
        startSilentAudioLoop()
        startMediaSession()

        emitStatus(getString(R.string.status_service_active), running = true)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        isRunning = false

        try {
            mediaSession?.isActive = false
            mediaSession?.release()
        } catch (_: Exception) {
        }
        mediaSession = null

        try {
            audioTrack?.pause()
            audioTrack?.flush()
            audioTrack?.stop()
            audioTrack?.release()
        } catch (_: Exception) {
        }
        audioTrack = null

        try {
            if (wakeLock?.isHeld == true) {
                wakeLock?.release()
            }
        } catch (_: Exception) {
        }
        wakeLock = null

        emitStatus("Control por botón de volumen detenido.", running = false)
        super.onDestroy()
    }

    private fun acquireWakeLock() {
        val powerManager = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
        wakeLock = powerManager.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK,
            "VisualCorpLetopRemote::VolumeTriggerWakeLock"
        ).apply {
            setReferenceCounted(false)
            acquire(12 * 60 * 60 * 1000L)
        }
    }

    private fun startSilentAudioLoop() {
        val sampleRate = 8000
        val minBufferBytes = AudioTrack.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(sampleRate)

        val bufferSizeBytes = if (minBufferBytes % 2 == 0) minBufferBytes else minBufferBytes + 1
        val frameCount = bufferSizeBytes / 2
        val silenceBytes = ByteArray(bufferSizeBytes)

        val attributes = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build()

        val format = AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(sampleRate)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build()

        val track = AudioTrack.Builder()
            .setAudioAttributes(attributes)
            .setAudioFormat(format)
            .setBufferSizeInBytes(bufferSizeBytes)
            .setTransferMode(AudioTrack.MODE_STATIC)
            .build()

        track.write(silenceBytes, 0, silenceBytes.size)
        track.setLoopPoints(0, frameCount, -1)
        track.play()
        audioTrack = track
    }

    private fun startMediaSession() {
        val openAppIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingOpenApp = PendingIntent.getActivity(
            this,
            0,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val volumeProvider = object : VolumeProviderCompat(
            VOLUME_CONTROL_RELATIVE,
            100,
            50
        ) {
            override fun onAdjustVolume(direction: Int) {
                if (direction == 0) {
                    return
                }
                handleVolumePress(direction)
            }
        }

        val session = MediaSessionCompat(this, "VisualCorpLetopVolumeSession").apply {
            setSessionActivity(pendingOpenApp)
            setPlaybackState(
                PlaybackStateCompat.Builder()
                    .setState(PlaybackStateCompat.STATE_PLAYING, 0L, 1.0f)
                    .build()
            )
            setPlaybackToRemote(volumeProvider)
            isActive = true
        }
        mediaSession = session
    }

    private fun handleVolumePress(direction: Int) {
        val now = SystemClock.elapsedRealtime()
        if (now - lastTriggerElapsedMs < DEBOUNCE_MS) {
            return
        }
        lastTriggerElapsedMs = now

        vibrateShort()

        val label = if (direction > 0) "Volumen +" else "Volumen -"
        emitStatus("$label detectado: enviando Pausar / Continuar...", running = true)

        SupabaseBroadcaster.sendCommand(
            configStore = configStore,
            action = "pause_resume",
            source = "android-volume"
        ) { ok, _, detail ->
            val msg = if (ok) {
                "[$label] Pausar / Continuar enviado correctamente."
            } else {
                "[$label] $detail"
            }
            emitStatus(msg, running = isRunning)
        }
    }

    private fun vibrateShort() {
        try {
            val effect = VibrationEffect.createOneShot(70L, VibrationEffect.DEFAULT_AMPLITUDE)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val manager = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                manager?.defaultVibrator?.vibrate(effect)
            } else {
                @Suppress("DEPRECATION")
                val vibrator = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                vibrator?.vibrate(effect)
            }
        } catch (_: Exception) {
        }
    }

    private fun createNotificationChannel() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.notification_channel_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.notification_channel_desc)
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPendingIntent = PendingIntent.getActivity(
            this,
            1,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = Intent(this, VolumeTriggerService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPendingIntent = PendingIntent.getService(
            this,
            2,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification_letop)
            .setContentTitle(getString(R.string.notification_title))
            .setContentText(getString(R.string.notification_text))
            .setContentIntent(openPendingIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(0, "Detener", stopPendingIntent)
            .build()
    }

    private fun emitStatus(message: String, running: Boolean) {
        val intent = Intent(ACTION_STATUS_UPDATE).apply {
            setPackage(packageName)
            putExtra(EXTRA_MESSAGE, message)
            putExtra(EXTRA_RUNNING, running)
        }
        sendBroadcast(intent)
    }

    companion object {
        private const val CHANNEL_ID = "letop_volume_trigger_channel"
        private const val NOTIFICATION_ID = 4102
        private const val DEBOUNCE_MS = 900L
        private const val ACTION_STOP = "com.visualcorp.letopremote.ACTION_STOP_SERVICE"

        const val ACTION_STATUS_UPDATE = "com.visualcorp.letopremote.STATUS_UPDATE"
        const val EXTRA_MESSAGE = "extra_message"
        const val EXTRA_RUNNING = "extra_running"

        @Volatile
        var isRunning: Boolean = false
            private set
    }
}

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
import android.os.Handler
import android.os.IBinder
import android.os.Looper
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
    private var voiceAnnouncer: VoiceAnnouncer? = null
    private var audioTrack: AudioTrack? = null
    private var mediaSession: MediaSessionCompat? = null
    private var wakeLock: PowerManager.WakeLock? = null

    private val mainHandler = Handler(Looper.getMainLooper())
    private val gestureLock = Any()
    private var pendingTapCount: Int = 0
    private var lastRawPressMs: Long = 0L
    private var cooldownUntilMs: Long = 0L
    private var lastDirectionLabel: String = "Volumen"

    private val resolveGestureRunnable = Runnable {
        val count: Int
        val directionLabel: String
        synchronized(gestureLock) {
            count = pendingTapCount
            directionLabel = lastDirectionLabel
            pendingTapCount = 0
            if (count > 0) {
                cooldownUntilMs = SystemClock.elapsedRealtime() + POST_ACTION_COOLDOWN_MS
            }
        }
        if (count > 0) {
            executeGesture(count, directionLabel)
        }
    }

    override fun onCreate() {
        super.onCreate()
        configStore = ConfigStore(applicationContext)
        voiceAnnouncer = VoiceAnnouncer(applicationContext, configStore)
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

        emitStatus(
            getString(R.string.status_service_active, configStore.selectedPrinterName),
            running = true
        )
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_REFRESH_NOTIFICATION -> {
                updateForegroundNotification()
            }
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        isRunning = false
        mainHandler.removeCallbacksAndMessages(null)

        try {
            voiceAnnouncer?.shutdown()
        } catch (_: Exception) {
        }
        voiceAnnouncer = null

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
            "VisualCorpImpresoras::VolumeTriggerWakeLock"
        ).apply {
            setReferenceCounted(false)
            acquire(12 * 60 * 60 * 1000L)
        }
    }

    private fun startSilentAudioLoop() {
        try {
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
        } catch (_: Exception) {
            audioTrack = null
        }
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

        val session = MediaSessionCompat(this, "VisualCorpImpresorasVolumeSession").apply {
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
        var triggerEmergencyImmediately = false
        var label = "Volumen"

        synchronized(gestureLock) {
            if (now < cooldownUntilMs) {
                return
            }
            if (now - lastRawPressMs < HARDWARE_DEBOUNCE_MS) {
                return
            }
            lastRawPressMs = now
            label = if (direction > 0) "Volumen +" else "Volumen -"
            lastDirectionLabel = label
            pendingTapCount += 1

            mainHandler.removeCallbacks(resolveGestureRunnable)
            if (pendingTapCount >= 3) {
                pendingTapCount = 0
                cooldownUntilMs = now + POST_ACTION_COOLDOWN_MS
                triggerEmergencyImmediately = true
            } else {
                mainHandler.postDelayed(resolveGestureRunnable, MULTI_TAP_WINDOW_MS)
            }
        }

        if (triggerEmergencyImmediately) {
            executeGesture(3, label)
        }
    }

    private fun executeGesture(tapCount: Int, directionLabel: String) {
        val targetId = configStore.selectedPrinterId
        val targetName = configStore.selectedPrinterName

        when {
            tapCount >= 3 -> {
                vibratePattern(VibrationMode.TRIPLE_EMERGENCY)
                val allLabel = getString(R.string.all_printers_name)
                emitStatus("[$directionLabel · 3x] Pausa de emergencia → TODAS las impresoras…", running = true)
                voiceAnnouncer?.speakIfEnabled("Pausa de emergencia en todas las impresoras")

                SupabaseBroadcaster.sendCommand(
                    configStore = configStore,
                    action = "pause_resume",
                    source = "android-volume-3x",
                    targetPrinterId = ConfigStore.ALL_PRINTERS_ID
                ) { ok, _, detail ->
                    val msg = if (ok) {
                        "[3x Emergencia] Pausa enviada a $allLabel."
                    } else {
                        "[3x Emergencia] $detail"
                    }
                    emitStatus(msg, running = isRunning)
                }
            }

            tapCount == 2 -> {
                val doubleAction = configStore.volumeDoubleTapAction
                if (doubleAction == ConfigStore.DOUBLE_TAP_NONE) {
                    vibratePattern(VibrationMode.SINGLE)
                    emitStatus("[$directionLabel · 2x] Acción secundaria desactivada en Ajustes.", running = true)
                    return
                }

                vibratePattern(VibrationMode.DOUBLE)
                when (doubleAction) {
                    ConfigStore.DOUBLE_TAP_CUSTOM_MACRO -> {
                        val savedId = configStore.volumeDoubleTapTargetId
                        val macro = if (savedId.isNotBlank()) {
                            configStore.findMacroForSelectedPrinter(savedId)
                        } else {
                            configStore.findFirstMacroForSelectedPrinter()
                        }
                        val resolvedId = macro?.id ?: savedId
                        if (resolvedId.isNotBlank()) {
                            val resolvedLabel = macro?.label
                                ?: configStore.volumeDoubleTapTargetLabel.ifBlank { resolvedId }
                            val resolvedAction = macro?.action?.ifBlank { "custom_macro" } ?: "custom_macro"
                            emitStatus("[$directionLabel · 2x] Macro \"$resolvedLabel\" → \"$targetName\"…", running = true)
                            voiceAnnouncer?.speakIfEnabled("$resolvedLabel en $targetName")
                            SupabaseBroadcaster.sendCommand(
                                configStore = configStore,
                                action = resolvedAction,
                                source = "android-volume-2x",
                                targetPrinterId = targetId,
                                macroId = resolvedId,
                                macroLabel = resolvedLabel
                            ) { ok, _, detail ->
                                val msg = if (ok) "[2x] Macro \"$resolvedLabel\" enviada a \"$targetName\"." else "[2x] $detail"
                                emitStatus(msg, running = isRunning)
                            }
                        } else {
                            sendSecondaryPlay(directionLabel, targetId, targetName)
                        }
                    }

                    ConfigStore.DOUBLE_TAP_SEQUENCE -> {
                        val savedId = configStore.volumeDoubleTapTargetId
                        val seq = configStore.findSequenceForSelectedPrinter(savedId)
                        val resolvedId = seq?.id ?: savedId
                        if (resolvedId.isNotBlank()) {
                            val resolvedName = seq?.name
                                ?: configStore.volumeDoubleTapTargetLabel.ifBlank { resolvedId }
                            emitStatus("[$directionLabel · 2x] Secuencia \"$resolvedName\" → \"$targetName\"…", running = true)
                            voiceAnnouncer?.speakIfEnabled("Secuencia $resolvedName en $targetName")
                            SupabaseBroadcaster.sendCommand(
                                configStore = configStore,
                                action = "run_sequence",
                                source = "android-volume-2x",
                                targetPrinterId = targetId,
                                sequenceId = resolvedId,
                                sequenceLabel = resolvedName
                            ) { ok, _, detail ->
                                val msg = if (ok) "[2x] Secuencia \"$resolvedName\" enviada a \"$targetName\"." else "[2x] $detail"
                                emitStatus(msg, running = isRunning)
                            }
                        } else {
                            sendSecondaryPlay(directionLabel, targetId, targetName)
                        }
                    }

                    ConfigStore.DOUBLE_TAP_FIRST_MACRO -> {
                        val macro = configStore.findFirstMacroForSelectedPrinter()
                        if (macro != null) {
                            emitStatus("[$directionLabel · 2x] Macro \"${macro.label}\" → \"$targetName\"…", running = true)
                            voiceAnnouncer?.speakIfEnabled("${macro.label} en $targetName")
                            SupabaseBroadcaster.sendCommand(
                                configStore = configStore,
                                action = macro.action.ifBlank { "custom_macro" },
                                source = "android-volume-2x",
                                targetPrinterId = targetId,
                                macroId = macro.id,
                                macroLabel = macro.label
                            ) { ok, _, detail ->
                                val msg = if (ok) "[2x] Macro \"${macro.label}\" enviada a \"$targetName\"." else "[2x] $detail"
                                emitStatus(msg, running = isRunning)
                            }
                        } else {
                            sendSecondaryPlay(directionLabel, targetId, targetName)
                        }
                    }

                    ConfigStore.DOUBLE_TAP_SCREENSHOT -> {
                        emitStatus("[$directionLabel · 2x] Captura de pantalla → \"$targetName\"…", running = true)
                        voiceAnnouncer?.speakIfEnabled("Capturando pantalla de $targetName")
                        SupabaseBroadcaster.sendCommand(
                            configStore = configStore,
                            action = "capture_screenshot",
                            source = "android-volume-2x",
                            targetPrinterId = targetId
                        ) { ok, _, detail ->
                            val msg = if (ok) "[2x] Captura solicitada a \"$targetName\"." else "[2x] $detail"
                            emitStatus(msg, running = isRunning)
                        }
                    }

                    else -> {
                        sendSecondaryPlay(directionLabel, targetId, targetName)
                    }
                }
            }

            else -> {
                vibratePattern(VibrationMode.SINGLE)
                emitStatus("[$directionLabel · 1x] Pausar / Continuar → \"$targetName\"…", running = true)
                voiceAnnouncer?.speakIfEnabled("Pausa enviada a $targetName")

                SupabaseBroadcaster.sendCommand(
                    configStore = configStore,
                    action = "pause_resume",
                    source = "android-volume",
                    targetPrinterId = targetId
                ) { ok, _, detail ->
                    val msg = if (ok) {
                        "[$directionLabel] Pausar / Continuar enviado a \"$targetName\"."
                    } else {
                        "[$directionLabel] $detail"
                    }
                    emitStatus(msg, running = isRunning)
                }
            }
        }
    }

    private fun sendSecondaryPlay(directionLabel: String, targetId: String, targetName: String) {
        emitStatus("[$directionLabel · 2x] Play / Imprimir → \"$targetName\"…", running = true)
        voiceAnnouncer?.speakIfEnabled("Play enviado a $targetName")
        SupabaseBroadcaster.sendCommand(
            configStore = configStore,
            action = "play",
            source = "android-volume-2x",
            targetPrinterId = targetId
        ) { ok, _, detail ->
            val msg = if (ok) "[2x] Play / Imprimir enviado a \"$targetName\"." else "[2x] $detail"
            emitStatus(msg, running = isRunning)
        }
    }

    private enum class VibrationMode {
        SINGLE,
        DOUBLE,
        TRIPLE_EMERGENCY
    }

    private fun vibratePattern(mode: VibrationMode) {
        try {
            val effect = when (mode) {
                VibrationMode.SINGLE ->
                    VibrationEffect.createOneShot(65L, VibrationEffect.DEFAULT_AMPLITUDE)
                VibrationMode.DOUBLE ->
                    VibrationEffect.createWaveform(longArrayOf(0L, 60L, 70L, 60L), -1)
                VibrationMode.TRIPLE_EMERGENCY ->
                    VibrationEffect.createOneShot(320L, VibrationEffect.DEFAULT_AMPLITUDE)
            }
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

    private fun updateForegroundNotification() {
        try {
            val manager = getSystemService(NotificationManager::class.java) ?: return
            manager.notify(NOTIFICATION_ID, buildNotification())
        } catch (_: Exception) {
        }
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

        val targetName = configStore.selectedPrinterName

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification_letop)
            .setContentTitle(getString(R.string.notification_title))
            .setContentText(getString(R.string.notification_text, targetName))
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
        private const val HARDWARE_DEBOUNCE_MS = 90L
        private const val MULTI_TAP_WINDOW_MS = 420L
        private const val POST_ACTION_COOLDOWN_MS = 550L
        private const val ACTION_STOP = "com.visualcorp.letopremote.ACTION_STOP_SERVICE"
        const val ACTION_REFRESH_NOTIFICATION = "com.visualcorp.letopremote.ACTION_REFRESH_NOTIFICATION"

        const val ACTION_STATUS_UPDATE = "com.visualcorp.letopremote.STATUS_UPDATE"
        const val EXTRA_MESSAGE = "extra_message"
        const val EXTRA_RUNNING = "extra_running"

        @Volatile
        var isRunning: Boolean = false
            private set
    }
}

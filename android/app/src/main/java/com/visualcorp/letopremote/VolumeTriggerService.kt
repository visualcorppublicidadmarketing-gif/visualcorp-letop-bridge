package com.visualcorp.letopremote

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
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
import androidx.core.content.ContextCompat
import androidx.media.VolumeProviderCompat

class VolumeTriggerService : Service() {

    private lateinit var configStore: ConfigStore
    private var voiceAnnouncer: VoiceAnnouncer? = null
    private var audioManager: AudioManager? = null
    private var audioFocusRequest: AudioFocusRequest? = null
    private var audioTrack: AudioTrack? = null
    private var mediaSession: MediaSessionCompat? = null
    private var wakeLock: PowerManager.WakeLock? = null

    private val mainHandler = Handler(Looper.getMainLooper())
    private val gestureLock = Any()
    private var pendingTapCount: Int = 0
    private var lastRawPressMs: Long = 0L
    private var lastSource: String = ""
    private var lastDirection: Int = 1
    private var cooldownUntilMs: Long = 0L
    private var lastDirectionLabel: String = "Volumen"

    // Layer 3: OEM fallback (VOLUME_CHANGED_ACTION)
    private var lastKnownStreamVolume: Int = -1
    private var ignoreVolumeChangeUntilMs: Long = 0L
    private var volumeReceiverRegistered = false

    private val volumeChangeReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != ACTION_VOLUME_CHANGED) return
            val streamType = intent.getIntExtra(EXTRA_VOLUME_STREAM_TYPE, -1)
            if (streamType != AudioManager.STREAM_MUSIC) return
            val now = SystemClock.elapsedRealtime()
            if (now < ignoreVolumeChangeUntilMs) return

            val am = audioManager ?: return
            val newVol = intent.getIntExtra(EXTRA_VOLUME_STREAM_VALUE, am.getStreamVolume(AudioManager.STREAM_MUSIC))
            val prevVol = if (lastKnownStreamVolume >= 0) {
                lastKnownStreamVolume
            } else {
                intent.getIntExtra(EXTRA_PREV_VOLUME_STREAM_VALUE, newVol)
            }
            if (newVol == prevVol) return

            val direction = if (newVol > prevVol) 1 else -1
            // Only intercept & restore when the button matches the active filter (or during Test Mode)
            val filter = configStore.volumeButtonFilter
            val allowed = testModeEnabled || filter == "both" ||
                (filter == "up" && direction > 0) ||
                (filter == "down" && direction < 0)
            if (!allowed) {
                lastKnownStreamVolume = newVol
                return
            }

            ignoreVolumeChangeUntilMs = now + RESTORE_SUPPRESS_MS
            try {
                am.setStreamVolume(AudioManager.STREAM_MUSIC, prevVol, 0)
            } catch (_: Exception) {
            }
            lastKnownStreamVolume = prevVol
            handleVolumePress(direction, "VolObserver")
        }
    }

    private val resolveGestureRunnable = Runnable {
        val count: Int
        val direction: Int
        val directionLabel: String
        val source: String
        synchronized(gestureLock) {
            count = pendingTapCount
            direction = lastDirection
            directionLabel = lastDirectionLabel
            source = lastSource
            pendingTapCount = 0
            if (count > 0) {
                cooldownUntilMs = SystemClock.elapsedRealtime() + configStore.volumeCooldownMs
            }
        }
        if (count > 0) {
            executeGesture(count, direction, directionLabel, source)
        }
    }

    override fun onCreate() {
        super.onCreate()
        configStore = ConfigStore(applicationContext)
        voiceAnnouncer = VoiceAnnouncer(applicationContext, configStore)
        audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        activeInstance = this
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
        requestAudioFocus()
        startSilentAudioLoop()
        startMediaSession()
        registerVolumeObserverFallback()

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
        if (activeInstance === this) activeInstance = null
        mainHandler.removeCallbacksAndMessages(null)

        if (volumeReceiverRegistered) {
            try {
                unregisterReceiver(volumeChangeReceiver)
            } catch (_: Exception) {
            }
            volumeReceiverRegistered = false
        }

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
            audioFocusRequest?.let { req -> audioManager?.abandonAudioFocusRequest(req) }
        } catch (_: Exception) {
        }
        audioFocusRequest = null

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

    private fun requestAudioFocus() {
        val am = audioManager ?: return
        try {
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()
            val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(attrs)
                .setWillPauseWhenDucked(false)
                .setOnAudioFocusChangeListener { /* silent session tolerates transient loss */ }
                .build()
            audioFocusRequest = req
            am.requestAudioFocus(req)
        } catch (_: Exception) {
            audioFocusRequest = null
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
                if (direction == 0) return
                handleVolumePress(direction, "MediaSession")
            }
        }

        val session = MediaSessionCompat(this, "VisualCorpImpresorasVolumeSession").apply {
            setSessionActivity(pendingOpenApp)
            @Suppress("DEPRECATION")
            setFlags(
                MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS or
                    MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS
            )
            setCallback(object : MediaSessionCompat.Callback() {})
            setPlaybackState(
                PlaybackStateCompat.Builder()
                    .setActions(
                        PlaybackStateCompat.ACTION_PLAY_PAUSE or
                            PlaybackStateCompat.ACTION_PLAY or
                            PlaybackStateCompat.ACTION_PAUSE
                    )
                    .setState(PlaybackStateCompat.STATE_PLAYING, 0L, 1.0f)
                    .build()
            )
            setPlaybackToRemote(volumeProvider)
            isActive = true
        }
        mediaSession = session
    }

    private fun registerVolumeObserverFallback() {
        val am = audioManager ?: return
        try {
            val maxVol = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            val currentVol = am.getStreamVolume(AudioManager.STREAM_MUSIC)
            // Keep volume 1 step off edges so OEM volume-delta broadcasts always fire
            if (maxVol >= 3) {
                val safeVol = currentVol.coerceIn(1, maxVol - 1)
                if (safeVol != currentVol) {
                    ignoreVolumeChangeUntilMs = SystemClock.elapsedRealtime() + RESTORE_SUPPRESS_MS
                    am.setStreamVolume(AudioManager.STREAM_MUSIC, safeVol, 0)
                }
                lastKnownStreamVolume = safeVol
            } else {
                lastKnownStreamVolume = currentVol
            }
            val filter = IntentFilter(ACTION_VOLUME_CHANGED)
            ContextCompat.registerReceiver(
                this,
                volumeChangeReceiver,
                filter,
                ContextCompat.RECEIVER_EXPORTED
            )
            volumeReceiverRegistered = true
        } catch (_: Exception) {
            volumeReceiverRegistered = false
        }
    }

    private fun handleVolumePress(direction: Int, source: String) {
        val filter = configStore.volumeButtonFilter
        if (!testModeEnabled) {
            if (filter == "up" && direction < 0) return
            if (filter == "down" && direction > 0) return
        }

        val now = SystemClock.elapsedRealtime()
        var triggerEmergencyImmediately = false
        var label = "Volumen"
        var currentCount = 0
        val tapWindowMs = configStore.volumeTapWindowMs
        val cooldownMs = configStore.volumeCooldownMs

        synchronized(gestureLock) {
            // Cross-layer deduplication: ignore echoes from a different engine within 120ms
            if (source != lastSource && now - lastRawPressMs < CROSS_LAYER_DEDUPE_MS) {
                return
            }
            if (!testModeEnabled && now < cooldownUntilMs) {
                return
            }
            if (now - lastRawPressMs < HARDWARE_DEBOUNCE_MS) {
                return
            }
            lastRawPressMs = now
            lastSource = source
            lastDirection = direction
            label = if (direction > 0) "Vol +" else "Vol -"
            lastDirectionLabel = label
            pendingTapCount += 1
            currentCount = pendingTapCount

            mainHandler.removeCallbacks(resolveGestureRunnable)
            if (pendingTapCount >= 3) {
                pendingTapCount = 0
                if (!testModeEnabled) {
                    cooldownUntilMs = now + cooldownMs
                }
                triggerEmergencyImmediately = true
            } else {
                mainHandler.postDelayed(resolveGestureRunnable, tapWindowMs)
            }
        }

        if (testModeEnabled) {
            onTestEvent?.invoke(direction, currentCount, source, false)
        }

        if (triggerEmergencyImmediately) {
            executeGesture(3, direction, label, source)
        }
    }

    private fun executeGesture(tapCount: Int, direction: Int, directionLabel: String, source: String) {
        val gestureNumber = tapCount.coerceIn(1, 3)

        if (testModeEnabled) {
            if (configStore.volumeVibrateEnabled) vibratePattern(vibrationFor(gestureNumber))
            onTestEvent?.invoke(direction, gestureNumber, source, true)
            return
        }

        val targetId = configStore.selectedPrinterId
        val binding = configStore.volumeGestureBinding(gestureNumber)
        val prefix = "[$directionLabel · ${gestureNumber}x · $source]"

        if (binding.action == ConfigStore.DOUBLE_TAP_NONE) {
            if (configStore.volumeVibrateEnabled) vibratePattern(vibrationFor(gestureNumber))
            emitStatus("$prefix Gesto desactivado en Ajustes.", running = true)
            return
        }
        if (targetId.isBlank() || targetId.equals(ConfigStore.ALL_PRINTERS_ID, ignoreCase = true)) {
            if (configStore.volumeVibrateEnabled) vibratePattern(VibrationMode.SINGLE)
            emitStatus("$prefix Selecciona una impresora específica en la app.", running = true)
            return
        }
        val target = configStore.selectedPrinter()
        if (target == null || target.printerId != targetId) {
            if (configStore.volumeVibrateEnabled) vibratePattern(VibrationMode.SINGLE)
            emitStatus("$prefix La impresora seleccionada no está disponible en esta sucursal.", running = true)
            return
        }
        if (target.branchId.isNotBlank() && target.branchId != configStore.branchId) {
            if (configStore.volumeVibrateEnabled) vibratePattern(VibrationMode.SINGLE)
            emitStatus("$prefix La sucursal de destino no coincide con la autorización del teléfono.", running = true)
            return
        }

        var action = binding.action
        var macroId: String? = null
        var macroLabel: String? = null
        var sequenceId: String? = null
        var sequenceLabel: String? = null
        var displayAction = binding.targetLabel.ifBlank { binding.targetId }

        when (binding.action) {
            ConfigStore.DOUBLE_TAP_FIRST_MACRO -> {
                val macro = configStore.findFirstMacroForSelectedPrinter()
                if (macro == null) {
                    emitStatus("$prefix No hay una macro configurada para ${target.printerName}.", running = true)
                    return
                }
                action = macro.action.ifBlank { "custom_macro" }
                macroId = macro.id
                macroLabel = macro.label
                displayAction = "Macro ${macro.label}"
            }
            ConfigStore.DOUBLE_TAP_CUSTOM_MACRO -> {
                val macro = configStore.findMacroForSelectedPrinter(binding.targetId)
                if (macro == null) {
                    emitStatus("$prefix La macro configurada ya no está disponible para ${target.printerName}.", running = true)
                    return
                }
                action = macro.action.ifBlank { "custom_macro" }
                macroId = macro.id
                macroLabel = macro.label
                displayAction = "Macro ${macro.label}"
            }
            ConfigStore.DOUBLE_TAP_SEQUENCE -> {
                val sequence = configStore.findSequenceForSelectedPrinter(binding.targetId)
                if (sequence == null) {
                    emitStatus("$prefix La secuencia configurada ya no está disponible para ${target.printerName}.", running = true)
                    return
                }
                action = "run_sequence"
                sequenceId = sequence.id
                sequenceLabel = sequence.name
                displayAction = "Secuencia ${sequence.name}"
            }
            ConfigStore.ACTION_PAUSE_RESUME,
            ConfigStore.ACTION_PLAY,
            ConfigStore.ACTION_CANCEL,
            ConfigStore.ACTION_CAPTURE_SCREENSHOT -> Unit
            else -> {
                emitStatus("$prefix La acción configurada no es compatible.", running = true)
                return
            }
        }

        if (configStore.volumeVibrateEnabled) vibratePattern(vibrationFor(gestureNumber))
        emitStatus("$prefix $displayAction → ${target.printerName}", running = true)
        voiceAnnouncer?.speakIfEnabled("$displayAction en ${target.printerName}")
        SupabaseBroadcaster.sendCommand(
            configStore = configStore,
            action = action,
            source = "android-volume-${gestureNumber}x",
            targetPrinterId = target.printerId,
            targetBranchId = target.branchId.ifBlank { configStore.branchId },
            targetDeviceId = target.deviceId,
            triggerKey = "volume_${gestureNumber}x",
            macroId = macroId,
            macroLabel = macroLabel,
            sequenceId = sequenceId,
            sequenceLabel = sequenceLabel
        ) { ok, _, detail ->
            val msg = if (ok) "$prefix $displayAction enviado a ${target.printerName}" else "$prefix $detail"
            emitStatus(msg, running = isRunning)
        }
    }

    private fun vibrationFor(taps: Int): VibrationMode = when (taps) {
        2 -> VibrationMode.DOUBLE
        3 -> VibrationMode.TRIPLE
        else -> VibrationMode.SINGLE
    }

    private enum class VibrationMode {
        SINGLE,
        DOUBLE,
        TRIPLE
    }

    private fun vibratePattern(mode: VibrationMode) {
        try {
            val effect = when (mode) {
                VibrationMode.SINGLE ->
                    VibrationEffect.createOneShot(65L, VibrationEffect.DEFAULT_AMPLITUDE)
                VibrationMode.DOUBLE ->
                    VibrationEffect.createWaveform(longArrayOf(0L, 60L, 70L, 60L), -1)
                VibrationMode.TRIPLE ->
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
        private const val CROSS_LAYER_DEDUPE_MS = 120L
        private const val RESTORE_SUPPRESS_MS = 220L
        private const val ACTION_VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION"
        private const val EXTRA_VOLUME_STREAM_TYPE = "android.media.EXTRA_VOLUME_STREAM_TYPE"
        private const val EXTRA_VOLUME_STREAM_VALUE = "android.media.EXTRA_VOLUME_STREAM_VALUE"
        private const val EXTRA_PREV_VOLUME_STREAM_VALUE = "android.media.EXTRA_PREV_VOLUME_STREAM_VALUE"
        private const val ACTION_STOP = "com.visualcorp.letopremote.ACTION_STOP_SERVICE"
        const val ACTION_REFRESH_NOTIFICATION = "com.visualcorp.letopremote.ACTION_REFRESH_NOTIFICATION"

        const val ACTION_STATUS_UPDATE = "com.visualcorp.letopremote.STATUS_UPDATE"
        const val EXTRA_MESSAGE = "extra_message"
        const val EXTRA_RUNNING = "extra_running"

        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        var testModeEnabled: Boolean = false

        @Volatile
        var onTestEvent: ((direction: Int, tapCount: Int, source: String, resolved: Boolean) -> Unit)? = null

        @Volatile
        private var activeInstance: VolumeTriggerService? = null

        fun dispatchExternalPress(direction: Int, source: String): Boolean {
            val instance = activeInstance ?: return false
            instance.handleVolumePress(direction, source)
            return true
        }
    }
}

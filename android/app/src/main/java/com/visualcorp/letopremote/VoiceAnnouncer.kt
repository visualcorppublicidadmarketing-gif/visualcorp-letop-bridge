package com.visualcorp.letopremote

import android.content.Context
import android.speech.tts.TextToSpeech
import java.util.Locale

class VoiceAnnouncer(
    context: Context,
    private val configStore: ConfigStore
) : TextToSpeech.OnInitListener {

    private val appContext = context.applicationContext
    private var tts: TextToSpeech? = null

    @Volatile
    private var isReady: Boolean = false

    @Volatile
    private var isReleased: Boolean = false

    @Volatile
    private var pendingUtterance: String? = null

    init {
        try {
            tts = TextToSpeech(appContext, this)
        } catch (_: Exception) {
            tts = null
        }
    }

    override fun onInit(status: Int) {
        if (isReleased) {
            releaseEngine()
            return
        }
        if (status != TextToSpeech.SUCCESS) {
            isReady = false
            return
        }

        val engine = tts ?: return
        try {
            val esEc = Locale("es", "EC")
            val esEs = Locale("es", "ES")
            val result = engine.setLanguage(esEc)
            if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                val fallback = engine.setLanguage(esEs)
                if (fallback == TextToSpeech.LANG_MISSING_DATA || fallback == TextToSpeech.LANG_NOT_SUPPORTED) {
                    engine.setLanguage(Locale("es"))
                }
            }
            engine.setSpeechRate(1.08f)
            isReady = true

            val queued = pendingUtterance
            pendingUtterance = null
            if (!queued.isNullOrBlank() && configStore.ttsEnabled) {
                speakInternal(queued)
            }
        } catch (_: Exception) {
            isReady = false
        }
    }

    fun speakIfEnabled(text: String) {
        if (isReleased || text.isBlank() || !configStore.ttsEnabled) return
        if (!isReady) {
            pendingUtterance = text
            return
        }
        speakInternal(text)
    }

    fun speakPreview(text: String) {
        if (isReleased || text.isBlank()) return
        if (!isReady) {
            pendingUtterance = text
            return
        }
        speakInternal(text)
    }

    private fun speakInternal(text: String) {
        try {
            tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "vc_${System.currentTimeMillis()}")
        } catch (_: Exception) {
        }
    }

    fun shutdown() {
        isReleased = true
        isReady = false
        pendingUtterance = null
        releaseEngine()
    }

    private fun releaseEngine() {
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Exception) {
        }
        tts = null
    }
}

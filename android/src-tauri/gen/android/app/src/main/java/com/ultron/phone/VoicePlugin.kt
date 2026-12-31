package com.ultron.phone

import android.Manifest
import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognitionService
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import android.util.Base64
import android.webkit.WebView
import androidx.core.content.ContextCompat
import app.tauri.PermissionState
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.google.zxing.BinaryBitmap
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.ReaderException
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

@InvokeArg
class ListenArgs {
    var lang: String = "en-US"
}

@InvokeArg
class SpeakArgs {
    var text: String = ""
    var lang: String = "en-US"
    var male: Boolean = true
    var rate: Float = 1f
}

@InvokeArg
class QrArgs {
    var gray: String = "" // base64, one brightness byte per pixel
    var width: Int = 0
}

/**
 * The phone's own ears and voice for the Ultron HUD (Android's WebView has no
 * Web Speech API).
 * v1.5.1 Reliability Upgrade:
 * - Prefers Google's RecognitionService on Samsung/OEM phones where the default service drops or lacks Tamil (ta-IN)
 * - Enables partial results & live voiceLevel events; delivers captured partial words if onError fires after speech
 * - Auto-falls back from unsupported language (e.g. ta-IN -> en-IN -> device default) instead of killing the mic
 * - Rebuilds recognizer cleanly with cooldown on BUSY / CLIENT / AUDIO errors to prevent silent tight-loop lockups
 */
@TauriPlugin(
    permissions = [Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = "microphone")]
)
class VoicePlugin(private val activity: Activity) : Plugin(activity) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var pending: Invoke? = null // the listen call still waiting for a sentence
    private var disconnects = 0 // error 11s / busy rebuilds in a row
    private var langFallbackStep = 0 // 0=requested, 1=en-IN, 2=device default
    private var lastPartial: String = ""
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private val chosen = ConcurrentHashMap<String, Voice>()
    private val broken = ConcurrentHashMap.newKeySet<String>()
    private val sentences = ConcurrentHashMap<String, Pair<SpeakArgs, Voice?>>()
    @Volatile private var using: Voice? = null
    @Volatile private var onlineAgain = 0L
    private val speaking = ConcurrentHashMap<String, Invoke>()

    override fun load(webView: WebView) {
        tts = TextToSpeech(activity) { status ->
            ttsReady = status == TextToSpeech.SUCCESS
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String) {}
                override fun onDone(id: String) = finish(id)
                @Deprecated("Deprecated in Java")
                override fun onError(id: String) = failed(id)
                override fun onStop(id: String, interrupted: Boolean) = finish(id)
            })
        }
    }

    private fun hasMicPermission(): Boolean =
        getPermissionState("microphone") == PermissionState.GRANTED ||
            ContextCompat.checkSelfPermission(activity, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    @Command
    fun listen(invoke: Invoke) {
        if (!hasMicPermission()) {
            requestPermissionForAlias("microphone", invoke, "micAnswered")
            return
        }
        startListening(invoke)
    }

    @PermissionCallback
    private fun micAnswered(invoke: Invoke) {
        if (hasMicPermission()) startListening(invoke)
        else invoke.reject("Microphone permission denied — allow Microphone in Android App Settings.")
    }

    private fun startListening(invoke: Invoke) {
        val args = invoke.parseArgs(ListenArgs::class.java)
        activity.runOnUiThread {
            if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
                invoke.reject("No speech recognition service found on this phone. Install or enable Google Speech Services.")
                return@runOnUiThread
            }
            if (pending != null) {
                runCatching { recognizer?.cancel() }
                answer(pending, "") // a newer listen replaces it
            }
            pending = invoke
            lastPartial = ""
            langFallbackStep = 0
            begin(invoke, args.lang.ifBlank { "en-IN" })
        }
    }

    /** Resolve a waiting listen once with what was heard ("" means listen again). */
    private fun answer(invoke: Invoke?, text: String) {
        if (invoke == null || pending !== invoke) return
        pending = null
        lastPartial = ""
        disconnects = 0
        emitPartial("")
        val out = JSObject()
        out.put("text", text.trim())
        invoke.resolve(out)
    }

    private fun fail(invoke: Invoke, error: Int) {
        if (pending !== invoke) return
        pending = null
        lastPartial = ""
        emitPartial("")
        val msg = when (error) {
            SpeechRecognizer.ERROR_SERVER_DISCONNECTED -> "Speech service disconnected. Tap the core to retry."
            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is blocked. Enable Microphone in Android Settings."
            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Network needed for speech recognition. Check internet and tap the core."
            SpeechRecognizer.ERROR_AUDIO -> "Microphone is busy in another app. Close other mic apps and tap the core."
            else -> "Speech recognizer error $error — tap the core to retry."
        }
        invoke.reject(msg)
    }

    private fun emitPartial(text: String) {
        runCatching {
            trigger("voicePartial", JSObject().apply { put("text", text) })
        }
    }

    /**
     * On Samsung & some OEM devices, the default RecognitionService often fails or lacks Tamil.
     * Prefer Google's Speech RecognitionService component when installed, falling back to default.
     */
    private fun createBestRecognizer(): SpeechRecognizer {
        val services = runCatching {
            activity.packageManager.queryIntentServices(Intent(RecognitionService.SERVICE_INTERFACE), 0)
        }.getOrDefault(emptyList())

        val preferredPackages = listOf(
            "com.google.android.tts",
            "com.google.android.googlequicksearchbox",
            "com.google.android.as",
        )
        for (pkg in preferredPackages) {
            val match = services.firstOrNull { it.serviceInfo?.packageName == pkg }
            if (match?.serviceInfo != null) {
                val comp = ComponentName(match.serviceInfo.packageName, match.serviceInfo.name)
                val created = runCatching { SpeechRecognizer.createSpeechRecognizer(activity, comp) }.getOrNull()
                if (created != null) return created
            }
        }
        return SpeechRecognizer.createSpeechRecognizer(activity)
    }

    private fun destroyRecognizer() {
        runCatching { recognizer?.cancel() }
        runCatching { recognizer?.destroy() }
        recognizer = null
    }

    private fun effectiveLang(requested: String): String = when (langFallbackStep) {
        0 -> requested
        1 -> if (requested.equals("en-IN", ignoreCase = true)) "en-US" else "en-IN"
        else -> Locale.getDefault().toLanguageTag().ifBlank { "en-US" }
    }

    private fun begin(invoke: Invoke, requestedLang: String) {
        if (pending !== invoke) return // stopped or replaced while waiting to retry
        lastPartial = ""
        val r = recognizer ?: createBestRecognizer().also { recognizer = it }
        val activeLang = effectiveLang(requestedLang)

        r.setRecognitionListener(object : RecognitionListener {
            override fun onResults(results: Bundle) {
                if (pending !== invoke || recognizer !== r) return
                val list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                val text = VoiceRules.pickBestTranscript(list, lastPartial)
                answer(invoke, text)
            }

            override fun onPartialResults(partialResults: Bundle?) {
                if (pending !== invoke || recognizer !== r) return
                val list = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                val partial = VoiceRules.pickBestTranscript(list, "")
                if (partial.isNotEmpty()) {
                    lastPartial = partial
                    emitPartial(partial)
                }
            }

            override fun onError(error: Int) {
                if (pending !== invoke || recognizer !== r) return
                // If user already spoke words before timeout/no-match/network/client error, NEVER throw them away!
                if (lastPartial.isNotBlank() && (
                        error == SpeechRecognizer.ERROR_NO_MATCH ||
                        error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ||
                        error == SpeechRecognizer.ERROR_CLIENT ||
                        error == SpeechRecognizer.ERROR_NETWORK ||
                        error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT
                    )
                ) {
                    answer(invoke, lastPartial)
                    return
                }

                when (error) {
                    // Normal silence / timeout: short cooldown so Android AudioRecord resets cleanly
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> {
                        mainHandler.postDelayed({ answer(invoke, "") }, 240L)
                    }
                    // Brief network blip during continuous wake listening: recover gracefully instead of dying
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> {
                        destroyRecognizer()
                        if (++disconnects <= 3) {
                            mainHandler.postDelayed({ begin(invoke, requestedLang) }, 650L * disconnects)
                        } else {
                            disconnects = 0
                            mainHandler.postDelayed({ answer(invoke, "") }, 1100L)
                        }
                    }
                    // Busy / client / audio lock: destroy & rebuild recognizer with cooldown so we NEVER tight-loop
                    SpeechRecognizer.ERROR_RECOGNIZER_BUSY, SpeechRecognizer.ERROR_CLIENT, SpeechRecognizer.ERROR_AUDIO -> {
                        destroyRecognizer()
                        if (++disconnects <= 4) {
                            mainHandler.postDelayed({ begin(invoke, requestedLang) }, 380L * disconnects)
                        } else {
                            disconnects = 0
                            mainHandler.postDelayed({ answer(invoke, "") }, 600L)
                        }
                    }
                    // Language pack missing (common for ta-IN on some phones): auto-fallback to en-IN / default
                    SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> {
                        destroyRecognizer()
                        if (langFallbackStep < 2) {
                            langFallbackStep++
                            mainHandler.postDelayed({ begin(invoke, requestedLang) }, 250L)
                        } else {
                            fail(invoke, error)
                        }
                    }
                    // Service dropped: rebuild with progressive backoff, then return "" instead of killing hands-free
                    SpeechRecognizer.ERROR_SERVER_DISCONNECTED -> {
                        destroyRecognizer()
                        if (++disconnects <= 3) {
                            mainHandler.postDelayed({ begin(invoke, requestedLang) }, 750L * disconnects)
                        } else {
                            disconnects = 0
                            mainHandler.postDelayed({ answer(invoke, "") }, 1200L)
                        }
                    }
                    else -> fail(invoke, error)
                }
            }

            override fun onReadyForSpeech(params: Bundle?) {
                if (pending !== invoke || recognizer !== r) return
                disconnects = 0
            }

            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, activeLang)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, activeLang)
            putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, activity.packageName)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 2500L)
            putStringArrayListExtra(
                "android.speech.extra.BIASING_STRINGS",
                arrayListOf(
                    "Ultron", "Hey Ultron", "OK Ultron", "அல்ட்ரான்",
                    "Auto Pilot", "YouTube", "WhatsApp", "Google Maps",
                    "open", "call", "petrol", "mileage", "video",
                ),
            )
        }
        runCatching { r.startListening(intent) }.onFailure {
            destroyRecognizer()
            if (++disconnects <= 2) {
                mainHandler.postDelayed({ begin(invoke, requestedLang) }, 450L)
            } else {
                fail(invoke, SpeechRecognizer.ERROR_CLIENT)
            }
        }
    }

    /** The voice you chose in Settings. Where the phone has none, its usual one, lowered or raised. */
    private fun choose(t: TextToSpeech, want: Locale, male: Boolean) {
        val locale = if (t.setLanguage(want) >= TextToSpeech.LANG_AVAILABLE) want else Locale.US.also { t.language = it }
        val key = "$locale $male"
        val voice = chosen[key] ?: find(t, locale, male)?.also { if (!it.isNetworkConnectionRequired) chosen[key] = it }
        using = voice?.takeIf { t.setVoice(it) == TextToSpeech.SUCCESS }
        val sex = if (using != null) male else runCatching { t.voice?.name }.getOrNull()?.let { VoiceRules.isMale(it) }
        t.setPitch(if (sex == male) 1f else if (male) 0.75f else 1.2f)
    }

    private fun find(t: TextToSpeech, locale: Locale, male: Boolean): Voice? {
        val all = runCatching { t.voices.orEmpty().filterNotNull() }.getOrDefault(emptyList())
            .filter { it.name !in broken && (!it.isNetworkConnectionRequired || System.currentTimeMillis() > onlineAgain) }
        val best = VoiceRules.pick(all.map {
            VoiceInfo(it.name, iso(it.locale), land(it.locale), it.quality, it.isNetworkConnectionRequired,
                TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty())
        }, iso(locale), land(locale), male)
        return all.firstOrNull { it.name == best?.name }
    }

    /** One sentence. A voice that turns out not to work is left out from then on, and the sentence said again. */
    private fun say(id: String, args: SpeakArgs) {
        val t = tts ?: return
        synchronized(speaking) {
            choose(t, Locale.forLanguageTag(args.lang), args.male)
            t.setSpeechRate(args.rate.coerceIn(0.5f, 2f))
            sentences[id] = args to using
            if (t.speak(args.text, TextToSpeech.QUEUE_ADD, null, id) != TextToSpeech.SUCCESS) failed(id)
        }
    }

    private fun failed(id: String) {
        val (args, voice) = sentences.remove(id) ?: return finish(id)
        if (voice == null || !speaking.containsKey(id)) return finish(id)
        if (voice.isNetworkConnectionRequired) onlineAgain = System.currentTimeMillis() + 60_000
        else {
            broken.add(voice.name)
            chosen.values.removeAll { it.name == voice.name }
        }
        say(id, args)
    }

    private fun finish(id: String) {
        sentences.remove(id)
        speaking.remove(id)?.resolve()
    }

    private fun iso(l: Locale) = runCatching { l.isO3Language }.getOrDefault(l.language)
    private fun land(l: Locale) = runCatching { l.isO3Country }.getOrDefault(l.country)

    @Command
    fun speak(invoke: Invoke) {
        val args = invoke.parseArgs(SpeakArgs::class.java)
        val t = tts
        if (t == null || !ttsReady) {
            invoke.reject("Text-to-speech is not ready")
            return
        }
        val id = UUID.randomUUID().toString()
        speaking[id] = invoke
        say(id, args)
    }

    @Command
    fun stop(invoke: Invoke) {
        activity.runOnUiThread {
            runCatching { recognizer?.cancel() }
            answer(pending, "")
        }
        tts?.stop()
        speaking.values.forEach { it.resolve() }
        speaking.clear()
        invoke.resolve()
    }

    @Command
    fun qr(invoke: Invoke) {
        val args = invoke.parseArgs(QrArgs::class.java)
        val gray = Base64.decode(args.gray, Base64.DEFAULT)
        val w = args.width
        if (w <= 0 || gray.size < w || gray.size > 4_000_000) return invoke.reject("Bad picture")
        val h = gray.size / w
        val out = JSObject()
        val picture = PlanarYUVLuminanceSource(gray, w, h, 0, 0, w, h, false)
        out.put("text", try {
            QRCodeReader().decode(BinaryBitmap(HybridBinarizer(picture))).text
        } catch (_: ReaderException) {
            ""
        })
        invoke.resolve(out)
    }

    @Deprecated("Deprecated in Tauri")
    override fun onDestroy() {
        destroyRecognizer()
        tts?.shutdown()
        super.onDestroy()
    }
}

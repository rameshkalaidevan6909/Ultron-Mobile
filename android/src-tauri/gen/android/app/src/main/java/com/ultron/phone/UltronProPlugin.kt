package com.ultron.phone

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.provider.Settings
import android.util.Base64
import android.view.KeyEvent
import android.webkit.WebView
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.ByteArrayOutputStream
import kotlin.math.roundToInt

@InvokeArg
class OverlayArgs {
    var enabled: Boolean = true
    var color: String = "#ff2a1f"
}

@InvokeArg
class AuthArgs {
    var title: String = "Unlock Ultron Mobile"
    var subtitle: String = "Verify with fingerprint, face, or device PIN"
}

@InvokeArg
class MediaControlArgs {
    var op: String = "playpause"
    var value: Int = -1
}

/**
 * Native Android Pro features plugin:
 * - Floating Mini-Orb overlay (SYSTEM_ALERT_WINDOW)
 * - Biometric Fingerprint / Face / Device PIN App Lock
 * - Default Digital Assistant settings shortcut
 * - Share-to-Ultron / Tile / Widget / Assist pending event delivery
 * - Native System Media Player Bridge (Spotify, YouTube Music, local media keys, volume & album art)
 */
@TauriPlugin
class UltronProPlugin(private val activity: Activity) : Plugin(activity) {

    private val audio get() = activity.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    override fun load(webView: WebView) {
        UltronBridge.setListener {
            activity.runOnUiThread {
                trigger("ultronEvent", JSObject().apply { put("ready", true) })
            }
        }
    }

    @Command
    fun overlaystate(invoke: Invoke) {
        val out = JSObject()
        out.put("granted", Settings.canDrawOverlays(activity))
        out.put("running", UltronBridge.floatingOrbRunning)
        invoke.resolve(out)
    }

    @Command
    fun overlay(invoke: Invoke) {
        val args = invoke.parseArgs(OverlayArgs::class.java)
        val granted = Settings.canDrawOverlays(activity)
        if (!args.enabled) {
            activity.stopService(Intent(activity, FloatingOrbService::class.java))
            val out = JSObject()
            out.put("granted", granted)
            out.put("running", false)
            invoke.resolve(out)
            return
        }
        if (!granted) {
            runCatching {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${activity.packageName}"),
                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                activity.startActivity(intent)
            }
            val out = JSObject()
            out.put("granted", false)
            out.put("running", false)
            invoke.resolve(out)
            return
        }
        val svc = Intent(activity, FloatingOrbService::class.java).apply {
            putExtra(FloatingOrbService.EXTRA_COLOR, args.color)
        }
        activity.startService(svc)
        val out = JSObject()
        out.put("granted", true)
        out.put("running", true)
        invoke.resolve(out)
    }

    @Command
    fun biometricavailable(invoke: Invoke) {
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        val status = BiometricManager.from(activity).canAuthenticate(authenticators)
        val out = JSObject()
        out.put("available", status == BiometricManager.BIOMETRIC_SUCCESS)
        invoke.resolve(out)
    }

    @Command
    fun auth(invoke: Invoke) {
        val args = invoke.parseArgs(AuthArgs::class.java)
        val fa = activity as? FragmentActivity
        if (fa == null) {
            invoke.resolve(JSObject().apply { put("ok", false); put("error", "Unsupported activity") })
            return
        }
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        val status = BiometricManager.from(activity).canAuthenticate(authenticators)
        if (status != BiometricManager.BIOMETRIC_SUCCESS) {
            invoke.resolve(JSObject().apply { put("ok", false); put("error", "No screen lock or biometric enrolled") })
            return
        }
        activity.runOnUiThread {
            val executor = ContextCompat.getMainExecutor(activity)
            val prompt = BiometricPrompt(
                fa,
                executor,
                object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                        invoke.resolve(JSObject().apply { put("ok", true) })
                    }

                    override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                        invoke.resolve(JSObject().apply {
                            put("ok", false)
                            put("error", errString.toString())
                        })
                    }
                },
            )
            val info = BiometricPrompt.PromptInfo.Builder()
                .setTitle(args.title.ifBlank { "Unlock Ultron Mobile" })
                .setSubtitle(args.subtitle.ifBlank { "Verify with fingerprint, face, or PIN" })
                .setAllowedAuthenticators(authenticators)
                .build()
            prompt.authenticate(info)
        }
    }

    @Command
    fun consumepending(invoke: Invoke) {
        val p = UltronBridge.consume()
        val out = JSObject()
        out.put("autoListen", p.autoListen)
        if (p.shareText != null) out.put("shareText", p.shareText)
        if (p.shareImage != null) out.put("shareImage", p.shareImage)
        if (p.quickAction != null) out.put("quickAction", p.quickAction)
        invoke.resolve(out)
    }

    @Command
    fun openassistantsettings(invoke: Invoke) {
        val opened = runCatching {
            activity.startActivity(Intent(Settings.ACTION_VOICE_INPUT_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        }.getOrElse {
            runCatching {
                activity.startActivity(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                true
            }.getOrDefault(false)
        }
        invoke.resolve(JSObject().apply { put("opened", opened) })
    }

    @Command
    fun opennotifsettings(invoke: Invoke) {
        val opened = runCatching {
            activity.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        }.getOrDefault(false)
        invoke.resolve(JSObject().apply { put("opened", opened) })
    }

    @Command
    fun mediastate(invoke: Invoke) {
        val out = JSObject()
        val maxVol = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val curVol = audio.getStreamVolume(AudioManager.STREAM_MUSIC)
        val volPct = ((curVol.toFloat() / maxVol.toFloat()) * 100f).roundToInt().coerceIn(0, 100)
        val hasAccess = hasNotificationAccess()
        out.put("volume", volPct)
        out.put("hasSessionAccess", hasAccess)
        out.put("playing", audio.isMusicActive)

        val controller = if (hasAccess) activeMediaController() else null
        if (controller != null) {
            val meta = controller.metadata
            val pb = controller.playbackState
            val title = meta?.getString(MediaMetadata.METADATA_KEY_TITLE)
                ?: meta?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
                ?: ""
            val artist = meta?.getString(MediaMetadata.METADATA_KEY_ARTIST)
                ?: meta?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
                ?: ""
            val album = meta?.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: ""
            val durationMs = meta?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0L
            val positionMs = pb?.position ?: 0L
            val isPlaying = pb?.state == PlaybackState.STATE_PLAYING
            val appName = resolveAppLabel(controller.packageName)

            out.put("hasSession", true)
            out.put("playing", isPlaying)
            out.put("title", title)
            out.put("artist", artist)
            out.put("album", album)
            out.put("sourceApp", appName)
            out.put("durationMs", durationMs)
            out.put("positionMs", positionMs)

            val artBmp = meta?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
                ?: meta?.getBitmap(MediaMetadata.METADATA_KEY_ART)
            if (artBmp != null) {
                encodeThumbnail(artBmp)?.let { out.put("art", it) }
            }
        } else {
            out.put("hasSession", false)
        }
        invoke.resolve(out)
    }

    @Command
    fun mediacontrol(invoke: Invoke) {
        val args = invoke.parseArgs(MediaControlArgs::class.java)
        val ok = runCatching {
            if (args.op == "volume" && args.value in 0..100) {
                val maxVol = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
                val target = ((args.value / 100f) * maxVol).roundToInt().coerceIn(0, maxVol)
                audio.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0)
                return@runCatching true
            }

            val controller = if (hasNotificationAccess()) activeMediaController() else null
            if (controller != null) {
                val tc = controller.transportControls
                val playing = controller.playbackState?.state == PlaybackState.STATE_PLAYING
                when (args.op) {
                    "play" -> tc.play()
                    "pause" -> tc.pause()
                    "playpause" -> if (playing) tc.pause() else tc.play()
                    "next" -> tc.skipToNext()
                    "previous" -> tc.skipToPrevious()
                    else -> return@runCatching false
                }
                true
            } else {
                val code = when (args.op) {
                    "play" -> KeyEvent.KEYCODE_MEDIA_PLAY
                    "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
                    "playpause" -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
                    "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
                    "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
                    else -> return@runCatching false
                }
                audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, code))
                audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, code))
                true
            }
        }.getOrDefault(false)
        invoke.resolve(JSObject().apply { put("ok", ok) })
    }

    private fun hasNotificationAccess(): Boolean {
        val flat = Settings.Secure.getString(activity.contentResolver, "enabled_notification_listeners") ?: return false
        return flat.contains(activity.packageName)
    }

    private fun activeMediaController(): MediaController? = runCatching {
        val msm = activity.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
        val list = msm.getActiveSessions(ComponentName(activity, UltronMediaListenerService::class.java))
        list.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: list.firstOrNull()
    }.getOrNull()

    private fun resolveAppLabel(pkg: String): String = runCatching {
        val pm = activity.packageManager
        val info = pm.getApplicationInfo(pkg, 0)
        pm.getApplicationLabel(info).toString()
    }.getOrDefault(pkg.substringAfterLast('.'))

    private fun encodeThumbnail(bmp: Bitmap): String? = runCatching {
        val maxDim = 160
        val scale = minOf(maxDim.toFloat() / bmp.width.coerceAtLeast(1), maxDim.toFloat() / bmp.height.coerceAtLeast(1), 1f)
        val scaled = if (scale < 1f) {
            Bitmap.createScaledBitmap(bmp, (bmp.width * scale).roundToInt().coerceAtLeast(1), (bmp.height * scale).roundToInt().coerceAtLeast(1), true)
        } else bmp
        val baos = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, 76, baos)
        Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
    }.getOrNull()

    @Deprecated("Deprecated in Tauri")
    override fun onDestroy() {
        UltronBridge.setListener(null)
        super.onDestroy()
    }
}

package com.ultron.phone

import android.Manifest
import android.app.Activity
import android.app.PictureInPictureParams
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.util.Rational
import android.view.KeyEvent
import android.view.WindowManager
import android.webkit.WebView
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.fragment.app.FragmentActivity
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors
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

@InvokeArg
class VideoSearchArgs {
    var query: String = ""
    var limit: Int = 12
}

@InvokeArg
class BrightnessArgs {
    var level: Float = -1f
}

@InvokeArg
class KeepScreenArgs {
    var enabled: Boolean = false
}

@InvokeArg
class OrientationArgs {
    var mode: String = "auto"
    var fullscreen: Boolean = false
}

@InvokeArg
class ExternalUrlArgs {
    var url: String = ""
}

@InvokeArg
class BikeHudArgs {
    var accent: String = "#ff2a1f"
    var bikeName: String = "My Bike"
    var lockScreen: Boolean = true
}

@InvokeArg
class BikeLockHudArgs {
    var enabled: Boolean = true
    var accent: String = "#ff2a1f"
    var bikeName: String = "My Bike"
}

@InvokeArg
class OpenAccessArgs {
    var target: String = "appinfo"
}

/**
 * Native Android Pro features plugin:
 * - Floating Mini-Orb overlay (SYSTEM_ALERT_WINDOW)
 * - Biometric Fingerprint / Face / Device PIN App Lock
 * - Default Digital Assistant settings shortcut
 * - Share-to-Ultron / Tile / Widget / Assist / ACTION_VIEW media intent delivery
 * - Native System Media Player Bridge (Spotify, YouTube Music, local media keys, volume & album art)
 * - VLC Media Player Bridge (MediaStore Video/Audio scanner, HTTP 206 streaming, online video search,
 *   screen brightness gesture, immersive landscape rotation, keep screen awake, and native PiP)
 * - All-Access Permissions Hub (1-tap batch runtime permission prompt + direct Android special access deep links)
 */
@TauriPlugin
class UltronProPlugin(private val activity: Activity) : Plugin(activity) {

    companion object {
        const val REQ_MEDIA_PERM = 4401
        const val REQ_ALL_PERM = 4402
    }

    private val audio get() = activity.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val io = Executors.newCachedThreadPool()

    override fun load(webView: WebView) {
        activity.runOnUiThread {
            runCatching {
                webView.settings.mediaPlaybackRequiresUserGesture = false
            }
        }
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
        ContextCompat.startForegroundService(activity, svc)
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
        if (p.openMediaUrl != null) out.put("openMediaUrl", p.openMediaUrl)
        if (p.openMediaTitle != null) out.put("openMediaTitle", p.openMediaTitle)
        if (p.openMediaKind != null) out.put("openMediaKind", p.openMediaKind)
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

    @Command
    fun requestmediapermission(invoke: Invoke) {
        val granted = hasMediaPermissions()
        if (!granted) {
            val perms = requiredMediaPermissions()
            activity.runOnUiThread {
                runCatching {
                    ActivityCompat.requestPermissions(activity, perms, REQ_MEDIA_PERM)
                }
            }
        }
        invoke.resolve(JSObject().apply { put("granted", granted) })
    }

    @Command
    fun scanlocalmedia(invoke: Invoke) {
        io.execute {
            val granted = hasMediaPermissions()
            if (!granted) {
                invoke.resolve(JSObject().apply {
                    put("granted", false)
                    put("videos", JSArray())
                    put("audios", JSArray())
                })
                return@execute
            }
            val port = runCatching { LocalMediaServer.ensureStarted(activity) }.getOrDefault(0)
            val videos = JSArray()
            val audios = JSArray()
            if (port > 0) {
                runCatching { queryVideos(videos) }
                runCatching { queryAudios(audios) }
            }
            invoke.resolve(JSObject().apply {
                put("granted", true)
                put("serverPort", port)
                put("videos", videos)
                put("audios", audios)
            })
        }
    }

    @Command
    fun searchvideos(invoke: Invoke) {
        val args = invoke.parseArgs(VideoSearchArgs::class.java)
        val q = args.query.trim()
        val limit = args.limit.coerceIn(1, 20)
        if (q.isEmpty()) {
            invoke.resolve(JSObject().apply { put("ok", false); put("items", JSArray()) })
            return
        }
        io.execute {
            val items = runCatching { YouTubeSearchParser.fetchYouTubeSearch(q, limit) }.getOrDefault(emptyList())
            val arr = JSArray()
            for (item in items) arr.put(item.toJson())
            invoke.resolve(JSObject().apply {
                put("ok", items.isNotEmpty())
                put("items", arr)
            })
        }
    }

    @Command
    fun setbrightness(invoke: Invoke) {
        val args = invoke.parseArgs(BrightnessArgs::class.java)
        val level = if (args.level < 0f) WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE else args.level.coerceIn(0.02f, 1.0f)
        activity.runOnUiThread {
            runCatching {
                val lp = activity.window.attributes
                lp.screenBrightness = level
                activity.window.attributes = lp
            }
        }
        invoke.resolve(JSObject().apply { put("ok", true); put("level", level) })
    }

    @Command
    fun keepscreenon(invoke: Invoke) {
        val args = invoke.parseArgs(KeepScreenArgs::class.java)
        activity.runOnUiThread {
            runCatching {
                if (args.enabled) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
        invoke.resolve(JSObject().apply { put("ok", true) })
    }

    @Command
    fun setorientation(invoke: Invoke) {
        val args = invoke.parseArgs(OrientationArgs::class.java)
        activity.runOnUiThread {
            runCatching {
                activity.requestedOrientation = when (args.mode.lowercase()) {
                    "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                    "portrait" -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
                    else -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                }
                val ctrl = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
                if (args.fullscreen) {
                    ctrl.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    ctrl.hide(WindowInsetsCompat.Type.systemBars())
                } else {
                    ctrl.show(WindowInsetsCompat.Type.systemBars())
                }
            }
        }
        invoke.resolve(JSObject().apply { put("ok", true) })
    }

    @Command
    fun enterpip(invoke: Invoke) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            invoke.resolve(JSObject().apply { put("ok", false) })
            return
        }
        activity.runOnUiThread {
            val ok = runCatching {
                val params = PictureInPictureParams.Builder()
                    .setAspectRatio(Rational(16, 9))
                    .build()
                activity.enterPictureInPictureMode(params)
            }.getOrDefault(false)
            invoke.resolve(JSObject().apply { put("ok", ok) })
        }
    }

    @Command
    fun openexternalurl(invoke: Invoke) {
        val args = invoke.parseArgs(ExternalUrlArgs::class.java)
        val u = args.url.trim()
        val ok = if (u.startsWith("http://") || u.startsWith("https://")) {
            runCatching {
                activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                true
            }.getOrDefault(false)
        } else false
        invoke.resolve(JSObject().apply { put("ok", ok) })
    }

    private val KNOWN_VPN_APPS = listOf(
        "com.cloudflare.onedotonedotonedotone" to "Cloudflare 1.1.1.1 WARP",
        "ch.protonvpn.android" to "Proton VPN",
        "com.wireguard.android" to "WireGuard",
        "org.torproject.android" to "Orbot",
        "com.windscribe.vpn" to "Windscribe",
        "net.mullvad.mullvadvpn" to "Mullvad VPN",
        "com.tailscale.ipn" to "Tailscale",
        "de.blinkt.openvpn" to "OpenVPN",
    )

    private fun isVpnTransportActive(): Boolean = runCatching {
        val cm = activity.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val active = cm.activeNetwork ?: return@runCatching false
        val caps = cm.getNetworkCapabilities(active) ?: return@runCatching false
        caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
    }.getOrDefault(false)

    private fun findInstalledVpn(): Pair<String, String>? {
        val pm = activity.packageManager
        for (pair in KNOWN_VPN_APPS) {
            if (pm.getLaunchIntentForPackage(pair.first) != null) return pair
        }
        return null
    }

    @Command
    fun vpnstatus(invoke: Invoke) {
        val active = isVpnTransportActive()
        val installed = findInstalledVpn()
        invoke.resolve(JSObject().apply {
            put("active", active)
            put("installedPkg", installed?.first ?: "")
            put("installedName", installed?.second ?: "")
        })
    }

    @Command
    fun openvpnsettings(invoke: Invoke) {
        val ok = runCatching {
            activity.startActivity(Intent(Settings.ACTION_VPN_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        }.getOrDefault(false)
        invoke.resolve(JSObject().apply { put("ok", ok) })
    }

    @Command
    fun launchvpnapp(invoke: Invoke) {
        val installed = findInstalledVpn()
        if (installed != null) {
            val ok = runCatching {
                val launch = activity.packageManager.getLaunchIntentForPackage(installed.first)
                    ?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                if (launch != null) {
                    activity.startActivity(launch)
                    true
                } else false
            }.getOrDefault(false)
            invoke.resolve(JSObject().apply {
                put("ok", ok)
                put("action", "launched")
                put("name", installed.second)
            })
            return
        }
        // Fallback: open Play Store for free unlimited Cloudflare 1.1.1.1 WARP VPN
        val ok = runCatching {
            activity.startActivity(
                Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=com.cloudflare.onedotonedotonedotone"),
                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            )
            true
        }.getOrDefault(false)
        invoke.resolve(JSObject().apply {
            put("ok", ok)
            put("action", "install_prompt")
            put("name", "Cloudflare 1.1.1.1 WARP")
        })
    }

    @Command
    fun launchbikehud(invoke: Invoke) {
        val args = invoke.parseArgs(BikeHudArgs::class.java)
        val accent = args.accent.ifBlank { "#ff2a1f" }
        val bikeName = args.bikeName.ifBlank { "My Bike" }
        if (args.lockScreen) {
            runCatching { BikeLockScreenService.start(activity, bikeName, accent) }
        }
        val ok = runCatching {
            val intent = Intent(activity, BikeHudActivity::class.java).apply {
                putExtra(BikeHudActivity.EXTRA_ACCENT, accent)
                putExtra(BikeHudActivity.EXTRA_BIKE_NAME, bikeName)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            activity.startActivity(intent)
            true
        }.getOrDefault(false)
        invoke.resolve(JSObject().apply {
            put("ok", ok)
            put("lockScreenRunning", BikeLockScreenService.running)
            put("canFullScreenIntent", BikeLockScreenService.canUseFullScreenIntent(activity))
        })
    }

    @Command
    fun bikehudstate(invoke: Invoke) {
        invoke.resolve(JSObject().apply {
            put("running", BikeLockScreenService.running)
            put("canFullScreenIntent", BikeLockScreenService.canUseFullScreenIntent(activity))
        })
    }

    @Command
    fun setbikelockhud(invoke: Invoke) {
        val args = invoke.parseArgs(BikeLockHudArgs::class.java)
        if (args.enabled) {
            runCatching {
                BikeLockScreenService.start(
                    activity,
                    args.bikeName.ifBlank { "My Bike" },
                    args.accent.ifBlank { "#ff2a1f" },
                )
            }
        } else {
            BikeLockScreenService.stop(activity)
        }
        invoke.resolve(JSObject().apply {
            put("running", BikeLockScreenService.running)
            put("canFullScreenIntent", BikeLockScreenService.canUseFullScreenIntent(activity))
        })
    }

    private fun allRuntimePermissions(): Array<String> {
        val list = mutableListOf(
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.CAMERA,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.READ_CONTACTS,
            Manifest.permission.CALL_PHONE,
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            list.add(Manifest.permission.READ_MEDIA_VIDEO)
            list.add(Manifest.permission.READ_MEDIA_AUDIO)
            list.add(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            list.add(Manifest.permission.READ_EXTERNAL_STORAGE)
        }
        return list.toTypedArray()
    }

    private fun isGranted(perm: String): Boolean =
        ContextCompat.checkSelfPermission(activity, perm) == PackageManager.PERMISSION_GRANTED

    private fun isAccessibilityEnabled(): Boolean {
        val enabled = Settings.Secure.getString(activity.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
        return enabled.contains(activity.packageName, ignoreCase = true)
    }

    private fun isBatteryUnrestricted(): Boolean = runCatching {
        val pm = activity.getSystemService(Context.POWER_SERVICE) as PowerManager
        pm.isIgnoringBatteryOptimizations(activity.packageName)
    }.getOrDefault(false)

    private fun canInstallPackages(): Boolean = runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) activity.packageManager.canRequestPackageInstalls()
        else true
    }.getOrDefault(false)

    @Command
    fun accessstatus(invoke: Invoke) {
        val notifPerm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) isGranted(Manifest.permission.POST_NOTIFICATIONS) else true
        val out = JSObject().apply {
            put("mic", isGranted(Manifest.permission.RECORD_AUDIO))
            put("camera", isGranted(Manifest.permission.CAMERA))
            put("location", isGranted(Manifest.permission.ACCESS_FINE_LOCATION) || isGranted(Manifest.permission.ACCESS_COARSE_LOCATION))
            put("media", hasMediaPermissions())
            put("contacts", isGranted(Manifest.permission.READ_CONTACTS))
            put("phone", isGranted(Manifest.permission.CALL_PHONE))
            put("notifications", notifPerm)
            put("overlay", Settings.canDrawOverlays(activity))
            put("accessibility", isAccessibilityEnabled())
            put("battery", isBatteryUnrestricted())
            put("notifListener", hasNotificationAccess())
            put("installApks", canInstallPackages())
            put("fullScreenIntent", BikeLockScreenService.canUseFullScreenIntent(activity))
        }
        invoke.resolve(out)
    }

    @Command
    fun requestallruntime(invoke: Invoke) {
        val missing = allRuntimePermissions().filter { !isGranted(it) }
        if (missing.isNotEmpty()) {
            activity.runOnUiThread {
                runCatching {
                    ActivityCompat.requestPermissions(activity, missing.toTypedArray(), REQ_ALL_PERM)
                }
            }
        }
        invoke.resolve(JSObject().apply {
            put("requested", missing.size)
            put("allGranted", missing.isEmpty())
        })
    }

    @Command
    fun openaccess(invoke: Invoke) {
        val args = invoke.parseArgs(OpenAccessArgs::class.java)
        val pkgUri = Uri.parse("package:${activity.packageName}")
        val ok = runCatching {
            val intent = when (args.target.lowercase()) {
                "accessibility" -> Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
                "overlay" -> Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkgUri)
                "battery" -> Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkgUri)
                "notiflistener" -> Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
                "install" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, pkgUri)
                } else {
                    Intent(Settings.ACTION_SECURITY_SETTINGS)
                }
                "fullscreen" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkgUri)
                } else {
                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName)
                }
                "assistant" -> Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)
                "vpn" -> Intent(Settings.ACTION_VPN_SETTINGS)
                else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri)
            }.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            activity.startActivity(intent)
            true
        }.getOrElse {
            runCatching {
                activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                true
            }.getOrDefault(false)
        }
        invoke.resolve(JSObject().apply { put("ok", ok) })
    }

    private fun requiredMediaPermissions(): Array<String> =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            arrayOf(Manifest.permission.READ_MEDIA_VIDEO, Manifest.permission.READ_MEDIA_AUDIO)
        } else {
            arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
        }

    private fun hasMediaPermissions(): Boolean {
        val perms = requiredMediaPermissions()
        return perms.any { ContextCompat.checkSelfPermission(activity, it) == PackageManager.PERMISSION_GRANTED }
    }

    private fun queryVideos(out: JSArray) {
        val cols = arrayOf(
            MediaStore.Video.Media._ID,
            MediaStore.Video.Media.DISPLAY_NAME,
            MediaStore.Video.Media.DURATION,
            MediaStore.Video.Media.SIZE,
            MediaStore.Video.Media.WIDTH,
            MediaStore.Video.Media.HEIGHT,
            MediaStore.Video.Media.MIME_TYPE,
            MediaStore.Video.Media.BUCKET_DISPLAY_NAME,
        )
        activity.contentResolver.query(
            MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
            cols,
            null,
            null,
            "${MediaStore.Video.Media.DATE_MODIFIED} DESC",
        )?.use { c ->
            var count = 0
            while (c.moveToNext() && count < 180) {
                val id = c.getLong(0)
                val name = c.getString(1) ?: "Video $id"
                val dur = c.getLong(2)
                val size = c.getLong(3)
                val w = c.getInt(4)
                val h = c.getInt(5)
                val mime = c.getString(6) ?: "video/mp4"
                val folder = c.getString(7) ?: "Videos"
                out.put(JSObject().apply {
                    put("id", "vid-$id")
                    put("mediaId", id)
                    put("title", name)
                    put("folder", folder)
                    put("durationMs", dur)
                    put("sizeBytes", size)
                    put("width", w)
                    put("height", h)
                    put("mime", mime)
                    put("mediaType", "video")
                    put("url", LocalMediaServer.mediaStreamUrl(id, true))
                    put("thumbUrl", LocalMediaServer.thumbUrl(id))
                })
                count++
            }
        }
    }

    private fun queryAudios(out: JSArray) {
        val cols = arrayOf(
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.DISPLAY_NAME,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.SIZE,
            MediaStore.Audio.Media.MIME_TYPE,
        )
        activity.contentResolver.query(
            MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
            cols,
            "${MediaStore.Audio.Media.IS_MUSIC} != 0 OR ${MediaStore.Audio.Media.DURATION} > 10000",
            null,
            "${MediaStore.Audio.Media.DATE_MODIFIED} DESC",
        )?.use { c ->
            var count = 0
            while (c.moveToNext() && count < 220) {
                val id = c.getLong(0)
                val name = c.getString(1) ?: "Audio $id"
                val title = c.getString(2)?.takeIf { it.isNotBlank() } ?: name
                val artist = c.getString(3)?.takeIf { it.isNotBlank() && it != "<unknown>" } ?: "On this phone"
                val dur = c.getLong(4)
                val size = c.getLong(5)
                val mime = c.getString(6) ?: "audio/mpeg"
                out.put(JSObject().apply {
                    put("id", "aud-$id")
                    put("mediaId", id)
                    put("title", title)
                    put("artist", artist)
                    put("folder", "Music")
                    put("durationMs", dur)
                    put("sizeBytes", size)
                    put("mime", mime)
                    put("mediaType", "audio")
                    put("url", LocalMediaServer.mediaStreamUrl(id, false))
                })
                count++
            }
        }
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

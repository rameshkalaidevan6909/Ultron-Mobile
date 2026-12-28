package com.ultron.phone

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.Settings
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

/**
 * Native Android Pro features plugin:
 * - Floating Mini-Orb overlay (SYSTEM_ALERT_WINDOW)
 * - Biometric Fingerprint / Face / Device PIN App Lock
 * - Default Digital Assistant settings shortcut
 * - Share-to-Ultron / Tile / Widget / Assist pending event delivery
 */
@TauriPlugin
class UltronProPlugin(private val activity: Activity) : Plugin(activity) {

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

    @Deprecated("Deprecated in Tauri")
    override fun onDestroy() {
        UltronBridge.setListener(null)
        super.onDestroy()
    }
}

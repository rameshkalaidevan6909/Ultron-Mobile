package com.ultron.phone

import android.app.ActivityManager
import android.app.ActivityOptions
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.hypot

/**
 * Draggable glowing Floating Mini-Orb overlay (Chat Head) running as an active Android Foreground Service
 * (`foregroundServiceType="specialUse"`) so Android 14/15/16 & Samsung One UI NEVER freeze it or strip BAL.
 *
 * Single tap launches Ultron Mobile via 5 layered mechanisms:
 *   1) PilotService (AccessibilityService) unconditional launch if Auto-Pilot Accessibility is enabled
 *   2) ActivityManager.appTasks.moveToFront() (backed by REORDER_TASKS permission)
 *   3) Active Foreground Service + SYSTEM_ALERT_WINDOW direct startActivity() (official AOSP BAL exemption)
 *   4) Dual-opt-in PendingIntent (Creator + Sender BAL mode for API 34/35/36+)
 *   5) Instant native Floating Quick-Menu overlay fallback right next to the orb if an OEM still blocks BAL
 */
class FloatingOrbService : Service() {
    private var wm: WindowManager? = null
    private var orbView: View? = null
    private var menuView: View? = null
    private var params: WindowManager.LayoutParams? = null
    private var accentColor: Int = Color.parseColor("#ff2a1f")
    private val mainHandler = Handler(Looper.getMainLooper())
    private var inForeground = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        enterForeground()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        enterForeground()
        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        intent?.getStringExtra(EXTRA_COLOR)?.let { hex ->
            runCatching { accentColor = Color.parseColor(hex) }
        }
        if (orbView == null) showOrb() else updateAccent()
        UltronBridge.floatingOrbRunning = true
        return START_STICKY
    }

    private fun enterForeground() {
        if (inForeground) return
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                CHANNEL_ID,
                "Ultron Floating Orb",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Keeps Ultron Floating Mini-Orb active and ready to open on tap"
                setShowBadge(false)
            }
            nm.createNotificationChannel(ch)
        }

        val contentPi = createDualOptInPendingIntent(buildLaunchIntent(), 7700)
        val notifBuilder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        val notif = notifBuilder
            .setSmallIcon(R.drawable.ic_ultron_tile)
            .setContentTitle("Ultron Floating Orb Active")
            .setContentText("Tap the floating orb or tap here to open Ultron")
            .setOngoing(true)
            .setContentIntent(contentPi)
            .build()

        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            } else {
                startForeground(NOTIF_ID, notif)
            }
            inForeground = true
        }
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    private fun buildBackground(): GradientDrawable = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#EE070306"))
        setStroke(dp(2), accentColor)
    }

    private fun updateAccent() {
        orbView?.background = buildBackground()
    }

    private fun buildLaunchIntent(): Intent = Intent(this, MainActivity::class.java).apply {
        action = Intent.ACTION_MAIN
        addCategory(Intent.CATEGORY_LAUNCHER)
        addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED,
        )
        putExtra(UltronBridge.EXTRA_AUTO_LISTEN, true)
    }

    @Suppress("DEPRECATION")
    private fun createDualOptInPendingIntent(launch: Intent, reqCode: Int): PendingIntent {
        val creatorBundle = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            ActivityOptions.makeBasic()
                .setPendingIntentCreatorBackgroundActivityStartMode(
                    ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED,
                )
                .toBundle()
        } else {
            null
        }
        return PendingIntent.getActivity(
            this,
            reqCode,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            creatorBundle,
        )
    }

    @Suppress("DEPRECATION")
    private fun sendDualOptInPendingIntent(launch: Intent) {
        runCatching {
            val pi = createDualOptInPendingIntent(launch, 7701)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val senderOpts = ActivityOptions.makeBasic()
                    .setPendingIntentBackgroundActivityStartMode(
                        ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED,
                    )
                    .toBundle()
                pi.send(this, 0, null, null, null, null, senderOpts)
            } else {
                pi.send()
            }
        }
    }

    private fun openUltron() {
        dismissQuickMenu()
        UltronBridge.postAutoListen()
        val launch = buildLaunchIntent()

        // 1) If Accessibility PilotService is running, it has unconditional system BAL exemption on every OEM.
        val pilot = PilotService.on
        if (pilot != null) {
            runCatching { pilot.startActivity(launch) }
        }

        // 2) Move existing Ultron task directly to foreground (now backed by REORDER_TASKS permission).
        runCatching {
            val am = getSystemService(ACTIVITY_SERVICE) as ActivityManager
            am.appTasks.firstOrNull()?.moveToFront()
        }

        // 3) Direct startActivity() from our active Foreground Service with SYSTEM_ALERT_WINDOW BAL exemption.
        runCatching { startActivity(launch) }

        // 4) Fallback at 240ms: dual-opt-in PendingIntent + package launcher intent.
        mainHandler.postDelayed({
            if (!UltronBridge.appForeground) {
                sendDualOptInPendingIntent(launch)
                runCatching {
                    val pkgLaunch = packageManager.getLaunchIntentForPackage(packageName)?.apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
                        putExtra(UltronBridge.EXTRA_AUTO_LISTEN, true)
                    }
                    if (pkgLaunch != null) startActivity(pkgLaunch)
                }
            }
        }, 240L)

        // 5) Fallback at 650ms: if an OEM (e.g. Samsung Battery Restriction / MIUI popup lock) still blocked launch,
        // pop up an instant native floating quick-action bar right on screen so the tap ALWAYS responds visibly!
        mainHandler.postDelayed({
            if (!UltronBridge.appForeground) {
                showQuickMenu()
            }
        }, 650L)
    }

    private fun dismissQuickMenu() {
        menuView?.let { v -> runCatching { wm?.removeView(v) } }
        menuView = null
    }

    private fun showQuickMenu() {
        val manager = wm ?: return
        if (menuView != null) return

        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = dp(12)
            setPadding(pad, pad, pad, pad)
            background = GradientDrawable().apply {
                cornerRadius = dp(18).toFloat()
                setColor(Color.parseColor("#F20B0810"))
                setStroke(dp(1), accentColor)
            }
            elevation = dp(14).toFloat()
        }

        fun item(label: String, highlight: Boolean = false, onClick: () -> Unit): TextView = TextView(this).apply {
            text = label
            setTextColor(Color.WHITE)
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            val hp = dp(14)
            val vp = dp(10)
            setPadding(hp, vp, hp, vp)
            background = GradientDrawable().apply {
                cornerRadius = dp(12).toFloat()
                setColor(if (highlight) accentColor else Color.parseColor("#24FFFFFF"))
            }
            val lp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
            lp.bottomMargin = dp(6)
            layoutParams = lp
            setOnClickListener {
                dismissQuickMenu()
                onClick()
            }
        }

        box.addView(item("Open Ultron Mobile", highlight = true) {
            sendDualOptInPendingIntent(buildLaunchIntent())
            runCatching { startActivity(buildLaunchIntent()) }
        })
        box.addView(item("Bike Speedometer HUD") {
            val bike = Intent(this, BikeHudActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            sendDualOptInPendingIntent(bike)
            runCatching { startActivity(bike) }
        })
        box.addView(item("Fix Background Open (Battery)") {
            val bat = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            sendDualOptInPendingIntent(bat)
            runCatching { startActivity(bat) }
        })
        box.addView(item("Hide Floating Orb") { stopSelf() })

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
        val lp = WindowManager.LayoutParams(
            dp(220),
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.CENTER
        }
        box.setOnTouchListener { _, ev ->
            if (ev.actionMasked == MotionEvent.ACTION_OUTSIDE) {
                dismissQuickMenu()
                true
            } else false
        }

        menuView = box
        runCatching { manager.addView(box, lp) }
    }

    private fun showOrb() {
        val manager = getSystemService(WINDOW_SERVICE) as WindowManager
        wm = manager
        val size = dp(60)
        // Generous 24dp touch slop so thumb jitter on high-DPI displays never cancels a quick tap.
        val touchSlop = maxOf(ViewConfiguration.get(this).scaledTouchSlop, dp(24)).toFloat()

        val container = FrameLayout(this).apply {
            background = buildBackground()
            elevation = dp(12).toFloat()
            contentDescription = "Ask Ultron"
            isClickable = true
            isFocusable = false
        }
        val icon = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher_round)
            scaleType = ImageView.ScaleType.CENTER_CROP
            val pad = dp(4)
            setPadding(pad, pad, pad, pad)
            isClickable = false
            isFocusable = false
        }
        container.addView(icon, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
        val dm = resources.displayMetrics
        val lp = WindowManager.LayoutParams(
            size,
            size,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = dm.widthPixels - size - dp(12)
            y = dm.heightPixels / 3
        }
        params = lp

        var downX = 0f
        var downY = 0f
        var startX = 0
        var startY = 0
        var moved = false
        var longPressed = false

        val longPressJob = Runnable {
            if (!moved) {
                longPressed = true
                container.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                stopSelf()
            }
        }

        container.setOnTouchListener { v, ev ->
            when (ev.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downX = ev.rawX
                    downY = ev.rawY
                    startX = lp.x
                    startY = lp.y
                    moved = false
                    longPressed = false
                    v.animate().scaleX(0.86f).scaleY(0.86f).setDuration(80).start()
                    mainHandler.removeCallbacks(longPressJob)
                    mainHandler.postDelayed(longPressJob, 750L)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = ev.rawX - downX
                    val dy = ev.rawY - downY
                    if (!moved && hypot(dx.toDouble(), dy.toDouble()) > touchSlop) {
                        moved = true
                        mainHandler.removeCallbacks(longPressJob)
                    }
                    if (moved) {
                        lp.x = startX + dx.toInt()
                        lp.y = (startY + dy.toInt()).coerceIn(dp(36), dm.heightPixels - size - dp(48))
                        runCatching { manager.updateViewLayout(container, lp) }
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    mainHandler.removeCallbacks(longPressJob)
                    v.animate().scaleX(1f).scaleY(1f).setDuration(110).start()
                    if (longPressed) {
                        // Already dismissed by longPressJob.
                    } else if (!moved) {
                        v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                        openUltron()
                    } else {
                        val margin = dp(10)
                        lp.x = if (lp.x + size / 2 < dm.widthPixels / 2) margin else dm.widthPixels - size - margin
                        runCatching { manager.updateViewLayout(container, lp) }
                    }
                    true
                }
                MotionEvent.ACTION_CANCEL -> {
                    mainHandler.removeCallbacks(longPressJob)
                    v.animate().scaleX(1f).scaleY(1f).setDuration(110).start()
                    true
                }
                else -> false
            }
        }

        orbView = container
        runCatching { manager.addView(container, lp) }
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        UltronBridge.floatingOrbRunning = false
        dismissQuickMenu()
        orbView?.let { v -> runCatching { wm?.removeView(v) } }
        orbView = null
        super.onDestroy()
    }

    companion object {
        const val EXTRA_COLOR = "com.ultron.phone.ORB_COLOR"
        private const val CHANNEL_ID = "ultron_floating_orb"
        private const val NOTIF_ID = 4409
    }
}

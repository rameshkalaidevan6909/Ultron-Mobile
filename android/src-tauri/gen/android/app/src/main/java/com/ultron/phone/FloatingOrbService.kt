package com.ultron.phone

import android.app.ActivityOptions
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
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
import kotlin.math.hypot

/**
 * Draggable glowing Floating Mini-Orb overlay (Chat Head) with magnetic edge snap.
 * Single tap summons Ultron Mobile directly into listening mode (Android 14+ BAL-safe);
 * long press (~700ms) gives haptic confirmation and dismisses.
 */
class FloatingOrbService : Service() {
    private var wm: WindowManager? = null
    private var orbView: View? = null
    private var params: WindowManager.LayoutParams? = null
    private var accentColor: Int = Color.parseColor("#ff2a1f")
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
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

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    private fun buildBackground(): GradientDrawable = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#E6060204"))
        setStroke(dp(2), accentColor)
    }

    private fun updateAccent() {
        orbView?.background = buildBackground()
    }

    /**
     * Launch MainActivity reliably from any background app on Android 10–16+ (including Samsung OneUI / MIUI).
     * Uses PendingIntent + MODE_BACKGROUND_ACTIVITY_START_ALLOWED on Android 14+ with direct startActivity fallback.
     */
    private fun openUltron() {
        UltronBridge.postAutoListen()
        val launch = Intent(this, MainActivity::class.java).apply {
            action = Intent.ACTION_MAIN
            addCategory(Intent.CATEGORY_LAUNCHER)
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP or
                    Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                    Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED,
            )
            putExtra(UltronBridge.EXTRA_AUTO_LISTEN, true)
        }

        val launched = runCatching {
            val pi = PendingIntent.getActivity(
                this,
                7701,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val opts = ActivityOptions.makeBasic()
                    .setPendingIntentBackgroundActivityStartMode(
                        ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED,
                    )
                    .toBundle()
                pi.send(this, 0, null, null, null, null, opts)
            } else {
                pi.send()
            }
            true
        }.getOrDefault(false)

        if (!launched) {
            runCatching { startActivity(launch) }
        }
    }

    private fun showOrb() {
        val manager = getSystemService(WINDOW_SERVICE) as WindowManager
        wm = manager
        val size = dp(58)
        // Generous touch slop so thumb jitter on high-DPI displays never cancels a tap.
        val touchSlop = maxOf(ViewConfiguration.get(this).scaledTouchSlop, dp(16)).toFloat()

        val container = FrameLayout(this).apply {
            background = buildBackground()
            elevation = dp(10).toFloat()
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
                    v.animate().scaleX(0.9f).scaleY(0.9f).setDuration(90).start()
                    mainHandler.removeCallbacks(longPressJob)
                    mainHandler.postDelayed(longPressJob, 700L)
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
                        // Magnetic snap to nearest left or right screen edge.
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
        orbView?.let { v -> runCatching { wm?.removeView(v) } }
        orbView = null
        super.onDestroy()
    }

    companion object {
        const val EXTRA_COLOR = "com.ultron.phone.ORB_COLOR"
    }
}

package com.ultron.phone

import android.app.Service
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import kotlin.math.abs

/**
 * Draggable glowing Floating Mini-Orb overlay (Chat Head) with magnetic edge snap.
 * Single tap summons Ultron Mobile directly into listening mode; long press dismisses.
 */
class FloatingOrbService : Service() {
    private var wm: WindowManager? = null
    private var orbView: View? = null
    private var params: WindowManager.LayoutParams? = null
    private var accentColor: Int = Color.parseColor("#ff2a1f")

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

    private fun showOrb() {
        val manager = getSystemService(WINDOW_SERVICE) as WindowManager
        wm = manager
        val size = dp(58)
        val container = FrameLayout(this).apply {
            background = buildBackground()
            elevation = dp(10).toFloat()
            contentDescription = "Ask Ultron"
        }
        val icon = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher_round)
            scaleType = ImageView.ScaleType.CENTER_CROP
            val pad = dp(4)
            setPadding(pad, pad, pad, pad)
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
        var downTime = 0L
        var moved = false

        container.setOnTouchListener { _, ev ->
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> {
                    downX = ev.rawX
                    downY = ev.rawY
                    startX = lp.x
                    startY = lp.y
                    downTime = System.currentTimeMillis()
                    moved = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (ev.rawX - downX).toInt()
                    val dy = (ev.rawY - downY).toInt()
                    if (abs(dx) > dp(6) || abs(dy) > dp(6)) moved = true
                    lp.x = startX + dx
                    lp.y = (startY + dy).coerceIn(dp(36), dm.heightPixels - size - dp(48))
                    runCatching { manager.updateViewLayout(container, lp) }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    val held = System.currentTimeMillis() - downTime
                    if (!moved && held >= 650L) {
                        // Long press dismisses the floating orb cleanly.
                        stopSelf()
                    } else if (!moved) {
                        // Single tap summons Ultron Mobile directly into voice listening.
                        val launch = Intent(this, MainActivity::class.java).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                            putExtra(UltronBridge.EXTRA_AUTO_LISTEN, true)
                        }
                        startActivity(launch)
                    } else {
                        // Magnetic snap to nearest left or right screen edge.
                        val margin = dp(10)
                        lp.x = if (lp.x + size / 2 < dm.widthPixels / 2) margin else dm.widthPixels - size - margin
                        runCatching { manager.updateViewLayout(container, lp) }
                    }
                    true
                }
                else -> false
            }
        }

        orbView = container
        runCatching { manager.addView(container, lp) }
    }

    override fun onDestroy() {
        UltronBridge.floatingOrbRunning = false
        orbView?.let { v -> runCatching { wm?.removeView(v) } }
        orbView = null
        super.onDestroy()
    }

    companion object {
        const val EXTRA_COLOR = "com.ultron.phone.ORB_COLOR"
    }
}

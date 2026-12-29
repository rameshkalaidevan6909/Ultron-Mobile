package com.ultron.phone

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Pure gear + RPM calculator from GPS speed (unit-testable on JVM without Android).
 */
object BikeTelemetryMath {
    enum class EngineProfile(val label: String, val maxRpm: Int, val redlineRpm: Int, val maxSpeedKmh: Float, val gearTops: FloatArray) {
        COMMUTER("150cc Street", 10000, 8500, 140f, floatArrayOf(24f, 44f, 68f, 94f, 122f)),
        CRUISER("350cc Cruiser", 8000, 6500, 160f, floatArrayOf(30f, 54f, 82f, 112f, 145f)),
        SPORT("400cc Sport", 12000, 10200, 200f, floatArrayOf(42f, 72f, 105f, 138f, 170f, 200f)),
    }

    data class Reading(val speedKmh: Float, val rpm: Int, val gear: String, val redline: Boolean)

    fun compute(speedKmh: Float, profile: EngineProfile): Reading {
        val v = max(0f, speedKmh)
        if (v < 1.5f) {
            return Reading(0f, 1250, "N", false)
        }
        val tops = profile.gearTops
        var gearIdx = tops.lastIndex
        for (i in tops.indices) {
            if (v <= tops[i] * 0.90f || i == tops.lastIndex) {
                gearIdx = i
                break
            }
        }
        val low = if (gearIdx == 0) 0f else tops[gearIdx - 1] * 0.52f
        val high = tops[gearIdx]
        val ratio = ((v - low) / max(1f, high - low)).coerceIn(0.12f, 1.05f)
        val idle = 1350f
        val rpm = (idle + ratio * (profile.maxRpm - idle)).roundToInt().coerceIn(1200, profile.maxRpm)
        return Reading(v, rpm, "${gearIdx + 1}", rpm >= profile.redlineRpm)
    }
}

/**
 * Ultron Mobile v1.6.0 — Futuristic Bike Lock-Screen Speedometer & Tachometer Cockpit.
 * Displays directly over the Android Lock Screen (`setShowWhenLocked` + `setTurnScreenOn` + `KEEP_SCREEN_ON`)
 * with real-time GPS Speed (km/h), dual-arc Tachometer (RPM + redline shift flash), Gear indicator,
 * Trip km, Max Speed, Battery %, Clock, Engine Profile switcher, and an instant Demo Sweep mode.
 */
class BikeHudActivity : AppCompatActivity(), LocationListener {

    companion object {
        const val EXTRA_ACCENT = "accent"
        const val EXTRA_BIKE_NAME = "bikeName"
        const val EXTRA_FROM_LOCKSCREEN = "fromLockScreen"
        private const val REQ_LOC = 5502
    }

    private lateinit var cockpitView: BikeCockpitView
    private var locationManager: LocationManager? = null
    private var lastLocation: Location? = null
    private var accentColor: Int = Color.parseColor("#ff2a1f")
    private var accentHex: String = "#ff2a1f"
    private var bikeName: String = "ULTRON BIKE HUD"
    private var profileIdx = 0
    private var demoMode = false
    private var demoPhase = 0f

    private var smoothSpeed = 0f
    private var maxSpeed = 0f
    private var tripKm = 0f
    private var startMs = 0L
    private var gpsFixes = 0

    private val handler = Handler(Looper.getMainLooper())
    private val ticker = object : Runnable {
        override fun run() {
            if (demoMode) {
                demoPhase += 0.045f
                val profile = BikeTelemetryMath.EngineProfile.entries[profileIdx]
                val target = ((sin(demoPhase.toDouble()) * 0.5 + 0.5) * profile.maxSpeedKmh * 0.85).toFloat()
                smoothSpeed += (target - smoothSpeed) * 0.16f
                if (smoothSpeed > maxSpeed) maxSpeed = smoothSpeed
                tripKm += smoothSpeed / 3600f * 0.05f
            } else if (BikeLockScreenService.running && BikeLockScreenService.lastSpeedKmh > 0f && gpsFixes == 0) {
                smoothSpeed = BikeLockScreenService.lastSpeedKmh
                maxSpeed = max(maxSpeed, BikeLockScreenService.lastMaxSpeedKmh)
                tripKm = max(tripKm, BikeLockScreenService.lastTripKm)
            }
            updateCockpit()
            handler.postDelayed(this, 50L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Show directly over the Android Lock Screen while riding (both modern & OEM flags)!
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }
        @Suppress("DEPRECATION")
        window.addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
        )

        val ctrl = WindowCompat.getInsetsController(window, window.decorView)
        ctrl.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        ctrl.hide(WindowInsetsCompat.Type.systemBars())

        intent.getStringExtra(EXTRA_ACCENT)?.takeIf { it.isNotBlank() }?.let {
            accentHex = it
            runCatching { accentColor = Color.parseColor(it) }
        }
        intent.getStringExtra(EXTRA_BIKE_NAME)?.takeIf { it.isNotBlank() }?.let {
            bikeName = it.uppercase(Locale.US)
        }
        startMs = System.currentTimeMillis()

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#040408"))
        }

        cockpitView = BikeCockpitView(this, accentColor, bikeName)
        root.addView(
            cockpitView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
            ),
        )

        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(12, 16, 12, 34)
        }
        val d = resources.displayMetrics.density
        fun pill(label: String, onClick: (TextView) -> Unit): TextView = TextView(this).apply {
            text = label
            setTextColor(Color.WHITE)
            textSize = 11f
            typeface = Typeface.MONOSPACE
            setPadding((10 * d).toInt(), (9 * d).toInt(), (10 * d).toInt(), (9 * d).toInt())
            setBackgroundColor(Color.argb(155, 24, 24, 34))
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
            lp.setMargins((4 * d).toInt(), 0, (4 * d).toInt(), 0)
            layoutParams = lp
            setOnClickListener { onClick(this) }
        }

        val profBtn = pill(BikeTelemetryMath.EngineProfile.entries[profileIdx].label.substringBefore(' ')) { tv ->
            profileIdx = (profileIdx + 1) % BikeTelemetryMath.EngineProfile.entries.size
            tv.text = BikeTelemetryMath.EngineProfile.entries[profileIdx].label.substringBefore(' ')
        }
        val demoBtn = pill("DEMO") { tv ->
            demoMode = !demoMode
            if (!demoMode) smoothSpeed = 0f
            tv.text = if (demoMode) "STOP" else "DEMO"
        }
        val lockBtn = pill(if (BikeLockScreenService.running) "LOCK:ON" else "LOCK:OFF") { tv ->
            if (BikeLockScreenService.running) {
                BikeLockScreenService.stop(this)
                tv.text = "LOCK:OFF"
                tv.setTextColor(Color.argb(190, 255, 255, 255))
            } else {
                BikeLockScreenService.start(this, bikeName, accentHex)
                tv.text = "LOCK:ON"
                tv.setTextColor(Color.parseColor("#4be08a"))
            }
        }.apply {
            if (BikeLockScreenService.running) setTextColor(Color.parseColor("#4be08a"))
        }
        val resetBtn = pill("RESET") {
            tripKm = 0f
            maxSpeed = 0f
            startMs = System.currentTimeMillis()
        }
        val closeBtn = pill("EXIT") { finish() }

        bar.addView(profBtn)
        bar.addView(demoBtn)
        bar.addView(lockBtn)
        bar.addView(resetBtn)
        bar.addView(closeBtn)

        root.addView(
            bar,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM,
            ),
        )

        setContentView(root)
        ensureLocationUpdates()
    }

    override fun onResume() {
        super.onResume()
        handler.removeCallbacks(ticker)
        handler.post(ticker)
        startGpsIfPermitted()
    }

    override fun onPause() {
        handler.removeCallbacks(ticker)
        super.onPause()
    }

    override fun onDestroy() {
        handler.removeCallbacks(ticker)
        runCatching { locationManager?.removeUpdates(this) }
        super.onDestroy()
    }

    private fun ensureLocationUpdates() {
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            startGpsIfPermitted()
        } else {
            ActivityCompat.requestPermissions(
                this,
                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION),
                REQ_LOC,
            )
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_LOC) startGpsIfPermitted()
    }

    @SuppressLint("MissingPermission")
    private fun startGpsIfPermitted() {
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!granted) return
        val lm = locationManager ?: (getSystemService(Context.LOCATION_SERVICE) as LocationManager).also { locationManager = it }
        runCatching {
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 450L, 0f, this, Looper.getMainLooper())
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            runCatching {
                if (lm.isProviderEnabled(LocationManager.FUSED_PROVIDER)) {
                    lm.requestLocationUpdates(LocationManager.FUSED_PROVIDER, 600L, 0f, this, Looper.getMainLooper())
                }
            }
        }
    }

    override fun onLocationChanged(location: Location) {
        gpsFixes++
        if (demoMode) return
        val rawKmh = if (location.hasSpeed()) location.speed * 3.6f else 0f
        val cleanKmh = if (rawKmh < 1.8f) 0f else rawKmh
        smoothSpeed = smoothSpeed * 0.45f + cleanKmh * 0.55f
        if (smoothSpeed > maxSpeed) maxSpeed = smoothSpeed
        val prev = lastLocation
        if (prev != null && location.accuracy <= 35f) {
            val deltaM = prev.distanceTo(location)
            if (deltaM in 1.5f..500f) tripKm += deltaM / 1000f
        }
        lastLocation = location
    }

    private fun batteryPct(): Int = runCatching {
        val intent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        if (level >= 0 && scale > 0) (level * 100 / scale) else 100
    }.getOrDefault(100)

    private fun updateCockpit() {
        val profile = BikeTelemetryMath.EngineProfile.entries[profileIdx]
        val r = BikeTelemetryMath.compute(smoothSpeed, profile)
        val elapsedMin = ((System.currentTimeMillis() - startMs) / 60000L).coerceAtLeast(0L)
        cockpitView.update(
            reading = r,
            profile = profile,
            tripKm = tripKm,
            maxSpeed = maxSpeed,
            elapsedMin = elapsedMin,
            battery = batteryPct(),
            gpsActive = gpsFixes > 0,
            demo = demoMode,
        )
    }
}

private class BikeCockpitView(
    context: Context,
    private val accent: Int,
    private val bikeTitle: String,
) : View(context) {

    private var reading = BikeTelemetryMath.Reading(0f, 1250, "N", false)
    private var profile = BikeTelemetryMath.EngineProfile.COMMUTER
    private var tripKm = 0f
    private var maxSpeed = 0f
    private var elapsedMin = 0L
    private var battery = 100
    private var gpsActive = false
    private var demo = false

    private val timeFmt = SimpleDateFormat("HH:mm", Locale.getDefault())
    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        color = Color.argb(46, 255, 255, 255)
    }
    private val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
    }
    private val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.MONOSPACE
    }
    private val cardPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = Color.argb(28, 255, 255, 255)
    }
    private val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.argb(55, 255, 255, 255)
    }

    fun update(
        reading: BikeTelemetryMath.Reading,
        profile: BikeTelemetryMath.EngineProfile,
        tripKm: Float,
        maxSpeed: Float,
        elapsedMin: Long,
        battery: Int,
        gpsActive: Boolean,
        demo: Boolean,
    ) {
        this.reading = reading
        this.profile = profile
        this.tripKm = tripKm
        this.maxSpeed = maxSpeed
        this.elapsedMin = elapsedMin
        this.battery = battery
        this.gpsActive = gpsActive
        this.demo = demo
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        val d = resources.displayMetrics.density

        // OLED black cockpit background with subtle redline flash if at shift RPM
        canvas.drawColor(if (reading.redline) Color.parseColor("#180406") else Color.parseColor("#040408"))

        // Top Lock-Screen Status Strip
        subPaint.color = Color.argb(190, 255, 255, 255)
        subPaint.textSize = 13f * d
        val statusText = "$bikeTitle  ·  ${timeFmt.format(Date())}  ·  BAT $battery%  ·  ${if (demo) "DEMO SWEEP" else if (gpsActive) "GPS LOCKED" else "GPS SEARCHING"}"
        canvas.drawText(statusText, w / 2f, 44f * d, subPaint)

        // Dual-Ring Futuristic Speedometer (Inner) + Tachometer RPM (Outer)
        val cx = w / 2f
        val cy = h * 0.43f
        val outerR = min(w * 0.41f, h * 0.27f)
        val innerR = outerR * 0.78f

        // 1. OUTER RING: TACHOMETER (RPM 0 -> maxRpm, 240° sweep)
        val rpmRect = RectF(cx - outerR, cy - outerR, cx + outerR, cy + outerR)
        val startAngle = 150f
        val sweepMax = 240f
        val rpmFrac = (reading.rpm.toFloat() / profile.maxRpm.toFloat()).coerceIn(0f, 1f)

        trackPaint.strokeWidth = 14f * d
        canvas.drawArc(rpmRect, startAngle, sweepMax, false, trackPaint)

        // Redline zone marker on outer ring
        val redStartFrac = profile.redlineRpm.toFloat() / profile.maxRpm.toFloat()
        arcPaint.strokeWidth = 14f * d
        arcPaint.shader = null
        arcPaint.color = Color.argb(95, 255, 42, 31)
        canvas.drawArc(rpmRect, startAngle + sweepMax * redStartFrac, sweepMax * (1f - redStartFrac), false, arcPaint)

        // Live glowing RPM arc
        val rpmColor = when {
            reading.redline -> Color.parseColor("#ff2a1f")
            rpmFrac > 0.65f -> Color.parseColor("#ffaa00")
            else -> Color.parseColor("#00e5ff")
        }
        glowPaint.strokeWidth = 22f * d
        glowPaint.color = Color.argb(75, Color.red(rpmColor), Color.green(rpmColor), Color.blue(rpmColor))
        canvas.drawArc(rpmRect, startAngle, sweepMax * rpmFrac, false, glowPaint)

        arcPaint.strokeWidth = 14f * d
        arcPaint.shader = LinearGradient(
            cx - outerR,
            cy,
            cx + outerR,
            cy,
            intArrayOf(Color.parseColor("#00e5ff"), Color.parseColor("#ffaa00"), Color.parseColor("#ff2a1f")),
            null,
            Shader.TileMode.CLAMP,
        )
        canvas.drawArc(rpmRect, startAngle, sweepMax * rpmFrac, false, arcPaint)
        arcPaint.shader = null

        // RPM Tick Numbers (0 .. maxRpm/1000)
        val ticks = profile.maxRpm / 1000
        subPaint.textSize = 11f * d
        for (i in 0..ticks) {
            val f = i.toFloat() / ticks.toFloat()
            val angRad = (startAngle + sweepMax * f) * PI / 180.0
            val tx = cx + cos(angRad).toFloat() * (outerR + 20f * d)
            val ty = cy + sin(angRad).toFloat() * (outerR + 20f * d) + 4f * d
            subPaint.color = if (i * 1000 >= profile.redlineRpm) Color.parseColor("#ff5252") else Color.argb(170, 255, 255, 255)
            canvas.drawText("$i", tx, ty, subPaint)
        }

        // 2. INNER RING: SPEEDOMETER (km/h)
        val spdRect = RectF(cx - innerR, cy - innerR, cx + innerR, cy + innerR)
        val spdFrac = (reading.speedKmh / profile.maxSpeedKmh).coerceIn(0f, 1f)
        trackPaint.strokeWidth = 8f * d
        canvas.drawArc(spdRect, startAngle, sweepMax, false, trackPaint)

        arcPaint.strokeWidth = 8f * d
        arcPaint.color = accent
        canvas.drawArc(spdRect, startAngle, sweepMax * spdFrac, false, arcPaint)

        // 3. CENTER DIGITAL SPEED + RPM + GEAR READOUT
        textPaint.color = Color.WHITE
        textPaint.textSize = 68f * d
        canvas.drawText("${reading.speedKmh.roundToInt()}", cx, cy + 16f * d, textPaint)

        subPaint.color = Color.argb(180, 255, 255, 255)
        subPaint.textSize = 14f * d
        canvas.drawText("KM/H", cx, cy + 38f * d, subPaint)

        // Live RPM Digital Readout
        textPaint.color = rpmColor
        textPaint.textSize = 20f * d
        canvas.drawText("${reading.rpm} RPM", cx, cy - 54f * d, textPaint)

        // Gear Badge
        val gearY = cy + innerR * 0.72f
        val gearBox = RectF(cx - 32f * d, gearY - 24f * d, cx + 32f * d, gearY + 24f * d)
        borderPaint.strokeWidth = 1.6f * d
        borderPaint.color = if (reading.redline) Color.parseColor("#ff2a1f") else accent
        canvas.drawRoundRect(gearBox, 14f * d, 14f * d, cardPaint)
        canvas.drawRoundRect(gearBox, 14f * d, 14f * d, borderPaint)

        subPaint.color = Color.argb(165, 255, 255, 255)
        subPaint.textSize = 9.5f * d
        canvas.drawText("GEAR", cx, gearY - 10f * d, subPaint)
        textPaint.color = Color.WHITE
        textPaint.textSize = 22f * d
        canvas.drawText(reading.gear, cx, gearY + 15f * d, textPaint)

        // 4. BOTTOM TELEMETRY CARDS (TRIP / MAX SPEED / RIDE TIME)
        val cardTop = cy + outerR + 36f * d
        val cardH = 66f * d
        val pad = 16f * d
        val gap = 10f * d
        val cardW = (w - pad * 2 - gap * 2) / 3f

        val cards = listOf(
            Triple("TRIP", String.format(Locale.US, "%.2f km", tripKm), Color.WHITE),
            Triple("MAX", "${maxSpeed.roundToInt()} km/h", accent),
            Triple("TIME", "${elapsedMin} min", Color.parseColor("#00e5ff")),
        )
        borderPaint.color = Color.argb(55, 255, 255, 255)
        borderPaint.strokeWidth = 1f * d
        for (i in cards.indices) {
            val left = pad + i * (cardW + gap)
            val rect = RectF(left, cardTop, left + cardW, cardTop + cardH)
            canvas.drawRoundRect(rect, 16f * d, 16f * d, cardPaint)
            canvas.drawRoundRect(rect, 16f * d, 16f * d, borderPaint)
            subPaint.color = Color.argb(165, 255, 255, 255)
            subPaint.textSize = 11f * d
            canvas.drawText(cards[i].first, rect.centerX(), cardTop + 23f * d, subPaint)
            textPaint.color = cards[i].third
            textPaint.textSize = 17f * d
            canvas.drawText(cards[i].second, rect.centerX(), cardTop + 49f * d, textPaint)
        }
    }
}

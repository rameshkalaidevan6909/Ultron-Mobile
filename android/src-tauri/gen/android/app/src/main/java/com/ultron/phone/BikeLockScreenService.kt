package com.ultron.phone

import android.Manifest
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Ultron Mobile v1.6.3 — Lock-Screen Bike Speedometer & Tachometer Guardian Service.
 *
 * Keeps live GPS telemetry running while Bike Drive Mode is armed, displays a live
 * VISIBILITY_PUBLIC Speed + RPM + Gear card right on the Android Lock Screen, and
 * automatically surfaces [BikeHudActivity] over the Lock Screen via Full-Screen Intent
 * and screen wake/lock receivers when the rider locks or wakes the phone.
 */
class BikeLockScreenService : Service(), LocationListener {

    companion object {
        private const val CH_ONGOING = "ultron_bike_hud_live"
        private const val CH_LOCKSCREEN = "ultron_bike_hud_lockscreen_fsi"
        private const val NOTIF_ONGOING = 4820
        private const val NOTIF_LOCKSCREEN = 4821

        const val ACTION_STOP = "com.ultron.phone.STOP_BIKE_LOCK_HUD"
        const val EXTRA_ACCENT = "accent"
        const val EXTRA_BIKE_NAME = "bikeName"

        @Volatile
        var running: Boolean = false
            private set

        @Volatile
        var currentAccent: String = "#ff2a1f"
            private set

        @Volatile
        var currentBikeName: String = "My Bike"
            private set

        @Volatile
        var lastSpeedKmh: Float = 0f
            private set

        @Volatile
        var lastMaxSpeedKmh: Float = 0f
            private set

        @Volatile
        var lastTripKm: Float = 0f
            private set

        fun start(context: Context, bikeName: String, accent: String) {
            val cleanBike = bikeName.ifBlank { "My Bike" }
            val cleanAccent = accent.ifBlank { "#ff2a1f" }
            currentBikeName = cleanBike
            currentAccent = cleanAccent
            val intent = Intent(context, BikeLockScreenService::class.java).apply {
                putExtra(EXTRA_BIKE_NAME, cleanBike)
                putExtra(EXTRA_ACCENT, cleanAccent)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            running = false
            runCatching { context.stopService(Intent(context, BikeLockScreenService::class.java)) }
        }

        fun canUseFullScreenIntent(context: Context): Boolean =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.canUseFullScreenIntent()
            } else {
                true
            }
    }

    private var locationManager: LocationManager? = null
    private var lastLocation: Location? = null
    private var lastLaunchElapsedMs: Long = 0L
    private val mainHandler = Handler(Looper.getMainLooper())

    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            when (intent.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    // Arm BikeHudActivity behind the lock screen right as the user locks the phone
                    mainHandler.postDelayed({ showOnLockScreen(force = true) }, 220L)
                }
                Intent.ACTION_SCREEN_ON -> {
                    val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
                    if (km.isKeyguardLocked) {
                        showOnLockScreen(force = false)
                    }
                }
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ensureChannels()
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(screenReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            registerReceiver(screenReceiver, filter)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        intent?.getStringExtra(EXTRA_BIKE_NAME)?.takeIf { it.isNotBlank() }?.let { currentBikeName = it }
        intent?.getStringExtra(EXTRA_ACCENT)?.takeIf { it.isNotBlank() }?.let { currentAccent = it }

        promoteToForeground()
        running = true
        startGpsIfPermitted()
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        mainHandler.removeCallbacksAndMessages(null)
        runCatching { unregisterReceiver(screenReceiver) }
        runCatching { locationManager?.removeUpdates(this) }
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        runCatching { nm.cancel(NOTIF_LOCKSCREEN) }
        super.onDestroy()
    }

    private fun ensureChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val ongoing = NotificationChannel(
            CH_ONGOING,
            "Ultron Bike Speedometer (Lock Screen)",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Live GPS Speedometer & RPM card on your Lock Screen"
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setShowBadge(false)
        }
        val fsi = NotificationChannel(
            CH_LOCKSCREEN,
            "Ultron Lock-Screen Speedometer Cockpit",
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = "Displays the full-screen Speedometer & Tachometer over the Lock Screen"
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setSound(null, null)
            enableVibration(false)
            setShowBadge(false)
        }
        nm.createNotificationChannel(ongoing)
        nm.createNotificationChannel(fsi)
    }

    private fun buildHudIntent(): Intent = Intent(this, BikeHudActivity::class.java).apply {
        putExtra(BikeHudActivity.EXTRA_ACCENT, currentAccent)
        putExtra(BikeHudActivity.EXTRA_BIKE_NAME, currentBikeName)
        putExtra(BikeHudActivity.EXTRA_FROM_LOCKSCREEN, true)
        addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                Intent.FLAG_ACTIVITY_NO_USER_ACTION,
        )
    }

    private fun buildOngoingNotification(): Notification {
        val openPi = PendingIntent.getActivity(
            this,
            4820,
            buildHudIntent(),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val stopPi = PendingIntent.getService(
            this,
            4822,
            Intent(this, BikeLockScreenService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val r = BikeTelemetryMath.compute(lastSpeedKmh, BikeTelemetryMath.EngineProfile.COMMUTER)
        val title = "${r.speedKmh.roundToInt()} km/h  ·  ${r.rpm} RPM  ·  GEAR ${r.gear}"
        val body = String.format(
            Locale.US,
            "%s · Trip %.2f km · Max %d km/h · Lock-Screen Armed",
            currentBikeName,
            lastTripKm,
            lastMaxSpeedKmh.roundToInt(),
        )
        return NotificationCompat.Builder(this, CH_ONGOING)
            .setSmallIcon(R.drawable.ic_ultron_tile)
            .setContentTitle(title)
            .setContentText(body)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openPi)
            .addAction(0, "Open HUD", openPi)
            .addAction(0, "Stop Lock HUD", stopPi)
            .build()
    }

    private fun promoteToForeground() {
        val notif = buildOngoingNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIF_ONGOING, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIF_ONGOING, notif)
        }
    }

    private fun updateOngoingNotification() {
        if (!running) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        runCatching { nm.notify(NOTIF_ONGOING, buildOngoingNotification()) }
    }

    private fun showOnLockScreen(force: Boolean) {
        if (!running) return
        val now = SystemClock.elapsedRealtime()
        if (!force && now - lastLaunchElapsedMs < 1800L) return
        lastLaunchElapsedMs = now

        val hudIntent = buildHudIntent()
        // 1. Direct launch via Accessibility Service (always exempt from background-start blocks)
        val launchedByPilot = PilotService.on?.let { pilot ->
            runCatching {
                pilot.startActivity(hudIntent)
                true
            }.getOrDefault(false)
        } ?: false

        // 2. Direct launch from Foreground Service (works when SYSTEM_ALERT_WINDOW is granted)
        if (!launchedByPilot) {
            runCatching { startActivity(hudIntent) }
        }

        // 3. Official Android Full-Screen Intent notification (displays over Lock Screen like an alarm)
        val fsiPi = PendingIntent.getActivity(
            this,
            4821,
            hudIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val r = BikeTelemetryMath.compute(lastSpeedKmh, BikeTelemetryMath.EngineProfile.COMMUTER)
        val fsiNotif = NotificationCompat.Builder(this, CH_LOCKSCREEN)
            .setSmallIcon(R.drawable.ic_ultron_tile)
            .setContentTitle("${r.speedKmh.roundToInt()} km/h · ${r.rpm} RPM · GEAR ${r.gear}")
            .setContentText("$currentBikeName — Tap to open Lock-Screen Speedometer")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setFullScreenIntent(fsiPi, true)
            .setContentIntent(fsiPi)
            .setAutoCancel(true)
            .setSilent(true)
            .setTimeoutAfter(4500L)
            .build()
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        runCatching { nm.notify(NOTIF_LOCKSCREEN, fsiNotif) }
    }

    @SuppressLint("MissingPermission")
    private fun startGpsIfPermitted() {
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!granted) return
        val lm = locationManager ?: (getSystemService(Context.LOCATION_SERVICE) as LocationManager).also { locationManager = it }
        runCatching {
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this, Looper.getMainLooper())
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            runCatching {
                if (lm.isProviderEnabled(LocationManager.FUSED_PROVIDER)) {
                    lm.requestLocationUpdates(LocationManager.FUSED_PROVIDER, 1200L, 0f, this, Looper.getMainLooper())
                }
            }
        }
    }

    override fun onLocationChanged(location: Location) {
        val rawKmh = if (location.hasSpeed()) location.speed * 3.6f else 0f
        val cleanKmh = if (rawKmh < 1.8f) 0f else rawKmh
        lastSpeedKmh = lastSpeedKmh * 0.45f + cleanKmh * 0.55f
        if (lastSpeedKmh > lastMaxSpeedKmh) lastMaxSpeedKmh = lastSpeedKmh
        val prev = lastLocation
        if (prev != null && location.accuracy <= 35f) {
            val deltaM = prev.distanceTo(location)
            if (deltaM in 1.5f..500f) lastTripKm += deltaM / 1000f
        }
        lastLocation = location
        updateOngoingNotification()
    }
}

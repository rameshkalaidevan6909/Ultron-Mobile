package com.ultron.phone

import android.Manifest
import android.app.Activity
import android.app.SearchManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Handler
import android.os.Looper
import android.provider.AlarmClock
import android.provider.ContactsContract
import android.provider.MediaStore
import android.provider.Settings
import android.view.KeyEvent
import androidx.core.content.ContextCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.roundToInt

@InvokeArg
class CommandArgs {
    var action: String = ""
    var text: String = ""
    var number: Int = -1
    var hour: Int = -1
    var minute: Int = -1
}

@InvokeArg
class LookupArgs {
    var kind: String = ""
    var query: String = ""
}

/**
 * The instant commands (frontend/src/lib/commands.ts), with what every app may do: no permission is
 * asked for. Media keys and volume are adapted from Vikas Kashyap's Ultron phone app (Player.kt).
 */
@TauriPlugin
class CommandPlugin(private val activity: Activity) : Plugin(activity) {
    private val work = Executors.newSingleThreadExecutor()
    private val audio get() = activity.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    @Command
    fun run(invoke: Invoke) {
        val a = invoke.parseArgs(CommandArgs::class.java)
        val said = try { act(a) } catch (_: ActivityNotFoundException) { if (a.action in CLOCK) "Your clock app doesn't let me set that. Please set it there yourself." else null }
            catch (_: SecurityException) { "Your phone didn't allow that." }
        val answer = { text: String? -> invoke.resolve(JSObject().apply { if (text != null) put("said", text) }) }
        val sound = when (a.action) { "play", "next", "previous" -> true; "pause" -> false; else -> null }
        if (said == null || sound == null || said == SILENT) return answer(said)
        // A music app may ignore the key, or none may be open: say what really happened.
        Handler(Looper.getMainLooper()).postDelayed({ answer(if (audio.isMusicActive == sound) said else if (sound) "Nothing started playing. Open your music app first." else "It's still playing. Please pause it in its app.") }, 1500)
    }

    /** A search page or news feed for frontend/src/lib/skills.ts. Only these two addresses, and no redirects: a web page can't send Ultron anywhere. */
    @Command
    fun lookup(invoke: Invoke) {
        val a = invoke.parseArgs(LookupArgs::class.java)
        val base = LOOKUPS[a.kind] ?: return invoke.reject("Unknown lookup")
        val india = Locale.getDefault().country == "IN"
        val where = if (a.kind == "news") (if (india) "&hl=en-IN&gl=IN&ceid=IN:en" else "&hl=en-US&gl=US&ceid=US:en") else ""
        val url = if (a.kind == "news" && a.query.isBlank()) "https://news.google.com/rss?${where.drop(1)}" else base + Uri.encode(a.query.take(200)) + where
        work.execute {
            var c: HttpURLConnection? = null
            try {
                c = URL(url).openConnection() as HttpURLConnection
                c.instanceFollowRedirects = false
                c.connectTimeout = 6_000
                c.readTimeout = 8_000
                c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36")
                if (c.responseCode != 200) throw IOException("HTTP ${c.responseCode}")
                val page = c.inputStream.reader().use { r ->
                    val out = StringBuilder()
                    val part = CharArray(8192)
                    while (out.length < 400_000) { val n = r.read(part); if (n < 0) break; out.append(part, 0, n) }
                    out.toString()
                }
                invoke.resolve(JSObject().apply { put("page", page) })
            } catch (e: Exception) {
                invoke.reject("lookup failed: ${e.message}")
            } finally {
                c?.disconnect()
            }
        }
    }

    /** What Ultron says, or null when this phone can't: the sentence then goes to the AI. */
    private fun act(a: CommandArgs): String? = when (a.action) {
        "open" -> open(a.text)
        "settings" -> PAGES[a.text]?.let { go(Intent(it)); "Opening settings." }
        "alarm" -> if (a.hour !in 0..23 || a.minute !in 0..59) null else {
            go(Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, a.hour).putExtra(AlarmClock.EXTRA_MINUTES, a.minute)
                .putExtra(AlarmClock.EXTRA_MESSAGE, a.text.take(60)).putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            "Alarm set for ${clock(a.hour, a.minute)}."
        }
        "timer" -> if (a.number !in 1..86400) null else {
            countdown(a.number, "")?.let { "Your clock app doesn't take timers from me, so I set an alarm for $it instead." } ?: "Timer started: ${span(a.number)}."
        }
        "remindat" -> if (a.hour !in 0..23 || a.minute !in 0..59 || a.text.isBlank()) null else {
            go(Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, a.hour).putExtra(AlarmClock.EXTRA_MINUTES, a.minute)
                .putExtra(AlarmClock.EXTRA_MESSAGE, a.text.take(100)).putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            "I'll remind you at ${clock(a.hour, a.minute)}: ${a.text}. It's in your clock app."
        }
        "remindin" -> if (a.number !in 1..86400 || a.text.isBlank()) null else {
            val at = countdown(a.number, a.text.take(100))
            "I'll remind you ${if (at == null) "in ${span(a.number)}" else "at $at"}: ${a.text}. It's in your clock app."
        }
        "pause" -> if (!audio.isMusicActive) SILENT else { key(KeyEvent.KEYCODE_MEDIA_PAUSE); "Paused." }
        "play" -> { key(KeyEvent.KEYCODE_MEDIA_PLAY); "Playing." }
        "next" -> { key(KeyEvent.KEYCODE_MEDIA_NEXT); "Next one." }
        "previous" -> { key(KeyEvent.KEYCODE_MEDIA_PREVIOUS); "The one before." }
        "louder" -> { audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, AudioManager.FLAG_SHOW_UI); "Louder." }
        "quieter" -> { audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI); "Quieter." }
        "volume" -> if (a.number !in 0..100) null else volume(a.number)
        "torch" -> torch(a.number == 1)
        "battery" -> battery()
        // The dialer opens with the number: you press call.
        "call" -> if (!Regex("""\+?\d{3,15}""").matches(a.text)) null else callNumber(a.text)
        "callcontact" -> callContact(a.text)
        "appsearch" -> appSearch(a.text)
        "playthis" -> play(a.text.take(100))
        "whatsapp" -> whatsapp(a.text)
        "navigate" -> navigate(a.text)
        "brightness" -> brightness(a.number, a.text)
        "ringer" -> ringer(a.text)
        "dnd" -> { go(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)); "Opening Do Not Disturb settings." }
        else -> null
    }

    /** Starts a timer. Samsung's clock takes none from other apps: then it sets an alarm, and gives its time. */
    private fun countdown(seconds: Int, label: String): String? {
        try {
            go(Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, seconds).putExtra(AlarmClock.EXTRA_MESSAGE, label.ifEmpty { null }).putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            return null
        } catch (e: ActivityNotFoundException) {
            val (hour, minute) = alarmFor(Calendar.getInstance(), seconds) ?: throw e
            go(Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, hour).putExtra(AlarmClock.EXTRA_MINUTES, minute)
                .putExtra(AlarmClock.EXTRA_MESSAGE, label.ifEmpty { null }).putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            return clock(hour, minute)
        }
    }

    private fun go(intent: Intent) {
        val flagged = intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            activity.startActivity(flagged)
        } catch (e: Exception) {
            val pilot = PilotService.on
            if (pilot != null) {
                pilot.startActivity(flagged)
            } else {
                throw e
            }
        }
    }

    /** Smart offline app launcher supporting English, Tamil script, Tanglish aliases, partial prefixes, and STT typos. */
    private fun open(name: String): String? {
        val pm = activity.packageManager
        val resolved = pm.queryIntentActivities(
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),
            0,
        )
        val apps = resolved.mapNotNull { info ->
            val pkg = info.activityInfo?.packageName ?: return@mapNotNull null
            val cls = info.activityInfo?.name ?: return@mapNotNull null
            val label = info.loadLabel(pm)?.toString()?.trim().orEmpty().ifBlank { pkg }
            InstalledApp(label = label, pkg = pkg, activityName = cls)
        }
        val match = AppMatcher.find(name, apps) ?: return null
        val launch = pm.getLaunchIntentForPackage(match.pkg)
            ?: Intent(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LAUNCHER)
                .setClassName(match.pkg, match.activityName)
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
        go(launch)
        return "Opening ${match.label}."
    }

    private fun key(code: Int) {
        audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, code))
        audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, code))
    }

    private fun volume(percent: Int): String {
        val most = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        audio.setStreamVolume(AudioManager.STREAM_MUSIC, (percent * most / 100.0).roundToInt().coerceAtLeast(if (percent > 0) 1 else 0), AudioManager.FLAG_SHOW_UI)
        return if (percent == 0) "Muted." else "Volume $percent percent."
    }

    private fun torch(on: Boolean): String {
        val cameras = activity.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val none = "This phone has no flashlight."
        return try {
            val id = cameras.cameraIdList.firstOrNull { cameras.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true } ?: return none
            cameras.setTorchMode(id, on)
            if (on) "Flashlight on." else "Flashlight off."
        } catch (_: Exception) {
            "The camera is busy, so I can't switch the flashlight."
        }
    }

    private fun battery(): String {
        val b = activity.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        return "Your battery is at ${b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)} percent${if (b.isCharging) ", and charging" else ""}."
    }

    /** Looks up a contact's phone number by display name (requires READ_CONTACTS). */
    private fun findContactPhone(name: String): Pair<String, String>? {
        val want = name.trim().lowercase()
        if (want.length < 2) return null
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return null
        return runCatching {
            val cols = arrayOf(
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER,
            )
            var partial: Pair<String, String>? = null
            activity.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                cols,
                null,
                null,
                null,
            )?.use { c ->
                while (c.moveToNext()) {
                    val display = c.getString(0)?.trim().orEmpty()
                    val num = c.getString(1)?.replace(Regex("[^\\d+]"), "").orEmpty()
                    if (display.isEmpty() || num.length < 6) continue
                    val low = display.lowercase()
                    if (low == want) return@runCatching display to num
                    if (partial == null && (low.startsWith(want) || low.contains(" $want") || low.contains(want))) {
                        partial = display to num
                    }
                }
            }
            partial
        }.getOrNull()
    }

    private fun callNumber(num: String, label: String? = null): String {
        val canCall = ContextCompat.checkSelfPermission(activity, Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED
        val action = if (canCall) Intent.ACTION_CALL else Intent.ACTION_DIAL
        go(Intent(action, Uri.fromParts("tel", num, null)))
        val who = label ?: num
        return if (canCall) "Calling $who." else "Dialing $who. Press call when ready."
    }

    private fun callContact(rawName: String): String? {
        val clean = rawName.trim()
        if (clean.length < 2) return null
        if (Regex("""\+?\d{3,15}""").matches(clean.replace(Regex("[\\s()-]"), ""))) {
            return callNumber(clean.replace(Regex("[^\\d+]"), ""))
        }
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            return "Allow Contacts permission in All Access Hub so I can call $clean by name."
        }
        val match = findContactPhone(clean) ?: return null
        return callNumber(match.second, match.first)
    }

    /** Instant deep-app search/launch for common apps (YouTube, Chrome, Play Store, Spotify, Amazon, Flipkart, Swiggy, Zomato, Maps). */
    private fun appSearch(payload: String): String? {
        val parts = payload.split("|", limit = 2)
        if (parts.size < 2) return null
        val app = parts[0].trim().lowercase()
        val query = parts[1].trim().take(160)
        if (query.isBlank()) return open(app)
        val enc = Uri.encode(query)
        return when (app) {
            "youtube" -> {
                val yt = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=$enc"))
                runCatching { go(Intent(yt).setPackage("com.google.android.youtube")) }.getOrElse { go(yt) }
                "Searching YouTube for $query."
            }
            "playstore" -> {
                try {
                    go(Intent(Intent.ACTION_VIEW, Uri.parse("market://search?q=$enc&c=apps")))
                } catch (_: ActivityNotFoundException) {
                    go(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/search?q=$enc&c=apps")))
                }
                "Searching Play Store for $query."
            }
            "chrome", "google" -> {
                go(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=$enc")))
                "Searching Google for $query."
            }
            "spotify" -> {
                try {
                    go(Intent(Intent.ACTION_VIEW, Uri.parse("spotify:search:$enc")))
                } catch (_: ActivityNotFoundException) {
                    go(Intent(Intent.ACTION_VIEW, Uri.parse("https://open.spotify.com/search/$enc")))
                }
                "Searching Spotify for $query."
            }
            "amazon" -> {
                go(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.amazon.in/s?k=$enc")))
                "Searching Amazon for $query."
            }
            "flipkart" -> {
                go(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.flipkart.com/search?q=$enc")))
                "Searching Flipkart for $query."
            }
            "swiggy" -> {
                go(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.swiggy.com/search?query=$enc")))
                "Searching Swiggy for $query."
            }
            "zomato" -> {
                go(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.zomato.com/search?q=$enc")))
                "Searching Zomato for $query."
            }
            "maps" -> navigate(query)
            else -> open(app)
        }
    }

    /** Opens WhatsApp pre-filled with a message (supports "number|message", "contactName|message", or plain "message"). */
    private fun whatsapp(payload: String): String {
        val parts = payload.split("|", limit = 2)
        val rawTarget = if (parts.size == 2) parts[0].trim() else ""
        val isPhone = rawTarget.isNotEmpty() && Regex("""\+?\d{7,15}""").matches(rawTarget)
        val contact = if (parts.size == 2 && !isPhone && rawTarget.isNotEmpty()) findContactPhone(rawTarget) else null
        val msg = (if (parts.size == 2) parts[1] else payload).trim().take(500)
        return try {
            if (isPhone || contact != null) {
                var digits = (if (isPhone) rawTarget else contact!!.second).replace(Regex("[^\\d]"), "")
                if (digits.length == 10) digits = "91$digits"
                val url = "https://wa.me/$digits?text=${Uri.encode(msg)}"
                go(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                val who = contact?.first ?: rawTarget
                "Opening WhatsApp chat with $who. Press send when ready."
            } else {
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, msg)
                    setPackage("com.whatsapp")
                }
                go(send)
                "Opening WhatsApp with your message. Pick the contact and press send."
            }
        } catch (_: ActivityNotFoundException) {
            go(Intent(Intent.ACTION_VIEW, Uri.parse("https://api.whatsapp.com/send?text=${Uri.encode(msg)}")))
            "Opening WhatsApp link."
        }
    }

    /** Launches Google Maps navigation to a destination, falling back to generic geo URI. */
    private fun navigate(place: String): String? {
        val dest = place.trim().take(120)
        if (dest.isBlank()) return null
        return try {
            go(Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=${Uri.encode(dest)}")).setPackage("com.google.android.apps.maps"))
            "Starting navigation to $dest."
        } catch (_: ActivityNotFoundException) {
            go(Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=${Uri.encode(dest)}")))
            "Opening maps for $dest."
        }
    }

    /** Smoothly adjusts app screen brightness without needing restricted system write permission. */
    private fun brightness(percent: Int, dir: String): String {
        val cur = activity.window.attributes.screenBrightness.let { if (it < 0f) 0.5f else it }
        val next = when {
            percent in 0..100 -> (percent / 100f).coerceIn(0.05f, 1f)
            dir == "up" -> (cur + 0.2f).coerceIn(0.05f, 1f)
            dir == "down" -> (cur - 0.2f).coerceIn(0.05f, 1f)
            else -> 0.5f
        }
        activity.runOnUiThread {
            val lp = activity.window.attributes
            lp.screenBrightness = next
            activity.window.attributes = lp
        }
        return "Screen brightness set to ${(next * 100).roundToInt()} percent."
    }

    /** Switches phone ringer between silent, vibrate, and normal safely. */
    private fun ringer(mode: String): String = try {
        when (mode) {
            "silent" -> { audio.ringerMode = AudioManager.RINGER_MODE_SILENT; "Phone set to silent mode." }
            "vibrate" -> { audio.ringerMode = AudioManager.RINGER_MODE_VIBRATE; "Phone set to vibrate mode." }
            else -> { audio.ringerMode = AudioManager.RINGER_MODE_NORMAL; "Ringer set to normal mode." }
        }
    } catch (_: SecurityException) {
        go(Intent(Settings.ACTION_SOUND_SETTINGS))
        "Opening sound settings so you can change silent mode."
    }

    /** Your music app plays it; without one that takes a search, YouTube shows it. */
    private fun play(what: String): String? {
        if (what.isBlank()) return null
        val ask = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).putExtra(SearchManager.QUERY, what).putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")
        return try {
            // With several music apps and no favourite, Android asks which one.
            val asks = activity.packageManager.resolveActivity(ask, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName == "android"
            go(ask)
            if (asks) "Pick the app that should play $what." else "Playing $what."
        } catch (_: ActivityNotFoundException) {
            go(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=${Uri.encode(what)}")))
            "Here is $what on YouTube."
        }
    }

    companion object {
        private val LOOKUPS = mapOf("web" to "https://html.duckduckgo.com/html/?q=", "news" to "https://news.google.com/rss/search?q=")
        private const val SILENT = "Nothing is playing."
        private val PAGES = mapOf(
            "main" to Settings.ACTION_SETTINGS, "wifi" to Settings.ACTION_WIFI_SETTINGS, "bluetooth" to Settings.ACTION_BLUETOOTH_SETTINGS,
            "display" to Settings.ACTION_DISPLAY_SETTINGS, "sound" to Settings.ACTION_SOUND_SETTINGS, "battery" to Intent.ACTION_POWER_USAGE_SUMMARY,
            "storage" to Settings.ACTION_INTERNAL_STORAGE_SETTINGS, "apps" to Settings.ACTION_APPLICATION_SETTINGS,
            "location" to Settings.ACTION_LOCATION_SOURCE_SETTINGS, "notifications" to "android.settings.ALL_APPS_NOTIFICATION_SETTINGS",
            "hotspot" to Settings.ACTION_WIRELESS_SETTINGS, "airplane" to Settings.ACTION_AIRPLANE_MODE_SETTINGS,
            "data" to Settings.ACTION_DATA_ROAMING_SETTINGS,
        )

        fun clock(h: Int, m: Int) = "${if (h % 12 == 0) 12 else h % 12}:${"%02d".format(m)} ${if (h < 12) "AM" else "PM"}"

        fun span(s: Int): String = listOf(s / 3600 to "hour", s / 60 % 60 to "minute", s % 60 to "second")
            .filter { it.first > 0 }.joinToString(" ") { "${it.first} ${it.second}${if (it.first == 1) "" else "s"}" }
    }
}

private val CLOCK = setOf("alarm", "timer", "remindat", "remindin")

/** The alarm that stands in for a timer: whole minutes, never early. Null when an alarm can't: under a minute, or a day away. */
internal fun alarmFor(now: Calendar, seconds: Int): Pair<Int, Int>? {
    if (seconds !in 60..86_000) return null
    val at = (now.clone() as Calendar).apply { add(Calendar.SECOND, seconds + 59) }
    return at.get(Calendar.HOUR_OF_DAY) to at.get(Calendar.MINUTE)
}

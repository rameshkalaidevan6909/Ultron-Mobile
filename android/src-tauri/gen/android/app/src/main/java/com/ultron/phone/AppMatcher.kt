package com.ultron.phone

import kotlin.math.abs
import kotlin.math.min

data class InstalledApp(
    val label: String,
    val pkg: String,
    val activityName: String = "",
)

/**
 * Pure JVM-testable app matcher for offline voice app launching ("open whatsapp", "யூடியூப் ஓபன் பண்ணு",
 * "play store open", "open insta", "open my files", etc.).
 * Still safely returns null for non-app phrases like "the door" or "the window".
 */
object AppMatcher {
    private data class Alias(
        val names: List<String>,
        val packages: List<String> = emptyList(),
    )

    private val ALIASES: Map<String, Alias> = mapOf(
        // Messaging & Social
        "whatsapp" to Alias(listOf("whatsapp", "whatsapp business"), listOf("com.whatsapp", "com.whatsapp.w4b")),
        "wa" to Alias(listOf("whatsapp"), listOf("com.whatsapp", "com.whatsapp.w4b")),
        "வாட்ஸ்அப்" to Alias(listOf("whatsapp"), listOf("com.whatsapp", "com.whatsapp.w4b")),
        "வாட்சப்" to Alias(listOf("whatsapp"), listOf("com.whatsapp", "com.whatsapp.w4b")),
        "instagram" to Alias(listOf("instagram"), listOf("com.instagram.android")),
        "insta" to Alias(listOf("instagram"), listOf("com.instagram.android")),
        "இன்ஸ்டாகிராம்" to Alias(listOf("instagram"), listOf("com.instagram.android")),
        "இன்ஸ்டா" to Alias(listOf("instagram"), listOf("com.instagram.android")),
        "facebook" to Alias(listOf("facebook", "facebook lite"), listOf("com.facebook.katana", "com.facebook.lite")),
        "fb" to Alias(listOf("facebook", "facebook lite"), listOf("com.facebook.katana", "com.facebook.lite")),
        "ஃபேஸ்புக்" to Alias(listOf("facebook"), listOf("com.facebook.katana", "com.facebook.lite")),
        "பேஸ்புக்" to Alias(listOf("facebook"), listOf("com.facebook.katana", "com.facebook.lite")),
        "telegram" to Alias(listOf("telegram"), listOf("org.telegram.messenger", "org.telegram.messenger.web")),
        "டெலிகிராம்" to Alias(listOf("telegram"), listOf("org.telegram.messenger")),
        "snapchat" to Alias(listOf("snapchat"), listOf("com.snapchat.android")),
        "ஸ்னாப்சாட்" to Alias(listOf("snapchat"), listOf("com.snapchat.android")),
        "twitter" to Alias(listOf("x", "twitter"), listOf("com.twitter.android")),
        "x" to Alias(listOf("x", "twitter"), listOf("com.twitter.android")),
        "ட்விட்டர்" to Alias(listOf("x", "twitter"), listOf("com.twitter.android")),

        // Video, Music & Streaming
        "youtube" to Alias(listOf("youtube"), listOf("com.google.android.youtube")),
        "yt" to Alias(listOf("youtube"), listOf("com.google.android.youtube")),
        "யூடியூப்" to Alias(listOf("youtube"), listOf("com.google.android.youtube")),
        "யூட்யூப்" to Alias(listOf("youtube"), listOf("com.google.android.youtube")),
        "youtubemusic" to Alias(listOf("yt music", "youtube music"), listOf("com.google.android.apps.youtube.music")),
        "ytmusic" to Alias(listOf("yt music", "youtube music"), listOf("com.google.android.apps.youtube.music")),
        "spotify" to Alias(listOf("spotify"), listOf("com.spotify.music")),
        "ஸ்பாடிஃபை" to Alias(listOf("spotify"), listOf("com.spotify.music")),
        "netflix" to Alias(listOf("netflix"), listOf("com.netflix.mediaclient")),
        "நெட்ஃபிளிக்ஸ்" to Alias(listOf("netflix"), listOf("com.netflix.mediaclient")),
        "hotstar" to Alias(listOf("jiohotstar", "disney+ hotstar", "hotstar"), listOf("in.startv.hotstar")),
        "jiohotstar" to Alias(listOf("jiohotstar", "hotstar"), listOf("in.startv.hotstar")),
        "ஹாட்ஸ்டார்" to Alias(listOf("jiohotstar", "hotstar"), listOf("in.startv.hotstar")),
        "primevideo" to Alias(listOf("prime video", "amazon prime video"), listOf("com.amazon.avod.thirdpartyclient")),

        // Google, Browser & Store
        "chrome" to Alias(listOf("chrome", "google chrome"), listOf("com.android.chrome")),
        "browser" to Alias(listOf("chrome", "samsung internet", "browser"), listOf("com.android.chrome", "com.sec.android.app.sbrowser")),
        "குரோம்" to Alias(listOf("chrome"), listOf("com.android.chrome")),
        "google" to Alias(listOf("google"), listOf("com.google.android.googlequicksearchbox")),
        "கூகுள்" to Alias(listOf("google"), listOf("com.google.android.googlequicksearchbox")),
        "maps" to Alias(listOf("maps", "google maps"), listOf("com.google.android.apps.maps")),
        "googlemaps" to Alias(listOf("maps", "google maps"), listOf("com.google.android.apps.maps")),
        "மேப்ஸ்" to Alias(listOf("maps", "google maps"), listOf("com.google.android.apps.maps")),
        "கூகுள்மேப்ஸ்" to Alias(listOf("maps", "google maps"), listOf("com.google.android.apps.maps")),
        "gmail" to Alias(listOf("gmail"), listOf("com.google.android.gm")),
        "mail" to Alias(listOf("gmail", "email"), listOf("com.google.android.gm")),
        "email" to Alias(listOf("gmail", "email"), listOf("com.google.android.gm")),
        "ஜிமெயில்" to Alias(listOf("gmail"), listOf("com.google.android.gm")),
        "playstore" to Alias(listOf("play store", "google play store"), listOf("com.android.vending")),
        "googleplay" to Alias(listOf("play store", "google play store"), listOf("com.android.vending")),
        "பிளேஸ்டோர்" to Alias(listOf("play store", "google play store"), listOf("com.android.vending")),
        "ப்ளேஸ்டோர்" to Alias(listOf("play store", "google play store"), listOf("com.android.vending")),

        // Payments, Shopping & Delivery (India)
        "gpay" to Alias(listOf("gpay", "google pay"), listOf("com.google.android.apps.nbu.paisa.user")),
        "googlepay" to Alias(listOf("gpay", "google pay"), listOf("com.google.android.apps.nbu.paisa.user")),
        "ஜிபே" to Alias(listOf("gpay", "google pay"), listOf("com.google.android.apps.nbu.paisa.user")),
        "கூகுள்பே" to Alias(listOf("gpay", "google pay"), listOf("com.google.android.apps.nbu.paisa.user")),
        "phonepe" to Alias(listOf("phonepe"), listOf("com.phonepe.app")),
        "phonepay" to Alias(listOf("phonepe"), listOf("com.phonepe.app")),
        "போன்பே" to Alias(listOf("phonepe"), listOf("com.phonepe.app")),
        "paytm" to Alias(listOf("paytm"), listOf("net.one97.paytm")),
        "பேடிஎம்" to Alias(listOf("paytm"), listOf("net.one97.paytm")),
        "amazon" to Alias(listOf("amazon", "amazon shopping"), listOf("in.amazon.mShop.android.shopping", "com.amazon.mShop.android.shopping")),
        "அமேசான்" to Alias(listOf("amazon"), listOf("in.amazon.mShop.android.shopping", "com.amazon.mShop.android.shopping")),
        "flipkart" to Alias(listOf("flipkart"), listOf("com.flipkart.android")),
        "ஃப்ளிப்கார்ட்" to Alias(listOf("flipkart"), listOf("com.flipkart.android")),
        "swiggy" to Alias(listOf("swiggy"), listOf("in.swiggy.android")),
        "ஸ்விக்கி" to Alias(listOf("swiggy"), listOf("in.swiggy.android")),
        "zomato" to Alias(listOf("zomato"), listOf("com.application.zomato")),
        "சொமேட்டோ" to Alias(listOf("zomato"), listOf("com.application.zomato")),
        "uber" to Alias(listOf("uber"), listOf("com.ubercab")),
        "ola" to Alias(listOf("ola"), listOf("com.olacabs.customer")),
        "rapido" to Alias(listOf("rapido"), listOf("com.rapido.passenger")),

        // Core System & Samsung Apps
        "camera" to Alias(listOf("camera", "கேமரா"), listOf("com.sec.android.app.camera", "com.android.camera", "com.google.android.GoogleCamera")),
        "கேமரா" to Alias(listOf("camera", "கேமரா"), listOf("com.sec.android.app.camera", "com.android.camera")),
        "gallery" to Alias(listOf("gallery", "photos", "கேலரி"), listOf("com.sec.android.gallery3d", "com.google.android.apps.photos")),
        "photos" to Alias(listOf("photos", "google photos", "gallery"), listOf("com.google.android.apps.photos", "com.sec.android.gallery3d")),
        "கேலரி" to Alias(listOf("gallery", "photos"), listOf("com.sec.android.gallery3d", "com.google.android.apps.photos")),
        "காலரி" to Alias(listOf("gallery", "photos"), listOf("com.sec.android.gallery3d", "com.google.android.apps.photos")),
        "calculator" to Alias(listOf("calculator", "கால்குலேட்டர்"), listOf("com.sec.android.app.popupcalculator", "com.google.android.calculator")),
        "calc" to Alias(listOf("calculator"), listOf("com.sec.android.app.popupcalculator", "com.google.android.calculator")),
        "கால்குலேட்டர்" to Alias(listOf("calculator"), listOf("com.sec.android.app.popupcalculator", "com.google.android.calculator")),
        "files" to Alias(listOf("my files", "files", "file manager"), listOf("com.sec.android.app.myfiles", "com.google.android.apps.nbu.files")),
        "myfiles" to Alias(listOf("my files", "files"), listOf("com.sec.android.app.myfiles", "com.google.android.apps.nbu.files")),
        "filemanager" to Alias(listOf("my files", "files", "file manager"), listOf("com.sec.android.app.myfiles", "com.google.android.apps.nbu.files")),
        "ஃபைல்ஸ்" to Alias(listOf("my files", "files"), listOf("com.sec.android.app.myfiles", "com.google.android.apps.nbu.files")),
        "settings" to Alias(listOf("settings", "அமைப்புகள்"), listOf("com.android.settings")),
        "செட்டிங்ஸ்" to Alias(listOf("settings", "அமைப்புகள்"), listOf("com.android.settings")),
        "அமைப்புகள்" to Alias(listOf("settings", "அமைப்புகள்"), listOf("com.android.settings")),
        "phone" to Alias(listOf("phone", "dialer", "தொலைபேசி"), listOf("com.samsung.android.dialer", "com.google.android.dialer", "com.android.dialer")),
        "dialer" to Alias(listOf("phone", "dialer"), listOf("com.samsung.android.dialer", "com.google.android.dialer")),
        "போன்" to Alias(listOf("phone", "dialer"), listOf("com.samsung.android.dialer", "com.google.android.dialer")),
        "contacts" to Alias(listOf("contacts", "தொடர்புகள்"), listOf("com.samsung.android.app.contacts", "com.google.android.contacts")),
        "கான்டாக்ட்ஸ்" to Alias(listOf("contacts"), listOf("com.samsung.android.app.contacts", "com.google.android.contacts")),
        "messages" to Alias(listOf("messages", "messaging", "sms"), listOf("com.google.android.apps.messaging", "com.samsung.android.messaging")),
        "sms" to Alias(listOf("messages", "messaging"), listOf("com.google.android.apps.messaging", "com.samsung.android.messaging")),
        "மெசேஜ்" to Alias(listOf("messages"), listOf("com.google.android.apps.messaging", "com.samsung.android.messaging")),
        "மெசேஜஸ்" to Alias(listOf("messages"), listOf("com.google.android.apps.messaging", "com.samsung.android.messaging")),
        "clock" to Alias(listOf("clock", "alarm"), listOf("com.sec.android.app.clockpackage", "com.google.android.deskclock")),
        "கிளாக்" to Alias(listOf("clock"), listOf("com.sec.android.app.clockpackage", "com.google.android.deskclock")),
        "calendar" to Alias(listOf("calendar"), listOf("com.samsung.android.calendar", "com.google.android.calendar")),
        "காலெண்டர்" to Alias(listOf("calendar"), listOf("com.samsung.android.calendar", "com.google.android.calendar")),
        "notes" to Alias(listOf("samsung notes", "notes", "keep notes"), listOf("com.samsung.android.app.notes", "com.google.android.keep")),
        "நோட்ஸ்" to Alias(listOf("samsung notes", "notes", "keep notes"), listOf("com.samsung.android.app.notes", "com.google.android.keep")),
    )

    private fun compact(s: String): String =
        s.lowercase().replace(Regex("[\\s._\\-'&+/:()]+"), "")

    private fun cleanQuery(raw: String): String {
        var q = raw.trim().lowercase()
        q = q.replace(Regex("^(?:the|my|app|an|a)\\s+"), "")
        q = q.replace(Regex("\\s+(?:app|application|ஆப்|அப்ளிகேஷன்|ah|a)$"), "")
        q = q.replace(Regex("(?:ஐ|ல|ல்|க்கு)$"), "")
        return q.trim()
    }

    fun find(rawName: String, apps: List<InstalledApp>): InstalledApp? {
        val want = cleanQuery(rawName)
        if (want.isEmpty()) return null
        val cWant = compact(want)
        if (cWant.isEmpty()) return null
        // Allow single-letter "x" only via explicit alias
        if (cWant.length < 2 && cWant !in ALIASES) return null

        // Tier 1: Exact label or exact compact label ("whats app" -> "WhatsApp")
        apps.firstOrNull { it.label.trim().lowercase() == want }?.let { return it }
        apps.firstOrNull { compact(it.label) == cWant }?.let { return it }

        // Tier 2: Known Tamil / Tanglish / English alias by package ID or canonical name
        val alias = ALIASES[cWant] ?: ALIASES[want]
        if (alias != null) {
            for (pkg in alias.packages) {
                apps.firstOrNull { it.pkg.equals(pkg, ignoreCase = true) }?.let { return it }
            }
            for (alt in alias.names) {
                val cAlt = compact(alt)
                apps.firstOrNull { it.label.trim().lowercase() == alt || compact(it.label) == cAlt }?.let { return it }
            }
            for (alt in alias.names) {
                apps.filter { it.label.trim().lowercase().contains(alt) }.minByOrNull { it.label.length }?.let { return it }
            }
        }

        // Tier 3: Word-level match ("play store" -> "Google Play Store", "files" -> "My Files", "notes" -> "Samsung Notes")
        apps.filter { app ->
            val low = app.label.trim().lowercase()
            low.startsWith("$want ") || low.endsWith(" $want") || low.contains(" $want ")
        }.minByOrNull { it.label.length }?.let { return it }

        // Tier 4: Compact prefix match when user says shorthand ("insta" -> "Instagram", "calc" -> "Calculator")
        if (cWant.length >= 4) {
            apps.filter { compact(it.label).startsWith(cWant) }
                .minByOrNull { it.label.length }
                ?.let { return it }
        }

        // Tier 5: Fuzzy STT typo tolerance ("watsapp" -> "WhatsApp", "youtoob" -> "YouTube")
        if (cWant.length >= 5) {
            val maxDist = if (cWant.length >= 7) 2 else 1
            var best: InstalledApp? = null
            var bestDist = maxDist + 1
            for (app in apps) {
                val cLabel = compact(app.label)
                if (abs(cLabel.length - cWant.length) > maxDist) continue
                val d = levenshtein(cWant, cLabel)
                if (d < bestDist) {
                    bestDist = d
                    best = app
                }
            }
            if (best != null) return best
        }

        return null
    }

    private fun levenshtein(a: String, b: String): Int {
        if (a == b) return 0
        if (a.isEmpty()) return b.length
        if (b.isEmpty()) return a.length
        var prev = IntArray(b.length + 1) { it }
        var cur = IntArray(b.length + 1)
        for (i in 1..a.length) {
            cur[0] = i
            val ca = a[i - 1]
            for (j in 1..b.length) {
                val cost = if (ca == b[j - 1]) 0 else 1
                cur[j] = min(min(cur[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost)
            }
            val tmp = prev
            prev = cur
            cur = tmp
        }
        return prev[b.length]
    }
}

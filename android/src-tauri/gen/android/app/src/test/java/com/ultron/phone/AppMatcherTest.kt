package com.ultron.phone

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AppMatcherTest {
    private val sampleApps = listOf(
        InstalledApp("WhatsApp", "com.whatsapp"),
        InstalledApp("YouTube", "com.google.android.youtube"),
        InstalledApp("Instagram", "com.instagram.android"),
        InstalledApp("Google Play Store", "com.android.vending"),
        InstalledApp("Maps", "com.google.android.apps.maps"),
        InstalledApp("My Files", "com.sec.android.app.myfiles"),
        InstalledApp("Calculator", "com.sec.android.app.popupcalculator"),
        InstalledApp("GPay", "com.google.android.apps.nbu.paisa.user"),
        InstalledApp("Chrome", "com.android.chrome"),
        InstalledApp("Samsung Notes", "com.samsung.android.app.notes"),
    )

    @Test
    fun matchesExactCompactAliasesAndTamilNames() {
        assertEquals("com.whatsapp", AppMatcher.find("whats app", sampleApps)?.pkg)
        assertEquals("com.whatsapp", AppMatcher.find("வாட்ஸ்அப்", sampleApps)?.pkg)
        assertEquals("com.google.android.youtube", AppMatcher.find("you tube", sampleApps)?.pkg)
        assertEquals("com.google.android.youtube", AppMatcher.find("யூடியூப்", sampleApps)?.pkg)
        assertEquals("com.instagram.android", AppMatcher.find("insta", sampleApps)?.pkg)
        assertEquals("com.instagram.android", AppMatcher.find("இன்ஸ்டாகிராம்", sampleApps)?.pkg)
        assertEquals("com.android.vending", AppMatcher.find("play store", sampleApps)?.pkg)
        assertEquals("com.google.android.apps.maps", AppMatcher.find("google maps", sampleApps)?.pkg)
        assertEquals("com.sec.android.app.myfiles", AppMatcher.find("files", sampleApps)?.pkg)
        assertEquals("com.google.android.apps.nbu.paisa.user", AppMatcher.find("google pay", sampleApps)?.pkg)
        assertEquals("com.sec.android.app.popupcalculator", AppMatcher.find("calc", sampleApps)?.pkg)
        assertEquals("com.samsung.android.app.notes", AppMatcher.find("notes", sampleApps)?.pkg)
    }

    @Test
    fun matchesTyposAndStripsAppSuffixes() {
        assertEquals("com.whatsapp", AppMatcher.find("watsapp app", sampleApps)?.pkg)
        assertEquals("com.google.android.youtube", AppMatcher.find("app youtube", sampleApps)?.pkg)
        assertEquals("com.instagram.android", AppMatcher.find("instgram", sampleApps)?.pkg)
    }

    @Test
    fun rejectsNonAppPhrases() {
        assertNull(AppMatcher.find("the door", sampleApps))
        assertNull(AppMatcher.find("window", sampleApps))
        assertNull(AppMatcher.find("a", sampleApps))
    }
}

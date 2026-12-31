package com.ultron.phone

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class VoiceRulesTest {
    private fun v(name: String, lang: String, country: String, network: Boolean = false) = VoiceInfo(name, lang, country, 400, network)
    private val phone = listOf(
        v("en-in-x-ena-local", "eng", "IND"), v("en-in-x-ene-network", "eng", "IND", true), v("en-in-x-end-local", "eng", "IND"),
        v("en-gb-x-gbb-local", "eng", "GBR"), v("en-US-language", "eng", "USA"), v("hi-in-x-hia-local", "hin", "IND"), v("hi-in-x-hid-local", "hin", "IND"),
        v("ta-in-x-tac-local", "tam", "IND"), v("ta-in-x-tad-local", "tam", "IND"),
    )

    @Test fun picksTheSexYouChose() {
        assertEquals("en-in-x-end-local", VoiceRules.pick(phone, "eng", "IND", true)?.name)
        assertEquals("en-in-x-ena-local", VoiceRules.pick(phone, "eng", "IND", false)?.name)
        assertEquals("hi-in-x-hid-local", VoiceRules.pick(phone, "hin", "IND", true)?.name)
        assertEquals("ta-in-x-tad-local", VoiceRules.pick(phone, "tam", "IND", true)?.name)
        assertEquals("ta-in-x-tac-local", VoiceRules.pick(phone, "tam", "IND", false)?.name)
    }

    @Test fun anotherCountryBeforeTheWrongSex() =
        assertEquals("en-gb-x-gbb-local", VoiceRules.pick(phone.filter { "en-in" !in it.name }, "eng", "IND", true)?.name)

    @Test fun onlineUntilTheOfflineOneIsDownloaded() {
        val fresh = listOf(v("en-in-x-end-local", "eng", "IND").copy(installed = false), v("en-in-x-end-network", "eng", "IND", true).copy(installed = false))
        assertEquals("en-in-x-end-network", VoiceRules.pick(fresh, "eng", "IND", true)?.name)
        assertNull(VoiceRules.pick(fresh.take(1), "eng", "IND", true))
    }

    @Test fun neverAnotherLanguage() = assertNull(VoiceRules.pick(phone, "por", "BRA", true))

    @Test fun namesOfOtherMakers() {
        assertEquals(true, VoiceRules.isMale("en-IN-SMTm00"))
        assertEquals(false, VoiceRules.isMale("en-IN-SMTf00"))
        assertEquals(false, VoiceRules.isMale("English Female 1"))
        assertNull(VoiceRules.isMale("en-US-language"))
    }

    @Test fun picksWakeWordHypothesisOverMishearing() {
        assertEquals(
            "Ultron open YouTube",
            VoiceRules.pickBestTranscript(listOf("all train open YouTube", "ultra open YouTube", "Ultron open YouTube")),
        )
        assertEquals(
            "அல்ட்ரான் யூடியூப் ஓபன் பண்ணு",
            VoiceRules.pickBestTranscript(listOf("ஆல்ட்ரான் யூடியூப் ஓபன் பண்ணு", "அல்ட்ரான் யூடியூப் ஓபன் பண்ணு")),
        )
        assertEquals(
            "ultra open whatsapp",
            VoiceRules.pickBestTranscript(listOf("all turn open whatsapp", "ultra open whatsapp")),
        )
        assertEquals(
            "open settings",
            VoiceRules.pickBestTranscript(listOf("open settings", "open setting")),
        )
        assertEquals("fallback text", VoiceRules.pickBestTranscript(emptyList(), " fallback text "))
    }

    @Test fun detectsEnglishAndTamilWakeWords() {
        assertEquals(true, VoiceRules.hasWakeWord("Hey Ultron"))
        assertEquals(true, VoiceRules.hasWakeWord("அல்ட்ரான்"))
        assertEquals(true, VoiceRules.hasWakeWord("ஹேய் அல்ட்ரா ஓபன் பண்ணு"))
        assertEquals(false, VoiceRules.hasWakeWord("open youtube now"))
    }
}


package com.ultron.phone

/** One voice of the phone's text-to-speech, without Android types, so a plain test can check the choice. */
data class VoiceInfo(val name: String, val lang: String, val country: String, val quality: Int, val network: Boolean, val installed: Boolean = true)

/** Which voice speaks. Android doesn't say whether a voice is male, so its name has to tell. */
object VoiceRules {
    // Google's voices are named like "en-in-x-end-local"; the three letters are the speaker.
    private val MALE = setOf("end", "ene", "gbb", "gbd", "rjs", "iol", "iom", "tpd", "hid", "hie", "ptd", "tad")
    private val FEMALE = setOf("ena", "enc", "gba", "gbc", "gbg", "fis", "sfg", "iob", "iog", "tpc", "tpf", "hia", "hic", "cfn", "afs", "pte", "tac")

    /** true = male, false = female, null = the name doesn't say. */
    fun isMale(name: String): Boolean? {
        val n = name.lowercase()
        val who = Regex("-x-([a-z]{3})").find(n)?.groupValues?.get(1)
        return when {
            who in MALE -> true
            who in FEMALE -> false
            Regex("female|smtf\\d").containsMatchIn(n) -> false // Samsung: en-IN-SMTf00, en-IN-SMTm00
            Regex("male|smtm\\d").containsMatchIn(n) -> true
            else -> null
        }
    }

    /**
     * The best voice of that language and sex: the same country first, then offline, then quality.
     * An offline voice still to be downloaded stays silent; its online twin speaks meanwhile.
     */
    fun pick(voices: List<VoiceInfo>, lang: String, country: String, male: Boolean): VoiceInfo? =
        voices.filter { it.lang == lang && isMale(it.name) == male && (it.installed || it.network) }
            .sortedBy { it.name }
            .maxWithOrNull(compareBy({ it.country == country }, { !it.network }, { it.quality }))

    private val EXACT_WAKE = Regex(
        "(?:^|[\\s,.:;!?\"'\\-])(?:ultron'?s?|அல்ட்ரான்)(?=$|[\\s,.:;!?\"'\\-])",
        RegexOption.IGNORE_CASE,
    )

    private val FUZZY_WAKE = Regex(
        "(?:^|[\\s,.:;!?\"'\\-])(?:ultran|ultro|altron'?s?|altran|all\\s*tron|ul\\s*tron|ultra\\s*on|ultra|eltron|oltron|utron|voltron|அல்ட்ரா|ஆல்ட்ரான்|அல்ட்ரோன்|உல்ட்ரான்|அல்டிரான்|எல்ட்ரான்)(?=$|[\\s,.:;!?\"'\\-])",
        RegexOption.IGNORE_CASE,
    )

    fun hasWakeWord(text: String): Boolean {
        val t = text.trim()
        return t.isNotEmpty() && (EXACT_WAKE.containsMatchIn(t) || FUZZY_WAKE.containsMatchIn(t))
    }

    /**
     * Android SpeechRecognizer returns up to 5 ranked hypotheses. When #1 mishears
     * "Ultron" as "ultra" or "all train", hypothesis #2-#5 often has the exact wake word.
     * Prefer exact "Ultron"/"அல்ட்ரான்", then fuzzy Ultron match, else top hypothesis or fallback.
     */
    fun pickBestTranscript(candidates: List<String>?, fallback: String = ""): String {
        val cleaned = candidates.orEmpty().map { it.trim() }.filter { it.isNotEmpty() }
        if (cleaned.isEmpty()) return fallback.trim()
        return cleaned.firstOrNull { EXACT_WAKE.containsMatchIn(it) }
            ?: cleaned.firstOrNull { FUZZY_WAKE.containsMatchIn(it) }
            ?: cleaned.first()
    }
}


/**
 * Phonetic + multilingual (English / Indian-English / Tanglish / Tamil) wake-word
 * matching for Ultron.
 *
 * Android's SpeechRecognizer in en-IN / ta-IN frequently transcribes "Ultron" as
 * "ultra", "altron", "ultran", "eltron", "oltron", "all tron", "electron", or Tamil
 * script ("அல்ட்ரான்", "அல்ட்ரா", "ஆல்ட்ரான்", "அல்ட்ரோன்", "உல்ட்ரான்").
 * Never use ASCII \b around Tamil Unicode tokens — JS \b only matches [A-Za-z0-9_].
 */

const PREFIX_WORDS =
  '(?:(?:hey|hi|ok|okay|yo|hello|oye|dai|dei|ஹேய்|ஹே|ஓகே|ஹலோ|டேய்)[\\s,.:;!?\\-\'"]+)?';

const LATIN_CORE =
  '(?:ultron[\'’]?s?|ultran|ultro|ultrom|ultronix|altron[\'’]?s?|altran|altrone|all\\s*tron|ul\\s*tron|ultra\\s*on|ultra|eltron|oltron|iltron|utron|voltron|alt\\s*wrong|all\\s*train|all\\s*turn)';

const TAMIL_CORE =
  '(?:அல்ட்ரான்|அல்ட்ரா|ஆல்ட்ரான்|அல்ட்ரோன்|உல்ட்ரான்|அல்டிரான்|எல்ட்ரான்|அல்ரான்)';

// "electron" is a common noisy-mic mishearing of "Ultron", so match it when it starts
// the utterance (optionally after hey/ok/hi) to avoid false triggers mid-sentence.
const START_ONLY_ELECTRON = new RegExp(
  `^[\\s,.:;!?'"“”‘’\\-]*${PREFIX_WORDS}electron(?=$|[\\s,.:;!?'"“”‘’\\-])`,
  'i',
);

const WAKE_RE = new RegExp(
  `(?:^|[\\s,.:;!?'"“”‘’\\-])(${PREFIX_WORDS}(?:${LATIN_CORE}|${TAMIL_CORE}))(?=$|[\\s,.:;!?'"“”‘’\\-])`,
  'i',
);

const STRIP_TRAILING = /^[\s,.:;!?'"“”‘’\-]+/;

export type WakeMatch = {
  matched: boolean;
  /** Remaining command after the wake word (empty when user only called Ultron). */
  command: string;
  /** True when the user only said the wake word (e.g. "Ultron", "Hey Ultron", "அல்ட்ரான்"). */
  bare: boolean;
};

/** Fast check used on partial live captions to pulse the orb the moment "Ultron" is heard. */
export function hasWakeWord(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;
  return WAKE_RE.test(text) || START_ONLY_ELECTRON.test(text);
}

/**
 * Match and strip the Ultron wake phrase from an utterance.
 * - "Ultron" / "Hey Ultron" / "அல்ட்ரான்" -> { matched: true, command: "", bare: true }
 * - "Ultron open YouTube" -> { matched: true, command: "open YouTube", bare: false }
 * - "ultra open whatsapp" -> { matched: true, command: "open whatsapp", bare: false }
 * - "அல்ட்ரான் யூடியூப் ஓபன் பண்ணு" -> { matched: true, command: "யூடியூப் ஓபன் பண்ணு", bare: false }
 */
export function matchWakeWord(raw: string): WakeMatch {
  const text = raw.trim();
  if (!text) return { matched: false, command: '', bare: false };

  const main = WAKE_RE.exec(text);
  if (main) {
    const endIdx = main.index + main[0].length;
    const after = text.slice(endIdx).replace(STRIP_TRAILING, '').trim();
    return { matched: true, command: after, bare: after.length === 0 };
  }

  const elec = START_ONLY_ELECTRON.exec(text);
  if (elec) {
    const after = text.slice(elec[0].length).replace(STRIP_TRAILING, '').trim();
    return { matched: true, command: after, bare: after.length === 0 };
  }

  return { matched: false, command: text, bare: false };
}

/** Short, crisp local wake acknowledgement when the user calls bare "Ultron". */
export function wakeAck(lang: string): string {
  return /^ta\b/i.test(lang) ? 'சொல்லுங்க' : 'Yes?';
}

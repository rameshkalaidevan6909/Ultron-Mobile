/**
 * Ultron Mobile v1.4.0 — Autonomous Auto-Pilot engine, natural language router (EN + Tamil/Tanglish),
 * and ready-to-run futuristic mission templates.
 */

export type AutoPilotIntent =
  | { type: 'on' }
  | { type: 'off' }
  | { type: 'open' }
  | { type: 'run'; task: string };

export type MissionPreset = {
  id: string;
  title: string;
  tag: string;
  prompt: string;
};

export const AUTO_PILOT_PRESETS: MissionPreset[] = [
  {
    id: 'yt-play',
    title: 'YouTube Search & Play',
    tag: 'MEDIA',
    prompt: 'Open YouTube, search for trending Tamil songs, and play the first video',
  },
  {
    id: 'calc-solve',
    title: 'Calculator Auto-Solve',
    tag: 'UTILITY',
    prompt: 'Open the calculator and calculate 256 times 18',
  },
  {
    id: 'chrome-news',
    title: 'Chrome Tech Brief',
    tag: 'WEB',
    prompt: 'Open Chrome and search for latest AI technology news today',
  },
  {
    id: 'wa-open',
    title: 'WhatsApp Unread Check',
    tag: 'SOCIAL',
    prompt: 'Open WhatsApp and show me my latest unread messages',
  },
  {
    id: 'maps-nearby',
    title: 'Maps Nearby Cafes',
    tag: 'NAV',
    prompt: 'Open Google Maps and search for best cafes near me',
  },
  {
    id: 'playstore-up',
    title: 'Play Store Updates',
    tag: 'SYSTEM',
    prompt: 'Open Play Store and go to Manage apps and device to check updates',
  },
];

/** Recognizes direct Auto-Pilot control or prefixed commands in English & Tamil/Tanglish. */
export function parseAutoPilotIntent(raw: string): AutoPilotIntent | null {
  const t = raw.trim().replace(/[?!.,]+$/g, '');
  if (!t) return null;

  if (/^(?:turn on |enable |start |activate )?auto[- ]?pilot(?: mode)?(?: on)?$|^auto[- ]?pilot (?:on pannu|on pannunga|start pannu|podu)$|^ஆட்டோ ?பைலட் (?:ஆன் பண்ணு|ஆன்)$/i.test(t)) {
    return { type: 'on' };
  }
  if (/^(?:turn off |disable |stop |deactivate |exit )?auto[- ]?pilot(?: mode)?(?: off)?$|^auto[- ]?pilot (?:off pannu|stop pannu|niruthu)$|^ஆட்டோ ?பைலட் (?:ஆஃப் பண்ணு|நிறுத்து)$/i.test(t)) {
    return { type: 'off' };
  }
  if (/^(?:open |show |launch )?auto[- ]?pilot(?: deck| panel| menu| center| dashboard)?$|^auto[- ]?pilot (?:open pannu|thira|kaattu)$/i.test(t)) {
    return { type: 'open' };
  }
  const runMatch = t.match(/^auto[- ]?pilot[:,\s]+(.{4,260})$/i);
  if (runMatch) {
    return { type: 'run', task: runMatch[1].trim() };
  }
  return null;
}

const APP_NAMES =
  '(?:youtube|yt|whatsapp|wa|instagram|insta|chrome|google|browser|gmail|maps|google maps|spotify|swiggy|zomato|amazon|flipkart|uber|ola|rapido|gpay|google pay|phonepe|paytm|telegram|x|twitter|facebook|fb|snapchat|calculator|clock|calendar|settings|play ?store|contacts|messages|camera|gallery|photos|notes|files|my files|netflix|hotstar|jiohotstar|வாட்ஸ்அப்|யூடியூப்|இன்ஸ்டாகிராம்|குரோம்|மேப்ஸ்|பிளே ஸ்டோர்|அமேசான்|ஸ்விக்கி|சொமேட்டோ|ஸ்பாடிஃபை|செட்டிங்ஸ்)';

/**
 * When Auto-Pilot mode is ON, detects interactive phone tasks automatically (English + Tamil/Tanglish)
 * so Ultron drives the phone hands-free without the user manually toggling Pilot per prompt.
 * Plain knowledge questions ("what is AI?", "translate this") return false and go to normal AI chat.
 */
export function looksLikePhoneTask(raw: string): boolean {
  const t = raw.trim();
  if (t.length < 5) return false;

  // Never hijack pure knowledge / translation / explanation questions
  if (/^(?:what|who|why|when|where|how (?:does|do|is|are|did|to)|explain|define|translate|summarize|tell me (?:about|a joke)|write (?:a |an )?(?:poem|story|essay|code))\b/i.test(t) && !new RegExp(`\\b(?:on|in|open|launch)\\s+${APP_NAMES}\\b`, 'i').test(t)) {
    return false;
  }

  // Explicit multi-step app workflow: "open X and ...", "go to X and ..."
  if (/\b(?:open|launch|go to)\s+[\p{L}\p{N} .'-]{2,28}\s+(?:and|then)\s+\S+/iu.test(t)) return true;

  // Tanglish & Tamil multi-step app workflows ("X open panni ...", "X thiranthu ...", "... senju kudu")
  if (/\b(?:open panni|thiranthu|poyi|poi|senju kudu|seithu kudu|panni kudu)\b/i.test(t)) return true;
  if (/(?:திறந்து|போய்|ஓபன் பண்ணி|செஞ்சு குடு|செய்து கொடு)/u.test(t)) return true;
  if (
    new RegExp(
      `(?:${APP_NAMES})(?:-?la|-?il| la|ல|ல்|க்கு)?\\b.*(?:search|thed|thedu|anuppu|send|play|podu|check|paaru|kaattu|order|book|call|message|download|install|open|pannu|sei|அனுப்பு|தேடு|போடு|திற|பார்|காட்டு)`,
      'iu',
    ).test(t)
  ) {
    return true;
  }

  // Interactive actions inside known apps: "search X on YouTube", "message Mom on WhatsApp", "order pizza on Swiggy"
  if (
    new RegExp(
      `\\b(?:search|find|play|send|message|reply|order|book|download|install|scroll|tap|click|check|post|like|follow|text|watch|show)\\b.+\\b(?:on|in|using|via|from)\\s+${APP_NAMES}\\b`,
      'iu',
    ).test(t)
  ) {
    return true;
  }
  if (
    new RegExp(
      `\\b(?:on|in)\\s+${APP_NAMES}\\b.+\\b(?:search|find|play|send|message|order|book|download|install|scroll|tap|click|check|post|like|watch|show)\\b`,
      'iu',
    ).test(t)
  ) {
    return true;
  }

  // Device quick settings & messaging/calling workflows in Tamil/Tanglish/English
  if (/\b(?:wifi|wi-fi|bluetooth|hotspot|airplane|flight mode|mobile data|dark mode|location|gps)\s+(?:on|off|enable|disable|turn on|turn off|on pannu|off pannu|podu)\b/i.test(t)) {
    return true;
  }
  if (/\b(?:turn on|turn off|enable|disable|switch on|switch off)\s+(?:wifi|wi-fi|bluetooth|hotspot|airplane mode|mobile data|dark mode|location)\b/i.test(t)) {
    return true;
  }

  // Broad imperative phone/app actions when Auto-Pilot is ON:
  // "open <anything>", "message <someone>", "check my <app/inbox/messages>", "take a photo/screenshot",
  // "download/install <app>", "order/book <thing>", "<anything> pannu / podu / anuppu / thedu / kaattu / paaru / edu"
  if (/^(?:open|launch|start|close|exit|check my|show my|read my|send a|message|text|dm|call|dial|order|book|download|install|uninstall|take a (?:photo|picture|selfie|screenshot)|record a video|post|upload|clear|delete)\s+\S+/i.test(t)) {
    return true;
  }
  if (/\b(?:open|launch|play|search|send|message|order|book|download|install|check|show|scroll|tap|click|call|screenshot|photo|selfie)\b/i.test(t) && /\b(?:app|phone|screen|chat|inbox|message|notification|reel|video|song|photo|picture|status|story|contact|browser|website|link)\b/i.test(t)) {
    return true;
  }
  if (/\b(?:anuppu|anuppunga|thedu|paaru|kaattu|download pannu|install pannu|order pannu|book pannu|call pannu|message pannu|send pannu|screenshot edu|photo edu|selfie edu)\b/i.test(t)) {
    return true;
  }

  // Direct UI interaction phrasing (English + Tamil/Tanglish): "tap the search bar", "scroll down", "go back"
  if (/^(?:tap|click|scroll|swipe|type|press|go back|go home|back po|scroll pannu|click pannu|tap pannu|கீழே ஸ்க்ரோல்|மேலே ஸ்க்ரோல்|க்ளிக் பண்ணு)\b/iu.test(t)) {
    return true;
  }

  return false;
}

export type QuickFallbackCommand = { action: string; text: string };

/**
 * Zero-AI-key instant fallback when the user triggers an Auto-Pilot task before adding a cloud AI key.
 * Maps everyday Tamil/Tanglish/English requests straight to native Android deep intents (YouTube, Play Store,
 * Chrome, Amazon, Flipkart, Swiggy, Zomato, Spotify, Maps, WhatsApp contact, Contact call, Settings, or open app).
 */
export function parseQuickAppFallback(raw: string): QuickFallbackCommand | null {
  const t = raw.trim().replace(/[?!.]+$/g, '');
  if (!t) return null;

  // 1. Contact call: "Amma ku call pannu" / "call Amma"
  const callTa = t.match(/^([\p{L}\p{N} .'-]{2,35}?)(?:-?ku|\s+ku|க்கு)?\s+(?:call|phone|கால்|போன்)\s*(?:pannu|pannunga|podu|பண்ணு|போடு)$/iu);
  if (callTa) return { action: 'callcontact', text: callTa[1].trim() };

  // 2. WhatsApp to contact: "Amma ku WhatsApp la hi anuppu" / "WhatsApp la Amma ku hi anuppu" / "message Ravi on WhatsApp hi"
  const wa1 = t.match(/^([\p{L}\p{N} .'-]{2,35}?)(?:-?ku|\s+ku|க்கு)\s+(?:whatsapp|வாட்ஸ்அப்)(?:-?la|\s+la|ல)?\s+(.{1,240}?)(?:\s+(?:anuppu|anuppunga|send pannu|send|அனுப்பு))?$/iu);
  if (wa1) return { action: 'whatsapp', text: `${wa1[1].trim()}|${wa1[2].trim()}` };
  const wa2 = t.match(/^(?:open\s+)?(?:whatsapp|வாட்ஸ்அப்)(?:\s+(?:open\s+panni|and|la|ல))?\s+([\p{L}\p{N} .'-]{2,35}?)(?:-?ku|\s+ku|க்கு)\s+(.{1,240}?)(?:\s+(?:anuppu|anuppunga|send pannu|send|அனுப்பு))?$/iu);
  if (wa2) return { action: 'whatsapp', text: `${wa2[1].trim()}|${wa2[2].trim()}` };

  // 3. System quick settings toggles
  const sysMap: [RegExp, string][] = [
    [/\b(?:wifi|wi-fi)\b/i, 'wifi'],
    [/\bbluetooth\b/i, 'bluetooth'],
    [/\b(?:hotspot|tethering)\b/i, 'hotspot'],
    [/\b(?:airplane|flight)\s*mode\b/i, 'airplane'],
    [/\b(?:mobile\s+data)\b/i, 'data'],
    [/\b(?:dark\s+mode|display)\b/i, 'display'],
    [/\b(?:location|gps)\b/i, 'location'],
  ];
  if (/\b(?:on|off|enable|disable|turn|switch|pannu|podu|settings)\b/i.test(t)) {
    for (const [re, page] of sysMap) {
      if (re.test(t)) return { action: 'settings', text: page };
    }
  }

  // 4. Deep-app search: "<app> la <query> ..." or "open <app> and search/play/order/download <query>"
  const appAliases: [RegExp, string][] = [
    [/^(?:youtube|yt|யூடியூப்)$/i, 'youtube'],
    [/^(?:play\s*store|google\s*play|பிளே\s*ஸ்டோர்)$/i, 'playstore'],
    [/^(?:chrome|google|browser|குரோம்)$/i, 'chrome'],
    [/^(?:spotify|ஸ்பாடிஃபை)$/i, 'spotify'],
    [/^(?:amazon|அமேசான்)$/i, 'amazon'],
    [/^(?:flipkart|ஃப்ளிப்கார்ட்)$/i, 'flipkart'],
    [/^(?:swiggy|ஸ்விக்கி)$/i, 'swiggy'],
    [/^(?:zomato|சொமேட்டோ)$/i, 'zomato'],
    [/^(?:maps|google\s*maps|மேப்ஸ்)$/i, 'maps'],
  ];
  const resolveApp = (s: string) => appAliases.find(([re]) => re.test(s.trim()))?.[1] ?? null;

  const stripVerb = (q: string) =>
    q
      .replace(/^(?:search(?:\s+for)?|find|play|watch|order|book|download|install|show(?:\s+me)?|check|buy|look\s+for)\s+/i, '')
      .replace(/\s+(?:search\s+pannu|thedu|play\s+pannu|podu|order\s+pannu|book\s+pannu|download\s+pannu|install\s+pannu|paaru|kaattu|pannu|பண்ணு|போடு|தேடு|பார்|காட்டு)$/iu, '')
      .trim();

  // Pattern A: "YouTube la Leo trailer podu" / "Swiggy open panni biryani order pannu"
  const patA = t.match(/^(?:open\s+)?(youtube|yt|play\s*store|google\s*play|chrome|google|browser|spotify|amazon|flipkart|swiggy|zomato|maps|google\s*maps|யூடியூப்|குரோம்|மேப்ஸ்|பிளே\s*ஸ்டோர்|அமேசான்|ஸ்விக்கி|சொமேட்டோ|ஸ்பாடிஃபை)(?:-?la|-?il|\s+la|\s+open\s+panni|\s+thiranthu|\s+and|\s+ல|\s+ஓபன்\s+பண்ணி)\s+(.{2,160})$/iu);
  if (patA) {
    const key = resolveApp(patA[1]);
    const q = stripVerb(patA[2]);
    if (key && q) return { action: 'appsearch', text: `${key}|${q}` };
  }

  // Pattern B: "search Leo trailer on YouTube" / "download BGMI from Play Store"
  const patB = t.match(/^(?:search(?:\s+for)?|find|play|watch|order|book|download|install|buy|check)\s+(.{2,140}?)\s+(?:on|in|from|via)\s+(youtube|yt|play\s*store|google\s*play|chrome|google|spotify|amazon|flipkart|swiggy|zomato|maps|google\s*maps)$/iu);
  if (patB) {
    const key = resolveApp(patB[2]);
    const q = stripVerb(patB[1]);
    if (key && q) return { action: 'appsearch', text: `${key}|${q}` };
  }

  // 5. Generic first-app open fallback ("Instagram open panni reels paaru" -> open Instagram)
  const genericOpen = t.match(new RegExp(`^(?:open\\s+|launch\\s+)?(${APP_NAMES})\\b`, 'iu'));
  if (genericOpen) {
    return { action: 'open', text: genericOpen[1].trim() };
  }

  return null;
}

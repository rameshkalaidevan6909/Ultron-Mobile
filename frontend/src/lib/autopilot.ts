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
  '(?:youtube|whatsapp|instagram|chrome|browser|gmail|maps|google maps|spotify|swiggy|zomato|amazon|flipkart|uber|ola|rapido|telegram|x|twitter|facebook|calculator|clock|calendar|settings|play store|contacts|messages|camera|gallery|notes)';

/**
 * When Auto-Pilot mode is ON, detects multi-step interactive phone tasks automatically
 * so Ultron drives the phone without the user manually toggling Pilot per prompt.
 * Plain knowledge questions ("what is AI?", "translate this") return false and go to normal AI chat.
 */
export function looksLikePhoneTask(raw: string): boolean {
  const t = raw.trim();
  if (t.length < 8) return false;

  // Explicit multi-step app workflow: "open X and ...", "go to X and ..."
  if (/\b(?:open|launch|go to)\s+[\p{L}\p{N} .'-]{2,28}\s+(?:and|then)\s+\S+/iu.test(t)) return true;

  // Tanglish multi-step app workflow: "YouTube open panni ...", "WhatsApp-la ... anuppu"
  if (/\b(?:open panni|thiranthu)\s+\S+/i.test(t)) return true;
  if (new RegExp(`\\b${APP_NAMES}(?:-?la|-?il| la)\\b.+\\b(?:search|thed|thedu|anuppu|send|play|podu|check|paaru|order|book)\\b`, 'i').test(t)) {
    return true;
  }

  // Interactive actions inside known apps: "search X on YouTube", "message Mom on WhatsApp", "order pizza on Swiggy"
  if (
    new RegExp(
      `\\b(?:search|find|play|send|message|reply|order|book|scroll|tap|click|check|post|like|follow)\\b.+\\b(?:on|in|using|via)\\s+${APP_NAMES}\\b`,
      'i',
    ).test(t)
  ) {
    return true;
  }
  if (
    new RegExp(
      `\\b(?:on|in)\\s+${APP_NAMES}\\b.+\\b(?:search|find|play|send|message|order|book|scroll|tap|click|check|post|like)\\b`,
      'i',
    ).test(t)
  ) {
    return true;
  }

  // Direct UI interaction phrasing: "tap the search bar", "scroll down and open..."
  if (/^(?:tap|click|scroll|swipe|type)\s+(?:on\s+)?(?:the\s+)?\S+/i.test(t)) return true;

  return false;
}

/**
 * Ultron Mobile v1.5.0 — VLC-Grade Futuristic Video & Audio Media Engine.
 * Supports:
 * 1. Local Phone Videos & Songs (Android MediaStore HTTP 206 streaming + file picker fallback)
 * 2. Online Videos (YouTube search + embedded Cinema playback + direct MP4/WebM/HLS/M3U streams)
 * 3. Full 10-Band VLC Graphic Equalizer (60Hz–16kHz) + 10 Presets + 200% Software Volume Boost
 * 4. SRT & WebVTT Subtitle parser with live timing offset
 * 5. A-B Segment Loop, Sleep Timer, Playback Speed (0.25x–3x), Aspect Ratios & Resume Position memory
 * 6. 4 Procedural Offline Cyber Soundscapes + Real-time FFT Spectrum Analyser
 */

import type { DeviceMediaItem, OnlineVideoResult } from './pro';

export type EqPresetId =
  | 'flat'
  | 'bass'
  | 'cyber'
  | 'cinema'
  | 'vocal'
  | 'rock'
  | 'pop'
  | 'classical'
  | 'party'
  | 'night'
  | 'custom';

export type RepeatMode = 'off' | 'all' | 'one';
export type AspectMode = 'fit' | 'fill' | '16:9' | '4:3' | 'stretch';
export type AmbientChannelId = 'synthwave' | 'deepfocus' | 'lofi_rain' | 'stark_pulse';

export const EQ_BANDS_HZ = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000] as const;
export const EQ_BAND_LABELS = ['60', '170', '310', '600', '1k', '3k', '6k', '12k', '14k', '16k'] as const;

export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;
export const ASPECT_MODES: { id: AspectMode; label: string }[] = [
  { id: 'fit', label: 'Best Fit' },
  { id: 'fill', label: 'Fill' },
  { id: '16:9', label: '16:9' },
  { id: '4:3', label: '4:3' },
  { id: 'stretch', label: 'Stretch' },
];

export type MediaTrack = {
  id: string;
  title: string;
  artist: string;
  url: string;
  kind: 'local' | 'stream' | 'mediastore' | 'online';
  mediaType: 'audio' | 'video' | 'youtube';
  thumbUrl?: string;
  folder?: string;
  durationSec?: number;
  resolution?: string;
  sizeBytes?: number;
  videoId?: string;
  watchUrl?: string;
};

export type SubtitleCue = {
  start: number;
  end: number;
  text: string;
};

export type EqPreset = {
  id: EqPresetId;
  label: string;
  bands: number[]; // 10 bands (-12..+12 dB)
};

export const EQ_PRESETS: Record<EqPresetId, EqPreset> = {
  flat: { id: 'flat', label: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  bass: { id: 'bass', label: 'Bass+', bands: [8, 6.5, 4, 1, -1, 0, 1.5, 2.5, 3, 2] },
  cyber: { id: 'cyber', label: 'Cyber 3D', bands: [6, 4.5, 1.5, -1, 2.5, 3.5, 5, 6.5, 6, 5] },
  cinema: { id: 'cinema', label: 'Cinema', bands: [5, 4, 2, 0.5, 1.5, 3.5, 4, 3, 2, 1] },
  vocal: { id: 'vocal', label: 'Vocal', bands: [-3, -2, -1, 2, 5.5, 5, 3, 1, -1, -2] },
  rock: { id: 'rock', label: 'Rock', bands: [5, 3.5, 1, -1.5, -0.5, 2.5, 4.5, 5.5, 5, 4] },
  pop: { id: 'pop', label: 'Pop', bands: [-1, 2, 4, 4.5, 2.5, 0, -1, 1.5, 2.5, 3] },
  classical: { id: 'classical', label: 'Classical', bands: [4, 3, 1.5, 0, 0, 0, 1.5, 3, 4, 4.5] },
  party: { id: 'party', label: 'Party', bands: [6.5, 5.5, 2, 0, 1, 2.5, 4.5, 5.5, 6, 5] },
  night: { id: 'night', label: 'Night', bands: [3, 2, 0.5, -1, -2.5, -3, -3.5, -4, -4.5, -5] },
  custom: { id: 'custom', label: 'Custom', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
};

export const EQ_PRESET_KEYS: EqPresetId[] = [
  'flat',
  'bass',
  'cyber',
  'cinema',
  'vocal',
  'rock',
  'pop',
  'classical',
  'party',
  'night',
];

export type AmbientChannel = {
  id: AmbientChannelId;
  title: string;
  subtitle: string;
  bpm: string;
};

export const AMBIENT_CHANNELS: AmbientChannel[] = [
  { id: 'synthwave', title: 'Neon Synthwave', subtitle: 'Cyberpunk arpeggio & warm bass', bpm: '104 BPM' },
  { id: 'deepfocus', title: 'Deep Space Focus', subtitle: 'Harmonic orbital neural pad', bpm: 'AMBIENT' },
  { id: 'lofi_rain', title: 'Midnight Rain Lo-Fi', subtitle: 'Soft rain & warm Rhodes chords', bpm: '76 BPM' },
  { id: 'stark_pulse', title: 'Stark Lab Reactor', subtitle: 'Futuristic HUD pulse & sub-harmonic', bpm: '118 BPM' },
];

export type MediaSnapshot = {
  mode: 'idle' | 'track' | 'ambient';
  playing: boolean;
  tracks: MediaTrack[];
  index: number;
  ambientId: AmbientChannelId | null;
  currentTime: number;
  duration: number;
  volume: number; // 0..2.0 (200% VLC software audio boost!)
  rate: number; // 0.25..3.0
  shuffle: boolean;
  repeat: RepeatMode;
  aspect: AspectMode;
  eq: EqPresetId;
  eqBands: number[];
  cinemaOpen: boolean;
  loopA: number | null;
  loopB: number | null;
  sleepEndsAt: number | null;
  sleepEndOfTrack: boolean;
  subtitles: SubtitleCue[];
  subtitleName: string;
  subtitleOffset: number; // seconds (-5..+5)
  searchQuery: string;
  searchResults: OnlineVideoResult[];
  autoVpnShield: boolean;
  error: string;
};

export function cleanTrackName(filename: string): string {
  return filename
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim() || 'Untitled Media';
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Extract an 11-char YouTube video ID from watch, youtu.be, shorts, live, or embed URLs. */
export function extractYouTubeId(raw: string): string | null {
  const s = raw.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?(?:[^#]*&)?v=)([A-Za-z0-9_-]{11})/i,
    /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/i,
    /(?:youtube(?:-nocookie)?\.com\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})/i,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

const VIDEO_EXT_RE = /\.(mp4|m4v|mkv|webm|mov|avi|3gp|ts|m3u8|flv|ogv)(?:[?#]|$)/i;
const AUDIO_EXT_RE = /\.(mp3|m4a|wav|flac|ogg|aac|opus|wma)(?:[?#]|$)/i;

export function guessMediaType(nameOrUrl: string, mime = ''): 'video' | 'audio' | 'youtube' {
  if (extractYouTubeId(nameOrUrl)) return 'youtube';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (VIDEO_EXT_RE.test(nameOrUrl)) return 'video';
  if (AUDIO_EXT_RE.test(nameOrUrl)) return 'audio';
  return 'video';
}

/** Parse .srt or .vtt subtitle text into sorted cues (in seconds). */
export function parseSubtitleCues(raw: string): SubtitleCue[] {
  const normalized = raw.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  const timeRe = /(\d{1,2}:)?(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}:)?(\d{2}):(\d{2})[,.](\d{1,3})/;

  const toSec = (h: string | undefined, m: string, s: string, ms: string) =>
    (h ? parseInt(h.replace(':', ''), 10) : 0) * 3600 +
    parseInt(m, 10) * 60 +
    parseInt(s, 10) +
    parseInt(ms.padEnd(3, '0').slice(0, 3), 10) / 1000;

  for (const block of blocks) {
    const lines = block.trim().split('\n').filter((l) => l.trim().length > 0);
    if (!lines.length) continue;
    const tIdx = lines.findIndex((l) => timeRe.test(l));
    if (tIdx < 0) continue;
    const m = lines[tIdx].match(timeRe);
    if (!m) continue;
    const start = toSec(m[1], m[2], m[3], m[4]);
    const end = toSec(m[5], m[6], m[7], m[8]);
    const text = lines
      .slice(tIdx + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (text && end >= start) cues.push({ start, end, text });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/** Find active subtitle text for playback timestamp + offset. */
export function getActiveSubtitleText(cues: SubtitleCue[], currentTime: number, offsetSec = 0): string {
  if (!cues.length) return '';
  const t = currentTime - offsetSec;
  for (let i = 0; i < cues.length; i++) {
    if (t >= cues[i].start && t <= cues[i].end) return cues[i].text;
    if (cues[i].start > t) break;
  }
  return '';
}

/** Parse M3U / M3U8 IPTV & playlist text into playable stream entries. */
export function parseM3uPlaylist(raw: string): { title: string; url: string }[] {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim());
  const out: { title: string; url: string }[] = [];
  let pendingTitle = '';
  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const comma = line.indexOf(',');
      pendingTitle = comma >= 0 ? line.slice(comma + 1).trim() : '';
    } else if (/^https?:\/\//i.test(line)) {
      const fallback = cleanTrackName(decodeURIComponent(line.split('/').pop()?.split('?')[0] || 'Stream'));
      out.push({ title: pendingTitle || fallback, url: line });
      pendingTitle = '';
    }
  }
  return out;
}

/** Fuzzy match a spoken/typed query against local phone videos & songs. */
export function findBestLocalMatch(query: string, items: DeviceMediaItem[]): DeviceMediaItem | null {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\u0B80-\u0BFF\s]+/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['video', 'videos', 'movie', 'song', 'play', 'podu', 'pannu', 'phone', 'local', 'the'].includes(w));
  if (!tokens.length || !items.length) return null;

  let best: DeviceMediaItem | null = null;
  let bestScore = 0;
  const full = tokens.join(' ');
  for (const item of items) {
    const hay = `${cleanTrackName(item.title)} ${item.artist ?? ''} ${item.folder}`.toLowerCase();
    let score = 0;
    if (hay.includes(full)) score += 10;
    let hits = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) {
        hits++;
        score += 3;
      }
    }
    if (hits === tokens.length && tokens.length > 0) score += 5;
    if (score > bestScore && hits >= Math.ceil(tokens.length * 0.6)) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

const RESUME_KEY = 'ultron.vlc.resume.v1';
function loadResumeMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(RESUME_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function getSavedPosition(trackKey: string): number {
  const map = loadResumeMap();
  const v = map[trackKey];
  return typeof v === 'number' && Number.isFinite(v) && v > 3 ? v : 0;
}

export function saveResumePosition(trackKey: string, seconds: number, duration: number) {
  if (!trackKey || !Number.isFinite(seconds)) return;
  try {
    const map = loadResumeMap();
    if (seconds < 4 || (duration > 15 && seconds > duration - 8)) {
      delete map[trackKey];
    } else {
      map[trackKey] = Math.floor(seconds);
      const keys = Object.keys(map);
      if (keys.length > 80) delete map[keys[0]];
    }
    localStorage.setItem(RESUME_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage quota errors */
  }
}

/** Convert an Android MediaStore item into a MediaTrack. */
export function deviceItemToTrack(item: DeviceMediaItem): MediaTrack {
  return {
    id: item.id,
    title: cleanTrackName(item.title),
    artist: item.mediaType === 'video' ? item.folder || 'Phone Video' : item.artist || 'On this phone',
    url: item.url,
    kind: 'mediastore',
    mediaType: item.mediaType,
    thumbUrl: item.thumbUrl,
    folder: item.folder,
    durationSec: item.durationMs ? item.durationMs / 1000 : undefined,
    resolution: item.width && item.height ? `${item.width}×${item.height}` : undefined,
    sizeBytes: item.sizeBytes,
  };
}

/** Convert an online YouTube search item into a MediaTrack playable inside VLC Cinema Player. */
export function onlineVideoToTrack(item: OnlineVideoResult): MediaTrack {
  return {
    id: `yt-${item.videoId}`,
    title: item.title,
    artist: [item.channel, item.duration, item.views].filter(Boolean).join(' · ') || 'Online Video',
    url: item.embedUrl,
    kind: 'online',
    mediaType: 'youtube',
    thumbUrl: item.thumbnail,
    videoId: item.videoId,
    watchUrl: item.watchUrl,
  };
}

/** Detect voice/text commands targeting Ultron's VLC Video & Audio Player (EN + Tamil/Tanglish). */
export type MediaVoiceAction =
  | { type: 'open'; tab?: 'videos' | 'audio' | 'online' | 'synth' }
  | { type: 'ambient'; channel: AmbientChannelId }
  | { type: 'playVideo'; query: string; preferOnline?: boolean; searchOnly?: boolean }
  | { type: 'playUrl'; url: string }
  | { type: 'stop' }
  | { type: 'next' }
  | { type: 'prev' };

export function parseMediaPlayerIntent(raw: string): MediaVoiceAction | null {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/^(?:play|stream|open|watch)\s+(https?:\/\/\S+)$/i);
  if (urlMatch?.[1]) return { type: 'playUrl', url: urlMatch[1] };

  const t = trimmed
    .toLowerCase()
    .replace(/^(?:hey |ok |okay )?(?:ultron[,\s]+)?(?:please |konjam )?/i, '')
    .replace(/[?!.,]+$/g, '')
    .trim();

  if (
    /^(?:open |show |launch )?(?:the |my )?(?:vlc|video|media|music|audio) ?(?:media )?player$|^(?:vlc|video|media|music|paatu|audio) ?(?:media )?player (?:open pannu|open pannunga|thira|podu|open|திற|ஓபன் பண்ணு)$/i.test(t)
  ) {
    return { type: 'open', tab: /vlc|video/i.test(t) ? 'videos' : 'audio' };
  }
  if (/^(?:show |open |list )?(?:all )?(?:my |phone )?videos$|^(?:en |phone ?la irukka )?videos? (?:kaattu|show pannu|open pannu|காட்டு)$/i.test(t)) {
    return { type: 'open', tab: 'videos' };
  }
  if (/^(?:play |start )?(?:neon )?(?:cyber ?synth|synthwave|cyberpunk music)(?: podu)?$/i.test(t)) {
    return { type: 'ambient', channel: 'synthwave' };
  }
  if (/^(?:play |start )?(?:deep )?(?:space|focus|study) (?:music|ambient|sound)|^(?:focus|study) music podu$/i.test(t)) {
    return { type: 'ambient', channel: 'deepfocus' };
  }
  if (/^(?:play |start )?(?:lo-?fi|rain|midnight rain)(?: music| sound| beats)?$|^(?:lofi|rain|mazhai)(?: sound| music| beats)? podu$/i.test(t)) {
    return { type: 'ambient', channel: 'lofi_rain' };
  }
  if (/^(?:play |start )?(?:stark|iron ?man|reactor|hud) (?:pulse|music|sound|beats)$/i.test(t)) {
    return { type: 'ambient', channel: 'stark_pulse' };
  }

  // Explicit search: "<query> video search pannu / thedu / kudu" or "search <query> video"
  const taSearch = t.match(
    /^(.{2,90}?)\s+(?:online\s+)?(?:videos?|movies?|trailers?|shorts?|clips?|padam|வீடியோ)\s+(?:search\s+panni\s+kudu|search\s+pannu|search\s+pannunga|thedu|thedi\s+kudu|find\s+pannu|தேடு)$/i,
  );
  if (taSearch?.[1]) {
    const q = taSearch[1].replace(/^(?:enaku|enakku|oru|online|youtube)\s+/gi, '').trim();
    if (q.length >= 2) return { type: 'playVideo', query: q, preferOnline: true, searchOnly: true };
  }

  const enSearch = t.match(/^(?:search|find|lookup)\s+(?:for\s+)?(?:online\s+)?(?:videos?|movies?|trailers?)\s+(?:of\s+|about\s+|for\s+)?(.{2,90})$|^search\s+(.{2,90}?)\s+(?:videos?|movies?|trailers?)$/i);
  if (enSearch?.[1] || enSearch?.[2]) {
    const q = (enSearch[1] ?? enSearch[2]).trim();
    if (q.length >= 2) return { type: 'playVideo', query: q, preferOnline: true, searchOnly: true };
  }

  // Tamil / Tanglish: "<query> video play pannu / podu / kaattu / eduthu play pannu"
  const taVideo = t.match(
    /^(.{2,90}?)\s+(?:online\s+)?(?:videos?|movies?|trailers?|shorts?|clips?|padam|வீடியோ|படம்)\s+(?:eduthu\s+)?(?:play\s+pannu|play\s+pannunga|play|podu|podunga|kaattu|kaattunga|போடு|காட்டு|ப்ளே\s+பண்ணு)$/i,
  );
  if (taVideo?.[1]) {
    const preferOnline = /\bonline\b|\byoutube\b/i.test(t);
    const q = taVideo[1].replace(/^(?:enaku|enakku|oru|online|youtube|la|irukka)\s+/gi, '').trim();
    if (q.length >= 2) return { type: 'playVideo', query: q, preferOnline };
  }

  // Tamil / Tanglish: "<query> song / paatu podu / play pannu"
  const taSong = t.match(
    /^(.{2,90}?)\s+(?:songs?|paatu|paattu|பாட்டு)\s+(?:eduthu\s+)?(?:play\s+pannu|play\s+pannunga|podu|podunga|போடு)$/i,
  );
  if (taSong?.[1]) {
    const q = taSong[1].replace(/^(?:enaku|enakku|oru)\s+/gi, '').trim();
    if (q.length >= 2) return { type: 'playVideo', query: `${q} song`, preferOnline: /\bonline\b|\byoutube\b/i.test(t) };
  }

  // English: "play <query> video/movie/trailer/clip/shorts" or "watch <query>" or "play video <query>"
  const enVideoPrefix = t.match(/^(?:play|watch|stream|find and play|search and play)\s+(?:the\s+|a\s+|an\s+)?(?:online\s+)?(?:video|movie|trailer|clip)\s+(?:of\s+|called\s+|named\s+)?(.{2,90})$/i);
  if (enVideoPrefix?.[1]) {
    return { type: 'playVideo', query: enVideoPrefix[1].trim(), preferOnline: /\bonline\b|\byoutube\b/i.test(t) };
  }

  const enVideoSuffix = t.match(/^(?:play|watch|stream|show me)\s+(?:the\s+|a\s+|an\s+)?(.{2,90}?)\s+(?:video|videos|movie|trailer|clip|shorts)(?:\s+(?:on youtube|online))?$/i);
  if (enVideoSuffix?.[1]) {
    return { type: 'playVideo', query: enVideoSuffix[1].trim(), preferOnline: /\bonline\b|\byoutube\b/i.test(t) };
  }

  const enWatch = t.match(/^watch\s+(?:the\s+|a\s+)?(.{2,90})$/i);
  if (enWatch?.[1] && !/^(?:out|me|this|that|it)$/i.test(enWatch[1].trim())) {
    return { type: 'playVideo', query: enWatch[1].trim(), preferOnline: /\bonline\b|\byoutube\b/i.test(t) };
  }

  return null;
}

type Listener = (snap: MediaSnapshot) => void;

class UltronMediaEngine {
  private audio: HTMLAudioElement | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private ctx: AudioContext | null = null;
  private audioSourceNode: MediaElementAudioSourceNode | null = null;
  private videoSourceMap = new WeakMap<HTMLVideoElement, MediaElementAudioSourceNode>();
  private eqFilters: BiquadFilterNode[] = [];
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;

  private ambientStopper: (() => void) | null = null;
  private sleepTimerId: ReturnType<typeof setInterval> | null = null;
  private lastResumeSave = 0;
  private listeners = new Set<Listener>();

  private state: MediaSnapshot = {
    mode: 'idle',
    playing: false,
    tracks: [],
    index: -1,
    ambientId: null,
    currentTime: 0,
    duration: 0,
    volume: 1.0,
    rate: 1,
    shuffle: false,
    repeat: 'all',
    aspect: 'fit',
    eq: 'cyber',
    eqBands: [...EQ_PRESETS.cyber.bands],
    cinemaOpen: false,
    loopA: null,
    loopB: null,
    sleepEndsAt: null,
    sleepEndOfTrack: false,
    subtitles: [],
    subtitleName: '',
    subtitleOffset: 0,
    searchQuery: '',
    searchResults: [],
    autoVpnShield: (() => {
      try {
        return localStorage.getItem('ultron.vlc.autovpn') !== '0';
      } catch {
        return true;
      }
    })(),
    error: '',
  };

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.snapshot());
    return () => this.listeners.delete(fn);
  }

  snapshot(): MediaSnapshot {
    return {
      ...this.state,
      tracks: [...this.state.tracks],
      eqBands: [...this.state.eqBands],
      subtitles: this.state.subtitles,
      searchResults: [...this.state.searchResults],
    };
  }

  setSearchResults(query: string, results: OnlineVideoResult[]) {
    this.state.searchQuery = query;
    this.state.searchResults = [...results];
    this.emit();
  }

  setAutoVpnShield(enabled: boolean) {
    this.state.autoVpnShield = enabled;
    try {
      localStorage.setItem('ultron.vlc.autovpn', enabled ? '1' : '0');
    } catch {
      /* noop */
    }
    this.emit();
  }

  private emit() {
    const snap = this.snapshot();
    for (const fn of this.listeners) fn(snap);
  }

  private currentTrack(): MediaTrack | null {
    return this.state.mode === 'track' && this.state.index >= 0 ? this.state.tracks[this.state.index] ?? null : null;
  }

  private activeHtmlMedia(): HTMLMediaElement | null {
    const tr = this.currentTrack();
    if (!tr) return null;
    if (tr.mediaType === 'video' && this.videoEl) return this.videoEl;
    if (tr.mediaType === 'audio') return this.audio;
    return null;
  }

  private ensureAudioGraph() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.eqFilters = EQ_BANDS_HZ.map((freq, idx) => {
          const f = this.ctx!.createBiquadFilter();
          f.type = idx === 0 ? 'lowshelf' : idx === EQ_BANDS_HZ.length - 1 ? 'highshelf' : 'peaking';
          f.frequency.value = freq;
          f.Q.value = 1.2;
          f.gain.value = this.state.eqBands[idx] ?? 0;
          return f;
        });

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.state.volume;

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 128;
        this.analyser.smoothingTimeConstant = 0.78;
        this.freqBuf = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

        for (let i = 0; i < this.eqFilters.length - 1; i++) {
          this.eqFilters[i].connect(this.eqFilters[i + 1]);
        }
        this.eqFilters[this.eqFilters.length - 1].connect(this.masterGain);
        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
      }
    }
    if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => undefined);

    if (!this.audio && typeof Audio !== 'undefined') {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'metadata';
      el.playbackRate = this.state.rate;
      this.wireMediaEvents(el, 'audio');
      this.audio = el;
      if (this.ctx && this.eqFilters[0] && !this.audioSourceNode) {
        try {
          this.audioSourceNode = this.ctx.createMediaElementSource(el);
          this.audioSourceNode.connect(this.eqFilters[0]);
        } catch {
          /* fallback if CORS prevents capture */
        }
      }
    }
  }

  private wireMediaEvents(el: HTMLMediaElement, kind: 'audio' | 'video') {
    el.addEventListener('timeupdate', () => {
      const tr = this.currentTrack();
      if (!tr || tr.mediaType !== kind) return;
      const t = el.currentTime || 0;
      const d = Number.isFinite(el.duration) ? el.duration : 0;
      // VLC A-B Segment Loop check
      if (this.state.loopA !== null && this.state.loopB !== null && this.state.loopB > this.state.loopA && t >= this.state.loopB) {
        el.currentTime = this.state.loopA;
        return;
      }
      this.state.currentTime = t;
      this.state.duration = d;
      const now = Date.now();
      if (now - this.lastResumeSave > 3500) {
        this.lastResumeSave = now;
        saveResumePosition(tr.id, t, d);
      }
      this.emit();
    });
    el.addEventListener('loadedmetadata', () => {
      const tr = this.currentTrack();
      if (!tr || tr.mediaType !== kind) return;
      const d = Number.isFinite(el.duration) ? el.duration : 0;
      this.state.duration = d;
      const saved = getSavedPosition(tr.id);
      if (saved > 3 && d > 20 && saved < d - 8 && el.currentTime < 2) {
        el.currentTime = saved;
      }
      this.emit();
    });
    el.addEventListener('play', () => {
      const tr = this.currentTrack();
      if (!tr || tr.mediaType !== kind) return;
      this.state.playing = true;
      this.state.error = '';
      this.emit();
    });
    el.addEventListener('pause', () => {
      const tr = this.currentTrack();
      if (!tr || tr.mediaType !== kind) return;
      this.state.playing = false;
      this.emit();
    });
    el.addEventListener('ended', () => {
      const tr = this.currentTrack();
      if (!tr || tr.mediaType !== kind) return;
      saveResumePosition(tr.id, 0, el.duration || 0);
      this.onTrackEnded();
    });
    el.addEventListener('error', () => {
      const tr = this.currentTrack();
      if (!tr || tr.mediaType !== kind) return;
      this.state.playing = false;
      this.state.error = 'Could not decode this media source. Try another format or stream URL.';
      this.emit();
    });
  }

  /** Attach the <video> element owned by VlcCinemaPlayer so Web Audio 10-band EQ & 200% boost work on videos! */
  attachVideoElement(el: HTMLVideoElement | null) {
    if (this.videoEl === el) return;
    this.videoEl = el;
    if (!el) return;
    this.ensureAudioGraph();
    this.wireMediaEvents(el, 'video');
    if (this.ctx && this.eqFilters[0] && !this.videoSourceMap.has(el)) {
      try {
        const src = this.ctx.createMediaElementSource(el);
        src.connect(this.eqFilters[0]);
        this.videoSourceMap.set(el, src);
      } catch {
        /* CORS fallback */
      }
    }
    const tr = this.currentTrack();
    if (tr && tr.mediaType === 'video') {
      this.loadVideoIntoElement(el, tr);
    }
  }

  private loadVideoIntoElement(el: HTMLVideoElement, track: MediaTrack) {
    if (el.src !== track.url) {
      el.crossOrigin = 'anonymous';
      el.src = track.url;
      el.load();
    }
    el.playbackRate = this.state.rate;
    el.volume = this.videoSourceMap.has(el) ? 1 : Math.min(1, this.state.volume);
    void el.play().catch(() => {
      this.state.playing = false;
      this.emit();
    });
  }

  private applyEqToGraph() {
    for (let i = 0; i < this.eqFilters.length; i++) {
      this.eqFilters[i].gain.value = this.state.eqBands[i] ?? 0;
    }
  }

  private stopAmbientInternal() {
    if (this.ambientStopper) {
      this.ambientStopper();
      this.ambientStopper = null;
    }
  }

  /** Replace or set queue and immediately start playing the selected track (opens Cinema mode for videos/YouTube). */
  playQueue(tracks: MediaTrack[], startIndex = 0, openCinema?: boolean) {
    if (!tracks.length) return;
    this.state.tracks = [...tracks];
    const idx = Math.max(0, Math.min(startIndex, tracks.length - 1));
    const target = tracks[idx];
    const shouldOpenCinema = openCinema ?? (target.mediaType === 'video' || target.mediaType === 'youtube');
    this.state.cinemaOpen = shouldOpenCinema;
    this.playTrack(idx);
  }

  /** Add local audio/video files picked via file picker and play right away. */
  addLocalFiles(files: FileList | File[]) {
    const arr = Array.from(files);
    if (!arr.length) return;
    const added: MediaTrack[] = arr.map((f, i) => {
      const mType = guessMediaType(f.name, f.type);
      return {
        id: `loc-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTrackName(f.name),
        artist: mType === 'video' ? 'Phone Video' : 'On this phone',
        url: URL.createObjectURL(f),
        kind: 'local',
        mediaType: mType === 'youtube' ? 'video' : mType,
        sizeBytes: f.size,
      };
    });
    const startIdx = this.state.tracks.length;
    this.state.tracks = [...this.state.tracks, ...added];
    this.state.error = '';
    if (added[0].mediaType === 'video') {
      this.state.cinemaOpen = true;
      this.playTrack(startIdx);
    } else if (this.state.mode !== 'track' || !this.state.playing) {
      this.playTrack(startIdx);
    } else {
      this.emit();
    }
  }

  /** Add and play a direct video/audio stream URL, YouTube URL, or M3U playlist link. */
  addStreamUrl(rawUrl: string, label?: string): boolean {
    const url = rawUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      this.state.error = 'Enter a valid http:// or https:// video, audio, or YouTube URL.';
      this.emit();
      return false;
    }
    const ytId = extractYouTubeId(url);
    if (ytId) {
      const track: MediaTrack = {
        id: `yt-${ytId}-${Date.now()}`,
        title: (label?.trim() || 'YouTube Cinema Video').slice(0, 64),
        artist: 'YouTube Stream',
        url: `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&playsinline=1&rel=0&modestbranding=1`,
        kind: 'online',
        mediaType: 'youtube',
        thumbUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
        videoId: ytId,
        watchUrl: `https://www.youtube.com/watch?v=${ytId}`,
      };
      const idx = this.state.tracks.length;
      this.state.tracks = [...this.state.tracks, track];
      this.state.cinemaOpen = true;
      this.playTrack(idx);
      return true;
    }

    const fallbackTitle = url.split('/').pop()?.split('?')[0] || 'Network Stream';
    const mType = guessMediaType(url);
    const track: MediaTrack = {
      id: `str-${Date.now()}`,
      title: (label?.trim() || cleanTrackName(decodeURIComponent(fallbackTitle))).slice(0, 60),
      artist: mType === 'video' ? 'Network Video Stream' : 'Live Audio Stream',
      url,
      kind: 'stream',
      mediaType: mType === 'youtube' ? 'video' : mType,
    };
    const idx = this.state.tracks.length;
    this.state.tracks = [...this.state.tracks, track];
    if (track.mediaType === 'video') this.state.cinemaOpen = true;
    this.playTrack(idx);
    return true;
  }

  /** Import all entries from an M3U playlist file/text. */
  importM3u(rawText: string): number {
    const entries = parseM3uPlaylist(rawText);
    if (!entries.length) return 0;
    const tracks: MediaTrack[] = entries.map((e, i) => {
      const mType = guessMediaType(e.url);
      return {
        id: `m3u-${Date.now()}-${i}`,
        title: e.title,
        artist: 'M3U Playlist Stream',
        url: e.url,
        kind: 'stream',
        mediaType: mType === 'youtube' ? 'video' : mType,
      };
    });
    this.playQueue(tracks, 0, tracks[0].mediaType === 'video');
    return tracks.length;
  }

  /** Open an external file received via Android ACTION_VIEW (Open with Ultron). */
  openExternalMedia(url: string, title: string, kind: 'video' | 'audio') {
    const track: MediaTrack = {
      id: `ext-${Date.now()}`,
      title: cleanTrackName(title),
      artist: kind === 'video' ? 'Phone Video' : 'Phone Audio',
      url,
      kind: 'mediastore',
      mediaType: kind,
    };
    const idx = this.state.tracks.length;
    this.state.tracks = [...this.state.tracks, track];
    this.state.cinemaOpen = kind === 'video';
    this.playTrack(idx);
  }

  removeTrack(id: string) {
    const idx = this.state.tracks.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const removed = this.state.tracks[idx];
    if (removed.kind === 'local' && removed.url.startsWith('blob:')) URL.revokeObjectURL(removed.url);
    const wasCurrent = this.state.mode === 'track' && this.state.index === idx;
    this.state.tracks = this.state.tracks.filter((t) => t.id !== id);
    if (!this.state.tracks.length) {
      if (this.state.mode === 'track') this.stop();
      else this.emit();
      return;
    }
    if (wasCurrent) {
      this.playTrack(Math.min(idx, this.state.tracks.length - 1));
    } else {
      if (this.state.index > idx) this.state.index -= 1;
      this.emit();
    }
  }

  playTrack(index: number) {
    if (index < 0 || index >= this.state.tracks.length) return;
    this.ensureAudioGraph();
    this.stopAmbientInternal();
    this.state.mode = 'track';
    this.state.ambientId = null;
    this.state.index = index;
    this.state.currentTime = 0;
    this.state.duration = 0;
    this.state.loopA = null;
    this.state.loopB = null;
    this.state.error = '';

    const track = this.state.tracks[index];
    if (track.mediaType === 'audio') {
      if (this.videoEl && !this.videoEl.paused) this.videoEl.pause();
      if (this.audio) {
        this.audio.src = track.url;
        this.audio.playbackRate = this.state.rate;
        this.audio.volume = this.audioSourceNode ? 1 : Math.min(1, this.state.volume);
        void this.audio.play().catch(() => {
          this.state.playing = false;
          this.state.error = 'Tap Play to start audio.';
          this.emit();
        });
      }
    } else if (track.mediaType === 'video') {
      if (this.audio && !this.audio.paused) this.audio.pause();
      this.state.cinemaOpen = true;
      if (this.videoEl) {
        this.loadVideoIntoElement(this.videoEl, track);
      } else {
        this.state.playing = true;
      }
    } else if (track.mediaType === 'youtube') {
      if (this.audio && !this.audio.paused) this.audio.pause();
      if (this.videoEl && !this.videoEl.paused) this.videoEl.pause();
      this.state.cinemaOpen = true;
      this.state.playing = true;
    }
    this.emit();
  }

  setCinemaOpen(open: boolean) {
    this.state.cinemaOpen = open;
    this.emit();
  }

  /** Play one of the 4 zero-buffer offline procedural futuristic soundscapes. */
  playAmbient(channelId: AmbientChannelId) {
    this.ensureAudioGraph();
    if (this.audio && !this.audio.paused) this.audio.pause();
    if (this.videoEl && !this.videoEl.paused) this.videoEl.pause();
    this.stopAmbientInternal();

    this.state.mode = 'ambient';
    this.state.ambientId = channelId;
    this.state.cinemaOpen = false;
    this.state.playing = true;
    this.state.currentTime = 0;
    this.state.duration = 0;
    this.state.error = '';

    if (this.ctx && this.eqFilters[0]) {
      this.ambientStopper = startProceduralAmbient(this.ctx, this.eqFilters[0], channelId);
    }
    this.emit();
  }

  togglePlayPause() {
    if (this.state.mode === 'ambient' && this.state.ambientId) {
      if (this.state.playing) {
        this.stopAmbientInternal();
        this.state.playing = false;
        this.emit();
      } else {
        this.playAmbient(this.state.ambientId);
      }
      return;
    }
    const el = this.activeHtmlMedia();
    if (this.state.mode === 'track' && el) {
      this.ensureAudioGraph();
      if (el.paused) void el.play().catch(() => undefined);
      else el.pause();
      return;
    }
    if (this.state.tracks.length) {
      this.playTrack(Math.max(0, this.state.index));
    } else {
      this.playAmbient('synthwave');
    }
  }

  stop() {
    this.stopAmbientInternal();
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.currentTime = 0;
    }
    this.clearSleepTimer();
    this.state.playing = false;
    this.state.cinemaOpen = false;
    this.state.mode = 'idle';
    this.state.ambientId = null;
    this.state.currentTime = 0;
    this.state.loopA = null;
    this.state.loopB = null;
    this.emit();
  }

  next() {
    if (this.state.mode === 'ambient' && this.state.ambientId) {
      const idx = AMBIENT_CHANNELS.findIndex((c) => c.id === this.state.ambientId);
      this.playAmbient(AMBIENT_CHANNELS[(idx + 1) % AMBIENT_CHANNELS.length].id);
      return;
    }
    if (!this.state.tracks.length) return;
    const n = this.state.tracks.length;
    const nextIdx = this.state.shuffle && n > 1
      ? (this.state.index + 1 + Math.floor(Math.random() * (n - 1))) % n
      : (this.state.index + 1) % n;
    this.playTrack(nextIdx);
  }

  prev() {
    if (this.state.mode === 'ambient' && this.state.ambientId) {
      const idx = AMBIENT_CHANNELS.findIndex((c) => c.id === this.state.ambientId);
      this.playAmbient(AMBIENT_CHANNELS[(idx - 1 + AMBIENT_CHANNELS.length) % AMBIENT_CHANNELS.length].id);
      return;
    }
    if (!this.state.tracks.length) return;
    const el = this.activeHtmlMedia();
    if (el && el.currentTime > 3) {
      el.currentTime = 0;
      return;
    }
    const n = this.state.tracks.length;
    this.playTrack((this.state.index - 1 + n) % n);
  }

  private onTrackEnded() {
    if (this.state.sleepEndOfTrack) {
      this.state.sleepEndOfTrack = false;
      this.state.playing = false;
      this.emit();
      return;
    }
    const el = this.activeHtmlMedia();
    if (this.state.repeat === 'one' && el) {
      el.currentTime = 0;
      void el.play().catch(() => undefined);
      return;
    }
    if (this.state.repeat === 'all' || this.state.shuffle || this.state.index + 1 < this.state.tracks.length) {
      this.next();
    } else {
      this.state.playing = false;
      this.emit();
    }
  }

  seek(seconds: number) {
    const el = this.activeHtmlMedia();
    if (!el || !Number.isFinite(seconds)) return;
    const clamped = Math.max(0, Math.min(seconds, this.state.duration || seconds));
    el.currentTime = clamped;
    this.state.currentTime = clamped;
    this.emit();
  }

  seekBy(deltaSeconds: number) {
    this.seek(this.state.currentTime + deltaSeconds);
  }

  /** Set volume 0..2.0 (1.0 = 100%, up to 2.0 = 200% VLC software audio boost via Web Audio GainNode). */
  setVolume(v: number) {
    const clamped = Math.max(0, Math.min(2.0, v));
    this.state.volume = clamped;
    if (this.masterGain) this.masterGain.gain.value = clamped;
    if (this.audio && !this.audioSourceNode) this.audio.volume = Math.min(1, clamped);
    if (this.videoEl && !this.videoSourceMap.has(this.videoEl)) this.videoEl.volume = Math.min(1, clamped);
    this.emit();
  }

  setRate(r: number) {
    const clamped = Math.max(0.25, Math.min(3.0, r));
    this.state.rate = clamped;
    if (this.audio) this.audio.playbackRate = clamped;
    if (this.videoEl) this.videoEl.playbackRate = clamped;
    this.emit();
  }

  toggleShuffle() {
    this.state.shuffle = !this.state.shuffle;
    this.emit();
  }

  cycleRepeat() {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    this.state.repeat = order[(order.indexOf(this.state.repeat) + 1) % order.length];
    this.emit();
  }

  cycleAspect() {
    const idx = ASPECT_MODES.findIndex((a) => a.id === this.state.aspect);
    this.state.aspect = ASPECT_MODES[(idx + 1) % ASPECT_MODES.length].id;
    this.emit();
  }

  setEq(preset: EqPresetId) {
    this.state.eq = preset;
    this.state.eqBands = [...EQ_PRESETS[preset].bands];
    this.applyEqToGraph();
    this.emit();
  }

  setEqBand(bandIndex: number, gainDb: number) {
    if (bandIndex < 0 || bandIndex >= EQ_BANDS_HZ.length) return;
    const clamped = Math.max(-12, Math.min(12, gainDb));
    this.state.eq = 'custom';
    this.state.eqBands = this.state.eqBands.map((v, i) => (i === bandIndex ? clamped : v));
    this.applyEqToGraph();
    this.emit();
  }

  /** VLC A-B Loop: first tap sets A, second tap sets B, third tap clears. */
  toggleAbLoop() {
    if (this.state.loopA === null) {
      this.state.loopA = this.state.currentTime;
      this.state.loopB = null;
    } else if (this.state.loopB === null) {
      const b = Math.max(this.state.loopA + 1, this.state.currentTime);
      this.state.loopB = b;
      this.seek(this.state.loopA);
    } else {
      this.state.loopA = null;
      this.state.loopB = null;
    }
    this.emit();
  }

  setSleepTimer(minutes: number | 'track' | null) {
    this.clearSleepTimer();
    if (minutes === null) {
      this.state.sleepEndsAt = null;
      this.state.sleepEndOfTrack = false;
      this.emit();
      return;
    }
    if (minutes === 'track') {
      this.state.sleepEndsAt = null;
      this.state.sleepEndOfTrack = true;
      this.emit();
      return;
    }
    this.state.sleepEndOfTrack = false;
    this.state.sleepEndsAt = Date.now() + minutes * 60_000;
    this.sleepTimerId = setInterval(() => {
      if (this.state.sleepEndsAt && Date.now() >= this.state.sleepEndsAt) {
        this.clearSleepTimer();
        this.state.sleepEndsAt = null;
        if (this.state.playing) this.togglePlayPause();
        this.emit();
      }
    }, 2000);
    this.emit();
  }

  private clearSleepTimer() {
    if (this.sleepTimerId) {
      clearInterval(this.sleepTimerId);
      this.sleepTimerId = null;
    }
  }

  loadSubtitles(rawText: string, name = 'Subtitles') {
    const cues = parseSubtitleCues(rawText);
    this.state.subtitles = cues;
    this.state.subtitleName = cues.length ? name : '';
    this.state.subtitleOffset = 0;
    this.emit();
  }

  clearSubtitles() {
    this.state.subtitles = [];
    this.state.subtitleName = '';
    this.state.subtitleOffset = 0;
    this.emit();
  }

  setSubtitleOffset(offsetSec: number) {
    this.state.subtitleOffset = Math.max(-5, Math.min(5, Math.round(offsetSec * 10) / 10));
    this.emit();
  }

  /** Read normalized FFT frequency bars (0..1) for the futuristic spectrum visualizer. */
  sampleSpectrum(bars = 32): number[] {
    if (this.analyser && this.freqBuf && this.state.playing) {
      this.analyser.getByteFrequencyData(this.freqBuf);
      const out = new Array<number>(bars);
      const step = Math.max(1, Math.floor(this.freqBuf.length / bars));
      let sum = 0;
      for (let i = 0; i < bars; i++) {
        const val = this.freqBuf[Math.min(i * step, this.freqBuf.length - 1)] / 255;
        out[i] = val;
        sum += val;
      }
      if (sum > 0.05) return out;
    }
    const t = performance.now() / 1000;
    return Array.from({ length: bars }, (_, i) => {
      if (!this.state.playing) return 0.08;
      const wave = Math.sin(t * 5.2 + i * 0.42) * 0.32 + Math.cos(t * 8.4 - i * 0.25) * 0.22;
      return Math.max(0.1, Math.min(1, 0.42 + wave));
    });
  }
}

/**
 * Procedural Web Audio sci-fi soundscape synthesizer (100% offline, zero external URLs).
 */
function startProceduralAmbient(ctx: AudioContext, dest: AudioNode, id: AmbientChannelId): () => void {
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0.001, ctx.currentTime);
  bus.gain.exponentialRampToValueAtTime(0.24, ctx.currentTime + 0.8);
  bus.connect(dest);

  const stops: (() => void)[] = [];
  const timers: ReturnType<typeof setInterval>[] = [];

  if (id === 'deepfocus') {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.connect(bus);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    stops.push(() => { try { lfo.stop(); } catch { /* noop */ } });

    for (const [freq, type, gainVal] of [
      [110, 'sine', 0.35],
      [164.81, 'triangle', 0.22],
      [220, 'sine', 0.18],
      [329.63, 'sine', 0.1],
    ] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.value = gainVal;
      o.connect(g);
      g.connect(filter);
      o.start();
      stops.push(() => { try { o.stop(); } catch { /* noop */ } });
    }
  } else if (id === 'lofi_rain') {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.02) * 0.45;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.value = 950;
    nFilter.Q.value = 0.7;
    const nGain = ctx.createGain();
    nGain.gain.value = 0.35;
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(bus);
    noise.start();
    stops.push(() => { try { noise.stop(); } catch { /* noop */ } });

    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ];
    let step = 0;
    const playChord = () => {
      const now = ctx.currentTime;
      for (const f of chords[step % chords.length]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.09, now + 0.35);
        g.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
        o.connect(g);
        g.connect(bus);
        o.start(now);
        o.stop(now + 3.05);
      }
      step++;
    };
    playChord();
    timers.push(setInterval(playChord, 3150));
  } else {
    const isStark = id === 'stark_pulse';
    const notes = isStark
      ? [110, 164.81, 220, 261.63, 220, 164.81, 329.63, 220]
      : [130.81, 164.81, 196.0, 246.94, 261.63, 196.0, 164.81, 220.0];
    const intervalMs = isStark ? 255 : 288;
    let idx = 0;

    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.value = isStark ? 55 : 65.41;
    subG.gain.value = 0.3;
    sub.connect(subG);
    subG.connect(bus);
    sub.start();
    stops.push(() => { try { sub.stop(); } catch { /* noop */ } });

    const pulse = () => {
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = isStark ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(notes[idx % notes.length], now);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(isStark ? 1400 : 1800, now);
      flt.frequency.exponentialRampToValueAtTime(340, now + 0.22);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      o.connect(flt);
      flt.connect(g);
      g.connect(bus);
      o.start(now);
      o.stop(now + 0.25);
      idx++;
    };
    pulse();
    timers.push(setInterval(pulse, intervalMs));
  }

  return () => {
    for (const idT of timers) clearInterval(idT);
    for (const s of stops) s();
    try {
      bus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
      setTimeout(() => { try { bus.disconnect(); } catch { /* noop */ } }, 180);
    } catch {
      /* noop */
    }
  };
}

export const ultronMedia = new UltronMediaEngine();

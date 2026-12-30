import { onBackButtonPress } from '@tauri-apps/api/app';
import '@fontsource-variable/geist';
import '@fontsource-variable/orbitron';
import '@fontsource-variable/space-grotesk';
import '@fontsource/rajdhani/400.css';
import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource-variable/syne';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/noto-sans-tamil';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode, type TouchEvent } from 'react';
import { ArrowUp, BatteryCharging, Brain, Camera, Check, Copy, Crosshair, Disc3, Fingerprint, Flashlight, Fuel, Gauge, GraduationCap, Lock, MessageSquareText, Mic, Newspaper, Orbit, Palette, PersonStanding, Play, Plus, Settings2, ShieldCheck, Sparkles, Square, Sun, Timer, Trash2, VolumeX, X, Zap } from 'lucide-react';
import { openKeyPage } from '../lib/brain';
import { loadFuelState } from '../lib/fuelTracker';
import { detectSwipe, SWIPE_LABELS, type TouchPoint } from '../lib/gestures';
import { resolveAmbientBg, resolveOrbStyle, type AmbientBg, type OrbStyle } from '../lib/hudCores';
import { AMBIENT_CHANNELS } from '../lib/mediaPlayer';
import { PERSONAS, resolvePersona, type PersonaId } from '../lib/personas';
import { allowPilot } from '../lib/pilot';
import { launchBikeHud } from '../lib/pro';
import { isRichReply } from '../lib/richText';
import { playSfx } from '../lib/sfx';
import { addMemory, clearMemories, listMemories, removeMemory } from '../lib/skills';
import { lessons, unlearn, type Lesson } from '../lib/teach';
import { PERF_PROFILES, type PerfMode } from '../lib/themes';
import { AccessHub } from './AccessHub';
import { AutoPilotDeck, type MissionLog } from './AutoPilotDeck';
import { BikeFuelDeck } from './BikeFuelDeck';
import { HoloMediaDeck, HoloMiniPlayer, useUltronMedia } from './MediaDeck';
import { VlcCinemaPlayer } from './VlcCinemaPlayer';
import { RichAnswerCard } from './RichAnswerCard';
import { VoiceRing } from './VoiceRing';

/**
 * The phone's face: one living core, one line of large text, one glass dock in thumb
 * reach. Everything else (chat, auto-pilot, media deck, bike fuel, access hub, memory vault, activity, the PC's vitals) waits in a bottom sheet.
 * Only the layout lives here: UltronPage keeps the brain, voice and state for PC and phone.
 */
type Phase = 'idle' | 'listening' | 'thinking' | 'speaking';
type Line = { role: 'user' | 'ultron' | 'system'; text: string };
export type Sheet = 'chat' | 'autopilot' | 'media' | 'bike' | 'access' | 'memory' | 'activity' | 'pc';
export type SharedPayload = { text?: string; image?: string };

const IDEAS = ['Plan my day', 'What’s the weather today?', 'Explain something new to me'];

/** Subtle native-feeling haptic pulse on touch actions (ignored if unsupported). */
function haptic(ms = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // ignore on devices without vibration permission
  }
}

/** Android's back button closes the top layer (settings, sheet, camera) before leaving the app. */
export function useBack(open: boolean, closeTop: () => void) {
  const close = useRef(closeTop);
  close.current = closeTop;
  useEffect(() => {
    if (!open) return; // nothing to close: Android leaves the app as usual
    const listener = onBackButtonPress(() => close.current());
    return () => void listener.then((l) => l.unregister()).catch(() => undefined);
  }, [open]);
}

function greeting(name: string) {
  const h = new Date().getHours();
  return `Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}${name ? `, ${name}` : ''}`;
}

const TEACH = 'Let me teach you to ';

/** What you taught Ultron, with every step it will do. Nothing to show: nothing on the screen. */
function Lessons({ onRun }: { onRun: (name: string) => void }) {
  const [list, setList] = useState<Lesson[]>([]);
  const load = () => void lessons().then(setList);
  useEffect(load, []);
  if (!list.length) return null;
  return (
    <div className="ph-lessons">
      <h3>Tasks you taught me</h3>
      {list.map((l) => (
        <details key={l.name}>
          <summary>{l.name}</summary>
          <ol>{l.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <div className="ph-give">
            <button onClick={() => onRun(l.name)}><Play size={16} aria-hidden /> Do it</button>
            <button onClick={() => window.confirm(`Forget “${l.name}”?`) && void unlearn(l.name).then(load)}><Trash2 size={16} aria-hidden /> Forget</button>
          </div>
        </details>
      ))}
    </div>
  );
}

/** Interactive on-device Memory Vault inside the mobile bottom sheet. */
function MemoryVault() {
  const [items, setItems] = useState<string[]>(() => listMemories());
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');

  const visible = query.trim()
    ? items.filter((m) => m.toLowerCase().includes(query.trim().toLowerCase()))
    : items;

  const onAdd = (e: FormEvent) => {
    e.preventDefault();
    const res = addMemory(draft);
    if (!res.ok) return setErr(res.error ?? 'Could not save memory.');
    setErr('');
    setDraft('');
    setItems(res.items);
    haptic(10);
  };

  return (
    <div className="ph-vault">
      <form className="ph-vault-add" onSubmit={onAdd}>
        <input
          value={draft}
          onChange={(e) => (setDraft(e.target.value), setErr(''))}
          placeholder="Add a memory (e.g. Bike parked at B2)..."
          autoComplete="off"
        />
        <button type="submit" aria-label="Save memory" disabled={!draft.trim()}><Plus size={18} /></button>
      </form>
      {err && <p className="ph-vault-err" role="alert">{err}</p>}
      {items.length > 3 && (
        <input
          className="ph-vault-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search memories..."
          autoComplete="off"
        />
      )}
      {visible.length ? (
        <>
          <ul className="ph-vault-list">
            {visible.map((m) => (
              <li key={m}>
                <span>{m}</span>
                <button type="button" onClick={() => (haptic(8), setItems(removeMemory(m)))} aria-label={`Delete ${m}`}>
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="ph-vault-clear"
            onClick={() => window.confirm('Clear all saved memories?') && setItems(clearMemories())}
          >
            Clear all ({items.length})
          </button>
        </>
      ) : (
        <p className="ph-empty">
          {items.length ? 'No matching memories.' : 'No memories yet. Add one above or say “Remember that I park on level 3”.'}
        </p>
      )}
    </div>
  );
}

export function PhoneHud(p: {
  phase: Phase;
  linked: boolean;
  local: boolean; // Gemma, on this phone, is answering
  log: Line[];
  heard: string;
  callMe: string;
  look: 'orb' | 'humanoid';
  waking: boolean; // the humanoid is loading
  update: boolean; // a new version is out: a dot on Settings
  vision: boolean;
  pilot: boolean;
  pilotCard: 'old' | 'off' | 'ready' | null; // the pop-up at every switch-on
  onPilot: () => void;
  onPilotCard: (next: 'close' | 'start' | 'coffee') => void;
  draft: string;
  orb: ReactNode;
  activity: ReactNode;
  pc: ReactNode;
  sheet: Sheet | null;
  onSheet: (s: Sheet | null) => void;
  onLook: () => void;
  onThemes?: () => void;
  onVision: () => void;
  onSettings: () => void;
  onCore: () => void;
  onDraft: (s: string) => void;
  onAsk: (s: string) => void;
  persona?: PersonaId;
  onCyclePersona?: () => void;
  onMorningBrief?: () => void;
  sfx?: boolean;
  orbScale?: number;
  textScale?: number;
  shared?: SharedPayload | null;
  onShareAction?: (prompt: string, image?: string) => void;
  onClearShare?: () => void;
  locked?: boolean;
  onUnlock?: () => void;
  tacticalHud?: boolean;
  quickBar?: boolean;
  statusPill?: boolean;
  orbGestures?: boolean;
  ambientBg?: AmbientBg;
  orbStyle?: OrbStyle;
  perf?: PerfMode;
  replyMs?: number | null;
  onSpeakReply?: (text: string) => void;
  autoPilot?: boolean;
  onToggleAutoPilot?: (on: boolean) => void;
  runningMission?: string | null;
  missionLog?: MissionLog[];
  onLaunchMission?: (task: string) => void;
  onCheckUpgrade?: () => void;
  onAiGatherFeatures?: (focus?: string) => void;
  hasAiKey?: boolean;
  aiNames?: string[];
  onOpenAiKeys?: () => void;
  accentHex?: string;
}) {
  const { phase, log } = p;
  const chatRef = useRef<HTMLDivElement>(null);
  const [talked, setTalked] = useState(false); // since opening: old history isn't a headline
  const [torchOn, setTorchOn] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [islandToast, setIslandToast] = useState<string>('');
  const [batteryPct, setBatteryPct] = useState<number | null>(null);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  );
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  const touchStartRef = useRef<TouchPoint | null>(null);
  const swipedRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sfxOn = p.sfx !== false;
  const tacticalOn = p.tacticalHud !== false;
  const gesturesOn = p.orbGestures !== false;
  const ambient = resolveAmbientBg(p.ambientBg);
  const activeCore = p.look === 'humanoid' ? 'HUMANOID' : resolveOrbStyle(p.orbStyle).toUpperCase();
  const activePersona = PERSONAS[resolvePersona(p.persona)];

  const flashIsland = (msg: string) => {
    setIslandToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setIslandToast(''), 1700);
  };

  useEffect(() => {
    if (phase === 'thinking' || phase === 'speaking') setTalked(true); // an instant answer never thinks
  }, [phase]);
  useEffect(() => {
    if (p.sheet === 'chat') chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight });
  }, [p.sheet, log]);

  // Live telemetry for Tactical HUD Corners (battery, clock, network) — ultra low power.
  useEffect(() => {
    if (!tacticalOn) return;
    const tick = () => setClockText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    tick();
    const id = setInterval(tick, 30_000);
    const onNet = () => setOnline(navigator.onLine);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);

    let bat: { level: number; addEventListener?: (e: string, fn: () => void) => void; removeEventListener?: (e: string, fn: () => void) => void } | null = null;
    const updateBat = () => bat && setBatteryPct(Math.round(bat.level * 100));
    const nav = navigator as Navigator & { getBattery?: () => Promise<typeof bat> };
    nav.getBattery?.().then((b) => {
      if (!b) return;
      bat = b;
      updateBat();
      b.addEventListener?.('levelchange', updateBat);
    }).catch(() => undefined);

    return () => {
      clearInterval(id);
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
      bat?.removeEventListener?.('levelchange', updateBat);
    };
  }, [tacticalOn]);

  useEffect(() => () => { if (toastTimerRef.current) clearTimeout(toastTimerRef.current); }, []);

  const last = log[log.length - 1];
  const reply = [...log].reverse().find((l) => l.role === 'ultron' && l.text)?.text ?? '';
  const asked = [...log].reverse().find((l) => l.role === 'user')?.text ?? '';
  const waiting = phase === 'thinking' && !(last?.role === 'ultron' && last.text);
  const head = p.heard || (waiting ? asked : talked && reply ? reply : p.vision ? '' : greeting(p.callMe));
  const showRichCard = !p.vision && !p.heard && !waiting && talked && !!reply && isRichReply(reply);
  const size = head.length < 70 ? 'l' : head.length < 190 ? 'm' : 's';
  const state = { idle: gesturesOn ? 'Tap to talk · Swipe orb' : 'Tap the core to talk', listening: 'Listening', thinking: p.local ? 'Thinking on this phone. The first answer takes the longest.' : 'Thinking', speaking: 'Speaking' }[phase];
  const busy = phase === 'thinking' || phase === 'speaking';
  const typed = !!p.draft.trim();
  const note = last?.role === 'system' ? last.text : p.waking ? 'The humanoid is loading. It needs the internet for that.' : '';

  const runQuick = (cmd: string) => {
    haptic(10);
    playSfx('tap', sfxOn);
    p.onAsk(p.linked ? `${cmd} on my phone` : cmd);
  };

  const toggleTorch = () => {
    const next = !torchOn;
    setTorchOn(next);
    runQuick(next ? 'turn on the flashlight' : 'turn off the flashlight');
  };

  const copyLine = (idx: number, text: string) => {
    if (!text) return;
    haptic(10);
    playSfx('tap', sfxOn);
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((c) => (c === idx ? null : c)), 1400);
    }).catch(() => undefined);
  };

  const onOrbTouchStart = (e: TouchEvent<HTMLButtonElement>) => {
    if (!gesturesOn || e.touches.length !== 1) return;
    const t = e.touches[0];
    swipedRef.current = false;
    touchStartRef.current = { x: t.clientX, y: t.clientY, at: Date.now() };
  };

  const onOrbTouchEnd = (e: TouchEvent<HTMLButtonElement>) => {
    if (!gesturesOn || !touchStartRef.current || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dir = detectSwipe(touchStartRef.current, { x: t.clientX, y: t.clientY, at: Date.now() });
    touchStartRef.current = null;
    if (!dir) return;
    swipedRef.current = true;
    haptic(14);
    playSfx('wake', sfxOn);
    flashIsland(SWIPE_LABELS[dir]);
    if (dir === 'up') p.onSheet('chat');
    else if (dir === 'left') p.onVision();
    else if (dir === 'right') p.onCyclePersona?.();
    else if (dir === 'down') p.onMorningBrief?.();
  };

  const onOrbClick = () => {
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }
    haptic(16);
    playSfx(phase === 'idle' ? 'listen' : 'tap', sfxOn);
    p.onCore();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!typed) return;
    haptic(12);
    playSfx('send', sfxOn);
    p.onAsk(p.draft.trim());
    p.onDraft('');
    (document.activeElement as HTMLElement | null)?.blur(); // keyboard away: the answer needs the room
  };

  const hudScaleStyle = {
    '--orb-scale': String(p.orbScale ?? 1),
    '--text-scale': String(p.textScale ?? 1),
  } as CSSProperties;

  const mediaSnap = useUltronMedia();
  const playingTitle = mediaSnap.playing
    ? mediaSnap.mode === 'track' && mediaSnap.index >= 0
      ? mediaSnap.tracks[mediaSnap.index]?.title
      : AMBIENT_CHANNELS.find((c) => c.id === mediaSnap.ambientId)?.title
    : '';
  const islandExpanded = !!islandToast || phase !== 'idle' || p.pilot || !!p.autoPilot || !!p.runningMission || p.vision || !!playingTitle;
  const prof = PERF_PROFILES[p.perf ?? 'balanced'];
  const perfTag = prof.activeMs <= 17 ? '60 FPS' : `${Math.round(1000 / prof.activeMs)} FPS`;

  return (
    <div className={`ph ${p.vision ? 'ph-seeing' : ''} ph-bg-${ambient}`} style={hudScaleStyle}>
      <style>{CSS}</style>
      {ambient === 'aurora' && <div className="ph-aura" aria-hidden />}
      {ambient === 'starfield' && <div className="ph-stars" aria-hidden />}
      {ambient === 'grid' && <div className="ph-cgrid" aria-hidden />}

      {tacticalOn && !p.vision && (
        <div className="ph-tac" aria-hidden>
          <span className="ph-brk ph-brk-tl"><i>{p.linked ? 'PC·SYNC' : online ? 'SYS·ON' : 'OFFLINE'}</i><b>{clockText}</b></span>
          <span className="ph-brk ph-brk-tr"><b>{batteryPct !== null ? `PWR ${batteryPct}%` : 'PWR OK'}</b><i>{p.autoPilot ? 'AUTOPILOT' : activePersona.short.toUpperCase()}</i></span>
          <span className="ph-brk ph-brk-bl"><i>{activeCore} · {perfTag}</i></span>
          <span className="ph-brk ph-brk-br"><i>{p.replyMs ? `LAT ${(p.replyMs / 1000).toFixed(1)}s` : gesturesOn ? 'SWIPE HUD' : 'HUD ACTIVE'}</i></span>
        </div>
      )}

      {p.statusPill !== false && (
        <div className={`ph-island-wrap ${islandExpanded ? 'expanded' : ''}`}>
          <button
            type="button"
            className={`ph-island ph-island-${phase} ${islandToast ? 'toast' : ''}`}
            onClick={() => {
              haptic(10);
              playSfx('tap', sfxOn);
              if (phase !== 'idle') p.onCore();
              else if (p.runningMission || p.autoPilot) p.onSheet('autopilot');
              else if (playingTitle) p.onSheet('media');
              else p.onCyclePersona?.();
            }}
            aria-label="Live status pill"
          >
            {islandToast ? (
              <span className="ph-isl-txt">{islandToast}</span>
            ) : p.runningMission ? (
              <>
                <span className="ph-isl-spin" aria-hidden />
                <span className="ph-isl-txt">⚡ {p.runningMission.slice(0, 20)}</span>
              </>
            ) : phase === 'listening' ? (
              <>
                <span className="ph-isl-bars" aria-hidden><i /><i /><i /><i /></span>
                <span className="ph-isl-txt">Listening…</span>
                <span className="ph-isl-stop"><Square size={10} fill="currentColor" /></span>
              </>
            ) : phase === 'thinking' ? (
              <>
                <span className="ph-isl-spin" aria-hidden />
                <span className="ph-isl-txt">{p.local ? 'Local AI…' : 'Thinking…'}</span>
                <span className="ph-isl-stop"><Square size={10} fill="currentColor" /></span>
              </>
            ) : phase === 'speaking' ? (
              <>
                <span className="ph-isl-bars warm" aria-hidden><i /><i /><i /><i /></span>
                <span className="ph-isl-txt">Speaking</span>
                <span className="ph-isl-stop"><Square size={10} fill="currentColor" /></span>
              </>
            ) : p.pilot || p.autoPilot ? (
              <>
                <span className="ph-isl-dot on" />
                <span className="ph-isl-txt">⚡ AutoPilot Active</span>
              </>
            ) : p.vision ? (
              <>
                <span className="ph-isl-dot on" />
                <span className="ph-isl-txt">Vision Live</span>
              </>
            ) : playingTitle ? (
              <>
                <span className="ph-isl-bars warm" aria-hidden><i /><i /><i /><i /></span>
                <span className="ph-isl-txt">♪ {playingTitle.slice(0, 22)}</span>
              </>
            ) : (
              <>
                <span className={`ph-isl-dot ${p.linked ? 'on' : ''}`} />
                <span className="ph-isl-txt">{activePersona.short} · Ready</span>
              </>
            )}
          </button>
        </div>
      )}

      <header className="ph-top">
        <div className="ph-id">
          <b>ULTRON</b>
          <span className={p.linked ? 'on' : ''}>{p.linked ? 'Linked to your PC' : `${activePersona.short} · Mobile`}</span>
        </div>
        {p.onThemes && (
          <button className="ph-ico" onClick={() => (haptic(8), playSfx('tap', sfxOn), p.onThemes?.())} aria-label="Themes">
            <Palette size={21} />
          </button>
        )}
        <button className="ph-ico" onClick={() => (haptic(8), playSfx('tap', sfxOn), p.onSheet('media'))} aria-label="Holo Media Player">
          <Disc3 size={21} />
        </button>
        <button className="ph-ico" onClick={() => (haptic(8), playSfx('tap', sfxOn), p.onLook())} aria-label={p.look === 'orb' ? 'Show the humanoid' : 'Show the orb'}>
          {p.look === 'orb' ? <PersonStanding size={22} /> : <Orbit size={22} />}
        </button>
        <button className="ph-ico" onClick={() => (haptic(8), playSfx('tap', sfxOn), p.onSheet('chat'))} aria-label="Chat and memory">
          <MessageSquareText size={22} />
        </button>
        <button className={`ph-ico ${p.update ? 'ph-dot' : ''}`} onClick={() => (haptic(8), playSfx('tap', sfxOn), p.onSettings())} aria-label={p.update ? 'Settings, an update is ready' : 'Settings'}>
          <Settings2 size={22} />
        </button>
      </header>

      <button
        className="ph-core"
        onTouchStart={onOrbTouchStart}
        onTouchEnd={onOrbTouchEnd}
        onClick={onOrbClick}
        aria-label={phase === 'idle' ? 'Start talking' : phase === 'listening' ? 'Stop listening' : 'Interrupt'}
      >
        <VoiceRing phase={phase} saver={p.perf === 'saver'} />
        <svg viewBox="0 0 400 400" aria-hidden>
          <circle cx="200" cy="200" r="190" strokeWidth="6" strokeDasharray="1 8.95" />
          <circle cx="200" cy="200" r="176" strokeWidth="1.5" strokeDasharray="120 1000" className="arc" />
        </svg>
        {p.orb}
      </button>

      {(head || note) && (
        <section className={`ph-say ${showRichCard ? 'ph-say-rich' : ''}`} aria-live="polite">
          <p className="ph-state">{state}</p>
          {showRichCard ? (
            <RichAnswerCard
              text={reply}
              onSpeak={p.onSpeakReply}
              onExpand={() => p.onSheet('chat')}
            />
          ) : (
            head && <p className={`ph-head ph-${size} ${waiting ? 'ph-wait' : ''}`}>{head}</p>
          )}
          {note && <p className="ph-note" role="status">{note}</p>}
        </section>
      )}

      {p.shared && (p.shared.text || p.shared.image) && (
        <section className="ph-share" aria-label="Shared to Ultron">
          <div className="ph-share-top">
            {p.shared.image && <img src={`data:image/jpeg;base64,${p.shared.image}`} alt="Shared preview" />}
            <div className="ph-share-copy">
              <b>Shared to Ultron</b>
              <p>{p.shared.text ? p.shared.text.slice(0, 140) : 'Image ready for AI analysis'}</p>
            </div>
            <button type="button" className="ph-ico" onClick={p.onClearShare} aria-label="Dismiss shared item"><X size={18} /></button>
          </div>
          <div className="ph-share-acts">
            {p.shared.image ? (
              <>
                <button type="button" onClick={() => p.onShareAction?.('Describe and explain this image clearly.', p.shared?.image)}>Explain</button>
                <button type="button" onClick={() => p.onShareAction?.('Translate any text in this image into simple Tamil and English.', p.shared?.image)}>தமிழ் Translate</button>
                <button type="button" onClick={() => p.onShareAction?.('Extract all important text or numbers from this image.', p.shared?.image)}>Extract Text</button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => p.onShareAction?.(`Summarize this concisely:\n\n${p.shared?.text}`)}>Summarize</button>
                <button type="button" onClick={() => p.onShareAction?.(`Translate and explain this in simple Tamil:\n\n${p.shared?.text}`)}>தமிழ் Translate</button>
                <button type="button" onClick={() => p.onShareAction?.(`Explain this clearly step by step:\n\n${p.shared?.text}`)}>Explain</button>
              </>
            )}
          </div>
        </section>
      )}

      {!p.vision && <HoloMiniPlayer onOpen={() => p.onSheet('media')} sfx={sfxOn} />}

      {!p.vision && p.quickBar !== false && (
        <div className="ph-ideas ph-quick" aria-label="Mobile quick actions">
          <button className={p.autoPilot || p.pilot ? 'on' : ''} onClick={() => (haptic(10), playSfx('tap', sfxOn), p.onSheet('autopilot'))}><Zap size={15} aria-hidden /> {p.autoPilot ? 'AutoPilot ON' : 'AutoPilot'}</button>
          <button className={mediaSnap.playing ? 'on' : ''} onClick={() => (haptic(10), playSfx('tap', sfxOn), p.onSheet('media'))}><Disc3 size={15} aria-hidden /> Media</button>
          <button onClick={() => (haptic(10), playSfx('tap', sfxOn), p.onSheet('bike'))}><Fuel size={15} aria-hidden /> Bike Fuel</button>
          <button onClick={() => (haptic(12), playSfx('wake', sfxOn), void launchBikeHud(loadFuelState().bikeName, p.accentHex || '#ff2a1f'))}><Gauge size={15} aria-hidden /> Speed HUD</button>
          <button onClick={() => (haptic(10), playSfx('tap', sfxOn), p.onSheet('access'))}><ShieldCheck size={15} aria-hidden /> All Access</button>
          {p.onMorningBrief && (
            <button onClick={() => (haptic(12), playSfx('wake', sfxOn), p.onMorningBrief?.())}><Sun size={15} aria-hidden /> Brief</button>
          )}
          {p.onCyclePersona && (
            <button className="on" onClick={() => (haptic(10), playSfx('tap', sfxOn), p.onCyclePersona?.())}><Sparkles size={15} aria-hidden /> {activePersona.short}</button>
          )}
          <button onClick={() => (haptic(8), playSfx('tap', sfxOn), p.onSheet('memory'))}><Brain size={15} aria-hidden /> Memory</button>
          <button className={torchOn ? 'on' : ''} onClick={toggleTorch}><Flashlight size={15} aria-hidden /> {torchOn ? 'Torch On' : 'Torch'}</button>
          <button onClick={() => runQuick("what's my battery")}><BatteryCharging size={15} aria-hidden /> Battery</button>
          <button onClick={() => runQuick('set a timer for 5 minutes')}><Timer size={15} aria-hidden /> 5m Timer</button>
          <button onClick={() => runQuick('mute the volume')}><VolumeX size={15} aria-hidden /> Mute</button>
          <button onClick={() => (haptic(10), playSfx('tap', sfxOn), p.onAsk('What’s in the news today?'))}><Newspaper size={15} aria-hidden /> News</button>
          {!talked && (
            <>
              <button onClick={() => (haptic(10), p.onVision())}><Camera size={15} aria-hidden /> Camera AI</button>
              <button onClick={() => (haptic(10), p.onDraft(TEACH), document.getElementById('ph-input')?.focus())}><GraduationCap size={15} aria-hidden /> Teach</button>
              {IDEAS.map((i) => <button key={i} onClick={() => (haptic(10), p.onAsk(i))}>{i}</button>)}
            </>
          )}
        </div>
      )}

      <form className={`ph-dock ph-dock-${phase}`} onSubmit={submit}>
        <button type="button" className={`ph-ico ${p.vision ? 'on' : ''}`} onClick={() => (haptic(10), playSfx('tap', sfxOn), p.onVision())} aria-pressed={p.vision} aria-label={p.vision ? 'Close the camera' : 'Open the camera'}>
          <Camera size={22} />
        </button>
        <button type="button" className={`ph-ico ${p.pilot || p.autoPilot ? 'on' : ''}`} onClick={() => (haptic(10), playSfx('tap', sfxOn), p.onSheet('autopilot'))} aria-pressed={p.pilot || !!p.autoPilot} aria-label="Open Auto-Pilot Deck">
          <Crosshair size={22} />
        </button>
        <label className="sr-only" htmlFor="ph-input">Message Ultron</label>
        <input id="ph-input" value={p.draft} onChange={(e) => p.onDraft(e.target.value)} placeholder={p.pilot || p.autoPilot ? 'Auto-Pilot mission or ask…' : p.vision ? 'Ask about this' : `Ask ${activePersona.short} (EN / தமிழ்)`} autoComplete="off" enterKeyHint="send" />
        {typed ? (
          <button type="submit" className="ph-go" aria-label="Send"><ArrowUp size={24} /></button>
        ) : (
          <button type="button" className="ph-go" onClick={() => (haptic(16), playSfx(phase === 'idle' ? 'listen' : 'tap', sfxOn), p.onCore())} aria-label={busy ? 'Stop' : phase === 'listening' ? 'Stop listening' : 'Talk'}>
            {busy ? <Square size={18} fill="currentColor" /> : phase === 'listening' ? <span className="ph-bars" aria-hidden><i /><i /><i /><i /></span> : <Mic size={24} />}
          </button>
        )}
      </form>

      {p.sheet && (
        <div className="ph-scrim" onClick={() => p.onSheet(null)}>
          <section className="ph-sheet" role="dialog" aria-label="Chat, auto-pilot, media, memory and activity" onClick={(e) => e.stopPropagation()}>
            <header>
              <div className="ph-tabs" role="tablist">
                {(['chat', 'autopilot', 'media', 'bike', 'access', 'memory', 'activity', 'pc'] as const).map((t) => (
                  <button key={t} role="tab" aria-selected={p.sheet === t} onClick={() => p.onSheet(t)}>
                    {{ chat: 'Chat', autopilot: 'Pilot', media: 'Media', bike: 'Bike', access: 'Access', memory: 'Memory', activity: 'Activity', pc: 'PC' }[t]}
                  </button>
                ))}
              </div>
              <button className="ph-ico" onClick={() => p.onSheet(null)} aria-label="Close"><X size={22} /></button>
            </header>
            <div className="ph-body" ref={chatRef} role="tabpanel">
              {p.sheet === 'chat' &&
                (log.length ? (
                  log.map((l, i) => (
                    <div key={i} className={`ph-msg ph-${l.role}`}>
                      {l.role === 'ultron' && l.text && isRichReply(l.text) ? (
                        <RichAnswerCard text={l.text} compact />
                      ) : (
                        <span>{l.text || '···'}</span>
                      )}
                      {l.role === 'ultron' && l.text && (
                        <button type="button" className="ph-copy" onClick={() => copyLine(i, l.text)} aria-label="Copy reply">
                          {copiedIdx === i ? <><Check size={13} aria-hidden /> Copied</> : <><Copy size={13} aria-hidden /> Copy</>}
                        </button>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="ph-empty">Your chats with Ultron show up here.</p>
                ))}
              {p.sheet === 'autopilot' && (
                <AutoPilotDeck
                  autoPilot={!!p.autoPilot}
                  onToggleAutoPilot={(on) => p.onToggleAutoPilot?.(on)}
                  runningMission={p.runningMission ?? null}
                  history={p.missionLog ?? []}
                  onLaunchMission={(task) => {
                    p.onSheet(null);
                    p.onLaunchMission?.(task);
                  }}
                  onTeachMacro={() => {
                    p.onSheet(null);
                    p.onDraft(TEACH);
                    setTimeout(() => document.getElementById('ph-input')?.focus(), 80);
                  }}
                  upgradeAvailable={p.update}
                  onCheckUpgrade={() => {
                    p.onSheet(null);
                    p.onCheckUpgrade?.();
                  }}
                  onAiGatherFeatures={(focus) => {
                    p.onSheet(null);
                    p.onAiGatherFeatures?.(focus);
                  }}
                  hasAiKey={p.hasAiKey}
                  aiNames={p.aiNames}
                  onOpenAiKeys={() => {
                    p.onSheet(null);
                    p.onOpenAiKeys?.();
                  }}
                  onOpenAccess={() => p.onSheet('access')}
                  sfx={sfxOn}
                />
              )}
              {p.sheet === 'media' && <HoloMediaDeck sfx={sfxOn} />}
              {p.sheet === 'bike' && <BikeFuelDeck sfx={sfxOn} accent={p.accentHex || '#ff2a1f'} />}
              {p.sheet === 'access' && <AccessHub sfx={sfxOn} />}
              {p.sheet === 'memory' && <MemoryVault />}
              {p.sheet === 'activity' && p.activity}
              {p.sheet === 'pc' && p.pc}
            </div>
          </section>
        </div>
      )}

      <VlcCinemaPlayer snap={mediaSnap} sfx={sfxOn} />

      {p.locked && (
        <div className="ph-lock" role="dialog" aria-modal="true" aria-label="Ultron Mobile Locked">
          <div className="ph-lock-orb" aria-hidden><Lock size={34} /></div>
          <h2>U·L·T·R·O·N</h2>
          <p>Protected by Biometric App Lock</p>
          <button type="button" className="ph-start ph-lock-btn" onClick={p.onUnlock}>
            <Fingerprint size={20} aria-hidden /> Unlock Ultron
          </button>
        </div>
      )}

      {p.pilotCard && (
        <div className="ph-scrim" onClick={() => p.onPilotCard('close')}>
          <section className="ph-sheet ph-pilot" role="dialog" aria-label="Pilot" onClick={(e) => e.stopPropagation()}>
            <header>
              <h2>Pilot is a premium feature. You get it free.</h2>
              <button className="ph-ico" onClick={() => p.onPilotCard('close')} aria-label="Close"><X size={22} /></button>
            </header>
            <p>One person builds this. If it helps you, please give something back: a star costs nothing, a chai is ₹50, a coffee ₹200.</p>
            <div className="ph-give">
              <button onClick={() => void openKeyPage('star')}>⭐ Give a star</button>
              <button onClick={() => p.onPilotCard('coffee')}>☕ Chai or coffee</button>
            </div>
            {p.pilotCard === 'old' ? (
              <p>Pilot needs Android 11 or newer.</p>
            ) : p.pilotCard === 'off' ? (
              <>
                <p>First, allow it once: in Android’s Accessibility settings, open <b>Ultron Pilot</b> and switch it on. Then come back here.</p>
                <p className="ph-fine">Already on, or does Android say it’s malfunctioning? Switch it off and on again.</p>
                <p className="ph-fine">Is it greyed out? Open Ultron’s App info in Android settings, tap the three dots, then “Allow restricted settings”.</p>
                <button className="ph-start" onClick={() => void allowPilot()}>Open Android settings</button>
              </>
            ) : (
              <>
                <p className="ph-fine">Pilot sends the words on your screen to the AI you chose. It asks before it sends, buys or deletes, never types passwords, and stays out of banking apps. Stop it with STOP.</p>
                <button className="ph-start" onClick={() => p.onPilotCard('start')}>Start Pilot</button>
                <Lessons onRun={(name) => (p.onPilotCard('close'), p.onAsk(name))} />
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

const CSS = `
.jv-phone{--text:var(--text,#fff3f0);--muted:var(--muted,#cdaea9);--glass:var(--glass,rgba(34,12,12,.64));--edge:rgba(255,255,255,.13);--warm:var(--warm,#ff9a5a);--spring:cubic-bezier(.2,.9,.25,1.15);
  background:var(--bg,#050102);font-family:var(--hud-font,"Geist Variable",Roboto,system-ui,sans-serif);-webkit-tap-highlight-color:transparent;transition:background .35s ease}
.jv-phone .jv-splash .jv-brand{font:300 30px/1 var(--hud-font,"Geist Variable",sans-serif);letter-spacing:.34em;margin-right:-.34em}
.jv-phone .jv-splash .jv-sub{font-family:var(--hud-font,"Geist Variable",sans-serif)}
.jv-phone button:active{opacity:.65}
.jv-phone .jv-grid{display:none}
.ph{position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;contain:layout style;
  padding:max(env(safe-area-inset-top),36px) 0 max(env(safe-area-inset-bottom),20px)}
.ph>*{position:relative}
.ph-aura{position:absolute!important;inset:0;z-index:-1;pointer-events:none;overflow:hidden;transition:opacity .8s;opacity:.55}
.ph-aura::before,.ph-aura::after{content:"";position:absolute;width:130vw;height:62vh;left:-15vw;bottom:-34vh;border-radius:50%;will-change:transform;
  background:radial-gradient(closest-side,color-mix(in srgb,var(--acc) 62%,transparent),transparent);animation:ph-drift 13s ease-in-out infinite alternate}
.ph-aura::after{width:90vw;height:44vh;left:35vw;bottom:-26vh;background:radial-gradient(closest-side,color-mix(in srgb,var(--warm) 42%,transparent),transparent);animation:ph-drift 9s ease-in-out infinite alternate-reverse}
.jv-listening .ph-aura,.jv-speaking .ph-aura{opacity:1}
.jv-thinking .ph-aura{opacity:.85}
.jv-thinking .ph-aura::before,.jv-thinking .ph-aura::after{animation-duration:2.4s}
@keyframes ph-drift{from{transform:translate3d(-7%,4%,0) scale(1)}to{transform:translate3d(9%,-7%,0) scale(1.12)}}
.jv-look-humanoid .ph-aura{opacity:.35}
.jv-saver .ph-aura{display:none}
.jv-saver .ph-dock{backdrop-filter:none;background:var(--sheet,#170808)}
.ph-top{display:flex;align-items:center;gap:4px;padding:8px 12px 8px 22px}
.ph-id{flex:1;min-width:0}
.ph-id b{display:block;font-weight:500;font-size:15px;letter-spacing:.26em}
.ph-id span{display:flex;align-items:center;gap:7px;margin-top:3px;font-size:13px;color:var(--muted)}
.ph-id span::before{content:"";width:7px;height:7px;border-radius:50%;border:1.5px solid var(--muted)}
.ph-id span.on::before{border-color:#4be08a;background:#4be08a}
.ph-ico{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--text);transition:background .2s,opacity .12s}
.ph-ico.on{background:var(--text);color:var(--bg,#050102)}
.ph-dot{position:relative}.ph-dot::after{content:"";position:absolute;top:9px;right:9px;width:9px;height:9px;border-radius:50%;background:color-mix(in srgb,var(--acc) 60%,var(--warm));box-shadow:0 0 0 2px var(--bg,#050102)}
.ph-core{align-self:center;flex:0 1 auto;display:block;width:min(calc(100vw * var(--orb-scale,1)),calc(50dvh * var(--orb-scale,1)));aspect-ratio:1;min-height:0;margin:auto 0 0;padding:0;border:0;background:none;border-radius:50%;transition:width .2s ease}
.ph-core .jv-canvas{position:absolute;inset:0;width:100%;height:100%}
/* no taps: as it turns, the ring's square corners reach over the top buttons */
.ph-core svg{pointer-events:none;position:absolute;inset:3%;width:94%;height:94%;fill:none;stroke:var(--acc);opacity:.34;animation:jv-rot 90s linear infinite;transition:opacity .5s}
.ph-core svg .arc{opacity:0;transition:opacity .4s;transform-origin:center;stroke:var(--warm);stroke-linecap:round}
.jv-thinking .ph-core svg{opacity:.8}
.jv-thinking .ph-core svg .arc{opacity:1;animation:jv-rot 1.3s linear infinite}
.jv-look-humanoid .ph-core{opacity:0;flex:1 1 auto;height:0}
.jv-look-humanoid .ph::after{content:"";position:absolute;inset:auto 0 0;height:52%;z-index:-1;background:linear-gradient(transparent,color-mix(in srgb,var(--bg,#050102) 92%,transparent) 62%);pointer-events:none}
.ph-say{flex:0 1 auto;min-height:0;display:flex;flex-direction:column;align-items:center;padding:4px 26px 18px;margin-bottom:auto;text-align:center}
.jv-look-humanoid .ph-say{margin-bottom:0}
.ph-state{margin:0 0 10px;font-size:14px;color:var(--muted)}
.jv-listening .ph-state,.jv-speaking .ph-state{color:color-mix(in srgb,var(--acc) 45%,#fff)}
.ph-head{margin:0;max-width:34ch;min-height:0;overflow-y:auto;overflow-wrap:anywhere;text-wrap:balance;font-weight:300;letter-spacing:-.02em;color:var(--text);scrollbar-width:none;animation:ph-up .5s var(--spring)}
.ph-l{font-size:calc(33px * var(--text-scale,1));line-height:1.16}.ph-m{font-size:calc(23px * var(--text-scale,1));line-height:1.32;letter-spacing:-.01em}.ph-s{max-height:30dvh;font-size:calc(18px * var(--text-scale,1));line-height:1.45;font-weight:400;letter-spacing:0;text-wrap:pretty}
.ph-wait{background:linear-gradient(100deg,rgba(255,243,240,.62) 35%,#fff 50%,rgba(255,243,240,.62) 65%) 0/260% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:ph-shine 1.7s linear infinite}
@keyframes ph-shine{from{background-position:130% 0}to{background-position:-30% 0}}
@keyframes ph-up{from{opacity:0;transform:translateY(14px)}}
.ph-note{margin:14px 0 0;padding:10px 16px;border-radius:16px;background:var(--glass);font-size:14px;line-height:1.45;color:var(--text)}
.ph-share{margin:0 14px 10px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--acc) 55%,var(--edge));border-radius:22px;background:var(--glass);backdrop-filter:blur(18px);display:flex;flex-direction:column;gap:10px;animation:ph-up .3s var(--spring)}
.ph-share-top{display:flex;align-items:center;gap:10px}
.ph-share-top img{width:46px;height:46px;border-radius:12px;object-fit:cover;flex:none;border:1px solid var(--edge)}
.ph-share-copy{flex:1;min-width:0}
.ph-share-copy b{display:block;font-size:13px;letter-spacing:.04em;color:color-mix(in srgb,var(--acc) 55%,var(--text))}
.ph-share-copy p{margin:2px 0 0;font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ph-share-acts{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none}
.ph-share-acts button{flex:none;height:36px;padding:0 14px;border:1px solid var(--edge);border-radius:18px;background:var(--card,#1d0b0b);color:var(--text);font:500 13px var(--hud-font,"Geist Variable",sans-serif)}
.ph-vault{display:flex;flex-direction:column;gap:12px}
.ph-vault-add{display:flex;gap:8px}
.ph-vault-add input,.ph-vault-search{flex:1;min-width:0;height:46px;padding:0 14px;border:1px solid var(--edge);border-radius:16px;background:var(--card,#1d0b0b);color:var(--text);font:400 15px var(--hud-font,"Geist Variable",sans-serif)}
.ph-vault-add button{flex:none;width:46px;height:46px;border:0;border-radius:16px;background:var(--acc);color:#fff;display:grid;place-items:center}
.ph-vault-add button:disabled{opacity:.4}
.ph-vault-err{margin:0;font-size:13px;color:#ff8a80}
.ph-vault-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.ph-vault-list li{display:flex;align-items:center;gap:10px;padding:12px 14px;border:1px solid var(--edge);border-radius:16px;background:rgba(255,255,255,.04);font-size:15px;line-height:1.4}
.ph-vault-list li span{flex:1;min-width:0;overflow-wrap:anywhere}
.ph-vault-list li button{flex:none;width:36px;height:36px;border:0;border-radius:50%;background:rgba(255,255,255,.06);color:var(--muted);display:grid;place-items:center}
.ph-vault-clear{align-self:center;height:40px;padding:0 18px;border:1px solid var(--edge);border-radius:20px;background:none;color:var(--muted);font:500 13px var(--hud-font,"Geist Variable",sans-serif)}
.ph-lock{position:fixed;inset:0;z-index:40;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:32px;background:radial-gradient(circle at 50% 38%,color-mix(in srgb,var(--acc) 22%,var(--bg,#050102)),var(--bg,#050102) 72%);text-align:center}
.ph-lock-orb{width:84px;height:84px;border-radius:50%;display:grid;place-items:center;border:1.5px solid var(--acc);background:color-mix(in srgb,var(--acc) 14%,var(--bg,#050102));color:var(--text);box-shadow:0 0 36px color-mix(in srgb,var(--acc) 45%,transparent)}
.ph-lock h2{margin:6px 0 0;font:300 28px/1 var(--hud-font,"Geist Variable",sans-serif);letter-spacing:.34em;margin-right:-.34em;color:var(--text)}
.ph-lock p{margin:0 0 12px;font-size:15px;color:var(--muted)}
.ph-lock-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;padding:0 28px;margin:0}
.ph-ideas{flex:none;display:flex;gap:8px;overflow-x:auto;padding:0 16px 14px;scrollbar-width:none;scroll-snap-type:x proximity;scroll-padding:16px}
.ph-ideas button,.pv-asks button{flex:none;display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 16px;border:1px solid var(--edge);border-radius:22px;background:var(--glass);color:var(--text);font:400 14px var(--hud-font,"Geist Variable",sans-serif);scroll-snap-align:start;transition:background .2s,border-color .2s,color .2s}
.ph-ideas button.on{background:color-mix(in srgb,var(--acc) 28%,var(--card,#1d0b0b));border-color:color-mix(in srgb,var(--acc) 75%,#fff);color:#fff}
.ph-dock{flex:none;display:flex;align-items:center;gap:4px;margin:0 14px 6px;padding:7px;border-radius:36px;background:var(--glass);backdrop-filter:blur(22px) saturate(1.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px var(--edge),0 12px 40px rgba(0,0,0,.5)}
.ph-dock::before{content:"";position:absolute;inset:-14px 6%;z-index:-1;border-radius:50px;background:linear-gradient(90deg,var(--acc),var(--warm),var(--acc)) 0/200% 100%;filter:blur(24px);opacity:.16;transition:opacity .5s;animation:ph-flow 5s linear infinite}
.ph-dock-listening::before,.ph-dock-speaking::before{opacity:.45}
.ph-dock-thinking::before{opacity:.5;animation-duration:1.4s}
@keyframes ph-flow{to{background-position:200% 0}}
.ph-dock input{flex:1;min-width:0;height:56px;padding:0 6px;border:0;background:none;color:var(--text);font:400 17px var(--hud-font,"Geist Variable",sans-serif)}
.ph-dock input:focus-visible{outline:none!important}
.ph-dock:focus-within{box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--acc) 70%,#fff),0 12px 40px rgba(0,0,0,.5)}
.ph-dock input::placeholder{color:var(--muted);opacity:1}
.ph-go{flex:none;display:grid;place-items:center;width:56px;height:56px;padding:0;border:0;border-radius:50%;color:#fff;background:linear-gradient(150deg,color-mix(in srgb,var(--acc) 78%,var(--warm)),color-mix(in srgb,var(--acc) 72%,#000));box-shadow:inset 0 1px 1px rgba(255,255,255,.4);transition:border-radius .35s var(--spring)}
.ph-dock-thinking .ph-go,.ph-dock-speaking .ph-go{border-radius:19px}
.ph-bars{display:flex;align-items:center;gap:4px;height:24px}
.ph-bars i{width:4px;height:100%;border-radius:2px;background:#fff;transform:scaleY(.3);animation:ph-bar .8s ease-in-out infinite alternate}
.ph-bars i:nth-child(2){animation-delay:-.5s}.ph-bars i:nth-child(3){animation-delay:-.2s}.ph-bars i:nth-child(4){animation-delay:-.7s}
@keyframes ph-bar{to{transform:scaleY(1)}}
.ph-scrim{position:absolute!important;inset:0;z-index:5;display:flex;align-items:flex-end;background:rgba(0,0,0,.6);animation:jv-fade .2s}
.ph-sheet{display:flex;flex-direction:column;width:100%;height:78dvh;contain:layout style;border-radius:32px 32px 0 0;background:var(--sheet,#170808);box-shadow:inset 0 1px 0 rgba(255,255,255,.14);animation:ph-rise .42s cubic-bezier(.2,.9,.25,1)}
@keyframes ph-rise{from{transform:translateY(100%)}}
.ph-sheet>header{display:flex;align-items:center;justify-content:space-between;padding:14px 12px 10px 16px}
.ph-tabs{display:flex;flex:1;min-width:0;overflow-x:auto;scrollbar-width:none;padding:4px;border-radius:28px;background:rgba(255,255,255,.07)}
.ph-tabs::-webkit-scrollbar{display:none}
.ph-tabs button{flex:none;min-height:44px;padding:0 14px;border:0;border-radius:22px;background:none;color:var(--muted);font:500 14px var(--hud-font,"Geist Variable",sans-serif);transition:background .25s,color .25s}
.ph-tabs button[aria-selected=true],.ph-tabs button[aria-pressed=true]{background:var(--text);color:var(--bg,#050102)}
.ph-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:10px;padding:8px 18px max(env(safe-area-inset-bottom),24px)}
.ph-msg{flex:none;margin:0;max-width:86%;font-size:16px;line-height:1.5;overflow-wrap:anywhere;content-visibility:auto;contain-intrinsic-size:auto 44px}
.ph-msg.ph-user{align-self:flex-end;padding:11px 16px;border-radius:22px 22px 6px 22px;background:color-mix(in srgb,var(--acc) 34%,var(--card,#1c0808))}
.ph-msg.ph-ultron{align-self:flex-start;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:4px 0}
.ph-copy{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border:1px solid var(--edge);border-radius:14px;background:rgba(255,255,255,.06);color:var(--muted);font:400 12px var(--hud-font,"Geist Variable",sans-serif)}
.ph-msg.ph-system{align-self:center;text-align:center;font-size:14px;color:var(--muted)}
.ph-pilot{height:auto;max-height:86dvh;overflow-y:auto;gap:14px;padding-bottom:max(env(safe-area-inset-bottom),24px)}
.ph-pilot h2{margin:0;font:500 21px/1.3 var(--hud-font,"Geist Variable",sans-serif)}
.ph-pilot p{margin:0;padding:0 16px;font-size:16px;line-height:1.5}.ph-pilot .ph-fine{font-size:14px;color:var(--muted)}
.ph-give{display:flex;gap:8px;padding:0 16px}
.ph-give button{flex:1;height:48px;border:1px solid var(--edge);border-radius:24px;background:var(--glass);color:var(--text);font:500 15px var(--hud-font,"Geist Variable",sans-serif)}
.ph-start{flex:none;height:54px;margin:0 16px;border:0;border-radius:27px;background:var(--text);color:var(--bg,#050102);font:600 17px var(--hud-font,"Geist Variable",sans-serif)}
.ph-lessons{padding:0 16px}.ph-lessons h3{margin:6px 0;font:500 17px var(--hud-font,"Geist Variable",sans-serif)}
.ph-lessons summary{min-height:48px;display:flex;align-items:center;font-size:16px;overflow-wrap:anywhere}.ph-lessons summary::after{content:"+";margin-left:auto;padding-left:12px;font-size:22px;color:var(--muted)}.ph-lessons details[open]>summary::after{content:"–"}
.ph-lessons ol{list-style:decimal;margin:0 0 12px;padding-left:22px;font-size:15px;line-height:1.6;color:var(--muted)}.ph-lessons .ph-give{padding:0 0 12px}.ph-lessons .ph-give button{display:inline-flex;align-items:center;justify-content:center;gap:8px}
.ph-empty{margin:auto;max-width:28ch;text-align:center;font-size:16px;line-height:1.5;color:var(--muted)}
.ph-body .jv-feed{max-height:none;gap:16px}
.ph-body .jv-feed b,.ph-body .jv-feed time,.ph-body .jv-meter span,.ph-body .jv-meter b,.ph-body dt{font-family:var(--hud-font,"Geist Variable",sans-serif);font-size:14px;letter-spacing:0;text-transform:none}
.ph-body .jv-feed b{color:var(--text)}.ph-body .jv-feed span{font-size:14px}
.ph-body .jv-meters{grid-template-columns:1fr;gap:18px}
.ph-body dl{display:grid;grid-template-columns:auto 1fr;gap:12px;margin:10px 0 0;font-size:15px}
.ph-body dt{color:var(--muted)}.ph-body dd{margin:0;text-align:right;overflow-wrap:anywhere}
.ph-seeing .ph-core,.ph-seeing .ph-aura,.ph-seeing .ph-top{display:none}
.ph-seeing{pointer-events:none;justify-content:flex-end}.ph-seeing>*{pointer-events:auto}
.ph-seeing .ph-say{margin:0 14px 78px;padding:16px 20px;border-radius:26px;background:color-mix(in srgb,var(--bg,#050102) 80%,transparent);text-align:left;align-items:flex-start}
.ph-seeing .ph-head{max-width:none;font-size:18px;line-height:1.42;font-weight:400;letter-spacing:0;max-height:30dvh;text-wrap:pretty}
.ph-seeing .ph-note{margin:0;padding:0;background:none}
.jv-phone .jv-drawer{width:100%;border:0;background:var(--drawer,#0d0404);gap:22px;padding:max(env(safe-area-inset-top),36px) 20px max(env(safe-area-inset-bottom),28px)}
.jv-phone .jv-drawer h2{font:400 28px/1 var(--hud-font,"Geist Variable",sans-serif);letter-spacing:-.02em;text-transform:none;color:var(--text)}
.jv-phone .jv-drawer label,.jv-phone .jv-drawer fieldset{font-size:15px}
.jv-phone .jv-drawer legend{font-size:18px;font-weight:500;color:var(--text);margin-bottom:12px}
.jv-phone .jv-drawer select,.jv-phone .jv-drawer label>input:not([type]),.jv-phone .jv-drawer label>input[type=password]{width:100%;min-width:0;height:52px;padding:0 14px;border:1px solid var(--edge);border-radius:16px;background:var(--card,#1d0b0b);color:var(--text);font:400 16px var(--hud-font,"Geist Variable",sans-serif)}
.jv-phone .jv-drawer .jv-icon{width:48px;height:48px;border-radius:50%;border:0;background:rgba(255,255,255,.08)}
.jv-phone .jv-drawer .jv-reset{height:52px;border-radius:26px;border-color:var(--edge);color:var(--text);font:500 15px var(--hud-font,"Geist Variable",sans-serif)}
.jv-phone .pl-mode button{flex:1}
.jv-phone [role=switch]{appearance:none;flex:none;position:relative;width:56px;height:32px;margin:0;border-radius:16px;background:rgba(255,255,255,.16);transition:background .2s}
.jv-phone [role=switch]::before{content:"";position:absolute;inset:-8px}
.jv-phone [role=switch]::after{content:"";position:absolute;left:4px;top:4px;width:24px;height:24px;border-radius:50%;background:var(--text);transition:transform .2s}
.jv-phone [role=switch]:checked{background:var(--acc)}.jv-phone [role=switch]:checked::after{transform:translateX(24px)}
.jv-phone .jv-drawer .jv-go{display:flex;align-items:center;justify-content:center;gap:10px}
.jv-phone .jv-drawer details{display:flex;flex-direction:column;gap:14px;border-top:1px solid var(--edge)}
.jv-phone .jv-drawer details>*{margin-bottom:14px}.jv-phone .jv-drawer details .jv-reset{width:100%}
.jv-phone .jv-drawer summary{min-height:48px;display:flex;align-items:center;margin:0;color:var(--text)}
.jv-phone .jv-drawer summary::after{content:"+";margin-left:auto;font-size:24px;font-weight:300;color:var(--muted)}.jv-phone .jv-drawer details[open]>summary::after{content:"–"}
.jv-phone .jv-drawer .jv-hint{font-size:15px;line-height:1.45}
.jv-phone .jv-swatches{justify-content:space-between;gap:4px}
.ph-ideas::-webkit-scrollbar,.ph-head::-webkit-scrollbar,.pv-asks::-webkit-scrollbar,.ph-rcard-body::-webkit-scrollbar{display:none}
.ph-core{touch-action:none}
.ph-vring{position:absolute;inset:-4%;width:108%;height:108%;pointer-events:none;z-index:1}
/* Ambient Starfield & Cyber Horizon Grid (pure CSS, OLED-friendly) */
.ph-stars,.ph-cgrid{position:absolute!important;inset:0;z-index:-1;pointer-events:none;overflow:hidden}
.ph-stars{background-image:
  radial-gradient(1.3px 1.3px at 14% 22%,rgba(255,255,255,.72),transparent),
  radial-gradient(1.5px 1.5px at 82% 18%,color-mix(in srgb,var(--warm) 80%,#fff),transparent),
  radial-gradient(1.2px 1.2px at 42% 36%,rgba(255,255,255,.55),transparent),
  radial-gradient(1.6px 1.6px at 73% 54%,color-mix(in srgb,var(--acc) 75%,#fff),transparent),
  radial-gradient(1.2px 1.2px at 22% 68%,rgba(255,255,255,.6),transparent),
  radial-gradient(1.4px 1.4px at 88% 76%,rgba(255,255,255,.55),transparent),
  radial-gradient(1px 1px at 56% 14%,rgba(255,255,255,.45),transparent),
  radial-gradient(1.3px 1.3px at 9% 48%,color-mix(in srgb,var(--warm) 65%,#fff),transparent);
  opacity:.72;animation:ph-twinkle 7s ease-in-out infinite alternate}
@keyframes ph-twinkle{from{opacity:.42;transform:scale(1)}to{opacity:.88;transform:scale(1.03)}}
.ph-cgrid{background:
  linear-gradient(to bottom,transparent 46%,color-mix(in srgb,var(--acc) 16%,transparent) 100%),
  repeating-linear-gradient(90deg,color-mix(in srgb,var(--acc) 13%,transparent) 0 1px,transparent 1px 36px),
  repeating-linear-gradient(0deg,color-mix(in srgb,var(--acc) 11%,transparent) 0 1px,transparent 1px 36px);
  mask-image:radial-gradient(circle at 50% 56%,#000 18%,transparent 82%);-webkit-mask-image:radial-gradient(circle at 50% 56%,#000 18%,transparent 82%);opacity:.55}
.jv-saver .ph-stars,.jv-saver .ph-cgrid{animation:none;opacity:.35}
/* Dynamic Island-style Live Status Pill */
.ph-island-wrap{display:flex;justify-content:center;padding:2px 16px 4px;z-index:3}
.ph-island{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:30px;padding:4px 14px;border:1px solid color-mix(in srgb,var(--acc) 32%,var(--edge));border-radius:999px;background:rgba(8,8,12,.86);backdrop-filter:blur(16px);color:var(--text);font:500 12px/1 var(--hud-font,"Geist Variable",sans-serif);letter-spacing:.04em;box-shadow:0 6px 24px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.12);transition:padding .28s var(--spring),border-color .25s,background .25s,box-shadow .25s}
.ph-island-listening,.ph-island-speaking,.ph-island-thinking,.ph-island.toast{padding:6px 18px;border-color:color-mix(in srgb,var(--acc) 80%,#fff);box-shadow:0 6px 28px color-mix(in srgb,var(--acc) 35%,transparent),inset 0 1px 0 rgba(255,255,255,.2)}
.ph-isl-dot{width:7px;height:7px;border-radius:50%;background:var(--acc);box-shadow:0 0 8px var(--acc)}
.ph-isl-dot.on{background:#4be08a;box-shadow:0 0 8px #4be08a}
.ph-isl-txt{white-space:nowrap}
.ph-isl-stop{display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:rgba(255,255,255,.14);color:#fff}
.ph-isl-bars{display:inline-flex;align-items:center;gap:2.5px;height:13px}
.ph-isl-bars i{width:2.5px;height:100%;border-radius:2px;background:var(--acc);transform:scaleY(.3);animation:ph-bar .55s ease-in-out infinite alternate}
.ph-isl-bars.warm i{background:var(--warm)}
.ph-isl-bars i:nth-child(2){animation-delay:-.35s}.ph-isl-bars i:nth-child(3){animation-delay:-.18s}.ph-isl-bars i:nth-child(4){animation-delay:-.48s}
.ph-isl-spin{width:11px;height:11px;border-radius:50%;border:2px solid rgba(255,255,255,.2);border-top-color:var(--warm);animation:jv-rot .8s linear infinite}
/* Tactical HUD Telemetry Corners */
.ph-tac{position:absolute!important;inset:max(env(safe-area-inset-top),34px) 10px max(env(safe-area-inset-bottom),150px);z-index:0;pointer-events:none}
.ph-brk{position:absolute;display:flex;flex-direction:column;gap:1px;padding:4px 7px;font:500 9.5px/1.2 "JetBrains Mono Variable",ui-monospace,monospace;letter-spacing:.1em;color:color-mix(in srgb,var(--text) 72%,transparent);opacity:.78}
.ph-brk b{font-weight:600;color:color-mix(in srgb,var(--warm) 70%,var(--text))}
.ph-brk i{font-style:normal}
.ph-brk::before{content:"";position:absolute;width:10px;height:10px;border-color:color-mix(in srgb,var(--acc) 75%,transparent);border-style:solid;border-width:0}
.ph-brk-tl{top:2px;left:2px;text-align:left}.ph-brk-tl::before{top:0;left:0;border-top-width:1.5px;border-left-width:1.5px}
.ph-brk-tr{top:2px;right:2px;text-align:right}.ph-brk-tr::before{top:0;right:0;border-top-width:1.5px;border-right-width:1.5px}
.ph-brk-bl{bottom:2px;left:2px;text-align:left}.ph-brk-bl::before{bottom:0;left:0;border-bottom-width:1.5px;border-left-width:1.5px}
.ph-brk-br{bottom:2px;right:2px;text-align:right}.ph-brk-br::before{bottom:0;right:0;border-bottom-width:1.5px;border-right-width:1.5px}
/* Holographic Rich Answer Card */
.ph-say-rich{width:100%;padding:4px 14px 12px;text-align:left;align-items:stretch}
.ph-say-rich .ph-state{text-align:center}
.ph-rcard{display:flex;flex-direction:column;width:100%;max-height:34dvh;border:1px solid color-mix(in srgb,var(--acc) 45%,var(--edge));border-radius:22px;background:color-mix(in srgb,var(--glass) 92%,rgba(0,0,0,.35));backdrop-filter:blur(18px);box-shadow:0 12px 34px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.12);overflow:hidden;animation:ph-up .35s var(--spring)}
.ph-rcard-in{max-height:none;border-radius:16px;background:rgba(255,255,255,.04);backdrop-filter:none;box-shadow:none}
.ph-rcard-body{flex:1;min-height:0;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:8px;font-size:calc(15px * var(--text-scale,1));line-height:1.5;color:var(--text)}
.ph-rp{margin:0;overflow-wrap:anywhere}
.ph-rh{margin:2px 0 0;font-weight:600;color:color-mix(in srgb,var(--warm) 55%,var(--text));letter-spacing:-.01em}
.ph-rh-1{font-size:1.12em}.ph-rh-2{font-size:1.05em}.ph-rh-3{font-size:1em}
.ph-rlist{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:4px}
.ph-ic{padding:1px 6px;border-radius:6px;background:rgba(255,255,255,.1);font:500 .88em "JetBrains Mono Variable",ui-monospace,monospace;color:color-mix(in srgb,var(--warm) 70%,#fff)}
.ph-code{border:1px solid var(--edge);border-radius:12px;background:rgba(4,5,10,.82);overflow:hidden}
.ph-code-head{display:flex;align-items:center;justify-content:space-between;padding:6px 10px;border-bottom:1px solid rgba(255,255,255,.08);font:500 11px "JetBrains Mono Variable",ui-monospace,monospace;color:var(--muted);text-transform:uppercase}
.ph-code-head button{display:inline-flex;align-items:center;gap:4px;border:0;border-radius:8px;padding:3px 8px;background:rgba(255,255,255,.09);color:var(--text);font:500 11px var(--hud-font,"Geist Variable",sans-serif)}
.ph-code pre{margin:0;padding:10px 12px;overflow-x:auto;font:400 12.5px/1.48 "JetBrains Mono Variable",ui-monospace,monospace;color:#f4f7ff}
.ph-rtbl-wrap{overflow-x:auto;border:1px solid var(--edge);border-radius:12px}
.ph-rtbl{width:100%;border-collapse:collapse;font-size:13px}
.ph-rtbl th,.ph-rtbl td{padding:7px 10px;border-bottom:1px solid rgba(255,255,255,.08);text-align:left}
.ph-rtbl th{background:rgba(255,255,255,.07);font-weight:600;color:var(--text)}
.ph-rtbl tr:last-child td{border-bottom:0}
.ph-rcard-acts{display:flex;gap:6px;padding:8px 12px;border-top:1px solid rgba(255,255,255,.08);background:rgba(0,0,0,.22);overflow-x:auto;scrollbar-width:none}
.ph-rcard-acts button{flex:none;display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 12px;border:1px solid var(--edge);border-radius:16px;background:rgba(255,255,255,.07);color:var(--text);font:500 12px var(--hud-font,"Geist Variable",sans-serif)}
@media (max-height:640px){.ph-ideas,.ph-tac{display:none}.ph-l{font-size:24px}} /* the keyboard is open */
@media (orientation:landscape) and (max-height:520px){.ph-core{width:min(38vw,42dvh)}.ph-ideas,.ph-tac{display:none}.ph-l{font-size:24px}}
@media (prefers-reduced-motion:reduce){.ph *,.ph *::before,.ph *::after{animation:none!important}.ph-wait{background:none;color:var(--text)}}
`;

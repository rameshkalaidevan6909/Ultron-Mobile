import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, AudioLines, Check, ChevronRight, CircleHelp, ExternalLink, Heart, KeyRound, MessageSquareText, Monitor, Palette, Shield, type LucideIcon } from 'lucide-react';
import { cloudNames, errorText, openKeyPage } from '../lib/brain';
import { AMBIENT_BGS, AMBIENT_BG_KEYS, resolveAmbientBg } from '../lib/hudCores';
import type { PhoneLink } from '../lib/phone';
import { PERSONAS, PERSONA_KEYS, resolvePersona } from '../lib/personas';
import { authenticateBiometric, getFloatingOrbState, isBiometricAvailable, openAccessSetting, openAssistantSettings, setFloatingOrb } from '../lib/pro';
import { NOTES, type Notes } from '../lib/releaseNotes';
import type { License } from '../lib/license';
import { FONTS, FONT_KEYS, PERF_PROFILES, resolveFont, type PerfMode, type ThemeDef } from '../lib/themes';
import type { Settings } from '../pages/UltronPage';
import { OtherAi, PhoneLinkSettings } from './PhoneLink';
import { GemmaStep, KeyStep, SETUP_CSS, useGemma } from './PhoneSetup';
import { UpdateRow, type UpdateState } from './PhoneUpdate';

/**
 * Settings on the phone, laid out like Android's own: a short menu with the current value under
 * each name, every topic on its own page, and "About and help" last. The PC keeps its drawer.
 */
export type SettingsPage = 'menu' | 'ai' | 'gemma' | 'other' | 'pc' | 'voice' | 'talk' | 'look' | 'pro' | 'support' | 'about' | 'help' | 'notes';
const PARENT: Partial<Record<SettingsPage, SettingsPage>> = { gemma: 'ai', other: 'ai', help: 'about', notes: 'about' };
/** Where "back" goes; null closes Settings. */
export const pageBefore = (page: SettingsPage): SettingsPage | null => (page === 'menu' ? null : PARENT[page] ?? 'menu');

const TITLES: Record<SettingsPage, string> = {
  menu: 'Settings',
  ai: 'AI and keys',
  gemma: 'Gemma on this phone',
  other: 'Another AI',
  pc: 'Your PC',
  voice: 'Voice and language',
  talk: 'Conversation & Persona',
  look: 'Look, theme & studio',
  pro: 'Pro mobile & security',
  support: 'Support Ultron',
  about: 'About and help',
  help: 'What you can say',
  notes: 'What’s new',
};
const LANGS: Record<Settings['lang'], string> = {
  'en-IN': 'English (India)',
  'ta-IN': 'தமிழ் (Tamil)',
  'en-GB': 'English (UK)',
  'en-US': 'English (US)',
  'hi-IN': 'Hindi',
  'pt-BR': 'Português (Brasil)',
  'es-ES': 'Español',
};
type LookId = Settings['orb'] | 'humanoid';
const LOOKS: [LookId, string, string][] = [
  ['neural', 'Neural orb', 'The reactive 3D particle orb. Adapts to every theme'],
  ['reactor', 'Arc Reactor Ring', 'Counter-rotating Stark-style tactical energy rings'],
  ['mercury', 'Liquid Mercury', 'Morphing liquid-metal plasma sphere with audio ripples'],
  ['matrix', 'Cyber Matrix', '3D orbital particle constellation with glowing links'],
  ['classic', 'Web orb', 'A glowing neural web. Ultra-light for older phones'],
  ['humanoid', 'Humanoid', 'The hologram, full screen'],
];
const PERFS: PerfMode[] = ['balanced', 'smooth', 'saver'];
const lookOf = (s: Settings): LookId => (s.look === 'humanoid' ? 'humanoid' : s.orb);
const HELP: [title: string, text: string, say?: string][] = [
  ['Talk to it', 'Tap the orb and speak in English, Tamil, Tanglish or Hindi, or type below.', 'What’s the weather today?'],
  ['One-hand Orb gestures', 'Swipe on the orb: Up = Chat & Memory, Left = Camera Vision, Right = Switch Persona, Down = Morning Brief.'],
  ['Quick commands', 'Alarms, timers, flashlight, battery, WhatsApp, Maps routes, brightness, silent/vibrate mode and opening apps work offline.', 'Chennai Central-ku route podu'],
  ['Share to Ultron', 'Tap Share → Ultron Mobile from Chrome, Gallery, or WhatsApp to summarize, translate to Tamil, or analyze images.', 'Summarize this'],
  ['Show it something', 'Tap the camera, point it at a menu, a plant or a page, and ask.', 'Translate this'],
  ['Let it use your apps', 'Tap the crosshair and say the task. Pilot asks before it posts, sends, buys or deletes, and STOP ends it.', 'Open the calculator and work out 5 plus 4'],
  ['Memory Vault', 'Tap Memory in Quick Actions or say what to remember — manage everything in the Memory tab.', 'Remember that I park on level 3'],
  ['Change the look', 'Tap the figure or palette icon at the top, or say it.', 'Humanoid mode'],
  ['With your PC', 'When it’s linked, your PC gets the commands. Add “on my phone” to do them here.', 'Set an alarm for 7 on my phone'],
];

type Props = {
  page: SettingsPage;
  onPage: (p: SettingsPage | null) => void;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  onReset: () => void;
  onLook: (look: Settings['look'], orb: Settings['orb']) => void;
  accents: Record<Settings['accent'], Pick<ThemeDef, 'label' | 'c'> & Partial<ThemeDef>>;
  pcVoices: readonly (readonly [id: string, name: string])[];
  phoneVoices: SpeechSynthesisVoice[];
  link: PhoneLink;
  linked: boolean; // the PC answers right now
  onLink: (l: PhoneLink) => void;
  onSave: (l: PhoneLink) => void;
  onScan: () => void;
  onForget: () => void;
  adhd: boolean | null; // null: kept on the PC, which isn't there
  onAdhd: (on: boolean) => void;
  supporter: License | null;
  onKey: (key: string) => Promise<boolean>;
  onSupport: () => void;
  updates: UpdateState;
};

export function PhoneSettings(p: Props) {
  const { page, onPage: go, settings: s, update, link } = p;
  const gemma = useGemma();
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLElement>(null);
  const [orbOn, setOrbOn] = useState(false);
  const [bioReady, setBioReady] = useState(false);
  const [proNote, setProNote] = useState('');

  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
    title.current?.focus({ preventScroll: true }); // a screen reader says where you are
    if (page === 'pro') {
      void getFloatingOrbState().then((st) => setOrbOn(st.running));
      void isBiometricAvailable().then(setBioReady);
    }
  }, [page]);

  const clouds = cloudNames(link);
  const version = p.updates.mine.split('-')[0];
  const found = p.updates.update?.version;
  const male = s.kokoroVoice[1] === 'm';
  const voiceName = !p.linked || s.engine !== 'browser' ? (male ? 'Male' : 'Female') : 'Phone voice';
  const activePersona = PERSONAS[resolvePersona(s.persona)];

  const flipFloatingOrb = async (on: boolean) => {
    const res = await setFloatingOrb(on, p.accents[s.accent]?.c ?? '#ff2a1f');
    setOrbOn(res.running);
    if (on && !res.granted) setProNote('Allow “Display over other apps” for Ultron Mobile, then come back and switch it on again.');
    else setProNote(res.running ? 'Floating Mini-Orb is active. Tap it anywhere to talk, or long-press to dismiss.' : 'Floating Mini-Orb turned off.');
  };

  const flipAppLock = async (on: boolean) => {
    if (!on) {
      update({ appLock: false });
      setProNote('Biometric App Lock disabled.');
      return;
    }
    const ok = await isBiometricAvailable();
    if (!ok) {
      setProNote('Set up a Fingerprint, Face unlock, or Screen PIN in Android settings first.');
      return;
    }
    const res = await authenticateBiometric('Enable Ultron App Lock', 'Verify once to protect your chats, memories, and AI keys');
    if (res.ok) {
      update({ appLock: true });
      setProNote('Biometric App Lock enabled.');
    } else {
      setProNote(res.error || 'Verification cancelled.');
    }
  };

  return (
    <aside ref={body} className="jv-drawer ps" role="dialog" aria-modal="true" aria-labelledby="ps-title">
      <style>{SETUP_CSS + CSS}</style>
      <header className="ps-head">
        <button className="ph-ico" onClick={() => go(pageBefore(page))} aria-label={page === 'menu' ? 'Close settings' : 'Back'}><ArrowLeft size={24} /></button>
        <h2 id="ps-title" ref={title} tabIndex={-1}>{TITLES[page]}</h2>
      </header>
      <div className="ps-page" key={page}>
        {page === 'menu' && (
          <>
            <Card>
              <Row icon={KeyRound} name="AI and keys" now={clouds.join(', ') || (gemma?.state === 'ready' ? 'Gemma on this phone' : 'Add a free key')} onClick={() => go('ai')} />
              <Row icon={Monitor} name="Your PC" now={link.standalone ? 'Not used' : p.linked ? 'Linked' : link.address && link.key ? 'Not answering' : 'Not linked yet'} onClick={() => go('pc')} />
            </Card>
            <Card>
              <Row icon={AudioLines} name="Voice and language" now={`${voiceName}, ${LANGS[s.lang]}`} onClick={() => go('voice')} />
              <Row icon={MessageSquareText} name="Conversation" now={`${activePersona.short}, ${s.replyStyle === 'short' ? 'Short' : 'Detailed'} replies${s.callMe ? `, calls you ${s.callMe}` : ''}`} onClick={() => go('talk')} />
              <Row icon={Palette} name="Look and theme" now={`${LOOKS.find(([l]) => l === lookOf(s))?.[1]}, ${p.accents[s.accent].label}`} onClick={() => go('look')} />
              <Row icon={Shield} name="Pro mobile & security" now={`Floating orb, Assistant, ${s.appLock ? 'Lock ON' : 'App lock'}`} onClick={() => go('pro')} />
            </Card>
            <Card>
              <Row icon={Heart} name="Support Ultron" now={p.supporter ? `Thank you, ${p.supporter.who}` : 'Ultron is free. Help keep it going'} onClick={() => go('support')} />
              <Row icon={CircleHelp} name="About and help" now={found ? `Version ${found} is ready for you` : `Version ${version}`} dot={!!found} onClick={() => go('about')} />
            </Card>
          </>
        )}

        {page === 'ai' && (
          <>
            <div className="pu ps-pu"><KeyStep link={link} onSave={p.onSave} /></div>
            <Card>
              <Row name="Gemma on this phone" now={gemma?.state === 'ready' ? 'Ready, works without internet' : 'Private and free, no key. 2.5 GB'} onClick={() => go('gemma')} />
              <Row name="Another AI" now={link.cloudKey ? 'Key added' : 'Any service with an OpenAI-style address'} onClick={() => go('other')} />
            </Card>
          </>
        )}
        {page === 'gemma' && <div className="pu ps-pu"><GemmaStep link={link} gemma={gemma} onSave={p.onSave} /></div>}
        {page === 'other' && <OtherAi link={link} onChange={p.onLink} onSave={p.onSave} />}

        {page === 'pc' && (
          <>
            <PhoneLinkSettings link={link} linked={p.linked} onChange={p.onLink} onSave={p.onSave} onScan={p.onScan} onForget={p.onForget} />
            {p.linked && (
              <label>
                Your PC answers with
                <select value={s.model} onChange={(e) => update({ model: e.target.value as Settings['model'] })}>
                  <option value="ultron-free">Cloud first (fast, free)</option>
                  <option value="qwen3.5:2b">Its own AI only (private, slower)</option>
                </select>
              </label>
            )}
          </>
        )}

        {page === 'voice' && (
          <>
            <label>
              Language you speak
              <select value={s.lang} onChange={(e) => update({ lang: e.target.value as Settings['lang'] })}>
                {(Object.keys(LANGS) as Settings['lang'][]).map((l) => <option key={l} value={l}>{LANGS[l]}</option>)}
              </select>
            </label>
            {p.linked && (
              <label>
                Voice engine
                <select value={s.engine} onChange={(e) => update({ engine: e.target.value as Settings['engine'] })}>
                  <option value="ultron">Ultron (deep, metallic)</option>
                  <option value="browser">Phone voice (instant)</option>
                  <option value="kokoro">Kokoro (your PC, about 3 s per sentence)</option>
                </select>
              </label>
            )}
            {!p.linked ? (
              <Pick name="Voice" now={male ? 'bm_george' : 'bf_emma'} from={[['bm_george', 'Male'], ['bf_emma', 'Female']]} onPick={(v) => update({ kokoroVoice: v })} />
            ) : s.engine === 'browser' ? (
              <label>
                Voice
                <select value={s.browserVoice} onChange={(e) => update({ browserVoice: e.target.value })}>
                  <option value="">Auto (best British voice)</option>
                  {p.phoneVoices.filter((v) => /^en/i.test(v.lang)).map((v) => <option key={v.name} value={v.name}>{v.name} · {v.lang}</option>)}
                </select>
              </label>
            ) : (
              <label>
                Voice
                <select value={s.kokoroVoice} onChange={(e) => update({ kokoroVoice: e.target.value })}>
                  {p.pcVoices.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            )}
            <label>
              <span>Speaking speed <output>{s.rate.toFixed(2)}×</output></span>
              <input type="range" min="0.7" max="1.5" step="0.05" value={s.rate} onChange={(e) => update({ rate: Number(e.target.value) })} />
            </label>
            <Card>
              <Switch
                name="Hands-free auto-listen"
                now="Automatically listen when Ultron opens or resumes"
                on={!!s.autoListen}
                onFlip={(on) => update({ autoListen: on })}
              />
              <Switch
                name="Say “Ultron” to start"
                now="Wakes on “Ultron”, “Hey Ultron”, or “அல்ட்ரான்” · 30s follow-up"
                on={s.wakeWord}
                onFlip={(on) => update(on ? { wakeWord: true, autoListen: true } : { wakeWord: false })}
              />
            </Card>
          </>
        )}

        {page === 'talk' && (
          <>
            <fieldset>
              <legend>AI Persona <output>{activePersona.label}</output></legend>
              <Card>
                {PERSONA_KEYS.map((pid) => (
                  <label key={pid} className="ps-row">
                    <span><b>{PERSONAS[pid].label}</b><small>{PERSONAS[pid].tag}</small></span>
                    <input type="radio" name="persona" checked={resolvePersona(s.persona) === pid} onChange={() => update({ persona: pid })} />
                  </label>
                ))}
              </Card>
            </fieldset>
            {resolvePersona(s.persona) === 'custom' && (
              <label>
                Custom persona instructions
                <textarea
                  className="ps-area"
                  rows={3}
                  value={s.customPersona ?? ''}
                  onChange={(e) => update({ customPersona: e.target.value })}
                  placeholder="Example: Be a concise startup mentor who replies in crisp Tanglish bullet points."
                />
              </label>
            )}
            <Pick name="Replies" now={s.replyStyle} from={[['short', 'Short'], ['detailed', 'Detailed']]} onPick={(v) => update({ replyStyle: v })} />
            <label>
              Ultron calls you
              <input value={s.callMe} onChange={(e) => update({ callMe: e.target.value })} placeholder="sir" />
            </label>
            <label>
              Who made it, when someone asks
              <input value={s.creator} onChange={(e) => update({ creator: e.target.value })} placeholder="Your name" />
              <small>Stays on this phone.</small>
            </label>
            {p.adhd !== null && (
              <Card>
                <Switch name="ADHD mode" now="Short answers, the next step first, one step at a time. Kept on your PC" on={p.adhd} onFlip={p.onAdhd} />
              </Card>
            )}
          </>
        )}

        {page === 'look' && (
          <>
            <fieldset>
              <legend>Theme <output>{p.accents[s.accent]?.label ?? 'Ultron Red'} · {Object.keys(p.accents).length} styles</output></legend>
              <div className="ps-themes">
                {(Object.keys(p.accents) as Settings['accent'][]).map((k) => {
                  const th = p.accents[k];
                  const active = s.accent === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      className={`ps-theme ${active ? 'on' : ''}`}
                      style={{ '--tc': th.c, '--tw': th.warm ?? th.c, '--tbg': th.bg ?? '#050102' } as CSSProperties}
                      onClick={() => update({ accent: k })}
                      aria-label={th.label}
                      aria-pressed={active}
                    >
                      <span className="ps-orb-dot" aria-hidden />
                      <span className="ps-theme-meta">
                        <b>{th.label}</b>
                        <small>{th.tag ?? 'HUD Theme'}</small>
                      </span>
                      {active && <span className="ps-theme-check" aria-hidden><Check size={14} /></span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <fieldset>
              <legend>Font style <output>{FONTS[resolveFont(s.font)].label} · {FONT_KEYS.length} fonts</output></legend>
              <div className="ps-fonts">
                {FONT_KEYS.map((fid) => {
                  const f = FONTS[fid];
                  const active = resolveFont(s.font) === fid;
                  return (
                    <button
                      key={fid}
                      type="button"
                      className={`ps-font ${active ? 'on' : ''}`}
                      style={{ fontFamily: f.family }}
                      onClick={() => update({ font: fid })}
                      aria-label={f.label}
                      aria-pressed={active}
                    >
                      <span className="ps-font-sample">{f.sample}</span>
                      <span className="ps-font-meta">
                        <b>{f.label}</b>
                        <small>{f.tag}</small>
                      </span>
                      {active && <span className="ps-theme-check" aria-hidden><Check size={14} /></span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <fieldset>
              <legend>Pro HUD Studio</legend>
              <label>
                <span>Orb size <output>{Math.round((s.orbScale ?? 1) * 100)}%</output></span>
                <input type="range" min="0.75" max="1.2" step="0.05" value={s.orbScale ?? 1} onChange={(e) => update({ orbScale: Number(e.target.value) })} />
              </label>
              <label>
                <span>Text size <output>{Math.round((s.textScale ?? 1) * 100)}%</output></span>
                <input type="range" min="0.85" max="1.3" step="0.05" value={s.textScale ?? 1} onChange={(e) => update({ textScale: Number(e.target.value) })} />
              </label>
              <Card>
                <Switch name="Sci-Fi Sound FX" now="Futuristic chimes on orb tap, listen and send" on={s.sfx !== false} onFlip={(on) => update({ sfx: on })} />
                <Switch name="Side / Edge HUD Rail" now="Iron-Man corner telemetry rail (clock, battery, FPS, latency) — turn OFF to hide" on={s.tacticalHud !== false} onFlip={(on) => update({ tacticalHud: on })} />
                <Switch name="Quick Actions Rail" now="Horizontal quick buttons strip above input bar — turn OFF for minimal screen" on={s.quickBar !== false} onFlip={(on) => update({ quickBar: on })} />
                <Switch name="Top Status Pill" now="Floating Dynamic Island pill at top — turn OFF to hide" on={s.statusPill !== false} onFlip={(on) => update({ statusPill: on })} />
                <Switch name="One-Hand Orb Gestures" now="Swipe orb: Up Chat · Left Camera · Right Persona · Down Brief" on={s.orbGestures !== false} onFlip={(on) => update({ orbGestures: on })} />
              </Card>
            </fieldset>
            <fieldset>
              <legend>Ambient background <output>{AMBIENT_BGS[resolveAmbientBg(s.ambientBg)].label}</output></legend>
              <Card>
                {AMBIENT_BG_KEYS.map((bg) => (
                  <label key={bg} className="ps-row">
                    <span><b>{AMBIENT_BGS[bg].label}</b><small>{AMBIENT_BGS[bg].desc}</small></span>
                    <input type="radio" name="ambientBg" checked={resolveAmbientBg(s.ambientBg) === bg} onChange={() => update({ ambientBg: bg })} />
                  </label>
                ))}
              </Card>
            </fieldset>
            <fieldset>
              <legend>Visual Core &amp; Look</legend>
              <Card>
                {LOOKS.map(([l, name, about]) => (
                  <label key={l} className="ps-row">
                    <span><b>{name}</b><small>{about}</small></span>
                    <input type="radio" name="look" checked={lookOf(s) === l} onChange={() => p.onLook(l === 'humanoid' ? 'humanoid' : 'orb', l === 'humanoid' ? s.orb : l)} />
                  </label>
                ))}
              </Card>
            </fieldset>
            <p className="jv-hint">Ultron opens with this one. Say “humanoid mode” or “orb mode”, or tap the figure at the top, to change it for now.</p>
            <fieldset>
              <legend>Performance &amp; battery</legend>
              <Card>
                {PERFS.map((m) => (
                  <label key={m} className="ps-row">
                    <span><b>{PERF_PROFILES[m].label}</b><small>{PERF_PROFILES[m].about}</small></span>
                    <input type="radio" name="perf" checked={(s.perf ?? 'balanced') === m} onChange={() => update({ perf: m })} />
                  </label>
                ))}
              </Card>
            </fieldset>
          </>
        )}

        {page === 'pro' && (
          <>
            <Card>
              <Switch
                name="Auto-Pilot Mode"
                now="Automatically execute multi-step app tasks (YouTube, WhatsApp, Chrome, Amazon) hands-free"
                on={!!s.autoPilot}
                onFlip={(on) => update({ autoPilot: on })}
              />
              <Switch
                name="Floating Mini-Orb"
                now="Draggable Ultron side-edge floating icon over any app (turn OFF to disable)"
                on={orbOn}
                onFlip={(on) => void flipFloatingOrb(on)}
              />
              <Switch
                name="Biometric App Lock"
                now={bioReady ? 'Require Fingerprint, Face, or PIN to open Ultron' : 'Protect chats, memories & AI keys with device lock'}
                on={!!s.appLock}
                onFlip={(on) => void flipAppLock(on)}
              />
            </Card>
            {proNote && <p className="jv-hint" role="status">{proNote}</p>}
            <Card>
              <Row
                name="Side Floating Accessibility Shortcut"
                now="Disable or customize Android’s floating Ultron Pilot button on the screen edge"
                onClick={() => void openAccessSetting('accessibility')}
              />
              <Row
                name="Lock-Screen Speedometer Display"
                now="Allow full-screen Bike Speedometer & RPM directly over your Lock Screen"
                onClick={() => void openAccessSetting('fullscreen')}
              />
              <Row
                name="Set as Default Assistant"
                now="Launch Ultron Mobile when holding the Power button or swiping the corner"
                onClick={() => void openAssistantSettings()}
              />
            </Card>
            <Card>
              <div className="ps-text">
                <b>Quick Settings Tile &amp; Home Widget</b>
                <p>Pull down Android’s Quick Settings shade and tap Edit to add the <b>Ask Ultron</b> tile. Long-press your home screen → Widgets → <b>Ultron Mobile</b> to add the glowing voice &amp; Morning Brief bar.</p>
              </div>
              <div className="ps-text">
                <b>Share to Ultron</b>
                <p>From Gallery, Chrome, or WhatsApp, tap <b>Share → Ultron Mobile</b> to instantly summarize articles, translate to தமிழ், or explain screenshots.</p>
              </div>
            </Card>
          </>
        )}

        {page === 'support' && <Support supporter={p.supporter} onKey={p.onKey} onSupport={p.onSupport} />}

        {page === 'about' && (
          <>
            <UpdateRow s={p.updates} />
            <Card>
              <Row name="What’s new" now="What changed in each version" onClick={() => go('notes')} />
              <Row name="What you can say" now="Examples for everything Ultron does" onClick={() => go('help')} />
            </Card>
            <Links from={[['problem', 'Report a problem', 'Opens GitHub. Never post your AI keys'], ['privacy', 'Privacy', 'What leaves your phone, and where it goes'], ['star', 'Source code', 'Open source, by Nitish and contributors']]} />
            <h3>Credits</h3>
            <Links from={[['instagram', 'Made by Nitish', '@mrashwathama on Instagram'], ['credits', 'Open projects', 'What Pilot builds on']]} />
            <Reset onReset={p.onReset} />
          </>
        )}
        {page === 'help' && (
          <Card>
            {HELP.map(([name, text, say]) => (
              <div key={name} className="ps-text">
                <b>{name}</b>
                <p>{text}</p>
                {say && <q>{say}</q>}
              </div>
            ))}
          </Card>
        )}
        {page === 'notes' && (
          <>
            {NOTES.map((n) => (
              <section key={n.version} aria-labelledby={`v${n.version}`}>
                <h3 id={`v${n.version}`}>Version {n.version}{n.version === version && <small>You have this one</small>}</h3>
                <Card><Changes notes={n} /></Card>
              </section>
            ))}
            <Links from={[['releases', 'All versions', 'On GitHub']]} />
          </>
        )}
      </div>
    </aside>
  );
}

/** Once after an update: what the new version brings. */
export function WhatsNew({ notes, onClose }: { notes: Notes; onClose: () => void }) {
  return (
    <div className="ph-scrim up-over" onClick={onClose}>
      <style>{CSS}</style>
      <section className="ph-sheet ps-new" role="dialog" aria-modal="true" aria-labelledby="ps-new" onClick={(e) => e.stopPropagation()}>
        <h2 id="ps-new">What’s new in {notes.version}</h2>
        <div className="ps-scroll" tabIndex={0} role="group" aria-label="Changes"><Changes notes={notes} /></div>
        <button className="ph-start" autoFocus onClick={onClose}>Got it</button>
      </section>
    </div>
  );
}

const Changes = ({ notes }: { notes: Notes }) => notes.items.map(([name, text]) => <div key={name} className="ps-text"><b>{name}</b><p>{text}</p></div>);
const Card = ({ children }: { children: ReactNode }) => <div className="ps-card">{children}</div>;

function Row({ icon: Icon, name, now, dot, out, onClick }: { icon?: LucideIcon; name: string; now: string; dot?: boolean; out?: boolean; onClick: () => void }) {
  return (
    <button className="ps-row" onClick={onClick}>
      {Icon && <Icon size={24} strokeWidth={1.75} aria-hidden />}
      <span><b>{name}</b><small className={dot ? 'on' : ''}>{now}</small></span>
      {out ? <ExternalLink size={18} aria-hidden /> : <ChevronRight size={20} aria-hidden />}
    </button>
  );
}

function Switch({ name, now, on, onFlip }: { name: string; now: string; on: boolean; onFlip: (on: boolean) => void }) {
  return (
    <label className="ps-row">
      <span><b>{name}</b><small>{now}</small></span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onFlip(e.target.checked)} />
    </label>
  );
}

/** One of two: both are in sight, one tap. */
function Pick<T extends string>({ name, now, from, onPick }: { name: string; now: T; from: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="ps-pick">
      <span>{name}</span>
      <div className="ph-tabs pl-mode" role="group" aria-label={name}>
        {from.map(([v, label]) => <button key={v} aria-pressed={now === v} onClick={() => onPick(v)}>{label}</button>)}
      </div>
    </div>
  );
}

function Links({ from }: { from: [page: Parameters<typeof openKeyPage>[0], name: string, now: string][] }) {
  const [note, setNote] = useState('');
  return (
    <>
      <Card>
        {from.map(([page, name, now]) => <Row key={page} out name={name} now={now} onClick={() => (setNote(''), void openKeyPage(page).catch((e) => setNote(errorText(e))))} />)}
      </Card>
      {note && <p className="jv-hint" role="alert">{note}</p>}
    </>
  );
}

function Reset({ onReset }: { onReset: () => void }) {
  const [step, setStep] = useState<'' | 'ask' | 'done'>('');
  if (step !== 'ask')
    return (
      <>
        <button className="jv-reset" onClick={() => setStep('ask')}>Reset settings</button>
        {step && <p className="jv-hint" role="status">Done. Everything is back to how it came.</p>}
      </>
    );
  return (
    <div className="ps-ask" role="alertdialog" aria-label="Reset settings?">
      <p>Voice, language, conversation, look and colour go back to how they came. Your AI keys, PC link and memory stay.</p>
      <button className="jv-reset jv-go" onClick={() => (onReset(), setStep('done'))}>Yes, reset</button>
      <button className="jv-reset" autoFocus onClick={() => setStep('')}>Cancel</button>
    </div>
  );
}

function Support({ supporter, onKey, onSupport }: { supporter: Props['supporter']; onKey: Props['onKey']; onSupport: () => void }) {
  const [key, setKey] = useState('');
  const [bad, setBad] = useState(false);
  return (
    <>
      <p className="jv-hint">Ultron is free and open source. A small tip pays for the time that goes into it.</p>
      <button className="jv-reset jv-go" onClick={onSupport}>Support Ultron</button>
      {supporter ? (
        <p className="jv-hint">Thank you, {supporter.who}. New features reach you first{supporter.exp < '2090' ? `, until ${supporter.exp}` : ''}.</p>
      ) : (
        <form onSubmit={(e) => (e.preventDefault(), void onKey(key).then((ok) => setBad(!ok)))}>
          <label>
            Supporter key
            <input value={key} onChange={(e) => (setKey(e.target.value), setBad(false))} placeholder="PRO1...." spellCheck={false} autoCapitalize="none" />
          </label>
          <button className="jv-reset" disabled={!key.trim()}>Add key</button>
          <p className="jv-hint" role="status">
            {bad ? 'That key is not valid, or it has run out.' : 'Supporters get new features about six weeks before everyone else. Everything else stays free.'}
          </p>
        </form>
      )}
    </>
  );
}

const CSS = `
.jv-phone .jv-drawer.ps{position:fixed;inset:0;z-index:10;display:block;color-scheme:dark;padding-top:0;animation:ps-in .22s cubic-bezier(.2,.8,.2,1)}
.ps-head{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;max-width:640px;margin:0 auto;padding:max(env(safe-area-inset-top),36px) 0 14px;background:var(--drawer,#0d0404)}
.ps-head .ph-ico{flex:none;margin-left:-10px}
.jv-phone .ps-head h2{flex:1;min-width:0;line-height:1.15;outline:none;overflow-wrap:anywhere}
.ps-page{display:flex;flex-direction:column;gap:22px;max-width:640px;margin:0 auto;padding-top:6px;animation:ps-in .22s cubic-bezier(.2,.8,.2,1)}
@keyframes ps-in{from{opacity:0;transform:translateX(24px)}}
.ps-card{overflow:hidden;border:1px solid var(--edge);border-radius:24px;background:var(--card,#1d0b0b)}
.ps-card>*+*{border-top:1px solid var(--edge)}
.jv-phone .jv-drawer .ps-row{display:flex;flex-direction:row;align-items:center;gap:18px;width:100%;min-height:72px;padding:12px 18px;border-width:0;background:none;color:var(--text);text-align:left;font:400 16px/1.35 var(--hud-font,"Geist Variable",sans-serif)}
.ps-card>.ps-row+.ps-row{border-top:1px solid var(--edge)!important}
.ps-row:active{background:rgba(255,255,255,.07)}
.ps-row:focus-visible{outline-offset:-3px}
.ps-row>svg{flex:none;color:var(--muted)}.ps-row>svg:first-child{color:color-mix(in srgb,var(--acc) 62%,#fff)}
.ps-row span{flex:1;min-width:0}.ps b,.ps-new b{font-weight:500}.ps-row b{display:block;font-size:17px}
.ps small{display:block;margin-top:2px;font-size:14px;line-height:1.4;color:var(--muted);overflow-wrap:anywhere}
.ps small.on{color:var(--text)}.ps small.on::before{content:"";display:inline-block;width:8px;height:8px;margin-right:8px;border-radius:50%;background:var(--acc)}
.ps legend output{float:none;margin-left:10px;font-size:15px;font-weight:400;color:var(--muted)}
.ps-pick{display:flex;flex-direction:column;gap:8px;font-size:15px;color:var(--muted)}
.ps-pick .ph-tabs button,.ps .pl-mode button{min-width:0;padding-inline:8px;overflow-wrap:anywhere}
.ps input[type=radio]{flex:none;width:24px;height:24px;margin:0;accent-color:var(--acc)}
.ps-text{padding:16px 18px;font-size:16px;line-height:1.45}.ps-text b{font-size:17px}
.ps-text p{margin:4px 0 0;color:var(--muted);text-wrap:pretty}.ps-text q{display:block;margin-top:8px;color:var(--text)}
.ps h3{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px;margin:0 0 10px;font:500 18px/1.3 var(--hud-font,"Geist Variable",sans-serif);color:var(--text)}
.ps h3 small{margin:0}
.ps form,.ps-ask{display:flex;flex-direction:column;gap:14px}.ps-ask p{margin:0;font-size:16px;line-height:1.45;color:var(--text)}
.ps .jv-hint{margin:0}.ps .jv-reset{flex:none}
.jv-phone .jv-drawer .pu.ps-pu{position:static;padding:0;overflow:visible;background:none}
.jv-phone .ps-new{height:auto;max-height:86dvh;padding:28px 0 max(env(safe-area-inset-bottom),20px)}
.ps-new h2{margin:0;padding:0 24px 8px;font:400 26px/1.2 var(--hud-font,"Geist Variable",sans-serif);letter-spacing:-.02em}
.ps-scroll{flex:1;min-height:0;overflow-y:auto;padding:0 6px;margin-bottom:14px}.ps-scroll>*+*{border-top:1px solid var(--edge)}
.ps-new .ph-start{flex:none}
.ps-themes,.ps-fonts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ps-theme{position:relative;display:flex;align-items:center;gap:12px;padding:12px;border:1px solid var(--edge);border-radius:20px;background:color-mix(in srgb,var(--tc) 8%,var(--tbg));color:var(--text);text-align:left;font-family:var(--hud-font,"Geist Variable",sans-serif);transition:border-color .2s,transform .15s,box-shadow .2s}
.ps-theme.on{border-color:var(--tc);box-shadow:0 0 0 1px var(--tc),0 8px 22px color-mix(in srgb,var(--tc) 26%,transparent)}
.ps-orb-dot{flex:none;width:36px;height:36px;border-radius:50%;background:radial-gradient(circle at 35% 32%,var(--tw),var(--tc) 58%,color-mix(in srgb,var(--tc) 20%,var(--tbg)) 100%);box-shadow:0 0 16px color-mix(in srgb,var(--tc) 65%,transparent)}
.ps-theme-meta,.ps-font-meta{flex:1;min-width:0;display:flex;flex-direction:column}
.ps-theme-meta b,.ps-font-meta b{font-size:14px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ps-theme-meta small,.ps-font-meta small{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ps-theme-check{position:absolute;top:8px;right:8px;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--acc);color:#050102}
.ps-font{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:14px 12px 12px;border:1px solid var(--edge);border-radius:20px;background:var(--card,#1d0b0b);color:var(--text);text-align:left;transition:border-color .2s,box-shadow .2s}
.ps-font.on{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc),0 8px 20px color-mix(in srgb,var(--acc) 22%,transparent)}
.ps-font-sample{font-size:16px;font-weight:500;letter-spacing:.03em;color:color-mix(in srgb,var(--acc) 35%,var(--text));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.ps-area{width:100%;min-height:96px;padding:12px 14px;border:1px solid var(--edge);border-radius:16px;background:var(--card,#1d0b0b);color:var(--text);font:400 15px/1.45 var(--hud-font,"Geist Variable",sans-serif);resize:vertical}
.jv-phone .ps .jv-swatches{flex-wrap:wrap;justify-content:flex-start;gap:12px}
@media (prefers-reduced-motion:reduce){.jv-phone .jv-drawer.ps,.ps-page{animation:none}}
`;

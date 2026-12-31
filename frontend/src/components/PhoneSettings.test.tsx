import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('@tauri-apps/api/core', () => ({ Channel: class {}, invoke: async () => ({ state: 'none', done: 0 }) }));
vi.mock('./PhoneVision', () => ({ CAM_CSS: '', openCam: vi.fn() }));
import { loadLink } from '../lib/phone';
import { ACCENTS } from '../lib/themes';
import { pageBefore, PhoneSettings, WhatsNew, type SettingsPage } from './PhoneSettings';
import { NOTES } from '../lib/releaseNotes';

type Props = Parameters<typeof PhoneSettings>[0];
const settings: Props['settings'] = {
  accent: 'ultron', font: 'geist', perf: 'balanced', persona: 'ultron', sfx: true, orbScale: 1, textScale: 1, appLock: false, tacticalHud: true, orbGestures: true, ambientBg: 'aurora',
  ears: 'browser', lang: 'en-IN', engine: 'ultron', browserVoice: '', kokoroVoice: 'bf_emma', rate: 1, model: 'ultron-free',
  replyStyle: 'short', callMe: 'sir', creator: '', autoListen: false, wakeWord: true, sensitivity: 3, pauseMs: 1600, bargeIn: true, look: 'orb', orb: 'neural',
};
const quiet: Props['updates'] = { mine: '1.4.0', update: null, step: 'none', percent: 0, error: '', open: false, close: vi.fn(), go: vi.fn(), show: vi.fn(), check: vi.fn() };
const html = (page: SettingsPage, more: Partial<Props> = {}) =>
  renderToStaticMarkup(
    <PhoneSettings page={page} onPage={vi.fn()} settings={settings} update={vi.fn()} onReset={vi.fn()} onLook={vi.fn()}
      accents={ACCENTS}
      pcVoices={[['bm_george', 'George'], ['bf_emma', 'Emma']]} phoneVoices={[]} link={loadLink()} linked={false} onLink={vi.fn()} onSave={vi.fn()}
      onScan={vi.fn()} onForget={vi.fn()} adhd={null} onAdhd={vi.fn()} supporter={null} onKey={vi.fn()} onSupport={vi.fn()}
      updates={quiet} {...more} />,
  ).replace(/<style>.*?<\/style>/gs, '');

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
});

it('lists every topic with its value now, About and help last', () => {
  const menu = html('menu');
  const names = [...menu.matchAll(/<b>(.*?)<\/b>/g)].map((m) => m[1]);
  expect(names).toEqual(['AI and keys', 'Your PC', 'Voice and language', 'Conversation', 'Look and theme', 'Pro mobile &amp; security', 'Support Ultron', 'About and help']);
  for (const now of ['Add a free key', 'Female, English (India)', 'Ultron, Short replies, calls you sir', 'Neural orb, Ultron Red', 'Floating orb, Assistant, App lock', 'Version 1.4.0']) expect(menu).toContain(now);
});

it('marks About and help when a new version is out', () => {
  const update = { version: '1.4.0', url: '', sha256: '', mb: 42, news: [] } as unknown as Props['updates']['update'];
  expect(html('menu', { updates: { ...quiet, update } })).toContain('Version 1.4.0 is ready for you');
});

it('keeps every setting reachable', () => {
  const linked = { linked: true, adhd: false };
  const on: [SettingsPage, string[], Partial<Props>?][] = [
    ['ai', ['OpenRouter', 'NVIDIA', 'Google', 'Claude', 'OpenAI', 'Gemma on this phone', 'Another AI']],
    ['gemma', ['Download (2.5 GB']],
    ['other', ['API key', 'Model', 'API address']],
    ['pc', ['Standalone', 'Linked to my PC']],
    ['pc', ['Your PC answers with'], linked],
    ['voice', ['Language you speak', 'தமிழ் (Tamil)', 'Male', 'Female', 'Speaking speed', 'Hands-free auto-listen', 'Say “Ultron” to start']],
    ['voice', ['Voice engine', 'Emma'], linked],
    ['talk', ['AI Persona', 'Ultron Prime', 'Ultron Tamil', 'Ultron Pro Coder', 'Ultron Custom', 'Replies', 'Ultron calls you', 'Who made it']],
    ['talk', ['ADHD mode'], linked],
    ['look', ['16 styles', 'Iron Arc', 'Jarvis Gold', 'Matrix Emerald', 'Cyber Magenta', 'AMOLED Pitch', '8 fonts', 'Orbitron', 'Rajdhani', 'JetBrains Mono', 'Playfair Royal', 'Pro HUD Studio', 'Orb size', 'Text size', 'Sci-Fi Sound FX', 'Side / Edge HUD Rail', 'Quick Actions Rail', 'Top Status Pill', 'One-Hand Orb Gestures', 'Ambient background', 'Deep Starfield', 'Cyber Horizon', 'Neural orb', 'Arc Reactor Ring', 'Liquid Mercury', 'Cyber Matrix', 'Web orb', 'Humanoid', 'Performance &amp; battery', 'Ultra 60fps', 'Battery Saver']],
    ['pro', ['Auto-Pilot Mode', 'Floating Mini-Orb', 'Biometric App Lock', 'Side Floating Accessibility Shortcut', 'Lock-Screen Speedometer Display', 'Set as Default Assistant', 'Quick Settings Tile', 'Share to Ultron']],
    ['support', ['Supporter key', 'Support Ultron']],
    ['about', ['Check for updates', 'What’s new', 'What you can say', 'Report a problem', 'Privacy', 'Source code', 'Credits', '@mrashwathama on Instagram', 'Open projects', 'Reset settings']],
    ['notes', NOTES.map((n) => `Version ${n.version}`)],
  ];
  for (const [page, texts, more] of on) for (const t of texts) expect(html(page, more), page).toContain(t);
  expect(html('talk')).not.toContain('ADHD');
});

it('goes back one page at a time', () => {
  expect(pageBefore('notes')).toBe('about');
  expect(pageBefore('gemma')).toBe('ai');
  expect(pageBefore('look')).toBe('menu');
  expect(pageBefore('menu')).toBeNull();
});

it('tells what is new after an update', () => {
  const card = renderToStaticMarkup(<WhatsNew notes={NOTES[0]} onClose={vi.fn()} />);
  expect(card).toContain(`What’s new in ${NOTES[0].version}`);
  for (const [name] of NOTES[0].items) expect(card).toContain(name);
});

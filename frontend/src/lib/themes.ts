import type { CSSProperties } from 'react';

export type ThemeDef = {
  label: string;
  tag: string;
  c: string;
  warm: string;
  bg: string;
  drawer: string;
  sheet: string;
  card: string;
  glass: string;
  text: string;
  muted: string;
};

/**
 * 16 full-palette mobile HUD themes. Each theme harmonizes the WebGL orb colour,
 * secondary aura glow, OLED background, translucent glass dock, bottom sheets,
 * and settings cards.
 */
export const ACCENTS = {
  ultron: {
    label: 'Ultron Red',
    tag: 'Classic Core',
    c: '#ff2a1f',
    warm: '#ff9a5a',
    bg: '#050102',
    drawer: '#0d0404',
    sheet: '#170808',
    card: '#1d0b0b',
    glass: 'rgba(34,12,12,.64)',
    text: '#fff3f0',
    muted: '#cdaea9',
  },
  arc: {
    label: 'Iron Arc',
    tag: 'Stark Cyan',
    c: '#3ee6ff',
    warm: '#80f5ff',
    bg: '#02070c',
    drawer: '#061018',
    sheet: '#0a1824',
    card: '#0f2030',
    glass: 'rgba(10,30,46,.66)',
    text: '#eefbff',
    muted: '#9ec4d6',
  },
  neon: {
    label: 'Neon Cyber',
    tag: 'Electric Blue',
    c: '#2f9bff',
    warm: '#7c6eff',
    bg: '#02050e',
    drawer: '#060c1a',
    sheet: '#0b1428',
    card: '#101d36',
    glass: 'rgba(14,26,52,.66)',
    text: '#eff5ff',
    muted: '#a3b8dc',
  },
  gold: {
    label: 'Jarvis Gold',
    tag: 'Royal Amber',
    c: '#ffc247',
    warm: '#ff7a29',
    bg: '#080501',
    drawer: '#120c04',
    sheet: '#1d1407',
    card: '#261b0b',
    glass: 'rgba(42,28,10,.66)',
    text: '#fff8ea',
    muted: '#d6c19e',
  },
  emerald: {
    label: 'Matrix Emerald',
    tag: 'Cyber Green',
    c: '#3dffa8',
    warm: '#00d4aa',
    bg: '#010805',
    drawer: '#04120c',
    sheet: '#081d14',
    card: '#0c271c',
    glass: 'rgba(8,36,24,.66)',
    text: '#edfff6',
    muted: '#9cccb7',
  },
  violet: {
    label: 'Quantum Violet',
    tag: 'Cosmic Purple',
    c: '#b388ff',
    warm: '#ff6be6',
    bg: '#06020d',
    drawer: '#0e071a',
    sheet: '#170d29',
    card: '#201336',
    glass: 'rgba(32,16,54,.66)',
    text: '#f6f0ff',
    muted: '#bfa9dc',
  },
  crimson: {
    label: 'Blood Crimson',
    tag: 'Ruby Magma',
    c: '#ff4d5e',
    warm: '#ff8a65',
    bg: '#090204',
    drawer: '#14060a',
    sheet: '#200b11',
    card: '#2a1017',
    glass: 'rgba(44,12,20,.66)',
    text: '#fff1f3',
    muted: '#d4a6ae',
  },
  magenta: {
    label: 'Cyber Magenta',
    tag: 'Synthwave',
    c: '#ff2ea6',
    warm: '#a855f7',
    bg: '#0a0108',
    drawer: '#150512',
    sheet: '#210a1d',
    card: '#2c1027',
    glass: 'rgba(46,12,38,.66)',
    text: '#fff0fa',
    muted: '#d6a4c7',
  },
  solar: {
    label: 'Solar Flare',
    tag: 'Molten Sun',
    c: '#ff6b1a',
    warm: '#ffd166',
    bg: '#0a0401',
    drawer: '#150903',
    sheet: '#221006',
    card: '#2d160a',
    glass: 'rgba(48,22,8,.66)',
    text: '#fff4ec',
    muted: '#d8b49c',
  },
  arctic: {
    label: 'Arctic Ice',
    tag: 'Glacial Frost',
    c: '#7dd3fc',
    warm: '#e0f2fe',
    bg: '#03070b',
    drawer: '#081018',
    sheet: '#0f1b26',
    card: '#152534',
    glass: 'rgba(18,34,48,.66)',
    text: '#f2faff',
    muted: '#a6c2d4',
  },
  venom: {
    label: 'Toxic Venom',
    tag: 'Acid Lime',
    c: '#a3e635',
    warm: '#22c55e',
    bg: '#040801',
    drawer: '#0b1204',
    sheet: '#131f08',
    card: '#1a290c',
    glass: 'rgba(24,40,10,.66)',
    text: '#f5ffe8',
    muted: '#b4cc98',
  },
  sapphire: {
    label: 'Royal Sapphire',
    tag: 'Deep Cobalt',
    c: '#4f7cff',
    warm: '#38bdf8',
    bg: '#02040d',
    drawer: '#060a1c',
    sheet: '#0b122c',
    card: '#111b3c',
    glass: 'rgba(14,24,58,.66)',
    text: '#eef3ff',
    muted: '#9fb2dc',
  },
  rosegold: {
    label: 'Rose Gold',
    tag: 'Warm Blush',
    c: '#fb7185',
    warm: '#fdba74',
    bg: '#0a0305',
    drawer: '#15080b',
    sheet: '#210f14',
    card: '#2c151c',
    glass: 'rgba(46,18,26,.66)',
    text: '#fff2f4',
    muted: '#d5aeb6',
  },
  teal: {
    label: 'Aurora Teal',
    tag: 'Northern Lights',
    c: '#2dd4bf',
    warm: '#818cf8',
    bg: '#010909',
    drawer: '#041314',
    sheet: '#081f21',
    card: '#0d2a2d',
    glass: 'rgba(10,40,42,.66)',
    text: '#edfffe',
    muted: '#9bc9c9',
  },
  obsidian: {
    label: 'Obsidian Mono',
    tag: 'Stealth OLED',
    c: '#e5e7eb',
    warm: '#94a3b8',
    bg: '#020203',
    drawer: '#0a0a0c',
    sheet: '#141418',
    card: '#1c1c22',
    glass: 'rgba(26,26,32,.7)',
    text: '#f8fafc',
    muted: '#a1a8b3',
  },
  amoled: {
    label: 'AMOLED Pitch',
    tag: 'Pure Black',
    c: '#ff3b30',
    warm: '#ff6961',
    bg: '#000000',
    drawer: '#000000',
    sheet: '#0a0a0a',
    card: '#121212',
    glass: 'rgba(14,14,14,.82)',
    text: '#ffffff',
    muted: '#a8a8ad',
  },
} as const satisfies Record<string, ThemeDef>;

export type Accent = keyof typeof ACCENTS;
export type PerfMode = 'balanced' | 'smooth' | 'saver';

export type FontDef = {
  label: string;
  tag: string;
  sample: string;
  family: string;
};

/** 8 offline-bundled stylish fonts (every font keeps Noto Sans Tamil crisp for Tamil text). */
export const FONTS = {
  geist: {
    label: 'Geist Modern',
    tag: 'Clean Tech',
    sample: 'ULTRON · Ready',
    family: '"Geist Variable", "Noto Sans Tamil Variable", Roboto, system-ui, sans-serif',
  },
  orbitron: {
    label: 'Orbitron',
    tag: 'Sci-Fi Cyber',
    sample: 'ULTRON · ONLINE',
    family: '"Orbitron Variable", "Noto Sans Tamil Variable", sans-serif',
  },
  rajdhani: {
    label: 'Rajdhani',
    tag: 'Tactical HUD',
    sample: 'ULTRON · SYSTEM',
    family: '"Rajdhani", "Noto Sans Tamil Variable", sans-serif',
  },
  space: {
    label: 'Space Grotesk',
    tag: 'Neo Geometric',
    sample: 'ULTRON · Future',
    family: '"Space Grotesk Variable", "Noto Sans Tamil Variable", sans-serif',
  },
  syne: {
    label: 'Syne Display',
    tag: 'Bold Editorial',
    sample: 'ULTRON · Vision',
    family: '"Syne Variable", "Noto Sans Tamil Variable", sans-serif',
  },
  mono: {
    label: 'JetBrains Mono',
    tag: 'Hacker Terminal',
    sample: 'ultron://ready',
    family: '"JetBrains Mono Variable", "Noto Sans Tamil Variable", monospace',
  },
  playfair: {
    label: 'Playfair Royal',
    tag: 'Luxury Serif',
    sample: 'Ultron · Classic',
    family: '"Playfair Display Variable", "Noto Sans Tamil Variable", serif',
  },
  tamil: {
    label: 'Noto Tamil',
    tag: 'தமிழ் Crisp',
    sample: 'வணக்கம் · Ultron',
    family: '"Noto Sans Tamil Variable", "Geist Variable", sans-serif',
  },
} as const satisfies Record<string, FontDef>;

export type FontId = keyof typeof FONTS;
export const ACCENT_KEYS = Object.keys(ACCENTS) as Accent[];
export const FONT_KEYS = Object.keys(FONTS) as FontId[];

export function resolveAccent(id: string | undefined): Accent {
  return id && id in ACCENTS ? (id as Accent) : 'ultron';
}

export function resolveFont(id: string | undefined): FontId {
  return id && id in FONTS ? (id as FontId) : 'geist';
}

export function themeVars(id: Accent, font: FontId = 'geist'): CSSProperties {
  const t = ACCENTS[resolveAccent(id)];
  const f = FONTS[resolveFont(font)];
  return {
    '--acc': t.c,
    '--warm': t.warm,
    '--bg': t.bg,
    '--drawer': t.drawer,
    '--sheet': t.sheet,
    '--card': t.card,
    '--glass': t.glass,
    '--text': t.text,
    '--muted': t.muted,
    '--hud-font': f.family,
  } as CSSProperties;
}

/** Mobile GPU/FPS tuning profiles for the WebGL2 NeuralOrb & HUD animations. */
export const PERF_PROFILES: Record<PerfMode, { label: string; about: string; grains: number; maxDpr: number; activeMs: number; idleMs: number }> = {
  balanced: {
    label: 'Balanced',
    about: 'Smooth & cool — optimized GPU particles and adaptive FPS',
    grains: 48000,
    maxDpr: 1.5,
    activeMs: 22,
    idleMs: 42,
  },
  smooth: {
    label: 'Ultra 60fps',
    about: 'Silky 60fps animations and sharper orb detail (uses more battery)',
    grains: 72000,
    maxDpr: 2.0,
    activeMs: 16,
    idleMs: 32,
  },
  saver: {
    label: 'Battery Saver',
    about: 'Lightweight GPU mode, lower frame rate and no heavy blur',
    grains: 28000,
    maxDpr: 1.15,
    activeMs: 42,
    idleMs: 66,
  },
};

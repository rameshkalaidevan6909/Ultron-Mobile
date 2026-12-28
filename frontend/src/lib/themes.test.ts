import { describe, expect, it } from 'vitest';
import { ACCENTS, ACCENT_KEYS, FONTS, FONT_KEYS, PERF_PROFILES, resolveAccent, resolveFont, themeVars } from './themes';

describe('themes', () => {
  it('provides at least 16 distinct mobile themes with valid hex accents', () => {
    expect(ACCENT_KEYS.length).toBeGreaterThanOrEqual(16);
    const labels = new Set(ACCENT_KEYS.map((k) => ACCENTS[k].label));
    expect(labels.size).toBe(ACCENT_KEYS.length);
    for (const k of ACCENT_KEYS) {
      expect(ACCENTS[k].c).toMatch(/^#[0-9a-f]{6}$/i);
      expect(ACCENTS[k].warm).toMatch(/^#[0-9a-f]{6}$/i);
      expect(ACCENTS[k].bg).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('provides at least 8 distinct stylish fonts with Tamil fallback', () => {
    expect(FONT_KEYS.length).toBeGreaterThanOrEqual(8);
    for (const f of FONT_KEYS) {
      expect(FONTS[f].family).toContain('Noto Sans Tamil Variable');
    }
    expect(resolveFont('orbitron')).toBe('orbitron');
    expect(resolveFont('bad-font')).toBe('geist');
  });

  it('safely resolves unknown theme IDs back to ultron', () => {
    expect(resolveAccent('arc')).toBe('arc');
    expect(resolveAccent('amoled')).toBe('amoled');
    expect(resolveAccent('unknown-theme')).toBe('ultron');
    expect(resolveAccent(undefined)).toBe('ultron');
  });

  it('produces complete CSS custom properties for each theme and font', () => {
    const vars = themeVars('emerald', 'orbitron') as Record<string, string>;
    expect(vars['--acc']).toBe(ACCENTS.emerald.c);
    expect(vars['--bg']).toBe(ACCENTS.emerald.bg);
    expect(vars['--sheet']).toBe(ACCENTS.emerald.sheet);
    expect(vars['--card']).toBe(ACCENTS.emerald.card);
    expect(vars['--glass']).toBe(ACCENTS.emerald.glass);
    expect(vars['--hud-font']).toBe(FONTS.orbitron.family);
  });

  it('orders mobile performance profiles from lowest to highest GPU load', () => {
    expect(PERF_PROFILES.saver.grains).toBeLessThan(PERF_PROFILES.balanced.grains);
    expect(PERF_PROFILES.balanced.grains).toBeLessThan(PERF_PROFILES.smooth.grains);
  });
});

import { describe, expect, it } from 'vitest';
import { AMBIENT_BG_KEYS, ORB_STYLE_KEYS, resolveAmbientBg, resolveOrbStyle } from './hudCores';

describe('hudCores resolvers', () => {
  it('resolves all 5 visual orb styles and falls back safely', () => {
    expect(ORB_STYLE_KEYS).toEqual(['neural', 'reactor', 'mercury', 'matrix', 'classic']);
    for (const k of ORB_STYLE_KEYS) expect(resolveOrbStyle(k)).toBe(k);
    expect(resolveOrbStyle('unknown')).toBe('neural');
    expect(resolveOrbStyle(undefined)).toBe('neural');
  });

  it('resolves all 4 ambient backgrounds and falls back safely', () => {
    expect(AMBIENT_BG_KEYS).toEqual(['aurora', 'starfield', 'grid', 'none']);
    for (const k of AMBIENT_BG_KEYS) expect(resolveAmbientBg(k)).toBe(k);
    expect(resolveAmbientBg('invalid')).toBe('aurora');
  });
});

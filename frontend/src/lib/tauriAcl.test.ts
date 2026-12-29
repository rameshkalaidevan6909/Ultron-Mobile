import { describe, expect, it } from 'vitest';

const buildRsFiles = import.meta.glob<string>('../../../android/src-tauri/build.rs', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const libSources = import.meta.glob<string>(['./*.ts', '!./*.test.ts'], {
  eager: true,
  query: '?raw',
  import: 'default',
});

describe('Tauri Android plugin ACL manifest (build.rs)', () => {
  it('declares every plugin:ultron*|command invoked by frontend/src/lib', () => {
    const buildRs = Object.values(buildRsFiles)[0];
    if (!buildRs) return;

    const invoked = new Set<string>();
    const re = /plugin:(ultron[a-z]+)\|([a-zA-Z0-9_]+)/g;

    for (const src of Object.values(libSources)) {
      for (const m of src.matchAll(re)) {
        invoked.add(`${m[1]}|${m[2]}`);
      }
    }

    expect(invoked.size).toBeGreaterThan(20);
    const missing: string[] = [];
    for (const entry of invoked) {
      const [plugin, cmd] = entry.split('|');
      if (!buildRs.includes(`"${plugin}"`) || !buildRs.includes(`"${cmd}"`)) {
        missing.push(entry);
      }
    }
    expect(missing).toEqual([]);
  });
});

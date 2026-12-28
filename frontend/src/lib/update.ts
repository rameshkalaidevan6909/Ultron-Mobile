/**
 * New versions of the phone app, straight from Ultron Mobile's own GitHub releases,
 * plus live upstream feature gathering from OpenUltron.
 * UpdatePlugin.kt downloads the file, verifies SHA-256, and opens Android's installer.
 */
import { Channel, invoke } from '@tauri-apps/api/core';

type Asset = { name: string; size: number; digest?: string | null; browser_download_url: string };
export type Release = { tag_name: string; body?: string | null; draft?: boolean; assets: Asset[] };
export type Update = { version: string; url: string; sha256: string; mb: number; news: string[] };
type Phone = { version: string; abis: string[]; ready: string };

export const MOBILE_REPO = 'rameshkalaidevan6909/Ultron-Mobile';
export const UPSTREAM_REPO = 'codeWithNitish01/OpenUltron';

const RELEASES = `https://api.github.com/repos/${MOBILE_REPO}/releases?per_page=30`;
const UPSTREAM_COMMITS = `https://api.github.com/repos/${UPSTREAM_REPO}/commits?per_page=8`;
const CHIP: Record<string, string> = { 'arm64-v8a': 'arm64', x86_64: 'x86_64' };
const HOUR = 3600_000;

const numbers = (v: string) => v.split(/[.-]/, 3).map((n) => parseInt(n, 10) || 0);
export const isNewer = (a: string, b: string): boolean => {
  const [x, y] = [numbers(a), numbers(b)];
  const i = [0, 1, 2].find((n) => x[n] !== y[n]);
  return i !== undefined && x[i] > y[i];
};

/** Up to four short lines from the release's "New", "What's New", and "Fixed" lists, as plain text. */
export function whatsNew(body: string): string[] {
  const out: string[] = [];
  let on = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^#+\s/.test(line)) on = /^#+\s*(new|fixed|what.s new)\b/i.test(line);
    const item = on && /^(?:[-*]|\d+\.)\s+(.+)/.exec(line)?.[1];
    if (!item) continue;
    const text = (/^\*\*(.+?)\*\*/.exec(item)?.[1] ?? item.split(/(?<=[.:])\s/)[0]).replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '').replace(/[.:]$/, '');
    out.push(text.length > 90 ? `${text.slice(0, 88).trimEnd()}…` : text);
  }
  return out.slice(0, 4);
}

/** Extract direct Ultron-Mobile APK link + SHA-256 from release notes when no binary asset is attached. */
function bodyApk(body: string, abis: string[]): { url: string; sha256: string; mb: number } | null {
  if (!abis.includes('arm64-v8a')) return null;
  const url = /https:\/\/github\.com\/rameshkalaidevan6909\/Ultron-Mobile\/raw\/main\/releases\/[0-9A-Za-z.-]+-arm64\.apk/.exec(body)?.[0];
  const sha256 = /SHA-?256[^0-9a-f]{1,12}([0-9a-f]{64})/i.exec(body)?.[1]?.toLowerCase();
  if (!url || !sha256) return null;
  const mb = Number(/(\d{2,3})\s*MB/i.exec(body)?.[1] ?? 42);
  return { url, sha256, mb };
}

/** The newest Android version that is newer than yours and made for your phone's chip. */
export function pick(releases: Release[], phone: Pick<Phone, 'version' | 'abis'>): Update | null {
  let best: Update | null = null;
  for (const r of releases) {
    const version = /^(?:android-v|v)(\d+\.\d+\.\d+)(?:-mobile|-test|$)/.exec(r.tag_name)?.[1];
    const isAndroidTag = /^android-v\d+\.\d+\.\d+/.test(r.tag_name) || /^v\d+\.\d+\.\d+-mobile/.test(r.tag_name);
    if (!version || !isAndroidTag || r.draft || !isNewer(version, best?.version ?? phone.version)) continue;

    const file = phone.abis.map((abi) => r.assets.find((a) => CHIP[abi] && a.name.endsWith(`-${CHIP[abi]}.apk`))).find(Boolean);
    const sha256 = file?.digest?.replace(/^sha256:/, '');
    if (file && sha256) {
      best = { version, url: file.browser_download_url, sha256, mb: Math.round(file.size / 1e6), news: whatsNew(r.body ?? '') };
      continue;
    }
    const inline = bodyApk(r.body ?? '', phone.abis);
    if (inline) {
      best = { version, ...inline, news: whatsNew(r.body ?? '') };
    }
  }
  return best;
}

export const phoneApp = (): Promise<Phone> => invoke<Phone>('plugin:ultronupdate|state');

/** Asks GitHub. It sees your internet address and nothing else about you. */
export async function findUpdate(phone: Phone): Promise<Update | null> {
  const r = await fetch(RELEASES, { signal: AbortSignal.timeout(15_000), headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const u = pick((await r.json()) as Release[], phone);
  localStorage.setItem('ultron.update.checked', String(Date.now()));
  localStorage.setItem('ultron.update.found', JSON.stringify(u));
  return u;
}

export type UpstreamFeatureItem = { sha: string; message: string; date: string; url: string };

/** Gathers latest upstream OpenUltron commits/features directly from GitHub API (zero API key). */
export async function gatherUpstreamFeatures(): Promise<UpstreamFeatureItem[]> {
  const r = await fetch(UPSTREAM_COMMITS, {
    signal: AbortSignal.timeout(12_000),
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!r.ok) throw new Error(`Upstream check failed (${r.status})`);
  const rows = (await r.json()) as Array<{
    sha?: string;
    html_url?: string;
    commit?: { message?: string; author?: { date?: string } };
  }>;
  return rows
    .filter((c) => c.commit?.message)
    .map((c) => ({
      sha: (c.sha ?? '').slice(0, 7),
      message: (c.commit?.message ?? '').split('\n')[0].trim(),
      date: (c.commit?.author?.date ?? '').slice(0, 10),
      url: c.html_url ?? `https://github.com/${UPSTREAM_REPO}`,
    }));
}

/** Build a pre-filled GitHub Issue URL on Ultron-Mobile to queue a new code upgrade. */
export function buildUpgradeIssueUrl(title: string, spec: string): string {
  const q = new URLSearchParams({
    title: `[Auto-Upgrade] ${title.slice(0, 80)}`,
    body: spec.slice(0, 3500),
    labels: 'auto-upgrade',
  });
  return `https://github.com/${MOBILE_REPO}/issues/new?${q.toString()}`;
}

/** What the last look found, until you have it. */
export function lastFound(phone: Pick<Phone, 'version'>): Update | null {
  try {
    const u = JSON.parse(localStorage.getItem('ultron.update.found') ?? 'null') as Update | null;
    return u && isNewer(u.version, phone.version) ? u : null;
  } catch {
    return null;
  }
}

/** By itself: when you open Ultron or come back to it, at most every six hours. */
export const checkIsDue = (now = Date.now()): boolean => Math.abs(now - Number(localStorage.getItem('ultron.update.checked') ?? 0)) > 6 * HOUR;

/** "Later" keeps the pop-up away for a day. A newer version asks again at once. */
export const later = (version: string, now = Date.now()) => localStorage.setItem('ultron.update.later', JSON.stringify([version, now]));
export function mayAsk(version: string, now = Date.now()): boolean {
  try {
    const [v, at] = JSON.parse(localStorage.getItem('ultron.update.later') ?? '[]');
    return v !== version || now - at > 24 * HOUR;
  } catch {
    return true;
  }
}

export function download(u: Update, onPercent: (n: number) => void): Promise<void> {
  const onData = new Channel<{ percent: number }>();
  onData.onmessage = (m) => onPercent(m.percent);
  return invoke('plugin:ultronupdate|get', { url: u.url, sha256: u.sha256, mb: u.mb, onData });
}
export const install = (): Promise<void> => invoke('plugin:ultronupdate|install');

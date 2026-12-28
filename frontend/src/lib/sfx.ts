/**
 * Zero-asset synthesized sci-fi HUD chimes using Web Audio API.
 * Instant, offline, lightweight, and safely no-ops when muted or unavailable.
 */
export type SfxKind = 'wake' | 'listen' | 'send' | 'done' | 'tap';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  return ctx;
}

function tone(c: AudioContext, freq: number, endFreq: number, start: number, dur: number, gainPeak: number, type: OscillatorType = 'sine') {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(start);
  osc.stop(start + dur + 0.01);
}

export function playSfx(kind: SfxKind, enabled = true): void {
  if (!enabled) return;
  try {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    switch (kind) {
      case 'wake':
        tone(c, 340, 680, t, 0.14, 0.06, 'triangle');
        tone(c, 680, 920, t + 0.07, 0.16, 0.045, 'sine');
        break;
      case 'listen':
        tone(c, 520, 780, t, 0.11, 0.055, 'sine');
        break;
      case 'send':
        tone(c, 460, 620, t, 0.08, 0.04, 'triangle');
        break;
      case 'done':
        tone(c, 660, 880, t, 0.1, 0.04, 'sine');
        tone(c, 880, 1040, t + 0.08, 0.14, 0.035, 'sine');
        break;
      case 'tap':
        tone(c, 520, 420, t, 0.035, 0.025, 'sine');
        break;
    }
  } catch {
    // Ignore on browsers/WebViews blocking AudioContext before gesture
  }
}

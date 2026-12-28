import { useEffect, useRef } from 'react';
import type { CorePhase } from '../lib/hudCores';

/**
 * Live Circular Voice Waveform Ring surrounding the Orb.
 * Zero rAF wakeups while idle or backgrounded; pulses smoothly during listening, thinking & speaking.
 */
export function VoiceRing({
  phase,
  saver = false,
}: {
  phase: CorePhase;
  saver?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Resolve live CSS theme colors from the root element
    const readColors = () => {
      const style = getComputedStyle(canvas);
      const acc = style.getPropertyValue('--acc').trim() || '#ff2a1f';
      const warm = style.getPropertyValue('--warm').trim() || '#ff9a5a';
      return { acc, warm };
    };

    const drawStatic = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, saver ? 1 : 2);
      const size = canvas.clientWidth || 320;
      if (canvas.width !== Math.round(size * dpr)) {
        canvas.width = canvas.height = Math.round(size * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const { acc } = readColors();
      const c = size / 2;
      const r = size * 0.455;
      ctx.strokeStyle = acc;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([2, 7]);
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    };

    if (phase === 'idle' || saver) {
      drawStatic();
      return;
    }

    let raf = 0;
    let lastT = 0;
    const bars = 48;

    const frame = (t: number) => {
      if (document.hidden) return;
      raf = requestAnimationFrame(frame);
      if (t - lastT < 28) return; // ~36fps smooth & battery-friendly
      lastT = t;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = canvas.clientWidth || 320;
      if (canvas.width !== Math.round(size * dpr)) {
        canvas.width = canvas.height = Math.round(size * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const { acc, warm } = readColors();
      const c = size / 2;
      const innerR = size * 0.425;
      const maxBar = size * (phase === 'speaking' ? 0.068 : phase === 'listening' ? 0.062 : 0.038);
      const sec = t / 1000;

      // Subtle plasma ripple wave while listening or speaking
      if (phase === 'listening' || phase === 'speaking') {
        const wavePhase = (sec * 0.75) % 1;
        ctx.strokeStyle = phase === 'speaking' ? warm : acc;
        ctx.globalAlpha = (1 - wavePhase) * 0.34;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(c, c, innerR + wavePhase * size * 0.065, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Radial audio equalizer bars
      ctx.lineCap = 'round';
      for (let i = 0; i < bars; i++) {
        const ang = (i / bars) * Math.PI * 2 - Math.PI / 2;
        let energy: number;
        if (phase === 'thinking') {
          const sweep = (Math.sin(ang - sec * 5.2) + 1) * 0.5;
          energy = 0.14 + Math.pow(sweep, 3) * 0.86;
        } else if (phase === 'speaking') {
          const h1 = Math.sin(sec * 8.5 + i * 0.45);
          const h2 = Math.cos(sec * 13.2 - i * 0.85);
          const h3 = Math.sin(sec * 4.3 + i * 0.22);
          energy = 0.2 + Math.abs(h1 * 0.5 + h2 * 0.32 + h3 * 0.18) * 0.8;
        } else {
          // listening
          const h1 = Math.sin(sec * 6.2 + i * 0.38);
          const h2 = Math.cos(sec * 10.4 - i * 0.7);
          energy = 0.18 + Math.abs(h1 * 0.6 + h2 * 0.4) * 0.82;
        }

        const len = Math.max(3, maxBar * energy);
        const r0 = innerR;
        const r1 = innerR + len;
        ctx.strokeStyle = energy > 0.68 ? warm : acc;
        ctx.globalAlpha = 0.32 + energy * 0.68;
        ctx.lineWidth = Math.max(2, size * 0.008);
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(ang) * r0, c + Math.sin(ang) * r0);
        ctx.lineTo(c + Math.cos(ang) * r1, c + Math.sin(ang) * r1);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    raf = requestAnimationFrame(frame);
    const onVis = () => {
      if (!document.hidden) {
        lastT = 0;
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      cancelAnimationFrame(raf);
    };
  }, [phase, saver]);

  return <canvas ref={canvasRef} className="ph-vring" aria-hidden="true" />;
}

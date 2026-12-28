/**
 * Futuristic 2D Canvas Visual Cores & Ambient Background definitions for Ultron Mobile v1.2.0.
 * Zero WebGL overhead — ultra-crisp 60fps mobile OLED rendering that syncs to every theme accent.
 */

export type OrbStyle = 'neural' | 'reactor' | 'mercury' | 'matrix' | 'classic';
export type AmbientBg = 'aurora' | 'starfield' | 'grid' | 'none';
export type CorePhase = 'idle' | 'listening' | 'thinking' | 'speaking';

export const ORB_STYLE_KEYS: OrbStyle[] = ['neural', 'reactor', 'mercury', 'matrix', 'classic'];

export const AMBIENT_BG_KEYS: AmbientBg[] = ['aurora', 'starfield', 'grid', 'none'];

export const AMBIENT_BGS: Record<AmbientBg, { label: string; desc: string }> = {
  aurora: { label: 'Aurora Glow', desc: 'Deep OLED plasma aura drifting under the HUD' },
  starfield: { label: 'Deep Starfield', desc: 'Subtle zero-battery twinkling cosmic particles' },
  grid: { label: 'Cyber Horizon', desc: 'Ultra-thin holographic tactical perspective grid' },
  none: { label: 'Pure OLED Black', desc: 'Zero ambient layer for maximum battery & contrast' },
};

export function resolveOrbStyle(v?: string): OrbStyle {
  return ORB_STYLE_KEYS.includes(v as OrbStyle) ? (v as OrbStyle) : 'neural';
}

export function resolveAmbientBg(v?: string): AmbientBg {
  return AMBIENT_BG_KEYS.includes(v as AmbientBg) ? (v as AmbientBg) : 'aurora';
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [255, 42, 31];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const rgba = (rgb: [number, number, number], a: number) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a.toFixed(3)})`;

/**
 * 1. Arc Reactor Ring — Multi-ring Stark-style concentric energy segments & pulsing core.
 */
export function drawArcReactor(
  g: CanvasRenderingContext2D,
  size: number,
  tMs: number,
  level: number,
  phase: CorePhase,
  accentHex: string,
  warmHex: string,
) {
  const t = tMs / 1000;
  const c = size / 2;
  const r = size * 0.36;
  const acc = hexToRgb(accentHex);
  const warm = hexToRgb(warmHex);
  const speed = phase === 'thinking' ? 3.2 : phase === 'speaking' ? 1.8 : phase === 'listening' ? 1.4 : 0.45;
  const pulse = 1 + level * 0.14 + Math.sin(t * (phase === 'idle' ? 2.1 : 6.2)) * 0.03;

  // Ambient core halo
  const halo = g.createRadialGradient(c, c, r * 0.05, c, c, r * 1.25);
  halo.addColorStop(0, rgba(warm, 0.42 + level * 0.35));
  halo.addColorStop(0.42, rgba(acc, 0.28 + level * 0.25));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(c, c, r * 1.25, 0, Math.PI * 2);
  g.fill();

  // Outer segmented power ring (12 coil blocks)
  g.save();
  g.translate(c, c);
  g.rotate(t * 0.35 * speed);
  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2 + 0.06;
    const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.06;
    const lit = 0.48 + 0.45 * Math.sin(t * 4 + i * 0.9) * (phase === 'idle' ? 0.35 : 1);
    g.strokeStyle = rgba(acc, Math.min(1, lit + level * 0.3));
    g.lineWidth = Math.max(4, size * 0.022);
    g.lineCap = 'butt';
    g.beginPath();
    g.arc(0, 0, r * 0.94 * pulse, a0, a1);
    g.stroke();
  }
  g.restore();

  // Counter-rotating tactical dashed telemetry ring
  g.save();
  g.translate(c, c);
  g.rotate(-t * 0.62 * speed);
  g.strokeStyle = rgba(warm, 0.65);
  g.lineWidth = Math.max(1.5, size * 0.007);
  g.setLineDash([r * 0.18, r * 0.12, r * 0.05, r * 0.12]);
  g.beginPath();
  g.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);

  // 36 radial precision ticks
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    const major = i % 3 === 0;
    const r0 = r * (major ? 0.56 : 0.6);
    const r1 = r * (major ? 0.66 + level * 0.08 : 0.64);
    g.strokeStyle = rgba(major ? warm : acc, major ? 0.85 : 0.38);
    g.lineWidth = major ? 2 : 1;
    g.beginPath();
    g.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
    g.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
    g.stroke();
  }
  g.restore();

  // Inner reactor ring + glowing core nucleus
  const coreR = r * (0.34 + level * 0.1) * pulse;
  const nuc = g.createRadialGradient(c, c, 0, c, c, coreR);
  nuc.addColorStop(0, '#ffffff');
  nuc.addColorStop(0.35, rgba(warm, 0.92));
  nuc.addColorStop(0.75, rgba(acc, 0.65));
  nuc.addColorStop(1, rgba(acc, 0));
  g.fillStyle = nuc;
  g.beginPath();
  g.arc(c, c, coreR, 0, Math.PI * 2);
  g.fill();

  // Geometric triangle/hex inner containment frame
  g.save();
  g.translate(c, c);
  g.rotate(t * 0.9 * speed);
  g.strokeStyle = 'rgba(255,255,255,0.72)';
  g.lineWidth = 1.6;
  g.beginPath();
  for (let i = 0; i <= 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const x = Math.cos(ang) * r * 0.44;
    const y = Math.sin(ang) * r * 0.44;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.restore();
}

/**
 * 2. Liquid Mercury Blob — Organic morphing holographic plasma sphere with specular sheen.
 */
export function drawLiquidMercury(
  g: CanvasRenderingContext2D,
  size: number,
  tMs: number,
  level: number,
  phase: CorePhase,
  accentHex: string,
  warmHex: string,
) {
  const t = tMs / 1000;
  const c = size / 2;
  const baseR = size * 0.29;
  const acc = hexToRgb(accentHex);
  const warm = hexToRgb(warmHex);
  const energy = phase === 'thinking' ? 0.22 : phase === 'idle' ? 0.08 : 0.14 + level * 0.24;
  const speed = phase === 'thinking' ? 2.6 : phase === 'idle' ? 0.9 : 1.7;

  // Outer diffuse glow
  const glow = g.createRadialGradient(c, c, baseR * 0.2, c, c, baseR * 1.6);
  glow.addColorStop(0, rgba(acc, 0.45 + level * 0.3));
  glow.addColorStop(0.55, rgba(warm, 0.16));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.beginPath();
  g.arc(c, c, baseR * 1.6, 0, Math.PI * 2);
  g.fill();

  // Draw 2 layered morphing harmonic membranes
  for (let layer = 0; layer < 2; layer++) {
    const pts = 72;
    const layerR = baseR * (layer === 0 ? 1.04 : 0.86);
    g.beginPath();
    for (let i = 0; i <= pts; i++) {
      const ang = (i / pts) * Math.PI * 2;
      const w1 = Math.sin(ang * 3 + t * 1.8 * speed + layer * 1.4);
      const w2 = Math.cos(ang * 5 - t * 2.3 * speed + layer);
      const w3 = Math.sin(ang * 7 + t * 3.1 * speed) * 0.45;
      const rad = layerR * (1 + (w1 * 0.55 + w2 * 0.35 + w3) * energy);
      const x = c + Math.cos(ang) * rad;
      const y = c + Math.sin(ang) * rad;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();

    const grad = g.createRadialGradient(
      c - baseR * 0.32,
      c - baseR * 0.32,
      baseR * 0.08,
      c,
      c,
      layerR * 1.25,
    );
    if (layer === 0) {
      grad.addColorStop(0, 'rgba(255,255,255,0.85)');
      grad.addColorStop(0.35, rgba(warm, 0.72));
      grad.addColorStop(0.72, rgba(acc, 0.78));
      grad.addColorStop(1, rgba(acc, 0.18));
    } else {
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.45, rgba(acc, 0.55));
      grad.addColorStop(1, rgba(warm, 0.25));
    }
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = layer === 0 ? rgba(warm, 0.55) : 'rgba(255,255,255,0.45)';
    g.lineWidth = layer === 0 ? 1.5 : 1;
    g.stroke();
  }
}

// Deterministic Fibonacci sphere points for the Cyber Matrix swarm
const MATRIX_POINTS = Array.from({ length: 84 }, (_, i) => {
  const phi = Math.acos(1 - (2 * (i + 0.5)) / 84);
  const theta = Math.PI * (1 + Math.sqrt(5)) * i;
  return {
    x: Math.sin(phi) * Math.cos(theta),
    y: Math.cos(phi),
    z: Math.sin(phi) * Math.sin(theta),
  };
});

/**
 * 3. Cyber Matrix Particles — 3D-projected orbital constellation with synaptic links.
 */
export function drawMatrixSwarm(
  g: CanvasRenderingContext2D,
  size: number,
  tMs: number,
  level: number,
  phase: CorePhase,
  accentHex: string,
  warmHex: string,
) {
  const t = tMs / 1000;
  const c = size / 2;
  const r = size * (0.31 + level * 0.045);
  const acc = hexToRgb(accentHex);
  const warm = hexToRgb(warmHex);
  const spin = phase === 'thinking' ? 1.9 : phase === 'speaking' ? 1.15 : phase === 'listening' ? 0.95 : 0.35;
  const ry = t * spin;
  const rx = Math.sin(t * 0.45) * 0.55;
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);

  // Inner subtle core glow
  const core = g.createRadialGradient(c, c, 0, c, c, r * 1.15);
  core.addColorStop(0, rgba(warm, 0.28 + level * 0.3));
  core.addColorStop(0.6, rgba(acc, 0.14));
  core.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = core;
  g.beginPath();
  g.arc(c, c, r * 1.15, 0, Math.PI * 2);
  g.fill();

  const projected = MATRIX_POINTS.map((p, idx) => {
    const wave = 1 + Math.sin(t * 3.5 + idx * 0.4) * (phase === 'idle' ? 0.03 : 0.08 + level * 0.12);
    const x1 = p.x * cosY - p.z * sinY;
    const z1 = p.x * sinY + p.z * cosY;
    const y2 = p.y * cosX - z1 * sinX;
    const z2 = p.y * sinX + z1 * cosX;
    const depth = (z2 + 1.6) / 2.6; // 0.23 .. 1.0
    return {
      sx: c + x1 * r * wave * (0.72 + depth * 0.32),
      sy: c + y2 * r * wave * (0.72 + depth * 0.32),
      depth,
      hot: (idx + Math.floor(t * 6)) % 9 === 0,
    };
  });

  // Connect nearby nodes
  const maxDistSq = (r * 0.52) ** 2;
  g.lineWidth = 0.9;
  for (let i = 0; i < projected.length; i++) {
    const a = projected[i];
    for (let j = i + 1; j < projected.length; j++) {
      const b = projected[j];
      const dx = a.sx - b.sx;
      const dy = a.sy - b.sy;
      const d2 = dx * dx + dy * dy;
      if (d2 < maxDistSq) {
        const alpha = (1 - d2 / maxDistSq) * Math.min(a.depth, b.depth) * (0.34 + level * 0.35);
        g.strokeStyle = rgba(a.hot || b.hot ? warm : acc, alpha);
        g.beginPath();
        g.moveTo(a.sx, a.sy);
        g.lineTo(b.sx, b.sy);
        g.stroke();
      }
    }
  }

  // Draw glowing orbital nodes
  for (const pt of projected) {
    const dotR = Math.max(1.2, (1.4 + pt.depth * 2.4) * (pt.hot ? 1.35 : 1));
    g.fillStyle = pt.hot ? '#ffffff' : rgba(pt.depth > 0.72 ? warm : acc, 0.35 + pt.depth * 0.65);
    g.beginPath();
    g.arc(pt.sx, pt.sy, dotR, 0, Math.PI * 2);
    g.fill();
  }
}

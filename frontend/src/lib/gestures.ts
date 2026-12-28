export type SwipeDir = 'up' | 'down' | 'left' | 'right';

export type TouchPoint = { x: number; y: number; at: number };

/**
 * Detect a clean directional swipe from start to end point.
 * Returns null for taps, micro-drags, or ambiguous diagonals so taps on the orb stay crisp.
 */
export function detectSwipe(
  start: TouchPoint,
  end: TouchPoint,
  opts: { minDistance?: number; maxDurationMs?: number; axisRatio?: number } = {},
): SwipeDir | null {
  const minDist = opts.minDistance ?? 54;
  const maxMs = opts.maxDurationMs ?? 750;
  const axisRatio = opts.axisRatio ?? 1.35;

  const dt = end.at - start.at;
  if (dt < 0 || dt > maxMs) return null;

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (Math.max(absX, absY) < minDist) return null;

  if (absX > absY * axisRatio) {
    return dx > 0 ? 'right' : 'left';
  }
  if (absY > absX * axisRatio) {
    return dy > 0 ? 'down' : 'up';
  }
  return null;
}

export const SWIPE_LABELS: Record<SwipeDir, string> = {
  up: '↑ Chat & Memory',
  down: '↓ Morning Brief',
  left: '← Camera Vision',
  right: '→ Next Persona',
};

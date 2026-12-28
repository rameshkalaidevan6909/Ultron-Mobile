import { describe, expect, it } from 'vitest';
import { detectSwipe, SWIPE_LABELS } from './gestures';

describe('detectSwipe', () => {
  it('detects all four cardinal directions cleanly', () => {
    expect(detectSwipe({ x: 100, y: 200, at: 0 }, { x: 104, y: 120, at: 180 })).toBe('up');
    expect(detectSwipe({ x: 100, y: 120, at: 0 }, { x: 105, y: 210, at: 200 })).toBe('down');
    expect(detectSwipe({ x: 200, y: 100, at: 0 }, { x: 110, y: 108, at: 160 })).toBe('left');
    expect(detectSwipe({ x: 100, y: 100, at: 0 }, { x: 195, y: 104, at: 150 })).toBe('right');
  });

  it('ignores short taps, slow drags, and ambiguous diagonals', () => {
    expect(detectSwipe({ x: 100, y: 100, at: 0 }, { x: 112, y: 104, at: 80 })).toBeNull();
    expect(detectSwipe({ x: 100, y: 100, at: 0 }, { x: 200, y: 100, at: 900 })).toBeNull();
    expect(detectSwipe({ x: 100, y: 100, at: 0 }, { x: 170, y: 170, at: 200 })).toBeNull();
  });

  it('provides user-facing labels for every direction', () => {
    expect(Object.keys(SWIPE_LABELS)).toEqual(['up', 'down', 'left', 'right']);
  });
});

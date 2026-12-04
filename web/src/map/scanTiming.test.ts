import { describe, expect, it } from 'vitest';
import {
  cubicBezier,
  followProgress,
  lineOpacity,
  MIN_LEG_MS,
  oldPictureMask,
  PASS_MS,
  pendulumAt,
  progressX,
  QUICK_MS,
  REVEAL_MS,
  revealAt,
  revealLegs,
  scanNote,
  sineEase,
  trailLeft,
  TURN_MARGIN,
} from './scanTiming';

describe('cubicBezier', () => {
  it('matches the ends and a linear curve', () => {
    const linear = cubicBezier(0, 0, 1, 1);
    expect(linear(0)).toBe(0);
    expect(linear(1)).toBe(1);
    expect(linear(0.3)).toBeCloseTo(0.3, 4);
  });
  it('eases out: well past half way at half time', () => {
    expect(cubicBezier(0.2, 0.7, 0.2, 1)(0.5)).toBeGreaterThan(0.8);
  });
});

describe('sineEase', () => {
  it('runs from 0 to 1, slow at the edges', () => {
    expect(sineEase(0)).toBe(0);
    expect(sineEase(1)).toBe(1);
    expect(sineEase(0.5)).toBeCloseTo(0.5);
    expect(sineEase(0.05)).toBeLessThan(0.05);
  });
});

describe('pendulumAt', () => {
  it('swings right first, then back left, then right again', () => {
    expect(pendulumAt(0)).toEqual({ x: TURN_MARGIN, dir: 1 });
    expect(pendulumAt(PASS_MS / 2).x).toBeCloseTo(0.5);
    expect(pendulumAt(PASS_MS * 1.25).dir).toBe(-1);
    expect(pendulumAt(PASS_MS * 2.5).dir).toBe(1);
  });
  it('turns short of the edges, never jumping at a turn', () => {
    expect(pendulumAt(PASS_MS - 1).x).toBeCloseTo(1 - TURN_MARGIN, 3);
    expect(Math.abs(pendulumAt(PASS_MS - 1).x - pendulumAt(PASS_MS + 1).x)).toBeLessThan(0.001);
    for (let ms = 0; ms < PASS_MS * 3; ms += 37) {
      const { x } = pendulumAt(ms);
      expect(x).toBeGreaterThanOrEqual(TURN_MARGIN - 1e-9);
      expect(x).toBeLessThanOrEqual(1 - TURN_MARGIN + 1e-9);
    }
  });
});

describe('progress', () => {
  it('places the line as far as the work has got, between the margins', () => {
    expect(progressX(0)).toBe(TURN_MARGIN);
    expect(progressX(1)).toBeCloseTo(1 - TURN_MARGIN);
    expect(progressX(0.5)).toBeCloseTo(0.5);
  });
  it('catches up smoothly and never goes back', () => {
    const next = followProgress(0.1, 0.5, 16);
    expect(next).toBeGreaterThan(0.1);
    expect(next).toBeLessThan(0.5);
    expect(followProgress(0.6, 0.5, 16)).toBe(0.6);
    expect(followProgress(0.1, 0.5, 10_000)).toBe(0.5);
  });
});

describe('reveal', () => {
  it('runs on to the edge it was heading for, then back across the whole map', () => {
    const legs = revealLegs(0.4, 1, true);
    expect(legs.map(({ from, to, dir }) => [from, to, dir])).toEqual([
      [0.4, 1, 1],
      [1, 0, -1],
    ]);
    expect(legs[0]?.ms).toBeCloseTo(0.6 * REVEAL_MS);
    expect(legs[1]?.ms).toBe(REVEAL_MS);
  });

  it('makes one quick pass from the left for a change that was ready at once', () => {
    expect(revealLegs(0.7, -1, false)).toEqual([{ from: 0, to: 1, dir: 1, ms: QUICK_MS }]);
  });

  it('turns calmly even when the line stands right at the edge it was heading for', () => {
    expect(revealLegs(1, 1, true)[0]?.ms).toBe(MIN_LEG_MS);
  });

  it('shows the new layer only where the line has passed since the layer was ready', () => {
    const legs = revealLegs(0.4, 1, true);
    const start = revealAt(legs, 0);
    expect([start.lo, start.hi]).toEqual([0.4, 0.4]);
    const atEdge = revealAt(legs, (legs[0]?.ms ?? 0) - 1);
    expect(atEdge.lo).toBe(0.4);
    expect(atEdge.hi).toBeCloseTo(1, 3);
    expect(atEdge.dir).toBe(1);
    const back = revealAt(legs, (legs[0]?.ms ?? 0) + REVEAL_MS / 2);
    expect(back.dir).toBe(-1);
    expect(back.hi).toBe(1);
    expect(back.lo).toBeLessThanOrEqual(0.4);
    const end = revealAt(legs, 10_000);
    expect([end.lo, end.hi, end.done, end.opacity]).toEqual([0, 1, true, 0]);
  });

  it('fades the line over the last stretch of the last run only', () => {
    expect(lineOpacity(0.85)).toBe(1);
    expect(lineOpacity(0.925)).toBeCloseTo(0.5);
    expect(revealAt(revealLegs(0.4, 1, true), 100).opacity).toBe(1);
  });
});

describe('oldPictureMask', () => {
  it('keeps the old picture outside the passed stretch, with hard edges at it', () => {
    expect(oldPictureMask(0.25, 1)).toBe('linear-gradient(to right, #000 25%, transparent 25%, transparent 100%, #000 100%)');
    expect(oldPictureMask(0.6, 0.2)).toBe('linear-gradient(to right, #000 20%, transparent 20%, transparent 60%, #000 60%)');
  });
});

describe('trailLeft', () => {
  it('puts the line at the trail’s leading edge, the trail behind it', () => {
    expect(trailLeft(0.5, 1, 100, 1000)).toBe(400);
    expect(trailLeft(0.5, -1, 100, 1000)).toBe(500);
  });
});

describe('scanNote', () => {
  it('says how far the work has got when that is known', () => {
    expect(scanNote('computing', null)).toBe('· computing…');
    expect(scanNote('computing', 0.604)).toBe('· computing 60 %');
  });
});

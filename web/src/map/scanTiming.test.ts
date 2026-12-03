import { describe, expect, it } from 'vitest';
import {
  aheadClip,
  behindClip,
  cubicBezier,
  followProgress,
  lineOpacity,
  PASS_MS,
  pendulumAt,
  progressX,
  QUICK_MS,
  REVEAL_MS,
  revealMs,
  revealX,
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
  it('takes a full reveal after a scan, a quick one for a ready change', () => {
    expect(revealMs(true)).toBe(REVEAL_MS);
    expect(revealMs(false)).toBe(QUICK_MS);
  });
  it('sets off from where the line stands, towards the edge it was heading for', () => {
    expect(revealX(0.4, 1, 0)).toBe(0.4);
    expect(revealX(0.4, 1, 1)).toBe(1);
    expect(revealX(0.4, -1, 1)).toBe(0);
    expect(revealX(0.4, -1, 0.5)).toBeLessThan(0.4);
  });
  it('fades the line over the last stretch only', () => {
    expect(lineOpacity(0.5)).toBe(1);
    expect(lineOpacity(0.85)).toBe(1);
    expect(lineOpacity(0.925)).toBeCloseTo(0.5);
    expect(lineOpacity(1)).toBe(0);
  });
});

describe('clips', () => {
  it('keeps the old picture ahead of the line, and splits the map exactly at it', () => {
    expect(aheadClip(0.25, 1)).toBe('inset(0 0 0 25%)');
    expect(behindClip(0.25, 1)).toBe('inset(0 75% 0 0)');
    expect(aheadClip(0.25, -1)).toBe('inset(0 75% 0 0)');
    expect(behindClip(0.25, -1)).toBe('inset(0 0 0 25%)');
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

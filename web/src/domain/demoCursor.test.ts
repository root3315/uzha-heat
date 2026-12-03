import { describe, expect, it } from 'vitest';
import { CLICK_MAX_MS, FOLLOW_LAG_MS, GLIDE_MAX_MS, GLIDE_MIN_MS, SCROLL_MS, curvePoint, easeInOut, glideEase, glideMs, leadMs, parkPoint, trailShare } from './demoCursor';

describe('demo cursor', () => {
  it('glides calmly, longer the farther it goes, between 0.85 and 1.5 s', () => {
    expect(GLIDE_MIN_MS).toBeGreaterThanOrEqual(850);
    expect(GLIDE_MAX_MS).toBeLessThanOrEqual(1500);
    expect(glideMs(0)).toBe(GLIDE_MIN_MS);
    expect(glideMs(-50)).toBe(GLIDE_MIN_MS);
    expect(glideMs(5000)).toBe(GLIDE_MAX_MS);
    expect(glideMs(100)).toBeLessThan(glideMs(400));
    expect(glideMs(400)).toBeLessThan(glideMs(1000));
  });

  it('eases in and out: still at both ends, symmetric, never going back', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(-1)).toBe(0);
    expect(easeInOut(2)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(0.2) + easeInOut(0.8)).toBeCloseTo(1);
    // Slow at the start: the first tenth of the time covers far less than a tenth of the way.
    expect(easeInOut(0.1)).toBeLessThan(0.01);
    let last = 0;
    for (let t = 0; t <= 1; t += 0.05) {
      expect(easeInOut(t)).toBeGreaterThanOrEqual(last);
      last = easeInOut(t);
    }
  });

  it('leaves and arrives at rest, as a reaching hand: no jump anywhere along the way', () => {
    expect(glideEase(0)).toBe(0);
    expect(glideEase(1)).toBe(1);
    expect(glideEase(-1)).toBe(0);
    expect(glideEase(2)).toBe(1);
    expect(glideEase(0.5)).toBeCloseTo(0.5);
    expect(glideEase(0.3) + glideEase(0.7)).toBeCloseTo(1);
    // A soft start and a soft stop: the first and last twentieth of the time cover a hair of the way.
    expect(glideEase(0.05)).toBeLessThan(0.002);
    expect(1 - glideEase(0.95)).toBeLessThan(0.002);
    // At 30 frames a second over the shortest glide, no frame takes more than a tenth of the way.
    const frames = Math.floor(GLIDE_MIN_MS / (1000 / 30));
    for (let i = 1; i <= frames; i += 1) {
      const step = glideEase(i / frames) - glideEase((i - 1) / frames);
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThan(0.1);
    }
  });

  it('trails a dragged handle by time, not by frame, and never past it', () => {
    expect(trailShare(0)).toBe(0);
    expect(trailShare(-5)).toBe(0);
    expect(trailShare(FOLLOW_LAG_MS)).toBeCloseTo(1 - Math.exp(-1));
    // Two frames of 16 ms close the same gap as one of 32 ms.
    const twice = 1 - (1 - trailShare(16)) ** 2;
    expect(twice).toBeCloseTo(trailShare(32));
    expect(trailShare(10_000)).toBeLessThanOrEqual(1);
  });

  it('moves along a gentle arc that starts and ends exactly on its points', () => {
    const from = { x: 100, y: 500 };
    const to = { x: 900, y: 500 };
    expect(curvePoint(from, to, 0)).toEqual(from);
    expect(curvePoint(from, to, 1)).toEqual(to);
    const mid = curvePoint(from, to, 0.5);
    expect(mid.x).toBeCloseTo(500);
    // It bows off the straight line, but only a little, and to one side.
    expect(Math.abs(mid.y - 500)).toBeGreaterThan(5);
    expect(Math.abs(mid.y - 500)).toBeLessThanOrEqual(48);
    // A zero-length move stays put.
    expect(curvePoint(from, from, 0.5)).toEqual(from);
  });

  it('times a lead by its clicks and a scroll', () => {
    expect(leadMs(undefined)).toBe(0);
    expect(leadMs({ clicks: 0 })).toBe(0);
    expect(leadMs({ clicks: 1 })).toBeGreaterThanOrEqual(CLICK_MAX_MS);
    expect(leadMs({ clicks: 2 })).toBeGreaterThanOrEqual(2 * CLICK_MAX_MS);
    expect(leadMs({ clicks: 1, scroll: true })).toBe(leadMs({ clicks: 1 }) + SCROLL_MS);
  });

  it('parks near the right edge, inside the window', () => {
    const at = parkPoint(1920, 1080);
    expect(at.x).toBeGreaterThan(1800);
    expect(at.x).toBeLessThan(1920);
    expect(at.y).toBeGreaterThan(0);
    expect(at.y).toBeLessThan(1080);
  });
});

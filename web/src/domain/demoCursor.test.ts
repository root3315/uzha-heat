import { describe, expect, it } from 'vitest';
import { CLICK_MAX_MS, GLIDE_MAX_MS, GLIDE_MIN_MS, SCROLL_MS, curvePoint, easeInOut, glideMs, leadMs, parkPoint } from './demoCursor';

describe('demo cursor', () => {
  it('glides longer the farther it goes, between half a second and 0.9 s', () => {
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

  it('moves along a gentle arc that starts and ends exactly on its points', () => {
    const from = { x: 100, y: 500 };
    const to = { x: 900, y: 500 };
    expect(curvePoint(from, to, 0)).toEqual(from);
    expect(curvePoint(from, to, 1)).toEqual(to);
    const mid = curvePoint(from, to, 0.5);
    expect(mid.x).toBeCloseTo(500);
    // It bows off the straight line, but only a little, and to one side.
    expect(Math.abs(mid.y - 500)).toBeGreaterThan(5);
    expect(Math.abs(mid.y - 500)).toBeLessThanOrEqual(70);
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

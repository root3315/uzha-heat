import { describe, expect, it } from 'vitest';
import { clampSwipe, onNightSide, swipeAfterKey, swipeAtPointer, SWIPE_MAX, SWIPE_MIN, SWIPE_START } from './swipe';

describe('the day and night bar', () => {
  it('stays on the map, off both edges', () => {
    expect(clampSwipe(-20)).toBe(SWIPE_MIN);
    expect(clampSwipe(140)).toBe(SWIPE_MAX);
    expect(clampSwipe(37)).toBe(37);
    expect(clampSwipe(Number.NaN)).toBe(SWIPE_START);
  });

  it('follows the pointer as a share of the map width', () => {
    expect(swipeAtPointer(300, 100, 800)).toBe(25);
    expect(swipeAtPointer(0, 100, 800)).toBe(SWIPE_MIN);
    expect(swipeAtPointer(300, 100, 0)).toBe(SWIPE_START);
  });

  it('moves with the keys a slider takes', () => {
    expect(swipeAfterKey(50, 'ArrowLeft')).toBe(48);
    expect(swipeAfterKey(50, 'ArrowRight')).toBe(52);
    expect(swipeAfterKey(50, 'ArrowRight', true)).toBe(60);
    expect(swipeAfterKey(50, 'PageDown')).toBe(40);
    expect(swipeAfterKey(50, 'Home')).toBe(SWIPE_MIN);
    expect(swipeAfterKey(50, 'End')).toBe(SWIPE_MAX);
    expect(swipeAfterKey(97, 'ArrowRight')).toBe(SWIPE_MAX);
    expect(swipeAfterKey(50, 'Enter')).toBeNull();
  });

  it('puts the night to the right of the bar', () => {
    expect(onNightSide(500, 800, 50)).toBe(true);
    expect(onNightSide(300, 800, 50)).toBe(false);
    expect(onNightSide(300, 0, 50)).toBe(false);
  });
});

/**
 * The bar that splits the map into the day surface on the left and the night surface on the right (app-spec 10.1).
 * Its place is a share of the map's width, in per cent.
 */

/** Where the bar starts: the middle. */
export const SWIPE_START = 50;
/** Never all the way to an edge, so the bar's grip stays on the map and both sides stay findable. */
export const SWIPE_MIN = 2;
export const SWIPE_MAX = 98;
/** One arrow key press, and one with Shift or Page Up/Down, in per cent. */
export const SWIPE_STEP = 2;
export const SWIPE_BIG_STEP = 10;

export const clampSwipe = (at: number): number => (Number.isFinite(at) ? Math.min(SWIPE_MAX, Math.max(SWIPE_MIN, at)) : SWIPE_START);

/** The bar under a pointer at `clientX`, over a map spanning `left` … `left + width` on screen. */
export function swipeAtPointer(clientX: number, left: number, width: number): number {
  return width > 0 ? clampSwipe(((clientX - left) / width) * 100) : SWIPE_START;
}

/** Where a key moves the bar as a slider does (WAI-ARIA); null for a key the bar does not take. */
export function swipeAfterKey(at: number, key: string, shift = false): number | null {
  const step = shift ? SWIPE_BIG_STEP : SWIPE_STEP;
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return clampSwipe(at - step);
    case 'ArrowRight':
    case 'ArrowUp':
      return clampSwipe(at + step);
    case 'PageDown':
      return clampSwipe(at - SWIPE_BIG_STEP);
    case 'PageUp':
      return clampSwipe(at + SWIPE_BIG_STEP);
    case 'Home':
      return SWIPE_MIN;
    case 'End':
      return SWIPE_MAX;
    default:
      return null;
  }
}

/** Whether a point `x` px from the map's left edge lies on the night side of the bar. */
export const onNightSide = (x: number, width: number, at: number): boolean => width > 0 && (x / width) * 100 >= at;

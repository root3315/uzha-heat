/**
 * How the demo tour's pointer moves: a calm glide along a gentle arc, starting and stopping softly, longer for a
 * longer way; a beat of rest, then a short press. Pure numbers, so the timing of every stop can be checked against
 * its duration.
 */

export interface Point {
  x: number;
  y: number;
}

/** The shortest and the longest glide, ms: a short hop still reads as a calm move, a long one never drags. */
export const GLIDE_MIN_MS = 850;
export const GLIDE_MAX_MS = 1500;
/** The distance at which a glide takes its longest, px. */
const GLIDE_FAR_PX = 1200;
/** The rest on a control before it is pressed, ms. */
export const BEAT_MS = 280;
/** The press itself, down and up, ms. */
export const PRESS_MS = 160;
/** A smooth scroll bringing a control into view before the pointer goes to it, ms. */
export const SCROLL_MS = 800;
/** A little air after the last click of a lead, before the next stop's page comes, ms. */
const LEAD_AIR_MS = 150;
/** How far an arc bows from the straight line, as a share of the way and at most, px. */
const BOW_SHARE = 0.08;
const BOW_MAX_PX = 48;

/** A glide's time for a distance: the square root, so short ways are not rushed and long ones not slow. */
export function glideMs(distancePx: number): number {
  const share = Math.min(1, Math.sqrt(Math.max(0, distancePx) / GLIDE_FAR_PX));
  return Math.round(GLIDE_MIN_MS + (GLIDE_MAX_MS - GLIDE_MIN_MS) * share);
}

/** Cubic ease-in-out: still at both ends, fastest half-way. */
export function easeInOut(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
}

/**
 * The minimum-jerk profile of a reaching hand, 10t³ − 15t⁴ + 6t⁵: it leaves and arrives at rest with no jolt, its
 * speed rising and falling smoothly, as a person moves a mouse to a target.
 */
export function glideEase(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k * k * k * (10 + k * (6 * k - 15));
}

/** The time a trailing hand takes to close most (63 %) of its gap to what it holds, ms. */
export const FOLLOW_LAG_MS = 70;

/**
 * How far a hand that trails something moving catches up in `dtMs`: a share of the gap that grows with time, the
 * same whatever the frame rate, so the hand eases onto a dragged handle rather than jumping on it.
 */
export const trailShare = (dtMs: number, lagMs = FOLLOW_LAG_MS): number => (dtMs <= 0 ? 0 : 1 - Math.exp(-dtMs / lagMs));

/**
 * A point on the arc from `from` to `to` at `t` (0–1): a quadratic curve whose middle bows to the left of the way,
 * as a wrist turns, by a share of the distance.
 */
export function curvePoint(from: Point, to: Point, t: number): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const bow = Math.min(BOW_MAX_PX, length * BOW_SHARE);
  const control = length > 0 ? { x: (from.x + to.x) / 2 + (dy / length) * bow, y: (from.y + to.y) / 2 - (dx / length) * bow } : from;
  const u = 1 - t;
  return {
    x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
  };
}

/** The longest a click takes: the longest glide, the beat, the press. */
export const CLICK_MAX_MS = GLIDE_MAX_MS + BEAT_MS + PRESS_MS;

/** A quick series of clicks on the map (the corners of a shape): a shorter hop and rest, as a hand that is drawing. */
export const CORNER_GLIDE_MS = 520;
export const CORNER_BEAT_MS = 140;

/** How the pointer brings the tour to a stop: the controls it clicks on the page before, and whether it scrolls to them. */
export interface CursorLead {
  clicks: number;
  scroll?: boolean;
}

/** The time a lead takes at most, ms: it runs at the end of the stop before, inside that stop's duration. */
export const leadMs = (lead: CursorLead | undefined): number =>
  lead && lead.clicks > 0 ? lead.clicks * CLICK_MAX_MS + (lead.scroll ? SCROLL_MS : 0) + LEAD_AIR_MS : 0;

/** Where the pointer rests between moves: near the right edge, a little below the middle, off what a stop shows. */
export const parkPoint = (width: number, height: number): Point => ({ x: Math.max(0, width - 56), y: Math.round(height * 0.58) });

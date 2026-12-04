/**
 * The motion of the scan over the map while a layer is worked out, and of the reveal that follows. Pure, so it can be
 * tested; map/layerScan.ts plays it. With a real progress signal the line makes one pass, left to right, as far as the
 * work has got; without one it swings like a calm pendulum. The reveal starts the moment the layer is ready, from where
 * the line stands, never waiting for a swing to end: the line runs on to the edge it was heading for, turns and crosses
 * back, and the new layer shows only where it has passed since the layer was ready.
 */

export type Direction = 1 | -1;

const NARROW_NBSP = ' ';

/** One swing of the pendulum while a layer is computed, ms. */
export const PASS_MS = 1600;
/** A reveal pass across the whole map's width, ms; a part of the width takes its part of this. */
export const REVEAL_MS = 700;
/** The shortest leg of a reveal, so a line that stands near an edge still turns there calmly, ms. */
export const MIN_LEG_MS = 160;
/** The single pass for a change that was ready at once (a cached layer, the ground, pixels or isotherms), ms. */
export const QUICK_MS = 450;
/** The scan and its note show only for work that takes longer than this; quicker work gets the quick pass, ms. */
export const SCAN_AFTER_MS = 300;
/** How long the line fades away when the scan is called off, ms. */
export const LINE_FADE_MS = 200;
/** With reduced motion there is no line: the old picture fades into the new one this fast, ms. */
export const REDUCED_FADE_MS = 200;
/** The longest the old picture waits for the map to draw the new one before revealing anyway, ms. */
export const HOLD_MAX_MS = 6000;
/** The pendulum turns this far in from either edge, share of the map's width. */
export const TURN_MARGIN = 0.05;
/** The line fades out over this last share of its reveal. */
export const FADE_TAIL = 0.15;
/** How fast the line catches up with reported progress, share of the gap closed per ms. */
export const PROGRESS_CATCH_UP = 0.006;

/** A CSS cubic-bezier timing function, for the line and the clip to share one ease outside the browser's animations. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    // Bisection on x: monotone for x1, x2 in [0, 1], and exact enough in 30 steps.
    let low = 0;
    let high = 1;
    for (let k = 0; k < 30; k++) {
      const mid = (low + high) / 2;
      if (at(x1, x2, mid) < t) low = mid;
      else high = mid;
    }
    return at(y1, y2, (low + high) / 2);
  };
}

/** The reveal's ease: off quickly, settling softly at the edge. */
export const revealEase = cubicBezier(0.2, 0.7, 0.2, 1);

/** A sine ease: slow at both edges, so the turn feels like a pendulum, not a bounce. */
export function sineEase(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 0.5 - Math.cos(Math.PI * clamped) / 2;
}

/** Where the line stands and which way it goes, this far into the swinging scan; the first swing goes right. */
export function pendulumAt(elapsedMs: number, passMs = PASS_MS): { x: number; dir: Direction } {
  const elapsed = elapsedMs > 0 ? elapsedMs : 0;
  const swing = Math.floor(elapsed / passMs);
  const dir: Direction = swing % 2 === 0 ? 1 : -1;
  const eased = sineEase((elapsed - swing * passMs) / passMs);
  const travel = dir > 0 ? eased : 1 - eased;
  return { x: TURN_MARGIN + travel * (1 - 2 * TURN_MARGIN), dir };
}

/** Where the line stands for work this far done (0–1): one pass, left to right, between the turning margins. */
export function progressX(progress: number): number {
  const done = Math.min(1, Math.max(0, progress));
  return TURN_MARGIN + done * (1 - 2 * TURN_MARGIN);
}

/** The line moved a frame closer to where progress says it should be, never back. */
export function followProgress(x: number, target: number, frameMs: number): number {
  if (target <= x) return x;
  const share = Math.min(1, frameMs * PROGRESS_CATCH_UP);
  return x + (target - x) * share;
}

/** One straight run of the line during a reveal. */
export interface RevealLeg {
  from: number;
  to: number;
  dir: Direction;
  ms: number;
}

/**
 * The reveal's runs, from where the line stands: on to the edge it was heading for, then, unless it set off from the
 * edge behind it, back across the whole map, so every part of the map is passed after the layer is ready. A change that
 * was ready at once gets one quick pass from the left edge.
 */
export function revealLegs(from: number, dir: Direction, scanned: boolean): RevealLeg[] {
  if (!scanned) return [{ from: 0, to: 1, dir: 1, ms: QUICK_MS }];
  const edge = dir > 0 ? 1 : 0;
  const back = 1 - edge;
  const legMs = (distance: number) => Math.max(MIN_LEG_MS, distance * REVEAL_MS);
  const legs: RevealLeg[] = [{ from, to: edge, dir, ms: legMs(Math.abs(edge - from)) }];
  if (from !== back) legs.push({ from: edge, to: back, dir: dir > 0 ? -1 : 1, ms: legMs(1) });
  return legs;
}

/** The reveal at a moment: where the line stands and goes, its opacity, and the stretch of the map it has passed. */
export interface RevealMoment {
  x: number;
  dir: Direction;
  opacity: number;
  /** The new layer shows between these, share of the width; the old picture stays outside. */
  lo: number;
  hi: number;
  done: boolean;
}

export function revealAt(legs: readonly RevealLeg[], elapsedMs: number): RevealMoment {
  const first = legs[0];
  if (!first) return { x: 0, dir: 1, opacity: 0, lo: 0, hi: 1, done: true };
  let lo = first.from;
  let hi = first.from;
  let left = Math.max(0, elapsedMs);
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i] as RevealLeg;
    const last = i === legs.length - 1;
    const t = Math.min(1, left / leg.ms);
    const x = leg.from + (leg.to - leg.from) * revealEase(t);
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
    if (t < 1 || last) return { x, dir: leg.dir, opacity: last ? lineOpacity(t) : 1, lo, hi, done: last && t >= 1 };
    left -= leg.ms;
  }
  return { x: first.from, dir: first.dir, opacity: 0, lo, hi, done: true };
}

/** The line's opacity at a point of the last run: whole, then fading over the last stretch. */
export function lineOpacity(t: number): number {
  if (t <= 1 - FADE_TAIL) return 1;
  return Math.max(0, (1 - t) / FADE_TAIL);
}

const percent = (share: number) => Math.round(Math.min(1, Math.max(0, share)) * 10000) / 100;

/** A mask that keeps the old picture outside the passed stretch `lo`–`hi` and lets the new layer show inside it. */
export function oldPictureMask(lo: number, hi: number): string {
  const a = percent(Math.min(lo, hi));
  const b = percent(Math.max(lo, hi));
  return `linear-gradient(to right, #000 ${a}%, transparent ${a}%, transparent ${b}%, #000 ${b}%)`;
}

/** Where the trail starts, px, for the line to stand at `x` with the trail behind it in the direction of travel. */
export function trailLeft(x: number, dir: Direction, trailWidth: number, mapWidth: number): number {
  return dir > 0 ? x * mapWidth - trailWidth : x * mapWidth;
}

/** What the layer chip adds while its layer is worked out: the word and, when known, how far it has got. */
export function scanNote(word: string, progress: number | null): string {
  return progress === null ? `· ${word}…` : `· ${word} ${Math.floor(Math.min(1, Math.max(0, progress)) * 100)}${NARROW_NBSP}%`;
}

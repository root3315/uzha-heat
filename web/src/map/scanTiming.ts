/**
 * The motion of the scan over the map while a layer is worked out, and of the reveal that follows. Pure, so it can be
 * tested; map/layerScan.ts plays it. With a real progress signal the line makes one pass, left to right, as far as the
 * work has got; without one it swings like a calm pendulum. The reveal starts the moment the layer is ready, from where
 * the line stands, never waiting for a swing to end.
 */

export type Direction = 1 | -1;

const NARROW_NBSP = ' ';

/** One swing of the pendulum while a layer is computed, ms. */
export const PASS_MS = 1600;
/** The reveal of a layer the reader waited for, from wherever the line stands to the far edge, ms. */
export const REVEAL_MS = 700;
/** The single pass for a change that was ready at once (a cached layer, the ground, pixels or isotherms), ms. */
export const QUICK_MS = 450;
/** What the line has already passed fades to the new layer this fast when the reveal starts, ms. */
export const BEHIND_FADE_MS = 250;
/** The scan and its note show only for work that takes longer than this; quicker work gets the quick pass, ms. */
export const SCAN_AFTER_MS = 300;
/** How long the line fades away when the scan is called off, ms. */
export const LINE_FADE_MS = 200;
/** With reduced motion there is no line: the old picture fades into the new one this fast, ms. */
export const REDUCED_FADE_MS = 200;
/** A move of the map during the scan calls the line off: the change then comes as a plain fade this long, ms. */
export const PLAIN_FADE_MS = 200;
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

/** How long the reveal takes: a full one after a scan the reader watched, a quick one for a change ready at once. */
export function revealMs(scanned: boolean): number {
  return scanned ? REVEAL_MS : QUICK_MS;
}

/** Where the line stands at a point of the reveal (0–1) that set off from `from` towards the edge it was heading for. */
export function revealX(from: number, dir: Direction, t: number): number {
  const edge = dir > 0 ? 1 : 0;
  return from + (edge - from) * revealEase(t);
}

/** The line's opacity at a point of the reveal: whole, then fading over the last stretch. */
export function lineOpacity(t: number): number {
  if (t <= 1 - FADE_TAIL) return 1;
  return Math.max(0, (1 - t) / FADE_TAIL);
}

const percent = (share: number) => Math.round(Math.min(1, Math.max(0, share)) * 10000) / 100;

/** The old picture is kept only ahead of the line: behind it, the new layer shows. */
export function aheadClip(x: number, dir: Direction): string {
  return dir > 0 ? `inset(0 0 0 ${percent(x)}%)` : `inset(0 ${percent(1 - x)}% 0 0)`;
}

/** What the line has already passed, where the old picture fades out when the reveal starts. */
export function behindClip(x: number, dir: Direction): string {
  return dir > 0 ? `inset(0 ${percent(1 - x)}% 0 0)` : `inset(0 0 0 ${percent(x)}%)`;
}

/** Where the trail starts, px, for the line to stand at `x` with the trail behind it in the direction of travel. */
export function trailLeft(x: number, dir: Direction, trailWidth: number, mapWidth: number): number {
  return dir > 0 ? x * mapWidth - trailWidth : x * mapWidth;
}

/** What the layer chip adds while its layer is worked out: the word and, when known, how far it has got. */
export function scanNote(word: string, progress: number | null): string {
  return progress === null ? `· ${word}…` : `· ${word} ${Math.floor(Math.min(1, Math.max(0, progress)) * 100)}${NARROW_NBSP}%`;
}

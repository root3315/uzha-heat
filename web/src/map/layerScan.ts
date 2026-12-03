import type { Map as MapLibreMap } from 'maplibre-gl';
import { freezeMap, reducedMotion } from './crossFade';
import {
  aheadClip,
  BEHIND_FADE_MS,
  behindClip,
  followProgress,
  HOLD_MAX_MS,
  LINE_FADE_MS,
  lineOpacity,
  pendulumAt,
  PLAIN_FADE_MS,
  progressX,
  REDUCED_FADE_MS,
  revealMs,
  revealX,
  SCAN_AFTER_MS,
  trailLeft,
  TURN_MARGIN,
  type Direction,
} from './scanTiming';
import { holdSettle } from './settle';

/**
 * A map's picture never goes blank between two layers. While a layer is worked out the old one stays and a thin line
 * scans the map: as far as the work has got where that is known, swinging calmly where it is not. The moment the new
 * layer is drawn it is revealed behind the line, from where the line stands; what the line had passed fades over.
 * Only the map's own picture is cut, never the buttons and keys over it. The map counts as unsettled for the whole
 * change, so the demo tour waits for the reveal to finish.
 */
interface Reveal {
  from: number;
  dir: Direction;
  start: number;
  ms: number;
}

type Motion = 'none' | 'swing' | 'progress' | 'reveal';

interface Scan {
  map: MapLibreMap;
  /** Whether a layer is being worked out, and how far it has got when that is known. */
  active: boolean;
  /** The work has taken long enough for the scan to show. */
  shown: boolean;
  progress: number | null;
  /** Shows the scan once the work has taken long enough to be worth showing. */
  showTimer: number;
  line: HTMLElement | null;
  /** The trail's and the map's widths, px, read once per line: reading them every frame would force a layout per frame. */
  trailWidth: number;
  mapWidth: number;
  motion: Motion;
  /** Where the line stands and which way it goes. */
  x: number;
  dir: Direction;
  swingStart: number;
  lastFrame: number;
  frame: number;
  reveal: Reveal | null;
  /** The old picture while the new one is drawn and revealed, and its part the line has passed. */
  still: HTMLCanvasElement | null;
  /** When the still picture was taken: changes asked for in the same moment share it. */
  stillAt: number;
  behind: HTMLCanvasElement | null;
  /** The reader moved the map during the scan: the line is off, and the change comes as a plain fade. */
  moved: boolean;
  /** Stops the waits and the camera watch of the change in progress. */
  cancel: (() => void) | null;
  release: (() => void) | null;
}

const scans = new WeakMap<MapLibreMap, Scan>();

/** Changes asked for within this long of each other are one change of the picture, ms. */
const SAME_CHANGE_MS = 50;

function scanOf(map: MapLibreMap): Scan {
  let scan = scans.get(map);
  if (!scan) {
    const made: Scan = {
      map,
      active: false,
      shown: false,
      progress: null,
      showTimer: 0,
      line: null,
      trailWidth: 0,
      mapWidth: 0,
      motion: 'none',
      x: TURN_MARGIN,
      dir: 1,
      swingStart: 0,
      lastFrame: 0,
      frame: 0,
      reveal: null,
      still: null,
      stillAt: 0,
      behind: null,
      moved: false,
      cancel: null,
      release: null,
    };
    scans.set(map, made);
    map.on('movestart', () => onMove(made));
    map.on('resize', () => measureLine(made));
    map.once('remove', () => {
      finishChange(made);
      window.clearTimeout(made.showTimer);
      window.cancelAnimationFrame(made.frame);
      made.line?.remove();
      made.release?.();
    });
    scan = made;
  }
  return scan;
}

function hold(scan: Scan): void {
  scan.release ??= holdSettle(scan.map);
}

/** Lets the map settle again once nothing is being worked out, drawn or revealed. */
function releaseIfIdle(scan: Scan): void {
  if (scan.active || scan.still || scan.motion !== 'none') return;
  scan.release?.();
  scan.release = null;
}

function ensureLine(scan: Scan): HTMLElement {
  if (scan.line) return scan.line;
  const line = document.createElement('div');
  line.className = 'map-scan';
  line.setAttribute('aria-hidden', 'true');
  line.innerHTML = '<div class="map-scan__trail"></div>';
  // Over the old picture, under the markers and everything else drawn on the map.
  (scan.behind ?? scan.still ?? scan.map.getCanvas()).after(line);
  line.animate([{ opacity: 0 }, { opacity: 1 }], { duration: LINE_FADE_MS, easing: 'ease-out' });
  scan.line = line;
  measureLine(scan);
  return line;
}

function measureLine(scan: Scan): void {
  const { line } = scan;
  if (!line) return;
  scan.trailWidth = (line.firstElementChild as HTMLElement).offsetWidth;
  scan.mapWidth = line.offsetWidth;
}

/** Moves the trail by its transform alone: no layout is read or changed while the page may be busy laying out the rest. */
function place(scan: Scan, opacity = 1): void {
  const { line } = scan;
  if (!line) return;
  const trail = line.firstElementChild as HTMLElement;
  const back = scan.dir < 0;
  if (trail.classList.contains('is-back') !== back) trail.classList.toggle('is-back', back);
  trail.style.transform = `translate3d(${trailLeft(scan.x, scan.dir, scan.trailWidth, scan.mapWidth).toFixed(1)}px, 0, 0)`;
  const shown = String(opacity);
  if (trail.style.opacity !== shown) trail.style.opacity = shown;
}

/** One frame of the scan: the line where the work, the pendulum or the reveal puts it. */
function tick(scan: Scan, now: number): void {
  scan.frame = 0;
  const frameMs = scan.lastFrame ? now - scan.lastFrame : 0;
  scan.lastFrame = now;
  const { reveal } = scan;
  if (scan.motion === 'reveal' && reveal) {
    const t = Math.min(1, Math.max(0, (now - reveal.start) / reveal.ms));
    scan.x = revealX(reveal.from, reveal.dir, t);
    place(scan, lineOpacity(t));
    if (scan.still) scan.still.style.clipPath = aheadClip(scan.x, reveal.dir);
    if (t >= 1) {
      afterReveal(scan);
      return;
    }
  } else if (scan.motion === 'swing') {
    Object.assign(scan, pendulumAt(now - scan.swingStart));
    place(scan);
  } else if (scan.motion === 'progress') {
    scan.dir = 1;
    scan.x = followProgress(scan.x, progressX(scan.progress ?? 0), frameMs);
    place(scan);
  } else return;
  scan.frame = window.requestAnimationFrame((next) => tick(scan, next));
}

function run(scan: Scan): void {
  if (!scan.frame) {
    scan.lastFrame = 0;
    scan.frame = window.requestAnimationFrame((now) => tick(scan, now));
  }
}

/** The line starts scanning: one pass by progress when there is progress, the pendulum otherwise. */
function startLine(scan: Scan): void {
  if (scan.motion !== 'none' || scan.moved || reducedMotion()) return;
  hold(scan);
  scan.motion = scan.progress === null ? 'swing' : 'progress';
  scan.x = TURN_MARGIN;
  scan.dir = 1;
  scan.swingStart = performance.now();
  ensureLine(scan);
  place(scan);
  run(scan);
}

/** The line fades where it stands and goes. */
function stopLine(scan: Scan): void {
  scan.motion = 'none';
  window.cancelAnimationFrame(scan.frame);
  scan.frame = 0;
  const { line } = scan;
  if (!line) return;
  scan.line = null;
  line.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LINE_FADE_MS, easing: 'ease-out', fill: 'forwards' }).onfinish = () => line.remove();
}

/** Ends the change in progress at once: the new picture shows as it is. */
function finishChange(scan: Scan): void {
  scan.cancel?.();
  scan.cancel = null;
  scan.reveal = null;
  scan.still?.remove();
  scan.still = null;
  scan.behind?.remove();
  scan.behind = null;
}

/** After the reveal: the line scans on if something else is still being worked out, or leaves. */
function afterReveal(scan: Scan): void {
  finishChange(scan);
  stopLine(scan);
  if (scan.active && scan.shown) startLine(scan);
  releaseIfIdle(scan);
}

/** A moved camera would leave a still picture behind and makes the line meaningless: both go. */
function onMove(scan: Scan): void {
  if (scan.still) {
    afterReveal(scan);
    return;
  }
  if (scan.active && scan.motion !== 'none') {
    scan.moved = true;
    stopLine(scan);
    releaseIfIdle(scan);
  }
}

function fadeStill(scan: Scan, still: HTMLCanvasElement, ms: number): void {
  scan.motion = 'none';
  const fade = still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
  fade.onfinish = () => scan.still === still && afterReveal(scan);
}

/** The new picture is drawn: reveal it now, from where the line stands, in the direction it was going. */
function reveal(scan: Scan, still: HTMLCanvasElement): void {
  if (reducedMotion() || scan.moved) {
    stopLine(scan);
    fadeStill(scan, still, scan.moved ? PLAIN_FADE_MS : REDUCED_FADE_MS);
    return;
  }
  const scanned = scan.motion === 'swing' || scan.motion === 'progress';
  if (!scanned) {
    scan.x = 0;
    scan.dir = 1;
  }
  const from = scan.x;
  const { dir } = scan;
  if (scanned) {
    // What the line has already passed fades over to the new layer, so nothing waits for the line to come back.
    const behind = document.createElement('canvas');
    behind.width = still.width;
    behind.height = still.height;
    behind.className = still.className;
    behind.style.cssText = still.style.cssText;
    behind.getContext('2d')?.drawImage(still, 0, 0);
    behind.style.clipPath = behindClip(from, dir);
    still.after(behind);
    behind.animate([{ opacity: 1 }, { opacity: 0 }], { duration: BEHIND_FADE_MS, easing: 'ease-out', fill: 'forwards' });
    scan.behind = behind;
  }
  still.style.clipPath = aheadClip(from, dir);
  ensureLine(scan);
  scan.reveal = { from, dir, start: performance.now(), ms: revealMs(scanned) };
  scan.motion = 'reveal';
  place(scan);
  run(scan);
}

/**
 * Says whether the map is working out a layer and how far it has got (0–1, or null when unknown). The map meanwhile
 * shows what it showed before; the change comes through `revealChange`. Work done within a moment shows no scan.
 */
export function scanLayer(map: MapLibreMap, active: boolean, progress: number | null = null): void {
  const scan = scanOf(map);
  const container = map.getContainer();
  scan.progress = progress;
  if (active) {
    scan.active = true;
    hold(scan);
    container.setAttribute('aria-busy', 'true');
    if (scan.shown) {
      if (scan.motion === 'swing' && progress !== null) scan.motion = 'progress';
    } else if (!scan.showTimer) {
      scan.showTimer = window.setTimeout(() => {
        scan.showTimer = 0;
        scan.shown = true;
        startLine(scan);
      }, SCAN_AFTER_MS);
    }
    return;
  }
  scan.active = false;
  scan.shown = false;
  scan.moved = false;
  container.removeAttribute('aria-busy');
  window.clearTimeout(scan.showTimer);
  scan.showTimer = 0;
  // A change on its way keeps the line for its reveal.
  if (!scan.still) stopLine(scan);
  releaseIfIdle(scan);
}

/**
 * Call right before the map's picture changes (a layer, the ground, pixels or isotherms, the day or night): the old
 * picture stays until the new one is drawn, then is revealed away. Skipped while the camera moves, where a still
 * picture would trail the map.
 */
export function revealChange(map: MapLibreMap): void {
  if (map.isMoving()) return;
  const scan = scanOf(map);
  // Two changes in one go (the layer and the one on top swapped): the first one's picture of the old map holds for both.
  if (scan.still && !scan.reveal && performance.now() - scan.stillAt < SAME_CHANGE_MS) return;
  if (scan.still) afterReveal(scan);
  const still = freezeMap(map);
  if (!still) return;
  scan.still = still;
  scan.stillAt = performance.now();
  hold(scan);
  // The new data is laid out off the main thread: hold the old picture until it is drawn; scan if that takes a while.
  const slow = window.setTimeout(() => startLine(scan), SCAN_AFTER_MS);
  const stopWaiting = () => {
    window.clearTimeout(slow);
    window.clearTimeout(timeout);
    map.off('idle', drawn);
  };
  const drawn = () => {
    stopWaiting();
    reveal(scan, still);
  };
  const timeout = window.setTimeout(drawn, HOLD_MAX_MS);
  map.once('idle', drawn);
  scan.cancel = stopWaiting;
}

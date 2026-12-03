/**
 * The pure parts of the demo video recorder (scripts/record-demo.mjs): how long the fallback recording stays on each
 * tour stop, how a stop's words become subtitle cues of at most two lines, the SRT text, the steady 30 fps sequence
 * made from unevenly timed screencast frames, and where each crossfade starts. No browser, no files.
 */

/** One stop as recorded: when it began and ended on the clip's clock, ms, and what it says. */
export interface StepSpan {
  start: number;
  end: number;
  title: string;
  say: string;
}

/** One subtitle: from and to on the clip's clock, ms; the text holds at most one line break. */
export interface Cue {
  start: number;
  end: number;
  text: string;
}

export interface CaptionOptions {
  /** Characters a line takes at the burned-in size. */
  lineChars: number;
  /** How long the stop's title shows before its words, ms; 0 leaves the title out. */
  titleMs: number;
  /** A gap left before the next stop, so cues never touch across a page change, ms. */
  gapMs: number;
}

export const CAPTIONS: CaptionOptions = { lineChars: 62, titleMs: 1800, gapMs: 200 };

export interface DwellOptions {
  /** Reading speed, characters per second. */
  cps: number;
  /** Time for the page to change and the eye to land before reading starts, ms. */
  leadMs: number;
  minMs: number;
  maxMs: number;
}

export const DWELL: DwellOptions = { cps: 12, leadMs: 3500, minMs: 14_000, maxMs: 30_000 };

/** How long the fallback stays on a stop: long enough to read its title and words aloud, within bounds. */
export function dwellMs(title: string, say: string, options: DwellOptions = DWELL): number {
  const reading = ((title.length + say.length) / options.cps) * 1000;
  return Math.round(Math.min(options.maxMs, Math.max(options.minMs, options.leadMs + reading)));
}

/** The fallback schedule: when, from the first stop's start, each stop begins, and when the tour ends, ms. */
export function fallbackSchedule(stops: readonly { title: string; say: string }[], options: DwellOptions = DWELL): { starts: number[]; end: number } {
  const starts: number[] = [];
  let at = 0;
  for (const stop of stops) {
    starts.push(at);
    at += dwellMs(stop.title, stop.say, options);
  }
  return { starts, end: at };
}

/** Break a text at the space that makes its two lines most even; one line when it fits. */
export function twoLines(text: string, lineChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= lineChars) return clean;
  let best = -1;
  let bestLongest = Infinity;
  for (let i = clean.indexOf(' '); i !== -1; i = clean.indexOf(' ', i + 1)) {
    const longest = Math.max(i, clean.length - i - 1);
    if (longest < bestLongest) {
      bestLongest = longest;
      best = i;
    }
  }
  return best === -1 ? clean : `${clean.slice(0, best)}\n${clean.slice(best + 1)}`;
}

/** Split at the last break of the given kind that leaves the head within the limit, or null. */
function splitAt(text: string, limit: number, breaks: RegExp): [string, string] | null {
  let cut = -1;
  for (const match of text.matchAll(breaks)) {
    const end = (match.index ?? 0) + match[0].length;
    if (end - 1 <= limit && end < text.length) cut = end;
  }
  return cut <= 0 ? null : [text.slice(0, cut).trim(), text.slice(cut).trim()];
}

/**
 * Words into cues that each fit two lines: whole sentences where they fit, else at a colon, semicolon, comma or dash,
 * else at a space. Short neighbours within a sentence are joined back while they still fit.
 */
export function captionChunks(text: string, lineChars: number): string[] {
  const limit = lineChars * 2 - 4; // two lines rarely break at exactly the middle
  const pieces: string[] = [];
  let rest = text.replace(/\s+/g, ' ').trim();
  while (rest.length > limit) {
    const split = splitAt(rest, limit, /[.!?…](?=\s)/g) ?? splitAt(rest, limit, /[:;,](?=\s)|\s[—–](?=\s)/g) ?? splitAt(rest, limit, /\s/g);
    if (!split) break;
    pieces.push(split[0]);
    rest = split[1];
  }
  if (rest) pieces.push(rest);
  const joined: string[] = [];
  for (const piece of pieces) {
    const last = joined[joined.length - 1];
    const sentenceEnded = last !== undefined && /[.!?…]$/.test(last);
    if (last !== undefined && !sentenceEnded && last.length + 1 + piece.length <= limit) joined[joined.length - 1] = `${last} ${piece}`;
    else joined.push(piece);
  }
  return joined;
}

/**
 * The cues of every stop: the title first (bold, short), then the words in chunks, each on screen for a time in
 * proportion to its length, all within the stop and clear of the next.
 */
export function stepCues(steps: readonly StepSpan[], options: CaptionOptions = CAPTIONS): Cue[] {
  const cues: Cue[] = [];
  for (const step of steps) {
    const end = step.end - options.gapMs;
    let at = step.start;
    const room = end - at;
    if (room <= 0) continue;
    const titleMs = options.titleMs > 0 && step.title ? Math.min(options.titleMs, room / 4) : 0;
    if (titleMs > 0) {
      cues.push({ start: at, end: at + titleMs, text: `<b>${step.title}</b>` });
      at += titleMs;
    }
    const chunks = captionChunks(step.say, options.lineChars);
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    chunks.forEach((chunk, i) => {
      const last = i === chunks.length - 1;
      const next = last ? end : at + ((end - (step.start + titleMs)) * chunk.length) / total;
      cues.push({ start: Math.round(at), end: Math.round(next), text: twoLines(chunk, options.lineChars) });
      at = next;
    });
  }
  return cues;
}

/** Shift every cue on the clip's clock, as the intro card pushes the tour later in the video. */
export const shiftCues = (cues: readonly Cue[], byMs: number): Cue[] => cues.map((cue) => ({ ...cue, start: cue.start + byMs, end: cue.end + byMs }));

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** A time in SRT form, `HH:MM:SS,mmm`. */
export function srtTime(ms: number): string {
  const whole = Math.max(0, Math.round(ms));
  const h = Math.floor(whole / 3_600_000);
  const m = Math.floor((whole % 3_600_000) / 60_000);
  const s = Math.floor((whole % 60_000) / 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(whole % 1000, 3)}`;
}

/** The cues as an SRT file, numbered from 1, CRLF-free, ending with a blank line. */
export function formatSrt(cues: readonly Cue[]): string {
  return cues.map((cue, i) => `${i + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text}\n`).join('\n');
}

/** A screencast frame on disk and when the browser drew it, seconds on its clock. */
export interface Frame {
  file: string;
  t: number;
}

/**
 * The frames of a clip from `from` to `to` (seconds, the frames' clock) at a steady rate: for each tick the frame on
 * screen then, which is the last one drawn at or before it (or the first, before anything was drawn). The browser
 * sends frames only when something changes, so a still page repeats one frame.
 */
export function steadyFrames(frames: readonly Frame[], from: number, to: number, fps: number): string[] {
  const sorted = [...frames].sort((a, b) => a.t - b.t);
  if (sorted.length === 0) throw new Error('no frames in the clip');
  const ticks = Math.round((to - from) * fps);
  const files: string[] = [];
  let index = 0;
  for (let tick = 0; tick < ticks; tick += 1) {
    const time = from + tick / fps;
    while (index + 1 < sorted.length && (sorted[index + 1] as Frame).t <= time) index += 1;
    files.push((sorted[index] as Frame).file);
  }
  return files;
}

/** Where each crossfade starts when clips of these lengths are joined with fades of `fade` seconds. */
export function xfadeOffsets(durations: readonly number[], fade: number): number[] {
  const offsets: number[] = [];
  let length = durations[0] ?? 0;
  for (const duration of durations.slice(1)) {
    offsets.push(Number((length - fade).toFixed(3)));
    length += duration - fade;
  }
  return offsets;
}

/**
 * The longest the tour clip may run so that intro, tour and outro joined with fades stay within the cap, seconds.
 * A longer tour is cut there, just before the outro fades in.
 */
export function tourRoom(introSec: number, outroSec: number, fade: number, capSec: number): number {
  return capSec - introSec - outroSec + 2 * fade;
}

/** The length of clips joined with crossfades, seconds. */
export const joinedLength = (durations: readonly number[], fade: number): number =>
  durations.reduce((sum, duration) => sum + duration, 0) - fade * Math.max(0, durations.length - 1);

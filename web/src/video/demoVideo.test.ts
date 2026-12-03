import { describe, expect, it } from 'vitest';
import { TOUR } from '../domain/tour';
import { TOUR_TEXTS } from '../ui/tour.texts';
import {
  captionChunks,
  cutFrames,
  cutLength,
  cutStarts,
  keptSegments,
  overlayPlan,
  toCutTime,
  CAPTIONS,
  DWELL,
  dwellMs,
  fallbackSchedule,
  SETTLE_MS,
  formatSrt,
  joinedLength,
  shiftCues,
  showable,
  srtTime,
  steadyFrames,
  stepCues,
  tourRoom,
  twoLines,
  xfadeOffsets,
} from './demoVideo';

describe('demo video: schedule', () => {
  it('stays longer on longer words, within bounds', () => {
    expect(dwellMs('A', 'short')).toBe(DWELL.minMs);
    expect(dwellMs('A', 'x'.repeat(5000))).toBe(DWELL.maxMs);
    expect(dwellMs('Title', 'x'.repeat(200))).toBeGreaterThan(dwellMs('Title', 'x'.repeat(150)));
  });

  it('lays the stops end to end, on the tour’s own times where it has them', () => {
    const { starts, end } = fallbackSchedule([
      { title: 'a', say: 'b' },
      { title: 'c', say: 'd', durationMs: 5000 },
    ]);
    expect(starts).toEqual([0, DWELL.minMs]);
    expect(end).toBe(DWELL.minMs + 5000 + SETTLE_MS);
  });

  it('scales the stops down evenly to fit', () => {
    const { starts, end } = fallbackSchedule(
      [
        { title: '', say: '', durationMs: 8500 },
        { title: '', say: '', durationMs: 18_500 },
      ],
      15_000,
    );
    expect(starts).toEqual([0, 5000]);
    expect(end).toBe(15_000);
  });

  it('keeps the current tour, in either language, within the three-minute cap with the cards', () => {
    const room = tourRoom(3.6, 3.6, 0.8, 180) * 1000;
    for (const locale of ['en', 'ru'] as const) {
      const stops = TOUR.map((stop) => ({ ...(TOUR_TEXTS[locale].stops[stop.id] ?? { title: '', say: '' }), durationMs: stop.durationMs }));
      expect(fallbackSchedule(stops, room).end).toBeLessThanOrEqual(room);
    }
  });
});

describe('demo video: captions', () => {
  it('breaks a line where the two halves are most even', () => {
    expect(twoLines('short line', 20)).toBe('short line');
    expect(twoLines('one two three four five six', 15)).toBe('one two three\nfour five six');
  });

  it('cuts words into cues of at most two lines, preferring sentence ends', () => {
    const text = 'First sentence is here. Second one follows it, and it is a fair bit longer than the first one was.';
    const chunks = captionChunks(text, 30);
    expect(chunks[0]).toBe('First sentence is here.');
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(56);
      expect(twoLines(chunk, 30).split('\n')).toHaveLength(chunk.length > 30 ? 2 : 1);
    }
    expect(chunks.join(' ')).toBe(text);
  });

  it('fits every stop of the tour in two lines per cue', () => {
    for (const locale of ['en', 'ru'] as const) {
      for (const stop of Object.values(TOUR_TEXTS[locale].stops)) {
        for (const chunk of captionChunks(stop.say, CAPTIONS.lineChars)) {
          const lines = twoLines(chunk, CAPTIONS.lineChars).split('\n');
          expect(lines.length).toBeLessThanOrEqual(2);
          for (const line of lines) expect(line.length).toBeLessThanOrEqual(CAPTIONS.lineChars + 8);
        }
      }
    }
  });

  it('times the cues of a stop inside it: the title, then the words in order, clear of the next stop', () => {
    const cues = stepCues([
      { start: 0, end: 10_000, title: 'Title', say: 'One sentence here. Another one there, a little longer than the first.' },
      { start: 10_000, end: 20_000, title: 'Next', say: 'More.' },
    ], { lineChars: 30, titleMs: 1000, titleFromMs: 0, gapMs: 200 });
    expect(cues[0]).toEqual({ start: 0, end: 1000, text: '<b>Title</b>' });
    for (let i = 1; i < cues.length; i += 1) expect(cues[i]!.start).toBeGreaterThanOrEqual(cues[i - 1]!.end);
    const firstStop = cues.filter((cue) => cue.end <= 10_000);
    expect(firstStop[firstStop.length - 1]!.end).toBe(9800);
    expect(cues[cues.length - 1]).toMatchObject({ end: 19_800, text: 'More.' });
  });

  it('shifts cues and writes SRT', () => {
    expect(srtTime(3_723_004)).toBe('01:02:03,004');
    expect(srtTime(-5)).toBe('00:00:00,000');
    const srt = formatSrt(shiftCues([{ start: 0, end: 1500, text: 'a\nb' }, { start: 1500, end: 2000, text: 'c' }], 1000));
    expect(srt).toBe('1\n00:00:01,000 --> 00:00:02,500\na\nb\n\n2\n00:00:02,500 --> 00:00:03,000\nc\n');
  });
});

describe('demo video: frames and fades', () => {
  const frames = [
    { file: 'f1.jpg', t: 10 },
    { file: 'f3.jpg', t: 10.5 },
    { file: 'f2.jpg', t: 10.2 },
    { file: 'f4.jpg', t: 12 },
  ];

  it('repeats the frame on screen at each tick, from the one up at the start', () => {
    expect(steadyFrames(frames, 10, 11, 4)).toEqual(['f1.jpg', 'f2.jpg', 'f3.jpg', 'f3.jpg']);
    expect(steadyFrames(frames, 9, 9.5, 4)).toEqual(['f1.jpg', 'f1.jpg']);
    expect(steadyFrames(frames, 13, 13.75, 4)).toEqual(['f4.jpg', 'f4.jpg', 'f4.jpg']);
  });

  it('refuses an empty clip', () => {
    expect(() => steadyFrames([], 0, 1, 30)).toThrow();
  });

  it('starts each crossfade a fade before the joined clip ends', () => {
    expect(xfadeOffsets([3.5, 100, 4], 0.8)).toEqual([2.7, 101.9]);
    expect(joinedLength([3.5, 100, 4], 0.8)).toBeCloseTo(105.9);
  });

  it('leaves the tour exactly the room the cap allows', () => {
    const room = tourRoom(3.5, 3.5, 0.8, 180);
    expect(joinedLength([3.5, room, 3.5], 0.8)).toBeCloseTo(180);
  });
});

describe('demo video: cutting the waits out', () => {
  it('keeps a settled stop and a layer scanning in, cuts a veil, a loading page and plain waiting', () => {
    const page = { ready: false, scanning: false, veiled: false, loading: false };
    expect(showable({ ...page, ready: true })).toBe(true);
    expect(showable({ ...page, scanning: true })).toBe(true);
    expect(showable(page)).toBe(false);
    expect(showable({ ...page, ready: true, veiled: true })).toBe(false);
    expect(showable({ ...page, scanning: true, veiled: true })).toBe(false);
    expect(showable({ ...page, scanning: true, loading: true })).toBe(false);
    expect(showable({ ready: true, veiled: false, loading: false })).toBe(true);
  });

  const samples = [
    { t: 0, show: false },
    { t: 1, show: true },
    { t: 5, show: false },
    { t: 5.1, show: true }, // a blink: kept
    { t: 8, show: false },
    { t: 12, show: true }, // a city loading from 8 to 12: cut
    { t: 13, show: false },
    { t: 13.5, show: true }, // 13–13.5 cut
    { t: 13.9, show: false },
    { t: 15, show: true },
  ];

  it('keeps the stretches where the tour could be shown, bridging blinks and dropping scraps', () => {
    expect(keptSegments(samples, 0, 20, { minGap: 0.3, minLength: 1 })).toEqual([
      { from: 1, to: 8 },
      { from: 12, to: 13 },
      { from: 15, to: 20 },
    ]);
    expect(keptSegments(samples, 0, 20, { minGap: 0.3, minLength: 1.5 })).toEqual([
      { from: 1, to: 8 },
      { from: 15, to: 20 },
    ]);
    expect(keptSegments([{ t: 0, show: true }], 2, 6)).toEqual([{ from: 2, to: 6 }]);
    expect(keptSegments([{ t: 0, show: false }], 2, 6)).toEqual([]);
  });

  it('lays the stretches end to end, overlapping by the fade', () => {
    const segments = [
      { from: 1, to: 8 },
      { from: 12, to: 16 },
      { from: 20, to: 23 },
    ];
    expect(cutStarts(segments, 0.5)).toEqual([0, 6.5, 10]);
    expect(cutLength(segments, 0.5)).toBe(13);
    expect(toCutTime(1, segments, 0.5, 'start')).toBe(0);
    expect(toCutTime(4, segments, 0.5, 'start')).toBe(3);
    expect(toCutTime(13, segments, 0.5, 'start')).toBe(7.5);
    // In a cut wait: a start waits for the next stretch to dissolve in, an end stays with the last; they meet.
    expect(toCutTime(10, segments, 0.5, 'start')).toBe(7);
    expect(toCutTime(10, segments, 0.5, 'end')).toBe(7);
    expect(toCutTime(0, segments, 0.5, 'end')).toBe(0);
    expect(toCutTime(30, segments, 0.5, 'end')).toBe(13);
  });

  it('dissolves the end of one stretch into the start of the next, frame for frame', () => {
    const frames = cutFrames(
      [
        ['a1', 'a2', 'a3', 'a4'],
        ['b1', 'b2', 'b3', 'b4', 'b5'],
      ],
      2,
    );
    expect(frames).toEqual([
      { file: 'a1' },
      { file: 'a2' },
      { a: 'a3', b: 'b1', mix: 1 / 3, join: 0 },
      { a: 'a4', b: 'b2', mix: 2 / 3, join: 0 },
      { file: 'b3' },
      { file: 'b4' },
      { file: 'b5' },
    ]);
    // As many frames as the cut video is long: 4 + 5 − 2 at one frame a second.
    expect(frames).toHaveLength(cutLength([{ from: 0, to: 4 }, { from: 10, to: 15 }], 2));
  });
});

describe('demo video: subtitle overlay', () => {
  it('shows each cue for its time and nothing between, to the end of the video', () => {
    const cues = [
      { start: 1000, end: 2500, text: 'a' },
      { start: 3000, end: 4000, text: 'b' },
      { start: 3800, end: 9000, text: 'c' },
    ];
    expect(overlayPlan(cues, 6000)).toEqual([
      { cue: null, sec: 1 },
      { cue: 0, sec: 1.5 },
      { cue: null, sec: 0.5 },
      { cue: 1, sec: 1 },
      { cue: 2, sec: 2 },
    ]);
    expect(overlayPlan([], 2000)).toEqual([{ cue: null, sec: 2 }]);
  });
});

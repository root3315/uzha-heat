// Records the demo video: the site's demo tour in a real Chrome at 1920 × 1080, between an intro and an outro card,
// with subtitles burned in and as soft tracks. Usage (from web/):
//   node scripts/record-demo.mjs [--lang en|ru] [--out <dir>] [--url <site>] [--ffmpeg <path>] [--no-build]
//                                [--fallback] [--show-card] [--cap <seconds>] [--dry-run]
// The tour plays itself at /uzbekistan?tour=1&auto=1, sets window.__uzhaTour and fires a `uzha:tour` event per stop;
// --fallback drives the older click-through tour instead, pressing Next on a schedule read from the captions.
// Every wait is cut out: while a stop settles, a city loads or a map has not drawn its heat yet, the recording is left
// out of the video, and the stretches either side dissolve into each other. The subtitles follow the cut clock.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, '..');
const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const CARD_SEC = 3.6;
const FADE_SEC = 0.8;
/** The dissolve where a wait was cut out of the tour, s. */
const CUT_FADE_SEC = 0.4;
/** How often the recorder asks the page whether the tour could be shown, ms. */
const SAMPLE_MS = 100;
const HOLD_SEC = 1.5;
const LIVE_URL = 'https://uzha.mydevbox.xyz';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FULL_FFMPEG = 'C:/Users/sozda/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe';
/** Out of the repository: the video is not kept in git. */
const DEFAULT_OUT = join(tmpdir(), 'uzha-video');

const { values: args } = parseArgs({
  options: {
    lang: { type: 'string', default: 'en' },
    out: { type: 'string', default: process.env.UZHA_VIDEO_OUT ?? DEFAULT_OUT },
    url: { type: 'string' },
    ffmpeg: { type: 'string', default: process.env.FFMPEG_PATH ?? (existsSync(FULL_FFMPEG) ? FULL_FFMPEG : 'ffmpeg') },
    'no-build': { type: 'boolean', default: false },
    fallback: { type: 'boolean', default: false },
    'show-card': { type: 'boolean', default: false },
    cap: { type: 'string', default: '180' },
    'dry-run': { type: 'boolean', default: false },
  },
});
const lang = args.lang === 'ru' ? 'ru' : 'en';
const out = resolve(args.out);
const base = lang === 'en' ? 'uzha-demo' : 'uzha-demo-ru';
const capSec = Number(args.cap);
const log = (...parts) => console.log('[record-demo]', ...parts);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const now = () => Date.now() / 1000;

/** The tour, its captions in both languages and the pure helpers, bundled from the site's own TypeScript. */
async function loadSource() {
  const bundle = await build({
    stdin: {
      contents: "export * from './video/demoVideo'; export { TOUR } from './domain/tour'; export { TOUR_TEXTS } from './ui/tour.texts';",
      resolveDir: join(web, 'src'),
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  });
  return import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
}
const src = await loadSource();
const words = (locale, step) => src.TOUR_TEXTS[locale].stops[src.TOUR[step - 1]?.id] ?? { title: '', say: '' };
/** The fallback's timing: each stop's own time where the tour sets one, fitted into the room the cap leaves. */
const plannedSchedule = (room) =>
  src.fallbackSchedule(src.TOUR.map((stop, i) => ({ ...words(lang, i + 1), durationMs: stop.durationMs })), (room - HOLD_SEC) * 1000);

/** The repository's address on GitHub, from the origin remote. */
function repoUrl() {
  const remote = spawnSync('git', ['remote', 'get-url', 'origin'], { cwd: web, encoding: 'utf8' }).stdout.trim();
  return remote.replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '');
}

const CARD_TEXT = {
  en: { kicker: 'Uzspace Hackathon 2026 · GIS & AI', lede: 'Urban heat islands of Uzbekistan', team: 'Team UzHa', live: 'Live demo' },
  ru: { kicker: 'Uzspace Hackathon 2026 · GIS & AI', lede: 'Острова тепла городов Узбекистана', team: 'Команда UzHa', live: 'Сайт' },
};

const escapeHtml = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** The site's fonts as inline @font-face rules, so the card needs no server. */
function fontFaces() {
  const face = (family, pkg, file, weight, range) => {
    const data = readFileSync(join(web, 'node_modules/@fontsource-variable', pkg, 'files', file)).toString('base64');
    return `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data}) format('woff2-variations');unicode-range:${range};}`;
  };
  const latin = 'U+0000-00FF,U+2000-206F,U+2212';
  const cyrillic = 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116';
  return [
    face('Tektur', 'tektur', 'tektur-latin-standard-normal.woff2', '400 900', latin),
    face('Tektur', 'tektur', 'tektur-cyrillic-standard-normal.woff2', '400 900', cyrillic),
    face('Onest', 'onest', 'onest-latin-wght-normal.woff2', '100 900', latin),
    face('Onest', 'onest', 'onest-cyrillic-wght-normal.woff2', '100 900', cyrillic),
    face('Martian Mono', 'martian-mono', 'martian-mono-latin-standard-normal.woff2', '100 800', latin),
    face('Martian Mono', 'martian-mono', 'martian-mono-cyrillic-standard-normal.woff2', '100 800', cyrillic),
  ].join('\n');
}

function cardHtml(kind) {
  const t = CARD_TEXT[lang];
  const slots =
    kind === 'intro'
      ? { kicker: t.kicker, title: 'UzHa', lede: t.lede, foot: t.team }
      : { kicker: t.live, title: LIVE_URL.replace(/^https:\/\//, ''), lede: t.lede, foot: repoUrl().replace(/^https:\/\//, '') };
  let html = readFileSync(join(here, 'demo/card.html'), 'utf8').replaceAll('{{fonts}}', fontFaces());
  for (const [key, value] of Object.entries({ ...slots, kind, lang })) html = html.replaceAll(`{{${key}}}`, escapeHtml(value));
  return html;
}

// ---------- the site ----------

function run(command, commandArgs) {
  const result = spawnSync(command, commandArgs, { cwd: web, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${command} ${commandArgs.join(' ')} failed`);
}

function buildSite() {
  log('building the site');
  run(process.execPath, [join(web, 'node_modules/typescript/bin/tsc'), '--noEmit']);
  run(process.execPath, [join(web, 'node_modules/vite/bin/vite.js'), 'build']);
}

const freePort = () =>
  new Promise((done, fail) => {
    const server = createServer();
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

async function startPreview() {
  const port = await freePort();
  const child = spawn(process.execPath, [join(web, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: web,
    stdio: 'ignore',
  });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i += 1) {
    try {
      if ((await fetch(url)).ok) return { url, stop: () => child.kill() };
    } catch {
      /* not up yet */
    }
    await sleep(200);
  }
  child.kill();
  throw new Error('vite preview did not start');
}

// ---------- recording ----------

/** Screencast frames of the page into `dir`, each with the time the browser drew it. */
function capture(cdp, dir) {
  const frames = [];
  const writes = [];
  let count = 0;
  const onFrame = ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
    count += 1;
    const file = join(dir, `f${String(count).padStart(6, '0')}.jpg`);
    frames.push({ file, t: metadata.timestamp ?? now() });
    writes.push(writeFile(file, Buffer.from(data, 'base64')));
  };
  return {
    frames,
    async start() {
      cdp.on('Page.screencastFrame', onFrame);
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: WIDTH, maxHeight: HEIGHT, everyNthFrame: 1 });
    },
    async stop() {
      await cdp.send('Page.stopScreencast');
      cdp.off('Page.screencastFrame', onFrame);
      await Promise.all(writes);
    },
  };
}

/**
 * A card, frame by frame: its entrance is paused and stepped to each 1/30 s, so the cards stay smooth however busy the
 * machine is. The frames get times on a clock of their own, starting now.
 */
async function recordCard(page, cdp, dir, kind) {
  await page.bringToFront(); // a hidden window draws nothing, and its screenshots never come
  await page.setContent(cardHtml(kind), { waitUntil: 'load' });
  await page.evaluate(() => Promise.all(["800 100px 'Tektur'", "500 64px 'Onest'", "400 34px 'Martian Mono'"].map((font) => document.fonts.load(font, 'UzHa Уз'))));
  await page.evaluate(() => {
    document.body.classList.add('go');
    for (const animation of document.getAnimations()) animation.pause();
  });
  const from = now();
  const frames = [];
  for (let i = 0; i < Math.round(CARD_SEC * FPS); i += 1) {
    await page.evaluate((ms) => {
      for (const animation of document.getAnimations()) animation.currentTime = ms;
    }, (i * 1000) / FPS);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
    const file = join(dir, `${kind}-${String(i).padStart(4, '0')}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, t: from + i / FPS });
  }
  return { duration: CARD_SEC, files: src.steadyFrames(frames, from, from + CARD_SEC, FPS) };
}

/** The tour's card hidden (the subtitles carry its words) and out of the pointer's way: a hover would pause the tour. */
const HIDE_CARD = '.tour { opacity: 0 !important; pointer-events: none !important; }';

/** Listen for the tour's steps: each `uzha:tour` event, with the page's clock, reaches `steps`; and shut out real input. */
async function listen(page, steps) {
  await page.exposeFunction('__uzhaRecord', (detail) => steps.push(detail));
  await page.evaluateOnNewDocument((hide) => {
    window.addEventListener('uzha:tour', (event) => window.__uzhaRecord({ ...event.detail, at: Date.now() / 1000 }));
    if (hide) document.addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: hide })));
    // The recording window sits on someone's screen: a key typed into it (Space pauses the tour) or a real pointer over
    // the map (a readout, a hover) would land in the video. Only the demo cursor's own, untrusted events go through.
    const swallow = (event) => {
      if (event.isTrusted) event.stopImmediatePropagation();
    };
    for (const type of ['keydown', 'keyup', 'keypress', 'pointerdown', 'pointerup', 'pointermove', 'pointerover', 'mousedown', 'mouseup', 'mousemove', 'mouseover', 'click', 'wheel', 'contextmenu']) {
      window.addEventListener(type, swallow, { capture: true });
    }
  }, args['show-card'] ? '' : HIDE_CARD);
}

const tourState = (page) => page.evaluate(() => window.__uzhaTour ?? null);

async function waitFor(check, timeoutMs, what) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await check()) return;
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${what}`);
}

/**
 * Whether the tour could be shown now: its stop has settled (`ready`) or a map is scanning a layer in, no first screen
 * or map veil is up (the city's heat is drawn), and no loading page is on screen.
 */
const showState = async (page) => {
  const state = await page.evaluate(() => {
    const tour = window.__uzhaTour ?? null;
    if (!tour) return null;
    const veiled = [...document.querySelectorAll('.map-veil')].some((veil) => getComputedStyle(veil).visibility !== 'hidden');
    const loading = document.getElementById('boot') !== null || document.querySelector('.tool--loading, .app-status') !== null;
    return { ...tour, veiled, loading };
  });
  return state && { ...state, show: src.showable(state) };
};

/**
 * The tour as it plays itself, sampled as it goes: when each stop could first be shown, and which stretches could be
 * shown at all. Recording stops once the tour is done or the shown time fills the room the cap leaves.
 */
async function recordAuto(page, recorder, site, room) {
  await page.bringToFront();
  await recorder.start();
  const from = now();
  await page.goto(`${site}/uzbekistan?tour=1&auto=1&lang=${lang}`, { waitUntil: 'domcontentloaded' });
  try {
    await waitFor(async () => (await tourState(page)) !== null, 20_000, 'window.__uzhaTour');
  } catch {
    throw new Error('the page has no auto-playing tour (window.__uzhaTour); record with --fallback');
  }
  const samples = [];
  const readyAt = new Map();
  const deadline = now() + room * 3 + 120; // waits do not count against the cap, but a stuck tour must end
  for (;;) {
    const state = await showState(page).catch(() => null);
    const t = now();
    const show = state?.show === true;
    samples.push({ t, show });
    if (show && state.ready && !readyAt.has(state.step)) readyAt.set(state.step, t);
    const shown = src.cutLength(src.keptSegments(samples, from, t), CUT_FADE_SEC);
    if (state?.done === true || shown > room - HOLD_SEC || t > deadline) break;
    await sleep(SAMPLE_MS);
  }
  await sleep(HOLD_SEC * 1000);
  const to = now();
  samples.push({ t: to, show: true });
  await recorder.stop();
  return { from, to, samples, readyAt };
}

/** The click-through tour on a schedule from its captions; it announces each stop as the auto tour would. */
async function recordFallback(page, recorder, site, room) {
  await page.bringToFront();
  const total = src.TOUR.length;
  const schedule = plannedSchedule(room);
  await page.goto(`${site}/uzbekistan?tour=1&lang=${lang}`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('.tour .pill--ink');
  await sleep(2500); // the country map draws and settles
  await recorder.start();
  await sleep(200);
  const from = now();
  for (let step = 1; step <= total; step += 1) {
    const { title, say } = words(lang, step);
    await page.evaluate(
      (detail, total) => {
        window.__uzhaTour = { step: detail.step, total, auto: false, ready: true, done: false, scanning: false };
        window.dispatchEvent(new CustomEvent('uzha:tour', { detail }));
      },
      { step, title, say, startedAt: Date.now() },
      total,
    );
    const until = from + ((schedule.starts[step] ?? schedule.end) / 1000);
    await sleep(Math.max(0, (until - now()) * 1000));
    if (step < total) await page.$eval('.tour .pill--ink', (next) => next.click());
  }
  await page.evaluate(() => Object.assign(window.__uzhaTour, { done: true }));
  const to = now();
  await recorder.stop();
  // Nothing to cut: the page settled before the recording began, and each stop is shown as it is announced.
  return { from, to, samples: [{ t: from, show: true }], readyAt: new Map() };
}

// ---------- subtitles and video ----------

/**
 * The stops on the cut tour's clock, ms, in the recorded language or another one from the captions file: from the
 * moment a stop could be shown to the next one's announcement, clear of the card crossfades at either end.
 */
function spans(announced, tour, locale) {
  const steps = announced.filter((step, i) => step.step !== announced[i - 1]?.step); // a stop announced twice counts once
  const cut = (t, side) => src.toCutTime(t, tour.segments, CUT_FADE_SEC, side) * 1000;
  const first = FADE_SEC * 1000;
  const last = (tour.duration - FADE_SEC) * 1000;
  return steps
    .map((step, i) => {
      const own = locale === lang && step.say ? step : words(locale, step.step);
      return {
        start: Math.max(first, cut(tour.readyAt.get(step.step) ?? step.at, 'start')),
        end: Math.min(last, cut(steps[i + 1]?.at ?? tour.to, 'end')),
        title: own.title ?? '',
        say: own.say ?? '',
      };
    })
    // A stop announced just before a cut ends inside the dissolve: the next one's words wait for it.
    .map((span, i, all) => (i > 0 ? { ...span, start: Math.max(span.start, all[i - 1].end) } : span))
    .filter((span) => span.end > span.start);
}

/** The subtitle box: the site's Onest, white on a soft ink box with round corners, at the foot of the frame. */
const CUE_HTML = (fonts) => `<!doctype html><html><head><meta charset="UTF-8"><style>${fonts}
html,body{margin:0;width:${WIDTH}px;height:${HEIGHT}px;background:transparent;overflow:hidden}
.cue{position:absolute;left:0;right:0;bottom:84px;display:flex;justify-content:center}
.cue span{max-width:1560px;padding:14px 34px 17px;border-radius:24px;background:rgba(18,20,23,.8);color:#fff;
font:500 40px/1.34 'Onest',sans-serif;text-align:center;-webkit-font-smoothing:antialiased}
.cue b{font-weight:700}
.cue:empty{display:none}
</style></head><body><div class="cue"></div></body></html>`;

/** A cue's text as HTML: escaped, its one bold title kept, its line break kept. */
const cueHtml = (text) => `<span>${escapeHtml(text).replace(/&lt;(\/?)b&gt;/g, '<$1b>').replace(/\n/g, '<br>')}</span>`;

/**
 * Each cue as a transparent full-frame picture, drawn by the browser so the box has round corners (libass draws
 * only square ones), and the ffconcat list that shows them on the video's clock.
 */
async function renderCues(page, cues, totalSec, dir) {
  await page.setContent(CUE_HTML(fontFaces()), { waitUntil: 'load' });
  await page.evaluate(() => Promise.all(["500 40px 'Onest'", "700 40px 'Onest'"].map((font) => document.fonts.load(font, 'Uz Уз'))));
  const shot = async (html, file) => {
    await page.$eval('.cue', (cue, inner) => (cue.innerHTML = inner), html);
    await page.screenshot({ path: join(dir, file), omitBackground: true, type: 'png' });
  };
  await shot('', 'cue-none.png');
  const names = [];
  for (const [i, cue] of cues.entries()) {
    names.push(`cue-${String(i).padStart(3, '0')}.png`);
    await shot(cueHtml(cue.text), names[i]);
  }
  const plan = src.overlayPlan(cues, totalSec * 1000);
  const lines = ['ffconcat version 1.0'];
  for (const entry of plan) lines.push(`file '${entry.cue === null ? 'cue-none.png' : names[entry.cue]}'`, `duration ${entry.sec}`);
  lines.push("file 'cue-none.png'"); // the last picture's duration only holds when it is followed by another
  const list = join(dir, 'cues.ffconcat');
  writeFileSync(list, `${lines.join('\n')}\n`, 'utf8');
  return list;
}

function ffmpeg(ffArgs) {
  const result = spawnSync(args.ffmpeg, ['-y', '-hide_banner', '-loglevel', 'warning', ...ffArgs], { cwd: out, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`ffmpeg failed on ${ffArgs[ffArgs.length - 1]}`);
}

/** A list for ffmpeg's concat reader: the files in order, one frame each. */
function frameList(file, frames) {
  const entry = (frame) => `file '${frame.replaceAll('\\', '/')}'`;
  const lines = ['ffconcat version 1.0', ...frames.flatMap((frame) => [entry(frame), `duration ${1 / FPS}`]), entry(frames[frames.length - 1])];
  writeFileSync(file, `${lines.join('\n')}\n`, 'utf8');
  return file;
}

/**
 * The frames of each dissolve where a wait was cut, mixed by ffmpeg from the two sides into `dir`; returns the cut
 * video as plain files, frame by frame.
 */
function mixJoins(frames, dir) {
  const joins = new Map();
  for (const frame of frames) if ('join' in frame) joins.set(frame.join, [...(joins.get(frame.join) ?? []), frame]);
  const mixed = new Map();
  for (const [k, pairs] of joins) {
    const n = pairs.length + 1;
    ffmpeg([
      '-f', 'concat', '-safe', '0', '-i', frameList(join(dir, `join-${k}-a.ffconcat`), pairs.map((pair) => pair.a)),
      '-f', 'concat', '-safe', '0', '-i', frameList(join(dir, `join-${k}-b.ffconcat`), pairs.map((pair) => pair.b)),
      '-filter_complex', `[0:v][1:v]blend=all_expr='A*(1-(N+1)/${n})+B*(N+1)/${n}'`,
      '-frames:v', String(pairs.length), '-q:v', '2', join(dir, `join-${k}-%03d.jpg`),
    ]);
    pairs.forEach((pair, i) => mixed.set(pair, join(dir, `join-${k}-${String(i + 1).padStart(3, '0')}.jpg`)));
  }
  return frames.map((frame) => ('file' in frame ? frame.file : mixed.get(frame)));
}

/** The tour with its waits cut out: each kept stretch at a steady 30 fps, dissolving into the next. */
function tourFiles(tour, dir) {
  const stretches = tour.segments.map((segment) => src.steadyFrames(tour.frames, segment.from, segment.to, FPS));
  return mixJoins(src.cutFrames(stretches, Math.round(CUT_FADE_SEC * FPS)), dir);
}

/**
 * A clip at a steady 30 fps from its frames, piped to ffmpeg, which only ever holds a few of them (listing thousands
 * of image files for it to open costs gigabytes).
 */
async function encodeClip(files, file) {
  const child = spawn(
    args.ffmpeg,
    ['-y', '-hide_banner', '-loglevel', 'warning', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-vf', `scale=${WIDTH}:${HEIGHT}:out_range=tv,setsar=1,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-color_range', 'tv', file],
    { cwd: out, stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const exited = new Promise((done) => child.on('close', done));
  let last = '';
  let image = null;
  for (const tick of files) {
    if (tick !== last) [last, image] = [tick, readFileSync(tick)];
    if (!child.stdin.write(image)) await new Promise((done) => child.stdin.once('drain', done));
  }
  child.stdin.end();
  if ((await exited) !== 0) throw new Error(`ffmpeg failed on ${file}`);
}

/**
 * Two passes, so ffmpeg never holds one clip's frames while it plays another: each clip to a steady 30 fps file
 * first, then the crossfades, the subtitle pictures laid over them and the soft tracks.
 */
async function encode(clips, srts, cueList) {
  const names = Object.keys(clips);
  for (const name of names) {
    log('clip', name);
    await encodeClip(clips[name].files, `clip-${name}.mp4`);
  }
  const [first, second] = src.xfadeOffsets(Object.values(clips).map((clip) => clip.duration), FADE_SEC);
  const graph = [
    `[0:v][1:v]xfade=transition=fade:duration=${FADE_SEC}:offset=${first}[ab]`,
    `[ab][2:v]xfade=transition=fade:duration=${FADE_SEC}:offset=${second}[base]`,
    `[3:v]format=rgba[cues]`,
    `[base][cues]overlay=0:0:eof_action=pass,format=yuv420p[v]`,
  ].join(';');
  log('encoding', `${base}.mp4`);
  ffmpeg([
    ...names.flatMap((name) => ['-i', `clip-${name}.mp4`]),
    '-f', 'concat', '-safe', '0', '-i', cueList,
    '-i', srts.en, '-i', srts.ru,
    '-filter_complex', graph,
    '-map', '[v]', '-map', '4:s', '-map', '5:s',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-r', String(FPS),
    '-c:s', 'mov_text',
    '-metadata:s:s:0', 'language=eng', '-metadata:s:s:0', 'title=English',
    '-metadata:s:s:1', 'language=rus', '-metadata:s:s:1', 'title=Русский',
    '-disposition:s:0', lang === 'en' ? 'default' : '0', '-disposition:s:1', lang === 'ru' ? 'default' : '0',
    '-movflags', '+faststart',
    `${base}.mp4`,
  ]);
  for (const name of names) rmSync(join(out, `clip-${name}.mp4`), { force: true });
}

/** One language's cues for the tour, on the video's clock: the intro card comes first, a fade shorter. */
const tourCues = (steps, tour, introSec, locale) => src.shiftCues(src.stepCues(spans(steps, tour, locale)), (introSec - FADE_SEC) * 1000);

/** Both languages' SRT files; returns their names and the recorded language's cues, for the burned-in pictures. */
function writeSubtitles(steps, tour, introSec) {
  const files = {};
  let cues = [];
  for (const locale of ['en', 'ru']) {
    const own = tourCues(steps, tour, introSec, locale);
    if (locale === lang) cues = own;
    files[locale] = `${base}.${locale}.srt`;
    writeFileSync(join(out, files[locale]), src.formatSrt(own), 'utf8');
  }
  return { files, cues };
}

/** The kept stretches of the tour, the last one shortened when the shown time runs past the room the cap leaves. */
function fitSegments(tour, room) {
  const segments = src.keptSegments(tour.samples, tour.from, tour.to);
  if (segments.length === 0) throw new Error('the tour was never ready to be shown');
  const over = src.cutLength(segments, CUT_FADE_SEC) - room;
  if (over > 0) {
    console.warn(`[record-demo] the tour ran ${over.toFixed(1)} s over the ${room.toFixed(1)} s the ${capSec} s cap leaves: cut before the outro`);
    const last = segments[segments.length - 1];
    last.to = Math.max(last.from + 1, last.to - over);
  }
  return segments;
}

// ---------- main ----------

/** The plan, the fallback schedule and its subtitles in the recorded language, printed; nothing is written. */
async function dryRun() {
  const room = src.tourRoom(CARD_SEC, CARD_SEC, FADE_SEC, capSec);
  const schedule = plannedSchedule(room);
  const tourSec = schedule.end / 1000 + HOLD_SEC;
  log('plan', JSON.stringify({ lang, out, base, url: args.url ?? '(build + vite preview)', ffmpeg: args.ffmpeg, mode: args.fallback ? 'fallback' : 'auto', capSec }, null, 2));
  src.TOUR.forEach((stop, i) => log(`stop ${i + 1} ${stop.id}: ${(schedule.starts[i] / 1000).toFixed(1)} s`));
  log(`fallback tour ${tourSec.toFixed(1)} s (room ${room.toFixed(1)} s), video ${src.joinedLength([CARD_SEC, Math.min(tourSec, room), CARD_SEC], FADE_SEC).toFixed(1)} s`);
  const steps = src.TOUR.map((_, i) => ({ step: i + 1, at: schedule.starts[i] / 1000, ...words(lang, i + 1) }));
  const tour = { to: tourSec, duration: tourSec, segments: [{ from: 0, to: tourSec }], readyAt: new Map() };
  console.log(src.formatSrt(tourCues(steps, tour, CARD_SEC, lang)));
}

async function main() {
  if (args['dry-run']) return dryRun();
  mkdirSync(out, { recursive: true });
  const framesDir = join(out, `frames-${base}`);
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });

  let preview = null;
  if (!args.url) {
    if (!args['no-build']) buildSite();
    preview = await startPreview();
  }
  const site = (args.url ?? preview.url).replace(/\/$/, '');
  log('site', site);

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: false,
    protocolTimeout: 60_000,
    defaultViewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 },
    ignoreDefaultArgs: ['--enable-automation'],
    args: [
      `--window-size=${WIDTH},${HEIGHT}`,
      '--window-position=0,0',
      '--hide-scrollbars',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--no-first-run',
      '--no-default-browser-check',
    ],
  });
  const room = src.tourRoom(CARD_SEC, CARD_SEC, FADE_SEC, capSec);
  const steps = [];
  let clips;
  let srts;
  let cueList;
  try {
    const page = (await browser.pages())[0] ?? (await browser.newPage());
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    const cdp = await page.createCDPSession();
    const recorder = capture(cdp, framesDir);
    const intro = await recordCard(page, cdp, framesDir, 'intro');
    await listen(page, steps);
    const tour = args.fallback ? await recordFallback(page, recorder, site, room) : await recordAuto(page, recorder, site, room);
    const outro = await recordCard(page, cdp, framesDir, 'outro');
    if (steps.length === 0) throw new Error('no tour steps were announced');
    tour.frames = recorder.frames;
    tour.segments = fitSegments(tour, room);
    tour.duration = src.cutLength(tour.segments, CUT_FADE_SEC);
    tour.files = tourFiles(tour, framesDir);
    const cut = tour.to - tour.from - tour.segments.reduce((sum, segment) => sum + segment.to - segment.from, 0);
    log(`${tour.frames.length} tour frames, ${steps.length} stops, ${tour.segments.length} stretches; ${cut.toFixed(1)} s of waiting cut out`);
    // What was kept and when each stop came, on the recording's clock from its start: to check a cut by eye.
    const since = (t) => Number((t - tour.from).toFixed(2));
    const cuts = {
      stretches: tour.segments.map((segment) => [since(segment.from), since(segment.to)]),
      stops: steps.map((step) => ({ step: step.step, announced: since(step.at), shown: tour.readyAt.has(step.step) ? since(tour.readyAt.get(step.step)) : null })),
    };
    writeFileSync(join(out, `${base}.cuts.json`), JSON.stringify(cuts, null, 1), 'utf8');
    clips = { intro, tour, outro };
    const subtitled = writeSubtitles(steps, tour, intro.duration);
    srts = subtitled.files;
    const length = src.joinedLength(Object.values(clips).map((clip) => clip.duration), FADE_SEC);
    cueList = await renderCues(page, subtitled.cues, length, framesDir);
  } finally {
    await browser.close();
    preview?.stop();
  }
  await encode(clips, srts, cueList);
  rmSync(framesDir, { recursive: true, force: true });
  log('done:', [`${base}.mp4`, srts.en, srts.ru].map((file) => join(out, file)).join(', '));
  log(`length ${src.joinedLength(Object.values(clips).map((clip) => clip.duration), FADE_SEC).toFixed(1)} s`);
}

main().catch((error) => {
  console.error('[record-demo]', error.message ?? error);
  process.exit(1);
});

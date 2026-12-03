import { Map as MapLibreMap } from 'maplibre-gl';
import type { CityModel } from '../domain/cityModel';
import type { FoundName } from '../domain/placeName';
import { districtAt } from '../domain/places';
import type { Site } from '../domain/sites';
import { geometryBounds } from '../domain/stats';
import type { LonLat, Transect } from '../domain/transect';
import { placeLabels } from './isothermLabels';
import type { Locale } from '../i18n/locale';
import { MAP_TEXTS } from './map.texts';
import { nameFromBasemap, sitesFromBasemap } from './placeNames';
import { LAYER, buildStyle } from './style';
import type { MapTokens } from './tokens';

export interface ReportMap {
  /** The PNG as an object URL (whoever shows it revokes it), or null when the map could not be drawn. */
  image: string | null;
  /** Names for the asked points, read from the same basemap. */
  names: (FoundName | null)[];
  sites: (Site | null)[];
}

/** The report map's width, CSS px; its height follows the city's shape. */
const WIDTH = 720;
const PADDING = 22;
const MIN_ASPECT = 0.62;
const MAX_ASPECT = 1.15;
/** A basemap tile that never comes should not hold the report forever. */
const IDLE_TIMEOUT_MS = 9000;

const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/** The city and both ends of the section, so neither handle is cut off at the edge. */
function frameOf(model: CityModel, transect: Transect): [number, number, number, number] {
  const [w, s, e, n] = geometryBounds(model.outline ?? model.isotherms.coverage);
  const lons = [w, e, ...transect.map((p) => p[0])];
  const lats = [s, n, ...transect.map((p) => p[1])];
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
}

function heightFor([w, s, e, n]: [number, number, number, number]): number {
  const aspect = (mercatorY(n) - mercatorY(s)) / (((e - w) * Math.PI) / 180 || 1);
  const inner = WIDTH - PADDING * 2;
  return Math.round(inner * Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, aspect)) + PADDING * 2);
}

function whenIdle(map: MapLibreMap): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, IDLE_TIMEOUT_MS);
    map.once('idle', () => {
      window.clearTimeout(timer);
      resolve();
    });
  });
}

/** Isotherm labels in the page's mono and the section A–B, drawn over the map image. */
function drawOverlay(ctx: CanvasRenderingContext2D, map: MapLibreMap, model: CityModel, transect: Transect, tokens: MapTokens, locale: Locale): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  const anchors = model.isotherms.anchors.filter((a) => model.source.cellAt(a.at as LonLat) >= 0 && model.source.inside(a.at as LonLat));
  const sorted = [...anchors].sort((a, b) => Number(b.major) - Number(a.major));
  for (const label of placeLabels(map, sorted)) {
    ctx.save();
    ctx.translate(label.x, label.y);
    ctx.rotate((label.angle * Math.PI) / 180);
    ctx.font = `${label.major ? 600 : 400} 10px 'Martian Mono Variable'`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = tokens.ground;
    ctx.strokeText(label.text, 0, 0);
    ctx.fillStyle = tokens.ink;
    ctx.fillText(label.text, 0, 0);
    ctx.restore();
  }

  const ends = transect.map((end) => map.project(end));
  const [a, b] = ends;
  if (a && b) {
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = tokens.ground;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ends.forEach((end, i) => {
    ctx.beginPath();
    ctx.arc(end.x, end.y, 11, 0, Math.PI * 2);
    ctx.fillStyle = tokens.ink;
    ctx.fill();
    ctx.fillStyle = tokens.ground;
    ctx.font = "600 11px 'Martian Mono Variable'";
    ctx.fillText(MAP_TEXTS[locale].ends[i === 0 ? 0 : 1], end.x, end.y + 0.5);
  });
}

const nothing = (points: readonly LonLat[]): ReportMap => ({ image: null, names: points.map(() => null), sites: points.map(() => null) });

/**
 * The map for the report, drawn on its own off-screen map so the screen keeps its zoom and mode:
 * temperature only (no cause hatching), framed tightly on the city, with the section A–B on it.
 * The same basemap names the given points, so the report's places read like the map's.
 */
export async function renderReportMap(
  model: CityModel,
  transect: Transect,
  tokens: MapTokens,
  locale: Locale,
  points: readonly LonLat[] = [],
): Promise<ReportMap> {
  const frame = frameOf(model, transect);
  const height = heightFor(frame);
  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  Object.assign(container.style, { position: 'fixed', left: '-10000px', top: '0', width: `${WIDTH}px`, height: `${height}px`, pointerEvents: 'none' });
  document.body.appendChild(container);

  let map: MapLibreMap | null = null;
  try {
    const created = new MapLibreMap({
      container,
      style: buildStyle(model, tokens),
      bounds: frame,
      fitBoundsOptions: { padding: PADDING },
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      pixelRatio: 2,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    map = created;
    // A style that never loads (the basemap offline) must not hold the report or this hidden map forever.
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('the map did not load')), IDLE_TIMEOUT_MS);
      created.once('load', () => {
        window.clearTimeout(timer);
        resolve();
      });
    });
    created.setLayoutProperty(LAYER.isolines, 'visibility', 'visible');
    await whenIdle(created);

    const source = created.getCanvas();
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return nothing(points);
    ctx.drawImage(source, 0, 0);
    ctx.scale(canvas.width / WIDTH, canvas.height / height);
    drawOverlay(ctx, created, model, transect, tokens, locale);

    const names = points.map((point) => nameFromBasemap(created, point, districtAt(model.detail, point), locale));
    const sites = sitesFromBasemap(created, points, locale);
    // Encoded off the main thread: a data URL would freeze the page for the whole PNG.
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    return { image: blob ? URL.createObjectURL(blob) : null, names, sites };
  } catch {
    return nothing(points);
  } finally {
    map?.remove();
    container.remove();
  }
}

/** The caption strip under a downloaded map picture: its padding and line height, CSS px. */
const CAPTION_PAD = 10;
const CAPTION_LINE = 16;
/** The colour key in the strip: one swatch per step, ticks under the joins, the unit after the last swatch. CSS px. */
const KEY_SWATCH_W = 26;
const KEY_SWATCH_H = 10;
const KEY_TICK_GAP = 3;
const KEY_HEIGHT = KEY_SWATCH_H + KEY_TICK_GAP + 10;
const KEY_UNIT_GAP = 6;
/** The caption keeps at least this much room beside the key; on a narrower map the key goes under the caption. */
const MIN_CAPTION_W = 300;
const KEY_FONT = "400 9px 'Martian Mono Variable'";

/** One step of the colour key in the picture: a palette class, or ink at some strength for the ink layers. */
export interface KeyStep {
  colour: number;
  /** Ink opacity for an ink layer; null for a temperature colour. */
  ink: number | null;
}

/** The colour key of the layer shown. `ticks[i]` sits on the join of step i and step i + 1. */
export interface MapImageKey {
  steps: KeyStep[];
  ticks: string[];
  unit: string;
}

/** Draws the key with its top-left corner at (x, y), in CSS px of a context already scaled to them. */
function drawKey(ctx: CanvasRenderingContext2D, key: MapImageKey, x: number, y: number, tokens: MapTokens): void {
  key.steps.forEach((step, i) => {
    ctx.globalAlpha = step.ink ?? tokens.classOpacity[step.colour] ?? 1;
    ctx.fillStyle = step.ink === null ? (tokens.classes[step.colour] ?? tokens.ink) : tokens.ink;
    ctx.fillRect(x + i * KEY_SWATCH_W, y, KEY_SWATCH_W, KEY_SWATCH_H);
  });
  ctx.globalAlpha = 1;
  ctx.fillStyle = tokens.ink;
  ctx.font = KEY_FONT;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  key.ticks.forEach((tick, i) => ctx.fillText(tick, x + (i + 1) * KEY_SWATCH_W, y + KEY_SWATCH_H + KEY_TICK_GAP));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(key.unit, x + key.steps.length * KEY_SWATCH_W + KEY_UNIT_GAP, y + KEY_SWATCH_H / 2);
  ctx.textBaseline = 'top';
}

function keyWidth(ctx: CanvasRenderingContext2D, key: MapImageKey): number {
  ctx.font = KEY_FONT;
  return key.steps.length * KEY_SWATCH_W + KEY_UNIT_GAP + ctx.measureText(key.unit).width;
}

/** One frame of a live map, copied in its render event while the drawing buffer still holds the picture. */
function grabFrame(map: MapLibreMap): Promise<HTMLCanvasElement | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), IDLE_TIMEOUT_MS);
    map.once('render', () => {
      window.clearTimeout(timer);
      const source = map.getCanvas();
      const copy = document.createElement('canvas');
      copy.width = source.width;
      copy.height = source.height;
      const ctx = copy.getContext('2d');
      if (!ctx) return resolve(null);
      ctx.drawImage(source, 0, 0);
      resolve(copy);
    });
    map.triggerRepaint();
  });
}

/**
 * The map as the reader sees it now, as a PNG, with a caption strip under it (one line per entry of `caption`,
 * the first one bold) and the layer's colour key on its right, or under the caption on a narrow map.
 * Null when the frame cannot be read.
 */
export async function renderMapImage(map: MapLibreMap, caption: readonly string[], key: MapImageKey | null, tokens: MapTokens): Promise<Blob | null> {
  const frame = await grabFrame(map);
  if (!frame) return null;
  const cssWidth = map.getCanvas().clientWidth || frame.width;
  const scale = frame.width / cssWidth;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const keyW = key ? keyWidth(ctx, key) : 0;
  const beside = key !== null && cssWidth >= keyW + CAPTION_PAD * 3 + MIN_CAPTION_W;
  const textHeight = CAPTION_PAD * 2 + CAPTION_LINE * caption.length;
  const strip = Math.round((key && !beside ? textHeight + KEY_HEIGHT : textHeight) * scale);
  canvas.width = frame.width;
  canvas.height = frame.height + strip;
  ctx.drawImage(frame, 0, 0);
  ctx.fillStyle = tokens.ground;
  ctx.fillRect(0, frame.height, canvas.width, strip);
  ctx.fillStyle = tokens.pencil;
  ctx.fillRect(0, frame.height, canvas.width, Math.max(1, Math.round(scale)));
  ctx.scale(scale, scale);
  ctx.fillStyle = tokens.ink;
  ctx.textBaseline = 'top';
  const top = frame.height / scale;
  const textWidth = beside ? cssWidth - CAPTION_PAD * 3 - keyW : cssWidth - CAPTION_PAD * 2;
  caption.forEach((line, i) => {
    ctx.font = `${i === 0 ? 600 : 400} ${i === 0 ? 12 : 10}px 'Martian Mono Variable'`;
    ctx.fillText(line, CAPTION_PAD, top + CAPTION_PAD + i * CAPTION_LINE, textWidth);
  });
  if (key) {
    if (beside) drawKey(ctx, key, cssWidth - CAPTION_PAD - keyW, top + CAPTION_PAD + 2, tokens);
    else drawKey(ctx, key, CAPTION_PAD, top + textHeight - CAPTION_PAD + 4, tokens);
  }
  return new Promise((resolve) => {
    try {
      canvas.toBlob(resolve, 'image/png');
    } catch {
      resolve(null); // a canvas tainted by a tile without CORS cannot be read
    }
  });
}

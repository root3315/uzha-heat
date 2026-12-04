import {
  AttributionControl,
  FullscreenControl,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  ScaleControl,
  type GeoJSONSource,
  type LngLatBoundsLike,
  type MapMouseEvent,
  type MapTouchEvent,
  type PaddingOptions,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './worker';
import { forwardRef, useEffect, useImperativeHandle, useRef, type ReactNode } from 'react';
import type { CityModel } from '../domain/cityModel';
import { cityName } from '../domain/dataTexts';
import type { FoundName } from '../domain/placeName';
import type { Site } from '../domain/sites';
import { geometryBounds } from '../domain/stats';
import type { LonLat, Transect } from '../domain/transect';
import { whenIdle } from '../ui/hooks';
import { useLocale } from '../ui/locale';
import { patternImage } from '../ui/patterns';
import type { FacilityType } from '../data/contract';
import type { GroundImage, LandCover } from '../data/landcover';
import { classOf, type LabelAnchor } from '../domain/isotherms';
import { INK_ALPHA, isInkLayer, LAYER_SPECS, type MapOverlay, type PixelOverlay } from '../domain/layers';
import { facilityImage, facilityImageId } from './facilityImages';
import { buildingsUrl } from './buildingsData';
import { buildingMotion, paintDelay } from './buildingRise';
import { followView, hasBuildingsFile } from './fileBuildings';
import { buildingClass } from './heatBuildings';
import { prefetchBasemap, ThreeDBuildings } from './threeDBuildings';
import { IsothermLabelLayer } from './isothermLabels';
import { MAP_TEXTS, type MapTexts } from './map.texts';
import { formatLonLat } from '../domain/findPlace';
import type { NamedPoint } from '../domain/placeName';
import { namedPoints, nameFromBasemap, siteFromBasemap } from './placeNames';
import { revealChange, scanLayer } from './layerScan';
import { watchSettle } from './settle';
import { BUILDINGS_MIN_ZOOM, GROUND_HEAT, LAYER, MAP_LINES, SOURCE, bandOpacity, buildStyle, GROUND_NO_DATA, inkColor, isolinePaint, stepColor, stepOpacity, type Ground } from './style';
import { readTokens, type MapTokens } from './tokens';

export type MapMode = 'temperature' | 'causes';

/** What the map shows and allows at this point of the page. */
export interface MapView {
  isolines: boolean;
  transect: boolean;
  /** Pan, zoom and drag the ends of the section. Off while the page is telling the story. */
  interactive: boolean;
}

export interface CityMapHandle {
  nameAt(point: LonLat, district: string | null): FoundName | null;
  /** An airfield or a rail yard under the point, from the basemap. */
  siteAt(point: LonLat): Site | null;
  /** Frames these points, so marks that crowd each other at the city's zoom stand apart. */
  frame(points: readonly LonLat[]): void;
  /** Brings a point to the middle of the map, close enough to see its street. */
  flyTo(point: LonLat): void;
  /** Back to the whole city, flat, as the map first opened. */
  frameCity(): void;
  /** Places the basemap names in the tiles it has loaded, for the search. */
  places(): NamedPoint[];
  /** The MapLibre map itself, for a view that follows it (the day and night swipe); null before it is made. */
  map(): MapLibreMap | null;
  /** The reader is about to switch 3D on: start loading what the 3D view will need. */
  prepareThreeD(): void;
}

export interface MapMark {
  point: LonLat;
  /** What the mark shows: a rank, one or two characters. */
  label: string;
  /** What a screen reader says for it. */
  name: string;
}

const NO_MARKS: readonly MapMark[] = [];

/** A second layer drawn over the first (app-spec 10.3). */
export interface TopLayer {
  overlay: MapOverlay;
  /** Filled, or its class edges only where two palettes would mix. */
  drawing: 'fill' | 'lines';
  /** 0–1, on top of what the ground allows. */
  opacity: number;
}

interface CityMapProps {
  model: CityModel;
  view: MapView;
  /** Room kept free around the city for text and panels over the map, px. */
  padding: PaddingOptions;
  transect: Transect;
  onTransectChange(transect: Transect): void;
  /** "New section" is armed: the next drag draws a line instead of panning. */
  drawing: boolean;
  onDrawingEnd(): void;
  place: LonLat | null;
  onPick(point: LonLat): void;
  probe: LonLat | null;
  /** Hot quarters already found in the opening game. */
  found: LonLat[];
  mode: MapMode;
  /** People living on each cell as dots, and schools and clinics on the hottest cells. */
  people?: boolean;
  /** Tilt the camera and raise the buildings over the temperature map. */
  threeD?: boolean;
  /** What lies under the temperature: the drawn map, the satellite photo or the land cover. */
  ground?: Ground;
  /** The city's land cover picture, once loaded; the cover ground shows nothing without it. */
  cover?: LandCover | null;
  /** The city's own satellite photo, shown at once under the sharper online one; without it only the online one. */
  photo?: GroundImage | null;
  /** Numbered places over the map (the planting list); a click opens the place, as the list does. */
  marks?: readonly MapMark[];
  /** Another quantity drawn instead of the surface temperature: a flux of the energy balance, or the night. */
  overlay?: MapOverlay | null;
  /** The next layer is being worked out: the map keeps the layer before and scans. */
  scanning?: boolean;
  /** How far that work has got, 0–1, when it is known; null otherwise. */
  scanProgress?: number | null;
  /**
   * The cell-by-cell picture the reader may switch to next (the day surface's pixels), handed to the map while the page
   * is idle, so the switch itself has nothing to hand over. Null when there is none.
   */
  nextPixels?: (() => PixelOverlay) | null;
  /** How strongly the overlay's colours are drawn, 0–1, on top of what the ground allows. */
  overlayOpacity?: number;
  /** Text of the small readout under the pointer, or null where there is nothing to say. */
  describe(point: LonLat): string | null;
  /** The basemap finished loading tiles for the current view. */
  onIdle(): void;
  /** The reader's own area, closed, or null. */
  area?: readonly LonLat[] | null;
  /** The reader's own reference area for it, in place of the ring, or null. */
  reference?: readonly LonLat[] | null;
  /** A second layer over the main one, or null. */
  top?: TopLayer | null;
  /** While an area is being drawn, its corners so far (maybe none); null when no area is being drawn. */
  areaDraft?: readonly LonLat[] | null;
  /** A click put a new corner of the area being drawn. */
  onAreaCorner?(point: LonLat): void;
  /** A click on the first corner, or a double-click, asks to close the area being drawn. */
  onAreaClose?(): void;
  /** Overlays drawn over the map: chips, toolbars, hints. */
  children?: ReactNode;
}

/** The 3D view: tilted and turned a little, close enough for the buildings in the basemap tiles to show. */
const THREE_D_PITCH = 52;
const THREE_D_BEARING = -20;
const THREE_D_ZOOM = BUILDINGS_MIN_ZOOM + 0.4;
/** Cause hatching under the 3D buildings. */
const THREE_D_HATCH_OPACITY = 0.45;
/** The section line steps back in 3D, the buildings are the subject there. */
const THREE_D_TRANSECT_OPACITY = 0.55;

/** Below this pointer travel, px, a press is a click, not a drag. */
const CLICK_SLOP_PX = 6;
const HINT_KEY = 'uzha.handles-hinted';
const HINT_MS = 2600;
/** A found place is shown at street level, not at the whole city's zoom. */
const FLY_ZOOM = 13;
const TAP_TIP_MS = 2400;
/** A click this close to a corner of the area being drawn, px, lands on it: the first closes the area. A finger is broader. */
const CORNER_PX = 12;
const CORNER_TOUCH_PX = 22;
const EMPTY = { type: 'FeatureCollection' as const, features: [] };
const FACILITY_TYPES: FacilityType[] = ['school', 'kindergarten', 'clinic', 'hospital'];

const lineOf = (transect: Transect) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: transect } });
const pointOf = (point: LonLat | null) => (point ? { type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: point } } : EMPTY);
/** The area being drawn: its corners (the first marked, it closes the area) and its edges up to the pointer. */
function areaDraftOf(corners: readonly LonLat[], pointer: LonLat | null) {
  const line = pointer ? [...corners, pointer] : [...corners];
  return {
    type: 'FeatureCollection' as const,
    features: [
      ...(line.length > 1 ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: line } }] : []),
      ...corners.map((coordinates, i) => ({ type: 'Feature' as const, properties: { first: i === 0 && corners.length >= 3 }, geometry: { type: 'Point' as const, coordinates } })),
    ],
  };
}
const areaOf = (area: readonly LonLat[] | null) =>
  area && area.length >= 3 ? { type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [[...area, area[0] as LonLat]] } } : EMPTY;
const pointsOf = (points: LonLat[]) => ({
  type: 'FeatureCollection' as const,
  features: points.map((coordinates) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates } })),
});

function setData(map: MapLibreMap, source: string, data: Parameters<GeoJSONSource['setData']>[0]): void {
  (map.getSource(source) as GeoJSONSource | undefined)?.setData(data);
}

/** What each overlay source of a map last received. */
const sentOverlays = new WeakMap<MapLibreMap, Map<string, unknown>>();

/**
 * Sends an overlay's data to the map's worker only when it is new to that source: tens of thousands of shapes take the
 * page half a second to hand over, so a layer, pixels or isotherms the map already holds come back at once.
 */
function sendOverlay(map: MapLibreMap, source: string, data: Parameters<GeoJSONSource['setData']>[0]): void {
  const sent = sentOverlays.get(map) ?? new Map<string, unknown>();
  sentOverlays.set(map, sent);
  if (sent.get(source) === data || !map.getSource(source)) return;
  sent.set(source, data);
  setData(map, source, data);
}

/** Where the 3D view looks: from the whole-city view the hottest neighbourhood; once the reader has come close, there. */
function threeDTarget(map: MapLibreMap, model: CityModel): { center: LonLat; zoom: number; overview: boolean } {
  const overview = map.getZoom() < THREE_D_ZOOM;
  return { center: overview ? model.threeDCenter : (map.getCenter().toArray() as LonLat), zoom: overview ? THREE_D_ZOOM : map.getZoom(), overview };
}

function boundsOf(model: CityModel): LngLatBoundsLike {
  const [w, s, e, n] = geometryBounds(model.outline ?? model.isotherms.coverage);
  return [w, s, e, n];
}

/** Room around framed marks, beyond the map's own padding, and how close framing may come. */
const FRAME_MARGIN = 36;
const FRAME_MAX_ZOOM = 14;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A camera move to a place, an area or back to the city: long enough to follow where it goes, ms. */
const CAMERA_MS = 1500;
/** Slow out, slow in: the camera leaves and lands gently instead of stopping dead. */
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function wasHinted(): boolean {
  try {
    return window.localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberHinted(): void {
  try {
    window.localStorage.setItem(HINT_KEY, '1');
  } catch {
    /* private mode: the hint simply shows again next time */
  }
}

function handleElement(letter: string, t: MapTexts): HTMLDivElement {
  const element = document.createElement('div');
  element.className = 'handle';
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', t.handle(letter));
  const mark = document.createElement('span');
  mark.className = 'handle__mark';
  mark.textContent = letter;
  const hint = document.createElement('span');
  hint.className = 'handle__hint';
  hint.textContent = t.drag;
  element.append(mark, hint);
  return element;
}

/** The map's own words in another language: its buttons, its scale, the gesture hint and the section's ends. */
function retellMap(map: MapLibreMap, t: MapTexts, handles: Marker[]): void {
  const words = t.controls;
  map._locale = { ...map._locale, ...words };
  const container = map.getContainer();
  const name = (selector: string, key: string) => {
    const element = container.querySelector(selector);
    const text = words[key];
    if (!element || !text) return;
    element.setAttribute('title', text);
    element.setAttribute('aria-label', text);
  };
  name('.maplibregl-ctrl-fullscreen', 'FullscreenControl.Enter');
  name('.maplibregl-ctrl-shrink', 'FullscreenControl.Exit');
  name('.maplibregl-ctrl-zoom-in', 'NavigationControl.ZoomIn');
  name('.maplibregl-ctrl-zoom-out', 'NavigationControl.ZoomOut');
  name('.maplibregl-ctrl-attrib-button', 'AttributionControl.ToggleAttribution');
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const desktop = container.querySelector('.maplibregl-desktop-message');
  if (desktop) desktop.textContent = words[mac ? 'CooperativeGesturesHandler.MacHelpText' : 'CooperativeGesturesHandler.WindowsHelpText'] ?? '';
  const mobile = container.querySelector('.maplibregl-mobile-message');
  if (mobile) mobile.textContent = words['CooperativeGesturesHandler.MobileHelpText'] ?? '';
  handles.forEach((marker, i) => {
    const letter = t.ends[i] ?? '';
    const element = marker.getElement();
    element.setAttribute('aria-label', t.handle(letter));
    const mark = element.querySelector('.handle__mark');
    if (mark) mark.textContent = letter;
    const hint = element.querySelector('.handle__hint');
    if (hint) hint.textContent = t.drag;
  });
  // The scale redraws its unit on the next move; one now, so it does not wait for the reader to move the map.
  map.fire('move');
}

/** MapLibre moves the marker element by its transform, so the look and the hover scale live on an inner span. */
function markElement(mark: MapMark): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'mark';
  element.setAttribute('aria-label', mark.name);
  const face = document.createElement('span');
  face.className = 'mark__face num';
  face.textContent = mark.label;
  element.append(face);
  return element;
}

function setInteractive(map: MapLibreMap, markers: Marker[], on: boolean): void {
  for (const handler of [map.dragPan, map.scrollZoom, map.doubleClickZoom, map.touchZoomRotate, map.keyboard]) {
    if (on) handler.enable();
    else handler.disable();
  }
  markers.forEach((marker) => marker.setDraggable(on));
}

export const CityMap = forwardRef<CityMapHandle, CityMapProps>(function CityMap(props, ref) {
  const { model, view, padding, transect, drawing, place, probe, found, mode, people = false, threeD = false, ground = 'map', cover = null, photo = null, marks = NO_MARKS, overlay = null, scanning = false, scanProgress = null, nextPixels = null, overlayOpacity = 1, area = null, areaDraft = null, reference = null, top = null } = props;
  const frameRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<SVGSVGElement>(null);
  const tipRef = useRef<HTMLParagraphElement>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const coordsRef = useRef<HTMLParagraphElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  /** The 3D buildings of the current map: coloured, raised, shown. */
  const buildingsRef = useRef<ThreeDBuildings | null>(null);
  const markersRef = useRef<Marker[]>([]);
  // A drag that drew a section ends in a click; neither the map nor a mark may treat it as picking a place.
  const suppressClickRef = useRef(false);
  const tokensRef = useRef<MapTokens | null>(null);
  const labelLayerRef = useRef<IsothermLabelLayer | null>(null);
  /** The isotherm labels of the temperature, kept to come back to from another layer. */
  const isothermAnchorsRef = useRef<LabelAnchor[]>([]);
  const locale = useLocale();
  const t = MAP_TEXTS[locale];
  const latest = useRef(props);
  latest.current = props;
  /** Draws the area being drawn again, with the edge to the pointer; set once the map exists. */
  const redrawAreaDraft = useRef<(() => void) | null>(null);

  useImperativeHandle(ref, () => ({
    nameAt(point, district) {
      return mapRef.current ? nameFromBasemap(mapRef.current, point, district, locale) : null;
    },
    siteAt(point) {
      return mapRef.current ? siteFromBasemap(mapRef.current, point, locale) : null;
    },
    frame(points) {
      const map = mapRef.current;
      if (!map || !points.length) return;
      const lons = points.map(([lon]) => lon);
      const lats = points.map(([, lat]) => lat);
      const { top = 0, right = 0, bottom = 0, left = 0 } = latest.current.padding;
      map.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], {
        padding: { top: top + FRAME_MARGIN, right: right + FRAME_MARGIN, bottom: bottom + FRAME_MARGIN, left: left + FRAME_MARGIN },
        maxZoom: FRAME_MAX_ZOOM,
        duration: reducedMotion() ? 0 : CAMERA_MS,
        easing: easeInOut,
        essential: false,
      });
    },
    flyTo(point) {
      const map = mapRef.current;
      if (!map) return;
      map.easeTo({ center: point, zoom: Math.max(map.getZoom(), FLY_ZOOM), padding: latest.current.padding, duration: reducedMotion() ? 0 : CAMERA_MS, easing: easeInOut });
    },
    frameCity() {
      const map = mapRef.current;
      if (!map || latest.current.threeD) return;
      map.fitBounds(boundsOf(model), { padding: latest.current.padding, duration: reducedMotion() ? 0 : CAMERA_MS, easing: easeInOut, essential: false });
    },
    places() {
      return mapRef.current ? namedPoints(mapRef.current, locale) : [];
    },
    map() {
      return mapRef.current;
    },
    prepareThreeD() {
      const map = mapRef.current;
      if (!map || latest.current.threeD || !map.getLayer(LAYER.buildings)) return;
      prefetchBasemap(map, threeDTarget(map, model));
      void hasBuildingsFile(buildingsUrl(import.meta.env.BASE_URL, model.detail.city.id));
    },
  }));

  useEffect(() => {
    const container = containerRef.current;
    const labelSvg = labelsRef.current;
    const tip = tipRef.current;
    if (!container || !labelSvg || !tip) return;
    const tokens = readTokens();
    tokensRef.current = tokens;
    const map = new MapLibreMap({
      container,
      style: buildStyle(model, tokens),
      bounds: boundsOf(model),
      fitBoundsOptions: { padding: latest.current.padding },
      attributionControl: false,
      boxZoom: false,
      dragRotate: false,
      pitchWithRotate: false,
      cooperativeGestures: true,
      maxZoom: 16,
      minZoom: 8,
      locale: t.controls,
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    // Fullscreen takes the whole frame, so the keys and switches come along; Ctrl+wheel is no longer needed there.
    const fullscreen = new FullscreenControl({ container: frameRef.current ?? undefined });
    fullscreen.on('fullscreenstart', () => map.cooperativeGestures.disable());
    fullscreen.on('fullscreenend', () => map.cooperativeGestures.enable());
    map.addControl(fullscreen, 'top-right');
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new ScaleControl({ maxWidth: 96, unit: 'metric' }), 'bottom-left');
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    mapRef.current = map;
    buildingsRef.current = new ThreeDBuildings(map, () => buildingMotion(reducedMotion()));
    watchSettle(map);
    // A failed basemap tile is not worth an error screen: the isotherms are local data and stay. The note shows while
    // tiles keep failing and goes once the map settles without a new error (one lost tile at one zoom is not an outage).
    let failedSinceIdle = false;
    map.on('error', () => {
      failedSinceIdle = true;
      noticeRef.current?.classList.add('is-on');
    });
    map.on('idle', () => {
      if (!failedSinceIdle) noticeRef.current?.classList.remove('is-on');
      failedSinceIdle = false;
    });

    const addPatterns = () => {
      for (const { properties } of model.causeAreas.features) {
        const id = `hatch-${properties.key}-heats`;
        const image = patternImage(properties.key, 'heats', tokens.hatchHeats, 2);
        if (image && !map.hasImage(id)) map.addImage(id, image, { pixelRatio: 2 });
      }
      for (const type of FACILITY_TYPES) {
        const image = facilityImage(type, tokens, 2);
        if (image && !map.hasImage(facilityImageId(type))) map.addImage(facilityImageId(type), image, { pixelRatio: 2 });
      }
    };

    const { source } = model;
    const anchors = model.isotherms.anchors.filter((a) => source.cellAt(a.at as LonLat) >= 0 && source.inside(a.at as LonLat));
    const labels = new IsothermLabelLayer(map, labelSvg, anchors);
    labelLayerRef.current = labels;
    isothermAnchorsRef.current = anchors;
    const updateLabels = () => labels.update();
    map.on('move', updateLabels);
    map.on('resize', updateLabels);
    map.on('idle', () => latest.current.onIdle());

    const handles = t.ends.map((letter, i) => {
      const element = handleElement(letter, t);
      const marker = new Marker({ element, draggable: true }).setLngLat(latest.current.transect[i] ?? [0, 0]).addTo(map);
      marker.on('drag', () => {
        const [a, b] = markersRef.current.map((m) => m.getLngLat().toArray() as LonLat);
        if (a && b) latest.current.onTransectChange([a, b]);
      });
      element.addEventListener('mouseenter', () => {
        if (wasHinted() || !latest.current.view.interactive) return;
        rememberHinted();
        // Near the right edge the hint goes to the left of the end, or the map's frame would cut it.
        const frame = map.getContainer().getBoundingClientRect();
        element.classList.toggle('is-hint-left', element.getBoundingClientRect().right > frame.left + frame.width / 2);
        element.classList.add('is-hinting');
        window.setTimeout(() => element.classList.remove('is-hinting'), HINT_MS);
      });
      return marker;
    });
    markersRef.current = handles;
    setInteractive(map, handles, latest.current.view.interactive);

    // The readout under the pointer is plain DOM, moved directly: no React render per mouse move.
    let tapTimer = 0;
    const showTip = (event: MapMouseEvent) => {
      const text = latest.current.describe(event.lngLat.toArray() as LonLat);
      if (!text) {
        tip.classList.remove('is-on');
        return;
      }
      tip.textContent = text;
      const flip = event.point.x > container.clientWidth - 200;
      tip.style.transform = `translate(${Math.round(event.point.x + (flip ? -14 : 14))}px, ${Math.round(event.point.y - 14)}px) translate(${flip ? '-100%' : '0'}, -100%)`;
      tip.classList.add('is-on');
    };
    const hideTip = () => tip.classList.remove('is-on');
    // The edge from the last corner of an area being drawn follows the pointer.
    let pointer: LonLat | null = null;
    const drawAreaDraft = () => {
      const corners = latest.current.areaDraft;
      if (!corners?.length) pointer = null;
      setData(map, SOURCE.areaDraft, corners ? areaDraftOf(corners, corners.length ? pointer : null) : EMPTY);
    };
    redrawAreaDraft.current = drawAreaDraft;
    map.on('mousemove', (event) => {
      if (latest.current.areaDraft) {
        pointer = event.lngLat.toArray() as LonLat;
        drawAreaDraft();
      }
      if (!draft) showTip(event);
      if (coordsRef.current) coordsRef.current.textContent = formatLonLat([event.lngLat.lng, event.lngLat.lat]);
    });
    map.on('mouseout', () => {
      pointer = null;
      if (latest.current.areaDraft) drawAreaDraft();
      hideTip();
      if (coordsRef.current) coordsRef.current.textContent = '';
    });
    map.on('movestart', hideTip);

    let draft: { start: LonLat; x: number; y: number; moved: boolean } | null = null;
    const startDraft = (event: MapMouseEvent | MapTouchEvent) => {
      event.preventDefault();
      draft = { start: event.lngLat.toArray() as LonLat, x: event.point.x, y: event.point.y, moved: false };
    };
    const moveDraft = (event: MapMouseEvent | MapTouchEvent) => {
      if (!draft) return;
      if (!draft.moved && Math.hypot(event.point.x - draft.x, event.point.y - draft.y) < CLICK_SLOP_PX) return;
      draft.moved = true;
      latest.current.onTransectChange([draft.start, event.lngLat.toArray() as LonLat]);
    };
    const endDraft = () => {
      if (!draft) return;
      if (draft.moved) {
        // Only the click that ends this very drag is swallowed. The map fires none after a drag, so the flag goes once
        // this event is over; left set, it would swallow the reader's next pick.
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
        latest.current.onDrawingEnd();
      }
      draft = null;
    };
    const canDraw = () => latest.current.view.interactive;
    map.on('mousedown', (event) => {
      if (canDraw() && (latest.current.drawing || event.originalEvent.shiftKey)) startDraft(event);
    });
    map.on('touchstart', (event) => {
      if (canDraw() && latest.current.drawing && event.points.length === 1) startDraft(event);
    });
    map.on('mousemove', moveDraft);
    map.on('touchmove', moveDraft);
    map.on('touchend', endDraft);
    // A cancelled touch is followed by no click to swallow: just disarm, or the next move would go on drawing.
    map.on('touchcancel', () => {
      draft = null;
    });
    window.addEventListener('mouseup', endDraft);

    map.on('click', (event) => {
      if (suppressClickRef.current) {
        suppressClickRef.current = false;
        return;
      }
      if (latest.current.drawing) return;
      const corners = latest.current.areaDraft;
      if (corners) {
        const reach = window.matchMedia('(pointer: coarse)').matches ? CORNER_TOUCH_PX : CORNER_PX;
        const near = (corner: LonLat | undefined) => {
          if (!corner) return false;
          const at = map.project(corner);
          return Math.hypot(at.x - event.point.x, at.y - event.point.y) < reach;
        };
        if (corners.length >= 3 && near(corners[0])) latest.current.onAreaClose?.();
        // The second click of a double-click, or a second tap on the same corner, adds nothing.
        else if (!near(corners[corners.length - 1])) latest.current.onAreaCorner?.(event.lngLat.toArray() as LonLat);
        return;
      }
      showTip(event);
      window.clearTimeout(tapTimer);
      tapTimer = window.setTimeout(hideTip, TAP_TIP_MS);
      latest.current.onPick(event.lngLat.toArray() as LonLat);
    });

    map.on('dblclick', (event) => {
      if (!latest.current.areaDraft) return;
      event.preventDefault();
      latest.current.onAreaClose?.();
    });

    const onShift = (event: KeyboardEvent) => container.classList.toggle('is-shift', event.shiftKey);
    window.addEventListener('keydown', onShift);
    window.addEventListener('keyup', onShift);

    map.once('load', () => {
      addPatterns();
      setData(map, SOURCE.transect, lineOf(latest.current.transect));
      setData(map, SOURCE.found, pointsOf(latest.current.found));
      // Set before the style finished loading, these found no source yet: a place from a link, a probe kept
      // across a language switch.
      setData(map, SOURCE.place, pointOf(latest.current.place));
      setData(map, SOURCE.probe, pointOf(latest.current.probe));
      setData(map, SOURCE.area, areaOf(latest.current.area ?? null));
      setData(map, SOURCE.reference, areaOf(latest.current.reference ?? null));
      drawAreaDraft();
      updateLabels();
    });

    return () => {
      window.clearTimeout(tapTimer);
      window.removeEventListener('mouseup', endDraft);
      window.removeEventListener('keydown', onShift);
      window.removeEventListener('keyup', onShift);
      handles.forEach((marker) => marker.remove());
      redrawAreaDraft.current = null;
      buildingsRef.current?.dispose();
      buildingsRef.current = null;
      map.remove();
      mapRef.current = null;
      labelLayerRef.current = null;
      labelSvg.replaceChildren();
    };
  }, [model]);

  // Another language keeps the map as it is (its camera, its layers, its tiles): only its words change.
  const shownLocale = useRef(locale);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || shownLocale.current === locale) return;
    shownLocale.current = locale;
    retellMap(map, t, markersRef.current);
  }, [locale]);

  const paddingKey = `${padding.top} ${padding.right} ${padding.bottom} ${padding.left}`;
  const firstFit = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (firstFit.current) {
      firstFit.current = false;
      return;
    }
    if (latest.current.threeD) return;
    map.fitBounds(boundsOf(model), { padding: latest.current.padding, duration: reducedMotion() ? 0 : 1100, essential: false });
  }, [paddingKey, model]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    setInteractive(map, markersRef.current, view.interactive);
    frameRef.current?.classList.toggle('is-locked', !view.interactive);
  }, [view.interactive]);

  // What the map last drew, so only a real change of layer, mode or ground dissolves, not a slider moved or a new language.
  const shownOverlay = useRef<MapOverlay | null | undefined>(undefined);
  const shownMode = useRef(mode);
  const shownGround = useRef(ground);
  const shownPeople = useRef(people);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const contours = overlay?.kind === 'contours' ? overlay : null;
    const pixels = overlay?.kind === 'pixels' ? overlay : null;
    const apply = () => {
      const show = (id: string, on: boolean) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
      if (shownOverlay.current !== undefined && shownOverlay.current !== overlay) revealChange(map);
      shownOverlay.current = overlay;
      // A hidden source keeps what it holds: only what is shown is sent, and only when it changed.
      if (contours) {
        sendOverlay(map, SOURCE.overlayBands, contours.bands);
        sendOverlay(map, SOURCE.overlayLines, contours.lines);
        sendOverlay(map, SOURCE.overlayGaps, contours.gaps);
      }
      if (pixels) sendOverlay(map, SOURCE.night, pixels.pixels);
      show(LAYER.bands, !overlay);
      show(LAYER.isolines, view.isolines && !overlay);
      show(LAYER.overlayBands, contours !== null);
      show(LAYER.overlayLines, view.isolines && contours !== null);
      show(LAYER.night, pixels !== null);
      show(LAYER.overlayGaps, contours !== null);
      show(LAYER.transect, view.transect);
      show(LAYER.transectCasing, view.transect);
      const tokens = tokensRef.current;
      if (contours && tokens) map.setPaintProperty(LAYER.overlayBands, 'fill-color', isInkLayer(contours.layer) ? inkColor(tokens, INK_ALPHA) : stepColor(tokens));
      // Lines of a temperature carry degrees, of a flux its unit, so they are never read as isotherms; shares stay bare.
      if (contours) {
        const { unit } = LAYER_SPECS[contours.layer];
        const suffix = unit === 'celsius' || unit === 'kelvin' ? '°' : unit === 'watts' ? (locale === 'en' ? ' W/m²' : ' Вт/м²') : '';
        // Only on the city's own cells, as the temperature's labels are: a label on the edge of the data names a line half off it.
        const { source } = model;
        const inCity = contours.anchors.filter((a) => source.cellAt(a.at as LonLat) >= 0 && source.inside(a.at as LonLat));
        labelLayerRef.current?.show(inCity, suffix, contours.scale.digits);
      } else if (overlay) labelLayerRef.current?.show([], '');
      else labelLayerRef.current?.show(isothermAnchorsRef.current, '°');
    };
    // Not isStyleLoaded: right after a layer switch its source is still loading, and the load event will not come again.
    if (map.getLayer(LAYER.night)) apply();
    else map.once('load', apply);
    frameRef.current?.classList.toggle('has-isolines', view.isolines);
    frameRef.current?.classList.toggle('has-transect', view.transect);
    return () => {
      map.off('load', apply);
    };
  }, [view.isolines, view.transect, model, overlay, locale]);

  // The pixels go, once, to the source they are drawn from while it is still empty: what the map shows is never
  // touched, and a source the night has used is not filled again behind the reader's back.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !nextPixels || overlay?.kind === 'pixels') return undefined;
    return whenIdle([() => !sentOverlays.get(map)?.has(SOURCE.night) && sendOverlay(map, SOURCE.night, nextPixels().pixels)]);
  }, [nextPixels, overlay, model]);

  // After the layer's own effect, so a layer that has just been worked out is revealed by the scan's last swing.
  useEffect(() => {
    const map = mapRef.current;
    if (map) scanLayer(map, scanning, scanProgress);
  }, [scanning, scanProgress]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((marker, i) => {
      const end = transect[i];
      if (end) marker.setLngLat(end);
    });
    if (map.getSource(SOURCE.transect)) setData(map, SOURCE.transect, lineOf(transect));
  }, [transect]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getSource(SOURCE.place)) setData(map, SOURCE.place, pointOf(place));
    // With a place open, the planting marks step back so the picked place is the one thing the eye lands on.
    frameRef.current?.classList.toggle('has-place', place !== null);
  }, [place]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getSource(SOURCE.probe)) setData(map, SOURCE.probe, pointOf(probe));
  }, [probe]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getSource(SOURCE.found)) setData(map, SOURCE.found, pointsOf(found));
  }, [found]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const placed = marks.map((mark, i) => {
      const element = markElement(mark);
      // In rank order for the keyboard and screen readers; where two marks overlap, the higher rank stays on top.
      element.style.zIndex = String(marks.length - i);
      element.addEventListener('click', (event) => {
        // The mark sits inside the map's canvas container: the map must not also pick the cell under the cursor.
        event.stopPropagation();
        if (suppressClickRef.current) {
          suppressClickRef.current = false;
          return;
        }
        if (latest.current.drawing) return;
        latest.current.onPick(mark.point);
      });
      return new Marker({ element }).setLngLat(mark.point).addTo(map);
    });
    return () => placed.forEach((marker) => marker.remove());
  }, [marks, model]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      if (shownMode.current !== mode) revealChange(map);
      shownMode.current = mode;
      map.setLayoutProperty(LAYER.causes, 'visibility', mode === 'causes' ? 'visible' : 'none');
      if (tokensRef.current) map.setPaintProperty(LAYER.bands, 'fill-opacity', bandOpacity(tokensRef.current, mode, threeD, ground));
      // Under the buildings the hatching only has to say which cause; at full strength it fights the walls.
      map.setPaintProperty(LAYER.causes, 'fill-opacity', threeD ? THREE_D_HATCH_OPACITY : 1);
    };
    if (map.getLayer(LAYER.causes)) apply();
    else map.once('load', apply);
  }, [mode, model, threeD, ground]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      const show = (id: string, on: boolean) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
      if (shownGround.current !== ground) revealChange(map);
      shownGround.current = ground;
      // Our own photo goes in once asked for, under the online tiles: it shows while they load, and if they fail.
      if (photo && ground === 'satellite' && !map.getSource(SOURCE.photo)) {
        map.addSource(SOURCE.photo, { type: 'image', url: photo.url, coordinates: photo.corners });
        map.addLayer({ id: LAYER.photo, type: 'raster', source: SOURCE.photo, paint: { 'raster-fade-duration': 0 } }, LAYER.satellite);
      }
      // Drawn smooth: up close, nearest-neighbour 10 m pixels read as a staircase rather than as ground.
      if (cover && !map.getSource(SOURCE.cover)) {
        map.addSource(SOURCE.cover, { type: 'image', url: cover.url, coordinates: cover.corners });
        map.addLayer({ id: LAYER.cover, type: 'raster', source: SOURCE.cover, layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 } }, LAYER.bands);
      }
      map.setPaintProperty('outside-data', 'fill-opacity', GROUND_NO_DATA[ground]);
      map.setPaintProperty(LAYER.overlayGaps, 'fill-opacity', GROUND_NO_DATA[ground]);
      show(LAYER.satellite, ground === 'satellite');
      show(LAYER.photo, ground === 'satellite');
      show(LAYER.cover, ground === 'cover');
      MAP_LINES.forEach((id) => show(id, ground === 'map'));
      const lines = isolinePaint(ground);
      for (const id of [LAYER.isolines, LAYER.overlayLines]) {
        map.setPaintProperty(id, 'line-opacity', lines.opacity);
        map.setPaintProperty(id, 'line-width', lines.width);
      }
      // Another layer's colours over the photo are let through as the temperature's are (the land cover never meets them).
      const tokens = tokensRef.current;
      if (tokens) {
        const overlayScale = (ground === 'satellite' ? GROUND_HEAT.satellite : 1) * overlayOpacity;
        const ink = latest.current.overlay && isInkLayer(latest.current.overlay.layer);
        map.setPaintProperty(LAYER.overlayBands, 'fill-opacity', ink ? overlayScale : stepOpacity(tokens, overlayScale));
        map.setPaintProperty(LAYER.night, 'fill-opacity', stepOpacity(tokens, overlayScale));
      }
    };
    if (map.getLayer(LAYER.bands)) apply();
    else map.once('load', apply);
    return () => {
      map.off('load', apply);
    };
  }, [ground, cover, photo, model, overlayOpacity, overlay]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      if (shownPeople.current !== people) revealChange(map);
      shownPeople.current = people;
      map.setLayoutProperty(LAYER.people, 'visibility', people ? 'visible' : 'none');
      map.setLayoutProperty(LAYER.facilities, 'visibility', people ? 'visible' : 'none');
    };
    if (map.getLayer(LAYER.people)) apply();
    else map.once('load', apply);
  }, [people, model]);

  // In 3D, read the buildings of the view from the city's own file; the basemap's stay as the fallback.
  /** Colours the basemap's buildings now; set by the paint effect, called when the file fails and they take over. */
  const paintBasemap = useRef<(() => void) | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    const buildings = buildingsRef.current;
    if (!map || !buildings || !threeD) return undefined;
    const url = buildingsUrl(import.meta.env.BASE_URL, model.detail.city.id);
    let stop: (() => void) | null = null;
    let cancelled = false;
    // The basemap's buildings stay on until the file has delivered: on a slow server the reader sees a city in 3D at once,
    // and the exact buildings replace it when they arrive.
    const start = () => {
      if (cancelled) return;
      stop = followView(map, {
        url,
        source: SOURCE.buildings,
        minZoom: BUILDINGS_MIN_ZOOM,
        // Read where the camera is heading while it flies there.
        prefetch: threeDTarget(map, model).center,
        temperatureAt: model.source.temperatureAt,
        classOf: (t) => classOf(model.levels, t),
        onData: (count) => {
          buildings.fileData(count);
          if (!buildings.showsFile) buildings.useFile(true);
          buildings.start();
        },
        onFail: () => {
          stop?.();
          stop = null;
          buildings.useFile(false);
          paintBasemap.current?.();
        },
      });
    };
    void hasBuildingsFile(url).then((ok) => {
      if (!ok || cancelled) return;
      if (map.getLayer(LAYER.buildingsFile)) start();
      else map.once('load', start);
    });
    return () => {
      cancelled = true;
      map.off('load', start);
      stop?.();
    };
  }, [threeD, model]);

  // Colour the basemap's buildings as they come into view: one feature state per building id, never recomputed. A
  // building without its class is not drawn, so while 3D comes in each tile is coloured the frame it arrives.
  useEffect(() => {
    const map = mapRef.current;
    const buildings = buildingsRef.current;
    if (!map || !buildings || !threeD) return undefined;
    const classOfT = (t: number) => classOf(model.levels, t);
    const paint = () => {
      if (map.getZoom() < BUILDINGS_MIN_ZOOM || buildings.showsFile) return;
      let added = false;
      for (const feature of map.querySourceFeatures(SOURCE.basemap, { sourceLayer: 'building' })) {
        const { id } = feature;
        if (id === undefined || buildings.has(id)) continue;
        buildings.colour(id, buildingClass(feature.geometry, model.source.temperatureAt, classOfT));
        added = true;
      }
      if (added) buildings.start();
    };
    let timer = 0;
    let frame = 0;
    const onData = (event: { sourceId?: string; isSourceLoaded?: boolean }) => {
      if (event.sourceId !== SOURCE.basemap) return;
      const delay = paintDelay(buildings.entering);
      if (delay === 0) {
        if (!frame) frame = window.requestAnimationFrame(() => {
          frame = 0;
          paint();
        });
        return;
      }
      // Later, whenever the basemap has finished loading the tiles for the view, a moment after, so a burst is painted once.
      if (!event.isSourceLoaded) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(paint, delay);
    };
    map.on('sourcedata', onData);
    paintBasemap.current = paint;
    if (map.isStyleLoaded()) paint();
    return () => {
      map.off('sourcedata', onData);
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      paintBasemap.current = null;
    };
  }, [threeD, model]);

  // Tilt into 3D and back. Only on a real change for this map: a flat map's first render must not start a camera
  // animation, and a new map (another city) opened in 3D must tilt again. The buildings rise as the camera tilts in and
  // sink as it tilts back.
  const tiltedMap = useRef<MapLibreMap | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    const apply = () => {
      map.setPaintProperty(LAYER.transect, 'line-opacity', threeD ? THREE_D_TRANSECT_OPACITY : 1);
      // Isotherm labels are flat SVG over the map: in a tilted view they float over the buildings, so they rest.
      frameRef.current?.classList.toggle('is-3d', threeD);
      if (threeD === (tiltedMap.current === map)) return;
      tiltedMap.current = threeD ? map : null;
      const duration = reducedMotion() ? 0 : 1200;
      if (threeD) {
        map.dragRotate.enable();
        map.touchZoomRotate.enableRotation();
        const target = threeDTarget(map, model);
        // The tiles of the destination are asked for now, not when the camera gets there.
        prefetchBasemap(map, target);
        buildingsRef.current?.enter();
        map.easeTo({ pitch: THREE_D_PITCH, bearing: THREE_D_BEARING, zoom: target.zoom, ...(target.overview ? { center: target.center } : {}), duration });
      } else {
        map.dragRotate.disable();
        map.touchZoomRotate.disableRotation();
        buildingsRef.current?.leave();
        map.easeTo({ pitch: 0, bearing: 0, duration });
      }
    };
    if (map.getLayer(LAYER.buildings)) apply();
    else map.once('load', apply);
    return () => {
      map.off('load', apply);
    };
  }, [threeD, model]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getSource(SOURCE.area)) setData(map, SOURCE.area, areaOf(area));
  }, [area]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getSource(SOURCE.reference)) setData(map, SOURCE.reference, areaOf(reference));
  }, [reference]);

  // The second layer: its shapes, filled or as edges; over the main layer, and under the masks while the main layer is.
  const shownTop = useRef<MapOverlay | null | undefined>(undefined);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      const tokens = tokensRef.current;
      // Another second layer is a change of the picture, revealed as any layer is; its opacity is not.
      const shown = top?.overlay ?? null;
      if (shownTop.current !== undefined && shownTop.current !== shown) revealChange(map);
      shownTop.current = shown;
      if (top) sendOverlay(map, SOURCE.top, top.overlay.kind === 'contours' ? top.overlay.bands : top.overlay.pixels);
      const above = overlay?.kind === 'pixels' ? 'water' : LAYER.overlayGaps;
      map.moveLayer(LAYER.topFill, above);
      map.moveLayer(LAYER.topEdges, above);
      map.setLayoutProperty(LAYER.topFill, 'visibility', top?.drawing === 'fill' ? 'visible' : 'none');
      map.setLayoutProperty(LAYER.topEdges, 'visibility', top?.drawing === 'lines' ? 'visible' : 'none');
      if (!top || !tokens) return;
      const scale = (ground === 'satellite' ? GROUND_HEAT.satellite : 1) * top.opacity;
      const ink = isInkLayer(top.overlay.layer);
      map.setPaintProperty(LAYER.topFill, 'fill-color', ink ? inkColor(tokens, INK_ALPHA) : stepColor(tokens));
      map.setPaintProperty(LAYER.topFill, 'fill-opacity', ink ? scale : stepOpacity(tokens, scale));
      map.setPaintProperty(LAYER.topEdges, 'line-opacity', Math.min(1, top.opacity));
    };
    if (map.getLayer(LAYER.topFill)) apply();
    else map.once('load', apply);
    return () => {
      map.off('load', apply);
    };
  }, [top, overlay, ground, model]);

  const drawingArea = areaDraft !== null;
  useEffect(() => {
    if (mapRef.current?.getSource(SOURCE.areaDraft)) redrawAreaDraft.current?.();
  }, [areaDraft]);

  // While an area is drawn, a double-click closes it instead of zooming in.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (drawingArea) map.doubleClickZoom.disable();
    else if (latest.current.view.interactive) map.doubleClickZoom.enable();
  }, [drawingArea, model]);

  useEffect(() => {
    containerRef.current?.classList.toggle('is-drawing', drawing || drawingArea);
  }, [drawing, drawingArea]);

  return (
    <div ref={frameRef} className="map" role="region" aria-label={t.region(cityName(model.detail.city, locale))}>
      <div ref={containerRef} className="map__canvas" />
      <svg ref={labelsRef} className="map__labels" aria-hidden="true" />
      <p ref={tipRef} className="map__tip" aria-hidden="true" />
      <p ref={coordsRef} className="map__coords num" aria-hidden="true" />
      <p ref={noticeRef} className="map__notice" role="status">
        {t.basemapFailed}
      </p>
      {props.children}
    </div>
  );
});

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CitySummary } from '../data/contract';
import { sourcesLine } from '../domain/answers';
import type { CityModel } from '../domain/cityModel';
import { cityName, periodText } from '../domain/dataTexts';
import { drawableLayers, isPhysicsLayer, layerMenu, topDrawing, type MapLayer } from '../domain/layers';
import { refinePlace, type PickedPlace } from '../domain/pickedPlace';
import { PRECISION } from '../domain/placeName';
import { cellProfile, districtAt } from '../domain/places';
import { sampleTransect, type LonLat, type Sample, type Transect } from '../domain/transect';
import { CityMap, type CityMapHandle, type MapMark, type MapMode, type TopLayer } from '../map/CityMap';
import type { Ground } from '../map/style';
import { renderMapImage } from '../map/snapshot';
import { readTokens } from '../map/tokens';
import { Report } from '../report/Report';
import { CitySwitcher } from './CitySwitcher';
import { downloadBlob, downloadText } from './download';
import { exportCells } from './exportInWorker';
import type { ExportFormat } from './export.worker';
import { prefersReducedMotion, useHeldWhile, useViewport, whenIdle } from './hooks';
import { cityRanges } from '../domain/whatIf';
import { exposureOf } from './Exposure';
import {
  readSharedAnalysis,
  readSharedArea,
  readSharedLayer,
  readSharedMeasure,
  readSharedPanels,
  readSharedView,
  sharedViewQuery,
  withAnalysis,
  withArea,
  withLayer,
  withPanels,
  type SharedAnalysis,
  type SurfaceView,
} from '../domain/shareLink';
import type { IslandStat } from '../domain/stats';
import { ANALYSIS_TEXTS } from './analysis.texts';
import { Segmented } from './AnalysisControls';
import { useTourAction } from './tourActions';
import { areaProblem, edgeWouldCross, MAX_CORNERS, type AreaProblem } from '../domain/drawnArea';
import { AreaStats } from './AreaStats';
import { AREA_TEXTS } from './drawnArea.texts';
import { useCityPhysics, usePhysicsAvailability, usePhysicsProgress } from './cityPhysics';
import { LayerKey, LayerMenu } from './LayerSwitch';
import { LAYER_TEXTS } from './layers.texts';
import { scanNote } from '../map/scanTiming';
import { mapCaption, mapImageKey, mapImageName, temperatureScale } from './mapImage';
import { Link } from './Link';
import { useLocale } from './locale';
import { MapBar } from './MapBar';
import { MapHint } from './MapHint';
import { MapVeil, useMapDrawn } from './MapVeil';
import { CoverKey, GroundSwitch } from './GroundSwitch';
import { DayNightSwipe, SwipeKeys } from './DayNightSwipe';
import { onNightSide, SWIPE_START } from '../domain/swipe';
import { SWIPE_TEXTS } from './swipe.texts';
import { passPixelsOf, surfaceContoursOf, surfacePixelsOf, useLandCover, useNight, useOverlayDrawing, usePasses, usePhoto } from './mapLayers';
import { PassPicker } from './PassPicker';
import { sceneDay } from '../domain/measured';
import { Panel } from './panel/Panel';
import { PlaceSearch } from './PlaceSearch';
import { WeatherSummary } from './Weather';
import { panelContent } from './panelContent';
import { useReadout } from './readout';
import { methodHref, navigate, useNavigatedSearch } from './routing';
import { CauseKey, PeopleKey, Section } from './Section';
import { TOOL_TEXTS } from './ui.texts';

interface ToolProps {
  model: CityModel;
  cities: CitySummary[];
  /** Another city, with the query that keeps this view's 3D, ground and language (a place belongs to its city). */
  onCity(id: string, query: string): void;
}

const VIEW = { isolines: true, transect: true, interactive: true };
/** The hunt's found quarters belong to the landing; one empty list, so the map is not handed a new one each render. */
const NO_FOUND: LonLat[] = [];
/** Below this width the panel and the section go under the map, and the controls move onto it. */
const NARROW_PX = 860;

const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

/** The model is in: what is left is the map's first drawing. */
const DRAWING = { download: null, building: false, drawing: true } as const;

/** How long "Copied" stays on the button. */
const SHARED_NOTE_MS = 2200;

/** The working map: isotherms, a draggable section, the panel with one answer for the city or a place. */
export function Tool({ model, cities, onCity }: ToolProps) {
  const mapRef = useRef<CityMapHandle>(null);
  const mapFrameRef = useRef<HTMLDivElement>(null);
  const mapDrawn = useMapDrawn(mapFrameRef);
  const reportButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const locale = useLocale();
  const t = TOOL_TEXTS[locale];
  const ta = AREA_TEXTS[locale];
  const tx = ANALYSIS_TEXTS[locale];
  const [transect, setTransect] = useState<Transect>(model.defaultTransect);
  const [drawing, setDrawing] = useState(false);
  // What a link opens besides the place: the causes, the people, the swipe, the report.
  const [linked] = useState(() => readSharedPanels(window.location.search));
  const [mode, setMode] = useState<MapMode>(linked.causes ? 'causes' : 'temperature');
  const [people, setPeople] = useState(linked.people);
  const [ground, setGround] = useState<Ground>(() => readSharedView(window.location.search).ground);
  // 3D lives in the address: a reload, a shared link or the language switch keeps it; another city opens framed and flat,
  // since a 3D camera kept from the last city would land on a close-up of the new one.
  const [threeD, setThreeD] = useState(() => readSharedView(window.location.search).threeD);
  const [picked, setPicked] = useState<PickedPlace | null>(null);
  // Counts the reader's picks, so a second tap on the same place still brings its panel into view.
  const [pickCount, setPickCount] = useState(0);
  // The planting places stay on the map while the reader opens them one by one from the list.
  const [planMarks, setPlanMarks] = useState<MapMark[] | null>(null);
  // The list starts closed: its numbered marks cover the heat map, so they appear only when the reader asks for them.
  const [planClosed, setPlanClosed] = useState(true);
  const { width } = useViewport();
  const narrow = width <= NARROW_PX; // the same edge as the CSS `max-width: 860px`
  // A plan the reader opens is framed, so its five marks stand apart instead of piling up at the city's zoom.
  const planFrame = useRef({ shown: false, readerOpened: true });
  const showPlan = useCallback((marks: MapMark[] | null) => {
    const opened = marks !== null && !planFrame.current.shown;
    planFrame.current.shown = marks !== null;
    setPlanMarks(marks);
    if (marks === null) {
      setPlanClosed(true);
      planFrame.current.readerOpened = true;
    }
    if (opened && planFrame.current.readerOpened) mapRef.current?.frame(marks.map((mark) => mark.point));
  }, []);
  const [probe, setProbe] = useState<Sample | null>(null);
  // The reader's own area, closed; and the corners of one being drawn (null when none is).
  const [area, setArea] = useState<LonLat[] | null>(() => readSharedArea(window.location.search));
  const [areaDraft, setAreaDraft] = useState<LonLat[] | null>(null);
  // What the corners being drawn will make: the reader's area, or the reference its heat island is measured against.
  const [draftFor, setDraftFor] = useState<'area' | 'reference'>('area');
  // The reader's analysis choices: the statistic, the factor groups left out, the day surface's view, a second layer
  // and an own reference area (app-spec 5, 8, 10). All in the address, so a link or the tour opens them.
  const [analysis, setAnalysis] = useState<SharedAnalysis>(() => readSharedAnalysis(window.location.search));
  const choose = (change: Partial<SharedAnalysis>) => setAnalysis((current) => ({ ...current, ...change }));
  const excluded = useMemo(() => new Set(analysis.exclude), [analysis.exclude]);
  const toggleGroup = useCallback(
    (group: string) => setAnalysis((current) => ({ ...current, exclude: current.exclude.includes(group) ? current.exclude.filter((id) => id !== group) : [...current.exclude, group] })),
    [],
  );
  const setStat = useCallback((stat: IslandStat) => setAnalysis((current) => ({ ...current, stat })), []);
  const [topOpacity, setTopOpacity] = useState(1);
  // Why the last corner or the closing was refused, said under the drawing bar until the next try.
  const [areaNote, setAreaNote] = useState<AreaProblem | 'edge' | 'many' | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const [reporting, setReporting] = useState(linked.report);
  const { detail } = model;
  // What the map colours. The temperature unless the reader picks a flux or the night; the night shows once its file is in.
  const [chosenLayer, setLayer] = useState<MapLayer>(() => readSharedLayer(window.location.search) ?? 'lst');
  const night = useNight(detail.city.id);
  const cover = useLandCover(detail.city.id);
  const photo = usePhoto(detail.city.id);
  // The recent Landsat passes, newest first, and the one on the map.
  const passes = usePasses(detail.city.id, detail.cells.lst.length);
  const [passIndex, setPassIndex] = useState(0);
  const shownPass = passes && passIndex < passes.passes.length ? passIndex : 0;
  const pass = passes?.passes[shownPass] ?? null;
  // A city without a land cover file falls back to the drawn map rather than to an empty ground.
  const shownGround: Ground = ground === 'cover' && !cover ? 'map' : ground;
  const physicsAvailability = usePhysicsAvailability(detail.city.id);
  const hasPasses = (passes?.passes.length ?? 0) > 0;
  const menu = useMemo(() => layerMenu(detail, night, physicsAvailability, hasPasses), [detail, night, physicsAvailability, hasPasses]);
  const layer = drawableLayers(menu).includes(chosenLayer) ? chosenLayer : 'lst';
  // The second layer, when it can be drawn and is not the main one.
  const chosenTop = analysis.top !== null && analysis.top !== layer && drawableLayers(menu).includes(analysis.top) ? analysis.top : null;
  // The physics is solved for the whole city the first time one of its layers is picked, then kept for the page.
  const physics = useCityPhysics(detail, isPhysicsLayer(layer) || (chosenTop !== null && isPhysicsLayer(chosenTop)));
  const physicsCells = physics.status === 'ready' ? physics.solved.cells : null;
  // How strongly the chosen layer's colours are drawn over the ground.
  const [opacity, setOpacity] = useState(1);
  // The land cover has its own palette: it goes with the temperature's isotherms only, never under another layer's colours.
  const chooseGround = (next: Ground) => {
    setGround(next);
    if (next === 'cover') setLayer('lst');
  };
  // Day and night side by side, cut at a bar: where the bar stands, % of the map's width; null while it is off.
  const [swipe, setSwipe] = useState<number | null>(linked.swipe ? SWIPE_START : null);
  const comparing = swipe !== null && night !== null;
  const swipeRef = useRef(swipe);
  swipeRef.current = swipe;
  const chooseLayer = (next: MapLayer) => {
    setLayer(next);
    setSwipe(null);
    if (next !== 'lst' && ground === 'cover') setGround('map');
  };
  // While comparing, the working map is the day; the night is drawn beside it by the swipe.
  const shownLayer = comparing ? 'lst' : layer;
  // The day surface as stored, cell by cell, or as smoothed isotherms (app-spec 10.1).
  const pixelsOf = (shown: MapLayer) => shown === 'lst' && analysis.view === 'pixels';
  const { overlay: cellOverlay, drawing: cellDrawing } = useOverlayDrawing(model, shownLayer, night, physicsCells);
  const passOverlay = shownLayer === 'pass' && passes ? passPixelsOf(model, passes, shownPass) : null;
  const overlay = shownLayer === 'pass' ? passOverlay : pixelsOf(shownLayer) ? surfacePixelsOf(model) : cellOverlay;
  const nextPixels = useCallback(() => surfacePixelsOf(model), [model]);
  // While a layer is worked out the map keeps the one before and scans, never showing a bare basemap in between.
  const physicsPending = physics.status === 'idle' || physics.status === 'computing';
  const solving = isPhysicsLayer(shownLayer) && physicsPending;
  const layerPending = shownLayer !== 'lst' && (cellDrawing || solving);
  const mapOverlay = useHeldWhile(overlay, layerPending);
  // The key goes with the picture: it changes when the new layer is revealed, not when it is asked for.
  const keyLayer = useHeldWhile(layer, layerPending);
  // No second layer while comparing day and night: the bar already splits the map in two.
  const top = comparing ? null : chosenTop;
  const { overlay: topCells, drawing: topCellsDrawing } = useOverlayDrawing(model, top ?? 'lst', night, physicsCells);
  // A second layer being worked out scans the map as the main one does, the picture before it held meanwhile.
  const topSolving = top !== null && isPhysicsLayer(top) && physicsPending;
  const topPending = top !== null && top !== 'lst' && (topCellsDrawing || topSolving);
  const solveProgress = usePhysicsProgress(detail.city.id);
  const scanning = layerPending || topPending;
  const scanProgress = (layerPending && solving) || (topPending && topSolving) ? solveProgress : null;
  const layerStatus = scanning ? scanNote(LAYER_TEXTS[locale].scanWord, scanProgress) : null;
  const topOverlay = top === null ? null : top === 'lst' ? (pixelsOf('lst') ? surfacePixelsOf(model) : surfaceContoursOf(model)) : topCells;
  const topLines = top !== null && topDrawing(shownLayer, top, shownGround === 'cover') === 'lines';
  const shownTopLayer = useMemo<TopLayer | null>(
    () => (topOverlay ? { overlay: topOverlay, drawing: topLines ? 'lines' : 'fill', opacity: topOpacity } : null),
    [topOverlay, topLines, topOpacity],
  );
  const topLayer = useHeldWhile(shownTopLayer, topPending);
  // Its key, like the main one's, changes when the new layer is revealed.
  const keyTop = useHeldWhile(top, topPending);
  const chooseTop = (next: MapLayer | null) => {
    choose({ top: next });
    setTopOpacity(1);
  };
  const swapLayers = () => {
    if (!top) return;
    chooseLayer(top);
    choose({ top: layer });
    setOpacity(topOpacity);
    setTopOpacity(opacity);
  };
  const { cellUnder, describe: describeLayer } = useReadout(model, shownLayer, { night, physics: physicsCells, pass: pass?.values ?? null, labelled: true });
  const { describe: describeNight } = useReadout(model, 'night', { night, labelled: true });
  const mainMap = useCallback(() => mapRef.current?.map() ?? null, []);
  // The readout under the pointer says what that side of the bar shows.
  const describe = useCallback(
    (point: LonLat) => {
      const map = comparing ? mainMap() : null;
      if (!map || swipe === null) return describeLayer(point);
      return onNightSide(map.project(point).x, map.getContainer().clientWidth, swipe) ? describeNight(point) : describeLayer(point);
    },
    [comparing, swipe, mainMap, describeLayer, describeNight],
  );
  const hasPeople = detail.cells.pop !== undefined;

  // What a tap on the panel asks for first (a place's "what if" ranges, the exposed people) is worked out ahead, idly,
  // once the map is drawn: the tap then answers at once instead of freezing the page for a moment.
  useEffect(() => (mapDrawn ? whenIdle([() => cityRanges(detail.cells.values), () => exposureOf(model)]) : undefined), [mapDrawn, model]);
  const profile = useMemo(() => sampleTransect(model.source, transect), [model, transect]);
  const place = useMemo(() => (picked ? cellProfile(detail, picked.cell) : null), [detail, picked]);
  const content = useMemo(
    () => panelContent(model, place, picked?.title ?? '', picked?.site ?? null, locale, { stat: analysis.stat, excluded }),
    [model, place, picked, locale, analysis.stat, excluded],
  );
  const panelAnalysis = useMemo(() => ({ onStat: setStat, excluded, onToggle: toggleGroup }), [setStat, excluded, toggleGroup]);
  const padding = useMemo(() => (narrow ? { top: 64, right: 24, bottom: 24, left: 24 } : { top: 32, right: 40, bottom: 32, left: 32 }), [narrow]);

  const pick = useCallback(
    (point: LonLat) => {
      const cell = cellUnder(point);
      if (cell < 0) return;
      const center: LonLat = [detail.cells.lon[cell] ?? point[0], detail.cells.lat[cell] ?? point[1]];
      const found = mapRef.current?.nameAt(center, districtAt(detail, center)) ?? null;
      const site = mapRef.current?.siteAt(point) ?? null;
      setPicked({ cell, point: center, at: point, title: found?.name ?? t.unnamed, precision: found?.precision ?? PRECISION.none, site, siteSettled: false });
      setPickCount((count) => count + 1);
    },
    [cellUnder, detail, t.unnamed],
  );

  // A place from a shared link is shown on the map where the reader lands; only a place they pick brings the answer to them.
  const pickedFromLink = useRef(false);

  // A shared link opens on its place, once.
  useEffect(() => {
    const { place } = readSharedView(window.location.search);
    if (!place) return;
    pickedFromLink.current = true;
    pick(place);
  }, []);

  // A link opened while this map is already up (a tour stop, Back) brings its whole view: what it names is opened,
  // what it leaves out is closed, and the camera moves to its place, its area, or back to the whole city.
  const navigatedSearch = useNavigatedSearch();
  // The measure a link asks "Try a measure here" to open on.
  const measure = readSharedMeasure(navigatedSearch);
  const firstSearch = useRef(true);
  useEffect(() => {
    const first = firstSearch.current;
    firstSearch.current = false;
    const linkedLayer = readSharedLayer(navigatedSearch);
    const linkedArea = readSharedArea(navigatedSearch);
    if (first) {
      if (linkedLayer) chooseLayer(linkedLayer);
      if (linkedArea) setArea(linkedArea);
      return;
    }
    setAnalysis(readSharedAnalysis(navigatedSearch));
    setTopOpacity(1);
    stopTourMoves();
    const panels = readSharedPanels(navigatedSearch);
    const { place: linkedPlace } = readSharedView(navigatedSearch);
    chooseLayer(linkedLayer ?? 'lst');
    setMode(panels.causes ? 'causes' : 'temperature');
    setPeople(panels.people);
    setSwipe(panels.swipe ? SWIPE_START : null);
    setReporting(panels.report);
    setArea(linkedArea);
    cancelArea();
    if (linkedPlace) {
      pickedFromLink.current = true;
      findPlace(linkedPlace);
    } else setPicked(null);
    // Framed, or a few kilometres would be a speck on the whole city.
    if (linkedArea) mapRef.current?.frame(linkedArea);
    else if (!linkedPlace) mapRef.current?.frameCity();
  }, [navigatedSearch]);

  // The tour's own moves run on timers; a new address (the next stop) stops what is left of them.
  const tourTimers = useRef<number[]>([]);
  const later = (ms: number, run: () => void) => tourTimers.current.push(window.setTimeout(run, ms));
  const stopTourMoves = () => {
    tourTimers.current.forEach((timer) => window.clearTimeout(timer));
    tourTimers.current = [];
  };
  useEffect(() => stopTourMoves, []);
  // The tour draws an area corner by corner, as a reader would, and closes it.
  useTourAction('draw', ({ corners, stepMs }) => {
    stopTourMoves();
    setArea(null);
    setPicked(null);
    setAreaDraft([]);
    setAreaNote(null);
    mapRef.current?.frame(corners);
    corners.forEach((_, i) => later(stepMs * (i + 1), () => setAreaDraft(corners.slice(0, i + 1))));
    later(stepMs * (corners.length + 1), () => {
      setAreaDraft(null);
      setArea(corners);
      choose({ reference: null });
    });
  });
  // And slides the day and night bar through a few stops, eased between them.
  useTourAction('swipe', ({ to, stepMs }) => {
    stopTourMoves();
    let from = swipeRef.current ?? SWIPE_START;
    to.forEach((target, i) => {
      later(stepMs * i, () => {
        const start = performance.now();
        const begin = from;
        from = target;
        const tick = (now: number) => {
          const k = Math.min(1, (now - start) / stepMs);
          const eased = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
          setSwipe((current) => (current === null ? current : begin + (target - begin) * eased));
          if (k < 1) window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      });
    });
  });

  // While the menu is still being worked out the layer asked for is kept in the address, not dropped for the default.
  const settling = physicsAvailability === 'checking' || (chosenLayer === 'night' && !night);
  const sharedLayer = settling ? chosenLayer : layer;
  const sharedTop = settling ? analysis.top : chosenTop;
  const sharedReference = area ? analysis.reference : null;
  // The address always says what is on screen, so copying it from the bar shares this exact view.
  useEffect(() => {
    const panels = { causes: mode === 'causes', people, swipe: swipe !== null, report: reporting };
    const view = withPanels(withLayer(withArea(sharedViewQuery({ place: picked?.point ?? null, threeD, ground: shownGround, locale }), area), sharedLayer), panels);
    const query = withAnalysis(view, { ...analysis, top: sharedTop, reference: sharedReference });
    const url = `${window.location.pathname}${query}${window.location.hash}`;
    if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(window.history.state, '', url);
  }, [picked?.point, threeD, shownGround, locale, area, sharedLayer, mode, people, swipe !== null, reporting, analysis, sharedTop, sharedReference]);

  const [shared, setShared] = useState(false);
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        window.setTimeout(() => setShared(false), SHARED_NOTE_MS);
      }
    } catch {
      /* the reader closed the share sheet, or the clipboard is not allowed: nothing to undo */
    }
  };

  // A new place starts at its own title: the panel may still be scrolled down to the previous place's sliders.
  // On a phone the panel is far below the map, so the page itself goes to the title, or a tap would seem to do nothing.
  useEffect(() => {
    if (!picked) return;
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    const fromLink = pickedFromLink.current;
    pickedFromLink.current = false;
    if (narrow && !fromLink) {
      panelRef.current?.scrollIntoView({ behavior, block: 'start' });
      // A screen reader goes where the eye went: to the new place's name.
      panelRef.current?.querySelector<HTMLElement>('.panel__title')?.focus({ preventScroll: true });
    } else panelRef.current?.scrollTo({ top: 0, behavior });
  }, [picked?.cell, pickCount]);

  /** After zooming in, the basemap may know a closer name, or a site it had not drawn yet at the first look. */
  const refineName = useCallback(() => {
    setPicked((current) =>
      current
        ? refinePlace(current, {
            name: () => mapRef.current?.nameAt(current.point, districtAt(detail, current.point)) ?? null,
            site: () => mapRef.current?.siteAt(current.at) ?? null,
          })
        : current,
    );
  }, [detail]);

  // Another language keeps the map and what is open on it; the picked place is only named again, in that language.
  const namedIn = useRef(locale);
  useEffect(() => {
    if (namedIn.current === locale) return;
    namedIn.current = locale;
    setPicked((current) => {
      if (!current) return current;
      const found = mapRef.current?.nameAt(current.point, districtAt(detail, current.point)) ?? null;
      return { ...current, title: found?.name ?? t.unnamed, precision: found?.precision ?? PRECISION.none };
    });
  }, [locale]);

  useEffect(() => {
    // With the report open, Escape is the report's: it closes the report and leaves the place picked.
    if (reporting) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // While an area is drawn, Escape gives up that area and nothing else.
      if (areaDraft !== null) {
        cancelArea();
        return;
      }
      setDrawing(false);
      setPicked(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reporting, areaDraft]);

  const bringMap = () => mapFrameRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  const toMetres = model.source.toMetres;
  const cancelArea = () => {
    setAreaDraft(null);
    setAreaNote(null);
  };
  const startDraft = (target: 'area' | 'reference') => {
    setDraftFor(target);
    setDrawing(false);
    setAreaDraft([]);
    setAreaNote(null);
    if (narrow) bringMap();
  };
  const toggleArea = () => {
    if (areaDraft !== null) cancelArea();
    else startDraft('area');
  };
  const clearArea = () => {
    setArea(null);
    choose({ reference: null });
  };
  const addCorner = (point: LonLat) => {
    if (!areaDraft) return;
    if (areaDraft.length >= MAX_CORNERS) setAreaNote('many');
    else if (edgeWouldCross(areaDraft.map(toMetres), toMetres(point))) setAreaNote('edge');
    else {
      setAreaDraft([...areaDraft, point]);
      setAreaNote(null);
    }
  };
  const undoCorner = () => {
    setAreaDraft((corners) => (corners ? corners.slice(0, -1) : corners));
    setAreaNote(null);
  };
  const closeArea = () => {
    if (!areaDraft) return;
    const problem = areaProblem(areaDraft.map(toMetres), detail.grid.cellSizeM);
    if (problem) {
      setAreaNote(problem);
      return;
    }
    // A new area starts against its ring; a reference belongs to the area it was drawn for.
    if (draftFor === 'reference') choose({ reference: areaDraft });
    else {
      setArea(areaDraft);
      choose({ reference: null });
    }
    cancelArea();
  };
  // A closed area brings its numbers into view: the panel scrolls to them, on a phone the page does.
  useEffect(() => {
    if (!area || areaDraft !== null) return;
    const block = areaRef.current;
    if (!block) return;
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    if (narrow) block.scrollIntoView({ behavior, block: 'start' });
    else {
      const panel = panelRef.current;
      if (panel) panel.scrollTo({ top: panel.scrollTop + block.getBoundingClientRect().top - panel.getBoundingClientRect().top - 16, behavior });
    }
  }, [area]);

  const toggleDrawing = () => {
    const next = !drawing;
    setDrawing(next);
    if (next) cancelArea();
    // On a phone the button may sit below the map: bring the map back before the finger looks for it.
    if (next && narrow) bringMap();
  };
  const toggleMode = () => setMode((current) => (current === 'causes' ? 'temperature' : 'causes'));

  // The file is built off the page; meanwhile its button says it is busy rather than the page freezing.
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const exportAs = async (format: ExportFormat) => {
    const name = `uzha-${detail.city.id}-cells`;
    setExporting(format);
    try {
      const text = await exportCells(detail, model.inside, format);
      if (format === 'csv') downloadText(`${name}.csv`, text, 'text/csv;charset=utf-8');
      else downloadText(`${name}.geojson`, text, 'application/geo+json');
    } finally {
      setExporting(null);
    }
  };
  // The map as the reader sees it, with a caption strip naming the city, the layer, its period and source.
  const [mapImage, setMapImage] = useState<'saving' | 'failed' | null>(null);
  const saveMapImage = async () => {
    const map = mapRef.current?.map();
    if (!map) return;
    setMapImage('saving');
    const period = periodText((shownLayer === 'night' ? night?.period : detail.period.label) ?? '', locale);
    const key = mapImageKey(shownLayer, shownLayer === 'lst' ? temperatureScale(model.levels) : (overlay?.scale ?? null), locale);
    const image = await renderMapImage(map, mapCaption(cityName(detail.city, locale), shownLayer, period, locale), key, readTokens());
    if (image) downloadBlob(mapImageName(detail.city.id, shownLayer), image);
    setMapImage(image ? null : 'failed');
  };

  const basemapPlaces = useCallback(() => mapRef.current?.places() ?? [], []);
  const findPlace = (point: LonLat) => {
    mapRef.current?.flyTo(point);
    pick(point);
  };
  const openInCity = (id: string, point: LonLat | null) => onCity(id, sharedViewQuery({ place: point, threeD: false, ground: shownGround, locale }));
  const search = <PlaceSearch detail={detail} cities={cities} basemapPlaces={basemapPlaces} onPlace={findPlace} onCity={openInCity} />;
  const switchCity = (id: string) => onCity(id, sharedViewQuery({ place: null, threeD, ground: shownGround, locale }));
  const switcher = <CitySwitcher cities={cities} currentId={detail.city.id} onChange={switchCity} />;
  const season = new URLSearchParams(navigatedSearch).get('season') === 'winter' ? 'winter' : 'summer';
  const seasonSwitch = (
    <Segmented
      label={locale === 'ru' ? 'Сезон' : 'Season'}
      value={season}
      options={locale === 'ru'
        ? [{ value: 'summer' as const, label: 'Лето' }, { value: 'winter' as const, label: 'Зима' }]
        : [{ value: 'summer' as const, label: 'Summer' }, { value: 'winter' as const, label: 'Winter' }]}
      onChange={(next) => {
        const params = new URLSearchParams(navigatedSearch);
        if (next === 'summer') params.delete('season');
        else params.set('season', 'winter');
        const query = params.toString();
        navigate(`${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
      }}
    />
  );
  // On a phone it sits in the chip row on the map, elsewhere as a third cell under the zoom buttons.
  const threeDButton = (
    <button
      type="button"
      className={narrow ? 'pill pill--small' : 'map-3d'}
      data-tour="3d"
      aria-pressed={threeD}
      aria-label={threeD ? t.flat : t.threeD}
      title={threeD ? t.flatShort : t.threeDShort}
      onPointerEnter={() => mapRef.current?.prepareThreeD()}
      onFocus={() => mapRef.current?.prepareThreeD()}
      onClick={() => setThreeD(!threeD)}
    >
      3D
    </button>
  );
  const swipeButton = night && (
    <button
      type="button"
      className="pill pill--small"
      data-tour="swipe"
      aria-pressed={comparing}
      title={SWIPE_TEXTS[locale].compare}
      onClick={() => setSwipe(comparing ? null : SWIPE_START)}
    >
      {narrow ? SWIPE_TEXTS[locale].compareShort : SWIPE_TEXTS[locale].compare}
    </button>
  );
  // Pixels or isotherms, offered while the day surface is on the map, as the main layer or on top.
  const viewSwitch = (shownLayer === 'lst' || top === 'lst') && (
    <Segmented<SurfaceView>
      label={tx.viewLabel}
      value={analysis.view}
      options={[
        { value: 'pixels', label: tx.pixels },
        { value: 'isotherms', label: tx.isotherms },
      ]}
      onChange={(view) => choose({ view })}
    />
  );
  const beside = (swipeButton || viewSwitch) && (
    <>
      {swipeButton}
      {viewSwitch}
    </>
  );
  // Back to the button that opened it, so a keyboard reader is not left at the top of the page.
  const closeReport = () => {
    setReporting(false);
    requestAnimationFrame(() => reportButtonRef.current?.focus());
  };
  // Both labels share one grid cell, so the button keeps its width and the header does not reflow when it flips.
  const shareButton = (
    <button type="button" className="pill pill--small pill--swap" onClick={() => void share()} aria-live="polite">
      <span className={shared ? 'pill__label pill__label--off' : 'pill__label'}>{t.share}</span>
      <span className={shared ? 'pill__label' : 'pill__label pill__label--off'}>{t.copied}</span>
    </button>
  );
  const areaButton = (
    <button type="button" className="pill pill--small" data-tour="area" aria-pressed={areaDraft !== null} aria-label={ta.toolLabel} onClick={toggleArea}>
      {areaDraft !== null ? ta.toolOn : ta.tool}
    </button>
  );
  const touch = narrow || isTouch();
  const corners = areaDraft?.length ?? 0;
  const areaBar = areaDraft !== null && (
    <div className="map-draw" role="toolbar" aria-label={draftFor === 'reference' ? tx.drawingReference : ta.drawBar}>
      <p className="map-draw__status" role="status">
        {areaNote ? ta.problem[areaNote] : corners === 0 ? (draftFor === 'reference' ? tx.referenceStart(touch) : ta.start(touch)) : ta.more(corners, touch)}
      </p>
      <span className="map-draw__buttons">
        <button type="button" className="pill pill--small pill--ink" onClick={closeArea} disabled={corners < 3}>
          {ta.finish}
        </button>
        <button type="button" className="pill pill--small" onClick={undoCorner} disabled={corners === 0}>
          {ta.undo}
        </button>
        <button type="button" className="pill pill--small" onClick={cancelArea}>
          {ta.cancel}
        </button>
      </span>
    </div>
  );
  const reportButton = (
    <button ref={reportButtonRef} type="button" className="pill pill--small" data-tour="report" onClick={() => setReporting(true)}>
      {t.report}
    </button>
  );
  // One row: the city on the left, sharing on the right. Back to the whole city gets a row of its own, at the left,
  // above the place's name, rather than wrapping in under the others. On a phone the city is on the map's row, and
  // sharing and the report stay here, where the row of map controls does not hide them past the screen's edge.
  const header = (
    <>
      {!narrow && switcher}
      {seasonSwitch}
      <span className="panel__links">
        {shareButton}
        {reportButton}
      </span>
      {search}
      {picked && (
        <span className="panel__back">
          <button type="button" className="pill pill--small" onClick={() => setPicked(null)}>
            {t.wholeCity}
          </button>
        </span>
      )}
    </>
  );
  const footer = (
    <div className="panel__foot">
      {!picked && detail.city.weather && <WeatherSummary weather={detail.city.weather} />}
      <p className="panel__export">
        <span>{t.exportAll(cityName(detail.city, locale))}</span>
        <span className="panel__export-buttons">
          <button type="button" className="pill pill--small" aria-busy={exporting === 'csv'} disabled={exporting !== null} onClick={() => void exportAs('csv')}>
            CSV
          </button>
          <button type="button" className="pill pill--small" aria-busy={exporting === 'geojson'} disabled={exporting !== null} onClick={() => void exportAs('geojson')}>
            GeoJSON
          </button>
        </span>
      </p>
      <p className="panel__export">
        <span role="status">{mapImage === 'failed' ? t.mapImageFailed : t.mapImage}</span>
        <span className="panel__export-buttons">
          <button type="button" className="pill pill--small" aria-label={t.mapImageButton} title={t.mapImageButton} disabled={mapImage === 'saving'} onClick={() => void saveMapImage()}>
            PNG
          </button>
        </span>
      </p>
      <p className="panel__sources">
        {sourcesLine(detail, locale)}{' '}
        <Link className="text-link" data-tour="method" href={methodHref(detail.city.id)}>
          {t.howCalculated}
        </Link>
      </p>
    </div>
  );

  return (
    <main className="tool">
      <div className="tool__map" ref={mapFrameRef}>
        <CityMap
          ref={mapRef}
          model={model}
          view={VIEW}
          padding={padding}
          transect={transect}
          onTransectChange={setTransect}
          drawing={drawing}
          onDrawingEnd={() => setDrawing(false)}
          area={area}
          reference={area ? analysis.reference : null}
          top={topLayer}
          areaDraft={areaDraft}
          onAreaCorner={addCorner}
          onAreaClose={closeArea}
          place={picked?.point ?? null}
          onPick={pick}
          probe={probe?.point ?? null}
          found={NO_FOUND}
          mode={mode}
          people={people}
          threeD={threeD}
          ground={shownGround}
          cover={cover}
          photo={photo}
          marks={planMarks ?? undefined}
          overlay={mapOverlay}
          scanning={scanning}
          scanProgress={scanProgress}
          nextPixels={shownLayer === 'lst' ? nextPixels : null}
          overlayOpacity={opacity}
          describe={describe}
          onIdle={refineName}
        >
          {narrow && (
            <MapBar label={t.mapToolbar} moreLabel={t.mapToolbarMore}>
              {switcher}
              {seasonSwitch}
              <LayerMenu menu={menu} layer={shownLayer} status={layerStatus} onChange={chooseLayer} compact top={chosenTop} onTop={chooseTop} />
              {swipeButton}
              {viewSwitch}
              <button type="button" className="pill pill--small" aria-pressed={drawing} onClick={toggleDrawing}>
                {drawing ? t.drawing : t.section}
              </button>
              {areaButton}
              <button type="button" className="pill pill--small" data-tour="causes" aria-pressed={mode === 'causes'} onClick={toggleMode}>
                {t.causes}
              </button>
              {hasPeople && (
                <button type="button" className="pill pill--small" data-tour="people" aria-pressed={people} onClick={() => setPeople(!people)}>
                  {t.people}
                </button>
              )}
              {threeDButton}
              <GroundSwitch ground={shownGround} onChange={chooseGround} hasCover={cover !== null} compact />
            </MapBar>
          )}
          {!narrow && threeDButton}
          {!narrow && <GroundSwitch ground={shownGround} onChange={chooseGround} hasCover={cover !== null} compact={false} />}
          {!narrow && <LayerMenu menu={menu} layer={shownLayer} status={layerStatus} onChange={chooseLayer} compact={false} beside={beside} top={chosenTop} onTop={chooseTop} />}
          {comparing && night && <DayNightSwipe getMap={mainMap} model={model} night={night} ground={shownGround} at={swipe} onMove={setSwipe} />}
          {comparing && night && <SwipeKeys model={model} night={night} hour={detail.energy?.localHour ?? 11} />}
          {/* On a wide screen the keys sit on the map, next to what they explain, and the map never changes size. On a phone
              only the layer's key does: the others go under the section. */}
          {!comparing && (keyLayer !== 'lst' || keyTop || pixelsOf(keyLayer) || planMarks || (shownGround === 'cover' && cover) || (!narrow && (mode === 'causes' || people))) && (
            <div className="map-legend">
              <MarksKey plan={planMarks?.length ?? 0} words={t.marksKey} />
              {(pixelsOf(keyLayer) || keyTop === 'lst') && <p className="layer-key__note layer-key__pixels">{analysis.view === 'pixels' ? tx.pixelsNote : tx.isothermsNote}</p>}
              {keyLayer !== 'lst' && (
                <LayerKey
                  key={keyLayer}
                  layer={keyLayer}
                  overlay={mapOverlay}
                  physics={physics}
                  hour={detail.energy?.localHour ?? 11}
                  period={keyLayer === 'pass' && pass ? sceneDay(pass.time, locale) : periodText((keyLayer === 'night' ? night?.period : detail.period.label) ?? '', locale)}
                  opacity={opacity}
                  onOpacity={setOpacity}
                  chooser={keyLayer === 'pass' && passes && pass ? <PassPicker passes={passes} index={shownPass} onPick={setPassIndex} /> : undefined}
                />
              )}
              {keyTop && (
                <LayerKey
                  layer={keyTop}
                  overlay={topLayer?.overlay ?? null}
                  physics={physics}
                  hour={detail.energy?.localHour ?? 11}
                  period={periodText((keyTop === 'night' ? night?.period : detail.period.label) ?? '', locale)}
                  opacity={topOpacity}
                  onOpacity={setTopOpacity}
                  lines={topLines}
                  extra={
                    <>
                      {topLines && <p className="layer-key__note">{tx.topLines}</p>}
                      <p className="layer-key__actions">
                        <span className="layer-key__unit">{tx.onTop}</span>
                        <button type="button" className="pill pill--small" aria-label={tx.swapLabel} onClick={swapLayers}>
                          {tx.swap}
                        </button>
                        <button type="button" className="pill pill--small" aria-label={tx.removeLabel} onClick={() => chooseTop(null)}>
                          {tx.remove}
                        </button>
                      </p>
                    </>
                  }
                />
              )}
              {!narrow && mode === 'causes' && <CauseKey model={model} />}
              {!narrow && people && <PeopleKey model={model} />}
              {shownGround === 'cover' && cover && <CoverKey cover={cover} />}
            </div>
          )}
          {areaBar}
          <MapHint touch={touch} />
        </CityMap>
        {/* Until the heat is on the map: the outline and what is happening; then it fades, and the heat comes through. */}
        <MapVeil outline={model.outline} progress={DRAWING} gone={mapDrawn} />
      </div>
      <div className="tool__section">
        <Section
          model={model}
          profile={profile}
          isDefault={transect === model.defaultTransect}
          drawing={drawing}
          mode={mode}
          onDraw={toggleDrawing}
          onReset={() => setTransect(model.defaultTransect)}
          onModeChange={setMode}
          people={hasPeople ? people : undefined}
          onPeopleChange={setPeople}
          onProbe={setProbe}
          keys={narrow}
          onPick={(sample) => pick(sample.point)}
          tools={!narrow && areaButton}
        />
      </div>
      <aside ref={panelRef} className="tool__panel" aria-label={t.panel}>
        <Panel
          model={model}
          content={content}
          header={header}
          area={
            area && (
              <div ref={areaRef}>
                <AreaStats
                  model={model}
                  area={area}
                  measure={measure}
                  onClear={clearArea}
                  stat={analysis.stat}
                  onStat={setStat}
                  reference={analysis.reference}
                  onDrawReference={() => startDraft('reference')}
                  onClearReference={() => choose({ reference: null })}
                />
              </div>
            )
          }
          footer={footer}
          onPick={pick}
          onPlan={showPlan}
          planOpen={planMarks !== null || (!narrow && !planClosed)}
          analysis={panelAnalysis}
        />
      </aside>
      {reporting && <Report model={model} cities={cities} transect={transect} place={picked ? content : null} onClose={closeReport} />}
    </main>
  );
}

/** What the letters and numbers on the map are: the section's ends, and the plan's places when it is open. */
function MarksKey({ plan, words }: { plan: number; words: { section: string; plan: string } }) {
  return (
    <p className="marks-key">
      <span className="marks-key__item">
        <span className="marks-key__glyph marks-key__glyph--end" aria-hidden="true">A</span>
        <span className="marks-key__glyph marks-key__glyph--end" aria-hidden="true">B</span>
        {words.section}
      </span>
      {plan > 0 && (
        <span className="marks-key__item">
          <span className="marks-key__glyph marks-key__glyph--plan" aria-hidden="true">{plan > 1 ? `1–${plan}` : '1'}</span>
          {words.plan}
        </span>
      )}
    </p>
  );
}

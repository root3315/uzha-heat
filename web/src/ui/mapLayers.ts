import { useEffect, useState } from 'react';
import type { GroundImage, LandCover } from '../data/landcover';
import { loadLandCover, loadNight, loadPasses, loadPhoto } from '../data/load';
import type { CityPasses } from '../data/passes';
import type { NightGrid } from '../data/night';
import type { CityModel } from '../domain/cityModel';
import { outsideOf } from '../domain/isotherms';
import { cellContours, LAYER_SPECS, nightPixels, passPixels, surfacePixels, surfaceScale, type ContourOverlay, type MapLayer, type MapOverlay, type PixelOverlay } from '../domain/layers';
import type { PhysicsCells } from '../domain/physicsLayers';
import type { LayerReply, LayerRequest } from './layer.worker';

/** Past this the worker is taken as lost and the page draws the layer itself. */
const LAYER_TIMEOUT_MS = 20_000;

let worker: Worker | null | undefined;
let nextRequest = 0;

function layerWorker(): Worker | null {
  if (worker === undefined) {
    try {
      worker = typeof Worker === 'undefined' ? null : new Worker(new URL('./layer.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      worker = null;
    }
  }
  return worker;
}

/** The contours from the worker; null when there is none to ask or it failed, and the page computes them itself. */
function contoursInWorker(model: CityModel, values: number[], layer: MapLayer): Promise<MapOverlay | null> {
  const target = layerWorker();
  if (!target) return Promise.resolve(null);
  const id = ++nextRequest;
  return new Promise((resolve) => {
    const done = (overlay: MapOverlay | null) => {
      clearTimeout(timer);
      target.removeEventListener('message', onMessage);
      target.removeEventListener('error', onError);
      target.removeEventListener('messageerror', onError);
      resolve(overlay);
    };
    const onMessage = ({ data }: MessageEvent<LayerReply>) => {
      if (data.id === id) done('overlay' in data ? data.overlay : null);
    };
    const onError = () => {
      target.terminate();
      worker = null;
      done(null);
    };
    const timer = setTimeout(() => {
      target.terminate();
      if (worker === target) worker = undefined;
      done(null);
    }, LAYER_TIMEOUT_MS);
    target.addEventListener('message', onMessage);
    target.addEventListener('error', onError);
    target.addEventListener('messageerror', onError);
    const request: LayerRequest = { id, grid: model.grid, values, layer };
    target.postMessage(request);
  });
}

/** One drawing per city and layer for the whole page: switching back to a layer is instant. */
const overlays = new WeakMap<CityModel, Map<MapLayer, Promise<MapOverlay | null>>>();

/** The values per cell a layer is drawn from; null when they are not in (yet), or the layer is not drawn from cells. */
function cellValues(model: CityModel, layer: MapLayer, physics: PhysicsCells | null): number[] | null {
  const { field, source } = LAYER_SPECS[layer];
  if (field) return physics ? Array.from(physics[field]) : null;
  if (source === 'energy') return model.detail.cells.energy?.[layer as 'h' | 'le' | 'g'] ?? null;
  return null;
}

function overlayOf(model: CityModel, layer: MapLayer, night: NightGrid | null, physics: PhysicsCells | null): Promise<MapOverlay | null> {
  const values = layer === 'night' ? null : cellValues(model, layer, physics);
  // Not kept while its data is missing: the night file or the physics may come in a moment later.
  if (layer === 'night' ? !night : !values) return Promise.resolve(null);
  const byLayer = overlays.get(model) ?? new Map<MapLayer, Promise<MapOverlay | null>>();
  overlays.set(model, byLayer);
  let pending = byLayer.get(layer);
  if (!pending) {
    const drawn: Promise<MapOverlay | null> =
      night && layer === 'night'
        ? Promise.resolve(nightPixels(night))
        : contoursInWorker(model, values ?? [], layer).then((overlay) => overlay ?? cellContours(model.grid, values ?? [], layer));
    // A layer that fails to draw shows the temperature instead, and is tried again next time rather than kept failed.
    pending = drawn.catch(() => {
      byLayer.delete(layer);
      return null;
    });
    byLayer.set(layer, pending);
  }
  return pending;
}

/** The city's night grid, null while it loads or when the city has none. */
export function useNight(cityId: string): NightGrid | null {
  const [night, setNight] = useState<{ id: string; grid: NightGrid | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadNight(cityId).then((grid) => !cancelled && setNight({ id: cityId, grid }));
    return () => {
      cancelled = true;
    };
  }, [cityId]);
  return night?.id === cityId ? night.grid : null;
}

/** A city's file once it is in; null before, and for a city without one. */
function useCityFile<T>(cityId: string, load: (id: string) => Promise<T | null>): T | null {
  const [file, setFile] = useState<{ id: string; value: T | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void load(cityId).then((value) => !cancelled && setFile({ id: cityId, value }));
    return () => {
      cancelled = true;
    };
  }, [cityId, load]);
  return file?.id === cityId ? file.value : null;
}

export const useLandCover = (cityId: string): LandCover | null => useCityFile(cityId, loadLandCover);

/** The city's recent Landsat passes, null while they load and for a city without them. */
export function usePasses(cityId: string, cellCount: number): CityPasses | null {
  const [passes, setPasses] = useState<{ id: string; file: CityPasses | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadPasses(cityId, cellCount).then((file) => !cancelled && setPasses({ id: cityId, file }));
    return () => {
      cancelled = true;
    };
  }, [cityId, cellCount]);
  return passes?.id === cityId ? passes.file : null;
}

const passPixelsByFile = new WeakMap<CityPasses, Map<number, PixelOverlay>>();

/** One pass cell by cell, made once per pass: going back to a month is instant. */
export function passPixelsOf(model: CityModel, passes: CityPasses, index: number): PixelOverlay | null {
  const pass = passes.passes[index];
  if (!pass) return null;
  const byIndex = passPixelsByFile.get(passes) ?? new Map<number, PixelOverlay>();
  passPixelsByFile.set(passes, byIndex);
  let pixels = byIndex.get(index);
  if (!pixels) {
    pixels = passPixels(model.detail, pass.values);
    byIndex.set(index, pixels);
  }
  return pixels;
}
export const usePhoto = (cityId: string): GroundImage | null => useCityFile(cityId, loadPhoto);

/** What the map draws for the chosen layer, and whether it is still being drawn (null meanwhile, and for the temperature). */
export function useOverlayDrawing(
  model: CityModel,
  layer: MapLayer,
  night: NightGrid | null,
  physics: PhysicsCells | null,
): { overlay: MapOverlay | null; drawing: boolean } {
  const [state, setState] = useState<{ model: CityModel; layer: MapLayer; physics: PhysicsCells | null; overlay: MapOverlay | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void overlayOf(model, layer, night, physics).then((overlay) => !cancelled && setState({ model, layer, physics, overlay }));
    return () => {
      cancelled = true;
    };
  }, [model, layer, night, physics]);
  const current = state?.model === model && state.layer === layer;
  // A physics layer asked for again once the solve is in is still being drawn, though the empty answer before it is kept.
  const drawing = !current || (state.overlay === null && state.physics !== physics);
  return { overlay: current ? state.overlay : null, drawing };
}

const pixelsByModel = new WeakMap<CityModel, PixelOverlay>();
const contoursByModel = new WeakMap<CityModel, ContourOverlay>();

/** The day surface cell by cell, made once per city: some 20 000 squares, a few milliseconds. */
export function surfacePixelsOf(model: CityModel): PixelOverlay {
  let pixels = pixelsByModel.get(model);
  if (!pixels) {
    pixels = surfacePixels(model.detail, model.levels);
    pixelsByModel.set(model, pixels);
  }
  return pixels;
}

/** The day surface's own isotherms as an overlay, for when it is the layer on top of another. */
export function surfaceContoursOf(model: CityModel): ContourOverlay {
  let contours = contoursByModel.get(model);
  if (!contours) {
    const scale = surfaceScale(model.levels);
    const { isotherms } = model;
    contours = {
      kind: 'contours',
      layer: 'lst',
      scale,
      bands: { type: 'FeatureCollection', features: isotherms.bands.features.map((band) => ({ ...band, properties: { k: band.properties.k, c: band.properties.k } })) },
      lines: isotherms.lines,
      anchors: isotherms.anchors,
      gaps: outsideOf(isotherms.coverage),
    };
    contoursByModel.set(model, contours);
  }
  return contours;
}

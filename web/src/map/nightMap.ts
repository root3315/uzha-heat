import { Map as MapLibreMap, type LayerSpecification, type StyleSpecification } from 'maplibre-gl';
import type { FeatureCollection, Polygon } from 'geojson';
import type { CityModel } from '../domain/cityModel';
import type { OverlayClass } from '../domain/layers';
import { buildStyle, GROUND_HEAT, GROUND_NO_DATA, LAYER, MAP_LINES, SOURCE, stepOpacity, type Ground } from './style';
import { readTokens, type MapTokens } from './tokens';

/** What the night side of the swipe draws: the ground, the masks, the MODIS pixels, the drawn map's lines, the outline. */
const NIGHT_SIDE_LAYERS = new Set<string>(['ground', LAYER.satellite, 'outside-data', 'outside-city', LAYER.night, ...MAP_LINES, 'outline']);

/**
 * The night layer as the swipe draws it: shown, and without edges. The sinusoidal pixels come out as slanted
 * quadrilaterals, and their hairlines and antialiased seams read as hatching across half the map.
 */
function nightSideLayer(layer: LayerSpecification): LayerSpecification {
  if (layer.type !== 'fill') return layer;
  const paint = { ...layer.paint, 'fill-antialias': false };
  delete paint['fill-outline-color'];
  return { ...layer, layout: { visibility: 'visible' }, paint };
}

/**
 * The working map's style cut down to the night: no temperature bands, marks or buildings, and only their sources.
 * The MODIS pixels go under the masks, so the night is clipped to the city line and the data as the day is.
 */
function nightStyle(model: CityModel, tokens: MapTokens, pixels: FeatureCollection<Polygon, OverlayClass>): StyleSpecification {
  const full = buildStyle(model, tokens);
  const kept = full.layers.filter((layer) => NIGHT_SIDE_LAYERS.has(layer.id));
  const night = kept.filter((layer) => layer.id === LAYER.night).map(nightSideLayer);
  // The day side's masks follow right after: outside the data, then outside the city line.
  const layers = kept.flatMap((layer) => (layer.id === LAYER.night ? [] : layer.id === 'outside-data' ? [...night, layer] : [layer]));
  const used = new Set(layers.map((layer) => ('source' in layer ? layer.source : null)));
  const sources = Object.fromEntries(Object.entries(full.sources).filter(([id]) => used.has(id)));
  sources[SOURCE.night] = { type: 'geojson', data: pixels };
  return { ...full, sources, layers };
}

export interface NightMap {
  /** Shows the same ground as the day side; the land cover has no night counterpart, so the drawn map stands in. */
  setGround(ground: Ground): void;
  remove(): void;
}

/**
 * A second, passive map in `container` that draws the night and follows every move of `main`, for the swipe. It takes
 * no input: the reader pans and zooms the working map underneath. One WebGL context more, torn down by `remove`.
 */
export function openNightMap(main: MapLibreMap, container: HTMLElement, model: CityModel, pixels: FeatureCollection<Polygon, OverlayClass>): NightMap {
  const tokens = readTokens();
  const night = new MapLibreMap({
    container,
    style: nightStyle(model, tokens, pixels),
    center: main.getCenter(),
    zoom: main.getZoom(),
    bearing: main.getBearing(),
    pitch: main.getPitch(),
    interactive: false,
    attributionControl: false,
    fadeDuration: 0,
    maxZoom: main.getMaxZoom(),
    minZoom: main.getMinZoom(),
  });
  const follow = () => night.jumpTo({ center: main.getCenter(), zoom: main.getZoom(), bearing: main.getBearing(), pitch: main.getPitch(), padding: main.getPadding() });
  const resize = () => {
    night.resize();
    follow();
  };
  follow();
  main.on('move', follow);
  main.on('resize', resize);

  let ground: Ground = 'map';
  const applyGround = () => {
    const shown: Ground = ground === 'cover' ? 'map' : ground;
    const show = (id: string, on: boolean) => night.getLayer(id) && night.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    show(LAYER.satellite, shown === 'satellite');
    MAP_LINES.forEach((id) => show(id, shown === 'map'));
    night.setPaintProperty('outside-data', 'fill-opacity', GROUND_NO_DATA[shown]);
    night.setPaintProperty(LAYER.night, 'fill-opacity', stepOpacity(tokens, GROUND_HEAT[shown]));
  };
  return {
    setGround(next) {
      ground = next;
      if (night.getLayer(LAYER.night)) applyGround();
      else night.once('load', applyGround);
    },
    remove() {
      main.off('move', follow);
      main.off('resize', resize);
      night.remove();
    },
  };
}

import type { Map as MapLibreMap, VectorTileSource } from 'maplibre-gl';
import type { LonLat } from '../domain/transect';
import { BUILDING_OPACITY, Rise, buildingMotion, easeInCubic, easeOutCubic, tilesAround, tileUrl, type BuildingMotion } from './buildingRise';
import { LAYER, SOURCE } from './style';

type BuildingsMap = Pick<MapLibreMap, 'setFeatureState' | 'setPaintProperty' | 'setLayoutProperty' | 'getLayer' | 'getSource'>;
type Clock = ConstructorParameters<typeof Rise>[1];

const BASEMAP_BUILDING = { source: SOURCE.basemap, sourceLayer: 'building' };
const LAYERS = [LAYER.buildings, LAYER.buildingsFile];
const EMPTY = { type: 'FeatureCollection' as const, features: [] };

/**
 * The 3D buildings of one map: which are coloured, how far they have risen, which layer shows them. A building is drawn
 * only once it has its temperature class: until then it has no rise and lies flat, and the layers stay transparent until
 * the first coloured buildings are in. Then they all rise together while the camera tilts, and sink when 3D is left.
 */
export class ThreeDBuildings {
  /** Basemap buildings with a class, by id: never coloured twice. */
  private readonly coloured = new Set<string | number>();
  /** Buildings from the city's file in the source, ids 0 to fileCount − 1, all classed as read. */
  private fileCount = 0;
  private fromFile = false;
  /** In 3D, or still sinking out of it. */
  private shown = false;
  /** 3D was switched on and the buildings have not risen yet. */
  private waiting = false;
  private hideTimer = 0;
  private readonly rise: Rise;

  constructor(
    private readonly map: BuildingsMap,
    private readonly motion: () => BuildingMotion = () => buildingMotion(false),
    clock?: Clock,
  ) {
    this.rise = new Rise((r) => this.raise(r), clock);
  }

  /** True from switching 3D on until the buildings start to rise: new tiles are coloured at once, not in a batch. */
  get entering(): boolean {
    return this.waiting;
  }

  /** True while the buildings from the city's file are the ones shown. */
  get showsFile(): boolean {
    return this.fromFile;
  }

  /** Whether a basemap building already has its class. */
  has(id: string | number): boolean {
    return this.coloured.has(id);
  }

  /** Gives a basemap building its class `k` (−1: no reading) and the current rise, so it is drawn from now on. */
  colour(id: string | number, k: number): void {
    this.coloured.add(id);
    this.map.setFeatureState({ ...BASEMAP_BUILDING, id }, { k, r: this.rise.value });
  }

  /** `count` buildings from the file are now in its source: they take the current rise. */
  fileData(count: number): void {
    this.fileCount = count;
    if (this.fromFile) this.raiseFile(this.rise.value);
  }

  /** Shows the buildings from the file instead of the basemap's, or back. */
  useFile(on: boolean): void {
    this.fromFile = on;
    if (on) this.raiseFile(this.rise.value);
    if (this.shown) this.showLayers();
  }

  /** 3D on: the layers are shown but transparent, and wait for coloured buildings to rise. */
  enter(): void {
    window.clearTimeout(this.hideTimer);
    const fresh = !this.shown;
    this.shown = true;
    this.waiting = true;
    if (fresh) {
      this.rise.set(0);
      this.fade(0, 0);
    }
    this.showLayers();
    if (this.coloured.size > 0 || (this.fromFile && this.fileCount > 0)) this.start();
  }

  /** Coloured buildings are in: raise them all, from wherever they are. Does nothing unless 3D is coming in. */
  start(): void {
    if (!this.waiting) return;
    this.waiting = false;
    const { riseMs, fadeMs } = this.motion();
    this.fade(BUILDING_OPACITY, fadeMs);
    this.rise.to(1, riseMs, easeOutCubic);
  }

  /** 3D off: the buildings sink, or with reduced motion fade, and then the layers go. */
  leave(): void {
    if (!this.shown) return;
    this.waiting = false;
    const { sinkMs, fadeMs } = this.motion();
    window.clearTimeout(this.hideTimer);
    if (sinkMs > 0) {
      this.rise.to(0, sinkMs, easeInCubic, () => this.hide());
      return;
    }
    this.rise.stop();
    this.fade(0, fadeMs);
    this.hideTimer = window.setTimeout(() => this.hide(), fadeMs);
  }

  /** The map is going away: nothing more may touch it. */
  dispose(): void {
    this.rise.stop();
    window.clearTimeout(this.hideTimer);
  }

  private hide(): void {
    this.shown = false;
    this.rise.set(0);
    this.fade(0, 0);
    for (const id of LAYERS) if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', 'none');
    // The file's buildings are read again for the next 3D view; the basemap's keep their classes.
    (this.map.getSource(SOURCE.buildings) as { setData?: (data: typeof EMPTY) => void } | undefined)?.setData?.(EMPTY);
    this.fileCount = 0;
    this.fromFile = false;
  }

  private showLayers(): void {
    if (!this.map.getLayer(LAYER.buildings)) return;
    this.map.setLayoutProperty(LAYER.buildings, 'visibility', this.fromFile ? 'none' : 'visible');
    this.map.setLayoutProperty(LAYER.buildingsFile, 'visibility', this.fromFile ? 'visible' : 'none');
  }

  private fade(opacity: number, duration: number): void {
    for (const id of LAYERS) {
      if (!this.map.getLayer(id)) continue;
      this.map.setPaintProperty(id, 'fill-extrusion-opacity-transition', { duration, delay: 0 });
      this.map.setPaintProperty(id, 'fill-extrusion-opacity', opacity);
    }
  }

  private raise(r: number): void {
    for (const id of this.coloured) this.map.setFeatureState({ ...BASEMAP_BUILDING, id }, { r });
    if (this.fromFile) this.raiseFile(r);
  }

  private raiseFile(r: number): void {
    for (let id = 0; id < this.fileCount; id++) this.map.setFeatureState({ source: SOURCE.buildings, id }, { r });
  }
}

/** Tiles around the centre of a 3D view at its zoom: the ones carrying its buildings. */
const PREFETCH_RADIUS_TILES = 1.2;
const prefetched = new Set<string>();

/**
 * Asks for the basemap tiles of a view before the camera is there, so the browser has them cached when the map wants
 * them: the buildings come only in tiles from zoom 13, which the camera reaches at the end of its flight.
 */
export function prefetchBasemap(map: MapLibreMap, view: { center: LonLat; zoom: number }): void {
  const template = (map.getSource(SOURCE.basemap) as VectorTileSource | undefined)?.tiles?.[0];
  if (!template) return;
  for (const tile of tilesAround(view.center, Math.floor(view.zoom), PREFETCH_RADIUS_TILES)) {
    const url = tileUrl(template, tile);
    if (prefetched.has(url)) continue;
    prefetched.add(url);
    // Same request as the map's own, so it is served from the cache; a failure is the map's to see.
    fetch(url, { credentials: 'same-origin' })
      .then((response) => response.arrayBuffer())
      .catch(() => prefetched.delete(url));
  }
}

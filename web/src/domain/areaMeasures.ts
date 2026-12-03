/**
 * "Try a measure here": one of the six city-wide scenarios of physics.json (pipeline/uzha/seb/scenarios.py) applied
 * only to the cells of a drawn area, solved by the browser port of the energy balance with the same weather and
 * fitted parameters (app-spec 11.1 step 2, Eq. 54–56).
 *
 * Three changes, as the pipeline states them: on the treated surfaces (the patches that changed, area-weighted, the
 * new tile against the old one), over the area (the mean change of its cells' temperature) and over the city (the
 * area's summed change over every cell inside the city outline: the model has no exchange between cells, so a cell
 * outside the area does not change). Cells whose balance does not close, before or after, are left out.
 */
import type { SebCity } from '../data/seb';
import { canopyTaken, coolPavements, coolRoofs, greenRoofs, permeable, trees, wasteHeat } from './seb/scenarios';
import { solveCell } from './seb/solve';
import { IMPERVIOUS, TILE, TILES, type CellInputs, type CellState, type TileName } from './seb/types';
import { cellClosed, surfaceCell, type SurfaceCell } from './surfaces';

export const MEASURE_IDS = ['cool_roofs', 'cool_pavements', 'green_roofs', 'permeable', 'trees', 'waste_heat'] as const;
export type MeasureId = (typeof MEASURE_IDS)[number];

export const isMeasureId = (id: string): id is MeasureId => (MEASURE_IDS as readonly string[]).includes(id);

/** A scenario's settings as physics.json has them (null = left as observed). */
export type MeasureSettings = Readonly<Record<string, unknown>>;

/** The one setting the reader moves: an albedo the surfaces reach, or a share. */
export interface MeasureDial {
  key: string;
  kind: 'albedo' | 'share';
  /** The far end of the slider. */
  to: number;
  step: number;
  /** For an albedo: the tile whose albedo the area has now (the near end of the slider). */
  tile?: TileName;
}

export const MEASURE_DIALS: Readonly<Record<MeasureId, MeasureDial>> = {
  // A fresh white coating is near 0.8; aged ones settle around 0.55.
  cool_roofs: { key: 'albedo', kind: 'albedo', to: 0.8, step: 0.01, tile: 'roof' },
  // Light concrete and the brightest road coatings.
  cool_pavements: { key: 'albedo', kind: 'albedo', to: 0.5, step: 0.01, tile: 'road' },
  green_roofs: { key: 'share', kind: 'share', to: 1, step: 0.05 },
  permeable: { key: 'share', kind: 'share', to: 1, step: 0.05 },
  // A third of the ground under new crowns is already a dense planting.
  trees: { key: 'share', kind: 'share', to: 0.3, step: 0.01 },
  // Halving and more is what district cooling and electric transport would need together.
  waste_heat: { key: 'reduction', kind: 'share', to: 0.8, step: 0.05 },
};

/** The pipeline's settings (pipeline/seb_check.py), for a physics.json without them. */
export const DEFAULT_SETTINGS: Readonly<Record<MeasureId, MeasureSettings>> = {
  cool_roofs: { albedo: 0.55, emissivity: null },
  cool_pavements: { albedo: 0.3, emissivity: null, tiles: ['road'] },
  green_roofs: { share: 0.5, irrigated: true, soil_moisture: null },
  permeable: { share: 0.5, to: 'grass', soil_moisture: null },
  trees: { share: 0.1, source: ['paved', 'bare'], irrigated: false },
  waste_heat: { reduction: 0.3 },
};

const num = (settings: MeasureSettings, key: string): number | undefined => {
  const value = settings[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};
const isTile = (value: unknown): value is TileName => typeof value === 'string' && (TILES as readonly string[]).includes(value);
const tilesOf = (settings: MeasureSettings, key: string, fallback: readonly TileName[]): TileName[] => {
  const value = settings[key];
  return Array.isArray(value) && value.length > 0 && value.every(isTile) ? value : [...fallback];
};

/** A share of the cell that was tile `before` and is tile `after` now (the same tile for a property change). */
export interface Patch {
  area: number;
  before: TileName;
  after: TileName;
}

export interface TreatedCell {
  inputs: CellInputs;
  /** Empty when the measure does not touch the cell. */
  patches: Patch[];
}

const share = (inputs: CellInputs, tile: TileName) => inputs.fraction[TILE[tile]] ?? 0;
const untouched = (inputs: CellInputs): TreatedCell => ({ inputs, patches: [] });

/** The cell with the measure applied, and the patches it treats; the same eligibility as the pipeline. */
export function applyMeasure(id: MeasureId, settings: MeasureSettings, inputs: CellInputs): TreatedCell {
  const defaults = DEFAULT_SETTINGS[id];
  const value = (key: string) => num(settings, key) ?? (num(defaults, key) as number);
  switch (id) {
    case 'cool_roofs': {
      const roof = share(inputs, 'roof');
      if (!(roof > 0)) return untouched(inputs);
      // A coating never darkens a roof that is already brighter.
      const albedo = Math.max(value('albedo'), inputs.albedo[TILE.roof] ?? 0);
      return { inputs: coolRoofs(inputs, albedo, num(settings, 'emissivity')), patches: [{ area: roof, before: 'roof', after: 'roof' }] };
    }
    case 'cool_pavements': {
      const present = tilesOf(settings, 'tiles', ['road']).filter((tile) => share(inputs, tile) > 0);
      const changed = present.reduce(
        (cell, tile) => coolPavements(cell, Math.max(value('albedo'), cell.albedo[TILE[tile]] ?? 0), num(settings, 'emissivity'), [tile]),
        inputs,
      );
      return { inputs: changed, patches: present.map((tile) => ({ area: share(inputs, tile), before: tile, after: tile })) };
    }
    case 'green_roofs': {
      const amount = value('share') * share(inputs, 'roof');
      if (!(amount > 0)) return untouched(inputs);
      const irrigated = settings.irrigated !== false;
      return {
        inputs: greenRoofs(inputs, value('share'), { irrigated, soilMoisture: num(settings, 'soil_moisture') }),
        patches: [{ area: amount, before: 'roof', after: 'grass' }],
      };
    }
    case 'permeable': {
      const to = settings.to === 'bare' ? 'bare' : 'grass';
      const amount = value('share') * share(inputs, 'paved');
      if (!(amount > 0)) return untouched(inputs);
      return { inputs: permeable(inputs, value('share'), to, num(settings, 'soil_moisture')), patches: [{ area: amount, before: 'paved', after: to }] };
    }
    case 'trees': {
      const source = tilesOf(settings, 'source', ['paved', 'bare']);
      const taken = canopyTaken(inputs, value('share'), source).filter((part) => part.amount > 0);
      if (taken.length === 0) return untouched(inputs);
      return {
        inputs: trees(inputs, value('share'), source, settings.irrigated === true),
        patches: taken.map(({ tile, amount }) => ({ area: amount, before: tile, after: 'tree' })),
      };
    }
    case 'waste_heat': {
      if (!(inputs.qf > 0) || !(value('reduction') > 0)) return untouched(inputs);
      return {
        inputs: wasteHeat(inputs, value('reduction')),
        patches: IMPERVIOUS.filter((tile) => share(inputs, tile) > 0).map((tile) => ({ area: share(inputs, tile), before: tile, after: tile })),
      };
    }
  }
}

/** One cell's change: NaN in `dt` when its balance did not close, before or after. */
export interface CellChangeResult {
  /** Change of the cell temperature, K. */
  dt: number;
  /** Share of the cell treated, 0–1. */
  treated: number;
  /** Σ patch area × change on the patch, K. */
  weighted: number;
}

/** The baseline solve of a cell, kept so that moving the slider solves only the changed cells once more. */
export type BaselineCache = Map<number, CellState | null>;

function baselineOf(seb: SebCity, cell: number, cache: BaselineCache): { place: SurfaceCell; state: CellState | null } | null {
  const place = surfaceCell(seb, cell);
  if (!place) return null;
  if (!cache.has(cell)) {
    const state = solveCell(place.inputs, place.forcing, place.params, { presentOnly: true });
    cache.set(cell, cellClosed(state, place.inputs) ? state : null);
  }
  return { place, state: cache.get(cell) ?? null };
}

const NOT_SOLVED: CellChangeResult = { dt: Number.NaN, treated: 0, weighted: 0 };

/** One cell before and after the measure, the baseline from the cache. */
export function measureCell(seb: SebCity, cell: number, id: MeasureId, settings: MeasureSettings, cache: BaselineCache): CellChangeResult {
  const base = baselineOf(seb, cell, cache);
  if (!base?.state) return NOT_SOLVED;
  const { place } = base;
  const treated = applyMeasure(id, settings, place.inputs);
  if (treated.patches.length === 0) return { dt: 0, treated: 0, weighted: 0 };
  const after = solveCell(treated.inputs, place.forcing, place.params, { presentOnly: true });
  if (!cellClosed(after, treated.inputs)) return NOT_SOLVED;
  let weighted = 0;
  let area = 0;
  for (const patch of treated.patches) {
    weighted += patch.area * ((after.tSurface[TILE[patch.after]] ?? Number.NaN) - (base.state.tSurface[TILE[patch.before]] ?? Number.NaN));
    area += patch.area;
  }
  return { dt: after.tCell - base.state.tCell, treated: area, weighted };
}

/** A running total over cells, so a long solve can be added up chunk by chunk. */
export interface MeasureTotals {
  /** Cells whose balance closed before and after. */
  solved: number;
  /** Of those, cells inside the city outline. */
  solvedInCity: number;
  sumDt: number;
  sumDtInCity: number;
  treated: number;
  weighted: number;
}

export const emptyTotals = (): MeasureTotals => ({ solved: 0, solvedInCity: 0, sumDt: 0, sumDtInCity: 0, treated: 0, weighted: 0 });

export function addCell(totals: MeasureTotals, change: CellChangeResult, inCity: boolean): void {
  if (!Number.isFinite(change.dt)) return;
  totals.solved += 1;
  totals.sumDt += change.dt;
  totals.treated += change.treated;
  totals.weighted += change.weighted;
  if (inCity) {
    totals.solvedInCity += 1;
    totals.sumDtInCity += change.dt;
  }
}

export interface MeasureSummary {
  /** Mean change on the treated surfaces, K; null when nothing in the area was treated. */
  treated: number | null;
  /** Mean change of the area's cells, K; NaN when no cell was solved. */
  area: number;
  /** The area's change spread over every cell of the city, K. */
  city: number;
  /** Share of the area's ground treated, 0–1. */
  treatedShare: number;
  /** The area's cells inside the city over the city's cells, 0–1. */
  cityShare: number;
  /** Cells solved, of the area's cells. */
  solved: number;
  cells: number;
}

/** The three changes from the totals; `cityCells` is the count of cells inside the city outline. */
export function summarise(totals: MeasureTotals, cells: number, cityCells: number): MeasureSummary {
  const { solved } = totals;
  return {
    treated: totals.treated > 0 ? totals.weighted / totals.treated : null,
    area: solved > 0 ? totals.sumDt / solved : Number.NaN,
    city: cityCells > 0 ? totals.sumDtInCity / cityCells : Number.NaN,
    treatedShare: solved > 0 ? totals.treated / solved : 0,
    cityShare: cityCells > 0 ? totals.solvedInCity / cityCells : 0,
    solved,
    cells,
  };
}

/** The measure over the given cells in one go (the worker does the same chunk by chunk). */
export function measureArea(
  seb: SebCity,
  cells: readonly number[],
  cityInside: (cell: number) => boolean,
  cityCells: number,
  id: MeasureId,
  settings: MeasureSettings,
  cache: BaselineCache = new Map(),
): MeasureSummary {
  const totals = emptyTotals();
  for (const cell of cells) addCell(totals, measureCell(seb, cell, id, settings, cache), cityInside(cell));
  return summarise(totals, cells.length, cityCells);
}

/** The settings with the reader's value of the dial; the rest as physics.json (or the pipeline) has them. */
export function withDial(id: MeasureId, fileSettings: MeasureSettings | undefined, value: number): MeasureSettings {
  return { ...DEFAULT_SETTINGS[id], ...(fileSettings ?? {}), [MEASURE_DIALS[id].key]: value };
}

/** The dial's value as physics.json sets it, clamped into the slider. */
export function dialDefault(id: MeasureId, fileSettings: MeasureSettings | undefined, from: number): number {
  const dial = MEASURE_DIALS[id];
  const value = num(fileSettings ?? {}, dial.key) ?? (num(DEFAULT_SETTINGS[id], dial.key) as number);
  return Math.min(dial.to, Math.max(from, value));
}

/**
 * The near end of the slider: for an albedo the mean the treated tile has now over the area's cells that have it
 * (rounded down to the step, and never above the physics.json value so that the default stays on the slider); 0 for
 * a share.
 */
export function dialFrom(id: MeasureId, seb: SebCity, cells: readonly number[], fileSettings: MeasureSettings | undefined): number {
  const dial = MEASURE_DIALS[id];
  if (dial.kind === 'share' || !dial.tile) return 0;
  let sum = 0;
  let count = 0;
  for (const cell of cells) {
    const place = surfaceCell(seb, cell);
    if (!place || !(share(place.inputs, dial.tile) > 0)) continue;
    const albedo = place.inputs.albedo[TILE[dial.tile]] ?? Number.NaN;
    if (Number.isFinite(albedo)) {
      sum += albedo;
      count += 1;
    }
  }
  const fallback = num(fileSettings ?? {}, dial.key) ?? (num(DEFAULT_SETTINGS[id], dial.key) as number);
  if (count === 0) return 0;
  const mean = Math.floor(sum / count / dial.step) * dial.step;
  return Math.min(Math.max(0, mean), fallback, dial.to);
}

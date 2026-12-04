/**
 * Recent Landsat passes over a city, the clearest of each month for a year, written by `python -m pipeline.passes --all`
 * as `passes-<id>.json`. Each pass is one morning's surface temperature on the city file's own cells, with how it
 * compares to the summer map. Optional: without it the map has no Passes layer.
 */
import { DataContractError, isNumber, isObject } from './parse';

export interface LandsatPass {
  /** UTC time of the scene, ISO. */
  time: string;
  platform: string;
  cloudPct: number;
  /** City mean of the pass, °C. */
  mean: number;
  /** Pearson r of the pass's cells with the summer map's; NaN when too few cells to say. */
  r: number;
  /** Of the summer's hottest cells, the share (%) among the pass's own hottest. */
  hotKept: number;
  /** Share (%) of the city's cells the pass saw. */
  cellsSeen: number;
  /** °C per cell in the city file's order; NaN where the pass did not see the cell. */
  values: Float32Array;
}

export interface CityPasses {
  product: string;
  /** The summer map's period, as in the city file (Russian). */
  summerPeriod: string;
  /** Share of the cells counted as the hottest, 0–1. */
  hotShare: number;
  /** Newest first. */
  passes: LandsatPass[];
}

export const PASSES_FORMAT = 'uzha-passes-1';

const numberOr = (value: unknown, fallback = Number.NaN): number => (isNumber(value) ? value : fallback);

function parsePass(value: unknown, cells: number, i: number): LandsatPass {
  if (!isObject(value) || typeof value.time !== 'string' || Number.isNaN(Date.parse(value.time))) throw new DataContractError(`passes[${i}].time must be an ISO time`);
  if (!Array.isArray(value.values) || value.values.length !== cells) throw new DataContractError(`passes[${i}].values must have ${cells} cells`);
  return {
    time: value.time,
    platform: typeof value.platform === 'string' ? value.platform : '',
    cloudPct: numberOr(value.cloudPct),
    mean: numberOr(value.mean),
    r: numberOr(value.r),
    hotKept: numberOr(value.hotKept),
    cellsSeen: numberOr(value.cellsSeen),
    values: Float32Array.from(value.values, (v) => (isNumber(v) ? v : Number.NaN)),
  };
}

/** The passes file, checked against the city's cell count; a pass that does not fit the city is an error. */
export function parsePasses(raw: unknown, cellCount: number): CityPasses {
  if (!isObject(raw) || raw.format !== PASSES_FORMAT) throw new DataContractError(`passes: format must be ${PASSES_FORMAT}`);
  if (raw.cells !== cellCount) throw new DataContractError(`passes: made for ${String(raw.cells)} cells, the city has ${cellCount}`);
  if (!Array.isArray(raw.passes)) throw new DataContractError('passes.passes must be an array');
  return {
    product: typeof raw.product === 'string' ? raw.product : 'Landsat 8/9',
    summerPeriod: typeof raw.summerPeriod === 'string' ? raw.summerPeriod : '',
    hotShare: numberOr(raw.hotShare, 0.1),
    passes: raw.passes.map((pass, i) => parsePass(pass, cellCount, i)),
  };
}

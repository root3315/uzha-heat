/**
 * The physics model over the whole city: every cell of `seb-<id>.json` solved with the browser port of the per-tile
 * energy balance (web/src/domain/seb/), for the map's model-output and urban-form layers (app-spec 7, 10.2).
 *
 * Cell values follow the pipeline: the radiance-weighted cell temperature, and each flux as the area-weighted sum of
 * its tiles, Σ f_k·Φ_k (Eq. 48). A cell whose present tiles did not all close their balance gets NaN, never a number
 * the solver did not stand behind.
 */
import { columnAt, type SebCity } from '../data/seb';
import { cellClosed, surfaceCell, type SurfaceCell } from './surfaces';
import { prepareCell } from './seb/physics';
import { solveCell } from './seb/solve';
import { IMPERVIOUS, KELVIN, SIGMA, TILE, type CellInputs, type CellState } from './seb/types';

/** What the solve gives per cell. */
export const PHYSICS_FIELDS = ['tModel', 'gap', 'rn', 'kStar', 'lStar', 'h', 'le', 'dqs', 'qf', 'svf', 'hw', 'albedo'] as const;
export type PhysicsField = (typeof PHYSICS_FIELDS)[number];

/** One value per cell, in the order of the city file's cells; NaN where there is none. */
export type PhysicsCells = Record<PhysicsField, Float64Array>;

const FLUXES = ['rn', 'h', 'le', 'dqs', 'qf'] as const satisfies readonly (keyof CellState & PhysicsField)[];

/** The deepest canyon the pipeline allows (pipeline/uzha/seb/inputs.py, MAX_ASPECT). */
export const MAX_ASPECT = 6;
/** Below this impervious share the pipeline does not invert the albedo and writes a default instead. */
export const MIN_IMPERVIOUS_FOR_ALBEDO = 0.05;

/**
 * Canyon height-to-width ratio from the sky-view factor: the pipeline sets SVF = cos(atan(2·H/W)) (Oke 1987) at the
 * middle of a long canyon floor, so H/W = tan(acos(SVF)) / 2 = √(1 − SVF²) / (2·SVF).
 */
export function aspectFromSkyView(svf: number): number {
  if (!(svf > 0) || svf > 1) return Number.NaN;
  return Math.min(MAX_ASPECT, Math.sqrt(1 - svf * svf) / (2 * svf));
}

const imperviousShare = (inputs: CellInputs): number => IMPERVIOUS.reduce((sum, tile) => sum + (inputs.fraction[TILE[tile]] ?? 0), 0);

/** Σ f_k·Φ_k over the tiles of the cell. */
export function areaWeighted(fraction: readonly number[], values: readonly number[]): number {
  let sum = 0;
  for (let k = 0; k < fraction.length; k++) {
    const share = fraction[k] ?? 0;
    if (share > 0) sum += share * (values[k] ?? Number.NaN);
  }
  return sum;
}

/**
 * The two halves of Rn per tile (Eq. 7–14): absorbed sunlight K* = (1 − α)·s·K↓ and net longwave L* = ε·L↓ − ε·σ·T⁴,
 * the sky (and canyon walls) in minus the surface's own glow out. K* + L* = Rn tile by tile.
 */
function radiationSplit({ inputs, forcing, params }: SurfaceCell, state: CellState): { kStar: number[]; lStar: number[] } {
  const setups = prepareCell(inputs, forcing, params);
  return {
    kStar: setups.map((setup) => setup.shortwaveAbsorbed),
    lStar: setups.map((setup, k) => setup.longwaveIn - setup.emissivity * SIGMA * (state.tSurface[k] ?? Number.NaN) ** 4),
  };
}

function emptyCells(count: number): PhysicsCells {
  return Object.fromEntries(PHYSICS_FIELDS.map((field) => [field, new Float64Array(count).fill(Number.NaN)])) as PhysicsCells;
}

/** How often a solve reports how many cells it has done. */
const PROGRESS_EVERY = 250;

/**
 * Solve the cells `from` … `to − 1` of the city; the arrays hold just those cells. `observed` is the satellite surface
 * temperature of the same cells, °C (NaN without a clear reading); the gap is observed minus modelled, K. Seconds for
 * a whole city: run it in workers, a share each. `onProgress` hears now and then how many cells are done.
 */
export function solveCells(seb: SebCity, observed: ArrayLike<number>, from = 0, to = seb.cells, onProgress?: (done: number) => void): PhysicsCells {
  const out = emptyCells(Math.max(0, to - from));
  for (let cell = from; cell < to; cell++) {
    if (onProgress && cell > from && (cell - from) % PROGRESS_EVERY === 0) onProgress(cell - from);
    const input = surfaceCell(seb, cell);
    if (!input) continue;
    const { inputs } = input;
    const i = cell - from;
    const svf = columnAt(seb.cell.skyView, cell);
    out.svf[i] = svf;
    out.hw[i] = aspectFromSkyView(svf);
    if (imperviousShare(inputs) >= MIN_IMPERVIOUS_FOR_ALBEDO) out.albedo[i] = columnAt(seb.cell.imperviousAlbedo, cell);
    const state = solveCell(inputs, input.forcing, input.params, { presentOnly: true });
    if (!cellClosed(state, inputs)) continue;
    const tModel = state.tCell - KELVIN;
    out.tModel[i] = tModel;
    const lst = observed[i] ?? Number.NaN;
    out.gap[i] = Number.isFinite(lst) ? lst - tModel : Number.NaN;
    for (const flux of FLUXES) out[flux][i] = areaWeighted(inputs.fraction, state[flux]);
    const { kStar, lStar } = radiationSplit(input, state);
    out.kStar[i] = areaWeighted(inputs.fraction, kStar);
    out.lStar[i] = areaWeighted(inputs.fraction, lStar);
  }
  return out;
}

/** Cell ranges `[from, to)` for `parts` workers, as even as whole cells allow. */
export function splitCells(cells: number, parts: number): [number, number][] {
  const count = Math.max(1, Math.min(Math.floor(parts), cells));
  return Array.from({ length: count }, (_, k) => [Math.round((k * cells) / count), Math.round(((k + 1) * cells) / count)]);
}

/** The parts solved for `splitCells`, joined back into one value per cell of the city. */
export function joinCells(parts: readonly PhysicsCells[], cells: number): PhysicsCells {
  const out = emptyCells(cells);
  let offset = 0;
  for (const part of parts) {
    for (const field of PHYSICS_FIELDS) out[field].set(part[field], offset);
    offset += part.tModel.length;
  }
  return out;
}

/** Mean of the finite values among the chosen cells; NaN when there are none. */
export function meanWhere(values: ArrayLike<number>, keep: (cell: number) => boolean): number {
  let sum = 0;
  let count = 0;
  for (let cell = 0; cell < values.length; cell++) {
    const v = values[cell] ?? Number.NaN;
    if (Number.isFinite(v) && keep(cell)) {
      sum += v;
      count += 1;
    }
  }
  return count ? sum / count : Number.NaN;
}

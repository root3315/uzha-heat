/**
 * Physics "what if" for one cell: the interventions of pipeline/uzha/seb/scenarios.py as pure transforms of
 * CellInputs, and their evaluation with the same weather and parameters (Eq. 54–56). Tile fractions still sum to 1.
 * The assumptions behind each transform are listed next to its Python counterpart.
 */
import { solveCell } from './solve';
import { KELVIN, TILE, type CellForcing, type CellInputs, type Params, type TileName } from './types';

/** An intervention: the cell's inputs with the change applied. */
export type CellChange = (inputs: CellInputs) => CellInputs;

/** Reflective roofs: roof albedo set to `albedo` (0.55 is an aged white coating). Cells without roofs are unchanged. */
export function coolRoofs(inputs: CellInputs, albedo = 0.55, emissivity?: number): CellInputs {
  const roof = TILE.roof;
  if (!((inputs.fraction[roof] ?? 0) > 0)) return inputs;
  return {
    ...inputs,
    albedo: inputs.albedo.map((value, k) => (k === roof ? albedo : value)),
    emissivity:
      emissivity === undefined ? inputs.emissivity : inputs.emissivity.map((value, k) => (k === roof ? emissivity : value)),
  };
}

/** Reflective pavements: albedo of the present `tiles` (default road; add "paved" for squares) set to `albedo`. */
export function coolPavements(
  inputs: CellInputs,
  albedo = 0.3,
  emissivity?: number,
  tiles: readonly TileName[] = ['road'],
): CellInputs {
  const treated = new Set(tiles.map((tile) => TILE[tile]).filter((k) => (inputs.fraction[k] ?? 0) > 0));
  if (treated.size === 0) return inputs;
  return {
    ...inputs,
    albedo: inputs.albedo.map((value, k) => (treated.has(k) ? albedo : value)),
    emissivity:
      emissivity === undefined
        ? inputs.emissivity
        : inputs.emissivity.map((value, k) => (treated.has(k) ? emissivity : value)),
  };
}

export interface GreenRoofOptions {
  /** The cell's vegetation is watered (default true). */
  irrigated?: boolean;
  /** Substrate moisture, m³ m⁻³, applied to the whole cell (the solver has one soil moisture per cell). */
  soilMoisture?: number;
}

/**
 * Green roofs: `share` of the roof area joins the grass tile (the cell's grass albedo, emissivity, storage and
 * resistance), keeping the shade the roof had.
 */
export function greenRoofs(inputs: CellInputs, share = 1.0, options: GreenRoofOptions = {}): CellInputs {
  const { irrigated = true, soilMoisture } = options;
  const roofShare = inputs.fraction[TILE.roof] ?? 0;
  if (!(roofShare > 0)) return inputs;
  return {
    ...moveArea(inputs, share * roofShare, 'roof', 'grass'),
    irrigated: irrigated || inputs.irrigated,
    soilMoisture: soilMoisture ?? inputs.soilMoisture,
  };
}

/**
 * `amount` of the cell's area moved from tile `source` to tile `target`. The target's shade becomes the area-weighted
 * mix of what it had and what the moved patch had, so the direct beam on the moved patch does not change with its label.
 */
export function moveArea(inputs: CellInputs, amount: number, source: TileName, target: TileName): CellInputs {
  const s = TILE[source];
  const t = TILE[target];
  const fraction = [...inputs.fraction];
  const shade = [...inputs.shade];
  const newTarget = (fraction[t] ?? 0) + amount;
  if (amount > 0) shade[t] = ((fraction[t] ?? 0) * (shade[t] ?? 0) + amount * (shade[s] ?? 0)) / newTarget;
  fraction[t] = newTarget;
  fraction[s] = Math.max((fraction[s] ?? 0) - amount, 0.0);
  return { ...inputs, fraction, shade };
}

/** How much canopy `trees` adds from each source tile: `share` of the cell, capped at what the sources have. */
export function canopyTaken(inputs: CellInputs, share: number, source: readonly TileName[]): { tile: TileName; amount: number }[] {
  const available = source.reduce((sum, tile) => sum + (inputs.fraction[TILE[tile]] ?? 0), 0);
  if (!(available > 0)) return [];
  const added = Math.min(share, available);
  return source.map((tile) => ({ tile, amount: (added * (inputs.fraction[TILE[tile]] ?? 0)) / available }));
}

/**
 * Urban trees: `share` of the cell area becomes tree canopy, taken from the `source` tiles in proportion to their area
 * and capped at what they have. The canopy gets the cell's tree properties and the shade of the ground it replaced;
 * `irrigated` marks the cell's vegetation as watered. Roughness and sky view are unchanged.
 */
export function trees(inputs: CellInputs, share = 0.1, source: readonly TileName[] = ['paved', 'bare'], irrigated = false): CellInputs {
  const taken = canopyTaken(inputs, share, source);
  if (taken.length === 0) return inputs;
  const changed = taken.reduce((cell, { tile, amount }) => moveArea(cell, amount, tile, 'tree'), inputs);
  return irrigated ? { ...changed, irrigated: true } : changed;
}

/**
 * Permeable surfaces: `share` of the paved tile (squares, pavements; roads stay sealed) becomes `to`. With
 * `soilMoisture` the cell's soil moisture is raised to at least it (rain that used to run off soaks in).
 */
export function permeable(inputs: CellInputs, share = 1.0, to: 'grass' | 'bare' = 'grass', soilMoisture?: number): CellInputs {
  const paved = inputs.fraction[TILE.paved] ?? 0;
  if (!(paved > 0)) return inputs;
  const changed = moveArea(inputs, share * paved, 'paved', to);
  return soilMoisture === undefined ? changed : { ...changed, soilMoisture: Math.max(inputs.soilMoisture, soilMoisture) };
}

/** Less waste heat: the cell's human-made heat times (1 − `reduction`), all sources alike. */
export function wasteHeat(inputs: CellInputs, reduction = 0.3): CellInputs {
  if (!(inputs.qf > 0)) return inputs;
  return { ...inputs, qf: inputs.qf * (1 - Math.min(1, Math.max(0, reduction))) };
}

export interface CellWhatIf {
  /** Cell temperature as it is, °C. */
  before: number;
  /** Cell temperature with the change, °C. */
  after: number;
  /** after − before, K (= °C difference). */
  delta: number;
}

/** Solve the cell before and after the change with the same weather and parameters. */
export function whatIfCell(inputs: CellInputs, forcing: CellForcing, params: Params, change: CellChange): CellWhatIf {
  const before = solveCell(inputs, forcing, params).tCell - KELVIN;
  const after = solveCell(change(inputs), forcing, params).tCell - KELVIN;
  return { before, after, delta: after - before };
}

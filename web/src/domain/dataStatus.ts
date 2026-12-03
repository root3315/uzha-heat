/**
 * What each number on the page rests on (the team's app spec, section 4): every input group with a status label, and
 * how much of the city the satellite covers. A gap is named as missing, never filled and never read as zero.
 */

export const STATUSES = ['observed', 'derived', 'modelled', 'estimated', 'missing'] as const;
export type Status = (typeof STATUSES)[number];

/** The input groups, in the order the list shows them. */
export const INPUTS = [
  'lst',
  'night',
  'weather',
  'greenery',
  'albedo',
  'landCover',
  'buildings',
  'roads',
  'terrain',
  'water',
  'fluxes',
  'contributions',
  'humanHeat',
  'population',
  'watering',
  'aerosols',
  'materials',
  'streetAir',
] as const;
export type InputId = (typeof INPUTS)[number];

export interface InputRow {
  id: InputId;
  status: Status;
}

export interface Availability {
  /** The city has a night surface file. */
  night: boolean;
  /** The physics model is published for the city. */
  physics: boolean;
  /** The city has a population layer. */
  population: boolean;
}

/** The fixed status of each input; physics outputs exist only where the physics is published. */
const BASE: Readonly<Record<InputId, Status>> = {
  lst: 'observed',
  night: 'observed',
  weather: 'modelled',
  greenery: 'derived',
  albedo: 'derived',
  landCover: 'derived',
  buildings: 'derived',
  roads: 'derived',
  terrain: 'observed',
  water: 'derived',
  fluxes: 'modelled',
  contributions: 'modelled',
  humanHeat: 'estimated',
  population: 'estimated',
  watering: 'estimated',
  aerosols: 'missing',
  materials: 'missing',
  streetAir: 'missing',
};

/** Inputs that only the physics model brings. */
const PHYSICS_ONLY: readonly InputId[] = ['fluxes', 'humanHeat', 'watering'];

export function inputRows(available: Availability): InputRow[] {
  return INPUTS.map((id) => {
    if (id === 'night' && !available.night) return { id, status: 'missing' };
    if (id === 'population' && !available.population) return { id, status: 'missing' };
    if (PHYSICS_ONLY.includes(id) && !available.physics) return { id, status: 'missing' };
    return { id, status: BASE[id] };
  });
}

export interface Coverage {
  cells: number;
  /** Cells with a surface temperature. */
  valid: number;
  inside: number;
  ring: number;
  /** valid / cells, 0–1 (theory Eq. 61). */
  share: number;
}

/** Valid cells inside the outline and in the ring; a cell without a finite temperature is not counted as valid. */
export function coverage(lst: readonly number[], inside: readonly boolean[]): Coverage {
  let valid = 0;
  let within = 0;
  let ring = 0;
  lst.forEach((t, i) => {
    if (!Number.isFinite(t)) return;
    valid += 1;
    if (inside[i]) within += 1;
    else ring += 1;
  });
  return { cells: lst.length, valid, inside: within, ring, share: lst.length ? valid / lst.length : 0 };
}

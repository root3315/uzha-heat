/**
 * The physics model against the satellite, cell by cell (theory Eq. 62): the fit statistics and a density grid of the
 * pairs, since twenty thousand dots would hide each other.
 */

export interface FitStats {
  n: number;
  r2: number;
  mae: number;
  /** Mean of model minus satellite, °C. */
  bias: number;
}

export interface DensityGrid {
  /** Common axis range for both temperatures, °C, so the 1:1 line is the diagonal. */
  min: number;
  max: number;
  bins: number;
  /** Count per bin, row-major from the low corner: index = yBin * bins + xBin. */
  counts: Uint32Array;
  maxCount: number;
}

/** Pairs where both values are numbers. */
function pairs(observed: ArrayLike<number>, modelled: ArrayLike<number>): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < Math.min(observed.length, modelled.length); i++) {
    const o = observed[i] as number;
    const m = modelled[i] as number;
    if (Number.isFinite(o) && Number.isFinite(m)) out.push([o, m]);
  }
  return out;
}

/** R² of the model as a predictor of the satellite (1 − SSres/SStot), mean absolute error and bias. Null without data. */
export function fitStats(observed: ArrayLike<number>, modelled: ArrayLike<number>): FitStats | null {
  const p = pairs(observed, modelled);
  if (p.length < 2) return null;
  const mean = p.reduce((s, [o]) => s + o, 0) / p.length;
  let ssRes = 0;
  let ssTot = 0;
  let abs = 0;
  let diff = 0;
  for (const [o, m] of p) {
    ssRes += (o - m) ** 2;
    ssTot += (o - mean) ** 2;
    abs += Math.abs(m - o);
    diff += m - o;
  }
  return { n: p.length, r2: ssTot > 0 ? 1 - ssRes / ssTot : 0, mae: abs / p.length, bias: diff / p.length };
}

/**
 * Whether two scores read the same as shown (R² to 0.01, error and bias to 0.1°). The held-out score and the score on
 * every cell come from different runs; when they agree it is worth saying why, or it looks like one number shown twice.
 */
export function scoresAgree(a: Omit<FitStats, 'n'>, b: Omit<FitStats, 'n'>): boolean {
  const same = (x: number, y: number, digits: number) => x.toFixed(digits) === y.toFixed(digits);
  return same(a.r2, b.r2, 2) && same(a.mae, b.mae, 1) && same(a.bias, b.bias, 1);
}

/** The value at quantile q of sorted values. */
const at = (sorted: readonly number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))] ?? 0;

/**
 * Counts of the pairs on a square grid. The range covers the middle 99.6% of both values together, rounded out to whole
 * degrees; the few pairs outside it are counted in the edge bins rather than dropped.
 */
export function densityGrid(observed: ArrayLike<number>, modelled: ArrayLike<number>, bins = 48): DensityGrid | null {
  const p = pairs(observed, modelled);
  if (!p.length) return null;
  const all = p.flatMap(([o, m]) => [o, m]).sort((a, b) => a - b);
  const min = Math.floor(at(all, 0.002));
  const max = Math.max(min + 1, Math.ceil(at(all, 0.998)));
  const counts = new Uint32Array(bins * bins);
  const bin = (v: number) => Math.min(bins - 1, Math.max(0, Math.floor(((v - min) / (max - min)) * bins)));
  for (const [o, m] of p) {
    const k = bin(m) * bins + bin(o);
    counts[k] = (counts[k] ?? 0) + 1;
  }
  let maxCount = 0;
  for (const c of counts) maxCount = Math.max(maxCount, c);
  return { min, max, bins, counts, maxCount };
}

/** How dark a bin is drawn, 0–1: on a log scale, so the sparse edges still show beside the dense middle. */
export const binShade = (count: number, maxCount: number): number => (count > 0 && maxCount > 0 ? 0.08 + 0.92 * (Math.log1p(count) / Math.log1p(maxCount)) : 0);

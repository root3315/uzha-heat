/// <reference lib="webworker" />
import type { SebCity } from '../data/seb';
import { addCell, emptyTotals, measureCell, summarise, type BaselineCache, type MeasureId, type MeasureSettings, type MeasureSummary } from '../domain/areaMeasures';

export type AreaMeasureRequest =
  | { kind: 'city'; seb: SebCity }
  | {
      kind: 'run';
      id: number;
      cells: Int32Array;
      /** 1 where the cell of `cells` lies inside the city outline. */
      inCity: Uint8Array;
      cityCells: number;
      measure: MeasureId;
      settings: MeasureSettings;
    };

export type AreaMeasureReply = { id: number; done: number; total: number } | { id: number; summary: MeasureSummary } | { id: number; error: string };

declare const self: DedicatedWorkerGlobalScope;

/** Cells solved between two looks at the inbox: about a tenth of a second. */
const CHUNK = 300;

let seb: SebCity | null = null;
/** The city's baseline, solved once per cell and kept while the page has the city. */
let cache: BaselineCache = new Map();
/** The newest run asked for: an older one stops at its next chunk. */
let latest = 0;

const nextTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function run(request: Extract<AreaMeasureRequest, { kind: 'run' }>): Promise<void> {
  const { id, cells, inCity, cityCells, measure, settings } = request;
  if (!seb) throw new Error('no city inputs');
  const totals = emptyTotals();
  for (let start = 0; start < cells.length; start += CHUNK) {
    const end = Math.min(cells.length, start + CHUNK);
    for (let k = start; k < end; k++) addCell(totals, measureCell(seb, cells[k] ?? -1, measure, settings, cache), inCity[k] === 1);
    if (end < cells.length) {
      self.postMessage({ id, done: end, total: cells.length } satisfies AreaMeasureReply);
      await nextTurn();
      if (latest !== id) return;
    }
  }
  self.postMessage({ id, summary: summarise(totals, cells.length, cityCells) } satisfies AreaMeasureReply);
}

/** A measure over a drawn area's cells, off the main thread, in chunks so that a newer request takes over. */
self.onmessage = ({ data }: MessageEvent<AreaMeasureRequest>) => {
  if (data.kind === 'city') {
    seb = data.seb;
    cache = new Map();
    return;
  }
  latest = data.id;
  run(data).catch((error: unknown) => {
    self.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) } satisfies AreaMeasureReply);
  });
};

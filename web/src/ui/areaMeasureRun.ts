import { useEffect, useRef, useState } from 'react';
import type { SebCity } from '../data/seb';
import { measureArea, type MeasureId, type MeasureSettings, type MeasureSummary } from '../domain/areaMeasures';
import type { AreaMeasureReply, AreaMeasureRequest } from './areaMeasure.worker';

export type AreaMeasureState =
  | { status: 'computing'; done: number; total: number }
  | { status: 'ready'; summary: MeasureSummary }
  | { status: 'failed' };

export interface AreaMeasureAsk {
  seb: SebCity;
  cells: readonly number[];
  inCity: (cell: number) => boolean;
  cityCells: number;
  measure: MeasureId;
  settings: MeasureSettings;
}

/** A slider drag settles for this long before the area is solved again. */
const SETTLE_MS = 150;

/** One worker for the page, told the city's inputs once; it keeps their baseline between runs. */
let worker: Worker | null = null;
let workerCity: SebCity | null = null;
let nextId = 0;
const listeners = new Map<number, (reply: AreaMeasureReply) => void>();

function workerFor(seb: SebCity): Worker {
  if (!worker) {
    worker = new Worker(new URL('./areaMeasure.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<AreaMeasureReply>) => listeners.get(data.id)?.(data);
    worker.onerror = () => {
      for (const [id, listener] of listeners) listener({ id, error: 'worker failed' });
      worker?.terminate();
      worker = null;
      workerCity = null;
    };
  }
  if (workerCity !== seb) {
    worker.postMessage({ kind: 'city', seb } satisfies AreaMeasureRequest);
    workerCity = seb;
  }
  return worker;
}

/** The measure over the area, solved off the page; a newer ask replaces the one still running. */
export function useAreaMeasure(ask: AreaMeasureAsk | null): AreaMeasureState | null {
  const [state, setState] = useState<AreaMeasureState | null>(null);
  const askRef = useRef(ask);
  askRef.current = ask;
  const { seb, cells, cityCells, measure, settings } = ask ?? {};
  useEffect(() => {
    const current = askRef.current;
    if (!current) {
      setState(null);
      return;
    }
    setState({ status: 'computing', done: 0, total: current.cells.length });
    let cancelled = false;
    const id = ++nextId;
    const timer = setTimeout(() => {
      if (typeof Worker === 'undefined') {
        const summary = measureArea(current.seb, current.cells, current.inCity, current.cityCells, current.measure, current.settings);
        if (!cancelled) setState({ status: 'ready', summary });
        return;
      }
      listeners.set(id, (reply) => {
        if (cancelled) return;
        if ('summary' in reply) setState({ status: 'ready', summary: reply.summary });
        else if ('error' in reply) setState({ status: 'failed' });
        else setState({ status: 'computing', done: reply.done, total: reply.total });
        if (!('done' in reply)) listeners.delete(id);
      });
      const request: AreaMeasureRequest = {
        kind: 'run',
        id,
        cells: Int32Array.from(current.cells),
        inCity: Uint8Array.from(current.cells, (cell) => (current.inCity(cell) ? 1 : 0)),
        cityCells: current.cityCells,
        measure: current.measure,
        settings: current.settings,
      };
      workerFor(current.seb).postMessage(request);
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      listeners.delete(id);
    };
  }, [seb, cells, cityCells, measure, settings]);
  return state;
}

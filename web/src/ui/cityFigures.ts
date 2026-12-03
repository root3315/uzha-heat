import { useEffect, useState } from 'react';
import type { CityModel } from '../domain/cityModel';
import type { CityFigures, FiguresReply, FiguresRequest } from './cityFigures.worker';

export type { CityFigures };

let worker: Worker | null | undefined;
const waiting = new Map<string, (figures: CityFigures | null) => void>();
const figures = new Map<string, Promise<CityFigures | null>>();

function figuresWorker(): Worker | null {
  if (worker === undefined) {
    try {
      worker = typeof Worker === 'undefined' ? null : new Worker(new URL('./cityFigures.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      worker = null;
    }
    worker?.addEventListener('message', ({ data }: MessageEvent<FiguresReply>) => {
      waiting.get(data.id)?.('figures' in data ? data.figures : null);
      waiting.delete(data.id);
    });
  }
  return worker;
}

/** A city's figures for the table of cities, once per page; null when they cannot be had (no data, no worker). */
function figuresOf(id: string): Promise<CityFigures | null> {
  let pending = figures.get(id);
  if (!pending) {
    const target = figuresWorker();
    pending = target
      ? new Promise((resolve) => {
          waiting.set(id, resolve);
          target.postMessage({ id } satisfies FiguresRequest);
        })
      : Promise.resolve(null);
    figures.set(id, pending);
  }
  return pending;
}

const ofModel = ({ island, detail }: CityModel): CityFigures => ({ island, lstMean: detail.stats.lstMean, lstP90: detail.stats.lstP90, r2Cv: detail.model.r2Cv });

/** Each city's figures as they come in, the current city's at once; a row waits only for its own city. */
export function useCityFigures(ids: readonly string[], current: CityModel): ReadonlyMap<string, CityFigures | null> {
  const key = ids.join(',');
  const [known, setKnown] = useState<ReadonlyMap<string, CityFigures | null>>(() => new Map([[current.detail.city.id, ofModel(current)]]));
  useEffect(() => {
    let live = true;
    for (const id of ids) {
      if (id === current.detail.city.id) continue;
      void figuresOf(id).then((found) => live && setKnown((map) => new Map(map).set(id, found)));
    }
    return () => {
      live = false;
    };
  }, [key, current]);
  return known;
}

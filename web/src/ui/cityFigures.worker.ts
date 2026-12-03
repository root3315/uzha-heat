/// <reference lib="webworker" />
import { loadBoundary, loadCityBytes, MissingDataError, parseCityBytes } from '../data/load';
import { heatIslandIntensity, insideMask, type HeatIsland } from '../domain/heatIsland';

/** What the report's table of cities says of one city. */
export interface CityFigures {
  island: HeatIsland | null;
  lstMean: number;
  lstP90: number;
  r2Cv: number;
}

export interface FiguresRequest {
  id: string;
}

export type FiguresReply = { id: string; figures: CityFigures | null } | { id: string; error: string };

declare const self: DedicatedWorkerGlobalScope;

/** A city's file read for a few figures, off the main thread: building every city's whole model froze the report. */
self.onmessage = async ({ data }: MessageEvent<FiguresRequest>) => {
  try {
    const [bytes, outline] = await Promise.all([loadCityBytes(data.id), loadBoundary(data.id)]);
    const { cells, stats, model } = parseCityBytes(bytes);
    const island = outline ? heatIslandIntensity(cells.lst, insideMask(cells.lon, cells.lat, outline)) : null;
    self.postMessage({ id: data.id, figures: { island, lstMean: stats.lstMean, lstP90: stats.lstP90, r2Cv: model.r2Cv } } satisfies FiguresReply);
  } catch (error) {
    const reply: FiguresReply = error instanceof MissingDataError ? { id: data.id, figures: null } : { id: data.id, error: error instanceof Error ? error.message : String(error) };
    self.postMessage(reply);
  }
};

/// <reference lib="webworker" />
import type { CityDetail } from '../data/contract';
import { cellsToCsv, cellsToGeoJson } from '../domain/exportCells';

export type ExportFormat = 'csv' | 'geojson';

export interface ExportRequest {
  format: ExportFormat;
  /** Only what the export reads: the city's features and cells. */
  detail: Pick<CityDetail, 'features' | 'cells'>;
  inside: readonly boolean[];
}

export type ExportReply = { text: string } | { error: string };

declare const self: DedicatedWorkerGlobalScope;

/** The city's cells as a file off the main thread: one to two seconds for Tashkent, which would freeze the page. */
self.onmessage = ({ data }: MessageEvent<ExportRequest>) => {
  try {
    const detail = data.detail as CityDetail;
    const text = data.format === 'csv' ? cellsToCsv(detail, data.inside) : cellsToGeoJson(detail, data.inside);
    self.postMessage({ text } satisfies ExportReply);
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies ExportReply);
  }
};

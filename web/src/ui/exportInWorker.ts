import type { CityDetail } from '../data/contract';
import { cellsToCsv, cellsToGeoJson } from '../domain/exportCells';
import type { ExportFormat, ExportReply, ExportRequest } from './export.worker';

const onPage = (detail: CityDetail, inside: readonly boolean[], format: ExportFormat): string =>
  format === 'csv' ? cellsToCsv(detail, inside) : cellsToGeoJson(detail, inside);

/** The worker's answer; null when there is no worker or it failed, and the page builds the file itself. */
function inWorker(detail: CityDetail, inside: readonly boolean[], format: ExportFormat): Promise<string | null> {
  let worker: Worker;
  try {
    if (typeof Worker === 'undefined') return Promise.resolve(null);
    worker = new Worker(new URL('./export.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return Promise.resolve(null);
  }
  return new Promise<string | null>((resolve) => {
    worker.onmessage = ({ data }: MessageEvent<ExportReply>) => resolve('text' in data ? data.text : null);
    worker.onerror = () => resolve(null);
    worker.onmessageerror = () => resolve(null);
    const request: ExportRequest = { format, detail: { features: detail.features, cells: detail.cells }, inside };
    worker.postMessage(request);
  }).finally(() => worker.terminate());
}

/** One file per city, format and outline for the page: a second download is instant. */
const files = new WeakMap<CityDetail, Map<string, Promise<string>>>();

/** The city's cells as CSV or GeoJSON text, built off the main thread where the browser allows it. */
export function exportCells(detail: CityDetail, inside: readonly boolean[], format: ExportFormat): Promise<string> {
  const byFormat = files.get(detail) ?? new Map<string, Promise<string>>();
  files.set(detail, byFormat);
  let file = byFormat.get(format);
  if (!file) {
    file = inWorker(detail, inside, format).then((text) => text ?? onPage(detail, inside, format));
    file.catch(() => byFormat.delete(format));
    byFormat.set(format, file);
  }
  return file;
}

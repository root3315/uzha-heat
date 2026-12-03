/// <reference lib="webworker" />
import type { CellGrid } from '../domain/grid';
import { cellContours, type ContourOverlay, type MapLayer } from '../domain/layers';

export interface LayerRequest {
  id: number;
  grid: CellGrid;
  values: number[];
  layer: MapLayer;
}

export type LayerReply = { id: number; overlay: ContourOverlay } | { id: number; error: string };

declare const self: DedicatedWorkerGlobalScope;

/** A cell layer's contours off the main thread: half a second for Tashkent, which would freeze the map. */
self.onmessage = ({ data }: MessageEvent<LayerRequest>) => {
  try {
    const reply: LayerReply = { id: data.id, overlay: cellContours(data.grid, data.values, data.layer) };
    self.postMessage(reply);
  } catch (error) {
    const reply: LayerReply = { id: data.id, error: error instanceof Error ? error.message : String(error) };
    self.postMessage(reply);
  }
};

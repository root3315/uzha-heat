/// <reference lib="webworker" />
import type { SebCity } from '../data/seb';
import { PHYSICS_FIELDS, solveCells, type PhysicsCells } from '../domain/physicsLayers';

export interface PhysicsRequest {
  seb: SebCity;
  /** Observed surface temperature of the cells `from` … `to − 1`, °C. */
  observed: Float64Array;
  from: number;
  to: number;
}

export type PhysicsReply = { cells: PhysicsCells } | { error: string };

declare const self: DedicatedWorkerGlobalScope;

/** One share of the city's cells through the physics model, off the main thread; the arrays are handed over, not copied. */
self.onmessage = ({ data }: MessageEvent<PhysicsRequest>) => {
  try {
    const cells = solveCells(data.seb, data.observed, data.from, data.to);
    const reply: PhysicsReply = { cells };
    self.postMessage(
      reply,
      PHYSICS_FIELDS.map((field) => cells[field].buffer),
    );
  } catch (error) {
    const reply: PhysicsReply = { error: error instanceof Error ? error.message : String(error) };
    self.postMessage(reply);
  }
};

import { useEffect, useState } from 'react';
import type { CityDetail } from '../data/contract';
import { loadPhysics, loadSeb } from '../data/load';
import type { SebCity } from '../data/seb';
import type { PhysicsAvailability } from '../domain/layers';
import { joinCells, solveCells, splitCells, type PhysicsCells } from '../domain/physicsLayers';
import { useAsync } from './hooks';
import type { PhysicsReply, PhysicsRequest } from './physics.worker';

export interface SolvedPhysics {
  cells: PhysicsCells;
  /** Wall time from the first byte of the inputs to the joined result, ms. */
  ms: number;
}

export type PhysicsSolve = { status: 'idle' } | { status: 'computing' } | { status: 'ready'; solved: SolvedPhysics } | { status: 'failed' };

/** Most of the machine, one core left for the page, and no more than the solve can use. */
const MAX_WORKERS = 8;

function workerCount(): number {
  const cores = typeof navigator === 'undefined' ? 4 : navigator.hardwareConcurrency || 4;
  return Math.max(1, Math.min(MAX_WORKERS, cores - 1));
}

function solvePart(seb: SebCity, observed: Float64Array, from: number, to: number): Promise<PhysicsCells> {
  const worker = new Worker(new URL('./physics.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<PhysicsCells>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<PhysicsReply>) => ('cells' in data ? resolve(data.cells) : reject(new Error(data.error)));
    worker.onerror = () => reject(new Error('physics worker failed'));
    worker.onmessageerror = () => reject(new Error('physics worker reply unreadable'));
    const part = observed.slice(from, to);
    const request: PhysicsRequest = { seb, observed: part, from, to };
    worker.postMessage(request, [part.buffer]);
  }).finally(() => worker.terminate());
}

/** Every cell through the physics model, the city split between workers; on the page itself only where there are none. */
async function solveEverywhere(seb: SebCity, observed: Float64Array): Promise<PhysicsCells> {
  if (typeof Worker === 'undefined') return solveCells(seb, observed);
  const parts = splitCells(seb.cells, workerCount());
  return joinCells(await Promise.all(parts.map(([from, to]) => solvePart(seb, observed, from, to))), seb.cells);
}

const solves = new Map<string, Promise<SolvedPhysics>>();

/** The city's physics solved once per page; a failed solve is tried again next time. */
export function solveCityPhysics(detail: CityDetail): Promise<SolvedPhysics> {
  const id = detail.city.id;
  let solve = solves.get(id);
  if (!solve) {
    const started = performance.now();
    solve = loadSeb(id).then(async (seb) => {
      const observed = Float64Array.from({ length: seb.cells }, (_, cell) => detail.cells.lst[cell] ?? Number.NaN);
      const cells = await solveEverywhere(seb, observed);
      return { cells, ms: performance.now() - started };
    });
    solve.catch(() => solves.delete(id));
    solves.set(id, solve);
  }
  return solve;
}

/** Whether the city has the physics model: it does when `physics.json` has it (only fits good enough are published). */
export function usePhysicsAvailability(cityId: string): PhysicsAvailability {
  const physics = useAsync(loadPhysics, []);
  if (physics.status === 'loading') return 'checking';
  return physics.status === 'ready' && physics.data[cityId] !== undefined ? 'published' : 'unpublished';
}

/** The city's physics, solved the first time `wanted` is true and kept for the page. */
export function useCityPhysics(detail: CityDetail, wanted: boolean): PhysicsSolve {
  const id = detail.city.id;
  // The city the reader asked the physics for: once asked, it is followed to the end even if they switch layers meanwhile.
  // A failed solve is asked again the next time the reader picks a physics layer.
  const [asked, setAsked] = useState<{ id: string; attempt: number } | null>(null);
  const [state, setState] = useState<{ id: string; solve: PhysicsSolve } | null>(null);
  const failed = state?.id === id && state.solve.status === 'failed';
  useEffect(() => {
    if (wanted) setAsked((current) => (current?.id === id && !failed ? current : { id, attempt: (current?.attempt ?? 0) + 1 }));
    // Only a new wish counts: the failure itself must not start the next attempt.
  }, [wanted, id]);
  useEffect(() => {
    if (asked?.id !== id) return;
    let cancelled = false;
    setState((current) => (current?.id === id && current.solve.status === 'ready' ? current : { id, solve: { status: 'computing' } }));
    solveCityPhysics(detail).then(
      (solved) => !cancelled && setState({ id, solve: { status: 'ready', solved } }),
      () => !cancelled && setState({ id, solve: { status: 'failed' } }),
    );
    return () => {
      cancelled = true;
    };
  }, [asked, id, detail]);
  return state?.id === id ? state.solve : { status: 'idle' };
}

import { useEffect, useRef } from 'react';
import type { LonLat } from '../domain/transect';

/** What the tour asks the map page to do by itself: draw an area corner by corner, slide the day and night bar. */
export interface TourActions {
  draw: { corners: LonLat[]; stepMs: number };
  swipe: { to: number[]; stepMs: number };
}

const EVENT = 'uzha:tour-action';

/** Asks the page for a move; nothing happens if no page is listening. */
export function tourAction<K extends keyof TourActions>(name: K, detail: TourActions[K]): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { name, detail } }));
}

/** Runs `handler` whenever the tour asks for this move. */
export function useTourAction<K extends keyof TourActions>(name: K, handler: (detail: TourActions[K]) => void): void {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    const listen = (event: Event) => {
      const { detail } = event as CustomEvent<{ name: string; detail: TourActions[K] }>;
      if (detail.name === name) latest.current(detail.detail);
    };
    window.addEventListener(EVENT, listen);
    return () => window.removeEventListener(EVENT, listen);
  }, [name]);
}

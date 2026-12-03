import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

export type AsyncState<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string };

const sameDeps = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

/**
 * A promise's state, loaded again whenever `deps` change. Until the new load settles it reads as loading, never as the
 * data of the old deps: otherwise the render right after a change (another city) would show the old city's data.
 */
export function useAsync<T>(load: () => Promise<T>, deps: readonly unknown[]): AsyncState<T> {
  const [state, setState] = useState<{ deps: readonly unknown[]; value: AsyncState<T> }>({ deps, value: { status: 'loading' } });
  useEffect(() => {
    let cancelled = false;
    setState({ deps, value: { status: 'loading' } });
    load().then(
      (data) => !cancelled && setState({ deps, value: { status: 'ready', data } }),
      (error: unknown) =>
        !cancelled && setState({ deps, value: { status: 'error', message: error instanceof Error ? error.message : String(error) } }),
    );
    return () => {
      cancelled = true;
    };
  }, deps);
  return sameDeps(state.deps, deps) ? state.value : { status: 'loading' };
}

/** The value as it was when `holding` began, for as long as it holds; the value itself otherwise. */
export function useHeldWhile<T>(value: T, holding: boolean): T {
  const [held, setHeld] = useState(value);
  if (!holding && held !== value) setHeld(value);
  return holding ? held : value;
}

/** Width of an element in CSS px, kept current with a ResizeObserver; for SVG drawn at true size. */
export function useWidth<T extends Element>(fallback: number): [RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(element);
    setWidth(Math.round(element.getBoundingClientRect().width) || fallback);
    return () => observer.disconnect();
  }, [fallback]);
  return [ref, width];
}

/** Window size in CSS px, updated on resize. */
export function useViewport(): { width: number; height: number } {
  const read = () => ({ width: window.innerWidth, height: window.innerHeight });
  const [size, setSize] = useState(read);
  useEffect(() => {
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSize((old) => {
        const next = read();
        return old.width === next.width && old.height === next.height ? old : next;
      }));
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  return size;
}

/** True once the element has come near the viewport; stays true. For lazy maps and charts. */
export function useNear<T extends Element>(margin = '400px'): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || near) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setNear(true);
        observer.disconnect();
      }
    }, { rootMargin: margin });
    observer.observe(element);
    return () => observer.disconnect();
  }, [near, margin]);
  return [ref, near];
}

export const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scroll an in-page target into view, instantly when the reader asked for less motion. */
export function scrollToId(id: string, instant = false): void {
  document.getElementById(id)?.scrollIntoView({ behavior: instant || prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

/** Past this, work asked for at an idle moment runs anyway, ms. */
const IDLE_TIMEOUT_MS = 4000;

/**
 * Runs each task in a moment of its own when the page is idle (a timer where the browser has no idle callback), so
 * work a reader is about to ask for is ready before the tap. Returns the cancel.
 */
export function whenIdle(tasks: (() => void)[]): () => void {
  let handle = 0;
  let cancelled = false;
  const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 200));
  const stop = window.cancelIdleCallback ?? window.clearTimeout;
  const next = (index: number) => {
    const task = tasks[index];
    if (!task || cancelled) return;
    handle = idle(
      () => {
        task();
        next(index + 1);
      },
      { timeout: IDLE_TIMEOUT_MS },
    );
  };
  next(0);
  return () => {
    cancelled = true;
    stop(handle);
  };
}

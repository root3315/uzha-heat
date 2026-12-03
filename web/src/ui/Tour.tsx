import { useEffect, useRef, type RefObject } from 'react';
import { TOUR, TOUR_EXIT, tourHref, tourStep, type TourStop } from '../domain/tour';
import { prefersReducedMotion } from './hooks';
import { useLocale } from './locale';
import { navigate, useRoute } from './routing';
import { TOUR_TEXTS } from './tour.texts';

const BASE = import.meta.env.BASE_URL;
const KEY = 'uzha.tour';

/** The step from the address, else the one remembered for this tab: the map page rewrites its query as it goes. */
function currentStep(): number | null {
  const fromAddress = tourStep(window.location.search);
  if (fromAddress !== null) {
    window.sessionStorage.setItem(KEY, String(fromAddress));
    return fromAddress;
  }
  const stored = tourStep(`?tour=${window.sessionStorage.getItem(KEY) ?? ''}`);
  const stop = stored === null ? null : TOUR[stored - 1];
  // Remembered only while the reader stays on that stop's page.
  return stop && window.location.pathname === `${BASE}${stop.path}` ? stored : null;
}
/** How long to wait for a stop's element to appear after the page changed, ms. */
const FOCUS_WAIT_MS = 8000;
/** The card's distance from the bottom of the window, and a little air above it, px. */
const CARD_GAP_PX = 30;

/**
 * Scroll the stop's element into view once it exists; maps and panels mount a moment after the route changes. A block
 * of the panel lands at the top (under the fixed bar, by its scroll-margin), so the card at the bottom covers nothing
 * of it; a `<details>` the stop names is opened.
 */
function useFocus(stop: TourStop | null, step: number | null) {
  const selector = stop?.focus;
  const block = stop?.block ?? 'start';
  const open = stop?.open ?? false;
  useEffect(() => {
    if (!selector || step === null) return undefined;
    const started = performance.now();
    let frame = 0;
    const look = () => {
      const element = document.querySelector<HTMLElement>(selector);
      if (element) {
        if (open && element instanceof HTMLDetailsElement) element.open = true;
        element.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block });
        element.classList.add('is-toured');
        window.setTimeout(() => element.classList.remove('is-toured'), 2400);
      } else if (performance.now() - started < FOCUS_WAIT_MS) frame = window.requestAnimationFrame(look);
    };
    frame = window.requestAnimationFrame(look);
    return () => window.cancelAnimationFrame(frame);
  }, [selector, block, open, step]);
}

/**
 * While the card is up the page knows it (`has-tour`) and its height (`--tour-h`): the map hint steps aside, and the
 * pages leave room at their foot so the card never sits on what a stop shows.
 */
function useCardRoom(card: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    const element = card.current;
    if (!active || !element) return undefined;
    root.classList.add('has-tour');
    const measure = () => root.style.setProperty('--tour-h', `${Math.ceil(element.getBoundingClientRect().height) + CARD_GAP_PX}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.classList.remove('has-tour');
      root.style.removeProperty('--tour-h');
    };
  }, [card, active]);
}

/** The card of the demo tour, on every page while `?tour=<n>` is in the address. */
export function Tour() {
  useRoute(); // re-render on in-page navigation, so the step follows the address
  const locale = useLocale();
  const t = TOUR_TEXTS[locale];
  const step = currentStep();
  const stop = step === null ? null : TOUR[step - 1];
  const cardRef = useRef<HTMLElement>(null);
  useFocus(stop ?? null, step);
  useCardRoom(cardRef, Boolean(stop));

  useEffect(() => {
    if (step === null) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === 'ArrowRight' && step < TOUR.length) navigate(tourHref(step + 1, BASE));
      if (event.key === 'ArrowLeft' && step > 1) navigate(tourHref(step - 1, BASE));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  if (step === null || !stop) return null;
  const words = t.stops[stop.id];
  const leave = (path: string) => {
    window.sessionStorage.removeItem(KEY);
    navigate(`${BASE}${path}`);
  };
  return (
    <aside ref={cardRef} className="tour" aria-label={t.label} aria-live="polite">
      <p className="tour__count">
        {t.label} · {t.of(step, TOUR.length)}
      </p>
      <h2 className="tour__title">{words?.title}</h2>
      <p className="tour__say">{words?.say}</p>
      <div className="tour__buttons">
        <button type="button" className="pill pill--small" onClick={() => leave(stop.path)}>
          {t.end}
        </button>
        <span className="tour__nav">
          {step > 1 && (
            <button type="button" className="pill pill--small" onClick={() => navigate(tourHref(step - 1, BASE))}>
              {t.back}
            </button>
          )}
          {step < TOUR.length ? (
            <button type="button" className="pill pill--small pill--ink" onClick={() => navigate(tourHref(step + 1, BASE))}>
              {t.next} →
            </button>
          ) : (
            <button type="button" className="pill pill--small pill--ink" onClick={() => leave(TOUR_EXIT)}>
              {t.openMap} →
            </button>
          )}
        </span>
      </div>
    </aside>
  );
}

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { leadMs } from '../domain/demoCursor';
import { TOUR, TOUR_EXIT, tourAuto, tourHref, tourProgress, tourStep, type TourStop } from '../domain/tour';
import { mapsScanning, mapsSettled } from '../map/settle';
import { DemoCursor } from './DemoCursor';
import { CURSOR_KEY, demoCursor } from './demoCursorApi';
import { prefersReducedMotion } from './hooks';
import { useLocale } from './locale';
import { navigate, useRoute } from './routing';
import { TOUR_TEXTS } from './tour.texts';
import { runLead } from './tourLeads';
import { prewarmTour } from './tourPrewarm';
import { runTourScript } from './tourScripts';

const BASE = import.meta.env.BASE_URL;
const KEY = 'uzha.tour';
const AUTO_KEY = 'uzha.tour.auto';

/**
 * What a recording of the tour reads: the step on screen, whether it plays on its own, whether the stop's page has
 * settled (`ready`) and whether the last stop has run its course (`done`). Kept exactly so: a recorder relies on it.
 */
export interface TourState {
  step: number;
  total: number;
  auto: boolean;
  ready: boolean;
  done: boolean;
  /** A map is scanning or revealing a layer (see map/layerScan.ts); also announced as a `uzha:scan` event. */
  scanning: boolean;
}

declare global {
  interface Window {
    __uzhaTour?: TourState;
  }
}

/** The step from the address, else the one remembered for this tab: the map page rewrites its query as it goes. */
function currentStep(): number | null {
  const fromAddress = tourStep(window.location.search);
  if (fromAddress !== null) {
    window.sessionStorage.setItem(KEY, String(fromAddress));
    window.sessionStorage.setItem(AUTO_KEY, tourAuto(window.location.search) ? '1' : '0');
    return fromAddress;
  }
  const stored = tourStep(`?tour=${window.sessionStorage.getItem(KEY) ?? ''}`);
  const stop = stored === null ? null : TOUR[stored - 1];
  // Remembered only while the reader stays on that stop's page.
  return stop && window.location.pathname === `${BASE}${stop.path}` ? stored : null;
}

const currentAuto = (): boolean => window.sessionStorage.getItem(AUTO_KEY) === '1';

/** How long to wait for a stop's element and its map before calling it ready anyway, ms. */
const SETTLE_WAIT_MS = 15000;
/** A smooth scroll's time to land before the stop counts as on screen, ms. */
const SCROLL_SETTLE_MS = 700;
/** The card's distance from the bottom of the window, and a little air above it, px. */
const CARD_GAP_PX = 30;
/** How many times a stop's element is brought back into view when the page shifts under it. */
const MAX_RESCROLLS = 3;
/** How long the soft ring stays round what a stop shows, ms. */
const RING_MS = 2600;
/** How long the tour waits past a stop's time for the pointer to finish clicking its way into the next, at most, ms. */
const LEAD_GRACE_MS = 1500;

/**
 * Brings the stop's element into view once it exists (maps and panels mount a moment after the route changes) and
 * reports the stop ready when it is on screen and every map has stopped moving and loading. A block of the panel lands
 * at the top (under the fixed bar, by its scroll-margin), so the card at the bottom covers nothing of it; a `<details>`
 * the stop names is opened, unless the pointer is to open it by hand.
 */
function useSettle(stop: TourStop | null, step: number | null, byHand: boolean, onReady: () => void) {
  const latest = useRef(onReady);
  latest.current = onReady;
  useEffect(() => {
    if (!stop || step === null) return undefined;
    const started = performance.now();
    let shownAt = stop.focus ? 0 : started;
    let frame = 0;
    let ring = 0;
    let shown: HTMLElement | null = null;
    let rescrolls = 0;
    const bring = (element: HTMLElement) => element.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: stop.block ?? 'start' });
    const look = () => {
      const now = performance.now();
      if (!shownAt) {
        const element = stop.focus ? document.querySelector<HTMLElement>(stop.focus) : null;
        if (element) {
          if (stop.open && !byHand && element instanceof HTMLDetailsElement) element.open = true;
          bring(element);
          element.classList.add('is-toured');
          ring = window.setTimeout(() => element.classList.remove('is-toured'), RING_MS);
          shownAt = now;
          shown = element;
        }
      }
      // Blocks above it may still be loading and push it down after the scroll: bring it back, a few times at most.
      if (shown && shownAt && now - shownAt >= SCROLL_SETTLE_MS && (stop.block ?? 'start') === 'start' && rescrolls < MAX_RESCROLLS) {
        const top = shown.getBoundingClientRect().top;
        if (top < -20 || top > window.innerHeight * 0.45) {
          rescrolls += 1;
          bring(shown);
          shownAt = now;
        }
      }
      const settled = shownAt > 0 && now - shownAt >= SCROLL_SETTLE_MS && mapsSettled();
      if (settled || now - started >= SETTLE_WAIT_MS) latest.current();
      else frame = window.requestAnimationFrame(look);
    };
    // Two frames late, so a map the new route mounts has registered before the first look.
    frame = window.requestAnimationFrame(() => (frame = window.requestAnimationFrame(look)));
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(ring);
    };
  }, [stop, step, byHand]);
}

/** Opens a stop's `<details>` with the pointer: a click on its summary, as a reader opens it. */
async function openByHand(stop: TourStop): Promise<void> {
  const details = stop.focus ? document.querySelector(stop.focus) : null;
  if (!(details instanceof HTMLDetailsElement) || details.open) return;
  const summary = details.querySelector(':scope > summary');
  await demoCursor.click(summary ?? details, { action: () => (details.open = true) });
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

/** The card follows its content's height smoothly, so a longer caption grows the card rather than jumping it. */
function useCardHeight(card: RefObject<HTMLElement | null>, inner: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    const element = card.current;
    const content = inner.current;
    if (!element || !content) return undefined;
    const fit = () => element.style.setProperty('--tour-card-h', `${Math.ceil(content.getBoundingClientRect().height)}px`);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(content);
    return () => observer.disconnect();
  }, [card, inner, key]);
}

/** Space is the page's own on a control: typing, a button, a slider, a link. */
const ownsSpace = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable ||
    target.closest('button, [role="slider"], summary, a') !== null);

/** The card of the demo tour, on every page while `?tour=<n>` is in the address; `&auto=1` plays it on its own. */
export function Tour() {
  useRoute(); // re-render on in-page navigation, so the step follows the address
  const locale = useLocale();
  const t = TOUR_TEXTS[locale];
  const step = currentStep();
  const auto = step !== null && currentAuto();
  const stop = step === null ? null : (TOUR[step - 1] ?? null);
  const cardRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  // Which step has settled and which has ended, so a new step is never read as ready or done for one render.
  const [readyStep, setReadyStep] = useState<number | null>(null);
  const [endedStep, setEndedStep] = useState<number | null>(null);
  const ready = step !== null && readyStep === step;
  const ended = step !== null && endedStep === step;
  // Paused by the reader: the pointer or focus on the card, or Space.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [held, setHeld] = useState(false);
  const paused = hovered || focused || held;

  const go = (next: number) => navigate(tourHref(next, BASE, auto));
  const finish = () => setEndedStep(step);

  // A word to whoever records the tour, as each stop begins.
  useEffect(() => {
    // The card's buttons are new for each stop: a focus left on the last one's does not hold this one.
    setFocused(false);
    if (step === null || !stop) return;
    const words = TOUR_TEXTS[locale].stops[stop.id];
    window.dispatchEvent(new CustomEvent('uzha:tour', { detail: { step, title: words?.title ?? '', say: words?.say ?? '', startedAt: Date.now() } }));
  }, [step]);

  // Playing on its own, a pointer does what the tour does; under reduced motion there is none and it all happens at once.
  const byHand = auto && !prefersReducedMotion();
  useSettle(stop, step, byHand, () => setReadyStep(step));

  // Once the page has settled the stop makes its move, if it has one; leaving the stop stops it.
  useEffect(() => {
    if (!ready || !stop) return undefined;
    // What the later stops load starts now, so none of them waits on screen.
    prewarmTour();
    let alive = true;
    const play = async () => {
      if (byHand && stop.open) await openByHand(stop);
      if (stop.script && alive) await runTourScript(stop.script, () => alive, t);
      else if (alive) void demoCursor.park();
    };
    void play();
    return () => {
      alive = false;
    };
  }, [ready, stop]);

  // The step on screen, for a lead to know it is still on the stop it began on.
  const stepRef = useRef(step);
  stepRef.current = step;
  // The pointer's way into the next stop: started near the end of this one, done before it is left.
  const lead = useRef<{ step: number | null; started: boolean; done: boolean }>({ step: null, started: false, done: false });

  // Playing on its own: the bar fills over the stop's time from the moment it is ready, then the next stop comes.
  const elapsed = useRef(0);
  useEffect(() => {
    elapsed.current = 0;
    lead.current = { step, started: false, done: false };
    if (barRef.current) barRef.current.style.transform = 'scaleX(0)';
  }, [step]);
  useEffect(() => {
    if (!auto || !ready || ended || !stop || step === null || paused) return undefined;
    let last = performance.now();
    let frame = 0;
    const next = step < TOUR.length ? TOUR[step] : null;
    const leadTime = byHand && next ? leadMs(next.lead) : 0;
    const tick = (now: number) => {
      elapsed.current += Math.max(0, now - last);
      last = now;
      const progress = tourProgress(elapsed.current, stop.durationMs);
      if (barRef.current) barRef.current.style.transform = `scaleX(${progress})`;
      const leading = lead.current;
      if (next && leadTime > 0 && leading.step === step && !leading.started && elapsed.current >= stop.durationMs - leadTime) {
        leading.started = true;
        void runLead(next.id, () => stepRef.current === step).finally(() => (leading.done = true));
      }
      const leadPending = leading.started && !leading.done && elapsed.current < stop.durationMs + LEAD_GRACE_MS;
      if (progress < 1 || leadPending) frame = window.requestAnimationFrame(tick);
      else if (step < TOUR.length) go(step + 1);
      else finish();
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [auto, ready, ended, stop, step, paused]);

  // The contract a recorder reads.
  useEffect(() => {
    if (step === null) delete window.__uzhaTour;
    else window.__uzhaTour = { step, total: TOUR.length, auto, ready, done: ended, scanning: mapsScanning() };
  }, [step, auto, ready, ended]);
  useEffect(() => {
    const onScan = (event: Event) => {
      if (window.__uzhaTour) window.__uzhaTour.scanning = (event as CustomEvent<{ scanning: boolean }>).detail.scanning;
    };
    window.addEventListener('uzha:scan', onScan);
    return () => window.removeEventListener('uzha:scan', onScan);
  }, []);

  useEffect(() => {
    if (step === null) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === 'ArrowRight') {
        if (step < TOUR.length) go(step + 1);
        else setEndedStep(step);
      }
      if (event.key === 'ArrowLeft' && step > 1) go(step - 1);
      if (event.key === ' ' && auto && !ownsSpace(event.target)) {
        event.preventDefault();
        setHeld((on) => !on);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, auto]);

  useCardRoom(cardRef, Boolean(stop));
  const contentKey = ended ? 'end' : String(step);
  useCardHeight(cardRef, innerRef, contentKey);

  if (step === null || !stop) return null;
  const words = t.stops[stop.id];
  const cursor = byHand && <DemoCursor />;
  const leave = (path: string) => {
    window.sessionStorage.removeItem(KEY);
    window.sessionStorage.removeItem(AUTO_KEY);
    window.sessionStorage.removeItem(CURSOR_KEY);
    navigate(`${BASE}${path}`);
  };
  return (
    <>
      {cursor}
      <aside
        ref={cardRef}
        className={auto && paused && !ended ? 'tour is-paused' : 'tour'}
        aria-label={t.label}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        // Only a keyboard's focus holds the tour; a click's would keep it paused after the pointer has gone.
        onFocus={(event) => setFocused(event.target.matches(':focus-visible'))}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
        }}
      >
        <div ref={innerRef} key={contentKey} className="tour__inner" aria-live="polite">
          {ended ? (
            <>
              <p className="tour__count">{t.label}</p>
              <h2 className="tour__title">{t.doneTitle}</h2>
              <p className="tour__say">{t.doneSay}</p>
              <div className="tour__buttons">
                <button type="button" className="pill pill--small" onClick={() => leave('about/tashkent')}>
                  {t.about}
                </button>
                <button type="button" className="pill pill--small pill--ink" onClick={() => leave(TOUR_EXIT)}>
                  {t.openMap} →
                </button>
              </div>
            </>
          ) : (
            <>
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
                  {auto && (
                    <button type="button" className="pill pill--small" aria-pressed={held} onClick={() => setHeld(!held)}>
                      {held ? t.play : t.pause}
                    </button>
                  )}
                  {step > 1 && (
                    <button type="button" className="pill pill--small" onClick={() => go(step - 1)}>
                      {t.back}
                    </button>
                  )}
                  <button type="button" className="pill pill--small pill--ink" onClick={() => (step < TOUR.length ? go(step + 1) : setEndedStep(step))}>
                    {t.next} →
                  </button>
                </span>
              </div>
            </>
          )}
        </div>
        {auto && !ended && (
          <span className="tour__progress" aria-hidden="true">
            <span ref={barRef} className="tour__progress-bar" />
          </span>
        )}
      </aside>
    </>
  );
}

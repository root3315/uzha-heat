import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CitySummary } from '../data/contract';
import { loadCities } from '../data/load';
import { cityName } from '../domain/dataTexts';
import { huntTarget } from '../domain/hunt';
import { loadingLine } from '../domain/loading';
import { AboutPage } from './AboutPage';
import { Bar } from './Bar';
import { endBoot, isBooting, showBootStage } from './boot';
import { scrollToId, useAsync } from './hooks';
import { Landing, REPO } from './landing/Landing';
import { useLocale, useTexts } from './locale';
import { MethodPage } from './MethodPage';
import { MapVeil, useLoadStage } from './MapVeil';
import { cityToWarm } from './prefetch';
import { cityModel, watchLoad } from './models';
import { PatternDefs } from './patterns';
import { CountryPage } from './CountryPage';
import { aboutHref, countryHref, methodHref, navigate, redirect, toolHref, useNavigatedSearch, useRoute, type Route } from './routing';
import { Tool } from './Tool';
import { Tour } from './Tour';
import { APP_TEXTS } from './ui.texts';

const HOME = import.meta.env.BASE_URL;

/** A loading or error line; with `onRetry`, a button to try again. */
function Status({ children, onRetry }: { children: string; onRetry?(): void }) {
  const t = useTexts(APP_TEXTS);
  return (
    <div className="app-status" role="status">
      <p>{children}</p>
      {onRetry && (
        <button type="button" className="pill pill--ink" onClick={onRetry}>
          {t.retry}
        </button>
      )}
    </div>
  );
}

/**
 * Loading once the first screen is gone (switching cities, the tour, trying again): the map page is laid out at once,
 * its map frame sketching the city and saying what is happening; other pages get the line alone.
 */
function Loading({ cityId, map }: { cityId: string; map: boolean }) {
  const locale = useLocale();
  const stage = useLoadStage(cityId);
  if (!map) return <Status>{loadingLine(stage, locale)}</Status>;
  return (
    <main className="tool tool--loading" aria-busy="true">
      <div className="tool__map">
        <MapVeil outline={stage.outline} progress={stage} />
      </div>
      <div className="tool__section" aria-hidden="true">
        <div className="boot__lines">
          <i />
          <i className="boot__short" />
        </div>
      </div>
      <aside className="tool__panel" aria-hidden="true">
        <div className="boot__lines">
          <i />
          <i />
          <i className="boot__short" />
          <i />
          <i className="boot__short" />
        </div>
      </aside>
    </main>
  );
}

/** A pointer resting this long on a link to a city counts as intent to open it. */
const INTENT_MS = 120;

/**
 * A pointer resting on, or focus reaching, a link to another city starts loading that city: by the click, its file is
 * downloading or its model already built (models are kept for the whole visit), so the map opens without a wait.
 */
function useWarmOnIntent(cities: CitySummary[], current: string | null) {
  useEffect(() => {
    const known = new Set(cities.map((c) => c.id));
    let timer = 0;
    const onIntent = (event: Event) => {
      window.clearTimeout(timer);
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      const id = cityToWarm(link.href, window.location.origin, HOME, known, current);
      if (id) timer = window.setTimeout(() => void cityModel(id).catch(() => undefined), INTENT_MS);
    };
    document.addEventListener('pointerover', onIntent);
    document.addEventListener('focusin', onIntent);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerover', onIntent);
      document.removeEventListener('focusin', onIntent);
    };
  }, [cities, current]);
}

function Footer() {
  const t = useTexts(APP_TEXTS);
  return (
    <footer className="foot">
      <p>
        {t.footerLead} {t.footerCode}
        <a href={REPO} target="_blank" rel="noopener">
          GitHub
        </a>
        .
      </p>
      <p>© 2026 UzHa</p>
    </footer>
  );
}

function Notice({ text, onClose }: { text: string; onClose(): void }) {
  const t = useTexts(APP_TEXTS);
  return (
    <p className="notice" role="status">
      <span>{text}</span>
      <button type="button" className="notice__close" onClick={onClose} aria-label={t.close}>
        ×
      </button>
    </p>
  );
}

function Page({ cities, route }: { cities: CitySummary[]; route: Route }) {
  const locale = useLocale();
  const t = APP_TEXTS[locale];
  const known = cities.find((c) => c.id === route.cityId);
  const city = known ?? cities[0];
  const landingCity = cities[0];
  const subject = route.view === 'story' ? landingCity : city;
  const [attempt, setAttempt] = useState(0);
  const navigatedSearch = useNavigatedSearch();
  const season = new URLSearchParams(navigatedSearch).get('season') === 'winter' ? 'winter' : 'summer';
  const state = useAsync(() => (subject && route.view !== 'country' ? cityModel(subject.id, season) : Promise.resolve(null)), [subject?.id, attempt, route.view === 'country', season]);
  const model = state.status === 'ready' ? state.data : null;
  const [found, setFound] = useState<ReadonlySet<number>>(() => new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const target = useMemo(() => (route.view === 'story' && model ? huntTarget(model.detail, model.inside) : null), [route.view, model]);

  // An unknown city in the address: open the first one instead, and say so.
  useEffect(() => {
    if (route.view === 'story' || route.view === 'country' || !route.cityId || known || !city) return;
    setNotice(t.unknownCity(route.cityId, cityName(city, locale)));
    redirect(route.view === 'tool' ? toolHref(city.id) : route.view === 'about' ? aboutHref(city.id) : methodHref(city.id));
  }, [route.view, route.cityId, known, city, t, locale]);

  const ready = state.status === 'ready';
  const subjectId = subject?.id;
  useWarmOnIntent(cities, subjectId ?? null);
  useEffect(() => (subjectId ? watchLoad(subjectId, (stage) => showBootStage(subjectId, stage, locale)) : undefined), [subjectId, locale]);
  // Swap the first screen for the page before the browser paints, so nothing is shown twice.
  useLayoutEffect(() => {
    if (state.status !== 'loading' || !subject) endBoot();
  }, [state.status, subject]);

  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (ready && id && !id.startsWith('/')) window.requestAnimationFrame(() => scrollToId(id, true));
    else window.scrollTo(0, 0);
  }, [route.view, route.cityId, ready]);

  useEffect(() => {
    const name = subject ? cityName(subject, locale) : '';
    const titles = { tool: t.titleTool(name), method: t.titleMethod(name), about: t.titleAbout, story: t.titleStory, country: t.titleCountry };
    document.title = titles[route.view];
  }, [route.view, subject, locale, t]);

  const bar = (
    <Bar
      home={HOME}
      tool={route.view === 'tool' || !subject ? null : toolHref(subject.id)}
      onLanding={route.view === 'story'}
      about={aboutHref(route.view === 'story' ? null : (subject?.id ?? null))}
      onAbout={route.view === 'about'}
      country={countryHref()}
      onCountry={route.view === 'country'}
    />
  );
  const noticeLine = notice && <Notice text={notice} onClose={() => setNotice(null)} />;

  if (route.view === 'country') {
    return (
      <>
        {bar}
        <CountryPage key={locale} />
      </>
    );
  }
  if (!subject) return <Status>{t.noCities}</Status>;
  if (state.status === 'loading' && isBooting()) return null;
  if (state.status !== 'ready' || !model) {
    // A failed load is dropped from the cache, so a new attempt fetches again.
    const retry = () => setAttempt((n) => n + 1);
    return (
      <>
        {bar}
        {state.status === 'loading' && <Loading cityId={subject.id} map={route.view === 'tool'} />}
        {state.status === 'error' && <Status onRetry={retry}>{t.cityFailed(cityName(subject, locale))}</Status>}
        {state.status === 'ready' && <Status>{t.cityEmpty(cityName(subject, locale))}</Status>}
      </>
    );
  }

  return (
    <>
      {bar}
      {noticeLine}
      {/* Another city is a new map; another language is the same map in other words (the Tool renames what it shows). */}
      {route.view === 'tool' && <Tool key={model.detail.city.id} model={model} cities={cities} onCity={(id, query) => navigate(`${toolHref(id)}${query}`)} />}
      {route.view === 'method' && <MethodPage model={model} />}
      {route.view === 'story' && target && <Landing key={locale} cities={cities} model={model} hunt={{ target, found }} onHunt={setFound} />}
      {route.view === 'about' && <AboutPage model={model} cities={cities} />}
      {(route.view === 'method' || route.view === 'about') && <Footer />}
    </>
  );
}

export function App() {
  const t = useTexts(APP_TEXTS);
  const route = useRoute();
  const [attempt, setAttempt] = useState(0);
  const cities = useAsync(loadCities, [attempt]);

  useEffect(() => {
    window.history.scrollRestoration = 'manual';
  }, []);

  // From the first move to another page on, pages fade in; the first one replaces the boot screen as it is.
  const firstRoute = useRef(true);
  useEffect(() => {
    if (firstRoute.current) firstRoute.current = false;
    else document.documentElement.classList.add('is-routed');
  }, [route.view, route.cityId]);

  useLayoutEffect(() => {
    if (cities.status === 'error') endBoot();
  }, [cities.status]);

  if (cities.status === 'loading') return isBooting() ? null : <Status>{t.loadingCities}</Status>;
  if (cities.status === 'error') {
    return <Status onRetry={() => setAttempt((n) => n + 1)}>{t.citiesFailed}</Status>;
  }
  return (
    <>
      <PatternDefs />
      <Page cities={cities.data} route={route} />
      <Tour />
    </>
  );
}

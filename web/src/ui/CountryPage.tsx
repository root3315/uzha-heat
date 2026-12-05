import { Map as MapLibreMap, Marker, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadCountry, type Country, type CountryCity, type CountryImage } from '../data/country';
import { isWeak, ranking, suhiScale, suhiStep, summary, type DayPart } from '../domain/country';
import { revealChange } from '../map/layerScan';
import { watchSettle } from '../map/settle';
import { readTokens } from '../map/tokens';
import { readSharedPart, withPart } from '../domain/shareLink';
import { COUNTRY_TEXTS, periodWords } from './country.texts';
import { useAsync } from './hooks';
import { useFormats, useLocale } from './locale';
import { navigate, toolHref, useNavigatedSearch } from './routing';
import { Segmented } from './AnalysisControls';

const BASEMAP_TILES = 'https://tiles.openfreemap.org/planet';
/** Uzbekistan with a little room, for the first view before the country file says better. */
const UZBEKISTAN: [number, number, number, number] = [55.9, 37.2, 73.2, 45.6];
const PARTS: readonly DayPart[] = ['day', 'night'];

const cityLabel = (city: CountryCity, locale: 'en' | 'ru') => (locale === 'en' ? city.nameEn : city.name);
const regionLabel = (city: CountryCity, locale: 'en' | 'ru') => (locale === 'en' ? city.regionEn : city.region);

function countryStyle(images: Country['images']): StyleSpecification {
  const tokens = readTokens();
  const imageSources = Object.fromEntries(
    PARTS.flatMap((part) => {
      const image = images[part];
      if (!image) return [];
      const [w, s, e, n] = image.bounds;
      return [[`img-${part}`, { type: 'image', url: `${import.meta.env.BASE_URL}data/${image.url}`, coordinates: [[w, n], [e, n], [e, s], [w, s]] }]];
    }),
  );
  return {
    version: 8,
    sources: { omt: { type: 'vector', url: BASEMAP_TILES, attribution: '© OpenStreetMap, OpenFreeMap' }, ...imageSources } as StyleSpecification['sources'],
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': tokens.ground } },
      ...PARTS.flatMap((part) =>
        images[part]
          ? [{ id: `img-${part}`, type: 'raster' as const, source: `img-${part}`, layout: { visibility: part === 'day' ? ('visible' as const) : ('none' as const) }, paint: { 'raster-opacity': 0.9, 'raster-fade-duration': 0, 'raster-resampling': 'nearest' as const } }]
          : [],
      ),
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': tokens.water } },
      {
        id: 'borders',
        type: 'line',
        source: 'omt',
        'source-layer': 'boundary',
        filter: ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': tokens.ink, 'line-opacity': ['match', ['get', 'admin_level'], 2, 0.7, 0.25], 'line-width': ['match', ['get', 'admin_level'], 2, 1.2, 0.6] },
      },
    ],
  };
}

/** The country map: the summer surface picture and one mark per city, its heat island in the palette. */
function CountryMap({ country, part, active, onActive }: { country: Country; part: DayPart; active: string | null; onActive(id: string | null): void }) {
  const locale = useLocale();
  const t = COUNTRY_TEXTS[locale];
  const { formatDegSigned } = useFormats();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const marksRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  // The day or night the map last drew: only a real switch is revealed, not the first picture or a new language.
  const shownPart = useRef(part);
  const onActiveRef = useRef(onActive);
  onActiveRef.current = onActive;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    // Framed on the country whatever the screen: again once loaded and on every resize, since the first size may be 0.
    const padding = () => (container.clientWidth < 600 ? { top: 60, right: 12, bottom: 12, left: 12 } : { top: 70, right: 120, bottom: 40, left: 30 });
    const frame = () => map.fitBounds(UZBEKISTAN, { padding: padding(), animate: false });
    const map = new MapLibreMap({ container, style: countryStyle(country.images), bounds: UZBEKISTAN, fitBoundsOptions: { padding: padding() }, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
    map.touchZoomRotate.disableRotation();
    watchSettle(map);
    map.once('load', frame);
    const resize = new ResizeObserver(() => {
      map.resize();
      frame();
    });
    resize.observe(container);
    mapRef.current = map;
    return () => {
      resize.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [country]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    const show = () => {
      if (shownPart.current !== part) revealChange(map);
      shownPart.current = part;
      for (const p of PARTS) if (map.getLayer(`img-${p}`)) map.setLayoutProperty(`img-${p}`, 'visibility', p === part ? 'visible' : 'none');
    };
    if (map.isStyleLoaded()) show();
    else map.once('load', show);
    const marks = country.cities.map((city) => {
      const side = city[part];
      const element = document.createElement('button');
      element.type = 'button';
      element.className = `country-mark${city.detail ? ' has-detail' : ''}${city.regionalCentre ? '' : ' is-minor'}`;
      element.style.setProperty('--mark', side ? `var(--t${suhiStep(side.suhi)})` : 'var(--paper-2)');
      const value = side ? formatDegSigned(side.suhi) : '—';
      element.innerHTML = `<span class="country-mark__dot"></span><span class="country-mark__label"><span class="country-mark__name"></span><span class="country-mark__value num"></span></span>`;
      (element.querySelector('.country-mark__name') as HTMLElement).textContent = cityLabel(city, locale);
      (element.querySelector('.country-mark__value') as HTMLElement).textContent = value;
      element.setAttribute('aria-label', `${cityLabel(city, locale)}: ${t.island} ${value}`);
      element.addEventListener('mouseenter', () => onActiveRef.current(city.id));
      element.addEventListener('mouseleave', () => onActiveRef.current(null));
      element.addEventListener('focus', () => onActiveRef.current(city.id));
      element.addEventListener('click', () => {
        if (city.detail) navigate(toolHref(city.id));
        else document.getElementById(`country-row-${city.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
      marksRef.current.set(city.id, element);
      return new Marker({ element, anchor: 'left', offset: [-7, 0] }).setLngLat(city.center).addTo(map);
    });
    // Labels that would sit on a stronger city's label are hidden; hovering a dot brings its label back.
    const order = ranking(country.cities, part).map((c) => c.id);
    const declutter = () => {
      const kept: DOMRect[] = [];
      for (const id of order) {
        const element = marksRef.current.get(id);
        const label = element?.querySelector('.country-mark__label');
        if (!element || !label) continue;
        element.classList.remove('is-crowded');
        const box = label.getBoundingClientRect();
        if (!box.width) continue;
        const hit = kept.some((k) => box.left < k.right && box.right > k.left && box.top < k.bottom && box.bottom > k.top);
        if (hit) element.classList.add('is-crowded');
        else kept.push(box);
      }
    };
    declutter();
    map.on('moveend', declutter);
    return () => {
      map.off('moveend', declutter);
      marks.forEach((m) => m.remove());
      marksRef.current.clear();
    };
  }, [country, part, locale, t, formatDegSigned]);

  useEffect(() => {
    marksRef.current.forEach((element, id) => element.classList.toggle('is-active', id === active));
  }, [active, part]);

  return <div ref={containerRef} className="country__canvas" role="region" aria-label={t.mapLabel} />;
}

function Legend({ image, part }: { image: CountryImage | null; part: DayPart }) {
  const locale = useLocale();
  const t = COUNTRY_TEXTS[locale];
  const { formatNumber } = useFormats();
  if (!image) return null;
  return (
    <div className="country__legend">
      <p className="layer-key__title">{t.surface(part === 'day' ? t.day.toLowerCase() : t.night.toLowerCase())}</p>
      <ol className="layer-key__steps">
        {[0, 1, 2, 3, 4, 5, 6].map((k) => (
          <li key={k}>
            <span className="layer-key__swatch" style={{ background: `var(--t${k})` }} />
            <span className="layer-key__tick num">{k === 0 ? '' : `${formatNumber(image.breaks[k - 1] ?? 0, 0)}°`}</span>
          </li>
        ))}
      </ol>
      <p className="layer-key__note">{t.legendNote}</p>
    </div>
  );
}

/** One city in the ranking: the heat island as a bar off a middle axis, its two sides, and the way to its own map. */
function Row({ city, part, scale, active, onActive }: { city: CountryCity; part: DayPart; scale: number; active: boolean; onActive(id: string | null): void }) {
  const locale = useLocale();
  const t = COUNTRY_TEXTS[locale];
  const { formatDeg, formatDegSigned } = useFormats();
  const side = city[part];
  const half = side ? (Math.min(1, Math.abs(side.suhi) / scale) * 50) : 0;
  return (
    <li
      id={`country-row-${city.id}`}
      className={active ? 'country-row is-active' : 'country-row'}
      onMouseEnter={() => onActive(city.id)}
      onMouseLeave={() => onActive(null)}
    >
      <p className="country-row__head">
        <span className="country-row__name">
          {cityLabel(city, locale)}
          <span className="country-row__region">{regionLabel(city, locale)}</span>
        </span>
        <span className={`num ${side && Math.abs(side.suhi) >= 0.05 ? (side.suhi > 0 ? 'num--hot' : 'num--cool') : ''}`}>{side ? formatDegSigned(side.suhi) : t.missing}</span>
      </p>
      <svg className="country-row__bar" width="100%" height="10" aria-hidden="true">
        <line x1="50%" x2="50%" y1="0" y2="10" className="factors__axis" />
        {side && <rect y="1" height="8" x={`${side.suhi >= 0 ? 50 : 50 - half}%`} width={`${half}%`} style={{ fill: `var(--t${suhiStep(side.suhi)})` }} className="country-row__fill" />}
      </svg>
      <p className="country-row__foot">
        <span>
          {side ? `${t.urban} ${formatDeg(side.urban)} · ${t.ring} ${formatDeg(side.ring)}` : (city.reason ?? t.missing)}
          {side && isWeak(side) && <span className="status status--estimated">{t.weak}</span>}
        </span>
        {city.detail ? (
          <a
            className="text-link"
            href={toolHref(city.id)}
            onClick={(event) => {
              event.preventDefault();
              navigate(toolHref(city.id));
            }}
          >
            {t.open} →
          </a>
        ) : null}
      </p>
    </li>
  );
}

/** Every regional centre of Uzbekistan: its heat island by day and by night, on the map and as a ranking. */
export function CountryPage() {
  const locale = useLocale();
  const t = COUNTRY_TEXTS[locale];
  const { formatDegSigned } = useFormats();
  const navigatedSearch = useNavigatedSearch();
  const season = new URLSearchParams(navigatedSearch).get('season') === 'winter' ? 'winter' : 'summer';
  const state = useAsync(() => loadCountry(import.meta.env.BASE_URL, season), [season]);
  // The part of the day lives in the address, so a link (or a tour stop) opens on the night.
  const [part, setPart] = useState<DayPart>(() => readSharedPart(navigatedSearch));
  useEffect(() => setPart(readSharedPart(navigatedSearch)), [navigatedSearch]);
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    const next = withPart(search, part);
    if (next !== search) window.history.replaceState(window.history.state, '', `${pathname}${next}${hash}`);
  }, [part]);
  const [active, setActive] = useState<string | null>(null);
  const seasonSwitch = (
    <Segmented
      label={locale === 'ru' ? 'Сезон' : 'Season'}
      value={season}
      options={locale === 'ru'
        ? [{ value: 'summer' as const, label: 'Лето' }, { value: 'winter' as const, label: 'Зима' }]
        : [{ value: 'summer' as const, label: 'Summer' }, { value: 'winter' as const, label: 'Winter' }]}
      onChange={(next) => {
        const params = new URLSearchParams(navigatedSearch);
        if (next === 'summer') params.delete('season');
        else params.set('season', 'winter');
        const query = params.toString();
        navigate(`${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
      }}
    />
  );
  const country = state.status === 'ready' ? state.data : null;
  const rows = useMemo(() => (country ? ranking(country.cities, part) : []), [country, part]);
  const scale = useMemo(() => (country ? suhiScale(country.cities) : 1), [country]);
  const detailed = useMemo(() => (country ? country.cities.filter((c) => c.detail) : []), [country]);

  if (state.status === 'loading') return <p className="app-status">{t.loading}</p>;
  if (!country) return <p className="app-status">{t.failed}</p>;
  const s = summary(country.cities, part);
  const image = country.images[part];
  return (
    <main className="country">
      <div className="country__map">
        <CountryMap country={country} part={part} active={active} onActive={setActive} />
        <div className="country__parts" role="group" aria-label={t.partLabel}>
          {seasonSwitch}
          {PARTS.map((p) => (
            <button key={p} type="button" className="pill pill--small" aria-pressed={part === p} onClick={() => setPart(p)}>
              {p === 'day' ? t.day : t.night}
              {country.images[p]?.overpassLocal && <span className="country__time"> {p === 'day' ? t.dayHint(country.images[p]?.overpassLocal ?? '') : t.nightHint(country.images[p]?.overpassLocal ?? '')}</span>}
            </button>
          ))}
        </div>
        {image && (
          <div className="map-legend">
            <Legend image={image} part={part} />
          </div>
        )}
      </div>
      <aside className="country__panel" aria-labelledby="country-title">
        <h1 id="country-title" className="country__title">
          {t.title}
        </h1>
        <p className="country__lead">{t.lead(country.cities.length, periodWords(country.period, locale))}</p>
        {detailed.length > 0 && <p className="country__lead">{t.detailed(detailed.map((c) => cityLabel(c, locale)).join(', '))}</p>}
        {s.mean !== null && <p className="country__summary">{t.summary(s.warmer, s.total, formatDegSigned(s.mean))}</p>}
        {part === 'day' && country.cities.some((c) => (c.day?.suhi ?? 0) < 0) && <p className="factors__note">{t.coolNote}</p>}
        <h2 className="factors__title">{t.rankLabel}</h2>
        <ol className="country__rows">
          {rows.map((city) => (
            <Row key={city.id} city={city} part={part} scale={scale} active={city.id === active} onActive={setActive} />
          ))}
        </ol>
        <p className="factors__note">{t.detailNote}</p>
        <details className="data-status">
          <summary className="data-status__summary">{t.methodTitle}</summary>
          <p className="data-status__coverage">{locale === 'en' ? country.method : country.methodRu}</p>
          <p className="data-status__note">{t.source(country.product, country.border)}</p>
        </details>
      </aside>
    </main>
  );
}

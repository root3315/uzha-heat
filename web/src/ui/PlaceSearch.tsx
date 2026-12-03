import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import type { CityDetail, CitySummary } from '../data/contract';
import { cityName, districtName } from '../domain/dataTexts';
import { cityOf, formatLonLat, parseCoordinates, ringCentre, searchPlaces, type PlaceCandidate } from '../domain/findPlace';
import type { NamedPoint } from '../domain/placeName';
import { PEOPLE_TEXTS } from '../domain/people.texts';
import type { LonLat } from '../domain/transect';
import { useLocale } from './locale';
import { FIND_TEXTS } from './ui.texts';

interface PlaceSearchProps {
  detail: CityDetail;
  cities: readonly CitySummary[];
  /** Names the basemap has loaded so far; asked on each search, since tiles keep coming in. */
  basemapPlaces(): NamedPoint[];
  /** A point in this city: fly there and open it. */
  onPlace(point: LonLat): void;
  /** A point in another city, or that city itself: open it there. */
  onCity(cityId: string, point: LonLat | null): void;
}

function cityCandidates(detail: CityDetail, cities: readonly CitySummary[], locale: 'en' | 'ru'): PlaceCandidate[] {
  const districts = detail.districts.flatMap((d) => {
    const ring = d.geometry.type === 'Polygon' ? d.geometry.coordinates[0] : d.geometry.coordinates[0]?.[0];
    return ring ? [{ name: districtName(d.name, locale), kind: 'district' as const, point: ringCentre(ring) }] : [];
  });
  const facilities = detail.facilities.flatMap((f) => (f.name ? [{ name: f.name, kind: 'facility' as const, point: [f.lon, f.lat] as LonLat }] : []));
  const towns = cities.flatMap((c) => [c.name, c.nameEn].map((name) => ({ name, kind: 'city' as const, point: c.center, cityId: c.id })));
  return [...towns, ...districts, ...facilities];
}

/** One field for a name or coordinates, with suggestions under it as the reader types (app spec, section 3). */
export function PlaceSearch({ detail, cities, basemapPlaces, onPlace, onCity }: PlaceSearchProps) {
  const locale = useLocale();
  const t = FIND_TEXTS[locale];
  const facilityWord = PEOPLE_TEXTS[locale].facilities;
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const fixed = useMemo(() => cityCandidates(detail, cities, locale), [detail, cities, locale]);

  const options = useMemo<PlaceCandidate[]>(() => {
    const point = parseCoordinates(query);
    if (point) return [{ name: formatLonLat(point), kind: 'coordinates', point }];
    const neighbourhoods = basemapPlaces().map((p) => ({ name: p.name, kind: 'neighbourhood' as const, point: p.point }));
    return searchPlaces(query, [...fixed, ...neighbourhoods]);
  }, [query, fixed, basemapPlaces]);

  const kindLabel = (option: PlaceCandidate) => {
    if (option.kind === 'facility') {
      const type = detail.facilities.find((f) => f.name === option.name)?.type;
      return type ? facilityWord[type] : t.kinds.facility;
    }
    return t.kinds[option.kind];
  };

  const choose = (option: PlaceCandidate) => {
    setQuery('');
    setActive(0);
    if (option.kind === 'city' && option.cityId) {
      if (option.cityId !== detail.city.id) onCity(option.cityId, null);
      setMessage(null);
      return;
    }
    const city = cityOf(option.point, cities, detail.city.id);
    if (!city) {
      setMessage(t.outside(cities.map((c) => cityName(c, locale)).join(', ')));
      return;
    }
    setMessage(null);
    if (city.id === detail.city.id) onPlace(option.point);
    else onCity(city.id, option.point);
  };

  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!options.length) return;
      setActive((i) => (i + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
    } else if (event.key === 'Enter') {
      const option = options[active];
      if (option) {
        event.preventDefault();
        choose(option);
      } else if (query.trim().length >= 2) setMessage(t.nothing);
    } else if (event.key === 'Escape' && query) {
      event.stopPropagation();
      setQuery('');
    }
  };

  const open = focused && options.length > 0;
  // Say so as soon as a real word finds nothing, rather than closing the list without a word.
  const note = message ?? (focused && query.trim().length >= 3 && !options.length ? t.nothing : null);
  return (
    <div className="find">
      <label className="visually-hidden" htmlFor={`${listId}-field`}>
        {t.label}
      </label>
      <input
        id={`${listId}-field`}
        className="find__field"
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={t.placeholder}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setMessage(null);
        }}
        onKeyDown={onKey}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {open && (
        <ul id={listId} className="find__list" role="listbox" aria-label={t.label}>
          {options.map((option, i) => (
            <li
              key={`${option.kind}-${option.name}-${i}`}
              id={`${listId}-${i}`}
              className="find__option"
              role="option"
              aria-selected={i === active}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(option)}
            >
              <span>{option.name}</span>
              <span className="find__kind">{kindLabel(option)}</span>
            </li>
          ))}
        </ul>
      )}
      {note && (
        <p className="find__message" role="status">
          {note}
        </p>
      )}
    </div>
  );
}

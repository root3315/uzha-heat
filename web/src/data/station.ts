/** `station.json`: the model's ERA5 weather against a weather station (python -m pipeline.station_check). */
import { isNumber, isObject } from './parse';

export interface Comparison {
  n: number;
  era5: number;
  station: number;
  /** ERA5 minus station. */
  bias: number;
  mae: number;
}

export interface StationCheck {
  city: string;
  station: { id: string; name: string; nameRu: string; elevationM: number | null };
  source: string;
  overpass: { airC: Comparison | null; humidityPct: Comparison | null; windMs: Comparison | null };
  summer: { airC: Comparison | null; airMaxC: Comparison | null };
}

function comparison(v: unknown): Comparison | null {
  if (!isObject(v)) return null;
  const { n, era5, station, bias, mae } = v;
  return isNumber(n) && isNumber(era5) && isNumber(station) && isNumber(bias) && isNumber(mae) ? { n, era5, station, bias, mae } : null;
}

export function parseStation(raw: unknown): StationCheck | null {
  if (!isObject(raw) || typeof raw.city !== 'string' || !isObject(raw.station) || !isObject(raw.overpass) || !isObject(raw.summer)) return null;
  const s = raw.station;
  if (typeof s.id !== 'string' || typeof s.name !== 'string') return null;
  return {
    city: raw.city,
    station: { id: s.id, name: s.name, nameRu: typeof s.nameRu === 'string' ? s.nameRu : s.name, elevationM: isNumber(s.elevationM) ? s.elevationM : null },
    source: typeof raw.source === 'string' ? raw.source : '',
    overpass: { airC: comparison(raw.overpass.airC), humidityPct: comparison(raw.overpass.humidityPct), windMs: comparison(raw.overpass.windMs) },
    summer: { airC: comparison(raw.summer.airC), airMaxC: comparison(raw.summer.airMaxC) },
  };
}

let station: Promise<StationCheck | null> | null = null;

/** Fetched once; null when the file is missing or unreadable. */
export function loadStation(base = import.meta.env.BASE_URL): Promise<StationCheck | null> {
  station ??= fetch(`${base}data/station.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then(parseStation)
    .catch(() => null);
  return station;
}

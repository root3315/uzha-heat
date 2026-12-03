import type { Comparison, StationCheck as Check } from '../data/station';
import { loadStation } from '../data/station';
import { useAsync } from './hooks';
import { useFormats, useLocale } from './locale';
import { STATION_TEXTS } from './station.texts';

type Unit = 'deg' | 'pct' | 'ms';

/** ERA5, the weather the model is driven by, against a real station at the same hours. */
export function StationCheck({ cityId }: { cityId: string }) {
  const locale = useLocale();
  const t = STATION_TEXTS[locale];
  const { formatNumber, formatDeg, formatDegSigned } = useFormats();
  const state = useAsync(loadStation, []);
  const check: Check | null = state.status === 'ready' ? state.data : null;
  if (!check || check.city !== cityId) return null;
  const value = (v: number, unit: Unit) => (unit === 'deg' ? formatDeg(v) : unit === 'pct' ? `${formatNumber(v, 0)} %` : `${formatNumber(v, 1)} ${t.ms}`);
  const signed = (v: number, unit: Unit) =>
    unit === 'deg' ? formatDegSigned(v) : `${v >= 0 ? '+' : '−'}${unit === 'pct' ? `${formatNumber(Math.abs(v), 0)} ${t.points}` : value(Math.abs(v), unit)}`;
  const row = (label: string, c: Comparison | null, unit: Unit) =>
    c && (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{t.row(value(c.era5, unit), value(c.station, unit), signed(c.bias, unit), formatNumber(c.n, 0))}</dd>
      </div>
    );
  const name = locale === 'en' ? check.station.name : check.station.nameRu;
  const air = check.overpass.airC;
  return (
    <section className="station-check">
      <h2 className="method__subtitle">{t.title}</h2>
      <p>{t.intro(name, check.station.id, check.station.elevationM)}</p>
      <dl className="method__factors">
        {row(t.overpassAir, check.overpass.airC, 'deg')}
        {row(t.overpassHumidity, check.overpass.humidityPct, 'pct')}
        {row(t.overpassWind, check.overpass.windMs, 'ms')}
        {row(t.summerAir, check.summer.airC, 'deg')}
        {row(t.summerMax, check.summer.airMaxC, 'deg')}
      </dl>
      {air && <p>{t.reading(formatDeg(Math.abs(air.bias)), air.bias < 0)}</p>}
      <p className="about__source">{check.source}</p>
    </section>
  );
}

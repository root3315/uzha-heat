import type { CityPasses } from '../data/passes';
import { sceneDay } from '../domain/measured';
import { useFormats, useLocale } from './locale';
import { PASSES_TEXTS } from './passes.texts';

interface PassPickerProps {
  passes: CityPasses;
  index: number;
  onPick(index: number): void;
}

/** "Nov 2026" for a bar's tip and its axis. */
const monthOf = (iso: string, locale: 'en' | 'ru') =>
  new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

/**
 * Which Landsat pass the map shows, and how alike each month is to the summer map: a bar per pass, oldest on the left,
 * as tall as its r with the summer cells. A click on a bar shows that month.
 */
export function PassPicker({ passes, index, onPick }: PassPickerProps) {
  const locale = useLocale();
  const t = PASSES_TEXTS[locale];
  const { formatNumber, formatPercent, formatTemp } = useFormats();
  const pass = passes.passes[index];
  if (!pass) return null;
  const r = (value: number) => (Number.isFinite(value) ? formatNumber(value, 2) : '—');
  const kept = (value: number) => (Number.isFinite(value) ? formatPercent(value / 100) : '—');
  const oldestFirst = passes.passes.map((p, i) => ({ p, i })).reverse();
  return (
    <div className="pass-picker">
      <label className="pass-picker__choose">
        <span className="layer-key__unit">{t.choose}</span>
        <select value={index} onChange={(event) => onPick(Number(event.target.value))}>
          {passes.passes.map((p, i) => (
            <option key={p.time} value={i}>
              {sceneDay(p.time, locale)} · r {r(p.r)}
            </option>
          ))}
        </select>
      </label>
      <div className="pass-picker__chart" role="group" aria-label={t.chart}>
        {oldestFirst.map(({ p, i }) => {
          const label = t.bar(monthOf(p.time, locale), r(p.r), kept(p.hotKept));
          return (
            <button
              key={p.time}
              type="button"
              className="pass-picker__bar"
              aria-pressed={i === index}
              aria-label={label}
              title={label}
              onClick={() => onPick(i)}
            >
              <span style={{ height: `${Math.max(0, Number.isFinite(p.r) ? p.r : 0) * 100}%` }} />
            </button>
          );
        })}
      </div>
      <p className="layer-key__note">
        {t.likeSummer(r(pass.r))} {t.hotKept(kept(pass.hotKept))} {t.mean(formatTemp(pass.mean), kept(pass.cellsSeen))}
      </p>
      <p className="layer-key__note">{t.tryLines}</p>
    </div>
  );
}

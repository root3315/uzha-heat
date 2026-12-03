import type { IslandStat } from '../domain/stats';
import { ANALYSIS_TEXTS } from './analysis.texts';
import { useLocale } from './locale';

interface Option<T extends string> {
  value: T;
  label: string;
}

/** Two or three pills, one of them pressed: a choice that is always visible and one tap to change. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Option<T>[]; onChange(value: T): void }) {
  return (
    <span className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" className="pill pill--small" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </span>
  );
}

/** Median or average for the heat island: one state for the city and the reader's area alike. */
export function StatSwitch({ stat, onChange }: { stat: IslandStat; onChange(stat: IslandStat): void }) {
  const t = ANALYSIS_TEXTS[useLocale()];
  return (
    <Segmented
      label={t.statLabel}
      value={stat}
      options={[
        { value: 'median', label: t.median },
        { value: 'mean', label: t.mean },
      ]}
      onChange={onChange}
    />
  );
}

/** Which factor groups the attribution includes: a folded list of checkboxes, "6 of 8" on its line while folded. */
export function GroupToggles({ groups, excluded, onToggle }: { groups: { id: string; label: string }[]; excluded: ReadonlySet<string>; onToggle(id: string): void }) {
  const t = ANALYSIS_TEXTS[useLocale()];
  if (groups.length < 2) return null;
  const included = groups.filter((group) => !excluded.has(group.id)).length;
  return (
    <details className="toggles">
      <summary className="toggles__summary">
        {t.include}: {included}/{groups.length}
      </summary>
      <fieldset className="toggles__list">
        <legend className="visually-hidden">{t.includeLabel}</legend>
        {groups.map((group) => (
          <label key={group.id} className="toggles__item">
            <input type="checkbox" checked={!excluded.has(group.id)} onChange={() => onToggle(group.id)} />
            {group.label}
          </label>
        ))}
      </fieldset>
    </details>
  );
}

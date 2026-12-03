import { useMemo, useRef, useState } from 'react';
import { loadPhysics, loadSeb } from '../data/load';
import type { PhysicsScenario } from '../data/physics';
import type { SebCity } from '../data/seb';
import { dialDefault, dialFrom, MEASURE_DIALS, MEASURE_IDS, withDial, type MeasureId, type MeasureSummary } from '../domain/areaMeasures';
import type { CityModel } from '../domain/cityModel';
import { assumptionTexts, scenarioLabel } from '../domain/physics';
import { AREA_MEASURE_TEXTS } from './areaMeasure.texts';
import { useAreaMeasure, type AreaMeasureState } from './areaMeasureRun';
import { useAsync } from './hooks';
import { useFormats, useLocale } from './locale';
import { Slider } from './WhatIf';

interface BodyProps {
  model: CityModel;
  /** The measure to start on; cool roofs when none is asked for. */
  initial: MeasureId | null;
  cells: readonly number[];
  seb: SebCity;
  scenarios: readonly PhysicsScenario[];
}

/** The measure picked, its one setting on a slider, the three changes and what is assumed. */
function MeasureBody({ model, cells, seb, scenarios, initial }: BodyProps) {
  const locale = useLocale();
  const t = AREA_MEASURE_TEXTS[locale];
  const { formatNumber, formatPercent } = useFormats();
  const [measure, setMeasure] = useState<MeasureId>(initial ?? 'cool_roofs');
  const [moved, setMoved] = useState<number | null>(null);
  const scenario = scenarios.find((s) => s.id === measure);
  const dial = MEASURE_DIALS[measure];
  const from = useMemo(() => dialFrom(measure, seb, cells, scenario?.settings), [measure, seb, cells, scenario]);
  const value = moved ?? dialDefault(measure, scenario?.settings, from);
  const settings = useMemo(() => withDial(measure, scenario?.settings, value), [measure, scenario, value]);
  const { inside } = model;
  const cityCells = useMemo(() => inside.filter(Boolean).length, [inside]);
  const state = useAreaMeasure(useMemo(() => ({ seb, cells, inCity: (cell: number) => inside[cell] ?? false, cityCells, measure, settings }), [seb, cells, inside, cityCells, measure, settings]));
  const say = dial.kind === 'share' ? formatPercent : (v: number) => formatNumber(v, 2);
  const words = t.dials[measure];
  const assumptions = scenario ? assumptionTexts({ ...scenario, settings }, locale) : [];

  const pick = (id: MeasureId) => {
    setMeasure(id);
    setMoved(null);
  };

  return (
    <>
      <div className="area-measure__pick" role="group" aria-label={t.pick}>
        {MEASURE_IDS.map((id) => (
          <button key={id} type="button" className="pill pill--small" aria-pressed={id === measure} onClick={() => pick(id)}>
            {scenarioLabel(id, locale)}
          </button>
        ))}
      </div>
      <Slider
        id="area-measure-dial"
        label={words.label}
        from={from}
        to={dial.to}
        step={dial.step}
        value={value}
        say={say}
        spoken={words.spoken}
        limit={t.limits[measure](say(dial.to))}
        onChange={setMoved}
      />
      <MeasureResult state={state} />
      {assumptions.length > 0 && (
        <p className="whatif__caveat">
          {t.assumptionsTitle}: {assumptions.join(' ')}
        </p>
      )}
      <p className="whatif__caveat">{t.caveat}</p>
    </>
  );
}

const tone = (value: number) => (value < 0 ? 'num--cool' : value > 0 ? 'num--hot' : '');

function MeasureResult({ state }: { state: AreaMeasureState | null }) {
  const t = AREA_MEASURE_TEXTS[useLocale()];
  const { formatNumber, formatPercent, formatDegSigned } = useFormats();
  // The last answer stays, dimmed, while the next one is solved: the block neither empties nor jumps under a slider.
  const last = useRef<MeasureSummary | null>(null);
  if (state?.status === 'ready') last.current = state.summary;
  // Hundredths for the small changes (the city's), tenths once a change reaches a degree.
  const deg = (v: number) => formatDegSigned(v, Math.abs(v) < 0.995 ? 2 : 1);
  const computing = !state || state.status === 'computing';
  if (computing && !last.current) {
    const progress = state && state.status === 'computing' && state.total > 0 ? t.computing(formatNumber(state.done, 0), formatNumber(state.total, 0)) : '';
    return (
      <p className="whatif__status" aria-live="polite">
        {progress || '…'}
      </p>
    );
  }
  if (state?.status === 'failed') return <p className="whatif__status">{t.failed}</p>;
  const summary = state?.status === 'ready' ? state.summary : (last.current as MeasureSummary);
  if (summary.solved === 0) return <p className="whatif__status">{t.noneSolved}</p>;
  if (summary.treated === null) return <p className="whatif__status">{t.nothing}</p>;
  const figures: [string, number][] = [
    [t.treated, summary.treated],
    [t.area, summary.area],
    [t.city, summary.city],
  ];
  return (
    <div className={computing ? 'area-measure__result is-stale' : 'area-measure__result'} aria-live="polite" aria-busy={computing}>
      <dl className="area__figures">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={`num ${tone(value)}`}>{deg(value)}</dd>
          </div>
        ))}
      </dl>
      <p className="factors__note">
        {t.shares(formatPercent(summary.treatedShare), formatPercent(summary.cityShare))}
        {summary.solved < summary.cells && ` ${t.solved(formatNumber(summary.solved, 0), formatNumber(summary.cells, 0))}`}
      </p>
    </div>
  );
}

function MeasureLoader({ model, cells, scenarios, initial }: Omit<BodyProps, 'seb'>) {
  const t = AREA_MEASURE_TEXTS[useLocale()];
  const id = model.detail.city.id;
  const seb = useAsync(() => loadSeb(id), [id]);
  if (seb.status === 'loading') return <p className="whatif__status">{t.loading}</p>;
  if (seb.status === 'error') return <p className="whatif__status">{t.failed}</p>;
  return <MeasureBody model={model} cells={cells} seb={seb.data} scenarios={scenarios} initial={initial} />;
}

/**
 * "Try a measure here": one of the city-wide scenarios applied only to the drawn area's cells, re-solved by the physics
 * model in a worker. Offered where the city's physics is published; its inputs load the first time it is opened.
 */
export function AreaMeasure({ model, cells, measure = null }: { model: CityModel; cells: readonly number[]; measure?: MeasureId | null }) {
  // A link that names a measure opens on it.
  const [open, setOpen] = useState(measure !== null);
  const t = AREA_MEASURE_TEXTS[useLocale()];
  const physics = useAsync(loadPhysics, []);
  if (physics.status === 'loading') return null;
  const city = physics.status === 'ready' ? physics.data[model.detail.city.id] : undefined;
  if (!city) return <p className="factors__note area-measure__none">{t.unpublished}</p>;
  return (
    <details className="whatif area-measure" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="whatif__summary">
        <span className="whatif__title">{t.title}</span>
        <span className="whatif__hint">
          {t.hint}
          <svg className="whatif__chevron" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M2 3.5 5 6.5 8 3.5" />
          </svg>
        </span>
      </summary>
      {open && (
        <div className="whatif__body">
          <MeasureLoader model={model} cells={cells} scenarios={city.scenarios} initial={measure} />
        </div>
      )}
    </details>
  );
}

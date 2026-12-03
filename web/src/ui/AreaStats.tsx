import { useMemo } from 'react';
import type { LonLat } from '../data/contract';
import { isNegligible } from '../domain/answers';
import { causeLabel, causeWords } from '../domain/causes';
import type { CityModel } from '../domain/cityModel';
import { areaStats } from '../domain/drawnArea';
import type { MeasureId } from '../domain/areaMeasures';
import { AreaMeasure } from './AreaMeasure';
import { AREA_TEXTS } from './drawnArea.texts';
import { CauseIcon } from './icons';
import { useFormats, useLocale } from './locale';
import { directionOf, HatchSwatch } from './patterns';

/** The panel lists this many causes of the area, as it does for a place. */
const TOP_CAUSES = 5;

/** What the reader's own area holds: its cells, its temperature, its heat island against a ring, its factors and causes. */
export function AreaStats({ model, area, measure = null, onClear }: { model: CityModel; area: readonly LonLat[]; measure?: MeasureId | null; onClear(): void }) {
  const locale = useLocale();
  const t = AREA_TEXTS[locale];
  const { formatNumber, formatTemp, formatDegSigned, formatPercent, formatFactorValue } = useFormats();
  const { detail } = model;
  const stats = useMemo(() => areaStats(detail, area, model.source.toMetres, model.inside), [detail, area, model]);
  const featureByKey = new Map(detail.features.map((f) => [f.key, f]));
  const causes = stats.causes.filter((c) => !isNegligible(c.value)).slice(0, TOP_CAUSES);
  const n = (v: number) => formatNumber(v, 0);
  const km2 = formatNumber(stats.areaKm2, stats.areaKm2 < 10 ? 2 : 1);
  const { island } = stats;

  return (
    <section className="area" aria-label={t.title}>
      <div className="area__head">
        <h2 className="factors__title">{t.title}</h2>
        <button type="button" className="pill pill--small" onClick={onClear}>
          {t.clear}
        </button>
      </div>
      <p className="factors__intro num">{t.size(km2, n(stats.cells), n(stats.valid), formatPercent(stats.coverage))}</p>
      {stats.valid === 0 ? (
        <p className="factors__lead">{t.noData}</p>
      ) : (
        <>
          <dl className="area__figures">
            <div>
              <dt>{t.mean}</dt>
              <dd className="num">{formatTemp(stats.mean)}</dd>
            </div>
            <div>
              <dt>{t.median}</dt>
              <dd className="num">{formatTemp(stats.median)}</dd>
            </div>
            <div>
              <dt>{t.island}</dt>
              <dd className={`num ${island.value === null ? 'area__none' : island.value >= 0 ? 'num--hot' : 'num--cool'}`}>
                {island.value === null ? t.unavailable : formatDegSigned(island.value)}
              </dd>
            </div>
          </dl>
          {stats.weak && <p className="factors__lead">{t.weak(stats.valid)}</p>}
          <p className="factors__note">
            {island.value !== null && island.ringMedian !== null
              ? t.islandHow(formatTemp(stats.median), formatTemp(island.ringMedian), n(island.ringCells))
              : t.islandNone(stats.valid, island.ringCells)}
          </p>
          {stats.factors.length > 0 && (
            <>
              <h3 className="factors__subtitle">{t.factorsTitle}</h3>
              <table className="area__compare">
                <thead>
                  <tr>
                    <td />
                    <th scope="col">{t.here}</th>
                    <th scope="col">{t.city}</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.factors.map((factor) => {
                    const feature = featureByKey.get(factor.key) ?? { unit: '' };
                    const say = (v: number) => (Number.isFinite(v) ? formatFactorValue(feature, v) : t.unavailable);
                    return (
                      <tr key={factor.key}>
                        <th scope="row">
                          <CauseIcon cause={factor.key} size={18} />
                          {t.factor[factor.key as keyof typeof t.factor] ?? factor.key}
                        </th>
                        <td className="num">{say(factor.inside)}</td>
                        <td className="num">{say(factor.city)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
          {causes.length > 0 && (
            <>
              <h3 className="factors__subtitle">{t.causesTitle}</h3>
              <ul className="rest__list">
                {causes.map((cause) => (
                  <li key={cause.key}>
                    <HatchSwatch hatch={cause.key} direction={directionOf(cause.value)} />
                    <span className="rest__label">
                      <CauseIcon cause={cause.key} size={18} />
                      {causeLabel(causeWords(featureByKey.get(cause.key) ?? { key: cause.key, label: cause.key, unit: '' }, locale), cause.value)}
                    </span>
                    <span className={`num num--${cause.value >= 0 ? 'hot' : 'cool'}`}>{formatDegSigned(cause.value)}</span>
                  </li>
                ))}
              </ul>
              <p className="factors__note">{t.causesNote}</p>
            </>
          )}
          <p className="factors__note">
            {t.coverageNote} {t.surfaceNote}
          </p>
          <AreaMeasure model={model} cells={stats.insideCells} measure={measure} />
        </>
      )}
    </section>
  );
}

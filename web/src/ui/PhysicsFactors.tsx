import { useId, type ReactNode } from 'react';
import { loadPhysics } from '../data/load';
import type { CityPhysics } from '../data/physics';
import { barSpan, factorChart, NEGLIGIBLE_K, residuals, strongest, type FactorChart } from '../domain/physicsFactors';
import { useAsync } from './hooks';
import { useFormats, useLocale } from './locale';
import { directionOf, HatchSwatch, usePatternFill } from './patterns';
import { PHYSICS_FACTOR_TEXTS } from './physicsFactors.texts';

const BAR_HEIGHT = 14;

/** One bar off the middle axis: right warms, left cools. Other and the totals are plain ink, the groups hatched. */
function DivergingBar({ value, scale, fill, label }: { value: number; scale: number; fill: string; label: string }) {
  const { x, width } = barSpan(value, scale);
  return (
    <svg className="factors__bar" width="100%" height={BAR_HEIGHT + 2} role="img" aria-label={label}>
      <line className="factors__axis" x1="50%" x2="50%" y1="0" y2={BAR_HEIGHT + 2} />
      {width > 0 && <rect className="factors__fill" x={`${x * 100}%`} y="1" height={BAR_HEIGHT} width={`max(2px, ${width * 100}%)`} style={{ fill }} />}
    </svg>
  );
}

function Row({ label, value, scale, fill, swatch, note, total }: { label: string; value: number; scale: number; fill: string; swatch?: ReactNode; note?: string; total?: boolean }) {
  const { formatDegSigned } = useFormats();
  const said = formatDegSigned(value, 2);
  const tone = Math.abs(value) < NEGLIGIBLE_K ? '' : value > 0 ? 'num--hot' : 'num--cool';
  return (
    <li className={total ? 'factors__row factors__row--total' : 'factors__row'}>
      <p className="factors__head">
        <span className="factors__name">
          {swatch}
          {label}
        </span>
        <span className={`num ${tone}`}>{said}</span>
      </p>
      <DivergingBar value={value} scale={scale} fill={fill} label={`${label}: ${said}`} />
      {note && <p className="factors__note">{note}</p>}
    </li>
  );
}

function Chart({ chart, expanded }: { chart: FactorChart; expanded: boolean }) {
  const locale = useLocale();
  const t = PHYSICS_FACTOR_TEXTS[locale];
  const fill = usePatternFill();
  const { formatDegSigned } = useFormats();
  const deg = (v: number) => formatDegSigned(v, 2);
  return (
    <>
      <p className="factors__axis-key" aria-hidden="true">
        <span>{t.axisCools}</span>
        <span>0</span>
        <span className="factors__axis-warm">{t.axisWarms}</span>
      </p>
      <ul className="factors__list">
        {chart.bars.map((bar) => (
          <Row
            key={bar.id}
            label={bar.label}
            value={bar.value}
            scale={chart.scale}
            fill={fill(bar.hatch, directionOf(bar.value))}
            swatch={<HatchSwatch hatch={bar.hatch} direction={directionOf(bar.value)} />}
            note={bar.id === 'storage' && Math.abs(bar.value) < NEGLIGIBLE_K ? t.storageNote : undefined}
          />
        ))}
        <Row label={t.factors} value={chart.factors} scale={chart.scale} fill="var(--ink)" total />
        <Row label={t.other} value={chart.other} scale={chart.scale} fill="var(--line)" />
        <Row label={t.observed} value={chart.observed} scale={chart.scale} fill="var(--ink)" total />
      </ul>
      <details className="factors__other" open={expanded}>
        <summary>{t.otherOpen}</summary>
        <p>{t.otherSum(deg(chart.observed), deg(chart.factors), deg(chart.other))}</p>
        <ul>
          {chart.modelGap !== null && <li>{t.otherGap(deg(chart.modelGap))}</li>}
          {chart.referenceState !== null && <li>{t.otherReference(deg(chart.referenceState))}</li>}
        </ul>
        <p>{t.otherNot}</p>
      </details>
      <p className="factors__sign">{t.sign}</p>
    </>
  );
}

function Checks({ physics }: { physics: CityPhysics }) {
  const t = PHYSICS_FACTOR_TEXTS[useLocale()];
  const { formatNumber, formatDeg, formatDegSigned } = useFormats();
  const r = residuals(physics);
  return (
    <>
      <h3 className="factors__subtitle">{t.checksTitle}</h3>
      <dl className="factors__checks">
        {r.closed !== null && (
          <div>
            <dt>{t.closure}</dt>
            <dd>{t.closureValue(formatNumber(r.closed * 100, 2))}</dd>
          </div>
        )}
        <div>
          <dt>{t.fit}</dt>
          <dd>{t.fitValue(formatNumber(r.fit.r2, 2), formatDeg(r.fit.mae), formatDegSigned(r.fit.bias))}</dd>
        </div>
        {r.other !== null && (
          <div>
            <dt>{t.remainder}</dt>
            <dd className="num">{formatDegSigned(r.other, 2)}</dd>
          </div>
        )}
      </dl>
    </>
  );
}

/** The city's heat island split by physical factor, or why there is no physics for this city. */
export function PhysicsFactors({ cityId, cityName, titled = true }: { cityId: string; cityName: string; titled?: boolean }) {
  // In the report the block has no title of its own and nothing is folded: paper has no buttons.
  const expanded = !titled;
  const titleId = useId();
  const locale = useLocale();
  const t = PHYSICS_FACTOR_TEXTS[locale];
  const { formatDegSigned } = useFormats();
  const state = useAsync(loadPhysics, []);
  if (state.status !== 'ready') return null;
  const physics = state.data[cityId];
  const chart = physics ? factorChart(physics.budget, locale) : null;
  if (!physics || !chart) {
    return (
      <section className="factors" aria-labelledby={titleId}>
        <h2 id={titleId} className={titled ? 'factors__title' : 'visually-hidden'}>
          {t.title}
        </h2>
        <p className="factors__note">{t.noPhysics(cityName)}</p>
      </section>
    );
  }
  const { warm, cool } = strongest(chart.bars);
  return (
    <section className="factors" aria-labelledby={titleId}>
      <h2 id={titleId} className={titled ? 'factors__title' : 'visually-hidden'}>
        {t.title}
      </h2>
      {titled && <p className="factors__bridge">{t.bridge}</p>}
      <p className="factors__lead">{t.lead(warm?.label ?? null, formatDegSigned(warm?.value ?? 0, 2), cool?.label ?? null, formatDegSigned(cool?.value ?? 0, 2))}</p>
      <p className="factors__intro">{t.intro(cityName, formatDegSigned(chart.observed, 2))}</p>
      <Chart chart={chart} expanded={expanded} />
      <h3 className="factors__subtitle">{t.missingTitle}</h3>
      <ul className="factors__missing">
        {t.missing.map((item) => (
          <li key={item.name}>
            <strong>{item.name}</strong> — {item.why}
          </li>
        ))}
      </ul>
      <Checks physics={physics} />
      <p className="factors__note">{t.estimate}</p>
    </section>
  );
}

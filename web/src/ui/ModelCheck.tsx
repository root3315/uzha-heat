import { useEffect, useMemo, useState } from 'react';
import type { CityDetail } from '../data/contract';
import type { Skill } from '../data/physics';
import { binShade, densityGrid, fitStats, scoresAgree } from '../domain/modelCheck';
import { solveCityPhysics, type SolvedPhysics } from './cityPhysics';
import { useFormats, useLocale } from './locale';
import { MODEL_CHECK_TEXTS } from './modelCheck.texts';

const SIZE = 300;
const PAD = { left: 40, bottom: 34, top: 8, right: 8 };

/** The physics model against Landsat, every cell of the city: a density square, the 1:1 line and the numbers. */
export function ModelCheck({ detail, outOfFold, fittedParams }: { detail: CityDetail; outOfFold: Skill; fittedParams: number | null }) {
  const locale = useLocale();
  const t = MODEL_CHECK_TEXTS[locale];
  const { formatNumber, formatDeg, formatDegSigned } = useFormats();
  const [solved, setSolved] = useState<SolvedPhysics | null | 'failed'>(null);
  useEffect(() => {
    let alive = true;
    solveCityPhysics(detail).then(
      (s) => alive && setSolved(s),
      () => alive && setSolved('failed'),
    );
    return () => {
      alive = false;
    };
  }, [detail]);

  const ready = solved && solved !== 'failed' ? solved : null;
  const grid = useMemo(() => (ready ? densityGrid(detail.cells.lst, ready.cells.tModel) : null), [ready, detail]);
  const stats = useMemo(() => (ready ? fitStats(detail.cells.lst, ready.cells.tModel) : null), [ready, detail]);

  if (solved === 'failed') return <p className="factors__note">{t.failed}</p>;
  if (!grid || !stats) return <p className="factors__note">{t.computing}</p>;

  const inner = SIZE - PAD.left - PAD.right;
  const cell = inner / grid.bins;
  const scale = (v: number) => ((v - grid.min) / (grid.max - grid.min)) * inner;
  const step = grid.max - grid.min > 12 ? 5 : 2;
  const ticks: number[] = [];
  for (let v = Math.ceil(grid.min / step) * step; v <= grid.max; v += step) ticks.push(v);
  const bins: { x: number; y: number; shade: number }[] = [];
  grid.counts.forEach((count, i) => {
    if (count) bins.push({ x: i % grid.bins, y: Math.floor(i / grid.bins), shade: binShade(count, grid.maxCount) });
  });
  return (
    <figure className="model-check">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width="100%" role="img" aria-label={t.alt(formatNumber(stats.r2, 2), formatDeg(stats.mae))}>
        <g transform={`translate(${PAD.left},${PAD.top})`}>
          <rect className="model-check__frame" x="0" y="0" width={inner} height={inner} />
          {bins.map(({ x, y, shade }) => (
            <rect key={`${x}-${y}`} x={x * cell} y={inner - (y + 1) * cell} width={cell + 0.3} height={cell + 0.3} className="model-check__bin" style={{ opacity: shade }} />
          ))}
          <line className="model-check__diagonal" x1="0" y1={inner} x2={inner} y2="0" />
          {ticks.map((v) => (
            <g key={v}>
              <text className="model-check__tick" x={scale(v)} y={inner + 14} textAnchor="middle">
                {formatNumber(v, 0)}°
              </text>
              <text className="model-check__tick" x={-6} y={inner - scale(v) + 3} textAnchor="end">
                {formatNumber(v, 0)}°
              </text>
            </g>
          ))}
          <text className="model-check__axis" x={inner / 2} y={inner + 30} textAnchor="middle">
            {t.xAxis}
          </text>
          <text className="model-check__axis" transform={`translate(${-30},${inner / 2}) rotate(-90)`} textAnchor="middle">
            {t.yAxis}
          </text>
        </g>
      </svg>
      <figcaption>
        <dl className="factors__checks">
          <div>
            <dt>{t.heldOut}</dt>
            <dd>{t.stats(formatNumber(outOfFold.r2, 2), formatDeg(outOfFold.mae), formatDegSigned(outOfFold.bias))}</dd>
          </div>
          <div>
            <dt>{t.allCells(formatNumber(stats.n, 0), formatNumber(detail.cells.lst.length, 0))}</dt>
            <dd>{t.stats(formatNumber(stats.r2, 2), formatDeg(stats.mae), formatDegSigned(stats.bias))}</dd>
          </div>
        </dl>
        <p className="factors__note">
          {scoresAgree(outOfFold, stats) && `${t.agree(fittedParams === null ? null : formatNumber(fittedParams, 0))} `}
          {stats.n < detail.cells.lst.length && `${t.leftOut} `}
          {t.note}
        </p>
      </figcaption>
    </figure>
  );
}

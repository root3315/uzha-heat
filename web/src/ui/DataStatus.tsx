import { memo } from 'react';
import { loadPhysics } from '../data/load';
import type { CityModel } from '../domain/cityModel';
import { coverage, inputRows, STATUSES, type Status } from '../domain/dataStatus';
import { periodText } from '../domain/dataTexts';
import { DATA_STATUS_TEXTS } from './dataStatus.texts';
import { useAsync } from './hooks';
import { useFormats, useLocale } from './locale';
import { useNight } from './mapLayers';

function StatusChip({ status, label }: { status: Status; label: string }) {
  return <span className={`status status--${status}`}>{label}</span>;
}

/** Coverage of the city and the status of every input: what is measured, computed, modelled, assumed or missing. */
export const DataStatus = memo(function DataStatus({ model, open = false }: { model: CityModel; open?: boolean }) {
  const locale = useLocale();
  const t = DATA_STATUS_TEXTS[locale];
  const { formatNumber, formatPercent } = useFormats();
  const { detail } = model;
  const night = useNight(detail.city.id);
  const physics = useAsync(loadPhysics, []);
  const hasPhysics = physics.status === 'ready' && physics.data[detail.city.id] !== undefined;
  const rows = inputRows({ night: night !== null, physics: hasPhysics, population: detail.cells.pop !== undefined });
  const c = coverage(detail.cells.lst, model.inside);
  const n = (v: number) => formatNumber(v, 0);
  return (
    <details className="data-status" open={open}>
      <summary className="data-status__summary">{t.title}</summary>
      <p className="data-status__coverage">
        {t.coverage(n(c.valid), n(c.cells), formatPercent(c.share), n(c.inside), n(c.ring), detail.period.lstScenes, periodText(detail.period.label, locale))}
      </p>
      <p className="data-status__note">{t.cellNote}</p>
      <ul className="data-status__key">
        {STATUSES.map((status) => (
          <li key={status}>
            <StatusChip status={status} label={t.status[status]} /> {t.statusNote[status]}
          </li>
        ))}
      </ul>
      <dl className="data-status__inputs">
        {rows.map((row) => (
          <div key={row.id}>
            <dt>
              {t.inputs[row.id].name}
              <StatusChip status={row.status} label={t.status[row.status]} />
            </dt>
            <dd>{t.inputs[row.id].source}</dd>
          </div>
        ))}
      </dl>
      {physics.status === 'ready' && !hasPhysics && <p className="data-status__note">{t.physicsMissing}</p>}
    </details>
  );
});

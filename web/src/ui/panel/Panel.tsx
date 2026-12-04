import { measuredLine } from '../../domain/measured';
import type { ReactNode } from 'react';
import type { LonLat } from '../../data/contract';
import type { Advice } from '../../domain/answers';
import { capitalize } from '../../domain/phrase';
import type { Evidence as EvidenceData } from '../../domain/recommendations';
import type { CityModel } from '../../domain/cityModel';
import type { MapMark } from '../../map/CityMap';
import { cityName } from '../../domain/dataTexts';
import { useFormats, useLocale } from '../locale';
import type { CauseRow, PanelContent } from '../panelContent';
import { EnergyBlock, useEnergyIsEstimate } from '../Energy';
import { ExposureBlock } from '../Exposure';
import { CauseIcon } from '../icons';
import { directionOf, HatchSwatch, usePatternFill } from '../patterns';
import { Phrase } from '../Phrase';
import { DataStatus } from '../DataStatus';
import { PhysicsFactors } from '../PhysicsFactors';
import { PlantingPlanBlock } from '../PlantingPlan';
import { SurfacesBlock } from '../Surfaces';
import { WhatIfBlock } from '../WhatIf';
import { Ramp } from './Ramp';
import type { IslandStat } from '../../domain/stats';
import { ANALYSIS_TEXTS } from '../analysis.texts';
import { GroupToggles, StatSwitch } from '../AnalysisControls';

/** The reader's analysis choices and how to change them; without them (the report) nothing can be changed. */
export interface PanelAnalysis {
  onStat(stat: IslandStat): void;
  excluded: ReadonlySet<string>;
  onToggle(group: string): void;
}

interface PanelProps {
  model: CityModel;
  content: PanelContent;
  /** Small controls above the title: the city switcher, "whole city", the report link. */
  header: ReactNode;
  footer?: ReactNode;
  /** The reader's own drawn area, first under the header while it is there. */
  area?: ReactNode;
  /** In the report every cause is listed, nothing is folded. */
  expanded?: boolean;
  /** Opens a place on the map; without it the city view has no "where to plant first". */
  onPick?: (point: LonLat) => void;
  /** Hands the planting places to the map as numbered marks. */
  onPlan?: (marks: MapMark[] | null) => void;
  /** "Where to plant first" starts open: its places are on the map, or the reader has room and has not closed it. */
  planOpen?: boolean;
  analysis?: PanelAnalysis;
}

/** The city's heat island by the chosen statistic, under the figure, with the switch between median and average. */
function IslandLine({ content, cityLabel, onStat }: { content: PanelContent; cityLabel: string; onStat?: (stat: IslandStat) => void }) {
  const t = ANALYSIS_TEXTS[useLocale()];
  const { formatDegSigned, formatTemp } = useFormats();
  const { island } = content;
  if (!island) return null;
  return (
    <div className="figure__island">
      <p className="figure__island-row">
        <span>
          {t.island}{' '}
          <span className={`num num--${island.intensity >= 0 ? 'hot' : 'cool'}`}>{formatDegSigned(island.intensity)}</span>
        </span>
        {onStat && <StatSwitch stat={content.stat} onChange={onStat} />}
      </p>
      <p className="factors__note">{t.islandHow(content.stat, cityLabel, formatTemp(island.inside), formatTemp(island.outside))}</p>
    </div>
  );
}

/** What the factor groups left out carried, now counted as not explained. */
function LeftOut({ leftOut }: { leftOut: NonNullable<PanelContent['leftOut']> }) {
  const t = ANALYSIS_TEXTS[useLocale()];
  const { formatDegSigned } = useFormats();
  return <p className="factors__note">{t.leftStat(leftOut.labels.join(', ').toLowerCase(), formatDegSigned(leftOut.value))}</p>;
}

/** Bars share one scale, so a cause of +2° is visibly half of one of +4°. */
const BAR_SCALE_MIN = 6;

function CauseBar({ row, scale }: { row: CauseRow & { note: string }; scale: number }) {
  const fill = usePatternFill();
  const { formatDegSigned } = useFormats();
  const direction = directionOf(row.value);
  const share = Math.min(1, Math.abs(row.value) / scale);
  return (
    <div className="cause">
      <p className="cause__head">
        <span className="cause__name">
          <CauseIcon cause={row.key} size={22} />
          {row.label}
        </span>
        <span className={`cause__value num num--${direction === 'heats' ? 'hot' : 'cool'}`}>{formatDegSigned(row.value)}</span>
      </p>
      <svg className="cause__bar" width="100%" height="16" role="img" aria-label={`${row.label}: ${formatDegSigned(row.value)}`}>
        <line className="cause__track" x1="0" x2="100%" y1="15.5" y2="15.5" />
        <rect className="cause__fill" x="0.5" y="1" height="14" style={{ width: `calc(${share * 100}% - 1px)`, fill: fill(row.key, direction) }} />
      </svg>
      <p className="cause__note">{row.note}</p>
    </div>
  );
}

function RestRows({ rows }: { rows: CauseRow[] }) {
  const { formatDegSigned } = useFormats();
  return (
    <ul className="rest__list">
      {rows.map((row) => (
        <li key={row.key}>
          <HatchSwatch hatch={row.key} direction={directionOf(row.value)} />
          <span className="rest__label">
            <CauseIcon cause={row.key} size={18} />
            {row.label}
          </span>
          <span className={`num num--${row.value >= 0 ? 'hot' : 'cool'}`}>{formatDegSigned(row.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** What reviews report for the measure, with the link to check it. */
export function Evidence({ evidence }: { evidence: EvidenceData }) {
  return (
    <p className="evidence">
      {capitalize(evidence.finding)}.{' '}
      <a className="text-link" href={evidence.url} target="_blank" rel="noopener">
        {evidence.cite}&nbsp;↗
      </a>
    </p>
  );
}

function AdviceBlock({ advice, expanded }: { advice: Advice; expanded: boolean }) {
  if (advice.kind === 'none') {
    return (
      <div className="advice">
        <p className="advice__reason">
          <Phrase spans={advice.text} />
        </p>
      </div>
    );
  }
  return (
    <div className="advice">
      <p className="advice__title">{advice.title}</p>
      {expanded && (
        <ul className="advice__actions">
          {advice.actions.map((action) => (
            <li key={action}>{action}</li>
          ))}
        </ul>
      )}
      <p className="advice__reason">
        <Phrase spans={advice.reason} />
      </p>
      <Evidence evidence={advice.evidence} />
    </div>
  );
}

export function Panel({ model, content, header, footer, area, expanded = false, onPick, onPlan, planOpen = false, analysis }: PanelProps) {
  const { stats } = model.detail;
  const { formatNumber, formatDegSigned } = useFormats();
  const locale = useLocale();
  const estimate = useEnergyIsEstimate(model.detail.city.id);
  const scale = Math.max(BAR_SCALE_MIN, Math.abs(content.cause?.value ?? 0) * 1.15);
  return (
    <div className="panel">
      <div className="panel__header">{header}</div>
      {area}
      <h1 className={content.isCity ? 'visually-hidden' : 'panel__title'} tabIndex={-1}>
        {content.title}
      </h1>

      {/* The number first: the eye lands on the temperature, the sentence explains it. */}
      <div className="figure">
        <p className="figure__row">
          <span className="figure__value">
            {formatNumber(content.figure)}
            <span className="figure__unit">°C</span>
          </span>
          <span className="figure__caption">{content.figureCaption}</span>
        </p>
        <Ramp levels={model.levels} shares={model.shares} min={stats.lstMin} max={stats.lstMax} value={content.figure} meanMark={content.meanMark} />
        <IslandLine content={content} cityLabel={cityName(model.detail.city, locale)} onStat={analysis?.onStat} />
        <p className="figure__source">{measuredLine(model.detail.period, locale)}</p>
      </div>
      <p className="panel__answer">
        <Phrase spans={content.answer} />
      </p>
      {/* The city's answer to "what to do" right under "where it is hot", before the causes that explain it. */}
      {content.isCity && !expanded && onPick && model.detail.cells.pop && (
        <PlantingPlanBlock detail={model.detail} inside={model.inside} onPick={onPick} onPlan={onPlan} shown={planOpen} />
      )}
      {content.isCity && !expanded && onPick && <ExposureBlock model={model} onPick={onPick} />}

      {content.cause && <CauseBar row={content.cause} scale={scale} />}
      {/* What if right under the main cause: the lever sits next to the reason it moves. */}
      {content.whatIfCell !== null && !expanded && <WhatIfBlock detail={model.detail} cell={content.whatIfCell} />}
      {content.rest &&
        (expanded ? (
          <div className="rest">
            <p className="rest__summary">{content.rest.summary}</p>
            <RestRows rows={content.rest.rows} />
          </div>
        ) : (
          <details className="rest" open={content.isCity}>
            <summary className="rest__summary">{content.rest.summary}</summary>
            <RestRows rows={content.rest.rows} />
          </details>
        ))}
      {content.unexplained && (
        <p className="rest__summary rest__unexplained">
          {content.unexplained.label} · {formatDegSigned(content.unexplained.value)}
        </p>
      )}
      {content.leftOut && <LeftOut leftOut={content.leftOut} />}
      {analysis && !expanded && <GroupToggles groups={content.causeGroups} excluded={analysis.excluded} onToggle={analysis.onToggle} />}
      {content.isCity && (
        <PhysicsFactors cityId={model.detail.city.id} cityName={cityName(model.detail.city, locale)} excluded={analysis?.excluded} onToggle={analysis?.onToggle} stat={content.stat} />
      )}
      {content.whatIfCell !== null && !expanded && <SurfacesBlock detail={model.detail} cell={content.whatIfCell} />}

      {content.energy && (
        <EnergyBlock view={content.energy.view} title={estimate ? content.energy.estimateTitle : content.energy.title} estimate={estimate} />
      )}
      <AdviceBlock advice={content.advice} expanded={expanded} />
      {content.isCity && <DataStatus model={model} open={expanded} />}
      {footer}
    </div>
  );
}

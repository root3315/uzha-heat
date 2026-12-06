import { memo, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { drawableLayers, INK_ALPHA, isInkLayer, isPhysicsLayer, LAYER_SPECS, legendClasses, reasonGroup, type MapLayer, type MapOverlay, type MenuGroup } from '../domain/layers';
import type { Locale } from '../i18n/locale';
import type { PhysicsSolve } from './cityPhysics';
import { ANALYSIS_TEXTS } from './analysis.texts';
import { DATA_STATUS_TEXTS } from './dataStatus.texts';
import { LAYER_TEXTS } from './layers.texts';
import { useFormats, useLocale } from './locale';

function StatusChip({ layer }: { layer: MapLayer }) {
  const status = LAYER_SPECS[layer].status;
  return <span className={`status status--${status}`}>{DATA_STATUS_TEXTS[useLocale()].status[status]}</span>;
}

const Chevron = ({ className }: { className: string }) => (
  <svg className={className} width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
    <path d="M1 1l4 4 4-4" />
  </svg>
);

interface LayerMenuProps {
  menu: readonly MenuGroup[];
  layer: MapLayer;
  onChange(layer: MapLayer): void;
  /** On a phone a grouped select in the chip row; elsewhere a button on the map that opens the grouped list. */
  compact: boolean;
  /** On a wide screen, more buttons on the same row as the layer button (the day and night swipe). */
  beside?: ReactNode;
  /** The second layer over the main one, and how to choose it (app-spec 10.3); without `onTop` there is none. */
  top?: MapLayer | null;
  onTop?: (layer: MapLayer | null) => void;
  /** While the chosen layer is worked out, how far it has got ("· computing 60 %"); null otherwise. */
  status?: string | null;
}

/** The chip's quiet status while its layer is worked out; it shows only once the work has taken a moment. */
function LayerStatus({ status }: { status: string | null }) {
  return (
    <span className="map-layers__status" aria-live="polite">
      {status}
    </span>
  );
}

/** Layers that can go over `layer`: any other that can be drawn, but not a single Landsat pass. */
function topChoices(menu: readonly MenuGroup[], layer: MapLayer): Set<MapLayer> {
  const drawable = new Set(drawableLayers(menu));
  return new Set([...drawable].filter((key) => key !== layer && key !== 'pass'));
}

/** On a phone, "On top" is a second select in the chip row: any other layer that can be drawn, or nothing. */
function TopSelect({ menu, layer, top, onTop }: { menu: readonly MenuGroup[]; layer: MapLayer; top: MapLayer | null; onTop(layer: MapLayer | null): void }) {
  const locale = useLocale();
  const t = LAYER_TEXTS[locale];
  const ta = ANALYSIS_TEXTS[locale];
  const choices = topChoices(menu, layer);
  return (
    <label className="city-switcher">
      <span className="visually-hidden">{ta.onTopLabel}</span>
      <select value={top ?? ''} onChange={(event) => onTop((event.target.value || null) as MapLayer | null)}>
        <option value="">{`${ta.onTop}: ${ta.nothingOnTop.toLowerCase()}`}</option>
        {menu.map((group) => (
          <optgroup key={group.group} label={t.groups[group.group]}>
            {group.items
              .filter((item) => choices.has(item.layer))
              .map((item) => (
                <option key={item.layer} value={item.layer}>
                  {`${ta.onTop}: ${t.short[item.layer]}`}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <Chevron className="city-switcher__chevron" />
    </label>
  );
}

const StackIcon = () => (
  <svg className="map-layers__stack" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M8 2.5l6 3-6 3-6-3z" />
    <path d="M2 9.5l6 3 6-3" />
  </svg>
);

/** In the layers list, beside a layer: put it over the main one, or take it off again. */
function TopToggle({ layer, on, onTop }: { layer: MapLayer; on: boolean; onTop(layer: MapLayer | null): void }) {
  const locale = useLocale();
  const label = `${ANALYSIS_TEXTS[locale].onTop}: ${LAYER_TEXTS[locale].short[layer]}`;
  return (
    <button
      type="button"
      className="map-layers__top-toggle"
      data-layer={layer}
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={() => onTop(on ? null : layer)}
    >
      <StackIcon />
    </button>
  );
}

/** Which quantity the map colours, by group (app-spec 10.2): what the satellites saw, what the model gives, the urban form. */
export function LayerMenu({ menu, layer, onChange, compact, beside, top = null, onTop, status = null }: LayerMenuProps) {
  const t = LAYER_TEXTS[useLocale()];
  if (menu.flatMap((group) => group.items).length < 2) return null;
  if (compact) {
    return (
      <>
      <label className="city-switcher">
        <span className="visually-hidden">{t.switchLabel}</span>
        <select value={layer} onChange={(event) => onChange(event.target.value as MapLayer)}>
          {menu.map((group) => (
            <optgroup key={group.group} label={t.groups[group.group]}>
              {group.items.map(({ layer: key, blocked }) => (
                <option key={key} value={key} disabled={blocked !== null}>
                  {blocked ? `${t.short[key]} (${t.unavailable})` : t.short[key]}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <Chevron className="city-switcher__chevron" />
      </label>
      {status && <LayerStatus status={status} />}
      {onTop && <TopSelect menu={menu} layer={layer} top={top} onTop={onTop} />}
      </>
    );
  }
  return <LayerPopover menu={menu} layer={layer} onChange={onChange} beside={beside} top={top} onTop={onTop} status={status} />;
}

function LayerPopover({ menu, layer, onChange, beside, top = null, onTop, status = null }: Omit<LayerMenuProps, 'compact'>) {
  const locale = useLocale();
  const t = LAYER_TEXTS[locale];
  const ta = ANALYSIS_TEXTS[locale];
  const choices = onTop ? topChoices(menu, layer) : new Set<MapLayer>();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const name = useId();

  // Closes on a click elsewhere and on Escape, which hands the focus back to the button.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="map-layers">
      <div className="map-layers__row">
        <button
          ref={buttonRef}
          type="button"
          className="pill pill--small map-layers__button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen(!open)}
        >
          <span className="map-layers__label">{t.menuButton}</span>
          {t.short[layer]}
          {top && <span className="map-layers__plus">+ {t.short[top]}</span>}
          {status && <LayerStatus status={status} />}
          <Chevron className="map-layers__chevron" />
        </button>
        {beside}
      </div>
      {open && (
        <div id={listId} className="map-layers__list" role="group" aria-label={t.switchLabel}>
          {menu.map((group, index) => {
            const blocked = index === reasonGroup(menu);
            return (
              <fieldset key={group.group} className="map-layers__group">
                <legend className="map-layers__heading">{t.groups[group.group]}</legend>
                {group.items.map((item) => (
                  <div key={item.layer} className={`map-layers__item${item.blocked ? ' is-blocked' : ''}${top === item.layer ? ' is-top' : ''}`}>
                    <label className="map-layers__pick">
                      <input
                        type="radio"
                        name={name}
                        value={item.layer}
                        checked={layer === item.layer}
                        disabled={item.blocked !== null}
                        onChange={() => {
                          onChange(item.layer);
                          setOpen(false);
                        }}
                      />
                      <span className="map-layers__name">{t.short[item.layer]}</span>
                      <StatusChip layer={item.layer} />
                    </label>
                    {onTop && choices.has(item.layer) && <TopToggle layer={item.layer} on={top === item.layer} onTop={onTop} />}
                  </div>
                ))}
                {blocked && <p className="map-layers__reason">{t.noPhysics}</p>}
              </fieldset>
            );
          })}
          {onTop && (
            <p className="map-layers__hint">
              <StackIcon />
              {ta.topHint}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface LayerKeyProps {
  layer: MapLayer;
  /** What is drawn; null while it is being worked out. */
  overlay: MapOverlay | null;
  physics: PhysicsSolve;
  /** Local hour of the Landsat overpass the balance is for. */
  hour: number;
  /** Period of the layer's data, in the reader's language. */
  period: string;
  opacity: number;
  onOpacity(opacity: number): void;
  /** The top layer's key: its buttons (swap, remove) and why it may be drawn as lines. */
  extra?: ReactNode;
  /** Under the title: what of the layer is shown, such as the month of a Landsat pass. */
  chooser?: ReactNode;
  /** Drawn as class edges only: the swatches are lines, not fills. */
  lines?: boolean;
}

const unitOf = (layer: MapLayer, locale: Locale): string => {
  const t = LAYER_TEXTS[locale];
  return layer === 'hw' ? t.hwUnit : t.units[LAYER_SPECS[layer].unit];
};

/** One line on where the values come from; for the physics, how many cells were solved here and how long it took. */
function sourceLine(layer: MapLayer, physics: PhysicsSolve, period: string, locale: Locale, formatNumber: (v: number, d?: number) => string): string {
  const t = LAYER_TEXTS[locale];
  const { source } = LAYER_SPECS[layer];
  const base = t.source[source](period);
  if (source !== 'physics' || physics.status !== 'ready') return base;
  const { cells, ms } = physics.solved;
  return `${base}: ${t.solved(formatNumber(cells.tModel.length, 0), formatNumber(ms / 1000, 1))}`;
}

/**
 * The key of the layer on the map: its name, unit and status; its steps in their colours; how it is made and where it
 * comes from; and how strongly it is drawn. While the physics is solved it says so instead of the steps.
 */
export const LayerKey = memo(function LayerKey({ layer, overlay, physics, hour, period, opacity, onOpacity, extra, chooser, lines = false }: LayerKeyProps) {
  const locale = useLocale();
  const t = LAYER_TEXTS[locale];
  const { formatNumber, formatDeg } = useFormats();
  const opacityId = useId();
  const { unit } = LAYER_SPECS[layer];
  const digits = overlay?.scale.digits ?? 0;
  // A difference reads in degrees; K stays only in the title, where the unit is named once.
  const value = (v: number) => (unit === 'celsius' || unit === 'kelvin' ? formatDeg(v, digits) : formatNumber(v, digits));
  // Shares live between 0 and 1: a step past either end has no tick.
  const tick = (v: number | null) => (v === null || (unit === 'ratio' && (v < 0 || v > 1)) ? '' : value(v));
  const ink = isInkLayer(layer);
  const label = (from: number | null, to: number | null) => {
    if (from === null && to !== null) return t.below(value(to));
    if (to === null && from !== null) return t.above(value(from));
    return `${value(from ?? 0)}–${value(to ?? 0)}`;
  };
  const waiting = isPhysicsLayer(layer) && physics.status !== 'ready';
  return (
    <div className={extra ? 'layer-key layer-key--top' : 'layer-key'}>
      <p className="layer-key__title">
        {t.name[layer]}
        <span className="layer-key__unit">{unitOf(layer, locale)}</span>
        <StatusChip layer={layer} />
      </p>
      {chooser}
      {waiting ? (
        <p className="layer-key__state" role="status">
          {physics.status === 'failed' ? t.failed : t.computing}
        </p>
      ) : (
        overlay && (
          <ol className="layer-key__steps">
            {legendClasses(overlay.scale).map(({ colour, from, to }, k) => (
              <li key={`${colour}-${from}`} title={label(from, to)}>
                <span
                  className={lines ? 'layer-key__swatch layer-key__swatch--line' : 'layer-key__swatch'}
                  style={
                    ink
                      ? { background: 'var(--ink)', opacity: (INK_ALPHA[k] ?? 0.5) * opacity }
                      : { background: `var(--t${colour})`, opacity: lines ? opacity : `calc(var(--o${colour}) * ${opacity})` }
                  }
                />
                <span className="layer-key__tick num">{tick(from)}</span>
              </li>
            ))}
          </ol>
        )
      )}
      <details className="layer-key__about">
        <summary>{t.about}</summary>
        <p className="layer-key__note">{t.note[layer](hour)}</p>
      </details>
      <p className="layer-key__source" title={sourceLine(layer, physics, period, locale, formatNumber)}>
        {sourceLine(layer, physics, period, locale, formatNumber)}
      </p>
      <div className="layer-key__opacity">
        <label htmlFor={opacityId}>{t.opacity}</label>
        <input
          id={opacityId}
          type="range"
          min={0.2}
          max={1}
          step={0.05}
          value={opacity}
          aria-valuetext={`${Math.round(opacity * 100)}%`}
          onChange={(event) => onOpacity(Number(event.target.value))}
        />
      </div>
      {extra}
    </div>
  );
});

import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import type { NightGrid } from '../data/night';
import type { CityModel } from '../domain/cityModel';
import { legendClasses, nightPixels, type LayerScale, type PixelOverlay } from '../domain/layers';
import { swipeAfterKey, swipeAtPointer } from '../domain/swipe';
import { openNightMap, type NightMap } from '../map/nightMap';
import type { Ground } from '../map/style';
import { useFormats, useLocale } from './locale';
import { SWIPE_TEXTS } from './swipe.texts';

/** The night's pixels and classes, worked out once per grid for the night side and its key. */
const drawnNights = new WeakMap<NightGrid, PixelOverlay>();
function nightOverlay(night: NightGrid): PixelOverlay {
  let drawn = drawnNights.get(night);
  if (!drawn) {
    drawn = nightPixels(night);
    drawnNights.set(night, drawn);
  }
  return drawn;
}

interface DayNightSwipeProps {
  /** The working map, which the night side follows. */
  getMap(): MapLibreMap | null;
  model: CityModel;
  night: NightGrid;
  ground: Ground;
  /** Where the bar stands, % of the map's width from the left. */
  at: number;
  onMove(at: number): void;
}

/**
 * The night surface over the right side of the working map, cut at a bar the reader drags, by mouse, finger or arrow
 * keys (app-spec 10.1). The night side is a second map that follows the first; it goes when the swipe closes.
 */
export function DayNightSwipe({ getMap, model, night, ground, at, onMove }: DayNightSwipeProps) {
  const t = SWIPE_TEXTS[useLocale()];
  const sideRef = useRef<HTMLDivElement>(null);
  const nightMapRef = useRef<NightMap | null>(null);
  const pixels = useMemo(() => nightOverlay(night).pixels, [night]);

  useEffect(() => {
    const main = getMap();
    const container = sideRef.current;
    if (!main || !container) return undefined;
    const nightMap = openNightMap(main, container, model, pixels);
    nightMapRef.current = nightMap;
    return () => {
      nightMap.remove();
      nightMapRef.current = null;
    };
  }, [getMap, model, pixels]);

  useEffect(() => nightMapRef.current?.setGround(ground), [ground, model, pixels]);

  const moveTo = (event: PointerEvent<HTMLDivElement>) => {
    const frame = sideRef.current?.parentElement?.getBoundingClientRect();
    if (frame) onMove(swipeAtPointer(event.clientX, frame.left, frame.width));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = swipeAfterKey(at, event.key, event.shiftKey);
    if (next === null) return;
    event.preventDefault();
    onMove(next);
  };
  const percent = Math.round(at);

  return (
    <>
      <div className="swipe__night" style={{ clipPath: `inset(0 0 0 ${at}%)` }} aria-hidden="true">
        <div ref={sideRef} className="swipe__canvas" />
      </div>
      <div
        className="swipe__bar"
        style={{ left: `${at}%` }}
        role="slider"
        tabIndex={0}
        aria-label={t.bar}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}%`}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          moveTo(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) moveTo(event);
        }}
      >
        <span className="swipe__grip" aria-hidden="true">
          <svg width="16" height="10" viewBox="0 0 16 10">
            <path d="M5 1L1 5l4 4M11 1l4 4-4 4" />
          </svg>
        </span>
      </div>
    </>
  );
}

/** Steps of one side's key, in that side's colours. */
function Steps({ scale }: { scale: LayerScale }) {
  const { formatDeg } = useFormats();
  return (
    <ol className="layer-key__steps">
      {legendClasses(scale).map(({ colour, from }) => (
        <li key={`${colour}-${from}`}>
          <span className="layer-key__swatch" style={{ background: `var(--t${colour})`, opacity: `var(--o${colour})` }} />
          <span className="layer-key__tick num">{from === null ? '' : formatDeg(from, 0)}</span>
        </li>
      ))}
    </ol>
  );
}

/** A small key for each side of the bar: what the day is and what the night is, and that the night is coarser. */
export function SwipeKeys({ model, night, hour }: { model: CityModel; night: NightGrid; hour: number }) {
  const t = SWIPE_TEXTS[useLocale()];
  const day = useMemo<LayerScale>(() => ({ ...model.levels, colours: Array.from({ length: model.levels.thresholds.length + 1 }, (_, k) => k), digits: 0 }), [model]);
  const nightScale = useMemo(() => nightOverlay(night).scale, [night]);
  return (
    <div className="swipe-keys">
      <div className="layer-key swipe-key">
        <p className="layer-key__title">{t.day(hour)}</p>
        <Steps scale={day} />
      </div>
      <div className="layer-key swipe-key swipe-key--night">
        <p className="layer-key__title">{t.night}</p>
        <Steps scale={nightScale} />
        <p className="layer-key__note">
          {t.coarser} {t.ownScales}
        </p>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState, type RefObject } from 'react';
import type { Outline } from '../domain/cityModel';
import { loadingLine, loadingShare, type LoadProgress } from '../domain/loading';
import { outlinePath } from '../domain/outlinePath';
import { whenMapDrawn } from '../map/settle';
import { useLocale } from './locale';
import { watchLoad } from './models';

/** Past this the veil lifts anyway: a map that never reports its heat drawn must not stay hidden. */
const VEIL_TIMEOUT_MS = 12_000;

interface VeilProps {
  outline: Outline | null;
  progress: LoadProgress;
  /** Fading out: the map under it has drawn. */
  gone?: boolean;
}

/**
 * What a map frame shows until its map has drawn the heat: the paper of the frame, the city's outline sketched in
 * pencil and a line saying what is happening, in figures. The same look as the first screen, so one leads into the other.
 */
export function MapVeil({ outline, progress, gone = false }: VeilProps) {
  const locale = useLocale();
  const path = useMemo(() => (outline ? outlinePath(outline) : null), [outline]);
  const share = loadingShare(progress);
  return (
    <div className={`map-veil${gone ? ' is-gone' : ''}`} aria-hidden={gone}>
      {path && (
        <svg className="boot__outline map-veil__outline" viewBox={`0 0 ${path.width} ${path.height}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <path d={path.d} />
        </svg>
      )}
      <div className="boot__progress">
        <p role="status">{loadingLine(progress, locale)}</p>
        <span className={`boot__meter${share === null ? ' is-open' : ''}`}>
          <span style={share === null ? undefined : { transform: `scaleX(${share})` }} />
        </span>
      </div>
    </div>
  );
}

const START: LoadProgress & { outline: Outline | null } = { outline: null, download: null, building: false };

/** The loading of a city as it goes: its outline once known, the download, the build. */
export function useLoadStage(cityId: string) {
  const [stage, setStage] = useState(START);
  useEffect(() => {
    setStage(START);
    return watchLoad(cityId, setStage);
  }, [cityId]);
  return stage;
}

/** Whether the map inside `frame` has drawn its heat; true after a while regardless. */
export function useMapDrawn(frame: RefObject<Element | null>): boolean {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const element = frame.current;
    if (!element) return undefined;
    const timer = window.setTimeout(() => setDrawn(true), VEIL_TIMEOUT_MS);
    const stop = whenMapDrawn(element, () => setDrawn(true));
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [frame]);
  return drawn;
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { prefersReducedMotion } from './hooks';

/** How far one press of the arrow scrolls the row: most of what is visible, so a chip stays in view for context. */
const STEP = 0.7;
/** A row this close to its end has nothing more to show, px. */
const END_SLACK_PX = 4;

/**
 * The phone's row of map controls. It scrolls sideways; while there is more to the right, the row fades out at its edge
 * and an arrow there scrolls it on, so the controls past the screen are not a secret.
 */
export function MapBar({ label, moreLabel, children }: { label: string; moreLabel: string; children: ReactNode }) {
  const barRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const check = () => {
    const bar = barRef.current;
    if (bar) setMore(bar.scrollLeft + bar.clientWidth < bar.scrollWidth - END_SLACK_PX);
  };
  // The chips change with the layer and the city: look again after every render.
  useEffect(check);
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return undefined;
    bar.addEventListener('scroll', check, { passive: true });
    const observer = new ResizeObserver(check);
    observer.observe(bar);
    return () => {
      bar.removeEventListener('scroll', check);
      observer.disconnect();
    };
  }, []);
  const scrollOn = () => {
    const bar = barRef.current;
    bar?.scrollBy({ left: bar.clientWidth * STEP, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };
  return (
    <>
      <div ref={barRef} className={more ? 'map-bar has-more' : 'map-bar'} role="toolbar" aria-label={label}>
        {children}
      </div>
      {more && (
        <button type="button" className="map-bar__more" tabIndex={-1} aria-label={moreLabel} title={moreLabel} onClick={scrollOn}>
          <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true">
            <path d="M2 1.5 7.5 7 2 12.5" />
          </svg>
        </button>
      )}
    </>
  );
}

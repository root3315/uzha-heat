import { useLayoutEffect, useRef } from 'react';
import { demoCursor } from './demoCursorApi';

/**
 * A chunky arrowhead tilted up and to the left, a rounded notch in its base; its tip, at (3, 2) of 24, is the point it
 * clicks. Drawn twice: a wide white stroke for the edge, then the blue body, whose own stroke rounds its corners.
 */
const ARROW = 'M3 2 L6.5 21 Q9.2 11.9 19.5 15 Z';

/**
 * The pointer of the demo tour playing on its own: a blue arrowhead with a white edge and a soft shadow, clear over the heat and the grey map alike, moved by the tour's
 * scripts so the tour (and a video of it) reads as a person working the site. It never takes a click itself.
 */
export function DemoCursor() {
  const layerRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const layer = layerRef.current;
    const cursor = cursorRef.current;
    const hand = handRef.current;
    if (!layer || !cursor || !hand) return undefined;
    demoCursor.attach(cursor, hand, layer);
    return () => demoCursor.detach(cursor);
  }, []);
  return (
    <div ref={layerRef} className="demo-cursor-layer" aria-hidden="true">
      <div ref={cursorRef} className="demo-cursor">
        <div ref={handRef} className="demo-cursor__hand">
          <svg width="32" height="32" viewBox="0 0 24 24">
            <path className="demo-cursor__edge" d={ARROW} />
            <path className="demo-cursor__body" d={ARROW} />
          </svg>
        </div>
      </div>
    </div>
  );
}

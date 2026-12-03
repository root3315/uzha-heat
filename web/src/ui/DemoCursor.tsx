import { useLayoutEffect, useRef } from 'react';
import { demoCursor } from './demoCursorApi';

/** The classic tilted arrow; its tip, at (5, 3) of 24, is the point it clicks. The round joins of its edge soften it. */
const ARROW = 'M5 3 L5 19 L9 15.2 L11.7 21 L14.3 19.8 L11.7 14.2 L17 14.2 Z';

/**
 * The pointer of the demo tour playing on its own: a filled arrow in ink with a thin paper edge, moved by the tour's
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
          <svg width="30" height="30" viewBox="0 0 24 24">
            <path d={ARROW} />
          </svg>
        </div>
      </div>
    </div>
  );
}

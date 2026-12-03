import { BEAT_MS, PRESS_MS, curvePoint, glideEase, glideMs, parkPoint, trailShare, type Point } from '../domain/demoCursor';
import { prefersReducedMotion } from './hooks';

/** What the pointer goes to: a control on the page (its middle, wherever it is by then) or a point on the screen. */
export type CursorTarget = Element | Point | (() => Point | null);

interface MoveOptions {
  /** The glide's time, ms; by default from the distance. */
  ms?: number;
  /** Move the page's own pointer too, so what lies under it answers as to a hand: the map's readout, the draft edge. */
  hover?: boolean;
}

interface ClickOptions extends MoveOptions {
  /** The rest on the control before the press, ms; by default a beat. */
  beatMs?: number;
  /** What the click does; by default the control's own click. Null for a click seen but done by the tour itself. */
  action?: (() => void) | null;
}

/** Where the pointer was, kept for the tab: a new page of the tour fades it in there rather than somewhere else. */
export const CURSOR_KEY = 'uzha.tour.cursor';
/** How often the kept place is written while the pointer moves, ms. */
const KEEP_EVERY_MS = 120;

function keptPoint(): Point | null {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(CURSOR_KEY) ?? 'null') as Partial<Point> | null;
    if (typeof kept?.x !== 'number' || typeof kept.y !== 'number' || !Number.isFinite(kept.x) || !Number.isFinite(kept.y)) return null;
    return { x: Math.min(window.innerWidth - 4, Math.max(4, kept.x)), y: Math.min(window.innerHeight - 4, Math.max(4, kept.y)) };
  } catch {
    return null;
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
const isElement = (target: CursorTarget): target is Element => target instanceof Element;

/** The middle of an element, kept inside the window: a control half off screen is pointed at where it shows. */
function middleOf(element: Element): Point {
  const r = element.getBoundingClientRect();
  return {
    x: Math.min(window.innerWidth - 8, Math.max(8, r.left + r.width / 2)),
    y: Math.min(window.innerHeight - 8, Math.max(8, r.top + r.height / 2)),
  };
}

function pointOf(target: CursorTarget): Point | null {
  if (isElement(target)) return target.isConnected ? middleOf(target) : null;
  if (typeof target === 'function') return target();
  return target;
}

/** A real mouse event at a point on whatever lies under it there. */
function mouse(type: string, at: Point, on: Element | null = document.elementFromPoint(at.x, at.y)): void {
  on?.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: at.x, clientY: at.y, button: 0, buttons: type === 'mousedown' ? 1 : 0, view: window }));
}

/** A click at a point, as a hand gives it: down, up, click on what is under it (a map hears all three). */
export function clickAt(at: Point): void {
  const under = document.elementFromPoint(at.x, at.y);
  mouse('mousedown', at, under);
  mouse('mouseup', at, under);
  mouse('click', at, under);
}

/**
 * The demo tour's pointer: one on the page, moved by the tour's scripts. Every move is a promise that resolves true
 * when it has arrived, false when a newer move took over or there is no pointer; with no pointer (not playing on its
 * own, or reduced motion) a click still does its action, at once.
 */
class DemoCursor {
  private element: HTMLElement | null = null;
  private hand: HTMLElement | null = null;
  private layer: HTMLElement | null = null;
  private at: Point = { x: 0, y: 0 };
  private turn = 0;
  private hovered: Element | null = null;
  private shown = false;
  private keptAt = 0;
  /** Moves under way (a glide, a click, a drag, a hold): a park waits for none of them and never cuts one short. */
  private busy = 0;

  /** Takes the page's pointer; one the tour left on an earlier page fades in where it was, never elsewhere. */
  attach(element: HTMLElement, hand: HTMLElement, layer: HTMLElement): void {
    this.element = element;
    this.hand = hand;
    this.layer = layer;
    const kept = keptPoint();
    this.at = kept ?? parkPoint(window.innerWidth, window.innerHeight);
    this.shown = false;
    this.place();
    if (kept && this.active) this.show();
  }

  detach(element: HTMLElement): void {
    if (this.element !== element) return;
    this.keep(true);
    this.turn += 1;
    this.element = this.hand = this.layer = null;
    this.hovered = null;
  }

  /** Notes where the pointer is for the next page, now and then while it moves and always when asked. */
  private keep(now = false): void {
    const time = performance.now();
    if (!now && time - this.keptAt < KEEP_EVERY_MS) return;
    this.keptAt = time;
    try {
      window.sessionStorage.setItem(CURSOR_KEY, JSON.stringify({ x: Math.round(this.at.x), y: Math.round(this.at.y) }));
    } catch {
      // A storage that refuses only costs the next page its starting place.
    }
  }

  /** Whether there is a pointer to watch; without one the tour acts at once, as it always has. */
  get active(): boolean {
    return this.element !== null && !prefersReducedMotion();
  }

  private place(): void {
    if (!this.element) return;
    this.element.style.transform = `translate3d(${this.at.x}px, ${this.at.y}px, 0)`;
    this.keep();
  }

  private show(): void {
    if (this.shown || !this.element) return;
    this.shown = true;
    // Its hidden state laid out first, so a pointer that has only just mounted fades in rather than pops.
    void this.element.offsetWidth;
    this.element.classList.add('is-on');
  }

  /** Lets go of the page's pointer: what was under the hand hears it leave. */
  private leave(next: Element | null = null): void {
    if (this.hovered && this.hovered !== next) mouse('mouseout', this.at, this.hovered);
    this.hovered = next;
  }

  private hover(): void {
    const under = document.elementFromPoint(this.at.x, this.at.y);
    this.leave(under);
    mouse('mousemove', this.at, under);
  }

  /** Runs a move while marking the pointer busy, so a park meanwhile leaves it be. */
  private async hold(move: () => Promise<boolean>): Promise<boolean> {
    this.busy += 1;
    try {
      return await move();
    } finally {
      this.busy -= 1;
    }
  }

  /**
   * Glides from wherever the pointer is to a target along a gentle arc, leaving and arriving at rest; a target that
   * moves meanwhile (a scroll, a map) is followed.
   */
  moveTo(target: CursorTarget, options: MoveOptions = {}): Promise<boolean> {
    return this.hold(() => this.glide(target, options));
  }

  private glide(target: CursorTarget, options: MoveOptions = {}): Promise<boolean> {
    if (!this.active) return Promise.resolve(false);
    const turn = ++this.turn;
    const first = pointOf(target);
    if (!first) return Promise.resolve(false);
    if (!options.hover) this.leave();
    this.show();
    const from = { ...this.at };
    const ms = options.ms ?? glideMs(Math.hypot(first.x - from.x, first.y - from.y));
    const started = performance.now();
    return new Promise((resolve) => {
      const step = (now: number) => {
        if (turn !== this.turn) return resolve(false);
        const to = pointOf(target) ?? first;
        const t = Math.min(1, (now - started) / ms);
        this.at = curvePoint(from, to, glideEase(t));
        this.place();
        if (options.hover) this.hover();
        if (t < 1) window.requestAnimationFrame(step);
        else {
          this.keep(true);
          resolve(true);
        }
      };
      window.requestAnimationFrame(step);
    });
  }

  /** The press: the hand dips, a soft ring spreads from the tip. */
  private press(): void {
    this.hand?.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.9)', offset: 0.45 }, { transform: 'scale(1)' }], { duration: PRESS_MS * 2, easing: 'ease-out' });
    if (!this.layer) return;
    const ring = document.createElement('span');
    ring.className = 'demo-cursor__ring';
    ring.style.left = `${this.at.x}px`;
    ring.style.top = `${this.at.y}px`;
    this.layer.insertBefore(ring, this.layer.firstChild);
    const fade = ring.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 1 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
      ],
      { duration: 700, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
    );
    fade.onfinish = () => ring.remove();
  }

  /** Goes to a control, rests a beat and clicks it: by default the control's own click, so the page answers as to a hand. */
  click(target: CursorTarget, options: ClickOptions = {}): Promise<boolean> {
    return this.hold(() => this.clickNow(target, options));
  }

  private async clickNow(target: CursorTarget, options: ClickOptions): Promise<boolean> {
    const act = () => {
      if (options.action !== undefined) options.action?.();
      else if (isElement(target)) (target as HTMLElement).click();
      else {
        const at = pointOf(target);
        if (at) clickAt(at);
      }
    };
    if (!this.active) {
      act();
      return true;
    }
    if (!(await this.moveTo(target, options))) return false;
    const turn = this.turn;
    await sleep(options.beatMs ?? BEAT_MS);
    if (turn !== this.turn) return false;
    this.press();
    await sleep(PRESS_MS * 0.6);
    if (turn !== this.turn) return false;
    act();
    await sleep(PRESS_MS * 0.4);
    return turn === this.turn;
  }

  /**
   * Holds the hand down on something that moves (the swipe bar, a slider's thumb) and goes with it for a while; the
   * tour moves the thing itself, the hand only follows it.
   */
  follow(target: () => Point | null, ms: number): Promise<boolean> {
    return this.hold(() => this.followNow(target, ms));
  }

  private async followNow(target: () => Point | null, ms: number): Promise<boolean> {
    if (!this.active) {
      await sleep(ms);
      return true;
    }
    const start = target();
    const near = start !== null && Math.hypot(start.x - this.at.x, start.y - this.at.y) < 6;
    if (!near && !(await this.moveTo(target))) return false;
    const turn = ++this.turn;
    this.hand?.classList.add('is-down');
    const started = performance.now();
    let last = started;
    const done = await new Promise<boolean>((resolve) => {
      const step = (now: number) => {
        if (turn !== this.turn) return resolve(false);
        const at = target();
        if (at) {
          // A touch of lag, as a hand has: it eases toward the handle by the time passed, never snapping onto it.
          const share = trailShare(now - last);
          this.at = { x: this.at.x + (at.x - this.at.x) * share, y: this.at.y + (at.y - this.at.y) * share };
          this.place();
        }
        last = now;
        if (now - started < ms) window.requestAnimationFrame(step);
        else resolve(true);
      };
      window.requestAnimationFrame(step);
    });
    this.hand?.classList.remove('is-down');
    return done;
  }

  /**
   * Presses at one point and drags to another, the page hearing the hand all the way (down, moves, up): how the end
   * of a section is pulled across the map.
   */
  drag(from: CursorTarget, to: CursorTarget, ms: number): Promise<boolean> {
    return this.hold(() => this.dragNow(from, to, ms));
  }

  private async dragNow(from: CursorTarget, to: CursorTarget, ms: number): Promise<boolean> {
    const start = pointOf(from);
    const end = pointOf(to);
    if (!start || !end) return false;
    if (!this.active) {
      mouse('mousedown', start);
      mouse('mousemove', end);
      mouse('mouseup', end);
      return true;
    }
    if (!(await this.moveTo(start))) return false;
    const turn = this.turn;
    await sleep(BEAT_MS);
    if (turn !== this.turn) return false;
    this.hand?.classList.add('is-down');
    mouse('mousedown', this.at);
    const moved = await this.moveTo(to, { ms, hover: true });
    mouse('mouseup', this.at);
    this.hand?.classList.remove('is-down');
    return moved;
  }

  /**
   * Back to the edge, off what the stop shows; unless the pointer is already on its way somewhere (the click into the
   * next stop), which a park never cuts short.
   */
  park(): Promise<boolean> {
    if (!this.active || this.busy > 0) return Promise.resolve(false);
    this.leave();
    return this.glide(parkPoint(window.innerWidth, window.innerHeight));
  }
}

/** The one pointer of the page. */
export const demoCursor = new DemoCursor();

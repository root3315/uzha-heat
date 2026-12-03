import { tourAreaCorners, type TourScript } from '../domain/tour';
import { prefersReducedMotion } from './hooks';
import { tourAction } from './tourActions';

/** Says whether the stop is still on screen; a script stops as soon as it is not. */
type Alive = () => boolean;

const wait = (ms: number, alive: Alive) =>
  new Promise<boolean>((resolve) => window.setTimeout(() => resolve(alive()), ms));

/** Waits for an element to appear, up to a few seconds; null if it does not or the stop is gone. */
async function element<T extends Element>(selector: string, alive: Alive, timeoutMs = 8000): Promise<T | null> {
  const started = performance.now();
  while (alive() && performance.now() - started < timeoutMs) {
    const found = document.querySelector<T>(selector);
    if (found) return found;
    await wait(100, alive);
  }
  return null;
}

/** Sets a field's value the way typing does, so React hears it. */
function setValue(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Types a name into the search, letter by letter, and takes the first suggestion. */
async function search(alive: Alive, words: { searchFor: string }) {
  const field = await element<HTMLInputElement>('.find__field', alive);
  if (!field || !(await wait(900, alive))) return;
  field.focus({ preventScroll: true });
  setValue(field, '');
  const letterMs = prefersReducedMotion() ? 0 : 120;
  for (let i = 1; i <= words.searchFor.length; i += 1) {
    if (!(await wait(letterMs, alive))) return;
    setValue(field, words.searchFor.slice(0, i));
  }
  if (!(await wait(1400, alive))) return;
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  field.blur();
}

/** Opens the note under the physics chart that says what Other holds. */
async function other(alive: Alive) {
  const details = await element<HTMLDetailsElement>('.factors__other', alive);
  if (!details || !(await wait(4500, alive))) return;
  details.open = true;
  details.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
}

/** Opens the Layers menu for a few seconds, so its list is seen, then closes it. */
async function menu(alive: Alive) {
  const button = await element<HTMLButtonElement>('.map-layers button[aria-expanded]', alive);
  if (!button || !(await wait(2500, alive))) return;
  if (button.getAttribute('aria-expanded') !== 'true') button.click();
  await wait(4500, () => true);
  if (button.isConnected && button.getAttribute('aria-expanded') === 'true') button.click();
}

/** Once the first result is in, drags the measure's slider to its far end in a few quick steps, as a hand would. */
async function slider(alive: Alive) {
  const input = await element<HTMLInputElement>('#area-measure-dial', alive, 12000);
  if (!input || !(await element('.area-measure .area__figures', alive, 12000)) || !(await wait(2000, alive))) return;
  const max = Number(input.max);
  const at = Number(input.value);
  const steps = 4;
  for (let i = 1; i <= steps; i += 1) {
    if (!(await wait(prefersReducedMotion() ? 0 : 180, alive)) || !input.isConnected) return;
    setValue(input, String(Math.round(at + ((max - at) * i) / steps)));
  }
}

/** From the weather station's check down to the physics model against the satellite, with the same soft ring. */
async function checks(alive: Alive) {
  const figure = await element<HTMLElement>('.model-check', alive);
  if (!figure || !(await wait(4500, alive))) return;
  figure.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  figure.classList.add('is-toured');
  window.setTimeout(() => figure.classList.remove('is-toured'), 2600);
}

/** Runs a stop's move once its page has settled. */
export function runTourScript(script: TourScript, alive: Alive, words: { searchFor: string }): void {
  const reduced = prefersReducedMotion();
  if (script === 'search') void search(alive, words);
  else if (script === 'other') void other(alive);
  else if (script === 'menu') void menu(alive);
  else if (script === 'slider') void slider(alive);
  else if (script === 'checks') void checks(alive);
  else if (script === 'swipe') void wait(800, alive).then((on) => on && tourAction('swipe', { to: [28, 74, 50], stepMs: reduced ? 1 : 1800 }));
  else if (script === 'draw') void wait(600, alive).then((on) => on && tourAction('draw', { corners: tourAreaCorners(), stepMs: reduced ? 1 : 750 }));
}

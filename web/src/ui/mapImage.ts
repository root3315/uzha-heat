import type { Locale } from '../i18n/locale';
import { formats } from '../domain/format';
import type { IsothermLevels } from '../domain/isotherms';
import { INK_ALPHA, isInkLayer, LAYER_SPECS, legendClasses, type LayerScale, type MapLayer } from '../domain/layers';
import type { MapImageKey } from '../map/snapshot';
import { LAYER_TEXTS } from './layers.texts';

/** Where the picture of the map can be seen live. */
export const SITE = 'uzha.mydevbox.xyz';

const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** `uzha-<city>-<layer>.png`, in characters every file system takes. */
export function mapImageName(cityId: string, layer: string): string {
  return `uzha-${slug(cityId) || 'city'}-${slug(layer) || 'map'}.png`;
}

/**
 * The two lines under the picture: the city and what the colour is, then the period and where the values come from.
 * `period` is already in the reader's language.
 */
export function mapCaption(city: string, layer: MapLayer, period: string, locale: Locale): [string, string] {
  const t = LAYER_TEXTS[locale];
  const { source, unit } = LAYER_SPECS[layer];
  const unitText = layer === 'hw' ? t.hwUnit : t.units[unit];
  // The satellite sources name their period themselves; the model ones do not.
  const sourceText = t.source[source](period);
  const origin = source === 'landsat' || source === 'modis' ? sourceText : [period, sourceText].filter(Boolean).join(' · ');
  return [`${city} · ${t.name[layer]}, ${unitText}`, `${origin} · ${SITE}`];
}

/** The surface temperature as the map draws it: one palette step per class, whole degrees. */
export const temperatureScale = (levels: IsothermLevels): LayerScale => ({
  ...levels,
  colours: Array.from({ length: levels.thresholds.length + 1 }, (_, k) => k),
  digits: 0,
});

/** The key of the layer shown, as its card on the map has it; null while its scale is not known. */
export function mapImageKey(layer: MapLayer, scale: LayerScale | null, locale: Locale): MapImageKey | null {
  if (!scale) return null;
  const t = LAYER_TEXTS[locale];
  const { formatNumber, formatDeg } = formats(locale);
  const { unit } = LAYER_SPECS[layer];
  const ink = isInkLayer(layer);
  const value = (v: number) => (unit === 'celsius' || unit === 'kelvin' ? formatDeg(v, scale.digits) : formatNumber(v, scale.digits));
  // Shares live between 0 and 1: a step past either end has no tick.
  const tick = (v: number) => (unit === 'ratio' && (v < 0 || v > 1) ? '' : value(v));
  return {
    steps: legendClasses(scale).map(({ colour }, k) => ({ colour, ink: ink ? (INK_ALPHA[k] ?? 0.5) : null })),
    ticks: scale.thresholds.map(tick),
    unit: layer === 'hw' ? t.hwUnit : t.units[unit],
  };
}

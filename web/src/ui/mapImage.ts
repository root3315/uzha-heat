import type { Locale } from '../i18n/locale';
import { LAYER_TEXTS } from './layers.texts';
import { LAYER_SPECS, type MapLayer } from '../domain/layers';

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

import { useCallback } from 'react';
import type { NightGrid } from '../data/night';
import type { CityModel } from '../domain/cityModel';
import { formatWatts } from '../domain/energy';
import { formats } from '../domain/format';
import { cellReadout } from '../domain/hunt';
import { LAYER_SPECS, layerValueAt, nightAt, type MapLayer } from '../domain/layers';
import type { PhysicsCells } from '../domain/physicsLayers';
import type { LonLat } from '../domain/transect';
import type { Locale } from '../i18n/locale';
import { DATA_STATUS_TEXTS } from './dataStatus.texts';
import { LAYER_TEXTS } from './layers.texts';
import { useLocale } from './locale';

/** A layer's value as the readout writes it: in its unit, a difference with its sign. */
export function formatLayerValue(layer: MapLayer, value: number, locale: Locale): string {
  const { formatTemp, formatDegSigned, formatNumber } = formats(locale);
  switch (LAYER_SPECS[layer].unit) {
    case 'celsius':
      return formatTemp(value);
    case 'kelvin':
      return formatDegSigned(value);
    case 'watts':
      return formatWatts(value, locale);
    default:
      return formatNumber(value, 2);
  }
}

interface ReadoutOptions {
  night?: NightGrid | null;
  physics?: PhysicsCells | null;
  /** The Landsat pass on the map, per cell. */
  pass?: ArrayLike<number> | null;
  /** Name the layer and its status after the value, as the working map does; the landing keeps the bare temperature. */
  labelled?: boolean;
}

/** The cell under a point of the map (−1 outside the city or the data) and the readout shown there, for the layer on the map. */
export function useReadout(model: CityModel, layer: MapLayer = 'lst', { night = null, physics = null, pass = null, labelled = false }: ReadoutOptions = {}) {
  const locale = useLocale();
  const cellUnder = useCallback(
    (point: LonLat) => {
      // Inside by the cell's centre, the same test the hunt counts its targets with, so a find is always one of them.
      const cell = model.source.cellAt(point);
      return cell >= 0 && model.inside[cell] ? cell : -1;
    },
    [model],
  );

  const describe = useCallback(
    (point: LonLat) => {
      const { formatTemp } = formats(locale);
      const said = LAYER_TEXTS[locale];
      const status = DATA_STATUS_TEXTS[locale].status[LAYER_SPECS[layer].status];
      const named = (value: string) => (labelled ? `${value} · ${said.short[layer]} · ${status}` : value);
      // The night is read anywhere MODIS has a pixel: the countryside around is half of what it shows.
      if (layer === 'night') {
        const t = night ? nightAt(night, point[0], point[1]) : Number.NaN;
        return Number.isNaN(t) ? null : named(`${formatTemp(t)} ${said.readout.night}`);
      }
      const cell = cellUnder(point);
      if (cell < 0) return null;
      if (layer !== 'lst') {
        const value = layer === 'pass' ? (pass?.[cell] ?? Number.NaN) : layerValueAt(model.detail, physics, layer, cell);
        return Number.isFinite(value) ? named(formatLayerValue(layer, value, locale)) : `${said.short[layer]}: ${said.readout.noValue}`;
      }
      const readout = cellReadout(model.detail, cell, locale);
      // Inside the city with no reading: say why the grey patch is empty, or it reads as something broken.
      if (!readout) return said.readout.noData;
      const value = readout.cause ? `${formatTemp(readout.t)} · ${readout.cause}` : formatTemp(readout.t);
      return labelled ? `${value} · ${status}` : value;
    },
    [cellUnder, model, locale, layer, night, physics, pass, labelled],
  );

  return { cellUnder, describe };
}

import { describe, expect, it } from 'vitest';
import type { CityDetail } from '../data/contract';
import { cellsToCsv, cellsToGeoJson } from '../domain/exportCells';
import { exportCells } from './exportInWorker';

const detail = {
  features: [{ key: 'ndvi', label: 'Vegetation', unit: 'NDVI', description: '' }],
  cells: { lon: [69.1, 69.2], lat: [41.3, 41.4], lst: [40.5, 41.25], values: { ndvi: [0.1, 0.4] }, shap: { ndvi: [1, -1] } },
} as unknown as CityDetail;
const inside = [true, false];

describe('exportCells', () => {
  it('builds the same file as on the page where there is no worker', async () => {
    expect(await exportCells(detail, inside, 'csv')).toBe(cellsToCsv(detail, inside));
    expect(await exportCells(detail, inside, 'geojson')).toBe(cellsToGeoJson(detail, inside));
  });

  it('builds a city file once: a second download gets the same one', () => {
    expect(exportCells(detail, inside, 'csv')).toBe(exportCells(detail, inside, 'csv'));
  });
});

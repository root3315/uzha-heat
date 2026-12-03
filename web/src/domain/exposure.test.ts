import { describe, expect, it } from 'vitest';
import type { CityDetail, District, Facility, LonLat } from '../data/contract';
import { districtsByExposure, exposure, facilitiesInHeat } from './exposure';

/** Ten cells in a row along the equator, 0.01° apart; the hottest tenth starts at 49°. */
const lst = [50, 51, 40, 40, 49, 40, 40, 48, 40, 52];
const pop = [300, 900, 5000, 0, 700, 0, 0, 2000, 0, 0];
const all = lst.map(() => true);

/** A district covering cells `from`..`to` of the row. */
function district(name: string, from: number, to: number): District {
  const [w, e] = [from * 0.01 - 0.005, to * 0.01 + 0.005];
  return {
    name,
    geometry: { type: 'Polygon', coordinates: [[[w, -1], [e, -1], [e, 1], [w, 1], [w, -1]]] },
    lstMean: 0,
    cellCount: 0,
    shapMean: {},
  };
}

function city({ people = pop as number[] | null, districts = [] as District[], facilities = [] as Facility[] } = {}): CityDetail {
  return {
    features: [],
    stats: { lstMean: 42, lstMin: 30, lstMax: 55, lstP10: 36, lstP90: 49 },
    cells: { lon: lst.map((_, i) => i * 0.01), lat: lst.map(() => 0), lst, values: {}, shap: {}, pop: people },
    districts,
    facilities,
  } as unknown as CityDetail;
}

/** The cell under a point of the row: the nearest centre, −1 off it. */
const cellAt = ([lon]: LonLat) => {
  const i = Math.round(lon / 0.01);
  return i >= 0 && i < lst.length ? i : -1;
};

const at = (cell: number, type: Facility['type'], name: string): Facility => ({ name, type, lon: cell * 0.01, lat: 0 });

describe('districtsByExposure', () => {
  const districts = [district('West', 0, 2), district('Middle', 3, 6), district('East', 7, 9)];

  it('ranks districts by residents on hot cells and keeps everyone who lives there for the share', () => {
    // West: 300 + 900 hot of 6200; Middle: 700 hot of 700; East: 2000 on a cool cell, nobody in the heat.
    expect(districtsByExposure(city({ districts }), all)).toEqual([
      { name: 'West', people: 1200, residents: 6200, point: [0.01, 0] },
      { name: 'Middle', people: 700, residents: 700, point: [0.04, 0] },
    ]);
  });

  it('opens a district at its hot cell with the most people', () => {
    expect(districtsByExposure(city({ districts }), all)[0]?.point).toEqual([0.01, 0]);
  });

  it('counts only cells inside the city line', () => {
    const inside = lst.map((_, i) => i !== 1);
    expect(districtsByExposure(city({ districts }), inside)[0]).toEqual({ name: 'Middle', people: 700, residents: 700, point: [0.04, 0] });
  });

  it('keeps the top `count`', () => {
    expect(districtsByExposure(city({ districts }), all, 1).map((d) => d.name)).toEqual(['West']);
  });

  it('is empty without districts or without population', () => {
    expect(districtsByExposure(city(), all)).toEqual([]);
    expect(districtsByExposure(city({ districts, people: null }), all)).toEqual([]);
  });
});

describe('facilitiesInHeat', () => {
  const facilities: Facility[] = [
    at(9, 'school', 'School 1'),
    at(1, 'school', 'School 2'),
    at(2, 'school', 'School 3'),
    at(4, 'kindergarten', ''),
    at(0, 'clinic', 'Clinic 7'),
    at(1, 'clinic', 'Clinic 7'),
    at(7, 'hospital', 'Hospital'),
    { name: 'Far away', type: 'school', lon: 5, lat: 0 },
  ];

  it('counts each kind on hot cells against all of it inside the city line', () => {
    const { counts } = facilitiesInHeat(city({ facilities }), all, cellAt);
    expect(counts).toEqual([
      { type: 'school', hot: 2, total: 3 },
      { type: 'kindergarten', hot: 1, total: 1 },
      { type: 'clinic', hot: 2, total: 2 },
      { type: 'hospital', hot: 0, total: 1 },
    ]);
  });

  it('lists named ones hottest first, a name once, the unnamed left out', () => {
    const { hottest } = facilitiesInHeat(city({ facilities }), all, cellAt);
    expect(hottest.map((h) => [h.facility.name, h.lst])).toEqual([
      ['School 1', 52],
      ['Clinic 7', 51],
      ['School 2', 51],
    ]);
  });

  it('leaves out what stands outside the city line', () => {
    const inside = lst.map((_, i) => i !== 9);
    const { counts, hottest } = facilitiesInHeat(city({ facilities }), inside, cellAt, 1);
    expect(counts[0]).toEqual({ type: 'school', hot: 1, total: 2 });
    expect(hottest.map((h) => h.facility.name)).toEqual(['Clinic 7']);
  });
});

describe('exposure', () => {
  it('has no people without population data, and still counts facilities', () => {
    const result = exposure(city({ people: null, facilities: [at(9, 'school', 'A')] }), all, cellAt);
    expect(result.people).toBeNull();
    expect(result.districts).toEqual([]);
    expect(result.facilities.counts[0]).toEqual({ type: 'school', hot: 1, total: 1 });
  });

  it('counts the people on the hottest tenth inside the city line', () => {
    expect(exposure(city(), all, cellAt).people).toEqual({ people: 1900, total: 8900, cells: 4, insideCells: 10 });
  });
});

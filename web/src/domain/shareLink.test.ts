import { describe, expect, it } from 'vitest';
import { readSharedAnalysis, withAnalysis, readSharedLayer, readSharedMeasure, readSharedPanels, readSharedPart, readSharedView, sharedViewQuery, withLayer, withLocale, withPanels, withPart } from './shareLink';

describe('shared view links', () => {
  it('round-trips a place, 3D and the ground', () => {
    const query = sharedViewQuery({ place: [69.240123456, 41.29871], threeD: true, ground: 'satellite', locale: null });
    expect(query).toBe('?place=69.24012,41.29871&3d=1&ground=satellite');
    expect(readSharedView(query)).toEqual({ place: [69.24012, 41.29871], threeD: true, ground: 'satellite', locale: null });
  });

  it('keeps a plain address for a plain view', () => {
    expect(sharedViewQuery({ place: null, threeD: false, ground: 'map', locale: null })).toBe('');
    expect(sharedViewQuery({ place: null, threeD: false, ground: 'map', locale: 'en' })).toBe('');
  });

  it('carries Russian, and English as the default leaves no trace', () => {
    const query = sharedViewQuery({ place: [69.24, 41.3], threeD: false, ground: 'map', locale: 'ru' });
    expect(query).toBe('?place=69.24000,41.30000&lang=ru');
    expect(readSharedView(query).locale).toBe('ru');
    expect(readSharedView('?lang=en').locale).toBe('en');
  });

  it('ignores a malformed or impossible place, and an unknown language', () => {
    expect(readSharedView('?place=abc,1').place).toBeNull();
    expect(readSharedView('?place=69.2').place).toBeNull();
    expect(readSharedView('?place=500,41').place).toBeNull();
    expect(readSharedView('?3d=yes').threeD).toBe(false);
    expect(readSharedView('?ground=moon').ground).toBe('map');
    expect(readSharedView('?lang=uz').locale).toBeNull();
  });

  it('sets the language in any query and keeps the rest', () => {
    expect(withLocale('?place=69.24,41.3&3d=1', 'ru')).toBe('?place=69.24,41.3&3d=1&lang=ru');
    expect(withLocale('?3d=1&lang=ru', 'en')).toBe('?3d=1');
    expect(withLocale('', 'en')).toBe('');
  });

  it('carries the map layer, and the temperature leaves no trace', () => {
    const query = withLayer('?place=69.2,41.3&lang=ru', 'kStar');
    expect(query).toBe('?place=69.2,41.3&lang=ru&layer=kStar');
    expect(readSharedLayer(query)).toBe('kStar');
    expect(withLayer(query, 'lst')).toBe('?place=69.2,41.3&lang=ru');
    expect(withLayer('', 'lst')).toBe('');
  });

  it('ignores a layer the map does not have', () => {
    expect(readSharedLayer('?layer=moon')).toBeNull();
    expect(readSharedLayer('?layer=')).toBeNull();
    expect(readSharedLayer('')).toBeNull();
  });
});

describe('open panels and parts in a link', () => {
  it('round-trips the causes, the people, the swipe and the report, and leaves no trace when closed', () => {
    const all = { causes: true, people: true, swipe: true, report: true };
    const query = withPanels('?place=69.2,41.3', all);
    expect(query).toBe('?place=69.2,41.3&mode=causes&people=1&swipe=1&report=1');
    expect(readSharedPanels(query)).toEqual(all);
    expect(withPanels(query, { causes: false, people: false, swipe: false, report: false })).toBe('?place=69.2,41.3');
    expect(readSharedPanels('?mode=heat&people=yes')).toEqual({ causes: false, people: false, swipe: false, report: false });
  });

  it('reads a known measure only', () => {
    expect(readSharedMeasure('?measure=cool_roofs')).toBe('cool_roofs');
    expect(readSharedMeasure('?measure=lasers')).toBeNull();
    expect(readSharedMeasure('')).toBeNull();
  });

  it('round-trips the country’s night; the day is the default', () => {
    expect(withPart('?lang=ru', 'night')).toBe('?lang=ru&part=night');
    expect(readSharedPart('?part=night')).toBe('night');
    expect(readSharedPart('?part=noon')).toBe('day');
    expect(withPart('?part=night', 'day')).toBe('');
  });
});

describe('analysis choices in a link', () => {
  const plain = { stat: 'median', exclude: [], view: 'isotherms', top: null, reference: null } as const;

  it('reads nothing as the defaults', () => {
    expect(readSharedAnalysis('')).toEqual(plain);
    expect(withAnalysis('?layer=kStar', { ...plain, exclude: [] })).toBe('?layer=kStar');
  });

  it('round-trips the mean, the groups left out, the pixels, a top layer and a reference', () => {
    const chosen = {
      stat: 'mean' as const,
      exclude: ['shade', 'green'],
      view: 'pixels' as const,
      top: 'kStar' as const,
      reference: [[69.2, 41.3], [69.21, 41.3], [69.21, 41.31]] as [number, number][],
    };
    const query = withAnalysis('?lang=ru', chosen);
    expect(query).toBe('?lang=ru&ref=69.2000,41.3000_69.2100,41.3000_69.2100,41.3100&stat=mean&exclude=green,shade&view=pixels&top=kStar');
    expect(readSharedAnalysis(query)).toEqual({ ...chosen, exclude: ['green', 'shade'] });
    expect(withAnalysis(query, { ...plain, exclude: [] })).toBe('?lang=ru');
  });

  it('ignores what it does not know', () => {
    expect(readSharedAnalysis('?stat=mode&exclude=green,magic&view=3d&top=rainbow&ref=1,2')).toEqual({ ...plain, exclude: ['green'] });
  });
});

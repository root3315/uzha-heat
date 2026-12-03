import { createPropertyExpression, latest, type StylePropertySpecification } from '@maplibre/maplibre-gl-style-spec';
import type { ExpressionSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import { buildingColor, risen } from './style';
import type { MapTokens } from './tokens';

const spec = latest['paint_fill-extrusion'] as unknown as Record<string, StylePropertySpecification>;

/** Evaluates a fill-extrusion paint value for one building the way MapLibre does. */
function evaluate(name: string, value: ExpressionSpecification, state: Record<string, number>, properties: Record<string, number> = {}) {
  const parsed = createPropertyExpression(value, name, spec[name] as StylePropertySpecification);
  if (parsed.result !== 'success') throw new Error(JSON.stringify(parsed.value));
  return parsed.value.evaluate({ zoom: 14 }, { type: 'Polygon', properties, geometry: [] } as never, state);
}

const tokens = { classes: ['#000001', '#000002', '#000003'], shade: '#d5d9d3' } as unknown as MapTokens;
const height = risen(['get', 'h'] as unknown as ExpressionSpecification);
const color = buildingColor(tokens, ['coalesce', ['feature-state', 'k'], -1] as unknown as ExpressionSpecification);

describe('3D building paint', () => {
  it('keeps a building without its class flat', () => {
    expect(evaluate('fill-extrusion-height', height, {}, { h: 30 })).toBe(0);
  });

  it('raises a coloured building by its rise', () => {
    expect(evaluate('fill-extrusion-height', height, { k: 1, r: 0.5 }, { h: 30 })).toBe(15);
    expect(evaluate('fill-extrusion-height', height, { k: 1, r: 1 }, { h: 30 })).toBe(30);
  });

  it('paints a building in its class, and one with no reading in the no-data shade, never white', () => {
    expect(evaluate('fill-extrusion-color', color, { k: 2 }).toString()).toBe('rgba(0,0,3,1)');
    const none = evaluate('fill-extrusion-color', color, { k: -1 }).toString();
    expect(none).toBe('rgba(213,217,211,1)');
    expect(none).not.toBe('rgba(255,255,255,1)');
  });
});

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Braces must balance: one lost `}` (a merge gone wrong) silently drops every rule after it in the browser. */
describe('stylesheets', () => {
  const dir = join(__dirname);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.css'))) {
    it(`${file} has balanced braces`, () => {
      const css = readFileSync(join(dir, file), 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');
      let depth = 0;
      for (const ch of css) {
        if (ch === '{') depth += 1;
        if (ch === '}') depth -= 1;
        expect(depth).toBeGreaterThanOrEqual(0);
      }
      expect(depth).toBe(0);
    });
  }
});

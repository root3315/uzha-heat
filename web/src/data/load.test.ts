import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadCities, loadLandCover, loadNight, loadPhoto, mayHaveFile, readWithProgress, type Download } from './load';

function streamed(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
      controller.close();
    },
  });
  return new Response(body);
}

describe('readWithProgress', () => {
  it('joins the chunks and reports every step against the total', async () => {
    const seen: Download[] = [];
    const bytes = await readWithProgress(streamed(['{"a":', '1}']), 7, (download) => seen.push(download));
    expect(new TextDecoder().decode(bytes)).toBe('{"a":1}');
    expect(seen).toEqual([
      { received: 0, total: 7 },
      { received: 5, total: 7 },
      { received: 7, total: 7 },
    ]);
  });

  it('never reports more received than the total', async () => {
    const seen: Download[] = [];
    await readWithProgress(streamed(['12345']), 3, (download) => seen.push(download));
    expect(seen.at(-1)).toEqual({ received: 5, total: 5 });
  });
});

describe('optional city files', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('may have a file it declares, or any file when it declares none', () => {
    expect(mayHaveFile(['night', 'photo'], 'photo')).toBe(true);
    expect(mayHaveFile(['night'], 'landcover')).toBe(false);
    expect(mayHaveFile([], 'night')).toBe(false);
    expect(mayHaveFile(undefined, 'night')).toBe(true);
  });

  it('never fetches a file the city does not declare', async () => {
    const city = { name: 'A', nameEn: 'A', country: 'U', center: [1, 2], bbox: [0, 1, 2, 3], lstMean: 40, r2: 0.8 };
    const index = [{ ...city, id: 'bare', files: [] }];
    const fetched: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      fetched.push(url);
      return Promise.resolve(new Response(JSON.stringify(index), { headers: { 'content-type': 'application/json' } }));
    });
    await loadCities();
    expect(await loadNight('bare')).toBeNull();
    expect(await loadLandCover('bare')).toBeNull();
    expect(await loadPhoto('bare')).toBeNull();
    expect(fetched).toEqual([expect.stringMatching(/cities\.json$/)]);
  });
});

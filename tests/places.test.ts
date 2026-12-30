import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { Shorelines } from '../src/globe/shorelines';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
const km = (a: number[], b: number[]) => { const r = Math.PI / 180; return 6371 * Math.acos(Math.min(1, Math.sin(a[1] * r) * Math.sin(b[1] * r) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.cos((a[0] - b[0]) * r))); };

describe('harbours and cities', () => {
  const { ports, cities } = read('places.json') as { ports: number[][]; cities: number[][] }, { gateways } = read('world.json') as { gateways: { name: string; lon: number; lat: number }[] };
  it('gives every port one quay, close to the port', () => {
    expect(ports.length).toBe(gateways.length);
    ports.forEach(([lon, lat, sea], i) => { expect(km([lon, lat], [gateways[i].lon, gateways[i].lat]), gateways[i].name).toBeLessThan(130); expect(sea).toBeGreaterThanOrEqual(0); expect(sea).toBeLessThanOrEqual(360); });
  });
  it('lists large cities with plausible populations in millions', () => { expect(cities.length).toBeGreaterThan(500); for (const [, , pop] of cities) { expect(pop).toBeGreaterThanOrEqual(0.5); expect(pop).toBeLessThan(45); } });

  it('loads one local coast tile at a time and keeps it until the port changes', async () => {
    const bytes = readFileSync(new URL('../public/data/shorelines.bin', import.meta.url));
    const data = gunzipSync(bytes), cells = 192 * 192;
    expect(data.length).toBe(ports.length * cells);
    const request = vi.fn(async () => new Response(Uint8Array.from(bytes)));
    vi.stubGlobal('fetch', request);
    try {
      const shores = new Shorelines(ports.length), texture = shores.texture;
      const elbe = gateways.findIndex(g => g.name === 'Hamburg');
      expect(request).not.toHaveBeenCalled();
      expect(shores.show(elbe, './')).toBe(false);
      await vi.waitFor(() => expect(shores.show(elbe, './')).toBe(true));
      const tile = texture.image.data!, v = texture.version;
      expect(tile.byteLength).toBe(cells);
      expect(Buffer.from(tile).equals(data.subarray(elbe * cells, (elbe + 1) * cells))).toBe(true);
      // The Elbe is narrower than one cell of the global map.
      expect(tile.subarray(88 * 192, 104 * 192).some(x => x < 128)).toBe(true);
      shores.show(elbe, './');
      expect(texture.version).toBe(v);
      shores.show(0, './');
      expect(texture.version).toBe(v + 1);
      expect(Buffer.from(tile).equals(data.subarray(0, cells))).toBe(true);
      expect(request).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });
});

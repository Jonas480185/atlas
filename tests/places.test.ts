import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
const km = (a: number[], b: number[]) => { const r = Math.PI / 180; return 6371 * Math.acos(Math.min(1, Math.sin(a[1] * r) * Math.sin(b[1] * r) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.cos((a[0] - b[0]) * r))); };

describe('harbours and cities', () => {
  const { ports, cities } = read('places.json') as { ports: number[][]; cities: number[][] }, { gateways } = read('world.json') as { gateways: { name: string; lon: number; lat: number }[] };
  it('gives every port one quay, close to the port', () => {
    expect(ports.length).toBe(gateways.length);
    ports.forEach(([lon, lat, sea], i) => { expect(km([lon, lat], [gateways[i].lon, gateways[i].lat]), gateways[i].name).toBeLessThan(130); expect(sea).toBeGreaterThanOrEqual(0); expect(sea).toBeLessThanOrEqual(360); });
  });
  it('lists large cities with plausible populations in millions', () => { expect(cities.length).toBeGreaterThan(500); for (const [, , pop] of cities) { expect(pop).toBeGreaterThanOrEqual(0.5); expect(pop).toBeLessThan(45); } });
});

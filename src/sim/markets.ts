import type { World } from './data';
import { producerValue, type Economy } from './economy';

/** Fixed exposures from public fund reports. Values are scaled to the
 * respective invested amounts, never to an exchange's index level.
 * See docs/MARKETS.md for the two different mappings and source dates. */
export type Basket = 'us500' | 'de40';
interface Holding { area: string; sectors: number[]; label: string; weight: number }

const us = (label: string, tenths: number, ...sectors: number[]): Holding =>
  ({ area: 'USA', label, sectors, weight: tenths / 1000 });
const dax = (label: string, dollars: number, sector: number, area = 'DEU'): Holding =>
  ({ area, label, sectors: [sector], weight: dollars / 46_978_863 });

export const BASKETS: Record<Basket, Holding[]> = {
  // Vanguard 500 Index Fund, 31 Dec 2023. Communications, finance
  // and property map to one Atlas services sector (8.6 + 12.9 + 2.5%).
  us500: [
    us('Technology', 289, 8),
    us('Services', 240, 13),
    us('Health care', 126, 5),
    us('Discretionary', 109, 7, 10),
    us('Industrials', 88, 9, 12),
    us('Staples', 62, 0, 3),
    us('Energy', 39, 1, 4),
    us('Materials', 24, 2, 6),
    us('Utilities', 23, 11),
  ],
  // Global X DAX Germany ETF, 31 Oct 2023. Each of the 40 positions
  // is assigned once, retaining the two non-German reporting countries.
  de40: [
    dax('Services', 18_942_681, 13),
    dax('Chemicals & pharma', 6_172_360, 5),
    dax('Vehicles', 5_987_413, 10),
    dax('Machinery', 4_254_962, 9),
    dax('Aircraft · France', 3_245_950, 10, 'FRA'),
    dax('Electronics', 2_375_636, 8),
    dax('Utilities', 2_045_598, 11),
    dax('Transport', 1_494_576, 12),
    dax('Consumer goods', 1_205_129, 7),
    dax('Materials', 909_918, 6),
    dax('Life science · US', 344_640, 5, 'USA'),
  ],
};

// ECB reference rates, 29 Dec 2023. Units per euro, not streaming quotes.
const perEuro = { EUR: 1, USD: 1.1050, JPY: 156.33, CNY: 7.8509, GBP: .86905 };
export const FX = {
  eurUsd: ['EUR', 'USD'], usdJpy: ['USD', 'JPY'], usdCny: ['USD', 'CNY'], gbpUsd: ['GBP', 'USD'],
} as const;
export type Pair = keyof typeof FX;
export type MarketKey = Pair | Basket;
type Prices = Record<keyof typeof perEuro, number>;
export type MarketValues = Record<MarketKey, number> & {
  factors: Record<Basket, number[]> & { prices: Prices };
};

export function referenceRate(key: Pair) {
  const [base, quote] = FX[key];
  return perEuro[quote] / perEuro[base];
}

const euroArea = 'AUT BEL CYP DEU ESP EST FIN FRA GRC HRV IRL ITA LTU LUX LVA MLT NLD PRT SVK SVN'.split(' ');

/** Construct the sector and consumption weights once per world.
 * Reading the markets never changes production, flows or prices. */
export function marketReader(w: World, economy: Pick<Economy, 'x0' | 'x' | 'cost' | 'cpi'>) {
  const { x0, x, cost, cpi } = economy;
  const euro = euroArea.map(iso => {
    const area = w.areaOf[iso];
    const spending = w.FH.subarray(area * w.S, (area + 1) * w.S).reduce((s, h) => s + h, 0);
    return { area, spending };
  });
  const total = euro.reduce((s, e) => s + e.spending, 0);

  const basket = (key: Basket) => {
    const rows = BASKETS[key].map(row => {
      const ids = row.sectors.map(i => w.areaOf[row.area] * w.S + i);
      return { ids, normal: ids.reduce((s, k) => s + x0[k], 0), weight: row.weight };
    });
    return () => {
      let level = 0;
      const contributions = rows.map(({ ids, normal, weight }) => {
        let profit = 0;
        for (const k of ids) profit += producerValue(x[k], cost[k]);
        const ratio = normal > 0 ? profit / normal : 1;
        level += ratio * weight;
        return (ratio - 1) * weight * 100;
      });
      return { level, contributions };
    };
  };
  const us = basket('us500'), de = basket('de40');
  return (): MarketValues => {
    const usa = us(), germany = de();
    const prices: Prices = {
      EUR: euro.reduce((s, e) => s + cpi[e.area] * e.spending, 0) / total,
      USD: cpi[w.areaOf.USA], JPY: cpi[w.areaOf.JPN], CNY: cpi[w.areaOf.CHN], GBP: cpi[w.areaOf.GBR],
    };
    // Relative purchasing power parity. Store ratios to day zero so
    // traces are comparable and apply the ECB cross rate only for display.
    return {
      us500: usa.level, de40: germany.level,
      eurUsd: prices.USD / prices.EUR, usdJpy: prices.JPY / prices.USD,
      usdCny: prices.CNY / prices.USD, gbpUsd: prices.USD / prices.GBP,
      factors: { us500: usa.contributions, de40: germany.contributions, prices },
    };
  };
}

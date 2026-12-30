/**
 * Every behavioural assumption of the simulation, in one place.
 * The "Model" panel in the app renders this file, so nothing here is hidden from users.
 * Sector order: agriculture, energy, ores, food, fuels, chemicals, metals, consumer goods,
 * electronics, machinery, vehicles, utilities & construction, transport, services.
 */
export const P = {
  /** Starting profit per unit of sales for the illustrative producer equity index only. */
  equityMargin: 0.1,
  /** service speed, km per day: container 16 kn, tanker 12.5 kn, gas 16 kn, bulk 12 kn, car carrier 16 kn */
  speed: [711, 556, 711, 533, 711],
  /** average cargo per laden voyage, tonnes, on a 7 000 km leg; short feeder legs use smaller ships, long hauls larger ones */
  load: [40000, 66000, 45000, 58000, 7000],
  loadByKm: (km: number) => 0.3 + 0.7 * Math.min(2, km / 7000),
  /** days in port, customs and inland haulage added to each sea voyage */
  portDays: 6,
  landDays: 4,
  /** share of goods value that flies and is therefore immune to sea disruption */
  air: [0.02, 0, 0, 0.02, 0, 0.18, 0.05, 0.08, 0.38, 0.14, 0.04],

  /** transit cost of a passage in equivalent km: tolls, waiting, size limits. [box ships, tankers & bulk] */
  toll: { suez: [900, 1300], panama: [1900, 7500], bosporus: [200, 300], danish: [50, 50], sunda: [100, 900] } as Record<string, [number, number]>,
  /** masters wait at a closed passage if that is quicker than the detour; exports stop loading if the wait exceeds this many days */
  holdLoadingAfter: 7,

  /** normal stock cover of each input, days of use */
  stockDays: [45, 45, 50, 30, 28, 40, 45, 50, 32, 45, 40, 0, 0, 0],
  /** firms hold unequal stocks: with r = stock / normal, a share (1 - r) ^ k of users has already run out */
  stockSpread: 2.2,
  /** how strictly production needs an input once it is rationed, 0..1 (Leontief at 1; after Pichler et al. 2020) */
  criticality: [0.7, 0.9, 0.8, 0.6, 0.75, 0.65, 0.75, 0.4, 0.85, 0.5, 0.45, 0.6, 0.4, 0.2],
  /** share of a lost supplier's volume that buyers can move to other origins */
  substitution: [0.8, 0.8, 0.7, 0.8, 0.8, 0.65, 0.7, 0.8, 0.35, 0.4, 0.5, 0, 0, 0],
  substitutionDays: 35,
  /** output producers can add above normal */
  spareCapacity: [0.02, 0.02, 0.05, 0.08, 0.05, 0.08, 0.1, 0.12, 0.06, 0.1, 0.1, 0.1, 0.1, 0.1],
  /** days over which buyers close a gap between target and actual stock */
  restockDays: 60,
  /** panic ordering, multiple of current use. This moves prices ... */
  maxOverOrder: 1.035,
  /** ... but extra goods are only made once a buyer's own supply runs on schedule again, up to this multiple */
  maxRestock: 1.025,
  /** 'on schedule': fewer extra days in the pipeline than this, averaged over all sources; and lost sources below 1% */
  onScheduleDays: 0.1,
  /** share of a longer pipeline that buyers actively refill by over-ordering */
  pipelineRefill: 0.15,

  /** world price reacts to (supply / demand) ^ -k. Inverse short-run elasticities. */
  scarcity: [2.2, 9, 1.6, 1.6, 6, 1, 1, 0.5, 1.4, 0.5, 0.6, 0, 0, 0],
  /** traders price in expected losses before stocks run down */
  worldPriceDays: 9,
  maxWorldPrice: 3.5,
  /** pass-through half of price changes to buyers, days */
  passDays: [20, 8, 30, 35, 10, 40, 40, 55, 50, 60, 60, 60, 45, 120],
  /** share of domestic supply that follows world prices */
  worldPass: [0.5, 0.6, 0.7, 0.4, 0.75, 0.6, 0.6, 0.5, 0.7, 0.5, 0.5, 0, 0, 0],
  /** own-price elasticity of final demand */
  demandElasticity: [0.25, 0.2, 0.4, 0.3, 0.25, 0.4, 0.5, 0.8, 0.8, 0.7, 0.9, 0.3, 0.4, 0.3],
  /** share of lost income that households stop spending, and the lag */
  incomeMultiplier: 0.45, incomeDays: 45,
  /** a higher price is mostly someone else's income (shippers, producers); this share of it is a real loss to buyers */
  priceLoss: 0.35,

  /** fleet use at baseline and steepness of the freight rate curve, by vessel class */
  baseRate: 1, freightSteepness: [8.5, 5, 5, 4.5, 6], freightDays: 14, maxFreight: 8,
  /** share of cargo exposed to spot rates; the rest is on contract */
  spotShare: 0.45,
  /** extra capacity from sailing faster when rates are high */
  speedUp: 0.04,
  /** ships of blocked cargo are trapped, idle or re-deployed on longer replacement hauls: this share of their capacity stays absorbed */
  blockedWork: 1,
  /** new ships and re-deployment slowly restore rates, days */
  fleetAdaptDays: 420,
  /** door-to-door freight, $ per tonne = a + b x 1000 km, by class */
  freightCost: [[45, 9], [4, 0.9], [15, 2.6], [6, 1.1], [90, 11]] as [number, number][],

  /** Armington elasticity of import sourcing to tariffs, and adjustment time */
  tariffElasticity: 2.5, tariffDays: 90,
  /** ports can handle this multiple of normal import volume; the rest queues */
  portHandling: 1.18,
  /** a closed port's cargo moves to sister ports in the same country up to this multiple of their normal volume */
  portDivert: 0.35,
  /** pipelines that bypass a passage: share of an area's tanker exports that can shift coast */
  bypass: { SAU: 0.62, ARE: 0.75 } as Record<string, number>,
};
export type Params = typeof P;

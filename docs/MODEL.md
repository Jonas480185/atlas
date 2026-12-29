# The Atlas model

Constants named here are in [`src/sim/params.ts`](../src/sim/params.ts). Time moves in days. State advances on a fixed quarter-day grid, so the same events give the same result however the clock is run; going back in time replays them.

## 1. Baseline

- **Economy.** OECD ICIO 2023 aggregated to 92 areas (83 economies and 9 groups) and 14 sectors, 11 of them goods. World value added is $100tn and trade $27tn. With no events the model stays at this baseline; a test checks 200 days.
- **Weights.** BACI tonnes per dollar turn trade values into cargo: 14.9 Gt in total, 11.8 Gt by sea (UNCTAD puts seaborne trade near 12.3 Gt).
- **Ports.** Each area ships through its largest PortWatch ports, weighted by observed traffic for each vessel type. The result is 35,430 port-to-port flows.
- **Groups.** The source file codes some small economies in blocks without listing their members. Membership was **inferred** by matching GDP and industry mix. Treat results for areas named "Other ..." as indicative. A passage closure hits the whole group: Yemen shares the Gulf group's losses when Hormuz shuts, although its ports are outside.

## 2. Ships and freight

- Route cost is distance plus a toll in equivalent kilometres (`toll`) covering fees, queues and size limits.
- A closure of severity *s* diverts or stops the share *s* of traffic. With a known end date, captains compare the wait with the detour. Exports stop loading if the wait exceeds `holdLoadingAfter`.
- Ships at sea turn off from where they are. Cargo already past the passage is unaffected.
- The diversion count weights each rerouted marker by the number of ships it represents. A vessel leaves this count when the diverted voyage ends. New voyages that set out on a longer route are already planned that way. A highlighted delay compares the two estimated arrival times of one ship when it changed course.
- Freight rates follow (work ÷ fleet) ^ `freightSteepness`, by vessel class. Work is tonne-kilometres, so detours absorb ships. `spotShare` of cargo pays the going rate. The fleet adapts over `fleetAdaptDays`.
- Pipelines let part of Saudi and Emirati oil bypass Hormuz (`bypass`). It is then loaded at another port, so a delivery time can fall while volume is lost.

## 3. Production

Each area holds one pooled stock of each good, with a normal cover of `stockDays`.

“Goods arriving” is the value of goods imports cleared today after queues, divided by normal daily imports. The world total is a ratio of sums. A port visit shows this measure for the entire destination economy across all routes, alongside its output and lowest relative stock among goods with normal annual use above $500 million. The import series starts on the day of the diversion. Domestic deliveries and services are excluded. The animated ship illustrates one route. Production and imports follow the aggregate flows.

1. Imports land, limited by port capacity (`portHandling`).
2. With *r* = stock ÷ normal, the share of users still supplied is 1 − (1 − *r*) ^ `stockSpread`, because firms hold unequal stocks.
3. A sector's output is limited by its scarcest input, softened by `criticality`.
4. Buyers order what they use plus a share of their stock gap. Orders above normal use move **prices** up to `maxOverOrder`. They raise **output** only for buyers whose own deliveries are back on schedule (`maxRestock`), so stocks are rebuilt after a disruption rather than during it.
5. Lost suppliers are partly replaced (`substitution`, over `substitutionDays`).

This is an adaptive input-output model in the tradition of Hallegatte's ARIO, with input criticality after Pichler et al.

## 4. Prices and demand

- A world price moves with (made ÷ wanted) ^ −`scarcity`. Costs, freight, tariffs and local shortages pass through over `passDays`.
- Households cut spending by `incomeMultiplier` of lost income. Only `priceLoss` of a price rise counts as lost income, since the rest is earned by shippers and producers.
- Tariffs shift sourcing with a constant elasticity (`tariffElasticity`) over `tariffDays`.

## 5. Comparison with real events

`npm run backtest` replays three disruptions and writes the table shown in the app.

- **Red Sea 2024.** The diverted share (55%) is an input, so matching Suez traffic is not evidence. Traffic round the Cape (1.85 against 1.81) is.
- **Suez grounding 2021.** The queue is an outcome of the routing and fleet model, not an input. Ships are a random sample, so single runs scatter between about 400 and 560; the backtest reports the mean of twelve starting days, 480 ± 47 (standard deviation). That is 15 to 30% above the observed 370 to 420, and it has not been tuned away.
- **Hormuz 2026.** The energy exponent was tuned to Brent in month 1, so month 1 is in-sample. Month 2 is too low (1.43 against 1.65).
- **Container rates** peak at 1.62× against roughly 2 to 3.5× in spot indices.

Simulated baseline cargo against PortWatch, in million tonnes a day, 2023:

| Passage | Atlas | PortWatch |
|---|---|---|
| Suez | 4.3 | 3.4 |
| Hormuz | 3.5 | 3.7 |
| Malacca | 8.3 | 8.3 |
| Gibraltar | 4.9 | 4.1 |
| Dover | 3.6 | 3.5 |
| Taiwan | 5.6 | 5.6 |
| Good Hope | 2.7 | 3.0 |
| Panama | 1.5 | 0.8 |
| Korea | 1.2 | 2.9 |
| Sunda | 0.3 | 1.1 |

## 6. Known weaknesses

- Panama carries too much cargo at baseline; Korea and Sunda too little. Coastal and domestic shipping is missing, so ship counts fit less well than tonnes.
- No policy response: no central banks, subsidies, exchange rates or strategic oil releases. Long closures therefore look worse than they would be.
- Output and price effects have not been validated against national accounts. Most behavioural constants are judgement calls informed by published ranges.
- Severity is the same for all ship types. In 2024 container lines left the Red Sea more than tankers did.
- Pooled national stocks hide firm-level shortages.
- Ships are illustrative samples of real flows, not tracked vessels.

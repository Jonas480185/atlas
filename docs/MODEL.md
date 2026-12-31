# The Atlas model

Constants named here are in [`src/sim/params.ts`](../src/sim/params.ts). Time moves in days. State advances on a fixed quarter-day grid, so the same events give the same result however the clock is run; going back in time replays them.

## 1. Baseline

- **Economy.** OECD ICIO 2023 aggregated to 92 areas (83 economies and 9 groups) and 14 sectors, 11 of them goods. World value added is $100tn and trade $27tn. With no events the model stays at this baseline; a test checks 200 days.
- **Weights.** BACI tonnes per dollar turn trade values into cargo: 14.9 Gt in total, 11.8 Gt by sea (UNCTAD puts seaborne trade near 12.3 Gt).
- **Ports.** Each area ships through its largest PortWatch ports, weighted by observed traffic for each vessel type. The result is 35,430 port-to-port flows.
- **Groups.** The source file codes some small economies in blocks without listing their members. Membership was **inferred** by matching GDP and industry mix. Treat results for areas named "Other ..." as indicative. A passage closure hits the whole group: Yemen shares the Gulf group's losses when Hormuz shuts, although its ports are outside.

### The source matrix

The [2023 ICIO file](../DATA.md#trade-and-population) records intermediate purchases in matrix `Z`. Each axis pairs 96 economies or groups with 50 industries. Of the 4,800 × 4,800 cells, 13,541,242 have a positive value. A cell can include many transactions, including purchases within one economy or industry.

For example, row `TWN_C26` (computer, electronic and optical products) and column `DEU_C29` (motor vehicles, trailers and semi-trailers) give 165.1325 million current US dollars at basic prices. This is the source table's estimate for the year. The [pipeline](../pipeline/economy.py) pools inputs by destination before the simulation starts, so individual supplier-to-buyer pairs cannot be recovered from the browser data.

The figures can be checked in R with the [2023 file](https://doi.org/10.5281/zenodo.25008797).

```r
Z <- readRDS("ICIO2026_2023.rds")$Z
dim(Z)
sum(Z > 0)
Z["TWN_C26", "DEU_C29"]
```

### What the browser keeps

Atlas stores trade by origin, destination and sector (`T`, 92 × 92 × 14 = 118,496 values). It stores intermediate use by destination, supplying sector and buying sector (`U`, 92 × 14 × 14 = 18,032 values). For every area and sector, supply must balance use.

```text
domestic supply + imports = intermediate use + final demand
         Σₒ T[o, d, s]    =  Σⱼ U[d, s, j]  + FD[d, s]
```

The [pipeline](../pipeline/economy.py) checks this balance before rounding to 32-bit floats. The six [files loaded by the simulation](../src/sim/data.ts) total 1,927,284 bytes before compression. They contain the aggregated economy and maritime network. The globe textures, geometry and application code load separately.

## 2. Ships and freight

- Route cost is distance plus a toll in equivalent kilometres (`toll`) covering fees, queues and size limits.
- A closure of severity *s* diverts or stops the share *s* of traffic. With a known end date, captains compare the wait with the detour. Exports stop loading if the wait exceeds `holdLoadingAfter`.
- Ships at sea turn off from where they are. Cargo already past the passage is unaffected.
- The diversion count weights each rerouted marker by the number of ships it represents. A vessel leaves this count when the diverted voyage ends. New voyages that set out on a longer route are already planned that way. A highlighted delay compares the two estimated arrival times of one ship when it changed course.
- The [freight model](../src/sim/freight.ts) measures capacity demand in tonne-days by vessel class. It weights sailing and waiting days by annual cargo tonnage, excluding the fixed port allowance. For blocked cargo, `blockedWork` specifies how much of its usual demand remains.
- Pipelines let part of Saudi and Emirati oil bypass Hormuz (`bypass`). It is then loaded at another port, so a delivery time can fall while volume is lost.

### Container freight in the Panama scenario

The [README example](../README.md#wie-umwege-die-frachtrate-verändern) uses the [Panama drought preset](../src/ui/scenarios.ts) after seven days of normal operation. It removes 45% of canal slots for 180 days. Day 0 in the chart is the moment the routes change. The two lines show percentage changes from normal for the worldwide container fleet.

Write `r` for capacity demand divided by normal demand. Fleet capacity `F` and the spot rate `R` both start at 1. Each day the [economy](../src/sim/economy.ts) applies these updates in order, using the [container parameters](../src/sim/params.ts).

```text
F      ← F + (r − F) / 420
u      = r / (max(F, 1) × (1 + 0.04 × clamp(R − 1, 0, 1)))
target = clamp(u^8.5, 0.55, 8)
R      ← R + (target − R) / 14
```

On day 1, `r = 1.0280375` gives `u ≈ 1.02797`. The target is 1.26424 and the rate reaches 1.01887. Higher rates encourage faster sailing, which adds up to 4% effective capacity. By day 30 the rate reaches 1.16938. The model exposes 45% of cargo to spot rates (`spotShare`), so a change in this index applies only to part of the freight bill.

The [regression test](../tests/validation.test.ts) checks the first update and compares the [chart](media/containerfracht.svg) with a fresh simulation. After a deliberate model change, `npm test -- tests/validation.test.ts -u` regenerates the figure.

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

### Reading the market panel

The container rate is the modelled price of shipping containers relative to its baseline. Consumer prices measure the cost of the household basket. The world figure weights each area by its baseline value added. A reading of +0.50% means that the basket costs 0.50% more than usual on that day. It gives no annual rate of inflation.

The **simulated world stock index** is a separate experiment. Give each area and industry one hypothetical producer. Let `x₀` be its normal output, `x` its current output and `c` its unit cost index, with a normal value of 1. Assume fixed selling prices, a starting margin `m = 0.10` and a constant price-to-earnings multiple. Each unit of additional cost reduces this margin one for one.

```text
index = 100 × Σ [x × max(0, 1 − (c − 1) / m)] / Σ x₀
```

At unchanged output, a producer whose unit cost rises from 1.00 to 1.01 loses a tenth of its contribution. The floor applies to each producer separately. Freight and tariffs already enter through input prices. Adding them again would count their effects twice.

The [calculation](../src/sim/economy.ts) reads the economy at each snapshot and has no effect on orders, prices or routes. The margin is an illustrative assumption. There are no live quotes, expectations or trading data. The [S&P 500 and DAX simulations and the four currency pairs](MARKETS.md) use the same economy with historical fund allocations or ECB reference rates. The [tests](../tests/equities.test.ts) cover the normal level, output changes, costs, the loss floor and review of an earlier day.

## 5. Historical comparisons

[The comparison script](../scripts/backtest.ts) checks three historical disruptions. `npm run backtest -- --check` compares the results with the [table in the app](../src/ui/validation.json). `npm run backtest` updates it. These are retrospective checks. The model also uses traffic observations and prices to set some of its inputs.

### Red Sea, 2024

The scenario sends 55% of traffic away from Bab el-Mandeb. The model uses the estimated daily **number of transits** on the resulting routes (`passLoad`), divided by the counts on the original routes. [IMF PortWatch](https://portwatch.imf.org/) provides the observed number of daily transits (`n_total`). Each month gets equal weight. The comparison divides the February–December 2024 average by the January–October 2023 average.

| Passage | Model baseline per day | PortWatch baseline per day | Model ratio | PortWatch ratio |
|---|---:|---:|---:|---:|
| Suez Canal | 112.8 | 73.6 | 0.56 | 0.53 |
| Cape of Good Hope | 61.4 | 48.8 | 1.98 | 1.81 |

A similar percentage change can mask a large error in the starting level. The route model counts return trips using assumed vessel loads. It misses some coastal and domestic trade. On the globe, the cargo readout (`passMt`) measures **tonnes**. [A regression test](../tests/validation.test.ts) keeps those tonnes out of the comparison with ship counts.

The global container rate in the model peaks at 1.62 times normal over 330 days. [UN Trade and Development, February 2024](https://unctad.org/system/files/official-document/osginf2024d2_en.pdf#page=14) reported a factor of 2.22 for average Shanghai spot rates between early December and early February, and about 3.5 for Shanghai to Northern Europe between early November and 9 February. Routes, dates and rate coverage differ.

### Suez grounding, 2021

The six-day closure starts on 12 different model days, four days apart. Each run samples the estimated queue every six hours. The mean peak is 480 ships with a sample standard deviation of 47. [Reuters on 29 March](https://uk.investing.com/news/commodities-news/suez-canal-authority-says-stranded-ship-partially-refloated-2334533) reported at least 369 waiting. [The later count](https://www.timesofisrael.com/backlog-of-422-ships-at-suez-canal-cleared-after-stuck-boat-freed/) put the backlog at 422. These counts refer to different times. Atlas overshoots both.

### Strait of Hormuz, 2026

The exercise estimates the restriction from PortWatch transit counts for April–October 2026 against the same 2023 reference, capped at 96%. This uses later information. The two 30-day averages of the simulated energy index are 1.36 and 1.43. The basket includes oil, gas and coal. [EIA Brent spot prices](https://www.eia.gov/dnav/pet/hist/RBRTEM.htm) for February, March and April 2026 were 70.89, 103.13 and 117.29 USD per barrel. The last two months give ratios of 1.45 and 1.65 relative to February. The first ratio informed calibration.

### Separate experiment

The [90-day Suez case](SUEZ.md) is a hypothetical full closure. It uses a different duration and a different measure, the value of goods cleared each day.

## 6. Known weaknesses

- Panama carries too much cargo at baseline; Korea and Sunda too little. Coastal and domestic shipping is missing, so ship counts fit less well than tonnes.
- No policy response: no central banks, subsidies, exchange-rate feedback or strategic oil releases. Long closures therefore look worse than they would be.
- Output and price effects have not been validated against national accounts. Most behavioural constants are judgement calls informed by published ranges.
- Severity is the same for all ship types. In 2024 container lines left the Red Sea more than tankers did.
- Pooled national stocks hide firm-level shortages.
- Ships are illustrative samples of real flows, not tracked vessels.

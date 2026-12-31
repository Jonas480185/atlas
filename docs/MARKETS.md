# From trade to markets

When a ship arrives late, a factory can use up its inputs. Once production falls or inputs get more expensive, the same shock reaches producers and households differently. Atlas uses these two responses to run stock and currency experiments. Each experiment reads the recorded economy at the selected time. It cannot change orders, shipping or prices.

## Three equity baskets

Each basket starts at 100. The world basket uses normal sales across all economies and industries. The US and German baskets use the investment mix of funds tracking the S&P 500 and DAX, respectively. Their names identify the comparison. Every move after day zero comes from simulated production and costs. Atlas has no live market feed and does not replicate either index provider’s calculation.

For each producer, Atlas estimates how much of a 10% margin survives a change in input cost. For a group of producers, divide the sum of these earnings by the group's earnings under normal conditions. The [producer model](MODEL.md#reading-the-market-panel) assumes fixed selling prices and a constant earnings multiple.

```text
basket level = 100 × sum(weight × group earnings ratio)
group contribution in points = 100 × weight × (group earnings ratio − 1)
```

All point contributions add up to the change from 100, before display rounding. With unchanged output, a 1% unit cost increase across US electronics alone cuts its assumed earnings by 10%. At a 28.9% weight this subtracts 2.89 points from the US basket. A worldwide electronics shock can also affect the other groups through their own suppliers.

In **Weights**, each rectangle occupies its share of the simulated basket. Before a disruption, the labels show weights. When contributions reach 0.005 points, the labels switch to index points. Red indicates a negative contribution and green a positive one. Colour intensity scales to the largest absolute contribution on the displayed day. Select a rectangle to see both figures, including for groups too small to label. Pin a day on the chart before switching to Weights to inspect that day.

### S&P 500 proxy

The [Vanguard 500 Index Fund's annual report](https://www.sec.gov/Archives/edgar/data/36405/000110465924029337/tm242570d1_ncsr.htm) gives its allocation on 31 December 2023. Atlas maps the reported sectors to its US industries. Within a group, baseline output determines the split.

| Group | Weight | Atlas activities |
| --- | ---: | --- |
| Technology | 28.9% | Electronics |
| Services | 24.0% | Services, combining finance, communication and real estate |
| Health care | 12.6% | Chemicals and pharmaceuticals |
| Discretionary | 10.9% | Consumer goods and vehicles |
| Industrials | 8.8% | Machinery and transport |
| Staples | 6.2% | Agriculture and food products |
| Energy | 3.9% | Extraction and refining |
| Materials | 2.4% | Ores and metals |
| Utilities | 2.3% | Utilities and construction |

This is a coarse mapping. For example, a software company can be far less exposed to a shortage of physical components than the electronics producer used here.

### DAX proxy

The [Global X DAX Germany ETF](https://www.globalxetfs.com/funds/dax) reported 40 holdings on 31 October 2023. Atlas groups the common and preferred positions from [pages 116–118 of the annual report](https://www.sec.gov/Archives/edgar/data/1432353/000093041324000064/c107641_ncsr.htm) by activity and country. Dividing by the invested equity value of $46,978,863 gives the weights. This excludes the remaining net assets. The [mapping](../src/sim/markets.ts) assigns, for example, German software to services, motor manufacturers to vehicles, Airbus to French transport equipment and QIAGEN to US life sciences using the countries in the filing.

The two funds report on different dates. The weights remain fixed across the experiment. The model omits rebalancing, dividends, changes in valuations, hedging and security-level financial statements. It cannot predict index returns.

## Currency pairs

The [ECB's 29 December 2023 reference rates](https://eur-lex.europa.eu/eli/C/2024/1/oj/eng/pdf) give 1.1050 US dollars, 156.33 yen, 7.8509 yuan and 0.86905 pounds per euro. Atlas calculates the cross rates. EUR/USD is the number of dollars per euro. USD/JPY is the number of yen per dollar.

For a pair A/B, a rise in B's prices relative to A's raises the number of B units needed to match one unit of A. Each price level equals 1 at the start.

```text
reference A/B = ECB units of B per euro / ECB units of A per euro
simulated A/B = reference A/B × household price level B / household price level A
```

For the euro, Atlas combines the [20 economies in the euro area in 2023](https://www.ecb.europa.eu/press/pr/date/2023/html/ecb.pr230101~2046d0fd6f.en.html). Each weight is that economy's share of baseline household spending in the Atlas input-output data. The other four currencies use their economy's household price level. An equal proportional price change in both economies leaves the pair unchanged.

This is an immediate application of [relative purchasing power parity](https://www.elibrary.imf.org/view/journals/022/0032/003/article-A013-en.xml). The experiment isolates price differences. Actual currencies can diverge from purchasing power for long periods, and interest rates, policy, capital flows and risk sentiment are absent here. Historical rates only set the starting scale. Simulation days have no calendar date.

[Market tests](../tests/markets.test.ts) check baseline rates, cross rates, industry weights, point attribution, replay and the euro area boundary.

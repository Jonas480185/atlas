import { useEffect, useRef } from 'react';
import { P } from '../sim/params';
import { useAtlas } from './store';
import validation from './validation.json';

const range = (a: number[]) => { const v = a.filter((x) => x > 0), lo = Math.min(...v), hi = Math.max(...v); return lo === hi ? `${lo}` : `${lo} to ${hi}`; };
export function Model() {
  const ref = useRef<HTMLDialogElement>(null), w = useAtlas((s) => s.world), close = () => useAtlas.setState({ model: false }); useEffect(() => { ref.current?.showModal(); }, []);
  const goods = w?.sectors.slice(0, 11) ?? [], per: [string, (i: number) => string, string][] = [['Normal stock, days', (i) => `${P.stockDays[i]}`, ''], ['Buyers who can switch', (i) => `${Math.round(P.substitution[i] * 100)}%`, ''], ['How essential', (i) => `${Math.round(P.criticality[i] * 100)}%`, ''], ['Price response', (i) => `${P.scarcity[i]}`, ''], ['Flown', (i) => `${Math.round(P.air[i] * 100)}%`, '']];
  return (
    <dialog ref={ref} className="model" onClose={close} onClick={(e) => e.target === ref.current && ref.current?.close()} aria-labelledby="mt"><div>
      <header><h2 id="mt">How Atlas works</h2><button className="text" onClick={() => ref.current?.close()}>Close</button></header>
      <p className="lead">Atlas starts from trade data for 2023. The simulation shows how a disruption could travel through supply chains. It cannot predict the size of a real crisis.</p>
      <h3>Reading the charts</h3>
      <p>History uses monthly vessel counts from IMF PortWatch. Select a passage and pin a month to compare traffic across locations. Stocks, FX and Economy use model days. Press M to expand the current chart. Select a point to inspect all indicators together. The CSV includes all 13 model series in the selected time window. Long runs retain fewer samples from early days.</p>
      <p>The daily import gap compares goods cleared today with an average day in 2023 at baseline prices, across all modes of transport. A backlog can clear later. The global total includes regional groups, while the ranking lists individual economies.</p>
      <h3>From a closed strait to a dearer car</h3>
      <ol><li><b>Ships.</b> Every cargo flow takes its cheapest sea route. When a passage shuts, the captain compares waiting with going round, and ships already at sea turn off where the new route leaves the old one.</li><li><b>Freight.</b> Longer routes use up ships. Rates climb steeply once the fleet is short.</li><li><b>Inventories.</b> Firms use their reserves when deliveries run late, then ration supplies.</li><li><b>Output.</b> A factory short of an essential input slows down, which leaves its own customers short.</li><li><b>Prices.</b> Scarcity and freight costs pass through to buyers, who spend less or buy elsewhere.</li></ol>
      <h3>From a passage to its ports</h3>
      <p>Port shares use tonnes assigned to each destination through the selected passage in the 2023 baseline. Each flow counts once per passage. The arcs connect ports directly. Ships follow the sea network below. Choose Global to see all goods imports.</p>
      <p>The inset shows model ships near the selected site. Barriers and cranes illustrate restrictions. The count of ships due to stop refers to the displayed sample. Ports and signals are schematic and the camera light is illustrative.</p>
      <h3>Following a diversion</h3>
      <p>Extra days and kilometres compare the same simulated cargo just before and after a course change. On short voyages the clock can pause while the camera frames the comparison. The ship count estimates how many vessels changed course at sea and are still on that voyage.</p>
      <p>“Visit port” pauses the run 21 days later. The figures cover the destination economy across all routes. Imports count goods that cleared the queue that day, by value. The chart marks the low since the diversion. Firms can draw on inventories while deliveries fall, so output may change much later.</p>
      <h3>Stocks and currencies</h3>
      <p>Imagine one company per industry in each economy. Sales follow production at fixed selling prices. Each company starts with a {Math.round(P.equityMargin * 100)}% profit margin. An extra dollar of input costs takes a dollar off earnings. Freight and tariffs already enter through those costs.</p>
      <p>Each share price tracks earnings at a fixed multiple and stops at zero. All three stock simulations start at 100. World stocks use normal sales as weights. The S&amp;P 500 and DAX simulations use 2023 fund holdings grouped by industry. Technology, for instance, follows electronics production. All share prices are simulated. Atlas has no live market feed.</p>
      <p>FX starts from European Central Bank rates on 29 December 2023. If household prices rise faster in the euro area than in the US, a euro buys fewer dollars in this model. Atlas applies the change immediately. Trading and interest rates play no part. Neither stocks nor currencies feed back into trade.</p>
      <h3>What is measured</h3>
      <table className="txt"><thead><tr><th>Data</th><th>Used for</th></tr></thead><tbody>
        <tr><td><a href="https://www.oecd.org/en/data/datasets/inter-country-input-output-tables.html" target="_blank" rel="noreferrer">OECD Inter-Country Input-Output tables</a>, 2023</td><td>Which industry buys what from whom, in {w ? w.R : 92} economies and 14 sectors</td></tr>
        <tr><td><a href="https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37" target="_blank" rel="noreferrer">CEPII BACI</a>, 2023</td><td>Tonnes traded between countries</td></tr>
        <tr><td><a href="https://portwatch.imf.org" target="_blank" rel="noreferrer">IMF PortWatch</a>, 2019 to 2026</td><td>Ports, their size, and observed traffic at the straits</td></tr>
        <tr><td>Natural Earth, NASA Blue Marble, Black Marble and VIIRS, Mapzen terrain tiles</td><td>Coasts, satellite colour, city lights, clouds, land relief and sea depth</td></tr><tr><td>World Bank</td><td>Population</td></tr></tbody></table>
      <p className="hint">Atlas groups trade flows, averages traffic counts by month and converts maps to 3D terrain. {import.meta.env.PROD && <a href="./licences.txt" target="_blank" rel="noreferrer">Data sources, credits and software licences</a>}</p>
      <h3>How the model compares with past disruptions</h3>
      <table><thead><tr><th>Comparison</th><th>Atlas</th><th>Reference</th></tr></thead><tbody>
        {validation.map((v) => <tr key={v.check}><td>{v.check}</td><td>{v.simulated}</td><td>{v.observed}</td></tr>)}</tbody></table>
      <p>The Red Sea run assumes 55% of traffic avoids Bab el-Mandeb. The first two rows compare changes in ship counts with IMF PortWatch. Atlas overestimates the increase around the Cape.</p>
      <p className="hint">UNCTAD reports separate spot rates from Shanghai for all routes and for Northern Europe. The two queue counts refer to ships waiting and the eventual backlog. The model shows the mean and standard deviation of 12 peak queues.</p>
      <p className="hint">The energy index covers oil, gas and coal. The reference is the EIA Brent price relative to February 2026. Month one helped set the model response, so only month two offers a separate comparison.</p>
      <h3>What is assumed</h3>
      <table className="wide"><thead><tr><th />{per.map((p) => <th key={p[0]}>{p[0]}</th>)}</tr></thead><tbody>{goods.map((g, i) => <tr key={g}><td>{g}</td>{per.map((p) => <td key={p[0]}>{p[1](i)}</td>)}</tr>)}</tbody></table>
      <ul><li>Ships sail {range(P.speed.map((v) => Math.round(v / 44.45)))} knots by type. Port time, customs and inland haulage add {P.portDays} days to a sea voyage.</li><li>Buyers take about {P.substitutionDays} days to switch supplier, and rebuild stocks over about {P.restockDays} days.</li><li>{Math.round(P.spotShare * 100)}% of cargo pays the going freight rate. The rest is on contract.</li><li>Producers can raise output {range(P.spareCapacity.map((v) => Math.round(v * 100)))}% above normal.</li><li>Households stop spending {Math.round(P.incomeMultiplier * 100)}% of the income they lose. {Math.round(P.priceLoss * 100)}% of a price rise counts as lost income; the rest is earned by someone else.</li><li>Pipelines can carry {Math.round(P.bypass.SAU * 100)}% of Saudi and {Math.round(P.bypass.ARE * 100)}% of Emirati tanker exports past Hormuz.</li></ul>
      <p>Trade assumptions are in <code>src/sim/params.ts</code>. Most are judgement calls informed by published ranges. The fund weights and exchange rates are in <code>src/sim/markets.ts</code>.</p>
      <h3>What is drawn larger than life</h3>
      <ul><li>Mountains are exaggerated about 4 to 16 times and the sea floor 1.5 to 7 times, least when you are close.</li><li>Ships are far larger than real ones, and each stands for several. The Suez and Panama canals are widened to fit them.</li><li>Harbours and cities are generated. The place and direction of each quay come from the coastline and city size from population; the cranes, buildings, streets and fields are not surveyed. Both share the ships' oversized scale.</li><li>Waves, lightning, the northern lights and the moon are there for looks.</li><li>Clouds come from seven days in spring 2024. They are not today's weather.</li><li>A country rises with the size of its change, whether loss (magenta) or gain (teal).</li></ul>
      <h3>What it leaves out</h3>
      <ul><li>Central banks, governments, currency trading, wars and expectations. No one reacts with policy.</li><li>Strategic oil reserves are not released.</li><li>Coastal and domestic shipping, so ship counts in the Korea and Danish straits run low.</li><li>Each country holds one pooled stock of each good. Real shortages are patchier.</li><li>Some small economies are only modelled in groups, and the make-up of those groups was inferred.</li></ul>
    </div></dialog>);
}

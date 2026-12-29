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
      <p className="lead">Atlas starts with measured trade flows. The simulation shows how a disruption can spread and roughly how large the effects might be. It makes no forecasts.</p>
      <h3>Following one shipment</h3>
      <p>Choose “Scenarios” to test Suez, Hormuz or a cut in Chinese production. Each setting starts on day 0 with the same ships and goods in transit. Your free globe pauses while you compare the next 60 days.</p>
      <p>During “Play voyage”, click the moving ship to step aboard at that moment. “Port” shows its arrival or the berth it missed. Under “Impact”, drag the chart to change the day. The stacks and tanks at the quay represent the wider economy. Tap the day for the exact measure.</p>
      <h3>From a closed strait to a dearer car</h3>
      <ol><li><b>Ships.</b> Every cargo flow takes its cheapest sea route. When a passage shuts, the captain compares waiting with going round, and ships already at sea turn off where the new route leaves the old one.</li><li><b>Freight.</b> Longer routes use up ships. Rates climb steeply once the fleet is short.</li><li><b>Stocks.</b> Goods arrive late or not at all. Firms live off stock, then ration.</li><li><b>Output.</b> A factory short of an essential input slows down, which leaves its own customers short.</li><li><b>Prices.</b> Scarcity and freight costs pass through to buyers, who spend less or buy elsewhere.</li></ol>
      <h3>Closing Suez on the free globe</h3>
      <p>The extra days compare arrival times for one simulated ship just before and after the canal closes. The ship count estimates how many vessels changed course at sea and are still on that voyage.</p>
      <p>“Visit port” pauses the run 21 days later. The figures cover the destination economy across all routes. Imports count goods that cleared the queue that day, by value. The chart marks the low since the diversion. Firms can draw on stocks while deliveries fall, so output may change much later.</p>
      <h3>What is measured</h3>
      <table className="txt"><thead><tr><th>Data</th><th>Used for</th></tr></thead><tbody>
        <tr><td><a href="https://www.oecd.org/en/data/datasets/inter-country-input-output-tables.html" target="_blank" rel="noreferrer">OECD Inter-Country Input-Output tables</a>, 2023</td><td>Which industry buys what from whom, in {w ? w.R : 92} economies and 14 sectors</td></tr>
        <tr><td><a href="https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37" target="_blank" rel="noreferrer">CEPII BACI</a>, 2023</td><td>Tonnes traded between countries</td></tr>
        <tr><td><a href="https://portwatch.imf.org" target="_blank" rel="noreferrer">IMF PortWatch</a>, 2019 to 2026</td><td>Ports, their size, and observed traffic at the straits</td></tr>
        <tr><td>Natural Earth, NASA Blue Marble, Black Marble and VIIRS, Mapzen terrain tiles</td><td>Coasts, satellite colour, city lights, clouds, land relief and sea depth</td></tr><tr><td>World Bank</td><td>Population</td></tr></tbody></table>
      <p className="hint">All of these were aggregated or converted for Atlas. The full list with terms is in the project's README. {import.meta.env.PROD && <a href="./licences.txt" target="_blank" rel="noreferrer">Software licences</a>}</p>
      <h3>Tested against real disruptions</h3>
      <table><thead><tr><th /><th>Atlas</th><th>Observed</th></tr></thead><tbody>
        {validation.map((v) => <tr key={v.check}><td>{v.check}</td><td>{v.simulated}</td><td>{v.observed}</td></tr>)}</tbody></table>
      <p>Two of these are weaker evidence than they look. The share of ships leaving the Red Sea was an input, so matching Suez traffic is expected. The oil price response was tuned to month 1 of the Hormuz closure. Atlas understates price spikes in both cases.</p>
      <p className="hint">Observed: IMF PortWatch for traffic, EIA for Brent crude, published container spot indices and press counts for the rest.</p>
      <h3>What is assumed</h3>
      <table className="wide"><thead><tr><th />{per.map((p) => <th key={p[0]}>{p[0]}</th>)}</tr></thead><tbody>{goods.map((g, i) => <tr key={g}><td>{g}</td>{per.map((p) => <td key={p[0]}>{p[1](i)}</td>)}</tr>)}</tbody></table>
      <ul><li>Ships sail {range(P.speed.map((v) => Math.round(v / 44.45)))} knots by type. Port time, customs and inland haulage add {P.portDays} days to a sea voyage.</li><li>Buyers take about {P.substitutionDays} days to switch supplier, and rebuild stocks over about {P.restockDays} days.</li><li>{Math.round(P.spotShare * 100)}% of cargo pays the going freight rate. The rest is on contract.</li><li>Producers can raise output {range(P.spareCapacity.map((v) => Math.round(v * 100)))}% above normal.</li><li>Households stop spending {Math.round(P.incomeMultiplier * 100)}% of the income they lose. {Math.round(P.priceLoss * 100)}% of a price rise counts as lost income; the rest is earned by someone else.</li><li>Pipelines can carry {Math.round(P.bypass.SAU * 100)}% of Saudi and {Math.round(P.bypass.ARE * 100)}% of Emirati tanker exports past Hormuz.</li></ul>
      <p>Every number sits in one commented file, <code>src/sim/params.ts</code>. Most are judgement calls informed by published ranges, not estimates from this data.</p>
      <h3>What is drawn larger than life</h3>
      <ul><li>Mountains are exaggerated about 4 to 16 times and the sea floor 1.5 to 7 times, least when you are close.</li><li>Ships are far larger than real ones, and each stands for several. The Suez and Panama canals are widened to fit them.</li><li>Harbours and cities are generated. The place and direction of each quay come from the coastline and city size from population; the cranes, buildings, streets and fields are not surveyed. Both share the ships' oversized scale.</li><li>Waves, lightning, the northern lights and the moon are there for looks.</li><li>Clouds come from seven days in spring 2024. They are not today's weather.</li><li>A country rises with the size of its change, whether loss (magenta) or gain (teal).</li></ul>
      <h3>What it leaves out</h3>
      <ul><li>Central banks, governments, exchange rates, wars and expectations. No one reacts with policy.</li><li>Strategic oil reserves are not released.</li><li>Coastal and domestic shipping, so ship counts in the Korea and Danish straits run low.</li><li>Each country holds one pooled stock of each good. Real shortages are patchier.</li><li>Some small economies are only modelled in groups, and the make-up of those groups was inferred.</li></ul>
    </div></dialog>);
}

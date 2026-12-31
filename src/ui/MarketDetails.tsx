import { useState } from 'react';
import { BASKETS, FX, referenceRate, type Basket, type Pair } from '../sim/markets';
import { fmt } from './charts';
import { isBasket, isPair, measures } from './impact';
import { convert, marketTitle } from './market-analysis';
import { Icon } from './Symbols';
import { lookBack, select, useAtlas, type Indicator, type Sample } from './store';

export const sources = {
  us500: 'https://www.sec.gov/Archives/edgar/data/36405/000110465924029337/tm242570d1_ncsr.htm',
  de40: 'https://www.sec.gov/Archives/edgar/data/1432353/000093041324000064/c107641_ncsr.htm',
  fx: 'https://eur-lex.europa.eu/eli/C/2024/1/oj/eng/pdf',
};

const regions = { EUR: 'Euro area', USD: 'US', GBP: 'UK', CNY: 'China', JPY: 'Japan' } as const;

function Drivers({ metric, point }: { metric: Basket; point: Sample }) {
  const values = point.factors[metric], [all, showAll] = useState(false);
  const world = useAtlas(s => s.world)!;
  const busy = useAtlas(s => s.busy);
  const rows = BASKETS[metric].map((holding, i) => ({ ...holding, value: values[i] }));
  const sorted = rows.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const largest = Math.max(.005, Math.abs(sorted[0].value));
  return <section className="drivers">
    <div className="driver-head"><h3>Day {Math.floor(point.day)} by industry</h3><span>Weight</span><span>Points</span></div>
    {sorted.slice(0, all ? undefined : 3).map(row => {
      const area = world.areaOf[row.area], label = world.areas[area].name;
      const sector = row.sectors.map(i => world.sectors[i]).join(', ');
      const active = Math.abs(row.value) >= .005;
      return <button key={row.label} type="button" disabled={busy} className={active ? row.value < 0 ? 'adverse' : 'relief' : 'flat'}
        title={`${label} · ${sector}. Explore production in ${label}`}
        onClick={() => {
          if (useAtlas.getState().marketDay != null) lookBack(point.day);
          select({ kind: 'area', area, iso: row.area, name: label });
        }}>
        <span><Icon name="pin" />{row.label}
          <i aria-hidden="true" style={{ width: `${100 * Math.abs(row.value) / largest}%` }} /></span>
        <span>{(100 * row.weight).toFixed(1)}%</span>
        <b>{active ? (row.value > 0 ? '+' : '−') : ''}{active ? Math.abs(row.value).toFixed(2) : '0.00'}</b>
      </button>;
    })}
    <button className="all-drivers" aria-expanded={all} onClick={() => showAll(!all)}>
      {all ? 'Show top three' : `All ${rows.length} groups`}<Icon name="down" />
    </button>
    <details className="method">
      <summary><span>{metric === 'us500' ? 'Vanguard 500 · Dec 2023' : 'Global X DAX · Oct 2023'}</span>Method<Icon name="down" /></summary>
      <p>{measures[metric].description} Points measure the change from 100, assuming a 10% starting margin.
        {' '}<a href={sources[metric]} target="_blank" rel="noreferrer">Fund report ↗</a></p>
    </details>
  </section>;
}

const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const yen = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function Currency({ pair, point }: { pair: Pair; point: Sample }) {
  const [amount, setAmount] = useState('10000'), [reverse, setReverse] = useState(false);
  const [base, quote] = FX[pair];
  const { from, to, now, change } = convert(pair, point[pair], Number(amount), reverse);
  const valid = amount !== '' && Number.isFinite(now) && Number(amount) >= 0 && Number(amount) <= 1e9;
  const format = to === 'JPY' ? yen : money;
  const same = Math.abs(change) < (to === 'JPY' ? .5 : .005);
  return <section className="currency">
    <h3>Invoice value on day {Math.floor(point.day)}</h3>
    <div className="convert">
      <label>{from}<input type="number" inputMode="decimal" min="0" max="1000000000" step="any"
        aria-invalid={!valid} aria-label={`Invoice amount in ${from}`} value={amount} onChange={e => setAmount(e.target.value)} /></label>
      <button title="Swap currencies" aria-label="Swap currencies" onClick={() => setReverse(!reverse)}>
        <svg viewBox="0 0 24 24" className="symbol" aria-hidden="true"><path d="M3 8h17l-5-5M21 16H4l5 5" /></svg>
      </button>
      <div>{to}<strong>{valid ? format.format(now) : '—'}</strong></div>
    </div>
    <p className="difference">{!valid ? 'Enter a value between 0 and 1 billion.' : same ? 'Unchanged from the starting rate.' :
      `${format.format(Math.abs(change))} ${to} ${change > 0 ? 'more' : 'less'} than at the starting rate.`}</p>
    <div className="fx-prices">
      {[base, quote].map(code => <span key={code}>{regions[code]} prices <b>{fmt.pct(point.factors.prices[code], 2)}</b></span>)}
    </div>
    <details className="method">
      <summary><span>ECB · 29 Dec 2023 · {referenceRate(pair).toFixed(pair === 'usdJpy' ? 2 : 4)}</span>Method<Icon name="down" /></summary>
      <p>{measures[pair].description} The starting {marketTitle(pair)} rate is based on
        {' '}<a href={sources.fx} target="_blank" rel="noreferrer">ECB reference rates ↗</a>.</p>
    </details>
  </section>;
}

export function MarketDetails({ metric, point }: { metric: Indicator; point: Sample }) {
  if (isBasket(metric)) return <Drivers key={metric} metric={metric} point={point} />;
  if (isPair(metric)) return <Currency pair={metric} point={point} />;
  return <p className="measure-info">{measures[metric].description}</p>;
}

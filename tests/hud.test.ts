import { describe, expect, it } from 'vitest';
import { loadWorld } from '../src/sim/nodeWorld';
import { deviation, extremes, milestones, movement, nearest, nextMove, timeAxis } from '../src/ui/impact';
import { convert, dailyRatio, trace, turningPoint } from '../src/ui/market-analysis';
import { SCENARIOS } from '../src/ui/scenarios';
import { activeName, daysLeft, intervention, planScenario, targets, TOOLS } from '../src/ui/interventions';
import { pushSample, type Sample } from '../src/ui/store';

const w = loadWorld();
const china = targets(w, 'area').find(p => w.areas[p.i].id === 'CHN')!;
const france = targets(w, 'area').find(p => w.areas[p.i].id === 'FRA')!;
const canal = targets(w, 'passage').find(p => w.net.passages[p.i].id === 'suez')!;
const settings = { duration: 30, severity: .4 };

describe('interventions on the globe and in the target picker', () => {
  it('uses the original indices after sorting and excludes the residual region', () => {
    expect(targets(w, 'area')).toHaveLength(w.R - 1);
    expect(targets(w, 'port').every(p => p.name === w.gateways[p.i].name)).toBe(true);
    expect(intervention('blockade', canal, null, settings)).toBeNull();
    expect(intervention('blockade', china, null, settings)).toMatchObject({ area: china.i, ...settings });
    expect(intervention('lockdown', china, null, settings)).toMatchObject({ kind: 'output', area: china.i, ...settings });
    const port = targets(w, 'port')[0];
    expect(intervention('port', port, null, settings)).toMatchObject({ gateway: port.i, ...settings });
  });

  it('keeps existing port names intact in the log and on the live dial', () => {
    const port = targets(w, 'port').find(p => p.name === "Port of Saint John's")!;
    const event = intervention('port', port, null, settings)!;
    expect(event.label).toBe("Port of Saint John's at 60% capacity");
    expect(activeName(w, { ...event, start: 5, id: 1, severity: 1 })).toBe("Port of Saint John's closed");
  });

  it('charges imports into the first country from the second', () => {
    expect(intervention('tariff', china, null, settings)).toBeNull();
    expect(intervention('tariff', china, china, settings)).toBeNull();
    expect(intervention('tariff', china, france, settings)).toMatchObject({
      kind: 'tariff', from: [china.i], to: [france.i], ...settings,
    });
  });

  it('only reapplies the missing direction of a tariff and distinguishes custom settings', () => {
    const taxes = SCENARIOS.find(s => s.id === 'tariff')!.events(w);
    const active = taxes.map((e, id) => ({ ...e, id, start: 5 }));
    expect(planScenario(taxes, active)).toEqual({ status: 'active', missing: [] });
    expect(planScenario(taxes, active.slice(1))).toEqual({ status: 'partial', missing: [taxes[0]] });
    expect(planScenario(taxes, [])).toEqual({ status: 'ready', missing: taxes });
    const suez = SCENARIOS.find(s => s.id === 'suez')!.events(w);
    expect(planScenario(suez, [{ ...suez[0], severity: .5, start: 4, id: 8 }]))
      .toEqual({ status: 'custom', missing: [] });
  });

  it('reflects edits to live capacity and remaining days without rewriting the opening headline', () => {
    const defaults = TOOLS.find(t => t.id === 'passage')!;
    const event = { ...intervention('passage', canal, null, defaults)!, id: 1, start: 5.25 };
    expect(activeName(w, event)).toBe('Suez Canal closed');
    expect(activeName(w, { ...event, severity: .6 })).toBe('Suez Canal at 40% capacity');
    expect(event.label).toBe('Suez Canal closed');
    expect(daysLeft(event, 6)).toBe(60);
    expect(daysLeft(event, 65.25)).toBe(0);
    expect(daysLeft({ ...event, duration: null }, 100)).toBeNull();
  });
});

const point = (day: number, patch: Partial<Sample> = {}): Sample => ({
  us500: 1, de40: 1, eurUsd: 1, usdCny: 1, usdJpy: 1, gbpUsd: 1,
  factors: { us500: [], de40: [], prices: { EUR: 1, USD: 1, JPY: 1, CNY: 1, GBP: 1 } },
  day, equity: 1, cpi: 1, gdp: 1, arrivals: 1, energy: 1, box: 1, tanker: 1, bulk: 1,
  waiting: 0, rerouted: 0, ...patch,
});

describe('market history', () => {
  it('reports the actual reading once when several thresholds are crossed at once', () => {
    const run = [point(0), point(1, { equity: .943 }), point(2), point(3, { equity: .94 })];
    expect(milestones(run)).toEqual([
      { day: 1, tone: 'bad', text: 'Simulated world stocks −5.70% vs start', metric: 'equity' },
    ]);
    expect(milestones([...run, point(4, { cpi: 1.001, box: 1.1 })]).map(n => n.metric))
      .toEqual(['cpi', 'box', 'equity']);
    expect(milestones(run.slice(0, 1))).toEqual([]);
  });

  it('keeps the time scale stable when rewinding past the start of a closure', () => {
    const run = [point(0), point(8), point(10, { scheduledEnd: 100 }), point(20, { scheduledEnd: 100 })];
    expect(timeAxis(run, run)).toMatchObject({ now: 20, next: 100, span: 120 });
    expect(timeAxis(run, run.slice(0, 2))).toMatchObject({ now: 20, next: undefined, span: 120 });
  });

  it('shows a single dated move after skipping and keeps the worst actual value', () => {
    const run = [point(0), point(1, { equity: .943 }), point(2, { equity: .93 }), point(3, { cpi: 1.03 })];
    const items = milestones(run);
    const move = nextMove(items, 0)!;
    expect(move).toEqual({ day: 1, metric: 'equity' });
    expect(movement(run, move).at(-1)).toEqual(run[2]);
    expect(nextMove(items, 1)).toEqual({ day: 3, metric: 'cpi' });
    expect(nextMove(items, 3)).toBeNull();
  });

  it('keeps the first observed low and uses the actual intervention time for the cursor', () => {
    const run = [point(0), point(1.75, { equity: .9 }), point(2, { equity: .9 }), point(3)];
    expect(extremes(run, 'equity')).toEqual({ low: run[1], high: run[0] });
    expect(nearest(run, -.1)).toBe(0);
    expect(nearest(run, 1.83)).toBe(1);
    expect(nearest(run, 4)).toBe(3);
  });

  it('matches the direction and precision of the displayed value', () => {
    expect(deviation('box', 1.002)).toBe('flat');
    expect(deviation('cpi', 1.002)).toBe('adverse');
    expect(deviation('equity', 1.002)).toBe('relief');
    expect(deviation('equity', .999999)).toBe('flat');
    expect(deviation('rerouted', 0)).toBe('flat');
  });

  it('values either side of an invoice at the same simulated cross rate', () => {
    const invoice = convert('eurUsd', .99, 10_000, false);
    expect(invoice.from).toBe('EUR');
    expect(invoice.to).toBe('USD');
    expect(invoice.before).toBeCloseTo(11_050);
    expect(invoice.change).toBeCloseTo(-110.5);
    const reverse = convert('eurUsd', .99, invoice.now, true);
    expect(reverse.from).toBe('USD');
    expect(reverse.now).toBeCloseTo(10_000);
    expect(reverse.change).toBeCloseTo(100);
    expect(convert('usdJpy', 1.02, 0, true).change).toBe(0);
  });

  it('uses the same day and scale for both stock series, including day zero', () => {
    const run = [point(0), point(2, { us500: .96, de40: .88 }), point(3, { de40: .91 })];
    const us = trace(run, 'us500', 180, 90, true);
    const de = trace(run, 'de40', 180, 90, true);
    expect(us.line).toBe(de.second);
    expect(de.line).toBe(us.second);
    expect(us.x(run[1])).toBe(120);
    expect(us.y(.88)).toBeCloseTo(86);
    expect(us.y(.96)).toBeLessThan(us.y(.88));
    expect(trace([run[0]], 'us500', 180, 90, true).second).toBe('M0.00 45.00');
    expect(trace(run, 'eurUsd', 180, 90, true).peer).toBeNull();
  });

  it('uses exact daily comparisons through a partial day and skips missing or zero denominators', () => {
    const run = [point(0), point(2, { de40: .85 }), point(2.5), point(3, { de40: .935 }),
      point(4, { de40: 0 }), point(5)];
    expect(dailyRatio(run, 'de40', 0)).toBeNull();
    expect(dailyRatio(run, 'de40', 1)).toBeNull();
    expect(dailyRatio(run, 'de40', 2)).toBeNull();
    expect(dailyRatio(run, 'de40', 3)).toBeCloseTo(1.1);
    expect(dailyRatio(run, 'de40', 4)).toBe(0);
    expect(dailyRatio(run, 'de40', 5)).toBeNull();
    const jump = [point(29), point(30, { us500: .96 }), point(30.75, { us500: .96 })];
    expect(dailyRatio(jump, 'us500', 2)).toBe(.96);
    expect(dailyRatio(jump, 'box', 2)).toBeNull();
  });

  it('follows the watched currency in either direction without changing a previous alert', () => {
    const run = [point(0), point(1, { eurUsd: 1.001, equity: .94 }),
      point(2, { eurUsd: 1.002 }), point(3, { eurUsd: .996 })];
    const items = milestones(run);
    const up = nextMove(items.filter(n => n.day <= 1), 0, 'eurUsd')!;
    expect(up).toEqual({ day: 1, metric: 'eurUsd' });
    expect(movement(run, up).at(-1)?.day).toBe(2);
    const down = nextMove(items, 2, 'eurUsd')!;
    expect(movement(run, down).at(-1)?.day).toBe(3);
    expect(items.filter(n => n.metric === 'eurUsd').every(n => n.tone === 'info')).toBe(true);
    expect(turningPoint('eurUsd', run[3], run[2])).toEqual({ trough: true, peak: run[3], significant: true });
  });

  it('retains a pinned day, the first crossing and the trough through repeated history thinning', () => {
    let run: Sample[] = [];
    for (let day = 0; day < 1700; day++) {
      run = pushSample(run, point(day, { equity: day === 7 ? .988 : day === 21 ? .987 : 1 }), 3);
    }
    expect(run.length).toBeLessThanOrEqual(900);
    expect(run[nearest(run, 3)].day).toBe(3);
    expect(milestones(run).map(n => n.day)).toEqual([7]);
    expect(extremes(run, 'equity').low.day).toBe(21);
    expect(run.at(-1)?.day).toBe(1699);
  });
});

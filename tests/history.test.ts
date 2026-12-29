import { describe, expect, it } from 'vitest';
import { Globe } from '../src/globe/Globe';
import { Engine } from '../src/sim/engine';
import { loadWorld } from '../src/sim/nodeWorld';
import { closePassage } from '../src/ui/scenarios';
import { importTrace, pushSample, visibleHistory, visibleNews } from '../src/ui/store';

const w = loadWorld();

describe('timeline review', () => {
  it('shows the import trough even after daily deliveries recover at the destination', () => {
    const sim = new Engine(w, 200);
    const port = w.gateways.find(g => g.name === 'Rotterdam')!;
    sim.advance(11.25);
    sim.add(closePassage(w, 'suez', 1, 90));
    const snapshots = [sim.snapshot()];
    for (let day = 12; day <= 46; day++) {
      sim.advance(day - sim.time);
      snapshots.push(sim.snapshot());
    }
    const { points, low } = importTrace(port.area, 11.25, 46, snapshots);
    expect(points).toHaveLength(36);
    expect(points[0].day).toBe(11);
    expect(points[low].day).toBe(30);
    expect(points[low].value).toBeCloseTo(.84045, 4);
    expect(points.at(-1)!.value).toBeCloseTo(1.002, 3);
    expect(importTrace(port.area, 11.25, 18, snapshots).points.at(-1)?.day).toBe(18);
  });
  it('moves a paused fleet even when a skip is shorter than the interpolation window', () => {
    const globe = Object.create(Globe.prototype) as Globe;
    globe.day = 12;
    globe.clock(12.1, 1);
    expect(globe.day).toBe(12);
    globe.clock(13, 0);
    expect(globe.day).toBe(13);
    globe.clock(16, 0);
    expect(globe.day).toBe(16);
  });
  it('ends a chart at the selected snapshot, including when that sample has been thinned', () => {
    const sim = new Engine(w, 200);
    const first = visibleHistory({ history: [], review: 0, snap: sim.snapshot() })[0];
    sim.advance(2);
    sim.add(closePassage(w, 'suez', 1, 90));
    sim.advance(10);
    const snap = sim.snapshot();
    sim.advance(20);
    const last = visibleHistory({ history: [], review: sim.time, snap: sim.snapshot() })[0];
    const history = [first, last];
    const then = visibleHistory({ history, review: 12, snap });
    expect(then.map(s => s.day)).toEqual([0, 12]);
    expect(then[1].box).toBe(snap.rate[0]);
    expect(then[1].arrivals).toBe(snap.world.arrivals);
    expect(then[1].box).not.toBe(last.box);
    expect(visibleHistory({ history, review: null, snap })).toBe(history);
    expect(visibleNews({ news: sim.news, review: 1 })).toEqual([]);
    expect(visibleNews({ news: sim.news, review: 2 }).map(x => x.day)).toEqual([2]);
    expect(visibleNews({ news: sim.news, review: null })).toBe(sim.news);
  });

  it('keeps observations on both sides of a mid-day event', () => {
    const sim = new Engine(w, 200);
    const start = visibleHistory({ history: [], review: 0, snap: sim.snapshot() })[0];
    const changed = { ...start, day: .08, rerouted: 150 };
    const series = pushSample([start], changed);
    expect(series).toEqual([start, changed]);
    const corrected = { ...changed, rerouted: 152 };
    expect(pushSample(series, corrected)).toEqual([start, corrected]);
  });
});

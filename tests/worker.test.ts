import { afterEach, expect, it, vi } from 'vitest';
import * as data from '../src/sim/data';
import { loadWorld } from '../src/sim/nodeWorld';
import type { FromWorker, ToWorker } from '../src/sim/worker';
import { closePassage } from '../src/ui/scenarios';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('restores journey times when a closure ends before the first fast clock tick', async () => {
  const world = loadWorld(), messages: FromWorker[] = [];
  const worker = {
    postMessage: (message: FromWorker) => messages.push(message),
    onmessage: async (_: { data: ToWorker }) => {},
  };
  vi.stubGlobal('self', worker);
  vi.spyOn(data, 'fetchWorld').mockResolvedValueOnce(world);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  await import('../src/sim/worker');
  const send = (data: ToWorker) => worker.onmessage({ data });
  await send({ type: 'init', base: './', ships: 200 });
  await send({ type: 'speed', daysPerSecond: 8 });
  await send({ type: 'add', events: [closePassage(world, 'suez', 1, 1)] });
  const route = () => messages.filter(m => m.type === 'network').at(-1)!.lanes[0];
  expect(route().days).toBeGreaterThan(route().days0);

  // A 250 ms worker frame spans two days at 8x. The aggregate passage
  // loads before the event and at the end of this frame are identical.
  clock.mockReturnValue(250);
  vi.advanceTimersByTime(33);
  const ticks = messages.filter(m => m.type === 'tick');
  expect(ticks.map(m => m.snapshot.day)).toEqual([0, 1, 2]);
  expect(ticks.at(-1)!.snapshot.events).toHaveLength(0);
  expect(route().days).toBe(route().days0);
  expect(messages.filter(m => m.type === 'network').map(m => m.day)).toEqual([0, 1]);
});

it('cancels superseded trials without replacing the free simulation or its timeline', async () => {
  vi.resetModules();
  const messages: FromWorker[] = [];
  const worker = {
    postMessage: (m: FromWorker) => messages.push(m),
    onmessage: async (_: { data: ToWorker }) => {},
  };
  vi.stubGlobal('self', worker);
  const api = await import('../src/sim/data');
  const w = loadWorld();
  vi.spyOn(api, 'fetchWorld').mockResolvedValueOnce(w);
  await import('../src/sim/worker');
  const send = (data: ToWorker) => worker.onmessage({ data });
  await send({ type: 'init', base: './', ships: 2200 });
  await send({ type: 'add', events: [closePassage(w, 'panama', .45, 80)] });
  await send({ type: 'skip', days: 8 });
  const a = send({ type: 'trial', ticket: 1, experiment: { id: 'suez', value: 90 } });
  const b = send({ type: 'trial', ticket: 2, experiment: { id: 'china', value: 15 } });
  await Promise.all([a, b]);
  expect(messages.filter(m => m.type === 'trial').map(m => m.ticket)).toEqual([2]);
  // The user's free globe uses 2,200 ships. A case must still have the
  // same queue order as the desktop run.
  expect(messages.find(m => m.type === 'trial')!.run.sea.voyages).toHaveLength(4200);
  expect(messages.filter(m => m.type === 'settled')).toHaveLength(2);
  await send({ type: 'branch', day: 6 });
  const snap = messages.filter(m => m.type === 'tick').at(-1)!.snapshot;
  expect(snap.day).toBe(6);
  expect(snap.events.map(e => e.passage)).toEqual([w.net.passages.findIndex(p => p.id === 'panama')]);
  expect(messages.filter(m => m.type === 'error' || m.type === 'trialError')).toEqual([]);
}, 15000);

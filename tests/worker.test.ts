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

it('records the quarter-day a passage reopens in a skip and in a replay', async () => {
  vi.resetModules();
  const reloaded = await import('../src/sim/data');
  const world = loadWorld(), messages: FromWorker[] = [];
  const worker = {
    postMessage: (message: FromWorker) => messages.push(message),
    onmessage: async (_: { data: ToWorker }) => {},
  };
  vi.stubGlobal('self', worker);
  vi.spyOn(reloaded, 'fetchWorld').mockResolvedValueOnce(world);
  await import('../src/sim/worker');
  const send = (data: ToWorker) => worker.onmessage({ data });
  await send({ type: 'init', base: './', ships: 200 });
  expect(messages.at(-1)?.type).toBe('ready');
  await send({ type: 'skip', days: 2.1 });
  await send({ type: 'add', events: [closePassage(world, 'suez', 1, 7)] });
  const check = () => {
    const ticks = messages.filter(m => m.type === 'tick');
    const end = ticks.find(m => m.news.some(n => n.tone === 'good'))!;
    expect(end.news.find(n => n.tone === 'good')!.day).toBe(9.25);
    expect(end.snapshot.day).toBe(9.25);
    expect(end.snapshot.events).toHaveLength(0);
    expect(ticks.find(m => m.snapshot.day === 9)!.snapshot.events).toHaveLength(1);
    expect(messages.some(m => m.type === 'network' && m.day === 9.25)).toBe(true);
  };
  await send({ type: 'skip', days: 9 });
  check();
  messages.length = 0;
  await send({ type: 'branch', day: 9.5 });
  check();
});

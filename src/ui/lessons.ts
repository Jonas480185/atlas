import type { CaseId, Trial } from '../sim/trials';
import type { Chapter } from '../globe/journey';
import { fmt } from './charts';

export const cases = {
  suez: {
    title: 'Suez', name: 'Suez Canal', question: 'Wait or sail around Africa?',
    setting: 'Canal closed for', initial: 6, contrast: 90, destination: 'Rotterdam',
    measures: ['Dutch imports', 'Container rate'],
    context: 'The model compares the wait at Suez with the sailing time around Africa. Cargo that has already cleared the canal keeps moving.',
    scale: 'The yard represents imports cleared nationwide each day. The 100 bays represent a normal day, with extra spaces for catch-up deliveries. The container rate is a global index.',
  },
  hormuz: {
    title: 'Hormuz', name: 'Strait of Hormuz', question: 'How far do fuel stocks fall?',
    setting: 'Traffic restricted by', initial: 95, contrast: 50, destination: 'Karachi',
    measures: ['Energy stocks', 'World energy price'],
    context: 'The restriction lasts throughout the run. There is no other sea exit from the Gulf. Some Saudi and Emirati oil can move by pipeline to another coast.',
    scale: 'Tank levels represent stocks of oil, gas and coal across Pakistan. The energy price is a world index for the same group of fuels.',
  },
  china: {
    title: 'China', name: 'China slowdown', question: 'When do US deliveries slow?',
    setting: 'Capacity cut for', initial: 15, contrast: 45, destination: 'Los Angeles',
    measures: ['Due in the US', 'Sent from China'],
    context: 'Across China, goods producers lose 25% of capacity and services lose 15%. Ships already carrying cargo keep their original schedules.',
    scale: 'The 100 bays represent a normal day of US deliveries from China, measured by value before local queues. Dispatches are goods sent on that day across the same route, by all modes.',
  },
} as const;
export const caseIds = Object.keys(cases) as CaseId[];
export const chapters: Chapter[] = ['route', 'ship', 'port', 'impact'];
export const settingName = (id: CaseId, value: number) => value + (id === 'hormuz' ? '%' : ' days');
export const shipHeld = (run: Trial) => {
  const { snapshot, voyages } = run.sea, s = voyages[run.original.id];
  return s.stop >= 0 && (snapshot.day - s.t0) * s.speed >= s.stop && snapshot.day < s.resume;
};
/** First decline that is visible at the chart's precision of 0.1%. */
export function firstDrop(run: Trial, field: 'local' | 'other') {
  return run.days.find(d => d[field] <= 1 - .0005)?.day;
}

function deliveryLag(run: Trial) {
  const sent = firstDrop(run,'other'), due = firstDrop(run,'local');
  if (sent == null || due == null || due <= sent) {
    return 'Compare goods shipped from China with deliveries due in the US on the same day.';
  }
  const after = due - run.value;
  const timing = after > 0 ? `${after} day${after === 1 ? '' : 's'} after the cut ends` : `${due-sent} days later`;
  return `Shipments fall on day ${sent}. US deliveries first dip on day ${due}, ${timing}.`;
}

/** Compare like with like. A tied result keeps the first visible split.
 * The US delivery series can still coincide after dispatches diverge. */
export function gapDay(a: Trial, b: Trial, field: 'local' | 'other') {
  let day = 0, gap = 0;
  a.days.forEach((value,i) => {
    const delta = Math.abs(value[field] - b.days[i][field]);
    if (delta > gap) { day = i; gap = delta; }
  });
  return gap >= .0005 ? day : null;
}

export function chapterText(run: Trial, chapter: Chapter, previous?: Trial, inspect = false) {
  const { id, sea, original, berth } = run, ship = sea.voyages[original.id];
  const waiting = shipHeld(run), s = sea.snapshot;
  const count = (n: number) => `≈${fmt.n(n)}`;
  if (inspect && chapter === 'ship') {
    if (id === 'hormuz') return ['Gas for Karachi', 'The four domes cover storage tanks. As long as the carrier waits here, this cargo cannot replenish Pakistan’s reserves.'];
    return ['Follow the gold box', id === 'suez'
      ? 'This container left Shanghai before the closure. Find it under a crane when the ship reaches Rotterdam.'
      : 'This load left Guangzhou before the slowdown. Follow the gold container onto the quay in Los Angeles.'];
  }
  if (inspect && chapter === 'port') {
    if (id === 'hormuz') return ['Reserves in use', 'The gold level shows Pakistan’s national fuel stocks on day 30. See the impact to track the next 30 days.'];
    return ['From ship to shore', 'The spreader locks onto the gold container. Follow it across the quay, or drag the slider to move the crane.'];
  }
  if (chapter === 'route') {
    if (id === 'suez') {
      return waiting
        ? ['The ship waits', 'A short closure makes waiting faster than sailing around Africa. The dashed line shows the original plan.']
        : ['Around Africa', `The crew turns south. The gold route adds nearly ${Math.ceil(ship.eta - original.eta)} days to the dashed course through Suez.`];
    }
    if (id === 'hormuz') return ['No other sea exit', `A gas carrier bound for Karachi has dropped anchor. Across the fleet, ${count(s.waiting)} ships are waiting.`];
    return ['Already at sea', 'China cuts production capacity for goods by 25%. This ship left Guangzhou before the cut and stays on schedule.'];
  }
  if (chapter === 'ship') {
    if (id === 'hormuz') return ['At anchor in the Gulf', `World energy prices have risen ${fmt.pct(s.price[1]).replace('+', '')}. Pakistan still has ${(run.days[5].local*100).toFixed(0)}% of its normal fuel stocks.`];
    if (id === 'china') return ['Cargo in transit', 'These containers are already on board. The drop in new shipments will reach the US later.'];
    return waiting
      ? ['Waiting at Suez', 'The ship is holding position. Reopening the canal still leaves a queue to clear.']
      : ['Bound for the Cape', 'The ship keeps moving, but every extra day at sea delays its next load. That puts pressure on container rates.'];
  }
  if (chapter === 'port') {
    if (!berth) return ['Port of Karachi', 'The blue outline marks the missing gas carrier. It’s still in the Gulf. Other ships can dock while Pakistan draws on its fuel reserves.'];
    const normal = Math.ceil(original.eta * 4) / 4;
    if (id === 'china') return ['Los Angeles', 'The same ship is alongside on schedule. The first cargo affected by the slowdown is still on its way.'];
    return ['Rotterdam', `The same ship is at the quay ${+(berth.day - normal).toFixed(2)} days late. Imports across the Netherlands depend on many other ships too.`];
  }
  if (previous) {
    const first = Math.min(previous.value,run.value), last = Math.max(previous.value,run.value);
    const split = gapDay(run,previous,'local');
    if (id === 'suez') {
      const both = shipHeld(previous) === shipHeld(run);
      return ['Dutch deliveries', both
        ? 'Both closures send this ship around Africa. Compare container rates to see what the longer closure changes.'
        : `The same ship reaches Rotterdam ${Math.abs(berth!.day-previous.berth!.day)} days sooner after the short closure. The import gap is widest on day ${split}.`];
    }
    if (id === 'china') return ['China to the US', split == null
      ? 'US deliveries match for 60 days. Tap “Sent from China” to see the difference already under way.'
      : `After ${first} days, production starts to recover. A ${last}-day cut leaves more gaps in US deliveries. Each bay is 1% of a normal day.`];
    const end = run.days.at(-1)!;
    const detail = berth || previous.berth ? 'Each line marks a different restriction.'
      : 'Other ships can dock. Our tanker stays in the Gulf in both runs.';
    return ['Pakistan’s fuel stocks', `With a ${run.value}% restriction, stocks end at ${Math.round(end.local*100)}% of normal. ${detail}`];
  }
  if (id === 'hormuz') return ['Pakistan’s fuel stocks', 'The tanks show national stocks of oil, gas and coal. Prices respond before reserves run down.'];
  if (id === 'china') return ['China to the US', deliveryLag(run)];
  return ['The Netherlands', 'Each bay is 1% of a normal day’s Dutch imports. Drag the chart to see delayed cargo leave gaps in the yard.'];
}

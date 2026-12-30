/** Keep the playhead legible at 3× and 8×. One turn spans seven days then. */
export const clockPeriod = (speed: number) => speed > 1 ? 7 : 1;

/** Expiries are recorded at midnight or one of the three quarter-day ticks. */
export function clockSuffix(day: number) {
  return ['', ' · 06:00', ' · 12:00', ' · 18:00'][Math.round(day * 4) % 4];
}

export function deadline(day: number) {
  return String(Math.floor(Math.round(day * 4) / 4)) + clockSuffix(day);
}

/** Unlabelled marks in days. Keep the whole ruler under 60 minor ticks. */
export function ruler(step: number, count: number) {
  const interval = step === 30 ? 5 : step === 90 ? 10 : step / 10;
  const marks: number[] = [];
  for (let d = interval; d < count * step; d += interval) if (d % step !== 0) marks.push(d);
  return marks;
}

/** A replay may sit between observations. Clip interventions to the visible
 * snapshot and keep later edits and end dates out of the replay. */
export function recordedEvents(marks: { id: number; start: number; end: number | null }[], day: number) {
  return marks.filter(mark => mark.start <= day).map(({ id, start, end }) => {
    const active = end == null || end > day;
    return { id, start, active, duration: (active ? day : end) - start };
  });
}

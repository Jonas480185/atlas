/** Avoid a strobing bezel at 3× and 8×. One turn spans seven days then. */
export const clockPeriod = (speed: number) => speed > 1 ? 7 : 1;

/** Expiries are recorded at midnight or one of the three quarter-day ticks. */
export function deadline(day: number) {
  const quarters = Math.round(day * 4);
  return String(Math.floor(quarters / 4)) + ['', ' · 06:00', ' · 12:00', ' · 18:00'][quarters % 4];
}

/** Unlabelled marks in days. Keep the whole ruler under 60 minor ticks. */
export function ruler(step: number, count: number) {
  const interval = step === 30 ? 5 : step === 90 ? 10 : step / 10;
  const marks: number[] = [];
  for (let d = interval; d < count * step; d += interval) if (d % step !== 0) marks.push(d);
  return marks;
}

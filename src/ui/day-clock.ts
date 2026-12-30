/** Keep the playhead legible at 3× and 8×. One turn spans seven days then. */
export const clockPeriod = (speed: number) => speed > 1 ? 7 : 1;

/** Actions and skips can end between quarter days. Never round an
 * observation into the next day before its daily readings exist. */
export function clockSuffix(day: number) {
  const minute = Math.min(1439, Math.floor((day - Math.floor(day)) * 1440 + 1e-8));
  if (!minute) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return ` · ${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}

export function deadline(day: number) {
  return String(Math.floor(day)) + clockSuffix(day);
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

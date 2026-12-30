/** Measure the browser's own cadence while assets load, before any 3D frames
 * are drawn. A short or irregular sample leaves the normal thresholds intact.
 * Loading never waits for the measurement. */
export function sampleCadence() {
  const intervals: number[] = [];
  let previous: number | undefined;
  const tick = (time: number) => {
    if (previous != null) intervals.push(time - previous);
    previous = time;
    if (intervals.length < 12) handle = requestAnimationFrame(tick);
  };
  let handle = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(handle); return intervals; };
}

export class FrameBudget {
  private capped = false;
  private initial = 1;
  private quicker = 0;
  private slow = 0;
  private fast = 0;

  calibrate(intervals: number[]) {
    // A long startup task can delay the first refresh and leave a partial
    // interval just after it. Count complete intervals even on a short load.
    const refreshes = intervals.filter(dt => dt <= 42);
    const regular = refreshes.filter(dt => dt > 31 && dt < 35).length;
    this.capped = regular >= 4 && !refreshes.some((dt, i) => i > 0 && dt < 24);
  }

  reset(initial: number) {
    this.initial = initial;
    this.slow = this.fast = this.quicker = 0;
  }

  next(ms: number, scale: number, ceiling: number) {
    if (ms <= 0 || ms >= 1500) return scale;
    // A window can move to a faster screen or leave a power-saving mode.
    if (this.capped) {
      this.quicker = ms < 24 ? this.quicker + 1 : 0;
      if (this.quicker >= 6) this.capped = false;
    }
    if (ms > (this.capped ? 42 : 24)) {
      this.fast = 0;
      if (++this.slow > 45 && scale > .6) {
        this.slow = 0;
        return Math.max(.6, scale * .85);
      }
    } else {
      this.slow = Math.max(0, this.slow - 2);
      // A regular 30 Hz signal is enough to recover the initial budget,
      // but does not establish spare capacity for supersampling.
      const limit = this.capped ? Math.min(this.initial, ceiling) : ceiling;
      if (ms < (this.capped ? 35 : 17.5) && ++this.fast > 600 && scale < limit) {
        this.fast = 0;
        return Math.min(limit, scale * 1.12);
      }
    }
    return scale;
  }
}

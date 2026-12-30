export type EventKind = 'passage' | 'port' | 'blockade' | 'tariff' | 'embargo' | 'output';
/** One disturbance. Severity runs 0..1; for tariffs it is the ad-valorem rate. duration null = open-ended. */
export interface SimEvent {
  id: number; kind: EventKind; label: string; severity: number; start: number; duration: number | null;
  passage?: number; gateway?: number; area?: number; from?: number[]; to?: number[]; sector?: number;
}
export type NewEvent = Omit<SimEvent, 'id' | 'start'> & { start?: number };

/** An intervention expires on the first simulation step at or after
 * its nominal end. An edit may move that end into the past. */
export function nextExpiry(events: SimEvent[], now: number): number {
  let next = Infinity;
  for (const e of events) {
    if (e.duration == null) continue;
    const end = Math.ceil((e.start + e.duration - 1e-6) * 4) / 4;
    next = Math.min(next, end > now ? end : (Math.floor(now * 4 + 1e-6) + 1) / 4);
  }
  return next;
}

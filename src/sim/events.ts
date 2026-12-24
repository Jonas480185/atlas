export type EventKind = 'passage' | 'port' | 'blockade' | 'tariff' | 'embargo' | 'output';
/** One disturbance. Severity runs 0..1; for tariffs it is the ad-valorem rate. duration null = open-ended. */
export interface SimEvent {
  id: number; kind: EventKind; label: string; severity: number; start: number; duration: number | null;
  passage?: number; gateway?: number; area?: number; from?: number[]; to?: number[]; sector?: number;
}
export type NewEvent = Omit<SimEvent, 'id' | 'start'> & { start?: number };

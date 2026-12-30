import type { World } from '../sim/data';
import type { NewEvent } from '../sim/events';
import { portClosure } from './interventions';
import { closePassage } from './scenarios';

export type Command =
  | { do: 'events'; events: NewEvent[]; text: string; at?: { lon: number; lat: number } } | { do: 'go'; text: string; lon: number; lat: number; area?: number; passage?: number }
  | { do: 'reset' | 'pause' | 'play'; text: string } | { do: 'error'; text: string };
interface Place { key: string; name: string; kind: 'passage' | 'gateway' | 'area'; i: number; lon: number; lat: number; w: number }
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9% .]/g, ' ').replace(/\s+/g, ' ').trim();
const ALIAS: Record<string, string> = { suez: 'suez canal', panama: 'panama canal', hormuz: 'strait of hormuz', malacca: 'strait of malacca', 'red sea': 'bab el mandeb', gibraltar: 'strait of gibraltar', 'english channel': 'strait of dover', dover: 'strait of dover', cape: 'cape of good hope', us: 'united states', usa: 'united states', america: 'united states', uk: 'united kingdom', britain: 'united kingdom', uae: 'united arab emirates', iran: 'iran other southern asia', gulf: 'strait of hormuz', 'los angeles': 'los angeles long beach', 'new york': 'new york new jersey' };

export function places(w: World): Place[] {
  return [...w.net.passages.map((p, i): Place => ({ key: norm(p.name), name: p.name, kind: 'passage', i, lon: p.lon, lat: p.lat, w: 1e9 })), ...w.areas.slice(0, -1).map((a, i): Place => ({ key: norm(a.name), name: a.name, kind: 'area', i, lon: a.lon, lat: a.lat, w: 1e6 + a.pop / 1e3 })), ...w.gateways.map((g, i): Place => ({ key: norm(g.name), name: `${g.name} (port)`, kind: 'gateway', i, lon: g.lon, lat: g.lat, w: g.calls }))];
}
function find(P: Place[], q: string, kinds?: Place['kind'][]): Place | null {
  q = ALIAS[q] ?? q; if (q.length < 2) return null; let best: Place | null = null, bs = 0;
  for (const p of P) { if (kinds && !kinds.includes(p.kind)) continue; const s = p.key === q ? 4 : p.key.startsWith(q) ? 3 : p.key.includes(' ' + q) ? 2 : 0; if (s > bs || (s && s === bs && p.w > best!.w)) { best = p; bs = s; } } return best;
}
export function parse(w: World, input: string, P = places(w)): Command {
  let s = norm(input); if (!s) return { do: 'error', text: 'Type an event, such as: close Suez 30 days' };
  if (/^(reset|clear|end all)$/.test(s)) return { do: 'reset', text: 'Start again from normal' }; if (/^(pause|stop)$/.test(s)) return { do: 'pause', text: 'Pause' }; if (/^(play|resume|run)$/.test(s)) return { do: 'play', text: 'Run' };
  let dur: number | null = null, pct: number | null = null;
  s = s.replace(/(?:for )?(\d+(?:\.\d+)?) ?(days?|d|weeks?|w|months?|m|years?|y)\b/, (_, n, u) => { dur = Math.round(+n * (u[0] === 'd' ? 1 : u[0] === 'w' ? 7 : u[0] === 'm' ? 30 : 365)); return ' '; }).replace(/(?:at |by |of )?(\d+(?:\.\d+)?) ?(%|percent)/, (_, n) => { pct = Math.min(+n, 400) / 100; return ' '; }).replace(/\s+/g, ' ').trim();
  const span = dur ? ` for ${dur} days` : '', words = s.split(' '), verb = words[0], rest = words.slice(1).join(' ').replace(/^(the|on|in|to) /, '');
  if (/^(close|shut|block|blockade|restrict|limit)$/.test(verb)) {
    const p = find(P, rest); if (!p) return { do: 'error', text: `No passage, port or country matches “${rest || '…'}”` }; const sev = pct ?? 1;
    const ev: NewEvent = p.kind === 'passage'
      ? closePassage(w, w.net.passages[p.i].id, Math.min(sev, 1), dur)
      : p.kind === 'gateway'
        ? portClosure(p.i, w.gateways[p.i].name, { severity: Math.min(sev, 1), duration: dur })
        : { kind: 'blockade', area: p.i, severity: Math.min(sev, 1), duration: dur, label: `Blockade of ${p.name}` };
    return { do: 'events', events: [ev], text: `${p.kind === 'area' ? 'Blockade' : 'Close'} ${p.name}${sev < 1 ? ` by ${Math.round(sev * 100)}%` : ''}${span}`, at: p };
  }
  if (/^(tariffs?|embargo|sanctions?|sanction)$/.test(verb)) {
    const w2 = rest.replace(/\b(on|and|from|against|vs|to|between)\b/g, ' ').replace(/\s+/g, ' ').trim().split(' '); let a: Place | null = null, b: Place | null = null;
    for (let k = 1; k < w2.length && !(a && b); k++) { a = find(P, w2.slice(0, k).join(' '), ['area']); b = find(P, w2.slice(k).join(' '), ['area']); }
    if (!a || !b || a === b) return { do: 'error', text: 'Name two countries, such as: tariff US China 60%' };
    if (verb.startsWith('t')) { const r = pct ?? 0.25; return { do: 'events', events: [{ kind: 'tariff', from: [b.i], to: [a.i], severity: r, duration: dur, label: `${a.name} tariff of ${Math.round(r * 100)}% on ${b.name}` }], text: `${a.name} puts a ${Math.round(r * 100)}% tariff on ${b.name}${span}`, at: b }; }
    return { do: 'events', events: [{ kind: 'embargo', from: [a.i], to: [b.i], severity: pct ?? 1, duration: dur, label: `Embargo between ${a.name} and ${b.name}` }], text: `Stop trade between ${a.name} and ${b.name}${span}`, at: b };
  }
  if (/^(lockdown|shock|cut|strike)$/.test(verb)) {
    const sec = w.sectors.findIndex((x) => { const f = norm(x).split(' ')[0]; return f.length > 3 && rest.includes(f); }), nm = sec >= 0 ? rest.replace(norm(w.sectors[sec]).split(' ')[0], '').replace(/\s+/g, ' ').trim() : rest, p = find(P, nm, ['area']); if (!p) return { do: 'error', text: `No country matches “${nm || '…'}”` }; const r = Math.min(pct ?? 0.3, 1);
    return { do: 'events', events: [{ kind: 'output', area: p.i, sector: sec >= 0 ? sec : undefined, severity: r, duration: dur, label: `${p.name}: ${sec >= 0 ? w.sectors[sec].toLowerCase() + ' ' : ''}output cut by ${Math.round(r * 100)}%` }], text: `Cut ${sec >= 0 ? w.sectors[sec].toLowerCase() + ' ' : ''}output in ${p.name} by ${Math.round(r * 100)}%${span}`, at: p };
  }
  const q = /^(go|find|show|fly)$/.test(verb) ? rest : s, p = find(P, q); if (p) return { do: 'go', text: `Go to ${p.name}`, lon: p.lon, lat: p.lat, area: p.kind === 'area' ? p.i : undefined, passage: p.kind === 'passage' ? p.i : undefined };
  return { do: 'error', text: 'Not understood. Try close, tariff, embargo, cut or go' };
}
/** Completions shown while typing. */
export function suggest(w: World, input: string, P: Place[]): string[] {
  const s = norm(input); if (!s) return ['close Suez Canal 30 days', 'tariff United States China 60%', 'cut Taiwan electronics 50% 60 days', 'close Shanghai 14 days', 'go Singapore'];
  const m = s.match(/^(close|shut|block|go|find|cut)\s+(.*)$/), q = m ? m[2] : s, verb = m ? m[1] : null; void w;
  if (/\d/.test(q)) return []; const hit = P.filter((p) => p.key.startsWith(q) || p.key.includes(' ' + q)).filter((p) => verb !== 'cut' || p.kind === 'area').sort((a, b) => b.w - a.w).slice(0, 5);
  return hit.map((p) => { const n = p.name.replace(' (port)', ''); return verb === 'go' || verb === 'find' ? `go ${n}` : verb === 'cut' ? `cut ${n} 30% 60 days` : p.kind === 'area' && !verb ? `go ${n}` : `close ${n} 30 days`; });
}

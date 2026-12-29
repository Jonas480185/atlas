import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import type { Target, Tool } from '../globe/Globe';
import { SCENARIOS } from './scenarios';
import { cases, caseIds } from './lessons';
import { closeSuez } from './suez';
import { playStory } from './story';
import { addEvents, beginStudy, arm, dropAt, getGlobe, look, endStory, select, TOOLS, useAtlas, bare, SIGHTS } from './store';

const ICON: Record<Tool, string> = { passage: 'M3 5c4 2 4 12 0 14M21 5c-4 2-4 12 0 14M12 4v16M8.5 8l7 8M15.5 8l-7 8', port: 'M12 4v15M8 8h8M4.5 13c.5 4 4 6 7.5 6s7-2 7.5-6M12 4a1.6 1.6 0 1 0 0-.01', blockade: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M5.8 5.8l12.4 12.4', lockdown: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', tariff: 'M5 19L19 5M7.5 5.2a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8M16.5 14a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8' };
export const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden><path d={d} /></svg>;
/** Tokens that are dragged onto the globe, or tapped and then placed. */
export function Tools() {
  const { tool, first, tray, world } = useAtlas(), ghost = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<Tool | null>(null), [over, setOver] = useState<Target | null>(null), from = useRef<{ x: number; y: number; id: Tool; was: Tool | null } | null>(null), active = drag ?? tool;
  const follow = (x: number, y: number, t: Tool | null) => { const g = getGlobe(); if (!g || !t) return; const el = document.elementFromPoint(x, y), h = el?.closest('canvas,.lb,.dial') ? g.hit(t, x, y) : null; setOver(h); g.aim(h, true); if (ghost.current) { ghost.current.style.transform = `translate(${x}px,${y}px)`; } };
  useEffect(() => { if (!tool || drag) return; const m = (e: PointerEvent) => follow(e.clientX, e.clientY, tool); addEventListener('pointermove', m); return () => { removeEventListener('pointermove', m); setOver(null); }; }, [tool, drag]);
  const down = (e: PE, id: Tool) => { from.current = { x: e.clientX, y: e.clientY, id, was: tool }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PE) => { const f = from.current; if (!f) return; if (!drag && Math.hypot(e.clientX - f.x, e.clientY - f.y) > 8) { arm(f.id); setDrag(f.id); } if (drag) follow(e.clientX, e.clientY, drag); };
  const up = (e: PE) => { const f = from.current; from.current = null; if (!f || !drag) return; setDrag(null); setOver(null); if (document.elementFromPoint(e.clientX, e.clientY)?.closest('canvas,.lb,.dial')) { const ok = dropAt(e.clientX, e.clientY); if (!ok) arm(null); } else arm(null); suppress.current = true; setTimeout(() => (suppress.current = false), 50); };
  const suppress = useRef(false), T = TOOLS.find((t) => t.id === active);
  return (<>
    <nav className="tools" aria-label="Events to place">
      <button className="more" aria-pressed={tray} aria-expanded={tray} onClick={() => { arm(null); useAtlas.setState({ tray: !tray }); }}><Icon d="M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4" /><span>Scenarios</span></button>
      {TOOLS.map((t) => <button key={t.id} aria-pressed={active === t.id} onPointerDown={(e) => down(e, t.id)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { from.current = null; setDrag(null); arm(null); }} onClick={() => { if (!suppress.current) arm(tool === t.id ? null : t.id); }}><Icon d={ICON[t.id]} /><span>{t.name}</span></button>)}
</nav>
    {T && <><div className={`ghost ${drag ? 'on' : ''}`} ref={ghost}><Icon d={ICON[T.id]} /></div>{over && !(T.id === 'tariff' && first?.i === over.i) && <div className="snap" style={{ transform: `translate(${over.x}px,${over.y}px)` }}><i /><b>{T.id === 'tariff' ? (first ? `${first.name} taxes ${over.name}` : `${over.name} raises a tariff`) : `${T.name}: ${over.name}`}</b></div>}
      <p className="prompt" role="status">{T.id === 'tariff' && first ? `Now pick the country ${first.name} puts the tariff on` : T.hint}<button className="text" onClick={() => arm(null)}>Cancel</button></p></>}
    {tray && <Tray />}{void world}
  </>);
}
const THUMB: Record<string, string> = { suez: 'suez', evergiven: 'suez', redsea: 'mandeb', hormuz: 'hormuz', panama: 'panama', malacca: 'malacca', taiwan: 'taiwan', tariff: 'losangeles', lockdown: 'shanghai' };
function Tray() {
  const { world: w, snap, review, busy } = useAtlas(), live = new Set(snap!.events.map((e) => e.label)), base = import.meta.env.BASE_URL, ref = useRef<HTMLDivElement>(null); useEffect(() => { ref.current?.querySelector('button')?.focus({ preventScroll: true }); }, []);
  const [quick, quickMode] = useState(review != null);
  return (<section className="library" aria-label="Scenarios" ref={ref}>
    <div className="libNav">
      <button aria-pressed={!quick} disabled={review != null} onClick={() => quickMode(false)}>Scenarios</button>
      <button aria-pressed={quick} onClick={() => quickMode(true)}>Quick events</button>
      <button className="libClose" aria-label="Close scenarios" onClick={() => useAtlas.setState({ tray: false })}><Icon d="M5 5l14 14M19 5 5 19" /></button>
    </div>
    {!quick ? <div className="picks">
      {caseIds.map(id => <button key={id} className="case-entry" data-case={id} disabled={busy}
        onClick={() => beginStudy(id)}>
        <img alt="" src={`${base}textures/close/${id === 'china' ? 'losangeles' : id}.webp`} />
        <span><strong>{cases[id].name}</strong>{cases[id].question}</span>
        <Icon d="M3 12h17m-7-7 7 7-7 7" />
      </button>)}
    </div> : <div className="tray" onWheel={e => { if (e.deltaY) e.currentTarget.scrollLeft += e.deltaY; }}>
    <button className="card story" onClick={() => void playStory()}><strong>Watch the story of Suez</strong><span>70 seconds, driven by the live model. Starts the run over.</span></button>
    {SCENARIOS.map((s) => { const ev = s.events(w!), on = ev.every((e) => live.has(e.label)) || (s.id === 'suez' && snap!.events.some(e => e.passage === ev[0].passage));
      return <button key={s.id} className="card" disabled={on || busy} style={{ backgroundImage: `linear-gradient(transparent 30%, rgba(2,10,16,.92)), url(${base}textures/close/${THUMB[s.id]}.webp)` }} onClick={() => {
      if (s.id === 'suez' && review == null) { closeSuez(); return; }
      useAtlas.setState({ tray: false }); select(null); getGlobe()?.ctl.fly(s.view, 2.6); addEvents(ev); }}><strong>{s.name}</strong><span>{on ? 'In force' : s.note}</span></button>; })}
  </div>}
  </section>);
}
export function ViewMenu() {
  const { sound, clouds, sun } = useAtlas(), [open, setOpen] = useState(false);
  return (<div className="view" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}><button className="text" aria-expanded={open} onClick={() => setOpen(!open)}>View</button>{open && <div className="menu"><label><input type="checkbox" checked={clouds} onChange={(e) => look.clouds(e.target.checked)} />Clouds</label><label><input type="checkbox" checked={sound} onChange={(e) => look.sound(e.target.checked)} />Sound</label><label className="sun"><span>Sunlight</span><input type="range" min={0} max={1} step={0.01} value={sun} onChange={(e) => look.sun(+e.target.value)} /></label><h2>Go to</h2><ul>{SIGHTS.map((s) => <li key={s.name}><button className="text" onClick={() => { setOpen(false); endStory(); select(null); s.go(); }}>{s.name}</button></li>)}</ul><button className="text hide" onClick={() => { setOpen(false); bare(true); }}>Hide the controls <kbd>H</kbd></button></div>}</div>);
}

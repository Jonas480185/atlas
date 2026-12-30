import { useEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react';
import type { Target, Tool } from '../globe/Globe';
import { SCENARIOS } from './scenarios';
import { closeSuez } from './suez';
import { playStory } from './story';
import { planScenario, TOOLS, targets } from './interventions';
import { ActionIcon, Icon } from './Symbols';
import { addEvents, applyTarget, arm, showOverlay, dropAt, getGlobe, look, endStory, select, useAtlas, bare, SIGHTS } from './store';

export function toggleScenarios() {
  const opening = !useAtlas.getState().tray;
  arm(null);
  if (opening) {
    select(null);
    useAtlas.setState({ drawer: false, tray: true });
  }
}

function SetTarget({ id }: { id: Tool }) {
  const first = useAtlas(s => s.first), w = useAtlas(s => s.world)!;
  const settings = useAtlas(s => s.settings);
  const action = TOOLS.find(t => t.id === id)!;
  const options = useMemo(() => targets(w, action.target), [w, action.target]);
  const tariff = id === 'tariff';
  const prompt = tariff ? (first ? `Who does ${first.name} tax?` : 'Who sets the tariff?')
    : id === 'passage' ? 'Choose a strait or canal' : id === 'port' ? 'Choose a port' : 'Choose a country';
  const prepare = (patch: Partial<typeof settings>) => useAtlas.setState({ settings: { ...settings, ...patch } });
  const [picked, setPicked] = useState('');
  const target = options.find(t => String(t.i) === picked);
  const escape = () => {
    arm(null);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`.tools [data-tool="${id}"]`)?.focus({ preventScroll: true }));
  };
  return <section className="targeting" aria-label="Configure intervention"
    onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); escape(); } }}>
    <div className="tool-title">
      <ActionIcon kind={id} /><h2>{action.name}</h2>
      <button className="dismiss" aria-label="Cancel intervention" onClick={escape}><Icon name="close" /></button>
    </div>
    <p role="status">{tariff ? prompt : `${prompt} on the globe or from the list.`}</p>
    <label className="strength">{action.input}<b>{Math.round(settings.severity * 100)}%</b>
      <input type="range" min={.05} max={tariff ? 1.5 : 1} step={.05} value={settings.severity}
        aria-label={action.input} aria-valuetext={`${Math.round(settings.severity * 100)}%`}
        onChange={e => prepare({ severity: +e.target.value })} /></label>
    <label className="duration">Duration
      <select aria-label="Duration" value={settings.duration ?? 0} onChange={e => prepare({ duration: +e.target.value || null })}>
        {[7, 21, 30, 45, 60, 90, 180, 0].map(d => <option value={d} key={d}>{d ? `${d} days` : 'Until lifted'}</option>)}
      </select>
    </label>
    <div className="choose-target">
      <select aria-label={prompt} value={picked} onChange={e => setPicked(e.target.value)}>
        <option value="">{first ? 'Trade partner' : id === 'passage' ? 'Strait or canal' : id === 'port' ? 'Port' : tariff ? 'Importer' : 'Country'}</option>
        {options.map(place => <option key={place.i} disabled={place.i === first?.i} value={place.i}>{place.name}</option>)}
      </select>
      <button className="solid" disabled={!target} onClick={() => target && applyTarget(target, true)}>{tariff && !first ? 'Next' : 'Apply'}</button>
    </div>
  </section>;
}

/** Drag directly for the default intervention, or choose the settings first. */
export function Tools() {
  const tool = useAtlas(s => s.tool), first = useAtlas(s => s.first), tray = useAtlas(s => s.tray);
  const ghost = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<Tool | null>(null);
  const [over, setOver] = useState<Target | null>(null);
  const from = useRef<{ x: number; y: number; id: Tool; pointer: number } | null>(null);
  const suppress = useRef(false), active = drag ?? tool;
  const follow = (x: number, y: number, id: Tool) => {
    const g = getGlobe();
    if (!g) return;
    const el = document.elementFromPoint(x, y);
    const hit = el?.closest('canvas,.lb,.dial') ? g.hit(id, x, y) : null;
    setOver(hit);
    g.aim(hit, true);
    if (ghost.current) ghost.current.style.transform = `translate(${x}px,${y}px)`;
  };
  useEffect(() => {
    if (!tool || drag) return;
    const move = (e: PointerEvent) => follow(e.clientX, e.clientY, tool);
    addEventListener('pointermove', move);
    return () => { removeEventListener('pointermove', move); setOver(null); };
  }, [tool, drag]);
  const cancel = () => {
    if (!from.current) return;
    from.current = null;
    suppress.current = true;
    setDrag(null); setOver(null);
    if (drag && useAtlas.getState().tool === drag) arm(null);
  };
  useEffect(() => {
    if (!drag || tool === drag) return;
    // A keyboard shortcut or Escape can disarm a tool mid-drag.
    from.current = null;
    suppress.current = true;
    setDrag(null); setOver(null);
  }, [drag, tool]);
  const down = (e: PE, id: Tool) => {
    if (!e.isPrimary || e.button !== 0) return;
    suppress.current = false;
    from.current = { x: e.clientX, y: e.clientY, id, pointer: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PE) => {
    const f = from.current;
    if (!f || f.pointer !== e.pointerId) return;
    if (!drag && Math.hypot(e.clientX - f.x, e.clientY - f.y) > 8) {
      arm(f.id);
      setDrag(f.id);
    }
    if (drag) follow(e.clientX, e.clientY, drag);
  };
  const up = (e: PE) => {
    const f = from.current;
    if (!f || f.pointer !== e.pointerId) return;
    from.current = null;
    if (!drag) return;
    suppress.current = true;
    setDrag(null); setOver(null);
    if (useAtlas.getState().tool !== f.id || drag !== f.id) return;
    if (!document.elementFromPoint(e.clientX, e.clientY)?.closest('canvas,.lb,.dial') || !dropAt(e.clientX, e.clientY)) arm(null);
  };
  const action = TOOLS.find(t => t.id === active);
  const choosing = tool && !drag;
  return <>
    <nav className="tools" aria-label="Interventions" hidden={!!choosing}>
      {TOOLS.map((t, i) => <button key={t.id} data-tool={t.id} aria-label={t.name}
        aria-pressed={active === t.id} aria-keyshortcuts={String(i + 1)}
        onPointerDown={e => down(e, t.id)} onPointerMove={move} onPointerUp={up}
        onPointerCancel={cancel} onLostPointerCapture={cancel}
        onClick={e => { if (!suppress.current || e.detail === 0) arm(tool === t.id ? null : t.id); }}>
        <ActionIcon kind={t.id} />
        <span><b>{t.name}</b><strong>{t.short}</strong><em>{t.duration ? `${t.duration} days` : '50% duty'}</em></span>
        <kbd>{i + 1}</kbd>
      </button>)}
      <button className="more" aria-expanded={tray} aria-keyshortcuts="6" onClick={toggleScenarios}>
        <ActionIcon kind="scenarios" /><span>Scenarios</span><Icon name="arrow" />
      </button>
    </nav>
    {choosing && <SetTarget id={tool} key={tool + (first?.i ?? '')} />}
    {action && <>
      <div className={`ghost ${drag ? 'on' : ''}`} ref={ghost}><ActionIcon kind={action.id} /></div>
      {over && !(action.id === 'tariff' && first?.i === over.i) &&
        <div className={`snap ${over.x > innerWidth * .6 ? 'flip' : ''}`} style={{ transform: `translate(${over.x}px,${over.y}px)` }}>
          <i /><b>{action.id === 'tariff' ? (first ? `${first.name} taxes ${over.name}` : `${over.name} raises a tariff`) : over.name}</b>
        </div>}
    </>}
    {tray && <Tray />}
  </>;
}

const THUMB: Record<string, string> = { suez: 'suez', evergiven: 'suez', redsea: 'mandeb', hormuz: 'hormuz', panama: 'panama', malacca: 'malacca', taiwan: 'taiwan', tariff: 'losangeles', lockdown: 'shanghai' };
function Tray() {
  const { world: w, snap, review, busy } = useAtlas();
  const base = import.meta.env.BASE_URL, ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLButtonElement>('.card')?.focus({ preventScroll: true }); }, []);
  return <section className="tray" aria-label="Scenarios" ref={ref}>
    <div className="tray-heading"><h2>Scenarios</h2>
      <button aria-label="Close scenarios" className="dismiss" onClick={toggleScenarios}><Icon name="close" /></button>
    </div>
    <div className="cases">
      <button className="card story" disabled={busy} onClick={() => void playStory()}>
        <strong>Watch the story of Suez</strong><span>70 seconds, driven by the live model. Starts the run over.</span>
      </button>
      {SCENARIOS.map(s => {
        const { status, missing } = planScenario(s.events(w!), snap!.events);
        const note = status === 'active' ? 'In force' : status === 'custom' ? 'Different settings · View log'
          : status === 'partial' ? 'Partly active · Add the rest' : s.note;
        return <button key={s.id} className="card" data-id={s.id} disabled={status === 'active' || busy}
          style={{ backgroundImage: `linear-gradient(transparent 30%, rgba(2,10,16,.92)), url(${base}textures/close/${THUMB[s.id]}.webp)` }}
          onClick={() => {
            if (status === 'custom') { showOverlay('log'); return; }
            if (s.id === 'suez' && review == null) { closeSuez(); return; }
            useAtlas.setState({ tray: false });
            select(null);
            getGlobe()?.ctl.fly(s.view, 2.6);
            addEvents(missing);
          }}>
          <strong>{s.name}</strong><span>{note}</span>
        </button>;
      })}
    </div>
  </section>;
}
export function ViewMenu() {
  const { sound, clouds, sun } = useAtlas(), [open, setOpen] = useState(false);
  return (<div className="view" onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); setOpen(false); e.currentTarget.querySelector('button')?.focus(); } }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}><button className="text" aria-label="View" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="view" /><span>View</span></button>{open && <div className="menu"><label><input type="checkbox" checked={clouds} onChange={(e) => look.clouds(e.target.checked)} />Clouds</label><label><input type="checkbox" checked={sound} onChange={(e) => look.sound(e.target.checked)} />Sound</label><label className="sun"><span>Sunlight</span><input type="range" min={0} max={1} step={0.01} value={sun} onChange={(e) => look.sun(+e.target.value)} /></label><h2>Go to</h2><ul>{SIGHTS.map((s) => <li key={s.name}><button className="text" onClick={() => { setOpen(false); endStory(); select(null); s.go(); }}>{s.name}</button></li>)}</ul><button className="text hide" onClick={() => { setOpen(false); bare(true); }}>Hide the controls <kbd>H</kbd></button></div>}</div>);
}

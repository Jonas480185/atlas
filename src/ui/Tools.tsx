import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as PE } from 'react';
import type { Target, Tool } from '../globe/Globe';
import { SCENARIOS } from './scenarios';
import { closeSuez } from './focus';
import { playStory } from './story';
import { planScenario, TOOLS, targets, type Settings } from './interventions';
import { ActionIcon, Icon } from './Symbols';
import { addEvents, applyTarget, arm, showOverlay, dropAt, getGlobe, setCartography, look, endStory, select, useAtlas, bare, SIGHTS } from './store';

export function toggleScenarios() {
  const opening = !useAtlas.getState().tray;
  arm(null);
  if (opening) {
    select(null);
    useAtlas.setState({ drawer: false, tray: true });
  }
}

const AIM: Record<Tool, string> = {
  passage: 'Drag to a strait or canal',
  port: 'Drag to a port',
  blockade: 'Drag to a country',
  lockdown: 'Drag to a country',
  tariff: 'Drag to the importing country',
};

const APPLY: Record<Tool, string> = {
  passage: 'Close passage', port: 'Close port', blockade: 'Start blockade',
  lockdown: 'Start lockdown', tariff: 'Apply tariff',
};

const ToolFace = memo(function ToolFace({ action, index }: { action: typeof TOOLS[number]; index: number }) {
  const { id, name, short, duration, severity } = action;
  const count = useAtlas(s => s.snap?.events.reduce((n, e) =>
    n + Number(id === 'lockdown' ? e.kind === 'output' && e.sector == null : e.kind === id), 0) ?? 0);
  return <>
    <i className="tool-piece"><ActionIcon kind={id} />{count > 0 && <sup>{count}</sup>}</i>
    <span><b>{name}</b><strong>{short}</strong>
      <em><span className="brief">{duration ? `${duration}d` : `${Math.round(100 * severity)}%`}</span><span className="long">{duration ? `${duration} days` : `${Math.round(100 * severity)}% duty`}</span></em>
    </span>
    <kbd>{index + 1}</kbd>
    <small className="tool-hint" id={`tool-hint-${id}`}>
      {AIM[id]} or click to adjust settings.{count > 0 && ` ${count} in effect.`}
    </small>
  </>;
});

function preview(id: Tool, { severity, duration }: Settings) {
  const percent = Math.round(severity * 100);
  const effect = id === 'tariff' ? `${percent}% duty` : id === 'blockade' ? `${percent}% blockade`
    : id === 'lockdown' ? `${percent}% capacity cut` : percent === 100 ? 'Closed' : `${100 - percent}% capacity`;
  return `${effect} · ${duration ? `${duration} ${duration === 1 ? 'day' : 'days'}` : 'until lifted'}`;
}

function SetTarget({ id }: { id: Tool }) {
  const first = useAtlas(s => s.first), w = useAtlas(s => s.world)!;
  const settings = useAtlas(s => s.settings);
  const action = TOOLS.find(t => t.id === id)!;
  const options = useMemo(() => targets(w, action.target), [w, action.target]);
  const tariff = id === 'tariff', max = tariff ? 1.5 : 1;
  const intensity = (settings.severity - .05) / (max - .05);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.focus({ preventScroll: true }); }, []);
  const prompt = tariff ? (first ? `Who does ${first.name} tax?` : 'Who sets the tariff?')
    : id === 'passage' ? 'Choose a strait or canal' : id === 'port' ? 'Choose a port' : 'Choose a country';
  const prepare = (patch: Partial<typeof settings>) => useAtlas.setState({ settings: { ...settings, ...patch } });
  const [picked, setPicked] = useState('');
  const target = options.find(t => String(t.i) === picked);
  // Native selects clip long names on small screens. Keep the full destination above the controls.
  const proposal = !target ? (tariff ? prompt : `${prompt} on the map or below.`)
    : first ? `${first.name} taxes ${target.name}.` : tariff ? `${target.name} sets the tariff.`
    : `${target.name} · ${preview(id, settings)}`;
  const apply = tariff && !first ? 'Choose supplier' : (id === 'passage' || id === 'port') && settings.severity < 1
    ? 'Limit traffic' : APPLY[id];
  const escape = () => {
    arm(null);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`.tools [data-tool="${id}"]`)?.focus({ preventScroll: true }));
  };
  return <section className="targeting" aria-label="Configure intervention" tabIndex={-1} ref={panel}
    onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); escape(); } }}>
    <div className="tool-title">
      <i className="tool-piece"><ActionIcon kind={id} /></i><h2>{action.name}</h2>
      <button className="dismiss" aria-label="Cancel intervention" onClick={escape}><Icon name="close" /></button>
    </div>
    <p><span role="status">{proposal}</span>
      {first && <button className="change-importer" aria-label="Change importer"
        onClick={() => useAtlas.setState({ first: null })}>Edit importer</button>}
    </p>
    <label className="strength">{action.input}<b>{Math.round(settings.severity * 100)}%</b>
      <input type="range" min={.05} max={max} style={{ '--strength': `${100 * intensity}%` } as CSSProperties} step={.05} value={settings.severity}
        aria-label={action.input} aria-valuetext={`${Math.round(settings.severity * 100)}%`}
        onChange={e => prepare({ severity: +e.target.value })} /></label>
    <label className="duration">Duration
      <select aria-label="Duration" value={settings.duration ?? 0} onChange={e => prepare({ duration: +e.target.value || null })}>
        {[1, 3, 7, 14, 21, 30, 45, 60, 90, 120, 180, 0].map(d =>
          <option value={d} key={d}>{!d ? 'Until lifted' : d === 1 ? '1 day' : `${d} days`}</option>)}
      </select>
    </label>
    <div className="choose-target">
      <select aria-label={prompt} value={picked} onChange={e => setPicked(e.target.value)}>
        <option value="">{first ? 'Trade partner' : id === 'passage' ? 'Strait or canal' : id === 'port' ? 'Port' : tariff ? 'Importer' : 'Country'}</option>
        {options.map(place => <option key={place.i} disabled={place.i === first?.i} value={place.i}>{place.name}</option>)}
      </select>
      <button className="solid" disabled={!target} onClick={() => target && applyTarget(target, true)}>
        <span>{apply}</span><span>{tariff && !first ? 'Next' : 'Apply'}</span>
      </button>
    </div>
  </section>;
}

/** Drag directly for the default intervention, or choose the settings first. */
export function Tools() {
  const tool = useAtlas(s => s.tool), first = useAtlas(s => s.first), tray = useAtlas(s => s.tray);
  const settings = useAtlas(s => s.settings);
  const ghost = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<Tool | null>(null);
  const [over, setOver] = useState<Target | null>(null);
  const from = useRef<{ x: number; y: number; id: Tool; pointer: number } | null>(null);
  const suppress = useRef(false), active = drag ?? tool;
  const follow = (x: number, y: number, id: Tool) => {
    const g = getGlobe();
    if (!g) return;
    const el = document.elementFromPoint(x, y);
    const hit = el?.closest('canvas,.lb,.dial') ? g.hit(id, x, y) : null;
    setOver(prev => prev && hit && prev.kind === hit.kind && prev.i === hit.i && prev.x === hit.x && prev.y === hit.y ? prev : hit);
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
      follow(e.clientX, e.clientY, f.id);
    } else if (drag) follow(e.clientX, e.clientY, drag);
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
  const aim = action && over && !(action.id === 'tariff' && first?.i === over.i) ? over : null;
  return <>
    <nav className="tools" aria-label="Interventions" hidden={!!choosing}>
      <h2 className="input-heading">Interventions</h2>
      {TOOLS.map((t, i) => <button key={t.id} data-tool={t.id} aria-label={t.name}
        aria-pressed={active === t.id} aria-keyshortcuts={String(i + 1)} aria-describedby={`tool-hint-${t.id}`}
        onPointerDown={e => down(e, t.id)} onPointerMove={move} onPointerUp={up}
        onPointerCancel={cancel} onLostPointerCapture={cancel}
        onClick={e => { if (!suppress.current || e.detail === 0) arm(tool === t.id ? null : t.id); }}>
        <ToolFace action={t} index={i} />
      </button>)}
      <button className="more" aria-expanded={tray} aria-keyshortcuts="6" onClick={toggleScenarios}>
          <i className="tool-piece"><ActionIcon kind="scenarios" /></i><span>Scenarios</span>
        <kbd>6</kbd><Icon name="arrow" />
      </button>
    </nav>
    {choosing && <SetTarget id={tool} key={tool + (first?.i ?? '')} />}
    <div className={`ghost ${drag && !aim ? 'on' : ''}`} ref={ghost} aria-hidden="true">
      {drag && !aim && <ActionIcon kind={drag} />}
    </div>
    {action && aim &&
      <div className={`snap ${aim.x > innerWidth / 2 ? 'flip' : ''} ${aim.y > innerHeight * .55 ? 'above' : ''}`}
        style={{ transform: `translate(${aim.x}px,${aim.y}px)` }}>
        <i />
        <div className="placement">
          <ActionIcon kind={action.id} />
          <div>
            <b>{action.id === 'tariff' ? (first ? `${first.name} taxes ${aim.name}` : `${aim.name} sets the tariff`) : aim.name}</b>
            <small>{action.id === 'tariff' && !first ? 'Next, choose a supplier' : preview(action.id, settings)}</small>
          </div>
        </div>
      </div>}
    {tray && <Tray />}
  </>;
}

const THUMB: Record<string, string> = { story: 'good_hope', suez: 'suez', evergiven: 'suez', redsea: 'mandeb', hormuz: 'hormuz', panama: 'panama', malacca: 'malacca', taiwan: 'taiwan', tariff: 'losangeles', lockdown: 'shanghai' };
const caseQuestion: Record<string, string> = {
  suez: 'How much longer does the trip to Europe take around the Cape?',
  evergiven: 'When do imports reach their lowest point after the canal reopens?',
  redsea: 'How do container rates respond when ships avoid the Red Sea?',
  hormuz: 'Which importing economies lose access to the most energy?',
  panama: 'Which vessels wait for a slot and which change course?',
  malacca: 'Which straits take the diverted traffic?',
  taiwan: 'How long do electronics inventories cover the supply gap?',
  tariff: 'What changes if the US lifts its tariff first?',
  lockdown: 'Which sectors draw down inventories as Chinese output falls?',
};
function Tray() {
  const w = useAtlas(s => s.world)!, events = useAtlas(s => s.snap!.events);
  const cargo = useAtlas(s => s.pass0);
  const review = useAtlas(s => s.review), busy = useAtlas(s => s.busy);
  const ref = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState(SCENARIOS[0]);
  const scenario = useMemo(() => selected.events(w), [w, selected]);
  const gate = scenario.find(e => e.kind === 'passage')?.passage;
  const destinations = useAtlas(s => gate == null ? null : s.destinations[gate]);
  const map = (s: { id: string }) => {
    const base = import.meta.env.BASE_URL;
    return { backgroundImage: `url(${base}textures/close/${THUMB[s.id]}.webp)` };
  };
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  const close = () => {
    toggleScenarios();
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.tools .more')?.focus({ preventScroll: true }));
  };
  return <section className="tray" aria-label="Scenarios" ref={ref} tabIndex={-1}
    onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
    <div className="tray-heading"><h2>Scenarios</h2>
      {review == null && <span className="cargo-note">Select a scenario to apply it to this simulation.</span>}
      {review != null && <p>Applying a scenario rewrites the run from day {Math.floor(review)}.</p>}
      <button aria-label="Close scenarios" className="dismiss" onClick={close}><Icon name="close" /></button>
    </div>
    <div className="case-library">
    <div className="cases">
      {SCENARIOS.map(s => {
        const shocks = s.events(w);
        const { status, missing } = planScenario(shocks, events);
        const note = status === 'active' ? 'In force' : status === 'custom' ? 'Different settings · View log'
          : status === 'partial' ? 'Partly active · Add the rest' : s.note.replace('; ', ' · ');
        return <button key={s.id} className="card" data-id={s.id} disabled={status === 'active' || busy}
          data-status={status} data-preview={selected === s}
          onPointerEnter={e => { if (e.pointerType === 'mouse') setSelected(s); }} onFocus={() => setSelected(s)}
          onClick={() => {
            if (status === 'custom') { showOverlay('log'); return; }
            endStory();
            if (s.id === 'suez' && review == null) { closeSuez(); return; }
            useAtlas.setState({ tray: false });
            select(null);
            if (!addEvents(missing)) getGlobe()?.ctl.fly(s.view, 2.6);
          }}>
          <i className="case-map" style={map(s)} />
          <strong>{s.name}</strong><span>{note}</span>
          <Icon name={status === 'custom' ? 'log' : status === 'active' ? 'history' : 'arrow'} />
        </button>;
      })}
    </div>
    <section className="case-profile" aria-label="Scenario assumptions">
      <div className="case-image" style={map(selected)}/>
      <h3>{selected.name}</h3>
      <dl>
        {scenario.map((e, i) => <div key={i}>
          <dt>{e.kind === 'tariff' ? e.label : e.kind === 'output' ? 'Output cut' : e.kind === 'blockade' ? 'Blockade' : 'Traffic restricted'}</dt>
          <dd>{Math.round(100 * e.severity)}%</dd>
        </div>)}
        <div><dt>Duration</dt><dd>{scenario[0].duration ? `${scenario[0].duration} days` : 'Open-ended'}</dd></div>
        {gate != null && <div><dt>Baseline cargo</dt><dd>{cargo[gate].toFixed(2)} Mt/day</dd></div>}
      </dl>
      {gate != null && destinations && <div className="case-receivers">
        <h4>Top destinations · {w.year} model</h4>
        {destinations.links.slice(0, 3).map(row => <div key={row.port}>
          <span>{w.gateways[row.port].name}</span>
          <b>{(100 * row.tonnes / destinations.total).toFixed(1)}%</b>
        </div>)}
      </div>}
      <p>{caseQuestion[selected.id]}</p>
    </section>
    </div>
    <button className="card story" disabled={busy} onClick={() => { endStory(); void playStory(); }}>
      <Icon name="view" /><strong>Guided Suez analysis</strong><span>70 seconds · Starts a new run</span>
      <Icon name="arrow" />
    </button>
  </section>;
}
export function ViewMenu() {
  const { sound, clouds, sun, cartography } = useAtlas(), [open, setOpen] = useState(false);
  return <div className="view" onKeyDown={e => {
    if (open && e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
      e.currentTarget.querySelector('button')?.focus();
    }
  }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <button className="text" aria-label="View" aria-expanded={open} onClick={() => setOpen(!open)}>
      <Icon name="view" /><span>View</span>
    </button>
    {open && <div className="menu">
      <label><input type="checkbox" checked={cartography === 'satellite'}
        onChange={e => setCartography(e.target.checked ? 'satellite' : 'atlas')} />Satellite view</label>
      <label><input type="checkbox" checked={clouds} onChange={e => look.clouds(e.target.checked)} />Satellite clouds</label>
      <label><input type="checkbox" checked={sound} onChange={e => look.sound(e.target.checked)} />Sound</label>
      <label className="sun"><span>Sunlight</span>
        <input type="range" min={0} max={1} step={0.01} value={sun} onChange={e => look.sun(+e.target.value)} />
      </label>
      <h2>Go to</h2>
      <ul>{SIGHTS.map(s => <li key={s.name}><button className="text"
        onClick={() => { setOpen(false); endStory(); select(null); s.go(); }}>{s.name}</button></li>)}</ul>
      <button className="text hide" onClick={() => { setOpen(false); bare(true); }}>
        Hide the controls <kbd>H</kbd>
      </button>
    </div>}
  </div>;
}

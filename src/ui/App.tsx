import { useEffect, useRef } from 'react';
import { CommandBar } from './CommandBar';
import { Dials } from './Dials';
import { Events, useBulletins } from './Events';
import { Banner, Caption, Feed, Status } from './Hud';
import { Inspector } from './Inspector';
import { Model } from './Model';
import { Hover, MapKey } from './MapKey';
import { Markets, MarketMove } from './Markets';
import { arm, bare, boot, openTraffic, endStory, getGlobe, live, select, setPlaying, showOverlay, useAtlas } from './store';
import { TOOLS } from './interventions';
import { Timeline } from './Timeline';
import { Tools, ViewMenu, toggleScenarios } from './Tools';
import { WorldPanel } from './WorldPanel';
import { Compass, Icon } from './Symbols';
import { focusClosure, stepOff } from './focus';
import { FlightDeck } from './FlightDeck';
import { Tape, Exposure, Legend, MapControls, Context } from './Workspace';
import { inspectMarket } from './MarketChart';
import { observedName } from './terminal';
import { shortView } from './layout';

function keys(e: KeyboardEvent) {
  const t = e.target as HTMLElement, s = useAtlas.getState();
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || s.model || /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
  const key = e.key.toLowerCase();
  if (key === 'escape') {
    if (s.bare) bare(false);
    else if (s.overlay) showOverlay(null);
    else if (s.caption || s.scene) endStory();
    else if (s.tool) arm(null);
    else if (s.tray) toggleScenarios();
    else if (s.riding) stepOff();
    else if (s.review != null) live();
    else { select(null); useAtlas.setState({ drawer: false }); }
  } else if (key === ' ' && !t.closest('button, summary, a, [role=slider]')) {
    e.preventDefault(); setPlaying(!s.playing);
  } else if (key === 'h' && !s.caption) bare(!s.bare);
  else if (!s.bare && !s.caption && s.status === 'ready') {
    if (key === '/') { e.preventDefault(); document.querySelector<HTMLInputElement>('.cmd input')?.focus(); }
    else if (key === 'm') {
      if (s.overlay === 'market') showOverlay(null);
      else if (s.marketSource === 'traffic' || (s.marketSource === 'auto' && !s.marks.length)) openTraffic();
      else inspectMarket(s.indicator, s.marketDay);
    }
    else if (key === '6') toggleScenarios();
    else if (key === 'l') showOverlay(s.overlay === 'log' ? null : 'log');
    else if (/^[1-5]$/.test(key)) {
      const id = TOOLS[+key - 1].id;
      arm(s.tool === id ? null : id);
    }
  }
}

function Instruments() {
  const items = useBulletins(), overlay = useAtlas(s => s.overlay);
  const drawer = useAtlas(s => s.drawer), sel = useAtlas(s => s.sel);
  const log = overlay === 'log';
  const close = () => {
    if (log) showOverlay(null);
    else { select(null); useAtlas.setState({ drawer: false }); }
  };
  return <>
    <header className="topline">
      <h1><Compass />Atlas<small>Trade analysis</small></h1>
      <CommandBar />
      <Status />
      <Context />
      <div className="links">
        <button className="open-log text" aria-label="Event log" aria-keyshortcuts="L" aria-expanded={log}
          onClick={() => showOverlay(log ? null : 'log')}><Icon name="log" /><span>Log</span></button>
        <button className="text traffic-shortcut" aria-label="Historical traffic" onClick={openTraffic}><Icon name="chart"/></button>
        <MapKey /><ViewMenu />
        <button className="text about" aria-label="How it works" onClick={() => { showOverlay(null); useAtlas.setState({ model: true }); }}>
          <Icon name="about" /><span>Data &amp; methods</span>
        </button>
      </div>
    </header>
    <Tape />
    <Exposure />
    <Legend />
    <MapControls />
    <Tools />
    <FlightDeck />
    <div className="inspection">
      <Markets items={items} />
      {(drawer || log) && <aside key={log ? 'log' : sel?.kind ?? 'world'} aria-label={log ? 'Activity' : sel ? 'Selection' : 'World'}>
        <button className="close dismiss" aria-label="Close panel" onClick={close}><Icon name="close" /></button>
        {log ? <Events items={items} /> : sel ? <Inspector sel={sel} /> : <><WorldPanel /><Events items={items} /></>}
      </aside>}
      <Banner />
    </div>
    <MarketMove items={items} />
    <Feed items={items} />
    <Timeline />
  </>;
}

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null), labels = useRef<HTMLDivElement>(null), started = useRef(false);
  const status = useAtlas(s => s.status), step = useAtlas(s => s.step), error = useAtlas(s => s.error);
  const model = useAtlas(s => s.model), toast = useAtlas(s => s.toast), drawer = useAtlas(s => s.drawer);
  const caption = useAtlas(s => !!s.caption), tool = useAtlas(s => s.tool), riding = useAtlas(s => s.riding);
  const intro = useAtlas(s => s.intro), hidden = useAtlas(s => s.bare);
  const tray = useAtlas(s => s.tray), overlay = useAtlas(s => s.overlay);
  const comparing = useAtlas(s => !!s.scene);
  const route = useAtlas(s => s.scene?.shot === 'map' && !!s.scene.detour);
  const atPort = useAtlas(s => s.scene?.shot === 'arrival' || s.scene?.shot === 'impact');
  const ready = status === 'ready';
  useEffect(() => { if (!started.current) { started.current = true; void boot(canvas.current!, labels.current!, focusClosure); } }, []);
  useEffect(() => {
    const fit = () => {
      const narrow = innerWidth < 860, panel = drawer && !caption;
      if (hidden || caption) {
        getGlobe()?.setInset(0, 0, 0, caption ? innerHeight * .2 : 0);
      } else if (shortView()) {
        getGlobe()?.setInset(comparing || riding ? 0 : tool ? 205 : 130, comparing ? 225 : 0, 46, riding ? 88 : route ? 102 : 62);
      } else if (narrow) {
        const bottom = panel ? innerHeight * .46 : comparing ? atPort ? 260 : route ? 280 : 150 : riding ? 120 : 150;
        getGlobe()?.setInset(0, 0, comparing ? 140 : 100, bottom);
      } else {
        const wide = innerWidth >= 980 && innerHeight > 640;
        const edge = wide ? 6 : Math.min(46, Math.max(16, innerWidth * .022));
        const actions = document.querySelector<HTMLElement>('.tools');
        const watch = wide && !comparing && !riding
          ? Math.min(508, Math.max(330, innerWidth * .295)) : Math.min(314, Math.max(238, innerWidth * .193));
        const desk = wide && overlay === 'market' && innerWidth >= 1220;
        if (desk && !riding && !comparing) {
          const columns = document.querySelector<HTMLElement>('.markets.expanded');
          getGlobe()?.setInset(0, (columns?.offsetWidth ?? watch) + edge, 84, 80);
          return;
        }
        const station = Math.min(270, Math.max(210, innerWidth * .17));
        const left = riding ? (wide ? 252 + edge : 0)
          : comparing ? (atPort ? 0 : station + edge)
          : (tool ? (wide ? Math.max(252, Math.min(312, innerWidth * .195)) : 245) : actions?.offsetWidth ?? 168) + edge;
        const right = panel ? 372 + edge : comparing || wide ? watch + edge + 6 : 0;
        getGlobe()?.setInset(left, right, wide ? 84 : 102, wide ? 80 : 96);
      }
    };
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [ready, drawer, caption, comparing, route, atPort, riding, tool, hidden, intro, overlay]);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      const el = e.target as Element;
      const s = useAtlas.getState();
      if (s.overlay && !el.closest('aside,.markets,.key,.open-log,.log-link,.operation,.feed,.time')) showOverlay(null);
      if (s.tray && !el.closest('.tray,.tools,.time')) toggleScenarios();
    };
    addEventListener('keydown', keys);
    addEventListener('pointerdown', outside);
    return () => { removeEventListener('keydown', keys); removeEventListener('pointerdown', outside); };
  }, []);
  const observed = useAtlas(s => s.observed), comparison = useAtlas(s => s.comparison);
  const showingTraffic = useAtlas(s => s.marketSource === 'traffic' || (s.marketSource === 'auto' && !s.marks.length));
  useEffect(() => {
    const passages = useAtlas.getState().world?.net.passages;
    if (!ready || !passages) return;
    labels.current?.querySelectorAll<HTMLButtonElement>('.passage').forEach(button => {
      const match = observedName(passages[Number(button.dataset.p)]);
      if (showingTraffic && match && (match === observed || match === comparison))
        button.dataset.series = match === observed ? 'primary' : 'peer';
      else delete button.dataset.series;
    });
  }, [ready, observed, comparison, showingTraffic]);
  const dim = intro || hidden || caption;
  const mode = [
    ready && 'ready', caption && 'cinema', (drawer || overlay === 'log') && 'open', tool && 'placing',
    riding && 'riding', intro && 'intro', hidden && 'bare', comparing && 'comparing', atPort && 'destination',
    tray && 'choosing', overlay && `show-${overlay}`,
  ].filter(Boolean).join(' ');
  return <main className={mode}>
    <canvas ref={canvas} tabIndex={0} aria-label="Globe. Drag to turn, scroll to zoom, right-drag to tilt, arrow keys to move, plus and minus to zoom." />
    <div className="labels" inert={dim || !!tool} ref={labels} />
    {ready && <>
      <Dials />
      <div className="chrome" inert={dim}><Instruments /></div>
      {!dim && <Hover />}<Caption />
      {intro && <div className="title"><h1>Atlas</h1><p>Global trade and supply chains · 2023 baseline</p></div>}
      {hidden && <button className="back solid" onClick={() => bare(false)}>Show controls</button>}
      <div className={`toast ${toast ? 'on' : ''}`} role="status">{toast}</div>
    </>}
    {model && <Model />}
    {!ready && <div className="load"><h1>Atlas</h1>{status === 'error'
      ? <><p role="alert">{error}</p><button className="solid" onClick={() => location.reload()}>Reload</button></>
      : <><p role="status">{step}</p><i /></>}</div>}
  </main>;
}

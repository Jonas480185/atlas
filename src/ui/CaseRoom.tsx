import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { passage, plannedCall } from '../globe/sailing';
import { Voyage, VoyageText, type Clock } from './Voyage';
import { makeTrack } from '../globe/vessels';
import { boardAt, portMoment, positionScene, remaining, views, type Chapter } from '../globe/journey';
import { choices, HORIZON, type CaseId, type Trial } from '../sim/trials';
import { caseIds, cases, chapters, chapterText, gapDay, settingName, shipHeld } from './lessons';
import { useRuns } from './useRuns';
import { endStudy, getGlobe, useAtlas, viewTime } from './store';
import { pinLayout } from './pinLayout';
import { fmt } from './charts';
import { EffectChart } from './EffectChart';
import { CargoMark } from './CargoHandling';
import { SceneLabel } from './SceneLabel';

const arrow = 'M3 12h17m-7-7 7 7-7 7';
const paths = {
  route: 'M6 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0zm0 0h9a4 4 0 0 1 0 8H8a4 4 0 0 0 0 8h10m4 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0z',
  ship: 'M6 11V6h12v5M10 6V3h4v3M5 18l-2-6 9-3 9 3-2 6M12 9v8M2 21q2.5 0 5-2 5 4 10 0 2.5 2 5 2',
  port: 'M3 21h9M5 21V9l3-6 3 6v12M3 9h18L8 3m10 6v6m-2 0h4v3h-4zM5 15h6',
  impact: 'M3 3v18h18M6 14l4-5 5 5 6-10',
};
function Glyph({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}
function Pins({ run, previous, board }: { run: Trial; previous?: Trial; board: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const g = getGlobe()!, w = g.w, port = w.gateways[run.original.to];
  const gate = g.marks.gates[w.net.passages.findIndex(q => q.id === run.id)];
  const cape = w.net.passages.find(p => p.id === 'good_hope')!;
  const from = w.gateways[run.original.from];
  const atSuez = run.id === 'suez' && shipHeld(run);
  const split = run.id === 'suez' && previous && shipHeld(previous) !== atSuez;
  useLayoutEffect(() => {
    const alt = split && previous && remaining(makeTrack(w,previous.sea.voyages[run.original.id]),previous.sea.snapshot.day);
    const ghost = alt && { lon: Math.atan2(alt[0],alt[2])*180/Math.PI, lat: Math.asin(alt[1])*180/Math.PI };
    const layout = pinLayout(ref.current!);
    const draw = () => {
      const center = g.shipScreen(run.original.id);
      layout.draw([center, g.screen(port.lon,port.lat), gate ? g.screen(gate.lon,gate.lat) : g.screen(from.lon,from.lat),
        g.screen(cape.lon,cape.lat), ghost ? g.screen(ghost.lon,ghost.lat) : null]);
    };
    draw();
    g.overlays.add(draw);
    return () => { layout.close(); g.overlays.delete(draw); };
  }, [g,w,run,from,port,gate,cape,previous,split]);
  return <div className="pins" ref={ref}>
    <button className={`pin-ship ${atSuez ? 'blocked' : ''}`} onClick={board} aria-label="Board the highlighted ship">
      <span>{atSuez ? 'Waiting at Suez' : run.id === 'hormuz' ? 'Gas carrier' : 'Container ship'}</span>
    </button>
    <div><span>{cases[run.id].destination}</span></div>
    <div className={gate ? 'restricted' : ''}><span>{gate ? cases[run.id].title : from.name}</span></div>
    {run.id === 'suez' && (!atSuez || split) && <div><span>Cape of Good Hope</span></div>}
    {split && <div className="pin-ghost"><span>{settingName(run.id,previous.value)} · {atSuez ? 'Detour' : 'Waiting'}</span></div>}
  </div>;
}

function Details({ run, chapter, previous, inspect }: { run: Trial; chapter: Chapter; previous?: Trial; inspect: boolean }) {
  const id = run.id, { snapshot } = run.sea;
  const [title, body] = chapterText(run, chapter, previous, inspect);
  const via = (trial: Trial) => shipHeld(trial) ? 'Waiting' : 'Via the Cape';
  const date = (trial: Trial) => trial.berth ? `Day ${trial.berth.day}` : 'No arrival';
  const change = (trial: Trial) => id === 'suez' ? via(trial) : id === 'china'
    ? fmt.pct(trial.days[14].other) : `≈${fmt.n(trial.sea.snapshot.waiting)}`;
  const label = id === 'suez' ? 'Ship' : id === 'china' ? 'Day 14 dispatches' : 'Waiting';
  const [key, measure] = id === 'suez' ? ['Waiting / diverted', `${fmt.n(snapshot.waiting)} / ${fmt.n(snapshot.rerouted)}`]
    : id === 'hormuz' ? ['Energy price',fmt.pct(snapshot.price[1])] : ['Due in the US', fmt.pct(run.days[2].local)];
  return <>
    <h2>{title}</h2><p>{body}</p>
    {chapter !== 'impact' && <div className="reading">
      {chapter === 'port' && (!previous || id !== 'suez')
        ? <><span>{id === 'hormuz' ? 'Due in Karachi' : 'Scheduled arrival'}</span><b>Day {plannedCall(run)}</b></>
        : chapter === 'ship' && id !== 'china'
          ? <><span>{id === 'hormuz' ? 'Arrival by day 60' : 'Arrival in Rotterdam'}</span><b>{date(run)}</b></>
        : previous
        ? <><span>{chapter === 'port' ? 'At the quay' : label}</span>
          <b>{chapter === 'port' ? date(run) : change(run)}</b>
          <i>{settingName(id,previous.value)} · {chapter === 'port' ? date(previous) : change(previous)}</i></>
        : <><span>{key}{id === 'suez' ? ' · est.' : ''}</span><b>{measure}</b></>}
    </div>}
  </>;
}

function Scope({ run, hide }: { run: Trial; hide: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), spec = cases[run.id];
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog className="scope" ref={dialog} onCancel={hide} aria-label="About this simulation">
    <h2>How this case works</h2><p>{spec.context}</p><p>{spec.scale}
      {run.id !== 'hormuz' && ' The yard rounds to the nearest full bay. The chart shows tenths of a percent.'}</p>
    <p>Each choice starts on day 0 with the same fleet and 2023 trading patterns. All changes are relative to normal. The chart spans 60 days. Government responses are outside the model.</p>
    <p>Ships, channels and berths are enlarged for visibility. The crane illustrates unloading at an occupied berth. It does not set the timing of national deliveries. One vessel represents roughly {fmt.n(run.sea.perMarker)} ships. The port illustrates a route. The figures come from the full network. Atlas simulates possible outcomes. It uses no live tracking or forecasts.</p>
    <button className="solid" onClick={hide}>Back to the case</button>
  </dialog>;
}

const next: Record<Chapter, string> = { route: 'Ride along', ship: 'Visit port', port: 'See the impact', impact: 'Compare' };
export function CaseRoom({ id }: { id: CaseId }) {
  const { run, previous, loading, pick, value, error } = useRuns(id), g = getGlobe()!;
  const [chapter, turn] = useState<Chapter>('route'), [high, angle] = useState(false);
  const [when, seek] = useState<number | null>(null), [playing, play] = useState(false);
  const [field, measure] = useState<'local'|'other'>('local');
  const [scope, explain] = useState(false), [clean, cinema] = useState(false);
  const [inspect, zoom] = useState(false);
  const [clock, travel] = useState<Clock | null>(null);
  const tracking = clock != null;
  const path = useMemo(() => tracking && run ? passage(g.w,run,previous) : null,[tracking,g,run,previous]);
  const [preview, show] = useState(false);
  const [revision, center] = useState(0);
  const panel = useRef<HTMLDivElement>(null), exit = useRef<HTMLButtonElement>(null);
  const spec = cases[id], impact = chapter === 'impact', route = chapter === 'route', port = chapter === 'port';
  const origin = impact && id === 'china' && field === 'other';
  const choose = (f: 'local'|'other') => { measure(f); play(false); };
  const comparing = !!previous && preview && impact && !loading;
  const low = run && previous ? gapDay(run,previous,field) ?? run.low : run?.low ?? 0;
  const day = run ? (impact ? (when ?? low) : port ? (run.berth?.day ?? 30)
    : path && clock ? Math.min(clock.day,path.end) : run.sea.snapshot.day) : 0;
  const aboard = tracking && chapter === 'ship';
  const boardDay = aboard ? day : null;
  const go = (to: Chapter) => {
    if (to === 'ship' && path?.own.at(day).arrived) to = 'port';
    const leaveShip = aboard && to === 'route';
    if (leaveShip) g.ctl.fly(views[id],2.65);
    if (clock && (to === 'ship' || leaveShip)) travel({day,playing:false});
    else travel(null);
    play(false); show(false); zoom(false); angle(false); turn(to);
    if (to === chapter) center(n => n+1);
  };
  const selectValue = (v: number) => {
    if (v === value) return;
    if (panel.current && run) panel.current.style.minHeight=`${panel.current.clientHeight}px`;
    if (clock) travel({day,playing:false});
    play(false); show(false); zoom(false); seek(null); pick(v);
  };
  const compare = value === spec.initial ? spec.contrast : spec.initial;
  const action = aboard ? 'Back to voyage' : !impact ? tracking ? 'Visit port' : next[chapter]
    : !previous ? `Compare with ${settingName(id,compare)}`
    : id === 'china' ? origin ? 'Fly to Los Angeles' : 'Fly to Guangzhou'
    : id === 'hormuz' ? 'Trace our tanker'
    : run?.berth?.day === previous.berth?.day ? 'Compare with the schedule' : 'Play both routes';
  useLayoutEffect(() => {
    if (!loading && panel.current) panel.current.style.removeProperty('min-height');
  },[loading,value]);
  const move = () => {
    if (impact && previous) {
      if (id === 'china') { seek(day); choose(origin ? 'local' : 'other'); return; }
      go('route');
      g.destination(null);
      g.ctl.fly(views[id],3.1);
      travel({day:0,playing:true});
    }
    else if (impact) selectValue(compare);
    else if (aboard) go('route');
    else if (tracking) go('port');
    else go(chapters[chapters.indexOf(chapter)+1]);
  };
  const focus = () => { angle(false); zoom(v => !v); };
  const seekTo = (d: number) => { play(false); seek(d); };
  useLayoutEffect(() => {
    const original = g.onPick, hover = g.onHover;
    g.onHover = () => {};
    g.onPick = p => {
      if (loading || clean || p?.kind !== 'ship' || p.id !== run?.original.id) return;
      if (route) go('ship');
      else if (chapter === 'ship' || (port && run.berth)) focus();
    };
    return () => { g.onPick = original; g.onHover = hover; };
  }, [g,route,run,chapter,port,loading,clean,clock]);
  useEffect(() => {
    exit.current?.focus({ preventScroll: true });
    const target = id === 'suez' ? { lon: 32.4, lat: 30.55, dist: 1.21 }
      : id === 'hormuz' ? { lon: 56.2, lat: 26.6, dist: 1.18 } : { lon: 113.5, lat: 23, dist: 1.32 };
    g.ctl.fly({ ...target, tilt: .58 }, 1.7);
  }, [g,id]);
  useLayoutEffect(() => {
    if (!run) return;
    if (boardDay != null && path) {
      // Changing the duration may put the cargo in port on the chosen day.
      // Return to the comparison at that time. The next voyage is unrelated.
      if (path.own.at(boardDay).arrived) go('route');
      else boardAt(g,run,path.own,boardDay,high,inspect);
    } else if (!tracking) positionScene(g, run, chapter, high, previous, inspect, origin);
  }, [g,run,chapter,high,revision,previous,inspect,tracking,origin,boardDay,path]);
  useLayoutEffect(() => {
    if (!run || (!port && !impact)) return;
    // Keep the seagoing model until the outbound camera can see a coastline.
    const swap = () => {
      if (g.ctl.pullingAway) return;
      if (comparing && previous) portMoment(g,previous,chapter,day,run,true,false,origin);
      else portMoment(g,run,chapter,day,previous,false,port && !run.berth && inspect,origin);
      g.overlays.delete(swap);
    };
    g.overlays.add(swap);
    swap();
    return () => { g.overlays.delete(swap); };
  }, [g,run,chapter,day,previous,port,impact,comparing,inspect,origin,revision]);
  useLayoutEffect(() => {
    const el = panel.current!;
    const size = () => {
      const narrow = matchMedia('(max-width: 760px) and (min-height: 541px), (max-width: 539px)').matches;
      const bottom = narrow ? Math.ceil(el.getBoundingClientRect().height) + 52 : 74;
      el.parentElement!.style.setProperty('--floor',`${bottom}px`);
      g.setInset(0, clean || narrow ? 0 : Math.ceil(el.getBoundingClientRect().width), clean ? 0 : 56, clean ? 0 : bottom);
    };
    const ro = new ResizeObserver(size);
    ro.observe(el);
    size();
    addEventListener('resize',size);
    return () => { ro.disconnect(); removeEventListener('resize',size); };
  }, [g,clean]);
  useEffect(() => {
    if (!playing || !impact || !run || scope || loading) return;
    const start = viewTime(), first = when ?? low;
    const timer = setInterval(() => {
      const d = Math.min(HORIZON, first + Math.floor((viewTime()-start) / 160));
      seek(d);
      if (d === HORIZON) play(false);
    }, 60);
    return () => clearInterval(timer);
    // The start point is captured once. Scrubbing stops playback.
  }, [playing,impact,run,scope,loading]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (scope || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') { if (clean) cinema(false); else endStudy(); return; }
      if (e.key.toLowerCase() === 'h') cinema(v => !v);
      if (clean || loading || (e.target as HTMLElement)?.matches('input,canvas,select')) return;
      const i = chapters.indexOf(chapter);
      if (e.key === 'ArrowRight' && i<3) go(chapters[i+1]);
      if (e.key === 'ArrowLeft' && i>0) go(chapters[i-1]);
    };
    addEventListener('keydown',keys);
    return () => removeEventListener('keydown',keys);
  }, [chapter,scope,clean,loading,clock]);
  const w = g.w, title = run && (impact && id === 'china'
    ? origin ? 'Guangzhou · dispatches' : 'Los Angeles · deliveries'
    : `${w.gateways[run.original.from].name} → ${spec.destination}`);
  return <section className={`journey ${chapter} ${clean ? 'clean' : ''}`} aria-label="Scenario">
    {run && route && !clean && !tracking && <Pins run={run} previous={previous} board={() => go('ship')} />}
    {run && route && clock && path && <Voyage {...{run,path,clock}} set={travel} suspended={loading || scope}
      board={() => go('ship')} port={() => go('port')} />}
    {run && route && !tracking && !loading && <button className="start-voyage" onClick={()=>travel({day:0,playing:true})}>
      <Glyph d="M6 4v16l13-8z"/> Play voyage
    </button>}
    {run && !loading && !clean && id !== 'hormuz' && (chapter === 'ship' || port) &&
      <CargoMark id={run.original.id} port={port ? run.original.to : null} inspect={inspect} focus={focus} />}
    <div className="journey-head">
      <h1>Atlas</h1>
      <nav aria-label="Choose a scenario">{caseIds.map(k => <button key={k} aria-pressed={id === k}
        onClick={() => useAtlas.setState({ study: k })}>{cases[k].title}</button>)}</nav>
      <button className="return" ref={exit} onClick={endStudy} aria-label="Back to the free globe"><span>Back to globe</span><Glyph d="M5 5l14 14M19 5 5 19" /></button>
    </div>
    <div className="lens">
      {run && <button className="about" onClick={() => explain(true)}>Simulation · Day {day} <Glyph d="M12 8h.1M12 12v4M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0" /></button>}
      {run && <span>{title}</span>}
    </div>
    {run && !loading && <SceneLabel {...{ run, previous, chapter, day, comparing, inspect, focus, origin }}
      course={path?.own} suspended={scope} toggle={() => show(!preview)} />}
    <div className="experiment" ref={panel}>
      <div className="params">
        <label id="setting">{spec.setting}</label>
        <div role="group" aria-labelledby="setting">{choices[id].map(v =>
          <button key={v} aria-pressed={value === v} onClick={() => selectValue(v)}>{settingName(id,v)}</button>)}</div>
      </div>
      <div className="account" aria-live="polite">
        {error ? <p role="alert">{error}. Change the setting or go back to the globe.</p>
          : loading ? <div className="pending" role="status"><h2>{spec.question}</h2><p>Simulating 60 days…</p></div>
          : run && path && !inspect ? <VoyageText {...{run,path,day,aboard}} />
          : origin ? <><h2>Leaving China</h2><p>The yard shows goods sent from across China to the US today, by all modes. Choose “Due in the US” to check the same day at the destination.</p></>
          : run && <Details run={comparing && previous ? previous : run} chapter={chapter}
            previous={comparing ? run : previous} inspect={inspect} />}
      </div>
      {run && !loading && impact && <>
        <EffectChart {...{run,previous,day,field}} seek={seekTo} choose={f=>{ seek(day); choose(f); }} />
        <button className="playDays" onClick={() => { if (!playing && day >= HORIZON) seek(0); play(!playing); }}>
          <Glyph d={playing ? 'M9 5v14M15 5v14' : 'M6 4v16l13-8z'} />{playing ? 'Pause' : day >= HORIZON ? 'Replay 60 days' : 'Play from here'}</button>
      </>}
      <button className="forward" disabled={loading} onClick={move}>{action}<Glyph d={arrow} /></button>
    </div>
    <div className="rail">
      <nav aria-label="Scenes">{chapters.map(k => <button key={k} className={`to-${k}`}
          aria-current={k === chapter ? 'step' : undefined} disabled={!run}
          onClick={() => go(k)}><Glyph d={paths[k]} />{k[0].toUpperCase()+k.slice(1)}</button>)}</nav>
      <div className="views">
        {run && (chapter === 'ship' || port) &&
          <button className="angle" onClick={() => { zoom(false); angle(!high); }}>{high ? 'Close view' : chapter === 'ship' ? 'From above' : 'Whole port'}</button>}
        <button className="refocus" aria-label="Recenter camera" title="Recenter camera" onClick={() => { if (route) travel(null); center(n => n+1); }}><Glyph d="M12 2v4m0 12v4M2 12h4m12 0h4m-2 0a8 8 0 1 1-16 0 8 8 0 0 1 16 0" /></button>
        <button className="hideCase" title="Hide controls (H)" aria-label="Hide controls" onClick={() => cinema(true)}><Glyph d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" /></button>
      </div>
    </div>
    {clean && <button className="resumeCase" onClick={() => cinema(false)}>Show controls</button>}
    {scope && run && <Scope run={run} hide={() => explain(false)} />}
  </section>;
}

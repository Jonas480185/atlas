import { useEffect, useRef } from 'react';
import { CommandBar } from './CommandBar';
import { Dials } from './Dials';
import { Events } from './Events';
import { Banner, Caption, Feed, Readouts } from './Hud';
import { Inspector } from './Inspector';
import { Model } from './Model';
import { Hover, MapKey } from './MapKey';
import { arm, bare, boot, endStory, getGlobe, live, select, setPlaying, useAtlas } from './store';
import { Timeline } from './Timeline';
import { Tools, ViewMenu } from './Tools';
import { WorldPanel } from './WorldPanel';
import { stepOff } from './suez';
import { SuezCallout } from './SuezCallout';
import { shortView } from './layout';
import { CaseRoom } from './CaseRoom';
import './cases.css';

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null), labels = useRef<HTMLDivElement>(null), started = useRef(false), { status, study, step, error, sel, model, toast, drawer, caption, tool, riding, intro, bare: hidden } = useAtlas();
  useEffect(() => { if (!started.current) { started.current = true; void boot(canvas.current!, labels.current!); } }, []);
  const comparing = useAtlas(s => !!s.suez);
  const atPort = useAtlas(s => s.suez?.shot === 'arrival' || s.suez?.shot === 'impact');
  useEffect(() => {
    if (study) return;
    const fit = () => {
      const narrow = innerWidth < 860, panel = drawer && !caption;
      if (shortView() && !panel && !caption) {
        getGlobe()?.setInset(comparing || riding ? 0 : 104, comparing ? 222 : 0, 44, riding ? 94 : 70);
        return;
      }
      const column = atPort ? Math.min(322, innerWidth * .28) : comparing ? Math.max(0, Math.min(256, innerHeight * 1.12 + 320 - innerWidth)) : 0;
      const bottom = comparing ? Math.max(150, Math.min(264, 946 - innerHeight)) : 150;
      getGlobe()?.setInset(
        narrow || caption ? 0 : 96, narrow ? 0 : panel ? 372 : column,
        narrow ? 96 : 40, caption ? innerHeight * .2 : narrow ? (panel ? innerHeight * .46 : bottom) : 78
      );
    };
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [status, study, drawer, caption, comparing, atPort, riding]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement, s = useAtlas.getState(); if (s.study) return; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (e.key === ' ' && t.tagName !== 'BUTTON') { e.preventDefault(); setPlaying(!s.playing); } else if (e.key === '/') { e.preventDefault(); document.querySelector<HTMLInputElement>('.cmd input')?.focus(); }
      else if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) bare(!s.bare);
      else if (e.key === 'Escape') { if (s.bare) bare(false); else if (s.caption || s.suez) endStory(); else if (s.model) useAtlas.setState({ model: false }); else if (s.tool) arm(null); else if (s.tray) useAtlas.setState({ tray: false }); else if (s.riding) stepOff(); else if (s.review != null) live(); else { select(null); useAtlas.setState({ drawer: false }); } }
    }; addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  const ready = status === 'ready';
  return (
    <main className={`${ready ? 'ready' : ''} ${caption ? 'cinema' : ''} ${drawer ? 'open' : ''} ${tool ? 'placing' : ''} ${riding ? 'riding' : ''} ${intro ? 'intro' : ''} ${hidden ? 'bare' : ''}`}>
      <canvas ref={canvas} tabIndex={0} aria-label="Globe. Drag to turn, scroll to zoom, right-drag to tilt, arrow keys to move, plus and minus to zoom." />
      <div className="labels" ref={labels} hidden={!!study} />
      {ready && study && <CaseRoom key={study} id={study} />}
      {ready && !study && <>
        <Dials />
        <div className="chrome">
          <header><h1>Atlas</h1><CommandBar /><Readouts /><div className="links"><ViewMenu /><button className="text" onClick={() => useAtlas.setState({ model: true })}>How it works</button></div></header>
          <SuezCallout /><Tools /><Feed /><MapKey />
          {drawer && <aside aria-label={sel ? 'Selection' : 'World'}><button className="close text" onClick={() => { select(null); useAtlas.setState({ drawer: false }); }}>Close</button>{sel ? <Inspector sel={sel} /> : <><WorldPanel /><Events /></>}</aside>}
          <Timeline /><Banner />
        </div>
        <Hover /><Caption />{intro && <div className="title"><h1>Atlas</h1><p>35,000 trade flows in motion. Close a strait and watch the ships change course.</p></div>}
        {hidden && <button className="back solid" onClick={() => bare(false)}>Show controls</button>}
        <div className={`toast ${toast ? 'on' : ''}`} role="status">{toast}</div>
      </>}
      {model && <Model />}
      {!ready && <div className="load"><h1>Atlas</h1>{status === 'error' ? <><p role="alert">{error}</p><button className="solid" onClick={() => location.reload()}>Reload</button></> : <><p role="status">{step}</p><i /></>}</div>}
    </main>
  );
}

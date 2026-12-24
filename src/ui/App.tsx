import { useEffect, useRef, useState } from 'react';
import { CommandBar } from './CommandBar';
import { Events } from './Events';
import { Inspector } from './Inspector';
import { Model } from './Model';
import { Hover, MapKey } from './MapKey';
import { boot, getGlobe, reset, select, setPlaying, useAtlas } from './store';
import { Timeline } from './Timeline';
import { WorldPanel } from './WorldPanel';

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null), labels = useRef<HTMLDivElement>(null), started = useRef(false), { status, step, error, sel, model, toast } = useAtlas(), [tab, setTab] = useState<'events' | 'world' | null>('events');
  useEffect(() => { if (!started.current) { started.current = true; void boot(canvas.current!, labels.current!); } }, []);
  useEffect(() => {
    const fit = () => { const m = innerWidth < 1060; const sheet = document.querySelector('.rails')?.getBoundingClientRect(); getGlobe()?.setInset(m ? 0 : 316, m ? 0 : 332, m ? 60 : 0, m ? (sheet ? innerHeight - sheet.top : 90) : 92); };
    fit(); const t = setTimeout(fit, 320); addEventListener('resize', fit); return () => { clearTimeout(t); removeEventListener('resize', fit); };
  }, [status, tab, sel]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (e.key === ' ' && t.tagName !== 'BUTTON') { e.preventDefault(); setPlaying(!useAtlas.getState().playing); } else if (e.key === 'Escape') { if (useAtlas.getState().model) useAtlas.setState({ model: false }); else select(null); } else if (e.key === '/') { e.preventDefault(); document.querySelector<HTMLInputElement>('.cmd input')?.focus(); }
    }; addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  useEffect(() => { if (sel && innerWidth < 1060) setTab('world'); }, [sel]);
  const ready = status === 'ready';
  return (
    <main className={ready ? 'ready' : ''}>
      <canvas ref={canvas} tabIndex={0} aria-label="Globe. Drag to turn, scroll to zoom, arrow keys to move, plus and minus to zoom." />
      <div className="labels" ref={labels} />
      {ready && <>
        <header><h1>Atlas</h1><CommandBar /><button className="text" onClick={() => useAtlas.setState({ model: true })}>How it works</button></header>
        <div className={`rails ${tab ?? 'closed'}`}>
          <nav className="tabs" aria-label="Panels">{(['events', 'world'] as const).map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(tab === t ? null : t)}>{t === 'events' ? 'Events' : sel ? 'Selection' : 'World'}</button>)}</nav>
          <aside className="left" aria-label="Events"><Events /></aside>
          <aside className="right" aria-label="Measurements">{sel ? <Inspector sel={sel} /> : <WorldPanel />}</aside>
        </div>
        <MapKey /><Hover /><Timeline />
        <div className={`toast ${toast ? 'on' : ''}`} role="status">{toast}</div>
      </>}
      {model && <Model />}
      {!ready && <div className="load"><h1>Atlas</h1>{status === 'error' ? <><p role="alert">{error}</p><button className="solid" onClick={() => location.reload()}>Reload</button></> : <><p role="status">{step}</p><i /></>}</div>}
    </main>
  );
}
void reset;

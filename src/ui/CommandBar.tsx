import { useMemo, useRef, useState } from 'react';
import { Icon } from './Symbols';
import { parse, places, suggest } from './command';
import { addEvents, arm, endStory, getGlobe, reset, say, select, setPlaying, useAtlas } from './store';

export function CommandBar() {
  const w = useAtlas((s) => s.world)!, [v, setV] = useState(''), [open, setOpen] = useState(false), [k, setK] = useState(-1), ref = useRef<HTMLInputElement>(null), P = useMemo(() => places(w), [w]), list = suggest(w, v, P), cmd = v.trim() ? parse(w, v, P) : null;
  const run = (text: string) => {
    const c = parse(w, text, P); if (c.do === 'error') return say(c.text);
    if (c.do === 'events' || c.do === 'go') { endStory(); arm(null); select(null); }
    if (c.do === 'events') { const guided = addEvents(c.events); if (!guided) say(c.text); if (!guided && c.at) getGlobe()?.ctl.fly({ lon: c.at.lon, lat: c.at.lat, dist: 2.3 }); }
    else if (c.do === 'go') { if (c.area != null) select({ kind: 'area', area: c.area, iso: w.areas[c.area].id, name: w.areas[c.area].name }); else if (c.passage != null) select({ kind: 'passage', passage: c.passage }); else { const i = w.gateways.findIndex((g) => g.lon === c.lon && g.lat === c.lat); if (i >= 0) select({ kind: 'port', port: i }); } }
    else if (c.do === 'reset') reset(); else setPlaying(c.do === 'play'); setV(''); setOpen(false); setK(-1); ref.current?.blur();
  };
  return (
    <div className="cmd" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Icon name="search" />
      <input ref={ref} value={v} placeholder="Search places or actions" aria-label="Command" role="combobox" aria-expanded={open} aria-controls="cmd-list" aria-activedescendant={k >= 0 ? `cmd-${k}` : undefined} autoComplete="off" spellCheck={false} onFocus={() => { useAtlas.setState({ overlay: null, tray: false }); setOpen(true); }} onChange={(e) => { setV(e.target.value); setOpen(true); setK(-1); }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setK(Math.min(k + 1, list.length - 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setK(Math.max(k - 1, -1)); } else if (e.key === 'Enter') { const t = k >= 0 ? list[k] : v; if (t.trim()) run(t); } else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); ref.current?.blur(); } }} />
      <kbd>/</kbd>
      {open && <div className="menu">{cmd && <p className={cmd.do === 'error' ? 'err' : ''}>{cmd.do === 'error' ? cmd.text : <>{cmd.text}<span>Enter</span></>}</p>}
        <ul id="cmd-list" role="listbox">{list.map((t, i) => <li key={t} id={`cmd-${i}`} role="option" aria-selected={i === k} onPointerDown={(e) => { e.preventDefault(); run(t); }}>{t}</li>)}</ul></div>}
    </div>
  );
}

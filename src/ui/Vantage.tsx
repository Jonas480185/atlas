import { useEffect, useRef, useState } from 'react';
import { Vessels } from '../globe/vessels';
import { getGlobe, useAtlas } from './store';
import { Icon } from './Symbols';

const views = ['Quarter', 'Stern', 'Aerial'] as const;

/** Read the renderer's interpolated day so distance advances even at
 * the slow boarding speed. Never use a wall clock to estimate position. */
export function Vantage({ id }: { id: number }) {
  const [view, setView] = useState<string>('Quarter');
  const speed = useRef<HTMLElement>(null), remaining = useRef<HTMLElement>(null);
  const title = useAtlas(s => {
    const v = getGlobe()?.ships.tracks[id]?.v;
    return v && s.world?.classes[v.cls];
  });
  useEffect(() => {
    const g = getGlobe();
    if (!g) return;
    let next = 0;
    const draw = () => {
      if (performance.now() < next) return;
      next = performance.now() + 250;
      const t = g.ships.tracks[id];
      if (!speed.current || !remaining.current || !t) return;
      const { v, cum } = t, length = cum[cum.length - 1], distance = Vessels.along(v, length, g.day);
      const stopped = !v.nodes.length || (v.stop >= 0 && distance >= v.stop && g.day < v.resume);
      const knots = (stopped ? 0 : v.speed / (24 * 1.852)).toFixed(1);
      const miles = Math.round((length - distance) / 1.852).toLocaleString('en-US');
      if (speed.current.textContent !== knots) speed.current.textContent = knots;
      if (remaining.current.textContent !== miles) remaining.current.textContent = miles;
    };
    const manual = () => setView('');
    g.overlays.add(draw);
    g.canvas.addEventListener('pointerdown', manual);
    g.canvas.addEventListener('wheel', manual);
    g.canvas.addEventListener('keydown', manual);
    draw();
    return () => {
      g.overlays.delete(draw);
      g.canvas.removeEventListener('pointerdown', manual);
      g.canvas.removeEventListener('wheel', manual);
      g.canvas.removeEventListener('keydown', manual);
    };
  }, [id]);
  return <section className="vantage" aria-label="Vessel tracking">
    <div><Icon name="ship"/>{title}<span>Simulation</span></div>
    <dl><dt>Speed</dt><dd><b ref={speed}/> kn</dd><dt>Distance left</dt><dd><b ref={remaining}/> nmi</dd></dl>
    <div role="group" aria-label="Ship camera">
      {views.map(name => <button key={name} aria-pressed={name === view}
        onClick={() => { getGlobe()?.ctl.vantage(name); setView(name); }}>{name}</button>)}
    </div>
  </section>;
}

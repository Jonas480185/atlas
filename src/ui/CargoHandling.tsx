import { useEffect, useRef, useState } from 'react';
import { DURATION } from '../globe/cargo';
import { getGlobe, viewTime } from './store';

/** Only the representative load is under manual control. Keep the others
 * moving and drive the spotlighted crane from the globe's frame loop. */
export function CargoHandling({ port, suspended, back }: { port: number; suspended: boolean; back: () => void }) {
  const globe = getGlobe()!;
  const slider = useRef<HTMLInputElement>(null), time = useRef(0);
  const [playing, play] = useState(true), [ended, end] = useState(false);
  const [phase, label] = useState('On deck');
  const advance = (n: number) => {
    const t = time.current = Math.min(1,n);
    const message = globe.ports.handle(port,t) ?? 'On deck';
    if (slider.current) slider.current.value = String(t * 1000);
    if (message !== phase) label(message);
    if (t === 1) { end(true); play(false); }
    else if (ended) end(false);
  };
  useEffect(() => {
    let last = viewTime();
    const update = () => {
      const now = viewTime(), dt = now-last;
      last = now;
      // Reframing the berth resets its crane. Keep a paused lift at the
      // same point on the quay even if the user recentres the camera.
      if (globe.ports.u.uLift.value.x !== time.current) globe.ports.handle(port,time.current);
      if (globe.ctl.flying || suspended || !playing) return;
      advance(time.current + dt / DURATION);
    };
    globe.overlays.add(update);
    return () => { globe.overlays.delete(update); };
  }, [globe,playing,suspended,phase,port]);
  return <div className="scene-label handling">
    <b>{phase}</b>
    <div className="transport">
      <button onClick={() => { if (ended) advance(0); play(!playing); }}>
        {ended ? 'Replay' : playing ? 'Pause' : 'Play'}
      </button>
      <input type="range" min="0" max="1000" defaultValue="0" ref={slider}
        aria-label="Move the container from the ship to the quay" aria-valuetext={phase}
        onChange={e => { play(false); advance(+e.target.value/1000); }} />
      <button onClick={back}>Back to ship</button>
    </div>
  </div>;
}

/** A small sight follows the cargo under rotation, zoom and crane motion. */
export function CargoMark({ id, port, inspect, focus }: {
  id: number; port: number | null; inspect: boolean; focus: () => void;
}) {
  const marker = useRef<HTMLDivElement>(null), g = getGlobe()!;
  useEffect(() => {
    const node = marker.current!;
    const place = () => {
      const p = g.loadScreen(id,port);
      node.hidden = !p;
      if (p) node.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
    };
    g.overlays.add(place);
    place();
    return () => { g.overlays.delete(place); };
  }, [g,id,port]);
  return <div ref={marker} className={`load-mark ${inspect ? 'tracking' : ''}`} hidden>
    {inspect ? <i aria-hidden="true"/> : <button aria-label={port == null ? 'Inspect this container' : 'Watch this container move to the quay'} onClick={focus} />}
  </div>;
}

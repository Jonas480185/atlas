import { useEffect, useRef } from 'react';
import { getGlobe } from './store';

interface Centre { lon: number; lat: number }

/** A north-up window into the same fleet and basemap. Only project nearby
 * ships, and refresh the texture crop only when the target changes. */
export function Locator({ lon, lat }: Centre) {
  const tile = useRef<HTMLCanvasElement>(null), dots = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = getGlobe(), base = tile.current?.getContext('2d'), traffic = dots.current?.getContext('2d');
    if (!g || !base || !traffic) return;
    const image: ImageBitmap = g.planet.u.uColour.value.image;
    const rad = Math.PI / 180, north = 7, east = north * 2 / Math.max(.32, Math.cos(lat * rad));
    const { width, height } = base.canvas, scale = image.width / 360;
    const x = (180 + lon - east) * scale, y = (90 - lat - north) * scale;
    const w = 2 * east * scale, h = 2 * north * scale;
    for (const shift of [-image.width, 0, image.width]) {
      if (x + shift + w > 0 && x + shift < image.width) base.drawImage(image, x + shift, y, w, h, 0, 0, width, height);
    }
    const a = Math.sin(lon * rad) * Math.cos(lat * rad), b = Math.sin(lat * rad), c = Math.cos(lon * rad) * Math.cos(lat * rad);
    const cutoff = Math.cos((east + north) * rad);
    let visible = !!tile.current!.offsetWidth, next = 0;
    const resize = new ResizeObserver(entries => { visible = entries[0].contentRect.width > 0; });
    resize.observe(tile.current!);
    const draw = () => {
      const t = performance.now();
      if (!visible || t < next) return;
      next = t + (g.ctl.calm ? 800 : 220);
      traffic.clearRect(0, 0, width, height);
      const { pos, tracks } = g.ships;
      for (let i = 0; i < pos.length; i += 3) {
        const u = pos[i], v = pos[i + 1], z = pos[i + 2];
        if (u * a + v * b + z * c < cutoff) continue;
        const dl = (Math.atan2(u, z) / rad - lon + 540) % 360 - 180;
        const dy = Math.asin(v / Math.hypot(u, v, z)) / rad - lat;
        if (Math.abs(dl) > east || Math.abs(dy) > north) continue;
        const ship = tracks[i / 3]?.v;
        if (!ship?.nodes.length) continue;
        traffic.fillStyle = ship.status === 2 ? '#ffbe72' : ship.status === 1 ? '#ff7766' : '#89fff8';
        traffic.fillRect((1 + dl / east) * width / 2 - 2, (1 - dy / north) * height / 2 - 2, 4, 4);
      }
    };
    g.overlays.add(draw);
    return () => { resize.disconnect(); g.overlays.delete(draw); };
  }, [lon, lat]);
  return <span className="locator" aria-hidden="true">
    <canvas ref={tile} width="520" height="260" />
    <canvas ref={dots} width="520" height="260" />
    <svg viewBox="0 0 240 120" fill="none" stroke="currentColor">
      <path d="M0 60H101M139 60H240M120 0V41M120 79V120" strokeDasharray="2 3" opacity=".58"/>
      <circle cx="120" cy="60" r="13" strokeWidth="1.25"/><circle cx="120" cy="60" r="3" fill="currentColor"/>
      <path d="M120 38v13m0 18v13M98 60h13m18 0h13" strokeWidth="1.6"/>
    </svg>
  </span>;
}

import { PerspectiveCamera, Vector3 } from 'three';
import { toXYZ } from '../sim/data';

const D = Math.PI / 180, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export interface View { lon: number; lat: number; dist: number; tilt: number; heading: number }

/** Geographic orbit camera: drags stick to the surface, zoom slows near the ground, flights arc outwards. */
export class Controller {
  cur: View = { lon: 25, lat: 12, dist: 5.6, tilt: 0, heading: 0 }; to: View = { lon: 42, lat: 20, dist: 3.15, tilt: 0, heading: 0 };
  private flight: { a: View; b: View; t: number; dur: number } | null = null;
  private pts = new Map<number, { x: number; y: number }>(); private pinch = 0; private vx = 0; private vy = 0; moved = 0; idle = 0; drift = true;
  onTap: (x: number, y: number) => void = () => {}; onHover: (x: number, y: number) => void = () => {};
  constructor(readonly cam: PerspectiveCamera, readonly el: HTMLElement, readonly calm: boolean) {
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.moved = 0; this.vx = this.vy = 0; this.touch(); this.pinch = 0; });
    el.addEventListener('pointermove', (e) => {
      const p = this.pts.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') this.onHover(e.clientX, e.clientY); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy); this.touch();
      if (this.pts.size === 2) {
        const [a, b] = [...this.pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (this.pinch) this.zoom(this.pinch / d); this.pinch = d; this.pan(dx / 2, dy / 2);
      } else if (e.buttons & 2 || e.shiftKey) { this.to.tilt = clamp(this.to.tilt - dy * 0.004, 0, this.maxTilt()); this.to.heading += dx * 0.25; }
      else { this.pan(dx, dy); this.vx = dx; this.vy = dy; }
    });
    const up = (e: PointerEvent) => { if (this.pts.delete(e.pointerId) && this.moved < 6 && this.pts.size === 0) this.onTap(e.clientX, e.clientY); this.pinch = 0; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', (e) => { this.pts.delete(e.pointerId); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.touch(); this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0022)); }, { passive: false });
    el.addEventListener('keydown', (e) => {
      const k = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
      if (k) { this.pan(k[0], k[1]); this.touch(); e.preventDefault(); } else if (e.key === '+' || e.key === '=') { this.zoom(0.8); this.touch(); } else if (e.key === '-') { this.zoom(1.25); this.touch(); }
    });
  }
  private touch() { this.flight = null; this.idle = 0; this.drift = false; }
  private maxTilt() { return clamp((2.4 - this.to.dist) * 0.8, 0, 1.05); }
  private perPx() { return (((this.to.dist - 1) * 2 * Math.tan((this.cam.fov * D) / 2)) / this.el.clientHeight / D) * clamp(1.05 - (this.to.dist - 1) * 0.12, 0.5, 1); }
  private pan(dx: number, dy: number) {
    const k = this.perPx(), h = this.to.heading * D, x = dx * Math.cos(h) - dy * Math.sin(h), y = dx * Math.sin(h) + dy * Math.cos(h);
    this.to.lon -= (x * k) / Math.max(0.25, Math.cos(this.to.lat * D)); this.to.lat = clamp(this.to.lat + y * k, -78, 80);
  }
  zoom(f: number) { this.to.dist = clamp(1 + (this.to.dist - 1) * f, 1.045, 6.5); this.to.tilt = Math.min(this.to.tilt, this.maxTilt()); if (Math.abs(this.to.dist - this.cur.dist) < 1e-4) this.to.heading = this.to.heading; }
  fly(v: Partial<View>, dur = 1.8) {
    const a = { ...this.cur }, b = { ...this.to, tilt: 0, heading: 0, ...v }; b.lon = a.lon + ((((b.lon - a.lon) % 360) + 540) % 360) - 180; this.drift = false;
    if (this.calm) { this.cur = { ...b }; this.to = { ...b }; return; } this.flight = { a, b, t: 0, dur }; this.to = { ...b };
  }
  update(dt: number) {
    this.idle += dt;
    if (this.flight) {
      const f = this.flight; f.t = Math.min(1, f.t + dt / f.dur); const e = f.t * f.t * f.t * (f.t * (6 * f.t - 15) + 10), span = Math.min(1, Math.hypot(f.b.lon - f.a.lon, f.b.lat - f.a.lat) / 90);
      const L = (x: number, y: number) => x + (y - x) * e;
      this.cur = { lon: L(f.a.lon, f.b.lon), lat: L(f.a.lat, f.b.lat), tilt: L(f.a.tilt, f.b.tilt), heading: L(f.a.heading, f.b.heading), dist: 1 + Math.exp(L(Math.log(f.a.dist - 1), Math.log(f.b.dist - 1))) + Math.sin(Math.PI * e) * span * 0.55 };
      if (f.t >= 1) this.flight = null;
    } else {
      if (!this.pts.size && (Math.abs(this.vx) > 0.2 || Math.abs(this.vy) > 0.2)) { this.pan(this.vx, this.vy); const q = Math.exp(-dt * 5); this.vx *= q; this.vy *= q; }
      if (this.drift && !this.calm) this.to.lon += dt * 0.7;
      const k = 1 - Math.exp(-dt * (this.idle < 0.3 ? 14 : 5)); for (const p of ['lon', 'lat', 'dist', 'tilt', 'heading'] as const) this.cur[p] += (this.to[p] - this.cur[p]) * k;
    }
    this.place();
  }
  private g = new Vector3(); private n = new Vector3(); private u = new Vector3();
  private place() {
    const v = this.cur, a = [0, 0, 0]; toXYZ(v.lon, v.lat, a); this.g.set(a[0], a[1], a[2]);
    toXYZ(v.lon, v.lat + 0.01, a); this.n.set(a[0], a[1], a[2]).sub(this.g).normalize().applyAxisAngle(this.g, -v.heading * D); // ground direction "up" on screen
    const alt = v.dist - 1, back = this.u.copy(this.g).multiplyScalar(Math.cos(v.tilt)).addScaledVector(this.n, -Math.sin(v.tilt));
    this.cam.position.copy(this.g).addScaledVector(back, alt); this.cam.up.copy(this.n).multiplyScalar(Math.cos(v.tilt)).addScaledVector(this.g, Math.sin(v.tilt));
    this.cam.lookAt(this.g); this.cam.near = Math.max(0.004, alt * 0.12); this.cam.far = 14; this.cam.updateProjectionMatrix();
  }
}

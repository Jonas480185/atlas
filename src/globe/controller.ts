import { PerspectiveCamera, Vector3 } from 'three';
import { toXYZ } from '../sim/data';

const D = Math.PI / 180, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
export interface View { lon: number; lat: number; dist: number; tilt: number; heading: number }
export interface Ride {
  at: () => { p: Vector3; d: Vector3 } | null;
  yaw: number; pitch: number; r: number; t: number;
  start: View; lift: number; heading: number; lon: number;
}

const nearestAngle = (angle: number, ref: number) => angle + 360 * Math.round((ref - angle) / 360);

/** Geographic orbit camera: drags stick to the surface, zoom follows the pointer and leans in near the ground. */
export class Controller {
  cur: View = { lon: 5, lat: 8, dist: 5.8, tilt: 0, heading: 0 }; to: View = { lon: 42, lat: 20, dist: 3.15, tilt: 0, heading: 0 }; ride: Ride | null = null;
  private flight: { a: View; b: View; t: number; dur: number; lift: number; arrive?: () => void } | null = null;
  private own = false;
  private lift = 0;
  private elevation = 0;
  /** At the quay, a horizontal drag orbits the model instead of sweeping
   * the target away. A new flight always restores the usual globe controls. */
  orbit = false;
  get flying() { return this.flight != null; }
  private released: Ride['at'] | null = null;
  get pullingAway() {
    const f = this.flight;
    return !!this.released && !!f && (f.b.dist > 2 || Math.hypot(f.b.lon - f.a.lon, f.b.lat - f.a.lat) > 2);
  }
  private pts = new Map<number, { x: number; y: number }>(); private pinch = 0; private vx = 0; private vy = 0; moved = 0; idle = 0; drift = true; spin = 0;
  onTap: (x: number, y: number) => void = () => {}; onHover: (x: number, y: number) => void = () => {}; onTouch: () => void = () => {}; ground: (x: number, y: number) => [number, number] | null = () => null;
  constructor(readonly cam: PerspectiveCamera, readonly el: HTMLElement, readonly calm: boolean) {
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.moved = 0; this.vx = this.vy = 0; this.touch(); this.pinch = 0; });
    el.addEventListener('pointermove', (e) => {
      const p = this.pts.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') this.onHover(e.clientX, e.clientY); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy); this.touch();
      if (this.pts.size === 2) { const [a, b] = [...this.pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (this.pinch) this.zoom(this.pinch / d); this.pinch = d; if (!this.ride) this.pan(dx / 2, dy / 2); }
      else if (this.ride) { this.ride.yaw -= dx * 0.006; this.ride.pitch = clamp(this.ride.pitch + dy * 0.005, 0.06, 1.45); }
      else if (e.buttons & 2 || e.shiftKey) { this.own = true; this.to.tilt = clamp(this.to.tilt - dy * 0.004, 0, this.maxTilt()); this.to.heading += dx * 0.25; }
      else { this.pan(dx, dy); this.vx = dx; this.vy = dy; }
    });
    const up = (e: PointerEvent) => { if (this.pts.delete(e.pointerId) && this.moved < 6 && this.pts.size === 0) this.onTap(e.clientX, e.clientY); this.pinch = 0; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', (e) => { this.pts.delete(e.pointerId); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.touch(); this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0022), e.clientX, e.clientY); }, { passive: false });
    el.addEventListener('keydown', (e) => {
      const k = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
      if (k) { if (this.ride) { this.ride.yaw += k[0] * 0.004; this.ride.pitch = clamp(this.ride.pitch + k[1] * 0.004, 0.06, 1.45); } else this.pan(k[0], k[1]); this.touch(); e.preventDefault(); } else if (e.key === '+' || e.key === '=') { this.touch(); this.zoom(0.8); } else if (e.key === '-') { this.touch(); this.zoom(1.25); }
    });
  }
  cancelFlight() {
    if (this.flight) { this.to = { ...this.cur }; this.flight = null; }
  }
  private touch() { this.cancelFlight(); this.idle = 0; this.drift = false; this.spin = 0; this.onTouch(); }
  private maxTilt() { return clamp(1.32 - (this.to.dist - 1) * 0.42, 0.12, 1.3); }
  lean(dist: number) { return clamp((2.9 - dist) * 0.42, 0, 0.92); }
  private perPx() { return (((this.to.dist - 1) * 2 * Math.tan((this.cam.fov * D) / 2)) / this.el.clientHeight / D) * clamp(1.05 - (this.to.dist - 1) * 0.12, 0.5, 1); }
  private pan(dx: number, dy: number) {
    if (this.orbit) {
      this.to.heading += dx * .28;
      this.to.tilt = clamp(this.to.tilt + dy * .004, .12, 1.405);
      return;
    }
    const k = this.perPx(), h = this.to.heading * D, q = 1 / Math.max(0.5, Math.cos(this.to.tilt)), x = dx * Math.cos(h) - dy * q * Math.sin(h), y = dx * Math.sin(h) + dy * q * Math.cos(h);
    this.to.lon -= (x * k) / Math.max(0.25, Math.cos(this.to.lat * D)); this.to.lat = clamp(this.to.lat + y * k, -78, 80);
  }
  zoom(f: number, x?: number, y?: number) {
    if (this.ride) { this.ride.r = clamp(this.ride.r * f, .00086, 0.06); return; }
    if (this.orbit) {
      const min = Math.max(.00054, (.00047-this.elevation) / Math.max(.05,Math.cos(this.to.tilt)));
      this.to.dist = 1 + clamp((this.to.dist - 1) * f, min, .021);
      return;
    }
    const d = clamp(1 + (this.to.dist - 1) * f, 1.0045, 6.5), g = x != null && y != null && d < 3 ? this.ground(x, y) : null;
    if (g) { const k = clamp(1 - (d - 1) / (this.to.dist - 1), -0.35, 0.35), dl = ((((g[0] - this.cur.lon) % 360) + 540) % 360) - 180; if (Math.abs(dl) < 60) { this.to.lon += dl * k; this.to.lat = clamp(this.to.lat + (g[1] - this.cur.lat) * k, -78, 80); } }
    this.to.dist = d; this.to.tilt = this.own ? Math.min(this.to.tilt, this.maxTilt()) : this.lean(d); if (d > 3) { this.own = false; this.to.heading = Math.round(this.to.heading / 360) * 360; }
  }
  fly({ elevation = 0, ...v }: Partial<View> & { elevation?: number }, dur = 2, arrive?: () => void) {
    this.board(null);
    this.orbit = false;
    this.elevation = elevation; const a = { ...this.cur }, b = { ...this.to, tilt: this.lean(v.dist ?? this.to.dist), heading: 0, ...v }; b.lon = nearestAngle(b.lon, a.lon); b.heading = nearestAngle(b.heading, a.heading); this.drift = false; this.own = v.tilt != null; this.vx = this.vy = 0;
    if (this.calm || dur <= 0) { this.flight = null; this.released = null; this.lift = elevation; this.cur = { ...b }; this.to = { ...b }; this.place(); arrive?.(); return; }
    this.flight = { a, b, t: 0, dur, lift: this.lift, arrive }; this.to = { ...b };
  }
  /** follow a moving ship; null steps off and keeps the place */
  board(at: Ride['at'] | null) {
    if (!at) {
      if (this.ride) {
        this.released = this.ride.t === 1 && !this.calm ? this.ride.at : null;
        this.ride = null;
        this.elevation = 0;
        this.cur.heading = nearestAngle(this.cur.heading, 0);
        this.to = { ...this.cur, dist: 1.16, tilt: this.lean(1.16), heading: 0 };
        this.own = false;
      }
      return;
    }
    this.flight = null;
    this.released = null;
    this.orbit = false;
    this.ride = {
      at, yaw: -1.02, pitch: .157, r: this.cam.aspect < .85 ? .0032 : .00235,
      t: this.calm ? 1 : 0, start: { ...this.cur }, lift: this.lift,
      heading: this.cur.heading, lon: this.cur.lon
    };
  }
  update(dt: number) {
    this.idle += dt; if (this.ride && this.chase(dt)) return;
    if (!this.pullingAway) this.released = null;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.dur);
      // The clock is already back at its cruising speed. Stay with the
      // ship until the lifting camera can see a stretch of coastline.
      if (this.released) {
        const ship = this.released();
        if (ship) {
          f.a.lon = nearestAngle(Math.atan2(ship.p.x, ship.p.z) / D, f.a.lon);
          f.a.lat = Math.asin(clamp(ship.p.y / ship.p.length(), -1, 1)) / D;
        }
        if (!ship || f.t >= .25) this.released = null;
      }
      const e = ease(f.t), span = Math.min(1, Math.hypot(f.b.lon - f.a.lon, f.b.lat - f.a.lat) / 90), L = (x: number, y: number) => x + (y - x) * e;
      // Near the water, gain altitude before panning across continents.
      // Reverse the order when flying into a destination port.
      const crossing = f.a.dist < 1.04 && f.b.dist < 1.04 && span > .02;
      const pan = crossing ? ease(clamp((f.t - .28) / .44, 0, 1))
        : f.a.dist < 1.04 && f.b.dist > 2 ? ease(Math.max(0, (f.t - .38) / .62))
        : f.a.dist > 2 && f.b.dist < 1.04 ? ease(Math.min(1, f.t / .62)) : e;
      const rise = crossing ? ease(Math.min(1, Math.min(f.t, 1-f.t) / .47)) : 0;
      const range = Math.exp(L(Math.log(f.a.dist - 1), Math.log(f.b.dist - 1)));
      this.lift = L(f.lift, this.elevation);
      this.cur = {
        lon: f.a.lon + (f.b.lon - f.a.lon) * pan, lat: f.a.lat + (f.b.lat - f.a.lat) * pan,
        tilt: L(f.a.tilt, f.b.tilt) * (1 - .95 * rise), heading: L(f.a.heading, f.b.heading),
        dist: 1 + (crossing ? range * ((.7 + 1.6*span) / range) ** rise : range + Math.sin(Math.PI * e) * span * .55)
      };
      if (f.t >= 1) { this.flight = null; this.place(); f.arrive?.(); return; }
    } else {
      if (!this.pts.size && (Math.abs(this.vx) > 0.2 || Math.abs(this.vy) > 0.2)) { this.pan(this.vx, this.vy); const q = Math.exp(-dt * 5); this.vx *= q; this.vy *= q; }
      if (!this.calm) { if (this.drift) this.to.lon += dt * 0.9; this.to.heading += this.spin * dt; }
      const k = 1 - Math.exp(-dt * (this.idle < 0.3 ? 14 : 5)); this.lift += (this.elevation - this.lift) * k; for (const p of ['lon', 'lat', 'dist', 'tilt', 'heading'] as const) this.cur[p] += (this.to[p] - this.cur[p]) * k;
    }
    this.place();
  }
  /** Approach the moving target in the same geographic frame as the globe.
   * Aim at the deck only after centring the ship. Keeping a local north and
   * heading throughout avoids the roll singularity of a vertical look-at. */
  private chase(dt: number) {
    const r = this.ride!, s = r.at();
    if (!s) { this.board(null); return false; }
    r.t = Math.min(1, r.t + dt / 2.6);
    const n = this.g.copy(s.p).normalize();
    const east = this.k.set(n.z, 0, -n.x).normalize(), north = this.n.crossVectors(n, east);
    r.lon = nearestAngle(Math.atan2(n.x, n.z) / D, r.lon);
    r.heading = nearestAngle((Math.atan2(s.d.dot(east), s.d.dot(north)) - r.yaw) / D, r.heading);
    const rise = s.p.length() - 1, aim = rise + r.r * .06;
    const vertical = Math.max(.00046, rise + r.r * Math.sin(r.pitch)) - aim;
    const horizontal = r.r * Math.cos(r.pitch);
    const lat = Math.asin(clamp(n.y, -1, 1)) / D;
    const a = r.start, t = ease(r.t), pan = ease(Math.min(1, r.t / .58));
    const distance = Math.hypot(vertical, horizontal);
    const arc = Math.min(1, Math.hypot(r.lon - a.lon, lat - a.lat) / 90);
    this.lift = r.lift + (aim - r.lift) * t;
    this.cur.lon = a.lon + (r.lon - a.lon) * pan;
    this.cur.lat = a.lat + (lat - a.lat) * pan;
    this.cur.heading = a.heading + (r.heading - a.heading) * t;
    this.cur.tilt = a.tilt + (Math.atan2(horizontal, vertical) - a.tilt) * t;
    this.cur.dist = 1 + (a.dist - 1) ** (1 - t) * distance ** t + Math.sin(Math.PI * pan) * arc * .5;
    this.place();
    return true;
  }
  private lens() { const h = this.cam.position.length() - 1; this.cam.near = clamp(h * 0.25, 0.0002, 0.5); this.cam.far = 16; this.cam.updateProjectionMatrix(); }
  private k = new Vector3(); private g = new Vector3(); private n = new Vector3(); private u = new Vector3();
  private place() {
    const v = this.cur, a = [0, 0, 0]; toXYZ(v.lon, v.lat, a); this.g.set(a[0], a[1], a[2]);
    toXYZ(v.lon, v.lat + 90, a); this.n.set(a[0], a[1], a[2]).applyAxisAngle(this.g, -v.heading * D);
    const alt = v.dist - 1, back = this.u.copy(this.g).multiplyScalar(Math.cos(v.tilt)).addScaledVector(this.n, -Math.sin(v.tilt));
    this.g.multiplyScalar(1 + this.lift); this.cam.position.copy(this.g).addScaledVector(back, alt); this.cam.up.copy(this.n).multiplyScalar(Math.cos(v.tilt)).addScaledVector(this.g, Math.sin(v.tilt)); this.cam.lookAt(this.g); this.lens();
  }
}

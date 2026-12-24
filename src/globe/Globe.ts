import { Color, PerspectiveCamera, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { toXYZ, type World } from '../sim/data';
import type { AreaDetail, Snapshot, Voyage } from '../sim/engine';
import { Controller } from './controller';
import { Earth } from './earth';
import { Arcs, Lanes } from './ribbons';
import { Vessels } from './vessels';

export type Layer = 'none' | 'output' | 'prices' | 'stocks';
export type Pick = { kind: 'area'; area: number; iso: string; name: string } | { kind: 'ship'; id: number } | { kind: 'passage'; passage: number } | { kind: 'port'; port: number } | null;
interface Label { el: HTMLElement; p: Vector3; prio: number; kind: 'passage' | 'land' | 'port'; min: number; w: number }
const LOSS = new Color('#c93a78'), GAIN = new Color('#2a9d8c'), NONE = { c: new Color(0), a: 0 };
const MAJOR = ['suez', 'panama', 'hormuz', 'malacca', 'mandeb', 'gibraltar', 'good_hope', 'taiwan', 'bosporus'];

export class Globe {
  private gl: WebGLRenderer; private scene = new Scene(); private cam = new PerspectiveCamera(32, 1, 0.01, 20); ctl: Controller; private earth = new Earth(); private lanes: Lanes; private arcs: Arcs; ships: Vessels;
  private res = new Vector2(); private camPos = new Vector3(); private last = performance.now(); private raf = 0; private labels: Label[] = []; private countries: [string, string, number, number, number][] = []; private dirty = true; private lastCam = new Vector3(); private labelClock = 0;
  day = 0; private target = 0; private rate = 0; private dpr = Math.min(devicePixelRatio, 2); private slow = 0; private fast = 0; fps = 60; private inset = { l: 0, r: 0, t: 0, b: 0 }; private selShip = -1;
  onPick: (p: Pick) => void = () => {}; onHover: (p: Pick, x: number, y: number) => void = () => {};
  constructor(readonly canvas: HTMLCanvasElement, readonly root: HTMLElement, readonly w: World, n: number, calm: boolean) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.gl.setClearColor(0x050f16);
    this.lanes = new Lanes(w, this.res, this.camPos); this.arcs = new Arcs(this.res); this.ships = new Vessels(w, this.res, this.camPos, n);
    this.scene.add(this.earth.group, this.lanes.mesh, this.ships.mesh, this.arcs.mesh); this.ctl = new Controller(this.cam, canvas, calm);
    this.ctl.onTap = (x, y) => this.onPick(this.pick(x, y)); this.ctl.onHover = (x, y) => this.hover(x, y);
    canvas.addEventListener('pointerleave', () => { this.setHover(255); this.onHover(null, 0, 0); });
    new ResizeObserver(() => this.resize()).observe(canvas); this.resize(); this.makeLabels();
  }
  async load(base: string, hi: boolean) { await this.earth.load(base, hi && this.gl.capabilities.maxTextureSize >= 8192, this.gl, (iso) => this.w.areaOf[iso] ?? this.w.R - 1, (l) => { this.countries = l; this.landLabels(); }); }
  start() { this.last = performance.now(); const f = () => { this.raf = requestAnimationFrame(f); this.frame(); }; f(); }
  dispose() { cancelAnimationFrame(this.raf); this.gl.dispose(); }
  setInset(l: number, r: number, t: number, b: number) { this.inset = { l, r, t, b }; this.resize(); }
  private resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1; this.gl.setPixelRatio(this.dpr); this.gl.setSize(w, h, false); this.res.set(w, h); this.cam.aspect = w / h;
    // narrow windows need a wider lens so the globe still fits
    const { l, r, t, b } = this.inset, free = Math.max(0.36, Math.min(w - l - r, h - t - b) / h); this.cam.fov = free < 0.86 ? (2 * Math.atan((Math.tan((16 * Math.PI) / 180) * 0.86) / free) * 180) / Math.PI : 32;
    this.cam.setViewOffset(w, h, (r - l) / 2, (b - t) / 2, w, h); this.dirty = true;
  }
  // --- data
  clock(day: number, rate: number) { this.target = day; this.rate = rate; if (Math.abs(day - this.day) > 3) this.day = day; }
  setVoyages(v: Voyage[]) { this.ships.set(v); }
  setBase(b: Float32Array) { this.lanes.setBase(b); }
  setEdges(e: Float32Array, jump = false) { this.lanes.set(e, jump); }
  /** Colours countries on a scale that adapts to the size of the shock; returns the value at full colour. */
  paint(layer: Layer, s: Snapshot): number {
    const val = (i: number) => (layer === 'output' ? s.gdp[i] - 1 : layer === 'prices' ? 1 - s.cpi[i] : Math.min(0, s.cover[i] - 1)); let top = 0;
    for (let i = 0; i < this.w.R - 1; i++) if (this.w.areas[i].pop > 3e6) top = Math.max(top, Math.abs(val(i))); const span = layer === 'stocks' ? 1 : [0.005, 0.01, 0.02, 0.05, 0.1, 0.2].find((x) => x >= top * 0.8) ?? 0.4;
    const f = (i: number) => {
      if (layer === 'none' || i >= this.w.R) return NONE;
      const v = val(i) / span, m = Math.min(1, Math.abs(v)); return { c: v < 0 ? LOSS : GAIN, a: m < 0.02 ? 0 : 0.68 * Math.pow(m, 0.8) };
    }; this.earth.setColors(f);
    for (const l of this.labels) if (l.kind === 'passage') { const p = +l.el.dataset.p!; l.el.classList.toggle('hot', s.severity[p] > 0.02); }
    return span;
  }
  select(area: number | null, detail?: AreaDetail) {
    this.earth.mat.uniforms.uSel.value = area ?? 255; if (area == null || !detail) { this.arcs.set([], () => []); return; }
    const at = (i: number): [number, number] => [this.w.areas[i].lon, this.w.areas[i].lat], sum = new Map<string, { a: number; k: 0 | 1; v: number; b: number }>();
    for (const x of detail.suppliers) { const k = 's' + x.area, o = sum.get(k) ?? { a: x.area, k: 0 as const, v: 0, b: 0 }; o.v += x.usdBn; o.b += x.usdBn * Math.max(x.blocked, 1 - Math.min(1, x.now)); sum.set(k, o); }
    for (const x of detail.customers) { const k = 'c' + x.area, o = sum.get(k) ?? { a: x.area, k: 1 as const, v: 0, b: 0 }; o.v += x.usdBn; o.b += x.usdBn * (1 - Math.min(1, x.now)); sum.set(k, o); }
    const l = [...sum.values()].filter((x) => x.a !== area && x.a < this.w.R - 1).sort((x, y) => y.v - x.v).slice(0, 26), m = l[0]?.v || 1;
    this.arcs.set(l.map((x) => ({ a: x.k ? at(area) : at(x.a), b: x.k ? at(x.a) : at(area), width: 0.9 + 3.4 * Math.sqrt(x.v / m), kind: x.k, blocked: x.b / x.v })), (lo, la) => toXYZ(lo, la, [0, 0, 0]) as number[]);
  }
  selectShip(id: number) { this.selShip = id; this.ships.mat.uniforms.uSel.value = id; }
  setFilter(f: number) { this.ships.filter = f; }
  // --- picking
  private ground(x: number, y: number): [number, number] | null {
    const r = this.canvas.getBoundingClientRect(), v = new Vector3(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, 0.5).unproject(this.cam).sub(this.cam.position).normalize(), o = this.cam.position, b = o.dot(v), c = o.dot(o) - 1, d = b * b - c; if (d < 0) return null;
    const p = o.clone().addScaledVector(v, -b - Math.sqrt(d)); return [(Math.atan2(p.x, p.z) * 180) / Math.PI, (Math.asin(p.y) * 180) / Math.PI];
  }
  private shipAt(x: number, y: number) {
    const r = this.canvas.getBoundingClientRect(), v = new Vector3(), { pos } = this.ships; let best = -1, bd = 11; const c = this.camPos;
    for (let k = 0; k < this.ships.tracks.length; k++) {
      if (!this.ships.tracks[k] || this.ships.tracks[k].cum.length < 2) continue; v.set(pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]); if (v.dot(c) < 1.02) continue;
      v.project(this.cam); const d = Math.hypot(((v.x + 1) / 2) * r.width - (x - r.left), ((1 - v.y) / 2) * r.height - (y - r.top)); if (d < bd) { bd = d; best = k; }
    } return best;
  }
  private pick(x: number, y: number): Pick {
    const g = this.ground(x, y); if (!g) return null; const id = this.earth.pick(...g), far = this.ctl.cur.dist > 2.6; const s = id && far ? -1 : this.shipAt(x, y); if (s >= 0 && (!id || !far)) return { kind: 'ship', id: s };
    if (id) { const c = this.countries[id - 1]; return { kind: 'area', area: this.w.areaOf[c[0]] ?? this.w.R - 1, iso: c[0], name: c[1] }; } return null;
  }
  private setHover(a: number) { this.earth.mat.uniforms.uHover.value = a; }
  private hover(x: number, y: number) { const p = this.pick(x, y); this.setHover(p?.kind === 'area' ? p.area : 255); this.canvas.style.cursor = p ? 'pointer' : 'grab'; this.onHover(p, x, y); }
  // --- labels
  private add(text: string, lon: number, lat: number, kind: Label['kind'], prio: number, min: number, el = document.createElement('span')) {
    el.className = `lb ${kind}`; el.textContent = text; this.root.append(el); const p = toXYZ(lon, lat, [0, 0, 0]); this.labels.push({ el, p: new Vector3(p[0], p[1], p[2]).multiplyScalar(1.002), prio, kind, min, w: text.length * 6.2 + 16 }); return el;
  }
  private makeLabels() {
    this.w.net.passages.forEach((p, i) => {
      const b = document.createElement('button'), m = MAJOR.indexOf(p.id); this.add(p.name, p.lon, p.lat, 'passage', m >= 0 ? 100 - m : 40, m >= 0 ? 9 : 2.1, b); b.dataset.p = String(i); b.type = 'button'; b.addEventListener('click', () => this.onPick({ kind: 'passage', passage: i }));
      b.addEventListener('wheel', (e) => this.canvas.dispatchEvent(new WheelEvent('wheel', e)), { passive: true });
    });
    for (const g of [...this.w.gateways].sort((a, b) => b.calls - a.calls).slice(0, 110)) {
      const b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => this.onPick({ kind: 'port', port: this.w.gateways.indexOf(g) })); this.add(g.name, g.lon, g.lat, 'port', 10 + Math.log(g.calls), g.calls > 60000 ? 1.75 : 1.45, b);
      b.addEventListener('wheel', (e) => this.canvas.dispatchEvent(new WheelEvent('wheel', e)), { passive: true });
    }
  }
  private landLabels() { for (const [, n, lon, lat, rank] of this.countries) if (rank <= 5) this.add(n, lon, lat, 'land', 30 - rank * 2, rank <= 2 ? 3.6 : rank <= 3 ? 2.1 : 1.6); this.dirty = true; }
  private placeLabels() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = new Vector3(), dist = this.ctl.cur.dist, used: [number, number, number, number][] = [], { l, r, t, b } = this.inset;
    for (const L of [...this.labels].sort((a, c) => c.prio + (c.el.classList.contains('hot') ? 200 : 0) - a.prio - (a.el.classList.contains('hot') ? 200 : 0))) {
      let on = dist < L.min || L.el.classList.contains('hot'); if (on) { v.copy(L.p); on = v.dot(this.camPos) > 1 + 0.12 * (dist - 1) * 0.6; }
      if (on) {
        v.project(this.cam); const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h, flip = L.kind !== 'land' && x + L.w > w - r, off = L.kind === 'land' ? -L.w / 2 : flip ? -L.w : 0, box: [number, number, number, number] = [x + off, y - 10, x + off + L.w, y + 10];
        L.el.classList.toggle('flip', flip); on = x + Math.min(off, 0) > l + 4 && x < w - r - 8 && box[2] < w - r && y > Math.max(t, 58) + 8 && y < h - b - 74 && !used.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]); if (on) { used.push(box); L.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; }
      } L.el.classList.toggle('on', on); if (L.el instanceof HTMLButtonElement) L.el.tabIndex = on ? 0 : -1;
    }
  }
  // --- loop
  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw); this.last = now; this.fps += (1 / Math.max(raw, 1e-3) - this.fps) * 0.05;
    // drop resolution when frames run long, restore it when there is headroom
    if (raw > 0.024 && raw < 0.5) { this.fast = 0; if (++this.slow > 45 && this.dpr > 0.8) { this.dpr = Math.max(0.8, this.dpr * 0.85); this.slow = 0; this.resize(); } } else { this.slow = Math.max(0, this.slow - 2); if (raw < 0.0175 && ++this.fast > 600 && this.dpr < Math.min(devicePixelRatio, 2)) { this.dpr = Math.min(devicePixelRatio, 2, this.dpr * 1.12); this.fast = 0; this.resize(); } }
    if (this.rate > 0) { this.day += this.rate * dt; this.target += this.rate * dt; const e = this.target - this.day; this.day += e * Math.min(1, dt * 3); }
    this.ctl.update(dt); this.camPos.copy(this.cam.position); this.cam.updateMatrixWorld(); const alt = this.ctl.cur.dist - 1, u = this.earth.mat.uniforms; u.uCam.value.copy(this.camPos); u.uAlt.value = alt;
    const s = toXYZ(this.ctl.cur.lon - 58, 14, [0, 0, 0]); (u.uSun.value as Vector3).set(s[0], s[1], s[2]);
    this.earth.update(dt); this.lanes.update(dt, alt); this.arcs.update(dt, now / 1000); this.ships.update(this.day, now / 1000);
    const m = this.ships.mat.uniforms; m.uAlt.value = alt; m.uPx.value = (2 * Math.tan((this.cam.fov * Math.PI) / 360)) / this.canvas.clientHeight; this.lanes.mat.uniforms.uDim.value += ((this.selArcs() ? 0.45 : 1) - this.lanes.mat.uniforms.uDim.value) * Math.min(1, dt * 4);
    this.gl.render(this.scene, this.cam); this.labelClock += dt;
    if (this.dirty || (this.lastCam.distanceToSquared(this.camPos) > 1e-9 && this.labelClock > 0)) { this.placeLabels(); this.lastCam.copy(this.camPos); this.dirty = false; this.labelClock = 0; }
    void this.selShip;
  }
  private selArcs() { return this.arcs.mat.uniforms.uFade.value > 0.3; }
  stats() { return { fps: this.fps, dpr: this.dpr, calls: this.gl.info.render.calls, tris: this.gl.info.render.triangles }; }
}

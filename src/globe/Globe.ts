import { Color, PerspectiveCamera, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { toXYZ, type World } from '../sim/data';
import type { AreaDetail, Snapshot, Voyage } from '../sim/engine';
import { BAY, bayX } from './cargo';
import { Controller } from './controller';
import { Harbours } from './harbours';
import { Heavens } from './heavens';
import { Markers } from './markers';
import { Planet, type Country } from './planet';
import { Post } from './post';
import { Solids } from './solids';
import { Arcs, Courses, Lanes } from './ribbons';
import type { Detour } from './detour';
import { Vessels } from './vessels';

export type Layer = 'none' | 'output' | 'prices' | 'stocks';
export type Pick = { kind: 'area'; area: number; iso: string; name: string } | { kind: 'ship'; id: number } | { kind: 'passage'; passage: number } | { kind: 'port'; port: number } | null;
interface Label { el: HTMLElement; p: Vector3; prio: number; kind: 'passage' | 'land' | 'port'; min: number; w: number; hot: boolean }
export type Tool = 'passage' | 'port' | 'blockade' | 'lockdown' | 'tariff';
export interface Target { kind: 'passage' | 'port' | 'area'; i: number; name: string; x: number; y: number }
const LOSS = new Color('#ff2f7d'), GAIN = new Color('#19c9b0'), NONE = { c: new Color(0), a: 0, h: 0 };
const MAJOR = ['suez', 'panama', 'hormuz', 'malacca', 'mandeb', 'gibraltar', 'good_hope', 'taiwan', 'bosporus'];

/** Leave room for HDR, multisampling and bloom before measuring the first frames. */
export function initialScale(width: number, height: number, device: number, hi: boolean) {
  const budget = hi ? 2_025_000 : 1_350_000;
  return Math.min(device, hi ? 2 : 1.5, Math.max(0.6, Math.sqrt(budget / (width * height))));
}

export class Globe {
  private gl: WebGLRenderer; private scene = new Scene(); private cam = new PerspectiveCamera(32, 1, 0.01, 20); ctl: Controller; planet: Planet; private solids: Solids; marks: Markers; ports: Harbours; private heavens: Heavens; private post: Post; private lanes: Lanes; private arcs: Arcs; private policy: Arcs; private route: Arcs; ships: Vessels;
  private res = new Vector2(); private camPos = new Vector3(); private last = performance.now(); private raf = 0; private labels: Label[] = []; private countries: Country[] = []; private dirty = true; private lastCam = new Vector3(); private labelClock = 0;
  day = 0; private target = 0; private rate = 0; private dpr = Math.min(devicePixelRatio, 2); private slow = 0; private fast = 0; fps = 60; private mean = 1 / 60; private inset = { l: 0, r: 0, t: 0, b: 0 }; private selShip = -1;
  readonly overlays = new Set<() => void>();
  readonly dialBounds: [number, number, number, number][] = [];
  private courses: Courses;
  private moment: { day: number; speed: number } | null = null;
  /** A case is a short excerpt from the worker, not a second live clock.
   * Never extrapolate beyond the next unobserved fleet update. */
  momentAt(day: number | null, speed = 0) {
    this.moment = day == null ? null : { day, speed: this.ctl.calm ? 0 : speed };
    this.day = day ?? this.live;
    this.dirty = true;
  }
  labelsOn = true; private replayDay: number | null = null; private routeOf: unknown = null; private armed = false; private leaning = 0;
  onPick: (p: Pick) => void = () => {}; onHover: (p: Pick, x: number, y: number) => void = () => {};
  constructor(readonly canvas: HTMLCanvasElement, readonly root: HTMLElement, readonly w: World, n: number, calm: boolean, readonly hi: boolean) {
    this.gl = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); this.gl.setClearColor(0x000000); this.gl.info.autoReset = true; this.planet = new Planet(hi); this.post = new Post(this.gl, hi ? 4 : 2, hi ? 6 : 5); this.solids = new Solids(this.planet.u); this.marks = new Markers(w, this.planet.u); if (!hi) this.dpr = Math.min(this.dpr, 1.5);
    this.lanes = new Lanes(w, this.res, this.camPos); this.arcs = new Arcs(this.res); this.policy = new Arcs(this.res); this.route = new Arcs(this.res); this.ships = new Vessels(w, this.res, this.camPos, n, this.planet.u);
    const gate = this.marks.gates[w.net.passages.findIndex(p => p.id === 'suez')];
    this.courses = new Courses(this.res, this.camPos, gate ? toXYZ(gate.lon, gate.lat, [0, 0, 0]) : [0, 0, 0]);
    this.scene.add(this.courses.mesh);
    this.ports = new Harbours(w, this.planet.u, hi ? 1 : 0.6, calm); this.ships.berth = (p, k, len, a, b) => this.ports.berth(p, k, len, a, b);
    this.heavens = new Heavens(this.planet.u); this.scene.add(this.heavens.group, this.planet.group, this.ports.group, this.solids.group, this.marks.group, this.lanes.mesh, this.route.mesh, this.ships.mesh, this.ships.hulls.group, this.arcs.mesh, this.policy.mesh); this.ctl = new Controller(this.cam, canvas, calm); this.ctl.ground = (x, y) => this.ground(x, y);
    this.ctl.onTap = (x, y) => this.onPick(this.pick(x, y)); this.ctl.onHover = (x, y) => this.hover(x, y);
    canvas.addEventListener('pointerleave', () => { this.setHover(255); this.onHover(null, 0, 0); });
    new ResizeObserver(() => this.resize()).observe(canvas); this.resize(); this.makeLabels();
  }
  async load(base: string) { await Promise.all([this.solids.load(base), this.ports.load(base), this.planet.load(base, this.hi && this.gl.capabilities.maxTextureSize >= 8192, this.gl, (iso) => this.w.areaOf[iso] ?? this.w.R - 1, (l) => { this.countries = l; this.landLabels(); })]); }
  start() {
    if (this.raf || document.hidden) return;
    this.last = performance.now();
    const f = () => { this.raf = requestAnimationFrame(f); this.frame(); };
    f();
  }
  suspend() { cancelAnimationFrame(this.raf); this.raf = 0; }
  dispose() { this.suspend(); this.gl.dispose(); }
  private desiredInset = this.inset;
  setInset(l: number, r: number, t: number, b: number) {
    this.desiredInset = { l, r, t, b };
    if (this.ctl.calm || !this.raf) {
      this.inset = this.desiredInset;
      this.resize();
    }
  }
  private fitFrame(dt: number) {
    if (this.inset === this.desiredInset) return;
    const goal = this.desiredInset, next = { ...this.inset }, step = 1 - Math.exp(-dt * 10);
    let aligned = true;
    for (const k of ['l', 'r', 't', 'b'] as const) {
      if (Math.abs(goal[k] - next[k]) > .5) aligned = false;
      next[k] += (goal[k] - next[k]) * step;
    }
    this.inset = aligned ? goal : next;
    this.resize();
  }
  private nativeRatio = 0;
  private resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    const changed = w !== this.res.x || h !== this.res.y || devicePixelRatio !== this.nativeRatio;
    if (changed) {
      this.nativeRatio = devicePixelRatio;
      this.dpr = initialScale(w, h, devicePixelRatio, this.hi);
      this.fast = this.slow = 0;
    }
    // Panel changes only move the camera. Reallocating the drawing buffers here
    // used to cause a hitch each time an inspector or a story caption changed.
    if (changed || this.gl.getPixelRatio() !== this.dpr) {
      this.gl.setDrawingBufferSize(w, h, this.dpr);
      this.post.size(this.canvas.width, this.canvas.height);
      this.res.set(w, h);
    }
    // narrow windows need a wider lens so the globe still fits
    const { l, r, t, b } = this.inset, free = Math.max(0.36, Math.min(w - l - r, h - t - b) / h); this.cam.fov = free < 0.86 ? (2 * Math.atan((Math.tan((16 * Math.PI) / 180) * 0.86) / free) * 180) / Math.PI : 32;
    this.cam.setViewOffset(w, h, (r - l) / 2, (b - t) / 2, w, h); this.dirty = true;
  }
  // --- data
  clock(day: number, rate: number) {
    this.live = day;
    if (this.moment) return;
    if (this.replayDay != null) return;
    this.target = day;
    this.rate = rate;
    // Only a running clock can interpolate a small difference.
    if (!rate || Math.abs(day - this.day) > 3) this.day = day;
  }
  private live = 0;
  /** shows an earlier day; null returns to the present */
  replay(day: number | null) { this.replayDay = day; this.ships.replay(day); if (day == null) { this.target = this.day = this.live; } else { this.day = this.target = day; this.rate = 0; } }
  setVoyages(v: Voyage[], at: number) {
    this.ships.set(v, at);
    if (this.replayDay != null) this.ships.replay(this.replayDay);
  }
  setBase(b: Float32Array) { this.lanes.setBase(b); }
  setEdges(e: Float32Array, jump = false) { this.lanes.set(e, jump); }
  /** Colours countries on a scale that adapts to the size of the shock; returns the value at full colour. */
  paint(layer: Layer, s: Snapshot): number {
    const val = (i: number) => (layer === 'output' ? s.gdp[i] - 1 : layer === 'prices' ? 1 - s.cpi[i] : Math.min(0, s.cover[i] - 1)); let top = 0;
    for (let i = 0; i < this.w.R - 1; i++) if (this.w.areas[i].pop > 3e6) top = Math.max(top, Math.abs(val(i))); const span = layer === 'stocks' ? 1 : [0.005, 0.01, 0.02, 0.05, 0.1, 0.2].find((x) => x >= top * 0.8) ?? 0.4;
    const f = (i: number) => {
      if (layer === 'none' || i >= this.w.R) return NONE;
      const v = val(i) / span, m = Math.min(1, Math.abs(v)), k = Math.pow(m, 0.8); return { c: v < 0 ? LOSS : GAIN, a: m < 0.03 ? 0 : 0.12 + 0.8 * k, h: m < 0.06 ? 0 : k };
    }; const rings = new Map(s.events.filter((e) => e.area != null && (e.kind === 'blockade' || e.kind === 'output')).map((e) => [e.area!, e.severity])); this.planet.setColors((i) => ({ ...f(i), ring: rings.has(i) ? 0.45 + 0.55 * rings.get(i)! : 0 })); this.marks.set(s.events);
    this.ports.closures(s.events.flatMap(e => e.gateway != null && e.severity >= .97 ? [e.gateway] : []));
    const at = (i: number): [number, number] => [this.w.areas[i].lon, this.w.areas[i].lat], pol = s.events.filter((e) => e.from && e.to).flatMap((e) => e.from!.flatMap((a) => e.to!.map((b) => ({ a: at(a), b: at(b), width: 3.2, kind: 0 as const, blocked: 1 })))); this.policy.set(pol, (lo, la) => toXYZ(lo, la, [0, 0, 0]) as number[]);
    for (const l of this.labels) if (l.kind === 'passage') {
      const hot = s.severity[+l.el.dataset.p!] > 0.02;
      if (hot !== l.hot) { l.el.classList.toggle('hot', hot); l.hot = hot; this.dirty = true; }
    }
    return span;
  }
  select(area: number | null, detail?: AreaDetail) {
    this.planet.u.uSel.value = area ?? 255; if (area == null || !detail) { this.arcs.set([], () => []); return; }
    const at = (i: number): [number, number] => [this.w.areas[i].lon, this.w.areas[i].lat], sum = new Map<string, { a: number; k: 0 | 1; v: number; b: number }>();
    for (const x of detail.suppliers) { const k = 's' + x.area, o = sum.get(k) ?? { a: x.area, k: 0 as const, v: 0, b: 0 }; o.v += x.usdBn; o.b += x.usdBn * Math.max(x.blocked, 1 - Math.min(1, x.now)); sum.set(k, o); }
    for (const x of detail.customers) { const k = 'c' + x.area, o = sum.get(k) ?? { a: x.area, k: 1 as const, v: 0, b: 0 }; o.v += x.usdBn; o.b += x.usdBn * (1 - Math.min(1, x.now)); sum.set(k, o); }
    const l = [...sum.values()].filter((x) => x.a !== area && x.a < this.w.R - 1).sort((x, y) => y.v - x.v).slice(0, 26), m = l[0]?.v || 1;
    this.arcs.set(l.map((x) => ({ a: x.k ? at(area) : at(x.a), b: x.k ? at(x.a) : at(area), width: 0.9 + 3.4 * Math.sqrt(x.v / m), kind: x.k, blocked: x.b / x.v })), (lo, la) => toXYZ(lo, la, [0, 0, 0]) as number[]);
  }
  selectShip(id: number) { this.selShip = id; this.ships.sel = id; this.routeOf = null; if (id < 0) this.route.set([], () => []); this.ships.mat.uniforms.uSel.value = id; }
  showDetour(detour: { track: Detour['track']; original: Float32Array; alternative?: Float32Array } | null, passage = 'suez') {
    this.lanes.mesh.visible = true;
    const gate = this.marks.gates[this.w.net.passages.findIndex(p => p.id === passage)];
    this.courses.set(detour, gate ? toXYZ(gate.lon, gate.lat, [0,0,0]) as number[] : [0,0,0]);
    this.dirty = true;
    this.ships.mat.uniforms.uFocus.value = detour ? 1 : 0;
    this.ships.mat.uniforms.uSel.value = detour?.track.v.id ?? this.selShip;
  }
  /** While tracking a voyage only the two chosen courses have a clock.
   * Never display other traffic extrapolated from an earlier checkpoint. */
  traceVoyage(day: number, km: number, other: number) {
    if (!this.moment) this.momentAt(day);
    else { this.moment.day = this.day = day; this.moment.speed = 0; }
    this.lanes.mesh.visible = false;
    this.courses.sailed(km,other);
  }
  private marker = new Vector3();
  private bow = new Vector3();
  /** Project a cargo marker in the near field. Horizon tests for map
   * pins would reject a camera this close to the vessel. */
  loadScreen(id: number, port: number | null) {
    const ships = this.ships, len = ships.rendered.get(id);
    if (!len || this.ctl.flying || (port == null && this.ctl.ride?.t !== 1)) return null;
    const point = this.marker;
    if (port == null || !this.ports.loadAnchor(port,point)) {
      const loaded = port == null ? 1 : .4;
      const forward = this.bow.fromArray(ships.dir,3*id).normalize();
      point.fromArray(ships.pos,3*id).setLength(1.00026 + (.102-.012*loaded)*1.25*len)
        .addScaledVector(forward,bayX(BAY)*len);
    }
    point.project(this.cam);
    if (Math.abs(point.z)>1 || Math.abs(point.x)>1 || Math.abs(point.y)>1) return null;
    return { x: (1+point.x)*this.res.x/2, y: (1-point.y)*this.res.y/2 };
  }
  private harbourLight: { up: Vector3; along: Vector3; sun: number } | null = null;
  private deckAngle = 4;
  /** Focus an existing 3D quay using the same bearing as its waterfront. */
  portView(port: number, angle: 'berth' | 'crane' | 'yard' | 'wide' | 'tanks', ship = -1, sun = 6) {
    const view = this.ports.frame(port, angle, this.cam.aspect < .85);
    if (!view) return;
    this.illuminate(port, view, sun);
    this.ships.alongside = ship;
    return view;
  }
  private illuminate(port: number, view: { lon: number; lat: number; heading: number }, sun: number) {
    this.dirty = true;
    const offset = this.cam.aspect < .85 ? 7 : Math.min(14, this.cam.aspect * 9.2);
    const up = new Vector3().fromArray(toXYZ(view.lon, view.lat, [0, 0, 0]));
    const along = new Vector3().fromArray(toXYZ(view.lon, view.lat + 90, [0, 0, 0]))
      .applyAxisAngle(up, -(view.heading - offset) * Math.PI / 180);
    this.harbourLight = { up, along, sun };
    this.ships.focusPort = port;
  }
  /** Frame the quay from offshore, with light behind the gantries. */
  destination(port: number | null) {
    this.dirty = true;
    this.harbourLight = null;
    this.ports.gauge();
    this.ports.handle();
    this.ships.focusPort = this.ships.alongside = -1;
    this.ships.missingClass = -1;
    this.ships.mooring = 1;
    this.ctl.orbit = false;
    if (port == null) return;
    const view = this.ports.view(port);
    if (!view) return;
    const portrait = this.cam.aspect < .85;
    const heading = (view.heading - (portrait ? 29 : 21) + 540) % 360 - 180;
    this.illuminate(port, { ...view, heading }, 1);
    return { ...view, heading, dist: portrait ? 1.0074 : 1.0066, tilt: 1.414 };
  }
  shipScreen(id: number) {
    const p = this.marker.fromArray(this.ships.pos, 3 * id);
    if (p.dot(this.camPos) < 1.02) return null;
    p.multiplyScalar(1.0014).project(this.cam);
    return { x: (1 + p.x) * this.res.x / 2, y: (1 - p.y) * this.res.y / 2 };
  }
  /** draws the course of the selected ship */
  private drawRoute() { const T = this.selShip >= 0 ? this.ships.tracks[this.selShip] : null; if (!T || T === this.routeOf) return; this.routeOf = T; const ll = (i: number): [number, number] => [(Math.atan2(T.xyz[3 * i], T.xyz[3 * i + 2]) * 180) / Math.PI, (Math.asin(Math.max(-1, Math.min(1, T.xyz[3 * i + 1]))) * 180) / Math.PI]; const l = []; for (let i = 1; i < T.cum.length; i++) l.push({ a: ll(i - 1), b: ll(i), width: 2.4, kind: 0 as const, blocked: T.v.status === 2 ? 1 : 0, lift: 0 }); this.route.set(l.slice(0, 72), (lo, la) => toXYZ(lo, la, [0, 0, 0]) as number[]); }
  // Keep the low light just off the bow when boarding. Looking around then
  // leaves the sun in place, and the same sunlight slider still sets its height.
  private deckLight = new Vector3();
  private deckShip = -1;
  ride(id: number | null, sun = 4, forward = 0) {
    if (id == null) { this.ctl.board(null); return; }
    this.deckShip = id;
    this.deckAngle = sun;
    const p = new Vector3(), d = new Vector3(), h = new Vector3();
    this.ctl.board(() => {
      const t = this.ships.tracks[id];
      if (!t || t.cum.length < 2) return null;
      p.fromArray(this.ships.pos, 3 * id).setLength(1.00027);
      h.fromArray(this.ships.dir, 3 * id);
      if (d.lengthSq() < 0.5) {
        d.copy(h);
        const angle = -(this.ctl.ride?.yaw ?? 0) - Math.min(.25, this.cam.aspect * .16);
        this.deckLight.crossVectors(d, p).normalize().multiplyScalar(Math.sin(angle)).addScaledVector(d, Math.cos(angle));
      } else {
        d.lerp(h, 0.06);
        d.addScaledVector(p, -d.dot(p) / p.lengthSq()).normalize();
        if (d.lengthSq() < 0.5) d.copy(h);
      }
      this.planet.u.uDeck.value.copy(p).normalize();
      this.planet.u.uHeading.value.copy(h);
      if (forward) p.addScaledVector(h,forward * this.ships.len*(.8+.35*(id*.61803%1)));
      return { p, d };
    });
  }
  shock(lon: number, lat: number) { if (!this.ctl.calm) this.planet.shock(lon, lat); }
  /** screen position of a place, or null when it is behind the globe */
  screen(lon: number, lat: number): { x: number; y: number } | null { const p = toXYZ(lon, lat, [0, 0, 0]), v = new Vector3(p[0], p[1], p[2]); if (v.dot(this.camPos) < 1.02) return null; v.project(this.cam); return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight }; }
  /** what an event tool would hit at this point of the screen */
  hit(tool: Tool, x: number, y: number): Target | null {
    const near = (l: { lon: number; lat: number; name: string }[], kind: 'passage' | 'port', max: number): Target | null => { let b: Target | null = null, bd = max; l.forEach((p, i) => { const s = this.screen(p.lon, p.lat); if (!s) return; const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; b = { kind, i, name: p.name, ...s }; } }); return b; };
    if (tool === 'passage') return near(this.w.net.passages.map((p, i) => ({ ...this.marks.gates[i], name: p.name })), 'passage', 130); if (tool === 'port') return near(this.w.gateways, 'port', 70);
    const g = this.ground(x, y), id = g ? this.planet.pick(...g) : 0; if (!id) return null; const a = this.w.areaOf[this.countries[id - 1][0]]; if (a == null || a >= this.w.R - 1) return null; const s = this.screen(this.w.areas[a].lon, this.w.areas[a].lat); return { kind: 'area', i: a, name: this.w.areas[a].name, x: s?.x ?? x, y: s?.y ?? y };
  }
  aim(t: Target | null, armed: boolean) { this.armed = armed; this.setHover(t?.kind === 'area' ? t.i : 255); this.canvas.style.cursor = armed ? 'crosshair' : 'grab'; }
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
    if (this.ships.rendered.size && this.camPos.length() < 1.16) {
      const r = this.canvas.getBoundingClientRect();
      const direction = new Vector3((x-r.left) * 2 / r.width - 1, 1 - (y-r.top) * 2 / r.height, .5)
        .unproject(this.cam).sub(this.camPos).normalize();
      const id = this.ships.pickHull(this.camPos, direction);
      if (id >= 0) return { kind: 'ship', id };
    }
    const g = this.ground(x, y); if (!g) return null; if (this.ctl.ride) { const q = this.shipAt(x, y); return q >= 0 ? { kind: 'ship', id: q } : null; } const id = this.planet.pick(...g), far = this.ctl.cur.dist > 2.6; const s = id && far ? -1 : this.shipAt(x, y); if (s >= 0 && (!id || !far)) return { kind: 'ship', id: s };
    if (id) { if (id > this.countries.length) return null; const c = this.countries[id - 1]; return { kind: 'area', area: this.w.areaOf[c[0]] ?? this.w.R - 1, iso: c[0], name: c[1] }; } return null;
  }
  private setHover(a: number) { this.planet.u.uHover.value = a; }
  private hover(x: number, y: number) { if (this.armed) return; const p = this.pick(x, y); this.setHover(p?.kind === 'area' ? p.area : 255); this.canvas.style.cursor = p ? 'pointer' : 'grab'; this.onHover(p, x, y); }
  // --- labels
  private add(text: string, lon: number, lat: number, kind: Label['kind'], prio: number, min: number, el = document.createElement('span')) {
    el.className = `lb ${kind}`; el.textContent = text; this.root.append(el); const p = toXYZ(lon, lat, [0, 0, 0]); this.labels.push({ el, p: new Vector3(p[0], p[1], p[2]).multiplyScalar(1.002), prio, kind, min, w: text.length * 6.2 + 16, hot: false }); return el;
  }
  private makeLabels() {
    this.w.net.passages.forEach((p, i) => {
      const b = document.createElement('button'), m = MAJOR.indexOf(p.id); this.add(p.name, this.marks.gates[i].lon, this.marks.gates[i].lat, 'passage', m >= 0 ? 100 - m : 40, m >= 0 ? 9 : 2.1, b); b.dataset.p = String(i); b.type = 'button'; b.addEventListener('click', () => this.onPick({ kind: 'passage', passage: i }));
      b.addEventListener('wheel', (e) => this.canvas.dispatchEvent(new WheelEvent('wheel', e)), { passive: true });
    });
    for (const g of [...this.w.gateways].sort((a, b) => b.calls - a.calls).slice(0, 110)) {
      const b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => this.onPick({ kind: 'port', port: this.w.gateways.indexOf(g) })); this.add(g.name, g.lon, g.lat, 'port', 10 + Math.log(g.calls), g.calls > 60000 ? 1.75 : 1.45, b);
      b.addEventListener('wheel', (e) => this.canvas.dispatchEvent(new WheelEvent('wheel', e)), { passive: true });
    }
  }
  private landLabels() { for (const [, n, lon, lat, rank] of this.countries) if (rank <= 5) this.add(n, lon, lat, 'land', 30 - rank * 2, rank <= 2 ? 3.6 : rank <= 3 ? 2.1 : 1.6); this.dirty = true; }
  private placeLabels() {
    const { x: w, y: h } = this.res, v = new Vector3(), dist = this.ctl.cur.dist, used = this.dialBounds.slice(), { l, r, t, b } = this.inset;
    if (this.dirty) this.labels.sort((a, c) => Number(c.hot) - Number(a.hot) || c.prio - a.prio);
    for (const L of this.labels) {
      const focus = this.courses.mesh.visible;
      const relevant = !this.harbourLight && (!focus || (L.kind === 'passage' && ['suez', 'good_hope'].includes(this.w.net.passages[+L.el.dataset.p!].id)));
      let on = relevant && this.labelsOn && !this.ctl.ride && (dist < L.min || L.hot); if (on) { v.copy(L.p); on = v.dot(this.camPos) > 1 + 0.12 * (dist - 1) * 0.6; }
      if (on) {
        v.project(this.cam); const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h, flip = L.kind !== 'land' && x + L.w > w - r, off = L.kind === 'land' ? -L.w / 2 : flip ? -L.w : 0, box: [number, number, number, number] = [x + off, y - 10, x + off + L.w, y + 10];
        L.el.classList.toggle('flip', flip); on = x + Math.min(off, 0) > l + 4 && x < w - r - 8 && box[2] < w - r && y > Math.max(t, 64) + 8 && y < h - b - 20 && !used.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]); if (on) { used.push(box); L.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; }
      } L.el.classList.toggle('on', on); if (L.el instanceof HTMLButtonElement && L.el.tabIndex !== (on ? 0 : -1)) L.el.tabIndex = on ? 0 : -1;
    }
  }
  // --- loop
  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw); this.last = now; this.mean += (Math.min(raw, 2) - this.mean) * 0.08; this.fps = 1 / this.mean;
    // drop resolution when frames run long, restore it when there is headroom
    this.fitFrame(dt);
    // Spare frames in orbit do not predict the cost of water at deck
    // level. Keep the initial pixel budget throughout an interactive case.
    const ceiling = this.moment || this.ctl.ride
      ? initialScale(this.res.x,this.res.y,devicePixelRatio,this.hi)
      : Math.min(devicePixelRatio, this.hi ? 2 : 1.5);
    if (this.dpr > ceiling) {
      this.fast = this.slow = 0;
      this.dpr = ceiling;
      this.resize();
    } else if (raw > 0.024 && raw < 1.5) {
      this.fast = 0;
      if (++this.slow > 45 && this.dpr > 0.6) { this.dpr = Math.max(0.6, this.dpr * 0.85); this.slow = 0; this.resize(); }
    } else {
      this.slow = Math.max(0, this.slow - 2);
      if (raw < 0.0175 && ++this.fast > 600 && this.dpr < ceiling) { this.dpr = Math.min(ceiling, this.dpr * 1.12); this.fast = 0; this.resize(); }
    }
    if (this.moment) this.day = Math.min(this.moment.day + .249, this.day + this.moment.speed * dt);
    else if (this.rate > 0) { this.day += this.rate * dt; this.target += this.rate * dt; const e = this.target - this.day; this.day += e * Math.min(1, dt * 3); }
    const S = this.ships, ride = !!this.ctl.ride || this.ctl.pullingAway;
    S.aboard = ride;
    S.sel = ride ? this.deckShip : this.selShip;
    if (S.mooring<1 && !this.ctl.flying && !ride) S.mooring=Math.min(1,S.mooring+dt/3.3);
    S.update(this.day, now / 1000);
    this.ctl.update(Math.min(0.25, raw));
    this.camPos.copy(this.cam.position);
    this.cam.updateMatrixWorld();
    const alt = this.cam.position.length() - 1, u = this.planet.u;
    // the sun hangs off to one side, so relief always throws shade and the night side stays in view
    const light = (this.sun - 0.5) * 240, deck: Vector3 = u.uDeck.value;
    if (this.ctl.ride || this.ctl.pullingAway) {
      const angle = (this.deckAngle + light) * Math.PI / 180;
      this.sunTo.copy(this.deckLight).addScaledVector(deck, -this.deckLight.dot(deck))
        .normalize().multiplyScalar(Math.cos(angle)).addScaledVector(deck, Math.sin(angle));
    } else if (this.harbourLight && alt < .17) {
      const { up, along, sun } = this.harbourLight, angle = (sun + light) * Math.PI / 180;
      deck.set(0, 0, 0);
      this.sunTo.copy(along).multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
    } else {
      deck.set(0, 0, 0);
      const s = toXYZ(this.ctl.cur.lon - 52 + light, 16, [0, 0, 0]);
      this.sunTo.set(s[0], s[1], s[2]);
    }
    (u.uSun.value as Vector3).lerp(this.sunTo, Math.min(1, dt * (ride ? 6 : 3))).normalize();
    this.leaning += ((ride ? 1 : Math.max(0, Math.min(1, (0.62 - alt) / 0.22))) - this.leaning) * Math.min(1, dt * 5); S.model = this.leaning; const px = (2 * Math.tan((this.cam.fov * Math.PI) / 360)) / this.canvas.clientHeight; S.len = Math.max(0.0011, alt * px * (alt > 0.12 ? 24 : 24 + (0.12 - alt) * 160)); if (ride) S.len = Math.min(S.len, 0.0024);
    this.planet.update(dt, this.cam, this.ctl.cur.lon, this.ctl.cur.lat, alt); this.heavens.update(alt); S.mat.uniforms.uT.value = (now / 1000) % 2000; this.ports.update(dt, this.camPos, alt, S.len, this.ctl.cur); this.ports.operate(S.unloading, S.fittings); this.marks.update(dt); this.lanes.update(dt, alt); this.arcs.update(dt, now / 1000); this.policy.update(dt, now / 1000); this.drawRoute(); this.route.update(dt, now / 1000); this.route.mesh.visible = !ride; this.lanes.mesh.visible = !ride && !this.harbourLight;
    if (this.courses.mesh.visible) this.courses.update(dt, this.ctl.calm);
    const m = S.mat.uniforms; m.uAlt.value = alt; m.uPx.value = px; m.uModel.value = S.model; m.uLen.value = S.len; this.lanes.mat.uniforms.uDim.value += ((ride ? 0.25 : this.courses.mesh.visible ? 0.13 : this.selArcs() ? 0.45 : 1) - this.lanes.mat.uniforms.uDim.value) * Math.min(1, dt * 4);
    this.info = this.post.render(this.scene, this.cam, now / 1000); this.labelClock += dt;
    const previousDials = this.dialBounds.length;
    this.dialBounds.length = 0;
    for (const draw of this.overlays) draw();
    if (previousDials !== this.dialBounds.length) this.dirty = true;
    if (this.dirty || (this.lastCam.distanceToSquared(this.camPos) > 1e-9 && this.labelClock > 0)) { this.placeLabels(); this.lastCam.copy(this.camPos); this.dirty = false; this.labelClock = 0; }
  }
  sun = 0.5; private sunTo = new Vector3(); private info = { calls: 0, tris: 0 };
  private selArcs() { return this.arcs.mat.uniforms.uFade.value > 0.3; }
  stats() { return { fps: this.fps, dpr: this.dpr, calls: this.info.calls, tris: this.info.tris, alt: this.cam.position.length() - 1, tiles: this.planet.tiles.count }; }
}

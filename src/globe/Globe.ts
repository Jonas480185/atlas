import { Color, PerspectiveCamera, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { toXYZ, type World } from '../sim/data';
import type { AreaDetail, Snapshot, Voyage } from '../sim/engine';
import { Controller } from './controller';
import { FrameBudget } from './frame-budget';
import { Harbours } from './harbours';
import { Heavens } from './heavens';
import { Markers } from './markers';
import { Planet, type Country } from './planet';
import { Post } from './post';
import { Solids } from './solids';
import { Arcs, Courses, Lanes } from './ribbons';
import type { PortLink } from '../sim/destinations';
import type { Detour } from './detour';
import { Vessels } from './vessels';

export type Layer = 'none' | 'output' | 'prices' | 'stocks' | 'imports';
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

type Bounds = [left: number, top: number, right: number, bottom: number];

/** Only claim a free rectangle. A rejected candidate can still flip to the
 * other side of its anchor, sharing the same space around the anchor. */
export function reserveArea(used: Bounds[], l: number, t: number, r: number, b: number) {
  if (used.some(q => l < q[2] && r > q[0] && t < q[3] && b > q[1])) return false;
  used.push([l, t, r, b]);
  return true;
}

export class Globe {
  private gl: WebGLRenderer; private scene = new Scene(); private cam = new PerspectiveCamera(32, 1, 0.01, 20); ctl: Controller; planet: Planet; private solids: Solids; marks: Markers; ports: Harbours; private heavens: Heavens; private post: Post; private lanes: Lanes; private arcs: Arcs; private policy: Arcs; private route: Arcs; ships: Vessels;
  private res = new Vector2(); private camPos = new Vector3(); private last = performance.now(); private raf = 0; private labels: Label[] = []; private countries: Country[] = []; private dirty = true; private lastCam = new Vector3(); private labelClock = 0;
  day = 0; private target = 0; private rate = 0; private dpr = Math.min(devicePixelRatio, 2); private budget = new FrameBudget(); fps = 60; private mean = 1 / 60; private inset = { l: 0, r: 0, t: 0, b: 0 }; private selShip = -1;
  private cartography: 'atlas' | 'satellite' = 'atlas';
  private atlasMix = 1;
  private readonly backdrop = new Color();
  readonly overlays = new Set<() => void>();
  private readonly overlayBounds: Bounds[] = [];
  private marketBounds: Bounds | null = null;
  private mapBounds: Bounds[] = [];
  setMapBounds(rects: DOMRect[]) {
    this.mapBounds = rects.filter(r => r.width && r.height)
      .map(r => [r.left - 7, r.top - 5, r.right + 7, r.bottom + 5]);
    this.dirty = true;
  }
  /** A small screen can have a floating quote strip instead of a side
   * rail. Reserve exactly that area without shrinking the whole globe. */
  setMarketBounds(rect: DOMRect | null) {
    this.marketBounds = rect?.width && rect.height
      ? [rect.left - 7, rect.top - 4, rect.right + 7, rect.bottom + 4] : null;
    this.dirty = true;
  }
  /** Place the market panel first, then the intervention dials and finally
   * the map labels. All three share the same screen-space exclusions. */
  reserveDial(l: number, t: number, r: number, b: number) {
    return l >= this.desiredInset.l + 4 && reserveArea(this.overlayBounds, l, t, r, b);
  }
  private courses: Courses;
  private links: Arcs;
  /** Schematic connections to receiving ports. Actual sailing routes stay on the water. */
  showLinks(passage: number, links: PortLink[], selected: number | null) {
    const source = this.marks.gates[passage];
    const largest = Math.max(1, ...links.map(l => l.tonnes));
    this.links.set(links.map(({ port, tonnes }) => {
      const destination = this.w.gateways[port], weight = Math.sqrt(tonnes / largest);
      return {
        a: [source.lon, source.lat], b: [destination.lon, destination.lat],
        width: selected === port ? 3.6 : 1.2 + 1.25 * weight,
        kind: 1, blocked: selected == null ? 0 : selected === port ? 1 : -1,
        lift: .06 + .21 * weight,
      };
    }), (lo, la) => toXYZ(lo, la, [0, 0, 0]) as number[]);
  }
  labelsOn = true; private replayDay: number | null = null; private routeOf: unknown = null; private armed = false; private leaning = 0;
  onPick: (p: Pick) => void = () => {}; onHover: (p: Pick, x: number, y: number) => void = () => {};
  constructor(readonly canvas: HTMLCanvasElement, readonly root: HTMLElement, readonly w: World, n: number, calm: boolean, readonly hi: boolean) {
    this.gl = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); this.gl.setClearColor(0x000000); this.gl.info.autoReset = true; this.planet = new Planet(hi); this.post = new Post(this.gl, hi ? 4 : 2, hi ? 6 : 5); this.solids = new Solids(this.planet.u); this.marks = new Markers(w, this.planet.u, calm); if (!hi) this.dpr = Math.min(this.dpr, 1.5);
    this.lanes = new Lanes(w, this.res, this.camPos, this.planet.u.uAtlas); this.arcs = new Arcs(this.res); this.policy = new Arcs(this.res); this.route = new Arcs(this.res); this.ships = new Vessels(w, this.res, this.camPos, n, this.planet.u);
    this.courses = new Courses(this.res, this.camPos);
    this.links = new Arcs(this.res, true);
    this.scene.add(this.courses.mesh, this.links.mesh);
    this.ports = new Harbours(w, this.planet.u, hi ? 1 : 0.6, calm); this.ships.berth = (p, k, len, a, b) => this.ports.berth(p, k, len, a, b);
    this.heavens = new Heavens(this.planet.u); this.scene.add(this.heavens.group, this.planet.group, this.ports.group, this.solids.group, this.marks.group, this.lanes.mesh, this.route.mesh, this.ships.mesh, this.ships.hulls.group, this.arcs.mesh, this.policy.mesh); this.ctl = new Controller(this.cam, canvas, calm); this.ctl.ground = (x, y) => this.ground(x, y);
    this.ctl.onTap = (x, y) => this.onPick(this.pick(x, y)); this.ctl.onHover = (x, y) => this.hover(x, y);
    canvas.addEventListener('pointerleave', () => { this.setHover(255); this.onHover(null, 0, 0); });
    new ResizeObserver(() => this.resize()).observe(canvas); this.resize(); this.makeLabels();
  }
  async load(base: string) {
    await Promise.all([
      this.solids.load(base), this.ports.load(base),
      this.planet.load(base, this.hi && this.gl.capabilities.maxTextureSize >= 8192, this.gl,
        iso => this.w.areaOf[iso] ?? this.w.R - 1, l => { this.countries = l; this.landLabels(); }),
    ]);
  }
  start(cadence?: number[]) {
    if (cadence) this.budget.calibrate(cadence);
    if (this.raf || document.hidden) return;
    this.last = performance.now();
    let previous: number | undefined;
    const tick = (time: number) => {
      this.raf = requestAnimationFrame(tick);
      this.frame(previous == null ? 0 : time - previous);
      previous = time;
    };
    this.raf = requestAnimationFrame(tick);
    this.frame(0);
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
      this.budget.reset(this.dpr);
    }
    // Panel changes only move the camera. Reallocating the drawing buffers here
    // used to cause a hitch each time an inspector or a story caption changed.
    if (changed || this.gl.getPixelRatio() !== this.dpr) {
      this.gl.setDrawingBufferSize(w, h, this.dpr);
      this.post.size(this.canvas.width, this.canvas.height);
      this.res.set(w, h);
    }
    // narrow windows need a wider lens so the globe still fits
    const { l, r, t, b } = this.inset, free = Math.max(0.24, Math.min(w - l - r, h - t - b) / h); this.cam.fov = free < 0.86 ? (2 * Math.atan((Math.tan((16 * Math.PI) / 180) * 0.86) / free) * 180) / Math.PI : 32;
    this.cam.setViewOffset(w, h, (r - l) / 2, (b - t) / 2, w, h); this.dirty = true;
  }
  // --- data
  clock(day: number, rate: number) {
    this.live = day;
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
  setCartography(mode: 'atlas' | 'satellite') {
    this.cartography = mode;
  }

  // At harbour and deck scale both styles use the native, sunlit materials.
  private updateCartography(alt: number, dt: number) {
    const target = this.cartography === 'atlas' ? 1 : 0;
    this.atlasMix += (target - this.atlasMix) * (this.ctl.calm ? 1 : Math.min(1, dt * 12));
    if (Math.abs(target - this.atlasMix) < .002) this.atlasMix = target;
    const k = Math.min(1, Math.max(0, (alt - .18) / .64));
    const weight = this.atlasMix * k * k * (3 - 2 * k);
    if (weight === this.planet.u.uAtlas.value) return;
    this.planet.u.uAtlas.value = weight;
    this.post.bloom = 1 - .6 * weight;
    this.gl.setClearColor(this.backdrop.setRGB(.001, .003, .008).multiplyScalar(weight));
  }

  setBase(b: Float32Array) { this.lanes.setBase(b); }
  setEdges(e: Float32Array, jump = false) { this.lanes.set(e, jump); }
  /** Colours countries on a scale that adapts to the size of the shock; returns the value at full colour. */
  paint(layer: Layer, s: Snapshot): number {
    const val = (i: number) => {
      switch (layer) {
        case 'output': return s.gdp[i] - 1;
        case 'imports': return s.arrivals[i] - 1;
        case 'prices': return 1 - s.cpi[i];
        case 'stocks': return Math.min(0, s.cover[i] - 1);
        case 'none': return 0;
      }
    };
    let top = 0;
    for (let i = 0; i < this.w.R - 1; i++) if (this.w.areas[i].pop > 3e6) top = Math.max(top, Math.abs(val(i))); const span = layer === 'stocks' ? 1 : [0.005, 0.01, 0.02, 0.05, 0.1, 0.2].find((x) => x >= top * 0.8) ?? 0.4;
    const f = (i: number) => {
      if (layer === 'none' || i >= this.w.R) return NONE;
      const v = val(i) / span, m = Math.min(1, Math.abs(v)), k = Math.pow(m, 0.8); return { c: v < 0 ? LOSS : GAIN, a: m < 0.03 ? 0 : 0.12 + 0.8 * k, h: m < 0.06 ? 0 : k };
    }; const rings = new Map(s.events.filter((e) => e.area != null && (e.kind === 'blockade' || e.kind === 'output')).map((e) => [e.area!, e.severity])); this.planet.setColors((i) => ({ ...f(i), ring: rings.has(i) ? 0.45 + 0.55 * rings.get(i)! : 0 })); this.marks.set(s.events); this.ports.set(s.events);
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
  private comparison: Detour | null = null;
  showDetour(detour: Detour | null) {
    this.comparison = detour;
    const gate = detour && this.marks.gates[detour.passage];
    this.courses.set(detour, gate ? toXYZ(gate.lon, gate.lat, [0, 0, 0]) : null);
    this.dirty = true;
    this.ships.mat.uniforms.uFocus.value = detour ? 1 : 0;
    this.ships.mat.uniforms.uSel.value = detour?.track.v.id ?? this.selShip;
  }
  private marker = new Vector3();
  private harbourLight: { up: Vector3; along: Vector3; elevation?: number } | null = null;
  passageLight(i: number) {
    const { lon, lat, heading } = this.marks.closeup(i);
    const up = new Vector3().fromArray(toXYZ(lon, lat, [0, 0, 0]));
    const along = new Vector3().fromArray(toXYZ(lon, lat + 90, [0, 0, 0]))
      .applyAxisAngle(up, -(heading - 7) * Math.PI / 180);
    this.harbourLight = { up, along, elevation: 3 };
    this.dirty = true;
  }
  /** Frame the quay from offshore, with light behind the gantries. */
  destination(port: number | null) {
    this.dirty = true;
    this.harbourLight = null;
    if (port == null) return;
    const view = this.ports.view(port);
    if (!view) return;
    const portrait = this.cam.aspect < .85;
    const heading = (view.heading - (portrait ? 29 : 23) + 540) % 360 - 180;
    const offset = portrait ? 7 : Math.min(14, this.cam.aspect * 9.2);
    const up = new Vector3().fromArray(toXYZ(view.lon, view.lat, [0, 0, 0]));
    const along = new Vector3().fromArray(toXYZ(view.lon, view.lat + 90, [0, 0, 0]))
      .applyAxisAngle(up, -(heading - offset) * Math.PI / 180);
    this.harbourLight = { up, along };
    return { ...view, heading, dist: portrait ? 1.0074 : 1.0055, tilt: portrait ? 1.414 : 1.38 };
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
  ride(id: number | null) {
    if (id == null) { this.ctl.board(null); return; }
    this.deckShip = id;
    const p = new Vector3(), d = new Vector3(), h = new Vector3();
    this.ctl.board(() => {
      const t = this.ships.tracks[id];
      if (!t || t.cum.length < 2) return null;
      p.fromArray(this.ships.pos, 3 * id).setLength(1.00027);
      h.fromArray(this.ships.dir, 3 * id);
      if (d.lengthSq() < 0.5) {
        d.copy(h);
        const angle = -(this.ctl.ride?.yaw ?? 0) - Math.min(.18, this.cam.aspect * .11);
        this.deckLight.crossVectors(d, p).normalize().multiplyScalar(Math.sin(angle)).addScaledVector(d, Math.cos(angle));
      } else {
        d.lerp(h, 0.06);
        d.addScaledVector(p, -d.dot(p) / p.lengthSq()).normalize();
        if (d.lengthSq() < 0.5) d.copy(h);
      }
      this.planet.u.uDeck.value.copy(p).normalize();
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
    const g = this.ground(x, y); if (!g) return null; if (this.ctl.ride) { const q = this.shipAt(x, y); return q >= 0 ? { kind: 'ship', id: q } : null; } const id = this.planet.pick(...g), far = this.ctl.cur.dist > 2.6; const s = id && far ? -1 : this.shipAt(x, y); if (s >= 0 && (!id || !far)) return { kind: 'ship', id: s };
    if (id) { if (id > this.countries.length) return null; const c = this.countries[id - 1]; return { kind: 'area', area: this.w.areaOf[c[0]] ?? this.w.R - 1, iso: c[0], name: c[1] }; } return null;
  }
  private setHover(a: number) { this.planet.u.uHover.value = a; }
  private hover(x: number, y: number) { if (this.armed) return; const p = this.pick(x, y); this.setHover(p?.kind === 'area' ? p.area : 255); this.canvas.style.cursor = p ? 'pointer' : 'grab'; this.onHover(p, x, y); }
  // --- labels
  private add(text: string, lon: number, lat: number, kind: Label['kind'], prio: number, min: number, el = document.createElement('span')) {
    el.className = `lb ${kind}`;
    el.textContent = text;
    if (kind === 'passage') el.append(document.createElement('i'));
    this.root.append(el);
    const p = toXYZ(lon, lat, [0, 0, 0]);
    const w = text.length * 7 + (kind === 'passage' ? 28 : 18);
    this.labels.push({ el, p: new Vector3(p[0], p[1], p[2]).multiplyScalar(1.002), prio, kind, min, w, hot: false });
    return el;
  }
  private makeLabels() {
    // A changed traffic selection can affect label priority on a static
    // globe as well. Watch just the series assignment, never frame transforms.
    const series = new MutationObserver(() => { this.dirty = true; });
    series.observe(this.root, { subtree: true, attributes: true, attributeFilter: ['data-series'] });
    this.w.net.passages.forEach((p, i) => {
      const b = document.createElement('button'), m = MAJOR.indexOf(p.id); this.add(p.name, this.marks.gates[i].lon, this.marks.gates[i].lat, 'passage', m >= 0 ? 100 - m : 40, m >= 0 ? 9 : 2.1, b); b.dataset.p = String(i);
      if (p.id === 'malacca') b.setAttribute('aria-label', p.name);
      b.type = 'button'; b.addEventListener('click', () => this.onPick({ kind: 'passage', passage: i }));
      b.addEventListener('wheel', (e) => this.canvas.dispatchEvent(new WheelEvent('wheel', e)), { passive: true });
    });
    for (const g of [...this.w.gateways].sort((a, b) => b.calls - a.calls).slice(0, 110)) {
      const b = document.createElement('button'); b.type = 'button'; b.addEventListener('click', () => this.onPick({ kind: 'port', port: this.w.gateways.indexOf(g) })); this.add(g.name, g.lon, g.lat, 'port', 10 + Math.log(g.calls), g.calls > 60000 ? 1.75 : 1.45, b);
      b.addEventListener('wheel', (e) => this.canvas.dispatchEvent(new WheelEvent('wheel', e)), { passive: true });
    }
  }
  private landLabels() { for (const [, n, lon, lat, rank] of this.countries) if (rank <= 5) this.add(n, lon, lat, 'land', 30 - rank * 2, rank <= 2 ? 3.6 : rank <= 3 ? 2.1 : 1.6); this.dirty = true; }
  private placeLabels() {
    const { x: w, y: h } = this.res, v = new Vector3(), dist = this.ctl.cur.dist, used = this.overlayBounds.slice(), { l, r, t, b } = this.inset;
    if (this.dirty) {
      // Active restrictions first, then the two chart locations. This also
      // brings a selected minor strait into view at regional zoom.
      const rank = (l: Label) => l.hot ? 3 : l.kind !== 'passage' ? 0
        : l.el.dataset.series === 'primary' ? 2 : l.el.dataset.series === 'peer' ? 1 : 0;
      this.labels.sort((a, c) => rank(c) - rank(a) || c.prio - a.prio);
    }
    for (const L of this.labels) {
      const focus = this.comparison, gate = L.kind === 'passage' ? Number(L.el.dataset.p) : -1;
      const relevant = !this.harbourLight && !(L.hot && dist < 1.14)
        && (!focus || gate === focus.passage || gate === focus.via);
      if (gate >= 0) L.el.classList.toggle('via', focus?.via === gate);
      const requested = gate >= 0 && (!!L.el.dataset.series || !!focus);
      let on = relevant && this.labelsOn && !this.ctl.ride && (dist < L.min || L.hot || requested);
      if (on) { v.copy(L.p); on = v.dot(this.camPos) > 1 + 0.12 * (dist - 1) * 0.6; }
      if (on) {
        v.project(this.cam);
        const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
        on = false;
        if (x > l + 4 && x < w - r - 8 && y > Math.max(t, 64) + 8 && y < h - b - 20) {
          // A port or canal label can sit on either side of its anchor.
          for (let side = 0; side < (L.kind === 'land' ? 1 : 2); side++) {
            // The westbound trunk runs directly behind Malacca's left label.
            // Try its short name to the east before covering that traffic.
            const malacca = L.kind === 'passage' && this.w.net.passages[+L.el.dataset.p!].id === 'malacca';
            const compact = malacca && side === 0 && x + L.w >= w - r;
            const start = x - (L.kind === 'land' ? L.w / 2 : side * L.w);
            const end = start + (compact ? 78 : L.w);
            if (start <= l + 4 || end >= w - r || !reserveArea(used, start - 5, y - 13, end + 5, y + 13)) continue;
            on = true;
            if (malacca) {
              const name = compact ? 'Malacca' : L.el.getAttribute('aria-label')!;
              if (L.el.firstChild!.nodeValue !== name) L.el.firstChild!.nodeValue = name;
            }
            L.el.classList.toggle('flip', side === 1);
            L.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
            break;
          }
        }
      }
      L.el.classList.toggle('on', on); if (L.el instanceof HTMLButtonElement && L.el.tabIndex !== (on ? 0 : -1)) L.el.tabIndex = on ? 0 : -1;
    }
  }
  // --- loop
  private frame(frameMs: number) {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw); this.last = now; this.mean += (Math.min(raw, 2) - this.mean) * 0.08; this.fps = 1 / this.mean;
    // drop resolution when frames run long, restore it when there is headroom
    this.fitFrame(dt);
    const ceiling = Math.min(devicePixelRatio, this.hi ? 2 : 1.5);
    const scale = this.budget.next(frameMs, this.dpr, ceiling);
    if (scale !== this.dpr) {
      this.dpr = scale;
      this.resize();
    }
    if (this.rate > 0) { this.day += this.rate * dt; this.target += this.rate * dt; const e = this.target - this.day; this.day += e * Math.min(1, dt * 3); }
    const S = this.ships, ride = !!this.ctl.ride || this.ctl.pullingAway;
    S.aboard = ride;
    S.sel = ride ? this.deckShip : this.selShip;
    S.update(this.day, now / 1000);
    this.ctl.update(Math.min(0.25, raw));
    this.camPos.copy(this.cam.position);
    this.cam.updateMatrixWorld();
    const alt = this.cam.position.length() - 1, u = this.planet.u;
    this.updateCartography(alt, dt);
    // the sun hangs off to one side, so relief always throws shade and the night side stays in view
    const light = (this.sun - 0.5) * 240, deck: Vector3 = u.uDeck.value;
    if (this.ctl.ride || this.ctl.pullingAway) {
      const angle = (4 + light) * Math.PI / 180;
      this.sunTo.copy(this.deckLight).addScaledVector(deck, -this.deckLight.dot(deck))
        .normalize().multiplyScalar(Math.cos(angle)).addScaledVector(deck, Math.sin(angle));
    } else if (this.harbourLight && alt < .17) {
      const { up, along, elevation = 1 } = this.harbourLight, angle = (elevation + light) * Math.PI / 180;
      deck.set(0, 0, 0);
      this.sunTo.copy(along).multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
    } else {
      deck.set(0, 0, 0);
      const s = toXYZ(this.ctl.cur.lon - 52 + light, 16, [0, 0, 0]);
      this.sunTo.set(s[0], s[1], s[2]);
    }
    (u.uSun.value as Vector3).lerp(this.sunTo, Math.min(1, dt * (ride ? 6 : 3))).normalize();
    this.leaning += ((ride ? 1 : Math.max(0, Math.min(1, (0.62 - alt) / 0.22))) - this.leaning) * Math.min(1, dt * 5); S.model = this.leaning; const px = (2 * Math.tan((this.cam.fov * Math.PI) / 360)) / this.canvas.clientHeight; S.len = Math.max(0.0011, alt * px * (alt > 0.12 ? 24 : 24 + (0.12 - alt) * 160)); if (ride) S.len = Math.min(S.len, 0.0024);
    this.planet.update(dt, this.cam, this.ctl.cur.lon, this.ctl.cur.lat, alt); this.heavens.update(alt); S.mat.uniforms.uT.value = (now / 1000) % 2000; this.ports.update(dt, this.camPos, alt, S.len, this.ctl.cur); this.marks.update(dt); this.lanes.update(dt, alt); this.arcs.update(dt, now / 1000); this.policy.update(dt, now / 1000); this.drawRoute(); this.route.update(dt, now / 1000); this.route.mesh.visible = !ride; this.lanes.mesh.visible = !ride && !this.harbourLight;
    if (this.courses.mesh.visible) this.courses.update(dt, this.ctl.calm);
    this.links.update(this.ctl.calm ? 1 : dt, this.ctl.calm ? 0 : now / 1000);
    if (alt < 1.1 || ride) this.links.mesh.visible = false;
    const m = S.mat.uniforms; m.uAlt.value = alt; m.uPx.value = px; m.uModel.value = S.model; m.uLen.value = S.len; this.lanes.mat.uniforms.uDim.value += ((ride ? 0.25 : this.courses.mesh.visible ? 0.13 : this.selArcs() ? 0.45 : 1) - this.lanes.mat.uniforms.uDim.value) * Math.min(1, dt * 4);
    this.info = this.post.render(this.scene, this.cam, now / 1000); this.labelClock += dt;
    const previousCount = this.overlayBounds.length;
    this.overlayBounds.length = 0;
    for (const rect of this.mapBounds) this.overlayBounds.push(rect);
    if (this.marketBounds) this.overlayBounds.push(this.marketBounds);
    for (const draw of this.overlays) draw();
    if (previousCount !== this.overlayBounds.length) this.dirty = true;
    if (this.dirty || (this.lastCam.distanceToSquared(this.camPos) > 1e-9 && this.labelClock > 0)) { this.placeLabels(); this.lastCam.copy(this.camPos); this.dirty = false; this.labelClock = 0; }
  }
  sun = 0.5; private sunTo = new Vector3(); private info = { calls: 0, tris: 0 };
  private selArcs() { return this.arcs.mat.uniforms.uFade.value > 0.3; }
  stats() { return { fps: this.fps, dpr: this.dpr, calls: this.info.calls, tris: this.info.tris, alt: this.cam.position.length() - 1, tiles: this.planet.tiles.count }; }
}

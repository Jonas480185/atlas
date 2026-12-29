import { BufferAttribute, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, PerspectiveCamera, Sphere, Vector3 } from 'three';

const FACES: [number[], number[], number[]][] = [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]]];
/** Cube-sphere quadtree. One grid is instanced per visible tile, finer towards the camera. */
export class Tiles {
  private altitude = 0;
  private padding = 0;
  g = new InstancedBufferGeometry(); count = 0; private data: Float32Array; private at: InstancedBufferAttribute[] = []; private fr = new Frustum(); private m = new Matrix4(); private c = new Vector3(); private s = new Sphere(); private cap = 900; private cam = new Vector3(); private horizon = 0;
  constructor(readonly n: number, readonly detail: number, readonly maxLevel = 9) {
    const p: number[] = [], ix: number[] = [], w = n + 3; // one extra ring forms the skirt
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const e = i === 0 || j === 0 || i === w - 1 || j === w - 1 ? 1 : 0; p.push(Math.min(n, Math.max(0, i - 1)) / n, Math.min(n, Math.max(0, j - 1)) / n, e); }
    for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; ix.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
    this.g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); this.g.setIndex(ix); this.data = new Float32Array(this.cap * 9);
    ['o', 'ax', 'ay'].forEach((k, i) => { const t = new InstancedBufferAttribute(new Float32Array(this.cap * 3), 3); t.setUsage(DynamicDrawUsage); this.at[i] = t; this.g.setAttribute(k, t); });
  }
  update(cam: PerspectiveCamera) {
    this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.fr.setFromProjectionMatrix(this.m);
    this.cam.copy(cam.position);
    const distance = this.cam.length();
    this.altitude = distance - 1;
    this.horizon = Math.acos(Math.min(1, 1 / distance));
    // At low altitude the .01 skirt plus shallow bathymetry is the largest
    // displacement. At full exaggeration allow .017 for relief and .012
    // for four overlapping shock waves. Keep a little slack for rounding.
    this.padding = this.altitude < .03 ? .012 : .032;
    this.count = 0;
    for (const f of FACES) this.visit(f, -1, -1, 2, 0);
    const d = this.data; for (let k = 0; k < 3; k++) { const a = this.at[k].array as Float32Array; for (let i = 0; i < this.count; i++) for (let q = 0; q < 3; q++) a[3 * i + q] = d[9 * i + 3 * k + q]; this.at[k].needsUpdate = true; } this.g.instanceCount = this.count;
  }
  private visit(f: (typeof FACES)[0], u: number, v: number, s: number, level: number) {
    const [o, a, b] = f, cu = u + s / 2, cv = v + s / 2, c = this.c.set(o[0] + a[0] * cu + b[0] * cv, o[1] + a[1] * cu + b[1] * cv, o[2] + a[2] * cu + b[2] * cv).normalize(), rad = s * 0.75;
    // beyond the horizon, allowing for raised land
    const ang = c.angleTo(this.cam); if (level > 0 && ang - rad > this.horizon + 0.09 + Math.min(0.23, this.altitude)) return;
    this.s.center.copy(c);
    this.s.radius = rad + this.padding;
    if (level > 1 && !this.fr.intersectsSphere(this.s)) return;
    const dist = Math.max(this.cam.distanceTo(c) - rad * 0.8, this.altitude - .01, 0.002);
    if (level < this.maxLevel && (level < 2 || s * this.detail > dist)) { const h = s / 2; this.visit(f, u, v, h, level + 1); this.visit(f, u + h, v, h, level + 1); this.visit(f, u, v + h, h, level + 1); this.visit(f, u + h, v + h, h, level + 1); return; }
    if (this.count >= this.cap) return; const q = 9 * this.count++, d = this.data; for (let k = 0; k < 3; k++) { d[q + k] = o[k] + a[k] * u + b[k] * v; d[q + 3 + k] = a[k] * s; d[q + 6 + k] = b[k] * s; }
  }
}

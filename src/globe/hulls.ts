import { BufferAttribute, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform } from 'three';
import { outfit } from './ship-fittings';

type RGB = [number, number, number];
/** Builds a ship from boxes. x forward (length 1), y up, z to starboard. */
export class Kit {
  p: number[] = []; c: number[] = []; n: number[] = [];
  tri(a: number[], b: number[], d: number[], k: RGB, glow = 0) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (const q of [a, b, d]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...k, glow); } }
  quad(a: number[], b: number[], c: number[], d: number[], k: RGB, g = 0) { this.tri(a, b, c, k, g); this.tri(a, c, d, k, g); }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, k: RGB, g = 0) { const v = (x: number, y: number, z: number) => [x, y, z]; this.quad(v(x0, y1, z0), v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), k, g); this.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), k, g); this.quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), k, g); this.quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), k, g); this.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), k, g); }
  hull(w: number, h: number, side: RGB, deck: RGB) {
    const top = [[-0.5, 0.88], [-0.46, 1], [0.3, 1], [0.41, 0.72], [0.47, 0.36], [0.5, 0]], low = [[-0.493, 0.79], [-0.43, 0.9], [0.27, 0.9], [0.37, 0.5], [0.42, 0.2], [0.44, 0]], red: RGB = [0.36, 0.05, 0.04];
    for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const T = (k: number) => [top[k][0], h, top[k][1] * w * s], M = (k: number) => [(top[k][0] + low[k][0] * 2) / 3, h * 0.28, ((top[k][1] + low[k][1] * 2) / 3) * w * s], L = (k: number) => [low[k][0], -0.01, low[k][1] * w * s]; if (s > 0) { this.quad(M(i), M(i + 1), T(i + 1), T(i), side); this.quad(L(i), L(i + 1), M(i + 1), M(i), red); } else { this.quad(M(i + 1), M(i), T(i), T(i + 1), side); this.quad(L(i + 1), L(i), M(i), M(i + 1), red); } }
    for (let i = 0; i < 5; i++) this.quad([top[i][0], h, -top[i][1] * w], [top[i][0], h, top[i][1] * w], [top[i + 1][0], h, top[i + 1][1] * w], [top[i + 1][0], h, -top[i + 1][1] * w], deck);
    // Match the chine on the side panels so there is no gap through the transom.
    const topZ = top[0][1] * w, lowZ = low[0][1] * w, midZ = (topZ + 2 * lowZ) / 3;
    const topX = top[0][0], lowX = low[0][0], midX = (topX + lowX * 2) / 3, midY = h * .28;
    this.quad([topX, h, -topZ], [midX, midY, -midZ], [midX, midY, midZ], [topX, h, topZ], side);
    this.quad([midX, midY, -midZ], [lowX, -.01, -lowZ], [lowX, -.01, lowZ], [midX, midY, midZ], red);
  }
  dome(x: number, y: number, r: number, k: RGB) { const A = 8, B = 4, v = (i: number, j: number) => { const a = (i / A) * 6.2832, b = (j / B) * 1.5708; return [x + r * Math.cos(a) * Math.cos(b), y + r * Math.sin(b), r * Math.sin(a) * Math.cos(b)]; }; for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) this.quad(v(i + 1, j), v(i, j), v(i, j + 1), v(i + 1, j + 1), k); }
  bridge(x: number, w: number, h: number, t: number) { const W: RGB = [0.78, 0.80, 0.80]; this.box(x - 0.03, x + 0.03, h, h + t, -w * 0.8, w * 0.8, W, 3); this.box(x - 0.004, x + 0.004, h + t + 0.018, h + t + 0.062, -0.004, 0.004, W); this.box(x - 0.003, x + 0.003, h + t + 0.048, h + t + 0.052, -0.022, 0.022, W); this.box(x - 0.001, x + 0.001, h + t + 0.062, h + t + 0.066, -0.002, 0.002, [1, 0.3, 0.2], 1); for (const s of [-1, 1]) this.box(x - 0.022, x + 0.012, h + 0.022, h + 0.034, s * w * 0.8 - 0.006, s * w * 0.8 + 0.006, [0.86, 0.30, 0.05]); this.box(x - 0.0605, x - 0.0345, h + t + 0.006, h + t + 0.018, -0.0125, 0.0125, [0.06, 0.10, 0.16]); this.box(x - 0.022, x + 0.034, h + t, h + t + 0.018, -w * 1.05, w * 1.05, W); this.box(x + 0.031, x + 0.0345, h + t + 0.004, h + t + 0.014, -w, w, [0.02, 0.08, 0.12], 6); this.box(x - 0.06, x - 0.035, h, h + t + 0.03, -0.012, 0.012, [0.85, 0.42, 0.08]); }
}

/** At deck and berth scale, model the containers individually. */
function containerShip() {
  const k = new Kit(), w = .074, deck = .047;
  const white: RGB = [.79,.81,.77], grey: RGB = [.26,.31,.34], navy: RGB = [.018,.062,.105];
  const steel: RGB = [.14,.18,.2], yellow: RGB = [.76,.35,.035];
  const colours: RGB[] = [
    [.52,.062,.026], [.21,.04,.021], [.04,.17,.27], [.013,.046,.16],
    [.49,.52,.49], [.61,.32,.022], [.012,.17,.16], [.032,.087,.16],
  ];
  let seed = 41;
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  k.hull(w, deck, navy, steel);
  // Bays have a narrow gap between stacks, with fewer rows where the bow narrows.
  for (let bay = 0; bay < 18; bay++) {
    if (bay === 5 || bay === 6) continue;
    const start = -.448 + bay * .046, rows = bay < 16 ? 12 : bay === 16 ? 11 : 9;
    const levels = (bay === 0 || bay === 17 ? 4 : 6) + Math.floor(next() * 2);
    k.box(start, start + .044, deck, deck + .003, -.0055 * rows, .0055 * rows, grey);
    for (let r = 0; r < rows; r++) {
      const z = (r - rows / 2) * .011;
      const height = levels - (next() < .32 ? 1 : 0);
      let c = colours[Math.floor(next() * colours.length)];
      for (let j = 0; j < height; j++) {
        const y = deck + .003 + j * .0095;
        if (next() < .63) c = colours[Math.floor(next() * colours.length)];
        k.box(start, start + .043, y, y + .0091, z, z + .0106, c, 4);
      }
    }
  }
  k.bridge(-.179, w, deck, .088);
  // Deck rails and mooring winches.
  for (const sign of [-1,1]) {
    const edge = sign * .072;
    k.box(-.453, .301, deck, deck + .002, edge - .001, edge + .001, yellow);
    k.box(-.453, .301, deck + .006, deck + .007, edge - .0006, edge + .0006, white);
    for (let x = -.45; x < .3; x += .024) k.box(x, x + .001, deck, deck + .006, edge - .0006, edge + .0006, white);
    for (const x of [-.47, .407]) {
      const z0 = sign * .029;
      k.box(x, x + .018, deck, deck + .006, z0 - .006, z0 + .006, grey);
      k.box(x + .005, x + .01, deck + .006, deck + .009, z0 - .004, z0 + .004, steel);
    }
  }
  outfit(k, 0);
  k.box(-.485, -.449, deck, deck + .01, -.024, .024, yellow);
  return k;
}

function build(cls: number) {
  const k = new Kit(), w = 0.078; let s = 11 + cls; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  if (cls === 0) { k.hull(w, 0.06, [0.05, 0.10, 0.17], [0.20, 0.12, 0.09]); const P: RGB[] = [[0.62, 0.09, 0.05], [0.05, 0.22, 0.44], [0.75, 0.36, 0.05], [0.62, 0.64, 0.62], [0.05, 0.34, 0.27], [0.70, 0.55, 0.12]]; for (let b = 0; b < 13; b++) { const x = -0.44 + b * 0.064; if (b === 3) continue; const nar = b > 11 ? 0.62 : 1; for (let q = 0; q < 6; q++) { const z = -w * 0.94 * nar + (q * w * 1.88 * nar) / 6, hh = 0.034 + 0.044 * r() + (b < 11 ? 0.018 : 0), c = P[Math.floor(r() * 6)], d = P[Math.floor(r() * 6)]; k.box(x, x + 0.055, 0.06, 0.06 + hh * 0.55, z + 0.001, z + (w * 1.88 * nar) / 6 - 0.001, c, 2); k.box(x, x + 0.055, 0.06 + hh * 0.55, 0.06 + hh, z + 0.001, z + (w * 1.88 * nar) / 6 - 0.001, d, 2); } } k.bridge(-0.215, w, 0.06, 0.105); }
  else if (cls === 1) { k.hull(w * 1.05, 0.05, [0.07, 0.07, 0.08], [0.33, 0.09, 0.05]); k.bridge(-0.41, w, 0.05, 0.07); k.box(-0.35, 0.4, 0.05, 0.06, -0.006, 0.006, [0.6, 0.6, 0.55]); k.box(-0.35, 0.4, 0.05, 0.057, 0.018, 0.024, [0.55, 0.55, 0.5]); k.box(-0.02, 0.0, 0.05, 0.068, -w * 0.95, w * 0.95, [0.7, 0.7, 0.65]); for (let i = 0; i < 5; i++) k.box(-0.3 + i * 0.13, -0.27 + i * 0.13, 0.05, 0.056, -w * 0.7, w * 0.7, [0.45, 0.14, 0.08]); }
  else if (cls === 2) { k.hull(w, 0.062, [0.10, 0.26, 0.40], [0.36, 0.38, 0.38]); k.bridge(-0.41, w, 0.062, 0.075); for (let i = 0; i < 4; i++) { k.dome(-0.27 + i * 0.165, 0.062, 0.073, [0.80, 0.83, 0.82]); } }
  else if (cls === 3) { k.hull(w, 0.052, [0.30, 0.08, 0.05], [0.30, 0.31, 0.29]); k.bridge(-0.42, w, 0.052, 0.07); for (let i = 0; i < 7; i++) { const x = -0.34 + i * 0.104; k.box(x, x + 0.072, 0.052, 0.068, -w * 0.62, w * 0.62, [0.42, 0.36, 0.22]); if (i % 2 && i < 6) { k.box(x + 0.084, x + 0.092, 0.052, 0.125, -0.005, 0.005, [0.85, 0.65, 0.15]); k.box(x + 0.084, x + 0.15, 0.121, 0.127, -0.004, 0.004, [0.85, 0.65, 0.15]); } } }
  else { k.hull(w, 0.06, [0.12, 0.20, 0.30], [0.7, 0.7, 0.7]); k.box(-0.49, 0.33, 0.06, 0.16, -w * 0.98, w * 0.98, [0.74, 0.77, 0.78]); k.box(-0.49, 0.331, 0.085, 0.1, -w * 0.985, w * 0.985, [0.06, 0.28, 0.42]); k.box(0.24, 0.36, 0.16, 0.178, -w * 1.02, w * 1.02, [0.8, 0.8, 0.8]); k.box(0.36, 0.3605, 0.164, 0.174, -w, w, [0.02, 0.08, 0.12], 6); }
  return k;
}
// Surface tags are stored in the fourth colour component. At berth q.z is
// negative, at anchor it is positive. Both suppress the bow wave.
const vertexShader = /* glsl */ `
attribute vec4 col,p,d,q;
uniform vec3 uSun;
uniform float uTime,uMotion;
varying vec3 vN,vC,vO,vM,vEye;
varying float vG,vA,vS,vW,vF;
void main(){
  vO=position; vM=normal;
  vec3 n=normalize(p.xyz), f=normalize(d.xyz), r=cross(f,n);
  float t=uTime*uMotion, phase=t*1.1+q.w*40.;
  vec3 x=position;
  vG=col.a; vA=q.x; vS=d.w; vW=max(q.z,0.);
  if(vG>6.5){
    if(abs(q.z)>.1){ gl_Position=vec4(2.,2.,2.,1.); return; }
    float ripple=sin(x.x*185.+t*9.)*.33+sin(x.x*437.+t*4.)*.2;
    x.y=x.y*(1.+ripple*.72)-.005;
    x.z+=ripple*.007;
  } else {
    x.y-=q.y*.012;
    x.y+=(x.z*sin(phase)*.022+x.x*cos(phase*.8)*.010)*step(-.5,q.z);
  }
  vec3 P=p.xyz+(f*x.x+n*x.y*1.25+r*x.z)*p.w;
  vN=normalize(f*normal.x+n*normal.y+r*normal.z);
  vEye=cameraPosition-P;
  vC=col.rgb; vF=dot(n,uSun);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const fragmentShader = /* glsl */ `
varying vec3 vN,vC,vO,vM,vEye;
varying float vG,vA,vS,vW,vF;
uniform vec3 uSun;
uniform float uTime,uMotion;
void main(){
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  float day=smoothstep(-.12,.2,vF), dusk=1.-smoothstep(-.035,.17,vF);
  float l=max(dot(n,uSun),0.)*1.07*day+.064+.40*day*(.72+.28*vM.y);
  vec3 k=vC;
  float ax=abs(vM.x)>.5?vO.z:vO.x, fine=1.-smoothstep(.0014,.0060,fwidth(ax)+fwidth(vO.y));
  float lamp=vG<1.5?vG:0.;
  float side=step(abs(vM.y),.5);
  if(vG>6.5){
    vec2 p=floor((vO.xz+vec2(.07*uTime*uMotion,0.))*390.);
    float fleck=fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5);
    vec3 spray=mix(vec3(.16,.36,.44),vec3(.88,.96,1.),fleck);
    float crest=smoothstep(.001,.010,vO.y);
    gl_FragColor=vec4(spray*(.065+day*1.5),vA*crest*(.44+.56*fleck));
    return;
  }
  if(vG>5.5){
    float pillar=step(.84,fract(ax/.009));
    k=mix(k,vec3(.24,.56,.67),.4*day);
    lamp=(1.-pillar)*.55;
    k=mix(k,vec3(.4),pillar*fine);
  } else if(vG>4.5){
    gl_FragColor=vec4(vC*(1.2+dusk*7.),vA); return;
  } else if(vG>3.5){
    float cell=fract((vO.y-.05)/.0095);
    float seam=smoothstep(.0,.14,min(cell,1.-cell));
    float rib=.90+.10*cos(ax*1730.);
    k*=mix(1.,mix(.40,rib,seam),side*fine);
    k*=mix(.60,1.,smoothstep(.046,.108,vO.y));
  } else if(vG>2.5){
    vec2 g=vec2(ax/.0105,(vO.y-.05)/.0145), f=fract(g);
    float w=step(.22,f.x)*step(f.x,.78)*step(.42,f.y)*step(f.y,.78)*side;
    k=mix(k,vec3(.06,.10,.14),w*fine);
    lamp=w*fine*.55*step(.35,fract(sin(dot(floor(g),vec2(12.9,78.2)))*437.));
  } else if(vG>1.5){
    k*=mix(1.,.80+.20*sin(ax*2300.),fine*side);
    float e=fract((vO.y-.06)/.0105);
    k*=mix(1.,mix(.45,1.,smoothstep(.0,.10,e)*(1.-smoothstep(.90,1.,e))),fine*side);
    k*=mix(1.,.62+.38*step(.03,abs(fract(vO.x/.0275+.5)-.5)),fine*(1.-side));
  } else {
    k*=mix(1.,.90+.10*smoothstep(.0,.03,abs(fract(ax*11.)-.5)),fine*step(vO.y,.05));
    // Draft scales at the bow and stern and a fine boot stripe.
    float mark=step(.022,vO.y)*step(vO.y,.042)*step(.41,fract(vO.y/.005));
    float band=step(abs(vO.y-.023),.0014);
    float scale=step(min(abs(vO.x-.319),abs(vO.x+.422)),.0038)*mark;
    k=mix(k,vec3(.65,.71,.64),max(scale,band*.42)*side*fine);
  }
  vec3 warm=mix(vec3(1.,.62,.36),vec3(1.),smoothstep(.02,.42,vF));
  vec3 c=k*(l*mix(vec3(1.),warm,.49));
  c*=.46+.54*smoothstep(.003,.04,vO.y);
  c+=vec3(.006,.013,.024)*day*(1.-smoothstep(.02,.045,vO.y));
  // A cool steel edge against the warm, low sun.
  float rim=pow(1.-clamp(dot(n,normalize(vEye)),.0,1.),4.);
  c+=vec3(.14,.21,.27)*rim*(.12+day)*smoothstep(.01,.05,vO.y);
  c+=vec3(1.,.70,.34)*lamp*dusk*3.1;
  c=mix(c,vec3(1.,.10,.42)*(.35+l*.5),vW*.42);
  gl_FragColor=vec4(c*(1.+vS*.045),vA);
}`;

interface Batch { mesh: Mesh<InstancedBufferGeometry>; attrs: InstancedBufferAttribute[] }

/** Solid ship models for close views. The distant fleet is drawn as glyphs. */
export class Hulls {
  group = new Group();
  readonly cap = 420;
  n: number[] = [];
  mat: ShaderMaterial;
  private models: Batch[] = [];
  private detail = new Map<number, Batch>();
  constructor(u: Record<string, IUniform>, own: Record<string, IUniform>) {
    this.mat = new ShaderMaterial({
      side: DoubleSide, transparent: true, forceSinglePass: true,
      uniforms: { ...u, ...own }, vertexShader, fragmentShader,
    });
    for (let c = 0; c < 5; c++) this.add(build(c), this.cap);
  }
  private batch(k: Kit, capacity: number): Batch {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(k.p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(k.n), 3));
    g.setAttribute('col', new BufferAttribute(new Float32Array(k.c), 4));
    const mk = (name: string) => {
      const t = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      t.setUsage(DynamicDrawUsage);
      g.setAttribute(name, t);
      return t;
    };
    const attrs = [mk('p'), mk('d'), mk('q')];
    g.instanceCount = 0;
    const m = new Mesh(g, this.mat);
    m.frustumCulled = false;
    m.renderOrder = 4;
    return { mesh: m, attrs };
  }
  private add(k: Kit, capacity: number) {
    const batch = this.batch(k, capacity);
    this.models.push(batch);
    this.group.add(batch.mesh);
    this.n.push(0);
  }
  begin() {
    this.n.fill(0);
    for (const { mesh } of this.detail.values()) mesh.geometry.instanceCount = 0;
  }
  push(c: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, a: number, laden: number, wait: number, sel: number, seed: number, aboard = false, docked = false) {
    const close = docked || (aboard && sel);
    if (close && c === 0) {
      // One subject and at most four berths in the foreground.
      if (!this.models[5]) this.add(containerShip(), 5);
      if (this.n[5] < 5) c = 5;
    }
    const i = this.n[c], [P, D, Q] = this.models[c].attrs;
    if (i >= P.count) return;
    this.n[c]++;
    P.setXYZW(i, x, y, z, len);
    D.setXYZW(i, dx, dy, dz, sel);
    Q.setXYZW(i, a, laden, docked ? -1 : wait, seed);
    if (close && c > 0 && c < 5) {
      let trim = this.detail.get(c);
      if (!trim) {
        const k = new Kit();
        outfit(k, c);
        trim = this.batch(k, 5);
        this.models[c].mesh.add(trim.mesh);
        this.detail.set(c, trim);
      }
      const g = trim.mesh.geometry;
      if (g.instanceCount >= 5) return;
      const j = g.instanceCount++;
      trim.attrs[0].copyAt(j, P, i);
      trim.attrs[1].copyAt(j, D, i);
      trim.attrs[2].copyAt(j, Q, i);
    }
  }
  end() {
    for (let c = 0; c < this.models.length; c++) {
      const { mesh, attrs } = this.models[c];
      mesh.geometry.instanceCount = this.n[c];
      mesh.visible = this.n[c] > 0;
      if (mesh.visible) for (const t of attrs) t.needsUpdate = true;
    }
    for (const { mesh, attrs } of this.detail.values()) {
      mesh.visible = mesh.geometry.instanceCount > 0;
      if (mesh.visible) for (const t of attrs) t.needsUpdate = true;
    }
    this.group.visible = this.n.some((x) => x > 0);
  }
}

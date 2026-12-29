import { BAY, PICK } from './cargo';
import { BufferAttribute, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform } from 'three';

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
  dome(x: number, y: number, r: number, k: RGB, detail = false) { const A = detail ? 32 : 8, B = detail ? 12 : 4, v = (i: number, j: number) => { const a = (i / A) * 6.2832, b = (j / B) * 1.5708; return [x + r * Math.cos(a) * Math.cos(b), y + r * Math.sin(b), r * Math.sin(a) * Math.cos(b)]; }; for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) this.quad(v(i + 1, j), v(i, j), v(i, j + 1), v(i + 1, j + 1), k); }
  bridge(x: number, w: number, h: number, t: number) { const W: RGB = [0.78, 0.80, 0.80]; this.box(x - 0.03, x + 0.03, h, h + t, -w * 0.8, w * 0.8, W, 3); this.box(x - 0.004, x + 0.004, h + t + 0.018, h + t + 0.062, -0.004, 0.004, W); this.box(x - 0.003, x + 0.003, h + t + 0.048, h + t + 0.052, -0.022, 0.022, W); this.box(x - 0.001, x + 0.001, h + t + 0.062, h + t + 0.066, -0.002, 0.002, [1, 0.3, 0.2], 1); for (const s of [-1, 1]) this.box(x - 0.022, x + 0.012, h + 0.022, h + 0.034, s * w * 0.8 - 0.006, s * w * 0.8 + 0.006, [0.86, 0.30, 0.05]); this.box(x - 0.0605, x - 0.0345, h + t + 0.006, h + t + 0.018, -0.0125, 0.0125, [0.06, 0.10, 0.16]); this.box(x - 0.022, x + 0.034, h + t, h + t + 0.018, -w * 1.05, w * 1.05, W); this.box(x + 0.031, x + 0.0345, h + t + 0.004, h + t + 0.014, -w, w, [1, 0.8, 0.45], 1); this.box(x - 0.06, x - 0.035, h, h + t + 0.03, -0.012, 0.012, [0.85, 0.42, 0.08]); }
}

/** The one ship being followed can afford individual containers. Dimensions are
 * fractions of hull length, in the same frame and at the same waterline as the fleet. */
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
  hawse(k);
  // Bays have a narrow gap between stacks, with fewer rows where the bow narrows.
  for (let bay = 0; bay < 18; bay++) {
    if (bay === 5 || bay === 6) continue;
    const start = -.448 + bay * .046, rows = bay < 16 ? 12 : bay === 16 ? 11 : 9;
    const levels = (bay === 0 || bay === 17 ? 4 : 6) + Math.floor(next() * 2);
    k.box(start, start + .044, deck, deck + .003, -.0055 * rows, .0055 * rows, grey);
    for (let r = 0; r < rows; r++) {
      const z = (r - rows / 2) * .011;
      const tracked = bay === BAY && r === Math.floor(rows/2);
      const stack = levels - (next() < .32 ? 1 : 0);
      const height = tracked ? 6 : stack;
      let c = colours[Math.floor(next() * colours.length)];
      for (let j = 0; j < height; j++) {
        const y = deck + .003 + j * .0095;
        if (next() < .63) c = colours[Math.floor(next() * colours.length)];
        k.box(start, start + .043, y, y + .0091, z, z + .0106, c, tracked && j === height-1 ? 5 : 4);
      }
    }
  }
  k.bridge(-.179, w, deck, .088);
  // Wheelhouse windows, bridge wings and deck rails.
  for (const sign of [-1, 1]) {
    const z = sign * .077;
    k.box(-.20, -.145, .139, .149, z - .001, z + .001, navy);
    k.box(-.206, -.141, .153, .155, z - .001, z + .001, white);
    for (let l = 0; l < 3; l++) {
      const y = .095 + .014 * l;
      k.box(-.208, -.15, y, y + .0018, sign * .062 - .002, sign * .062 + .002, white);
    }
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
  // Forward mast, anchor winch and stern deck.
  k.box(.42, .426, deck, .112, -.002, .002, white);
  k.box(.421, .424, .10, .102, -.017, .017, white);
  k.box(.421, .425, .112, .115, -.002, .002, [1,.75,.32], 1);
  k.box(.397, .419, deck, deck + .009, -.012, .012, grey);
  k.box(-.485, -.449, deck, deck + .01, -.024, .024, yellow);
  return k;
}

/** Pipes, valve stations, walkways and mast lights for the existing liquid
 * and gas models. Only the ship in focus needs the detailed deck. */
function deckGear(k: Kit, gas: boolean) {
  const steel: RGB = [.29, .35, .37], cream: RGB = [.85, .83, .72], gold: RGB = [.92, .4, .035];
  const white: RGB = [.9, .92, .96], deck = gas ? .062 : .05, base = gas ? .140 : .077;
  for (const sign of [-1, 1]) {
    const z = sign * .074;
    k.box(-.463, .306, deck, deck + .003, z-.004, z+.004, steel);
    k.box(-.46, .304, deck + .009, deck + .0105, z-.001, z+.001, cream);
    for (let x = -.455; x < .3; x += .023) k.box(x, x+.001, deck, deck+.010, z-.001, z+.001, cream);
    // Twin deck lines on transverse trestles.
    for (let j = 0; j < 3; j++) {
      const o = sign * (.0025 + j * .0052);
      k.box(-.365, .327, base, base+.0038, o-.00185, o+.00185, j === 1 ? gold : cream);
    }
    const a = sign * .015;
    k.box(-.365, .327, base+.009, base+.0105, a-.001, a+.001, gold);
    for (let x = -.363; x < .329; x += .023) k.box(x,x+.001,base,base+.009,a-.001,a+.001,white);
    k.box(-.435, -.384, deck+.061, deck+.068, z-.001, z+.001, [.023,.068,.096]);
    k.box(-.397,-.392,deck+.081,deck+.085,z-.002,z+.002, sign > 0 ? [.06,.82,.39] : [.98,.12,.02], 1);
    // Two mooring winches and the bridge side platforms.
    for (const x of [-.482, .368]) {
      const side = sign * .033;
      k.box(x, x+.018, deck, deck+.006, side-.009, side+.009, steel);
      k.box(x+.004, x+.014, deck+.006, deck+.012, side-.006, side+.006, cream);
    }
  }
  for (let j=0;j<5;j++) {
    const x = -.353 + .165*j;
    k.box(x-.003,x+.003,deck,base,-.012,.012,steel);
    k.box(x-.006,x+.006,base-.005,base,-.018,.018,cream);
    k.box(x-.002,x+.002,base+.004,base+.014,-.002,.002,steel);
    k.box(x-.005,x+.005,base+.014,base+.016,-.005,.005,[.64,.045,.02]);
  }
  if (gas) for (let j=0;j<4;j++) {
    const x = -.27 + j * .165;
    for (let i=0;i<32;i++) {
      const edge = (a: number, h: number) => [x+.0732*Math.cos(a),deck+h,.0732*Math.sin(a)];
      const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
      k.quad(edge(a,0),edge(a,.006),edge(b,.006),edge(b,0),[.05,.26,.35]);
    }
  } else {
    for (let j=0;j<8;j++) {
      const x = -.322+j*.086;
      for(const z of [-.042,.042]) {
        k.box(x-.017,x+.017,deck+.001,deck+.007,z-.015,z+.015,[.6,.18,.065]);
        k.box(x-.008,x+.008,deck+.007,deck+.012,z-.008,z+.008,cream);
      }
    }
  }
  k.box(.398,.403,deck,deck+.076,-.002,.002,cream);
  k.box(.397,.404,deck+.076,deck+.081,-.003,.003,[1,.83,.47],1);
  k.box(.318,.37,deck,deck+.012,-.026,.026,steel);
  k.box(-.471,-.445,deck+.087,deck+.116,-.014,.014,[.79,.28,.05]);
  k.box(-.472,-.444,deck+.112,deck+.125,-.0145,.0145,[.06,.08,.105]);
}
/** A short run of links descends from the hawse pipe on the starboard
 * bow. The waiting flag hides the chain once the vessel gets under way. */
function hawse(k: Kit) {
  const iron: RGB = [.036,.046,.048], brass: RGB = [.68,.49,.23];
  k.box(.427,.448,.025,.037,.026,.043,iron);
  for (let i=0; i<14; i++) {
    const t=i/13, x=.44+.057*t, y=.032-.043*t*t, z=.04+.013*t;
    const r=i%2 ? .0017 : .0027;
    k.box(x-.0033,x+.0033,y-r,y+r,z-.0028,z+.0028,i%2 ? iron : brass,6);
  }
}
function build(cls: number, detail = false) {
  const k = new Kit(), w = 0.078; let s = 11 + cls; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  if (cls === 0) { k.hull(w, 0.06, [0.05, 0.10, 0.17], [0.20, 0.12, 0.09]); const P: RGB[] = [[0.62, 0.09, 0.05], [0.05, 0.22, 0.44], [0.75, 0.36, 0.05], [0.62, 0.64, 0.62], [0.05, 0.34, 0.27], [0.70, 0.55, 0.12]]; for (let b = 0; b < 13; b++) { const x = -0.44 + b * 0.064; if (b === 3) continue; const nar = b > 11 ? 0.62 : 1; for (let q = 0; q < 6; q++) { const z = -w * 0.94 * nar + (q * w * 1.88 * nar) / 6, hh = 0.034 + 0.044 * r() + (b < 11 ? 0.018 : 0), c = P[Math.floor(r() * 6)], d = P[Math.floor(r() * 6)]; k.box(x, x + 0.055, 0.06, 0.06 + hh * 0.55, z + 0.001, z + (w * 1.88 * nar) / 6 - 0.001, c, 2); k.box(x, x + 0.055, 0.06 + hh * 0.55, 0.06 + hh, z + 0.001, z + (w * 1.88 * nar) / 6 - 0.001, d, 2); } } k.bridge(-0.215, w, 0.06, 0.105); }
  else if (cls === 1) { k.hull(w * 1.05, 0.05, [0.07, 0.07, 0.08], [0.33, 0.09, 0.05]); k.bridge(-0.41, w, 0.05, 0.07); k.box(-0.35, 0.4, 0.05, 0.06, -0.006, 0.006, [0.6, 0.6, 0.55]); k.box(-0.35, 0.4, 0.05, 0.057, 0.018, 0.024, [0.55, 0.55, 0.5]); k.box(-0.02, 0.0, 0.05, 0.068, -w * 0.95, w * 0.95, [0.7, 0.7, 0.65]); for (let i = 0; i < 5; i++) k.box(-0.3 + i * 0.13, -0.27 + i * 0.13, 0.05, 0.056, -w * 0.7, w * 0.7, [0.45, 0.14, 0.08]); }
  else if (cls === 2) { k.hull(w, 0.062, [0.10, 0.26, 0.40], [0.36, 0.38, 0.38]); k.bridge(-0.41, w, 0.062, 0.075); for (let i = 0; i < 4; i++) { k.dome(-0.27 + i * 0.165, 0.062, 0.073, [0.80, 0.83, 0.82], detail); } }
  else if (cls === 3) { k.hull(w, 0.052, [0.30, 0.08, 0.05], [0.30, 0.31, 0.29]); k.bridge(-0.42, w, 0.052, 0.07); for (let i = 0; i < 7; i++) { const x = -0.34 + i * 0.104; k.box(x, x + 0.072, 0.052, 0.068, -w * 0.62, w * 0.62, [0.42, 0.36, 0.22]); if (i % 2 && i < 6) { k.box(x + 0.084, x + 0.092, 0.052, 0.125, -0.005, 0.005, [0.85, 0.65, 0.15]); k.box(x + 0.084, x + 0.15, 0.121, 0.127, -0.004, 0.004, [0.85, 0.65, 0.15]); } } }
  else { k.hull(w, 0.06, [0.12, 0.20, 0.30], [0.7, 0.7, 0.7]); k.box(-0.49, 0.33, 0.06, 0.16, -w * 0.98, w * 0.98, [0.74, 0.77, 0.78]); k.box(-0.49, 0.331, 0.085, 0.1, -w * 0.985, w * 0.985, [0.06, 0.28, 0.42]); k.box(0.24, 0.36, 0.16, 0.178, -w * 1.02, w * 1.02, [0.8, 0.8, 0.8]); k.box(0.36, 0.3605, 0.164, 0.174, -w, w, [1, 0.8, 0.45], 1); }
  if (detail && (cls === 1 || cls === 2)) { deckGear(k, cls === 2); hawse(k); }
  return k;
}
/** Solid ship models for close views; far away the fleet is drawn as glyphs. */
export class Hulls {
  group = new Group(); private g: InstancedBufferGeometry[] = []; private close = new Map<number, number>(); private a: InstancedBufferAttribute[][] = []; readonly cap = 420; n: number[] = []; mat: ShaderMaterial;
  constructor(u: Record<string, IUniform>, own: Record<string, IUniform>) {
    this.mat = new ShaderMaterial({ side: DoubleSide, transparent: true, uniforms: { ...u, ...own }, vertexShader: /* glsl */ `attribute vec4 col; attribute vec4 p,d,q; uniform vec3 uCam,uSun; uniform float uPx,uTime; uniform vec4 uLift; varying vec3 vN,vC; varying float vG,vA,vS,vW,vF; varying vec3 vO,vM; void main(){ vO=position; vM=normal; vec3 n=normalize(p.xyz), f=normalize(d.xyz), r=cross(f,n); float L=p.w; float t=uTime*1.1+q.w*40.; vec3 x=position; x.y-=q.y*.012; float ro=sin(t)*.022,pi=cos(t*.8)*.010; x.y+=x.z*ro+x.x*pi; vec3 P=p.xyz+(f*x.x+n*x.y*1.25+r*x.z)*L; vN=normalize(f*normal.x+n*normal.y+r*normal.z); vC=col.rgb; vG=col.a; vA=q.x;
        if(col.a>5.5) {
          if(q.z<.5) { gl_Position=vec4(2.,2.,2.,1.); return; }
          vG=0.;
        } else if(col.a>4.5) {
          if(uLift.x>=${PICK} && d.w>.5) { gl_Position=vec4(2.,2.,2.,1.); return; }
          if(uLift.x==-1.) vG=4.;
        }
         vS=d.w; vW=q.z; vF=max(dot(n,uSun),-1.); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: /* glsl */ `varying vec3 vN,vC; varying float vG,vA,vS,vW,vF; varying vec3 vO,vM; uniform vec3 uSun; void main(){ float box=step(1.5,vG)*step(vG,2.5), house=step(2.5,vG), lamp=vG<1.5?vG:0.; vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float day=smoothstep(-.12,.2,vF); float l=max(dot(n,uSun),0.)*1.07*day+.05+.34*day*(.72+.28*vM.y); vec3 k=vC; float ax=abs(vM.x)>.5?vO.z:vO.x, fine=1.-smoothstep(.0014,.0060,fwidth(ax)+fwidth(vO.y));
        if(vS<-.5){
          // A missed call is a translucent section drawing of the existing
          // hull. No solid surfaces, running lights, wake or reflection.
          float plane=fract((vO.x+vO.y*.76)*44.);
          float stripe=step(.79,plane);
          float line=step(.93,fract(vO.y*68.));
          gl_FragColor=vec4(vec3(.18,1.22,1.64),vA*(.14+.27*stripe+.33*line));
          return;
        }
        if(vG>3.5){
          float side=step(abs(vM.y),.5), cell=fract((vO.y-.05)/.0095);
          float seam=smoothstep(.0,.14,min(cell,1.-cell));
          float rib=.90+.10*cos(ax*1730.);
          k*=mix(1.,mix(.40,rib,seam),side*fine);
          k*=mix(.60,1.,smoothstep(.046,.108,vO.y));
        }
        else if(box>.5){ k*=mix(1.,.80+.20*sin(ax*2300.),fine*step(abs(vM.y),.5)); float e=fract((vO.y-.06)/.0105); k*=mix(1.,mix(.45,1.,smoothstep(0.,.10,e)*(1.-smoothstep(.90,1.,e))),fine*step(abs(vM.y),.5)); k*=mix(1.,.62+.38*step(.03,abs(fract(vO.x/.0275+.5)-.5)),fine*step(.5,abs(vM.y))); }
        else if(house>.5){ vec2 g=vec2(ax/.0105,(vO.y-.05)/.0145), f=fract(g); float w=step(.22,f.x)*step(f.x,.78)*step(.42,f.y)*step(f.y,.78)*step(abs(vM.y),.5); k=mix(k,vec3(.06,.10,.14),w*fine); lamp=w*fine*.55*step(.35,fract(sin(dot(floor(g),vec2(12.9,78.2)))*437.)); }
        else k*=mix(1.,.90+.10*smoothstep(.0,.03,abs(fract(ax*11.)-.5)),fine*step(vO.y,.05));
        vec3 warm=mix(vec3(1.,.62,.36),vec3(1.),smoothstep(.02,.42,vF)); vec3 c=k*(l*mix(vec3(1.),warm,.49));
        c*=.46+.54*smoothstep(.003,.04,vO.y);
        c+=vec3(.006,.013,.024)*day*(1.-smoothstep(.02,.045,vO.y)); c+=vec3(1.,.66,.30)*lamp*((1.-day)*3.5+vW*.30); c=mix(c,vec3(.85,.08,.32)*(.35+l*.5),vW*(.22-.19*vS)); c*=1.+vS*.045; if(vG>4.5) c=vec3(1.,.51,.048)*(1.12+.55*max(0.,vM.y)); gl_FragColor=vec4(c,vA); }` });
    for (let c = 0; c < 5; c++) this.add(build(c), this.cap);
  }
  private add(k: Kit, capacity: number) {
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
    this.a.push([mk('p'), mk('d'), mk('q')]);
    g.instanceCount = 0;
    const m = new Mesh(g, this.mat);
    m.frustumCulled = false;
    m.renderOrder = 4;
    this.g.push(g);
    this.group.add(m);
    this.n.push(0);
  }
  begin() { this.n.fill(0); }
  push(c: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, a: number, laden: number, wait: number, sel: number, seed: number, aboard = false) {
    // Only the tracked vessel gets a detailed model. Share it across successive voyages.
    if (aboard && sel && c <= 2) {
      if (!this.close.has(c)) {
        this.close.set(c, this.g.length);
        this.add(c === 0 ? containerShip() : build(c, true), 1);
      }
      c = this.close.get(c)!;
    }
    const i = this.n[c], [P, D, Q] = this.a[c];
    if (i >= P.count) return;
    this.n[c]++;
    P.setXYZW(i, x, y, z, len);
    D.setXYZW(i, dx, dy, dz, sel);
    Q.setXYZW(i, a, laden, wait, seed);
  }
  end() {
    for (let c = 0; c < this.g.length; c++) {
      this.g[c].instanceCount = this.n[c];
      if (this.n[c]) for (const t of this.a[c]) t.needsUpdate = true;
    }
    this.group.visible = this.n.some((x) => x > 0);
  }
}

import { BufferAttribute, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NotEqualStencilFunc, ReplaceStencilOp, ShaderMaterial, Vector3, Vector4, type BufferGeometry, type IUniform } from 'three';
import { toXYZ, type World } from '../sim/data';
import { BASIN, COMMON } from './glsl';
import { BAY, bayX, hoist, LOAD_X, PICK, SET_DOWN } from './cargo';
import { Kit } from './hulls';
import { Shorelines } from './shorelines';

/** What the fragment shader draws on a block. */
const QUAY = 0, BOXES = 1, TOWER = 2, SHED = 3, TANK = 4, LIGHT = 5, ROCK = 6, CRANE = 7, PIPE = 8, FIXTURE = 9, DEPOT = 10;
/** x along the quay, z inland, base height, width, height, depth, kind, seed; all lengths in ship lengths */
type Part = [number, number, number, number, number, number, number, number];
type Parts = [Part[], Part[], Part[]];
interface Site { c: Vector3; e: Vector3; port: number; sea: number; pop: number; berths: number; parts: Parts | null; yard?: Parts }
const CAP = [16000, 700, 500];

const place = /* glsl */ `${BASIN}
attribute vec3 c,e; attribute vec4 l,s,col; attribute float seed; uniform float uLen,uRise; varying vec3 vN,vO,vS; varying vec4 vC; varying float vK,vR,vF,vY;
// s.w is set only for a container ship actually berthed beneath the
// gantry. The shadow, load, trolley and cables share one hoist cycle.
uniform float uCraneMotion;
uniform vec4 uLift,uGantry;
bool trackedCrane() {
  vec3 d=c-uGantry.xyz;
  return uLift.x>=0. && abs(l.x-uGantry.w)<.001 && dot(d,d)<1e-12 && s.w>.5;
}
uniform vec4 uMeter, uMeterSite;
varying vec2 vCell;
varying float vGauge;
bool measuring() {
  vec3 delta = c-uMeterSite.xyz;
  return uMeter.x>0. && abs(l.w-uMeter.x)<.1 && dot(delta,delta)<1e-12;
}
vec3 part() {
  vec3 p=position;
  // A liquid terminal has loading arms. A bulk or vehicle berth has
  // an open apron. Inactive instances disappear in both shadow passes.
  if(l.w>6.5 && s.w<0.) return vec3(0.);
  if(l.w>6.5 && col.a>.1 && col.a<.4) {
    float t=fract(uTime*uCraneMotion*.105+l.x*.81);
    float across=smoothstep(.15,.43,t)-smoothstep(.64,.94,t);
    float lift=smoothstep(.025,.16,t)-smoothstep(.94,1.,t);
    float drop=smoothstep(.43,.515,t)-smoothstep(.545,.64,t);
    float z=mix(-.065,.184,across);
    float y=.025+.050*lift-.139*drop;
    if(trackedCrane()){
      z=uLift.y;
      y=uLift.z;
      if(col.a>.3){
        if(uLift.x<${PICK}) return vec3(0.);
        // After release the load stays on the quay.
        if(uLift.x>=${SET_DOWN}) y=-.079;
        p.y=.088+(p.y-.088)*.73;
      }
    } else if(col.a>.3 && (s.w<.5 || t>.53 || t<.02)) return vec3(0.);
    p.z+=mix(.169,z,s.w);
    if(p.y<.15) p.y+=mix(.076,y,s.w);
  }
  if(measuring()){
    if(l.w>3.5) p.y*=2.6;
    else if(s.w>floor(uMeter.y*100.+.5)){
      if(s.w>100. && s.w>floor(uMeter.z*100.+.5)) return vec3(0.);
      p.y*=.024;
    }
  }
  return p*s.xyz;
}
float site(out vec3 b,out vec3 a,out vec3 inl){
  inl=cross(c,e);
  b=normalize(c+(e*l.x+inl*l.y)*uLen);
  a=e;
  vec2 uv=uvOf(b);
  float g=bed(b,heightAt(uv));
  bool land=(l.w>1.5&&l.w<2.5)||l.w>9.5;
  if(land&&localCoast(b,coastAt(uv))<(l.w>9.5?.028:.004)) return -1.;
  return 1.+(land?max(g,.00027):(l.w<.5||l.w>5.5&&l.w<6.5?.00026:max(g,.00026+uLen*.022)));
}`;

/** Ports with cranes, yards and tanks, and the skylines of large cities. Built only near the camera. */
export class Harbours {
  group = new Group(); readonly u: Record<string, IUniform>; private sites: Site[] = []; private g: InstancedBufferGeometry[] = []; private at: Record<string, InstancedBufferAttribute>[] = []; private shown = ''; private clock = 0;
  private shores: Shorelines;
  private base = '';
  /** The other gantries keep their own cycles. Only this one synchronises
   * with the tracked load. Negative values return control to the fleet. */
  handle(port = -1, progress = -1) {
    const site = this.sites[port];
    if (!site || progress < 0) { this.u.uLift.value.x = progress; return; }
    const { c, berths } = site;
    this.u.uGantry.value.set(c.x,c.y,c.z,Harbours.offset(berths,0)+LOAD_X);
    const { t,z,height,phase } = hoist(progress);
    this.u.uLift.value.set(t,z,height,0);
    return phase;
  }
  private inland = new Vector3();
  /** Reconstruct the centre of the moving box from the same frame and
   * offsets the vertex shader uses. No GPU readback or screen sampling. */
  loadAnchor(port: number, out: Vector3) {
    const site = this.sites[port], lift = this.u.uLift.value;
    if (!site || lift.x < PICK) return false;
    const { c,e } = site, len = this.u.uLen.value;
    const inland = this.inland.crossVectors(c,e);
    const y = lift.x >= SET_DOWN ? -.079 : lift.z;
    out.copy(c).addScaledVector(e,this.u.uGantry.value.w*len).addScaledVector(inland,.055*len)
      .setLength(1.00026 + (.022 + (.0836+y)*1.24)*len)
      .addScaledVector(inland,(-.109 + lift.y)*len);
    return true;
  }
  /** Each cell in the illustrated yard represents one percentage point.
   * Keep the free port intact and change the layout only on entering or
   * leaving this view. Scrubbing days only changes uniforms. */
  private gaugeSite = -1;
  gauge(port = -1, kind: 'yard' | 'tanks' = 'yard', current = 1, previous = -1, compare = false) {
    const site = this.sites[port];
    const meter: Vector4 = this.u.uMeter.value;
    const model = !site ? 0 : kind === 'yard' ? BOXES : TANK;
    if (this.gaugeSite !== port || meter.x !== model) {
      this.shown = '';
      this.clock = 0;
      this.gaugeSite = site ? port : -1;
      if (site) this.u.uMeterSite.value.set(site.c.x, site.c.y, site.c.z, 1);
    }
    meter.set(model, current, previous, compare ? 1 : 0);
  }
  private yard(s: Site, parts: Parts): Parts {
    const boxes = parts[0].filter(b => b[6] !== BOXES);
    const { left, step } = this.storage(s);
    // 20 columns, 5 rows. Three spare columns show a rebound above
    // normal after a queue clears. Empty spare slots remain invisible.
    for (let i=0; i<115; i++) {
      const col = Math.floor(i/5), row = i%5;
      const x = left + step * (col + .5);
      const seed = i * .618034 % 1;
      boxes.push([x, .177+row*.101,0, step*.86, .0165*(2 + Math.floor(seed*3)), .083, BOXES, seed]);
    }
    return [boxes,parts[1],parts[2]];
  }
  private storage(s: Site) {
    const width = s.berths * 1.12 + .3;
    const oil = (this.w.gateways[s.port].w[1] ?? 1) > .2 ? .26 : .12;
    const left = width * (oil - .5) + .048;
    return { left, step: (width/2-left-.045)/23 };
  }
  private cranes: { port: number; slot: number }[] = [];
  private pipes: { port: number; slot: number; index: number }[] = [];
  private closed = new Set<number>();
  closures(ports: number[]) { this.closed = new Set(ports); }
  /** Change a single instance attribute when a ship moors or departs. */
  operate(berths: Map<number, number>, fittings?: Map<number, number>) {
    if (!this.group.visible) return;
    const attr = this.at[2].s;
    let dirty = false;
    for (let i = 0; i < this.cranes.length; i++) {
      const { port, slot } = this.cranes[i];
      const kind = ((fittings?.get(port) ?? 0) >> (4*slot)) & 15;
      const running = kind ? -1 : !this.closed.has(port) && ((berths.get(port) ?? 0) & (1 << slot)) ? 1 : 0;
      if (attr.getW(i) !== running) { attr.setW(i, running); dirty = true; }
    }
    if (dirty) attr.needsUpdate = true;
    const ep = this.at[0].s;
    let replaced = false;
    for (const { port, slot, index } of this.pipes) {
      const kind = ((fittings?.get(port) ?? 0) >> (4*slot)) & 15;
      const visible = kind === 1 || kind === 2 ? 1 : -1;
      if (ep.getW(index) !== visible) { ep.setW(index,visible); replaced = true; }
    }
    if (replaced) ep.needsUpdate = true;
  }
  constructor(readonly w: World, shared: Record<string, IUniform>, readonly detail: number, calm: boolean) {
    this.shores = new Shorelines(w.gateways.length);
    shared.uShore.value = this.shores.texture;
    this.u = { ...shared, uGantry: { value: new Vector4() }, uMeter: { value: new Vector4() }, uMeterSite: { value: new Vector4() },
      uCraneMotion: { value: calm ? 0 : 1 }, uLen: { value: 0.0012 }, uRise: { value: 0 } };
    const mat = new ShaderMaterial({ side: DoubleSide, uniforms: this.u, vertexShader: /* glsl */ `${COMMON} ${place}
      void main(){ vec3 b,a,i; float R=site(b,a,i); vec3 q=part(); q.y*=uRise; vec3 P=b*(R+(l.z*uRise+q.y)*uLen)+(a*q.x+i*q.z)*uLen; vN=normalize(a*normal.x+b*normal.y+i*normal.z); vO=vec3(q.x+s.x*.5,q.y,q.z+s.z*.5); vS=normal; vC=col;
      if(l.w>6.5 && col.a>.1 && col.a<.4 && uLift.x>=0.) {
        if(!trackedCrane()) vC=vec4(.11,.18,.21,0.);
        else if(col.a>.3) vC=vec4(mix(vec3(.64,.22,.022),vec3(1.,.54,.053),step(.8,col.r)),-1.);
        else vC=vec4(.26,.31,.32,0.);
      }
      if(l.w>7.5) vC=vec4(seed<.25?vec3(.11,.16,.19):seed<.52?vec3(.97,.51,.06):seed<.85?vec3(.63,.69,.69):vec3(1.,.73,.34),seed>.85?2.:0.);
      vK=l.w; vR=seed; vF=dot(b,uSun); vY=position.y;
      vCell=position.xz;
      vGauge=measuring() ? (l.w>3.5 ? position.y : s.w) : -2.; gl_Position=R<0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: /* glsl */ `varying vec3 vN,vO,vS; varying vec4 vC; varying float vK,vR,vF,vY; ${COMMON}
      uniform vec4 uMeter;
      varying float vGauge; varying vec2 vCell;
      vec3 paint(float h){ return h<.2?vec3(.55,.08,.05):h<.38?vec3(.04,.18,.38):h<.54?vec3(.70,.30,.05):h<.70?vec3(.58,.60,.58):h<.85?vec3(.04,.30,.24):vec3(.62,.46,.10); }
      void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float day=smoothstep(-.10,.18,vF), night=1.-smoothstep(-.06,.12,vF); vec3 c=vec3(.5),glow=vec3(0.); float top=step(.5,vS.y), side=abs(vS.x)>.5?vO.z:vO.x;
        if(vK<.5){ vec2 p=vO.xz; c=vec3(.40,.40,.385)*(.88+.16*noise(vec3(p*34.,vR))); float w=fwidth(p.x)+.0015; c=mix(c,vec3(.75,.58,.10),top*(1.-smoothstep(.0,w,abs(p.y-.022)-.002))); c=mix(c,vec3(.25,.26,.265),top*smoothstep(.5,.0,abs(fract(p.y/.115+.18)-.5)-.36)*step(.13,p.y)); vec2 m=fract(p/vec2(.27,.23))-.5; glow=vec3(1.,.62,.26)*exp(-dot(m,m)*14.)*.30*top; if(top<.5) c*=.7; }
        else if(vK<1.5){ vec3 z=vec3(.052,.0165,.021); vec3 id=floor(vO/z), f=fract(vO/z); if(top>.5) id.y=9.; else if(abs(vS.x)>.5) id.x=0.; c=paint(hash(id+vR*91.)); float seam=min(min(top>.5||abs(vS.z)>.5?min(f.x,1.-f.x)*2.4:1.,top>.5||abs(vS.x)>.5?min(f.z,1.-f.z):1.),top>.5?1.:min(f.y,1.-f.y)); c*=mix(.42,1.,smoothstep(.0,.14,seam))*(top>.5?.95:.86+.14*sin(side*1500.)*(1.-smoothstep(.0004,.0016,fwidth(side)))); }
        else if(vK<2.5){ float k=fract(vR*7.3); vec3 wall=k<.24?vec3(.12,.18,.23):k<.60?vec3(.66,.62,.55):k<.84?vec3(.48,.50,.51):vec3(.52,.36,.27); vec2 g=vec2(side/.0072,vO.y/.0092), id=floor(g), f=fract(g); float px=max(fwidth(g.x),fwidth(g.y)), fine=1.-smoothstep(.35,.95,px); float win=smoothstep(.12,.2,f.x)*smoothstep(.88,.8,f.x)*smoothstep(.2,.3,f.y)*smoothstep(.86,.78,f.y); c=mix(wall,k<.24?vec3(.16,.27,.36):vec3(.07,.11,.15),mix(.30,win,fine)); float on=step(.52,hash(vec3(id,vR*57.+floor(abs(vS.x)*3.)))); glow=mix(vec3(1.,.70,.36),vec3(.80,.90,1.),step(.8,hash(vec3(id.yx,vR))))*mix(.07+.32*pow(hash(vec3(vR*31.,1.,4.)),2.),win*on,fine)*1.5; if(top>.5){ c=wall*.72+.05; glow=vec3(0.); } c*=.62+.38*smoothstep(0.,.05,vO.y); }
        else if(vK<3.5){ c=mix(vec3(.62,.64,.64),vec3(.20,.33,.42),step(.6,vR)); c*=.88+.12*sin(vO.x*420.)*(1.-smoothstep(.001,.005,fwidth(vO.x))); if(top<.5){ float d=fract(vO.x/.05); c=mix(c,vec3(.14),smoothstep(.2,.24,d)*smoothstep(.8,.76,d)*step(vO.y,.026)); } }
        else if(vK<4.5){ c=vec3(.45,.5,.5)*(.93+.07*step(.5,vY)); c=mix(c,vec3(.52,.22,.12),step(.93,vY)*(1.-top)); }
        else if(vK<5.5){ c=mix(vec3(.85),vec3(.72,.08,.06),step(.5,fract(vY*2.5+.1))); glow=vec3(1.,.86,.55)*step(.86,vY)*9.*pow(.5+.5*sin(uTime*1.7+vR*9.),12.); }
        else if(vK<6.5) c=vec3(.24,.23,.21)*(.7+.6*noise(vO*90.));
        float under=0.; if(vK<.5) under=1.-smoothstep(.108,.118,vO.y); else if(vK>5.5&&vK<6.5) under=1.-smoothstep(.080,.090,vO.y);
        if(vK<6.5) { c=mix(c,vec3(.03,.13,.17),under*.9); glow*=1.-under; }
        if(vK>6.5) {
          c=vC.rgb;
          vec3 t=vR<.33?vec3(.62,.10,.06):vR<.66?vec3(.10,.28,.46):vec3(.40,.48,.52);
          c=mix(c,t,step(.5,vC.a)*(1.-step(1.5,vC.a)));
          glow=vec3(1.,.84,.58)*step(1.5,vC.a)*1.8;
          if(vK<7.5 && vY<.019 && vC.a>=0.) {
            float band=step(.51,fract((vO.z+vO.y)*115.));
            c=mix(vec3(.055,.067,.08),vec3(.45,.225,.025),band*step(.008,vY)*(1.-top));
          }
          if(vK>9.5) {
            c=mix(vec3(.16,.23,.27),vec3(.51,.52,.49),vR);
            float d=fract(side/.054);
            float door=step(.25,d)*step(d,.73)*step(vY,.56)*(1.-top);
            c=mix(c,vec3(.08,.095,.105),door);
            float sky=step(.875,fract(vO.x/.044))*top;
            c*=1.-.32*sky;
            glow=(door*.95+sky*.27)*vec3(1.,.51,.18);
          }
        }
        vec3 warm=mix(vec3(1.,.55,.30),vec3(1.,.96,.90),smoothstep(0.,.4,vF)); float d=max(dot(n,uSun),0.); vec3 o=c*(warm*d*1.55*day+vec3(.52,.60,.72)*.72*day*(.6+.4*n.y)+vec3(.05,.07,.11)*(vK>1.5&&vK<2.5?.45:1.)); vec3 V=normalize(uCam); if(vK>1.5&&vK<2.5&&fract(vR*7.3)<.24) o+=vec3(.30,.45,.62)*day*.22*(1.-top); o+=(glow+c*vec3(1.,.66,.34)*(vK<1.5||vK>2.5?.10:.03))*night; if(vGauge>-.5) {
          vec3 gold=vec3(1.,.51,.075), blue=vec3(.07,.76,1.);
          vec3 primary=mix(gold,blue,uMeter.w), other=mix(blue,gold,uMeter.w);
          if(vK<1.5){
            float edge=max(abs(vCell.x),abs(vCell.y));
            float rim=smoothstep(.435,.49,edge);
            bool full=vGauge<=floor(uMeter.y*100.+.5);
            bool before=vGauge<=floor(uMeter.z*100.+.5);
            if(full){
              // Retain the colours and seams of the original containers.
              o=o*1.25+primary*(.035+.16*rim);
              if(vGauge>100. || (uMeter.z>=0. && !before)) o+=primary*(.32+.72*rim);
            } else {
              float hatch=step(.73,fract((vCell.x+vCell.y)*3.));
              o=vec3(.008,.025,.048)+primary*(.48*rim+.08*hatch);
              if(before) o=vec3(.008,.022,.038)+other*(rim*1.35+.18+.12*hatch);
            }
          } else {
            // Tops stay dark and the bright line marks the liquid level.
            float f=clamp(vGauge,0.,1.);
            float width=clamp(fwidth(f),.004,.021);
            float full=1.-smoothstep(uMeter.y-width,uMeter.y+width,f);
            float rim=1.-smoothstep(width,width*2.,abs(f-uMeter.y));
            float past=1.-smoothstep(width,width*2.,abs(f-uMeter.z));
            vec3 tint=mix(vec3(.015,.048,.075),primary*(.34+.31*d+.10*day),full);
            tint*=.86+.14*step(.5,fract(vY*10.));
            tint+=other*past*1.55+primary*rim*1.3;
            // A fixed white datum makes the empty part of the tank legible.
            tint+=vec3(.9,1.,1.)*smoothstep(.968,.985,vY);
            float rail=smoothstep(.455,.49,length(vCell));
            o=mix(.08*o+tint,vec3(.075,.115,.13)*(.57+.23*d)+vec3(.33,.51,.57)*rail,top);
          }
        }
        if(vC.a<-.5) o=vC.rgb*(.76+.22*d+.24*top);
        gl_FragColor=vec4(o,1.); }` });
    // shadows are the same shapes flattened along the sunlight; the stencil keeps overlaps from doubling up
    const shade = new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: false, stencilWrite: true, stencilFunc: NotEqualStencilFunc, stencilRef: 1, stencilZPass: ReplaceStencilOp, uniforms: this.u, vertexShader: /* glsl */ `${COMMON} ${place} varying float vA;
      void main(){ vec3 b,a,i; float R=site(b,a,i); vec3 v=part(); float y=(l.z+v.y)*uRise; vec3 q=a*v.x+i*v.z; float up=max(dot(b,uSun),.22); vec3 flat_=uSun-b*dot(uSun,b); vec3 P=b*(R+uLen*.0016)+(q-flat_/up*y)*uLen; vA=smoothstep(.0,.2,dot(b,uSun))*uRise; gl_Position=R<0.||l.w<.5||l.w>5.5&&l.w<6.5?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.); }`, fragmentShader: `varying float vA; void main(){ gl_FragColor=vec4(.005,.012,.025,.50*vA); }` });
    const k = new Kit(); k.box(-0.5, 0.5, 0, 1, -0.5, 0.5, [0, 0, 0]); const cyl = new CylinderGeometry(0.5, 0.5, 1, 14, 1).toNonIndexed().translate(0, 0.5, 0);
    this.make([k.p, k.n, k.c], CAP[0], mat, shade); this.make([[...cyl.attributes.position.array], [...cyl.attributes.normal.array], new Array(cyl.attributes.position.count * 4).fill(0)], CAP[1], mat, shade); const c = crane(); this.make([c.p, c.n, c.c], CAP[2], mat, shade);
  }
  private make([p, n, c]: number[][], cap: number, mat: ShaderMaterial, shade: ShaderMaterial) {
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); g.setAttribute('col', new BufferAttribute(new Float32Array(c), 4));
    const mk = (name: string, size: number) => { const t = new InstancedBufferAttribute(new Float32Array(cap * size), size); t.setUsage(DynamicDrawUsage); g.setAttribute(name, t); return t; };
    this.at.push({ c: mk('c', 3), e: mk('e', 3), l: mk('l', 4), s: mk('s', 4), seed: mk('seed', 1) }); g.instanceCount = 0; this.g.push(g);
    const m = new Mesh(g as BufferGeometry, mat), d = new Mesh(g as BufferGeometry, shade); m.frustumCulled = d.frustumCulled = false; d.renderOrder = 3; this.group.add(m, d);
  }
  async load(base: string) {
    this.base = base;
    const r = await fetch(`${base}data/places.json`); if (!r.ok) throw new Error('Could not load places.json'); const { ports, cities } = (await r.json()) as { ports: [number, number, number][]; cities: [number, number, number][] };
    const frame = (lon: number, lat: number, sea: number) => { const c = new Vector3(...(toXYZ(lon, lat, [0, 0, 0]) as [number, number, number])), east = new Vector3(c.z, 0, -c.x).normalize(), north = new Vector3().crossVectors(c, east), a = (sea * Math.PI) / 180, inland = east.multiplyScalar(-Math.sin(a)).addScaledVector(north, -Math.cos(a)); return { c, e: new Vector3().crossVectors(inland, c).normalize() }; };
    ports.forEach(([lon, lat, sea], i) => { const n = this.w.gateways[i].calls; this.sites.push({ ...frame(lon, lat, sea), port: i, sea, pop: 0, berths: n > 60000 ? 4 : n > 15000 ? 3 : 2, parts: null }); });
    cities.forEach(([lon, lat, pop], i) => this.sites.push({ ...frame(lon, lat, (i * 47) % 90), port: -1, sea: 0, pop, berths: 0, parts: null }));
  }
  /** A berth number is an order of assignment, starting at the centre. */
  static offset(berths: number, slot: number) {
    const middle = Math.floor(berths / 2);
    const index = slot === 0 ? middle : slot <= middle ? slot - 1 : slot;
    return (index - (berths - 1) / 2) * 1.12;
  }
  /** A close view tracks the first berth in the same frame used by the hull.
   * Other angles look inland across the working yard and tank farm. */
  frame(port: number, angle: 'berth' | 'crane' | 'yard' | 'tanks' | 'wide', portrait: boolean) {
    const s = this.sites[port];
    if (!s) return;
    const width = s.berths * .56 + .15, x = angle === 'berth' ? Harbours.offset(s.berths, 0)
      : angle === 'tanks' ? -.8 * width : angle === 'yard' ? .19 * width : 0;
    const { left, step } = this.storage(s);
    const focus = angle === 'yard' ? left + 10.5 * step
      : angle === 'crane' ? Harbours.offset(s.berths,0) + LOAD_X : x;
    const z = angle === 'crane' ? -.012 : angle === 'berth' ? -.09 : angle === 'wide' ? .09 : .42;
    const p = s.c.clone().addScaledVector(s.e, .0011*focus)
      .addScaledVector(new Vector3().crossVectors(s.c, s.e), .0011*z).normalize();
    const [range, tilt, turn, lift] = angle === 'berth' ? [.0024,1.424,-27,.00038]
      : angle === 'crane' ? [.00068,1.15,-66,.00039]
      : angle === 'tanks' ? [.00198,1.14,22,.00034]
      : angle === 'yard' ? [step*.042,.65,-5,.00032]
      : [.0011*width*4.1,1.26,-34,.00036];
    return { lon: Math.atan2(p.x,p.z)*180/Math.PI, lat: Math.asin(p.y)*180/Math.PI,
      heading: (s.sea + turn) % 360 - 180, dist: 1 + range * (portrait ? 1.14 : 1), tilt, elevation: lift };
  }
  /** position and heading of a ship alongside, or false if the port has no such berth */
  berth(port: number, slot: number, len: number, p: Vector3, d: Vector3) { const s = this.sites[port]; if (!s || slot >= s.berths) return false; d.copy(s.e); p.copy(s.c).addScaledVector(s.e, Harbours.offset(s.berths, slot) * len).addScaledVector(new Vector3().crossVectors(s.c, s.e), -.119 * len).normalize(); return true; }
  /** a camera position that looks across the water at the quay */
  view(port: number) { const s = this.sites[port]; return s && { lon: (Math.atan2(s.c.x, s.c.z) * 180) / Math.PI, lat: (Math.asin(s.c.y) * 180) / Math.PI, dist: 1.0105, tilt: 1.12, heading: ((s.sea + 145 + 540) % 360) - 180 }; }
  private build(s: Site): NonNullable<Site['parts']> {
    const box: Part[] = [], tank: Part[] = [], crane: Part[] = []; let q = 77 + (s.port >= 0 ? s.port * 131 : Math.round(s.c.x * 9999) + 12000); const r = () => ((q = (q * 16807) % 2147483647) / 2147483647); r(); r();
    if (s.port >= 0) {
      const W = s.berths * 1.12 + 0.3, x0 = -W / 2, D = 0.92, g = this.w.gateways[s.port], wet = g.w[1] ?? 1, put = (x: number, z: number, w: number, h: number, d: number, k: number, y = 0) => box.push([x, z, y, w, h, d, k, r()]);
      put(0, D / 2 - 0.02, W, 0.14, D, QUAY, -0.118); const oil = wet > 0.2 ? 0.26 : 0.12, xo = x0 + W * oil;
      for (let slot = 0; slot < s.berths; slot++) {
        const centre = Harbours.offset(s.berths, slot);
        // A short pipe rack and a pair of articulated shore manifolds
        // occupy the apron only alongside a tanker or gas carrier.
        box.push([centre,.057,0,.39,.021,.076,PIPE,.1]);
        for (const side of [-1,1]) {
          const x = centre+side*.056;
          box.push([x,.061,.021,.014,.113,.016,PIPE,.62],
            [x,.012,.123,.014,.011,.115,PIPE,.37],
            [x,-.042,.045,.009,.079,.011,PIPE,.63],
            [x,-.053,.042,.013,.012,.03,PIPE,.34],
            [x,.061,.134,.016,.005,.017,PIPE,.95]);
        }
        for (const edge of [-.47,-.23,.23,.47]) {
          box.push([centre+edge,-.021,-.021,.028,.049,.016,FIXTURE,.1],
            [centre+edge,-.005,0,.017,.013,.013,FIXTURE,.43]);
        }
        // Floodlight masts at the ends of the container rows.
        const x = centre+.516;
        if (x>xo) box.push([x,.674,0,.007,.155,.007,FIXTURE,.15],
          [x,.674,.151,.052,.009,.009,FIXTURE,.67],
          [x,.668,.149,.046,.006,.005,FIXTURE,.92]);
        // Keep the trolley clear of the bridge and foremast.
        for (const bay of [2, 8, 13, BAY]) {
          const x = centre + .96 * bayX(bay);
          if (x > xo + .035) crane.push([x, .055, 0, 1, 1.24, 1, CRANE, ((s.port * 7) % 3) / 3 + .05]);
        }
      }
      for (let x = xo + 0.2; x < x0 + W - 0.12; x += 0.30) for (let z = 0.2; z < 0.62; z += 0.115) if (r() < 0.9) for (let i = 0; i < 2; i++) put(x - 0.066 + i * 0.132, z, 0.104, 0.0165 * (1 + Math.floor(r() * 4.4)), 0.084, BOXES);
      for (let x = xo + 0.2; x < x0 + W - 0.15; x += 0.34) put(x, 0.76, 0.27, 0.036 + r() * 0.02, 0.13, SHED);
      for (let x = x0 + 0.09; x < xo - 0.02; x += 0.125) for (let z = 0.2; z < 0.8; z += 0.13) { const d = 0.07 + r() * 0.035; tank.push([x, z, 0, d, 0.03 + r() * 0.03, d, TANK, r()]); }
      const bx = x0 - 0.12, len = 0.75; put(bx, -len / 2 + 0.1, 0.045, 0.11, len, ROCK, -0.09); put(bx + W * 0.16, -len + 0.1, W * 0.32, 0.11, 0.045, ROCK, -0.09); tank.push([bx + W * 0.32, -len + 0.1, 0, 0.026, 0.12, 0.026, LIGHT, r()]);
    } else {
      const n = Math.round(Math.min(820, 130 + s.pop * 62) * this.detail), R = 0.34 + 0.30 * Math.sqrt(s.pop), cell = 0.066, used = new Set<string>(), near = this.sites.filter((p) => p.port >= 0 && p.c.distanceToSquared(s.c) < 1e-4), v = new Vector3(), up = new Vector3().crossVectors(s.c, s.e), top = Math.min(1, 0.32 + Math.sqrt(s.pop / 12));
      for (let i = 0; i < n * 3 && box.length < n; i++) {
        const a = r() * 6.2832, d = R * Math.pow(r(), 0.72), ix = Math.round((d * Math.cos(a)) / cell), iz = Math.round((d * Math.sin(a)) / cell), key = ix + ',' + iz; if (used.has(key) || ix % 5 === 0 || iz % 6 === 0) continue; used.add(key); const x = ix * cell, z = iz * cell;
        v.copy(s.c).addScaledVector(s.e, x * 0.0012).addScaledVector(up, z * 0.0012).normalize(); if (near.some((p) => { const o = v.clone().sub(p.c), X = o.dot(p.e) / 0.0012, Z = o.dot(new Vector3().crossVectors(p.c, p.e)) / 0.0012; return Math.abs(X) < p.berths * 0.56 + 0.25 && Z > -0.4 && Z < 1; })) continue;
        const f = Math.exp((-d * d) / (R * R * 0.16)), h = 0.016 + 0.022 * r() + top * f * 0.27 * Math.pow(r(), 1.7), slim = h > 0.11 ? 0.8 : 1, w = (0.044 + r() * 0.020) * slim, dd = (0.044 + r() * 0.020) * slim, seed = r(); box.push([x, z, -0.02, w, h + 0.02, dd, TOWER, seed]); if (h > 0.10) { box.push([x, z, h, w * 0.62, h * 0.22, dd * 0.62, TOWER, seed]); if (r() < 0.5) box.push([x, z, h * 1.22, 0.0035, 0.045, 0.0035, SHED, 0.1]); }
      }
    }
    return [box, tank, crane];
  }
  private target = new Vector3();
  private xyz = [0, 0, 0];
  private terminal = -1;
  private basin(alt: number, len: number, lon: number, lat: number) {
    const { uPort, uQuay, uDeck } = this.u;
    uPort.value.w = 0;
    this.terminal = -1;
    if (alt > .025 || uDeck.value.lengthSq() > .5) return;
    this.target.fromArray(toXYZ(lon, lat, this.xyz));
    let closest: Site | undefined, min = .008 ** 2;
    for (let i = 0; i < this.w.gateways.length; i++) {
      const site = this.sites[i], d = this.target.distanceToSquared(site.c);
      if (d < min) { closest = site; min = d; }
    }
    if (!closest) return;
    this.terminal = closest.port;
    const { c, e, berths } = closest;
    this.u.uShoreK.value = this.shores.show(closest.port, this.base) ? Math.min(1, (.025 - alt) / .012) : 0;
    uPort.value.set(c.x, c.y, c.z, len);
    uQuay.value.set(e.x, e.y, e.z, .56 * berths + .15);
  }
  update(dt: number, cam: Vector3, alt: number, len: number, view: { lon: number; lat: number }) {
    this.basin(alt, Math.min(.0026, len), view.lon, view.lat);
    this.u.uLen.value = Math.min(0.0026, len); const want = Math.max(0, Math.min(1, (0.40 - alt) / 0.14)); this.u.uRise.value += (want - this.u.uRise.value) * Math.min(1, dt * 4); this.group.visible = this.u.uRise.value > 0.01; if (!this.group.visible || (this.clock -= dt) > 0) return; this.clock = 0.35;
    const reach = Math.min(0.42, 0.035 + alt * 2.4), n = cam.clone().normalize(), near = this.sites.map((s, i) => [s.c.distanceTo(n), i] as const).filter((x) => x[0] < reach).sort((a, b) => a[0] - b[0]).slice(0, 70);
    const terminal = alt<.018 ? this.terminal : -1;
    const key = terminal + '/' + near.map((x) => x[1]).sort((a, b) => a - b).join();
    if (key === this.shown) return;
    this.shown = key;
    const N = [0, 0, 0];
    this.cranes = [];
    this.pipes = [];
    for (const [, i] of near) {
      const s = this.sites[i];
      const parts = s.parts ??= this.build(s);
      const measured = s.port >= 0 && this.gaugeSite === s.port && this.u.uMeter.value.x === BOXES;
      const sets: Parts = [...(measured ? (s.yard ??= this.yard(s,parts)) : parts)];
      // Reuse the box batch. Only the terminal nearest the point of
      // interest needs a distribution district at street scale.
      if (s.port >= 0 && s.port === terminal) {
        const row = s.berths+1, boxes = sets[0].slice();
        let seed = 798+s.port*73;
        const random = () => (seed = seed*16807%2147483647)/2147483647;
        for(let z=0;z<6;z++) for(let x=-row; x<row; x++) {
          if (random()<.17+z*.065) continue;
          const cx = (x+.5)*.48, cz = .94+(z+.5)*.36;
          boxes.push([cx,cz,0,.24+random()*.13,.035+random()*.034,.13+random()*.08,DEPOT,random()]);
        }
        sets[0] = boxes;
      }
      let cell = 0;
      sets.forEach((list, m) => {
        const A = this.at[m];
        for (const p of list) {
          const k = N[m];
          if (k >= CAP[m]) break;
          N[m]++;
          A.c.setXYZ(k, s.c.x, s.c.y, s.c.z);
          A.e.setXYZ(k, s.e.x, s.e.y, s.e.z);
          A.l.setXYZW(k, p[0], p[1], p[2], p[6]);
          A.s.setXYZW(k, p[3], p[4], p[5], measured && p[6] === BOXES ? ++cell : 0);
          A.seed.setX(k, p[7]);
          if (p[6] === CRANE || p[6] === PIPE) {
            let slot = 0;
            while (slot < s.berths && Math.abs(Harbours.offset(s.berths, slot) - p[0]) > .56) slot++;
            if (p[6] === CRANE) this.cranes.push({ port: s.port, slot });
            else this.pipes.push({ port: s.port, slot, index: k });
          }
        }
      });
    }
    N.forEach((x, m) => { this.g[m].instanceCount = x; for (const t of Object.values(this.at[m])) t.needsUpdate = true; });
  }
}
/** Ship-to-shore gantry crane; the boom reaches over the water (negative z). Alpha 1 takes the port's colour, 2 is a lamp. */
function crane() {
  const k = new Kit(), g: [number, number, number] = [0.3, 0.32, 0.34], b = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, a = 1) => k.box(x0, x1, y0, y1, z0, z1, g, a), t = 0.0045;
  for (const x of [-0.042, 0.042]) { for (const z of [-0.035, 0.05]) b(x - t, x + t, 0, 0.2, z - t, z + t); b(x - t, x + t, 0.075, 0.084, -0.035, 0.05); b(x - 0.009, x + 0.009, 0, 0.008, -0.05, 0.065, 0); b(x * 0.4 - 0.003, x * 0.4 + 0.003, 0.2, 0.212, -0.2, 0.13); b(x * 0.45 - 0.003, x * 0.45 + 0.003, 0.2, 0.285, -0.037, -0.031); }
  for (const z of [-0.035, 0.05]) b(-0.042, 0.042, 0.19, 0.2, z - t, z + t); for (let i = 0; i < 9; i++) b(-0.019, 0.019, 0.202, 0.206, -0.195 + i * 0.04, -0.192 + i * 0.04);
  b(-0.02, 0.02, 0.28, 0.286, -0.038, -0.03); b(-0.024, 0.024, 0.212, 0.238, 0.052, 0.1, 0);
  const rail: [number,number,number]=[.47,.22,.025];
  for (const x of [-.042,.042]) {
    for (const z of [-.035,.050]) {
      k.box(x-.011,x+.011,0,.009,z-.014,z+.014,[.06,.08,.09]);
      k.box(x-.009,x+.009,.009,.017,z-.013,z+.013,rail);
    }
    const side = x<0 ? -1 : 1;
    k.box(x-.007,x+.007,.084,.085,-.04,.056,[.21,.26,.27]);
    k.box(x+.007*side-.0006,x+.007*side+.0006,.092,.093,-.04,.056,rail);
    for(const z of [-.04,-.009,.024,.056]) k.box(x+.007*side-.0005,x+.007*side+.0005,.085,.092,z-.0005,z+.0005,rail);
    // Narrow wind braces leave a clear opening around the suspended load.
    for(const [a,b] of [[-.035,.05],[.05,-.035]]) {
      k.quad([x,.093,a],[x,.097,a],[x,.184,b],[x,.18,b],g,1);
    }
  }
  k.box(-.023,.023,.276,.279,-.033,-.027,rail);
  k.box(-.009,.009,.287,.29,-.036,-.032,[1,.055,.01],2);
  b(-0.011, 0.011, 0.182, 0.199, -0.12, -0.098, .25);
  for (const x of [-.009, .009]) b(x - .0009, x + .0009, .1, .19, -.11, -.108, .25);
  k.box(-.024, .024, .088, .1, -.119, -.099, [.9, .36, .04], .25);
  k.box(-.021, .021, .076, .088, -.115, -.103, [.96, .44, .045], .35);
  for (let x = -.019; x < .021; x += .003) k.box(x, x+.00065, .076, .088, -.1156, -.1024, [.62,.22,.02], .35);
  const rope = (z0: number, y0: number, z1: number, y1: number) => { for (const x of [-0.018, 0.018]) k.quad([x, y0, z0], [x, y0 + 0.003, z0], [x, y1 + 0.003, z1], [x, y1, z1], g, 1); }; rope(-0.034, 0.284, -0.185, 0.212); rope(-0.034, 0.284, -0.11, 0.212); rope(-0.034, 0.284, 0.12, 0.212);
  for (const z of [-0.19, -0.1, 0.02]) k.box(-0.012, 0.012, 0.198, 0.2, z, z + 0.006, [1, 0.95, 0.8], 2); return k;
}

import { AdditiveBlending, type IUniform, BufferAttribute, DataTexture, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NearestFilter, NormalBlending, RGBAFormat, ShaderMaterial, Vector2, Vector3 } from 'three';
import type { World } from '../sim/data';
import type { Detour } from './detour';

const quad = () => { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const EXPAND = /* glsl */ `
vec4 expand(vec3 a, vec3 b, float side, float along, float px, vec2 res){
  vec4 A=projectionMatrix*modelViewMatrix*vec4(a,1.), B=projectionMatrix*modelViewMatrix*vec4(b,1.);
  vec2 d=(B.xy/B.w-A.xy/A.w)*res; float l=length(d); d=l>1e-5?d/l:vec2(1.,0.); vec4 P=mix(A,B,along); vec2 n=vec2(-d.y,d.x);
  P.xy+=(n*side*px)/res*2.*P.w; return P; }`;

/** Sea lanes. Width and brightness follow traffic; magenta marks lanes that gained traffic. */
export class Lanes {
  mesh: Mesh; mat: ShaderMaterial; private tex: DataTexture; private now: Float32Array; private to: Float32Array; private base: Float32Array; private moving = 0;
  constructor(w: World, res: Vector2, cam: Vector3, uAtlas: IUniform<number>) {
    const m = w.net.km.length, W = 128, H = Math.ceil(m / W), data = new Float32Array(W * H * 4); this.tex = new DataTexture(data, W, H, RGBAFormat, FloatType); this.tex.minFilter = this.tex.magFilter = NearestFilter;
    this.now = new Float32Array(m); this.to = new Float32Array(m); this.base = new Float32Array(m);
    const a: number[] = [], b: number[] = [], e: number[] = [], X = w.net.xyz;
    for (let i = 0; i < m; i++) {
      const p = w.net.edges[2 * i] * 3, q = w.net.edges[2 * i + 1] * 3, n = Math.max(1, Math.ceil(w.net.km[i] / 260)), o = w.net.km[i] / 6371, so = Math.sin(o);
      const at = (t: number) => { const u = so > 1e-6 ? Math.sin((1 - t) * o) / so : 1 - t, v = so > 1e-6 ? Math.sin(t * o) / so : t; return [0, 1, 2].map((k) => (u * X[p + k] + v * X[q + k]) * 1.0008); };
      for (let k = 0; k < n; k++) { a.push(...at(k / n)); b.push(...at((k + 1) / n)); e.push(i); }
    }
    const g = quad(); g.setAttribute('a', new InstancedBufferAttribute(new Float32Array(a), 3)); g.setAttribute('b', new InstancedBufferAttribute(new Float32Array(b), 3)); g.setAttribute('e', new InstancedBufferAttribute(new Float32Array(e), 1)); g.instanceCount = e.length;
    this.mat = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTex: { value: this.tex }, uRes: { value: res }, uCam: { value: cam }, uAlt: { value: 1 }, uDim: { value: 1 }, uAtlas },
      vertexShader: `attribute vec3 a,b; attribute float e; uniform sampler2D uTex; uniform vec2 uRes; uniform vec3 uCam; uniform float uAlt,uAtlas; varying float vS,vI,vG,vLoss,vDash; ${EXPAND}
      void main(){ vec4 d=texelFetch(uTex,ivec2(int(mod(e,128.)),int(e/128.)),0); float v=d.x, s=pow(v,.55); vI=clamp(s*.115,0.,1.); float ref=max(d.y,1.2); vG=smoothstep(.18,1.1,(v-d.y)/ref)*smoothstep(.8,3.,v); vS=position.y; vI*=smoothstep(.0,.25,dot(normalize(a),normalize(uCam-a)));
      // Retain a faint, broken trace of the busiest abandoned lanes.
      vLoss=smoothstep(.72,1.,1.-v/ref)*smoothstep(4.,24.,d.y)*smoothstep(.05,.4,dot(normalize(a),normalize(uCam-a)));
      vDash=position.x*max(1.,floor(.5+length(a-b)*uRes.y/max(.05,length(uCam-a))*.15));
      float px=(.7+min(s,14.)*.24+vG*1.3)*mix(1.1,1.,smoothstep(.1,1.4,uAlt)); px*=1.-.25*uAtlas; if(v<.15) px=0.; px=max(px,1.6*vLoss); gl_Position=expand(a,b,position.y,position.x,px,uRes); }`,
      fragmentShader: `varying float vS,vI,vG,vLoss,vDash; uniform float uDim,uAtlas; void main(){ float c=1.-abs(vS); c=c*c*(3.-2.*c); vec3 k=mix(mix(vec3(.26,.72,.80),vec3(.065,.61,.89),uAtlas),vec3(1.,.22,.60),vG);
      float ghost=vLoss*smoothstep(.20,.35,abs(fract(vDash)-.5));
      gl_FragColor=vec4((k*(vI*.55+vG*(.95-.50*uAtlas))+vec3(.18,.30,.34)*ghost)*c*uDim,1.); }` });
    this.mesh = new Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  setBase(b: Float32Array) { this.base.set(b); }
  set(v: Float32Array, jump = false) { this.to.set(v); if (jump) this.now.set(v); this.moving = 4; }
  update(dt: number, alt: number) {
    this.mat.uniforms.uAlt.value = alt; if (this.moving <= 0) return; this.moving -= dt; const k = 1 - Math.exp(-dt * 1.6), d = this.tex.image.data as unknown as Float32Array;
    for (let i = 0; i < this.now.length; i++) { this.now[i] += (this.to[i] - this.now[i]) * k; d[4 * i] = this.now[i]; d[4 * i + 1] = this.base[i]; } this.tex.needsUpdate = true;
  }
}

/** One instanced draw for both remaining courses. Spacing follows accumulated
 * distance, so the marks run smoothly through bends in the shipping graph. */
export class Courses {
  private g = quad();
  private mat: ShaderMaterial;
  mesh: Mesh;
  constructor(res: Vector2, cam: Vector3) {
    this.mat = new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uRes: { value: res }, uCam: { value: cam }, uGate: { value: new Vector3() }, uT: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 a,b,info;
        uniform vec2 uRes;
        uniform vec3 uCam,uGate;
        varying float vSide,vKm,vNew,vFade;
        ${EXPAND}
        void main(){
          vSide=position.y;
          vKm=mix(info.x,info.y,position.x);
          vNew=info.z;
          vFade=smoothstep(0.,.16,dot(normalize(a),normalize(uCam-a)));
          // Leave a gap where the original route hits the closure.
          if(vNew<.5) vFade*=smoothstep(.022,.042,distance(mix(a,b,position.x),uGate));
          gl_Position=expand(a,b,vSide,position.x,mix(3.2,3.8,vNew),uRes);
        }`,
      fragmentShader: /* glsl */ `
        varying float vSide,vKm,vNew,vFade;
        uniform float uT;
        void main(){
          float p=abs(vSide);
          float dash=1.-smoothstep(.22,.31,abs(fract(vKm/235.)-.5));
          float wave=smoothstep(.46,.93,fract(vKm/1150.-uT*.8));
          float on=mix(dash*.7,smoothstep(vKm-550.,vKm+20.,uT*14200.),vNew);
          float core=1.-smoothstep(.25,.58,p);
          vec3 colour=mix(vec3(.72,1.3,1.65),vec3(1.6,.59,.08)+vec3(1.8,1.6,1.2)*wave,vNew);
          gl_FragColor=vec4(mix(vec3(.012,.024,.044),colour,core),on*vFade*(1.-smoothstep(.67,1.,p)));
        }`
    });
    this.mesh = new Mesh(this.g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
  }
  set(detour: Detour | null, gate: ArrayLike<number> | null) {
    if (gate) this.mat.uniforms.uGate.value.fromArray(gate);
    this.mesh.visible = !!detour;
    this.mat.uniforms.uT.value = 0;
    if (!detour) return;
    const a: number[] = [], b: number[] = [], info: number[] = [];
    const from = new Vector3(), to = new Vector3(), point = new Vector3();
    for (const [k, xyz] of [detour.original, detour.track.xyz].entries()) {
      let km = 0;
      for (let i = 3; i < xyz.length; i += 3) {
        from.fromArray(xyz, i - 3);
        to.fromArray(xyz, i);
        const distance = from.angleTo(to) * 6371;
        if (distance < 0.01) continue;
        const count = Math.ceil(distance / 75);
        for (let j = 0; j <= count; j++) {
          point.lerpVectors(from, to, j / count).setLength(1.003);
          if (j > 0) { b.push(point.x, point.y, point.z); info.push(km, km + distance / count, k); km += distance / count; }
          if (j < count) a.push(point.x, point.y, point.z);
        }
      }
    }
    const previous = this.g;
    this.g = quad();
    this.g.setAttribute('a', new InstancedBufferAttribute(Float32Array.from(a), 3));
    this.g.setAttribute('b', new InstancedBufferAttribute(Float32Array.from(b), 3));
    this.g.setAttribute('info', new InstancedBufferAttribute(Float32Array.from(info), 3));
    this.g.instanceCount = info.length / 3;
    this.mesh.geometry = this.g;
    previous.dispose();
  }
  update(dt: number, calm: boolean) {
    this.mat.uniforms.uT.value = calm ? 3 : this.mat.uniforms.uT.value + dt;
  }
}

export interface Arc { a: [number, number]; b: [number, number]; width: number; kind: 0 | 1; blocked: number; lift?: number }
/** Great-circle trade arcs for the selected economy. Dashes travel with the goods. */
export class Arcs {
  mesh: Mesh; mat: ShaderMaterial; private g = quad(); private N = 40; private cap = 72; private A: InstancedBufferAttribute; private B: InstancedBufferAttribute; private C: InstancedBufferAttribute; private fade = 0; private show = 0;
  constructor(res: Vector2, portLinks = false) {
    const n = this.N * this.cap, mk = (k: number) => { const t = new InstancedBufferAttribute(new Float32Array(n * k), k); t.setUsage(DynamicDrawUsage); return t; };
    this.A = mk(3); this.B = mk(3); this.C = mk(4); this.g.setAttribute('a', this.A); this.g.setAttribute('b', this.B); this.g.setAttribute('c', this.C); this.g.instanceCount = 0;
    this.mat = new ShaderMaterial({ transparent: true, depthWrite: false, blending: NormalBlending, uniforms: { uRes: { value: res }, uT: { value: 0 }, uFade: { value: 0 } },
      vertexShader: `attribute vec3 a,b; attribute vec4 c; uniform vec2 uRes; varying float vS,vL,vK,vB; ${EXPAND} void main(){ vS=position.y; vL=c.x+position.x/40.; vK=c.z; vB=c.w; gl_Position=expand(a,b,position.y,position.x,c.y,uRes); }`,
      fragmentShader: portLinks ? /* glsl */ `
        varying float vS,vL,vB;
        uniform float uT,uFade;
        void main(){
          float side=abs(vS);
          float glow=1.-smoothstep(.0,.98,side);
          float core=1.-smoothstep(.0,.46,side);
          float packet=pow(fract(vL*2.-uT*.42),7.);
          vec3 tone=vB>.5?vec3(1.,.51,.13):vec3(.09,.80,.83);
          vec3 light=mix(tone,vec3(1.,1.4,1.3),packet*.85);
          float power=(.27*glow+.57*core)+packet*glow;
          gl_FragColor=vec4(light,uFade*power*(vB<-.5?.14:1.));
        }` : `varying float vS,vL,vK,vB; uniform float uT,uFade; void main(){ float c=1.-abs(vS); c=smoothstep(0.,.6,c); float dash=fract(vL*7.-uT*.55); float p=smoothstep(0.,.75,dash)*(1.-smoothstep(.75,.98,dash)); vec3 k=mix(vec3(.93,.87,.70),vec3(.42,.86,.80),vK); k=mix(k,vec3(1.,.24,.60),smoothstep(.15,.6,vB)); float ends=smoothstep(0.,.06,vL)*smoothstep(1.,.94,vL); float head=smoothstep(.62,.80,dash)*(1.-smoothstep(.80,.97,dash)); gl_FragColor=vec4(k*(1.+head*2.6),c*ends*(.22+.62*p)*uFade); }` });
    this.mesh = new Mesh(this.g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  set(arcs: Arc[], xyz: (lon: number, lat: number) => number[]) {
    this.show = arcs.length ? 1 : 0; if (!arcs.length) return; let q = 0;
    for (const r of arcs.slice(0, this.cap)) {
      const p = xyz(...r.a), s = xyz(...r.b), o = Math.acos(Math.max(-1, Math.min(1, p[0] * s[0] + p[1] * s[1] + p[2] * s[2]))), so = Math.sin(o) || 1e-6, h = r.lift ?? 0.03 + 0.42 * Math.pow(o / 3.14, 1.1);
      const at = (t: number) => { const u = Math.sin((1 - t) * o) / so, v = Math.sin(t * o) / so, z = 1.0012 + h * 4 * t * (1 - t); return [0, 1, 2].map((k) => (u * p[k] + v * s[k]) * z); }; let prev = at(0);
      for (let i = 0; i < this.N; i++) { const n = at((i + 1) / this.N); (this.A.array as Float32Array).set(prev, q * 3); (this.B.array as Float32Array).set(n, q * 3); (this.C.array as Float32Array).set([i / this.N, r.width, r.kind, r.blocked], q * 4); prev = n; q++; }
    }
    this.g.instanceCount = q; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true;
  }
  update(dt: number, t: number) { this.fade += (this.show - this.fade) * (1 - Math.exp(-dt * 5)); this.mat.uniforms.uFade.value = this.fade; this.mat.uniforms.uT.value = t; this.mesh.visible = this.fade > 0.01; }
}

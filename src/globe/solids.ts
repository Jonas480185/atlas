import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform } from 'three';
import { COMMON, LAND } from './glsl';

const POS = /* glsl */ `vec3 dir(vec2 l){ float a=l.x*PI,b=l.y*PI,c=cos(b); return vec3(c*sin(a),sin(b),c*cos(a)); } vec2 uvL(vec2 l){ return vec2(l.x*.5+.5,.5-l.y); }
float liftOf(float id){ return texelFetch(uLut,ivec2(int(id+.5),2),0).r*smoothstep(.12,.55,uAlt); }`;
/** Countries that rise out of the globe with the size of their loss or gain, and curtains around blockaded ones. */
export class Solids {
  group = new Group();
  constructor(readonly u: Record<string, IUniform>) {}
  async load(base: string) {
    const r = await fetch(`${base}data/solids.bin`); if (!r.ok) throw new Error('Could not load solids.bin'); const b = await r.arrayBuffer(), [nv, nf, ns] = new Int32Array(b, 0, 3), F = new Uint32Array(b, 16, nf * 3), v = new Int16Array(b, 16 + nf * 12, nv * 3), s = new Int16Array(b, 16 + nf * 12 + nv * 6, ns * 5);
    const ll = new Float32Array(nv * 2), id = new Float32Array(nv); for (let i = 0; i < nv; i++) { ll[2 * i] = v[3 * i] / 32400; ll[2 * i + 1] = v[3 * i + 1] / 32400; id[i] = v[3 * i + 2]; }
    const cap = new BufferGeometry(); cap.setAttribute('position', new BufferAttribute(new Float32Array(nv * 3), 3)); cap.setAttribute('ll', new BufferAttribute(ll, 2)); cap.setAttribute('id', new BufferAttribute(id, 1)); cap.setIndex(new BufferAttribute(F, 1));
    const top = new Mesh(cap, new ShaderMaterial({ side: DoubleSide, uniforms: this.u, vertexShader: /* glsl */ `attribute vec2 ll; attribute float id; varying vec2 vU; varying vec3 vP; varying vec4 vC; varying float vL,vSel; ${COMMON} ${POS}
      void main(){ float l=liftOf(id); vec3 n=dir(ll); vU=uvL(ll); vL=l; vC=texelFetch(uLut,ivec2(int(id+.5),0),0); float a=floor(texelFetch(uLut,ivec2(int(id+.5),1),0).r*255.+.5); vSel=float(a==uSel)+.6*float(a==uHover); vP=n*(1.0006+l*.075+max(heightAt(vU),0.)*.55); gl_Position=l<.012?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vU; varying vec3 vP; varying vec4 vC; varying float vL,vSel; ${COMMON} ${LAND} void main(){ vec3 N=normalize(vP),V=normalize(uCam-vP),n=normalAt(vU,N,1.15); vec3 c=landColour(vU,N,1.); vec3 k=srgb(vC.rgb); float g=dot(c,vec3(.3,.6,.1)), high=g*.65; float q=smoothstep(.04,.55,vC.a); c=mix(c,c*c*1.15,q); g=dot(c,vec3(.3,.6,.1)); c=mix(c,k*(.05+g*1.75),clamp(vC.a,0.,.80)); // bright desert must not wash the hue out
 float s=dot(N,uSun); c*=max(dot(n,uSun),0.)*1.05*smoothstep(-.12,.1,s)+.20+.10*smoothstep(-.1,.3,s); c+=k*(.05+.10*vL)+vSel*vec3(.10,.09,.07); c+=vec3(.5,.6,.7)*pow(1.-max(dot(N,V),0.),4.)*.18;
 if(uAtlas>0.){
   vec3 chart=chartLand(chartSlope(n,N),s,high,k,vC.a*.82,vSel);
   chart+=vec3(.011,.072,.21)*pow(1.-max(dot(N,V),0.),3.);
   c=mix(c,chart,uAtlas);
 }
 gl_FragColor=vec4(c,1.); }` })); top.frustumCulled = false;
    const sa = new Float32Array(ns * 4), sc = new Float32Array(ns); for (let i = 0; i < ns; i++) { for (let k = 0; k < 4; k++) sa[4 * i + k] = s[5 * i + k] / 32400; sc[i] = s[5 * i + 4]; }
    const w = new InstancedBufferGeometry(); w.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); w.setIndex([0, 1, 2, 0, 2, 3]); w.setAttribute('s', new InstancedBufferAttribute(sa, 4)); w.setAttribute('id', new InstancedBufferAttribute(sc, 1)); w.instanceCount = ns;
    const wall = new Mesh(w, new ShaderMaterial({ side: DoubleSide, uniforms: this.u, vertexShader: /* glsl */ `attribute vec4 s; attribute float id; varying float vY,vL; varying vec3 vC,vP,vN; ${COMMON} ${POS} void main(){ float l=liftOf(id); vec2 q=position.x<.5?s.xy:s.zw; vec3 n=dir(q),a=dir(s.xy),b=dir(s.zw); vN=normalize(cross(b-a,a)); vY=position.y; vL=l; vC=srgb(texelFetch(uLut,ivec2(int(id+.5),0),0).rgb); vP=n*(position.y>.5?1.0006+l*.075+max(heightAt(uvL(q)),0.)*.55:.998); gl_Position=l<.012?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: /* glsl */ `varying float vY,vL; varying vec3 vC,vP,vN; uniform vec3 uSun; uniform float uAtlas; void main(){ float h=(length(vP)-1.)*900.; float st=.86+.14*step(.5,fract(h*.35)); float d=abs(dot(normalize(vN),uSun)); vec3 c=vC*(.10+.55*vY*vY+.30*d)*st; c+=vC*1.9*smoothstep(.965,1.,vY)+vec3(.02,.02,.025);
 c=mix(c,vec3(.006,.011,.022)+vC*(.035+.14*vY*vY+.17*smoothstep(.88,1.,vY)),uAtlas);
 gl_FragColor=vec4(c,1.); }` })); wall.frustumCulled = false;
    const curtain = new Mesh(w, new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: this.u, vertexShader: /* glsl */ `attribute vec4 s; attribute float id; varying float vY,vK; varying vec3 vP; ${COMMON} ${POS} void main(){ float k=texelFetch(uLut,ivec2(int(id+.5),2),0).g; vec2 q=position.x<.5?s.xy:s.zw; vY=position.y; vK=k; vP=dir(q)*(1.+position.y*mix(.012,.055,smoothstep(.05,.9,uAlt))+position.y*liftOf(id)*.075); gl_Position=k<.02?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: /* glsl */ `varying float vY,vK; varying vec3 vP; uniform float uTime,uAtlas;
        void main(){
          float f=pow(max(0.,1.-vY),1.7), b=.6+.4*sin(vY*38.-uTime*4.);
          float base=1.-smoothstep(0.,.06,vY);
          // Keep the boundary legible over the raised data layer without a
          // stack of bright additive faces at oblique camera angles.
          vec3 fence=vec3(1.,.10,.42)*(f*b*.42+base*1.6);
          vec3 edge=vec3(1.,.26,.19)*(.05*f+.17*base);
          gl_FragColor=vec4(mix(fence,edge,uAtlas)*vK,1.);
        }` })); curtain.frustumCulled = false; curtain.renderOrder = 5;
    this.group.add(top, wall, curtain);
  }
}

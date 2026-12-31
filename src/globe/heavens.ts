import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3, type IUniform } from 'three';
import { toXYZ } from '../sim/data';
import { COMMON } from './glsl';

const at = (lon: number, lat: number) => new Vector3(...(toXYZ(lon, lat, [0, 0, 0]) as [number, number, number]));
const pass = `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
/** Everything above the clouds and, close to the sea, the sky itself: Milky Way, moon, aurora, fair-weather clouds and the sun. */
export class Heavens {
  group = new Group(); private sky: Mesh; private aurora: Mesh;
  constructor(readonly u: Record<string, IUniform>) {
    const add = (g: BufferGeometry, m: ShaderMaterial, order: number) => { const x = new Mesh(g, m); x.frustumCulled = false; x.renderOrder = order; this.group.add(x); return x; };
    add(new SphereGeometry(9.4, 48, 24), new ShaderMaterial({ side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: u, vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z=gl_Position.w*.999999; }`, fragmentShader: /* glsl */ `varying vec3 vP; ${COMMON} void main(){ vec3 d=normalize(vP); float b=dot(d,vec3(-.6,.8,0.)); float w=max(exp(-b*b*22.)-.03,0.); if(w<=0.||uAlt<.05) discard; float n=noise(d*5.)*.55+noise(d*12.)*.3+noise(d*29.)*.15, dust=smoothstep(.40,.66,noise(d*7.+9.)*.6+noise(d*19.)*.4)*exp(-b*b*160.); float core=pow(.5+.5*dot(d,normalize(vec3(.5,.37,-.78))),3.); vec3 c=mix(vec3(.30,.42,.72),vec3(1.,.72,.50),core)*w*n*n*(.09+.20*core)*(1.-dust*.85); gl_FragColor=vec4(c*smoothstep(.05,.3,uAlt)*(1.-.95*uAtlas),1.); }` }), -3);
    const moon = add(new SphereGeometry(0.15, 40, 24), new ShaderMaterial({ uniforms: u, vertexShader: `varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: /* glsl */ `varying vec3 vP; ${COMMON} void main(){ vec3 n=normalize(vP); float sea=smoothstep(.42,.62,noise(n*2.3+4.)*.7+noise(n*5.)*.3), cr=0.; for(float f=5.;f<30.;f*=2.1){ vec3 q=n*f,i=floor(q); float r=length(fract(q)-.5-.25*(hash(i)-.5)); cr+=(smoothstep(.36,.30,r)-smoothstep(.30,.16,r)*1.25)*step(.55,hash(i+3.))*.16; } vec3 g=slope(n*9.)*.05+slope(n*24.)*.03; float l=max(dot(normalize(n-g),uSun),0.); gl_FragColor=vec4(vec3(.98,.95,.90)*(.86-.42*sea+cr)*l*1.05+vec3(.004,.006,.010),1.); }` }), -2); moon.position.copy(at(-153, -2)).multiplyScalar(8.6);
    // aurora: two wavering curtains around the magnetic poles, on the night side only
    const p: number[] = [], q: number[] = [], ix: number[] = [], N = 420; for (const [lon, lat] of [[-72, 80.7], [107, -80.7]]) { const c = at(lon, lat), e = new Vector3(0, 1, 0).cross(c).normalize(), f = new Vector3().crossVectors(c, e); for (let k = 0; k < 3; k++) { const o = p.length / 3; for (let i = 0; i <= N; i++) { const a = (i / N) * 6.28318, r = 0.36 + k * 0.024 + 0.022 * Math.sin(a * 5 + k * 2) + 0.010 * Math.sin(a * 13 + k * 4) + 0.004 * Math.sin(a * 37), v = c.clone().multiplyScalar(Math.cos(r)).addScaledVector(e, Math.sin(r) * Math.cos(a)).addScaledVector(f, Math.sin(r) * Math.sin(a)); for (const h of [0, 1]) { p.push(v.x, v.y, v.z); q.push(a, h, k); } if (i < N) { const b = o + 2 * i; ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } } } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('q', new BufferAttribute(new Float32Array(q), 3)); g.setIndex(ix);
    this.aurora = add(g, new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: u, vertexShader: `attribute vec3 q; varying vec3 vQ; varying float vN; uniform vec3 uSun; uniform float uTime; void main(){ vQ=q; vN=1.-smoothstep(-.22,.05,dot(position,uSun)); vec3 p=position*(1.014+q.y*(.040+.014*sin(q.x*7.+uTime*.2+q.z))); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: /* glsl */ `varying vec3 vQ; varying float vN; ${COMMON} void main(){ if(vN<.01) discard; float a=vQ.x, ray=noise(vec3(a*70.,uTime*.35,vQ.z*7.))*.6+noise(vec3(a*190.,uTime*.6,vQ.z))*.4, veil=smoothstep(.25,.75,noise(vec3(a*4.+uTime*.03,uTime*.05,vQ.z*3.))); float h=vQ.y, up=smoothstep(0.,.07,h)*exp(-h*3.2)*(1.-smoothstep(.75,1.,h)); vec3 c=mix(vec3(.10,1.,.48),vec3(.62,.16,.85),smoothstep(.12,.7,h)); gl_FragColor=vec4(c*up*ray*ray*veil*vN*1.5*smoothstep(.05,.3,uAlt)*(1.-uAtlas),1.); }` }), 8);
    // the sky as seen from the deck
    this.sky = add(new SphereGeometry(1.0075, 256, 128), new ShaderMaterial({ side: BackSide, transparent: true, depthWrite: false, uniforms: u, vertexShader: pass, fragmentShader: /* glsl */ `varying vec3 vP; ${COMMON} uniform float uDeckClouds; float fbm(vec3 p){ return noise(p)*.5+noise(p*2.1+3.)*.26+noise(p*4.4+7.)*.14+noise(p*9.1)*.07+noise(p*19.)*.03; }
      void main(){ vec3 N=normalize(vP), r=normalize(vP-uCam), U=normalize(uCam); float d=length(vP-uCam), s=dot(U,uSun), day=smoothstep(-.12,.2,s), low=1.-smoothstep(.05,.45,s), mu=max(dot(r,uSun),0.), el=max(dot(r,U),0.);
        float glow=pow(mu,8.);
        vec3 zen=mix(vec3(.045,.17,.42),vec3(.025,.073,.19),low);
        vec3 hor=mix(vec3(.42,.64,.84),vec3(1.,.32,.08),low*(.42+.58*glow));
        vec3 c=mix(hor,zen,smoothstep(.0,.30,el)*.88)*day+vec3(.002,.006,.02);
        vec3 warm=mix(vec3(1.,.88,.66),vec3(1.,.48,.13),low);
        c+=warm*(glow*.13+pow(mu,72.)*.6+pow(mu,600.)*1.35)*day;
        float disc=smoothstep(.99987,.99993,dot(r,uSun));
        vec3 q=(N-uDeck)*225.+vec3(uTime*.018,0.,uTime*.011);
        float f=fbm(q), k=smoothstep(.43,.64,f)*uDeckClouds;
        float lit=clamp((f-fbm(q+uSun*.38))*5.+.43,0.,1.);
        vec3 cl=mix(mix(vec3(.21,.30,.41),vec3(.042,.063,.12),low),mix(vec3(1.25),vec3(.69,.31,.14),low),lit)*day+vec3(.005,.009,.021);
        cl+=warm*glow*(1.-k)*.72*day;
        float haze=exp(-d*5.);
        c=mix(c,mix(hor*day,cl,haze),k*mix(.36,1.,haze)*smoothstep(0.,.04,el));
        c+=vec3(9.,6.8,4.2)*disc*(1.-k*.78)*day;
        gl_FragColor=vec4(c,1.-smoothstep(.0032,.0062,uAlt)); }` }), 7.5 as number);
  }
  update(alt: number) { this.sky.visible = alt < 0.0062; this.aurora.visible = alt > 0.06; }
}

import { BackSide, BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, LineSegments, Mesh, NearestFilter, NoColorSpace, Points, RedFormat, RGBAFormat, ShaderMaterial, SphereGeometry, Texture, Vector3, AdditiveBlending, type WebGLRenderer } from 'three';
import { toXYZ } from '../sim/data';

const image = async (url: string) => {
  const r = await fetch(url); if (!r.ok) throw new Error(`Could not load ${url}`);
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
};
function globeGeometry(nx: number, ny: number) {
  const p: number[] = [], uv: number[] = [], ix: number[] = [], v = [0, 0, 0];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { toXYZ((i / nx) * 360 - 180, 90 - (j / ny) * 180, v); p.push(...v); uv.push(i / nx, j / ny); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(ix); return g;
}

const vert = /* glsl */ `varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const frag = /* glsl */ `
precision highp float;
uniform sampler2D uCoast,uSurf,uNight,uIds,uLut; uniform vec3 uSun,uCam; uniform float uHover,uSel,uAlt,uShade; uniform vec2 uIdRes;
varying vec2 vUv; varying vec3 vP;
vec3 srgb(vec3 c){ return pow(c, vec3(2.2)); }
float idAt(vec2 c){ return floor(texelFetch(uIds, ivec2(int(mod(c.x,uIdRes.x)), int(clamp(c.y,0.,uIdRes.y-1.))),0).r*255.+.5); }
void main(){
  vec3 N=normalize(vP), V=normalize(uCam-vP); vec4 s=texture2D(uSurf,vUv);
  vec3 E=normalize(vec3(N.z,0.,-N.x)), T=cross(N,E); // east, north
  vec2 nx=(s.rg-.5)*2.; float sd=texture2D(uCoast,vUv).r-.502, aa=max(fwidth(sd)*.7,.004), land=smoothstep(-aa,aa,sd);
  vec3 n=normalize(N+E*nx.x*1.1-T*nx.y*1.1);
  float sun=dot(N,uSun), day=smoothstep(-.18,.32,sun);
  float key=clamp(dot(n,normalize(uSun+V*.55)),0.,1.);
  // --- sea: chart tints by depth, with isobaths
  float d=clamp((.498-s.b)/.498,0.,1.); float m=d*d*8000.;
  vec3 shelf=srgb(vec3(.235,.475,.52)), slope=srgb(vec3(.105,.285,.37)), plain=srgb(vec3(.052,.165,.245)), deep=srgb(vec3(.03,.1,.165));
  vec3 sea=mix(shelf,slope,smoothstep(20.,900.,m)); sea=mix(sea,plain,smoothstep(700.,3600.,m)); sea=mix(sea,deep,smoothstep(3600.,6400.,m));
  float fw=max(fwidth(d),1e-4); float iso=0.; float lv[2]; lv[0]=.158; lv[1]=.5; // 200 m and 2000 m
  for(int i=0;i<2;i++){ iso+=(1.-smoothstep(0.,1.3,abs(d-lv[i])/fw))*(1.-smoothstep(.01,.06,fw)); }
  sea+=srgb(vec3(.30,.52,.58))*iso*.10;
  float relief=clamp(dot(n,normalize(uSun+N*.4))-dot(N,normalize(uSun+N*.4)),-.4,.4);
  sea*=1.+relief*1.3;
  sea*=mix(.36,1.12,day);
  vec3 H=normalize(uSun+V); sea+=vec3(.16,.34,.42)*pow(max(dot(N,H),0.),36.)*.16*day;
  // --- land: quiet chart buff
  float h=clamp((s.b-.502)/.498,0.,1.);
  vec3 lo=srgb(vec3(.33,.325,.265)), hi=srgb(vec3(.60,.565,.45)); vec3 lnd=mix(lo,hi,smoothstep(.05,.75,h));
  lnd=mix(lnd,srgb(vec3(.66,.70,.70)),smoothstep(.80,.93,abs(N.y))*.55);
  // choropleth: bilinear over ids so colour edges stay smooth
  vec2 c=vUv*uIdRes-.5, b=floor(c), f=c-b; vec4 q=vec4(0.); float hov=0.,sel=0.;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){ float id=idAt(b+vec2(i,j)); float w=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y); vec4 l=texelFetch(uLut,ivec2(int(id),0),0); q+=vec4(l.rgb*l.a,l.a)*w; float a=floor(l.a*0.+texelFetch(uLut,ivec2(int(id),1),0).r*255.+.5); hov+=w*float(a==uHover&&id>0.); sel+=w*float(a==uSel&&id>0.); }
  lnd=mix(lnd,srgb(q.a>0.?q.rgb/q.a:vec3(0.)),q.a);
  float lit=mix(.30,.95,day)*(.62+.62*key); lnd*=lit;
  lnd+=srgb(vec3(.93,.88,.74))*(hov*.07+sel*.11);
  float nt=texture2D(uNight,vUv).r; vec3 lamp=srgb(vec3(1.,.74,.40))*nt*(1.6-1.35*day);
  vec3 col=mix(sea,lnd,land)+lamp*mix(.25,1.,land);
  // --- air
  float fr=pow(1.-max(dot(N,V),0.),3.2); col+=srgb(vec3(.38,.68,.78))*fr*(.10+.75*day)*uShade;
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Earth {
  group = new Group(); mat: ShaderMaterial; private lut: DataTexture; private lutTo = new Float32Array(256 * 4); private lutNow = new Float32Array(256 * 4); private lutMoving = 0; ids!: Uint8Array; idW = 0; idH = 0; private lineMat: ShaderMaterial; private air: ShaderMaterial;
  constructor() {
    this.lut = new DataTexture(new Uint8Array(256 * 2 * 4), 256, 2, RGBAFormat); this.lut.minFilter = this.lut.magFilter = NearestFilter;
    this.mat = new ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uCoast: { value: null }, uSurf: { value: null }, uNight: { value: null }, uIds: { value: null }, uLut: { value: this.lut }, uSun: { value: new Vector3(1, 0, 0) }, uCam: { value: new Vector3() }, uHover: { value: 255 }, uSel: { value: 255 }, uAlt: { value: 1 }, uShade: { value: 1 }, uIdRes: { value: [1, 1] } } });
    this.group.add(new Mesh(globeGeometry(256, 128), this.mat));
    this.air = new ShaderMaterial({ side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uSun: this.mat.uniforms.uSun, uCam: this.mat.uniforms.uCam },
      vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `varying vec3 vP; uniform vec3 uSun,uCam; void main(){ vec3 r=normalize(vP-uCam); float b=length(cross(uCam,r)); float t=clamp((b-1.)/.085,0.,1.); vec3 p=normalize(uCam+r*max(-dot(uCam,r),0.)); float day=smoothstep(-.45,.6,dot(p,uSun)); float a=pow(1.-t,3.4)*step(1.-.02,b); vec3 c=mix(vec3(.05,.24,.36),vec3(.28,.62,.74),pow(1.-t,2.)); gl_FragColor=vec4(c*a*(.10+.85*day),1.); }` });
    this.group.add(new Mesh(new SphereGeometry(1.09, 96, 64), this.air));
    this.lineMat = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uAlt: this.mat.uniforms.uAlt, uCam: this.mat.uniforms.uCam }, vertexShader: `attribute float kind; varying float vK; varying float vF; uniform vec3 uCam; void main(){ vK=kind; vF=smoothstep(.0,.35,dot(normalize(position),normalize(uCam-position))); gl_Position=projectionMatrix*modelViewMatrix*vec4(position*1.0004,1.); }`,
      fragmentShader: `varying float vK; varying float vF; uniform float uAlt; void main(){ vec3 c=vK<.5?vec3(.60,.74,.74):vec3(.90,.84,.68); float a=vK<.5?.42:mix(.30,.13,smoothstep(.4,2.2,uAlt)); gl_FragColor=vec4(c,a*vF); }` });
    const st: number[] = [], sz: number[] = []; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1600; i++) { const z = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - z * z); st.push(9 * q * Math.cos(a), 9 * z, 9 * q * Math.sin(a)); sz.push(0.6 + r() * r() * 1.6); }
    const sg = new BufferGeometry(); sg.setAttribute('position', new BufferAttribute(new Float32Array(st), 3)); sg.setAttribute('sz', new BufferAttribute(new Float32Array(sz), 1));
    this.group.add(new Points(sg, new ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: `attribute float sz; varying float v; void main(){ v=sz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=sz*1.5; }`, fragmentShader: `varying float v; void main(){ gl_FragColor=vec4(.75,.85,.88,.16+.18*v*(1.-length(gl_PointCoord-.5)*1.6)); }` })));
  }
  async load(base: string, hi: boolean, gl: WebGLRenderer, areaIndex: (iso: string) => number, onIso: (list: [string, string, number, number, number][]) => void) {
    const k = hi ? '8k' : '4k', [s, n, i, co, geo] = await Promise.all([image(`${base}textures/surface-${k}.webp`), image(`${base}textures/night-${k}.webp`), image(`${base}textures/ids-${k}.png`), image(`${base}textures/coast-${k}.webp`), fetch(`${base}data/geo.json`).then((r) => r.json())]);
    const mk = (img: ImageBitmap, mip: boolean, red = false) => { const t = new Texture(img as any); t.colorSpace = NoColorSpace; t.flipY = false; t.generateMipmaps = mip; t.minFilter = mip ? LinearMipmapLinearFilter : NearestFilter; t.magFilter = mip ? LinearFilter : NearestFilter; if (mip) t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); if (red) t.format = RedFormat; t.needsUpdate = true; return t; };
    const u = this.mat.uniforms; u.uSurf.value = mk(s, true); u.uCoast.value = mk(co, true, true); u.uNight.value = mk(n, true, true); u.uIds.value = mk(i, false, true); u.uIdRes.value = [i.width, i.height];
    // CPU copy of ids at reduced size for picking
    this.idW = 2048; this.idH = 1024; const c = new OffscreenCanvas(this.idW, this.idH).getContext('2d', { willReadFrequently: true })!; c.imageSmoothingEnabled = false; c.drawImage(i, 0, 0, this.idW, this.idH); const px = c.getImageData(0, 0, this.idW, this.idH).data; this.ids = new Uint8Array(this.idW * this.idH); for (let q = 0; q < this.ids.length; q++) this.ids[q] = px[4 * q];
    const d = this.lut.image.data as Uint8Array; geo.countries.forEach((x: any, q: number) => { d[(256 + q + 1) * 4] = areaIndex(x[0]); }); this.lut.needsUpdate = true; onIso(geo.countries);
    const p: number[] = [], kd: number[] = [], v = [0, 0, 0];
    for (const l of geo.lines as number[][]) for (let q = 1; q + 3 < l.length; q += 2) { if (Math.abs(l[q] - l[q + 2]) > 9000 || (l[0] === 0 && Math.abs(l[q]) >= 17999 && Math.abs(l[q + 2]) >= 17999)) continue; toXYZ(l[q] / 100, l[q + 1] / 100, v); p.push(...v); toXYZ(l[q + 2] / 100, l[q + 3] / 100, v); p.push(...v); kd.push(l[0], l[0]); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('kind', new BufferAttribute(new Float32Array(kd), 1)); this.group.add(new LineSegments(g, this.lineMat));
  }
  /** country at lon/lat, 1-based Natural Earth index; 0 = sea */
  pick(lon: number, lat: number) { const x = Math.floor(((lon + 180) / 360) * this.idW) % this.idW, y = Math.min(this.idH - 1, Math.floor(((90 - lat) / 180) * this.idH)); return this.ids?.[y * this.idW + x] ?? 0; }
  setColors(f: (areaIdx: number) => { c: Color; a: number }) { const d = this.lut.image.data as Uint8Array; for (let i = 1; i < 256; i++) { const x = f(d[(256 + i) * 4]), c = x.c.clone().convertLinearToSRGB(); this.lutTo.set([c.r * 255, c.g * 255, c.b * 255, x.a * 255], i * 4); } this.lutMoving = 2; }
  update(dt: number) { if (this.lutMoving <= 0) return; this.lutMoving -= dt; const k = 1 - Math.exp(-dt * 4), d = this.lut.image.data as Uint8Array; for (let i = 4; i < 1024; i++) { this.lutNow[i] += (this.lutTo[i] - this.lutNow[i]) * k; d[i] = this.lutNow[i]; } this.lut.needsUpdate = true; }
}

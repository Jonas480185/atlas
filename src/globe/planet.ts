import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, LineSegments, Mesh, NearestFilter, NoColorSpace, PerspectiveCamera, Points, RedFormat, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, Texture, Vector3, Vector4, type IUniform, type WebGLRenderer } from 'three';
import { toXYZ } from '../sim/data';
import { BASIN, COMMON, LAND, SEAM } from './glsl';
import { Tiles } from './tiles';
import patches from '../../pipeline/patches.json';

const image = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(`Could not load ${url}`); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };
const PATCHES = Object.entries(patches as unknown as Record<string, [number, number, number]>).map(([id, [lon, lat, s]]) => ({ id, lon, lat, h: s, w: s / Math.cos((lat * Math.PI) / 180) }));

// A route edge can be narrower than a single coastal texel. At deck level
// leave an open channel along the current sailing leg. Terrain and surface
// share the same mask. The map and the underlying graph do not change.
const channel = /* glsl */ `
uniform vec3 uBeam;
float passage(vec3 n){
  if(uAlt>.02 || dot(uDeck,uDeck)<.5) return .5;
  vec3 d=n-uDeck;
  float width=abs(dot(d,uBeam))-.0035;
  float fade=smoothstep(.008,.02,uAlt);
  return max(width,length(d)-.013)*60.+fade;
}`;

const terrainV = /* glsl */ `attribute vec3 o,ax,ay; varying vec3 vN,vP; ${COMMON} ${BASIN} ${channel}
void main(){ vec3 n=normalize(o+ax*position.x+ay*position.y); vN=n; vec2 uv=uvOf(n); float h=bed(n,heightAt(uv));
  h=mix(min(.00015,h),h,smoothstep(.0,.44,passage(n)));
  float id=floor(texelFetch(uIds,ivec2(clamp(uv,0.,.99999)*uIdRes),0).r*255.+.5); if(id>0.) h*=1.-smoothstep(.02,.2,texelFetch(uLut,ivec2(int(id),2),0).r)*.92*smoothstep(.12,.5,uAlt);
  h+=ring(n)*.0022*min(1.,uAlt); vP=n*(1.+h-position.z*.01); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const terrainF = /* glsl */ `varying vec3 vN,vP; ${COMMON} ${SEAM} ${BASIN} ${channel} ${LAND}
// rectangular plots whose grid turns from district to district: id, distance to the nearest edge, and how well a pixel resolves them
void plots(vec2 p,vec2 shape,out vec2 id,out float edge,out float fine){ vec2 px=fwidth(p); fine=1.-smoothstep(.12,.55,max(px.x,px.y)); vec2 w=p*.085; w+=.35*vec2(noise(vec3(w*1.3,3.)),noise(vec3(w*1.3,8.))); vec2 D=floor(w); float a=hash(vec3(D,4.))*1.57; vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*p/shape; id=floor(q)+D*17.; vec2 f=fract(q); f=min(f,1.-f); vec2 wf=fract(w); wf=min(wf,1.-wf); edge=min(min(f.x,f.y),min(wf.x,wf.y)*9.); }
void main(){
  vec3 N=normalize(vN),V=normalize(uCam-vP); vec2 uv=uvPix(N); float sd=texture2D(uCoast,uv).r-.502; vec2 q=inPatch(uv); float pk=patchK(q); if(pk>0.) sd=mix(sd,plane(q,3.)-.502,pk);
  sd=min(localCoast(N,sd),passage(N));
  float aa=max(fwidth(sd)*.7,.004), land=smoothstep(-aa,aa,sd); vec3 n=normalAt(uv,N,1.15); float sun=dot(N,uSun), day=smoothstep(-.16,.26,sun);
  float cl=uCloudK*cloudAt(uv+vec2(dot(uSun,normalize(vec3(N.z,0.,-N.x))),-dot(uSun,cross(N,normalize(vec3(N.z,0.,-N.x)))))*.0022*vec2(-1.,1.)); float shade=1.-.42*cl;
  // sea floor, tinted by the water above it
  float c=textureLod(uRelief,uv,0.).r; if(pk>0.) c=mix(c,plane(q,2.),pk); float m=max(-metres(c),0.);
  vec3 sea=mix(srgb(vec3(.10,.38,.44)),srgb(vec3(.055,.27,.39)),smoothstep(3.,110.,m)); sea=mix(sea,srgb(vec3(.045,.215,.345)),smoothstep(120.,1900.,m)); sea=mix(sea,srgb(vec3(.03,.145,.255)),smoothstep(1800.,4600.,m)); sea=mix(sea,srgb(vec3(.018,.085,.17)),smoothstep(4300.,7000.,m));
  sea+=srgb(vec3(.30,.85,.80))*mix(.045,.13,smoothstep(.02,.5,uAlt))*smoothstep(-.13,-.01,sd)*(1.-smoothstep(60.,500.,m)); // bright water along the coast
  float rel=dot(n,normalize(uSun+N*.5))-dot(N,normalize(uSun+N*.5)); sea*=1.+clamp(rel,-.5,.5)*2.4;
  sea*=mix(.10,1.,day)*shade;
  vec3 raw=landColour(uv,N,land); sea+=max(raw-srgb(vec3(.30,.33,.36)),0.)*vec3(.10,.42,.45)*day; if(land<1.&&uAlt<1.1&&uAlt>.01) sea*=mix(1.,.62+.42*noise(N*34.)+.30*noise(N*130.)+.12*noise(N*520.),(1.-smoothstep(.15,1.1,uAlt))*smoothstep(.01,.04,uAlt)); vec3 lnd=raw; float nt=texture2D(uNight,uv).r, street=0., lit=0.; if(uAlt<.30&&land>.01){ // fields, hedges and built-up ground, from vegetation, slope and city lights
    float k=(1.-smoothstep(.05,.30,uAlt))*(1.-pk*.35), flatK=smoothstep(.90,.985,dot(n,N)), green=smoothstep(.0,.05,raw.g-raw.r*.80), town=smoothstep(.36,.80,nt); vec2 gp=vec2((uv.x-.5)*2.*PI*sqrt(max(1.-N.y*N.y,.01)),(uv.y-.5)*PI);
    float hedge,road,fine; vec2 id; plots(gp*1500.,vec2(1.,1.7),id,hedge,fine); float h=hash(vec3(id,1.)); vec3 field=raw*mix(vec3(.66,.80,.58),vec3(1.38,1.20,.88),h)*(.90+.20*noise(N*21000.)); field=mix(raw,field*mix(1.,.62+.38*smoothstep(.02,.07,hedge),fine),fine); lnd=mix(lnd,field,k*flatK*green*(1.-town)*.70);
    plots(gp*11500.,vec2(1.,1.45),id,road,fine); h=hash(vec3(id,5.)); float park=step(.90,h); vec3 block=mix(vec3(.13,.125,.115),vec3(.36,.335,.30),h*.7+.3*hash(vec3(floor(gp*52000.),2.))); block=mix(block,raw*.95,park*.85); street=(1.-smoothstep(.03,.11,road))*fine; block=mix(vec3(.225,.215,.20),mix(block,vec3(.085,.088,.092),street),fine); lnd=mix(lnd,mix(block,block*.55+raw*.42,1.-fine),k*town*.86); street*=k*town; lit=k; }
  float close=1.-smoothstep(.04,.34,uAlt); if(close*land>.01){ float k0=1.-pk*.7; vec3 q1=N*1100.,q2=N*4300.; float a0=noise(q1); vec3 dn=slope(q1)*.38+slope(q2)*.30; float rough=smoothstep(.02,.30,1.-dot(n,N))*.9+.22; n=normalize(n-(dn-N*dot(dn,N))*close*k0*rough); lnd*=1.+close*k0*(a0-.5)*.28; } float dif=max(dot(n,uSun),0.), wrap=max((dot(n,uSun)+.35)/1.35,0.);
  vec2 g=uv*uIdRes-.5,b=floor(g),f=g-b; vec4 t=vec4(0.); float hov=0.,sel=0.;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){ float id=idAt(b+vec2(i,j)),w=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y); vec4 l=texelFetch(uLut,ivec2(int(id),0),0); t+=vec4(l.rgb*l.a,l.a)*w; float a=floor(texelFetch(uLut,ivec2(int(id),1),0).r*255.+.5); hov+=w*float(a==uHover&&id>0.); sel+=w*float(a==uSel&&id>0.); }
  vec3 tint=srgb(t.a>0.?t.rgb/t.a:vec3(0.));
  float coverage=t.a*min(1.,uTint*2.2)*smoothstep(.10,.8,uAlt);
  lnd=mix(lnd,tint*(.20+1.15*dot(lnd,vec3(.3,.6,.1))),coverage);
  vec3 warm=mix(vec3(1.,.50,.26),vec3(1.,.965,.90),smoothstep(-.02,.38,sun)); lnd*=(warm*(dif*1.05+wrap*.28)*shade*smoothstep(-.12,.10,sun)+vec3(.055,.075,.105)*(.35+.65*day));
  lnd+=srgb(vec3(.95,.90,.76))*(hov*.10+sel*.16);
  float bulbs=lit>0.?.10+street*.62+1.5*smoothstep(.72,.9,noise(N*30000.))*step(.1,nt):1.; vec3 lamp=srgb(vec3(1.,.70,.36))*pow(nt,1.25)*mix(4.2,1.15*bulbs,lit)*(1.-smoothstep(-.12,.12,sun))*(1.-.5*cl);
  vec3 col=mix(sea,lnd,land)+lamp*mix(mix(.2,.05,lit>0.?1.:1.-smoothstep(.05,.3,uAlt)),1.,land);
  vec3 pulse=vec3(1.,.10,.42)*ring(N)*mix(.35,1.5,smoothstep(.05,.9,uAlt));
  col+=pulse;
  float fr=pow(1.-max(dot(N,V),0.),3.); vec3 air=mix(vec3(.85,.34,.16),vec3(.20,.46,.86),smoothstep(-.05,.35,sun)); col=mix(col,air*(.04+.95*day),fr*.62*smoothstep(.05,.8,uAlt)*(.12+.88*day));
  if(uAtlas>0.) {
    // Hillshade from the existing surface normals. Keep the unlit side legible,
    // compress desert albedo and mute city lights underneath economic overlays.
    float slopeLight=chartSlope(n,N);
    float high=.65*dot(raw,vec3(.3,.6,.1))+max(0.,c-.502);
    vec3 rock=chartLand(slopeLight,sun,high,tint,coverage,hov*.64+sel);
    rock+=vec3(1.,.48,.105)*nt*nt*mix(1.8,1.02,day)*(1.-t.a);
    vec3 deep=mix(vec3(.005,.023,.044),vec3(.001,.007,.018),smoothstep(20.,5100.,m));
    deep*=clamp(1.+slopeLight*1.55,.65,1.42);
    vec3 chart=mix(deep,rock,land);
    chart+=vec3(.052,.109,.16)*(1.-smoothstep(0.,aa*1.4,abs(sd)));
    // A ten-degree reference grid hugs the ocean and fades at the limb.
    vec2 gridUV=uv*vec2(36.,18.);
    vec2 line=abs(fract(gridUV+.5)-.5)/max(fwidth(gridUV),vec2(.0001));
    float graticule=1.-smoothstep(.05,.81,min(line.x,line.y));
    chart+=vec3(.012,.036,.053)*graticule*(1.-land)*(1.-fr)*smoothstep(.4,1.7,uAlt);
    chart+=vec3(.009,.108,.216)*fr;
    col=mix(col,chart+pulse,uAtlas);
  }
  if(uAlt<.018 && land>.0) {
    // At sea level, receding headlands take on the colour of the low sky.
    float haze=(1.-exp(-length(uCam-vP)*38.))*(1.-smoothstep(.004,.018,uAlt));
    vec3 mist=mix(vec3(.095,.16,.29),air,pow(max(dot(-V,uSun),0.),8.));
    col=mix(col,mist*(.025+.78*day),haze*land*.68);
  }
  gl_FragColor=vec4(col,1.); }`;

// At deck level adjacent translucent skirts would blend twice along tile edges.
const waterV = /* glsl */ `attribute vec3 o,ax,ay; varying vec3 vN,vP; ${COMMON}
void main(){ vec3 n=normalize(o+ax*position.x+ay*position.y); vN=n; vP=n*(1.00025+ring(n)*.0034*min(1.,uAlt)-position.z*.00002*smoothstep(.008,.04,uAlt)); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const waterF = /* glsl */ `varying vec3 vN,vP; ${COMMON} ${SEAM} ${BASIN} ${channel}
vec3 waves(vec3 p,float f,float t){ return slope(p*f+t)*.9; }
void main(){
  vec3 N=normalize(vN),V=normalize(uCam-vP); vec2 uv=uvPix(N); float sd=texture2D(uCoast,uv).r-.502; vec2 q=inPatch(uv); float pk=patchK(q); if(pk>0.) sd=mix(sd,plane(q,3.)-.502,pk);
  sd=min(localCoast(N,sd),passage(N));
  float aa=max(fwidth(sd)*.7,.004), wet=1.-smoothstep(-aa,aa,sd); if(wet<.01) discard;
  float d=length(uCam-vP), near=1.-smoothstep(.015,.35,d), mid=1.-smoothstep(.2,1.4,d); vec3 w=vec3(0.);
  // In the chase camera the simulation covers hundreds of wave crests
  // per frame. Advect the short waves in the ship's local frame instead.
  vec3 W=N-uDeck;
  if(mid>0.) w+=waves(W,900.,uTime*.25)*.10*mid;
  if(near>0.) w+=(waves(W,4200.,uTime*.6)*.16+waves(W.yzx,11000.,uTime*1.1)*.11*(1.-smoothstep(.01,.12,d)))*near;
  if(d<.012) {
    float detail=1.-smoothstep(.005,.012,d);
    w+=detail*(waves(W.zxy,45000.,uTime*1.45)*.078 + waves(W.yzx,96000.,-uTime*1.08)*.053);
  }
  vec3 n=normalize(N+w-N*dot(w,N)); float sun=dot(N,uSun), day=smoothstep(-.12,.25,sun); vec3 H=normalize(uSun+V);
  float fr=.02+.98*pow(1.-max(dot(n,V),0.),5.);
  vec3 sky=mix(vec3(.80,.36,.18),vec3(.24,.52,.86),smoothstep(-.02,.35,sun))*(.03+.75*day);
  float cl=uCloudK*cloudAt(uv);
  float spec=pow(max(dot(n,H),0.),mix(90.,420.,near))*mix(.9,2.6,near)+pow(max(dot(N,H),0.),26.)*.06;
  vec3 warm=mix(vec3(1.,.45,.20),vec3(1.,.92,.78),smoothstep(0.,.4,sun));
  if(uAlt<.035) {
    float fade=1.-smoothstep(.005,.035,uAlt);
    float glint=pow(max(dot(-V,uSun),0.),12.);
    float low=1.-smoothstep(.06,.45,sun);
    vec3 tint=mix(vec3(.035,.12,.23),vec3(.50,.28,.14),glint*low);
    sky=mix(sky,tint*(.12+day)+vec3(.001,.008,.024),fade);
    spec*=1.+1.8*fade;
  }
  float a=clamp(fr*.8,0.,.85); vec3 col=sky*a+warm*spec*day*(1.-.8*cl);
  float foam=0.; if(near>0.&&sd>-.2){ float sh=-sd, surf=1.-smoothstep(.0,.035,sh), sets=pow(.5+.5*sin(sh*120.+uTime*.9+noise(N*1500.)*2.5),7.)*(1.-smoothstep(.02,.15,sh))*smoothstep(.3,.7,noise(N*1100.+uTime*.05)); foam=near*(surf*.75+sets*.26)*mix(.30,1.,smoothstep(.3,.7,noise(N*15000.+uTime*.4)*.55+noise(N*5200.)*.45)); } col+=vec3(.75,.88,.90)*foam*.55*(.06+day); a=max(a,foam*.55);
  col+=vec3(1.,.12,.46)*ring(N)*mix(.25,1.1,smoothstep(.05,.9,uAlt));
  if(uPort.w>0.) {
    // Surface contact at the quay. Project the scattered yard lights along
    // the view ray and perturb the reflections with the existing wave field.
    vec2 p=localQuay(N);
    if(p.y<0. && p.y> -1.6 && abs(p.x)<uQuay.w+1.6) {
      vec2 eye=localQuay(uCam);
      float depth=-p.y, edge=1.-smoothstep(uQuay.w,uQuay.w+.1,abs(p.x));
      a=max(a,.53*edge*(1.-smoothstep(.06,.27,depth)));
      float night=1.-smoothstep(-.02,.16,sun);
      vec2 ray=p-eye;
      if(night>.0 && ray.y>0.) {
        float x=p.x+depth*ray.x/max(ray.y,.08)+w.x*.54;
        float gate=1.-smoothstep(uQuay.w-.1,uQuay.w,abs(x));
        float stripe=pow(.5+.5*cos(x*23.),7.)*smoothstep(.015,.23,w.z+.10);
        float glints=gate*exp(-depth*2.2)*stripe*night;
        col+=vec3(.95,.50,.22)*glints;
      }
    }
  }
  gl_FragColor=vec4(col*wet,a*wet)*(1.-uAtlas); }`;

export type Country = [string, string, number, number, number];
export class Planet {
  group = new Group(); u: Record<string, IUniform>; tiles: Tiles; lut: DataTexture; ids!: Uint8Array; idW = 2048; idH = 1024; ready = false; private to = new Float32Array(1024); private now = new Float32Array(1024); private lift = new Float32Array(256); private liftNow = new Float32Array(256); private moving = 0;
  private base = ''; private gl!: WebGLRenderer; private patchId = ''; private loading = ''; private patchTex = new Map<string, [Texture, Texture]>(); private wave = 0; private clouds: Mesh; private sea: Mesh; cloudOn = 1; private lines!: LineSegments; private closeUps = true;
  constructor(hi: boolean) {
    this.lut = new DataTexture(new Uint8Array(256 * 3 * 4), 256, 3, RGBAFormat); this.lut.minFilter = this.lut.magFilter = NearestFilter; const v = (value: unknown) => ({ value });
    this.u = { uAtlas: v(0), uPort: v(new Vector4(0,0,0,0)), uShore: v(null), uShoreK: v(0), uQuay: v(new Vector4()), uColour: v(null), uCoast: v(null), uSurf: v(null), uNight: v(null), uIds: v(null), uLut: v(this.lut), uRelief: v(null), uClouds: v(null), uPatchC: v(null), uPatchF: v(null), uSun: v(new Vector3(1, 0, 0)), uDeck: v(new Vector3()), uBeam: v(new Vector3()), uDeckClouds: v(1), uCam: v(new Vector3()), uHover: v(255), uSel: v(255), uAlt: v(1), uTime: v(0), uEx: v(14), uPatchK: v(0), uCloudK: v(0), uCloudT: v(0), uTint: v(0.3), uIdRes: v([1, 1]), uPatch: v(new Vector4(0, 0, 1, 1)), uWave: v([0, 1, 2, 3].map(() => new Vector4(0, 1, 0, -1))) };
    this.tiles = new Tiles(hi ? 40 : 28, hi ? 2.0 : 1.4, hi ? 8 : 7);
    const land = new Mesh(this.tiles.g, new ShaderMaterial({ vertexShader: terrainV, fragmentShader: terrainF, uniforms: this.u, side: DoubleSide })), sea = new Mesh(this.tiles.g, new ShaderMaterial({ vertexShader: waterV, fragmentShader: waterF, uniforms: this.u, transparent: true, premultipliedAlpha: true, depthWrite: true }));
    this.sea = sea; land.frustumCulled = sea.frustumCulled = false; sea.renderOrder = 1; this.group.add(land, sea);
    this.clouds = new Mesh(new SphereGeometry(1.0125, hi ? 192 : 96, hi ? 96 : 48), new ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `varying vec3 vP; ${COMMON} ${SEAM} void main(){ vec3 N=normalize(vP),V=normalize(uCam-vP); vec2 uv=uvPix(N); float c=cloudAt(uv); if(c<.02) discard; float e=noise(N*90.)*.5+noise(N*220.)*.3; c=clamp(c*1.05-.25*e*(1.-c),0.,1.); float body=noise(N*30.)*.45+noise(N*74.)*.33+noise(N*170.)*.22;
        vec3 E=normalize(vec3(N.z,0.,-N.x)); float up=cloudAt(uv+vec2(dot(uSun,E),-dot(uSun,cross(N,E)))*.0016), sun=dot(N,uSun), day=smoothstep(-.12,.25,sun); vec3 warm=mix(vec3(1.,.42,.22),vec3(1.),smoothstep(-.02,.32,sun)); vec3 col=warm*(.30+.72*clamp(1.+(c-up)*1.1,.4,1.35))*(.025+.98*day)*mix(1.,.50+.92*body,c); vec3 cell=floor(N*20.); float bolt=step(.988,hash(cell+floor(uTime*5.+hash(cell)*9.)))*smoothstep(.55,.95,c)*smoothstep(.35,.65,body)*(1.-smoothstep(-.25,-.05,sun)); col+=vec3(.55,.70,1.)*bolt*2.4;
        float a=c*mix(.55,.80,c*c)*uCloudK*(1.-.55*pow(1.-max(dot(N,V),0.),4.)); gl_FragColor=vec4(col,a*(1.-uAtlas)); }` })); this.clouds.renderOrder = 6; this.group.add(this.clouds);
    // limb glow: optical depth along the view ray through a thin shell
    const air = new Mesh(new SphereGeometry(1.13, 128, 64), new ShaderMaterial({ side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: this.u, vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `varying vec3 vP; uniform vec3 uSun,uCam; uniform float uAlt,uAtlas; void main(){ vec3 r=normalize(vP-uCam); float tc=max(-dot(uCam,r),0.); vec3 p=uCam+r*tc; float b=length(p), h=max(b-1.,0.); vec3 n=p/b; float s=dot(n,uSun); float dens=exp(-h/.013)*.95+exp(-h/.034)*.30; dens*=1.-smoothstep(.07,.125,h);
        float day=smoothstep(-.32,.30,s), dusk=exp(-(s+.02)*(s+.02)/.0289); float mie=pow(max(dot(r,uSun),0.),9.)*.8; vec3 c=mix(vec3(.10,.34,1.),vec3(.34,.66,1.),exp(-h/.012))*day+vec3(1.,.36,.12)*dusk*exp(-h/.012)*.85+vec3(1.,.72,.45)*mie*day; c=mix(c,vec3(.032,.38,.76)*(.5+.5*day)*exp(-h/.025),uAtlas); gl_FragColor=vec4(c*dens,1.); }` })); air.renderOrder = 7; this.group.add(air);
    const st: number[] = [], sz: number[] = []; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 4200; i++) { const band = r() < 0.45, z = band ? (r() + r() + r() - 1.5) * 0.28 : r() * 2 - 1, a = r() * 6.283, k = Math.sqrt(1 - z * z), x = k * Math.cos(a), y = z, w = k * Math.sin(a); st.push(9 * (x * 0.8 - y * 0.6), 9 * (x * 0.6 + y * 0.8), 9 * w); sz.push(r() ** 6); }
    const sg = new BufferGeometry(); sg.setAttribute('position', new BufferAttribute(new Float32Array(st), 3)); sg.setAttribute('sz', new BufferAttribute(new Float32Array(sz), 1));
    this.group.add(new Points(sg, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...this.u, uDpr: { value: Math.min(devicePixelRatio, 2) } }, vertexShader: `attribute float sz; uniform float uDpr,uAlt; uniform vec3 uCam,uSun; varying float v,h,k; void main(){ v=sz; k=1.-smoothstep(-.15,.1,dot(normalize(uCam),uSun))*(1.-smoothstep(.02,.16,uAlt)); h=fract(position.x*71.7); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=(1.5+sz*2.6)*uDpr; }`, fragmentShader: `varying float v,h,k; uniform float uAtlas; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(mix(vec3(1.,.82,.66),vec3(.68,.82,1.),h)*(1.-smoothstep(.2,1.,d))*(.28+2.2*v)*k*(1.-.91*uAtlas),1.); }` })));
  }
  private tex(img: ImageBitmap, red: boolean, mip = true, repeat = true) { const t = new Texture(img as any); t.colorSpace = NoColorSpace; t.flipY = false; t.generateMipmaps = mip; t.minFilter = mip ? LinearMipmapLinearFilter : LinearFilter; t.magFilter = LinearFilter; t.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping; if (mip) t.anisotropy = Math.min(8, this.gl.capabilities.getMaxAnisotropy()); if (red) t.format = RedFormat; t.needsUpdate = true; return t; }
  async load(base: string, hi: boolean, gl: WebGLRenderer, areaIndex: (iso: string) => number, onIso: (l: Country[]) => void) {
    this.base = base; this.gl = gl; const k = hi ? '8k' : '4k', T = `${base}textures/`;
    const [co, cs, su, ni, id, re, cl, geo] = await Promise.all([image(`${T}colour-${k}.webp`), image(`${T}coast-${k}.webp`), image(`${T}surface-4k.webp`), image(`${T}night-${k}.webp`), image(`${T}ids-4k.png`), image(`${T}relief-4k.webp`), image(`${T}clouds-4k.webp`), fetch(`${base}data/geo.json`).then((r) => r.json())]);
    const u = this.u; u.uColour.value = this.tex(co, false); u.uCoast.value = this.tex(cs, true); u.uSurf.value = this.tex(su, false); u.uNight.value = this.tex(ni, true); u.uRelief.value = this.tex(re, true); u.uClouds.value = this.tex(cl, true);
    const it = this.tex(id, true, false); it.minFilter = it.magFilter = NearestFilter; u.uIds.value = it; u.uIdRes.value = [id.width, id.height]; const blank = new DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, RGBAFormat); blank.needsUpdate = true; u.uPatchC.value = u.uPatchF.value = blank;
    const c = new OffscreenCanvas(this.idW, this.idH).getContext('2d', { willReadFrequently: true })!; c.imageSmoothingEnabled = false; c.drawImage(id, 0, 0, this.idW, this.idH); const px = c.getImageData(0, 0, this.idW, this.idH).data; this.ids = new Uint8Array(this.idW * this.idH); for (let q = 0; q < this.ids.length; q++) this.ids[q] = px[4 * q];
    const d = this.lut.image.data as Uint8Array; geo.countries.forEach((x: Country, q: number) => { d[(256 + q + 1) * 4] = areaIndex(x[0]); }); this.lut.needsUpdate = true; onIso(geo.countries);
    const p: number[] = [], kd: number[] = [], v = [0, 0, 0];
    for (const l of geo.lines as number[][]) if (l[0] === 1) for (let q = 1; q + 3 < l.length; q += 2) for (const e of [0, 2]) { toXYZ(l[q + e] / 100, l[q + e + 1] / 100, v); p.push(...v); kd.push(l[0]); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('kind', new BufferAttribute(new Float32Array(kd), 1));
    this.lines = new LineSegments(g, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: `varying float vF; ${COMMON} void main(){ vec3 n=normalize(position); vF=smoothstep(0.,.3,dot(n,normalize(uCam-position))); vec2 uv=uvOf(n); vec3 p=n*(1.+max(heightAt(uv),0.)+.0004+.0012*min(uAlt,1.)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: `varying float vF; uniform float uAtlas; void main(){ gl_FragColor=mix(vec4(1.,.95,.82,.34*vF),vec4(.22,.38,.55,.31*vF),uAtlas); }` })); this.lines.renderOrder = 2; this.lines.frustumCulled = false; this.group.add(this.lines); this.ready = true;
  }
  /** country at lon/lat, 1-based index; 0 = sea */
  pick(lon: number, lat: number) { const x = Math.floor(((lon + 180) / 360) * this.idW) % this.idW, y = Math.min(this.idH - 1, Math.floor(((90 - lat) / 180) * this.idH)); return this.ids?.[y * this.idW + x] ?? 0; }
  /** colour and lift (0..1) for every area; the change is animated */
  setColors(f: (area: number) => { c: Color; a: number; h: number; ring?: number }) {
    const d = this.lut.image.data as Uint8Array; for (let i = 1; i < 256; i++) { const x = f(d[(256 + i) * 4]), c = x.c.clone().convertLinearToSRGB(); this.to.set([c.r * 255, c.g * 255, c.b * 255, x.a * 255], i * 4); this.lift[i] = x.h * 255; d[(512 + i) * 4 + 1] = (x.ring ?? 0) * 255; } this.moving = 3; this.lut.needsUpdate = true;
  }
  shock(lon: number, lat: number) { const p = toXYZ(lon, lat, [0, 0, 0]); (this.u.uWave.value as Vector4[])[this.wave++ % 4].set(p[0], p[1], p[2], 0); }
  private async usePatch(id: string) {
    this.loading = id; let t = this.patchTex.get(id); try { if (!t) { const [a, b] = await Promise.all([image(`${this.base}textures/close/${id}.webp`), image(`${this.base}textures/close/${id}-form.webp`)]); t = [this.tex(a, false, true, false), this.tex(b, true, false, false)]; this.patchTex.set(id, t); if (this.patchTex.size > 4) { const k = [...this.patchTex.keys()].find((x) => x !== id && x !== this.patchId)!; this.patchTex.get(k)!.forEach((x) => x.dispose()); this.patchTex.delete(k); } } }
    catch { this.closeUps = false; return; } finally { this.loading = ''; }
    const p = PATCHES.find((x) => x.id === id)!; this.patchId = id; this.u.uPatchC.value = t![0]; this.u.uPatchF.value = t![1]; this.u.uPatchK.value = 0; (this.u.uPatch.value as Vector4).set((p.lon - p.w / 2 + 180) / 360, (90 - p.lat - p.h / 2) / 180, p.w / 360, p.h / 180);
  }
  update(dt: number, cam: PerspectiveCamera, lon: number, lat: number, alt: number) {
    const u = this.u; u.uDeckClouds.value = this.cloudOn; u.uTime.value = (u.uTime.value + dt) % 4000; u.uCam.value.copy(cam.position); u.uAlt.value = alt; u.uEx.value = 3.6 + 12.4 * Math.min(1, Math.max(0, (alt - 0.03) / 0.8)); u.uCloudT.value = -(u.uTime.value * 0.00004); u.uCloudK.value += (this.cloudOn * Math.min(1, Math.max(0, (alt - 0.35) / 0.9)) - u.uCloudK.value) * Math.min(1, dt * 3); this.clouds.visible = u.uCloudK.value * (1 - u.uAtlas.value) > .01;
    this.sea.visible = u.uAtlas.value < 1;
    for (const w of u.uWave.value as Vector4[]) if (w.w >= 0) { w.w += dt; if (w.w > 8) w.w = -1; }
    if (alt < 0.75 && this.closeUps && !this.loading) { const p = PATCHES.find((x) => Math.abs(x.lon - lon) < x.w * 0.7 && Math.abs(x.lat - lat) < x.h * 0.7); if (p && p.id !== this.patchId) void this.usePatch(p.id); }
    if (this.patchId) { const on = alt < 1.1 ? 1 : 0; u.uPatchK.value += (on - u.uPatchK.value) * Math.min(1, dt * 2.5); }
    if (this.moving > 0) { this.moving -= dt; const k = 1 - Math.exp(-dt * 3), d = this.lut.image.data as Uint8Array; for (let i = 4; i < 1024; i++) { this.now[i] += (this.to[i] - this.now[i]) * k; d[i] = this.now[i]; } for (let i = 1; i < 256; i++) { this.liftNow[i] += (this.lift[i] - this.liftNow[i]) * k; d[(512 + i) * 4] = this.liftNow[i]; } this.lut.needsUpdate = true; }
    this.tiles.update(cam);
  }
}

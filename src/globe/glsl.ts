/** Shader pieces shared by terrain, water and the lifted countries. */
export const COMMON = /* glsl */ `
precision highp float; precision highp int;
uniform sampler2D uColour,uCoast,uSurf,uNight,uIds,uLut,uRelief,uClouds,uPatchC,uPatchF;
uniform vec3 uSun,uCam,uDeck; uniform float uHover,uSel,uAlt,uTime,uEx,uPatchK,uCloudK,uCloudT,uTint; uniform vec2 uIdRes; uniform vec4 uPatch; uniform vec4 uWave[4];
const float PI=3.14159265;
vec3 srgb(vec3 c){ return pow(c,vec3(2.2)); }
float sq(float x){ return x*x; }
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
// gradient of the same noise from one lattice lookup instead of four
vec3 slope(vec3 x){ vec3 i=floor(x),f=fract(x),u=f*f*(3.-2.*f),du=6.*f*(1.-f); float a=hash(i),b=hash(i+vec3(1,0,0)),c=hash(i+vec3(0,1,0)),d=hash(i+vec3(1,1,0)),e=hash(i+vec3(0,0,1)),g=hash(i+vec3(1,0,1)),h=hash(i+vec3(0,1,1)),k=hash(i+vec3(1,1,1));
  float k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+h,k6=a-b-e+g,k7=-a+b+c-d+e-g-h+k; return du*(vec3(k1,k2,k3)+u.yzx*vec3(k4,k5,k6)+u.zxy*vec3(k6,k4,k5)+k7*u.yzx*u.zxy); }
vec2 uvOf(vec3 n){ return vec2(atan(n.x,n.z)/(2.*PI)+.5,.5-asin(clamp(n.y,-1.,1.))/PI); }
// close-up window: 0..1 inside, blend falls to nothing at its edge
vec2 inPatch(vec2 uv){ return (uv-uPatch.xy)/uPatch.zw; }
float patchK(vec2 q){ vec2 e=min(q,1.-q); return uPatchK*smoothstep(0.,.09,min(e.x,e.y)); }
float plane(vec2 q,float k){ q=clamp(q,.001,.999); return textureLod(uPatchF,vec2(q.x,(q.y+k)*.25),0.).r; }
float metres(float c){ float s=(c-.502)/.498; return s<0.?-s*s*8000.:s*s*6500.; }
float coastAt(vec2 uv){ float s=textureLod(uCoast,uv,0.).r-.502; vec2 q=inPatch(uv); float k=patchK(q); return k>0.?mix(s,plane(q,3.)-.502,k):s; }
/** displacement above sea level in earth radii */
float heightAt(vec2 uv){
  float m=metres(textureLod(uRelief,uv,0.).r), s=textureLod(uCoast,uv,0.).r-.502; vec2 q=inPatch(uv); float k=patchK(q);
  if(k>0.){ m=mix(m,metres(plane(q,2.)),k); s=mix(s,(plane(q,3.)-.502)*.6,k); }
  float r=6371000., far=smoothstep(.02,.35,uAlt), b=.00017*(1.-far); /* close up the sea floor rises, so that small islands sit where their shore is */ return s>0.?max(m,0.)*uEx/r*smoothstep(.0,.3,s)+.00027*max(smoothstep(0.,.05,s),b/.00027):b+(min(m,-4.)*uEx*.42/r*smoothstep(0.,.3,-s)-.0004*smoothstep(0.,.15,-s))*mix(.12,1.,far); }
float ring(vec3 n){ float a=0.; for(int i=0;i<4;i++){ if(uWave[i].w<0.) continue; float d=acos(clamp(dot(n,uWave[i].xyz),-1.,1.)), t=uWave[i].w, r=t*.30; a+=exp(-sq((d-r)/(.012+t*.012)))*exp(-t*.75)+.35*exp(-sq((d-r*.72)/(.02+t*.01)))*exp(-t*1.1); } return a; }
float cloudAt(vec2 uv){ float c=texture2D(uClouds,uv+vec2(uCloudT,0.)).r; return c*c*(1.9-.9*c); }
`;
/** picks the uv branch without a seam at the date line */
export const SEAM = /* glsl */ `vec2 uvPix(vec3 n){ vec2 uv=uvOf(n); float b=fract(uv.x+.5)-.5; return vec2(fwidth(uv.x)<=fwidth(b)+1e-5?uv.x:b,uv.y); }`;

/** At high magnification the global coastline raster can miss a whole river
 * port. Fit a small schematic basin under the visible quay. Local units
 * match Harbours, so the bed, water and cranes still meet as scale changes. */
export const BASIN = /* glsl */ `
uniform vec4 uPort,uQuay;
uniform vec3 uHeading;
// At deck scale the route can be narrower than one terrain pixel. Give
// the tracked vessel a navigable channel with low banks. The cut is
// local to this camera and has no effect on navigation or trade.
float fairway(vec3 n) {
  vec3 d=n-uDeck;
  if(dot(d,d)>.000121) return 1.;
  float side=abs(dot(d,cross(uDeck,uHeading)));
  float end=abs(dot(d,uHeading));
  return max(side-.00072,end-.008)*256.;
}
uniform sampler2D uShore;
uniform float uShoreK;
vec2 localQuay(vec3 n) {
  vec3 d=n-uPort.xyz;
  if(uPort.w<=0.||dot(d,d)>.0004) return vec2(100.);
  return vec2(dot(d,uQuay.xyz),dot(d,cross(uPort.xyz,uQuay.xyz)))/uPort.w;
}
float basin(vec2 p) {
  vec2 q=abs(p+vec2(0.,.31))-vec2(uQuay.w-.03,.21);
  return length(max(q,0.))+min(max(q.x,q.y),0.)-.17;
}
float localCoast(vec3 n,float sd) {
  if(uPort.w<=0.) return min(sd,fairway(n));
  vec3 c=uPort.xyz,d=n-c;
  if(dot(d,d)>.0004) return sd;
  if(uShoreK>0.) {
    vec3 east=normalize(vec3(c.z,0.,-c.x));
    vec2 p=vec2(dot(d,east),dot(d,cross(east,c)))*(6371./96.);
    float k=uShoreK*(1.-smoothstep(.31,.49,max(abs(p.x),abs(p.y))));
    sd=mix(sd,(textureLod(uShore,p+.5,0.).r-.502)*.52,k);
  }
  return min(sd,basin(localQuay(n)));
}
float bed(vec3 n,float h) {
  if(uPort.w<=0.) {
    vec3 d=n-uDeck;
    if(dot(d,d)>.000121) return h;
    float cut=fairway(n);
    float shore=mix(.00016,.00029,smoothstep(-.012,.025,cut));
    return mix(min(h,shore),h,smoothstep(.004,.009,length(d)));
  }
  vec2 p=localQuay(n);
  float quay=max(abs(p.x)-uQuay.w,abs(p.y-.45)-.49);
  h=mix(min(h,.00026),h,smoothstep(.0,.32,quay));
  float sd=localCoast(n,.5);
  return mix(.00018,h,smoothstep(-.01,.08,sd));
}`;

export const LAND = /* glsl */ `
float idAt(vec2 c){ return floor(texelFetch(uIds,ivec2(int(mod(c.x,uIdRes.x)),int(clamp(c.y,0.,uIdRes.y-1.))),0).r*255.+.5); }
vec3 landColour(vec2 uv,vec3 p,float land){
  vec3 c=texture2D(uColour,uv).rgb; vec2 q=inPatch(uv); float k=patchK(q); if(k>0.) c=mix(c,texture2D(uPatchC,q).rgb,k);
  float dark=1.-smoothstep(.02,.085,max(c.r,c.g)); c=srgb(c); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.18); c=c*1.75/(1.+l*1.35)+srgb(vec3(.09,.10,.085)); c=mix(c,srgb(vec3(.09,.29,.40)),dark); // lakes are black in the source
  float near=1.-smoothstep(.02,.22,uAlt); if(near*land>.01) c*=1.+near*((noise(p*2600.)-.5)*.30+(noise(p*9000.)-.5)*.22);
  return c; }
vec3 normalAt(vec2 uv,vec3 N,float amp){ vec2 s=texture2D(uSurf,uv).rg; vec2 q=inPatch(uv); float k=patchK(q); if(k>0.) s=mix(s,vec2(plane(q,0.),plane(q,1.)),k);
  vec2 g=(s-.5)*2.; vec3 E=normalize(vec3(N.z,0.,-N.x)),T=cross(N,E); return normalize(N+(E*g.x-T*g.y)*amp); }
`;

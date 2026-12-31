import {
  DoubleSide, Float32BufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform,
} from 'three';
import { COMMON } from './glsl';

/** A cartographic symbol, scaled for legibility. The gate is fixed on the
 * route, while its signal towers scale with distance like the vessel models.
 * One instance of each mesh per affected passage. */
const frame = /* glsl */ `
  attribute vec3 p,d;
  attribute vec2 s; // severity, deployment
  ${COMMON}
  float span(){
    float r=distance(p,uCam);
    return min(.126*r,.011)+.053*smoothstep(.07,1.3,r);
  }
  vec3 at(vec3 local,float w){
    vec3 n=normalize(p+(d*local.x+cross(d,p)*local.z)*w);
    // Match the displaced coast at close range. At globe scale only the
    // signal beams matter, so skip the four texture reads per vertex.
    float h=.00027;
    if(uAlt<.09) h=max(h,heightAt(uvOf(n))*(1.-smoothstep(.06,.09,uAlt)));
    return n*(1.00003+h+w*local.y*s.y);
  }
`;

// Two striped, faceted sea marks with a broad foot, tapered column,
// cantilevered lantern gallery and a capped light.
function towers(uniforms: Record<string, IUniform>) {
  const profile = [
    [-.16,.084], [.025,.084], [.035,.077], [.035,.059], [.058,.059],
    [.074,.043], [.074,.032], [.244,.025], [.262,.047], [.282,.047],
    [.282,.027], [.321,.027], [.321,.033], [.333,.033], [.345,0],
  ];
  const points: number[] = [], indices: number[] = [];
  const sides = 12;
  for (const x of [-1, 1]) {
    const start = points.length / 3;
    profile.forEach(([y, radius], k) => {
      for (let j = 0; j < sides; j++) {
        const a = 2 * Math.PI * j / sides;
        points.push(x + radius * Math.cos(a), y, radius * Math.sin(a));
        if (!k) continue;
        const i = start + (k - 1) * sides, l = i + j, r = i + (j + 1) % sides;
        indices.push(l, l + sides, r, r, l + sides, r + sides);
      }
    });
  }
  const geo = new InstancedBufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(points, 3));
  geo.setIndex(indices);
  const mesh = new Mesh(geo, new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      ${frame}
      varying vec3 vPos;
      varying vec2 vPaint;
      void main(){
        vPaint=vec2(position.y,s.x);
        vPos=at(position,span());
        gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vPos;
      varying vec2 vPaint;
      uniform vec3 uSun,uCam;
      uniform float uTime;
      void main(){
        vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));
        vec3 view=normalize(uCam-vPos);
        float fill=.23+.28*max(dot(view,n),0.)+.83*max(dot(n,uSun),0.);
        float spec=pow(max(0.,dot(n,normalize(view+uSun))),26.);
        float h=vPaint.x;
        vec3 enamel=mix(vec3(.84,.24,.012),vec3(.69,.027,.014),step(.97,vPaint.y));
        vec3 c=vec3(.024,.043,.062);
        if((h>.035&&h<.072)||(h>.12&&h<.21)) c=enamel;
        if((h>.106&&h<.12)||(h>.21&&h<.224)) c=vec3(.94,.89,.77);
        c=c*fill+.24*spec;
        if(h>.282&&h<.321) c=vec3(3.2,.34,.06)*(1.2+.65*cos(uTime*3.4));
        if(h>.270&&h<.282) c=vec3(.76,.38,.1);
        gl_FragColor=vec4(c,1.);
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

// Draw the navigation overlay in the same tangent frame as the towers.
// The first strip lies on the surface, the second is a vertical signal.
function signals(uniforms: Record<string, IUniform>) {
  const points: number[] = [], indices: number[] = [];
  for (const panel of [0, 1]) {
    const rows = panel ? 1 : 8;
    for (let i = 0; i <= 48; i++) {
      for (let j = 0; j <= rows; j++) {
        const k = points.length / 3, n = k + rows + 1;
        points.push(i / 24 - 1, 2 * j / rows - 1, panel);
        if (i < 48 && j < rows) indices.push(k, k + 1, n, n, k + 1, n + 1);
      }
    }
  }
  const geo = new InstancedBufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(points, 3));
  geo.setIndex(indices);
  const mesh = new Mesh(geo, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */ `
      ${frame}
      varying vec3 vQ;
      varying vec2 vS;
      void main(){
        float w=span();
        vS=s;
        vec3 q=position.z<.5
          ? vec3(position.x*1.25,.006,position.y*.35)
          : vec3(position.x,(position.y+1.)*.22,0.);
        vQ=vec3(q.x,position.z<.5?q.z:q.y,position.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(at(q,w),1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vQ;
      varying vec2 vS;
      uniform float uTime;
      float band(float x,float width){
        float aa=fwidth(x)*.6+.0001;
        return 1.-smoothstep(width-aa,width+aa,abs(x));
      }
      void main(){
        vec2 q=vQ.xy;
        float x=abs(q.x);
        float shut=step(.97,vS.x);
        vec3 light=mix(vec3(1.2,.36,.038),vec3(1.1,.035,.025),shut);
        float openGap=mix(max(.17,1.-vS.x),0.,shut);
        float deployed=smoothstep(openGap-.02,openGap+.02,x+vS.y-1.);
        if(vQ.z<.5){
          vec2 b=vec2(x-1.,q.y);
          float r=length(b);
          float pad=band(r-.155,.006)+.45*band(r-.225,.003);
          float shadow=.8*(1.-smoothstep(.085,.225,r));
          float lane=(1.-smoothstep(.01,.18,abs(q.y)))*deployed*step(x,1.);
          float edge=band(abs(q.y)-.105,.007)*step(x,.91)*deployed;
          vec3 c=mix(vec3(.015,.021,.033),light,max(max(pad,edge),lane*.17));
          float alpha=max(max(.54*pad+shadow,edge*.85),lane*.63);
          gl_FragColor=vec4(c,clamp(alpha,0.,1.)*vS.y);
        }else{
          float y=q.y-.151, ay=abs(y);
          float base=band(y,.14);
          float trim=band(ay-.136,.005);
          float tick=(q.x+y*.62)*16.;
          float aa=clamp(.65*fwidth(tick),.01,.5);
          float stripe=1.-smoothstep(.18-aa,.18+aa,abs(fract(tick)-.5));
          float pulse=.5+.5*cos(uTime*3.4+x*6.);
          float signal=band(ay-.105,.016)*stripe*(.6+.4*pulse);
          vec3 c=mix(vec3(.006,.015,.023),light,.045+.23*stripe);
          c=mix(c,light*1.4,max(trim,signal));
          float alpha=(.08+.48*base+.40*max(signal,trim))*deployed*(1.-smoothstep(.14,.20,ay));
          // Repeat the timeline's disruption diamond at the crossing.
          float r=(x+ay)*1.3;
          float badge=band(r,.195)*shut*smoothstep(.83,1.,vS.y);
          vec3 signColour=mix(vec3(.012,.018,.028),light,band(r-.174,.007));
          float marking=band(ay-x,.017)*band(r,.121);
          signColour=mix(signColour,vec3(.97,.14,.12),marking);
          gl_FragColor=vec4(mix(c,signColour,badge),max(alpha,badge));
        }
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return mesh;
}

export function closureMeshes(u: Record<string, IUniform>) {
  return [towers(u), signals(u)];
}

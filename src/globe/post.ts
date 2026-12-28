import { BufferAttribute, BufferGeometry, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, ShaderMaterial, Vector2, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three';

const V = `varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
/** HDR scene, bloom from a small blur pyramid, filmic tone curve, vignette and dithering. */
export class Post {
  private scene: WebGLRenderTarget; private mips: WebGLRenderTarget[] = []; private quad: Mesh; private cam = new OrthographicCamera(); private down: ShaderMaterial; private up: ShaderMaterial; private out: ShaderMaterial; bloom = 1;
  constructor(readonly gl: WebGLRenderer, samples: number, readonly levels: number) {
    const opt = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter } as const; this.scene = new WebGLRenderTarget(1, 1, { ...opt, samples, stencilBuffer: true }); for (let i = 0; i < levels; i++) this.mips.push(new WebGLRenderTarget(1, 1, { ...opt, depthBuffer: false }));
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.quad = new Mesh(g); this.quad.frustumCulled = false;
    const mk = (f: string, u: object, extra = {}) => new ShaderMaterial({ vertexShader: V, fragmentShader: f, uniforms: u as any, depthTest: false, depthWrite: false, ...extra });
    this.down = mk(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c=min(texture2D(t,v+o*px).rgb,vec3(12.)); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.75,1.6,l); } return c; } void main(){ gl_FragColor=vec4(s(vec2(0.))*.25+(s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.)))*.125+(s(vec2(1.6,0.))+s(vec2(-1.6,0.))+s(vec2(0.,1.6))+s(vec2(0.,-1.6)))*.0625,1.); }`, { t: { value: null }, px: { value: new Vector2() }, first: { value: 0 } });
    this.up = mk(`varying vec2 v; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); c+=texture2D(t,v+vec2(1.,1.)*px).rgb+texture2D(t,v+vec2(-1.,1.)*px).rgb+texture2D(t,v+vec2(1.,-1.)*px).rgb+texture2D(t,v+vec2(-1.,-1.)*px).rgb; c+=2.*(texture2D(t,v+vec2(1.3,0.)*px).rgb+texture2D(t,v-vec2(1.3,0.)*px).rgb+texture2D(t,v+vec2(0.,1.3)*px).rgb+texture2D(t,v-vec2(0.,1.3)*px).rgb); gl_FragColor=vec4(c/12.,.85); }`, { t: { value: null }, px: { value: new Vector2() } }, { transparent: true, blending: 2 });
    this.out = mk(`varying vec2 v; uniform sampler2D t,b; uniform float k; uniform float time; vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); } void main(){ vec3 c=texture2D(t,v).rgb+texture2D(b,v).rgb*k; vec2 q=v-.5; c*=1.-dot(q,q)*.55; c=aces(c*.95); c=pow(c,vec3(1./2.2)); float n=fract(sin(dot(gl_FragCoord.xy+time,vec2(12.9898,78.233)))*43758.5453); gl_FragColor=vec4(c+(n-.5)/255.,1.); }`, { t: { value: null }, b: { value: null }, k: { value: 0.5 }, time: { value: 0 } });
  }
  size(w: number, h: number) { this.scene.setSize(w, h); this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); }
  private pass(m: ShaderMaterial, to: WebGLRenderTarget | null) { this.quad.material = m; this.gl.setRenderTarget(to); this.gl.render(this.quad, this.cam); }
  render(scene: Scene, cam: Camera, time: number) {
    const gl = this.gl, M = this.mips; gl.setRenderTarget(this.scene); gl.clear(); gl.render(scene, cam); const calls = gl.info.render.calls, tris = gl.info.render.triangles; gl.autoClear = false; let src = this.scene;
    M.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.first.value = i ? 0 : 1; this.pass(this.down, m); src = m; });
    for (let i = M.length - 1; i > 0; i--) { this.up.uniforms.t.value = M[i].texture; this.up.uniforms.px.value.set(1 / M[i].width, 1 / M[i].height); this.pass(this.up, M[i - 1]); }
    const u = this.out.uniforms; u.t.value = this.scene.texture; u.b.value = M[0].texture; u.k.value = 0.42 * this.bloom; u.time.value = time % 10; this.pass(this.out, null); gl.autoClear = true; return { calls, tris };
  }
}

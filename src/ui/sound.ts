/** Synthesised sound: a sea bed that opens up near the water, and a low strike when something breaks. Off until asked for. */
let ctx: AudioContext | null = null, bed: GainNode, tone: BiquadFilterNode, master: GainNode, on = false;
export function setSound(v: boolean) {
  on = v; if (v && !ctx) {
    ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); const n = ctx.sampleRate * 6, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l = l * 0.985 + (Math.random() * 2 - 1) * 0.09; d[i] = l * Math.min(1, i / 9000, (n - i) / 9000); } }
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 160; bed = ctx.createGain(); bed.gain.value = 0.3; s.connect(tone).connect(bed).connect(master); s.start();
    for (const [f, g] of [[55, 0.05], [82.5, 0.03], [110.3, 0.018]]) { const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createOscillator(), m = ctx.createGain(); o.frequency.value = f; a.gain.value = g; l.frequency.value = 0.05 + f / 4000; m.gain.value = g * 0.6; l.connect(m).connect(a.gain); o.connect(a).connect(master); o.start(); l.start(); }
  }
  if (ctx) { void ctx.resume(); master.gain.setTargetAtTime(v ? 0.7 : 0, ctx.currentTime, 0.4); }
}
export function altitude(alt: number) { if (!ctx || !on) return; const near = Math.max(0, Math.min(1, 1 - Math.log10(alt / 0.02) / 2)); tone.frequency.setTargetAtTime(120 + near * near * 1500, ctx.currentTime, 0.3); bed.gain.setTargetAtTime(0.18 + near * 0.5, ctx.currentTime, 0.3); }
export function strike(good = false) {
  if (!ctx || !on) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = good ? 'sine' : 'triangle'; o.frequency.setValueAtTime(good ? 330 : 130, t); o.frequency.exponentialRampToValueAtTime(good ? 495 : 32, t + (good ? 0.25 : 1.1)); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(good ? 0.16 : 0.8, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + (good ? 1.2 : 2.6)); o.connect(g).connect(master); o.start(t); o.stop(t + 2.8);
}

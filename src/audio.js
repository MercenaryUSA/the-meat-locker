// Everything is synthesised; there are no sound files.
export class GameAudio {
  constructor() { this.ctx = null; this.mute = false; this.loops = {}; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; } const c = this.ctx = new AudioContext(); this.out = c.createGain(); this.out.gain.value = .55; const cp = c.createDynamicsCompressor(); this.out.connect(cp); cp.connect(c.destination);
    const L = c.sampleRate * 2, b = this.nb = c.createBuffer(1, L, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < L; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 1.4, c.sampleRate); for (let k = 0; k < 2; k++) { const e = ir.getChannelData(k); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / e.length, 3.2); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .2; this.out.connect(this.rev); this.rev.connect(rg); rg.connect(cp); this.ambient();
  }
  toggle() { this.mute = !this.mute; if (this.out) this.out.gain.value = this.mute ? 0 : .55; return this.mute; }
  noise(dur, f, q, vol, type = 'bandpass', f2 = f, att = .002) { const c = this.ctx; if (!c) return; const t = c.currentTime, s = c.createBufferSource(); s.buffer = this.nb; const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(fl).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur + .02); }
  tone(dur, f, f2, vol, type = 'sine') { const c = this.ctx; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + .02); }
  squish(k = .6) { const n = 2 + (k * 3 | 0); for (let i = 0; i < n; i++) setTimeout(() => this.noise(.1 + Math.random() * .12, 300 + Math.random() * 900, 3, .55 * k, 'bandpass', 120 + Math.random() * 200, .01), i * (28 + Math.random() * 30)); this.tone(.12, 130, 45, .3 * k); }
  slice() { this.noise(.12, 5200, 2, .35, 'bandpass', 1800); this.squish(.35); }
  whoosh() { this.noise(.2, 700, 1.4, .25, 'bandpass', 2200, .06); }
  thud(k) { this.tone(.22, 110, 34, .75 * k); this.noise(.1, 420, 1, .35 * k, 'lowpass', 90); }
  crack() { for (let i = 0; i < 4; i++) setTimeout(() => this.noise(.045, 1500 + Math.random() * 2200, 5, .8, 'bandpass', 700), i * 19); this.tone(.1, 220, 60, .4); }
  gun(k = 1) { this.noise(.32 * k, 3200, .4, 1.1, 'lowpass', 160); this.tone(.18, 170, 36, .9); this.noise(.03, 5500, 1, .7); }
  boom() { this.noise(1.5, 1800, .4, 1.6, 'lowpass', 50); this.tone(.9, 95, 22, 1.5); }
  nail() { this.noise(.06, 2600, 2, .6); this.tone(.07, 420, 130, .35, 'square'); }
  launch() { this.noise(.3, 900, 1.5, .5, 'bandpass', 3800); this.tone(.25, 500, 1600, .1, 'sawtooth'); }
  zap() { this.noise(.07, 4000 + Math.random() * 2000, 2, .4, 'highpass'); this.tone(.06, 120, 55, .25, 'square'); }
  sizzle(v = .3) { this.noise(.25, 6000, 1, v, 'highpass', 4000, .05); }
  shatter() { for (let i = 0; i < 6; i++) setTimeout(() => this.tone(.12, 2200 + Math.random() * 3800, 1600, .09, 'triangle'), i * 18); this.noise(.16, 6500, 1.5, .5, 'highpass', 3000); }
  charge() { this.tone(.75, 160, 2100, .09, 'sawtooth'); }
  rail() { this.noise(.5, 7000, .5, 1, 'lowpass', 120); this.tone(.4, 1900, 55, .4, 'sawtooth'); }
  sonic() { this.tone(.5, 210, 24, 1.1); this.noise(.5, 600, .6, .9, 'lowpass', 60); }
  clang() { for (const f of [410, 663, 1120, 1790]) this.tone(.9, f, f * .97, .16, 'triangle'); this.thud(1); }
  chitter() { for (let i = 0; i < 4; i++) setTimeout(() => this.noise(.02, 3500 + Math.random() * 2500, 9, .16), i * 24); }
  pump() { this.noise(.16, 900, 2, .22, 'bandpass', 2400, .07); this.tone(.16, 190, 330, .05, 'square'); }
  hum() { this.tone(.3, 70, 38, .4, 'sawtooth'); }
  heal() { this.tone(.2, 420 + Math.random() * 300, 900, .05, 'sine'); }
  chain() { for (let i = 0; i < 7; i++) setTimeout(() => this.tone(.07, 1900 + Math.random() * 2400, 1400, .07, 'triangle'), i * 42); }
  click() { this.tone(.03, 1500, 800, .07, 'square'); }
  voice(k) { // formant-synthesised cry of a vat-grown thing
    const c = this.ctx; if (!c || this.vb > c.currentTime) return; const dur = .28 + k * .8 * (.6 + Math.random() * .5), t = c.currentTime; this.vb = t + dur * .6; const o = c.createOscillator(), o2 = c.createOscillator(); o.type = o2.type = 'sawtooth'; const pt = this.pitch || 1, f = (105 + k * 130 + Math.random() * 35) * pt; for (const [x, m] of [[o, 1], [o2, 1.013]]) { x.frequency.setValueAtTime(f * .8 * m, t); x.frequency.linearRampToValueAtTime(f * 1.35 * m, t + dur * .25); x.frequency.linearRampToValueAtTime(f * .6 * m, t + dur); }
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 24 + Math.random() * 14; vg.gain.value = 12 + k * 24; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.4 * (.35 + k * .65), t + .03); g.gain.setValueAtTime(.4 * (.35 + k * .65), t + dur * .55); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    const A = [[730, 8, 1], [1150, 9, .6], [2500, 9, .25]], s = c.createBufferSource(); s.buffer = this.nb; const ng = c.createGain(); ng.gain.value = .25 * k; s.connect(ng); for (const [fr, q, a] of A) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr * (pt > 1 ? 1.17 : 1) * (.9 + Math.random() * .2); b.Q.value = q; const bg = c.createGain(); bg.gain.value = a * 2.2; o.connect(b); o2.connect(b); ng.connect(b); b.connect(bg); bg.connect(g); } g.connect(this.out); for (const x of [o, o2, vib, s]) { x.start(t); x.stop(t + dur + .05); }
  }
  loop(name, on, load = 0) {
    const c = this.ctx; if (!c) return; let L = this.loops[name];
    if (on && !L) { const g = c.createGain(); g.gain.value = 0; g.connect(this.out); L = this.loops[name] = { g, o: [] }; const s = c.createBufferSource(); s.buffer = this.nb; s.loop = true; const f = c.createBiquadFilter();
      if (name === 'saw') { f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = .8; const ng = c.createGain(); ng.gain.value = .3; s.connect(f).connect(ng).connect(g); for (const m of [1, 1.51, 2.03]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 72 * m; const og = c.createGain(); og.gain.value = .2; const lp = c.createBiquadFilter(); lp.frequency.value = 1900; o.connect(lp).connect(og).connect(g); o.start(); L.o.push([o, 72 * m]); } }
      else if (name === 'flame') { f.type = 'lowpass'; f.frequency.value = 850; s.connect(f).connect(g); } else if (name === 'laser') { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 690; const lp = c.createBiquadFilter(); lp.frequency.value = 1600; const og = c.createGain(); og.gain.value = .22; o.connect(lp).connect(og).connect(g); o.start(); L.o.push([o, 690]); f.type = 'highpass'; f.frequency.value = 5200; const ng = c.createGain(); ng.gain.value = .12; s.connect(f).connect(ng).connect(g); } else { f.type = 'bandpass'; f.frequency.value = 420; s.connect(f).connect(g); const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 55; const og = c.createGain(); og.gain.value = .14; o.connect(og).connect(g); o.start(); L.o.push([o, 55]); } s.start(); }
    if (!L) return; const t = c.currentTime; L.g.gain.setTargetAtTime(on ? .4 : 0, t, .04); for (const [o, f] of L.o) o.frequency.setTargetAtTime(f * (1 + load), t, .05);
  }
  ambient() { const c = this.ctx, g = c.createGain(); g.gain.value = .06; g.connect(this.out); for (const f of [41, 61.7, 82.3]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g); o.start(); } const s = c.createBufferSource(); s.buffer = this.nb; s.loop = true; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 210; const ng = c.createGain(); ng.gain.value = .05; s.connect(fl).connect(ng).connect(this.out); s.start(); const drip = () => { this.tone(.06, 1300 + Math.random() * 700, 700, .035); setTimeout(drip, 1500 + Math.random() * 5000); }; drip(); }
}

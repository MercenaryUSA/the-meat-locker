// Recorded voice lines: picks a line for the weapon that hurt, plays one at a time, drives the jaw and subtitles.
import man from './voices/lines.json';
import mURL from './voices/m.bin?inline';
import fURL from './voices/f.bin?inline';

export class Voice {
  constructor(G) { this.G = G; this.on = false; this.bytes = {}; this.cache = new Map(); this.last = {}; this.cur = null; this.next = 0; this.weapon = null; this.token = 0; this.el = document.getElementById('sub'); }
  get playing() { return !!this.cur; }
  // a line is about to be allowed again: a synthetic grunt now would run into its opening scream
  get soon() { const d = this.next - performance.now() / 1000; return this.on && d > 0 && d < .9; }
  data(g) { if (!this.bytes[g]) { const s = atob((g === 'f' ? fURL : mURL).split(',')[1]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); this.bytes[g] = b; } return this.bytes[g]; }
  async clip(g, w, i) {
    const key = g + w + i; if (this.cache.has(key)) return this.cache.get(key); const [o, n] = man[g][w][i], b = this.data(g).slice(o, o + n).buffer;
    const p = this.G.audio.ctx.decodeAudioData(b); this.cache.set(key, p); if (this.cache.size > 40) this.cache.delete(this.cache.keys().next().value); return p;
  }
  // returns true if a line is (now) being spoken
  say(w) {
    const { G } = this, c = G.audio.ctx; if (!this.on || !c || G.audio.mute || !man.m[w]) return false; const t = performance.now() / 1000;
    if (this.cur) { if (this.weapon === w || t - this.cur.t < 1.3) return true; this.stop(.12); } else if (t < this.next && this.weapon === w) return false;
    const g = G.ch.vox.sex, n = man[g][w].length, i = this.last[w] === undefined ? Math.random() * n | 0 : (this.last[w] + 1) % n; this.last[w] = i; this.weapon = w; const k = this.cur = { t, id: ++this.token, text: man.text[w][i], w, i };
    this.clip(g, w, i).then((buf) => {
      if (this.cur !== k) return; const s = k.src = c.createBufferSource(), v = k.gain = c.createGain(), a = k.an = c.createAnalyser(); a.fftSize = 512; s.buffer = buf; v.gain.value = 1.5; s.connect(a).connect(v).connect(G.audio.out); s.onended = () => { if (this.cur === k) this.end(); }; s.start(); if (this.el) { this.el.textContent = k.text; this.el.classList.add('on'); }
    }).catch(() => { if (this.cur === k) this.end(); });
    return true;
  }
  end() { this.cur = null; this.next = performance.now() / 1000 + 1.1 + Math.random() * 1.6; this.el?.classList.remove('on'); }
  stop(fade = .08) { const k = this.cur; if (!k) return; if (k.src) { const c = this.G.audio.ctx; k.gain.gain.setTargetAtTime(0, c.currentTime, fade / 3); k.src.stop(c.currentTime + fade * 2); } this.end(); }
  reset() { this.stop(.05); this.next = 0; this.weapon = null; }
  // per frame: jaw opening from loudness, pitch drop in slow motion
  update(ch) {
    const k = this.cur; if (!k?.src) return; if (!ch.alive || ch.conscious < .12 || !ch.hasMouth()) return this.stop(.06);
    k.src.playbackRate.value = .55 + .45 * Math.min(1, this.G.ts ?? 1); const d = this.buf ||= new Float32Array(512); k.an.getFloatTimeDomainData(d); let s = 0; for (let i = 0; i < 512; i++) s += d[i] * d[i]; ch.mouth = Math.min(1, Math.max(ch.mouth * .8, Math.sqrt(s / 512) * 4.2));
  }
}

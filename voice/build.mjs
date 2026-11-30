// voice/raw/{m,f}{0..6}.mp3 -> src/voices/{m,f}.bin (one small mp3 per line) + src/voices/lines.json
// Usage: npm run voices
import fs from 'fs';
import { Mp3Encoder } from '@breezystack/lamejs';
import { decode } from './decode.mjs';
const L = JSON.parse(fs.readFileSync('voice/lines.json')), keys = Object.keys(L), batches = [keys.slice(0, 3)];
for (let i = 3; i < keys.length; i += 8) batches.push(keys.slice(i, i + 8));
const cuts = JSON.parse(fs.readFileSync('voice/cuts.json'));
const text = (s) => s.replace(/\[[^\]]*\]\s*/g, ''), man = { text: Object.fromEntries(keys.map((k) => [k, L[k].map(text)])), m: {}, f: {} };
fs.mkdirSync('src/voices', { recursive: true });
for (const g of ['m', 'f']) {
  const parts = []; let off = 0, total = 0;
  for (let b = 0; b < batches.length; b++) {
    const d = await decode(`voice/raw/${g}${b}.mp3`), lines = batches[b].flatMap((k) => L[k].map((s, i) => [k, i, s])), segs = cuts[`${g}${b}`].map(([a, e]) => [Math.max(0, Math.round((a - .05) * d.sr)), Math.min(d.x.length, Math.round((e + .14) * d.sr))]); if (segs.length !== lines.length) throw new Error(`${g}${b}: ${segs.length} cuts for ${lines.length} lines; rerun voice/align.py`);
    segs.forEach(([a, e], i) => {
      const x = d.x.slice(a, e), r = Math.round(d.sr / 24000 * 1e6) / 1e6, n = Math.floor(x.length * 24000 / d.sr), y = new Float32Array(n); for (let k = 0; k < n; k++) { const p = k * d.sr / 24000, q = p | 0; let s = 0, c = 0; for (let t = q - 1; t <= q + 1; t++) if (t >= 0 && t < x.length) { const w = 1 - Math.abs(t - p) / 2; s += x[t] * w; c += w; } y[k] = s / c; }
      let pk = 0, rms = 0; for (const v of y) { pk = Math.max(pk, Math.abs(v)); rms += v * v; } rms = Math.sqrt(rms / n); const gain = Math.min(.96 / pk, .17 / rms), f = 240, out = new Int16Array(n); for (let k = 0; k < n; k++) out[k] = Math.max(-1, Math.min(1, y[k] * gain)) * 32767 * Math.min(1, k / f, (n - k) / f);
      const enc = new Mp3Encoder(1, 24000, 48), bufs = []; for (let k = 0; k < n; k += 576) { const o = enc.encodeBuffer(out.subarray(k, k + 576)); if (o.length) bufs.push(Buffer.from(o)); } bufs.push(Buffer.from(enc.flush())); const mp3 = Buffer.concat(bufs);
      (man[g][lines[i][0]] ||= []).push([off, mp3.length, +(n / 24000).toFixed(2)]); parts.push(mp3); off += mp3.length; total += n / 24000;
    });
  }
  fs.writeFileSync(`src/voices/${g}.bin`, Buffer.concat(parts)); console.log(g, parts.length, 'clips', total.toFixed(0) + 's', (off / 1024).toFixed(0) + ' KB');
}
fs.writeFileSync('src/voices/lines.json', JSON.stringify(man));

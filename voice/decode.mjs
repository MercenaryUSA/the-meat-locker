// mp3 file -> mono samples
import fs from 'fs';
import { MPEGDecoder } from 'mpg123-decoder';

export async function decode(file) {
  const d = new MPEGDecoder(); await d.ready; const r = d.decode(fs.readFileSync(file)); d.free();
  const a = r.channelData[0], b = r.channelData[1] || a, x = new Float32Array(a.length); for (let i = 0; i < x.length; i++) x[i] = (a[i] + b[i]) / 2; return { x, sr: r.sampleRate };
}

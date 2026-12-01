// Body paint. A sparse 3D texture in rest space: space is cut into 24 mm cells, and cells that get painted are given a
// brick (8³ texels of 3 mm, plus a border for filtering) in an atlas. Paint follows the skin because skin is drawn from rest space.
import * as THREE from 'three';
import { V, NX, NY, NZ, OX, OY, OZ } from './voxbody.js';
const CELL = .024, B = 8, P = B + 2, TX = CELL / B, CX = Math.ceil(NX * V / CELL), CY = Math.ceil(NY * V / CELL), CZ = Math.ceil(NZ * V / CELL), AX = 24, AY = 24, AZ = 16, W = AX * P, H = AY * P, D = AZ * P;
const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, hash = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
const tex3 = (a, w, h, d, linear) => { const t = new THREE.Data3DTexture(a, w, h, d); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
export const PAINT_GLSL = /* glsl */`
uniform highp sampler3D uPTex,uPIdx;
vec4 paintAt(vec3 q){vec3 g=(q-vec3(${OX.toFixed(4)},${OY.toFixed(4)},${OZ.toFixed(4)}))/${CELL.toFixed(4)};ivec3 c=ivec3(floor(g));
 if(c.x<0||c.y<0||c.z<0||c.x>=${CX}||c.y>=${CY}||c.z>=${CZ})return vec4(0.);
 vec4 e=texelFetch(uPIdx,c,0);if(e.a<.5)return vec4(0.);
 return textureLod(uPTex,(floor(e.xyz*255.+.5)*${P.toFixed(1)}+1.+fract(g)*${B.toFixed(1)})/vec3(${W.toFixed(1)},${H.toFixed(1)},${D.toFixed(1)}),0.);}
`;
export const paintUniforms = () => ({ uPTex: { value: tex3(new Uint8Array(4), 1, 1, 1, true) }, uPIdx: { value: tex3(new Uint8Array(CX * CY * CZ * 4), CX, CY, CZ, false) } });

export class Paint {
  constructor(renderer, u) { this.r = renderer; this.u = u; this.idx = u.uPIdx.value; this.data = null; this.n = 0; this.slot = new Int32Array(CX * CY * CZ).fill(-1); this.dirty = new Set(); this.seed = 0; this.full = false; }
  get empty() { return !this.n; }
  clear() { if (!this.n) return; this.n = 0; this.full = false; this.slot.fill(-1); this.idx.image.data.fill(0); this.idx.needsUpdate = true; this.dirty.clear(); }
  start() { this.data = new Uint8Array(W * H * D * 4); this.u.uPTex.value = tex3(this.data, W, H, D, true); this.scratch = tex3(new Uint8Array(P * P * P * 4), P, P, P, false); this.pos = new V3(); }
  brick(c, col) {
    if (this.slot[c] >= 0) return this.slot[c]; if (this.n >= AX * AY * AZ) { this.full = true; return -1; } if (!this.data) this.start(); const s = this.slot[c] = this.n++, bx = s % AX, by = (s / AX | 0) % AY, bz = s / (AX * AY) | 0;
    for (let z = 0; z < P; z++) for (let y = 0; y < P; y++) { let k = (bx * P + W * (by * P + y + H * (bz * P + z))) * 4; for (let x = 0; x < P; x++, k += 4) { this.data[k] = col[0]; this.data[k + 1] = col[1]; this.data[k + 2] = col[2]; this.data[k + 3] = 0; } }
    this.idx.image.data.set([bx, by, bz, 255], c * 4); this.idx.needsUpdate = true; return s;
  }
  /* Paint from a to b (rest space). o: {r, col:[r,g,b], flow 0..1, soft 0..1, grain 0..1, erase, w: V3 (bar half axis), n: V3 (surface normal)} */
  stroke(vb, a, b, o) {
    const R = o.r, reach = R + (o.w ? o.w.length() : 0) + TX * 1.5, d = new V3().subVectors(b, a), L2 = d.lengthSq() || 1e-12, lo = new V3().copy(a).min(b).subScalar(reach), hi = new V3().copy(a).max(b).addScalar(reach), seed = ++this.seed % 997, q = new V3(), g = new V3(), N = o.n, wl = o.w ? o.w.lengthSq() : 0, flow = o.flow ?? 1, soft = o.soft ?? 0, grain = o.grain ?? 0, col = o.col, HS = .0075, bx = (v, of, n) => clamp(Math.floor((v - of) / CELL), 0, n - 1); let hit = 0;
    const c0 = [bx(lo.x - TX, OX, CX), bx(lo.y - TX, OY, CY), bx(lo.z - TX, OZ, CZ)], c1 = [bx(hi.x + TX, OX, CX), bx(hi.y + TX, OY, CY), bx(hi.z + TX, OZ, CZ)];
    for (let cz = c0[2]; cz <= c1[2]; cz++) for (let cy = c0[1]; cy <= c1[1]; cy++) for (let cx = c0[0]; cx <= c1[0]; cx++) {
      const c = cx + CX * (cy + CY * cz); let s = this.slot[c]; if (s < 0 && o.erase) continue; let base = s < 0 ? -1 : this.base(s), touched = false;
      // is any surface near this cell?
      q.set(OX + (cx + .5) * CELL, OY + (cy + .5) * CELL, OZ + (cz + .5) * CELL); if (Math.abs(vb.at(q.x, q.y, q.z)) > .034 && Math.abs(vb.at(q.x, q.y, q.z, vb.orig)) > 62) continue;
      for (let z = 0; z < P; z++) { const wz = OZ + cz * CELL + (z - .5) * TX; if (wz < lo.z || wz > hi.z) continue; for (let y = 0; y < P; y++) { const wy = OY + cy * CELL + (y - .5) * TX; if (wy < lo.y || wy > hi.y) continue; for (let x = 0; x < P; x++) {
        const wx = OX + cx * CELL + (x - .5) * TX; if (wx < lo.x || wx > hi.x) continue; let px = wx - a.x, py = wy - a.y, pz = wz - a.z; const t = clamp((px * d.x + py * d.y + pz * d.z) / L2, 0, 1); px -= d.x * t; py -= d.y * t; pz -= d.z * t; if (wl) { const k = clamp((px * o.w.x + py * o.w.y + pz * o.w.z) / wl, -1, 1); px -= o.w.x * k; py -= o.w.y * k; pz -= o.w.z * k; }
        const dist = Math.hypot(px, py, pz); if (dist > R + TX * 1.4) continue; const s0 = vb.at(wx, wy, wz); if (Math.abs(s0) > HS && Math.abs(vb.at(wx, wy, wz, vb.orig)) > HS * 2000) continue;
        if (N) { vb.grad(wx, wy, wz, g); if (g.dot(N) < -.15) continue; }
        let cov = soft ? Math.pow(clamp(1 - dist / R, 0, 1), soft) * flow : clamp((R - dist) / TX + .5, 0, 1) * flow; if (grain) { const h = hash(Math.round(wx / TX), Math.round(wy / TX), Math.round(wz / TX) + seed * 13); cov *= h < grain ? 0 : 1; }
        if (base < 0) { if (cov <= .002 && dist > R + TX) continue; s = this.brick(c, col); if (s < 0) return hit; base = this.base(s); }
        const k = base + (x + W * (y + H * z)) * 4, A = this.data, a0 = A[k + 3] / 255; touched = true;
        if (o.erase) { A[k + 3] = Math.max(0, Math.round(A[k + 3] - cov * 255)); continue; }
        if (a0 < .02) { A[k] = col[0]; A[k + 1] = col[1]; A[k + 2] = col[2]; } if (cov <= .002) continue; hit++;
        const na = a0 + cov * (1 - a0), m = na > 0 ? cov / na : 0; A[k] += Math.round((col[0] - A[k]) * m); A[k + 1] += Math.round((col[1] - A[k + 1]) * m); A[k + 2] += Math.round((col[2] - A[k + 2]) * m); A[k + 3] = Math.min(255, Math.ceil(na * 255));
      } } }
      if (touched) this.dirty.add(s);
    }
    return hit;
  }
  base(s) { return (s % AX * P + W * (((s / AX | 0) % AY) * P + H * ((s / (AX * AY) | 0) * P))) * 4; }
  // alpha and colour stored at a rest-space point
  sample(p) { const fx = (p.x - OX) / CELL, fy = (p.y - OY) / CELL, fz = (p.z - OZ) / CELL, c = Math.floor(fx) + CX * (Math.floor(fy) + CY * Math.floor(fz)), s = this.slot[c]; if (!(s >= 0)) return null; const t = (f) => Math.floor((f - Math.floor(f)) * B) + 1, k = this.base(s) + (t(fx) + W * (t(fy) + H * t(fz))) * 4, A = this.data; return A[k + 3] > 60 ? [A[k], A[k + 1], A[k + 2], A[k + 3] / 255] : null; }
  // send changed bricks to the GPU
  flush() {
    if (!this.dirty.size) return; const t = this.u.uPTex.value, S = this.scratch.image.data;
    if (t.version !== this.sent) { this.sent = t.version; this.dirty.clear(); this.r.initTexture(t); return; }
    for (const s of this.dirty) { const b = this.base(s); for (let z = 0; z < P; z++) for (let y = 0; y < P; y++) { const k = b + W * (y + H * z) * 4; S.set(this.data.subarray(k, k + P * 4), (P * (y + P * z)) * 4); } this.pos.set(s % AX * P, ((s / AX | 0) % AY) * P, (s / (AX * AY) | 0) * P); this.r.copyTextureToTexture(this.scratch, t, null, this.pos); }
    this.dirty.clear();
  }
}

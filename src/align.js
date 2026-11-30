// Surface alignment for close-range tools. A frame is built around the body part nearest the
// pointer; the same frame poses the model and drives the cut, so they cannot disagree.
//   n = normal of the blade plane   d = into the body   w = along the blade (handle at -w)
import * as THREE from 'three';
import { BONES, NB, V } from './voxbody.js';
const V3 = THREE.Vector3, UP = new V3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), RX = new THREE.Quaternion(), XA = new V3(1, 0, 0);
const REACH = .2, TOUCH = .06; // how far the tool notices a limb / how close counts as touching it
// half-width, half-depth of the torso, neck and head, used for a stable outward direction
const ELL = [[.15, .1, -.005], [.126, .086, 0], [.165, .112, -.01], [.055, .055, -.015], [.076, .097, 0]];

const edge = (f) => [f.w.clone().cross(f.d).negate(), f.w.clone(), f.d.clone().negate()]; // blade +y, edge -z
const needle = (f) => { const y = f.d.clone().negate(); return [f.w.clone(), y, f.w.clone().cross(y)]; }; // point -y
// basis: model axes in world; c: contact point on the model; sink: depth at full stroke
export const POSE = {
  hand: { basis: edge, c: [0, .03, -.025], sink: 0, hover: .05, tilt: .25 },
  fists: { basis: (f, cam) => { const z = f.d.clone().negate(), y = UP.clone().applyQuaternion(cam.quaternion); y.addScaledVector(z, -y.dot(z)); if (y.lengthSq() < .01) y.copy(f.w); y.normalize(); return [y.clone().cross(z), y, z]; }, c: [0, .03, -.06], sink: .01, hover: .13, punch: 1 },
  hook: { basis: (f) => [f.d.clone(), f.w.clone(), f.d.clone().cross(f.w)], c: [.104, -.045, 0], sink: .03, hover: .05 },
  bat: { basis: edge, c: [0, .06, -.04], sink: .02, hover: .06, tilt: .4, swing: 1 },
  sledge: { basis: edge, c: [0, .02, -.1], sink: .03, hover: .06, tilt: .4, swing: 1 },
  knife: { basis: (f) => { const y = f.d.clone().multiplyScalar(.82).addScaledVector(f.w, -.57), z = f.w.clone().cross(f.d).normalize(); return [y.clone().cross(z), y, z]; }, c: [0, .24, 0], sink: .02, hover: .025, hold: 1 },
  cleaver: { basis: edge, c: [0, .12, -.075], sink: .05, hover: .04, tilt: .3, swing: 1 },
  axe: { basis: edge, c: [0, .05, -.148], sink: .08, hover: .05, tilt: .35, swing: 1 },
  katana: { basis: edge, c: [0, .3, -.012], sink: .1, hover: .05, tilt: .12 },
  chainsaw: { basis: (f) => { const y = f.d.clone().negate(); return [y.clone().cross(f.w), y, f.w.clone()]; }, c: [0, -.04, .22], sink: 0, hover: .05, hold: 1 },
  drill: { basis: (f, cam) => { const x = f.w.clone(), y = f.d.clone().cross(x); if (y.dot(UP.clone().applyQuaternion(cam.quaternion)) < 0) { x.negate(); y.negate(); } return [x, y, f.d.clone()]; }, c: [0, .005, .38], sink: 0, hover: .04, hold: 1 },
  trap: { basis: (f) => [f.w.clone(), f.n.clone(), f.w.clone().cross(f.n)], c: [0, 0, 0], sink: 0, hover: .05 },
  winch: { basis: (f) => [f.d.clone(), f.w.clone(), f.d.clone().cross(f.w)], c: [.04, 0, 0], sink: .01, hover: .05 },
  dynamite: { basis: edge, c: [0, 0, -.03], sink: 0, hover: .06 },
  pump: { basis: needle, c: [0, -.17, 0], sink: .05, hover: .03, hold: 1 },
  rot: { basis: needle, c: [0, -.135, 0], sink: .03, hover: .05, hold: 1 },
  hemo: { basis: needle, c: [0, -.135, 0], sink: .03, hover: .05, hold: 1 },
  tumor: { basis: needle, c: [0, -.135, 0], sink: .03, hover: .05, hold: 1 },
  adrenaline: { basis: needle, c: [0, -.135, 0], sink: .03, hover: .05, hold: 1 },
  garrote: { ring: 1 },
};

// Mature mode: if a hit lies on the penis, its local axis, centre and radius (matches the shape in voxbody.js); otherwise null.
const SHAFT = [[0, .893, .084], [0, .868, .112], [0, .812, .118]].map((p) => new V3(...p));
export function shaftAt(ch, h) {
  if (!ch.vox.mature || ch.vox.sex !== 'm' || !h || h.own !== 0 || h.piece.org) return null; const q = new V3(); let r = null, bd = .0215;
  for (const i of [0, 1]) { const l = new THREE.Line3(SHAFT[i], SHAFT[i + 1]); l.closestPointToPoint(h.rest, true, q); const d = q.distanceTo(h.rest); if (d < bd) { bd = d; r = { c: q.clone(), d: SHAFT[i].clone().sub(SHAFT[i + 1]).normalize(), R: .0165 }; } }
  if (r) r.c.y = Math.max(.82, r.c.y); return r;
}

export class Aligner {
  constructor(W) { this.W = W; this.G = W.G; this.side = new V3(); this.mv = new V3(); this.lastC = new V3(); this.lk = null; this.g = null; this.n = 0; }
  reset() { this.lk = null; this.gf = null; this.mv.set(0, 0, 0); }
  // closest body part to a ray that misses everything
  near(ray) {
    const { ch } = this.G, c = new V3(), q = new V3(); let best = null, bd = REACH;
    for (const piece of ch.pieces.values()) for (const body of piece.bodies) if (body && !piece.org?.in) for (const s of body.spheres) { body.toWorld(s.c, c); ray.closestPointToPoint(c, q); const d = q.distanceTo(c) - s.r; if (d < bd) { bd = d; best = { piece, body, c: c.clone(), q: q.clone() }; } }
    if (!best) return null; const { piece, body } = best, dir = best.c.clone().sub(best.q), L = dir.length(); if (L < 1e-4) return null; dir.multiplyScalar(1 / L);
    const o = body.toRest(best.q, new V3()), e = body.dirToRest(dir, new V3()), vb = ch.vox, p = new V3();
    for (let t = 0; t < L + .06; t += .003) {
      p.copy(o).addScaledVector(e, t); if (vb.at(p.x, p.y, p.z) >= 0) continue; const i = vb.nearSolid(p, V * 1.2); if (i < 0 || vb.label[i] !== piece.label) continue;
      const point = body.toWorld(p, new V3()); return { piece, body, bone: body.bone, own: vb.owner[i], rest: p.clone(), rdir: e, dir, point, rn: e.clone().negate(), normal: dir.clone().negate(), gap: t, miss: true, t: ray.origin.distanceTo(point) };
    }
    return null;
  }
  // where the view ray entered the undamaged body, so wounds never disturb the orientation
  entry(h) { const p = h.rest.clone(), vb = this.G.ch.vox; if (h.piece.org && !h.piece.org.in) return p; for (let k = 0; k < 90 && vb.at(p.x, p.y, p.z, vb.orig) < -2; k++) p.addScaledVector(h.rdir, -.004); return p; }
  frame(h, shift) {
    const { ch, camera: cam } = this.G, vb = ch.vox, p = this.entry(h), own = h.own, body = h.body, T = { i: [0, 0, 0, 0], w: [0, 0, 0, 0] };
    const axisOf = (b) => (b <= 4 ? UP.clone() : BONES[b].dir.clone()); let n = axisOf(own).applyQuaternion(body.q);
    vb.weights(p.x, p.y, p.z, own, T); const sum = new V3(); // blend axes across joints
    for (let k = 0; k < 4; k++) { const b = T.i[k]; if (!T.w[k] || b >= NB) continue; const bd = h.piece.body(b); if (!bd) continue; const a = axisOf(b).applyQuaternion(bd.q); sum.addScaledVector(a, T.w[k] * (a.dot(n) < 0 ? -1 : 1)); }
    if (sum.lengthSq() > .05) n.copy(sum).normalize();
    const s = .018, loose = h.piece.org && !h.piece.org.in, f = (x, y, z) => vb.at(x, y, z, loose ? vb.sdf : vb.orig), out = new V3(f(p.x + s, p.y, p.z) - f(p.x - s, p.y, p.z), f(p.x, p.y + s, p.z) - f(p.x, p.y - s, p.z), f(p.x, p.y, p.z + s) - f(p.x, p.y, p.z - s)); if (out.lengthSq() > 1e-9) out.normalize();
    const rad = new V3(); if (loose) rad.copy(out); else if (own <= 4) { const [a, b, z] = ELL[own]; rad.set(p.x / (a * a), 0, (p.z - z) / (b * b)); } else { const B = BONES[own]; rad.copy(p).sub(B.a); rad.addScaledVector(B.dir, -rad.dot(B.dir)); }
    if (rad.lengthSq() > 1e-6) rad.normalize(); const flat = Math.abs(out.dot(axisOf(own))); out.addScaledVector(rad, Math.max(0, 1 - flat * 1.3));
    if (out.lengthSq() < .01) out.copy(h.rdir).negate(); const d = out.normalize().negate().applyQuaternion(body.q);
    if (Math.abs(d.dot(n)) > .8) { n = new V3(1, 0, 0).applyQuaternion(cam.quaternion); if (Math.abs(n.dot(d)) > .9) n.set(0, 1, 0).applyQuaternion(cam.quaternion); n.addScaledVector(d, -n.dot(d)).normalize(); } else d.addScaledVector(n, -d.dot(n)).normalize();
    let w = n.clone().cross(d).normalize(); if (shift) { const t = n; n = w; w = t; }
    // keep the handle on the player's side of the limb, without flickering between the two choices
    const pref = new V3(.8, -.55, .45).applyQuaternion(cam.quaternion).addScaledVector(this.side, .5); if (w.dot(pref) > 0) w.negate(); this.side.copy(w).negate();
    return { w, d, n };
  }
  toRest(f, body) { const r = {}; for (const k of 'wdn') r[k] = body.dirToRest(f[k], new V3()); return r; }
  toWorld(f, body) { const r = {}; for (const k of 'wdn') r[k] = f[k].clone().applyQuaternion(body.q); return r; }
  // turn a hit into one that strikes along the tool's own direction
  prep(h, shift, f) { if (!h) return null; const wf = f || this.frame(h, shift); const r = { ...h, rest: h.rest.clone() }; r.f = this.toRest(wf, h.body); r.rdir = r.f.d; r.dir = wf.d.clone(); return r; }
  guide(h, ray) { return h || this.near(ray); }
  touch(h, ray, shift) { const g = this.guide(h, ray); return g && !(g.gap > TOUCH) ? this.prep(g, shift) : null; }
  // refresh a stored hit after the body has moved or been rebuilt
  live(h) { const g = { rest: h.rest, r: .06, label: h.piece.label }; const { ch } = this.G; if (!ch.resolve(g)) return null; const piece = ch.pieces.get(g.label), body = piece.body(h.own), r = { ...h, piece, body, bone: body.bone }; r.point = body.toWorld(h.rest, new V3()); r.dir = h.rdir.clone().applyQuaternion(body.q); r.normal = r.dir.clone().negate(); return r; }
  // locked plunge for tools that keep cutting: the kerf stays in one plane while it deepens
  plunge(h, ray, shift, step, tick) {
    let L = this.lk; const g = this.guide(h, ray), ok = g && !(g.gap > TOUCH);
    if (L) { const b = this.live(L.h), w = b && b.body.toWorld(L.e, new V3()); const off = w ? ray.distanceToPoint(w) : 9; if (!b || L.shift !== shift || off > (ok && off < .16 ? .06 : .1)) L = this.lk = null; else L.b = b; }
    if (!L) { if (!ok) return null; const k = this.prep(g, shift); L = this.lk = { h: k, b: k, e: this.entry(g), depth: 0, shift, idle: 0 }; L.depth = Math.max(0, k.rest.clone().sub(L.e).dot(k.f.d)) - .008; if (L.depth > .26) L.depth = 0; }
    if (tick && !L.done) { const c = L.e.clone().addScaledVector(L.h.f.d, L.depth), s = this.G.ch.resolve({ rest: c, r: .12, label: L.b.piece.label }) ? this.live({ ...L.b, rest: c }) : null; if (s) { const n = step({ ...s, rest: c, f: L.h.f, rdir: L.h.f.d }, L); L.depth += n ? (n.bone > n.n * .25 ? .007 : .0125) : .014; L.idle = n && n.n ? 0 : L.idle + 1; } else L.idle++; if (L.idle > 8 && L.depth > .05 || L.depth > .36) L.done = true; }
    return L;
  }
  // pose the model; false = nothing nearby, fall back to the free-hand pose
  pose(id, m, h, ray, dt) {
    const P = POSE[id], { W, G } = this, { ch, camera: cam } = G; if (!P || P.ring) return false;
    let f, p, off = P.hover, tilt = P.tilt || 0, fast = false; const pd = W.pend, S = W.S;
    if (ch.grab && this.gf && (id === 'hand' || id === 'hook')) { const b = ch.bodyOf(ch.grab); if (!b) return false; f = this.toWorld(this.gf, b); p = b.toWorld(ch.grab.rest, new V3()); if (id === 'hook') p.addScaledVector(f.d, -.03); off = -P.sink; fast = true; }
    else if (P.swing && W.swing > 0 && W.strike) { const b = this.live(W.strike); if (!b) return false; f = this.toWorld(W.strike.f, b.body); p = b.point; fast = true; const total = W.heavy ? .36 : .31, q = 1 - W.swing, k = q < total * .4 ? -.5 * q / (total * .4) : q < total ? -.5 + 1.5 * (q - total * .4) / (total * .6) : Math.max(0, 1 - (q - total) / (1 - total)); off = k < 0 ? P.hover - k * .2 : P.hover + (-P.sink - P.hover) * k; tilt = k < 0 ? P.tilt - k * 1.6 : P.tilt * (1 - k) ; }
    else if (id === 'katana' && S.a && S.a.angleTo(S.b) > .02) { const w = S.b.clone().sub(S.a).normalize(), n = S.a.clone().cross(S.b).normalize(), d = n.clone().cross(w).normalize(); if (d.dot(ray.direction) < 0) d.negate(); f = { w, d, n }; p = G.cursor.clone(); off = .01; tilt = 0; fast = true; }
    else if (this.lk && G.down && (id === 'chainsaw' || id === 'drill')) { const L = this.lk, b = this.live(L.h) || L.b; f = this.toWorld(L.h.f, b.body); p = b.body.toWorld(L.e.clone().addScaledVector(L.h.f.d, Math.max(0, L.depth)), new V3()); off = 0; fast = true; }
    else {
      const g = this.guide(h, ray); if (!g) { this.mv.multiplyScalar(.8); this.lastC.copy(G.cursor); return false; } f = this.frame(g, G.shift); p = g.point.clone(); const down = G.down && S.on !== false && !(g.gap > TOUCH);
      if (id === 'knife') { const v = G.cursor.clone().sub(this.lastC); v.addScaledVector(f.d, -v.dot(f.d)); if (v.length() < .4) this.mv.multiplyScalar(.75).add(v.multiplyScalar(.25)); if (G.down && this.mv.length() > .0012) { f.w = this.mv.clone().addScaledVector(f.d, -this.mv.dot(f.d)).normalize(); f.n = f.w.clone().cross(f.d); } }
      off = P.punch ? P.hover * (1 - (S.k || 0)) - P.sink * (S.k || 0) : P.hold && down ? -P.sink : P.hover; if (g.gap && !(P.hold && down)) off += g.gap;
      if (P.punch) { S.k = Math.max(0, (S.k || 0) - dt * 8); p.addScaledVector(f.w, ((S.n || 0) % 2 ? .03 : -.03) * (1 - S.k)); }
    }
    this.lastC.copy(G.cursor); this.cur = f;
    const [x, y, z] = P.basis(f, cam); Q.setFromRotationMatrix(M.makeBasis(x.normalize(), y.normalize(), z.normalize())); if (tilt) Q.multiply(RX.setFromAxisAngle(XA, tilt));
    const cont = new V3(...P.c).applyQuaternion(Q), pos = p.addScaledVector(f.d, -off).sub(cont), k = fast ? .85 : 1 - Math.exp(-dt * 22);
    m.quaternion.slerp(Q, k); m.position.lerp(pos, k); return true;
  }
}

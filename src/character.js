import * as THREE from 'three';
import { VoxBody, V, BONES, NB, JAW, JAW_HINGE, ADJ, JOINTS, MAT, NM, ragged } from './voxbody.js';
import { World, Body, Rope } from './physics.js';
import { ORGANS, OrganMethods } from './organs.js';
import { fleshMaterial } from './flesh.js';
import { Paint } from './paint.js';

const V3 = THREE.Vector3, rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const a1 = new V3(), a2 = new V3(), a3 = new V3(), a4 = new V3(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), ONE = new V3(1, 1, 1);
const MINV = 70;
const bodyMat = (b, out) => { m2.makeTranslation(-b.c0.x, -b.c0.y, -b.c0.z); return out.compose(b.p, b.q, ONE).multiply(m2); };

class Piece {
  constructor(ch, label) {
    this.ch = ch; this.label = label; this.vox = []; this.bodies = new Array(NB).fill(null); this.joints = []; this.meshes = new Map(); this.map = new Int8Array(NB);
    this.bones = []; for (let i = 0; i <= NB; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; this.bones.push(b); }
    this.skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4())); this.lost = 0; this.check = false; this.next = 0; this.broken = new Set();
  }
  body(bone) { return this.bodies[this.map[bone]]; }
  // (re)build rigid bodies from voxels; src piece supplies the motion state
  build(src) {
    const vb = this.ch.vox, ow = vb.owner, S = BONES.map(() => ({ n: 0, c: new V3(), sq: 0, lo: new V3(9, 9, 9), hi: new V3(-9, -9, -9), t0: 9, t1: -9 }));
    for (let k = 0; k < this.vox.length; k++) {
      const i = this.vox[k], s = S[ow[i]], B = BONES[ow[i]]; vb.posOf(i, a1); s.n++; s.c.add(a1); s.sq += a1.lengthSq(); s.lo.min(a1); s.hi.max(a1);
      const t = a1.dot(B.dir); if (t < s.t0) s.t0 = t; if (t > s.t1) s.t1 = t;
    }
    const old = src ? src.bodies.slice() : null, omap = src ? src.map.slice() : null; let big = 0; S.forEach((s, i) => { if (s.n > S[big].n) big = i; });
    const bodies = new Array(NB).fill(null);
    S.forEach((s, i) => {
      if (s.n < MINV && i !== big) return;
      s.c.multiplyScalar(1 / s.n); const mass = Math.max(.25, s.n * V * V * V * 1000), vr = Math.max(0, s.sq / s.n - s.c.lengthSq());
      const b = new Body(i, s.c, mass, mass * Math.max(.0018, vr * .7)); b.piece = this; b.count = s.n; b.rad = s.hi.clone().sub(s.lo).length() / 2;
      const B = BONES[i], r = Math.min(B.r * .72, Math.max(.012, (s.t1 - s.t0) / 2)), len = Math.max(0, s.t1 - s.t0 - 2 * r), n = Math.min(4, 1 + Math.ceil(len / (r * 1.7))), tc = s.c.dot(B.dir);
      if (this.org) b.spheres.push({ c: s.c.clone(), r: Math.max(.011, Math.cbrt(s.n) * V * .5) }); else for (let k = 0; k < n; k++) { const t = s.t0 + r + (n > 1 ? len * k / (n - 1) : len / 2); b.spheres.push({ c: s.c.clone().addScaledVector(B.dir, t - tc), r }); }
      const o = old && (old[i] || old[omap[i]]);
      if (o) { o.toWorld(s.c, b.p); b.q.copy(o.q); o.velAt(b.p, b.v); b.w.copy(o.w); b.age = src === this ? o.age : 0; }
      if (o) { b.ghost = o.ghost; b.pinned = o.pinned; } bodies[i] = b;
    });
    this.bodies = bodies; this.joints = [];
    for (let i = 0; i < NB; i++) { // nearest present bone
      const seen = new Set([i]), q = [i]; this.map[i] = big; while (q.length) { const k = q.shift(); if (bodies[k]) { this.map[i] = k; break; } for (const j of ADJ[k]) if (!seen.has(j)) { seen.add(j); q.push(j); } }
    }
    let root = -1;
    for (let i = 0; i < NB; i++) {
      if (!bodies[i]) continue; bodies[i].skip = new Array(NB).fill(false); for (const k of ADJ[i]) for (const l of ADJ[k]) bodies[i].skip[l] = true;
      let p = BONES[i].parent; while (p >= 0 && !bodies[p]) p = BONES[p].parent;
      if (p < 0) { if (root < 0) { root = i; continue; } p = root; }
      const J = JOINTS.find((j) => j.b === i) || JOINTS[0], broken = this.broken.has(i), dir = J.b === 1 || J.b === 2 || J.b === 3 || J.b === 4 ? new V3(0, 1, 0) : BONES[J.b].dir, ref = J.axis || dir, perp = new V3(0, 0, 1);
      perp.addScaledVector(ref, -ref.dot(perp)).normalize();
      this.joints.push({ ...J, a: bodies[p], b: bodies[i], bone: i, dir, perp, broken, tone: 0, target: new THREE.Quaternion(), ph: rnd(9) });
    }
  }
  update(ch) {
    for (let i = 0; i < NB; i++) { const b = this.body(i); bodyMat(b, this.bones[i].matrixWorld); }
    if (this.org) { const k = ch.organPulse(this, ch.G.time); if (k !== 1) { const c = this.body(this.org.def.bone).c0; m1.makeTranslation(c.x, c.y, c.z); m1.scale(new V3(k, k, k)); m2.makeTranslation(-c.x, -c.y, -c.z); m1.multiply(m2); for (let i = 0; i < NB; i++) this.bones[i].matrixWorld.multiply(m1); } this.bones[JAW].matrixWorld.copy(this.bones[0].matrixWorld); return; }
    const h = this.body(4), M = this.bones[JAW].matrixWorld; bodyMat(h, M);
    m1.makeTranslation(JAW_HINGE.x, JAW_HINGE.y, JAW_HINGE.z); M.multiply(m1); m1.makeRotationX(ch.jaw); M.multiply(m1); m1.makeTranslation(-JAW_HINGE.x, -JAW_HINGE.y, -JAW_HINGE.z); M.multiply(m1);
  }
}

export class Character {
  constructor(G) {
    this.G = G; this.vox = new VoxBody(); this.world = new World(); this.mat = fleshMaterial(); G.paint = new Paint(G.renderer, this.mat.userData.u); this.root = new THREE.Group(); G.scene.add(this.root);
    this.pieces = new Map(); this.em = []; this.runners = []; this.att = []; this.acid = []; this.guts = []; this.fires = []; this.jaw = 0; this.matTotal = new Array(NM).fill(0);
    this.world.onImpact = (b, p, v) => { if (b.mass > 1) G.audio.thud(Math.min(1, v / 7)); if (v > 2.5) { G.fx.spray(p, a1.set(0, 1, 0), 4, 1.5); if (b.piece && v > 4) this.vox.paint(b.toRest(p, a2), .06, 'bruise', 70); } };
    this.makeParts(); this.reset();
  }
  // rebuild the specimen: sex 'm' or 'f', clothed or not
  setMature(on) { this.setBody(this.vox.sex, on); }
  setBody(sex, on) { this.vox = new VoxBody(on, sex); const u = this.mat.userData.u; u.uMature.value = on ? 1 : 0; u.uFemale.value = sex === 'f' ? 1 : 0; this.G.audio.pitch = sex === 'f' ? 1.72 : 1; this.teethScale = sex === 'f' ? .9 : 1; this.matTotal = new Array(NM).fill(0); this.reset(); }
  makeParts() {
    const skin = new THREE.MeshPhysicalMaterial({ color: 0x8d5946, roughness: .5, sheen: .4, sheenColor: new THREE.Color(.5, .12, .07) }); this.lidMat = skin; this.lidMats = [skin, skin.clone()];
    const eyeM = new THREE.MeshPhysicalMaterial({ color: 0xe9e0d2, roughness: .12, clearcoat: 1, clearcoatRoughness: .03 });
    eyeM.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=normalize(position);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <color_fragment>', `#include <color_fragment>
 float ang=acos(clamp(vO.z,-1.,1.)); float th=atan(vO.y,vO.x); vec3 c=diffuseColor.rgb; float ve=smoothstep(.75,1.,abs(sin(th*9.+sin(ang*9.)*1.2)))*smoothstep(.5,1.3,ang); c=mix(c,vec3(.6,.08,.06),ve*.6);
 float ir=1.-smoothstep(.44,.48,ang); vec3 ic=mix(vec3(.10,.24,.30),vec3(.30,.46,.46),.5+.5*sin(th*34.+sin(th*13.)*2.)); ic*=1.-.7*smoothstep(.34,.47,ang); c=mix(c,ic,ir); c=mix(c,vec3(.004),1.-smoothstep(.15,.18,ang)); diffuseColor.rgb=c;`);
    };
    this.eyeGeo = new THREE.SphereGeometry(.0145, 28, 20); this.eyeMat = eyeM;
    this.lidGeo = new THREE.SphereGeometry(.0162, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const tg = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), new THREE.MeshPhysicalMaterial({ color: 0x7a2c2c, roughness: .3, clearcoat: .9, clearcoatRoughness: .2 })); tg.scale.set(.0165, .0055, .026); tg.position.set(0, 1.6115, .056); this.tongue = new THREE.Group(); this.tongue.add(tg);
    const tooth = new THREE.MeshPhysicalMaterial({ color: 0xcfc2a0, roughness: .25, clearcoat: .6 });
    const teeth = (n, r, y, dz) => { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const t = (i / (n - 1) - .5) * 1.9, m = new THREE.Mesh(new THREE.BoxGeometry(.0056, .0085, .004), tooth); m.position.set(Math.sin(t) * r, y, dz + Math.cos(t) * r * 1.1); m.rotation.y = t; g.add(m); } return g; };
    this.teethU = teeth(9, .022, 1.6185, .05); this.teethL = teeth(8, .02, 1.611, .05);
    const steel = new THREE.MeshStandardMaterial({ color: 0x55524e, roughness: .42, metalness: .95 }); this.steel = steel;
    this.links = []; this.chains = [1, -1].map((s) => {
      const im = new THREE.InstancedMesh(new THREE.TorusGeometry(.021, .0062, 6, 12).scale(1, 1.45, 1), steel, 64); im.castShadow = true; im.frustumCulled = false; this.root.add(im);
      const sh = new THREE.Group(), t = new THREE.Mesh(new THREE.CylinderGeometry(.043, .043, .038, 24, 1, true), steel); t.material.side = THREE.DoubleSide; t.castShadow = true; sh.add(t);
      for (const y of [-.018, .018]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.043, .005, 8, 24), steel); r.rotation.x = Math.PI / 2; r.position.y = y; r.castShadow = true; sh.add(r); }
      const rest = new V3(s * .624, 1.6935, 0); sh.matrixAutoUpdate = false; this.root.add(sh);
      const restM = new THREE.Matrix4().compose(rest, new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), new V3(s * .866, .5, 0)), ONE);
      return { s, im, sh, rest, restM, anchor: new V3(s * 1.2, 4.1, -.15), on: false, tether: null };
    });
    this.gutMat = new THREE.MeshPhysicalMaterial({ color: 0x7a2a28, roughness: .25, clearcoat: 1, clearcoatRoughness: .12 });
    this.gutMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float gg=sin(vUv2.x*170.)*.5+.5; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.02,.02),.15+.35*gg*abs(sin(vUv2.x*37.+vUv2.y*6.)));').replace('#include <common>', '#include <common>\nvarying vec2 vUv2;'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vUv2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUv2=uv;'); };
  }
  reset() {
    this.G.voice?.reset(); this.G.combos?.reset(); this.G.paint.clear(); this.G.src = null;
    for (const p of this.pieces.values()) this.dropMeshes(p);
    for (const a of this.att) if (a.obj) this.root.remove(a.obj);
    for (const g of this.guts) { this.root.remove(g.mesh); g.mesh.geometry.dispose(); }
    Object.assign(this, { em: [], runners: [], att: [], acid: [], guts: [], fires: [], recent: [], binds: [], shatT: -1, brainDead: false, lastHit: null, cuts: [] }); this.pieces.clear();
    Object.assign(this, { blood: 5.5, pain: 0, alive: true, deathMsg: null, shock: 0, lostMat: new Array(NM).fill(0), air: 1, opened: false, orgDirty: false, oh: {}, ohT: 0, gutN: 0, flinch: 0, mouth: 0, hurtT: -9, blink: 0, stun: 0, conscious: 1, cause: '', hang: true, fireT: 0 });
    const w = this.world; w.bodies = []; w.joints = []; w.ropes = []; w.springs = []; w.tethers = []; this.grab = null;
    const p = new Piece(this, 1); p.vox = this.vox.fresh(); this.pieces.set(1, p); p.build(null);
    if (!this.matTotal[1]) { for (const i of p.vox) this.matTotal[this.vox.mat[i]]++; for (const o of ORGANS) this.matTotal[o.mat] += this.vox.organVox[o.i].length; }
    for (const d of ORGANS) { const v = this.vox.organVox[d.i]; if (v.length < 12) continue; d.total = v.length; const q = new Piece(this, d.label); q.org = { def: d, in: true, host: 1, main: true, age: 0, vis: true }; q.vox = v; this.pieces.set(d.label, q); q.build(null); }
    for (const b of p.bodies) b.p.y += .2;
    for (const s of [1, -1]) {
      const g = new THREE.Group(), e = new THREE.Mesh(this.eyeGeo, this.eyeMat); g.add(e);
      const lm = this.lidMats[s > 0 ? 0 : 1], up = new THREE.Mesh(this.lidGeo, lm), lo = new THREE.Mesh(this.lidGeo, lm); lo.rotation.x = Math.PI; g.add(up, lo); g.userData = { e, up, lo };
      const rest = new V3(s * .033, 1.6745, .0695); this.attach({ obj: g, rest, r: .022, restM: new THREE.Matrix4().makeTranslation(rest.x, rest.y, rest.z), eye: s, bone: 4, lost: (a, w2) => { this.G.fx.eyeball(w2); this.G.fx.spray(w2, a1.set(0, .4, 1), 14, 2); } });
    }
    for (const [g, jaw] of [[this.teethU, 0], [this.teethL, 1], [this.tongue, 1]]) this.attach({ obj: g.clone(), rest: new V3(0, jaw ? 1.6 : 1.632, .066), r: .02, restM: new THREE.Matrix4(), jaw, bone: 4, lost: (a, w2) => g === this.tongue ? this.G.fx.gib(w2, new V3(0, .6, .8), new V3(.013, .006, .022), [.45, .12, .12]) : this.G.fx.teeth(w2) });
    for (const c of this.chains) {
      const r = c.rope = new Rope(16, 2.1, c.anchor, p.body(c.s > 0 ? 6 : 9).toWorld(c.rest, new V3())); r.fix0 = (o) => o.copy(c.anchor); r.damp = 3; r.it = 6; w.ropes.push(r);
      c.len = 1.9; c.tether = { body: null, rest: c.rest, anchor: c.anchor, len: 2.2, tension: 0 }; w.tethers.push(c.tether); c.on = true; c.want = 2.2;
    }
    if (this.vox.sex === 'f') this.makePonytail();
    this.rewire(); this.processDirty(1e9);
  }
  attach(a) { a.matrix = null; a.by = this.G.src || this.G.w?.cur; a.src = this.G.src || (a.tick ? this.G.w?.cur : null); if (a.obj) { a.obj.matrixAutoUpdate = false; a.obj.traverse((o) => { if (o.isMesh) o.castShadow = true; }); this.root.add(a.obj); } this.att.push(a); if (a.label === undefined && !a.flesh) { const i = this.vox.nearSolid(a.rest, a.r || .02); if (i >= 0) a.label = this.vox.label[i]; } this.resolve(a); return a; }
  resolve(a) {
    const i = this.vox.nearSolid(a.rest, a.r || .02, 0, !(a.label >= 200)); if (i < 0) { a.label = 0; return false; }
    a.label = this.vox.label[i]; if (a.bone === undefined || a.eye === undefined && a.jaw === undefined) a.bone = this.vox.owner[i]; return this.pieces.has(a.label);
  }
  bodyOf(a) { const p = this.pieces.get(a.label); return p ? p.body(a.bone) : null; }
  worldOf(a, out = new V3()) { const b = this.bodyOf(a); return b ? b.toWorld(a.rest, out) : null; }
  // refresh world lists and re-resolve everything that hangs on the body
  rewire() {
    const w = this.world; w.bodies = []; w.joints = []; for (const p of this.pieces.values()) { if (p.org?.in) continue; for (const b of p.bodies) if (b) w.bodies.push(b); w.joints.push(...p.joints); }
    this.att = this.att.filter((a) => { if (this.resolve(a)) return true; if (a.obj) { this.root.remove(a.obj); if (a.lost) a.lost(a, a.lastW || new V3(0, 1, 0)); } return false; });
    for (const L of ['em', 'runners', 'acid', 'fires']) this[L] = this[L].filter((e) => this.resolve(e));
    for (const c of this.chains) {
      if (c.on) { const t = { rest: c.rest, r: .03 }; if (this.resolve(t)) { c.label = t.label; c.bone = t.bone; c.tether.body = this.bodyOf(t); } else { c.on = false; } }
      if (!c.on) c.tether.body = null; c.rope.fix1 = c.on ? (o) => { if (c.tether.body) c.tether.body.toWorld(c.rest, o); } : null;
    }
    this.binds = this.binds.filter((b) => { if (this.resolve(b)) { b.spring.body = this.bodyOf(b); return true; } this.world.springs = this.world.springs.filter((s) => s !== b.spring); b.dead = true; return false; });
    if (this.grab) { if (this.resolve(this.grab)) this.grab.spring.body = this.bodyOf(this.grab); else this.release(); }
    for (const g of this.guts) { if (g.a && !this.resolve(g.a)) { g.a = null; g.rope.fix0 = null; } }
  }
  toggleHang() {
    this.hang = !this.hang;
    for (const c of this.chains) {
      if (!this.hang) { c.on = false; } else { const t = { rest: c.rest, r: .03 }; if (this.resolve(t)) { c.on = true; const b = this.bodyOf(t); c.tether.len = Math.max(2.2, b.toWorld(c.rest, a1).distanceTo(c.anchor)); } }
    }
    this.G.audio.chain(); this.rewire(); return this.hang;
  }
  startGrab(hit, compl = 2e-4) { this.release(); const g = this.grab = { rest: hit.rest.clone(), r: .04, label: hit.piece.label, bone: hit.bone }; g.spring = { body: hit.body, rest: g.rest, target: hit.point.clone(), compl, force: 0 }; this.world.springs.push(g.spring); return g; }
  bind(h, rest, target, compl) { const b = { rest: rest.clone(), r: .05, label: h.piece.label, bone: h.bone }; b.spring = { body: h.body, rest: b.rest, target: target.clone(), compl, force: 0 }; this.binds.push(b); this.world.springs.push(b.spring); return b; }
  unbind(b) { this.binds = this.binds.filter((x) => x !== b); this.world.springs = this.world.springs.filter((s) => s !== b.spring); b.dead = true; }
  // every rigid body as a damage target restricted to its own flesh
  targets() { const out = []; for (const piece of this.pieces.values()) for (const body of piece.bodies) if (body) { const owners = []; for (let i = 0; i < NB; i++) if (piece.map[i] === body.bone) owners.push(i); out.push({ piece, body, bone: body.bone, own: body.bone, owners }); } return out; }
  bite(t, pw, r, dir, o = {}) { const c = t.body.toRest(pw, new V3()); t.rdir = t.body.dirToRest(dir, new V3()); return this.sphere(t, c, r, { noOrg: 1, owners: t.owners, rag: .5, ...o }).n; }
  cutAll(c, w, d, hw, hd, ht, o = {}) {
    const n = new V3().crossVectors(w, d).normalize(), q = new V3(); let tot = 0;
    for (const t of this.targets()) {
      q.copy(t.body.p).sub(c); const A = q.dot(w), B = q.dot(d), D = q.dot(n), R = t.body.rad; if (Math.abs(D) > R || Math.abs(A) > hw + R || Math.abs(B) > hd + R) continue;
      const near = t.body.p.clone().addScaledVector(n, -D), rc = t.body.toRest(near, new V3()), C = t.body.toRest(c, new V3()), W = t.body.dirToRest(w, new V3()), E = t.body.dirToRest(d, new V3()), N = t.body.dirToRest(n, new V3()); t.rdir = E;
      const st = this.damage(t, (x, y, z) => { x -= C.x; y -= C.y; z -= C.z; return Math.max(Math.abs(x * W.x + y * W.y + z * W.z) - hw, Math.abs(x * E.x + y * E.y + z * E.z) - hd, Math.abs(x * N.x + y * N.y + z * N.z) - ht); }, rc, Math.min(R, .32), { noOrg: 1, owners: !t.piece.org && t.own <= 4 ? [...new Set([...t.owners, ...ADJ[t.own].filter((k) => k <= 4)])] : t.owners, bleed: .9, ...o }); tot += st.n;
    }
    return tot;
  }
  tubeAll(p, d, r, len, o = {}) {
    const q = new V3(); let tot = 0;
    for (const t of this.targets()) {
      q.copy(t.body.p).sub(p); const k = q.dot(d); if (k < -t.body.rad || k > len + t.body.rad) continue; const near = p.clone().addScaledVector(d, k), R = t.body.rad; if (near.distanceTo(t.body.p) > R + r) continue;
      const rc = t.body.toRest(near, new V3()), P = t.body.toRest(p, new V3()), E = t.body.dirToRest(d, new V3()); t.rdir = E;
      const st = this.damage(t, (x, y, z) => { const h = (x - P.x) * E.x + (y - P.y) * E.y + (z - P.z) * E.z; return Math.max(-h, h - len, Math.hypot(x - P.x - E.x * h, y - P.y - E.y * h, z - P.z - E.z * h) - r * (1 + .2 * ragged(x, y, z))); }, rc, Math.min(R, .32), { noOrg: 1, owners: t.owners, ...o }); tot += st.n; if (st.n && o.push) t.body.impulse(near, a1.copy(d).multiplyScalar(o.push * Math.min(1, t.body.mass / 3)));
    }
    return tot;
  }
  revive() {
    const h = this.head(); this.blood = 5.5; this.em = []; this.pain = 1; this.flinch = 1; if (this.alive) return true;
    const L = this.lostMat, T = this.matTotal; if (this.brainDead || !h || !(h.bodies[2]?.count > 9000) || ['brain', 'heart'].some((id) => this.organHealth(ORGANS.find((d) => d.id === id)) < .6) || L[MAT.BRAIN] > T[MAT.BRAIN] * .4 || L[MAT.HEART] > T[MAT.HEART] * .42) return false; this.air = 1; this.alive = true; return true;
  }
  release() { if (this.grab) { this.world.springs = this.world.springs.filter((s) => s !== this.grab.spring); this.grab = null; } }

  // ---------- picking
  pick(ro, rd, far = 12) {
    let best = null, bt = far; const o = a1, d = a2, vb = this.vox;
    for (const p of this.pieces.values()) for (const b of p.bodies) {
      if (!b) continue; a3.copy(b.p).sub(ro); const tc = a3.dot(rd), R = b.rad + .06, d2 = a3.lengthSq() - tc * tc; if (d2 > R * R) continue; const th = Math.sqrt(R * R - d2);
      let t = Math.max(0, tc - th); const te = Math.min(bt, tc + th); b.toRest(ro, o); b.dirToRest(rd, d);
      while (t < te) {
        const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, s = vb.at(x, y, z);
        if (s < 0) {
          const i = vb.vox(a4.set(x, y, z)), ii = i >= 0 && vb.sdf[i] >= 0 ? vb.nearSolid(a4, .007) : i;
          if (ii >= 0 && vb.label[ii] === p.label && p.map[vb.owner[ii]] === b.bone) {
            let lo = Math.max(0, t - .006), hi = t; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (vb.at(o.x + d.x * m, o.y + d.y * m, o.z + d.z * m) < 0) hi = m; else lo = m; }
            bt = hi; best = { piece: p, body: b, bone: b.bone, own: vb.owner[ii], t: hi, rest: new V3().copy(o).addScaledVector(d, hi), rdir: d.clone() }; break;
          }
          t += .004;
        } else t += Math.max(.0025, s * .7);
      }
    }
    if (best) { best.point = best.body.toWorld(best.rest, new V3()); best.rn = vb.grad(best.rest.x, best.rest.y, best.rest.z, new V3()); best.normal = best.rn.clone().applyQuaternion(best.body.q); best.dir = rd.clone(); }
    return best;
  }
  // ---------- damage primitives (h needs piece, rest, bone, body, rdir)
  own(h) { return [...new Set(ADJ[h.own ?? h.bone].concat(ADJ[h.bone]))]; }
  damage(h, tool, c, r, o = {}) {
    const cold = this.G.combos?.cold(c, Math.min(.06, r + .01));
    const st = this.vox.carve(tool, c, r, { label: h.piece.label, owners: o.owners === undefined ? this.own(h) : o.owners, ...o, clip: h.piece.org || o.noOrg ? h.body : null }); h.piece.lost += st.n;
    if (!h.piece.org && o.noOrg && st.n && (h.own ?? h.bone) <= 4) this.opened = this.orgDirty = true;
    if (!h.piece.org && !o.noOrg) { // the same tool also bites into whatever organs lie in its path
      if (st.n && (h.own ?? h.bone) <= 4) { this.opened = true; this.orgDirty = true; } const L = h.piece.label;
      for (const q of this.pieces.values()) { if (!q.org?.in || q.org.host !== L) continue; const B = q.body(q.org.def.bone); if (B.c0.distanceTo(c) > r + B.rad + .01) continue; const t = this.vox.carve(tool, c, r, { label: q.label, clip: B, blood: o.blood, burn: o.burn, paint: o.paint }); if (!t.n) continue; if (o.shot && q.org.def.id === 'brain') this.headshot(q); q.lost += t.n; q.check = true; this.orgDirty = this.opened = true; const s = st.n + t.n; st.c.multiplyScalar(st.n / s).addScaledVector(t.c, t.n / s); st.n = s; t.mats.forEach((v, k) => st.mats[k] += v); }
    }
    if (st.n && !o.noShatter && this.G.time - this.shatT > .05) { // frozen flesh is brittle
      const i = this.vox.nearSolid(c, Math.max(.03, Math.min(r, .05))); if (i >= 0 && this.vox.frost[i] > 105) { this.shatT = this.G.time; this.G.fx.ice = true; this.sphere(h, st.c.clone(), Math.min(.085, r * .6 + .045), { owners: o.owners, noShatter: 1, rag: .8, bleed: 0, blood: 0, gore: .9, spd: 3.5, cauterize: true }); this.G.fx.ice = false; this.G.audio.shatter(); }
    }
    if (st.n && o.shot && h.piece.org?.def.id === 'brain') this.headshot(h.piece);
    if (st.n && !h.piece.org) this.lastHit = { t: this.G.time, p: o.blast || h.body.toWorld(st.c, new V3()), dir: h.rdir.clone().applyQuaternion(h.body.q), spd: o.spd ?? 2, blast: !!o.blast };
    if (st.n) {
      h.piece.check = true; if (this.recent.length > 40) this.recent.shift(); this.recent.push({ c: st.c.clone(), t: this.G.time, cau: o.cauterize });
      for (let i = 0; i < NM; i++) this.lostMat[i] += st.mats[i];
      const w = h.body.toWorld(st.c, new V3()), q = o.gore ?? 1;
      if (q > 0) {
        const n = Math.min(26, Math.ceil(st.n * .05 * q)); this.G.fx.gibs(w, o.fling || a1.copy(h.rdir).applyQuaternion(h.body.q).multiplyScalar(-1), n, st.mats, o.spd ?? 2.5);
        this.G.fx.spray(w, o.sprayDir || a1.copy(h.rdir).applyQuaternion(h.body.q).multiplyScalar(-1), Math.min(70, 4 + st.n * .12 * q), o.spd ?? 2.4);
      }
      this.G.score(st.n * .3 * (1 + st.bone / st.n));
      if (st.mats[MAT.GUTS] > 0 && this.organ('gut')?.org.host === h.piece.label) { this.gutN += st.mats[MAT.GUTS]; this.maybeGuts(h, st.c); }
      if (!o.cauterize) {
        const br = o.bleed ?? Math.min(1, st.n / 160); this.bleed(h, c, br, Math.min(.05, r));
        if (st.n > 500 && !h.piece.org) for (let k = 0; k < 4; k++) this.bleed(h, a5v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(r * .85).add(c).clone(), Math.max(.6, br), .06);
      }
      this.G.combos?.hit(h, st.c, { n: st.n, blast: o.blast, cold, cau: o.cauterize }); this.hurt(Math.min(.5, st.n / 900 + .02));
    }
    return st;
  }
  sphere(h, c, r, o = {}) { const k = o.rag ?? .25, R = r * (1 + k); return this.damage(h, (x, y, z) => Math.hypot(x - c.x, y - c.y, z - c.z) - r * (1 + k * ragged(x, y, z)), c, R, o); }
  tube(h, a, b, r, o = {}) {
    const d = new V3().subVectors(b, a), L = d.lengthSq() || 1e-9, c = new V3().addVectors(a, b).multiplyScalar(.5), r2 = o.r2 ?? r, k = o.rag ?? .2;
    return this.damage(h, (x, y, z) => { const t = Math.max(0, Math.min(1, ((x - a.x) * d.x + (y - a.y) * d.y + (z - a.z) * d.z) / L)), R = r + (r2 - r) * t; return Math.hypot(x - a.x - d.x * t, y - a.y - d.y * t, z - a.z - d.z * t) - R * (1 + k * ragged(x, y, z)); }, c, Math.sqrt(L) / 2 + Math.max(r, r2) * 1.3, o);
  }
  // blade: w = width axis, d = depth axis (rest space)
  slab(h, c, w, d, hw, hd, ht, o = {}) {
    const n = new V3().crossVectors(w, d).normalize(), k = o.rag ?? .0015;
    return this.damage(h, (x, y, z) => { x -= c.x; y -= c.y; z -= c.z; const A = Math.abs(x * w.x + y * w.y + z * w.z) - hw, B = Math.abs(x * d.x + y * d.y + z * d.z) - hd, C = Math.abs(x * n.x + y * n.y + z * n.z) - ht + k * ragged(x + c.x, y + c.y, z + c.z); return Math.max(A, B, C); }, c, Math.hypot(hw, hd) + ht, o);
  }
  /* World-space radial damage (explosions, crushing) applied to every body in range. */
  blast(p, r, o = {}) {
    let tot = 0; const list = []; for (const pc of this.pieces.values()) for (const b of pc.bodies) if (b) list.push([pc, b]);
    for (const [pc, b] of list) {
      const dist = b.p.distanceTo(p);
      if (dist < r + b.rad) {
        const c = b.toRest(p, new V3()), dir = a1.copy(b.p).sub(p).normalize(), owners = []; for (let i = 0; i < NB; i++) if (pc.map[i] === b.bone) owners.push(i);
        const h = { piece: pc, body: b, bone: b.bone, own: b.bone, rdir: b.dirToRest(dir, new V3()) };
        tot += this.sphere(h, c, r, { blast: p, noOrg: 1, owners, rag: .45, bone: .75, spd: 5, sprayDir: dir.clone(), fling: dir.clone(), paint: .05, ...o }).n;
      }
      const imp = o.impulse; if (imp && dist < r * 5) { const f = imp * (1 - dist / (r * 5)) * Math.min(1, b.mass / 4); b.impulse(a2.copy(b.p).add(a3.set(rnd(-.05, .05), rnd(-.05, .05), rnd(-.05, .05))), a4.copy(b.p).sub(p).normalize().add(a3.set(0, .4, 0)).multiplyScalar(f)); }
    }
    return tot;
  }
  push(h, dir, j) { h.body.impulse(h.point, a1.copy(dir).multiplyScalar(j * Math.min(1, h.body.mass / 2.5))); }
  bleed(h, rest, rate, rad = .03) {
    if (rate <= .01) return; const i = this.vox.nearSolid(rest, Math.max(.03, rad), h.piece.label); if (i < 0) return; const pos = this.vox.posOf(i, new V3());
    const near = this.em.find((e) => e.label === h.piece.label && e.rest.distanceToSquared(pos) < .0007); if (near) { near.rate = Math.min(1.6, near.rate + rate * .5); near.life = Math.max(near.life, 5); return; }
    if (this.em.length > 46) this.em.shift();
    this.em.push({ by: this.G.src || this.G.w?.cur, rest: pos, r: .025, label: h.piece.label, bone: this.vox.owner[i], dir: this.vox.grad(pos.x, pos.y, pos.z, new V3()), rate: Math.min(1.4, rate), life: 8 + rate * 14, max: 8 + rate * 14, ph: rnd(6), jet: rate > .55 && Math.random() < .6 });
    for (let k = 0; k < 1 + rate * 3; k++) this.run(pos, h.piece.label, 2 + rnd(5));
  }
  run(rest, label, life) { if (this.runners.length > 90) this.runners.shift(); this.runners.push({ rest: rest.clone().add(a1.set(rnd(-.008, .008), rnd(-.005, .005), rnd(-.008, .008))), r: .02, label, bone: 2, life, sp: rnd(.02, .09), w: rnd(.006, .0105), acc: 0 }); }
  // speak about whatever is doing the hurting; false if no line is playing
  say(w) { const G = this.G, V = G.voice; if (!V || !this.alive || this.conscious < .25 || !this.hasMouth() || (this.oh.trachea ?? 1) < .3) return false; return V.say(w || G.src || G.w?.cur); }
  hurt(a, h) {
    if (h?.rest) this.G.combos?.hit(h, h.rest);
    if (!this.alive) return; this.pain = Math.min(1, this.pain + a * .8); this.flinch = Math.min(1, this.flinch + a * 2 + .15); this.G.score(a * 60);
    if (this.G.time - this.hurtT > .45 - Math.min(.3, a)) { this.hurtT = this.G.time; this.mouth = Math.min(1, .35 + a * 2 + this.pain * .5); if (this.conscious > .25 && this.hasMouth() && !this.say() && !this.G.voice?.soon) this.G.audio.voice(Math.min(1, a * 1.6 + this.pain * .4)); }
  }
  head() { let r = null; for (const p of this.pieces.values()) if (p.bodies[4] && (!r || p.bodies[4].count > r.bodies[4].count)) r = p; return r; }
  hasMouth() { return this.att.some((a) => a.jaw === 1); }
  // a projectile through the brain of the living head ends it at once, and adrenaline cannot undo it
  headshot(q) { const hp = this.head(); if (!q.org.in || !hp || q.org.host !== hp.label) return; this.brainDead = true; this.kill('HEADSHOT'); }
  brainInPath(h, len) { const p = h.rest.clone(), vb = this.vox; for (let t = 0; t < len; t += .004) { p.addScaledVector(h.rdir, .004); const i = vb.vox(p); if (i < 0 || vb.sdf[i] >= 0) continue; const q = this.pieces.get(vb.label[i]); if (q?.org?.def.id === 'brain') { this.headshot(q); return; } } }
  kill(msg) { if (!this.alive) return; this.alive = false; this.G.voice?.stop(.06); this.deathT = this.G.time; this.cause = msg; this.G.onDeath(msg); }
  ropeMesh(R, K, mat) {
    const geo = new THREE.BufferGeometry(), idx = [], uv = new Float32Array((K + 1) * (R + 1) * 2);
    for (let i = 0; i <= K; i++) for (let j = 0; j <= R; j++) { uv[(i * (R + 1) + j) * 2] = i / K; uv[(i * (R + 1) + j) * 2 + 1] = j / R; if (i < K && j < R) { const q = i * (R + 1) + j; idx.push(q, q + 1, q + R + 1, q + 1, q + R + 2, q + R + 1); } }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((K + 1) * (R + 1) * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((K + 1) * (R + 1) * 3), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; this.root.add(mesh); return mesh;
  }
  // hair tied at the back of the head: a rope that swings, rests on the body, and falls if its root is destroyed
  makePonytail() {
    if (!this.hairMat) { this.hairMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .42, sheen: .5, sheenColor: new THREE.Color(.35, .16, .08), sheenRoughness: .4 }); this.hairMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vH;float hq(float x){return fract(sin(x*91.7)*437.5);}').replace('#include <color_fragment>', `float hx=vH.y*46.+sin(vH.x*7.)*.8;float hs=mix(hq(floor(hx)),hq(floor(hx)+1.),fract(hx));diffuseColor.rgb=mix(vec3(.02,.01,.007),vec3(.085,.038,.02),hs)*(1.-.35*smoothstep(.06,.0,abs(vH.x-.07)));if(vH.x>.045&&vH.x<.085)diffuseColor.rgb=vec3(.16,.02,.03);`); }; this.hairMat.customProgramCacheKey = () => 'hair'; }
    const a = { rest: new V3(0, 1.715, -.128), r: .03, flesh: 1 }; if (!this.resolve(a)) return; const w = this.worldOf(a), rope = new Rope(13, .42, w, w.clone().add(a1.set(0, -.4, -.06))); rope.r = .014; rope.damp = 2.2; rope.it = 4; const q = new V3(), g = new V3();
    const item = { rope, a, hair: true, born: -99, R: 12, K: 30, seed: 0, mesh: this.ropeMesh(12, 30, this.hairMat) };
    rope.fix0 = (o) => { const b = item.a && this.bodyOf(item.a); if (!b) return; b.toWorld(item.a.rest, o); for (let i = 1; i < 5; i++) { q.set(0, 1.715 - i * i * .009, -.128 - i * .026); b.toWorld(q, g); rope.p[i].lerp(g, [0, .5, .22, .08, .03][i]); } };
    rope.collide = (p) => { const pc = item.a && this.pieces.get(item.a.label); if (!pc) return; for (const bone of [4, 3, 2, 1]) { const b = pc.bodies[bone]; if (!b || b.p.distanceToSquared(p) > .09) continue; b.toRest(p, q); const s = this.vox.at(q.x, q.y, q.z, this.vox.orig) / 2000; if (s > .016 || s < -.05) continue; const h = .012, f = (x, y, z) => this.vox.at(x, y, z, this.vox.orig); g.set(f(q.x + h, q.y, q.z) - f(q.x - h, q.y, q.z), f(q.x, q.y + h, q.z) - f(q.x, q.y - h, q.z), f(q.x, q.y, q.z + h) - f(q.x, q.y, q.z - h)); if (g.lengthSq() > 1e-4) p.addScaledVector(g.normalize().applyQuaternion(b.q), Math.min(.006, .016 - s)); } };
    this.world.ropes.push(rope); this.guts.push(item);
  }
  maybeGuts(h, c) {
    const lim = [60, 420, 1100], have = this.guts.filter((g) => !g.hair).length; if (have >= 3 || this.gutN < lim[have]) return;
    const n = 34, len = rnd(.8, 1.25), rest = new V3(rnd(-.03, .03), 1.06 + rnd(-.03, .05), .02), a = { rest, r: .06 }; if (!this.resolve(a)) return;
    const w0 = this.worldOf(a), w1 = h.body.toWorld(c, new V3()), out = w1.clone().sub(w0).normalize(); const rope = new Rope(n, len, w0, w1.clone().addScaledVector(out, .1)); rope.r = .015; rope.damp = 4; rope.it = 4; 
    rope.v.forEach((v, i) => v.copy(out).multiplyScalar(.9 + Math.random() * .5).add(a1.set(rnd(-.4, .4), rnd(-.2, .4), rnd(-.4, .4)))); this.world.ropes.push(rope);
    const R = 8, K = 80, geo = new THREE.BufferGeometry(), idx = [], uv = new Float32Array((K + 1) * (R + 1) * 2);
    for (let i = 0; i <= K; i++) for (let j = 0; j <= R; j++) { uv[(i * (R + 1) + j) * 2] = i / K; uv[(i * (R + 1) + j) * 2 + 1] = j / R; if (i < K && j < R) { const q = i * (R + 1) + j; idx.push(q, q + 1, q + R + 1, q + 1, q + R + 2, q + R + 1); } }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((K + 1) * (R + 1) * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((K + 1) * (R + 1) * 3), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, this.gutMat); mesh.frustumCulled = false; mesh.castShadow = true; this.root.add(mesh);
    this.guts.push({ rope, mesh, a: null, born: this.G.time, R, K, seed: rnd(9) }); this.G.audio.squish(1); this.G.callout('DISEMBOWELED', 400);
  }
  updateGuts() {
    for (const g of this.guts) {
      const { R, K, rope } = g, P = g.mesh.geometry.attributes.position, N = g.mesh.geometry.attributes.normal, curve = new THREE.CatmullRomCurve3(rope.p); let up = new V3(.3, .2, 1).normalize();
      for (let i = 0; i <= K; i++) {
        const t = i / K; curve.getPoint(t, a1); curve.getPoint(Math.min(1, t + .01), a2); curve.getPoint(Math.max(0, t - .01), a3); a2.sub(a3).normalize(); up.addScaledVector(a2, -a2.dot(up)); if (up.lengthSq() < 1e-5) up.set(a2.y, -a2.x, .1); up.normalize(); a3.crossVectors(a2, up);
        const rr = g.hair ? (.011 + .017 * Math.sin(Math.min(1, t * 1.25 + .12) * 2.6)) * Math.min(1, 7 * (1 - t) + .06) * (t < .1 ? .55 + 4.5 * t : 1) : (.0125 + .003 * Math.sin(t * 95 + g.seed) + .0015 * Math.sin(t * 41)) * Math.min(1, 12 * (1 - t) + .25);
        for (let j = 0; j <= R; j++) { const th = j / R * Math.PI * 2, c = Math.cos(th), s = Math.sin(th), k = i * (R + 1) + j, nx = up.x * c + a3.x * s, ny = up.y * c + a3.y * s, nz = up.z * c + a3.z * s; N.setXYZ(k, nx, ny, nz); P.setXYZ(k, a1.x + nx * rr, Math.max(.004, a1.y + ny * rr), a1.z + nz * rr); }
      }
      P.needsUpdate = N.needsUpdate = true; if (this.G.time - g.born < 8 && Math.random() < .25) this.G.fx.drip(rope.p[rope.n - 1 - (Math.random() * 6 | 0)]);
    }
  }
  // ---------- splitting
  dropMeshes(p) { for (const m of p.meshes.values()) { this.root.remove(m); m.geometry.dispose(); } p.meshes.clear(); }
  removePiece(p) { this.dropMeshes(p); if (p.org) { this.lostOrgan(p.org); this.orgDirty = true; } this.pieces.delete(p.label); for (const i of p.vox) if (this.vox.label[i] === p.label) { this.vox.sdf[i] = Math.max(.001, this.vox.sdf[i]); this.vox.label[i] = 0; } this.vox.dirtyVox(p.vox); }
  checkSplits() {
    let rw = false;
    for (const p of [...this.pieces.values()]) {
      if (!p.check || this.G.time < p.next) continue; p.check = false; p.next = this.G.time + .08;
      const had = p.bodies.map((b) => !!b), comps = this.vox.components(p.vox, p.label); let changed = false;
      if (!comps) { if (p.lost > p.vox.length * .06 || p.rebuild) { p.rebuild = false; p.lost = 0; p.vox = p.vox.filter((i) => this.vox.label[i] === p.label); if (p.vox.length < (p.org ? 12 : MINV)) { this.removePiece(p); this.vital(); } else p.build(p); rw = true; } continue; }
      const min = this.pieces.size > 52 ? 900 : p.org ? 45 : MINV;
      const gib = (c) => { const i = c[0], w = p.body(this.vox.owner[i]).toWorld(this.vox.posOf(i, a1), new V3()), m = new Array(NM).fill(0); for (const k of c) { m[this.vox.mat[k]]++; this.vox.sdf[k] = .001; this.vox.label[k] = 0; } this.vox.dirtyVox(c); this.G.fx.gibs(w, a2.set(0, .5, .5), Math.min(10, 1 + c.length / 12 | 0), m, 1.4); };
      if (!comps.length || comps[0].length < (p.org ? 12 : MINV)) { comps.forEach(gib); p.vox = []; this.removePiece(p); rw = true; this.vital(); continue; }
      const src = { bodies: p.bodies.slice(), map: p.map.slice() }, fresh = [];
      comps.slice(1).forEach((c) => {
        let L = p.org ? 200 + ORGANS.length : 2; while (this.pieces.has(L)) L++; if (c.length < min || L >= (p.org ? 254 : 199)) { gib(c); changed = true; return; }
        const n = new Piece(this, L); n.vox = c; if (p.org) n.org = { ...p.org, off: null, main: false }; n.broken = new Set(p.broken); for (const i of c) this.vox.label[i] = L; this.vox.dirtyVox(c); n.build(src); this.pieces.set(L, n); fresh.push(n); changed = true;
      });
      p.vox = comps[0];
      if (changed || p.rebuild || p.lost > p.vox.length * .06) { p.lost = 0; p.rebuild = false; p.build(fresh.length ? src : p); rw = true; }
      if (fresh.length) { if (!p.org) { this.opened = true; this.rehost(); fresh.forEach((n) => this.sever(p, n)); } this.flush = true; fresh.forEach((n) => this.onSplit(p, n)); }
      if (p.org && (changed || p.lost)) { this.orgDirty = true; }
      if (changed) this.vital();
    }
    if (rw) this.rewire();
  }
  onSplit(p, n) {
    this.orgDirty = true; if (n.org) { this.opened = true; if (n.org.in) for (const q of [p, n]) { this.sideHost(q); delete q.org.fall; } for (const u of this.cuts) if (u.top && this.G.time - u.t < .6) this.dropOrgans(u, -1, (l) => u[u.top].has(l)); this.G.audio.squish(.6); return; }
    const G = this.G, has = (q, b) => !!q.bodies[b] && (b !== 2 || q.bodies[2].count > 9000);
    const rec = this.recent.filter((r) => G.time - r.t < .5);
    for (const r of rec.slice(-3)) for (const q of [p, n]) { // stump fountains
      let bi = -1, bd = .012; for (let k = 0; k < q.vox.length; k += 2) { const d = this.vox.posOf(q.vox[k], a1).distanceToSquared(r.c); if (d < bd) { bd = d; bi = q.vox[k]; } }
      if (bi < 0 || r.cau) continue; const pos = this.vox.posOf(bi, new V3()), b = q.body(this.vox.owner[bi]), dir = r.c.clone().sub(b.c0).normalize(); const big = n.vox.length > 1500;
      this.em.push({ rest: pos, r: .025, label: q.label, bone: this.vox.owner[bi], dir, rate: big ? 1.6 : .7, life: big ? 22 : 8, max: 22, ph: rnd(6), jet: true });
      G.fx.spray(b.toWorld(pos, a2), a3.copy(dir).applyQuaternion(b.q), big ? 60 : 20, 3); for (let k = 0; k < 5; k++) this.run(pos, q.label, 6);
    }
    for (const b of n.bodies) if (b) { b.v.x += rnd(-.4, .4); b.v.z += rnd(.1, .5); b.w.add(a1.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2))); }
    if (n.vox.length < 500) return;
    // name what came off: whichever side lacks the chest
    const q = has(n, 2) && !has(p, 2) ? p : n, [A] = [q]; let t = 'CHUNKED';
    if ((A.bodies[4]?.count || 0) > 3500 && !has(A, 2)) t = 'DECAPITATED'; else if (has(A, 0) && has(A, 11) && has(A, 14)) t = 'BISECTED';
    else { for (const [b, l] of [[11, 'LEG'], [14, 'LEG'], [5, 'ARM'], [8, 'ARM'], [12, 'LEG'], [15, 'LEG'], [6, 'FOREARM'], [9, 'FOREARM'], [13, 'FOOT'], [16, 'FOOT'], [7, 'HAND'], [10, 'HAND']]) if (has(A, b)) { t = l + ' SEVERED'; break; } }
    G.stats.limbs++; G.callout(t, t === 'CHUNKED' ? 150 : t === 'DECAPITATED' || t === 'BISECTED' ? 1000 : 500); G.audio.squish(1); this.hurt(.5);
  }
  vital() {
    const h = this.head(), L = this.lostMat, T = this.matTotal; if (!h) return this.kill('HEAD DESTROYED');
    if (!(h.bodies[2]?.count > 9000)) return this.kill('DECAPITATION'); for (const [id, lim] of [['brain', .68], ['heart', .74]]) { const d = ORGANS.find((x) => x.id === id), q = this.organ(id), v = this.organHealth(d); if (v > lim) continue; const n = id.toUpperCase(); if (!q || (q.org.in && q.org.host === h.label) || q.vox.length < d.total * .5) { return this.kill(n + ' DESTROYED'); } return this.kill(n + (q.org.in ? ' LOST' : q.org.way ? ' FELL OUT' : q.org.shot ? ' BLOWN OUT' : ' RIPPED OUT')); }
    if (L[MAT.BRAIN] > T[MAT.BRAIN] * .4) return this.kill('BRAIN DESTROYED'); if (L[MAT.HEART] > T[MAT.HEART] * .42) return this.kill('HEART DESTROYED');
  }
  breakBone(h) { const J = h.piece.joints.filter((j) => j.bone === h.bone || j.a === h.body); if (!J.length) return; const j = J[Math.random() * J.length | 0]; if (!j.broken) { j.broken = true; h.piece.broken.add(j.bone); this.G.audio.crack(); this.G.callout('BONE BROKEN', 120); this.G.stats.bones++; } }
  // ---------- meshes
  processDirty(ms) {
    const t0 = performance.now(), vb = this.vox;
    for (const ci of vb.dirty) {
      vb.dirty.delete(ci); const out = vb.meshChunk(ci);
      for (const p of this.pieces.values()) if (!out.has(p.label) && p.meshes.has(ci)) { const m = p.meshes.get(ci); this.root.remove(m); m.geometry.dispose(); p.meshes.delete(ci); }
      for (const [lab, b] of out) {
        const p = this.pieces.get(lab); if (!p) continue; const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k));
        f('position', b.pos, 3); f('normal', b.nor, 3); f('aData', b.data, 2); f('aPaint', b.paint, 4); f('aInner', b.inner, 3); f('aOrg', b.org, 2); f('skinWeight', b.sw, 4); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(b.si), 4)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.ind), 1));
        let m = p.meshes.get(ci); if (m) { m.geometry.dispose(); m.geometry = g; } else { m = new THREE.SkinnedMesh(g, this.mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.bind(p.skeleton, new THREE.Matrix4()); p.meshes.set(ci, m); this.root.add(m); }
        if (p.org) m.visible = p.org.vis = this.opened || !p.org.in;
      }
      if (performance.now() - t0 > ms) break;
    }
  }
  // ---------- frame
  update(dt, t) {
    const G = this.G, vb = this.vox;
    this.checkSplits();
    const hp = this.head();
    if (this.alive) {
      this.blood = Math.min(5.5, this.blood + dt * .006); this.pain = Math.max(0, this.pain - dt * .07); this.conscious = THREE.MathUtils.clamp((this.blood - 2.2) / 1.6, 0, 1) * Math.min(1, this.air * 1.8);
      if (this.blood < 2.1) this.kill('BLED OUT'); this.vital();
    } else { this.pain = Math.max(0, this.pain - dt * .5); this.conscious = 0; }
    this.flinch = Math.max(0, this.flinch - dt * 1.6); this.shock = Math.max(0, this.shock - dt * 1.5); this.mouth = Math.max(0, this.mouth - dt * 1.1);
    this.mat.userData.u.uT.value = t; this.mat.userData.u.uPallor.value = THREE.MathUtils.clamp((5.2 - this.blood) / 3, 0, 1); this.mat.userData.u.uShock.value = this.shock * (.5 + .5 * Math.random());
    this.lidMat.color.setHex(0x8d5946).lerp(a5.setHex(0x8d8884), this.mat.userData.u.uPallor.value * .7); this.lidMats[1].color.copy(this.lidMat.color); if (!G.paint.empty) for (const [i, m] of this.lidMats.entries()) for (const y of [1.692, 1.654]) { const c = G.paint.sample(a1.set(i ? -.033 : .033, y, .083)); if (c) { m.color.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(.5); break; } }
    const jt = this.alive ? .03 + .03 * Math.sin(t * 2.3) + this.mouth * .42 + this.shock * .2 * Math.random() : .24; this.jaw += (jt - this.jaw) * Math.min(1, dt * 14);
    for (const p of this.pieces.values()) for (const j of p.joints) {
      const live = this.alive && p === hp, k = this.conscious; const tw = !live && this.shock > 0 ? this.shock : 0;
      j.tone = live ? j.k * (.05 + .28 * k + .5 * this.flinch + this.shock) * (j.broken ? .15 : 1) : tw * j.k * .8;
      if (live || tw) {
        const am = (.06 + .5 * this.pain + .45 * this.flinch) * (.25 + k) * (j.b.bone >= 11 ? 1.1 : j.b.bone >= 5 ? .5 : .6) + this.shock * .9, sp = 1.4 + this.pain * 6 + this.flinch * 6 + this.shock * 32, s = t * sp;
        if (j.type === 'hinge') j.target.setFromAxisAngle(j.axis, Math.max(0, .12 + am * (.5 + Math.sin(s + j.ph)))); else { e1.set(am * .6 * Math.sin(s * .9 + j.ph) - (j.bone === 4 || j.bone === 3 ? (k > .4 ? .02 : -.3) : j.bone === 11 || j.bone === 14 ? am * .4 : 0), am * .35 * Math.sin(s * .7 + j.ph * 2), am * .4 * Math.sin(s * .8 + j.ph * 3)); j.target.setFromEuler(e1); }
      }
    }
    for (const c of this.chains) if (c.on && c.tether.len > c.want) c.tether.len = Math.max(c.want, c.tether.len - dt * .9);
    if (dt > 0) this.world.step(dt, 10); this.updateOrgans(dt, t);
    for (const p of this.pieces.values()) p.update(this);
    // emitters
    for (const e of this.em) {
      e.life -= dt; const b = this.bodyOf(e); if (!b || e.life <= 0) { e.life = -1; continue; }
      const k = Math.min(1, e.life / 4) * e.rate, beat = this.alive || t - this.deathT < 9 ? Math.pow(Math.max(0, Math.sin(t * (6 + this.pain * 4) + e.ph * .2)), 3) : .12, flow = k * (e.jet ? .15 + 1.6 * beat : .3);
      this.blood = Math.max(0, this.blood - flow * dt * .045); G.stats.blood += flow * dt * .045;
      b.toWorld(e.rest, a1); a2.copy(e.dir).applyQuaternion(b.q); b.velAt(a1, a3); a1.addScaledVector(a2, .006);
      e.acc = (e.acc || 0) + flow * dt * (e.jet ? 260 : 80) * (e.boost ? 1.8 : 1); while (e.acc > 1) { e.acc--; G.fx.drop(a1, a4.copy(a2).multiplyScalar(e.jet ? (.5 + 1.9 * beat) * k * (e.boost || 1) : .2).add(a3).add(a5v.set(rnd(-.18, .18), rnd(-.1, .18), rnd(-.18, .18))), rnd(.0024, e.jet ? .0085 : .006)); }
      if (Math.random() < dt * 3 * k) this.run(e.rest, e.label, 2 + rnd(5));
    }
    this.em = this.em.filter((e) => e.life > 0);
    // (organs are posed in updateOrgans)
    // blood running down the skin
    for (const r of this.runners) {
      r.life -= dt; const p = this.pieces.get(r.label); if (!p) { r.life = -1; continue; } r.acc += dt * r.sp; if (r.acc < .003) continue; const n = Math.min(4, r.acc / .003 | 0); r.acc = 0;
      for (let k = 0; k < n && r.life > 0; k++) {
        const i = vb.nearSolid(r.rest, .012, r.label); if (i < 0) { r.life = -1; break; } r.bone = vb.owner[i]; const b = p.body(r.bone); b.dirToRest(a1.set(0, -1, 0), a2); vb.grad(r.rest.x, r.rest.y, r.rest.z, a3); const dn = a2.dot(a3); a2.addScaledVector(a3, -dn); const l = a2.length();
        if (l < .22 && dn > .5) { G.fx.drip(b.toWorld(r.rest, a4)); r.life -= .6; if (Math.random() < .3) r.life = -1; }
        r.rest.addScaledVector(a2, .0032 / Math.max(l, .3)); r.rest.x += rnd(-.0008, .0008); r.rest.z += rnd(-.0008, .0008); r.rest.addScaledVector(a3, -vb.at(r.rest.x, r.rest.y, r.rest.z));
      }
      if (r.life > 0) vb.paint(r.rest, r.w, 'blood', 95);
    }
    this.runners = this.runners.filter((r) => r.life > 0);
    // acid
    for (const a of this.acid) {
      G.src = a.lava ? 'magma' : 'acid'; a.life -= dt; a.acc = (a.acc || 0) + dt; const b = this.bodyOf(a); if (!b) { a.life = -1; continue; }
      if (Math.random() < .5) { b.toWorld(a.rest, a1); if (a.lava) G.fx.flame(a1, a2.set(rnd(-.1, .1), rnd(.1, .5), rnd(-.1, .1)), rnd(.02, .06), .4); else G.fx.smoke(a1, .05, 0x7a9040, .14); }
      if (a.acc > .11) { a.acc = 0; const h = { piece: this.pieces.get(a.label), body: b, bone: b.bone, own: a.bone, rdir: a2.set(0, 0, -1).clone() }; this.sphere(h, a.rest, a.rad, a.lava ? { bone: .85, boneShift: .02, gore: .05, rag: .4, cauterize: true, blood: 0, burn: 250, paint: .022 } : { bone: .12, boneShift: .05, gore: .1, rag: .5, bleed: .08, blood: 150, paint: .012 }); a.rad = Math.min(.055, a.rad + .0022); b.dirToRest(a1.set(0, -1, 0), a3); a.rest.addScaledVector(a3, .0016); vb.grad(a.rest.x, a.rest.y, a.rest.z, a3); a.rest.addScaledVector(a3, -.0022); }
    }
    this.acid = this.acid.filter((a) => a.life > 0); G.src = this.fires.length ? 'flamer' : null;
    // burning spots
    for (const f of this.fires) { f.life -= dt; const b = this.bodyOf(f); if (!b) { f.life = -1; continue; } if (Math.random() < .75) G.fx.flame(b.toWorld(f.rest, a1), a2.set(rnd(-.1, .1), rnd(.4, .9), rnd(-.1, .1)), rnd(.03, .085), .5); f.acc = (f.acc || 0) + dt; if (f.acc > .18) { f.acc = 0; vb.paint(f.rest, .055, 'burn', 9); this.hurt(.015); } }
    this.fires = this.fires.filter((f) => f.life > 0); G.src = null; if (this.fires.length && Math.random() < dt * 12) G.audio.sizzle(.15);
    // attachments
    this.blink -= dt; if (this.blink < -.12) this.blink = rnd(1.2, 4.5); const closed = this.blink < 0 ? 1 : 0;
    for (const a of this.att) {
      const b = this.bodyOf(a); if (!b) continue; const p = this.pieces.get(a.label); a.lastW = b.toWorld(a.rest, a.lastW || new V3());
      a.obj.matrix.copy(a.jaw === 1 ? p.bones[JAW].matrixWorld : p.bones[p.map[a.bone]].matrixWorld).multiply(a.restM);
      if (a.eye) {
        const { e, up, lo } = a.obj.userData; if (this.alive && this.conscious > .3) { b.dirToRest(a1.copy(G.cursor).sub(a.lastW).normalize(), a2); const y = THREE.MathUtils.clamp(Math.atan2(a2.x, a2.z), -.5, .5), x = THREE.MathUtils.clamp(-a2.y, -.35, .35); e.rotation.y += (y - e.rotation.y) * .25; e.rotation.x += (x - e.rotation.x) * .25; } else if (!this.alive) { e.rotation.x += (-.45 - e.rotation.x) * .04; e.rotation.y += (a.eye * .16 - e.rotation.y) * .04; }
        const open = this.alive ? Math.max(0, (.62 + this.pain * .3 - this.flinch * .75) * (.35 + .65 * this.conscious) * (1 - closed)) : .42; a.open = (a.open ?? open) + (open - (a.open ?? open)) * .4; up.rotation.x = -a.open * 1.0 + .12; lo.rotation.x = Math.PI + a.open * .5 + .1;
      }
      if (a.src) G.src = a.src; const ended = a.tick && a.tick(a, dt) === false; G.src = null;
      if (ended) { a.dead = true; this.root.remove(a.obj); }
    }
    if (this.att.some((a) => a.dead)) this.att = this.att.filter((a) => !a.dead);
    this.acheck = (this.acheck || 0) - dt; if (this.acheck < 0) { this.acheck = .25; if (this.att.some((a) => !a.dead && vb.nearSolid(a.rest, a.r || .02) < 0)) this.rewire(); if (this.chains.some((c) => c.on && vb.nearSolid(c.rest, .03) < 0)) this.rewire(); if (this.guts.some((g) => g.hair && g.a && vb.nearSolid(g.a.rest, .026, 0, true) < 0)) { for (const g of this.guts) if (g.hair) { g.a = null; g.rope.fix0 = null; } } }
    this.updateChains(); this.updateGuts();
    this.processDirty(this.flush ? 60 : 6); this.flush = false;
  }
  updateChains() {
    for (const c of this.chains) {
      const r = c.rope, curve = new THREE.CatmullRomCurve3(r.p, false, 'centripetal'), n = 64;
      for (let i = 0; i < n; i++) { const t = (i + .5) / n; curve.getPoint(t, a1); curve.getPoint(Math.min(1, t + .008), a2); a2.sub(a1).normalize(); q1.setFromUnitVectors(a3.set(0, 1, 0), a2).multiply(q2.setFromAxisAngle(a3.set(0, 1, 0), i % 2 ? Math.PI / 2 : 0)); m1.compose(a1, q1, ONE); c.im.setMatrixAt(i, m1); }
      c.im.instanceMatrix.needsUpdate = true;
      if (c.on && c.tether.body) bodyMat(c.tether.body, c.sh.matrix).multiply(c.restM); else { const e = r.p[r.n - 1]; c.sh.matrix.compose(e, q1, ONE); }
    }
  }
}
const a5 = new THREE.Color(), a5v = new V3(), e1 = new THREE.Euler(), q2 = new THREE.Quaternion();

Object.assign(Character.prototype, OrganMethods);

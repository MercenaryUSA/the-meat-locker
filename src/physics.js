// Small XPBD rigid-body solver (scalar inertia) + particle ropes.
// Bodies live in rest space: world = p + q * (rest - c0).
import * as THREE from 'three';
const V3 = THREE.Vector3, v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), r1 = new V3(), r2 = new V3(), ax = new V3(), tA = new V3(), tB = new V3(), n0 = new V3();
const qt = new THREE.Quaternion(), qi = new THREE.Quaternion(), qr = new THREE.Quaternion();
export const ROOM = { x0: -3.9, x1: 3.9, z0: -2.7, z1: 4.6, y1: 4.2 };

export class Body {
  constructor(bone, c0, mass, inertia) {
    this.bone = bone; this.c0 = c0.clone(); this.p = c0.clone(); this.q = new THREE.Quaternion(); this.v = new V3(); this.w = new V3(); this.pp = new V3(); this.pq = new THREE.Quaternion();
    this.mass = mass; this.im = 1 / mass; this.ii = 1 / inertia; this.spheres = []; this.contact = 0; this.age = 0; this.rad = .1;
  }
  toWorld(rest, out) { return out.copy(rest).sub(this.c0).applyQuaternion(this.q).add(this.p); }
  toRest(w, out) { qi.copy(this.q).conjugate(); return out.copy(w).sub(this.p).applyQuaternion(qi).add(this.c0); }
  dirToRest(d, out) { qi.copy(this.q).conjugate(); return out.copy(d).applyQuaternion(qi); }
  velAt(w, out) { v1.copy(w).sub(this.p); return out.copy(this.w).cross(v1).add(this.v); }
  impulse(w, j) {
    this.v.addScaledVector(j, this.im); r1.copy(w).sub(this.p).cross(j); this.w.addScaledVector(r1, this.ii);
    const l = this.w.length(); if (l > 30) this.w.multiplyScalar(30 / l);
  }
  rotate(d) { qr.set(d.x * .5, d.y * .5, d.z * .5, 0).multiply(this.q); this.q.x += qr.x; this.q.y += qr.y; this.q.z += qr.z; this.q.w += qr.w; this.q.normalize(); }
}

export class World {
  constructor() { this.bodies = []; this.joints = []; this.ropes = []; this.springs = []; this.tethers = []; this.pairs = []; this.g = -9.8; this.onImpact = null; }
  wi(b, r, n) { v4.copy(r).cross(n); return b.im + b.ii * v4.lengthSq(); }
  move(a, ra, b, rb, d, compl, h) { // move a by d (and b by -d), mass weighted
    const c = d.length(); if (c < 1e-7) return 0; n0.copy(d).multiplyScalar(1 / c);
    const l = c / (this.wi(a, ra, n0) + (b ? this.wi(b, rb, n0) : 0) + compl / (h * h)); v3.copy(n0).multiplyScalar(l);
    a.p.addScaledVector(v3, a.im); v4.copy(ra).cross(v3).multiplyScalar(a.ii); a.rotate(v4);
    if (b) { b.p.addScaledVector(v3, -b.im); v4.copy(rb).cross(v3).multiplyScalar(-b.ii); b.rotate(v4); }
    return l / (h * h);
  }
  rot(a, b, axis, ang, k) { const s = a.ii + b.ii; v4.copy(axis).multiplyScalar(ang * k * a.ii / s); a.rotate(v4); v4.copy(axis).multiplyScalar(-ang * k * b.ii / s); b.rotate(v4); }
  step(dt, sub = 10) {
    const h = dt / sub, B = this.bodies, P = this.pairs; P.length = 0;
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j]; if (a.ghost || b.ghost) continue; if (a.piece === b.piece && a.skip && a.skip[b.bone]) continue;
      if (a.piece !== b.piece && (a.age < .3 || b.age < .3)) continue;
      const R = a.rad + b.rad + .1; if (a.p.distanceToSquared(b.p) < R * R) P.push(a, b);
    }
    for (const b of B) { b.contact = 0; b.age += dt; }
    for (let s = 0; s < sub; s++) {
      for (const b of B) {
        b.pp.copy(b.p); b.pq.copy(b.q); b.v.y += this.g * h; const l = b.v.length(); if (l > 16) b.v.multiplyScalar(16 / l);
        b.p.addScaledVector(b.v, h); v4.copy(b.w).multiplyScalar(h); b.rotate(v4);
      }
      for (const r of this.ropes) r.pre(h, this.g);
      for (const j of this.joints) this.joint(j, h);
      for (const t of this.tethers) {
        t.tension = 0; if (!t.body) continue;
        t.body.toWorld(t.rest, tA); r1.copy(tA).sub(t.body.p); v2.copy(t.anchor).sub(tA); const l = v2.length();
        if (l > t.len) { v2.multiplyScalar((l - t.len) / l); t.tension = this.move(t.body, r1, null, null, v2, 1e-5, h); }
      }
      for (const t of this.springs) { t.body.toWorld(t.rest, tA); r1.copy(tA).sub(t.body.p); v2.copy(t.target).sub(tA); t.force = this.move(t.body, r1, null, null, v2, t.compl, h); }
      for (const b of B) this.contacts(b, h);
      for (let k = 0; k < P.length; k += 2) this.pair(P[k], P[k + 1], h);
      for (const r of this.ropes) r.solve();
      for (const b of B) {
        b.v.copy(b.p).sub(b.pp).multiplyScalar(1 / h); qi.copy(b.pq).conjugate(); qt.copy(b.q).multiply(qi); b.w.set(qt.x, qt.y, qt.z).multiplyScalar((qt.w < 0 ? -2 : 2) / h);
        b.v.multiplyScalar(Math.exp(-h * (b.contact ? 2.5 : .35))); b.w.multiplyScalar(Math.exp(-h * (b.contact ? 5 : 1.2)));
        if (b.contact && b.v.y > 1.8) b.v.y = 1.8;
        const wl = b.w.length(); if (wl > 30) b.w.multiplyScalar(30 / wl);
      }
      for (const j of this.joints) this.jointVel(j, h);
      for (const r of this.ropes) r.post(h);
    }
  }
  jointVel(j, h) {
    const { a, b } = j; v1.copy(b.w).sub(a.w); let k = 5 * h;
    if (j.tone > 0) {
      qi.copy(a.q); if (j.target) qi.multiply(j.target); qi.conjugate(); qt.copy(b.q).multiply(qi);
      v2.set(qt.x, qt.y, qt.z).multiplyScalar((qt.w < 0 ? -2 : 2) * 14); v1.add(v2); k = Math.min(.5, j.tone * h * 60);
    }
    v1.multiplyScalar(k); const s = a.ii + b.ii; a.w.addScaledVector(v1, a.ii / s); b.w.addScaledVector(v1, -b.ii / s);
  }
  joint(j, h) {
    const { a, b } = j;
    if (j.type === 'hinge') {
      tA.copy(j.axis).applyQuaternion(a.q); tB.copy(j.axis).applyQuaternion(b.q);
      if (!j.broken) { ax.copy(tA).cross(tB); this.rot(a, b, ax, 1, .5); }
      tA.copy(j.axis).applyQuaternion(a.q); v1.copy(j.perp).applyQuaternion(a.q); v2.copy(j.perp).applyQuaternion(b.q);
      const ang = Math.atan2(v3.copy(v1).cross(v2).dot(tA), v1.dot(v2)), mn = j.broken ? -2 : j.min;
      if (ang < mn) this.rot(a, b, tA, ang - mn, .4); else if (ang > j.max) this.rot(a, b, tA, ang - j.max, .4);
    } else {
      tA.copy(j.dir).applyQuaternion(a.q); tB.copy(j.dir).applyQuaternion(b.q); ax.copy(tA).cross(tB); const s = ax.length(), ang = Math.atan2(s, tA.dot(tB)), lim = Math.min(2.9, j.swing * (j.broken ? 2.2 : 1));
      if (ang > lim && s > 1e-5) this.rot(a, b, ax.multiplyScalar(1 / s), ang - lim, .4);
      tA.copy(j.dir).applyQuaternion(a.q); tB.copy(j.dir).applyQuaternion(b.q); ax.copy(tA).add(tB); const l = ax.length();
      if (l > .35) {
        ax.multiplyScalar(1 / l); v1.copy(j.perp).applyQuaternion(a.q); v1.addScaledVector(ax, -ax.dot(v1)); v2.copy(j.perp).applyQuaternion(b.q); v2.addScaledVector(ax, -ax.dot(v2));
        if (v1.lengthSq() > .01 && v2.lengthSq() > .01) { const t = Math.atan2(v3.copy(v1).cross(v2).dot(ax), v1.dot(v2)), tl = j.twist * (j.broken ? 2.2 : 1); if (t > tl) this.rot(a, b, ax, t - tl, .3); else if (t < -tl) this.rot(a, b, ax, t + tl, .3); }
      }
    }
    a.toWorld(j.p, tA); b.toWorld(j.p, tB); r1.copy(tA).sub(a.p); r2.copy(tB).sub(b.p); v2.copy(tB).sub(tA); this.move(a, r1, b, r2, v2, 0, h);
  }
  contacts(b, h) {
    for (const s of b.spheres) {
      b.toWorld(s.c, tA); const r = s.r;
      if (tA.y < r) this.plane(b, 0, 1, 0, tA.y - r, r, h);
      if (tA.x < ROOM.x0 + r) this.plane(b, 1, 0, 0, tA.x - r - ROOM.x0, r, h);
      if (tA.x > ROOM.x1 - r) this.plane(b, -1, 0, 0, ROOM.x1 - tA.x - r, r, h);
      if (tA.z < ROOM.z0 + r) this.plane(b, 0, 0, 1, tA.z - r - ROOM.z0, r, h);
      if (tA.z > ROOM.z1 - r) this.plane(b, 0, 0, -1, ROOM.z1 - tA.z - r, r, h);
      if (tA.y > ROOM.y1 - r) this.plane(b, 0, -1, 0, ROOM.y1 - tA.y - r, r, h);
    }
  }
  plane(b, nx, ny, nz, d, r, h) {
    r1.copy(tA).sub(b.p); r1.x -= nx * r; r1.y -= ny * r; r1.z -= nz * r;
    const vn = b.v.x * nx + b.v.y * ny + b.v.z * nz;
    v2.set(nx, ny, nz).multiplyScalar(Math.min(-d, .015)); this.move(b, r1, null, null, v2, 0, h);
    qi.copy(b.q).conjugate(); qt.copy(b.pq).multiply(qi); v2.copy(r1).applyQuaternion(qt).add(b.pp).sub(r1).sub(b.p);
    const dn = v2.x * nx + v2.y * ny + v2.z * nz; v2.x -= dn * nx; v2.y -= dn * ny; v2.z -= dn * nz; v2.multiplyScalar(.6); this.move(b, r1, null, null, v2, 0, h);
    b.contact = 1;
    if (vn < -1.6 && this.onImpact && !(b.impT > performance.now())) { b.impT = performance.now() + 220; this.onImpact(b, tA.clone(), -vn); }
  }
  pair(a, b, h) {
    for (const s of a.spheres) for (const t of b.spheres) {
      a.toWorld(s.c, tA); b.toWorld(t.c, tB); v2.copy(tB).sub(tA); const R = s.r + t.r, d = v2.lengthSq(); if (d >= R * R || d < 1e-8) continue;
      const l = Math.sqrt(d); v2.multiplyScalar(-Math.min(R - l, .02) * .1 / l); r1.copy(tA).sub(a.p); r2.copy(tB).sub(b.p); this.move(a, r1, b, r2, v2, 0, h);
    }
  }
}

export class Rope {
  constructor(n, len, from, to) {
    this.n = n; this.seg = len / (n - 1); this.p = []; this.pp = []; this.v = []; this.r = .012; this.damp = 1.5; this.it = 3; this.fix0 = this.fix1 = null;
    for (let i = 0; i < n; i++) { this.p.push(new V3().lerpVectors(from, to, i / (n - 1))); this.pp.push(new V3()); this.v.push(new V3()); }
  }
  ends() { if (this.fix0) this.fix0(this.p[0]); if (this.fix1) this.fix1(this.p[this.n - 1]); }
  pre(h, g) { for (let i = 0; i < this.n; i++) { this.pp[i].copy(this.p[i]); this.v[i].y += g * h; this.p[i].addScaledVector(this.v[i], h); } this.ends(); }
  solve() {
    for (let k = 0; k < this.it; k++) for (let i = 0; i < this.n - 1; i++) {
      const a = this.p[i], b = this.p[i + 1]; v1.copy(b).sub(a); const l = v1.length() || 1e-6, wa = i === 0 && this.fix0 ? 0 : 1, wb = i === this.n - 2 && this.fix1 ? 0 : 1; if (!(wa + wb)) continue;
      v1.multiplyScalar((l - this.seg) / l / (wa + wb)); a.addScaledVector(v1, wa); b.addScaledVector(v1, -wb);
    }
    this.ends();
    for (let i = 0; i < this.n; i++) { const p = this.p[i]; if (p.y < this.r) { p.y = this.r; p.x += (this.pp[i].x - p.x) * .5; p.z += (this.pp[i].z - p.z) * .5; } if (p.z < ROOM.z0) p.z = ROOM.z0; if (this.collide) this.collide(p); }
  }
  post(h) { const d = Math.exp(-h * this.damp); for (let i = 0; i < this.n; i++) { this.v[i].copy(this.p[i]).sub(this.pp[i]).multiplyScalar(d / h); const l = this.v[i].length(); if (l > 10) this.v[i].multiplyScalar(10 / l); } }
}

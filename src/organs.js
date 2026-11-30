// Organ definitions plus the behaviour that keeps them inside, lets them spill, and tears them out.
// Every organ is its own piece in the voxel grid, so all weapons, splitting and grabbing apply to it.
import * as THREE from 'three';
import { NX, NY, V } from './voxbody.js';
const V3 = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a);
const E = (c, r) => ({ e: c, r }), C = (a, c, ra, rb = ra) => ({ a, c, ra, rb });
const path = (pts, r) => pts.slice(1).map((p, i) => C(pts[i], p, r));
const coil = []; // small intestine: five stacked switchbacks, two layers deep
for (const z of [.012, .043]) for (let row = 0; row < 5; row++) { const y = 1.005 + row * .021, w = [.03, .04, .043, .041, .034][row], d = row % 2 ? -1 : 1; for (let k = 0; k <= 4; k++) coil.push([d * w * (k / 2 - 1), y + .004 * Math.sin(k * 2.4 + row), z - .008 * Math.abs(k / 2 - 1) ** 2]); }

export const BASE = 200; // label of organ i is BASE + i
// mat: material id, bone: the rigid part that carries it, spill: how open the wall must be, bleed: L/s once lost
export const ORGANS = [
  { id: 'heart', name: 'Heart', mat: 3, bone: 2, k: .016, spill: 0.33, bleed: .1, p: [E([.013, 1.335, .022], [.031, .036, .03]), E([.022, 1.312, .03], [.023, .03, .024]), C([.004, 1.36, .014], [-.002, 1.392, .006], .013, .011), C([.018, 1.362, .012], [.03, 1.38, .006], .01)] },
  { id: 'trachea', name: 'Windpipe', mat: 14, bone: 2, k: .006, spill: 0.4, bleed: .01, p: [...path([[0, 1.5, .012], [0, 1.43, .006], [0, 1.4, -.004]], .0095), C([0, 1.4, -.004], [.028, 1.375, -.012], .0085), C([0, 1.4, -.004], [-.028, 1.375, -.012], .0085)] },
  { id: 'lungL', name: 'Left lung', mat: 2, bone: 2, k: .02, spill: 0.3, bleed: .03, p: [E([.064, 1.335, -.006], [.044, .086, .058]), E([.05, 1.4, -.006], [.032, .04, .04])] },
  { id: 'lungR', name: 'Right lung', mat: 2, bone: 2, k: .02, spill: 0.3, bleed: .03, p: [E([-.064, 1.332, -.006], [.045, .088, .058]), E([-.05, 1.4, -.006], [.032, .04, .04])] },
  { id: 'gall', name: 'Gallbladder', mat: 11, bone: 1, k: .006, spill: 0.24, bleed: .002, p: [C([-.03, 1.152, .05], [-.026, 1.13, .054], .0115, .0155)] },
  { id: 'liver', name: 'Liver', mat: 4, bone: 1, k: .02, spill: 0.25, bleed: .04, p: [E([-.052, 1.18, .012], [.056, .042, .052]), E([-.004, 1.194, .028], [.05, .026, .034])] },
  { id: 'stomach', name: 'Stomach', mat: 7, bone: 1, k: .014, spill: 0.24, bleed: .012, p: [E([.052, 1.175, .012], [.04, .04, .04]), C([.05, 1.162, .024], [.014, 1.146, .03], .019, .012)] },
  { id: 'spleen', name: 'Spleen', mat: 9, bone: 1, k: .008, spill: 0.27, bleed: .02, p: [E([.086, 1.135, -.006], [.02, .036, .026])] },
  { id: 'kidneyL', name: 'Left kidney', mat: 8, bone: 1, k: .012, spill: 0.3, bleed: .015, p: [E([.046, 1.128, -.026], [.021, .022, .019]), E([.049, 1.098, -.026], [.022, .022, .019]), E([.057, 1.113, -.026], [.016, .029, .018])] },
  { id: 'kidneyR', name: 'Right kidney', mat: 8, bone: 1, k: .012, spill: 0.3, bleed: .015, p: [E([-.046, 1.122, -.026], [.021, .022, .019]), E([-.049, 1.092, -.026], [.022, .022, .019]), E([-.057, 1.107, -.026], [.016, .029, .018])] },
  { id: 'pancreas', name: 'Pancreas', mat: 10, bone: 1, k: .01, spill: 0.3, bleed: .006, p: path([[-.026, 1.13, .004], [.004, 1.137, .006], [.034, 1.136, -.0]], .014) },
  { id: 'gut', name: 'Small intestine', mat: 5, bone: 1, k: .005, spill: 0.2, bleed: .012, p: path(coil, .0115) },
  { id: 'colon', name: 'Large intestine', mat: 12, bone: 1, k: .008, spill: 0.22, bleed: .01, p: path([[-.07, 1.01, .012], [-.073, 1.05, .016], [-.071, 1.092, .022], [-.045, 1.112, .04], [0, 1.107, .048], [.045, 1.112, .04], [.071, 1.095, .022], [.073, 1.05, .012], [.066, 1.0, .008], [.034, .982, .004]], .0165) },
  { id: 'bladder', name: 'Bladder', mat: 13, bone: 0, k: .006, spill: 0.24, bleed: .003, p: [E([0, .968, .036], [.032, .026, .028])] },
  { id: 'brain', name: 'Brain', mat: 6, bone: 4, k: .012, spill: 0.34, bleed: .02, p: [E([.02, 1.712, -.012], [.026, .058, .064]), E([-.02, 1.712, -.012], [.026, .058, .064]), E([0, 1.668, -.042], [.034, .02, .026])] },
].map((o, i) => ({ ...o, i, label: BASE + i }));
// hollows; bone inside them is left standing
export const CAVITY = [E([0, 1.348, -.004], [.126, .112, .082]), E([0, 1.1, .014], [.108, .126, .064]), E([0, .985, .018], [.062, .05, .044]), C([0, 1.44, .008], [0, 1.505, .012], .022, .0185), E([0, 1.705, -.012], [.056, .075, .075])];
export const isOrgan = (l) => l >= BASE;

const DIRS = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) DIRS.push(new V3(x, y, z).normalize());
for (const z of [.5, -.5]) for (const x of [-1, 1]) for (const y of [-.4, .4]) DIRS.push(new V3(x * .5, y, z * 2).normalize());

const inCavity = (p, c) => { // signed distance-ish to a cavity primitive
  if (c.e) { const k = Math.hypot((p.x - c.e[0]) / c.r[0], (p.y - c.e[1]) / c.r[1], (p.z - c.e[2]) / c.r[2]); return (k - 1) * Math.min(...c.r); }
  const a = new V3(...c.a), d = new V3(...c.c).sub(a), h = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / d.lengthSq())); return p.distanceTo(a.addScaledVector(d, h)) - c.ra;
};
const group = (def) => (def.id === 'brain' ? 'head' : 'torso');

export const OrganMethods = {
  /* A body piece p has just lost n. Work out the cut surface between them and, if it opened a cavity,
     let the organs on the upper side fall out of it. Organs on the lower side stay where they are. */
  sever(p, n) {
    const vb = this.vox, { sdf, label, owner } = vb, small = n.vox.length < p.vox.length ? n : p, other = small === n ? p.label : n.label, D = [1, NX, NX * NY], c = new V3(), dir = new V3(), q = new V3(); let k = 0;
    for (const i of small.vox) { // surface voxels that face the other half across a narrow gap
      if (sdf[i] < -.0075 || owner[i] > 4) continue;
      for (let a = 0; a < 3; a++) for (const s of [1, -1]) for (let t = 1; t <= 6; t++) { const j = i + s * t * D[a]; if (!(sdf[j] < 0)) continue; if (label[j] === other && owner[j] <= 4 && t > 1) { vb.posOf(i, q); q.setComponent(a, q.getComponent(a) + s * t * V / 2); c.add(q); dir.setComponent(a, dir.getComponent(a) + s / t); k++; } break; }
    }
    for (const u of this.cuts) { if (u.a.has(p.label)) u.a.add(n.label); if (u.b.has(p.label)) u.b.add(n.label); }
    if (k < 25 || dir.lengthSq() < 1e-6) return; c.multiplyScalar(1 / k); dir.normalize(); if (small === n) dir.negate(); // dir: out of p, toward n
    let grp = null; CAVITY.forEach((v, i) => { if (inCavity(c, v) < .014) grp = i === 4 ? 'head' : grp || 'torso'; }); if (!grp) return;
    const cut = { a: new Set([p.label]), b: new Set([n.label]), c, dir, grp, t: this.G.time }; this.cuts.push(cut); this.opened = true;
    for (const o of this.pieces.values()) if (o.org?.in) this.sideHost(o);
    const pb = p.body(grp === 'head' ? 4 : 2), y = dir.clone().applyQuaternion(pb.q).y; cut.top = y < -.25 ? 'a' : y > .25 ? 'b' : ''; // which half was uppermost when it came apart
    if (cut.top) this.dropOrgans(cut, -1, (l) => cut[cut.top].has(l));
  },
  // a cut decides which half an organ belongs to
  sideHost(p) { const o = p.org, c0 = p.body(o.def.bone).c0; for (const u of this.cuts) { if (u.grp !== group(o.def)) continue; const inA = u.a.has(o.host), inB = u.b.has(o.host); if (!inA && !inB || inA && inB) continue; const toB = c0.clone().sub(u.c).dot(u.dir) > 0; if (toB === inB) continue; const l = [...(toB ? u.b : u.a)].filter((x) => this.pieces.has(x)); if (l.length) o.host = l.sort((x, y) => this.pieces.get(y).vox.length - this.pieces.get(x).vox.length)[0]; } },
  // openings of this cut seen from a piece: rest-space direction leading out through it
  wayOut(u, label) { return u.a.has(label) === u.b.has(label) ? null : u.a.has(label) ? u.dir.clone() : u.dir.clone().negate(); },
  dropOrgans(u, lim, which) {
    let torn = false;
    for (const p of this.pieces.values()) {
      const o = p.org; if (!o?.in || o.fall !== undefined || group(o.def) !== u.grp || !which(o.host)) continue; const out = this.wayOut(u, o.host), hb = this.hostBody(o); if (!out || !hb) continue;
      const w = out.clone().applyQuaternion(hb.q), c0 = p.body(o.def.bone).c0, far = u.c.clone().sub(c0).dot(out); if (w.y > -lim || far < -.03) continue; // the opening must be underneath it
      o.fall = this.G.time + .12 + Math.max(0, far) * 2.2 + Math.random() * .18; o.way = { out, c: u.c.clone() };
      if (!torn && u.grp === 'torso' && (c0.y - 1.23) * (u.c.y - 1.23) < 0) { // the diaphragm tears open so the chest can empty too
        torn = true; const host = this.pieces.get(o.host), st = this.vox.carve((x, y, z) => (Math.hypot(x / .088, (y - 1.228) / .042, z / .052) - 1) * .042, new V3(0, 1.228, 0), .09, { label: o.host, owners: [0, 1, 2], bone: 0, boneShift: 1, blood: 235 }); if (st.n) { host.lost += st.n; host.check = true; }
      }
    }
  },
  organ(id) { let r = null; for (const p of this.pieces.values()) if (p.org?.def.id === id && (!r || p.vox.length > r.vox.length)) r = p; return r; },
  // 0..1: how much of an organ is intact and still connected to the living body
  organHealth(d) { const p = this.organ(d.id), o = p?.org; if (!o?.in) return 0; const hp = this.head(); if (!hp || o.host !== hp.label) return 0; return Math.max(0, Math.min(1, p.vox.length / d.total - Math.min(.9, p.lost / d.total))); },
  // look outward from the organ: which piece encloses it, and how much of the wall is missing
  probe(p) {
    const vb = this.vox, c = p.bodies[p.map[p.org.def.bone]].c0, q = new V3(), tally = new Map(), out = new V3(); let open = 0, solid = 0; const o = p.org, blast = this.lastHit?.blast && this.G.time - this.lastHit.t < .5, seal = blast ? [] : this.cuts.filter((u) => u.grp === group(o.def)).map((u) => this.wayOut(u, o.host)).filter(Boolean);
    for (const d of DIRS) {
      let hit = 0; for (let t = .006; t < .24; t += .006) { q.copy(c).addScaledVector(d, t); const i = vb.vox(q); if (i < 0) break; if (vb.sdf[i] < 0 && vb.label[i] && !isOrgan(vb.label[i])) { hit = vb.label[i]; break; } }
      if (hit) { tally.set(hit, (tally.get(hit) || 0) + 1); solid++; } else if (seal.some((s) => s.dot(d) > .2)) solid++; // the severed end is not a wound to spill from
      else { open++; out.add(d); }
    }
    let host = 0, n = 0; for (const [l, k] of tally) if (k > n && this.pieces.has(l)) { n = k; host = l; }
    return { open: open / DIRS.length, host, solid, out: out.lengthSq() > .01 ? out.normalize() : new V3(0, 0, 1) };
  },
  rehost() { for (const p of this.pieces.values()) if (p.org?.in) { const r = this.probe(p); if (r.host && r.solid >= 4) { p.org.host = r.host; this.sideHost(p); } } },
  hostBody(o) { const p = this.pieces.get(o.host); return p ? p.body(o.def.bone) : null; },
  // Let an organ go. kick is a rest-space direction out of the wound; a recent violent hit throws it, otherwise it just drops out.
  detach(p, kick, pulled) {
    const o = p.org; if (!o?.in) return; o.out = kick ? kick.clone().normalize() : null; o.in = false; o.age = 0; o.off = null; const b = p.body(o.def.bone), hb = this.hostBody(o), at = b.p.clone(); b.ghost = true; b.age = 0; this.opened = true; o.shot = false;
    const hit = this.lastHit, fresh = hit && this.G.time - hit.t < .5 && !pulled;
    const falls = o.fall !== undefined;
    if (hb) {
      if (!pulled) { hb.toWorld(b.c0, b.p); b.q.copy(hb.q); hb.velAt(b.p, b.v); } else b.p.copy(at); b.w.copy(hb.w).add(new V3(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)));
      const d = o.out ? o.out.clone().applyQuaternion(hb.q) : new V3();
      if (falls) { /* gravity does the rest */ } else if (fresh && hit.blast) { o.shot = true; const away = b.p.clone().sub(hit.p); if (away.lengthSq() < 1e-4) away.copy(d); b.v.addScaledVector(away.normalize().add(d).normalize(), rnd(3, 5.5)); b.v.y += rnd(.8, 2); b.w.add(new V3(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14))); }
      else if (fresh && hit.spd >= 2.5) { o.shot = true; b.v.addScaledVector(d, rnd(.8, 1.2) * (.5 + hit.spd * .5)).addScaledVector(hit.dir, .35); b.v.y += rnd(.3, 1); b.w.add(new V3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9))); }
    }
    this.lostOrgan(o); if (this.inOrg) this.wantRewire = true; else this.rewire(); this.G.audio.squish(o.shot ? 1 : .6); this.G.fx.spray(b.p, new V3(0, .2, 1), o.shot ? 40 : 14, o.shot ? 3.2 : 1.4);
    const host = this.pieces.get(o.host); if (host && o.main) this.bleed({ piece: host }, b.c0.clone(), .5, .12);
  },
  lostOrgan(o) { if (o.lost || !o.main) return; o.lost = true; this.G.stats.organs = (this.G.stats.organs || 0) + 1; this.G.callout(o.def.name.toUpperCase() + ' REMOVED', 350); },
  updateOrgans(dt, t) {
    this.orgT = (this.orgT || 0) - dt; const scan = this.orgDirty && this.orgT <= 0; if (scan) { this.orgDirty = false; this.orgT = .16; }
    let need = false; this.inOrg = true;
    this.liftT = (this.liftT || 0) - dt; if (this.liftT <= 0 && this.cuts.length) { // a severed half that gets hoisted up later empties as well
      this.liftT = .3; const up = new Set(); for (const c of this.chains) if (c.on) up.add(c.label); if (this.grab) up.add(this.grab.label); for (const b of this.binds) up.add(b.label);
      for (const u of this.cuts) if ([...up].some((l) => this.wayOut(u, l))) this.dropOrgans(u, .6, (l) => up.has(l));
    }
    for (const p of [...this.pieces.values()]) {
      const o = p.org; if (!o || !this.pieces.has(p.label)) continue; const b = p.body(o.def.bone);
      if (o.in && o.fall !== undefined) {
        const hb = this.hostBody(o); if (!hb) delete o.fall;
        else if (t >= o.fall) { this.detach(p, o.way.out, false); o.shot = false; o.free = true; hb.velAt(b.p, b.v); b.v.addScaledVector(new V3(0, -1, 0), .4); need = true; }
      }
      if (o.in && o.fall === undefined && scan) { const r = this.probe(p); o.open = r.open; if (r.host && r.solid >= 5) { const was = o.host; o.host = r.host; this.sideHost(p); if (o.host !== was) need = true; } if (!r.host || r.solid < 5 || !this.hostBody(o) || r.open > (o.def.spill + (o.main ? 0 : -.06)) * (this.lastHit && this.G.time - this.lastHit.t < .4 && this.lastHit.spd >= 4 ? .6 : 1)) { this.detach(p, r.out); } }
      if (o.in) { const hb = this.hostBody(o); if (!hb) { this.orgDirty = true; continue; } hb.toWorld(b.c0, b.p); b.q.copy(hb.q); hb.velAt(b.p, b.v); b.w.copy(hb.w);
        const g = this.grab?.label === p.label ? this.grab : this.binds.find((x) => x.label === p.label); // held: it gives a little, then comes away
        const want = g ? g.spring.target.clone().sub(hb.toWorld(g.rest, new V3())) : null, L = want ? want.length() : 0; o.off ||= new V3(); o.off.lerp(want ? want.clone().multiplyScalar(Math.min(1, .045 / (L || 1))) : new V3(), Math.min(1, dt * 14)); b.p.add(o.off);
        if (L > .12) { this.detach(p, hb.dirToRest(want.normalize(), new V3()), true); this.hurt(.5); this.vital(); } else if (L > .04 && Math.random() < dt * 14) { this.G.fx.drip(b.p); this.hurt(.03); } continue; }
      o.age += dt;
      const held = this.grab?.label === p.label || this.binds.some((x) => x.label === p.label), hp0 = this.pieces.get(o.host);
      if (o.free && b.ghost) { // dropping down through the cavity and out of the severed end
        const hb = this.hostBody(o); if (hb && o.age < .7) { const c = hb.toWorld(o.way.c, new V3()); b.v.x += ((c.x - b.p.x) * 4 - (b.v.x - hb.v.x)) * Math.min(1, dt * 8); b.v.z += ((c.z - b.p.z) * 4 - (b.v.z - hb.v.z)) * Math.min(1, dt * 8); }
        if (o.age > 1.1) b.ghost = o.free = false;
      } else if (hp0 && b.ghost) {
        const hb = this.hostBody(o);
        if (hb && o.out && !o.shot && o.age < .3 && !held) { const d = o.out.clone().applyQuaternion(hb.q), c = hb.toWorld(b.c0, new V3()).addScaledVector(d, .2 * Math.min(1, o.age / .26)); b.v.copy(c.sub(b.p)).multiplyScalar(Math.min(14, 1 / Math.max(dt, .004))).clampLength(0, 1.6); }
        else if (o.age > .28 && !held) { // slide over the outside of the torso instead of sinking back through it
          let best = null, bd = 9; for (const h of hp0.bodies) if (h && h.bone <= 4) { const d = h.p.distanceTo(b.p) / (h.rad + .05); if (d < bd) { bd = d; best = h; } }
          if (best && bd < 1.3) { const vb = this.vox, r = best.toRest(b.p, new V3()), R = b.spheres[0].r, s = vb.at(r.x, r.y, r.z, vb.orig) / 2000; if (s < R) { const h = .012, f = (x, y, z) => vb.at(x, y, z, vb.orig), g = new V3(f(r.x + h, r.y, r.z) - f(r.x - h, r.y, r.z), f(r.x, r.y + h, r.z) - f(r.x, r.y - h, r.z), f(r.x, r.y, r.z + h) - f(r.x, r.y, r.z - h)); if (s < -.03 || g.lengthSq() < 1e-3) g.copy(o.out || new V3(0, 0, 1)); g.normalize().applyQuaternion(best.q); const k = Math.min(.012, R - s); b.p.addScaledVector(g, k); const vn = b.v.dot(g); if (vn < 0) b.v.addScaledVector(g, -vn); b.v.multiplyScalar(.97); } }
        }
      }
      if (b.ghost && !o.free && o.age > .2) { let clear = true; const hp = this.pieces.get(o.host); if (hp) for (const h of hp.bodies) if (h && h.bone <= 4 && h.p.distanceTo(b.p) < .27) { clear = false; break; } if (clear || !hp) b.ghost = false; }
      if (Math.random() < dt * 5 * Math.max(0, 1 - o.age / 14)) this.G.fx.drip(b.p);
    }
    this.inOrg = false; if (this.wantRewire) { this.wantRewire = false; this.rewire(); }
    if (need) this.vital();
    // consequences for the living
    if (this.alive) {
      const H = this.oh ||= {}; this.ohT = (this.ohT || 0) - dt; if (this.ohT <= 0) { this.ohT = .25; for (const d of ORGANS) H[d.id] = this.organHealth(d); if (H.heart < .45) this.vital(); }
      let drain = 0; for (const d of ORGANS) drain += d.bleed * (1 - (H[d.id] ?? 1)) * .5; this.blood = Math.max(0, this.blood - drain * dt); this.G.stats.blood += drain * dt;
      const air = Math.max(0, ((H.lungL ?? 1) + (H.lungR ?? 1)) / 2) * (H.trachea > .3 ? 1 : .12); this.air = Math.max(0, Math.min(1, this.air + dt * (air > .45 ? .12 : -(.45 - air) * .2))); if (this.air <= 0) this.kill('SUFFOCATED');
    } else if ((this.ohT = (this.ohT || 0) - dt) <= 0) { this.ohT = .25; for (const d of ORGANS) this.oh[d.id] = this.organHealth(d); }
    for (const p of this.pieces.values()) if (p.org) { const vis = this.opened || !p.org.in; if (p.org.vis !== vis) { p.org.vis = vis; for (const m of p.meshes.values()) m.visible = vis; } }
  },
  // heartbeat and breathing
  organPulse(p, t) {
    const o = p.org, id = o.def.id; if (!o.in && !(id === 'heart' && o.age < 6)) return 1; if (!this.alive && !(t - this.deathT < 5 && id === 'heart')) return 1;
    if (id === 'heart') { const x = (t * (1.1 + this.pain * 1.4)) % 1; return 1 + .07 * Math.exp(-((x - .12) ** 2) * 260) + .05 * Math.exp(-((x - .34) ** 2) * 260); }
    if (id === 'lungL' || id === 'lungR') return 1 + .028 * Math.sin(t * (1.5 + this.pain * 3)); if (id === 'gut') return 1 + .006 * Math.sin(t * 1.7); return 1;
  },
};

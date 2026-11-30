import * as THREE from 'three';
import { ROOM } from './physics.js';
const V3 = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new V3(), t1 = new V3(), t2 = new V3(), UP = new V3(0, 1, 0), C = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const GIBCOL = [[.34, .02, .02], [.8, .7, .52], [.55, .16, .16], [.32, .01, .03], [.22, .03, .02], [.62, .28, .24], [.7, .42, .4], [.5, .26, .18], [.26, .05, .04], [.22, .03, .07], [.55, .36, .2], [.16, .24, .05], [.42, .22, .19], [.55, .34, .26], [.6, .42, .38]];

class Sprites {
  constructor(scene, n, add) {
    this.n = n; this.i = 0; this.L = new Float32Array(n); this.M = new Float32Array(n); this.v = new Float32Array(n * 3); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n); this.base = new Float32Array(n * 5); this.g = new Float32Array(n);
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.s, 1));
    const m = this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { h: { value: 900 }, t: { value: 0 } }, vertexShader: 'attribute vec4 col;attribute float sz;varying vec4 c;varying float r;uniform float h;void main(){c=col;r=fract(position.x*17.3+float(gl_VertexID)*.37)*6.28;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=sz*h/max(.1,-p.z);}',
      fragmentShader: 'varying vec4 c;varying float r;uniform float t;float h2(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}void main(){vec2 u=gl_PointCoord*2.-1.;float d=length(u);float n=n2(u*2.5+r)+.5*n2(u*5.+r*2.);float a=smoothstep(1.,.1,d+(n-.75)*.6);gl_FragColor=vec4(c.rgb,c.a*a);}' });
    const o = this.obj = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = add ? 6 : 5; scene.add(o);
  }
  add(p, v, size, life, r, g, b, a, grav = 0, grow = 1) { const i = this.i; this.i = (i + 1) % this.n; this.p.set([p.x, p.y, p.z], i * 3); this.v.set([v.x, v.y, v.z], i * 3); this.L[i] = this.M[i] = life; this.base.set([r, g, b, a, size], i * 5); this.g[i] = grav; this.grow = grow; }
  update(dt) {
    const { p, v, L, M, c, s, base: B } = this;
    for (let i = 0; i < this.n; i++) { if (L[i] <= 0) { c[i * 4 + 3] = 0; s[i] = 0; continue; } L[i] -= dt; const k = Math.max(0, L[i] / M[i]), j = i * 3, e = i * 5; v[j + 1] -= this.g[i] * dt; p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt; if (p[j + 1] < .01 && this.g[i] > 0) { p[j + 1] = .01; v[j + 1] *= -.4; } const dr = Math.exp(-dt * 1.2); v[j] *= dr; v[j + 2] *= dr; c[i * 4] = B[e] * (.4 + .6 * k); c[i * 4 + 1] = B[e + 1] * (this.hot ? k : 1); c[i * 4 + 2] = B[e + 2]; c[i * 4 + 3] = B[e + 3] * Math.min(1, k * 2.2) * Math.min(1, (1 - k) * 9 + .15); s[i] = B[e + 4] * (this.g[i] > 0 ? k : this.hot ? .5 + .6 * Math.sin(k * 3.1) : 1 + (1 - k) * 2); }
    for (const a of ['position', 'col', 'sz']) this.geo.attributes[a].needsUpdate = true;
  }
}

export class FX {
  constructor(scene, splats) {
    this.scene = scene; this.sp = splats; const wet = new THREE.MeshPhysicalMaterial({ color: 0x4a0304, roughness: .3, clearcoat: .35, clearcoatRoughness: .2, specularColor: 0xff6050 });
    this.N = 2400; this.di = 0; this.d = Array.from({ length: this.N }, () => ({ l: 0, p: new V3(), v: new V3(), s: 0 })); this.dm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), wet, this.N); this.dm.frustumCulled = false; scene.add(this.dm);
    const gg = new THREE.IcosahedronGeometry(1, 2), P = gg.attributes.position; for (let i = 0; i < P.count; i++) { t1.fromBufferAttribute(P, i); const k = .7 + .45 * Math.abs(Math.sin(t1.x * 3.1 + 1) * Math.cos(t1.y * 4.3) + Math.sin(t1.z * 5.2) * .5); P.setXYZ(i, t1.x * k, t1.y * k * .75, t1.z * k * 1.15); } gg.computeVertexNormals();
    const gm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .3, clearcoat: 1, clearcoatRoughness: .15 });
    this.GN = 520; this.gi = 0; this.g = Array.from({ length: this.GN }, () => ({ l: 0, p: new V3(), v: new V3(), q: new THREE.Quaternion(), w: new V3(), s: new V3(), rest: 0 })); this.gm = new THREE.InstancedMesh(gg, gm, this.GN); this.gm.frustumCulled = false; this.gm.castShadow = true; scene.add(this.gm); for (let i = 0; i < this.GN; i++) { this.gm.setColorAt(i, C.setRGB(.4, 0, 0)); this.gm.setMatrixAt(i, ZERO); } for (let i = 0; i < this.N; i++) this.dm.setMatrixAt(i, ZERO);
    this.smk = new Sprites(scene, 380, false); this.fire = new Sprites(scene, 900, true); this.fire.hot = true;
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight(0xffaa55, 0, 6, 1.8); scene.add(l); return l; }); this.li = 0; this.hide = [];
    this.arcs = []; this.arcMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 5, 12), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); this.misc = [];
    this.lens = [];
  }
  drop(p, v, s) { const d = this.d[this.di]; this.di = (this.di + 1) % this.N; d.l = 4; d.p.copy(p); d.v.copy(v); d.s = s; }
  drip(p) { this.drop(p, t2.set(rnd(-.05, .05), -.1, rnd(-.05, .05)), rnd(.002, .004)); }
  spray(p, dir, n, spd) {
    const d = new V3().copy(dir).normalize(); for (let i = 0; i < n; i++) { const k = Math.pow(Math.random(), 1.6) * spd * 1.6; t2.set(rnd(-1, 1), rnd(-.7, 1), rnd(-1, 1)).multiplyScalar(.55).add(d).multiplyScalar(k); this.drop(p, t2, rnd(.002, .0042) + Math.pow(Math.random(), 4) * .012); }
    if (n > 10) for (let i = 0; i < 3; i++) this.smk.add(p, t2.set(rnd(-.3, .3), rnd(-.2, .3), rnd(-.3, .3)).addScaledVector(d, .5), rnd(.05, .12), rnd(.25, .5), .2, .01, .01, .3);
    if (n > 25) { const cam = this.camera; if (cam && cam.position.distanceTo(p) < 2.6 && this.onLens) this.onLens(Math.min(1, n / 60)); }
  }
  gib(p, v, s, col) { const g = this.g[this.gi], i = this.gi; this.gi = (this.gi + 1) % this.GN; g.l = 1; g.rest = 0; g.p.copy(p); g.v.copy(v); g.q.setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6))); g.w.set(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)); g.s.copy(s); this.gm.setColorAt(i, C.setRGB(...col)); this.gm.instanceColor.needsUpdate = true; return g; }
  gibs(p, dir, n, mats, spd) {
    if (this.ice) n = Math.min(26, n + 6); const tot = mats.reduce((a, b) => a + b, 0) || 1, d = new V3().copy(dir); if (d.lengthSq() > 0) d.normalize();
    for (let i = 0; i < n; i++) { let r = Math.random() * tot, m = 0; while (m < mats.length - 1 && (r -= mats[m]) > 0) m++; const s = rnd(.005, .011) + Math.pow(Math.random(), 4) * .016, bone = m === 1, c = GIBCOL[m], k = rnd(.6, 1.1); t2.set(rnd(-1, 1), rnd(-.4, 1.1), rnd(-1, 1)).multiplyScalar(.7).add(d).multiplyScalar(spd * rnd(.2, .9)); this.gib(t1.copy(p).add(S.set(rnd(-.02, .02), rnd(-.02, .02), rnd(-.02, .02))), t2, new V3(bone ? s * .4 : s, bone ? s * .35 : s * rnd(.4, 1), bone ? s * 1.5 : s * rnd(.8, 1.6)), this.ice ? [c[0] * .5 + .3, c[1] * .5 + .38, c[2] * .5 + .46] : [c[0] * k, c[1] * k, c[2] * k]); }
  }
  eyeball(p) { this.gib(p, t2.set(rnd(-.6, .6), 1, rnd(.6, 1.6)), new V3(.015, .018, .013), [.85, .8, .72]); }
  teeth(p) { for (let i = 0; i < 8; i++) this.gib(p, t2.set(rnd(-.8, .8), rnd(0, 1.2), rnd(.4, 1.6)), new V3(.0032, .0045, .0028), [.85, .78, .6]); }
  smoke(p, s, hex, a) { C.setHex(hex); this.smk.add(p, t2.set(rnd(-.05, .05), rnd(.1, .3), rnd(-.05, .05)), s, rnd(.6, 1.3), C.r, C.g, C.b, a); }
  flame(p, v, s, l) { this.fire.add(p, v, s, l * rnd(.6, 1.1), .95, rnd(.26, .4), .04, .34); }
  sparks(p, dir, n, spd = 3, c = [4, 2.2, .7]) { for (let i = 0; i < n; i++) this.fire.add(p, t2.set(rnd(-1, 1), rnd(-.5, 1), rnd(-1, 1)).multiplyScalar(.6).add(dir).multiplyScalar(spd * Math.random()), rnd(.007, .018), rnd(.15, .6), ...c, 1, 6); }
  flash(p, hex, k, fade = 16) { const l = this.lights[this.li]; this.li = 1 - this.li; l.position.copy(p); l.color.setHex(hex); l.intensity = k; l.userData.f = fade; }
  boom(p) { for (let i = 0; i < 120; i++) this.fire.add(p, t2.set(rnd(-1, 1), rnd(-.6, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(.4, 3.4)), rnd(.1, .4), rnd(.2, .5), 1.1, .42, .08, .35); for (let i = 0; i < 40; i++) this.smk.add(p, t2.set(rnd(-1, 1), rnd(0, 1.4), rnd(-1, 1)), rnd(.2, .5), rnd(.8, 2.4), .06, .05, .045, .5); this.sparks(p, UP, 60, 7); this.flash(p, 0xffa050, 34, 7); }
  arc(a, b, n = 10, j = .07, w = .005) { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, k = Math.sin(t * Math.PI) * j; pts.push(new V3().lerpVectors(a, b, t).add(t1.set(rnd(-k, k), rnd(-k, k), rnd(-k, k)))); } this.beam(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .05), n * 2, w, 5), this.arcMat, .05); }
  beam(geo, mat, life) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 7; this.scene.add(m); this.arcs.push({ m, l: life }); this.hide.push(m); }
  tracer(a, b, hex = 0xffc070, w = .003, life = .04) { this.tm ||= {}; const mt = this.tm[hex] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); this.beam(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, w, 5), mt, life); }
  clear() { for (const d of this.d) d.l = 0; this.g.forEach((g, i) => { g.l = 0; this.gm.setMatrixAt(i, ZERO); }); this.gm.instanceMatrix.needsUpdate = true; }
  hitRoom(p, v) { let k = null; if (p.y <= .002) { k = 'f'; p.y = 0; } else if (p.z <= ROOM.z0) k = 'b'; else if (p.x <= ROOM.x0) k = 'l'; else if (p.x >= ROOM.x1) k = 'r'; else if (p.z >= ROOM.z1 || p.y > ROOM.y1) k = 'x'; return k; }
  update(dt) {
    let hi = 0;
    for (let i = 0; i < this.N; i++) {
      const d = this.d[i]; if (d.l <= 0) { if (d.on) { this.dm.setMatrixAt(i, ZERO); d.on = 0; } continue; } d.on = 1; d.l -= dt; d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt); const sp = d.v.length(), k = this.hitRoom(d.p);
      if (k || d.l <= 0) { d.l = 0; if (k && k !== 'x') { const big = d.s * (12 + Math.random() * 16) * (1 + Math.min(1.5, sp * .12)); this.sp.add(k, d.p, big, rnd(.3, .62)); if (k === 'f' && d.s > .005 && sp > 2 && Math.random() < .5) this.drop(d.p.clone().setY(.01), t2.set(rnd(-.7, .7), rnd(.4, 1), rnd(-.7, .7)), d.s * .4); } continue; }
      t1.copy(d.v).multiplyScalar(1 / (sp || 1)); Q.setFromUnitVectors(UP, t1); const st = 1 + Math.min(4.5, sp * .5); S.set(d.s / Math.sqrt(st), d.s * st, d.s / Math.sqrt(st)); this.dm.setMatrixAt(i, M.compose(d.p, Q, S)); hi = i;
    }
    this.dm.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.GN; i++) {
      const g = this.g[i]; if (!g.l || g.rest) continue; g.v.y -= 9.8 * dt; g.p.addScaledVector(g.v, dt); t1.copy(g.w).multiplyScalar(dt); Q.set(t1.x * .5, t1.y * .5, t1.z * .5, 1).normalize(); g.q.premultiply(Q).normalize(); const r = Math.max(.004, g.s.x * .6);
      if (Math.random() < dt * 14) this.drop(g.p, t2.copy(g.v).multiplyScalar(.4), rnd(.0015, .0035));
      if (g.p.y < r) { g.p.y = r; const sp = -g.v.y; if (sp > .8) this.sp.add('f', g.p, rnd(.05, .14), .55); g.v.y = sp > 1 ? sp * .25 : 0; g.v.x *= .55; g.v.z *= .55; g.w.multiplyScalar(.45); if (sp < .6 && Math.hypot(g.v.x, g.v.z) < .12) g.rest = 1; }
      for (const [ax, lo, hi2, a, b] of [['x', ROOM.x0, ROOM.x1, 'l', 'r'], ['z', ROOM.z0, ROOM.z1, 'b', null]]) { if (g.p[ax] < lo + r) { g.p[ax] = lo + r; this.sp.add(a, g.p, rnd(.1, .24), .6); g.v.multiplyScalar(.25); g.v[ax] = Math.abs(g.v[ax]) * .3; } else if (g.p[ax] > hi2 - r) { g.p[ax] = hi2 - r; if (b) this.sp.add(b, g.p, rnd(.1, .24), .6); g.v.multiplyScalar(.25); g.v[ax] = -Math.abs(g.v[ax]) * .3; } }
      this.gm.setMatrixAt(i, M.compose(g.p, g.q, g.s));
    }
    this.gm.instanceMatrix.needsUpdate = true; this.smk.update(dt); this.fire.update(dt);
    for (const l of this.lights) l.intensity *= Math.exp(-dt * (l.userData.f || 16));
    for (const a of this.arcs) { a.l -= dt; if (a.l <= 0) { this.scene.remove(a.m); a.m.geometry.dispose(); this.hide.splice(this.hide.indexOf(a.m), 1); } } this.arcs = this.arcs.filter((a) => a.l > 0);
  }
}

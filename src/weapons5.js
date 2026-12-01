// Paint brushes. They colour the body and hurt nothing. Colour and size come from G.brush (set by the palette).
import * as THREE from 'three';
import { mk } from './weapons.js';
const V3 = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a), HP = Math.PI / 2, Z = new V3(0, 0, 1);
// wet tips take the chosen colour
export const wetM = new THREE.MeshPhysicalMaterial({ color: 0xc81e1e, roughness: .3, clearcoat: .8, clearcoatRoughness: .2 });
const wet = (o) => { o.material = wetM; return o; }, tmp = new V3();
const radius = (W, w = W.cur) => PAINT[w].r * W.G.brush.size, rgb = (W) => W.G.brush.rgb;
const splash = (W, p, n, k) => { const [r, g, b] = rgb(W).map((v) => Math.pow(v / 255, 2.2)); for (let i = 0; i < k; i++) W.G.fx.gib(p.clone(), n.clone().multiplyScalar(rnd(.3, 1.4)).add(new V3(rnd(-.8, .8), rnd(-.2, .9), rnd(-.8, .8))), new V3(.003, .003, .003), [r, g, b]).paint = 1; };
// follow the pointer from the last frame to this one, staying on the surface
function drag(W, h, ray, S, f) {
  const { G } = W, L = S.ray; if (!h) { S.ray = null; S.h = null; return; } const o = ray.origin, gap = S.h ? S.h.point.distanceTo(h.point) : 0, n = L ? Math.min(24, Math.max(1, Math.ceil(gap / Math.max(.004, radius(W) * .6)))) : 1; let prev = S.h;
  for (let i = 1; i <= n; i++) { const k = i === n ? h : G.ch.pick(o, L.clone().lerp(ray.direction, i / n).normalize()); if (!k) { prev = null; continue; } const near = prev && prev.piece === k.piece && prev.rest.distanceTo(k.rest) < Math.max(.05, radius(W) * 2.5); f(near ? prev : k, k); prev = k; } S.ray = ray.direction.clone(); S.h = h;
}
// inflated skin: paint where the skin was, which is where it is drawn from
const at = (vb, k) => { const d = vb.at(k.rest.x, k.rest.y, k.rest.z, vb.orig) / 2000; return d > .002 && !k.piece.org ? k.rest.clone().addScaledVector(k.rn, -d) : k.rest; };
const dab = (W, a, b, o) => W.G.paint.stroke(W.G.ch.vox, at(W.G.ch.vox, a), at(W.G.ch.vox, b), { col: rgb(W), n: b.rn, r: radius(W), ...o });
const rub = (W, S) => { if (W.G.time - (S.snd || -1) > .16) { S.snd = W.G.time; W.G.audio.noise(.16, 1500 + Math.random() * 600, .8, .05, 'bandpass', 900, .05); } };
const strokes = (extra) => ({ press(W, h, ray, S) { S.ray = S.h = null; }, hold(W, h, ray, dt, S) { drag(W, h, ray, S, (a, b) => { dab(W, a, b, extra ? extra(W, b) : {}); rub(W, S); }); }, up(W, S) { S.ray = S.h = null; } });
// a round brush with a ferrule; tip at the origin, handle along +y
const brush = (r, len, tip) => (g) => { wet(mk.C(g, r, r * .25, tip, 'red', 0, tip / 2, 0, 0, 0, 0, 14)); mk.C(g, r * .85, r * 1.05, .03, 'steel', 0, tip + .015, 0); mk.C(g, r * .4, r * .95, len, 'wood', 0, tip + .03 + len / 2, 0); };
// hold the tool so its tip sits on the skin and the handle comes back toward the player
const tipPose = (W, m, tgt) => { const cam = W.G.camera, d = new V3(.55, .5, .67).applyQuaternion(cam.quaternion), q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()); m.position.copy(tgt); m.quaternion.slerp(q, .4); m.scale.setScalar(Math.max(.75, Math.min(1.6, Math.sqrt(W.G.brush.size)))); return true; };
const across = (W, k, half) => { const r = new V3(1, 0, 0).applyQuaternion(W.G.camera.quaternion), v = k.body.dirToRest(W.G.shift ? r.set(0, 1, 0).applyQuaternion(W.G.camera.quaternion) : r, new V3()); v.addScaledVector(k.rn, -v.dot(k.rn)).normalize(); return v.multiplyScalar(half); };

export const PAINT = {
  liner: { name: 'Fine Liner', tip: 'Thin lines and details', r: .0035, paint: 1, model: brush(.0045, .15, .02), pose: tipPose, ...strokes() },
  small: { name: 'Small Brush', tip: 'Lettering and edges', r: .008, paint: 1, model: brush(.009, .16, .03), pose: tipPose, ...strokes() },
  medium: { name: 'Medium Brush', tip: 'An even round stroke', r: .016, paint: 1, model: brush(.015, .16, .04), pose: tipPose, ...strokes() },
  large: { name: 'Large Brush', tip: 'Fills big areas quickly', r: .03, paint: 1, model: brush(.026, .17, .055), pose: tipPose, ...strokes() },
  flat: { name: 'Flat Brush', tip: 'A wide, thin edge · Shift: turn it upright', r: .0045, paint: 1, bar: .022, pose: tipPose, model(g) { wet(mk.B(g, .05, .035, .008, 'red', 0, .018, 0)); mk.B(g, .052, .03, .012, 'steel', 0, .05, 0); mk.C(g, .006, .01, .14, 'wood', 0, .135, 0); }, ...strokes((W, k) => ({ w: across(W, k, .022 * W.G.brush.size) })) },
  roller: { name: 'Paint Roller', tip: 'Covers a whole limb in a few passes · Shift: turn it upright', r: .016, paint: 1, bar: .055, pose: tipPose, model(g) { wet(mk.C(g, .02, .02, .12, 'red', 0, .02, 0, 0, 0, HP)); mk.C(g, .004, .004, .06, 'steel', .065, .05, 0); mk.C(g, .004, .004, .07, 'steel', .03, .08, 0, 0, 0, HP); mk.C(g, .011, .014, .12, 'black', 0, .14, 0); }, ...strokes((W, k) => ({ w: across(W, k, .055 * W.G.brush.size), grain: .03 })) },
  spraycan: { name: 'Spray Can', tip: 'Soft edges that build up. Good for shading', r: .05, paint: 1, gun: 1, muz: [.05, .04], model(g) { wet(mk.C(g, .033, .033, .13, 'red', 0, -.02, 0)); mk.C(g, .026, .033, .015, 'steel', 0, .052, 0); mk.C(g, .011, .011, .02, 'black', 0, .07, 0); mk.T(g, .033, .003, 'steel', 0, -.083, 0, HP); },
    press(W, h, ray, S) { S.ray = S.h = null; }, hold(W, h, ray, dt, S) { const { G } = W; G.audio.loop('spray', true, 3); const m = W.muzzle(), d = G.cursor.clone().sub(m), [r, g, b] = rgb(W).map((v) => Math.pow(v / 255, 2.2)); for (let i = 0; i < 2; i++) G.fx.smk.add(m, d.clone().multiplyScalar(2.6).add(new V3(rnd(-.2, .2), rnd(-.2, .2), rnd(-.2, .2))), rnd(.02, .045), .36, r, g, b, .22); S.t = (S.t || 0) + dt; if (S.t < .025) return; S.t = 0; if (!h) return; dab(W, h, h, { soft: 1.5, flow: .2, grain: .25 }); }, up(W, S) { S.t = 0; } },
  splatter: { name: 'Splatter Brush', tip: 'Click to flick paint across the body', r: .009, paint: 1, cd: .12, model: brush(.022, .16, .05), pose(W, m, tgt, h, dt, S) { S.k = Math.max(0, (S.k || 0) - dt * 5); const c = W.G.camera; m.position.copy(tgt).lerp(c.position, .25).add(new V3(.12, -.08, 0).applyQuaternion(c.quaternion)); m.quaternion.copy(c.quaternion); m.rotateX(-2.2 + S.k * 1.1); return true; },
    press(W, h, ray, S) { const { G } = W, R = radius(W); S.k = 1; G.audio.whoosh(); for (let i = 0; i < 26; i++) { const s = Math.pow(Math.random(), .8) * .06 * (.6 + .4 * G.brush.size), a = Math.random() * 6.283, d = ray.direction.clone().add(tmp.set(Math.cos(a) * s, Math.sin(a) * s, 0).applyQuaternion(G.camera.quaternion)).normalize(), k = G.ch.pick(ray.origin, d); if (!k) continue; const r = R * (.15 + Math.pow(Math.random(), 3) * 1.5); let e = k; if (Math.random() < .3) e = G.ch.pick(ray.origin, d.clone().add(tmp.set(Math.cos(a) * .012, Math.sin(a) * .012, 0).applyQuaternion(G.camera.quaternion)).normalize()) || k; if (e.piece !== k.piece || e.rest.distanceTo(k.rest) > .08) e = k; dab(W, k, e, { r: Math.max(.003, r) }); } if (h) { splash(W, h.point, h.normal, 5); G.audio.noise(.1, 900, 2, .2, 'bandpass', 350, .01); } } },
  rag: { name: 'Turpentine Rag', tip: 'Wipes paint off', r: .028, paint: 1, model(g) { for (const [x, y, z, s] of [[0, .02, 0, .035], [.025, .03, .01, .026], [-.022, .032, 0, .028], [0, .05, -.01, .03]]) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), mk.MT.paper); o.position.set(x, y, z); o.scale.y = .7; o.material = ragM; g.add(o); } }, pose: tipPose, ...strokes(() => ({ erase: 1 })) },
};
const ragM = new THREE.MeshStandardMaterial({ color: 0xa89f8c, roughness: .95, flatShading: true });
// ring on the skin showing how much the brush covers
export function brushRing(W, h) {
  const b = PAINT[W.cur]; let o = W.ring; if (o) o.visible = false; if (!b || !h || W.G.paused) return; if (!o) { o = W.ring = new THREE.Group(); for (const [c, r] of [[0x000000, .045], [0xffffff, .022]]) { const k = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .85, depthTest: false, depthWrite: false })); k.renderOrder = 8 + (c ? 1 : 0); k.userData.r = r; o.add(k); } W.G.scene.add(o); W.G.fx.hide.push(o); }
  const r = b.r * W.G.brush.size, w = (b.bar || 0) * W.G.brush.size, key = r + '/' + w; if (o.userData.key !== key) { o.userData.key = key; const p = []; for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832; p.push(new V3(Math.cos(a) * r + Math.sign(Math.cos(a)) * w, Math.sin(a) * r, 0)); } const c = new THREE.CatmullRomCurve3(p, true, 'catmullrom', .1); for (const k of o.children) { k.geometry.dispose(); k.geometry = new THREE.TubeGeometry(c, 96, k.userData.r * .035 + .0004, 5, true); } }
  o.visible = true; o.position.copy(h.point).addScaledVector(h.normal, .004); if (w) { const x = across(W, h, 1).applyQuaternion(h.body.q), y = h.normal.clone().cross(x); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, h.normal)); } else o.quaternion.setFromUnitVectors(Z, h.normal);
}

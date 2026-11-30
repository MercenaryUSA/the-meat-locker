// Volumetric body: a signed distance field in rest space that can be carved, split and re-meshed.
import * as THREE from 'three';
import { ORGANS, CAVITY, BASE } from './organs.js';

export const V = 0.006, NX = 304, NY = 330, NZ = 70;
export const OX = -NX * V / 2, OY = -0.03, OZ = -0.185;
const SY = NX, SZ = NX * NY, N = NX * NY * NZ;
export const CH = 24, CX = Math.ceil(NX / CH), CY = Math.ceil(NY / CH), CZ = Math.ceil(NZ / CH);
const CAP = 0.04;
const idx = (x, y, z) => x + SY * y + SZ * z;

export const MAT = { FLESH: 0, BONE: 1, LUNG: 2, HEART: 3, LIVER: 4, GUTS: 5, BRAIN: 6, STOMACH: 7 };
export const NM = 15;
const MATCOL = [[0.42, 0.035, 0.03], [0.86, 0.78, 0.62], [0.62, 0.22, 0.22], [0.4, 0.02, 0.04], [0.28, 0.05, 0.035], [0.72, 0.38, 0.33], [0.78, 0.5, 0.48], [0.62, 0.33, 0.24], [0.33, 0.07, 0.055], [0.26, 0.04, 0.085], [0.68, 0.46, 0.26], [0.2, 0.3, 0.07], [0.5, 0.29, 0.25], [0.66, 0.44, 0.34], [0.72, 0.52, 0.48]];

// [name, parent, segment a, segment b, radius]
export const BONES = [
  ['pelvis', -1, [-.06, .97, 0], [.06, .97, 0], .13],
  ['abdomen', 0, [0, 1.09, 0], [0, 1.19, 0], .13],
  ['chest', 1, [-.1, 1.36, 0], [.1, 1.36, 0], .16],
  ['neck', 2, [0, 1.49, -.015], [0, 1.57, -.01], .06],
  ['head', 3, [0, 1.64, 0], [0, 1.73, 0], .1],
  ['arm', 2, [.185, 1.44, 0], [.436, 1.585, 0], .055],
  ['forearm', 5, [.436, 1.585, 0], [.661, 1.715, 0], .045],
  ['hand', 6, [.661, 1.715, 0], [.80, 1.795, 0], .05],
  ['arm', 2, [-.185, 1.44, 0], [-.436, 1.585, 0], .055],
  ['forearm', 8, [-.436, 1.585, 0], [-.661, 1.715, 0], .045],
  ['hand', 9, [-.661, 1.715, 0], [-.80, 1.795, 0], .05],
  ['thigh', 0, [.095, .92, 0], [.115, .52, .01], .085],
  ['shin', 11, [.115, .52, .01], [.125, .1, -.02], .06],
  ['foot', 12, [.125, .085, -.025], [.135, .03, .12], .05],
  ['thigh', 0, [-.095, .92, 0], [-.115, .52, .01], .085],
  ['shin', 14, [-.115, .52, .01], [-.125, .1, -.02], .06],
  ['foot', 15, [-.125, .085, -.025], [-.135, .03, .12], .05],
].map(([name, parent, a, b, r], id) => ({ id, name, parent, a: new THREE.Vector3(...a), b: new THREE.Vector3(...b), r, dir: new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize() }));
export const NB = BONES.length;
export const JAW = NB;
export const JAW_HINGE = new THREE.Vector3(0, 1.64, .005);
export const ADJ = BONES.map((b) => [b.id, ...(b.parent >= 0 ? [b.parent] : []), ...BONES.filter((c) => c.parent === b.id).map((c) => c.id)]);
export const JOINTS = [
  { b: 1, p: [0, 1.04, -.01], type: 'ball', swing: .35, twist: .3, k: 1 },
  { b: 2, p: [0, 1.22, -.01], type: 'ball', swing: .35, twist: .3, k: 1 },
  { b: 3, p: [0, 1.48, -.02], type: 'ball', swing: .5, twist: .5, k: 1.6 },
  { b: 4, p: [0, 1.59, -.015], type: 'ball', swing: .5, twist: .6, k: 1.6 },
  ...[1, -1].flatMap((s) => {
    const o = s > 0 ? 0 : 3;
    return [
      { b: 5 + o, p: [s * .185, 1.44, 0], type: 'ball', swing: 2.1, twist: .8, k: .5 },
      { b: 6 + o, p: [s * .436, 1.585, 0], type: 'hinge', axis: [.5, -s * .866, 0], min: -.1, max: 2.3, k: .4 },
      { b: 7 + o, p: [s * .661, 1.715, 0], type: 'ball', swing: .9, twist: .4, k: .2 },
      { b: 11 + o, p: [s * .095, .92, 0], type: 'ball', swing: 1.1, twist: .4, k: .7 },
      { b: 12 + o, p: [s * .115, .52, .01], type: 'hinge', axis: [1, 0, 0], min: -.05, max: 2.3, k: .5 },
      { b: 13 + o, p: [s * .125, .09, -.02], type: 'ball', swing: .6, twist: .25, k: .25 },
    ];
  }),
].map((j) => ({ ...j, a: BONES[j.b].parent, p: new THREE.Vector3(...j.p), axis: j.axis && new THREE.Vector3(...j.axis).normalize() }));

const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0); return Math.min(a, b) - (h * h) / (k * 4); };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function prims(mature, sex) {
  const F = sex === 'f', v = (m, f) => (F ? f : m);
  const P = [], B = [];
  const cap = (b, a, c, ra, rb, k = .02) => P.push({ b, a, c, ra, rb, k });
  const ell = (b, c, r, k = .02, o = {}) => P.push({ b, e: c, r, k, ...o });
  const m2 = (s, p) => [p[0] * s, p[1], p[2]];
  // --- torso
  ell(0, [0, .96, -.005], v([.15, .11, .098], [.152, .112, .1]), .03);
  ell(1, [0, 1.1, 0], v([.126, .16, .086], [.112, .165, .083]), .05);
  ell(2, [0, 1.33, -.01], v([.158, .185, .112], [.14, .18, .104]), .05);
  ell(2, [0, 1.43, -.02], v([.17, .06, .07], [.162, .052, .06]), .04);
  for (const s of [1, -1]) {
    const Lf = s > 0;
    const q = (t, o = 0, z = 0) => [s * (.185 + .866 * t - .5 * o), 1.44 + .5 * t + .866 * o, z];
    ell(0, m2(s, v([.072, .92, -.068], [.076, .915, -.07])), v([.075, .08, .06], [.083, .088, .07]), .03);
    if (F) { // hips and breasts
      ell(0, m2(s, [.125, .9, -.008]), [.052, .105, .078], .05); ell(1, m2(s, [.1, 1.01, -.01]), [.05, .07, .06], .05);
      ell(2, m2(s, [.072, 1.365, .07]), [.056, .05, .034], .04); ell(2, m2(s, [.08, 1.325, .093]), [.056, .054, .048], .026); ell(2, m2(s, [.083, 1.317, .106]), [.044, .043, .04], .02);
      if (mature) ell(2, m2(s, [.086, 1.318, .1445]), [.0085, .0085, .0075], .005);
    } else ell(2, m2(s, [.073, 1.368, .058]), [.083, .062, .036], .035);
    cap(2, m2(s, [.116, 1.4, -.035]), m2(s, [.104, 1.28, -.03]), v(.05, .038), v(.05, .036), .05);       // lats: wide at the armpit,
    cap(1, m2(s, [.104, 1.28, -.03]), m2(s, [.078, 1.12, -.022]), v(.05, .034), v(.044, .032), .05);     // tapering into the waist
    ell(2, m2(s, [.082, 1.385, -.082]), [.05, .07, .026], .04);                        // shoulder blade
    cap(1, m2(s, [.034, 1.26, -.078]), m2(s, [.036, 1.04, -.06]), .03, .03, .03);      // muscle either side of the spine
    cap(2, m2(s, [.03, 1.53, -.03]), m2(s, [.165, 1.455, -.02]), v(.03, .021), v(.035, .03), .035);
    for (const [y, x, ry] of [[1.21, .033, .03], [1.145, .034, .03], [1.075, .032, .036]]) ell(1, m2(s, [x, y, .069]), [.031, ry, v(.02, .012)], v(.018, .035));
    if (!F) ell(1, m2(s, [.1, 1.09, .03]), [.032, .085, .045], .03);
    // --- arm
    const a0 = Lf ? 5 : 8;
    ell(a0, q(.02, .008, 0), v([.06, .062, .062], [.05, .05, .05]), .03);
    cap(a0, q(0), q(.29), v(.05, .041), v(.038, .032), .02);
    cap(a0, q(.1, .008, .016), q(.2, .004, .018), v(.034, .027), v(.032, .025), .025);
    cap(a0, q(.08, -.012, -.02), q(.2, -.01, -.016), v(.034, .028), v(.03, .024), .025);
    cap(a0 + 1, q(.29), q(.54), v(.037, .031), v(.024, .0215), .015);
    cap(a0 + 1, q(.32, .004, .008), q(.41, .002, .006), v(.04, .032), v(.03, .026), .02);
    cap(a0 + 2, q(.5), q(.62), v(.0245, .0215), v(.022, .02), .012);
    ell(a0 + 2, q(.605), v([.037, .032, .019], [.034, .029, .0175]), .02);
    ell(a0 + 2, q(.64), [.032, .033, .016], .015);
    for (let f = 0; f < 4; f++) {
      const o = -.034 + f * .0228, len = [.062, .078, .084, .07][f];
      cap(a0 + 2, q(.64, o * .85), q(.665 + len * .45, o * 1.15, .006), .0105, .0098, .006);
      cap(a0 + 2, q(.665 + len * .45, o * 1.15, .006), q(.665 + len, o * 1.25, .022), .0098, .0082, .004);
    }
    cap(a0 + 2, q(.585, .02, .012), q(.645, .062, .026), .0155, .0115, .012);
    cap(a0 + 2, q(.645, .062, .026), q(.675, .068, .034), .0115, .009, .004);
    // --- leg
    const t0 = Lf ? 11 : 14;
    cap(t0, m2(s, [.088, .9, 0]), m2(s, [.114, .53, .008]), v(.084, .086), v(.052, .048), .03);
    cap(t0, m2(s, [.115, .84, .028]), m2(s, [.122, .6, .026]), v(.056, .05), v(.038, .032), .03);
    cap(t0, m2(s, [.085, .82, -.03]), m2(s, [.11, .6, -.02]), .056, .036, .03);
    ell(t0, m2(s, [.09, .585, .026]), v([.03, .045, .026], [.026, .05, .018]), v(.02, .035));
    ell(t0 + 1, m2(s, [.115, .52, .038]), v([.032, .036, .026], [.026, .032, .016]), v(.02, .03));
    cap(t0 + 1, m2(s, [.115, .51, .006]), m2(s, [.125, .1, -.02]), v(.05, .044), v(.031, .027), .02);
    ell(t0 + 1, m2(s, [.107, .38, -.034]), v([.034, .09, .036], [.03, .09, .03]), .03);
    ell(t0 + 1, m2(s, [.133, .39, -.03]), v([.03, .08, .033], [.027, .08, .028]), .03);
    ell(t0 + 2, m2(s, [.125, .035, -.04]), [.029, .032, .034], .025);
    cap(t0 + 2, m2(s, [.126, .06, -.01]), m2(s, [.134, .024, .1]), .034, .02, .02);
    cap(t0 + 2, m2(s, [.113, .02, .08]), m2(s, [.155, .018, .085]), .02, .018, .02);
    for (let f = 0; f < 5; f++) cap(t0 + 2, m2(s, [.108 + f * .0135, .016, .1]), m2(s, [.105 + f * .0165, .013, .155 - f * .009]), f ? .0085 : .013, f ? .0085 : .012, .006);
  }
  if (mature && F) { // adult anatomy: mons, labia and cleft
    ell(0, [0, .9, .074], [.036, .034, .026], .02);
    for (const s of [1, -1]) { cap(0, m2(s, [.0115, .888, .09]), m2(s, [.0095, .858, .066]), .0112, .0112, .012); cap(0, m2(s, [.0095, .858, .066]), m2(s, [.008, .846, .035]), .0112, .009, .012); }
    ell(0, [0, .866, .084], [.0024, .022, .009], .004, { sub: 1 }); ell(0, [0, .848, .055], [.0024, .009, .022], .004, { sub: 1 });
  } else if (mature) { // adult anatomy, carried rigidly by the pelvis
    for (const s of [1, -1]) ell(0, m2(s, [.0175, s > 0 ? .846 : .84, .083]), [.0185, .0235, .0195], .008);
    ell(0, [0, .872, .078], [.026, .024, .022], .014);
    cap(0, [0, .893, .084], [0, .868, .112], .0165, .0158, .014); cap(0, [0, .868, .112], [0, .818, .118], .0158, .0148, .008);
    ell(0, [0, .812, .118], [.0168, .0165, .0168], .004);
  }
  // --- neck + head
  cap(3, [0, 1.46, -.02], [0, 1.6, -.012], v(.056, .046), v(.052, .044), .03);
  for (const s of [1, -1]) cap(3, m2(s, [.05, 1.58, -.02]), m2(s, [.018, 1.475, v(.035, .025)]), v(.014, .01), v(.012, .009), .018);
  if (!F) ell(3, [0, 1.535, .038], [.014, .018, .016], .015);
  ell(4, [0, 1.695, -.008], [.075, .096, .096], .03);
  ell(4, [0, 1.66, .02], [.064, .06, .066], .03);
  ell(4, [0, 1.612, .032], v([.052, .04, .054], [.043, .036, .052]), .028);
  ell(4, v([0, 1.585, .072], [0, 1.587, .07]), v([.023, .02, .018], [.0165, .0165, .015]), .02);
  for (const s of [1, -1]) {
    ell(4, m2(s, v([.044, 1.652, .058], [.044, 1.655, .056])), v([.022, .02, .026], [.022, .0185, .027]), .02);
    cap(4, m2(s, [.012, 1.699, .084]), m2(s, [.05, v(1.702, 1.704), v(.062, .06)]), v(.012, .0085), v(.011, .008), v(.012, .016));
    ell(4, m2(s, [.076, 1.665, -.012]), [.011, .032, .02], .008);
    ell(4, m2(s, v([.052, 1.6, .01], [.045, 1.606, .008])), v([.018, .03, .03], [.014, .026, .028]), .02);
  }
  for (const s of [1, -1]) ell(4, m2(s, [.033, 1.675, .088]), [.0195, .0145, .02], .006, { sub: 1 });
  cap(4, [0, 1.692, .083], [0, v(1.65, 1.653), v(.108, .104)], v(.0085, .0075), v(.0125, .0095), .012);
  for (const s of [1, -1]) ell(4, m2(s, [v(.0125, .0095), 1.647, v(.098, .096)]), v([.0085, .008, .012], [.007, .0068, .0105]), .006);
  cap(4, [-.02, 1.6235, .08], [.02, 1.6235, .08], .0085, .0085, .006);
  cap(4, [0, 1.6235, .084], [0, 1.6235, .0845], v(.0085, .0098), v(.0085, .0098), .006);
  cap(4, [-.016, 1.606, .08], [.016, 1.606, v(.08, .081)], v(.0095, .0105), v(.0095, .0105), .006);
  if (F) { ell(4, [0, 1.712, -.022], [.0815, .0955, .0965], .006); for (const s of [1, -1]) ell(4, m2(s, [.062, 1.68, -.035]), [.024, .05, .05], .015); ell(4, [0, 1.715, -.112], [.026, .03, .026], .012); for (const s of [1, -1]) ell(4, m2(s, [.033, 1.675, .092]), [.0185, .0135, .018], .004, { sub: 1 }); }
  ell(4, [0, 1.615, .062], [.027, .0052, .034], .002, { sub: 1 });
  // --- skeleton & organs
  const bc = (a, c, ra, rb = ra) => B.push({ a, c, ra, rb, k: .006, m: MAT.BONE });
  const be = (c, r, m = MAT.BONE) => B.push({ e: c, r, k: .006, m });
  for (let i = 0; i < 26; i++) { const y = .98 + i * .0236; be([0, y, -.062 + .03 * clamp((y - 1.35) / .2, 0, 1)], [.017, .0095, .019]); }
  bc([0, .97, -.06], [0, 1.58, -.03], .009);
  be([0, 1.7, -.01], [.064, .084, .084]); be([0, 1.655, .03], [.044, .04, .046]); B.push({ e: [0, 1.705, -.012], r: [.056, .075, .075], m: MAT.BRAIN });
  for (const s of [1, -1]) {
    const q = (t, o = 0, z = 0) => [s * (.185 + .866 * t - .5 * o), 1.44 + .5 * t + .866 * o, z];
    bc(m2(s, [.05, 1.62, 0]), m2(s, [.012, 1.588, .066]), .011); bc(m2(s, [.052, 1.655, .03]), m2(s, [.04, 1.655, .062]), .009);
    for (let i = 0; i < 9; i++) {
      const y = 1.465 - i * .03, w = .085 + .055 * Math.sin(Math.PI * Math.min(1, (i + 1.5) / 9)), d = .075 + .022 * Math.sin(Math.PI * (i + 1) / 10);
      let prev = null;
      for (let t = 0; t <= 10; t++) {
        const th = -Math.PI / 2 + t / 10 * Math.PI * (i > 6 ? .72 : .97), p = [s * w * Math.cos(th), y + .03 - .005 * t + (t > 6 ? .003 * (t - 6) : 0), -.008 + d * Math.sin(th)];
        if (prev) bc(prev, p, .0072); prev = p;
      }
    }
    bc(m2(s, [.012, 1.45, .072]), m2(s, [.165, 1.465, 0]), .0085);
    be(m2(s, [.085, 1.39, -.09]), [.05, .07, .009]);
    be(m2(s, [.075, .99, -.02]), [.052, .05, .05]); bc(m2(s, [.06, .9, 0]), m2(s, [.012, .91, .05]), .014);
    be(q(0), [.026, .026, .026]); bc(q(0), q(.29), .0145, .013); be(q(.285), [.021, .021, .02]);
    bc(q(.3, .009), q(.53, .009), .0095); bc(q(.3, -.009, -.004), q(.53, -.009, -.002), .011, .008); be(q(.55), [.02, .022, .012]);
    for (let f = 0; f < 4; f++) { const o = -.034 + f * .0228, len = [.062, .078, .084, .07][f]; bc(q(.56, o * .5), q(.65, o), .0055); bc(q(.655, o), q(.665 + len * .45, o * 1.15, .006), .0052); bc(q(.668 + len * .45, o * 1.15, .006), q(.66 + len, o * 1.25, .02), .0046); }
    bc(q(.57, .01, .006), q(.67, .067, .032), .006);
    bc(m2(s, [.1, .9, 0]), m2(s, [.114, .53, .01]), .0185, .018); be(m2(s, [.085, .915, 0]), [.026, .026, .026]); be(m2(s, [.114, .53, .006]), [.034, .026, .03]); be(m2(s, [.115, .52, .047]), [.018, .02, .01]);
    bc(m2(s, [.112, .5, .01]), m2(s, [.122, .1, -.015]), .018, .013); bc(m2(s, [.14, .47, -.008]), m2(s, [.143, .1, -.022]), .008);
    be(m2(s, [.125, .04, -.04]), [.019, .022, .026]); be(m2(s, [.125, .07, -.015]), [.022, .018, .024]);
    for (let f = 0; f < 5; f++) bc(m2(s, [.118 + f * .008, .055, .01]), m2(s, [.108 + f * .0145, .016, .13 - f * .008]), .0065, .005);
  }
  be([0, .955, -.07], [.04, .05, .018]);
  return [P, B];
}

function evalPrim(p, x, y, z) {
  if (p.e) {
    const r = p.r, ax = (x - p.e[0]) / r[0], ay = (y - p.e[1]) / r[1], az = (z - p.e[2]) / r[2], k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = ax / r[0], by = ay / r[1], bz = az / r[2], k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    return k1 < 1e-6 ? -Math.min(r[0], r[1], r[2]) : k0 * (k0 - 1) / k1;
  }
  const a = p.a, c = p.c, vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], wx = x - a[0], wy = y - a[1], wz = z - a[2];
  const h = clamp((vx * wx + vy * wy + vz * wz) / (vx * vx + vy * vy + vz * vz || 1), 0, 1);
  const ex = wx - h * vx, ey = wy - h * vy, ez = wz - h * vz;
  return Math.sqrt(ex * ex + ey * ey + ez * ez) - (p.ra + (p.rb - p.ra) * h);
}
function bbox(p, m) {
  const lo = [], hi = [], o = [OX, OY, OZ], n = [NX, NY, NZ];
  for (let i = 0; i < 3; i++) {
    const a = p.e ? p.e[i] - p.r[i] : Math.min(p.a[i] - p.ra, p.c[i] - p.rb), b = p.e ? p.e[i] + p.r[i] : Math.max(p.a[i] + p.ra, p.c[i] + p.rb);
    lo[i] = clamp(Math.floor((a - m - o[i]) / V), 0, n[i] - 1); hi[i] = clamp(Math.ceil((b + m - o[i]) / V), 0, n[i] - 1);
  }
  return [lo, hi];
}
const PERM = new Float32Array(4096); { let s = 1337; for (let i = 0; i < 4096; i++) { s = (s * 16807) % 2147483647; PERM[i] = s / 2147483647 * 2 - 1; } }
const hsh = (x, y, z) => PERM[((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 4095];
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let u = x - xi, v = y - yi, w = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hsh(xi, yi, zi), hsh(xi + 1, yi, zi), u), l(hsh(xi, yi + 1, zi), hsh(xi + 1, yi + 1, zi), u), v), l(l(hsh(xi, yi, zi + 1), hsh(xi + 1, yi, zi + 1), u), l(hsh(xi, yi + 1, zi + 1), hsh(xi + 1, yi + 1, zi + 1), u), v), w);
}
export const ragged = (x, y, z) => noise3(x * 55, y * 55, z * 55) * .65 + noise3(x * 130, y * 130, z * 130) * .35;

export class VoxBody {
  constructor(mature = false, sex = 'm') {
    this.mature = mature; this.sex = sex;
    this.sdf = new Float32Array(N).fill(.1);
    this.orig = new Int8Array(N); this.boneD = new Int8Array(N).fill(127);
    this.owner = new Uint8Array(N); this.mat = new Uint8Array(N); this.label = new Uint8Array(N);
    this.blood = new Uint8Array(N); this.burn = new Uint8Array(N); this.bruise = new Uint8Array(N);
    this.visit = new Uint8Array(N); this.frost = new Uint8Array(N); this.rot = new Uint8Array(N); this.orgD = new Int8Array(N).fill(127); this.orgId = new Uint8Array(N);
    this.dirty = new Set(); this.stack = new Int32Array(1 << 19);
    this.build();
    this.sdf0 = this.sdf.slice();
  }
  build() {
    const [P, B] = prims(this.mature, this.sex), { sdf, owner, mat, orig, boneD } = this;
    const own = new Float32Array(N).fill(9);
    for (const p of P) {
      const [lo, hi] = bbox(p, CAP + .006);
      for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) {
        const d = evalPrim(p, OX + x * V, OY + y * V, OZ + z * V), i = idx(x, y, z);
        if (p.sub) { sdf[i] = -smin(-sdf[i], d, p.k); continue; }
        sdf[i] = smin(sdf[i], d, p.k);
        if (d < own[i]) { own[i] = d; owner[i] = p.b; }
      }
    }
    const tmp = own.fill(.07);
    for (const p of B) {
      const bone = p.m === MAT.BONE, [lo, hi] = bbox(p, bone ? .03 : .01);
      for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) {
        const d = evalPrim(p, OX + x * V, OY + y * V, OZ + z * V), i = idx(x, y, z);
        if (bone) tmp[i] = smin(tmp[i], d, p.k);
        else { if (p.m === MAT.BRAIN) tmp[i] = Math.max(tmp[i], -d); }
      }
    }
    for (let i = 0; i < N; i++) {
      const d = Math.min(CAP, sdf[i]); sdf[i] = d;
      orig[i] = clamp(Math.round(d * 2000), -127, 127);
      const b = Math.max(tmp[i], d + .0035); boneD[i] = clamp(Math.round(b * 2000), -127, 127);
      if (b < 0) mat[i] = MAT.BONE;
    }
    // hollow out the cavities, leaving bone standing, then place each organ with a gap around it
    const vis = (P, m, fn) => { const lo = [1e9, 1e9, 1e9], hi = [0, 0, 0]; for (const p of P) { const [l, h] = bbox(p, m); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], l[k]); hi[k] = Math.max(hi[k], h[k]); } } for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) fn(idx(x, y, z), OX + x * V, OY + y * V, OZ + z * V); };
    const cav = new Float32Array(N).fill(1), used = new Float32Array(N).fill(1);
    for (const c of CAVITY) vis([c], .012, (i, x, y, z) => { cav[i] = Math.min(cav[i], evalPrim(c, x, y, z)); });
    for (let i = 0; i < N; i++) if (cav[i] < .012) { const c = Math.max(cav[i], .0025 - tmp[i], this.sex === 'f' ? orig[i] / 2000 + .0105 : -1); sdf[i] = Math.max(sdf[i], -c); cav[i] = c; }
    for (const o of ORGANS) {
      const val = new Map();
      vis(o.p, .022, (i, x, y, z) => { let d = 1; for (const p of o.p) d = smin(d, evalPrim(p, x, y, z), o.k); val.set(i, Math.max(d, .0085 - used[i], cav[i] + .003)); });
      for (const [i, d] of val) { used[i] = Math.min(used[i], d); if (d < sdf[i] && d < .006) sdf[i] = d; if (d < 0) { this.orgId[i] = o.i + 1; mat[i] = o.mat; owner[i] = o.bone; boneD[i] = 127; } const q = clamp(Math.round(d * 2000), -127, 127); if (q < this.orgD[i]) this.orgD[i] = q; }
    }
  }
  fresh() {
    this.sdf.set(this.sdf0); this.blood.fill(0); this.burn.fill(0); this.bruise.fill(0); this.frost.fill(0); this.rot.fill(0); this.label.fill(0);
    const tot = []; this.organVox = ORGANS.map(() => []); for (let i = 0; i < N; i++) if (this.sdf[i] < 0) { const o = this.orgId[i]; if (o) { this.label[i] = BASE + o - 1; this.organVox[o - 1].push(i); } else { this.label[i] = 1; tot.push(i); } }
    for (let i = 0; i < CX * CY * CZ; i++) this.dirty.add(i);
    return tot;
  }
  markDirty(x0, y0, z0, x1, y1, z1) {
    const f = (a, n) => clamp(Math.floor(a / CH), 0, n - 1);
    const a = f(x0 - 2, CX), b = f(x1 + 2, CX), c = f(y0 - 2, CY), d = f(y1 + 2, CY), e = f(z0 - 2, CZ), g = f(z1 + 2, CZ);
    for (let z = e; z <= g; z++) for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) this.dirty.add(x + CX * (y + CY * z));
  }
  at(x, y, z, s = this.sdf) {
    let fx = (x - OX) / V, fy = (y - OY) / V, fz = (z - OZ) / V;
    if (!(fx >= 0 && fy >= 0 && fz >= 0 && fx < NX - 1 && fy < NY - 1 && fz < NZ - 1)) return CAP;
    const xi = fx | 0, yi = fy | 0, zi = fz | 0; fx -= xi; fy -= yi; fz -= zi; const i = xi + SY * yi + SZ * zi;
    const a = s[i] + (s[i + 1] - s[i]) * fx, b = s[i + SY] + (s[i + SY + 1] - s[i + SY]) * fx, c = s[i + SZ] + (s[i + SZ + 1] - s[i + SZ]) * fx, d = s[i + SZ + SY] + (s[i + SZ + SY + 1] - s[i + SZ + SY]) * fx;
    const e = a + (b - a) * fy, f = c + (d - c) * fy; return e + (f - e) * fz;
  }
  grad(x, y, z, out) {
    const h = V; out.set(this.at(x + h, y, z) - this.at(x - h, y, z), this.at(x, y + h, z) - this.at(x, y - h, z), this.at(x, y, z + h) - this.at(x, y, z - h));
    const l = out.length(); return l > 1e-7 ? out.multiplyScalar(1 / l) : out.set(0, 1, 0);
  }
  vox(p) { const x = Math.round((p.x - OX) / V), y = Math.round((p.y - OY) / V), z = Math.round((p.z - OZ) / V); return !(x >= 1 && y >= 1 && z >= 1 && x < NX - 1 && y < NY - 1 && z < NZ - 1) ? -1 : idx(x, y, z); }
  posOf(i, out) { return out.set(OX + (i % NX) * V, OY + (((i / NX) | 0) % NY) * V, OZ + ((i / SZ) | 0) * V); }
  range(p, R) { const g = (v, o, n) => [clamp(Math.floor((v - R - o) / V), 1, n - 2), clamp(Math.ceil((v + R - o) / V), 1, n - 2)]; return [...g(p.x, OX, NX), ...g(p.y, OY, NY), ...g(p.z, OZ, NZ)]; }
  nearSolid(p, r, label = 0, flesh = false) {
    const [x0, x1, y0, y1, z0, z1] = this.range(p, r); let best = -1, bd = 1e9;
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = idx(x, y, z); if (this.sdf[i] >= 0 || (label && this.label[i] !== label) || (flesh && this.label[i] >= BASE)) continue;
      const d = (OX + x * V - p.x) ** 2 + (OY + y * V - p.y) ** 2 + (OZ + z * V - p.z) ** 2; if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  /* Carve with a tool sdf (negative = inside tool). o: {label, owners, bone 0..1, boneShift, blood, burn, paint} */
  carve(tool, c, r, o = {}) {
    const { sdf, label, owner, boneD, mat } = this, bp = o.bone ?? 1, shift = (1 - bp) * (o.boneShift ?? r), pad = o.paint ?? .018;
    let [x0, x1, y0, y1, z0, z1] = this.range(c, r + pad);
    if (o.clip) { const q = this.range(o.clip.c0, o.clip.rad + .03); x0 = Math.max(x0, q[0]); x1 = Math.min(x1, q[1]); y0 = Math.max(y0, q[2]); y1 = Math.min(y1, q[3]); z0 = Math.max(z0, q[4]); z1 = Math.min(z1, q[5]); }
    const st = { n: 0, bone: 0, mats: new Array(NM).fill(0), c: new THREE.Vector3() };
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
      let i = idx(x0, y, z);
      for (let x = x0; x <= x1; x++, i++) {
        const s = sdf[i]; if (s > .03) continue;
        if (s < 0 && o.label && label[i] !== o.label) continue;
        if (o.owners && !o.owners.includes(owner[i])) continue;
        const X = OX + x * V, Y = OY + y * V, Z = OZ + z * V, t = tool(X, Y, Z);
        if (t > pad) continue;
        const k = 1 - Math.max(0, t) / pad;
        if (o.blood !== 0) { const v = (o.blood ?? 230) * k * (.65 + .35 * hsh(x >> 1, y >> 1, z >> 1)); if (v > this.blood[i]) this.blood[i] = Math.min(255, v); }
        if (o.burn) { const v = o.burn * k; if (v > this.burn[i]) this.burn[i] = Math.min(255, v); }
        let nv = -t;
        if (bp < 1) { const b = Math.min(nv, Math.max(s, boneD[i] / 2000)), d = -(t + shift); nv = Math.max(b, d); }
        if (nv > s) { sdf[i] = nv; if (s < 0 && nv >= 0) { st.n++; st.mats[mat[i]]++; if (mat[i] === 1) st.bone++; st.c.x += X; st.c.y += Y; st.c.z += Z; } }
      }
    }
    if (st.n) st.c.multiplyScalar(1 / st.n);
    this.markDirty(x0, y0, z0, x1, y1, z1);
    return st;
  }
  paint(p, r, ch, amt) {
    const A = this[ch], [x0, x1, y0, y1, z0, z1] = this.range(p, r);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = idx(x, y, z), s = this.sdf[i]; if (s > .014 || s < -.014) continue;
      const d = Math.hypot(OX + x * V - p.x, OY + y * V - p.y, OZ + z * V - p.z) / r; if (d >= 1) continue;
      A[i] = Math.min(255, A[i] + amt * (1 - d * d));
    }
    this.markDirty(x0, y0, z0, x1, y1, z1);
  }
  foreign(i, lab) { const L = this.label, s = this.sdf; for (const j of [i + 1, i - 1, i + SY, i - SY, i + SZ, i - SZ]) if (s[j] < 0 && L[j] !== lab) return L[j]; return 0; }
  touches(i, lab) { const L = this.label, s = this.sdf; for (const j of [i + 1, i - 1, i + SY, i - SY, i + SZ, i - SZ]) if (s[j] < 0 && L[j] === lab) return true; return false; }
  // swell the surface outward; new voxels are appended to list
  inflate(p, r, k, lab, owners, list) {
    const [x0, x1, y0, y1, z0, z1] = this.range(p, r); let n = 0;
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = idx(x, y, z), s = this.sdf[i]; if (s > .038 || !owners.includes(this.owner[i]) || (s < 0 && this.label[i] !== lab)) continue;
      const d = Math.hypot(OX + x * V - p.x, OY + y * V - p.y, OZ + z * V - p.z) / r; if (d >= 1) continue;
      const nv = s - k * (1 - d * d) * (1 - d * d); if (s >= 0 && nv < 0) { if (!this.touches(i, lab) || this.foreign(i, lab)) continue; this.label[i] = lab; list.push(i); n++; } this.sdf[i] = nv;
    }
    this.markDirty(x0, y0, z0, x1, y1, z1); return n;
  }
  // regrow flesh toward the undamaged shape, spreading from what is still there
  heal(p, r, k, lab, list) {
    const [x0, x1, y0, y1, z0, z1] = this.range(p, r), front = []; let n = 0, cx = 0, cy = 0, cz = 0; this.hblock = 0;
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = idx(x, y, z), s = this.sdf[i], d = Math.hypot(OX + x * V - p.x, OY + y * V - p.y, OZ + z * V - p.z); if (d > r) continue;
      for (const A of [this.blood, this.burn, this.bruise, this.frost, this.rot]) if (A[i]) A[i] = Math.max(0, A[i] - 14);
      if (s > this.sdf0[i] && (s < 0 ? this.label[i] === lab : this.touches(i, lab))) { const fl = s < 0 ? 0 : this.foreign(i, lab); if (fl) { this.hblock = fl; continue; } front.push(i); cx += OX + x * V; cy += OY + y * V; cz += OZ + z * V; }
    }
    this.hf = front.length > 3 ? new THREE.Vector3(cx, cy, cz).multiplyScalar(1 / front.length) : null;
    for (const i of front) { const s = this.sdf[i], nv = Math.max(this.sdf0[i], Math.min(s, .006) - k); if (s >= 0 && nv < 0) { this.label[i] = lab; list.push(i); n++; } this.sdf[i] = nv; }
    this.markDirty(x0, y0, z0, x1, y1, z1); return n;
  }
  /* Connected components of a piece; thin threads (<~5mm) do not count as connected. */
  components(vox, lab) {
    const { sdf, label, visit } = this, T = -.0022, D = [1, -1, SY, -SY, SZ, -SZ];
    if (this.stack.length < vox.length + 8) this.stack = new Int32Array(vox.length + 8);
    const st = this.stack;
    // fast path: still one solid lump -> report null without building lists
    let core = 0, seed = -1; for (let k = 0; k < vox.length; k++) { const i = vox[k]; if (label[i] === lab && sdf[i] < T) { core++; seed = i; } }
    if (core) {
      let h = 0, n = 0; st[n++] = seed; visit[seed] = 1;
      while (h < n) { const i = st[h++]; for (let k = 0; k < 6; k++) { const j = i + D[k]; if (!visit[j] && label[j] === lab && sdf[j] < T) { visit[j] = 1; st[n++] = j; } } }
      for (let k = 0; k < n; k++) visit[st[k]] = 0;
      if (n === core) {
        const dust = [];
        for (let k = 0; k < vox.length; k++) { const i = vox[k]; if (label[i] !== lab) continue; if (sdf[i] >= 0) label[i] = 0; else if (sdf[i] >= T && sdf[i + 1] >= T && sdf[i - 1] >= T && sdf[i + SY] >= T && sdf[i - SY] >= T && sdf[i + SZ] >= T && sdf[i - SZ] >= T && this.orig[i] < -12) { sdf[i] = .001; label[i] = 0; dust.push(i); } }
        if (dust.length) this.dirtyVox(dust);
        return null;
      }
    }
    const comps = [];
    for (let vi = 0; vi < vox.length && comps.length < 250; vi++) {
      const s = vox[vi]; if (visit[s] || label[s] !== lab || sdf[s] >= T) continue;
      const id = comps.length + 1; let h = 0, n = 0; st[n++] = s; visit[s] = id;
      while (h < n) { const i = st[h++]; for (let k = 0; k < 6; k++) { const j = i + D[k]; if (!visit[j] && label[j] === lab && sdf[j] < T) { visit[j] = id; st[n++] = j; } } }
      comps.push(Array.from(st.subarray(0, n)));
    }
    const q = []; for (const c of comps) for (const i of c) q.push(i);
    for (let h = 0; h < q.length; h++) { const i = q[h], id = visit[i]; for (let k = 0; k < 6; k++) { const j = i + D[k]; if (!visit[j] && sdf[j] < 0 && label[j] === lab) { visit[j] = id; q.push(j); comps[id - 1].push(j); } } }
    const gone = [];
    for (let k = 0; k < vox.length; k++) { const i = vox[k]; if (sdf[i] < 0 && label[i] === lab && !visit[i]) { sdf[i] = .001; gone.push(i); } }
    if (comps.length > 1) {
      for (const c of comps) for (const i of c) for (let k = 0; k < 6; k++) { const j = i + D[k]; if (sdf[j] < 0 && visit[j] && visit[j] !== visit[i] && label[j] === lab) { sdf[i] = .001; gone.push(i); break; } }
      for (let k = 0; k < comps.length; k++) comps[k] = comps[k].filter((i) => sdf[i] < 0);
    }
    for (let k = 0; k < vox.length; k++) { const i = vox[k]; visit[i] = 0; if (sdf[i] >= 0) label[i] = 0; }
    this.dirtyVox(gone);
    return comps.filter((c) => c.length).sort((a, b) => b.length - a.length);
  }
  dirtyVox(list) {
    const s = new Set(); for (const i of list) s.add(((i % NX) >> 2) | ((((i / NX) | 0) % NY) >> 2) << 8 | (((i / SZ) | 0) >> 2) << 17);
    for (const k of s) { const x = (k & 255) << 2, y = ((k >> 8) & 511) << 2, z = (k >> 17) << 2; this.markDirty(x, y, z, x + 3, y + 3, z + 3); }
  }
  weights(x, y, z, own, out) {
    const A = ADJ[own], W = out.w, I = out.i; let n = 0; W[0] = W[1] = W[2] = W[3] = 0; I[0] = I[1] = I[2] = I[3] = own;
    for (const b of A) {
      const B = BONES[b], ax = B.a.x, ay = B.a.y, az = B.a.z, vx = B.b.x - ax, vy = B.b.y - ay, vz = B.b.z - az, h = clamp(((x - ax) * vx + (y - ay) * vy + (z - az) * vz) / (vx * vx + vy * vy + vz * vz), 0, 1);
      const d = (Math.hypot(x - ax - h * vx, y - ay - h * vy, z - az - h * vz) + .004) / B.r, w = 1 / (d * d * d * d * d * d);
      if (n < 4) { W[n] = w; I[n] = b; n++; } else { let m = 0; for (let k = 1; k < 4; k++) if (W[k] < W[m]) m = k; if (w > W[m]) { W[m] = w; I[m] = b; } }
    }
    if (this.mature && this.sex === 'm' && own === 0 && z > .068 && y < .9 && Math.abs(x) < .042) { W[0] = 1; W[1] = W[2] = W[3] = 0; I[0] = I[1] = I[2] = I[3] = 0; }
    let tot = W[0] + W[1] + W[2] + W[3]; for (let k = 0; k < 4; k++) W[k] /= tot;
    if (own === 4) {
      const j = clamp((1.6175 - y) / .004, 0, 1) * clamp(z / .045, 0, 1) * clamp((y - 1.545) / .02, 0, 1);
      if (j > 0) { for (let k = 0; k < 4; k++) W[k] *= 1 - j; W[3] = j; I[3] = JAW; tot = W[0] + W[1] + W[2] + W[3]; for (let k = 0; k < 4; k++) W[k] /= tot; }
    }
  }
  meshChunk(ci) {
    const ox = (ci % CX) * CH, oy = (((ci / CX) | 0) % CY) * CH, oz = ((ci / (CX * CY)) | 0) * CH, { sdf, label } = this, out = new Map(), M = CH + 1;
    const xe = Math.min(NX - 2, ox + CH), ye = Math.min(NY - 2, oy + CH), ze = Math.min(NZ - 2, oz + CH), D = [1, SY, SZ];
    const get = (lab) => { let b = out.get(lab); if (!b) { b = { map: new Int32Array(M * M * M).fill(-1), pos: [], nor: [], data: [], paint: [], org: [], inner: [], si: [], sw: [], ind: [] }; out.set(lab, b); } return b; };
    for (let z = Math.max(1, oz); z < ze; z++) for (let y = Math.max(1, oy); y < ye; y++) for (let x = Math.max(1, ox); x < xe; x++) {
      const i = idx(x, y, z), s0 = sdf[i] < 0;
      for (let d = 0; d < 3; d++) {
        const j = i + D[d]; if (s0 === (sdf[j] < 0)) continue;
        const b = get(label[s0 ? i : j] || 1), ux = d === 2 ? 1 : 0, uy = d === 0 ? 1 : 0, uz = d === 1 ? 1 : 0, vx = d === 1 ? 1 : 0, vy = d === 2 ? 1 : 0, vz = d === 0 ? 1 : 0;
        const A = this.vert(b, x, y, z, ox, oy, oz), B = this.vert(b, x - ux, y - uy, z - uz, ox, oy, oz), C = this.vert(b, x - ux - vx, y - uy - vy, z - uz - vz, ox, oy, oz), E = this.vert(b, x - vx, y - vy, z - vz, ox, oy, oz);
        if (s0) b.ind.push(A, B, C, A, C, E); else b.ind.push(A, C, B, A, E, C);
      }
    }
    return out;
  }
  vert(b, x, y, z, ox, oy, oz) {
    const M = CH + 1, mi = (x - ox + 1) + M * ((y - oy + 1) + M * (z - oz + 1)); if (b.map[mi] >= 0) return b.map[mi];
    const i = idx(x, y, z), s = this.sdf, c = CORN; for (let k = 0; k < 8; k++) c[k] = i + (k & 1) + (k & 2 ? SY : 0) + (k & 4 ? SZ : 0);
    let px = 0, py = 0, pz = 0, n = 0;
    for (let a = 0; a < 8; a++) for (let d = 1; d < 8; d <<= 1) { if (a & d) continue; const sa = s[c[a]], se = s[c[a | d]]; if ((sa < 0) === (se < 0)) continue; const t = sa / (sa - se); px += (a & 1) + (d === 1 ? t : 0); py += ((a >> 1) & 1) + (d === 2 ? t : 0); pz += ((a >> 2) & 1) + (d === 4 ? t : 0); n++; }
    if (n) { px /= n; py /= n; pz /= n; } else px = py = pz = .5;
    const X = OX + (x + px) * V, Y = OY + (y + py) * V, Z = OZ + (z + pz) * V;
    let de = 0, od = 0, om = 0, bo = 0, bl = 0, bu = 0, br = 0, fr = 0, rt = 0, r = 0, g = 0, bb = 0, own = -1, ws = -1, mw = 0;
    for (let k = 0; k < 8; k++) {
      const j = c[k], w = (k & 1 ? px : 1 - px) * (k & 2 ? py : 1 - py) * (k & 4 ? pz : 1 - pz); de += this.orig[j] * w; od += this.orgD[j] * w; bo += this.boneD[j] * w;
      bl += this.blood[j]; bu += this.burn[j]; br += this.bruise[j]; fr += this.frost[j]; rt += this.rot[j];
      if (s[j] < 0) { const m = this.mat[j] === 1 ? 0 : this.mat[j], C = MATCOL[m]; r += C[0]; g += C[1]; bb += C[2]; mw++; if (w >= ws) { ws = w; own = this.owner[j]; om = this.orgId[j] ? this.mat[j] : 0; } }
    }
    if (own < 0) { own = this.owner[i]; [r, g, bb] = MATCOL[0]; mw = 1; }
    const nn = this.grad(X, Y, Z, NV), id = b.pos.length / 3; b.pos.push(X, Y, Z); b.nor.push(nn.x, nn.y, nn.z);
    b.org.push(om, rt / 2040); if (om) { de = od; [r, g, bb] = MATCOL[om]; mw = 1; } b.data.push(-de / 2000, bo / 2000); b.paint.push(bl / 2040, bu / 2040, br / 2040, fr / 2040); b.inner.push(r / mw, g / mw, bb / mw);
    this.weights(X, Y, Z, own, WT); b.si.push(WT.i[0], WT.i[1], WT.i[2], WT.i[3]); b.sw.push(WT.w[0], WT.w[1], WT.w[2], WT.w[3]);
    b.map[mi] = id; return id;
  }
}
const CORN = new Int32Array(8), NV = new THREE.Vector3(), WT = { i: [0, 0, 0, 0], w: [0, 0, 0, 0] };

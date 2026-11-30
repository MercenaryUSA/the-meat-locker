import * as THREE from 'three';
import { ROOM } from './physics.js';
import { noise3 } from './voxbody.js';
import { NOISE } from './flesh.js';
const W = ROOM.x1 - ROOM.x0, D = ROOM.z1 - ROOM.z0, H = ROOM.y1;

function tiles(S, nx, ny, pal, mort, offset) {
  const h = new Float32Array(S * S), c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), im = x.createImageData(S, S);
  const R = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    let v = py / S * ny, row = Math.floor(v), u = px / S * nx + (offset && row % 2 ? .5 : 0), col = ((Math.floor(u) % nx) + nx) % nx; const fu = u - Math.floor(u), fv = v - row;
    const e = Math.min(Math.min(fu, 1 - fu) * ny / nx * (nx / ny), Math.min(fv, 1 - fv) * nx / ny * (offset ? 1 / 1 : 1)), eu = Math.min(fu, 1 - fu) * S / nx, ev = Math.min(fv, 1 - fv) * S / ny, ed = Math.min(eu, ev);
    const n = noise3(px * .045, py * .045, 3.3), n2 = noise3(px * .17, py * .17, 8), crack = R(col, row + 40) > .8 ? Math.max(0, 1 - Math.abs(noise3(px * .02, py * .02, col + row) * 1 + noise3(px * .08, py * .08, 5) * .25) * 22) : 0;
    const chip = ed + n * 3.2 < mort + (R(col, row) > .78 ? 4.5 : 1.2) ? 1 : 0, g = chip || ed < mort, k = g ? 0 : Math.min(1, (ed - mort) / 5);
    h[py * S + px] = (g ? n2 * .16 : .75 + .25 * k + (R(col, row) - .5) * .12) - crack * .4 + n2 * .03;
    const t = R(col + 9, row + 5), b = pal[t * pal.length | 0], f = g ? .42 + n2 * .12 : (.88 + n * .1 + (R(row, col) - .5) * .14) * (1 - crack * .6), o = (py * S + px) * 4, gc = [62, 56, 48];
    for (let i = 0; i < 3; i++) im.data[o + i] = Math.max(0, Math.min(255, (g ? gc[i] * 1.6 : b[i]) * f)); im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const nc = document.createElement('canvas'); nc.width = nc.height = S; const nxn = nc.getContext('2d'), ni = nxn.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let i = 0; i < S; i++) { const a = h[y * S + (i + 1) % S] - h[y * S + (i + S - 1) % S], b = h[((y + 1) % S) * S + i] - h[((y + S - 1) % S) * S + i], o = (y * S + i) * 4, l = Math.hypot(a * 2, b * 2, 1); ni.data[o] = 128 - a * 2 / l * 127; ni.data[o + 1] = 128 + b * 2 / l * 127; ni.data[o + 2] = 127 + 127 / l; ni.data[o + 3] = 255; }
  nxn.putImageData(ni, 0, 0);
  const mk = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return [mk(c, true), mk(nc)];
}

// Persistent blood accumulation on the room's surfaces
export class Splats {
  constructor(renderer) {
    this.r = renderer; this.surf = {}; this.drips = [];
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'lighter';
    const dot = (cx, cy, r, a = 1) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(.62, `rgba(255,255,255,${a * .85})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
    for (let t = 0; t < 4; t++) {
      const ox = (t % 2) * 256 + 128, oy = (t >> 1) * 256 + 128; x.save(); x.beginPath(); x.rect(ox - 127, oy - 127, 254, 254); x.clip();
      if (t === 0) dot(ox, oy, 108, 1);
      else { const n = t === 3 ? 26 : 14; dot(ox, oy, t === 3 ? 26 : 50); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, d = 30 + Math.random() * (t === 2 ? 26 : 22); dot(ox + Math.cos(a) * d * .8, oy + Math.sin(a) * d * .8, 10 + Math.random() * 22); } for (let i = 0; i < 44; i++) { const a = Math.random() * 6.28, d = 55 + Math.random() * 62; dot(ox + Math.cos(a) * d, oy + Math.sin(a) * d, 1.5 + Math.random() * 7 * (1 - d / 150)); if (Math.random() < .25) for (let k = 0; k < 8; k++) dot(ox + Math.cos(a) * (38 + d * k / 10), oy + Math.sin(a) * (38 + d * k / 10), 2 + 4 * (1 - k / 8)); } }
      x.restore();
    }
    this.atlas = new THREE.CanvasTexture(c);
    this.max = 400; const g = new THREE.InstancedBufferGeometry(); g.index = new THREE.PlaneGeometry(1, 1).index; g.setAttribute('position', new THREE.PlaneGeometry(1, 1).attributes.position);
    this.iA = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.iB = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3); g.setAttribute('iA', this.iA); g.setAttribute('iB', this.iB);
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { t: { value: this.atlas } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, side: THREE.DoubleSide,
      vertexShader: `precision highp float;in vec3 position;in vec4 iA;in vec3 iB;out vec2 u;out float s;void main(){float c=cos(iB.x),n=sin(iB.x);vec2 p=mat2(c,n,-n,c)*position.xy;gl_Position=vec4((iA.xy+p*iA.zw)*2.-1.,0.,1.);u=(position.xy+.5)*.5+vec2(mod(iB.y,2.),floor(iB.y/2.))*.5;u.y=1.-u.y;s=iB.z;}`,
      fragmentShader: `precision highp float;uniform sampler2D t;in vec2 u;in float s;out vec4 o;void main(){o=vec4(texture(t,u).r*s);}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.geo = g; this.cam = new THREE.Camera(); this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    for (const [k, w, h, R] of [['f', W, D, 2048], ['b', W, H, 1536], ['l', D, H, 1024], ['r', D, H, 1024]]) { const rt = new THREE.WebGLRenderTarget(R, R, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false }); rt.texture.anisotropy = 8; this.surf[k] = { w, h, rt, q: [] }; }
    this.clear();
  }
  clear() { const o = this.r.getRenderTarget(), c = new THREE.Color(), a = this.r.getClearAlpha(); this.r.getClearColor(c); this.r.setClearColor(0, 0); for (const s of Object.values(this.surf)) { this.r.setRenderTarget(s.rt); this.r.clear(); s.q = []; } this.r.setRenderTarget(o); this.r.setClearColor(c, a); this.drips = []; }
  add(k, p, size, str = .8, tile = 1 + (Math.random() * 3 | 0), st = 1, rot = Math.random() * 6.28) {
    const s = this.surf[k]; let u, v; if (k === 'f') { u = (p.x - ROOM.x0) / W; v = 1 - (p.z - ROOM.z0) / D; } else if (k === 'b') { u = (p.x - ROOM.x0) / W; v = p.y / H; } else { u = (p.z - ROOM.z0) / D; if (k === 'l') u = 1 - u; v = p.y / H; }
    if (s.q.length < 900) s.q.push([u, v, size / s.w, size * st / s.h, st === 1 ? rot : 0, tile, str]);
    if (k !== 'f' && size > .09 && Math.random() < .35 && this.drips.length < 60) this.drips.push({ k, p: p.clone(), l: .4 + Math.random() * 2, s: .012 + Math.random() * .012, v: .05 + Math.random() * .25 });
  }
  update(dt) {
    for (const d of this.drips) { d.l -= dt; d.v *= .995; d.p.y -= d.v * dt; if (d.p.y > 0) this.add(d.k, d.p, d.s, .5, 0, 1.3, 0); else d.l = 0; } this.drips = this.drips.filter((d) => d.l > 0);
    const o = this.r.getRenderTarget(), ac = this.r.autoClear; this.r.autoClear = false;
    for (const s of Object.values(this.surf)) { const n = Math.min(this.max, s.q.length); if (!n) continue; s.q.splice(0, n).forEach((e, i) => { this.iA.setXYZW(i, e[0], e[1], e[2], e[3]); this.iB.setXYZ(i, e[4], e[5], e[6]); }); this.iA.needsUpdate = this.iB.needsUpdate = true; this.geo.instanceCount = n; this.r.setRenderTarget(s.rt); this.r.render(this.scene, this.cam); }
    this.r.setRenderTarget(o); this.r.autoClear = ac;
  }
}

function surfMat(map, nor, blood, px, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: nor, normalScale: new THREE.Vector2(1.1, 1.1), roughness: .5, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tB = { value: blood };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBU;varying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBU=uv;vWP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vBU;varying vec3 vWP;uniform sampler2D tB;${NOISE}\nfloat gB,gG,gBT;`)
      .replace('#include <color_fragment>', `float bg=fbm(vWP*1.7),sm=fbm(vWP*9.);
 gG=smoothstep(.35,.8,bg*.8+sm*.35+${o.wall ? '(1.-smoothstep(.0,1.2,vWP.y))*.3+smoothstep(2.6,4.2,vWP.y)*.35' : 'smoothstep(1.5,4.,length(vWP.xz))*.25'});
 ${o.wall ? 'float strk=fbm(vec3(vWP.x*7.,vWP.y*.5,vWP.z*7.));gG=max(gG,smoothstep(.56,.75,strk)*.75);' : ''}
 diffuseColor.rgb*=mix(vec3(1.),vec3(.24,.17,.11),gG*.85)*(.75+.35*sm);
 ${o.wall ? 'float rust=smoothstep(.6,.72,fbm(vWP*vec3(5.,.9,5.)+30.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.045,.015),rust*.55);' : ''}
 float bt=texture2D(tB,vBU).r; gBT=bt; float bn=bt+(vn(vWP*130.)-.5)*.14+(vn(vWP*420.)-.5)*.08; gB=smoothstep(.22,.32,bn)*step(.02,bt);
 diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.23,.008,.006),vec3(.045,.0,.001),smoothstep(.3,.95,bt)),gB*mix(.82,.97,smoothstep(.3,.6,bt)));`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(mix(${o.r0 || '.28'},.85,gG),.95,step(dot(sampledDiffuseColor.rgb,vec3(.33)),${o.gr || '.05'})*.5); ${o.wall ? '' : 'float pud=smoothstep(.56,.66,fbm(vWP*1.1+40.));roughnessFactor=mix(roughnessFactor,.07,pud*.8);'} roughnessFactor=mix(roughnessFactor,.09+.12*(1.-smoothstep(.3,.6,gBT)),gB);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 gn=normalize(vNormal)*faceDirection; normal=normalize(mix(normal,gn,gB*smoothstep(.35,.8,gBT)*.85${o.wall ? '' : '+(1.-gB)*pud*.7'})); normal=bumpN(-vViewPosition,normal,gB*.002*smoothstep(.2,.45,gBT),faceDirection); }`);
  };
  return m;
}

export function buildRoom(scene, splats) {
  const hide = [], G = new THREE.Group(); scene.add(G);
  const [fm, fn] = tiles(768, 6, 6, [[112, 110, 100], [98, 97, 90], [122, 117, 104], [84, 84, 79]], 3, false), [wm, wn] = tiles(768, 6, 12, [[138, 148, 134], [126, 138, 126], [148, 154, 138], [116, 130, 118]], 2.2, true);
  const plane = (w, h, map, nor, k, rep, o) => { const a = map.clone(), b = nor.clone(); a.repeat.set(w / rep, h / rep); b.repeat.set(w / rep, h / rep); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), surfMat(a, b, splats.surf[k].rt.texture, 0, o)); m.receiveShadow = true; G.add(m); return m; };
  const zc = (ROOM.z0 + ROOM.z1) / 2; let m;
  m = plane(W, D, fm, fn, 'f', 1.8, {}); m.rotation.x = -Math.PI / 2; m.position.z = zc;
  m = plane(W, H, wm, wn, 'b', 1.5, { wall: 1 }); m.position.set(0, H / 2, ROOM.z0);
  m = plane(D, H, wm, wn, 'l', 1.5, { wall: 1 }); m.rotation.y = Math.PI / 2; m.position.set(ROOM.x0, H / 2, zc);
  m = plane(D, H, wm, wn, 'r', 1.5, { wall: 1 }); m.rotation.y = -Math.PI / 2; m.position.set(ROOM.x1, H / 2, zc);
  const conc = new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: .95 });
  m = new THREE.Mesh(new THREE.PlaneGeometry(W, D), conc); m.rotation.x = Math.PI / 2; m.position.set(0, H, zc); G.add(m);
  m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), conc); m.rotation.y = Math.PI; m.position.set(0, H / 2, ROOM.z1); G.add(m);
  const iron = new THREE.MeshStandardMaterial({ color: 0x3b3733, roughness: .5, metalness: .9 }), rust = new THREE.MeshStandardMaterial({ color: 0x5a3320, roughness: .85, metalness: .5 }), brass = new THREE.MeshStandardMaterial({ color: 0x9a6b2d, roughness: .35, metalness: 1 }), steel = new THREE.MeshStandardMaterial({ color: 0x9a9a98, roughness: .3, metalness: 1 }), red = new THREE.MeshStandardMaterial({ color: 0x8a1410, roughness: .4, metalness: .4 });
  const add = (g, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  const cyl = (r, l, s = 14) => new THREE.CylinderGeometry(r, r, l, s), box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
  // pipes
  for (const [x, r, mt] of [[-3.3, .07, rust], [-3.05, .045, iron], [3.35, .09, rust]]) { add(cyl(r, H), mt, x, H / 2, ROOM.z0 + .14); for (const y of [.5, 1.6, 2.7, 3.7]) add(cyl(r * 1.35, .07), iron, x, y, ROOM.z0 + .14); }
  add(cyl(.06, W), rust, 0, 3.55, ROOM.z0 + .16, 0, 0, Math.PI / 2); add(cyl(.035, W), brass, 0, 3.36, ROOM.z0 + .12, 0, 0, Math.PI / 2); for (let i = -3; i <= 3; i++) add(box(.06, .34, .1), iron, i * 1.15, 3.46, ROOM.z0 + .07);
  const wheel = add(new THREE.TorusGeometry(.17, .02, 10, 28), red, -3.05, 1.35, ROOM.z0 + .28); for (let i = 0; i < 3; i++) { const s = add(cyl(.011, .32, 8), red, -3.05, 1.35, ROOM.z0 + .28, 0, 0, i * Math.PI / 3); } add(cyl(.02, .2, 8), iron, -3.05, 1.35, ROOM.z0 + .2, Math.PI / 2);
  // steel beam + chain mounts
  add(box(W, .16, .13), iron, 0, 4.13, -.15); for (const s of [1, -1]) { add(new THREE.TorusGeometry(.05, .014, 8, 18), steel, s * 1.2, 4.05, -.15); add(box(.2, .03, .18), steel, s * 1.2, 4.1, -.15); }
  // barred window (cold light)
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.15, .6), new THREE.MeshBasicMaterial({ color: new THREE.Color(.28, .5, .8) })); win.position.set(1.9, 2.75, ROOM.z0 + .012); G.add(win); for (let i = 0; i < 7; i++) add(cyl(.018, .64, 8), iron, 1.9 - .51 + i * .17, 2.75, ROOM.z0 + .05); for (const y of [-.33, .33]) add(box(1.28, .07, .12), iron, 1.9, 2.75 + y, ROOM.z0 + .05); for (const x of [-.61, .61]) add(box(.07, .7, .12), iron, 1.9 + x, 2.75, ROOM.z0 + .05);
  // tool bench
  add(box(1.5, .05, .6), steel, -2.1, .86, ROOM.z0 + .36); for (const x of [-.7, .7]) for (const z of [-.24, .24]) add(box(.05, .86, .05), iron, -2.1 + x, .43, ROOM.z0 + .36 + z); add(box(1.42, .03, .52), iron, -2.1, .28, ROOM.z0 + .36);
  add(box(.4, .02, .26), steel, -2.4, .9, ROOM.z0 + .36); for (let i = 0; i < 5; i++) add(box(.012, .008, .2), steel, -2.53 + i * .06, .918, ROOM.z0 + .36, 0, (Math.random() - .5) * .3); for (let i = 0; i < 4; i++) { const g = add(cyl(.045, .16 + i * .02), new THREE.MeshPhysicalMaterial({ color: [0x7a9a30, 0x7a2018, 0x3a6a70, 0x8a6a20][i], roughness: .08, transmission: 0, transparent: true, opacity: .72, clearcoat: 1 }), -1.9 + i * .14, .97 + i * .01, ROOM.z0 + .25); add(cyl(.047, .025), iron, g.position.x, g.position.y + .09 + i * .01, g.position.z); }
  // vat the subject was grown in
  const gx = 2.65, gz = -1.6; add(cyl(.5, .3, 32), iron, gx, .15, gz); add(cyl(.5, .26, 32), iron, gx, 2.18, gz); for (const y of [.31, 2.04]) add(new THREE.TorusGeometry(.49, .028, 8, 40), brass, gx, y, gz, Math.PI / 2); const gl = new THREE.Mesh(cyl(.44, 1.75, 40), new THREE.MeshPhysicalMaterial({ color: 0x183a24, emissive: 0x0c5a2c, emissiveIntensity: .55, roughness: .04, transparent: true, opacity: .78, clearcoat: 1 })); gl.position.set(gx, 1.18, gz); G.add(gl); hide.push(gl); for (let i = 0; i < 6; i++) add(cyl(.016, 1.8, 8), brass, gx + Math.cos(i * 1.047) * .475, 1.18, gz + Math.sin(i * 1.047) * .475); add(cyl(.04, 2.1), rust, gx, 3.2, gz); const vl = new THREE.PointLight(0x35ff80, 2.2, 3.5, 2); vl.position.set(gx - .3, 1.3, gz + .7); G.add(vl);
  const bubbles = []; for (let i = 0; i < 16; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.012 + Math.random() * .02, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(.25, 1, .5), transparent: true, opacity: .4 })); b.userData = { a: Math.random() * 6.28, r: .43, s: .12 + Math.random() * .3, y: Math.random() }; G.add(b); hide.push(b); bubbles.push(b); }
  // drain
  add(new THREE.TorusGeometry(.2, .018, 6, 36), iron, 0, .006, .15, Math.PI / 2); m = add(new THREE.CircleGeometry(.19, 32), new THREE.MeshBasicMaterial({ color: 0x020202 }), 0, .003, .15, -Math.PI / 2); for (let i = -4; i <= 4; i++) add(box(.014, .012, 2 * Math.sqrt(.19 * .19 - (i * .042) ** 2)), iron, i * .042, .006, .15);
  // meat hooks
  for (const [x, z, l] of [[-2.5, -1.2, 1.3], [-1.75, -1.9, 1.7], [1.35, -2.0, 1.5]]) { add(cyl(.009, l, 6), iron, x, H - l / 2, z); add(new THREE.TorusGeometry(.085, .014, 8, 20, Math.PI * 1.25), steel, x, H - l - .08, z, 0, 0, Math.PI * .95); }
  // lamp
  const lamp = new THREE.Group(); lamp.position.set(0, H, .55); const shade = new THREE.Mesh(new THREE.CylinderGeometry(.07, .34, .22, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x1b2420, roughness: .4, metalness: .7, side: THREE.DoubleSide })); shade.position.y = -.62; const cord = new THREE.Mesh(cyl(.01, .55, 6), iron); cord.position.y = -.27; const bulb = new THREE.Mesh(new THREE.SphereGeometry(.075, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6.8, 4.4) })); bulb.position.y = -.67; lamp.add(shade, cord, bulb); scene.add(lamp);
  const key = new THREE.SpotLight(0xffdcb0, 42, 11, .86, .55, 1.7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.radius = 5; key.shadow.camera.near = .4; key.shadow.camera.far = 9; key.position.set(.25, H - .72, 1.25); key.target.position.set(0, .9, -.15); scene.add(key, key.target);
  const front = new THREE.SpotLight(0xffc9a0, 24, 9, .6, .9, 1.5); front.position.set(-1.9, 2.5, 3.6); front.target.position.set(0, 1.45, 0); scene.add(front, front.target);
  const rim = new THREE.SpotLight(0x6fb4ff, 26, 9, .75, .8, 1.6); rim.position.set(2.1, 2.9, -2.3); rim.target.position.set(0, 1.35, 0); scene.add(rim, rim.target);
  const rl = new THREE.PointLight(0xff3018, 5, 6, 1.8); rl.position.set(-3.3, 2.4, -1.4); scene.add(rl); add(new THREE.SphereGeometry(.06, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, .5, .2) }), -3.75, 2.4, -1.4);
  scene.add(new THREE.HemisphereLight(0x53606a, 0x1c100a, 1.1));
  const cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec3 n,v,w;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*p;}', fragmentShader: `varying vec3 n,v,w;uniform float t,k;${NOISE}void main(){float f=pow(abs(dot(normalize(n),normalize(v))),2.6);float h=clamp(w.y/3.5,0.,1.);float d=fbm(w*1.4+vec3(t*.05,-t*.07,0.));gl_FragColor=vec4(vec3(1.,.78,.5)*f*h*h*(.35+d)*.02*k,1.);}` });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(.28, 2.3, 3.5, 48, 1, true), cm); cone.position.set(0, 1.75, .55); scene.add(cone); hide.push(cone);
  const dn = 260, dp = new Float32Array(dn * 3); for (let i = 0; i < dn; i++) { dp[i * 3] = (Math.random() - .5) * 4; dp[i * 3 + 1] = Math.random() * 3.6; dp[i * 3 + 2] = (Math.random() - .5) * 4 + .5; } const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffd9a8, size: .009, transparent: true, opacity: .4, depthWrite: false, blending: THREE.AdditiveBlending })); dust.frustumCulled = false; scene.add(dust);
  let flick = 1, sway = 0;
  return { hide, key, kick(a) { sway = Math.min(.3, sway + a); }, update(dt, t) {
    if (Math.random() < .006) flick = .35 + Math.random() * .4; flick += (1 - flick) * Math.min(1, dt * 14); sway *= Math.exp(-dt * .5); const sx = Math.sin(t * 2.1) * (.015 + sway), sz = Math.cos(t * 1.7) * (.01 + sway * .7); lamp.rotation.set(sz, 0, sx); key.position.set(.25 + sx * .7, H - .72, 1.25 - sz * .7); key.intensity = 42 * flick; bulb.material.color.setRGB(9 * flick, 6.8 * flick, 4.4 * flick); cm.uniforms.t.value = t; cm.uniforms.k.value = flick; cone.rotation.set(sz * .5, 0, sx * .5);
    for (let i = 0; i < dn; i++) { dp[i * 3] += Math.sin(t * .3 + i) * dt * .02; dp[i * 3 + 1] -= dt * .012; if (dp[i * 3 + 1] < 0) dp[i * 3 + 1] = 3.6; } dg.attributes.position.needsUpdate = true;
    for (const b of bubbles) { const u = b.userData; u.y = (u.y + dt * u.s) % 1; b.position.set(gx + Math.cos(u.a) * u.r, .35 + u.y * 1.65, gz + Math.sin(u.a) * u.r); } rl.intensity = 4 + 1.5 * Math.sin(t * 1.5); wheel.rotation.z = Math.sin(t * .1) * .05;
  } };
}

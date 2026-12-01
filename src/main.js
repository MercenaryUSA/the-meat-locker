import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Character } from './character.js';
import { Splats } from './room.js';
import { createStage, ENVS } from './environments.js';
import { FX } from './fx.js';
import { GameAudio } from './audio.js';
import { Weapons, LIST, CATS, SIGHT } from './weapons.js';
import { Voice } from './voice.js';
import { createPalette } from './palette.js';
import { Combos } from './combos.js';
import { createBook } from './book.js';
import { ORGANS } from './organs.js';
import { ROOM } from './physics.js';

const $ = (i) => document.getElementById(i), V3 = THREE.Vector3;
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x060505); scene.fog = new THREE.FogExp2(0x0b0806, .035);
const camera = new THREE.PerspectiveCamera(38, 1, .05, 40); scene.add(camera);
const G = { scene, camera, renderer, time: 0, cursor: new V3(0, 1.4, .2), down: false, shift: false, paused: true, stats: {}, audio: new GameAudio(), prevRay: new THREE.Ray(), q: [] };
G.later = (f) => { const s = G.src || G.w?.cur; G.q.push(() => { G.src = s; f(); G.src = null; }); };
let sc = 0, shown = 0, comboN = 1, comboT = 0, best = 0; try { best = +localStorage.meatBest || 0; } catch { }
G.score = (n) => { if (!G.ch) return; comboT = 1.4; comboN = Math.min(8, comboN + n * .004); sc += n * Math.floor(comboN); };
let callQ = []; G.callout = (t, n) => { if (callQ.length && callQ[callQ.length - 1] === t) return; G.score(n); comboN = Math.min(8, comboN + .5); if (n >= 300 || callQ.length < 1) { callQ = [t]; const c = $('call'); c.textContent = t; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); setTimeout(() => callQ = [], 350); } };
let shk = 0; G.shake = (k) => { shk = Math.min(1.5, shk + k); };
G.onDeath = (m) => { G.callout(m, 800); $('state').textContent = 'DEAD'; $('dead').innerHTML = `Specimen lost: ${m.toLowerCase()}. Press <b>R</b> to grow another.`; $('dead').classList.add('on'); setTimeout(() => $('dead').classList.remove('on'), 4500); if (G.ready) slow = Math.max(slow, .9); };
G.onAlive = () => { $('state').textContent = 'ALIVE'; $('dead').classList.remove('on'); };
G.roomOutside = (p) => p.x < ROOM.x0 || p.x > ROOM.x1 || p.z < ROOM.z0 || p.z > ROOM.z1 || p.y < 0 || p.y > ROOM.y1;
G.roomHit = (o, d) => { let t = 20; for (const [a, l, h] of [['x', ROOM.x0, ROOM.x1], ['y', 0, ROOM.y1], ['z', ROOM.z0, ROOM.z1]]) { if (d[a] > 1e-5) t = Math.min(t, (h - o[a]) / d[a]); else if (d[a] < -1e-5) t = Math.min(t, (l - o[a]) / d[a]); } return o.clone().addScaledVector(d, Math.max(0, t - .01)); };

// ---------- post
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(renderer, rt); comp.addPass(new RenderPass(scene, camera));
const ao = new GTAOPass(scene, camera, 4, 4); ao.updateGtaoMaterial({ radius: .22, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 10, distanceFallOff: 1 }); ao.blendIntensity = .95;
const aoR = ao.render.bind(ao); let hidden = []; ao.render = (...a) => { const v = hidden.concat(G.fx.hide).map((o) => [o, o.visible]); v.forEach(([o]) => o.visible = false); const s = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; aoR(...a); renderer.shadowMap.autoUpdate = s; v.forEach(([o, k]) => o.visible = k); }; comp.addPass(ao);
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .38, .55, .92); comp.addPass(bloom); comp.addPass(new OutputPass());
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, hit: { value: 0 }, slow: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D tDiffuse;uniform float t,hit,slow;varying vec2 u;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 d=u-.5;float r=dot(d,d);vec2 o=d*r*(.012+.03*hit+.014*slow);vec3 c=vec3(texture2D(tDiffuse,u+o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-o).b);
float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.1-.35*slow);c=mix(c,c*c*(3.-2.*c),.35);c*=mix(vec3(.93,.98,1.05),vec3(1.05,1.,.94),smoothstep(0.,.6,l));
c*=1.-smoothstep(.12,.62,r)*.78;c+=(h(u*1000.+fract(t)*97.)-.5)*.035;c=mix(c,c*vec3(1.1,.75,.7),slow*.5);gl_FragColor=vec4(c,1.);}` }); comp.addPass(grade);
let pr = Math.min(devicePixelRatio, 1.5), aoOn = true;
function size() { const w = innerWidth || 800, h = innerHeight || 600; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); comp.setPixelRatio(pr); comp.setSize(w, h); camera.aspect = w / h; camera.fov = w / h < 1 ? 58 : 38; camera.updateProjectionMatrix(); if (G.fx && book?.open) requestAnimationFrame(() => comp.render(0)); if (G.fx) for (const s of [G.fx.smk, G.fx.fire]) s.mat.uniforms.h.value = h * pr / (2 * Math.tan(camera.fov * Math.PI / 360)); const l = $('lens'); l.width = w / 2; l.height = h / 2; }
addEventListener('resize', size);

// ---------- input
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(0, .1); let orb = 0, yaw = .16, pitch = .03, dist = 3.7, tyaw = yaw, tpitch = pitch, tdist = dist, pan = 0, slow = 0, slowOn = false, pressQ = false, sel = 0, overUI = false, gap = 8, aimOn = null;
const cv = $('c'), setPtr = (e) => { overUI = e.target !== cv && !!e.target.closest?.('button'); ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); };
cv.addEventListener('pointerdown', (e) => { G.audio.init(); setPtr(e); try { cv.setPointerCapture(e.pointerId); } catch { } if (e.button === 0) { G.down = true; pressQ = true; } else orb = 1; });
addEventListener('pointermove', (e) => { setPtr(e); if (orb) { tyaw -= e.movementX * .006; tpitch = THREE.MathUtils.clamp(tpitch + e.movementY * .004, -.28, .85); } });
addEventListener('pointerup', (e) => { if (e.button === 0) { G.down = false; G.w?.up(); } else orb = 0; }); addEventListener('blur', () => { G.down = false; orb = 0; G.w?.up(); });
cv.addEventListener('contextmenu', (e) => e.preventDefault()); cv.addEventListener('wheel', (e) => { e.preventDefault(); if (e.deltaY < 0 && tdist > .85) pan += (G.cursor.y - tgt.y) * .22; else pan *= .8; tdist = THREE.MathUtils.clamp(tdist * Math.exp(e.deltaY * .0009), .8, 4.4); }, { passive: false });
const btns = [], last = {}, first = (c) => LIST.findIndex((w) => w.cat === c), goCat = (c) => { c = (c + CATS.length) % CATS.length; pick(last[c] ?? first(c)); };
const pick = (i) => { sel = (i + LIST.length) % LIST.length; G.w.select(LIST[sel].id); $('wn').textContent = LIST[sel].name; $('wt').textContent = LIST[sel].tip; const cat = LIST[sel].cat; btns.forEach((b, k) => { b.hidden = LIST[k].cat !== cat; b.classList.toggle('on', k === sel); }); [...$('tabs').children].forEach((b, k) => { b.classList.toggle('on', k === cat); b.setAttribute('aria-pressed', k === cat); }); last[cat] = sel; pal.show(CATS[cat][0] === 'Paint'); G.audio.click(); };
let pal = null;
// one switch, shown in the menu and in the game; off falls back to the synthetic pain sounds
const setVoice = (on, save = true) => { G.voice.on = on; if (!on) G.voice.stop(); $('a-KeyV').firstChild.textContent = 'Voice lines: ' + (on ? 'on' : 'off'); $('voices').querySelector(`[value=${on ? 'on' : 'off'}]`).checked = true; if (save) try { localStorage.meatVoice = on ? 'on' : 'off'; } catch { } };
const act = {
  KeyR: ['Regrow specimen', 'R', () => { saveBest(); G.w.up(); G.w.clearEnts(); G.ch.reset(); $('state').textContent = 'ALIVE'; $('dead').classList.remove('on'); G.audio.squish(.5); }],
  KeyC: ['Chains on/off', 'C', () => G.ch.toggleHang()], KeyX: ['Hose down room', 'X', () => { G.splats.clear(); G.fx.clear(); for (const d of G.w.discs) if (d.stuck) d.life = 0; lens.clearRect(0, 0, 4e3, 4e3); G.audio.loop('spray', true); setTimeout(() => G.audio.loop('spray', false), 500); }],
  Space: ['Slow motion', 'Space', () => { slowOn = !slowOn; }], KeyM: ['Sound on/off', 'M', () => { if (G.audio.toggle()) G.voice.stop(); }], KeyV: ['Voice lines: on', 'V', () => setVoice(!G.voice.on)], KeyG: ['Graphics: high', 'G', () => { aoOn = !aoOn; ao.enabled = aoOn; pr = aoOn ? Math.min(devicePixelRatio, 1.5) : 1; size(); $('a-KeyG').firstChild.textContent = 'Graphics: ' + (aoOn ? 'high' : 'fast'); }], KeyB: ['Combo book', 'B', () => openBook()], KeyN: ['Mature mode: off', 'N', () => { if (G.ch.vox.mature) setMature(false); else { G.down = false; G.w.up(); $('age').showModal(); } }], Escape: ['Main menu', 'Esc', () => { G.down = false; G.w.up(); G.audio.loop('saw', false); G.paused = true; G.voice.stop(); saveBest(); $('call').classList.remove('on'); $('dead').classList.remove('on'); document.body.classList.add('nohud'); $('start').classList.remove('off'); $('start').inert = false; }], KeyH: ['Hide interface', 'H', () => document.body.classList.toggle('nohud')],
};
addEventListener('keydown', (e) => { G.shift = e.shiftKey; if (book?.open) return; if (e.code === 'KeyW' || e.code === 'ArrowUp') pan += .06; if (e.code === 'KeyS' || e.code === 'ArrowDown') pan -= .06; if (G.paused || $('age').open || book.open || e.repeat || e.ctrlKey || e.metaKey) return; if (act[e.code]) { e.preventDefault(); act[e.code][2](); } if (/^Digit\d$/.test(e.code)) { const c = LIST[sel].cat, k = first(c) + (+e.code[5] + 9) % 10; if (LIST[k]?.cat === c) pick(k); } if (e.code === 'Tab') { e.preventDefault(); goCat(LIST[sel].cat + (e.shiftKey ? -1 : 1)); } if (e.key === '[' || e.code === 'BracketLeft') pal.step(-1); if (e.key === ']' || e.code === 'BracketRight') pal.step(1); if (e.code === 'KeyQ') pick(sel - 1); if (e.code === 'KeyE') pick(sel + 1); });
addEventListener('keyup', (e) => { G.shift = e.shiftKey; });
function setMature(on) { saveBest(); G.w.up(); G.w.clearEnts(); G.ch.setMature(on); G.onAlive(); $('a-KeyN').firstChild.textContent = 'Mature mode: ' + (on ? 'on' : 'off'); }
$('age').addEventListener('close', () => { if ($('age').returnValue === 'on') setMature(true); $('age').returnValue = ''; });
// the room freezes while the book is open
let book = null; const openBook = () => { if (book.open) return; G.down = false; orb = 0; G.w.up(); G.audio.loop('saw', false); G.voice.stop(); saveBest(); book.show(); };
addEventListener('keydown', (e) => { if (e.code === 'KeyB' && book?.open && !e.repeat) { e.stopImmediatePropagation(); book.close(); } }, true);
function saveBest() { best = Math.max(best, Math.floor(sc)); try { localStorage.meatBest = best; } catch { } } addEventListener('pagehide', saveBest);

// ---------- blood on the lens
const lens = $('lens').getContext('2d'); let lensT = 0, lensN = 0;
const onLens = (k) => { if (G.time - lensN < .12) return; lensN = G.time; const W = $('lens').width, H = $('lens').height; for (let i = 0; i < 3 + k * 7; i++) { const a = Math.random() * 6.28, e = .55 + Math.random() * .5, x = W / 2 + Math.cos(a) * W * .5 * e, y = H / 2 + Math.sin(a) * H * .5 * e, r = 1 + Math.pow(Math.random(), 3) * 15 * k, g = lens.createRadialGradient(x - r * .2, y - r * .25, 0, x, y, r); g.addColorStop(0, 'rgba(120,8,6,.5)'); g.addColorStop(.75, 'rgba(70,2,3,.72)'); g.addColorStop(1, 'rgba(40,0,0,0)'); lens.fillStyle = g; lens.beginPath(); lens.ellipse(x, y, r * .85, r * (1 + Math.random() * .7), 0, 0, 7); lens.fill(); } };

// ---------- HUD
const ecg = $('ecg').getContext('2d'); let ex = 0, ep = 0, ey = 54;
const X = $('xh');
function sight(h, dt) { // gun crosshair: sits exactly on the aim ray, opens with recoil, turns green on target
  const s = SIGHT[G.w.cur], show = !!s && !G.paused && !(overUI && !G.down); if (X.hidden === show) X.hidden = !show; if (!show) return;
  gap += (s[0] + s[1] * Math.min(1.4, G.w.recoil) + (G.w.cur === 'minigun' ? 7 * G.w.spin : 0) - gap) * Math.min(1, dt * 22); X.style.transform = `translate(${(ptr.x + 1) / 2 * innerWidth}px,${(1 - ptr.y) / 2 * innerHeight}px)`; X.style.setProperty('--g', gap.toFixed(1) + 'px'); if (aimOn !== !!h) { aimOn = !!h; X.classList.toggle('hot', aimOn); }
}
let orgN = 0; const orgEls = ORGANS.map((d) => { const li = document.createElement('li'); li.textContent = d.name; $('orgs').append(li); return [d, li]; });
function hud(dt) {
  const c = G.ch; ecg.globalCompositeOperation = 'source-over'; const rate = c.alive ? .9 + c.pain * 1.5 + (5.5 - c.blood) * .25 : 0, stp = dt * 150; ep = (ep + dt * rate) % 1; const p = ep, f = !c.alive ? (Math.random() - .5) * .02 : (p < .1 ? .12 * Math.sin(p * 31) : p > .15 && p < .18 ? -.15 : p >= .18 && p < .22 ? 1 : p >= .22 && p < .26 ? -.35 : p > .35 && p < .5 ? .22 * Math.sin((p - .35) * 21) : 0); const ny = 62 - f * 46;
  ecg.clearRect(ex, 0, stp + 22, 108); ecg.strokeStyle = c.alive ? '#d43a26' : '#6b4a40'; ecg.lineWidth = 2.5; ecg.beginPath(); ecg.moveTo(ex, ey); ecg.lineTo(ex + stp, ny); ecg.stroke(); ex += stp; ey = ny; if (ex > 500) { ex = 0; ecg.clearRect(0, 0, 20, 108); }
  $('bb').style.transform = `scaleX(${c.blood / 5.5})`; $('pb').style.transform = `scaleX(${c.pain})`; $('bl').textContent = c.blood.toFixed(1) + ' L'; shown += (sc - shown) * Math.min(1, dt * 9); $('score').textContent = Math.round(shown).toLocaleString(); $('combo').textContent = comboN >= 2 ? '×' + Math.floor(comboN) : '';
  if ((orgN += dt) > .2) { orgN = 0; orgEls.forEach(([d, el]) => { const v = c.oh?.[d.id] ?? 1, st = v > .9 ? 'ok' : v > .55 ? 'hurt' : v > 0 ? 'bad' : 'gone'; if (el.className !== st) el.className = st; }); $('ab').style.transform = `scaleX(${c.air})`; }
  $('stats').innerHTML = `${G.stats.limbs} severed<br>${G.stats.bones} bones broken<br>${G.stats.organs || 0} organs removed<br>${G.stats.blood.toFixed(1)} L spilled<br>best ${Math.max(best, Math.floor(sc)).toLocaleString()}`;
}

// ---------- loop
const tgt = new V3(0, 1.42, 0), tmp = new V3(), clock = { t: performance.now() }; let fpsA = 16, slowN = 0;
function frame(now) {
  requestAnimationFrame(frame); if (book.open) { clock.t = now; return; } tick(Math.min(.05, Math.max(.001, (now - clock.t) / 1000))); clock.t = now;
}
function tick(real) {
  slow = Math.max(0, slow - real); const k = (slowOn ? .2 : 1) * (slow > 0 ? .3 : 1); G.ts = (G.ts ?? 1) + (k - (G.ts ?? 1)) * Math.min(1, real * 10); const dt = Math.min(.033, real * G.ts); G.time += dt;
  yaw += (tyaw - yaw) * Math.min(1, real * 10); pitch += (tpitch - pitch) * Math.min(1, real * 10); dist += (tdist - dist) * Math.min(1, real * 9); shk *= Math.exp(-real * 7);
  let fp = null; for (const q of G.ch.pieces.values()) if (!fp || q.vox.length > fp.vox.length) fp = q; const fb = fp && fp.body(2); const drift = G.paused ? .12 * Math.sin(now2 += real * .25) : 0, py = fb ? THREE.MathUtils.clamp(fb.p.y - .12, .5, 1.5) : .9; if (fb) { tgt.x += (THREE.MathUtils.clamp(fb.p.x, -2.2, 2.2) * .85 - tgt.x) * Math.min(1, real * 2.5); tgt.z += (THREE.MathUtils.clamp(fb.p.z, -1.4, 1.4) * .85 - tgt.z) * Math.min(1, real * 2.5); } pan = THREE.MathUtils.clamp(pan, -1.2, .9); tgt.y += (Math.max(.15, py + pan) - tgt.y) * Math.min(1, real * 5); tmp.set(Math.sin(yaw + drift) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw + drift) * Math.cos(pitch)).multiplyScalar(dist); camera.position.copy(tgt).add(tmp);
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, ROOM.x0 + .15, ROOM.x1 - .15); camera.position.z = THREE.MathUtils.clamp(camera.position.z, ROOM.z0 + .15, ROOM.z1 - .15); camera.position.y = THREE.MathUtils.clamp(camera.position.y, .12, ROOM.y1 - .25); camera.lookAt(tgt); camera.rotateZ((Math.random() - .5) * shk * .012); camera.rotateX((Math.random() - .5) * shk * .02); camera.rotateY((Math.random() - .5) * shk * .02); camera.updateMatrixWorld();
  ray.setFromCamera(ptr, camera); const h = G.paused ? null : G.ch.pick(ray.ray.origin, ray.ray.direction); if (h) { G.cursor.copy(h.point); lastD = h.t; } else G.cursor.copy(ray.ray.origin).addScaledVector(ray.ray.direction, lastD);
  sight(h, real);
  if (pressQ && !G.paused) { pressQ = false; G.w.press(h, ray.ray); } G.w.update(dt, h, ray.ray); G.w.updateDiscs(dt); G.prevRay.copy(ray.ray); for (const f of G.q.splice(0)) f(); G.combos.update(dt);
  G.voice.update(G.ch); G.ch.update(dt, G.time); G.fx.update(dt); G.splats.update(dt); G.paint.flush(); G.room.update(real, G.time, G.paused ? camera.position : G.cursor); hud(real);
  comboT -= real; if (comboT < 0) comboN = Math.max(1, comboN - real * 4); lensT += real; if (lensT > .12) { lensT = 0; lens.globalCompositeOperation = 'destination-out'; lens.fillStyle = 'rgba(0,0,0,.035)'; lens.fillRect(0, 0, 4e3, 4e3); lens.globalCompositeOperation = 'source-over'; }
  grade.uniforms.t.value = G.time % 10; grade.uniforms.hit.value = shk; grade.uniforms.slow.value = 1 - G.ts; comp.render(real);
  // auto quality: step down once if the machine cannot keep up
  fpsA += (real * 1000 - fpsA) * .03; if (!G.paused && aoOn && fpsA > 36) { if (++slowN > 150) { act.KeyG[2](); slowN = 0; } } else slowN = 0;
}
let now2 = 0, lastD = 3.5;
async function boot() {
  await new Promise((r) => setTimeout(r, 60)); G.stats = { limbs: 0, bones: 0, blood: 0 };
  G.splats = new Splats(renderer); G.fx = new FX(scene, G.splats); G.fx.camera = camera; G.fx.onLens = onLens; G.room = createStage(scene, G.splats); hidden = G.room.hide; let sex = 'm'; try { sex = localStorage.meatSex === 'f' ? 'f' : 'm'; } catch { } let envId = ENVS[0].id; try { envId = localStorage.meatEnv || envId; } catch { } G.room.set(envId); G.voice = new Voice(G); pal = createPalette(G); G.combos = new Combos(G); G.ch = new Character(G); G.w = new Weapons(G); G.w.thumbs(); book = createBook(G.combos); if (sex === 'f') G.ch.setBody('f', false);
  LIST.forEach((w, i) => { const b = document.createElement('button'); b.innerHTML = `<img src="${w.icon}" alt=""><span>${(i - first(w.cat) + 1) % 10}</span>`; b.title = w.name; b.setAttribute('aria-label', w.name); b.onclick = () => { pick(i); b.blur(); }; btns.push(b); $('ws').append(b); });
  CATS.forEach(([n], c) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { goCat(c); b.blur(); }; $('tabs').append(b); });
  for (const [code, [n, kk, f]] of Object.entries(act)) { const b = document.createElement('button'); b.id = 'a-' + code; b.append(n, Object.assign(document.createElement('b'), { textContent: kk })); b.onclick = () => { f(); b.blur(); }; $('act').append(b); }
  size(); pick(LIST.findIndex((w) => w.id === 'cleaver')); G.ready = true; document.body.classList.add('nohud'); const go = $('go'); go.disabled = false; $('bookgo').disabled = false; $('bookgo').onclick = openBook;
  for (const [id, n, t] of [['m', 'Male', 'Specimen 13'], ['f', 'Female', 'Specimen 14']]) { const b = document.createElement('label'), r = Object.assign(document.createElement('input'), { type: 'radio', name: 'sex', value: id, checked: id === G.ch.vox.sex }); b.append(r, Object.assign(document.createElement('b'), { textContent: n }), Object.assign(document.createElement('span'), { textContent: t })); $('sexes').append(b); }
  const named = () => { $('spec').textContent = G.ch.vox.sex === 'f' ? 'SPECIMEN 14' : 'SPECIMEN 13'; };
  for (const [id, n, t] of [['on', 'On', 'Speaks and swears'], ['off', 'Off', 'Pain sounds only']]) { const b = document.createElement('label'), r = Object.assign(document.createElement('input'), { type: 'radio', name: 'voice', value: id }); b.append(r, Object.assign(document.createElement('b'), { textContent: n }), Object.assign(document.createElement('span'), { textContent: t })); $('voices').append(b); }
  let von = false; try { von = localStorage.meatVoice === 'on'; } catch { } $('a-KeyV').firstChild.after(Object.assign(document.createElement('i'), { className: 'tag', textContent: 'Beta' })); setVoice(von, false); $('voices').addEventListener('change', (e) => setVoice(e.target.value === 'on')); $('voices').disabled = false;
  $('sexes').addEventListener('change', (e) => { const id = e.target.value; go.textContent = 'Growing specimen…'; go.disabled = true; setTimeout(() => { G.w.up(); G.w.clearEnts(); G.ch.setBody(id, G.ch.vox.mature); G.onAlive(); named(); try { localStorage.meatSex = id; } catch { } label(); go.disabled = false; }, 30); }); named(); $('sexes').disabled = false;
  const opts = ENVS.map((e) => { const b = document.createElement('label'), r = Object.assign(document.createElement('input'), { type: 'radio', name: 'env', value: e.id, checked: e.id === G.room.current() }), n = document.createElement('b'), t = document.createElement('span'); n.textContent = e.name; t.textContent = e.tip; b.append(r, n, t); $('envs').append(b); return r; });
  const label = () => { go.textContent = 'Enter the ' + ENVS.find((e) => e.id === G.room.current()).name.replace(/^The /, ''); };
  $('envs').addEventListener('change', (e) => { const id = e.target.value; go.textContent = 'Building…'; go.disabled = true; setTimeout(() => { if (id !== G.room.current()) G.w.clearEnts(); if (G.room.set(id)) { G.fx.clear(); for (const d of G.w.discs) if (d.stuck) d.life = 0; lens.clearRect(0, 0, 4e3, 4e3); try { localStorage.meatEnv = id; } catch { } } label(); go.disabled = false; }, 30); }); label(); $('envs').disabled = false;
  go.onclick = () => { G.audio.init(); G.paused = false; $('start').classList.add('off'); $('start').inert = true; document.body.classList.remove('nohud'); go.blur(); };
  requestAnimationFrame((t) => { clock.t = t; frame(t); });
}
if (import.meta.env.DEV) Object.assign(window, { ENVS, ORGANS, G, setPan: (p) => pan = p, pick: (i) => pick(i), THREE, tick, setView: (a, b, c) => { yaw = tyaw = a; pitch = tpitch = b; dist = tdist = c; }, setPtr: (x, y) => ptr.set(x, y), tgt });
boot().catch((e) => { $('go').textContent = 'Failed to start: ' + e.message; console.error(e); });

// Weapon combos: one weapon leaves something behind, a second one sets it off.
// The engine hears about every hit (Character.damage / hurt), checks what is already there and runs the reaction.
import * as THREE from 'three';
import { BONES, ADJ } from './voxbody.js';
import { surfacePoint, sprout } from './weapons3.js';
import { ENV_COMBOS, ENV_GROUPS, ENV_WAIT, EnvCombos } from './combos2.js';
const V3 = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a), UP = new V3(0, 1, 0);
const rv = (k) => new V3(rnd(-k, k), rnd(-k, k), rnd(-k, k)), set = (s) => new Set(s.split(' '));
const BLUNT = set('fists bat sledge anvil'), HEAVY = set('bat sledge anvil'), BLADE = set('knife cleaver axe katana throwknife garrote chainsaw saw pendulum'), FIRE = set('flamer magma skylance'), SHARP = set('knife cleaver axe katana throwknife garrote chainsaw saw drill nailgun pistol shotgun minigun railgun harpoon boltgun trap hook bat pendulum spikes turbine'), BOMB = set('dynamite boltgun rocket cluster'), BUGS = set('beetles leeches hornets'), TEETH = set('grinder chainsaw drill'), LODGED = set('nailgun throwknife boltgun harpoon'), NAILS = set('nailgun throwknife');
const COLD = new Set([...HEAVY, ...FIRE, ...TEETH, 'tesla', 'storm', 'steam', 'crusher', 'quake']), BOMBS = [...BOMB], BURN = [...FIRE];

export const GROUPS = ['Ice', 'Fire', 'Acid and current', 'Metal and machines', 'Living things', 'Flesh and blood', ...ENV_GROUPS];
// group, id, name, set-up weapons, set-up words, finishing weapons, finishing words, what happens
export const COMBOS = [
  [0, 'shatter', 'Shatter', ['cryo'], 'Frozen flesh', ['sledge', 'bat', 'anvil'], 'Any heavy blunt weapon', 'The frozen part breaks up into chunks of ice.'],
  [0, 'thermal', 'Thermal Shock', ['cryo'], 'Frozen flesh', [...BURN, 'steam'], 'Fire or steam', 'Skin splits open and the bone underneath cracks.'],
  [0, 'resonance', 'Resonance', ['cryo'], 'Frozen flesh', ['thunder'], 'Thunder Cannon', 'The sound finds every frozen part and shatters them all.'],
  [0, 'supercon', 'Superconductor', ['cryo'], 'Frozen flesh', ['tesla', 'storm'], 'Arc Coil or Thunderstorm', 'Current leaps across the ice and bursts it wherever it lands.'],
  [0, 'snow', 'Snow Cone', ['cryo'], 'Frozen flesh', ['grinder', 'chainsaw', 'drill'], 'Grinder, Chainsaw or Drill', 'Red snow. A lot of red snow.'],
  [1, 'quench', 'Quench', ['flamer'], 'Burning flesh', ['cryo'], 'Cryo Cannon', 'The fire goes out in a burst of steam and the cooked skin comes off with it.'],
  [1, 'stone', 'Cooled Off', ['magma'], 'Molten pools', ['cryo'], 'Cryo Cannon', 'The magma sets inside the wound and grows spikes of black rock.'],
  [1, 'redhot', 'Red Hot', ['nailgun', 'throwknife', 'boltgun'], 'Metal left inside', ['flamer', 'magma', 'laser'], 'Fire or the Surgical Laser', 'The metal heats up until it cooks its way out.'],
  [1, 'grease', 'Grease Fire', ['slime'], 'Slimed flesh', BURN, 'Anything that burns', 'Fire runs over everything the slime has touched.'],
  [1, 'fireball', 'Fireball', ['pump'], 'An inflated part', BURN, 'Anything that burns', 'The trapped air goes up all at once.'],
  [1, 'noose', 'Burning Noose', ['vine'], 'A wrapped vine', BURN, 'Anything that burns', 'The vine keeps its grip and burns a ring down to the bone.'],
  [1, 'swarm', 'Fire Hornets', ['hornets'], 'A live swarm', BURN, 'Anything that burns', 'The swarm catches fire. It does not stop stinging.'],
  [1, 'dust', 'Dust Explosion', ['spores'], 'Growing mushrooms', ['flamer', 'magma', 'dynamite', 'rocket'], 'Fire or explosives', 'The spores ignite and every mushroom goes off in turn.'],
  [2, 'brittle', 'Brittle', ['acid'], 'Acid-soaked flesh', ['fists', 'bat', 'sledge', 'anvil'], 'Any blunt weapon', 'The softened bone gives way and the limb snaps.'],
  [2, 'butter', 'Butter', ['acid'], 'Acid-soaked flesh', ['knife', 'cleaver', 'axe', 'katana'], 'Any blade', 'The blade sinks straight through.'],
  [2, 'rain', 'Acid Rain', ['acid'], 'Acid-soaked flesh', BOMBS, 'Explosives', 'The blast throws acid over the rest of the body.'],
  [2, 'conductor', 'Conductor', ['cleaver', 'chainsaw'], 'Five or more bleeding wounds', ['tesla', 'storm'], 'Arc Coil or Thunderstorm', 'Current jumps from wound to wound through the blood.'],
  [2, 'rod', 'Lightning Rod', ['nailgun', 'throwknife', 'boltgun'], 'Two or more pieces of metal', ['tesla', 'storm'], 'Arc Coil or Thunderstorm', 'The bolt strikes every piece of metal in the body.'],
  [3, 'driven', 'Driven Home', ['nailgun', 'throwknife'], 'Metal left inside', ['sledge', 'bat', 'anvil'], 'Any heavy blunt weapon', 'The metal is hammered in one side and out of the other.'],
  [3, 'shrapnel', 'Shrapnel', ['nailgun', 'throwknife'], 'Two or more pieces of metal', BOMBS, 'Explosives', 'Every nail and knife becomes a bullet.'],
  [3, 'ripout', 'Rip Out', ['nailgun', 'throwknife'], 'Two or more pieces of metal', ['singularity'], 'Singularity', 'All of the metal tears free at once.'],
  [3, 'tug', 'Tug of War', ['trap'], 'A limb in the trap', ['winch'], 'Chain Winch', 'The trap holds. The limb does not.'],
  [3, 'quarter', 'Drawn and Quartered', ['winch'], 'A winch on each arm', ['winch'], 'A winch on each leg', 'All four limbs come off together.'],
  [3, 'nova', 'Supernova', ['singularity'], 'An open black hole', BOMBS, 'Explosives', 'The black hole swallows the blast, then gives it back.'],
  [4, 'chain', 'Chain Burst', ['tumor'], 'Tumors', BOMBS, 'Explosives', 'The growths burst one after another.'],
  [4, 'frenzy', 'Feeding Frenzy', ['cleaver', 'knife', 'hook'], 'An open wound', ['beetles', 'leeches', 'hornets'], 'Beetles, Leeches or Hornets', 'They smell blood, swarm the wound and tear it wider.'],
  [4, 'overgrowth', 'Overgrowth', ['spores'], 'Growing mushrooms', ['loom'], 'Flesh Loom', 'The loom feeds the fungus instead, and it spreads everywhere.'],
  [4, 'apart', 'Fall Apart', ['rot'], 'Rotten flesh', ['hand', 'hook', 'winch'], 'A good pull', 'The rotten part comes away in one piece.'],
  [5, 'pop', 'Pop', ['pump'], 'An inflated part', ['knife', 'pistol', 'nailgun', 'drill'], 'Anything sharp', 'It bursts like a balloon.'],
  [5, 'balloon', 'Blood Balloon', ['hemo'], 'Hemorrhagic Virus', ['pump'], 'Air Pump', 'The pressure forces blood out through every pore.'],
  [5, 'pressure', 'Pressure Spray', ['adrenaline'], 'Adrenaline', ['cleaver', 'pistol', 'katana'], 'Any fresh bleeding wound', 'A racing heart sends the blood across the room.'],
  [5, 'overdose', 'Overdose', ['adrenaline'], 'Adrenaline', ['adrenaline'], 'Two more doses, quickly', 'The heart beats its way out of the chest.'],
  ...ENV_COMBOS,
].map(([group, id, name, icons, a, icons2, b, text]) => ({ group, id, name, icons, a, icons2, b, text }));
const BY = Object.fromEntries(COMBOS.map((c) => [c.id, c]));
const WAIT = { grease: 5, noose: 5, swarm: 6, frenzy: 6, overgrowth: 6, balloon: 4, redhot: 5, conductor: 2.5, rod: 2.2, pressure: 1.6, snow: 2, supercon: 1.6, dust: 2.5, quarter: 6, tug: 3, nova: 4, ...ENV_WAIT };
const LIFE = { acid: 14, slime: 16, air: 30, tumor: 45, rot: 40 };
const side = (b) => (b < 8 ? 0 : b < 11 ? 1 : b < 14 ? 2 : 3);
let hotM, rockM;

export class Combos {
  constructor(G) { this.G = G; this.found = {}; try { const s = JSON.parse(localStorage.meatCombos || '{}'); for (const c of COMBOS) if (s[c.id] > 0) this.found[c.id] = Math.floor(s[c.id]); } catch { } this.reset(); }
  reset() { this.marks = []; this.jobs = []; this.next = {}; this.busy = false; this.adren = 0; this.doses = []; this.acc = 0; this.pull = 0; this.drawn = null; }
  get count() { return COMBOS.filter((c) => this.found[c.id]).length; }
  // ---------- what is on the body
  mark(type, a, d = .035) {
    const m = this.marks.find((x) => x.type === type && x.label === a.label && x.rest.distanceTo(a.rest) < d); if (m) { m.end = this.G.time + LIFE[type]; return m; }
    if (this.marks.length > 110) this.marks.shift(); const n = { type, rest: a.rest.clone(), r: .07, label: a.label, end: this.G.time + LIFE[type] }; this.marks.push(n); return n;
  }
  unmark(type, rest, d) { this.marks = this.marks.filter((m) => m.type !== type || m.rest.distanceTo(rest) > d); }
  take(type) { const l = this.marks.filter((m) => m.type === type); this.marks = this.marks.filter((m) => m.type !== type); return l; }
  near(type, rest, label, d) { for (const m of this.marks) if (m.type === type && m.rest.distanceTo(rest) < d && this.G.ch.resolve(m) && m.label === label) return m; return null; }
  cold(p, r = .05) { const v = this.G.ch.vox, q = new V3(); for (let k = 0; k < 18; k++) { q.copy(p); if (k) q.add(rv(r)); const i = v.vox(q); if (i >= 0 && v.frost[i] > 105 && v.sdf[i] < .01) return true; } return false; }
  thaw(p, r) { const v = this.G.ch.vox, [x0, x1, y0, y1, z0, z1] = v.range(p, r), q = new V3(), o = v.vox(new V3(0, 1, 0)), sy = v.vox(new V3(0, 1.006, 0)) - o, sz = v.vox(new V3(0, 1, .006)) - o; for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = x + sy * y + sz * z; if (v.frost[i] && v.posOf(i, q).distanceTo(p) < r) v.frost[i] = 0; } v.markDirty(x0, y0, z0, x1, y1, z1); }
  // frozen places on a piece
  ice(p, n) { const v = this.G.ch.vox, out = []; for (let k = 0; k < 4000 && out.length < n; k++) { const i = p.vox[Math.random() * p.vox.length | 0]; if (v.frost[i] > 105 && v.sdf[i] < 0 && v.sdf[i] > -.01 && v.label[i] === p.label) { const rest = v.posOf(i, new V3()); if (out.every((o) => o.rest.distanceTo(rest) > .028)) out.push({ rest, label: p.label }); } } return out; }
  metal(kinds, label, rest, d) { return this.G.ch.att.filter((a) => !a.dead && kinds.has(a.by) && !a.eye && a.jaw === undefined && (label === undefined || a.label === label) && (!rest || a.rest.distanceTo(rest) < d)); }
  fungi(label, rest, d) { return this.G.ch.att.filter((a) => a.fungus && !a.dead && (label === undefined || a.label === label) && (!rest || a.rest.distanceTo(rest) < d)); }
  has(a) { return !a.dead && this.G.ch.att.includes(a); }
  drop(a) { const ch = this.G.ch; if (a.obj) ch.root.remove(a.obj); a.dead = true; ch.att = ch.att.filter((x) => x !== a); }
  // ---------- tools for the reactions
  // turn a place on the body into a damage target
  at(a) { const ch = this.G.ch, t = { rest: a.rest.clone(), r: .06, label: a.label }; if (!ch.resolve(t)) return null; const piece = ch.pieces.get(t.label), body = ch.bodyOf(t); if (!body || piece.org) return null; return { piece, body, bone: body.bone, own: t.bone, rest: t.rest, rdir: ch.vox.grad(t.rest.x, t.rest.y, t.rest.z, new V3()).negate(), point: body.toWorld(t.rest, new V3()) }; }
  out(t) { return t.rdir.clone().negate().applyQuaternion(t.body.q); }
  ball(a, r, o = {}) { const t = this.at(a); if (t) this.G.ch.sphere(t, t.rest.clone(), r, { rag: .6, bone: .6, boneShift: .03, spd: 3.5, gore: 1, ...o }); return t; }
  cook(a, r, o = {}) { return this.ball(a, r, { burn: 250, blood: 0, bleed: 0, cauterize: true, gore: .12, bone: .3, spd: 1, ...o }); }
  iceBall(a, r) { const { fx, audio } = this.G; fx.ice = true; const t = this.ball(a, r, { bone: 1, noShatter: 1, bleed: 0, blood: 0, cauterize: true, spd: 4.5, gore: 1.4, rag: .8 }); fx.ice = false; if (t) { fx.smoke(t.point, .1, 0xbcd8e8, .25); audio.shatter(); } return t; }
  mini(p, r) { const { fx, audio, ch } = this.G; for (let i = 0; i < 26; i++) fx.flame(p, rv(2.2), rnd(.05, .14), .4); fx.sparks(p, UP, 16, 4); fx.flash(p, 0xffa050, 16, 9); audio.noise(.5, 1200, .5, .9, 'lowpass', 60); ch.blast(p, r, { impulse: 9, burn: 110, spd: 5, bleed: .5, bone: .7, gore: .7 }); }
  ignite(a, life) { const ch = this.G.ch, f = { rest: a.rest.clone(), r: .04, label: a.label, life }; if (ch.fires.length < 60 && ch.resolve(f)) ch.fires.push(f); }
  skewer(t, d, len, r) { const { ch } = this.G; t.rdir = d; ch.tube(t, t.rest.clone().addScaledVector(d, -.02), t.rest.clone().addScaledVector(d, len), r, { bone: 1, bleed: .6, spd: 5, owners: [...new Set([...ADJ[t.own], ...ADJ[t.bone]])] }); }
  steel(p, v, k = 1) { this.G.fx.gib(p, v, new V3(.0025 * k, .0025 * k, .03), [.5, .5, .52]); }
  after(t, f) { this.jobs.push({ t, f, src: this.G.src || this.G.w.cur }); }
  each(list, gap, f) { list.forEach((x, i) => this.after(i * gap, () => f(x, i))); }
  over(sec, gap, f) { for (let t = 0; t < sec; t += gap) this.after(t, f); }
  fire(id, f) {
    const { G } = this; this.next[id] = G.time + (WAIT[id] || 1.2); const first = !this.found[id]; this.found[id] = (this.found[id] || 0) + 1; try { localStorage.meatCombos = JSON.stringify(this.found); } catch { }
    G.score(first ? 1000 : 250); this.show?.(BY[id], first); this.after(0, f);
  }

  // ---------- triggers
  // h: {piece, rest?, rdir, own, f?}; rest: where; o: {w, n, blast, cold, cau}
  hit(h, rest, o = {}) {
    const { G } = this, w = o.w || G.src || G.w?.cur; if (this.busy || !w || !h.piece || h.piece.org || !G.ready || G.paused) return;
    const { ch, fx, audio } = G, L = h.piece.label, p = { rest: rest.clone(), label: L }, bomb = !!o.blast && BOMB.has(w), burns = FIRE.has(w);
    if (LIFE[w] && w !== 'tumor') this.mark(w, p);
    // find() says whether the set-up is there, and hands it to the reaction
    const is = (id, find, f) => { if (this.next[id] > G.time) return false; const r = find(); if (!r) return false; this.fire(id, () => f(r)); return true; }, yes = () => true;
    const cold = COLD.has(w) && (o.cold ?? this.cold(rest)), zaps = w === 'tesla' || w === 'storm';
    if (this.envHit(h, p, w, o, is, cold)) return;
    if (cold) {
      if (HEAVY.has(w) && is('shatter', yes, () => this.shatter(p))) return;
      if ((burns || w === 'steam') && is('thermal', yes, () => this.thermal(p))) return;
      if (zaps && is('supercon', yes, () => this.supercon(h.piece))) return;
      if (TEETH.has(w) && is('snow', yes, () => this.snow(p))) return;
    }
    if (w === 'cryo') {
      const pools = () => ch.acid.filter((a) => a.lava && a.label === L && a.rest.distanceTo(rest) < .3), flames = () => ch.fires.filter((f) => f.label === L && f.rest.distanceTo(rest) < .35);
      if (is('stone', () => pools().some((a) => a.rest.distanceTo(rest) < .1) && pools(), (l) => { ch.acid = ch.acid.filter((a) => !l.includes(a)); this.each(l.slice(0, 9), .08, (a) => this.rock(a)); })) return;
      if (is('quench', () => flames().filter((f) => f.rest.distanceTo(rest) < .13).length > 1 && flames(), (l) => this.quench(l))) return;
    }
    if ((burns || w === 'laser') && is('redhot', () => this.metal(LODGED, L, rest, .16).length && this.metal(LODGED, L).slice(0, 14), (l) => this.redhot(l))) return;
    if (burns) {
      if (is('fireball', () => this.near('air', rest, L, .17), (m) => this.fireball(m))) return;
      if (is('noose', () => ch.att.find((a) => a.by === 'vine' && a.flesh && a.label === L && a.rest.distanceTo(rest) < .24), (a) => this.noose(a))) return;
      if (is('grease', () => this.near('slime', rest, L, .16), () => this.grease())) return;
      if (is('swarm', () => G.w.ents.find((e) => e.swarm && !e.fire && e.age < 12), (e) => { e.fire = 1; e.age = Math.min(e.age, 3); audio.noise(.8, 800, .5, .8, 'lowpass', 200); })) return;
    }
    if ((burns || bomb) && is('dust', () => this.fungi(L, rest, .3).length && this.fungi().slice(0, 14), (l) => this.dust(l, rest))) return;
    if (bomb) {
      if (is('nova', () => G.w.ents.find((e) => e.hole && e.age < 3.2 && e.m.position.distanceTo(o.blast) < 1.3), (e) => this.nova(e))) return;
      if (is('shrapnel', () => { const l = this.metal(NAILS, L, rest, .5); return l.length > 1 && l.slice(0, 14); }, (l) => this.shrapnel(l))) return;
      if (is('rain', () => this.near('acid', rest, L, .34), () => this.rain(h.piece, p.rest))) return;
      if (is('chain', () => this.near('tumor', rest, L, .4), () => this.chain(p.rest))) return;
    }
    if (zaps) {
      if (is('rod', () => { const l = this.metal(LODGED); return l.length > 1 && l.slice(0, 16); }, (l) => this.rod(l))) return;
      if (is('conductor', () => { const l = ch.em.filter((e) => e.label === L && e.rate > .2); return l.length > 4 && l; }, (l) => this.conductor(l))) return;
    }
    if (HEAVY.has(w) && is('driven', () => { const l = this.metal(NAILS, L, rest, .1); return l.length && l.slice(0, 8); }, (l) => this.driven(l, h.rdir.clone()))) return;
    if (BLUNT.has(w) && is('brittle', () => this.near('acid', rest, L, .11), () => this.brittle(p, h.rdir.clone()))) return;
    if ((SHARP.has(w) && !o.blast) && is('pop', () => this.near('air', rest, L, .17), (m) => this.pop(m))) return;
    if (BLADE.has(w) && is('butter', () => this.near('acid', rest, L, .12), () => this.butter(p, h))) return;
    if (BUGS.has(w) && is('frenzy', () => { const l = ch.em.filter((e) => e.label === L && e.rate > .4 && !BUGS.has(e.by) && e.rest.distanceTo(rest) < .22); return l.length && l; }, (l) => this.frenzy(l))) return;
    if (w === 'loom' && is('overgrowth', () => this.fungi(L, rest, .22).length, () => this.overgrowth(h.piece, p.rest))) return;
    if (w === 'winch') {
      if (is('tug', () => ch.att.find((a) => a.by === 'trap' && a.label === L && a.bone > 4 && a.rest.distanceTo(rest) < .42), (a) => this.tug(a))) return;
      if (is('apart', () => this.near('rot', rest, L, .14), () => this.after(.5, () => { const b = ch.binds.find((x) => x.label === L && x.rest.distanceTo(p.rest) < .1); if (b) G.w.tear(b); }))) return;
    }
    if (this.adren > G.time && ch.alive && o.n > 25 && !o.cau && !burns && w !== 'acid' && w !== 'cryo') is('pressure', yes, () => this.pressure(h, p));
  }
  // a weapon that works on flesh without damaging it
  touch(w, piece, rest) { if (piece) this.hit({ piece, rdir: new V3(0, 0, -1) }, rest, { w }); }
  thunder() { const { ch } = this.G; if (!this.busy && !(this.next.aftershock > this.G.time) && this.env('quake')) this.fire('aftershock', () => this.aftershock()); if (this.busy || this.next.resonance > this.G.time) return; const pts = []; for (const p of ch.pieces.values()) if (!p.org) pts.push(...this.ice(p, 22)); if (pts.length > 1) this.fire('resonance', () => { this.G.audio.tone(1.2, 1900, 3800, .12); this.each(pts.slice(0, 26), .045, (a) => { if (this.iceBall(a, rnd(.034, .05))) this.G.shake(.15); }); }); }
  dose() { const { G } = this, t = G.time; this.adren = t + 20; this.doses = this.doses.filter((x) => t - x < 8); this.doses.push(t); if (this.doses.length < 3 || !G.ch.alive) return; this.doses = []; if (G.ch.organ('heart')?.org.in) this.fire('overdose', () => this.overdose()); }
  pumped(a, piece) { this.mark('air', a, .12); if (this.busy || this.next.balloon > this.G.time || !this.G.w.ents.some((e) => e.hemo)) return; this.fire('balloon', () => this.balloon(piece.label)); }

  // ---------- reactions: ice
  shatter(p) {
    const { G } = this, t = this.at(p); if (!t) return; const limb = t.own > 4, B = BONES[t.own], pts = [], len = B.a.distanceTo(B.b), k0 = p.rest.clone().sub(B.a).dot(B.dir);
    for (let i = 0; i < 8; i++) { const rest = p.rest.clone(); if (limb) rest.copy(B.a).addScaledVector(B.dir, Math.max(.02, Math.min(len, k0 + (i / 7 - .5) * .22))).add(rv(.012)); else rest.add(rv(.07)).addScaledVector(t.rdir, .02); pts.push({ rest, label: p.label }); }
    G.fx.smoke(t.point, .3, 0xcfe4f0, .4); G.shake(.6);
    this.each(pts, .03, (a) => { const q = this.iceBall(a, limb ? B.r * rnd(.8, 1.05) : rnd(.03, .045)); if (!q) return; const n = this.out(q); for (let k = 0; k < 4; k++) G.fx.gib(q.point.clone().add(rv(.03)), n.clone().multiplyScalar(rnd(1, 3)).add(rv(1.4)), new V3(rnd(.01, .026), rnd(.01, .022), rnd(.012, .03)), [.55, .52, .6]); });
  }
  thermal(p) {
    const { G } = this, { ch } = G, t0 = this.at(p); this.thaw(p.rest, .15); G.audio.crack(); G.audio.sizzle(.7); if (t0) { ch.breakBone(t0); for (let i = 0; i < 6; i++) G.fx.smoke(t0.point.clone().add(rv(.1)), .22, 0xd8e0e4, .3); }
    this.over(.6, .07, () => { const t = this.at({ rest: p.rest.clone().add(rv(.07)), label: p.label }); if (!t) return; const w = rv(1).cross(t.rdir).normalize(); ch.slab(t, t.rest.clone(), w, t.rdir, rnd(.04, .08), .026, .0055, { bone: .5, boneShift: .02, bleed: .4, gore: .7, spd: 3, noShatter: 1 }); G.audio.noise(.05, 2600, 4, .6); });
  }
  supercon(piece) { const { G } = this; let q = null; this.each(this.ice(piece, 9), .07, (a) => { const t = this.iceBall(a, .024); if (!t) return; G.fx.arc(q || t.point.clone().add(rv(.2)), t.point, 10, .1, .005); G.fx.flash(t.point, 0x60a0ff, 14); G.audio.zap(); G.ch.shock = 1; q = t.point; }); }
  snow(p) { const { fx } = this.G; this.over(1.3, .09, () => { const t = this.at(p); if (!t) return; for (let i = 0; i < 9; i++) fx.gib(t.point.clone().add(rv(.03)), rv(1.6).setY(rnd(1, 3)), new V3(.006, .006, .006), Math.random() < .35 ? [.62, .18, .2] : [.85, .74, .78]); fx.smoke(t.point, .12, 0xe6c8cc, .3); if (Math.random() < .5) this.iceBall({ rest: p.rest.clone().add(rv(.05)), label: p.label }, .026); }); }
  // ---------- fire
  quench(l) { const { G } = this; G.ch.fires = G.ch.fires.filter((f) => !l.includes(f)); G.audio.sizzle(.9); G.audio.noise(1.2, 3000, .6, .5, 'highpass', 5000, .05); this.each(l.slice(0, 12), .05, (f) => { const t = this.ball(f, rnd(.018, .028), { bone: .1, gore: .5, bleed: .25, rag: .9 }); if (t) for (let i = 0; i < 5; i++) G.fx.smoke(t.point.clone().add(rv(.06)), rnd(.14, .28), 0xd8dde0, .3); }); }
  rock(a) {
    const { G } = this, t = this.at(a); if (!t) return; rockM ||= new THREE.MeshStandardMaterial({ color: 0x17120f, roughness: .85, emissive: 0x3a0a02, emissiveIntensity: .5 });
    G.ch.sphere(t, t.rest.clone(), .02, { bone: .5, rag: .7, cauterize: true, gore: .6, burn: 160 }); const g = new THREE.Group(), n = t.rdir.clone().negate(); for (let i = 0; i < 5; i++) { const l = rnd(.04, .1), m = new THREE.Mesh(new THREE.ConeGeometry(rnd(.007, .014), l, 5), rockM), d = n.clone().add(rv(.6)).normalize(); m.position.copy(d).multiplyScalar(l * .35); m.quaternion.setFromUnitVectors(UP, d); g.add(m); }
    G.ch.attach({ obj: g, rest: t.rest.clone(), r: .05, label: t.piece.label, restM: new THREE.Matrix4().makeTranslation(t.rest.x, t.rest.y, t.rest.z), lost: () => { } }); for (let i = 0; i < 4; i++) G.fx.gib(t.point.clone(), rv(1.5).setY(1.4), new V3(.007, .006, .01), [.08, .06, .05]); G.fx.smoke(t.point, .18, 0xb8b8b8, .35); G.audio.crack(); G.audio.sizzle(.4); G.ch.hurt(.2);
  }
  redhot(l) {
    const { G } = this, { ch } = G; hotM ||= new THREE.MeshStandardMaterial({ color: 0x8a2008, roughness: .6, emissive: 0xff3a08, emissiveIntensity: 2.6 }); for (const a of l) { a.hot = 1; a.obj.traverse((o) => { if (o.isMesh) o.material = hotM; }); }
    this.over(3.6, .1, () => { const a = l[Math.random() * l.length | 0]; if (!this.has(a)) return; const t = this.cook({ rest: a.rest.clone().add(rv(.016)), label: a.label }, rnd(.012, .018)); if (!t) return; ch.vox.paint(a.rest, .05, 'burn', 90); G.fx.smoke(t.point, .07, 0x2a221c, .35); G.fx.sparks(t.point, UP, 3, 1.4, [4, 1.2, .2]); G.audio.sizzle(.35); ch.hurt(.06); });
    this.after(3.8, () => { for (const a of l) if (this.has(a)) { const w = a.lastW; this.drop(a); if (w) this.steel(w, rv(.4)); } });
  }
  fireball(m) { const { G } = this, { ch } = G, t = this.at(m); this.unmark('air', m.rest, .25); if (!t) return; G.fx.boom(t.point); G.audio.boom(); G.shake(1.1); G.room.kick(.15); for (let i = 0; i < 12; i++) { const q = surfacePoint(ch, t.piece, m.rest, .3); if (q) this.ignite(q, rnd(3, 7)); } ch.blast(t.point, .15, { impulse: 24, spd: 7, bleed: .6, burn: 200, gore: 1, bone: .6, boneShift: .04 }); }
  noose(a) {
    const { G } = this, t0 = this.at(a), d = a.bone <= 4 ? UP : BONES[a.bone].dir, ring = []; if (!t0) return; for (let i = 0; i < 60 && ring.length < 14; i++) { const q = surfacePoint(G.ch, t0.piece, a.rest, .2); if (q && Math.abs(q.rest.clone().sub(a.rest).dot(d)) < .035) ring.push(q); } if (!ring.length) ring.push({ rest: t0.rest, label: a.label }); for (const q of ring) this.ignite(q, 5); const c = a.rest.clone();
    this.over(3.2, .13, () => { const q = ring[Math.random() * ring.length | 0], t = this.cook(q, .02, { bone: .8 }); if (!t) return; G.fx.flame(t.point, rv(.4).setY(.8), .1, .5); q.rest.lerp(c, .06); G.audio.sizzle(.3); G.ch.hurt(.06); });
  }
  grease() {
    const { G } = this, { ch, fx } = G; for (const e of G.w.ents) if (e.slime) e.age = Math.max(e.age, 21.5); G.audio.noise(1, 700, .5, 1, 'lowpass', 160); ch.hurt(.5);
    this.each(this.take('slime').slice(-36), .06, (m) => { const t = this.cook(m, .016); if (!t) return; for (let i = 0; i < 2; i++) { const q = surfacePoint(ch, t.piece, m.rest, .09); if (q) this.ignite(q, rnd(5, 9)); } ch.vox.paint(m.rest, .1, 'burn', 150); for (let i = 0; i < 12; i++) fx.flame(t.point.clone().add(rv(.05)), rv(.5).setY(rnd(.4, 1.6)), rnd(.06, .16), .7); fx.flash(t.point, 0xff8020, 9, 5); });
  }
  dust(l, rest) { const { G } = this; l.sort((a, b) => a.rest.distanceTo(rest) - b.rest.distanceTo(rest)); this.each(l, .1, (a) => { if (!this.has(a)) return; const t = this.at(a); this.drop(a); if (!t) return; for (let i = 0; i < 6; i++) G.fx.smoke(t.point.clone().add(rv(.06)), .14, 0x8a7a2a, .3); this.mini(t.point, rnd(.05, .075)); G.shake(.25); }); }
  // ---------- acid and current
  brittle(p, dir) {
    const { G } = this, { ch } = G, t = this.at(p); if (!t) return; this.unmark('acid', p.rest, .08); const limb = t.own > 4, B = BONES[t.own], c = limb ? B.a.clone().addScaledVector(B.dir, p.rest.clone().sub(B.a).dot(B.dir)) : t.rest; t.rdir = dir; ch.breakBone(t);
    ch.sphere(t, c, limb ? Math.max(.05, B.r * 1.2) : .06, { rag: .45, bone: 1, spd: 4.5, gore: 1.4, bleed: .8, owners: [...ADJ[t.own]] }); t.body.impulse(t.point, dir.clone().applyQuaternion(t.body.q).multiplyScalar(14)); G.audio.crack(); G.audio.squish(1); G.shake(.5);
  }
  butter(p, h) { const { G } = this, t = this.at(p); if (!t) return; const f = h.f || G.w.viewFrame({ own: t.own, rdir: h.rdir }, G.shift); G.ch.slab({ ...t, rdir: f.d.clone() }, p.rest.clone().addScaledVector(f.d, .09), f.w, f.d, .15, .15, .0095, { bone: 1, spd: 4, gore: .8, bleed: 1, owners: G.w.owners2({ own: t.own }) }); G.audio.slice(); G.audio.squish(1); G.audio.sizzle(.4); }
  rain(piece, rest) { const { G } = this, { ch } = G; for (let i = 0; i < 18 && ch.acid.length < 40; i++) { const q = surfacePoint(ch, piece, rest, .7); if (!q) continue; ch.acid.push({ rest: q.rest, r: .05, label: q.label, bone: q.bone, life: rnd(2, 3.6), rad: rnd(.012, .018) }); const w = ch.worldOf(q); if (w) G.fx.sparks(w, UP, 8, 2, [.25, 1.6, .12]); } G.audio.sizzle(.8); }
  conductor(l) { const { G } = this; let q = null; this.each(l.slice(0, 10), .07, (e) => { const t = this.ball(e, .015, { burn: 160, bone: .1, gore: .6, bleed: .3 }); if (!t) return; G.fx.arc(q || t.point.clone().add(rv(.25)), t.point, 12, .12, .006); q = t.point; G.fx.flash(t.point, 0xff6080, 10); G.fx.sparks(t.point, UP, 10, 3, [4, .8, 1.6]); G.fx.smoke(t.point, .08, 0x701818, .35); G.ch.shock = 1; G.audio.zap(); }); G.ch.hurt(.5); }
  rod(l) { const { G } = this, { fx } = G; let q = null; this.each(l, .1, (a) => { const t = this.ball(a, .026, { burn: 220, bleed: .25, spd: 4 }); if (!t) return; fx.arc(t.point.clone().add(new V3(rnd(-.4, .4), 1.2, rnd(-.2, .4))), t.point, 16, .16, .009); if (q) fx.arc(q, t.point, 12, .12, .005); q = t.point; fx.flash(t.point, 0x80b0ff, 26); fx.sparks(t.point, UP, 26, 4, [1.6, 2.6, 6]); G.ch.shock = 1; G.ch.hurt(.2); G.audio.zap(); G.audio.noise(.3, 5000, .5, .8, 'lowpass', 200); G.shake(.3); t.body.impulse(t.point, rv(7)); }); }
  // ---------- metal and machines
  driven(l, d) { const { G } = this; this.each(l, .05, (a) => { const t = this.at(a); this.drop(a); if (!t) return; this.skewer(t, d.clone(), .34, .0105); const D = d.clone().applyQuaternion(t.body.q), end = t.point.clone().addScaledVector(D, .22); this.steel(end, D.clone().multiplyScalar(6).add(rv(.6)), 1.6); G.fx.spray(end, D, 36, 5); G.audio.clang(); G.audio.nail(); G.audio.crack(); }); }
  shrapnel(l) { const { G } = this, pts = l.map((a) => ({ a, rest: a.rest.clone(), label: a.label, w: a.lastW?.clone() })); this.each(pts, .035, (m) => { if (this.has(m.a)) this.drop(m.a); const t = this.at(m), w = t?.point || m.w; if (w) { for (let i = 0; i < 3; i++) this.steel(w.clone(), rv(7)); G.fx.sparks(w, UP, 6, 4); } if (!t) return; const n = t.rdir.clone(); for (let i = 0; i < 2; i++) { const d = rv(1).normalize(); if (d.dot(n) < 0) d.negate(); this.skewer(t, d, .3, .009); } G.audio.nail(); }); }
  ripout(l, hole) { const { G } = this; this.each(l.slice(0, 20), .02, (a) => { const q = this.ball(a, rnd(.022, .032), { gore: 1.3, spd: 4, bleed: .6 }); if (this.has(a)) this.drop(a); if (!q) return; const to = hole.m.position.clone().sub(q.point); this.steel(q.point, to.clone().multiplyScalar(4), 1.4); G.fx.spray(q.point, to, 30, 4); G.audio.squish(.8); G.audio.nail(); G.shake(.12); }); }
  tug(a) { const { G } = this, { ch } = G; G.audio.chain(); this.over(1, .1, () => { const t = this.at(a); if (t) { G.fx.spray(t.point, rv(1), 6, 2); ch.hurt(.05); } }); this.after(1.05, () => { const t = this.at(a); if (!t) return; ch.sphere(t, a.rest.clone(), BONES[a.bone].r * 1.15, { rag: .7, bone: 1, spd: 4.5, gore: 1.6, bleed: 1, owners: [...ADJ[a.bone]] }); G.audio.crack(); G.audio.squish(1); G.audio.clang(); G.shake(.6); }); }
  quarter(limbs) { const { G } = this; G.audio.chain(); this.after(.5, () => { for (const e of limbs) if (!e.b.dead) { G.w.tear(e.b); e.done = 1; } G.ch.hurt(1); G.shake(1); }); }
  nova(e) {
    const { G } = this, { ch, fx } = G, c = e.m.position.clone(); G.audio.charge(); e.age = Math.min(e.age, 2.4); this.over(.7, .05, () => { fx.sparks(c.clone().add(rv(.5)), UP, 6, .6, [1.4, 1.8, 6]); for (let i = 0; i < 2; i++) fx.arc(c, c.clone().add(rv(1)), 10, .15, .004); G.shake(.12); });
    this.after(.75, () => { e.age = 9; fx.boom(c); for (let i = 0; i < 90; i++) fx.fire.add(c, rv(1).normalize().multiplyScalar(rnd(2, 6)), rnd(.06, .2), rnd(.3, .7), .5, .7, 2.2, .6); fx.flash(c, 0x90b0ff, 60, 4); G.audio.boom(); G.audio.sonic(); G.shake(1.5); G.room.kick(.4); ch.blast(c, .34, { impulse: 60, burn: 120, spd: 9, bleed: .9, bone: .96, gore: .5 }); ch.hurt(1); });
  }
  // ---------- living things
  chain(rest) { const { G } = this, l = this.take('tumor').sort((a, b) => a.rest.distanceTo(rest) - b.rest.distanceTo(rest)).slice(0, 16); this.each(l, .13, (m) => { const t = this.ball(m, rnd(.036, .05), { gore: 1.6, spd: 5, bleed: .8, bone: .4 }); if (!t) return; G.fx.spray(t.point, this.out(t), 50, 4); G.fx.sparks(t.point, UP, 10, 2.4, [.5, .42, .12]); t.body.impulse(t.point, rv(6)); G.audio.squish(1); G.shake(.25); }); }
  frenzy(l) { const { G } = this; this.drawn = { to: l.map((e) => ({ rest: e.rest.clone(), label: e.label })), end: G.time + 5 }; const to = this.drawn.to; this.over(5, .09, () => { const e = to[Math.random() * to.length | 0], t = this.ball({ rest: e.rest.clone().add(rv(.045)), label: e.label }, rnd(.011, .017), { bone: .15, boneShift: .03, gore: .7, bleed: .12, spd: 2.2, rag: .8 }); if (!t) return; if (Math.random() < .4) G.audio.chitter(); G.fx.spray(t.point, rv(1).setY(.6), 6, 2); G.ch.hurt(.04); }); }
  overgrowth(piece, rest) { const { G } = this, { ch } = G; for (let i = 0; i < 22; i++) { const q = surfacePoint(ch, piece, rest, .65); if (!q) continue; sprout(G.w, q, 2, i * .06); const w = i % 3 ? null : ch.worldOf(q); if (w) G.fx.smoke(w, .14, 0x7a8a3a, .3); } G.audio.heal(); G.audio.squish(.8); }
  // ---------- flesh and blood
  pop(m) { const { G } = this, { ch } = G, t = this.at(m); this.unmark('air', m.rest, .25); if (!t) return; ch.blast(t.point, .14, { impulse: 22, spd: 8, bleed: 1, gore: 1.4, bone: .5, boneShift: .05 }); G.fx.spray(t.point, UP, 90, 5); G.audio.squish(1); G.audio.sonic(); G.shake(.9); ch.hurt(.8); }
  balloon(label) { const { G } = this, { ch } = G; this.over(1.6, .05, () => { const p = ch.pieces.get(label); if (!p) return; for (let i = 0; i < 4; i++) { const q = surfacePoint(ch, p), b = q && ch.bodyOf(q); if (!b) continue; const w = b.toWorld(q.rest, new V3()), n = ch.vox.grad(q.rest.x, q.rest.y, q.rest.z, new V3()).applyQuaternion(b.q); for (let k = 0; k < 7; k++) G.fx.drop(w, n.clone().multiplyScalar(rnd(1.2, 3.4)).add(rv(.25)), rnd(.002, .006)); ch.vox.paint(q.rest, .02, 'blood', 220); } ch.blood = Math.max(0, ch.blood - .05); G.stats.blood += .05; ch.hurt(.05); if (Math.random() < .3) G.audio.squish(.6); }); }
  pressure(h, p) { const { G } = this, { ch } = G, t = this.at(p); if (!t) return; const find = () => ch.em.filter((e) => e.label === t.piece.label && e.rest.distanceTo(p.rest) < .2); let l = find(); if (!l.length) { ch.bleed(t, t.rest, 1, .06); l = find(); } for (const e of l) { e.jet = true; e.rate = 1.5; e.boost = 3.2; e.life = e.max = 12; } G.fx.spray(t.point, this.out(t), 70, 6); G.audio.squish(1); }
  overdose() {
    const { G } = this, { ch } = G; this.over(1.2, .1, () => { ch.shock = 1; ch.hurt(.08); G.audio.thud(.8); });
    this.after(1.25, () => { const q = ch.organ('heart'), host = q?.org.in && ch.pieces.get(q.org.host); if (!host) return; const b = q.body(q.org.def.bone), c = b.c0.clone(); for (const z of [.02, .05, .08, .11]) { const at = c.clone().setZ(c.z + z), t = this.at({ rest: at, label: host.label }); if (t && t.piece === host) { t.rdir = new V3(0, 0, -1); ch.sphere(t, at, .05, { noOrg: 1, rag: .5, bone: 1, spd: 5, gore: .7, bleed: .7 }); } } const hb = ch.hostBody(q.org), n = new V3(0, .2, 1).applyQuaternion(hb ? hb.q : b.q); ch.detach(q, new V3(0, 0, 1)); b.v.addScaledVector(n, 3.4); b.v.y += 1; G.fx.spray(b.p.clone(), n, 90, 5); G.audio.squish(1); G.audio.crack(); G.shake(.8); ch.vital(); });
  }

  // ---------- frame
  update(dt) {
    const { G } = this, { ch } = G, t = G.time; for (const j of this.jobs) j.t -= dt; const due = this.jobs.filter((j) => j.t <= 0);
    if (due.length) { this.jobs = this.jobs.filter((j) => j.t > 0); this.busy = true; const s = G.src; try { for (const j of due) { G.src = j.src; j.f(); } } finally { this.busy = false; G.src = s; } }
    const D = this.drawn; if (D && t > D.end) this.drawn = null; else if (D) for (const e of G.w.ents) if ((e.bug || e.leech) && e.a) { const q = D.to.find((x) => x.label === e.a.label); if (q) e.a.rest.lerp(q.rest, Math.min(1, dt * .9)); }
    this.acc += dt; if (G.paused || this.acc < .12) return; const step = this.acc; this.acc = 0; this.marks = this.marks.filter((m) => m.end > t);
    this.envTick(t);
    // metal near a black hole
    const hole = G.w.ents.find((e) => e.hole && e.age > .05); if (hole && !(this.next.ripout > t)) { const l = this.metal(LODGED).filter((a) => a.by !== 'harpoon' && a.lastW?.distanceTo(hole.m.position) < 1.6); if (l.length > 1) this.fire('ripout', () => this.ripout(l, hole)); }
    // all four limbs hooked
    if (!(this.next.quarter > t)) { const limb = {}; for (const e of G.w.ents) if (e.winch && e.b && !e.b.dead && !e.done && e.b.bone > 4) limb[side(e.b.bone)] ||= e; if (Object.keys(limb).length === 4) this.fire('quarter', () => this.quarter(Object.values(limb))); }
    // pulling on something rotten
    const g = (G.w.cur === 'hand' || G.w.cur === 'hook') && ch.grab; if (!g) { this.pull = 0; return; } const w = ch.worldOf(g); this.pull = w && g.spring.target.distanceTo(w) > .07 ? this.pull + step : 0; if (this.pull > .2 && !(this.next.apart > t) && this.near('rot', g.rest, g.label, .16)) { this.pull = 0; this.fire('apart', () => { if (ch.grab === g) { G.w.tear(g); ch.release(); } }); }
  }
}
Object.assign(Combos.prototype, EnvCombos);

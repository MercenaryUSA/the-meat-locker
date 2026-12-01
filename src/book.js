// The Combo Book: every combo, hidden as ??? until it has been set off once, and the banner that announces them.
import { COMBOS, GROUPS } from './combos.js';
import { LIST } from './weapons.js';
const $ = (i) => document.getElementById(i), mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export function createBook(combos) {
  const dlg = $('book'), body = $('bookb'), fresh = new Set(); let hideT = 0;
  const part = (ids, text) => { const d = mk('div', 'part'), ic = mk('div', 'ic'); for (const id of ids.slice(0, 4)) { const w = LIST.find((x) => x.id === id), im = mk('img'); im.src = w.icon; im.alt = ''; im.title = w.name; ic.append(im); } d.append(ic, mk('span', '', text)); return d; };
  const total = () => { const n = `${combos.count} of ${COMBOS.length}`; $('bookn').textContent = n + ' discovered'; $('bookbar').max = COMBOS.length; $('bookbar').value = combos.count; $('bookm').textContent = n; };
  const render = () => {
    total(); body.replaceChildren(); GROUPS.forEach((name, g) => {
      const list = COMBOS.filter((c) => c.group === g), ul = mk('ul'), h = mk('h2', '', name); h.append(mk('span', '', `${list.filter((c) => combos.found[c.id]).length}/${list.length}`)); body.append(h, ul);
      for (const c of list) {
        const n = combos.found[c.id], li = mk('li', n ? '' : 'un'); ul.append(li); if (!n) { li.append(mk('h3', '', '???'), mk('p', '', 'Not discovered yet')); continue; }
        const t = mk('h3', '', c.name); if (fresh.has(c.id)) t.append(mk('i', 'tag', 'New')); const row = mk('div', 'row'); row.append(part(c.icons, c.a), mk('b', 'plus', '+'), part(c.icons2, c.b)); li.append(t, row, mk('p', '', c.text), mk('small', '', n === 1 ? 'Done once' : `Done ${n.toLocaleString()} times`));
      }
    });
  };
  combos.show = (c, first) => {
    const el = $('cmb'); if (first) { fresh.add(c.id); total(); } else if (el.classList.contains('first') && performance.now() < hideT - 1200) return; // let a discovery be read
    $('cmbn').textContent = c.name; $('cmbt').textContent = first ? c.text : ''; $('cmbk').textContent = first ? 'New combo' : 'Combo'; $('cmbh').hidden = !first; el.classList.toggle('first', first); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); const ms = first ? 4200 : 1600; hideT = performance.now() + ms; setTimeout(() => { if (performance.now() >= hideT - 30) el.classList.remove('on'); }, ms);
  };
  dlg.addEventListener('close', () => { fresh.clear(); });
  // click outside, for browsers without closedby
  if (!('closedBy' in HTMLDialogElement.prototype)) { const out = (e) => { const r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; }; let o = false; dlg.addEventListener('pointerdown', (e) => { o = out(e); }); dlg.addEventListener('pointerup', (e) => { if (o && out(e)) dlg.close(); }); }
  total();
  return { get open() { return dlg.open; }, show() { render(); dlg.showModal(); body.scrollTop = 0; }, close() { dlg.close(); } };
}

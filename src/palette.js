// The colour palette shown with the Paint tab: swatches, any custom colour, brush size and wash.
import { wetM } from './weapons5.js';
const $ = (i) => document.getElementById(i);
const COLORS = [['Black', '#0d0d0f'], ['Charcoal', '#4a4a4f'], ['Grey', '#96979b'], ['White', '#f4f1ea'], ['Maroon', '#6d0f1a'], ['Red', '#d3161b'], ['Coral', '#ff6a5c'], ['Orange', '#f57c0f'], ['Gold', '#e0a526'], ['Yellow', '#ffe12e'], ['Lime', '#a5dc1f'], ['Green', '#2a9a34'], ['Forest', '#145029'], ['Teal', '#0e9590'], ['Cyan', '#35d3f0'], ['Sky', '#6aa9f7'], ['Blue', '#1d4fd8'], ['Navy', '#152457'], ['Violet', '#7030c8'], ['Purple', '#a436c7'], ['Magenta', '#ea2f9c'], ['Pink', '#ffa4c4'], ['Skin light', '#eabf9f'], ['Tan', '#b98455'], ['Brown', '#6a3d1f'], ['Dark brown', '#3a2013']];
export function createPalette(G) {
  const get = (k, d) => { try { return localStorage[k] || d; } catch { return d; } }, put = (k, v) => { try { localStorage[k] = v; } catch { } }, box = $('swatches'), size = $('psize'), custom = $('pcolor');
  const B = G.brush = { hex: '#d3161b', rgb: [211, 22, 27], size: 1 }, btns = new Map();
  const color = (hex, save = true) => { if (!/^#[0-9a-f]{6}$/i.test(hex)) return; hex = hex.toLowerCase(); B.hex = hex; B.rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); wetM.color.set(hex); for (const [h, b] of btns) b.setAttribute('aria-pressed', h === hex); custom.value = hex; custom.parentElement.classList.toggle('on', !btns.has(hex)); if (save) put('meatPaint', hex); };
  const setSize = (v, save = true) => { v = Math.max(50, Math.min(300, Math.round(v / 10) * 10 || 100)); B.size = v / 100; size.value = v; $('psizev').textContent = v + '%'; if (save) put('meatBrush', v); };
  for (const [n, h] of COLORS) { const b = document.createElement('button'); b.type = 'button'; b.title = n; b.setAttribute('aria-label', n); b.style.setProperty('--c', h); b.onclick = () => { color(h); b.blur(); }; btns.set(h, b); box.append(b); }
  custom.addEventListener('input', () => color(custom.value)); custom.addEventListener('change', () => custom.blur()); size.addEventListener('input', () => setSize(+size.value)); size.addEventListener('change', () => size.blur());
  // keys typed while using the controls belong to the controls
  $('pal').addEventListener('keydown', (e) => { if (e.target === size || e.target === custom) e.stopPropagation(); });
  $('pwash').onclick = () => { G.paint.clear(); G.audio.noise(.5, 900, .7, .3, 'bandpass', 2400, .1); $('pwash').blur(); };
  color(get('meatPaint', '#d3161b'), false); setSize(+get('meatBrush', 100), false);
  return { step: (d) => setSize(B.size * 100 + d * (B.size >= 1.5 ? 20 : 10)), show(on) { $('pal').hidden = !on; document.body.classList.toggle('painting', on); } };
}

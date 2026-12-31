// Renders a carousel: template + photos + the person's own words, colours and crops.
import { carousel } from './carousels.js';
import { write, cover, font } from './draw.js';
import { photo } from './fx.js';
import { tape } from './motifs.js';
export const SW = 1080, SHAPES = [['pt', 'Portrait', 1350, '4:5'], ['tall', 'Tall', 1440, '3:4'], ['sq', 'Square', 1080, '1:1']];
export const heightOf = d => SHAPES.find(s => s[0] === d.shape)[2];
export const newDeck = (id, shape = 'pt') => ({ id, shape, pal: [...carousel(id).pal], tx: {}, ts: {}, ph: {}, slides: 0 });
export function layout(d, n, ar = 1.5) { const H = heightOf(d), t = carousel(d.id), r = t.make({ n: Math.max(1, n), H, c: d.pal, ar, slides: d.slides, text: (k, s) => d.tx[k] ?? s }); r.H = H; r.width = r.N * SW; return r; }
export const photoFor = (d, el, ids) => { const o = d.ph[el.i], k = o?.p ? ids.indexOf(o.p) : -1; return k >= 0 ? k : el.i % ids.length; };
const off = document.createElement('canvas');
// get(photo index, original?) returns { im, cut }. Returns hit boxes for the editor.
export function paint(x, d, L, get, ids, from = 0, to = L.width) {
  const hits = [], out = (X, w) => X > to + 260 || X + w < from - 260; for (const e of L.els) {
    if (e.k === 'dr') { if (e.X !== undefined && out(e.X, e.W)) continue; x.save(); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; e.f(x); x.restore(); continue; }
    if (e.k === 'ph') {
      const pi = photoFor(d, e, ids), v = d.ph[e.i] || {}; if (!e.only) hits.push({ k: 'ph', i: e.i, p: pi, box: [e.x, e.y, e.w, e.h], rot: e.about ? 0 : e.rot || 0, of: e.of, st: e.st }); if (out(e.x, e.w)) continue; const src = get(pi, e.orig); x.save();
      if (e.about) { const X = e.cx ?? e.x + e.w / 2; x.translate(X, e.cy); x.rotate(e.rot); x.translate(-X, -e.cy); }
      if (e.card) { const [l, t, r, b] = e.card; x.save(); x.shadowColor = '#0005'; x.shadowBlur = 34; x.shadowOffsetY = 12; x.fillStyle = '#fffdf8'; x.fillRect(e.x - l, e.y - t, e.w + l + r, e.h + t + b); x.restore(); } if (e.mat) { x.save(); x.shadowColor = '#0004'; x.shadowBlur = 40; x.shadowOffsetY = 16; x.fillStyle = '#fff'; x.fillRect(e.x - 26, e.y - 26, e.w + 52, e.h + 52); x.restore(); }
      if (e.diag) { x.beginPath(); x.moveTo(e.x + e.w * .72, e.y); x.lineTo(e.x + e.w, e.y); x.lineTo(e.x + e.w, e.y + e.h); x.lineTo(e.x + e.w * .28, e.y + e.h); x.clip(); }
      photo(x, src, e.x, e.y, e.w, e.h, { ...e, rot: e.about ? 0 : e.rot, v, nocut: v.nocut }); if (e.tape) tape(x, e.x + e.w / 2, e.y - e.card[1], e.w * .32, .04); x.restore(); continue;
    }
    const s = d.tx[e.id] ?? e.s, st = d.ts[e.id] || {}, dx = st.x || 0, dy = st.y || 0, P = c => typeof c === 'number' ? d.pal[c] : c, col = st.c || P(e.c); if (e.hide) { hits.push({ k: 'tx', id: e.id, box: e.hit }); continue; }
    if (out(e.x, e.w)) { hits.push({ k: 'tx', id: e.id, box: [e.x + dx, e.y + dy, e.w, 60], empty: !s.trim() }); continue; }
    let b = [e.x + dx, e.y + dy, e.w, 90]; if (s.trim()) {
      x.save(); if (e.rot) { const cx = e.cx ?? e.x + e.w / 2, cy = e.cy ?? e.y - (e.about || 0); x.translate(cx, cy); x.rotate(e.rot); x.translate(-cx, -cy); } const o = { ...e, rot: 0, f: st.f || e.f, s: e.size * (st.k || 1), h: e.h && e.h * Math.max(1, st.k || 1), c: col, c2: P(e.c2), fx: st.fx === undefined ? e.fx : st.fx };
      if (e.fp !== undefined) { // letters filled with a photo
        const w = e.w + 40, h = (e.h || 400) * Math.max(1, st.k || 1) + 80, k = Math.min(1.4, Math.abs(x.getTransform().a) * 1.2 || 1); off.width = Math.ceil(w * k); off.height = Math.ceil(h * k); const y = off.getContext('2d'); y.scale(k, k); const q = { ...o, c: '#fff', fx: '' }, u = write(y, s, 20, h / 2, e.w, { ...q, va: 'mid' }); const src = get(photoFor(d, { i: e.fp }, ids)); y.globalCompositeOperation = 'source-in'; if (src?.im) cover(y, src.im, 0, u[1], w, u[3], d.ph[e.fp] || {});
        const X = e.x - 20 + dx, Y = e.y - h / 2 + dy; x.save(); x.shadowColor = '#0008'; x.shadowBlur = 18; x.shadowOffsetY = 8; x.lineWidth = 30; x.restore(); write(x, s, e.x + dx, e.y + dy, e.w, { ...o, c: e.edge || '#fff', fx: 'sticker', c2: e.edge || '#fff' }); x.drawImage(off, X, Y, w, h); b = [e.x + dx, Y + u[1], e.w, u[3]];
      } else b = write(x, s, e.x + dx, e.y + dy, e.w, o).slice(0, 4); x.restore();
    } hits.push({ k: 'tx', id: e.id, box: b, rot: 0, empty: !s.trim() });
  } return hits;
}
export const texts = L => { const seen = new Set(); return L.els.filter(e => e.k === 'tx' && !seen.has(e.id) && seen.add(e.id)); };
const NAMES = { t: 'Title', s: 'Small line', e: 'Last slide', f: 'Sign-off', i: 'Issue', m: 'Banner', l1: 'Left label', l2: 'Right label', g: 'Top line', p: 'Price or note', dt: 'Date', d: 'Date line', a: 'Line one', z: 'To', n: 'Name', q: 'Seat', u: 'Time', w: 'Shout', b: 'Line two' };
export const LABEL = id => NAMES[id] || ({ q: 'Quote', c: 'Caption', h: 'Heading', b: 'Text', d: 'Day', p: 'Small line', w: 'Big word', n: 'Number or name', v: 'Stat', k: 'Stat name', l: 'Label', r: 'Label', a: 'Notice', g: 'Heading', i: 'Line' })[id[0]] + ' ' + (id.slice(1).length > 1 && /^[vk]/.test(id) ? id[1] + '.' + (+id[2] + 1) : +id.slice(1) + 1);

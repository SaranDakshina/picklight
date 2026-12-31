// Renders a carousel: template + photos + the person's own words, colours and crops.
import { carousel } from './carousels.js';
import { write, cover, on } from './draw.js';
import { tape, at } from './motifs.js';
export const SW = 1080, SHAPES = [['pt', 'Portrait', 1350, '4:5'], ['tall', 'Tall', 1440, '3:4'], ['sq', 'Square', 1080, '1:1']];
export const heightOf = d => SHAPES.find(s => s[0] === d.shape)[2];
export const newDeck = (id, shape = 'pt') => ({ id, shape, pal: [...carousel(id).pal], tx: {}, ts: {}, ph: {}, slides: 0 });
export function layout(d, n, ar = 1.5) { const H = heightOf(d), t = carousel(d.id), r = t.make({ n: Math.max(1, n), H, c: d.pal, ar, slides: d.slides, text: (k, s) => d.tx[k] ?? s }); r.H = H; r.width = r.N * SW; return r; }
export const photoFor = (d, el, ids) => { const o = d.ph[el.i], k = o?.p ? ids.indexOf(o.p) : -1; return k >= 0 ? k : el.i % ids.length; };
// get(photo index, original?) returns a canvas or image. Returns hit boxes for the editor.
export function paint(x, d, L, get, ids, from = 0, to = L.width) {
  const hits = []; for (const e of L.els) {
    if (e.k === 'dr') { x.save(); e.f(x); x.restore(); continue; }
    if (e.k === 'ph') {
      const pi = photoFor(d, e, ids), v = d.ph[e.i] || {}; hits.push({ k: 'ph', i: e.i, p: pi, box: [e.x, e.y, e.w, e.h], rot: e.rot || 0, of: e.of }); if (e.x > to + 200 || e.x + e.w < from - 200) continue; const im = get(pi, e.orig); x.save(); const cx = e.x + e.w / 2, cy = e.y + e.h / 2; if (e.rot) { x.translate(cx, cy); x.rotate(e.rot); x.translate(-cx, -cy); }
      if (e.card) { const [l, t, r, b] = e.card; x.save(); x.shadowColor = '#0005'; x.shadowBlur = 34; x.shadowOffsetY = 12; x.fillStyle = '#fffdf8'; x.fillRect(e.x - l, e.y - t, e.w + l + r, e.h + t + b); x.restore(); } if (e.mat) { x.save(); x.shadowColor = '#0004'; x.shadowBlur = 40; x.shadowOffsetY = 16; x.fillStyle = '#fff'; x.fillRect(e.x - 26, e.y - 26, e.w + 52, e.h + 52); x.restore(); x.strokeStyle = '#0000001a'; x.lineWidth = 2; x.strokeRect(e.x - 26, e.y - 26, e.w + 52, e.h + 52); }
      x.save(); x.beginPath(); if (e.diag) { x.moveTo(e.x + e.w * .72, e.y); x.lineTo(e.x + e.w, e.y); x.lineTo(e.x + e.w, e.y + e.h); x.lineTo(e.x + e.w * .28, e.y + e.h); } else x.roundRect(e.x, e.y, e.w, e.h, e.r || 0); x.clip(); if (im) cover(x, im, ...(e.of || [e.x, e.y, e.w, e.h]), v); else { x.fillStyle = '#8886'; x.fill(); } x.restore(); if (e.tape) tape(x, cx, e.y - e.card[1], e.w * .32, .04); x.restore(); continue;
    }
    const s = d.tx[e.id] ?? e.s, st = d.ts[e.id] || {}, dx = st.x || 0, dy = st.y || 0, col = st.c || (typeof e.c === 'number' ? d.pal[e.c] : e.c); if (e.hide) { hits.push({ k: 'tx', id: e.id, box: e.hit }); continue; }
    let b = [e.x + dx, e.y + dy, e.w, 90]; if (s.trim()) { x.save(); if (e.rot) { const cx = e.x + e.w / 2, cy = e.y - e.about; x.translate(cx, cy); x.rotate(e.rot); x.translate(-cx, -cy); } const u = write(x, s, e.x + dx, e.y + dy, e.w, { ...e, rot: 0, f: st.f || e.f, s: e.size * (st.k || 1), h: e.h && e.h * Math.max(1, st.k || 1), c: col }); b = u.slice(0, 4); x.restore(); } hits.push({ k: 'tx', id: e.id, box: b, rot: 0, empty: !s.trim() });
  } return hits;
}
export const texts = L => { const seen = new Set(); return L.els.filter(e => e.k === 'tx' && !seen.has(e.id) && seen.add(e.id)); };
export const LABEL = id => ({ t: 'Title', s: 'Small line', e: 'Last slide', f: 'Sign-off', i: 'Issue', v: 'Side title', l1: 'Left label', l2: 'Right label' })[id] || { q: 'Note', c: 'Caption', h: 'Heading', b: 'Text', d: 'Day', p: 'Place' }[id[0]] + ' ' + (+id.slice(1) + (id[0] === 'c' || id[0] === 'h' || id[0] === 'b' ? 1 : 0));

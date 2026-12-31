// Photo effects for templates: shapes, torn paper, duotone and halftone, cut-out stickers, pop-out subjects, textures.
import { cover, put } from './draw.js';
export const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const TAU = Math.PI * 2, mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

// ── textures
let grainTile, creaseTile; const grain0 = () => { if (grainTile) return grainTile; const c = mk(320, 320), x = c.getContext('2d'), d = x.createImageData(320, 320), R = rng(77); for (let i = 0; i < d.data.length; i += 4) { const v = R() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return grainTile = c; };
export function grain(x, X, Y, w, h, a = .1) { x.save(); x.globalAlpha = a; x.globalCompositeOperation = 'overlay'; x.fillStyle = x.createPattern(grain0(), 'repeat'); x.fillRect(X, Y, w, h); x.restore(); }
export function crease(x, X, Y, w, h, a = .5) { // folded, crumpled paper
  if (!creaseTile) { creaseTile = mk(1080, 1080); const c = creaseTile.getContext('2d'), R = rng(12); c.fillStyle = '#808080'; c.fillRect(0, 0, 1080, 1080); for (let i = 0; i < 90; i++) { const px = R() * 1080, py = R() * 1080, an = R() * TAU, L = 120 + R() * 420, W = 30 + R() * 130, v = R() > .5; c.save(); c.translate(px, py); c.rotate(an); const g = c.createLinearGradient(0, 0, 0, W); g.addColorStop(0, v ? '#ffffff3a' : '#0000002e'); g.addColorStop(1, '#80808000'); c.fillStyle = g; c.beginPath(); c.moveTo(-L, 0); c.lineTo(L, 0); c.lineTo(L * .6, W); c.lineTo(-L * .7, W * .8); c.fill(); c.restore(); } }
  x.save(); x.globalAlpha = a; x.globalCompositeOperation = 'overlay'; x.fillStyle = x.createPattern(creaseTile, 'repeat'); x.fillRect(X, Y, w, h); x.restore();
}
// Halftone dots are drawn once in plain memory and reused: a single shape with thousands of circles can overload a browser's graphics process.
const dotTiles = new Map();
export function dots(x, X, Y, w, h, s, c, f = () => .5) {
  const key = [w, h, s].map(v => v.toFixed(1)).join() + c + f; let t = dotTiles.get(key); if (!t) {
    t = document.createElement('canvas'); t.width = Math.ceil(w); t.height = Math.ceil(h); const y = t.getContext('2d', { willReadFrequently: true }); y.fillStyle = c; for (let j = 0, r = 0; j < h; j += s * .866, r++) { y.beginPath(); for (let i = (r & 1) * s / 2; i < w; i += s) { const k = f(i / w, j / h) * s * .62; if (k > .4) { y.moveTo(i + k, j); y.arc(i, j, k, 0, TAU); } } y.fill(); }
    if (dotTiles.size > 11) dotTiles.delete(dotTiles.keys().next().value); dotTiles.set(key, t); } x.drawImage(t, X, Y);
}
export function burst(x, X, Y, R, n, c, a = 0, r0 = 0) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < n; i++) { const p = a + i / n * TAU, q = p + TAU / n / 2; x.moveTo(X + Math.cos(p) * r0, Y + Math.sin(p) * r0); x.lineTo(X + Math.cos(p) * R, Y + Math.sin(p) * R); x.lineTo(X + Math.cos(q) * R, Y + Math.sin(q) * R); x.lineTo(X + Math.cos(q) * r0, Y + Math.sin(q) * r0); } x.fill(); }
export function checker(x, X, Y, w, h, s, a, b) { x.fillStyle = a; x.fillRect(X, Y, w, h); x.fillStyle = b; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); for (let j = 0; j * s < h; j++) for (let i = j & 1; i * s < w; i += 2) x.fillRect(X + i * s, Y + j * s, s + .5, s + .5); x.restore(); }

// ── photo treatments, worked out once per photo and kept
const kept = new WeakMap(); const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function treat(im, tr, a = '#111111', b = '#ffffff') {
  if (!tr || !im.width) return im; let m = kept.get(im); if (!m) kept.set(im, m = {}); const key = tr + a + b; if (m[key]) return m[key]; const k = Math.min(1, 1100 / Math.max(im.width, im.height)), c = mk(im.width * k, im.height * k), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height), p = d.data, A = rgb(a), B = rgb(b), n = p.length, hist = new Uint32Array(256);
  for (let i = 0; i < n; i += 4) { const l = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11 | 0; if (p[i + 3] > 128) hist[l]++; } let t = 0, lo = 0, hi = 255; const T = hist.reduce((s, q) => s + q, 0); for (let i = 0; i < 256; i++) { t += hist[i]; if (t < T * .02) lo = i; if (t < T * .98) hi = i; } const nz = l => Math.max(0, Math.min(1, (l - lo) / Math.max(20, hi - lo)));
  if (tr === 'half') { const s = Math.max(5, c.width / 95), o = mk(c.width, c.height), y = o.getContext('2d'), al = x.getImageData(0, 0, c.width, c.height).data; y.fillStyle = b; y.fillRect(0, 0, o.width, o.height); y.fillStyle = a; y.beginPath(); y.save(); for (let j = 0, r = 0; j < o.height + s; j += s * .866, r++) for (let i = (r & 1) * s / 2; i < o.width + s; i += s) { const q = (Math.min(o.height - 1, j | 0) * c.width + Math.min(c.width - 1, i | 0)) * 4, v = (1 - nz(p[q] * .3 + p[q + 1] * .59 + p[q + 2] * .11)) ** .85 * s * .72; if (v > .5) { y.moveTo(i + v, j); y.arc(i, j, v, 0, TAU); } } y.fill(); y.restore(); if (al.some((v, i) => i % 4 === 3 && v < 250)) { y.globalCompositeOperation = 'destination-in'; y.drawImage(c, 0, 0); } return m[key] = o; }
  for (let i = 0; i < n; i += 4) { let l = nz(p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11); l = l * l * (3 - 2 * l) * .6 + l * .4; for (let j = 0; j < 3; j++) p[i + j] = A[j] + (B[j] - A[j]) * l; } x.putImageData(d, 0, 0); return m[key] = c;
}
// ── cut-outs
export function bbox(c) { let m = kept.get(c); if (!m) kept.set(c, m = {}); if (m.bb) return m.bb; const k = 160 / Math.max(c.width, c.height), s = mk(c.width * k, c.height * k), x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, s.width, s.height); const d = x.getImageData(0, 0, s.width, s.height).data; let a = 1e9, b = 1e9, e = -1, f = -1; for (let j = 0; j < s.height; j++) for (let i = 0; i < s.width; i++) if (d[(j * s.width + i) * 4 + 3] > 90) { a = Math.min(a, i); e = Math.max(e, i); b = Math.min(b, j); f = Math.max(f, j); } if (e < 0) return m.bb = [0, 0, c.width, c.height]; return m.bb = [a / k, b / k, (e - a + 1) / k, (f - b + 1) / k]; }
export function sticker(cut, col = '#ffffff', w = .035) { // the subject with a die-cut edge
  let m = kept.get(cut); if (!m) kept.set(cut, m = {}); const key = 'st' + col + w; if (m[key]) return m[key]; const [bx, by, bw, bh] = bbox(cut), k = Math.min(1, 900 / Math.max(bw, bh)), r = Math.max(bw, bh) * k * w, p = Math.ceil(r + 4), W = bw * k + 2 * p, H = bh * k + 2 * p, s = mk(W, H), y = s.getContext('2d'); y.drawImage(cut, bx, by, bw, bh, p, p, bw * k, bh * k); const f = mk(W, H), z = f.getContext('2d'); z.drawImage(s, 0, 0); z.globalCompositeOperation = 'source-in'; z.fillStyle = col; z.fillRect(0, 0, W, H); const o = mk(W, H), q = o.getContext('2d'); if (w) for (const R of [r, r * .5]) for (let i = 0; i < 28; i++) q.drawImage(f, Math.cos(i / 28 * TAU) * R, Math.sin(i / 28 * TAU) * R); q.drawImage(s, 0, 0); return m[key] = o;
}

// ── outlines a photo can sit in
export function shape(x, n, X, Y, w, h, r = 0) {
  x.beginPath(); const cx = X + w / 2, cy = Y + h / 2;
  if (n === 'circle') x.ellipse(cx, cy, w / 2, h / 2, 0, 0, TAU);
  else if (n === 'arch') { const q = Math.min(w / 2, h * .6); x.moveTo(X, Y + h); x.lineTo(X, Y + q); x.ellipse(cx, Y + q, w / 2, q, 0, Math.PI, TAU); x.lineTo(X + w, Y + h); x.closePath(); }
  else if (n === 'heart') { x.moveTo(cx, Y + h); x.bezierCurveTo(X - w * .32, Y + h * .52, X - w * .02, Y - h * .16, cx, Y + h * .22); x.bezierCurveTo(X + w * 1.02, Y - h * .16, X + w * 1.32, Y + h * .52, cx, Y + h); }
  else if (n === 'star' || n === 'seal' || n === 'flower') { const N = n === 'star' ? 5 : n === 'seal' ? 18 : 8, k = n === 'star' ? .5 : n === 'seal' ? .88 : 0; if (n === 'flower') { for (let i = 0; i <= N * 16; i++) { const a = i / (N * 16) * TAU, q = .91 + .09 * Math.cos(a * N); x.lineTo(cx + Math.cos(a) * w / 2 * q, cy + Math.sin(a) * h / 2 * q); } } else for (let i = 0; i < N * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / N, q = i & 1 ? k : 1; x.lineTo(cx + Math.cos(a) * w / 2 * q, cy + Math.sin(a) * h / 2 * q); } x.closePath(); }
  else if (n === 'blob' || n === 'blob2') { const s = n === 'blob' ? 1 : 2.6; for (let i = 0; i <= 80; i++) { const a = i / 80 * TAU, q = .86 + .08 * Math.sin(a * 3 + s) + .06 * Math.sin(a * 2 + s * 2.3); x.lineTo(cx + Math.cos(a) * w / 2 * q * 1.05, cy + Math.sin(a) * h / 2 * q * 1.05); } x.closePath(); }
  else if (n === 'slant') { const d = w * .16; x.moveTo(X + d, Y); x.lineTo(X + w, Y); x.lineTo(X + w - d, Y + h); x.lineTo(X, Y + h); x.closePath(); }
  else if (n === 'ticket') { const q = h * .09; x.moveTo(X, Y); x.lineTo(X + w, Y); x.lineTo(X + w, cy - q); x.arc(X + w, cy, q, -Math.PI / 2, Math.PI / 2, true); x.lineTo(X + w, Y + h); x.lineTo(X, Y + h); x.lineTo(X, cy + q); x.arc(X, cy, q, Math.PI / 2, -Math.PI / 2, true); x.closePath(); }
  else if (n === 'stamp') { const s = Math.min(w, h) / 14, a = Math.round(w / s / 2) * 2, b = Math.round(h / s / 2) * 2, p = w / a, q = h / b; x.moveTo(X, Y); for (let i = 0; i < a; i += 2) { x.lineTo(X + (i + .5) * p, Y); x.arc(X + (i + 1) * p, Y, p * .5, Math.PI, 0, true); x.lineTo(X + (i + 2) * p, Y); } for (let i = 0; i < b; i += 2) { x.lineTo(X + w, Y + (i + .5) * q); x.arc(X + w, Y + (i + 1) * q, q * .5, -Math.PI / 2, Math.PI / 2, true); x.lineTo(X + w, Y + (i + 2) * q); } for (let i = a; i > 0; i -= 2) { x.lineTo(X + (i - .5) * p, Y + h); x.arc(X + (i - 1) * p, Y + h, p * .5, 0, Math.PI, true); x.lineTo(X + (i - 2) * p, Y + h); } for (let i = b; i > 0; i -= 2) { x.lineTo(X, Y + (i - .5) * q); x.arc(X, Y + (i - 1) * q, q * .5, Math.PI / 2, -Math.PI / 2, true); x.lineTo(X, Y + (i - 2) * q); } x.closePath(); }
  else if (n === 'torn') torn(x, X, Y, w, h, r || 3, 0); else x.roundRect(X, Y, w, h, r);
}
export function torn(x, X, Y, w, h, seed, g) { const R = rng(seed * 97 + 11), s = Math.max(9, Math.min(w, h) / 55), a = s * .75; const e = (x0, y0, x1, y1, nx, ny) => { const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / s)); let d = 0; for (let i = 0; i < n; i++) { d = d * .72 + (R() - .5) * a * 1.5; const q = g + d + (R() - .5) * a * .5; x.lineTo(x0 + (x1 - x0) * i / n + nx * q, y0 + (y1 - y0) * i / n + ny * q); } }; e(X, Y, X + w, Y, 0, -1); e(X + w, Y, X + w, Y + h, 1, 0); e(X + w, Y + h, X, Y + h, 0, 1); e(X, Y + h, X, Y, -1, 0); x.closePath(); }
const shadow = (x, k, a = '#0006') => { x.shadowColor = a; x.shadowBlur = k; x.shadowOffsetY = k * .4; };

/* Draws one photo. src = { im, cut } where cut is the same photo with its background removed, or null.
   o: sh shape, r radius or seed, rot, v pan and zoom, tr treatment [name, dark, light], bd [width, colour], sd shadow,
   st  show the subject as a sticker (falls back to a framed photo), pop  let the subject rise out of the top of the frame, only  subject alone, same framing */
export function photo(x, src, X, Y, w, h, o = {}) {
  let { im, cut } = src || {}; if (!im) { x.save(); shape(x, o.sh, X, Y, w, h, o.r); x.fillStyle = '#8886'; x.fill(); x.restore(); return; } if (o.nocut) cut = null; const v = o.v || {}, cx = X + w / 2, cy = Y + h / 2; x.save(); if (o.rot) { x.translate(cx, cy); x.rotate(o.rot); x.translate(-cx, -cy); }
  const T = q => o.tr ? treat(q, ...o.tr) : q;
  if (o.only) { if (cut) { if (o.up) { x.beginPath(); x.rect(X - w, Y - h * 2, w * 3, h * 2 + h * .5); x.clip(); } over(x, T(cut), X, Y, w, h, v, o); } x.restore(); return; }
  if (o.st && cut) { const s = sticker(T(cut), o.edge || '#ffffff', o.st === true ? .03 : o.st), k = Math.min(w / s.width, h / s.height) * (v.z || 1), W = s.width * k, H = s.height * k; if (o.sd !== 0) shadow(x, o.sd || 26); put(x, s, 0, 0, s.width, s.height, cx - W / 2 - (v.x || 0) * w * .5, (o.base ? Y + h - H : cy - H / 2) - (v.y || 0) * h * .5, W, H); x.restore(); return; }
  const sh = o.st && !o.sh ? 'blob' : o.sh; if (o.st && ['circle', 'flower', 'seal', 'star', 'blob'].includes(sh)) { const q = Math.min(w, h) * .94; Y = o.base ? Y + h - q - h * .04 : Y + (h - q) / 2; X = X + (w - q) / 2; w = h = q; } const bd = o.bd || (o.st && !cut ? [14, o.edge || '#ffffff'] : null), pop = o.pop && cut ? (o.pop === true ? .3 : o.pop) : 0;
  if (sh === 'torn') { x.save(); if (o.sd !== 0) shadow(x, o.sd || 24); x.beginPath(); torn(x, X, Y, w, h, o.r || 3, Math.min(w, h) * .022); x.fillStyle = o.paper || '#fbf8f1'; x.fill(); x.restore(); }
  else if (bd || o.sd) { x.save(); if (o.sd) shadow(x, o.sd); const g = bd ? bd[0] : 0; if (bd && sh && !['circle', 'arch'].includes(sh) && sh !== 'rect') { shape(x, sh, X, Y, w, h, o.r); x.strokeStyle = bd[1]; x.lineWidth = g * 2; x.lineJoin = 'round'; x.stroke(); } else { shape(x, sh, X - g, Y - g, w + 2 * g, h + 2 * g, o.r ? o.r + g : 0); x.fillStyle = bd ? bd[1] : '#fff'; x.fill(); } x.restore(); }
  x.save(); shape(x, sh, X, Y, w, h, o.r); x.clip(); if (o.bg) { x.fillStyle = o.bg; x.fillRect(X, Y, w, h); }
  const F = o.of || [X, Y, w, h], f = pop ? [F[0], F[1] - F[3] * pop, F[2], F[3] * (1 + pop)] : F; if (!(o.bg && cut)) cover(x, T(im), ...f, v); else over(x, T(cut), ...f, v, {}); x.restore();
  if (pop) { x.save(); x.beginPath(); x.rect(X - w, f[1] - h, w * 3, h * pop + h + (!sh || sh === 'rect' ? 2 : h * .5)); x.clip(); over(x, T(cut), ...f, v, {}); x.restore(); } x.restore();
}
function over(x, cut, X, Y, w, h, v, o) { x.save(); if (o.sd) shadow(x, o.sd); cover(x, cut, X, Y, w, h, v); x.restore(); }

// Text and photo helpers shared by carousels and occasion frames.
export const FACES = { sans: ['Figtree Variable', 700], bold: ['Figtree Variable', 850], book: ['Figtree Variable', 500], serif: ['DM Serif Display', 400], poster: ['Bebas Neue', 400], hand: ['Caveat', 700], script: ['Great Vibes', 400], round: ['Fredoka Variable', 600] };
export const font = (f, s) => `${FACES[f][1]} ${s}px "${FACES[f][0]}", system-ui, sans-serif`;
export const LH = { sans: 1.14, bold: 1.02, book: 1.38, serif: 1.04, poster: .92, hand: .98, script: 1.05, round: 1.05 };
function wrap(x, t, w) { const out = []; for (const p of t.split('\n')) { let l = ''; for (const q of p.split(' ')) { const n = l ? l + ' ' + q : q; if (l && x.measureText(n).width > w) { out.push(l); l = q; } else l = n; } out.push(l); } return out; }
// Draws text inside a width (and height, if given), shrinking it until it fits. Returns the box it used.
export function write(x, t, X, Y, w, o = {}) {
  const { f = 'sans', s = 60, c = '#111', al = 'left', h = 1e9, va = 'top', rot = 0, sp = 0, min = .3, stroke } = o; let k = s, L; x.save(); if (rot) { x.translate(X + w / 2, Y); x.rotate(rot); x.translate(-X - w / 2, -Y); }
  for (; ;) { x.font = font(f, k); if ('letterSpacing' in x) x.letterSpacing = sp * k + 'px'; L = wrap(x, t, w); if (k <= s * min || (Math.max(...L.map(l => x.measureText(l).width)) <= w * 1.002 && L.length * k * LH[f] <= h)) break; k *= .95; }
  const lh = k * LH[f], H = L.length * lh, y0 = va === 'top' ? Y : va === 'mid' ? Y - H / 2 : Y - H; x.textAlign = al; x.textBaseline = 'middle'; x.fillStyle = c; const tx = al === 'left' ? X : al === 'right' ? X + w : X + w / 2;
  L.forEach((l, i) => { const y = y0 + (i + .5) * lh + (f === 'poster' ? k * .045 : 0); if (stroke) { x.strokeStyle = c; x.lineWidth = k * .018; x.lineJoin = 'round'; x.strokeText(l, tx, y); } else x.fillText(l, tx, y); }); x.restore(); return [X, y0, w, H, k];
}
export function cover(x, im, X, Y, w, h, v = {}) { // fills a box with a photo; v is the person's own pan and zoom
  const iw = im.width, ih = im.height, z = v.z || 1, k = Math.max(w / iw, h / ih) * z, sw = w / k, sh = h / k, mx = (iw - sw) / 2, my = (ih - sh) / 2; x.drawImage(im, mx + (v.x || 0) * mx, my + (v.y || 0) * my, sw, sh, X, Y, w, h);
}
export const lum = h => [1, 3, 5].reduce((s, i, j) => s + parseInt(h.slice(i, i + 2), 16) * [.299, .587, .114][j], 0) / 255;
export const on = h => lum(h) > .58 ? '#17171a' : '#ffffff';

import { clamp, tex, free, mips, upload, dataTex, lutTex, draw, pass, makeCanvas, MAXTEX } from './gl.js';
// ── blur and edge-aware base layer
export function blurTex(t, frac, f = 0) {
  const m = Math.max(t.w, t.h), r = Math.min(m, clamp(4 / frac, 24, 512)), k = r / m, w = t.w * k, h = t.h * k;
  const s = frac * r; if (r < m * .7) mips(t);
  const a = draw('blur', tex(w, h, f), { u: t, d: [s / r * m / t.w, 0] });
  const b = draw('blur', tex(w, h, f), { u: a, d: [0, s / r * m / t.h] }); free(a); return b;
}
export function baseTex(t, frac = .02, eps = .012) {
  const m = Math.max(t.w, t.h), r = Math.min(m, clamp(4 / frac, 64, 512)); if (r < m * .7) mips(t);
  const a = draw('mom', tex(t.w * r / m, t.h * r / m, 1), { u: t }), b = blurTex(a, frac, 1); free(a);
  const c = draw('ab', tex(b.w, b.h, 1), { u: b, eps }); free(b);
  const d = blurTex(c, frac, 1); free(c); return d;
}
const withBase = (name, t, set, frac, eps) => { const b = baseTex(t, frac, eps), o = pass(name, t, { b, ...set }); free(b); return o; };

// ── LUTs: real 3D colour tables, 33 steps per side
const N3 = 33;
const mk = (id, n, g, p) => ({ id, n, g, p });
export const LOOKS = [
  mk('golden', 'Golden', 'Warm', { ct: .18, sa: .1, sh: [.05, .01, -.05], hi: [.07, .03, -.09], gn: .3 }),
  mk('honey', 'Honey', 'Warm', { ct: .05, sa: -.05, sh: [.09, .05, -.02], hi: [.04, .01, -.12], fd: .06, gn: .5 }),
  mk('sunlit', 'Sunlit', 'Warm', { ga: 1.18, ct: .1, sa: .12, sh: [.03, 0, -.02], hi: [.05, .02, -.04] }),
  mk('peach', 'Peach', 'Warm', { ga: 1.12, sa: -.12, sh: [.07, .02, .04], hi: [.05, -.01, -.02], fd: .08 }),
  mk('ember', 'Ember', 'Warm', { ga: .88, ct: .3, sa: .05, sh: [.06, -.01, -.03], hi: [.08, 0, -.12], gn: .7, bl: .3 }),
  mk('cinema', 'Cinema', 'Bold', { ct: .28, sa: .05, sh: [-.07, .02, .07], hi: [.09, .02, -.08], gn: .5, bl: .6 }),
  mk('vivid', 'Vivid', 'Bold', { ct: .22, sa: .38 }),
  mk('pop', 'Pop', 'Bold', { ga: 1.1, ct: .35, sa: .28, hi: [.02, .01, -.02] }),
  mk('crisp', 'Crisp', 'Bold', { ga: 1.08, ct: .4, sa: -.06, sh: [-.01, 0, .02] }),
  mk('neon', 'Night neon', 'Bold', { ga: .95, ct: .3, sa: .25, sh: [.03, -.05, .1], hi: [.06, -.03, .04], bl: .3 }),
  mk('nordic', 'Nordic', 'Cool', { ga: 1.08, ct: .12, sa: -.28, sh: [-.03, .01, .05], hi: [-.02, .01, .03], gn: .4 }),
  mk('arctic', 'Arctic', 'Cool', { ga: 1.15, sa: -.15, sh: [-.05, .01, .08], hi: [-.04, .01, .05] }),
  mk('ocean', 'Ocean', 'Cool', { ct: .15, sa: .12, sh: [-.06, .03, .06], hi: [-.02, .02, 0], bl: .7 }),
  mk('dusk', 'Dusk', 'Cool', { ga: .9, ct: .12, sa: -.05, sh: [.02, -.02, .11], hi: [.05, -.01, .03], fd: .05 }),
  mk('forest', 'Forest', 'Cool', { ga: .92, ct: .2, sa: -.12, sh: [-.03, .03, .01], hi: [.03, .02, -.05], gn: -.25 }),
  mk('matte', 'Soft matte', 'Soft', { ct: -.12, sa: -.12, fd: .16, sh: [.01, .01, .03] }),
  mk('linen', 'Linen', 'Soft', { ga: 1.18, ct: -.08, sa: -.25, fd: .1, hi: [.03, .01, -.04] }),
  mk('pastel', 'Pastel', 'Soft', { ga: 1.28, ct: -.18, sa: -.08, sh: [.05, .02, .06], hi: [.02, 0, .01] }),
  mk('faded', 'Faded', 'Soft', { ct: -.05, sa: -.32, fd: .22, sh: [.03, .02, 0], hi: [.03, .01, -.06] }),
  mk('film2', 'Film 200', 'Film', { ct: .15, sa: .04, sh: [.01, .02, .04], hi: [.05, .02, -.05], fd: .06, gn: .35 }),
  mk('film4', 'Film 400', 'Film', { ga: 1.08, ct: .08, sa: -.08, sh: [-.02, .04, .03], hi: [.05, .02, -.07], fd: .1, gn: .5 }),
  mk('slide', 'Slide', 'Film', { ga: .94, ct: .38, sa: .2, sh: [-.02, -.01, .04], hi: [.03, .01, -.03] }),
  mk('cross', 'Cross', 'Film', { ct: .3, sa: .08, sh: [-.05, 0, .12], hi: [.05, .07, -.14] }),
  mk('mono', 'Mono', 'B&W', { bw: [.3, .59, .11], ct: .1 }),
  mk('ink', 'Ink', 'B&W', { bw: [.5, .4, .1], ct: .65, ga: .95 }),
  mk('silver', 'Silver', 'B&W', { bw: [.3, .5, .2], ga: 1.12, fd: .12, sh: [.01, .01, .03] }),
  mk('sepia', 'Sepia', 'B&W', { bw: [.35, .55, .1], ct: .08, sh: [.08, .03, -.04], hi: [.03, 0, -.1], fd: .05 }),
];
function lookFn(p) {
  const { ga = 1, ct = 0, sa = 0, sh = [0, 0, 0], hi = [0, 0, 0], fd = 0, gn = 0, bl = 0, bw } = p, lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  return c => {
    if (gn) { const g = Math.max(0, c[1] - Math.max(c[0], c[2])); c = gn > 0 ? [c[0] + g * gn * .55, c[1] - g * gn * .3, c[2] - g * gn * .1] : [c[0] + g * gn * .5, c[1] + g * gn * .2, c[2] - g * gn * .4]; }
    if (bl) { const b = Math.max(0, c[2] - Math.max(c[0], c[1])); c = [c[0] - b * bl * .25, c[1] + b * bl * .4, c[2] - b * bl * .15]; }
    if (bw) { const g = c[0] * bw[0] + c[1] * bw[1] + c[2] * bw[2]; c = [g, g, g]; }
    c = c.map(x => { x = Math.pow(clamp(x, 0, 1), 1 / ga); return ct > 0 ? x + (x * x * (3 - 2 * x) - x) * ct : x + ((.5 + (x - .5) * .45) - x) * -ct; });
    let l = lum(c); c = c.map((x, i) => x + sh[i] * (1 - l) ** 2 + hi[i] * l * l);
    l = lum(c); return c.map(x => { x = l + (x - l) * (1 + sa); return x * (1 - fd) + fd * .55 * (1 - x * .4); });
  };
}
const luts = {};
export function getLut(id) {
  if (luts[id]) return luts[id]; const k = LOOKS.find(x => x.id === id); if (!k) return null;
  if (k.cube) return luts[id] = lutTex(k.cube.n, k.cube.d);
  const f = lookFn(k.p), d = new Uint8Array(N3 ** 3 * 4); let i = 0;
  for (let b = 0; b < N3; b++) for (let g = 0; g < N3; g++) for (let r = 0; r < N3; r++) { const c = f([r / 32, g / 32, b / 32]); for (let j = 0; j < 3; j++) d[i++] = clamp(Math.round(c[j] * 255), 0, 255); d[i++] = 255; }
  return luts[id] = lutTex(N3, d);
}
export function parseCube(txt) {
  let n = 0, one = 0, lo = [0, 0, 0], hi = [1, 1, 1]; const v = [];
  for (let s of txt.split(/\r?\n/)) {
    s = s.trim(); if (!s || s[0] === '#') continue; const w = s.split(/\s+/);
    if (w[0] === 'LUT_3D_SIZE') n = +w[1]; else if (w[0] === 'LUT_1D_SIZE') { n = +w[1]; one = 1; }
    else if (w[0] === 'DOMAIN_MIN') lo = w.slice(1, 4).map(Number); else if (w[0] === 'DOMAIN_MAX') hi = w.slice(1, 4).map(Number);
    else if (/^[-+.\d]/.test(w[0]) && w.length >= 3) v.push(+w[0], +w[1], +w[2]);
  }
  const need = one ? n * 3 : n ** 3 * 3;
  if (n < 2 || v.length < need || v.some(x => !isFinite(x)) || (!one && n > 129)) throw Error('not a cube LUT');
  const unit = lo.every(x => x === 0) && hi.every(x => x === 1), M = !one && unit ? n : N3, d = new Uint8Array(M ** 3 * 4);
  const at = (r, g, b, c) => v[(r + g * n + b * n * n) * 3 + c]; let i = 0;
  for (let b = 0; b < M; b++) for (let g = 0; g < M; g++) for (let r = 0; r < M; r++) {
    const p = [r, g, b].map((x, j) => clamp((x / (M - 1) - lo[j]) / (hi[j] - lo[j]), 0, 1) * (n - 1));
    for (let c = 0; c < 3; c++) {
      let x;
      if (one) { const a = Math.floor(p[c]), e = Math.min(n - 1, a + 1); x = v[a * 3 + c] + (v[e * 3 + c] - v[a * 3 + c]) * (p[c] - a); }
      else if (unit) x = at(r, g, b, c);
      else { x = 0; const a = p.map(Math.floor), f = p.map((q, j) => q - a[j]); for (let k = 0; k < 8; k++) { const q = [0, 1, 2].map(j => Math.min(n - 1, a[j] + (k >> j & 1))); x += at(...q, c) * [0, 1, 2].reduce((w, j) => w * (k >> j & 1 ? f[j] : 1 - f[j]), 1); } }
      d[i++] = clamp(Math.round(x * 255), 0, 255);
    }
    d[i++] = 255;
  }
  return { n: M, d };
}

// ── curves
export function curveTable(pts) {
  const p = pts, n = p.length, dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2]; for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : 2 / (1 / m[i - 1] + 1 / m[i]);
  const out = new Float32Array(256); let k = 0;
  for (let i = 0; i < 256; i++) {
    const x = i / 255; if (x <= p[0][0]) { out[i] = p[0][1]; continue; } if (x >= p[n - 1][0]) { out[i] = p[n - 1][1]; continue; }
    while (x > p[k + 1][0]) k++; const h = dx[k], s = (x - p[k][0]) / h, a = s * s, b = a * s;
    out[i] = clamp((2 * b - 3 * a + 1) * p[k][1] + (b - 2 * a + s) * h * t[k] + (3 * a - 2 * b) * p[k + 1][1] + (b - a) * h * t[k + 1], 0, 1);
  }
  return out;
}

// ── healing: find the best matching nearby patch
export function findPatch(d, w, h, x, y, r, avoid) {
  const cx = x * w, cy = y * h, R = Math.max(3, r * Math.max(w, h)), at = (px, py) => { const i = (clamp(Math.round(py), 0, h - 1) * w + clamp(Math.round(px), 0, w - 1)) * 4; return [d[i], d[i + 1], d[i + 2]]; };
  const ring = (ox, oy, n, k) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return at(ox + Math.cos(a) * R * k, oy + Math.sin(a) * R * k); });
  const A = ring(cx, cy, 16, 1.15), A2 = ring(cx, cy, 16, 1.4); let best = null, bc = 1e18;
  for (const q of [2.3, 3, 4, 5.5]) for (let i = 0; i < 20; i++) {
    const a = i / 20 * 2 * Math.PI, sx = cx + Math.cos(a) * R * q, sy = cy + Math.sin(a) * R * q;
    if (sx < R || sy < R || sx > w - R || sy > h - R) continue;
    let c = q * 40; const B = ring(sx, sy, 16, 1.15), B2 = ring(sx, sy, 16, 1.4);
    for (let j = 0; j < 16; j++) for (let k = 0; k < 3; k++) c += (A[j][k] - B[j][k]) ** 2 + (A2[j][k] - B2[j][k]) ** 2;
    const mid = [...ring(sx, sy, 8, .55), at(sx, sy)]; for (const m of mid) for (let k = 0; k < 3; k++) c += .5 * (m[k] - B[0][k]) ** 2;
    if (avoid.some(s => Math.hypot(s.x * w - sx, s.y * h - sy) < R * 1.7)) c += 4e5;
    if (c < bc) { bc = c; best = [sx, sy]; }
  }
  best ||= [clamp(cx + 2.3 * R, 0, w - 1), cy];
  const avg = (ox, oy, i) => { const s = [0, 0, 0]; let n = 0; for (const da of [-.25, 0, .25]) for (const k of [1.05, 1.2, 1.35]) { const a = i / 8 * 2 * Math.PI + da, c = at(ox + Math.cos(a) * R * k, oy + Math.sin(a) * R * k); c.forEach((q, j) => s[j] += q); n++; } return s.map(q => q / n / 255); };
  const dl = []; for (let i = 0; i < 8; i++) { const a = avg(cx, cy, i), b = avg(...best, i); dl.push(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
  return { x, y, r, f: [(best[0] - cx) / w, (best[1] - cy) / h], d: dl };
}

// ── text and brush masks are drawn on 2D canvases
export const FONTS = [['Clean', '700', 'Figtree Variable', 1.12], ['Classic', '400', 'DM Serif Display', 1.05], ['Poster', '400', 'Bebas Neue', .95], ['Handmade', '700', 'Caveat', .95], ['Label', '700', 'Figtree Variable', 1.35, 'box'], ['Outline', '400', 'Bebas Neue', .95, 'line'], ['Script', '400', 'Great Vibes', 1.1], ['Round', '600', 'Fredoka Variable', 1.08], ['Impact', '400', 'Anton', 1.15], ['Groovy', '400', 'Shrikhand', 1.1], ['Bubble', '400', 'Bagel Fat One', 1.05], ['Neon', '400', 'Monoton', 1.15], ['Marker', '400', 'Permanent Marker', 1.15], ['Typed', '400', 'Special Elite', 1.25]];
function textCanvas(op, w, h) {
  const c = makeCanvas(w, h), x = c.getContext('2d'), f = FONTS[op.st], s = op.size * Math.min(w, h) * .3;
  x.translate(op.x * w, op.y * h); x.rotate(op.rot * Math.PI / 180); x.font = `${f[1]} ${s}px "${f[2]}", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const li = (op.s || '').split('\n'), lh = s * f[3];
  li.forEach((t, i) => {
    const y = (i - (li.length - 1) / 2) * lh;
    if (f[4] === 'box' && t) { const tw = x.measureText(t).width + s * .6; x.fillStyle = op.col; x.beginPath(); x.roundRect ? x.roundRect(-tw / 2, y - s * .66, tw, s * 1.28, s * .18) : x.rect(-tw / 2, y - s * .66, tw, s * 1.28); x.fill(); const n = parseInt(op.col.slice(1), 16), l = (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11; x.fillStyle = op.solid ? op.col : l > 140 ? '#141414' : '#ffffff'; x.fillText(t, 0, y + s * .03); }
    else if (f[4] === 'line') { x.strokeStyle = op.col; x.lineWidth = s * .035; x.lineJoin = 'round'; x.strokeText(t, 0, y); }
    else { x.fillStyle = op.col; x.fillText(t, 0, y); }
  });
  return c;
}
function maskTex(strokes, mode, t) {
  const k = 1024 / Math.max(t.w, t.h), c = makeCanvas(t.w * k, t.h * k);
  const x = c.getContext('2d'); x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, c.width, c.height); x.lineCap = x.lineJoin = 'round'; let r = .02;
  for (const s of strokes) if (s.m === mode || s.v === 0) {
    const g = Math.round(128 + s.v * 127); x.strokeStyle = x.fillStyle = `rgb(${g},${g},${g})`; x.lineWidth = s.r * 2048 * .8; r = s.r; x.beginPath();
    s.p.forEach(([a, b], i) => i ? x.lineTo(a * c.width, b * c.height) : x.moveTo(a * c.width, b * c.height)); if (s.p.length < 2) x.lineTo(s.p[0][0] * c.width + .1, s.p[0][1] * c.height); x.stroke();
  }
  const a = upload(c), b = blurTex(a, clamp(r * .3, .003, .05)); free(a); return b;
}

// ── tools: each run(op, texture) returns a new texture
export const P = (k, n, d = 0, a = -100, b = 100) => ({ k, n, d, a, b });
const Z = [0, 0, 0], hexv = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const styleRun = map => (o, t) => { const s = map(o); return pass('style', t, { mx: 1, sd: 1, bf: [.3, .59, .11], ...s }); };
const VINT = [['Attic', { sh: [.05, .02, -.03], hi: [.05, .01, -.12], sa: -.2, fd: .1 }], ['Seaside', { sh: [-.04, .03, .08], hi: [.06, .03, -.08], sa: -.1, fd: .08 }], ['Rosé', { sh: [.08, 0, .05], hi: [.03, -.02, 0], sa: -.15, fd: .1 }], ['Olive', { sh: [0, .04, -.03], hi: [.05, .05, -.12], sa: -.25, fd: .08 }], ['Tobacco', { sh: [.07, .02, -.05], hi: [.1, .02, -.2], sa: -.3, ct: .15 }], ['Frost', { sh: [0, .02, .1], hi: [-.04, 0, .03], sa: -.3, fd: .12 }]];
const FILM = [['F1', { ct: .15, sh: [0, .02, .04], hi: [.04, .02, -.04] }], ['F2', { ct: .3, sa: -.1 }], ['F3', { fd: .14, sa: -.15, sh: [.02, 0, .04] }], ['F4', { sh: [-.03, .03, .03], hi: [.06, .03, -.08], sa: .05 }], ['F5', { bw: 2, ct: .3 }], ['F6', { bw: 2, fd: .14, sh: [.02, .01, 0] }]];
const RETRO = [['R1', { sh: [.08, 0, .02], hi: [.06, .03, -.1], fd: .1, sd: 1 }], ['R2', { sh: [-.05, .04, .1], hi: [.1, .02, -.08], fd: .06, sd: 2 }], ['R3', { sh: [.1, -.02, .08], hi: [.02, .04, -.06], fd: .12, sd: 3 }], ['R4', { sh: [0, .05, .02], hi: [.1, .08, -.12], sa: -.2, fd: .1, sd: 4.3 }], ['R5', { sh: [.03, .01, .1], hi: [.08, -.02, .02], ct: .15, sd: 5.6 }]];
const GRUN = [['Concrete', { sa: -.6, ct: .25, sd: 1 }], ['Rust', { sa: -.4, sh: [.08, .01, -.04], hi: [.06, -.01, -.12], ct: .3, sd: 2.2 }], ['Moss', { sa: -.45, sh: [-.02, .04, 0], hi: [.03, .05, -.1], ct: .25, sd: 3.7 }], ['Steel', { sa: -.55, sh: [-.03, .01, .08], hi: [-.02, 0, .03], ct: .35, sd: 4.9 }], ['Plum', { sa: -.35, sh: [.05, -.03, .08], hi: [.05, 0, -.04], ct: .25, sd: 6.1 }]];
const BWS = [['Neutral', {}], ['Contrast', { ct: .5 }], ['Bright', { br: .3 }], ['Dark', { br: -.35, ct: .2 }], ['Film', { fd: .12, ct: .25, gr: .3 }]];
const BWF = [['No filter', [.3, .59, .11]], ['Red', [.95, .1, -.05]], ['Orange', [.7, .35, -.05]], ['Yellow', [.5, .5, 0]], ['Green', [.1, .85, .05]], ['Blue', [0, .2, .8]]];
const NOIR = [['N1', { ct: .7, br: -.1 }], ['N2', { ct: .9, br: -.35 }], ['N3', { ct: .5, br: .1, fd: .06 }], ['N4', { ct: .75, br: -.2, sh: [0, .01, .04] }]];
const names = a => a.map(x => x[0]);

export const TOOLS = {
  tune: { n: 'Tune', i: 'sliders-horizontal', g: 'Basics', d: 'Light and colour', p: [P('br', 'Brightness'), P('ct', 'Contrast'), P('sa', 'Saturation'), P('am', 'Ambiance'), P('hi', 'Highlights'), P('sd', 'Shadows'), P('wa', 'Warmth')], run: (o, t) => withBase('tune', t, pc(o, 'br ct sa am hi sd wa'), .03, .015) },
  details: { n: 'Details', i: 'focus', g: 'Basics', d: 'Texture and sharpness', p: [P('st', 'Structure', 25), P('sh', 'Sharpen', 0, 0)], run(o, t) { const a = withBase('loc', t, { dt: Array(3).fill(o.st / 100 * 1.6), mx: 1 }, .012, .006), b = pass('sharp', a, { a: o.sh / 100 }); free(a); return b; } },
  curves: { n: 'Curves', i: 'spline', g: 'Basics', d: 'Precise tone control', ui: 'curves', init: () => ({ c: [0, 1, 2, 3].map(() => [[0, 0], [1, 1]]) }), run(o, t) { const m = curveTable(o.c[0]), d = new Uint8Array(1024); for (let j = 0; j < 3; j++) { const k = curveTable(o.c[j + 1]); for (let i = 0; i < 256; i++) d[i * 4 + j] = Math.round(m[Math.round(k[i] * 255)] * 255); } const k = dataTex(d, 256, 1); const r = pass('curve', t, { k }); free(k); return r; } },
  wb: { n: 'White balance', i: 'thermometer', g: 'Basics', d: 'Fix colour casts', p: [P('te', 'Temperature'), P('ti', 'Tint')], run: (o, t) => pass('wb', t, pc(o, 'te ti')) },
  crop: { n: 'Crop', i: 'crop', g: 'Basics', solo: 1, raw: 1, ui: 'crop', d: 'Drag the corners', init: () => ({ x: 0, y: 0, w: 1, h: 1, R: 0 }), run: (o, t) => pass('crop', t, { r: [o.x, o.y, o.w, o.h] }, t.w * o.w, t.h * o.h) },
  rotate: { n: 'Rotate', i: 'rotate-cw', g: 'Basics', raw: 1, ui: 'rotate', d: 'Straighten or flip', p: [{ ...P('an', 'Straighten', 0, -45, 45), u: '°', s: .5 }], init: () => ({ q: 0, fh: 0, fv: 0 }), run(o, t) { const s = o.q % 2 ? [t.h, t.w] : [t.w, t.h]; return pass('rot', t, { an: o.an * Math.PI / 180, q: o.q, fh: o.fh, fv: o.fv, os: s }, ...s); } },
  persp: { n: 'Perspective', i: 'box', g: 'Basics', solo: 1, raw: 1, grid: 1, d: 'Straighten buildings', p: [P('y', 'Vertical'), P('x', 'Horizontal'), P('s', 'Stretch')], run: (o, t) => pass('persp', t, { x: o.x / 260, y: o.y / 260, s: o.s / 100 }) },
  expand: { n: 'Expand', i: 'expand', g: 'Basics', raw: 1, d: 'Add space around the photo', opt: [['m', ['Mirror', 'Blur', 'White', 'Black']]], p: [P('am', 'Amount', 20, 0)], run(o, t) { const n = 1 + o.am / 100, k = Math.min(1, MAXTEX / (Math.max(t.w, t.h) * n)), b = blurTex(t, .05), r = pass('expand', t, { b, n, m: o.m }, t.w * n * k, t.h * n * k); free(b); return r; } },
  hdr: { n: 'HDR', i: 'mountain', g: 'Style', d: 'Rich detail everywhere', opt: [['m', ['Nature', 'People', 'Fine', 'Strong']]], p: [P('a', 'Strength', 50, 0), P('sa', 'Saturation', 10), P('br', 'Brightness')], run(o, t) { const m = [[.75, 1.3, .03], [.5, .4, .04], [.55, 1.6, .012], [1, 2.4, .035]][o.m]; return withBase('loc', t, { cp: m[0] * o.a / 100, dt: Array(3).fill(m[1] * o.a / 100), sa: o.sa / 100, br: o.br / 100, mx: 1 }, m[2], .02); } },
  drama: { n: 'Drama', i: 'cloud-lightning', g: 'Style', d: 'Moody skies', opt: [['m', ['Drama', 'Bright', 'Dark', 'Extreme']]], p: [P('a', 'Strength', 65, 0), P('sa', 'Saturation', -15)], run(o, t) { const m = [[.5, 1.6, .5, 0], [.6, 1.5, .1, .15], [.35, 1.6, 1, -.15], [.7, 3, .7, 0]][o.m]; return withBase('loc', t, { cp: m[0], dt: Array(3).fill(m[1]), dk: m[2], br: m[3], sa: o.sa / 100, mx: o.a / 100 }, .035, .02); } },
  glow: { n: 'Glow', i: 'sparkles', g: 'Style', d: 'Soft, dreamy light', p: [P('g', 'Glow', 45, 0), P('sa', 'Saturation'), P('wa', 'Warmth', 10)], run(o, t) { const b = blurTex(t, .018), r = pass('glow', t, { b, ...pc(o, 'g sa wa') }); free(b); return r; } },
  tonal: { n: 'Tonal contrast', i: 'contrast', g: 'Style', d: 'Contrast by light level', p: [P('h', 'Highlights', 30, 0), P('m', 'Midtones', 30, 0), P('l', 'Shadows', 30, 0)], run: (o, t) => withBase('loc', t, { dt: [o.l / 40, o.m / 40, o.h / 40], mx: 1 }, .03, .02) },
  vintage: { n: 'Vintage', i: 'lamp', g: 'Style', d: 'Old print colours', opt: [['m', names(VINT)]], p: [P('a', 'Strength', 80, 0), P('br', 'Brightness'), P('sa', 'Saturation'), P('vg', 'Vignette', 35, 0)], run: styleRun(o => { const s = VINT[o.m][1]; return { ...s, mx: o.a / 100, br: o.br / 100, sa: s.sa + o.sa / 100, vg: o.vg / 100 }; }) },
  film: { n: 'Grainy film', i: 'film', g: 'Style', d: 'Analogue grain', opt: [['m', names(FILM)]], p: [P('gr', 'Grain', 40, 0), P('a', 'Style', 70, 0)], run: styleRun(o => ({ ...FILM[o.m][1], gr: o.gr / 100, mx: o.a / 100 })) },
  retro: { n: 'Retrolux', i: 'camera', g: 'Style', d: 'Light leaks and dust', opt: [['m', names(RETRO)]], p: [P('lk', 'Light leak', 50, 0), P('sc', 'Scratches', 25, 0), P('a', 'Style', 80, 0), P('br', 'Brightness'), P('ct', 'Contrast')], run: styleRun(o => { const s = RETRO[o.m][1]; return { ...s, lk: o.lk / 100, sc: o.sc / 100, mx: o.a / 100, br: o.br / 100, ct: (s.ct || 0) + o.ct / 100, gr: .12, vg: .25 }; }) },
  grunge: { n: 'Grunge', i: 'spray-can', g: 'Style', d: 'Rough textures', opt: [['m', names(GRUN)]], p: [P('tx', 'Texture', 50, 0), P('a', 'Style', 75, 0), P('br', 'Brightness', 10), P('sa', 'Saturation')], run: styleRun(o => { const s = GRUN[o.m][1]; return { ...s, tx: o.tx / 100, mx: o.a / 100, br: o.br / 100, sa: s.sa + o.sa / 100, gr: .15, vg: .3 }; }) },
  bw: { n: 'Black & white', i: 'eclipse', g: 'Style', d: 'Classic mono', opt: [['m', names(BWS)], ['f', names(BWF)]], p: [P('br', 'Brightness'), P('ct', 'Contrast'), P('gr', 'Grain', 0, 0)], run: styleRun(o => { const s = BWS[o.m][1]; return { ...s, bw: 1, bf: BWF[o.f][1], br: (s.br || 0) + o.br / 100, ct: clamp((s.ct || 0) + o.ct / 100, -1, 1.2), gr: (s.gr || 0) + o.gr / 100 }; }) },
  noir: { n: 'Noir', i: 'moon', g: 'Style', d: 'Dark film stills', opt: [['m', names(NOIR)]], p: [P('br', 'Brightness'), P('wa', 'Wash', 0, 0), P('gr', 'Grain', 30, 0), P('a', 'Strength', 100, 0)], run: styleRun(o => { const s = NOIR[o.m][1]; return { ...s, bw: 1, br: s.br + o.br / 100, fd: (s.fd || 0) + o.wa / 250, gr: o.gr / 100, vg: .55, mx: o.a / 100 }; }) },
  portrait: { n: 'Portrait', i: 'user-round', g: 'Style', d: 'Smooth skin, soft spotlight', p: [P('sm', 'Skin smoothing', 45, 0), P('sp', 'Spotlight', 20, 0), P('wa', 'Skin tone')], run(o, t) { const k = blurTex(t, .008), r = withBase('portrait', t, { k, ...pc(o, 'sm sp wa') }, .008, .004); free(k); return r; } },
  heal: { n: 'Healing', i: 'bandage', g: 'Touch up', solo: 1, raw: 1, ui: 'heal', d: 'Paint over spots to remove them', p: [P('r', 'Brush size', 30, 1)], init: () => ({ s: [] }), run(o, t) { let a = pass('copy', t); for (const s of o.s) { const b = pass('heal', a, { c: [s.x, s.y], f: s.f, r: Math.max(3, s.r * Math.max(t.w, t.h)), d: s.d }); free(a); a = b; } return a; } },
  brush: { n: 'Brush', i: 'brush', g: 'Touch up', solo: 1, raw: 1, ui: 'brush', d: 'Paint light or colour on', p: [P('v', 'Strength', 40), P('r', 'Brush size', 35, 1)], opt: [['m', ['Light', 'Warmth', 'Saturation', 'Eraser']]], init: () => ({ s: [] }), run(o, t) { if (!o.s.length) return pass('copy', t); const m = [0, 1, 2].map(i => maskTex(o.s, i, t)), r = pass('brush', t, { m0: m[0], m1: m[1], m2: m[2] }); m.forEach(free); return r; } },
  select: { n: 'Selective', i: 'locate-fixed', g: 'Touch up', solo: 1, raw: 1, ui: 'select', d: 'Tap an area to change only that', init: () => ({ s: [] }), run(o, t) { if (!o.s.length) return pass('copy', t); mips(t); const p = [], a = []; for (let i = 0; i < 8; i++) { const s = o.s[i]; p.push(...s ? [s.x, s.y, .04 + s.r / 100 * .42, 0] : [0, 0, 1, 0]); a.push(...s ? [s.br / 100, s.ct / 100, s.sa / 100, s.st / 100] : [0, 0, 0, 0]); } return withBase('select', t, { n: o.s.length, p, a }, .02, .01); } },
  lens: { n: 'Lens blur', i: 'aperture', g: 'Touch up', raw: 1, ui: 'center', d: 'Drag the focus point', opt: [['m', ['Round', 'Band']]], p: [P('bl', 'Blur', 50, 0), P('rd', 'Focus size', 35, 0), P('tr', 'Transition', 40, 0), P('vg', 'Vignette', 0, 0)], init: () => ({ x: .5, y: .5 }), run: (o, t) => pass('lens', mips(t), { c: [o.x, o.y], ln: o.m, bl: o.bl / 100, rd: o.rd / 200, tr: o.tr / 100, vg: o.vg / 100 }) },
  vig: { n: 'Vignette', i: 'circle-dot', g: 'Touch up', post: 1, ui: 'center', d: 'Darken or lighten the edges', p: [P('ou', 'Edges', -45), P('inn', 'Centre'), P('si', 'Size', 45, 0)], init: () => ({ x: .5, y: .5 }), run: (o, t) => pass('vig', t, { c: [o.x, o.y], ...pc(o, 'ou inn si') }) },
  dbl: { n: 'Double exposure', i: 'blend', g: 'Extras', ui: 'dbl', d: 'Blend in a second photo', opt: [['m', ['Lighten', 'Darken', 'Brightest', 'Overlay', 'Mix']]], p: [P('a', 'Opacity', 60, 0)], run(o, t) { const im = o.img && assets.get(o.img); if (!im) return pass('copy', t); const k = upload(im), r = pass('dbl', t, { k: mips(k), ks: [k.w, k.h], a: o.a / 100, m: o.m }); free(k); return r; } },
  text: { n: 'Text', i: 'type', g: 'Extras', post: 1, ui: 'text', d: 'Type, then drag it into place', opt: [['st', names(FONTS)]], p: [P('size', 'Size', 40, 5), { ...P('rot', 'Angle', 0, -180, 180), u: '°' }, P('op', 'Opacity', 100, 0)], init: () => ({ s: 'Your text', col: '#ffffff', x: .5, y: .5 }), run(o, t) { const k = upload(textCanvas({ ...o, size: o.size / 100 }, t.w, t.h)), r = pass('over', t, { k, a: o.op / 100 }); free(k); return r; } },
  frame: { n: 'Frames', i: 'frame', g: 'Extras', post: 1, d: 'Finish with a border', col: o => o.m === 6 || o.m === 4 || o.m === 3, init: () => ({ col: '#e3d4bf' }), opt: [['m', ['White', 'Black', 'Instant', 'Rounded', 'Line', 'Film', 'Colour']]], p: [P('w', 'Width', 35, 5)], run(o, t) { const w = o.w / 100 * .2, b = [[1, 1, 1, 1], [.07, .07, .07], [.97, .96, .94], [1, 1, 1], [1, 1, 1], [.06, .06, .07], hexv(o.col || '#e3d4bf')][o.m]; const i = o.m === 2 ? [w * .6, w * .6, w * .6, w * 2.2] : o.m === 5 ? [w * .35, .06 + w * .5, w * .35, .06 + w * .5] : [w, w, w, w]; return pass('frame', mips(t), { i, co: o.m === 4 || o.m === 3 ? hexv(o.col === '#e3d4bf' ? '#ffffff' : o.col) : b.slice(0, 3), ra: o.m === 3 ? .06 : 0, ty: o.m === 4 ? 1 : o.m === 5 ? 2 : 0 }); } },
};
function pc(o, ks) { const r = {}; for (const k of ks.split(' ')) r[k] = o[k] / 100; return r; }
export const assets = new Map();
TOOLS.look = { n: 'Look', i: 'palette', hid: 1, run(o, t) { const l = getLut(o.id); return l ? pass('lut', t, { l, n: l.n, a: o.a / 100 }) : pass('copy', t); } };
export const newOp = id => { const t = TOOLS[id], o = { t: id }; (t.p || []).forEach(p => o[p.k] = p.d); (t.opt || []).forEach(([k]) => o[k] = 0); return Object.assign(o, t.init?.()); };

// ── formats
export const FORMATS = [['orig', 'Original', 0, 0], ['sq', 'Square', 1080, 1080, '1:1'], ['pt', 'Portrait', 1080, 1350, '4:5'], ['tall', 'Tall', 1080, 1440, '3:4'], ['land', 'Landscape', 1080, 566, '1.91:1'], ['story', 'Story / Reel', 1080, 1920, '9:16']];
export const F0 = { id: 'orig', fit: 0, bg: 'blur', z: 1, x: 0, y: 0 };
export function fmtRun(f, t, max = 1e9) {
  const F = FORMATS.find(x => x[0] === f.id); if (!F || !F[2]) return pass('copy', t);
  const k = Math.min(1, max / Math.max(F[2], F[3])), w = F[2] * k, h = F[3] * k, b = blurTex(t, .04);
  const r = pass('fmt', mips(t), { b, os: [F[2], F[3]], of: [f.x, f.y], zm: f.z, fit: f.fit, bg: f.bg === 'blur' ? 1 : 0, co: f.bg === 'blur' ? Z : hexv(f.bg) }, w, h); free(b); return r;
}
export function fmtLimits(f, sw, sh) { // how far the photo may slide
  const F = FORMATS.find(x => x[0] === f.id), A = F[2] / F[3], B = sw / sh, e = (f.fit === 1) === (A > B) ? [A / B, 1] : [1, B / A];
  return e.map(q => Math.abs(1 - q / f.z) / 2);
}
export function runAll(ops, t) { let a = pass('copy', t); for (const o of ops) { if (!TOOLS[o.t]) continue; const b = TOOLS[o.t].run(o, a); free(a); a = b; } return a; }
export const isPost = o => !!TOOLS[o.t]?.post;
export { hexv };

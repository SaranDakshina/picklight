// Colour tools and the on-device AI tools, added to the same edit list as everything else.
import { TOOLS, P, blurTex, baseTex, hexv, assets, fmtRun, newOp } from './engine.js';
import { pass, upload, free, dispose, mips, clamp } from './gl.js';

import { occ, OCCASIONS, occasionCanvas } from '../templates/occasions.js';

const live = new Map(), occTex = new Map();
export function assetTex(id) { // masks and depth maps stay on the graphics card while in use
  const c = id && assets.get(id); if (!c) return null; let t = live.get(id); if (t) { live.delete(id); live.set(id, t); return t; }
  t = upload(c, true); live.set(id, t); if (live.size > 24) { const [k, old] = live.entries().next().value; live.delete(k); dispose(old); } return t;
}
const px = new Map();
export function sampleAsset(id, x, y) { // average value of a map around a point, 0..1
  const c = assets.get(id); if (!c) return .5; let d = px.get(id); if (!d) { d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); px.set(id, d); if (px.size > 8) px.delete(px.keys().next().value); }
  let s = 0, n = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const X = clamp(Math.round(x * d.width) + i, 0, d.width - 1), Y = clamp(Math.round(y * d.height) + j, 0, d.height - 1); s += d.data[(Y * d.width + X) * 4]; n++; } return s / n / 255;
}
const tint = (hex, amt) => { const c = hexv(hex), l = .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; return c.map(x => (x - l) * amt / 100 * .55); };
export const BANDS = [['Red', '#e5484d'], ['Orange', '#f08a24'], ['Yellow', '#e8c62c'], ['Green', '#46a758'], ['Aqua', '#2cb5b5'], ['Blue', '#3e7bfa'], ['Purple', '#8e5ce6'], ['Magenta', '#d8479e']];
const copy = t => pass('copy', t);
const cutSet = (o, k) => ({ k, ed: o.ed / 100, sf: o.sf / 100 });

Object.assign(TOOLS, {
  grade: { n: 'Colour grade', i: 'palette', g: 'Colour', d: 'Tint shadows, midtones and highlights', ui: 'grade', init: () => ({ c0: '#2f6f8f', c1: '#9a8478', c2: '#f0a35e' }), p: [P('a0', 'Shadows', 35, 0), P('a1', 'Midtones', 0, 0), P('a2', 'Highlights', 35, 0), P('bl', 'Balance')], run: (o, t) => pass('grade', t, { c0: tint(o.c0, o.a0), c1: tint(o.c1, o.a1), c2: tint(o.c2, o.a2), bl: o.bl / 100 }) },
  mix8: { n: 'Colour mixer', i: 'sliders-vertical', g: 'Colour', d: 'Change one colour at a time', ui: 'mix8', init: () => ({ h: Array(8).fill(0), s: Array(8).fill(0), l: Array(8).fill(0) }), run: (o, t) => pass('mix8', t, { hh: o.h.map(x => x / 100), ss: o.s.map(x => x / 100), ll: o.l.map(x => x / 100) }) },
  swap: { n: 'Replace colour', i: 'pipette', g: 'Colour', raw: 1, ui: 'swap', d: 'Tap a colour in the photo', init: () => ({ from: '', to: '#d4301d' }), p: [P('tl', 'Range', 30, 0), P('sf', 'Softness', 35, 0), P('am', 'Strength', 100, 0)], run: (o, t) => o.from ? pass('swap', t, { a: hexv(o.from), b: hexv(o.to), tl: o.tl / 100, sf: o.sf / 100, am: o.am / 100 }) : copy(t) },
  cut: { n: 'Remove background', i: 'scissors', g: 'AI', ai: 'subject', raw: 1, d: 'Keep the subject, change the rest', opt: [['m', ['Transparent', 'Colour', 'Blur', 'Photo']]], col: o => o.m === 1, ui: 'cut', init: () => ({ col: '#ffffff', mask: '' }), p: [P('ed', 'Edge', 8), P('sf', 'Softness', 12, 0)],
    run(o, t) { const k = assetTex(o.mask); if (!k || o.m === 0) return copy(t); const im = o.m === 3 && assetTex(o.img); if (o.m === 3 && !im) return copy(t); const b = o.m === 2 ? blurTex(t, .028) : o.m === 3 ? mips(im) : t, r = pass('cut', t, { ...cutSet(o, k), b, ks: [b.w, b.h], m: o.m === 2 ? 1 : o.m === 3 ? 2 : 0, co: hexv(o.col) }); if (o.m === 2) free(b); return r; } },
  smart: { n: 'Smart select', i: 'mouse-pointer-click', g: 'AI', ai: 'subject', raw: 1, ui: 'smart', d: 'Tap anything to select it, then edit only that', init: () => ({ mask: '', inv: 0, col: '#d4301d' }), p: [P('br', 'Brightness', 15), P('ct', 'Contrast'), P('sa', 'Saturation'), P('wa', 'Warmth'), P('st', 'Structure'), P('ta', 'Recolour', 0, 0)],
    run(o, t) { const k = assetTex(o.mask); if (!k) return copy(t); const b = baseTex(t, .02, .01), q = {}; for (const x of ['br', 'ct', 'sa', 'wa', 'st', 'ta']) q[x] = o[x] / 100; const r = pass('smart', t, { k, b, inv: o.inv, co: hexv(o.col), show: o.show ? 1 : 0, ...q }); free(b); return r; } },
  erase: { n: 'Erase object', i: 'eraser', g: 'AI', solo: 1, raw: 1, ui: 'erase', d: 'Paint over anything to remove it', p: [P('r', 'Brush size', 45, 1)], init: () => ({ s: [] }), run(o, t) { let a = copy(t); for (const s of o.s) { const k = assetTex(s.img); if (!k) continue; const b = pass('patch', a, { k, r: s.r }); free(a); a = b; } return a; } },
  dblur: { n: 'Portrait blur', i: 'focus', g: 'AI', ai: 'depth', raw: 1, ui: 'center', d: 'Tap what should stay sharp', init: () => ({ x: .5, y: .5, depth: '' }), p: [P('bl', 'Blur', 55, 0), P('rg', 'Sharp depth', 25, 0)], run(o, t) { const k = assetTex(o.depth); return k ? pass('dblur', mips(t), { k, f: sampleAsset(o.depth, o.x, o.y), bl: o.bl / 100, rg: o.rg / 100 }) : copy(t); } },
  light: { n: 'Relight', i: 'lightbulb', g: 'AI', ai: 'depth', raw: 1, ui: 'center', d: 'Drag the light around the scene', col: () => true, init: () => ({ x: .3, y: .25, col: '#ffd2a1', depth: '' }), p: [P('it', 'Light', 60, 0), P('am', 'Darken scene', 35, 0), P('hi', 'Distance', 35, 0), P('sp', 'Spread', 45, 0)], run(o, t) { const k = assetTex(o.depth); return k ? pass('light', t, { k, c: [o.x, o.y], co: hexv(o.col), it: o.it / 100, am: o.am / 100, hi: o.hi / 100, sp: o.sp / 100 }) : copy(t); } },
});
export const occasionOp = id => { const o = occ(id); return { id, s: o.s, c0: o.cols[0], c1: o.cols[1], c2: o.cols[2], f: '' }; };
TOOLS.occ = { n: 'Occasion frame', i: 'party', hid: 1, post: 1, ui: 'occ', d: 'Change the words and colours', init: () => occasionOp(OCCASIONS[0].id), run(o, t) {
  const r = occasionCanvas(o, t.w, t.h), { c, q, M } = r; let k = occTex.get(c); if (!k) { k = upload(c, true); occTex.set(c, k); if (occTex.size > 10) { const [a, b] = occTex.entries().next().value; occTex.delete(a); dispose(b); } }
  const a = pass('frame', mips(t), { i: [q.x / M, q.y / M, (t.w - q.x - q.w) / M, (t.h - q.y - q.h) / M], co: hexv(o.c0), ra: 0, ty: 0 }), b = pass('over', a, { k, a: 1 }); free(a); return b; } };
TOOLS.look.i = 'palette';

// Transparent areas travel beside the photo: every op that moves pixels also moves the matte.
const run = (o, t) => TOOLS[o.t].run(o, t);
const moveMatte = { crop: run, rotate: run, persp: run, expand: (o, t) => run({ ...o, m: 3 }, t), frame: (o, t) => run({ ...o, m: o.m === 2 || o.m === 3 || o.m === 4 ? o.m : 0, col: '#ffffff' }, t), text: (o, t) => run({ ...o, col: '#ffffff', solid: 1 }, t) };
export function step(pair, o) {
  if (!TOOLS[o.t]) return pair; if (o.t === 'occ' && pair.a) { const t = pass('cut', pair.t, { k: pair.a, b: pair.t, ks: [1, 1], m: 0, ed: 0, sf: 0, co: hexv(o.c0) }); free(pair.t); free(pair.a); pair = { t, a: null }; } const t = run(o, pair.t); let a = pair.a;
  if (o.t === 'cut') { const k = o.m === 0 && assetTex(o.mask); free(a); a = k ? pass('cut', pair.t, { ...cutSet(o, k), b: pair.t, ks: [1, 1], al: 1 }) : null; }
  else if (a && moveMatte[o.t]) { const b = moveMatte[o.t](o, a); free(a); a = b; }
  free(pair.t); return { t, a };
}
export function stepFmt(pair, f, max) { const t = fmtRun(f, pair.t, max); let a = pair.a; if (a) { const b = fmtRun({ ...f, bg: '#000000' }, a, max); free(a); a = b; } free(pair.t); return { t, a }; }
export const dup = p => ({ t: pass('copy', p.t), a: p.a ? pass('copy', p.a) : null });
export const shared = ['mask', 'depth']; // these belong to one photo, everything else can be shared
export { newOp };

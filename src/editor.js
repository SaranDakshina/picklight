// Editor state and actions. Components read S and call these; bump() re-renders them.
import { useSyncExternalStore } from 'react';
import { clamp, makeCanvas, renderer, surface, MAXTEX, tex, free, dispose, flush, mips, upload, pass, blit, readTex, toCanvas } from './engine/gl.js';
import { LOOKS, TOOLS, FORMATS, F0, FONTS, assets, newOp, getLut, parseCube, findPatch, fmtLimits, isPost } from './engine/engine.js';
import { step, stepFmt, dup, shared } from './engine/tools-extra.js';
import { ask, pixels, mapCanvas } from './ai/ai.js';
import { parse } from './engine/commands.js';
import { newDeck, layout, paint, SW } from './templates/deck.js';
import { carousel, CAROUSELS } from './templates/carousels.js';
import { FACES, font } from './templates/draw.js';
import { occ, OCCASIONS, drawOccasion, occasionOp } from './templates/occasions.js';
import { person } from './templates/people.js';
import { scene } from './samples.js';

export const S = { ph: [], i: 0, all: false, tab: 'templates', deck: null, pick: null, swipe: false, kind: 'car', carG: 'All', occG: 'Festivals', note: null, tool: null, cat: 'All', hist: [], hi: -1, cmp: false, busy: null, toast: null, sheet: null, saved: [], hint: '', picking: null, ready: false, gl: !!renderer, zoom: 1 };
let ver = 0; const subs = new Set(); export const bump = () => { ver++; subs.forEach(f => f()); };
export const useEditor = () => { useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => ver); return S; };
export const uid = () => crypto.randomUUID();
export const cur = () => S.ph[S.i], many = () => S.ph.length > 1, targets = () => S.all ? S.ph : [cur()];
let tT; export function toast(m, act, fn) { S.toast = { m, act, fn }; clearTimeout(tT); tT = setTimeout(() => { S.toast = null; bump(); }, act ? 6500 : 3200); bump(); }

// ── saved work, kept on this device
let db; const idb = f => new Promise((ok, no) => { if (!db) return no(); const t = db.transaction('kv', 'readwrite'), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); });
const put = (k, v) => idb(s => s.put(v, k)).catch(() => {});
const openDb = () => new Promise(ok => { try { const r = indexedDB.open('picklight-pro', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { db = r.result; ok(); }; r.onerror = r.onblocked = () => ok(); } catch { ok(); } });
let sT; const persist = () => { clearTimeout(sT); sT = setTimeout(() => put('state', { deck: S.deck, i: S.i, all: S.all, ph: S.ph.map(({ id, name, ops, fmt }) => ({ id, name, ops, fmt })) }), 400); };
const keepAsset = (c, id = uid(), type = 'image/png') => { assets.set(id, c); c.toBlob(b => b && put('a' + id, b), type, .95); return id; };

export function record() { S.hist.length = S.hi + 1; S.hist.push(Object.assign(S.ph.map(p => ({ p, ops: p.ops, fmt: p.fmt })), { deck: S.deck })); if (S.hist.length > 80) S.hist.shift(); S.hi = S.hist.length - 1; persist(); }
export function go(d) { const h = S.hist[S.hi + d]; if (!h || S.tool || S.busy) return; S.hi += d; const id = cur()?.id; S.ph = h.map(({ p, ops, fmt }) => Object.assign(p, { ops, fmt })); S.deck = h.deck; if (!S.deck) S.pick = null; S.i = Math.max(0, S.ph.findIndex(p => p.id === id)); if (!many()) S.all = false; persist(); refresh(); }

// ── photos in
export async function decode(blob, max) {
  let b; try { b = await createImageBitmap(blob); } catch { b = await new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { ok(i); URL.revokeObjectURL(u); }; i.onerror = () => { no(Error('decode')); URL.revokeObjectURL(u); }; i.src = u; }); }
  const w = b.width || b.naturalWidth, h = b.height || b.naturalHeight, k = Math.min(1, max / Math.max(w, h)), c = makeCanvas(w * k, h * k), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close?.(); return Object.assign(c, { W: w, H: h });
}
async function makePhoto(blob, name, o = {}) { const small = await decode(blob, 480); return { id: uid(), name, blob, small, w: small.W, h: small.H, ops: [], fmt: F0, cv: makeCanvas(1, 1), ...o }; }
export async function addFiles(list) {
  const files = [...list].filter(f => !f.type || f.type.startsWith('image/')); if (!files.length || S.busy) return; if (S.tool) endTool(false);
  let bad = 0, n = 0; const first = !S.ph.length, start = S.ph.length;
  // new photos join in with whatever every other photo already shares
  const sh = many() ? S.ph[0].ops.filter(o => o.g && !TOOLS[o.t].ai && S.ph.every(p => p.ops.some(q => q.k === o.k))) : [], f0 = S.ph[0]?.fmt, fm = many() && S.ph.every(p => p.fmt.id === f0.id) ? { ...f0, x: 0, y: 0, z: 1 } : F0;
  for (const f of files) { if (files.length > 2) { S.busy = { m: `Adding photo ${++n} of ${files.length}`, p: n / files.length }; bump(); } try { const p = await makePhoto(f, (f.name || 'photo').replace(/\.\w+$/, ''), { ops: sh, fmt: fm }); S.ph.push(p); put('b' + p.id, f); } catch { bad++; } }
  S.busy = null; if (bad) toast(`${bad === 1 ? 'One file' : bad + ' files'} could not be opened as a photo`); bump();
  if (S.ph.length === start) return; if (many() && (first || files.length > 1)) S.all = true; else if (!S.all) S.i = S.ph.length - 1; record(); refresh();
}
export function choose(accept, multiple, fn) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.style.display = 'none'; i.className = 'chooser'; document.querySelectorAll('.chooser').forEach(e => e.remove()); document.body.append(i); i.onchange = () => { fn(i.files); i.remove(); }; i.click(); }
export const pickPhotos = () => choose('image/*', true, addFiles);

// ── drawing
let M = null, C = null, raf = 0, dirty = new Set(), mainDirty = false, loading = '', lookJob = null;
export const view = { canvas: null, after: () => {} };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const dropC = () => { if (C) { for (const t of [C.r.t, C.r.a]) if (t) { t.keep = false; free(t); } C = null; } };
const sub = p => { const T = S.tool; if (!T.k) return { list: p.ops, on: true }; const i = p.ops.findIndex(o => o.k === T.k); return i < 0 ? { list: p.ops, on: false } : { list: p.ops.slice(0, i), on: true }; };
export const draftFor = p => ({ ...S.tool.d, ...S.tool.per?.[p.id] });
const runAll = (ops, src) => ops.reduce(step, { t: pass('copy', src), a: null });
function compose(p, src, { tool = false, max = 1e9, cache = false } = {}) {
  const { list, on } = tool && S.tool ? sub(p) : { list: p.ops }, d = on ? draftFor(p) : null, D = d && TOOLS[d.t], pre = list.filter(o => !isPost(o)); let r;
  if (cache) { if (!C || C.id !== p.id || !same(C.pre, pre)) { dropC(); C = { id: p.id, pre, r: runAll(pre, src) }; C.r.t.keep = true; if (C.r.a) C.r.a.keep = true; } r = C.r; } else r = runAll(pre, src);
  if (d && !D.post && d.t !== 'crop') r = step(r, d);
  if (D?.raw) return r; const O = d?.t === 'occ' ? d : list.findLast(o => o.t === 'occ' && occ(o.id)); r = O ? scenic(p, r, O, pre, max) : stepFmt(r, p.fmt, max); for (const o of list) if (isPost(o) && o.t !== 'occ') r = step(r, o); if (d && D.post && d.t !== 'occ') r = step(r, d); return r;
}
// an occasion is one drawn scene with the photo inside it, so it replaces the plain Instagram crop
function scenic(p, r, o, pre, max) {
  const F = FORMATS.find(f => f[0] === p.fmt.id), [W, H] = F?.[2] ? [F[2], F[3]] : [1080, 1350], k = Math.min(1, max / Math.max(W, H)); let im = toCanvas(r.t), cut = null;
  if (r.a) { const d = pixels(im), a = readTex(r.a), y = im.getContext('2d'), q = new Uint8ClampedArray(d.data); for (let i = 3; i < q.length; i += 4) q[i] = a[i - 3]; y.putImageData(new ImageData(q, d.w, d.h), 0, 0); cut = im; const b = makeCanvas(im.width, im.height), z = b.getContext('2d'); z.fillStyle = '#ffffff'; z.fillRect(0, 0, b.width, b.height); z.drawImage(im, 0, 0); im = b; } else if (occ(o.id)?.cut && !o.nocut) cut = cutOut(im, subject(p, pre));
  const c = drawOccasion(o, { im, cut }, Math.round(W * k), Math.round(H * k)), u = upload(c), t = pass('copy', u); free(u); done(r); return { t, a: null };
}
const done = r => { free(r.t); free(r.a); };
const flat = (r, white) => { if (!r.a) return r.t; const q = pass('checker', r.t, { k: r.a, wh: white ? 1 : 0 }); done(r); r.t = q; r.a = null; return q; };
const small = p => p.tt ||= upload(p.small, true);
function drawThumb(p) { const r = compose(p, small(p), { tool: S.all, max: 480 }); blit(flat(r), p.cv); done(r); }
async function loadMain(p) {
  if (loading === p.id) return; loading = p.id; const c = await decode(p.blob, 1600).catch(() => p.small); if (loading !== p.id) return; loading = ''; if (cur() !== p) return;
  dispose(M?.t); dropC(); M = { id: p.id, t: upload(c, true) }; kick();
}
const base = p => { if (M?.id === p.id) return M.t; loadMain(p); return small(p); };
function drawMain() {
  const p = cur(), src = base(p); if (!view.canvas) return; let r;
  if (S.cmp) r = stepFmt({ t: pass('copy', src), a: null }, p.fmt, 1600); else r = compose(p, src, { tool: true, max: 1600, cache: src === M?.t });
  const q = flat(r); blit(q, view.canvas); S.out = [q.w, q.h]; done(r); view.after();
}
export function kick() { if (!renderer) return; if (S.all) S.ph.forEach(p => dirty.add(p)); else mainDirty = true; raf ||= requestAnimationFrame(frame); }
function frame() {
  raf = 0; const t0 = performance.now(); if (!S.ph.length) return; if (mainDirty && !S.all) { mainDirty = false; drawMain(); }
  for (const p of dirty) { dirty.delete(p); if (S.ph.includes(p)) drawThumb(p); if (performance.now() - t0 > 24) break; }
  if (lookJob && !lookJob(t0)) lookJob = null; if (dirty.size || lookJob) raf ||= requestAnimationFrame(frame);
}
export function refresh() { if (deckOn()) view.deck?.(); if (!S.tool) S.ph.forEach(p => dirty.add(p)); S.hint = S.tool && !S.all && ['center', 'text', 'smart', 'cut', 'occ', 'erase', 'heal', 'brush', 'select', 'swap', 'crop'].includes(TOOLS[S.tool.d.t].ui) ? S.tool.d.t === 'cut' ? 'Wrong part? Click the thing to keep' : TOOLS[S.tool.d.t].d : ''; bump(); kick(); }

// look previews are the person's own photo, not stock swatches
let lookTex = null; export function drawLooks(els) {
  const p = S.all ? S.ph[0] : cur(); if (!p || !els.length) return; const r = runAll(p.ops.filter(o => !isPost(o) && o.t !== 'look'), small(p)), a = mips(r.t), A = a.w / a.h;
  if (lookTex) { lookTex.keep = false; free(lookTex); } const sq = pass('crop', a, { r: A > 1 ? [(1 - 1 / A) / 2, 0, 1 / A, 1] : [0, (1 - A) / 2, 1, A] }, 168, 168); done(r); sq.keep = true; lookTex = sq; let i = 0;
  lookJob = t0 => { while (i < els.length) { const c = els[i++], l = c.dataset.id && getLut(c.dataset.id), sv = S.saved.find(x => x.id === c.dataset.id); if (sv) { const q = runAll(sv.edits, sq); blit(q.t, c); done(q); } else { const b = l ? pass('lut', sq, { l, n: l.n, a: 1 }) : pass('copy', sq); blit(b, c); free(b); } if (performance.now() - t0 > 18) return i < els.length; } return false; };
  raf ||= requestAnimationFrame(frame);
}

// ── tools
export const upd = o => { S.tool.d = { ...S.tool.d, ...o }; bump(); kick(); };
export function openTool(id, op, extra = {}) {
  const d = op ? { ...op } : newOp(id); let per; const keys = shared.filter(k => k in d);
  if (keys.length) { per = {}; for (const p of targets()) { const o = op ? p.ops.find(q => q.k === op.k) : null; if (o) per[p.id] = Object.fromEntries(keys.map(k => [k, o[k]])); } }
  S.tool = { d: { ...d, ...extra.set }, k: op?.k, sel: 0, p: TOOLS[id].p?.[0]?.k, per: { ...per, ...extra.per } }; S.zoom = 1; view.reset?.(); refresh();
}
export function endTool(ok) {
  const T = S.tool; if (!T) return; S.picking = null;
  if (ok) { const k = S.all && T.k ? T.k : uid(); for (const p of targets()) { const { show, ...d } = draftFor(p), op = { ...d, k, g: S.all ? 1 : 0 }; if (T.k) { if (p.ops.some(o => o.k === T.k)) p.ops = p.ops.map(o => o.k === T.k ? op : o); } else p.ops = [...p.ops, op]; } }
  S.tool = null; S.zoom = 1; view.reset?.(); if (ok) record(); refresh();
}
function stats(p) { const c = makeCanvas(48, 48), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(p.small, 0, 0, 48, 48); const d = x.getImageData(0, 0, 48, 48).data, l = [], m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) { l.push(.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]); for (let j = 0; j < 3; j++) m[j] += d[i + j] / 2304; } l.sort((a, b) => a - b); return { lo: l[70] / 255, mid: l[1152] / 255, hi: l[2230] / 255, m }; }
export function autoFix(quiet) { // each photo gets the correction it needs
  const k = uid(), T = targets(); for (const p of T) { const s = stats(p), r = s.hi - s.lo, e = clamp(Math.log2(.46 / Math.max(.05, s.mid)), -1, 1); p.ops = [...p.ops.filter(o => !o.auto), { ...newOp('tune'), auto: 1, k, g: S.all ? 1 : 0, br: Math.round(e * 24), ct: Math.round(clamp((.85 - r) * 60, 0, 35)), sa: 8, am: 18, sd: Math.round(clamp((.12 - s.lo) * 160, 0, 20)), hi: s.hi > .95 ? -15 : 0 }]; }
  if (quiet) return; record(); refresh(); toast(T.length > 1 ? `Fixed ${T.length} photos, each to suit` : 'Light and colour fixed');
}
export function autoWb() { const m = stats(cur()).m, te = clamp((m[2] - m[0]) / (.3 * m[0] + .35 * m[2]) * .8, -.7, .7), rr = m[0] * (1 + .3 * te), ti = clamp((m[1] - (rr + m[2] * (1 - .35 * te)) / 2) / (.3 * m[1]) * .8, -.6, .6); upd({ te: Math.round(te * 100), ti: Math.round(ti * 100) }); }
export function cropRatio(R) { const k = R ? R * S.out[1] / S.out[0] : 0; upd(R ? { R, w: Math.min(1, k), h: Math.min(1, 1 / k), x: (1 - Math.min(1, k)) / 2, y: (1 - Math.min(1, 1 / k)) / 2 } : { R: 0 }); }
export const rad = () => (S.tool.d.r / 100) ** 1.5 * .12 / S.zoom + .004 / S.zoom;
const preTex = () => C?.id === cur().id && C.r ? C.r.t : small(cur());
export function healStroke(path) {
  const T = S.tool, r = rad(), a = TOOLS.heal.run(T.d, preTex()), M2 = Math.max(a.w, a.h), pts = [{ x: path[0][0], y: path[0][1] }]; for (const [x, y] of path) { const l = pts[pts.length - 1]; if (Math.hypot((x - l.x) * a.w, (y - l.y) * a.h) > r * M2 * .7) pts.push({ x, y }); }
  let b = a; const s = [...T.d.s]; for (const p of pts.slice(0, 60)) { if (p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1) continue; const q = findPatch(readTex(b), b.w, b.h, p.x, p.y, r, pts); s.push(q); const c = TOOLS.heal.run({ s: [q] }, b); free(b); b = c; } free(b); T.n = [...(T.n || []), T.d.s.length]; upd({ s });
}
export async function secondPhoto() { choose('image/*', false, async fs => { if (!fs[0]) return; try { const c = await decode(fs[0], 1600), id = uid(); assets.set(id, c); put('a' + id, fs[0]); if (S.tool) upd({ img: id }); } catch { toast('That file could not be opened as a photo'); } }); }

// ── AI, all on this device
const maps = new Map(); let stopAi = false;
const SIZE = { subject: 'background', depth: 'depth', pick: 'selection', erase: 'eraser' };
const onAi = (what, pre = '') => ({ load, work, size }) => { if (!S.busy) return; S.busy = { ...S.busy, m: load !== undefined && load < 1 ? `Getting the ${SIZE[what]} AI, first time only (${Math.round(size / 1e6)} MB)` : `${pre}Working on your photo`, p: load !== undefined && load < 1 ? load : null }; bump(); };
async function aiRun(fn, what) {
  if (S.busy) return false; stopAi = false; S.busy = { m: 'Starting the AI', p: null, ai: 1 }; bump();
  try { await fn(); return true; } catch (e) { if (e.message !== 'stopped') { console.error('AI:', e); toast(/fetch|network|download|load/i.test(e.message) ? 'The AI could not be downloaded. Check your connection and try again.' : 'The AI could not finish on this photo.'); } return false; } finally { S.busy = null; bump(); }
}
export const cancelAi = () => { stopAi = true; S.busy = null; bump(); };
async function photoInput(p, upto, max = 1024) { const c = await decode(p.blob, max), t = upload(c), r = runAll(upto.filter(o => !isPost(o)), t), q = toCanvas(r.t); free(t); done(r); return q; }
const geoKey = ops => JSON.stringify(ops.filter(o => ['crop', 'rotate', 'persp', 'expand', 'erase'].includes(o.t)));
async function mapFor(p, what, upto, pre) {
  const key = p.id + what + geoKey(upto); if (maps.has(key)) return maps.get(key); const c = await photoInput(p, upto), r = await ask(what, pixels(c), onAi(what, pre)); if (stopAi) throw Error('stopped');
  const id = keepAsset(mapCanvas(r, what === 'depth' ? 1.5 : 0, c.width, c.height)); maps.set(key, id); return id;
}
export async function openAi(id, set, quiet) { // makes the mask or depth map each photo needs, then opens the tool
  const t = TOOLS[id]; if (!t.ai) return openTool(id); const per = {}, L = targets(), key = t.ai === 'depth' ? 'depth' : 'mask';
  const ok = await aiRun(async () => { let n = 0; for (const p of L) { n++; per[p.id] = { [key]: await mapFor(p, t.ai, p.ops, L.length > 1 ? `Photo ${n} of ${L.length}. ` : '') }; } }); if (!ok) return false;
  if (quiet) { const k = uid(); for (const p of L) p.ops = [...p.ops.filter(o => o.t !== id), { ...newOp(id), ...set, ...per[p.id], k, g: S.all ? 1 : 0 }]; return true; }
  openTool(id, null, { set, per }); if (id === 'smart') flash(); return true;
}
let fT; function flash() { upd({ show: 1 }); clearTimeout(fT); fT = setTimeout(() => { if (S.tool?.d.show) upd({ show: 0 }); }, 900); }
// ── subjects for pop-outs and stickers, found quietly in the background
const seen = new WeakMap(), jobs = new Map();
function soft(mask) { let q = seen.get(mask); if (q) return q; const d = pixels(mask), a = new Uint8ClampedArray(d.data), n = d.w * d.h; let sum = 0, sure = 0; for (let i = 0; i < n; i++) { const v = a[i * 4] / 255; sum += v; sure += v < .15 || v > .85; const t = Math.max(0, Math.min(1, (v - .35) / .4)); a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = 255; a[i * 4 + 3] = t * t * (3 - 2 * t) * 255; } const c = makeCanvas(d.w, d.h); c.getContext('2d').putImageData(new ImageData(a, d.w, d.h), 0, 0); const edge = (from, step, len) => { let k = 0; for (let i = 0; i < len; i++) k += a[(from + i * step) * 4 + 3] > 128; return k / len; }, w = d.w, h = d.h; // a subject that runs off the top or sides would look chopped, so those keep their whole photo
  q = { c, ok: sum / n > .03 && sum / n < .85 && sure / n > .8 && edge(w, 1, w) < .14 && edge(1, w, h) < .45 && edge(w - 2, w, h) < .45 }; seen.set(mask, q); return q; }
function cutOut(im, mask) { if (!mask) return null; const s = soft(mask); if (!s.ok) return null; const c = makeCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(s.c, 0, 0, c.width, c.height); return c; }
function subject(p, ops) { const id = maps.get(p.id + 'subject' + geoKey(ops)); if (id) return id === 'none' ? null : assets.get(id); find(p, ops); return null; }
let warned = false; const again = () => { kick(); view.deck?.(); };
function find(p, ops) { // one job per photo and crop, however often it is asked for
  const key = p.id + 'subject' + geoKey(ops); if (jobs.has(key)) return jobs.get(key); if (maps.has(key)) return Promise.resolve(); const j = (async () => {
    try { const c = await photoInput(p, ops), r = await ask('subject', pixels(c), ({ load, size }) => { const m = load !== undefined && load < 1 ? `Getting the cut-out AI, first time only (${Math.round(load * 100)}% of ${Math.round(size / 1e6)} MB)` : 'Cutting out your subject…'; if (S.note !== m) { S.note = m; bump(); } }); maps.set(key, keepAsset(mapCanvas(r, 0, c.width, c.height))); }
    catch (e) { console.warn('cut-out:', e); maps.set(key, 'none'); if (!warned) { warned = true; toast('Cut-outs need the AI download. Using whole photos for now.'); } } finally { jobs.delete(key); if (!jobs.size) S.note = null; bump(); again(); } })(); jobs.set(key, j); bump(); return j;
}
const flatOps = p => p.ops.filter(o => !isPost(o));
export async function pickAt(x, y, minus) {
  const T = S.tool, p = cur(); T.pts = [...(T.pts || []), [x, y, minus ? 0 : 1]]; const before = T.pts, up = T.k ? p.ops.slice(0, p.ops.findIndex(o => o.k === T.k)) : p.ops;
  const ok = await aiRun(async () => { const c = await photoInput(p, up), r = await ask('pick', { ...pixels(c), points: T.pts, key: p.id + geoKey(up) }, onAi('pick')); if (stopAi) throw Error('stopped'); T.per = { ...T.per, [p.id]: { mask: keepAsset(mapCanvas(r, 1.6, c.width, c.height)) } }; });
  if (!ok) T.pts = before.slice(0, -1); else if (S.tool === T) T.d.t === 'smart' ? flash() : (bump(), kick());
}
export async function pickSubject() { const T = S.tool, p = cur(); T.pts = []; const up = T.k ? p.ops.slice(0, p.ops.findIndex(o => o.k === T.k)) : p.ops; if (await aiRun(async () => { T.per = { ...T.per, [p.id]: { mask: await mapFor(p, 'subject', up, '') } }; })) T.d.t === 'smart' ? flash() : (bump(), kick()); }
export async function eraseStroke(path) {
  const T = S.tool, p = cur(), r = rad(), up = T.k ? p.ops.slice(0, p.ops.findIndex(o => o.k === T.k)) : p.ops;
  await aiRun(async () => {
    const c = await photoInput(p, [...up, T.d], 2400), W = c.width, H = c.height, R = r * Math.max(W, H), xs = path.map(q => q[0] * W), ys = path.map(q => q[1] * H), x0 = Math.min(...xs) - R, x1 = Math.max(...xs) + R, y0 = Math.min(...ys) - R, y1 = Math.max(...ys) + R;
    const side = Math.min(Math.max(256, Math.max(x1 - x0, y1 - y0) * 2), Math.max(W, H)), w = Math.min(side, W), h = Math.min(side, H), X = Math.round(clamp((x0 + x1) / 2 - w / 2, 0, W - w)), Y = Math.round(clamp((y0 + y1) / 2 - h / 2, 0, H - h)), k = Math.min(1, 768 / Math.max(w, h)), cw = Math.round(w * k), ch = Math.round(h * k);
    const a = makeCanvas(cw, ch); a.getContext('2d').drawImage(c, X, Y, w, h, 0, 0, cw, ch); const m = makeCanvas(cw, ch), z = m.getContext('2d'); z.fillStyle = '#000'; z.fillRect(0, 0, cw, ch); z.strokeStyle = z.fillStyle = '#fff'; z.lineCap = z.lineJoin = 'round'; z.lineWidth = R * 2 * k; z.beginPath(); path.forEach((q, i) => { const s = [(q[0] * W - X) * k, (q[1] * H - Y) * k]; i ? z.lineTo(...s) : z.moveTo(...s); }); if (path.length < 2) z.lineTo((xs[0] - X) * k + .1, (ys[0] - Y) * k); z.stroke();
    const d = new Uint8Array(pixels(m).data), mask = new Uint8Array(cw * ch); for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4]; const q = await ask('erase', { ...pixels(a), mask: mask.buffer }, onAi('erase')); if (stopAi || S.tool !== T) throw Error('stopped');
    const f = makeCanvas(cw, ch), fx = f.getContext('2d'); fx.filter = `blur(${Math.max(1, R * k * .08)}px)`; fx.strokeStyle = '#fff'; fx.lineCap = fx.lineJoin = 'round'; fx.lineWidth = R * 2 * k * 1.06; fx.beginPath(); path.forEach((s, i) => { const v = [(s[0] * W - X) * k, (s[1] * H - Y) * k]; i ? fx.lineTo(...v) : fx.moveTo(...v); }); if (path.length < 2) fx.lineTo((xs[0] - X) * k + .1, (ys[0] - Y) * k); fx.stroke();
    const al = new Uint8Array(pixels(f).data), im = new ImageData(q.data, cw, ch); for (let i = 0; i < mask.length; i++) im.data[i * 4 + 3] = al[i * 4 + 3]; const out = makeCanvas(cw, ch); out.getContext('2d').putImageData(im, 0, 0); upd({ s: [...T.d.s, { img: keepAsset(out), r: [X / W, Y / H, w / W, h / H] }] });
  });
}
export async function typed(text) {
  const acts = parse(text); if (!acts.length) { toast('Try words like "warmer", "blur background" or "square"'); return false; } const said = [];
  for (const a of acts) {
    if (a.ai) { if (!await openAi(a.ai, a.set, true)) continue; } else if (a.auto) autoFix(true); else if (a.look) targets().forEach(p => putLook(p, { t: 'look', id: a.look, a: 100, k: uid(), g: S.all ? 1 : 0 })); else if (a.occ) targets().forEach(p => p.ops = [...p.ops.filter(o => o.t !== 'occ'), { t: 'occ', ...occasionOp(a.occ), k: 'occ' + acts.indexOf(a) + (S.all ? 'g' : p.id), g: S.all ? 1 : 0 }]); else if (a.deck) { if (!said.length && acts.length === 1) { startDeck(a.deck); return true; } S.deck = newDeck(a.deck); S.tab = 'templates'; } else if (a.fmt) targets().forEach(p => p.fmt = { ...p.fmt, id: a.fmt, x: 0, y: 0, z: 1 });
    else { const k = uid(), g = S.all ? 1 : 0; targets().forEach(p => p.ops = [...p.ops, { ...newOp(a.tool || 'tune'), ...(a.tune || a.set), k, g }]); } said.push(a.say);
  }
  if (!said.length) return false; record(); refresh(); const m = said.join(', '); toast(m[0].toUpperCase() + m.slice(1), 'Undo', () => go(-1)); return true;
}

// ── looks
export const lookOf = p => p?.ops.find(o => o.t === 'look'), shown = () => S.all ? S.ph.find(p => lookOf(p)?.g) || S.ph[0] : cur(), groupLook = () => S.ph.map(lookOf).find(o => o?.g);
export function putLook(p, op) { const i = p.ops.findIndex(o => o.t === 'look'); p.ops = op ? i < 0 ? [...p.ops, op] : p.ops.map((o, j) => j === i ? op : o) : p.ops.filter(o => o.t !== 'look'); }
export function setLook(id, force) {
  const old = lookOf(shown()), op = id && { t: 'look', id, a: old?.a ?? 100, k: uid(), g: S.all ? 1 : 0 }; let kept = 0; for (const p of targets()) { const l = lookOf(p); if (S.all && !force && l && !l.g) { kept++; continue; } putLook(p, op); }
  record(); refresh(); if (kept) toast(kept === 1 ? '1 photo keeps its own look' : `${kept} photos keep their own look`, 'Change too', () => setLook(id, true));
}
export function lookAmount(v) { for (const p of targets()) { const l = lookOf(p); if (l && (!S.all || l.g)) putLook(p, { ...l, a: v }); } bump(); kick(); }
export const matchLook = () => { putLook(cur(), groupLook()); record(); refresh(); };
export const addCube = () => choose('.cube,text/plain,application/octet-stream', true, async fs => { let last; for (const f of fs) try { const cube = parseCube(await f.text()), l = { id: 'u' + uid(), n: f.name.replace(/\.cube$/i, '').slice(0, 24), g: 'Mine', cube }; LOOKS.unshift(l); last = l; } catch { toast(`${f.name} is not a .cube LUT file`); } if (last) { put('luts', LOOKS.filter(l => l.cube)); S.cat = 'Mine'; setLook(last.id); toast('Your LUT is in Looks, under Mine'); } });
const savable = o => !TOOLS[o.t]?.solo && !TOOLS[o.t]?.ai && !isPost(o) && o.t !== 'dbl';
export const canSaveLook = () => shown()?.ops.some(savable);
export function saveLook(name) { const edits = shown().ops.filter(savable).map(({ k, g, auto, ...o }) => o); S.saved = [{ id: uid(), name: name.trim().slice(0, 40) || 'My look', edits }, ...S.saved]; put('saved', S.saved); S.cat = 'Saved'; toast('Saved to Looks, under Saved'); }
export function useSaved(id) { const l = S.saved.find(x => x.id === id), g = S.all ? 1 : 0, ks = l.edits.map(uid); for (const p of targets()) p.ops = [...p.ops.filter(o => !savable(o)), ...l.edits.map((o, i) => ({ ...o, k: ks[i], g, from: id }))]; record(); refresh(); }
export function dropSaved(id) { const old = S.saved; S.saved = S.saved.filter(x => x.id !== id); put('saved', S.saved); toast('Look deleted', 'Undo', () => { S.saved = old; put('saved', old); bump(); }); }

// ── formats
export function srcSize(p = cur()) { let w = p.w, h = p.h; for (const o of p.ops) { if (o.t === 'crop') { w *= o.w; h *= o.h; } if (o.t === 'rotate' && o.q % 2) [w, h] = [h, w]; } return [w, h]; }
const lim = (p, f) => { if (f.id === 'orig') return { ...f, x: 0, y: 0, z: 1 }; const [a, b] = fmtLimits(f, ...srcSize(p)); return { ...f, x: clamp(f.x, -a, a), y: clamp(f.y, -b, b) }; };
export function moveFmt(o) { const p = cur(); if (p.fmt.id === 'orig') return; p.fmt = lim(p, { ...p.fmt, ...o }); bump(); kick(); }
export function setFmt(o, live) { for (const p of targets()) p.fmt = lim(p, { ...p.fmt, ...o, ...('id' in o || 'fit' in o ? { x: 0, y: 0, z: 1 } : {}) }); if (live) { bump(); kick(); } else { record(); refresh(); } }

// ── edits list
export const editList = () => !S.ph.length ? [] : S.all ? S.ph[0].ops.filter(o => o.g && S.ph.some(p => p.ops.some(q => q.k === o.k))) : cur().ops;
export const opName = o => o.t === 'look' ? `${LOOKS.find(l => l.id === o.id)?.n || 'LUT'} look` : o.auto ? 'Auto fix' : TOOLS[o.t]?.n || o.t;
export function removeOps(ks) { targets().forEach(p => p.ops = p.ops.filter(o => !ks.includes(o.k))); record(); refresh(); }
export function copyToAll() { const src = cur().ops.map(o => ({ ...o, k: uid(), g: 1 })), ok = o => !TOOLS[o.t].solo && !TOOLS[o.t].ai, keep = src.filter(ok), left = src.length - keep.length, c = cur(); S.ph.forEach(p => p.ops = p === c ? src.map(o => ok(o) ? o : { ...o, g: 0 }) : [...p.ops.filter(o => !ok(o)), ...keep]); record(); refresh(); toast(left ? 'Copied. Crops, touch-ups and AI edits stay on this photo.' : `Copied to all ${S.ph.length} photos`); }
export function removePhoto() { S.ph = S.ph.filter(p => p !== cur()); S.i = Math.max(0, S.i - 1); if (!many()) S.all = false; record(); refresh(); toast('Photo taken out', 'Undo', () => go(-1)); }
export function clearAll() { S.ph = []; S.deck = S.pick = null; S.i = 0; S.all = false; record(); refresh(); toast('Photos cleared', 'Undo', () => go(-1)); }
export const openPhoto = i => { if (S.tool || S.busy) return; S.i = i; S.all = false; S.zoom = 1; view.reset?.(); persist(); refresh(); };
export const setAll = v => { S.all = v; S.zoom = 1; view.reset?.(); persist(); refresh(); };
export const own = p => many() && p.ops.some(o => !o.g);

// ── carousels: the whole set on one wide canvas
export const deckOn = () => S.tab === 'templates' && !!S.deck && !S.tool && S.ph.length > 0;
const mids = new Map(); let midBusy = false; const midQ = [];
const inDeck = o => o.t !== 'occ' && o.t !== 'frame';
async function edited(p, orig, max) { // the photo with its edits, but without its own Instagram crop or frame
  const c = await decode(p.blob, max); if (orig) return c; const ops = p.ops.filter(inDeck); if (!ops.length) return c; const src = upload(c), r = compose({ ...p, fmt: F0, ops }, src); free(src);
  if (!r.a) { const o = toCanvas(r.t); done(r); return o; } const d = readTex(r.t), a = readTex(r.a), o = makeCanvas(r.t.w, r.t.h); for (let i = 3; i < d.length; i += 4) d[i] = a[i - 3]; o.getContext('2d').putImageData(new ImageData(d, o.width, o.height), 0, 0); done(r); return o;
}
async function pump() { if (midBusy) return; midBusy = true; while (midQ.length) { const { p, orig, k } = midQ.shift(); if (!S.ph.includes(p)) continue; const ops = p.ops; try { mids.set(k, { ops, im: await edited(p, orig, 1300), cut: null }); if (mids.size > 44) mids.delete(mids.keys().next().value); view.deck?.(); } catch (e) { console.warn(e); } } midBusy = false; }
export function deckPhoto(i, orig) {
  const p = S.ph[i], k = p.id + (orig ? 'o' : ''), m = mids.get(k), fresh = m && (orig || m.ops === p.ops); if (!fresh && !midQ.some(q => q.k === k)) { midQ.push({ p, orig, k }); setTimeout(pump, 0); } if (!m) return { im: p.small, cut: null };
  if (orig || !carousel(S.deck?.id)?.cut) return m; const mask = subject(p, flatOps(p)); if (mask && m.mask !== mask && fresh) { m.mask = mask; m.cut = cutOut(m.im, mask); } return m;
}
export const deckIds = () => S.ph.map(p => p.id);
export function deckLayout(d = S.deck) { const w = d.ph[0]?.p, p = S.ph.find(q => q.id === w) || S.ph[0], [a, b] = p ? srcSize(p) : [3, 2]; return layout(d, S.ph.length || 6, a / b); }
let demo; export const demos = () => demo ||= [0, 1, 2].flatMap(n => [person(n), { im: scene(480, 400, n), cut: null }]);
export function deckThumb(cv, id) { const d = newDeck(id), ids = [0, 1, 2, 3, 4, 5], L = layout(d, 6, 2.4), n = Math.min(3, L.N), k = cv.width / (n * SW); cv.height = Math.round(L.H * k); const x = cv.getContext('2d', { willReadFrequently: true }); x.setTransform(k, 0, 0, k, 0, 0); paint(x, d, L, i => demos()[i], ids, 0, n * SW); x.fillStyle = '#ffffffb0'; for (let i = 1; i < n; i++) x.fillRect(i * SW - 4, 0, 8, L.H); }
export function startDeck(id) { if (!S.ph.length) { choose('image/*', true, async f => { await addFiles(f); if (S.ph.length) startDeck(id); }); return; } const old = S.deck; S.deck = { ...newDeck(id, old?.shape), ph: {} }; S.pick = null; S.tab = 'templates'; record(); refresh(); if (S.ph.length < 3 && id !== 'pano' && id !== 'ba') toast('Works best with three or more photos', 'Add photos', pickPhotos); }
export function updDeck(o, live) { S.deck = { ...S.deck, ...o }; if (!live) record(); bump(); view.deck?.(); }
export const deckText = (id, o, live) => 's' in o ? updDeck({ tx: { ...S.deck.tx, [id]: o.s } }, live) : updDeck({ ts: { ...S.deck.ts, [id]: { ...S.deck.ts[id], ...o } } }, live);
export const deckSlot = (i, o, live) => updDeck({ ph: { ...S.deck.ph, [i]: { ...S.deck.ph[i], ...o } } }, live);
export function closeDeck() { S.deck = S.pick = null; record(); refresh(); }
export function deckColours() { // a palette taken from the photos themselves
  const b = {}; for (const p of S.ph.slice(0, 8)) { const c = makeCanvas(40, 40), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(deckPhoto(S.ph.indexOf(p)).im, 0, 0, 40, 40); const d = x.getImageData(0, 0, 40, 40).data; for (let i = 0; i < d.length; i += 4) { const k = [d[i] >> 5, d[i + 1] >> 5, d[i + 2] >> 5].join(), q = b[k] ||= [0, 0, 0, 0]; q[0] += d[i]; q[1] += d[i + 1]; q[2] += d[i + 2]; q[3]++; } }
  const L = Object.values(b).filter(q => q[3] > 8).map(q => { const c = q.slice(0, 3).map(v => v / q[3]), a = Math.max(...c), z = Math.min(...c); return { c, n: q[3], s: a ? (a - z) / a : 0, l: (c[0] * .3 + c[1] * .59 + c[2] * .11) / 255 }; }); if (!L.length) return; const hex = (c, k = 0) => '#' + c.map(v => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0')).join('');
  const vivid = [...L].sort((p, q) => q.s * (1 - Math.abs(q.l - .5)) * Math.sqrt(q.n) - p.s * (1 - Math.abs(p.l - .5)) * Math.sqrt(p.n)), dark = [...L].sort((p, q) => p.l - q.l)[0], light = [...L].sort((p, q) => q.l - p.l)[0], lumi = h => [1, 3, 5].reduce((s, i, j) => s + parseInt(h.slice(i, i + 2), 16) * [.3, .59, .11][j], 0) / 255, B = carousel(S.deck.id).pal, far = vivid.find(v => Math.hypot(...v.c.map((x, i) => x - vivid[0].c[i])) > 90) || vivid[0];
  const role = (o, i) => { const l = lumi(o); return i === 0 && l > .35 && l < .75 ? hex(vivid[0].c) : l > .75 ? hex(light.c, light.l > .8 ? .35 : .7) : l < .35 ? hex(dark.c, dark.l > .3 ? -.6 : -.15) : hex((i === 2 ? vivid[0] : far).c); }; updDeck({ pal: B.map(role) });
}
export function shufflePhotos() { const ids = deckIds(), L = deckLayout(), n = Math.max(...L.els.filter(e => e.k === 'ph').map(e => e.i)) + 1, ph = {}; let bag = []; for (let i = 0; i < n; i++) { if (!bag.length) bag = [...ids].sort(() => Math.random() - .5); ph[i] = { p: bag.pop() }; } updDeck({ ph }); }
export async function saveDeck(type) {
  if (S.busy) return; S.sheet = null; const d = S.deck, L = deckLayout(d), ids = deckIds(), big = new Map(), x0 = type === 'image/png' ? 'png' : 'jpg', files = [];
  try {
    const need = new Map(); paint(makeCanvas(8, 8).getContext('2d'), d, L, (i, o) => { need.set(i + (o ? 'o' : ''), [i, o]); return null; }, ids); let k = 0; for (const [key, [i, o]] of need) { S.busy = { m: `Preparing photo ${++k} of ${need.size}`, p: k / need.size * .5 }; bump(); const p = S.ph[i], im = await edited(p, o, 1900); let cut = null; if (!o && carousel(d.id).cut) { await find(p, flatOps(p)); cut = cutOut(im, subject(p, flatOps(p))); } big.set(key, { im, cut }); }
    for (let i = 0; i < L.N; i++) { S.busy = { m: `Saving slide ${i + 1} of ${L.N}`, p: .5 + i / L.N / 2 }; bump(); await new Promise(r => setTimeout(r, 10)); const c = makeCanvas(SW, L.H), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.translate(-i * SW, 0); paint(x, d, L, (a, o) => big.get(a + (o ? 'o' : '')), ids, i * SW, (i + 1) * SW); const b = await new Promise(ok => c.toBlob(ok, type, .95)); files.push([`carousel-${String(i + 1).padStart(2, '0')}.${x0}`, new Uint8Array(await b.arrayBuffer())]); }
    flush(); if (window.desktop) { const r = await window.desktop.save(files); toast(r ? `Saved ${files.length} slides to ${r}` : 'Not saved'); } else { const a = document.createElement('a'); a.href = URL.createObjectURL(zip(files)); a.download = 'picklight-carousel.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); toast(`${files.length} slides saved, numbered in order`); }
  } catch (e) { console.error(e); toast('That did not save. Try JPG, or fewer slides.'); } finally { S.busy = null; bump(); }
}
export function openOccasion(id) { // reopen the scene already on the photo, or start one
  if (!S.ph.length) { choose('image/*', true, async f => { await addFiles(f); if (S.ph.length) openOccasion(id); }); return; } const has = (S.all ? S.ph[0] : cur()).ops.find(o => o.t === 'occ' && (!S.all || S.ph.every(p => p.ops.some(q => q.k === o.k)))); if (has) { openTool('occ', has); if (has.id !== id) upd(occasionOp(id)); } else openTool('occ', null, { set: occasionOp(id) });
}

// ── saving
export async function render(p, type) {
  const oc = p.ops.findLast(o => o.t === 'occ'); if (oc && !oc.nocut && occ(oc.id)?.cut) await find(p, flatOps(p));
  const F = p.fmt.id !== 'orig' || oc, c = await decode(p.blob, F ? Math.min(3200, MAXTEX) : MAXTEX), src = upload(c), r = compose(p, src); free(src); const png = type === 'image/png' && r.a; let mt = null; if (png) { mt = readTex(r.a); free(r.a); r.a = null; }
  const t = png ? r.t : flat(r, true), d = readTex(t), w = t.w, h = t.h; if (mt) for (let i = 0; i < w * h; i++) d[i * 4 + 3] = mt[i * 4]; free(t); flush();
  const o = makeCanvas(w, h); o.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0); const b = await new Promise(ok => o.toBlob(ok, type, .95)); if (!b) throw Error('encode'); return Object.assign(b, { W: w, H: h });
}
const nameOf = (p, i, x) => `${(p.name || 'photo').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 60) || 'photo'}-${p.fmt.id === 'orig' ? 'edited' : { sq: 'square', pt: 'portrait', tall: 'tall', land: 'landscape', story: 'story' }[p.fmt.id]}${i ? '-' + i : ''}.${x}`;
function zip(files) {
  const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; }), out = [], cd = []; let off = 0, cs = 0;
  for (const [n, b] of files) { let c = -1; for (const x of b) c = T[(c ^ x) & 255] ^ c >>> 8; c = ~c >>> 0; const nm = new TextEncoder().encode(n), h = (sig, ex) => { const v = new DataView(new ArrayBuffer(ex ? 46 : 30)); let o = 0; const w = (x, s) => { s === 2 ? v.setUint16(o, x, true) : v.setUint32(o, x, true); o += s; }; w(sig, 4); if (ex) w(20, 2); w(20, 2); w(0x800, 2); w(0, 2); w(0, 2); w(0x5C21, 2); w(c, 4); w(b.length, 4); w(b.length, 4); w(nm.length, 2); w(0, 2); if (ex) { w(0, 2); w(0, 2); w(0, 2); w(0, 4); w(off, 4); } return v.buffer; }; cd.push(h(0x02014b50, 1), nm); cs += 46 + nm.length; out.push(h(0x04034b50), nm, b); off += 30 + nm.length + b.length; }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true); return new Blob([...out, ...cd, e.buffer], { type: 'application/zip' });
}
export const hasCutout = L => L.some(p => p.ops.some(o => o.t === 'cut' && o.m === 0));
export async function save(L, type) {
  if (S.busy) return; const x = type === 'image/png' ? 'png' : 'jpg', out = [], seen = {}; S.sheet = null;
  try {
    for (let i = 0; i < L.length; i++) { S.busy = { m: L.length > 1 ? `Saving photo ${i + 1} of ${L.length}` : 'Saving your photo', p: i / L.length }; bump(); await new Promise(r => setTimeout(r, 30)); const b = await render(L[i], type); let n = nameOf(L[i], 0, x); seen[n] = (seen[n] || 0) + 1; if (seen[n] > 1) n = nameOf(L[i], seen[n], x); out.push([n, b]); }
    const files = await Promise.all(out.map(async ([n, b]) => [n, new Uint8Array(await b.arrayBuffer())]));
    if (window.desktop) { const r = await window.desktop.save(files); toast(r ? `Saved to ${r}` : 'Not saved'); }
    else { const [n, b] = out.length > 1 ? ['picklight-photos.zip', zip(files)] : out[0], a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); toast(out.length > 1 ? 'Saved as one zip file' : 'Photo saved'); }
  } catch (e) { console.error(e); toast('That did not save. Try JPG, or fewer photos at once.'); } finally { S.busy = null; bump(); kick(); }
}

export function back() { if (S.sheet) S.sheet = null; else if (S.picking) S.picking = null; else if (S.tool) return endTool(false); else if (many() && !S.all) return setAll(true); bump(); }
surface.addEventListener('webglcontextlost', () => { persist(); setTimeout(() => location.reload(), 800); });
export async function start() {
  if (S.started) return; S.started = true; if (!renderer) { S.ready = true; bump(); return; } await openDb();
  try {
    for (const l of await idb(s => s.get('luts')) || []) LOOKS.unshift(l); S.saved = await idb(s => s.get('saved')) || []; const st = await idb(s => s.get('state')), used = new Set();
    for (const q of st?.ph || []) { const blob = await idb(s => s.get('b' + q.id)); if (!blob) continue; const ids = q.ops.flatMap(o => [o.img, o.mask, o.depth, ...(o.t === 'erase' ? o.s.map(s => s.img) : [])]).filter(Boolean); for (const id of ids) { used.add('a' + id); if (!assets.has(id)) { const b = await idb(s => s.get('a' + id)); if (b) { const im = await createImageBitmap(b, { premultiplyAlpha: 'none' }), c = makeCanvas(im.width, im.height); c.getContext('2d').drawImage(im, 0, 0); assets.set(id, c); } } } used.add('b' + q.id); try { S.ph.push(await makePhoto(blob, q.name, q)); } catch { } }
    if (st) { S.i = clamp(st.i, 0, Math.max(0, S.ph.length - 1)); S.all = st.all && many(); if (S.ph.length && st.deck && carousel(st.deck.id)) S.deck = st.deck; } idb(s => { s.getAllKeys().onsuccess = e => e.target.result.forEach(k => { if (/^[ab]/.test(k) && !used.has(k)) s.delete(k); }); }).catch(() => {});
  } catch { }
  S.hist = [Object.assign(S.ph.map(p => ({ p, ops: p.ops, fmt: p.fmt })), { deck: S.deck })]; S.hi = 0; S.ready = true; refresh();
  Promise.all(FONTS.map(f => [f[1], f[2]]).map(([w, f]) => document.fonts.load(`${w} 20px "${f}"`)).concat(Object.keys(FACES).map(f => document.fonts.load(font(f, 20))))).then(() => { S.fonts = 1; bump(); kick(); view.deck?.(); }).catch(() => {});
  window.desktop?.onOpen(fs => addFiles(fs.map(f => new File([f.data], f.name, { type: f.type })))); window.desktop?.onMenu(m => ({ open: pickPhotos, save: () => { if (S.ph.length && !S.tool) { S.sheet = 'save'; bump(); } }, undo: () => go(-1), redo: () => go(1) })[m]?.());
}
if (location.hash === '#test') window.__t = { drawOccasion, edited, paint, deckPhoto, deckIds, deckDraw: () => view.draw?.(), openOccasion, CAROUSELS, OCCASIONS, occasionOp, deckLayout, startDeck, S, render, LOOKS, TOOLS, FORMATS, assets, parse, go };

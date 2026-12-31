import { useEffect, useRef } from 'react';
import { S, view, useEditor, bump, cur, upd, kick, record, toast, rad, healStroke, eraseStroke, pickAt, moveFmt, srcSize, openPhoto, own, shown, pickPhotos, addFiles, setAll, deckOn } from '../editor.js';
import { DeckStage } from './Deck.jsx';
import { TOOLS, FORMATS } from '../engine/engine.js';
import { clamp } from '../engine/gl.js';
import { samples } from '../samples.js';
import { toHex } from './ColorPicker.jsx';
import { Ic } from './bits.jsx';
const V = { x: 0, y: 0 }, insta = () => S.tab === 'insta' && !S.all && !S.tool;

function cropDrag(g, x, y) {
  const o = g.o, dx = x - g.x, dy = y - g.y, mn = .06, H = g.h; if (g.move) return { x: clamp(o.x + dx, 0, 1 - o.w), y: clamp(o.y + dy, 0, 1 - o.h) }; let l = o.x, t = o.y, r = l + o.w, b = t + o.h;
  if (H.l) l = clamp(l + dx, 0, r - mn); if (H.r) r = clamp(r + dx, l + mn, 1); if (H.t) t = clamp(t + dy, 0, b - mn); if (H.b) b = clamp(b + dy, t + mn, 1);
  if (o.R) { const k = o.R * S.out[1] / S.out[0]; let w = r - l, h = b - t; if (H.l || H.r) h = w / k; else w = h * k; const mw = H.l ? o.x + o.w : H.r ? 1 - o.x : 1, mh = H.t ? o.y + o.h : H.b ? 1 - o.y : 1, q = Math.min(1, mw / w, mh / h); w *= q; h *= q; l = H.l ? o.x + o.w - w : H.r ? o.x : clamp(o.x + o.w / 2 - w / 2, 0, 1 - w); t = H.t ? o.y + o.h - h : H.b ? o.y : clamp(o.y + o.h / 2 - h / 2, 0, 1 - h); r = l + w; b = t + h; }
  return { x: l, y: t, w: r - l, h: b - t };
}

export function Stage() {
  useEditor(); const stage = useRef(), wrap = useRef(), cv = useRef(), ov = useRef(), hist = useRef();
  useEffect(() => {
    const st = stage.current, wr = wrap.current; view.canvas = cv.current; let g = null; const ptr = new Map();
    const place = () => { if (!S.out) return; const W = st.clientWidth, H = st.clientHeight, m = W < 700 ? 14 : 28, k = Math.min((W - 2 * m) / S.out[0], (H - 2 * m) / S.out[1]), w = S.out[0] * k, h = S.out[1] * k, z = S.zoom; S.box = [w, h]; S.fit = k; if (z <= 1) V.x = V.y = 0; const mx = Math.max(0, (w * z - W) / 2 + 60), my = Math.max(0, (h * z - H) / 2 + 60); V.x = clamp(V.x, -mx, mx); V.y = clamp(V.y, -my, my); Object.assign(wr.style, { width: w + 'px', height: h + 'px', transform: `translate(${(W - w * z) / 2 + V.x}px,${(H - h * z) / 2 + V.y}px) scale(${z})` }); };
    const overlay = () => {
      const T = S.tool, [w, h] = S.box || [1, 1], k = 1 / S.zoom, o = ov.current; let s = ''; if (!o) return; if (S.all || S.cmp) { o.innerHTML = ''; return; }
      const ln = (a, b, c, d) => `<path d="M${a} ${b}L${c} ${d}" stroke="#fff8" stroke-width="${k}" fill="none"/>`, dot = (x, y, on, i) => `<circle cx="${x * w}" cy="${y * h}" r="${12 * k}" fill="${on ? '#e8442f' : '#0009'}" stroke="#fff" stroke-width="${2 * k}"/>${i ? `<text x="${x * w}" y="${y * h + 4.5 * k}" fill="#fff" font-size="${13 * k}" font-weight="700" text-anchor="middle">${i}</text>` : ''}`, ui = T && TOOLS[T.d.t].ui;
      if (ui === 'crop') { const d = T.d, x = d.x * w, y = d.y * h, W = d.w * w, H = d.h * h, L = 20 * k; s = `<path d="M-4000-4000H9000V9000H-4000zM${x} ${y}V${y + H}H${x + W}V${y}z" fill="#000" fill-opacity=".6"/><rect x="${x}" y="${y}" width="${W}" height="${H}" fill="none" stroke="#fff" stroke-width="${1.5 * k}"/>`; for (const i of [1, 2]) s += ln(x + W * i / 3, y, x + W * i / 3, y + H) + ln(x, y + H * i / 3, x + W, y + H * i / 3); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += `<path d="M${x + W * a + (a ? -L : L)} ${y + H * b}H${x + W * a}V${y + H * b + (b ? -L : L)}" stroke="#fff" stroke-width="${4 * k}" fill="none"/>`; }
      else if (T?.d.t === 'rotate' || T?.d.t === 'persp' || S.guide) { const n = S.guide ? 3 : 6; for (let i = 1; i < n; i++) s += ln(w * i / n, 0, w * i / n, h) + ln(0, h * i / n, w, h * i / n); }
      else if (ui === 'select') T.d.s.forEach((p, i) => { if (i === T.sel) s += `<circle cx="${p.x * w}" cy="${p.y * h}" r="${(.04 + p.r / 100 * .42) * Math.max(w, h) * 1.25}" fill="none" stroke="#fff" stroke-width="${1.5 * k}" stroke-dasharray="${6 * k}"/>`; s += dot(p.x, p.y, i === T.sel, i + 1); });
      else if (ui === 'center') s = dot(T.d.x, T.d.y, true); else if (ui === 'smart' || ui === 'cut') (T.pts || []).forEach(p => s += `<circle cx="${p[0] * w}" cy="${p[1] * h}" r="${6 * k}" fill="${p[2] ? '#e8442f' : '#111'}" stroke="#fff" stroke-width="${2 * k}"/>`);
      if (T?.path?.length > 1 && (ui === 'heal' || ui === 'erase')) s += `<path d="M${T.path.map(p => p[0] * w + ' ' + p[1] * h).join('L')}" stroke="#e8442f" stroke-opacity=".5" stroke-width="${rad() * 2 * Math.max(w, h)}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
      if (T?.ring) s += `<circle cx="${T.ring[0] * w}" cy="${T.ring[1] * h}" r="${rad() * Math.max(w, h)}" fill="${T.path && ui !== 'brush' ? '#e8442f55' : 'none'}" stroke="#fff" stroke-width="${1.5 * k}"/>`; o.innerHTML = s;
    };
    const histogram = () => { const c = hist.current; if (!c || S.all || !S.out) return; const n = document.createElement('canvas'); n.width = 128; n.height = 96; const x = n.getContext('2d', { willReadFrequently: true }); x.drawImage(cv.current, 0, 0, 128, 96); const d = x.getImageData(0, 0, 128, 96).data, b = [0, 1, 2].map(() => new Float32Array(64)); for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) b[j][d[i + j] >> 2]++; const top = Math.max(...b.map(a => [...a].sort((p, q) => q - p)[3])) || 1, q = c.getContext('2d'), W = c.width, H = c.height; q.clearRect(0, 0, W, H); q.globalCompositeOperation = 'lighter'; ['#c8382c', '#2f9c50', '#3567d6'].forEach((col, j) => { q.fillStyle = col; q.beginPath(); q.moveTo(0, H); b[j].forEach((v, i) => q.lineTo(i / 63 * W, H - Math.min(1, v / top) * (H - 3))); q.lineTo(W, H); q.fill(); }); q.globalCompositeOperation = 'source-over'; };
    let ht; view.after = () => { place(); overlay(); clearTimeout(ht); ht = setTimeout(histogram, 60); }; view.reset = () => { V.x = V.y = 0; place(); overlay(); }; view.overlay = overlay;
    view.zoom = (s, cx, cy, v = { s: S.zoom, x: V.x, y: V.y }, tx = 0, ty = 0) => { const r = st.getBoundingClientRect(), X = (cx ?? r.left + r.width / 2) - r.left - r.width / 2, Y = (cy ?? r.top + r.height / 2) - r.top - r.height / 2; s = clamp(s, 1, 10); V.x = X - (X - v.x) * s / v.s + tx; V.y = Y - (Y - v.y) * s / v.s + ty; S.zoom = s; place(); overlay(); bump(); };
    const at = e => { const r = wr.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    const colourAt = (x, y) => { const c = cv.current, d = c.getContext('2d').getImageData(clamp(Math.round(x * c.width) - 1, 0, c.width - 3), clamp(Math.round(y * c.height) - 1, 0, c.height - 3), 3, 3).data; let s = [0, 0, 0]; for (let i = 0; i < 36; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j] / 9; return toHex(s); };
    const end = cancel => {
      if (!g) return; clearTimeout(g.hold); if (g.c) { S.cmp = false; bump(); kick(); } const T = S.tool; S.guide = false; if (insta() && !g.z && g.f && cur().fmt !== g.f && !cancel) record();
      if (T?.path) { const path = T.path, s = T.st, ui = TOOLS[T.d.t].ui; T.path = T.st = null; if (ui === 'brush') { if (cancel) upd({ s: T.d.s.filter(q => q !== s) }); else { s.p = path.slice(); bump(); } } else if (!cancel) ui === 'heal' ? healStroke(path) : eraseStroke(path); }
      if (T && g.tap && !cancel && !g.moved && ['smart', 'cut'].includes(TOOLS[T.d.t].ui)) pickAt(g.x, g.y, T.minus); g = null; overlay();
    };
    const down = e => {
      if (S.all || deckOn() || !cur() || e.button > 0 || S.busy) return; st.setPointerCapture(e.pointerId); ptr.set(e.pointerId, e);
      if (ptr.size === 2) { end(true); const [a, b] = [...ptr.values()]; g = { z: 1, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), cx: (a.clientX + b.clientX) / 2, cy: (a.clientY + b.clientY) / 2, v: { s: S.zoom, ...V }, f: cur().fmt }; return; } if (ptr.size > 2) return;
      const [x, y] = at(e); g = { x, y, e }; const T = S.tool, d = T?.d, inside = x >= 0 && y >= 0 && x <= 1 && y <= 1; if (S.picking) { if (inside) { const f = S.picking.fn; S.picking = null; f(colourAt(x, y)); bump(); } g = null; return; }
      if (e.altKey || S.space) { g.pan = { ...V }; return; }
      if (!T) { if (insta()) { g.f = cur().fmt; S.guide = true; overlay(); } else g.hold = setTimeout(() => { if (g && !g.moved) { S.cmp = g.c = true; bump(); kick(); } }, 200); return; }
      const ui = TOOLS[d.t].ui, [w, h] = S.box, px = n => n / S.zoom;
      if (ui === 'crop') { const X = x * w, Y = y * h, l = d.x * w, t = d.y * h, r = l + d.w * w, b = t + d.h * h, m = px(28), ix = X > l - m && X < r + m, iy = Y > t - m && Y < b + m; g.h = { l: Math.abs(X - l) < m && iy, r: Math.abs(X - r) < m && iy, t: Math.abs(Y - t) < m && ix, b: Math.abs(Y - b) < m && ix }; if (g.h.l && g.h.r) g.h[X < (l + r) / 2 ? 'r' : 'l'] = false; if (g.h.t && g.h.b) g.h[Y < (t + b) / 2 ? 'b' : 't'] = false; g.move = !Object.values(g.h).some(Boolean); g.o = { ...d }; }
      else if (['heal', 'brush', 'erase'].includes(ui)) { T.path = [[x, y]]; T.ring = [x, y]; if (ui === 'brush') { const er = d.m === 3; T.st = { m: er ? 0 : d.m, v: er ? 0 : d.v / 100, r: rad(), p: T.path }; upd({ s: [...d.s, T.st] }); } else overlay(); }
      else if (ui === 'select') { const i = d.s.findIndex(p => Math.hypot((p.x - x) * w, (p.y - y) * h) < px(26)); if (i >= 0) { T.sel = g.i = i; bump(); } else if (d.s.length >= 8) toast('Eight points is the limit'); else if (inside) { T.sel = g.i = d.s.length; upd({ s: [...d.s, { x, y, r: 35, br: 25, ct: 0, sa: 0, st: 0 }] }); } overlay(); }
      else if (ui === 'smart' || ui === 'cut') g.tap = inside; else if (ui === 'swap') { if (inside) upd({ from: g.pick = colourAt(x, y) }); }
      else if (ui === 'occ') g.oc = { x: d.x || 0, y: d.y || 0 }; else if (ui === 'center') { if (inside) { upd({ x, y }); g.o = { x, y }; } } else if (ui === 'text') g.o = { x: d.x, y: d.y };
    };
    const move = e => {
      const T = S.tool, d = T?.d; if (T && !S.busy && ['heal', 'brush', 'erase'].includes(TOOLS[d.t].ui) && e.pointerType === 'mouse' && !ptr.size) { T.ring = at(e); overlay(); } if (!ptr.has(e.pointerId) || !g) return; ptr.set(e.pointerId, e);
      if (g.z) { if (ptr.size < 2) return; const [a, b] = [...ptr.values()], q = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / g.d; if (insta()) moveFmt({ z: clamp(g.f.z * q, 1, 5) }); else view.zoom(g.v.s * q, g.cx, g.cy, g.v, (a.clientX + b.clientX) / 2 - g.cx, (a.clientY + b.clientY) / 2 - g.cy); return; }
      const [x, y] = at(e), dx = x - g.x, dy = y - g.y, X = e.clientX - g.e.clientX, Y = e.clientY - g.e.clientY; if (Math.hypot(X, Y) > 6) g.moved = true; const pan = () => { g.pan ||= { ...V }; V.x = g.pan.x + X; V.y = g.pan.y + Y; place(); }; if (g.pan) return pan();
      if (!T) { if (insta()) { const f = g.f; if (f.id !== 'orig' && g.moved) { const s = srcSize(), F = FORMATS.find(q => q[0] === f.id), A = F[2] / F[3], B = s[0] / s[1], k = (f.fit === 1) === (A > B) ? [A / B, 1] : [1, B / A]; moveFmt({ x: f.x - dx * k[0] / f.z, y: f.y - dy * k[1] / f.z }); } } else if (g.moved && !g.c) { clearTimeout(g.hold); if (S.zoom > 1) pan(); } return; }
      const ui = TOOLS[d.t].ui; if (ui === 'crop') { T.d = { ...d, ...cropDrag(g, x, y) }; overlay(); }
      else if (T.path) { const l = T.path[T.path.length - 1], [w, h] = S.box; if (Math.hypot((x - l[0]) * w, (y - l[1]) * h) > 2) T.path.push([x, y]); T.ring = [x, y]; ui === 'brush' ? kick() : overlay(); }
      else if (ui === 'select' && g.i >= 0) upd({ s: d.s.map((p, i) => i === g.i ? { ...p, x: clamp(x, 0, 1), y: clamp(y, 0, 1) } : p) }); else if (g.oc) upd({ x: clamp(g.oc.x - dx * 2.4, -1, 1), y: clamp(g.oc.y - dy * 2.4, -1, 1) }); else if (g.o) upd({ x: clamp(g.o.x + dx, 0, 1), y: clamp(g.o.y + dy, 0, 1) }); else if (S.zoom > 1 && g.moved) pan();
    };
    const up = e => { if (!ptr.delete(e.pointerId)) return; if (g?.z) { if (ptr.size) return; const f = g.f; g = null; if (insta() && cur().fmt !== f) { record(); bump(); } } else end(e.type === 'pointercancel'); };
    let wt; const wheel = e => { if (S.all || deckOn() || !cur()) return; e.preventDefault(); const q = Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0018)); if (insta()) { moveFmt({ z: clamp(cur().fmt.z * q, 1, 5) }); clearTimeout(wt); wt = setTimeout(() => { record(); bump(); }, 400); } else if (S.zoom > 1 && !e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { V.x -= e.deltaX; place(); } else view.zoom(S.zoom * q, e.clientX, e.clientY); };
    const leave = () => { if (S.tool?.ring && !S.tool.path) { S.tool.ring = null; overlay(); } }, no = e => e.preventDefault(), space = e => { if (e.code === 'Space' && !e.target.matches('input,textarea,button')) { S.space = e.type === 'keydown'; e.preventDefault(); } };
    st.addEventListener('pointerdown', down); st.addEventListener('pointermove', move); st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up); st.addEventListener('pointerleave', leave); st.addEventListener('wheel', wheel, { passive: false }); st.addEventListener('contextmenu', no); addEventListener('keydown', space); addEventListener('keyup', space);
    const ro = new ResizeObserver(() => { place(); overlay(); }); ro.observe(st); kick(); return () => { ro.disconnect(); st.replaceWith(st.cloneNode(true)); };
  }, []);
  useEffect(() => { view.overlay?.(); }); const T = S.tool, ui = T && TOOLS[T.d.t].ui, tip = S.picking ? 'Click the photo to pick a colour' : S.cmp ? 'Original' : S.hint;
  const deck = deckOn(); return <main className={'stage' + (S.picking || ui === 'swap' || ui === 'smart' || ui === 'cut' ? ' cross' : '')} ref={stage}>
    <div ref={wrap} className="wrap" hidden={S.all || deck || !S.ph.length}><canvas ref={cv} id="view" /><svg ref={ov} /></div>
    {S.ph.length > 0 && !S.all && !deck && <canvas ref={hist} className="hist" width="200" height="64" aria-hidden="true" />}
    {deck && <DeckStage />}{S.all && !deck && <Grid />}{!S.ph.length && S.ready && <Empty />}
    {S.note && !S.busy && <div className="tip note2" role="status">{S.note}</div>}{tip && !S.note && !S.all && !deck && S.ph.length > 0 && <div className="tip">{tip}</div>}
  </main>;
}
const Holder = ({ p }) => <span className="hold" ref={e => { if (e && !e.contains(p.cv)) e.replaceChildren(p.cv); }} />;
const Tile = ({ p, i, c }) => <button className={c} aria-current={c === 'th' && i === S.i} aria-label={`Edit photo ${i + 1}, ${p.name}, by itself`} title={p.name} onClick={() => openPhoto(i)}><Holder p={p} />{own(p) && <span className="badge" title="Has its own edits"><Ic n="pen" s={11} /></span>}</button>;
const Grid = () => <div className={'grid' + (S.ph.length <= 4 ? ' few' : '')}>{S.ph.map((p, i) => <Tile key={p.id} p={p} i={i} c="tile" />)}</div>;
export function Strip() { useEditor(); if (S.ph.length < 2 || S.all || deckOn()) return null; return <div className="strip">{S.ph.map((p, i) => <Tile key={p.id} p={p} i={i} c="th" />)}<button className="th add" aria-label="Add photos" title="Add photos" onClick={pickPhotos}><Ic n="plus" /></button></div>; }
function Empty() {
  if (!S.gl) return <div className="empty"><h1>Picklight can’t start here</h1><p>It needs WebGL 2. Update your browser, or turn on hardware acceleration.</p></div>;
  return <div className="empty"><button className="dropz" onClick={pickPhotos}><Ic n="image-plus" s={44} /><b>Drop photos here</b><span>or click to choose them</span></button><button className="btn" onClick={async () => addFiles(await samples())}>Try sample photos</button><p>Your photos stay on this device, AI edits included.</p></div>;
}

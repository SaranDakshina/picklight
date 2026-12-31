import { useEffect, useRef, useState } from 'react';
import { Ic } from './bits.jsx';
import { S, bump, useEditor } from '../editor.js';
const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const toHex = c => '#' + c.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
function toHsv(h) { const [r, g, b] = hex2(h).map(x => x / 255), a = Math.max(r, g, b), d = a - Math.min(r, g, b); let q = 0; if (d) q = a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4; return [q / 6, a ? d / a : 0, a]; }
const fromHsv = ([h, s, v]) => toHex([5, 3, 1].map(n => { const k = (n + h * 6) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }));
const SW = ['#ffffff', '#111111', '#d4301d', '#f08a24', '#f2c94c', '#3d8f5f', '#2f9fb0', '#2f6fd0', '#7a55c7', '#e59ab5', '#c9a27e', '#8c8c93'];
let recent = []; try { recent = JSON.parse(localStorage.getItem('pl-colours') || '[]'); } catch { }
const remember = c => { if (SW.includes(c)) return; recent = [c, ...recent.filter(x => x !== c)].slice(0, 6); try { localStorage.setItem('pl-colours', JSON.stringify(recent)); } catch { } };
// Saturation and brightness square, hue strip, hex box, photo eyedropper and swatches.
export function ColorPicker({ value, onChange, onDone, label = 'Colour', eye = true }) {
  useEditor(); const [hsv, set] = useState(() => toHsv(value)), [txt, setTxt] = useState(value), sq = useRef(), last = useRef(value);
  useEffect(() => { if (value !== last.current) { last.current = value; set(toHsv(value)); } setTxt(value); }, [value]);
  const emit = n => { set(n); const c = fromHsv(n); last.current = c; setTxt(c); onChange(c); }, pick = c => { last.current = c; set(toHsv(c)); setTxt(c); onChange(c); remember(c); onDone?.(); };
  const at = e => { const r = sq.current.getBoundingClientRect(); emit([hsv[0], Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]); };
  const key = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d) { e.preventDefault(); emit([hsv[0], Math.max(0, Math.min(1, hsv[1] + d[0] * .02)), Math.max(0, Math.min(1, hsv[2] + d[1] * .02))]); } };
  const on = S.picking && S.picking.fn === pick; const ref = useRef(pick); ref.current = pick;
  return <div className="cp" role="group" aria-label={label}>
    <div className="sq" ref={sq} tabIndex={0} role="slider" aria-label={label + ' saturation and brightness'} aria-valuetext={txt} aria-valuenow={Math.round(hsv[1] * 100)} onKeyDown={key} style={{ background: `linear-gradient(to top,#000,#0000),linear-gradient(to right,#fff,#fff0),hsl(${hsv[0] * 360} 100% 50%)` }}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }} onPointerMove={e => e.buttons && at(e)} onPointerUp={() => { remember(txt); onDone?.(); }}><i style={{ left: hsv[1] * 100 + '%', top: (1 - hsv[2]) * 100 + '%', background: txt }} /></div>
    <input type="range" className="hue" aria-label={label + ' hue'} min="0" max="359" value={Math.round(hsv[0] * 360)} onChange={e => emit([e.target.value / 360, hsv[1], hsv[2]])} onPointerUp={() => { remember(txt); onDone?.(); }} />
    <div className="hx"><i style={{ background: txt }} /><input aria-label={label + ' hex code'} spellCheck="false" maxLength={7} value={txt} onChange={e => { const t = e.target.value; setTxt(t); const m = t.match(/^#?([0-9a-f]{6})$/i); if (m) pick('#' + m[1].toLowerCase()); }} onBlur={() => setTxt(value)} />
      {eye && !S.all && <button className="ib" aria-pressed={!!S.picking} title="Pick a colour from the photo" aria-label="Pick a colour from the photo" onClick={() => { S.picking = S.picking ? null : { fn: c => ref.current(c) }; bump(); }}><Ic n="pipette" s={18} /></button>}</div>
    <div className="sws">{[...recent, ...SW].slice(0, 14).map(c => <button key={c} aria-label={'Colour ' + c} title={c} aria-pressed={c === value} style={{ background: c }} onClick={() => pick(c)} />)}</div>
  </div>;
}

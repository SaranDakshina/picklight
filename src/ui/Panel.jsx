import { useEffect, useRef, useState } from 'react';
import { S, useEditor, bump, upd, kick, openTool, openAi, autoFix, autoWb, cropRatio, lookOf, shown, groupLook, setLook, lookAmount, matchLook, addCube, saveLook, canSaveLook, useSaved, dropSaved, setFmt, moveFmt, record, drawLooks, secondPhoto, pickSubject, typed, cur, cancelAi } from '../editor.js';
import { LOOKS, TOOLS, FORMATS, P, curveTable } from '../engine/engine.js';
import { BANDS } from '../engine/tools-extra.js';
import { clamp } from '../engine/gl.js';
import { Ic, Chip, Slider } from './bits.jsx';
import { ColorPicker } from './ColorPicker.jsx';
import { Templates, Occ } from './Deck.jsx';

export function Panel() {
  useEditor(); const T = S.tool, has = S.ph.length > 0;
  return <section className={'panel' + (has || S.tab === 'templates' ? '' : ' off')} aria-label="Controls" inert={(!has && S.tab !== 'templates') || undefined} key={T ? T.d.t : S.tab}>{T ? <Tool T={T} /> : S.tab === 'templates' ? <Templates /> : S.tab === 'looks' ? <Looks /> : S.tab === 'tools' ? <Tools /> : S.tab === 'ai' ? <Ai /> : <Insta />}</section>;
}
const Title = ({ children, sub }) => <h2>{children}{sub && <small>{sub}</small>}</h2>;

function Looks() {
  const box = useRef(), [name, setName] = useState(null), p = shown(), l = lookOf(p), gr = !S.all && S.ph.length > 1 && groupLook(), cats = ['All', ...new Set(LOOKS.map(x => x.g)), ...(S.saved.length ? ['Saved'] : [])], cat = cats.includes(S.cat) ? S.cat : 'All';
  const list = cat === 'Saved' ? S.saved.map(x => ({ id: x.id, n: x.name, saved: 1 })) : LOOKS.filter(x => cat === 'All' || x.g === cat), used = p?.ops.find(o => o.from)?.from, sig = p && (S.all ? 'a' : p.id) + p.ops.filter(o => o.t !== 'look').map(o => o.k).join() + cat + LOOKS.length + S.saved.length;
  useEffect(() => { drawLooks([...box.current.querySelectorAll('canvas')]); }, [sig]);
  return <><Title sub="Real 3D LUTs">Looks</Title>
    <div className="chips">{gr && l !== gr && <Chip onClick={matchLook}><Ic n="copy-check" s={16} />Match the others</Chip>}{cats.map(c => <Chip key={c} on={c === cat} onClick={() => { S.cat = c; bump(); }}>{c}</Chip>)}</div>
    {l && <Slider id="look" label="Strength" v={l.a} a={0} b={100} def={100} onInput={lookAmount} onDone={record} />}
    <div className="looks" ref={box}>{cat !== 'Saved' && <button className="look" aria-pressed={!l} onClick={() => setLook('')}><canvas data-id="" /><span>Original</span></button>}
      {list.map(x => <div className="lk" key={x.id}><button className="look" aria-pressed={x.saved ? used === x.id : l?.id === x.id} data-look={x.id} onClick={() => x.saved ? useSaved(x.id) : setLook(x.id)}><canvas data-id={x.id} /><span>{x.n}</span></button>{x.saved && <button className="del" aria-label={'Delete ' + x.n} title="Delete" onClick={() => dropSaved(x.id)}><Ic n="x" s={13} /></button>}</div>)}
      <button className="look" onClick={addCube}><i><Ic n="plus" /></i><span>Add LUT</span></button></div>
    {name === null ? <button className="btn wide" disabled={!canSaveLook()} onClick={() => setName('')}><Ic n="bookmark" s={17} />Save these edits as a look</button> : <form className="row" onSubmit={e => { e.preventDefault(); saveLook(name); setName(null); }}><input autoFocus className="field" aria-label="Look name" placeholder="Name your look" maxLength={40} value={name} onChange={e => setName(e.target.value)} /><button className="btn go">Save</button></form>}</>;
}
function Tools() {
  const L = Object.entries(TOOLS).filter(([, t]) => !t.hid && t.g !== 'AI' && !(S.all && t.solo)), gs = ['Basics', 'Colour', 'Style', 'Touch up', 'Extras'];
  return <><Title>Tools</Title><button className="btn wide" onClick={() => autoFix()}><Ic n="wand-sparkles" s={18} />Auto fix{S.all ? ' all photos' : ''}</button>
    {gs.map(g => { const l = L.filter(([, t]) => t.g === g); return l.length > 0 && <div key={g}><h3>{g}</h3><div className="tg">{l.map(([id, t]) => <button key={id} data-tool={id} title={t.d} onClick={() => openTool(id)}><Ic n={t.i} s={22} />{t.n}</button>)}</div></div>; })}
    {S.all && <p className="note">Crop, Perspective, Healing, Brush and Selective work on one photo at a time. Click a photo to use them.</p>}</>;
}
function Ai() {
  const [q, setQ] = useState(''), go = t => { if (t.trim()) typed(t).then(ok => ok && setQ('')); };
  return <><Title sub="Free, private, on this device">AI edits</Title>
    <form className="ask" onSubmit={e => { e.preventDefault(); go(q); }}><input id="ask" aria-label="Type an edit" placeholder="Type an edit, like “warmer, blur background”" value={q} onChange={e => setQ(e.target.value)} /><button className="ib" aria-label="Do it" disabled={!q.trim()}><Ic n="up" s={18} /></button></form>
    <div className="chips">{['Make it pop', 'Moody, cooler', 'White background', 'Brighter, square'].map(t => <Chip key={t} onClick={() => go(t === 'Make it pop' ? 'fix it, vivid, more contrast' : t)}>{t}</Chip>)}</div>
    <div className="ais">{Object.entries(TOOLS).filter(([, t]) => t.g === 'AI' && !(S.all && t.solo)).map(([id, t]) => <button key={id} data-tool={id} onClick={() => openAi(id)}><Ic n={t.i} s={24} /><b>{t.n}</b><span>{S.all && id === 'smart' ? 'Edit just the subject in every photo' : t.d}</span></button>)}</div>
    <p className="note">Each AI tool downloads once, the first time you use it, then works from this device.</p></>;
}
function Insta() {
  const f = shown().fmt, on = f.id !== 'orig', [pk, setPk] = useState(false);
  return <><Title sub={on ? `${FORMATS.find(x => x[0] === f.id).slice(2, 4).join(' × ')} px` : ''}>Instagram</Title>
    <div className="fm">{FORMATS.map(([id, n, w, h, r]) => { const A = w ? w / h : 1.3; return <button key={id} data-fmt={id} aria-pressed={f.id === id} onClick={() => setFmt({ id })}><i style={{ width: A > 1 ? 32 : 34 * A, height: A > 1 ? 32 / A : 34, borderStyle: w ? 'solid' : 'dashed' }} /><span>{n}</span><small>{r || 'No crop'}</small></button>; })}</div>
    {!on ? <p className="note">Pick a shape. Photos save at the exact Instagram size.</p> : <><div className="chips"><Chip on={!f.fit} onClick={() => setFmt({ fit: 0 })}><Ic n="crop" s={16} />Fill the frame</Chip><Chip on={f.fit} onClick={() => setFmt({ fit: 1 })}><Ic n="image" s={16} />Whole photo</Chip></div>
      {!!f.fit && <><h3>Background</h3><div className="chips"><Chip on={f.bg === 'blur'} onClick={() => setFmt({ bg: 'blur' })}>Blurred photo</Chip><Chip on={f.bg !== 'blur'} onClick={() => { if (f.bg === 'blur') setFmt({ bg: '#ffffff' }); setPk(true); }}>Colour</Chip></div>{f.bg !== 'blur' && <ColorPicker value={f.bg} label="Background" onChange={bg => setFmt({ bg }, true)} onDone={record} />}</>}
      {S.all ? <p className="note">Every photo gets this shape. Click one to move it in the frame.</p> : <><Slider id="z" label="Zoom" v={f.z * 100} a={100} b={500} u="%" def={100} onInput={v => moveFmt({ z: v / 100 })} onDone={record} /><p className="note">Drag the photo to choose what shows.</p></>}</>}</>;
}
const Sliders = ({ ps, v, set }) => ps.map(p => <Slider key={p.k} id={p.k} label={p.n} v={v[p.k]} a={p.a} b={p.b} u={p.u} step={p.s} def={p.d} onInput={x => set(p.k, x)} />);
function Tool({ T }) {
  const t = TOOLS[T.d.t], d = T.d, ui = t.ui, set = (k, v) => upd({ [k]: v }), [w, h] = S.out || [1, 1];
  const [sw, setSw] = useState(0);
  if (ui === 'crop') return <div className="chips wrap2">{[['Free', 0], ['Original', w / h], ['1:1', 1], ['4:5', .8], ['3:4', .75], ['9:16', 9 / 16], ['1.91:1', 1.91], ['16:9', 16 / 9], ['3:2', 1.5], ['2:3', 2 / 3], ['4:3', 4 / 3]].map(([n, r]) => <Chip key={n} on={Math.abs(d.R - r) < 1e-4} data-r={r} onClick={() => cropRatio(r)}>{n}</Chip>)}</div>;
  if (ui === 'occ') return <Occ d={d} />;
  if (ui === 'curves') return <><div className="chips">{['All', 'Red', 'Green', 'Blue'].map((n, i) => <Chip key={n} on={T.sel === i} onClick={() => { T.sel = i; bump(); }}>{n}</Chip>)}<Chip onClick={() => upd({ c: TOOLS.curves.init().c })}><Ic n="rotate-ccw" s={15} />Reset</Chip></div><Curve T={T} /><p className="note">Click the line to add a point. Double-click a point to remove it.</p></>;
  if (ui === 'mix8') { const i = T.sel, ch = (k, v) => upd({ [k]: d[k].map((x, j) => j === i ? v : x) }); return <><div className="bands">{BANDS.map(([n, c], j) => <button key={n} aria-label={n} title={n} aria-pressed={i === j} style={{ background: c }} onClick={() => { T.sel = j; bump(); }}>{(d.h[j] || d.s[j] || d.l[j]) ? <u /> : null}</button>)}</div><h3>{BANDS[i][0]}</h3><Slider id="h" label="Hue" v={d.h[i]} onInput={v => ch('h', v)} /><Slider id="s" label="Saturation" v={d.s[i]} onInput={v => ch('s', v)} /><Slider id="l" label="Brightness" v={d.l[i]} onInput={v => ch('l', v)} /></>; }
  if (ui === 'grade') return <><div className="zones">{['Shadows', 'Midtones', 'Highlights'].map((n, j) => <button key={n} aria-pressed={sw === j} onClick={() => setSw(j)}><i style={{ background: d['c' + j] }} />{n}</button>)}</div><ColorPicker key={sw} value={d['c' + sw]} label={['Shadows', 'Midtones', 'Highlights'][sw]} onChange={v => upd({ ['c' + sw]: v, ...(d['a' + sw] ? {} : { ['a' + sw]: 30 }) })} /><Sliders ps={t.p} v={d} set={set} /></>;
  if (ui === 'swap') return <>{d.from ? <><div className="fromto"><i style={{ background: d.from }} /><span>becomes</span><i style={{ background: d.to }} /></div><ColorPicker value={d.to} label="New colour" onChange={to => upd({ to })} /><Sliders ps={t.p} v={d} set={set} /><p className="note">Click the photo again to choose a different colour.</p></> : <p className="note big">Click the colour in the photo that you want to change.</p>}</>;
  if (ui === 'select') { const s = d.s[T.sel]; if (!s) return <p className="note big">Click the part of the photo you want to change.</p>; return <><Sliders ps={[P('br', 'Brightness'), P('ct', 'Contrast'), P('sa', 'Saturation'), P('st', 'Structure'), P('r', 'Area size', 35, 5)]} v={s} set={(k, v) => upd({ s: d.s.map((p, j) => j === T.sel ? { ...p, [k]: v } : p) })} /><button className="btn wide" onClick={() => { upd({ s: d.s.filter((_, i) => i !== T.sel) }); T.sel = Math.max(0, T.d.s.length - 1); bump(); }}><Ic n="trash" s={16} />Remove point</button></>; }
  return <>
    {ui === 'text' && <textarea className="field" id="tx" aria-label="Your text" rows={Math.min(4, d.s.split('\n').length)} value={d.s} onFocus={e => d.s === 'Your text' && e.target.select()} onChange={e => upd({ s: e.target.value })} />}
    {(ui === 'smart' || ui === 'cut') && !S.all && <><div className="chips"><Chip on={!T.minus} onClick={() => { T.minus = 0; bump(); }}><Ic n="plus" s={15} />Add</Chip><Chip on={T.minus} onClick={() => { T.minus = 1; bump(); }}><Ic n="minus" s={15} />Take away</Chip><Chip onClick={pickSubject}><Ic n="user-round" s={15} />Whole subject</Chip></div></>}
    {ui === 'smart' && <div className="chips"><Chip on={!d.inv} onClick={() => upd({ inv: 0 })}>Edit selection</Chip><Chip on={d.inv} onClick={() => upd({ inv: 1 })}>Edit the rest</Chip><Chip on={d.show} onClick={() => upd({ show: d.show ? 0 : 1 })}><Ic n="eye" s={15} />Show</Chip></div>}
    {ui === 'rotate' && <div className="chips"><Chip onClick={() => upd({ q: (d.q + 3) % 4 })}><Ic n="rotate-ccw" s={16} />Left</Chip><Chip onClick={() => upd({ q: (d.q + 1) % 4 })}><Ic n="rotate-cw" s={16} />Right</Chip><Chip on={d.fh} onClick={() => upd({ fh: 1 - d.fh })}><Ic n="flip-h" s={16} />Flip</Chip><Chip on={d.fv} onClick={() => upd({ fv: 1 - d.fv })}><Ic n="flip-v" s={16} />Upside down</Chip></div>}
    {(t.opt || []).map(([k, ns]) => <div className="chips" key={k}>{ns.map((n, i) => <Chip key={n} on={d[k] === i} data-o={k} data-v={i} onClick={() => upd({ [k]: i })}>{n}</Chip>)}</div>)}
    {(ui === 'dbl' || (ui === 'cut' && d.m === 3)) && <button className={'btn wide' + (d.img ? '' : ' go')} onClick={secondPhoto}><Ic n="image-plus" s={18} />{d.img ? 'Change' : 'Choose'} {ui === 'cut' ? 'background photo' : 'second photo'}</button>}
    {(ui === 'text' || t.col?.(d) || (ui === 'smart' && d.ta > 0)) && <ColorPicker value={d.col} label={ui === 'text' ? 'Text colour' : 'Colour'} onChange={col => upd({ col })} />}
    {d.t === 'wb' && !S.all && <div className="chips"><Chip onClick={autoWb}><Ic n="wand-sparkles" s={16} />Auto</Chip></div>}
    {t.p && <Sliders ps={t.p} v={d} set={set} />}
    {['heal', 'brush', 'erase'].includes(ui) && <button className="btn wide" disabled={!d.s.length} onClick={() => upd({ s: d.s.slice(0, ui === 'heal' ? T.n?.pop() ?? -1 : -1) })}><Ic n="undo" s={17} />Undo last stroke</button>}
    {ui === 'erase' && <p className="note">Cover the whole object and a little around it, shadow included.</p>}
    {ui === 'cut' && d.m === 0 && <p className="note">Save as PNG to keep the transparent background.</p>}
  </>;
}
function Curve({ T }) {
  const ref = useRef(), drag = useRef(-1), pad = 12, pts = T.d.c[T.sel];
  useEffect(() => { const c = ref.current, x = c.getContext('2d'), q = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight, X = v => pad + v * (W - 2 * pad), Y = v => H - pad - v * (H - 2 * pad); c.width = W * q; c.height = H * q; x.setTransform(q, 0, 0, q, 0, 0); x.strokeStyle = '#fff2'; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(X(i / 4), Y(0)); x.lineTo(X(i / 4), Y(1)); x.moveTo(X(0), Y(i / 4)); x.lineTo(X(1), Y(i / 4)); x.stroke(); } x.strokeStyle = ['#f2f2f4', '#ff6a5a', '#56c271', '#6f98ff'][T.sel]; x.lineWidth = 2.5; x.beginPath(); curveTable(pts).forEach((v, i) => x.lineTo(X(i / 255), Y(v))); x.stroke(); x.fillStyle = '#fff'; for (const [a, b] of pts) { x.beginPath(); x.arc(X(a), Y(b), 6.5, 0, 7); x.fill(); } });
  const pos = e => { const r = ref.current.getBoundingClientRect(); return [clamp((e.clientX - r.left - pad) / (r.width - 2 * pad), 0, 1), clamp(1 - (e.clientY - r.top - pad) / (r.height - 2 * pad), 0, 1)]; }, set = n => upd({ c: T.d.c.map((q, i) => i === T.sel ? n : q) }), near = p => pts.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < .08);
  return <canvas ref={ref} id="cu" className="cu" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const p = pos(e); let i = near(p); if (i < 0 && p[0] > pts[0][0] + .02 && p[0] < pts[pts.length - 1][0] - .02) { const n = [...pts, p].sort((a, b) => a[0] - b[0]); i = n.indexOf(p); set(n); } drag.current = i; }} onPointerMove={e => { const i = drag.current; if (i < 0 || !e.buttons) return; const p = pos(e), lo = i ? pts[i - 1][0] + .02 : 0, hi = i < pts.length - 1 ? pts[i + 1][0] - .02 : 1; set(pts.map((q, j) => j === i ? [clamp(p[0], lo, hi), p[1]] : q)); }} onPointerUp={() => drag.current = -1} onDoubleClick={e => { const i = near(pos(e)); if (i > 0 && i < pts.length - 1) set(pts.filter((_, j) => j !== i)); }} />;
}

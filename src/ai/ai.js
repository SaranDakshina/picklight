import { makeCanvas } from '../engine/gl.js';
let w, n = 0; const wait = new Map();
function worker() {
  if (w) return w; w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.postMessage({ base: new URL(import.meta.env.BASE_URL, location.href).href });
  w.onmessage = ({ data: m }) => { const q = wait.get(m.id); if (!q) return; if (m.load !== undefined) q.on({ load: m.load, size: m.size }); else if (m.work) q.on({ work: true }); else { wait.delete(m.id); m.error ? q.no(Error(m.error)) : q.ok(m.done); } };
  w.onerror = e => { for (const q of wait.values()) q.no(Error(e.message || 'AI stopped')); wait.clear(); w = null; }; return w;
}
export const pixels = c => { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); return { data: d.data.buffer, w: c.width, h: c.height }; };
export const ask = (task, payload, on = () => {}) => new Promise((ok, no) => { const id = ++n; wait.set(id, { ok, no, on }); worker().postMessage({ task, payload, id }); });
// one-channel result → canvas; blur softens hard edges a little
export function mapCanvas(r, blur = 0, W = r.w, H = r.h) {
  const c = makeCanvas(r.w, r.h), x = c.getContext('2d'), d = x.createImageData(r.w, r.h); for (let i = 0; i < r.data.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = r.data[i]; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0);
  if (!blur && W === r.w) return c; const o = makeCanvas(W, H), y = o.getContext('2d'); if (blur) y.filter = `blur(${blur}px)`; y.drawImage(c, 0, 0, W, H); return o;
}

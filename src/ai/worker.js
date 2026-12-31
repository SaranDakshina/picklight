// Every AI model runs here, on the person's own device. Photos are never uploaded.
import { env, pipeline, SamModel, AutoProcessor, RawImage, Tensor } from '@huggingface/transformers';
import * as ort from 'onnxruntime-web/webgpu';

let base = '/', gpu = null, sam = null; const models = {};
const post = (m, t) => self.postMessage(m, t || []);

async function hasGpu() { if (gpu !== null) return gpu; try { const a = await navigator.gpu?.requestAdapter(); gpu = !!a && a.features.has('shader-f16'); } catch { gpu = false; } return gpu; }
// one progress figure across all the files of a model
function meter(id) { const f = {}; return p => { if (p.status === 'progress' && p.total) { f[p.file] = [p.loaded, p.total]; const v = Object.values(f), a = v.reduce((s, x) => s + x[0], 0), b = v.reduce((s, x) => s + x[1], 0); if (b > 1e6) post({ id, load: a / b, size: b }); } }; }
async function load(key, id, make) { if (!models[key]) models[key] = make(meter(id)).catch(e => { delete models[key]; throw e; }); return models[key]; }
const raw = p => new RawImage(new Uint8ClampedArray(p.data), p.w, p.h, 4).rgb();
async function eitherDevice(make) { if (await hasGpu()) try { return await make('webgpu', 'fp16'); } catch (e) { console.warn('GPU path failed, using the processor', e); } return make('wasm', 'q8'); }

// small gaps inside a selection are almost always mistakes, so close them
function fillHoles(d, w, h) { const seen = new Uint8Array(d.length), q = new Int32Array(d.length), max = d.length * .012; for (let s = 0; s < d.length; s++) { if (d[s] || seen[s]) continue; let a = 0, b = 0, edge = false; q[b++] = s; seen[s] = 1; while (a < b) { const i = q[a++], x = i % w, y = (i / w) | 0; if (!x || !y || x === w - 1 || y === h - 1) edge = true; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < d.length && !d[j] && !seen[j]) { seen[j] = 1; q[b++] = j; } } if (!edge && b < max) for (let k = 0; k < b; k++) d[q[k]] = 255; } }

const tasks = {
  async subject(p, id) {
    const seg = await load('subject', id, cb => eitherDevice((device, dtype) => pipeline('background-removal', 'onnx-community/ormbg-ONNX', { device, dtype, progress_callback: cb })));
    post({ id, work: 1 }); const r = await seg(raw(p)), im = Array.isArray(r) ? r[0] : r, n = im.width * im.height, out = new Uint8Array(n), c = im.channels; for (let i = 0; i < n; i++) out[i] = im.data[i * c + c - 1]; return { data: out, w: im.width, h: im.height };
  },
  async depth(p, id) {
    const est = await load('depth', id, cb => eitherDevice((device, dtype) => pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', { device, dtype, progress_callback: cb })));
    post({ id, work: 1 }); const { depth } = await est(raw(p)); return { data: new Uint8Array(depth.data), w: depth.width, h: depth.height };
  },
  async pick(p, id) {
    const [model, proc] = await load('sam', id, async cb => { const m = 'Xenova/slimsam-77-uniform'; return [await SamModel.from_pretrained(m, { device: 'wasm', dtype: 'q8', progress_callback: cb }), await AutoProcessor.from_pretrained(m)]; });
    post({ id, work: 1 }); if (sam?.key !== p.key) { const inputs = await proc(raw(p)); sam = { key: p.key, inputs, emb: await model.get_image_embeddings(inputs) }; }
    const [rh, rw] = sam.inputs.reshaped_input_sizes[0], n = p.points.length;
    const input_points = new Tensor('float32', p.points.flatMap(q => [q[0] * rw, q[1] * rh]), [1, 1, n, 2]), input_labels = new Tensor('int64', p.points.map(q => BigInt(q[2])), [1, 1, n]);
    const o = await model({ ...sam.emb, input_points, input_labels }), masks = await proc.post_process_masks(o.pred_masks, sam.inputs.original_sizes, sam.inputs.reshaped_input_sizes);
    const m = masks[0], [, k, h, w] = m.dims, s = o.iou_scores.data; let best = 0; for (let i = 1; i < k; i++) if (s[i] > s[best]) best = i;
    const out = new Uint8Array(w * h); for (let i = 0; i < out.length; i++) out[i] = m.data[best * w * h + i] ? 255 : 0; fillHoles(out, w, h); return { data: out, w, h };
  },
  async erase(p, id) {
    const s = await load('erase', id, async cb => {
      const url = base + 'models/migan.onnx', c = await caches.open('picklight-ai').catch(() => null); let r = await c?.match(url);
      if (!r) { r = await fetch(url); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw Error('download ' + r.status); const total = +r.headers.get('content-length') || 28079181, rd = r.body.getReader(), parts = []; let got = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; cb({ status: 'progress', file: 'm', loaded: got, total }); } const b = new Blob(parts); c?.put(url, new Response(b)).catch(() => {}); r = new Response(b); }
      return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'] });
    });
    post({ id, work: 1 }); const { w, h } = p, n = w * h, d = new Uint8ClampedArray(p.data), im = new Uint8Array(n * 3), mk = new Uint8Array(p.mask).map(x => x > 127 ? 0 : 255);
    for (let i = 0; i < n; i++) { im[i] = d[i * 4]; im[i + n] = d[i * 4 + 1]; im[i + 2 * n] = d[i * 4 + 2]; }
    const [a, b] = s.inputNames, r = await s.run({ [a]: new ort.Tensor('uint8', im, [1, 3, h, w]), [b]: new ort.Tensor('uint8', mk, [1, 1, h, w]) }), q = r[s.outputNames[0]].data, out = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i++) { out[i * 4] = q[i]; out[i * 4 + 1] = q[i + n]; out[i * 4 + 2] = q[i + 2 * n]; out[i * 4 + 3] = 255; } return { data: out, w, h };
  },
};
let queue = Promise.resolve();
self.onmessage = ({ data: m }) => {
  if (m.base) { base = m.base; env.allowLocalModels = false; env.backends.onnx.wasm.wasmPaths = { mjs: base + 'ort/ort.mjs', wasm: base + 'ort/ort.wasm' }; ort.env.wasm.wasmPaths = env.backends.onnx.wasm.wasmPaths; return; }
  queue = queue.then(async () => { try { const r = await tasks[m.task](m.payload, m.id); post({ id: m.id, done: r }, [r.data.buffer]); } catch (e) { console.error(e); post({ id: m.id, error: String(e?.message || e) }); } });
};

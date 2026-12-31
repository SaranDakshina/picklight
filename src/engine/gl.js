// three.js layer: render targets, full-screen passes, LUT volumes and read-back.
import * as THREE from 'three';
import { HEAD, FS } from './shaders.js';

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export const surface = document.createElement('canvas');
export let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas: surface, alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); } catch (e) { console.warn(e); }
if (renderer) { renderer.setPixelRatio(1); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false; renderer.debug.checkShaderErrors = true; }
export const MAXTEX = renderer ? Math.min(4096, renderer.capabilities.maxTextureSize) : 0;
const HALF = renderer && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));

const scene = new THREE.Scene(), camera = new THREE.Camera(), geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const mesh = new THREE.Mesh(geo); mesh.frustumCulled = false; scene.add(mesh);
const VS = `in vec3 position;out vec2 v;uniform float fy;void main(){vec2 p=position.xy*.5+.5;v=vec2(p.x,mix(p.y,1.-p.y,fy));gl_Position=vec4(position.xy,0.,1.);}`;

const mats = {}, ZERO = { float: 0, int: 0, vec2: [0, 0], vec3: [0, 0, 0], vec4: [0, 0, 0, 0] };
function material(name) {
  if (mats[name]) return mats[name];
  const src = HEAD + FS[name], uniforms = { fy: { value: 0 } }, kinds = {};
  for (const [, type, list] of src.matchAll(/uniform\s+(?:highp\s+)?(\w+)\s+([^;]+);/g)) for (const q of list.split(',')) {
    const m = q.trim().match(/^(\w+)(?:\[(\d+)\])?$/); kinds[m[1]] = { type, n: +m[2] || 0 };
    const z = ZERO[type] ?? null; uniforms[m[1]] = { value: m[2] ? new Float32Array(+m[2] * (Array.isArray(z) ? z.length : 1)) : z };
  }
  const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: src, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  return mats[name] = { m, kinds };
}

const pool = {};
function target(w, h, half, mip) {
  return new THREE.WebGLRenderTarget(w, h, { type: half && HALF ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace, depthBuffer: false, stencilBuffer: false, magFilter: THREE.LinearFilter, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: !!mip });
}
export function tex(w, h, half = 0, mip = 0) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); const k = [w, h, half, mip].join();
  const r = pool[k]?.pop(); if (r) return r; const rt = target(w, h, half, mip); return { rt, tx: rt.texture, w, h, k, half, m: null };
}
export function free(t) {
  if (!t || t.keep) return; if (t.m) { free(t.m); t.m = null; }
  if (!t.rt) { t.tx.dispose(); return; } const a = pool[t.k] ||= []; if (a.length < 3) a.push(t); else t.rt.dispose();
}
export function dispose(t) { if (!t) return; t.keep = false; if (t.m) { dispose(t.m); t.m = null; } (t.rt || t.tx).dispose(); }
export function flush() { for (const k in pool) { pool[k].forEach(t => t.rt.dispose()); delete pool[k]; } }
export function mips(t) { if (!t.m && t.w + t.h > 4) t.m = draw('copy', tex(t.w, t.h, t.half, 1), { u: t }); return t; }
export function upload(src, keep) {
  const tx = new THREE.CanvasTexture(src); tx.flipY = false; tx.colorSpace = THREE.NoColorSpace; tx.premultiplyAlpha = false; tx.generateMipmaps = false; tx.minFilter = tx.magFilter = THREE.LinearFilter;
  return { tx, w: src.width, h: src.height, half: 0, m: null, keep };
}
export function dataTex(data, w, h) { const tx = new THREE.DataTexture(data, w, h); tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.needsUpdate = true; return { tx, w, h, half: 0, m: null }; }
export function lutTex(n, data) {
  const tx = new THREE.Data3DTexture(data, n, n, n); tx.format = THREE.RGBAFormat; tx.type = THREE.UnsignedByteType; tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.wrapS = tx.wrapT = tx.wrapR = THREE.ClampToEdgeWrapping; tx.needsUpdate = true;
  return { tx, n };
}
export function draw(name, out, set) {
  const { m, kinds } = material(name);
  for (const k in kinds) {
    const { type, n } = kinds[k], u = m.uniforms[k]; let x = k === 'sz' ? [set.u.w, set.u.h] : set[k];
    if (type.startsWith('sampler')) { u.value = x ? (x.m || x).tx : null; continue; }
    if (x === undefined) x = n ? new Float32Array(n * (Array.isArray(ZERO[type]) ? ZERO[type].length : 1)) : ZERO[type];
    u.value = x;
  }
  m.uniforms.fy.value = out ? 0 : 1; m.uniformsNeedUpdate = true; mesh.material = m;
  renderer.setRenderTarget(out ? out.rt : null); renderer.render(scene, camera); if (out?.m) { free(out.m); out.m = null; } return out;
}
export const pass = (name, t, set = {}, w = t.w, h = t.h) => draw(name, tex(w, h), { u: t, ...set });
export function readTex(t) { const d = new Uint8Array(t.w * t.h * 4); renderer.readRenderTargetPixels(t.rt, 0, 0, t.w, t.h, d); return new Uint8ClampedArray(d.buffer); }
// draw a texture into an ordinary 2D canvas
export function blit(t, c, w = t.w, h = t.h) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (surface.width < w || surface.height < h) renderer.setSize(Math.max(surface.width, w), Math.max(surface.height, h), false);
  renderer.setRenderTarget(null); renderer.setViewport(0, 0, w, h); if (w < t.w * .7) mips(t); draw('copy', null, { u: t });
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } c.getContext('2d').drawImage(surface, 0, surface.height - h, w, h, 0, 0, w, h); return c;
}
export const toCanvas = t => blit(t, makeCanvas(1, 1));

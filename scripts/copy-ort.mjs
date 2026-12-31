// The AI runtime is served from our own site, so nothing loads from a third-party CDN.
import fs from 'fs'; import path from 'path';
const from = 'node_modules/onnxruntime-web/dist', to = 'public/ort'; fs.mkdirSync(to, { recursive: true });
for (const x of ['mjs', 'wasm']) fs.copyFileSync(path.join(from, `ort-wasm-simd-threaded.asyncify.${x}`), path.join(to, `ort.${x}`));

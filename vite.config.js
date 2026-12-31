import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// The extern-wasm condition stops a second copy of the 28 MB AI runtime being bundled; we serve public/ort instead.
const conditions = ['onnxruntime-web-use-extern-wasm', 'module', 'browser', 'development|production'];
export default defineConfig({ base: './', resolve: { conditions }, plugins: [react()], worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 2500 } });

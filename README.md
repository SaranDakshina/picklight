# Picklight

A photo editor with private AI. Edit a whole set together or one photo at a time, then save at exact Instagram sizes.

- **Website:** https://sarandakshina.github.io/picklight/
- **Mac app:** see [Releases](https://github.com/SaranDakshina/picklight/releases)

## What makes it different
Every AI tool runs on the person's own device: background removal, tap-to-select, object eraser, portrait blur and relighting. There is no account, no upload and no cost per edit. Each model downloads once, the first time it is used.

## Built with
React for the interface, three.js (WebGL 2) for every edit, transformers.js and ONNX Runtime for AI, Electron for the Mac app.

## Run it
```
npm install
npm run dev        # website, at localhost:5173
npm run desktop    # Mac app from source
npm run dist:mac   # Mac installers, in release/
```
Pushing to `main` updates the website. Pushing a tag such as `v1.0.1` builds and releases the Mac app.

## Where things are
- `src/engine` edits, shaders, LUTs and typed commands
- `src/ai` the on-device models
- `src/ui` and `src/App.jsx` the workspace
- `electron` the Mac app

## AI models
| Used for | Model | Licence |
| --- | --- | --- |
| Subject and background | [ormbg](https://huggingface.co/onnx-community/ormbg-ONNX) | Apache 2.0 |
| Tap to select | [SlimSAM](https://huggingface.co/Xenova/slimsam-77-uniform) | Apache 2.0 |
| Depth | [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) | Apache 2.0 |
| Object eraser | [MI-GAN](https://github.com/Picsart-AI-Research/MI-GAN) | MIT |

Icons: Lucide (ISC). Test photos: scikit-image sample data (NASA portrait, coffee, cat).

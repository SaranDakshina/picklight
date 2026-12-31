# Picklight

A photo editor with private AI. Edit a whole set together or one photo at a time, then save at exact Instagram sizes.

- **Website:** https://sarandakshina.github.io/picklight/
- **Mac app:** see [Releases](https://github.com/SaranDakshina/picklight/releases)

## What makes it different
**Templates that use your edited photos.** 29 carousels run photos and lettering across the swipe: travel, sport, fun, motivation, food, music, love, pets, business and plain layouts. 67 occasion scenes put your photo inside an illustration: 23 festivals, 17 celebrations, 15 places from Tamil Nadu to New Zealand, plus fun, sport, motivation and business. The on-device AI cuts people out so they can stand in front of the art. Words, fonts, lettering effects, colours and photos can all be changed, and slides save numbered in posting order. All the art is original and drawn in code.

**Private AI.** Every AI tool runs on the person's own device: background removal, tap-to-select, object eraser, portrait blur and relighting. There is no account, no upload and no cost per edit. Each model downloads once, the first time it is used.

## Built with
React for the interface, three.js (WebGL 2) for every edit, transformers.js and ONNX Runtime for AI, Electron for the Mac app.

## Run it
```
npm install
npm run dev        # website, at localhost:5173
npm run desktop    # Mac app from source
npm run dist:mac   # Mac installers, in release/
```
Pushing to `main` updates the website. To release the Mac app, raise the version in `package.json`, then run the **Mac app** workflow from the Actions tab.

## Where things are
- `src/templates` carousels, occasion scenes, places and their illustrations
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

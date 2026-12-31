// "Type what you want": plain words → ordinary edits. Rules, not a chatbot, so it is instant and offline.
import { LOOKS } from './engine.js';
import { OCCASIONS } from '../templates/occasions.js';
import { CAROUSELS } from '../templates/carousels.js';
const T = [ // words, setting, amount
  [/bright(er|en)?|lighter|lighten|too dark/, 'br', 30], [/dark(er|en)|too bright/, 'br', -30], [/contrast|punch(y|ier)?/, 'ct', 30], [/flat(ter)?|softer contrast/, 'ct', -30],
  [/vivid|colou?rful|saturat|vibrant/, 'sa', 35], [/muted|desaturat|less colou?r/, 'sa', -35], [/warm(er|th)?|golden|cosy|cozy/, 'wa', 35], [/cool(er)?|cold(er)?|bluer/, 'wa', -35], [/shadows?/, 'sd', 40], [/highlights?|sky detail|blown/, 'hi', -45], [/ambian/, 'am', 40],
];
export function parse(text) {
  let s = ' ' + text.toLowerCase().replace(/[^\w:.' ]+/g, ' ; ') + ' '; const tune = {}, out = [], take = re => { const m = s.match(re); if (m) s = s.replace(re, ' '); return m; };
  for (const t of CAROUSELS) if (new RegExp(`\\b${t.n.toLowerCase()}\\b`).test(s) && /carousel|template/.test(s)) { s = s.replace(t.n.toLowerCase(), ' '); out.push({ deck: t.id, say: `made a ${t.n} carousel` }); break; }
  if (!out.length && /\bcarousel\b/.test(s)) out.push({ deck: 'flow', say: 'made a Seamless carousel' }); s = s.replace(/\b(carousel|template)\b/g, ' ');
  for (const o of OCCASIONS) { const w = { love: 'valentine\\w*', newyear: 'new year', lunar: 'lunar new year|chinese new year', baby: 'baby', mum: 'mother\\w*|mum\\w*', dad: 'father\\w*|dad\\w*', news: 'sale|launch' }[o.id] || o.n.toLowerCase(); if (o.id === 'newyear' && /lunar|chinese/.test(s)) continue; if (take(new RegExp(`\\b(${w})\\b( frame| border| card| theme)?`))) { out.push({ occ: o.id, say: `added the ${o.n} frame` }); break; } }
  if (take(/\b(remove|cut out|delete|erase|transparent|no)\b[\w ]{0,12}\bbackground\b/)) out.push({ ai: 'cut', set: { m: 0 }, say: 'removed the background' });
  if (take(/\b(blur|blurry|blurred|soft)\b[\w ]{0,8}\bbackground\b|\bbackground\b[\w ]{0,6}\bblur(red|ry)?\b|\bportrait mode\b|\bbokeh\b/)) out.push({ ai: 'dblur', set: {}, say: 'blurred the background' });
  const bg = take(/\b(white|black|red|blue|green|yellow|pink|grey|gray)\b background/); if (bg) out.push({ ai: 'cut', set: { m: 1, col: { white: '#ffffff', black: '#111111', red: '#d4301d', blue: '#2f6fd0', green: '#3d8f5f', yellow: '#f2b632', pink: '#f0a3b8', grey: '#9a9aa0', gray: '#9a9aa0' }[bg[1]] }, say: `made the background ${bg[1]}` });
  if (take(/\brelight\b|\badd (a )?light\b|\bstudio light/)) out.push({ ai: 'light', set: {}, say: 'added a light' });
  if (take(/\bauto\b|\bfix (it|this|the light\w*|everything)\b|\benhance\b|\bmake (it|this) (look )?(good|better|nice)\b/)) out.push({ auto: 1, say: 'fixed light and colour' });
  if (take(/\bblack (and|&|n) white\b|\bb ?w\b|\bmonochrome\b/)) out.push({ look: 'mono', say: 'applied Mono' });
  for (const [re, id, n] of [[/\bstory\b|\breels?\b|9:16/, 'story', 'Story'], [/\bsquare\b|1:1/, 'sq', 'Square'], [/4:5|\bportrait (post|size|crop|format)\b/, 'pt', 'Portrait'], [/3:4/, 'tall', 'Tall'], [/\blandscape\b|1\.91/, 'land', 'Landscape']]) if (take(re)) out.push({ fmt: id, say: `set ${n}` });
  for (const [re, id] of [[/\bhdr\b/, 'hdr'], [/\bdrama(tic)?\b|\bmoody\b/, 'drama'], [/\bglow\b|\bdreamy\b/, 'glow'], [/\bvignette\b/, 'vig'], [/\bvintage\b|\bretro\b/, 'vintage'], [/\bgrain(y)?\b/, 'film'], [/\bsmooth(er)? skin\b|\bskin\b/, 'portrait'], [/\bsharp(er|en)?\b|\bcrisper\b/, 'details']]) if (take(re)) out.push({ tool: id, set: id === 'details' ? { sh: 40 } : {}, say: id === 'details' ? 'sharpened' : `added ${{ hdr: 'HDR', drama: 'Drama', glow: 'Glow', vig: 'a vignette', vintage: 'Vintage', film: 'grain', portrait: 'skin smoothing' }[id]}` });
  for (const l of [...LOOKS].sort((a, b) => b.n.length - a.n.length)) { const re = new RegExp(`\\b${l.n.toLowerCase().replace(/[^\w ]/g, '.')}\\b( look| filter)?`); if ((l.g === 'Mine' || !/^(crisp|golden|vivid|faded)$/i.test(l.n) || new RegExp(re.source.replace('?', '')).test(s)) && take(re)) { out.push({ look: l.id, say: `applied ${l.n}` }); break; } }
  for (const part of s.split(/;|\band\b|\bbut\b|\bwith\b|,/)) { const k = /\b(slight(ly)?|a (little|bit|touch)|subtle|slightly)\b/.test(part) ? .5 : /\b(much|very|a lot|really|way|super)\b/.test(part) ? 1.7 : 1, neg = /\b(less|reduce|lower|decrease|no more)\b/.test(part); for (const [re, key, v] of T) if (re.test(part)) { tune[key] = Math.max(-100, Math.min(100, Math.round((tune[key] || 0) + (neg && v > 0 ? -v : v) * k))); } }
  if (Object.keys(tune).length) out.push({ tune, say: Object.entries(tune).map(([k, v]) => `${{ br: 'brightness', ct: 'contrast', sa: 'colour', wa: 'warmth', sd: 'shadows', hi: 'highlights', am: 'ambiance' }[k]} ${v > 0 ? '+' : ''}${v}`).join(', ') });
  return out;
}

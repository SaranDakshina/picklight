// Picklight for Mac: the same editor in its own window, with native open and save.
const { app, BrowserWindow, Menu, protocol, net, ipcMain, dialog, shell } = require('electron');
const path = require('path'), fs = require('fs/promises'), { pathToFileURL } = require('url');
const DIST = path.join(__dirname, '..', 'dist'), HOME = 'app://picklight/index.html', PHOTO = /\.(jpe?g|png|webp)$/i; let win = null, ready = false; const waiting = [];
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' blob: data: https://huggingface.co https://*.huggingface.co https://*.hf.co; object-src 'none'; base-uri 'none'";

function serve() {
  protocol.handle('app', async req => {
    const f = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname))); if (f !== DIST && !f.startsWith(DIST + path.sep)) return new Response('', { status: 403 });
    try { const r = await net.fetch(pathToFileURL(f).href), h = new Headers(r.headers); if (f.endsWith('.mjs')) h.set('content-type', 'text/javascript'); if (f.endsWith('.wasm')) h.set('content-type', 'application/wasm');
      // isolation lets the AI use every processor core
      h.set('cross-origin-opener-policy', 'same-origin'); h.set('cross-origin-embedder-policy', 'require-corp'); h.set('content-security-policy', CSP); return new Response(r.body, { status: r.status, headers: h }); } catch { return new Response('', { status: 404 }); }
  });
}
async function send(files) { if (!ready || !win) { waiting.push(...files); return; } const out = []; for (const f of files.filter(f => PHOTO.test(f))) try { out.push({ name: path.basename(f), type: 'image/' + path.extname(f).slice(1).toLowerCase().replace('jpg', 'jpeg'), data: await fs.readFile(f) }); } catch { } if (out.length) win.webContents.send('open', out); }
function create() {
  win = new BrowserWindow({ width: 1360, height: 880, minWidth: 880, minHeight: 600, backgroundColor: '#141416', titleBarStyle: 'hiddenInset', show: false, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.once('ready-to-show', () => win.show()); win.on('closed', () => { win = null; ready = false; });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://picklight/')) e.preventDefault(); });
  win.loadURL(HOME + (process.env.PICKLIGHT_SMOKE ? '#test' : ''));
}
const from = e => win && e.sender === win.webContents;
ipcMain.on('ready', e => { if (from(e)) { ready = true; send(waiting.splice(0)); } });
ipcMain.handle('save', async (e, files) => {
  if (!from(e) || !Array.isArray(files) || !files.length) return ''; const clean = n => path.basename(String(n)).replace(/[/\\:]/g, '-');
  if (files.length === 1) { const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('pictures'), clean(files[0][0])) }); if (r.canceled) return ''; await fs.writeFile(r.filePath, Buffer.from(files[0][1])); return path.basename(r.filePath); }
  const r = await dialog.showOpenDialog(win, { title: 'Choose a folder for your photos', buttonLabel: 'Save here', defaultPath: app.getPath('pictures'), properties: ['openDirectory', 'createDirectory'] }); if (r.canceled) return '';
  for (const [n, d] of files) { const p = path.parse(clean(n)); for (let i = 0; ; i++) try { await fs.writeFile(path.join(r.filePaths[0], p.name + (i ? ` (${i})` : '') + p.ext), Buffer.from(d), { flag: 'wx' }); break; } catch (x) { if (x.code !== 'EEXIST') throw x; } } // never replace a photo that is already there
  return path.basename(r.filePaths[0]);
});
function menu() { const go = m => () => win?.webContents.send('menu', m); Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { label: 'File', submenu: [{ label: 'Add photos…', click: go('open') }, { label: 'Save…', click: go('save') }, { type: 'separator' }, { role: 'close' }] }, { label: 'Edit', submenu: [{ label: 'Undo', click: go('undo') }, { label: 'Redo', click: go('redo') }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }, { label: 'View', submenu: [{ role: 'togglefullscreen' }, { role: 'toggleDevTools' }] }, { role: 'windowMenu' }])); }
app.on('open-file', (e, f) => { e.preventDefault(); if (win) send([f]); else { waiting.push(f); if (app.isReady()) create(); } });
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } }); app.on('activate', () => { if (!win) create(); }); app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.whenReady().then(() => { serve(); menu(); create(); if (process.env.PICKLIGHT_SMOKE) require('./smoke.cjs')(win, app); });

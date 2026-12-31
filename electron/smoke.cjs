// Used by the build only: opens the packaged app, edits a sample photo with real AI, and takes pictures.
const fs = require('fs'), path = require('path');
module.exports = async (win, app) => {
  const out = process.env.PICKLIGHT_SMOKE, log = [], js = s => win.webContents.executeJavaScript(s, true), wait = n => new Promise(r => setTimeout(r, n)); fs.mkdirSync(out, { recursive: true }); win.webContents.on('console-message', e => { if (e.level === 'error') log.push(e.message); });
  const shot = async n => fs.writeFileSync(path.join(out, n + '.png'), (await win.webContents.capturePage()).toPNG()), until = async (s, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(s).catch(() => false)) return true; await wait(400); } return false; }; let code = 1;
  try {
    const ok = [await until('!!window.__t?.S.ready', 30000)]; log.push('gl ' + await js('__t.S.gl') + ' isolated ' + await js('crossOriginIsolated')); await js(`document.querySelector('.empty .btn').click()`); ok.push(await until('__t.S.ph.length===3', 20000)); await wait(1500); await shot('mac-all');
    await js('document.querySelector(".tile").click()'); await wait(1200); await js(`document.querySelector('[data-tab=ai]').click()`); await wait(300); const t = Date.now(); await js(`document.querySelector('[data-tool=light]').click()`); ok.push(await until(`__t.S.tool?.d.t==='light'`, 240000)); log.push('relight ready in ' + (Date.now() - t) + ' ms'); await wait(1500); await shot('mac-relight'); log.push(JSON.stringify(ok)); code = ok.every(Boolean) ? 0 : 1;
  } catch (e) { log.push(String(e.stack)); } fs.writeFileSync(path.join(out, 'mac-log.txt'), log.join('\n')); app.exit(code);
};

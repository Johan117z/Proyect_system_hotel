'use strict';
/* Pruebas de interfaz sobre file:// con Chrome o Edge en modo sin ventana, sin dependencias
   (usa el protocolo DevTools y el WebSocket de Node 22 o posterior).
     node tests/browser.js                  revisa anchos, temas y flujos
     node tests/browser.js --capturas DIR   además guarda capturas en DIR
   Si el navegador está en otra ruta, indíquela en la variable CHROME_PATH. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const flows = require('./browser-flows');

const ROOT = path.join(__dirname, '..');
const CANDIDATES = [process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function launch() {
  const exe = CANDIDATES.find(p => p && fs.existsSync(p));
  if (!exe) throw new Error('No se encontró Chrome ni Edge. Defina CHROME_PATH.');
  // Perfil de pruebas reutilizable en la carpeta temporal; los datos se reinician desde la página
  const profile = path.join(os.tmpdir(), 'gc-ui-perfil');
  fs.mkdirSync(profile, { recursive: true });
  const proc = spawn(exe, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const port = await new Promise((ok, fail) => {
    let log = '';
    const timer = setTimeout(() => { proc.kill(); fail(new Error('El navegador no abrió el puerto de pruebas')); }, 20000);
    proc.stderr.on('data', chunk => { log += chunk; const m = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(log); if (m) { clearTimeout(timer); ok(m[1]); } });
  });
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  let seq = 0;
  const pending = new Map(), errors = [], waiters = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const p = pending.get(m.id); pending.delete(m.id); return m.error ? p.fail(new Error(m.error.message)) : p.ok(m.result); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Page.loadEventFired') waiters.splice(0).forEach(f => f());
  };
  const send = (method, params) => new Promise((ok, fail) => { const id = ++seq; pending.set(id, { ok, fail }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });   // sin ventana, los eventos de foco también deben ocurrir

  const page = {
    errors, send,
    async eval(code) {
      const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async size(width, height) { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 }); await sleep(150); },
    async media(features, type) { await send('Emulation.setEmulatedMedia', { media: type || '', features: Object.entries(features).map(([name, value]) => ({ name, value })) }); },
    async load() {
      const done = new Promise(r => waiters.push(r));
      await send('Page.navigate', { url: pathToFileURL(path.join(ROOT, 'index.html')).href });
      await done; await sleep(250);
    },
    async key(key, code, keyCode) { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: keyCode, text: type === 'keyDown' && key === 'Enter' ? '\r' : undefined }); },
    async shot(file) { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); },
    // Datos de demostración recién construidos y sesión iniciada
    async fresh(user) {
      await this.eval('localStorage.clear(); sessionStorage.clear()'); await this.load();
      if (user) await this.eval(`GC.auth.login('${user}', '${user === 'admin' ? 'admin123' : 'recep123'}'); GC.ui.showApp()`);
      await sleep(100);
    },
    async close() { try { await send('Browser.close'); } catch (e) { proc.kill(); } await sleep(500); }
  };
  return page;
}

async function main() {
  const i = process.argv.indexOf('--capturas'), shots = i > 0 ? path.resolve(process.argv[i + 1]) : null;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const page = await launch(), failures = [];
  const report = (name, problems) => {
    console.log(`${problems.length ? 'FALLA' : 'OK   '} ${name}`);
    problems.forEach(p => { console.log(`        ${p}`); failures.push(`${name}: ${p}`); });
  };
  try {
    await page.size(1280, 800); await page.load();
    for (const flow of flows) {
      const before = page.errors.length;
      let problems;
      try { problems = await flow.run(page, shots); } catch (e) { problems = [e.message.split('\n')[0]]; }
      report(flow.name, problems.concat(page.errors.slice(before)));
    }
  } finally { await page.close(); }
  console.log(failures.length ? `\n${failures.length} problemas.` : '\nSin problemas.');
  process.exitCode = failures.length ? 1 : 0;
}
if (require.main === module) main();
module.exports = { launch };

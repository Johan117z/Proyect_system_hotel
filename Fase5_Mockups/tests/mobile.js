'use strict';
/* Pruebas de la versión móvil sobre file:// con Chrome o Edge sin ventana (Node 22 o posterior).
     node tests/mobile.js                         revisa viewports, texto al 200 % y flujos táctiles
     node tests/mobile.js --capturas capturas-movil   además guarda las capturas a 390 × 844
   Es una emulación en un navegador de escritorio: no sustituye la prueba en teléfonos reales. */
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./browser');
const { inPage } = require('./browser-flows');

const VIEWPORTS = [[360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [844, 390], [768, 1024], [1024, 768]];
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Se ejecuta en la página: desbordes horizontales, texto cortado, controles pequeños y sin nombre */
const AUDIT = `window.mAudit = (where, W, min, zoom) => {
  const out = [], root = document.querySelector('.modal') || (document.querySelector('#app').hidden ? document.querySelector('#loginScreen') : document.body);
  const seen = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sr-only,caption,[inert],[hidden],.app.collapsed .nav-label,.app.collapsed .brand-text') && !(e.closest('thead') && e.closest('thead').getBoundingClientRect().width <= 1) && !(e.closest('details:not([open])') && !e.closest('summary'));
  const scroller = e => { for (let p = e.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.matches(zoom ? '.cal-wrap,.m-chips,.table-wrap' : '.cal-wrap,.m-chips')) return true; return false; };
  const doc = document.documentElement.scrollWidth;
  if (doc > W + 1) out.push(where + ': la página se desplaza en horizontal (' + doc + ' > ' + W + ')');
  root.querySelectorAll('*').forEach(e => {
    if (!(e instanceof HTMLElement) || !seen(e) || scroller(e) || e.closest('.skip,.bulb')) return;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), name = (e.className || e.tagName) + ' "' + e.textContent.trim().slice(0, 30) + '"';
    if (r.width > 1 && (r.right > W + 1 || r.left < -1)) out.push(where + ': se sale de la pantalla ' + name);
    if (e.matches('input,select,textarea,.m-chips,.cal-wrap,.sidebar,#nav') || (zoom && e.matches('.table-wrap'))) return;
    if (W >= 1024 && e.closest('.cal-bar')) return;   // el escritorio recorta los nombres largos, igual que antes
    if (s.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1 && e.textContent.trim()) out.push(where + ': contenido cortado en ' + name);
    if (e.matches('b,strong,.amt,.tab-label,.badge,h1,h2,h3') && s.display !== 'inline' && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) out.push(where + ': texto que no cabe en ' + name);
  });
  if (root.matches('.modal')) { const r = root.getBoundingClientRect(); if (r.top < -1 || r.bottom > innerHeight + 1) out.push(where + ': la hoja no cabe en la pantalla (' + Math.round(r.top) + ' a ' + Math.round(r.bottom) + ' de ' + innerHeight + ')'); }
  if (min) root.querySelectorAll('button,a[href],input,select,textarea,summary,[role=option],[role=menuitem]').forEach(e => {
    if (!seen(e) || e.closest('.skip') || e.type === 'hidden') return;
    const box = e.matches('input[type=checkbox],input[type=radio]') ? e.closest('label') : e;
    const r = box.getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) out.push(where + ': control de ' + Math.round(r.width) + '×' + Math.round(r.height) + ' "' + (e.textContent || e.getAttribute('aria-label') || e.name || e.id || e.className).trim().slice(0, 30) + '"');
    if (e.matches('button,a[href]') && !e.textContent.trim() && !e.getAttribute('aria-label')) out.push(where + ': control sin nombre (' + e.className + ')');
    if (e.matches('input,select,textarea') && !e.closest('label') && !e.getAttribute('aria-label') && !document.querySelector('label[for="' + e.id + '"]')) out.push(where + ': campo sin etiqueta (' + (e.name || e.id) + ')');
    if (e.matches('input:not([type=checkbox]):not([type=radio]),select,textarea') && parseFloat(getComputedStyle(e).fontSize) < 16) out.push(where + ': campo con letra menor de 16 px (' + (e.name || e.id) + ')');
  });
  // Los importes nunca se abrevian
  const abbr = root.innerText.match(/\\$\\s?[\\d.,]+\\s?(M|K|mil|millones)\\b/);
  if (abbr) out.push(where + ': importe abreviado "' + abbr[0] + '"');
  return out;
};`;

// Hojas y diálogos que se revisan en cada combinación: [pantalla, preparación]
const SHEETS = [
  ['reservas', `$('#fab').click()`, 'nueva reserva'], ['reservas', `$('#view [data-menu]').click()`, 'acciones'],
  ['reservas', `$('#view [data-act="m.filters"]').click()`, 'filtros'], ['huespedes', `$('#fab').click()`, 'registrar huésped'],
  ['habitaciones', `GC.ui.actions['dash.room'].fn(1)`, 'detalle de habitación'], ['habitaciones', `$('#fab').hidden || $('#fab').click()`, 'nueva habitación'],
  ['estadias', `$('#view [data-act="stay.folio"]').click(); $$('.fold').forEach(d => d.open = true)`, 'cuenta'],
  ['estadias', `$('#view [data-act="stay.checkout"]').click(); $$('.fold').forEach(d => d.open = true); $('[data-method="0"]') && $('[data-method="0"]').click(); $('[data-method="1"]') && $('[data-method="1"]').click()`, 'check-out'],
  ['estadias', `$('#view [data-act="stay.service"]').click()`, 'servicio'], ['estadias', `GC.ui.paymentForm(GC.repo.db.stays.find(s => s.estado === 'Activa').reservaId)`, 'pago'],
  ['facturacion', `$('#view [data-act="inv.open"]') && $('#view [data-act="inv.open"]').click()`, 'factura'],
  ['panel', `$('#tabbar [data-tab="mas"]').click()`, 'Más'], ['panel', `$('#userBtn').click()`, 'usuario'],
  ['panel', `GC.ui.openSearch(); const q = $('#modalForm').q; type(q, 'a')`, 'búsqueda'],
  ['usuarios', `$('#view [data-act="user.edit"]').click()`, 'editar usuario'], ['configuracion', `$$('#view details').forEach(d => d.open = true); $('#view [data-act="type.edit"]').click()`, 'editar tipo'],
  ['auditoria', `$('#view [data-act="m.filters"]').click()`, 'filtros de auditoría']
];

async function audit(page, user, theme, width, height, zoom) {
  await page.size(width, height);
  await page.media({ 'prefers-color-scheme': theme === 'oscuro' ? 'dark' : 'light', 'prefers-reduced-motion': 'reduce' });
  await page.fresh();
  const min = width < 1024, phone = width < 600, problems = [];
  const prepare = () => page.eval(`${AUDIT}; document.documentElement.style.fontSize = '${zoom ? '200%' : ''}'`);
  const look = async where => { await sleep(60); problems.push(...await page.eval(`mAudit(${JSON.stringify(where)}, ${width}, ${min}, ${zoom})`)); };
  await prepare(); await look('inicio de sesión');
  await page.eval(`GC.auth.login('${user}', '${user === 'admin' ? 'admin123' : 'recep123'}'); GC.ui.showApp()`); await sleep(80);
  const views = await page.eval('GC.ui.visibleViews()');
  for (const v of views) {
    await page.eval(`GC.ui.go('${v}')`); await look(v);
    if (v === 'configuracion' || v === 'usuarios' || v === 'estadias') { await page.eval(`document.querySelectorAll('#view details').forEach(d => d.open = true)`); await look(`${v} desplegado`); }
  }
  if (phone) {
    await page.eval(`GC.ui.state.calMode = 'semana'; GC.ui.go('calendario')`); await look('calendario semana');
    await page.eval(`GC.ui.state.calMode = 'dia'`);
    for (const [view, code, name] of SHEETS) {
      if (!views.includes(view)) continue;
      await page.eval(`GC.ui.closeModal(); GC.ui.go('${view}')`); await sleep(40);
      await inPage(page, code);
      if (await page.eval(`!!document.querySelector('.modal')`)) await look(`hoja ${name}`);
      else if (!(name === 'nueva habitación' && user !== 'admin')) problems.push(`no se abrió la hoja ${name}`);
      await page.eval('GC.ui.closeModal()'); await sleep(40);
    }
  }
  await page.eval(`document.documentElement.style.fontSize = ''`);
  await page.media({});
  return [...new Set(problems)];
}

/* ---------- Flujos a 390 px con toques reales sobre el elemento visible ---------- */
function driver(page, p) {
  const tap = async (selector, what) => {
    const at = await page.eval(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find(x => x.getClientRects().length); if (!e) return null;
      e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
      return { x, y, free: !!top && (e === top || e.contains(top)), over: top ? top.tagName + '.' + top.className + ' «' + top.textContent.trim().slice(0, 40) + '» en ' + Math.round(x) + ',' + Math.round(y) + ' ' + (top.closest('[class]') || top).className : 'nada' }; })()`);
    if (!at) throw new Error(`no está visible: ${what || selector}`);
    if (!at.free) p.push(`${what || selector} está tapado por ${at.over}`);
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
    await sleep(150);
  };
  const write = async (selector, text) => { await tap(selector); await page.eval(`document.querySelector(${JSON.stringify(selector)}).value = ''`); await page.send('Input.insertText', { text }); await sleep(60); };
  const check = (ok, msg) => { if (!ok) p.push(msg); };
  return { tap, write, check, get: code => page.eval(code) };
}

const FLOWS = [
  ['inicio de sesión: formulario en el primer pantallazo a 360 × 640', async (page, p) => {
    await page.size(360, 640); await page.fresh();
    const d = driver(page, p);
    d.check(await d.get(`document.querySelector('#loginSubmit').getBoundingClientRect().bottom <= 640 && document.documentElement.scrollHeight <= 641`), 'el formulario no cabe sin desplazar');
    d.check(await d.get(`!document.querySelector('#demoBox').open`), 'el modo demostración debe estar plegado');
    d.check(await d.get(`(() => { const e = document.querySelector('#togglePass').getBoundingClientRect(), i = document.querySelector('#loginPass').getBoundingClientRect(); return e.right <= i.right + 1 && e.left >= i.left; })()`), 'el ojo debe ir dentro del campo');
  }],
  ['login → check-in → servicio → cuenta → check-out con pago dividido → factura', async (page, p) => {
    await page.size(390, 844); await page.fresh();
    const d = driver(page, p);
    await d.write('#loginUser', 'recepcion'); await d.write('#loginPass', 'recep123'); await d.tap('#loginSubmit'); await sleep(1100);
    d.check(await d.get(`GC.auth.role() === 'recepcion'`), 'no inició sesión');
    await d.tap('[data-tab="estadias"]', 'pestaña Estadías');
    const reserva = await d.get(`(() => { const b = document.querySelector('#view [data-act="stay.checkin"]:not([aria-disabled])'); return b ? Number(b.dataset.id) : 0; })()`);
    if (!reserva) return p.push('la demostración no tiene una llegada lista para check-in');
    await d.tap(`#view [data-act="stay.checkin"][data-id="${reserva}"]`, 'Check-in'); await d.tap('.modal footer .btn-primary', 'confirmar check-in');
    const stay = await d.get(`(GC.repo.db.stays.find(s => s.reservaId === ${reserva}) || {}).id`);
    if (!stay) return p.push('no se hizo el check-in');
    await d.tap(`#view [data-act="stay.service"][data-id="${stay}"]`, '+ Servicio');
    await d.get(`(() => { const f = document.querySelector('#modalForm'); f.catalogo.selectedIndex = 1; f.catalogo.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await d.tap('.modal footer [type=submit]', 'Agregar servicio');
    d.check(await d.get(`GC.repo.db.stays.find(s => s.id === ${stay}).servicios.length === 1`), 'no se agregó el servicio');
    d.check(await d.get(`!!document.querySelector('.modal.full .folds') && !!document.querySelector('.modal footer .due-bar')`), 'la cuenta debe abrir a pantalla completa con el saldo fijo');
    await d.tap('.fold summary', 'sección Alojamiento');
    await d.tap('.modal footer [data-act="stay.checkout"]', 'Cobrar y cerrar cuenta');
    d.check(await d.get(`/Cobrar y cerrar cuenta/.test(document.querySelector('.modal footer [type=submit]').textContent)`), 'falta el botón principal de cobro');
    const total = await d.get(`GC.stays.previewCheckOut(GC.repo.db, ${stay}).saldo`);
    await d.tap('[data-method="0"]', 'Efectivo'); await d.tap('[data-method="1"]', 'Tarjeta');
    await d.write('[name=pago_0]', '50000');
    const pays = await d.get('GC.repo.db.payments.length');
    d.check(await d.get(`(() => { const r = document.querySelector('.modal footer [type=submit]').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; })()`), 'el botón de cobro debe estar siempre visible');
    await d.tap('.modal footer [type=submit]', 'confirmar check-out');
    d.check(await d.get(`GC.repo.db.stays.find(s => s.id === ${stay}).estado === 'Finalizada'`), 'no cerró la cuenta: ' + await d.get(`(document.querySelector('#formError') || {}).textContent || ''`));
    d.check(await d.get(`GC.repo.db.payments.length === ${pays} + 2 && GC.folio.of(GC.repo.db, ${stay}).saldo === 0`), `el pago dividido no cuadra con ${total}`);
    await d.tap('[data-tab="mas"]', 'Más'); await d.tap('[data-go="facturacion"]', 'Facturación');
    d.check(await d.get(`!/Recaudado en facturas|Saldo de facturas|Cuentas abiertas/.test(document.querySelector('#view').innerText)`), 'la recepción no debe ver totales del hotel');
    await d.tap('#view [data-act="inv.open"]', 'Ver factura');
    d.check(await d.get(`!!document.querySelector('.modal.full .invoice')`), 'la factura debe abrir a pantalla completa');
    await d.get('history.back()'); await sleep(300);
    d.check(await d.get(`!document.querySelector('.modal') && GC.ui.state.view === 'facturacion'`), '«atrás» debe cerrar la factura sin salir de la pantalla');
  }],
  ['crear una reserva desde el calendario (vista Día y Semana)', async (page, p) => {
    await page.size(390, 844); await page.fresh('recepcion');
    const d = driver(page, p);
    await d.tap('[data-tab="mas"]'); await d.tap('[data-go="calendario"]');
    d.check(await d.get(`!!document.querySelector('.day-list')`), 'la vista por defecto debe ser Día');
    await d.tap('[data-act="m.calMove"][data-id="next"]', 'día siguiente');
    const key = await d.get(`document.querySelector('#view .day-list [data-act="cal.new"]').dataset.id`);
    await d.tap(`#view [data-act="cal.new"][data-id="${key}"]`, 'Reservar');
    const [room, date] = key.split('|');
    d.check(await d.get(`document.querySelector('#modalForm').entrada.value === '${date}' && GC.repo.db.rooms.find(r => r.id === ${room}).numero === (/Hab\\. (\\d+)/.exec(document.querySelector('#modalForm').habitacionId.value) || [])[1]`), 'la reserva no llega precargada');
    await d.get(`(() => { const e = document.querySelector('#modalForm').huespedId; e.value = [...document.querySelectorAll('#huespedIdList option')].pop().value; e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const n = await d.get('GC.repo.db.reservations.length');
    if (await d.get(`!document.querySelector('#overlapBox').hidden`)) await d.tap('[name=confirmaSolape]');
    await d.tap('.modal footer [type=submit]', 'Guardar reserva');
    d.check(await d.get(`GC.repo.db.reservations.length === ${n} + 1`), 'no se creó la reserva');
    await d.tap('[data-act="m.calMode"][data-id="semana"]', 'vista Semana');
    d.check(await d.get(`(() => { const w = document.querySelector('.cal-wrap.week'); return w.scrollWidth > w.clientWidth && document.documentElement.scrollWidth <= 390; })()`), 'la semana debe desplazarse dentro de su caja');
    await d.get(`document.querySelector('.cal-wrap.week').scrollLeft = 0`);
    await d.tap('.cal-wrap.week button.cal-cell', 'celda libre');
    d.check(await d.get(`!!document.querySelector('#modalForm [name=entrada]')`), 'tocar una celda libre debe abrir la reserva');
  }],
  ['marcar una habitación lista', async (page, p) => {
    await page.size(390, 844); await page.fresh('recepcion');
    const d = driver(page, p);
    await d.tap('[data-tab="habitaciones"]');
    d.check(await d.get(`document.querySelector('#fab').hidden && !document.querySelector('#view [data-menu]')`), 'la recepción no debe ver acciones de administración de habitaciones');
    const id = await d.get(`Number(document.querySelector('#view [data-act="room.ready"]').dataset.id)`);
    await d.tap(`#view [data-act="room.ready"][data-id="${id}"]`, 'Marcar lista');
    d.check(await d.get(`GC.rooms.statusToday(GC.repo.db.rooms.find(r => r.id === ${id})) === 'Disponible'`), 'la habitación no quedó disponible');
  }],
  ['buscar un huésped y llamarlo', async (page, p) => {
    await page.size(390, 844); await page.fresh('recepcion');
    const d = driver(page, p);
    const g = await d.get(`(() => { const g = GC.repo.db.guests[0]; return { doc: g.documento, tel: GC.util.telHref(g.telefono) }; })()`);
    await d.tap('#searchBtn', 'Buscar');
    d.check(await d.get(`!!document.querySelector('.modal.full') && document.activeElement === document.querySelector('#modalForm').q && !/Ctrl/.test(document.querySelector('.modal').innerText)`), 'la búsqueda debe ser a pantalla completa, enfocada y sin atajos');
    await d.write('#modalForm [name=q]', g.doc); await d.tap('.search-results [role=option]', 'resultado');
    d.check(await d.get(`GC.ui.state.view === 'huespedes' && !!document.querySelector('#view a[href="${g.tel}"]') && !!document.querySelector('#view a[href^="mailto:"]')`), 'falta el enlace para llamar o escribir');
    d.check(await d.get(`document.querySelector('#view a[href^="tel:"]').getBoundingClientRect().height >= 44`), 'el enlace para llamar es pequeño');
  }],
  ['consultar disponibilidad', async (page, p) => {
    await page.size(390, 844); await page.fresh('recepcion');
    const d = driver(page, p);
    await d.tap('[data-tab="mas"]'); await d.tap('[data-go="disponibilidad"]'); await d.tap('#availForm [type=submit]', 'Consultar');
    d.check(await d.get(`!!document.querySelector('#view .m-card [data-act="avail.reserve"]')`), 'faltan las tarjetas con «Reservar»');
    d.check(await d.get(`(() => { const busy = [...document.querySelectorAll('#view .m-card')].filter(c => /No disponible/.test(c.innerText)); return busy.length > 0 && busy.every(c => /Cruce con|Mantenimiento/.test(c.querySelector('.m-note').textContent) && !c.querySelector('[data-act="avail.reserve"]')); })()`), 'falta el motivo del cruce en texto');
  }],
  ['navegación: «atrás», hoja Más por rol, menú de usuario, «i» al tocar y motivos escritos', async (page, p) => {
    await page.size(390, 844); await page.fresh('recepcion');
    const d = driver(page, p);
    await d.tap('[data-tab="mas"]');
    d.check(await d.get(`!document.querySelector('[data-go="usuarios"]') && !!document.querySelector('[data-go="reportes"]')`), 'Más no respeta el rol de recepción');
    await d.get('history.back()'); await sleep(300);
    d.check(await d.get(`!document.querySelector('.modal') && document.activeElement.dataset.tab === 'mas'`), '«atrás» debe cerrar la hoja y devolver el foco');
    await d.tap('#userBtn'); d.check(await d.get(`!!document.querySelector('#sheetLogout') && !document.querySelector('.modal [data-act="demo.reset"]')`), 'la recepción no restablece la demo');
    await d.tap('.modal header .icon-btn', 'cerrar'); await sleep(200);
    d.check(await d.get(`!history.state`), 'cerrar desde la interfaz debe retirar la entrada del historial');
    await d.tap('#view .kpi .help', 'definición'); d.check(await d.get(`!!document.querySelector('#tooltip')`), 'la «i» debe abrir la definición al tocar');
    await d.tap('[data-tab="reservas"]');
    d.check(await d.get(`[...document.querySelectorAll('#view [aria-disabled=true]')].every(b => b.nextElementSibling && b.nextElementSibling.classList.contains('why') && b.nextElementSibling.textContent.trim())`), 'hay un botón bloqueado sin motivo escrito');
    await d.tap('#view [data-menu]', '⋯'); d.check(await d.get(`!!document.querySelector('.modal [data-sheet-menu]')`), '«⋯» debe abrir una hoja');
    await d.tap('.modal [data-act="res.detail"]', 'Ver detalle'); d.check(await d.get(`!!document.querySelector('.modal .meta')`), 'no abrió el detalle desde la hoja');
    await d.get('history.back()'); await sleep(300); d.check(await d.get(`!document.querySelector('.modal')`), '«atrás» tras encadenar hojas');
    await page.fresh('admin');
    await d.tap('[data-tab="mas"]'); d.check(await d.get(`['usuarios', 'configuracion', 'auditoria'].every(k => document.querySelector('[data-go="' + k + '"]'))`), 'Más del administrador incompleta');
    await d.tap('.modal header .icon-btn'); await d.tap('#userBtn'); await d.tap('.modal [data-act="demo.reset"]', 'Restablecer demo');
    d.check(await d.get(`/Se perderán todos los cambios/.test((document.querySelector('.modal') || {}).innerText || '')`), 'restablecer debe pedir confirmación');
  }],
  ['tema: la bombilla funciona en el teléfono', async (page, p) => {
    await page.size(390, 844); await page.media({ 'prefers-color-scheme': 'light' }); await page.fresh();
    const d = driver(page, p);
    await d.tap('.login-theme', 'bombilla del inicio'); await sleep(600);
    d.check(await d.get(`document.documentElement.dataset.theme === 'dark'`), 'no cambió el tema en el inicio de sesión');
    await d.get(`GC.auth.login('admin', 'admin123'); GC.ui.showApp()`); await sleep(100);
    await d.tap('.topbar .theme-toggle', 'bombilla superior'); await sleep(600);
    d.check(await d.get(`document.documentElement.dataset.theme === 'light'`), 'no cambió el tema en la barra superior');
    await page.media({});
  }]
];

// Pantallas para revisión visual a 390 × 844: [nombre, preparación]
const SHOTS = [
  ['panel', `GC.ui.go('panel')`], ['mapa', `GC.ui.go('panel'); [...document.querySelectorAll('#view .section-title')].pop().scrollIntoView(); window.scrollBy(0, -70)`],
  ['reservas', `GC.ui.go('reservas')`], ['estadias', `GC.ui.go('estadias')`],
  ['cuenta', `GC.ui.go('estadias'); GC.ui.folioModal(GC.stays.active(GC.repo.db)[0].id); document.querySelector('.fold').open = true`],
  ['checkout', `GC.ui.go('estadias'); GC.ui.checkOutModal(GC.stays.active(GC.repo.db)[0].id)`],
  ['habitaciones', `GC.ui.go('habitaciones')`], ['huespedes', `GC.ui.go('huespedes')`],
  ['calendario-dia', `GC.ui.state.calMode = 'dia'; GC.ui.go('calendario')`], ['calendario-semana', `GC.ui.state.calMode = 'semana'; GC.ui.go('calendario')`],
  ['disponibilidad', `GC.ui.go('disponibilidad')`], ['facturacion', `GC.ui.go('facturacion')`], ['reportes', `GC.ui.go('reportes')`],
  ['mas', `GC.ui.go('panel'); document.querySelector('[data-tab="mas"]').click()`],
  ['usuarios', `GC.ui.go('usuarios')`, 'admin'], ['tarifas', `GC.ui.state.cfgOpen = { types: true }; GC.ui.go('configuracion')`, 'admin'], ['auditoria', `GC.ui.go('auditoria')`, 'admin']
];
async function captures(page, dir) {
  fs.mkdirSync(dir, { recursive: true });
  await page.size(390, 844);
  for (const theme of ['claro', 'oscuro']) {
    await page.media({ 'prefers-color-scheme': theme === 'oscuro' ? 'dark' : 'light', 'prefers-reduced-motion': 'reduce' });
    for (const user of ['admin', 'recepcion']) {
      const shot = async name => { await sleep(350); await page.shot(path.join(dir, `${name}-${user}-${theme}-390.png`)); };
      await page.fresh(); await shot('login');
      await page.fresh(user);
      for (const [name, code, only] of SHOTS) {
        if (only && only !== user) continue;
        await page.eval(`GC.ui.closeModal(); document.querySelectorAll('.toast').forEach(t => t.remove()); ${code}`);
        await shot(name);
      }
    }
  }
  await page.media({});
}

async function main() {
  const i = process.argv.indexOf('--capturas'), shots = i > 0 ? path.resolve(process.argv[i + 1] || 'capturas-movil') : null;
  const page = await launch(), failures = [];
  const report = (name, problems) => {
    const list = problems.filter(Boolean);
    console.log(`${list.length ? 'FALLA' : 'OK   '} ${name}`);
    list.slice(0, 40).forEach(x => console.log(`        ${x}`));
    failures.push(...list);
  };
  const run = async (name, fn) => {
    const before = page.errors.length, p = [];
    let problems;
    try { problems = await fn(p); } catch (e) { problems = p.concat(e.message.split(String.fromCharCode(10))[0]); }
    report(name, problems.concat(page.errors.slice(before).map(e => `error de consola: ${e}`)));
  };
  try {
    await page.size(390, 844); await page.load();
    await page.send('Log.enable');
    for (const [name, flow] of FLOWS) await run(`flujo · ${name}`, async p => { await flow(page, p); return p; });
    for (const [w, h] of VIEWPORTS) for (const user of ['admin', 'recepcion']) for (const theme of ['claro', 'oscuro']) {
      await run(`${w} × ${h} · ${user} · ${theme}`, () => audit(page, user, theme, w, h, false));
    }
    for (const [w, h] of VIEWPORTS) for (const user of ['admin', 'recepcion']) for (const theme of ['claro', 'oscuro']) {
      await run(`texto al 200 % · ${w} × ${h} · ${user} · ${theme}`, () => audit(page, user, theme, w, h, true));
    }
    if (shots) await captures(page, shots);
  } finally { await page.close(); }
  console.log(failures.length ? `\n${failures.length} problemas.` : '\nSin problemas.');
  process.exitCode = failures.length ? 1 : 0;
}
main();

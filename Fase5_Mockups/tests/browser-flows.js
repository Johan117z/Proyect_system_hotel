'use strict';
/* Flujos de interfaz que ejecuta tests/browser.js. Cada uno devuelve una lista de problemas. */
const fs = require('node:fs');
const path = require('node:path');

const UI_CHECK = fs.readFileSync(path.join(__dirname, 'ui-check.js'), 'utf8');
const HELPERS = `window.$ = s => document.querySelector(s); window.$$ = s => [...document.querySelectorAll(s)]; window.wait = ms => new Promise(r => setTimeout(r, ms));
window.type = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };`;

// Ejecuta en la página un cuerpo asíncrono que llena el arreglo "p" con los problemas
const inPage = (page, body) => page.eval(`(async () => { ${HELPERS} const p = []; const check = (ok, msg) => { if (!ok) p.push(msg); }; ${body}; return p; })()`);

const widths = [[1280, 800], [1024, 768], [768, 900], [375, 812]];
const layout = (user, theme) => widths.map(([w, h]) => ({
  name: `sin desbordes · ${user} · ${w} px${theme ? ` · tema ${theme}` : ''}`,
  async run(page, shots) {
    await page.size(w, h);
    await page.media(theme ? { 'prefers-color-scheme': theme === 'oscuro' ? 'dark' : 'light' } : {});
    await page.fresh(user);
    await page.eval(UI_CHECK);
    const r = await page.eval('uiCheck()');
    if (shots) for (const view of await page.eval('GC.ui.visibleViews()')) {
      await page.eval(`GC.ui.go('${view}')`); await new Promise(res => setTimeout(res, 250));
      await page.shot(path.join(shots, `${user}-${theme || 'base'}-${w}-${view}.png`));
    }
    await page.media({});
    return r.problemas;
  }
}));

const limits = {
  name: 'bloque A · habitación nueva: piso de lista, número sugerido, herencia e importes con miles',
  async run(page) {
    await page.size(1280, 800); await page.fresh('admin');
    return inPage(page, `
      GC.ui.go('habitaciones'); $('[data-act="room.new"]').click();
      const f = $('#modalForm');
      check(f.piso.tagName === 'SELECT' && f.numero.tagName === 'SELECT', 'piso y número deben ser listas');
      type(f.piso, '3'); check(f.numero.value === '311', 'número sugerido ' + f.numero.value);
      check(f.tarifa.readOnly && f.tarifa.value === '120.000', 'la tarifa debe heredarse: ' + f.tarifa.value);
      f.propio_tarifa.click(); type(f.tarifa, '1500000'); check(f.tarifa.value === '1.500.000', 'separador de miles: ' + f.tarifa.value);
      f.requestSubmit(); await wait(100);
      const r = GC.repo.db.rooms.find(x => x.numero === '311'); check(r && r.tarifa === 1500000 && r.propio.tarifa === true, 'no se guardó la sobrescritura');
      GC.ui.go('configuracion'); const c = $('#capacityForm'); type(c.elements.pisos, '2'); c.requestSubmit(); await wait(100);
      check(!$('#capacityError').hidden && /piso 4/.test($('#capacityError').textContent), 'debe bloquear reducir pisos');
      GC.ui.go('panel'); check($$('.tile').length === 41, 'mapa: ' + $$('.tile').length);
      type($('[data-state="mapFloor"]'), '2'); check($$('.tile').length === 10, 'filtro por piso: ' + $$('.tile').length);
      GC.ui.go('habitaciones'); check($$('#view tbody tr').length === 15 && !!$('.pager'), 'paginación de habitaciones');
      GC.ui.go('calendario'); check($$('.cal-row[data-room]').length === 41 && $$('.cal-floor').length === 4, 'calendario: ' + $$('.cal-row[data-room]').length);
      check($$('#view *').filter(e => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2; }).length === 0, 'hay desplazamiento anidado');
      check(GC.ui.globalSearch('410').some(x => /410/.test(x.title)), 'la búsqueda no encuentra la 410');
    `);
  }
};

const money = {
  name: 'bloque B · recepción sin totales, dinero cuadrado, solape y auditoría en pantalla',
  async run(page) {
    await page.size(1280, 800); await page.fresh('recepcion');
    const a = await inPage(page, `
      const banned = /Facturado|Recaudado en facturas|Anulado|Saldo de facturas|Cuentas abiertas|Anticipos sin facturar/;
      for (const v of ['panel', 'facturacion', 'reportes']) { GC.ui.go(v); check(!banned.test($$('#view .kpi').map(k => k.innerText).join(' ')), 'recepción ve totales en ' + v); }
      GC.ui.go('facturacion'); check($$('#view tbody tr').length === 2, 'recepción debe ver solo sus 2 facturas: ' + $$('#view tbody tr').length);
    `);
    await page.fresh('admin');
    const b = await inPage(page, `
      GC.ui.go('facturacion');
      const value = label => GC.util.parseMoney($$('#view .kpi').find(k => k.querySelector('.lbl').textContent === label).querySelector('.val').textContent);
      check(value('Facturado') - value('Recaudado en facturas') === value('Saldo de facturas'), 'no cuadra Facturación');
      const saldo = value('Saldo de facturas');
      GC.ui.go('panel'); check(value('Saldo de facturas') === saldo, 'el panel difiere de Facturación');
      GC.ui.go('estadias'); check(/Saldo a hoy/.test($('.stay-card').innerText) && /Saldo a la salida/.test($('.stay-card').innerText), 'faltan los dos saldos');
      GC.ui.go('reservas'); $('[data-act="res.new"]').click(); const f = $('#modalForm'), db = GC.repo.db, today = GC.clock.today();
      const guest = [...$('#huespedIdList').options].find(o => /1076543210/.test(o.value)).value, room = [...$('#habitacionIdList').options].find(o => /Hab. 106/.test(o.value)).value;
      type(f.huespedId, guest); type(f.habitacionId, room); type(f.entrada, GC.util.addDays(today, 1)); type(f.salida, GC.util.addDays(today, 2));
      check(!$('#overlapBox').hidden, 'no avisa el solape');
      const n = db.reservations.length; f.requestSubmit(); check(GC.repo.db.reservations.length === n, 'guardó sin confirmar');
      f.confirmaSolape.click(); f.requestSubmit(); await wait(100); check(GC.repo.db.reservations.length === n + 1, 'no guardó tras confirmar');
      GC.ui.go('auditoria'); type($('[data-state="auditAction"]'), 'Crear'); check($$('#view tbody tr').length > 0, 'filtro de auditoría');
    `);
    return a.concat(b);
  }
};

const ux = {
  name: 'bloque B · texto neutro, validación, pago dividido, alta de titular, menú, gráficos y login',
  async run(page) {
    await page.size(1280, 800); await page.fresh();
    const a = await inPage(page, `
      $('#loginForm').hidden = false;   // el formulario solo aparece con servidor
      const u = $('#loginUser').getBoundingClientRect(), k = $('#loginPass').getBoundingClientRect(), eye = $('#togglePass').getBoundingClientRect();
      check(Math.abs(u.width - k.width) < 1, 'la clave debe tener el ancho de usuario: ' + u.width + ' / ' + k.width);
      check(eye.right <= k.right + 1 && eye.left >= k.left, 'el ojo debe estar dentro del campo');
    `);
    await page.fresh('admin');
    const b = await inPage(page, `
      const cut = () => { const n = $('#nav'); return n.scrollHeight - n.clientHeight; };
      check(cut() <= 1 && $$('#nav .nav-group[hidden]').length === 0, 'a 800 px el menú debe verse completo: ' + cut());
      for (const v of GC.ui.visibleViews()) { GC.ui.go(v); check(!/Citar fuente/i.test($('#view').innerText), 'marca de cita visible en ' + v); }
      GC.ui.go('huespedes'); $('[data-act="guest.new"]').click();
      check($$('.field-err').every(e => !e.textContent), 'valida al abrir');
      $('#modalForm [data-modal-cancel].btn').focus(); check($$('.field-err').every(e => !e.textContent), 'valida al ir a cancelar');
      $('#modalForm').nombre.focus(); $('#modalForm').apellido.focus(); check($$('.field-err').some(e => e.textContent), 'no valida al salir del campo');
      GC.ui.closeModal();
      GC.ui.go('reservas'); $('[data-act="res.new"]').click(); const f = $('#modalForm');
      type(f.huespedId, 'zzzz'); check(/Sin coincidencias/.test($('#noMatch').textContent), 'sin aviso de búsqueda vacía');
      f.huespedId.focus(); $('#newGuestBtn').click();
      check(!f.huespedId.closest('.field').classList.contains('bad'), 'abrir el alta no debe marcar el titular');
      const set = (k, v) => type(f.elements['ng_' + k], v);
      set('nombre', 'Prueba'); set('apellido', 'Ficticia'); set('documento', '1999000111'); set('telefono', '3000000000'); set('email', 'prueba@example.com'); f.ng_consentimiento.click();
      const n = GC.repo.db.reservations.length; $('#ngSave').click();
      check(/1999000111/.test(f.huespedId.value) && $('#newGuest').hidden && GC.repo.db.reservations.length === n, 'el alta de titular no quedó seleccionada');
      check(!!$('.modal'), 'el modal se cerró'); GC.ui.closeModal();
      $('[data-quickf="proximas"]').click(); check($$('#view tbody tr').length > 0 && !/En estadía|Finalizada/.test($('#view tbody').innerText), 'filtro Próximas');
      const sizes = new Set(); $('[data-quickf=""]').click(); $$('#view tbody [data-menu]').forEach(x => sizes.add(GC.ui.menus.get(x.dataset.menu).length));
      check(sizes.size === 1 && $$('#view tbody [data-menu]').length === $$('#view tbody tr').length, 'acciones distintas entre filas');
      GC.ui.go('estadias'); const blocked = $$('#view [data-act="stay.checkin"][aria-disabled]'); check(blocked.every(x => x.dataset.tip), 'check-in bloqueado sin motivo');
      $('[data-act="stay.checkout"]').click(); const c = $('#modalForm');
      check(!c.querySelector('select[name=metodo]') && $$('.segmented [data-method]').length === 3, 'faltan los botones de método');
      $('[data-method="0"]').click(); const total = GC.util.parseMoney(c.pago_0.value); check(total > 0, 'un método debe tomar todo el saldo');
      $('[data-method="1"]').click(); type(c.pago_0, '100000'); check(GC.util.parseMoney(c.pago_1.value) === total - 100000, 'el segundo método no completa el saldo');
      const pays = GC.repo.db.payments.length; if (c.politica) c.emitir.checked = true; c.requestSubmit(); await wait(150);
      check(GC.repo.db.payments.length === pays + 2, 'no registró el pago dividido: ' + ($('#formError') ? $('#formError').textContent : ''));
      GC.ui.closeModal(); GC.ui.go('reportes'); check(!!$('.stack') && $$('.stack-legend li').length === 3, 'falta la barra de recaudo');
      GC.ui.go('panel'); check(/Escala del eje/.test($('#view').innerText), 'falta la escala del gráfico');
    `);
    const sizes = [[1280, 600], [1024, 600], [1024, 800]], c = [];
    for (const [w, h] of sizes) {
      await page.size(w, h); await page.fresh('admin');
      c.push(...await inPage(page, `
        await wait(100); const n = $('#nav'); check(n.scrollHeight - n.clientHeight <= 1, 'menú cortado a ${w}×${h}: ' + (n.scrollHeight - n.clientHeight));
        if ($('#app').classList.contains('collapsed')) check($$('#sidebar .nav-item').filter(x => x.offsetParent).every(x => x.getAttribute('aria-label') && x.dataset.tip), 'menú contraído sin tooltip ${w}');
        else { const s = $('[data-section="Administración"]'); s.click(); const g = $('[data-view="auditoria"]'); check(g && g.offsetParent && n.scrollHeight - n.clientHeight <= 1, 'al abrir Administración queda cortado'); }
      `));
    }
    return a.concat(b, c);
  }
};

const theme = {
  name: 'bloque C · bombilla: preferencia, accesibilidad, teclado, movimiento reducido e impresión',
  async run(page) {
    await page.size(1280, 800);
    await page.media({ 'prefers-color-scheme': 'dark' }); await page.fresh();
    const a = await inPage(page, `
      const b = $('.login-theme');
      check(document.documentElement.dataset.theme === 'dark', 'sin elección debe seguir al sistema (oscuro)');
      check(b.getAttribute('aria-pressed') === 'true' && b.getAttribute('aria-label') === 'Activar modo claro', 'estado accesible en oscuro');
      b.click(); check(b.classList.contains('lighting'), 'falta la animación de encendido'); await wait(700);
      check(document.documentElement.dataset.theme === 'light' && localStorage.getItem('gc_theme') === 'light', 'no cambió o no guardó');
      check(b.getAttribute('aria-pressed') === 'false' && b.getAttribute('aria-label') === 'Activar modo oscuro', 'etiqueta dinámica');
      check(!b.classList.contains('lighting'), 'la animación debe terminar');
    `);
    await page.load();
    a.push(...await inPage(page, `check(document.documentElement.dataset.theme === 'light', 'la elección guardada debe ganar al sistema');`));
    await page.eval(`document.querySelector('.login-theme').focus()`);
    await page.key('Enter', 'Enter', 13); await new Promise(r => setTimeout(r, 700));
    a.push(...await inPage(page, `
      check(document.documentElement.dataset.theme === 'dark', 'no funciona con teclado');
      GC.auth.start('admin'); GC.ui.showApp(); await wait(100);
      const t = $('.topbar .theme-toggle'); check(t.getAttribute('aria-pressed') === 'true' && !!t.querySelector('svg.bulb .chain'), 'bombilla en la barra superior');
      GC.ui.go('facturacion'); check(getComputedStyle(document.documentElement).colorScheme === 'dark', 'color-scheme oscuro');
      const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k) { if (k === 'gc_theme') throw new Error('bloqueado'); return set.apply(this, arguments); };
      t.click(); await wait(700); Storage.prototype.setItem = set;
      check(document.documentElement.dataset.theme === 'light' && /no permite guardar/.test($('#toasts').textContent), 'debe cambiar y avisar si no puede guardar');
      t.click(); await wait(700);
    `));
    await page.media({}, 'print');
    a.push(...await inPage(page, `
      const s = getComputedStyle(document.documentElement);
      check(s.getPropertyValue('--surface').trim().toUpperCase() === '#FFFFFF' && s.colorScheme === 'light', 'al imprimir debe usarse el tema claro: ' + s.getPropertyValue('--surface'));
    `));
    await page.media({ 'prefers-reduced-motion': 'reduce' });
    a.push(...await inPage(page, `
      const t = $('.topbar .theme-toggle'), before = document.documentElement.dataset.theme; t.click();
      check(document.documentElement.dataset.theme !== before && !t.classList.contains('lighting') && !t.classList.contains('dimming'), 'con movimiento reducido el cambio es instantáneo');
    `));
    await page.media({ 'prefers-color-scheme': 'light' }); await page.fresh();
    a.push(...await inPage(page, `check(document.documentElement.dataset.theme === 'light', 'sin elección debe seguir al sistema (claro)');`));
    await page.media({});
    return a;
  }
};

module.exports = [theme, money, ux, limits, ...layout('admin', 'claro'), ...layout('recepcion', 'claro'), ...layout('admin', 'oscuro'), ...layout('recepcion', 'oscuro')];
module.exports.inPage = inPage;
module.exports.layout = layout;

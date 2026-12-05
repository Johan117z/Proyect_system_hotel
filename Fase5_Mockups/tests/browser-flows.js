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

module.exports = [limits, ...layout('admin'), ...layout('recepcion')];
module.exports.inPage = inPage;
module.exports.layout = layout;

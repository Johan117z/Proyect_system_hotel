/* Componentes reutilizables: botones, badges, tablas, menú "⋯", tooltips, toasts y modales. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, ico = ui.ico;
const { esc } = GC.util;
const $ = (s, el) => (el || document).querySelector(s);

/* ---------- Puntos de quiebre: móvil < 600 · tablet 600-1023 · escritorio >= 1024 ---------- */
const BREAK = { phone: '(max-width:599.98px)', compact: '(max-width:1023.98px)' };
const isPhone = () => root.matchMedia(BREAK.phone).matches;
const isCompact = () => root.matchMedia(BREAK.compact).matches;   // móvil o tablet: interfaz táctil

/* ---------- Estados: siempre icono Y texto ---------- */
const STATUS = {
  'Disponible': ['disponible', 'checkc'], 'Ocupada': ['ocupada', 'door'], 'Limpieza': ['limpieza', 'sparkle'], 'Mantenimiento': ['mantenimiento', 'wrench'],
  'Pendiente': ['pendiente', 'clock'], 'En estadía': ['estadia', 'key'], 'Finalizada': ['finalizada', 'check'], 'Cancelada': ['peligro', 'x'], 'No-show': ['peligro', 'ban'],
  'Vencida': ['mantenimiento', 'alert'], 'Emitida': ['pendiente', 'file'], 'Pagada parcial': ['mantenimiento', 'wallet'], 'Pagada': ['disponible', 'checkc'], 'Anulada': ['peligro', 'ban'],
  'Activo': ['disponible', 'check'], 'Desactivado': ['finalizada', 'power'], 'No disponible': ['ocupada', 'ban'], 'Extranjero': ['limpieza', 'info']
};
const badge = estado => { const [cls, icon] = STATUS[estado] || ['finalizada', 'info']; return `<span class="badge st-${cls}">${ico(icon, 13)}<span>${esc(estado)}</span></span>`; };
const statusClass = estado => (STATUS[estado] || ['finalizada'])[0];
const statusIcon = estado => (STATUS[estado] || ['', 'info'])[1];

/* ---------- Acciones y botones ---------- */
const action = (name, perm, fn) => { ui.actions[name] = { perm, fn }; };
function lockReason(act, reason) {
  const a = ui.actions[act];
  if (a && a.perm && !GC.auth.can(a.perm)) return 'Su rol no tiene permiso para esta acción';
  return reason || '';
}
const attrs = (act, id, why, tip) => `data-act="${act}"${id != null ? ` data-id="${esc(id)}"` : ''}${why ? ` aria-disabled="true" data-reason="${esc(why)}"` : ''}${why || tip ? ` data-tip="${esc(why || tip)}"` : ''}`;
// Un botón bloqueado sigue siendo enfocable: así el motivo se puede leer con teclado y lector de pantalla
function btn(o) {
  const why = lockReason(o.act, o.reason), locked = why && ui.actions[o.act] && ui.actions[o.act].perm && !GC.auth.can(ui.actions[o.act].perm);
  const icon = locked ? 'lock' : o.icon;
  const html = `<button type="button" class="btn ${o.size === 'md' ? '' : 'btn-sm'} btn-${o.variant || 'ghost'}${why ? ' is-locked' : ''}" ${attrs(o.act, o.id, why, o.tip)}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''}>${icon ? ico(icon, 15) : ''}${o.label ? `<span>${esc(o.label)}</span>` : ''}</button>`;
  // Sin cursor no hay tooltip: en móvil y tablet el motivo del bloqueo va escrito bajo el botón
  return why && isCompact() ? `<span class="locked">${html}<small class="why">${esc(why)}</small></span>` : html;
}

const menus = new Map();
let menuSeq = 0;
// Menú "⋯" para las acciones secundarias; las destructivas van al final y diferenciadas
function menu(items, label) {
  const list = items.filter(Boolean);
  if (!list.length) return '';
  const key = `m${++menuSeq}`;
  menus.set(key, list);
  return `<button type="button" class="btn btn-sm btn-ghost btn-more" data-menu="${key}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(label || 'Más acciones')}">${ico('more', 16)}</button>`;
}
let openMenuBtn = null;
function closeMenu(refocus) {
  const pop = $('#menuPop');
  if (!pop) return;
  pop.remove();
  if (openMenuBtn) { openMenuBtn.setAttribute('aria-expanded', 'false'); if (refocus) openMenuBtn.focus(); openMenuBtn = null; }
}
const menuItems = (items, role) => items.map(i => {
  const why = lockReason(i.act, i.reason);
  return `<button type="button"${role ? ` role="${role}"` : ''} class="menu-item${i.danger ? ' danger' : ''}" ${attrs(i.act, i.id, why)}>${ico(why ? 'lock' : i.icon || 'right', 15)}<span>${esc(i.label)}${why ? `<small>${esc(why)}</small>` : ''}</span></button>`;
}).join('');
// En el teléfono las acciones secundarias se abren como hoja inferior
function actionSheet(title, items) {
  openModal({ title, saveLabel: null, cancelLabel: 'Cerrar', body: `<div class="sheet-menu" data-sheet-menu>${menuItems(items)}</div>` });
}
function openMenu(button) {
  const same = openMenuBtn === button;
  closeMenu();
  if (same) return;
  const items = menus.get(button.dataset.menu) || [];
  if (isPhone()) return actionSheet(button.getAttribute('aria-label') || 'Acciones', items);
  const pop = document.createElement('div');
  pop.id = 'menuPop'; pop.className = 'menu-pop'; pop.setAttribute('role', 'menu');
  pop.innerHTML = menuItems(items, 'menuitem');
  pop.querySelectorAll('[data-tip]').forEach(e => e.removeAttribute('data-tip'));   // el motivo ya se ve en el menú
  (button.closest('.modal') || document.body).appendChild(pop);
  const r = button.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = `${Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))}px`;
  pop.style.top = `${r.bottom + h + 8 > window.innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`;
  openMenuBtn = button; button.setAttribute('aria-expanded', 'true');
  pop.querySelector('button').focus();
}
document.addEventListener('keydown', e => {
  const pop = $('#menuPop');
  if (!pop) return;
  const items = [...pop.querySelectorAll('button')], i = items.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeMenu(true); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
  else if (e.key === 'Tab') closeMenu(true);
}, true);
window.addEventListener('resize', () => closeMenu());
window.addEventListener('scroll', () => closeMenu(), true);

/* ---------- Tabla semántica: el encabezado numérico se alinea igual que sus celdas ---------- */
function table(o) {
  const cls = c => [c.num ? 'num' : '', c.actions ? 'actions' : '', c.tab === false ? 'tab-hide' : ''].filter(Boolean).join(' ');   // tab:false = se oculta en tablet
  const head = o.cols.map(c => `<th scope="col" class="${cls(c)}">${c.h ? esc(c.h) : '<span class="sr-only">Acciones</span>'}</th>`).join('');
  const body = o.rows.map(r => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${r.cells.map((cell, i) => `<td class="${cls(o.cols[i])}" data-label="${esc(o.cols[i].h || '')}">${cell}</td>`).join('')}</tr>`).join('');
  return `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(o.label)}"><table class="table${o.cls ? ' ' + o.cls : ''}"><caption class="sr-only">${esc(o.label)}</caption><thead><tr>${head}</tr></thead>
    <tbody>${body || `<tr><td colspan="${o.cols.length}" class="empty">${empty(o.empty || 'No hay registros', o.emptyHint)}</td></tr>`}</tbody></table></div>`;
}
const empty = (title, hint) => `<div class="empty-state">${ui.illustration()}<p><b>${esc(title)}</b></p>${hint ? `<p class="small">${esc(hint)}</p>` : ''}</div>`;
const help = text => `<button type="button" class="help" data-tip="${esc(text)}" aria-label="Definición: ${esc(text)}">${ico('info', 14)}</button>`;
// Marca neutra para todo parámetro normativo; el detalle de lo que falta citar está en el README
const PENDING = 'Pendiente de validación normativa';
const pending = () => `<span class="pending">${ico('info', 13)}<span>${PENDING}</span></span>`;
const rowActions = html => `<div class="row-actions">${html}</div>`;

/* ---------- Tooltips ---------- */
let tipFor = null;
function hideTip() { const t = $('#tooltip'); if (t) t.remove(); if (tipFor) tipFor.removeAttribute('aria-describedby'); tipFor = null; }
function showTip(el) {
  hideTip();
  // En pantallas táctiles no hay tooltips al pasar: solo la definición «i», que se abre al tocarla
  if (isCompact() && !el.classList.contains('help')) return;
  const t = document.createElement('div');
  t.id = 'tooltip'; t.className = 'tooltip'; t.setAttribute('role', 'tooltip'); t.textContent = el.dataset.tip;
  document.body.appendChild(t);
  const r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
  const beside = !!el.closest('.app.collapsed .sidebar');     // en el menú contraído, a la derecha del icono
  t.style.left = `${beside ? r.right + 8 : Math.max(8, Math.min(r.left + r.width / 2 - w / 2, document.documentElement.clientWidth - w - 8))}px`;
  t.style.top = `${beside ? Math.max(8, r.top + r.height / 2 - h / 2) : r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8}px`;
  el.setAttribute('aria-describedby', 'tooltip'); tipFor = el;
}
['mouseover', 'focusin'].forEach(ev => document.addEventListener(ev, e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el && el !== tipFor) showTip(el); }));
['mouseout', 'focusout'].forEach(ev => document.addEventListener(ev, e => { if (tipFor && (!e.relatedTarget || !tipFor.contains(e.relatedTarget))) hideTip(); }));
document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
document.addEventListener('click', e => {
  if (!isCompact()) return;
  const el = e.target.closest && e.target.closest('.help');
  if (el) { if (tipFor !== el) showTip(el); } else hideTip();
});
window.addEventListener('scroll', hideTip, true);

/* ---------- Toasts ---------- */
const TOAST_ICON = { success: 'checkc', error: 'alert', warn: 'alert', info: 'info' };
function toast(msg, type, ms) {
  const kind = type || 'info', el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `<span class="t-ic">${ico(TOAST_ICON[kind], 17)}</span><span class="t-msg">${esc(msg)}</span><button type="button" class="t-x" aria-label="Cerrar aviso">${ico('x', 14)}</button>`;
  el.querySelector('.t-x').onclick = () => el.remove();
  const box = $(kind === 'error' ? '#toastsAlert' : '#toasts');
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), ms || (kind === 'error' ? 8000 : 4500));
}

/* ---------- Modales accesibles ---------- */
let modal = null;
/* El botón «atrás» del teléfono cierra la hoja: al abrir se agrega una entrada al historial (misma URL,
   funciona con file://) y al cerrar desde la interfaz se retira. */
let sheetEntry = false, popping = false;
// Si la página se recarga con una hoja abierta, la entrada que quedó en el historial deja de contar como hoja
if (history.state && history.state.gcSheet) history.replaceState(null, '');
function pushSheet() {
  if (sheetEntry || popping || !isCompact()) return;
  history.pushState({ gcSheet: true }, '');
  sheetEntry = true;
}
function dropSheet() {
  if (!sheetEntry) return;
  setTimeout(() => {                       // si en el mismo gesto se abre otra hoja, la entrada se reutiliza
    if (modal || !sheetEntry) return;
    sheetEntry = false; popping = true; history.back();
  }, 0);
}
root.addEventListener('popstate', () => {
  if (popping) { popping = false; if (modal) pushSheet(); return; }
  if (!sheetEntry) return;
  sheetEntry = false;
  if (modal) closeModal();
});
function closeModal() {
  if (!modal) return;
  const back = modal.opener;
  modal = null;
  closeMenu(); hideTip();
  $('#modalRoot').innerHTML = '';
  document.body.classList.remove('has-sheet');
  setBackgroundInert(false);
  const again = back && back.dataset && back.dataset.act ? `[data-act="${back.dataset.act}"]${back.dataset.id ? `[data-id="${back.dataset.id}"]` : ''}` : null;
  const target = back && back.isConnected ? back : again ? $(`#view ${again}`) : null;
  (target || $('#view')).focus({ preventScroll: true });
  dropSheet();
}
const setBackgroundInert = v => ['#app', '#loginScreen'].forEach(s => { const e = $(s); if (e) e.inert = v; });

// Muestra bajo cada campo el error que le corresponde (o lo limpia)
function paintErrors(form, errors, names) {
  names.forEach(name => {
    const el = form.elements ? form.elements[name] : form.querySelector(`[name="${name}"]`);
    if (!el || !el.closest) return;
    const field = el.closest('.field') || el.closest('label');
    if (!field) return;
    let m = field.querySelector('.field-err');
    if (!m) { m = document.createElement('small'); m.className = 'field-err'; m.id = `err-${name}`; field.append(m); }
    const msg = errors[name] || '';
    field.classList.toggle('bad', !!msg); m.textContent = msg;
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (msg) el.setAttribute('aria-describedby', m.id); else el.removeAttribute('aria-describedby');
  });
}

function fitSheet() {
  const box = $('#modalRoot .modal');
  if (!box || !isCompact()) return;
  box.classList.remove('flow');
  const foot = box.querySelector('footer');
  box.classList.toggle('flow', foot.offsetHeight > box.clientHeight * 0.45);
}
root.addEventListener('resize', fitSheet);
/* Arrastrar el asa o el encabezado hacia abajo cierra la hoja */
function bindDrag(box) {
  let from = null, delta = 0;
  const handles = box.querySelectorAll('.grab,header');
  handles.forEach(h => {
    h.addEventListener('pointerdown', e => { if (!isPhone() || e.target.closest('button')) return; from = e.clientY; delta = 0; h.setPointerCapture(e.pointerId); });
    h.addEventListener('pointermove', e => { if (from === null) return; delta = Math.max(0, e.clientY - from); box.style.transform = `translateY(${delta}px)`; });
    ['pointerup', 'pointercancel'].forEach(ev => h.addEventListener(ev, () => { if (from === null) return; from = null; box.style.transform = ''; if (delta > 90) closeModal(); }));
  });
}

/* o: { title, body, saveLabel, cancelLabel, danger, wide, full (pantalla completa en el teléfono), footerTop, footerExtra,
        autofocus, onSave(form), onOpen(form), validate(form) -> {campo: mensaje} } */
function openModal(o) {
  const opener = modal ? modal.opener : document.activeElement;
  const self = { opener };
  modal = self;
  closeMenu(); hideTip();
  const cancel = o.cancelLabel || 'Cancelar', save = o.saveLabel === undefined ? 'Guardar' : o.saveLabel;
  $('#modalRoot').innerHTML = `<div class="modal-backdrop"><div class="modal${o.wide ? ' wide' : ''}${o.full ? ' full' : ''}" role="dialog" aria-modal="true" aria-labelledby="mTitle" tabindex="-1">
    <span class="grab" aria-hidden="true"></span>
    <form id="modalForm" novalidate>
      <header><h2 id="mTitle">${esc(o.title)}</h2><button type="button" class="icon-btn" data-modal-cancel aria-label="Cerrar">${ico('x', 18)}</button></header>
      <div class="modal-body">${o.body}<div id="formError" class="form-error" role="alert" hidden></div></div>
      <footer${o.footerTop ? ' class="has-top"' : ''}>${o.footerTop || ''}<button type="button" class="btn btn-ghost" data-modal-cancel>${esc(cancel)}</button>${o.footerExtra || ''}${save ? `<button type="submit" class="btn btn-${o.danger ? 'danger' : 'primary'}">${esc(save)}</button>` : ''}</footer>
    </form></div></div>`;
  setBackgroundInert(true);
  document.body.classList.add('has-sheet');
  pushSheet();
  bindDrag($('#modalRoot .modal'));
  const f = $('#modalForm'), touched = new Set();
  const paint = (errors, names) => paintErrors(f, errors, names);
  // Los subformularios (data-own-validation) validan sus propios campos
  const own = el => !!el.closest('[data-own-validation]');
  const fieldNames = () => [...new Set([...f.elements].filter(e => e.name && !own(e)).map(e => e.name))];
  // Salir de un campo para cancelar o cerrar no es motivo para marcar errores
  let leaving = false;
  f.addEventListener('pointerdown', e => { leaving = !!e.target.closest('[data-modal-cancel]'); }, true);
  if (o.validate) {
    f.addEventListener('focusout', e => {
      if (!e.target.name || own(e.target) || leaving || (e.relatedTarget && e.relatedTarget.closest('[data-modal-cancel],[data-defer-validation]'))) return;
      touched.add(e.target.name); paint(o.validate(f), [e.target.name]);
    });
    ['input', 'change'].forEach(ev => f.addEventListener(ev, () => { const errs = o.validate(f); paint(errs, [...touched]); }));
  }
  f.addEventListener('submit', e => {
    e.preventDefault();
    $('#formError').hidden = true;
    if (o.validate) {
      const errs = o.validate(f), names = fieldNames();
      names.forEach(n => touched.add(n)); paint(errs, names);
      const first = Object.keys(errs)[0];
      if (first) {
        if (f.elements[first] && f.elements[first].focus) f.elements[first].focus();
        else showError(errs[first]);
        return;
      }
    }
    try {
      if (o.onSave && o.onSave(f) === false) return;
      if (modal === self) closeModal();
    } catch (err) {
      if (!(err instanceof GC.RuleError)) throw err;
      showError(err.message);
      if (err.field) paint({ [err.field]: err.message }, [err.field]);
    }
  });
  $('#modalRoot').querySelectorAll('[data-modal-cancel]').forEach(b => b.addEventListener('click', closeModal));
  if (o.onOpen) o.onOpen(f);
  // En móvil y tablet las listas nativas (datalist) se reemplazan por una propia
  if (ui.combo) f.querySelectorAll('input[list]').forEach(i => ui.combo(i));
  fitSheet();
  const first = f.querySelector('.modal-body input:not([readonly]):not([type=hidden]),.modal-body select:not([disabled]),.modal-body textarea');
  // En el teléfono no se abre el teclado solo: el foco queda en la hoja, salvo que se pida otra cosa
  if (isPhone() && !o.autofocus) $('#modalRoot .modal').focus({ preventScroll: true });
  else (first || f.querySelector('[data-modal-cancel].btn')).focus();
}
function showError(msg) { const e = $('#formError'); if (e) { e.textContent = msg; e.hidden = false; e.scrollIntoView({ block: 'nearest' }); } toast(msg, 'error'); }
document.addEventListener('keydown', e => {
  if (!modal) return;
  if (e.key === 'Escape') { e.preventDefault(); return closeModal(); }
  if (e.key !== 'Tab') return;
  const items = [...$('#modalRoot').querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"],summary')].filter(x => !x.disabled && x.offsetParent !== null);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1], inside = $('#modalRoot').contains(document.activeElement);
  if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
});

const confirmModal = o => openModal({ title: o.title, body: `<p>${o.message}</p>`, saveLabel: o.confirmLabel || 'Confirmar', cancelLabel: 'Volver', danger: o.danger, onSave: () => { o.onConfirm(); } });
// Confirmación que exige escribir un motivo (cancelaciones y anulaciones)
const reasonModal = o => openModal({
  title: o.title, body: `<p>${o.message}</p>${field({ label: 'Motivo *', control: '<textarea name="motivo" rows="3" maxlength="200"></textarea>' })}`,
  saveLabel: o.confirmLabel, cancelLabel: 'Volver', danger: true,
  validate: f => f.motivo.value.trim().length >= 5 ? {} : { motivo: 'Escriba el motivo (mínimo 5 caracteres)' },
  onSave: f => { o.onConfirm(f.motivo.value.trim()); }
});

/* ---------- Formularios ---------- */
const field = o => `<div class="field${o.span ? ' span2' : ''}"><label><span>${esc(o.label)}</span>${o.control}</label>${o.hint ? `<small class="hint">${esc(o.hint)}</small>` : ''}</div>`;
const check = o => `<div class="field check${o.span ? ' span2' : ''}"><label><input type="checkbox" name="${o.name}"${o.checked ? ' checked' : ''}${o.disabled ? ' disabled' : ''}><span>${esc(o.label)}</span></label>${o.hint ? `<small class="hint">${esc(o.hint)}</small>` : ''}${o.pending ? pending() : ''}</div>`;
const input = (name, value, extra) => `<input name="${name}" value="${esc(value == null ? '' : value)}" ${extra || ''}>`;
const dateInput = (name, value, extra) => `<input name="${name}" type="date" value="${esc(value || '')}" min="2000-01-01" max="2100-12-31" ${extra || ''}>`;
const options = (items, sel) => items.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(l)}</option>`).join('');
const select = (name, items, sel, extra) => `<select name="${name}" ${extra || ''}>${options(items, sel)}</select>`;
// Importes: se escriben con separadores de miles ("1.500.000"); las reglas reciben el número
const moneyInput = (name, value, extra) => `<input name="${name}" type="text" inputmode="decimal" autocomplete="off" data-money value="${esc(GC.util.moneyText(value))}" ${extra || ''}>`;
const amount = el => (el ? GC.util.parseMoney(el.value) : '');
const setAmount = (el, n) => { el.value = GC.util.moneyText(n); };
// En fase de captura: el campo ya está formateado cuando lo leen las validaciones
document.addEventListener('input', e => {
  const el = e.target;
  if (!el.matches || !el.matches('input[data-money]')) return;
  const before = el.value.slice(0, el.selectionStart).replace(/[^\d,]/g, '').length, text = GC.util.formatTyped(el.value);
  if (text === el.value) return;
  el.value = text;
  let pos = 0;
  for (let seen = 0; pos < text.length && seen < before; pos++) if (/[\d,]/.test(text[pos])) seen++;
  el.setSelectionRange(pos, pos);
}, true);

/* ---------- Paginación: la página crece con el documento, sin desplazamientos anidados ---------- */
ui.state.pages = {};
const PAGE_SIZE = 15;
function paginate(key, list, size) {
  const per = size || PAGE_SIZE, pages = Math.max(1, Math.ceil(list.length / per));
  const page = Math.min(pages, Math.max(1, ui.state.pages[key] || 1));
  const items = list.slice((page - 1) * per, page * per);
  const nav = pages === 1 ? '' : `<nav class="pager" aria-label="Paginación"><span class="small">${(page - 1) * per + 1} a ${(page - 1) * per + items.length} de ${list.length}</span>
    ${btn({ act: 'page.go', id: `${key}:${page - 1}`, label: 'Anterior', icon: 'left', size: 'md', reason: page === 1 ? 'Está en la primera página' : '' })}
    <span class="small">Página ${page} de ${pages}</span>
    ${btn({ act: 'page.go', id: `${key}:${page + 1}`, label: 'Siguiente', icon: 'right', size: 'md', reason: page === pages ? 'Está en la última página' : '' })}</nav>`;
  return { items, nav };
}
action('page.go', null, v => { const [key, n] = String(v).split(':'); ui.state.pages[key] = Number(n); ui.refresh(); const top = $('#view .pager'); if (top) top.scrollIntoView({ block: 'nearest' }); });
// Filtro desplegable ligado a una variable de estado; cambiarlo vuelve a la primera página
const filter = (key, items, label) => `<select data-state="${key}" aria-label="${esc(label)}">${options(items, ui.state[key])}</select>`;

// Casilla con búsqueda (datalist nativo)
const pick = (name, items, sel) => `<input name="${name}" list="${name}List" data-pick placeholder="Escriba para buscar" autocomplete="off" value="${esc((items.find(([v]) => v === sel) || [])[1] || '')}"><datalist id="${name}List">${items.map(([, l]) => `<option value="${esc(l)}">`).join('')}</datalist>`;
const picked = (el, items) => (items.find(([, l]) => l === el.value.trim()) || [0])[0];

// Ejecuta una regla desde la interfaz y muestra su error como aviso
function attempt(fn, okMessage) {
  try { fn(); } catch (err) { if (!(err instanceof GC.RuleError)) throw err; toast(err.message, 'error'); return false; }
  if (okMessage) toast(okMessage, 'success');
  ui.refresh();
  return true;
}
// Igual, dentro de un modal: guarda, avisa y repinta; el error lo muestra el propio modal
const submit = (fn, okMessage) => { const r = fn(); ui.refresh(); if (okMessage) toast(typeof okMessage === 'function' ? okMessage(r) : okMessage, 'success'); };

Object.assign(ui, { BREAK, isPhone, isCompact, actionSheet, paintErrors, pending, moneyInput, amount, setAmount, paginate, filter, $, badge, statusClass, statusIcon, action, lockReason, btn, menu, menus, openMenu, closeMenu, table, empty, help, rowActions, hideTip, toast, openModal, closeModal, confirmModal, reasonModal, showError, field, check, input, dateInput, select, options, pick, picked, attempt, submit, hasModal: () => !!modal });
})(window);

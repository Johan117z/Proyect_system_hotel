/* Estructura móvil: barra inferior, hoja «Más», menú de usuario, botón flotante y teclado en pantalla.
   Todo queda oculto por CSS en escritorio; las rutas y los permisos son los mismos de app.js. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, $ = ui.$;
const { esc } = GC.util;

const TABS = ['panel', 'reservas', 'estadias', 'habitaciones'];
// Botón flotante contextual: [acción, texto]. Solo se muestra si el rol tiene el permiso
const FAB = { reservas: ['res.new', 'Nueva reserva'], huespedes: ['guest.new', 'Registrar huésped'], habitaciones: ['room.new', 'Nueva habitación'] };

function tab(view, label, icon, on, extra) {
  return `<button type="button" class="tab${on ? ' active' : ''}" ${extra || `data-tab="${view}"`}${on ? ' aria-current="page"' : ''}><span class="tab-ico">${ui.ico(icon, 22)}</span><span class="tab-label">${esc(label)}</span></button>`;
}
function renderTabs() {
  const visible = ui.visibleViews(), current = ui.state.view;
  const main = TABS.filter(k => visible.includes(k));
  $('#tabbar').innerHTML = main.map(k => tab(k, ui.views[k].title, ui.views[k].icon, current === k)).join('')
    + tab('mas', 'Más', 'menu', !main.includes(current), 'data-tab="mas" aria-haspopup="dialog"');
}
function moreSheet() {
  const rest = ui.visibleViews().filter(k => !TABS.includes(k));
  const sections = [...new Set(rest.map(k => ui.views[k].section))];
  ui.openModal({
    title: 'Más', saveLabel: null, cancelLabel: 'Cerrar',
    body: sections.map(s => `<h3 class="sheet-group">${esc(s)}</h3><div class="sheet-menu">${rest.filter(k => ui.views[k].section === s).map(k => {
      const v = ui.views[k], on = ui.state.view === k;
      return `<button type="button" class="menu-item${on ? ' active' : ''}" data-go="${k}"${on ? ' aria-current="page"' : ''}>${ui.ico(v.icon, 20)}<span>${esc(v.title)}</span></button>`;
    }).join('')}</div>`).join('')
  });
  $('#modalRoot').querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => ui.go(b.dataset.go)));
}
function userSheet() {
  const u = GC.auth.user(), reset = GC.config.DEMO_MODE && GC.auth.can('demo.reset');
  ui.openModal({
    title: 'Su sesión', saveLabel: null, cancelLabel: 'Cerrar',
    body: `<div class="user-card"><span class="avatar" aria-hidden="true">${esc(u.nombre.charAt(0).toUpperCase())}</span><div><b>${esc(u.nombre)}</b><span class="role-badge">${GC.ROLES[u.role]}</span></div></div>
      <div class="sheet-menu"><button type="button" class="menu-item" id="sheetLogout">${ui.ico('logout', 20)}<span>Cerrar sesión</span></button>
      ${reset ? `<button type="button" class="menu-item danger" data-act="demo.reset">${ui.ico('refresh', 20)}<span>Restablecer demo<small>Pide confirmación antes de borrar los cambios</small></span></button>` : ''}</div>`
  });
  $('#sheetLogout').addEventListener('click', () => { ui.logout(); ui.toast('Sesión cerrada', 'info'); });
}
function renderFab() {
  const b = $('#fab'), f = FAB[ui.state.view];
  const show = !!f && !!ui.actions[f[0]] && GC.auth.can(ui.actions[f[0]].perm);
  b.hidden = !show;
  if (show) { b.dataset.act = f[0]; b.innerHTML = `${ui.ico('plus', 22)}<span>${f[1]}</span>`; } else delete b.dataset.act;
  $('#app').classList.toggle('has-fab', show);
}
function shellRefresh() {
  const doc = document.documentElement;
  doc.classList.toggle('big-text', parseFloat(getComputedStyle(doc).fontSize) > 16);
  renderTabs(); renderFab();
  $('#userBtn .avatar').textContent = GC.auth.user().nombre.charAt(0).toUpperCase();
  $('#searchBtn').setAttribute('aria-label', ui.isCompact() ? 'Buscar' : 'Búsqueda global (Ctrl+K)');
}

/* Alturas reales para colocar avisos y botón flotante, y alto visible cuando aparece el teclado */
function measure() {
  const style = document.documentElement.style;
  if (root.ResizeObserver) {
    const ro = new ResizeObserver(() => { style.setProperty('--tabbar-h', `${$('#tabbar').offsetHeight}px`); style.setProperty('--toasts-h', `${$('#toasts').offsetHeight}px`); });
    ro.observe($('#tabbar')); ro.observe($('#toasts'));
  }
  const vv = root.visualViewport;
  if (!vv) return;
  const sync = () => {
    style.setProperty('--vvh', `${Math.round(vv.height)}px`); style.setProperty('--vvt', `${Math.round(vv.offsetTop)}px`);
    const el = document.activeElement;
    if (ui.isCompact() && el && el.matches && el.matches('input,textarea,select') && vv.height < root.innerHeight - 80) setTimeout(() => keepVisible(el), 60);
  };
  vv.addEventListener('resize', sync); vv.addEventListener('scroll', sync); sync();
}
// Con el teclado abierto: en el inicio de sesión se muestra el botón Ingresar; en una hoja, el campo
function keepVisible(el) {
  if (el.closest('#loginForm')) $('#loginSubmit').scrollIntoView({ block: 'nearest' });
  else el.scrollIntoView({ block: 'nearest' });
}

function initShell() {
  $('#tabbar').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; if (b.dataset.tab === 'mas') moreSheet(); else ui.go(b.dataset.tab); });
  $('#userBtn').addEventListener('click', userSheet);
  measure();
}

Object.assign(ui, { initShell, shellRefresh });
})(window);

/* Arranque, navegación, sesión y eventos globales. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, $ = ui.$;
const { esc } = GC.util;
ui.state.view = 'panel';

const NAV = ['panel', 'calendario', 'disponibilidad', 'reservas', 'estadias', 'habitaciones', 'huespedes', 'facturacion', 'reportes', 'usuarios', 'configuracion', 'auditoria'];
const visibleViews = () => NAV.filter(k => ui.views[k] && (!ui.views[k].perm || GC.auth.can(ui.views[k].perm)));

const SIDEBAR_KEY = 'gc_sidebar_collapsed';
const wide = () => window.matchMedia('(min-width:1280px)').matches;
// >= 1280 px: según la preferencia guardada; 600-1279: siempre iconos; < 600: barra inferior (js/ui/mobile/shell.js)
const isCollapsed = () => $('#app').classList.contains('collapsed');
function applyShell() {
  const collapsed = !ui.isPhone() && (!wide() || GC.repo.localStorage.getItem(SIDEBAR_KEY) === '1');
  $('#app').classList.toggle('collapsed', collapsed);
  const b = $('#collapseBtn'), label = collapsed ? 'Expandir menú' : 'Contraer menú';
  b.innerHTML = `<span class="nav-ico">${ui.ico('panel', 18)}</span><span class="nav-label">${label}</span>`;
  b.setAttribute('aria-pressed', collapsed);
  nameItem(b, label);
  if (GC.auth.user()) renderNav();
}
// Con el menú contraído solo se ve el icono: el nombre va como etiqueta accesible y como tooltip
function nameItem(el, label) {
  if (isCollapsed()) { el.setAttribute('aria-label', label); el.dataset.tip = label; }
  else { el.removeAttribute('aria-label'); delete el.dataset.tip; }
}
/* Secciones plegables: lo que elija el usuario manda; las demás se pliegan solas (de abajo hacia arriba)
   cuando la pantalla es tan baja que algún ítem quedaría cortado. */
const sectionChoice = {};
function navHTML(closed) {
  const views = visibleViews(), sections = [...new Set(views.map(k => ui.views[k].section))], icons = isCollapsed();
  return sections.map((section, n) => {
    const shut = !icons && closed.has(section);
    const items = views.filter(k => ui.views[k].section === section).map(k => {
      const v = ui.views[k], on = ui.state.view === k;
      return `<button type="button" class="nav-item${on ? ' active' : ''}" data-view="${k}"${on ? ' aria-current="page"' : ''}><span class="nav-ico">${ui.ico(v.icon, 19)}</span><span class="nav-label">${v.title}</span></button>`;
    }).join('');
    const head = section === 'Inicio' ? '' : `<button type="button" class="nav-section" data-section="${section}" aria-expanded="${!shut}" aria-controls="navSec${n}"><span>${section}</span>${ui.ico('right', 13)}</button>`;
    return `${head}<div class="nav-group" id="navSec${n}"${shut ? ' hidden' : ''}>${items}</div>`;
  }).join('');
}
function renderNav() {
  const nav = $('#nav'), focused = nav.contains(document.activeElement) ? document.activeElement : null;
  const key = focused && (focused.dataset.view ? `[data-view="${focused.dataset.view}"]` : `[data-section="${focused.dataset.section}"]`);
  $('#sideFoot').innerHTML = GC.config.DEMO_MODE && GC.auth.can('demo.reset')
    ? `<button type="button" class="nav-item" data-act="demo.reset"><span class="nav-ico">${ui.ico('refresh', 18)}</span><span class="nav-label">Restablecer <em class="tag-demo">DEMO</em></span></button>` : '';
  const views = visibleViews(), current = ui.views[ui.state.view].section;
  const sections = [...new Set(views.map(k => ui.views[k].section))];
  const closed = new Set(sections.filter(s => sectionChoice[s] === false));
  nav.innerHTML = navHTML(closed);
  const auto = sections.filter(s => s !== current && sectionChoice[s] === undefined).reverse();
  while (!isCollapsed() && auto.length && nav.clientHeight && nav.scrollHeight > nav.clientHeight + 1) { closed.add(auto.shift()); nav.innerHTML = navHTML(closed); }
  nav.querySelectorAll('[data-view]').forEach(b => nameItem(b, ui.views[b.dataset.view].title));
  const demo = $('#sideFoot [data-act]');
  if (demo) { nameItem(demo, 'Restablecer demo'); if (!isCollapsed()) demo.dataset.tip = 'Restablecer los datos de demostración'; }
  // Junto al botón de la demo, "Contraer menú" queda solo como icono: lleva tooltip
  const toggle = $('#collapseBtn');
  if (!isCollapsed()) { if (demo) toggle.dataset.tip = 'Contraer menú'; else delete toggle.dataset.tip; }
  if (key && nav.querySelector(key)) nav.querySelector(key).focus({ preventScroll: true });
}
function toggleSection(button) {
  sectionChoice[button.dataset.section] = button.getAttribute('aria-expanded') !== 'true';
  renderNav();
}
window.addEventListener('resize', () => { if (GC.auth.user() && !$('#app').hidden) renderNav(); });
function renderUser() {
  const u = GC.auth.user();
  $('#userName').textContent = u.nombre;
  $('#userRole').textContent = GC.ROLES[u.role];
  $('#userRole').className = `role-badge role-${u.role}`;
  $('#avatar').textContent = u.nombre.charAt(0).toUpperCase();
}

// Altura real de la barra superior: la usan los encabezados fijos
const syncTopbar = () => document.documentElement.style.setProperty('--topbar-h', `${$('.topbar').offsetHeight}px`);
window.addEventListener('resize', () => { if (!$('#app').hidden) syncTopbar(); });

function refresh() {
  if (!GC.auth.user()) return;
  if (!visibleViews().includes(ui.state.view)) ui.state.view = 'panel';
  const v = ui.views[ui.state.view];
  ui.closeMenu(); ui.hideTip(); ui.menus.clear();
  $('#pageTitle').textContent = v.title;
  $('#crumbSection').textContent = v.section;
  $('#crumbPage').textContent = v.title;
  document.title = `${v.title} · ${GC.config.HOTEL}`;
  const y = window.scrollY;
  $('#view').innerHTML = v.render();
  if (v.afterRender) v.afterRender();
  ui.drawCharts();
  renderNav(); renderUser();
  if (ui.shellRefresh) ui.shellRefresh();
  syncTopbar();
  window.scrollTo(0, y);
}
function go(view) {
  if (!ui.views[view]) return;
  ui.closeModal();
  ui.state.view = view;
  refresh();
  window.scrollTo(0, 0);
  $('#view').focus({ preventScroll: true });
}
Object.assign(ui, { refresh, go, visibleViews });

function runAction(name, rawId) {
  const a = ui.actions[name];
  if (!a) return;
  const id = rawId === undefined || rawId === '' ? undefined : /^\d+$/.test(rawId) ? Number(rawId) : rawId;
  try {
    if (a.perm) GC.auth.require(a.perm);          // la interfaz también pasa por la regla de permisos
    a.fn(id);
  } catch (err) { if (!(err instanceof GC.RuleError)) throw err; ui.toast(err.message, 'error'); }
}

document.addEventListener('click', e => {
  const menuBtn = e.target.closest('[data-menu]');
  if (menuBtn) return ui.openMenu(menuBtn);
  const b = e.target.closest('[data-act]');
  if (b) {
    if (b.getAttribute('aria-disabled') === 'true') return ui.toast(b.dataset.reason, 'warn');
    if (b.closest('#menuPop')) ui.closeMenu(true);
    else if (b.closest('[data-sheet-menu]')) ui.closeModal();
    return runAction(b.dataset.act, b.dataset.id);
  }
  if (!e.target.closest('#menuPop')) ui.closeMenu();
});
document.addEventListener('change', e => {
  const key = e.target.dataset && e.target.dataset.state;
  if (!key) return;
  ui.state[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  ui.state.pages = {};
  refresh();
});

function showLogin() {
  ui.closeModal();
  $('#app').hidden = true; $('#loginScreen').hidden = false;
  document.title = `Iniciar sesión · ${GC.config.HOTEL}`;
  ui.resetLogin();
}
function showApp(opts) {
  $('#loginScreen').hidden = true; $('#app').hidden = false;
  applyShell();
  if (!opts || !opts.skeleton) return refresh();
  // Carga simulada: marcadores de posición mientras "llegan" los datos
  renderNav(); renderUser();
  $('#view').innerHTML = `<p class="sr-only" role="status">Cargando el panel</p><div class="kpis" aria-hidden="true">${'<span class="skeleton"></span>'.repeat(8)}</div><span class="skeleton" style="height:240px" aria-hidden="true"></span>`;
  setTimeout(refresh, 350);
}
function logout(reason) {
  GC.auth.end(reason);
  Object.assign(ui.state, { view: 'panel', avail: null, report: null, calStart: null, calMode: 'dia', calDay: null, calFloor: '', calState: '', mapFloor: '', mapState: '', resQuery: '', resQuick: '', resFilter: 'Todas', cfgOpen: {}, guestQuery: '', auditQuery: '', auditUser: '', auditAction: '', auditFrom: '', auditTo: '', pages: {} });
  showLogin();
}
Object.assign(ui, { showLogin, showApp, logout });

ui.action('demo.reset', 'demo.reset', () => ui.confirmModal({
  title: 'Restablecer datos de demostración (DEMO)', danger: true, confirmLabel: 'Restablecer demo',
  message: 'Se perderán todos los cambios hechos en este navegador y se cargarán de nuevo los datos ficticios.',
  onConfirm: () => { GC.auth.require('demo.reset'); GC.repo.resetDemo(); ui.state.avail = null; if (GC.auth.user()) { refresh(); ui.toast('Datos de demostración restablecidos', 'success'); } else { GC.auth.session = null; GC.auth.save(); showLogin(); } }
}));

function start() {
  let ended = '';   // un token vencido o un fallo al cargar lleva al inicio de sesión con su motivo
  try { GC.repo.load(); GC.auth.load(); } catch (err) {
    if (!(err instanceof GC.RuleError)) throw err;
    ended = err.message; GC.auth.session = null; GC.auth.save(); GC.repo.forget();
  }
  ui.initTheme();
  ui.initLogin();
  $('#logoutBtn').innerHTML = `${ui.ico('logout', 16)}<span>Salir</span>`;
  $('#logoutBtn').addEventListener('click', () => { logout(); ui.toast('Sesión cerrada', 'info'); });
  $('#nav').addEventListener('click', e => { const s = e.target.closest('[data-section]'); if (s) return toggleSection(s); const b = e.target.closest('[data-view]'); if (b) go(b.dataset.view); });
  $('#collapseBtn').addEventListener('click', () => { GC.repo.localStorage.setItem(SIDEBAR_KEY, $('#app').classList.contains('collapsed') ? '0' : '1'); applyShell(); ui.drawCharts(); });
  window.matchMedia('(min-width:1280px)').addEventListener('change', applyShell);
  // Al cruzar un punto de quiebre cambia la forma de cada pantalla; no se repinta si se está escribiendo en ella
  Object.values(ui.BREAK).forEach(q => window.matchMedia(q).addEventListener('change', () => {
    if ($('#app').hidden) return;
    const el = document.activeElement;
    ui.closeMenu();
    if (el && $('#view').contains(el) && el.matches('input,textarea,select')) applyShell(); else { applyShell(); refresh(); }
  }));
  ui.initShell();
  $('#searchBtn').innerHTML = `${ui.ico('search', 18)}<span>Buscar</span><kbd>Ctrl K</kbd>`.replace('width="18" height="18"', 'width="16" height="16"');
  $('#searchBtn').addEventListener('click', ui.openSearch);
  // Sincronización entre pestañas: un formulario abierto apunta a datos viejos, así que se cierra
  window.addEventListener('storage', e => {
    if (e.key !== GC.config.STORAGE_KEY || !GC.auth.session) return;
    GC.repo.load();
    if (!GC.auth.user()) return logout();
    if (ui.hasModal()) { ui.closeModal(); ui.toast('Los datos cambiaron en otra pestaña; vuelva a abrir el formulario', 'warn'); }
    refresh();
  });
  if (GC.auth.user()) showApp(); else { showLogin(); if (ended) ui.resetLogin(ended); }
}

// Utilidad para demostrar desde la consola que las reglas también bloquean intentos forzados
GC.dispatch = runAction;
ui.start = start;
})(window);

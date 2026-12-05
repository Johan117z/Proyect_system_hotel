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
const phone = () => window.matchMedia('(max-width:767px)').matches;
// >= 1280 px: según la preferencia guardada; 768-1279: siempre iconos; < 768: menú deslizante
function applyShell() {
  const collapsed = !phone() && (!wide() || GC.repo.localStorage.getItem(SIDEBAR_KEY) === '1');
  $('#app').classList.toggle('collapsed', collapsed);
  if (!phone()) $('#app').classList.remove('nav-open');
  const b = $('#collapseBtn');
  b.innerHTML = `<span class="nav-ico">${ui.ico('panel', 18)}</span><span class="nav-label">${collapsed ? 'Expandir menú' : 'Contraer menú'}</span>`;
  b.title = collapsed ? 'Expandir menú' : 'Contraer menú';
  b.setAttribute('aria-pressed', collapsed);
}
function setDrawer(open) {
  $('#app').classList.toggle('nav-open', open);
  $('#menuBtn').setAttribute('aria-expanded', open);
}
function renderNav() {
  let section = '';
  $('#nav').innerHTML = visibleViews().map(k => {
    const v = ui.views[k], on = ui.state.view === k, head = v.section !== section ? `<p class="nav-section">${section = v.section}</p>` : '';
    return `${head}<button type="button" class="nav-item${on ? ' active' : ''}" data-view="${k}"${on ? ' aria-current="page"' : ''} title="${v.title}"><span class="nav-ico">${ui.ico(v.icon, 19)}</span><span class="nav-label">${v.title}</span></button>`;
  }).join('');
  $('#sideFoot').innerHTML = GC.config.DEMO_MODE && GC.auth.can('demo.reset')
    ? `<button type="button" class="nav-item" data-act="demo.reset" title="Restablecer demo"><span class="nav-ico">${ui.ico('refresh', 18)}</span><span class="nav-label">Restablecer demo <em class="tag-demo">DEMO</em></span></button>` : '';
}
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
  syncTopbar();
  window.scrollTo(0, y);
}
function go(view) {
  if (!ui.views[view]) return;
  ui.closeModal();
  ui.state.view = view;
  setDrawer(false);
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
    const fromMenu = !!b.closest('#menuPop');
    if (fromMenu) ui.closeMenu(true);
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
  Object.assign(ui.state, { view: 'panel', avail: null, report: null, calStart: null, guestQuery: '', auditQuery: '' });
  showLogin();
}
Object.assign(ui, { showLogin, showApp, logout });

ui.action('demo.reset', 'demo.reset', () => ui.confirmModal({
  title: 'Restablecer datos de demostración (DEMO)', danger: true, confirmLabel: 'Restablecer demo',
  message: 'Se perderán todos los cambios hechos en este navegador y se cargarán de nuevo los datos ficticios.',
  onConfirm: () => { GC.auth.require('demo.reset'); GC.repo.reset(GC.seed.build()); ui.state.avail = null; if (GC.auth.user()) { refresh(); ui.toast('Datos de demostración restablecidos', 'success'); } else { GC.auth.session = null; GC.auth.save(); showLogin(); } }
}));

function start() {
  GC.repo.load();
  GC.auth.load();
  ui.initLogin();
  $('#logoutBtn').innerHTML = `${ui.ico('logout', 16)}<span>Salir</span>`;
  $('#logoutBtn').addEventListener('click', () => { logout(); ui.toast('Sesión cerrada', 'info'); });
  $('#nav').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) go(b.dataset.view); });
  $('#menuBtn').innerHTML = ui.ico('menu', 20);
  $('#menuBtn').addEventListener('click', () => { const open = !$('#app').classList.contains('nav-open'); setDrawer(open); if (open) setTimeout(() => { const f = $('#nav button'); if (f) f.focus(); }, 200); });
  $('#scrim').addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#app').classList.contains('nav-open')) { setDrawer(false); $('#menuBtn').focus(); } });
  $('#collapseBtn').addEventListener('click', () => { GC.repo.localStorage.setItem(SIDEBAR_KEY, $('#app').classList.contains('collapsed') ? '0' : '1'); applyShell(); ui.drawCharts(); });
  ['(min-width:1280px)', '(max-width:767px)'].forEach(q => window.matchMedia(q).addEventListener('change', applyShell));
  $('#searchBtn').innerHTML = `${ui.ico('search', 16)}<span>Buscar</span><kbd>Ctrl K</kbd>`;
  $('#searchBtn').addEventListener('click', ui.openSearch);
  // Sincronización entre pestañas: un formulario abierto apunta a datos viejos, así que se cierra
  window.addEventListener('storage', e => {
    if (e.key !== GC.config.STORAGE_KEY || !GC.auth.session) return;
    GC.repo.load();
    if (!GC.auth.user()) return logout();
    if (ui.hasModal()) { ui.closeModal(); ui.toast('Los datos cambiaron en otra pestaña; vuelva a abrir el formulario', 'warn'); }
    refresh();
  });
  if (GC.auth.user()) showApp(); else showLogin();
}

// Utilidad para demostrar desde la consola que las reglas también bloquean intentos forzados
GC.dispatch = runAction;
ui.start = start;
})(window);

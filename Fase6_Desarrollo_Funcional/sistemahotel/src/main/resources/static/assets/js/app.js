/* Punto de entrada: navegación, render, inicio y cierre de sesión, y eventos globales */
import { $, esc, fmtDate, toISO, pad, parseDate } from './utils.js';
import { ico } from './icons.js';
import { ROLE_LABEL } from './constants.js';
import { session, setSession } from './session.js';
import { api, setUnauthorizedHandler } from './api.js';
import { state, ui, reload, setRenderer } from './state.js';
import { toast } from './ui/feedback.js';
import { closeModal } from './ui/modal.js';
import { btn } from './actions.js';
import { viewDashboard } from './views/dashboard.js';
import { viewRooms } from './views/rooms.js';
import { viewGuests, guestRows } from './views/guests.js';
import { viewReservations } from './views/reservations.js';
import { viewAvailability } from './views/availability.js';
import { viewStays } from './views/stays.js';
import { viewInvoices } from './views/invoices.js';

const VIEWS = {
  dashboard:      { title: 'Panel general',  icon: 'grid',     render: viewDashboard },
  habitaciones:   { title: 'Habitaciones',   icon: 'bed',      render: viewRooms },
  huespedes:      { title: 'Huéspedes',      icon: 'users',    render: viewGuests },
  reservas:       { title: 'Reservas',       icon: 'calendar', render: viewReservations },
  disponibilidad: { title: 'Disponibilidad', icon: 'search',   render: viewAvailability },
  estadias:       { title: 'Estadías',       icon: 'key',      render: viewStays },
  facturacion:    { title: 'Facturación',    icon: 'file',     render: viewInvoices }
};

/* =====================================================================
   8. RENDER, NAVEGACIÓN Y SESIÓN
   ===================================================================== */
function renderNav() {
  $('#nav').innerHTML = Object.entries(VIEWS).map(([k, v]) =>
    `<button class="nav-item ${ui.view === k ? 'active' : ''}" data-view="${k}" title="${v.title}"><span class="nav-ico">${ico(v.icon, 19)}</span><span class="nav-label">${v.title}</span></button>`).join('');
  $('#sideFoot').innerHTML = btn('sys.reload', '<span class="foot-label">Recargar datos</span>', null, 'btn-ghost', 'refresh');
}
function renderUser() {
  $('#userName').textContent = session.nombre;
  const rb = $('#userRole'); rb.textContent = ROLE_LABEL[session.role]; rb.className = `role-badge role-${session.role}`;
  $('#avatar').textContent = session.nombre.charAt(0).toUpperCase();
}
function render() {
  if (!session) return;
  const v = VIEWS[ui.view];
  $('#pageTitle').textContent = v.title;
  $('#crumb').textContent = 'Gran Continental';
  const banner = state.offline
    ? `<div class="form-error" role="alert" style="display:flex;gap:12px;align-items:center;justify-content:space-between;margin-bottom:18px"><span>${ico('alert', 15)} ${esc(state.offline)}</span>${btn('sys.reload', 'Reintentar', null, 'btn-ghost', 'refresh')}</div>`
    : '';
  $('#view').innerHTML = banner + (state.loaded ? v.render() : `<p class="muted" style="padding:22px">${state.offline ? 'Sin datos: la API no respondió.' : 'Cargando datos desde la API…'}</p>`);
  labelCells();
  if (ui.view === 'huespedes') updateGuestCount();
  renderNav(); renderUser();
}
// En móvil cada celda muestra el título de su columna (data-label, ver CSS max-width:640px)
function labelCells() {
  document.querySelectorAll('#view .table-wrap table.table').forEach(t => {
    const heads = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
    t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => { td.dataset.label = heads[i] || ''; }));
  });
}
function updateGuestCount() {
  const el = $('#guestCount'); if (!el) return;
  el.textContent = `· ${(ui.guestResults || state.guests).length} de ${state.guests.length}`;
}
function go(v) { ui.view = v; render(); document.getElementById('app').classList.remove('nav-open'); window.scrollTo(0, 0); }
function updateClock() { const d = new Date(); $('#clock').textContent = `${fmtDate(toISO(d))} · ${pad(d.getHours())}:${pad(d.getMinutes())}`; }

function showLogin() { $('#app').hidden = true; $('#loginScreen').hidden = false; $('#loginPass').value = ''; $('#loginUser').focus(); }
function showApp() { $('#loginScreen').hidden = true; $('#app').hidden = false; render(); updateClock(); reload(); }
function loginError(message) { const err = $('#loginError'); err.textContent = message; err.hidden = !message; }
async function doLogin(u, p) {
  if (!String(u).trim() || !p) return loginError('Escriba su usuario y su clave');
  let data;
  try { data = await api('POST', '/auth/login', { username: String(u).trim().toLowerCase(), password: p }); }
  catch (e) { loginError(e.message); return; }
  loginError('');
  setSession({ token: data.token, user: data.user.user, nombre: data.user.nombre, role: data.user.role });
  ui.view = 'dashboard'; showApp();
  toast(`Bienvenido/a, ${session.nombre} (${ROLE_LABEL[session.role]})`, 'success');
}
function endSession(notice) {
  if (!session) return;
  closeModal(); setSession(null);
  Object.assign(state, { rooms: [], guests: [], reservations: [], invoices: [], payments: [], loaded: false, offline: null });
  $('#view').innerHTML = ''; $('#loginUser').value = ''; showLogin(); loginError(notice || '');
}
function logout() { endSession(); toast('Sesión cerrada correctamente', 'info'); }

/* ---------- Eventos globales ---------- */
$('#menuBtn').innerHTML = ico('menu', 20);
$('#logoutBtn').innerHTML = ico('logout', 15) + ' Cerrar sesión';
$('#loginForm').addEventListener('submit', e => { e.preventDefault(); doLogin($('#loginUser').value, $('#loginPass').value); });
$('#logoutBtn').addEventListener('click', logout);
$('#nav').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) go(b.dataset.view); });
$('#menuBtn').addEventListener('click', () => {
  const app = $('#app');
  if (window.matchMedia('(max-width:900px)').matches) app.classList.toggle('nav-open'); else app.classList.toggle('collapsed');
});
$('#scrim').addEventListener('click', () => $('#app').classList.remove('nav-open'));

// HU-08: la búsqueda la resuelve la API (GET /api/guests/search?q=...), con una pausa corta entre teclas
let searchTimer = null;
document.addEventListener('input', e => {
  if (e.target.id !== 'guestSearch') return;
  ui.guestQuery = e.target.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    const q = ui.guestQuery.trim();
    try { ui.guestResults = q ? await api('GET', `/guests/search?q=${encodeURIComponent(q)}`) : null; }
    catch (err) { toast(err.message, 'error'); }
    const rowsEl = $('#guestRows');
    if (rowsEl) { rowsEl.innerHTML = guestRows(); labelCells(); updateGuestCount(); }
  }, 300);
});
document.addEventListener('change', e => { if (e.target.id === 'resFilter') { ui.resFilter = e.target.value; render(); } });
// HU-11: disponibilidad consultada en la API (GET /api/rooms/available)
document.addEventListener('submit', async e => {
  if (e.target.id !== 'availForm') return;
  e.preventDefault();
  const f = e.target, eRaw = f.entrada.value, sRaw = f.salida.value, en = parseDate(eRaw), sa = parseDate(sRaw);
  if (!en || !sa) { ui.avail = { entrada: eRaw, salida: sRaw, range: null }; render(); return toast('Elija la fecha de entrada y la de salida', 'error'); }
  if (sa <= en) { ui.avail = { entrada: eRaw, salida: sRaw, range: null }; render(); return toast('La fecha de salida debe ser posterior a la fecha de entrada', 'error'); }
  try {
    const free = await api('GET', `/rooms/available?checkIn=${en}&checkOut=${sa}`);
    ui.avail = { entrada: eRaw, salida: sRaw, range: { e: en, s: sa }, free: free.map(r => r.roomNumber) };
  } catch (err) {
    ui.avail = { entrada: eRaw, salida: sRaw, range: null };
    toast(err.message, 'error');
  }
  render();
});

// Tiempo real: reloj y refresco del panel cada 30 s
setInterval(() => { if (!session) return; updateClock(); if (ui.view === 'dashboard' && !$('.modal')) reload(); }, 30000);


setRenderer(render);
setUnauthorizedHandler(endSession);

/* ---------- Arranque ---------- */
session ? showApp() : showLogin();

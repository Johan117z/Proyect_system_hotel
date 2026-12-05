'use strict';

/* =====================================================================
   8. RENDER, NAVEGACIÓN Y SESIÓN
   ===================================================================== */
function renderNav() {
  $('#nav').innerHTML = Object.entries(VIEWS).map(([k, v]) =>
    `<button class="nav-item ${ui.view === k ? 'active' : ''}" data-view="${k}" title="${v.title}"><span class="nav-ico">${ico(v.icon, 19)}</span><span class="nav-label">${v.title}</span></button>`).join('');
  $('#sideFoot').innerHTML = btn('demo.reset', '<span class="foot-label">Restablecer demo</span>', null, 'btn-ghost', 'refresh');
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
  $('#view').innerHTML = v.render();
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
  const q = norm(ui.guestQuery);
  const n = activeGuests().filter(g => !q || norm(`${g.nombre} ${g.apellido} ${g.documento}`).includes(q)).length;
  el.textContent = `· ${n} de ${activeGuests().length}`;
}
function go(v) { ui.view = v; render(); document.getElementById('app').classList.remove('nav-open'); window.scrollTo(0, 0); }
function updateClock() { const d = new Date(); $('#clock').textContent = `${fmtDate(toISO(d))} · ${pad(d.getHours())}:${pad(d.getMinutes())}`; }

function showLogin() { $('#app').hidden = true; $('#loginScreen').hidden = false; $('#loginPass').value = ''; $('#loginUser').focus(); }
function showApp() { $('#loginScreen').hidden = true; $('#app').hidden = false; render(); updateClock(); }
function doLogin(u, p) {
  const found = USERS.find(x => x.user === String(u).trim().toLowerCase() && x.pass === p);
  const err = $('#loginError');
  if (!found) { err.textContent = 'Usuario o clave incorrectos'; err.hidden = false; toast('Credenciales inválidas', 'error'); return; }
  err.hidden = true;
  session = { user: found.user, nombre: found.nombre, role: found.role };
  saveSession(); ui.view = 'dashboard'; showApp();
  toast(`Bienvenido/a, ${found.nombre} (${ROLE_LABEL[found.role]})`, 'success');
}
function logout() {
  closeModal(); session = null; saveSession(); $('#loginUser').value = ''; showLogin(); toast('Sesión cerrada correctamente', 'info');
}

/* ---------- Eventos globales ---------- */
$('#menuBtn').innerHTML = ico('menu', 20);
$('#logoutBtn').innerHTML = ico('logout', 15) + ' Cerrar sesión';
$('#loginForm').addEventListener('submit', e => { e.preventDefault(); doLogin($('#loginUser').value, $('#loginPass').value); });
document.querySelectorAll('[data-quick]').forEach(b => b.addEventListener('click', () => {
  const u = USERS.find(x => x.user === b.dataset.quick);
  $('#loginUser').value = u.user; $('#loginPass').value = u.pass; doLogin(u.user, u.pass);
}));
$('#logoutBtn').addEventListener('click', logout);
$('#nav').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) go(b.dataset.view); });
$('#menuBtn').addEventListener('click', () => {
  const app = $('#app');
  if (window.matchMedia('(max-width:900px)').matches) app.classList.toggle('nav-open'); else app.classList.toggle('collapsed');
});
$('#scrim').addEventListener('click', () => $('#app').classList.remove('nav-open'));

document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'guestSearch') {                                  // búsqueda reactiva
    ui.guestQuery = t.value; $('#guestRows').innerHTML = guestRows(); labelCells(); updateGuestCount();
  }
});
document.addEventListener('change', e => { if (e.target.id === 'resFilter') { ui.resFilter = e.target.value; render(); } });
document.addEventListener('submit', e => {
  if (e.target.id !== 'availForm') return;
  e.preventDefault();
  const f = e.target, eRaw = f.entrada.value, sRaw = f.salida.value, en = parseDate(eRaw), sa = parseDate(sRaw);
  if (!en || !sa) { ui.avail = { entrada: eRaw, salida: sRaw, range: null }; render(); return toast('Elija la fecha de entrada y la de salida', 'error'); }
  if (sa <= en) { ui.avail = { entrada: eRaw, salida: sRaw, range: null }; render(); return toast('La fecha de salida debe ser estrictamente posterior a la fecha de entrada', 'error'); }
  ui.avail = { entrada: eRaw, salida: sRaw, range: { e: en, s: sa } }; render();
});

// Tiempo real: reloj, refresco del rack y sincronización entre pestañas
setInterval(() => { if (!session) return; updateClock(); if (ui.view === 'dashboard' && !$('.modal')) render(); }, 30000);
window.addEventListener('storage', e => {
  if (e.key !== STORAGE_KEY || !session) return;
  // Un formulario abierto apunta a los datos anteriores: se cierra para no perder cambios en silencio
  if ($('.modal')) { closeModal(); toast('Los datos cambiaron en otra pestaña; vuelva a abrir el formulario', 'warn'); }
  state = loadState(); render();
});

/* ---------- Arranque ---------- */
saveState();
session ? showApp() : showLogin();

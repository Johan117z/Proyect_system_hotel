/* Inicio de sesión y expiración por inactividad (simulada en el navegador). */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, $ = ui.$;
let warned = false, last = Date.now(), busy = false;

const fieldError = (id, msg) => {
  const input = $(`#${id}`), out = $(`#${id}Error`);
  out.textContent = msg; out.hidden = !msg;
  input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  input.closest('.field').classList.toggle('bad', !!msg);
};
function setBusy(v) {
  busy = v;
  const b = $('#loginSubmit');
  b.disabled = v; b.setAttribute('aria-busy', v);
  b.innerHTML = v ? '<span class="spinner" aria-hidden="true"></span><span>Ingresando…</span>' : '<span>Ingresar</span>';
}
function showPassword(v) {
  $('#loginPass').type = v ? 'text' : 'password';
  const b = $('#togglePass');
  b.innerHTML = ui.ico(v ? 'eyeoff' : 'eye', 18);
  b.setAttribute('aria-pressed', v);
  b.setAttribute('aria-label', v ? 'Ocultar la clave' : 'Mostrar la clave');
}
function resetLogin(notice) {
  $('#loginForm').reset(); setBusy(false); showPassword(false);
  fieldError('loginUser', ''); fieldError('loginPass', '');
  $('#loginError').hidden = true;
  const n = $('#loginNotice'); n.textContent = notice || ''; n.hidden = !notice;
  $('#loginUser').focus();
}
function submit() {
  if (busy) return;
  const user = $('#loginUser').value.trim(), pass = $('#loginPass').value;
  fieldError('loginUser', user ? '' : 'Escriba su usuario');
  fieldError('loginPass', pass ? '' : 'Escriba su clave');
  $('#loginError').hidden = true;
  if (!user || !pass) return $(user ? '#loginPass' : '#loginUser').focus();
  setBusy(true);
  setTimeout(() => {                                   // espera simulada de un servidor
    try { GC.auth.login(user, pass); } catch (err) {
      setBusy(false);
      if (!(err instanceof GC.RuleError)) throw err;
      const e = $('#loginError'); e.textContent = err.message; e.hidden = false; $('#loginPass').focus(); return;
    }
    setBusy(false); last = Date.now(); warned = false;
    ui.state.view = 'panel'; ui.showApp({ skeleton: true });
    ui.toast(`Sesión iniciada como ${GC.ROLES[GC.auth.role()]}`, 'success');
  }, 550);
}

const limit = () => GC.repo.db.settings.politicas.minutosInactividad * 60000;
function expire() { ui.logout('Sesión expirada por inactividad'); resetLogin('Su sesión se cerró por inactividad. Ingrese de nuevo.'); }
function touch() {
  if (!GC.auth.session) return;
  last = Date.now(); warned = false;
  if (last - (GC.auth.session.at || 0) > 5000) { GC.auth.session.at = last; GC.auth.save(); }
}
function tick() {
  if (!GC.auth.session) return;
  const idle = Date.now() - last;
  if (idle >= limit()) expire();
  else if (!warned && limit() - idle <= 60000) { warned = true; ui.toast('Su sesión se cerrará en menos de un minuto por inactividad', 'warn', ui.isCompact() ? 55000 : 0); }
}

function initLogin() {
  const demo = $('#demoBox');
  if (!GC.config.DEMO_MODE) demo.remove();
  else {
    $('#demoList').innerHTML = GC.seed.DEMO_USERS.map(u => `<button type="button" class="demo-btn" data-quick="${u.user}"><span class="dav ${u.role === 'admin' ? 'a' : 'r'}" aria-hidden="true">${u.nombre.charAt(0)}</span><span><b>${GC.ROLES[u.role]}</b><small>${u.user} / ${u.pass}</small></span></button>`).join('');
    demo.addEventListener('click', e => { const b = e.target.closest('[data-quick]'); if (!b) return; const u = GC.seed.DEMO_USERS.find(x => x.user === b.dataset.quick); $('#loginUser').value = u.user; $('#loginPass').value = u.pass; submit(); });
  }
  $('#togglePass').addEventListener('click', () => showPassword($('#loginPass').type === 'password'));
  $('#loginForm').addEventListener('submit', e => { e.preventDefault(); submit(); });
  $('#loginForm').addEventListener('input', e => { if (e.target.id) fieldError(e.target.id, ''); });
  ['pointerdown', 'keydown', 'scroll'].forEach(ev => document.addEventListener(ev, touch, true));
  setInterval(tick, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  // Una sesión guardada que ya superó el tiempo de inactividad no se restaura
  if (GC.auth.session && Date.now() - (GC.auth.session.at || 0) >= limit()) GC.auth.end('Sesión expirada por inactividad');
}

Object.assign(ui, { resetLogin, initLogin, sessionTick: tick });
})(window);

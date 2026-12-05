(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, $ = ui.$;
function resetLogin() { $('#loginForm').reset(); $('#loginError').hidden = true; $('#loginUser').focus(); }
function enter(user, pass) {
  try { GC.auth.login(user, pass); } catch (err) { if (!(err instanceof GC.RuleError)) throw err; const e = $('#loginError'); e.textContent = err.message; e.hidden = false; return; }
  ui.state.view = 'panel'; ui.showApp();
}
ui.resetLogin = resetLogin;
$('#loginForm').addEventListener('submit', e => { e.preventDefault(); enter($('#loginUser').value, $('#loginPass').value); });
document.querySelectorAll('[data-quick]').forEach(b => b.addEventListener('click', () => {
  const u = GC.repo.db.users.find(x => x.user === b.dataset.quick);
  if (u) enter(u.user, u.pass);
}));
})(window);

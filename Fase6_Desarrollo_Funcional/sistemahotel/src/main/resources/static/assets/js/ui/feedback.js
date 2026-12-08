/* Avisos (toasts) y errores de formulario */
import { $, esc } from '../utils.js';
import { ico } from '../icons.js';
import { DENIED_MSG } from '../constants.js';
import { can } from '../session.js';

export const TOAST_ICON = { success: 'checkc', error: 'alert', warn: 'alert', info: 'info' };
export function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `<span class="t-ic">${ico(TOAST_ICON[type] || 'info', 17)}</span><span class="t-msg">${esc(msg)}</span><button class="t-x" aria-label="Cerrar">${ico('x', 14)}</button>`;
  const close = () => el.remove();
  el.querySelector('.t-x').onclick = close;
  $('#toasts').appendChild(el);
  setTimeout(close, type === 'error' ? 6500 : 4500);
}
export function fail(msg) {
  const el = $('#formError');
  if (el) { el.textContent = msg; el.hidden = false; }
  toast(msg, 'error');
  return false;
}
// Muestra un error de la API: mensaje general + cada campo de error.details marcado en rojo en el formulario.
export function showApiError(f, err) {
  const details = err.details || {};
  Object.entries(details).forEach(([name, msg]) => {
    const input = f && f.elements[name];
    const lbl = input && input.closest ? input.closest('label') : null;
    if (!lbl) return;
    let m = lbl.querySelector('.field-err');
    if (!m) { m = document.createElement('small'); m.className = 'field-err'; lbl.append(m); }
    lbl.classList.add('bad'); m.textContent = msg;
  });
  fail(details.rule ? `${err.message} (${details.rule})` : err.message);
}
export const deny = () => { toast(DENIED_MSG, 'error'); return false; };
export const guard = p => can(p) ? true : deny();

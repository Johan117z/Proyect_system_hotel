'use strict';

/* =====================================================================
   4. TOASTS Y MODALES
   ===================================================================== */
const TOAST_ICON = { success: 'checkc', error: 'alert', warn: 'alert', info: 'info' };
function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `<span class="t-ic">${ico(TOAST_ICON[type] || 'info', 17)}</span><span class="t-msg">${esc(msg)}</span><button class="t-x" aria-label="Cerrar">${ico('x', 14)}</button>`;
  const close = () => el.remove();
  el.querySelector('.t-x').onclick = close;
  $('#toasts').appendChild(el);
  setTimeout(close, type === 'error' ? 6500 : 4500);
}
function fail(msg) {
  const el = $('#formError');
  if (el) { el.textContent = msg; el.hidden = false; }
  toast(msg, 'error');
  return false;
}
function closeModal() { $('#modalRoot').innerHTML = ''; }
function openModal({ title, body, saveLabel = 'Guardar', cancelLabel = 'Cancelar', onSave, onOpen, checks = {}, wide = false, danger = false }) {
  closeModal();
  $('#modalRoot').innerHTML = `
    <div class="modal-backdrop">
      <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="mTitle">
        <form id="modalForm" novalidate>
          <header><h3 id="mTitle">${esc(title)}</h3><button type="button" class="icon-btn" data-modal-cancel aria-label="Cerrar">${ico('x', 18)}</button></header>
          <div class="modal-body">${body}<div id="formError" class="form-error" role="alert" hidden style="margin-top:12px"></div></div>
          <footer>
            <button type="button" class="btn btn-ghost" data-modal-cancel>${esc(cancelLabel)}</button>
            ${saveLabel ? `<button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(saveLabel)}</button>` : ''}
          </footer>
        </form>
      </div>
    </div>`;
  const f = $('#modalForm');
  // checks: { campo: f => 'mensaje' | '' }. Cada casilla se valida al salir de ella y todas al guardar;
  // la etiqueta (con su asterisco) se pinta de rojo y muestra el motivo debajo.
  const mark = name => {
    const lbl = f.elements[name].closest('label'), msg = checks[name](f) || '';
    let m = lbl.querySelector('.field-err');
    if (!m) { m = document.createElement('small'); m.className = 'field-err'; lbl.append(m); }
    lbl.classList.toggle('bad', !!msg); m.textContent = msg;
    return msg;
  };
  f.addEventListener('focusout', e => { if (checks[e.target.name]) mark(e.target.name); });
  f.addEventListener('input', e => { if (checks[e.target.name] && e.target.closest('label.bad')) mark(e.target.name); });
  f.addEventListener('submit', e => {
    e.preventDefault();
    const bad = Object.keys(checks).filter(mark);
    if (bad.length) return f.elements[bad[0]].focus();
    if (onSave && onSave(f) === false) return;
    closeModal();
  });
  document.querySelectorAll('[data-modal-cancel]').forEach(b => b.addEventListener('click', closeModal));
  if (onOpen) onOpen(f);
  const first = f.querySelector('input:not([readonly]),select:not([disabled])');
  if (first) first.focus();
}
function confirmModal({ title, message, confirmLabel = 'Confirmar', danger = false, onConfirm }) {
  openModal({ title, body: `<p>${message}</p>`, saveLabel: confirmLabel, cancelLabel: 'Volver', danger, onSave: () => { onConfirm(); } });
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

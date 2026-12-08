/* Acciones: despachador central con verificación RBAC */
import { esc } from './utils.js';
import { ico } from './icons.js';
import { can } from './session.js';
import { api } from './api.js';
import { ui, reload } from './state.js';
import { toast, deny } from './ui/feedback.js';
import { roomForm, roomDelete, roomClean } from './features/rooms.js';
import { guestForm, guestDelete } from './features/guests.js';
import { reservationForm, reservationCancel } from './features/reservations.js';
import { checkIn, checkOut, serviceForm, invoiceModal } from './features/stays.js';

export const ACTIONS = {
  'room.new':      { perm: 'rooms.create',        fn: () => roomForm() },
  'room.edit':     { perm: 'rooms.edit',          fn: id => roomForm(id) },
  'room.delete':   { perm: 'rooms.delete',        fn: id => roomDelete(id) },
  'room.clean':    { perm: 'rooms.clean',         fn: id => roomClean(id) },
  'guest.new':     { perm: 'guests.create',       fn: () => guestForm() },
  'guest.edit':    { perm: 'guests.edit',         fn: id => guestForm(id) },
  'guest.delete':  { perm: 'guests.delete',       fn: id => guestDelete(id) },
  'res.new':       { perm: 'reservations.create', fn: () => reservationForm() },
  'res.cancel':    { perm: 'reservations.cancel', fn: id => reservationCancel(id) },
  'avail.reserve': { perm: 'reservations.create', fn: id => { const g = ui.avail && ui.avail.range; reservationForm({ roomNumber: Number(id), checkInDate: g ? g.e : null, checkOutDate: g ? g.s : null }); } },
  'stay.checkin':  { perm: 'stays.checkin',       fn: id => checkIn(id) },
  'stay.checkout': { perm: 'stays.checkout',      fn: id => checkOut(id) },
  'stay.service':  { perm: 'stays.services',      fn: id => serviceForm(id) },
  'stay.invoice':  { perm: 'invoices.view',       fn: id => invoiceModal(id) },
  'sys.reload':    { perm: null,                  fn: () => { toast('Recargando datos desde la API…', 'info'); reload(); } }
};
export function runAction(act, id, el) {
  const a = ACTIONS[act]; if (!a) return;
  if (a.perm && !can(a.perm)) return deny();      // RBAC: también bloquea intentos forzados
  a.fn(id, el);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  runAction(b.dataset.act, b.dataset.id, b);
});
// Botón con candado visual si el rol no tiene el permiso (sigue siendo clicable para mostrar el toast de alerta)
export function btn(act, label, id, cls = 'btn-ghost', icon) {
  const perm = ACTIONS[act].perm, locked = !!perm && !can(perm);
  const ic = locked ? ico('lock', 14) : (icon ? ico(icon, 14) : '');
  return `<button type="button" class="btn btn-sm ${cls} ${locked ? 'is-locked' : ''}" data-act="${act}"${id != null ? ` data-id="${esc(id)}"` : ''}${locked ? ' aria-disabled="true" title="Requiere permisos de Administrador"' : ''}>${ic}${label}</button>`;
}
window.GC = { dispatch: (act, id) => runAction(act, id), can, api };   // útil para demostrar llamadas desde la consola

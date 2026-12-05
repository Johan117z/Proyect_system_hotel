'use strict';

/* =====================================================================
   6. ACCIONES (despachador central con verificación RBAC)
   ===================================================================== */
const ACTIONS = {
  'room.new':      { perm: 'rooms.create',        fn: () => roomForm() },
  'room.edit':     { perm: 'rooms.edit',          fn: id => roomForm(id) },
  'room.delete':   { perm: 'rooms.delete',        fn: id => roomDelete(id) },
  'room.clean':    { perm: 'rooms.clean',         fn: id => roomClean(id) },
  'guest.new':     { perm: 'guests.create',       fn: () => guestForm() },
  'guest.edit':    { perm: 'guests.edit',         fn: id => guestForm(id) },
  'guest.delete':  { perm: 'guests.delete',       fn: id => guestDelete(id) },
  'res.new':       { perm: 'reservations.create', fn: () => reservationForm() },
  'res.edit':      { perm: 'reservations.edit',   fn: id => reservationForm({ id }) },
  'res.cancel':    { perm: 'reservations.cancel', fn: id => reservationCancel(id) },
  'avail.reserve': { perm: 'reservations.create', fn: id => { const g = ui.avail && ui.avail.range; reservationForm({ habitacionId: id, entrada: g ? g.e : null, salida: g ? g.s : null }); } },
  'stay.checkin':  { perm: 'stays.checkin',       fn: id => checkIn(id) },
  'stay.checkout': { perm: 'stays.checkout',      fn: id => checkOut(id) },
  'stay.service':  { perm: 'stays.services',      fn: id => serviceForm(id) },
  'stay.invoice':  { perm: 'invoices.view',       fn: id => invoiceModal(id) },
  'inv.open':      { perm: 'invoices.view',       fn: id => { const i = state.invoices.find(x => x.id === id); if (i) invoiceModal(i.estadiaId); } },
  'demo.reset':    { perm: 'system.reset',        fn: () => resetDemo() }
};
function runAction(act, id, el) {
  const a = ACTIONS[act]; if (!a) return;
  if (!can(a.perm)) return deny();                 // RBAC: también bloquea intentos forzados
  a.fn(id, el);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  runAction(b.dataset.act, b.dataset.id ? Number(b.dataset.id) : undefined, b);
});
// Botón con candado visual si el rol no tiene el permiso (sigue siendo clicable para mostrar el toast de alerta)
function btn(act, label, id, cls = 'btn-ghost', icon) {
  const locked = !can(ACTIONS[act].perm);
  const ic = locked ? ico('lock', 14) : (icon ? ico(icon, 14) : '');
  return `<button type="button" class="btn btn-sm ${cls} ${locked ? 'is-locked' : ''}" data-act="${act}"${id != null ? ` data-id="${id}"` : ''}${locked ? ' aria-disabled="true" title="Requiere permisos de Administrador"' : ''}>${ic}${label}</button>`;
}
window.GC = { dispatch: (act, id) => runAction(act, id), can };   // útil para demostrar intentos forzados desde la consola

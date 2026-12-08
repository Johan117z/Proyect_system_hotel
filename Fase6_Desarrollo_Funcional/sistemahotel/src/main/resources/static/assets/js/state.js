/* Estado: copia local de lo que devuelve la API (se recarga tras cada operación) */
import { api } from './api.js';
import { esc } from './utils.js';

// La app registra cómo pintar la vista; así el estado no depende de las vistas
let renderView = () => {};
export function setRenderer(render) { renderView = render; }

export const state = { rooms: [], guests: [], reservations: [], invoices: [], payments: [], loaded: false, offline: null };
export const ui = { view: 'dashboard', guestQuery: '', guestResults: null, resFilter: 'Todas', avail: null };

export async function reload() {
  try {
    const [rooms, guests, reservations, invoices, payments] = await Promise.all([
      api('GET', '/rooms'), api('GET', '/guests'), api('GET', '/reservations'),
      api('GET', '/invoices'), api('GET', '/invoices/payments')
    ]);
    Object.assign(state, { rooms, guests, reservations, invoices, payments, loaded: true, offline: null });
  } catch (e) {
    state.offline = e.message;
  }
  renderView();
}

export const byNumber = (a, b) => a.roomNumber - b.roomNumber;
export const roomByNum = n => state.rooms.find(r => r.roomNumber === Number(n));
export const guestByDoc = d => state.guests.find(g => g.document === d);
export const resByCode = c => state.reservations.find(r => r.reservationCode === c);
export const invoiceOfRes = c => state.invoices.find(i => i.reservationCode === c);
export const paymentOf = invId => state.payments.find(p => p.invoiceId === invId);
export const badge = (text, cls) => `<span class="badge ${cls}">${esc(text)}</span>`;
export const invState = i => i ? (i.paid ? 'Pagada' : 'Pendiente') : 'Sin emitir';
// RN-05: una reserva PENDING/ACTIVE bloquea [entrada, salida). Solo se usa para explicar por qué una habitación no está libre.
export const conflicts = (roomNumber, start, end) => state.reservations.filter(r => r.roomNumber === roomNumber &&
  (r.status === 'PENDING' || r.status === 'ACTIVE') && start < r.checkOutDate && end > r.checkInDate);

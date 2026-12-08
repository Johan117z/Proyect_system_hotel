/* Vista: Estadías: check-in, cuentas abiertas y check-out */
import { esc, fmtCOP, fmtDate, todayISO } from '../utils.js';
import { ROOM_LABEL, ROOM_CLASS, INV_CLASS } from '../constants.js';
import { state, roomByNum, invoiceOfRes, badge, invState } from '../state.js';
import { invoiceData } from '../features/stays.js';
import { btn } from '../actions.js';

export function viewStays() {
  const t = todayISO();
  const ready = state.reservations.filter(r => r.status === 'PENDING' && r.checkInDate <= t && r.checkOutDate > t);
  const active = state.reservations.filter(r => r.status === 'ACTIVE');
  const done = state.reservations.filter(r => r.status === 'COMPLETED');
  const readyRows = ready.map(r => { const rm = roomByNum(r.roomNumber);
    return `<tr><td><strong>${esc(r.reservationCode)}</strong></td><td>${esc(r.guestName)}</td><td>Hab. ${esc(r.roomNumber)} ${rm ? badge(ROOM_LABEL[rm.status], ROOM_CLASS[rm.status]) : ''}</td>
    <td>${fmtDate(r.checkInDate)} → ${fmtDate(r.checkOutDate)}</td><td>${btn('stay.checkin', 'Check-in', r.reservationCode, 'btn-success', 'key')}</td></tr>`; }).join('');
  const activeRows = active.map(r => {
    const inv = invoiceOfRes(r.reservationCode), d = invoiceData(r);
    const invBtn = !inv ? btn('stay.invoice', 'Emitir factura', r.reservationCode, 'btn-ghost', 'file')
      : !inv.paid ? btn('stay.invoice', 'Cobrar factura', r.reservationCode, 'btn-success', 'card') : btn('stay.invoice', 'Ver factura', r.reservationCode, 'btn-ghost', 'file');
    const serv = r.services.length ? r.services.map(x => `<div class="small">${esc(x.description)} · ${fmtCOP(x.amount)}</div>`).join('') : '<span class="small">Sin servicios</span>';
    return `<tr><td><strong>${esc(r.guestName)}</strong></td><td>Hab. ${esc(r.roomNumber)}</td><td>${fmtDate(r.checkInDate)}</td><td class="num">${r.stayDays}</td>
      <td>${serv}</td><td class="num"><b>${fmtCOP(d.total)}</b></td><td>${badge(invState(inv), INV_CLASS[invState(inv)])}</td>
      <td><div class="row-actions">${btn('stay.service', 'Servicio', r.reservationCode, 'btn-ghost', 'plus')}${invBtn}${btn('stay.checkout', 'Check-out', r.reservationCode, 'btn-primary', 'logout')}</div></td></tr>`;
  }).join('');
  const doneRows = done.map(r => { const inv = invoiceOfRes(r.reservationCode);
    return `<tr><td>${esc(r.guestName)}</td><td>Hab. ${esc(r.roomNumber)}</td><td>${fmtDate(r.checkInDate)}</td><td>${fmtDate(r.checkOutDate)}</td>
    <td class="num">${inv ? fmtCOP(inv.totalAmount) : '—'}</td><td>${inv ? btn('stay.invoice', 'Ver factura', r.reservationCode, 'btn-ghost', 'file') : ''}</td></tr>`; }).join('');
  return `<div class="view-head"><h3>Estadías · Check-in / Check-out</h3></div>
    <div class="section-title">Reservas listas para check-in (hoy ${fmtDate(t)})</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Reserva</th><th>Huésped</th><th>Habitación</th><th>Vigencia</th><th></th></tr></thead>
    <tbody>${readyRows || '<tr><td colspan="5" class="empty">No hay reservas vigentes pendientes de check-in</td></tr>'}</tbody></table></div>
    <div class="section-title">Estadías activas</div>
    <div class="table-wrap"><table class="table" style="min-width:900px"><thead><tr><th>Huésped</th><th>Habitación</th><th>Entrada</th><th class="num">Noches</th><th>Servicios</th><th class="num">Cuenta actual</th><th>Factura</th><th>Acciones</th></tr></thead>
    <tbody>${activeRows || '<tr><td colspan="8" class="empty">No hay estadías activas</td></tr>'}</tbody></table></div>
    <div class="section-title">Historial de estadías finalizadas</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Huésped</th><th>Habitación</th><th>Entrada</th><th>Salida</th><th class="num">Total facturado</th><th></th></tr></thead>
    <tbody>${doneRows || '<tr><td colspan="6" class="empty">Aún no hay estadías finalizadas</td></tr>'}</tbody></table></div>`;
}

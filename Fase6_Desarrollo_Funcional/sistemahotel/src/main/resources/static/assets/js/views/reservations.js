/* Vista: Reservas */
import { esc, fmtDate, optionsHTML } from '../utils.js';
import { RES_LABEL, RES_CLASS } from '../constants.js';
import { state, ui, badge } from '../state.js';
import { btn } from '../actions.js';

export function viewReservations() {
  const f = ui.resFilter;
  const list = state.reservations.filter(r => f === 'Todas' || r.status === f);
  const rows = list.map(r => {
    const acts = r.status === 'PENDING'
      ? btn('stay.checkin', 'Check-in', r.reservationCode, 'btn-success', 'key') + btn('res.cancel', 'Cancelar', r.reservationCode, 'btn-danger-ghost', 'x') : '';
    return `<tr><td><strong>${esc(r.reservationCode)}</strong></td><td>${esc(r.guestName)}</td><td>Hab. ${esc(r.roomNumber)}</td>
      <td>${fmtDate(r.checkInDate)}</td><td>${fmtDate(r.checkOutDate)}</td><td class="num">${r.stayDays}</td><td>${badge(RES_LABEL[r.status], RES_CLASS[r.status])}</td>
      <td><div class="row-actions">${acts}</div></td></tr>`;
  }).join('');
  return `<div class="view-head"><h3>Reservas</h3><div class="toolbar">
    <select id="resFilter" aria-label="Filtrar por estado">${optionsHTML([['Todas', 'Todos los estados'], ...Object.entries(RES_LABEL)], f)}</select>
    ${btn('res.new', 'Nueva reserva', null, 'btn-primary', 'plus')}</div></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Código</th><th>Huésped</th><th>Habitación</th><th>Entrada</th><th>Salida</th><th class="num">Noches</th><th>Estado</th><th>Acciones</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8" class="empty">No hay reservas para este filtro</td></tr>'}</tbody></table></div>`;
}

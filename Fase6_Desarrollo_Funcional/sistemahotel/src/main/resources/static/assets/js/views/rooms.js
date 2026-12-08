/* Vista: Habitaciones */
import { esc, fmtCOP } from '../utils.js';
import { TYPE_LABEL, ROOM_LABEL, ROOM_CLASS } from '../constants.js';
import { state, byNumber, badge } from '../state.js';
import { btn } from '../actions.js';

export function viewRooms() {
  const rows = state.rooms.slice().sort(byNumber).map(r => `<tr>
    <td><strong>${esc(r.roomNumber)}</strong></td><td>${esc(TYPE_LABEL[r.type])}</td><td class="num">${r.capacity}</td><td class="num">${fmtCOP(r.pricePerNight)}</td>
    <td class="num">${Number(r.extraServiceFee) ? fmtCOP(r.extraServiceFee) : '—'}</td>
    <td>${badge(ROOM_LABEL[r.status], ROOM_CLASS[r.status])}</td>
    <td><div class="row-actions">${btn('room.edit', 'Editar', r.roomNumber, 'btn-ghost', 'edit')}${r.status === 'MAINTENANCE' ? btn('room.clean', 'Marcar disponible', r.roomNumber, 'btn-success', 'refresh') : ''}${btn('room.delete', 'Eliminar', r.roomNumber, 'btn-danger-ghost', 'trash')}</div></td></tr>`).join('');
  return `<div class="view-head"><h3>Habitaciones</h3>${btn('room.new', 'Nueva habitación', null, 'btn-primary', 'plus')}</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Número</th><th>Tipo</th><th class="num">Capacidad</th><th class="num">Tarifa por noche</th><th class="num">Cargo extra</th><th>Estado</th><th>Acciones</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7" class="empty">No hay habitaciones registradas</td></tr>'}</tbody></table></div>`;
}

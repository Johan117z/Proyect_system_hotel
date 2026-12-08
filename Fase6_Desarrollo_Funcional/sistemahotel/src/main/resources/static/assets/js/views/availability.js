/* Vista: Consulta de disponibilidad */
import { esc, fmtCOP, fmtDate, todayISO, addDays, diffDays, dateInput } from '../utils.js';
import { ico } from '../icons.js';
import { TYPE_LABEL, ROOM_LABEL, ROOM_CLASS } from '../constants.js';
import { state, ui, byNumber, badge, conflicts } from '../state.js';
import { btn } from '../actions.js';

export function viewAvailability() {
  const t = todayISO();
  const a = ui.avail || { entrada: t, salida: addDays(t, 1), range: null };
  let results = '<p class="muted" style="padding:22px">Ingrese un rango de fechas y presione Consultar.</p>';
  if (a.range && a.free) {
    const n = diffDays(a.range.e, a.range.s);
    const rows = state.rooms.slice().sort(byNumber).map(r => {
      // La API decide qué habitaciones están libres (RN-07, RN-13); el motivo se explica con los datos cargados.
      const free = a.free.includes(r.roomNumber), cf = conflicts(r.roomNumber, a.range.e, a.range.s);
      const motivo = free ? '' : r.status === 'MAINTENANCE' ? '<div class="small">En mantenimiento/limpieza</div>'
        : cf.length ? `<div class="small">Cruce: ${cf.map(x => `${esc(x.reservationCode)} (${fmtDate(x.checkInDate)} – ${fmtDate(x.checkOutDate)})`).join(', ')}</div>` : '';
      return `<tr><td><strong>${esc(r.roomNumber)}</strong></td><td>${esc(TYPE_LABEL[r.type])}</td><td class="num">${fmtCOP(r.pricePerNight)}</td>
        <td>${free ? badge('Disponible', 'ok') : badge('No disponible', 'bad')}${motivo}</td>
        <td>${badge(ROOM_LABEL[r.status], ROOM_CLASS[r.status])}</td><td class="num">${free ? fmtCOP(n * r.pricePerNight + Number(r.extraServiceFee)) : '—'}</td>
        <td>${free ? btn('avail.reserve', 'Reservar', r.roomNumber, 'btn-primary', 'calendar') : ''}</td></tr>`;
    }).join('');
    results = `<table class="table"><thead><tr><th>Habitación</th><th>Tipo</th><th class="num">Tarifa</th><th>Disponibilidad en el rango</th><th>Estado actual</th><th class="num">Alojamiento (${n} noche/s)</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="7" class="empty">No hay habitaciones registradas</td></tr>'}</tbody></table>`;
  }
  return `<div class="view-head"><h3>Consulta de disponibilidad</h3></div>
    <form id="availForm" class="panel" style="margin-bottom:22px" novalidate>
      <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));align-items:end">
        <label>Fecha de entrada${dateInput('entrada', a.entrada)}</label>
        <label>Fecha de salida${dateInput('salida', a.salida)}</label>
        <button class="btn btn-primary" type="submit">${ico('search', 15)} Consultar</button>
      </div></form>
    <div class="table-wrap">${results}</div>`;
}

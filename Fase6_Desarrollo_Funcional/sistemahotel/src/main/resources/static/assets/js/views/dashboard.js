/* Vista: Panel general */
import { esc, fmtCOP, fmtDate, todayISO } from '../utils.js';
import { ico } from '../icons.js';
import { TYPE_LABEL, ROOM_LABEL, ROOM_CLASS, ROLE_LABEL } from '../constants.js';
import { session, can, CAPABILITIES } from '../session.js';
import { state, byNumber, badge } from '../state.js';
import { btn } from '../actions.js';
import { stat, sumInv } from './common.js';

export function viewDashboard() {
  const total = state.rooms.length, c = s => state.rooms.filter(r => r.status === s).length;
  const occ = total ? Math.round(c('OCCUPIED') / total * 100) : 0;
  const stats = [
    stat('bed', '', 'Habitaciones', total, 'registradas'),
    stat('checkc', 'ok', 'Disponibles', c('AVAILABLE'), 'listas para huéspedes'),
    stat('door', 'bad', 'Ocupadas', c('OCCUPIED'), `${occ}% de ocupación`),
    stat('sparkle', 'warn', 'Mantenimiento/Limpieza', c('MAINTENANCE'), 'fuera de servicio'),
    stat('calendar', 'info', 'Reservas pendientes', state.reservations.filter(r => r.status === 'PENDING').length, 'esperando check-in'),
    stat('users', '', 'Huéspedes', state.guests.length, 'registrados'),
    stat('wallet', 'ok', 'Ingresos cobrados', fmtCOP(sumInv(true)), 'facturas pagadas', true),
    stat('clock', 'warn', 'Por cobrar', fmtCOP(sumInv(false)), 'facturas pendientes', true)
  ].join('');
  const tiles = state.rooms.slice().sort(byNumber).map(r => {
    const s = state.reservations.find(x => x.roomNumber === r.roomNumber && x.status === 'ACTIVE');
    const next = state.reservations.filter(x => x.roomNumber === r.roomNumber && x.status === 'PENDING').sort((a, b) => a.checkInDate.localeCompare(b.checkInDate))[0];
    let det = '<p class="muted">Sin reservas próximas</p>';
    if (s) det = `<p>${esc(s.guestName)}</p><p class="muted">Salida prevista: ${fmtDate(s.checkOutDate)}</p>`;
    else if (next) det = `<p>${esc(next.guestName)}</p><p class="muted">${fmtDate(next.checkInDate)} → ${fmtDate(next.checkOutDate)}</p>`;
    return `<article class="tile ${ROOM_CLASS[r.status]}">
      <div class="tile-top"><div><h4>${esc(r.roomNumber)}</h4><p class="muted">${esc(TYPE_LABEL[r.type])} · ${r.capacity} huésped(es)</p></div>${badge(ROOM_LABEL[r.status], ROOM_CLASS[r.status])}</div>
      <p><b>${fmtCOP(r.pricePerNight)}</b> <span class="muted">/ noche</span></p>${det}
      ${r.status === 'MAINTENANCE' ? btn('room.clean', 'Marcar disponible', r.roomNumber, 'btn-success', 'refresh') : ''}
    </article>`;
  }).join('') || '<p class="muted">No hay habitaciones registradas.</p>';
  const caps = CAPABILITIES.map(([l, p]) => can(p)
    ? `<span class="perm yes">${ico('check', 13)}<span>${l}</span></span>`
    : `<span class="perm no">${ico('lock', 13)}<span>${l}</span></span>`).join('');
  return `<div class="hello"><h3>Hola, ${esc(session.nombre.split(' ')[0])}</h3><p>Resumen del hotel al ${fmtDate(todayISO())}</p></div>
    <div class="stats">${stats}</div>
    <div class="section-title">Habitaciones en tiempo real
      <span class="legend"><span><i class="dot ok"></i>Disponible</span><span><i class="dot bad"></i>Ocupada</span><span><i class="dot warn"></i>Mantenimiento</span></span></div>
    <div class="rack">${tiles}</div>
    <div class="panel"><div class="section-title">Permisos de su rol · ${ROLE_LABEL[session.role]}</div><div class="perm-list">${caps}</div></div>`;
}

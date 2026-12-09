/* Vista: Facturación */
import { esc, fmtCOP, fmtDate, code } from '../utils.js';
import { INV_CLASS } from '../constants.js';
import { state, badge, invState } from '../state.js';
import { btn } from '../actions.js';
import { stat, sumInv } from './common.js';

export function viewInvoices() {
  const rows = state.invoices.map(i => `<tr><td><strong>${code('F', i.id)}</strong></td><td>${fmtDate(i.issueDate)}</td><td>${esc(i.guestName)}</td>
    <td>Hab. ${esc(i.roomNumber)}</td><td class="num">${i.stayDays}</td><td class="num">${fmtCOP(i.additionalServices)}</td><td class="num"><b>${fmtCOP(i.totalAmount)}</b></td><td>${badge(invState(i), INV_CLASS[invState(i)])}</td>
    <td><div class="row-actions">${btn('stay.invoice', i.paid ? 'Ver' : 'Ver / Cobrar', i.reservationCode, i.paid ? 'btn-ghost' : 'btn-success', i.paid ? 'file' : 'card')}</div></td></tr>`).join('');
  return `<div class="view-head"><h3>Facturación</h3></div>
    <div class="stats">
      ${stat('file', 'info', 'Total facturado', fmtCOP(sumInv()), '', true)}
      ${stat('checkc', 'ok', 'Cobrado', fmtCOP(sumInv(true)), '', true)}
      ${stat('clock', 'warn', 'Por cobrar', fmtCOP(sumInv(false)), '', true)}
    </div>
    <div class="table-wrap"><table class="table" style="min-width:860px"><thead><tr><th>Factura</th><th>Fecha</th><th>Huésped</th><th>Habitación</th><th class="num">Noches</th><th class="num">Servicios</th><th class="num">Total</th><th>Estado</th><th>Acciones</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="9" class="empty">Aún no se han emitido facturas. Emítalas desde Estadías.</td></tr>'}</tbody></table></div>`;
}

/* Estadías, servicios y facturación (HU-12 a HU-14). Cada operación llama a la API; las reglas de negocio las aplica el backend */
import { esc, round2, fmtCOP, fmtDate, todayISO, code, optionsHTML } from '../utils.js';
import { TYPE_LABEL, INV_CLASS, METHOD_LABEL } from '../constants.js';
import { api } from '../api.js';
import { reload, resByCode, roomByNum, invoiceOfRes, paymentOf, badge, invState } from '../state.js';
import { toast, guard } from '../ui/feedback.js';
import { openModal, confirmModal } from '../ui/modal.js';

export async function checkIn(c) {
  try {
    const r = await api('PATCH', `/reservations/${c}/check-in`);   // RN-08
    toast(`Check-in realizado: ${r.guestName} en la habitación ${r.roomNumber}`, 'success');
  } catch (e) { toast(e.details && e.details.rule ? `${e.message} (${e.details.rule})` : e.message, 'error'); }
  reload();
}
export function serviceForm(c) {
  if (invoiceOfRes(c)) return toast('La estadía ya fue facturada; no se pueden agregar más servicios', 'warn');   // RN-12
  const r = resByCode(c); if (!r) return;
  openModal({
    title: `Agregar servicio · Hab. ${r.roomNumber}`,
    body: `<div class="form-grid"><label class="span2">Descripción *<input name="description" maxlength="80" placeholder="Ej. Desayuno, Lavandería, Minibar"></label>
           <label class="span2">Valor (COP) *<input name="amount" type="number" min="0.01" step="0.01"></label></div>`,
    checks: {
      description: f => f.description.value.trim() ? '' : 'Campo obligatorio',
      amount: f => round2(f.amount.value) > 0 ? '' : 'Debe ser mayor a cero'
    },
    onSave: async f => {
      const description = f.description.value.trim(), amount = round2(f.amount.value);
      await api('POST', `/reservations/${c}/services`, { description, amount });
      toast(`Servicio agregado: ${description} (${fmtCOP(amount)})`, 'success');
      reload();
    }
  });
}
// Datos de la factura: si ya se emitió se usan los valores copiados por la API (RN-12); si no, un estimado.
export function invoiceData(r) {
  const inv = invoiceOfRes(r.reservationCode);
  const services = r.services.map(s => ({ descripcion: s.description, monto: Number(s.amount) }));
  if (inv) {
    const pay = paymentOf(inv.id);
    return { numero: code('F', inv.id), fecha: inv.issueDate, estado: invState(inv), huespedNombre: inv.guestName, documento: inv.guestDocument,
      habitacionNumero: inv.roomNumber, habitacionTipo: TYPE_LABEL[r.roomType], checkIn: r.checkInDate, dias: inv.stayDays,
      tarifa: Number(inv.nightRate), subtotal: round2(inv.stayDays * inv.nightRate), cargoExtra: Number(inv.extraServiceFee),
      servicios: services, serviciosTotal: Number(inv.additionalServices), total: Number(inv.totalAmount),
      fechaPago: pay ? pay.paidAt : null, pagoMetodo: pay ? pay.methodLabel : null };
  }
  // RN-11: con check-in se usa el precio fijado; sin ingreso, el estimado con la tarifa vigente
  const precio = r.nightRate != null ? r : roomByNum(r.roomNumber);
  const tarifa = precio ? Number(r.nightRate ?? precio.pricePerNight) : 0, cargoExtra = precio ? Number(precio.extraServiceFee) : 0;
  const subtotal = round2(r.stayDays * tarifa), serviciosTotal = Number(r.servicesTotal);
  return { numero: null, fecha: todayISO(), estado: 'Sin emitir', huespedNombre: r.guestName, documento: r.guestDocument,
    habitacionNumero: r.roomNumber, habitacionTipo: TYPE_LABEL[r.roomType], checkIn: r.checkInDate, dias: r.stayDays,
    tarifa, subtotal, cargoExtra, servicios: services, serviciosTotal, total: round2(subtotal + cargoExtra + serviciosTotal) };
}
export function invoiceHTML(d) {
  const filas = d.servicios.map(x => `<tr><td>${esc(x.descripcion)}</td><td class="num">1</td><td class="num">${fmtCOP(x.monto)}</td><td class="num">${fmtCOP(x.monto)}</td></tr>`).join('');
  return `<div class="invoice">
    <div class="inv-head">
      <div class="inv-brand"><span class="mono sm">GC</span><div><b>Gran Continental</b><br><span class="small">${d.numero ? 'Factura ' + esc(d.numero) : 'Pre-factura (sin emitir)'} · ${fmtDate(d.fecha)}</span></div></div>
      ${badge(d.estado, INV_CLASS[d.estado] || 'muted')}
    </div>
    <div class="inv-meta">
      <div><span class="muted">Huésped:</span> ${esc(d.huespedNombre)}</div><div><span class="muted">Documento:</span> ${esc(d.documento)}</div>
      <div><span class="muted">Habitación:</span> ${esc(d.habitacionNumero)} (${esc(d.habitacionTipo)})</div><div><span class="muted">Entrada:</span> ${fmtDate(d.checkIn)}</div>
    </div>
    <table class="table inv-table">
      <thead><tr><th>Concepto</th><th class="num">Cant.</th><th class="num">Valor unit.</th><th class="num">Subtotal</th></tr></thead>
      <tbody>
        <tr><td>Alojamiento</td><td class="num">${d.dias} noche(s)</td><td class="num">${fmtCOP(d.tarifa)}</td><td class="num">${fmtCOP(d.subtotal)}</td></tr>
        ${d.cargoExtra ? `<tr><td>Cargo extra de la Suite</td><td class="num">1</td><td class="num">${fmtCOP(d.cargoExtra)}</td><td class="num">${fmtCOP(d.cargoExtra)}</td></tr>` : ''}
        ${filas || '<tr><td colspan="4" class="muted">Sin servicios adicionales</td></tr>'}
      </tbody>
      <tfoot><tr><td colspan="3">Total</td><td class="num">${fmtCOP(d.total)}</td></tr></tfoot>
    </table>
    <p class="small" style="margin-top:10px">Total = (${d.dias} noche(s) × ${fmtCOP(d.tarifa)})${d.cargoExtra ? ` + cargo extra ${fmtCOP(d.cargoExtra)}` : ''} + servicios adicionales ${fmtCOP(d.serviciosTotal)}</p>
    ${d.estado === 'Pagada' ? `<p class="small">Pagada el ${fmtDate(d.fechaPago)} · Método: ${esc(d.pagoMetodo)}</p>` : ''}
  </div>`;
}
export function invoiceModal(c) {
  const r = resByCode(c); if (!r) return;
  const inv = invoiceOfRes(c);
  const pagoSel = inv && !inv.paid
    ? `<label style="display:block;margin-top:16px;font-weight:500;font-size:13px;color:var(--ink-2)">Método de pago<select name="method" style="margin-top:6px">${optionsHTML(Object.entries(METHOD_LABEL), 'CASH')}</select></label>` : '';
  const canEmit = !inv && r.status === 'ACTIVE';
  openModal({
    title: inv ? `Factura ${code('F', inv.id)}` : 'Emitir factura', wide: true, body: invoiceHTML(invoiceData(r)) + pagoSel,
    saveLabel: canEmit ? 'Emitir factura' : inv && !inv.paid ? 'Registrar pago' : null,
    cancelLabel: inv && inv.paid ? 'Cerrar' : 'Cancelar',
    onSave: async f => {
      if (!guard('invoices.issue')) return false;
      if (!inv) {
        const created = await api('POST', `/reservations/${c}/invoice`);   // RN-11, RN-12
        toast(`Factura ${code('F', created.id)} emitida por ${fmtCOP(created.totalAmount)}. Registre el pago para habilitar el check-out`, 'success');
      } else {
        const pay = await api('POST', `/invoices/${inv.id}/payment`, { method: f.method.value });   // RN-09
        toast(`Pago de ${fmtCOP(pay.amount)} registrado (${pay.methodLabel}). La cuenta quedó en cero`, 'success');
      }
      reload();
    }
  });
}
export function checkOut(c) {
  const r = resByCode(c); if (!r) return;
  confirmModal({ title: 'Confirmar check-out', message: `¿Finalizar la estadía de <b>${esc(r.guestName)}</b> en la habitación <b>${esc(r.roomNumber)}</b>? La habitación pasará a Mantenimiento/Limpieza.`, confirmLabel: 'Hacer check-out',
    onConfirm: async () => {
      await api('PATCH', `/reservations/${c}/check-out`);   // RN-09 y RN-10 en la API
      toast(`Check-out completado. Habitación ${r.roomNumber} en Mantenimiento/Limpieza`, 'success');
      reload();
    } });
}

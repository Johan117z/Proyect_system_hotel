/* Reservas (HU-09, HU-10). Cada operación llama a la API; las reglas de negocio las aplica el backend */
import { $, esc, fmtCOP, fmtDate, pickInput, pickId, dateInput, parseDate, diffDays, todayISO } from '../utils.js';
import { TYPE_LABEL } from '../constants.js';
import { api } from '../api.js';
import { state, byNumber, roomByNum, resByCode, reload } from '../state.js';
import { toast } from '../ui/feedback.js';
import { openModal, confirmModal } from '../ui/modal.js';

export function reservationForm(opts = {}) {
  if (!state.guests.length) return toast('Registre al menos un huésped antes de crear una reserva', 'warn');
  if (!state.rooms.length) return toast('Registre al menos una habitación antes de crear una reserva', 'warn');
  const gItems = state.guests.map(g => [g.document, `${g.fullName} — ${g.document}`]);
  // RN-13: las habitaciones en mantenimiento no se pueden reservar, así que no se ofrecen
  const hItems = state.rooms.filter(h => h.status !== 'MAINTENANCE').slice().sort(byNumber)
    .map(h => [h.roomNumber, `Hab. ${h.roomNumber} · ${TYPE_LABEL[h.type]} · ${fmtCOP(h.pricePerNight)}/noche`]);
  const body = `
    <div class="form-grid">
      <label class="span2">Huésped *${pickInput('guestDocument', gItems, opts.guestDocument)}</label>
      <label class="span2">Habitación *${pickInput('roomNumber', hItems, opts.roomNumber)}</label>
      <label>Fecha de entrada *${dateInput('checkInDate', opts.checkInDate)}</label>
      <label>Fecha de salida *${dateInput('checkOutDate', opts.checkOutDate)}</label>
    </div>
    <div class="preview" id="resPreview"></div>`;
  openModal({
    title: 'Nueva reserva', body,
    onOpen: f => {
      const upd = () => setTimeout(() => {
        const e = parseDate(f.checkInDate.value), s = parseDate(f.checkOutDate.value), rm = roomByNum(pickId(f.roomNumber, hItems)), box = $('#resPreview');
        if (!box) return;
        if (e && s && s > e && rm) { const n = diffDays(e, s); box.textContent = `${n} noche(s) · Alojamiento estimado: ${fmtCOP(n * rm.pricePerNight + Number(rm.extraServiceFee))}`; }
        else box.textContent = 'Elija habitación y fechas para ver el estimado.';
      }, 0);
      f.addEventListener('input', upd); f.addEventListener('change', upd); upd();
    },
    checks: {
      guestDocument: f => pickId(f.guestDocument, gItems) ? '' : f.guestDocument.value.trim() ? 'Elija un huésped de la lista' : 'Campo obligatorio',
      roomNumber: f => pickId(f.roomNumber, hItems) ? '' : f.roomNumber.value.trim() ? 'Elija una habitación de la lista' : 'Campo obligatorio',
      checkInDate: f => { const e = parseDate(f.checkInDate.value); return !e ? 'Elija una fecha válida' : e < todayISO() ? 'No puede ser anterior a hoy' : ''; },
      checkOutDate: f => { const e = parseDate(f.checkInDate.value), s = parseDate(f.checkOutDate.value);
        return !s ? 'Elija una fecha válida' : e && s <= e ? 'Debe ser posterior a la fecha de entrada' : ''; }
    },
    onSave: async f => {
      const created = await api('POST', '/reservations', {   // RN-05 y RN-13 en la API
        guestDocument: pickId(f.guestDocument, gItems),
        roomNumber: Number(pickId(f.roomNumber, hItems)),
        checkInDate: f.checkInDate.value,
        checkOutDate: f.checkOutDate.value
      });
      toast(`Reserva ${created.reservationCode} creada: Hab. ${created.roomNumber} del ${fmtDate(created.checkInDate)} al ${fmtDate(created.checkOutDate)}`, 'success');
      reload();
    }
  });
}
export function reservationCancel(c) {
  const r = resByCode(c); if (!r) return;
  confirmModal({ title: 'Cancelar reserva', message: `¿Cancelar la reserva <b>${esc(c)}</b> de ${esc(r.guestName)}? Las fechas se liberarán de inmediato.`, confirmLabel: 'Cancelar reserva', danger: true,
    onConfirm: async () => { await api('PATCH', `/reservations/${c}/cancel`); toast(`Reserva ${c} cancelada. Fechas liberadas.`, 'success'); reload(); } });   // RN-06
}

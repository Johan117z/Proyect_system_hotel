/* Habitaciones (HU-01 a HU-04). Cada operación llama a la API; las reglas de negocio las aplica el backend */
import { esc, optionsHTML, round2 } from '../utils.js';
import { ico } from '../icons.js';
import { TYPE_LABEL, ROOM_LABEL } from '../constants.js';
import { can } from '../session.js';
import { api } from '../api.js';
import { roomByNum, reload } from '../state.js';
import { toast, guard } from '../ui/feedback.js';
import { openModal, confirmModal } from '../ui/modal.js';

export function roomForm(num) {
  const r = num ? roomByNum(num) : null;
  const canTarifa = can('rooms.tarifa');
  const estadoEnabled = !!r && can('rooms.estado') && r.status !== 'OCCUPIED';
  const statusItems = r && r.status === 'OCCUPIED'
    ? [['OCCUPIED', ROOM_LABEL.OCCUPIED]]
    : [['AVAILABLE', ROOM_LABEL.AVAILABLE], ['MAINTENANCE', ROOM_LABEL.MAINTENANCE]];   // RN-15
  const body = `
    <div class="form-grid">
      <label>Número de habitación *<input name="roomNumber" inputmode="numeric" maxlength="5" value="${esc(r ? r.roomNumber : '')}" ${r ? 'readonly' : ''}></label>
      <label>Tipo *<select name="type">${optionsHTML(Object.entries(TYPE_LABEL), r ? r.type : 'SINGLE')}</select></label>
      <label>Capacidad (huéspedes) *<input name="capacity" type="number" min="1" max="255" step="1" value="${r ? r.capacity : ''}"></label>
      <label>Cargo extra por estadía (solo Suite)<input name="extraServiceFee" type="number" min="0" step="0.01" value="${r ? Number(r.extraServiceFee) : 0}"></label>
      <label>Tarifa por noche (COP) *
        <input name="pricePerNight" type="number" min="1" step="0.01" value="${r ? Number(r.pricePerNight) : ''}" ${canTarifa ? '' : 'readonly'}>
        ${canTarifa ? '' : `<small class="hint">${ico('lock', 12)} Solo el Administrador puede modificar la tarifa.</small>`}
      </label>
      ${r ? `<label>Estado
        <select name="status" ${estadoEnabled ? '' : 'disabled'}>${optionsHTML(statusItems, r.status)}</select>
        ${!estadoEnabled ? `<small class="hint">${r.status === 'OCCUPIED' ? 'Ocupada: se libera con el check-out.' : ico('lock', 12) + ' Solo el Administrador puede cambiar el estado manualmente.'}</small>` : ''}
      </label>` : ''}
    </div>`;
  openModal({
    title: r ? `Editar habitación ${r.roomNumber}` : 'Nueva habitación', body,
    checks: {
      roomNumber: f => { const n = f.roomNumber.value.trim();
        return !n ? 'Campo obligatorio' : !/^\d{1,5}$/.test(n) || +n < 1 || +n > 65535 ? 'Debe estar entre 1 y 65535' : ''; },
      capacity: f => { const c = Number(f.capacity.value); return Number.isInteger(c) && c >= 1 && c <= 255 ? '' : 'Debe estar entre 1 y 255 huéspedes'; },
      pricePerNight: f => Number(f.pricePerNight.value) > 0 ? '' : 'Debe ser un valor mayor a cero',
      extraServiceFee: f => Number(f.extraServiceFee.value || 0) < 0 ? 'No puede ser negativo'
        : f.type.value !== 'SUITE' && Number(f.extraServiceFee.value || 0) > 0 ? 'Solo las Suite tienen cargo extra' : ''
    },
    onSave: async f => {
      const type = f.type.value, capacity = Number(f.capacity.value), pricePerNight = round2(f.pricePerNight.value);
      const extraServiceFee = type === 'SUITE' ? round2(f.extraServiceFee.value || 0) : 0;
      if (!r) {
        const created = await api('POST', '/rooms', { roomNumber: Number(f.roomNumber.value), type, capacity, pricePerNight, extraServiceFee });
        toast(`Habitación ${created.roomNumber} creada con estado Disponible`, 'success');
        return reload();
      }
      const n = r.roomNumber;
      const typeChanged = type !== r.type || capacity !== r.capacity || extraServiceFee !== Number(r.extraServiceFee);
      const priceChanged = pricePerNight !== Number(r.pricePerNight);
      const status = f.status ? f.status.value : r.status;
      if (priceChanged && !guard('rooms.tarifa')) return false;
      if (status !== r.status && !guard('rooms.estado')) return false;
      try {
        if (typeChanged) await api('PUT', `/rooms/${n}/type`, { type, capacity, pricePerNight, extraServiceFee });   // RN-14
        else if (priceChanged) await api('PATCH', `/rooms/${n}/rate`, { pricePerNight });
        if (status !== r.status) await api('PATCH', `/rooms/${n}/status`, { status });                               // RN-15
      } finally {
        reload();
      }
      toast(`Habitación ${n} actualizada`, 'success');
    }
  });
}
export function roomDelete(num) {
  const r = roomByNum(num); if (!r) return;
  confirmModal({ title: 'Eliminar habitación', message: `¿Dar de baja la habitación <b>${esc(r.roomNumber)}</b>? Su historial de reservas se conserva.`, confirmLabel: 'Eliminar', danger: true,
    onConfirm: async () => { await api('DELETE', `/rooms/${r.roomNumber}`); toast(`Habitación ${r.roomNumber} dada de baja`, 'success'); reload(); } });   // RN-02 en la API
}
export async function roomClean(num) {
  try {
    await api('PATCH', `/rooms/${num}/status`, { status: 'AVAILABLE' });
    toast(`Habitación ${num} lista: ahora está Disponible`, 'success');
  } catch (e) { toast(e.message, 'error'); }
  reload();
}

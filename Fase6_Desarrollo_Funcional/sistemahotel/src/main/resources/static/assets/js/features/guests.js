/* Huéspedes (HU-05 a HU-08). Cada operación llama a la API; las reglas de negocio las aplica el backend */
import { esc } from '../utils.js';
import { api } from '../api.js';
import { guestByDoc, ui, reload } from '../state.js';
import { toast } from '../ui/feedback.js';
import { openModal, confirmModal } from '../ui/modal.js';

export function guestForm(doc) {
  const g = doc ? guestByDoc(doc) : null;
  const body = `
    <div class="form-grid">
      <label class="span2">Nombre completo *<input name="fullName" maxlength="60" value="${esc(g ? g.fullName : '')}"></label>
      <label>Documento de identidad *<input name="document" inputmode="numeric" maxlength="10" value="${esc(g ? g.document : '')}" ${g ? 'readonly' : ''}></label>
      <label>Teléfono *<input name="phone" inputmode="numeric" maxlength="10" value="${esc(g ? g.phone : '')}"></label>
      <label class="span2">Correo electrónico *<input name="email" type="email" maxlength="80" value="${esc(g ? g.email : '')}"></label>
    </div>`;
  openModal({
    title: g ? 'Editar huésped' : 'Registrar huésped', body,
    // Mismas reglas que GuestRequestDTO y la tabla guests: documento 6-10 dígitos, celular 10 dígitos.
    checks: {
      fullName: f => !f.fullName.value.trim() ? 'Campo obligatorio' : f.fullName.value.trim().length > 60 ? 'Máximo 60 caracteres' : '',
      document: f => { const v = f.document.value.trim(); return !v ? 'Campo obligatorio' : /^\d{6,10}$/.test(v) ? '' : 'Debe tener entre 6 y 10 dígitos'; },
      phone: f => { const v = f.phone.value.trim(); return !v ? 'Campo obligatorio' : /^\d{10}$/.test(v) ? '' : 'Debe tener 10 dígitos'; },
      email: f => { const v = f.email.value.trim(); return !v ? 'Campo obligatorio' : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'El correo electrónico no es válido'; }
    },
    onSave: async f => {
      const d = { fullName: f.fullName.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim() };
      if (g) {
        await api('PUT', `/guests/${g.document}`, d);
        toast('Huésped actualizado', 'success');
      } else {
        await api('POST', '/guests', { document: f.document.value.trim(), ...d });   // RN-03 en la API
        toast(`Huésped ${d.fullName} registrado`, 'success');
      }
      ui.guestResults = null; ui.guestQuery = '';
      reload();
    }
  });
}
export function guestDelete(doc) {
  const g = guestByDoc(doc); if (!g) return;
  confirmModal({ title: 'Eliminar huésped', message: `¿Dar de baja a <b>${esc(g.fullName)}</b>? Su historial de reservas y facturas se conserva.`, confirmLabel: 'Eliminar', danger: true,
    onConfirm: async () => { await api('DELETE', `/guests/${g.document}`); toast('Huésped dado de baja', 'success'); ui.guestResults = null; reload(); } });   // RN-04 en la API
}

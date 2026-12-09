/* Vista: Huéspedes */
import { esc } from '../utils.js';
import { state, ui } from '../state.js';
import { btn } from '../actions.js';

export function guestRows() {
  const list = ui.guestResults || state.guests;
  return list.map(g => `<tr><td><strong>${esc(g.fullName)}</strong></td><td>${esc(g.document)}</td><td>${esc(g.phone)}</td><td>${esc(g.email)}</td>
    <td><div class="row-actions">${btn('guest.edit', 'Editar', g.document, 'btn-ghost', 'edit')}${btn('guest.delete', 'Eliminar', g.document, 'btn-danger-ghost', 'trash')}</div></td></tr>`).join('')
    || `<tr><td colspan="5" class="empty">${ui.guestQuery.trim() ? 'Sin resultados para la búsqueda' : 'No hay huéspedes registrados'}</td></tr>`;
}
export function viewGuests() {
  return `<div class="view-head"><h3>Huéspedes <span class="small" id="guestCount"></span></h3>
    <div class="toolbar"><input id="guestSearch" type="search" placeholder="Buscar por nombre, apellido o documento" value="${esc(ui.guestQuery)}" autocomplete="off">${btn('guest.new', 'Registrar huésped', null, 'btn-primary', 'plus')}</div></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Nombre</th><th>Documento</th><th>Teléfono</th><th>Correo</th><th>Acciones</th></tr></thead>
    <tbody id="guestRows">${guestRows()}</tbody></table></div>`;
}

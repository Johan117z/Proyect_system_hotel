'use strict';

/* =====================================================================
   5. LÓGICA DE NEGOCIO
   ===================================================================== */
// RN-05/06: una reserva (Activa o En curso) bloquea el rango [entrada, salida). El día de salida queda libre.
function conflicts(roomId, start, end, ignoreId) {
  return state.reservations.filter(r => r.habitacionId === roomId && r.id !== ignoreId &&
    (r.estado === 'Activa' || r.estado === 'En curso') && start < r.salida && end > r.entrada);
}
// RN-11: Total = (noches reservadas × tarifa por noche) + cargo extra de la Suite + servicios adicionales.
// Igual que Invoice en Java: las noches son las de la reserva (entrada → salida).
function calc(s) {
  const rv = res(s.reservaId);
  const dias = rv ? Math.max(1, diffDays(rv.entrada, rv.salida)) : 1;
  const subtotal = round2(dias * s.tarifa);
  const cargoExtra = round2(s.cargoExtra || 0);
  const servicios = s.servicios.map(x => ({ descripcion: x.descripcion, monto: x.monto }));
  const serviciosTotal = round2(servicios.reduce((a, x) => a + x.monto, 0));
  return { dias, tarifa: s.tarifa, subtotal, cargoExtra, servicios, serviciosTotal, total: round2(subtotal + cargoExtra + serviciosTotal) };
}

/* ----- Habitaciones ----- */
function roomForm(id) {
  const r = id ? room(id) : null;
  if (id && isRetired(r)) return;
  const hasStay = !!r && state.stays.some(s => s.habitacionId === id && s.estado === 'Activa');
  const canTarifa = can('rooms.tarifa');
  const occupied = !!r && (hasStay || r.estado === 'Ocupada');
  const estadoEnabled = !!r && can('rooms.estado') && !occupied;
  // RN-15: "Ocupada" solo lo asigna el check-in; a mano solo Disponible <-> Mantenimiento/Limpieza
  const estadoOptions = occupied ? ESTADOS : ESTADOS.filter(e => e !== 'Ocupada');
  const body = `
    <div class="form-grid">
      <label>Número de habitación *<input name="numero" inputmode="numeric" maxlength="5" required value="${esc(r ? r.numero : '')}" ${r ? 'readonly' : ''}></label>
      <label>Tipo *<select name="tipo">${optionsHTML(TIPOS.map(t => [t, t]), r ? r.tipo : 'Sencilla')}</select></label>
      <label>Capacidad (huéspedes) *<input name="capacidad" type="number" min="1" max="255" step="1" required value="${r ? r.capacidad : ''}"></label>
      <label>Cargo extra por estadía (solo Suite)<input name="cargoExtra" type="number" min="0" step="0.01" value="${r ? r.cargoExtra || 0 : 0}" ${!r || canTarifa ? '' : 'readonly'}>
        ${!r || canTarifa ? '' : `<small class="hint">${ico('lock', 12)} Solo el Administrador puede modificar el cargo extra.</small>`}
      </label>
      <label>Tarifa por noche (COP) *
        <input name="tarifa" type="number" min="1" step="0.01" required value="${r ? r.tarifa : ''}" ${canTarifa ? '' : 'readonly'}>
        ${canTarifa ? '' : `<small class="hint">${ico('lock', 12)} Solo el Administrador puede modificar la tarifa.</small>`}
      </label>
      <label>Estado ${r ? '' : '(inicial)'}
        <select name="estado" ${estadoEnabled ? '' : 'disabled'}>${optionsHTML(estadoOptions.map(e => [e, ROOM_LABEL[e]]), r ? r.estado : 'Disponible')}</select>
        ${r && !estadoEnabled ? `<small class="hint">${occupied ? 'Está ocupada; se libera con el check-out.' : ico('lock', 12) + ' Solo el Administrador puede cambiar el estado manualmente.'}</small>` : ''}
      </label>
    </div>`;
  openModal({
    title: r ? `Editar habitación ${r.numero}` : 'Nueva habitación', body,
    checks: {
      numero: f => { const n = f.numero.value.trim();
        return !n ? 'Campo obligatorio' : !/^\d{1,5}$/.test(n) || +n < 1 || +n > 65535 ? 'Debe estar entre 1 y 65535'
          : state.rooms.some(x => x.id !== id && +x.numero === +n) ? 'Ya se encuentra registrado' : ''; },
      capacidad: f => { const c = Number(f.capacidad.value); return Number.isInteger(c) && c >= 1 && c <= 255 ? '' : 'Debe estar entre 1 y 255 huéspedes'; },
      tarifa: f => round2(f.tarifa.value) > 0 ? overMax(f.tarifa.value) : 'Debe ser un valor mayor a cero',
      cargoExtra: f => f.tipo.value !== 'Suite' ? '' : Number(f.cargoExtra.value || 0) < 0 ? 'No puede ser negativo' : overMax(f.cargoExtra.value)
    },
    onSave: f => {
      const numero = r ? r.numero : f.numero.value.trim(), tipo = f.tipo.value, tarifa = round2(f.tarifa.value);
      const capacidad = Number(f.capacidad.value), cargoExtra = tipo === 'Suite' ? round2(f.cargoExtra.value || 0) : 0;
      if (r) {
        if (tarifa !== r.tarifa && !guard('rooms.tarifa')) return false;
        const estado = f.estado.value;
        if (estado !== r.estado && !guard('rooms.estado')) return false;
        if (estado !== r.estado && (occupied || estado === 'Ocupada')) return fail('El estado Ocupada solo se asigna con el check-in y se libera con el check-out');
        // El cargo extra es parte del precio: mismo permiso que la tarifa (incluye perderlo al cambiar de tipo)
        if (cargoExtra !== (r.cargoExtra || 0) && !guard('rooms.tarifa')) return false;
        // RN-14: el tipo solo cambia si la habitación no tiene reservas pendientes o activas
        const vivas = state.reservations.some(x => x.habitacionId === id && (x.estado === 'Activa' || x.estado === 'En curso'));
        if (tipo !== r.tipo && vivas) return fail('No se puede cambiar el tipo: la habitación tiene reservas pendientes o activas');
        Object.assign(r, { numero, tipo, capacidad, tarifa, cargoExtra, estado });
        toast(`Habitación ${numero} actualizada`, 'success');
      } else {
        state.rooms.push({ id: nextId('room'), numero, tipo, capacidad, tarifa, cargoExtra, estado: 'Disponible' });
        toast(`Habitación ${numero} creada con estado Disponible`, 'success');
      }
      commit();
    }
  });
}
function roomDelete(id) {
  const r = room(id); if (isRetired(r)) return;
  if (r.estado === 'Ocupada') return toast(`No se puede eliminar la habitación ${r.numero}: está Ocupada`, 'error');
  const vivas = state.reservations.filter(x => x.habitacionId === id && (x.estado === 'Activa' || x.estado === 'En curso'));
  if (vivas.length) return toast(`No se puede eliminar la habitación ${r.numero}: tiene ${vivas.length} reserva(s) activa(s) o futura(s) asociada(s)`, 'error');
  confirmModal({ title: 'Eliminar habitación', message: `¿Eliminar la habitación <b>${esc(r.numero)}</b> del inventario? Su historial se conserva y el número no se podrá volver a registrar.`, confirmLabel: 'Eliminar', danger: true,
    onConfirm: () => { r.activo = false; commit(); toast(`Habitación ${r.numero} eliminada`, 'success'); } });
}
function roomClean(id) {
  const r = room(id); if (isRetired(r)) return;
  if (r.estado !== 'Mantenimiento') return toast('Solo se pueden habilitar habitaciones en Mantenimiento/Limpieza', 'warn');
  r.estado = 'Disponible'; commit(); toast(`Habitación ${r.numero} lista: ahora está Disponible`, 'success');
}

/* ----- Huéspedes ----- */
function guestForm(id) {
  const g = id ? guest(id) : null;
  if (id && isRetired(g)) return;
  const body = `
    <div class="form-grid">
      <label>Nombres *<input name="nombre" maxlength="60" value="${esc(g ? g.nombre : '')}"></label>
      <label>Apellidos *<input name="apellido" maxlength="60" value="${esc(g ? g.apellido : '')}"></label>
      <label>Documento de identidad *<input name="documento" inputmode="numeric" maxlength="10" value="${esc(g ? g.documento : '')}" ${g ? 'readonly' : ''}></label>
      <label>Teléfono *<input name="telefono" inputmode="numeric" maxlength="10" value="${esc(g ? g.telefono : '')}"></label>
      <label class="span2">Correo electrónico *<input name="email" type="email" maxlength="80" value="${esc(g ? g.email : '')}"></label>
    </div>`;
  openModal({
    title: g ? 'Editar huésped' : 'Registrar huésped', body,
    // Mismas reglas que Person (Java) y la tabla guests: documento 6-10 dígitos, celular 10 dígitos,
    // nombre completo (nombres + apellidos) hasta 60 caracteres, correo obligatorio hasta 80.
    checks: {
      nombre: f => f.nombre.value.trim() ? '' : 'Campo obligatorio',
      apellido: f => !f.apellido.value.trim() ? 'Campo obligatorio'
        : `${f.nombre.value.trim()} ${f.apellido.value.trim()}`.length > 60 ? 'El nombre completo admite máximo 60 caracteres' : '',
      documento: f => { const v = f.documento.value.trim();
        return !v ? 'Campo obligatorio' : !/^\d{6,10}$/.test(v) ? 'Debe tener entre 6 y 10 dígitos'
          : state.guests.some(x => x.id !== id && x.documento === v) ? 'El huésped ya existe en el sistema' : ''; },
      telefono: f => { const v = f.telefono.value.trim(); return !v ? 'Campo obligatorio' : /^\d{10}$/.test(v) ? '' : 'Debe tener 10 dígitos'; },
      email: f => { const v = f.email.value.trim(); return !v ? 'Campo obligatorio' : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'El correo electrónico no es válido'; }
    },
    onSave: f => {
      const d = { nombre: f.nombre.value.trim(), apellido: f.apellido.value.trim(), documento: f.documento.value.trim(), telefono: f.telefono.value.trim(), email: f.email.value.trim() };
      if (g) { Object.assign(g, d); toast('Huésped actualizado', 'success'); }
      else { state.guests.push({ id: nextId('guest'), ...d }); toast(`Huésped ${d.nombre} ${d.apellido} registrado`, 'success'); }
      commit();
    }
  });
}
function guestDelete(id) {
  const g = guest(id); if (isRetired(g)) return;
  const razones = [];
  if (state.stays.some(s => s.huespedId === id && s.estado === 'Activa')) razones.push('tiene un hospedaje activo');
  if (state.reservations.some(r => r.huespedId === id && (r.estado === 'Activa' || r.estado === 'En curso'))) razones.push('tiene una reserva vigente');
  if (state.invoices.some(i => i.huespedId === id && i.estado === 'Pendiente')) razones.push('tiene facturas sin saldar');
  if (razones.length) return toast(`No se puede eliminar a ${g.nombre} ${g.apellido}: ${razones.join(', ')}`, 'error');
  confirmModal({ title: 'Eliminar huésped', message: `¿Eliminar a <b>${esc(g.nombre + ' ' + g.apellido)}</b> del sistema?`, confirmLabel: 'Eliminar', danger: true,
    onConfirm: () => { g.activo = false; commit(); toast('Huésped eliminado', 'success'); } });
}

/* ----- Reservas ----- */
function reservationForm(opts = {}) {
  const r = opts.id ? res(opts.id) : null;
  if (!activeGuests().length) return toast('Registre al menos un huésped antes de crear una reserva', 'warn');
  if (!activeRooms().length) return toast('Registre al menos una habitación antes de crear una reserva', 'warn');
  const gSel = r ? r.huespedId : opts.huespedId, hSel = r ? r.habitacionId : opts.habitacionId;
  const gItems = activeGuests().map(g => [g.id, `${g.nombre} ${g.apellido} — ${g.documento}`]);
  // RN-13: las habitaciones en mantenimiento no se pueden reservar, así que no se ofrecen
  const hItems = activeRooms().filter(h => h.estado !== 'Mantenimiento' || h.id === hSel).map(h => [h.id, `Hab. ${h.numero} · ${h.tipo} · ${fmtCOP(h.tarifa)}/noche`]);
  const body = `
    <div class="form-grid">
      <label class="span2">Huésped *${pickInput('huesped', gItems, gSel)}</label>
      <label class="span2">Habitación *${pickInput('habitacion', hItems, hSel)}</label>
      <label>Fecha de entrada *${dateInput('entrada', r ? r.entrada : opts.entrada)}</label>
      <label>Fecha de salida *${dateInput('salida', r ? r.salida : opts.salida)}</label>
    </div>
    <div class="preview" id="resPreview"></div>`;
  openModal({
    title: r ? `Editar reserva ${resCode(r)}` : 'Nueva reserva', body,
    onOpen: f => {
      const upd = () => setTimeout(() => {
        const e = parseDate(f.entrada.value), s = parseDate(f.salida.value), rm = room(pickId(f.habitacion, hItems)), box = $('#resPreview');
        if (!box) return;
        if (e && s && s > e && rm) { const n = diffDays(e, s); box.textContent = `${n} noche(s) · Alojamiento estimado: ${fmtCOP(n * rm.tarifa)}`; }
        else box.textContent = 'Elija habitación y fechas para ver el estimado.';
      }, 0);
      f.addEventListener('input', upd); f.addEventListener('change', upd); upd();
    },
    checks: {
      huesped: f => pickId(f.huesped, gItems) ? '' : f.huesped.value.trim() ? 'Elija un huésped de la lista' : 'Campo obligatorio',
      habitacion: f => { const id = pickId(f.habitacion, hItems);
        return !id ? (f.habitacion.value.trim() ? 'Elija una habitación de la lista' : 'Campo obligatorio')
          : room(id).estado === 'Mantenimiento' ? `La habitación ${roomNum(id)} está en mantenimiento` : ''; },   // RN-13
      entrada: f => { const e = parseDate(f.entrada.value); return !e ? 'Elija una fecha válida' : e < todayISO() ? 'No puede ser anterior a hoy' : e > maxEntryDate() ? `No puede superar ${MAX_YEARS_AHEAD} años desde hoy` : ''; },
      salida: f => { const e = parseDate(f.entrada.value), s = parseDate(f.salida.value);
        return !s ? 'Elija una fecha válida' : e && s <= e ? 'Debe ser posterior a la fecha de entrada' : e && diffDays(e, s) > MAX_STAY_NIGHTS ? `Máximo ${MAX_STAY_NIGHTS} noches` : ''; }
    },
    onSave: f => {
      const gid = pickId(f.huesped, gItems), rid = pickId(f.habitacion, hItems);
      const e = parseDate(f.entrada.value), s = parseDate(f.salida.value);
      if (conflicts(rid, e, s, r && r.id).length) return fail('La habitación no está disponible en el rango de fechas seleccionado');
      if (r) {
        Object.assign(r, { huespedId: gid, habitacionId: rid, entrada: e, salida: s });
        toast(`Reserva ${resCode(r)} actualizada`, 'success');
      } else {
        const nueva = { id: nextId('res'), habitacionId: rid, huespedId: gid, entrada: e, salida: s, estado: 'Activa' };
        state.reservations.push(nueva);
        toast(`Reserva ${resCode(nueva)} creada: Hab. ${roomNum(rid)} del ${fmtDate(e)} al ${fmtDate(s)}`, 'success');
      }
      commit();
    }
  });
}
function reservationCancel(id) {
  const r = res(id); if (!r) return;
  if (r.estado !== 'Activa') return toast('Solo se pueden cancelar reservas pendientes (sin check-in)', 'error');
  confirmModal({ title: 'Cancelar reserva', message: `¿Cancelar la reserva <b>${resCode(r)}</b> de ${esc(guestName(r.huespedId))}? Las fechas se liberarán de inmediato.`, confirmLabel: 'Cancelar reserva', danger: true,
    onConfirm: () => { r.estado = 'Cancelada'; commit(); toast(`Reserva ${resCode(r)} cancelada. Fechas liberadas.`, 'success'); } });
}
// Las reservas no se eliminan: se cancelan y quedan en el historial (FK RESTRICT en la BD).

/* ----- Estadías ----- */
function checkIn(resId) {
  const r = res(resId), t = todayISO();
  if (!r || r.estado !== 'Activa') return toast('El check-in solo es posible con una reserva válida (pendiente)', 'error');
  if (t < r.entrada) return toast(`Reserva aún no vigente: la entrada es el ${fmtDate(r.entrada)}`, 'error');
  if (t >= r.salida) return toast(`La reserva venció el ${fmtDate(r.salida)}. Cree una nueva reserva`, 'error');
  const h = room(r.habitacionId);
  if (!h) return toast('La habitación de la reserva ya no existe', 'error');
  if (h.estado !== 'Disponible') return toast(`La habitación ${h.numero} no está disponible para check-in (estado: ${ROOM_LABEL[h.estado]})`, 'error');
  if (diffDays(r.entrada, r.salida) * h.tarifa + (h.cargoExtra || 0) + MAX_AMOUNT > MAX_INVOICE_TOTAL) return toast('El valor del alojamiento supera el máximo que se puede facturar', 'error');
  state.stays.push({ id: nextId('stay'), reservaId: r.id, habitacionId: h.id, huespedId: r.huespedId, checkIn: t, checkOut: null, tarifa: h.tarifa, cargoExtra: h.cargoExtra || 0, servicios: [], estado: 'Activa' });
  r.estado = 'En curso'; h.estado = 'Ocupada';
  commit(); toast(`Check-in realizado: ${guestName(r.huespedId)} en la habitación ${h.numero}`, 'success');
}
function serviceForm(stayId) {
  const s = stay(stayId); if (!s || s.estado !== 'Activa') return;
  // RN-12: la factura es inmutable; después de emitirla no se agregan servicios.
  if (invoiceOfStay(stayId)) return toast('La estadía ya fue facturada; no se pueden agregar más servicios', 'warn');
  openModal({
    title: `Agregar servicio · Hab. ${roomNum(s.habitacionId)}`,
    body: `<div class="form-grid"><label class="span2">Descripción *<input name="descripcion" maxlength="80" placeholder="Ej. Desayuno, Lavandería, Minibar"></label>
           <label class="span2">Valor (COP) *<input name="monto" type="number" min="0.01" step="0.01"></label></div>`,
    checks: {
      descripcion: f => f.descripcion.value.trim() ? '' : 'Campo obligatorio',
      monto: f => round2(f.monto.value) <= 0 ? 'Debe ser mayor a cero'
        : round2(s.servicios.reduce((a, x) => a + x.monto, 0) + round2(f.monto.value)) > MAX_AMOUNT ? `Los servicios de una estadía no pueden superar ${fmtCOP(MAX_AMOUNT)}` : ''
    },
    onSave: f => {
      const descripcion = f.descripcion.value.trim(), monto = round2(f.monto.value);
      s.servicios.push({ descripcion, monto });
      commit(); toast(`Servicio agregado: ${descripcion} (${fmtCOP(monto)})`, 'success');
    }
  });
}
function invoiceHTML(d) {
  const filas = d.servicios.map(x => `<tr><td>${esc(x.descripcion)}</td><td class="num">1</td><td class="num">${fmtCOP(x.monto)}</td><td class="num">${fmtCOP(x.monto)}</td></tr>`).join('');
  return `<div class="invoice">
    <div class="inv-head">
      <div class="inv-brand"><span class="mono sm">GC</span><div><b>Gran Continental</b><br><span class="small">${d.numero ? 'Factura ' + esc(d.numero) : 'Pre-factura (sin emitir)'} · ${fmtDate(d.fecha)}</span></div></div>
      ${badge(d.estado, INV_CLASS[d.estado] || 'muted')}
    </div>
    <div class="inv-meta">
      <div><span class="muted">Huésped:</span> ${esc(d.huespedNombre)}</div><div><span class="muted">Documento:</span> ${esc(d.documento)}</div>
      <div><span class="muted">Habitación:</span> ${esc(d.habitacionNumero)} (${esc(d.habitacionTipo)})</div><div><span class="muted">Check-in:</span> ${fmtDate(d.checkIn)}</div>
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
function invoiceModal(stayId) {
  const s = stay(stayId); if (!s) return;
  const inv = invoiceOfStay(stayId);   // una factura emitida no se recalcula (RN-12)
  const g = guest(s.huespedId), r = room(s.habitacionId);
  const data = inv || Object.assign({ estado: 'Sin emitir', numero: null, fecha: todayISO(), huespedNombre: guestName(s.huespedId),
    documento: g ? g.documento : '—', habitacionNumero: r ? r.numero : '—', habitacionTipo: r ? r.tipo : '—', checkIn: s.checkIn }, calc(s));
  const pagoSel = inv && inv.estado === 'Pendiente'
    ? `<label style="display:block;margin-top:16px;font-weight:500;font-size:13px;color:var(--ink-2)">Método de pago<select name="metodo" style="margin-top:6px">${optionsHTML(['Efectivo', 'Tarjeta', 'Transferencia'].map(x => [x, x]), 'Efectivo')}</select></label>` : '';
  openModal({
    title: inv ? `Factura ${inv.numero}` : 'Emitir factura', wide: true, body: invoiceHTML(data) + pagoSel,
    saveLabel: !inv ? 'Emitir factura' : inv.estado === 'Pendiente' ? 'Registrar pago' : null,
    cancelLabel: inv && inv.estado === 'Pagada' ? 'Cerrar' : 'Cancelar',
    onSave: f => {
      if (!guard('invoices.issue')) return false;
      if (!inv) {
        const id = nextId('inv'), d = calc(s);
        state.invoices.push({ id, numero: code('F', id), estadiaId: s.id, huespedId: s.huespedId, huespedNombre: guestName(s.huespedId),
          documento: g ? g.documento : '—', habitacionNumero: r ? r.numero : '—', habitacionTipo: r ? r.tipo : '—', checkIn: s.checkIn,
          fecha: todayISO(), estado: 'Pendiente', ...d });
        commit(); toast(`Factura ${code('F', id)} emitida por ${fmtCOP(d.total)}. Registre el pago para habilitar el check-out`, 'success');
      } else {
        inv.estado = 'Pagada'; inv.pagoMetodo = f.metodo.value; inv.fechaPago = todayISO();
        commit(); toast(`Pago de ${fmtCOP(inv.total)} registrado. La cuenta quedó en cero`, 'success');
      }
    }
  });
}
// RN-12: las facturas no se anulan ni se eliminan.
function checkOut(stayId) {
  const s = stay(stayId);
  if (!s || s.estado !== 'Activa') return toast('La estadía no está activa', 'error');
  const inv = invoiceOfStay(stayId);
  if (!inv) return toast('No se puede hacer check-out: la cuenta no ha sido facturada ni saldada', 'error');
  if (inv.estado !== 'Pagada') { return toast(`No se puede hacer check-out: saldo pendiente de ${fmtCOP(inv.total)}`, 'error'); }
  confirmModal({ title: 'Confirmar check-out', message: `¿Finalizar la estadía de <b>${esc(guestName(s.huespedId))}</b> en la habitación <b>${esc(roomNum(s.habitacionId))}</b>? La habitación pasará a Mantenimiento/Limpieza.`, confirmLabel: 'Hacer check-out',
    onConfirm: () => {
      s.estado = 'Finalizada'; s.checkOut = todayISO();
      const rv = res(s.reservaId); if (rv) rv.estado = 'Finalizada';
      const h = room(s.habitacionId); if (h) h.estado = 'Mantenimiento';
      commit(); toast(`Check-out completado. Habitación ${roomNum(s.habitacionId)} en Mantenimiento/Limpieza`, 'success');
    } });
}
function resetDemo() {
  confirmModal({ title: 'Restablecer datos demo', message: 'Se perderán todos los cambios y se cargarán los datos iniciales. ¿Continuar?', confirmLabel: 'Restablecer', danger: true,
    onConfirm: () => { state = seed(); ui.avail = null; commit(); toast('Datos de demostración restablecidos', 'success'); } });
}

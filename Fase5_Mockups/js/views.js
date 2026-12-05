'use strict';

/* =====================================================================
   7. VISTAS
   ===================================================================== */
const stat = (icon, tone, label, value, sub, money) =>
  `<article class="stat"><span class="stat-ic ${tone}">${ico(icon, 21)}</span><div><p class="lbl">${label}</p><p class="val${money ? ' money' : ''}">${value}</p>${sub ? `<p class="sub">${sub}</p>` : ''}</div></article>`;

function viewDashboard() {
  const total = activeRooms().length, c = e => activeRooms().filter(r => r.estado === e).length;
  const occ = total ? Math.round(c('Ocupada') / total * 100) : 0;
  const cobrado = round2(state.invoices.filter(i => i.estado === 'Pagada').reduce((a, i) => a + i.total, 0));
  const porCobrar = round2(state.invoices.filter(i => i.estado === 'Pendiente').reduce((a, i) => a + i.total, 0));
  const stats = [
    stat('bed', '', 'Habitaciones', total, 'registradas'),
    stat('checkc', 'ok', 'Disponibles', c('Disponible'), 'listas para huéspedes'),
    stat('door', 'bad', 'Ocupadas', c('Ocupada'), `${occ}% de ocupación`),
    stat('sparkle', 'warn', 'Mantenimiento/Limpieza', c('Mantenimiento'), 'fuera de servicio'),
    stat('calendar', 'info', 'Reservas pendientes', state.reservations.filter(r => r.estado === 'Activa').length, 'esperando check-in'),
    stat('users', '', 'Huéspedes', activeGuests().length, 'registrados'),
    stat('wallet', 'ok', 'Ingresos cobrados', fmtCOP(cobrado), 'facturas pagadas', true),
    stat('clock', 'warn', 'Por cobrar', fmtCOP(porCobrar), 'facturas pendientes', true)
  ].join('');
  const tiles = activeRooms().sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true })).map(r => {
    const s = state.stays.find(x => x.habitacionId === r.id && x.estado === 'Activa');
    const next = state.reservations.filter(x => x.habitacionId === r.id && x.estado === 'Activa').sort((a, b) => a.entrada.localeCompare(b.entrada))[0];
    let det = '<p class="muted">Sin reservas próximas</p>';
    if (s) { const rv = res(s.reservaId); det = `<p>${esc(guestName(s.huespedId))}</p><p class="muted">Salida prevista: ${fmtDate(rv ? rv.salida : null)}</p>`; }
    else if (next) det = `<p>${esc(guestName(next.huespedId))}</p><p class="muted">${fmtDate(next.entrada)} → ${fmtDate(next.salida)}</p>`;
    return `<article class="tile ${ROOM_CLASS[r.estado]}">
      <div class="tile-top"><div><h4>${esc(r.numero)}</h4><p class="muted">${esc(r.tipo)} · ${r.capacidad} huésped(es)</p></div>${badge(ROOM_LABEL[r.estado], ROOM_CLASS[r.estado])}</div>
      <p><b>${fmtCOP(r.tarifa)}</b> <span class="muted">/ noche</span></p>${det}
      ${r.estado === 'Mantenimiento' ? btn('room.clean', 'Marcar disponible', r.id, 'btn-success', 'refresh') : ''}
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

function viewRooms() {
  const rows = activeRooms().sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true })).map(r => `<tr>
    <td><strong>${esc(r.numero)}</strong></td><td>${esc(r.tipo)}</td><td class="num">${r.capacidad}</td><td class="num">${fmtCOP(r.tarifa)}</td>
    <td class="num">${r.cargoExtra ? fmtCOP(r.cargoExtra) : '—'}</td>
    <td>${badge(ROOM_LABEL[r.estado], ROOM_CLASS[r.estado])}</td>
    <td><div class="row-actions">${btn('room.edit', 'Editar', r.id, 'btn-ghost', 'edit')}${r.estado === 'Mantenimiento' ? btn('room.clean', 'Marcar disponible', r.id, 'btn-success', 'refresh') : ''}${btn('room.delete', 'Eliminar', r.id, 'btn-danger-ghost', 'trash')}</div></td></tr>`).join('');
  return `<div class="view-head"><h3>Habitaciones</h3>${btn('room.new', 'Nueva habitación', null, 'btn-primary', 'plus')}</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Número</th><th>Tipo</th><th class="num">Capacidad</th><th class="num">Tarifa por noche</th><th class="num">Cargo extra</th><th>Estado</th><th>Acciones</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7" class="empty">No hay habitaciones registradas</td></tr>'}</tbody></table></div>`;
}

function guestRows() {
  const q = norm(ui.guestQuery);
  const list = activeGuests().filter(g => !q || norm(`${g.nombre} ${g.apellido} ${g.documento}`).includes(q));
  return list.map(g => `<tr><td><strong>${esc(g.nombre + ' ' + g.apellido)}</strong></td><td>${esc(g.documento)}</td><td>${esc(g.telefono || '—')}</td><td>${esc(g.email || '—')}</td>
    <td><div class="row-actions">${btn('guest.edit', 'Editar', g.id, 'btn-ghost', 'edit')}${btn('guest.delete', 'Eliminar', g.id, 'btn-danger-ghost', 'trash')}</div></td></tr>`).join('')
    || `<tr><td colspan="5" class="empty">${q ? 'Sin resultados para la búsqueda' : 'No hay huéspedes registrados'}</td></tr>`;
}
function viewGuests() {
  return `<div class="view-head"><h3>Huéspedes <span class="small" id="guestCount"></span></h3>
    <div class="toolbar"><input id="guestSearch" type="search" placeholder="Buscar por nombre, apellido o documento" value="${esc(ui.guestQuery)}" autocomplete="off">${btn('guest.new', 'Registrar huésped', null, 'btn-primary', 'plus')}</div></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Nombre</th><th>Documento</th><th>Teléfono</th><th>Correo</th><th>Acciones</th></tr></thead>
    <tbody id="guestRows">${guestRows()}</tbody></table></div>`;
}

function viewReservations() {
  const f = ui.resFilter;
  const list = state.reservations.filter(r => f === 'Todas' || r.estado === f).sort((a, b) => b.id - a.id);
  const rows = list.map(r => {
    let acts = '';
    if (r.estado === 'Activa') acts = btn('stay.checkin', 'Check-in', r.id, 'btn-success', 'key') + btn('res.cancel', 'Cancelar', r.id, 'btn-danger-ghost', 'x') + btn('res.edit', 'Editar', r.id, 'btn-ghost', 'edit');
    return `<tr><td><strong>${resCode(r)}</strong></td><td>${esc(guestName(r.huespedId))}</td><td>Hab. ${esc(roomNum(r.habitacionId))}</td>
      <td>${fmtDate(r.entrada)}</td><td>${fmtDate(r.salida)}</td><td class="num">${diffDays(r.entrada, r.salida)}</td><td>${badge(RES_LABEL[r.estado], RES_CLASS[r.estado])}</td>
      <td><div class="row-actions">${acts}</div></td></tr>`;
  }).join('');
  return `<div class="view-head"><h3>Reservas</h3><div class="toolbar">
    <select id="resFilter" aria-label="Filtrar por estado">${optionsHTML(['Todas', 'Activa', 'En curso', 'Finalizada', 'Cancelada'].map(x => [x, x === 'Todas' ? 'Todos los estados' : RES_LABEL[x]]), f)}</select>
    ${btn('res.new', 'Nueva reserva', null, 'btn-primary', 'plus')}</div></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Código</th><th>Huésped</th><th>Habitación</th><th>Entrada</th><th>Salida</th><th class="num">Noches</th><th>Estado</th><th>Acciones</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8" class="empty">No hay reservas para este filtro</td></tr>'}</tbody></table></div>`;
}

function viewAvailability() {
  const t = todayISO();
  const a = ui.avail || { entrada: t, salida: addDays(t, 1), range: { e: t, s: addDays(t, 1) } };
  let results = '<p class="muted" style="padding:22px">Ingrese un rango de fechas válido y presione Consultar.</p>';
  if (a.range) {
    const n = diffDays(a.range.e, a.range.s);
    const rows = activeRooms().sort((x, y) => x.numero.localeCompare(y.numero, 'es', { numeric: true })).map(r => {
      // RN-07: sin cruce de fechas; RN-13: una habitación en mantenimiento no se puede reservar
      const cf = conflicts(r.id, a.range.e, a.range.s), maint = r.estado === 'Mantenimiento', free = cf.length === 0 && !maint;
      const motivo = maint ? '<div class="small">En mantenimiento/limpieza</div>'
        : cf.length ? `<div class="small">Cruce: ${cf.map(c => `${resCode(c)} (${fmtDate(c.entrada)} – ${fmtDate(c.salida)})`).join(', ')}</div>` : '';
      return `<tr><td><strong>${esc(r.numero)}</strong></td><td>${esc(r.tipo)}</td><td class="num">${fmtCOP(r.tarifa)}</td>
        <td>${free ? badge('Disponible', 'ok') : badge('No disponible', 'bad')}${motivo}</td>
        <td>${badge(ROOM_LABEL[r.estado], ROOM_CLASS[r.estado])}</td><td class="num">${free ? fmtCOP(n * r.tarifa + (r.cargoExtra || 0)) : '—'}</td>
        <td>${free ? btn('avail.reserve', 'Reservar', r.id, 'btn-primary', 'calendar') : ''}</td></tr>`;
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

function viewStays() {
  const t = todayISO();
  const ready = state.reservations.filter(r => r.estado === 'Activa' && r.entrada <= t && r.salida > t);
  const active = state.stays.filter(s => s.estado === 'Activa');
  const done = state.stays.filter(s => s.estado === 'Finalizada').slice().reverse();
  const readyRows = ready.map(r => `<tr><td><strong>${resCode(r)}</strong></td><td>${esc(guestName(r.huespedId))}</td><td>Hab. ${esc(roomNum(r.habitacionId))} ${room(r.habitacionId) ? badge(ROOM_LABEL[room(r.habitacionId).estado], ROOM_CLASS[room(r.habitacionId).estado]) : ''}</td>
    <td>${fmtDate(r.entrada)} → ${fmtDate(r.salida)}</td><td>${btn('stay.checkin', 'Check-in', r.id, 'btn-success', 'key')}</td></tr>`).join('');
  const activeRows = active.map(s => {
    const inv = invoiceOfStay(s.id), c = calc(s);
    const invBtn = !inv ? btn('stay.invoice', 'Emitir factura', s.id, 'btn-ghost', 'file') : inv.estado === 'Pendiente' ? btn('stay.invoice', 'Cobrar factura', s.id, 'btn-success', 'card') : btn('stay.invoice', 'Ver factura', s.id, 'btn-ghost', 'file');
    const serv = s.servicios.length ? s.servicios.map(x => `<div class="small">${esc(x.descripcion)} · ${fmtCOP(x.monto)}</div>`).join('') : '<span class="small">Sin servicios</span>';
    return `<tr><td><strong>${esc(guestName(s.huespedId))}</strong></td><td>Hab. ${esc(roomNum(s.habitacionId))}</td><td>${fmtDate(s.checkIn)}</td><td class="num">${c.dias}</td>
      <td>${serv}</td><td class="num"><b>${fmtCOP(c.total)}</b></td><td>${inv ? badge(inv.estado, INV_CLASS[inv.estado]) : badge('Sin emitir', 'muted')}</td>
      <td><div class="row-actions">${btn('stay.service', 'Servicio', s.id, 'btn-ghost', 'plus')}${invBtn}${btn('stay.checkout', 'Check-out', s.id, 'btn-primary', 'logout')}</div></td></tr>`;
  }).join('');
  const doneRows = done.map(s => { const inv = invoiceOfStay(s.id); return `<tr><td>${esc(guestName(s.huespedId))}</td><td>Hab. ${esc(roomNum(s.habitacionId))}</td><td>${fmtDate(s.checkIn)}</td><td>${fmtDate(s.checkOut)}</td>
    <td class="num">${inv ? fmtCOP(inv.total) : '—'}</td><td>${inv ? btn('stay.invoice', 'Ver factura', s.id, 'btn-ghost', 'file') : ''}</td></tr>`; }).join('');
  return `<div class="view-head"><h3>Estadías · Check-in / Check-out</h3></div>
    <div class="section-title">Reservas listas para check-in (hoy ${fmtDate(t)})</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Reserva</th><th>Huésped</th><th>Habitación</th><th>Vigencia</th><th></th></tr></thead>
    <tbody>${readyRows || '<tr><td colspan="5" class="empty">No hay reservas vigentes pendientes de check-in</td></tr>'}</tbody></table></div>
    <div class="section-title">Estadías activas</div>
    <div class="table-wrap"><table class="table" style="min-width:900px"><thead><tr><th>Huésped</th><th>Habitación</th><th>Check-in</th><th class="num">Noches</th><th>Servicios</th><th class="num">Cuenta actual</th><th>Factura</th><th>Acciones</th></tr></thead>
    <tbody>${activeRows || '<tr><td colspan="8" class="empty">No hay estadías activas</td></tr>'}</tbody></table></div>
    <div class="section-title">Historial de estadías finalizadas</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Huésped</th><th>Habitación</th><th>Check-in</th><th>Check-out</th><th class="num">Total facturado</th><th></th></tr></thead>
    <tbody>${doneRows || '<tr><td colspan="6" class="empty">Aún no hay estadías finalizadas</td></tr>'}</tbody></table></div>`;
}

function viewInvoices() {
  const sum = est => round2(state.invoices.filter(i => !est || i.estado === est).reduce((a, i) => a + i.total, 0));
  const rows = state.invoices.slice().sort((a, b) => b.id - a.id).map(i => `<tr><td><strong>${esc(i.numero)}</strong></td><td>${fmtDate(i.fecha)}</td><td>${esc(i.huespedNombre)}</td>
    <td>Hab. ${esc(i.habitacionNumero)}</td><td class="num">${i.dias}</td><td class="num">${fmtCOP(i.serviciosTotal)}</td><td class="num"><b>${fmtCOP(i.total)}</b></td><td>${badge(i.estado, INV_CLASS[i.estado])}</td>
    <td><div class="row-actions">${btn('inv.open', i.estado === 'Pendiente' ? 'Ver / Cobrar' : 'Ver', i.id, i.estado === 'Pendiente' ? 'btn-success' : 'btn-ghost', i.estado === 'Pendiente' ? 'card' : 'file')}</div></td></tr>`).join('');
  return `<div class="view-head"><h3>Facturación</h3></div>
    <div class="stats">
      ${stat('file', 'info', 'Total facturado', fmtCOP(sum()), '', true)}
      ${stat('checkc', 'ok', 'Cobrado', fmtCOP(sum('Pagada')), '', true)}
      ${stat('clock', 'warn', 'Por cobrar', fmtCOP(sum('Pendiente')), '', true)}
    </div>
    <div class="table-wrap"><table class="table" style="min-width:860px"><thead><tr><th>Factura</th><th>Fecha</th><th>Huésped</th><th>Habitación</th><th class="num">Días</th><th class="num">Servicios</th><th class="num">Total</th><th>Estado</th><th>Acciones</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="9" class="empty">Aún no se han emitido facturas. Emítalas desde Estadías.</td></tr>'}</tbody></table></div>`;
}

const VIEWS = {
  dashboard:      { title: 'Panel general',  icon: 'grid',     render: viewDashboard },
  habitaciones:   { title: 'Habitaciones',   icon: 'bed',      render: viewRooms },
  huespedes:      { title: 'Huéspedes',      icon: 'users',    render: viewGuests },
  reservas:       { title: 'Reservas',       icon: 'calendar', render: viewReservations },
  disponibilidad: { title: 'Disponibilidad', icon: 'search',   render: viewAvailability },
  estadias:       { title: 'Estadías',       icon: 'key',      render: viewStays },
  facturacion:    { title: 'Facturación',    icon: 'file',     render: viewInvoices }
};

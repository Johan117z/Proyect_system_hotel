(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, S = GC.stays, V = GC.reservations;
const { esc, money, fmtDate, plural, round2 } = GC.util;
const { btn, menu, badge, table, field, input, select, dateInput, action } = ui;

const roomOf = (db, id) => db.rooms.find(r => r.id === id);
const stayById = id => GC.repo.db.stays.find(s => s.id === id);

/* ---------- Piezas del folio ---------- */
function figures(f) {
  const item = (label, value, tip, cls) => `<div class="figure ${cls || ''}"><span class="lbl">${label} ${ui.help(tip)}</span><strong>${money(value)}</strong></div>`;
  return `<div class="figures">
    ${item('Consumido a hoy', f.consumido, 'Noches iniciadas hasta hoy, cargo extra, servicios registrados e impuestos activos.')}
    ${item('Proyectado a la salida', f.proyectado, 'Todas las noches hasta la salida prevista, cargo extra, servicios e impuestos activos.')}
    ${item(f.saldo < 0 ? 'Saldo a favor' : 'Saldo', Math.abs(f.saldo), 'Proyectado a la salida menos pagos, abonos y anticipos registrados.', f.saldo > 0 ? 'due' : 'ok')}
  </div>`;
}

function folioLines(f, withActions) {
  const db = GC.repo.db, s = f.stay;
  const section = (title, tipo) => {
    const lines = f.lineas.filter(l => l.tipo === tipo);
    if (!lines.length) return '';
    return `<tr class="group"><th colspan="6" scope="colgroup">${title}</th></tr>` + lines.map(l => `<tr>
      <td>${fmtDate(l.fecha)}</td><td>${esc(l.concepto)}</td><td class="num">${l.cantidad}</td><td class="num">${money(l.valorUnit)}</td><td class="num">${money(l.total)}</td>
      <td>${l.factura ? `<span class="small">${esc(l.factura)}</span>` : '<span class="small">Sin facturar</span>'}${withActions && !l.factura && l.tipo === 'servicio' && s.estado === 'Activa' ? ui.btn({ act: 'stay.voidService', id: `${s.id}:${l.servicioId}`, label: 'Anular', variant: 'danger-ghost' }) : ''}</td></tr>`).join('');
  };
  const taxRows = f.impuestos.length ? f.impuestos.map(t => `<tr><td></td><td>${esc(t.nombre)} · ${t.tasa} % <span class="small">${esc(db.settings.textos.avisoImpuestos || 'validar [Citar fuente aquí]')}</span></td><td></td><td></td><td class="num">${money(t.valor)}</td><td></td></tr>`).join('')
    : `<tr><td></td><td colspan="5" class="small">Sin impuestos activos (se configuran en Tarifas y configuración; validar [Citar fuente aquí]).</td></tr>`;
  const pays = f.pagos.length ? f.pagos.map(p => `<tr><td>${fmtDate(p.fecha)}</td><td>${esc(p.tipo)} · ${esc(p.metodo)}</td><td></td><td></td><td class="num">${money(-p.monto)}</td><td></td></tr>`).join('') : '<tr><td></td><td colspan="5" class="small">Sin pagos registrados.</td></tr>';
  const voided = f.anulados.length ? `<details class="voided"><summary>${plural(f.anulados.length, 'servicio anulado', 'servicios anulados')}</summary><ul>${f.anulados.map(a => `<li><s>${esc(a.concepto)} · ${money(a.cantidad * a.valorUnit)}</s> — ${esc(a.anulado.motivo)} (${fmtDate(a.anulado.fecha)}, ${esc(a.anulado.usuario)})</li>`).join('')}</ul></details>` : '';
  return `<div class="table-wrap plain"><table class="table folio"><caption class="sr-only">Detalle de la cuenta</caption>
    <thead><tr><th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col" class="num">Cant.</th><th scope="col" class="num">Valor unitario</th><th scope="col" class="num">Valor</th><th scope="col">Factura</th></tr></thead>
    <tbody>${section('Alojamiento noche a noche', 'alojamiento')}${section('Cargo extra', 'cargo')}${section('Servicios', 'servicio')}
      <tr class="subtotal"><td></td><td colspan="3">Subtotal</td><td class="num">${money(f.subtotal)}</td><td></td></tr>
      <tr class="group"><th colspan="6" scope="colgroup">Impuestos</th></tr>${taxRows}
      <tr class="subtotal"><td></td><td colspan="3">Proyectado a la salida</td><td class="num">${money(f.proyectado)}</td><td></td></tr>
      <tr class="group"><th colspan="6" scope="colgroup">Pagos y abonos</th></tr>${pays}
      <tr class="subtotal total"><td></td><td colspan="3">${f.saldo < 0 ? 'Saldo a favor del huésped' : 'Saldo'}</td><td class="num">${money(Math.abs(f.saldo))}</td><td></td></tr>
    </tbody></table></div>${voided}`;
}

function folioModal(id) {
  const db = GC.repo.db, s = stayById(id), f = GC.folio.of(db, id), room = roomOf(db, s.habitacionId);
  const open = s.estado === 'Activa';
  const buttons = (open ? ui.btn({ act: 'stay.service', id, label: 'Agregar servicio', icon: 'plus' }) : '')
    + ui.btn({ act: 'stay.pay', id: s.reservaId, label: 'Registrar pago', icon: 'wallet', reason: f.saldo > 0 ? '' : 'La cuenta no tiene saldo pendiente' })
    + ui.btn({ act: 'stay.issue', id, label: f.facturas.length ? 'Emitir cargo complementario' : 'Emitir factura', icon: 'file', reason: f.sinFacturar.lineas.length ? '' : 'No hay cargos pendientes por facturar' });
  const invoices = db.invoices.filter(i => i.estadiaId === id);
  ui.openModal({
    title: `Cuenta · ${GC.guests.name(db, s.huespedId)} · Hab. ${room.numero}`, wide: true, saveLabel: null, cancelLabel: 'Cerrar',
    body: `${figures(f)}<div class="btn-row">${buttons}</div>${folioLines(f, true)}
      ${invoices.length ? `<h3 class="sub-title">Facturas de esta cuenta</h3><div class="btn-row">${invoices.map(i => ui.btn({ act: 'inv.open', id: i.id, label: `${i.numero} · ${GC.billing.status(db, i).estado} · ${money(i.total)}`, icon: 'file' })).join('')}</div>` : ''}`
  });
}
// Repinta el modal de la cuenta después de una operación hecha desde él
const backToFolio = id => { ui.refresh(); folioModal(id); return false; };

function serviceForm(stayId) {
  const db = GC.repo.db, s = stayById(stayId), cat = db.settings.servicios.filter(x => x.activo);
  const data = f => ({ concepto: f.concepto.value, cantidad: f.cantidad.value, valorUnit: f.valorUnit.value, fecha: f.fecha.value });
  ui.openModal({
    title: `Agregar servicio · Hab. ${roomOf(db, s.habitacionId).numero}`,
    body: `<div class="form-grid">
      <div class="span2">${field({ label: 'Servicio del catálogo', control: select('catalogo', [['', 'Otro (escribir)'], ...cat.map(c => [c.id, `${c.nombre} · ${money(c.precio)}`])], '') })}</div>
      <div class="span2">${field({ label: 'Concepto *', control: input('concepto', '', 'maxlength="80"') })}</div>
      ${field({ label: 'Cantidad *', control: input('cantidad', 1, 'type="number" min="1" max="999"') })}
      ${field({ label: 'Valor unitario (COP) *', control: input('valorUnit', '', 'type="number" min="0.01" step="0.01"') })}
      ${field({ label: 'Fecha del consumo *', control: dateInput('fecha', GC.clock.today()) })}
    </div><div class="quote" id="svcTotal" aria-live="polite"></div>
    ${GC.folio.liveInvoices(db, stayId).length ? `<div class="notice">${ui.ico('info', 16)}<span>La estadía ya tiene factura. Este servicio quedará pendiente para un cargo complementario; la factura emitida no cambia.</span></div>` : ''}`,
    saveLabel: 'Agregar',
    validate: f => S.validateService(GC.repo.db, stayId, data(f)),
    onOpen: f => {
      const total = () => { ui.$('#svcTotal').textContent = `Total del servicio: ${money(round2(Number(f.cantidad.value || 0) * Number(f.valorUnit.value || 0)))}`; };
      f.catalogo.addEventListener('change', () => { const c = cat.find(x => x.id === Number(f.catalogo.value)); if (c) { f.concepto.value = c.nombre; f.valorUnit.value = c.precio; } total(); });
      f.addEventListener('input', total); total();
    },
    onSave: f => { ui.submit(() => S.addService(stayId, data(f)), x => `Servicio agregado: ${x.concepto}`); return backToFolio(stayId); }
  });
}

function paymentForm(reservaId, title) {
  const db = GC.repo.db, max = GC.billing.outstanding(db, reservaId);
  const data = f => ({ metodo: f.metodo.value, monto: f.monto.value, fecha: f.fecha.value });
  ui.openModal({
    title: title || 'Registrar pago',
    body: `<p>Saldo de la cuenta: <b>${money(max)}</b></p><div class="form-grid">
      ${field({ label: 'Método *', control: select('metodo', [['', 'Seleccione'], ...GC.config.METODOS_PAGO.map(m => [m, m])], '') })}
      ${field({ label: 'Monto (COP) *', control: input('monto', max, 'type="number" min="0.01" step="0.01"') })}
      ${field({ label: 'Fecha *', control: dateInput('fecha', GC.clock.today()) })}</div>`,
    saveLabel: 'Registrar',
    validate: f => GC.billing.validatePayment(GC.repo.db, reservaId, data(f)),
    onSave: f => ui.submit(() => GC.billing.pay(reservaId, data(f)), 'Pago registrado')
  });
}

function checkOutModal(stayId, politica) {
  const db = GC.repo.db, s = stayById(stayId), pv = S.previewCheckOut(db, stayId, politica), f = pv.folio, room = roomOf(db, s.habitacionId);
  const radio = (v, label, hint, disabled) => `<label class="radio"><input type="radio" name="politica" value="${v}"${pv.politica === v ? ' checked' : ''}${disabled ? ' disabled' : ''}><span><b>${label}</b><small>${hint}</small></span></label>`;
  const early = pv.anticipada ? `<fieldset class="policy"><legend>Salida anticipada: la reserva termina el ${fmtDate(pv.reserva.salida)}</legend>
      ${radio('recalcular', 'Recalcular noches', 'Cobra solo las noches usadas (mínimo una).', !!pv.bloqueoRecalculo)}
      ${radio('cobrar', 'Cobrar lo reservado', `Cobra las ${plural(pv.nochesReservadas, 'noche reservada', 'noches reservadas')}.`)}
      ${pv.bloqueoRecalculo ? `<div class="notice warn">${ui.ico('alert', 16)}<span>${esc(pv.bloqueoRecalculo)}</span></div>` : ''}</fieldset>` : '';
  const late = pv.vencida ? `<div class="notice warn">${ui.ico('alert', 16)}<span>Check-out vencido desde el ${fmtDate(pv.reserva.salida)}: las noches adicionales se incluyen en la cuenta.</span></div>` : '';
  const needsInvoice = f.sinFacturar.lineas.length > 0, diff = pv.saldo;
  const methods = [['', diff > 0 && !pv.exigeSaldoCero ? 'No cobrar ahora (queda por cobrar)' : 'Seleccione'], ...GC.config.METODOS_PAGO.map(m => [m, m])];
  ui.openModal({
    title: `Check-out · ${GC.guests.name(db, s.huespedId)} · Hab. ${room.numero}`, wide: true, saveLabel: 'Confirmar check-out',
    body: `${late}${early}${figures(f)}${folioLines(f, false)}
      <h3 class="sub-title">Para cerrar la cuenta</h3>
      ${needsInvoice ? ui.check({ name: 'emitir', label: `Emitir ${f.facturas.length ? 'cargo complementario' : 'factura'} por ${money(pv.porFacturar)}`, checked: true }) : '<p class="small">Todos los cargos ya están facturados.</p>'}
      ${diff !== 0 ? ui.field({ label: diff > 0 ? `Cobrar saldo de ${money(diff)} con${pv.exigeSaldoCero ? ' *' : ''}` : `Devolver saldo a favor de ${money(-diff)} con *`, control: select('metodo', methods, '') }) : '<p class="small">La cuenta está en cero.</p>'}
      <p class="small">La habitación ${esc(room.numero)} pasará a Limpieza.</p>`,
    onOpen: form => form.querySelectorAll('[name=politica]').forEach(r => r.addEventListener('change', () => checkOutModal(stayId, r.value))),
    onSave: form => ui.submit(() => S.checkOut(stayId, { politica: pv.politica, emitir: form.emitir ? form.emitir.checked : false, metodo: form.metodo ? form.metodo.value : '' }), `Check-out completado. Habitación ${room.numero} en Limpieza`)
  });
}

action('stay.checkin', 'stays.operate', id => {
  const db = GC.repo.db, r = db.reservations.find(x => x.id === id), room = roomOf(db, r.habitacionId);
  ui.confirmModal({
    title: 'Confirmar check-in', confirmLabel: 'Hacer check-in',
    message: `<b>${esc(GC.guests.name(db, r.huespedId))}</b> ingresa a la habitación <b>${esc(room.numero)}</b> hasta el ${fmtDate(r.salida)} (${plural(r.numHuespedes, 'huésped', 'huéspedes')}).${V.isExpired(r) ? `</p><div class="notice warn">${ui.ico('alert', 16)}<span>Reserva vencida: la entrada era el ${fmtDate(r.entrada)}. Las noches reservadas desde esa fecha se incluyen en la cuenta.</span></div><p>` : ''}`,
    onConfirm: () => ui.submit(() => S.checkIn(id), `Check-in realizado en la habitación ${room.numero}`)
  });
});
action('stay.folio', null, id => folioModal(id));
action('stay.service', 'stays.operate', id => serviceForm(id));
action('stay.pay', 'billing.operate', id => paymentForm(id));
action('stay.checkout', 'stays.operate', id => checkOutModal(id));
action('stay.issue', 'billing.operate', id => {
  const db = GC.repo.db, f = GC.folio.of(db, id);
  ui.confirmModal({
    title: f.facturas.length ? 'Emitir cargo complementario' : 'Emitir factura', confirmLabel: 'Emitir',
    message: `Se facturarán ${plural(f.sinFacturar.lineas.length, 'línea', 'líneas')} por <b>${money(f.sinFacturar.total)}</b>. Una factura emitida no se puede modificar; solo anular con motivo.`,
    onConfirm: () => ui.submit(() => GC.billing.issue(id), x => `Factura ${x.numero} emitida por ${money(x.total)}`)
  });
});
action('stay.voidService', 'billing.void', key => {
  const [stayId, serviceId] = String(key).split(':').map(Number), item = stayById(stayId).servicios.find(x => x.id === serviceId);
  ui.reasonModal({ title: 'Anular servicio', message: `Se anulará <b>${esc(item.concepto)}</b> (${money(item.cantidad * item.valorUnit)}). Quedará el registro.`, confirmLabel: 'Anular servicio', onConfirm: m => { ui.submit(() => S.voidService(stayId, serviceId, m), 'Servicio anulado'); setTimeout(() => folioModal(stayId), 0); } });
});

function stayCard(db, s) {
  const f = GC.folio.of(db, s.id), room = roomOf(db, s.habitacionId), rv = db.reservations.find(r => r.id === s.reservaId), due = rv.salida < GC.clock.today();
  return `<article class="stay-card">
    <header><div><h3>${esc(GC.guests.name(db, s.huespedId))}</h3><p class="small">Hab. ${esc(room.numero)} · ${esc(room.tipo)} · ${plural(rv.numHuespedes, 'huésped', 'huéspedes')} · ${GC.reservations.code(rv)}</p></div>${badge(due ? 'Vencida' : 'En estadía')}</header>
    <p class="stay-dates">${fmtDate(s.checkIn)} <span aria-hidden="true">→</span><span class="sr-only"> hasta </span> ${fmtDate(rv.salida)} · ${plural(f.noches, 'noche', 'noches')}${due ? ' · <b>check-out vencido</b>' : ''}</p>
    ${figures(f)}
    <div class="card-actions">${btn({ act: 'stay.folio', id: s.id, label: 'Ver cuenta', icon: 'wallet', variant: 'primary' })}${btn({ act: 'stay.service', id: s.id, label: 'Servicio', icon: 'plus' })}${btn({ act: 'stay.checkout', id: s.id, label: 'Check-out', icon: 'arrowout' })}
      ${menu([{ act: 'stay.issue', id: s.id, label: f.facturas.length ? 'Emitir cargo complementario' : 'Emitir factura', icon: 'file', reason: f.sinFacturar.lineas.length ? '' : 'No hay cargos pendientes por facturar' },
        { act: 'stay.pay', id: s.reservaId, label: 'Registrar pago', icon: 'wallet', reason: f.saldo > 0 ? '' : 'La cuenta no tiene saldo pendiente' }], 'Más acciones de la estadía')}</div></article>`;
}

function render() {
  const db = GC.repo.db, t = GC.clock.today();
  const ready = db.reservations.filter(r => r.estado === 'Pendiente' && r.entrada <= t).sort((a, b) => a.entrada.localeCompare(b.entrada));
  const expired = ready.filter(V.isExpired);
  const active = S.active(db), done = db.stays.filter(s => s.estado === 'Finalizada').sort((a, b) => b.checkOut.localeCompare(a.checkOut));
  const readyRows = ready.map(r => {
    const room = roomOf(db, r.habitacionId);
    return { cells: [`<strong>${V.code(r)}</strong>${V.isExpired(r) ? ` ${badge('Vencida')}` : ''}`, esc(GC.guests.name(db, r.huespedId)), `Hab. ${esc(room.numero)} ${badge(GC.rooms.statusToday(room))}`, `${fmtDate(r.entrada)} a ${fmtDate(r.salida)}`,
      ui.rowActions(btn({ act: 'stay.checkin', id: r.id, label: 'Check-in', icon: 'arrowin', variant: 'success', reason: S.checkInBlockReason(db, r) })
        + (V.isExpired(r) ? menu([{ act: 'res.noshow', id: r.id, label: 'Marcar No-show', icon: 'ban' }, { act: 'res.cancel', id: r.id, label: 'Cancelar reserva', icon: 'x', danger: true }]) : ''))] };
  });
  const doneRows = done.map(s => {
    const f = GC.folio.of(db, s.id);
    return { cells: [`${esc(GC.guests.name(db, s.huespedId))}<div class="small">Hab. ${esc(roomOf(db, s.habitacionId).numero)}</div>`, `${fmtDate(s.checkIn)}<div class="small">a ${fmtDate(s.checkOut)}</div>`, f.noches, money(f.proyectado), money(f.saldo), ui.rowActions(btn({ act: 'stay.folio', id: s.id, label: 'Ver cuenta', icon: 'wallet' }))] };
  });
  return `${expired.length ? `<div class="notice warn" role="alert">${ui.ico('alert', 16)}<span>${plural(expired.length, 'reserva vencida espera', 'reservas vencidas esperan')} check-in o marca de No-show.</span></div>` : ''}
    <h2 class="section-title">Llegadas pendientes de check-in</h2>
    ${table({ label: 'Reservas pendientes de check-in', cols: [{ h: 'Reserva' }, { h: 'Titular' }, { h: 'Habitación' }, { h: 'Fechas' }, { h: '', actions: true }], rows: readyRows, empty: 'No hay llegadas pendientes' })}
    <h2 class="section-title">Estadías activas</h2>
    ${active.length ? `<div class="stay-grid">${active.map(s => stayCard(db, s)).join('')}</div>` : ui.empty('No hay estadías activas')}
    <h2 class="section-title">Estadías finalizadas</h2>
    ${table({ label: 'Estadías finalizadas', cols: [{ h: 'Huésped' }, { h: 'Estadía' }, { h: 'Noches', num: true }, { h: 'Total de la cuenta', num: true }, { h: 'Saldo', num: true }, { h: '', actions: true }], rows: doneRows, empty: 'Aún no hay estadías finalizadas' })}`;
}

Object.assign(ui, { folioModal, folioLines, figures, paymentForm, checkOutModal });
ui.views.estadias = { title: 'Estadías', section: 'Operación', icon: 'key', render };
})(window);

(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, V = GC.reservations;
const { esc, money, fmtDate, plural, addDays, parseDate, sum } = GC.util;
const { btn, menu, badge, table, field, input, select, dateInput, pick, picked, action } = ui;
ui.state.resFilter = 'Todas';

// Desglose de la cotización, compartido con Disponibilidad y el calendario
function quoteHTML(q) {
  const line = (a, b, strong) => `<div class="q-line${strong ? ' total' : ''}"><span>${a}</span><span class="num">${b}</span></div>`;
  return line(`Alojamiento · ${plural(q.noches, 'noche', 'noches')} × ${money(q.tarifa)}`, money(q.alojamiento))
    + (q.cargoExtra ? line(`${esc(q.cargoExtraConcepto || 'Cargo extra')} (por estadía)`, money(q.cargoExtra)) : '')
    + q.impuestos.map(t => line(`${esc(t.nombre)} · ${t.tasa} %`, money(t.valor))).join('')
    + line('Total estimado', money(q.total), true);
}

function reservationForm(opts) {
  const o = opts || {}, db = GC.repo.db, r = o.id ? db.reservations.find(x => x.id === o.id) : null;
  const guests = GC.guests.active(db), rooms = GC.rooms.active(db);
  if (!guests.length) return ui.toast('Registre al menos un huésped antes de crear una reserva', 'warn');
  if (!rooms.length) return ui.toast('Registre al menos una habitación antes de crear una reserva', 'warn');
  const gItems = guests.map(g => [g.id, `${GC.guests.fullName(g)} · ${g.documento}`]);
  const hItems = rooms.map(h => [h.id, `Hab. ${h.numero} · ${h.tipo} · capacidad ${h.capacidad} · ${money(h.tarifa)}`]);
  const today = GC.clock.today();
  const entrada = r ? r.entrada : o.entrada || today, salida = r ? r.salida : o.salida || addDays(entrada, 1);
  const body = `<div class="form-grid">
    <div class="span2">${field({ label: 'Titular de la reserva *', control: pick('huespedId', gItems, r ? r.huespedId : o.huespedId) })}</div>
    <div class="span2">${field({ label: 'Habitación *', control: pick('habitacionId', hItems, r ? r.habitacionId : o.habitacionId) })}</div>
    ${field({ label: 'Fecha de entrada *', control: dateInput('entrada', entrada) })}
    ${field({ label: 'Fecha de salida *', control: dateInput('salida', salida) })}
    ${field({ label: 'Número de huéspedes *', control: input('numHuespedes', r ? r.numHuespedes : o.huespedes || 1, `type="number" min="1" max="${db.settings.capacidad.capacidadMaxima}"`) })}
    ${field({ label: 'Acompañantes (uno por línea)', control: `<textarea name="acompanantes" rows="2">${esc(r ? r.acompanantes.join('\n') : '')}</textarea>`, hint: 'Nombre y documento de quienes acompañan al titular.' })}
    <div class="span2">${field({ label: 'Observaciones', control: `<textarea name="observaciones" rows="2" maxlength="300">${esc(r ? r.observaciones : '')}</textarea>` })}</div>
    ${r ? '' : field({ label: 'Anticipo (opcional, COP)', control: ui.moneyInput('anticipo', '') }) + field({ label: 'Método del anticipo', control: select('metodoAnticipo', [['', 'Sin anticipo'], ...GC.config.METODOS_PAGO.map(m => [m, m])], '') })}
  </div><div class="quote" id="resQuote" aria-live="polite"></div>`;
  const data = f => ({ huespedId: picked(f.huespedId, gItems), habitacionId: picked(f.habitacionId, hItems), entrada: f.entrada.value, salida: f.salida.value, numHuespedes: f.numHuespedes.value, acompanantes: f.acompanantes.value, observaciones: f.observaciones.value, anticipo: f.anticipo ? ui.amount(f.anticipo) || 0 : 0, metodoAnticipo: f.metodoAnticipo ? f.metodoAnticipo.value : '' });
  ui.openModal({
    title: r ? `Editar reserva ${V.code(r)}` : 'Nueva reserva', body, wide: true,
    validate: f => V.validate(GC.repo.db, data(f), o.id),
    onOpen: f => {
      const upd = () => {
        const d = data(f), room = db.rooms.find(x => x.id === d.habitacionId), a = parseDate(d.entrada), b = parseDate(d.salida);
        ui.$('#resQuote').innerHTML = room && a && b && b > a ? quoteHTML(V.quote(db, room, a, b)) : '<p class="muted">Elija habitación y fechas para ver el total estimado.</p>';
      };
      f.addEventListener('input', upd); f.addEventListener('change', upd); upd();
    },
    onSave: f => ui.submit(() => V.save(data(f), o.id), x => `Reserva ${V.code(x)} ${o.id ? 'actualizada' : 'creada'}`)
  });
}

function detail(id) {
  const db = GC.repo.db, r = db.reservations.find(x => x.id === id), room = db.rooms.find(x => x.id === r.habitacionId);
  const pagos = GC.folio.payments(db, id), stay = GC.billing.stayOfReservation(db, id);
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  ui.openModal({
    title: `Reserva ${V.code(r)}`, saveLabel: null, cancelLabel: 'Cerrar', wide: true,
    body: `<div class="chips">${badge(r.estado)}${V.isExpired(r) ? badge('Vencida') : ''}</div><dl class="meta">
      ${row('Titular', esc(GC.guests.name(db, r.huespedId)))}${row('Habitación', `${esc(room.numero)} · ${esc(room.tipo)}`)}
      ${row('Entrada', fmtDate(r.entrada))}${row('Salida', fmtDate(r.salida))}${row('Noches', V.nights(r))}${row('Huéspedes', r.numHuespedes)}
      ${row('Acompañantes', r.acompanantes.length ? r.acompanantes.map(esc).join('<br>') : 'Ninguno registrado')}${row('Observaciones', esc(r.observaciones) || 'Sin observaciones')}
      ${row('Total estimado', money(r.totalEstimado))}${row(stay ? 'Pagos en la cuenta' : 'Anticipo', pagos.length ? pagos.map(p => `${money(p.monto)} · ${p.metodo} · ${fmtDate(p.fecha)}`).join('<br>') : 'Sin anticipo')}
      ${r.motivoCancelacion ? row('Motivo de cancelación', esc(r.motivoCancelacion)) : ''}</dl>
      ${!V.isLive(r) && !stay && pagos.length ? '<div class="notice warn">' + ui.ico('alert', 16) + '<span>Esta reserva tiene un anticipo registrado. Defina su devolución según la política del hotel. [Citar fuente aquí]</span></div>' : ''}`
  });
}

function advanceForm(id) { ui.paymentForm(id, 'Registrar anticipo'); }

action('res.new', 'reservations.manage', () => reservationForm());
action('res.edit', 'reservations.manage', id => reservationForm({ id }));
action('res.detail', null, id => detail(id));
action('res.advance', 'billing.operate', id => advanceForm(id));
action('res.cancel', 'reservations.manage', id => { const r = GC.repo.db.reservations.find(x => x.id === id); ui.reasonModal({ title: 'Cancelar reserva', message: `Se cancelará <b>${V.code(r)}</b> de ${esc(GC.guests.name(GC.repo.db, r.huespedId))} y las fechas quedarán libres.`, confirmLabel: 'Cancelar reserva', onConfirm: m => ui.submit(() => V.cancel(id, m), 'Reserva cancelada') }); });
action('res.noshow', 'reservations.manage', id => { const r = GC.repo.db.reservations.find(x => x.id === id); ui.confirmModal({ title: 'Marcar No-show', message: `El huésped de <b>${V.code(r)}</b> no se presentó. La habitación quedará libre.`, confirmLabel: 'Marcar No-show', danger: true, onConfirm: () => ui.submit(() => V.noShow(id), 'Reserva marcada como No-show') }); });

function rowFor(db, r) {
  const items = [{ act: 'res.detail', id: r.id, label: 'Ver detalle', icon: 'eye' }];
  let primary;
  if (r.estado === 'Pendiente') {
    primary = btn({ act: 'stay.checkin', id: r.id, label: 'Check-in', icon: 'arrowin', variant: 'success', reason: GC.stays.checkInBlockReason(db, r) });
    items.push({ act: 'res.edit', id: r.id, label: 'Editar', icon: 'edit' },
      { act: 'res.advance', id: r.id, label: 'Registrar anticipo', icon: 'wallet', reason: GC.billing.outstanding(db, r.id) > 0 ? '' : 'El total estimado ya está cubierto' },
      { act: 'res.noshow', id: r.id, label: 'Marcar No-show', icon: 'ban', reason: V.noShowAllowed(r) ? '' : 'Disponible cuando pase la fecha de entrada' },
      { act: 'res.cancel', id: r.id, label: 'Cancelar reserva', icon: 'x', danger: true });
  } else if (r.estado === 'En estadía') {
    primary = btn({ act: 'stay.folio', id: GC.billing.stayOfReservation(db, r.id).id, label: 'Ver cuenta', icon: 'wallet' });
  } else primary = btn({ act: 'res.detail', id: r.id, label: 'Ver', icon: 'eye' });
  const room = db.rooms.find(x => x.id === r.habitacionId);
  return { cells: [`<strong>${esc(GC.guests.name(db, r.huespedId))}</strong><div class="small">${V.code(r)} · ${plural(r.numHuespedes, 'huésped', 'huéspedes')}</div>`, esc(room.numero), `<span class="nowrap">${fmtDate(r.entrada)}</span><div class="small nowrap">a ${fmtDate(r.salida)}</div>`, V.nights(r), money(r.totalEstimado),
    `<div class="chips">${badge(r.estado)}${V.isExpired(r) ? badge('Vencida') : ''}</div>`, ui.rowActions(primary + (r.estado === 'Pendiente' || r.estado === 'En estadía' ? menu(items, `Más acciones de ${V.code(r)}`) : ''))] };
}

function render() {
  const db = GC.repo.db, f = ui.state.resFilter;
  const list = db.reservations.filter(r => f === 'Todas' || (f === 'Vencidas' ? V.isExpired(r) : r.estado === f)).sort((a, b) => b.entrada.localeCompare(a.entrada) || b.id - a.id);
  const page = ui.paginate('reservations', list);
  return `<div class="view-head"><p class="lead">${plural(list.length, 'reserva', 'reservas')}</p><div class="toolbar">
    <select data-state="resFilter" aria-label="Filtrar reservas por estado">${ui.options([['Todas', 'Todos los estados'], ...V.STATES.map(s => [s, s]), ['Vencidas', 'Vencidas']], f)}</select>
    ${btn({ act: 'res.new', label: 'Nueva reserva', icon: 'plus', variant: 'primary', size: 'md' })}</div></div>
    ${table({ label: 'Reservas', cls: 'dense', cols: [{ h: 'Reserva' }, { h: 'Hab.' }, { h: 'Fechas' }, { h: 'Noches', num: true }, { h: 'Total estimado', num: true }, { h: 'Estado' }, { h: '', actions: true }], rows: page.items.map(r => rowFor(db, r)), empty: 'No hay reservas para este filtro' })}${page.nav}`;
}

Object.assign(ui, { reservationForm, reservationDetail: detail, quoteHTML });
ui.views.reservas = { title: 'Reservas', section: 'Operación', icon: 'calendar', render };
})(window);

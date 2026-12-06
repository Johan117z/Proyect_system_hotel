(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, V = GC.reservations;
const { esc, money, fmtDate, plural, addDays, parseDate, sum } = GC.util;
const { btn, menu, badge, table, field, input, select, dateInput, pick, picked, action } = ui;
Object.assign(ui.state, { resFilter: 'Todas', resQuick: '' });

// Desglose de la cotización, compartido con Disponibilidad y el calendario
function quoteHTML(q) {
  const line = (a, b, strong) => `<div class="q-line${strong ? ' total' : ''}"><span>${a}</span><span class="num">${b}</span></div>`;
  return line(`Alojamiento · ${plural(q.noches, 'noche', 'noches')} × ${money(q.tarifa)}`, money(q.alojamiento))
    + (q.cargoExtra ? line(`${esc(q.cargoExtraConcepto || 'Cargo extra')} (por estadía)`, money(q.cargoExtra)) : '')
    + q.impuestos.map(t => line(`${esc(t.nombre)} · ${t.tasa} %`, money(t.valor))).join('')
    + line('Total estimado', money(q.total), true);
}

/* Alta de huésped dentro del modal de reserva: usa las mismas reglas que la pantalla Huéspedes */
const GUEST_FIELDS = ['nombre', 'apellido', 'tipoDoc', 'documento', 'nacionalidad', 'telefono', 'email', 'extranjero', 'consentimiento'];
function newGuestHTML(db) {
  const s = db.settings, text = (k, label, extra, span) => field({ label, control: input(`ng_${k}`, k === 'nacionalidad' ? 'Colombiana' : '', extra), span });
  return `<fieldset id="newGuest" class="policy new-guest" data-own-validation data-defer-validation hidden><legend>Nuevo huésped</legend><div class="form-grid">
    ${text('nombre', 'Nombres *', 'maxlength="60" autocomplete="off"')}${text('apellido', 'Apellidos *', 'maxlength="60" autocomplete="off"')}
    ${field({ label: 'Tipo de documento *', control: select('ng_tipoDoc', s.tiposDocumento.map(t => [t, t]), s.tiposDocumento[0]) })}${text('documento', 'Número de documento *', 'maxlength="20" autocomplete="off"')}
    ${text('nacionalidad', 'Nacionalidad *', 'list="ngNac" maxlength="40"')}<datalist id="ngNac">${ui.NACIONALIDADES.map(n => `<option value="${n}">`).join('')}</datalist>${text('telefono', 'Teléfono *', 'type="tel" inputmode="tel" maxlength="16"')}
    ${text('email', 'Correo electrónico *', 'type="email" maxlength="80"', true)}
    ${ui.check({ name: 'ng_extranjero', label: 'Es extranjero', span: true })}
    <div class="notice warn span2" id="ngMigra" hidden>${ui.ico('info', 16)}<span>${esc(s.textos.avisoExtranjero)}<br>${ui.pending()}</span></div>
    ${ui.check({ name: 'ng_consentimiento', label: 'Acepta el tratamiento de sus datos personales' + (s.politicas.exigirConsentimiento ? ' *' : ''), span: true, hint: s.textos.consentimiento, pending: true })}
  </div><div class="form-error" id="ngError" role="alert" hidden></div>
  <div class="btn-row"><button type="button" class="btn btn-primary" id="ngSave">Guardar huésped y usarlo</button><button type="button" class="btn btn-ghost" id="ngCancel">Descartar</button></div></fieldset>`;
}
function bindNewGuest(f, gItems) {
  const box = f.querySelector('#newGuest');
  if (!box) return;
  const open = f.querySelector('#newGuestBtn'), error = f.querySelector('#ngError'), touched = new Set();
  const el = k => f.elements[`ng_${k}`];
  const data = () => GUEST_FIELDS.reduce((d, k) => { d[k] = el(k).type === 'checkbox' ? el(k).checked : el(k).value; return d; }, {});
  const paint = names => { const errs = GC.guests.validate(GC.repo.db, data()); ui.paintErrors(f, names.reduce((o, k) => { o[`ng_${k}`] = errs[k]; return o; }, {}), names.map(k => `ng_${k}`)); return errs; };
  const show = v => { box.hidden = !v; open.setAttribute('aria-expanded', v); if (v) el('nombre').focus(); };
  const noMatch = () => {
    const q = GC.util.norm(f.huespedId.value);
    f.querySelector('#noMatch').textContent = q && !gItems.some(([, l]) => GC.util.norm(l).includes(q)) ? 'Sin coincidencias para esa búsqueda.' : '';
  };
  function save() {
    error.hidden = true;
    GUEST_FIELDS.forEach(k => touched.add(k));
    const errs = paint(GUEST_FIELDS), first = Object.keys(errs)[0];
    if (first) return el(first).focus();
    let g;
    try { g = GC.guests.save(data()); } catch (err) { if (!(err instanceof GC.RuleError)) throw err; error.textContent = err.message; error.hidden = false; return; }
    const label = `${GC.guests.fullName(g)} · ${g.documento}`;
    gItems.push([g.id, label]);
    f.querySelector('#huespedIdList').insertAdjacentHTML('beforeend', `<option value="${esc(label)}">`);
    GUEST_FIELDS.forEach(k => { if (el(k).type === 'checkbox') el(k).checked = false; else if (k !== 'tipoDoc') el(k).value = k === 'nacionalidad' ? 'Colombiana' : ''; });
    touched.clear(); paintClear(); show(false);
    f.huespedId.value = label;
    f.huespedId.dispatchEvent(new Event('input', { bubbles: true }));
    f.habitacionId.focus();
    ui.toast(`Huésped ${GC.guests.fullName(g)} registrado y seleccionado`, 'success');
  }
  const paintClear = () => ui.paintErrors(f, {}, GUEST_FIELDS.map(k => `ng_${k}`));
  open.addEventListener('click', () => show(box.hidden));
  f.querySelector('#ngCancel').addEventListener('click', () => { touched.clear(); paintClear(); error.hidden = true; show(false); open.focus(); });
  f.querySelector('#ngSave').addEventListener('click', save);
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); save(); } });
  box.addEventListener('focusout', e => {
    const k = (e.target.name || '').slice(3), to = e.relatedTarget;
    if (!k || box.hidden || (to && (to.id === 'ngCancel' || to.closest('[data-modal-cancel]')))) return;
    touched.add(k); paint([k]);
  });
  box.addEventListener('input', () => { if (touched.size) paint([...touched]); });
  el('extranjero').addEventListener('change', () => { f.querySelector('#ngMigra').hidden = !(GC.repo.db.settings.politicas.avisoMigratorio && el('extranjero').checked); });
  f.huespedId.addEventListener('input', noMatch);
}

/* Selector de habitación en móvil y tablet: solo las disponibles para las fechas elegidas, con el motivo de las demás */
function roomPicker(f, rooms, label, id) {
  const choices = () => V.roomChoices(GC.repo.db, { entrada: f.entrada.value, salida: f.salida.value, numHuespedes: f.numHuespedes.value }, id);
  const name = r => `Hab. ${r.numero} · ${r.tipo}`;
  const why = { reserva: 'con reserva en esas fechas', mantenimiento: 'en mantenimiento', capacidad: 'sin capacidad para esos huéspedes' };
  ui.combo(f.habitacionId, {
    source() {
      const c = choices(), errors = Object.values(c.errors);
      if (errors.length) return { items: [], error: `${errors[0]}. Corrija las fechas para ver las habitaciones.` };
      const causes = Object.keys(why).map(k => [c.hidden.filter(h => h.causa === k).length, why[k]]).filter(([n]) => n);
      return {
        items: c.free.map(r => ({ value: label(r), title: name(r), sub: `Capacidad ${r.capacidad} · ${money(r.tarifa)} por noche` })),
        note: `${plural(c.free.length, 'habitación disponible', 'habitaciones disponibles')} del ${fmtDate(f.entrada.value)} al ${fmtDate(f.salida.value)}.${causes.length ? ` No aparecen: ${causes.map(([n, t]) => `${n} ${t}`).join(', ')}.` : ''}`,
        hidden: c.hidden.map(h => ({ title: name(h.room), motivo: h.motivo })),
        empty: 'No hay habitaciones disponibles para estas fechas. Pruebe otras fechas o menos huéspedes.'
      };
    },
    warn() {
      const room = rooms.find(r => label(r) === f.habitacionId.value);
      const out = room && choices().hidden.find(h => h.room.id === room.id);
      return out ? `La habitación ${room.numero} no se puede reservar así: ${out.motivo}. Elija otra.` : '';
    }
  });
}

function reservationForm(opts) {
  const o = opts || {}, db = GC.repo.db, r = o.id ? db.reservations.find(x => x.id === o.id) : null;
  const guests = GC.guests.active(db), rooms = GC.rooms.active(db);
  if (!guests.length && !GC.auth.can('guests.create')) return ui.toast('Registre al menos un huésped antes de crear una reserva', 'warn');
  if (!rooms.length) return ui.toast('Registre al menos una habitación antes de crear una reserva', 'warn');
  const gItems = guests.map(g => [g.id, `${GC.guests.fullName(g)} · ${g.documento}`]);
  const roomLabel = h => `Hab. ${h.numero} · ${h.tipo} · capacidad ${h.capacidad} · ${money(h.tarifa)}`;
  const hItems = rooms.map(h => [h.id, roomLabel(h)]);
  const today = GC.clock.today();
  const entrada = r ? r.entrada : o.entrada || today, salida = r ? r.salida : o.salida || addDays(entrada, 1);
  const body = `<div class="form-grid">
    <div class="span2">${field({ label: 'Titular de la reserva *', control: pick('huespedId', gItems, r ? r.huespedId : o.huespedId) })}
      ${GC.auth.can('guests.create') ? `<div class="new-guest-bar"><span class="small" id="noMatch" role="status"></span><button type="button" class="btn btn-sm btn-ghost" id="newGuestBtn" data-defer-validation aria-expanded="false" aria-controls="newGuest">${ui.ico('plus', 15)}<span>Registrar nuevo huésped</span></button></div>${newGuestHTML(db)}` : ''}</div>
    <div class="span2">${field({ label: 'Habitación *', control: pick('habitacionId', hItems, r ? r.habitacionId : o.habitacionId) })}</div>
    ${field({ label: 'Fecha de entrada *', control: dateInput('entrada', entrada) })}
    ${field({ label: 'Fecha de salida *', control: dateInput('salida', salida) })}
    ${field({ label: 'Número de huéspedes *', control: input('numHuespedes', r ? r.numHuespedes : o.huespedes || 1, `type="number" inputmode="numeric" min="1" max="${db.settings.capacidad.capacidadMaxima}"`) })}
    ${field({ label: 'Acompañantes (uno por línea)', control: `<textarea name="acompanantes" rows="2">${esc(r ? r.acompanantes.join('\n') : '')}</textarea>`, hint: 'Nombre y documento de quienes acompañan al titular.' })}
    <div class="span2">${field({ label: 'Observaciones', control: `<textarea name="observaciones" rows="2" maxlength="300">${esc(r ? r.observaciones : '')}</textarea>` })}</div>
    ${r ? '' : field({ label: 'Anticipo (opcional, COP)', control: ui.moneyInput('anticipo', '') }) + field({ label: 'Método del anticipo', control: select('metodoAnticipo', [['', 'Sin anticipo'], ...GC.config.METODOS_PAGO.map(m => [m, m])], '') })}
    <div class="span2" id="overlapBox" hidden><div class="notice warn" role="status">${ui.ico('alert', 16)}<span id="overlapText"></span></div>${ui.check({ name: 'confirmaSolape', label: 'Confirmo que el titular tendrá reservas en las mismas fechas' })}</div>
  </div><div class="quote" id="resQuote" aria-live="polite"></div>`;
  const data = f => ({ huespedId: picked(f.huespedId, gItems), habitacionId: picked(f.habitacionId, hItems), entrada: f.entrada.value, salida: f.salida.value, numHuespedes: f.numHuespedes.value, acompanantes: f.acompanantes.value, observaciones: f.observaciones.value, anticipo: f.anticipo ? ui.amount(f.anticipo) || 0 : 0, metodoAnticipo: f.metodoAnticipo ? f.metodoAnticipo.value : '', confirmaSolape: f.confirmaSolape.checked });
  ui.openModal({
    title: r ? `Editar reserva ${V.code(r)}` : 'Nueva reserva', body, wide: true,
    validate: f => V.validate(GC.repo.db, data(f), o.id),
    onOpen: f => {
      const upd = () => {
        const d = data(f), room = db.rooms.find(x => x.id === d.habitacionId), a = parseDate(d.entrada), b = parseDate(d.salida);
        const own = a && b && b > a && d.huespedId ? V.guestOverlaps(GC.repo.db, d.huespedId, d.entrada, d.salida, o.id) : [];
        ui.$('#overlapBox').hidden = !own.length;
        ui.$('#overlapText').textContent = own.length ? `Este huésped ya tiene ${own.map(x => `${V.code(x)} (Hab. ${GC.repo.db.rooms.find(h => h.id === x.habitacionId).numero}, ${fmtDate(x.entrada)} a ${fmtDate(x.salida)})`).join(', ')} en fechas que se cruzan.` : '';
        if (!own.length) f.confirmaSolape.checked = false;
        ui.$('#resQuote').innerHTML = room && a && b && b > a ? quoteHTML(V.quote(db, room, a, b)) : '<p class="muted">Elija habitación y fechas para ver el total estimado.</p>';
      };
      f.addEventListener('input', upd); f.addEventListener('change', upd); upd();
      if (f.metodoAnticipo) ui.segmentSelect(f.metodoAnticipo);
      bindNewGuest(f, gItems);
      roomPicker(f, rooms, roomLabel, o.id);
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
      ${!V.isLive(r) && !stay && pagos.length ? '<div class="notice warn">' + ui.ico('alert', 16) + '<span>Esta reserva tiene un anticipo registrado. Defina su devolución según la política del hotel.<br>' + ui.pending() + '</span></div>' : ''}`
  });
}

function advanceForm(id) { ui.paymentForm(id, 'Registrar anticipo'); }

action('res.new', 'reservations.manage', () => reservationForm());
action('res.edit', 'reservations.manage', id => reservationForm({ id }));
action('res.detail', null, id => detail(id));
action('res.advance', 'billing.operate', id => advanceForm(id));
action('res.cancel', 'reservations.manage', id => { const r = GC.repo.db.reservations.find(x => x.id === id); ui.reasonModal({ title: 'Cancelar reserva', message: `Se cancelará <b>${V.code(r)}</b> de ${esc(GC.guests.name(GC.repo.db, r.huespedId))} y las fechas quedarán libres.`, confirmLabel: 'Cancelar reserva', onConfirm: m => ui.submit(() => V.cancel(id, m), 'Reserva cancelada') }); });
action('res.noshow', 'reservations.manage', id => { const r = GC.repo.db.reservations.find(x => x.id === id); ui.confirmModal({ title: 'Marcar No-show', message: `El huésped de <b>${V.code(r)}</b> no se presentó. La habitación quedará libre.`, confirmLabel: 'Marcar No-show', danger: true, onConfirm: () => ui.submit(() => V.noShow(id), 'Reserva marcada como No-show') }); });

// Todas las filas ofrecen las mismas acciones; las que no aplican quedan bloqueadas con su motivo
function actionsFor(db, r) {
  const pending = r.estado === 'Pendiente', stay = GC.billing.stayOfReservation(db, r.id);
  const only = what => (pending ? '' : `Solo se puede ${what} una reserva pendiente`);
  const items = [{ act: 'res.detail', id: r.id, label: 'Ver detalle', icon: 'eye' },
    { act: 'res.edit', id: r.id, label: 'Editar', icon: 'edit', reason: only('editar') },
    { act: 'res.advance', id: r.id, label: 'Registrar anticipo', icon: 'wallet', reason: only('anticipar') || (GC.billing.outstanding(db, r.id) > 0 ? '' : 'El total estimado ya está cubierto') },
    { act: 'res.noshow', id: r.id, label: 'Marcar No-show', icon: 'ban', reason: only('marcar como No-show') || (V.noShowAllowed(r) ? '' : 'Disponible cuando pase la fecha de entrada') },
    { act: 'res.cancel', id: r.id, label: 'Cancelar reserva', icon: 'x', danger: true, reason: only('cancelar') }];
  const primary = pending ? btn({ act: 'stay.checkin', id: r.id, label: 'Check-in', icon: 'arrowin', variant: 'success', reason: GC.stays.checkInBlockReason(db, r) })
    : stay ? btn({ act: 'stay.folio', id: stay.id, label: 'Ver cuenta', icon: 'wallet' }) : btn({ act: 'res.detail', id: r.id, label: 'Ver detalle', icon: 'eye' });
  return { items, primary };
}
function rowFor(db, r) {
  const { items, primary } = actionsFor(db, r), room = db.rooms.find(x => x.id === r.habitacionId);
  return { cells: [`<strong>${esc(GC.guests.name(db, r.huespedId))}</strong><div class="small">${V.code(r)} · ${plural(r.numHuespedes, 'huésped', 'huéspedes')}</div>`, esc(room.numero), `<span class="nowrap">${fmtDate(r.entrada)}</span><div class="small nowrap">a ${fmtDate(r.salida)}</div>`, V.nights(r), money(r.totalEstimado),
    `<div class="chips">${badge(r.estado)}${V.isExpired(r) ? badge('Vencida') : ''}</div>`, ui.rowActions(primary + menu(items, `Más acciones de ${V.code(r)}`))] };
}

const QUICK_LABELS = [['', 'Todas'], ['hoy', 'Hoy'], ['proximas', 'Próximas'], ['vencidas', 'Vencidas']];
action('res.quick', null, key => { Object.assign(ui.state, { resQuick: key || '', resFilter: 'Todas' }); ui.state.pages.reservations = 1; ui.refresh(); const b = ui.$(`#view [data-quickf="${ui.state.resQuick}"]`); if (b) b.focus({ preventScroll: true }); });
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.state === 'resFilter') ui.state.resQuick = ''; }, true);

function render() {
  if (ui.isPhone()) return ui.m.reservations(actionsFor);
  const db = GC.repo.db, f = ui.state.resFilter, q = ui.state.resQuick;
  const list = V.quickFilter(db.reservations, q).filter(r => f === 'Todas' || r.estado === f).sort((a, b) => b.entrada.localeCompare(a.entrada) || b.id - a.id);
  if (q === 'proximas' || q === 'hoy') list.reverse();
  const page = ui.paginate('reservations', list);
  const quick = `<div class="segmented" role="group" aria-label="Filtros rápidos">${QUICK_LABELS.map(([k, l]) => `<button type="button" data-act="res.quick" data-id="${k}" data-quickf="${k}" aria-pressed="${q === k}"><span>${l}</span><em>${V.quickFilter(db.reservations, k).length}</em></button>`).join('')}</div>`;
  return `<div class="view-head"><p class="lead">${plural(list.length, 'reserva', 'reservas')}</p><div class="toolbar">
    <select data-state="resFilter" aria-label="Filtrar reservas por estado">${ui.options([['Todas', 'Todos los estados'], ...V.STATES.map(s => [s, s])], f)}</select>
    ${btn({ act: 'res.new', label: 'Nueva reserva', icon: 'plus', variant: 'primary', size: 'md' })}</div></div>
    <div class="quick-bar">${quick}</div>
    ${table({ label: 'Reservas', cls: 'dense', cols: [{ h: 'Reserva' }, { h: 'Hab.' }, { h: 'Fechas' }, { h: 'Noches', num: true, tab: false }, { h: 'Total estimado', num: true }, { h: 'Estado' }, { h: '', actions: true }], rows: page.items.map(r => rowFor(db, r)), empty: 'No hay reservas para este filtro' })}${page.nav}`;
}

Object.assign(ui, { reservationForm, reservationDetail: detail, quoteHTML });
ui.views.reservas = { title: 'Reservas', section: 'Operación', icon: 'calendar', render };
})(window);

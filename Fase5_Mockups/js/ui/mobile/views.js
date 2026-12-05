/* Pantallas del teléfono (< 600 px). Cada vista de escritorio delega aquí; las reglas, los permisos
   y las acciones (data-act) son exactamente los mismos. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, M = ui.m, $ = ui.$;
const { esc, norm, money, fmtDate, fmtDateTime, plural, addDays, dateRange, parseDate, sum } = GC.util;
const { cash, card, cards, note, facts } = M;
const btn = o => ui.btn(Object.assign({ size: 'md' }, o)), badge = e => ui.badge(e);
const roomOf = (db, id) => db.rooms.find(r => r.id === id);
Object.assign(ui.state, { resQuery: '', calMode: 'dia', calDay: null, cfgOpen: {} });

const ROOM_STATES = ['Disponible', 'Ocupada', 'Limpieza', 'Mantenimiento'];
const floorsOf = rooms => [...new Set(rooms.map(r => r.piso))].sort((a, b) => a - b);
const stateChips = (act, current, rooms) => M.quickChips('Filtrar por estado', act, current, [['', 'Todas', rooms.length], ...ROOM_STATES.map(s => [s, s, rooms.filter(r => r.activo !== false && GC.rooms.statusToday(r) === s).length])]);
// Cambia una variable de filtro desde un chip y devuelve el foco al chip elegido
function chipAction(name, key, empty) {
  ui.action(name, null, v => {
    ui.state[key] = v === undefined ? empty || '' : String(v); ui.state.pages = {}; ui.refresh();
    const b = $(`#view [data-act="${name}"][aria-pressed="true"]`); if (b) b.focus({ preventScroll: true });
  });
}
chipAction('m.mapState', 'mapState'); chipAction('m.mapFloor', 'mapFloor'); chipAction('m.roomState', 'roomState'); chipAction('m.invFilter', 'invFilter', 'Todas'); chipAction('m.calMode', 'calMode', 'dia');

/* ---------- Panel: alertas, movimientos de hoy, indicadores, gráfico y mapa por piso ---------- */
function panel(o) {
  const floor = o.floors.includes(Number(ui.state.mapFloor)) ? Number(ui.state.mapFloor) : o.floors[0];
  const onFloor = o.rooms.filter(r => r.piso === floor);
  const shown = onFloor.filter(r => !ui.state.mapState || GC.rooms.statusToday(r) === ui.state.mapState);
  const map = o.rooms.length ? `${M.quickChips('Piso', 'm.mapFloor', floor, o.floors.map(p => [p, `Piso ${p}`]))}${stateChips('m.mapState', ui.state.mapState, onFloor)}
    <div class="legend" aria-label="Significado de los iconos">${ROOM_STATES.map(badge).join('')}</div>
    ${shown.length ? `<div class="rack">${shown.map(o.tile).join('')}</div>` : ui.empty('Ninguna habitación de este piso tiene ese estado')}` : ui.empty('No hay habitaciones registradas');
  return `<div class="hello"><h2>${o.hello}, ${esc(o.u.nombre.split(' ')[0])}</h2><p class="muted">Hoy, ${fmtDate(GC.clock.today())}</p></div>
    <section class="panel m-alerts"><h2 class="panel-title">Alertas</h2>${o.alerts.length ? `<ul class="alert-list">${o.alerts.join('')}</ul>` : '<p class="muted">Sin alertas.</p>'}</section>
    ${o.guestList('Llegadas de hoy', o.arrivals, 'No hay llegadas programadas para hoy.')}${o.guestList('Salidas de hoy', o.departures, 'No hay salidas programadas para hoy.')}
    <h2 class="section-title">Indicadores</h2><div class="kpis">${o.kpis}</div>
    ${ui.occupancyChart ? `<section class="panel chart-panel"><h2 class="panel-title">Ocupación de los últimos 7 días</h2>${ui.occupancyChart(o.d.semana)}</section>` : ''}
    <h2 class="section-title">Mapa de habitaciones</h2>${map}${o.perms}`;
}

/* ---------- Reservas ---------- */
const QUICK = [['hoy', 'Hoy'], ['proximas', 'Próximas'], ['vencidas', 'Vencidas'], ['', 'Todas']];
let resActions = null;
function reservationResults() {
  const db = GC.repo.db, V = GC.reservations, f = ui.state.resFilter, q = ui.state.resQuick, text = norm(ui.state.resQuery), today = GC.clock.today();
  const list = V.quickFilter(db.reservations, q).filter(r => (f === 'Todas' || r.estado === f)
    && (!text || norm(`${V.code(r)} ${GC.guests.name(db, r.huespedId)} hab ${roomOf(db, r.habitacionId).numero}`).includes(text)))
    .sort((a, b) => b.entrada.localeCompare(a.entrada) || b.id - a.id);
  if (q === 'proximas' || q === 'hoy') list.reverse();
  const page = ui.paginate('reservations', list);
  const items = page.items.map(r => {
    const room = roomOf(db, r.habitacionId), a = resActions(db, r), st = GC.rooms.statusToday(room);
    const own = V.isLive(r) ? V.guestOverlaps(db, r.huespedId, r.entrada, r.salida, r.id) : [];
    const notReady = r.estado === 'Pendiente' && r.entrada <= today && st !== 'Disponible';
    return card({
      title: esc(GC.guests.name(db, r.huespedId)), sub: `${V.code(r)} · Hab. ${esc(room.numero)} · ${plural(r.numHuespedes, 'huésped', 'huéspedes')}`,
      chips: badge(r.estado) + (V.isExpired(r) ? badge('Vencida') : ''),
      facts: [['Entrada', fmtDate(r.entrada)], ['Salida', fmtDate(r.salida)], ['Total estimado', cash(r.totalEstimado)]],
      notes: [notReady ? note(`Habitación no lista: la ${esc(room.numero)} está en estado ${st}.`) : '',
        own.length ? note(`Solapamiento: el titular también tiene ${own.map(x => `${V.code(x)} (Hab. ${esc(roomOf(db, x.habitacionId).numero)})`).join(', ')} en fechas que se cruzan.`) : ''],
      details: [['Noches', V.nights(r)], ['Tipo de habitación', esc(room.tipo)], ['Acompañantes', r.acompanantes.length ? r.acompanantes.map(esc).join('<br>') : 'Ninguno registrado'], ['Observaciones', esc(r.observaciones) || 'Sin observaciones']],
      primary: a.primary, menu: a.items, menuLabel: `Más acciones de ${V.code(r)}`
    });
  });
  return `<p class="small" role="status">${plural(list.length, 'reserva', 'reservas')}</p>${cards('Reservas', items, 'No hay reservas para este filtro')}${page.nav}`;
}
function reservations(actionsFor) {
  resActions = actionsFor;
  const db = GC.repo.db, V = GC.reservations;
  return `<div class="m-bar">${M.searchField('resSearch', ui.state.resQuery, 'Buscar reserva', 'Nombre o código')}${M.filterButton('reservas')}</div>
    ${M.quickChips('Filtros rápidos', 'res.quick', ui.state.resQuick, QUICK.map(([k, l]) => [k, l, V.quickFilter(db.reservations, k).length]))}
    <div id="resResults">${reservationResults()}</div>`;
}
M.registerFilters('reservas', { clear: { resFilter: 'Todas' }, body: () => M.selectFilter('resFilter', 'Estado de la reserva', [['Todas', 'Todos los estados'], ...GC.reservations.STATES.map(s => [s, s])]) });

/* ---------- Estadías ---------- */
const moneyFacts = f => facts([['Consumido a hoy', cash(f.consumido)], [f.saldoHoy < 0 ? 'Saldo a favor hoy' : 'Saldo a hoy', cash(Math.abs(f.saldoHoy))], [f.saldo < 0 ? 'Saldo a favor a la salida' : 'Saldo a la salida', cash(Math.abs(f.saldo))]], 'm-money');
function stays(o) {
  const db = o.db, V = GC.reservations, S = GC.stays;
  const ready = o.ready.map(r => {
    const room = roomOf(db, r.habitacionId);
    return card({
      title: esc(GC.guests.name(db, r.huespedId)), sub: `${V.code(r)} · Hab. ${esc(room.numero)}`,
      chips: badge(GC.rooms.statusToday(room)) + (V.isExpired(r) ? badge('Vencida') : ''),
      facts: [['Entrada', fmtDate(r.entrada)], ['Salida', fmtDate(r.salida)]],
      primary: btn({ act: 'stay.checkin', id: r.id, label: 'Check-in', icon: 'arrowin', variant: 'success', reason: S.checkInBlockReason(db, r) }),
      menu: [{ act: 'res.detail', id: r.id, label: 'Ver reserva', icon: 'eye' }].concat(V.isExpired(r) ? [{ act: 'res.noshow', id: r.id, label: 'Marcar No-show', icon: 'ban' }, { act: 'res.cancel', id: r.id, label: 'Cancelar reserva', icon: 'x', danger: true }] : []),
      menuLabel: `Más acciones de ${V.code(r)}`
    });
  });
  const active = o.active.map(s => {
    const f = GC.folio.of(db, s.id), room = roomOf(db, s.habitacionId), rv = db.reservations.find(r => r.id === s.reservaId), due = rv.salida < GC.clock.today();
    return `<li class="m-card stay"><div class="m-head"><div class="m-title"><h3>${esc(GC.guests.name(db, s.huespedId))}</h3><p class="small">Hab. ${esc(room.numero)} · ${esc(room.tipo)} · ${V.code(rv)}</p></div></div>
      <div class="chips">${badge(due ? 'Vencida' : 'En estadía')}</div>
      <p class="small">${fmtDate(s.checkIn)} a ${fmtDate(rv.salida)} · ${plural(f.noches, 'noche', 'noches')}${due ? ' · <b>check-out vencido</b>' : ''}</p>${moneyFacts(f)}
      <div class="m-actions stay-actions">${btn({ act: 'stay.folio', id: s.id, label: 'Ver cuenta', icon: 'wallet', variant: 'primary' })}${btn({ act: 'stay.service', id: s.id, label: 'Servicio', icon: 'plus' })}${btn({ act: 'stay.checkout', id: s.id, label: 'Check-out', icon: 'arrowout' })}
      ${ui.menu([{ act: 'stay.issue', id: s.id, label: f.facturas.length ? 'Emitir cargo complementario' : 'Emitir factura', icon: 'file', reason: f.sinFacturar.lineas.length ? '' : 'No hay cargos pendientes por facturar' },
        { act: 'stay.pay', id: s.reservaId, label: 'Registrar pago', icon: 'wallet', reason: f.saldo > 0 ? '' : 'La cuenta no tiene saldo pendiente' }], 'Más acciones de la estadía')}</div></li>`;
  });
  const page = ui.paginate('done', o.done, 10);
  const done = page.items.map(s => {
    const f = GC.folio.of(db, s.id);
    return card({ title: esc(GC.guests.name(db, s.huespedId)), sub: `Hab. ${esc(roomOf(db, s.habitacionId).numero)} · ${fmtDate(s.checkIn)} a ${fmtDate(s.checkOut)}`,
      chips: badge('Finalizada'), facts: [['Total de la cuenta', cash(f.proyectado)], ['Saldo', cash(f.saldo)]], primary: btn({ act: 'stay.folio', id: s.id, label: 'Ver cuenta', icon: 'wallet' }) });
  });
  return `${o.expired.length ? `<div class="notice warn" role="alert">${ui.ico('alert', 16)}<span>${plural(o.expired.length, 'reserva vencida espera', 'reservas vencidas esperan')} check-in o marca de No-show.</span></div>` : ''}
    <h2 class="section-title">Estadías activas (${o.active.length})</h2>${cards('Estadías activas', active, 'No hay estadías activas')}
    <h2 class="section-title">Llegadas pendientes de check-in (${o.ready.length})</h2>${cards('Llegadas pendientes', ready, 'No hay llegadas pendientes')}
    <details class="m-section"${ui.state.pages.done > 1 ? ' open' : ''}><summary>Estadías finalizadas (${o.done.length})</summary>${cards('Estadías finalizadas', done, 'Aún no hay estadías finalizadas')}${page.nav}</details>`;
}

/* ---------- Cuenta de la estadía: secciones plegables ---------- */
function folio(f, withActions) {
  const s = f.stay;
  const fold = (title, total, body) => `<details class="fold"><summary><span>${title}</span><b>${cash(total)}</b></summary>${body}</details>`;
  const line = (title, sub, value, extra) => `<li><div><b>${title}</b><span class="small">${sub}</span>${extra || ''}</div><span class="line-value">${cash(value)}</span></li>`;
  const list = (items, none) => (items.length ? `<ul class="lines">${items.join('')}</ul>` : `<p class="small">${none}</p>`);
  const charges = tipos => f.lineas.filter(l => tipos.includes(l.tipo));
  const rows = ls => ls.map(l => line(esc(l.concepto), `${fmtDate(l.fecha)} · ${l.cantidad} × ${money(l.valorUnit)} · ${l.factura ? esc(l.factura) : 'Sin facturar'}`, l.total,
    withActions && !l.factura && l.tipo === 'servicio' && s.estado === 'Activa' ? ui.btn({ act: 'stay.voidService', id: `${s.id}:${l.servicioId}`, label: 'Anular', variant: 'danger-ghost' }) : ''));
  const lodging = charges(['alojamiento', 'cargo']), services = charges(['servicio']);
  const taxes = f.impuestos.map(t => line(`${esc(t.nombre)} · ${t.tasa} %`, ui.pending(), t.valor));
  const pays = f.pagos.map(p => line(`${esc(p.tipo)} · ${esc(p.metodo)}`, fmtDate(p.fecha), p.monto));
  return `<div class="folds">${fold('Alojamiento', sum(lodging, l => l.total), list(rows(lodging), 'Sin cargos de alojamiento.'))}
    ${fold(`Servicios (${services.length})`, sum(services, l => l.total), list(rows(services), 'Sin servicios registrados.'))}
    ${fold('Impuestos', sum(f.impuestos, t => t.valor), list(taxes, `Sin impuestos activos (se configuran en Tarifas y configuración). ${ui.pending()}`))}
    ${fold('Pagos', sum(f.pagos, p => p.monto), list(pays, 'Sin pagos registrados.'))}
    <dl class="m-totals">${[['Subtotal', f.subtotal], ['Proyectado a la salida', f.proyectado], [f.saldo < 0 ? 'Saldo a favor del huésped' : 'Saldo', Math.abs(f.saldo)]].map(([k, v]) => `<div><dt>${k}</dt><dd>${cash(v)}</dd></div>`).join('')}</dl></div>`;
}
const dueBar = (label, value) => `<div class="due-bar"><span>${label}</span><strong>${cash(value)}</strong></div>`;

/* ---------- Habitaciones: agrupadas por piso ---------- */
function rooms(o) {
  const db = o.db, admin = GC.auth.can('rooms.manage');
  const one = r => {
    const off = r.activo === false, i = ui.roomInfo(db, r), st = off ? 'Desactivado' : i.st;
    const primary = off ? (admin ? btn({ act: 'room.activate', id: r.id, label: 'Reactivar', icon: 'refresh' }) : '')
      : st === 'Limpieza' ? btn({ act: 'room.ready', id: r.id, label: 'Marcar lista', icon: 'check', variant: 'success' })
        : i.stay ? btn({ act: 'stay.folio', id: i.stay.id, label: 'Ver cuenta', icon: 'wallet' })
          : st === 'Disponible' ? btn({ act: 'dash.reserve', id: r.id, label: 'Reservar', icon: 'plus' }) : btn({ act: 'dash.room', id: r.id, label: 'Ver detalle', icon: 'eye' });
    const m = r.mantenimiento && r.mantenimiento.hasta >= GC.clock.today() ? note(`Mantenimiento ${fmtDate(r.mantenimiento.desde)} a ${fmtDate(r.mantenimiento.hasta)}: ${esc(r.mantenimiento.motivo)}`) : '';
    return card({
      cls: `room${off ? ' inactive' : ''}${st === 'Limpieza' ? ' to-clean' : ''}`, title: `Habitación ${esc(r.numero)}`, sub: `${esc(r.tipo)} · capacidad ${r.capacidad}`,
      chips: badge(st), notes: [m, !off && i.st !== 'Mantenimiento' && i.line2 ? `<p class="small">${esc(i.line1)} · ${esc(i.line2)}</p>` : ''],
      details: [['Tarifa por noche', cash(r.tarifa)], ['Cargo extra por estadía', r.cargoExtra ? cash(r.cargoExtra) : 'Sin cargo extra']],
      primary, menu: admin ? o.manageItems(db, r) : null, menuLabel: `Más acciones de la habitación ${r.numero}`
    });
  };
  const groups = floorsOf(o.list).map(p => { const on = o.list.filter(r => r.piso === p); return `<h2 class="floor-name">Piso ${p} · ${on.length}</h2>${cards(`Habitaciones del piso ${p}`, on.map(one))}`; }).join('');
  return `<div class="m-bar"><p class="lead grow" role="status">${plural(o.list.length, 'habitación', 'habitaciones')}</p>${M.filterButton('habitaciones')}</div>
    ${stateChips('m.roomState', ui.state.roomState, o.all.filter(r => r.activo !== false))}${groups || ui.empty('No hay habitaciones para estos filtros')}`;
}
M.registerFilters('habitaciones', { clear: { roomFloor: '', showInactiveRooms: false }, body: () => M.selectFilter('roomFloor', 'Piso', [['', 'Todos los pisos'], ...floorsOf(GC.repo.db.rooms).map(p => [p, `Piso ${p}`])]) + M.checkFilter('showInactiveRooms', 'Ver desactivadas') });

/* ---------- Huéspedes ---------- */
function guestResults(db, list, page) {
  const G = GC.guests;
  const items = page.items.map(g => {
    const off = g.activo === false, del = { act: 'guest.delete', id: g.id, label: 'Eliminar', icon: 'trash', danger: true, reason: G.deleteBlockReason(db, g.id) };
    return card({
      cls: off ? 'inactive' : '', lead: M.initials(g.nombre, g.apellido), title: esc(G.fullName(g)), sub: `${esc(g.tipoDoc)} ${esc(g.documento)} · ${esc(g.nacionalidad)}`,
      chips: (g.extranjero ? badge('Extranjero') : '') + (off ? badge('Desactivado') : ''),
      notes: [ui.contactLinks(g), `<p class="m-consent small">${ui.ico(g.consentimiento ? 'checkc' : 'alert', 15)}<span>${g.consentimiento ? `Consentimiento registrado el ${fmtDate(g.consentimiento.fecha)}` : 'Consentimiento sin registro'}</span></p>`],
      primary: off ? btn({ act: 'guest.activate', id: g.id, label: 'Reactivar', icon: 'refresh' }) : btn({ act: 'guest.reserve', id: g.id, label: 'Nueva reserva', icon: 'calendar' }),
      menu: off ? [del] : [{ act: 'guest.edit', id: g.id, label: 'Editar', icon: 'edit' }, { act: 'guest.deactivate', id: g.id, label: 'Desactivar', icon: 'power', reason: G.deactivateBlockReason(db, g.id) }, del],
      menuLabel: `Más acciones de ${G.fullName(g)}`
    });
  });
  return `<p class="small" role="status">${plural(list.length, 'huésped encontrado', 'huéspedes encontrados')}</p>${cards('Huéspedes', items, ui.state.guestQuery ? 'Sin resultados para la búsqueda' : 'No hay huéspedes registrados')}${page.nav}`;
}
const guests = results => `<div class="m-bar">${M.searchField('guestSearch', ui.state.guestQuery, 'Buscar huésped', 'Documento o nombre')}${M.filterButton('huespedes')}</div><div id="guestResults">${results}</div>`;
M.registerFilters('huespedes', { clear: { showInactiveGuests: false }, body: () => M.checkFilter('showInactiveGuests', 'Ver huéspedes desactivados') });

/* ---------- Disponibilidad ---------- */
function availability(a, free, page) {
  const items = page.items.map(x => {
    const r = x.room, q = x.cotizacion;
    return card({
      title: `Habitación ${esc(r.numero)}`, sub: `${esc(r.tipo)} · capacidad ${r.capacidad}`,
      chips: badge(x.disponible ? 'Disponible' : 'No disponible'),
      facts: [['Estado hoy', x.estadoHoy], x.disponible ? ['Total estimado', cash(q.total)] : null],
      notes: [x.motivo ? note(esc(x.motivo)) : ''],
      primary: x.disponible ? btn({ act: 'avail.reserve', id: r.id, label: 'Reservar', icon: 'calendar', variant: 'primary' }) : '',
      actions: x.disponible ? btn({ act: 'avail.quote', id: r.id, label: 'Ver desglose', icon: 'file' }) : ''
    });
  });
  const n = GC.util.diffDays(a.entrada, a.salida);
  return `<p class="small" role="status">${plural(free, 'habitación disponible', 'habitaciones disponibles')} del ${fmtDate(a.entrada)} al ${fmtDate(a.salida)} (${plural(n, 'noche', 'noches')}). La habitación queda libre el día de salida.</p>${cards('Resultado de disponibilidad', items, 'Ninguna habitación cumple los filtros', 'Pruebe con menos huéspedes u otro tipo.')}${page.nav}`;
}

/* ---------- Calendario: vista Día (por defecto) y vista Semana ---------- */
const day = () => ui.state.calDay || GC.clock.today();
const weekdayName = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CO', { weekday: 'long' }); };
function dayList(db, rooms, date, blocks) {
  const today = GC.clock.today(), can = GC.auth.can('reservations.manage');
  const one = r => {
    const all = blocks(db, r), here = all.find(b => date >= b.from && date < b.to), leaving = all.find(b => b.res && b.to === date);
    const text = !here ? 'Libre' : here.res ? esc(GC.guests.name(db, here.res.huespedId)) : esc(r.mantenimiento.motivo);
    const action = here ? (here.res ? btn({ act: 'res.detail', id: here.res.id, label: 'Ver reserva', icon: 'eye', aria: `Ver reserva de la habitación ${r.numero}` }) : btn({ act: 'cal.maint', id: r.id, label: 'Ver motivo', icon: 'info' }))
      : date >= today && can ? btn({ act: 'cal.new', id: `${r.id}|${date}`, label: 'Reservar', icon: 'plus', variant: 'primary', aria: `Reservar la habitación ${r.numero} el ${fmtDate(date)}` }) : '';
    return `<li class="day-row"><b class="room-no">${esc(r.numero)}</b><div class="day-info">${badge(here ? here.estado : 'Disponible')}<span>${text}</span>${leaving ? `<span class="small">Salida este día: ${esc(GC.guests.name(db, leaving.res.huespedId))}</span>` : ''}</div>${action}</li>`;
  };
  return floorsOf(rooms).map(p => `<h2 class="floor-name">Piso ${p}</h2><ul class="day-list">${rooms.filter(r => r.piso === p).map(one).join('')}</ul>`).join('');
}
function weekGrid(db, rooms, from, tools) {
  const days = dateRange(from, addDays(from, 7)), today = GC.clock.today();
  const head = `<div class="cal-row head"><div class="cal-name"><small>Hab.</small></div>${days.map((d, i) => `<div class="cal-day${d === today ? ' today' : ''}" style="grid-column:${i + 2}"><span>${tools.part(d, { weekday: 'short' })}</span><b>${d.slice(8)}</b></div>`).join('')}</div>`;
  const body = floorsOf(rooms).map(p => `<div class="cal-floor">Piso ${p}</div>${rooms.filter(r => r.piso === p).map(r => tools.row(db, r, days)).join('')}`).join('');
  return `<div class="legend">${['Pendiente', 'En estadía', 'Finalizada', 'Vencida', 'Mantenimiento'].map(badge).join('')}</div>
    <div class="cal-wrap week" role="region" aria-label="Calendario de la semana" tabindex="0"><div class="cal" style="--days:7">${head}${body}</div></div>
    <p class="small">Deslice la tabla de lado para ver los siete días. Toque un espacio libre para crear la reserva.</p>`;
}
function calendar(tools) {
  const db = GC.repo.db, s = ui.state, week = s.calMode === 'semana', date = day();
  const rooms = GC.rooms.active(db).filter(r => (!s.calFloor || r.piso === Number(s.calFloor)) && (!s.calState || GC.rooms.statusToday(r) === s.calState));
  const range = week ? `${fmtDate(date)} a ${fmtDate(addDays(date, 6))}` : `${weekdayName(date)} ${fmtDate(date)}${date === GC.clock.today() ? ' · hoy' : ''}`;
  return `<div class="m-bar"><div class="segmented grow" role="group" aria-label="Vista del calendario">${[['dia', 'Día'], ['semana', 'Semana']].map(([k, l]) => `<button type="button" data-act="m.calMode" data-id="${k}" aria-pressed="${s.calMode === k}">${ui.ico('check', 14)}<span>${l}</span></button>`).join('')}</div>${M.filterButton('calendario')}</div>
    <div class="day-nav">${btn({ act: 'm.calMove', id: 'prev', icon: 'left', aria: week ? 'Semana anterior' : 'Día anterior' })}
      <label><span class="sr-only">Fecha</span><input type="date" id="mCalDate" value="${date}" min="2000-01-01" max="2100-12-31"></label>
      ${btn({ act: 'm.calMove', id: 'next', icon: 'right', aria: week ? 'Semana siguiente' : 'Día siguiente' })}${btn({ act: 'm.calMove', id: 'today', label: 'Hoy' })}</div>
    <p class="lead day-title" aria-live="polite">${range}</p>
    <div id="calBody"${week ? '' : ' data-swipe'}>${rooms.length ? (week ? weekGrid(db, rooms, date, tools) : dayList(db, rooms, date, tools.blocks)) : ui.empty('Ninguna habitación coincide con los filtros')}</div>`;
}
function moveDay(where) {
  const step = ui.state.calMode === 'semana' ? 7 : 1;
  ui.state.calDay = where === 'today' ? null : addDays(day(), where === 'next' ? step : -step);
  ui.refresh();
}
ui.action('m.calMove', null, where => { moveDay(where); const b = $(`#view [data-act="m.calMove"][data-id="${where}"]`); if (b) b.focus({ preventScroll: true }); });
M.registerFilters('calendario', { clear: { calFloor: '', calState: '' }, body: () => M.selectFilter('calFloor', 'Piso', [['', 'Todos los pisos'], ...floorsOf(GC.rooms.active(GC.repo.db)).map(p => [p, `Piso ${p}`])]) + M.selectFilter('calState', 'Estado de hoy', [['', 'Todos los estados'], ...ROOM_STATES.map(x => [x, `${x} hoy`])]) });
document.addEventListener('change', e => { if (e.target.id === 'mCalDate' && parseDate(e.target.value)) { ui.state.calDay = e.target.value; ui.refresh(); } });
// Deslizar en la vista Día cambia de fecha; los botones hacen lo mismo
let swipe = null;
document.addEventListener('touchstart', e => { swipe = e.touches.length === 1 && e.target.closest('[data-swipe]') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
document.addEventListener('touchend', e => {
  if (!swipe) return;
  const dx = e.changedTouches[0].clientX - swipe.x, dy = e.changedTouches[0].clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) moveDay(dx < 0 ? 'next' : 'prev');
}, { passive: true });

/* ---------- Facturación ---------- */
function billing(o) {
  const db = o.db, B = GC.billing;
  const items = o.page.items.map(i => {
    const st = B.status(db, i);
    return card({
      title: esc(i.numero), sub: `${esc(i.huespedNombre)} · Hab. ${esc(i.habitacionNumero)} · ${fmtDate(i.fecha)}`, chips: badge(st.estado),
      facts: [['Total', cash(i.total)], ['Saldo', cash(st.saldo)]], details: [['Tipo', esc(i.tipo)], ['Pagado', cash(st.pagado)]],
      primary: btn({ act: 'inv.open', id: i.id, label: 'Ver factura', icon: 'eye' }),
      menu: [{ act: 'inv.pay', id: i.id, label: 'Registrar pago', icon: 'wallet', reason: i.anulacion ? 'La factura está anulada' : st.saldo > 0 ? '' : 'La factura no tiene saldo' },
        { act: 'inv.print', id: i.id, label: 'Imprimir', icon: 'printer' },
        { act: 'inv.void', id: i.id, label: 'Anular factura', icon: 'ban', danger: true, reason: i.anulacion ? 'La factura ya está anulada' : '' }], menuLabel: `Más acciones de ${i.numero}`
    });
  });
  return `${o.cards}<h2 class="section-title">${plural(o.list.length, 'factura', 'facturas')}${o.admin ? '' : ' emitidas por usted'}</h2>
    ${M.quickChips('Filtrar facturas por estado', 'm.invFilter', ui.state.invFilter, ['Todas', 'Emitida', 'Pagada parcial', 'Pagada', 'Anulada'].map(s => [s, s]))}
    ${cards('Facturas', items, o.admin ? 'No hay facturas' : 'Usted no ha emitido facturas', 'Las facturas se emiten desde la cuenta de cada estadía.')}${o.page.nav}`;
}

/* ---------- Reportes: un día por tarjeta ---------- */
const reportDays = page => `<h2 class="section-title">Por día</h2>${cards('Ocupación e ingresos por día', page.items.map(d => card({
  title: fmtDate(d.fecha), sub: `Ocupación ${d.porcentaje} % · ${d.ocupadas} de ${d.operativas}`,
  facts: [['Facturado', cash(d.facturado)], ['Recaudado', cash(d.recaudado)], ['Saldo', cash(d.saldo)], ['Pagos recibidos', cash(d.pagos)]]
})))}${page.nav}`;

/* ---------- Administración: orientada a lectura ---------- */
const accordion = (key, title, body) => `<details class="m-section" data-acc="${key}"${ui.state.cfgOpen[key] ? ' open' : ''}><summary>${title}</summary>${body}</details>`;
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.acc; if (k) ui.state.cfgOpen[k] = e.target.open; }, true);
function users(db) {
  const items = db.users.map(u => card({
    cls: u.activo === false ? 'inactive' : '', lead: M.initials(u.nombre, u.nombre.split(' ')[1]), title: esc(u.nombre), sub: `${esc(u.user)} · ${GC.ROLES[u.role]}`,
    chips: badge(u.activo === false ? 'Desactivado' : 'Activo'), primary: btn({ act: 'user.edit', id: u.id, label: 'Editar', icon: 'edit' }),
    menu: [u.activo === false ? { act: 'user.activate', id: u.id, label: 'Reactivar', icon: 'refresh' } : { act: 'user.deactivate', id: u.id, label: 'Desactivar', icon: 'power', danger: true, reason: GC.admin.userBlockReason(db, u.id) }], menuLabel: `Más acciones de ${u.user}`
  }));
  const matrix = Object.entries(GC.ROLES).map(([role, name]) => {
    const list = Object.values(GC.PERMISSIONS);
    return accordion(`role-${role}`, `${name} · ${list.filter(p => p.roles.includes(role)).length} de ${list.length} permisos`,
      `<ul class="perm-rows">${list.map(p => { const yes = p.roles.includes(role); return `<li class="${yes ? 'yes' : 'no'}">${ui.ico(yes ? 'check' : 'x', 16)}<span>${esc(p.label)}</span><b>${yes ? 'Sí' : 'No'}</b></li>`; }).join('')}</ul>`);
  }).join('');
  return `<div class="m-bar"><p class="lead grow">${plural(db.users.length, 'usuario', 'usuarios')}</p>${btn({ act: 'user.new', label: 'Nuevo usuario', icon: 'plus', variant: 'primary' })}</div>
    ${cards('Usuarios', items)}<h2 class="section-title">Matriz de permisos</h2>${matrix}`;
}
function config(db, capacityForm, policyForm) {
  const s = db.settings, A = GC.admin, add = (act, label) => `<div class="m-actions">${btn({ act, label, icon: 'plus' })}</div>`;
  const types = s.tiposHabitacion.map(t => card({
    title: esc(t.nombre), sub: `Capacidad ${t.capacidad}`, facts: [['Tarifa base', cash(t.tarifa)], ['Cargo extra por estadía', t.permiteCargoExtra ? cash(t.cargoExtra) : 'No admite']],
    primary: btn({ act: 'type.edit', id: t.nombre, label: 'Editar', icon: 'edit' }), menu: [{ act: 'type.delete', id: t.nombre, label: 'Eliminar', icon: 'trash', danger: true, reason: A.typeBlockReason(db, t.nombre) }], menuLabel: `Más acciones del tipo ${t.nombre}`
  }));
  const taxes = s.impuestos.map(t => card({
    title: esc(t.nombre), sub: `Tasa ${t.tasa} % · ${t.aplica.map(k => ({ alojamiento: 'Alojamiento', cargo: 'Cargo extra', servicio: 'Servicios' }[k])).join(', ')}`,
    chips: badge(t.activo ? 'Activo' : 'Desactivado'), notes: [ui.pending()], primary: btn({ act: 'tax.edit', id: t.id, label: 'Editar', icon: 'edit' })
  }));
  const catalog = s.servicios.map(x => card({ title: esc(x.nombre), chips: badge(x.activo ? 'Activo' : 'Desactivado'), facts: [['Precio', cash(x.precio)]], primary: btn({ act: 'catalog.edit', id: x.id, label: 'Editar', icon: 'edit' }) }));
  return accordion('types', `Tipos de habitación y tarifas (${types.length})`, cards('Tipos de habitación', types) + add('type.new', 'Nuevo tipo'))
    + accordion('taxes', `Impuestos (${taxes.length})`, cards('Impuestos', taxes) + add('tax.new', 'Nuevo impuesto'))
    + accordion('catalog', `Catálogo de servicios (${catalog.length})`, cards('Catálogo de servicios', catalog) + add('catalog.new', 'Nuevo servicio'))
    + accordion('policies', 'Políticas y textos', policyForm)
    + accordion('capacity', 'Capacidad del hotel', capacityForm);
}
function auditList(list, page) {
  const changes = c => (c && c.length ? `<ul class="changes">${c.map(x => `<li><b>${esc(x.campo)}</b><span><s>${esc(x.antes)}</s> <span aria-hidden="true">→</span><span class="sr-only"> cambió a </span> <strong>${esc(x.despues)}</strong></span></li>`).join('')}</ul>` : '');
  const items = page.items.map(a => `<li><p class="small">${fmtDateTime(a.fecha)} · ${esc(a.usuario)}</p><h3>${esc(a.accion)} · ${esc(a.entidad)}</h3><p>${esc(a.detalle)}</p>${changes(a.cambios)}</li>`);
  return `<p class="small" role="status">${plural(list.length, 'registro', 'registros')}</p>${items.length ? `<ol class="timeline" aria-label="Bitácora de auditoría">${items.join('')}</ol>` : ui.empty('Sin registros para estos filtros')}${page.nav}`;
}
const audit = results => `<p class="small">${ui.ico('lock', 14)} Solo lectura. Se conservan los 2.000 registros más recientes.</p>
  <div class="m-bar">${M.searchField('auditSearch', ui.state.auditQuery, 'Buscar en la auditoría', 'Texto')}${M.filterButton('auditoria')}</div><div id="auditResults">${results}</div>`;
M.registerFilters('auditoria', { clear: { auditUser: '', auditAction: '', auditFrom: '', auditTo: '' }, body: () => {
  const f = GC.admin.auditFacets(), date = (key, label) => ui.field({ label, control: ui.dateInput('', ui.state[key], `data-state="${key}"`) });
  return M.selectFilter('auditUser', 'Usuario', [['', 'Todos'], ...f.usuarios.map(x => [x, x])]) + M.selectFilter('auditAction', 'Acción', [['', 'Todas'], ...f.acciones.map(x => [x, x])]) + date('auditFrom', 'Desde') + date('auditTo', 'Hasta');
} });

document.addEventListener('input', e => {
  if (e.target.id !== 'resSearch') return;
  ui.state.resQuery = e.target.value; ui.state.pages.reservations = 1;
  $('#resResults').innerHTML = reservationResults();
});

Object.assign(M, { panel, reservations, stays, folio, dueBar, rooms, guests, guestResults, availability, calendar, billing, reportDays, users, config, auditList, audit });
})(window);

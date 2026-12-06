(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, M = GC.metrics;
const { esc, money, fmtDate, plural } = GC.util;
const { btn, badge, action } = ui;
Object.assign(ui.state, { mapFloor: '', mapState: '' });

// KPI de altura constante: icono, valor, tendencia o detalle, y definición en un tooltip
function kpi(o) {
  return `<article class="kpi"><div class="kpi-top"><span class="kpi-ic">${ui.ico(o.icon, 18)}</span><h3 class="lbl">${esc(o.label)}</h3>${o.tip ? ui.help(o.tip) : ''}</div>
    <p class="val${o.money ? ' money' : ''}">${o.value}</p><p class="sub">${o.sub || '&nbsp;'}</p></article>`;
}
ui.kpi = kpi;

function guestList(title, items, emptyText) {
  return `<section class="panel"><h2 class="panel-title">${title}</h2>${items.length ? `<ul class="move-list">${items.join('')}</ul>` : `<p class="muted">${emptyText}</p>`}</section>`;
}

function roomInfo(db, r) {
  const st = GC.rooms.statusToday(r), stay = db.stays.find(s => s.habitacionId === r.id && s.estado === 'Activa');
  const next = db.reservations.filter(x => x.habitacionId === r.id && x.estado === 'Pendiente' && x.salida > GC.clock.today()).sort((a, b) => a.entrada.localeCompare(b.entrada))[0];
  let line1 = 'Sin reservas próximas', line2 = '';
  if (st === 'Mantenimiento') { line1 = r.mantenimiento.motivo; line2 = `Hasta el ${fmtDate(r.mantenimiento.hasta)}`; }
  else if (stay) { line1 = GC.guests.name(db, stay.huespedId); line2 = `Salida: ${fmtDate(GC.stays.dueDate(db, stay))}`; }
  else if (next) { line1 = GC.guests.name(db, next.huespedId); line2 = `Llega: ${fmtDate(next.entrada)}`; }
  return { st, stay, line1, line2 };
}
// Mapa compacto: cada habitación es un botón con número, icono y estado; el detalle se abre al pulsarlo
function roomTile(db, r) {
  const i = roomInfo(db, r), text = `Habitación ${r.numero}, ${r.tipo}: ${i.st}. ${i.line1}${i.line2 ? `. ${i.line2}` : ''}`;
  return `<button type="button" class="tile st-${ui.statusClass(i.st)}" data-act="dash.room" data-id="${r.id}" data-tip="${esc(text)}" aria-label="${esc(text)}"><b>${esc(r.numero)}</b><span class="tile-state">${ui.ico(ui.statusIcon(i.st), 13)}<span>${esc(i.st === 'Mantenimiento' ? 'Mant.' : i.st)}</span></span></button>`;
}
function roomModal(id) {
  const db = GC.repo.db, r = db.rooms.find(x => x.id === id), i = roomInfo(db, r);
  const reserve = v => btn({ act: 'dash.reserve', id, label: 'Reservar', icon: 'plus', variant: v, size: 'md' });
  const act = i.st === 'Limpieza' ? btn({ act: 'room.ready', id, label: 'Marcar lista', icon: 'check', variant: 'success', size: 'md' }) + (ui.isPhone() ? reserve('ghost') : '')
    : i.stay ? btn({ act: 'stay.folio', id: i.stay.id, label: 'Ver cuenta', icon: 'wallet', variant: 'primary', size: 'md' })
      : i.st === 'Disponible' ? reserve('primary') : '';
  ui.openModal({ title: `Habitación ${r.numero}`, saveLabel: null, cancelLabel: 'Cerrar', footerExtra: act,
    body: `<div class="chips">${badge(i.st)}</div><dl class="meta"><div><dt>Tipo</dt><dd>${esc(r.tipo)} · capacidad ${r.capacidad}</dd></div><div><dt>Tarifa por noche</dt><dd>${money(r.tarifa)}</dd></div><div><dt>Situación</dt><dd>${esc(i.line1)}${i.line2 ? `<br>${esc(i.line2)}` : ''}</dd></div></dl>` });
}
action('dash.room', null, id => roomModal(id));
action('dash.reserve', 'reservations.manage', id => ui.reservationForm({ habitacionId: id }));
action('go', null, view => ui.go(view));

function greeting() { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'; }

function render() {
  const db = GC.repo.db, d = M.dashboard(db), D = M.DEFINITIONS, u = GC.auth.user();
  const trend = d.tendencia === 0 ? 'Igual que ayer' : `${d.tendencia > 0 ? '▲' : '▼'} ${plural(Math.abs(d.tendencia), 'punto', 'puntos')} frente a ayer`;
  const kpis = [
    kpi({ icon: 'chart', label: 'Ocupación', value: `${d.ocupacion} %`, sub: trend, tip: D.ocupacion }),
    kpi({ icon: 'checkc', label: 'Disponibles', value: d.disponibles, sub: `de ${plural(d.operativas, 'habitación operativa', 'habitaciones operativas')}`, tip: D.disponibles }),
    kpi({ icon: 'users', label: 'Huéspedes en casa', value: d.enCasa, sub: plural(GC.stays.active(db).length, 'estadía activa', 'estadías activas'), tip: D.enCasa }),
    kpi({ icon: 'arrowin', label: 'Llegadas de hoy', value: d.llegadas.length, sub: `${d.llegadas.filter(r => r.estado === 'Pendiente').length} por ingresar`, tip: D.llegadas }),
    kpi({ icon: 'arrowout', label: 'Salidas de hoy', value: d.salidas.length, sub: `${d.salidas.filter(s => s.estado === 'Activa').length} por salir`, tip: D.salidas }),
    ...(d.dinero ? [
      kpi({ icon: 'file', label: 'Saldo de facturas', value: money(d.dinero.saldo), money: true, sub: 'Por cobrar: facturado', tip: D.saldo }),
      kpi({ icon: 'wallet', label: 'Cuentas abiertas', value: money(d.dinero.cuentas), money: true, sub: 'Por cobrar: sin facturar', tip: D.cuentas })
    ] : [
      kpi({ icon: 'wallet', label: 'Recibido en su turno', value: money(d.turno.recibido), money: true, sub: plural(d.turno.pagos.length, 'movimiento hoy', 'movimientos hoy'), tip: D.turno }),
      kpi({ icon: 'file', label: 'Sus facturas de hoy', value: d.turno.facturas.length, sub: 'emitidas por usted', tip: 'Facturas que usted emitió hoy.' })
    ]),
    kpi({ icon: 'sparkle', label: 'Limpieza y mantenimiento', value: `${d.limpieza} / ${d.mantenimiento}`, sub: 'limpieza / mantenimiento', tip: 'Habitaciones en limpieza y en mantenimiento hoy.' })
  ].join('');
  const arrivals = d.llegadas.map(r => `<li><div><b>${esc(GC.guests.name(db, r.huespedId))}</b><span class="small">Hab. ${esc(db.rooms.find(x => x.id === r.habitacionId).numero)} · ${GC.reservations.code(r)}</span></div>
    ${r.estado === 'Pendiente' ? btn({ act: 'stay.checkin', id: r.id, label: 'Check-in', icon: 'arrowin', variant: 'success', reason: GC.stays.checkInBlockReason(db, r) }) : badge(r.estado)}</li>`);
  const departures = d.salidas.map(s => `<li><div><b>${esc(GC.guests.name(db, s.huespedId))}</b><span class="small">Hab. ${esc(db.rooms.find(x => x.id === s.habitacionId).numero)}</span></div>
    ${s.estado === 'Activa' ? btn({ act: 'stay.checkout', id: s.id, label: 'Check-out', icon: 'arrowout' }) : badge('Finalizada')}</li>`);
  const alerts = d.alertas.map(a => `<li class="alert-item ${a.nivel}"><button type="button" data-act="go" data-id="${a.vista}">${ui.ico(a.nivel === 'info' ? 'info' : 'alert', 16)}<span>${esc(a.texto)}</span>${ui.ico('right', 14)}</button></li>`);
  const all = GC.rooms.active(db), allFloors = [...new Set(all.map(r => r.piso))].sort((a, b) => a - b);
  const rooms = all.filter(r => (!ui.state.mapFloor || r.piso === Number(ui.state.mapFloor)) && (!ui.state.mapState || GC.rooms.statusToday(r) === ui.state.mapState));
  const map = allFloors.filter(p => rooms.some(r => r.piso === p)).map(p => `<div class="floor"><h3 class="floor-name">Piso ${p}</h3><div class="rack">${rooms.filter(r => r.piso === p).map(r => roomTile(db, r)).join('')}</div></div>`).join('');
  const mapHead = `<div class="view-head map-head"><h2 class="section-title">Mapa de habitaciones</h2><div class="toolbar">${ui.filter('mapFloor', [['', 'Todos los pisos'], ...allFloors.map(p => [p, `Piso ${p}`])], 'Filtrar el mapa por piso')}
    ${ui.filter('mapState', [['', 'Todos los estados'], ...['Disponible', 'Ocupada', 'Limpieza', 'Mantenimiento'].map(x => [x, `${x} (${all.filter(r => GC.rooms.statusToday(r) === x).length})`])], 'Filtrar el mapa por estado')}</div></div>`;
  if (ui.isPhone()) return ui.m.panel({ d, u, kpis, arrivals, departures, alerts, rooms: all, floors: allFloors, tile: r => roomTile(db, r), hello: greeting(), guestList, perms: permsHTML(u) });
  return `<div class="hello"><h2>${greeting()}, ${esc(u.nombre.split(' ')[0])}</h2><p class="muted">Así está el hotel hoy, ${fmtDate(GC.clock.today())}.</p></div>
    <div class="kpis">${kpis}</div>
    <div class="dash-grid">${guestList('Llegadas de hoy', arrivals, 'No hay llegadas programadas para hoy.')}${guestList('Salidas de hoy', departures, 'No hay salidas programadas para hoy.')}
      <section class="panel"><h2 class="panel-title">Alertas</h2>${alerts.length ? `<ul class="alert-list">${alerts.join('')}</ul>` : '<p class="muted">Sin alertas.</p>'}</section></div>
    ${ui.occupancyChart ? `<section class="panel chart-panel"><h2 class="panel-title">Ocupación de los últimos 7 días</h2>${ui.occupancyChart(d.semana)}</section>` : ''}
    ${mapHead}${map || ui.empty(all.length ? 'Ninguna habitación coincide con los filtros' : 'No hay habitaciones registradas')}
    ${permsHTML(u)}`;
}
const permsHTML = u => `<details class="panel perms"><summary>Permisos de su rol · ${GC.ROLES[u.role]}</summary><div class="perm-list">${Object.entries(GC.PERMISSIONS).map(([k, p]) => `<span class="perm ${GC.auth.can(k) ? 'yes' : 'no'}">${ui.ico(GC.auth.can(k) ? 'check' : 'lock', 13)}<span>${esc(p.label)}</span></span>`).join('')}</div></details>`;
Object.assign(ui, { roomInfo, roomSheet: roomModal });

ui.views.panel = { title: 'Panel', section: 'Inicio', icon: 'grid', render };
})(window);

(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, M = GC.metrics;
const { esc, money, fmtDate, plural } = GC.util;
const { btn, badge, action } = ui;

// KPI de altura constante: icono, valor, tendencia o detalle, y definición en un tooltip
function kpi(o) {
  return `<article class="kpi"><div class="kpi-top"><span class="kpi-ic">${ui.ico(o.icon, 18)}</span><h3 class="lbl">${esc(o.label)}</h3>${o.tip ? ui.help(o.tip) : ''}</div>
    <p class="val${o.money ? ' money' : ''}">${o.value}</p><p class="sub">${o.sub || '&nbsp;'}</p></article>`;
}
ui.kpi = kpi;

function guestList(title, items, emptyText) {
  return `<section class="panel"><h2 class="panel-title">${title}</h2>${items.length ? `<ul class="move-list">${items.join('')}</ul>` : `<p class="muted">${emptyText}</p>`}</section>`;
}

function roomTile(db, r) {
  const st = GC.rooms.statusToday(r), stay = db.stays.find(s => s.habitacionId === r.id && s.estado === 'Activa');
  const next = db.reservations.filter(x => x.habitacionId === r.id && x.estado === 'Pendiente' && x.salida > GC.clock.today()).sort((a, b) => a.entrada.localeCompare(b.entrada))[0];
  let line1 = 'Sin reservas próximas', line2 = '';
  if (st === 'Mantenimiento') { line1 = r.mantenimiento.motivo; line2 = `Hasta el ${fmtDate(r.mantenimiento.hasta)}`; }
  else if (stay) { line1 = GC.guests.name(db, stay.huespedId); line2 = `Salida: ${fmtDate(GC.stays.dueDate(db, stay))}`; }
  else if (next) { line1 = GC.guests.name(db, next.huespedId); line2 = `Llega: ${fmtDate(next.entrada)}`; }
  const act = st === 'Limpieza' ? btn({ act: 'room.ready', id: r.id, label: 'Marcar lista', icon: 'check', variant: 'success' })
    : stay ? btn({ act: 'stay.folio', id: stay.id, label: 'Ver cuenta', icon: 'wallet' })
      : st === 'Disponible' ? btn({ act: 'dash.reserve', id: r.id, label: 'Reservar', icon: 'plus' }) : '';
  return `<article class="tile st-${ui.statusClass(st)}"><div class="tile-top"><h4>${esc(r.numero)}</h4>${badge(st)}</div>
    <p class="small">${esc(r.tipo)} · Capacidad: ${r.capacidad}</p><p class="tile-line" title="${esc(line1)}">${esc(line1)}</p><p class="small tile-line">${esc(line2) || '&nbsp;'}</p><div class="tile-act">${act}</div></article>`;
}
action('dash.reserve', 'reservations.manage', id => ui.reservationForm({ habitacionId: id }));
action('go', null, view => ui.go(view));

function greeting() { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'; }

function render() {
  const db = GC.repo.db, d = M.dashboard(db), D = M.DEFINITIONS, u = GC.auth.user();
  const trend = d.tendencia === 0 ? 'Igual que ayer' : `${d.tendencia > 0 ? '▲' : '▼'} ${Math.abs(d.tendencia)} puntos frente a ayer`;
  const kpis = [
    kpi({ icon: 'chart', label: 'Ocupación', value: `${d.ocupacion} %`, sub: trend, tip: D.ocupacion }),
    kpi({ icon: 'checkc', label: 'Disponibles', value: d.disponibles, sub: `de ${plural(d.operativas, 'habitación operativa', 'habitaciones operativas')}`, tip: D.disponibles }),
    kpi({ icon: 'users', label: 'Huéspedes en casa', value: d.enCasa, sub: plural(GC.stays.active(db).length, 'estadía activa', 'estadías activas'), tip: D.enCasa }),
    kpi({ icon: 'arrowin', label: 'Llegadas de hoy', value: d.llegadas.length, sub: plural(d.llegadas.filter(r => r.estado === 'Pendiente').length, 'por ingresar', 'por ingresar'), tip: D.llegadas }),
    kpi({ icon: 'arrowout', label: 'Salidas de hoy', value: d.salidas.length, sub: plural(d.salidas.filter(s => s.estado === 'Activa').length, 'por salir', 'por salir'), tip: D.salidas }),
    kpi({ icon: 'file', label: 'Saldo de facturas', value: money(d.porCobrar.facturas), money: true, sub: 'Por cobrar: facturado', tip: D.porCobrar }),
    kpi({ icon: 'wallet', label: 'Cuentas abiertas', value: money(d.porCobrar.cuentas), money: true, sub: 'Por cobrar: sin facturar', tip: D.porCobrar }),
    kpi({ icon: 'sparkle', label: 'Limpieza y mantenimiento', value: `${d.limpieza} / ${d.mantenimiento}`, sub: 'limpieza / mantenimiento', tip: 'Habitaciones en limpieza y en mantenimiento hoy.' })
  ].join('');
  const arrivals = d.llegadas.map(r => `<li><div><b>${esc(GC.guests.name(db, r.huespedId))}</b><span class="small">Hab. ${esc(db.rooms.find(x => x.id === r.habitacionId).numero)} · ${GC.reservations.code(r)}</span></div>
    ${r.estado === 'Pendiente' ? btn({ act: 'stay.checkin', id: r.id, label: 'Check-in', icon: 'arrowin', variant: 'success', reason: GC.stays.checkInBlockReason(db, r) }) : badge(r.estado)}</li>`);
  const departures = d.salidas.map(s => `<li><div><b>${esc(GC.guests.name(db, s.huespedId))}</b><span class="small">Hab. ${esc(db.rooms.find(x => x.id === s.habitacionId).numero)}</span></div>
    ${s.estado === 'Activa' ? btn({ act: 'stay.checkout', id: s.id, label: 'Check-out', icon: 'arrowout' }) : badge('Finalizada')}</li>`);
  const alerts = d.alertas.map(a => `<li class="alert-item ${a.nivel}"><button type="button" data-act="go" data-id="${a.vista}">${ui.ico(a.nivel === 'info' ? 'info' : 'alert', 16)}<span>${esc(a.texto)}</span>${ui.ico('right', 14)}</button></li>`);
  const rooms = GC.rooms.active(db), floors = [...new Set(rooms.map(r => r.piso))].sort((a, b) => a - b);
  const map = floors.map(p => `<div class="floor"><h3 class="floor-name">Piso ${p}</h3><div class="rack">${rooms.filter(r => r.piso === p).map(r => roomTile(db, r)).join('')}</div></div>`).join('');
  return `<div class="hello"><h2>${greeting()}, ${esc(u.nombre.split(' ')[0])}</h2><p class="muted">Así está el hotel hoy, ${fmtDate(GC.clock.today())}.</p></div>
    <div class="kpis">${kpis}</div>
    <div class="dash-grid">${guestList('Llegadas de hoy', arrivals, 'No hay llegadas programadas para hoy.')}${guestList('Salidas de hoy', departures, 'No hay salidas programadas para hoy.')}
      <section class="panel"><h2 class="panel-title">Alertas</h2>${alerts.length ? `<ul class="alert-list">${alerts.join('')}</ul>` : '<p class="muted">Sin alertas.</p>'}</section></div>
    ${ui.occupancyChart ? `<section class="panel chart-panel"><h2 class="panel-title">Ocupación de los últimos 7 días</h2>${ui.occupancyChart(d.semana)}</section>` : ''}
    <h2 class="section-title">Mapa de habitaciones</h2>${map || ui.empty('No hay habitaciones registradas')}
    <details class="panel perms"><summary>Permisos de su rol · ${GC.ROLES[u.role]}</summary><div class="perm-list">${Object.entries(GC.PERMISSIONS).map(([k, p]) => `<span class="perm ${GC.auth.can(k) ? 'yes' : 'no'}">${ui.ico(GC.auth.can(k) ? 'check' : 'lock', 13)}<span>${esc(p.label)}</span></span>`).join('')}</div></details>`;
}

ui.views.panel = { title: 'Panel', section: 'Inicio', icon: 'grid', render };
})(window);

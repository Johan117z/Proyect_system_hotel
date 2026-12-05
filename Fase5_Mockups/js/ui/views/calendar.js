/* Calendario de ocupación (habitaciones × días). Cada barra ocupa [entrada, salida): una salida
   y una llegada el mismo día no se pisan. Un hueco libre abre una reserva nueva. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, V = GC.reservations;
const { esc, fmtDate, addDays, dateRange, parseDate, plural } = GC.util;
const { btn, action } = ui;
const DAYS = 14;
Object.assign(ui.state, { calStart: null, calFloor: '', calState: '' });

const start = () => ui.state.calStart || addDays(GC.clock.today(), -2);
const part = (iso, opts) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CO', opts).replace('.', ''); };
const isWeekend = iso => { const [y, m, d] = iso.split('-').map(Number); return [0, 6].includes(new Date(y, m - 1, d).getDay()); };

// Bloques que ocupan una habitación dentro de la ventana visible
function blocks(db, r) {
  const out = [];
  db.reservations.filter(x => x.habitacionId === r.id).forEach(x => {
    if (x.estado === 'Pendiente') out.push({ from: x.entrada, to: x.salida, estado: V.isExpired(x) ? 'Vencida' : 'Pendiente', res: x });
    else if (x.estado === 'En estadía') out.push({ from: x.entrada, to: V.effectiveEnd(x), estado: 'En estadía', res: x });
    else if (x.estado === 'Finalizada') {
      const s = db.stays.find(y => y.reservaId === x.id);
      out.push({ from: s.checkIn, to: s.checkOut > s.checkIn ? s.checkOut : addDays(s.checkIn, 1), estado: 'Finalizada', res: x });
    }
  });
  if (r.mantenimiento) out.push({ from: r.mantenimiento.desde, to: addDays(r.mantenimiento.hasta, 1), estado: 'Mantenimiento' });
  return out;
}

function row(db, r, days) {
  const span = days.length, end = addDays(days[days.length - 1], 1), today = GC.clock.today();
  const list = blocks(db, r).filter(b => b.from < end && b.to > days[0]);
  const cells = days.map((d, i) => {
    const taken = list.some(b => d >= b.from && d < b.to);
    const cls = `cal-cell${isWeekend(d) ? ' weekend' : ''}${d === today ? ' today' : ''}`, pos = `style="grid-column:${i + 2}"`;
    if (taken || d < today || !GC.auth.can('reservations.manage')) return `<span class="${cls}" ${pos}></span>`;
    return `<button type="button" class="${cls}" ${pos} tabindex="-1" data-cell="${i}" data-act="cal.new" data-id="${r.id}|${d}" aria-label="Crear reserva: habitación ${esc(r.numero)}, ${fmtDate(d)}">${ui.ico('plus', 14)}</button>`;
  }).join('');
  const bars = list.map(b => {
    const from = Math.max(0, days.indexOf(b.from < days[0] ? days[0] : b.from)), to = b.to >= end ? span : days.indexOf(b.to);
    const name = b.res ? GC.guests.name(db, b.res.huespedId) : 'Mantenimiento';
    const text = b.res ? `${name} · ${V.code(b.res)} · ${b.estado} · ${fmtDate(b.from)} a ${fmtDate(b.res.estado === 'Finalizada' ? b.to : b.res.salida)}` : `Mantenimiento del ${fmtDate(r.mantenimiento.desde)} al ${fmtDate(r.mantenimiento.hasta)}: ${r.mantenimiento.motivo}`;
    return `<button type="button" class="cal-bar st-${ui.statusClass(b.estado)}${b.from < days[0] ? ' cut-start' : ''}${b.to > end ? ' cut-end' : ''}" style="grid-column:${from + 2}/${to + 2}" data-act="${b.res ? 'res.detail' : 'cal.maint'}" data-id="${b.res ? b.res.id : r.id}" data-tip="${esc(text)}" aria-label="Habitación ${esc(r.numero)}. ${esc(text)}">${ui.ico(ui.statusIcon(b.estado), 13)}<span>${esc(name)}</span></button>`;
  }).join('');
  return `<div class="cal-row" data-room="${r.id}"><div class="cal-name"><b>${esc(r.numero)}</b><small>${esc(r.tipo)}</small></div>${cells}${bars}</div>`;
}

function render() {
  if (ui.isPhone()) return ui.m.calendar({ blocks, row, part });
  const db = GC.repo.db, from = start(), days = dateRange(from, addDays(from, DAYS)), today = GC.clock.today();
  const head = `<div class="cal-row head"><div class="cal-name"><small>Habitación</small></div>${days.map((d, i) => `<div class="cal-day${d === today ? ' today' : ''}" style="grid-column:${i + 2}"><span>${part(d, { weekday: 'short' })}</span><b>${d.slice(8)}</b></div>`).join('')}</div>`;
  const all = GC.rooms.active(db), floors = [...new Set(all.map(r => r.piso))].sort((a, b) => a - b);
  const rooms = all.filter(r => (!ui.state.calFloor || r.piso === Number(ui.state.calFloor)) && (!ui.state.calState || GC.rooms.statusToday(r) === ui.state.calState));
  // Todas las habitaciones en una sola página: se agrupan por piso y el encabezado queda fijo al desplazarse
  const body = floors.filter(p => rooms.some(r => r.piso === p)).map(p => `<div class="cal-floor">Piso ${p}</div>${rooms.filter(r => r.piso === p).map(r => row(db, r, days)).join('')}`).join('');
  return `<div class="view-head"><p class="lead" aria-live="polite">${fmtDate(from)} a ${fmtDate(days[DAYS - 1])} · ${plural(rooms.length, 'habitación', 'habitaciones')}</p>
      <div class="toolbar">${ui.filter('calFloor', [['', 'Todos los pisos'], ...floors.map(p => [p, `Piso ${p}`])], 'Filtrar por piso')}
      ${ui.filter('calState', [['', 'Todos los estados'], ...['Disponible', 'Ocupada', 'Limpieza', 'Mantenimiento'].map(x => [x, `${x} hoy`])], 'Filtrar por estado de hoy')}
      ${btn({ act: 'cal.prev', label: 'Anterior', icon: 'left', size: 'md' })}${btn({ act: 'cal.today', label: 'Hoy', size: 'md' })}${btn({ act: 'cal.next', label: 'Siguiente', icon: 'right', size: 'md' })}
      <input type="date" id="calDate" value="${from}" aria-label="Ir a la fecha" style="width:auto">
      ${btn({ act: 'res.new', label: 'Nueva reserva', icon: 'plus', variant: 'primary', size: 'md' })}</div></div>
    <div class="legend">${['Pendiente', 'En estadía', 'Finalizada', 'Vencida', 'Mantenimiento'].map(ui.badge).join('')}</div>
    ${rooms.length ? `<div class="cal-wrap" role="region" aria-label="Calendario de ocupación" tabindex="0"><div class="cal">${head}${body}</div></div>` : ui.empty(all.length ? 'Ninguna habitación coincide con los filtros' : 'No hay habitaciones activas')}
    <p class="small">Seleccione un espacio libre para crear la reserva. Con el teclado: Tab llega al primer espacio libre y las flechas se desplazan entre espacios.</p>`;
}

// Un solo espacio libre entra en el orden de tabulación; las flechas mueven el foco
function afterRender() {
  const first = ui.$('#view button.cal-cell');
  if (first) first.tabIndex = 0;
}
document.addEventListener('keydown', e => {
  const cell = e.target.closest && e.target.closest('button.cal-cell');
  if (!cell || !/^Arrow/.test(e.key)) return;
  e.preventDefault();
  const rows = [...document.querySelectorAll('#view .cal-row[data-room]')], ri = rows.indexOf(cell.closest('.cal-row')), col = Number(cell.dataset.cell);
  let next = null;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const cells = [...rows[ri].querySelectorAll('button.cal-cell')];
    next = cells[cells.indexOf(cell) + (e.key === 'ArrowRight' ? 1 : -1)];
  } else {
    for (let i = ri + (e.key === 'ArrowDown' ? 1 : -1); i >= 0 && i < rows.length && !next; i += e.key === 'ArrowDown' ? 1 : -1) {
      const cells = [...rows[i].querySelectorAll('button.cal-cell')];
      next = cells.sort((a, b) => Math.abs(a.dataset.cell - col) - Math.abs(b.dataset.cell - col))[0];
    }
  }
  if (next) { cell.tabIndex = -1; next.tabIndex = 0; next.focus(); }
});
document.addEventListener('change', e => { if (e.target.id === 'calDate' && parseDate(e.target.value)) { ui.state.calStart = e.target.value; ui.refresh(); } });

const move = n => { ui.state.calStart = addDays(start(), n); ui.refresh(); };
action('cal.prev', null, () => move(-7));
action('cal.next', null, () => move(7));
action('cal.today', null, () => { ui.state.calStart = null; ui.refresh(); });
action('cal.new', 'reservations.manage', key => { const [room, date] = String(key).split('|'); ui.reservationForm({ habitacionId: Number(room), entrada: date, salida: addDays(date, 1) }); });
action('cal.maint', null, id => { const r = GC.repo.db.rooms.find(x => x.id === id); ui.toast(`Habitación ${r.numero} en mantenimiento del ${fmtDate(r.mantenimiento.desde)} al ${fmtDate(r.mantenimiento.hasta)}: ${r.mantenimiento.motivo}`, 'info'); });

ui.views.calendario = { title: 'Calendario', section: 'Planeación', icon: 'gantt', render, afterRender };
})(window);

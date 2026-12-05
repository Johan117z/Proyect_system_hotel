(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, V = GC.reservations;
const { esc, money, fmtDate, plural, addDays } = GC.util;
const { btn, badge, field, input, select, dateInput, action } = ui;
ui.state.avail = null;

const query = () => ui.state.avail || { entrada: GC.clock.today(), salida: addDays(GC.clock.today(), 1), huespedes: '', tipo: '' };

action('avail.reserve', 'reservations.manage', id => { const a = query(); ui.reservationForm({ habitacionId: id, entrada: a.entrada, salida: a.salida, huespedes: Number(a.huespedes) || 1 }); });
action('avail.quote', null, id => {
  const db = GC.repo.db, a = query(), r = db.rooms.find(x => x.id === id);
  ui.openModal({ title: `Cotización · habitación ${r.numero}`, saveLabel: null, cancelLabel: 'Cerrar', body: `<p class="muted">${fmtDate(a.entrada)} a ${fmtDate(a.salida)}</p><div class="quote">${ui.quoteHTML(V.quote(db, r, a.entrada, a.salida))}</div>` });
});

function results() {
  const db = GC.repo.db, a = query();
  const errors = V.validateRange(a.entrada, a.salida);
  if (Object.keys(errors).length) return `<div class="notice error" role="alert">${ui.ico('alert', 16)}<span>${esc(Object.values(errors)[0])}</span></div>`;
  const list = V.availability(db, a.entrada, a.salida, { huespedes: a.huespedes, tipo: a.tipo });
  const free = list.filter(x => x.disponible).length;
  const page = ui.paginate('availability', list);
  if (ui.isPhone()) return ui.m.availability(a, free, page);
  const rows = page.items.map(x => {
    const q = x.cotizacion, r = x.room;
    return { cells: [`<strong class="room-no">${esc(r.numero)}</strong><div class="small">${esc(r.tipo)} · capacidad ${r.capacidad}</div>`,
      badge(x.disponible ? 'Disponible' : 'No disponible') + (x.motivo ? `<div class="small">${esc(x.motivo)}</div>` : ''),
      badge(x.estadoHoy),
      x.disponible ? `<b>${money(q.total)}</b><div class="small">Alojamiento ${money(q.alojamiento)}</div>${q.cargoExtra ? `<div class="small">Cargo extra ${money(q.cargoExtra)}</div>` : ''}` : '—',
      x.disponible ? ui.rowActions(btn({ act: 'avail.reserve', id: r.id, label: 'Reservar', icon: 'calendar', variant: 'primary' }) + btn({ act: 'avail.quote', id: r.id, icon: 'file', tip: 'Ver desglose de la cotización', aria: `Ver desglose de la habitación ${r.numero}` })) : ''] };
  });
  const n = GC.util.diffDays(a.entrada, a.salida);
  return `<p class="small" role="status">${plural(free, 'habitación disponible', 'habitaciones disponibles')} del ${fmtDate(a.entrada)} al ${fmtDate(a.salida)} (${plural(n, 'noche', 'noches')}). La habitación queda libre el día de salida.</p>` +
    ui.table({ label: 'Resultado de disponibilidad', cols: [{ h: 'Habitación' }, { h: 'Disponibilidad en las fechas' }, { h: 'Estado hoy', tab: false }, { h: 'Total estimado', num: true }, { h: '', actions: true }], rows, empty: 'Ninguna habitación cumple los filtros', emptyHint: 'Pruebe con menos huéspedes u otro tipo.' }) + page.nav;
}

function render() {
  const a = query(), db = GC.repo.db;
  return `<form id="availForm" class="panel filters" novalidate>
      ${field({ label: 'Fecha de entrada', control: dateInput('entrada', a.entrada) })}
      ${field({ label: 'Fecha de salida', control: dateInput('salida', a.salida) })}
      ${field({ label: 'Huéspedes', control: input('huespedes', a.huespedes, `type="number" inputmode="numeric" min="1" max="${db.settings.capacidad.capacidadMaxima}" placeholder="Cualquiera"`) })}
      ${field({ label: 'Tipo', control: select('tipo', [['', 'Todos los tipos'], ...db.settings.tiposHabitacion.map(t => [t.nombre, t.nombre])], a.tipo) })}
      <button class="btn btn-primary" type="submit">${ui.ico('search', 15)}<span>Consultar</span></button>
    </form><div id="availResults">${results()}</div>`;
}
document.addEventListener('submit', e => {
  if (e.target.id !== 'availForm') return;
  e.preventDefault();
  const f = e.target;
  ui.state.avail = { entrada: f.entrada.value, salida: f.salida.value, huespedes: f.huespedes.value, tipo: f.tipo.value };
  ui.state.pages.availability = 1;
  ui.$('#availResults').innerHTML = results();
});

ui.views.disponibilidad = { title: 'Disponibilidad', section: 'Planeación', icon: 'search', render };
})(window);

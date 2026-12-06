/* Búsqueda global (Ctrl+K): huéspedes, reservas y habitaciones. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui;
const { esc, norm, fmtDate } = GC.util;

function find(q) {
  const db = GC.repo.db, n = norm(q);
  if (!n) return [];
  const guests = GC.guests.search(db, q, true).slice(0, 5).map(g => ({ group: 'Huéspedes', icon: 'user', title: GC.guests.fullName(g), sub: `${g.tipoDoc} ${g.documento}${g.activo === false ? ' · desactivado' : ''}`, run: () => { ui.state.guestQuery = g.documento; ui.state.showInactiveGuests = g.activo === false; ui.go('huespedes'); } }));
  const res = db.reservations.filter(r => norm(`${GC.reservations.code(r)} ${GC.guests.name(db, r.huespedId)}`).includes(n)).sort((a, b) => b.entrada.localeCompare(a.entrada)).slice(0, 6)
    .map(r => ({ group: 'Reservas', icon: 'calendar', title: `${GC.reservations.code(r)} · ${GC.guests.name(db, r.huespedId)}`, sub: `${r.estado} · ${fmtDate(r.entrada)} a ${fmtDate(r.salida)}`, run: () => { ui.go('reservas'); ui.reservationDetail(r.id); } }));
  const rooms = GC.rooms.search(db, q.replace(/^hab(itaci[oó]n)?\.?\s*/i, '')).slice(0, 5).map(r => {
    const stay = db.stays.find(s => s.habitacionId === r.id && s.estado === 'Activa');
    return { group: 'Habitaciones', icon: 'bed', title: `Habitación ${r.numero}`, sub: `${r.tipo} · ${GC.rooms.statusToday(r)}${stay ? ` · ${GC.guests.name(db, stay.huespedId)}` : ''}`, run: () => { if (stay) { ui.go('estadias'); ui.folioModal(stay.id); } else if (ui.isPhone()) { ui.go('habitaciones'); ui.roomSheet(r.id); } else ui.go('calendario'); } };
  });
  return [...guests, ...res, ...rooms];
}

function open() {
  if (!GC.auth.user() || ui.hasModal()) return;
  let results = [], index = 0;
  ui.openModal({
    title: ui.isPhone() ? 'Buscar' : 'Búsqueda global', saveLabel: null, cancelLabel: 'Cerrar', full: true, autofocus: true,
    body: '<input name="q" type="text" role="combobox" aria-expanded="true" aria-controls="searchList" aria-autocomplete="list" aria-label="Buscar huésped, reserva o habitación" placeholder="Huésped, reserva o habitación" autocomplete="off"><ul class="search-results" id="searchList" role="listbox" aria-label="Resultados"></ul>',
    onOpen: f => {
      const list = ui.$('#searchList');
      const choose = i => { const r = results[i]; if (!r) return; ui.closeModal(); r.run(); };
      const paint = () => {
        let group = '';
        list.innerHTML = results.map((r, i) => `${r.group !== group ? `<li class="group" role="presentation">${group = r.group}</li>` : ''}<li role="option" id="opt${i}" data-i="${i}" aria-selected="${i === index}">${ui.ico(r.icon, 18)}<span>${esc(r.title)}<small>${esc(r.sub)}</small></span></li>`).join('')
          || `<li class="muted" role="presentation">${f.q.value.trim() ? 'Sin resultados.' : 'Escriba un nombre, documento, código de reserva o número de habitación.'}</li>`;
        if (results.length) { f.q.setAttribute('aria-activedescendant', `opt${index}`); ui.$(`#opt${index}`).scrollIntoView({ block: 'nearest' }); } else f.q.removeAttribute('aria-activedescendant');
      };
      f.q.addEventListener('input', () => { results = find(f.q.value.trim()); index = 0; paint(); });
      f.q.addEventListener('keydown', e => {
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && results.length) { e.preventDefault(); index = (index + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length; paint(); }
        else if (e.key === 'Enter') { e.preventDefault(); choose(index); }
      });
      list.addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) choose(Number(li.dataset.i)); });
      paint();
    }
  });
}
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && GC.auth.session) { e.preventDefault(); open(); } });
Object.assign(ui, { openSearch: open, globalSearch: find });
})(window);

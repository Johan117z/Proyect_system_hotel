(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, R = GC.rooms;
const { esc, money, fmtDate, plural } = GC.util;
const { btn, menu, badge, table, field, input, select, dateInput, check, action } = ui;
ui.state.showInactiveRooms = false;

function roomForm(id) {
  const db = GC.repo.db, r = id ? db.rooms.find(x => x.id === id) : null;
  const types = db.settings.tiposHabitacion, base = r || Object.assign({ piso: 1 }, types[0], { tipo: types[0].nombre });
  const body = `<div class="form-grid">
    ${field({ label: 'Número de habitación *', control: input('numero', r && r.numero, `inputmode="numeric" maxlength="5" ${r ? 'readonly' : ''}`) })}
    ${field({ label: 'Piso *', control: input('piso', base.piso, 'type="number" min="1" max="99"') })}
    ${field({ label: 'Tipo *', control: select('tipo', types.map(t => [t.nombre, t.nombre]), base.tipo) })}
    ${field({ label: 'Capacidad (huéspedes) *', control: input('capacidad', base.capacidad, 'type="number" min="1" max="255"') })}
    ${field({ label: 'Tarifa por noche (COP) *', control: input('tarifa', base.tarifa, 'type="number" min="1" step="0.01"') })}
    ${field({ label: 'Cargo extra por estadía (COP)', control: input('cargoExtra', base.cargoExtra || 0, 'type="number" min="0" step="0.01"'), hint: 'Se cobra una sola vez por estadía, sin importar las noches.' })}
    ${field({ label: 'Concepto del cargo extra', control: input('cargoExtraConcepto', base.cargoExtraConcepto, 'maxlength="60"'), span: true })}
  </div>`;
  const data = f => ({ numero: f.numero.value, piso: f.piso.value, tipo: f.tipo.value, capacidad: f.capacidad.value, tarifa: f.tarifa.value, cargoExtra: f.cargoExtra.value, cargoExtraConcepto: f.cargoExtraConcepto.value });
  const sync = f => {
    const t = R.typeOf(db, f.tipo.value);
    [f.cargoExtra, f.cargoExtraConcepto].forEach(el => { el.readOnly = !t.permiteCargoExtra; });
    if (!t.permiteCargoExtra) { f.cargoExtra.value = 0; f.cargoExtraConcepto.value = ''; }
  };
  ui.openModal({
    title: r ? `Editar habitación ${r.numero}` : 'Nueva habitación', body,
    validate: f => R.validate(GC.repo.db, data(f), id),
    onOpen: f => {
      sync(f);
      f.tipo.addEventListener('change', () => {
        const t = R.typeOf(db, f.tipo.value);
        if (!r) { f.capacidad.value = t.capacidad; f.tarifa.value = t.tarifa; f.cargoExtra.value = t.cargoExtra; f.cargoExtraConcepto.value = t.cargoExtraConcepto; }
        sync(f);
      });
    },
    onSave: f => ui.submit(() => R.save(data(f), id), x => `Habitación ${x.numero} ${id ? 'actualizada' : 'creada'}`)
  });
}

function maintenanceForm(id) {
  const db = GC.repo.db, r = db.rooms.find(x => x.id === id), m = r.mantenimiento || { desde: GC.clock.today(), hasta: GC.clock.today(), motivo: '' };
  const data = f => ({ desde: f.desde.value, hasta: f.hasta.value, motivo: f.motivo.value });
  ui.openModal({
    title: `Mantenimiento · habitación ${r.numero}`,
    body: `<p class="muted">La habitación solo se bloquea entre estas dos fechas, incluidas ambas.</p><div class="form-grid">
      ${field({ label: 'Desde *', control: dateInput('desde', m.desde) })}${field({ label: 'Hasta *', control: dateInput('hasta', m.hasta) })}
      ${field({ label: 'Motivo *', control: input('motivo', m.motivo, 'maxlength="120"'), span: true })}</div>`,
    saveLabel: 'Programar',
    validate: f => R.validateMaintenance(GC.repo.db, id, data(f)),
    onSave: f => ui.submit(() => R.setMaintenance(id, data(f)), `Mantenimiento programado en la habitación ${r.numero}`)
  });
}

action('room.new', 'rooms.manage', () => roomForm());
action('room.edit', 'rooms.manage', id => roomForm(id));
action('room.maint', 'rooms.manage', id => maintenanceForm(id));
action('room.maintEnd', 'rooms.manage', id => ui.confirmModal({ title: 'Finalizar mantenimiento', message: 'Si el trabajo ya había iniciado, la habitación quedará en Limpieza.', confirmLabel: 'Finalizar', onConfirm: () => ui.submit(() => R.endMaintenance(id), 'Mantenimiento finalizado') }));
action('room.ready', 'rooms.clean', id => ui.attempt(() => R.markReady(id), 'Habitación lista: ahora está Disponible'));
action('room.deactivate', 'rooms.manage', id => { const r = GC.repo.db.rooms.find(x => x.id === id); ui.confirmModal({ title: 'Desactivar habitación', message: `La habitación <b>${esc(r.numero)}</b> dejará de ofrecerse. Su historial se conserva y puede reactivarla.`, confirmLabel: 'Desactivar', danger: true, onConfirm: () => ui.submit(() => R.setActive(id, false), `Habitación ${r.numero} desactivada`) }); });
action('room.activate', 'rooms.manage', id => ui.attempt(() => R.setActive(id, true), 'Habitación reactivada'));
action('room.delete', 'rooms.manage', id => { const r = GC.repo.db.rooms.find(x => x.id === id); ui.confirmModal({ title: 'Eliminar habitación', message: `La habitación <b>${esc(r.numero)}</b> no tiene registros asociados. Se eliminará de forma definitiva.`, confirmLabel: 'Eliminar', danger: true, onConfirm: () => ui.submit(() => R.remove(id), `Habitación ${r.numero} eliminada`) }); });

function actions(db, r) {
  if (r.activo === false) return btn({ act: 'room.activate', id: r.id, label: 'Reactivar', icon: 'refresh' }) +
    menu([{ act: 'room.delete', id: r.id, label: 'Eliminar', icon: 'trash', danger: true, reason: R.deleteBlockReason(db, r.id) }], `Más acciones de la habitación ${r.numero}`);
  const cleaning = R.statusToday(r) === 'Limpieza';
  const primary = cleaning ? btn({ act: 'room.ready', id: r.id, label: 'Marcar lista', icon: 'check', variant: 'success' }) : btn({ act: 'room.edit', id: r.id, label: 'Editar', icon: 'edit' });
  return primary + menu([
    cleaning && { act: 'room.edit', id: r.id, label: 'Editar', icon: 'edit' },
    { act: 'room.maint', id: r.id, label: r.mantenimiento ? 'Cambiar mantenimiento' : 'Programar mantenimiento', icon: 'wrench' },
    r.mantenimiento && { act: 'room.maintEnd', id: r.id, label: 'Finalizar mantenimiento', icon: 'check' },
    { act: 'room.deactivate', id: r.id, label: 'Desactivar', icon: 'power', reason: R.deactivateBlockReason(db, r.id) },
    { act: 'room.delete', id: r.id, label: 'Eliminar', icon: 'trash', danger: true, reason: R.deleteBlockReason(db, r.id) }
  ], `Más acciones de la habitación ${r.numero}`);
}

function render() {
  const db = GC.repo.db, all = db.rooms.slice().sort(GC.util.byNumber);
  const list = all.filter(r => ui.state.showInactiveRooms || r.activo !== false);
  const rows = list.map(r => {
    const st = r.activo === false ? 'Desactivado' : R.statusToday(r);
    const m = r.mantenimiento && r.mantenimiento.hasta >= GC.clock.today() ? `<div class="small">Mantenimiento ${fmtDate(r.mantenimiento.desde)} a ${fmtDate(r.mantenimiento.hasta)}: ${esc(r.mantenimiento.motivo)}</div>` : '';
    return { cls: r.activo === false ? 'inactive' : '', cells: [`<strong class="room-no">${esc(r.numero)}</strong>`, r.piso, esc(r.tipo), plural(r.capacidad, 'huésped', 'huéspedes'), money(r.tarifa),
      r.cargoExtra ? `${money(r.cargoExtra)}<div class="small">por estadía</div>` : '—', badge(st) + m, ui.rowActions(actions(db, r))] };
  });
  return `<div class="view-head"><p class="lead">${plural(R.active(db).length, 'habitación activa', 'habitaciones activas')}</p>
      <div class="toolbar"><label class="inline-check"><input type="checkbox" data-state="showInactiveRooms"${ui.state.showInactiveRooms ? ' checked' : ''}> Ver desactivadas</label>
      ${btn({ act: 'room.new', label: 'Nueva habitación', icon: 'plus', variant: 'primary', size: 'md' })}</div></div>
    ${table({ label: 'Habitaciones', cols: [{ h: 'Número' }, { h: 'Piso', num: true }, { h: 'Tipo' }, { h: 'Capacidad', num: true }, { h: 'Tarifa por noche', num: true }, { h: 'Cargo extra', num: true }, { h: 'Estado hoy' }, { h: '', actions: true }], rows, empty: 'No hay habitaciones registradas' })}`;
}

ui.views.habitaciones = { title: 'Habitaciones', section: 'Operación', icon: 'bed', render };
})(window);

(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, R = GC.rooms;
const { esc, money, fmtDate, plural } = GC.util;
const { btn, menu, badge, table, field, input, select, dateInput, check, action } = ui;
Object.assign(ui.state, { showInactiveRooms: false, roomFloor: '', roomState: '' });

const FIELDS = [['capacidad', 'Capacidad (huéspedes)'], ['tarifa', 'Tarifa por noche (COP)'], ['cargoExtra', 'Cargo extra por estadía (COP)']];

function roomForm(id) {
  const db = GC.repo.db, r = id ? db.rooms.find(x => x.id === id) : null;
  const types = db.settings.tiposHabitacion, limits = db.settings.capacidad;
  const floorList = r ? [r.piso] : R.floors(db);
  const firstFree = floorList.find(p => R.freeNumbers(db, p).length);
  if (!r && !firstFree) return ui.toast('Todos los pisos están completos. Un administrador puede ampliar la capacidad del hotel.', 'warn');
  const wanted = Number(ui.state.roomFloor);
  const base = r || Object.assign({}, types[0], { piso: wanted && R.freeNumbers(db, wanted).length ? wanted : firstFree, tipo: types[0].nombre });
  const own = k => (r ? R.isOwn(db, r, k) : false);
  const numbers = piso => (r ? [[r.numero, r.numero]] : R.freeNumbers(db, piso).map(n => [n, n]));
  const first = piso => (numbers(piso)[0] || [''])[0];
  // Cada valor heredado se muestra bloqueado; para cambiarlo hay que marcar la sobrescritura
  const inherited = ([k, label]) => `<div class="field inherit"><label><span>${label}</span>${k === 'capacidad'
      ? input(k, base[k], `type="number" min="1" max="${limits.capacidadMaxima}"`) : ui.moneyInput(k, base[k] || 0)}</label>
    <label class="override"><input type="checkbox" name="propio_${k}"${own(k) ? ' checked' : ''}><span>Sobrescribir el valor del tipo</span></label><small class="hint origin"></small></div>`;
  const body = `<div class="form-grid">
    ${field({ label: 'Piso *', control: select('piso', floorList.map(p => [p, `Piso ${p}${!r && !R.freeNumbers(db, p).length ? ' (completo)' : ''}`]), base.piso, r ? 'disabled' : '') })}
    ${field({ label: 'Número de habitación *', control: select('numero', numbers(base.piso), r ? r.numero : first(base.piso), r ? 'disabled' : ''), hint: r ? 'El número y el piso no cambian.' : 'Se sugiere el primero libre del piso.' })}
    <div class="span2">${field({ label: 'Tipo *', control: select('tipo', types.map(t => [t.nombre, t.nombre]), base.tipo) })}</div>
    <div class="form-grid three span2">${FIELDS.map(inherited).join('')}</div>
    <div class="span2">${field({ label: 'Concepto del cargo extra', control: input('cargoExtraConcepto', base.cargoExtraConcepto, 'maxlength="60"'), hint: 'El cargo extra se cobra una sola vez por estadía.' })}</div>
  </div>`;
  const data = f => ({ numero: f.numero.value, piso: f.piso.value, tipo: f.tipo.value, capacidad: f.capacidad.value, tarifa: ui.amount(f.tarifa), cargoExtra: ui.amount(f.cargoExtra) || 0, cargoExtraConcepto: f.cargoExtraConcepto.value,
    propio: { capacidad: f.propio_capacidad.checked, tarifa: f.propio_tarifa.checked, cargoExtra: f.propio_cargoExtra.checked } });
  const sync = f => {
    const t = R.typeOf(db, f.tipo.value);
    FIELDS.forEach(([k]) => {
      const box = f.elements[`propio_${k}`], el = f.elements[k], allowed = k !== 'cargoExtra' || t.permiteCargoExtra;
      box.disabled = !allowed;
      if (!allowed) box.checked = false;
      el.readOnly = !box.checked;
      if (!box.checked) { if (k === 'capacidad') el.value = t[k]; else ui.setAmount(el, t[k] || 0); }
      const wrap = el.closest('.field'), shown = k === 'capacidad' ? t[k] : money(t[k] || 0);
      wrap.querySelector('.origin').textContent = !allowed ? `El tipo ${t.nombre} no admite cargo extra.` : box.checked ? `Valor propio. El tipo ${t.nombre} tiene ${shown}.` : `Heredado del tipo ${t.nombre}.`;
      wrap.classList.toggle('own', box.checked);
    });
    const extraOwn = f.propio_cargoExtra.checked;
    f.cargoExtraConcepto.readOnly = !extraOwn;
    if (!extraOwn) f.cargoExtraConcepto.value = t.cargoExtraConcepto || '';
  };
  ui.openModal({
    title: r ? `Editar habitación ${r.numero}` : 'Nueva habitación', body, wide: true,
    validate: f => R.validate(GC.repo.db, data(f), id),
    onOpen: f => {
      sync(f);
      f.addEventListener('change', e => {
        if (e.target === f.piso) f.numero.innerHTML = ui.options(numbers(Number(f.piso.value)), first(Number(f.piso.value)));
        if (e.target === f.tipo || /^propio_/.test(e.target.name)) sync(f);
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
action('room.ready', 'rooms.clean', id => { ui.closeModal(); ui.attempt(() => R.markReady(id), 'Habitación lista: ahora está Disponible'); });
action('room.deactivate', 'rooms.manage', id => { const r = GC.repo.db.rooms.find(x => x.id === id); ui.confirmModal({ title: 'Desactivar habitación', message: `La habitación <b>${esc(r.numero)}</b> dejará de ofrecerse. Su historial se conserva y puede reactivarla.`, confirmLabel: 'Desactivar', danger: true, onConfirm: () => ui.submit(() => R.setActive(id, false), `Habitación ${r.numero} desactivada`) }); });
action('room.activate', 'rooms.manage', id => ui.attempt(() => R.setActive(id, true), 'Habitación reactivada'));
action('room.delete', 'rooms.manage', id => { const r = GC.repo.db.rooms.find(x => x.id === id); ui.confirmModal({ title: 'Eliminar habitación', message: `La habitación <b>${esc(r.numero)}</b> no tiene registros asociados. Se eliminará de forma definitiva.`, confirmLabel: 'Eliminar', danger: true, onConfirm: () => ui.submit(() => R.remove(id), `Habitación ${r.numero} eliminada`) }); });

// Misma estructura en todas las filas: "Editar" a la vista y el resto en el menú, con el motivo si no aplica
function actions(db, r) {
  const off = r.activo === false, st = off ? '' : R.statusToday(r);
  const asleep = off ? 'Reactive la habitación primero' : '';
  const items = [
    off ? { act: 'room.activate', id: r.id, label: 'Reactivar', icon: 'refresh' } : { act: 'room.ready', id: r.id, label: 'Marcar lista', icon: 'check', reason: st === 'Limpieza' ? '' : 'Solo aplica a una habitación en Limpieza' },
    { act: 'room.maint', id: r.id, label: r.mantenimiento ? 'Cambiar mantenimiento' : 'Programar mantenimiento', icon: 'wrench', reason: asleep },
    { act: 'room.maintEnd', id: r.id, label: 'Finalizar mantenimiento', icon: 'check', reason: asleep || (r.mantenimiento ? '' : 'No tiene mantenimiento programado') },
    { act: 'room.deactivate', id: r.id, label: 'Desactivar', icon: 'power', reason: off ? 'Ya está desactivada' : R.deactivateBlockReason(db, r.id) },
    { act: 'room.delete', id: r.id, label: 'Eliminar', icon: 'trash', danger: true, reason: R.deleteBlockReason(db, r.id) }
  ];
  return btn({ act: 'room.edit', id: r.id, label: 'Editar', icon: 'edit', reason: asleep }) + menu(items, `Más acciones de la habitación ${r.numero}`);
}

function manageItems(db, r) {
  const off = r.activo === false, asleep = off ? 'Reactive la habitación primero' : '';
  return [off ? { act: 'room.activate', id: r.id, label: 'Reactivar', icon: 'refresh' } : { act: 'room.edit', id: r.id, label: 'Editar', icon: 'edit' },
    { act: 'room.maint', id: r.id, label: r.mantenimiento ? 'Cambiar mantenimiento' : 'Programar mantenimiento', icon: 'wrench', reason: asleep },
    { act: 'room.maintEnd', id: r.id, label: 'Finalizar mantenimiento', icon: 'check', reason: asleep || (r.mantenimiento ? '' : 'No tiene mantenimiento programado') },
    { act: 'room.deactivate', id: r.id, label: 'Desactivar', icon: 'power', reason: off ? 'Ya está desactivada' : R.deactivateBlockReason(db, r.id) },
    { act: 'room.delete', id: r.id, label: 'Eliminar', icon: 'trash', danger: true, reason: R.deleteBlockReason(db, r.id) }];
}

function render() {
  const db = GC.repo.db, s = ui.state, all = db.rooms.slice().sort(GC.util.byNumber);
  const list = all.filter(r => (s.showInactiveRooms || r.activo !== false) && (!s.roomFloor || r.piso === Number(s.roomFloor)) && (!s.roomState || (r.activo !== false && R.statusToday(r) === s.roomState)));
  if (ui.isPhone()) return ui.m.rooms({ db, all, list, manageItems });
  const page = ui.paginate('rooms', list);
  const own = (r, k) => (R.isOwn(db, r, k) ? '<div class="small own-mark">Valor propio</div>' : '');
  const rows = page.items.map(r => {
    const st = r.activo === false ? 'Desactivado' : R.statusToday(r);
    const m = r.mantenimiento && r.mantenimiento.hasta >= GC.clock.today() ? `<div class="small">Mantenimiento ${fmtDate(r.mantenimiento.desde)} a ${fmtDate(r.mantenimiento.hasta)}: ${esc(r.mantenimiento.motivo)}</div>` : '';
    return { cls: r.activo === false ? 'inactive' : '', cells: [`<strong class="room-no">${esc(r.numero)}</strong><div class="small">Piso ${r.piso}</div>`,
      `${esc(r.tipo)}<div class="small">Capacidad: ${r.capacidad}</div>${own(r, 'capacidad')}`, money(r.tarifa) + own(r, 'tarifa'),
      r.cargoExtra ? `${money(r.cargoExtra)}<div class="small">por estadía</div>${own(r, 'cargoExtra')}` : '—', badge(st) + (st === 'Limpieza' ? `<div class="state-action">${btn({ act: 'room.ready', id: r.id, label: 'Marcar lista', icon: 'check', variant: 'success' })}</div>` : '') + m, ui.rowActions(actions(db, r))] };
  });
  const floorsUsed = [...new Set(all.map(r => r.piso))].sort((a, b) => a - b);
  return `<div class="view-head"><p class="lead">${plural(list.length, 'habitación', 'habitaciones')} · ${plural(R.active(db).length, 'activa', 'activas')} en el hotel</p>
      <div class="toolbar">${ui.filter('roomFloor', [['', 'Todos los pisos'], ...floorsUsed.map(p => [p, `Piso ${p}`])], 'Filtrar por piso')}
      ${ui.filter('roomState', [['', 'Todos los estados'], ...['Disponible', 'Ocupada', 'Limpieza', 'Mantenimiento'].map(x => [x, x])], 'Filtrar por estado')}
      <label class="inline-check"><input type="checkbox" data-state="showInactiveRooms"${s.showInactiveRooms ? ' checked' : ''}> Ver desactivadas</label>
      ${btn({ act: 'room.new', label: 'Nueva habitación', icon: 'plus', variant: 'primary', size: 'md' })}</div></div>
    ${table({ label: 'Habitaciones', cols: [{ h: 'Habitación' }, { h: 'Tipo' }, { h: 'Tarifa por noche', num: true }, { h: 'Cargo extra', num: true, tab: false }, { h: 'Estado hoy' }, { h: '', actions: true }], rows, empty: 'No hay habitaciones para estos filtros' })}${page.nav}`;
}

ui.views.habitaciones = { title: 'Habitaciones', section: 'Operación', icon: 'bed', render };
})(window);

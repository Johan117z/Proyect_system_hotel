/* Vistas de administración: usuarios, tarifas y configuración, auditoría. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, A = GC.admin;
const { esc, money, fmtDateTime, plural } = GC.util;
const { btn, menu, badge, table, field, input, select, check, action } = ui;
Object.assign(ui.state, { auditQuery: '', auditUser: '', auditAction: '', auditFrom: '', auditTo: '' });

/* ---------- Usuarios ---------- */
function userForm(id) {
  const u = id ? GC.repo.db.users.find(x => x.id === id) : null;
  const data = f => ({ nombre: f.nombre.value, user: f.user.value, role: f.role.value, pass: f.pass.value });
  ui.openModal({
    title: u ? `Editar usuario ${u.user}` : 'Nuevo usuario',
    body: `<div class="form-grid">${field({ label: 'Nombre completo *', control: input('nombre', u && u.nombre, 'maxlength="60"'), span: true })}
      ${field({ label: 'Usuario *', control: input('user', u && u.user, `maxlength="20" autocomplete="off" ${u ? 'readonly' : ''}`) })}
      ${field({ label: 'Rol *', control: select('role', Object.entries(GC.ROLES), u ? u.role : 'recepcion') })}
      ${field({ label: u ? 'Nueva clave (opcional)' : 'Clave *', control: input('pass', '', 'type="password" autocomplete="new-password" maxlength="60"'), span: true, hint: 'Mínimo 8 caracteres. En esta demostración las claves se guardan en el navegador y no son seguras.' })}</div>`,
    validate: f => A.validateUser(GC.repo.db, data(f), id),
    onSave: f => ui.submit(() => A.saveUser(data(f), id), x => `Usuario ${x.user} ${id ? 'actualizado' : 'creado'}`)
  });
}
action('user.new', 'users.manage', () => userForm());
action('user.edit', 'users.manage', id => userForm(id));
action('user.deactivate', 'users.manage', id => { const u = GC.repo.db.users.find(x => x.id === id); ui.confirmModal({ title: 'Desactivar usuario', message: `<b>${esc(u.user)}</b> no podrá iniciar sesión. Sus registros de auditoría se conservan.`, confirmLabel: 'Desactivar', danger: true, onConfirm: () => ui.submit(() => A.setUserActive(id, false), 'Usuario desactivado') }); });
action('user.activate', 'users.manage', id => ui.attempt(() => A.setUserActive(id, true), 'Usuario reactivado'));

function viewUsers() {
  const db = GC.repo.db;
  const rows = db.users.map(u => ({ cls: u.activo === false ? 'inactive' : '', cells: [`<strong>${esc(u.nombre)}</strong>`, esc(u.user), GC.ROLES[u.role], badge(u.activo === false ? 'Desactivado' : 'Activo'),
    ui.rowActions(btn({ act: 'user.edit', id: u.id, label: 'Editar', icon: 'edit' }) + menu([u.activo === false ? { act: 'user.activate', id: u.id, label: 'Reactivar', icon: 'refresh' } : { act: 'user.deactivate', id: u.id, label: 'Desactivar', icon: 'power', danger: true, reason: A.userBlockReason(db, u.id) }], `Más acciones de ${u.user}`))] }));
  const matrix = Object.values(GC.PERMISSIONS).map(p => ({ cells: [esc(p.label), ...Object.keys(GC.ROLES).map(r => p.roles.includes(r) ? `<span class="yes">${ui.ico('check', 15)} Sí</span>` : `<span class="no">${ui.ico('x', 15)} No</span>`)] }));
  if (ui.isPhone()) return ui.m.users(db);
  return `<div class="view-head"><p class="lead">${plural(db.users.length, 'usuario', 'usuarios')}</p><div class="toolbar">${btn({ act: 'user.new', label: 'Nuevo usuario', icon: 'plus', variant: 'primary', size: 'md' })}</div></div>
    ${table({ label: 'Usuarios', cols: [{ h: 'Nombre' }, { h: 'Usuario', tab: false }, { h: 'Rol' }, { h: 'Estado' }, { h: '', actions: true }], rows })}
    <h2 class="section-title">Matriz de permisos</h2>
    ${table({ label: 'Matriz de permisos por rol', cols: [{ h: 'Acción' }, ...Object.values(GC.ROLES).map(r => ({ h: r }))], rows: matrix })}`;
}

/* ---------- Tarifas y configuración ---------- */
function typeForm(name) {
  const db = GC.repo.db, t = name ? GC.rooms.typeOf(db, name) : null;
  const data = f => ({ nombre: f.nombre.value, capacidad: f.capacidad.value, tarifa: ui.amount(f.tarifa), permiteCargoExtra: f.permiteCargoExtra.checked, cargoExtra: ui.amount(f.cargoExtra) || 0, cargoExtraConcepto: f.cargoExtraConcepto.value, reemplazar: f.reemplazar ? f.reemplazar.checked : false });
  ui.openModal({
    title: t ? `Editar tipo ${t.nombre}` : 'Nuevo tipo de habitación',
    body: `<div class="form-grid">${field({ label: 'Nombre *', control: input('nombre', t && t.nombre, `maxlength="30" ${t ? 'readonly' : ''}`) })}
      ${field({ label: 'Capacidad sugerida *', control: input('capacidad', t ? t.capacidad : 2, `type="number" min="1" max="${db.settings.capacidad.capacidadMaxima}"`) })}
      ${field({ label: 'Tarifa base por noche (COP) *', control: ui.moneyInput('tarifa', t ? t.tarifa : ''), span: true })}
      ${check({ name: 'permiteCargoExtra', label: 'Admite cargo extra por estadía', checked: t && t.permiteCargoExtra, span: true })}
      ${field({ label: 'Cargo extra (COP)', control: ui.moneyInput('cargoExtra', t ? t.cargoExtra : 0) })}
      ${field({ label: 'Concepto del cargo', control: input('cargoExtraConcepto', t && t.cargoExtraConcepto, 'maxlength="60"') })}
      ${t ? `<p class="hint span2">Las habitaciones que heredan estos valores se actualizan al guardar. Las estadías abiertas conservan el precio del check-in.</p>` + check({ name: 'reemplazar', label: 'Reemplazar también los valores propios de las habitaciones', span: true }) : ''}</div>`,
    validate: f => A.validateType(GC.repo.db, data(f), name),
    onSave: f => ui.submit(() => A.saveType(data(f), name), 'Tipo de habitación guardado')
  });
}
function taxForm(id) {
  const t = GC.repo.db.settings.impuestos.find(x => x.id === id) || { nombre: '', tasa: 0, activo: false, aplica: ['alojamiento'] };
  const bases = [['alojamiento', 'Alojamiento'], ['cargo', 'Cargo extra'], ['servicio', 'Servicios']];
  const data = f => ({ nombre: f.nombre.value, tasa: f.tasa.value, activo: f.activo.checked, aplica: bases.map(b => b[0]).filter(k => f[k].checked) });
  ui.openModal({
    title: id ? 'Editar impuesto' : 'Nuevo impuesto',
    body: `<div class="notice warn">${ui.ico('alert', 16)}<span>Valide la tarifa, la base y las exenciones antes de activarlo.<br>${ui.pending()}</span></div><div class="form-grid">
      ${field({ label: 'Nombre *', control: input('nombre', t.nombre, 'maxlength="60"') })}${field({ label: 'Tasa (%) *', control: input('tasa', t.tasa, 'type="number" min="0" max="100" step="0.01"') })}
      ${bases.map(([k, l]) => check({ name: k, label: `Aplica a: ${l}`, checked: t.aplica.includes(k) })).join('')}
      ${check({ name: 'activo', label: 'Activo', checked: t.activo, span: true, hint: 'Se aplica a los check-in que se hagan desde ahora.' })}</div>`,
    validate: f => A.validateTax(GC.repo.db, data(f)),
    onSave: f => ui.submit(() => A.saveTax(data(f), id), 'Impuesto guardado')
  });
}
function serviceItemForm(id) {
  const s = GC.repo.db.settings.servicios.find(x => x.id === id) || { nombre: '', precio: '', activo: true };
  const data = f => ({ nombre: f.nombre.value, precio: ui.amount(f.precio), activo: f.activo.checked });
  ui.openModal({
    title: id ? 'Editar servicio' : 'Nuevo servicio',
    body: `<div class="form-grid">${field({ label: 'Nombre *', control: input('nombre', s.nombre, 'maxlength="60"') })}${field({ label: 'Precio (COP) *', control: ui.moneyInput('precio', s.precio) })}${check({ name: 'activo', label: 'Disponible en el catálogo', checked: s.activo, span: true })}</div>`,
    validate: f => A.validateService(GC.repo.db, data(f), id),
    onSave: f => ui.submit(() => A.saveService(data(f), id), 'Servicio guardado')
  });
}
action('type.new', 'config.manage', () => typeForm());
action('type.edit', 'config.manage', name => typeForm(name));
action('type.delete', 'config.manage', name => ui.confirmModal({ title: 'Eliminar tipo de habitación', message: `Se eliminará el tipo <b>${esc(name)}</b>.`, confirmLabel: 'Eliminar', danger: true, onConfirm: () => ui.submit(() => A.removeType(name), 'Tipo eliminado') }));
action('tax.new', 'config.manage', () => taxForm());
action('tax.edit', 'config.manage', id => taxForm(id));
action('catalog.new', 'config.manage', () => serviceItemForm());
action('catalog.edit', 'config.manage', id => serviceItemForm(id));

function viewConfig() {
  const db = GC.repo.db, s = db.settings, p = s.politicas;
  const head = (title, act, label) => `<div class="view-head"><h2 class="section-title">${title}</h2><div class="toolbar">${btn({ act, label, icon: 'plus' })}</div></div>`;
  const types = s.tiposHabitacion.map(t => ({ cells: [`<strong>${esc(t.nombre)}</strong>`, t.capacidad, money(t.tarifa), t.permiteCargoExtra ? money(t.cargoExtra) : '—',
    ui.rowActions(btn({ act: 'type.edit', id: t.nombre, label: 'Editar', icon: 'edit' }) + menu([{ act: 'type.delete', id: t.nombre, label: 'Eliminar', icon: 'trash', danger: true, reason: A.typeBlockReason(db, t.nombre) }]))] }));
  const taxes = s.impuestos.map(t => ({ cells: [`<strong>${esc(t.nombre)}</strong><div>${ui.pending()}</div>`, `${t.tasa} %`, t.aplica.map(k => ({ alojamiento: 'Alojamiento', cargo: 'Cargo extra', servicio: 'Servicios' }[k])).join(', '), badge(t.activo ? 'Activo' : 'Desactivado'), ui.rowActions(btn({ act: 'tax.edit', id: t.id, label: 'Editar', icon: 'edit' }))] }));
  const cat = s.servicios.map(x => ({ cells: [esc(x.nombre), money(x.precio), badge(x.activo ? 'Activo' : 'Desactivado'), ui.rowActions(btn({ act: 'catalog.edit', id: x.id, label: 'Editar', icon: 'edit' }))] }));
  const used = A.capacityUsage(db), LIM = GC.config.LIMITES;
  const limit = (k, label) => field({ label, control: input(k, s.capacidad[k], `type="number" inputmode="numeric" min="${LIM[k][0]}" max="${LIM[k][1]}"`), hint: `Permitido: ${LIM[k][0]} a ${LIM[k][1]}. En uso hoy: ${used[k]}.` });
  const capacity = `<form id="capacityForm" class="panel" novalidate><div class="form-grid three">
      ${limit('pisos', 'Número de pisos')}${limit('habitacionesPorPiso', 'Habitaciones máximas por piso')}${limit('capacidadMaxima', 'Capacidad máxima por habitación')}
    </div><div id="capacityError" class="form-error" role="alert" hidden></div><div class="btn-row"><button type="submit" class="btn btn-primary">Guardar capacidad</button></div></form>`;
  const policies = policyForm(s, p);
  if (ui.isPhone()) return ui.m.config(db, capacity, policies);
  return `<h2 class="section-title">Capacidad del hotel</h2>
    ${capacity}
    ${head('Tipos de habitación y tarifas', 'type.new', 'Nuevo tipo')}
    ${table({ label: 'Tipos de habitación', cols: [{ h: 'Tipo' }, { h: 'Capacidad', num: true }, { h: 'Tarifa base', num: true }, { h: 'Cargo extra por estadía', num: true }, { h: '', actions: true }], rows: types })}
    ${head('Impuestos', 'tax.new', 'Nuevo impuesto')}
    ${table({ label: 'Impuestos', cols: [{ h: 'Nombre' }, { h: 'Tasa', num: true }, { h: 'Base' }, { h: 'Estado' }, { h: '', actions: true }], rows: taxes })}
    ${head('Catálogo de servicios', 'catalog.new', 'Nuevo servicio')}
    ${table({ label: 'Catálogo de servicios', cols: [{ h: 'Servicio' }, { h: 'Precio', num: true }, { h: 'Estado' }, { h: '', actions: true }], rows: cat })}
    <h2 class="section-title">Políticas y textos</h2>
    ${policies}`;
}
function policyForm(s, p) {
  return `<form id="policyForm" class="panel" novalidate><div class="form-grid">
      ${field({ label: 'Salida anticipada (opción por defecto)', control: select('salidaAnticipada', [['recalcular', 'Recalcular noches'], ['cobrar', 'Cobrar lo reservado']], p.salidaAnticipada) })}
      ${field({ label: 'Minutos de inactividad para cerrar sesión', control: input('minutosInactividad', p.minutosInactividad, 'type="number" min="1" max="240"') })}
      ${check({ name: 'exigirSaldoCero', label: 'Exigir cuenta en cero para el check-out', checked: p.exigirSaldoCero, span: true })}
      ${check({ name: 'exigirConsentimiento', label: 'Exigir consentimiento de datos al registrar huéspedes', checked: p.exigirConsentimiento, span: true, pending: true })}
      ${check({ name: 'avisoMigratorio', label: 'Mostrar aviso de reporte migratorio para extranjeros', checked: p.avisoMigratorio, span: true, pending: true })}
      ${field({ label: 'Tipos de documento (separados por coma)', control: input('tiposDocumento', s.tiposDocumento.join(', ')), span: true })}
      ${field({ label: 'Texto del consentimiento', control: `<textarea name="consentimiento" rows="2">${esc(s.textos.consentimiento)}</textarea>`, span: true })}
      ${field({ label: 'Aviso para extranjeros', control: `<textarea name="avisoExtranjero" rows="2">${esc(s.textos.avisoExtranjero)}</textarea>`, span: true })}
      ${field({ label: 'Leyenda de la factura', control: `<textarea name="leyendaFactura" rows="2">${esc(s.textos.leyendaFactura)}</textarea>`, span: true })}
      <div class="span2">${ui.pending()} <span class="small">en los tres textos anteriores.</span></div>
    </div><div id="policyError" class="form-error" role="alert" hidden></div><div class="btn-row"><button type="submit" class="btn btn-primary">Guardar políticas</button></div></form>`;
}
document.addEventListener('submit', e => {
  if (e.target.id !== 'policyForm') return;
  e.preventDefault();
  const f = e.target, v = n => f.elements[n].value, c = n => f.elements[n].checked;
  try {
    A.savePolicies({ salidaAnticipada: v('salidaAnticipada'), minutosInactividad: v('minutosInactividad'), exigirSaldoCero: c('exigirSaldoCero'), exigirConsentimiento: c('exigirConsentimiento'), avisoMigratorio: c('avisoMigratorio'), tiposDocumento: v('tiposDocumento'), consentimiento: v('consentimiento'), avisoExtranjero: v('avisoExtranjero'), leyendaFactura: v('leyendaFactura') });
    ui.refresh(); ui.toast('Políticas guardadas', 'success');
  } catch (err) {
    if (!(err instanceof GC.RuleError)) throw err;
    const box = ui.$('#policyError'); box.textContent = err.message; box.hidden = false;
    if (err.field && f.elements[err.field]) f.elements[err.field].focus();
  }
});

document.addEventListener('submit', e => {
  if (e.target.id !== 'capacityForm') return;
  e.preventDefault();
  const f = e.target;
  try {
    A.saveCapacity({ pisos: f.elements.pisos.value, habitacionesPorPiso: f.elements.habitacionesPorPiso.value, capacidadMaxima: f.elements.capacidadMaxima.value });
    ui.refresh(); ui.toast('Capacidad del hotel guardada', 'success');
  } catch (err) {
    if (!(err instanceof GC.RuleError)) throw err;
    const box = ui.$('#capacityError'); box.textContent = err.message; box.hidden = false;
    if (err.field) { f.elements[err.field].setAttribute('aria-invalid', 'true'); f.elements[err.field].focus(); }
  }
});

/* ---------- Auditoría ---------- */
const auditFilters = () => ({ texto: ui.state.auditQuery, usuario: ui.state.auditUser, accion: ui.state.auditAction, desde: ui.state.auditFrom, hasta: ui.state.auditTo });
function auditTable() {
  const f = auditFilters();
  if (f.desde && f.hasta && f.hasta < f.desde) return `<div class="notice error" role="alert">${ui.ico('alert', 16)}<span>La fecha final no puede ser anterior a la inicial</span></div>`;
  const list = A.auditLog(f), page = ui.paginate('audit', list, 25);
  const changes = c => (c && c.length ? `<ul class="changes">${c.map(x => `<li><b>${esc(x.campo)}:</b> ${esc(x.antes)} <span aria-hidden="true">→</span><span class="sr-only"> cambió a </span> ${esc(x.despues)}</li>`).join('')}</ul>` : '<span class="small">—</span>');
  if (ui.isPhone()) return ui.m.auditList(list, page);
  return `<p class="small" role="status">${plural(list.length, 'registro', 'registros')}</p>` +
    table({ label: 'Bitácora de auditoría', cls: 'dense', cols: [{ h: 'Fecha y hora' }, { h: 'Usuario' }, { h: 'Acción' }, { h: 'Registro' }, { h: 'Anterior → nuevo' }], rows: page.items.map(a => ({ cells: [fmtDateTime(a.fecha), esc(a.usuario), esc(a.accion), `${esc(a.entidad)}<div class="small">${esc(a.detalle)}</div>`, changes(a.cambios)] })), empty: 'Sin registros para estos filtros' }) + page.nav;
}
function viewAudit() {
  if (ui.isPhone()) return ui.m.audit(auditTable());
  const facets = A.auditFacets(), s = ui.state;
  return `<p class="small">${ui.ico('lock', 14)} Solo lectura. Se conservan los 2.000 registros más recientes.</p>
    <div class="panel filters audit-filters">
      ${field({ label: 'Texto', control: `<input id="auditSearch" type="search" placeholder="Buscar" value="${esc(s.auditQuery)}">` })}
      ${field({ label: 'Usuario', control: select('', [['', 'Todos'], ...facets.usuarios.map(x => [x, x])], s.auditUser, 'data-state="auditUser"') })}
      ${field({ label: 'Acción', control: select('', [['', 'Todas'], ...facets.acciones.map(x => [x, x])], s.auditAction, 'data-state="auditAction"') })}
      ${field({ label: 'Desde', control: ui.dateInput('', s.auditFrom, 'data-state="auditFrom"') })}
      ${field({ label: 'Hasta', control: ui.dateInput('', s.auditTo, 'data-state="auditTo"') })}
    </div><div id="auditResults">${auditTable()}</div>`;
}
document.addEventListener('input', e => { if (e.target.id === 'auditSearch') { ui.state.auditQuery = e.target.value; ui.state.pages.audit = 1; ui.$('#auditResults').innerHTML = auditTable(); } });

ui.views.usuarios = { title: 'Usuarios', section: 'Administración', icon: 'shield', perm: 'users.manage', render: viewUsers };
ui.views.configuracion = { title: 'Tarifas y configuración', section: 'Administración', icon: 'sliders', perm: 'config.manage', render: viewConfig };
ui.views.auditoria = { title: 'Auditoría', section: 'Administración', icon: 'file', perm: 'audit.view', render: viewAudit };
})(window);

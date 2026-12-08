/* Administración: usuarios, tarifas y configuración, y consulta de la bitácora. */
(function (root) {
'use strict';
const GC = root.GC;
const { round2, money, norm, clone } = GC.util;
const { assert, throwFirst, command, audit, diff, change, find } = GC.rules;
const yesNo = active => change('Activo', active ? 'No' : 'Sí', active ? 'Sí' : 'No');

/* ---------- Usuarios ---------- */
function validateUser(db, d, id) {
  const e = {}, user = String(d.user || '').trim().toLowerCase(), prev = id ? db.users.find(u => u.id === id) : null;
  if (!String(d.nombre || '').trim()) e.nombre = 'Campo obligatorio';
  else if (d.nombre.length > 60) e.nombre = 'Máximo 60 caracteres';
  if (!prev) {
    if (!/^[a-z0-9._-]{3,20}$/.test(user)) e.user = 'De 3 a 20 caracteres: letras, números, punto o guion';
    else if (db.users.some(u => u.user === user)) e.user = 'Ese usuario ya existe';
  }
  if (!GC.ROLES[d.role]) e.role = 'Elija un rol';
  else if (prev && prev.role !== d.role) {
    const me = GC.auth.user(db);
    if (me && me.id === id) e.role = 'No puede cambiar su propio rol';
  }
  const pass = String(d.pass || '');
  if (GC.repo.isServer() && (!prev || pass) && pass.length < 8) e.pass = 'La clave debe tener al menos 8 caracteres';
  return e;
}
function saveUser(data, id) {
  return command('users.manage', db => {
    throwFirst(validateUser(db, data, id));
    let u, cambios = [];
    const fields = { nombre: data.nombre.trim(), role: data.role };
    if (id) {
      u = find(db, 'users', id, 'El usuario');
      cambios = diff(u, fields, [['nombre', 'Nombre'], ['role', 'Rol', x => GC.ROLES[x]]]);
      if (data.pass && GC.repo.isServer()) cambios = cambios.concat(change('Clave', '(oculta)', '(cambiada)'));
    }
    const user = id ? u.user : data.user.trim().toLowerCase();
    // Con servidor, el usuario y el hash de su clave se guardan en la API, nunca en estos datos
    const saved = GC.repo.isServer() ? GC.repo.saveUser(Object.assign({ user, password: data.pass || null }, fields), id) : null;
    if (id) Object.assign(u, fields);
    else { u = saved || Object.assign({ id: GC.repo.nextId(db, 'user'), user, activo: true }, fields); db.users.push(u); }
    audit(db, id ? 'Editar' : 'Crear', 'Usuario', `${u.user} · ${GC.ROLES[u.role]}`, cambios);
    return u;
  });
}
function userBlockReason(db, id) {
  const u = db.users.find(x => x.id === id), me = GC.auth.user(db);
  if (me && me.id === id) return 'No puede desactivar su propio usuario';
  if (u.role === 'admin' && !db.users.some(x => x.id !== id && x.role === 'admin' && x.activo !== false)) return 'Debe quedar al menos un administrador activo';
  return null;
}
function setUserActive(id, active) {
  return command('users.manage', db => {
    const u = find(db, 'users', id, 'El usuario');
    if (!active) { const why = userBlockReason(db, id); assert(!why, why); }
    if (GC.repo.isServer()) GC.repo.setUserActive(id, active);
    u.activo = active;
    audit(db, active ? 'Reactivar' : 'Desactivar', 'Usuario', u.user, yesNo(active));
  });
}

/* ---------- Capacidad del hotel ---------- */
// Lo que ya existe y por tanto fija el mínimo de cada límite
function capacityUsage(db) {
  const perFloor = new Map();
  db.rooms.forEach(r => perFloor.set(r.piso, (perFloor.get(r.piso) || 0) + 1));
  return {
    pisos: Math.max(0, ...db.rooms.map(r => r.piso)),
    habitacionesPorPiso: Math.max(0, ...perFloor.values(), ...db.rooms.map(GC.rooms.suffixOf)),
    capacidadMaxima: Math.max(0, ...db.rooms.map(r => r.capacidad), ...db.settings.tiposHabitacion.map(t => t.capacidad))
  };
}
const LIMIT_TEXT = {
  pisos: ['Pisos', u => `Ya hay habitaciones en el piso ${u}`],
  habitacionesPorPiso: ['Habitaciones por piso', u => `Ya existe una habitación en la posición ${u} de un piso`],
  capacidadMaxima: ['Capacidad máxima por habitación', u => `Ya hay habitaciones o tipos con capacidad ${u}`]
};
function validateCapacity(db, d) {
  const e = {}, used = capacityUsage(db);
  Object.entries(GC.config.LIMITES).forEach(([k, [min, max]]) => {
    const v = Number(d[k]);
    if (!Number.isInteger(v) || v < min || v > max) e[k] = `Entre ${min} y ${max}`;
    else if (v < used[k]) e[k] = `${LIMIT_TEXT[k][1](used[k])}: el límite no puede ser menor`;
  });
  return e;
}
function saveCapacity(d) {
  return command('config.manage', db => {
    throwFirst(validateCapacity(db, d));
    const next = { pisos: Number(d.pisos), habitacionesPorPiso: Number(d.habitacionesPorPiso), capacidadMaxima: Number(d.capacidadMaxima) };
    const cambios = diff(db.settings.capacidad, next, Object.entries(LIMIT_TEXT).map(([k, v]) => [k, v[0]]));
    db.settings.capacidad = next;
    audit(db, 'Editar', 'Configuración', 'Capacidad del hotel', cambios);
    return next;
  });
}

/* ---------- Tipos de habitación y tarifas ---------- */
function validateType(db, d, original) {
  const e = {}, name = String(d.nombre || '').trim();
  if (!original) {
    if (!name || name.length > 30) e.nombre = 'Entre 1 y 30 caracteres';
    else if (db.settings.tiposHabitacion.some(t => norm(t.nombre) === norm(name))) e.nombre = 'Ese tipo ya existe';
  }
  const cap = Number(d.capacidad), max = db.settings.capacidad.capacidadMaxima;
  if (!Number.isInteger(cap) || cap < 1 || cap > max) e.capacidad = `Entre 1 y ${max} (límite del hotel)`;
  else if (original) {
    const heirs = db.rooms.filter(r => r.tipo === original && (d.reemplazar || !GC.rooms.isOwn(db, r, 'capacidad')));
    const need = Math.max(0, ...db.reservations.filter(x => GC.reservations.isLive(x) && heirs.some(r => r.id === x.habitacionId)).map(x => x.numHuespedes));
    if (cap < need) e.capacidad = `Hay una reserva para ${GC.util.plural(need, 'huésped', 'huéspedes')} en una habitación de este tipo`;
  }
  if (!(round2(d.tarifa) > 0) || round2(d.tarifa) > GC.config.MAX_AMOUNT) e.tarifa = 'Debe ser mayor que cero';
  if (d.permiteCargoExtra) {
    const x = round2(d.cargoExtra || 0);
    if (x < 0 || x > GC.config.MAX_AMOUNT) e.cargoExtra = 'Valor no válido';
    else if (x > 0 && !String(d.cargoExtraConcepto || '').trim()) e.cargoExtraConcepto = 'Indique el concepto';
  }
  return e;
}
function saveType(data, original) {
  return command('config.manage', db => {
    throwFirst(validateType(db, data, original));
    const extra = data.permiteCargoExtra ? round2(data.cargoExtra || 0) : 0;
    const fields = { capacidad: Number(data.capacidad), tarifa: round2(data.tarifa), permiteCargoExtra: !!data.permiteCargoExtra, cargoExtra: extra, cargoExtraConcepto: extra ? data.cargoExtraConcepto.trim() : '' };
    let t, cambios = [];
    if (original) {
      t = GC.rooms.typeOf(db, original); assert(!!t, 'El tipo no existe');
      // Qué habitaciones heredan se decide ANTES de cambiar el tipo. Las estadías abiertas no cambian: su precio quedó congelado.
      const plan = db.rooms.filter(r => r.tipo === original).map(r => ({ r, own: GC.rooms.INHERITED.reduce((o, k) => (o[k] = !data.reemplazar && GC.rooms.isOwn(db, r, k), o), {}) }));
      cambios = diff(t, fields, [['capacidad', 'Capacidad'], ['tarifa', 'Tarifa base', money], ['permiteCargoExtra', 'Admite cargo extra'], ['cargoExtra', 'Cargo extra', money], ['cargoExtraConcepto', 'Concepto']]);
      Object.assign(t, fields);
      plan.forEach(({ r, own }) => {
        if (!t.permiteCargoExtra) own.cargoExtra = false;
        GC.rooms.INHERITED.forEach(k => { if (!own[k]) r[k] = t[k]; });
        if (!own.cargoExtra) r.cargoExtraConcepto = t.cargoExtraConcepto;
        r.propio = own;
      });
    } else { t = Object.assign({ nombre: data.nombre.trim() }, fields); db.settings.tiposHabitacion.push(t); }
    audit(db, original ? 'Editar' : 'Crear', 'Tipo de habitación', `${t.nombre} · ${money(t.tarifa)}${data.reemplazar ? ' · reemplazó valores propios' : ''}`, cambios);
  });
}
function typeBlockReason(db, name) {
  if (db.rooms.some(r => r.tipo === name)) return 'No se puede eliminar: hay habitaciones de este tipo';
  return db.settings.tiposHabitacion.length === 1 ? 'Debe quedar al menos un tipo' : null;
}
function removeType(name) {
  return command('config.manage', db => {
    const why = typeBlockReason(db, name); assert(!why, why);
    db.settings.tiposHabitacion = db.settings.tiposHabitacion.filter(t => t.nombre !== name);
    audit(db, 'Eliminar', 'Tipo de habitación', name);
  });
}

/* ---------- Impuestos y catálogo de servicios ---------- */
function validateTax(db, d) {
  const e = {}, rate = Number(d.tasa);
  if (!String(d.nombre || '').trim()) e.nombre = 'Campo obligatorio';
  if (String(d.tasa).trim() === '' || !(rate >= 0 && rate <= 100)) e.tasa = 'Entre 0 y 100';
  else if (d.activo && rate === 0) e.tasa = 'Para activarlo indique una tasa mayor que cero';
  if (!d.aplica || !d.aplica.length) e.alojamiento = 'Elija al menos una base';
  return e;
}
function saveTax(data, id) {
  return command('config.manage', db => {
    throwFirst(validateTax(db, data));
    const fields = { nombre: data.nombre.trim(), tasa: Number(data.tasa), activo: !!data.activo, aplica: data.aplica.slice() };
    let t = db.settings.impuestos.find(x => x.id === id);
    const cambios = t ? diff(t, fields, [['nombre', 'Nombre'], ['tasa', 'Tasa (%)'], ['activo', 'Activo'], ['aplica', 'Base']]) : [];
    if (t) Object.assign(t, fields);
    else { t = Object.assign({ id: GC.repo.nextId(db, 'tax') }, fields); db.settings.impuestos.push(t); }
    audit(db, id ? 'Editar' : 'Crear', 'Impuesto', `${t.nombre} · ${t.tasa} % · ${t.activo ? 'activo' : 'inactivo'}`, cambios);
  });
}
function validateService(db, d, id) {
  const e = {}, name = String(d.nombre || '').trim();
  if (!name || name.length > 60) e.nombre = 'Entre 1 y 60 caracteres';
  else if (db.settings.servicios.some(s => s.id !== id && norm(s.nombre) === norm(name))) e.nombre = 'Ese servicio ya existe';
  if (!(round2(d.precio) > 0) || round2(d.precio) > GC.config.MAX_AMOUNT) e.precio = 'Debe ser mayor que cero';
  return e;
}
function saveService(data, id) {
  return command('config.manage', db => {
    throwFirst(validateService(db, data, id));
    const fields = { nombre: data.nombre.trim(), precio: round2(data.precio), activo: !!data.activo };
    let s = db.settings.servicios.find(x => x.id === id);
    const cambios = s ? diff(s, fields, [['nombre', 'Nombre'], ['precio', 'Precio', money], ['activo', 'Activo']]) : [];
    if (s) Object.assign(s, fields);
    else { s = Object.assign({ id: GC.repo.nextId(db, 'catalog') }, fields); db.settings.servicios.push(s); }
    audit(db, id ? 'Editar' : 'Crear', 'Servicio del catálogo', `${s.nombre} · ${money(s.precio)}`, cambios);
  });
}

/* ---------- Políticas y textos ---------- */
const docList = text => String(text || '').split(',').map(s => s.trim()).filter(Boolean);
function validatePolicies(db, d) {
  const e = {}, min = Number(d.minutosInactividad), docs = docList(d.tiposDocumento);
  if (!['recalcular', 'cobrar'].includes(d.salidaAnticipada)) e.salidaAnticipada = 'Elija una política';
  if (!Number.isInteger(min) || min < 1 || min > 240) e.minutosInactividad = 'Entre 1 y 240 minutos';
  const used = [...new Set(db.guests.map(g => g.tipoDoc))].filter(t => !docs.includes(t));
  if (!docs.length) e.tiposDocumento = 'Indique al menos un tipo';
  else if (used.length) e.tiposDocumento = `Hay huéspedes con: ${used.join(', ')}`;
  ['consentimiento', 'avisoExtranjero', 'leyendaFactura'].forEach(k => { if (!String(d[k] || '').trim()) e[k] = 'Campo obligatorio'; });
  return e;
}
function savePolicies(d) {
  return command('config.manage', db => {
    throwFirst(validatePolicies(db, d));
    const flat = () => Object.assign({}, db.settings.politicas, db.settings.textos, { tiposDocumento: db.settings.tiposDocumento });
    const before = flat();
    Object.assign(db.settings.politicas, { salidaAnticipada: d.salidaAnticipada, exigirSaldoCero: !!d.exigirSaldoCero, exigirConsentimiento: !!d.exigirConsentimiento, avisoMigratorio: !!d.avisoMigratorio, minutosInactividad: Number(d.minutosInactividad) });
    db.settings.tiposDocumento = docList(d.tiposDocumento);
    db.settings.textos = { consentimiento: d.consentimiento.trim(), avisoExtranjero: d.avisoExtranjero.trim(), leyendaFactura: d.leyendaFactura.trim() };
    audit(db, 'Editar', 'Configuración', 'Políticas y textos', diff(before, flat(), [['salidaAnticipada', 'Salida anticipada'], ['exigirSaldoCero', 'Exigir saldo en cero'], ['exigirConsentimiento', 'Exigir consentimiento'], ['avisoMigratorio', 'Aviso migratorio'], ['minutosInactividad', 'Minutos de inactividad'], ['tiposDocumento', 'Tipos de documento'], ['consentimiento', 'Texto de consentimiento'], ['avisoExtranjero', 'Aviso para extranjeros'], ['leyendaFactura', 'Leyenda de factura']]));
  });
}

/* ---------- Auditoría (solo lectura: se entrega una copia) ---------- */
// query: texto libre, o { texto, usuario, accion, desde, hasta } (fechas incluidas)
function auditLog(query) {
  GC.auth.require('audit.view');
  const f = typeof query === 'string' ? { texto: query } : query || {}, q = norm(f.texto);
  const text = a => `${a.usuario} ${a.accion} ${a.entidad} ${a.detalle} ${(a.cambios || []).map(c => `${c.campo} ${c.antes} ${c.despues}`).join(' ')}`;
  return clone(GC.repo.db.audit).filter(a => (!q || norm(text(a)).includes(q)) && (!f.usuario || a.usuario === f.usuario) && (!f.accion || a.accion === f.accion)
    && (!f.desde || a.fecha.slice(0, 10) >= f.desde) && (!f.hasta || a.fecha.slice(0, 10) <= f.hasta)).reverse();
}
function auditFacets() {
  GC.auth.require('audit.view');
  const list = GC.repo.db.audit, unique = k => [...new Set(list.map(a => a[k]))].sort((a, b) => a.localeCompare(b, 'es'));
  return { usuarios: unique('usuario'), acciones: unique('accion') };
}

GC.admin = { auditFacets, capacityUsage, validateCapacity, saveCapacity, validateUser, saveUser, userBlockReason, setUserActive, validateType, saveType, typeBlockReason, removeType, validateTax, saveTax, validateService, saveService, validatePolicies, savePolicies, auditLog };
})(typeof window !== 'undefined' ? window : globalThis);

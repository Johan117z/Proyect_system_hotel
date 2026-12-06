/* Habitaciones: estados, mantenimiento por rango, integridad referencial.
   Estado guardado: Disponible | Ocupada | Limpieza. "Mantenimiento" se deriva del rango programado,
   por eso solo bloquea entre sus fechas "desde" y "hasta" (ambas incluidas). */
(function (root) {
'use strict';
const GC = root.GC;
const { addDays, parseDate, fmtDate, round2, money, plural, norm } = GC.util;
const { assert, throwFirst, command, audit, diff, change, find } = GC.rules;
const AUDITED = [['tipo', 'Tipo'], ['capacidad', 'Capacidad'], ['tarifa', 'Tarifa por noche', money], ['cargoExtra', 'Cargo extra', money], ['cargoExtraConcepto', 'Concepto del cargo']];
const maintText = m => `${fmtDate(m.desde)} a ${fmtDate(m.hasta)} · ${m.motivo}`;

const typeOf = (db, nombre) => db.settings.tiposHabitacion.find(t => t.nombre === nombre);
const maintCovers = (r, date) => !!r.mantenimiento && date >= r.mantenimiento.desde && date <= r.mantenimiento.hasta;
// ¿El mantenimiento toca alguna noche del intervalo [entrada, salida)?
const maintOverlaps = (r, entrada, salida) => !!r.mantenimiento && entrada <= r.mantenimiento.hasta && salida > r.mantenimiento.desde;

function statusToday(r) {
  if (r.estado === 'Ocupada') return 'Ocupada';
  return maintCovers(r, GC.clock.today()) ? 'Mantenimiento' : r.estado;
}

/* ---------- Numeración: piso × 100 + consecutivo (piso 3 → 301, 302…) ---------- */
const roomNumber = (piso, n) => String(piso * 100 + n);
const suffixOf = r => Number(r.numero) - r.piso * 100;
// Números libres de un piso. Los de habitaciones desactivadas siguen ocupados: conservan su historial.
function freeNumbers(db, piso) {
  const used = new Set(db.rooms.map(r => Number(r.numero)));
  return Array.from({ length: db.settings.capacidad.habitacionesPorPiso }, (_, i) => roomNumber(piso, i + 1)).filter(n => !used.has(Number(n)));
}
const floors = db => Array.from({ length: db.settings.capacidad.pisos }, (_, i) => i + 1);

/* ---------- Herencia desde el tipo, con sobrescritura explícita ---------- */
const INHERITED = ['capacidad', 'tarifa', 'cargoExtra'];
function isOwn(db, r, field) {
  if (r.propio) return !!r.propio[field];
  const t = typeOf(db, r.tipo);
  return !t || Number(r[field] || 0) !== Number(t[field] || 0);
}
// Valores efectivos de los datos de un formulario: lo no sobrescrito se toma del tipo
function resolve(db, d) {
  const t = typeOf(db, d.tipo), out = Object.assign({}, d), propio = {};
  INHERITED.forEach(k => {
    if (!t) return;
    propio[k] = d.propio ? !!d.propio[k] : d[k] !== undefined && d[k] !== '' && Number(d[k]) !== Number(t[k]);
    if (k === 'cargoExtra' && !t.permiteCargoExtra) propio[k] = false;
    if (!propio[k]) out[k] = t[k];
  });
  if (t && !propio.cargoExtra) out.cargoExtraConcepto = t.cargoExtraConcepto;
  out.propio = propio;
  return out;
}

function validate(db, data, id) {
  const e = {}, prev = id ? db.rooms.find(r => r.id === id) : null, d = resolve(db, data), limits = db.settings.capacidad;
  const piso = Number(prev ? prev.piso : d.piso), numero = String(prev ? prev.numero : d.numero || '').trim();
  if (!prev) {
    if (!Number.isInteger(piso) || piso < 1 || piso > limits.pisos) e.piso = 'Elija un piso de la lista';
    else {
      const suffix = Number(numero) - piso * 100;
      if (!/^\d+$/.test(numero) || suffix < 1 || suffix > limits.habitacionesPorPiso) e.numero = `El número debe estar entre ${roomNumber(piso, 1)} y ${roomNumber(piso, limits.habitacionesPorPiso)}`;
      else if (db.rooms.some(r => Number(r.numero) === Number(numero))) e.numero = 'Ese número ya está registrado';
    }
  }
  const tipo = typeOf(db, d.tipo);
  if (!tipo) e.tipo = 'Elija un tipo de habitación';
  const cap = Number(d.capacidad);
  if (!Number.isInteger(cap) || cap < 1 || cap > limits.capacidadMaxima) e.capacidad = `Debe estar entre 1 y ${plural(limits.capacidadMaxima, 'huésped', 'huéspedes')}`;
  const tarifa = round2(d.tarifa);
  if (!(tarifa > 0)) e.tarifa = 'Debe ser un valor mayor que cero';
  else if (tarifa > GC.config.MAX_AMOUNT) e.tarifa = `No puede superar ${money(GC.config.MAX_AMOUNT)}`;
  const extra = round2(d.cargoExtra || 0);
  if (tipo && tipo.permiteCargoExtra) {
    if (extra < 0) e.cargoExtra = 'No puede ser negativo';
    else if (extra > GC.config.MAX_AMOUNT) e.cargoExtra = `No puede superar ${money(GC.config.MAX_AMOUNT)}`;
    else if (extra > 0 && !String(d.cargoExtraConcepto || '').trim()) e.cargoExtraConcepto = 'Indique el concepto del cargo';
  }
  if (prev) {
    const live = db.reservations.filter(x => x.habitacionId === id && GC.reservations.isLive(x));
    if (prev.tipo !== d.tipo && live.length) e.tipo = 'No se puede cambiar el tipo: tiene reservas pendientes o en estadía';
    const max = Math.max(0, ...live.map(x => x.numHuespedes));
    if (!e.capacidad && cap < max) e.capacidad = `Hay una reserva para ${plural(max, 'huésped', 'huéspedes')}`;
  }
  return e;
}

function save(data, id) {
  return command('rooms.manage', db => {
    throwFirst(validate(db, data, id));
    const d = resolve(db, data), tipo = typeOf(db, d.tipo);
    const extra = tipo.permiteCargoExtra ? round2(d.cargoExtra || 0) : 0;
    const fields = {
      numero: String(d.numero).trim(), piso: Number(d.piso), tipo: d.tipo, capacidad: Number(d.capacidad),
      tarifa: round2(d.tarifa), cargoExtra: extra, cargoExtraConcepto: extra ? String(d.cargoExtraConcepto).trim() : '', propio: d.propio
    };
    let r, cambios = [];
    if (id) {
      r = find(db, 'rooms', id, 'La habitación');
      assert(r.activo !== false, 'La habitación está desactivada; reactívela para editarla');
      cambios = diff(r, fields, AUDITED);
      Object.assign(r, fields, { numero: r.numero, piso: r.piso });
    } else {
      r = Object.assign({ id: GC.repo.nextId(db, 'room'), estado: 'Disponible', mantenimiento: null, activo: true }, fields);
      db.rooms.push(r);
    }
    audit(db, id ? 'Editar' : 'Crear', 'Habitación', `Hab. ${r.numero} · ${money(r.tarifa)} por noche`, cambios);
    return r;
  });
}

function validateMaintenance(db, id, d) {
  const e = {}, r = db.rooms.find(x => x.id === id), today = GC.clock.today();
  const desde = parseDate(d.desde), hasta = parseDate(d.hasta);
  if (!desde) e.desde = 'Elija una fecha válida';
  if (!hasta) e.hasta = 'Elija una fecha válida';
  else if (desde && hasta < desde) e.hasta = 'No puede ser anterior a la fecha inicial';
  else if (hasta < today) e.hasta = 'No puede haber terminado antes de hoy';
  if (String(d.motivo || '').trim().length < 5) e.motivo = 'Describa el motivo (mínimo 5 caracteres)';
  if (r && !e.desde && !e.hasta) {
    if (r.estado === 'Ocupada' && desde <= today) e.desde = 'La habitación está ocupada; programe el mantenimiento después de la salida';
    const cross = GC.reservations.conflicts(db, id, desde, addDays(hasta, 1));
    if (!e.desde && cross.length) e.desde = `Se cruza con ${cross.map(GC.reservations.code).join(', ')}`;
  }
  return e;
}

function setMaintenance(id, data) {
  return command('rooms.manage', db => {
    const r = find(db, 'rooms', id, 'La habitación');
    assert(r.activo !== false, 'La habitación está desactivada');
    throwFirst(validateMaintenance(db, id, data));
    const before = r.mantenimiento ? maintText(r.mantenimiento) : '—';
    r.mantenimiento = { desde: data.desde, hasta: data.hasta, motivo: String(data.motivo).trim() };
    audit(db, 'Programar mantenimiento', 'Habitación', `Hab. ${r.numero}`, change('Mantenimiento', before, maintText(r.mantenimiento)));
  });
}

function endMaintenance(id) {
  return command('rooms.manage', db => {
    const r = find(db, 'rooms', id, 'La habitación');
    assert(!!r.mantenimiento, 'La habitación no tiene mantenimiento programado');
    const before = maintText(r.mantenimiento), state = r.estado;
    // Si el trabajo ya había empezado, la habitación debe pasar por limpieza antes de usarse
    if (r.mantenimiento.desde <= GC.clock.today() && r.estado !== 'Ocupada') r.estado = 'Limpieza';
    r.mantenimiento = null;
    audit(db, 'Finalizar mantenimiento', 'Habitación', `Hab. ${r.numero}`, change('Mantenimiento', before, '—').concat(state === r.estado ? [] : change('Estado', state, r.estado)));
  });
}

function markReady(id) {
  return command('rooms.clean', db => {
    const r = find(db, 'rooms', id, 'La habitación');
    assert(r.activo !== false && statusToday(r) === 'Limpieza', 'Solo se puede marcar como lista una habitación en Limpieza');
    r.estado = 'Disponible';
    audit(db, 'Marcar lista', 'Habitación', `Hab. ${r.numero}`, change('Estado', 'Limpieza', 'Disponible'));
  });
}

function dependencies(db, id) {
  const reservas = db.reservations.filter(x => x.habitacionId === id);
  const stays = db.stays.filter(x => x.habitacionId === id);
  return {
    vivas: reservas.filter(GC.reservations.isLive).length, reservas: reservas.length, estadias: stays.length,
    facturas: db.invoices.filter(i => stays.some(s => s.id === i.estadiaId)).length
  };
}
function deleteBlockReason(db, id) {
  const d = dependencies(db, id), why = [];
  if (d.vivas) why.push(plural(d.vivas, 'reserva pendiente o en estadía', 'reservas pendientes o en estadía'));
  if (d.reservas - d.vivas) why.push(plural(d.reservas - d.vivas, 'reserva en el historial', 'reservas en el historial'));
  if (d.estadias) why.push(plural(d.estadias, 'estadía', 'estadías'));
  if (d.facturas) why.push(plural(d.facturas, 'factura', 'facturas'));
  return why.length ? `No se puede eliminar: tiene ${why.join(', ')}. Puede desactivarla.` : null;
}
function deactivateBlockReason(db, id) {
  const r = db.rooms.find(x => x.id === id);
  if (r && r.estado === 'Ocupada') return 'No se puede desactivar: está ocupada';
  const n = dependencies(db, id).vivas;
  return n ? `No se puede desactivar: tiene ${plural(n, 'reserva pendiente o en estadía', 'reservas pendientes o en estadía')}` : null;
}

function remove(id) {
  return command('rooms.manage', db => {
    const r = find(db, 'rooms', id, 'La habitación'), why = deleteBlockReason(db, id);
    assert(!why, why);
    db.rooms = db.rooms.filter(x => x.id !== id);
    audit(db, 'Eliminar', 'Habitación', `Hab. ${r.numero}`);
  });
}
function setActive(id, active) {
  return command('rooms.manage', db => {
    const r = find(db, 'rooms', id, 'La habitación');
    if (!active) { const why = deactivateBlockReason(db, id); assert(!why, why); }
    r.activo = active;
    audit(db, active ? 'Reactivar' : 'Desactivar', 'Habitación', `Hab. ${r.numero}`, change('Activa', active ? 'No' : 'Sí', active ? 'Sí' : 'No'));
  });
}

const active = db => db.rooms.filter(r => r.activo !== false).sort(GC.util.byNumber);
const search = (db, q) => active(db).filter(r => norm(`${r.numero} ${r.tipo}`).includes(norm(q)));

GC.rooms = { typeOf, roomNumber, suffixOf, freeNumbers, floors, isOwn, resolve, INHERITED, maintCovers, maintOverlaps, statusToday, validate, save, validateMaintenance, setMaintenance, endMaintenance, markReady, dependencies, deleteBlockReason, deactivateBlockReason, remove, setActive, active, search };
})(typeof window !== 'undefined' ? window : globalThis);

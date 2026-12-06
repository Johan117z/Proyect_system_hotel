/* Reservas y disponibilidad. Todos los rangos son intervalos semiabiertos [entrada, salida):
   el día de salida queda libre para otra llegada. */
(function (root) {
'use strict';
const GC = root.GC;
const { addDays, addYears, diffDays, parseDate, fmtDate, round2, sum, money, plural } = GC.util;
const { assert, throwFirst, required, command, audit, diff, change, find } = GC.rules;

const STATES = ['Pendiente', 'En estadía', 'Finalizada', 'Cancelada', 'No-show'];
const isLive = r => r.estado === 'Pendiente' || r.estado === 'En estadía';
const isExpired = r => r.estado === 'Pendiente' && r.entrada < GC.clock.today();    // "Vencida"
const code = r => `RES-${String(r.entrada).slice(0, 4)}-${String(r.id).padStart(3, '0')}`;
const nights = r => diffDays(r.entrada, r.salida);
// Una estadía que pasó su fecha de salida sigue ocupando la habitación al menos esta noche
const effectiveEnd = r => r.estado === 'En estadía' && r.salida < GC.clock.today() ? addDays(GC.clock.today(), 1) : r.salida;
const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && aEnd > bStart;

// Solo bloquean las reservas Pendiente y En estadía (se ignoran Cancelada, Finalizada y No-show)
const conflicts = (db, roomId, entrada, salida, ignoreId) =>
  db.reservations.filter(r => r.habitacionId === roomId && r.id !== ignoreId && isLive(r) && overlaps(entrada, salida, r.entrada, effectiveEnd(r)));

// Otras reservas vigentes del mismo titular que se cruzan con las fechas: se permite solo con confirmación
const guestOverlaps = (db, huespedId, entrada, salida, ignoreId) =>
  db.reservations.filter(r => r.huespedId === huespedId && r.id !== ignoreId && isLive(r) && overlaps(entrada, salida, r.entrada, effectiveEnd(r)));

function validateRange(entrada, salida, keepEntry) {
  const e = {}, today = GC.clock.today(), a = parseDate(entrada), b = parseDate(salida);
  if (!a) e.entrada = 'Elija una fecha de entrada válida';
  else if (a < today && a !== keepEntry) e.entrada = 'La entrada no puede ser anterior a hoy';
  else if (a > addYears(today, GC.config.MAX_YEARS_AHEAD)) e.entrada = `No puede superar ${GC.config.MAX_YEARS_AHEAD} años desde hoy`;
  if (!b) e.salida = 'Elija una fecha de salida válida';
  else if (a && b <= a) e.salida = 'La salida debe ser posterior a la entrada';
  else if (b <= today) e.salida = 'La salida debe ser posterior a hoy';
  else if (a && diffDays(a, b) > GC.config.MAX_STAY_NIGHTS) e.salida = `Máximo ${GC.config.MAX_STAY_NIGHTS} noches`;
  return e;
}

/* Cotización con desglose: alojamiento + cargo extra (por estadía) + impuestos activos */
function quote(db, room, entrada, salida) {
  const n = diffDays(entrada, salida);
  const alojamiento = round2(n * room.tarifa), cargoExtra = round2(room.cargoExtra || 0);
  const impuestos = GC.folio.taxes(db.settings.impuestos.filter(t => t.activo), [
    { tipo: 'alojamiento', total: alojamiento }, { tipo: 'cargo', total: cargoExtra }
  ]);
  return { noches: n, tarifa: room.tarifa, alojamiento, cargoExtra, cargoExtraConcepto: room.cargoExtraConcepto, impuestos, total: round2(alojamiento + cargoExtra + sum(impuestos, t => t.valor)) };
}

const maintReason = r => `Mantenimiento del ${fmtDate(r.mantenimiento.desde)} al ${fmtDate(r.mantenimiento.hasta)}`;
const crossReason = cross => `Cruce con ${cross.map(c => `${code(c)} (${fmtDate(c.entrada)} a ${fmtDate(c.salida)})`).join(', ')}`;

/* Disponibilidad EN LAS FECHAS (no confundir con el estado de hoy) */
function availability(db, entrada, salida, filters) {
  const f = filters || {};
  throwFirst(validateRange(entrada, salida));
  return GC.rooms.active(db)
    .filter(r => (!f.huespedes || r.capacidad >= Number(f.huespedes)) && (!f.tipo || r.tipo === f.tipo))
    .map(r => {
      const cross = conflicts(db, r.id, entrada, salida), maint = GC.rooms.maintOverlaps(r, entrada, salida);
      let motivo = '';
      if (maint) motivo = maintReason(r);
      else if (cross.length) motivo = crossReason(cross);
      return { room: r, disponible: !maint && !cross.length, motivo, estadoHoy: GC.rooms.statusToday(r), cotizacion: quote(db, r, entrada, salida) };
    });
}

/* Habitaciones que se pueden elegir en una reserva para esas fechas y ese número de huéspedes;
   las demás se devuelven con su motivo. Al editar, la propia reserva no cuenta como cruce. */
function roomChoices(db, d, id) {
  const prev = id ? db.reservations.find(r => r.id === id) : null;
  const errors = validateRange(d.entrada, d.salida, prev ? prev.entrada : null);
  const out = { errors, free: [], hidden: [] };
  if (Object.keys(errors).length) return out;
  const n = Math.max(1, Number(d.numHuespedes) || 1);
  GC.rooms.active(db).forEach(room => {
    const cross = conflicts(db, room.id, d.entrada, d.salida, id);
    if (GC.rooms.maintOverlaps(room, d.entrada, d.salida)) out.hidden.push({ room, causa: 'mantenimiento', motivo: maintReason(room) });
    else if (cross.length) out.hidden.push({ room, causa: 'reserva', motivo: crossReason(cross) });
    else if (room.capacidad < n) out.hidden.push({ room, causa: 'capacidad', motivo: `Admite máximo ${plural(room.capacidad, 'huésped', 'huéspedes')}` });
    else out.free.push(room);
  });
  return out;
}

const companions = text => (Array.isArray(text) ? text : String(text || '').split('\n')).map(s => s.trim()).filter(Boolean);

function validate(db, d, id) {
  const prev = id ? db.reservations.find(r => r.id === id) : null;
  const e = validateRange(d.entrada, d.salida, prev ? prev.entrada : null);
  const g = db.guests.find(x => x.id === d.huespedId);
  if (!g || g.activo === false) e.huespedId = 'Elija un huésped de la lista';
  const room = db.rooms.find(x => x.id === d.habitacionId);
  if (!room || room.activo === false) e.habitacionId = 'Elija una habitación de la lista';
  const n = Number(d.numHuespedes);
  if (!Number.isInteger(n) || n < 1) e.numHuespedes = 'Indique al menos 1 huésped';
  else if (room && n > room.capacidad) e.numHuespedes = `La habitación admite máximo ${plural(room.capacidad, 'huésped', 'huéspedes')}`;
  if (!e.numHuespedes && companions(d.acompanantes).length > n - 1) e.acompanantes = n === 1 ? 'Con 1 huésped no se registran acompañantes' : `Máximo ${plural(n - 1, 'acompañante', 'acompañantes')} además del titular`;
  if (String(d.observaciones || '').length > 300) e.observaciones = 'Máximo 300 caracteres';
  if (!e.habitacionId && !e.entrada && !e.salida) {
    if (GC.rooms.maintOverlaps(room, d.entrada, d.salida)) e.habitacionId = `La habitación ${room.numero} tiene mantenimiento del ${fmtDate(room.mantenimiento.desde)} al ${fmtDate(room.mantenimiento.hasta)}`;
    else {
      const cross = conflicts(db, room.id, d.entrada, d.salida, id);
      if (cross.length) e.habitacionId = `La habitación ${room.numero} ya está reservada en esas fechas (${cross.map(code).join(', ')})`;
    }
  }
  if (!id) {
    const a = round2(d.anticipo || 0);
    if (a < 0) e.anticipo = 'No puede ser negativo';
    else if (a > 0 && !Object.keys(e).length && a > quote(db, room, d.entrada, d.salida).total) e.anticipo = `No puede superar el total estimado (${money(quote(db, room, d.entrada, d.salida).total)})`;
    if (a > 0 && !GC.config.METODOS_PAGO.includes(d.metodoAnticipo)) e.metodoAnticipo = 'Elija el método de pago';
  }
  if (!e.huespedId && !e.entrada && !e.salida && !d.confirmaSolape) {
    const own = guestOverlaps(db, d.huespedId, d.entrada, d.salida, id);
    if (own.length) e.confirmaSolape = `El huésped ya tiene ${own.map(code).join(', ')} en esas fechas. Confirme para continuar.`;
  }
  return e;
}

function save(data, id) {
  return command('reservations.manage', db => {
    let r = id ? find(db, 'reservations', id, 'La reserva') : null;
    assert(!r || r.estado === 'Pendiente', 'Solo se pueden editar reservas pendientes');
    throwFirst(validate(db, data, id));
    const room = db.rooms.find(x => x.id === data.habitacionId);
    const shared = guestOverlaps(db, data.huespedId, data.entrada, data.salida, id);
    let cambios = [];
    const fields = {
      habitacionId: data.habitacionId, huespedId: data.huespedId, entrada: data.entrada, salida: data.salida,
      numHuespedes: Number(data.numHuespedes), acompanantes: companions(data.acompanantes),
      observaciones: String(data.observaciones || '').trim(), totalEstimado: quote(db, room, data.entrada, data.salida).total
    };
    if (r) {
      const pagado = sum(db.payments.filter(p => p.reservaId === r.id), p => p.monto);
      assert(pagado <= fields.totalEstimado, `El anticipo registrado (${money(pagado)}) supera el nuevo total estimado`, 'salida');
      cambios = diff(r, fields, [['habitacionId', 'Habitación', x => db.rooms.find(h => h.id === x).numero], ['huespedId', 'Titular', x => GC.guests.name(db, x)],
        ['entrada', 'Entrada', fmtDate], ['salida', 'Salida', fmtDate], ['numHuespedes', 'Huéspedes'], ['acompanantes', 'Acompañantes'], ['observaciones', 'Observaciones'], ['totalEstimado', 'Total estimado', money]]);
      Object.assign(r, fields);
    } else {
      r = Object.assign({ id: GC.repo.nextId(db, 'reservation'), estado: 'Pendiente', motivoCancelacion: '', creada: GC.clock.today() }, fields);
      db.reservations.push(r);
      if (round2(data.anticipo || 0) > 0) GC.billing.addPayment(db, r.id, data.metodoAnticipo, round2(data.anticipo), GC.clock.today(), 'Anticipo');
    }
    audit(db, id ? 'Editar' : 'Crear', 'Reserva', `${code(r)} · Hab. ${room.numero} · ${fmtDate(r.entrada)} a ${fmtDate(r.salida)}${shared.length ? ` · solape del titular confirmado con ${shared.map(code).join(', ')}` : ''}`, cambios);
    return r;
  });
}

function cancel(id, motivo) {
  return command('reservations.manage', db => {
    const r = find(db, 'reservations', id, 'La reserva');
    assert(r.estado === 'Pendiente', 'Solo se pueden cancelar reservas pendientes');
    r.motivoCancelacion = required(motivo, 'Escriba el motivo de la cancelación (mínimo 5 caracteres)', 'motivo');
    r.estado = 'Cancelada';
    audit(db, 'Cancelar', 'Reserva', `${code(r)} · ${r.motivoCancelacion}`, change('Estado', 'Pendiente', 'Cancelada'));
  });
}

const noShowAllowed = r => isExpired(r);
function noShow(id) {
  return command('reservations.manage', db => {
    const r = find(db, 'reservations', id, 'La reserva');
    assert(noShowAllowed(r), 'Solo se marca No-show una reserva pendiente cuya fecha de entrada ya pasó');
    r.estado = 'No-show';
    audit(db, 'Marcar No-show', 'Reserva', code(r), change('Estado', 'Pendiente', 'No-show'));
  });
}

/* Filtros rápidos: hoy (llegadas y salidas del día), próximas (llegan después de hoy) y vencidas */
const QUICK = {
  hoy: r => { const t = GC.clock.today(); return (r.estado === 'Pendiente' && r.entrada === t) || (r.estado === 'En estadía' && r.salida === t); },
  proximas: r => r.estado === 'Pendiente' && r.entrada > GC.clock.today(),
  vencidas: r => isExpired(r)
};
const quickFilter = (list, key) => (QUICK[key] ? list.filter(QUICK[key]) : list.slice());

GC.reservations = { quickFilter, guestOverlaps, STATES, isLive, isExpired, code, nights, effectiveEnd, overlaps, conflicts, validateRange, quote, availability, roomChoices, companions, validate, save, cancel, noShow, noShowAllowed };
})(typeof window !== 'undefined' ? window : globalThis);

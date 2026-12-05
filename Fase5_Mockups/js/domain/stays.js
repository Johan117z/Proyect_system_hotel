/* Estadías: check-in, servicios y check-out (con política de salida anticipada). */
(function (root) {
'use strict';
const GC = root.GC;
const { diffDays, parseDate, fmtDate, round2, sum, money, clone } = GC.util;
const { assert, throwFirst, required, command, audit, find } = GC.rules;

function checkInBlockReason(db, rv) {
  const today = GC.clock.today();
  if (!rv || rv.estado !== 'Pendiente') return 'El check-in solo es posible con una reserva pendiente';
  if (today < rv.entrada) return `La entrada es el ${fmtDate(rv.entrada)}`;
  if (today >= rv.salida) return `La reserva venció (salida ${fmtDate(rv.salida)}). Márquela como No-show o cree otra`;
  const room = db.rooms.find(r => r.id === rv.habitacionId);
  if (!room || room.activo === false) return 'La habitación de la reserva no está activa';
  const st = GC.rooms.statusToday(room);
  if (st !== 'Disponible') return `La habitación ${room.numero} está en estado ${st}`;
  return null;
}

function checkIn(reservaId) {
  return command('stays.operate', db => {
    const rv = find(db, 'reservations', reservaId, 'La reserva'), why = checkInBlockReason(db, rv);
    assert(!why, why);
    const room = db.rooms.find(r => r.id === rv.habitacionId);
    // Precio e impuestos quedan congelados en el check-in
    const stay = {
      id: GC.repo.nextId(db, 'stay'), reservaId: rv.id, habitacionId: room.id, huespedId: rv.huespedId, checkIn: GC.clock.today(), checkOut: null,
      tarifa: room.tarifa, cargoExtra: room.cargoExtra || 0, cargoExtraConcepto: room.cargoExtraConcepto || '',
      impuestos: clone(db.settings.impuestos.filter(t => t.activo)), servicios: [], estado: 'Activa', finCobro: null, politica: null
    };
    db.stays.push(stay);
    rv.estado = 'En estadía'; room.estado = 'Ocupada';
    audit(db, 'Check-in', 'Estadía', `${GC.reservations.code(rv)} · Hab. ${room.numero}`);
    return stay;
  });
}

function validateService(db, stayId, d) {
  const e = {}, s = db.stays.find(x => x.id === stayId), cant = Number(d.cantidad), unit = round2(d.valorUnit), f = parseDate(d.fecha);
  if (!String(d.concepto || '').trim()) e.concepto = 'Campo obligatorio';
  else if (d.concepto.length > 80) e.concepto = 'Máximo 80 caracteres';
  if (!Number.isInteger(cant) || cant < 1 || cant > 999) e.cantidad = 'Entre 1 y 999';
  if (!(unit > 0)) e.valorUnit = 'Debe ser mayor que cero';
  else if (!e.cantidad && sum(s.servicios.filter(x => !x.anulado), x => x.cantidad * x.valorUnit) + cant * unit > GC.config.MAX_AMOUNT) e.valorUnit = `Los servicios de una estadía no pueden superar ${money(GC.config.MAX_AMOUNT)}`;
  if (!f) e.fecha = 'Elija una fecha válida';
  else if (f < s.checkIn || f > GC.clock.today()) e.fecha = `Debe estar entre el ${fmtDate(s.checkIn)} y hoy`;
  return e;
}
function addService(stayId, data) {
  return command('stays.operate', db => {
    const s = find(db, 'stays', stayId, 'La estadía');
    assert(s.estado === 'Activa', 'Solo se agregan servicios a una estadía activa');
    throwFirst(validateService(db, stayId, data));
    const item = { id: GC.repo.nextId(db, 'service'), concepto: data.concepto.trim(), cantidad: Number(data.cantidad), valorUnit: round2(data.valorUnit), fecha: data.fecha, anulado: null };
    s.servicios.push(item);
    audit(db, 'Agregar servicio', 'Estadía', `${item.concepto} × ${item.cantidad} · ${money(item.cantidad * item.valorUnit)}`);
    return item;
  });
}
const serviceInvoice = (db, stayId, serviceId) => GC.folio.liveInvoices(db, stayId).find(i => i.lineas.some(l => l.key === `S:${serviceId}`)) || null;
function voidService(stayId, serviceId, motivo) {
  return command('billing.void', db => {
    const s = find(db, 'stays', stayId, 'La estadía'), item = s.servicios.find(x => x.id === serviceId);
    assert(!!item && !item.anulado, 'El servicio no existe o ya está anulado');
    const inv = serviceInvoice(db, stayId, serviceId);
    assert(!inv, inv && `El servicio ya está en la factura ${inv.numero}; para anularlo, anule primero la factura`);
    assert(s.estado === 'Activa', 'La estadía ya finalizó');
    item.anulado = { motivo: required(motivo, 'Escriba el motivo de la anulación (mínimo 5 caracteres)', 'motivo'), fecha: GC.clock.today(), usuario: GC.auth.user(db).user };
    audit(db, 'Anular servicio', 'Estadía', `${item.concepto} · ${item.anulado.motivo}`, GC.rules.change('Servicio', money(item.cantidad * item.valorUnit), 'Anulado'));
  });
}

/* Resumen previo al check-out. politica: 'recalcular' | 'cobrar' (solo aplica a salidas anticipadas) */
function previewCheckOut(db, stayId, politica) {
  const s = db.stays.find(x => x.id === stayId), rv = db.reservations.find(r => r.id === s.reservaId), today = GC.clock.today();
  const anticipada = today < rv.salida, vencida = today > rv.salida;
  let bloqueoRecalculo = null;
  if (anticipada) {
    const end = GC.folio.chargeEnd(rv, s, 'recalcular');
    const inv = GC.folio.liveInvoices(db, stayId).find(i => i.lineas.some(l => l.tipo === 'alojamiento' && l.fecha >= end));
    if (inv) bloqueoRecalculo = `Las noches no usadas ya están en la factura ${inv.numero}. Un administrador debe anularla para recalcular.`;
  }
  let p = anticipada ? (politica || db.settings.politicas.salidaAnticipada) : 'cobrar';
  if (p === 'recalcular' && bloqueoRecalculo) p = 'cobrar';
  const folio = GC.folio.of(db, stayId, { politica: p });
  return {
    reserva: rv, anticipada, vencida, politica: p, bloqueoRecalculo, folio,
    nochesReservadas: diffDays(rv.entrada, rv.salida), porFacturar: folio.sinFacturar.total, saldo: folio.saldo,
    exigeSaldoCero: db.settings.politicas.exigirSaldoCero
  };
}

/* Reparte el cobro (saldo > 0) o la devolución (saldo < 0) entre uno o varios métodos.
   Acepta opts.pagos = [{ metodo, monto }] o, por compatibilidad, opts.metodo con el saldo completo. */
function settlement(saldo, o, exigeSaldoCero) {
  if (saldo === 0) { assert(!(o.pagos && o.pagos.length), 'La cuenta está en cero: no hay nada que cobrar', 'pagos'); return []; }
  const due = Math.abs(saldo);
  const pagos = (o.pagos || (o.metodo ? [{ metodo: o.metodo, monto: due }] : [])).map(p => ({ metodo: p.metodo, monto: round2(p.monto) }));
  if (!pagos.length) {
    assert(saldo > 0, `Hay un saldo a favor del huésped de ${money(due)}: registre la devolución`, 'metodo');
    assert(!exigeSaldoCero, `Saldo pendiente de ${money(due)}: registre el pago para hacer el check-out`, 'metodo');
    return [];
  }
  pagos.forEach(p => {
    assert(GC.config.METODOS_PAGO.includes(p.metodo), 'Elija el método de pago', 'metodo');
    assert(p.monto > 0, `Escriba un valor mayor que cero para ${p.metodo}`, 'pagos');
  });
  assert(new Set(pagos.map(p => p.metodo)).size === pagos.length, 'No repita el método de pago', 'pagos');
  const total = round2(sum(pagos, p => p.monto));
  if (saldo < 0) assert(total === due, `La devolución debe sumar exactamente ${money(due)}`, 'pagos');
  else {
    assert(total <= due, `Los pagos suman ${money(total)} y superan el saldo de ${money(due)}`, 'pagos');
    assert(!exigeSaldoCero || total === due, `Falta distribuir ${money(round2(due - total))} para cubrir el saldo de ${money(due)}`, 'pagos');
  }
  return pagos;
}

/* opts: { politica, emitir: boolean, pagos: [{ metodo, monto }] | metodo } */
function checkOut(stayId, opts) {
  const o = opts || {};
  return command('stays.operate', db => {
    const s = find(db, 'stays', stayId, 'La estadía');
    assert(s.estado === 'Activa', 'La estadía no está activa');
    const rv = db.reservations.find(r => r.id === s.reservaId);
    assert(!(o.politica === 'recalcular' && previewCheckOut(db, stayId, 'recalcular').bloqueoRecalculo), previewCheckOut(db, stayId, 'recalcular').bloqueoRecalculo);
    const pv = previewCheckOut(db, stayId, o.politica);
    if (pv.porFacturar > 0 || pv.folio.sinFacturar.lineas.length) {
      assert(!!o.emitir, `Hay cargos sin facturar por ${money(pv.porFacturar)}. Emita la factura antes del check-out`, 'emitir');
      GC.auth.require('billing.operate');
      GC.billing.createInvoice(db, stayId, { politica: pv.politica, final: true });
    }
    const saldo = GC.folio.of(db, stayId, { politica: pv.politica }).saldo;
    const pagos = settlement(saldo, o, pv.exigeSaldoCero);
    if (pagos.length) GC.auth.require('billing.operate');
    pagos.forEach(p => GC.billing.addPayment(db, rv.id, p.metodo, saldo > 0 ? p.monto : -p.monto, GC.clock.today(), saldo > 0 ? 'Abono' : 'Devolución'));
    s.finCobro = GC.folio.chargeEnd(rv, s, pv.politica);
    s.politica = pv.anticipada ? pv.politica : null;
    s.estado = 'Finalizada'; s.checkOut = GC.clock.today();
    rv.estado = 'Finalizada';
    const room = db.rooms.find(r => r.id === s.habitacionId);
    room.estado = 'Limpieza';
    audit(db, 'Check-out', 'Estadía', `${GC.reservations.code(rv)} · Hab. ${room.numero}${pv.anticipada ? ` · salida anticipada (${pv.politica})` : ''}`);
    return s;
  });
}

const active = db => db.stays.filter(s => s.estado === 'Activa');
const dueDate = (db, s) => db.reservations.find(r => r.id === s.reservaId).salida;

GC.stays = { checkInBlockReason, checkIn, validateService, addService, serviceInvoice, voidService, previewCheckOut, checkOut, active, dueDate };
})(typeof window !== 'undefined' ? window : globalThis);

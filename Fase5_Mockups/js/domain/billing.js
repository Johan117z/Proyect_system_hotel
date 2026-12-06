/* Facturas y pagos. Una factura emitida es inmutable: solo puede anularse con motivo.
   Los pagos pertenecen a la cuenta (reserva) y se aplican a las facturas vigentes en orden de emisión;
   por eso su estado (Emitida, Pagada parcial, Pagada, Anulada) se calcula y nunca se edita a mano. */
(function (root) {
'use strict';
const GC = root.GC;
const { parseDate, round2, sum, money, clone } = GC.util;
const { assert, required, command, audit, change, find } = GC.rules;

const stayOfReservation = (db, reservaId) => db.stays.find(s => s.reservaId === reservaId);

// Reparte lo pagado entre las facturas vigentes de la estadía
function allocation(db, stayId) {
  const stay = db.stays.find(s => s.id === stayId), map = new Map();
  let pool = sum(GC.folio.payments(db, stay.reservaId), p => p.monto);
  GC.folio.liveInvoices(db, stayId).forEach(i => { const x = Math.max(0, Math.min(i.total, pool)); map.set(i.id, round2(x)); pool = round2(pool - x); });
  return { porFactura: map, sinAplicar: Math.max(0, pool) };
}
function status(db, inv) {
  if (inv.anulacion) return { estado: 'Anulada', pagado: 0, saldo: 0 };
  const pagado = allocation(db, inv.estadiaId).porFactura.get(inv.id) || 0;
  return { estado: pagado >= inv.total ? 'Pagada' : pagado > 0 ? 'Pagada parcial' : 'Emitida', pagado, saldo: round2(inv.total - pagado) };
}

/* Crea una factura (uso interno: la llaman issue y el check-out).
   - por defecto: solo lo consumido a la fecha;
   - anticipada: incluye además noches por consumir y la factura queda rotulada;
   - final (check-out): liquida todo el periodo que se cobra según la política de salida. */
function createInvoice(db, stayId, opts) {
  const o = opts || {}, f = GC.folio.of(db, stayId, { politica: o.politica }), s = f.stay, today = GC.clock.today();
  const pick = o.final || o.anticipada ? f.sinFacturar : f.consumidoSinFacturar;
  assert(pick.lineas.length > 0, f.sinFacturar.lineas.length ? 'No hay consumos a la fecha sin facturar. Puede emitir una factura anticipada.' : 'No hay cargos pendientes por facturar');
  const anticipada = !o.final && pick.lineas.some(l => !f.consumidoSinFacturar.lineas.some(x => x.key === l.key));
  const early = today < db.reservations.find(x => x.id === s.reservaId).salida;
  const lineas = clone(pick.lineas).map(l => { delete l.factura; if (o.final && early && l.tipo === 'alojamiento' && l.fecha >= today && l.fecha > s.checkIn) l.concepto += ' (cobrada por salida anticipada)'; return l; });
  const g = db.guests.find(x => x.id === s.huespedId), r = db.rooms.find(x => x.id === s.habitacionId), user = GC.auth.user(db);
  const id = GC.repo.nextId(db, 'invoice');
  const inv = {
    id, numero: `F-${String(id).padStart(4, '0')}`, estadiaId: s.id, huespedId: s.huespedId, emitidaPor: user ? user.id : null,
    tipo: anticipada ? 'Anticipada' : f.facturas.length ? 'Complementaria' : 'Principal', anticipada, fecha: today,
    huespedNombre: GC.guests.fullName(g), documento: `${g.tipoDoc} ${g.documento}`, habitacionNumero: r.numero, habitacionTipo: r.tipo, checkIn: s.checkIn,
    lineas, subtotal: sum(lineas, l => l.total), impuestos: clone(pick.impuestos), total: pick.total, anulacion: null
  };
  db.invoices.push(inv);
  audit(db, 'Emitir', 'Factura', `${inv.numero} (${inv.tipo.toLowerCase()}) · ${money(inv.total)}`);
  return inv;
}
const issue = (stayId, opts) => command('billing.operate', db => { find(db, 'stays', stayId, 'La estadía'); return createInvoice(db, stayId, { anticipada: !!(opts && opts.anticipada) }); });

function voidInvoice(id, motivo) {
  return command('billing.void', db => {
    const inv = find(db, 'invoices', id, 'La factura');
    assert(!inv.anulacion, 'La factura ya está anulada');
    const why = required(motivo, 'Escriba el motivo de la anulación (mínimo 5 caracteres)', 'motivo');
    inv.anulacion = { motivo: why, fecha: GC.clock.today(), usuario: GC.auth.user(db).user };
    audit(db, 'Anular', 'Factura', `${inv.numero} · ${why}`, change('Estado', 'Vigente', 'Anulada'));
  });
}

// Cuánto se puede recibir en la cuenta: saldo del folio, o lo que falta del total estimado si aún no hay check-in
function outstanding(db, reservaId) {
  const s = stayOfReservation(db, reservaId);
  if (s) return GC.folio.of(db, s.id).saldo;
  const r = db.reservations.find(x => x.id === reservaId);
  return r && r.estado === 'Pendiente' ? round2(r.totalEstimado - sum(GC.folio.payments(db, reservaId), p => p.monto)) : 0;
}

function addPayment(db, reservaId, metodo, monto, fecha, tipo) {
  assert(GC.config.METODOS_PAGO.includes(metodo), 'Elija el método de pago', 'metodo');
  const id = GC.repo.nextId(db, 'payment');
  const user = GC.auth.user(db);
  db.payments.push({ id, reservaId, metodo, monto: round2(monto), fecha, tipo, usuarioId: user ? user.id : null });
  audit(db, tipo === 'Devolución' ? 'Registrar devolución' : 'Registrar pago', 'Pago', `${GC.reservations.code(db.reservations.find(r => r.id === reservaId))} · ${money(Math.abs(monto))} · ${metodo}`);
}

function validatePayment(db, reservaId, d) {
  const e = {}, max = outstanding(db, reservaId), v = round2(d.monto);
  if (!GC.config.METODOS_PAGO.includes(d.metodo)) e.metodo = 'Elija el método de pago';
  if (!(v > 0)) e.monto = 'Debe ser mayor que cero';
  else if (v > max) e.monto = `No puede superar el saldo (${money(Math.max(0, max))})`;
  const f = parseDate(d.fecha);
  if (!f) e.fecha = 'Elija una fecha válida';
  else if (f > GC.clock.today()) e.fecha = 'No puede ser una fecha futura';
  return e;
}
function pay(reservaId, data) {
  return command('billing.operate', db => {
    find(db, 'reservations', reservaId, 'La reserva');
    GC.rules.throwFirst(validatePayment(db, reservaId, data));
    addPayment(db, reservaId, data.metodo, data.monto, data.fecha, stayOfReservation(db, reservaId) ? 'Abono' : 'Anticipo');
  });
}

/* Pago dividido fuera del check-out: varios métodos en una sola operación; si uno falla no se registra ninguno.
   data: { pagos: [{ metodo, monto }], fecha } */
function paySplit(reservaId, data) {
  return command('billing.operate', db => {
    find(db, 'reservations', reservaId, 'La reserva');
    const pagos = (data.pagos || []).map(p => ({ metodo: p.metodo, monto: round2(p.monto) }));
    assert(pagos.length > 0, 'Elija el método de pago', 'metodo');
    assert(new Set(pagos.map(p => p.metodo)).size === pagos.length, 'No repita el método de pago', 'pagos');
    pagos.forEach(p => assert(p.monto > 0, `Escriba un valor mayor que cero${p.metodo ? ` para ${p.metodo}` : ''}`, 'pagos'));
    const tipo = stayOfReservation(db, reservaId) ? 'Abono' : 'Anticipo';
    // Cada pago se valida contra el saldo que dejan los anteriores
    pagos.forEach(p => {
      GC.rules.throwFirst(validatePayment(db, reservaId, { metodo: p.metodo, monto: p.monto, fecha: data.fecha }));
      addPayment(db, reservaId, p.metodo, p.monto, data.fecha, tipo);
    });
    return pagos;
  });
}

/* ================= ÚNICO CÁLCULO DE DINERO =================
   Panel, Facturación y Reportes usan estas funciones. Siempre se cumple:
     facturado − recaudado en facturas = saldo de facturas
     recaudado en facturas + anticipos sin facturar = pagos netos recibidos (sin filtro) */
function invoiceTotals(db, invoices) {
  const live = invoices.filter(i => !i.anulacion), states = live.map(i => status(db, i));
  return { facturado: sum(live, i => i.total), recaudado: sum(states, s => s.pagado), saldo: sum(states, s => s.saldo), anulado: sum(invoices.filter(i => i.anulacion), i => i.total) };
}
// Dinero recibido que todavía no está aplicado a ninguna factura vigente (anticipos y abonos)
function unapplied(db) {
  const ids = [...new Set(db.payments.map(p => p.reservaId))];
  return sum(ids, id => { const s = stayOfReservation(db, id); return s ? allocation(db, s.id).sinAplicar : sum(GC.folio.payments(db, id), p => p.monto); });
}
// Cargos proyectados sin facturar, menos lo pagado que aún no está aplicado
const openAccounts = db => sum(db.stays, s => Math.max(0, GC.folio.of(db, s.id).sinFacturar.total - allocation(db, s.id).sinAplicar));
function summary(db) {
  return Object.assign(invoiceTotals(db, db.invoices), { anticipos: unapplied(db), cuentas: openAccounts(db), pagosNetos: sum(db.payments, p => p.monto) });
}
function totals(db) { GC.auth.require('billing.totals'); return summary(db); }

/* Lo que puede listar el usuario: el administrador todo; recepción solo lo que emitió */
function visibleInvoices(db) {
  if (GC.auth.can('billing.totals')) return db.invoices.slice();
  const u = GC.auth.user(db);
  return u ? db.invoices.filter(i => i.emitidaPor === u.id) : [];
}
// Turno del usuario: lo que él mismo registró hoy
function shift(db) {
  const u = GC.auth.user(db), today = GC.clock.today();
  const pagos = u ? db.payments.filter(p => p.usuarioId === u.id && p.fecha === today) : [];
  return {
    fecha: today, pagos, recibido: sum(pagos, p => p.monto),
    porMetodo: GC.config.METODOS_PAGO.map(m => ({ metodo: m, valor: sum(pagos.filter(p => p.metodo === m), p => p.monto) })),
    facturas: u ? db.invoices.filter(i => i.emitidaPor === u.id && i.fecha === today) : []
  };
}

GC.billing = { allocation, status, createInvoice, issue, voidInvoice, outstanding, addPayment, validatePayment, pay, paySplit, invoiceTotals, unapplied, summary, totals, visibleInvoices, shift, stayOfReservation };
})(typeof window !== 'undefined' ? window : globalThis);

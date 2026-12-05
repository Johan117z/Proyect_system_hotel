/* Facturas y pagos. Una factura emitida es inmutable: solo puede anularse con motivo.
   Los pagos pertenecen a la cuenta (reserva) y se aplican a las facturas vigentes en orden de emisión;
   por eso su estado (Emitida, Pagada parcial, Pagada, Anulada) se calcula y nunca se edita a mano. */
(function (root) {
'use strict';
const GC = root.GC;
const { parseDate, round2, sum, money, clone } = GC.util;
const { assert, required, command, audit, find } = GC.rules;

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

// Crea una factura con lo que aún no se ha facturado (uso interno: la llaman issue y el check-out)
function createInvoice(db, stayId, politica) {
  const f = GC.folio.of(db, stayId, { politica }), s = f.stay;
  assert(f.sinFacturar.lineas.length > 0, 'No hay cargos pendientes por facturar');
  const g = db.guests.find(x => x.id === s.huespedId), r = db.rooms.find(x => x.id === s.habitacionId);
  const id = GC.repo.nextId(db, 'invoice');
  const inv = {
    id, numero: `F-${String(id).padStart(4, '0')}`, estadiaId: s.id, huespedId: s.huespedId,
    tipo: f.facturas.length ? 'Complementaria' : 'Principal', fecha: GC.clock.today(),
    huespedNombre: GC.guests.fullName(g), documento: `${g.tipoDoc} ${g.documento}`, habitacionNumero: r.numero, habitacionTipo: r.tipo, checkIn: s.checkIn,
    lineas: clone(f.sinFacturar.lineas).map(l => { delete l.factura; return l; }),
    subtotal: sum(f.sinFacturar.lineas, l => l.total), impuestos: clone(f.sinFacturar.impuestos), total: f.sinFacturar.total, anulacion: null
  };
  db.invoices.push(inv);
  audit(db, 'Emitir', 'Factura', `${inv.numero} (${inv.tipo.toLowerCase()}) · ${money(inv.total)}`);
  return inv;
}
const issue = stayId => command('billing.operate', db => { find(db, 'stays', stayId, 'La estadía'); return createInvoice(db, stayId); });

function voidInvoice(id, motivo) {
  return command('billing.void', db => {
    const inv = find(db, 'invoices', id, 'La factura');
    assert(!inv.anulacion, 'La factura ya está anulada');
    const why = required(motivo, 'Escriba el motivo de la anulación (mínimo 5 caracteres)', 'motivo');
    inv.anulacion = { motivo: why, fecha: GC.clock.today(), usuario: GC.auth.user(db).user };
    audit(db, 'Anular', 'Factura', `${inv.numero} · ${why}`);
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
  db.payments.push({ id, reservaId, metodo, monto: round2(monto), fecha, tipo });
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

// Saldo de facturas emitidas y cuentas abiertas (consumos aún sin facturar), por separado
function receivables(db) {
  let facturas = 0, cuentas = 0;
  db.invoices.forEach(i => { facturas += status(db, i).saldo; });
  db.stays.forEach(s => { cuentas += Math.max(0, GC.folio.of(db, s.id).sinFacturar.total - allocation(db, s.id).sinAplicar); });
  return { facturas: round2(facturas), cuentas: round2(cuentas), total: round2(facturas + cuentas) };
}
function totals(db) {
  const vigentes = db.invoices.filter(i => !i.anulacion);
  return {
    facturado: sum(vigentes, i => i.total),
    cobrado: sum(db.payments, p => p.monto),
    anulado: sum(db.invoices.filter(i => i.anulacion), i => i.total),
    porCobrar: receivables(db)
  };
}

GC.billing = { allocation, status, createInvoice, issue, voidInvoice, outstanding, addPayment, validatePayment, pay, receivables, totals, stayOfReservation };
})(typeof window !== 'undefined' ? window : globalThis);

/* Folio (cuenta de la estadía). Cálculo puro: líneas noche a noche, cargo extra, servicios,
   impuestos, pagos y las tres cifras: consumido a hoy, proyectado a la salida y saldo. */
(function (root) {
'use strict';
const GC = root.GC;
const { addDays, dateRange, fmtDate, round2, sum } = GC.util;

// Impuestos sobre las líneas cuyo tipo esté en la base de cada impuesto. Se redondean al peso.
function taxes(list, lines) {
  return list.map(t => {
    const base = sum(lines.filter(l => t.aplica.includes(l.tipo)), l => l.total);
    return { id: t.id, nombre: t.nombre, tasa: t.tasa, base, valor: Math.round(base * t.tasa / 100) };
  }).filter(t => t.valor > 0);
}
// Suma impuestos del mismo nombre y tasa provenientes de varias facturas
function mergeTaxes(lists) {
  const map = new Map();
  lists.forEach(list => list.forEach(t => {
    const k = `${t.id}|${t.tasa}`, x = map.get(k);
    if (x) { x.base = round2(x.base + t.base); x.valor = round2(x.valor + t.valor); } else map.set(k, Object.assign({}, t));
  }));
  return [...map.values()];
}

const liveInvoices = (db, stayId) => db.invoices.filter(i => i.estadiaId === stayId && !i.anulacion).sort((a, b) => a.id - b.id);
const payments = (db, reservaId) => db.payments.filter(p => p.reservaId === reservaId).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);

/* Fin del periodo que se cobra (excluyente):
   - estadía finalizada: el que quedó fijado en el check-out;
   - salida anticipada con política "recalcular": hasta hoy (mínimo una noche);
   - salida vencida: las noches adicionales hasta hoy también se cobran;
   - en los demás casos: la fecha de salida reservada. */
function chargeEnd(rv, stay, politica) {
  const today = GC.clock.today();
  if (stay.estado === 'Finalizada') return stay.finCobro;
  if (today > rv.salida) return today;
  if (politica === 'recalcular' && today < rv.salida) return today > rv.entrada ? today : addDays(rv.entrada, 1);
  return rv.salida;
}

function chargeLines(db, stay, politica) {
  const rv = db.reservations.find(r => r.id === stay.reservaId);
  const end = chargeEnd(rv, stay, politica);
  const lines = dateRange(rv.entrada, end).map(d => ({
    key: `N:${d}`, tipo: 'alojamiento', fecha: d, concepto: `Alojamiento · noche del ${fmtDate(d)}`, cantidad: 1, valorUnit: stay.tarifa, total: stay.tarifa
  }));
  if (stay.cargoExtra) lines.push({ key: 'X', tipo: 'cargo', fecha: stay.checkIn, concepto: `${stay.cargoExtraConcepto || 'Cargo extra'} (se cobra una vez por estadía)`, cantidad: 1, valorUnit: stay.cargoExtra, total: stay.cargoExtra });
  stay.servicios.filter(s => !s.anulado).forEach(s => lines.push({
    key: `S:${s.id}`, tipo: 'servicio', fecha: s.fecha, concepto: s.concepto, cantidad: s.cantidad, valorUnit: s.valorUnit, total: round2(s.cantidad * s.valorUnit), servicioId: s.id
  }));
  return { lines, end };
}

function of(db, stayId, opts) {
  const o = opts || {}, today = GC.clock.today();
  const stay = db.stays.find(s => s.id === stayId);
  const { lines, end } = chargeLines(db, stay, o.politica);
  const invoices = liveInvoices(db, stayId);
  const billed = new Map();
  invoices.forEach(i => i.lineas.forEach(l => billed.set(l.key, i)));
  const all = lines.map(l => Object.assign({}, l, { factura: billed.has(l.key) ? billed.get(l.key).numero : null }));
  // Lo ya facturado es inmutable: permanece en la cuenta aunque el periodo calculado cambie
  invoices.forEach(i => i.lineas.forEach(l => { if (!all.some(x => x.key === l.key)) all.push(Object.assign({}, l, { factura: i.numero })); }));
  const order = { alojamiento: 0, cargo: 1, servicio: 2 };
  all.sort((a, b) => order[a.tipo] - order[b.tipo] || a.fecha.localeCompare(b.fecha));

  const unbilled = all.filter(l => !l.factura);
  /* CONSUMIDO A LA FECHA: noches ya transcurridas (la primera cuenta desde el check-in), más cargo extra y
     servicios registrados hasta hoy. Es el mismo corte que usa la salida anticipada con "recalcular",
     así una factura de lo consumido nunca impide recalcular. */
  const rv = db.reservations.find(r => r.id === stay.reservaId), cut = today > rv.entrada ? today : addDays(rv.entrada, 1);
  const used = l => stay.estado === 'Finalizada' || (l.tipo === 'alojamiento' ? l.fecha < cut : l.fecha <= today);
  const ready = unbilled.filter(used), readyTaxes = taxes(stay.impuestos, ready);
  const unbilledTaxes = taxes(stay.impuestos, unbilled);
  const unbilledTotal = round2(sum(unbilled, l => l.total) + sum(unbilledTaxes, t => t.valor));
  const impuestos = mergeTaxes([...invoices.map(i => i.impuestos), unbilledTaxes]);
  const subtotal = sum(all, l => l.total);
  const proyectado = round2(subtotal + sum(impuestos, t => t.valor));
  const consumidas = all.filter(used);
  const consumido = consumidas.length === all.length ? proyectado : round2(sum(consumidas, l => l.total) + sum(taxes(stay.impuestos, consumidas), t => t.valor));
  const pagos = payments(db, stay.reservaId);
  const pagado = sum(pagos, p => p.monto);
  const part = tipo => sum(all.filter(l => l.tipo === tipo), l => l.total);
  return {
    stay, fin: end, lineas: all, anulados: stay.servicios.filter(s => s.anulado),
    noches: all.filter(l => l.tipo === 'alojamiento').length,
    alojamiento: part('alojamiento'), cargoExtra: part('cargo'), servicios: part('servicio'),
    subtotal, impuestos, consumido, proyectado, pagos, pagado, saldoHoy: round2(consumido - pagado), saldo: round2(proyectado - pagado),
    sinFacturar: { lineas: unbilled, impuestos: unbilledTaxes, total: unbilledTotal },
    consumidoSinFacturar: { lineas: ready, impuestos: readyTaxes, total: round2(sum(ready, l => l.total) + sum(readyTaxes, t => t.valor)) }, facturas: invoices
  };
}

GC.folio = { taxes, mergeTaxes, liveInvoices, payments, chargeEnd, chargeLines, of };
})(typeof window !== 'undefined' ? window : globalThis);

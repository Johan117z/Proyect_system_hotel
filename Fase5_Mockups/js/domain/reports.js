/* Reportes de ocupación e ingresos, y exportación CSV. */
(function (root) {
'use strict';
const GC = root.GC;
const { addDays, diffDays, dateRange, parseDate, sum } = GC.util;
const { assert, command, audit } = GC.rules;

function today() {
  GC.auth.require('reports.today');
  const db = GC.repo.db, d = GC.metrics.dashboard(db);
  return { fecha: GC.clock.today(), ocupadas: d.ocupadas, operativas: d.operativas, porcentaje: d.ocupacion, disponibles: d.disponibles, limpieza: d.limpieza, mantenimiento: d.mantenimiento };
}

function validateRange(desde, hasta) {
  const e = {}, a = parseDate(desde), b = parseDate(hasta);
  if (!a) e.desde = 'Elija una fecha válida';
  if (!b) e.hasta = 'Elija una fecha válida';
  else if (a && b < a) e.hasta = 'No puede ser anterior a la fecha inicial';
  else if (b > GC.clock.today()) e.hasta = 'El reporte llega hasta hoy';
  else if (a && diffDays(a, b) > 365) e.hasta = 'El rango máximo es de 366 días';
  return e;
}

// Rango con ambas fechas incluidas
function range(desde, hasta) {
  GC.auth.require('reports.full');
  GC.rules.throwFirst(validateRange(desde, hasta));
  const db = GC.repo.db, vigentes = db.invoices.filter(i => !i.anulacion), inRange = f => f >= desde && f <= hasta;
  const dias = dateRange(desde, addDays(hasta, 1)).map(f => Object.assign(GC.metrics.occupancyOn(db, f), {
    facturado: sum(vigentes.filter(i => i.fecha === f), i => i.total),
    recaudado: sum(db.payments.filter(p => p.fecha === f), p => p.monto)
  }));
  const nochesOcupadas = sum(dias, d => d.ocupadas), nochesDisponibles = sum(dias, d => d.operativas);
  const pagos = db.payments.filter(p => inRange(p.fecha));
  return {
    desde, hasta, dias, nochesOcupadas, nochesDisponibles,
    ocupacion: nochesDisponibles ? Math.round(nochesOcupadas / nochesDisponibles * 100) : 0,
    facturado: sum(dias, d => d.facturado), recaudado: sum(dias, d => d.recaudado),
    porMetodo: GC.config.METODOS_PAGO.map(m => ({ metodo: m, valor: sum(pagos.filter(p => p.metodo === m), p => p.monto) }))
  };
}

// Neutraliza fórmulas al abrir el archivo en una hoja de cálculo
const cell = v => {
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCSV = rows => rows.map(r => r.map(cell).join(';')).join('\r\n');
function csv(desde, hasta) {
  const r = range(desde, hasta);
  command('reports.full', db => audit(db, 'Exportar', 'Reporte', `${desde} a ${hasta}`));
  assert(r.dias.length > 0, 'No hay datos para exportar');
  return toCSV([['Fecha', 'Habitaciones ocupadas', 'Habitaciones operativas', 'Ocupación %', 'Facturado COP', 'Recaudado COP'],
    ...r.dias.map(d => [d.fecha, d.ocupadas, d.operativas, d.porcentaje, d.facturado, d.recaudado]),
    ['Total', r.nochesOcupadas, r.nochesDisponibles, r.ocupacion, r.facturado, r.recaudado]]);
}

GC.reports = { today, validateRange, range, toCSV, csv };
})(typeof window !== 'undefined' ? window : globalThis);

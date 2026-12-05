(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, P = GC.reports;
const { esc, money, fmtDate, addDays, plural } = GC.util;
const { btn, field, dateInput, action } = ui;
ui.state.report = null;

const query = () => ui.state.report || { desde: addDays(GC.clock.today(), -6), hasta: GC.clock.today() };

action('report.csv', 'reports.full', () => {
  const a = query(), blob = new Blob(['﻿' + P.csv(a.desde, a.hasta)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = `reporte_${a.desde}_${a.hasta}.csv`;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  ui.toast('Reporte exportado en formato CSV', 'success');
});

function todayBlock() {
  const t = P.today();
  return `<h2 class="section-title">Ocupación del día · ${fmtDate(t.fecha)}</h2><div class="kpis">
    ${ui.kpi({ icon: 'chart', label: 'Ocupación', value: `${t.porcentaje} %`, sub: `${t.ocupadas} de ${plural(t.operativas, 'habitación operativa', 'habitaciones operativas')}`, tip: GC.metrics.DEFINITIONS.ocupacion })}
    ${ui.kpi({ icon: 'checkc', label: 'Disponibles', value: t.disponibles, sub: 'listas hoy', tip: GC.metrics.DEFINITIONS.disponibles })}
    ${ui.kpi({ icon: 'sparkle', label: 'Limpieza', value: t.limpieza, sub: 'por preparar' })}
    ${ui.kpi({ icon: 'wrench', label: 'Mantenimiento', value: t.mantenimiento, sub: 'fuera de operación hoy' })}</div>`;
}

function results() {
  const a = query(), errors = P.validateRange(a.desde, a.hasta);
  if (Object.keys(errors).length) return `<div class="notice error" role="alert">${ui.ico('alert', 16)}<span>${esc(Object.values(errors)[0])}</span></div>`;
  const r = P.range(a.desde, a.hasta);
  const rows = r.dias.slice().reverse().map(d => ({ cells: [fmtDate(d.fecha), d.ocupadas, d.operativas, `${d.porcentaje} %`, money(d.facturado), money(d.recaudado)] }));
  return `<div class="kpis three">
      ${ui.kpi({ icon: 'chart', label: 'Ocupación promedio', value: `${r.ocupacion} %`, sub: `${r.nochesOcupadas} de ${r.nochesDisponibles} noches-habitación`, tip: 'Noches ocupadas dividido entre noches disponibles de habitaciones operativas.' })}
      ${ui.kpi({ icon: 'file', label: 'Facturado', value: money(r.facturado), money: true, sub: 'por fecha de emisión', tip: 'Facturas no anuladas emitidas en el rango.' })}
      ${ui.kpi({ icon: 'wallet', label: 'Recaudado', value: money(r.recaudado), money: true, sub: 'por fecha de pago', tip: 'Pagos menos devoluciones registrados en el rango.' })}
    </div>
    <p class="small">Recaudo por método: ${r.porMetodo.map(m => `${m.metodo} ${money(m.valor)}`).join(' · ')}</p>
    ${ui.table({ label: 'Ocupación e ingresos por día', cols: [{ h: 'Fecha' }, { h: 'Ocupadas', num: true }, { h: 'Operativas', num: true }, { h: 'Ocupación', num: true }, { h: 'Facturado', num: true }, { h: 'Recaudado', num: true }], rows })}`;
}

function render() {
  if (!GC.auth.can('reports.full')) return `${todayBlock()}<div class="notice">${ui.ico('lock', 16)}<span>Los reportes por rango de fechas, los ingresos y la exportación son exclusivos del Administrador.</span></div>`;
  const a = query();
  return `${todayBlock()}<h2 class="section-title">Ocupación e ingresos por rango</h2>
    <form id="reportForm" class="panel filters" novalidate>${field({ label: 'Desde', control: dateInput('desde', a.desde) })}${field({ label: 'Hasta (incluido)', control: dateInput('hasta', a.hasta) })}
      <button class="btn btn-primary" type="submit">${ui.ico('search', 15)}<span>Consultar</span></button>${btn({ act: 'report.csv', label: 'Exportar CSV', icon: 'download', size: 'md', reason: Object.keys(P.validateRange(a.desde, a.hasta)).length ? 'Corrija el rango de fechas' : '' })}</form>
    <div>${results()}</div>`;
}
document.addEventListener('submit', e => {
  if (e.target.id !== 'reportForm') return;
  e.preventDefault();
  ui.state.report = { desde: e.target.desde.value, hasta: e.target.hasta.value };
  ui.refresh();
});

ui.views.reportes = { title: 'Reportes', section: 'Finanzas', icon: 'chart', perm: 'reports.today', render };
})(window);

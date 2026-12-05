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
  const rows = r.dias.slice().reverse().map(d => ({ cells: [fmtDate(d.fecha), `${d.porcentaje} %<div class="small">${d.ocupadas} de ${d.operativas}</div>`, money(d.facturado), money(d.recaudado), money(d.saldo), money(d.pagos)] }));
  const page = ui.isPhone() ? null : ui.paginate('report', rows);
  const card = (icon, label, value, sub, tip) => ui.kpi({ icon, label, value: money(value), money: true, sub, tip });
  const days = page ? null : ui.m.reportDays(ui.paginate('report', r.dias.slice().reverse(), 7));
  return `<div class="kpis three">
      ${ui.kpi({ icon: 'chart', label: 'Ocupación promedio', value: `${r.ocupacion} %`, sub: `${r.nochesOcupadas} de ${r.nochesDisponibles} noches-habitación`, tip: 'Noches ocupadas dividido entre noches disponibles de habitaciones operativas.' })}
      ${card('file', 'Facturado', r.facturado, 'facturas emitidas en el rango', 'Facturas vigentes emitidas en el rango.')}
      ${card('checkc', 'Recaudado en facturas', r.recaudado, 'de esas facturas', 'Pagos aplicados a las facturas vigentes emitidas en el rango.')}
      ${card('clock', 'Saldo de facturas', r.saldo, 'facturado menos recaudado', GC.metrics.DEFINITIONS.saldo)}
      ${card('wallet', 'Pagos recibidos', r.pagos, 'por fecha de pago', 'Dinero que entró en el rango (pagos, abonos y anticipos menos devoluciones).')}
      ${card('key', 'Anticipos sin facturar', r.anticipos, 'situación a hoy', 'Anticipos y abonos aún no aplicados a ninguna factura vigente.')}
    </div>
    ${ui.methodBar(r.porMetodo)}
    ${days || ui.table({ label: 'Ocupación e ingresos por día', cls: 'dense', cols: [{ h: 'Fecha' }, { h: 'Ocupación', num: true }, { h: 'Facturado', num: true }, { h: 'Recaudado', num: true, tab: false }, { h: 'Saldo', num: true }, { h: 'Pagos recibidos', num: true }], rows: page.items }) + page.nav}`;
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
  ui.state.pages.report = 1;
  ui.refresh();
});

ui.views.reportes = { title: 'Reportes', section: 'Finanzas', icon: 'chart', perm: 'reports.today', render };
})(window);

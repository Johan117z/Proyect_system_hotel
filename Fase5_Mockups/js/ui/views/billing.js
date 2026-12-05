(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, B = GC.billing;
const { esc, money, fmtDate, plural } = GC.util;
const { btn, menu, badge, table, action } = ui;
ui.state.invFilter = 'Todas';

function invoiceHTML(db, inv) {
  const st = B.status(db, inv);
  const stayInv = db.stays.find(s => s.id === inv.estadiaId);
  const lines = inv.lineas.map(l => `<tr><td>${esc(l.concepto)}</td><td class="num">${l.cantidad}</td><td class="num">${money(l.valorUnit)}</td><td class="num">${money(l.total)}</td></tr>`).join('');
  const taxes = inv.impuestos.map(t => `<tr><td colspan="3">${esc(t.nombre)} · ${t.tasa} % ${ui.pending()}</td><td class="num">${money(t.valor)}</td></tr>`).join('');
  const pagos = GC.folio.payments(db, stayInv.reservaId);
  return `<article class="invoice">
    <header class="inv-head"><div class="inv-brand"><span class="mono" aria-hidden="true">GC</span><div><b>${esc(GC.config.HOTEL)}</b><br><span class="small">Factura ${esc(inv.numero)} · ${esc(inv.tipo)} · ${fmtDate(inv.fecha)}</span></div></div>${badge(st.estado)}</header>
    ${inv.anticipada ? `<div class="notice warn">${ui.ico('alert', 16)}<span><b>Factura anticipada:</b> incluye noches aún no consumidas. No se modifica: si la estadía cambia, un administrador la anula con motivo y se emite una nueva.</span></div>` : ''}
    ${inv.anulacion ? `<div class="notice error">${ui.ico('ban', 16)}<span>ANULADA el ${fmtDate(inv.anulacion.fecha)} por ${esc(inv.anulacion.usuario)}. Motivo: ${esc(inv.anulacion.motivo)}</span></div>` : ''}
    <dl class="meta"><div><dt>Huésped</dt><dd>${esc(inv.huespedNombre)}</dd></div><div><dt>Documento</dt><dd>${esc(inv.documento)}</dd></div>
      <div><dt>Habitación</dt><dd>${esc(inv.habitacionNumero)} (${esc(inv.habitacionTipo)})</dd></div><div><dt>Check-in</dt><dd>${fmtDate(inv.checkIn)}</dd></div></dl>
    <table class="table inv-table"><caption class="sr-only">Detalle de la factura ${esc(inv.numero)}</caption><thead><tr><th scope="col">Concepto</th><th scope="col" class="num">Cant.</th><th scope="col" class="num">Valor unitario</th><th scope="col" class="num">Valor</th></tr></thead>
      <tbody>${lines}<tr class="subtotal"><td colspan="3">Subtotal</td><td class="num">${money(inv.subtotal)}</td></tr>${taxes}</tbody>
      <tfoot><tr><td colspan="3">Total</td><td class="num">${money(inv.total)}</td></tr>
        <tr class="plain"><td colspan="3">Pagado (aplicado a esta factura)</td><td class="num">${money(st.pagado)}</td></tr>
        <tr class="plain"><td colspan="3">Saldo de la factura</td><td class="num">${money(st.saldo)}</td></tr></tfoot></table>
    <h3 class="sub-title">Pagos registrados en la cuenta</h3>
    ${pagos.length ? `<ul class="pay-list">${pagos.map(p => `<li><span>${fmtDate(p.fecha)} · ${esc(p.tipo)} · ${esc(p.metodo)}</span><span class="num">${money(p.monto)}</span></li>`).join('')}</ul>` : '<p class="small">Sin pagos registrados.</p>'}
    <p class="legal">${esc(db.settings.textos.leyendaFactura)}<br>${ui.pending()}</p>
  </article>`;
}

function invoiceModal(id) {
  const db = GC.repo.db, inv = db.invoices.find(i => i.id === id), st = B.status(db, inv);
  const extra = ui.btn({ act: 'inv.print', id, label: 'Imprimir', icon: 'printer', size: 'md' })
    + (inv.anulacion ? '' : ui.btn({ act: 'inv.pay', id, label: 'Registrar pago', icon: 'wallet', size: 'md', variant: 'primary', reason: st.saldo > 0 ? '' : 'La factura no tiene saldo' }) + ui.btn({ act: 'inv.void', id, label: 'Anular', icon: 'ban', size: 'md', variant: 'danger-ghost' }));
  ui.openModal({ title: `Factura ${inv.numero}`, wide: true, full: true, saveLabel: null, cancelLabel: 'Cerrar', body: invoiceHTML(db, inv), footerExtra: extra });
}

const find = id => GC.repo.db.invoices.find(i => i.id === id);
const reservationOf = inv => GC.repo.db.stays.find(s => s.id === inv.estadiaId).reservaId;
action('inv.open', null, id => invoiceModal(id));
action('inv.pay', 'billing.operate', id => ui.paymentForm(reservationOf(find(id))));
action('inv.void', 'billing.void', id => { const i = find(id); ui.reasonModal({ title: `Anular factura ${i.numero}`, message: `La factura por <b>${money(i.total)}</b> quedará en estado Anulada y se conservará. Sus cargos volverán a estar pendientes de facturar.`, confirmLabel: 'Anular factura', onConfirm: m => ui.submit(() => B.voidInvoice(id, m), `Factura ${i.numero} anulada`) }); });
action('inv.print', null, id => {
  ui.$('#printRoot').innerHTML = invoiceHTML(GC.repo.db, find(id));
  document.body.classList.add('printing');
  window.print();
});
window.addEventListener('afterprint', () => document.body.classList.remove('printing'));

function render() {
  const db = GC.repo.db, f = ui.state.invFilter, admin = GC.auth.can('billing.totals');
  const card = (label, value, tip, icon, sub) => ui.kpi({ label, value: money(value), tip, icon, money: true, sub });
  let cards;
  if (admin) {
    const t = B.totals(db);
    cards = `<div class="kpis three">
      ${card('Facturado', t.facturado, 'Suma de las facturas vigentes (no anuladas).', 'file')}
      ${card('Recaudado en facturas', t.recaudado, 'Pagos aplicados a facturas vigentes.', 'checkc')}
      ${card('Saldo de facturas', t.saldo, GC.metrics.DEFINITIONS.saldo, 'clock', 'Facturado menos recaudado')}
      ${card('Anticipos sin facturar', t.anticipos, 'Anticipos y abonos recibidos que aún no están aplicados a ninguna factura vigente.', 'wallet')}
      ${card('Cuentas abiertas', t.cuentas, GC.metrics.DEFINITIONS.cuentas, 'key')}
      ${card('Anulado', t.anulado, 'Valor de las facturas anuladas. Se conservan como registro.', 'ban')}
    </div>`;
  } else {
    const t = B.shift(db);
    cards = `<h2 class="section-title">Su turno · ${fmtDate(t.fecha)}</h2><div class="kpis">
      ${card('Recibido por usted', t.recibido, GC.metrics.DEFINITIONS.turno, 'wallet', plural(t.pagos.length, 'movimiento', 'movimientos'))}
      ${t.porMetodo.map(m => card(m.metodo, m.valor, `Movimientos suyos de hoy con ${m.metodo.toLowerCase()}.`, 'checkc')).join('')}
    </div>
    <div class="notice">${ui.ico('lock', 16)}<span>Aquí aparecen las facturas que usted emitió. Las demás se consultan desde la cuenta de cada estadía; los totales del hotel son exclusivos del Administrador.</span></div>`;
  }
  const list = B.visibleInvoices(db).sort((a, b) => b.id - a.id).filter(i => f === 'Todas' || B.status(db, i).estado === f);
  const page = ui.paginate('invoices', list);
  if (ui.isPhone()) return ui.m.billing({ db, cards, list, page, admin });
  const rows = page.items.map(i => {
    const st = B.status(db, i);
    return { cells: [`<strong>${esc(i.numero)}</strong><div class="small">${esc(i.tipo)} · ${fmtDate(i.fecha)}</div>`, `${esc(i.huespedNombre)}<div class="small">Hab. ${esc(i.habitacionNumero)}</div>`, money(i.total), money(st.pagado), money(st.saldo), badge(st.estado),
      ui.rowActions(btn({ act: 'inv.open', id: i.id, label: 'Ver', icon: 'eye' }) + menu([
        { act: 'inv.pay', id: i.id, label: 'Registrar pago', icon: 'wallet', reason: i.anulacion ? 'La factura está anulada' : st.saldo > 0 ? '' : 'La factura no tiene saldo' },
        { act: 'inv.print', id: i.id, label: 'Imprimir', icon: 'printer' },
        { act: 'inv.void', id: i.id, label: 'Anular factura', icon: 'ban', danger: true, reason: i.anulacion ? 'La factura ya está anulada' : '' }], `Más acciones de ${i.numero}`))] };
  });
  return `${cards}
    <div class="view-head"><p class="lead">${plural(list.length, 'factura', 'facturas')}${admin ? '' : ' emitidas por usted'}</p><div class="toolbar">${ui.filter('invFilter', [['Todas', 'Todos los estados'], ...['Emitida', 'Pagada parcial', 'Pagada', 'Anulada'].map(s => [s, s])], 'Filtrar facturas por estado')}</div></div>
    ${table({ label: 'Facturas', cls: 'dense', cols: [{ h: 'Factura' }, { h: 'Huésped' }, { h: 'Total', num: true }, { h: 'Pagado', num: true, tab: false }, { h: 'Saldo', num: true }, { h: 'Estado' }, { h: '', actions: true }], rows, empty: admin ? 'No hay facturas' : 'Usted no ha emitido facturas', emptyHint: 'Las facturas se emiten desde la cuenta de cada estadía.' })}${page.nav}`;
}

ui.invoiceHTML = invoiceHTML;
ui.views.facturacion = { title: 'Facturación', section: 'Finanzas', icon: 'file', render };
})(window);

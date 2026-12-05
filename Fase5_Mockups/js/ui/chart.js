/* Gráfico de ocupación de 7 días en SVG, sin librerías. Una sola serie: el título la nombra.
   Se dibuja al ancho real del contenedor para que el texto no se escale. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui;
const { esc, fmtDate, plural } = GC.util;

const weekday = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', ''); };
const detail = d => `${fmtDate(d.fecha)}: ${d.porcentaje} % · ${d.ocupadas} de ${plural(d.operativas, 'habitación operativa', 'habitaciones operativas')}`;
let data = [];
// Tope del eje: el primer valor "redondo" que contiene el máximo (su mitad también es entera)
const axisMax = days => { const peak = Math.max(0, ...days.map(d => d.porcentaje)); return [10, 20, 40, 50, 60, 80, 100].find(v => v >= peak) || 100; };

function occupancyChart(days) {
  data = days;
  const rows = days.map(d => ({ cells: [fmtDate(d.fecha), d.ocupadas, d.operativas, `${d.porcentaje} %`] }));
  return `<p class="small">Escala del eje: de 0 a ${axisMax(days)} %.</p><div class="chart" id="occChart"></div><details><summary>Ver como tabla</summary>${ui.table({ label: 'Ocupación de los últimos 7 días', cols: [{ h: 'Fecha' }, { h: 'Ocupadas', num: true }, { h: 'Operativas', num: true }, { h: 'Ocupación', num: true }], rows })}</details>`;
}

function draw() {
  const box = ui.$('#occChart');
  if (!box || !box.clientWidth) return;
  const W = box.clientWidth, H = 200, left = 40, top = 22, bottom = 26, h = H - top - bottom, step = (W - left) / data.length, bw = Math.min(36, step * .55);
  const max = axisMax(data), y = v => top + h - h * v / max;
  const grid = [max / 2, max].map(v => `<line class="grid" x1="${left}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/>`).join('')
    + [0, max / 2, max].map(v => `<text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${v} %</text>`).join('');
  const touch = ui.isCompact();
  const bars = data.map((d, i) => {
    const x = left + step * i + (step - bw) / 2, height = h * d.porcentaje / max, r = Math.min(4, height), today = i === data.length - 1, base = top + h;
    const shape = height ? `<path class="bar${today ? ' today' : ''}" d="M${x} ${base}V${base - height + r}q0 -${r} ${r} -${r}H${x + bw - r}q${r} 0 ${r} ${r}V${base}z"/>` : '';
    const value = today || touch ? `<text class="value" x="${x + bw / 2}" y="${base - height - 7}" text-anchor="middle">${d.porcentaje}${touch ? '%' : ' %'}</text>` : '';
    return shape + value + (today ? `<rect class="mark-today" x="${x}" y="${H - 4}" width="${bw}" height="3" rx="1.5"/>` : '')
      + `<text x="${x + bw / 2}" y="${H - 9}" text-anchor="middle">${today ? 'Hoy' : esc(`${weekday(d.fecha)} ${d.fecha.slice(8)}`)}</text>`
      + (touch ? '' : `<rect class="hit" x="${left + step * i + 2}" y="${top - 6}" width="${step - 4}" height="${h + 6}" rx="6" tabindex="0" role="img" aria-label="${esc(detail(d))}" data-tip="${esc(detail(d))}"/>`);
  }).join('');
  const label = touch ? `role="img" aria-label="Porcentaje de ocupación por día. ${esc(data.map(detail).join('; '))}"` : 'role="group" aria-label="Porcentaje de ocupación por día"';
  box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" ${label}>${grid}<line class="base" x1="${left}" x2="${W}" y1="${top + h}" y2="${top + h}"/>${bars}</svg>`;
}

if (root.ResizeObserver) {
  let observed = null;
  const ro = new ResizeObserver(() => draw());
  ui.drawCharts = () => { const box = ui.$('#occChart'); if (observed) ro.unobserve(observed); observed = box; if (box) { draw(); ro.observe(box); } };
} else ui.drawCharts = draw;
/* Barra apilada de recaudo por método. Cada tramo lleva su nombre, valor y porcentaje en la leyenda;
   un método con neto negativo (más devoluciones que pagos) no ocupa barra pero sí figura en la leyenda. */
function methodBar(items) {
  const { money } = GC.util, total = items.reduce((a, m) => a + Math.max(0, m.valor), 0);
  const share = m => (total ? Math.round(Math.max(0, m.valor) * 100 / total) : 0);
  const text = m => `${m.metodo}: ${money(m.valor)} · ${share(m)} %`;
  const segments = items.map((m, i) => (m.valor > 0 ? `<span class="seg s${i + 1}" style="flex-grow:${m.valor}" data-tip="${esc(text(m))}"></span>` : '')).join('');
  return `<section class="panel method-panel"><h2 class="panel-title">Recaudo por método</h2>
    ${total ? `<div class="stack" role="img" aria-label="${esc(items.map(text).join('; '))}">${segments}</div>` : '<p class="small">No hay pagos recibidos en el rango.</p>'}
    <ul class="stack-legend">${items.map((m, i) => `<li><i class="key s${i + 1}" aria-hidden="true"></i><span>${esc(m.metodo)}</span><b>${money(m.valor)}</b><span class="small">${share(m)} %</span></li>`).join('')}</ul></section>`;
}
ui.methodBar = methodBar;
ui.occupancyChart = occupancyChart;
})(window);

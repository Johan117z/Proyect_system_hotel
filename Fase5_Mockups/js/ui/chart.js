/* Gráfico de ocupación de 7 días en SVG, sin librerías. Una sola serie: el título la nombra.
   Se dibuja al ancho real del contenedor para que el texto no se escale. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui;
const { esc, fmtDate, plural } = GC.util;

const weekday = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', ''); };
const detail = d => `${fmtDate(d.fecha)}: ${d.porcentaje} % · ${d.ocupadas} de ${plural(d.operativas, 'habitación operativa', 'habitaciones operativas')}`;
let data = [];

function occupancyChart(days) {
  data = days;
  const rows = days.map(d => ({ cells: [fmtDate(d.fecha), d.ocupadas, d.operativas, `${d.porcentaje} %`] }));
  return `<div class="chart" id="occChart"></div><details><summary>Ver como tabla</summary>${ui.table({ label: 'Ocupación de los últimos 7 días', cols: [{ h: 'Fecha' }, { h: 'Ocupadas', num: true }, { h: 'Operativas', num: true }, { h: 'Ocupación', num: true }], rows })}</details>`;
}

function draw() {
  const box = ui.$('#occChart');
  if (!box || !box.clientWidth) return;
  const W = box.clientWidth, H = 200, left = 40, top = 22, bottom = 26, h = H - top - bottom, step = (W - left) / data.length, bw = Math.min(36, step * .55);
  const y = v => top + h - h * v / 100;
  const grid = [50, 100].map(v => `<line class="grid" x1="${left}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/>`).join('')
    + [0, 50, 100].map(v => `<text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${v} %</text>`).join('');
  const bars = data.map((d, i) => {
    const x = left + step * i + (step - bw) / 2, height = h * d.porcentaje / 100, r = Math.min(4, height), today = i === data.length - 1, base = top + h;
    const shape = height ? `<path class="bar${today ? ' today' : ''}" d="M${x} ${base}V${base - height + r}q0 -${r} ${r} -${r}H${x + bw - r}q${r} 0 ${r} ${r}V${base}z"/>` : '';
    return shape + (today ? `<text class="value" x="${x + bw / 2}" y="${base - height - 7}" text-anchor="middle">${d.porcentaje} %</text><rect class="mark-today" x="${x}" y="${H - 4}" width="${bw}" height="3" rx="1.5"/>` : '')
      + `<text x="${x + bw / 2}" y="${H - 9}" text-anchor="middle">${today ? 'Hoy' : esc(`${weekday(d.fecha)} ${d.fecha.slice(8)}`)}</text>`
      + `<rect class="hit" x="${left + step * i + 2}" y="${top - 6}" width="${step - 4}" height="${h + 6}" rx="6" tabindex="0" role="img" aria-label="${esc(detail(d))}" data-tip="${esc(detail(d))}"/>`;
  }).join('');
  box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="Porcentaje de ocupación por día">${grid}<line class="base" x1="${left}" x2="${W}" y1="${top + h}" y2="${top + h}"/>${bars}</svg>`;
}

if (root.ResizeObserver) {
  let observed = null;
  const ro = new ResizeObserver(() => draw());
  ui.drawCharts = () => { const box = ui.$('#occChart'); if (observed) ro.unobserve(observed); observed = box; if (box) { draw(); ro.observe(box); } };
} else ui.drawCharts = draw;
ui.occupancyChart = occupancyChart;
})(window);

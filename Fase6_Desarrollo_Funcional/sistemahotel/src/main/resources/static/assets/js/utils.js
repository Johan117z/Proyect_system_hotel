/* Utilidades: fechas dd/mm/aaaa, moneda COP, escape HTML y campos de formulario */
export const $ = (s, el = document) => el.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const pad = n => String(n).padStart(2, '0');
export const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => toISO(new Date());
export const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return toISO(new Date(y, m - 1, d + n)); };
export const diffDays = (a, b) => {
  const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 864e5);
};
// dd/mm/aaaa. Acepta fechas ISO (2026-12-01) y fecha-hora ISO (2026-12-01T10:30:00).
export const fmtDate = iso => iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—';
export const parseDate = str => {                                                       // aaaa-mm-dd (valor de <input type="date">) -> ISO | null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str).trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3], dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d || y < 2000 || y > 2100) return null;
  return m[0];
};
export const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
// Formato colombiano, igual que la API: "$ 120.000 COP" o "$ 25.000,50 COP"
export const fmtCOP = n => {
  const v = round2(n || 0), d = Number.isInteger(v) ? 0 : 2;
  return '$ ' + v.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' COP';
};
export const code = (p, id) => `${p}-${String(id).padStart(4, '0')}`;
export const optionsHTML = (items, sel) => items.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(l)}</option>`).join('');
export const dateInput = (name, iso) => `<input name="${name}" type="date" min="2000-01-01" max="2100-12-31" value="${esc(iso || '')}">`;
// Casilla con búsqueda (datalist nativo): escribir filtra las opciones en vez de bajar por una lista sin fin.
export const pickInput = (name, items, sel) => `<input name="${name}" list="${name}List" placeholder="Escriba para buscar…" autocomplete="off" value="${esc((items.find(([v]) => String(v) === String(sel)) || [])[1] || '')}"><datalist id="${name}List">${items.map(([, l]) => `<option value="${esc(l)}">`).join('')}</datalist>`;
export const pickId = (input, items) => (items.find(([, l]) => l === input.value.trim()) || [null])[0];

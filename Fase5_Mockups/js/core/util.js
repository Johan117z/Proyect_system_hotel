/* Utilidades puras: fechas ISO, moneda, pluralización y texto. Sin dependencias del DOM. */
(function (root) {
'use strict';
const GC = root.GC = root.GC || {};

const pad = n => String(n).padStart(2, '0');
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parts = iso => iso.split('-').map(Number);

// Reloj único de la aplicación: permite fijar "hoy" en las pruebas y al construir los datos demo.
const clock = {
  fixed: null,
  today() { return this.fixed || toISO(new Date()); },
  now() { const d = new Date(); return `${this.today()}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; }
};

const addDays = (iso, n) => { const [y, m, d] = parts(iso); return toISO(new Date(y, m - 1, d + n)); };
const addYears = (iso, n) => { const [y, m, d] = parts(iso); return toISO(new Date(y + n, m - 1, d)); };
const diffDays = (a, b) => {
  const [y1, m1, d1] = parts(a), [y2, m2, d2] = parts(b);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5);
};
// Fechas del intervalo semiabierto [desde, hasta)
const dateRange = (desde, hasta) => { const out = []; for (let d = desde; d < hasta; d = addDays(d, 1)) out.push(d); return out; };
// Acepta "aaaa-mm-dd" (valor de <input type="date">) y devuelve la misma cadena, o null si no es una fecha real
const parseDate = str => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str == null ? '' : str).trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3], dt = new Date(y, mo - 1, d);
  return dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d || y < 2000 || y > 2100 ? null : m[0];
};
const fmtDate = iso => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—';
const fmtDateTime = s => s ? `${fmtDate(s)} ${s.slice(11, 16)}` : '—';

const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const sum = (list, fn) => round2(list.reduce((a, x) => a + fn(x), 0));
// ÚNICA función de formato de moneda de toda la aplicación: "$ 1.830.000 COP"
const money = n => {
  const v = round2(n || 0), dec = Number.isInteger(v) ? 0 : 2;
  return (v < 0 ? '−' : '') + '$ ' + Math.abs(v).toLocaleString('es-CO', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + ' COP';
};
// Importes escritos con separadores de miles (es-CO): "1.500.000,5" <-> 1500000.5
const formatTyped = text => {
  const clean = String(text == null ? '' : text).replace(/[^\d,]/g, ''), cut = clean.indexOf(',');
  const int = (cut < 0 ? clean : clean.slice(0, cut)).replace(/^0+(?=\d)/, ''), dec = cut < 0 ? null : clean.slice(cut + 1).replace(/,/g, '').slice(0, 2);
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return dec === null ? grouped : `${grouped || '0'},${dec}`;
};
const moneyText = n => n === '' || n == null ? '' : formatTyped(String(round2(n)).replace('.', ','));
const parseMoney = text => { const t = formatTyped(text); return t === '' ? '' : Number(t.replace(/\./g, '').replace(',', '.')); };
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Enlaces de contacto: el teléfono conserva solo dígitos y el «+» inicial
const telHref = t => `tel:${String(t || '').replace(/(?!^\+)\D/g, '')}`;
const mailHref = m => `mailto:${encodeURI(String(m || '').trim()).replace(/\?/g, '%3F').replace(/&/g, '%26')}`;

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const byNumber = (a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true });

GC.clock = clock;
GC.util = { pad, toISO, addDays, addYears, diffDays, dateRange, parseDate, fmtDate, fmtDateTime, round2, sum, money, formatTyped, moneyText, parseMoney, plural, norm, esc, clone, byNumber, telHref, mailHref };
})(typeof window !== 'undefined' ? window : globalThis);

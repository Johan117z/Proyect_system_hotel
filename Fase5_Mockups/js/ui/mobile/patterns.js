/* Patrones para pantallas pequeñas: tarjetas en lugar de tablas, importes sin abreviar, barra de
   filtros con hoja, selección por segmentos y enlaces de contacto. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, ico = ui.ico, $ = ui.$;
const { esc, money, plural, telHref, mailHref } = GC.util;

// Importe completo; si falta espacio, «COP» baja a la línea siguiente, nunca se abrevia la cifra
function cash(n) {
  const t = money(n), i = t.lastIndexOf(' ');
  return `<span class="cash"><span class="amt">${t.slice(0, i)}</span> <span class="cur">${t.slice(i + 1)}</span></span>`;
}
const facts = (list, cls) => (list && list.length ? `<dl class="${cls || 'm-facts'}">${list.filter(Boolean).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>` : '');

/* Tarjeta: datos clave, chips de estado, una acción principal y el resto en «⋯»; lo secundario se despliega.
   o: { cls, lead, title (HTML), sub, chips, facts, notes, details, primary, actions, menu, menuLabel, attrs } */
function card(o) {
  const more = o.menu && o.menu.length ? ui.menu(o.menu, o.menuLabel) : '';
  const acts = `${o.primary || ''}${o.actions || ''}${more}`;
  return `<li class="m-card${o.cls ? ' ' + o.cls : ''}"${o.attrs ? ' ' + o.attrs : ''}>
    <div class="m-head">${o.lead || ''}<div class="m-title"><h3>${o.title}</h3>${o.sub ? `<p class="small">${o.sub}</p>` : ''}</div></div>
    ${o.chips ? `<div class="chips">${o.chips}</div>` : ''}${facts(o.facts)}${(o.notes || []).filter(Boolean).join('')}
    ${o.details ? `<details class="m-details"><summary>Más datos</summary>${facts(o.details, 'm-facts wide')}</details>` : ''}
    ${acts ? `<div class="m-actions">${acts}</div>` : ''}</li>`;
}
const cards = (label, list, emptyTitle, emptyHint) => (list.length ? `<ul class="m-list" aria-label="${esc(label)}">${list.join('')}</ul>` : ui.empty(emptyTitle || 'No hay registros', emptyHint));
const note = (text, kind) => `<p class="m-note${kind ? ' ' + kind : ''}">${ico(kind === 'info' ? 'info' : 'alert', 16)}<span>${text}</span></p>`;

/* ---------- Filtros: búsqueda arriba, chips rápidos y el resto en una hoja ---------- */
const sheets = {};
const registerFilters = (key, def) => { sheets[key] = def; };
const activeCount = key => Object.entries(sheets[key].clear).filter(([k, v]) => ui.state[k] !== v).length;
function filterButton(key) {
  const n = activeCount(key);
  return `<button type="button" class="btn btn-ghost m-filter-btn" data-act="m.filters" data-id="${key}" aria-haspopup="dialog">${ico('sliders', 18)}<span>Filtros${n ? ` (${n})` : ''}</span></button>`;
}
const searchField = (id, value, label, placeholder) => `<label class="m-search"><span>${esc(label)}</span><span class="m-search-box">${ico('search', 18)}<input id="${id}" type="search" value="${esc(value || '')}" placeholder="${esc(placeholder || '')}" autocomplete="off" enterkeyhint="search"></span></label>`;
// items: [[valor, texto, cantidad]]
const quickChips = (label, act, current, items) => `<div class="m-chips" role="group" aria-label="${esc(label)}">${items.map(([v, l, n]) => `<button type="button" class="m-chip" data-act="${act}" data-id="${esc(v)}" data-quickf="${esc(v)}" aria-pressed="${String(current) === String(v)}">${String(current) === String(v) ? ico('check', 14) : ''}<span>${esc(l)}</span>${n === undefined ? '' : `<em>${n}</em>`}</button>`).join('')}</div>`;
function openFilters(key) {
  const def = sheets[key];
  ui.openModal({
    title: 'Filtros', saveLabel: null, cancelLabel: 'Ver resultados',
    body: `<div class="m-filter-form">${def.body()}</div>`,
    footerExtra: '<button type="button" class="btn btn-ghost" id="filterClear">Quitar filtros</button>'
  });
  $('#filterClear').addEventListener('click', () => { Object.assign(ui.state, def.clear); ui.state.pages = {}; ui.refresh(); openFilters(key); });
}
ui.action('m.filters', null, key => openFilters(key));
const selectFilter = (key, label, items) => ui.field({ label, control: ui.select('', items, ui.state[key], `data-state="${key}"`) });
const checkFilter = (key, label) => `<label class="inline-check"><input type="checkbox" data-state="${key}"${ui.state[key] ? ' checked' : ''}> <span>${esc(label)}</span></label>`;

/* Un <select> de pocas opciones se muestra como botones de segmento (la lista sigue siendo el dato) */
function segmentSelect(sel) {
  if (!ui.isCompact()) return;
  const box = document.createElement('div');
  box.className = 'segmented'; box.setAttribute('role', 'group');
  const label = sel.closest('label'), name = label ? label.querySelector('span').textContent : '';
  box.setAttribute('aria-label', name);
  const paint = () => { box.innerHTML = [...sel.options].map(o => `<button type="button" data-value="${esc(o.value)}" aria-pressed="${o.selected}">${ico('check', 14)}<span>${esc(o.textContent)}</span></button>`).join(''); };
  box.addEventListener('click', e => { const b = e.target.closest('[data-value]'); if (!b) return; sel.value = b.dataset.value; sel.dispatchEvent(new Event('change', { bubbles: true })); paint(); box.querySelector('[aria-pressed=true]').focus(); });
  const wrap = sel.closest('.field') || sel.parentNode;
  if (label) { const title = document.createElement('p'); title.className = 'seg-label'; title.textContent = name; wrap.insertBefore(title, label); label.hidden = true; }
  paint(); wrap.appendChild(box);
}

/* ---------- Contacto del huésped ---------- */
const contactLinks = g => `<span class="m-contact">
  <a class="btn btn-ghost" href="${esc(telHref(g.telefono))}" aria-label="Llamar al ${esc(g.telefono)}">${ico('phone', 18)}<span><b>Llamar</b><small>${esc(g.telefono)}</small></span></a>
  <a class="btn btn-ghost" href="${esc(mailHref(g.email))}" aria-label="Escribir a ${esc(g.email)}">${ico('mail', 18)}<span><b>Escribir</b><small>${esc(g.email)}</small></span></a></span>`;
const initials = (a, b) => `<span class="avatar" aria-hidden="true">${esc(`${String(a || '').charAt(0)}${String(b || '').charAt(0)}`.toUpperCase())}</span>`;

Object.assign(ui, { cash, segmentSelect, contactLinks, m: { cash, card, cards, note, facts, registerFilters, filterButton, searchField, quickChips, selectFilter, checkFilter, initials, plural } });
})(window);

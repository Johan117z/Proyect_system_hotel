/* Lista desplegable propia para móvil y tablet. Reemplaza a <datalist>, cuyo desplegable dibuja cada
   navegador a su manera y que solo ofrece lo que coincide con el texto ya escrito en el campo.
   El panel va en el flujo del documento (nada lo recorta), tiene desplazamiento propio y se cierra al
   elegir, al tocar fuera o con Escape. El valor del campo sigue siendo el mismo texto de antes. */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui;
const { esc, norm, plural } = GC.util;
let open = null, count = 0;

/* o.source(): { items: [{ value, title, sub }], error, note, hidden: [{ title, motivo }], empty }
   o.warn(): aviso bajo el campo cuando lo elegido deja de ser válido */
function combo(input, o) {
  const opts = o || {}, listId = input.getAttribute('list');
  if (!ui.isCompact() || !listId) return null;
  const form = input.form, strict = input.hasAttribute('data-pick'), field = input.closest('.field'), label = input.closest('label');
  const datalist = form.querySelector(`#${listId}`);
  const source = opts.source || (() => ({ items: [...datalist.options].map(x => ({ value: x.value, title: x.value })) }));
  const id = `combo${++count}`;
  input.removeAttribute('list');
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', id);
  input.setAttribute('autocomplete', 'off');
  if (strict) { input.readOnly = true; input.setAttribute('inputmode', 'none'); input.placeholder = 'Toque para elegir'; }
  field.classList.add('combo');
  label.insertAdjacentHTML('afterend', `<div class="combo-panel" id="${id}" data-defer-validation hidden>
    ${strict ? `<input type="search" class="combo-search" aria-label="Buscar en la lista" placeholder="Buscar" autocomplete="off">` : ''}
    <div class="combo-body"></div></div>${opts.warn ? '<p class="combo-warn" role="status" hidden></p>' : ''}`);
  const panel = field.querySelector('.combo-panel'), body = panel.querySelector('.combo-body'), search = panel.querySelector('.combo-search'), warn = field.querySelector('.combo-warn');
  let choosing = false, typed = false;

  function paint() {
    let data;
    try { data = source(); } catch (err) {
      root.console.error(err);
      body.innerHTML = `<div class="combo-state error" role="alert"><p>No se pudo cargar la lista.</p><button type="button" class="btn btn-ghost" data-retry>Reintentar</button></div>`;
      return;
    }
    if (data.error) { body.innerHTML = `<p class="combo-state error" role="alert">${esc(data.error)}</p>`; return; }
    const q = norm(strict ? search.value : (typed ? input.value : ''));
    const items = data.items.filter(x => !q || norm(`${x.title} ${x.sub || ''} ${x.value}`).includes(q));
    const none = q && data.items.length ? 'Sin coincidencias para esa búsqueda.' : data.empty || 'No hay opciones.';
    const hidden = data.hidden && data.hidden.length ? `<details class="combo-hidden"><summary>${plural(data.hidden.length, 'habitación no aparece', 'habitaciones no aparecen')}: ver por qué</summary><ul>${data.hidden.map(h => `<li><b>${esc(h.title)}</b><span>${esc(h.motivo)}</span></li>`).join('')}</ul></details>` : '';
    body.innerHTML = `${data.note ? `<p class="combo-note" role="status">${esc(data.note)}</p>` : ''}
      ${items.length ? `<div class="combo-list" role="listbox">${items.map(x => `<button type="button" role="option" class="combo-option" data-value="${esc(x.value)}" aria-selected="${x.value === input.value}"><b>${esc(x.title)}</b>${x.sub ? `<span>${esc(x.sub)}</span>` : ''}</button>`).join('')}</div>`
    : `<p class="combo-state" role="status">${esc(none)}</p>`}${hidden}`;
  }
  const paintWarn = () => { if (!warn) return; const text = opts.warn(); warn.textContent = text; warn.hidden = !text; };
  function show() {
    if (open && open !== api) open.close();
    open = api; typed = false;
    if (search) search.value = '';
    panel.hidden = false; input.setAttribute('aria-expanded', 'true');
    paint();
    // En un campo de texto libre, lo que ya está escrito queda seleccionado: al teclear se reemplaza y busca
    if (!strict) root.setTimeout(() => { if (document.activeElement === input) input.select(); }, 0);
    field.scrollIntoView({ block: 'start' });
  }
  function close() {
    if (open === api) open = null;
    panel.hidden = true; input.setAttribute('aria-expanded', 'false');
  }
  const api = { field, close, show };

  input.addEventListener('click', () => { if (strict && !panel.hidden) close(); else if (panel.hidden) show(); });
  if (!strict) {
    input.addEventListener('focus', () => { if (!choosing && panel.hidden) show(); });
    input.addEventListener('input', () => { if (choosing) return; if (panel.hidden) show(); typed = true; paint(); });
  }
  field.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); e.stopPropagation(); close(); input.focus(); }
    else if (e.target === search && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); }
    else if (e.target === input && (e.key === 'ArrowDown' || (strict && (e.key === 'Enter' || e.key === ' ')))) { e.preventDefault(); show(); const first = body.querySelector('[role=option]'); if (first) first.focus(); }
  });
  field.addEventListener('focusout', e => { if (e.relatedTarget && !field.contains(e.relatedTarget)) close(); });
  if (search) search.addEventListener('input', e => { e.stopPropagation(); paint(); });
  panel.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });   // el foco no salta al tocar una opción
  panel.addEventListener('click', e => {
    if (e.target.closest('[data-retry]')) return paint();
    const option = e.target.closest('[role=option]');
    if (!option) return;
    choosing = true;
    input.value = option.dataset.value;
    close();
    ['input', 'change'].forEach(type => input.dispatchEvent(new Event(type, { bubbles: true })));
    input.focus({ preventScroll: true });
    choosing = false;
  });
  const refresh = e => { if (e && panel.contains(e.target)) return; if (!panel.hidden && (!e || e.target !== input)) paint(); paintWarn(); };
  form.addEventListener('input', refresh); form.addEventListener('change', refresh);
  paintWarn();
  return api;
}

// Tocar fuera cierra la lista abierta
document.addEventListener('click', e => { if (open && !open.field.contains(e.target)) open.close(); }, true);

ui.combo = combo;
})(window);

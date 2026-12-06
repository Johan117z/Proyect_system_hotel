/* Revisión de interfaz en el navegador: abra index.html, pegue este archivo en la consola y ejecute
   await uiCheck();   // use el ancho que quiera revisar (1280, 1024, 768 o 375 px)
   Requiere los datos de demostración recién restablecidos. Recorre pantallas y modales y reporta
   desbordes horizontales, texto cortado, controles de menos de 40 px y controles sin nombre. */
window.uiCheck = async function () {
  const $ = s => document.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms));
  if (!GC.auth.user()) { GC.auth.login('admin', 'admin123'); GC.ui.showApp(); }
  const problems = [];
  const visible = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sr-only,.sidebar:not(.nav-open .sidebar) .sr-only');
  const inScroller = e => !!e.closest('.cal-wrap');
  function inspect(where, rootEl) {
    const W = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > W + 1) problems.push(`${where}: la página se desplaza en horizontal (${document.documentElement.scrollWidth} > ${W})`);
    rootEl.querySelectorAll('.table-wrap,.modal-body,.panel,.kpi,.tile,.stay-card,.figure').forEach(e => {
      if (visible(e) && e.scrollWidth > e.clientWidth + 1) problems.push(`${where}: desborde en .${e.className.split(' ')[0]} (${e.scrollWidth} > ${e.clientWidth})`);
    });
    rootEl.querySelectorAll('h1,h2,h3,h4,p,span,b,strong,button,td,th,small,dd').forEach(e => {
      if (!visible(e) || inScroller(e) || e.closest('.sr-only,caption') || e.matches('.tile-line,.help,.sr-only')) return;
      const s = getComputedStyle(e);
      if (s.overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1 && e.textContent.trim()) problems.push(`${where}: texto cortado "${e.textContent.trim().slice(0, 50)}"`);
    });
    rootEl.querySelectorAll('input[placeholder]').forEach(e => {
      const c = document.createElement('canvas').getContext('2d'), s = getComputedStyle(e);
      c.font = `${s.fontSize} ${s.fontFamily}`;
      if (visible(e) && c.measureText(e.placeholder).width > e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) problems.push(`${where}: placeholder cortado "${e.placeholder}"`);
    });
    rootEl.querySelectorAll('button,select,input:not([type=checkbox]):not([type=radio])').forEach(e => {
      if (!visible(e) || e.matches('.help,.cal-cell,.cal-bar')) return;
      const r = e.getBoundingClientRect();
      if (r.height < 39.5) problems.push(`${where}: control de ${Math.round(r.height)} px "${(e.textContent || e.name || e.className).trim().slice(0, 30)}"`);
      if (e.tagName === 'BUTTON' && !e.textContent.trim() && !e.getAttribute('aria-label') && !e.title) problems.push(`${where}: botón sin nombre (${e.className})`);
      if (e.tagName !== 'BUTTON' && !e.closest('label') && !e.getAttribute('aria-label') && !document.querySelector(`label[for="${e.id}"]`)) problems.push(`${where}: campo sin etiqueta (${e.name || e.id})`);
    });
  }
  const views = GC.ui.visibleViews();
  for (const v of views) { GC.ui.go(v); await wait(60); inspect(v, $('#view')); }
  const modals = [['reservas', 'res.new'], ['habitaciones', 'room.new'], ['huespedes', 'guest.new'], ['estadias', 'stay.folio'], ['estadias', 'stay.checkout'], ['estadias', 'stay.service'], ['facturacion', 'inv.open']];
  for (const [view, act] of modals) {
    GC.ui.go(view); await wait(60);
    const b = $(`#view [data-act="${act}"]`) || $(`#fab[data-act="${act}"]:not([hidden])`);
    if (!b && /.new$/.test(act) && innerWidth < 600 && !GC.auth.can(GC.ui.actions[act].perm)) continue;
    if (!b) { problems.push(`${view}: no se encontró ${act}`); continue; }
    if (b.getAttribute('aria-disabled') === 'true') continue;          // acción bloqueada para este rol
    b.click(); await wait(250);
    if (!$('.modal')) problems.push(`${view}: ${act} no abrió el diálogo`); else inspect(act, $('#modalRoot'));
    GC.ui.closeModal();
  }
  GC.ui.go('panel');
  return { ancho: document.documentElement.clientWidth, pantallas: views.length, dialogos: modals.length, problemas: [...new Set(problems)] };
};

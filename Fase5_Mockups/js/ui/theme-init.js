/* Tema antes del primer pintado, para que no haya destello blanco: lo guardado o, si nunca se eligió, la
   preferencia del sistema. Se carga en el <head> sin defer, así corre antes de mostrar la página.
   Está en un archivo y no en línea para que la Content-Security-Policy no tenga que permitir scripts en línea. */
(function () {
  var t = null;
  try { t = localStorage.getItem('gc_theme'); } catch (e) { /* almacenamiento bloqueado */ }
  if (t !== 'dark' && t !== 'light') t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
})();

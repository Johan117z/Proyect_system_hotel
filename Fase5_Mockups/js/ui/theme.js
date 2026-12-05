/* Tema claro u oscuro con la bombilla de tirar: encendida = claro, apagada = oscuro.
   El tema guardado se aplica antes del primer pintado desde un script en <head> (index.html). */
(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui;
const KEY = 'gc_theme';
const doc = document.documentElement;
const media = q => root.matchMedia(q);

// null = la persona nunca eligió (o el navegador no deja leer): manda prefers-color-scheme
function stored() {
  try { const t = root.localStorage.getItem(KEY); return t === 'dark' || t === 'light' ? t : null; } catch (e) { return null; }
}
const system = () => (media('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const current = () => (doc.dataset.theme === 'dark' ? 'dark' : 'light');
function remember(t) {
  try { root.localStorage.setItem(KEY, t); return true; } catch (e) { return false; }
}

/* ---------- Bombilla en SVG propio ---------- */
const RAYS = [[50, 0], [90, 1], [130, 2], [170, 3], [210, 4]];
function bulb() {
  const point = (angle, r) => { const a = angle * Math.PI / 180; return `${(18 + r * Math.cos(a)).toFixed(1)} ${(25 + r * Math.sin(a)).toFixed(1)}`; };
  return `<svg class="bulb" viewBox="0 0 40 44" width="34" height="38" aria-hidden="true" focusable="false">
    <circle class="halo" cx="18" cy="24" r="17"/>
    <g class="rays">${RAYS.map(([a, i]) => `<path class="ray" style="--i:${i}" d="M${point(a, 13)}L${point(a, 16.5)}"/>`).join('')}</g>
    <path class="wire" d="M18 1v5M22 9h10"/>
    <rect class="socket" x="14" y="6" width="8" height="7" rx="1.5"/>
    <path class="glass" d="M14 13h8c0 3.5 6 5.5 6 12a10 10 0 0 1-20 0c0-6.5 6-8.5 6-12z"/>
    <path class="filament" d="M15.5 13.5v8l-1.5 4.5 2-2 2 2 2-2 2 2-1.5-4.5v-8"/>
    <g class="chain"><path d="M32 9v17"/><circle cx="32" cy="28.5" r="2.4"/></g>
  </svg>`;
}

function sync() {
  const dark = current() === 'dark', label = dark ? 'Activar modo claro' : 'Activar modo oscuro';
  document.querySelectorAll('.theme-toggle').forEach(b => {
    b.setAttribute('aria-pressed', dark);
    b.setAttribute('aria-label', label);
    b.dataset.tip = label;
  });
}
function apply(t) { doc.dataset.theme = t; sync(); }

const timers = new WeakMap();
// Animación de la bombilla pulsada: encender (480 ms) o apagar (300 ms)
function animate(button, t) {
  const cls = t === 'light' ? 'lighting' : 'dimming';
  clearTimeout(timers.get(button));
  button.classList.remove('lighting', 'dimming');
  void button.offsetWidth;                          // reinicia la animación si se pulsa seguido
  button.classList.add(cls);
  timers.set(button, setTimeout(() => button.classList.remove(cls), t === 'light' ? 560 : 360));
}

let fadeTimer = null;
/* El tema nuevo se revela en círculo desde la bombilla; sin View Transitions, fundido de 200 ms */
function change(t, button) {
  if (media('(prefers-reduced-motion: reduce)').matches) return apply(t);
  if (button) animate(button, t);
  if (button && document.startViewTransition) {
    const r = button.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, root.innerWidth - x), Math.max(y, root.innerHeight - y));
    doc.classList.add('theme-reveal');
    const vt = document.startViewTransition(() => apply(t));
    vt.ready.then(() => doc.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] }, { duration: 450, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    vt.finished.catch(() => {}).then(() => doc.classList.remove('theme-reveal'));
    return;
  }
  clearTimeout(fadeTimer);
  doc.classList.add('theme-fade');
  void doc.offsetWidth;
  apply(t);
  fadeTimer = setTimeout(() => doc.classList.remove('theme-fade'), 240);
}

function toggle(button) {
  const t = current() === 'dark' ? 'light' : 'dark';
  const saved = remember(t);
  change(t, button);
  if (!saved) ui.toast('El tema cambió, pero este navegador no permite guardar la preferencia', 'warn');
}

function initTheme() {
  apply(stored() || current());
  document.querySelectorAll('.theme-toggle').forEach(b => {
    b.innerHTML = bulb();
    b.addEventListener('click', () => toggle(b));
  });
  // Mientras no haya una elección guardada, se sigue la preferencia del sistema
  media('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!stored()) apply(system()); });
  root.addEventListener('storage', e => { if (e.key === KEY) apply(stored() || system()); });
  sync();
}

Object.assign(ui, { initTheme, theme: { KEY, current, stored, toggle } });
})(window);

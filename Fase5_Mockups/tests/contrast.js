'use strict';
// Verifica el contraste de los tokens (WCAG 2.2 AA) en los dos temas: texto >= 4,5:1 y componentes de interfaz >= 3:1.
// Los fondos translúcidos se mezclan con la superficie sobre la que aparecen.
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const block = selector => { const i = css.indexOf(selector + '{'); if (i < 0) throw new Error(`No se encontró ${selector}`); return css.slice(i, css.indexOf('}', i)); };
const declarations = text => Object.fromEntries([...text.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const light = declarations(block(':root'));
const THEMES = { claro: light, oscuro: Object.assign({}, light, declarations(block(':root[data-theme="dark"]'))) };

function parse(tokens, name) {
  const v = tokens[name];
  if (!v) throw new Error(`Token no definido: ${name}`);
  let m = /^var\(--([\w-]+)\)$/.exec(v);
  if (m) return parse(tokens, m[1]);
  if (/^#[0-9A-Fa-f]{6}$/.test(v)) return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)).concat(1);
  m = /^rgba\(([^)]+)\)$/.exec(v);
  if (m) return m[1].split(',').map(Number);
  throw new Error(`Color no reconocido en ${name}: ${v}`);
}
const over = (top, base) => [0, 1, 2].map(i => top[i] * top[3] + base[i] * (1 - top[3])).concat(1);
const luminance = rgb => {
  const [r, g, b] = rgb.slice(0, 3).map(c => c / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const between = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const hex = v => [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)).concat(1);
const ratio = (a, b) => between(hex(a), hex(b));

const STATES = ['disponible', 'ocupada', 'limpieza', 'mantenimiento', 'pendiente', 'finalizada', 'estadia', 'peligro'];
const SURFACES = ['surface', 'surface-2', 'bg', 'raised'];
function pairs(theme) {
  const list = [];
  const add = (min, fg, bgs, bases) => bgs.forEach(bg => (bases || [null]).forEach(base => list.push({ fg, bg, base, min })));
  const text = (fg, bgs, bases) => add(4.5, fg, bgs, bases), ui = (fg, bgs, bases) => add(3, fg, bgs, bases);
  ['text', 'text-2', 'text-3'].forEach(t => text(t, SURFACES));
  text('text-2', ['gold-100'], ['surface', 'surface-2']);
  STATES.forEach(s => { text(s, [`${s}-bg`], SURFACES); text(s, ['surface', 'raised']); });
  text('gold-600', ['surface', 'bg', 'raised']); text('gold-600', ['gold-100'], ['surface', 'surface-2', 'bg']);
  text('ink-strong', ['surface', 'raised', 'tint']);
  text('accent', ['surface', 'surface-2', 'raised']);
  text('on-primary', ['primary', 'primary-hover']);
  text('on-navy', ['navy-950', 'navy-900', 'navy-700', 'danger-solid']);
  text('on-navy-2', ['navy-950', 'navy-900']);
  text('gold-500', ['navy-950', 'navy-900']);
  text('navy-950', ['gold-500']);
  text('tip-text', ['tip-bg']);
  ui('control-border', ['surface', 'surface-2', 'bg', 'raised']); ui('control-border', ['finalizada-bg'], ['surface', 'raised']);
  ui('accent', ['surface', 'bg', 'raised']);                 // anillo de foco
  ui('chart-bar', ['surface']); ui('chart-today', ['surface']);
  ui('gold-500', ['navy-950']);                              // foco e ítem activo del menú
  ui('disponible', ['surface']);
  ui('bulb-edge-on', ['surface-2', 'bg']);                   // contorno de la bombilla encendida
  ui('text-2', ['surface', 'surface-2']);                    // bombilla apagada
  // En tema claro las series se apoyan en la leyenda con valores; en oscuro además cumplen 3:1
  if (theme === 'oscuro') ['series-1', 'series-2', 'series-3'].forEach(s => ui(s, ['surface']));
  return list;
}

function check() {
  return Object.entries(THEMES).flatMap(([theme, tokens]) => pairs(theme).map(p => {
    let bg = parse(tokens, p.bg);
    if (bg[3] < 1) bg = over(bg, parse(tokens, p.base || 'surface'));
    const value = between(over(parse(tokens, p.fg), bg), bg);
    return Object.assign({ theme, kind: p.min === 4.5 ? 'texto' : 'interfaz', value, ok: value >= p.min }, p);
  }));
}

if (require.main === module) {
  const results = check();
  results.forEach(r => console.log(`${r.ok ? 'OK   ' : 'FALLA'} ${r.value.toFixed(2).padStart(5)}:1 (mín. ${r.min}) ${r.theme.padEnd(6)} ${r.kind.padEnd(8)} ${r.fg} sobre ${r.bg}${r.base ? ` (en ${r.base})` : ''}`));
  const bad = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - bad} de ${results.length} pares cumplen.`);
  process.exitCode = bad ? 1 : 0;
}
module.exports = { check, ratio };

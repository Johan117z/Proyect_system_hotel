'use strict';
// Verifica el contraste de los tokens (WCAG 2.2 AA): texto >= 4,5:1 y componentes de interfaz >= 3:1.
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map(m => [m[1], m[2]]));

const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

const TEXT = [], UI = [];
const add = (list, fg, bgs) => bgs.forEach(bg => list.push([fg, bg]));
['text', 'text-2', 'text-3'].forEach(t => add(TEXT, t, ['bg', 'surface', 'surface-2']));
add(TEXT, 'text-2', ['gold-100']);
['disponible', 'ocupada', 'limpieza', 'mantenimiento', 'pendiente', 'finalizada', 'estadia', 'peligro'].forEach(s => add(TEXT, s, [`${s}-bg`, 'surface']));
add(TEXT, 'gold-600', ['surface', 'bg', 'gold-100']);
add(TEXT, 'navy-900', ['surface', 'navy-100']);
add(TEXT, 'navy-700', ['surface', 'surface-2']);
add(TEXT, 'on-navy', ['navy-950', 'navy-900', 'navy-700', 'peligro']);
add(TEXT, 'on-navy-2', ['navy-950', 'navy-900']);
add(TEXT, 'gold-500', ['navy-950', 'navy-900']);
add(TEXT, 'navy-950', ['gold-500']);
add(UI, 'control-border', ['surface', 'surface-2', 'bg', 'finalizada-bg']);
add(UI, 'navy-700', ['surface', 'bg']);          // anillo de foco y barras del gráfico
add(UI, 'gold-500', ['navy-950']);               // foco e ítem activo del menú
add(UI, 'disponible', ['surface']);

function check() {
  return [...TEXT.map(p => [...p, 4.5, 'texto']), ...UI.map(p => [...p, 3, 'interfaz'])].map(([fg, bg, min, kind]) => {
    if (!tokens[fg] || !tokens[bg]) throw new Error(`Token no definido: ${fg} / ${bg}`);
    const value = ratio(tokens[fg], tokens[bg]);
    return { fg, bg, kind, min, value, ok: value >= min };
  });
}

if (require.main === module) {
  const results = check();
  results.forEach(r => console.log(`${r.ok ? 'OK   ' : 'FALLA'} ${r.value.toFixed(2).padStart(5)}:1 (mín. ${r.min}) ${r.kind.padEnd(8)} ${r.fg} sobre ${r.bg}`));
  const bad = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - bad} de ${results.length} pares cumplen.`);
  console.log(`Referencia: el text-3 propuesto (#6A7184) sobre bg da ${ratio('#6A7184', tokens.bg).toFixed(2)}:1.`);
  process.exitCode = bad ? 1 : 0;
}
module.exports = { check, ratio };

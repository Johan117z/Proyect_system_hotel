'use strict';
// Carga las capas de datos y reglas (sin interfaz) en un contexto aislado de Node.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const FILES = ['core/util', 'config/config', 'config/permissions', 'data/repository', 'domain/core', 'domain/rooms', 'domain/guests',
  'domain/reservations', 'domain/folio', 'domain/billing', 'domain/stays', 'domain/metrics', 'domain/reports', 'domain/admin', 'data/seed'];

function load() {
  const ctx = vm.createContext({ console });
  FILES.map(f => path.join(ROOT, 'js', `${f}.js`)).filter(fs.existsSync)
    .forEach(f => vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f }));
  return ctx.GC;
}

const TODAY = '2026-12-05';

// Escenario controlado, independiente de los datos de demostración
function setup(today = TODAY) {
  const GC = load();
  GC.clock.fixed = today;
  const { addDays } = GC.util;
  const s = GC.repo.emptyState();
  s.users = [{ id: 1, user: 'admin', pass: 'admin123', nombre: 'Admin', role: 'admin', activo: true },
    { id: 2, user: 'recepcion', pass: 'recep123', nombre: 'Recepción', role: 'recepcion', activo: true }];
  const room = (id, numero, tipo, capacidad, tarifa, cargoExtra) => ({ id, numero, piso: Number(numero[0]), tipo, capacidad, tarifa, cargoExtra, cargoExtraConcepto: cargoExtra ? 'Cargo extra de Suite' : '', estado: 'Disponible', mantenimiento: null, activo: true });
  s.rooms = [room(1, '101', 'Sencilla', 1, 120000, 0), room(2, '102', 'Doble', 2, 200000, 0), room(3, '201', 'Suite', 4, 350000, 50000), room(4, '202', 'Sencilla', 1, 120000, 0)];
  const guest = (id, documento) => ({ id, nombre: `Huésped${id}`, apellido: 'Prueba', tipoDoc: 'CC', documento, nacionalidad: 'Colombiana', telefono: '3000000000', email: `h${id}@example.com`, extranjero: false, consentimiento: { fecha: today }, activo: true });
  s.guests = [guest(1, '1000000001'), guest(2, '1000000002'), guest(3, '1000000003')];
  s.seq = { room: 4, guest: 3, user: 2 };
  GC.repo.reset(s);
  const as = u => GC.auth.login(u, u === 'admin' ? 'admin123' : 'recep123');
  as('admin');
  const book = (habitacionId, huespedId, desde, hasta, extra) => GC.reservations.save(Object.assign({ habitacionId, huespedId, entrada: addDays(today, desde), salida: addDays(today, hasta), numHuespedes: 1 }, extra));
  // Crea una estadía que empezó hace varios días, moviendo el reloj
  const pastStay = (habitacionId, huespedId, desde, hasta) => {
    GC.clock.fixed = addDays(today, desde);
    const r = book(habitacionId, huespedId, desde, hasta);
    const st = GC.stays.checkIn(r.id);
    GC.clock.fixed = today;
    return st;
  };
  return { GC, today, d: n => addDays(today, n), as, book, pastStay, db: () => GC.repo.db };
}

// Comprueba que una regla rechace la operación
function rejects(assert, fn, pattern) {
  assert.throws(fn, e => e.name === 'RuleError' && (!pattern || pattern.test(e.message)));
}

// Cuadre de un folio: líneas, impuestos, facturas y pagos deben sumar exactamente
function checkFolio(assert, GC, stayId) {
  const db = GC.repo.db, f = GC.folio.of(db, stayId), { sum, round2 } = GC.util;
  assert.equal(f.subtotal, sum(f.lineas, l => l.total));
  assert.equal(f.subtotal, round2(f.alojamiento + f.cargoExtra + f.servicios));
  assert.equal(f.proyectado, round2(f.subtotal + sum(f.impuestos, t => t.valor)));
  assert.equal(f.proyectado, round2(sum(f.facturas, i => i.total) + f.sinFacturar.total));
  assert.equal(f.saldo, round2(f.proyectado - f.pagado));
  f.facturas.forEach(i => {
    assert.equal(i.subtotal, sum(i.lineas, l => l.total));
    assert.equal(i.total, round2(i.subtotal + sum(i.impuestos, t => t.valor)));
    i.lineas.forEach(l => assert.equal(l.total, round2(l.cantidad * l.valorUnit)));
  });
}

module.exports = { load, setup, rejects, checkFolio, TODAY, ROOT };

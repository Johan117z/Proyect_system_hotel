'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, checkFolio, TODAY } = require('./helpers');

function seeded(today = TODAY) {
  const GC = load();
  GC.clock.fixed = today;
  GC.repo.load();
  return GC;
}

test('seed: composición de los datos de demostración', () => {
  const GC = seeded(), db = GC.repo.db;
  assert.equal(db.rooms.length, 40);
  assert.deepEqual([...new Set(db.rooms.map(r => r.piso))].join(), '1,2,3,4');
  const lim = db.settings.capacidad;
  db.rooms.forEach(r => assert.ok(GC.rooms.suffixOf(r) >= 1 && GC.rooms.suffixOf(r) <= lim.habitacionesPorPiso && r.piso <= lim.pisos && r.capacidad <= lim.capacidadMaxima, r.numero));
  assert.ok(db.guests.length >= 8 && db.guests.length <= 10);
  assert.ok(db.guests.every(g => g.email.endsWith('@example.com')));
  assert.ok(db.reservations.length >= 8);
  GC.reservations.STATES.forEach(e => assert.ok(db.reservations.some(r => r.estado === e), `falta ${e}`));
  assert.equal(db.stays.filter(s => s.estado === 'Activa').length, 2);
  assert.equal(db.stays.filter(s => s.estado === 'Finalizada').length, 2);
  GC.auth.login('admin', 'admin123');
  const estados = db.invoices.map(i => GC.billing.status(GC.repo.db, i).estado).sort();
  assert.deepEqual(estados.join(), 'Anulada,Pagada,Pagada,Pagada parcial');
});

test('seed: todos los folios y facturas cuadran al peso', () => {
  const GC = seeded(), db = GC.repo.db;
  db.stays.forEach(s => checkFolio(assert, GC, s.id));
  db.stays.filter(s => s.estado === 'Finalizada').forEach(s => assert.equal(GC.folio.of(GC.repo.db, s.id).saldo, 0));
  const suite = db.stays.find(s => db.rooms.find(r => r.id === s.habitacionId).numero === '201');
  const f = GC.folio.of(db, suite.id);
  assert.deepEqual([f.alojamiento, f.cargoExtra, f.servicios, f.proyectado], [1750000, 50000, 30000, 1830000]);
});

test('seed: casos del panel (salida 08/12, vencida, llegadas, salidas, alertas)', () => {
  const GC = seeded(), db = GC.repo.db, d = GC.metrics.dashboard(db);
  const r101 = GC.reservations.availability(db, '2026-12-08', '2026-12-09').find(x => x.room.numero === '101');
  assert.equal(r101.disponible, true);
  assert.equal(d.llegadas.length, 1);
  assert.equal(d.salidas.length, 1);
  ['vencida', 'noshow', 'limpieza'].forEach(t => assert.ok(d.alertas.some(a => a.tipo === t), t));
  assert.equal(d.mantenimiento, 1);
  assert.equal(d.operativas, 39);
  assert.equal(d.enCasa, 3);
});

test('seed: se construye en cualquier fecha (fin de año y bisiesto) y deja el reloj y la sesión como estaban', () => {
  ['2026-12-31', '2028-03-01', '2027-01-02'].forEach(day => {
    const GC = seeded(day);
    assert.equal(GC.clock.fixed, day);
    assert.equal(GC.auth.session, null);
    GC.repo.db.stays.forEach(s => checkFolio(assert, GC, s.id));
  });
});

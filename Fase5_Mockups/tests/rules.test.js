'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, rejects, checkFolio } = require('./helpers');

test('disponibilidad: la habitación que sale el 08/12 puede ocuparse el 08/12', () => {
  const t = setup();
  t.book(1, 1, 0, 3); // 05/12 → 08/12
  const r = t.GC.reservations.availability(t.db(), '2026-12-08', '2026-12-09').find(x => x.room.id === 1);
  assert.equal(r.disponible, true);
  assert.equal(t.GC.reservations.availability(t.db(), '2026-12-07', '2026-12-08').find(x => x.room.id === 1).disponible, false);
  t.book(1, 2, 3, 4);
});

test('disponibilidad: rechaza salida <= entrada y fechas pasadas', () => {
  const t = setup();
  rejects(assert, () => t.GC.reservations.availability(t.db(), t.d(2), t.d(2)), /posterior/);
  rejects(assert, () => t.GC.reservations.availability(t.db(), t.d(3), t.d(2)), /posterior/);
  rejects(assert, () => t.GC.reservations.availability(t.db(), t.d(-1), t.d(2)), /anterior a hoy/);
  rejects(assert, () => t.book(1, 1, -1, 2));
  rejects(assert, () => t.book(1, 1, 2, 2));
});

test('disponibilidad: ignora Cancelada, Finalizada y No-show; filtra por capacidad y tipo', () => {
  const t = setup();
  const a = t.book(1, 1, 1, 3);
  t.GC.reservations.cancel(a.id, 'Cambio de planes');
  assert.equal(t.GC.reservations.availability(t.db(), t.d(1), t.d(3)).find(x => x.room.id === 1).disponible, true);
  assert.deepEqual(t.GC.reservations.availability(t.db(), t.d(1), t.d(2), { huespedes: 3 }).map(x => x.room.numero).join(), '201');
  assert.deepEqual(t.GC.reservations.availability(t.db(), t.d(1), t.d(2), { tipo: 'Doble' }).map(x => x.room.numero).join(), '102');
});

test('cotización incluye el cargo extra y su desglose cuadra', () => {
  const t = setup();
  const q = t.GC.reservations.quote(t.db(), t.db().rooms[2], t.d(0), t.d(5));
  assert.equal(q.alojamiento, 1750000);
  assert.equal(q.cargoExtra, 50000);
  assert.equal(q.total, 1800000);
});

test('dos reservas simultáneas para la misma habitación y rango: la segunda falla', () => {
  const t = setup();
  t.book(2, 1, 1, 4);
  rejects(assert, () => t.book(2, 2, 1, 4), /ya está reservada/);
  rejects(assert, () => t.book(2, 2, 3, 5), /ya está reservada/);
  assert.equal(t.db().reservations.length, 1);
});

test('editar una reserva excluye la propia y rechaza cruces con otra', () => {
  const t = setup();
  const a = t.book(1, 1, 1, 3), b = t.book(1, 2, 5, 7);
  const data = x => ({ habitacionId: 1, huespedId: x.huespedId, entrada: x.entrada, salida: x.salida, numHuespedes: 1 });
  t.GC.reservations.save(Object.assign(data(a), { salida: t.d(4) }), a.id);
  rejects(assert, () => t.GC.reservations.save(Object.assign(data(b), { entrada: t.d(3) }), b.id), /ya está reservada/);
});

test('reserva: capacidad, acompañantes, anticipo y motivo de cancelación', () => {
  const t = setup();
  rejects(assert, () => t.book(1, 1, 1, 2, { numHuespedes: 2 }), /máximo 1 huésped/);
  rejects(assert, () => t.book(2, 1, 1, 2, { numHuespedes: 1, acompanantes: 'Alguien' }), /acompañantes/);
  rejects(assert, () => t.book(2, 1, 1, 2, { anticipo: 999999, metodoAnticipo: 'Efectivo' }), /total estimado/);
  const r = t.book(2, 1, 1, 2, { numHuespedes: 2, acompanantes: 'Persona Dos', anticipo: 50000, metodoAnticipo: 'Efectivo' });
  assert.equal(r.totalEstimado, 200000);
  assert.equal(t.db().payments.length, 1);
  rejects(assert, () => t.GC.reservations.cancel(r.id, ''), /motivo/);
});

test('integridad: no se elimina lo que tiene dependencias; la baja lógica conserva el historial', () => {
  const t = setup();
  const s = t.pastStay(3, 1, -2, 3);
  rejects(assert, () => t.GC.rooms.remove(3), /No se puede eliminar/);
  rejects(assert, () => t.GC.rooms.setActive(3, false), /ocupada/);
  rejects(assert, () => t.GC.guests.remove(1), /No se puede eliminar/);
  rejects(assert, () => t.GC.guests.setActive(1, false), /No se puede desactivar/);
  t.GC.stays.checkOut(s.id, { politica: 'recalcular', emitir: true, metodo: 'Efectivo' });
  rejects(assert, () => t.GC.guests.remove(1), /factura/);
  t.GC.guests.setActive(1, false);
  assert.equal(t.db().guests.find(g => g.id === 1).activo, false);
  assert.equal(t.db().invoices.length, 1);
  t.GC.rooms.remove(4);
  assert.equal(t.db().rooms.some(r => r.id === 4), false);
});

test('huésped: documento único y consentimiento obligatorio', () => {
  const t = setup();
  const g = { nombre: 'Ana', apellido: 'Ruiz', tipoDoc: 'CC', documento: '1000000001', nacionalidad: 'Colombiana', telefono: '3000000000', email: 'a@example.com', consentimiento: true };
  rejects(assert, () => t.GC.guests.save(g), /Ya existe/);
  rejects(assert, () => t.GC.guests.save(Object.assign({}, g, { documento: '2000000000', consentimiento: false })), /consentimiento/);
  const x = t.GC.guests.save(Object.assign({}, g, { tipoDoc: 'Pasaporte', documento: 'ab12345', extranjero: true, telefono: '+34123456789' }));
  assert.equal(x.documento, 'AB12345');
  assert.equal(x.consentimiento.fecha, t.today);
  assert.equal(t.GC.guests.search(t.db(), 'ab123')[0].id, x.id);
});

test('folio: líneas noche a noche y tres cifras que cuadran (1.830.000)', () => {
  const t = setup();
  const s = t.pastStay(3, 1, -2, 3);
  t.GC.stays.addService(s.id, { concepto: 'Lavandería', cantidad: 1, valorUnit: 30000, fecha: t.d(-1) });
  const f = t.GC.folio.of(t.db(), s.id);
  assert.equal(f.noches, 5);
  assert.equal(f.proyectado, 1830000);
  assert.equal(f.consumido, 780000);
  assert.equal(f.saldo, 1830000);
  checkFolio(assert, t.GC, s.id);
});

test('impuestos parametrizables: desactivados por defecto y congelados en el check-in', () => {
  const t = setup();
  assert.equal(t.db().settings.impuestos.every(x => !x.activo && x.tasa === 0), true);
  t.GC.repo.transaction(db => Object.assign(db.settings.impuestos[0], { activo: true, tasa: 10 }));
  const s = t.pastStay(1, 1, -1, 1);
  t.GC.repo.transaction(db => { db.settings.impuestos[0].tasa = 50; });
  assert.equal(t.GC.folio.of(t.db(), s.id).proyectado, 264000);
  t.GC.billing.issue(s.id);
  checkFolio(assert, t.GC, s.id);
});

test('check-out: sin factura o con saldo queda bloqueado', () => {
  const t = setup();
  const s = t.pastStay(1, 1, -2, 0);
  rejects(assert, () => t.GC.stays.checkOut(s.id, {}), /sin facturar/);
  rejects(assert, () => t.GC.stays.checkOut(s.id, { emitir: true }), /Saldo pendiente/);
  assert.equal(t.db().invoices.length, 0, 'un check-out rechazado no deja factura');
  t.GC.stays.checkOut(s.id, { emitir: true, metodo: 'Tarjeta' });
  assert.equal(t.db().rooms[0].estado, 'Limpieza');
  assert.equal(t.db().reservations[0].estado, 'Finalizada');
  checkFolio(assert, t.GC, s.id);
});

test('salida anticipada: recalcular noches o cobrar lo reservado', () => {
  let t = setup();
  let s = t.pastStay(3, 1, -2, 3);
  assert.equal(t.GC.stays.previewCheckOut(t.db(), s.id, 'recalcular').folio.proyectado, 750000);
  assert.equal(t.GC.stays.previewCheckOut(t.db(), s.id, 'cobrar').folio.proyectado, 1800000);
  t.GC.stays.checkOut(s.id, { politica: 'recalcular', emitir: true, metodo: 'Efectivo' });
  assert.equal(t.GC.folio.of(t.db(), s.id).proyectado, 750000);
  checkFolio(assert, t.GC, s.id);

  t = setup();
  s = t.pastStay(3, 1, -2, 3);
  t.GC.billing.issue(s.id, { anticipada: true });
  assert.ok(t.GC.stays.previewCheckOut(t.db(), s.id, 'recalcular').bloqueoRecalculo);
  rejects(assert, () => t.GC.stays.checkOut(s.id, { politica: 'recalcular', metodo: 'Efectivo' }), /anularla/);
  t.GC.stays.checkOut(s.id, { politica: 'cobrar', metodo: 'Efectivo' });
  assert.equal(t.GC.folio.of(t.db(), s.id).proyectado, 1800000);
});

test('salida anticipada con pago en exceso exige registrar la devolución', () => {
  const t = setup();
  const s = t.pastStay(1, 1, -1, 4);
  t.GC.billing.pay(s.reservaId, { metodo: 'Efectivo', monto: 600000, fecha: t.today });
  rejects(assert, () => t.GC.stays.checkOut(s.id, { politica: 'recalcular', emitir: true }), /devolución/);
  t.GC.stays.checkOut(s.id, { politica: 'recalcular', emitir: true, metodo: 'Efectivo' });
  assert.equal(t.GC.folio.of(t.db(), s.id).saldo, 0);
  checkFolio(assert, t.GC, s.id);
});

test('servicio después de facturar: cargo complementario sin modificar la factura', () => {
  const t = setup();
  const s = t.pastStay(1, 1, -1, 2);
  const inv = t.GC.billing.issue(s.id, { anticipada: true }), copy = JSON.stringify(inv);
  const item = t.GC.stays.addService(s.id, { concepto: 'Minibar', cantidad: 2, valorUnit: 18000, fecha: t.today });
  const comp = t.GC.billing.issue(s.id);
  assert.equal(comp.tipo, 'Complementaria');
  assert.equal(comp.total, 36000);
  assert.equal(JSON.stringify(t.db().invoices[0]), copy);
  rejects(assert, () => t.GC.stays.voidService(s.id, item.id, 'Error de digitación'), /ya está en la factura/);
  rejects(assert, () => t.GC.billing.issue(s.id), /No hay cargos/);
  checkFolio(assert, t.GC, s.id);
});

test('facturas: estados calculados, anulación con motivo y pagos reasignados', () => {
  const t = setup();
  const s = t.pastStay(1, 1, -1, 2);
  const inv = t.GC.billing.issue(s.id), st = () => t.GC.billing.status(t.db(), t.db().invoices[0]).estado;
  assert.equal(st(), 'Emitida');
  t.GC.billing.pay(s.reservaId, { metodo: 'Transferencia', monto: 100000, fecha: t.today });
  assert.equal(st(), 'Pagada parcial');
  rejects(assert, () => t.GC.billing.pay(s.reservaId, { metodo: 'Efectivo', monto: 999999, fecha: t.today }), /saldo/);
  t.GC.billing.pay(s.reservaId, { metodo: 'Efectivo', monto: inv.total - 100000, fecha: t.today });
  assert.equal(st(), 'Pagada');
  rejects(assert, () => t.GC.billing.voidInvoice(inv.id, ''), /motivo/);
  t.GC.billing.voidInvoice(inv.id, 'Datos del huésped errados');
  assert.equal(st(), 'Anulada');
  const nueva = t.GC.billing.issue(s.id);
  assert.equal(t.GC.billing.status(t.db(), nueva).estado, 'Pagada');
  assert.equal(t.db().invoices.length, 2);
  checkFolio(assert, t.GC, s.id);
});

test('reserva pendiente de ayer: queda Vencida, genera alerta y puede marcarse No-show', () => {
  const t = setup();
  t.GC.clock.fixed = t.d(-1);
  const r = t.book(1, 1, -1, 2);
  t.GC.clock.fixed = t.today;
  assert.equal(t.GC.reservations.isExpired(r), true);
  assert.ok(t.GC.metrics.alerts(t.db()).some(a => a.tipo === 'vencida'));
  t.GC.reservations.noShow(r.id);
  assert.ok(t.GC.metrics.alerts(t.db()).some(a => a.tipo === 'noshow'));
  assert.equal(t.GC.reservations.availability(t.db(), t.d(0), t.d(1)).find(x => x.room.id === 1).disponible, true);
});

test('check-in bloqueado con la habitación en Limpieza o Mantenimiento', () => {
  const t = setup();
  const r = t.book(1, 1, 0, 2);
  t.GC.repo.transaction(db => { db.rooms[0].estado = 'Limpieza'; });
  rejects(assert, () => t.GC.stays.checkIn(r.id), /Limpieza/);
  t.GC.rooms.markReady(1);
  t.GC.repo.transaction(db => { db.rooms[0].mantenimiento = { desde: t.today, hasta: t.today, motivo: 'Prueba de bloqueo' }; });
  rejects(assert, () => t.GC.stays.checkIn(r.id), /Mantenimiento/);
});

test('mantenimiento solo bloquea dentro de su rango y excluye la habitación de la ocupación', () => {
  const t = setup();
  t.GC.rooms.setMaintenance(1, { desde: t.d(0), hasta: t.d(2), motivo: 'Pintura general' });
  const free = (a, b) => t.GC.reservations.availability(t.db(), t.d(a), t.d(b)).find(x => x.room.id === 1).disponible;
  assert.equal(free(1, 2), false);
  assert.equal(free(2, 4), false);
  assert.equal(free(3, 4), true);
  rejects(assert, () => t.book(1, 1, 2, 4), /mantenimiento/);
  t.book(1, 1, 3, 5);
  rejects(assert, () => t.GC.rooms.setMaintenance(1, { desde: t.d(0), hasta: t.d(3), motivo: 'Extensión de obra' }), /cruza/);
  assert.equal(t.GC.metrics.dashboard(t.db()).operativas, 3);
  t.pastStay(2, 2, 0, 2);
  assert.equal(t.GC.metrics.dashboard(t.db()).ocupacion, 33);
});

test('métricas: huéspedes en casa y por cobrar separado', () => {
  const t = setup();
  const s = t.pastStay(3, 1, -1, 2);
  t.GC.repo.transaction(db => { db.reservations[0].numHuespedes = 3; });
  assert.equal(t.GC.metrics.dashboard(t.db()).enCasa, 3);
  t.GC.billing.issue(s.id);
  t.GC.stays.addService(s.id, { concepto: 'Desayuno', cantidad: 1, valorUnit: 25000, fecha: t.today });
  const p = t.GC.billing.summary(t.db());
  assert.equal(p.saldo, 400000);       // la noche transcurrida y el cargo extra
  assert.equal(p.cuentas, 725000);     // dos noches por consumir y el desayuno
});

test('recepción no puede ejecutar acciones de administrador (en la capa de reglas)', () => {
  const t = setup();
  const s = t.pastStay(1, 1, -1, 2);
  const item = t.GC.stays.addService(s.id, { concepto: 'Minibar', cantidad: 1, valorUnit: 18000, fecha: t.today });
  t.as('recepcion');
  const denied = fn => rejects(assert, fn, /Acceso denegado/);
  denied(() => t.GC.rooms.save({ numero: '305', piso: 3, tipo: 'Sencilla', capacidad: 1, tarifa: 1000 }));
  denied(() => t.GC.rooms.remove(4));
  denied(() => t.GC.rooms.setActive(4, false));
  denied(() => t.GC.rooms.setMaintenance(4, { desde: t.today, hasta: t.today, motivo: 'Prueba' }));
  denied(() => t.GC.guests.setActive(3, false));
  denied(() => t.GC.guests.remove(3));
  denied(() => t.GC.stays.voidService(s.id, item.id, 'Intento no permitido'));
  const inv = t.GC.billing.issue(s.id);
  denied(() => t.GC.billing.voidInvoice(inv.id, 'Intento no permitido'));
  t.book(2, 2, 3, 4);
  assert.ok(t.db().audit.some(a => a.accion === 'Intento denegado'));
  // Manipular la sesión guardada no concede permisos: el rol se lee de los datos
  t.GC.auth.session.role = 'admin';
  denied(() => t.GC.rooms.remove(4));
});

test('formato de moneda único', () => {
  const t = setup();
  assert.equal(t.GC.util.money(1830000), '$ 1.830.000 COP');
  assert.equal(t.GC.util.money(25000.5), '$ 25.000,50 COP');
  assert.equal(t.GC.util.plural(1, 'noche', 'noches'), '1 noche');
});

test('matriz de permisos: lo que es solo de administrador se rechaza para recepción', () => {
  const t = setup();
  t.as('recepcion');
  const denied = fn => rejects(assert, fn, /Acceso denegado/);
  denied(() => t.GC.admin.saveUser({ nombre: 'Otro', user: 'otro', role: 'admin', pass: 'claveclave' }));
  denied(() => t.GC.admin.setUserActive(1, false));
  denied(() => t.GC.admin.saveType({ nombre: 'Nuevo', capacidad: 1, tarifa: 1 }));
  denied(() => t.GC.admin.removeType('Doble'));
  denied(() => t.GC.admin.saveTax({ nombre: 'X', tasa: 5, activo: true, aplica: ['alojamiento'] }));
  denied(() => t.GC.admin.saveService({ nombre: 'X', precio: 1, activo: true }));
  denied(() => t.GC.admin.savePolicies(t.db().settings.politicas));
  denied(() => t.GC.admin.auditLog());
  denied(() => t.GC.reports.range(t.today, t.today));
  denied(() => t.GC.reports.csv(t.today, t.today));
  assert.equal(t.GC.reports.today().operativas, 4);
  assert.equal(t.GC.auth.can('demo.reset'), false);
});

test('usuarios: no se puede desactivar el propio ni dejar sin administradores', () => {
  const t = setup();
  rejects(assert, () => t.GC.admin.setUserActive(1, false), /propio/);
  rejects(assert, () => t.GC.admin.saveUser({ nombre: 'Admin', role: 'recepcion' }, 1), /propio rol/);
  rejects(assert, () => t.GC.admin.saveUser({ nombre: 'Corta', user: 'corta', role: 'admin', pass: '123' }), /8 caracteres/);
  t.GC.admin.setUserActive(2, false);
  rejects(assert, () => t.as('recepcion'), /incorrectos/);
});

test('reportes: ocupación e ingresos del rango y CSV sin fórmulas', () => {
  const t = setup();
  const s = t.pastStay(1, 1, -2, 1);
  t.GC.billing.issue(s.id);
  t.GC.billing.pay(s.reservaId, { metodo: 'Efectivo', monto: 100000, fecha: t.today });
  const r = t.GC.reports.range(t.d(-3), t.today);
  assert.equal(r.nochesOcupadas, 3);
  assert.equal(r.nochesDisponibles, 16);
  assert.equal(r.facturado, 240000);
  assert.equal(r.recaudado, 100000);
  assert.match(t.GC.reports.csv(t.d(-3), t.today), /^Fecha;/);
  assert.equal(t.GC.reports.toCSV([['=1+1', 5, -3]]), "'=1+1;5;-3");
  rejects(assert, () => t.GC.reports.range(t.today, t.d(1)), /hasta hoy/);
});

test('la bitácora se entrega como copia: no se puede alterar desde la consulta', () => {
  const t = setup();
  t.book(1, 1, 1, 2);
  const log = t.GC.admin.auditLog();
  assert.equal(log[0].accion, 'Crear');
  log[0].accion = 'Alterado';
  assert.equal(t.GC.admin.auditLog()[0].accion, 'Crear');
});

/* ---------- Capacidad del hotel y numeración ---------- */
test('límites: no se reduce un límite por debajo de lo existente ni se sale del rango permitido', () => {
  const t = setup(), save = d => t.GC.admin.saveCapacity(Object.assign({ pisos: 4, habitacionesPorPiso: 12, capacidadMaxima: 6 }, d));
  rejects(assert, () => save({ pisos: 1 }), /piso 2/);
  rejects(assert, () => save({ habitacionesPorPiso: 1 }), /posición 2/);
  rejects(assert, () => save({ capacidadMaxima: 3 }), /capacidad 4/);
  rejects(assert, () => save({ pisos: 31 }), /Entre 1 y 30/);
  rejects(assert, () => save({ habitacionesPorPiso: 100 }), /Entre 1 y 99/);
  save({ pisos: 2, habitacionesPorPiso: 2, capacidadMaxima: 4 });
  assert.equal(t.db().settings.capacidad.pisos, 2);
  t.as('recepcion');
  rejects(assert, () => save({}), /Acceso denegado/);
});

test('límites: el número pertenece al piso elegido y respeta los máximos', () => {
  const t = setup(), add = d => t.GC.rooms.save(Object.assign({ piso: 3, numero: '301', tipo: 'Doble' }, d));
  assert.equal(t.GC.rooms.freeNumbers(t.db(), 1)[0], '103');
  rejects(assert, () => add({ numero: '401' }), /entre 301 y 312/);
  rejects(assert, () => add({ numero: '313' }), /entre 301 y 312/);
  rejects(assert, () => add({ piso: 5, numero: '501' }), /piso de la lista/);
  rejects(assert, () => add({ capacidad: 7 }), /entre 1 y 6/);
  rejects(assert, () => add({ piso: 1, numero: '101' }), /ya está registrado/);
});

test('habitaciones: heredan del tipo y la sobrescritura es explícita', () => {
  const t = setup();
  const a = t.GC.rooms.save({ piso: 3, numero: '301', tipo: 'Doble' });
  const b = t.GC.rooms.save({ piso: 3, numero: '302', tipo: 'Doble', tarifa: 260000, propio: { tarifa: true } });
  assert.deepEqual([a.capacidad, a.tarifa, a.propio.tarifa].join(), '2,200000,false');
  assert.deepEqual([b.capacidad, b.tarifa, b.propio.tarifa].join(), '2,260000,true');
  const type = () => t.GC.rooms.typeOf(t.db(), 'Doble');
  const rate = n => t.db().rooms.find(r => r.numero === n).tarifa;
  t.GC.admin.saveType(Object.assign({}, type(), { tarifa: 220000 }), 'Doble');
  assert.deepEqual([rate('301'), rate('302')].join(), '220000,260000');
  t.GC.admin.saveType(Object.assign({}, type(), { tarifa: 230000, reemplazar: true }), 'Doble');
  assert.equal(rate('302'), 230000);
});

test('importes: separadores de miles al escribir y lectura exacta', () => {
  const u = setup().GC.util;
  assert.equal(u.formatTyped('1500000'), '1.500.000');
  assert.equal(u.formatTyped('1.500.0000,567'), '15.000.000,56');
  assert.equal(u.parseMoney('1.830.000'), 1830000);
  assert.equal(u.parseMoney('25.000,5'), 25000.5);
  assert.equal(u.parseMoney(''), '');
  assert.equal(u.moneyText(25000.5), '25.000,5');
});

/* ---------- Dinero, roles, facturación anticipada, solapes y auditoría ---------- */
const square = (assert, GC) => {
  const s = GC.billing.summary(GC.repo.db), { round2 } = GC.util;
  assert.equal(round2(s.facturado - s.recaudado), s.saldo, 'facturado − recaudado = saldo');
  assert.equal(round2(s.recaudado + s.anticipos), s.pagosNetos, 'recaudado + anticipos = pagos netos');
  return s;
};
test('dinero: un solo cálculo que cuadra en panel, facturación y reportes', () => {
  const t = setup();
  const s = t.pastStay(3, 1, -2, 3);
  t.book(2, 2, 4, 6, { anticipo: 90000, metodoAnticipo: 'Efectivo' });
  const first = t.GC.billing.issue(s.id);
  t.GC.billing.pay(s.reservaId, { metodo: 'Tarjeta', monto: 1200000, fecha: t.today });
  const a = square(assert, t.GC);
  assert.equal(a.facturado, 750000);
  assert.equal(a.recaudado, 750000);
  assert.equal(a.anticipos, 540000);
  t.GC.billing.voidInvoice(first.id, 'Prueba de cuadre');
  const b = square(assert, t.GC);
  assert.equal(b.anticipos, 1290000);
  t.GC.billing.issue(s.id);
  square(assert, t.GC);
  const panel = t.GC.metrics.dashboard(t.db()).dinero, caja = t.GC.billing.totals(t.db()), rep = t.GC.reports.range(t.d(-5), t.today);
  ['facturado', 'recaudado', 'saldo', 'anulado'].forEach(k => { assert.equal(panel[k], caja[k], k); assert.equal(rep[k], caja[k], `reporte ${k}`); });
  assert.equal(t.GC.util.round2(rep.facturado - rep.recaudado), rep.saldo);
});

test('recepción no ve totales: ni en las reglas ni en las listas', () => {
  const t = setup();
  const s = t.pastStay(1, 1, -1, 2);
  const deAdmin = t.GC.billing.issue(s.id);
  t.as('recepcion');
  rejects(assert, () => t.GC.billing.totals(t.db()), /Acceso denegado/);
  rejects(assert, () => t.GC.reports.range(t.today, t.today), /Acceso denegado/);
  assert.equal(t.GC.metrics.dashboard(t.db()).dinero, null);
  assert.equal(t.GC.billing.visibleInvoices(t.db()).length, 0);
  const s2 = t.pastStay.call(null, 2, 2, -1, 1);
  const propia = t.GC.billing.issue(s2.id);
  t.GC.billing.pay(s2.reservaId, { metodo: 'Efectivo', monto: 50000, fecha: t.today });
  assert.equal(t.GC.billing.visibleInvoices(t.db()).map(i => i.id).join(), String(propia.id));
  assert.equal(t.GC.billing.shift(t.db()).recibido, 50000);
  assert.ok(deAdmin.id !== propia.id);
  t.as('admin');
  assert.equal(t.GC.billing.visibleInvoices(t.db()).length, 2);
});

test('factura: solo lo consumido a la fecha; la anticipada queda rotulada y condiciona el recálculo', () => {
  const t = setup();
  const s = t.pastStay(1, 1, -1, 3);
  const inv = t.GC.billing.issue(s.id);
  assert.equal(inv.lineas.length, 1);
  assert.equal(inv.total, 120000);
  assert.equal(inv.anticipada, false);
  rejects(assert, () => t.GC.billing.issue(s.id), /anticipada/);
  const adv = t.GC.billing.issue(s.id, { anticipada: true });
  assert.equal(adv.tipo, 'Anticipada');
  assert.equal(adv.total, 360000);
  assert.ok(t.GC.stays.previewCheckOut(t.db(), s.id, 'recalcular').bloqueoRecalculo);
  t.GC.billing.voidInvoice(adv.id, 'Salida antes de lo previsto');
  assert.equal(t.GC.stays.previewCheckOut(t.db(), s.id, 'recalcular').bloqueoRecalculo, null);
  checkFolio(assert, t.GC, s.id);
});

test('estadía: saldo a hoy y saldo a la salida por separado', () => {
  const t = setup();
  const s = t.pastStay(1, 1, -1, 3);
  t.GC.billing.pay(s.reservaId, { metodo: 'Efectivo', monto: 100000, fecha: t.today });
  const f = t.GC.folio.of(t.db(), s.id);
  assert.equal(f.saldoHoy, 20000);
  assert.equal(f.saldo, 380000);
  assert.equal(t.GC.stays.previewCheckOut(t.db(), s.id, 'recalcular').saldo, f.saldoHoy);
});

test('reservas: el solape del mismo huésped avisa y se permite solo con confirmación', () => {
  const t = setup();
  const a = t.book(1, 1, 1, 4);
  rejects(assert, () => t.book(2, 1, 2, 3), /Confirme/);
  const b = t.book(2, 1, 2, 3, { confirmaSolape: true });
  assert.equal(t.GC.reservations.guestOverlaps(t.db(), 1, t.d(2), t.d(3), b.id)[0].id, a.id);
  assert.ok(t.db().audit.some(x => /solape del titular confirmado/.test(x.detalle)));
  t.book(4, 1, 4, 5);   // el día de salida no es solape
});

test('auditoría: valor anterior y nuevo, accesos denegados, inicios fallidos y filtros', () => {
  const t = setup();
  t.GC.rooms.save({ tipo: 'Doble', capacidad: 2, tarifa: 250000, propio: { tarifa: true } }, 2);
  const edit = t.GC.admin.auditLog({ accion: 'Editar' })[0];
  assert.equal(edit.cambios.map(c => `${c.campo}: ${c.antes} → ${c.despues}`).join(), 'Tarifa por noche: $ 200.000 COP → $ 250.000 COP');
  rejects(assert, () => t.GC.auth.login('admin', 'mala-clave'));
  const failed = t.GC.admin.auditLog({ accion: 'Inicio de sesión fallido' });
  assert.equal(failed.length, 1);
  assert.ok(!JSON.stringify(failed).includes('mala-clave'));
  t.as('recepcion');
  rejects(assert, () => t.GC.rooms.remove(4));
  t.as('admin');
  assert.equal(t.GC.admin.auditLog({ usuario: 'recepcion', accion: 'Intento denegado' }).length, 1);
  assert.equal(t.GC.admin.auditLog({ desde: t.d(1) }).length, 0);
  assert.ok(t.GC.admin.auditLog({ desde: t.today, hasta: t.today }).length > 0);
});

test('contraste AA de todos los tokens', () => {
  const bad = require('./contrast').check().filter(r => !r.ok);
  assert.deepEqual(bad.map(r => `${r.fg}/${r.bg} ${r.value.toFixed(2)}`), []);
});

test('check-out: pago dividido en varios métodos', () => {
  const t = setup(), s = t.pastStay(1, 1, -2, 0);
  const out = (pagos) => t.GC.stays.checkOut(s.id, { emitir: true, pagos });
  assert.throws(() => out([{ metodo: 'Efectivo', monto: 100000 }]), /Falta distribuir/);
  assert.throws(() => out([{ metodo: 'Efectivo', monto: 200000 }, { metodo: 'Tarjeta', monto: 50000 }]), /superan el saldo/);
  assert.throws(() => out([{ metodo: 'Efectivo', monto: 120000 }, { metodo: 'Efectivo', monto: 120000 }]), /No repita/);
  assert.throws(() => out([{ metodo: 'Efectivo', monto: 240000 }, { metodo: 'Tarjeta', monto: 0 }]), /mayor que cero/);
  assert.equal(t.db().invoices.length, 0);
  out([{ metodo: 'Efectivo', monto: 100000 }, { metodo: 'Tarjeta', monto: 140000 }]);
  assert.deepEqual(Array.from(t.db().payments, p => `${p.metodo}:${p.monto}`), ['Efectivo:100000', 'Tarjeta:140000']);
  assert.equal(t.GC.folio.of(t.db(), s.id).saldo, 0);
});

test('reservas: filtros rápidos Hoy, Próximas y Vencidas', () => {
  const t = setup();
  t.book(1, 1, 0, 2); t.book(2, 2, 3, 5);
  const ids = k => Array.from(t.GC.reservations.quickFilter(t.db().reservations, k), r => r.id);
  assert.deepEqual(ids('hoy'), [1]);
  assert.deepEqual(ids('proximas'), [2]);
  assert.deepEqual(ids('vencidas'), []);
  assert.equal(ids('').length, 2);
});

test('móvil: el pago dividido fuera del check-out es atómico y no supera el saldo', () => {
  const t = setup();
  const r = t.book(1, 1, 0, 2); // 240.000
  const pay = pagos => t.GC.billing.paySplit(r.id, { pagos, fecha: t.d(0) });
  rejects(assert, () => pay([]), /método de pago/);
  rejects(assert, () => pay([{ metodo: 'Efectivo', monto: 100000 }, { metodo: 'Efectivo', monto: 1000 }]), /No repita/);
  rejects(assert, () => pay([{ metodo: 'Efectivo', monto: 100000 }, { metodo: 'Tarjeta', monto: 0 }]), /mayor que cero/);
  rejects(assert, () => pay([{ metodo: 'Efectivo', monto: 200000 }, { metodo: 'Tarjeta', monto: 50000 }]), /superar el saldo/);
  assert.equal(t.db().payments.length, 0, 'si un pago falla no se registra ninguno');
  pay([{ metodo: 'Efectivo', monto: 100000 }, { metodo: 'Tarjeta', monto: 140000 }]);
  assert.equal(t.db().payments.length, 2);
  assert.equal(t.GC.billing.outstanding(t.db(), r.id), 0);
});

test('móvil: los enlaces para llamar y escribir se arman con datos limpios', () => {
  const { telHref, mailHref } = setup().GC.util;
  assert.equal(telHref('+57 (300) 000-0000'), 'tel:+573000000000');
  assert.equal(telHref('3000000000'), 'tel:3000000000');
  assert.equal(mailHref('a@example.com'), 'mailto:a@example.com');
  assert.equal(mailHref('a@example.com?bcc=x@example.com&s=1'), 'mailto:a@example.com%3Fbcc=x@example.com%26s=1');
});

test('móvil: el selector de habitación ofrece solo las disponibles y explica las demás', () => {
  const t = setup(), V = t.GC.reservations;
  const own = t.book(1, 1, 1, 3);
  const choose = (d, id) => V.roomChoices(t.db(), Object.assign({ entrada: t.d(1), salida: t.d(2), numHuespedes: 1 }, d), id);
  const c = choose({ numHuespedes: 2 });
  assert.equal(c.free.map(r => r.numero).join(), '102,201');
  assert.equal(c.hidden.map(h => `${h.room.numero}:${h.causa}`).join(), '101:reserva,202:capacidad');
  assert.match(c.hidden[0].motivo, /Cruce con RES-/);
  assert.ok(choose({}, own.id).free.some(r => r.numero === '101'), 'al editar, la propia reserva no cuenta como cruce');
  assert.equal(choose({ entrada: t.d(3), salida: t.d(4) }).free.length, 4, 'el día de salida queda libre');
  const bad = choose({ salida: t.d(1) });
  assert.equal(bad.errors.salida, 'La salida debe ser posterior a la entrada');
  assert.equal(bad.free.length + bad.hidden.length, 0);
});

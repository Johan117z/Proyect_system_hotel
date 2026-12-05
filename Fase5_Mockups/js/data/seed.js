/* DATOS DE DEMOSTRACIÓN — todo es ficticio (nombres, documentos, teléfonos y correos @example.com).
   Las fechas son relativas a hoy. El historial se construye ejecutando las mismas reglas de negocio
   que usa la aplicación, de modo que estados, folios, facturas y pagos cuadran por construcción. */
(function (root) {
'use strict';
const GC = root.GC;
const { addDays } = GC.util;

// Credenciales de prueba (datos de demostración)
const DEMO_USERS = [
  { id: 1, user: 'admin', pass: 'admin123', nombre: 'Johan Gómez', role: 'admin' },
  { id: 2, user: 'recepcion', pass: 'recep123', nombre: 'Mateo Pérez', role: 'recepcion' }
];

function masterData(today) {
  const s = GC.repo.emptyState(), types = s.settings.tiposHabitacion;
  s.users = DEMO_USERS.map(u => Object.assign({ activo: true }, u));
  // 40 habitaciones en 4 pisos: pisos 1 a 3 mezclan tipos; cada piso tiene 10
  const PLANTA = {
    1: ['Sencilla', 'Doble', 'Doble', 'Sencilla', 'Sencilla', 'Doble', 'Sencilla', 'Doble', 'Doble', 'Sencilla'],
    2: ['Suite', 'Sencilla', 'Doble', 'Sencilla', 'Doble', 'Doble', 'Sencilla', 'Doble', 'Sencilla', 'Suite'],
    3: ['Suite', 'Doble', 'Doble', 'Suite', 'Doble', 'Sencilla', 'Doble', 'Sencilla', 'Doble', 'Suite'],
    4: ['Doble', 'Doble', 'Sencilla', 'Doble', 'Suite', 'Doble', 'Sencilla', 'Doble', 'Suite', 'Suite']
  };
  s.rooms = Object.entries(PLANTA).flatMap(([piso, tipos]) => tipos.map((tipo, i) => ({ numero: GC.rooms.roomNumber(Number(piso), i + 1), piso: Number(piso), tipo })))
    .map((r, i) => {
      const t = types.find(x => x.nombre === r.tipo);
      return Object.assign({ id: i + 1 }, r, { capacidad: t.capacidad, tarifa: t.tarifa, cargoExtra: t.cargoExtra, cargoExtraConcepto: t.cargoExtraConcepto, propio: { capacidad: false, tarifa: false, cargoExtra: false }, estado: 'Disponible', mantenimiento: null, activo: true });
    });
  // Una sobrescritura de ejemplo: suite con tarifa propia
  const premium = s.rooms.find(r => r.numero === '410');
  premium.tarifa = 390000; premium.propio.tarifa = true;
  const GUESTS = [
    ['Carlos', 'Pérez', 'CC', '1075234567', 'Colombiana', '3005550101', 'carlos.perez'],
    ['Ana María', 'Gómez', 'CC', '1075987654', 'Colombiana', '3005550102', 'ana.gomez'],
    ['Luis Fernando', 'Torres', 'CC', '1076543210', 'Colombiana', '3005550103', 'luis.torres'],
    ['María Camila', 'Rojas', 'CC', '1000555004', 'Colombiana', '3005550104', 'maria.rojas'],
    ['Jorge Andrés', 'Castro', 'CC', '1000555005', 'Colombiana', '3005550105', 'jorge.castro'],
    ['Lucía', 'Fernández', 'Pasaporte', 'DEMO12345', 'Española', '+34600000006', 'lucia.fernandez'],
    ['Emma', 'Wilson', 'Pasaporte', 'DEMO67890', 'Estadounidense', '+12025550107', 'emma.wilson'],
    ['Diego', 'Martínez', 'CE', 'DEMO55501', 'Venezolana', '3005550108', 'diego.martinez'],
    ['Paula', 'Herrera', 'CC', '1000555009', 'Colombiana', '3005550109', 'paula.herrera']
  ];
  s.guests = GUESTS.map(([nombre, apellido, tipoDoc, documento, nacionalidad, telefono, mail], i) => ({
    id: i + 1, nombre, apellido, tipoDoc, documento, nacionalidad, telefono, email: `${mail}@example.com`,
    extranjero: nacionalidad !== 'Colombiana', consentimiento: { fecha: addDays(today, -10) }, activo: true
  }));
  s.seq = { room: s.rooms.length, guest: s.guests.length, user: DEMO_USERS.length, tax: 2, catalog: s.settings.servicios.length };
  return s;
}

function build() {
  const today = GC.clock.today(), prevClock = GC.clock.fixed, prevSession = GC.auth.session;
  const day = n => { GC.clock.fixed = addDays(today, n); };
  try {
    day(0);
    GC.repo.reset(masterData(today));
    GC.auth.session = { userId: 1 };
    const R = id => GC.repo.db.rooms.find(r => r.numero === id).id;
    const book = (room, huespedId, desde, hasta, extra) => GC.reservations.save(Object.assign({ habitacionId: R(room), huespedId, entrada: addDays(today, desde), salida: addDays(today, hasta), numHuespedes: 1 }, extra));
    const service = (stay, concepto, cantidad, valorUnit) => GC.stays.addService(stay.id, { concepto, cantidad, valorUnit, fecha: GC.clock.today() });

    day(-6);
    const f1 = GC.stays.checkIn(book('102', 2, -6, -3, { numHuespedes: 2, acompanantes: 'Acompañante de demostración' }).id);
    service(f1, 'Desayuno', 2, 25000);
    day(-4);
    const f2 = GC.stays.checkIn(book('203', 5, -4, -2).id);
    day(-3);
    GC.auth.session = { userId: 2 };
    GC.stays.checkOut(f1.id, { emitir: true, metodo: 'Tarjeta' });
    GC.auth.session = { userId: 1 };
    GC.rooms.markReady(R('102'));
    service(f2, 'Transporte al aeropuerto', 1, 60000);
    GC.billing.voidInvoice(GC.billing.issue(f2.id).id, 'Datos de facturación errados (demostración)');
    const noShow = book('204', 8, -3, -1);
    day(-2);
    GC.stays.checkOut(f2.id, { emitir: true, metodo: 'Transferencia' });
    GC.rooms.markReady(R('203'));
    GC.reservations.noShow(noShow.id);
    const a = GC.stays.checkIn(book('201', 3, -2, 3).id);
    day(-1);
    service(a, 'Lavandería', 1, 30000);
    const b = GC.stays.checkIn(book('103', 4, -1, 0, { numHuespedes: 2, acompanantes: 'Acompañante de demostración' }).id);
    book('104', 9, -1, 2, { observaciones: 'Llegada pendiente de confirmar.' });   // quedará vencida
    day(0);
    service(b, 'Minibar', 2, 18000);
    GC.auth.session = { userId: 2 };
    GC.billing.issue(b.id);
    GC.billing.pay(b.reservaId, { metodo: 'Efectivo', monto: 150000, fecha: today });
    GC.auth.session = { userId: 1 };
    book('101', 1, 0, 3);
    book('302', 6, 2, 6, { numHuespedes: 2, acompanantes: 'Acompañante de demostración', anticipo: 200000, metodoAnticipo: 'Transferencia', observaciones: 'Solicita habitación silenciosa.' });
    book('303', 7, 5, 8);
    GC.reservations.cancel(book('204', 9, 4, 6).id, 'Cambio de planes del huésped');
    // Reservas futuras en los pisos altos para poblar el calendario (ninguna ingresa ni sale hoy)
    book('105', 1, 4, 6);
    book('206', 2, 7, 9, { numHuespedes: 2, acompanantes: 'Acompañante de demostración' });
    book('305', 5, 1, 4);
    book('401', 3, 5, 9);
    book('405', 4, 9, 12);
    book('410', 8, 2, 5);
    GC.rooms.setMaintenance(R('304'), { desde: today, hasta: addDays(today, 3), motivo: 'Reparación del aire acondicionado' });
    GC.repo.transaction(db => { db.rooms.find(r => r.numero === '202').estado = 'Limpieza'; });
    return GC.repo.db;
  } finally {
    GC.clock.fixed = prevClock;
    GC.auth.session = prevSession;
  }
}

GC.seed = { build, DEMO_USERS };
})(typeof window !== 'undefined' ? window : globalThis);

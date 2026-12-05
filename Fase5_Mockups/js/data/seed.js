/* Datos de demostración (ficticios). Las fechas son relativas a hoy. */
(function (root) {
'use strict';
const GC = root.GC;
const { addDays } = GC.util;

// Credenciales de prueba (datos de demostración)
const DEMO_USERS = [
  { id: 1, user: 'admin', pass: 'admin123', nombre: 'Johan Gómez', role: 'admin' },
  { id: 2, user: 'recepcion', pass: 'recep123', nombre: 'Mateo Pérez', role: 'recepcion' }
];

function build() {
  const t = GC.clock.today(), s = GC.repo.emptyState();
  s.users = DEMO_USERS.map(u => Object.assign({ activo: true }, u));
  const room = (id, numero, piso, tipo, capacidad, tarifa, cargoExtra, estado) =>
    ({ id, numero, piso, tipo, capacidad, tarifa, cargoExtra, cargoExtraConcepto: cargoExtra ? 'Cargo extra de Suite' : '', estado, mantenimiento: null, activo: true });
  s.rooms = [room(1, '101', 1, 'Sencilla', 1, 120000, 0, 'Disponible'), room(2, '102', 1, 'Doble', 2, 200000, 0, 'Disponible'),
    room(3, '201', 2, 'Suite', 4, 350000, 50000, 'Ocupada'), room(4, '202', 2, 'Sencilla', 1, 120000, 0, 'Limpieza')];
  const guest = (id, nombre, apellido, documento, telefono, email) =>
    ({ id, nombre, apellido, tipoDoc: 'CC', documento, nacionalidad: 'Colombiana', telefono, email, extranjero: false, consentimiento: { fecha: t }, activo: true });
  s.guests = [guest(1, 'Carlos', 'Pérez', '1075234567', '3101234567', 'carlos.perez@example.com'),
    guest(2, 'Ana María', 'Gómez', '1075987654', '3209876543', 'ana.gomez@example.com'),
    guest(3, 'Luis Fernando', 'Torres', '1076543210', '3154567890', 'luis.torres@example.com')];
  const resv = (id, habitacionId, huespedId, entrada, salida, estado, total) =>
    ({ id, habitacionId, huespedId, entrada, salida, estado, numHuespedes: 1, acompanantes: [], observaciones: '', totalEstimado: total, motivoCancelacion: '', creada: entrada < t ? entrada : t });
  s.reservations = [resv(1, 1, 1, t, addDays(t, 3), 'Pendiente', 360000), resv(2, 3, 3, addDays(t, -2), addDays(t, 3), 'En estadía', 1800000)];
  s.stays = [{ id: 1, reservaId: 2, habitacionId: 3, huespedId: 3, checkIn: addDays(t, -2), checkOut: null, tarifa: 350000, cargoExtra: 50000, cargoExtraConcepto: 'Cargo extra de Suite',
    impuestos: [], servicios: [{ id: 1, concepto: 'Lavandería', cantidad: 1, valorUnit: 30000, fecha: addDays(t, -1), anulado: null }], estado: 'Activa', finCobro: null, politica: null }];
  s.seq = { room: 4, guest: 3, reservation: 2, stay: 1, service: 1, invoice: 0, payment: 0, user: 2, audit: 0, tax: 2, catalog: 5 };
  return s;
}

GC.seed = { build, DEMO_USERS };
})(typeof window !== 'undefined' ? window : globalThis);

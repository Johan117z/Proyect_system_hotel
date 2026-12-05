/* Indicadores del panel. Cada uno tiene una definición explícita que la interfaz muestra como ayuda. */
(function (root) {
'use strict';
const GC = root.GC;
const { addDays, fmtDate, plural, sum } = GC.util;

const DEFINITIONS = {
  ocupacion: 'Habitaciones ocupadas hoy dividido entre habitaciones operativas (activas, excluyendo las que están en mantenimiento).',
  enCasa: 'Personas alojadas ahora: suma del número de huéspedes de las estadías activas.',
  saldo: 'Facturado menos recaudado en facturas (solo facturas vigentes).',
  cuentas: 'Consumos proyectados aún sin facturar, menos pagos sin aplicar.',
  turno: 'Pagos, abonos y anticipos que usted registró hoy, menos devoluciones.',
  llegadas: 'Reservas pendientes cuya fecha de entrada es hoy, más las que ya hicieron check-in hoy.',
  salidas: 'Estadías activas con salida prevista hoy, más las que ya hicieron check-out hoy.',
  disponibles: 'Habitaciones operativas listas para recibir huéspedes hoy.'
};

// Ocupación de la noche de una fecha pasada o presente, según las estadías registradas
function occupancyOn(db, date) {
  const today = GC.clock.today();
  const occupiedIds = new Set(db.stays.filter(s => {
    if (date < s.checkIn) return false;
    if (s.estado !== 'Finalizada') return date <= today;
    return date < s.checkOut || date === s.checkIn;   // una entrada y salida el mismo día cuenta esa noche
  }).map(s => s.habitacionId));
  const rooms = db.rooms.filter(r => (r.activo !== false || occupiedIds.has(r.id)) && (occupiedIds.has(r.id) || !GC.rooms.maintCovers(r, date)));
  const operativas = rooms.length, ocupadas = rooms.filter(r => occupiedIds.has(r.id)).length;
  return { fecha: date, ocupadas, operativas, porcentaje: operativas ? Math.round(ocupadas / operativas * 100) : 0 };
}

function arrivals(db) {
  const t = GC.clock.today();
  return db.reservations.filter(r => r.entrada === t && (r.estado === 'Pendiente' || r.estado === 'En estadía'));
}
function departures(db) {
  const t = GC.clock.today();
  return db.stays.filter(s => (s.estado === 'Activa' && GC.stays.dueDate(db, s) === t) || (s.estado === 'Finalizada' && s.checkOut === t));
}

function alerts(db) {
  const t = GC.clock.today(), out = [];
  const room = id => (db.rooms.find(r => r.id === id) || {}).numero;
  GC.stays.active(db).filter(s => GC.stays.dueDate(db, s) < t).forEach(s => out.push({ tipo: 'salida', nivel: 'peligro', vista: 'estadias', texto: `Check-out vencido: ${GC.guests.name(db, s.huespedId)} (Hab. ${room(s.habitacionId)}) debía salir el ${fmtDate(GC.stays.dueDate(db, s))}` }));
  db.reservations.filter(GC.reservations.isExpired).forEach(r => out.push({ tipo: 'vencida', nivel: 'aviso', vista: 'reservas', texto: `Reserva vencida ${GC.reservations.code(r)}: ${GC.guests.name(db, r.huespedId)} debía llegar el ${fmtDate(r.entrada)}` }));
  db.reservations.filter(r => r.estado === 'No-show' && r.entrada >= addDays(t, -7)).forEach(r => out.push({ tipo: 'noshow', nivel: 'info', vista: 'reservas', texto: `No-show ${GC.reservations.code(r)}: ${GC.guests.name(db, r.huespedId)} (${fmtDate(r.entrada)})` }));
  const sucias = GC.rooms.active(db).filter(r => GC.rooms.statusToday(r) === 'Limpieza');
  if (sucias.length) out.push({ tipo: 'limpieza', nivel: 'info', vista: 'habitaciones', texto: `${plural(sucias.length, 'habitación en limpieza', 'habitaciones en limpieza')}: ${sucias.map(r => r.numero).join(', ')}` });
  return out;
}

function dashboard(db) {
  const rooms = GC.rooms.active(db), by = e => rooms.filter(r => GC.rooms.statusToday(r) === e).length;
  const operativas = rooms.length - by('Mantenimiento'), ocupadas = by('Ocupada');
  const ocupacion = operativas ? Math.round(ocupadas / operativas * 100) : 0;
  const ayer = occupancyOn(db, addDays(GC.clock.today(), -1)).porcentaje;
  return {
    total: rooms.length, operativas, ocupadas, disponibles: by('Disponible'), limpieza: by('Limpieza'), mantenimiento: by('Mantenimiento'),
    ocupacion, tendencia: ocupacion - ayer,
    enCasa: sum(GC.stays.active(db), s => db.reservations.find(r => r.id === s.reservaId).numHuespedes),
    pendientes: db.reservations.filter(r => r.estado === 'Pendiente').length,
    // Los saldos globales solo se calculan para quien puede verlos; los demás ven su turno
    dinero: GC.auth.can('billing.totals') ? GC.billing.summary(db) : null,
    turno: GC.billing.shift(db),
    llegadas: arrivals(db), salidas: departures(db), alertas: alerts(db),
    semana: Array.from({ length: 7 }, (_, i) => occupancyOn(db, addDays(GC.clock.today(), i - 6)))
  };
}

GC.metrics = { DEFINITIONS, occupancyOn, arrivals, departures, alerts, dashboard };
})(typeof window !== 'undefined' ? window : globalThis);

'use strict';

/* =====================================================================
   2. CONSTANTES, USUARIOS MOCK Y PERMISOS (RBAC — resuelve R-02)
   ===================================================================== */
const STORAGE_KEY = 'gc_state_v2';   // v2: modelo alineado con la BD y Java (descarta datos guardados de la v1)
const SESSION_KEY = 'gc_session_v1';
// Tipos y estados del modelo (rooms.type / rooms.status). Etiquetas en español para la interfaz.
const TIPOS = ['Sencilla', 'Doble', 'Suite'];                              // SINGLE / DOUBLE / SUITE
const ESTADOS = ['Disponible', 'Ocupada', 'Mantenimiento'];                // AVAILABLE / OCCUPIED / MAINTENANCE
const ROOM_LABEL = { Disponible: 'Disponible', Ocupada: 'Ocupada', Mantenimiento: 'Mantenimiento/Limpieza' };
const ROOM_CLASS = { Disponible: 'ok', Ocupada: 'bad', Mantenimiento: 'warn' };
// Estados internos de la reserva -> etiqueta del modelo (reservations.status)
// Activa = PENDING (sin check-in) · En curso = ACTIVE · Finalizada = COMPLETED · Cancelada = CANCELLED
const RES_LABEL = { Activa: 'Pendiente', 'En curso': 'Activa', Finalizada: 'Completada', Cancelada: 'Cancelada' };
const RES_CLASS = { Activa: 'info', 'En curso': 'ok', Finalizada: 'muted', Cancelada: 'bad' };
const INV_CLASS = { Pendiente: 'warn', Pagada: 'ok', 'Sin emitir': 'muted' };
const ROLE_LABEL = { admin: 'Administrador', recepcion: 'Recepcionista' };
// Mismos límites que Java y las columnas DECIMAL de la BD
const MAX_AMOUNT = 99999999.99, MAX_INVOICE_TOTAL = 9999999999.99;
const MAX_YEARS_AHEAD = 2, MAX_STAY_NIGHTS = 365;                          // RN-13
const maxEntryDate = () => { const [y, m, d] = todayISO().split('-').map(Number); return toISO(new Date(y + MAX_YEARS_AHEAD, m - 1, d)); };
const overMax = v => Number(v) > MAX_AMOUNT ? `No puede superar ${fmtCOP(MAX_AMOUNT)}` : '';
const DENIED_MSG = 'Acceso denegado: se requieren permisos de Administrador';

// Credenciales mock (solo demostración académica; en producción la autenticación debe validarse en un servidor).
const USERS = [
  { user: 'admin',     pass: 'admin123', nombre: 'Johan Gómez', role: 'admin' },
  { user: 'recepcion', pass: 'recep123', nombre: 'Mateo Pérez', role: 'recepcion' }
];
const PERMS = {
  admin: ['*'],
  recepcion: ['rooms.edit', 'rooms.clean', 'guests.create', 'guests.edit',
              'reservations.create', 'reservations.cancel',
              'stays.checkin', 'stays.checkout', 'stays.services',
              'invoices.view', 'invoices.issue']
};
const CAPABILITIES = [
  ['Crear habitaciones', 'rooms.create'], ['Eliminar habitaciones', 'rooms.delete'],
  ['Modificar tarifa y cargo extra', 'rooms.tarifa'], ['Cambiar estado manual de habitación', 'rooms.estado'],
  ['Registrar y editar huéspedes', 'guests.create'], ['Eliminar huéspedes', 'guests.delete'],
  ['Crear y cancelar reservas', 'reservations.create'], ['Editar reservas', 'reservations.edit'],
  ['Check-in y check-out', 'stays.checkin'], ['Emitir facturas y registrar pagos', 'invoices.issue'],
  ['Restablecer datos demo', 'system.reset']
];

let session = loadSession();
const can = p => !!session && (PERMS[session.role].includes('*') || PERMS[session.role].includes(p));
const deny = () => { toast(DENIED_MSG, 'error'); return false; };
const guard = p => can(p) ? true : deny();

function loadSession() { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)) || null; } catch (e) { return null; } }
function saveSession() { try { session ? sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)) : sessionStorage.removeItem(SESSION_KEY); } catch (e) {} }

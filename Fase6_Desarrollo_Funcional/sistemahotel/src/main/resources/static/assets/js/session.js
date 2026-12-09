/* Sesión y permisos (RBAC). La API valida el usuario y aplica los roles; PERMS solo decide qué se muestra */
const SESSION_KEY = 'gc_api_session';

export const PERMS = {
  admin: ['*'],
  recepcion: ['rooms.clean', 'guests.create', 'guests.edit',
              'reservations.create', 'reservations.cancel',
              'stays.checkin', 'stays.checkout', 'stays.services',
              'invoices.view', 'invoices.issue']
};
export const CAPABILITIES = [
  ['Crear habitaciones', 'rooms.create'], ['Eliminar habitaciones', 'rooms.delete'],
  ['Modificar tarifa por noche', 'rooms.tarifa'], ['Cambiar estado manual de habitación', 'rooms.estado'],
  ['Registrar y editar huéspedes', 'guests.create'], ['Eliminar huéspedes', 'guests.delete'],
  ['Crear y cancelar reservas', 'reservations.create'],
  ['Check-in y check-out', 'stays.checkin'], ['Emitir facturas y registrar pagos', 'invoices.issue']
];

// Se lee en vivo desde los demás módulos; solo se cambia con setSession
export let session = loadSession();
export function setSession(value) { session = value; saveSession(); }
export const can = p => !!session && (PERMS[session.role].includes('*') || PERMS[session.role].includes(p));

function loadSession() { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)) || null; } catch (e) { return null; } }
function saveSession() { try { session ? sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)) : sessionStorage.removeItem(SESSION_KEY); } catch (e) {} }

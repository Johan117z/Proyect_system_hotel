/* MATRIZ DE PERMISOS — único archivo que hay que editar para cambiar qué puede hacer cada rol.
   La aplican las reglas de negocio (js/domain) y la interfaz (js/ui). */
(function (root) {
'use strict';
const GC = root.GC = root.GC || {};

const ADMIN = 'admin', RECEPCION = 'recepcion';
GC.ROLES = { admin: 'Administrador', recepcion: 'Recepcionista' };

GC.PERMISSIONS = {
  'rooms.manage':        { roles: [ADMIN],            label: 'Crear, editar, desactivar y eliminar habitaciones' },
  'rooms.clean':         { roles: [ADMIN, RECEPCION], label: 'Pasar una habitación de Limpieza a Disponible' },
  'guests.create':       { roles: [ADMIN, RECEPCION], label: 'Registrar huéspedes' },
  'guests.edit':         { roles: [ADMIN, RECEPCION], label: 'Editar huéspedes' },
  'guests.deactivate':   { roles: [ADMIN],            label: 'Desactivar y eliminar huéspedes' },
  'reservations.manage': { roles: [ADMIN, RECEPCION], label: 'Crear, editar y cancelar reservas' },
  'stays.operate':       { roles: [ADMIN, RECEPCION], label: 'Check-in, check-out y servicios' },
  'billing.operate':     { roles: [ADMIN, RECEPCION], label: 'Emitir facturas y registrar pagos' },
  'billing.totals':      { roles: [ADMIN],            label: 'Ver totales de ingresos y saldos de todo el hotel' },
  'billing.void':        { roles: [ADMIN],            label: 'Anular servicios y facturas' },
  'users.manage':        { roles: [ADMIN],            label: 'Administrar usuarios' },
  'config.manage':       { roles: [ADMIN],            label: 'Tarifas y configuración' },
  'audit.view':          { roles: [ADMIN],            label: 'Consultar la auditoría' },
  'reports.today':       { roles: [ADMIN, RECEPCION], label: 'Reporte de ocupación del día' },
  'reports.full':        { roles: [ADMIN],            label: 'Reportes completos y exportación' },
  'demo.reset':          { roles: [ADMIN],            label: 'Restablecer los datos de demostración' }
};
})(typeof window !== 'undefined' ? window : globalThis);

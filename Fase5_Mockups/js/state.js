'use strict';

/* =====================================================================
   3. ESTADO EN MEMORIA + PERSISTENCIA (localStorage)
   ===================================================================== */
// Mismas habitaciones y huéspedes que script_hotel_db.sql y System_hotel.loadSeedData (Java).
function seed() {
  const t = todayISO();
  return {
    seq: { room: 5, guest: 4, res: 3, stay: 2, inv: 1 },
    rooms: [
      { id: 1, numero: '101', tipo: 'Sencilla', capacidad: 1, tarifa: 120000, cargoExtra: 0, estado: 'Disponible' },
      { id: 2, numero: '102', tipo: 'Doble', capacidad: 2, tarifa: 200000, cargoExtra: 0, estado: 'Disponible' },
      { id: 3, numero: '201', tipo: 'Suite', capacidad: 4, tarifa: 350000, cargoExtra: 50000, estado: 'Ocupada' },
      { id: 4, numero: '202', tipo: 'Sencilla', capacidad: 1, tarifa: 120000, cargoExtra: 0, estado: 'Mantenimiento' }
    ],
    guests: [
      { id: 1, nombre: 'Carlos', apellido: 'Pérez', documento: '1075234567', telefono: '3101234567', email: 'carlos.perez@example.com' },
      { id: 2, nombre: 'Ana María', apellido: 'Gómez', documento: '1075987654', telefono: '3209876543', email: 'ana.gomez@example.com' },
      { id: 3, nombre: 'Luis Fernando', apellido: 'Torres', documento: '1076543210', telefono: '3154567890', email: 'luis.torres@example.com' }
    ],
    reservations: [
      { id: 1, habitacionId: 1, huespedId: 1, entrada: t, salida: addDays(t, 3), estado: 'Activa' },
      { id: 2, habitacionId: 3, huespedId: 3, entrada: addDays(t, -2), salida: addDays(t, 3), estado: 'En curso' }
    ],
    stays: [
      { id: 1, reservaId: 2, habitacionId: 3, huespedId: 3, checkIn: addDays(t, -2), checkOut: null, tarifa: 350000, cargoExtra: 50000, estado: 'Activa',
        servicios: [{ descripcion: 'Lavandería', monto: 30000 }] }
    ],
    invoices: []
  };
}
function loadState() {
  try { const s = JSON.parse(localStorage.getItem(STORAGE_KEY)); if (s && Array.isArray(s.rooms) && s.seq) return s; } catch (e) {}
  return seed();
}
let state = loadState();
const saveState = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {} };
const nextId = k => state.seq[k]++;
const ui = { view: 'dashboard', guestQuery: '', resFilter: 'Todas', avail: null };

const room = id => state.rooms.find(r => r.id === id);
const guest = id => state.guests.find(g => g.id === id);
const res = id => state.reservations.find(r => r.id === id);
const stay = id => state.stays.find(s => s.id === id);
// HU-03 / HU-07: baja lógica (is_active en la BD). Los registros retirados conservan su historial
// y su número o documento sigue reservado (RN-01 / RN-03).
const activeRooms = () => state.rooms.filter(r => r.activo !== false);
const activeGuests = () => state.guests.filter(g => g.activo !== false);
const isRetired = x => !x || x.activo === false;
const invoiceOfStay = sid => state.invoices.find(i => i.estadiaId === sid);
const guestName = id => { const g = guest(id); return g ? `${g.nombre} ${g.apellido}${isRetired(g) ? ' (eliminado)' : ''}` : 'Huésped eliminado'; };
const roomNum = id => { const r = room(id); return r ? r.numero + (isRetired(r) ? ' (eliminada)' : '') : '(eliminada)'; };
const badge = (text, cls) => `<span class="badge ${cls}">${esc(text)}</span>`;
function commit() { saveState(); render(); }

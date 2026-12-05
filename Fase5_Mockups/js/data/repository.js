/* ÚNICA capa de datos. Hoy persiste en localStorage; para migrar a un backend basta con
   reemplazar este archivo conservando load / db / transaction / reset. */
(function (root) {
'use strict';
const GC = root.GC;
const { clone } = GC.util;

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
function pickStorage(name) {
  try { const s = root[name]; s.setItem('__gc', '1'); s.removeItem('__gc'); return s; } catch (e) { return memoryStorage(); }
}
const local = pickStorage('localStorage');
let cache = null;

const isValid = s => !!s && s.version === 3 && Array.isArray(s.rooms) && Array.isArray(s.users) && !!s.settings;
function readStored() {
  try { const s = JSON.parse(local.getItem(GC.config.STORAGE_KEY)); return isValid(s) ? s : null; } catch (e) { return null; }
}
function write(state) { try { local.setItem(GC.config.STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* almacenamiento lleno o bloqueado */ } }

const emptyState = () => ({
  version: 3,
  seq: {},
  rooms: [], guests: [], reservations: [], stays: [], invoices: [], payments: [], users: [], audit: [],
  settings: GC.defaultSettings()
});

GC.repo = {
  emptyState,
  load() { cache = readStored(); if (!cache) this.reset(GC.seed ? GC.seed.build() : emptyState()); return cache; },
  get db() { return cache || this.load(); },
  /* Aplica fn sobre una copia de los datos más recientes. Si fn lanza un error no se guarda nada
     (atomicidad); así dos operaciones seguidas, incluso desde otra pestaña, se validan contra lo último. */
  transaction(fn) {
    const draft = clone(readStored() || this.db);
    const result = fn(draft);
    cache = draft;
    write(cache);
    return result;
  },
  reset(state) { cache = state; write(cache); return cache; },
  nextId(db, key) { db.seq[key] = (db.seq[key] || 0) + 1; return db.seq[key]; },
  sessionStorage: pickStorage('sessionStorage'),
  localStorage: local
};
})(typeof window !== 'undefined' ? window : globalThis);

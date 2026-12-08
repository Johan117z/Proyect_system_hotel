/* ÚNICA capa de datos, con la interfaz load / db / transaction / reset.
   Si la página la sirve la API de la Fase 6 (http://localhost:8080/app), los datos se guardan en MySQL;
   en cualquier otro caso (file://, sitio estático, pruebas) se guardan en localStorage. */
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

const isValid = s => !!s && s.version === 5 && Array.isArray(s.rooms) && Array.isArray(s.users) && !!s.settings;

/* Servidor: las peticiones son síncronas para conservar la interfaz de este archivo; pensado para localhost. */
const STATE_URL = '/api/state', VERSION = 'X-State-Version';
let remote = null;   // null: sin comprobar · true: MySQL · false: localStorage
let version = 0;     // versión del documento guardado en el servidor
let seeding = false; // los datos de ejemplo se arman en memoria y se guardan una sola vez

function request(method, body) {
  const x = new root.XMLHttpRequest();
  x.open(method, STATE_URL, false);
  if (body !== undefined) { x.setRequestHeader('Content-Type', 'application/json'); x.setRequestHeader(VERSION, String(version)); }
  x.send(body);
  return x;
}
const noSave = () => new GC.RuleError('No se pudo conectar con la base de datos. No se guardó nada.');

function readRemote() {
  const x = request('GET');
  const v = x.getResponseHeader(VERSION);
  if (v === null || (x.status !== 200 && x.status !== 204)) throw noSave();
  version = Number(v);
  const s = x.status === 200 ? JSON.parse(x.responseText) : null;
  return isValid(s) ? s : null;
}
// Hay servidor si responde con la cabecera de versión; un sitio estático responde 404
function usesServer() {
  if (remote === null) {
    remote = false;
    if (root.XMLHttpRequest && root.location && /^https?:$/.test(root.location.protocol)) {
      let x = null;
      try { x = request('GET'); } catch (e) { /* sin red: se sigue en localStorage */ }
      remote = !!x && x.status !== 404 && x.getResponseHeader(VERSION) !== null;
    }
  }
  return remote;
}

function readStored() {
  if (seeding) return cache;
  if (usesServer()) return readRemote();
  try { const s = JSON.parse(local.getItem(GC.config.STORAGE_KEY)); return isValid(s) ? s : null; } catch (e) { return null; }
}
function write(state) {
  if (seeding) return;
  if (!usesServer()) { try { local.setItem(GC.config.STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* almacenamiento lleno o bloqueado */ } return; }
  const x = request('PUT', JSON.stringify(state));
  if (x.status === 412) { cache = readRemote(); throw new GC.RuleError('Los datos cambiaron en otra ventana. Intente de nuevo.'); }
  if (x.status !== 204) throw noSave();
  version = Number(x.getResponseHeader(VERSION));
}
function firstState() {
  if (!GC.seed) return emptyState();
  if (!usesServer()) return GC.seed.build();
  seeding = true;
  try { return GC.seed.build(); } finally { seeding = false; }
}

const emptyState = () => ({
  version: 5,
  seq: {},
  rooms: [], guests: [], reservations: [], stays: [], invoices: [], payments: [], users: [], audit: [],
  settings: GC.defaultSettings()
});

GC.repo = {
  emptyState,
  load() { cache = readStored(); if (!cache) this.reset(firstState()); return cache; },
  get db() { return cache || this.load(); },
  /* Aplica fn sobre una copia de los datos más recientes. Si fn lanza un error no se guarda nada
     (atomicidad); así dos operaciones seguidas, incluso desde otra pestaña, se validan contra lo último. */
  transaction(fn) {
    const draft = clone(readStored() || this.db);
    const result = fn(draft);
    write(draft);
    cache = draft;
    return result;
  },
  reset(state) { write(state); cache = state; return cache; },
  nextId(db, key) { db.seq[key] = (db.seq[key] || 0) + 1; return db.seq[key]; },
  sessionStorage: pickStorage('sessionStorage'),
  localStorage: local
};
})(typeof window !== 'undefined' ? window : globalThis);

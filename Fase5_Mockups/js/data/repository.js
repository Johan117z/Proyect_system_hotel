/* ÚNICA capa de datos, con la interfaz load / db / transaction / reset.
   Si la página la sirve la API de la Fase 6 (http://localhost:8080/app), los datos se guardan en MySQL y
   se ingresa con usuario y clave contra el servidor (JWT guardado en sessionStorage).
   En cualquier otro caso (file://, sitio estático, pruebas) es una demostración sin claves en localStorage. */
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
const sessionStore = pickStorage('sessionStorage');
let cache = null;

const isValid = s => !!s && s.version === 5 && Array.isArray(s.rooms) && Array.isArray(s.users) && !!s.settings;

/* Servidor: las peticiones son síncronas para conservar la interfaz de este archivo; pensado para localhost. */
const STATE_URL = '/api/state', VERSION = 'X-State-Version';
const ENDED = 'Su sesión terminó. Ingrese de nuevo.';
let remote = null;   // null: sin comprobar · true: MySQL · false: localStorage
let version = 0;     // versión del documento guardado en el servidor
let seeding = false; // los datos de ejemplo se arman en memoria y se guardan una sola vez
let staff = [];      // usuarios que entrega el servidor (sin claves); no hacen parte del documento

const session = () => { try { return JSON.parse(sessionStore.getItem(GC.config.SESSION_KEY)) || null; } catch (e) { return null; } };
const token = () => (session() || {}).token || null;

function request(method, url, body) {
  const x = new root.XMLHttpRequest();
  x.open(method, url, false);
  if (token()) x.setRequestHeader('Authorization', `Bearer ${token()}`);
  if (body !== undefined) x.setRequestHeader('Content-Type', 'application/json');
  if (url === STATE_URL && method === 'PUT') x.setRequestHeader(VERSION, String(version));
  x.send(body);
  return x;
}
const noSave = () => new GC.RuleError('No se pudo conectar con la base de datos. No se guardó nada.');
const apiError = x => { try { return JSON.parse(x.responseText).error || {}; } catch (e) { return {}; } };

// Ante un 401 se descarta el token y la interfaz vuelve al inicio de sesión
function guard(x) {
  if (x.status !== 401) return x;
  sessionStore.removeItem(GC.config.SESSION_KEY);
  cache = emptyState(); staff = [];
  if (GC.repo.onUnauthorized) GC.repo.onUnauthorized(ENDED);
  throw new GC.RuleError(ENDED, null, 'UNAUTHORIZED');
}
// Llamada a la API que responde { success, data, error }
function call(method, url, body) {
  let x;
  try { x = request(method, url, body === undefined ? undefined : JSON.stringify(body)); } catch (e) { throw noSave(); }
  guard(x);
  if (x.status >= 200 && x.status < 300) return JSON.parse(x.responseText).data;
  const e = apiError(x), field = Object.keys(e.details || {}).find(k => k !== 'rule');
  throw new GC.RuleError(e.message || noSave().message, field);
}
// El administrador ve todos los usuarios; recepción solo se conoce a sí misma
function loadStaff() {
  const s = session();
  staff = s.user.role === 'admin' ? call('GET', '/api/users') : [s.user];
}

function readRemote() {
  if (!token()) return emptyState();
  const x = guard(request('GET', STATE_URL));
  const v = x.getResponseHeader(VERSION);
  if (v === null || (x.status !== 200 && x.status !== 204)) throw noSave();
  version = Number(v);
  if (x.status !== 200) return null;
  const s = Object.assign(JSON.parse(x.responseText), { users: clone(staff) });
  return isValid(s) ? s : null;
}
// Hay servidor si exige token o responde con la cabecera de versión; un sitio estático responde 404
function usesServer() {
  if (remote === null) {
    remote = false;
    if (root.XMLHttpRequest && root.location && /^https?:$/.test(root.location.protocol)) {
      let x = null;
      try { x = request('GET', STATE_URL); } catch (e) { /* sin red: se sigue en localStorage */ }
      remote = !!x && (x.status === 401 || (x.status !== 404 && x.getResponseHeader(VERSION) !== null));
    }
  }
  return remote;
}

function readStored() {
  if (seeding) return cache;
  if (usesServer()) return readRemote();
  try {
    const s = JSON.parse(local.getItem(GC.config.STORAGE_KEY));
    if (!isValid(s)) return null;
    s.users.forEach(u => delete u.pass);   // versiones anteriores guardaban la clave
    return s;
  } catch (e) { return null; }
}
function write(state) {
  if (seeding) return;
  if (!usesServer()) { try { local.setItem(GC.config.STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* almacenamiento lleno o bloqueado */ } return; }
  if (!token()) return;   // sin sesión no hay nada que guardar
  const x = guard(request('PUT', STATE_URL, JSON.stringify(Object.assign({}, state, { users: undefined }))));
  if (x.status === 412) { cache = readRemote(); throw new GC.RuleError('Los datos cambiaron en otra ventana. Intente de nuevo.'); }
  if (x.status === 403) throw new GC.RuleError(apiError(x).message || GC.rules.DENIED, null, 'DENIED');
  if (x.status !== 204) throw noSave();
  version = Number(x.getResponseHeader(VERSION));
}
function firstState() {
  if (!GC.seed) return emptyState();
  if (!usesServer()) return GC.seed.build();
  seeding = true;
  try { return Object.assign(GC.seed.build(), { users: clone(staff) }); } finally { seeding = false; }
}

const emptyState = () => ({
  version: 5,
  seq: {},
  rooms: [], guests: [], reservations: [], stays: [], invoices: [], payments: [], users: [], audit: [],
  settings: GC.defaultSettings()
});

GC.repo = {
  emptyState,
  load() {
    if (usesServer() && !token()) { cache = emptyState(); return cache; }   // todavía no se ha ingresado
    if (usesServer()) loadStaff();
    cache = readStored(); if (!cache) this.reset(firstState()); return cache;
  },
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
  sessionStorage: sessionStore,
  localStorage: local,
  resetDemo() { return this.reset(firstState()); },
  /* ---------- Solo con servidor ---------- */
  isServer: usesServer,
  forget() { cache = emptyState(); staff = []; },
  // Devuelve { token, user }. El mensaje de error es el del servidor, que no revela si el usuario existe
  authenticate(username, password) {
    let x;
    try { x = request('POST', '/api/auth/login', JSON.stringify({ username, password })); } catch (e) { throw noSave(); }
    if (x.status !== 200) throw new GC.RuleError(apiError(x).message || noSave().message);
    return JSON.parse(x.responseText).data;
  },
  saveUser(body, id) { const u = call(id ? 'PUT' : 'POST', id ? `/api/users/${id}` : '/api/users', body); loadStaff(); return u; },
  setUserActive(id, activo) { const u = call('PATCH', `/api/users/${id}/active`, { activo }); loadStaff(); return u; }
};
})(typeof window !== 'undefined' ? window : globalThis);

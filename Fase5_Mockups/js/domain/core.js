/* Base de las reglas de negocio: errores, sesión, permisos y bitácora de auditoría. */
(function (root) {
'use strict';
const GC = root.GC;

class RuleError extends Error {
  constructor(message, field, code) { super(message); this.name = 'RuleError'; this.field = field || null; this.code = code || null; }
}
const assert = (cond, message, field) => { if (!cond) throw new RuleError(message, field); };
// Lanza el primer error de un mapa { campo: mensaje }
const throwFirst = errors => { const k = Object.keys(errors)[0]; if (k) throw new RuleError(errors[k], k); };
const required = (value, message, field) => { const v = String(value == null ? '' : value).trim(); assert(v.length >= 5, message, field); return v; };

const DENIED = 'Acceso denegado: su rol no tiene permiso para esta acción';

const auth = {
  session: null,
  load() { try { this.session = JSON.parse(GC.repo.sessionStorage.getItem(GC.config.SESSION_KEY)) || null; } catch (e) { this.session = null; } if (this.session && !this.user()) this.end(); },
  save() { const s = GC.repo.sessionStorage; if (this.session) s.setItem(GC.config.SESSION_KEY, JSON.stringify(this.session)); else s.removeItem(GC.config.SESSION_KEY); },
  // El rol se lee siempre de los datos, no de la sesión: cambiar la sesión guardada no concede permisos
  user(db) { const s = this.session; if (!s) return null; return (db || GC.repo.db).users.find(u => u.id === s.userId && u.activo !== false) || null; },
  role() { const u = this.user(); return u ? u.role : null; },
  can(perm) { const r = this.role(), p = GC.PERMISSIONS[perm]; return !!r && !!p && p.roles.includes(r); },
  require(perm) {
    if (this.can(perm)) return;
    if (this.user()) GC.repo.transaction(db => audit(db, 'Intento denegado', 'Permisos', (GC.PERMISSIONS[perm] || {}).label || perm));
    throw new RuleError(DENIED, null, 'DENIED');
  },
  login(username, password) {
    const name = String(username || '').trim().toLowerCase();
    const u = GC.repo.db.users.find(x => x.user === name && x.pass === password && x.activo !== false);
    assert(!!u, 'Usuario o clave incorrectos');
    this.session = { userId: u.id, at: Date.now() };
    this.save();
    GC.repo.transaction(db => audit(db, 'Inicio de sesión', 'Sesión', u.nombre));
    return u;
  },
  end(reason) {
    const u = this.session ? this.user() : null;
    if (u) GC.repo.transaction(db => audit(db, reason || 'Cierre de sesión', 'Sesión', u.nombre));
    this.session = null; this.save();
  }
};

function audit(db, accion, entidad, detalle) {
  const u = auth.user(db);
  db.audit.push({ id: GC.repo.nextId(db, 'audit'), fecha: GC.clock.now(), usuario: u ? u.user : 'sistema', accion, entidad, detalle: detalle || '' });
  if (db.audit.length > 500) db.audit.splice(0, db.audit.length - 500);
}

// Toda escritura pasa por aquí: verifica el permiso y ejecuta de forma atómica
const command = (perm, fn) => { auth.require(perm); return GC.repo.transaction(fn); };

const find = (db, coll, id, label) => { const x = db[coll].find(i => i.id === id); assert(!!x, `${label || 'El registro'} no existe`); return x; };

GC.RuleError = RuleError;
GC.auth = auth;
GC.rules = { assert, throwFirst, required, command, audit, find, DENIED };
})(typeof window !== 'undefined' ? window : globalThis);

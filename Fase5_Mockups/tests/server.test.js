'use strict';
// Modo servidor de la capa de datos, con una API simulada: token en las peticiones, 401 y sin claves.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers');

const FILES = ['core/util', 'config/config', 'config/permissions', 'data/repository', 'domain/core', 'domain/rooms', 'domain/guests',
  'domain/reservations', 'domain/folio', 'domain/billing', 'domain/stays', 'domain/metrics', 'domain/reports', 'domain/admin', 'data/seed'];
const ADMIN = { id: 1, user: 'admin', nombre: 'Admin', role: 'admin', activo: true };

function start() {
  const requests = [], api = { stored: null, version: 0, valid: 'token-vigente' };
  const reply = (x, status, body, headers) => { x.status = status; x.responseText = body === undefined ? '' : body; x.headers = headers || {}; };
  class FakeXHR {
    open(method, url) { this.method = method; this.url = url; this.sent = {}; }
    setRequestHeader(k, v) { this.sent[k] = v; }
    getResponseHeader(k) { return k in this.headers ? this.headers[k] : null; }
    send(body) {
      requests.push({ method: this.method, url: this.url, headers: this.sent, body });
      if (this.url === '/api/auth/login') {
        return JSON.parse(body).password === 'correcta'
          ? reply(this, 200, JSON.stringify({ data: { token: api.valid, user: ADMIN } }))
          : reply(this, 401, JSON.stringify({ error: { message: 'Usuario o clave incorrectos' } }));
      }
      if (this.sent.Authorization !== `Bearer ${api.valid}`) return reply(this, 401, '{}');
      if (this.url === '/api/users') return reply(this, 200, JSON.stringify({ data: [ADMIN] }));
      if (this.method === 'GET') return reply(this, api.stored ? 200 : 204, api.stored, { 'X-State-Version': String(api.version) });
      api.stored = body; api.version += 1;
      return reply(this, 204, '', { 'X-State-Version': String(api.version) });
    }
  }
  const store = new Map();
  const sessionStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const ctx = vm.createContext({ console, XMLHttpRequest: FakeXHR, location: { protocol: 'http:' }, sessionStorage });
  FILES.forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', `${f}.js`), 'utf8'), ctx, { filename: f }));
  ctx.GC.repo.load();
  return { GC: ctx.GC, requests, api, store };
}

test('servidor: antes de ingresar no hay datos ni usuarios, y no se puede entrar sin clave', () => {
  const { GC, requests } = start();
  assert.equal(GC.repo.isServer(), true);
  assert.equal(GC.repo.db.users.length, 0);
  assert.equal(GC.auth.user(), null);
  assert.ok(requests.every(r => r.method === 'GET'));
  assert.throws(() => GC.auth.start('admin'), /clave/);
  assert.throws(() => GC.auth.login('admin', 'mala'), /Usuario o clave incorrectos/);
  assert.equal(GC.auth.session, null);
});

test('servidor: el token va en cada petición y los usuarios no se guardan en el estado', () => {
  const { GC, requests, api, store } = start();
  requests.length = 0;
  GC.auth.login('admin', 'correcta');
  assert.equal(GC.auth.role(), 'admin');
  const after = requests.filter(r => r.url !== '/api/auth/login');
  assert.ok(after.length > 0 && after.every(r => r.headers.Authorization === 'Bearer token-vigente'));
  assert.ok(GC.repo.db.rooms.length > 0, 'se sembraron los datos de ejemplo');
  assert.ok(!('users' in JSON.parse(api.stored)));
  assert.ok(!api.stored.includes('correcta') && !JSON.stringify([...store]).includes('correcta'));
});

test('servidor: un 401 borra el token y avisa para volver al inicio de sesión', () => {
  const { GC, api, store } = start();
  GC.auth.login('admin', 'correcta');
  let notice = null;
  GC.repo.onUnauthorized = m => { notice = m; };
  api.valid = 'otro';   // el token deja de servir
  assert.throws(() => GC.repo.transaction(() => {}), e => e.code === 'UNAUTHORIZED');
  assert.match(notice, /sesión terminó/);
  assert.equal(store.size, 0);
  assert.equal(GC.repo.db.rooms.length, 0);
});

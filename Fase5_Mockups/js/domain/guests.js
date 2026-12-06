/* Huéspedes: documento único, consentimiento fechado, marca de extranjero y baja lógica. */
(function (root) {
'use strict';
const GC = root.GC;
const { plural, norm } = GC.util;
const { assert, throwFirst, command, audit, diff, change, find } = GC.rules;
const AUDITED = [['nombre', 'Nombres'], ['apellido', 'Apellidos'], ['nacionalidad', 'Nacionalidad'], ['telefono', 'Teléfono'], ['email', 'Correo'], ['extranjero', 'Extranjero'], ['consentimiento', 'Consentimiento', c => `Registrado el ${GC.util.fmtDate(c.fecha)}`]];

const fullName = g => g ? `${g.nombre} ${g.apellido}` : 'Huésped no encontrado';
const normDoc = v => String(v || '').trim().toUpperCase().replace(/\s+/g, '');

function validate(db, d, id) {
  const e = {};
  const nombre = String(d.nombre || '').trim(), apellido = String(d.apellido || '').trim();
  if (!nombre) e.nombre = 'Campo obligatorio';
  if (!apellido) e.apellido = 'Campo obligatorio';
  else if (`${nombre} ${apellido}`.length > 60) e.apellido = 'El nombre completo admite máximo 60 caracteres';
  if (!db.settings.tiposDocumento.includes(d.tipoDoc)) e.tipoDoc = 'Elija el tipo de documento';
  const doc = normDoc(d.documento);
  if (!doc) e.documento = 'Campo obligatorio';
  else if (d.tipoDoc === 'CC' && !/^\d{6,10}$/.test(doc)) e.documento = 'La cédula debe tener entre 6 y 10 dígitos';
  else if (d.tipoDoc !== 'CC' && !/^[A-Z0-9-]{5,20}$/.test(doc)) e.documento = 'Use entre 5 y 20 letras o números';
  else if (db.guests.some(g => g.id !== id && normDoc(g.documento) === doc)) e.documento = 'Ya existe un huésped con este documento';
  if (!String(d.nacionalidad || '').trim()) e.nacionalidad = 'Campo obligatorio';
  const tel = String(d.telefono || '').trim();
  if (!tel) e.telefono = 'Campo obligatorio';
  else if (d.extranjero ? !/^\+?\d{7,15}$/.test(tel) : !/^\d{10}$/.test(tel)) e.telefono = d.extranjero ? 'Use entre 7 y 15 dígitos (puede iniciar con +)' : 'Debe tener 10 dígitos';
  const mail = String(d.email || '').trim();
  if (!mail) e.email = 'Campo obligatorio';
  else if (mail.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) e.email = 'El correo electrónico no es válido';
  if (!id && db.settings.politicas.exigirConsentimiento && !d.consentimiento) e.consentimiento = 'Se requiere el consentimiento para registrar al huésped';
  return e;
}

function save(data, id) {
  return command(id ? 'guests.edit' : 'guests.create', db => {
    let g = id ? find(db, 'guests', id, 'El huésped') : null;
    assert(!g || g.activo !== false, 'El huésped está desactivado; reactívelo para editarlo');
    // El documento identifica al huésped: no cambia después del registro
    const d = g ? Object.assign({}, data, { documento: g.documento, tipoDoc: g.tipoDoc }) : data;
    throwFirst(validate(db, d, id));
    const prev = g && g.consentimiento;
    const fields = {
      nombre: d.nombre.trim(), apellido: d.apellido.trim(), tipoDoc: d.tipoDoc, documento: normDoc(d.documento),
      nacionalidad: d.nacionalidad.trim(), telefono: d.telefono.trim(), email: d.email.trim(), extranjero: !!d.extranjero,
      consentimiento: d.consentimiento ? (prev || { fecha: GC.clock.today() }) : null
    };
    const cambios = g ? diff(g, fields, AUDITED) : [];
    if (g) Object.assign(g, fields);
    else { g = Object.assign({ id: GC.repo.nextId(db, 'guest'), activo: true }, fields); db.guests.push(g); }
    audit(db, id ? 'Editar' : 'Crear', 'Huésped', `${fullName(g)} · ${g.tipoDoc} ${g.documento}`, cambios);
    return g;
  });
}

function dependencies(db, id) {
  const reservas = db.reservations.filter(x => x.huespedId === id);
  const stays = db.stays.filter(x => x.huespedId === id);
  return {
    vivas: reservas.filter(GC.reservations.isLive).length, reservas: reservas.length, estadias: stays.length,
    facturas: db.invoices.filter(i => i.huespedId === id).length
  };
}
function deleteBlockReason(db, id) {
  const d = dependencies(db, id), why = [];
  if (d.reservas) why.push(plural(d.reservas, 'reserva', 'reservas'));
  if (d.estadias) why.push(plural(d.estadias, 'estadía', 'estadías'));
  if (d.facturas) why.push(plural(d.facturas, 'factura', 'facturas'));
  return why.length ? `No se puede eliminar: tiene ${why.join(', ')}. Puede desactivarlo.` : null;
}
function deactivateBlockReason(db, id) {
  const n = dependencies(db, id).vivas;
  if (n) return `No se puede desactivar: tiene ${plural(n, 'reserva pendiente o en estadía', 'reservas pendientes o en estadía')}`;
  const debe = db.stays.filter(s => s.huespedId === id).some(s => GC.folio.of(db, s.id).saldo > 0);
  return debe ? 'No se puede desactivar: tiene saldo pendiente de pago' : null;
}
function remove(id) {
  return command('guests.deactivate', db => {
    const g = find(db, 'guests', id, 'El huésped'), why = deleteBlockReason(db, id);
    assert(!why, why);
    db.guests = db.guests.filter(x => x.id !== id);
    audit(db, 'Eliminar', 'Huésped', fullName(g));
  });
}
function setActive(id, active) {
  return command('guests.deactivate', db => {
    const g = find(db, 'guests', id, 'El huésped');
    if (!active) { const why = deactivateBlockReason(db, id); assert(!why, why); }
    g.activo = active;
    audit(db, active ? 'Reactivar' : 'Desactivar', 'Huésped', fullName(g), change('Activo', active ? 'No' : 'Sí', active ? 'Sí' : 'No'));
  });
}

const active = db => db.guests.filter(g => g.activo !== false);
// Búsqueda por nombre y por documento
const search = (db, q, includeInactive) => {
  const n = norm(q);
  return (includeInactive ? db.guests : active(db)).filter(g => !n || norm(fullName(g)).includes(n) || norm(g.documento).includes(n));
};
const name = (db, id) => { const g = db.guests.find(x => x.id === id); return g ? fullName(g) + (g.activo === false ? ' (desactivado)' : '') : 'Huésped no encontrado'; };

GC.guests = { fullName, name, validate, save, dependencies, deleteBlockReason, deactivateBlockReason, remove, setActive, active, search };
})(typeof window !== 'undefined' ? window : globalThis);

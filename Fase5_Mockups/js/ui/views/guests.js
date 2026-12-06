(function (root) {
'use strict';
const GC = root.GC, ui = GC.ui, G = GC.guests;
const { esc, fmtDate, plural } = GC.util;
const { btn, menu, badge, table, field, input, select, check, action } = ui;
ui.state.guestQuery = '';
ui.state.showInactiveGuests = false;

// Sugerencias: la colombiana primero y las demás en orden alfabético. El campo admite escribir cualquier otra.
const NACIONALIDADES = ['Colombiana'].concat(`Afgana, Albanesa, Alemana, Andorrana, Angoleña, Antiguana, Argelina, Argentina, Armenia, Australiana, Austriaca, Azerbaiyana, Bahameña, Bangladesí,
  Barbadense, Bareiní, Belga, Beliceña, Beninesa, Bielorrusa, Birmana, Boliviana, Bosnia, Botsuana, Brasileña, Británica, Bruneana, Búlgara, Burkinesa,
  Burundesa, Butanesa, Caboverdiana, Camboyana, Camerunesa, Canadiense, Catarí, Centroafricana, Chadiana, Checa, Chilena, China, Chipriota, Comorense,
  Congoleña, Costarricense, Croata, Cubana, Danesa, Dominicana, Dominiquesa, Ecuatoguineana, Ecuatoriana, Egipcia, Emiratí, Eritrea, Eslovaca, Eslovena,
  Española, Esrilanquesa, Estadounidense, Estonia, Esuatiní, Etíope, Filipina, Finlandesa, Fiyiana, Francesa, Gabonesa, Gambiana, Georgiana, Ghanesa,
  Granadina, Griega, Guatemalteca, Guineana, Guyanesa, Haitiana, Hondureña, Húngara, India, Indonesia, Iraní, Iraquí, Irlandesa, Islandesa, Israelí,
  Italiana, Jamaiquina, Japonesa, Jordana, Kazaja, Keniana, Kirguisa, Kiribatiana, Kosovar, Kuwaití, Laosiana, Lesotense, Letona, Libanesa, Liberiana,
  Libia, Liechtensteiniana, Lituana, Luxemburguesa, Macedonia, Malasia, Malauí, Maldiva, Maliense, Maltesa, Marfileña, Marroquí, Marshalesa, Mauriciana,
  Mauritana, Mexicana, Micronesia, Moldava, Monegasca, Mongola, Montenegrina, Mozambiqueña, Namibia, Nauruana, Neerlandesa, Neozelandesa, Nepalí,
  Nicaragüense, Nigeriana, Nigerina, Norcoreana, Noruega, Omaní, Pakistaní, Palauana, Palestina, Panameña, Papú, Paraguaya, Peruana, Polaca, Portuguesa,
  Puertorriqueña, Ruandesa, Rumana, Rusa, Salomonense, Salvadoreña, Samoana, Sancristobaleña, Sanmarinense, Santalucense, Santotomense, Sanvicentina,
  Saudí, Senegalesa, Serbia, Seychellense, Sierraleonesa, Singapurense, Siria, Somalí, Sudafricana, Sudanesa, Sueca, Suiza, Surcoreana, Surinamesa,
  Sursudanesa, Tailandesa, Taiwanesa, Tanzana, Tayika, Timorense, Togolesa, Tongana, Trinitense, Tunecina, Turca, Turcomana, Tuvaluana, Ucraniana,
  Ugandesa, Uruguaya, Uzbeka, Vanuatuense, Vaticana, Venezolana, Vietnamita, Yemení, Yibutiana, Zambiana, Zimbabuense`.split(',').map(n => n.trim()));

function guestForm(id) {
  const db = GC.repo.db, g = id ? db.guests.find(x => x.id === id) : null, s = db.settings;
  const body = `<div class="form-grid">
    ${field({ label: 'Nombres *', control: input('nombre', g && g.nombre, 'maxlength="60" autocomplete="off"') })}
    ${field({ label: 'Apellidos *', control: input('apellido', g && g.apellido, 'maxlength="60" autocomplete="off"') })}
    ${field({ label: 'Tipo de documento *', control: select('tipoDoc', s.tiposDocumento.map(t => [t, t]), g ? g.tipoDoc : s.tiposDocumento[0], g ? 'disabled' : '') })}
    ${field({ label: 'Número de documento *', control: input('documento', g && g.documento, `maxlength="20" autocomplete="off" ${g ? 'readonly' : ''}`) })}
    ${field({ label: 'Nacionalidad *', control: input('nacionalidad', g ? g.nacionalidad : 'Colombiana', 'list="nacList" maxlength="40"') + `<datalist id="nacList">${NACIONALIDADES.map(n => `<option value="${n}">`).join('')}</datalist>` })}
    ${field({ label: 'Teléfono *', control: input('telefono', g && g.telefono, 'type="tel" inputmode="tel" maxlength="16"') })}
    ${field({ label: 'Correo electrónico *', control: input('email', g && g.email, 'type="email" maxlength="80"'), span: true })}
    ${check({ name: 'extranjero', label: 'Es extranjero', checked: g && g.extranjero, span: true })}
    <div class="notice warn span2" id="migraNotice" hidden>${ui.ico('info', 16)}<span>${esc(s.textos.avisoExtranjero)}<br>${ui.pending()}</span></div>
    ${check({ name: 'consentimiento', label: 'Acepta el tratamiento de sus datos personales' + (!g && s.politicas.exigirConsentimiento ? ' *' : ''), checked: g && g.consentimiento, span: true, hint: `${s.textos.consentimiento}${g && g.consentimiento ? ` Registrado el ${fmtDate(g.consentimiento.fecha)}.` : ''}`, pending: true })}
  </div>`;
  const data = f => ({ nombre: f.nombre.value, apellido: f.apellido.value, tipoDoc: f.tipoDoc.value, documento: f.documento.value, nacionalidad: f.nacionalidad.value, telefono: f.telefono.value, email: f.email.value, extranjero: f.extranjero.checked, consentimiento: f.consentimiento.checked });
  ui.openModal({
    title: g ? 'Editar huésped' : 'Registrar huésped', body, wide: true,
    validate: f => G.validate(GC.repo.db, data(f), id),
    onOpen: f => {
      const sync = () => { ui.$('#migraNotice').hidden = !(s.politicas.avisoMigratorio && f.extranjero.checked); };
      f.extranjero.addEventListener('change', sync); sync();
    },
    onSave: f => ui.submit(() => G.save(data(f), id), x => `Huésped ${G.fullName(x)} ${id ? 'actualizado' : 'registrado'}`)
  });
}

const find = id => GC.repo.db.guests.find(x => x.id === id);
action('guest.new', 'guests.create', () => guestForm());
action('guest.edit', 'guests.edit', id => guestForm(id));
action('guest.reserve', 'reservations.manage', id => GC.ui.reservationForm({ huespedId: id }));
action('guest.deactivate', 'guests.deactivate', id => ui.confirmModal({ title: 'Desactivar huésped', message: `<b>${esc(G.fullName(find(id)))}</b> no se ofrecerá en nuevas reservas. Su historial y sus facturas se conservan.`, confirmLabel: 'Desactivar', danger: true, onConfirm: () => ui.submit(() => G.setActive(id, false), 'Huésped desactivado') }));
action('guest.activate', 'guests.deactivate', id => ui.attempt(() => G.setActive(id, true), 'Huésped reactivado'));
action('guest.delete', 'guests.deactivate', id => ui.confirmModal({ title: 'Eliminar huésped', message: `<b>${esc(G.fullName(find(id)))}</b> no tiene registros asociados. Se eliminará de forma definitiva.`, confirmLabel: 'Eliminar', danger: true, onConfirm: () => ui.submit(() => G.remove(id), 'Huésped eliminado') }));

function results() {
  const db = GC.repo.db, list = G.search(db, ui.state.guestQuery, ui.state.showInactiveGuests);
  const page = ui.paginate('guests', list);
  if (ui.isPhone()) return ui.m.guestResults(db, list, page);
  const rows = page.items.map(g => {
    const del = { act: 'guest.delete', id: g.id, label: 'Eliminar', icon: 'trash', danger: true, reason: G.deleteBlockReason(db, g.id) };
    const acts = g.activo === false
      ? btn({ act: 'guest.activate', id: g.id, label: 'Reactivar', icon: 'refresh' }) + ui.menu([del], `Más acciones de ${G.fullName(g)}`)
      : btn({ act: 'guest.edit', id: g.id, label: 'Editar', icon: 'edit' }) + menu([
        { act: 'guest.reserve', id: g.id, label: 'Nueva reserva', icon: 'calendar' },
        { act: 'guest.deactivate', id: g.id, label: 'Desactivar', icon: 'power', reason: G.deactivateBlockReason(db, g.id) }, del], `Más acciones de ${G.fullName(g)}`);
    return { cls: g.activo === false ? 'inactive' : '', cells: [
      `<strong>${esc(G.fullName(g))}</strong><div class="chips">${g.extranjero ? badge('Extranjero') : ''}${g.activo === false ? badge('Desactivado') : ''}</div>`,
      `${esc(g.tipoDoc)} ${esc(g.documento)}`, esc(g.nacionalidad), ui.isCompact() ? ui.contactLinks(g) : `${esc(g.telefono)}<div class="small">${esc(g.email)}</div>`,
      g.consentimiento ? fmtDate(g.consentimiento.fecha) : '<span class="small">Sin registro</span>', ui.rowActions(acts)] };
  });
  return `<p class="small" role="status">${plural(list.length, 'huésped encontrado', 'huéspedes encontrados')}</p>` +
    ui.table({ label: 'Huéspedes', cols: [{ h: 'Huésped' }, { h: 'Documento' }, { h: 'Nacionalidad', tab: false }, { h: 'Contacto' }, { h: 'Consentimiento' }, { h: '', actions: true }], rows, empty: ui.state.guestQuery ? 'Sin resultados para la búsqueda' : 'No hay huéspedes registrados' }) + page.nav;
}

function render() {
  if (ui.isPhone()) return ui.m.guests(results());
  return `<div class="view-head"><div class="searchbox">${ui.ico('search', 16)}<input id="guestSearch" type="search" aria-label="Buscar huésped por nombre o documento" placeholder="Nombre o documento" value="${esc(ui.state.guestQuery)}" autocomplete="off"></div>
    <div class="toolbar"><label class="inline-check"><input type="checkbox" data-state="showInactiveGuests"${ui.state.showInactiveGuests ? ' checked' : ''}> Ver desactivados</label>
    ${btn({ act: 'guest.new', label: 'Registrar huésped', icon: 'plus', variant: 'primary', size: 'md' })}</div></div><div id="guestResults">${results()}</div>`;
}
document.addEventListener('input', e => {
  if (e.target.id !== 'guestSearch') return;
  ui.state.guestQuery = e.target.value;
  ui.state.pages.guests = 1;
  ui.$('#guestResults').innerHTML = results();
});

ui.NACIONALIDADES = NACIONALIDADES;
ui.views.huespedes = { title: 'Huéspedes', section: 'Operación', icon: 'users', render };
})(window);

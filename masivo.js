// La ficha común: cambia a la vez lo que se haya elegido en una lista (pick.js). Lo que coincide sale con su valor; lo que
// no, «VARIOS». No se guarda nada hasta pulsar «Aplicar», y todo se deshace de una vez (st.batch).
import { openWriter } from './redactar.js';
import * as st from './store.js';
import * as td from './todo.js';
import * as c from './calendar.js';
import { jobsDb, kindList } from './jobs.js';
import { DESTS, SELL, METHODS, SCAL_LEVELS, VARIANT_STATES, VATS, DECISIONS, FITS, VS, EXPENSE_CATS, MATERIAL_CATS, MATERIAL_UNITS, JOB_STATES, SUPPLIER_STATES, SUPPLIER_PAY, SUPPLIER_EXTRA, OUTLET_STATES, OUTLET_DEALS, OUTLET_KINDS, OUTLET_EXTRA } from './types.js';
import { phases, usesPhases } from './phases.js';
import { sellOnWeb, sectionSelect, sectionName } from './shop.js';
import { nextDate } from './listas.js';
import { bulkProducts } from './products.js';
import * as ads from './anuncios.js';
import { pickAds, claudeAds, zipAds, publishNow } from './publicar.js';
import { LANGS } from './idiomas.js';
import { newDiscount, openPrices } from './rebajas.js';
import { closeWork } from './work.js';
import { initPick, onPick, picked, pickScope, clearPick } from './pick.js';
import { h, icon, inp, num, select, toast, openSheet, confirmSheet, sheets, nav, setKids } from './ui.js';

const MIX = Symbol('varios');
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const YESNO = [[true, 'Sí'], [false, 'No']];
const SCORE = [1, 2, 3, 4, 5].map((n) => [n, String(n)]);
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const uniq = (l) => [...new Set(l.filter(Boolean))];
const blank = (x) => x === null || x === undefined || x === '' || (Array.isArray(x) && !x.length);
const keyOf = (x) => (blank(x) ? '' : JSON.stringify(Array.isArray(x) ? [...x].sort() : x));

// ── Casillas ───────────────────────────────────────────────
// kind: text · long · num · date · one (botones, uno) · many (botones, varios) · tags (varios, escribiendo) · suggest · select · bool · sec
// get(x): lo que tiene · to(valor, x): el cambio · put(x, valor, ids): cuando no basta con un cambio
const F = (id, label, kind, o = {}) => ({ id, label, kind, get: (x) => x[id], to: (val) => ({ [id]: val }), ...o });
const T = (id, label, o) => F(id, label, 'text', o), L = (id, label, o) => F(id, label, 'long', o), N = (id, label, unit, o) => F(id, label, 'num', { unit, ...o }), D = (id, label, o) => F(id, label, 'date', o);
const One = (id, label, options, o) => F(id, label, 'one', { options, ...o }), Sel = (id, label, options, o) => F(id, label, 'select', { options, ...o }), Many = (id, label, options, o) => F(id, label, 'many', { options, ...o });
const Bool = (id, label, o) => F(id, label, 'bool', { get: (x) => !!x[id], ...o });
const Sug = (id, label, options, o) => F(id, label, 'suggest', { options, ...o });
const people = () => st.people().map((p) => [p.id, p.name, p.color]);
const team = () => st.people().length > 1;

// Una casilla de un tipo de obra o de producto, con la forma que tenga allí.
const YN = [['si', 'Sí'], ['no', 'No']];
function fromDef(d, get, to, options) {
  const k = { long: 'long', number: 'num', date: 'date', yesno: 'one', ynu: 'one', choice: d.options?.length <= 6 ? 'one' : 'select', multi: 'many', suggest: 'suggest' }[d.kind] || 'text';
  const o = d.kind === 'yesno' ? YN : d.kind === 'ynu' ? [...YN, ['unknown', 'Sin comprobar']] : k === 'select' ? [['', '—'], ...d.options.map((x) => [x, x])] : k === 'suggest' ? options() : (d.options || []).map((x) => (Array.isArray(x) ? x : [x, x]));
  return { id: 'f:' + d.id, label: d.label, kind: k, unit: d.unit, options: o, hint: d.hint, get, to };
}
// Las casillas que tienen todos por igual.
function shared(recs, list) {
  const same = (a, b) => a.label === b.label && a.kind === b.kind && JSON.stringify(a.options || 0) === JSON.stringify(b.options || 0);
  return recs.slice(1).reduce((l, x) => { const m = list(x); return l.filter((d) => m.some((e) => e.id === d.id && same(d, e))); }, list(recs[0]));
}
const sameOf = (recs, f) => { const l = uniq(recs.map(f)); return l.length === 1 && recs.every(f) ? l[0] : null; };

// ── Qué se puede cambiar de cada cosa ──────────────────────
const vWork = (v) => st.getWork(v.workId);
const comboVal = (key) => (v) => { if (!st.hasOpts(v)) return v[key]; const l = st.combosOf(v).map((x) => x[key]); return l.length && l.some((x) => keyOf(x) !== keyOf(l[0])) ? MIX : l[0]; };
const comboPut = (key) => (v, val) => { if (!st.hasOpts(v)) return st.updateVariant(v.id, { [key]: val }); const l = st.combosOf(v).map((x) => x.key); if (l.length) st.editCombo(v.id, l, { [key]: val }); };
const extras = (list, up) => list.filter((e) => !e.off).map(([k, label]) => ({ id: 'x:' + k, label, kind: 'text', get: (x) => x.extra?.[k], put: (x, val) => up(x.id, { extra: { ...(x.extra || {}), [k]: val } }) }));
const suppliers = () => uniq([...st.allSuppliers().map((x) => x.name), ...st.allSamples().map((x) => x.supplier), ...st.allExpenses().map((x) => x.supplier)]);
const seen = (list, key) => uniq(list.map((x) => x[key]));

const SCOPES = {
  w: { one: 'diseño', many: 'diseños', get: st.getWork, name: (w) => [w.code, st.workTitle(w)].filter(Boolean).join(' '), update: st.updateWork,
    del: ['Mover a la papelera', (id) => st.trashWork(id), 'En la papelera'],
    fields: (l) => {
      const tid = sameOf(l, (w) => w.type), type = tid && st.getType(tid), states = l.map((w) => st.getType(w.type)?.workStates || ['Idea']).reduce((a, b) => a.filter((x) => b.includes(x)));
      return [['', [
        T('name', 'Nombre', { must: true }),
        One('type', 'Tipo', st.types().map((t) => [t.id, `${t.icon || ''} ${t.short || t.name}`.trim()]), { must: true, hint: 'Al cambiarlo, cambia también la letra del código' }),
        states.length ? (states.length > 7 ? Sel : One)('state', 'Estado', states.map((x) => [x, x]), { must: true }) : null,
        One('dest', 'Destino', DESTS, { get: (w) => w.dest || '', must: true }),
        One('sell', 'Tienda o personal', SELL, { put: (w, val) => { if (val !== 'si') for (const v of st.variantsOf(w.id)) if (v.shop?.on) st.updateShop(v.id, { on: false }); st.updateWork(w.id, { sell: val }); } }),
        people().length ? Many('authors', 'Autor', people()) : null, people().length ? Many('owners', 'Encargado', people()) : null,
        T('date', 'Fecha de creación', { check: (x) => DATE_RE.test(x) || 'Escribe AAAA-MM-DD, AAAA-MM o solo AAAA', ph: 'AAAA-MM-DD, AAAA-MM o AAAA' }),
        F('themes', 'Temática', 'tags', { options: st.suggestions('themes') }), F('styles', 'Estilo', 'tags', { options: st.suggestions('styles') }),
        Sug('collection', 'Colección', st.suggestions('collection')), Many('tags', 'Etiquetas', (st.S.settings.tags || []).map((x) => [x, x])),
        T('next', 'Próximo paso'), D('nextAt', 'Para cuándo'),
        Bool('review', 'Revisar', { get: (w) => !!w.review?.on, to: (on, w) => ({ review: on ? { on: true, note: w.review?.note || '' } : null }) }),
        l.every(st.needsRights) ? Bool('rights', 'Derechos cedidos', { get: (w) => !!w.rights?.ceded, to: (on, w) => ({ rights: { ceded: on, date: on ? w.rights?.date || '' : '' } }) }) : null,
      ]],
      type ? [`Datos de ${type.name.toLowerCase()}`, shared(l, (w) => st.shownFields(type.workFields, w.fields).filter((d) => !d.hidden).map((d) => fromDef(d, (x) => x.fields?.[d.id], (val) => ({ fields: { [d.id]: val } }), () => st.suggestions('wf:' + d.id, tid)))), 'type'] : null,
      ['Descripciones y notas', [L('descInt', 'Interna'), L('descEs', 'Para la venta (castellano)'), L('descCa', 'Para la venta (catalán)'), L('descEn', 'Para la venta (inglés)'), L('notes', 'Notas')]]];
    },
    note: (l) => (sameOf(l, (w) => w.type) ? '' : 'Son de tipos distintos: solo salen las casillas que tienen todos. Si eliges los de un mismo tipo, salen también las suyas.'),
    ask: (l, ch) => { const on = ch.sell && ch.sell !== 'si' ? l.flatMap((w) => st.variantsOf(w.id)).filter((v) => v.shop?.on) : []; return on.length ? ['¿Quitarlos de la web?', `${on.length === 1 ? 'Hay 1 producto marcado' : `Hay ${on.length} productos marcados`} «Vender en la web» en estos diseños: se desmarca${on.length === 1 ? '' : 'n'} y conserva${on.length === 1 ? '' : 'n'} sus datos.${on.some((v) => v.shop.handle) ? ' Los que ya estén publicados en la tienda hay que quitarlos allí también.' : ''}`, 'Quitar de la web'] : null; },
    extra: (l) => {
      const vs = l.flatMap((w) => st.variantsOf(w.id)), by = new Map(), tid = sameOf(l, (w) => w.type);
      for (const v of vs) by.set(v.supportName, [...(by.get(v.supportName) || []), v.id]);
      return h('div', { class: 'btn-row bulkmore' }, vs.length ? [h('span', { class: 'lbl' }, 'Editar sus productos'), by.size > 1 ? h('button', { class: 'btn small', onclick: () => openBulk('v', vs.map((v) => v.id)) }, `Todos (${vs.length})`) : null,
        [...by].map(([name, ids]) => h('button', { class: 'btn small', onclick: () => openBulk('v', ids) }, `${name} (${ids.length})`))] : null,
        h('button', { class: 'btn small', onclick: () => openWriter(l.map((w) => w.id)) }, icon('edit'), 'Descripciones con Claude'),
        vs.length ? h('button', { class: 'btn small', onclick: () => pickAds(vs.map((v) => v.id)) }, icon('msg'), 'Preparar anuncios') : null,
        tid ? h('button', { class: 'btn small', onclick: () => bulkProducts({ typeId: tid, ids: l.map((w) => w.id) }) }, icon('plus'), 'Crear un producto en todos') : null);
    } },

  v: { one: 'producto', many: 'productos', get: (id) => { const v = st.getVariant(id); return v && vWork(v) ? v : null; }, name: (v) => `${v.code} ${st.workTitle(vWork(v))} · ${v.supportName}`, update: st.updateVariant,
    del: ['Eliminar', (id) => st.deleteVariant(id), 'Eliminados'],
    fields: (l) => {
      const tid = sameOf(l, (v) => vWork(v).type), type = tid && st.getType(tid), opts = l.some(st.hasOpts), ids = new Set(l.map((v) => v.id));
      const own = shared(l, (v) => st.fieldsOf(v).filter((d) => !d.left).map((d) => fromDef(d, (x) => st.valueOf(x, d.id), (val) => st.patchOf(d.id, val), () => (d.id === 'proveedor' ? uniq([...st.suggestions('vf:proveedor', vWork(v).type), ...suppliers()]) : st.suggestions(d.core ? d.id : 'vf:' + d.id, vWork(v).type, d.seed)))));
      return [['', [
        One('state', 'Estado', VARIANT_STATES, { must: true }),
        l.every((v) => usesPhases(vWork(v))) ? One('phase', 'Fase de la imagen', phases(true)) : null,
        T('label', 'Versión'), ...own]],
      ['Precio y venta', [
        N('price', st.S.settings.priceWithVat ? 'Precio (con IVA)' : 'Precio (sin IVA)', '€', { get: comboVal('price'), put: comboPut('price'), hint: opts ? 'En los que tienen variantes, se pone en todas sus variantes' : '' }),
        N('costMat', 'Coste por unidad', '€', { get: comboVal('costMat'), put: comboPut('costMat'), hint: 'Sin IVA' }),
        Bool('noDto', 'Fuera de los descuentos generales'), N('hours', 'Mano de obra', 'h'), One('vat', 'IVA', VATS, { must: true }),
        Many('channels', 'Dónde se vende', (st.S.settings.channels || []).map((x) => [x, x]))]],
      ['Tienda online', [
        Bool('on', 'Vender en la web', { get: (v) => !!v.shop?.on, put: (v, on) => sellOnWeb(v.id, on), hint: l.some((v) => vWork(v).sell !== 'si') ? 'Los diseños que no lo estén pasan a «Para la tienda»' : '' }),
        F('sec', 'Sección de la web', 'sec', { get: (v) => v.shop?.sec, put: (v, val) => st.updateShop(v.id, { sec: val }) }),
        Bool('limited', 'Edición limitada', { get: (v) => !!v.shop?.limited, put: (v, on) => st.updateShop(v.id, { limited: on }) })]],
      ['Existencias', [
        Bool('onDemand', 'Bajo demanda', { to: (on, v) => ({ onDemand: on, qty: on ? null : v.qty }), hint: 'Sin existencias: se produce al venderse' }),
        !opts && l.every((v) => !v.onDemand) ? N('qty', 'Cantidad de cada uno', 'ud.', { min: 0, hint: 'Queda apuntado como recuento en el historial' }) : null,
        Sug('location', 'Ubicación', st.suggestions('location'))]],
      ['Más opciones', [
        type ? One('support', 'Tipo de producto', (type.supports || []).filter((x) => !x.hidden).map((x) => [x.code, x.name]), { must: true }) : null,
        Sel('method', 'Método de producción', Object.entries(METHODS).map(([id, m]) => Object.assign([id, m.name], { off: m.off })), { to: (val) => ({ method: val, scal: null }), must: true }),
        Sel('scal', 'Escalabilidad', [['', 'Automática'], ...SCAL_LEVELS], { get: (v) => v.scal || '', to: (val) => ({ scal: val || null }), must: true }),
        ...[['fotos', 'Fotos listas'], ['ficha', 'Ficha técnica lista'], ['gpsr', 'Datos GPSR listos']].map(([k, t]) => Bool('r:' + k, t, { get: (v) => !!v.ready?.[k], to: (on, v) => ({ ready: { ...(v.ready || {}), [k]: on } }) }))]]];
    },
    extra: (l) => h('div', { class: 'btn-row bulkmore' }, h('button', { class: 'btn small', onclick: () => openPrices(l.map((v) => v.id)) }, 'Subir, bajar o calcular precios'), h('button', { class: 'btn small', onclick: () => newDiscount({ to: 'items', vids: l.map((v) => v.id) }) }, 'Ponerles un descuento'), h('button', { class: 'btn small', onclick: () => pickAds(l.map((v) => v.id)) }, 'Preparar anuncios')),
    note: (l) => (sameOf(l, (v) => vWork(v).type + v.support) ? '' : 'Son productos distintos: solo salen las casillas que tienen todos.') },

  // Las variantes de un producto: «producto~combinación».
  c: { one: 'variante', many: 'variantes', fem: true, name: (x) => x.label, update: (id, patch) => { const [v, k] = id.split('~'); st.editCombo(v, [k], patch); },
    get: (id) => { const [vid, k] = id.split('~'), v = st.getVariant(vid), x = v && st.comboOf(v, k); return x ? { ...x, id } : null; },
    fields: () => [['', [N('price', st.S.settings.priceWithVat ? 'Precio (con IVA)' : 'Precio (sin IVA)', '€'), N('costMat', 'Coste sin IVA', '€'), Bool('off', 'Se hace', { get: (x) => !x.off, to: (on) => ({ off: !on }) })]]] },

  m: { one: 'material', many: 'materiales', get: st.getMaterial, name: (m) => m.name || 'Sin nombre', update: (id, p) => st.materialsDb.update(id, p), del: ['Eliminar', (id) => st.deleteMaterial(id), 'Eliminados'],
    fields: () => [['', [One('cat', 'Clase', MATERIAL_CATS), Sel('unit', 'Se mide en', MATERIAL_UNITS, { must: true }), N('min', 'Avisar cuando quede', '', { min: 0 }), Sug('place', 'Dónde se guarda', st.allPlaces()), N('price', 'Precio por unidad', '€', { min: 0 }), Sug('supplier', 'Proveedor', suppliers()), T('url', 'Enlace para volver a comprarlo'), L('notes', 'Notas')]]] },

  p: { one: 'proveedor', many: 'proveedores', get: st.getSupplier, name: (x) => x.name || 'Sin nombre', update: st.updateSupplier, del: ['Eliminar', (id) => st.deleteSupplier(id), 'Eliminados'],
    fields: () => [['', [F('makes', 'Qué hace', 'tags', { options: st.wordItems('makes').map((x) => x.label) }), One('state', 'Situación', SUPPLIER_STATES), One('score', 'Valoración', SCORE, { to: (val) => ({ score: val === '' ? null : val }) }), L('notes', 'Notas')]],
      ['Precios, plazo y pedidos', [Bool('vatIn', 'Sus precios llevan IVA', { get: (x) => x.vatIn !== false }), N('ship', 'Envío', '€', { min: 0 }), N('freeFrom', 'Envío gratis desde', '€', { min: 0 }), T('minOrder', 'Pedido mínimo'), N('daysMin', 'Tarda, como poco', 'días', { min: 0, int: true }), N('daysMax', 'Como mucho', 'días', { min: 0, int: true }),
        Many('pay', 'Formas de pago', SUPPLIER_PAY), L('files', 'Cómo quiere los archivos'), T('customerNo', 'N.º de cliente'), T('discount', 'Descuentos'), T('returns', 'Cambios y devoluciones')]],
      ['Contacto y empresa', [T('web', 'Web'), T('email', 'Correo'), T('phone', 'Teléfono'), T('person', 'Persona de contacto'), T('address', 'Dirección'), T('legal', 'Razón social'), T('nif', 'NIF o CIF'), T('hours', 'Horario'), T('social', 'Redes sociales'), ...extras(SUPPLIER_EXTRA, st.updateSupplier)]]] },

  s: { one: 'venta', many: 'ventas', fem: true, get: st.getSale, name: (x) => [x.date, x.code, x.name || st.workTitle(st.getWork(x.workId) || {})].filter(Boolean).join(' · '), update: st.updateSale, del: ['Eliminar o devueltas', (id) => st.deleteSale(id), 'Eliminadas'],
    fields: (l) => [['', [
      D('date', 'Fecha', { must: true }), One('channel', 'Dónde', uniq([...(st.S.settings.channels || []), ...l.map((x) => x.channel)]).map((x) => [x, x]), { to: (val) => ({ channel: val, ...(val === st.outletChannel() ? {} : { outletId: null }) }) }),
      l.every((x) => x.channel === st.outletChannel()) && st.allOutlets().length ? Sel('outletId', 'En qué tienda', [['', 'Sin decir cuál'], ...st.allOutlets().map((o) => [o.id, o.name || 'Sin nombre'])], { to: (val) => ({ outletId: val || null }), must: true }) : null,
      N('units', 'Unidades', 'ud.', { min: 1, int: true, must: true }), N('amount', 'Cobrado en total (con IVA)', '€', { hint: 'En cada venta' }), One('vat', 'IVA', VATS, { must: true })]],
    ['Coste y cobro', [N('fee', 'Comisión', '€'), N('ship', 'Envío a vuestro cargo', '€'), N('cost', 'Material o producción', '€'), Bool('costIn', 'Contar ese coste como gasto'),
      Bool('owed', 'Falta cobrarla', { to: (on, x) => (on ? { owed: true, paidAt: '' } : { owed: false, paidAt: x.paidAt || st.ymd(), ...(x.paidTo || !team() ? {} : { paidTo: st.COMMON }) }) }), D('dueAt', 'Cuándo se espera'), D('paidAt', 'Cobrada el'), team() ? One('paidTo', 'Quién ha recibido el dinero', st.payers()) : null, T('order', 'N.º de pedido'), L('notes', 'Notas')]]] },

  g: { one: 'gasto', many: 'gastos', get: st.getExpense, name: (x) => [x.date, x.concept || x.supplier].filter(Boolean).join(' · '), update: st.updateExpense, del: ['Eliminar', (id) => st.deleteExpense(id), 'Eliminados'],
    fields: () => [['', [Sug('concept', 'Concepto', seen(st.allExpenses(), 'concept')), One('cat', 'Categoría', EXPENSE_CATS.filter((x) => x[0] !== 'muestras')), Sug('supplier', 'Proveedor', suppliers()), D('date', 'Fecha', { must: true }), N('amount', 'Importe (con IVA)', '€', { hint: 'En cada gasto' }),
      One('vat', 'IVA', [['', 'Sin indicar'], ...VATS], { get: (x) => x.vat ?? '', to: (val) => ({ vat: val === '' ? null : val }), must: true }), Bool('owed', 'Falta pagarlo', { to: (on, x) => (on ? { owed: true, paidAt: '' } : { owed: false, paidAt: x.paidAt || st.ymd() }) }), D('payAt', 'Hay que pagarlo antes del'), team() ? One('paidBy', 'Quién lo ha pagado', st.payers()) : null, L('notes', 'Notas')]]] },

  u: { one: 'muestra', many: 'muestras', fem: true, get: st.getSample, name: (x) => [st.getVariant(x.variantId)?.code || st.getWork(x.workId)?.code, x.supplier, x.color].filter(Boolean).join(' · '), update: st.updateSample, del: ['Eliminar', (id) => st.deleteSample(id), 'Eliminadas'],
    fields: () => [['', [D('ordered', 'Fecha de pedido'), D('received', 'Fecha de recepción'), D('eta', 'Llegada prevista'), Sug('supplier', 'Proveedor', suppliers()), Sug('prod', 'Producción', uniq([...st.suggestions('vf:produccion'), ...seen(st.allSamples(), 'prod')])), T('garment', 'Prenda'), T('color', 'Color'), T('size', 'Talla o tamaño'), N('cost', 'Coste con envío', '€', { hint: 'De cada muestra' }), team() ? One('paidBy', 'Quién la ha pagado', st.payers()) : null]],
      ['Cómo ha salido', [...[['print', 'Resultado al recibir'], ['wash5', 'Tras 5 lavados'], ['wash10', 'Tras 10 lavados']].map(([k, t]) => One(k, t, SCORE, { to: (val) => ({ [k]: val === '' ? null : val }) })), One('fit', 'Tallaje', FITS), One('vsRef', 'Frente a la serigrafía original', VS), One('decision', 'Decisión', DECISIONS), L('notes', 'Notas')]]] },

  a: { one: 'anuncio', many: 'anuncios', get: ads.getPost, name: (p) => `${ads.siteName(p.site)}: ${ads.postName(p)}`, update: (id, p) => ads.postsDb.update(id, p), del: ['Eliminar', (id) => ads.postsDb.remove(id), 'Eliminados'],
    fields: (l) => [['', [l.every((p) => p.state === 'borrador') ? D('when', 'Publicar el día', { hint: 'Sale en el Calendario y en Hoy' }) : null, l.every((p) => p.state === 'borrador') ? One('lang', 'Idioma', LANGS, { must: true, to: (val) => ({ lang: val, title: null, text: null }), hint: 'Al cambiarlo se vuelve a proponer el texto' }) : null,
      One('fit', 'Fotos', [['borde', 'Enteras, con borde'], ['corta', 'Recortadas']], { get: (p) => p.fit || 'borde', must: true, hint: 'Solo donde las fotos llevan una forma fija' }), N('price', 'Otro precio', '€', { min: 0, hint: 'Vacío: el de la ficha' }), L('notes', 'Notas')]]],
    extra: (l) => { const draft = l.filter((p) => p.state === 'borrador' && ads.productOf(p)), pub = l.filter((p) => p.state === 'publicado');
      const all = (list, f, msg) => () => { const undo = st.batch(() => list.forEach(f)); clearPick(); nav.rerender(); toast(msg, { action: 'Deshacer', ms: 9000, onAction: () => { undo(); nav.rerender(); } }); };
      return h('div', { class: 'btn-row bulkmore' }, h('button', { class: 'btn small', onclick: () => zipAds(l.filter(ads.productOf)) }, icon('download'), 'Textos y fotos en un ZIP'), draft.length ? h('button', { class: 'btn small', onclick: () => claudeAds(draft.map((p) => p.id)) }, icon('edit'), 'Escribirlos con Claude') : null,
        draft.length ? h('button', { class: 'btn small', onclick: all(draft, (p) => publishNow(p.id), 'Apuntados como publicados hoy') }, 'Ya están publicados') : null, pub.length ? h('button', { class: 'btn small', onclick: all(pub, (p) => ads.retire(p.id), 'Apuntados como retirados') }, 'Ya no están publicados') : null, pub.length ? h('button', { class: 'btn small', onclick: all(pub, (p) => ads.seen(p.id), 'Repasados') }, 'Siguen puestos') : null); } },

  t: { one: 'tienda', many: 'tiendas', fem: true, get: st.getOutlet, name: (o) => o.name || 'Sin nombre', update: st.updateOutlet, del: ['Eliminar', (id) => st.deleteOutlet(id), 'Eliminadas'],
    fields: () => [['', [One('state', 'Situación', OUTLET_STATES), One('kind', 'Clase de tienda', OUTLET_KINDS), T('next', 'Próximo paso'), D('nextAt', 'Cuándo'), Sug('city', 'Población', seen(st.allOutlets(), 'city')), L('notes', 'Notas')]],
      ['El trato', [One('deal', 'Cómo trabajamos', OUTLET_DEALS, { must: true }), N('pct', 'Comisión o descuento', '%', { min: 0 }), N('rent', 'Alquiler del espacio', '€/mes', { min: 0 }), N('payDays', 'Pagan a los', 'días', { min: 0, int: true }), T('minOrder', 'Pedido mínimo'), D('since', 'Desde'), D('until', 'Hasta'), L('terms', 'Condiciones'), L('delivery', 'Entregas')]],
      ['Contacto y empresa', [T('address', 'Dirección'), T('hours', 'Horario'), T('person', 'Persona de contacto'), T('phone', 'Teléfono'), T('email', 'Correo'), T('web', 'Web'), T('social', 'Redes sociales'), T('legal', 'Razón social'), T('nif', 'NIF o CIF'), ...extras(OUTLET_EXTRA, st.updateOutlet)]]] },

  j: { one: 'encargo', many: 'encargos', get: (id) => jobsDb.get(id), name: (j) => j.title || j.client || 'Encargo', update: (id, p) => jobsDb.update(id, p), del: ['Eliminar', (id) => jobsDb.remove(id), 'Eliminados'],
    fields: (l) => [['', [l.every((j) => !j.saleId) ? One('state', 'Cómo va', JOB_STATES.filter((x) => x[0] !== 'entregado'), { must: true }) : null, D('due', 'Lo quieren para el'), Sug('client', 'Para quién', seen(l, 'client')), N('price', 'Precio (con IVA)', '€'), N('got', 'Señal ya cobrada', '€'), team() ? One('gotTo', 'Quién tiene la señal', st.payers()) : null, Sel('kind', 'Tipo de producto', [['', 'Sin decir'], ...kindList()], { to: (val) => ({ kind: val, days: null }), must: true }), T('contact', 'Teléfono, correo o Instagram'), L('notes', 'Notas')]]] },

  l: { one: 'elemento', many: 'elementos', get: td.getItem, name: (x) => x.text, update: (id, p) => td.itemsDb.update(id, p), del: ['Eliminar', (id) => td.getItem(id) && td.removeItem(id), 'Eliminados'],
    fields: () => [['', [
      Bool('done', 'Hecho', { put: (x, on) => { if (!!x.done !== on) td.setItemDone(x.id, on, nextDate); } }), Bool('star', 'Importante', { put: (x, on) => td.setStar(x.id, on) }),
      Sel('sec', 'Apartado', td.allSecs().map((x) => [x.id, x.name || 'Sin nombre']), { get: td.secOf, must: true, hint: 'Se mueven con todo lo que llevan dentro', put: (x, val, ids) => { if (!td.pathOf(x).some((p) => ids.has(p.id))) td.placeItem(x.id, { sec: val }); } }),
      D('date', 'Fecha', { hint: 'Con fecha sale en el Calendario', to: (val, x) => ({ date: val, rule: val && x.rule ? c.ruleFor(c.repeatOf(x.rule, x.date), val) : '' }) }),
      team() ? Many('who', 'Quién lo hace', people()) : null, L('notes', 'Notas')]]] },
};

const all = (sc) => (sc.fem ? 'TODAS' : 'TODOS');
const theMany = (sc) => `${sc.fem ? 'las' : 'los'} ${sc.many}`;
const chosen = (sc) => (sc.fem ? 'seleccionadas' : 'seleccionados');

// ── La ficha común ─────────────────────────────────────────
export function openBulk(scope, given = null) {
  const sc = SCOPES[scope], staged = new Map();   // casilla → { val } o, en las de varios valores, { add, del }
  const ids = () => given || picked(), recs = () => ids().map(sc.get).filter(Boolean);
  if (!recs().length) return;
  if (scope === 'w') closeWork();
  let defs = [], hidden = '', done = false;
  const go = h('button', { class: 'btn block primary' }), foot = h('div', { class: 'bulkfoot' }, go);
  const paintGo = () => { const n = staged.size, l = recs().length; foot.hidden = !n; go.textContent = `Aplicar ${plural(n, 'cambio', 'cambios')} a ${l === 1 ? `${sc.fem ? 'la' : 'el'} ${sc.one}` : `${sc.fem ? 'las' : 'los'} ${l} ${sc.many}`}`; };
  const stage = (d, v) => { if (v === null) staged.delete(d.id); else staged.set(d.id, v); paintGo(); if (d.id === 'type') s.refresh(); };

  // Lo que hay ahora: un valor o MIX, y cuántos tienen cada uno.
  const look = (d, l) => {
    const m = new Map();
    for (const x of l) { const val = d.get(x), k = val === MIX ? 'MIX' : keyOf(val); if (!m.has(k)) m.set(k, { val, n: 0 }); m.get(k).n++; }
    const mix = m.size > 1 || m.has('MIX');
    return { mix, val: mix ? MIX : [...m.values()][0].val, all: [...m.values()].sort((a, b) => b.n - a.n) };
  };
  const say = (d, val) => {
    if (val === MIX) return 'distinto en cada variante';
    if (blank(val)) return 'vacío';
    if (d.kind === 'bool') return val ? 'sí' : 'no';
    if (d.kind === 'sec') return sectionName(val);
    if (d.kind === 'num') return `${st.fmtNum(val)}${d.unit ? ' ' + d.unit : ''}`;
    if (d.kind === 'date') return new Date(val + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
    const n = (x) => (d.options || []).find((o) => Array.isArray(o) && o[0] === x)?.[1] || String(x);
    return [].concat(val).map(n).join(', ').slice(0, 40);
  };

  function control(d, l) {
    const el = h('div', { class: 'field', 'data-f': d.id });
    const draw = (keep = null) => {
      const now = look(d, l), on = staged.get(d.id), multi = d.kind === 'many' || d.kind === 'tags';
      const back = on ? h('button', { class: 'linkbtn', onclick: () => { stage(d, null); draw(); } }, 'Dejar como estaba') : null;
      const head = h('div', { class: 'axhead' }, h('span', { class: 'lbl' }, d.label, !on && now.mix ? h('b', { class: 'mix' }, 'VARIOS') : null, on ? h('b', { class: 'mix set' }, 'Cambia') : null), back);
      const put = (val, redraw = true) => { stage(d, val === MIX || (!now.mix && keyOf(val) === keyOf(now.val)) ? null : { val }); draw(redraw ? null : body); };
      const cur = on && !multi ? on.val : now.val, plain = cur === MIX ? '' : cur ?? '';
      let body = keep;
      if (!body) {
        const typed = (i, read) => { i.addEventListener('input', () => { if (foot.hidden) { foot.hidden = false; go.textContent = 'Aplicar'; } }); i.addEventListener('change', () => { const raw = i.value.trim(); if (!raw && now.mix && (!on || !blank(on.val))) { stage(d, null); return draw(body); } const val = read(raw); if (val === undefined) { draw(); return; } put(val, false); }); return i; };
        const ph = now.mix ? 'VARIOS' : d.ph || '';
        const text = (raw) => { const e = raw && d.check ? d.check(raw) : true; if (e !== true) { toast(e); return undefined; } if (!raw && d.must) return undefined; return raw; };
        if (d.kind === 'text') body = typed(inp({ value: plain, placeholder: ph, 'aria-label': d.label, autocomplete: 'off' }), text);
        else if (d.kind === 'long') body = typed(h('textarea', { class: 'inp', placeholder: ph, 'aria-label': d.label }, plain), text);
        else if (d.kind === 'date') body = typed(inp({ type: 'date', value: plain, 'aria-label': d.label }), text);
        else if (d.kind === 'suggest') { const id = 'bulk-' + d.id; body = h('div', {}, typed(inp({ value: plain, placeholder: ph, list: id, 'aria-label': d.label, autocomplete: 'off' }), text), h('datalist', { id }, d.options.map((o) => h('option', { value: o })))); }
        else if (d.kind === 'num') body = h('div', { class: 'inline' }, typed(inp({ inputmode: 'decimal', value: plain === '' ? '' : String(plain).replace('.', ','), placeholder: ph, 'aria-label': d.label, autocomplete: 'off' }), (raw) => {
          if (!raw) return d.must ? undefined : null;
          const n = num(raw); if (n === null || isNaN(n) || (d.min !== undefined && n < d.min)) { toast('Escribe un número'); return undefined; }
          return d.int ? Math.round(n) : n;
        }), d.unit ? h('span', { class: 'unit' }, d.unit) : null);
        else if (d.kind === 'select') body = select([...(cur === MIX ? [['\u0000', 'VARIOS']] : []), ...d.options, ...(cur !== MIX && !d.options.some((o) => String(o[0]) === String(plain)) ? [[plain, String(plain) || '—']] : [])], cur === MIX ? '\u0000' : plain, { 'aria-label': d.label, onchange: (e) => { if (e.target.value !== '\u0000') put(e.target.value); } });
        else if (d.kind === 'sec') { body = sectionSelect(cur === MIX ? '' : plain, (x) => put(x)); body.setAttribute('aria-label', d.label); if (cur === MIX) body.options[0].textContent = 'VARIOS'; }
        else if (d.kind === 'one' || d.kind === 'bool') {
          const opts = d.kind === 'bool' ? YESNO : d.options.filter((o) => !o.off || now.all.some((a) => a.val === o[0]));
          body = h('div', { class: 'chipset' }, cur === MIX ? h('span', { class: 'chip mixed' }, 'VARIOS') : null, opts.map(([k, t]) => { const yes = cur !== MIX && (cur ?? '') === k; return h('button', { class: 'chip' + (yes ? ' on' : ''), 'aria-pressed': String(yes), onclick: () => { if (yes) { if (on) { stage(d, null); draw(); } else if (!d.must && d.kind !== 'bool') put(''); } else put(k); } }, t); }));
        } else {
          // Varios valores: lo tienen todos, algunos o ninguno. Al tocar uno que tienen algunos, se pone en todos.
          const has = (k) => l.filter((x) => (d.get(x) || []).includes(k)).length, set = on || { add: [], del: [] };
          const flip = (k, n) => {
            const add = set.add.filter((x) => x !== k), del = set.del.filter((x) => x !== k), is = set.add.includes(k) ? 'add' : set.del.includes(k) ? 'del' : '';
            if (!is) (n === l.length ? del : add).push(k); else if (is === 'add' && n) del.push(k);
            stage(d, add.length || del.length ? { add, del } : null); draw();
          };
          const known = d.kind === 'many' ? d.options.filter((o) => !o.off || has(o[0])).map((o) => [o[0], o[1]]) : uniq([...l.flatMap((x) => d.get(x) || []), ...set.add]).map((x) => [x, x]);
          const chip = ([k, t]) => { const n = has(k), a = set.add.includes(k), r = set.del.includes(k), some = n && n < l.length && !a && !r; return h('button', { class: 'chip' + (a || (n === l.length && !r) ? ' on' : some ? ' mixed' : r ? ' off' : ''), 'aria-pressed': a || (n === l.length && !r) ? 'true' : some ? 'mixed' : 'false', onclick: () => flip(k, n) }, t, some ? h('small', {}, `${n} de ${l.length}`) : r ? h('small', {}, 'se quita') : null); };
          let more = null;
          if (d.kind === 'tags') {
            const i = inp({ class: 'inp optnew', placeholder: 'Añadir a todos…', list: 'bulk-' + d.id, 'aria-label': `Añadir ${d.label.toLowerCase()}`, enterkeyhint: 'done', autocomplete: 'off' });
            const add = () => { const v = i.value.split(',').map((x) => x.trim()).filter(Boolean).map((x) => [...known.map((o) => o[0]), ...d.options].find((o) => st.norm(o) === st.norm(x)) || x); i.value = ''; if (!v.length) return; stage(d, { add: uniq([...set.add, ...v]), del: set.del.filter((x) => !v.includes(x)) }); draw(); };
            i.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); el.querySelector('input')?.focus(); } });
            i.addEventListener('change', add);
            more = [i, h('datalist', { id: 'bulk-' + d.id }, d.options.map((o) => h('option', { value: o })))];
          }
          body = h('div', { class: 'chipset' }, known.map(chip), more);
        }
      }
      const typable = ['text', 'long', 'date', 'suggest', 'num'].includes(d.kind);
      const sub = [!on && now.mix && !multi ? now.all.slice(0, 4).map((a) => `${say(d, a.val)} (${a.n})`).join(', ') + (now.all.length > 4 ? '…' : '') : '', d.hint].filter(Boolean).join('. ');
      const empty = typable && now.mix && !on && !d.must ? h('button', { class: 'linkbtn', onclick: () => { stage(d, { val: d.kind === 'num' ? null : '' }); draw(); } }, `Vaciar en ${sc.fem ? 'todas' : 'todos'}`) : null;
      if (on && !multi && blank(on.val) && typable) { const i = body.matches('input,textarea') ? body : body.querySelector('input'); i.placeholder = 'Quedará vacío'; }
      el.classList.toggle('staged', !!on);
      // Mientras se escribe, la casilla no se toca: solo lo de alrededor.
      if (keep) { el.querySelectorAll(':scope > :not([data-keep])').forEach((x) => x.remove()); el.prepend(head); if (sub) el.append(h('small', { class: 'hint' }, sub)); } else { body.dataset.keep = '1'; setKids(el, head, body, sub || empty ? h('small', { class: 'hint' }, sub, sub && empty ? ' ' : '', empty) : null); }
    };
    draw();
    return el;
  }

  const s = openSheet('', (sh) => {
    const l = recs();
    if (!l.length) { setTimeout(() => close(), 0); return []; }
    const type = staged.get('type'), secs = sc.fields(l).filter(Boolean).map(([t, f, key]) => [t, f.filter(Boolean), key]).filter(([, f, key]) => f.length && !(key === 'type' && type));
    defs = secs.flatMap((x) => x[1]);
    for (const k of [...staged.keys()]) if (!defs.some((d) => d.id === k)) staged.delete(k);
    sh.title.textContent = plural(l.length, sc.one, sc.many);
    paintGo();
    const names = l.map(sc.name), note = sc.note?.(l);
    return [
      h('div', { class: 'note-box bulknote' }, l.length === 1 ? `Los cambios se aplicarán a ${sc.fem ? 'la' : 'el'} ${sc.one} seleccionad${sc.fem ? 'a' : 'o'}.` : ['Los cambios se aplicarán a ', h('b', {}, all(sc)), ` ${theMany(sc)} ${chosen(sc)} (${l.length}).`]),
      h('details', { class: 'hint bulknames', open: hidden === 'names' }, h('summary', {}, names.slice(0, 3).join(', ') + (names.length > 3 ? ` y ${names.length - 3} más` : '')), h('ul', {}, names.map((n) => h('li', {}, n)))),
      note ? h('p', { class: 'hint' }, note) : null,
      sc.extra?.(l),
      secs.map(([t, f]) => (t ? h('details', { class: 'sec', open: f.some((d) => staged.has(d.id)) || shutSecs[scope + t] === false, ontoggle: (e) => { shutSecs[scope + t] = !e.target.open; } }, h('summary', {}, icon('chevron'), t), h('div', { class: 'sec-body' }, f.map((d) => control(d, l)))) : f.map((d) => control(d, l)))),
      sc.del ? h('div', { class: 'btn-row', style: 'margin:16px 0' }, h('button', { class: 'btn small danger', onclick: wipe }, icon('trash'), `${sc.del[0]} (${l.length})`)) : null,
      foot,
    ];
  }, { live: true, side: !sheets.some((x) => !x.side), cls: 'bulksheet', sig: () => JSON.stringify([ids(), recs()]), onClose: () => off() });
  s.bulk = true;
  const off = given ? () => {} : onPick(() => { if (done) return; if (pickScope() !== scope || !picked().length) close(); else s.auto(); });

  // Con cambios sin aplicar, pregunta antes de cerrar.
  const shut = s.close, close = (pop) => { done = true; shut(pop); };
  let asking = false;
  s.close = async (pop) => {
    if (!staged.size) return close(pop);
    if (asking) return;
    asking = true;
    const yes = await confirmSheet('¿Salir sin aplicar los cambios?', `Hay ${plural(staged.size, 'cambio', 'cambios')} sin aplicar. Si sales, se quedan como estaban.`, { ok: 'Salir sin aplicar' });
    asking = false;
    if (yes) close();
  };

  function finish(msg, undo) {
    close();
    clearPick();
    nav.rerender?.();
    toast(msg, { ms: 12000, action: 'Deshacer', onAction: () => { undo(); toast('Deshecho'); } });
  }
  async function wipe() {
    const l = recs(), n = plural(l.length, sc.one, sc.many);
    if (!(await confirmSheet(`¿${sc.del[0].replace(' o devueltas', '')} ${n}?`, scope === 'w' ? 'Dejan de verse, pero se pueden recuperar desde Ajustes › Papelera.' : `Se eliminan ${n}. Justo después se puede deshacer.`, { ok: sc.del[0], danger: true }))) return;
    const undo = st.batch(() => l.forEach((x) => sc.del[1](x.id)));
    finish(`${sc.del[2]}: ${n}`, undo);
  }
  go.onclick = async () => {
    document.activeElement?.blur?.();
    const l = recs(), set = new Set(l.map((x) => x.id)), ch = Object.fromEntries([...staged].map(([k, v]) => [k, v.val]));
    const q = sc.ask?.(l, ch);
    if (q && !(await confirmSheet(q[0], q[1], { ok: q[2] }))) return;
    const undo = st.batch(() => {
      for (const d of defs) {
        const v = staged.get(d.id);
        if (!v) continue;
        for (const { id } of l) {
          const x = sc.get(id);
          if (!x) continue;
          const was = d.get(x), val = v.add ? uniq([...(was || []).filter((k) => !v.del.includes(k)), ...v.add]) : v.val;
          if (was !== MIX && keyOf(was) === keyOf(val)) continue;
          if (d.put) d.put(x, val, set); else sc.update(id, d.to(val, x));
        }
      }
    });
    finish(`${plural(staged.size, 'cambio aplicado', 'cambios aplicados')} a ${plural(l.length, sc.one, sc.many)}`, undo);
  };
  return s;
}
const shutSecs = {};

export function startPick() { initPick({ count: (scope, n) => plural(n, SCOPES[scope].one, SCOPES[scope].many), open: (scope) => openBulk(scope) }); }

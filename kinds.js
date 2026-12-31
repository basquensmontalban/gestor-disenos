// Tipos de producto (camiseta, lámina, original…): qué casillas lleva cada uno, con qué datos empieza uno nuevo,
// quién lo fabrica y cuál es su siguiente paso. Lo de fábrica está en types.js; lo cambiado en Ajustes › Productos, en
//   settings.products['tipo:CÓDIGO'] = { fields: [{ id, label, off, seed, options }], from, base, single, makes, sample }
//   settings.productFields[id] = casillas creadas por vosotros
// Un producto sigue guardado como «variante» en los datos: el nombre de dentro no ha cambiado para no tocar lo que ya hay.
import * as st from './store.js';
import { eq } from './merge3.js';
import { BUILTIN_TYPES, PRODUCT_FIELDS, PRODUCT_KINDS, TYPE_MAKES, SINGLE_DATA, METHODS } from './types.js';

const S = () => st.S.settings;
const n = (x) => st.norm(x);
export const isSet = (v) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length);
export const kindKey = (typeId, code) => `${typeId}:${code}`;
const CORE = { material: { id: 'material', label: 'Material', kind: 'suggest', core: true }, finish: { id: 'finish', label: 'Acabado', kind: 'suggest', core: true } };
const factoryOf = (type, code) => PRODUCT_KINDS[kindKey(type?.id, code)] || PRODUCT_KINDS[code] || null;
// Datos de cualquier producto que también se pueden copiar de uno a otro.
export const COPIED = [['price', 'Precio'], ['costMat', 'Coste de material'], ['hours', 'Mano de obra'], ['phase', 'Fase del diseño'], ['opts', 'Variantes (tallas, colores…)'], ['channels', 'Dónde se vende'], ['sec', 'Sección de la web'], ['how', 'Cómo se produce (bajo demanda, método)']];

// La definición de una casilla, la lleve o no este producto.
function defOf(type, code, id) {
  const own = (factoryOf(type, code)?.fields || []).find((x) => x.id === id);
  const base = CORE[id] || (type?.variantFields || []).find((x) => x.id === id) || S().productFields?.[id] || PRODUCT_FIELDS[id];
  return base ? { ...base, id, ...(own || {}) } : null;
}
// Todo lo que se sabe de un tipo de producto.
export function kindOf(type, code) {
  const conf = S().products?.[kindKey(type?.id, code)] || {};
  const fac = factoryOf(type, code), sup = st.supportOf(type, code);
  const ids = fac ? fac.fields.map((x) => x.id || x) : [...(type?.variantFields || []).map((x) => x.id), 'material', 'finish'];
  const saved = conf.fields || [];
  // Lo que traiga una versión nueva de la app se añade al final de lo que tengáis ordenado.
  const rows = [...saved, ...ids.filter((id) => !saved.some((x) => x.id === id)).map((id) => ({ id }))];
  const fields = rows.map((r) => {
    const d = defOf(type, code, r.id);
    if (!d) return null;
    const over = Object.fromEntries(['label', 'seed', 'options'].filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));
    return { ...d, ...over, off: r.off ?? !!d.hidden, factory: ids.includes(r.id) };
  }).filter(Boolean);
  return {
    key: kindKey(type?.id, code), type, code, sup, name: sup?.name || 'Producto', fields, changed: !!Object.keys(conf).length,
    from: conf.from || 'last', base: conf.base || fac?.base || {}, single: conf.single || (sup?.original ? SINGLE_DATA : []),
    makes: conf.makes || fac?.makes || TYPE_MAKES[type?.id] || [], quality: fac?.quality || '', sample: conf.sample ?? !!fac?.sample, days: +conf.days || null,
  };
}
export const isFactoryKind = (typeId, code) => !!BUILTIN_TYPES[typeId]?.supports.some((x) => x.code === code);
export const kindFor = (v) => kindOf(st.getType(st.getWork(v.workId)?.type), v.support);
export function putKind(typeId, code, patch) {
  const key = kindKey(typeId, code), all = S().products || {};
  st.putSettings({ products: { ...all, [key]: { ...(all[key] || {}), ...patch } } });
}
// Al cambiar un nombre de «Qué hace cada proveedor», los productos siguen encontrando a los suyos.
export function renameMake(from, to) {
  for (const t of st.types()) for (const x of t.supports || []) {
    const { makes } = kindOf(t, x.code);
    if (makes.includes(from)) putKind(t.id, x.code, { makes: [...new Set(makes.map((m) => (m === from ? to : m)).filter(Boolean))] });
  }
}
export function resetKind(typeId, code) { const all = { ...(S().products || {}) }; delete all[kindKey(typeId, code)]; st.putSettings({ products: all }); }
export const putKindFields = (k, fields) => putKind(k.type.id, k.code, { fields: fields.map((f) => {
  const d = defOf(k.type, k.code, f.id), out = { id: f.id, off: !!f.off };
  for (const x of ['label', 'seed', 'options']) if (f[x] !== undefined && !eq(f[x], d?.[x])) out[x] = f[x];
  return out;
}) });
// Casillas que se le pueden añadir: las que llevan otros productos y las creadas por vosotros.
export function otherFields(k) {
  const has = new Set(k.fields.map((x) => x.id));
  const ids = [...Object.keys(CORE), ...(k.type.variantFields || []).map((x) => x.id), ...Object.keys(PRODUCT_FIELDS), ...Object.keys(S().productFields || {})];
  return [...new Set(ids)].filter((id) => !has.has(id)).map((id) => defOf(k.type, k.code, id)).filter((d) => d && !d.hidden);
}
export function newKindField(k, def) {
  const id = 'c_' + st.uid();
  st.putSettings({ productFields: { ...(S().productFields || {}), [id]: { id, ...def } } });
  putKindFields(k, [...k.fields, { id }]);
  return id;
}
// Cambia una opción de una casilla, también en los productos que ya la llevan.
export function renameKindValue(k, fieldId, from, to) {
  const t = st.stamp(), swap = (l) => [...new Set((l || []).map((x) => (x === from ? to : x)))];
  putKindFields(k, k.fields.map((f) => (f.id !== fieldId ? f : { ...f, ...(f.options ? { options: swap(f.options) } : { seed: swap(f.seed) }) })));
  for (const v of ofKind(k.type.id, k.code)) {
    const core = !!CORE[fieldId], cur = core ? v[fieldId] : v.fields?.[fieldId];
    if (Array.isArray(cur) ? !cur.includes(from) : cur !== from) continue;
    const val = Array.isArray(cur) ? swap(cur) : to;
    if (core) v[fieldId] = val; else v.fields = { ...v.fields, [fieldId]: val };
    v.u = t;
  }
  st.commit();
}

// ── Casillas de un producto ────────────────────────────────
export const valueOf = (v, id) => (CORE[id] ? v[id] : v.fields?.[id]);
export const patchOf = (id, val) => (CORE[id] ? { [id]: val ?? '' } : { fields: { [id]: val } });
export const anyField = (type, code, id) => kindOf(type, code).fields.find((x) => x.id === id) || defOf(type, code, id);
const applies = (d, v) => !d.when || (isSet(valueOf(v, d.when.field)) && !d.when.not.includes(valueOf(v, d.when.field)));
// Las que se ven: las suyas y, aparte, las que ya tenían algo escrito de cuando todos llevaban las mismas.
export function fieldsOf(v) {
  // Colores, tallas, tamaño o acabado: si van por variantes, no hacen falta como casilla.
  const k = kindFor(v), ax = (id) => st.AXIS_FIELD[id], byOpts = (id) => ax(id) && st.axesOf(v).some((a) => a.id === ax(id));
  const spare = (id) => ['colores', 'tallas'].includes(id) && !isSet(valueOf(v, id)) && st.kindAxes(k).some((a) => a.id === ax(id));
  const own = k.fields.filter((d) => !byOpts(d.id) && !spare(d.id) && ((!d.off && applies(d, v)) || isSet(valueOf(v, d.id))));
  const extra = [...Object.keys(CORE), ...Object.keys(v.fields || {})].filter((id) => !k.fields.some((d) => d.id === id) && !byOpts(id) && isSet(valueOf(v, id))).map((id) => defOf(k.type, k.code, id)).filter(Boolean);
  return [...own.map((d) => ({ ...d, left: d.off })), ...extra.map((d) => ({ ...d, left: true }))];
}
export const drivesKind = (v, id) => kindFor(v).fields.some((d) => d.when?.field === id);

// ── Con qué empieza un producto nuevo ──────────────────────
export const ofKind = (typeId, code) => st.works().filter((w) => w.type === typeId).flatMap((w) => st.variantsOf(w.id)).filter((v) => v.support === code);
const hasData = (v) => isSet(v.phase) || st.hasOpts(v) || isSet(v.price) || isSet(v.costMat) || isSet(v.material) || Object.values(v.fields || {}).some(isSet);
export const likes = (typeId, code, not) => ofKind(typeId, code).filter((v) => v.id !== not && hasData(v)).sort((a, b) => (b.c || 0) - (a.c || 0));
// Lo que un producto tiene en común con los de su tipo (sin lo que es solo suyo).
export function commonData(v, k = kindFor(v)) {
  const out = { fields: {} }, keep = (id) => !k.single.includes(id);
  for (const id of ['price', 'costMat', 'hours']) if (keep(id) && isSet(v[id])) out[id] = v[id];
  if (keep('channels') && isSet(v.channels)) out.channels = [...v.channels];
  if (keep('phase') && v.phase) out.phase = v.phase;
  if (keep('opts') && st.hasOpts(v)) {
    // Los precios de cada combinación viajan solo si se copian el precio y el coste.
    const combos = Object.fromEntries(st.combosOf(v, { all: true }).map((c) => [c.key, { ...(c.off ? { off: true } : {}), price: keep('price') ? c.price : null, costMat: keep('costMat') ? c.costMat : null }]));
    Object.assign(out, { opts: v.opts.map((a) => ({ ...a, values: a.values.map(({ plus, cost, ...x }) => ({ ...x })) })), combos, byCombo: true });
  }
  if (keep('sec') && v.shop?.sec) out.sec = v.shop.sec;
  if (keep('how')) Object.assign(out, { onDemand: !!v.onDemand, method: v.method, scal: v.scal || null });
  for (const d of k.fields) if (!d.off && keep(d.id) && isSet(valueOf(v, d.id))) { if (d.core) out[d.id] = valueOf(v, d.id); else out.fields[d.id] = st.clone(valueOf(v, d.id)); }
  return out;
}
const mix = (a, b) => ({ ...a, ...b, fields: { ...(a.fields || {}), ...(b.fields || {}) } });
// Los datos de partida: { data, from } · from es el producto del que salen, 'base' (valores de Ajustes) o ''.
export function startData(typeId, code, src = null, not = null) {
  const k = kindOf(st.getType(typeId), code);
  if (src === 'empty' || (!src && k.from === 'none')) return { data: { fields: {} }, from: '' };
  const base = st.clone(k.base || {});
  const v = src && src !== 'base' ? st.getVariant(src) : !src && k.from === 'last' ? likes(typeId, code, not)[0] : null;
  if (v) return { data: mix(base, commonData(v, k)), from: v.id };
  return { data: mix({}, base), from: Object.keys(base).some((x) => (x === 'fields' ? Object.keys(base.fields || {}).length : isSet(base[x]))) ? 'base' : '' };
}
const asPatch = ({ sec, onDemand, method, scal, channels, ...d }, k) => ({
  ...d, ...(channels ? { channels: channels.filter((c) => (S().channels || []).includes(c)) } : {}),
  ...(onDemand !== undefined ? { onDemand, ...(onDemand ? { qty: null } : {}) } : {}), ...(METHODS[method] ? { method, scal: scal || null } : {}),
});
// Crea un producto ya relleno. src: un producto, 'base' o 'empty'; sin él, lo que diga Ajustes.
export function createProduct(workId, code, { src = null, patch = {} } = {}) {
  const w = st.getWork(workId);
  if (!w) return null;
  const { data, from } = startData(w.type, code, src);
  const p = asPatch(data);
  const v = st.createVariant(workId, code, { ...p, ...patch, fields: { ...p.fields, ...(patch.fields || {}) }, ...(from ? { seed: from } : {}), ...(data.sec ? { shop: { on: false, sec: data.sec } } : {}) });
  return v;
}
// Vuelve a rellenar uno que ya existe con los datos de otro. Devuelve cómo estaba, para deshacerlo.
export function refill(vid, src) {
  const v = st.getVariant(vid);
  if (!v) return null;
  const old = st.clone(v), k = kindFor(v), type = k.type;
  const { data, from } = startData(type.id, v.support, src, vid);
  const empty = src === 'empty' ? { price: null, costMat: null, hours: null, phase: '', opts: [], combos: {}, byCombo: false, material: '', finish: '', channels: [], fields: Object.fromEntries(Object.keys(v.fields || {}).map((x) => [x, ''])) } : {};
  const p = asPatch(data);
  if (p.onDemand === v.onDemand) { delete p.onDemand; delete p.qty; }
  st.updateVariant(vid, { ...empty, ...p, fields: { ...(empty.fields || {}), ...(p.fields || {}) }, seed: from });
  if (data.sec) st.updateShop(vid, { sec: data.sec });
  return old;
}

// ── Quién lo hace ──────────────────────────────────────────
export function suppliersFor(k) {
  const want = k.makes.map(n);
  return st.allSuppliers().filter((x) => x.state !== 'descartado' && [...(x.makes || []), ...(x.offers || []).map((o) => o.what)].some((m) => want.includes(n(m))));
}
export const offersFor = (k, x) => (x.offers || []).filter((o) => k.makes.map(n).includes(n(o.what)));
// Lo que cambia en un producto al elegir un precio de un proveedor. El coste va sin IVA, como se calcula el margen.
export function offerPatch(k, x, o) {
  const has = (id) => k.fields.some((d) => d.id === id && !d.off), out = { fields: { proveedor: x.name } };
  if (!o) return out;
  if (isSet(o.price)) out.costMat = st.round(o.price / Math.max(1, +o.qty || 1) / (x.vatIn === false ? 1 : 1.21));
  const put = (id, val) => { if (val && has(id)) { if (CORE[id]) out[id] = val; else out.fields[id] = val; } };
  put(k.quality, o.quality); put('medidas', o.size); if (k.quality !== 'finish') put('finish', o.finish);
  return out;
}

// ── El siguiente paso ──────────────────────────────────────
// Borrador → Muestra pedida → Aprobada → Publicada. Los tipos que no llevan muestra pasan de Borrador a la venta.
export function nextStep(v) {
  const w = st.getWork(v.workId), k = kindFor(v);
  if (!w || (w.dest && w.dest !== 'vendida')) return null;
  const last = st.samplesOf(v.id)[0];
  if (v.state === 'Publicada') return v.onDemand ? { id: 'sell', label: 'Apuntar una venta' } : +v.qty > 0 ? { id: 'sell', label: 'Vendida una' } : { id: 'stock', label: v.qty === null || v.qty === undefined ? 'Decir cuántas hay' : 'Reponer' };
  if (v.state === 'Pausada') return { id: 'publish', label: 'Volver a ponerlo a la venta' };
  const toSell = { id: 'publish', label: 'Ponerlo a la venta', hint: st.priced(v) ? '' : 'Antes falta el precio' };
  if (v.state === 'Aprobada') return toSell;
  if (v.state !== 'Borrador' && v.state !== 'Muestra pedida') return null;
  if (last && !last.decision) return last.received ? { id: 'decide', label: 'Valorar la muestra', sample: last.id } : { id: 'arrived', label: 'Ha llegado la muestra', sample: last.id };
  if (last?.decision === 'aprobada') return toSell;
  if (last) return { id: 'sample', label: 'Pedir otra muestra', alt: true };
  return k.sample || v.state === 'Muestra pedida' ? { id: 'sample', label: 'Pedir una muestra', alt: true } : toSell;
}

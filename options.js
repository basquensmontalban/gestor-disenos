// Variantes de un producto: en qué cambia (color, talla, tamaño…), qué combinaciones hay, cuánto cuesta cada una,
// cuántas quedan y qué fotos tiene. Las pantallas están en variants.js.
//   v.opts   = [{ id: eje del menú «axes», values: [{ id, name }] }]
//   v.combos = { clave: { off, price, costMat } } · la clave son los id de sus valores, ordenados y unidos con «+»
//   v.byCombo  el precio y el coste están en cada combinación; v.price y v.costMat son entonces los de la más barata,
//              y se ponen solos. Sin byCombo (0.18.0): precio general más lo que suma cada valor (plus y cost).
//   foto     = archivo con variantId (de qué producto es) y val (de qué valor; vacío, de todos)
// Las unidades de cada una salen del mismo historial que las del producto: movimientos y ventas llevan «combo».
import * as st from './store.js';
import { AXES, KIND_AXES } from './types.js';

const has = (x) => x !== undefined && x !== null && x !== '';
const num = (x) => (has(x) && !isNaN(+x) ? +x : 0);
export const MAX_AXES = 3;   // las tiendas no admiten más
// Casillas de siempre que pasan a ser variantes cuando el producto las lleva así.
export const AXIS_FIELD = { colores: 'color', tallas: 'talla', medidas: 'tamano', finish: 'acabado' };
export const axisName = (id) => AXES.find((x) => x[0] === id)?.[1] || id;
// Los ejes que se ofrecen en un tipo de producto, con sus valores habituales: lo de fábrica o lo puesto en Ajustes › Productos.
export function kindAxes(k) {
  const conf = st.S.settings.products?.[k.key]?.axes;
  return conf || KIND_AXES[k.key] || KIND_AXES[k.code] || (k.sup?.original ? [] : [{ id: 'color', values: [] }, { id: 'tamano', values: [] }]);
}
export const valueId = (name, taken = []) => {
  const base = st.norm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'v';
  let id = base;
  for (let i = 2; taken.includes(id); i++) id = `${base}-${i}`;
  return id;
};
export const axesOf = (v) => (v?.opts || []).filter((a) => a.values?.length);
export const hasOpts = (v) => axesOf(v).length > 0;
export const optValue = (v, val) => { for (const a of v?.opts || []) { const x = a.values.find((y) => vid(a, y) === val); if (x) return { a, x }; } return null; };
// Un valor se nombra con su eje: «M» puede ser una talla y también otra cosa.
export const vid = (a, x) => `${a.id}.${x.id}`;

// Todas las combinaciones: [{ key, vals, label, off, price, costMat, own (precio propio), code }]
export function combosOf(v, { all = false } = {}) {
  const axes = axesOf(v);
  if (!axes.length) return [];
  let rows = [[]];
  for (const a of axes) rows = rows.flatMap((r) => a.values.map((x) => [...r, { a, x }]));
  return rows.map((r) => {
    const vals = r.map(({ a, x }) => vid(a, x)), key = [...vals].sort().join('+'), c = v.combos?.[key] || {}, own = v.byCombo || has(c.price);
    const plus = st.sumBy(r, ({ x }) => num(x.plus)), more = st.sumBy(r, ({ x }) => num(x.cost));
    return {
      key, vals, names: r.map(({ x }) => x.name), label: r.map(({ x }) => x.name).join(' · '), off: !!c.off, own,
      price: own ? (has(c.price) ? +c.price : null) : has(v.price) ? st.round(+v.price + plus) : null, costMat: v.byCombo ? (has(c.costMat) ? +c.costMat : null) : has(v.costMat) || more ? st.round(num(v.costMat) + more) : null,
      code: [v.code, ...r.map(({ x }) => x.id.toUpperCase())].join('-'),
    };
  }).filter((c) => all || !c.off);
}
export const comboOf = (v, key) => (key ? combosOf(v, { all: true }).find((c) => c.key === key) || null : null);
export const comboLabel = (v, key) => (key ? comboOf(v, key)?.label || 'una variante que ya no está' : '');
// El producto con el precio y el coste de una de sus variantes, para calcular márgenes y ventas.
export function asCombo(v, key) { const c = comboOf(v, key); return c ? { ...v, price: c.price, costMat: c.costMat, opts: [] } : v; }
// Uno por cada combinación que se hace; sin variantes, el propio producto.
export const eachCombo = (v) => { const l = combosOf(v); return l.length ? l.map((c) => ({ c, v: { ...v, price: c.price, costMat: c.costMat, opts: [] } })) : [{ c: null, v }]; };
// Las que todavía no tienen precio.
export const unpriced = (v) => combosOf(v).filter((c) => !(c.price > 0));
export const priced = (v) => (hasOpts(v) ? combosOf(v).length > 0 && !unpriced(v).length : +v.price > 0);
export function rangeText(v) { const r = priceRange(v); return r ? [...new Set(r)].map((x) => st.fmtMoney(x)).join(' a ') : ''; }
// Valor medio de una unidad, según las que hay de cada variante (para lo que valen las existencias).
export function unitValue(v, f) {
  const l = eachCombo(v);
  if (!l[0].c) return f(v);
  const q = l.map((x) => comboQty(v.id, x.c.key)), n = st.sumBy(q, (x) => x), vals = l.map((x) => f(x.v));
  const use = vals.map((x, i) => [x, n ? q[i] : 1]).filter(([x, w]) => w && x !== null);
  return use.length ? st.sumBy(use, ([x, w]) => x * w) / st.sumBy(use, ([, w]) => w) : null;
}
export function priceRange(v) {
  const l = combosOf(v).map((c) => c.price).filter(has);
  return l.length ? [Math.min(...l), Math.max(...l)] : has(v.price) ? [+v.price, +v.price] : null;
}
// Busca un producto por el código que lleva en la tienda, también el de una de sus variantes.
export function bySku(sku) {
  if (!sku) return null;
  const all = st.works().flatMap((w) => st.variantsOf(w.id)), v = all.find((x) => x.code === sku);
  if (v) return { v, combo: '' };
  for (const x of all) if (hasOpts(x) && sku.startsWith(x.code + '-')) { const c = combosOf(x, { all: true }).find((y) => y.code === sku); if (c) return { v: x, combo: c.key }; }
  return null;
}

// ── Unidades de cada una ───────────────────────────────────
export const comboQty = (vid0, key) => Math.max(0, st.sumBy(st.movesOf(vid0).filter((m) => m.combo === key && m.kind !== 'traslado'), (m) => m.n));
export const looseQty = (v) => Math.max(0, num(v.qty) - st.sumBy(combosOf(v), (c) => comboQty(v.id, c.key)));
// «Hay N»: primero se reparte lo que estaba sin repartir y solo lo que falte cuenta como nuevo.
export function setComboQty(id, key, target) {
  const v = st.getVariant(id), diff = Math.max(0, Math.round(target)) - comboQty(id, key);
  if (!v || !diff) return;
  const move = Math.min(Math.max(0, diff), looseQty(v));
  if (move) { st.addMove({ variantId: id, kind: 'recuento', n: -move, note: 'Repartidas por variantes' }); }
  st.addMove({ variantId: id, kind: 'recuento', n: diff, combo: key });
}

// ── Cambios ────────────────────────────────────────────────
// Pasa a cada combinación el precio y el coste que le salen ahora.
function settled(v) {
  const out = st.clone(v.combos || {});
  if (!v.byCombo) for (const c of combosOf(v, { all: true })) out[c.key] = { ...(out[c.key] || {}), price: c.price, costMat: c.costMat };
  return out;
}
const bare = (opts) => (opts || []).map((a) => ({ ...a, values: a.values.map(({ plus, cost, ...x }) => x) }));
// Cambia las opciones. Una combinación nueva empieza con el precio y el coste de las que más se le parecen, si todas
// tienen el mismo (un color más cuesta como los otros de su talla); si no, se queda sin precio y la app lo pide.
export function setOpts(id, opts) {
  const v = st.getVariant(id), had = hasOpts(v), combos = had ? settled(v) : {}, next = { ...v, opts: bare(opts), combos, byCombo: true };
  const before = had ? combosOf({ ...v, opts: bare(v.opts), combos: settled(v), byCombo: true }, { all: true }) : [];
  for (const c of combosOf(next, { all: true })) {
    if (combos[c.key]) continue;
    if (!had) { combos[c.key] = { price: v.price ?? null, costMat: v.costMat ?? null }; continue; }
    const near = before.map((b) => [b.vals.filter((x) => c.vals.includes(x)).length, b]), top = Math.max(...near.map((x) => x[0]));
    const all = near.filter((x) => x[0] === top).map((x) => x[1]), on = all.filter((b) => !b.off), like = on.length ? on : all;
    const same = (k) => (like.every((b) => b[k] === like[0][k]) ? like[0][k] : null);
    combos[c.key] = { price: same('price'), costMat: same('costMat'), ...(on.length ? {} : { off: true }) };
  }
  st.updateVariant(id, { opts: next.opts, combos, byCombo: true });
}
export function toggleValue(id, axisId, name, on) {
  const v = st.getVariant(id), opts = st.clone(v.opts || []);
  let a = opts.find((x) => x.id === axisId);
  if (!a) opts.push(a = { id: axisId, values: [] });
  const i = a.values.findIndex((x) => st.norm(x.name) === st.norm(name));
  if (on && i < 0) a.values.push({ id: valueId(name, a.values.map((x) => x.id)), name });
  if (!on && i >= 0) a.values.splice(i, 1);
  // En el orden de Ajustes (S, M, L…); las que no están allí, al final.
  const order = (kindAxes(st.kindFor(v)).find((x) => x.id === axisId)?.values || []).map((x) => st.norm(x)), at = (x) => { const j = order.indexOf(st.norm(x.name)); return j < 0 ? 999 : j; };
  if (on) a.values = a.values.map((x, j) => [x, j]).sort((p, q) => at(p[0]) - at(q[0]) || p[1] - q[1]).map((x) => x[0]);
  setOpts(id, opts);
}
export function editValue(id, axisId, valId, patch) {
  setOpts(id, (st.getVariant(id).opts || []).map((a) => (a.id !== axisId ? a : { ...a, values: a.values.map((x) => (x.id === valId ? { ...x, ...patch } : x)) })));
}
// Pone precio, coste o si se hace en una combinación o en varias.
export function editCombo(id, keys, patch) {
  const v = st.getVariant(id), combos = settled(v);
  for (const k of [].concat(keys)) combos[k] = { ...(combos[k] || {}), ...patch };
  st.updateVariant(id, { combos, byCombo: true, ...(v.byCombo ? {} : { opts: bare(v.opts) }) });
}
// Lo que se guarda en el producto para lo que solo mira un precio: el de la más barata.
export function mirror(v) {
  if (!v.byCombo || !hasOpts(v)) return;
  const l = combosOf(v).filter((c) => c.price !== null).sort((a, b) => a.price - b.price)[0];
  v.price = l?.price ?? null; v.costMat = l?.costMat ?? null;
}
// Lo que ya estaba escrito en «Colores» y «Tallas» como texto: «Blanco, negro» · «S a XL».
export function fromFields(v) {
  const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'], out = [];
  for (const [f, id] of [['colores', 'color'], ['tallas', 'talla']]) {
    const raw = v.fields?.[f];
    if (!has(raw) || (v.opts || []).some((a) => a.id === id && a.values.length)) continue;
    const m = !Array.isArray(raw) && String(raw).trim().toUpperCase().match(/^(\w+)\s*(?:A|-|–)\s*(\w+)$/), i = m ? sizes.indexOf(m[1]) : -1, j = m ? sizes.indexOf(m[2]) : -1;
    const l = i >= 0 && j > i ? sizes.slice(i, j + 1) : [].concat(raw).flatMap((x) => String(x).split(/\s*[,;/]\s*|\s+y\s+/)).map((x) => x.trim()).filter(Boolean);
    if (l.length) out.push({ id, names: l.map((x) => x[0].toUpperCase() + x.slice(1)) });
  }
  return out;
}

// ── Fotos de un producto ───────────────────────────────────
export const ownPhotos = (id) => {
  const c = st.getVariant(id)?.cover;
  return st.alive(st.S.files).filter((f) => !f.trashed && f.kind === 'photo' && f.variantId === id && !f.sampleId).sort((a, b) => (b.id === c) - (a.id === c) || (a.c || 0) - (b.c || 0));
};
// El eje por el que se ordenan sus fotos: el color si lo hay; si no, el primero.
export const photoAxis = (v) => axesOf(v).find((a) => a.id === 'color') || axesOf(v)[0] || null;
export const photosOfCombo = (v, c) => { const l = ownPhotos(v.id), own = l.filter((f) => f.val && c.vals.includes(f.val)); return own.length ? own : l.filter((f) => !f.val); };
// De qué valor es una foto, por el nombre del archivo: «camiseta-azul-marino-2.jpg».
export function valueByName(v, name) {
  const t = ' ' + st.norm(name).replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, ' ') + ' ';
  const l = axesOf(v).flatMap((a) => a.values.map((x) => ({ id: vid(a, x), n: st.norm(x.name).replace(/[^a-z0-9]+/g, ' ').trim() }))).filter((x) => x.n.length > 2 && t.includes(` ${x.n} `));
  return l.sort((a, b) => b.n.length - a.n.length)[0]?.id || '';
}

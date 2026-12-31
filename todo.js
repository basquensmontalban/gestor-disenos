// Listas: los datos. Apartados con elementos, y cada elemento puede tener otros dentro, sin límite.
//   apartado  { name, desc, order, hidden }
//   elemento  { sec, parent, order, text, notes, done (día), star, who[], links [{ t, id }], date, rule, warn, last (última vez que se hizo) }
// El apartado que vale es el del elemento de más arriba. Las fotos son archivos con itemId.
import * as st from './store.js';
import { crud } from './ledger.js';

// Los de fábrica tienen un nombre fijo: así los dos aparatos no los crean dos veces. Se guardan solo al cambiarlos.
const FACTORY = [
  { id: 'tareas', name: 'Tareas pendientes', desc: 'Lo que hay que hacer. Con fecha, sale también en el Calendario.', order: 1 },
  { id: 'ideas', name: 'Ideas de productos', desc: 'Cosas que os gustaría hacer algún día. Una idea se puede convertir en diseño.', order: 2 },
  { id: 'mejoras', name: 'Mejoras a productos', desc: 'Qué cambiar en lo que ya hacéis. Enlaza el producto y se verá en la ficha de su diseño.', order: 3 },
  { id: 'app', name: 'Mejoras de la app', desc: 'Lo que echáis en falta en el gestor. Con «Copiar» se lo puedes pasar a Claude.', order: 4 },
];
const S = () => st.S;
const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || (a.c || 0) - (b.c || 0) || String(a.id).localeCompare(String(b.id));
export const allSecs = () => [...FACTORY.filter((f) => !S().listSecs[f.id]), ...st.alive(S().listSecs).filter((x) => !x.hidden)].sort(byOrder);
export const getSec = (id) => allSecs().find((x) => x.id === id) || null;
export function putSec(id, patch) {
  const t = st.stamp(), old = S().listSecs[id] || FACTORY.find((x) => x.id === id);
  S().listSecs[id] = { c: t, ...(old || {}), ...patch, id, u: t };
  st.commit();
}
export function addSec(data = {}) { const id = st.uid(); putSec(id, { name: '', desc: '', order: Math.max(0, ...allSecs().map((x) => x.order || 0)) + 1, ...data }); return id; }
export function moveSec(id, d) { placeSec(id, Math.max(0, allSecs().findIndex((x) => x.id === id) + d)); }
export function placeSec(id, index) {
  const l = allSecs(), [x] = l.splice(l.findIndex((y) => y.id === id), 1);
  l.splice(index, 0, x);
  l.forEach((y, k) => { if (y.order !== k + 1) putSec(y.id, { order: k + 1 }); });
}
// Al quitar un apartado se van también sus elementos. Devuelve cómo deshacerlo.
export function removeSec(id) {
  const undo = rootsOf(id).map((x) => removeItem(x.id));
  putSec(id, { hidden: true });
  return () => { putSec(id, { hidden: false }); undo.reverse().forEach((f) => f()); };
}

// ── Elementos ──────────────────────────────────────────────
export const itemsDb = crud('listItems', () => ({ sec: 'tareas', parent: '', order: 0, text: '', notes: '', done: '', star: false, who: [], links: [], date: '', rule: '', warn: '', last: '' }));
export const getItem = (id) => itemsDb.get(id);
export const allItems = () => st.alive(S().listItems);
// Quien cuelga de algo que ya no está, o de sí mismo por un cambio cruzado entre dos aparatos, sube arriba del todo.
export function parentOf(x) {
  const p = getItem(x.parent);
  if (!p) return null;
  const seen = new Set([x.id]);
  for (let q = p; q; q = getItem(q.parent)) { if (seen.has(q.id)) return x.id === [...seen].sort()[0] ? null : p; seen.add(q.id); }
  return p;
}
export const rootOf = (x) => { let r = x; for (let n = 0; n < 500; n++) { const p = parentOf(r); if (!p) break; r = p; } return r; };
export const secOf = (x) => { const s = rootOf(x).sec; return getSec(s) ? s : allSecs()[0]?.id || ''; };
export const kidsOf = (id) => allItems().filter((x) => x.parent === id && parentOf(x)).sort(byOrder);
export const rootsOf = (sec) => allItems().filter((x) => !parentOf(x) && secOf(x) === sec).sort(byOrder);
export const siblings = (x) => { const p = parentOf(x); return p ? kidsOf(p.id) : rootsOf(secOf(x)); };
export const below = (id) => kidsOf(id).flatMap((x) => [x, ...below(x.id)]);
export const pathOf = (x) => { const out = []; for (let p = parentOf(x); p && out.length < 50; p = parentOf(p)) out.unshift(p); return out; };
export const openCount = (sec) => rootsOf(sec).filter((x) => !x.done).length;
export const itemPhotos = (id) => st.alive(S().files).filter((f) => !f.trashed && f.itemId === id).sort((a, b) => (a.c || 0) - (b.c || 0));
const lastOrder = (l) => Math.max(0, ...l.map((x) => x.order || 0)) + 1;
export function addItem({ sec, parent = '', ...data }) {
  const p = getItem(parent);
  return itemsDb.add({ sec: p ? secOf(p) : sec, parent: p ? parent : '', order: lastOrder(p ? kidsOf(parent) : rootsOf(sec)), ...data });
}
// Varias líneas pegadas de golpe: cada una es un elemento, y el margen (espacios o tabuladores) dice de cuál cuelga.
export function parseLines(text) {
  const rows = String(text).split(/\r?\n/).map((l) => {
    const m = /^([\s\u00a0]*)(?:[-*•◦▪–]\s+|\d+[.)]\s+)?(?:\[([ xX]?)\]\s*)?(.*)$/.exec(l);
    return { w: m[1].replace(/\t/g, '    ').length, done: /x/i.test(m[2] || ''), text: m[3].trim() };
  }).filter((x) => x.text);
  const stack = [];
  return rows.map((r) => { while (stack.length && stack[stack.length - 1] >= r.w) stack.pop(); const depth = stack.length; stack.push(r.w); return { text: r.text, done: r.done, depth }; });
}
export function addLines({ sec, parent = '', text }) {
  const at = [parent], made = [];
  for (const r of parseLines(text)) { const x = addItem({ sec, parent: at[r.depth], text: r.text, done: r.done ? st.ymd() : '' }); at[r.depth + 1] = x.id; at.length = r.depth + 2; made.push(x); }
  return made;
}
// Cambia un elemento de sitio, con todo lo que lleva dentro. No puede ir dentro de sí mismo.
export function placeItem(id, { sec, parent = '', before = null }) {
  if (parent === id || below(id).some((x) => x.id === parent)) return false;
  const p = getItem(parent), l = (p ? kidsOf(parent) : rootsOf(sec)).filter((x) => x.id !== id), i = before ? l.findIndex((x) => x.id === before) : l.length;
  itemsDb.update(id, { parent: p ? parent : '', sec: p ? secOf(p) : sec });
  l.splice(i < 0 ? l.length : i, 0, getItem(id));
  l.forEach((x, k) => { if (x.order !== k + 1) itemsDb.update(x.id, { order: k + 1 }); });
  return true;
}
export function shift(id, d) {
  const x = getItem(id), l = siblings(x).filter((y) => !y.done === !x.done), j = l.findIndex((y) => y.id === id) + d;
  if (j < 0 || j >= l.length) return;
  const all = siblings(x), k = all.indexOf(l[j]);
  placeItem(id, { sec: secOf(x), parent: parentOf(x)?.id || '', before: d < 0 ? l[j].id : all[k + 1]?.id || null });
}
// Ordena de una vez los de un apartado, también los de dentro. Devuelve cómo deshacerlo.
export function sortItems(sec, by) {
  const f = { nombre: (a, b) => a.text.localeCompare(b.text, 'es', { numeric: true }), fecha: (a, b) => (a.date || '9999').localeCompare(b.date || '9999'), star: (a, b) => !!b.star - !!a.star, nuevo: (a, b) => (b.c || 0) - (a.c || 0) }[by], was = [];
  const go = (l) => { [...l].sort((a, b) => f(a, b) || byOrder(a, b)).forEach((x, k) => { was.push([x.id, x.order]); if (x.order !== k + 1) itemsDb.update(x.id, { order: k + 1 }); go(kidsOf(x.id)); }); };
  go(rootsOf(sec));
  return () => was.forEach(([id, order]) => itemsDb.update(id, { order }));
}
// Lo importante sube al principio de donde esté; después se puede colocar a mano donde se quiera.
export function setStar(id, on) { itemsDb.update(id, { star: on }); const x = getItem(id), l = siblings(x); if (on && l[0]?.id !== id) placeItem(id, { sec: secOf(x), parent: parentOf(x)?.id || '', before: l[0].id }); }
export const prevOf = (x) => { const l = siblings(x), i = l.findIndex((y) => y.id === x.id); return l.slice(0, i).reverse().find((y) => !y.done) || null; };
export const indent = (id) => { const p = prevOf(getItem(id)); if (p) placeItem(id, { parent: p.id }); };
export function outdent(id) { const x = getItem(id), p = parentOf(x); if (!p) return; const l = siblings(p), next = l[l.findIndex((y) => y.id === p.id) + 1]; placeItem(id, { sec: secOf(p), parent: parentOf(p)?.id || '', before: next?.id || null }); }

// Marca o desmarca. Con lo de arriba se marca lo de dentro; al desmarcar algo de dentro se desmarca lo de arriba.
// Si se repite, pasa a la próxima fecha y lo de dentro queda otra vez por hacer. Devuelve { undo, next }.
export function setItemDone(id, on, nextDate) {
  const x = getItem(id), kids = below(id), was = [x, ...kids, ...pathOf(x)].map((y) => [y.id, { done: y.done, date: y.date, last: y.last }]), today = st.ymd();
  const next = on && x.rule && x.date ? nextDate(x) : '';
  if (next) { itemsDb.update(id, { date: next, last: today, done: '' }); for (const k of kids) if (k.done) itemsDb.update(k.id, { done: '' }); }
  else if (on) for (const y of [x, ...kids]) { if (!y.done) itemsDb.update(y.id, { done: today }); }
  else for (const y of [x, ...pathOf(x)]) if (y.done) itemsDb.update(y.id, { done: '' });
  return { next, undo: () => was.forEach(([k, v]) => itemsDb.update(k, v)) };
}
export function removeItem(id) {
  const x = getItem(id), all = [x, ...below(id)], t = st.stamp(), photos = all.flatMap((y) => itemPhotos(y.id)).filter((f) => !f.workId);
  for (const f of photos) { f.trashed = t; f.u = t; }
  const copies = all.map((y) => itemsDb.remove(y.id));
  return () => { const u = st.stamp(); for (const { id: k } of photos) { const f = S().files[k]; if (f && !f.del) { f.trashed = null; f.u = u; } } copies.forEach((c) => itemsDb.restore(c)); };
}
// Lo enlazado a un diseño o a cualquiera de sus productos.
export function itemsOfWork(wid) {
  const vs = new Set(st.variantsOf(wid).map((v) => v.id));
  return allItems().filter((x) => (x.links || []).some((l) => (l.t === 'w' && l.id === wid) || (l.t === 'v' && vs.has(l.id)))).sort((a, b) => !!a.done - !!b.done || byOrder(a, b));
}
// Como texto, con sus niveles. plain: sin las casillas.
export function asText(list, depth = 0, extra = () => '') {
  return list.map((x) => `${'  '.repeat(depth)}- [${x.done ? 'x' : ' '}] ${x.text}${extra(x)}${x.notes ? '\n' + x.notes.split('\n').map((l) => '  '.repeat(depth + 1) + l).join('\n') : ''}${kidsOf(x.id).length ? '\n' + asText(kidsOf(x.id), depth + 1, extra) : ''}`).join('\n');
}
// Convierte una idea en diseño: nombre, notas (con lo que lleva dentro) y fotos. El elemento queda enlazado a él.
export function toWork(id, type) {
  const x = getItem(id), kids = kidsOf(id), w = st.createWork({ name: x.text, type, notes: [x.notes, kids.length ? asText(kids) : ''].filter(Boolean).join('\n\n') });
  const t = st.stamp(), ph = itemPhotos(id).filter((f) => !f.workId);
  for (const f of ph) { f.workId = w.id; f.u = t; }
  if (ph[0] && !w.cover) { w.cover = ph[0].id; w.u = t; }
  itemsDb.update(id, { links: [...(x.links || []), { t: 'w', id: w.id }] });
  return w;
}

// Estado de la app, cambios, fusión entre aparatos, historial, papelera y cálculos derivados.
import { kvGet, kvSet, kvSetMany } from './db.js';
import { mergeRecord, merge3, eq } from './merge3.js';
import { BUILTIN_TYPES, METHODS, DEFAULT_CHANNELS, DEFAULT_TAGS, SUPPLIER_MAKES, OWN_CHANNELS, DECISIONS, ASK_WHO, ASK_REACTIONS } from './types.js';
import { anyField, fieldsOf, valueOf, renameMake } from './kinds.js';
import { applyMenus, menu, menuItems } from './menus.js';
export { DECISIONS, ASK_WHO, ASK_REACTIONS };
export { menuName } from './menus.js';
import { seedMoves, adoptOldQty, recount, dropCache, renamePlace, setCount, pickPlace, placesOf, afterStock, paysLater } from './ledger.js';
export * from './ledger.js';
export * from './kinds.js';
export * from './options.js';
export * from './outlets.js';
export * from './discounts.js';
import { getOutlet, outletFee, outletGross, outletChannel } from './outlets.js';
import { cutPrice } from './discounts.js';
import { asCombo, comboLabel, eachCombo, hasOpts, mirror } from './options.js';

export const SCHEMA = 1;
// Colecciones de registros con «id» y fecha de cambio «u». Las del resto del Taller (técnicas, bitácora,
// recursos, reflexiones) se añadirán aquí sin tocar las que ya existen.
const COLLECTIONS = ['works', 'variants', 'files', 'inbox', 'people', 'types', 'log', 'samples', 'asks', 'web', 'sales', 'expenses', 'suppliers', 'moves', 'materials', 'fixed', 'settles', 'outlets', 'outOrders', 'events', 'calOff', 'jobs', 'listSecs', 'listItems', 'steps', 'discounts', 'posts'];
// Textos largos: si los dos los cambian a la vez, no se descarta ninguna versión.
export const LONG_FIELDS = ['descInt', 'descEs', 'descCa', 'descEn', 'notes'];

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// Marca de tiempo de cada cambio. Nunca va hacia atrás respecto a lo que ya se ha visto (aunque el reloj
// del otro aparato vaya adelantado), para que un cambio nuevo siempre cuente como posterior al anterior.
let maxU = 0;
const now = () => (maxU = Math.max(Date.now(), maxU + 1));
export const stamp = now;
const seen = (data) => {
  if (!data) return;
  for (const k of COLLECTIONS) for (const r of Object.values(data[k] || {})) if (+r.u > maxU) maxU = +r.u;
  if (+data.settings?.u > maxU) maxU = +data.settings.u;
};
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const DEFAULT_SETTINGS = {
  u: 0,
  backupEveryDays: 1,   // copia automática en Drive cada X días
  backupKeep: 30,       // copias automáticas que se guardan (más la primera de cada mes)
  photoMax: 1600,       // lado largo de las fotos al subir (px)
  photoQ: 0.8,          // calidad JPEG
  scanMB: 20,           // peso máximo del JPG recomendado de un escaneo
  rename: true,         // renombrar los archivos al subir: código_nombre_rol_versión
  priceWithVat: true,   // los precios se escriben con IVA incluido
  hourRate: null,       // tarifa por hora de mano de obra (€)
  reserve: 5,           // reserva para cambios y devoluciones (% del precio sin IVA)
  marginGood: 30,       // margen en verde a partir de este %
  marginMid: 10,        // en naranja a partir de este %; por debajo, rojo
  channelCfg: {},       // por canal: { pct: comisión %, fixed: € por venta, ship: € de envío a vuestro cargo, later: paga más tarde }
  outletStale: 60,      // días sin venderse para señalar un producto en una tienda física
  lowStock: 2,          // avisar cuando queden estas unidades o menos
  placeCfg: {},         // por sitio: { away: lo que hay ahí no se ofrece en la web }
  channels: DEFAULT_CHANNELS,
  tags: DEFAULT_TAGS,
};

function emptyState() {
  return {
    v: SCHEMA,
    works: {}, variants: {}, files: {}, inbox: {}, people: {}, types: {}, log: {}, samples: {}, asks: {}, web: {},
    counters: {},
    settings: { ...DEFAULT_SETTINGS },
    backupInfo: { last: 0, by: '', u: 0 },
  };
}

export let S = null;      // estado común (va a Drive)
export let meta = {};     // datos técnicos solo de este aparato
// Última versión de Drive que este aparato ya tiene incorporada: sirve para saber qué ha cambiado
// cada uno desde entonces y juntar los dos cambios en vez de quedarse solo con uno.
let base = null;
// La versión de Drive de la que partió la última subida de este aparato. Si el otro aparato subió a la vez
// partiendo de esa misma versión, es ella (y no lo que subió este aparato) la que tienen los dos en común.
let parentBase = null;
export const getBase = () => base;
export const getParentBase = () => parentBase;
export async function setBase(data, md5, { parent } = {}) {
  base = data ? (typeof data === 'string' ? JSON.parse(data) : clone(data)) : null;
  meta.baseMd5 = base ? md5 || null : null;
  if (parent !== undefined) parentBase = parent ? clone(parent) : null;
  if (!frozen) await kvSetMany({ state: S, meta, base, parentBase });
}
// ¿De qué versión común partir para juntar «remote» con lo de aquí?
//  · Lo normal: el otro aparato partió de lo último que subió este (remote.parentId === base.syncId).
//  · Si subieron a la vez, los dos partieron de la misma versión anterior: esa es la común.
export function baseFor(remote) {
  if (remote?.parentId && parentBase?.syncId && remote.parentId === parentBase.syncId && remote.parentId !== base?.syncId) return parentBase;
  return base;
}
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);

// Quién está usando este aparato (lo fija app.js a partir de los ajustes del aparato).
let actor = null;
export const setActor = (id) => { actor = id || null; };
export const me = () => actor;

export async function load() {
  S = (await kvGet('state')) || emptyState();
  meta = (await kvGet('meta')) || {};
  base = (await kvGet('base')) || null;
  parentBase = (await kvGet('parentBase')) || null;
  if (!base) meta.baseMd5 = null;
  ensure();
  seen(S);
  await kvSet('state', S);
  await saveMeta();
  await localSnapshot();
}

function ensure() {
  for (const k of COLLECTIONS) S[k] = S[k] || {};
  S.counters = S.counters || {};
  S.settings = { ...DEFAULT_SETTINGS, ...(S.settings || {}) };
  applyMenus(S.settings.menus);
  S.backupInfo = S.backupInfo || { last: 0, by: '', u: 0 };
  S.v = SCHEMA;
  fixCodes();
  seedMoves(S);
  recount();
}

// Al cambiar de cuenta esta ventana deja de escribir: lo que tiene en memoria es de la cuenta anterior.
let frozen = false;
export const freeze = () => { frozen = true; };
export const saveMeta = () => (frozen ? Promise.resolve() : kvSet('meta', meta));
// Espera a que todo quede escrito en el aparato (antes de salir de la página).
export async function flush() { if (frozen) return; await kvSet('state', S); await saveMeta(); }

// Guarda y avisa a la interfaz. local=true marca que hay cambios por subir.
let holding = 0, held = false;
export function commit({ local = true } = {}) {
  dropCache();
  if (frozen) return;
  if (holding) { held = true; return; }
  if (local) meta.dirty = true;
  kvSet('state', S);
  saveMeta();
  listeners.forEach((f) => f({ local }));
}

// Muchos cambios de golpe: se guardan y se dibujan una sola vez. Devuelve cómo deshacerlos todos, también lo que
// cambia solo a consecuencia de ellos (códigos, historial, existencias). Lo que se haya tocado después no se pisa.
export function batch(fn) {
  const before = Object.fromEntries(COLLECTIONS.map((k) => [k, clone(S[k])]));
  holding++;
  try { fn(); } finally { holding--; if (!holding && held) { held = false; commit(); } }
  const diffs = [];
  for (const k of COLLECTIONS) for (const [id, r] of Object.entries(S[k])) {
    const old = before[k][id];
    if (!old) { diffs.push([k, id, null]); continue; }
    const f = [...new Set([...Object.keys(old), ...Object.keys(r)])].filter((x) => x !== 'u' && !eq(old[x], r[x]));
    if (f.length) diffs.push([k, id, f.map((x) => [x, old[x], r[x] === undefined ? undefined : clone(r[x])])]);
  }
  return () => {
    const t = now();
    for (const [k, id, f] of diffs) {
      const r = S[k][id];
      if (!r) continue;
      if (!f) { S[k][id] = { id, del: true, u: t }; continue; }
      for (const [x, was, is] of f) if (eq(r[x], is)) { if (was === undefined) delete r[x]; else r[x] = clone(was); }
      r.u = t;
    }
    recount();
    commit();
  };
}

// ── Una caja por cuenta de Google ──────────────────────────
// Lo guardado en el aparato es de la cuenta «meta.account». Al entrar con otra, lo de la primera se aparta entero
// (con sus cambios sin subir) y se saca lo de la nueva, o se empieza vacío y se baja de su Drive. Nunca se juntan.
const BOX = ['state', 'meta', 'base', 'parentBase', 'localBackups', 'scanQueue'];
export const UNKNOWN_BOX = 'acct:sin-identificar';
export const boxOf = (key) => kvGet(key);
export async function switchAccount(account, fromKey = 'acct:' + account.id) {
  // Otra ventana de la app puede haberlo hecho ya.
  if ((await kvGet('meta'))?.account?.id === account.id) { freeze(); return; }
  await flush();
  const old = { at: Date.now() };
  for (const k of BOX) old[k] = await kvGet(k);
  const next = (await kvGet(fromKey)) || {};
  let oldKey = meta.account ? 'acct:' + meta.account.id : UNKNOWN_BOX;
  if (!meta.account && (await kvGet(oldKey))) oldKey += '-' + Date.now();
  freeze();
  const put = { [fromKey]: undefined, [oldKey]: old };
  for (const k of BOX) put[k] = next[k];
  put.meta = { ...(next.meta || {}), account };
  await kvSetMany(put);
}

// Sustituye todo por una copia. Lo que no esté en la copia se marca como borrado
// para que no reaparezca al sincronizar con el otro aparato.
export function replaceAll(data) {
  const t = now();
  const fresh = { ...emptyState(), ...clone(data) };
  // Una copia anterior a la pestaña Web no sabe nada de ella: se conserva lo que haya ahora.
  if (!data.web) {
    fresh.web = clone(S.web || {});
    for (const f of Object.values(S.files || {})) if (f.webSlot && !fresh.files[f.id]) fresh.files[f.id] = clone(f);
  }
  // Lo mismo con las ventas y los gastos: una copia anterior a la pestaña Economía no los borra.
  if (!data.sales && !data.expenses) {
    fresh.sales = clone(S.sales || {});
    fresh.expenses = clone(S.expenses || {});
    for (const f of Object.values(S.files || {})) if (f.ecoId && !fresh.files[f.id]) fresh.files[f.id] = clone(f);
  }
  if (!data.suppliers) fresh.suppliers = clone(S.suppliers || {});   // y con los proveedores
  if (!data.outlets) {                                               // y con las tiendas físicas
    for (const k of ['outlets', 'outOrders']) fresh[k] = clone(S[k] || {});
    for (const f of Object.values(S.files || {})) if (f.outletId && !fresh.files[f.id]) fresh.files[f.id] = clone(f);
  }
  if (!data.jobs) for (const f of Object.values(S.files || {})) if (f.jobId && !fresh.files[f.id]) fresh.files[f.id] = clone(f);
  if (!data.listItems) for (const f of Object.values(S.files || {})) if (f.itemId && !fresh.files[f.id]) fresh.files[f.id] = clone(f);
  for (const k of ['events', 'calOff', 'jobs', 'listSecs', 'listItems', 'steps', 'discounts', 'posts']) if (!data[k]) fresh[k] = clone(S[k] || {});   // y con el calendario
  // Una copia anterior al historial de existencias: empieza de nuevo con las cantidades de la copia; lo demás se conserva.
  if (!data.moves) {
    for (const k of ['materials', 'fixed', 'settles']) fresh[k] = clone(S[k] || {});
    fresh.moves = Object.fromEntries(alive(S.moves).filter((m) => m.matId).map((m) => [m.id, clone(m)]));
    seedMoves(fresh);
  }
  for (const k of COLLECTIONS) {
    fresh[k] = fresh[k] || {};
    for (const id of Object.keys(S[k] || {})) if (!fresh[k][id]) fresh[k][id] = k === 'expenses' && id.startsWith('fijo-') && fresh.fixed?.[S[k][id].fixedId] ? clone(S[k][id]) : { id, del: true };
    for (const r of Object.values(fresh[k])) r.u = t;
  }
  const counters = { ...(fresh.counters || {}) };
  for (const [k, n] of Object.entries(S.counters || {})) counters[k] = Math.max(counters[k] || 0, n);
  fresh.counters = counters;
  // La conexión con Google Calendar es la de ahora: si volviera la de la copia, se crearía otro calendario.
  fresh.settings = { ...DEFAULT_SETTINGS, ...(fresh.settings || {}), gcal: S.settings.gcal, u: t };
  fresh.backupInfo = S.backupInfo;
  S = fresh;
  ensure();
  commit();
}

// Copias en el propio aparato (las 7 últimas, como mucho una al día).
export async function localSnapshot(force = false) {
  const arr = (await kvGet('localBackups')) || [];
  if (!force && arr[0] && Date.now() - arr[0].ts < 20 * 3600e3) return;
  if (!force && !Object.keys(S.works).length && !Object.keys(S.inbox).length) return;
  arr.unshift({ ts: Date.now(), data: clone(S) });
  await kvSet('localBackups', arr.slice(0, 7));
}
export const localBackups = async () => (await kvGet('localBackups')) || [];

// ── Lecturas básicas ───────────────────────────────────────
export const alive = (o) => Object.values(o || {}).filter((x) => !x.del);
export const round = (n) => Math.round((+n || 0) * 100) / 100;
export const fmtNum = (n) => String(round(n)).replace('.', ',');
export const fmtMoney = (n) => (n === null || n === undefined || n === '' || isNaN(+n) ? '' : (+n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €');

export function putSettings(patch) {
  S.settings = { ...S.settings, ...patch, u: now() };
  applyMenus(S.settings.menus);
  commit();
}

// ── Menús y listas ─────────────────────────────────────────
// Guarda la lista entera de un menú: { id, label, off (oculta), gone (de fábrica, eliminada), … }.
export function putMenu(id, items) {
  const gone = menu(id).base.filter((b) => !items.some((x) => x.id === b.id)).map((b) => ({ ...b, gone: true }));
  const clean = items.map(({ locked, factory, ...x }) => x);
  putSettings({ menus: { ...(S.settings.menus || {}), [id]: [...clean, ...gone] } });
}
export function resetMenu(id) { putMenu(id, [...menu(id).base, ...menuItems(id, S.settings.menus).filter((x) => !x.factory)]); }
// Palabras que se van escribiendo (temáticas, sitios, materiales…). Se guardan en cada obra tal cual: cambiar una la cambia en todas.
const WORD_OF = { themes: ['works', 'list'], styles: ['works', 'list'], tags: ['works', 'list'], collection: ['works'], material: ['variants'], finish: ['variants'], location: ['variants'], makes: ['suppliers', 'list'] };
const wordBase = (key) => (key === 'tags' ? S.settings.tags || [] : S.settings.words?.[key] || (key === 'makes' ? SUPPLIER_MAKES : []));
const putWords = (key, list) => putSettings(key === 'tags' ? { tags: list } : { words: { ...(S.settings.words || {}), [key]: list } });
export function wordItems(key) {
  const [col, list] = WORD_OF[key];
  const n = new Map(wordBase(key).map((x) => [x, 0]));
  const add = (x) => { if (x) n.set(x, (n.get(x) || 0) + 1); };
  for (const r of alive(S[col])) {
    if (key === 'makes') [...new Set([...(r.makes || []), ...(r.offers || []).map((o) => o.what)])].forEach(add);
    else if (list) (r[key] || []).forEach(add); else add(r[key]);
  }
  return [...n.entries()].map(([label, used]) => ({ id: label, label, used })).sort((a, b) => a.label.localeCompare(b.label, 'es'));
}
export function addWord(key, w) { if (!wordItems(key).some((x) => norm(x.label) === norm(w))) putWords(key, [...wordBase(key), w]); }
// to = '' la quita de todas partes. Si «to» ya existe, se juntan.
export function renameWord(key, from, to) {
  if (key === 'makes') renameMake(from, to);
  const [col, list] = WORD_OF[key];
  const t = now();
  const swap = (arr) => [...new Set(arr.map((x) => (x === from ? to : x)).filter(Boolean))];
  for (const r of alive(S[col])) {
    let hit = false;
    if (list && (r[key] || []).includes(from)) { r[key] = swap(r[key]); hit = true; }
    if (!list && r[key] === from) { r[key] = to; hit = true; }
    if (key === 'makes' && (r.offers || []).some((o) => o.what === from)) { r.offers = r.offers.map((o) => (o.what === from ? { ...o, what: to } : o)); hit = true; }
    if (hit) r.u = t;
  }
  if (key === 'location') renamePlace(from, to);
  putWords(key, swap(wordBase(key)));
}
// Cambia un valor de una lista de un tipo de obra (estado, opción de un campo o rol de archivo) y en lo que ya lo usa.
export function renameTypeValue(typeId, where, fieldId, from, to) {
  const t = clone(getType(typeId));
  const n = now();
  const swap = (arr) => [...new Set((arr || []).map((x) => (x === from ? to : x)))];
  const inRec = (r) => {
    const v = r.fields?.[fieldId];
    if (Array.isArray(v) ? !v.includes(from) : v !== from) return;
    r.fields = { ...r.fields, [fieldId]: Array.isArray(v) ? swap(v) : to };
    r.u = n;
  };
  const ws = alive(S.works).filter((w) => w.type === typeId);
  const ids = new Set(ws.map((w) => w.id));
  if (where === 'states') { t.workStates = swap(t.workStates); for (const w of ws) if (w.state === from) { w.state = to; w.u = n; } }
  else if (where === 'roles') { for (const k of ['fileRoles', 'printRoles', 'scanRoles']) if (t[k]) t[k] = swap(t[k]); for (const f of alive(S.files)) if (ids.has(f.workId) && f.role === from) { f.role = to; f.u = n; } }
  else {
    const f = t[where].find((x) => x.id === fieldId);
    if (f.options) f.options = swap(f.options);
    if (f.seed) f.seed = swap(f.seed);
    for (const o of t[where]) if (o.when?.field === fieldId) o.when.not = swap(o.when.not);
    if (where === 'workFields' && t.letterBy?.field === fieldId && from in t.letterBy.map) t.letterBy.map = Object.fromEntries(Object.entries(t.letterBy.map).filter(([k]) => k !== to).map(([k, v]) => [k === from ? to : k, v]));
    if (where === 'workFields') ws.forEach(inRec); else for (const v of alive(S.variants)) if (ids.has(v.workId)) inRec(v);
  }
  putType(t);
}
export function renameSupport(typeId, code, name) {
  const t = clone(getType(typeId));
  const n = now();
  t.supports.find((x) => x.code === code).name = name;
  const ids = new Set(alive(S.works).filter((w) => w.type === typeId).map((w) => w.id));
  const was = getType(typeId).supports.find((x) => x.code === code)?.name;
  for (const v of alive(S.variants)) if (ids.has(v.workId) && v.support === code) { v.supportName = name; v.u = n; }
  for (const o of alive(S.outlets)) if ((o.spaces || []).some((x) => x.fits?.includes(was))) { o.spaces = o.spaces.map((x) => ({ ...x, fits: (x.fits || []).map((k) => (k === was ? name : k)) })); o.u = n; }
  putType(t);
}
// El canal de la tienda propia puede llamarse de otra manera.
export const shopChannel = () => S.settings.shopChannel || 'Tienda propia';
export const isPlatform = (c) => S.settings.channelCfg?.[c]?.platform ?? !(OWN_CHANNELS.includes(c) || c === outletChannel());

// ── Personas ───────────────────────────────────────────────
export const PERSON_COLORS = ['#2f7d5b', '#3f6fb5', '#8a4fa8', '#b08a00', '#b3372b', '#5a6772'];
const hash = (s) => {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
  return (x >>> 0).toString(36);
};
export const people = () => alive(S.people).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name, 'es'));
export const person = (id) => (id && S.people[id] && !S.people[id].del ? S.people[id] : null);
// El identificador sale del nombre: si los dos aparatos crean a la misma persona sin conexión, no se duplica.
export function addPerson(name) {
  const n = String(name || '').trim();
  if (!n) return null;
  const id = 'p-' + hash(norm(n));
  const cur = S.people[id];
  if (cur && !cur.del) return cur;
  const used = new Set(people().map((p) => p.color));
  const color = PERSON_COLORS.find((c) => !used.has(c)) || PERSON_COLORS[0];
  S.people[id] = { id, name: n, color, order: people().length, titular: false, publico: false, u: now() };
  commit();
  return S.people[id];
}
export function putPerson(id, patch) {
  const p = person(id);
  if (!p) return;
  const t = now();
  // Solo puede haber un titular de la tienda.
  if (patch.titular) for (const o of people()) if (o.id !== id && o.titular) { o.titular = false; o.u = t; }
  Object.assign(p, patch, { u: t });
  commit();
}
export function deletePerson(id) {
  S.people[id] = { id, del: true, u: now() };
  commit();
}
export const titular = () => people().find((p) => p.titular) || null;
export const personNames = (ids) => (ids || []).map((id) => person(id)?.name).filter(Boolean).join(' y ');

// ── Tipos (paquetes) ───────────────────────────────────────
// Los de partida viven en el código; los importados o personalizados, en los datos compartidos.
export const getType = (id) => (id && S.types[id] && !S.types[id].del ? withNew(S.types[id]) : BUILTIN_TYPES[id] || null);
// Un tipo de fábrica cambiado por vosotros recibe también los productos que traiga una versión nueva (los que no queráis se ocultan).
const grown = new WeakMap();
function withNew(t) {
  const miss = t.packVersion ? [] : (BUILTIN_TYPES[t.id]?.supports || []).filter((x) => !(t.supports || []).some((y) => y.code === x.code));
  if (!miss.length) return t;
  if (!grown.has(t)) grown.set(t, { ...t, supports: [...(t.supports || []), ...miss] });
  return grown.get(t);
}
export function types() {
  const map = { ...BUILTIN_TYPES };
  for (const t of alive(S.types)) map[t.id] = withNew(t);
  return Object.values(map);
}
// Guarda un tipo importado o editado (los de partida quedan como «personalizados»).
export function putType(def) {
  const t = now();
  const prev = S.types[def.id];
  S.types[def.id] = { ...clone(def), c: prev && !prev.del ? prev.c || t : t, u: t };
  commit();
}
// Quita la versión guardada: un tipo de partida vuelve al de fábrica; uno importado desaparece.
export function resetType(id) { S.types[id] = { id, del: true, u: now() }; commit(); }
// Campos visibles en la ficha: los ocultos («retirados») solo se ven si tienen algún valor.
// Los que dependen de otro campo («when»), solo si les toca o si ya tienen algo.
const hasVal = (v) => v !== undefined && v !== '' && v !== null && !(Array.isArray(v) && !v.length);
const applies = (f, values) => !f.when || (hasVal(values?.[f.when.field]) && !f.when.not.includes(values[f.when.field]));
export const shownFields = (list, values) => (list || []).filter((f) => (!f.hidden && applies(f, values)) || hasVal(values?.[f.id]));
// ¿Hay campos que aparecen o desaparecen según este?
export const drivesFields = (list, id) => (list || []).some((f) => f.when?.field === id);
export const supportOf = (type, code) => (type?.supports || []).find((s) => s.code === code) || null;

// ── Códigos ────────────────────────────────────────────────
export function letterFor(typeId, fields) {
  const t = getType(typeId);
  if (!t) return null;
  if (t.letterBy) return t.letterBy.map[(fields || {})[t.letterBy.field]] || t.letter;
  return t.letter;
}
const codeNum = (code) => +String(code || '').replace(/^[A-Z]+/, '').split('-')[0] || 0;
const codeLetter = (code) => (String(code || '').match(/^[A-Z]+/) || [''])[0];
function nextCode(letter) {
  let max = S.counters[letter] || 0;
  for (const w of Object.values(S.works)) if (w.code && codeLetter(w.code) === letter) max = Math.max(max, codeNum(w.code));
  S.counters[letter] = max + 1;
  return letter + String(max + 1).padStart(3, '0');
}
function recodeVariants(w, t) {
  const used = new Set();
  for (const v of variantsOf(w.id)) {
    let code = `${w.code}-${v.support || 'VAR'}`;
    let n = 2;
    while (used.has(code)) code = `${w.code}-${v.support || 'VAR'}${n++}`;
    used.add(code);
    if (v.code !== code) { v.code = code; v.u = t; }
  }
}
// Si dos aparatos sin conexión dieron el mismo código a dos obras, la más nueva recibe el siguiente número.
// Es determinista: los dos aparatos llegan al mismo resultado.
function fixCodes() {
  const by = new Map();
  for (const w of alive(S.works)) {
    if (!w.code) continue;
    if (!by.has(w.code)) by.set(w.code, []);
    by.get(w.code).push(w);
  }
  let changed = false;
  for (const [code, arr] of [...by.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (arr.length < 2) continue;
    arr.sort((a, b) => (a.c || 0) - (b.c || 0) || String(a.id).localeCompare(String(b.id)));
    for (const w of arr.slice(1)) {
      const t = now();
      w.code = nextCode(codeLetter(code));
      w.u = t;
      recodeVariants(w, t);
      changed = true;
    }
  }
  for (const w of Object.values(S.works)) {
    if (!w.code) continue;
    const l = codeLetter(w.code);
    if ((S.counters[l] || 0) < codeNum(w.code)) S.counters[l] = codeNum(w.code);
  }
  return changed;
}

// ── Obras ──────────────────────────────────────────────────
export const getWork = (id) => (id && S.works[id] && !S.works[id].del ? S.works[id] : null);
export const works = () => alive(S.works).filter((w) => !w.trashed);
export const isPersonal = (w) => w?.sell === 'no';
export const trashedWorks = () => alive(S.works).filter((w) => w.trashed).sort((a, b) => b.trashed - a.trashed);
export const workTitle = (w) => w.name || '(sin nombre)';

export const WORK_LABELS = {
  name: 'Nombre', type: 'Tipo', code: 'Código', authors: 'Autor', owners: 'Encargado', state: 'Estado', dest: 'Destino',
  sell: 'Tienda o personal', date: 'Fecha de creación', themes: 'Temática', styles: 'Estilo', collection: 'Colección',
  tags: 'Etiquetas', review: 'Revisar', descInt: 'Descripción interna', descEs: 'Descripción para la venta (castellano)',
  descCa: 'Descripción para la venta (catalán)', descEn: 'Descripción para la venta (inglés)', nameCa: 'Nombre en catalán', nameEn: 'Nombre en inglés', cover: 'Foto principal', next: 'Próximo paso', nextAt: 'Fecha del próximo paso', notes: 'Notas',
  rights: 'Derechos cedidos', trashed: 'Papelera', imported: 'Pendiente de revisar (importada)',
};

export function createWork(data = {}) {
  const t = now();
  const type = getType(data.type);
  const w = {
    id: uid(), c: t, u: t, by: actor, eb: actor,
    name: String(data.name || '').trim(), type: type?.id || null, code: null,
    authors: data.authors || (actor ? [actor] : []), owners: data.owners || [],
    state: (data.state && type?.workStates?.includes(data.state) ? data.state : type?.workStates?.[0]) || 'Idea', dest: '', sell: data.sell || '',
    date: data.date || ymd(), themes: [...(data.themes || [])], styles: [], collection: '', tags: [],
    review: data.review || null, descInt: data.descInt || '', descEs: '', descCa: '', descEn: '', next: '', notes: data.notes || '',
    cover: null, rights: null, fields: { ...(data.fields || {}) }, origin: data.origin || null,
  };
  if (type) w.code = nextCode(letterFor(type.id, w.fields));
  S.works[w.id] = w;
  addLog(w.id, [{ f: '_new', label: 'Obra creada', old: null, val: w.code || workTitle(w) }], t);
  commit();
  return w;
}

const show = (v) => {
  if (v === null || v === undefined || v === '') return '';
  if (Array.isArray(v)) return v.map((x) => (Array.isArray(x?.values) ? x.values.map((y) => y.name).join(', ') : person(x)?.name || x)).filter((x) => x !== '').join(', ');
  if (typeof v === 'object') return v.on !== undefined ? (v.on ? 'Sí' + (v.note ? ': ' + v.note : '') : 'No') : v.ceded !== undefined ? (v.ceded ? 'Sí' + (v.date ? ' (' + v.date + ')' : '') : 'No') : Object.values(v).every((x) => x && typeof x === 'object' && 'price' in x) ? [...new Set(Object.values(v).filter((x) => !x.off && hasNum(x.price)).map((x) => +x.price))].sort((a, b) => a - b).map(fmtMoney).join(', ') : JSON.stringify(v);
  if (v === true) return 'Sí';
  if (v === false) return 'No';
  return String(v);
};

// Cambia campos de una obra. «patch.fields» lleva solo los campos del tipo que cambian.
export function updateWork(id, patch, { log = true } = {}) {
  const w = getWork(id);
  if (!w) return null;
  const t = now();
  const changes = [];
  let touched = false;
  const { fields, ...rest } = patch;
  for (const [k, v] of Object.entries(rest)) {
    if (eq(w[k], v)) continue;
    if (WORK_LABELS[k]) changes.push({ f: k, label: WORK_LABELS[k], old: clone(w[k] ?? null), val: clone(v ?? null) });
    w[k] = v;
    touched = true;
  }
  if (fields) {
    const type = getType(rest.type || w.type);
    w.fields = { ...(w.fields || {}) };
    for (const [k, v] of Object.entries(fields)) {
      if (eq(w.fields[k], v)) continue;
      const def = (type?.workFields || []).find((f) => f.id === k);
      changes.push({ f: 'fields.' + k, label: def?.label || k, old: clone(w.fields[k] ?? null), val: clone(v ?? null) });
      if (v === '' || v === null || v === undefined) delete w.fields[k]; else w.fields[k] = v;
      touched = true;
    }
  }
  if (!touched) return w;
  // Tipo u origen nuevos: puede cambiar la letra del código y los pasos del estado.
  const type = getType(w.type);
  if (type) {
    const letter = letterFor(type.id, w.fields);
    if (!w.code || codeLetter(w.code) !== letter) {
      const old = w.code;
      w.code = nextCode(letter);
      changes.push({ f: 'code', label: 'Código', old, val: w.code });
      recodeVariants(w, t);
    }
    if (!type.workStates.includes(w.state)) w.state = type.workStates[0];
  }
  w.u = t;
  w.eb = actor;
  if (log) addLog(id, changes, t);
  commit();
  return w;
}

export function trashWork(id) { updateWork(id, { trashed: now() }); }
export function restoreWork(id) { updateWork(id, { trashed: null }); }
// Borrado definitivo: la obra, sus variantes y sus archivos desaparecen de la app.
// Su carpeta de Drive va a la papelera de Drive (recuperable allí 30 días).
export function purgeWork(id) {
  const w = getWork(id);
  if (!w) return;
  const t = now();
  meta.driveTrash = meta.driveTrash || [];
  if (w.folderId) meta.driveTrash.push(w.folderId);
  for (const v of alive(S.variants)) if (v.workId === id) S.variants[v.id] = { id: v.id, del: true, u: t };
  for (const f of alive(S.files)) if (f.workId === id) { if (f.driveId && !w.folderId) meta.driveTrash.push(f.driveId); S.files[f.id] = { id: f.id, del: true, u: t }; }
  for (const m of alive(S.moves)) if (m.variantId && S.variants[m.variantId]?.del) S.moves[m.id] = { id: m.id, del: true, u: t };
  for (const l of alive(S.log)) if (l.ref === id) S.log[l.id] = { id: l.id, del: true, u: t };
  // Lo que costaron sus muestras se gastó igual: queda como gasto, para que las cuentas no cambien. Las ventas no se tocan.
  for (const x of alive(S.samples)) {
    if (x.workId !== id || !(+x.cost > 0)) continue;
    const eid = 'muestra-' + x.id;
    S.expenses[eid] = { ...blankExpense(), id: eid, c: t, u: t, by: actor, date: x.ordered || ymd(new Date(x.c || t)), concept: `Muestra de ${[w.code, w.name].filter(Boolean).join(' ') || 'una obra eliminada'}`, cat: 'muestras', supplier: x.supplier || '', amount: +x.cost, paidBy: x.paidBy || '' };
  }
  for (const k of ['samples', 'asks']) for (const r of alive(S[k])) if (r.workId === id) S[k][r.id] = { id: r.id, del: true, u: t };
  S.works[id] = { id, del: true, u: t };
  commit();
}

// Una copia es otro producto: hereda la sección, pero no el enlace ni las ventas del original.
const copyShop = (x) => (x ? { on: !!x.on, sec: x.sec || '', limited: !!x.limited } : undefined);

export function duplicateWork(id) {
  const src = getWork(id);
  if (!src) return null;
  const w = createWork({ name: src.name ? src.name + ' (copia)' : '', type: src.type, fields: clone(src.fields || {}), authors: [...(src.authors || [])], owners: [...(src.owners || [])] });
  Object.assign(w, { themes: [...(src.themes || [])], styles: [...(src.styles || [])], collection: src.collection || '', tags: [...(src.tags || [])], descInt: src.descInt || '' });
  for (const v of variantsOf(id)) {
    const { id: _i, code: _c, u: _u, workId: _w, ...rest } = clone(v);
    const nv = { ...rest, id: uid(), workId: w.id, u: now(), state: 'Borrador', url: '', shop: copyShop(rest.shop), holds: [] };
    S.variants[nv.id] = nv;
    seedMoves(S);
  }
  recodeVariants(w, now());
  commit();
  return w;
}

// ── Historial ──────────────────────────────────────────────
// Los cambios seguidos de la misma persona en la misma ficha (10 min) se agrupan en una entrada.
function addLog(ref, changes, t) {
  if (!changes.length) return;
  const last = alive(S.log).filter((l) => l.ref === ref && l.by === actor).sort((a, b) => b.at - a.at)[0];
  if (last && t - last.at < 10 * 60e3) {
    for (const ch of changes) {
      const prev = last.changes.find((x) => x.f === ch.f);
      if (prev) prev.val = ch.val; else last.changes.push(ch);
    }
    last.changes = last.changes.filter((x) => !eq(x.old, x.val) || x.f === '_new');
    last.at = t;
    last.u = t;
    return;
  }
  const id = uid();
  S.log[id] = { id, ref, by: actor, at: t, changes, u: t };
}
export const logOf = (ref) => alive(S.log).filter((l) => l.ref === ref && l.changes?.length).sort((a, b) => b.at - a.at);
export const showValue = show;

// ── Productos (en los datos, «variants») ──────────────────────────────────────────────
export const getVariant = (id) => (id && S.variants[id] && !S.variants[id].del ? S.variants[id] : null);
export const variantsOf = (workId) => alive(S.variants).filter((v) => v.workId === workId).sort((a, b) => (a.c || 0) - (b.c || 0));

export const VARIANT_LABELS = {
  support: 'Tipo de producto', label: 'Versión', material: 'Material', finish: 'Acabado', price: 'Precio', vat: 'IVA', qty: 'Cantidad',
  onDemand: 'Bajo demanda', location: 'Ubicación', lowAt: 'Avisar cuando queden', channels: 'Canales', costMat: 'Coste de material', hours: 'Horas de mano de obra',
  method: 'Método de producción', scal: 'Escalabilidad', phase: 'Fase del diseño', state: 'Estado', noDto: 'Fuera de los descuentos generales', opts: 'Variantes', combos: 'Precios por variante', url: 'Enlace', ready: 'Ficha lista',
};

// IVA propuesto: 10 % si es un original o pieza hecha a mano y su único autor es el titular de la tienda; 21 % en lo demás.
export function proposedVat(w, sup) {
  const tit = titular();
  const a = w.authors || [];
  return sup?.original && tit && a.length === 1 && a[0] === tit.id ? 10 : 21;
}

export function createVariant(workId, supportCode, data = {}) {
  const w = getWork(workId);
  if (!w) return null;
  const type = getType(w.type);
  const sup = supportOf(type, supportCode);
  const t = now();
  const v = {
    id: uid(), c: t, u: t, workId, support: supportCode || 'VAR', supportName: sup?.name || 'Producto', code: '',
    label: '', material: '', finish: '', price: null, vat: proposedVat(w, sup), qty: sup?.onDemand ? null : sup?.qty ?? null,
    onDemand: !!sup?.onDemand, location: '', channels: [], costMat: null, hours: null,
    method: sup?.method || (type?.handmade ? 'unica' : 'digital'), scal: null, state: 'Borrador', url: '',
    ready: { fotos: false, ficha: false, gpsr: false }, fields: {}, ...data,
  };
  mirror(v);
  S.variants[v.id] = v;
  seedMoves(S);
  recodeVariants(w, t);
  addLog(workId, [{ f: '_newvar', label: 'Producto creado', old: null, val: v.code }], t);
  commit();
  return v;
}

export function updateVariant(id, patch) {
  const v = getVariant(id);
  if (!v) return null;
  const w = getWork(v.workId);
  const type = getType(w?.type);
  const t = now();
  const changes = [];
  let dirty = false;
  const { fields, ...rest } = patch;
  const count = hasNum(rest.qty) && !eq(v.qty, rest.qty) ? Math.max(0, +rest.qty) : null;
  if (count !== null) delete rest.qty;
  for (const [k, val] of Object.entries(rest)) {
    if (eq(v[k], val)) continue;
    if (VARIANT_LABELS[k]) changes.push({ f: `v.${id}.${k}`, label: `${v.code} · ${VARIANT_LABELS[k]}`, old: clone(v[k] ?? null), val: clone(val ?? null) });
    v[k] = val;
    dirty = true;
  }
  // Cambiar la cantidad a mano es un recuento: queda en el historial de existencias.
  if (count !== null) {
    const was = v.qty ?? null;
    if (was === null) { v.qty = count; seedMoves(S); }
    recount(id);
    if (!eq(v.qty, count) || !S.moves['ini-' + id]) setCount(id, count);
    changes.push({ f: `v.${id}.qty`, label: `${v.code} · ${VARIANT_LABELS.qty}`, old: was, val: count });
    v.qty = count;
  }
  if (fields) {
    v.fields = { ...(v.fields || {}) };
    for (const [k, val] of Object.entries(fields)) {
      if (eq(v.fields[k], val)) continue;
      const def = anyField(type, v.support, k);
      changes.push({ f: `v.${id}.fields.${k}`, label: `${v.code} · ${def?.label || k}`, old: clone(v.fields[k] ?? null), val: clone(val ?? null) });
      if (val === '' || val === null || val === undefined) delete v.fields[k]; else v.fields[k] = val;
    }
  }
  if (!changes.length && !dirty) return v;
  mirror(v);
  if ('support' in rest) {
    const sup = supportOf(type, v.support);
    v.supportName = sup?.name || v.supportName;
    if (w) recodeVariants(w, t);
  }
  v.u = t;
  if (w) addLog(w.id, changes, t);
  commit();
  return v;
}

// Datos de la tienda online de una variante (ver shop.js). No van al historial: son de enlace entre programas.
export function updateShop(id, patch) {
  const v = getVariant(id);
  if (!v) return null;
  const next = { ...(v.shop || {}), ...patch };
  if (eq(v.shop || {}, next)) return v;
  v.shop = next;
  v.u = now();
  commit();
  return v;
}
// Si ya no queda ninguna unidad de nada, la obra pasa a destino «vendida».
export function markSoldOut(workId) {
  const w = getWork(workId);
  const counted = variantsOf(workId).filter((x) => !x.onDemand && x.qty !== null && x.qty !== undefined);
  if (w && !w.dest && counted.length && counted.every((x) => +x.qty === 0) && !variantsOf(workId).some((x) => x.onDemand)) updateWork(w.id, { dest: 'vendida' });
}

export function deleteVariant(id) {
  const v = getVariant(id);
  if (!v) return null;
  const copy = clone(v);
  const t = now();
  S.variants[id] = { id, del: true, u: t };
  addLog(v.workId, [{ f: '_delvar', label: 'Producto eliminado', old: v.code, val: null }], t);
  commit();
  return copy;
}
export function restoreVariant(copy) {
  S.variants[copy.id] = { ...copy, u: now() };
  commit();
}
export function duplicateVariant(id) {
  const v = getVariant(id);
  if (!v) return null;
  const w = getWork(v.workId);
  const t = now();
  const nv = { ...clone(v), id: uid(), c: t, u: t, state: 'Borrador', url: '', shop: copyShop(v.shop), holds: [] };
  S.variants[nv.id] = nv;
  seedMoves(S);
  if (w) recodeVariants(w, t);
  commit();
  return nv;
}
// «Vendida una»: resta 1; al llegar a 0 en todas las variantes con cantidad, la obra pasa a destino «vendida».
// Botón «Vendida una»: baja las existencias y apunta la venta en Economía.
export function sellOne(id, combo = '') {
  const v = getVariant(id);
  if (!v || (!v.onDemand && !(+v.qty > 0))) return null;
  return addSale({ variantId: id, ...(combo ? { combo } : {}) });
}

export const scalOf = (v) => v.scal || METHODS[v.method]?.scal || '';
// Margen de una variante en un canal:
//   precio sin IVA − material − horas × tarifa − comisión del canal − envío − reserva para devoluciones.
// La comisión en % se calcula sobre lo que paga el cliente (precio con IVA). Sin canal, no hay comisión ni envío.
export function marginOf(v, channel = null) {
  if (v.price === null || v.price === undefined || v.price === '' || isNaN(+v.price)) return null;
  const s = S.settings;
  const vat = (+v.vat || 0) / 100;
  const net = s.priceWithVat ? +v.price / (1 + vat) : +v.price;
  const gross = net * (1 + vat);
  const rate = +s.hourRate || 0;
  const mat = +v.costMat || 0;
  const labor = (+v.hours || 0) * rate;
  const cfg = (channel && s.channelCfg?.[channel]) || {};
  const fee = gross * ((+cfg.pct || 0) / 100) + (+cfg.fixed || 0);
  const ship = +cfg.ship || 0;
  const reserve = net * ((+s.reserve || 0) / 100);
  const m = net - mat - labor - fee - ship - reserve;
  const pct = net > 0 ? Math.round((m / net) * 100) : 0;
  return {
    channel, gross: round(gross), net: round(net), mat: round(mat), labor: round(labor), fee: round(fee), ship: round(ship), reserve: round(reserve),
    cost: round(mat + labor), margin: round(m), pct, level: pct >= (+s.marginGood || 30) ? 'good' : pct >= (+s.marginMid || 10) ? 'mid' : 'bad',
    hoursIgnored: !!(+v.hours > 0 && !rate),
  };
}
// Un margen por cada canal donde se vende (o uno solo, sin comisiones, si todavía no tiene canal). Con el descuento que haya
// hoy; con full, sin él.
export function marginsOf(v, { full = false } = {}) {
  const of = (x, c) => { const y = full ? x : cutPrice(x, c), m = marginOf(y, c); return m && y.dto ? { ...m, dto: y.dto } : m; };
  const chs = (v.channels || []).filter((c) => (S.settings.channels || []).includes(c));
  // Con variantes, el de la combinación que deja menos.
  const one = (c) => (hasOpts(v) ? eachCombo(v).map((x) => of(x.v, c)).filter(Boolean).sort((a, b) => a.pct - b.pct)[0] : of(v, c));
  return (chs.length ? chs : [null]).map(one).filter(Boolean);
}
// El peor margen de la variante: es el que conviene vigilar.
export const worstMargin = (v) => marginsOf(v).sort((a, b) => a.pct - b.pct)[0] || null;
// Cambia el nombre de un canal en todas las variantes que lo usan.
export function renameChannel(from, to) {
  const t = now();
  for (const v of alive(S.variants)) {
    if (!(v.channels || []).includes(from)) continue;
    v.channels = [...new Set(v.channels.map((c) => (c === from ? to : c)))];
    v.u = t;
  }
  for (const x of alive(S.sales)) if (x.channel === from) { x.channel = to; x.u = t; }
  for (const x of alive(S.discounts)) if (x.channels?.includes(from)) { x.channels = [...new Set(x.channels.map((c) => (c === from ? to : c)))]; x.u = t; }
  if (from === shopChannel()) S.settings.shopChannel = to;
  if (from === outletChannel()) S.settings.outletChannel = to;
}

// ── Archivos (fotos y adjuntos) ────────────────────────────
export const getFile = (id) => (id && S.files[id] && !S.files[id].del ? S.files[id] : null);
const liveFiles = () => alive(S.files).filter((f) => !f.trashed);
export const photosOf = (workId) => liveFiles().filter((f) => f.workId === workId && f.kind === 'photo' && !(f.sampleId && getSample(f.sampleId)) && !(f.variantId && getVariant(f.variantId))).sort((a, b) => (a.c || 0) - (b.c || 0));
export const samplePhotos = (sampleId) => liveFiles().filter((f) => f.sampleId === sampleId && f.kind === 'photo').sort((a, b) => (a.c || 0) - (b.c || 0));
export const attachmentsOf = (workId) => liveFiles().filter((f) => f.workId === workId && f.kind === 'file').sort((a, b) => (a.c || 0) - (b.c || 0));
export const inboxPhotos = (inboxId) => liveFiles().filter((f) => f.inboxId === inboxId).sort((a, b) => (a.c || 0) - (b.c || 0));
export const trashedFiles = () => alive(S.files).filter((f) => f.trashed).sort((a, b) => b.trashed - a.trashed);
export function coverOf(w) {
  const ph = photosOf(w.id);
  return ph.find((f) => f.id === w.cover) || ph[0] || null;
}
export function addFile(rec) {
  const t = now();
  const f = { id: rec.id || uid(), c: t, u: t, by: actor, driveId: null, ...rec };
  S.files[f.id] = f;
  if (f.workId) {
    const w = getWork(f.workId);
    if (w) { w.u = t; if (f.kind === 'photo' && !w.cover && !f.sampleId && !f.variantId) w.cover = f.id; }
    addLog(f.workId, [{ f: '_file', label: f.sampleId ? 'Foto de muestra añadida' : f.kind === 'photo' ? 'Foto añadida' : 'Archivo añadido', old: null, val: f.orig || f.name || '' }], t);
  }
  commit();
  return f;
}
export function updateFile(id, patch, { local = true } = {}) {
  const f = getFile(id);
  if (!f) return;
  Object.assign(f, patch, { u: now() });
  commit({ local });
}
export function trashFile(id) {
  const f = getFile(id);
  if (!f) return;
  const t = now();
  f.trashed = t;
  f.u = t;
  const w = getWork(f.workId);
  if (w && w.cover === id) { w.cover = null; w.u = t; }
  if (f.workId) addLog(f.workId, [{ f: '_file', label: f.kind === 'photo' ? 'Foto eliminada' : 'Archivo eliminado', old: f.orig || f.name || '', val: null }], t);
  commit();
}
export function restoreFile(id) { const f = getFile(id); if (f) { f.trashed = null; f.u = now(); if (f.webSlot) f.webAt = f.u; commit(); } }

// ── Web ────────────────────────────────────────────────────
// Un registro por texto cambiado: { id, es, ca, en, prev, old }. «old»: idiomas por repasar, porque el castellano cambió después. Las fotos son archivos normales con «webSlot».
export const webText = (id) => (S.web[id] && !S.web[id].del ? S.web[id] : null);
export function setWebText(id, { es = '', ca = '', en = '' }) {
  const cur = webText(id), txt = { ca, en };
  if ((cur?.es || '') === es && (cur?.ca || '') === ca && (cur?.en || '') === en) return;
  const old = ['ca', 'en'].filter((l) => txt[l] && txt[l] === (cur?.[l] || '') && ((cur?.es || '') !== es || cur?.old?.includes(l)));
  // Se guardan las cinco versiones anteriores.
  const prev = [{ es: cur?.es || '', ca: cur?.ca || '', en: cur?.en || '', at: cur?.u || now(), by: cur?.by || null }, ...(cur?.prev || [])].slice(0, 5);
  S.web[id] = { id, es, ca, en, ...(old.length ? { old } : {}), by: actor, prev: cur ? prev : [], u: now() };
  commit();
}
export const webPhoto = (slot) => liveFiles().filter((f) => f.webSlot === slot).sort((a, b) => (b.webAt || b.c || 0) - (a.webAt || a.c || 0))[0] || null;
export const webPhotos = () => liveFiles().filter((f) => f.webSlot);
export function purgeFile(id) {
  const f = getFile(id);
  if (!f) return;
  meta.driveTrash = meta.driveTrash || [];
  if (f.driveId) meta.driveTrash.push(f.driveId);
  S.files[id] = { id, del: true, u: now() };
  commit();
}

// ── Muestras ───────────────────────────────────────────────
// Una muestra es una prueba física de una variante (una camiseta pedida al proveedor, una placa de esmalte…):
// cuándo se pidió y llegó, cuánto costó, cómo salió, cómo aguanta los lavados y qué se decide.
export const SAMPLE_LABELS = {
  ordered: 'Fecha de pedido', eta: 'Llegada prevista', received: 'Fecha de recepción', supplier: 'Proveedor', garment: 'Prenda', prod: 'Producción',
  color: 'Color', size: 'Talla', cost: 'Coste con envío', print: 'Impresión al recibir', wash5: 'Tras 5 lavados',
  wash10: 'Tras 10 lavados', fit: 'Tallaje', vsRef: 'Frente a la serigrafía', decision: 'Decisión', notes: 'Notas',
};
export const getSample = (id) => (id && S.samples[id] && !S.samples[id].del ? S.samples[id] : null);
export const allSamples = () => alive(S.samples).filter((x) => getWork(x.workId)).sort((a, b) => String(b.ordered || '').localeCompare(String(a.ordered || '')) || (b.c || 0) - (a.c || 0));
export const samplesOf = (variantId) => allSamples().filter((x) => x.variantId === variantId);
export const samplesOfWork = (workId) => allSamples().filter((x) => x.workId === workId);
// Días entre el pedido y la llegada.
export function deliveryDays(x) {
  if (!x.ordered || !x.received) return null;
  const d = Math.round((Date.parse(x.received) - Date.parse(x.ordered)) / 864e5);
  return isNaN(d) || d < 0 ? null : d;
}
export const decisionName = (d) => DECISIONS.find((x) => x[0] === d)?.[1] || '';

// El estado del producto avanza solo con sus muestras (se apaga en Ajustes › Productos).
const autoState = () => S.settings.autoState !== false;
export function createSample(variantId, data = {}) {
  const v = getVariant(variantId);
  if (!v) return null;
  const t = now();
  const x = {
    id: uid(), c: t, u: t, by: actor, workId: v.workId, variantId,
    ordered: ymd(), received: '', supplier: v.fields?.proveedor || '', garment: v.fields?.prenda || '', prod: v.fields?.produccion || '',
    color: [].concat(v.fields?.colores || []).length === 1 ? [].concat(v.fields.colores)[0] : '', size: v.fields?.medidas || '', cost: null, print: null, wash5: null, wash10: null, fit: '', vsRef: '', decision: '', notes: '',
    ...data,
  };
  S.samples[x.id] = x;
  if (autoState() && v.state === 'Borrador') { v.state = 'Muestra pedida'; v.u = t; }
  addLog(v.workId, [{ f: '_sample', label: `Muestra pedida (${v.code})`, old: null, val: [x.supplier, x.prod].filter(Boolean).join(' · ') || x.ordered }], t);
  commit();
  return x;
}
export function updateSample(id, patch) {
  const x = getSample(id);
  if (!x) return null;
  const t = now();
  let changed = false;
  for (const [k, val] of Object.entries(patch)) {
    if (eq(x[k], val)) continue;
    if (k === 'decision' && val) addLog(x.workId, [{ f: '_sample', label: `Muestra de ${getVariant(x.variantId)?.code || 'un producto'}`, old: null, val: decisionName(val) }], t);
    if (k === 'received' && val && !x.received) addLog(x.workId, [{ f: '_sample', label: `Muestra recibida (${getVariant(x.variantId)?.code || ''})`, old: null, val }], t);
    if (k === 'decision' && val === 'aprobada' && autoState()) { const v = getVariant(x.variantId); if (v && ['Borrador', 'Muestra pedida'].includes(v.state)) { v.state = 'Aprobada'; v.u = t; } }
    x[k] = val;
    changed = true;
  }
  if (!changed) return x;
  x.u = t;
  commit();
  return x;
}
// Eliminar una muestra lleva también sus fotos a la papelera. Devuelve una copia para «Deshacer».
export function deleteSample(id) {
  const x = getSample(id);
  if (!x) return null;
  const copy = clone(x);
  const t = now();
  const photos = samplePhotos(id).map((f) => f.id);
  for (const fid of photos) { S.files[fid].trashed = t; S.files[fid].u = t; }
  S.samples[id] = { id, del: true, u: t };
  { const v = getVariant(x.variantId); if (autoState() && v?.state === 'Muestra pedida' && !samplesOf(v.id).length) { v.state = 'Borrador'; v.u = t; } }
  addLog(x.workId, [{ f: '_sample', label: 'Muestra eliminada', old: null, val: getVariant(x.variantId)?.code || '' }], t);
  commit();
  return { copy, photos };
}
export function restoreSample({ copy, photos = [] }) {
  const t = now();
  S.samples[copy.id] = { ...copy, u: t };
  for (const fid of photos) if (S.files[fid] && !S.files[fid].del) { S.files[fid].trashed = null; S.files[fid].u = t; }
  commit();
}

// ── Economía: ventas y gastos ──────────────────────────────
// Una venta guarda lo cobrado en total (con IVA) y una copia del código y el nombre, por si la obra desaparece.
//   fee, ship  comisión y envío a vuestro cargo · cost  material o producción · costIn  ese coste cuenta como gasto
//   stock      unidades que se han restado de las existencias, para devolverlas si se elimina la venta
//   order, imp número de pedido de la tienda y lo que decía el archivo, para no contar dos veces la misma venta
export const getSale = (id) => (id && S.sales[id] && !S.sales[id].del ? S.sales[id] : null);
export const allSales = () => alive(S.sales).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.c || 0) - (a.c || 0));
export const getExpense = (id) => (id && S.expenses[id] && !S.expenses[id].del ? S.expenses[id] : null);
export const allExpenses = () => alive(S.expenses).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.c || 0) - (a.c || 0));
// Todas las muestras con coste, también las de obras que están en la papelera: ese dinero ya se gastó.
export const paidSamples = () => alive(S.samples).filter((x) => +x.cost > 0);
export const receiptsOf = (id) => liveFiles().filter((f) => f.ecoId === id).sort((a, b) => (a.c || 0) - (b.c || 0));
const hasNum = (x) => x !== null && x !== undefined && x !== '' && !isNaN(+x);

const goodsOf = (x) => {
  const v0 = getVariant(x.variantId), v = v0 && x.combo ? asCombo(v0, x.combo) : v0;
  const o = getOutlet(x.outletId), unit = v ? marginOf(cutPrice(v, o ? outletChannel() : x.channel || null, x.date || ymd()))?.gross ?? null : null;
  const gross = unit === null ? null : round(unit * x.units);
  return { amount: o ? outletGross(o, gross) : gross, cost: v && hasNum(v.costMat) ? round(+v.costMat * x.units) : null };
};
export function channelCosts(amount, channel) {
  const c = (channel && S.settings.channelCfg?.[channel]) || {};
  return { fee: round((+amount || 0) * ((+c.pct || 0) / 100) + (+c.fixed || 0)), ship: round(+c.ship || 0) };
}
// Lo que se queda quien vende: la comisión de la tienda física o la del canal.
const sellCosts = (x, amount, channel) => { const o = getOutlet(x.outletId); return o ? { fee: outletFee(o, amount), ship: 0 } : channelCosts(amount, channel); };
// Una venta ha cambiado: la cantidad se vuelve a contar desde el historial. Al agotarse todo, la obra pasa a «Vendida»; al devolver, deja de estarlo.
function moveStock(variantId) {
  const v = getVariant(variantId);
  if (!v || v.onDemand || !hasNum(v.qty)) return;
  const before = +v.qty;
  recount(v.id);
  if (+v.qty === before) return;
  v.u = now();
  afterStock(v.id, before);
}
export function addSale(data = {}, { stock = true } = {}) {
  const v = getVariant(data.variantId);
  const w = v ? getWork(v.workId) : null;
  const t = now();
  const chs = (v?.channels || []).filter((c) => (S.settings.channels || []).includes(c));
  const x = {
    id: uid(), c: t, u: t, by: actor, date: ymd(), variantId: null, workId: w?.id || null, code: v?.code || '', name: w ? workTitle(w) : '',
    units: 1, amount: null, vat: v ? +v.vat || 0 : 21, channel: chs.length === 1 ? chs[0] : '', fee: null, ship: null, cost: null, costIn: !!v?.onDemand,
    order: '', stock: 0, place: '', owed: false, got: null, dueAt: '', paidAt: '', paidTo: '', notes: '', ...data,
  };
  if (!('owed' in data)) x.owed = paysLater(x.channel);
  const g = goodsOf(x);
  if (!('amount' in data)) x.amount = g.amount;
  if (!('cost' in data)) x.cost = g.cost;
  const c = sellCosts(x, x.amount, x.channel);
  if (!('fee' in data)) x.fee = c.fee;
  if (!('ship' in data)) x.ship = c.ship;
  if (stock && v && !v.onDemand && +v.qty > 0) { x.stock = Math.min(x.units, +v.qty); if (!('place' in data)) x.place = pickPlace(v.id, x.stock); }
  S.sales[x.id] = x;
  if (w) addLog(w.id, [{ f: '_sale:' + x.id, label: `Venta apuntada (${x.code})`, old: null, val: [comboLabel(v, x.combo), x.units > 1 ? `${x.units} unidades` : '', fmtMoney(x.amount), x.channel].filter(Boolean).join(' · ') || x.date }], t);
  if (x.stock) moveStock(x.variantId);
  commit();
  return x;
}
// Al cambiar unidades, importe o canal se recalcula lo que siga siendo automático; lo escrito a mano se respeta.
export function updateSale(id, patch) {
  const x = getSale(id);
  if (!x) return null;
  const old = clone(x);
  const nx = { ...x, ...patch };
  const moved = (nx.outletId || '') !== (old.outletId || '');
  if (nx.units !== old.units || (nx.combo || '') !== (old.combo || '') || moved || nx.channel !== old.channel || nx.date !== old.date) {
    const g0 = goodsOf(old), g1 = goodsOf(nx);
    for (const k of ['amount', 'cost']) if (!(k in patch) && eq(old[k], g0[k])) nx[k] = g1[k];
    const v = getVariant(x.variantId);
    const extra = nx.units - old.units;
    let move = 0;
    if (extra > 0 && old.stock && old.stock === old.units && v) move = Math.min(extra, old.outletId && old.place ? Math.max(0, placesOf(v.id).find((p) => p.place === old.place)?.n || 0) : +v.qty || 0);
    if (extra < 0) move = -Math.max(0, old.stock - nx.units);
    nx.stock = (old.stock || 0) + move;
  }
  if (!eq(nx.amount, old.amount) || nx.channel !== old.channel || moved) {
    const c0 = sellCosts(old, old.amount, old.channel), c1 = sellCosts(nx, nx.amount, nx.channel);
    for (const k of ['fee', 'ship']) if (!(k in patch) && eq(+old[k] || 0, c0[k])) nx[k] = c1[k];
  }
  if (nx.channel !== old.channel && !('owed' in patch) && !old.paidAt && !!old.owed === paysLater(old.channel)) nx.owed = paysLater(nx.channel);
  if (eq(nx, old)) return x;
  Object.assign(x, nx, { u: now() });
  if (nx.stock !== old.stock) moveStock(x.variantId);
  commit();
  return x;
}
// Eliminar (o devolver) una venta repone sus existencias. Devuelve una copia para «Deshacer».
export function deleteSale(id) {
  const x = getSale(id);
  if (!x) return null;
  const copy = clone(x);
  const t = now();
  S.sales[id] = { id, del: true, u: t, ...(x.imp ? { imp: x.imp } : {}) };
  if (getWork(x.workId)) addLog(x.workId, [{ f: '_unsale:' + id, label: `Venta eliminada (${x.code})`, old: null, val: x.date }], t);
  moveStock(x.variantId);
  commit();
  return copy;
}
export function restoreSale(copy) { S.sales[copy.id] = { ...copy, u: now() }; moveStock(copy.variantId); commit(); }

// Ventas leídas de los pedidos de la tienda. El id sale del pedido y la variante: si los dos traéis el mismo archivo,
// es la misma venta. Una venta ya apuntada solo cambia si cambia el archivo (devolución, pedido cancelado…).
export const orderSaleId = (order, variantId, combo = '') => `pedido-${order}-${variantId}${combo ? '-' + combo : ''}`;
export function syncOrderSale(variantId, order, { units, amount = null, date = '', combo = '' }, replaces = null) {
  const id = orderSaleId(order, variantId, combo);
  const imp = { units, amount };
  const rec = S.sales[id];
  if (rec && (rec.del || eq(rec.imp, imp))) return;   // sin cambios, o eliminada por vosotros
  const cur = getSale(id);
  if (!units) { if (cur) { cur.imp = imp; deleteSale(id); } return; }
  if (cur) { updateSale(id, { units, imp, ...(amount === null ? {} : { amount }) }); return; }
  const man = getSale(replaces);
  const channel = shopChannel();
  addSale({ id, variantId, units, date: date || ymd(), channel, order, imp, ...(combo ? { combo } : {}), ...(amount === null ? {} : { amount }), ...(man ? { stock: man.stock || 0, place: man.place || '', owed: !!man.owed, got: man.got ?? null, dueAt: man.dueAt || '', paidAt: man.paidAt || '', paidTo: man.paidTo || '', notes: man.notes } : {}) }, { stock: false });
  if (man) deleteSale(man.id);
}
// ¿Hay una venta de la misma variante, en la tienda propia y de esos días, apuntada a mano? Sería la misma.
export function manualTwin(variantId, date, used = new Set()) {
  const d = Date.parse(date || ymd());
  return allSales().find((x) => x.variantId === variantId && !x.order && !used.has(x.id) && (!x.channel || x.channel === shopChannel()) && Math.abs(Date.parse(x.date) - d) <= 10 * 864e5) || null;
}

const blankExpense = () => ({ date: ymd(), concept: '', cat: '', supplier: '', amount: null, vat: null, paidBy: actor || '', notes: '', owed: false, payAt: '', paidAt: '' });
// Gastos que ya se deben y aún no se han pagado. Cuentan como gasto desde su fecha; en las cuentas entre los dos, al pagarlos.
export const owedExpenses = () => allExpenses().filter((x) => x.owed).sort((a, b) => String(a.payAt || '9999').localeCompare(String(b.payAt || '9999')));
export function payExpense(id) { const was = clone(getExpense(id)); updateExpense(id, { owed: false, paidAt: ymd() }); return () => updateExpense(id, { owed: true, paidAt: was.paidAt || '' }); }
export function addExpense(data = {}) {
  const t = now();
  const x = { id: uid(), c: t, u: t, by: actor, ...blankExpense(), ...data };
  S.expenses[x.id] = x;
  commit();
  return x;
}
export function updateExpense(id, patch) {
  const x = getExpense(id);
  if (!x) return null;
  let changed = false;
  for (const [k, val] of Object.entries(patch)) if (!eq(x[k], val)) { x[k] = val; changed = true; }
  if (changed) { x.u = now(); commit(); }
  return x;
}
export function deleteExpense(id) {
  const x = getExpense(id);
  if (!x) return null;
  const copy = clone(x);
  const t = now();
  const photos = receiptsOf(id).map((f) => f.id);
  for (const fid of photos) { S.files[fid].trashed = t; S.files[fid].u = t; }
  S.expenses[id] = { id, del: true, u: t };
  commit();
  return { copy, photos };
}
export function restoreExpense({ copy, photos = [] }) {
  const t = now();
  S.expenses[copy.id] = { ...copy, u: t };
  for (const fid of photos) if (S.files[fid] && !S.files[fid].del) { S.files[fid].trashed = null; S.files[fid].u = t; }
  commit();
}

// ── Proveedores ────────────────────────────────────────────
//   makes   qué hacen · offers  precios: { id, what, quality, qty, price (de todas las unidades), url, at, notes }
//   links   { id, label, url } · ship, freeFrom  envío y desde qué importe es gratis · vatIn  sus precios llevan IVA
// Las muestras, los gastos y las variantes guardan el nombre: por él se enlazan con la ficha.
const nameKey = (s) => norm(String(s || '')).trim();
export const getSupplier = (id) => (id && S.suppliers[id] && !S.suppliers[id].del ? S.suppliers[id] : null);
export const allSuppliers = () => alive(S.suppliers).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'));
export const supplierByName = (name) => (nameKey(name) ? allSuppliers().find((x) => nameKey(x.name) === nameKey(name)) || null : null);
export function addSupplier(data = {}) {
  const t = now();
  const x = { id: uid(), c: t, u: t, by: actor, name: '', makes: [], state: '', offers: [], links: [], vatIn: true, ship: null, freeFrom: null, minOrder: '', daysMin: null, daysMax: null, web: '', email: '', phone: '', person: '', address: '', legal: '', nif: '', customerNo: '', social: '', hours: '', pay: [], discount: '', files: '', returns: '', extra: {}, score: null, notes: '', ...data };
  S.suppliers[x.id] = x;
  commit();
  return x;
}
export function updateSupplier(id, patch) {
  const x = getSupplier(id);
  if (!x) return null;
  let changed = false;
  for (const [k, val] of Object.entries(patch)) if (!eq(x[k], val)) { x[k] = val; changed = true; }
  if (changed) { x.u = now(); commit(); }
  return x;
}
// Cambia el nombre en la ficha y donde estuviera escrito. Devuelve en cuántos sitios más ha cambiado.
export function renameSupplier(id, name) {
  const x = getSupplier(id);
  if (!x || x.name === name) return 0;
  const old = nameKey(x.name);
  const t = now();
  let n = 0;
  if (old && name) {
    for (const k of ['samples', 'expenses', 'materials', 'fixed']) for (const r of alive(S[k])) if (nameKey(r.supplier) === old) { r.supplier = name; r.u = t; n++; }
    for (const v of alive(S.variants)) if (nameKey(v.fields?.proveedor) === old) { v.fields = { ...v.fields, proveedor: name }; v.u = t; n++; }
  }
  x.name = name;
  x.u = t;
  commit();
  return n;
}
export function deleteSupplier(id) {
  const x = getSupplier(id);
  if (!x) return null;
  const copy = clone(x);
  S.suppliers[id] = { id, del: true, u: now() };
  commit();
  return copy;
}
export function restoreSupplier(copy) { S.suppliers[copy.id] = { ...copy, u: now() }; commit(); }
// Lo que se le ha pedido: muestras, gastos, total y días que tarda de verdad.
export function supplierUse(name) {
  const k = nameKey(name);
  const samples = k ? allSamples().filter((x) => nameKey(x.supplier) === k) : [];
  const expenses = k ? allExpenses().filter((x) => nameKey(x.supplier) === k) : [];
  const days = samples.map(deliveryDays).filter((d) => d !== null);
  return { samples, expenses, days: days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null, spent: round([...samples.map((x) => +x.cost || 0), ...expenses.map((x) => +x.amount || 0)].reduce((a, b) => a + b, 0)) };
}
// Nombres escritos en muestras, gastos o variantes que aún no tienen ficha.
export function looseSuppliers() {
  const known = new Set(allSuppliers().map((x) => nameKey(x.name)));
  const out = new Map();
  for (const n of [...allSamples().map((x) => x.supplier), ...allExpenses().map((x) => x.supplier), ...works().flatMap((w) => variantsOf(w.id)).map((v) => v.fields?.proveedor)]) {
    const k = nameKey(n);
    if (k && !known.has(k) && !out.has(k)) out.set(k, String(n).trim());
  }
  return [...out.values()].sort((a, b) => a.localeCompare(b, 'es'));
}

// ── Registro de la calle ───────────────────────────────────
// Cada vez que alguien pregunta por una obra. Con un toque se guarda la fecha y quién lo apunta; el resto es opcional.
export const getAsk = (id) => (id && S.asks[id] && !S.asks[id].del ? S.asks[id] : null);
export const allAsks = () => alive(S.asks).filter((a) => getWork(a.workId)).sort((a, b) => (b.at || 0) - (a.at || 0));
export const asksOf = (workId) => allAsks().filter((a) => a.workId === workId);
// Contador por obra (se recalcula solo cuando cambia algo).
let askCache = null;
let askCacheKey = '';
export function askCount(workId) {
  const key = Object.keys(S.asks).length + ':' + maxU;
  if (!askCache || askCacheKey !== key) {
    askCache = new Map();
    for (const a of alive(S.asks)) askCache.set(a.workId, (askCache.get(a.workId) || 0) + 1);
    askCacheKey = key;
  }
  return askCache.get(workId) || 0;
}
export function addAsk(workId, data = {}) {
  if (!getWork(workId)) return null;
  const t = now();
  const a = { id: uid(), c: t, u: t, by: actor, workId, at: t, date: ymd(), place: '', who: '', reaction: '', price: null, notes: '', ...data };
  S.asks[a.id] = a;
  commit();
  return a;
}
export function updateAsk(id, patch) {
  const a = getAsk(id);
  if (!a) return null;
  let changed = false;
  for (const [k, val] of Object.entries(patch)) if (!eq(a[k], val)) { a[k] = val; changed = true; }
  if (!changed) return a;
  a.u = now();
  commit();
  return a;
}
export function deleteAsk(id) {
  const a = getAsk(id);
  if (!a) return null;
  const copy = clone(a);
  S.asks[id] = { id, del: true, u: now() };
  commit();
  return copy;
}
export function restoreAsk(copy) { S.asks[copy.id] = { ...copy, u: now() }; commit(); }
// Preguntas por mes (AAAA-MM), de la más reciente a la más antigua.
export function asksByMonth() {
  const m = new Map();
  for (const a of allAsks()) { const k = String(a.date || ymd(new Date(a.at))).slice(0, 7); m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}

// ── Por ordenar (capturas sin clasificar) ──────────────────
export const inbox = () => alive(S.inbox).sort((a, b) => (b.c || 0) - (a.c || 0));
export function addInbox(text = '') {
  const t = now();
  const e = { id: uid(), c: t, u: t, by: actor, text: String(text || '').trim() };
  S.inbox[e.id] = e;
  commit();
  return e;
}
export function updateInbox(id, patch) {
  const e = S.inbox[id];
  if (!e || e.del) return;
  Object.assign(e, patch, { u: now() });
  commit();
}
// Convierte una captura en obra nueva, o la añade a una obra que ya existe (workId).
export function resolveInbox(id, workId) {
  const e = S.inbox[id];
  const w = getWork(workId);
  if (!e || e.del || !w) return;
  const t = now();
  for (const f of inboxPhotos(id)) {
    f.workId = w.id; f.inboxId = null; f.u = t;
    if (!w.cover) w.cover = f.id;
  }
  if (e.text) w.notes = [w.notes, e.text].filter(Boolean).join('\n');
  w.u = t;
  addLog(w.id, [{ f: '_file', label: 'Captura añadida desde «Por ordenar»', old: null, val: e.text || 'foto' }], t);
  S.inbox[id] = { id, del: true, u: t };
  commit();
}
export function deleteInbox(id) {
  const t = now();
  for (const f of inboxPhotos(id)) { f.trashed = t; f.u = t; }
  S.inbox[id] = { id, del: true, u: t };
  commit();
}

// ── Sugerencias que aprenden de lo ya escrito ──────────────
// key: themes | styles | collection | material | finish | location | wf:<campo> | vf:<campo>
export function suggestions(key, typeId, seed = null, only = null) {
  const count = new Map();
  const add = (v, n = 1) => { const s = String(v || '').trim(); if (s) count.set(s, (count.get(s) || 0) + n); };
  const type = getType(typeId);
  (S.settings.words?.[key] || []).forEach((x) => add(x, 0.5));
  if (key === 'themes' || key === 'styles') for (const w of works()) (w[key] || []).forEach((x) => add(x));
  else if (key === 'collection') for (const w of works()) add(w.collection);
  else if (key === 'material' || key === 'finish' || key === 'location') {
    for (const v of only || alive(S.variants)) add(v[key]);
    if (key === 'location') for (const m of alive(S.moves)) { add(m.place); add(m.to); }
    (seed || (key === 'material' ? type?.materialSeed : key === 'finish' ? type?.finishSeed : []))?.forEach((x) => add(x, 0.5));
  } else if (key.startsWith('wf:')) {
    const f = key.slice(3);
    for (const w of works()) if (!typeId || w.type === typeId) add(w.fields?.[f]);
    (type?.workFields || []).find((d) => d.id === f)?.seed?.forEach((x) => add(x, 0.5));
  } else if (key.startsWith('vf:')) {
    const f = key.slice(3);
    for (const v of only || alive(S.variants)) add(v.fields?.[f]);
    if (f === 'proveedor' && !only) for (const x of alive(S.suppliers)) if (x.state !== 'descartado') add(x.name);
    (seed || (type?.variantFields || []).find((d) => d.id === f)?.seed)?.forEach((x) => add(x, 0.5));
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map((x) => x[0]);
}

// ── Avisos (informan, nunca bloquean) ──────────────────────
export function warningsFor(w) {
  const out = [];
  const type = getType(w.type);
  const ppl = (w.authors || []).map(person).filter(Boolean);
  const tit = titular();
  const restricted = ppl.some((p) => p.publico);
  const selling = w.sell === 'si';
  let original = false;
  let cesion = false;
  for (const v of variantsOf(w.id)) {
    const sup = supportOf(type, v.support);
    const pub = v.state === 'Publicada';
    if (restricted && sup?.original && (selling || pub)) original = true;
    if (tit && pub && ppl.some((p) => !p.titular) && !w.rights?.ceded) cesion = true;
    for (const [f, val] of [...(type?.workFields || []).map((x) => [x, w.fields?.[x.id]]), ...fieldsOf(v).filter((x) => !x.left).map((x) => [x, valueOf(v, x.id)])]) {
      if (f.warnIfSelling && (selling || pub) && (f.warnWhen || ['unknown']).includes(val)) out.push(`${v.code}: ${f.warnIfSelling}`);
      if (f.warnIfPublishing && pub && !val) out.push(`${v.code}: ${f.warnIfPublishing}`);
    }
  }
  if (original) out.unshift('Original físico de una persona con restricciones por empleo público marcado para vender. Pendiente de personal y gestor.');
  if (cesion) out.push('Hay un producto publicado y «Derechos cedidos» no está marcado.');
  return out;
}
// ¿Hay que mostrar «Derechos cedidos»? Solo cuando algún autor no es el titular de la tienda.
export const needsRights = (w) => !!titular() && (w.authors || []).some((id) => person(id) && !person(id).titular);

// Cuántos campos de la ficha están rellenos.
export function completeness(w) {
  const type = getType(w.type);
  const checks = [!!w.name, !!w.type, (w.authors || []).length > 0, !!w.date, (w.themes || []).length > 0, !!coverOf(w), !!w.descInt, !!w.sell, variantsOf(w.id).length > 0];
  for (const f of shownFields(type?.workFields, w.fields).filter((x) => !x.hidden)) checks.push(hasVal(w.fields?.[f.id]));
  return { done: checks.filter(Boolean).length, total: checks.length };
}

// ── Fusión con lo que hay en Drive ─────────────────────────
function mergeRec(k, l, r, b) {
  const out = mergeRecord(l, r, b);
  if (k === 'works' && b && !out.del && !l.del && !r.del && !b.del) {
    const loser = (+r.u || 0) > (+l.u || 0) ? l : r;
    for (const f of LONG_FIELDS) {
      const lv = l[f] || '', rv = r[f] || '', bv = b[f] || '';
      if (lv !== bv && rv !== bv && lv !== rv) out.conflicts = { ...(out.conflicts || {}), [f]: { text: loser[f] || '', by: loser.eb || null, at: +loser.u || 0 } };
    }
  }
  return out;
}

export function merge(remote, { useBase = true } = {}) {
  if (!remote) return false;
  seen(remote);
  const B = useBase ? baseFor(remote) : null;
  let changed = false;
  for (const k of COLLECTIONS) {
    for (const [id, rv] of Object.entries(remote[k] || {})) {
      const lv = S[k][id];
      if (!lv) { S[k][id] = rv; changed = true; continue; }
      const lu = +lv.u || 0;
      const ru = +rv.u || 0;
      if (ru === lu) continue;
      const bv = B?.[k]?.[id];
      if (bv) {
        const bu = +bv.u || 0;
        if (ru <= bu && lu >= bu) continue;                   // en Drive no hay nada nuevo: se queda lo de aquí
        S[k][id] = lu <= bu ? rv : mergeRec(k, lv, rv, bv);  // solo cambió el otro aparato, o cambiaron los dos
        changed = true;
      } else if (ru > lu) { S[k][id] = rv; changed = true; }
    }
  }
  const rs = remote.settings;
  if (rs) {
    const ls = S.settings;
    const lu = +ls.u || 0;
    const ru = +rs.u || 0;
    const bs = B?.settings;
    const bu = +bs?.u || 0;
    if (ru !== lu) {
      if (bs && ru > bu && lu !== bu) { S.settings = { ...merge3(ls, rs, bs, ru > lu), u: Math.max(ru, lu) + 1 }; changed = true; }
      else if (bs ? ru > bu : ru > lu) { S.settings = { ...ls, ...rs }; changed = true; }
    }
  }
  for (const [l, n] of Object.entries(remote.counters || {})) if ((S.counters[l] || 0) < n) { S.counters[l] = n; changed = true; }
  if ((remote.backupInfo?.u || 0) > (S.backupInfo?.u || 0)) { S.backupInfo = remote.backupInfo; changed = true; }
  // El otro aparato aún no llevaba historial: sus cantidades son el punto de partida.
  if (!remote.moves) adoptOldQty(remote);
  // Conserva datos de versiones más nuevas de la app que esta todavía no conoce.
  for (const [k, v] of Object.entries(remote)) if (!(k in S) && k !== 'syncId' && k !== 'parentId') S[k] = v;
  ensure();
  seen(S);
  return changed;
}

export function newerThan(remote) {
  if (!remote) return true;
  for (const k of COLLECTIONS) {
    for (const [id, lv] of Object.entries(S[k])) {
      const rv = remote[k]?.[id];
      if (!rv || (+lv.u || 0) !== (+rv.u || 0)) return true;
    }
  }
  if (!eq(S.counters, remote.counters || {})) return true;
  if ((S.backupInfo?.u || 0) > (remote.backupInfo?.u || 0)) return true;
  return (+S.settings.u || 0) !== (+remote.settings?.u || 0) || (remote.v || 1) < SCHEMA;
}

// Resuelve un conflicto de texto largo: keep = 'mine' (la que se ve), 'other' (la otra) o 'both' (las dos seguidas).
export function resolveConflict(id, field, keep) {
  const w = getWork(id);
  const c = w?.conflicts?.[field];
  if (!w || !c) return;
  const text = keep === 'other' ? c.text : keep === 'both' ? [w[field], c.text].filter(Boolean).join('\n\n') : w[field];
  const conflicts = { ...w.conflicts };
  delete conflicts[field];
  updateWork(id, { [field]: text, conflicts: Object.keys(conflicts).length ? conflicts : null });
}

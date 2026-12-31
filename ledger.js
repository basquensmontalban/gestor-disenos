// Existencias, materiales, gastos fijos y cuentas entre los dos: los datos y las cuentas (las pantallas, en stock.js y money.js).
//
// La cantidad de cada variante sale de su historial: todas las entradas y salidas apuntadas, menos lo vendido.
//   movimiento { id, date, variantId o matId, kind, n (con signo), place, to, note }
//   place '' es el sitio habitual (la «Ubicación» de la variante) · un traslado no cambia el total: va de place a to
// Las ventas no se apuntan aquí otra vez: se leen de Economía (sale.stock unidades, desde sale.place).
import * as st from './store.js';
import { eq } from './merge3.js';
import { FIXED_EVERY } from './types.js';

const hasNum = (x) => x !== null && x !== undefined && x !== '' && !isNaN(+x);
const r3 = (n) => Math.round(n * 1000) / 1000;
const alive = (o) => Object.values(o || {}).filter((x) => !x.del);
const S = () => st.S;
export const sumBy = (list, f) => list.reduce((a, x) => a + (+f(x) || 0), 0);

// ── Arranque del historial ─────────────────────────────────
// Lo que había antes de llevar historial entra como «Al empezar». El identificador sale de la variante, así que
// los dos aparatos crean el mismo. Lo ya vendido se suma: el historial cuadra desde el principio.
const soldFrom = (state, vid) => sumBy(alive(state.sales).filter((x) => x.variantId === vid), (x) => x.stock);
const firstMove = (state, v) => ({ id: 'ini-' + v.id, c: +v.c || 0, u: +v.u || 1, by: null, date: st.ymd(new Date(+v.c || Date.now())), variantId: v.id, kind: 'inicial', n: (+v.qty || 0) + soldFrom(state, v.id), place: '', to: '', note: '' });
export const counted = (v) => !!v && !v.del && !v.onDemand && hasNum(v.qty);
export function seedMoves(state) {
  const has = new Set(Object.values(state.moves).map((m) => m.variantId || (String(m.id).startsWith('ini-') ? m.id.slice(4) : '')));
  for (const v of alive(state.variants)) if (counted(v) && !has.has(v.id)) state.moves['ini-' + v.id] = firstMove(state, v);
}
// Datos que vienen de una versión sin historial: manda la cantidad que traen.
export function adoptOldQty(remote) {
  for (const v of alive(remote.variants)) {
    if (!counted(v)) continue;
    const m = firstMove(remote, v), cur = S().moves[m.id];
    if (cur && !cur.del && cur.n !== m.n && m.u > cur.u) S().moves[m.id] = m;
  }
}

// ── Cuentas ────────────────────────────────────────────────
let cache = null;
export const dropCache = () => { cache = null; };
function index() {
  if (cache) return cache;
  const by = new Map();
  const push = (k, m) => { if (!by.has(k)) by.set(k, []); by.get(k).push(m); };
  for (const m of alive(S().moves)) push(m.variantId || m.matId, m);
  for (const x of alive(S().sales)) if (x.variantId && +x.stock) push(x.variantId, { id: 'venta-' + x.id, saleId: x.id, c: x.c, by: x.by, date: x.date, variantId: x.variantId, kind: 'venta', combo: x.combo || '', n: -x.stock, place: x.place || '', to: '', note: [x.channel, x.order ? 'pedido ' + x.order : ''].filter(Boolean).join(' · ') });
  return (cache = by);
}
export const sortMoves = (l) => [...l].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.c || 0) - (a.c || 0));
export const movesOf = (id) => sortMoves(index().get(id) || []);
export const allMoves = () => sortMoves([...index().values()].flat());
const isMove = (m) => m.kind === 'traslado';
export const totalOf = (id) => r3(sumBy((index().get(id) || []).filter((m) => !isMove(m)), (m) => m.n));
export const homeOf = (id) => String(st.getVariant(id)?.location || getMaterial(id)?.place || '').trim();
// Unidades en cada sitio: [{ place, n, home }]. El habitual va el primero.
export function placesOf(id) {
  const home = homeOf(id), m = new Map([[home, 0]]);
  const add = (p, n) => { const k = (p || '').trim() || home; m.set(k, r3((m.get(k) || 0) + n)); };
  for (const x of index().get(id) || []) { if (isMove(x)) { add(x.place, -x.n); add(x.to, x.n); } else add(x.place, x.n); }
  return [...m].filter(([p, n]) => n || p === home).map(([place, n]) => ({ place, n, home: place === home }));
}
export const heldOf = (v) => sumBy(v.holds || [], (x) => x.n);
export const freeOf = (v) => Math.max(0, (+v.qty || 0) - heldOf(v));
export const placeCfg = (p) => S().settings.placeCfg?.[p] || {};
export function putPlace(p, patch) { st.putSettings({ placeCfg: { ...(S().settings.placeCfg || {}), [p]: { ...placeCfg(p), ...patch } } }); }
// Lo que se puede vender en la web: fuera lo que está en sitios apartados (una tienda, una feria) y lo reservado.
export function webQty(v) {
  if (!counted(v)) return +v.qty || 0;
  const here = sumBy(placesOf(v.id).filter((p) => !placeCfg(p.place).away), (p) => p.n);
  const held = sumBy((v.holds || []).filter((x) => !(x.place && placeCfg(x.place).away)), (x) => x.n);
  return Math.max(0, Math.min(+v.qty || 0, here) - held);
}
// Pocas unidades. Una pieza única no avisa, porque siempre queda una; de cero sí se avisa en las demás.
export function isLow(v) {
  if (!counted(v)) return false;
  const lim = hasNum(v.lowAt) ? +v.lowAt : +(S().settings.lowStock ?? 2);
  if (!hasNum(v.lowAt) && (v.method === 'unica' || v.support === 'ORI')) return false;
  return freeOf(v) <= lim && lim >= 0;
}
export const priceGross = (v) => st.marginOf(v)?.gross ?? null;

// Pone al día la cantidad guardada en cada variante a partir de su historial.
export function recount(only) {
  dropCache();
  for (const v of only ? [st.getVariant(only)].filter(Boolean) : alive(S().variants)) if (counted(v)) v.qty = Math.max(0, totalOf(v.id));
}
// Al agotarse todo, la obra pasa a «Vendida»; si vuelve a haber, deja de estarlo.
export function afterStock(vid, before) {
  const v = st.getVariant(vid);
  if (!counted(v)) return;
  if (+v.qty < before) st.markSoldOut(v.workId);
  else if (+v.qty > before && st.getWork(v.workId)?.dest === 'vendida') st.updateWork(v.workId, { dest: '' });
}

// ── Cambios ────────────────────────────────────────────────
export const getMove = (id) => (id && S().moves[id] && !S().moves[id].del ? S().moves[id] : null);
// Un regalo o una rotura no ponen la obra en «Vendida»: de eso se encargan las ventas.
const change = (id, fn) => { const before = +st.getVariant(id)?.qty || 0; fn(); recount(id); const v = st.getVariant(id); if (v && before !== +v.qty) v.u = st.stamp(); st.commit(); };
export function addMove(data) {
  const t = st.stamp();
  const m = { id: st.uid(), c: t, u: t, by: st.me(), date: st.ymd(), kind: 'entrada', n: 0, place: '', to: '', note: '', ...data };
  const v = st.getVariant(m.variantId);
  change(m.variantId || m.matId, () => { S().moves[m.id] = m; if (v && !hasNum(v.qty)) { v.qty = 0; v.u = t; } });
  return m;
}
export function updateMove(id, patch) {
  const m = getMove(id);
  if (!m || Object.entries(patch).every(([k, x]) => eq(m[k], x))) return m;
  change(m.variantId || m.matId, () => { Object.assign(m, patch, { u: st.stamp() }); });
  return m;
}
export function deleteMove(id) {
  const m = getMove(id);
  if (!m) return null;
  const copy = st.clone(m);
  change(m.variantId || m.matId, () => { S().moves[id] = { id, del: true, u: st.stamp() }; });
  return copy;
}
export const restoreMove = (copy) => change(copy.variantId || copy.matId, () => { S().moves[copy.id] = { ...copy, u: st.stamp() }; });
// Recuento: «hay N». Se apunta la diferencia, en el sitio indicado o en total.
export function setCount(id, target, { place = null, note = '', kind = 'recuento', date } = {}) {
  const now = place === null ? totalOf(id) : placesOf(id).find((p) => p.place === place)?.n || 0;
  const n = r3(target - now);
  const key = st.getVariant(id) ? 'variantId' : 'matId';
  if (!n && (index().get(id) || []).some((m) => !m.saleId)) return null;
  const at = place === null || place === homeOf(id) ? '' : place;
  return addMove({ [key]: id, kind, n, place: at, note, ...(date ? { date } : {}) });
}
export const putHolds = (vid, holds) => { const v = st.getVariant(vid); if (v) { v.holds = holds; v.u = st.stamp(); st.commit(); } };
// De dónde se coge lo que se vende: del sitio habitual y, si ahí no queda, de donde haya más.
export function pickPlace(vid, units) {
  const l = placesOf(vid), home = l.find((p) => p.home);
  if (!home || home.n >= units) return '';
  const best = [...l].sort((a, b) => b.n - a.n)[0];
  return best && best.n > home.n && !best.home ? best.place : '';
}
export function renamePlace(from, to) {
  const t = st.stamp();
  for (const m of alive(S().moves)) if (m.place === from || m.to === from) { if (m.place === from) m.place = to; if (m.to === from) m.to = to; m.u = t; }
  for (const x of alive(S().sales)) if (x.place === from) { x.place = to; x.u = t; }
  for (const m of alive(S().materials)) if (m.place === from) { m.place = to; m.u = t; }
  for (const v of alive(S().variants)) if ((v.holds || []).some((x) => x.place === from)) { v.holds = v.holds.map((x) => (x.place === from ? { ...x, place: to } : x)); v.u = t; }
  for (const o of alive(S().outlets)) if (o.place === from) { if (o.name === from) o.name = to; o.place = to; o.u = t; }
  const cfg = { ...(S().settings.placeCfg || {}) };
  if (cfg[from]) { if (to) cfg[to] = { ...cfg[from], ...(cfg[to] || {}) }; delete cfg[from]; S().settings.placeCfg = cfg; }
  dropCache();
}
export function allPlaces() {
  const out = new Set((S().settings.words?.location || []));
  for (const v of alive(S().variants)) if (v.location) out.add(v.location);
  for (const m of alive(S().materials)) if (m.place) out.add(m.place);
  for (const m of alive(S().moves)) { if (m.place) out.add(m.place); if (m.to) out.add(m.to); }
  for (const p of Object.keys(S().settings.placeCfg || {})) out.add(p);
  return [...out].sort((a, b) => a.localeCompare(b, 'es'));
}

// ── Copias solo de las existencias ─────────────────────────
export const STOCK_KIND = 'stock';
export const stockCopy = () => st.clone({ app: 'gestor-disenos', kind: STOCK_KIND, createdAt: new Date().toISOString(), data: { moves: alive(S().moves), materials: alive(S().materials), holds: Object.fromEntries(alive(S().variants).filter((v) => v.holds?.length).map((v) => [v.id, v.holds])), codes: Object.fromEntries(alive(S().variants).map((v) => [v.id, v.code])) } });
// De cualquier copia (la de existencias o una completa, también antigua) saca los movimientos y los materiales.
export function readStock(data) {
  if (data?.kind === STOCK_KIND) return { moves: data.data?.moves || [], materials: data.data?.materials || [], holds: data.data?.holds || {} };
  const d = { moves: {}, ...st.clone(data) };
  const old = !data.moves;
  if (old) seedMoves(d);
  return { moves: alive(d.moves), materials: old ? null : alive(d.materials), holds: Object.fromEntries(alive(d.variants).filter((v) => v.holds?.length).map((v) => [v.id, v.holds])), old };
}
// Vuelve al historial de una copia. Las ventas se quedan como están: siguen restando.
export function restoreStock({ moves, materials, holds, old }) {
  const t = st.stamp();
  const keep = new Set(moves.map((m) => m.id));
  for (const m of alive(S().moves)) if (!keep.has(m.id) && !(old && m.matId)) S().moves[m.id] = { id: m.id, del: true, u: t };
  for (const m of moves) S().moves[m.id] = { ...st.clone(m), u: t };
  if (materials) {
    const ids = new Set(materials.map((m) => m.id));
    for (const m of alive(S().materials)) if (!ids.has(m.id)) S().materials[m.id] = { id: m.id, del: true, u: t };
    for (const m of materials) S().materials[m.id] = { ...st.clone(m), u: t };
  }
  const has = new Set(moves.map((m) => m.variantId));
  for (const v of alive(S().variants)) {
    if (v.onDemand) continue;
    // Una variante posterior a la copia conserva lo que tenía.
    if (!has.has(v.id) && counted(v)) S().moves['ini-' + v.id] = { ...firstMove(S(), v), u: t };
    if (has.has(v.id) && !hasNum(v.qty)) { v.qty = 0; v.u = t; }
    if (!old && !eq(v.holds || [], holds[v.id] || [])) { v.holds = holds[v.id] || []; v.u = t; }
  }
  recount();
  st.commit();
}
// Aplica de una vez los cambios de un archivo. edits: { id, patch } · news: movimientos · counts: { id, place, n }
export function applyStockFile({ edits = [], news = [], counts = [] }) {
  const t = st.stamp();
  for (const { id, patch } of edits) { const m = getMove(id); if (m) Object.assign(m, patch, { u: t }); }
  for (const m of news) {
    const id = st.uid();
    S().moves[id] = { id, c: t, u: t, by: st.me(), date: st.ymd(), place: '', to: '', note: '', ...m };
    const v = st.getVariant(m.variantId);
    if (v && !hasNum(v.qty)) { v.qty = 0; v.u = t; }
  }
  recount();
  for (const c of counts) setCount(c.id, c.n, { place: c.place, note: c.note || 'Hoja de recuento' });
  st.commit();
}

// ── Materiales ─────────────────────────────────────────────
export const getMaterial = (id) => (id && S().materials[id] && !S().materials[id].del ? S().materials[id] : null);
export const allMaterials = () => alive(S().materials).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'));
export const matQty = (m) => Math.max(0, totalOf(m.id));
export const matLow = (m) => (hasNum(m.min) ? matQty(m) <= +m.min : (index().get(m.id) || []).length > 0 && matQty(m) <= 0);
export function crud(col, blank) {
  return {
    add(data = {}) { const t = st.stamp(); const x = { id: st.uid(), c: t, u: t, by: st.me(), ...blank(), ...data }; S()[col][x.id] = x; st.commit(); return x; },
    get: (id) => (id && S()[col][id] && !S()[col][id].del ? S()[col][id] : null),
    update(id, patch) { const x = this.get(id); if (!x || Object.entries(patch).every(([k, v]) => eq(x[k], v))) return x; Object.assign(x, patch, { u: st.stamp() }); dropCache(); st.commit(); return x; },
    remove(id) { const x = this.get(id); if (!x) return null; const copy = st.clone(x); S()[col][id] = { id, del: true, u: st.stamp() }; dropCache(); st.commit(); return copy; },
    restore(copy) { S()[col][copy.id] = { ...copy, u: st.stamp() }; dropCache(); st.commit(); },
  };
}
export const materialsDb = crud('materials', () => ({ name: '', cat: '', unit: 'ud', min: null, place: '', supplier: '', price: null, url: '', notes: '' }));
export function deleteMaterial(id) {
  const t = st.stamp(), moves = alive(S().moves).filter((m) => m.matId === id).map((m) => st.clone(m));
  for (const m of moves) S().moves[m.id] = { id: m.id, del: true, u: t };
  return { copy: materialsDb.remove(id), moves };
}
export function restoreMaterial({ copy, moves }) { const t = st.stamp(); for (const m of moves) S().moves[m.id] = { ...m, u: t }; materialsDb.restore(copy); }

// ── Cobros pendientes ──────────────────────────────────────
// De una venta «sin cobrar» falta lo cobrado menos la señal y, si es una plataforma, menos su comisión (se la queda).
export const takesFee = (x) => !!x.outletId || (!!x.channel && st.isPlatform(x.channel));
export const moneyIn = (x) => Math.max(0, st.round((+x.amount || 0) - (takesFee(x) ? +x.fee || 0 : 0)));
export const pendingOf = (x) => (x.owed ? Math.max(0, st.round(moneyIn(x) - (+x.got || 0))) : 0);
export const paysLater = (ch) => (ch ? S().settings.channelCfg?.[ch]?.later ?? /tostadora/i.test(ch) : false);
export const owedSales = () => st.allSales().filter((x) => x.owed);
export function collectSales(ids, { date = st.ymd(), to = '' } = {}) {
  const t = st.stamp(), before = [];
  for (const id of ids) { const x = st.getSale(id); if (x) { before.push(st.clone(x)); Object.assign(x, { owed: false, paidAt: date, paidTo: to || x.paidTo || '', u: t }); } }
  st.commit();
  return () => { for (const x of before) S().sales[x.id] = { ...x, u: st.stamp() }; dropCache(); st.commit(); };
}

// ── Gastos fijos ───────────────────────────────────────────
export const fixedDb = crud('fixed', () => ({ concept: '', cat: '', supplier: '', amount: null, vat: null, paidBy: st.me() || '', every: 1, start: st.ymd(), end: '', notes: '', draft: true }));
export const allFixed = () => alive(S().fixed).sort((a, b) => String(a.concept).localeCompare(String(b.concept), 'es'));
export const everyName = (n) => FIXED_EVERY.find((x) => x[0] === +n)?.[1] || `Cada ${n} meses`;
// Fechas en las que toca, hasta «until». El 31 pasa al último día en los meses cortos.
export function dueDates(f, until = st.ymd()) {
  const [y, m, d] = String(f.start || '').split('-').map(Number);
  if (!y || !m || !d) return [];
  const end = f.end && f.end < until ? f.end : until, out = [];
  for (let k = 0; k < 600; k++) {
    const mm = m - 1 + k * Math.max(1, +f.every || 1), yy = y + Math.floor(mm / 12), mo = mm % 12;
    const date = `${yy}-${String(mo + 1).padStart(2, '0')}-${String(Math.min(d, new Date(yy, mo + 1, 0).getDate())).padStart(2, '0')}`;
    if (date > end) break;
    out.push(date);
  }
  return out;
}
const fixedId = (f, date) => `fijo-${f.id}-${date.slice(0, 7)}`;
const ready = (f) => !f.draft && !f.off && f.concept && +f.amount > 0;
export const missingFixed = (f) => dueDates(f).filter((d) => !S().expenses[fixedId(f, d)]);
// El mismo mes tiene siempre el mismo identificador: aunque lo creen los dos aparatos, es un solo gasto. Si lo elimináis, no vuelve.
export function runFixed() {
  let n = 0;
  for (const f of alive(S().fixed)) {
    if (!ready(f)) continue;
    for (const date of missingFixed(f)) {
      const id = fixedId(f, date);
      S().expenses[id] = { id, c: Date.parse(date + 'T12:00'), u: +f.u || 1, by: f.by || null, fixedId: f.id, date, concept: f.concept, cat: f.cat, supplier: f.supplier, amount: +f.amount, vat: f.vat, paidBy: f.paidBy, notes: f.notes || '' };
      n++;
    }
  }
  if (n) st.commit();
  return n;
}
export function nextDue(f) {
  if (f.off) return '';
  const last = new Date(); last.setFullYear(last.getFullYear() + 2);
  return dueDates(f, st.ymd(last)).find((d) => d > st.ymd()) || '';
}

// ── Cuentas entre los dos ──────────────────────────────────
export const COMMON = 'comun';
export const payers = () => [...st.people().map((p) => [p.id, p.name, p.color]), [COMMON, 'Cuenta común']];
export const payerName = (id) => (id === COMMON ? 'Cuenta común' : st.person(id)?.name || '');
export const settlesDb = crud('settles', () => ({ date: st.ymd(), from: '', to: '', amount: null, notes: '' }));
export const allSettles = () => alive(S().settles).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.c || 0) - (a.c || 0));
export function splitOf() {
  const ppl = st.people(), cfg = S().settings.split || {};
  const set = ppl.length && ppl.every((p) => hasNum(cfg[p.id])) && Math.abs(sumBy(ppl, (p) => cfg[p.id]) - 100) < 0.01;
  return Object.fromEntries(ppl.map((p) => [p.id, set ? +cfg[p.id] : 100 / ppl.length]));
}
// Lo que cada uno ha puesto de su bolsillo menos lo que ha cobrado, frente a lo que le toca. Lo de la cuenta común no cuenta.
export function accounts() {
  const ppl = st.people(), split = splitOf();
  const row = Object.fromEntries(ppl.map((p) => [p.id, { id: p.id, name: p.name, color: p.color, paid: 0, got: 0, gave: 0, received: 0 }]));
  const bills = [...st.allExpenses().filter((x) => !x.owed), ...st.paidSamples().map((x) => ({ amount: x.cost, paidBy: x.paidBy, sample: x }))];
  for (const x of bills) if (row[x.paidBy]) row[x.paidBy].paid += +x.amount || 0;
  for (const x of st.allSales()) if (row[x.paidTo]) row[x.paidTo].got += x.owed ? +x.got || 0 : moneyIn(x);
  for (const s of allSettles()) {
    const n = +s.amount || 0;
    // Poner dinero en la cuenta común es como pagar algo de los dos; recibirlo de ella, como cobrarlo.
    if (s.to === COMMON && row[s.from]) row[s.from].paid += n;
    else if (s.from === COMMON && row[s.to]) row[s.to].got += n;
    else if (row[s.from] && row[s.to]) { row[s.from].gave += n; row[s.to].received += n; }
  }
  const list = Object.values(row), total = sumBy(list, (x) => x.paid - x.got);
  for (const x of list) { x.share = total * (split[x.id] / 100); x.net = st.round(x.paid - x.got - x.share + x.gave - x.received); }
  // Quién paga a quién para quedar a cero.
  const owe = list.filter((x) => x.net < 0).map((x) => ({ id: x.id, n: -x.net })), due = list.filter((x) => x.net > 0).map((x) => ({ id: x.id, n: x.net })), pays = [];
  for (const o of owe) for (const d of due) { const n = st.round(Math.min(o.n, d.n)); if (n >= 0.01) { pays.push({ from: o.id, to: d.id, amount: n }); o.n -= n; d.n -= n; } }
  return { list, total, pays, noPayer: bills.filter((x) => !x.paidBy && +x.amount > 0), split };
}

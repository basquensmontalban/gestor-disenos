// Tiendas físicas donde se venden vuestras cosas: los datos y las cuentas (las pantallas, en tiendas.js).
// No se apunta nada dos veces: lo que hay en cada tienda sale del historial de existencias (la tienda es un «lugar»),
// lo vendido y lo que falta por cobrar, de las ventas de Economía, y el alquiler del espacio, de los gastos fijos.
//   ficha  { id, name, place (su nombre como lugar), state, deal, pct, rent, payDays, spaces, links, extra, cover, … }
//   deal   deposito: dejáis las piezas y pagan lo vendido menos su comisión · firme: las compran (pct es su descuento)
//          alquiler: pagáis el espacio y lo vendido es vuestro (si además hay comisión, se resta)
//   venta  sale.outletId · una venta sin outletId que sale de su lugar también es suya
//   pedido { id, outletId, date, due, lines: [{ id, variantId, combo, text, n, sent }], closed, notes }
import * as st from './store.js';
import { crud } from './ledger.js';

const has = (x) => x !== undefined && x !== null && x !== '';
const S = () => st.S;
const r3 = (n) => Math.round(n * 1000) / 1000;
const DAY = 864e5;

export const outletChannel = () => S().settings.outletChannel || 'Tiendas físicas';
export const outletStale = () => +(S().settings.outletStale ?? 60);
const db = crud('outlets', () => ({
  name: '', place: '', state: '', kind: '', deal: 'deposito', pct: null, rent: null, payDays: null, minOrder: '', since: '', until: '', next: '', nextAt: '',
  address: '', city: '', person: '', phone: '', email: '', web: '', social: '', hours: '', legal: '', nif: '', terms: '', delivery: '', notes: '', spaces: [], links: [], extra: {}, cover: null,
}));
export const getOutlet = (id) => db.get(id);
export const addOutlet = (data = {}) => { const { name = '', ...rest } = data, x = db.add(rest); if (name) nameOutlet(x.id, name); return x; };
export const updateOutlet = (id, patch) => db.update(id, patch);
export const allOutlets = () => st.alive(S().outlets).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'));
export const outletByName = (name) => (st.norm(name) ? allOutlets().find((x) => st.norm(x.name) === st.norm(name)) || null : null);
export const outletByPlace = (p) => (p ? allOutlets().find((x) => outletPlace(x) === p) || null : null);
export const outletPlace = (o) => o?.place || o?.name || '';
export const isFirm = (o) => o?.deal === 'firme';
// Dónde se ha vendido: la tienda, si es de una tienda, o el canal.
export const soldAt = (x) => getOutlet(x.outletId)?.name || x.channel || '';

// El nombre de la ficha es también su lugar en Existencias. Si ese lugar ya existía, se queda con lo que hay en él.
export function nameOutlet(id, name) {
  const o = getOutlet(id);
  if (!o || o.name === name || !name) return;
  const old = outletPlace(o), known = st.allPlaces().find((p) => st.norm(p) === st.norm(name));
  if (old && old !== name) { if (st.allPlaces().includes(old)) st.renameWord('location', old, known && known !== old ? known : name); }
  const place = known && known !== old ? known : name;
  Object.assign(o, { name, place, u: st.stamp() });
  if (!has(st.placeCfg(place).away)) st.putPlace(place, { away: true }); else st.commit();
}
export const outletPhotos = (id) => {
  const c = getOutlet(id)?.cover;
  return st.alive(S().files).filter((f) => !f.trashed && f.outletId === id).sort((a, b) => (b.id === c) - (a.id === c) || (b.c || 0) - (a.c || 0));
};
export function deleteOutlet(id) {
  const o = getOutlet(id);
  if (!o) return null;
  const t = st.stamp(), photos = outletPhotos(id).map((f) => f.id), orders = ordersOf(id).map((x) => st.clone(x)), p = outletPlace(o);
  for (const f of photos) Object.assign(S().files[f], { trashed: t, u: t });
  for (const x of orders) S().outOrders[x.id] = { id: x.id, del: true, u: t };
  // Un lugar que se quedaría vacío y sin historia desaparece con la ficha.
  const cfg = { ...(S().settings.placeCfg || {}) }, used = st.allMoves().some((m) => m.place === p || m.to === p) || st.alive(S().variants).some((v) => v.location === p);
  const away = cfg[p];
  if (p && away && !used) { delete cfg[p]; st.putSettings({ placeCfg: cfg }); }
  return { copy: db.remove(id), photos, orders, place: !used && away ? [p, away] : null };
}
export function restoreOutlet({ copy, photos, orders, place }) {
  const t = st.stamp();
  for (const f of photos) if (S().files[f] && !S().files[f].del) Object.assign(S().files[f], { trashed: null, u: t });
  for (const x of orders) S().outOrders[x.id] = { ...x, u: t };
  if (place) st.putPlace(place[0], place[1]);
  db.restore(copy);
}

// ── Dinero de una venta en una tienda ──────────────────────
export const outletFee = (o, amount) => (isFirm(o) ? 0 : st.round((+amount || 0) * (+o.pct || 0) / 100));
export const outletGross = (o, amount) => (amount !== null && isFirm(o) ? st.round(amount * (1 - (+o.pct || 0) / 100)) : amount);
export const outletSales = (o) => st.allSales().filter((x) => (x.outletId ? x.outletId === o.id : !!x.place && x.place === outletPlace(o)));
export const outletOwed = (o) => outletSales(o).filter((x) => x.owed);
export const outletDebt = (o) => st.round(st.sumBy(outletOwed(o), st.pendingOf));
// Alquileres apuntados del espacio: los gastos que ha ido creando su gasto fijo.
export const outletRentFixed = (o) => st.allFixed().filter((x) => x.outletId === o.id);
export const outletRentPaid = (o, from = '') => { const ids = new Set(outletRentFixed(o).map((x) => x.id)); return st.sumBy(st.allExpenses().filter((x) => ids.has(x.fixedId) && (!from || x.date >= from)), (x) => x.amount); };
const addDays = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return st.ymd(x); };
export const payDate = (o, date = st.ymd()) => (has(o.payDays) ? addDays(date, +o.payDays) : '');

// ── Lo que hay y lo que ha pasado por una tienda ───────────
// Una fila por producto (y por variante, si las lleva): { v, combo, n (hay), brought, back, first, sold, income, last }
// «from» limita las ventas a partir de una fecha; lo que hay y lo llevado son siempre de todo el tiempo.
export function outletRows(o, { from = '' } = {}) {
  const p = outletPlace(o), rows = new Map();
  const row = (v, combo) => {
    const c = combo && st.comboOf(v, combo) ? combo : '', k = v.id + '|' + c;
    if (!rows.has(k)) rows.set(k, { key: k, v, combo: c, n: 0, brought: 0, back: 0, first: '', sold: 0, all: 0, income: 0, net: 0, last: '' });
    return rows.get(k);
  };
  const first = (r, d) => { if (d && (!r.first || d < r.first)) r.first = d; };
  if (p) for (const v of st.alive(S().variants)) {
    const home = st.homeOf(v.id);
    for (const m of st.movesOf(v.id)) {
      const at = (m.place || home) === p, to = (m.to || home) === p;
      if (m.kind === 'traslado') {
        if (at === to) continue;
        const r = row(v, m.combo);
        if (to) { r.n += m.n; r.brought += m.n; first(r, m.date); } else { r.n -= m.n; r.back += m.n; }
      } else if (at) {
        const r = row(v, m.combo);
        r.n += m.n;
        if (m.kind === 'venta') continue;
        if (m.n > 0) { r.brought += m.n; first(r, m.date); } else r.back -= m.n;
      }
    }
  }
  for (const x of outletSales(o)) {
    const v = st.getVariant(x.variantId);
    if (!v) continue;
    const r = row(v, x.combo), u = +x.units || 0;
    r.all += u;
    if (isFirm(o) && !x.place) { r.brought += u; first(r, x.date); }
    if (!r.last || x.date > r.last) r.last = x.date;
    if (from && x.date < from) continue;
    r.sold += u; r.income += +x.amount || 0; r.net += st.moneyIn(x);
  }
  return [...rows.values()].map((r) => ({ ...r, n: r3(r.n) }));
}
export const outletStock = (o) => outletRows(o).filter((r) => r.n).sort((a, b) => String(a.v.code).localeCompare(String(b.v.code), 'es', { numeric: true }) || a.combo.localeCompare(b.combo));
export const rowPrice = (r) => { const v = r.combo ? st.asCombo(r.v, r.combo) : r.v; return st.unitValue(v, (x) => st.priceGross(st.cutPrice(x, st.outletChannel()))); };
export const outletUnits = (o) => r3(st.sumBy(outletRows(o), (r) => Math.max(0, r.n)));
export const outletValue = (o) => st.round(st.sumBy(outletRows(o), (r) => Math.max(0, r.n) * (rowPrice(r) || 0)));
export const daysSince = (d) => (d ? Math.max(0, Math.round((Date.parse(st.ymd() + 'T12:00') - Date.parse(d + 'T12:00')) / DAY)) : null);
// Días que lleva allí sin venderse ninguna.
export const stillDays = (r) => daysSince(r.last && r.last > r.first ? r.last : r.first);
export const stuck = (o) => outletRows(o).filter((r) => r.n > 0 && outletStale() > 0 && stillDays(r) !== null && stillDays(r) >= outletStale());

// ── De dónde sale lo que se lleva ──────────────────────────
// Lo que tenéis vosotros: todo menos lo que está en alguna tienda. De una variante, también lo que no se dijo de cuál era.
export function atHand(vid, combo = '') {
  const v = st.getVariant(vid), places = new Set(allOutlets().map(outletPlace).filter(Boolean));
  if (!v) return 0;
  const mine = st.sumBy(st.placesOf(vid).filter((p) => !places.has(p.place)), (p) => p.n);
  if (!combo || !st.hasOpts(v)) return Math.max(0, mine);
  const home = st.homeOf(vid);
  let out = 0;
  for (const m of st.movesOf(vid)) if (m.combo === combo) {
    if (m.kind === 'traslado') { if (places.has(m.to || home)) out += m.n; if (places.has(m.place || home)) out -= m.n; } else if (places.has(m.place || home)) out += m.n;
  }
  const total = st.sumBy(st.movesOf(vid).filter((m) => m.combo === combo && m.kind !== 'traslado'), (m) => m.n);
  return Math.max(0, Math.min(mine, total - out + (v.onDemand ? 0 : st.looseQty(v))));
}
function takeFrom(vid, n) {
  const places = new Set(allOutlets().map(outletPlace).filter(Boolean)), out = [];
  for (const p of st.placesOf(vid).filter((x) => !places.has(x.place) && x.n > 0).sort((a, b) => b.home - a.home || b.n - a.n)) {
    const k = Math.min(n, p.n);
    if (k > 0) { out.push({ place: p.home ? '' : p.place, n: k }); n -= k; }
  }
  return out;
}
const placeKey = (vid, p) => (st.homeOf(vid) === p ? '' : p);

// Lleva productos. En depósito cambian de sitio; en firme es una venta. Lo que falte se apunta como hecho o recibido allí.
export function deliver(id, lines, { date = st.ymd(), note = '', orderId = null } = {}) {
  const o = getOutlet(id), p = outletPlace(o), batch = st.uid(), moves = [], sales = [], order = orderId && st.clone(ordersDb.get(orderId));
  for (const { variantId, combo = '', n } of lines) {
    if (!(n > 0)) continue;
    if (isFirm(o)) { sales.push(sellAt(id, { variantId, combo, n, date, notes: note, batch, buys: true }).id); continue; }
    let left = n;
    for (const t of takeFrom(variantId, Math.min(n, atHand(variantId, combo)))) { moves.push(st.addMove({ variantId, combo, kind: 'traslado', n: t.n, place: t.place, to: placeKey(variantId, p), date, note, batch }).id); left -= t.n; }
    if (left > 0) moves.push(st.addMove({ variantId, combo, kind: 'entrada', n: left, place: placeKey(variantId, p), date, note, batch }).id);
  }
  if (order) {
    const rest = lines.map((x) => ({ ...x }));
    ordersDb.update(orderId, { lines: ordersDb.get(orderId).lines.map((l) => { const x = rest.find((y) => y.variantId === l.variantId && (y.combo || '') === (l.combo || '') && y.n > 0); if (!x) return l; const k = Math.min(x.n, linePending(l)); x.n -= k; return { ...l, sent: (+l.sent || 0) + k }; }) });
  }
  return { batch, undo: () => { moves.forEach((m) => st.deleteMove(m)); sales.forEach((s) => st.deleteSale(s)); if (order) ordersDb.update(orderId, { lines: order.lines }); } };
}
// Trae de vuelta lo que no se vende. «to» vacío: cada cosa a su sitio habitual.
export function takeBack(id, lines, { date = st.ymd(), to = '', note = '' } = {}) {
  const p = outletPlace(getOutlet(id)), batch = st.uid(), ids = [];
  for (const { variantId, combo = '', n } of lines) if (n > 0) ids.push(st.addMove({ variantId, combo, kind: 'traslado', n, place: placeKey(variantId, p), to: placeKey(variantId, to), date, note, batch }).id);
  return { undo: () => ids.forEach((m) => st.deleteMove(m)) };
}
export function ensureChannel() {
  const c = outletChannel(), l = S().settings.channels || [];
  if (!l.includes(c)) st.putSettings({ channels: [...l, c] });
  return c;
}
// Una venta en la tienda. Resta de lo que hay allí, o de lo vuestro si la tienda lo compra.
export function sellAt(id, { variantId, combo = '', n, date = st.ymd(), paid = false, paidTo = '', due = null, notes = '', batch = '', buys = false }) {
  const o = getOutlet(id), p = outletPlace(o), channel = ensureChannel();
  const data = { variantId, combo, units: n, date, outletId: id, channel, notes, batch, owed: !paid, dueAt: paid ? '' : due ?? payDate(o, date), paidAt: paid ? date : '', paidTo: paid ? paidTo : '' };
  if (buys) return st.addSale({ ...data, place: takeFrom(variantId, n)[0]?.place || '' });
  const here = outletRows(o).find((r) => r.v.id === variantId && r.combo === combo)?.n || 0;
  return st.addSale({ ...data, place: placeKey(variantId, p), stock: Math.max(0, Math.min(n, here)) }, { stock: false });
}
export function settle(id, lines, opts = {}) {
  const batch = st.uid(), ids = lines.filter((x) => x.n > 0).map((x) => sellAt(id, { ...x, ...opts, batch }).id);
  return { ids, undo: () => ids.forEach((s) => st.deleteSale(s)) };
}
// Entregas y recogidas, juntas las que se hicieron a la vez.
export function outletTrips(o) {
  const p = outletPlace(o), m = new Map();
  for (const x of st.allMoves()) {
    if (!x.variantId || x.saleId) continue;
    const home = st.homeOf(x.variantId), at = (x.place || home) === p, to = (x.to || home) === p, tr = x.kind === 'traslado';
    if (tr ? at === to : !at || x.kind !== 'entrada') continue;
    const out = tr && at, k = x.batch ? x.batch : `${x.date}|${out}`;
    if (!m.has(k)) m.set(k, { key: k, date: x.date, out, lines: [], note: x.note || '' });
    const same = m.get(k).lines.find((l) => l.variantId === x.variantId && (l.combo || '') === (x.combo || ''));
    if (same) same.n += +x.n; else m.get(k).lines.push({ ...x, n: +x.n });
  }
  if (isFirm(o)) for (const x of outletSales(o)) { const k = x.batch || x.id; if (!m.has(k)) m.set(k, { key: k, date: x.date, out: false, lines: [], note: x.notes || '' }); m.get(k).lines.push({ variantId: x.variantId, combo: x.combo, n: x.units, amount: x.amount, name: x.name }); }
  return [...m.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

// ── Lo que nos piden ───────────────────────────────────────
export const ordersDb = crud('outOrders', () => ({ outletId: '', date: st.ymd(), due: '', lines: [], closed: '', notes: '' }));
export const linePending = (l) => Math.max(0, (+l.n || 0) - (+l.sent || 0));
export const orderPending = (x) => (x.closed ? 0 : st.sumBy(x.lines, linePending));
export const ordersOf = (id) => st.alive(S().outOrders).filter((x) => x.outletId === id).sort((a, b) => (orderPending(b) > 0) - (orderPending(a) > 0) || String(b.date).localeCompare(String(a.date)) || b.c - a.c);
export const openOrders = () => st.alive(S().outOrders).filter((x) => getOutlet(x.outletId) && orderPending(x)).sort((a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')) || String(a.date).localeCompare(String(b.date)));
// Todo lo pedido y sin entregar, sumado entre tiendas, con lo que tenéis: así se ve qué hay que hacer.
export function demand() {
  const m = new Map();
  for (const x of openOrders()) for (const l of x.lines) {
    const n = linePending(l);
    if (!n) continue;
    const k = l.variantId ? `${l.variantId}|${l.combo || ''}` : 't:' + st.norm(l.text);
    if (!m.has(k)) m.set(k, { key: k, variantId: l.variantId, combo: l.combo || '', text: l.text || '', n: 0, from: new Set(), have: l.variantId ? atHand(l.variantId, l.combo) : 0 });
    const r = m.get(k); r.n += n; r.from.add(x.outletId);
  }
  return [...m.values()].map((r) => ({ ...r, from: [...r.from], miss: Math.max(0, r.n - r.have) })).sort((a, b) => b.miss - a.miss || b.n - a.n);
}

// ── Espacio ────────────────────────────────────────────────
// Un espacio: { id, name, kind, w, h, d (cm), cap (piezas que caben), fits: [tipos de producto], notes }
// Las piezas se reparten primero en los espacios de su tipo y lo que sobre, en los que admiten de todo.
export function spaceUse(o) {
  const spaces = (o.spaces || []).map((x) => ({ x, cap: has(x.cap) ? +x.cap : null, used: 0 })), kinds = new Map();
  for (const r of outletRows(o)) if (r.n > 0) kinds.set(r.v.supportName, (kinds.get(r.v.supportName) || 0) + r.n);
  let loose = 0;
  for (const [k, n0] of kinds) {
    let n = n0;
    for (const s of [...spaces.filter((y) => y.x.fits?.includes(k)), ...spaces.filter((y) => !y.x.fits?.length)]) {
      const t = s.cap === null ? n : Math.min(n, Math.max(0, s.cap - s.used));
      s.used += t; n -= t;
      if (!n) break;
    }
    loose += n;
  }
  const known = spaces.filter((s) => s.cap !== null);
  return { spaces, loose, cap: known.length ? st.sumBy(known, (s) => s.cap) : null, free: known.length ? st.sumBy(known, (s) => s.cap - s.used) : null, full: known.length > 0 && known.length === spaces.length };
}

// ── Resumen y avisos ───────────────────────────────────────
export function outletStats(o, from = '') {
  const sales = outletSales(o).filter((x) => !from || x.date >= from);
  const income = st.sumBy(sales, (x) => x.amount), net = st.sumBy(sales, st.moneyIn), rent = outletRentPaid(o, from), units = st.sumBy(sales, (x) => x.units);
  return { units, income: st.round(income), fee: st.round(income - net), rent: st.round(rent), net: st.round(net - rent), sales };
}
export function outletAlerts(o) {
  const out = [], today = st.ymd(), late = st.sumBy(outletOwed(o).filter((x) => x.dueAt && x.dueAt < today), st.pendingOf), ord = ordersOf(o.id).filter(orderPending);
  if (ord.length) out.push({ go: 'pedidos', text: ord.length === 1 ? 'Un pedido por preparar' : `${ord.length} pedidos por preparar`, sub: ord.some((x) => x.due && x.due < today) ? 'con retraso' : `${st.fmtNum(st.sumBy(ord, orderPending))} ud.` });
  if (late) out.push({ go: 'cuentas', text: 'Un pago con retraso', sub: st.fmtMoney(late) });
  if (o.nextAt && o.nextAt <= today) out.push({ go: 'ficha', text: o.next || 'Hoy toca hablar con la tienda', sub: '' });
  if (o.until && daysTo(o.until) <= 30) out.push({ go: 'ficha', text: o.until < today ? 'El acuerdo ha vencido' : 'El acuerdo vence pronto', sub: '' });
  if (outletRows(o).some((r) => r.n < 0)) out.push({ go: 'stock', text: 'Hay menos piezas de las que salen en las cuentas', sub: 'haz un recuento' });
  return out;
}
const daysTo = (d) => Math.round((Date.parse(d + 'T12:00') - Date.parse(st.ymd() + 'T12:00')) / DAY);
export const outletsAlert = () => allOutlets().filter((o) => outletAlerts(o).some((x) => x.go !== 'stock')).length;
// Sitios apartados de la web que todavía no tienen ficha de tienda: seguramente son tiendas en depósito o ferias.
export const loosePlaces = () => st.allPlaces().filter((p) => st.placeCfg(p).away && !outletByPlace(p));

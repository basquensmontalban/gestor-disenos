// Descuentos: los datos. El precio del producto nunca cambia: el rebajado se calcula cada vez, así que al acabar un
// descuento todo vuelve solo a su precio.
//   { name, how: 'pct' | 'eur', n, to: 'all' | 'kinds' | 'items', kinds ['tipo:CÓDIGO'], vids, channels, from, until, round, off }
// Si a un producto le tocan varios, manda el más concreto (el suyo, el de su tipo, el general); no se suman.
import * as st from './store.js';
import { crud } from './ledger.js';

const has = (x) => x !== null && x !== undefined && x !== '' && !isNaN(+x);
export const discountsDb = crud('discounts', () => ({ name: '', how: 'pct', n: null, to: 'all', kinds: [], vids: [], channels: [], from: st.ymd(), until: '', round: '', off: false }));
export const allDiscounts = () => st.alive(st.S.discounts || {}).sort((a, b) => String(b.from).localeCompare(String(a.from)) || (b.c || 0) - (a.c || 0));
export const kindOfItem = (v) => `${st.getWork(v.workId)?.type || ''}:${v.support}`;
export const discountOn = (d, day = st.ymd()) => !d.off && +d.n > 0 && (!d.from || d.from <= day) && (!d.until || d.until >= day);
export const discountPhase = (d, day = st.ymd()) => (!(+d.n > 0) ? 'vacio' : d.off ? 'parado' : d.from && d.from > day ? 'luego' : d.until && d.until < day ? 'fin' : 'activo');
export const discountText = (d) => (d.how === 'eur' ? `−${st.fmtMoney(+d.n || 0)}` : `−${st.fmtNum(+d.n || 0)} %`);
// Sin elegir canales vale en todos los vuestros. En las tiendas físicas, solo si se elige: allí el precio está acordado.
const inChannel = (d, c) => (d.channels?.length ? !!c && d.channels.includes(c) : c !== st.outletChannel());
export const discountHits = (d, v) => (d.to === 'items' ? (d.vids || []).includes(v.id) : !v.noDto && (d.to === 'all' || (d.kinds || []).includes(kindOfItem(v))));
const RANK = { items: 3, kinds: 2, all: 1 };

// ── Redondeo ───────────────────────────────────────────────
export const ROUNDS = [['', 'Al céntimo'], ['0.5', 'De 50 en 50 céntimos'], ['1', 'Al euro'], ['.95', 'Acabado en ,95'], ['.9', 'Acabado en ,90']];
export function roundTo(x, mode = '', dir = 'round') {
  if (!(x > 0)) return 0;
  const end = mode[0] === '.' ? +mode : 0, step = end ? 1 : +mode || 0.01;
  const r = Math[dir](st.round((x - end) / step * 1e4) / 1e4) * step + end;
  return Math.max(0.01, st.round(r < 0.01 ? x : r));
}

// ── Precio rebajado ────────────────────────────────────────
const vatOf = (v) => (+v.vat || 0) / 100;
export const toGross = (v, p) => (has(p) ? (st.S.settings.priceWithVat ? +p : +p * (1 + vatOf(v))) : null);
export const fromGross = (v, g) => (st.S.settings.priceWithVat ? st.round(g) : g / (1 + vatOf(v)));
function lower(d, gross) {
  const cut = d.how === 'eur' ? gross - +d.n : gross * (1 - Math.min(100, +d.n) / 100);
  if (cut <= 0) return gross;                       // un descuento que deja el precio a cero no se aplica
  const r = roundTo(cut, d.round || '');
  return r < gross ? r : st.round(cut);
}
export function discountFor(v, channel = null, day = st.ymd()) {
  let best = null, top = 0;
  const p = toGross(v, v.price);
  for (const d of allDiscounts()) {
    if (!discountOn(d, day) || !inChannel(d, channel) || !discountHits(d, v)) continue;
    const rank = RANK[d.to] || 0;
    if (rank > top || (rank === top && has(v.price) && lower(d, p) < lower(best, p))) { best = d; top = rank; }
  }
  return best;
}
// El producto (o una de sus variantes) con el precio que tiene ese día en ese canal. dto y was dicen de dónde sale.
export function cutPrice(v, channel = null, day) {
  if (!has(v.price) || !(+v.price > 0)) return v;
  const d = discountFor(v, channel, day);
  if (!d) return v;
  const was = toGross(v, v.price), g = lower(d, was);
  return g < was ? { ...v, price: fromGross(v, g), dto: d, was: +v.price } : v;
}
// El canal con el que se enseña el precio: el de la web si se vende allí; si no, el primero de los suyos.
export const mainChannel = (v) => { const l = (v.channels || []).filter((c) => (st.S.settings.channels || []).includes(c)); return v.shop?.on || l.includes(st.shopChannel()) ? st.shopChannel() : l[0] || null; };
// De qué precio a qué precio va ahora: { d, was: [min, max], now: [min, max] }, o null si no hay descuento.
export function saleRange(v, channel = mainChannel(v), day) {
  const l = st.eachCombo(v).map((x) => x.v).filter((x) => has(x.price)), c = l.map((x) => cutPrice(x, channel, day)), d = c.find((x) => x.dto)?.dto;
  if (!d) return null;
  const mm = (a) => [Math.min(...a), Math.max(...a)];
  return { d, was: mm(l.map((x) => +x.price)), now: mm(c.map((x) => +x.price)) };
}

// ── El precio tachado ──────────────────────────────────────
// En España, el precio anterior que se enseña es el más bajo de los 30 días anteriores (art. 20 de la Ley 7/1996). Mira los
// cambios de precio del historial y los otros descuentos que hubo. Orientativo: solo sabe lo que se ha apuntado aquí.
const back = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
export function lowerBefore(d) {
  const start = d.from || st.ymd(), since = back(start, 30), out = [], chs = d.channels?.length ? d.channels : null;
  const t0 = Date.parse(since + 'T00:00'), t1 = Date.parse(start + 'T23:59');
  const others = allDiscounts().filter((x) => x.id !== d.id && !x.off && +x.n > 0 && (x.from || '0') < start && (x.until || '9') >= since && (!chs || !x.channels?.length || x.channels.some((c) => chs.includes(c))));
  for (const v of st.works().flatMap((w) => st.variantsOf(w.id))) {
    if (!discountHits(d, v)) continue;
    const hist = st.logOf(v.workId).filter((l) => l.at >= t0 && l.at <= t1).flatMap((l) => l.changes);
    let low = null;
    for (const { c, v: x } of st.eachCombo(v)) {
      if (!has(x.price)) continue;
      const olds = hist.map((h) => (c ? (h.f === `v.${v.id}.combos` ? h.old?.[c.key]?.price : null) : h.f === `v.${v.id}.price` ? h.old : null)).filter((p) => has(p) && +p > 0).map((p) => toGross(v, p));
      for (const o of others) if (discountHits(o, v)) olds.push(lower(o, toGross(v, x.price)));
      const m = olds.length ? Math.min(...olds) : null, now = toGross(v, x.price);
      if (m !== null && m < now - 0.004 && (!low || now - m > low.now - low.was)) low = { v, was: st.round(m), now: st.round(now) };
    }
    if (low) out.push(low);
  }
  return out;
}

// ── En el Calendario ───────────────────────────────────────
export function discountDates() {
  const out = [];
  for (const d of allDiscounts()) {
    if (d.off || !(+d.n > 0)) continue;
    const title = [d.name || 'Descuento', discountText(d)].join(' ');
    if (d.from) out.push([d, 'ini', d.from, title, 'Empieza']);
    if (d.until) out.push([d, 'fin', d.until, title, 'Último día']);
  }
  return out;
}

// ── Precio según el margen ─────────────────────────────────
// El que deja ese margen en el canal que menos deja, sin contar descuentos. null si no se puede.
export function priceForMargin(v, pct) {
  const s = st.S.settings, cost = (+v.costMat || 0) + (+v.hours || 0) * (+s.hourRate || 0);
  if (!(cost > 0)) return null;
  const chs = (v.channels || []).filter((c) => (s.channels || []).includes(c));
  let net = 0;
  for (const c of chs.length ? chs : [null]) {
    const cfg = (c && s.channelCfg?.[c]) || {}, left = 1 - (+s.reserve || 0) / 100 - (1 + vatOf(v)) * (+cfg.pct || 0) / 100 - pct / 100;
    if (left <= 0.005) return null;
    net = Math.max(net, (cost + (+cfg.fixed || 0) + (+cfg.ship || 0)) / left);
  }
  return net * (1 + vatOf(v));
}

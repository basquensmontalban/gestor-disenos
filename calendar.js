// Calendario: los datos. Reúne las fechas que ya guarda la app (pagos, cobros, pedidos, acuerdos, reservas) y los
// eventos escritos a mano. Lo que sale solo no se guarda aquí: se calcula cada vez desde su sitio, así que nunca hay dos fechas.
import * as st from './store.js';
import { crud } from './ledger.js';
import { allItems, itemsDb, getSec, secOf, pathOf } from './todo.js';
import { restockable, restockDay, restockOf, putRestock, sampleEta, datedSets } from './plan.js';
import { dueSteps, moveStep, partOf } from './apertura.js';
import { allPosts, postsDb, siteName } from './anuncios.js';
import { allJobs, jobOpen, jobLeft, jobStart, jobDays, jobsDb, orderStart, orderDays } from './jobs.js';

const S = () => st.S;
const DAY = 864e5;
const p2 = (n) => String(n).padStart(2, '0');
const utc = (d) => Date.parse(d + 'T12:00:00Z');
const iso = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d, n) => iso(utc(d) + n * DAY);
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / DAY);
export const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '') && iso(utc(d)) === d;
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();   // m: 1-12

// ── Tipos de evento ────────────────────────────────────────
// Color: uno de los once de Google Calendar, para que se vean igual en los dos sitios. warn: «d3» = tres días antes a las 9.
export const COLORS = [['11', 'Rojo', '#d50000'], ['4', 'Coral', '#e67c73'], ['6', 'Naranja', '#f4511e'], ['5', 'Amarillo', '#f6bf26'], ['2', 'Verde claro', '#33b679'], ['10', 'Verde', '#0b8043'], ['7', 'Azul claro', '#039be5'], ['9', 'Azul', '#3f51b5'], ['1', 'Lila', '#7986cb'], ['3', 'Morado', '#8e24aa'], ['8', 'Gris', '#616161']];
export const WARNS = [['no', 'Sin aviso'], ['d1', 'El día antes, a las 9'], ['d2', 'Dos días antes'], ['d3', 'Tres días antes'], ['d7', 'Una semana antes'], ['d14', 'Dos semanas antes']];
export const TIMED_WARNS = [['m0', 'A la hora'], ['m30', 'Media hora antes'], ['m60', 'Una hora antes'], ['m120', 'Dos horas antes']];
const BASE = { pago: ['11', 'd1'], cobro: ['10', 'd1'], pedido: ['7', 'd3'], tienda: ['9', 'd3'], reserva: ['8', 'd1'], encargo: ['3', 'd3'], reponer: ['6', 'd1'], tarea: ['1', 'd1'], apertura: ['4', 'd3'], feria: ['5', 'd7'], muestra: ['2', 'no'], diseno: ['4', 'd1'], campana: ['5', 'd1'], anuncio: ['3', 'd1'], impuesto: ['11', 'd7'], otro: ['1', 'd1'] };
export function kindCfg(k) {
  const c = S().settings.calCfg?.[k] || {}, b = BASE[k] || BASE.otro;
  return { color: c.color || b[0], warn: c.warn || b[1], off: !!c.off, noG: !!c.noG };
}
export const putKind = (k, patch) => st.putSettings({ calCfg: { ...(S().settings.calCfg || {}), [k]: { ...(S().settings.calCfg?.[k] || {}), ...patch } } });
export const colorOf = (k) => COLORS.find((c) => c[0] === kindCfg(k).color)?.[2] || '#7986cb';

// ── Repeticiones ───────────────────────────────────────────
// Se guardan como en Google (RRULE), para que sean las mismas en los dos sitios.
export const REPEATS = [['', 'No se repite'], ['w1', 'Cada semana'], ['w2', 'Cada dos semanas'], ['m1', 'Cada mes'], ['m2', 'Cada dos meses'], ['m3', 'Cada tres meses'], ['m6', 'Cada seis meses'], ['y1', 'Cada año']];
const parseRule = (r) => Object.fromEntries(String(r || '').replace(/^RRULE:/, '').split(';').filter(Boolean).map((x) => { const i = x.indexOf('='); return [x.slice(0, i).toUpperCase(), x.slice(i + 1)]; }));
const buildRule = (p) => Object.entries(p).map(([k, v]) => `${k}=${v}`).join(';');
const untilDay = (u) => (u ? `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}` : '');
export function ruleFor(rep, date, until = '') {
  if (!rep) return '';
  const p = { FREQ: { w: 'WEEKLY', m: 'MONTHLY', y: 'YEARLY' }[rep[0]] }, n = +rep.slice(1), d = +date.slice(8);
  if (n > 1) p.INTERVAL = n;
  // El 31 pasa al último día en los meses cortos, igual que en los gastos fijos.
  if (rep[0] === 'm' && d > 28) { p.BYMONTHDAY = Array.from({ length: d - 27 }, (_, i) => 28 + i).join(','); p.BYSETPOS = -1; }
  if (until) p.UNTIL = until.replace(/-/g, '');
  return normRule(buildRule(p));
}
export function normRule(r) {
  const p = parseRule(r);
  if (!p.FREQ) return '';
  delete p.WKST; if (p.INTERVAL === '1') delete p.INTERVAL;
  if (p.UNTIL) p.UNTIL = p.UNTIL.slice(0, 8);
  return Object.keys(p).sort().map((k) => `${k}=${p[k]}`).join(';');
}
export function repeatOf(rule, date) {
  if (!rule) return '';
  const bare = normRule(buildRule({ ...parseRule(rule), UNTIL: '' }).replace(/;?UNTIL=/, ''));
  return REPEATS.find(([k]) => k && ruleFor(k, date) === bare)?.[0] ?? 'otra';
}
export const ruleUntil = (rule) => untilDay(parseRule(rule).UNTIL);
const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const wday = (d) => new Date(utc(d)).getUTCDay();
// Días de una repetición entre from y to (incluidos).
export function expand(date, rule, from, to) {
  if (!isDay(date)) return [];
  if (!rule) return date >= from && date <= to ? [date] : [];
  const p = parseRule(rule), n = Math.max(1, +p.INTERVAL || 1), until = untilDay(p.UNTIL), max = +p.COUNT || Infinity, out = [];
  const [y0, m0, d0] = date.split('-').map(Number), by = (p.BYDAY || '').split(',').filter(Boolean), md = (p.BYMONTHDAY || '').split(',').filter(Boolean).map(Number), pos = (p.BYSETPOS || '').split(',').filter(Boolean).map(Number);
  const inMonth = (y, m) => {
    const last = lastDay(y, m), mk = (d) => `${y}-${p2(m)}-${p2(d)}`; let l;
    if (md.length) l = md.map((d) => (d < 0 ? last + 1 + d : d)).filter((d) => d >= 1 && d <= last && (!by.length || by.some((b) => WD[wday(mk(d))] === b.slice(-2))));
    else if (by.length) l = by.flatMap((b) => { const k = WD.indexOf(b.slice(-2)), nth = parseInt(b, 10) || 0, all = []; for (let d = 1; d <= last; d++) if (wday(mk(d)) === k) all.push(d); return !nth ? all : [nth > 0 ? all[nth - 1] : all[all.length + nth]].filter(Boolean); });
    else l = d0 <= last ? [d0] : [];
    return [...new Set(l)].sort((a, b) => a - b).map(mk);
  };
  const setpos = (l) => (pos.length ? pos.map((k) => (k > 0 ? l[k - 1] : l[l.length + k])).filter(Boolean).sort() : l);
  let count = 0;
  for (let k = 0; k < 6000; k++) {
    let l, start;
    if (p.FREQ === 'DAILY') { start = addDays(date, k * n); l = by.length && !by.some((b) => b.slice(-2) === WD[wday(start)]) ? [] : [start]; }
    else if (p.FREQ === 'WEEKLY') { const mon = addDays(date, -((wday(date) + 6) % 7) + k * n * 7); start = mon; l = (by.length ? by.map((b) => addDays(mon, (WD.indexOf(b.slice(-2)) + 6) % 7)) : [addDays(date, k * n * 7)]).sort(); }
    else if (p.FREQ === 'MONTHLY') { const t = m0 - 1 + k * n, y = y0 + Math.floor(t / 12), m = (t % 12) + 1; start = `${y}-${p2(m)}-01`; l = inMonth(y, m); }
    else if (p.FREQ === 'YEARLY') { const y = y0 + k * n; start = `${y}-01-01`; const ms = (p.BYMONTH || '').split(',').filter(Boolean).map(Number); l = (ms.length ? ms : [m0]).flatMap((m) => inMonth(y, m)); }
    else return date >= from && date <= to ? [date] : [];
    if (start > to || (until && start > until)) break;
    for (const d of setpos(l)) {
      if (d < date) continue;
      if (++count > max || (until && d > until)) return out;
      if (d >= from && d <= to) out.push(d);
    }
    if (count >= max) break;
  }
  return out;
}

// ── Eventos escritos a mano ────────────────────────────────
// Un evento repetido es un solo registro: rule dice cuándo se repite, ex los días cambiados o quitados y done los días hechos.
export const eventsDb = crud('events', () => ({ title: '', date: st.ymd(), end: '', time: '', timeEnd: '', kind: '', rule: '', ex: {}, todo: false, done: {}, who: [], link: null, warn: '', notes: '', place: '', prep: 0, prepDone: {} }));
export const allEvents = () => st.alive(S().events);
// Las veces que cae un evento entre dos fechas.
export function timesOf(ev, from, to) {
  const len = ev.end && ev.end > ev.date ? daysBetween(ev.date, ev.end) : 0, out = [];
  // Un día movido de sitio puede venir de fuera del intervalo.
  const days = new Set(expand(ev.date, ev.rule, addDays(from, -len), to));
  for (const [d, x] of Object.entries(ev.ex || {})) { if (!x) continue; if (x.del) days.delete(d); else if (x.date) { days.delete(d); if (x.date <= to && addDays(x.date, len) >= from) out.push({ day: d, date: x.date, time: x.time ?? ev.time, title: x.title || ev.title }); } }
  for (const d of days) out.push({ day: d, date: d, time: ev.time, title: ev.title });
  return out.map((x) => ({ ...x, end: len ? addDays(x.date, len) : '' }));
}
const ownItem = (ev, x) => ({ key: `ev|${ev.id}|${x.day}`, own: true, ev, day: x.day, kind: ev.kind || 'otro', date: x.date, end: x.end, time: x.time || '', timeEnd: ev.timeEnd || '', title: x.title || 'Sin título', todo: !!ev.todo, done: !!ev.done?.[x.day] });

// ── Lo que sale solo ───────────────────────────────────────
// Cada elemento: { key, kind, date, title, sub, amount, src: { t, … }, done, fixed (no se puede mover) }
export const prodName = (vid, combo) => { const v = st.getVariant(vid), w = v && st.getWork(v.workId); return v ? [w ? st.workTitle(w) : v.code, v.supportName, combo ? st.comboLabel(v, combo) : ''].filter(Boolean).join(' · ') : ''; };
export function autoItems(from, to) {
  const out = [], today = st.ymd();
  for (const f of st.allFixed()) {
    if (f.off || !f.concept || !(+f.amount > 0)) continue;
    for (const d of st.dueDates(f, to)) if (d >= from) out.push({ key: `pago|${f.id}|${d}`, kind: 'pago', date: d, title: f.concept, verb: 'Pagar', sub: st.everyName(f.every).toLowerCase(), amount: +f.amount, src: { t: 'fijo', id: f.id }, done: d <= today, fixed: true });
  }
  for (const x of st.owedExpenses()) if (isDay(x.payAt)) out.push({ key: `gasto|${x.id}`, kind: 'pago', date: x.payAt, title: x.concept || x.supplier || 'un gasto', verb: 'Pagar', sub: x.concept ? x.supplier || '' : '', amount: +x.amount || 0, src: { t: 'gasto', id: x.id } });
  for (const j of allJobs()) {
    if (!jobOpen(j) || !isDay(j.due)) continue;
    const title = j.title || 'sin título', start = jobStart(j);
    out.push({ key: `encargo|${j.id}`, kind: 'encargo', date: j.due, title, verb: 'Entregar encargo', sub: j.state === 'nuevo' ? 'por confirmar' : j.state === 'listo' ? 'está listo' : '', amount: jobLeft(j), who: j.client, src: { t: 'encargo', id: j.id } });
    if (start && j.state === 'aceptado') out.push({ key: `hacer|${j.id}`, kind: 'encargo', date: start, title, verb: 'Empezar encargo', sub: jobDays(j) === 1 ? 'un día de trabajo' : `${jobDays(j)} días hasta la entrega`, who: j.client, src: { t: 'hacer', id: j.id }, fixed: true });
  }
  for (const v of restockable()) {
    const on = restockOf(v), r = on ? null : restockDay(v);
    if (on && isDay(on.eta)) out.push({ key: `llega|${v.id}`, kind: 'reponer', date: on.eta, title: prodName(v.id), verb: 'Llegan', sub: 'reposición en marcha', src: { t: 'llega', id: v.id } });
    if (r) out.push({ key: `reponer|${v.id}`, kind: 'reponer', date: r.date, title: prodName(v.id), verb: 'Reponer', sub: `quedan ${st.fmtNum(r.left)}, ${r.month === 1 ? 'se vende una' : `se venden unas ${r.month}`} al mes`, src: { t: 'reponer', id: v.id }, fixed: true, est: true });
  }
  for (const x of st.allSamples()) { const e = sampleEta(x); if (e) out.push({ key: `muestra|${x.id}`, kind: 'muestra', date: e.date, title: prodName(x.variantId) || st.workTitle(st.getWork(x.workId)), verb: 'Llega la muestra', sub: [x.supplier, e.est ? `suele tardar ${e.est === 1 ? 'un día' : `${e.est} días`}` : ''].filter(Boolean).join(' · '), src: { t: 'muestra', id: x.id } }); }
  for (const w of st.works()) if (isDay(w.nextAt)) out.push({ key: `obra|${w.id}`, kind: 'diseno', date: w.nextAt, title: `${st.workTitle(w)}: ${w.next || 'próximo paso'}`, sub: '', src: { t: 'obra', id: w.id } });
  for (const e of allEvents()) if (+e.prep) for (const x of timesOf(e, addDays(from, +e.prep), addDays(to, +e.prep))) out.push({ key: `prep|${e.id}|${x.day}`, kind: e.kind || 'otro', date: addDays(x.date, -e.prep), title: x.title || 'Sin título', verb: 'Preparar', sub: `es el ${new Date(x.date + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`, src: { t: 'prep', id: e.id, day: x.day }, done: !!e.prepDone?.[x.day] || x.date < today, fixed: true });
  for (const x of allItems()) if (!x.done && isDay(x.date)) out.push({ key: `lista|${x.id}`, kind: 'tarea', date: x.date, title: x.text, sub: [getSec(secOf(x))?.name, ...pathOf(x).map((p) => p.text)].filter(Boolean).join(' › '), warn: x.warn || '', src: { t: 'lista', id: x.id } });
  for (const x of dueSteps()) out.push({ key: `apertura|${x.id}`, kind: 'apertura', date: x.date, title: x.text, sub: partOf(x.part).name, src: { t: 'apertura', id: x.id } });
  for (const p of allPosts()) if (p.state === 'borrador' && isDay(p.when)) out.push({ key: `anuncio|${p.id}`, kind: 'anuncio', date: p.when, title: prodName(p.variantId), verb: `Publicar en ${siteName(p.site)}`, sub: '', src: { t: 'anuncio', id: p.id } });
  out.push(...datedSets(from, to));
  for (const [d, k, date, title, verb] of st.discountDates()) out.push({ key: `dto|${d.id}|${k}`, kind: 'campana', date, title, verb, sub: 'los precios de la web se envían ese día', src: { t: 'dto', id: d.id }, done: date < today, fixed: true });
  // Lo que tiene que pagar la misma tienda o el mismo canal el mismo día es un solo cobro.
  const by = new Map();
  for (const x of st.owedSales()) {
    if (!isDay(x.dueAt)) continue;
    const who = st.soldAt(x), k = `cobro|${x.outletId || who || x.id}|${x.dueAt}`;
    if (!by.has(k)) by.set(k, { key: k, kind: 'cobro', date: x.dueAt, title: who || prodName(x.variantId, x.combo) || x.name || 'Una venta', verb: 'Cobrar', sub: '', amount: 0, src: { t: 'cobro', ids: [], outletId: x.outletId || '' } });
    const it = by.get(k); it.amount = st.round(it.amount + st.pendingOf(x)); it.src.ids.push(x.id); it.sub = it.src.ids.length === 1 ? '1 venta' : `${it.src.ids.length} ventas`;
  }
  out.push(...by.values());
  for (const o of st.allOutlets()) {
    for (const x of st.ordersOf(o.id)) {
      if (!isDay(x.due) || !st.orderPending(x)) continue;
      const n = st.orderPending(x);
      out.push({ key: `pedido|${x.id}`, kind: 'pedido', date: x.due, title: o.name, verb: 'Entregar pedido', sub: n === 1 ? 'falta 1 pieza' : `faltan ${st.fmtNum(n)} piezas`, src: { t: 'pedido', id: x.id, outletId: o.id } });
      const start = orderStart(x);
      if (start) out.push({ key: `hacerped|${x.id}`, kind: 'pedido', date: start, title: o.name, verb: 'Empezar pedido', sub: orderDays(x) === 1 ? 'falta por hacer, y tarda un día' : `falta por hacer, y tarda ${orderDays(x)} días`, src: { t: 'hacerped', id: x.id }, fixed: true });
    }
    if (o.state === 'cerrada') continue;
    if (isDay(o.nextAt)) out.push({ key: `paso|${o.id}`, kind: 'tienda', date: o.nextAt, title: `${o.name}: ${o.next || 'hablar con la tienda'}`, sub: 'próximo paso', src: { t: 'paso', id: o.id } });
    if (isDay(o.until)) out.push({ key: `acuerdo|${o.id}`, kind: 'tienda', date: o.until, title: `${o.name}: vence el acuerdo`, sub: '', src: { t: 'acuerdo', id: o.id } });
  }
  for (const v of st.alive(S().variants)) for (const x of v.holds || []) if (isDay(x.until)) out.push({ key: `reserva|${v.id}|${x.id}`, kind: 'reserva', date: x.until, title: prodName(v.id, x.combo), verb: 'Fin de la reserva', sub: x.n > 1 ? `${x.n} piezas` : '', who: x.who || '', src: { t: 'reserva', id: v.id, hold: x.id } });
  return out.filter((x) => !kindCfg(x.kind).off && x.date >= from && x.date <= to);
}
// El título entero, como se lee en Google. plain: sin importes ni nombres de clientes.
export const fullTitle = (x, plain = false) => [x.verb ? `${x.verb}: ${x.title}` : x.title, !plain && x.amount ? st.fmtMoney(x.amount) : '', !plain && x.who ? `para ${x.who}` : ''].filter(Boolean).join(', ');

const order = (a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || String(a.title).localeCompare(String(b.title), 'es');
export function itemsIn(from, to) {
  const own = allEvents().filter((e) => !kindCfg(e.kind || 'otro').off).flatMap((e) => timesOf(e, from, to).map((x) => ownItem(e, x)));
  return [...autoItems(from, to), ...own].sort(order);
}
// Atrasado: lo que sale solo y sigue pendiente, y los eventos marcados como tarea. De una tarea repetida, solo la última vez.
export function lateItems() {
  const today = st.ymd(), y = addDays(today, -1);
  const own = allEvents().filter((e) => e.todo && !kindCfg(e.kind || 'otro').off).flatMap((e) => { const l = timesOf(e, addDays(today, -400), y).sort(order).slice(-1).map((x) => ownItem(e, x)); return l.filter((x) => !x.done); });
  return [...autoItems('2000-01-01', y).filter((x) => !x.done), ...own].sort(order);
}
export const calAlert = () => lateItems().length + itemsIn(st.ymd(), st.ymd()).filter((x) => !x.done && !x.est && (!x.own || x.todo)).length;

// ── Cambios ────────────────────────────────────────────────
// Mueve algo que sale solo: cambia la fecha en su sitio.
export function moveAuto(x, date) {
  const { t, id } = x.src;
  if (t === 'cobro') for (const id of x.src.ids) st.updateSale(id, { dueAt: date });
  else if (t === 'pedido') st.ordersDb.update(x.src.id, { due: date });
  else if (t === 'lista') { const x = itemsDb.get(id), rep = repeatOf(x.rule, x.date); itemsDb.update(id, { date, rule: x.rule && rep !== 'otra' ? ruleFor(rep, date) : x.rule }); }
  else if (t === 'apertura') return moveStep(id, date);
  else if (t === 'llega') putRestock(x.src.id, { ...st.getVariant(x.src.id).restock, eta: date });
  else if (t === 'muestra') st.updateSample(x.src.id, { eta: date });
  else if (t === 'obra') st.updateWork(x.src.id, { nextAt: date });
  else if (t === 'anuncio') postsDb.update(id, { when: date });
  else if (t === 'gasto') st.updateExpense(x.src.id, { payAt: date });
  else if (t === 'encargo') jobsDb.update(x.src.id, { due: date });
  else if (t === 'paso') st.updateOutlet(x.src.id, { nextAt: date });
  else if (t === 'acuerdo') st.updateOutlet(x.src.id, { until: date });
  else if (t === 'reserva') st.putHolds(x.src.id, st.getVariant(x.src.id).holds.map((y) => (y.id === x.src.hold ? { ...y, until: date } : y)));
}
export function setDone(ev, day, on) {
  const e = eventsDb.get(ev.id), done = { ...(e?.done || {}) };
  if (on) done[day] = st.ymd(); else delete done[day];
  if (e) eventsDb.update(e.id, { done });
}
export const dropDay = (ev, day) => { const e = eventsDb.get(ev.id), before = st.clone(e.ex || {}); eventsDb.update(e.id, { ex: { ...before, [day]: { del: 1 } } }); return () => eventsDb.update(e.id, { ex: before }); };

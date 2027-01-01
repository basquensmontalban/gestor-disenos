// Pestaña Calendario: agenda, mes y ficha de cada evento. Los datos están en calendar.js y la conexión con Google, en gcal.js.
import * as st from './store.js';
import { openDiscount } from './rebajas.js';
import * as c from './calendar.js';
import * as gc from './gcal.js';
import * as g from './google.js';
import { CAL_KINDS as KINDS } from './types.js';
import { D, setDevice } from './device.js';
import { collect, openFixed } from './money.js';
import { openSale, openExpense } from './economy.js';
import { openJob, newJob, jobsView, deliverSheet } from './encargos.js';
import { allJobs, jobOpen, jobsDb } from './jobs.js';
import { openOrder, openOutlet } from './tiendas.js';
import { openStock, openMove } from './stock.js';
import { openSample } from './samples.js';
import { startRestock, putRestock, setCalDone, CAMPAIGNS, calSets, putSet, prepDays } from './plan.js';
import { openWork } from './work.js';
import { openItem, check } from './listas.js';
import { getItem } from './todo.js';
import { openStep, check as checkStep, delaySheet } from './pasos.js';
import { openAd } from './publicar.js';
import { openSupplier } from './suppliers.js';
import { openMenu } from './lists.js';
import { h, icon, field, inp, toggle, select, toast, openSheet, confirmSheet, chips, suggestInput, setKids, nav } from './ui.js';

const kindName = (k) => KINDS.find((x) => x[0] === k)?.[1] || 'Otro';
const D12 = (d) => new Date(d + 'T12:00');
const fmt = (d, o) => D12(d).toLocaleDateString('es-ES', o);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const thisYear = (d) => d.slice(0, 4) === st.ymd().slice(0, 4);
const long = (d) => cap(fmt(d, { weekday: 'long', day: 'numeric', month: 'long', ...(thisYear(d) ? {} : { year: 'numeric' }) }));
const short = (d) => fmt(d, { day: 'numeric', month: 'short', ...(thisYear(d) ? {} : { year: 'numeric' }) });
const euro = (n) => st.fmtMoney(st.round(n));
function near(d) {
  const n = c.daysBetween(st.ymd(), d);
  if (n === 0) return 'Hoy'; if (n === 1) return 'Mañana'; if (n === -1) return 'Ayer';
  return n < 0 ? `hace ${-n} días` : n < 7 ? cap(fmt(d, { weekday: 'long' })) : long(d);
}

// ── Qué se puede hacer con cada cosa ───────────────────────
const SRC = {
  fijo: { what: 'Gasto fijo de Economía. Se apunta solo en Gastos ese día.', open: 'Ver el gasto fijo', go: (x) => openFixed(x.src.id) },
  cobro: { what: 'Ventas sin cobrar de Economía.', open: 'Ver las ventas', go: (x) => salesSheet(x), act: 'Ya han pagado', run: (x, done) => collect(x.src.ids.map(st.getSale).filter(Boolean), x.title, done) },
  pedido: { what: 'Pedido de una tienda.', open: 'Ver el pedido', go: (x) => openOrder(x.src.id), act: 'Ver y entregar', run: (x) => openOrder(x.src.id) },
  reponer: { what: 'Cálculo aproximado: lo vendido en los últimos 90 días, lo que queda y lo que tarda en llegar (Ajustes › Productos, o la ficha del proveedor).', open: 'Ver la pieza', go: (x) => openStock(x.src.id), act: 'En marcha', run: (x, done) => { const undo = startRestock(x.src.id); done?.(); toast('Apuntado. Saldrá el día en que debería llegar', { action: 'Deshacer', ms: 6000, onAction: undo }); } },
  llega: { what: 'Reposición en marcha. Desaparece al apuntar la entrada en Existencias.', open: 'Ver la pieza', go: (x) => openStock(x.src.id), act: 'Ha llegado', run: (x, done) => openMove({ item: x.src.id, kind: 'entrada', onDone: () => { putRestock(x.src.id, null); done?.(); } }) },
  muestra: { what: 'Muestra pedida y sin recibir.', open: 'Ver la muestra', go: (x) => openSample(x.src.id, () => nav.rerender()), act: 'Ha llegado', run: (x, done) => { st.updateSample(x.src.id, { received: st.ymd() }); done?.(); toast('Muestra recibida', { action: 'Deshacer', ms: 6000, onAction: () => st.updateSample(x.src.id, { received: '' }) }); } },
  obra: { what: 'Próximo paso apuntado en la ficha del diseño.', open: 'Ver el diseño', go: (x) => openWork(x.src.id), act: 'Hecho', run: (x, done) => { const w = st.getWork(x.src.id), was = { next: w.next, nextAt: w.nextAt }; st.updateWork(w.id, { next: '', nextAt: '' }); done?.(); toast('Hecho', { action: 'Deshacer', ms: 6000, onAction: () => st.updateWork(w.id, was) }); } },
  prep: { what: 'Sale de un evento con preparación.', open: 'Ver el evento', go: (x) => openEvent(x.src.id, { day: x.src.day }), act: 'Hecho', run: (x, done) => { const e = c.eventsDb.get(x.src.id), was = { ...(e.prepDone || {}) }; c.eventsDb.update(e.id, { prepDone: { ...was, [x.src.day]: st.ymd() } }); done?.(); toast('Hecho', { action: 'Deshacer', ms: 6000, onAction: () => c.eventsDb.update(e.id, { prepDone: was }) }); } },
  dto: { what: 'Descuento de Números. En las webs de venta los precios no cambian solos: hay que enviarlos o cambiarlos allí el día que empieza y al acabar.', open: 'Ver el descuento', go: (x) => openDiscount(x.src.id) },
  anuncio: { what: 'Anuncio preparado y con día puesto para publicarlo. Lo publicáis vosotros en ese sitio y aquí queda apuntado.', open: 'Abrir el anuncio', go: (x) => openAd(x.src.id), act: 'Abrir', run: (x) => openAd(x.src.id) },
  camp: { what: 'Campaña activada en los ajustes del calendario.', open: 'Ajustes del calendario', go: () => openCalendarSettings() },
  campprep: { what: 'Campaña activada en los ajustes del calendario.', open: 'Ajustes del calendario', go: () => openCalendarSettings(), act: 'Hecho', run: (x, done) => { const undo = setCalDone(x.src.key, true); done?.(); toast('Hecho', { action: 'Deshacer', ms: 6000, onAction: undo }); } },
  iva: { what: 'Recordatorio orientativo del plazo. Confirmad con la gestoría qué os toca presentar.', open: 'Ajustes del calendario', go: () => openCalendarSettings(), act: 'Presentado', run: (x, done) => { const undo = setCalDone(x.src.key, true); done?.(); toast('Presentado', { action: 'Deshacer', ms: 6000, onAction: undo }); } },
  lista: { what: 'Apuntado en Listas. Si se repite, al marcarlo pasa a la siguiente fecha.', open: 'Ver en su lista', go: (x) => openItem(x.src.id), act: 'Hecho', run: (x, done) => check(getItem(x.src.id), done) },
  apertura: { what: 'Del plan para abrir la tienda, al final de Listas. Al marcarlo entra el siguiente. Si cambia de día, se mueven con él los que dependen.', open: 'Ver el paso', go: (x) => openStep(x.src.id), act: 'Hecho', run: (x, done) => checkStep(x.src.id, done) },
  gasto: { what: 'Gasto sin pagar de Economía.', open: 'Ver el gasto', go: (x) => openExpense(x.src.id, () => nav.rerender()), act: 'Ya está pagado', run: (x, done) => { const undo = st.payExpense(x.src.id); done?.(); toast('Pagado', { action: 'Deshacer', ms: 6000, onAction: undo }); } },
  encargo: { what: 'Entrega de un encargo.', open: 'Ver el encargo', go: (x) => openJob(x.src.id), act: 'Entregar', run: (x, done) => deliverSheet(x.src.id, done) },
  hacer: { what: 'Sale de la fecha de entrega y de los días que hacen falta. Se cambian en el encargo.', open: 'Ver el encargo', go: (x) => openJob(x.src.id), act: 'Empezado', run: (x, done) => { jobsDb.update(x.src.id, { state: 'haciendo' }); done?.(); toast('En marcha', { action: 'Deshacer', ms: 6000, onAction: () => jobsDb.update(x.src.id, { state: 'aceptado' }) }); } },
  hacerped: { what: 'Faltan piezas de este pedido. El día sale de cuándo lo quieren y de lo que tarda cada producto (Ajustes › Productos).', open: 'Ver el pedido', go: (x) => openOrder(x.src.id) },
  paso: { what: 'Próximo paso apuntado en la ficha de la tienda.', open: 'Ver la tienda', go: (x) => openOutlet(x.src.id), act: 'Hecho', run: (x, done) => { const o = st.getOutlet(x.src.id), was = { next: o.next, nextAt: o.nextAt }; st.updateOutlet(o.id, { next: '', nextAt: '' }); done?.(); toast('Hecho', { action: 'Deshacer', ms: 6000, onAction: () => st.updateOutlet(o.id, was) }); } },
  acuerdo: { what: 'Fin del acuerdo apuntado en la ficha de la tienda.', open: 'Ver la tienda', go: (x) => openOutlet(x.src.id, { go: 'ficha' }) },
  reserva: { what: 'Pieza reservada en Existencias.', open: 'Ver la pieza', go: (x) => openStock(x.src.id) },
};
function salesSheet(x) {
  if (x.src.ids.length === 1) return openSale(x.src.ids[0]);
  const s = openSheet(x.title, () => h('div', { class: 'list' }, x.src.ids.map(st.getSale).filter(Boolean).map((y) => h('button', { class: 'row', onclick: () => openSale(y.id, () => s.refresh()) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${y.units > 1 ? y.units + ' × ' : ''}${c.prodName(y.variantId, y.combo) || y.name || 'Venta'}`), h('div', { class: 'row-sub' }, `vendida el ${short(y.date)}`)), h('b', {}, euro(st.pendingOf(y)))))), { live: true });
}
function openAuto(key, x0) {
  const find = () => c.autoItems('2000-01-01', c.addDays(st.ymd(), 800)).find((y) => y.key === key);
  const s = openSheet('', (sh) => {
    const x = find();
    if (!x) { setTimeout(() => s.close(), 0); return []; }
    const src = SRC[x.src.t], date = inp({ type: 'date', value: x.date });
    sh.title.replaceChildren(x.verb ? `${x.verb}: ${x.title}` : x.title);
    date.addEventListener('change', () => { if (!c.isDay(date.value)) { date.value = x.date; return; } s.close(); c.moveAuto(x, date.value); toast(`Pasa al ${short(date.value)}`); });
    return [
      h('p', { class: 'cmeta', style: 'margin-top:0' }, h('i', { class: 'cdot', style: `background:${c.colorOf(x.kind)}` }), [kindName(x.kind), long(x.date), x.sub].filter(Boolean).join(' · ')),
      x.amount ? h('p', { class: 'cbig' }, euro(x.amount)) : null,
      x.who ? h('p', {}, `Para ${x.who}`) : null,
      src.act ? h('button', { class: 'btn block primary', onclick: () => { s.close(); src.run(x, () => nav.rerender()); } }, icon('check'), src.act) : null,
      x.src.t === 'pedido' ? null : h('button', { class: 'btn block', style: 'margin-bottom:14px', onclick: () => { s.close(); src.go(x); } }, src.open),
      x.src.t === 'apertura' ? h('button', { class: 'btn block', style: 'margin-bottom:14px', onclick: () => { s.close(); delaySheet(x.src.id, () => nav.rerender()); } }, 'Atrasar o cambiar de día') : null,
      x.fixed || x.src.t === 'apertura' ? null : field('Cambiar de día', date, 'Cambia también en su ficha'),
      gc.conf().on ? toggle('Enseñar en Google Calendar', !gc.hiddenAuto(x), null, (on) => { gc.showAuto(x, on); }) : null,
      h('p', { class: 'hint' }, src.what),
    ];
  }, { live: true, sig: () => JSON.stringify(find()) });
}

// ── Ficha de un evento escrito a mano ──────────────────────
// Cosas de la app a las que se puede ligar.
export const LINKS = {
  w: { list: () => st.works().map((w) => [w.id, [w.code, st.workTitle(w)].filter(Boolean).join(' ')]), open: (id) => openWork(id) },
  v: { list: () => st.works().flatMap((w) => st.variantsOf(w.id)).map((v) => [v.id, `${v.code} ${c.prodName(v.id)}`]), open: (id) => openWork(st.getVariant(id).workId) },
  o: { list: () => st.allOutlets().map((o) => [o.id, `Tienda: ${o.name}`]), open: (id) => openOutlet(id) },
  p: { list: () => st.allSuppliers().filter((x) => x.name).map((x) => [x.id, `Proveedor: ${x.name}`]), open: (id) => openSupplier(id) },
  j: { list: () => allJobs().map((j) => [j.id, `Encargo: ${j.title || j.client || 'sin título'}`]), open: (id) => openJob(id) },
  e: { list: () => c.allEvents().filter((e) => e.title).map((e) => [e.id, `Evento: ${e.title}, ${short(e.date)}`]), open: (id) => openEvent(id) },
};
const linkName = (l) => (l ? LINKS[l.t]?.list().find((x) => x[0] === l.id)?.[1] || '' : '');
const AUTO_ONLY = ['anuncio', 'pedido', 'reserva', 'muestra', 'impuesto', 'tarea', 'apertura'];   // estos salen solos: no se ofrecen al escribir uno a mano
export function openEvent(id, { day = '', fresh = false } = {}) {
  let more = false, self = false;
  const upd = (patch, again) => { self = true; c.eventsDb.update(id, patch); self = false; if (again) s.refresh(); };
  const s = openSheet(fresh ? 'Nuevo evento' : 'Evento', () => {
    const e = c.eventsDb.get(id);
    if (!e) { setTimeout(() => s.close(), 0); return []; }
    const rep = c.repeatOf(e.rule, e.date), until = c.ruleUntil(e.rule), timed = !!e.time;
    const title = inp({ value: e.title, placeholder: 'Qué pasa ese día', autocomplete: 'off', enterkeyhint: 'done' });
    title.addEventListener('input', () => { clearTimeout(title.t); title.t = setTimeout(() => upd({ title: title.value.trim() }), 500); });
    title.addEventListener('change', () => { clearTimeout(title.t); upd({ title: title.value.trim() }); });
    title.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { title.blur(); s.close(); } });
    const reRule = (date, r = rep, u = until) => (r === 'otra' ? e.rule : c.ruleFor(r, date, u));
    const date = inp({ type: 'date', value: e.date });
    date.addEventListener('change', () => { if (!c.isDay(date.value)) { date.value = e.date; return; } const shift = c.daysBetween(e.date, date.value); upd({ date: date.value, end: e.end ? c.addDays(e.end, shift) : '', rule: reRule(date.value), ...(e.rule ? { ex: {}, done: {} } : { done: e.done?.[e.date] ? { [date.value]: e.done[e.date] } : {} }) }, true); });
    const end = inp({ type: 'date', value: e.end || '', min: e.date }); end.addEventListener('change', () => upd({ end: end.value > e.date ? end.value : '' }, true));
    const time = inp({ type: 'time', value: e.time }); time.addEventListener('change', () => upd({ time: time.value, timeEnd: time.value && e.timeEnd > time.value ? e.timeEnd : '', warn: '' }, true));
    const timeEnd = inp({ type: 'time', value: e.timeEnd }); timeEnd.addEventListener('change', () => upd({ timeEnd: timeEnd.value }));
    const un = inp({ type: 'date', value: until, min: e.date }); un.addEventListener('change', () => upd({ rule: reRule(e.date, rep, un.value) }, true));
    const notes = h('textarea', { class: 'inp' }, e.notes || ''); notes.addEventListener('change', () => upd({ notes: notes.value.trim() }));
    const place = inp({ value: e.place || '', placeholder: 'Opcional' }); place.addEventListener('change', () => upd({ place: place.value.trim() }));
    const all = Object.entries(LINKS).flatMap(([t, x]) => x.list().map(([i, n]) => [n, { t, id: i }]));
    const setLink = (v) => { const hit = all.find(([n]) => st.norm(n) === st.norm(v)); if (v && !hit) { toast('Elige uno de la lista'); return s.refresh(); } upd({ link: hit ? hit[1] : null }, true); };
    const warnOpts = [['', `Lo normal en «${kindName(e.kind || 'otro')}»`], ...(timed ? c.TIMED_WARNS : []), ...c.WARNS];
    const at = day || e.date;
    if (e.rule || e.end || e.who?.length || e.link || e.warn || e.notes || e.place || +e.prep || e.kind === 'feria') more = true;
    return [
      field('Título', title),
      h('div', { class: 'grid2' }, field('Día', date), field('Hora', time, timed ? null : 'Vacía: todo el día')),
      field('Tipo', chips(KINDS.map((k) => Object.assign([k[0], k[1], c.colorOf(k[0])], { off: k.off || AUTO_ONLY.includes(k[0]) })), e.kind || 'otro', (k) => upd({ kind: k }, true), { allowNone: false })),
      toggle('Hay que hacerlo', !!e.todo, 'Si pasa el día, sigue en «Atrasado» hasta que lo marques', (on) => upd({ todo: on }, true)),
      e.kind === 'encargo' && !e.rule ? h('button', { class: 'linkbtn', style: 'display:block;margin-bottom:12px', onclick: () => { const t = title.value.trim(); s.close(); c.eventsDb.remove(id); newJob({ title: t, due: e.date, notes: e.notes || '' }); } }, 'Ponerle precio, cliente y señal') : null,
      e.todo && !fresh ? toggle(e.rule ? `Hecho (${short(at)})` : 'Hecho', !!e.done?.[at], null, (on) => { self = true; c.setDone(e, at, on); self = false; s.refresh(); }) : null,
      !more ? h('button', { class: 'linkbtn', onclick: () => { more = true; s.refresh(); } }, 'Repetir, aviso, notas y más') : [
        h('div', { class: 'grid2', style: 'margin-top:12px' }, field('Se repite', select([...c.REPEATS, ...(rep === 'otra' ? [['otra', 'Como está en Google']] : [])], rep, { onchange: (ev) => upd({ rule: reRule(e.date, ev.target.value, ev.target.value ? until : ''), ex: {} }, true) })), rep && rep !== 'otra' ? field('Hasta', un, 'Vacío: siempre') : field('Último día', end, 'Si dura varios')),
        field('Empezar a prepararlo', select([[0, 'No hace falta'], [7, 'Una semana antes'], [14, 'Dos semanas antes'], [30, 'Un mes antes'], [60, 'Dos meses antes'], [90, 'Tres meses antes']], +e.prep || 0, { onchange: (ev) => upd({ prep: +ev.target.value }) }), 'Sale en el calendario como una tarea'),
        timed ? field('Acaba a las', timeEnd) : null,
        field('Aviso', select(warnOpts, e.warn || '', { onchange: (ev) => upd({ warn: ev.target.value }) }), gc.conf().on ? 'Lo da Google Calendar en la cuenta común' : 'Necesita Google Calendar: se conecta en Ajustes › Calendario'),
        st.people().length > 1 ? field('Quién', chips(st.people().map((p) => [p.id, p.name, p.color]), e.who || [], (v) => upd({ who: v }), { multi: true })) : null,
        field('Sobre qué', suggestInput(linkName(e.link), all.map((x) => x[0]), setLink, { placeholder: 'Un diseño, una tienda o un proveedor' })),
        linkName(e.link) ? h('button', { class: 'linkbtn', onclick: () => { const l = e.link; s.close(); LINKS[l.t].open(l.id); } }, `Abrir ${linkName(e.link)}`) : null,
        field('Lugar', place), field('Notas', notes)],
      h('button', { class: 'btn block primary', onclick: () => s.close() }, 'Listo'),
      fresh ? null : h('div', { class: 'btn-row' },
        e.rule ? h('button', { class: 'btn small', onclick: () => { const undo = c.dropDay(e, at); s.close(); toast(`Quitado el ${short(at)}`, { action: 'Deshacer', ms: 6000, onAction: undo }); } }, `Quitar solo el ${short(at)}`) : null,
        h('button', { class: 'btn small danger', onclick: () => { const copy = c.eventsDb.remove(id); s.close(); toast('Evento eliminado', { action: 'Deshacer', ms: 7000, onAction: () => c.eventsDb.restore(copy) }); } }, icon('trash'), e.rule ? 'Eliminar todos' : 'Eliminar')),
    ];
  }, { live: true, sig: () => JSON.stringify(c.eventsDb.get(id)), onClose: () => {
    const inpT = s.body.querySelector('input'), e = c.eventsDb.get(id);
    if (e && inpT && document.activeElement === inpT && inpT.value.trim() !== e.title) c.eventsDb.update(id, { title: inpT.value.trim() });
    if (e && !c.eventsDb.get(id).title) { if (fresh) c.eventsDb.remove(id); else c.eventsDb.update(id, { title: 'Sin título' }); }
    nav.rerender();
  } });
  const auto = s.auto; s.auto = () => (self ? s.seen() : auto());
  if (fresh) setTimeout(() => s.body.querySelector('input')?.focus(), 250);
}
export const newEvent = (date = st.ymd()) => openEvent(c.eventsDb.add({ date, who: [] }).id, { fresh: true });
const open = (x) => (x.own ? openEvent(x.ev.id, { day: x.day }) : openAuto(x.key));

// ── Filas ──────────────────────────────────────────────────
export { row as calRow };
function row(x, { date = false } = {}) {
  const src = x.own ? null : SRC[x.src.t], late = x.date < st.ymd() && !x.done && (!x.own || x.todo);
  const who = x.own ? st.personNames(x.ev.who || []) : '';
  const act = x.own ? (x.todo ? () => { const on = !x.done; c.setDone(x.ev, x.day, on); if (on) toast('Hecho', { action: 'Deshacer', onAction: () => c.setDone(x.ev, x.day, false) }); } : null) : src.act && !x.done ? () => src.run(x, () => nav.rerender()) : null;
  const main = h('button', { class: 'crow-main', onclick: () => open(x) }, h('i', { class: 'cbar', style: `background:${c.colorOf(x.kind)}` }),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x.verb ? `${x.verb}: ${x.title}` : x.title),
      h('div', { class: 'row-sub' + (late ? ' bad' : '') }, [date ? near(x.date) : '', x.time ? `${x.time}${x.timeEnd ? ' a ' + x.timeEnd : ''}` : '', x.end ? `hasta el ${short(x.end)}` : '', x.own ? (x.kind === 'otro' ? '' : kindName(x.kind)) : x.sub, x.who ? `para ${x.who}` : '', who, x.own ? linkName(x.ev.link) : '', x.own ? x.ev.place : ''].filter(Boolean).join(' · ') || kindName(x.kind))),
    x.amount ? h('b', { class: 'camount' }, euro(x.amount)) : null);
  const push = !x.own && x.src.t === 'apertura' && x.date <= st.ymd() ? h('button', { class: 'btn small', onclick: () => delaySheet(x.src.id, () => nav.rerender()) }, 'Atrasar') : null;
  return h('div', { class: 'row crow' + (x.done ? ' done' : '') }, main, push, act ? (x.own ? h('button', { class: 'check', 'aria-label': `${x.done ? 'Quitar la marca de' : 'Marcar como hecho'} ${x.title}`, onclick: act }, x.done ? icon('check') : null) : h('button', { class: 'btn small', onclick: act }, src.act)) : null);
}

// ── Avisos de la conexión con Google ───────────────────────
function googleStrip() {
  const { s, url } = gc.state, on = gc.conf().on;
  if (!on) return D.calHint === false || !g.configured() ? null : h('div', { class: 'strip soft' }, icon('phone'), h('span', {}, 'Conéctalo con Google Calendar para tener los avisos en el móvil'), h('button', { class: 'linkbtn', onclick: () => openCalendarSettings() }, 'Conectar'), h('button', { class: 'linkbtn', onclick: () => setDevice({ calHint: false }) }, 'Ahora no'));
  if (s === 'perm') return h('div', { class: 'strip soft warn' }, icon('flag'), h('span', {}, 'Falta el permiso de Google Calendar'), h('button', { class: 'linkbtn', onclick: gc.turnOn }, 'Dar permiso'));
  if (s === 'api') return h('div', { class: 'strip soft warn' }, icon('flag'), h('span', {}, 'Falta activar Google Calendar en Google Cloud'), h('a', { class: 'linkbtn', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Activarlo'), h('button', { class: 'linkbtn', onclick: () => gc.syncCal() }, 'Ya está'));
  if (s === 'gone') return h('div', { class: 'strip soft warn' }, icon('flag'), h('span', {}, 'El calendario «Tienda» ya no está en Google'), h('button', { class: 'linkbtn', onclick: gc.makeNew }, 'Crearlo otra vez'), h('button', { class: 'linkbtn', onclick: gc.turnOff }, 'Desconectar'));
  if (s === 'error') return h('div', { class: 'strip soft warn' }, icon('flag'), h('span', {}, 'Google Calendar no se ha podido poner al día'), h('button', { class: 'linkbtn', onclick: () => gc.syncCal() }, 'Reintentar'));
  return null;
}
const moves = () => gc.movedInGoogle().map((m) => h('div', { class: 'strip soft warn' }, icon('calendar'), h('span', {}, 'En Google han pasado ', h('b', {}, c.fullTitle(m.x)), ` del ${short(m.x.date)} al ${short(m.to)}`), h('button', { class: 'linkbtn', onclick: () => { gc.acceptMove(m); toast('Cambiado también en el gestor'); } }, 'Cambiarlo aquí'), h('button', { class: 'linkbtn', onclick: () => { gc.putBack(m).then(() => nav.rerender()); toast('Vuelve a su día en Google'); } }, 'Dejarlo como estaba')));

// ── Pestaña ────────────────────────────────────────────────
let view = 'agenda', span = 60, month = '', picked = '', only = '';
const keep = (x) => !only || x.kind === only;
function agenda() {
  const today = st.ymd(), to = c.addDays(today, span), late = c.lateItems().filter(keep), list = c.itemsIn(today, to).filter(keep).filter((x) => (x.date >= today || !x.end || x.end >= today) && !(x.done && !x.own && x.date > today));
  const groups = new Map(), add = (k, x) => { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); };
  const sunday = c.addDays(today, (7 - D12(today).getDay()) % 7);
  for (const x of list) {
    if (x.date <= today) add('Hoy', x);
    else if (x.date === c.addDays(today, 1)) add('Mañana', x);
    else if (x.date <= sunday) add('Esta semana', x);
    else if (x.date <= c.addDays(sunday, 7)) add('La semana que viene', x);
    else add(cap(fmt(x.date, { month: 'long', ...(thisYear(x.date) ? {} : { year: 'numeric' }) })), x);
  }
  const more = c.itemsIn(c.addDays(to, 1), c.addDays(today, 400)).filter(keep).length;
  return [
    late.length ? [h('h3', { class: 'cgroup bad' }, 'Atrasado', h('span', {}, String(late.length))), h('div', { class: 'list' }, late.map((x) => row(x, { date: true })))] : null,
    [...groups].map(([k, l]) => [h('h3', { class: 'cgroup' }, k), h('div', { class: 'list' }, l.map((x) => row(x, { date: !['Hoy', 'Mañana'].includes(k) })))]),
    !late.length && !list.length ? h('div', { class: 'empty' }, icon('calendar'), h('p', {}, h('b', {}, more ? 'Nada en los próximos dos meses.' : 'No hay nada apuntado.')), h('p', {}, 'Los pagos, los cobros con fecha, los encargos, los pedidos de las tiendas y las reservas salen solos. Lo demás se añade con «Nuevo evento».')) : null,
    more ? h('button', { class: 'btn block', onclick: () => { span += 120; nav.rerender(); } }, 'Ver más adelante') : null,
  ];
}
function monthView() {
  const today = st.ymd();
  month = month || today.slice(0, 7); 
  const first = month + '-01', [y, m] = month.split('-').map(Number), start = c.addDays(first, -((D12(first).getDay() + 6) % 7)), last = c.addDays(`${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, '0')}-01`, -1), n = Math.ceil((c.daysBetween(start, last) + 1) / 7) * 7;
  const go = (k) => { const d = new Date(Date.UTC(y, m - 1 + k, 1)); month = d.toISOString().slice(0, 7); picked = ''; nav.rerender(); };
  const items = c.itemsIn(start, c.addDays(start, n - 1)).filter(keep), on = (d) => items.filter((x) => x.date <= d && (x.end || x.date) >= d);
  const sel = picked && picked.slice(0, 7) === month ? picked : month === today.slice(0, 7) ? today : '';
  const day = sel ? on(sel) : [];
  return [
    h('div', { class: 'cnav' }, h('button', { class: 'icon-btn prev', 'aria-label': 'Mes anterior', onclick: () => go(-1) }, icon('chevron')), h('h3', {}, cap(fmt(first, { month: 'long', year: 'numeric' }))), h('button', { class: 'icon-btn', 'aria-label': 'Mes siguiente', onclick: () => go(1) }, icon('chevron')), month !== today.slice(0, 7) ? h('button', { class: 'btn small', onclick: () => { month = ''; picked = ''; nav.rerender(); } }, 'Hoy') : null),
    h('div', { class: 'cgrid' }, ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => h('span', { class: 'cwd' }, d)),
      Array.from({ length: n }, (_, i) => c.addDays(start, i)).map((d) => { const l = on(d); return h('button', { class: 'cday' + (d.slice(0, 7) !== month ? ' out' : '') + (d === today ? ' today' : '') + (d === sel ? ' sel' : ''), 'aria-label': `${long(d)}${l.length ? `, ${l.length} ${l.length === 1 ? 'evento' : 'eventos'}` : ''}`, onclick: () => { if (d.slice(0, 7) !== month) month = d.slice(0, 7); picked = d; nav.rerender(); } },
        h('b', {}, String(+d.slice(8))), h('span', { class: 'cdots' }, l.slice(0, 4).map((x) => h('i', { style: `background:${c.colorOf(x.kind)}` }))),
        h('span', { class: 'cevs' }, l.slice(0, 3).map((x) => h('span', { class: x.done ? 'done' : '', style: `border-color:${c.colorOf(x.kind)}` }, (x.time ? x.time + ' ' : '') + x.title)), l.length > 3 ? h('small', {}, `y ${l.length - 3} más`) : null)); })),
    sel ? [h('div', { class: 'cardhead', style: 'margin-top:16px' }, h('h3', {}, long(sel)), h('button', { class: 'btn small', onclick: () => newEvent(sel) }, icon('plus'), 'Añadir')), day.length ? h('div', { class: 'list' }, day.map((x) => row(x))) : h('p', { class: 'muted' }, 'Nada ese día.')] : null,
  ];
}
export function renderCalendar(main) {
  const used = KINDS.filter((k) => only === k[0] || c.itemsIn(c.addDays(st.ymd(), -31), c.addDays(st.ymd(), 365)).some((x) => x.kind === k[0]));
  setKids(main,
    h('div', { class: 'bar' }, h('button', { class: 'btn primary', style: 'flex:1', onclick: () => (view === 'encargos' ? newJob() : newEvent(view === 'mes' && picked ? picked : st.ymd())) }, icon('plus'), view === 'encargos' ? 'Nuevo encargo' : 'Nuevo evento'),
      h('button', { class: 'icon-btn', title: 'Ajustes del calendario', 'aria-label': 'Ajustes del calendario', onclick: openCalendarSettings }, icon('gear'))),
    googleStrip(), moves(),
    h('div', { class: 'chips' }, [['agenda', 'Agenda'], ['mes', 'Mes'], ['encargos', 'Encargos', allJobs().filter(jobOpen).length]].map(([k, t, n]) => h('button', { class: 'chip' + (view === k ? ' on' : ''), onclick: () => { view = k; nav.rerender(); } }, t, n ? h('span', { class: 'n' }, String(n)) : null))),
    view !== 'encargos' && used.length > 1 ? h('div', { class: 'chips' }, used.map(([k, t]) => h('button', { class: 'chip' + (only === k ? ' on' : ''), onclick: () => { only = only === k ? '' : k; nav.rerender(); } }, h('i', { class: 'cdot', style: `background:${c.colorOf(k)}` }), t))) : null,
    view === 'encargos' ? jobsView() : view === 'mes' ? monthView() : agenda());
}

// ── Ajustes ────────────────────────────────────────────────
const openCalendarSettings = () => nav.openSettings('calendario');
const STATUS = () => ({ ok: 'Al día', busy: 'Poniéndose al día', perm: 'Falta el permiso', api: 'Falta activarlo en Google Cloud', gone: 'El calendario ya no está en Google', error: 'No se ha podido poner al día' }[gc.state.s] || 'Conectado');
export const calendarSub = () => (gc.conf().on ? [`Google Calendar: ${STATUS().toLowerCase()}`, ['perm', 'api', 'gone', 'error'].includes(gc.state.s)] : ['Colores, avisos y Google Calendar']);
export function calendarPage() {
  const cf = gc.conf(), card = (t, ...k) => h('section', { class: 'card' }, t ? h('h3', {}, t) : null, k), at = st.meta.cal?.at;
  const act = { perm: ['Dar permiso', gc.turnOn], error: ['Reintentar', gc.syncCal], gone: ['Crearlo otra vez', gc.makeNew], api: ['Ya está activado', gc.syncCal] }[gc.state.s] || ['Poner al día', gc.syncCal];
  return [
    card('Google Calendar', !cf.on ? [
      h('p', { class: 'muted' }, 'Crea un calendario «Tienda» en la cuenta común de Google, con todo lo de esta pestaña y sus avisos. La app no ve el resto de vuestra agenda. Lo que añadáis en «Tienda» desde el móvil también llega aquí.'),
      h('ol', { class: 'csteps' }, h('li', {}, 'Con la cuenta común, abre ', h('a', { href: 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com', target: '_blank', rel: 'noopener noreferrer' }, 'Google Calendar en Google Cloud'), ', comprueba que arriba está el proyecto del inventario y pulsa «Habilitar». Solo hay que hacerlo una vez.'), h('li', {}, 'Pulsa «Conectar» aquí y acepta el permiso.')),
      h('button', { class: 'btn primary', disabled: !g.configured(), onclick: gc.turnOn }, icon('calendar'), 'Conectar')] : [
      h('p', {}, h('b', {}, STATUS()), at && gc.state.s === 'ok' ? h('span', { class: 'muted' }, ` · ${new Date(at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`) : null),
      gc.state.s === 'error' ? h('p', { class: 'err' }, gc.state.msg) : null,
      h('div', { class: 'btn-row' }, gc.state.s === 'api' ? h('a', { class: 'btn small', href: gc.state.url, target: '_blank', rel: 'noopener noreferrer' }, 'Activarlo en Google Cloud') : null, h('button', { class: 'btn small', onclick: () => act[1]() }, act[0]),
        h('button', { class: 'btn small', onclick: async () => { if (await confirmSheet('¿Desconectar Google Calendar?', 'El calendario «Tienda» se queda en Google como está, pero deja de ponerse al día. Aquí no se borra nada.', { ok: 'Desconectar' })) { gc.turnOff(); nav.rerender(); } } }, 'Desconectar')),
      toggle('Importes y nombres en Google', !cf.plain, 'Apagado, los eventos que salen solos van sin dinero ni nombres de clientes', (on) => { gc.putConf({ plain: !on }); }),
      h('p', { class: 'hint' }, 'Se pone al día con la app abierta. Los avisos los da Google en los móviles que tengan la cuenta común.')]),
    card('Campañas e impuestos', h('p', { class: 'muted' }, 'Enciende los que os interesen. Se repiten cada año.'),
      CAMPAIGNS.map(([id, n]) => toggle(n, !!calSets()[id], null, (on) => putSet(id, on))),
      field('Avisar para prepararlas', select([[0, 'No avisar'], [15, 'Quince días antes'], [30, 'Un mes antes'], [45, 'Mes y medio antes'], [60, 'Dos meses antes'], [90, 'Tres meses antes']], prepDays(), { onchange: (e) => st.putSettings({ calPrep: +e.target.value }) })),
      toggle('Impuestos de cada trimestre', !!calSets().iva, 'Hasta el 20 de abril, julio y octubre, y hasta el 30 de enero', (on) => putSet('iva', on))),
    card('Tipos de evento', KINDS.map((k) => { const cf2 = c.kindCfg(k[0]); return h('button', { class: 'row srow', onclick: () => kindSheet(k[0]) }, h('i', { class: 'cdot', style: `background:${c.colorOf(k[0])}` }), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, k[1]), h('div', { class: 'row-sub' }, [cf2.off ? 'no se ve' : '', c.WARNS.find((w) => w[0] === cf2.warn)?.[1] || '', cf2.noG ? 'no va a Google' : ''].filter(Boolean).join(' · '))), icon('chevron')); }),
      h('button', { class: 'btn small', style: 'margin-top:8px', onclick: () => openMenu('calKinds') }, 'Añadir, ordenar o cambiar nombres')),
  ];
}
function kindSheet(k) {
  const s = openSheet(kindName(k), () => { const cf = c.kindCfg(k), put = (p) => { c.putKind(k, p); s.refresh(); }; return [
    field('Color', h('div', { class: 'swatches' }, c.COLORS.map(([id, name, hex]) => h('button', { type: 'button', class: cf.color === id ? 'on' : '', style: `background:${hex}`, title: name, 'aria-label': name, 'aria-pressed': String(cf.color === id), onclick: () => put({ color: id }) }, cf.color === id ? icon('check') : null)))),
    field('Aviso', select(c.WARNS, cf.warn, { onchange: (e) => put({ warn: e.target.value }) }), 'En los eventos a mano se puede cambiar uno a uno'),
    toggle('Se ve en el calendario', !cf.off, null, (on) => put({ off: !on })),
    toggle('Va a Google Calendar', !cf.noG, null, (on) => put({ noG: !on })),
  ]; }, { onClose: () => nav.rerender() });
}

// ── CSV ────────────────────────────────────────────────────
const cq = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
export const calendarCsv = () => '\ufeff' + [['Día', 'Hasta', 'Hora', 'Tipo', 'Título', 'Importe', 'Sale solo', 'Hecho', 'Notas'], ...c.itemsIn(c.addDays(st.ymd(), -400), c.addDays(st.ymd(), 400)).map((x) => [x.date, x.end, x.time, kindName(x.kind), c.fullTitle({ ...x, amount: 0 }), x.amount ? String(x.amount).replace('.', ',') : '', x.own ? '' : 'sí', x.done ? 'sí' : '', x.own ? x.ev.notes : x.sub])].map((r) => r.map(cq).join(';')).join('\r\n');

// Pantalla «Hoy»: lo que toca, lo que falta por cobrar, lo que hay que reponer, los próximos pasos y los anuncios, en un
// solo sitio. No guarda nada suyo: cada apartado sale de su pestaña y se resuelve aquí mismo. Qué apartados se ven y en qué
// orden es de cada aparato (D.hoyOff y D.hoyOrder).
import * as st from './store.js';
import * as c from './calendar.js';
import { calRow, newEvent } from './agenda.js';
import { collect, owedTotal } from './money.js';
import { newSale, newExpense, openSale } from './economy.js';
import { materialsLow, lowVariants, openStock, openMove, openMaterial } from './stock.js';
import { restockable, restockDay, restockOf, startRestock, putRestock } from './plan.js';
import { planOff, goals, view as planView } from './apertura.js';
import { nowRows } from './pasos.js';
import { adAlerts, dueDrafts, allPosts } from './anuncios.js';
import { adRow, showAds, pickAds } from './publicar.js';
import { lackCount, openGaps } from './completar.js';
import { quickAdd, captureNow, openInbox } from './capture.js';
import { exportDue, exportSheet } from './exporter.js';
import { scanCount, resumeScans } from './scans.js';
import { startDrag } from './drag.js';
import { D, setDevice } from './device.js';
import { h, icon, toggle, toast, openSheet, nav } from './ui.js';

const plural = (n, a, b) => `${st.fmtNum(n)} ${n === 1 ? a : b}`;
const euro = (n) => st.fmtMoney(st.round(n));
const fmt = (d, o) => new Date(d + 'T12:00').toLocaleDateString('es-ES', o);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const day = (d) => fmt(d, { day: 'numeric', month: 'short', ...(d.slice(0, 4) === st.ymd().slice(0, 4) ? {} : { year: 'numeric' }) });
const again = () => nav.rerender();
const more = (text, go) => h('button', { class: 'linkbtn', onclick: go }, text);
const quiet = (text) => h('p', { class: 'muted hoyno' }, icon('check'), text);
const LIMIT = 6, open = new Set();        // apartados desplegados del todo
const some = (id, rows) => (rows.length > LIMIT && !open.has(id) ? [rows.slice(0, LIMIT - 1), h('button', { class: 'linkbtn', onclick: () => { open.add(id); again(); } }, `Ver ${rows.length - LIMIT + 1} más`)] : rows);

// Cada apartado devuelve { n: lo que pide algo, sum: a la derecha, body, all: [texto, ir] }. n = 0 y sin body: no hay nada.
const seenElsewhere = () => ({ cobro: on('cobrar'), reponer: on('reponer'), apertura: on('pasos'), anuncio: on('anuncios') });
const BLOCKS = {
  dia: { name: 'Lo que toca hoy', draw() {
    const today = st.ymd(), out = seenElsewhere(), keep = (x) => !out[x.kind] || x.own;
    const late = c.lateItems().filter(keep), now = c.itemsIn(today, today).filter(keep).filter((x) => !(x.done && !x.own) || x.src?.t === 'fijo');
    const soon = c.itemsIn(c.addDays(today, 1), c.addDays(today, 7)).filter(keep).filter((x) => !x.done && x.date > today);
    const sec = (title, l, bad) => (l.length ? [h('h4', { class: bad ? 'bad' : '' }, title), h('div', { class: 'list' }, some('dia' + title, l.map((x) => calRow(x, { date: title !== 'Hoy' }))))] : null);
    return { n: late.length + now.filter((x) => !x.done && (!x.own || x.todo)).length, all: ['Calendario', () => nav.setTab('cal')],
      body: [late.length || now.length ? null : quiet('Nada apuntado para hoy.'), sec('Atrasado', late, true), late.length || soon.length ? sec('Hoy', now) : now.length ? h('div', { class: 'list' }, some('hoy', now.map((x) => calRow(x)))) : null, sec('En los próximos siete días', soon)] };
  } },
  cobrar: { name: 'Por cobrar', draw() {
    const l = st.owedSales(), by = new Map(), today = st.ymd();
    for (const x of l) { const k = st.soldAt(x) || 'Encargos y otras'; by.set(k, [...(by.get(k) || []), x]); }
    const rows = [...by].map(([k, y]) => ({ k, y, sum: st.sumBy(y, st.pendingOf), due: y.map((x) => x.dueAt).filter(Boolean).sort()[0] || '' })).sort((a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')) || b.sum - a.sum);
    return { n: rows.filter((r) => r.due && r.due <= today).length, sum: l.length ? euro(owedTotal()) : '', all: ['Economía', () => nav.setTab('eco')],
      body: !l.length ? quiet('Está todo cobrado.') : h('div', { class: 'list' }, some('cobrar', rows.map(({ k, y, sum, due }) => h('div', { class: 'row crow' },
        h('button', { class: 'crow-main', onclick: () => (y.length === 1 ? openSale(y[0].id, again) : sales(k)) }, h('div', { class: 'row-main', style: 'padding-left:12px' }, h('div', { class: 'row-title' }, `${k}: ${euro(sum)}`),
          h('div', { class: 'row-sub' + (due && due < today ? ' bad' : '') }, [plural(y.length, 'venta', 'ventas'), y.some((x) => x.amount === null) ? 'falta algún importe' : '', due ? (due < today ? `tenía que llegar el ${day(due)}` : due === today ? 'llega hoy' : `se espera el ${day(due)}`) : 'sin fecha'].filter(Boolean).join(' · ')))),
        h('button', { class: 'btn small', 'aria-label': `Ya han pagado: ${k}`, onclick: () => collect(y, k, again) }, 'Ya han pagado'))))) };
  } },
  reponer: { name: 'Hay que reponer', draw() {
    const today = st.ymd(), to = c.addDays(today, 14), seen = new Set(), rows = [];
    const row = (id, title, sub, bad, go, label, run) => h('div', { class: 'row crow' }, h('button', { class: 'crow-main', onclick: go }, h('div', { class: 'row-main', style: 'padding-left:12px' }, h('div', { class: 'row-title' }, title), h('div', { class: 'row-sub' + (bad ? ' bad' : '') }, sub))), h('button', { class: 'btn small', 'aria-label': `${label}: ${title}`, onclick: run }, label));
    const start = (id) => () => { const undo = startRestock(id); again(); toast('Apuntado. Saldrá el día que se espera', { action: 'Deshacer', ms: 7000, onAction: () => { undo(); again(); } }); };
    const left = (n) => (n <= 0 ? 'no queda ninguno' : n === 1 ? 'queda 1' : `quedan ${st.fmtNum(n)}`);
    for (const v of restockable()) {
      const on = restockOf(v), r = on ? null : restockDay(v);
      if (on) { seen.add(v.id); if (on.eta && on.eta <= today) rows.push([0, row(v.id, c.prodName(v.id), `Se esperaba${on.eta === today ? ' para hoy' : ` el ${day(on.eta)}`}`, on.eta < today, () => openStock(v.id), 'Ha llegado', () => openMove({ item: v.id, kind: 'entrada', onDone: () => { putRestock(v.id, null); again(); } }))]); }
      else if (r && r.date <= to) { seen.add(v.id); rows.push([r.date <= today ? 1 : 3, row(v.id, c.prodName(v.id), `${cap(left(r.left))}, ${r.month === 1 ? 'se vende una' : `se venden unas ${r.month}`} al mes${r.date > today ? `. Mejor antes del ${day(r.date)}` : ''}`, r.date <= today, () => openStock(v.id), 'En marcha', start(v.id))]); }
    }
    for (const v of lowVariants()) if (!seen.has(v.id)) rows.push([2, row(v.id, c.prodName(v.id), cap(left(st.freeOf(v))), st.freeOf(v) <= 0, () => openStock(v.id), 'En marcha', start(v.id))]);
    for (const m of materialsLow()) rows.push([2, row(m.id, m.name || 'Material', `Material · ${left(st.matQty(m))}${m.supplier ? ` · ${m.supplier}` : ''}`, st.matQty(m) <= 0, () => openMaterial(m.id, again), 'Ha llegado', () => openMove({ item: m.id, kind: 'entrada', onDone: again }))]);
    rows.sort((a, b) => a[0] - b[0]);
    return { n: rows.filter((r) => r[0] < 3).length, all: ['Existencias', () => nav.setTab('stock')], body: rows.length ? h('div', { class: 'list' }, some('reponer', rows.map((r) => r[1]))) : quiet('No hace falta reponer nada.') };
  } },
  pasos: { name: 'Próximos pasos para abrir', off: planOff, draw() {
    const rows = nowRows(), g = goals().map((x) => `${x.name}: ${x.x.done ? 'abierta' : day(x.date)}`).join(' · '), v = planView(), done = v.list.filter((x) => x.done).length;
    return { n: 0, sum: `${done} de ${v.list.length}`, all: ['Ver el plan', () => { setDevice({ planOpen: true }, { quiet: true }); nav.setTab('listas'); setTimeout(() => document.querySelector('.plan')?.scrollIntoView({ block: 'start' }), 80); }],
      body: rows.length ? [h('div', { class: 'llist' }, rows), g ? h('p', { class: 'hint' }, `Si se sigue el plan. ${g}`) : null] : quiet('Todo hecho.') };
  } },
  anuncios: { name: 'Anuncios', draw() {
    const al = adAlerts().sort((a, b) => 'rp'.indexOf(a.a.t[0]) - 'rp'.indexOf(b.a.t[0])), due = dueDrafts(), wait = allPosts().filter((p) => p.state === 'borrador' && !due.includes(p)), ids = [...due, ...wait].map((p) => p.id);
    return { n: al.length + due.length, all: ['Ver todos', () => showAds(al.length && !due.length ? 'publicado' : 'borrador')],
      body: [al.length || due.length ? h('div', { class: 'list' }, some('anuncios', [...al.map(({ p }) => adRow(p)), ...due.map((p) => adRow(p, { queue: ids.filter((x) => x !== p.id) }))])) : wait.length ? null : quiet(allPosts().length ? 'Nada que cambiar en lo publicado.' : 'Todavía no hay ninguno.'),
        wait.length ? more(`${plural(wait.length, 'anuncio preparado', 'anuncios preparados')} sin publicar`, () => showAds()) : al.length || due.length ? null : more('Preparar anuncios', () => pickAds())] };
  } },
  fichas: { name: 'Por completar', draw() {
    const l = [[lackCount(), 'edit', 'Completar lo que falta', 'dato', 'datos', openGaps], [st.inbox().length, 'inbox', 'Por ordenar', 'captura', 'capturas', openInbox], [scanCount(), 'images', 'Escaneos por pasar a ficha', 'imagen', 'imágenes', resumeScans]].filter((x) => x[0]);
    const copy = exportDue();
    return { n: 0, body: l.length || copy ? [l.map(([n, ic, t, a, b, go]) => h('button', { class: 'strip', onclick: go }, icon(ic), t, h('small', {}, plural(n, a, b)))), copy ? h('button', { class: 'strip', onclick: exportSheet }, icon('shield'), 'Copia completa fuera de Google', h('small', {}, 'toca hacerla')) : null] : quiet('Las fichas están completas.') };
  } },
};
function sales(k) {
  const s = openSheet(`Por cobrar: ${k}`, () => { const l = st.owedSales().filter((x) => (st.soldAt(x) || 'Encargos y otras') === k);
    if (!l.length) { setTimeout(() => s.close(), 0); return []; }
    return h('div', { class: 'list' }, l.map((x) => h('button', { class: 'row', onclick: () => openSale(x.id, () => { s.refresh(); again(); }) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${x.units > 1 ? x.units + ' × ' : ''}${c.prodName(x.variantId, x.combo) || x.name || 'Venta'}`), h('div', { class: 'row-sub' }, `vendida el ${day(x.date)}`)), h('b', {}, x.amount === null ? 'sin importe' : euro(st.pendingOf(x)))))); });
}

// ── Qué se ve y en qué orden ───────────────────────────────
const order = () => { const o = (D.hoyOrder || []).filter((x) => BLOCKS[x]); return [...o, ...Object.keys(BLOCKS).filter((x) => !o.includes(x))]; };
function on(id) { return !(D.hoyOff || []).includes(id) && !BLOCKS[id].off?.(); }
export const hoyNames = () => order().filter(on).map((id) => BLOCKS[id].name).join(', ');
export function hoyList(done) {
  const l = order(), move = (id, i) => { const r = l.filter((x) => x !== id); r.splice(i, 0, id); setDevice({ hoyOrder: r }); done(); };
  const box = h('div', { class: 'llist' }, l.map((id, i) => h('div', { class: 'litem', style: '--d:0', 'data-hoy': id },
    h('button', { class: 'grip', 'aria-label': `Mover ${BLOCKS[id].name}`, title: 'Arrastra para mover', onkeydown: (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); move(id, Math.max(0, i + d)); } },
      onpointerdown: (e) => startDrag(e, { box, id, rows: () => [...box.children].map((el) => ({ el, id: el.dataset.hoy, depth: 0 })), drop: ({ id: x, index }) => move(x, index) }) }, icon('grip')),
    h('div', { class: 'row-main' }, toggle(BLOCKS[id].name, !(D.hoyOff || []).includes(id), BLOCKS[id].off?.() ? 'El plan está apagado en Ajustes › Listas' : null, (x) => { setDevice({ hoyOff: x ? (D.hoyOff || []).filter((y) => y !== id) : [...(D.hoyOff || []), id] }); done(); })))));
  return box;
}
function editSheet() { const s = openSheet('Qué sale en Hoy', () => [h('p', { class: 'muted', style: 'margin-top:0' }, 'Arrastra para ordenar. Solo cambia en este aparato.'), hoyList(() => s.refresh())], { onClose: again }); }

export function renderHoy(main) {
  const shown = order().filter(on).map((id) => ({ id, name: BLOCKS[id].name, ...BLOCKS[id].draw() })), n = shown.reduce((a, x) => a + x.n, 0);
  const go = (ic, t, f) => h('button', { class: 'btn small', onclick: f }, icon(ic), t);
  main.replaceChildren(h('div', { class: 'hoy' },
    h('div', { class: 'cardhead hoyhead' }, h('div', {}, h('h2', {}, cap(fmt(st.ymd(), { weekday: 'long', day: 'numeric', month: 'long' }))), h('p', { class: 'muted' }, n ? `${plural(n, 'cosa pendiente', 'cosas pendientes')}` : 'Nada urgente')),
      h('button', { class: 'icon-btn', 'aria-label': 'Elegir qué sale en Hoy', title: 'Elegir qué sale en Hoy', onclick: editSheet }, icon('gear'))),
    h('div', { class: 'chips hoyacts' }, go('euro', 'Venta', newSale), go('table', 'Gasto', newExpense), go('calendar', 'Evento', () => newEvent()), go('plus', 'Diseño', () => { nav.setTab('works'); quickAdd(); }), go('camera', 'Foto', captureNow)),
    shown.length ? h('div', { class: 'hoycols' }, shown.map((x) => h('section', { class: 'card hoyb', 'data-block': x.id }, h('div', { class: 'cardhead' }, h('h3', {}, x.name, x.n ? h('span', { class: 'hoyn' }, String(x.n)) : null), h('div', { class: 'hoyall' }, x.sum ? h('b', {}, x.sum) : null, x.all ? more(...x.all) : null)), x.body))) : h('p', { class: 'muted' }, 'No hay ningún apartado a la vista. Se eligen con el engranaje.')));
}

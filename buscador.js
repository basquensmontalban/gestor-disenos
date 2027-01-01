// Buscador general (Control + K, o la lupa de arriba): diseños, productos, proveedores, tiendas, ventas, gastos, encargos,
// listas, eventos, descuentos, muestras, materiales, ajustes y acciones, desde cualquier pestaña.
import * as st from './store.js';
import { thumbImg } from './files.js';
import { quickAdd } from './capture.js';
import { openVariant } from './work.js';
import { openSupplier } from './suppliers.js';
import { openOutlet } from './tiendas.js';
import { openSale, openExpense, newExpense, newSale } from './economy.js';
import { openMove, openMaterial } from './stock.js';
import { openJob, newJob } from './encargos.js';
import { allJobs } from './jobs.js';
import { openItem } from './listas.js';
import { openStep } from './pasos.js';
import { allSteps } from './apertura.js';
import { allItems, allSecs, getSec, addItem } from './todo.js';
import { openEvent, newEvent } from './agenda.js';
import { allEvents } from './calendar.js';
import { openDiscount, newDiscount } from './rebajas.js';
import { openAd, pickAds } from './publicar.js';
import { allPosts, postName, siteName, POST_STATES } from './anuncios.js';
import { openSample } from './samples.js';
import { openGaps } from './completar.js';
import { openSite } from './web.js';
import { settingsFinder } from './settings.js';
import { D, setDevice } from './device.js';
import { h, icon, openSheet, sheets, nav, inp, field, toast } from './ui.js';

// ── Búsqueda que perdona tildes y erratas ──────────────────
export function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
// ── Qué se puede encontrar ─────────────────────────────────
const again = () => nav.rerender?.();
const day = (x) => (x ? String(x).slice(0, 10).split('-').reverse().join('/') : '');
const titleOfV = (v) => st.workTitle(st.getWork(v.workId));
// Cada grupo: nombre, icono y sus fichas { id, t: título, s: detalle, x: más texto donde buscar }, y cómo se abren.
const GROUPS = {
  hacer: { name: 'Hacer', icon: 'plus', open: (id) => ACTIONS.find((a) => a[0] === id)[2](), list: () => ACTIONS.map(([id, t, , x]) => ({ id, t, s: '', x })) },
  ir: { name: 'Ir a', icon: 'grid', open: (id) => nav.setTab(id), list: () => Object.entries(TABS).filter(([k]) => k === 'works' || k === 'set' || D.tabs?.[k] !== false).map(([id, t]) => ({ id, t, s: 'Pestaña' })) },
  w: { name: 'Diseños', icon: 'palette', open: (id) => nav.openWork(id), pic: (id) => st.coverOf(st.getWork(id)), list: () => st.works().map((w) => ({ id: w.id, t: st.workTitle(w), code: w.code, s: [w.code, st.getType(w.type)?.short || st.getType(w.type)?.name, w.state, st.isPersonal(w) ? 'Personal' : ''].filter(Boolean).join(' · '), x: [...(w.themes || []), ...(w.styles || []), w.collection, ...(w.tags || []), w.next, w.nameCa, w.nameEn, w.notes, w.descInt].join(' '), at: w.u })) },
  v: { name: 'Productos', icon: 'shirt', open: (id) => openVariant(id, again), pic: (id) => st.ownPhotos(id)[0] || st.coverOf(st.getWork(st.getVariant(id).workId)), list: () => st.works().flatMap((w) => st.variantsOf(w.id)).map((v) => ({ id: v.id, t: `${titleOfV(v)} · ${[v.supportName, v.label].filter(Boolean).join(' ')}`, code: v.code, s: [v.code, v.state, st.rangeText(v) || (v.price ? st.fmtMoney(v.price) : 'sin precio')].filter(Boolean).join(' · '), x: [v.material, v.finish, ...(v.opts || []).flatMap((a) => a.values.map((y) => y.name))].join(' '), at: v.u })) },
  s: { name: 'Proveedores', icon: 'truck', open: (id) => openSupplier(id, again), list: () => st.allSuppliers().map((x) => ({ id: x.id, t: x.name, s: (x.makes || []).join(', '), x: [x.person, x.address, x.notes, x.email, x.phone, x.web].join(' '), at: x.u })) },
  t: { name: 'Tiendas', icon: 'store', open: (id) => openOutlet(id), list: () => st.allOutlets().map((x) => ({ id: x.id, t: x.name, s: [x.city, x.contact].filter(Boolean).join(' · '), x: [x.address, x.notes, x.email, x.phone].join(' '), at: x.u })) },
  g: { name: 'Ventas', icon: 'euro', open: (id) => openSale(id, again), list: () => st.allSales().map((x) => { const v = st.getVariant(x.variantId); return { id: x.id, t: v ? `${titleOfV(v)} · ${v.supportName}` : x.concept || 'Venta', s: [day(x.date), x.channel, st.fmtMoney(x.amount)].filter(Boolean).join(' · '), x: [v?.code, x.order, x.buyer, x.notes, x.concept, st.getOutlet(x.outletId)?.name, x.date].join(' '), at: x.u }; }) },
  e: { name: 'Gastos', icon: 'table', open: (id) => openExpense(id, again), list: () => st.allExpenses().map((x) => ({ id: x.id, t: x.concept || 'Gasto', s: [day(x.date), x.supplier, st.fmtMoney(x.amount)].filter(Boolean).join(' · '), x: [x.notes, x.date].join(' '), at: x.u })) },
  j: { name: 'Encargos', icon: 'edit', open: (id) => openJob(id), list: () => allJobs().map((x) => ({ id: x.id, t: x.title || x.what || x.client || 'Encargo', s: [x.client, x.due ? `para el ${day(x.due)}` : ''].filter(Boolean).join(' · '), x: [x.notes, x.contact, x.what].join(' '), at: x.u })) },
  l: { name: 'Listas', icon: 'list', open: (id) => openItem(id), list: () => allItems().map((x) => ({ id: x.id, t: x.text, s: [getSec(x.sec)?.name, x.done ? 'hecho' : ''].filter(Boolean).join(' · '), x: x.notes, at: x.u, low: x.done })) },
  p: { name: 'Pasos para abrir la tienda', icon: 'list', open: (id) => openStep(id), list: () => allSteps().map((x) => ({ id: x.id, t: x.text, s: x.done ? 'hecho' : '', x: x.how, low: x.done })) },
  c: { name: 'Calendario', icon: 'calendar', open: (id) => openEvent(id), list: () => allEvents().map((x) => ({ id: x.id, t: x.title || 'Evento', s: day(x.date), x: x.notes, at: x.u })) },
  n: { name: 'Anuncios', icon: 'msg', open: (id) => openAd(id), list: () => allPosts().map((x) => ({ id: x.id, t: postName(x), code: x.code, s: [siteName(x.site), POST_STATES.find((y) => y[0] === x.state)?.[1]].filter(Boolean).join(' · '), x: [x.title, x.text, x.notes, 'anuncio publicacion'].join(' '), at: x.u, low: x.state === 'retirado' })) },
  d: { name: 'Descuentos', icon: 'euro', open: (id) => openDiscount(id, again), list: () => st.allDiscounts().map((x) => ({ id: x.id, t: [st.discountText(x), x.name].filter(Boolean).join(' · '), s: '', x: 'descuento rebaja', at: x.u })) },
  m: { name: 'Muestras', icon: 'shirt', open: (id) => openSample(id, again), list: () => st.allSamples().map((x) => { const v = st.getVariant(x.variantId); return { id: x.id, t: v ? `${titleOfV(v)} · ${v.supportName}` : 'Muestra', s: [x.supplier, x.ordered ? `pedida el ${day(x.ordered)}` : ''].filter(Boolean).join(' · '), x: x.notes, at: x.u }; }) },
  a: { name: 'Materiales', icon: 'box', open: (id) => openMaterial(id, again), list: () => st.allMaterials().map((x) => ({ id: x.id, t: x.name || 'Material', s: x.supplier || '', x: x.notes, at: x.u })) },
};
const TABS = { hoy: 'Hoy', works: 'Diseños', stock: 'Existencias', tiendas: 'Tiendas', cal: 'Calendario', listas: 'Listas', ads: 'Anuncios', samples: 'Muestras', sup: 'Proveedores', nums: 'Números', eco: 'Economía', web: 'Web', set: 'Ajustes' };
// [id, nombre, qué hace, otras palabras con las que buscarlo]
const ACTIONS = [
  ['nueva', 'Nuevo diseño', () => { nav.setTab('works'); quickAdd(); }, 'crear obra añadir'],
  ['venta', 'Apuntar una venta', newSale, 'nueva vendido vender'],
  ['gasto', 'Apuntar un gasto', newExpense, 'nuevo compra pagar factura'],
  ['entrada', 'Apuntar una entrada de existencias', () => openMove({ onDone: again }), 'stock hecho recibido movimiento'],
  ['tarea', 'Nueva tarea', newTask, 'lista apuntar pendiente'],
  ['evento', 'Nuevo evento', () => newEvent(), 'calendario cita fecha feria'],
  ['encargo', 'Nuevo encargo', () => newJob(), 'cliente medida'],
  ['descuento', 'Nuevo descuento', () => newDiscount({}, again), 'rebaja oferta precio'],
  ['anuncio', 'Preparar anuncios', () => pickAds(), 'publicar instagram wallapop vinted milanuncios vender'],
  ['completar', 'Completar lo que falta', openGaps, 'sin precio foto descripcion coste rellenar'],
  ['web', 'Abrir la web', () => openSite('inicio'), 'pagina tienda online'],
];

function newTask() {
  const i = inp({ placeholder: 'Qué hay que hacer', 'aria-label': 'Tarea', enterkeyhint: 'done' });
  const go = () => { const t = i.value.trim(); if (!t) return; const x = addItem({ sec: getSec('tareas') && !getSec('tareas').hidden ? 'tareas' : allSecs()[0]?.id, text: t }); i.value = ''; i.focus(); again(); toast('Apuntada en Listas', { action: 'Abrir', onAction: () => { s.close(); openItem(x?.id || x); } }); };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
  const s = openSheet('Nueva tarea', () => [field('Tarea', i, 'Intro la guarda y deja escribir otra'), h('button', { class: 'btn block primary', onclick: go }, 'Apuntar')]);
  setTimeout(() => i.focus(), 60);
}

const toks = (q) => st.norm(q).split(/\s+/).filter(Boolean);
// Puntos: primero lo que coincide en el código o al principio del nombre; las erratas, al final.
function score({ N: { t, code, s, more }, low }, ts) {
  let n = 0;
  for (const k of ts) {
    if (code && (code === k)) n += 120; else if (code && code.startsWith(k)) n += 70;
    else if (t.startsWith(k)) n += 60; else if (t.split(/[^a-z0-9]+/).some((y) => y.startsWith(k))) n += 45;
    else if (t.includes(k)) n += 25; else if (s.includes(k)) n += 18; else if (more.includes(k)) n += 8;
    else if (k.length > 3 && t.split(/[^a-z0-9]+/).some((y) => lev(y.length > k.length ? y.slice(0, k.length) : y, k, k.length >= 8 ? 2 : 1) <= (k.length >= 8 ? 2 : 1))) n += 5;
    else return 0;
  }
  return low ? n * 0.6 : n;
}
// El índice se prepara al abrir el buscador, no con cada letra.
let index = null, finder = null;
const lists = () => (index ||= Object.entries(GROUPS).map(([g, G]) => [g, G, G.list().map((x) => ({ ...x, g, N: { t: st.norm(x.t), code: st.norm(x.code), s: st.norm(x.s), more: st.norm(x.x) } }))]));
export function search(q, max = 6, settings = true) {
  const ts = toks(q);
  if (!ts.length) return [];
  const out = [];
  for (const [g, G, all] of lists()) {
    const l = all.map((x) => ({ ...x, n: score(x, ts) })).filter((x) => x.n).sort((a, b) => b.n - a.n || (b.at || 0) - (a.at || 0));
    if (l.length) out.push({ g, name: G.name, total: l.length, best: l[0].n, list: l.slice(0, max) });
  }
  const set = settings && ts.join(' ').length > 2 ? (finder ||= settingsFinder())(ts.join(' ')).slice(0, 4) : [];
  out.sort((a, b) => b.best - a.best);
  if (set.length) out.push({ g: 'set', name: 'Ajustes', total: set.length, best: 0, list: set.map((x) => ({ g: 'set', id: x.id, t: x.title, s: x.where, find: x.find })) });
  return out;
}

const remember = (x) => { if (['hacer', 'ir', 'set'].includes(x.g)) return; const k = `${x.g}:${x.id}`; setDevice({ recent: [k, ...(D.recent || []).filter((y) => y !== k)].slice(0, 8) }, { quiet: true }); };
function recent() {
  const by = {};
  return (D.recent || []).map((k) => { const [g, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)]; if (!GROUPS[g]) return null; by[g] ||= GROUPS[g].list(); const x = by[g].find((y) => y.id === id); return x && { ...x, g }; }).filter(Boolean);
}

let open = null;
export function openSearch() {
  if (open && sheets.includes(open)) return open.input.focus();
  index = finder = null;
  const q = h('input', { type: 'search', placeholder: 'Buscar en todo…', autocomplete: 'off', enterkeyhint: 'go', 'aria-label': 'Buscar en todo' });
  const box = h('div', { class: 'found' });
  let rows = [], at = 0, more = '';
  const mark = (i) => { rows[at]?.el.classList.remove('on'); at = Math.max(0, Math.min(rows.length - 1, i)); const el = rows[at]?.el; el?.classList.add('on'); el?.scrollIntoView({ block: 'nearest' }); };
  const go = (x) => { s.close(); remember(x); setTimeout(() => (x.g === 'set' ? nav.openSettings(x.id, x.find) : GROUPS[x.g].open(x.id)), 0); };
  const row = (x) => {
    const G = GROUPS[x.g] || { icon: 'gear' }, f = G.pic?.(x.id);
    const el = h('button', { class: 'row', 'data-found': `${x.g}:${x.id}`, onclick: () => go(x), onpointermove: () => { const i = rows.findIndex((r) => r.el === el); if (i !== at) mark(i); } },
      h('span', { class: 'ficon' }, f ? thumbImg(f) : icon(G.icon)), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x.t), x.s ? h('div', { class: 'row-sub' }, x.s) : null));
    rows.push({ el, x }); return el;
  };
  let wait = 0;
  const fill = (settings = false) => {
    clearTimeout(wait); rows = [];
    const t = q.value.trim(), res = t ? search(t, 6, settings) : [], rec = t ? [] : recent();
    box.replaceChildren(...(t ? res.length ? res.flatMap((r) => [h('h3', {}, r.name), ...(more === r.g ? search(t, 60, false).find((y) => y.g === r.g).list : r.list).map(row),
      r.total > r.list.length && more !== r.g ? h('button', { class: 'linkbtn', onclick: () => { more = r.g; fill(true); q.focus(); } }, `Ver los ${r.total}`) : ''])
      : [h('p', { class: 'muted' }, `Nada con «${t}». Prueba con el código, el nombre o una sola palabra.`)]
      : [...(rec.length ? [h('h3', {}, 'Lo último que has buscado'), ...rec.map(row)] : []), h('h3', {}, 'Hacer'), ...GROUPS.hacer.list().map((x) => row({ ...x, g: 'hacer' }))]));
    const keep = settings ? at : 0; at = 0; mark(keep);
    if (t && !settings) wait = setTimeout(() => { if (q.isConnected) fill(true); }, 220);   // los ajustes, al parar de escribir: hay que leer todas sus páginas
  };
  q.addEventListener('input', () => { more = ''; fill(); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark(at + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (rows[at]) go(rows[at].x); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); s.close(); }
  });
  const s = openSheet('Buscar', () => [h('div', { class: 'search big' }, icon('search'), q), box], { cls: 'finder', onClose: () => { open = null; index = finder = null; clearTimeout(wait); } });
  open = s; s.input = q;
  fill(); q.focus();
}
export function initSearch() {
  const b = h('button', { class: 'icon-btn', id: 'findBtn', 'aria-label': 'Buscar en todo', title: 'Buscar en todo (Control + K)', onclick: openSearch }, icon('search'));
  document.getElementById('syncPill').before(b);
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); } }, true);
}

// Arranque, pestañas y pantalla principal «Diseños» (galería, filtros, bandeja «Por ordenar» y «Revisar»).
import { lev, initSearch } from './buscador.js';
import { views, saveView, viewsList, sameView } from './vistas.js';
import { openGaps, lackCount } from './completar.js';
import * as st from './store.js';
import { startPick } from './masivo.js';
import { clearPick } from './pick.js';
import * as g from './google.js';
import { D, loadDevice, setDevice, setDeviceIn, onDeviceChange, tabOrder } from './device.js';
import { DESTS, SELL } from './types.js';
import { thumbImg, looksLikePhoto } from './files.js';
import { openWork, currentWorkId } from './work.js';
import { bulkProducts } from './products.js';
import { openPhases, usesPhases, lacksCut, cutPhases, phaseName, downloadPhase, uploadPhase, matchWork, sure, isImage } from './phases.js';
import { cutsOf } from './fondo.js';
import { quickAdd, captureNow, openInbox } from './capture.js';
import { renderSettings, openSettings, welcome, whoCheck, askOwner } from './settings.js';
import { renderNumbers } from './numbers.js';
import { renderSuppliers } from './suppliers.js';
import { renderOutlets } from './tiendas.js';
import { renderCalendar } from './agenda.js';
import { renderHoy } from './hoy.js';
import { renderAds } from './publicar.js';
import { adsCount } from './anuncios.js';
import { renderListas } from './listas.js';
import { calAlert } from './calendar.js';
import * as gc from './gcal.js';
import { renderEconomy } from './economy.js';
import { renderStock, stockAlerts } from './stock.js';
import { renderWeb, refreshSite, siteOpen } from './web.js';
import { renderSamples } from './samples.js';
import { plusOne, askFromShortcut } from './street.js';
import { exportDue, exportSheet, snoozeExport } from './exporter.js';
import { scanCount, initScans, resumeScans, startScans, pickScans, isScanImage } from './scans.js';
import { $, h, icon, badge, field, toggle, select, toast, openSheet, sheets, closeAll, nav, isChanging, typingIn } from './ui.js';

const TABS = { hoy: 'Hoy', works: 'Diseños', stock: 'Existencias', tiendas: 'Tiendas', cal: 'Calendario', listas: 'Listas', ads: 'Anuncios', samples: 'Muestras', sup: 'Proveedores', nums: 'Números', eco: 'Economía', web: 'Web', set: 'Ajustes' };
const tabOn = (t) => t === 'works' || t === 'set' || D.tabs?.[t] !== false;
let tab = 'works';
let query = '';
let onlyReview = false;
let refill = null;    // vuelve a pintar solo los resultados (para no perder el foco del buscador)

// ── Búsqueda dentro de Diseños ─────────────────────────────
const hayCache = new Map();
function hayOf(w) {
  const c = hayCache.get(w.id);
  if (c && c.u === w.u) return c;
  const hay = st.norm([w.code, w.name, st.getType(w.type)?.name, ...(w.themes || []), ...(w.styles || []), w.collection, ...(w.tags || []), w.next, w.notes, w.descInt,
    w.review?.note, ...st.variantsOf(w.id).map((v) => `${v.code} ${v.supportName} ${v.label}`)].filter(Boolean).join(' '));
  const out = { u: w.u, hay, words: hay.split(/[^a-z0-9]+/).filter(Boolean) };
  hayCache.set(w.id, out);
  return out;
}
function matchesQuery(w, tokens) {
  if (!tokens.length) return true;
  const { hay, words } = hayOf(w);
  return tokens.every((t) => {
    if (hay.includes(t)) return true;
    if (t.length < 4) return false;
    const max = t.length >= 8 ? 2 : 1;
    return words.some((x) => lev(x.length > t.length ? x.slice(0, t.length) : x, t, max) <= max);
  });
}

// ── Filtros ────────────────────────────────────────────────
const F_KEYS = ['mine', 'author', 'state', 'dest', 'sell', 'theme', 'collection', 'tag', 'prod', 'pub', 'bg'];
const noFilters = () => Object.fromEntries(F_KEYS.map((k) => [k, k === 'mine' ? false : '']));
// Los filtros puestos, con palabras (para avisar de que no se está viendo todo).
function filterNames(f = D.filters) {
  return [f.mine && D.person && 'Lo mío', f.author && (st.person(f.author)?.name || 'Autor'), f.state, f.dest && (f.dest === '-' ? 'Sin destino' : destName(f.dest)),
    f.sell && (f.sell === '-' ? 'Tienda o personal sin decidir' : st.menuName('sell', f.sell)), f.theme, f.collection, f.tag, f.prod && prodName(f.prod), f.pub && PUB[f.pub], f.bg && cutLabel(f.bg)].filter(Boolean);
}
const prodKinds = () => { const m = new Map(); for (const t of st.types()) if (!D.typeTab || t.id === D.typeTab) for (const x of t.supports || []) if (!x.hidden && !m.has(x.name)) m.set(x.name, x.name); return [...m.keys()]; };
const prodName = (x) => (x === '-' ? 'Sin productos' : `Con ${x.toLowerCase()}`);
const cutLabel = (x) => (x.startsWith('no:') ? `Falta ${phaseName(x.slice(3)).toLowerCase()} sin fondo` : { sin: 'Con dibujo sin fondo', no: 'Sin ningún dibujo sin fondo' }[x]);
const PUB = { no: 'Sin publicar', si: 'Publicados' };
const activeFilters = () => F_KEYS.filter((k) => D.filters[k]).length + (onlyReview ? 1 : 0);
// Obras de las que aún no se ha decidido nada que vender (las que ya tienen destino no cuentan).
const noProducts = (w) => !w.dest && !st.variantsOf(w.id).length;
// Las personales solo pasan si se piden con el filtro (o con «personal», para contar las que se quedan fuera).
function passes(w, { type = true, personal = false } = {}) {
  const f = D.filters;
  if (type && D.typeTab && w.type !== D.typeTab) return false;
  if (onlyReview && !w.review?.on && !w.imported) return false;
  if (f.mine && D.person && !(w.authors || []).includes(D.person) && !(w.owners || []).includes(D.person)) return false;
  if (f.author && !(w.authors || []).includes(f.author)) return false;
  if (f.state && w.state !== f.state) return false;
  if (f.dest && (f.dest === '-' ? !!w.dest : w.dest !== f.dest)) return false;
  if (f.sell ? (w.sell || '-') !== f.sell : !personal && st.isPersonal(w)) return false;
  if (f.theme && !(w.themes || []).includes(f.theme)) return false;
  if (f.collection && w.collection !== f.collection) return false;
  if (f.tag && !(w.tags || []).includes(f.tag)) return false;
  if (f.bg?.startsWith('no:') ? !usesPhases(w) || !lacksCut(w.id, f.bg.slice(3)) : f.bg && (!usesPhases(w) || (cutsOf(w.id).length > 0) !== (f.bg === 'sin'))) return false;
  if (f.prod === '-' && !noProducts(w)) return false;
  // Producto y publicación van juntos: «Láminas sin publicar» son las que tienen una lámina que no está publicada.
  if ((f.prod && f.prod !== '-') || f.pub) if (!st.variantsOf(w.id).some((v) => (!f.prod || f.prod === '-' || v.supportName === f.prod) && (!f.pub || (f.pub === 'si' ? v.state === 'Publicada' : !['Publicada', 'Retirada'].includes(v.state))))) return false;
  return true;
}
const SORTS = {
  recent: (a, b) => (b.u || 0) - (a.u || 0),
  created: (a, b) => (b.c || 0) - (a.c || 0),
  code: (a, b) => String(a.code || 'ZZZ').localeCompare(String(b.code || 'ZZZ'), 'es', { numeric: true }),
  name: (a, b) => st.workTitle(a).localeCompare(st.workTitle(b), 'es'),
  asks: (a, b) => st.askCount(b.id) - st.askCount(a.id) || (b.u || 0) - (a.u || 0),
};
function visibleWorks() {
  const tokens = st.norm(query).split(/\s+/).filter(Boolean);
  return st.works().filter((w) => passes(w) && matchesQuery(w, tokens)).sort(SORTS[D.sort] || SORTS.recent);
}

function filterSheet() {
  const set = (k, v) => { setDeviceIn('filters', k, v); s.refresh(); };
  const s = openSheet('Filtros y orden', () => {
    const f = D.filters;
    const ws = st.works();
    const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    const type = st.getType(D.typeTab);
    const states = type ? type.workStates : uniq(st.types().flatMap((t) => t.workStates));
    const opt = (label, key, values, all = 'Todos') => field(label, select([['', all], ...values], f[key] || '', { onchange: (e) => set(key, e.target.value) }));
    const wide = matchMedia('(min-width: 1000px)').matches;
    return [
      D.person ? toggle('Lo mío', !!f.mine, 'Solo las obras en las que eres autor o encargado', (on) => set('mine', on)) : null,
      toggle('Solo lo marcado «revisar»', onlyReview, null, (on) => { onlyReview = on; rerender(); }),
      st.people().length ? opt('Autor', 'author', st.people().map((p) => [p.id, p.name])) : null,
      opt('Estado', 'state', states.map((x) => [x, x])),
      opt('Destino', 'dest', [['-', 'Sin decidir'], ...DESTS.filter((d) => d[0])]),
      opt('Tienda o personal', 'sell', [...SELL, ['-', 'Sin decidir']], 'Todas menos las personales'),
      opt('Productos', 'prod', [['-', 'Sin productos todavía'], ...prodKinds().map((x) => [x, prodName(x)])], 'Todas'),
      opt('Publicación', 'pub', [['no', 'Con productos sin publicar'], ['si', 'Con productos publicados']], 'Todas'),
      opt('Dibujo sin fondo', 'bg', [['sin', 'Tienen alguno'], ['no', 'No tienen ninguno'], ...cutPhases().map(([id, l]) => [`no:${id}`, `Les falta el de ${l.toLowerCase()}`])], 'Todas'),
      opt('Temática', 'theme', uniq(ws.flatMap((w) => w.themes || [])).map((x) => [x, x])),
      opt('Colección', 'collection', uniq(ws.map((w) => w.collection)).map((x) => [x, x])),
      opt('Etiqueta', 'tag', (st.S.settings.tags || []).map((x) => [x, x])),
      field('Orden', select([['recent', 'Lo último que se ha tocado'], ['created', 'Las más nuevas'], ['asks', 'Las más preguntadas en la calle'], ['code', 'Por código'], ['name', 'Por nombre']], D.sort, { onchange: (e) => setDevice({ sort: e.target.value }) })),
      wide ? field('Vista', select([['cards', 'Tarjetas'], ['table', 'Tabla']], D.view, { onchange: (e) => setDevice({ view: e.target.value }) })) : null,
      activeFilters() && !views().some((v) => sameView(v, curView())) ? h('button', { class: 'btn block', onclick: () => { s.close(); saveView(curView(), suggestName()); } }, icon('star'), 'Guardar como vista') : null,
      views().length ? h('button', { class: 'linkbtn', onclick: viewsSheet }, 'Vistas guardadas') : null,
      h('button', { class: 'btn block', disabled: !activeFilters(), onclick: () => { onlyReview = false; setDevice({ filters: noFilters() }); s.close(); } }, 'Quitar todos los filtros'),
      h('button', { class: 'btn block primary', onclick: () => s.close() }, 'Listo'),
    ];
  });
}

// ── Vistas guardadas ───────────────────────────────────────
const curView = () => ({ filters: D.filters, typeTab: D.typeTab, sort: D.sort, query, review: onlyReview });
const viewWords = (v) => [v.typeTab && (st.getType(v.typeTab)?.short || st.getType(v.typeTab)?.name), ...filterNames(v.filters || {}), v.review && 'Revisar', v.query && `«${v.query}»`].filter(Boolean).join(' + ') || 'Todo';
const suggestName = () => { const f = D.filters, l = filterNames().filter((x) => !(f.pub && f.prod && f.prod !== '-' && [PUB[f.pub], prodName(f.prod)].includes(x))); if (f.pub && f.prod && f.prod !== '-') l.unshift(`${f.prod} ${PUB[f.pub].toLowerCase()}`); return l.join(', ') || query.trim() || (D.typeTab ? st.getType(D.typeTab)?.name : '') || ''; };
function useView(v) {
  const off = sameView(v, curView());
  query = off ? '' : v.query || ''; onlyReview = off ? false : !!v.review;
  setDevice({ filters: { ...noFilters(), ...(off ? {} : v.filters) }, typeTab: off ? '' : v.typeTab || '', ...(off ? {} : { sort: v.sort || D.sort }) });
}
function viewsSheet() { const s = openSheet('Vistas guardadas', () => viewsList(() => s.refresh(), viewWords)); }

// ── Galería ────────────────────────────────────────────────
const destName = (d) => DESTS.find((x) => x[0] === d)?.[1] || '';
function card(w) {
  const type = st.getType(w.type);
  const cover = st.coverOf(w);
  const authors = (w.authors || []).map(st.person).filter(Boolean);
  const asks = st.askCount(w.id);
  const prods = [...new Set(st.variantsOf(w.id).map((v) => v.supportName))];
  return h('div', { class: 'wcard' + (currentWorkId() === w.id ? ' sel' : ''), role: 'button', tabindex: '0', 'data-pick': 'w:' + w.id, onclick: () => openWork(w.id), onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) openWork(w.id); } },
    h('div', { class: 'wphoto' }, h('span', { class: 'ph' }, type?.icon || '🖼️'), cover ? thumbImg(cover) : null,
      D.askButton ? h('button', { class: 'wask' + (asks ? ' has' : ''), title: 'Me han preguntado por esta obra', 'aria-label': `Me han preguntado por ${st.workTitle(w)}${asks ? ' (' + asks + ')' : ''}`,
        onclick: (e) => { e.stopPropagation(); plusOne(w.id); } }, icon('msg'), asks ? h('b', {}, String(asks)) : null, '+1')
        : asks ? h('span', { class: 'wask has static', title: `Preguntas en la calle: ${asks}` }, icon('msg'), h('b', {}, String(asks))) : null),
    h('div', { class: 'wbar' }, authors.map((p) => h('i', { style: `background:${p.color}`, title: p.name }))),
    w.review?.on || w.imported ? h('span', { class: 'wflag', title: w.imported ? 'Importada: pendiente de revisar' : w.review.note || 'Revisar' }, icon('flag')) : null,
    h('div', { class: 'wbody' },
      h('div', { class: 'wcode' }, w.code || 'Sin código', w.dest ? badge(destName(w.dest), w.dest === 'descartada' ? 'bad' : 'ok') : badge(w.state || 'Idea'), w.sell === 'quiza' || w.sell === 'no' ? badge(w.sell === 'quiza' && st.menuName('sell', 'quiza') === 'Susceptible de tienda' ? 'Susceptible' : st.menuName('sell', w.sell), 'low') : null),
      h('div', { class: 'wname' }, st.workTitle(w)),
      prods.length ? h('div', { class: 'wprods' }, prods.join(', ')) : null,
      w.next ? h('div', { class: 'wnext' }, '→ ' + w.next) : null));
}
function tableView(list) {
  return h('div', { class: 'scrollx' }, h('table', { class: 'wt' },
    h('thead', {}, h('tr', {}, ['', 'Código', 'Nombre', 'Tipo', 'Autor', 'Estado', 'Destino', 'Tienda', 'Productos', 'Próximo paso'].map((t) => h('th', {}, t)))),
    h('tbody', {}, list.map((w) => {
      const cover = st.coverOf(w);
      return h('tr', { 'data-pick': 'w:' + w.id, onclick: () => openWork(w.id) },
        h('td', {}, cover ? [h('span', { class: 'ph' }), thumbImg(cover)] : null),
        h('td', {}, h('b', {}, w.code || '—'), w.review?.on ? ' ⚑' : ''),
        h('td', {}, st.workTitle(w)),
        h('td', {}, st.getType(w.type)?.short || ''),
        h('td', {}, st.personNames(w.authors)),
        h('td', {}, w.state || ''),
        h('td', {}, destName(w.dest)),
        h('td', {}, SELL.find((x) => x[0] === w.sell)?.[1] || ''),
        h('td', {}, st.variantsOf(w.id).map((v) => v.supportName).join(', ')),
        h('td', {}, w.next || ''));
    }))));
}

function renderWorks(main) {
  const all = st.works();
  const q = h('input', { type: 'search', placeholder: 'Buscar por nombre, código, temática…', value: query, autocomplete: 'off', enterkeyhint: 'search' });
  const results = h('div');
  const nf = activeFilters();
  const inboxN = st.inbox().length, lackN = lackCount();
  const reviewN = all.filter((w) => (D.filters.sell === 'no' || !st.isPersonal(w)) && (w.review?.on || w.imported)).length;
  const counted = all.filter((w) => passes(w, { type: false }));
  const typeChip = (id, text) => h('button', { class: 'chip' + ((D.typeTab || '') === id ? ' on' : ''), onclick: () => setDevice({ typeTab: id }) },
    text, h('span', { class: 'n' }, String(counted.filter((w) => !id || w.type === id).length)));

  // Accesos rápidos: solo cuando hay obras con esa marca o el filtro está puesto.
  const sellN = (id) => all.filter((w) => w.sell === id && (!D.typeTab || w.type === D.typeTab)).length;
  const sellChip = (id, text) => (all.some((w) => w.sell === id) || D.filters.sell === id
    ? h('button', { class: 'chip' + (D.filters.sell === id ? ' on' : ''), onclick: () => setDeviceIn('filters', 'sell', D.filters.sell === id ? '' : id) }, text, h('span', { class: 'n' }, String(sellN(id)))) : null);
  const sellChips = [...SELL.filter((x) => !x.off).map(([k, t]) => sellChip(k, { quiza: { 'Susceptible de tienda': 'Susceptibles de tienda' }, no: { Personal: 'Personales' } }[k]?.[t] || t))].filter(Boolean);
  const bare = all.filter((w) => noProducts(w) && !st.isPersonal(w) && (!D.typeTab || w.type === D.typeTab)).length;
  if (bare || D.filters.prod === '-') sellChips.push(h('button', { class: 'chip' + (D.filters.prod === '-' ? ' on' : ''), onclick: () => setDeviceIn('filters', 'prod', D.filters.prod === '-' ? '' : '-') }, 'Sin productos', h('span', { class: 'n' }, String(bare))));

  const names = filterNames();
  const ofType = all.filter((w) => !D.typeTab || w.type === D.typeTab);
  const fill = () => {
    const list = visibleWorks();
    if (!all.length) {
      results.replaceChildren(h('div', { class: 'empty' }, icon('palette'),
        h('p', {}, h('b', {}, 'Todavía no hay ninguna obra.')),
        h('p', {}, 'Toca ＋ para crear la primera, o la cámara para guardar una foto en «Por ordenar» y completarla otro día.'),
        h('div', { class: 'btn-row', style: 'justify-content:center' },
          h('button', { class: 'btn primary', onclick: () => quickAdd() }, icon('plus'), 'Nueva obra'),
          h('button', { class: 'btn', onclick: () => pickScans() }, icon('images'), 'Varias escaneadas'))));
      return;
    }
    // Al buscar, avisa de las personales que coinciden y no se ven.
    const tokens = st.norm(query).split(/\s+/).filter(Boolean);
    const hiddenN = (tokens.length || !list.length) && !D.filters.sell ? all.filter((w) => st.isPersonal(w) && passes(w, { personal: true }) && matchesQuery(w, tokens)).length : 0;
    const hiddenNote = hiddenN ? h('p', { class: 'muted', style: 'text-align:center;margin:10px 0' }, !tokens.length ? (hiddenN === 1 ? 'Hay 1 obra personal que no se ve. ' : `Hay ${hiddenN} obras personales que no se ven. `)
      : hiddenN === 1 ? 'También coincide 1 obra personal. ' : `También coinciden ${hiddenN} obras personales. `,
      h('button', { class: 'linkbtn', onclick: () => setDeviceIn('filters', 'sell', 'no') }, 'Ver')) : '';
    if (!list.length) {
      results.replaceChildren(hiddenNote, h('div', { class: 'empty' }, icon('search'), h('p', {}, names.length && !query ? `Ninguna obra con el filtro «${names.join(' + ')}».` : 'Ninguna obra coincide con lo que buscas.'),
        nf || D.typeTab || query ? h('button', { class: 'btn', onclick: () => { const keep = nf || query; query = ''; onlyReview = false; setDevice({ typeTab: keep ? D.typeTab : '', filters: noFilters() }); } }, nf ? 'Quitar los filtros' : 'Ver todas') : null));
      return;
    }
    const wide = matchMedia('(min-width: 1000px)').matches;
    results.replaceChildren(wide && D.view === 'table' ? tableView(list) : h('div', { class: 'gallery' }, list.map(card)), hiddenNote);
  };
  q.addEventListener('input', () => { query = q.value; fill(); });
  refill = fill;

  main.replaceChildren(...[
    h('div', { class: 'bar' },
      h('div', { class: 'search' }, icon('search'), q),
      all.some(usesPhases) ? h('button', { class: 'icon-btn', 'aria-label': 'Imágenes por fase', title: 'Imágenes por fase: clasificar, descargar y subir', onclick: openPhases }, icon('images')) : null,
      h('button', { class: 'icon-btn' + (nf ? ' on' : ''), 'aria-label': 'Filtros y orden', title: 'Filtros y orden', onclick: filterSheet }, icon('filter'), nf ? h('span', { class: 'dot' }) : null)),
    h('div', { class: 'chips' }, typeChip('', 'Todos'), st.types().map((t) => typeChip(t.id, `${t.icon || ''} ${t.short || t.name}`.trim()))),
    sellChips.length ? h('div', { class: 'chips sellchips' }, sellChips) : null,
    views().length ? h('div', { class: 'chips viewchips' }, icon('star'), views().map((v) => { const x = sameView(v, curView()); return h('button', { class: 'chip' + (x ? ' on' : ''), 'aria-pressed': String(x), title: viewWords(v), onclick: () => useView(v) }, v.name); }), h('button', { class: 'linkbtn', onclick: viewsSheet }, 'Ordenar')) : null,
    names.length ? h('div', { class: 'strip soft filtered' }, icon('filter'), h('span', {}, names.length > 1 ? 'Filtros puestos: ' : 'Filtro puesto: ', h('b', {}, names.join(' + ')), `. Se ven ${ofType.filter((w) => passes(w)).length} de ${ofType.length}`),
      h('button', { class: 'linkbtn', onclick: () => setDevice({ filters: noFilters() }) }, names.length > 1 ? 'Quitar los filtros' : 'Quitar el filtro'),
      views().some((v) => sameView(v, curView())) ? null : h('button', { class: 'linkbtn', onclick: () => saveView(curView(), suggestName()) }, 'Guardar vista')) : null,
    D.filters.bg?.startsWith('no:') && visibleWorks().length ? h('button', { class: 'strip', onclick: () => downloadPhase(D.filters.bg.slice(3), { lack: true, ids: visibleWorks().map((w) => w.id) }) }, icon('download'), `Descargar ${phaseName(D.filters.bg.slice(3)).toLowerCase()} de los que ves`, h('small', {}, 'Para quitarles el fondo')) : null,
    D.filters.prod === '-' && bare ? h('button', { class: 'strip', onclick: () => bulkProducts({ typeId: D.typeTab }) }, icon('grid'), 'Crear un producto en varias obras', h('small', {}, 'Todas de una vez')) : null,
    scanCount() ? h('button', { class: 'strip', onclick: resumeScans }, icon('images'), 'Escaneos por pasar a ficha', h('small', {}, scanCount() === 1 ? '1 imagen · Seguir' : `${scanCount()} imágenes · Seguir`)) : null,
    lackN ? h('button', { class: 'strip', onclick: openGaps }, icon('edit'), 'Completar lo que falta', h('small', {}, `${lackN} ${lackN === 1 ? 'dato' : 'datos'}`)) : null,
    inboxN ? h('button', { class: 'strip', onclick: openInbox }, icon('inbox'), 'Por ordenar', h('small', {}, inboxN === 1 ? '1 captura' : `${inboxN} capturas`)) : null,
    reviewN || onlyReview ? h('button', { class: 'strip warn', onclick: () => { onlyReview = !onlyReview; rerender(); } }, icon('flag'),
      onlyReview ? 'Viendo solo lo marcado «revisar»' : 'Revisar', h('small', {}, onlyReview ? 'Ver todo' : String(reviewN))) : null,
    exportDue() ? h('div', { class: 'strip soft' }, icon('shield'), h('span', {}, 'Toca hacer la copia completa fuera de Google'),
      h('button', { class: 'linkbtn', onclick: exportSheet }, 'Hacerla'), h('button', { class: 'linkbtn', onclick: () => { snoozeExport(7); rerender(); } }, 'Más tarde')) : null,
    results].filter(Boolean));
  fill();
}

// ── Pestañas ───────────────────────────────────────────────
// En el móvil no caben todas: se ven las cuatro primeras y el resto pasa a «Más». En una tableta de pie, las ocho primeras.
const TAB_ICONS = { hoy: 'check', ads: 'msg', works: 'grid', stock: 'box', tiendas: 'store', cal: 'calendar', listas: 'list', samples: 'shirt', sup: 'truck', nums: 'table', eco: 'euro', web: 'image', set: 'gear', more: 'more' };
const narrow = matchMedia('(max-width: 639px)'), medium = matchMedia('(max-width: 899px)');
const visibleTabs = () => [...tabOrder().filter(tabOn), 'set'];
const foldedTabs = () => { const v = visibleTabs(); const n = narrow.matches ? 4 : medium.matches ? 8 : 99; return v.length > n + 1 ? v.slice(n) : []; };
const tabAlerts = () => ({ stock: tabOn('stock') ? stockAlerts() : 0, tiendas: tabOn('tiendas') ? st.outletsAlert() : 0, cal: tabOn('cal') ? calAlert() : 0, ads: tabOn('ads') ? adsCount() : 0 });
function drawTabs() {
  const fold = foldedTabs(), alerts = tabAlerts();
  document.querySelectorAll('.tab').forEach((b) => {
    const t = b.dataset.tab, more = t === 'more';
    b.hidden = more ? !fold.length : !tabOn(t) || fold.includes(t);
    b.classList.toggle('on', more ? fold.includes(tab) : t === tab);
    const c = b.querySelector('.count');
    if (c) { const n = more ? fold.reduce((a, x) => a + (alerts[x] || 0), 0) : alerts[t] || 0; c.hidden = !n; c.textContent = String(n); }
  });
}
function moreTabs() {
  const s = openSheet('Más', () => h('div', { class: 'moretabs' }, foldedTabs().map((t) => h('button', { class: t === tab ? 'on' : '', 'data-more': t, onclick: () => { s.close(); setTab(t); } }, icon(TAB_ICONS[t]), TABS[t], tabAlerts()[t] ? badge(String(tabAlerts()[t]), 'warn') : null))));
}
[narrow, medium].forEach((m) => m.addEventListener('change', () => drawTabs()));

function render() {
  const main = $('#main');
  $('#title').textContent = TABS[tab];
  drawTabs();
  $('#fabAdd').hidden = $('#fabCam').hidden = tab !== 'works';
  refill = null;
  if (tab === 'hoy') renderHoy(main);
  else if (tab === 'works') renderWorks(main);
  else if (tab === 'ads') renderAds(main);
  else if (tab === 'stock') renderStock(main);
  else if (tab === 'tiendas') renderOutlets(main);
  else if (tab === 'cal') renderCalendar(main);
  else if (tab === 'listas') renderListas(main);
  else if (tab === 'samples') renderSamples(main);
  else if (tab === 'sup') renderSuppliers(main);
  else if (tab === 'nums') renderNumbers(main);
  else if (tab === 'eco') renderEconomy(main);
  else if (tab === 'web') renderWeb(main);
  else renderSettings(main);
  // La opción elegida, siempre a la vista aunque la fila de botones no quepa entera.
  main.querySelectorAll('.chips').forEach((c) => { const on = c.querySelector('.chip.on'); if (on && on.offsetLeft + on.offsetWidth > c.clientWidth) c.scrollLeft = on.offsetLeft - 60; });
}
function rerender() {
  // Las pestañas visibles se ponen al día siempre (aunque se esté tocando un interruptor de Ajustes).
  drawTabs();
  if (!tabOn(tab)) { setTab('works'); return; }
  const draw = () => { if (typingIn($('#main'))) { if (tab === 'works' && refill) refill(); } else render(); };
  // Al pasar de un campo a otro, se espera a que el segundo tenga el cursor para no quitárselo.
  if (isChanging()) setTimeout(draw, 30); else draw();
  refreshSite();
  sheets.filter((s) => s.live).forEach((s) => s.auto());
}
function setTab(t) {
  tab = tabOn(t) ? t : 'works';
  clearPick();
  closeAll();
  render();
  scrollTo(0, 0);
}

// ── Estado de sincronización ───────────────────────────────
let oldWarned = false;
let fixedT;             // los gastos fijos que tocan se apuntan al abrir, al sincronizar y al cambiar de día
async function updateApp(reload) {
  try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch {}
  if (reload) { await st.flush(); setTimeout(() => location.reload(), 600); }
}
function renderPill() {
  const p = $('#syncPill');
  const map = {
    nocfg: ['Sin configurar', 'warn'], auth: ['Conectar', 'warn'], offline: ['Sin conexión', ''],
    syncing: ['Sincronizando', 'busy'], ok: [st.meta.dirty ? 'Pendiente' : 'Al día', 'ok'], error: ['Error', 'bad'], idle: ['…', ''],
    old: ['Actualiza la app', 'warn'],
  };
  if (g.sync.status === 'old' && !oldWarned) {
    oldWarned = true;
    updateApp(false);
    toast(`El otro aparato ya usa la versión ${g.sync.newer}. Actualiza esta para seguir sincronizando (no se pierde nada).`, { action: 'Actualizar', ms: 12000, onAction: () => updateApp(true) });
  }
  const [txt, cls] = map[g.sync.status] || map.idle;
  p.textContent = txt;
  p.className = 'pill ' + cls;
  const a = document.activeElement;
  if (tab === 'set' && !($('#main').contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName))) renderSettings($('#main'));
}

let syncTimer;
function scheduleSync(ms = 2500) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => g.syncNow(), ms);
}

// El permiso de Google dura una hora. Al caducar, se renueva solo (la app va a Google y vuelve en un momento).
// Con la app abierta solo se hace si no estáis tocando nada: ni escribiendo ni con una hoja abierta.
let lastTouch = Date.now();
function maybeSilentLogin({ whileOpen = false } = {}) {
  if (!g.configured() || g.token() || !g.everConnected() || !navigator.onLine) return false;
  if (localStorage.getItem('auto_reconnect') === '0') return false;
  if (siteOpen() || sheets.some((s) => !s.side)) return false;
  if (Date.now() - (+localStorage.getItem('last_silent') || 0) < 10 * 60000) return false;
  if (whileOpen) {
    if (Date.now() - lastTouch < 45e3 || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) return false;
    // Si la última vez Google pidió que tocarais «Conectar», no se insiste con la app abierta.
    if (Date.now() - (+localStorage.getItem('silent_failed') || 0) < 6 * 3600e3) return false;
  }
  localStorage.setItem('last_silent', String(Date.now()));
  sessionStorage.setItem('return_tab', tab);
  if (currentWorkId()) sessionStorage.setItem('return_work', currentWorkId());
  st.flush().finally(() => g.login({ silent: true }));
  return true;
}

// ── Arranque ───────────────────────────────────────────────
function applyChrome() {
  const root = document.documentElement;
  if (D.theme === 'light' || D.theme === 'dark') root.dataset.theme = D.theme; else delete root.dataset.theme;
  const dark = D.theme === 'dark' || (D.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]').content = dark ? '#171614' : '#b4532a';
  document.body.style.zoom = String(+D.fontScale || 1);
  document.body.dataset.cards = D.cardSize || 'm';
  const order = tabOrder();
  document.querySelectorAll('.tab').forEach((b) => { b.style.order = b.dataset.tab === 'set' ? 98 : b.dataset.tab === 'more' ? 99 : order.indexOf(b.dataset.tab); });
  st.setActor(D.person && st.person(D.person) ? D.person : null);
}

// Accesos directos del icono de la app: …/?accion=nueva, …/?accion=ordenar y …/?accion=pregunta
function handleUrlActions() {
  const q = new URLSearchParams(location.search);
  const action = q.get('accion');
  if (!action) return;
  history.replaceState(null, '', location.pathname);
  if (action === 'nueva') setTimeout(() => quickAdd(), 300);
  if (action === 'ordenar') setTimeout(openInbox, 300);
  if (action === 'pregunta') setTimeout(askFromShortcut, 300);
}

Object.assign(nav, { render, rerender, setTab, openSettings, openWork, scheduleSync, applyChrome, viewWords });

async function start() {
  const res = g.handleRedirect();
  await st.load();
  await loadDevice();
  initScans();
  const back = sessionStorage.getItem('return_tab');
  const backWork = sessionStorage.getItem('return_work');
  sessionStorage.removeItem('return_tab');
  sessionStorage.removeItem('return_work');
  tab = D.startTab === 'hoy' && tabOn('hoy') ? 'hoy' : 'works';
  if (res && back && TABS[back] && tabOn(back)) tab = back;
  if (res?.ok) localStorage.removeItem('silent_failed');
  else if (res?.error && /required/.test(res.error)) localStorage.setItem('silent_failed', String(Date.now()));

  document.querySelectorAll('.tab').forEach((b) => { const t = b.dataset.tab; b.append(icon(TAB_ICONS[t]), TABS[t] || 'Más'); if (t === 'stock' || t === 'tiendas' || t === 'cal' || t === 'ads' || t === 'more') b.append(h('span', { class: 'count', hidden: true })); b.onclick = () => (t === 'more' ? moreTabs() : setTab(t)); });
  $('#fabAdd').append(icon('plus'));
  $('#fabAdd').onclick = () => quickAdd();
  $('#fabCam').append(icon('camera'));
  $('#fabCam').onclick = () => captureNow();
  $('#syncPill').onclick = () => {
    if (g.sync.status === 'nocfg') setTab('set');
    else if (g.sync.status === 'old') updateApp(true);
    else if (g.sync.status === 'auth') g.login();
    else g.syncNow();
  };

  applyChrome();
  startPick();
  initSearch();
  st.onChange(({ local }) => { rerender(); if (local) scheduleSync(); clearTimeout(fixedT); fixedT = setTimeout(st.runFixed, 1500); });
  st.runFixed();
  onDeviceChange(() => { applyChrome(); rerender(); scheduleSync(); });
  g.onStatus(renderPill);
  // Otra ventana ha cambiado de cuenta: esta deja de guardar y se vuelve a abrir con los datos nuevos.
  addEventListener('storage', (e) => { if (e.key === 'account_switch') { st.freeze(); location.reload(); } });
  g.hooks.synced = () => gc.later(400);
  gc.onState(() => { if (tab === 'cal' || tab === 'set') rerender(); });
  g.hooks.askOwner = askOwner;
  g.hooks.otherSilent = (mine, other) => toast(`Google ha entrado con ${other.email}, pero estos datos son de ${mine?.email || 'otra cuenta'}. No se ha mezclado nada: toca «Conectar».`, { ms: 12000 });
  const sw = JSON.parse(sessionStorage.getItem('account_switched') || 'null');
  sessionStorage.removeItem('account_switched');
  if (sw) toast(`Ahora ves los datos de ${sw.to}. Los de ${sw.from || 'la cuenta anterior'} están guardados aparte${sw.pending ? ', con sus cambios sin subir' : ''}.`, { ms: 12000 });
  render();
  renderPill();
  if (res && backWork) openWork(backWork);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

  if (res?.ok) toast('Conectado con Google');
  else if (res?.error && res.error !== 'state') {
    if (/required/.test(res.error)) toast('Toca «Conectar» para volver a sincronizar');
    else if (res.error !== 'access_denied') toast('No se pudo conectar: ' + res.error);
  }
  handleUrlActions();
  if (!res && maybeSilentLogin()) return;

  // Primera vez: conectar y decir quién usa este aparato (después de sincronizar, por si las personas ya están en Drive).
  if (!welcome()) g.syncNow().finally(() => whoCheck());

  addEventListener('online', () => g.syncNow());
  addEventListener('offline', () => g.syncNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') { st.flush(); return; }
    if (!maybeSilentLogin()) g.syncNow();
  });
  addEventListener('pagehide', () => { st.flush(); });
  // Con la app a la vista se comprueba cada minuto si el otro aparato ha cambiado algo (solo descarga si hay cambios).
  let lastAuto = Date.now();
  for (const ev of ['pointerdown', 'keydown', 'scroll']) addEventListener(ev, () => { lastTouch = Date.now(); }, { capture: true, passive: true });
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (!g.token() && maybeSilentLogin({ whileOpen: true })) return;
    if (Date.now() - lastAuto >= 60e3) { lastAuto = Date.now(); st.runFixed(); g.syncNow(); }
  }, 5000);

  // En el ordenador: soltar imágenes en la app las lleva a su diseño. Las que no se reconocen, en Diseños: una foto abre el alta rápida; varias (o escaneos TIFF), el modo ficha a ficha.
  const main = $('#main');
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  main.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); main.classList.add('drop-on'); } });
  main.addEventListener('dragleave', (e) => { if (!main.contains(e.relatedTarget)) main.classList.remove('drop-on'); });
  main.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    main.classList.remove('drop-on');
    // Las que llevan el código o el nombre de un diseño van solas a él; un ZIP se abre para mirar lo que trae.
    const all = [...e.dataTransfer.files], mine = all.filter((f) => /\.zip$/i.test(f.name) || (isImage(f.name) && sure(matchWork(f.name), f.name)));
    if (mine.length || (tab !== 'works' && all.some((f) => isImage(f.name)))) uploadPhase({ files: tab === 'works' ? mine : all });
    if (tab !== 'works') return;
    const files = all.filter((f) => !mine.includes(f));
    if (!files.length) return;
    const imgs = files.filter(isScanImage);
    // Varias imágenes (o algún TIFF): ficha a ficha. Una sola foto: el alta rápida de siempre.
    if (imgs.length > 1 || imgs.some((f) => /\.tiff?$/i.test(f.name) || f.type === 'image/tiff')) startScans(imgs);
    else if (imgs.length) quickAdd({ files: imgs });
    else { const photos = files.filter(looksLikePhoto); if (photos.length) quickAdd({ files: photos }); }
    if (files.some((f) => !isScanImage(f) && !looksLikePhoto(f))) toast('Los archivos que no son imágenes (SVG, PDF, STL…) se arrastran sobre la ficha de su obra.', { ms: 6000 });
  });
}

start();

// Pestaña Existencias: lo que hay y dónde está, los materiales y el historial, con sus copias, exportación y carga.
import * as st from './store.js';
import { restockDay, restockOf, startRestock, putRestock } from './plan.js';
import { MOVE_KINDS, MATERIAL_CATS, MATERIAL_UNITS } from './types.js';
import { thumbImg } from './files.js';
import { openSale, openExpense } from './economy.js';
import { supplierLink, webUrl } from './suppliers.js';
import { openWords } from './lists.js';
import { listBackupFolder, readJSONFile, unwrap } from './backup.js';
import * as g from './google.js';
import { h, icon, badge, field, inp, numInput, num, toggle, select, toast, openSheet, confirmSheet, chips, suggestInput, pickFile, download, copyText, fmtDateTime, nav } from './ui.js';

const plural = (n, a, b) => `${st.fmtNum(n)} ${n === 1 ? a : b}`;
const qn = (n) => String(Math.round((+n || 0) * 1000) / 1000).replace('.', ',');
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + qn(Math.abs(n));
const day = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: String(d).slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' }) : 'sin fecha');
const kindName = (k) => MOVE_KINDS.find((x) => x[0] === k)?.[1] || k || 'Movimiento';
const unitName = (u) => MATERIAL_UNITS.find((x) => x[0] === u)?.[1] || u || '';
const DIR = { inicial: 1, entrada: 1, devolucion: 1, regalo: -1, rotura: -1, uso: -1 };
const placeName = (p) => p || 'Sin sitio puesto';
const isMat = (id) => !!st.getMaterial(id);
const itemName = (id) => { const v = st.getVariant(id), w = v && st.getWork(v.workId); return v ? [v.code, w ? st.workTitle(w) : '', v.label || (w && st.variantsOf(w.id).length > 1 ? v.supportName : '')].filter(Boolean).join(' · ') : st.getMaterial(id)?.name || ''; };
const units = (id, n) => (isMat(id) ? `${qn(n)} ${unitName(st.getMaterial(id).unit)}` : `${qn(n)} ud.`);
const live = (m) => (m.matId ? !!st.getMaterial(m.matId) : !!st.getWork(st.getVariant(m.variantId)?.workId) && !st.getWork(st.getVariant(m.variantId).workId).trashed);
const readNum = (i) => { const n = num(i.value.trim()); return n === null || isNaN(n) ? null : n; };
const placeInput = (value, onChange, props = {}) => suggestInput(value, st.allPlaces(), onChange, { placeholder: 'Casa, taller, feria…', ...props });

// Lo que se cuenta: variantes con cantidad de obras que siguen en marcha.
const countedList = () => st.works().flatMap((w) => st.variantsOf(w.id)).filter(st.counted);
export const materialsLow = () => st.allMaterials().filter(st.matLow);
export const lowVariants = () => countedList().filter((v) => st.isLow(v) && !st.getWork(v.workId).dest && !['Pausada', 'Retirada'].includes(v.state));
export const stockAlerts = () => lowVariants().length + materialsLow().length;

let view = 'obras', only = '', place = '', query = '', kind = '', shown = 60;

// ── Un movimiento ──────────────────────────────────────────
// Nuevo (sin id) o ya apuntado. preset: { kind }
export function openMove({ id = null, item = null, kind: k0 = 'entrada', onDone } = {}) {
  const m = id ? st.getMove(id) : null;
  if (id && !m) return;
  const target = m ? m.variantId || m.matId : item;
  const home = st.homeOf(target);
  const o = m ? { kind: m.kind, n: Math.abs(m.n), dir: m.n < 0 ? -1 : 1, place: m.place || home, to: m.to || home, date: m.date, note: m.note || '' }
    : { kind: k0, n: k0 === 'recuento' ? null : 1, dir: DIR[k0] || 1, place: k0 === 'entrada' || k0 === 'recuento' ? home : (st.placesOf(target).find((p) => p.n > 0)?.place ?? home), to: '', date: st.ymd(), note: '' };
  const counting = () => o.kind === 'recuento' && !m;
  const s = openSheet(m ? 'Movimiento' : 'Apuntar un movimiento', () => {
    const n = numInput(o.n === null ? '' : qn(o.n));
    n.addEventListener('input', () => { o.n = readNum(n); });
    const date = inp({ type: 'date', value: o.date });
    date.addEventListener('change', () => { o.date = date.value || o.date; });
    const note = inp({ value: o.note, placeholder: o.kind === 'regalo' ? 'A quién' : 'Opcional' });
    note.addEventListener('input', () => { o.note = note.value; });
    const here = st.placesOf(target).filter((p) => p.n);
    const kinds = MOVE_KINDS.filter((x) => x[0] !== 'venta' && (x[0] !== 'inicial' || m?.kind === 'inicial'));
    return [
      h('p', { style: 'margin-top:0' }, h('b', {}, itemName(target)), h('span', { class: 'muted' }, ` · ahora hay ${units(target, st.totalOf(target))}`)),
      field('Qué ha pasado', chips(kinds, o.kind, (k) => { o.kind = k; o.dir = DIR[k] || o.dir; s.refresh(); }, { allowNone: false })),
      (o.kind === 'recuento' ? !!m : !(o.kind in DIR) && o.kind !== 'traslado') ? field('Entran o salen', chips([[1, 'Entran'], [-1, 'Salen']], o.dir, (d) => { o.dir = d; }, { allowNone: false })) : null,
      h('div', { class: 'grid2' },
        field(counting() ? 'Cuántas hay de verdad' : 'Cantidad', h('div', { class: 'inline' }, n, h('span', { class: 'unit' }, isMat(target) ? unitName(st.getMaterial(target).unit) : 'ud.')), counting() ? 'Se apunta la diferencia' : null),
        field('Fecha', date)),
      field(o.kind === 'traslado' ? 'De dónde' : 'Dónde', placeInput(o.place, (p) => { o.place = p; }), here.length ? 'Ahora: ' + here.map((p) => `${placeName(p.place)} ${qn(p.n)}`).join(', ') : null),
      o.kind === 'traslado' ? field('Adónde', placeInput(o.to, (p) => { o.to = p; }, { placeholder: 'Feria, tienda en depósito…' })) : null,
      field('Nota', note),
      h('button', { class: 'btn block primary', onclick: () => {
        if (o.n === null || o.n < 0 || (!o.n && !counting())) return toast('Escribe la cantidad');
        const at = o.place.trim() === home ? '' : o.place.trim(), to = o.to.trim() === home ? '' : o.to.trim();
        if (o.kind === 'traslado' && at === to) return toast('Elige dos sitios distintos');
        if (!home && !isMat(target) && at && !m && o.kind !== 'traslado') { st.updateVariant(target, { location: o.place.trim() }); }
        const rec = { kind: o.kind, n: o.kind === 'traslado' ? o.n : o.n * o.dir, place: at, to: o.kind === 'traslado' ? to : '', date: o.date, note: o.note.trim() };
        if (m) st.updateMove(id, rec);
        else if (counting()) st.setCount(target, o.n, { place: o.place.trim(), note: rec.note, date: o.date });
        else st.addMove({ [isMat(target) ? 'matId' : 'variantId']: target, ...rec });
        s.close();
        toast(`Ahora hay ${units(target, Math.max(0, st.totalOf(target)))}`);
        onDone?.();
      } }, m ? 'Guardar' : 'Apuntar'),
      m ? h('button', { class: 'btn block danger', onclick: () => { const c = st.deleteMove(id); s.close(); toast('Movimiento eliminado', { action: 'Deshacer', onAction: () => { st.restoreMove(c); onDone?.(); } }); onDone?.(); } }, icon('trash'), 'Eliminar') : null,
      m?.by && st.person(m.by) ? h('p', { class: 'hint' }, `Lo apuntó ${st.person(m.by).name}.`) : null,
    ];
  });
}
function moveRow(m, { withItem = false, onDone } = {}) {
  const id = m.variantId || m.matId;
  const home = st.homeOf(id), at = placeName(m.place || home);
  return h('button', { class: 'row srow', onclick: () => (m.saleId ? openSale(m.saleId, onDone) : openMove({ id: m.id, onDone })) },
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, withItem ? itemName(id) : kindName(m.kind)),
      h('div', { class: 'row-sub' }, [day(m.date), withItem ? kindName(m.kind) : '', m.combo ? st.comboLabel(st.getVariant(m.variantId), m.combo) : '', m.kind === 'traslado' ? `de ${at} a ${placeName(m.to || home)}` : at !== placeName('') ? at : '', m.note].filter(Boolean).join(' · '))),
    h('div', { class: 'row-qty' }, h('span', { class: 'mv ' + (m.kind === 'traslado' ? '' : m.n < 0 ? 'out' : 'in') }, m.kind === 'traslado' ? qn(m.n) : signed(m.n))));
}
const history = (id, onDone, max = 30) => {
  const l = st.movesOf(id);
  return [h('h3', {}, 'Historial', h('small', { class: 'muted', style: 'font-weight:400;margin-left:6px' }, 'toca uno para corregirlo')),
    l.length ? h('div', { class: 'list' }, l.slice(0, max).map((m) => moveRow(m, { onDone }))) : h('p', { class: 'muted' }, 'Sin movimientos todavía.'),
    l.length > max ? h('p', { class: 'hint' }, `Y ${l.length - max} más antiguos: están en Existencias › Historial.`) : null,
    st.totalOf(id) < 0 ? h('p', { class: 'note-box' }, 'Han salido más unidades de las que entraron. Haz un recuento para cuadrarlo.') : null];
};

// ── Existencias de una variante ────────────────────────────
function holdForm(vid, onDone) {
  const o = { n: 1, who: '', until: '', note: '', place: '' };
  const s = openSheet('Reservar', () => {
    const v = st.getVariant(vid);
    const n = inp({ type: 'text', inputmode: 'numeric', value: o.n }); n.addEventListener('input', () => { o.n = Math.round(readNum(n) || 0); });
    const who = inp({ value: o.who, placeholder: 'Nombre o contacto' }); who.addEventListener('input', () => { o.who = who.value; });
    const until = inp({ type: 'date', value: o.until }); until.addEventListener('change', () => { o.until = until.value; });
    const note = inp({ value: o.note, placeholder: 'Señal pagada, para recoger en la feria…' }); note.addEventListener('input', () => { o.note = note.value; });
    const pl = st.placesOf(vid).filter((p) => p.n > 0);
    return [
      h('p', { class: 'muted', style: 'margin-top:0' }, `${itemName(vid)}. Libres: ${qn(st.freeOf(v))}.`),
      h('div', { class: 'grid2' }, field('Cuántas', n), field('Hasta cuándo', until)),
      field('Para quién', who),
      pl.length > 1 ? field('De dónde', select(pl.map((p) => [p.place, `${placeName(p.place)} (${qn(p.n)})`]), o.place, { onchange: (e) => { o.place = e.target.value; } })) : null,
      field('Nota', note),
      h('p', { class: 'hint' }, 'Lo reservado sigue contando como vuestro, pero no se ofrece en la web.'),
      h('button', { class: 'btn block primary', onclick: () => {
        if (!(o.n > 0)) return toast('Escribe cuántas');
        if (o.n > st.freeOf(v)) return toast(`Solo quedan ${qn(st.freeOf(v))} libres`);
        st.putHolds(vid, [...(v.holds || []), { id: st.uid(), ...o, who: o.who.trim(), note: o.note.trim(), at: st.ymd() }]);
        s.close(); onDone?.();
      } }, 'Reservar'),
    ];
  });
}
// Cuándo reponer, por lo que se vende, y cuándo llega lo que ya está pedido o haciéndose.
function restockNote(v, again) {
  const on = restockOf(v), r = restockDay(v);
  if (on) { const i = inp({ type: 'date', value: on.eta }); i.addEventListener('change', () => { if (i.value) putRestock(v.id, { ...on, eta: i.value }); }); return h('div', { class: 'note-box soft' }, field('En marcha. Se espera para el', i), h('button', { class: 'linkbtn', onclick: () => { putRestock(v.id, null); again(); } }, 'Ya no')); }
  if (!r) return !on && st.isLow(v) ? h('button', { class: 'btn small', style: 'margin-bottom:12px', onclick: () => { startRestock(v.id); again(); } }, 'Ya lo estamos reponiendo') : null;
  return h('div', { class: 'note-box soft' }, `Se ${r.month === 1 ? 'vende una' : `venden unas ${r.month}`} al mes. ${r.date <= st.ymd() ? 'Toca reponer ya' : `Conviene reponer hacia el ${day(r.date)}`}${r.lead ? `, porque tarda ${r.lead} ${r.lead === 1 ? 'día' : 'días'}` : ''}. `, h('button', { class: 'linkbtn', onclick: () => { startRestock(v.id); again(); } }, 'Ya está en marcha'));
}
export function openStock(vid, onClose) {
  const again = () => s.refresh();
  const s = openSheet('', (sh) => {
    const v = st.getVariant(vid), w = v && st.getWork(v.workId);
    if (!v || !w) { setTimeout(() => s.close(), 0); return []; }
    sh.title.replaceChildren(h('span', { class: 'codechip' }, v.code), ' ', st.workTitle(w));
    if (v.onDemand) return [h('p', { class: 'muted' }, 'Este producto es bajo demanda: se produce al venderse y no lleva existencias.')];
    const places = st.placesOf(vid), held = st.heldOf(v), low = st.isLow(v);
    const lowI = numInput(v.lowAt ?? '', { placeholder: v.method === 'unica' ? 'no avisa' : `${st.S.settings.lowStock ?? 2} (lo normal)` });
    lowI.addEventListener('change', () => { const n = readNum(lowI); st.updateVariant(vid, { lowAt: n }); again(); });
    const act = (label, kind) => h('button', { class: 'btn small', onclick: () => openMove({ item: vid, kind, onDone: again }) }, label);
    return [
      h('div', { class: 'estats' },
        h('div', { class: 'estat' }, h('span', {}, 'Hay'), h('b', {}, st.counted(v) ? qn(v.qty) : '—'), h('small', {}, st.counted(v) ? low ? 'quedan pocas' : v.supportName : 'sin contar')),
        h('div', { class: 'estat' }, h('span', {}, 'Libres'), h('b', {}, st.counted(v) ? qn(st.freeOf(v)) : '—'), h('small', {}, held ? `${qn(held)} reservada${held === 1 ? '' : 's'}` : 'ninguna reservada')),
        h('div', { class: 'estat' }, h('span', {}, 'En la web'), h('b', {}, st.counted(v) ? qn(st.webQty(v)) : '—'), h('small', {}, v.shop?.on ? 'se ofrecen' : 'no está en la web'))),
      h('div', { class: 'btn-row', style: 'margin:12px 0' },
        h('button', { class: 'btn small primary', disabled: !(+v.qty > 0), onclick: () => { const x = st.sellOne(vid); if (x) { again(); toast('Venta apuntada', { action: 'Ver la venta', onAction: () => openSale(x.id, again) }); } } }, icon('euro'), 'Vendida una'),
        act('Entran', 'entrada'), act('Salen', 'regalo'), act('Cambiar de sitio', 'traslado'), act('Recuento', 'recuento')),
      restockNote(v, again),
      h('h3', {}, 'Dónde están'),
      places.map((p) => h('div', { class: 'eline' }, h('div', {}, h('span', {}, placeName(p.place), h('small', {}, [p.home ? ' · sitio habitual' : '', st.placeCfg(p.place).away ? ' · no se ofrece en la web' : ''].join(''))), h('b', {}, units(vid, p.n))))),
      h('div', { class: 'grid2', style: 'margin-top:12px' },
        field('Sitio habitual', placeInput(v.location, (x) => { st.updateVariant(vid, { location: x }); again(); })),
        field('Avisar cuando queden', lowI)),
      h('h3', {}, 'Reservadas'),
      (v.holds || []).map((x) => h('div', { class: 'frow' },
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${qn(x.n)} para ${x.who || 'alguien'}`), h('div', { class: 'row-sub' }, [x.until ? (x.until < st.ymd() ? 'venció el ' : 'hasta el ') + day(x.until) : '', x.place, x.note].filter(Boolean).join(' · ') || (x.at ? `desde el ${day(x.at)}` : ''))),
        x.until && x.until < st.ymd() ? badge('Vencida', 'warn') : null,
        h('button', { class: 'btn small', onclick: () => {
          const y = st.addSale({ variantId: vid, units: x.n, notes: [x.who && 'Para ' + x.who, x.note].filter(Boolean).join('. '), ...(x.place ? { place: x.place === st.homeOf(vid) ? '' : x.place } : {}) });
          st.putHolds(vid, st.getVariant(vid).holds.filter((z) => z.id !== x.id)); again(); openSale(y.id, again);
        } }, 'Vendida'),
        h('button', { class: 'icon-btn', 'aria-label': 'Quitar la reserva', onclick: () => { const prev = v.holds; st.putHolds(vid, prev.filter((z) => z.id !== x.id)); again(); toast('Reserva quitada', { action: 'Deshacer', onAction: () => { st.putHolds(vid, prev); again(); } }); } }, icon('x')))),
      h('button', { class: 'btn small', disabled: !(st.freeOf(v) > 0), onclick: () => holdForm(vid, again) }, icon('plus'), 'Reservar'),
      history(vid, again),
      h('button', { class: 'btn block', onclick: () => { s.close(); nav.openWork(v.workId); } }, 'Abrir la obra'),
    ];
  }, { live: true, sig: () => JSON.stringify([st.getVariant(vid), st.movesOf(vid), st.S.settings.placeCfg, st.S.settings.lowStock]), onClose: () => onClose?.() });
  return s;
}

// ── Obras que tenéis y no están contadas ───────────────────
function addOriginals() {
  const sup = (w) => (st.getType(w.type)?.supports || []).find((x) => x.original && !x.hidden);
  const list = st.works().filter((w) => sup(w) && !w.dest && !st.variantsOf(w.id).length).sort((a, b) => String(a.code).localeCompare(String(b.code), 'es', { numeric: true }));
  const on = new Set();
  let where = '';
  const label = () => `Añadir ${plural(on.size, 'original', 'originales')}`;
  const go = h('button', { class: 'btn block primary', style: 'position:sticky;bottom:0', onclick: () => {
    if (!on.size) return;
    const made = [...on].map((id) => { const v = st.createProduct(id, sup(st.getWork(id)).code); st.updateVariant(v.id, { qty: 1, onDemand: false, location: where }); return v.id; });
    s.close();
    toast(`${plural(made.length, 'original añadido', 'originales añadidos')}`, { ms: 8000, action: 'Deshacer', onAction: () => made.forEach((v) => st.deleteVariant(v)) });
  } });
  const s = openSheet('Obras sin contar', () => (go.hidden = !on.size, go.textContent = label(), [
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Estas obras no tienen ningún producto, así que no salen en las existencias. Marca aquellas de las que tengáis el original o la pieza: se crea el producto con 1 unidad.'),
    field('Dónde están', placeInput(where, (x) => { where = x; })),
    h('div', { class: 'btn-row' }, h('button', { class: 'btn small', onclick: () => { if (on.size === list.length) on.clear(); else list.forEach((w) => on.add(w.id)); s.refresh(); } }, on.size === list.length ? 'Quitar todas' : 'Marcar todas')),
    h('div', { class: 'list' }, list.map((w) => h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: on.has(w.id), onchange: (e) => { if (e.target.checked) on.add(w.id); else on.delete(w.id); go.hidden = !on.size; go.textContent = label(); }, style: 'width:22px;height:22px;flex:none;accent-color:var(--accent)' }),
      h('span', { class: 'ficon' }, h('span', { class: 'ph' }, icon('image')), st.coverOf(w) ? thumbImg(st.coverOf(w)) : null),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${w.code || ''} · ${st.workTitle(w)}`), h('div', { class: 'row-sub' }, [sup(w).name, st.isPersonal(w) ? 'personal' : ''].filter(Boolean).join(' · ')))))),
    go,
  ]));
}

// ── Lugares ────────────────────────────────────────────────
export function placesSheet() {
  const s = openSheet('Lugares', () => {
    const all = countedList(), rows = st.allPlaces();
    return [
      h('p', { class: 'muted', style: 'margin-top:0' }, 'Apaga «Se ofrece en la web» en los sitios donde las piezas no están disponibles para un pedido: una tienda en depósito, una feria…'),
      rows.map((p) => { const n = st.sumBy(all, (v) => st.placesOf(v.id).find((x) => x.place === p)?.n || 0), money = st.sumBy(all, (v) => (st.placesOf(v.id).find((x) => x.place === p)?.n || 0) * (st.unitValue(v, st.priceGross) || 0));
        return toggle(p, !st.placeCfg(p).away, `${plural(n, 'pieza', 'piezas')}${money ? ', ' + st.fmtMoney(money) : ''} · se ofrece en la web`, (on) => { st.putPlace(p, { away: !on }); }); }),
      !rows.length ? h('p', { class: 'muted' }, 'Todavía no hay ninguno. Salen solos al escribir dónde está cada pieza.') : null,
      h('div', { class: 'btn-row', style: 'margin-top:14px' }, h('button', { class: 'btn small', onclick: () => openWords('location') }, icon('edit'), 'Añadir, cambiar nombres o quitar')),
    ];
  }, { live: true, onClose: () => nav.rerender() });
}

// ── Materiales ─────────────────────────────────────────────
function boughtForm(id, onDone) {
  const m = st.getMaterial(id), last = +m.price > 0;
  const o = { n: null, cost: null, date: st.ymd(), supplier: m.supplier || '', paidBy: st.me() || '', spend: true, place: m.place || '' };
  const s = openSheet('Comprado', () => {
    const n = numInput(o.n ?? ''), cost = numInput(o.cost ?? '', { placeholder: 'Con IVA' });
    n.addEventListener('input', () => { o.n = readNum(n); if (last && o.n && !cost.dataset.own) { o.cost = st.round(o.n * m.price); cost.value = qn(o.cost); } });
    cost.addEventListener('input', () => { cost.dataset.own = '1'; o.cost = readNum(cost); });
    const date = inp({ type: 'date', value: o.date }); date.addEventListener('change', () => { o.date = date.value || o.date; });
    return [
      h('p', { style: 'margin-top:0' }, h('b', {}, m.name || 'Material'), h('span', { class: 'muted' }, ` · quedan ${units(id, st.matQty(m))}`)),
      h('div', { class: 'grid2' }, field('Cuánto', h('div', { class: 'inline' }, n, h('span', { class: 'unit' }, unitName(m.unit)))), field('Lo que ha costado', h('div', { class: 'inline' }, cost, h('span', { class: 'unit' }, '€')))),
      h('div', { class: 'grid2' }, field('Fecha', date), field('Proveedor', suggestInput(o.supplier, st.allSuppliers().map((x) => x.name).filter(Boolean), (x) => { o.supplier = x; }))),
      toggle('Apuntar también el gasto', o.spend, 'Pasa a Economía. Quítalo si ya lo habéis apuntado allí', (on) => { o.spend = on; s.refresh(); }),
      o.spend && st.people().length > 1 ? field('Quién lo ha pagado', chips(st.payers(), o.paidBy, (p) => { o.paidBy = p; })) : null,
      h('button', { class: 'btn block primary', style: 'margin-top:12px', onclick: () => {
        if (!(o.n > 0)) return toast('Escribe cuánto');
        st.addMove({ matId: id, kind: 'entrada', n: o.n, date: o.date, note: o.supplier });
        if (o.cost > 0) st.materialsDb.update(id, { price: Math.round((o.cost / o.n) * 10000) / 10000, ...(m.supplier ? {} : { supplier: o.supplier }) });
        let x = null;
        if (o.spend) x = st.addExpense({ date: o.date, concept: `${m.name} (${units(id, o.n)})`, cat: m.cat === 'embalaje' ? 'envios' : 'material', supplier: o.supplier, amount: o.cost, paidBy: o.paidBy });
        s.close(); onDone?.();
        toast(x ? 'Entrada y gasto apuntados' : 'Entrada apuntada', x ? { action: 'Ver el gasto', onAction: () => openExpense(x.id, onDone) } : {});
      } }, 'Apuntar'),
    ];
  });
}
export function openMaterial(id, onClose) {
  let self = false;
  const upd = (patch) => { self = true; st.materialsDb.update(id, patch); self = false; };
  const again = () => s.refresh();
  const s = openSheet('Material', () => {
    const m = st.getMaterial(id);
    if (!m) { setTimeout(() => s.close(), 0); return []; }
    const text = (key, props = {}) => { const i = inp({ value: m[key] || '', ...props }); i.addEventListener('change', () => upd({ [key]: i.value.trim() })); return i; };
    const number = (key, props) => { const i = numInput(m[key] === null || m[key] === undefined ? '' : qn(m[key]), props); i.addEventListener('change', () => { upd({ [key]: readNum(i) }); again(); }); return i; };
    const notes = h('textarea', { class: 'inp' }, m.notes || ''); notes.addEventListener('change', () => upd({ notes: notes.value.trim() }));
    const url = webUrl(m.url);
    return [
      field('Nombre', text('name', { placeholder: 'Gres blanco, plomo en H de 6 mm, cajas 20×20…' })),
      h('div', { class: 'estats' },
        h('div', { class: 'estat' }, h('span', {}, 'Queda'), h('b', {}, qn(st.matQty(m))), h('small', {}, unitName(m.unit))),
        h('div', { class: 'estat' }, h('span', {}, 'Vale'), h('b', {}, +m.price > 0 ? st.fmtMoney(st.matQty(m) * m.price) : '—'), h('small', {}, +m.price > 0 ? `${qn(m.price)} € por ${unitName(m.unit).replace(/s$/, '')}` : 'sin precio'))),
      st.matLow(m) ? h('p', { class: 'note-box' }, 'Toca comprar.') : null,
      h('div', { class: 'btn-row', style: 'margin:12px 0' },
        h('button', { class: 'btn small primary', onclick: () => boughtForm(id, again) }, icon('plus'), 'Comprado'),
        h('button', { class: 'btn small', onclick: () => openMove({ item: id, kind: 'uso', onDone: again }) }, 'Gastado'),
        h('button', { class: 'btn small', onclick: () => openMove({ item: id, kind: 'recuento', onDone: again }) }, 'Queda esto')),
      h('div', { class: 'grid2' }, field('Se mide en', select(MATERIAL_UNITS, m.unit, { onchange: (e) => { upd({ unit: e.target.value }); again(); } })), field('Avisar cuando quede', number('min', { placeholder: 'Solo al acabarse' }), 'Esa cantidad o menos')),
      field('Clase', chips(MATERIAL_CATS, m.cat, (c) => upd({ cat: c }))),
      h('div', { class: 'grid2' }, field('Dónde se guarda', placeInput(m.place, (x) => upd({ place: x }))), field('Precio por unidad', number('price'), 'Se pone solo al apuntar una compra')),
      field('Proveedor', suggestInput(m.supplier, st.allSuppliers().map((x) => x.name).filter(Boolean), (x) => { upd({ supplier: x }); again(); })),
      supplierLink(m.supplier),
      field('Enlace para volver a comprarlo', text('url', { type: 'url' })),
      url ? h('p', {}, h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Abrir el enlace')) : null,
      field('Notas', notes),
      history(id, again),
      h('button', { class: 'btn block danger', onclick: () => { const c = st.deleteMaterial(id); s.close(); toast('Material eliminado', { action: 'Deshacer', onAction: () => { st.restoreMaterial(c); onClose?.(); } }); } }, icon('trash'), 'Eliminar'),
    ];
  }, { live: true, sig: () => JSON.stringify([st.getMaterial(id), st.movesOf(id)]), onClose: () => {
    const m = st.getMaterial(id);
    if (m && !m.name && !m.cat && !m.notes && !st.movesOf(id).length) st.deleteMaterial(id);
    onClose?.();
  } });
  const auto = s.auto; s.auto = () => (self ? s.seen() : auto());
}

// ── CSV ────────────────────────────────────────────────────
const cq = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const csv = (head, rows) => '\ufeff' + [head, ...rows].map((r) => r.map((x) => (typeof x === 'number' ? qn(x) : cq(x))).join(';')).join('\r\n');
const MOVE_HEAD = ['Id', 'Fecha', 'Qué ha pasado', 'Código', 'Producto', 'Unidades', 'Lugar', 'Al lugar', 'Nota', 'Lo apuntó'];
export const movesCsv = () => csv(MOVE_HEAD, st.allMoves().filter(live).map((m) => { const id = m.variantId || m.matId, home = st.homeOf(id); return [m.id, m.date, kindName(m.kind), st.getVariant(id)?.code || '', m.matId ? st.getMaterial(id).name : st.workTitle(st.getWork(st.getVariant(id).workId)), +m.n, m.place || home, m.kind === 'traslado' ? m.to || home : '', m.note || '', st.person(m.by)?.name || '']; }));
export const stockCsv = () => csv(['Id', 'Código', 'Producto', 'Versión', 'Lugar', 'Unidades', 'Reservadas', 'Precio con IVA', 'Valor', 'Coste de material', 'Recuento'], [
  ...countedList().flatMap((v) => st.placesOf(v.id).map((p, i) => { const pr = st.unitValue(v, st.priceGross); return [v.id, v.code, st.workTitle(st.getWork(v.workId)), [v.supportName, v.label].filter(Boolean).join(' · '), p.place, p.n, i ? '' : st.heldOf(v), pr ?? '', pr === null ? '' : st.round(pr * p.n), v.costMat === null || v.costMat === undefined ? '' : st.round(v.costMat * p.n), '']; })),
  ...st.allMaterials().flatMap((m) => st.placesOf(m.id).map((p) => [m.id, '', m.name, 'Material', p.place, p.n, '', '', '', +m.price > 0 ? st.round(m.price * p.n) : '', ''])),
]);
export const materialsCsv = () => csv(['Material', 'Clase', 'Queda', 'Unidad', 'Avisar en', 'Toca comprar', 'Lugar', 'Proveedor', 'Precio por unidad', 'Valor', 'Enlace', 'Notas'], st.allMaterials().map((m) => [m.name, MATERIAL_CATS.find((x) => x[0] === m.cat)?.[1] || '', st.matQty(m), unitName(m.unit), m.min ?? '', st.matLow(m) ? 'sí' : 'no', m.place, m.supplier, m.price ?? '', +m.price > 0 ? st.round(m.price * st.matQty(m)) : '', m.url, m.notes]));
const saveText = (name, text) => { download(`${name}-${st.ymd()}.csv`, text, 'text/csv;charset=utf-8'); toast('CSV guardado'); };

// Lee un CSV de cualquier hoja de cálculo: separado por «;», «,» o tabulador, en UTF-8 o en el formato antiguo de Excel.
export async function readCsvFile(file) {
  const buf = await file.arrayBuffer();
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1252').decode(buf); }
  text = text.replace(/^\ufeff/, '');
  const first = text.slice(0, (text.search(/[\r\n]/) + 1 || text.length + 1) - 1);
  const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell) q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); rows.push(row);
  const head = (rows.shift() || []).map((x) => st.norm(x));
  return { head, rows: rows.filter((r) => r.some((x) => x.trim())).map((r) => Object.fromEntries(head.map((k, i) => [k, (r[i] ?? '').trim()]))) };
}
const cellNum = (x) => { const t = String(x).replace(/\s/g, '').replace('−', '-'); const n = +(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return t === '' || isNaN(n) ? null : n; };
function cellDate(x) {
  let m = x.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) { const e = x.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); if (e) m = [0, e[3].length === 2 ? '20' + e[3] : e[3], e[2], e[1]]; }
  if (!m) return null;
  const d = new Date(+m[1], m[2] - 1, +m[3]);
  return d.getMonth() === m[2] - 1 && d.getDate() === +m[3] ? st.ymd(d) : null;
}
// Qué cambiaría un CSV, sin tocar nada todavía.
export function planCsv({ head, rows }) {
  const plan = { edits: [], news: [], counts: [], lines: [], bad: [], same: 0 };
  const vars = st.works().flatMap((w) => st.variantsOf(w.id)), mats = st.allMaterials();
  const find = (r) => {
    const v = st.getVariant(r.id) || (r.codigo && vars.find((x) => st.norm(x.code) === st.norm(r.codigo)));
    if (v) return v.onDemand ? null : v;
    return st.getMaterial(r.id) || (!r.codigo && mats.find((x) => st.norm(x.name) === st.norm(r.producto))) || null;
  };
  const at = (id, p) => (st.norm(p) === st.norm(st.homeOf(id)) ? '' : st.allPlaces().find((x) => st.norm(x) === st.norm(p)) || p);
  if (head.includes('recuento')) {
    rows.forEach((r, i) => {
      if (r.recuento === '') return;
      const x = find(r), n = cellNum(r.recuento);
      if (!x || n === null || n < 0) { plan.bad.push(`Fila ${i + 2}: ${!x ? `no encuentro «${r.codigo || r.producto}»` : `«${r.recuento}» no es una cantidad`}`); return; }
      const p = at(x.id, r.lugar) || st.homeOf(x.id), now = st.placesOf(x.id).find((y) => y.place === p)?.n || 0;
      if (now === n) { plan.same++; return; }
      plan.counts.push({ id: x.id, place: p, n });
      plan.lines.push(`${itemName(x.id)}, ${placeName(p)}: ${qn(now)} → ${qn(n)}`);
    });
    return plan;
  }
  if (!head.includes('unidades') || !head.includes('que ha pasado')) return null;
  rows.forEach((r, i) => {
    const bad = (t) => plan.bad.push(`Fila ${i + 2}: ${t}`);
    if ((r.id || '').startsWith('venta-')) { const s = st.getSale(r.id.slice(6)); if (s && cellNum(r.unidades) !== -s.stock) bad('las ventas se cambian en Economía'); else plan.same++; return; }
    const cur = st.getMove(r.id), x = cur ? { id: cur.variantId || cur.matId } : find({ ...r, id: '' });
    if (!x) return bad(`no encuentro «${r.codigo || r.producto}»`);
    const n = cellNum(r.unidades), date = r.fecha ? cellDate(r.fecha) : cur?.date || st.ymd();
    const k = MOVE_KINDS.find((y) => st.norm(y[1]) === st.norm(r['que ha pasado']) || y[0] === st.norm(r['que ha pasado']));
    if (!n) return bad(`falta la cantidad`);
    if (!date) return bad(`no entiendo la fecha «${r.fecha}»`);
    if (!k) return bad(`no conozco «${r['que ha pasado']}»`);
    if (k[0] === 'venta') return bad('las ventas se apuntan en Economía');
    const rec = { date, kind: k[0], n: k[0] === 'traslado' ? Math.abs(n) : DIR[k[0]] === -1 ? -Math.abs(n) : n, place: at(x.id, r.lugar), to: k[0] === 'traslado' ? at(x.id, r['al lugar']) : '', note: r.nota || '' };
    if (k[0] === 'traslado' && rec.place === rec.to) return bad('el cambio de sitio necesita dos lugares distintos');
    const say = `${kindName(rec.kind)}, ${rec.kind === 'traslado' ? qn(rec.n) : signed(rec.n)}, ${day(rec.date)}`;
    if (cur) {
      const patch = Object.fromEntries(Object.entries(rec).filter(([key, val]) => (cur[key] ?? '') !== val));
      if (!Object.keys(patch).length) { plan.same++; return; }
      plan.edits.push({ id: cur.id, patch }); plan.lines.push(`${itemName(x.id)}: cambia a ${say}`);
    } else {
      plan.news.push({ [isMat(x.id) ? 'matId' : 'variantId']: x.id, ...rec }); plan.lines.push(`${itemName(x.id)}: nuevo, ${say}`);
    }
  });
  return plan;
}
// Antes de cargar o recuperar se guarda una copia en el aparato, y se puede deshacer al momento.
async function safely(run, msg) {
  await st.localSnapshot(true);
  const prev = st.readStock(st.stockCopy());
  run();
  nav.rerender();
  toast(msg, { ms: 12000, action: 'Deshacer', onAction: () => { st.restoreStock(prev); nav.rerender(); } });
}
function previewCsv(plan, name) {
  const n = plan.edits.length + plan.news.length + plan.counts.length;
  const s = openSheet('Cargar datos', () => [
    h('p', { style: 'margin-top:0' }, h('b', {}, name)),
    h('p', {}, n ? [plan.edits.length ? plural(plan.edits.length, 'movimiento cambiado', 'movimientos cambiados') : '', plan.news.length ? plural(plan.news.length, 'movimiento nuevo', 'movimientos nuevos') : '', plan.counts.length ? plural(plan.counts.length, 'recuento', 'recuentos') : ''].filter(Boolean).join(', ') + '.' : 'No hay nada que cambiar.', plan.same ? ` ${plural(plan.same, 'fila sigue igual', 'filas siguen igual')}.` : ''),
    plan.lines.length ? h('div', { class: 'card' }, plan.lines.slice(0, 40).map((t) => h('div', { class: 'chk' }, h('b', {}, '·'), h('span', {}, t))), plan.lines.length > 40 ? h('p', { class: 'hint' }, `Y ${plan.lines.length - 40} más.`) : null) : null,
    plan.bad.length ? h('div', { class: 'note-box' }, h('b', {}, `${plural(plan.bad.length, 'fila no se carga', 'filas no se cargan')}:`), plan.bad.slice(0, 15).map((t) => h('div', {}, t))) : null,
    h('p', { class: 'hint' }, 'Lo que no está en el archivo se queda como está. Antes de cargar se guarda una copia en este aparato.'),
    h('button', { class: 'btn block primary', disabled: !n, onclick: async () => { s.close(); await safely(() => st.applyStockFile(plan), 'Datos cargados'); } }, 'Cargar'),
  ]);
}
// Recuperar solo las existencias de una copia: se enseña antes qué piezas cambian.
function previewCopy(data, name, done) {
  const c = st.readStock(data);
  const sum = new Map();
  for (const m of c.moves) if (m.kind !== 'traslado') sum.set(m.variantId || m.matId, (sum.get(m.variantId || m.matId) || 0) + (+m.n || 0));
  const lines = [];
  for (const v of countedList()) { if (!sum.has(v.id)) continue; const n = Math.max(0, sum.get(v.id) - st.sumBy(st.movesOf(v.id).filter((m) => m.saleId), (m) => -m.n)); if (n !== +v.qty) lines.push(`${itemName(v.id)}: ${qn(v.qty)} → ${qn(n)}`); }
  if (!c.old) for (const m of st.allMaterials()) { const n = Math.max(0, sum.get(m.id) || 0); if (n !== st.matQty(m)) lines.push(`${m.name}: ${qn(st.matQty(m))} → ${qn(n)}`); }
  const now = new Map(st.allMoves().filter((m) => !m.saleId).map((m) => [m.id, m.u])), ids = new Set(c.moves.map((m) => m.id));
  const back = c.moves.filter((m) => !now.has(m.id)).length, gone = [...now.keys()].filter((id) => !ids.has(id)).length;
  const s = openSheet('Recuperar existencias', () => [
    h('p', { style: 'margin-top:0' }, h('b', {}, name)),
    h('p', {}, `El historial vuelve a como estaba en esa copia${back || gone ? ` (${[back ? plural(back, 'movimiento reaparece', 'movimientos reaparecen') : '', gone ? plural(gone, 'se quita', 'se quitan') : ''].filter(Boolean).join(', ')})` : ''}. Las obras, las ventas y los gastos no se tocan.`),
    lines.length ? h('div', { class: 'card' }, h('h3', {}, 'Cantidades que cambian'), lines.slice(0, 40).map((t) => h('div', {}, t)), lines.length > 40 ? h('p', { class: 'hint' }, `Y ${lines.length - 40} más.`) : null) : h('p', { class: 'muted' }, 'Las cantidades quedan igual que ahora.'),
    c.old ? h('p', { class: 'hint' }, 'Esa copia es anterior al historial: se recupera la cantidad que había. Los materiales se quedan como están.') : null,
    h('button', { class: 'btn block primary', onclick: async () => { s.close(); done?.(); await safely(() => st.restoreStock(c), 'Existencias recuperadas'); } }, 'Recuperar'),
  ]);
}
async function loadFile() {
  const f = await pickFile('.csv,.json,text/csv,application/json');
  if (!f) return;
  try {
    if (/\.json$/i.test(f.name)) {
      const j = JSON.parse((await f.text()).replace(/^\ufeff/, ''));
      return previewCopy(j?.kind === st.STOCK_KIND ? j : unwrap(j), f.name);
    }
    const plan = planCsv(await readCsvFile(f));
    if (!plan) return toast('No reconozco las columnas. Descarga primero el CSV desde aquí y edita ese.', { ms: 8000 });
    previewCsv(plan, f.name);
  } catch (e) { toast('No se ha podido leer: ' + e.message, { ms: 7000 }); }
}
function copiesSheet() {
  let local = null, drive = g.token() && navigator.onLine ? null : [], err = '';
  const row = (title, sub, onclick) => h('button', { class: 'row srow', onclick }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, title), h('div', { class: 'row-sub' }, sub)), icon('chevron'));
  const s = openSheet('Copias de las existencias', () => [
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Las copias de seguridad de siempre también guardan el historial de existencias. Desde aquí se recupera solo esa parte. Antes de cambiar nada se ve qué cambiaría.'),
    h('h3', {}, 'En este aparato'),
    !local ? h('p', { class: 'muted' }, 'Buscando…') : local.length ? local.map((b) => row(fmtDateTime(b.ts), 'copia completa', () => previewCopy(b.data, fmtDateTime(b.ts), () => s.close()))) : h('p', { class: 'muted' }, 'Todavía no hay ninguna.'),
    h('h3', {}, 'En Drive'),
    err ? h('p', { class: 'err' }, err) : !drive ? h('p', { class: 'muted' }, 'Buscando…') : drive.length ? drive.slice(0, 60).map((f) => row(fmtDateTime(f.createdTime), f.description || f.name, async () => { try { previewCopy(unwrap(await readJSONFile(f.id)), fmtDateTime(f.createdTime), () => s.close()); } catch (e) { toast('No se pudo leer: ' + e.message); } })) : h('p', { class: 'muted' }, g.token() ? 'Todavía no hay ninguna.' : 'Conecta con Google para verlas.'),
  ]);
  st.localBackups().then((x) => { local = x; s.refresh(); });
  if (!drive) listBackupFolder().then((x) => { drive = x.filter((f) => f.name.startsWith('copia')); s.refresh(); }).catch((e) => { err = 'No se han podido ver: ' + e.message; s.refresh(); });
}
export function filesSheet() {
  const s = openSheet('Exportar, cargar y copias', () => [
    h('h3', { style: 'margin-top:0' }, 'Exportar'),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn small', onclick: () => saveText('existencias', stockCsv()) }, icon('download'), 'Existencias (hoja de recuento)'),
      h('button', { class: 'btn small', onclick: () => saveText('historial-existencias', movesCsv()) }, icon('download'), 'Historial'),
      h('button', { class: 'btn small', onclick: () => saveText('materiales', materialsCsv()) }, icon('download'), 'Materiales')),
    h('p', { class: 'hint' }, 'Son CSV: se abren con Excel, Google Sheets o Numbers.'),
    h('h3', {}, 'Cargar'),
    h('button', { class: 'btn', onclick: loadFile }, 'Elegir un archivo'),
    h('p', { class: 'hint' }, 'Historial: cambia filas del CSV o añade otras con la columna «Id» vacía. Hoja de recuento: escribe lo que hay en la columna «Recuento». También vale una copia. Siempre se ve antes qué va a cambiar.'),
    h('h3', {}, 'Copias de seguridad'),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn small', onclick: () => { download(`copia-existencias-${st.ymd()}.json`, JSON.stringify(st.stockCopy(), null, 1)); toast('Copia guardada'); } }, icon('shield'), 'Guardar una copia'),
      h('button', { class: 'btn small', onclick: () => { s.close(); copiesSheet(); } }, icon('history'), 'Recuperar de una copia')),
    h('p', { class: 'hint' }, 'Las copias automáticas de la app ya incluyen las existencias. Aquí se recupera solo esta parte, sin tocar las obras ni las cuentas.'),
  ]);
}

// ── Pestaña ────────────────────────────────────────────────
const empty = (ic, title, text, ...kids) => h('div', { class: 'empty' }, icon(ic), h('p', {}, h('b', {}, title)), h('p', {}, text), kids);
function chooseItem(onPick) {
  const q = h('input', { type: 'search', placeholder: 'Buscar por código o nombre…', autocomplete: 'off' });
  const box = h('div', { class: 'list' });
  const all = [...st.works().flatMap((w) => st.variantsOf(w.id)).filter((v) => !v.onDemand), ...st.allMaterials()];
  const fill = () => { const t = st.norm(q.value), l = all.filter((x) => !t || st.norm(itemName(x.id)).includes(t)).slice(0, 60); box.replaceChildren(...(l.length ? l.map((x) => h('button', { class: 'row srow', onclick: () => { s.close(); onPick(x.id); } }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, itemName(x.id)), h('div', { class: 'row-sub' }, isMat(x.id) ? 'material' : x.supportName)), h('span', { class: 'muted' }, isMat(x.id) || st.counted(x) ? units(x.id, st.totalOf(x.id)) : 'sin contar'))) : [h('p', { class: 'muted' }, all.length ? 'Nada coincide.' : 'Todavía no hay ninguna variante. Se crean en la ficha de cada obra.')])); };
  q.addEventListener('input', fill);
  const s = openSheet('¿De qué?', () => [h('div', { class: 'search', style: 'margin-bottom:10px' }, icon('search'), q), box]);
  fill();
}
function searchBox(fill) {
  const q = h('input', { type: 'search', placeholder: 'Buscar…', autocomplete: 'off', value: query });
  q.addEventListener('input', () => { query = q.value; fill(); });
  return h('div', { class: 'search', style: 'margin-top:10px' }, icon('search'), q);
}
function itemRow(v) {
  const w = st.getWork(v.workId), cover = st.coverOf(w), held = st.heldOf(v), pr = st.unitValue(v, st.priceGross);
  const pl = st.placesOf(v.id).filter((p) => p.n);
  return h('button', { class: 'row', 'data-pick': 'v:' + v.id, onclick: () => openStock(v.id, () => nav.rerender()) },
    h('span', { class: 'ficon' }, h('span', { class: 'ph' }, icon('image')), cover ? thumbImg(cover) : null),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, itemName(v.id)),
      h('div', { class: 'row-sub' }, [pl.length > 1 ? pl.map((p) => `${placeName(p.place)} ${qn(p.n)}`).join(', ') : pl[0] ? placeName(pl[0].place) : placeName(st.homeOf(v.id)), held ? plural(held, 'reservada', 'reservadas') : ''].filter(Boolean).join(' · ')),
      st.isLow(v) && !w.dest ? h('div', { class: 'badges' }, badge(+v.qty ? 'Quedan pocas' : 'Agotada', 'warn')) : null),
    h('div', { class: 'row-qty' + (+v.qty ? '' : ' zero') }, h('b', {}, qn(v.qty)), h('small', {}, pr === null ? 'sin precio' : st.fmtMoney(pr * v.qty))));
}
function piecesView() {
  const all = countedList();
  const inPlace = (v) => !place || st.placesOf(v.id).some((p) => p.place === place && p.n > 0);
  const F = { '': () => true, pocas: (v) => st.isLow(v) && !st.getWork(v.workId).dest, reserva: (v) => st.heldOf(v) > 0, cero: (v) => !(+v.qty > 0) };
  const at = (v) => (place ? st.placesOf(v.id).find((p) => p.place === place)?.n || 0 : +v.qty);
  const sel = all.filter(inPlace);
  const value = st.sumBy(sel, (v) => at(v) * (st.unitValue(v, st.priceGross) || 0)), cost = st.sumBy(sel, (v) => at(v) * (st.unitValue(v, (x) => +x.costMat || 0) || 0));
  const noPrice = sel.filter((v) => at(v) > 0 && st.priceGross(v) === null).length;
  const loose = st.works().filter((w) => !w.dest && !st.variantsOf(w.id).length && (st.getType(w.type)?.supports || []).some((x) => x.original && !x.hidden)).length;
  const uncounted = st.works().flatMap((w) => st.variantsOf(w.id)).filter((v) => !v.onDemand && !st.counted(v));
  const places = st.allPlaces().filter((p) => all.some((v) => st.placesOf(v.id).some((x) => x.place === p && x.n)));
  const box = h('div', { class: 'list' });
  const fill = () => {
    const t = st.norm(query), l = sel.filter(F[only]).filter((v) => !t || st.norm(itemName(v.id) + ' ' + v.supportName).includes(t)).sort((a, b) => (st.isLow(b) - st.isLow(a)) || String(a.code).localeCompare(String(b.code), 'es', { numeric: true }));
    box.replaceChildren(...(l.length ? l.map(itemRow) : [h('p', { class: 'muted' }, all.length ? 'Ninguna pieza con ese filtro.' : '')]));
  };
  fill();
  const chip = (k, t) => { const n = sel.filter(F[k]).length; return k && !n && only !== k ? null : h('button', { class: 'chip' + (only === k ? ' on' : ''), onclick: () => { only = only === k ? '' : k; nav.rerender(); } }, t, h('span', { class: 'n' }, String(n))); };
  return [
    all.length ? [
      h('div', { class: 'estats' },
        h('div', { class: 'estat' }, h('span', {}, 'Piezas'), h('b', {}, qn(st.sumBy(sel, at))), h('small', {}, plural(sel.length, 'producto', 'productos'))),
        h('div', { class: 'estat' }, h('span', {}, 'Valor'), h('b', {}, st.fmtMoney(value)), h('small', {}, noPrice ? `${noPrice} sin precio` : 'de venta, con IVA')),
        h('div', { class: 'estat' }, h('span', {}, 'Coste'), h('b', {}, st.fmtMoney(cost)), h('small', {}, 'de material'))),
      places.length ? field('Lugar', h('div', { class: 'inline' }, select([['', 'Todos los sitios'], ...places.map((p) => [p, p])], place, { 'aria-label': 'Lugar', onchange: (e) => { place = e.target.value; e.target.blur(); nav.rerender(); } }), h('button', { class: 'btn', onclick: placesSheet }, 'Lugares'))) : h('button', { class: 'btn small', style: 'margin-top:10px', onclick: placesSheet }, 'Lugares'),
      h('div', { class: 'chips' }, [['', 'Todas'], ['pocas', 'Quedan pocas'], ['reserva', 'Reservadas'], ['cero', 'Agotadas']].map(([k, t]) => chip(k, t))),
      all.length > 12 ? searchBox(fill) : null, box,
    ] : empty('box', 'Todavía no hay piezas contadas.', 'Cada producto con una cantidad sale aquí: cuántas quedan, dónde están y cuánto valen.'),
    uncounted.length ? [h('h3', {}, 'Sin contar'), h('div', { class: 'list' }, uncounted.slice(0, 40).map((v) => h('button', { class: 'row srow', 'data-pick': 'v:' + v.id, onclick: () => openMove({ item: v.id, kind: 'recuento', onDone: () => nav.rerender() }) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, itemName(v.id)), h('div', { class: 'row-sub' }, v.supportName + ' · toca para decir cuántas hay')), icon('chevron'))))] : null,
    loose ? h('button', { class: 'strip soft', style: 'margin-top:14px', onclick: addOriginals }, icon('image'), plural(loose, 'obra sin contar', 'obras sin contar'), h('small', {}, 'Añadir sus originales')) : null,
  ];
}
function materialsView() {
  const all = st.allMaterials(), low = materialsLow();
  const row = (m) => h('button', { class: 'row', 'data-pick': 'm:' + m.id, onclick: () => openMaterial(m.id, () => nav.rerender()) },
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, m.name || 'Sin nombre'), h('div', { class: 'row-sub' }, [MATERIAL_CATS.find((x) => x[0] === m.cat)?.[1], m.supplier, m.place].filter(Boolean).join(' · ') || 'sin clase')),
    st.matLow(m) ? badge('Comprar', 'warn') : null,
    h('div', { class: 'row-qty' + (st.matQty(m) ? '' : ' zero') }, h('b', {}, qn(st.matQty(m))), h('small', {}, unitName(m.unit))));
  if (!all.length) return empty('box', 'Todavía no hay materiales.', 'Arcilla, vidrio, plomo, cajas, etiquetas… Pon cuánto queda y a partir de qué cantidad hay que avisar.');
  const cats = [...MATERIAL_CATS.map((c) => c[0]), ''].filter((c, i, a) => a.indexOf(c) === i);
  const known = new Set(cats);
  return [
    low.length ? h('div', { class: 'card' }, h('h3', {}, 'Para comprar'),
      low.map((m) => h('div', { class: 'eline' }, h('div', {}, h('span', {}, m.name, h('small', {}, m.supplier ? ' · ' + m.supplier : '')), h('b', {}, st.matQty(m) ? 'quedan ' + units(m.id, st.matQty(m)) : 'no queda')))),
      h('button', { class: 'btn small', style: 'margin-top:10px', onclick: async () => { toast(await copyText(low.map((m) => `- ${[m.name, m.supplier, m.url].filter(Boolean).join(' · ')}`).join('\n')) ? 'Lista copiada' : 'No se ha podido copiar'); } }, icon('copy'), 'Copiar la lista')) : null,
    cats.map((c) => { const l = all.filter((m) => (known.has(m.cat) ? m.cat : '') === c); return l.length ? [h('h3', {}, MATERIAL_CATS.find((x) => x[0] === c)?.[1] || 'Sin clase'), h('div', { class: 'list' }, l.map(row))] : null; }),
    st.sumBy(all, (m) => (+m.price || 0) * st.matQty(m)) ? h('p', { class: 'muted', style: 'margin-top:12px' }, `En materiales tenéis unos ${st.fmtMoney(st.sumBy(all, (m) => (+m.price || 0) * st.matQty(m)))}.`) : null,
  ];
}
function historyView() {
  const all = st.allMoves().filter(live);
  if (!all.length) return empty('history', 'Todavía no hay movimientos.', 'Cada entrada, venta, regalo, rotura o recuento queda aquí con su fecha.');
  const kinds = MOVE_KINDS.filter((k) => all.some((m) => m.kind === k[0]));
  const box = h('div', {});
  const fill = () => {
    const t = st.norm(query), l = all.filter((m) => (!kind || m.kind === kind) && (!t || st.norm(`${itemName(m.variantId || m.matId)} ${m.note} ${m.place} ${m.to}`).includes(t)));
    const out = []; let cur = null, list;
    for (const m of l.slice(0, shown)) {
      const k = String(m.date || '').slice(0, 7);
      if (k !== cur) { cur = k; list = h('div', { class: 'list' }); out.push(h('div', { class: 'emonth' }, h('span', {}, k ? new Date(k + '-15').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) : 'Sin fecha')), list); }
      list.append(moveRow(m, { withItem: true, onDone: () => nav.rerender() }));
    }
    if (l.length > shown) out.push(h('button', { class: 'btn block', onclick: () => { shown += 100; fill(); } }, `Ver más (${l.length - shown})`));
    box.replaceChildren(...(out.length ? out : [h('p', { class: 'muted' }, 'Ningún movimiento con ese filtro.')]));
  };
  fill();
  return [
    h('div', { class: 'chips' }, [['', 'Todo'], ...kinds].map(([k, t]) => h('button', { class: 'chip' + (kind === k ? ' on' : ''), onclick: () => { kind = k; nav.rerender(); } }, t))),
    searchBox(fill), box];
}
export function renderStock(main) {
  if (place && !st.allPlaces().includes(place)) place = '';
  const low = lowVariants().length, buy = materialsLow().length;
  main.replaceChildren(...[
    h('div', { class: 'bar' },
      view === 'materiales'
        ? h('button', { class: 'btn primary', style: 'flex:1', onclick: () => openMaterial(st.materialsDb.add({ cat: '' }).id, () => nav.rerender()) }, icon('plus'), 'Material')
        : h('button', { class: 'btn primary', style: 'flex:1', onclick: () => chooseItem((id) => openMove({ item: id, onDone: () => nav.rerender() })) }, icon('plus'), 'Movimiento'),
      h('button', { class: 'btn', onclick: filesSheet }, icon('download'), 'Datos')),
    h('div', { class: 'chips' }, [['obras', 'Piezas', low], ['materiales', 'Materiales', buy], ['historial', 'Historial', 0]].map(([k, t, n]) => h('button', { class: 'chip' + (view === k ? ' on' : ''), onclick: () => { view = k; query = ''; nav.rerender(); } }, t, n ? h('span', { class: 'n warn', title: 'Avisos' }, String(n)) : null))),
    ...(view === 'materiales' ? [materialsView()] : view === 'historial' ? [historyView()] : [piecesView()]),
  ].flat(Infinity).filter(Boolean));
}

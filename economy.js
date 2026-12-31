// Pestaña Economía: ventas, gastos y resultado.
// Las ventas entran con «Vendida una», con los pedidos de la tienda o a mano. Las muestras y lo que cuesta cada venta
// (comisión, envío y producción bajo demanda) cuentan como gasto sin volver a apuntarlos.
import * as st from './store.js';
import { EXPENSE_CATS, VATS } from './types.js';
import { pickWork } from './capture.js';
import { addPhotos, thumbImg, openPhoto } from './files.js';
import { openSample } from './samples.js';
import { supplierLink } from './suppliers.js';
import { owedView, owedTotal, owedFields, lateCount, fixedView, accountsView, settlesCsv, fixedCsv } from './money.js';
import { h, icon, badge, field, inp, numInput, num, toggle, select, toast, openSheet, chips, suggestInput, pickFiles, download, nav } from './ui.js';

const NO_VAT = ['', 'Sin indicar'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const goal = () => +st.S.settings.goal || 25;   // unidades al mes, tres meses seguidos, para plantearse la tienda propia
const DAC7 = { sales: 30, amount: 2000 };

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const euro = (n) => st.fmtMoney(st.round(n) || 0);
const day = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : 'sin fecha');
const comma = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));
const sum = (list, f) => list.reduce((a, x) => a + (+f(x) || 0), 0);
const noVat = (amount, vat) => (+amount || 0) / (1 + (+vat || 0) / 100);
const saleCost = (x) => (+x.fee || 0) + (+x.ship || 0) + (x.costIn ? +x.cost || 0 : 0);
const saleName = (x) => { const w = st.getWork(x.workId); return [st.getVariant(x.variantId)?.code || x.code, w ? st.workTitle(w) : x.name, x.combo && st.getVariant(x.variantId) ? st.comboLabel(st.getVariant(x.variantId), x.combo) : ''].filter(Boolean).join(' · ') || 'Venta sin nombre'; };
const catName = (c) => EXPENSE_CATS.find((x) => x[0] === c)?.[1] || 'Sin categoría';

let view = 'resumen';
let year = new Date().getFullYear();
let period = '';               // '' = todo el año, 'q1'…'q4' o '01'…'12'

// ── Datos ──────────────────────────────────────────────────
// Gastos apuntados y muestras, en una sola lista. Las muestras no se duplican: se leen de su pestaña.
function spending() {
  const samples = st.paidSamples().map((x) => ({
    id: x.id, sample: x, date: x.ordered || st.ymd(new Date(x.c || Date.now())), cat: 'muestras', supplier: x.supplier || '', amount: +x.cost, vat: null, notes: x.notes || '', paidBy: x.paidBy || '',
    concept: ['Muestra', st.getVariant(x.variantId)?.code, st.getWork(x.workId)?.name].filter(Boolean).join(' · '),
  }));
  return [...st.allExpenses(), ...samples].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.c || 0) - (a.c || 0));
}
const inPeriod = (d, y = year, p = period) => {
  if (String(d || '').slice(0, 4) !== String(y)) return false;
  const m = String(d).slice(5, 7);
  return !p || (p[0] === 'q' ? Math.ceil(+m / 3) === +p[1] : m === p);
};
const periodName = () => (!period ? `${year}` : period[0] === 'q' ? `${period[1]}.º trimestre de ${year}` : `${MONTHS[+period - 1]} de ${year}`);
export function totals(sales, spent) {
  const income = sum(sales, (x) => x.amount);
  const direct = sum(sales, saleCost);
  const out = sum(spent, (x) => x.amount) + direct;
  const vatIn = sum(sales, (x) => (+x.amount || 0) - noVat(x.amount, x.vat));
  const vatOut = sum(spent, (x) => (+x.amount || 0) - noVat(x.amount, x.vat));
  return { income, direct, out, result: income - out, vatIn, vatOut, units: sum(sales, (x) => x.units) };
}
const byMonth = (y) => MONTHS.map((_, i) => {
  const p = String(i + 1).padStart(2, '0');
  return totals(st.allSales().filter((x) => inPeriod(x.date, y, p)), spending().filter((x) => inPeriod(x.date, y, p)));
});

// ── CSV ────────────────────────────────────────────────────
const cq = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const cn = (x) => (x === null || x === undefined || x === '' ? '' : String(st.round(x)).replace('.', ','));
const csv = (head, rows) => '\ufeff' + [head.map(cq).join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
export function salesCsv(list = st.allSales()) {
  return csv(['Fecha', 'Código', 'Producto', 'Unidades', 'Canal', 'Tienda física', 'Pedido', 'Cobrado', 'IVA %', 'Base sin IVA', 'IVA', 'Comisión', 'Envío a vuestro cargo', 'Material o producción', 'Ese coste cuenta como gasto', 'Falta por cobrar', 'Cobrada el', 'Lo recibió', 'Notas'],
    list.map((x) => [cq(x.date), cq(st.getVariant(x.variantId)?.code || x.code), cq(st.getWork(x.workId)?.name || x.name), cn(x.units), cq(x.channel), cq(st.getOutlet(x.outletId)?.name), cq(x.order), cn(x.amount), cn(x.vat),
      cn(x.amount === null ? null : noVat(x.amount, x.vat)), cn(x.amount === null ? null : x.amount - noVat(x.amount, x.vat)), cn(x.fee), cn(x.ship), cn(x.cost), cq(x.costIn ? 'sí' : 'no'), cn(st.pendingOf(x)), cq(x.paidAt), cq(st.payerName(x.paidTo)), cq(x.notes)]));
}
export function expensesCsv(list = spending()) {
  return csv(['Fecha', 'Concepto', 'Categoría', 'Proveedor', 'Importe', 'IVA %', 'Base sin IVA', 'IVA', 'Lo pagó', 'Falta pagarlo', 'Pagar antes del', 'Tiene foto', 'Notas'],
    list.map((x) => { const known = x.vat !== null && x.vat !== undefined && x.vat !== '' && x.amount !== null; return [cq(x.date), cq(x.concept), cq(catName(x.cat)), cq(x.supplier), cn(x.amount), cn(x.vat), known ? cn(noVat(x.amount, x.vat)) : '', known ? cn(x.amount - noVat(x.amount, x.vat)) : '', cq(st.payerName(x.paidBy)), cq(x.owed ? 'sí' : ''), cq(x.owed ? x.payAt : ''), cq(!x.sample && st.receiptsOf(x.id).length ? 'sí' : 'no'), cq(x.notes)]; }));
}
function monthsCsv(y) {
  return csv(['Mes', 'Unidades vendidas', 'Ingresos', 'Gastos', 'Resultado', 'IVA de las ventas', 'IVA de los gastos'],
    byMonth(y).map((t, i) => [cq(`${MONTHS[i]} ${y}`), cn(t.units), cn(t.income), cn(t.out), cn(t.result), cn(t.vatIn), cn(t.vatOut)]));
}
export const settlesText = () => settlesCsv(csv, cq, cn), fixedText = () => fixedCsv(csv, cq, cn);
const saveCsv = (name, text) => { download(`${name}-${year}${period ? '-' + period : ''}.csv`, text, 'text/csv;charset=utf-8'); toast('CSV guardado'); };

// Mientras el cambio viene de la propia hoja, no se redibuja: al pasar de un campo a otro se perdería lo que se escribe.
function quiet(s, isSelf) { const auto = s.auto; s.auto = () => (isSelf() ? s.seen() : auto()); }

// ── Ficha de una venta ─────────────────────────────────────
export function openSale(id, onChange) {
  let self = false;            // cambio hecho en esta misma hoja: no se redibuja (se perdería el cursor), solo se ponen al día las cifras
  let fill = () => {};
  const upd = (patch, redraw = false) => { self = true; st.updateSale(id, patch); self = false; if (redraw) s.refresh(); else setTimeout(() => fill(), 0); };
  const s = openSheet('Venta', () => {
    const x = st.getSale(id);
    if (!x) { setTimeout(() => s.close(), 0); return []; }
    const v = st.getVariant(x.variantId);
    const inputs = {}, shown = {};
    const money = (key) => { const i = inputs[key] = numInput(shown[key] = comma(x[key])); i.addEventListener('change', () => { const n = num(i.value); upd({ [key]: n === null || isNaN(n) ? null : st.round(n) }); }); return h('div', { class: 'inline' }, i, h('span', { class: 'unit' }, '€')); };
    const date = inp({ type: 'date', value: x.date });
    date.addEventListener('change', () => { if (date.value) upd({ date: date.value }); else date.value = x.date; });
    const units = inp({ type: 'text', inputmode: 'numeric', value: x.units });
    units.addEventListener('change', () => { const n = Math.round(num(units.value)); if (n > 0) upd({ units: n }); else units.value = x.units; });
    const name = inp({ value: x.name || '', placeholder: 'Qué se ha vendido' });
    name.addEventListener('change', () => upd({ name: name.value.trim() }));
    const order = inp({ value: x.order || '', placeholder: 'Opcional' });
    order.addEventListener('change', () => upd({ order: order.value.trim() }));
    const notes = h('textarea', { class: 'inp' }, x.notes || '');
    notes.addEventListener('change', () => upd({ notes: notes.value.trim() }));
    const channels = [...new Set([...(st.S.settings.channels || []), x.channel].filter(Boolean))];
    const profit = h('p', { class: 'note-box', style: 'background:var(--accent-soft);color:var(--ink)' });
    const missing = h('p', { class: 'note-box' }, 'Falta lo cobrado: sin importe, la venta no cuenta en los ingresos.');
    const stock = h('p', { class: 'hint' });
    fill = () => {
      const y = st.getSale(id);
      if (!y) return;
      for (const [k, i] of Object.entries(inputs)) if (i !== document.activeElement || i.value === shown[k]) i.value = shown[k] = comma(y[k]);
      missing.hidden = y.amount !== null;
      profit.hidden = y.amount === null;
      profit.replaceChildren('Os queda de esta venta: ', h('b', {}, euro(noVat(y.amount, y.vat) - (+y.fee || 0) - (+y.ship || 0) - (+y.cost || 0))), ' (sin IVA, y sin contar vuestras horas)');
      stock.textContent = y.stock ? `Se ${y.stock === 1 ? 'ha restado 1 unidad' : `han restado ${y.stock} unidades`} de las existencias. Si la elimináis, se repone.` : 'Esta venta no ha cambiado las existencias.';
    };
    fill();
    return [
      x.variantId ? h('p', { style: 'margin-top:0' }, h('b', {}, saleName(x)), v ? h('span', { class: 'muted' }, ` · ${v.supportName}${v.label ? ' · ' + v.label : ''}`) : null) : field('Qué', name),
      v && st.hasOpts(v) ? field('Variante', select([['', 'Sin decir cuál'], ...st.combosOf(v, { all: true }).map((c) => [c.key, c.label])], x.combo || '', { onchange: (e) => upd({ combo: e.target.value }, true) })) : null,
      h('div', { class: 'grid2' }, field('Fecha', date), field('Unidades', units)),
      h('div', { class: 'grid2' },
        field('Cobrado en total (con IVA)', money('amount')),
        field('IVA', select(VATS, x.vat, { onchange: (e) => upd({ vat: +e.target.value }, true) }))),
      missing,
      field('Dónde', chips(channels, x.channel, (c) => upd({ channel: c, ...(c === st.outletChannel() ? {} : { outletId: null }) }, true)), 'Si la plataforma vende por vosotros (LaTostadora), poned en «Cobrado» lo que os paga a vosotros'),
      st.allOutlets().length && (x.outletId || x.channel === st.outletChannel()) ? field('En qué tienda', select([['', 'Sin decir cuál'], ...st.allOutlets().map((o) => [o.id, o.name || 'Sin nombre'])], x.outletId || '', { onchange: (e) => { const o = st.getOutlet(e.target.value), p = st.outletPlace(o), here = o && x.stock && st.placesOf(x.variantId).some((q) => q.place === p && q.n > 0); upd({ outletId: o?.id || null, ...(here ? { place: p } : {}) }, true); } }), 'La comisión se calcula con la de su ficha') : null,
      h('h3', {}, 'Lo que os ha costado'),
      h('div', { class: 'grid2' }, field('Comisión', money('fee')), field('Envío a vuestro cargo', money('ship'))),
      field('Material o producción', money('cost')),
      toggle('Contar ese coste como gasto', !!x.costIn, x.costIn ? 'Se suma a los gastos. Quitadlo si ya apuntáis la factura del proveedor' : 'Ahora no se suma: el material ya cuenta cuando se apunta su compra', (on) => upd({ costIn: on }, true)),
      profit,
      h('h3', {}, 'El cobro'),
      owedFields(x, upd),
      h('div', { class: 'grid2', style: 'margin-top:12px' }, field('N.º de pedido', order), x.stock && st.placesOf(x.variantId).length > 1 ? field('Salió de', select([['', st.homeOf(x.variantId) || 'Su sitio habitual'], ...st.placesOf(x.variantId).filter((p) => !p.home).map((p) => [p.place, p.place])], x.place || '', { onchange: (e) => upd({ place: e.target.value }) })) : null),
      field('Notas', notes),
      stock,
      h('div', { class: 'btn-row', style: 'margin-top:14px' },
        v ? h('button', { class: 'btn small', onclick: async () => { const wk = await import('./work.js'); s.close(); wk.openWork(v.workId); } }, 'Abrir la obra') : null,
        h('button', { class: 'btn small danger', onclick: () => {
          const copy = st.deleteSale(id);
          s.close();
          toast('Venta eliminada', { action: 'Deshacer', onAction: () => { st.restoreSale(copy); onChange?.(); } });
        } }, icon('trash'), 'Eliminar o devuelta')),
    ];
  }, { live: true, sig: () => JSON.stringify(st.getSale(id)), onClose: () => onChange?.() });
  quiet(s, () => self);
}

export function newSale() {
  const done = () => nav.rerender();
  const make = (vid) => { const x = st.addSale({ variantId: vid }); openSale(x.id, done); };
  const p = openSheet('Nueva venta', () => [
    h('button', { class: 'btn block primary', onclick: () => { p.close(); pickWork('¿Qué habéis vendido?', (wid) => {
      const vs = st.variantsOf(wid);
      if (!vs.length) { const w = st.getWork(wid); const x = st.addSale({ workId: wid, code: w.code || '', name: st.workTitle(w) }); return openSale(x.id, done); }
      if (vs.length === 1) return make(vs[0].id);
      const q = openSheet('¿Qué producto?', () => vs.map((v) => h('button', { class: 'btn block', style: 'margin-bottom:8px', onclick: () => { q.close(); make(v.id); } }, `${v.code} · ${v.supportName}${v.label ? ' · ' + v.label : ''}`)));
    }, { photos: true }); } }, 'Una obra del gestor'),
    h('p', { class: 'hint' }, 'Rellena el precio y los costes, y resta las existencias.'),
    h('button', { class: 'btn block', onclick: () => { p.close(); const x = st.addSale({}); openSale(x.id, done); } }, 'Otra cosa'),
    h('p', { class: 'hint' }, 'Un encargo, un taller, algo que no tiene ficha…'),
  ]);
}

// ── Ficha de un gasto ──────────────────────────────────────
export function openExpense(id, onChange) {
  let self = false;
  const upd = (patch, again) => { self = true; st.updateExpense(id, patch); self = false; if (again) s.refresh(); };
  const s = openSheet('Gasto', () => {
    const x = st.getExpense(id);
    if (!x) { setTimeout(() => s.close(), 0); return []; }
    const all = st.allExpenses();
    const amount = numInput(comma(x.amount));
    amount.addEventListener('change', () => { const n = num(amount.value); upd({ amount: n === null || isNaN(n) ? null : st.round(n) }); });
    const date = inp({ type: 'date', value: x.date });
    date.addEventListener('change', () => { if (date.value) upd({ date: date.value }); else date.value = x.date; });
    const notes = h('textarea', { class: 'inp' }, x.notes || '');
    notes.addEventListener('change', () => upd({ notes: notes.value.trim() }));
    const seen = (key) => [...new Set(all.map((e) => e[key]).filter(Boolean))];
    const pick = async (capture) => { const fs = await pickFiles('image/*', { multiple: !capture, capture }); if (fs.length) { await addPhotos(fs, { ecoId: id }); s.refresh(); } };
    return [
      field('Concepto', suggestInput(x.concept, seen('concept'), (val) => upd({ concept: val }), { placeholder: 'Plomo y soldadura, cuota del puesto…' })),
      h('div', { class: 'grid2' }, field('Importe (con IVA)', h('div', { class: 'inline' }, amount, h('span', { class: 'unit' }, '€'))), field('Fecha', date)),
      field('Categoría', chips(EXPENSE_CATS.filter((c) => c[0] !== 'muestras' || x.cat === 'muestras'), x.cat, (c) => upd({ cat: c }))),
      h('div', { class: 'grid2' },
        field('Proveedor', suggestInput(x.supplier, [...new Set([...st.allSuppliers().map((y) => y.name).filter(Boolean), ...seen('supplier'), ...st.allSamples().map((y) => y.supplier).filter(Boolean)])], (val) => upd({ supplier: val }))),
        field('IVA', select([NO_VAT, ...VATS], x.vat ?? '', { onchange: (e) => upd({ vat: e.target.value === '' ? null : +e.target.value }) }), 'El que pone en la factura')),
      supplierLink(x.supplier),
      toggle('Falta pagarlo', !!x.owed, x.owed ? null : 'Para facturas que se pagan más tarde', (on) => upd(on ? { owed: true, paidAt: '' } : { owed: false, paidAt: st.ymd() }, true)),
      x.owed ? field('Hay que pagarlo antes del', (() => { const i = inp({ type: 'date', value: x.payAt || '' }); i.addEventListener('change', () => upd({ payAt: i.value })); return i; })(), 'Sale en el Calendario') : null,
      st.people().length > 1 ? field(x.owed ? 'Quién lo va a pagar' : 'Quién lo ha pagado', chips(st.payers(), x.paidBy, (p) => upd({ paidBy: p }))) : null,
      field('Foto del tique o la factura', h('div', { class: 'pgrid' },
        st.receiptsOf(id).map((f) => h('button', { class: 'pth', 'aria-label': 'Ver la foto', onclick: () => openPhoto(f.id, { onChange: () => s.refresh() }) }, thumbImg(f))),
        h('button', { class: 'pth add', onclick: () => pick(true) }, icon('camera'), 'Foto'),
        h('button', { class: 'pth add', onclick: () => pick(false) }, icon('images'), 'Galería'))),
      field('Notas', notes),
      h('div', { class: 'btn-row', style: 'margin-top:14px' },
        h('button', { class: 'btn small', onclick: () => {
          const { concept, cat, supplier, amount: am, vat, paidBy } = st.getExpense(id);
          const y = st.addExpense({ concept, cat, supplier, amount: am, vat, paidBy });
          s.close(); openExpense(y.id, onChange); toast('Repetido con la fecha de hoy');
        } }, icon('copy'), 'Repetir hoy'),
        h('button', { class: 'btn small danger', onclick: () => {
          const copy = st.deleteExpense(id);
          s.close();
          toast('Gasto eliminado', { action: 'Deshacer', onAction: () => { st.restoreExpense(copy); onChange?.(); } });
        } }, icon('trash'), 'Eliminar')),
    ];
  }, { live: true, sig: () => JSON.stringify([st.getExpense(id), st.receiptsOf(id).map((f) => f.id)]), onClose: () => {
    // Un gasto que se abre y se cierra sin escribir nada no se guarda.
    const x = st.getExpense(id);
    if (x && x.amount === null && !x.concept && !x.supplier && !x.cat && !x.notes && !st.receiptsOf(id).length) st.deleteExpense(id);
    onChange?.();
  } });
  quiet(s, () => self);
}
export const newExpense = () => openExpense(st.addExpense().id, () => nav.rerender());

// ── Gráfico del año ────────────────────────────────────────
function niceTop(max) {
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map((k) => k * p).find((k) => k >= max);
}
function chart(months) {
  const top = niceTop(Math.max(10, ...months.flatMap((m) => [m.income, m.out])));
  const ticks = [0, top / 2, top];
  const tip = h('div', { class: 'etip', hidden: true });
  const plot = h('div', { class: 'eplot' }, ticks.map((t) => h('hr', { style: `bottom:${(t / top) * 100}%` })));
  months.forEach((m, i) => {
    const p = String(i + 1).padStart(2, '0');
    const bar = (cls, n) => h('i', { class: cls, style: `height:${n > 0 ? Math.max(1.5, (n / top) * 100) : 0}%` });
    const b = h('button', { class: 'ecol' + (period === p ? ' on' : ''), 'aria-label': `${MONTHS[i]}: ingresos ${euro(m.income)}, gastos ${euro(m.out)}, resultado ${euro(m.result)}`,
      onclick: () => { period = period === p ? '' : p; nav.rerender(); } },
    h('div', {}, bar('in', m.income), bar('out', m.out)), h('span', {}, MONTHS[i][0].toUpperCase()));
    const show = () => {
      tip.replaceChildren(h('b', {}, `${MONTHS[i]} ${year}`), h('div', {}, `Ingresos: ${euro(m.income)}`), h('div', {}, `Gastos: ${euro(m.out)}`), h('div', {}, `Resultado: ${euro(m.result)}`));
      tip.hidden = false;
      const x = b.offsetLeft + b.offsetWidth / 2;
      tip.style.left = Math.max(0, Math.min(x - tip.offsetWidth / 2, plot.offsetWidth - tip.offsetWidth)) + 'px';
      tip.style.top = -tip.offsetHeight - 4 + 'px';
    };
    b.addEventListener('mouseenter', show); b.addEventListener('focus', show);
    b.addEventListener('mouseleave', () => { tip.hidden = true; }); b.addEventListener('blur', () => { tip.hidden = true; });
    plot.append(b);
  });
  plot.append(tip);
  return h('div', { class: 'echart' }, h('div', { class: 'eaxis' }, ticks.map((t) => h('span', { style: `bottom:${(t / top) * 100}%` }, t.toLocaleString('es-ES') + ' €')), h('div', { style: 'visibility:hidden' }, top.toLocaleString('es-ES') + ' €')), plot);
}

// ── Resumen ────────────────────────────────────────────────
const card = (title, ...kids) => h('section', { class: 'card' }, h('h3', {}, title), kids);
const line = (name, value, sub, share) => h('div', { class: 'eline' }, h('div', {}, h('span', {}, name, sub ? h('small', {}, ' · ' + sub) : null), h('b', {}, value)), share === undefined ? null : h('div', { class: 'ebar' }, h('i', { style: `width:${Math.max(0, Math.min(100, share * 100))}%` })));
function groups(list, key, value) {
  const m = new Map();
  for (const x of list) { const k = key(x); const g = m.get(k) || { k, n: 0, v: 0 }; g.n += +x.units || 1; g.v += +value(x) || 0; m.set(k, g); }
  return [...m.values()].sort((a, b) => b.v - a.v);
}
// Unidades vendidas en los tres últimos meses completos y en el que está en curso.
function lastMonths() {
  const d = new Date();
  return [3, 2, 1, 0].map((k) => {
    const x = new Date(d.getFullYear(), d.getMonth() - k, 1);
    const p = String(x.getMonth() + 1).padStart(2, '0');
    return { name: MONTHS[x.getMonth()], now: !k, units: sum(st.allSales().filter((s) => inPeriod(s.date, x.getFullYear(), p)), (s) => s.units) };
  });
}
function summary(sales, spent) {
  const t = totals(sales, spent);
  const months = byMonth(year);
  const cats = [...groups(spent, (x) => catName(x.cat), (x) => x.amount), ...[
    ['Comisiones de las ventas', sum(sales, (x) => x.fee)], ['Envíos de las ventas', sum(sales, (x) => x.ship)], ['Producción bajo demanda', sum(sales, (x) => (x.costIn ? x.cost : 0))],
  ].filter((x) => x[1]).map(([k, v]) => ({ k, v, auto: true }))].sort((a, b) => b.v - a.v);
  const chans = groups(sales, (x) => st.soldAt(x) || 'Sin indicar', (x) => x.amount);
  const tops = groups(sales, saleName, (x) => x.amount).sort((a, b) => b.n - a.n || b.v - a.v).slice(0, 5);
  const paid = groups(spent.filter((x) => x.paidBy), (x) => x.paidBy, (x) => x.amount);
  const noPrice = sales.filter((x) => x.amount === null).length;
  const noCost = spent.filter((x) => x.amount === null).length;
  const lm = lastMonths();
  const reached = lm.slice(0, 3).every((m) => m.units >= goal());
  // Las plataformas informan por año natural, aunque aquí se esté mirando un mes.
  const plats = groups(st.allSales().filter((x) => inPeriod(x.date, year, '') && x.channel && !x.outletId && st.isPlatform(x.channel)), (x) => x.channel, (x) => x.amount);
  const quarter = !period || period[0] === 'q';
  return [
    h('div', { class: 'estats' },
      h('div', { class: 'estat' }, h('span', {}, h('i', { class: 'ekey in' }), 'Ingresos'), h('b', {}, euro(t.income)), h('small', {}, plural(t.units, 'unidad', 'unidades'))),
      h('div', { class: 'estat' }, h('span', {}, h('i', { class: 'ekey out' }), 'Gastos'), h('b', {}, euro(t.out)), h('small', {}, t.direct ? `${euro(t.direct)} de las ventas` : ' ')),
      h('div', { class: 'estat' }, h('span', {}, 'Resultado'), h('b', {}, euro(t.result)), h('small', {}, `sin IVA, ${euro(t.result - t.vatIn + t.vatOut)}`))),
    owedTotal() ? h('button', { class: 'strip' + (lateCount() ? ' warn' : ''), onclick: () => { view = 'cobros'; nav.rerender(); } }, icon('euro'), `Por cobrar: ${euro(owedTotal())}`, h('small', {}, lateCount() ? plural(lateCount(), 'con retraso', 'con retraso') : 'Ver')) : null,
    st.owedExpenses().length ? h('button', { class: 'strip' + (st.owedExpenses().some((x) => x.payAt && x.payAt < st.ymd()) ? ' warn' : ''), onclick: () => { view = 'gastos'; nav.rerender(); } }, icon('euro'), `Por pagar: ${euro(sum(st.owedExpenses(), (x) => x.amount))}`, h('small', {}, 'Ver')) : null,
    noPrice || noCost ? h('p', { class: 'note-box' }, [noPrice ? plural(noPrice, 'venta sin importe', 'ventas sin importe') : '', noCost ? plural(noCost, 'gasto sin importe', 'gastos sin importe') : ''].filter(Boolean).join(' y ') + ': no cuentan hasta que lo pongáis.') : null,
    h('section', { class: 'card' }, h('h3', {}, `Mes a mes, ${year}`),
      h('div', { class: 'elegend' }, h('span', {}, h('i', { class: 'ekey in' }), 'Ingresos'), h('span', {}, h('i', { class: 'ekey out' }), 'Gastos')),
      h('div', { style: 'padding-top:14px' }, chart(months)),
      h('details', {}, h('summary', { class: 'muted' }, 'Ver en tabla'),
        h('div', { class: 'scrollx' }, h('table', { class: 'wt' }, h('thead', {}, h('tr', {}, ['Mes', 'Uds.', 'Ingresos', 'Gastos', 'Resultado'].map((x) => h('th', {}, x)))),
          h('tbody', {}, months.map((m, i) => h('tr', { onclick: () => { period = String(i + 1).padStart(2, '0'); nav.rerender(); } }, h('td', {}, MONTHS[i]), h('td', {}, String(m.units)), [m.income, m.out, m.result].map((n) => h('td', { style: 'text-align:right' }, euro(n)))))))))),
    h('div', { class: 'ecards' },
      cats.length ? card('En qué se ha gastado', cats.map((c) => line(c.k, euro(c.v), c.auto ? 'automático' : '', c.v / Math.max(cats[0].v, 1)))) : null,
      chans.length ? card('Dónde se ha vendido', chans.map((c) => line(c.k, euro(c.v), plural(c.n, 'unidad', 'unidades')))) : null,
      tops.length ? card('Lo más vendido', tops.map((c) => line(c.k, plural(c.n, 'unidad', 'unidades'), euro(c.v)))) : null,
      paid.length > 1 ? card('Quién ha pagado los gastos', paid.map((p) => line(st.payerName(p.k) || 'Otra persona', euro(p.v))), h('p', { class: 'hint' }, 'Solo los gastos en los que lo habéis indicado.')) : null,
      quarter && (t.vatIn || t.vatOut) ? card(`IVA, ${periodName()}`, line('De las ventas', euro(t.vatIn)), line('De los gastos', euro(t.vatOut)), line('Diferencia', euro(t.vatIn - t.vatOut)),
        h('p', { class: 'hint' }, 'Orientativo, para comparar con la gestoría. Solo cuentan los gastos con el IVA puesto; faltan el de las comisiones y el de las muestras.')) : null,
      card('Hacia la tienda propia', h('p', {}, lm.map((m) => `${m.name}: ${m.units}${m.now ? ' (en curso)' : ''}`).join(' · ')),
        h('p', { class: 'hint' }, reached ? `Habéis vendido ${goal()} unidades o más tres meses seguidos: es el umbral que os pusisteis para dar el paso.` : `El umbral que os pusisteis: ${goal()} unidades al mes, tres meses seguidos.`)),
      plats.length ? card(`Plataformas en ${year}`, plats.map((p) => { const n = st.allSales().filter((x) => x.channel === p.k && inPeriod(x.date, year, '')).length; return line(p.k, euro(p.v), plural(n, 'venta', 'ventas') + (n >= DAC7.sales || p.v > DAC7.amount ? ' · ya informa a Hacienda' : '')); }),
        h('p', { class: 'hint' }, `Cada plataforma informa a Hacienda de quien llega a ${DAC7.sales} ventas o pasa de ${DAC7.amount.toLocaleString('es-ES')} € al año. Que no informe no quita la obligación de declarar.`)) : null),
    h('p', { class: 'hint', style: 'margin-top:14px' }, 'Ingresos y gastos llevan IVA. Las muestras, las comisiones y los envíos de cada venta se suman solos. El material de las piezas cuenta al apuntar su compra, no al venderlas.'),
  ];
}

// ── Listas ─────────────────────────────────────────────────
function monthly(list, total, row) {
  const out = [];
  let cur = null, box = null;
  for (const x of list) {
    const k = String(x.date || '').slice(0, 7);
    if (k !== cur) {
      cur = k;
      box = h('div', { class: 'list' });
      out.push(h('div', { class: 'emonth' }, h('span', {}, `${MONTHS[+k.slice(5) - 1] || 'sin fecha'} ${k.slice(0, 4)}`), h('span', {}, euro(sum(list.filter((y) => String(y.date || '').slice(0, 7) === k), total)))), box);
    }
    box.append(row(x));
  }
  return out;
}
const amountEl = (x) => h('div', { class: 'row-qty' }, x.amount === null ? badge('Falta el importe', 'warn') : h('span', { style: 'font-weight:600;white-space:nowrap' }, st.fmtMoney(x.amount)));
function saleRow(x) {
  const w = st.getWork(x.workId);
  const cover = w ? st.coverOf(w) : null;
  return h('button', { class: 'row', 'data-pick': 's:' + x.id, onclick: () => openSale(x.id, () => nav.rerender()) },
    h('span', { class: 'ficon' }, h('span', { class: 'ph' }, icon('euro')), cover ? thumbImg(cover) : null),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, (x.units > 1 ? x.units + ' × ' : '') + saleName(x)),
      h('div', { class: 'row-sub' }, [day(x.date), st.soldAt(x), x.order ? 'pedido ' + x.order : '', x.owed ? 'sin cobrar' : ''].filter(Boolean).join(' · '))), amountEl(x));
}
function expenseRow(x) {
  const ph = x.sample ? st.samplePhotos(x.id)[0] : st.receiptsOf(x.id)[0];
  return h('button', { class: 'row', 'data-pick': (x.sample ? 'u:' : 'g:') + x.id, onclick: () => (x.sample ? openSample(x.id, () => nav.rerender()) : openExpense(x.id, () => nav.rerender())) },
    h('span', { class: 'ficon' }, h('span', { class: 'ph' }, icon(x.sample ? 'shirt' : 'file')), ph ? thumbImg(ph) : null),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x.concept || x.supplier || catName(x.cat)),
      h('div', { class: 'row-sub' }, [day(x.date), x.sample ? 'viene de Muestras' : catName(x.cat), x.owed ? 'sin pagar' : x.fixedId ? 'gasto fijo' : '', x.concept ? x.supplier : '', st.payerName(x.paidBy)].filter(Boolean).join(' · '))), amountEl(x));
}

// Lo que falta por pagar, arriba de los gastos y sea del mes que sea.
function toPay() {
  const l = st.owedExpenses();
  return !l.length ? null : h('section', { class: 'card', style: 'margin-top:12px' }, h('div', { class: 'cardhead' }, h('h3', {}, 'Por pagar'), h('b', {}, euro(sum(l, (x) => x.amount)))), l.map((x) => { const late = x.payAt && x.payAt < st.ymd(); return h('div', { class: 'row crow', 'data-pick': 'g:' + x.id },
    h('button', { class: 'crow-main', style: 'padding-left:12px', onclick: () => openExpense(x.id, () => nav.rerender()) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x.concept || x.supplier || catName(x.cat)), h('div', { class: 'row-sub' + (late ? ' bad' : '') }, x.payAt ? `${late ? 'había que pagarlo' : 'hay que pagarlo'} el ${day(x.payAt)}` : 'sin fecha de pago')), amountEl(x)),
    h('button', { class: 'btn small', onclick: () => { const undo = st.payExpense(x.id); nav.rerender(); toast('Pagado', { action: 'Deshacer', ms: 6000, onAction: undo }); } }, 'Pagado')); }));
}
export function renderEconomy(main) {
  const allS = st.allSales(), allX = spending();
  const years = [...new Set([new Date().getFullYear(), year, ...[...allS, ...allX].map((x) => +String(x.date || '').slice(0, 4)).filter(Boolean)])].sort((a, b) => b - a);
  const sales = allS.filter((x) => inPeriod(x.date)), spent = allX.filter((x) => inPeriod(x.date));
  const go = (v) => { view = v; nav.rerender(); };
  const direct = sum(sales, saleCost);
  const empty = (ic, title, text) => h('div', { class: 'empty' }, icon(ic), h('p', {}, h('b', {}, title)), h('p', {}, text));
  main.replaceChildren(...[
    h('div', { class: 'bar' },
      h('button', { class: 'btn primary', style: 'flex:1', onclick: newSale }, icon('plus'), 'Venta'),
      h('button', { class: 'btn', style: 'flex:1', onclick: newExpense }, icon('plus'), 'Gasto'),
      h('button', { class: 'icon-btn', title: 'Guardar como CSV', 'aria-label': 'Guardar como CSV', onclick: () => (view === 'ventas' ? saveCsv('ventas', salesCsv(sales)) : view === 'gastos' ? saveCsv('gastos', expensesCsv(spent)) : view === 'cobros' ? saveCsv('por-cobrar', salesCsv(st.owedSales())) : view === 'fijos' ? saveCsv('gastos-fijos', fixedText()) : view === 'cuentas' ? saveCsv('pagos-entre-vosotros', settlesText()) : download(`economia-${year}.csv`, monthsCsv(year), 'text/csv;charset=utf-8')) }, icon('download'))),
    !['resumen', 'ventas', 'gastos'].includes(view) ? null : h('div', { class: 'grid2', style: 'margin-top:10px' },
      select(years.map((y) => [y, String(y)]), year, { 'aria-label': 'Año', onchange: (e) => { year = +e.target.value; e.target.blur(); nav.rerender(); } }),
      select([['', 'Todo el año'], ...[1, 2, 3, 4].map((q) => ['q' + q, `${q}.º trimestre`]), ...MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m[0].toUpperCase() + m.slice(1)])], period, { 'aria-label': 'Periodo', onchange: (e) => { period = e.target.value; e.target.blur(); nav.rerender(); } })),
    h('div', { class: 'chips' }, [['resumen', 'Resumen'], ['ventas', 'Ventas', sales.length], ['gastos', 'Gastos', spent.length], ['cobros', 'Por cobrar', st.owedSales().length], ['fijos', 'Fijos'], ['cuentas', 'Cuentas']].map(([k, t, n]) => h('button', { class: 'chip' + (view === k ? ' on' : ''), onclick: () => go(k) }, t, n ? h('span', { class: 'n' }, String(n)) : null))),
    ...(view === 'ventas'
      ? sales.length ? monthly(sales, (x) => x.amount, saleRow) : [empty('euro', `Ninguna venta en ${periodName()}.`, 'Se apuntan solas con «Vendida una», en el producto, y al traer los pedidos de la tienda. También a mano, con el botón de arriba.')]
      : view === 'gastos'
        ? [toPay(), direct ? h('p', { class: 'muted', style: 'margin:10px 2px 0' }, `Aparte, ${euro(direct)} de comisiones, envíos y producción que ya están en las ventas.`) : null,
          ...(spent.length ? monthly(spent, (x) => x.amount, expenseRow) : [empty('file', `Ningún gasto en ${periodName()}.`, 'Material, herramientas, el puesto de una feria, cuotas… Lo que cuestan las muestras sale aquí solo.')])]
        : view === 'cobros' ? owedView() : view === 'fijos' ? fixedView() : view === 'cuentas' ? accountsView() : summary(sales, spent)),
  ].flat(Infinity).filter(Boolean));
}

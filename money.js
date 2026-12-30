// Economía, segunda parte: cobros pendientes, gastos fijos y cuentas entre los dos.
import * as st from './store.js';
import { EXPENSE_CATS, VATS, FIXED_EVERY } from './types.js';
import { openSale } from './economy.js';
import { h, icon, badge, field, inp, numInput, num, toggle, select, toast, openSheet, chips, suggestInput, nav } from './ui.js';

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const euro = (n) => st.fmtMoney(st.round(n) || 0);
const comma = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));
const day = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : 'sin fecha');
const readNum = (i) => { const n = num(i.value.trim()); return n === null || isNaN(n) ? null : n; };
const euros = (i) => h('div', { class: 'inline' }, i, h('span', { class: 'unit' }, '€'));
const saleName = (x) => { const w = st.getWork(x.workId); return [st.getVariant(x.variantId)?.code || x.code, w ? st.workTitle(w) : x.name, x.combo && st.getVariant(x.variantId) ? st.comboLabel(st.getVariant(x.variantId), x.combo) : ''].filter(Boolean).join(' · ') || 'Venta sin nombre'; };
const empty = (ic, title, text) => h('div', { class: 'empty' }, icon(ic), h('p', {}, h('b', {}, title)), h('p', {}, text));
const redraw = () => nav.rerender();

// ── Cobros pendientes ──────────────────────────────────────
export const owedTotal = () => st.round(st.sumBy(st.owedSales(), st.pendingOf));
const late = (x) => !!x.dueAt && x.dueAt < st.ymd();
export const lateCount = () => st.owedSales().filter(late).length;
export function collect(list, title, done) {
  let date = st.ymd(), to = st.people().length > 1 ? st.COMMON : '';
  const s = openSheet('Marcar como cobradas', () => {
    const d = inp({ type: 'date', value: date }); d.addEventListener('change', () => { date = d.value || date; });
    return [
      h('p', { style: 'margin-top:0' }, h('b', {}, title), `: ${plural(list.length, 'venta', 'ventas')}, ${euro(st.sumBy(list, st.pendingOf))}`),
      field('Fecha del cobro', d),
      st.people().length ? field('Quién lo ha recibido', chips(st.payers(), to, (p) => { to = p; }), 'Sirve para las cuentas entre los dos') : null,
      h('button', { class: 'btn block primary', onclick: () => { const undo = st.collectSales(list.map((x) => x.id), { date, to }); s.close(); toast('Cobro apuntado', { action: 'Deshacer', ms: 7000, onAction: undo }); done?.(); } }, 'Cobradas'),
    ];
  });
}
export function owedView() {
  const all = st.owedSales();
  const by = new Map();
  for (const x of all) { const k = st.soldAt(x) || 'Encargos y otras'; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  if (!all.length) return [empty('euro', 'No hay nada pendiente de cobrar.', 'Al apuntar una venta, enciende «Falta cobrarla» si el dinero aún no ha llegado. En Ajustes › Canales de venta se elige qué canales pagan más tarde: LaTostadora ya viene así.')];
  return [
    h('div', { class: 'estats two' },
      h('div', { class: 'estat' }, h('span', {}, 'Por cobrar'), h('b', {}, euro(owedTotal())), h('small', {}, plural(all.length, 'venta', 'ventas'))),
      h('div', { class: 'estat' }, h('span', {}, 'Con retraso'), h('b', {}, euro(st.sumBy(all.filter(late), st.pendingOf))), h('small', {}, plural(all.filter(late).length, 'venta', 'ventas')))),
    ...[...by].sort((a, b) => st.sumBy(b[1], st.pendingOf) - st.sumBy(a[1], st.pendingOf)).map(([k, list]) => h('section', { class: 'card' },
      h('div', { class: 'cardhead' }, h('h3', {}, k), h('b', {}, euro(st.sumBy(list, st.pendingOf)))),
      list.map((x) => h('button', { class: 'row srow', onclick: () => openSale(x.id, redraw) },
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, (x.units > 1 ? x.units + ' × ' : '') + saleName(x)), h('div', { class: 'row-sub' + (late(x) ? ' bad' : '') }, [`vendida el ${day(x.date)}`, x.dueAt ? `${late(x) ? 'tenía que llegar' : 'llega'} el ${day(x.dueAt)}` : '', +x.got ? `señal de ${euro(x.got)}` : ''].filter(Boolean).join(' · '))),
        h('div', { class: 'row-qty' }, x.amount === null ? badge('Falta el importe', 'warn') : h('span', { style: 'font-weight:600' }, euro(st.pendingOf(x)))))),
      h('button', { class: 'btn small', style: 'margin-top:10px', onclick: () => collect(list, k) }, icon('check'), list.length === 1 ? 'Cobrada' : 'Cobradas todas'))),
    h('p', { class: 'hint' }, 'En las plataformas ya va descontada su comisión. Estas ventas cuentan como ingreso en el mes en que se vendieron.'),
  ];
}
// Los campos del cobro dentro de la ficha de una venta.
export function owedFields(x, upd) {
  const got = numInput(comma(x.got)); got.addEventListener('change', () => upd({ got: readNum(got) }, true));
  const due = inp({ type: 'date', value: x.dueAt || '' }); due.addEventListener('change', () => upd({ dueAt: due.value }));
  const paid = inp({ type: 'date', value: x.paidAt || '' }); paid.addEventListener('change', () => upd({ paidAt: paid.value }));
  return [
    toggle('Falta cobrarla', !!x.owed, x.owed ? `Quedan por llegar ${euro(st.pendingOf(x))}` : 'El dinero ya ha llegado', (on) => upd(on ? { owed: true, paidAt: '' } : { owed: false, paidAt: st.ymd(), ...(x.paidTo || st.people().length < 2 ? {} : { paidTo: st.COMMON }) }, true)),
    x.owed ? h('div', { class: 'grid2', style: 'margin-top:10px' }, field('Señal ya cobrada', euros(got)), field('Cuándo se espera', due)) : x.paidAt ? h('div', { class: 'grid2', style: 'margin-top:10px' }, field('Cobrada el', paid)) : null,
    st.people().length > 1 && (!x.owed || +x.got) ? field(x.owed ? 'Quién tiene la señal' : 'Quién ha recibido el dinero', chips(st.payers(), x.paidTo || '', (p) => upd({ paidTo: p }))) : null,
  ];
}

// ── Gastos fijos ───────────────────────────────────────────
export function openFixed(id) {
  let self = false;
  const upd = (patch, again) => { self = true; st.fixedDb.update(id, patch); self = false; if (again) s.refresh(); };
  const s = openSheet('Gasto fijo', () => {
    const x = st.fixedDb.get(id);
    if (!x) { setTimeout(() => s.close(), 0); return []; }
    const amount = numInput(comma(x.amount)); amount.addEventListener('change', () => { const n = readNum(amount); upd({ amount: n === null ? null : st.round(n) }, true); });
    const date = (key) => { const i = inp({ type: 'date', value: x[key] || '' }); i.addEventListener('change', () => { if (key === 'start' && !i.value) { i.value = x.start; return; } upd({ [key]: i.value }, true); }); return i; };
    const notes = h('textarea', { class: 'inp' }, x.notes || ''); notes.addEventListener('change', () => upd({ notes: notes.value.trim() }));
    const miss = x.amount > 0 && !x.off ? st.missingFixed(x).length : 0, made = st.allExpenses().filter((e) => e.fixedId === id);
    return [
      field('Concepto', suggestInput(x.concept, [...new Set(st.allExpenses().map((e) => e.concept).filter(Boolean))], (v) => upd({ concept: v }), { placeholder: 'Alquiler del taller, dominio, gestoría…' })),
      h('div', { class: 'grid2' }, field('Importe (con IVA)', euros(amount)), field('Cada cuánto', select(FIXED_EVERY, x.every, { onchange: (e) => upd({ every: +e.target.value }, true) }))),
      h('div', { class: 'grid2' }, field('Desde', date('start'), 'Se repite ese día del mes'), field('Hasta', date('end'), 'Vacío: sin final')),
      miss ? h('p', { class: 'note-box' }, `Al cerrar se ${miss === 1 ? 'apuntará 1 gasto' : `apuntarán ${miss} gastos`}, desde el ${day(x.start)} hasta hoy.`) : null,
      field('Categoría', chips(EXPENSE_CATS.filter((c) => c[0] !== 'muestras'), x.cat, (c) => upd({ cat: c }))),
      h('div', { class: 'grid2' }, field('Proveedor', suggestInput(x.supplier, st.allSuppliers().map((y) => y.name).filter(Boolean), (v) => upd({ supplier: v }))), field('IVA', select([['', 'Sin indicar'], ...VATS], x.vat ?? '', { onchange: (e) => upd({ vat: e.target.value === '' ? null : +e.target.value }) }))),
      st.people().length ? field('Quién lo paga', chips(st.payers(), x.paidBy, (p) => upd({ paidBy: p }))) : null,
      field('Notas', notes),
      toggle('En pausa', !!x.off, 'No apunta más gastos hasta que lo quites', (on) => upd({ off: on }, true)),
      h('p', { class: 'hint' }, `Si cambia el precio, cámbialo aquí: vale para los siguientes. Los ${made.length} ya apuntados se corrigen en Gastos.`),
      h('button', { class: 'btn block danger', onclick: () => { const c = st.fixedDb.remove(id); s.close(); toast('Gasto fijo eliminado. Los ya apuntados se quedan.', { action: 'Deshacer', onAction: () => { st.fixedDb.restore(c); } }); } }, icon('trash'), 'Eliminar'),
    ];
  }, { live: true, sig: () => JSON.stringify(st.fixedDb.get(id)), onClose: () => {
    const x = st.fixedDb.get(id);
    if (x && !x.concept && x.amount === null) { st.fixedDb.remove(id); return redraw(); }
    if (x?.draft) st.fixedDb.update(id, { draft: false });
    const n = st.runFixed();
    if (x && (!x.concept || !(x.amount > 0))) toast('Falta el concepto o el importe: no apuntará nada hasta que lo pongas.', { ms: 6000 });
    else if (n) toast(n === 1 ? '1 gasto apuntado' : `${n} gastos apuntados`);
    redraw();
  } });
  const auto = s.auto; s.auto = () => (self ? s.seen() : auto());
}
export function fixedView() {
  const all = st.allFixed();
  const month = st.sumBy(all.filter((x) => !x.off && (!x.end || x.end >= st.ymd())), (x) => (+x.amount || 0) / Math.max(1, +x.every || 1));
  return [
    h('button', { class: 'btn block', onclick: () => openFixed(st.fixedDb.add().id) }, icon('plus'), 'Gasto fijo'),
    ...(all.length ? [
      h('p', { class: 'muted', style: 'margin:12px 2px 0' }, `Al mes, de media: ${euro(month)}. Al año: ${euro(month * 12)}.`),
      h('div', { class: 'list' }, all.map((x) => { const next = st.nextDue(x); return h('button', { class: 'row', onclick: () => openFixed(x.id) },
        h('span', { class: 'ficon' }, icon('history')),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x.concept || 'Sin concepto'), h('div', { class: 'row-sub' }, [st.everyName(x.every), x.off ? 'en pausa' : next ? 'próximo: ' + day(next) : 'terminado', st.payerName(x.paidBy)].filter(Boolean).join(' · '))),
        h('div', { class: 'row-qty' }, h('span', { style: 'font-weight:600;white-space:nowrap' }, x.amount === null ? '—' : euro(x.amount)))); })),
    ] : [empty('history', 'Ningún gasto fijo.', 'Alquiler, dominio, cuota de autónomos, seguros… Se apuntan solos en Gastos el día que toca.')]),
  ];
}

// ── Cuentas entre los dos ──────────────────────────────────
function openSettle(preset = {}, id = null) {
  const x0 = id ? st.settlesDb.get(id) : null;
  const ppl = st.people();
  const o = { date: st.ymd(), from: ppl[0]?.id || '', to: ppl[1]?.id || '', amount: null, notes: '', ...preset, ...(x0 || {}) };
  const s = openSheet(id ? 'Pago entre vosotros' : 'Apuntar un pago', () => {
    const amount = numInput(comma(o.amount)); amount.addEventListener('input', () => { o.amount = readNum(amount); });
    const date = inp({ type: 'date', value: o.date }); date.addEventListener('change', () => { o.date = date.value || o.date; });
    const notes = inp({ value: o.notes, placeholder: 'Bizum, efectivo…' }); notes.addEventListener('input', () => { o.notes = notes.value; });
    return [
      h('p', { class: 'muted', style: 'margin-top:0' }, 'Dinero que pasa de uno a otro, o a la cuenta común. No es un gasto ni un ingreso del negocio.'),
      field('Quién lo da', chips(st.payers(), o.from, (p) => { o.from = p; }, { allowNone: false })),
      field('Quién lo recibe', chips(st.payers(), o.to, (p) => { o.to = p; }, { allowNone: false })),
      h('div', { class: 'grid2' }, field('Cantidad', euros(amount)), field('Fecha', date)),
      field('Nota', notes),
      h('button', { class: 'btn block primary', onclick: () => {
        if (!(o.amount > 0)) return toast('Escribe la cantidad');
        if (!o.from || !o.to || o.from === o.to) return toast('Elige dos distintos');
        const { date: d, from, to, amount: a, notes: n } = o, rec = { date: d, from, to, amount: st.round(a), notes: n.trim() };
        if (id) st.settlesDb.update(id, rec); else st.settlesDb.add(rec);
        s.close(); redraw();
      } }, 'Guardar'),
      id ? h('button', { class: 'btn block danger', onclick: () => { const c = st.settlesDb.remove(id); s.close(); toast('Pago eliminado', { action: 'Deshacer', onAction: () => st.settlesDb.restore(c) }); } }, icon('trash'), 'Eliminar') : null,
    ];
  });
}
function splitSheet() {
  const ppl = st.people(), o = Object.fromEntries(Object.entries(st.splitOf()).map(([k, v]) => [k, st.round(v)]));
  const s = openSheet('Cómo se reparte', () => [
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Qué parte de los gastos (y de lo cobrado) le toca a cada uno.'),
    ppl.map((p) => { const i = numInput(comma(o[p.id])); i.addEventListener('change', () => { const n = readNum(i); o[p.id] = Math.max(0, Math.min(100, n || 0)); if (ppl.length === 2) o[ppl.find((q) => q.id !== p.id).id] = st.round(100 - o[p.id]); s.refresh(); }); return field(p.name, h('div', { class: 'inline' }, i, h('span', { class: 'unit' }, '%'))); }),
    h('button', { class: 'btn block primary', onclick: () => {
      if (Math.abs(st.sumBy(ppl, (p) => o[p.id]) - 100) > 0.01) return toast('Tiene que sumar 100 %');
      st.putSettings({ split: o }); s.close();
    } }, 'Guardar'),
  ]);
}
function noPayerSheet() {
  const s = openSheet('Gastos sin pagador', () => {
    const list = st.accounts().noPayer;
    if (!list.length) return h('p', { class: 'muted' }, 'Ya están todos.');
    return [h('p', { class: 'muted', style: 'margin-top:0' }, 'Di quién pagó cada uno para que cuente.'),
      list.slice(0, 60).map((x) => { const e = x.sample || x; return h('div', { class: 'prow' }, h('div', { class: 'cardhead' }, h('b', {}, x.sample ? 'Muestra de ' + (st.getWork(e.workId)?.name || 'una obra') : x.concept || x.supplier || 'Gasto'), h('span', {}, euro(x.amount))), h('div', { class: 'hint', style: 'margin-bottom:6px' }, day(x.sample ? e.ordered : x.date)),
        chips(st.payers(), '', (p) => { if (x.sample) st.updateSample(e.id, { paidBy: p }); else st.updateExpense(x.id, { paidBy: p }); s.refresh(); })); })];
  }, { onClose: redraw });
}
export function accountsView() {
  const ppl = st.people();
  if (ppl.length < 2) return [empty('euro', 'Hacen falta dos personas.', 'Añádelas en Ajustes › Personas.')];
  const a = st.accounts(), sets = st.allSettles();
  const name = (id) => st.payerName(id) || 'Otra persona';
  return [
    h('section', { class: 'card balance' }, a.pays.length
      ? a.pays.map((p) => [h('p', { style: 'margin:0' }, h('b', {}, name(p.from)), ' le debe a ', h('b', {}, name(p.to))), h('div', { class: 'big' }, euro(p.amount)), h('button', { class: 'btn small', onclick: () => openSettle({ from: p.from, to: p.to, amount: p.amount }) }, icon('check'), 'Apuntar que está pagado')])
      : [h('p', { style: 'margin:0' }, h('b', {}, 'Estáis en paz.')), h('p', { class: 'hint' }, 'Cada uno ha puesto lo que le toca.')]),
    a.noPayer.length ? h('button', { class: 'strip warn', onclick: noPayerSheet }, icon('flag'), `${plural(a.noPayer.length, 'gasto sin pagador', 'gastos sin pagador')}`, h('small', {}, euro(st.sumBy(a.noPayer, (x) => x.amount)) + ' sin contar')) : null,
    h('div', { class: 'ecards' }, a.list.map((x) => h('section', { class: 'card' }, h('h3', {}, h('span', { class: 'who', style: `background:${x.color};display:inline-block;margin-right:6px` }), x.name),
      [['Ha pagado de su bolsillo', x.paid], ['Ha cobrado de ventas', -x.got], x.gave ? ['Ha dado al otro', x.gave] : null, x.received ? ['Ha recibido del otro', -x.received] : null, [`Le toca (${st.fmtNum(a.split[x.id])} %)`, -x.share]].filter(Boolean).map(([t, n]) => h('div', { class: 'eline' }, h('div', {}, h('span', {}, t), h('b', {}, euro(n))))),
      h('div', { class: 'eline' }, h('div', {}, h('b', {}, x.net >= 0 ? 'A su favor' : 'Debe'), h('b', {}, euro(Math.abs(x.net)))))))),
    h('div', { class: 'btn-row' }, h('button', { class: 'btn small', onclick: () => openSettle() }, icon('plus'), 'Apuntar un pago'), h('button', { class: 'btn small', onclick: splitSheet }, `Reparto: ${ppl.map((p) => `${st.fmtNum(a.split[p.id])} %`).join(' / ')}`)),
    sets.length ? [h('h3', {}, 'Pagos entre vosotros'), h('div', { class: 'list' }, sets.map((x) => h('button', { class: 'row srow', onclick: () => openSettle({}, x.id) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${name(x.from)} a ${name(x.to)}`), h('div', { class: 'row-sub' }, [day(x.date), x.notes].filter(Boolean).join(' · '))), h('b', {}, euro(x.amount)))))] : null,
    h('p', { class: 'hint', style: 'margin-top:14px' }, 'Cuenta todo lo apuntado, de siempre. Lo que paga o cobra la cuenta común no entra. Las comisiones y los envíos de cada venta tampoco: si alguno los pone de su bolsillo, apuntadlos como gasto.'),
  ].flat(Infinity);
}
export function settlesCsv(csv, cq, cn) { return csv(['Fecha', 'De', 'A', 'Importe', 'Notas'], st.allSettles().map((x) => [cq(x.date), cq(st.payerName(x.from)), cq(st.payerName(x.to)), cn(x.amount), cq(x.notes)])); }
export function fixedCsv(csv, cq, cn) { return csv(['Concepto', 'Cada cuánto', 'Importe', 'IVA %', 'Desde', 'Hasta', 'En pausa', 'Proveedor', 'Lo paga', 'Notas'], st.allFixed().map((x) => [cq(x.concept), cq(st.everyName(x.every)), cn(x.amount), cn(x.vat), cq(x.start), cq(x.end), cq(x.off ? 'sí' : 'no'), cq(x.supplier), cq(st.payerName(x.paidBy)), cq(x.notes)])); }

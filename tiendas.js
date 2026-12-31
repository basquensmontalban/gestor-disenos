// Pestaña Tiendas: las tiendas físicas donde se venden vuestras cosas. Las cuentas están en outlets.js.
import * as st from './store.js';
import { OUTLET_STATES as STATES, OUTLET_DEALS as DEALS, OUTLET_KINDS as KINDS, OUTLET_SPACES as SPACES, OUTLET_EXTRA as EXTRA } from './types.js';
import { addPhotos, thumbImg, openPhoto } from './files.js';
import { openSale } from './economy.js';
import { collect, openFixed } from './money.js';
import { openStock } from './stock.js';
import { webUrl } from './suppliers.js';
import { openMenu } from './lists.js';
import { h, icon, badge, field, inp, numInput, num, toggle, select, toast, openSheet, chips, suggestInput, tagsInput, pickFiles, copyText, download, setKids, nav } from './ui.js';

const plural = (n, a, b) => `${st.fmtNum(n)} ${n === 1 ? a : b}`;
const has = (x) => x !== undefined && x !== null && x !== '';
const euro = (n) => st.fmtMoney(st.round(n) || 0);
const comma = (n) => (has(n) ? String(n).replace('.', ',') : '');
const readNum = (i) => { const n = num(i.value.trim()); return n === null || isNaN(n) || n < 0 ? null : n; };
const day = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: String(d).slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' }) : 'sin fecha');
const nameIn = (list, id) => list.find((x) => x[0] === id)?.[1] || '';
const STATE_CLS = { activa: 'ok', hablando: 'warn', cerrada: 'bad' };
const units = (n) => plural(n, 'pieza', 'piezas');
const prodName = (vid, combo) => { const v = st.getVariant(vid), w = v && st.getWork(v.workId); return v ? [w ? st.workTitle(w) : v.code, v.label ? `${v.supportName} ${v.label}` : v.supportName, combo ? st.comboLabel(v, combo) : ''].filter(Boolean).join(' · ') : 'Un producto que ya no está'; };
const lineName = (l) => (l.variantId ? prodName(l.variantId, l.combo) : l.text || 'Sin nombre');
const coverOf = (vid) => { const v = st.getVariant(vid), w = v && st.getWork(v.workId); return v ? st.ownPhotos(vid)[0] || (w && st.coverOf(w)) || null : null; };
const pic = (vid, ic = 'image') => { const f = vid && coverOf(vid); return h('span', { class: 'ficon' }, h('span', { class: 'ph' }, icon(ic)), f ? thumbImg(f) : null); };
const stat = (label, value, sub) => h('div', { class: 'estat' }, h('span', {}, label), h('b', {}, value), h('small', {}, sub || ' '));
const line = (name, value, sub, share) => h('div', { class: 'eline' }, h('div', {}, h('span', {}, name, sub ? h('small', {}, ' · ' + sub) : null), h('b', {}, value)), share === undefined ? null : h('div', { class: 'ebar' }, h('i', { style: `width:${Math.max(0, Math.min(100, share * 100))}%` })));
const empty = (ic, title, text, ...kids) => h('div', { class: 'empty' }, icon(ic), h('p', {}, h('b', {}, title)), h('p', {}, text), kids);
const nothing = (text) => h('p', { class: 'muted' }, text);

// ── Elegir productos y cantidades ──────────────────────────
// rows: [{ variantId, combo, sub, max }] · picked: Map de clave a cantidad · onNums(): ha cambiado alguna
const keyOf = (r) => `${r.variantId}|${r.combo || ''}`;
function qtyRow(r, picked, onNums, value) {
  const k = keyOf(r), sub = h('div', { class: 'row-sub' }), i = inp({ type: 'text', inputmode: 'numeric', value: value ? value.get(k) ?? '' : picked.get(k) || '', placeholder: '0', 'aria-label': `Cantidad de ${prodName(r.variantId, r.combo)}` });
  const map = value || picked;
  const paint = () => { sub.textContent = r.sub(map.get(k)); el.classList.toggle('on', map.has(k) && (value || map.get(k) > 0)); };
  const put = (n, write = true) => { if (n === null || (!value && !n)) map.delete(k); else map.set(k, n); if (write) i.value = map.get(k) ?? ''; paint(); onNums(); };
  i.addEventListener('input', () => { const n = readNum(i); put(n === null ? null : Math.round(n), false); });
  i.addEventListener('focus', () => i.select());
  const el = h('div', { class: 'qrow' }, pic(r.variantId), h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, prodName(r.variantId, r.combo)), sub),
    h('div', { class: 'qstep' }, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Una menos', onclick: () => put(Math.max(0, (map.get(k) ?? r.start ?? 0) - 1)) }, icon('minus')), i, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Una más', onclick: () => put((map.get(k) ?? r.start ?? 0) + 1) }, icon('plus'))));
  paint();
  return el;
}
// Todo lo que se puede llevar o pedir: cada producto y, si tiene variantes, cada una.
function allChoices() {
  return st.works().filter((w) => !st.isPersonal(w) && !['descartada'].includes(w.dest)).flatMap((w) => st.variantsOf(w.id)).filter((v) => v.state !== 'Retirada')
    .flatMap((v) => (st.hasOpts(v) ? st.combosOf(v).map((c) => ({ variantId: v.id, combo: c.key, v })) : [{ variantId: v.id, combo: '', v }]));
}
// Lista con buscador: primero lo elegido, luego lo que ya está allí, luego lo que tenéis.
function choiceList(picked, onNums, { there = new Map(), subOf }) {
  const all = allChoices(), box = h('div'), q = h('input', { type: 'search', placeholder: 'Buscar por nombre o código…', autocomplete: 'off' });
  const score = (r) => (picked.get(keyOf(r)) ? 8 : 0) + (there.get(keyOf(r)) ? 4 : 0) + (+r.v.qty > 0 ? 2 : 0) + (r.v.onDemand ? 1 : 0);
  const order = all.map((r) => [score(r), r]).sort((a, b) => b[0] - a[0] || String(a[1].v.code).localeCompare(String(b[1].v.code), 'es', { numeric: true })).map((x) => x[1]);
  let max = 40;
  const fill = () => {
    const t = st.norm(q.value).split(/\s+/).filter(Boolean), l = order.filter((r) => { const s = st.norm(`${r.v.code} ${prodName(r.variantId, r.combo)}`); return t.every((x) => s.includes(x)); });
    setKids(box, l.slice(0, max).map((r) => qtyRow({ ...r, sub: subOf(r) }, picked, onNums)), l.length > max ? h('button', { class: 'btn block', onclick: () => { max += 60; fill(); } }, `Ver más (${l.length - max})`) : null, !l.length ? nothing(all.length ? 'Ningún producto coincide.' : 'Todavía no hay productos. Se crean en cada diseño, en «Productos».') : null);
  };
  q.addEventListener('input', () => { max = 40; fill(); });
  fill();
  return [h('div', { class: 'search', style: 'margin-bottom:10px' }, icon('search'), q), box];
}
const linesOf = (picked) => [...picked].filter(([, n]) => n > 0).map(([k, n]) => { const [variantId, combo] = k.split('|'); return { variantId, combo, n }; });
const priceOf = (l) => { const v = st.getVariant(l.variantId); return v ? st.rowPrice({ v, combo: l.combo }) : null; };

// ── Nota de entrega ────────────────────────────────────────
function noteText(o, trip) {
  const l = trip.lines.map((x) => ({ x, p: priceOf(x) })), n = st.sumBy(l, (y) => y.x.n), tot = st.sumBy(l, (y) => (y.p || 0) * y.x.n);
  return [trip.out ? `Recogida de ${o.name}` : `Entrega en ${o.name}`, day(trip.date), '',
    ...l.map(({ x, p }) => `${st.fmtNum(x.n)} × ${prodName(x.variantId, x.combo)}${st.getVariant(x.variantId)?.code ? ` (${st.getVariant(x.variantId).code})` : ''}${p === null ? '' : ` · ${euro(p)}`}`), '',
    `Total: ${units(n)}${tot ? `, ${euro(tot)} a precio de venta con IVA` : ''}`,
    trip.out ? '' : st.isFirm(o) ? (has(o.pct) ? `Descuento para la tienda: ${st.fmtNum(o.pct)} %` : '') : o.deal === 'alquiler' ? '' : `En depósito${has(o.pct) ? `. Comisión de la tienda: ${st.fmtNum(o.pct)} %` : ''}`, o.terms || ''].filter((x, i, a) => x || (a[i - 1] && i < a.length - 1)).join('\n').trim();
}
function openNote(oid, trip) {
  const o = st.getOutlet(oid), text = noteText(o, trip), a = h('textarea', { class: 'inp', style: 'min-height:260px' }, text);
  openSheet(trip.out ? 'Recogida' : 'Nota de entrega', () => [
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Para enviarla a la tienda o imprimirla. Lo que cambies aquí no toca las cuentas.'), a,
    h('div', { class: 'btn-row', style: 'margin-top:10px' },
      h('button', { class: 'btn primary', onclick: async () => toast(await copyText(a.value) ? 'Copiada' : 'No se ha podido copiar') }, icon('copy'), 'Copiar'),
      navigator.share ? h('button', { class: 'btn', onclick: () => navigator.share({ text: a.value }).catch(() => {}) }, 'Compartir') : null,
      h('button', { class: 'btn', onclick: () => download(`entrega-${st.norm(o.name).replace(/[^a-z0-9]+/g, '-')}-${trip.date}.txt`, '\ufeff' + a.value.replace(/\n/g, '\r\n'), 'text/plain;charset=utf-8') }, icon('download'), 'Guardar')),
  ]);
}

// ── Llevar productos ───────────────────────────────────────
function deliverSheet(oid, { orderId = null, onDone } = {}) {
  const o0 = st.getOutlet(oid), firm = st.isFirm(o0), order = orderId && st.ordersDb.get(orderId), picked = new Map(), there = new Map(st.outletStock(o0).map((r) => [r.key, r.n]));
  if (order) for (const l of order.lines) if (l.variantId && st.linePending(l)) { const k = keyOf(l); picked.set(k, (picked.get(k) || 0) + st.linePending(l)); }
  const loose = order ? order.lines.filter((l) => !l.variantId && st.linePending(l)) : [];
  let date = st.ymd(), note = '';
  const foot = h('p', { class: 'note-box soft' }), go = h('button', { class: 'btn block primary', style: 'position:sticky;bottom:0' });
  const hand = new Map(), handOf = (r) => { const k = keyOf(r); if (!hand.has(k)) hand.set(k, st.atHand(r.variantId, r.combo)); return hand.get(k); };
  const paint = () => {
    const l = linesOf(picked), n = st.sumBy(l, (x) => x.n), free = st.spaceUse(st.getOutlet(oid)).free, miss = st.sumBy(l, (x) => Math.max(0, x.n - handOf(x)));
    const tot = st.sumBy(l, (x) => (priceOf(x) || 0) * x.n);
    foot.hidden = !n; go.disabled = !n;
    setKids(foot, h('b', {}, units(n)), tot ? `, ${euro(firm ? st.outletGross(o0, tot) : tot)}${firm ? ' a cobrar' : ' a precio de venta'}` : '', '. ',
      miss ? `${plural(miss, 'no está', 'no están')} en vuestras existencias: se apuntará que ${miss === 1 ? 'la habéis hecho o recibido' : 'las habéis hecho o recibido'} ahora. ` : '', free !== null && n > free ? h('span', { class: 'err' }, `En la tienda solo caben ${st.fmtNum(Math.max(0, free))} más.`) : '');
    go.textContent = firm ? `Apuntar la venta de ${units(n)}` : `Llevar ${units(n)}`;
  };
  go.onclick = () => {
    const lines = linesOf(picked), r = st.deliver(oid, lines, { date, note: note.trim(), orderId });
    s.close(); onDone?.();
    toast(firm ? 'Venta a la tienda apuntada' : 'Entrega apuntada', { ms: 9000, action: 'Deshacer', onAction: () => { r.undo(); onDone?.(); } });
    toast('Hay una nota para la tienda', { ms: 9000, action: 'Nota de entrega', onAction: () => { const t = st.outletTrips(st.getOutlet(oid)).find((x) => x.key === r.batch); if (t) openNote(oid, t); } });
  };
  const s = openSheet(`Llevar a ${o0.name || 'la tienda'}`, () => {
    const d = inp({ type: 'date', value: date }); d.addEventListener('change', () => { date = d.value || date; });
    const nt = inp({ value: note, placeholder: 'Opcional' }); nt.addEventListener('input', () => { note = nt.value; });
    paint();
    return [
      h('p', { class: 'muted', style: 'margin-top:0' }, firm ? 'La tienda las compra: salen de vuestras existencias y quedan como una venta sin cobrar.' : 'Siguen siendo vuestras: cambian de sitio en Existencias y se descuentan cuando la tienda os diga qué ha vendido.'),
      h('div', { class: 'grid2' }, field('Fecha', d), field('Nota', nt)),
      loose.length ? h('p', { class: 'note-box' }, `Del pedido, esto no es un producto de la app: ${loose.map((l) => `${st.linePending(l)} × ${l.text}`).join(', ')}. Márcalo a mano en el pedido.`) : null,
      choiceList(picked, paint, { there, subOf: (r) => () => [`tenéis ${st.fmtNum(handOf(r))}`, there.get(keyOf(r)) ? `allí hay ${st.fmtNum(there.get(keyOf(r)))}` : ''].filter(Boolean).join(' · ') }),
      foot, go,
    ];
  }, { cls: 'wide' });
}

// ── Lo vendido y lo que vuelve ─────────────────────────────
// mode: 'venta' (la tienda dice qué ha vendido) o 'vuelta' (traéis piezas a casa)
function countSheet(oid, mode, { onDone } = {}) {
  const o = st.getOutlet(oid), rows = st.outletStock(o).filter((r) => r.n > 0), sell = mode === 'venta', picked = new Map(), left = new Map();
  let how = 'vendido', date = st.ymd(), paid = false, paidTo = st.people().length > 1 ? st.COMMON : '', to = '', due = st.payDate(o);
  const foot = h('p', { class: 'note-box soft' }), go = h('button', { class: 'btn block primary', style: 'position:sticky;bottom:0' });
  const lines = () => (how === 'queda' ? rows.filter((r) => left.has(r.key)).map((r) => ({ variantId: r.v.id, combo: r.combo, n: Math.max(0, r.n - left.get(r.key)) })).filter((l) => l.n) : linesOf(picked));
  const paint = () => {
    const l = lines(), n = st.sumBy(l, (x) => x.n), tot = st.sumBy(l, (x) => (priceOf(x) || 0) * x.n), fee = st.outletFee(o, tot), none = l.filter((x) => priceOf(x) === null).length, over = l.filter((x) => x.n > (rows.find((r) => r.key === keyOf(x))?.n || 0)).length;
    foot.hidden = !n; go.disabled = !n;
    setKids(foot, h('b', {}, units(n)), sell ? [`: ${euro(tot)}`, fee ? ` menos ${euro(fee)} de comisión` : '', '. ', h('b', {}, `${paid ? 'Os han pagado' : 'Os tienen que pagar'} ${euro(tot - fee)}.`)] : ' vuelven.', none ? ` ${plural(none, 'producto no tiene', 'productos no tienen')} precio: pon el importe en la venta.` : '', over ? h('span', { class: 'err' }, ` En ${plural(over, 'producto', 'productos')} hay más de lo que consta en la tienda.`) : '');
    go.textContent = sell ? `Apuntar ${units(n)} vendidas`.replace('1 pieza vendidas', '1 pieza vendida') : `Traer ${units(n)}`;
  };
  go.onclick = () => {
    if (!sell) {
      const bad = lines().some((l) => st.homeOf(l.variantId) === st.outletPlace(o));
      if (bad && !to.trim()) return toast('Escribe adónde van: el sitio habitual de alguna es la propia tienda', { ms: 6000 });
      if (to.trim() === st.outletPlace(o)) return toast('Elige otro sitio');
    }
    const r = sell ? st.settle(oid, lines(), { date, paid, paidTo, due: paid ? '' : due }) : st.takeBack(oid, lines(), { date, to: to.trim() });
    s.close(); onDone?.();
    toast(sell ? 'Ventas apuntadas' : 'Han vuelto', { ms: 7000, action: 'Deshacer', onAction: () => { r.undo(); onDone?.(); } });
  };
  const s = openSheet(sell ? `Vendido en ${o.name || 'la tienda'}` : `Traer de ${o.name || 'la tienda'}`, () => {
    if (!rows.length) return nothing('Ahora mismo no consta ninguna pieza en esta tienda. Apunta primero lo que habéis llevado.');
    const d = inp({ type: 'date', value: date }); d.addEventListener('change', () => { date = d.value || date; if (!paid && has(o.payDays)) { due = st.payDate(o, date); s.refresh(); } });
    const du = inp({ type: 'date', value: due }); du.addEventListener('change', () => { due = du.value; });
    paint();
    return [
      sell ? field('Qué vas a escribir', chips([['vendido', 'Lo que han vendido'], ['queda', 'Lo que queda allí']], how, (v) => { how = v; s.refresh(); }, { allowNone: false }), how === 'queda' ? 'Lo que falte cuenta como vendido. Deja en blanco los productos que no hayas contado.' : null) : null,
      rows.map((r) => qtyRow({ variantId: r.v.id, combo: r.combo, start: how === 'queda' ? r.n : 0, sub: (n) => [`allí hay ${st.fmtNum(r.n)}`, how === 'queda' && has(n) ? (n > r.n ? 'hay más de lo que consta' : `vendidas ${st.fmtNum(r.n - n)}`) : '', sell && rowMoney(r)].filter(Boolean).join(' · ') }, picked, paint, how === 'queda' ? left : null)),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn small', onclick: () => { if (how === 'queda') rows.forEach((r) => left.set(r.key, 0)); else rows.forEach((r) => picked.set(r.key, r.n)); s.refresh(); } }, sell ? 'Se ha vendido todo' : 'Todas')),
      h('div', { class: 'grid2', style: 'margin-top:12px' }, field('Fecha', d), !sell ? field('Adónde', suggestInput(to, st.allPlaces().filter((p) => p !== st.outletPlace(o)), (v) => { to = v; }, { placeholder: 'A su sitio habitual' })) : paid ? null : field('Cuándo pagan', du)),
      sell ? toggle('Ya lo han pagado', paid, 'Si no, queda en las cuentas pendientes de la tienda', (on) => { paid = on; s.refresh(); }) : null,
      sell && paid && st.people().length > 1 ? field('Quién ha recibido el dinero', chips(st.payers(), paidTo, (p) => { paidTo = p; })) : null,
      foot, go,
    ];
  }, { cls: 'wide' });
}
const rowMoney = (r) => { const p = st.rowPrice(r); return p === null ? 'sin precio' : euro(p); };

// ── Un pedido de la tienda ─────────────────────────────────
export function openOrder(id, onDone) {
  const upd = (patch) => st.ordersDb.update(id, patch);
  const setLine = (lid, patch) => upd({ lines: st.ordersDb.get(id).lines.map((l) => (l.id === lid ? { ...l, ...patch } : l)) });
  const s = openSheet('Pedido de la tienda', () => {
    const x = st.ordersDb.get(id), o = x && st.getOutlet(x.outletId);
    if (!x || !o) { setTimeout(() => s.close(), 0); return []; }
    const date = (key) => { const i = inp({ type: 'date', value: x[key] || '' }); i.addEventListener('change', () => { if (key === 'date' && !i.value) i.value = x.date; else upd({ [key]: i.value }); }); return i; };
    const notes = h('textarea', { class: 'inp', placeholder: 'Colores, para quién es, quién lo pidió…' }, x.notes || ''); notes.addEventListener('change', () => upd({ notes: notes.value.trim() }));
    const free = inp({ placeholder: 'Otra cosa que no está en la app', enterkeyhint: 'done' });
    const addFree = () => { const t = free.value.trim(); if (t) { upd({ lines: [...x.lines, { id: st.uid(), variantId: null, combo: '', text: t, n: 1, sent: 0 }] }); s.refresh(); } };
    free.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addFree(); } });
    const pend = st.orderPending(x);
    return [
      h('p', { style: 'margin-top:0' }, h('b', {}, o.name), ' ', x.closed ? badge('Cerrado') : x.lines.length && !pend ? badge('Entregado', 'ok') : pend ? badge(`Faltan ${st.fmtNum(pend)}`, 'warn') : null),
      h('div', { class: 'grid2' }, field('Pedido el', date('date')), field('Lo quieren para el', date('due'))),
      h('h3', {}, 'Qué piden'),
      x.lines.map((l) => {
        const have = l.variantId ? st.atHand(l.variantId, l.combo) : null, left = st.linePending(l), n = inp({ type: 'text', inputmode: 'numeric', value: l.n, 'aria-label': `Cuántas de ${lineName(l)}` });
        n.addEventListener('change', () => { const k = Math.round(readNum(n) || 0); if (k > 0) setLine(l.id, { n: k }); s.refresh(); });
        return h('div', { class: 'qrow' }, l.variantId ? pic(l.variantId) : h('span', { class: 'ficon' }, icon('edit')),
          h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, lineName(l)), h('div', { class: 'row-sub' + (left && have !== null && have < left ? ' bad' : '') }, [+l.sent ? `${st.fmtNum(l.sent)} entregadas` : '', !left ? 'completo' : have === null ? '' : have >= left ? `tenéis ${st.fmtNum(have)}` : have ? `tenéis ${st.fmtNum(have)}, faltan ${st.fmtNum(left - have)} por hacer` : 'por hacer'].filter(Boolean).join(' · '))),
          !l.variantId && left ? h('button', { class: 'btn small', onclick: () => { setLine(l.id, { sent: l.n }); s.refresh(); } }, 'Entregado') : null,
          h('div', { class: 'qstep one' }, n), h('button', { class: 'icon-btn', 'aria-label': `Quitar ${lineName(l)}`, onclick: () => { upd({ lines: x.lines.filter((y) => y.id !== l.id) }); s.refresh(); } }, icon('x')));
      }),
      !x.lines.length ? nothing('Todavía no hay nada.') : null,
      h('button', { class: 'btn block', style: 'margin:8px 0', onclick: () => pickLines(id, () => s.refresh()) }, icon('plus'), 'Añadir productos'),
      h('div', { class: 'ladd' }, free, h('button', { class: 'btn', onclick: addFree }, 'Añadir')),
      field('Notas', notes),
      pend && x.lines.some((l) => l.variantId && st.linePending(l)) ? h('button', { class: 'btn block primary', onclick: () => deliverSheet(x.outletId, { orderId: id, onDone: () => { s.refresh(); onDone?.(); } }) }, icon('truck'), 'Entregar') : null,
      h('div', { class: 'btn-row', style: 'margin-top:12px' },
        x.closed ? h('button', { class: 'btn small', onclick: () => { upd({ closed: '' }); s.refresh(); } }, 'Volver a abrir') : pend ? h('button', { class: 'btn small', onclick: () => { upd({ closed: st.ymd() }); s.refresh(); toast('Pedido cerrado: lo que falta ya no cuenta', { action: 'Deshacer', onAction: () => { upd({ closed: '' }); s.refresh(); } }); } }, 'Cerrar sin entregar lo que falta') : null,
        h('button', { class: 'btn small danger', onclick: () => { const c = st.ordersDb.remove(id); s.close(); toast('Pedido eliminado', { action: 'Deshacer', onAction: () => { st.ordersDb.restore(c); onDone?.(); } }); } }, icon('trash'), 'Eliminar')),
    ];
  }, { live: true, sig: () => JSON.stringify(st.ordersDb.get(id)), onClose: () => { const x = st.ordersDb.get(id); if (x && !x.lines.length && !x.notes) st.ordersDb.remove(id); onDone?.(); } });
}
function pickLines(id, onDone) {
  const x = st.ordersDb.get(id), o = st.getOutlet(x.outletId), picked = new Map(), there = new Map(st.outletStock(o).map((r) => [r.key, r.n]));
  const go = h('button', { class: 'btn block primary', style: 'position:sticky;bottom:0', onclick: () => {
    const lines = st.clone(st.ordersDb.get(id).lines);
    for (const l of linesOf(picked)) { const same = lines.find((y) => y.variantId === l.variantId && (y.combo || '') === l.combo); if (same) same.n = +same.n + l.n; else lines.push({ id: st.uid(), text: '', sent: 0, ...l }); }
    st.ordersDb.update(id, { lines }); s.close(); onDone?.();
  } });
  const paint = () => { const n = st.sumBy(linesOf(picked), (l) => l.n); go.disabled = !n; go.textContent = `Añadir ${units(n)}`; };
  const s = openSheet(`¿Qué pide ${o.name || 'la tienda'}?`, () => { paint(); return [choiceList(picked, paint, { there, subOf: (r) => () => [there.get(keyOf(r)) ? `allí hay ${st.fmtNum(there.get(keyOf(r)))}` : '', +r.v.qty > 0 ? `en total ${st.fmtNum(r.v.qty)}` : r.v.onDemand ? 'bajo demanda' : ''].filter(Boolean).join(' · ') || 'sin existencias' }), go]; }, { cls: 'wide' });
}
const newOrder = (oid, onDone) => { const x = st.ordersDb.add({ outletId: oid }); openOrder(x.id, onDone); pickLines(x.id, () => nav.rerender()); };
function orderRow(x, { shop = false, onDone } = {}) {
  const p = st.orderPending(x), late = p && x.due && x.due < st.ymd();
  return h('button', { class: 'row', onclick: () => openOrder(x.id, onDone) }, h('div', { class: 'row-main' },
    h('div', { class: 'row-title' }, shop ? st.getOutlet(x.outletId)?.name || 'Tienda' : x.lines.map((l) => `${l.n} × ${lineName(l)}`).join(', ') || 'Pedido vacío'),
    h('div', { class: 'row-sub' + (late ? ' bad' : '') }, [shop ? x.lines.filter(st.linePending).map((l) => `${st.linePending(l)} × ${lineName(l)}`).join(', ') : '', x.due && p ? `para el ${day(x.due)}` : `del ${day(x.date)}`].filter(Boolean).join(' · '))),
    x.closed ? badge('Cerrado') : p ? badge(`Faltan ${st.fmtNum(p)}`, 'warn') : badge('Entregado', 'ok'));
}

// ── Un espacio de la tienda ────────────────────────────────
function openSpace(oid, sid, onDone) {
  const get = () => (st.getOutlet(oid)?.spaces || []).find((x) => x.id === sid);
  const upd = (patch) => st.updateOutlet(oid, { spaces: st.getOutlet(oid).spaces.map((x) => (x.id === sid ? { ...x, ...patch } : x)) });
  const s = openSheet('Espacio', () => {
    const x = get();
    if (!x) { setTimeout(() => s.close(), 0); return []; }
    const n = (key, unit) => { const i = numInput(comma(x[key])); i.addEventListener('change', () => upd({ [key]: readNum(i) })); return h('div', { class: 'inline' }, i, h('span', { class: 'unit' }, unit)); };
    const name = inp({ value: x.name || '', placeholder: 'Balda de la entrada, pared del fondo…' }); name.addEventListener('change', () => upd({ name: name.value.trim() }));
    const notes = inp({ value: x.notes || '', placeholder: 'Hay enchufe, da el sol…' }); notes.addEventListener('change', () => upd({ notes: notes.value.trim() }));
    const kinds = [...new Set(st.types().flatMap((t) => (t.supports || []).filter((y) => !y.hidden).map((y) => y.name)))];
    return [
      field('Nombre', name), field('Clase', chips(SPACES, x.kind || '', (v) => upd({ kind: v }))),
      field('Cuántas piezas caben', n('cap', 'piezas'), 'Con esto la app dice cuánto sitio queda libre'),
      h('div', { class: 'grid3' }, field('Ancho', n('w', 'cm')), field('Alto', n('h', 'cm')), field('Fondo', n('d', 'cm'))),
      field('Para qué productos', tagsInput(x.fits || [], kinds, (v) => upd({ fits: v }), 'Camiseta, Lámina…'), 'Vacío: vale para todos'),
      field('Notas', notes),
      h('button', { class: 'btn block danger', onclick: () => { const old = st.getOutlet(oid).spaces; st.updateOutlet(oid, { spaces: old.filter((y) => y.id !== sid) }); s.close(); toast('Espacio eliminado', { action: 'Deshacer', onAction: () => { st.updateOutlet(oid, { spaces: [...st.getOutlet(oid).spaces, x] }); onDone?.(); } }); } }, icon('trash'), 'Eliminar'),
    ];
  }, { onClose: () => { const x = get(); if (x && !x.name && !x.kind && !has(x.cap) && !has(x.w) && !has(x.h) && !x.notes) st.updateOutlet(oid, { spaces: st.getOutlet(oid).spaces.filter((y) => y.id !== sid) }); onDone?.(); } });
}

// ── Ficha de una tienda ────────────────────────────────────
const PERIODS = [['', 'Desde siempre'], ['12', 'Último año'], ['3', 'Tres meses'], ['1', 'Último mes']];
const since = (p) => { if (!p) return ''; const d = new Date(); d.setMonth(d.getMonth() - +p); return st.ymd(d); };
let period = '';
const VIEWS = [['resumen', 'Resumen'], ['stock', 'Lo que hay'], ['pedidos', 'Pedidos'], ['cuentas', 'Cuentas'], ['ventas', 'Estadísticas'], ['espacio', 'Espacio y fotos'], ['ficha', 'Ficha']];

export function openOutlet(id, { go = 'resumen' } = {}) {
  let view = go;
  const again = () => s.refresh();
  const upd = (patch, redraw) => { st.updateOutlet(id, patch); if (redraw) again(); };
  const show = (v) => { view = v; again(); s.body.scrollTop = 0; };
  const shoot = async (capture) => { const f = await pickFiles('image/*', { multiple: !capture, capture }); if (f.length) { await addPhotos(f, { outletId: id }); again(); } };

  const summary = (o) => {
    const al = st.outletAlerts(o), ph = st.outletPhotos(id)[0], u = st.spaceUse(o), n = st.outletUnits(o), firm = st.isFirm(o), t = st.outletStats(o), still = st.stuck(o);
    return [
      ph ? h('button', { class: 'ocover', 'aria-label': 'Ver la foto del puesto', onclick: () => openPhoto(ph.id, { onChange: again }) }, thumbImg(ph)) : null,
      al.map((a) => h('button', { class: 'strip warn', onclick: () => show(a.go) }, icon('flag'), a.text, a.sub ? h('small', {}, a.sub) : null)),
      h('div', { class: 'estats' },
        firm ? stat('Nos ha comprado', st.fmtNum(t.units), units(t.units).replace(/^\S+ /, '')) : stat('Piezas allí', st.fmtNum(n), n ? euro(st.outletValue(o)) : 'ninguna'),
        stat('Nos deben', euro(st.outletDebt(o)), plural(st.outletOwed(o).length, 'venta', 'ventas')),
        stat('Sitio libre', u.free === null ? '—' : st.fmtNum(u.free), u.free === null ? 'sin medir' : `de ${st.fmtNum(u.cap)} piezas`)),
      h('div', { class: 'btn-row', style: 'margin:12px 0' },
        h('button', { class: 'btn primary', onclick: () => deliverSheet(id, { onDone: again }) }, icon('truck'), firm ? 'Venderles' : 'Llevar'),
        firm ? null : h('button', { class: 'btn', onclick: () => countSheet(id, 'venta', { onDone: again }) }, icon('euro'), 'Han vendido'),
        h('button', { class: 'btn', onclick: () => newOrder(id, again) }, icon('inbox'), 'Nos piden'),
        firm ? null : h('button', { class: 'btn', onclick: () => countSheet(id, 'vuelta', { onDone: again }) }, 'Traer de vuelta')),
      contactBtns(o),
      t.units ? h('section', { class: 'card' }, h('div', { class: 'cardhead' }, h('h3', {}, 'Lo que más se vende'), h('button', { class: 'linkbtn', onclick: () => show('ventas') }, 'Ver todo')), best(o, '').slice(0, 3).map((r) => line(prodName(r.v.id, r.combo), plural(r.sold, 'vendida', 'vendidas')))) : null,
      still.length ? h('button', { class: 'strip soft', onclick: () => show('ventas') }, icon('history'), `${plural(still.length, 'producto lleva', 'productos llevan')} ${st.outletStale()} días o más sin venderse`) : null,
      o.next || o.nextAt ? h('p', { class: 'note-box soft' }, h('b', {}, 'Próximo paso: '), [o.next, o.nextAt ? day(o.nextAt) : ''].filter(Boolean).join(', ')) : null,
      !ph ? h('div', { class: 'pgrid' }, photoAdd()) : null,
    ];
  };
  const photoAdd = () => [h('button', { class: 'pth add', onclick: () => shoot(true) }, icon('camera'), 'Foto'), h('button', { class: 'pth add', onclick: () => shoot(false) }, icon('images'), 'Galería')];
  const contactBtns = (o) => {
    const web = webUrl(o.web), mail = /^\S+@\S+\.\S+$/.test(o.email || '') ? o.email : '', phone = String(o.phone || '').replace(/[^\d+]/g, ''), where = [o.address, o.city].filter(Boolean).join(', ');
    const a = (href, ic, t) => h('a', { class: 'btn small', href, ...(/^http/.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }, icon(ic), t);
    return phone || mail || web || where ? h('div', { class: 'btn-row', style: 'margin:0 0 12px' }, phone ? a('tel:' + phone, 'phone', 'Llamar') : null, mail ? a('mailto:' + mail, 'msg', 'Correo') : null, o.address ? a('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(where), 'store', 'Cómo llegar') : null, web ? a(web, 'link', 'Web') : null) : null;
  };
  const best = (o, from) => st.outletRows(o, { from }).filter((r) => r.sold > 0).sort((a, b) => b.sold - a.sold || b.income - a.income);

  const stock = (o) => {
    const l = st.outletStock(o), trips = st.outletTrips(o), firm = st.isFirm(o);
    return [
      firm ? nothing('Esta tienda compra las piezas: dejan de ser vuestras al entregarlas, así que aquí solo salen las que tenga en depósito.') : null,
      l.length ? [h('p', { class: 'muted' }, `${units(st.outletUnits(o))}, ${euro(st.outletValue(o))} a precio de venta.`),
        h('div', { class: 'list' }, l.map((r) => { const d = st.stillDays(r), old = r.n > 0 && st.outletStale() && d >= st.outletStale(); return h('button', { class: 'row', 'data-pick': 'v:' + r.v.id, onclick: () => openStock(r.v.id, again) }, pic(r.v.id),
          h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, prodName(r.v.id, r.combo)), h('div', { class: 'row-sub' + (old ? ' bad' : '') }, [r.all ? plural(r.all, 'vendida', 'vendidas') : 'ninguna vendida', !d ? '' : `${plural(d, 'día', 'días')} sin venderse`].filter(Boolean).join(' · '))),
          h('div', { class: 'row-qty' + (r.n < 0 ? ' zero' : '') }, h('b', {}, st.fmtNum(r.n)), h('small', {}, rowMoney(r)))); }))] : firm ? null : empty('box', 'No hay ninguna pieza en la tienda.', 'Con «Llevar» se apunta lo que dejáis.'),
      h('div', { class: 'btn-row', style: 'margin-top:12px' }, h('button', { class: 'btn small primary', onclick: () => deliverSheet(id, { onDone: again }) }, icon('truck'), firm ? 'Venderles' : 'Llevar'), l.length ? [h('button', { class: 'btn small', onclick: () => countSheet(id, 'venta', { onDone: again }) }, 'Han vendido'), h('button', { class: 'btn small', onclick: () => countSheet(id, 'vuelta', { onDone: again }) }, 'Traer de vuelta')] : null),
      trips.length ? [h('h3', {}, 'Entregas y recogidas'), h('div', { class: 'list' }, trips.slice(0, 40).map((t) => h('button', { class: 'row srow', onclick: () => openNote(id, t) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${t.out ? 'Recogida' : 'Entrega'} del ${day(t.date)}`), h('div', { class: 'row-sub' }, t.lines.map((x) => `${st.fmtNum(x.n)} × ${prodName(x.variantId, x.combo)}`).join(', '))), h('div', { class: 'row-qty' }, units(st.sumBy(t.lines, (x) => x.n))), icon('chevron'))))] : null,
    ];
  };
  const orders = () => {
    const l = st.ordersOf(id);
    return [h('button', { class: 'btn block primary', onclick: () => newOrder(id, again) }, icon('plus'), 'Apuntar un pedido'), l.length ? h('div', { class: 'list', style: 'margin-top:12px' }, l.map((x) => orderRow(x, { onDone: again }))) : empty('inbox', 'Ningún pedido de esta tienda.', 'Apunta lo que os pidan. La app dice qué tenéis ya hecho y qué falta por hacer.')];
  };
  const money = (o) => {
    const owed = st.outletOwed(o), all = st.outletSales(o), t = st.outletStats(o), fixed = st.outletRentFixed(o);
    const row = (x) => h('button', { class: 'row srow', onclick: () => openSale(x.id, again) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${x.units > 1 ? x.units + ' × ' : ''}${x.variantId && st.getVariant(x.variantId) ? prodName(x.variantId, x.combo) : x.name || 'Venta'}`), h('div', { class: 'row-sub' + (x.owed && x.dueAt && x.dueAt < st.ymd() ? ' bad' : '') }, [day(x.date), x.owed ? (x.dueAt ? `pagan el ${day(x.dueAt)}` : 'sin cobrar') : x.paidAt ? `cobrada el ${day(x.paidAt)}` : 'cobrada', +x.fee ? `comisión ${euro(x.fee)}` : ''].filter(Boolean).join(' · '))),
      h('div', { class: 'row-qty' }, x.amount === null ? badge('Falta el importe', 'warn') : h('span', { style: 'font-weight:600' }, euro(x.owed ? st.pendingOf(x) : st.moneyIn(x)))));
    return [
      h('div', { class: 'estats' }, stat('Nos deben', euro(st.outletDebt(o)), plural(owed.length, 'venta', 'ventas')), stat('Ya cobrado', euro(st.sumBy(all.filter((x) => !x.owed), st.moneyIn) + st.sumBy(owed, (x) => x.got)), 'en total'), stat('Se han quedado', euro(t.fee), has(o.pct) && !st.isFirm(o) ? `${st.fmtNum(o.pct)} % de comisión` : 'de comisión')),
      owed.length ? [h('div', { class: 'cardhead', style: 'margin-top:14px' }, h('h3', {}, 'Pendiente de cobrar'), h('button', { class: 'btn small primary', onclick: () => collect(owed, o.name, again) }, icon('check'), owed.length > 1 ? 'Han pagado todo' : 'Lo han pagado')), h('div', { class: 'list' }, owed.map(row))] : all.length ? h('p', { class: 'note-box soft' }, 'No os deben nada.') : null,
      o.deal === 'alquiler' || has(o.rent) || fixed.length ? h('section', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'Alquiler del espacio'),
        fixed.length ? fixed.map((x) => h('button', { class: 'row srow', onclick: () => openFixed(x.id) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${euro(x.amount)}, ${st.everyName(x.every).toLowerCase()}`), h('div', { class: 'row-sub' }, x.off ? 'en pausa' : st.nextDue(x) ? 'próximo: ' + day(st.nextDue(x)) : 'terminado')), h('div', { class: 'row-qty' }, h('small', {}, `pagado ${euro(st.outletRentPaid(o))}`))))
          : [h('p', { class: 'muted' }, has(o.rent) ? `${euro(o.rent)} al mes. Todavía no se apunta solo en los gastos.` : 'Pon lo que pagáis al mes en la ficha.'), has(o.rent) ? h('button', { class: 'btn small', onclick: () => { const x = st.fixedDb.add({ concept: `Espacio en ${o.name}`, cat: 'otros', amount: +o.rent, outletId: id, ...(o.since && o.since <= st.ymd() ? { start: o.since } : {}) }); openFixed(x.id); } }, icon('plus'), 'Apuntarlo cada mes en Economía') : null]) : null,
      all.filter((x) => !x.owed).length ? [h('h3', {}, 'Cobradas'), h('div', { class: 'list' }, all.filter((x) => !x.owed).slice(0, 60).map(row))] : null,
      !all.length ? empty('euro', 'Todavía no hay ventas.', st.isFirm(o) ? 'Lo que os compren con «Venderles» sale aquí.' : 'Cuando la tienda os diga qué ha vendido, apúntalo con «Han vendido».') : null,
      h('p', { class: 'hint' }, 'Todo esto también está en Economía: no hay que apuntarlo dos veces.'),
    ];
  };
  const stats = (o) => {
    const from = since(period), t = st.outletStats(o, from), rows = st.outletRows(o, { from }), firm = st.isFirm(o), top = best(o, from), max = top[0]?.sold || 1;
    const kinds = new Map(); for (const r of rows) if (r.sold) { const k = kinds.get(r.v.supportName) || { n: 0, v: 0 }; k.n += r.sold; k.v += r.income; kinds.set(r.v.supportName, k); }
    const slow = rows.filter((r) => (firm ? r.sold > 0 : r.n > 0)).sort((a, b) => a.sold - b.sold || (st.stillDays(b) || 0) - (st.stillDays(a) || 0)).filter((r) => !top.slice(0, 3).includes(top.find((x) => x.key === r.key)) || rows.length > 6).slice(0, 8);
    const brought = st.sumBy(rows, (r) => r.brought - r.back), sold = st.sumBy(rows, (r) => r.all);
    return [
      h('div', { style: 'margin:8px 0 12px' }, select(PERIODS, period, { 'aria-label': 'Periodo', onchange: (e) => { period = e.target.value; e.target.blur(); again(); } })),
      h('div', { class: 'estats' }, stat(firm ? 'Compradas' : 'Vendidas', st.fmtNum(t.units), firm || !brought ? ' ' : `en total, ${Math.round((sold / brought) * 100)} % de lo llevado`), stat('En ventas', euro(t.income), 'con IVA'), stat('Nos queda', euro(t.net), [t.fee ? 'sin comisión' : '', t.rent ? 'sin alquiler' : ''].filter(Boolean).join(' ni ').replace('ni sin', 'ni') || 'con IVA')),
      t.units ? [
        h('section', { class: 'card' }, h('h3', {}, 'Mes a mes'), months(t.sales)),
        h('div', { class: 'ecards' },
          h('section', { class: 'card' }, h('h3', {}, firm ? 'Lo que más compran' : 'Lo que más se vende'), top.slice(0, 8).map((r) => line(prodName(r.v.id, r.combo), plural(r.sold, 'pieza', 'piezas'), euro(r.income), r.sold / max))),
          slow.length ? h('section', { class: 'card' }, h('h3', {}, firm ? 'Lo que menos compran' : 'Lo que menos se vende'), slow.map((r) => { const d = st.stillDays(r); return line(prodName(r.v.id, r.combo), r.sold ? plural(r.sold, 'pieza', 'piezas') : 'ninguna', [firm ? '' : `quedan ${st.fmtNum(r.n)}`, !d ? '' : `${plural(d, 'día', 'días')} sin ${firm ? 'comprarse' : 'venderse'}`].filter(Boolean).join(', '), r.sold / max); })) : null,
          kinds.size > 1 ? h('section', { class: 'card' }, h('h3', {}, 'Por tipo de producto'), [...kinds].sort((a, b) => b[1].n - a[1].n).map(([k, x], i, l) => line(k, plural(x.n, 'pieza', 'piezas'), euro(x.v), x.n / l[0][1].n))) : null)]
        : [empty('table', period ? 'Ninguna venta en ese tiempo.' : 'Todavía no hay ventas.', 'Las estadísticas salen solas de lo que apuntéis en «Han vendido».'),
          slow.length ? h('section', { class: 'card' }, h('h3', {}, 'Lo que lleva allí más tiempo'), slow.map((r) => line(prodName(r.v.id, r.combo), `quedan ${st.fmtNum(r.n)}`, plural(st.stillDays(r) || 0, 'día', 'días')))) : null],
    ];
  };
  const space = (o) => {
    const u = st.spaceUse(o), ph = st.outletPhotos(id);
    return [
      h('h3', { style: 'margin-top:0' }, 'Fotos del puesto'),
      h('div', { class: 'pgrid' }, ph.map((f, i) => h('button', { class: 'pth', 'aria-label': `Foto del ${day(st.ymd(new Date(f.c)))}`, onclick: () => openPhoto(f.id, { onChange: again }) }, h('span', { class: 'ph' }, icon('image')), thumbImg(f), h('span', { class: 'phase' }, day(st.ymd(new Date(f.c)))), !i && ph.length > 1 ? h('span', { class: 'star' }, icon('star')) : null)), photoAdd()),
      h('h3', {}, 'El espacio que tenemos'),
      u.free !== null ? h('p', { class: 'note-box soft' }, u.free > 0 ? [h('b', {}, `Caben ${st.fmtNum(u.free)} piezas más`.replace('Caben 1 piezas', 'Cabe 1 pieza')), ` de ${st.fmtNum(u.cap)}.`] : h('b', {}, 'Está lleno.'), u.loose ? ` ${plural(u.loose, 'pieza no cabe', 'piezas no caben')} en los espacios apuntados.` : '') : null,
      u.spaces.map(({ x, cap, used }) => h('button', { class: 'row', style: 'margin-bottom:8px', onclick: () => openSpace(id, x.id, again) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x.name || nameIn(SPACES, x.kind) || 'Espacio'),
        h('div', { class: 'row-sub' }, [x.name ? nameIn(SPACES, x.kind) : '', [x.w, x.h, x.d].filter(has).map(comma).join(' × ') + ([x.w, x.h, x.d].some(has) ? ' cm' : ''), (x.fits || []).join(', '), x.notes].filter(Boolean).join(' · ') || 'para cualquier producto'),
        cap ? h('div', { class: 'ebar', style: 'margin-top:6px' }, h('i', { style: `width:${Math.min(100, (used / cap) * 100)}%` })) : null),
      h('div', { class: 'row-qty' }, h('b', {}, cap === null ? st.fmtNum(used) : `${st.fmtNum(used)}/${st.fmtNum(cap)}`), h('small', {}, cap === null ? 'piezas' : used >= cap ? 'lleno' : `libres ${st.fmtNum(cap - used)}`)))),
      !u.spaces.length ? nothing('Apunta cada balda, pared o perchero con lo que cabe y la app dirá cuánto queda libre.') : null,
      h('button', { class: 'btn block', onclick: () => { const x = { id: st.uid(), name: '', kind: '', w: null, h: null, d: null, cap: null, fits: [], notes: '' }; st.updateOutlet(id, { spaces: [...(o.spaces || []), x] }); openSpace(id, x.id, again); } }, icon('plus'), 'Añadir un espacio'),
    ];
  };
  const form = (o) => {
    const text = (key, props = {}) => { const i = inp({ value: o[key] || '', ...props }); i.addEventListener('change', () => upd({ [key]: i.value.trim() })); return i; };
    const long = (key, props = {}) => { const i = h('textarea', { class: 'inp', style: 'min-height:64px', ...props }, o[key] || ''); i.addEventListener('change', () => upd({ [key]: i.value.trim() })); return i; };
    const number = (key, unit, int, redraw) => { const i = numInput(comma(o[key])); i.addEventListener('change', () => { const n = readNum(i); upd({ [key]: n === null ? null : int ? Math.round(n) : n }, redraw); }); return h('div', { class: 'inline' }, i, h('span', { class: 'unit' }, unit)); };
    const date = (key) => { const i = inp({ type: 'date', value: o[key] || '' }); i.addEventListener('change', () => upd({ [key]: i.value })); return i; };
    const name = inp({ value: o.name || '', placeholder: 'Nombre de la tienda' });
    name.addEventListener('change', () => {
      const n = name.value.trim(), twin = st.outletByName(n);
      if (!n) { name.value = o.name; return; }
      if (twin && twin.id !== id) { toast('Ya hay una tienda con ese nombre', { action: 'Abrirla', ms: 6000, onAction: () => openOutlet(twin.id) }); name.value = st.getOutlet(id).name; return; }
      st.nameOutlet(id, n); again();
    });
    const links = o.links || [], setLink = (lid, p) => upd({ links: st.getOutlet(id).links.map((l) => (l.id === lid ? { ...l, ...p } : l)) }, true);
    return [
      field('Nombre', name, 'También es su nombre como lugar en Existencias'),
      field('Situación', chips(STATES, o.state || '', (v) => upd({ state: v }))),
      field('Clase de tienda', chips(KINDS, o.kind || '', (v) => upd({ kind: v }))),
      h('div', { class: 'grid2' }, field('Próximo paso', text('next', { placeholder: 'Llamar, llevar muestras…' })), field('Cuándo', date('nextAt'), 'Ese día avisa')),
      h('h3', {}, 'El acuerdo'),
      field('Cómo trabajamos', chips(DEALS, o.deal, (v) => upd({ deal: v }, true), { allowNone: false }), { firme: 'Os compran las piezas y las venden ellos', alquiler: 'Pagáis por el sitio y lo que se vende es vuestro' }[o.deal] || 'Dejáis las piezas y os pagan lo que se vende'),
      h('div', { class: 'grid2' }, field(st.isFirm(o) ? 'Descuento que les hacemos' : 'Comisión de la tienda', number('pct', '%'), st.isFirm(o) ? 'Sobre el precio de venta' : 'Se resta sola de cada venta'), field('Alquiler del espacio', number('rent', '€/mes', false, true))),
      h('div', { class: 'grid2' }, field('Pagan a los', number('payDays', 'días', true), 'Para saber si se retrasan'), field('Pedido mínimo', text('minOrder'))),
      h('div', { class: 'grid2' }, field('Desde', date('since')), field('Hasta', date('until'), 'Avisa un mes antes')),
      field('Condiciones', long('terms', { placeholder: 'Quién paga si se rompe algo, cada cuánto se pasan cuentas…' })),
      field('Entregas', long('delivery', { placeholder: 'Qué días, por qué puerta, a quién…' })),
      h('h3', {}, 'Dónde está y con quién hablar'),
      h('div', { class: 'grid2' }, field('Dirección', text('address', { autocomplete: 'off' })), field('Población', suggestInput(o.city, [...new Set(st.allOutlets().map((x) => x.city).filter(Boolean))], (v) => upd({ city: v })))),
      field('Horario', long('hours')),
      h('div', { class: 'grid2' }, field('Persona de contacto', text('person')), field('Teléfono', text('phone', { type: 'tel', inputmode: 'tel' }))),
      h('div', { class: 'grid2' }, field('Correo', text('email', { type: 'email', inputmode: 'email' })), field('Web', text('web', { type: 'url', inputmode: 'url' }))),
      field('Redes sociales', text('social')),
      links.map((l) => {
        const a = inp({ value: l.label || '', placeholder: 'Qué es', 'aria-label': 'Qué es el enlace' }), b = inp({ value: l.url || '', type: 'url', inputmode: 'url', placeholder: 'Dirección', 'aria-label': 'Dirección del enlace' });
        a.addEventListener('change', () => setLink(l.id, { label: a.value.trim() })); b.addEventListener('change', () => setLink(l.id, { url: b.value.trim() }));
        return h('div', { class: 'slink' }, a, b, webUrl(l.url) ? h('a', { class: 'icon-btn', href: webUrl(l.url), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Abrir el enlace' }, icon('link')) : null, h('button', { class: 'icon-btn', 'aria-label': 'Quitar el enlace', onclick: () => upd({ links: st.getOutlet(id).links.filter((y) => y.id !== l.id) }, true) }, icon('x')));
      }),
      h('button', { class: 'linkbtn', onclick: () => upd({ links: [...links, { id: st.uid(), label: '', url: '' }] }, true) }, links.length ? 'Añadir otro enlace' : 'Añadir un enlace (contrato, catálogo…)'),
      h('h3', {}, 'Datos para la factura'),
      h('div', { class: 'grid2' }, field('Razón social', text('legal')), field('NIF o CIF', text('nif'))),
      EXTRA.filter((e) => !e.off || o.extra?.[e[0]]).map(([k, label]) => { const i = inp({ value: o.extra?.[k] || '' }); i.addEventListener('change', () => upd({ extra: { ...(st.getOutlet(id).extra || {}), [k]: i.value.trim() } })); return field(label, i); }),
      h('button', { class: 'linkbtn', onclick: () => openMenu('outExtra') }, 'Añadir otra casilla a las fichas'),
      field('Notas', long('notes', { placeholder: 'Qué público tiene, qué buscan, cómo ha ido…' })),
      h('button', { class: 'btn small danger', style: 'margin-top:14px', onclick: () => {
        const n = st.outletUnits(o), c = st.deleteOutlet(id);
        s.close();
        toast(n ? `Tienda eliminada. Sus ${units(n)} siguen en Existencias` : 'Tienda eliminada', { ms: 8000, action: 'Deshacer', onAction: () => { st.restoreOutlet(c); nav.rerender(); } });
      } }, icon('trash'), 'Eliminar la tienda'),
    ];
  };
  const s = openSheet('', (sh) => {
    const o = st.getOutlet(id);
    if (!o) { setTimeout(() => s.close(), 0); return []; }
    requestAnimationFrame(() => { const c = sh.body?.querySelector('.chips .chip.on'), p = c?.parentElement; if (p) p.scrollLeft = c.offsetLeft - p.offsetLeft - (p.clientWidth - c.offsetWidth) / 2; });
    sh.title.replaceChildren(o.name || 'Tienda nueva', ' ', o.state ? badge(nameIn(STATES, o.state), STATE_CLS[o.state] || '') : '');
    const nOrd = st.ordersOf(id).filter(st.orderPending).length;
    const nameless = !o.name;
    if (nameless) view = 'ficha';
    return [
      nameless ? h('p', { class: 'muted', style: 'margin-top:0' }, 'Pon el nombre para empezar. Lo demás se puede rellenar otro día.') : h('div', { class: 'chips', style: 'margin-top:-6px' }, VIEWS.map(([k, t]) => h('button', { class: 'chip' + (view === k ? ' on' : ''), onclick: () => show(k) }, t, k === 'pedidos' && nOrd ? h('span', { class: 'n warn' }, String(nOrd)) : null))),
      { resumen: summary, stock, pedidos: orders, cuentas: money, ventas: stats, espacio: space, ficha: form }[view](o),
    ];
  }, { cls: 'wide', live: true, sig: () => { const o = st.getOutlet(id); return o ? JSON.stringify([view, o, EXTRA, st.ordersOf(id), st.outletRows(o).map((r) => [r.key, r.n, r.all, r.v.u]), st.outletSales(o).map((x) => [x.id, x.u]), st.outletPhotos(id).map((f) => f.id), st.outletRentFixed(o).map((x) => x.u)]) : ''; }, onClose: () => {
    const x = st.getOutlet(id);
    if (x && !x.name && !['phone', 'email', 'address', 'city', 'person', 'notes'].some((k) => x[k])) st.deleteOutlet(id);
    nav.rerender();
  } });
  return s;
}
// Unidades vendidas en los doce últimos meses.
function months(sales) {
  const d = new Date(), l = [];
  for (let k = 11; k >= 0; k--) { const x = new Date(d.getFullYear(), d.getMonth() - k, 1), m = st.ymd(x).slice(0, 7); l.push({ x, n: st.sumBy(sales.filter((y) => String(y.date).startsWith(m)), (y) => y.units) }); }
  const max = Math.max(1, ...l.map((y) => y.n));
  return h('div', { class: 'obars', role: 'img', 'aria-label': 'Piezas vendidas cada mes: ' + l.map((y) => `${y.x.toLocaleDateString('es-ES', { month: 'long' })} ${y.n}`).join(', ') },
    l.map((y) => h('div', { title: `${y.x.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}: ${units(y.n)}` }, h('b', {}, y.n ? st.fmtNum(y.n) : ''), h('i', { style: `height:${(y.n / max) * 80}px` }), h('span', {}, y.x.toLocaleDateString('es-ES', { month: 'short' }).slice(0, 3)))));
}

// ── CSV ────────────────────────────────────────────────────
const cq = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const csv = (head, rows) => '\ufeff' + [head, ...rows].map((r) => r.map((x) => (typeof x === 'number' ? String(st.round(x)).replace('.', ',') : cq(x))).join(';')).join('\r\n');
export const outletsCsv = () => csv(['Tienda', 'Situación', 'Clase', 'Acuerdo', 'Comisión o descuento %', 'Alquiler al mes', 'Pagan a los (días)', 'Desde', 'Hasta', 'Piezas allí', 'Valor de venta', 'Caben', 'Sitio libre', 'Vendidas', 'En ventas', 'Comisión', 'Alquiler pagado', 'Nos queda', 'Nos deben', 'Dirección', 'Población', 'Horario', 'Contacto', 'Teléfono', 'Correo', 'Web', 'Redes', 'Razón social', 'NIF', 'Pedido mínimo', 'Condiciones', 'Entregas', 'Espacios', 'Enlaces', ...EXTRA.map((e) => e[1]), 'Próximo paso', 'Cuándo', 'Notas'],
  st.allOutlets().map((o) => { const u = st.spaceUse(o), t = st.outletStats(o); return [o.name, nameIn(STATES, o.state), nameIn(KINDS, o.kind), nameIn(DEALS, o.deal), o.pct ?? '', o.rent ?? '', o.payDays ?? '', o.since, o.until, st.outletUnits(o), st.outletValue(o), u.cap ?? '', u.free ?? '', t.units, t.income, t.fee, t.rent, t.net, st.outletDebt(o), o.address, o.city, o.hours, o.person, o.phone, o.email, o.web, o.social, o.legal, o.nif, o.minOrder, o.terms, o.delivery,
    (o.spaces || []).map((x) => [x.name || nameIn(SPACES, x.kind), has(x.cap) ? `caben ${x.cap}` : '', [x.w, x.h, x.d].filter(has).join('x')].filter(Boolean).join(', ')).join(' | '), (o.links || []).map((l) => [l.label, l.url].filter(Boolean).join(': ')).join(' | '), ...EXTRA.map((e) => o.extra?.[e[0]]), o.next, o.nextAt, o.notes]; }));
export const outletRowsCsv = () => csv(['Tienda', 'Código', 'Producto', 'Variante', 'Hay', 'Llevadas', 'Recogidas', 'Vendidas', 'En ventas', 'Primera entrega', 'Última venta', 'Precio con IVA'],
  st.allOutlets().flatMap((o) => st.outletRows(o).map((r) => [o.name, r.v.code, prodName(r.v.id, ''), r.combo ? st.comboLabel(r.v, r.combo) : '', r.n, r.brought, r.back, r.all, r.income, r.first, r.last, st.rowPrice(r) ?? ''])));
export const ordersCsv = () => csv(['Tienda', 'Pedido el', 'Para el', 'Producto', 'Código', 'Piden', 'Entregadas', 'Cerrado el', 'Notas'], st.allOutlets().flatMap((o) => st.ordersOf(o.id).flatMap((x) => x.lines.map((l) => [o.name, x.date, x.due, lineName(l), st.getVariant(l.variantId)?.code, +l.n, +l.sent || 0, x.closed, x.notes]))));

// ── Pestaña ────────────────────────────────────────────────
let tabView = 'tiendas', query = '', state = '';
function newOutlet(name = '') {
  const o = st.addOutlet({ name, state: name ? 'activa' : '' });
  openOutlet(o.id, { go: 'ficha' });
}
function shopRow(o) {
  const ph = st.outletPhotos(o.id)[0], n = st.outletUnits(o), debt = st.outletDebt(o), al = st.outletAlerts(o);
  return h('button', { class: 'row', 'data-pick': 't:' + o.id, onclick: () => openOutlet(o.id) }, h('span', { class: 'ficon big' }, h('span', { class: 'ph' }, icon('store')), ph ? thumbImg(ph) : null),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, o.name || 'Sin nombre'), h('div', { class: 'row-sub' }, [o.city, st.isFirm(o) ? 'compra las piezas' : n ? `${units(n)} allí` : 'sin piezas', debt ? `debe ${euro(debt)}` : ''].filter(Boolean).join(' · ')),
      h('div', { class: 'badges' }, o.state ? badge(nameIn(STATES, o.state), STATE_CLS[o.state] || '') : null, al.slice(0, 2).map((a) => badge(a.text, 'warn')))));
}
function ordersTab() {
  const d = st.demand(), l = st.openOrders();
  if (!l.length) return empty('inbox', 'Ningún pedido por preparar.', 'Lo que os pidan las tiendas se apunta en la ficha de cada una, con «Nos piden».');
  return [
    h('section', { class: 'card' }, h('h3', {}, 'Lo que piden entre todas'), d.map((r) => line(lineName(r), plural(r.n, 'pieza', 'piezas'), [r.from.map((x) => st.getOutlet(x)?.name).join(', '), !r.variantId ? '' : r.miss ? `faltan ${st.fmtNum(r.miss)} por hacer` : 'lo tenéis'].filter(Boolean).join(' · ')))),
    h('h3', {}, 'Pedidos'), h('div', { class: 'list' }, l.map((x) => orderRow(x, { shop: true, onDone: () => nav.rerender() })))];
}
function owedTab() {
  const l = st.allOutlets().map((o) => ({ o, n: st.outletDebt(o), late: st.sumBy(st.outletOwed(o).filter((x) => x.dueAt && x.dueAt < st.ymd()), st.pendingOf) })).filter((x) => st.outletOwed(x.o).length).sort((a, b) => b.n - a.n);
  if (!l.length) return empty('euro', 'Ninguna tienda os debe nada.', 'Lo que apuntéis con «Han vendido» queda aquí hasta que lo paguen.');
  return [h('div', { class: 'estats two' }, stat('Nos deben', euro(st.sumBy(l, (x) => x.n)), plural(l.length, 'tienda', 'tiendas')), stat('Con retraso', euro(st.sumBy(l, (x) => x.late)), ' ')),
    h('div', { class: 'list' }, l.map(({ o, n, late }) => h('button', { class: 'row', onclick: () => openOutlet(o.id, { go: 'cuentas' }) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, o.name), h('div', { class: 'row-sub' + (late ? ' bad' : '') }, late ? `${euro(late)} con retraso` : plural(st.outletOwed(o).length, 'venta', 'ventas'))), h('b', {}, euro(n)))))];
}
function compareTab(all) {
  const from = since(period), l = all.map((o) => ({ o, t: st.outletStats(o, from), n: st.outletUnits(o), free: st.spaceUse(o).free, top: st.outletRows(o, { from }).filter((r) => r.sold).sort((a, b) => b.sold - a.sold)[0] })).sort((a, b) => b.t.net - a.t.net || b.t.units - a.t.units);
  const m = new Map(); for (const { o } of l) for (const r of st.outletRows(o, { from })) { if (!r.sold && !(r.n > 0)) continue; const x = m.get(r.key) || { r, sold: 0, n: 0 }; x.sold += r.sold; x.n += Math.max(0, r.n); m.set(r.key, x); }
  const prods = [...m.values()].sort((a, b) => b.sold - a.sold), sold = prods.filter((x) => x.sold), few = [...prods].filter((x) => x.n > 0).sort((a, b) => a.sold - b.sold || b.n - a.n).filter((x) => !sold.slice(0, 3).includes(x)).slice(0, 8);
  const right = { style: 'text-align:right' };
  return [
    h('div', { style: 'margin-top:10px' }, select(PERIODS, period, { 'aria-label': 'Periodo', onchange: (e) => { period = e.target.value; e.target.blur(); nav.rerender(); } })),
    h('div', { class: 'scrollx', style: 'margin-top:12px' }, h('table', { class: 'wt' }, h('thead', {}, h('tr', {}, ['Tienda', 'Vendidas', 'En ventas', 'Nos queda', 'Allí hay', 'Sitio libre', 'Lo que más'].map((t, i) => h('th', i && i < 6 ? right : {}, t)))),
      h('tbody', {}, l.map(({ o, t, n, free, top }) => h('tr', { onclick: () => openOutlet(o.id, { go: 'ventas' }) }, h('td', {}, h('b', {}, o.name)), h('td', right, st.fmtNum(t.units)), h('td', right, euro(t.income)), h('td', right, h('b', {}, euro(t.net))), h('td', right, st.fmtNum(n)), h('td', right, free === null ? '—' : st.fmtNum(free)), h('td', {}, top ? prodName(top.v.id, top.combo) : '—')))))),
    h('p', { class: 'hint' }, '«Nos queda» es sin la comisión de la tienda ni el alquiler del espacio. No descuenta el material.'),
    h('div', { class: 'ecards' }, sold.length ? h('section', { class: 'card' }, h('h3', {}, 'Lo que más se vende en tiendas'), sold.slice(0, 8).map((x) => line(prodName(x.r.v.id, x.r.combo), plural(x.sold, 'pieza', 'piezas'), undefined, x.sold / sold[0].sold))) : null,
      few.length ? h('section', { class: 'card' }, h('h3', {}, 'Lo que menos'), few.map((x) => line(prodName(x.r.v.id, x.r.combo), x.sold ? plural(x.sold, 'pieza', 'piezas') : 'ninguna', `quedan ${st.fmtNum(x.n)}`))) : null)];
}
export function renderOutlets(main) {
  const all = st.allOutlets(), box = h('div'), loose = st.loosePlaces();
  const q = h('input', { type: 'search', placeholder: 'Buscar tienda o población…', value: query, autocomplete: 'off' });
  q.addEventListener('input', () => { query = q.value; fill(); });
  const states = STATES.filter((x) => all.some((o) => o.state === x[0]));
  if (state && !states.some((x) => x[0] === state)) state = '';
  const fill = () => {
    const t = st.norm(query), l = all.filter((o) => (!state || o.state === state) && (!t || st.norm([o.name, o.city, o.address, o.person, o.notes, nameIn(KINDS, o.kind), ...Object.values(o.extra || {})].join(' ')).includes(t))).sort((a, b) => (a.state === 'cerrada') - (b.state === 'cerrada'));
    setKids(box, l.length ? h('div', { class: 'list', style: 'margin-top:12px' }, l.map(shopRow)) : nothing('Ninguna tienda coincide.'));
  };
  const nOrd = st.openOrders().length, debt = st.sumBy(all, st.outletDebt);
  if (!all.length) tabView = 'tiendas';
  const list = () => [
    h('div', { class: 'estats' }, stat('Piezas en tiendas', st.fmtNum(st.sumBy(all, st.outletUnits)), euro(st.sumBy(all, st.outletValue))), stat('Nos deben', euro(debt), ' '), stat('Por preparar', st.fmtNum(st.sumBy(st.openOrders(), st.orderPending)), plural(nOrd, 'pedido', 'pedidos'))),
    states.length > 1 ? h('div', { class: 'chips' }, [['', 'Todas'], ...states].map(([k, t]) => h('button', { class: 'chip' + (state === k ? ' on' : ''), onclick: () => { state = k; nav.rerender(); } }, t, h('span', { class: 'n' }, String(k ? all.filter((o) => o.state === k).length : all.length))))) : null,
    all.length > 5 || query ? h('div', { class: 'search', style: 'margin-top:10px' }, icon('search'), q) : null, box];
  fill();
  setKids(main,
    h('div', { class: 'bar' }, h('button', { class: 'btn primary', style: 'flex:1', onclick: () => newOutlet() }, icon('plus'), 'Nueva tienda'),
      h('button', { class: 'icon-btn', title: 'Guardar como CSV', 'aria-label': 'Guardar como CSV', disabled: !all.length, onclick: () => { const [n, f] = tabView === 'pedidos' ? ['pedidos-tiendas', ordersCsv] : tabView === 'comparar' ? ['productos-por-tienda', outletRowsCsv] : ['tiendas', outletsCsv]; download(`${n}-${st.ymd()}.csv`, f(), 'text/csv;charset=utf-8'); toast('CSV guardado'); } }, icon('download'))),
    all.length ? h('div', { class: 'chips' }, [['tiendas', 'Tiendas'], ['pedidos', 'Pedidos', nOrd], ['cobrar', 'Por cobrar'], ['comparar', 'Comparar']].map(([k, t, n]) => h('button', { class: 'chip' + (tabView === k ? ' on' : ''), onclick: () => { tabView = k; nav.rerender(); } }, t, n ? h('span', { class: 'n warn' }, String(n)) : null))) : null,
    !all.length ? empty('store', 'Todavía no hay tiendas.', 'Cada ficha guarda el contacto, el acuerdo, el espacio que tenéis y las fotos del puesto. Con lo que llevéis y lo que vendan salen solos las piezas que hay, lo que os deben y las estadísticas.')
      : tabView === 'pedidos' ? ordersTab() : tabView === 'cobrar' ? owedTab() : tabView === 'comparar' ? compareTab(all) : list(),
    tabView === 'tiendas' && loose.length ? h('section', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'Sitios sin ficha'), h('p', { class: 'muted' }, 'Están en Existencias como sitios apartados de la web. Si alguno es una tienda, tócalo: la ficha se queda con las piezas que ya hay.'), h('div', { class: 'chips' }, loose.map((p) => h('button', { class: 'chip', onclick: () => newOutlet(p) }, icon('plus'), p)))) : null);
}

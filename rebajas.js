// Descuentos y cambios de precio: las pantallas. Las cuentas están en discounts.js.
import * as st from './store.js';
import { h, icon, badge, field, inp, numInput, num, select, toggle, chips, toast, openSheet, nav, setKids } from './ui.js';

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const euro = (x) => st.fmtMoney(st.round(x)) || '';
const day = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: String(d).slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' }) : '');
const all = () => st.works().filter((w) => !st.isPersonal(w)).flatMap((w) => st.variantsOf(w.id));
const PHASE = { vacio: ['Falta cuánto', 'warn'], parado: ['Parado', ''], luego: ['Empieza después', 'low'], fin: ['Terminado', ''], activo: ['En marcha', 'ok'] };
const band = ([a, b]) => (a === b ? euro(a) : `${euro(a)} a ${euro(b)}`);

// ── El precio, con el de antes tachado ─────────────────────
export function priceNode(v) {
  const s = st.saleRange(v);
  return s ? [h('s', { class: 'was' }, band(s.was)), ' ', h('b', { class: 'now' }, band(s.now))] : st.rangeText(v) || null;
}
export const saleNote = (v) => { const s = st.saleRange(v); return s ? `${st.discountText(s.d)}${s.d.name ? ' ' + s.d.name : ''}` : ''; };

// ── A qué afecta ───────────────────────────────────────────
function kindOptions(d) {
  const m = new Map();
  for (const v of all()) { const k = st.kindOfItem(v); if (!m.has(k)) m.set(k, { n: 0, name: v.supportName, type: st.getType(st.getWork(v.workId).type) }); m.get(k).n++; }
  for (const k of d.kinds || []) if (!m.has(k)) { const [t, c] = k.split(':'), type = st.getType(t); m.set(k, { n: 0, name: st.supportOf(type, c)?.name || c, type }); }
  const l = [...m], twice = (n) => l.filter(([, x]) => x.name === n).length > 1;
  return l.map(([k, x]) => [k, `${x.name}${twice(x.name) ? ` de ${(x.type?.short || x.type?.name || '').toLowerCase()}` : ''} (${x.n})`]).sort((a, b) => a[1].localeCompare(b[1], 'es'));
}
const whoText = (d) => (d.to === 'all' ? 'todos los productos' : d.to === 'kinds' ? kindOptions(d).filter(([k]) => (d.kinds || []).includes(k)).map(([, t]) => t.replace(/ \(\d+\)$/, '')).join(', ') || 'falta elegir de qué tipo' : (d.vids || []).length ? plural(d.vids.filter(st.getVariant).length, 'producto', 'productos') : 'falta elegir cuáles');
const dates = (d) => (d.from && d.until ? `del ${day(d.from)} al ${day(d.until)}` : d.until ? `hasta el ${day(d.until)}` : d.from > st.ymd() ? `desde el ${day(d.from)}` : 'sin fecha de fin');

export function openDiscount(id, onChange) {
  let self = false, query = '';
  const upd = (patch, redraw = true) => { self = true; st.discountsDb.update(id, patch); self = false; if (redraw) s.refresh(); else fill(); };
  let fill = () => {};
  const s = openSheet('Descuento', () => {
    const d = st.discountsDb.get(id);
    if (!d) { setTimeout(() => s.close(), 0); return []; }
    const name = inp({ value: d.name, placeholder: 'Black Friday, fin de temporada…' }); name.addEventListener('change', () => upd({ name: name.value.trim() }, false));
    const n = numInput(d.n === null ? '' : String(d.n).replace('.', ','), { 'aria-label': 'Cuánto' });
    n.addEventListener('change', () => { const x = num(n.value); if (x !== null && (isNaN(x) || x <= 0 || (d.how === 'pct' && x >= 100))) { toast(d.how === 'pct' ? 'Escribe un porcentaje entre 1 y 99' : 'Escribe un importe'); n.value = d.n ?? ''; return; } upd({ n: x }, false); });
    const date = (k, label, hint) => { const i = inp({ type: 'date', value: d[k] || '', 'aria-label': label }); i.addEventListener('change', () => { if (k === 'until' && i.value && d.from && i.value < d.from) { toast('Acaba antes de empezar'); i.value = d[k] || ''; return; } upd({ [k]: i.value }, false); }); return field(label, i, hint); };
    const chs = [...new Set([...(st.S.settings.channels || []), ...(st.allOutlets().length ? [st.outletChannel()] : []), ...(d.channels || [])])];
    const out = h('div');
    fill = () => {
      const x = st.discountsDb.get(id);
      if (!x) return;
      const hit = all().filter((v) => st.discountHits(x, v) && st.priced(v)), low = +x.n > 0 ? st.lowerBefore(x) : [], web = hit.filter((v) => v.shop?.on).length, start = x.from > st.ymd() ? x.from : st.ymd(), ch = (v) => (x.channels?.length ? x.channels.includes(st.mainChannel(v)) ? st.mainChannel(v) : x.channels[0] : st.mainChannel(v));
      const rows = +x.n > 0 ? hit.map((v) => ({ v, s: st.saleRange(v, ch(v), start), own: st.discountFor(st.eachCombo(v)[0].v, ch(v), start)?.id === x.id, m: st.eachCombo(v).map((y) => st.marginOf(st.cutPrice(y.v, ch(v), start), ch(v))).filter(Boolean).sort((a, b) => a.pct - b.pct)[0] })) : [], loss = rows.filter((r) => r.own && r.m && r.m.margin < 0);
      setKids(out,
        rows.length ? h('details', { class: 'sec' }, h('summary', {}, icon('chevron'), `Cómo quedan (${rows.length})`), h('div', { class: 'sec-body' }, rows.slice(0, 60).map(({ v, s: r, own, m }) => h('div', { class: 'eline' }, h('div', {}, h('span', {}, `${v.code} ${st.workTitle(st.getWork(v.workId))}`, h('small', {}, own ? m ? ` · deja ${euro(m.margin)} (${m.pct} %)` : '' : r ? ' · lleva otro más concreto' : ' · sin cambio')), h('b', {}, r ? [h('s', { class: 'was' }, band(r.was)), ' ', band(r.now)] : st.rangeText(v))))), rows.length > 60 ? h('p', { class: 'hint' }, `Y ${rows.length - 60} más.`) : null)) : null,
        loss.length ? h('div', { class: 'note-box' }, `Con este descuento se pierde dinero en ${loss.length > 3 ? plural(loss.length, 'producto', 'productos') : loss.map((r) => r.v.code).join(', ')}.`) : null,
        low.length ? h('div', { class: 'note-box' }, `En ${low.length > 3 ? plural(low.length, 'producto', 'productos') : low.map((r) => `${r.v.code} (${euro(r.was)})`).join(', ')} hubo un precio más bajo en los 30 días anteriores. La ley pide que el precio tachado sea el más bajo de esos 30 días: conviene esperar o bajar antes el precio normal.`) : null,
        h('p', { class: 'hint' }, web ? `${plural(web, 'producto está marcado', 'productos están marcados')} para la web. Los precios de Shopify, Etsy o LaTostadora no cambian solos: hay que enviarlos o cambiarlos allí al empezar y al acabar. Los dos días salen en el Calendario.` : 'Los precios de las webs de venta no cambian solos: hay que cambiarlos allí al empezar y al acabar. Los dos días salen en el Calendario.'));
    };
    fill();
    const list = () => {
      const t = st.norm(query), l = all().filter((v) => !t || st.norm(`${v.code} ${st.workTitle(st.getWork(v.workId))} ${v.supportName}`).includes(t)).sort((a, b) => (d.vids || []).includes(b.id) - (d.vids || []).includes(a.id) || String(a.code).localeCompare(String(b.code), 'es', { numeric: true }));
      return l.slice(0, 80).map((v) => h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: (d.vids || []).includes(v.id), style: 'width:22px;height:22px;flex:none;accent-color:var(--accent)', onchange: (e) => { const x = st.discountsDb.get(id), set = new Set(x.vids || []); if (e.target.checked) set.add(v.id); else set.delete(v.id); upd({ vids: [...set] }, false); } }),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${v.code} · ${st.workTitle(st.getWork(v.workId))}`), h('div', { class: 'row-sub' }, [v.supportName, st.rangeText(v) || 'sin precio'].join(' · ')))));
    };
    const box = h('div', { class: 'list', style: 'max-height:300px;overflow:auto;margin-bottom:12px' }, d.to === 'items' ? list() : null);
    const q = h('input', { type: 'search', placeholder: 'Buscar producto…', value: query, autocomplete: 'off' }); q.addEventListener('input', () => { query = q.value; setKids(box, list()); });
    return [
      field('Nombre', name, 'Para reconocerlo. En la web no sale'),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Cuánto'), h('div', { class: 'inline' }, n, select([['pct', '%'], ['eur', '€']], d.how, { 'aria-label': 'En qué', style: 'width:84px;flex:none', onchange: (e) => upd({ how: e.target.value }) }))),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'A qué'), chips([['all', 'Todo'], ['kinds', 'Por tipo de artículo'], ['items', 'Productos sueltos']], d.to, (x) => upd({ to: x }), { allowNone: false })),
      d.to === 'kinds' ? h('div', { class: 'field' }, chips(kindOptions(d), d.kinds || [], (x) => upd({ kinds: x }, false), { multi: true })) : null,
      d.to === 'items' ? [h('div', { class: 'search', style: 'margin-bottom:6px' }, icon('search'), q), box] : null,
      h('div', { class: 'grid2' }, date('from', 'Empieza'), date('until', 'Acaba', 'Incluido. Vacío: hasta que lo pares')),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Dónde'), chips(chs, d.channels || [], (x) => upd({ channels: x }, false), { multi: true }), h('small', { class: 'hint' }, `Sin elegir ninguno, en todos${st.allOutlets().length ? ' menos en las tiendas físicas' : ''}`)),
      field('Redondeo', select(st.ROUNDS, d.round || '', { onchange: (e) => upd({ round: e.target.value }, false) })),
      toggle('Parado', !!d.off, 'Deja de aplicarse sin borrarlo', (on) => upd({ off: on }, false)),
      h('div', { style: 'height:10px' }), out,
      h('p', { class: 'hint' }, 'Si a un producto le tocan varios, vale el más concreto: el suyo, luego el de su tipo y luego el general. No se suman.'),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn small', onclick: () => { const { id: _, c, u, by, ...x } = st.clone(d); s.close(); openDiscount(st.discountsDb.add({ ...x, name: x.name ? x.name + ' (copia)' : '', from: st.ymd(), until: '', off: false }).id, onChange); } }, icon('copy'), 'Repetir'),
        h('button', { class: 'btn small danger', onclick: () => { const copy = st.discountsDb.remove(id); s.close(); toast('Descuento eliminado', { action: 'Deshacer', onAction: () => { st.discountsDb.restore(copy); onChange?.(); } }); } }, icon('trash'), 'Eliminar')),
    ];
  }, { live: true, sig: () => JSON.stringify(st.discountsDb.get(id)), onClose: () => { const d = st.discountsDb.get(id); if (d && d.n === null && !d.name) st.discountsDb.remove(id); onChange?.(); nav.rerender?.(); } });
  const auto = s.auto; s.auto = () => (self ? s.seen() : auto());
}
export const newDiscount = (data = {}, onChange) => openDiscount(st.discountsDb.add(data).id, onChange);

export function discountsList(again) {
  const l = st.allDiscounts().map((d) => [d, st.discountPhase(d)]).sort((a, b) => ['activo', 'luego', 'vacio', 'parado', 'fin'].indexOf(a[1]) - ['activo', 'luego', 'vacio', 'parado', 'fin'].indexOf(b[1]));
  return [
    h('button', { class: 'btn block primary', onclick: () => newDiscount({}, again) }, icon('plus'), 'Nuevo descuento'),
    l.length ? h('div', { class: 'list', style: 'margin-top:10px' }, l.map(([d, p]) => h('button', { class: 'row', onclick: () => openDiscount(d.id, again) },
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, [discountTitle(d)]), h('div', { class: 'row-sub' }, [whoText(d), dates(d), (d.channels || []).join(', ')].filter(Boolean).join(' · '))), badge(PHASE[p][0], PHASE[p][1]))))
      : h('p', { class: 'muted' }, 'Puede ser para todo, para un tipo de artículo (todas las láminas, por ejemplo) o para productos sueltos, con fecha de inicio y de fin. Los precios de las fichas no cambian: al acabar, todo vuelve a su precio.'),
  ];
}
const discountTitle = (d) => [st.discountText(d), d.name].filter(Boolean).join(' · ');
export function openDiscounts() { const s = openSheet('Descuentos', () => discountsList(() => s.refresh()), { live: true, sig: () => JSON.stringify(st.allDiscounts()) }); }

// En la ficha de un producto.
export function discountBlock(vid, refresh) {
  const v = st.getVariant(vid), s = st.saleRange(v), own = st.allDiscounts().filter((d) => d.to === 'items' && d.vids?.length === 1 && d.vids[0] === vid && st.discountPhase(d) !== 'fin')[0];
  return h('div', { class: 'dtobox' },
    s ? h('p', { style: 'margin:0 0 8px' }, 'Ahora: ', priceNode(v), h('small', { class: 'muted' }, ` · ${saleNote(v)}${s.d.until ? `, hasta el ${day(s.d.until)}` : ''}`)) : null,
    h('div', { class: 'btn-row' }, h('button', { class: 'btn small', onclick: () => (own ? openDiscount(own.id, refresh) : newDiscount({ to: 'items', vids: [vid] }, refresh)) }, own ? `Su descuento: ${st.discountText(own)}` : 'Ponerle un descuento'),
      s && s.d.id !== own?.id ? h('button', { class: 'btn small', onclick: () => openDiscount(s.d.id, refresh) }, 'Ver el descuento') : null,
      h('button', { class: 'btn small', onclick: () => openPrices([vid], refresh) }, 'Subir, bajar o calcular')),
    toggle('Fuera de los descuentos generales', !!v.noDto, 'Solo tendrá el suyo, si le pones uno', (on) => { st.updateVariant(vid, { noDto: on }); refresh(); }));
}

// ── Cambiar precios ────────────────────────────────────────
let last = { how: 'pct', n: null, round: '' };
export function openPrices(vids, onDone) {
  const o = { ...last, up: true };
  const ids = vids.filter(st.getVariant);
  if (!ids.length) return toast('No hay productos');
  const plan = () => {
    const x = +o.n || 0, out = [], skip = { price: 0, cost: 0 };
    if (!(x > 0)) return { out, skip };
    for (const id of ids) {
      const v = st.getVariant(id);
      for (const { c, v: y } of st.eachCombo(v)) {
        const was = st.toGross(y, y.price);
        let g;
        if (o.how === 'margin') { g = st.priceForMargin(y, x); if (g === null) { skip.cost++; continue; } g = st.roundTo(g, o.round, 'ceil'); }
        else { if (!(was > 0)) { skip.price++; continue; } g = o.how === 'pct' ? was * (1 + (o.up ? x : -x) / 100) : was + (o.up ? x : -x); if (!(g > 0)) { skip.price++; continue; } g = st.roundTo(g, o.round); }
        out.push({ v, c, was, g, m: st.marginsOf({ ...y, price: st.fromGross(y, g) }, { full: true }).sort((a, b) => a.pct - b.pct)[0], price: st.round(st.fromGross(y, g)) });
      }
    }
    return { out, skip };
  };
  const box = h('div'), go = h('button', { class: 'btn block primary', style: 'position:sticky;bottom:0' });
  const paint = () => {
    const { out, skip } = plan(), ch = out.filter((r) => r.was === null || Math.abs(r.was - r.g) > 0.004);
    go.hidden = !ch.length; go.textContent = `Cambiar ${plural(ch.length, 'precio', 'precios')}`;
    setKids(box, skip.cost ? h('p', { class: 'note-box' }, `${plural(skip.cost, 'no tiene coste apuntado, o ese margen no se puede alcanzar', 'no tienen coste apuntado, o ese margen no se puede alcanzar')}: se quedan como están.`) : null, skip.price ? h('p', { class: 'note-box' }, `${plural(skip.price, 'no tiene precio, o quedaría a cero', 'no tienen precio, o quedarían a cero')}: se quedan como están.`) : null,
      out.length ? h('p', { class: 'hint', style: 'margin-bottom:0' }, 'Con IVA. El margen es el del canal que menos deja, sin contar descuentos.') : null,
      out.slice(0, 80).map((r) => h('div', { class: 'eline' }, h('div', {}, h('span', {}, `${r.v.code} ${st.workTitle(st.getWork(r.v.workId))}${r.c ? ' · ' + r.c.label : ''}`, r.m ? h('small', {}, ` · margen ${r.m.pct} %`) : null), h('b', {}, r.was === null ? 'sin precio' : euro(r.was), ' → ', euro(r.g))))), out.length > 80 ? h('p', { class: 'hint' }, `Y ${out.length - 80} más.`) : null);
  };
  go.onclick = () => {
    const { out } = plan();
    last = { how: o.how, n: null, round: o.round };
    const undo = st.batch(() => { for (const r of out) if (r.c) st.editCombo(r.v.id, r.c.key, { price: r.price }); else st.updateVariant(r.v.id, { price: r.price }); });
    s.close(); onDone?.(); nav.rerender?.();
    toast(`${plural(out.length, 'precio cambiado', 'precios cambiados')}`, { ms: 12000, action: 'Deshacer', onAction: () => { undo(); onDone?.(); } });
  };
  const s = openSheet('Cambiar precios', () => {
    const n = numInput(o.n ?? '', { 'aria-label': 'Cuánto' }); n.addEventListener('input', () => { const x = num(n.value); o.n = x === null || isNaN(x) ? null : x; paint(); });
    paint();
    return [
      h('p', { class: 'muted', style: 'margin-top:0' }, ids.length === 1 ? `${st.getVariant(ids[0]).code} · ${st.workTitle(st.getWork(st.getVariant(ids[0]).workId))}` : `En los ${ids.length} productos elegidos, con todas sus variantes.`),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Cómo'), chips([['pct', 'Porcentaje'], ['eur', 'Euros'], ['margin', 'Según el margen']], o.how, (x) => { o.how = x; s.refresh(); }, { allowNone: false })),
      o.how === 'margin' ? null : h('div', { class: 'field' }, chips([[true, 'Subir'], [false, 'Bajar']], o.up, (x) => { o.up = x; paint(); }, { allowNone: false })),
      h('div', { class: 'grid2' }, field(o.how === 'margin' ? 'Margen que quieres' : 'Cuánto', h('div', { class: 'inline' }, n, h('span', { class: 'unit' }, o.how === 'eur' ? '€' : '%'))), field('Redondeo', select(st.ROUNDS, o.round, { onchange: (e) => { o.round = e.target.value; paint(); } }))),
      o.how === 'margin' ? h('p', { class: 'hint' }, 'Cuenta el coste, las horas, la comisión, el envío y la reserva de cada producto.') : null,
      box, go];
  });
}

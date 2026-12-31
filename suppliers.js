// Pestaña Proveedores: quién hace o vende cada cosa, con sus precios, calidades, plazos, enlaces y contacto.
// Se enlazan por el nombre con las muestras, los gastos y las variantes, que ya lo llevaban escrito.
import * as st from './store.js';
import { SUPPLIER_STATES as STATES, SUPPLIER_PAY as PAY, SUPPLIER_EXTRA as EXTRA } from './types.js';
import { openMenu } from './lists.js';
import { openSample, sampleRow } from './samples.js';
import { h, icon, badge, field, inp, numInput, num, toggle, toast, openSheet, chips, suggestInput, tagsInput, copyText, download, nav } from './ui.js';

const STATE_CLS = { probando: 'warn', habitual: 'ok' };
const SCORE = [1, 2, 3, 4, 5].map((n) => [n, String(n)]);
const VAT = 1.21;

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const comma = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));
const has = (n) => n !== null && n !== undefined && n !== '';
const unitMoney = (n) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 3 : 2 }) + ' €';
const day = (d) => new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
// Solo direcciones web: nada de «javascript:» ni similares.
export function webUrl(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[\w.-]+:\d/.test(t) ? t : 'https://' + t); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; }
}
const makesOf = (x) => [...new Set([...(x.makes || []), ...(x.offers || []).map((o) => o.what)].filter(Boolean))];
export function daysText(x) {
  const a = x.daysMin, b = x.daysMax;
  if (!has(a) && !has(b)) return '';
  return has(a) && has(b) && a !== b ? `${a} a ${b} días` : plural(has(b) ? b : a, 'día', 'días');
}
// Si se sabe el envío de ese pedido: el puesto en la ficha, o gratis por llegar al importe.
export const shipKnown = (x, o) => has(x.ship) || (has(x.freeFrom) && has(o.price) && +o.price >= +x.freeFrom);
// Lo que cuesta una unidad con IVA y con el envío repartido. Sin precio no hay cuenta.
export function unitCost(x, o) {
  if (!has(o.price)) return null;
  const free = has(x.freeFrom) && +o.price >= +x.freeFrom;
  const total = (+o.price + (free ? 0 : +x.ship || 0)) * (x.vatIn === false ? VAT : 1);
  return total / Math.max(1, +o.qty || 1);
}

// ── CSV ────────────────────────────────────────────────────
export function suppliersCsv() {
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const n = (v) => (has(v) ? String(Math.round(v * 1000) / 1000).replace('.', ',') : '');
  const head = ['Proveedor', 'Qué hace', 'Situación', 'Producto', 'Calidad', 'Tamaño', 'Acabado', 'Cantidad', 'Precio', 'Precios con IVA', 'Envío', 'Envío gratis desde', 'Por unidad con IVA y envío', 'Precio visto el', 'Días mínimo', 'Días máximo', 'Pedido mínimo', 'Valoración', 'Web', 'Contacto', 'Correo', 'Teléfono', 'Dirección', 'Enlaces', 'Razón social', 'NIF', 'N.º de cliente', 'Redes', 'Horario', 'Formas de pago', 'Descuentos', 'Archivos', 'Devoluciones', ...EXTRA.map((e) => e[1]), 'Notas'];
  const lines = [head.map(q).join(';')];
  for (const x of st.allSuppliers()) for (const o of x.offers?.length ? x.offers : [null]) {
    lines.push([q(x.name), q(makesOf(x).join(', ')), q(STATES.find((s) => s[0] === x.state)?.[1]), q(o?.what), q(o?.quality), q(o?.size), q(o?.finish), n(o?.qty), n(o?.price), q(x.vatIn === false ? 'no' : 'sí'), n(x.ship), n(x.freeFrom), n(o ? unitCost(x, o) : null), q(o?.at),
      n(x.daysMin), n(x.daysMax), q(x.minOrder), n(x.score), q(x.web), q(x.person), q(x.email), q(x.phone), q(x.address), q([...(x.links || []).map((l) => [l.label, l.url].filter(Boolean).join(': ')), o?.url].filter(Boolean).join(' | ')), q(x.legal), q(x.nif), q(x.customerNo), q(x.social), q(x.hours), q(PAY.filter((p) => x.pay?.includes(p[0])).map((p) => p[1]).join(', ')), q(x.discount), q(x.files), q(x.returns), ...EXTRA.map((e) => q(x.extra?.[e[0]])), q([x.notes, o?.notes].filter(Boolean).join(' | '))].join(';'));
  }
  return '\ufeff' + lines.join('\r\n');
}

// ── Un precio ──────────────────────────────────────────────
function openOffer(sid, oid, onChange) {
  const get = () => (st.getSupplier(sid)?.offers || []).find((o) => o.id === oid);
  const upd = (patch) => {
    const x = st.getSupplier(sid);
    if (!x) return;
    st.updateSupplier(sid, { offers: x.offers.map((o) => (o.id === oid ? { ...o, ...patch } : o)) });
    fill();
  };
  let fill = () => {};
  const s = openSheet('Precio', () => {
    const x = st.getSupplier(sid), o = get();
    if (!o) { setTimeout(() => s.close(), 0); return []; }
    const number = (key, { int = false } = {}) => { const i = numInput(comma(o[key])); i.addEventListener('change', () => { const n = num(i.value); upd({ [key]: n === null || isNaN(n) || n < 0 ? null : int ? Math.round(n) : n }); }); return i; };
    const text = (key, props = {}) => { const i = inp({ value: o[key] || '', ...props }); i.addEventListener('change', () => upd({ [key]: i.value.trim() })); return i; };
    const date = inp({ type: 'date', value: o.at || '' });
    date.addEventListener('change', () => upd({ at: date.value }));
    const result = h('p', { class: 'note-box', style: 'background:var(--accent-soft);color:var(--ink)' });
    fill = () => {
      const y = st.getSupplier(sid), p = get();
      const c = p && y ? unitCost(y, p) : null;
      result.hidden = c === null;
      if (c !== null) result.replaceChildren(h('b', {}, `${unitMoney(c)} por unidad`), ` con IVA y ${shipKnown(y, p) ? 'envío' : 'sin contar el envío, que no está puesto en la ficha'}`);
    };
    fill();
    return [
      h('p', { class: 'muted', style: 'margin-top:0' }, x.name || 'Proveedor sin nombre'),
      field('Producto', suggestInput(o.what, [...new Set([...makesOf(x), ...wordList()])], (v) => upd({ what: v }), { placeholder: 'Postales, camisetas, arcilla…' })),
      field('Calidad o modelo', text('quality', { placeholder: '350 g, algodón 180 g, gres blanco…' })),
      h('div', { class: 'grid2' }, field('Tamaño', text('size', { placeholder: 'A6, 10 × 15 cm…' })), field('Acabado', text('finish', { placeholder: 'Mate, brillo, dos caras…' }))),
      h('div', { class: 'grid2' }, field('Cantidad', number('qty', { int: true }), 'Unidades que entran en ese precio'),
        field('Precio de todas', h('div', { class: 'inline' }, number('price'), h('span', { class: 'unit' }, '€')), x.vatIn === false ? 'Sin IVA, como los demás de esta ficha' : 'Con IVA, como los demás de esta ficha')),
      result,
      field('Enlace', text('url', { type: 'url', inputmode: 'url', placeholder: 'La página de ese producto' })),
      h('div', { class: 'grid2' }, field('Visto el', date), field('Notas', text('notes'))),
      h('div', { class: 'btn-row', style: 'margin-top:14px' },
        h('button', { class: 'btn small', onclick: () => {
          const c = { ...get(), id: st.uid(), qty: null, price: null, at: st.ymd() };
          st.updateSupplier(sid, { offers: [...st.getSupplier(sid).offers, c] });
          s.close(); openOffer(sid, c.id, onChange);
        } }, icon('copy'), 'Copiar con otra cantidad'),
        h('button', { class: 'btn small danger', onclick: () => {
          const old = st.getSupplier(sid).offers;
          const gone = get();
          st.updateSupplier(sid, { offers: old.filter((p) => p.id !== oid) });
          s.close();
          toast('Precio eliminado', { action: 'Deshacer', onAction: () => { const y = st.getSupplier(sid); if (y) st.updateSupplier(sid, { offers: [...y.offers, gone] }); onChange?.(); } });
        } }, icon('trash'), 'Eliminar')),
    ];
  }, { live: true, sig: () => JSON.stringify(get()), onClose: () => {
    const o = get();
    if (o && !has(o.price) && !o.quality && !o.size && !o.finish && !o.url && !o.notes) st.updateSupplier(sid, { offers: st.getSupplier(sid).offers.filter((p) => p.id !== oid) });
    onChange?.();
  } });
}

// Casilla de una línea que crece con el texto, para que no se corte.
function grow(value, { lines, ...props } = {}) {
  const a = h('textarea', { class: 'inp', rows: 1, style: 'min-height:0;resize:none;overflow:hidden', ...props }, value || '');
  const fit = () => { a.style.height = 'auto'; if (a.scrollHeight) a.style.height = a.scrollHeight + (a.offsetHeight - a.clientHeight) + 'px'; };
  a.addEventListener('input', fit);
  if (!lines) a.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); a.blur(); } });
  new ResizeObserver(() => { if (a.offsetWidth !== a._w) { a._w = a.offsetWidth; fit(); } }).observe(a);
  return a;
}

// ── Ficha de un proveedor ──────────────────────────────────
export function openSupplier(id, onChange) {
  const upd = (patch, redraw = false) => { st.updateSupplier(id, patch); if (redraw) s.refresh(); };
  const addOffer = () => {
    const x = st.getSupplier(id);
    const o = { id: st.uid(), what: makesOf(x).length === 1 ? makesOf(x)[0] : '', quality: '', qty: null, price: null, url: '', at: st.ymd(), notes: '' };
    st.updateSupplier(id, { offers: [...(x.offers || []), o] });
    openOffer(id, o.id, () => s.refresh());
  };
  const s = openSheet('Proveedor', () => {
    const x = st.getSupplier(id);
    if (!x) { setTimeout(() => s.close(), 0); return []; }
    const text = (key, props = {}) => { const i = inp({ value: x[key] || '', ...props }); i.addEventListener('change', () => upd({ [key]: i.value.trim() }, !!props.redraw)); return i; };
    const long = (key, props) => { const i = grow(x[key], props); i.addEventListener('change', () => upd({ [key]: i.value.trim() })); return i; };
    const number = (key, unit, int) => { const i = numInput(comma(x[key])); i.addEventListener('change', () => { const n = num(i.value); upd({ [key]: n === null || isNaN(n) || n < 0 ? null : int ? Math.round(n) : n }); }); return h('div', { class: 'inline' }, i, h('span', { class: 'unit' }, unit)); };
    const name = inp({ value: x.name || '', placeholder: 'Nombre del proveedor' });
    name.addEventListener('change', () => {
      const n = name.value.trim();
      const twin = st.supplierByName(n);
      if (twin && twin.id !== id) { toast('Ya hay una ficha con ese nombre', { action: 'Abrirla', ms: 6000, onAction: () => openSupplier(twin.id, onChange) }); name.value = st.getSupplier(id).name; return; }
      const k = st.renameSupplier(id, n);
      if (k) toast(`Nombre cambiado también en ${plural(k, 'sitio', 'sitios')} (muestras, gastos y productos)`, { ms: 6000 });
    });
    const notes = grow(x.notes, { rows: 3, lines: true, placeholder: 'Cómo hay que enviar los archivos, qué tal contestan, devoluciones…' });
    notes.addEventListener('change', () => upd({ notes: notes.value.trim() }));
    const web = webUrl(x.web);
    const mail = /^\S+@\S+\.\S+$/.test(x.email || '') ? x.email : '';
    const phone = String(x.phone || '').replace(/[^\d+]/g, '');
    const go = (href, ic, label) => h('a', { class: 'btn small', href, ...(/^http/.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }, icon(ic), label);
    const use = st.supplierUse(x.name);
    const links = x.links || [];
    const setLink = (lid, patch) => upd({ links: (st.getSupplier(id).links || []).map((l) => (l.id === lid ? { ...l, ...patch } : l)) }, true);
    const offers = [...(x.offers || [])].sort((a, b) => String(a.what || '').localeCompare(String(b.what || ''), 'es') || String(a.quality || '').localeCompare(String(b.quality || ''), 'es') || (+a.qty || 0) - (+b.qty || 0));
    return [
      field('Nombre', name),
      web || mail || phone ? h('div', { class: 'btn-row', style: 'margin:0 0 12px' },
        web ? go(web, 'link', 'Web') : null, mail ? go('mailto:' + mail, 'msg', 'Correo') : null, phone ? go('tel:' + phone, 'phone', 'Llamar') : null,
        mail || phone ? h('button', { class: 'btn small', onclick: () => { copyText([x.person, mail, x.phone].filter(Boolean).join('\n')); toast('Contacto copiado'); } }, icon('copy'), 'Copiar contacto') : null) : null,
      field('Qué hace', tagsInput(x.makes || [], wordList(), (v) => upd({ makes: v }), 'Postales, láminas, camisetas…')),
      field('Situación', chips(STATES, x.state || '', (v) => upd({ state: v }))),

      h('h3', {}, 'Precios y calidades'),
      offers.length ? h('div', { class: 'list' }, offers.map((o) => {
        const c = unitCost(x, o);
        return h('button', { class: 'row', onclick: () => openOffer(id, o.id, () => s.refresh()) },
          h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, [o.what || 'Sin producto', o.quality, o.size, o.finish].filter(Boolean).join(' · ')),
            h('div', { class: 'row-sub' }, [has(o.qty) ? `${o.qty} ud.` : '', c === null ? '' : `${unitMoney(c)}/ud. con IVA${shipKnown(x, o) ? ' y envío' : ', sin envío'}`, o.at ? 'visto el ' + day(o.at) : ''].filter(Boolean).join(' · '))),
          h('div', { class: 'row-qty' }, has(o.price) ? h('span', { style: 'font-weight:600;white-space:nowrap' }, st.fmtMoney(o.price)) : badge('Falta el precio', 'warn')));
      })) : h('p', { class: 'hint' }, 'Uno por cada calidad y cantidad: por ejemplo, 100 postales de 350 g mate por 25 €.'),
      h('button', { class: 'btn block', style: 'margin:8px 0 12px', onclick: addOffer }, icon('plus'), 'Añadir un precio'),
      toggle('Sus precios llevan IVA', x.vatIn !== false, 'Si no, se les suma el 21 % para comparar', (on) => upd({ vatIn: on }, true)),
      h('div', { class: 'grid2', style: 'margin-top:10px' }, field('Envío', number('ship', '€')), field('Envío gratis desde', number('freeFrom', '€'))),
      field('Pedido mínimo', long('minOrder', { placeholder: '25 unidades, 50 €…' })),

      h('h3', {}, 'Plazo'),
      h('div', { class: 'grid2' }, field('Tarda, como poco', number('daysMin', 'días', true)), field('Como mucho', number('daysMax', 'días', true))),
      use.days !== null ? h('p', { class: 'hint', style: 'margin-top:-4px' }, `En vuestras muestras ha tardado de media ${plural(use.days, 'día', 'días')}.`) : null,

      h('h3', {}, 'Contacto y enlaces'),
      field('Web', text('web', { type: 'url', inputmode: 'url', placeholder: 'www…', redraw: true })),
      h('div', { class: 'grid2' }, field('Correo', text('email', { type: 'email', inputmode: 'email', redraw: true })), field('Teléfono', text('phone', { type: 'tel', inputmode: 'tel', redraw: true }))),
      h('div', { class: 'grid2' }, field('Persona de contacto', text('person')), field('Dirección', long('address'))),
      links.map((l) => {
        const a = inp({ value: l.label || '', placeholder: 'Qué es', 'aria-label': 'Qué es el enlace' }), b = inp({ value: l.url || '', type: 'url', inputmode: 'url', placeholder: 'Dirección', 'aria-label': 'Dirección del enlace' });
        a.addEventListener('change', () => setLink(l.id, { label: a.value.trim() })); b.addEventListener('change', () => setLink(l.id, { url: b.value.trim() }));
        return h('div', { class: 'slink' }, a, b, webUrl(l.url) ? h('a', { class: 'icon-btn', href: webUrl(l.url), target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Abrir el enlace' }, icon('link')) : null,
          h('button', { class: 'icon-btn', 'aria-label': 'Quitar el enlace', onclick: () => upd({ links: st.getSupplier(id).links.filter((y) => y.id !== l.id) }, true) }, icon('x')));
      }),
      h('button', { class: 'linkbtn', onclick: () => upd({ links: [...links, { id: st.uid(), label: '', url: '' }] }, true) }, links.length ? 'Añadir otro enlace' : 'Añadir un enlace (tarifas, plantillas, muestras…)'),

      h('h3', {}, 'Para hacer un pedido'),
      field('Formas de pago', chips(PAY, x.pay || [], (v) => upd({ pay: v }), { multi: true })),
      field('Cómo quiere los archivos', long('files', { placeholder: 'PDF con 3 mm de sangrado, CMYK, 300 ppp…' })),
      field('N.º de cliente', text('customerNo')), field('Descuentos', long('discount', { placeholder: 'Código, por volumen…' })),
      field('Cambios y devoluciones', long('returns')),

      h('h3', {}, 'Datos de la empresa'),
      h('div', { class: 'grid2' }, field('Razón social', text('legal')), field('NIF o CIF', text('nif'))),
      h('div', { class: 'grid2' }, field('Horario', long('hours')), field('Redes sociales', text('social'))),
      EXTRA.filter((e) => !e.off || x.extra?.[e[0]]).map(([k, label]) => { const i = grow(x.extra?.[k]); i.addEventListener('change', () => upd({ extra: { ...(st.getSupplier(id).extra || {}), [k]: i.value.trim() } })); return field(label, i); }),
      h('button', { class: 'linkbtn', onclick: () => openMenu('supExtra') }, 'Añadir otra casilla a las fichas'),

      h('h3', {}, 'Qué tal es'),
      field('Valoración', chips(SCORE, x.score ?? '', (v) => upd({ score: v === '' ? null : v })), '1 = mal · 5 = perfecto'),
      field('Notas', notes),
      use.samples.length || use.expenses.length ? [
        h('h3', {}, 'Lo que habéis pedido'),
        h('p', { class: 'muted', style: 'margin-top:0' }, [use.samples.length ? plural(use.samples.length, 'muestra', 'muestras') : '', use.expenses.length ? plural(use.expenses.length, 'gasto', 'gastos') : '', `${st.fmtMoney(use.spent)} en total`].filter(Boolean).join(' · ')),
        use.samples.length ? h('div', { class: 'list' }, use.samples.slice(0, 6).map((y) => sampleRow(y, () => openSample(y.id, () => s.refresh())))) : null] : null,
      h('div', { class: 'btn-row', style: 'margin-top:14px' },
        h('button', { class: 'btn small danger', onclick: () => {
          const copy = st.deleteSupplier(id);
          s.close();
          toast('Proveedor eliminado', { action: 'Deshacer', onAction: () => { st.restoreSupplier(copy); onChange?.(); } });
        } }, icon('trash'), 'Eliminar')),
    ];
  }, { live: true, sig: () => { const x = st.getSupplier(id); return JSON.stringify([x, EXTRA, x ? st.supplierUse(x.name).samples.map((y) => [y.id, y.u]) : 0]); }, onClose: () => {
    // Una ficha que se abre y se cierra sin escribir nada no se guarda.
    const x = st.getSupplier(id);
    if (x && !x.name && !x.web && !x.email && !x.phone && !x.notes && !x.offers?.length && !x.links?.length) st.deleteSupplier(id);
    onChange?.();
  } });
}

// Enlace a la ficha del proveedor desde una muestra o un gasto.
export function supplierLink(name) {
  const x = st.supplierByName(name);
  return x ? h('button', { class: 'linkbtn', style: 'padding:0 0 10px', onclick: () => openSupplier(x.id) }, `Ver la ficha de ${x.name}`) : null;
}

// ── Pestaña ────────────────────────────────────────────────
let what = '';
let qty = '';
let query = '';
const wordList = () => st.wordItems('makes').map((x) => x.label);
const allMakes = () => [...new Set(st.allSuppliers().flatMap(makesOf))].sort((a, b) => a.localeCompare(b, 'es'));

function row(x) {
  const n = (x.offers || []).length;
  return h('button', { class: 'row', 'data-pick': 'p:' + x.id, onclick: () => openSupplier(x.id, () => nav.rerender()) },
    h('span', { class: 'ficon' }, icon('truck')),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x.name || 'Sin nombre'),
      h('div', { class: 'row-sub' }, [makesOf(x).join(', '), daysText(x), n ? plural(n, 'precio', 'precios') : ''].filter(Boolean).join(' · ') || 'Sin datos todavía')),
    h('div', { class: 'row-qty' }, x.state ? badge(STATES.find((s) => s[0] === x.state)?.[1] || '', STATE_CLS[x.state] || '') : null, x.score ? h('small', { style: 'display:block;margin-top:4px' }, `${x.score} de 5`) : null));
}
// Precios del mismo producto de todos los proveedores, del más barato por unidad al más caro.
function compare(list) {
  const all = list.filter((x) => x.state !== 'descartado').flatMap((x) => (x.offers || []).filter((o) => o.what === what && has(o.price)).map((o) => ({ x, o, c: unitCost(x, o) })));
  if (!all.length) return null;
  const qtys = [...new Set(all.map((r) => +r.o.qty || 1))].sort((a, b) => a - b);
  if (qty && !qtys.includes(qty)) qty = '';
  const rows = all.filter((r) => !qty || (+r.o.qty || 1) === qty).sort((a, b) => a.c - b.c);
  return h('section', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, `Comparar precios: ${what}`),
    qtys.length > 1 ? h('div', { class: 'chips' }, ['', ...qtys].map((n) => h('button', { class: 'chip' + (qty === n ? ' on' : ''), onclick: () => { qty = n; nav.rerender(); } }, n ? `${n} ud.` : 'Todas las cantidades'))) : null,
    h('div', { class: 'scrollx' }, h('table', { class: 'wt' },
      h('thead', {}, h('tr', {}, ['Proveedor', 'Por unidad', 'Calidad', 'Cant.', 'Precio', 'Plazo'].map((t) => h('th', {}, t)))),
      h('tbody', {}, rows.map((r) => h('tr', { onclick: () => openSupplier(r.x.id, () => nav.rerender()) },
        h('td', {}, h('b', {}, r.x.name || 'Sin nombre')), h('td', { style: 'text-align:right' }, h('b', {}, unitMoney(r.c)), shipKnown(r.x, r.o) ? null : h('small', { class: 'muted' }, ' + envío')), h('td', {}, [r.o.quality, r.o.size, r.o.finish].filter(Boolean).join(' · ')), h('td', { style: 'text-align:right' }, String(r.o.qty || 1)),
        h('td', { style: 'text-align:right' }, st.fmtMoney(r.o.price)), h('td', {}, daysText(r.x))))))),
    h('p', { class: 'hint' }, '«Por unidad» lleva IVA y la parte del envío. No salen los descartados.'));
}

function newSupplier(name = '') {
  openSupplier(st.addSupplier({ name, makes: what && !name ? [what] : [] }).id, () => nav.rerender());
}
export function renderSuppliers(main) {
  const all = st.allSuppliers();
  const makes = allMakes();
  if (what && !makes.includes(what)) what = '';
  const box = h('div');
  const q = h('input', { type: 'search', placeholder: 'Buscar proveedor…', value: query, autocomplete: 'off' });
  q.addEventListener('input', () => { query = q.value; fill(); });
  function fill() {
    const t = st.norm(query);
    const list = all.filter((x) => (!what || makesOf(x).includes(what)) && (!t || st.norm([x.name, ...makesOf(x), x.person, x.notes, x.legal, x.address, ...Object.values(x.extra || {}), ...(x.offers || []).flatMap((o) => [o.quality, o.size, o.finish])].filter(Boolean).join(' ')).includes(t)))
      .sort((a, b) => (a.state === 'descartado') - (b.state === 'descartado') || String(a.name || '').localeCompare(String(b.name || ''), 'es'));
    box.replaceChildren(...[
      what ? compare(list) : null,
      list.length ? h('div', { class: 'list', style: 'margin-top:12px' }, list.map(row)) : all.length ? h('div', { class: 'empty' }, h('p', {}, 'Ningún proveedor coincide.')) : null,
    ].filter(Boolean));
  }
  const loose = st.looseSuppliers();
  main.replaceChildren(...[
    h('div', { class: 'bar', style: 'flex-wrap:wrap' },
      h('button', { class: 'btn primary', style: 'flex:1;white-space:nowrap;padding-inline:10px', onclick: () => newSupplier() }, icon('plus'), 'Nuevo proveedor'),
      h('button', { class: 'btn', onclick: async () => (await import('./settings.js')).importAny() }, 'Cargar'),
      h('button', { class: 'icon-btn', title: 'Guardar como CSV', 'aria-label': 'Guardar como CSV', disabled: !all.length, onclick: () => { download(`proveedores-${st.ymd()}.csv`, suppliersCsv(), 'text/csv;charset=utf-8'); toast('CSV guardado'); } }, icon('download'))),
    all.length > 5 || query ? h('div', { class: 'bar', style: 'margin-top:10px' }, h('div', { class: 'search' }, icon('search'), q)) : null,
    makes.length ? h('div', { class: 'chips' }, ['', ...makes].map((m) => h('button', { class: 'chip' + (what === m ? ' on' : ''), onclick: () => { what = m; qty = ''; nav.rerender(); } }, m || 'Todos', h('span', { class: 'n' }, String(m ? all.filter((x) => makesOf(x).includes(m)).length : all.length))))) : null,
    !all.length ? h('div', { class: 'empty' }, icon('truck'), h('p', {}, h('b', {}, 'Todavía no hay proveedores.')),
      h('p', {}, 'Cada ficha guarda qué hace, sus precios por calidad y cantidad, lo que tarda, los enlaces y el contacto. Con dos o más, se comparan los precios de un mismo producto.')) : null,
    box,
    loose.length ? h('section', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'Sin ficha todavía'), h('p', { class: 'muted' }, 'Ya los habéis escrito en muestras, gastos o productos. Tocad uno para crear su ficha.'),
      h('div', { class: 'chips' }, loose.slice(0, 12).map((n) => h('button', { class: 'chip', onclick: () => newSupplier(n) }, icon('plus'), n)))) : null,
  ].filter(Boolean));
  fill();
}

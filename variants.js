// Pantallas de las variantes y las fotos de un producto. Los datos y las cuentas están en options.js.
import * as st from './store.js';
import { AXES } from './types.js';
import { addPhotos, thumbImg, openPhoto } from './files.js';
import { openMenu, listSheet } from './lists.js';
import { h, icon, field, inp, numInput, num, toggle, select, chips, toast, openSheet, pickFiles, setKids } from './ui.js';

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const DOTS = { blanco: '#fff', blanca: '#fff', negro: '#1c1c1c', negra: '#1c1c1c', crudo: '#efe6d2', natural: '#e9dcc0', beis: '#d9c7a3', arena: '#d8c8a8', gris: '#9a9a9a', 'gris claro': '#c9c9c9', 'gris oscuro': '#555', azul: '#2f6db5', 'azul marino': '#1f2d4d', 'azul claro': '#a9cbe8', celeste: '#a9cbe8', rojo: '#c0322b', roja: '#c0322b', granate: '#6d1f2c', verde: '#3f7d4a', 'verde botella': '#1f4a36', 'verde oliva': '#6b6b3a', amarillo: '#eec643', mostaza: '#c99a2e', naranja: '#e0782f', teja: '#a4573a', rosa: '#eeb4c0', lila: '#b9a2d6', morado: '#6a4391', marron: '#6b4a33' };
const dot = (a, name) => { const c = a === 'color' && DOTS[st.norm(name)]; return c ? h('i', { class: 'cdot', style: `background:${c}` }) : null; };

// Elegir una variante antes de apuntar una venta.
export function pickCombo(v, then, title = '¿Cuál?') {
  const l = st.combosOf(v);
  const s = openSheet(title, () => h('div', { class: 'list' }, l.map((c) => { const n = v.onDemand ? null : st.comboQty(v.id, c.key);
    return h('button', { class: 'row', onclick: () => { s.close(); then(c.key); } }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, c.label), n === null ? null : h('div', { class: 'row-sub' }, n ? `quedan ${n}` : 'sin unidades apuntadas')), h('div', { class: 'row-qty' }, st.fmtMoney(c.price))); })));
}

// ── Variantes, en la ficha del producto ────────────────────
export function variantsSummary(v) {
  const n = st.combosOf(v).length;
  return n ? `${plural(n, 'variante', 'variantes')}: ${st.axesOf(v).map((a) => st.axisName(a.id).toLowerCase()).join(' y ')}` : 'una sola';
}
export function variantsBlock(vid, refresh) {
  const v = st.getVariant(vid), k = st.kindFor(v), sug = st.kindAxes(k), opts = v.opts || [], n = st.combosOf(v).length;
  const addAxis = (id) => { st.setOpts(vid, [...opts, { id, values: [] }]); refresh(); };
  const undoable = (msg) => { const was = { opts: st.clone(v.opts || []), combos: st.clone(v.combos || {}), byCombo: !!v.byCombo, price: v.price ?? null, costMat: v.costMat ?? null }; return () => toast(msg, { action: 'Deshacer', onAction: () => { st.updateVariant(vid, was); refresh(); } }); };
  const axis = (a) => {
    const used = st.ofKind(k.type?.id, v.support).flatMap((x) => (x.opts || []).filter((y) => y.id === a.id).flatMap((y) => y.values.map((z) => z.name)));
    const names = [];
    for (const x of [...(sug.find((y) => y.id === a.id)?.values || []), ...a.values.map((y) => y.name), ...used]) if (!names.some((y) => st.norm(y) === st.norm(x))) names.push(x);
    const on = (x) => a.values.some((y) => st.norm(y.name) === st.norm(x));
    const fresh = inp({ placeholder: 'Otro…', 'aria-label': `Añadir ${st.axisName(a.id).toLowerCase()}`, class: 'inp optnew', enterkeyhint: 'done' });
    const add = () => { const l = fresh.value.split(',').map((x) => x.trim()).filter(Boolean); if (!l.length) return; fresh.value = ''; l.forEach((x) => st.toggleValue(vid, a.id, x, true)); refresh(); };
    fresh.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    fresh.addEventListener('change', add);
    return h('div', { class: 'field' }, h('div', { class: 'axhead' }, h('span', { class: 'lbl' }, st.axisName(a.id)),
      h('button', { class: 'linkbtn', onclick: () => { const u = undoable(`Quitado: ${st.axisName(a.id).toLowerCase()}`); st.setOpts(vid, opts.filter((x) => x.id !== a.id)); refresh(); u(); } }, 'Quitar')),
      h('div', { class: 'chipset' }, names.map((x) => h('button', { class: 'chip' + (on(x) ? ' on' : ''), 'aria-pressed': String(on(x)), onclick: () => { const was = on(x), u = undoable(`«${x}» quitado`), keep = was && st.ownPhotos(vid).length + st.movesOf(vid).length; st.toggleValue(vid, a.id, x, !was); refresh(); if (keep) u(); } }, dot(a.id, x), x)), fresh));
  };
  const free = sug.filter((x) => !opts.some((a) => a.id === x.id) && AXES.some((y) => y[0] === x.id && !y.off));
  const old = st.fromFields(v);
  return [
    !opts.length ? h('p', { class: 'muted', style: 'margin:4px 0 10px' }, '¿En qué cambia? Toca una y marca las que hay. Si solo hay una versión, déjalo así.') : null,
    old.length ? h('button', { class: 'btn small', style: 'margin-bottom:10px', onclick: () => { old.forEach((o) => o.names.forEach((x) => st.toggleValue(vid, o.id, x, true))); refresh(); } }, `Crear las de «${old.map((o) => o.names.join(', ')).join('» y «')}»`) : null,
    opts.map(axis),
    opts.length < st.MAX_AXES ? h('div', { class: 'chipset' }, free.map((x) => h('button', { class: 'chip', onclick: () => addAxis(x.id) }, icon('plus'), st.axisName(x.id))),
      h('button', { class: 'chip', onclick: () => { const s = openSheet('¿En qué más cambia?', () => [h('div', { class: 'chipset' }, AXES.filter((y) => !y.off && !(st.getVariant(vid).opts || []).some((a) => a.id === y[0])).map(([id, l]) => h('button', { class: 'chip', onclick: () => { s.close(); addAxis(id); } }, l))),
        h('button', { class: 'linkbtn', style: 'margin-top:12px', onclick: () => openMenu('axes') }, 'Añadir una nueva a la lista')], { live: true, sig: () => JSON.stringify(AXES) }); } }, icon('plus'), 'Otra')) : h('p', { class: 'hint' }, 'Como mucho, tres: es lo que admiten las tiendas.'),
    n ? [h('p', { class: 'hint' }, `${plural(n, 'variante', 'variantes')}. El precio y el coste de cada una, en «Precio y margen».`), h('button', { class: 'linkbtn', style: 'padding:0', onclick: () => renameValues(vid, refresh) }, 'Cambiar nombres')] : null,
  ];
}

// Precio, coste y margen de cada combinación. Arriba, lo mismo para todas o para las de un tamaño, un papel…
let bulkVal = '';
export function priceTable(vid, refresh) {
  const v = st.getVariant(vid), all = st.combosOf(v, { all: true }), axes = st.axesOf(v), none = st.unpriced(v);
  const read = (i) => { const x = num(i.value); return x === null || isNaN(x) ? null : st.round(x); };
  const show = (x) => (x === null ? '' : String(x).replace('.', ','));
  const opts = [['', 'Todas'], ...(none.length && none.length < all.length ? [['-', 'Las que no tienen precio']] : []), ...(axes.length > 1 ? valueOptions(v).slice(1) : [])];
  if (!opts.some((x) => x[0] === bulkVal)) bulkVal = '';
  const bp = numInput('', { 'aria-label': 'Precio para varias', enterkeyhint: 'done' }), bc = numInput('', { 'aria-label': 'Coste para varias', enterkeyhint: 'done' });
  const put = () => {
    const p = read(bp), c = read(bc);
    if (p === null && c === null) return toast('Escribe el precio, el coste o los dos');
    const l = all.filter((x) => !x.off && (bulkVal === '' || (bulkVal === '-' ? !(x.price > 0) : x.vals.includes(bulkVal)))), was = { combos: st.clone(v.combos || {}), opts: st.clone(v.opts), byCombo: !!v.byCombo, price: v.price, costMat: v.costMat };
    st.editCombo(vid, l.map((x) => x.key), { ...(p === null ? {} : { price: p }), ...(c === null ? {} : { costMat: c }) });
    refresh();
    toast(`Puesto en ${plural(l.length, 'variante', 'variantes')}`, { ms: 7000, action: 'Deshacer', onAction: () => { st.updateVariant(vid, was); refresh(); } });
  };
  for (const i of [bp, bc]) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); put(); } });
  // Al escribir solo cambia el margen de su fila: la tabla no salta.
  const row = (c) => {
    const m = h('small'), paint = () => { const x = st.comboOf(st.getVariant(vid), c.key), w = x && !x.off && st.worstMargin(st.asCombo(st.getVariant(vid), c.key)); m.className = w ? w.level : ''; m.textContent = x?.off ? 'no se hace' : w ? `margen ${st.fmtMoney(w.margin)} (${w.pct} %)` : 'falta el precio'; };
    const cell = (key, label) => { const i = numInput(show(c[key]), { 'aria-label': `${label} de ${c.label}` }); i.addEventListener('change', () => { st.editCombo(vid, c.key, { [key]: read(i) }); paint(); }); return h('div', { class: 'inline', 'data-l': label }, i, h('span', { class: 'unit' }, '€')); };
    paint();
    return h('div', { class: 'crow' + (c.off ? ' off' : ''), 'data-pick': `c:${vid}~${c.key}` }, h('label', { class: 'cname' }, h('input', { type: 'checkbox', checked: !c.off, 'aria-label': `Se hace ${c.label}`, onchange: (e) => { st.editCombo(vid, c.key, { off: !e.target.checked }); refresh(); } }), h('span', {}, c.label, m)),
      c.off ? null : [cell('price', 'Precio'), cell('costMat', 'Coste')]);
  };
  const box = h('div', { class: 'ctable' });
  return [
    all.length > 1 ? h('div', { class: 'bulk' }, field('Poner lo mismo a', select(opts, bulkVal, { 'aria-label': 'A cuáles', onchange: (e) => { bulkVal = e.target.value; } })),
      h('div', { class: 'bulkin' }, field('Precio', h('div', { class: 'inline' }, bp, h('span', { class: 'unit' }, '€'))), field('Coste', h('div', { class: 'inline' }, bc, h('span', { class: 'unit' }, '€'))), h('button', { class: 'btn', onclick: put }, 'Poner'))) : null,
    h('div', { class: 'crow chead' }, h('span', { class: 'cname' }, 'Variante'), h('span', {}, st.S.settings.priceWithVat ? 'Precio con IVA' : 'Precio sin IVA'), h('span', {}, 'Coste sin IVA')),
    (setKids(box, all.map(row)), box),
    h('p', { class: 'hint' }, 'Quita la marca a las que no hacéis.', st.S.settings.channels?.length && (v.channels || []).length > 1 ? ' El margen es el del canal que menos deja.' : ''),
  ];
}
export function renameValues(vid, refresh) {
  const s = openSheet('Cambiar nombres', () => st.axesOf(st.getVariant(vid)).map((a) => [h('h3', {}, st.axisName(a.id)), a.values.map((x) => { const i = inp({ value: x.name, 'aria-label': 'Nombre', style: 'margin-bottom:8px' }); i.addEventListener('change', () => { const t = i.value.trim(); if (t) st.editValue(vid, a.id, x.id, { name: t }); else i.value = x.name; }); return i; })]), { onClose: refresh });
}
// Unidades por variante, en Existencias.
export function comboStock(vid, refresh) {
  const v = st.getVariant(vid), l = st.combosOf(v), loose = st.looseQty(v);
  return [l.map((c) => { const i = numInput(st.comboQty(vid, c.key), { 'aria-label': `Unidades de ${c.label}` }); i.addEventListener('change', () => { const x = num(i.value); if (x >= 0) st.setComboQty(vid, c.key, x); refresh(); });
    return h('div', { class: 'crow' }, h('span', { class: 'cname' }, c.label), h('div', { class: 'inline' }, i, h('span', { class: 'unit' }, 'ud.'))); }),
  h('p', { class: 'hint' }, `En total, ${v.qty ?? 0}.${loose ? ` ${loose === 1 ? 'Una está' : loose + ' están'} sin repartir: escribe cuántas hay de cada y se descuentan de ahí.` : ''}`)];
}

// ── Fotos del producto ─────────────────────────────────────
export const valueOptions = (v) => [['', 'De todas'], ...st.axesOf(v).flatMap((a) => a.values.map((x) => [st.vid(a, x), `${st.axisName(a.id)}: ${x.name}`]))];
export function photosBlock(vid, refresh) {
  const v = st.getVariant(vid), all = st.ownPhotos(vid), ax = st.photoAxis(v);
  const add = async (val, files = null) => {
    const fs = files || await pickFiles('image/*', { multiple: true });
    if (!fs.length) return;
    let n = 0;
    for (const f of fs) n += await addPhotos([f], { workId: v.workId, variantId: vid, val: val || st.valueByName(v, f.name) });
    refresh();
    if (n) toast(`${plural(n, 'foto añadida', 'fotos añadidas')}`);
  };
  const group = (title, val, l, d = null) => {
    const box = h('div', { class: 'phg' }, title ? h('div', { class: 'lbl' }, d, title, l.length ? h('small', {}, ` ${l.length}`) : null) : null,
      h('div', { class: 'pgrid' }, l.map((f) => h('button', { class: 'pth', 'aria-label': 'Ver la foto', onclick: () => openPhoto(f.id, { onChange: refresh }) }, h('span', { class: 'ph' }, icon('image')), thumbImg(f), f.id === all[0]?.id && all.length > 1 ? h('span', { class: 'star' }, icon('star')) : null, !f.driveId ? h('span', { class: 'pend', title: 'Pendiente de subir a Drive' }, icon('cloud')) : null)),
        h('button', { class: 'pth add', 'aria-label': `Añadir fotos${title ? ': ' + title : ''}`, onclick: () => add(val) }, icon('plus'), h('small', {}, 'Fotos'))));
    box.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); box.classList.add('drop-on'); });
    box.addEventListener('dragleave', () => box.classList.remove('drop-on'));
    box.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); box.classList.remove('drop-on'); add(val, [...(e.dataTransfer?.files || [])].filter((f) => /^image\/|\.hei[cf]$/i.test(f.type + f.name))); });
    return box;
  };
  const vals = st.axesOf(v).flatMap((a) => a.values.map((x) => ({ a, x, id: st.vid(a, x) }))).filter((o) => o.a === ax || all.some((f) => f.val === o.id));
  const known = new Set(vals.map((o) => o.id));
  return [
    group(ax ? 'De todas' : '', '', all.filter((f) => !known.has(f.val))),
    vals.map((o) => group(o.x.name, o.id, all.filter((f) => f.val === o.id), dot(o.a.id, o.x.name))),
    h('p', { class: 'hint' }, all.length ? 'En la web salen estas primero, y al elegir un color se ven las suyas. Toca una para cambiar de qué variante es.' : `Camisetas puestas, láminas enmarcadas, montajes… Sin fotos propias, la web enseña las del diseño.${ax ? ' Si el nombre del archivo lleva el color, la app lo pone sola.' : ''}`),
  ];
}

// ── Ajustes › Productos: en qué cambia cada tipo de producto ─
export function kindAxesBlock(k, put) {
  const l = st.kindAxes(k), save = (axes) => put({ axes });
  const values = (id) => listSheet(st.axisName(id), {
    hint: 'Las que se ofrecen al marcar las variantes. Lo que añadáis en vuestros productos se ofrece solo.', placeholder: 'Se pueden poner varias, separadas por comas',
    items: () => { const n = new Map(); for (const v of st.ofKind(k.type.id, k.code)) for (const a of v.opts || []) if (a.id === id) for (const x of a.values) n.set(x.name, (n.get(x.name) || 0) + 1); return (st.kindAxes(k).find((a) => a.id === id)?.values || []).map((x) => ({ id: x, label: x, used: n.get(x) || 0 })); },
    rename: (x, t) => { edit(id, (vs) => [...new Set(vs.map((y) => (y === x.id ? t : y)))]); for (const v of st.ofKind(k.type.id, k.code)) for (const a of v.opts || []) if (a.id === id) for (const y of a.values) if (y.name === x.id) st.editValue(v.id, id, y.id, { name: t }); },
    move: (rows) => edit(id, () => rows.map((x) => x.id)), add: (t) => edit(id, (vs) => [...new Set([...vs, ...t.split(',').map((x) => x.trim()).filter(Boolean)])]), remove: (x) => edit(id, (vs) => vs.filter((y) => y !== x.id)),
  });
  const edit = (id, fn) => save(st.kindAxes(k).map((a) => (a.id === id ? { ...a, values: fn(a.values) } : a)));
  const rest = AXES.filter((x) => !x.off && !l.some((a) => a.id === x[0]));
  return [
    l.map((a) => h('div', { class: 'lrow' }, h('button', { class: 'row srow', style: 'flex:1;margin:0', onclick: () => values(a.id) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, st.axisName(a.id)), h('div', { class: 'row-sub' }, a.values.join(', ') || 'sin opciones puestas')), icon('chevron')),
      h('button', { class: 'icon-btn', 'aria-label': `Quitar ${st.axisName(a.id)}`, title: 'Dejar de ofrecerla (la que ya esté puesta sigue)', onclick: () => save(l.filter((x) => x !== a)) }, icon('x')))),
    h('div', { class: 'chipset', style: 'margin-top:8px' }, rest.map(([id, t]) => h('button', { class: 'chip', onclick: () => save([...l, { id, values: [] }]) }, icon('plus'), t)), h('button', { class: 'linkbtn', onclick: () => openMenu('axes') }, 'Otra')),
  ];
}

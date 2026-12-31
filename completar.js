// Completar lo que falta: una cola por cada hueco (precio, coste, foto, descripciones, medidas, peso, sección).
// Se rellena uno, se guarda y sale el siguiente, sin buscar ficha a ficha.
import * as st from './store.js';
import * as g from './google.js';
import { addPhotos } from './files.js';
import { shopOf, shopTitle, sectionSelect, proposedSection } from './shop.js';
import { DESC, LANG_NAME } from './idiomas.js';
import { openWriter } from './redactar.js';
import { h, icon, field, numInput, inp, toggle, toast, openSheet, pickFiles, setKids, nav } from './ui.js';

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const none = (x) => x === null || x === undefined || x === '';
const num = (s) => { const t = String(s).trim().replace(',', '.'); return t === '' ? null : +t; };
const works = () => st.works().filter((w) => !w.dest && !st.isPersonal(w));
const forShop = (w) => w.sell === 'si' || st.variantsOf(w.id).some((v) => shopOf(v).on);
const prods = () => works().flatMap((w) => st.variantsOf(w.id)).filter((v) => !['Pausada', 'Retirada'].includes(v.state));
// Un hueco por variante: cada una tiene su precio y su coste.
const each = (test) => prods().flatMap((v) => (st.hasOpts(v) ? st.combosOf(v).filter((c) => test(c)).map((c) => ({ v, c })) : test(v) ? [{ v, c: null }] : []));
const hand = () => prods().filter((v) => shopOf(v).on && !v.onDemand);

export const LACKS = [
  { id: 'precio', name: 'Sin precio', list: () => each((x) => !(+x.price > 0)) },
  { id: 'coste', name: 'Sin coste', list: () => each((x) => none(x.costMat)) },
  { id: 'foto', name: 'Sin foto', list: () => works().filter((w) => !st.photosOf(w.id).length).map((w) => ({ w })) },
  ...['es', 'ca', 'en'].map((l) => ({ id: 'desc-' + l, lang: l, name: `Sin descripción en ${LANG_NAME[l]}`, list: () => works().filter((w) => forShop(w) && !w[DESC[l]]).map((w) => ({ w })) })),
  { id: 'seccion', name: 'Sin sección en la web', list: () => prods().filter((v) => shopOf(v).on && !shopOf(v).sec).map((v) => ({ v })) },
  { id: 'medidas', name: 'Sin medidas', list: () => hand().filter((v) => !v.fields?.medidas && !st.axesOf(v).some((a) => a.id === 'tamano')).map((v) => ({ v })) },
  { id: 'peso', name: 'Sin peso para el envío', list: () => hand().filter((v) => !(+v.fields?.peso > 0)).map((v) => ({ v })) },
];
export const lackCount = () => LACKS.reduce((a, x) => a + x.list().length, 0);
const keyOf = (x) => (x.w ? x.w.id : x.v.id + '|' + (x.c?.key || ''));

export function openGaps() {
  const s = openSheet('Completar lo que falta', () => {
    const l = LACKS.map((k) => [k, k.list().length]).filter((x) => x[1]);
    const noDesc = [...new Set(LACKS.filter((k) => k.lang).flatMap((k) => k.list().map((x) => x.w.id)))];
    return [
      l.length ? h('p', { class: 'muted' }, 'Toca uno y se van rellenando seguidos. No cuentan las obras personales ni las vendidas o descartadas. Las descripciones, solo de lo que va a la tienda.') : h('p', { class: 'note-box' }, 'No falta nada. Todo lo que está a la venta tiene sus datos.'),
      h('div', { class: 'list' }, l.map(([k, n]) => h('button', { class: 'row', 'data-lack': k.id, onclick: () => openQueue(k.id, () => s.refresh()) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, k.name)), h('b', {}, String(n)), icon('chevron')))),
      noDesc.length ? h('button', { class: 'btn block', style: 'margin-top:12px', onclick: () => openWriter(noDesc, { done: () => s.refresh() }) }, icon('edit'), `Escribir las descripciones con Claude (${noDesc.length})`) : null,
    ];
  }, { live: true, sig: () => JSON.stringify(LACKS.map((k) => k.list().length)) });
}

// El precio o el coste que más se repite en los demás de su tipo.
function usual({ v, c }, key) {
  const w = st.getWork(v.workId), n = new Map();
  for (const x of st.ofKind(w.type, v.support)) if (x.id !== v.id || c) for (const y of st.hasOpts(x) ? st.combosOf(x) : [x]) if (+y[key] > 0 && (!c || y.label === c.label || !st.hasOpts(x))) n.set(+y[key], (n.get(+y[key]) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
}

export function openQueue(id, done) {
  const k = LACKS.find((x) => x.id === id), skipped = new Set();
  let total = 0, count = 0;
  const left = () => k.list().filter((x) => !skipped.has(keyOf(x)));
  total = left().length;
  const next = () => { count++; if (left().length) s.refresh(); else { s.close(); toast(skipped.size ? `Hecho. ${plural(skipped.size, 'saltado', 'saltados')}.` : 'Hecho, no queda ninguno.'); } };
  const s = openSheet(k.name, () => {
    const x = left()[0];
    if (!x) return h('p', { class: 'muted' }, 'No queda ninguno.');
    const w = x.w || st.getWork(x.v.workId), v = x.v, cover = st.coverOf(w), pic = h('div', { class: 'gap-pic' }, st.getType(w.type)?.icon || '');
    if (cover) g.thumbURL(cover).then((u) => { if (u) setKids(pic, h('img', { src: u, alt: '' })); });
    const skip = h('button', { class: 'btn', onclick: () => { skipped.add(keyOf(x)); next(); } }, 'Saltar');
    const open = h('button', { class: 'linkbtn', onclick: async () => { const m = await import('./work.js'); if (v) m.openVariant(v.id, () => s.refresh()); else m.openWork(w.id); } }, 'Abrir la ficha');
    const save = (fn) => { if (fn() !== false) next(); };
    const bar = (fn) => h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => save(fn) }, left().length > 1 ? 'Guardar y siguiente' : 'Guardar'), skip);
    const enter = (el, fn, ctrl) => { el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (!ctrl || e.ctrlKey || e.metaKey)) { e.preventDefault(); save(fn); } }); setTimeout(() => { if (el.isConnected && !matchMedia('(pointer: coarse)').matches) el.focus(); }, 60); return el; };
    let body;
    if (id === 'precio' || id === 'coste') {
      const key = id === 'precio' ? 'price' : 'costMat', el = numInput('', { 'aria-label': id === 'precio' ? 'Precio' : 'Coste' }), out = h('small', { class: 'hint' });
      const put = () => { const n = num(el.value); if (n === null || isNaN(n) || n < 0 || (id === 'precio' && !n)) { toast(id === 'precio' ? 'Escribe el precio' : 'Escribe el coste. Si no cuesta nada, un 0'); return false; } if (x.c) st.editCombo(v.id, x.c.key, { [key]: n }); else st.updateVariant(v.id, { [key]: n }); };
      enter(el, put);
      const calc = () => { const n = num(el.value), m = n > 0 && id === 'precio' ? st.marginsOf({ ...v, price: n, costMat: x.c ? x.c.costMat : v.costMat, opts: [] }).sort((a, b) => a.pct - b.pct)[0] : null; out.textContent = m ? `Deja ${st.fmtMoney(m.margin)} (${m.pct} %)` : ''; };
      el.addEventListener('input', calc);
      const u = usual(x, key);
      body = [field(id === 'precio' ? (st.S.settings.priceWithVat ? 'Precio con IVA' : 'Precio sin IVA') : 'Coste por unidad, sin IVA', h('div', { class: 'inline' }, el, h('span', { class: 'unit' }, '€'))), out,
        u.length ? h('div', { class: 'chips' }, h('span', { class: 'lbl' }, 'Como otros iguales:'), u.map((n) => h('button', { class: 'chip', onclick: () => { el.value = st.fmtNum(n); calc(); el.focus(); } }, st.fmtMoney(n)))) : null, bar(put)];
    } else if (id === 'foto') {
      const add = async (capture) => { const f = await pickFiles('image/*,.tif,.tiff', { capture, multiple: !capture }); if (f.length && (await addPhotos(f, { workId: w.id }))) next(); };
      body = [h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => add(false) }, icon('images'), 'Elegir fotos'), h('button', { class: 'btn', onclick: () => add(true) }, icon('camera'), 'Hacer una foto'), skip)];
    } else if (k.lang) {
      const el = h('textarea', { class: 'inp', rows: 7, 'aria-label': 'Descripción' }), put = () => { const t = el.value.trim(); if (!t) { toast('Escribe la descripción o sáltala'); return false; } st.updateWork(w.id, { [DESC[k.lang]]: t }); };
      enter(el, put, true);
      const other = k.lang !== 'es' ? w.descEs : w.descInt;
      body = [other ? h('div', { class: 'note-box', style: 'white-space:pre-line' }, h('b', {}, k.lang !== 'es' ? 'En castellano: ' : 'Descripción interna: '), other) : null, field(`Descripción en ${LANG_NAME[k.lang]}`, el, 'Control + Intro guarda y pasa a la siguiente'), bar(put)];
    } else if (id === 'seccion') {
      const p = proposedSection(w, v); let val = p;
      body = [field('Sección de la web', sectionSelect(p, (y) => { val = y; }), p ? 'La propuesta, por el tipo de producto' : null), bar(() => { if (!val) { toast('Elige una sección'); return false; } st.updateShop(v.id, { sec: val }); })];
    } else {
      const isW = id === 'peso', el = isW ? numInput('', { 'aria-label': 'Peso' }) : inp({ placeholder: '12 × 8 × 5 cm', 'aria-label': 'Medidas' });
      const put = () => { const t = isW ? num(el.value) : el.value.trim(); if (!t || (isW && !(t > 0))) { toast(isW ? 'Escribe el peso en gramos' : 'Escribe las medidas'); return false; } st.updateVariant(v.id, { fields: { [id]: t } }); };
      enter(el, put);
      body = [field(isW ? 'Peso con su embalaje' : 'Medidas', isW ? h('div', { class: 'inline' }, el, h('span', { class: 'unit' }, 'g')) : el), bar(put)];
    }
    return [
      h('div', { class: 'gap-head' }, pic, h('div', {}, h('small', { class: 'muted' }, `${count + 1} de ${Math.max(total, count + left().length)}`), h('div', { class: 'row-title' }, v ? `${v.code} · ${st.workTitle(w)}` : `${w.code || ''} ${st.workTitle(w)}`.trim()), h('div', { class: 'row-sub' }, v ? [v.supportName, v.label, x.c?.label].filter(Boolean).join(' · ') : st.getType(w.type)?.name || ''), open)),
      body];
  }, { onClose: () => { done?.(); nav.rerender?.(); } });
}

// Importación de fichas preparadas por Claude (de listas, notas, fotos de libretas, la hoja de cálculo…).
// Reglas: solo fichas nuevas; nunca se sobrescribe nada; lo que completa una ficha existente es un «añadido»
// que solo rellena lo vacío; todo llega con su origen y la marca «importado» hasta que lo reviséis.
import * as st from './store.js';
import { DESTS, SELL, VARIANT_STATES, SUPPLIER_STATES, SUPPLIER_PAY } from './types.js';
import { menuItems } from './menus.js';
import { h, icon, badge, toggle, toast, openSheet, nav } from './ui.js';

export const WORKS_KIND = 'works';
export const SUPPLIERS_KIND = 'suppliers';
const TEXT_KEYS = ['descInt', 'descEs', 'descCa', 'descEn', 'next', 'collection'];
const LIST_KEYS = ['themes', 'styles'];
const n = (x) => st.norm(x);
const str = (x) => (x === null || x === undefined ? '' : String(x).trim());
const num = (x) => (x === null || x === undefined || x === '' ? null : typeof x === 'number' ? x : +String(x).replace(',', '.'));
const DATE_RE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

function findType(x) {
  const t = n(x);
  if (!t) return null;
  return st.types().find((ty) => n(ty.id) === t || n(ty.name) === t || n(ty.short) === t) || null;
}
const findPerson = (name) => st.people().find((p) => n(p.name) === n(name)) || null;
function findWork(ref) {
  const r = n(ref);
  return st.works().find((w) => n(w.code) === r) || st.works().find((w) => n(w.name) === r) || null;
}
// Ajusta un valor al campo del tipo. Devuelve { value } o { doubt } si no encaja.
function fitField(def, raw) {
  if (raw === null || raw === undefined || raw === '') return { value: undefined };
  switch (def.kind) {
    case 'number': { const v = num(raw); return isNaN(v) ? { doubt: `«${def.label}»: «${raw}» no es un número` } : { value: v }; }
    case 'yesno': { const v = n(raw); return ['si', 'yes', 'true'].includes(v) ? { value: 'si' } : ['no', 'false'].includes(v) ? { value: 'no' } : { doubt: `«${def.label}»: «${raw}» no es sí ni no` }; }
    case 'ynu': { const v = n(raw); return ['si', 'yes', 'true'].includes(v) ? { value: 'si' } : ['no', 'false'].includes(v) ? { value: 'no' } : ['unknown', 'sin comprobar', ''].includes(v) ? { value: 'unknown' } : { doubt: `«${def.label}»: «${raw}» no es sí, no ni «sin comprobar»` }; }
    case 'choice': { const o = def.options.find((x) => n(x) === n(raw)); return o ? { value: o } : { doubt: `«${def.label}»: «${raw}» no está entre las opciones (${def.options.join(', ')})` }; }
    case 'multi': {
      const vals = [].concat(raw).map(str).filter(Boolean);
      const ok = vals.map((v) => def.options.find((x) => n(x) === n(v))).filter(Boolean);
      const bad = vals.filter((v) => !def.options.some((x) => n(x) === n(v)));
      return bad.length ? { value: ok.length ? ok : undefined, doubt: `«${def.label}»: no están entre las opciones: ${bad.join(', ')}` } : { value: ok };
    }
    case 'date': return DATE_RE.test(str(raw)) ? { value: str(raw) } : { doubt: `«${def.label}»: «${raw}» no es una fecha AAAA-MM-DD` };
    default: return { value: str(raw) };
  }
}

// Prepara lo que se va a importar, sin tocar nada todavía.
export function planImport(json) {
  const errors = [];
  if (!json || json.app !== 'gestor-disenos' || json.kind !== WORKS_KIND || !Array.isArray(json.works)) {
    return { errors: ['No es un archivo de fichas del gestor de diseños.'] };
  }
  const origin = str(json.origin) || 'importado ' + st.ymd();
  const plan = { origin, creates: [], additions: [], doubts: [...[].concat(json.doubts || []).map(str).filter(Boolean)], newValues: [], errors };
  const known = {
    themes: new Set(st.suggestions('themes').map(n)), styles: new Set(st.suggestions('styles').map(n)),
    collection: new Set(st.suggestions('collection').map(n)), material: new Set(st.suggestions('material').map(n)),
  };
  const noteNew = (kind, v) => { if (v && !known[kind].has(n(v))) { known[kind].add(n(v)); plan.newValues.push(`${{ themes: 'Temática', styles: 'Estilo', collection: 'Colección', material: 'Material' }[kind]}: ${v}`); } };

  json.works.forEach((raw, i) => {
    const name = str(raw?.name);
    const tag = name || `Ficha ${i + 1}`;
    const doubts = [...[].concat(raw?.doubts || []).map(str).filter(Boolean)];
    const type = raw?.type ? findType(raw.type) : null;
    if (raw?.type && !type) doubts.push(`El tipo «${raw.type}» no existe: la ficha queda sin tipo.`);
    if (!raw?.type) doubts.push('No dice de qué tipo es.');
    if (!name) doubts.push('No tiene nombre.');
    const work = { name, type: type?.id || null, fields: {}, notes: str(raw?.notes) };
    // Autores por nombre (tal como están en Ajustes › Personas).
    const authors = [];
    for (const a of [].concat(raw?.authors || [])) { const p = findPerson(a); if (p) authors.push(p.id); else doubts.push(`Autor «${a}»: no hay nadie con ese nombre en Ajustes › Personas.`); }
    work.authors = uniqIds(authors);
    if (!authors.length && !raw?.authors) doubts.push('No dice quién es el autor.');
    if (raw?.date) { if (DATE_RE.test(str(raw.date))) work.date = str(raw.date); else doubts.push(`Fecha «${raw.date}»: escribe AAAA-MM-DD, AAAA-MM o AAAA.`); } else work.date = '';
    if (raw?.state) { if (type?.workStates.some((s) => n(s) === n(raw.state))) work.state = type.workStates.find((s) => n(s) === n(raw.state)); else doubts.push(`Estado «${raw.state}»: no es uno de los pasos de ${type?.name || 'este tipo'}.`); }
    if (raw?.dest) { const d = DESTS.find((x) => x[0] && (n(x[0]) === n(raw.dest) || n(x[1]) === n(raw.dest))); if (d) work.dest = d[0]; else doubts.push(`Destino «${raw.dest}» no existe.`); }
    if (raw?.sell) { const d = SELL.find((x) => n(x[0]) === n(raw.sell) || n(x[1]) === n(raw.sell)); if (d) work.sell = d[0]; else doubts.push(`«Tienda o personal»: «${raw.sell}» no es ninguna de las opciones.`); }
    for (const k of TEXT_KEYS) if (str(raw?.[k])) work[k] = str(raw[k]);
    for (const k of LIST_KEYS) if (raw?.[k]) { work[k] = [...new Set([].concat(raw[k]).map(str).filter(Boolean))]; work[k].forEach((v) => noteNew(k, v)); }
    if (work.collection) noteNew('collection', work.collection);
    if (raw?.tags) { const ok = [].concat(raw.tags).filter((t) => (st.S.settings.tags || []).includes(n(t))).map(n); const bad = [].concat(raw.tags).filter((t) => !(st.S.settings.tags || []).includes(n(t))); work.tags = ok; if (bad.length) doubts.push(`Etiquetas que no están en la lista: ${bad.join(', ')}.`); }
    // Campos del tipo: lo que no encaja no se pierde, va a las notas.
    const extra = [];
    for (const [k, v] of Object.entries(raw?.fields || {})) {
      const def = (type?.workFields || []).find((f) => f.id === k || n(f.label) === n(k));
      if (!def) { extra.push(`${k}: ${Array.isArray(v) ? v.join(', ') : v}`); continue; }
      const r = fitField(def, v);
      if (r.value !== undefined) work.fields[def.id] = r.value;
      if (r.doubt) { doubts.push(r.doubt); if (r.value === undefined) extra.push(`${def.label}: ${v}`); }
    }
    if (extra.length) { work.notes = [work.notes, 'Otros datos importados:\n' + extra.join('\n')].filter(Boolean).join('\n\n'); doubts.push(`Datos sin campo propio, guardados en Notas: ${extra.map((x) => x.split(':')[0]).join(', ')}.`); }
    // Variantes
    const variants = [];
    for (const rv of [].concat(raw?.variants || [])) {
      const sup = (type?.supports || []).find((s) => n(s.code) === n(rv?.support) || n(s.name) === n(rv?.support));
      if (rv?.support && !sup) doubts.push(`Producto «${rv.support}»: no es un tipo de producto de ${type?.name || 'este tipo'}.`);
      const v = { support: sup?.code || null, patch: {}, fields: {} };
      if (str(rv?.label)) v.patch.label = str(rv.label);
      for (const k of ['price', 'costMat', 'hours', 'qty']) if (rv?.[k] !== undefined && rv?.[k] !== null && rv?.[k] !== '') { const x = num(rv[k]); if (isNaN(x)) doubts.push(`Producto ${sup?.name || ''}: «${k}» no es un número.`); else v.patch[k] = x; }
      if (rv?.vat !== undefined) { const x = num(rv.vat); if ([21, 10, 4, 0].includes(x)) v.patch.vat = x; else doubts.push(`IVA «${rv.vat}»: debe ser 21, 10, 4 o 0.`); }
      for (const k of ['material', 'finish', 'location']) if (str(rv?.[k])) { v.patch[k] = str(rv[k]); if (k === 'material') noteNew('material', v.patch[k]); }
      if (rv?.state) { const s = VARIANT_STATES.find((x) => n(x[0]) === n(rv.state) || n(x[1]) === n(rv.state)); if (s) v.patch.state = s[0]; else doubts.push(`Estado de producto «${rv.state}» no existe.`); }
      if (rv?.channels) { const chs = [].concat(rv.channels).map((c) => (st.S.settings.channels || []).find((x) => n(x) === n(c))).filter(Boolean); v.patch.channels = chs; }
      for (const [k, val] of Object.entries(rv?.fields || {})) {
        const def = (type?.variantFields || []).find((f) => f.id === k || n(f.label) === n(k)) || st.kindOf(type, sup?.code).fields.find((f) => !f.core && (f.id === k || n(f.label) === n(k)));
        if (!def) { doubts.push(`Producto: el campo «${k}» no existe; no se importa.`); continue; }
        const r = fitField(def, val);
        if (r.value !== undefined) v.fields[def.id] = r.value;
        if (r.doubt) doubts.push(r.doubt);
      }
      variants.push(v);
    }
    // ¿Ya existe una obra con ese nombre?
    const dup = name ? st.works().find((w) => n(w.name) === n(name) && (!type || w.type === type.id)) : null;
    plan.creates.push({ key: 'c' + i, tag, work, variants, doubts, dup: dup ? (dup.code || dup.name) : null, on: !dup, review: str(raw?.review) });
  });

  // Añadidos a fichas que ya existen: solo rellenan lo que está vacío.
  [].concat(json.additions || []).forEach((raw, i) => {
    const w = findWork(raw?.work);
    if (!w) { plan.doubts.push(`Añadido para «${raw?.work}»: no hay ninguna obra con ese código o nombre.`); return; }
    const type = st.getType(w.type);
    const sets = [];
    const skipped = [];
    for (const k of TEXT_KEYS) if (str(raw?.[k])) (str(w[k]) ? skipped : sets).push({ k, label: st.WORK_LABELS[k], val: str(raw[k]), cur: w[k] });
    for (const k of LIST_KEYS) if (raw?.[k]) { const add = [].concat(raw[k]).map(str).filter((x) => x && !(w[k] || []).some((y) => n(y) === n(x))); if (add.length) sets.push({ k, label: st.WORK_LABELS[k], val: add, list: true }); }
    for (const [k, v] of Object.entries(raw?.fields || {})) {
      const def = (type?.workFields || []).find((f) => f.id === k || n(f.label) === n(k));
      if (!def) { plan.doubts.push(`${w.code}: el campo «${k}» no existe en ${type?.name || 'su tipo'}.`); continue; }
      const r = fitField(def, v);
      if (r.doubt) plan.doubts.push(`${w.code}: ${r.doubt}`);
      if (r.value === undefined) continue;
      const cur = w.fields?.[def.id];
      if (cur !== undefined && cur !== '' && cur !== null) skipped.push({ k: 'f:' + def.id, label: def.label, val: r.value, cur });
      else sets.push({ k: 'f:' + def.id, label: def.label, val: r.value });
    }
    if (str(raw?.notes)) sets.push({ k: 'notes', label: 'Notas (se añade al final)', val: str(raw.notes), append: true });
    if (sets.length || skipped.length) plan.additions.push({ key: 'a' + i, workId: w.id, tag: `${w.code || ''} · ${st.workTitle(w)}`, sets, skipped, on: sets.length > 0 });
  });
  if (!plan.creates.length && !plan.additions.length) errors.push('El archivo no trae ninguna ficha ni ningún añadido.');
  return plan;
}
const uniqIds = (a) => [...new Set(a)];

// Aplica lo marcado. Devuelve cuántas fichas y añadidos se han hecho.
export function applyImport(plan) {
  let made = 0, added = 0;
  for (const c of plan.creates.filter((x) => x.on)) {
    const reviewNote = [c.review, ...c.doubts].filter(Boolean).join(' · ');
    const w = st.createWork({ name: c.work.name, type: c.work.type, fields: c.work.fields, authors: c.work.authors, date: c.work.date || undefined, notes: c.work.notes, origin: plan.origin, review: reviewNote ? { on: true, note: reviewNote.slice(0, 500) } : null });
    const { name, type, fields, authors, date, notes, ...rest } = c.work;
    st.updateWork(w.id, { ...rest, date: date || '', imported: true }, { log: false });
    for (const v of c.variants) {
      const nv = st.createVariant(w.id, v.support);
      if (nv) st.updateVariant(nv.id, { ...v.patch, ...(Object.keys(v.fields).length ? { fields: v.fields } : {}) });
    }
    made++;
  }
  for (const a of plan.additions.filter((x) => x.on)) {
    const w = st.getWork(a.workId);
    if (!w) continue;
    const patch = {};
    const fields = {};
    for (const s of a.sets) {
      if (s.k.startsWith('f:')) { if (w.fields?.[s.k.slice(2)] === undefined || w.fields?.[s.k.slice(2)] === '') fields[s.k.slice(2)] = s.val; }
      else if (s.list) patch[s.k] = [...(w[s.k] || []), ...s.val];
      else if (s.append) patch.notes = [w.notes, s.val].filter(Boolean).join('\n\n');
      else if (!str(w[s.k])) patch[s.k] = s.val;
    }
    if (Object.keys(fields).length) patch.fields = fields;
    const tag = 'Añadido importado: ' + plan.origin;
    const note = w.review?.note?.includes(tag) ? w.review.note : [tag, w.review?.note].filter(Boolean).join(' · ').slice(0, 500);
    if (Object.keys(patch).length) { st.updateWork(w.id, { ...patch, review: { on: true, note } }); added++; }
  }
  return { made, added };
}

// Pantalla de revisión: cada ficha y cada añadido con su casilla; dudas y valores nuevos a la vista.
export function reviewImport(json) {
  const plan = planImport(json);
  const s = openSheet('Importar fichas', () => {
    if (plan.errors?.length && !plan.creates?.length && !plan.additions?.length) return h('div', { class: 'note-box' }, plan.errors.join(' '));
    const chosen = plan.creates.filter((c) => c.on).length + plan.additions.filter((a) => a.on).length;
    const show = (v) => (Array.isArray(v) ? v.join(', ') : v === 'unknown' ? 'sin comprobar' : v === 'si' ? 'sí' : String(v));
    return [
      h('p', { class: 'muted' }, `Origen: ${plan.origin}. Nada de lo que ya tenéis se sobrescribe. Las fichas nuevas llegan marcadas «importado» para revisarlas.`),
      plan.creates.length ? [h('h3', {}, `Fichas nuevas (${plan.creates.length})`), plan.creates.map((c) => {
        const t = st.getType(c.work.type);
        const facts = [t?.name || 'sin tipo', st.personNames(c.work.authors), c.work.state, c.work.date, (c.work.themes || []).join(', '), c.variants.length ? `${c.variants.length} producto${c.variants.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
        return h('div', { class: 'imp' + (c.on ? '' : ' off') },
          toggle(c.tag, c.on, facts, (on) => { c.on = on; s.refresh(); }),
          c.dup ? h('p', { class: 'imp-warn' }, `Ya hay una obra con este nombre (${c.dup}). Desmarcada para no duplicarla.`) : null,
          Object.keys(c.work.fields).length ? h('p', { class: 'imp-sub' }, Object.entries(c.work.fields).map(([k, v]) => `${(t?.workFields || []).find((f) => f.id === k)?.label || k}: ${show(v)}`).join(' · ')) : null,
          c.doubts.length ? h('ul', { class: 'imp-doubts' }, c.doubts.map((d) => h('li', {}, d))) : null);
      })] : null,
      plan.additions.length ? [h('h3', {}, `Añadidos a fichas que ya existen (${plan.additions.length})`), plan.additions.map((a) => h('div', { class: 'imp' + (a.on ? '' : ' off') },
        toggle(a.tag, a.on, 'Solo rellena lo que está vacío', (on) => { a.on = on; s.refresh(); }),
        a.sets.length ? h('ul', { class: 'imp-sub' }, a.sets.map((x) => h('li', {}, `${x.label}: ${show(x.val)}`))) : null,
        a.skipped.length ? h('ul', { class: 'imp-doubts' }, a.skipped.map((x) => h('li', {}, `${x.label}: ya tiene «${show(x.cur)}»; no se cambia por «${show(x.val)}».`))) : null))] : null,
      plan.newValues.length ? [h('h3', {}, 'Valores nuevos'), h('p', { class: 'muted' }, 'No estaban en vuestras listas de sugerencias; se añadirán: ' + plan.newValues.join(' · '))] : null,
      plan.doubts.length ? [h('h3', {}, 'Dudas'), h('ul', { class: 'imp-doubts' }, plan.doubts.map((d) => h('li', {}, d)))] : null,
      h('button', { class: 'btn block primary', disabled: !chosen, onclick: () => {
        const r = applyImport(plan);
        s.close();
        toast(`${r.made} ficha${r.made === 1 ? '' : 's'} nueva${r.made === 1 ? '' : 's'}${r.added ? ` y ${r.added} añadido${r.added === 1 ? '' : 's'}` : ''}. Están en «Revisar».`, { ms: 6000 });
        nav.setTab?.('works');
      } }, chosen ? `Importar ${chosen === 1 ? '1 cosa' : chosen + ' cosas'}` : 'No hay nada marcado'),
    ];
  });
}

// ── Proveedores ────────────────────────────────────────────
// { app, kind: 'suppliers', origin, extraFields: ['Nombre de la casilla'], suppliers: [{ …claves de addSupplier, extra: { casilla: texto }, doubts: [] }] }
// Un proveedor que ya tiene ficha (mismo nombre) solo se completa: lo vacío, los precios y los enlaces que no estén.
const SUP_TEXT = { web: 'Web', email: 'Correo', phone: 'Teléfono', person: 'Contacto', address: 'Dirección', legal: 'Razón social', nif: 'NIF', customerNo: 'N.º de cliente', social: 'Redes', hours: 'Horario', minOrder: 'Pedido mínimo', discount: 'Descuentos', files: 'Archivos', returns: 'Devoluciones', notes: 'Notas' };
const SUP_NUM = { ship: 'Envío (€)', freeFrom: 'Envío gratis desde (€)', daysMin: 'Días, como poco', daysMax: 'Días, como mucho' };
const VAT = 1.21;
const list = (x) => (Array.isArray(x) ? x : x === null || x === undefined || x === '' ? [] : [x]);
const link = (x) => { try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(str(x)) ? str(x) : 'https://' + str(x)); return str(x) && /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
const pairId = (pairs, x) => pairs.find((p) => n(p[0]) === n(x) || n(p[1]) === n(x))?.[0];
const offerKey = (o) => [o.what, o.quality, o.size, o.finish, o.qty || 1].map(n).join('|');
const empty = (x) => x === null || x === undefined || x === '' || (Array.isArray(x) && !x.length);

export function planSuppliers(json) {
  const plan = { origin: str(json?.origin) || 'importado ' + st.ymd(), items: [], doubts: list(json?.doubts).map(str).filter(Boolean), error: '' };
  if (json?.app !== 'gestor-disenos' || json.kind !== SUPPLIERS_KIND || !Array.isArray(json.suppliers) || !json.suppliers.length) { plan.error = 'El archivo no trae ningún proveedor.'; return plan; }
  const words = st.wordItems('makes').map((x) => x.label);
  const word = (x) => words.find((y) => n(y) === n(x)) || str(x);
  const seen = new Set();
  json.suppliers.forEach((raw, i) => {
    raw = raw && typeof raw === 'object' ? raw : {};
    const name = str(raw.name), doubts = list(raw.doubts).map(str).filter(Boolean), bad = [], data = { name };
    for (const k in SUP_TEXT) if (str(raw[k])) data[k] = str(raw[k]);
    const number = (x, label, int) => { const v = num(x); if (v === null) return null; if (isNaN(v) || v < 0) { bad.push(`${label}: «${str(x)}» no es un número`); return null; } return int ? Math.round(v) : v; };
    for (const k in SUP_NUM) { const v = number(raw[k], SUP_NUM[k], k.startsWith('days')); if (v !== null) data[k] = v; }
    data.makes = uniqIds(list(raw.makes).map(word).filter(Boolean));
    if (raw.state) { const s = pairId(SUPPLIER_STATES, raw.state); if (s) data.state = s; else bad.push(`Situación «${raw.state}»: no está en vuestra lista`); }
    data.pay = uniqIds(list(raw.pay).map((p) => { const id = pairId(SUPPLIER_PAY, p); if (!id) bad.push(`Forma de pago «${str(p)}»: no está en vuestra lista`); return id; }).filter(Boolean));
    data.vatIn = raw.vatIn !== false;
    data.offers = list(raw.offers).filter((o) => o && typeof o === 'object').map((o) => ({ what: word(o.what), quality: str(o.quality), size: str(o.size), finish: str(o.finish), qty: number(o.qty, 'Cantidad', true), price: number(o.price, `Precio de ${str(o.what)}`), url: link(o.url), at: /^\d{4}-\d\d-\d\d$/.test(str(o.at)) && DATE_RE.test(str(o.at)) ? str(o.at) : '', notes: str(o.notes) }));
    data.links = list(raw.links).map((l) => ({ label: str(l?.label), url: link(l?.url) })).filter((l) => l.url);
    data.extra = Object.fromEntries(Object.entries(raw.extra && typeof raw.extra === 'object' ? raw.extra : {}).map(([k, v]) => [str(k), list(v).map(str).join(', ')]).filter(([k, v]) => k && v));
    doubts.push(...bad);
    const cur = st.supplierByName(name), item = { data, doubts, id: cur?.id || null, tag: name || `Proveedor ${i + 1} (sin nombre)`, on: !!name };
    if (seen.has(n(name))) { item.on = false; item.warn = 'Está repetido en el archivo.'; }
    if (!name) item.warn = 'No tiene nombre: no se puede cargar.';
    seen.add(n(name));
    if (cur) Object.assign(item, fillSupplier(cur, item)), item.on = item.on && item.adds.length > 0;
    plan.items.push(item);
  });
  plan.fields = uniqIds([...list(json.extraFields).map(str), ...plan.items.flatMap((x) => Object.keys(x.data.extra))].filter(Boolean)).filter((f, i, l) => !extraId(f) && l.findIndex((x) => n(x) === n(f)) === i);
  return plan;
}
const extraId = (label) => menuItems('supExtra', st.S.settings.menus).find((x) => n(x.label) === n(label))?.id;
const doubtText = (d) => (d.length ? 'Por comprobar: ' + d.join(' · ') : '');

// Lo que se le puede añadir a una ficha que ya existe, sin cambiar nada de lo escrito.
function fillSupplier(cur, { data, doubts }) {
  const patch = {}, adds = [], skipped = [];
  for (const [k, label] of Object.entries({ ...SUP_TEXT, ...SUP_NUM })) {
    if (empty(data[k])) continue;
    if (empty(cur[k])) { patch[k] = data[k]; adds.push(`${label}: ${data[k]}`); } else if (k !== 'notes' && str(cur[k]) !== str(data[k])) skipped.push(`${label}: ya tiene «${cur[k]}»; no se cambia por «${data[k]}»`);
  }
  if (data.state && !cur.state) patch.state = data.state;
  const makes = data.makes.filter((m) => !(cur.makes || []).some((y) => n(y) === n(m)));
  if (makes.length) { patch.makes = [...(cur.makes || []), ...makes]; adds.push('Qué hace: ' + makes.join(', ')); }
  if (data.pay.length && empty(cur.pay)) { patch.pay = data.pay; adds.push('Formas de pago'); }
  const old = new Map((cur.offers || []).map((o) => [offerKey(o), o]));
  // Todos los precios de una ficha van igual, con IVA o sin él: los del archivo se pasan a como están los vuestros.
  const conv = cur.offers?.length && (cur.vatIn !== false) !== data.vatIn;
  const all = conv ? data.offers.map((o) => ({ ...o, price: o.price === null ? null : Math.round(o.price * (data.vatIn ? 1 / VAT : VAT) * 100) / 100 })) : data.offers;
  const offers = all.filter((o) => { const same = old.get(offerKey(o)); if (same && !empty(o.price) && +same.price !== o.price) skipped.push(`${o.what} ${o.quality}: ya hay un precio puesto (${same.price ?? 'vacío'}); el del archivo es ${o.price}`); return !same; });
  if (offers.length) {
    if (!cur.offers?.length) patch.vatIn = data.vatIn;
    if (conv) skipped.push(`Sus precios se cargan ${data.vatIn ? 'sin' : 'con'} IVA, como los que ya tiene la ficha`);
    patch.offers = offers; adds.push(offers.length === 1 ? '1 precio' : `${offers.length} precios`);
  }
  const links = data.links.filter((l) => !(cur.links || []).some((y) => link(y.url) === l.url));
  if (links.length) { patch.links = links; adds.push(links.length === 1 ? '1 enlace' : `${links.length} enlaces`); }
  const extra = Object.entries(data.extra).filter(([k]) => empty(cur.extra?.[extraId(k)]));
  if (extra.length) { patch.extra = Object.fromEntries(extra); adds.push(...extra.map(([k, v]) => `${k}: ${v}`)); }
  const note = doubtText(doubts);
  if (note && adds.length && !str(cur.notes).includes(note)) patch.addNote = note;
  return { patch, adds, skipped };
}

// Carga lo marcado. Devuelve cuántos se han creado y completado, y cómo deshacerlo.
export function applySuppliers(plan) {
  const on = plan.items.filter((x) => x.on && x.data.name), used = new Set(on.flatMap((x) => Object.keys(x.data.extra).map(n)));
  const items = menuItems('supExtra', st.S.settings.menus);
  const fresh = plan.fields.filter((f) => used.has(n(f)) && !extraId(f)).map((label) => ({ id: 'c-' + n(label).replace(/[^a-z0-9]+/g, '-').slice(0, 40), label }));
  if (fresh.length) st.putMenu('supExtra', [...items, ...fresh.filter((x, i) => !items.some((y) => y.id === x.id) && fresh.findIndex((y) => y.id === x.id) === i)]);
  const ids = (x) => x.map((y) => ({ id: st.uid(), ...y }));
  const extra = (x) => Object.fromEntries(Object.entries(x || {}).map(([k, v]) => [extraId(k), v]).filter(([k]) => k));
  const made = [], before = [];
  for (const it of on) {
    const cur = it.id ? st.getSupplier(it.id) : st.supplierByName(it.data.name);
    if (!cur) {
      made.push(st.addSupplier({ ...it.data, state: it.data.state || (SUPPLIER_STATES.some((x) => x[0] === 'mirar') ? 'mirar' : ''), offers: ids(it.data.offers), links: ids(it.data.links), extra: extra(it.data.extra), notes: [it.data.notes, doubtText(it.doubts)].filter(Boolean).join('\n\n') }).id);
      continue;
    }
    const { patch: { addNote, ...p }, adds } = fillSupplier(cur, it);
    if (!adds.length) continue;
    before.push(st.clone(cur));
    if (p.offers) p.offers = [...(cur.offers || []), ...ids(p.offers)];
    if (p.links) p.links = [...(cur.links || []), ...ids(p.links)];
    if (p.extra) p.extra = { ...(cur.extra || {}), ...extra(p.extra) };
    if (addNote) p.notes = [p.notes || cur.notes, addNote].filter(Boolean).join('\n\n');
    st.updateSupplier(cur.id, p);
  }
  return { made: made.length, filled: before.length, undo: () => { made.forEach((id) => st.deleteSupplier(id)); before.forEach((x) => st.restoreSupplier(x)); } };
}

export function reviewSuppliers(json) {
  const plan = planSuppliers(json);
  const pl = (k, a, b) => `${k} ${k === 1 ? a : b}`;
  const s = openSheet('Cargar proveedores', () => {
    if (plan.error) return h('div', { class: 'note-box' }, plan.error);
    const ok = plan.items.filter((x) => x.on && x.data.name).length;
    const card = (x) => {
      const d = x.data;
      const facts = x.id ? 'Solo se añade lo que falta' : [d.makes.join(', '), d.offers.length ? pl(d.offers.length, 'producto', 'productos') + (d.offers.some((o) => o.price === null) ? ` (${d.offers.filter((o) => o.price === null).length} sin precio)` : '') : 'sin precios', d.links.length ? pl(d.links.length, 'enlace', 'enlaces') : ''].filter(Boolean).join(' · ');
      const lines = x.id ? x.adds : [...Object.entries({ ...SUP_TEXT, ...SUP_NUM }).filter(([k]) => !empty(d[k])).map(([k, l]) => `${l}: ${d[k]}`), ...d.offers.map((o) => [[o.what, o.quality, o.size, o.finish].filter(Boolean).join(' '), o.qty ? `${o.qty} ud.` : '', o.price === null ? 'sin precio' : `${st.fmtMoney(o.price)}${d.vatIn ? '' : ' sin IVA'}`, o.notes].filter(Boolean).join(' · ')), ...Object.entries(d.extra).map(([k, v]) => `${k}: ${v}`)];
      return h('div', { class: 'imp' + (x.on ? '' : ' off') },
        toggle(x.tag, x.on, facts, (on) => { x.on = on && !!d.name; s.refresh(); }),
        x.warn ? h('p', { class: 'imp-warn' }, x.warn) : x.id && !x.adds.length ? h('p', { class: 'imp-sub' }, 'Ya lo tiene todo.') : null,
        lines.length ? h('details', { class: 'imp-sub', open: !!x.open, ontoggle: (e) => { x.open = e.target.open; } }, h('summary', {}, x.id ? `Qué se añade (${lines.length})` : 'Ver sus datos'), h('ul', {}, lines.map((l) => h('li', {}, l)))) : null,
        x.skipped?.length ? h('ul', { class: 'imp-doubts' }, x.skipped.map((l) => h('li', {}, l))) : null,
        x.doubts.length ? h('ul', { class: 'imp-doubts' }, x.doubts.map((l) => h('li', {}, l))) : null);
    };
    const news = plan.items.filter((x) => !x.id), olds = plan.items.filter((x) => x.id);
    return [
      h('p', { class: 'muted' }, `Origen: ${plan.origin}. No se cambia nada de lo que ya tenéis escrito. Lo que está por comprobar queda apuntado en las notas de cada ficha.`),
      news.length ? [h('h3', {}, `Fichas nuevas (${news.length})`), news.map(card)] : null,
      olds.length ? [h('h3', {}, `Ya tienen ficha (${olds.length})`), olds.map(card)] : null,
      plan.fields.length ? [h('h3', {}, 'Casillas nuevas en las fichas'), h('p', { class: 'muted' }, plan.fields.join(' · '))] : null,
      plan.doubts.length ? [h('h3', {}, 'Dudas'), h('ul', { class: 'imp-doubts' }, plan.doubts.map((d) => h('li', {}, d)))] : null,
      h('button', { class: 'btn block primary', disabled: !ok, onclick: () => {
        const r = applySuppliers(plan);
        s.close();
        nav.setTab?.('sup');
        toast([r.made ? pl(r.made, 'proveedor nuevo', 'proveedores nuevos') : '', r.filled ? pl(r.filled, 'ficha completada', 'fichas completadas') : ''].filter(Boolean).join(' y ') || 'No había nada que añadir', { ms: 9000, ...(r.made || r.filled ? { action: 'Deshacer', onAction: () => { r.undo(); nav.rerender(); } } : {}) });
      } }, ok ? `Cargar ${pl(ok, 'proveedor', 'proveedores')}` : 'No hay nada marcado'),
    ];
  });
}

// Textos con Claude: se eligen diseños, se copia un encargo con sus datos (y una lámina con sus fotos), se pega en
// Claude y se carga aquí su respuesta. Sirve para las descripciones en los tres idiomas y para lo que falte por
// traducir de la web. Nada se guarda sin verlo antes, y se puede deshacer.
import * as st from './store.js';
import * as g from './google.js';
import { LANG_NAME, OTHERS, DESC, NAME, allWords, wordFor, setWord, lacksText, staleText, pageText } from './idiomas.js';
import { shopVariants, product } from './shop.js';
import { copyText, h, icon, chips, field, toggle, toast, openSheet, download, pickFiles, setKids, nav } from './ui.js';

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
export const TEXTS_KIND = 'textos';
export const DEFAULT_TONE = 'Cercano y sencillo, con un punto de humor cuando salga solo. Frases cortas. Sin exagerar ni usar palabras de anuncio como «único», «exclusivo» o «mágico».';
const ref = (w) => w.code || w.id;
const byRef = (r) => { const t = st.norm(r); return st.works().find((w) => w.id === r || (w.code && st.norm(w.code) === t)) || null; };

// ── Qué se pide ────────────────────────────────────────────
// Todos los huecos de la web: [id, texto en castellano], y las palabras de los productos sin traducir.
export function webGaps(pages) {
  const out = [];
  for (const { id, def } of pages) { const l = OTHERS.filter((x) => lacksText(id, x) || staleText(id, x)); if (l.length) out.push({ id, es: pageText(id, 'es', def), langs: l }); }
  return out;
}
export const wordGaps = () => allWords(shopVariants().map(product)).filter((x) => OTHERS.some((l) => !wordFor(x, l)));
const lacks = (w, o) => ['es', 'ca', 'en'].filter((l) => o.langs.includes(l) && (o.redo || !w[DESC[l]]));

// Solo lo que ayuda a escribir: ni precios, ni costes, ni nombres vuestros, ni notas.
function facts(w) {
  const vs = st.variantsOf(w.id), type = st.getType(w.type);
  return {
    codigo: ref(w), nombre: w.name || '', tipo: type?.name || '', productos: [...new Set(vs.map((v) => v.supportName))].join(', '),
    materiales: [...new Set(vs.map((v) => v.material).filter(Boolean))].join(', '), medidas: [...new Set(vs.map((v) => v.fields?.medidas).filter(Boolean))].join(' / '),
    tematica: (w.themes || []).join(', '), estilo: (w.styles || []).join(', '), coleccion: w.collection || '', apuntes_nuestros: w.descInt || '',
  };
}
export function askText({ works, web = [], words = [], langs, redo, tone, names }) {
  const o = { langs, redo };
  const obras = works.map((w) => {
    const need = lacks(w, o), have = {};
    if (!need.length && !names) return null;
    for (const l of ['es', 'ca', 'en']) if (w[DESC[l]] && !need.includes(l)) have[l] = w[DESC[l]];
    const x = Object.fromEntries(Object.entries({ ...facts(w), escribir: need, ...(Object.keys(have).length ? { ya_escrito: have } : {}) }).filter(([, v]) => v !== ''));
    return x;
  }).filter(Boolean);
  const data = { ...(obras.length ? { obras } : {}), ...(web.length ? { web: web.map((x) => ({ id: x.id, es: x.es, escribir: x.langs })) } : {}), ...(words.length ? { palabras: words } : {}) };
  const shape = {
    app: 'gestor-disenos', kind: TEXTS_KIND,
    ...(obras.length ? { obras: [{ codigo: 'el mismo', ...Object.fromEntries(langs.map((l) => [l, '…'])), ...(names ? { nombre_ca: '', nombre_en: '' } : {}) }] } : {}),
    ...(web.length ? { web: [{ id: 'el mismo', ca: '…', en: '…' }] } : {}), ...(words.length ? { palabras: [{ es: 'la misma', ca: '…', en: '…' }] } : {}),
  };
  return [
    'Escribe textos para la web de una tienda de ilustración y artesanía. Responde solo con el JSON que se pide al final.', '',
    'Tono: ' + (tone || DEFAULT_TONE), '',
    'Reglas:',
    ...(obras.length ? [
      '- «obras»: para cada una, escribe la descripción para el cliente en los idiomas de «escribir». Entre 30 y 70 palabras, en uno o dos párrafos.',
      '- No inventes nada: ni medidas, ni materiales, ni técnicas, ni historias, ni plazos. Usa solo lo que está en los datos y lo que se ve en las fotos adjuntas, si las hay (cada una lleva su código). «apuntes_nuestros» es para que te sitúes: no lo copies.',
      '- Si hay algo en «ya_escrito», las demás versiones dicen lo mismo en su idioma.',
      '- No repitas el precio, la talla ni el material: ya salen aparte en la ficha.'] : []),
    ...(names && obras.length ? ['- «nombre_ca» y «nombre_en»: solo si el nombre es una palabra corriente que conviene traducir. Si es un nombre propio o un juego de palabras, déjalo vacío.'] : []),
    ...(web.length ? ['- «web»: traduce el castellano a los idiomas de «escribir». Lo que va entre corchetes se queda entre corchetes, traducido.'] : []),
    ...(words.length ? ['- «palabras»: son materiales, colores, cuidados y otras palabras cortas de las fichas. Da la que usaría una tienda.'] : []),
    '- Catalán central estándar e inglés británico, naturales: que no parezcan traducidos palabra por palabra.', '',
    'Datos:', JSON.stringify(data, null, 1), '',
    'Responde solo con este JSON, sin nada antes ni después:', JSON.stringify(shape, null, 1),
  ].join('\n');
}

// ── Lo que vuelve ──────────────────────────────────────────
export function readAnswer(text) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  let j;
  try { j = JSON.parse(s.slice(a, b + 1)); } catch { return null; }
  return j && (j.kind === TEXTS_KIND || j.obras || j.web || j.palabras) && [j.obras, j.web, j.palabras].some(Array.isArray) ? j : null;
}
const txt = (x) => (typeof x === 'string' ? x.trim() : '');
// Cada cambio: qué es, qué había y qué viene. Lo que ya está escrito entra apagado, salvo que se haya pedido de nuevo.
export function planTexts(j, { redo = false, defs = null } = {}) {
  const items = [], lost = [];
  for (const x of Array.isArray(j.obras) ? j.obras : []) {
    const w = byRef(x?.codigo);
    if (!w) { lost.push(String(x?.codigo ?? '?')); continue; }
    for (const [key, name, val] of [...['es', 'ca', 'en'].map((l) => [DESC[l], `Descripción en ${LANG_NAME[l]}`, txt(x[l])]), ...OTHERS.map((l) => [NAME[l], `Nombre en ${LANG_NAME[l]}`, txt(x['nombre_' + l])])]) {
      const was = w[key] || '';
      if (val && val !== was && !(key.startsWith('name') && val === w.name)) items.push({ k: 'w', id: w.id, key, title: `${w.code || ''} ${st.workTitle(w)}`.trim(), name, was, val, on: !was || redo });
    }
  }
  for (const x of Array.isArray(j.web) ? j.web : []) {
    const def = defs ? defs.find((d) => d.id === x?.id) : null;
    if (!def) { lost.push(String(x?.id ?? '?')); continue; }
    for (const l of OTHERS) { const val = txt(x[l]), was = pageText(def.id, l, def.def); if (val && val !== was) items.push({ k: 't', id: def.id, key: l, title: 'Texto de la web', name: `${pageText(def.id, 'es', def.def).slice(0, 60)} (${LANG_NAME[l]})`, was: lacksText(def.id, l) ? '' : was, val, on: lacksText(def.id, l) || staleText(def.id, l) }); }
  }
  for (const x of Array.isArray(j.palabras) ? j.palabras : []) {
    if (!txt(x?.es)) continue;
    for (const l of OTHERS) { const val = txt(x[l]), was = wordFor(x.es, l); if (val && val !== was) items.push({ k: 'p', id: txt(x.es), key: l, title: 'Palabra', name: `${txt(x.es)} (${LANG_NAME[l]})`, was, val, on: !was }); }
  }
  return { items, lost };
}
export function applyTexts(items) {
  return st.batch(() => {
    for (const x of items.filter((y) => y.on && y.val)) {
      if (x.k === 'w') st.updateWork(x.id, { [x.key]: x.val });
      if (x.k === 't') { const r = st.webText(x.id); st.setWebText(x.id, { es: r?.es || '', ca: r?.ca || '', en: r?.en || '', [x.key]: x.val }); }
      if (x.k === 'p') setWord(x.id, { [x.key]: x.val });
    }
  });
}
function reviewSheet(j, o, done) {
  const { items, lost } = planTexts(j, o);
  if (!items.length) return toast(lost.length ? `No hay ninguna ficha con ese código: ${lost.slice(0, 3).join(', ')}.` : 'No trae nada nuevo.', { ms: 6000 });
  const s = openSheet('Revisar los textos', () => {
    const go = h('button', { class: 'btn block primary', style: 'position:sticky;bottom:0', onclick: () => {
      const n = items.filter((x) => x.on && x.val).length, undo = applyTexts(items);
      s.close(); done?.(); nav.rerender?.();
      toast(plural(n, 'texto guardado', 'textos guardados'), { ms: 12000, action: 'Deshacer', onAction: () => { undo(); done?.(); } });
    } });
    const paint = () => { const n = items.filter((x) => x.on && x.val).length; go.textContent = n ? `Guardar ${plural(n, 'texto', 'textos')}` : 'Nada elegido'; go.disabled = !n; };
    paint();
    let head = '';
    return [
      h('p', { class: 'muted' }, 'Se puede cambiar cualquier cosa antes de guardar. Comprueba que no dice nada que no sea verdad.'),
      lost.length ? h('p', { class: 'note-box' }, `Sin sitio aquí, no se guarda: ${lost.join(', ')}.`) : null,
      items.map((x) => {
        const a = h('textarea', { class: 'inp', rows: x.k === 'w' && x.key.startsWith('desc') ? 5 : 2, 'aria-label': x.name }); a.value = x.val;
        a.addEventListener('input', () => { x.val = a.value.trim(); paint(); });
        const t = x.title !== head && x.k === 'w' ? h('h3', {}, x.title) : null; head = x.title;
        return [t, h('div', { class: 'imp' }, toggle(x.name, x.on, x.was ? `Ahora pone: ${x.was.length > 90 ? x.was.slice(0, 90) + '…' : x.was}` : null, (on) => { x.on = on; paint(); }), a)];
      }), go];
  });
}

// ── La lámina de fotos ─────────────────────────────────────
// Una sola imagen con las fotos y sus códigos, para adjuntarla. Hasta 24 por lámina.
export async function photoSheets(works) {
  const list = works.map((w) => ({ w, f: st.coverOf(w) })).filter((x) => x.f), out = [];
  for (let i = 0; i < list.length; i += 24) {
    const part = list.slice(i, i + 24), cols = Math.min(part.length, 4), S = 420, H = S + 44, c = document.createElement('canvas');
    c.width = cols * S; c.height = Math.ceil(part.length / cols) * H;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#111'; x.font = 'bold 28px sans-serif'; x.textAlign = 'center';
    for (const [k, { w, f }] of part.entries()) {
      const X = (k % cols) * S, Y = Math.floor(k / cols) * H;
      x.fillText(ref(w), X + S / 2, Y + 32);
      try { const u = await g.thumbURL(f); if (!u) continue; const im = new Image(); im.src = u; await im.decode(); const r = Math.min((S - 12) / im.width, (S - 12) / im.height), a = im.width * r, b = im.height * r; x.drawImage(im, X + (S - a) / 2, Y + 44 + (S - 12 - b) / 2, a, b); } catch { /* esa foto se queda en blanco */ }
    }
    out.push(await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88)));
  }
  return out;
}

// ── La pantalla ────────────────────────────────────────────
// ids: diseños. web: los huecos de la web y sus palabras (defs: todos los textos de la web).
export function openWriter(ids = [], { defs = null, web = false, done } = {}) {
  const works = ids.map(st.getWork).filter(Boolean);
  const o = { langs: ['es', 'ca', 'en'], redo: false, names: false, web };
  const back = h('textarea', { class: 'inp', rows: 4, placeholder: 'Pega aquí lo que responda Claude', 'aria-label': 'Respuesta de Claude' });
  const read = (text) => {
    const j = readAnswer(text);
    if (!j) return toast('No es la respuesta que se esperaba. Copia entero lo que ha escrito Claude, desde la primera llave hasta la última.', { ms: 8000 });
    reviewSheet(j, { redo: o.redo, defs }, () => { s.close(); done?.(); });
  };
  const s = openSheet('Textos con Claude', () => {
    const gaps = o.web && defs ? webGaps(defs) : [], words = o.web ? wordGaps() : [];
    const pend = works.filter((w) => lacks(w, o).length || o.names), photos = pend.filter((w) => st.coverOf(w)).length;
    const n = pend.length + gaps.length + words.length;
    const tone = h('textarea', { class: 'inp', rows: 3 }); tone.value = st.S.settings.webTone || DEFAULT_TONE;
    tone.addEventListener('change', () => st.putSettings({ webTone: tone.value.trim() === DEFAULT_TONE ? '' : tone.value.trim() }));
    const what = [pend.length ? plural(pend.length, 'diseño', 'diseños') : '', gaps.length ? plural(gaps.length, 'texto de la web', 'textos de la web') : '', words.length ? plural(words.length, 'palabra', 'palabras') : ''].filter(Boolean).join(', ');
    return [
      works.length ? [
        h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Descripciones en'), chips([['es', 'Castellano'], ['ca', 'Catalán'], ['en', 'Inglés']], o.langs, (x) => { o.langs = ['es', 'ca', 'en'].filter((l) => x.includes(l)); s.refresh(); }, { multi: true })),
        toggle('Escribir de nuevo las que ya están', o.redo, `Apagado, solo pide lo que falta en ${works.length === 1 ? 'el diseño elegido' : `los ${works.length} elegidos`}`, (on) => { o.redo = on; s.refresh(); }),
        toggle('Traducir también los nombres', o.names, 'Si alguno es un nombre propio, se queda igual', (on) => { o.names = on; s.refresh(); })] : null,
      h('details', { class: 'hint' }, h('summary', {}, 'Tono de los textos'), field('', tone, 'Vale para todos. Se guarda')),
      n ? [
        h('h3', {}, '1. Llévaselo a Claude'),
        h('p', { class: 'muted' }, `Pide ${what}. No lleva precios, costes, notas ni nombres vuestros.${pend.some((w) => w.descInt) ? ' Sí lleva la descripción interna, para que sepa de qué va cada pieza.' : ''}`),
        h('button', { class: 'btn block primary', onclick: async () => { if (await copyText(askText({ works: pend, web: gaps, words, langs: o.langs, redo: o.redo, tone: st.S.settings.webTone, names: o.names }))) toast('Copiado. Pégalo en un chat con Claude.'); } }, icon('copy'), 'Copiar el encargo'),
        photos ? h('button', { class: 'btn block', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { const l = await photoSheets(pend); l.forEach((x, i) => download(`fotos-para-claude${l.length > 1 ? '-' + (i + 1) : ''}.jpg`, x)); } finally { b.disabled = false; } } }, icon('images'), `Descargar ${photos === 1 ? 'la foto' : `las ${photos} fotos`} en una lámina`) : null,
        photos ? h('p', { class: 'hint' }, 'Adjúntala al mismo mensaje: así describe lo que se ve.') : null]
        : h('p', { class: 'note-box' }, works.length ? 'No falta nada con lo que hay elegido.' : 'No falta nada por traducir.'),
      h('h3', {}, n ? '2. Trae la respuesta' : 'Trae una respuesta'), back,
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => read(back.value) }, 'Revisar'),
        h('button', { class: 'btn', onclick: async () => { const [f] = await pickFiles('.json,.txt,application/json,text/plain'); if (f) read(await f.text()); } }, 'O elegir un archivo')),
    ];
  });
}

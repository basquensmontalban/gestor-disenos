// Fichas en serie («ficha a ficha»): se sueltan o se eligen varias imágenes escaneadas (TIFF, PNG, JPG)
// y se va haciendo una ficha por cada una, de una en una. Lo que se repite (tipo, origen, autoría, estado,
// campos del tipo) se queda puesto para la siguiente.
// Las imágenes esperan en el aparato (cola guardada) hasta que tienen ficha: se puede cerrar y seguir otro día.
import * as st from './store.js';
import { kvGet, kvSet, blobGet, blobSet, blobDel } from './db.js';
import { D, setDevice, setDeviceIn } from './device.js';
import { SELL, SHOP_SECTIONS } from './types.js';
import { measure } from './checks.js';
import { decodeImage, makeThumb, fmtSize } from './media.js';
import { addPhotos, addAttachments } from './files.js';
import { openWork, fieldCtl } from './work.js';
import { pickWork } from './capture.js';
import { proposedSection } from './shop.js';
import { h, icon, field, inp, num, numInput, toggle, select, toast, openSheet, confirmSheet, pickFiles, chips, tagsInput, nav } from './ui.js';

export const SCAN_ACCEPT = 'image/jpeg,image/png,image/tiff,.jpg,.jpeg,.png,.tif,.tiff';
const extOf = (name) => String(name || '').split('.').pop().toLowerCase();
const isTiff = (f) => /^tiff?$/.test(extOf(f.name)) || f.type === 'image/tiff' || f.mime === 'image/tiff';
export const isScanImage = (f) => /^(tiff?|png|jpe?g)$/.test(extOf(f.name)) || /^image\/(tiff|png|jpeg)$/.test(f.type || '');
const MIME = { tif: 'image/tiff', tiff: 'image/tiff', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const fine = () => matchMedia('(pointer: fine)').matches;

// ── Cola guardada en el aparato ─────────────────────────────
let Q = null;
const loadQ = async () => { if (!Q) { try { Q = (await kvGet('scanQueue')) || []; } catch { Q = []; } } return Q; };
const saveQ = () => kvSet('scanQueue', Q);
export const scanCount = () => Q?.length || 0;
export async function initScans() { await loadQ(); if (Q.length) nav.rerender?.(); }

async function enqueue(files, onStep) {
  await loadQ();
  let i = 0;
  for (const f of files) {
    const id = st.uid();
    await blobSet('sq:' + id, f);
    Q.push({ id, name: f.name || 'imagen', mime: f.type || MIME[extOf(f.name)] || 'image/jpeg', size: f.size, at: Date.now() });
    onStep?.(++i);
  }
  await saveQ();
}
async function dequeue(id) {
  Q = Q.filter((x) => x.id !== id);
  await saveQ();
  await blobDel('sq:' + id);
  const p = preps.get(id);
  preps.delete(id);
  p?.then((r) => r.url && URL.revokeObjectURL(r.url));
}

// Nombre propuesto a partir del archivo: «zorro_lector.tif» → «Zorro lector». Los nombres de escáner o cámara no.
export function nameFromFile(fname) {
  let b = String(fname || '').replace(/\.[^.]+$/, '');
  if (/^(scan|escane|img|image|imagen|dsc|pxl|photo|foto|captura|screenshot|whatsapp|document|doc|untitled|sin[ _-]?t[ií]tulo|cci\d)/i.test(b)) return '';
  b = b.replace(/^[A-Z]\d{3}([-_][A-Z]{2,4})?[ _-]+/, '').replace(/[_]+/g, ' ').replace(/\s+[-–]\s+|[-–]/g, ' ')
    .replace(/\b(v\d+|final|escaneo|scan|\d{3,})\b/gi, '').replace(/\s+/g, ' ').trim();
  if ((b.match(/\p{L}/gu) || []).length < 3) return '';
  return b.charAt(0).toUpperCase() + b.slice(1);
}

// ── Preparación de cada imagen (vista previa, medidas, foto para la ficha) ─
// Solo se preparan la actual y la siguiente, para no llenar la memoria con escaneos enormes.
const preps = new Map();
const prepOf = (it) => { if (!preps.has(it.id)) preps.set(it.id, prepare(it)); return preps.get(it.id); };
function onWhite(src, max) {
  const w = src.width || src.naturalWidth;
  const hh = src.height || src.naturalHeight;
  const k = Math.min(1, max / Math.max(w, hh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
}
async function prepare(it) {
  const blob = await blobGet('sq:' + it.id);
  if (!blob) return { missing: true };
  const max = +st.S.settings.photoMax || 1600;
  const out = { meas: null, url: null, cover: null, thumb: null, err: '' };
  const tif = isTiff(it);
  try {
    const r = await measure(blob, it.name, { maxSide: max });
    out.meas = r.meas;
    let src = r.canvas;
    // El lector propio no abre algunos TIFF (teselas, JPEG dentro…); Safari sí sabe abrirlos.
    if (tif && !src) { try { src = await decodeImage(blob); } catch {} }
    if (tif) {
      if (src) {
        out.cover = await onWhite(src, max);
        out.thumb = await makeThumb(null, { alpha: true, src });
        out.url = URL.createObjectURL(out.cover);
        src.close?.();
      } else out.err = `Este TIFF no se puede enseñar${r.meas?.why ? ' (' + r.meas.why + ')' : ''}. Se guarda igual, pero la ficha se quedará sin foto: añadidla después.`;
    } else {
      out.url = URL.createObjectURL(blob);
      out.cover = blob;
    }
  } catch (e) {
    console.warn('escaneo', e);
    if (!tif) { out.url = URL.createObjectURL(blob); out.cover = blob; }
    out.err = `No se ha podido leer «${it.name}» del todo (${e.message}). Se guarda igual.`;
  }
  return out;
}

// Guarda una imagen en una obra: la foto (reducida, para la galería) y, si se quiere, el original a tamaño completo.
async function putImage(workId, it, p, { keep, role }) {
  const blob = await blobGet('sq:' + it.id);
  if (!blob) throw new Error('La imagen ya no está en este aparato.');
  const base = it.name.replace(/\.[^.]+$/, '');
  let photos = 0;
  if (p?.cover) photos = await addPhotos([new File([p.cover], isTiff(it) ? base + '.jpg' : it.name, { type: isTiff(it) ? 'image/jpeg' : it.mime })], { workId });
  // Si la foto no ha salido (TIFF que no se abre), el original se guarda siempre: si no, se perdería la imagen.
  if (keep || !photos) await addAttachments([new File([blob], it.name, { type: it.mime })], { workId, role, pre: { meas: p?.meas || null, thumb: p?.thumb || null } });
}

// ── Productos para la web ───────────────────────────────────
// Cada soporte marcado (lámina, camiseta…) es una variante con «Vender en la web»: lo mismo que se hace a mano en la ficha.
function addProducts(workId, items) {
  for (const [code, x] of Object.entries(items)) {
    const v = st.createVariant(workId, code);
    if (!v) continue;
    const patch = {};
    const price = num(x.price);
    if (price > 0) patch.price = st.round(price);
    if ((st.S.settings.channels || []).includes(st.shopChannel())) patch.channels = [st.shopChannel()];
    if (Object.keys(patch).length) st.updateVariant(v.id, patch);
    st.updateShop(v.id, { on: true, sec: x.sec || '' });
  }
}
function sectionSelect(value, onchange) {
  const groups = [...new Set(SHOP_SECTIONS.filter((x) => !x.off || x.id === value).map((x) => x.group))];
  return h('select', { class: 'inp', onchange: (e) => onchange(e.target.value) }, h('option', { value: '', selected: !value }, 'Elegir…'),
    groups.map((gr) => h('optgroup', { label: gr }, SHOP_SECTIONS.filter((x) => x.group === gr && (!x.off || x.id === value)).map((x) => h('option', { value: x.id, selected: x.id === value }, x.name)))));
}

// ── Pantalla ficha a ficha ──────────────────────────────────
let open = null;   // la hoja abierta (solo una a la vez)

export async function startScans(files) {
  const imgs = [...files].filter(isScanImage);
  const others = files.length - imgs.length;
  if (others) toast(`${others === 1 ? 'Un archivo no es' : others + ' archivos no son'} TIFF, PNG ni JPG: se ha${others === 1 ? '' : 'n'} dejado fuera.`, { ms: 6000 });
  if (!imgs.length) return;
  const t = toast(`Preparando ${imgs.length} imagen${imgs.length === 1 ? '' : 'es'}…`, { ms: 60000 });
  try {
    await enqueue(imgs);
  } catch (e) {
    toast('No caben en el aparato: ' + e.message, { ms: 8000 });
  }
  t?.remove?.();
  if (open) { open.refresh(); return; }
  resumeScans();
}

export async function pickScans() {
  const files = await pickFiles(SCAN_ACCEPT, { multiple: true });
  if (files.length) startScans(files);
}

export async function resumeScans() {
  await loadQ();
  if (open) return;
  const done = [];          // { workId, added } de esta sesión
  let idx = 0;
  let busy = false;
  let lastWork = null;      // la última obra guardada o completada (para «va con la anterior»)
  // Lo que se queda puesto de una ficha a la siguiente.
  const keepT = st.getType(D.lastType) ? D.lastType : st.types()[0]?.id || '';
  const sticky = {
    typeId: keepT, origin: D.lastOrigin || 'Digital', authors: st.me() ? [st.me()] : [], sell: '', date: '',
    state: {}, fields: {}, role: {}, web: {}, keep: D.scanKeep !== false, prevThemes: [],
  };
  let shown = null;         // la imagen que se está viendo
  let cur = null;           // la ficha que se está rellenando
  const fresh = (it) => {
    const type = st.getType(sticky.typeId);
    const states = type?.workStates || [];
    return {
      id: it.id, name: nameFromFile(it.name), fromFile: !!nameFromFile(it.name), themes: [], descInt: '', descEs: '', descCa: '',
      state: sticky.state[sticky.typeId] || (states.includes('Escaneada') ? 'Escaneada' : states[0] || ''),
      fields: { ...(sticky.fields[sticky.typeId] || {}) },
    };
  };
  const roleOf = (type) => sticky.role[type?.id] || (type?.fileRoles?.includes('escaneo') ? 'escaneo' : 'archivo');
  // Productos puestos para este tipo: { on, items: { soporte: { sec, price } } }.
  const webOf = (typeId) => (sticky.web[typeId] ||= { on: false, items: {} });
  const item = () => Q[idx] || null;

  const next = async () => {
    if (!Q.length) { cur = null; s.refresh(); return; }
    idx = Math.min(idx, Q.length - 1);
    cur = fresh(Q[idx]);
    s.refresh();
    if (Q[idx + 1]) prepOf(Q[idx + 1]);
  };

  async function save() {
    const it = item();
    if (!it || busy) return;
    const type = st.getType(sticky.typeId);
    if (!type) return toast('Elige el tipo');
    const web = webOf(type.id);
    const items = web.on ? web.items : {};
    if (web.on && !Object.keys(items).length) return toast('Marca qué se vende (lámina, camiseta…) o apaga «Vender en la web».', { ms: 5000 });
    busy = true; s.refresh();
    let made = null;
    try {
      const p = await prepOf(it);
      const fields = { ...cur.fields };
      if (type.letterBy) fields[type.letterBy.field] = sticky.origin;
      const w = st.createWork({
        name: cur.name, type: type.id, authors: sticky.authors.length ? [...sticky.authors] : undefined, date: sticky.date || undefined,
        state: cur.state, sell: sticky.sell, themes: cur.themes, descInt: cur.descInt, fields,
        review: cur.name ? null : { on: true, note: 'Falta el nombre' },
      });
      made = w.id;
      const texts = { descEs: cur.descEs, descCa: cur.descCa };
      if (web.on || texts.descEs || texts.descCa) st.updateWork(w.id, { ...texts, ...(web.on ? { sell: 'si' } : {}) }, { log: false });
      await putImage(w.id, it, p, { keep: sticky.keep, role: roleOf(type) });
      addProducts(w.id, items);
      const nWeb = Object.keys(items).length;
      // Lo de esta ficha se queda para la siguiente.
      sticky.state[type.id] = cur.state;
      sticky.fields[type.id] = { ...cur.fields };
      sticky.prevThemes = cur.themes;
      setDevice({ lastType: type.id, lastOrigin: sticky.origin, scanKeep: sticky.keep }, { quiet: true });
      done.push({ workId: w.id });
      lastWork = w.id;
      await dequeue(it.id);
      toast(`${w.code} guardada${cur.name ? '' : ' (sin nombre: queda en «Revisar»)'}${nWeb ? ` · ${nWeb} producto${nWeb === 1 ? '' : 's'} para la web` : ''}`, { ms: 2200 });
    } catch (e) {
      console.warn(e);
      // La obra a medias se retira para que al reintentar no salga repetida; lo escrito sigue en la ficha.
      if (made && Q.includes(it)) st.trashWork(made);
      toast('No se ha podido guardar: ' + e.message, { ms: 8000 });
      busy = false; s.refresh();
      return;
    }
    busy = false;
    next();
  }

  async function addTo(workId) {
    const it = item();
    if (!it || busy || !st.getWork(workId)) return;
    busy = true; s.refresh();
    try {
      const w = st.getWork(workId);
      await putImage(workId, it, await prepOf(it), { keep: sticky.keep, role: roleOf(st.getType(w.type)) });
      done.push({ workId, added: true });
      lastWork = workId;
      await dequeue(it.id);
      toast(`Añadida a ${w.code || st.workTitle(w)}`, { ms: 2200 });
    } catch (e) { toast('No se ha podido añadir: ' + e.message, { ms: 8000 }); }
    busy = false;
    next();
  }

  const skip = () => { if (Q.length > 1) { idx = (idx + 1) % Q.length; next(); } };

  async function drop() {
    const it = item();
    if (!it) return;
    if (!(await confirmSheet('¿Quitar esta imagen de la lista?', `«${it.name}» no se guarda en ninguna ficha. El archivo original sigue donde lo teníais.`, { ok: 'Quitar', danger: true }))) return;
    await dequeue(it.id);
    next();
  }

  // Las que quedan, de golpe: una obra por imagen con lo que está puesto, marcadas para revisar.
  async function restBlank() {
    const n = Q.length;
    const type = st.getType(sticky.typeId);
    if (!n || !type) return;
    if (!(await confirmSheet(`¿Crear ${n} ficha${n === 1 ? '' : 's'} sin rellenar?`,
      `Cada imagen será una obra de ${type.name}${sticky.authors.length ? ' de ' + sticky.authors.map((a) => st.person(a)?.name).filter(Boolean).join(' y ') : ''}, con el nombre del archivo cuando se pueda. Quedan marcadas «Revisar» para completarlas otro día.${webOf(type.id).on ? ' No se crean productos para la web: se añaden al completar cada ficha.' : ''}`,
      { ok: 'Crearlas' }))) return;
    busy = true;
    const bar = h('i', { style: 'width:0%' });
    s.body.replaceChildren(h('p', {}, 'Creando fichas…'), h('div', { class: 'progressbar' }, bar));
    let i = 0;
    for (const it of [...Q]) {
      try {
        const fields = { ...(sticky.fields[type.id] || {}) };
        if (type.letterBy) fields[type.letterBy.field] = sticky.origin;
        const name = nameFromFile(it.name);
        const w = st.createWork({
          name, type: type.id, authors: sticky.authors.length ? [...sticky.authors] : undefined, date: sticky.date || undefined,
          state: sticky.state[type.id] || (type.workStates.includes('Escaneada') ? 'Escaneada' : undefined), sell: sticky.sell, fields,
          review: { on: true, note: name ? 'Escaneo: falta completar la ficha' : 'Escaneo: falta el nombre' },
        });
        await putImage(w.id, it, await prepOf(it), { keep: sticky.keep, role: roleOf(type) });
        done.push({ workId: w.id });
        await dequeue(it.id);
      } catch (e) { console.warn(e); toast(`«${it.name}»: ${e.message}`, { ms: 6000 }); }
      bar.style.width = Math.round((++i / n) * 100) + '%';
    }
    busy = false;
    next();
  }

  const onKey = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && cur) { e.preventDefault(); save(); }
  };
  addEventListener('keydown', onKey);

  const s = openSheet('Fichas de escaneos', (sh) => {
    // Terminado: resumen.
    if (!Q.length) {
      sh.title.textContent = 'Fichas de escaneos';
      const made = done.filter((d) => !d.added && st.getWork(d.workId));
      const added = done.filter((d) => d.added).length;
      return [
        h('div', { class: 'empty', style: 'padding:18px 0 6px' }, icon('check'),
          h('p', {}, done.length ? `Hecho: ${made.length} ficha${made.length === 1 ? '' : 's'} nueva${made.length === 1 ? '' : 's'}${added ? ` y ${added} imagen${added === 1 ? '' : 'es'} añadida${added === 1 ? '' : 's'} a otras obras` : ''}.` : 'No queda ninguna imagen.')),
        made.length ? h('div', { class: 'list' }, made.map((d) => {
          const w = st.getWork(d.workId);
          return h('button', { class: 'row', onclick: () => { s.close(); openWork(w.id); } },
            h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, w.code || '—', ' · ', st.workTitle(w)), h('div', { class: 'row-sub' }, [st.getType(w.type)?.name, w.state, w.review?.on ? 'revisar' : ''].filter(Boolean).join(' · '))),
            icon('chevron'));
        })) : null,
        h('div', { class: 'btn-row', style: 'margin-top:14px' },
          h('button', { class: 'btn', onclick: () => pickScans() }, icon('images'), 'Más imágenes'),
          h('button', { class: 'btn primary', onclick: () => s.close() }, 'Cerrar')),
      ];
    }
    const it = item();
    if (!cur || cur.id !== it.id) cur = fresh(it);
    const type = st.getType(sticky.typeId);
    const nDone = done.length;
    sh.title.textContent = `Imagen ${idx + 1} de ${Q.length}`;

    // Vista previa (se rellena cuando está lista).
    // Al redibujar la misma imagen se reutiliza: así no parpadea ni mueve la página.
    const newItem = shown?.id !== it.id;
    if (newItem) shown = { id: it.id, pv: h('div', { class: 'scan-pv' }, h('div', { class: 'scan-wait' }, 'Leyendo la imagen…')) };
    const pv = shown.pv;
    const info = h('p', { class: 'muted scan-info' }, it.name, ' · ', fmtSize(it.size));
    prepOf(it).then((p) => {
      if (cur?.id !== it.id) return;
      if (p.missing) { dequeue(it.id).then(next); return; }
      if (newItem) pv.replaceChildren(p.url ? h('img', { src: p.url, alt: '' }) : h('div', { class: 'scan-wait' }, icon('image'), 'Sin vista previa'));
      const m = p.meas;
      info.replaceChildren([it.name, fmtSize(it.size), m?.w ? `${m.w.toLocaleString('es-ES')} × ${m.h.toLocaleString('es-ES')} px` : '', m?.ppp ? `${m.ppp} ppp` : ''].filter(Boolean).join(' · '));
      if (p.err) info.after(h('p', { class: 'note-box' }, p.err));
    });

    const nameI = inp({ value: cur.name, placeholder: 'Nombre de la obra', enterkeyhint: 'next', autocomplete: 'off' });
    nameI.addEventListener('input', () => { cur.name = nameI.value.trim(); cur.fromFile = false; });
    nameI.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(); } });
    if (fine() && newItem) setTimeout(() => { nameI.focus(); nameI.select(); }, 60);

    const themeOpts = [...new Set([...sticky.prevThemes, ...st.suggestions('themes')])];
    const roles = [...new Set([...(type?.fileRoles || []), 'archivo'])];
    const tfields = st.shownFields(type?.workFields, cur.fields).filter((d) => !d.hidden && d.id !== type?.letterBy?.field);
    const filled = tfields.filter((d) => cur.fields[d.id] !== undefined && cur.fields[d.id] !== '' && cur.fields[d.id] !== null && !(Array.isArray(cur.fields[d.id]) && !cur.fields[d.id].length)).length;
    const people = st.people();
    const last = lastWork && st.getWork(lastWork);

    const more = h('details', { class: 'sec scan-more', open: !!D.open?.scanMore },
      h('summary', {}, icon('chevron'), 'Más datos', h('small', {}, [filled ? `${filled} como la anterior` : '', sticky.keep ? 'original incluido' : 'solo la foto'].filter(Boolean).join(' · '))),
      h('div', { class: 'sec-body' },
        field('Fecha de la obra', (() => { const i = inp({ type: 'date', value: sticky.date }); i.addEventListener('change', () => { sticky.date = i.value; }); return i; })(), 'Vacía: la de hoy. Se queda puesta para las siguientes.'),
        field('Descripción interna', (() => { const i = inp({ value: cur.descInt, placeholder: 'Una línea (opcional)' }); i.addEventListener('input', () => { cur.descInt = i.value.trim(); }); return i; })()),
        tfields.map((def) => field(def.label, fieldCtl(def, cur.fields[def.id], (v) => { cur.fields[def.id] = v; if (st.drivesFields(type.workFields, def.id)) s.refresh(); }, 'wf', type.id), def.hint)),
        h('h3', {}, 'Archivo original'),
        toggle('Guardar también el original a tamaño completo', sticky.keep, 'Para imprimir. La ficha lleva siempre una foto reducida para verla en la galería.', (on) => { sticky.keep = on; }),
        sticky.keep ? field('Qué es', select(roles.map((r) => [r, r]), roleOf(type), { onchange: (e) => { sticky.role[type.id] = e.target.value; } })) : null));
    more.addEventListener('toggle', () => setDeviceIn('open', 'scanMore', more.open, { quiet: true }));

    // Tienda: los productos marcados, su sección y su precio se quedan puestos para la siguiente.
    const sups = (type?.supports || []).filter((x) => !x.hidden);
    const web = webOf(sticky.typeId);
    const area = (key, ph) => { const t = h('textarea', { class: 'inp', rows: 2, placeholder: ph }, cur[key]); t.addEventListener('input', () => { cur[key] = t.value.trim(); }); return t; };
    const shop = !sups.length ? null : h('div', { class: 'scan-shop' },
      toggle('Vender en la web', web.on, 'Crea ya los productos de esta imagen, y salen en la pestaña Web', (on) => { web.on = on; if (on) sticky.sell = 'si'; s.refresh(); }),
      web.on ? [
        field('Qué se vende', chips(sups.map((x) => [x.code, x.name]), Object.keys(web.items), (codes) => {
          web.items = Object.fromEntries(codes.map((c) => [c, web.items[c] || { sec: proposedSection({ type: type.id }, { support: c }), price: '' }]));
          s.refresh();
        }, { multi: true })),
        sups.filter((x) => web.items[x.code]).map((x) => {
          const it2 = web.items[x.code];
          const price = numInput(it2.price, { placeholder: '€', 'aria-label': `Precio de ${x.name}` });
          price.addEventListener('input', () => { it2.price = price.value.trim(); });
          return h('div', { class: 'scan-prod' },
            field(`${x.name}: sección`, sectionSelect(it2.sec, (v) => { it2.sec = v; })),
            field(st.S.settings.priceWithVat ? 'Precio (con IVA)' : 'Precio (sin IVA)', price));
        }),
        field('Descripción en castellano', area('descEs', 'La que lee el cliente (opcional)')),
        field('Descripción en catalán', area('descCa', 'La que lee el cliente (opcional)')),
        h('p', { class: 'hint' }, 'Productos, secciones y precios se quedan puestos para la siguiente imagen. Lo que falte se completa después en la ficha.'),
      ] : null);

    const form = h('div', { class: 'scan-form' },
      field('Nombre', nameI, cur.fromFile ? 'Sacado del nombre del archivo: cámbialo si no vale. Sin nombre también se guarda.' : 'Sin nombre también se guarda (queda en «Revisar»).'),
      field('Tipo', chips(st.types().map((t) => [t.id, `${t.icon || ''} ${t.short || t.name}`.trim()]), sticky.typeId, (v) => {
        if (!v) return;
        sticky.state[sticky.typeId] = cur.state; sticky.fields[sticky.typeId] = { ...cur.fields };
        sticky.typeId = v;
        const keepName = cur.name; const keepThemes = cur.themes; const { descInt, descEs, descCa } = cur;
        cur = { ...fresh(it), name: keepName, fromFile: cur.fromFile, themes: keepThemes, descInt, descEs, descCa };
        s.refresh();
      }, { allowNone: false })),
      type?.letterBy ? field('Origen', chips(Object.keys(type.letterBy.map), sticky.origin, (v) => { sticky.origin = v; }, { allowNone: false })) : null,
      people.length > 1 ? field('Autoría', chips(people.map((p) => [p.id, p.name, p.color]), sticky.authors, (v) => { sticky.authors = v; }, { multi: true })) : null,
      type ? field('Estado', chips(type.workStates, cur.state, (v) => { cur.state = v; }, { allowNone: false })) : null,
      field('Temáticas', tagsInput(cur.themes, themeOpts, (v) => { cur.themes = v; }, sticky.prevThemes.length ? 'Añadir… (las de la anterior salen primero)' : 'Añadir…')),
      field('Tienda o personal', chips(SELL, sticky.sell, (v) => {
        sticky.sell = v || '';
        // Solo lo que es «para la tienda» puede tener ya productos en la web.
        if (web.on && v !== 'si') { web.on = false; s.refresh(); }
      }), 'Se queda puesto para la siguiente'),
      shop,
      more,
      h('button', { class: 'btn primary block', disabled: busy, onclick: save }, busy ? 'Guardando…' : Q.length === 1 ? 'Guardar y terminar' : 'Guardar y siguiente'),
      fine() ? h('p', { class: 'hint', style: 'text-align:center' }, 'Intro en el nombre, o Ctrl + Intro desde cualquier campo, guarda y pasa a la siguiente.') : null,
      h('div', { class: 'btn-row scan-alt' },
        h('button', { class: 'btn small', disabled: busy || Q.length < 2, onclick: skip }, 'Saltar'),
        last ? h('button', { class: 'btn small', disabled: busy, title: `Añadir esta imagen a ${last.code || st.workTitle(last)}`, onclick: () => addTo(last.id) }, 'Va con ', h('b', {}, last.code || 'la anterior')) : null,
        h('button', { class: 'btn small', disabled: busy, onclick: () => pickWork('Añadir la imagen a…', (wid) => addTo(wid), { photos: true }) }, 'A otra obra…'),
        h('button', { class: 'btn small danger', disabled: busy, 'aria-label': 'Quitar de la lista', title: 'Quitar de la lista', onclick: drop }, icon('trash'))),
      Q.length > 1 ? h('button', { class: 'linkbtn', style: 'margin-top:12px', disabled: busy, onclick: restBlank }, `Crear las ${Q.length} que quedan sin rellenar`) : null,
      h('p', { class: 'hint' }, 'Podéis cerrar cuando queráis: las que queden os esperan en Diseños.'));

    return [
      h('div', { class: 'progressbar' }, h('i', { style: `width:${Math.round((nDone / (nDone + Q.length)) * 100)}%` })),
      h('div', { class: 'scan-grid' }, h('div', { class: 'scan-left' }, pv, info), form),
    ];
  }, {
    cls: 'wide',
    onClose: () => {
      removeEventListener('keydown', onKey);
      open = null;
      for (const [id, p] of preps) { p.then((r) => r.url && URL.revokeObjectURL(r.url)); preps.delete(id); }
      if (Q.length) toast(`Quedan ${Q.length} imagen${Q.length === 1 ? '' : 'es'} por pasar a ficha: las tenéis en Diseños.`, { ms: 5000 });
      nav.rerender?.();
    },
  });
  open = s;
  // Soltar más imágenes encima de la ventana las añade a la lista.
  const panel = s.body.parentElement;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  panel.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); panel.classList.add('drop-on'); } });
  panel.addEventListener('dragleave', (e) => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('drop-on'); });
  panel.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); panel.classList.remove('drop-on'); startScans([...e.dataTransfer.files]); });
  if (Q[idx]) { prepOf(Q[idx]); if (Q[idx + 1]) prepOf(Q[idx + 1]); }
}

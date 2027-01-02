// Fotos y archivos adjuntos: añadir, ver, abrir.
import * as st from './store.js';
import * as g from './google.js';
import { blobSet, blobGet } from './db.js';
import { preparePhoto, isTiff, makeThumb, keepsAlpha, fmtSize } from './media.js';
import { cfg, kindOf, measure, evaluate, printSupports } from './checks.js';
import { guessRole, PHOTO_TAGS } from './types.js';
import { fitSize, pppSize, reduceScan, cmAt, PPP, MID } from './scale.js';
import { valueOptions } from './variants.js';
import { afterPhoto, phases, usesPhases, phaseByName } from './phases.js';
import { canAlpha, bgOf, look, isCut, mini, MINI_FROM, proposeWear, setBg, wears, BG } from './fondo.js';
import { h, icon, badge, field, toast, download, select, setKids, openSheet } from './ui.js';

export const MIME = { svg: 'image/svg+xml', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', tif: 'image/tiff', tiff: 'image/tiff', stl: 'model/stl', webp: 'image/webp' };
const extOf = (name) => String(name || '').split('.').pop().toLowerCase();
// Lo que se suelta o se elige sin más: JPG, HEIC y WEBP son fotos; el resto (PNG, SVG, PDF, TIFF, STL…) son archivos.
export const looksLikePhoto = (file) => /^(jpe?g|hei[cf]|webp)$/.test(extOf(file.name)) || /^image\/(jpeg|hei[cf]|webp)$/.test(file.type || '');

// Fotos: se reducen, se convierten a JPG y se guardan en el aparato hasta que suben a Drive.
export async function addPhotos(files, { workId = null, inboxId = null, sampleId = null, webSlot = null, ecoId = null, phase = '', original = true, ids = false, variantId = null, val = '', outletId = null, jobId = null, itemId = null } = {}) {
  let ok = 0;
  const made = [];
  for (const file of files) {
    try {
      // Un dibujo sin fondo no se pasa a JPG: perdería la transparencia. Se guarda tal cual, como archivo.
      if (workId && !phase && !variantId && !sampleId && usesPhases(st.getWork(workId)) && await isCut(file)) { await addAttachments([file], { workId }); ok++; toast('Viene sin fondo: se ha guardado entera, en «Sin fondo»'); continue; }
      if (isTiff(file) && file.size > 3e7) toast(`Preparando «${file.name}»…`);
      const p = await preparePhoto(file);
      const id = st.uid();
      await blobSet('t:' + id, p.thumb);
      await blobSet('p:' + id, p.full);
      st.addFile({ id, kind: 'photo', workId, inboxId, sampleId, orig: file.name || 'foto.jpg', mime: 'image/jpeg', size: p.full.size, w: p.w, h: p.h, tag: '', ...(webSlot ? { webSlot } : {}), ...(variantId ? { variantId, val } : {}), ...(ecoId ? { ecoId } : {}), ...(outletId ? { outletId } : {}), ...(jobId ? { jobId } : {}), ...(itemId ? { itemId } : {}) });
      ok++;
      made.push(id);
      if (phase) st.updateFile(id, { phase, phaseBy: 'user' });
      else if (workId && !variantId) await afterPhoto(st.getFile(id), p.thumb, original && !isTiff(file) && isRaster({ orig: file.name }) ? file : null, p.reduced);
      if (!phase && workId && !variantId && !sampleId && original && isTiff(file)) await keepTiff(file, st.getFile(id));
    } catch (e) {
      console.warn('foto', e);
      if (isTiff(file)) {
        // No se pierde: en una obra o en un producto se guarda tal cual, como archivo.
        const keep = workId && !sampleId && original && !phase;
        if (keep) await addAttachments([file], { workId, variantId });
        toast(`No se puede hacer la foto de «${file.name}»: ${e.why || 'no se ha podido leer'}. ${keep ? 'El archivo sí se ha guardado, en «Archivos». ' : ''}Para verla como foto, guárdala en JPG o en TIFF normal (RGB).`, { ms: 12000 });
        continue;
      }
      toast(/hei[cf]/i.test(file.name + file.type)
        ? 'No se ha podido convertir la foto HEIC. En el iPhone: Ajustes › Cámara › Formatos › «Máxima compatibilidad».'
        : `No se ha podido leer «${file.name}» como foto.`, { ms: 8000 });
    }
  }
  return ids ? made : ok;
}

// El TIFF del que sale una foto se guarda siempre entero, unido a ella. Si la obra ya lo tenía, no se repite.
async function keepTiff(file, photo) {
  const { workId, phase = '', phaseBy = '' } = photo, ph = phase ? { phase, phaseBy } : {};
  const list = scansOf(workId);
  if (list.some((f) => f.photoId === photo.id)) return;
  const same = list.find((f) => f.orig === file.name && f.size === file.size);
  if (!same) return addAttachments([file], { workId, role: 'escaneo', more: { ...ph, photoId: photo.id } });
  if (!same.photoId || !st.getFile(same.photoId) || st.getFile(same.photoId).trashed) st.updateFile(same.id, { photoId: photo.id, ...(same.phase ? {} : ph) });
  if (same.phase && same.phase !== phase) st.updateFile(photo.id, { phase: same.phase, phaseBy: same.phaseBy });
}

// Adjuntos: se guardan tal cual, a tamaño completo. Si es un archivo de impresión o un escaneo, se comprueba al subirlo.
// role: qué es (si no, se adivina por el nombre). pre: { meas, thumb } ya calculados (el modo escaneos los trae hechos).
export async function addAttachments(files, { workId, variantId = null, role = null, pre = null, more = null } = {}) {
  const type = st.getType(st.getWork(workId)?.type), made = [];
  for (const file of files) {
    const id = st.uid();
    const mime = file.type || MIME[extOf(file.name)] || 'application/octet-stream';
    const rec = { id, kind: 'file', workId, variantId, role: role || guessRole(file.name, type), orig: file.name, mime, size: file.size, ...(more || {}) };
    await blobSet('p:' + id, file);
    const wantCheck = () => cfg().mode === 'always' && !!kindOf(rec, type);
    let thumb = null, meas = null;
    if (pre) {
      thumb = pre.thumb || (/^image\/(png|jpeg|webp)/.test(mime) ? await makeThumb(file, { alpha: keepsAlpha(mime, file.name) }) : null);
      meas = pre.meas;
    } else if (/^tiff?$/.test(extOf(file.name))) {
      // El navegador no sabe abrir TIFF: se lee con el lector propio (también sirve para la miniatura).
      try {
        const r = await measure(file, file.name);
        if (r.canvas) thumb = await makeThumb(null, { alpha: true, src: r.canvas });
        meas = r.meas;
      } catch (e) { console.warn('tiff', e); }
    } else if (/^image\//.test(mime)) {
      thumb = await makeThumb(file, { alpha: keepsAlpha(mime, file.name) });
    }
    const seen = workId && thumb && canAlpha(rec) && !rec.bg ? await look(thumb).catch(() => null) : null;
    if (seen) Object.assign(rec, { bg: seen.bg, bgBy: 'auto' });
    if (wantCheck()) { try { meas = meas || (/^image\//.test(mime) && !pre ? (await measure(file, file.name)).meas : null); } catch (e) { console.warn('comprobación', e); } if (meas) rec.meas = meas; }
    if (rec.bg === 'sin') {
      if (seen && !rec.wear) { const wear = proposeWear(file.name, seen.tone, meas?.semi); if (wear) Object.assign(rec, { wear, wearBy: 'auto' }); }
      if (!rec.phase && usesPhases(st.getWork(workId))) { const phase = phaseByName(file.name) || (phases().some((x) => x[0] === seen?.draw) ? seen.draw : ''); if (phase) Object.assign(rec, { phase, phaseBy: 'auto' }); }
      if (thumb && file.size > MINI_FROM) { const u = await mini(thumb); if (u) rec.mini = u; }
    }
    if (thumb) await blobSet('t:' + id, thumb);
    st.addFile(rec);
    made.push(id);
  }
  return made;
}

// Mide un archivo ya guardado (el pendiente de subir o, si no, el de Drive) y guarda sus medidas.
export async function runCheck(id) {
  const f = st.getFile(id);
  if (!f) return null;
  const blob = await g.fileBlob(f);
  if (!blob) throw new Error('Este archivo todavía no ha subido desde el otro aparato.');
  const { meas, canvas } = await measure(blob, f.orig);
  if (canvas && !(await blobGet('t:' + id))) {
    const t = await makeThumb(null, { alpha: true, src: canvas });
    if (t) await blobSet('t:' + id, t);
  }
  st.updateFile(id, { meas });
  return meas;
}

// Carga la miniatura cuando la tarjeta entra en pantalla.
const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    io.unobserve(e.target);
    e.target._load?.();
  }
}, { rootMargin: '300px' }) : null;
export function thumbImg(file, cls = '') {
  // Si la miniatura ya está cargada, se pinta al momento (sin parpadeo al redibujar la galería).
  const dropPh = (img) => img.previousElementSibling?.classList.contains('ph') && img.previousElementSibling.remove();
  const ready = g.thumbCached(file.id);
  if (ready) {
    const img = h('img', { class: cls, alt: '', src: ready });
    queueMicrotask(() => dropPh(img));
    return img;
  }
  // Sin «hidden»: un elemento oculto nunca «entra en pantalla» y no llegaría a cargarse.
  const img = h('img', { class: cls, alt: '' });
  img._load = () => g.thumbURL(file).then((url) => { if (url) { img.src = url; dropPh(img); } });
  if (io) io.observe(img); else img._load();
  return img;
}

// Visor de una foto a pantalla completa.
export function openPhoto(fileId, { onChange } = {}) {
  const f = st.getFile(fileId);
  if (!f) return;
  const w = st.getWork(f.workId);
  const img = h('img', { alt: '' });
  g.thumbURL(f).then((u) => { if (u && !img.src) img.src = u; });
  g.fileBlob(f).then((b) => { if (b) img.src = URL.createObjectURL(b); }).catch(() => {});
  const close = () => { v.remove(); removeEventListener('keydown', onKey); onChange?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  const bar = h('div', { class: 'vbar' });
  const pv = !f.sampleId && st.getVariant(f.variantId);
  const fill = () => setKids(bar, 
    pv ? h('button', { class: 'btn small', disabled: st.ownPhotos(pv.id)[0]?.id === f.id, onclick: () => { st.updateVariant(pv.id, { cover: f.id }); toast('Será la primera'); fill(); } }, icon('star'), 'La primera') : null,
    pv && st.hasOpts(pv) ? select(valueOptions(pv), f.val || '', { class: 'btn small', style: 'width:auto', 'aria-label': 'De qué variante es', onchange: (e) => st.updateFile(f.id, { val: e.target.value }) }) : null,
    w && !pv && !(f.sampleId && st.getSample(f.sampleId)) ? h('button', { class: 'btn small', disabled: w.cover === f.id || (!w.cover && st.coverOf(w)?.id === f.id), onclick: () => { st.updateWork(w.id, { cover: f.id }); toast('Foto principal cambiada'); fill(); } }, icon('star'), 'Principal') : null,
    h('button', { class: 'btn small', onclick: () => downloadFull(f) }, icon('download'), scanFor(f) ? 'Esta foto' : 'Descargar'),
    usesPhases(w) && !f.sampleId && !pv ? select([['', 'Sin fase'], ...phases()], f.phase || '', { class: 'btn small', style: 'width:auto', 'aria-label': 'Fase', onchange: (e) => { const p = { phase: e.target.value, phaseBy: 'user' }; st.updateFile(f.id, p); const x = scanFor(f); if (x) st.updateFile(x.id, p); } }) : null,
    f.outletId && st.getOutlet(f.outletId) ? h('button', { class: 'btn small', disabled: st.outletPhotos(f.outletId)[0]?.id === f.id, onclick: () => { st.updateOutlet(f.outletId, { cover: f.id }); toast('Será la primera'); fill(); } }, icon('star'), 'La primera') : null,
    f.ecoId || f.outletId || f.jobId || (f.itemId && !w) || pv ? null : select(PHOTO_TAGS, f.tag || '', { class: 'btn small', style: 'width:auto', onchange: (e) => st.updateFile(f.id, { tag: e.target.value }) }),
    h('button', { class: 'btn small danger', onclick: () => { st.trashFile(f.id); close(); toast('Foto eliminada', { action: 'Deshacer', onAction: () => { st.restoreFile(f.id); onChange?.(); } }); } }, icon('trash'), 'Eliminar'),
  );
  fill();
  const scan = scanFor(f);
  const v = h('div', { class: 'viewer' },
    h('div', { class: 'vtop' }, h('span', {}, f.dname || f.orig || ''), h('button', { class: 'icon-btn light', 'aria-label': 'Cerrar', onclick: close }, icon('x'))),
    img, bar,
    scan ? h('div', { class: 'vbar vscan' }, h('span', {}, 'Escaneo'), scanButtons(scan)) : null);
  document.body.append(v);
}

// ── Descargar escaneos ─────────────────────────────────────
const nf = (n) => Number(n).toLocaleString('es-ES');
const baseName = (f) => String(f.dname || f.orig || 'archivo').replace(/\.[^.]+$/, '');
export const SCAN_BOX = [3600, 4800];
// La medida más exigente de lo que se imprime (Ajustes › Comprobaciones), o la puesta a mano en Fotos y archivos.
export function scanBox() {
  const own = +st.S.settings.scanLong;
  if (own > 0) return [1, own];
  const all = st.types().flatMap((t) => printSupports(t)).map((x) => x.size).filter((x) => x?.[0] > 0 && x?.[1] > 0);
  return all.length ? [Math.max(...all.map((x) => Math.min(...x))), Math.max(...all.map((x) => Math.max(...x)))] : SCAN_BOX;
}
export const scanMB = () => +st.S.settings.scanMB || 20;
const isRaster = (f) => /^(tiff?|png|jpe?g|webp)$/.test(extOf(f.orig || f.dname));
export const scansOf = (workId) => { const t = st.getType(st.getWork(workId)?.type); return st.attachmentsOf(workId).filter((f) => isRaster(f) && f.bg !== 'sin' && ((t?.scanRoles || []).includes(f.role) || f.role === 'escaneo' || /^tiff?$/.test(extOf(f.orig || f.dname)))); };
// El escaneo del que sale una foto: el del mismo nombre, o el único que tenga la obra.
export function scanFor(photo) {
  if (!photo.workId || photo.sampleId) return null;
  if (photo.variantId) return null;
  const list = scansOf(photo.workId), b = (f) => st.norm(String(f.orig || '').replace(/\.[^.]+$/, ''));
  return list.find((f) => f.photoId === photo.id) || list.find((f) => !f.photoId && b(f) && b(f) === b(photo)) || (list.length === 1 && st.photosOf(photo.workId).length === 1 ? list[0] : null);
}
const noFile = (e) => toast(navigator.onLine ? 'No se ha podido descargar: ' + e.message : 'Sin conexión: este archivo está en Drive.', { ms: 7000 });
export async function downloadFull(f, say = () => {}) {
  try {
    say('Descargando…');
    const blob = await g.fileBlob(f);
    if (!blob) return toast('Este archivo todavía no ha subido desde el otro aparato.');
    download(f.dname || f.orig || 'archivo', blob);
  } catch (e) { noFile(e); } finally { say(null); }
}
export async function downloadReduced(f, say = () => {}) {
  try {
    say('Descargando…');
    const blob = await g.fileBlob(f);
    if (!blob) return toast('Este archivo todavía no ha subido desde el otro aparato.');
    const r = await reduceScan(blob, f.orig || f.dname, { box: scanBox(), maxMB: scanMB(), onStep: (k) => say(`Preparando ${Math.round(k * 100)} %`) });
    download(`${baseName(f)}_${r.w}x${r.h}_${PPP}ppp.jpg`, r.blob);
    toast(`Lista: ${nf(r.w)} × ${nf(r.h)} px, ${fmtSize(r.blob.size)}`);
  } catch (e) { noFile(e); } finally { say(null); }
}
// A 600 ppp: el tamaño del dibujo no cambia, solo la resolución. El tope de peso es para poder adjuntarlo en un chat.
export const MID_MB = 30;
export async function downloadMid(f, say = () => {}) {
  try {
    say('Descargando…');
    const blob = await g.fileBlob(f);
    if (!blob) return toast('Este archivo todavía no ha subido desde el otro aparato.');
    const r = await reduceScan(blob, f.orig || f.dname, { ppp: MID, src: f.meas?.ppp || null, maxMB: MID_MB, onStep: (k) => say(`Preparando ${Math.round(k * 100)} %`) });
    download(`${baseName(f)}_${r.w}x${r.h}_${r.ppp}ppp.jpg`, r.blob);
    toast(`Lista: ${nf(r.w)} × ${nf(r.h)} px, ${fmtSize(r.blob.size)}${r.guessed ? '. El archivo no dice su resolución: se ha tomado como 1.200 ppp' : ''}`, { ms: r.guessed ? 8000 : 3800 });
  } catch (e) { noFile(e); } finally { say(null); }
}
// Con menos de 600 ppp de origen no hay nada que bajar.
const midOf = (f) => { const m = f.meas?.w ? f.meas : null; return f.meas?.ppp && f.meas.ppp <= MID ? null : { z: m && pppSize(m.w, m.h, m.ppp) }; };
// Los botones de un escaneo. Mientras trabaja, el botón enseña cómo va.
export function scanButtons(f, cls = 'btn small') {
  const make = (ic, label, sub, run) => {
    const t = h('span', {}, label), b = h('button', { class: cls, type: 'button', title: sub, onclick: async () => {
      box.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      await run(f, (s) => { t.textContent = s || label; });
      box.querySelectorAll('button').forEach((x) => { x.disabled = false; });
    } }, icon(ic), t);
    return b;
  };
  const m = f.meas?.w ? f.meas : null, z = m ? fitSize(m.w, m.h, scanBox()) : null;
  const mid = midOf(f);
  const box = h('div', { class: 'btn-row scanbtns' },
    make('download', `Tamaño real${f.size ? ' · ' + fmtSize(f.size) : ''}`, 'El archivo original, tal cual', downloadFull),
    mid ? make('image', mid.z ? `${MID} ppp · ${nf(mid.z.w)} × ${nf(mid.z.h)}` : `${MID} ppp`, `JPG a ${MID} ppp, al tamaño del original`, downloadMid) : null,
    make('image', z ? `Recomendado · ${nf(z.w)} × ${nf(z.h)}` : 'Tamaño recomendado', `JPG a ${PPP} ppp, para webs y editores`, downloadReduced));
  return box;
}
export function scanHint(f) {
  const m = f.meas?.w ? f.meas : null;
  if (!m) return `Recomendado: un JPG a ${PPP} ppp que abre cualquier web o editor.`;
  const z = fitSize(m.w, m.h, scanBox()), cm = (px) => Math.round((px / m.ppp) * 25.4) / 10;
  return `Recomendado: un JPG que imprime a ${PPP} ppp hasta ${cmAt(z.w)} × ${cmAt(z.h)} cm${z.k < 1 ? '' : ' (el escaneo no da para más: no se amplía)'}.${midOf(f) ? ` ${MID} ppp: un JPG con el dibujo a su tamaño real${m.ppp ? `, ${nf(cm(m.w))} × ${nf(cm(m.h))} cm` : ''}.` : ''}`;
}

// Abre un adjunto: lo pendiente de subir o lo descargado de Drive.
export async function openAttachment(f) {
  try {
    const blob = await g.fileBlob(f);
    if (!blob) return toast('Este archivo todavía no ha subido desde el otro aparato.');
    const name = f.dname || f.orig || 'archivo';
    if (/^(image\/|application\/pdf)/.test(f.mime || '')) {
      const a = h('a', { href: URL.createObjectURL(new Blob([blob], { type: f.mime })), target: '_blank', rel: 'noopener' });
      document.body.append(a);
      a.click();
      a.remove();
    } else download(name, blob);
  } catch (e) {
    toast(navigator.onLine ? 'No se ha podido abrir: ' + e.message : 'Sin conexión: este archivo está en Drive.');
  }
}

// ── Ficha de un archivo adjunto: vista previa sobre claro y oscuro, rol, comprobaciones ──
const GARMENTS = [['#111111', 'Negro'], ['#1f2a44', 'Marino'], ['#5a1f2b', 'Burdeos'], ['#1f3d2b', 'Verde'], ['#8a8a8a', 'Gris']];
const MARK = { ok: ['✓', 'ok'], warn: ['!', 'warn'], info: ['·', ''] };
export function checkBadge(f, w) {
  const ev = evaluate(f, w);
  if (!ev) return null;
  return badge(ev.label, ev.status === 'ok' ? 'ok' : ev.status === 'warn' ? 'warn' : '');
}

export function openFile(id, { onChange } = {}) {
  let dark = GARMENTS[0][0];
  let busy = false, full = false;
  const check = async () => {
    busy = true; s.refresh();
    try { await runCheck(id); } catch (e) { toast(navigator.onLine ? 'No se ha podido comprobar: ' + e.message : 'Sin conexión: el archivo está en Drive.'); }
    busy = false; s.refresh();
  };
  const s = openSheet('Archivo', (sh) => {
    const f = st.getFile(id);
    if (!f || f.trashed) { setTimeout(() => s.close(), 0); return []; }
    const w = st.getWork(f.workId);
    const type = st.getType(w?.type);
    const c = cfg();
    const ev = evaluate(f, w);
    const m = f.meas;
    sh.title.textContent = f.dname || f.orig || 'Archivo';
    const isImg = /^image\//.test(f.mime || '');
    const tile = (color, label) => {
      const img = h('img', { alt: '' });
      g.thumbURL(f, { full }).then((u) => { if (u) img.src = u; });
      return h('div', { class: 'pv', style: `background:${color}` }, img, label ? h('span', { class: 'pvl' }, label) : null);
    };
    if (f.mini && !full) blobGet('t:' + id).then((b) => { if (!b) small.hidden = false; });
    const small = h('button', { class: 'linkbtn', hidden: true, onclick: () => { full = true; s.refresh(); } }, `Verla con más detalle (${fmtSize(f.size)})`);
    const two = isImg && c.previews && keepsAlpha(f.mime, f.orig);
    const roles = [...new Set([...(type?.fileRoles || []), 'archivo', f.role || 'archivo'])];
    const vars = w ? st.variantsOf(w.id) : [];
    const upd = (patch) => {
      st.updateFile(id, patch);
      // Si ahora le toca comprobación y el archivo sigue en este aparato, se comprueba solo.
      const nf = st.getFile(id);
      if (c.mode === 'always' && !nf.meas && kindOf(nf, type)) blobGet('p:' + id).then((b) => { if (b) check(); });
      s.refresh();
    };
    return [
      isImg ? (two
        ? [h('div', { class: 'pvs' }, tile('#ffffff', 'Sobre claro'), tile(dark, 'Sobre oscuro')),
          h('div', { class: 'swatches', style: 'margin:8px 0 12px' }, GARMENTS.map(([col, name]) => h('button', { class: 'swatch' + (dark === col ? ' on' : ''), style: `background:${col}`, title: name, 'aria-label': name, onclick: () => { dark = col; s.refresh(); } })))]
        : h('div', { class: 'pvs one' }, tile('var(--line)'))) : null,
      f.mini ? small : null,
      h('p', { class: 'muted' }, [fmtSize(f.size), m?.w ? `${m.w.toLocaleString('es-ES')} × ${m.h.toLocaleString('es-ES')} px` : '', m?.ppp ? `${m.ppp} ppp` : '', f.driveId ? 'en Drive' : 'pendiente de subir'].filter(Boolean).join(' · ')),
      h('div', { class: vars.length ? 'grid2' : '' },
        field('Qué es', select(roles.map((r) => [r, r]), f.role || 'archivo', { onchange: (e) => upd({ role: e.target.value }) })),
        vars.length ? field('Es para', select([['', 'Toda la obra'], ...vars.map((v) => [v.id, `${v.code} · ${v.supportName}`])], f.variantId || '', { onchange: (e) => upd({ variantId: e.target.value || null }) })) : null),
      usesPhases(w) && /^(tiff?|png|jpe?g|webp|svg|ai|eps)$/.test(extOf(f.orig || f.dname)) ? field('Fase', select([['', 'Sin fase'], ...phases()], f.phase || '', { onchange: (e) => upd({ phase: e.target.value, phaseBy: 'user' }) })) : null,
      w && canAlpha(f) ? h('div', { class: bgOf(f) === 'sin' ? 'grid2' : '' },
        field('Fondo', select([...(f.bg ? [] : [['', 'Sin mirar']]), ...BG], f.bg || '', { onchange: (e) => { setBg(f, e.target.value); upd({}); } })),
        bgOf(f) === 'sin' ? field('Para qué prendas', select([['', 'Sin decidir'], ...wears()], f.wear || '', { onchange: (e) => upd({ wear: e.target.value, wearBy: 'user' }) }), f.wear && f.wearBy === 'auto' ? 'Propuesto por la app' : null) : null) : null,
      ev ? h('div', { class: 'card', style: 'padding-top:10px' },
        ev.status === 'pending'
          ? h('p', { class: 'muted' }, busy ? 'Comprobando…' : 'Sin comprobar todavía.')
          : ev.items.map((it) => h('div', { class: 'chk ' + MARK[it.level][1] }, h('b', {}, MARK[it.level][0]), h('span', {}, it.text))),
        h('button', { class: 'btn small', disabled: busy, onclick: check }, busy ? 'Comprobando…' : ev.status === 'pending' ? 'Comprobar ahora' : 'Volver a comprobar'),
        h('p', { class: 'hint' }, ev.kind === 'scan' ? 'Los avisos informan; no impiden nada.' : 'Los avisos informan; no impiden nada. Las reglas se cambian en Ajustes › Comprobaciones.'))
        : c.mode !== 'off' && (type?.printRoles || type?.scanRoles) && /^(png|tiff?|jpe?g|webp)$/.test(extOf(f.orig))
          ? h('p', { class: 'hint' }, `Se comprueban los archivos marcados como ${[...(type.printRoles || []), ...(type.scanRoles || [])].map((r) => '«' + r + '»').join(', ')}.`) : null,
      w && scansOf(w.id).some((x) => x.id === id) ? h('div', { class: 'scanbox' }, h('b', {}, 'Descargar'), scanButtons(f), h('p', { class: 'hint' }, scanHint(f))) : null,
      h('div', { class: 'btn-row' },
        /tiff/.test(f.mime || '') ? null : h('button', { class: 'btn small', onclick: () => openAttachment(f) }, icon('download'), isImg || f.mime === 'application/pdf' ? 'Abrir' : 'Descargar'),
        h('button', { class: 'btn small danger', onclick: () => { st.trashFile(id); s.close(); toast('Archivo eliminado', { action: 'Deshacer', onAction: () => { st.restoreFile(id); onChange?.(); } }); } }, icon('trash'), 'Eliminar')),
    ];
  }, { live: true, onClose: () => onChange?.() });
}

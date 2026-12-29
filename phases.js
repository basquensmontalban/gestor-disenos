// Fases de las imágenes de un diseño (lápiz, línea, acuarela, foto…): proponer cuál es cada una, clasificarlas de golpe,
// descargar todas las de una fase y volver a subir los archivos trabajados, cada uno a su diseño.
// La fase se guarda en cada archivo: f.phase (su id en el menú «phases») y f.phaseBy ('auto' propuesta por la app, 'user' puesta a mano).
// Una foto y el escaneo del que sale son la misma imagen y llevan la misma fase.
import * as st from './store.js';
import * as g from './google.js';
import { blobGet } from './db.js';
import { PHASES } from './types.js';
import { decodeImage, fmtSize } from './media.js';
import { reduceScan } from './scale.js';
import { ZipWriter } from './zip.js';
import { thumbImg, scanFor, addPhotos, addAttachments, openPhoto, openFile, scanBox, scanMB } from './files.js';
import { pickWork } from './capture.js';
import { bulkProducts } from './products.js';
import { openMenu } from './lists.js';
import { h, icon, badge, field, select, chips, toggle, toast, openSheet, pickFiles, download, nav, setKids } from './ui.js';

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const extOf = (n) => (String(n || '').match(/\.([a-z0-9]{1,8})$/i)?.[1] || '').toLowerCase();
const baseOf = (n) => st.norm(String(n || '').replace(/\.[^.]+$/, ''));
const RASTER = /^(tiff?|png|jpe?g|webp)$/, VECTOR = /^(svg|ai|eps)$/;
export const phases = (all = false) => PHASES.filter((x) => all || !x.off);
export const phaseName = (id) => PHASES.find((x) => x[0] === id)?.[1] || '';
// Tipos de obra en los que se usan (de fábrica, las ilustraciones).
export const phaseTypes = () => st.S.settings.phaseTypes || ['ilustracion'];
export const usesPhases = (w) => !!w && phaseTypes().includes(w.type);

// ── Las imágenes de un diseño ──────────────────────────────
export function imagesOf(workId) {
  const type = st.getType(st.getWork(workId)?.type), used = new Set(), out = [];
  for (const p of st.photosOf(workId)) {
    const s = scanFor(p);
    if (s) used.add(s.id);
    out.push({ id: p.id, workId, photo: p, file: s || null, show: p, phase: p.phase || s?.phase || '', by: p.phase ? p.phaseBy : s?.phaseBy });
  }
  for (const f of st.attachmentsOf(workId)) {
    const e = extOf(f.orig || f.dname);
    if (used.has(f.id) || !(RASTER.test(e) || VECTOR.test(e)) || (!f.phase && (type?.printRoles || []).concat('mockup').includes(f.role))) continue;
    out.push({ id: f.id, workId, photo: null, file: f, show: f, phase: f.phase || '', by: f.phaseBy });
  }
  return out;
}
export const allImages = () => st.works().filter(usesPhases).flatMap((w) => imagesOf(w.id));
export function setPhase(x, phase, by = 'user') {
  for (const f of [x.photo, x.file]) if (f) st.updateFile(f.id, { phase, phaseBy: by });
}
// La imagen del diseño de la que sale un producto. De una vectorizada sin foto se enseña su línea.
export const phaseImages = (v) => (v.phase ? imagesOf(v.workId).filter((x) => x.phase === v.phase) : []);
export function phasePhoto(v) {
  const l = v.phase ? imagesOf(v.workId) : [];
  return (l.find((x) => x.photo && x.phase === v.phase) || (v.phase === 'vector' ? l.find((x) => x.photo && x.phase === 'linea') : null))?.photo || null;
}
export const lacksPhase = (v) => !!v.phase && usesPhases(st.getWork(v.workId)) && !phaseImages(v).length;
// Fotos para vender un producto: primero la de su fase y sin los dibujos de las demás.
const DRAWN = ['lapiz', 'linea', 'acuarela', 'vector'];
export function photosFor(v, list) {
  const own = usesPhases(st.getWork(v.workId)) && phasePhoto(v);
  if (!own) return list;
  return list.filter((f) => f.phase === own.phase || !DRAWN.includes(f.phase)).sort((a, b) => (b.phase === own.phase) - (a.phase === own.phase));
}
export const openImage = (x, o) => (x.photo ? openPhoto(x.photo.id, o) : openFile(x.file.id, o));

// ── Qué fase parece ────────────────────────────────────────
// Por el nombre del archivo («casa_linea.png»): vale para cualquier fase, también las vuestras.
export function phaseByName(name) {
  const words = st.norm(name).split(/[^a-z0-9]+/).filter(Boolean), stem = (x) => x.replace(/(es|s)$/, '');
  const has = words.map(stem);
  const hit = phases().map(([id, label]) => ({ id, w: st.norm(label).split(/[^a-z0-9]+/).filter((x) => x.length > 2).map(stem) })).filter((x) => x.w.length && x.w.every((y) => has.includes(y))).sort((a, b) => b.w.length - a.w.length)[0];
  return hit?.id || '';
}
// Medidas de una miniatura: cuánto papel hay en los bordes, cuánto color, cómo de oscuro es el trazo y si el fondo está desenfocado.
export function features({ data, width: w, height: h2 }) {
  const n = w * h2, L = new Float32Array(n), hist = new Uint32Array(256);
  const b = Math.max(4, Math.floor(Math.min(w, h2) * 0.05));
  let edge = 0, paper = 0, colour = 0;
  for (let i = 0, y = 0; y < h2; y++) for (let x = 0; x < w; x++, i++) {
    const o = i * 4, R = data[o], G = data[o + 1], B = data[o + 2], c = Math.max(R, G, B) - Math.min(R, G, B), l = (R + G + B) / 3;
    L[i] = l; hist[Math.round(l)]++;
    if (c > 34) colour++;
    if (x < b || y < b || x >= w - b || y >= h2 - b) { edge++; if (l > 195 && c < 28) paper++; }
  }
  let ink = 0, k = 0;
  while (ink < 255 && (k += hist[ink]) < n * 0.005) ink++;
  // Nitidez del detalle fino frente al grueso en la parte de arriba: con el dibujo en la mano, la fachada sale borrosa.
  const lap = (A, W, H) => { let s = 0, c = 0; for (let y = 1; y < Math.floor(H * 0.4); y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; s += Math.abs(4 * A[i] - A[i - W] - A[i + W] - A[i - 1] - A[i + 1]); c++; } return s / Math.max(1, c); };
  const W = Math.floor(w / 4), H = Math.floor(h2 / 4), M = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += L[(y * 4 + j) * w + x * 4 + i]; M[y * W + x] = s / 16; }
  return { paper: paper / edge, colour: colour / n, ink, sharp: lap(L, w, h2) / Math.max(0.01, lap(M, W, H)) };
}
export function guessFrom(f) {
  if (f.paper < 0.6) return f.sharp < 0.5 ? 'fachada' : 'lugar';
  if (f.colour > 0.04) return 'acuarela';
  return f.ink > 145 ? 'lapiz' : 'linea';
}
async function pixels(blob) {
  const im = await decodeImage(blob), W = im.width || im.naturalWidth, H = im.height || im.naturalHeight, k = Math.min(1, 520 / Math.max(W, H));
  const c = document.createElement('canvas');
  c.width = Math.max(8, Math.round(W * k)); c.height = Math.max(8, Math.round(H * k));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
  im.close?.();
  return x.getImageData(0, 0, c.width, c.height);
}
export async function guessPhase(blob, name = '') {
  if (VECTOR.test(extOf(name))) return 'vector';
  const named = phaseByName(name);
  if (named || !blob) return named;
  try { const id = guessFrom(features(await pixels(blob))); return phases().some((x) => x[0] === id) ? id : ''; } catch { return ''; }
}
async function proposeFor(x) {
  const f = x.show, name = x.file?.orig || f.orig || '';
  const quick = await guessPhase(null, name) || await guessPhase(null, x.photo?.orig || '');
  if (quick) return quick;
  // Un escaneo enorme sin foto no se baja solo para esto.
  if (/tiff/.test(f.mime || '') && !(await blobGet('t:' + f.id))) return '';
  const url = await g.thumbURL(f);
  return url ? guessPhase(await (await fetch(url)).blob()) : '';
}
// Propone la fase de las que no tienen ninguna. say(hechas, total) va contando; stop() la corta.
export async function proposeAll(list, say = () => {}, stop = () => false) {
  const todo = list.filter((x) => !x.phase);
  let n = 0, done = 0;
  const work = async () => { while (todo.length && !stop()) { const x = todo.shift(); const id = await proposeFor(x).catch(() => ''); if (id && !st.getFile(x.show.id)?.phase) { setPhase(x, id, 'auto'); done++; } say(++n, n + todo.length); } };
  await Promise.all([work(), work(), work()]);
  return done;
}
// Al añadir fotos: les pone la fase y, si es un dibujo y la foto se ha reducido, guarda también el original.
export async function afterPhoto(f, thumb, source, reduced) {
  const w = st.getWork(f.workId);
  if (!usesPhases(w) || f.sampleId) return;
  const phase = await guessPhase(thumb, source?.name || f.orig);
  if (phase) st.updateFile(f.id, { phase, phaseBy: 'auto' });
  if (source && reduced && st.S.settings.phaseKeep !== false && ['lapiz', 'linea', 'acuarela'].includes(phase)) await addAttachments([source], { workId: w.id, role: 'escaneo', more: { phase, phaseBy: 'auto', photoId: f.id } });
}

// ── Pantalla principal ─────────────────────────────────────
export function openPhases() {
  const s = openSheet('Imágenes por fase', () => {
    const all = allImages(), ws = st.works().filter(usesPhases), un = all.filter((x) => !x.phase).length, auto = all.filter((x) => x.phase && x.by === 'auto').length;
    const row = ([id, label]) => {
      const l = all.filter((x) => x.phase === id), n = new Set(l.map((x) => x.workId)).size;
      return h('button', { class: 'row', disabled: !l.length, onclick: () => downloadPhase(id) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, label), h('div', { class: 'row-sub' }, l.length ? `${plural(l.length, 'imagen', 'imágenes')} en ${plural(n, 'diseño', 'diseños')}` : 'ninguna todavía')), l.length ? icon('download') : null);
    };
    return [
      h('button', { class: 'btn block primary', onclick: () => classify() }, icon('grid'), un ? `Clasificar ${plural(un, 'imagen', 'imágenes')}` : auto ? `Repasar ${plural(auto, 'propuesta', 'propuestas')}` : 'Ver y cambiar las fases'),
      h('button', { class: 'btn block', onclick: () => uploadPhase() }, icon('cloud'), 'Subir archivos, cada uno a su diseño'),
      h('h3', {}, 'Descargar todas las de una fase'),
      h('div', { class: 'list' }, phases().map(row)),
      h('p', { class: 'hint' }, `Cuentan ${plural(ws.length, 'diseño', 'diseños')} de ${phaseTypes().map((t) => st.getType(t)?.name.toLowerCase()).filter(Boolean).join(', ')}. `, h('button', { class: 'linkbtn', style: 'padding:0', onclick: () => openMenu('phases') }, 'Cambiar o añadir fases')),
    ];
  }, { live: true, onClose: () => nav.rerender?.() });
}

// ── Clasificar varias a la vez ─────────────────────────────
export function classify({ workId = null } = {}) {
  let tab = null, closed = false, busy = '', last = null;
  const on = new Set(), list = () => (workId ? imagesOf(workId) : allImages());
  const bar = h('div', { class: 'phbar' });
  const prog = h('p', { class: 'muted', style: 'margin:0 0 8px' });
  const move = (ids, phase) => {
    const xs = list().filter((x) => ids.includes(x.id)), old = xs.map((x) => [x.id, x.phase, x.by]);
    xs.forEach((x) => setPhase(x, phase));
    on.clear(); s.refresh();
    toast(`${plural(xs.length, 'imagen', 'imágenes')} en «${phase ? phaseName(phase) : 'Sin fase'}»`, { action: 'Deshacer', onAction: () => { const now = list(); old.forEach(([id, p, by]) => { const x = now.find((y) => y.id === id); if (x) setPhase(x, p, by); }); s.refresh(); } });
  };
  const paintBar = () => setKids(bar, on.size ? [h('div', { class: 'lbl' }, `${plural(on.size, 'elegida', 'elegidas')}: pasar a`), h('div', { class: 'chipset' }, phases().filter((x) => x[0] !== tab).map(([id, l]) => h('button', { class: 'chip', onclick: () => move([...on], id) }, l)),
    h('button', { class: 'chip', onclick: () => move([...on], '') }, 'Ninguna'), h('button', { class: 'linkbtn', onclick: () => { on.clear(); s.refresh(); } }, 'Quitar la selección'))] : null);
  const s = openSheet(workId ? `Fases de ${st.workTitle(st.getWork(workId))}` : 'Clasificar imágenes', () => {
    const all = list(), count = (id) => all.filter((x) => x.phase === id).length;
    const tabs = [['', 'Sin clasificar'], ...phases(true).filter((x) => !x.off || count(x[0]))];
    if (tab === null || (!count(tab) && tab === '')) tab = count('') ? '' : tabs.find(([id]) => id && count(id))?.[0] || '';
    const here = all.filter((x) => x.phase === tab).sort((a, b) => String(st.getWork(a.workId).code).localeCompare(String(st.getWork(b.workId).code), 'es', { numeric: true }));
    const auto = here.filter((x) => x.phase && x.by === 'auto');
    for (const id of [...on]) if (!here.some((x) => x.id === id)) on.delete(id);
    paintBar();
    const cell = (x) => {
      const box = h('div', { class: 'phc' + (on.has(x.id) ? ' on' : '') });
      const flip = (e) => {
        // Con Mayúsculas se eligen todas las que hay entre dos.
        const a = here.findIndex((y) => y.id === last), b = here.indexOf(x);
        if (e.shiftKey && a >= 0) here.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((y) => on.add(y.id)); else if (on.has(x.id)) on.delete(x.id); else on.add(x.id);
        last = x.id;
        grid.querySelectorAll('.phc').forEach((c, i) => c.classList.toggle('on', on.has(here[i].id)));
        paintBar();
      };
      box.append(h('button', { class: 'pth', 'aria-label': `Elegir ${st.getWork(x.workId).code}`, onclick: flip }, h('span', { class: 'ph' }, icon('image')), /^image\//.test(x.show.mime || '') && (!/tiff/.test(x.show.mime) || g.thumbCached(x.show.id)) ? thumbImg(x.show) : null, h('span', { class: 'tick' }, icon('check'))),
        h('button', { class: 'phname', title: 'Verla grande', onclick: () => openImage(x, { onChange: () => s.refresh() }) }, st.getWork(x.workId).code || st.workTitle(st.getWork(x.workId))));
      return box;
    };
    const grid = h('div', { class: 'pgrid phgrid' }, here.map(cell));
    prog.textContent = busy;
    return [
      h('div', { class: 'chipset', style: 'margin-bottom:10px' }, tabs.map(([id, l]) => h('button', { class: 'chip' + (tab === id ? ' on' : ''), onclick: () => { tab = id; on.clear(); s.refresh(); } }, l, h('small', {}, String(count(id)))))),
      prog,
      here.length ? [h('p', { class: 'hint', style: 'margin-top:0' }, tab ? 'Toca las que no sean de aquí y elige su fase. Al tocar el código se ve grande.' : 'Toca varias y elige su fase.'),
        h('div', { class: 'btn-row' }, h('button', { class: 'btn small', onclick: () => { if (on.size === here.length) on.clear(); else here.forEach((x) => on.add(x.id)); s.refresh(); } }, on.size === here.length ? 'Quitar todas' : 'Elegir todas'),
          auto.length ? h('button', { class: 'btn small', onclick: () => { auto.forEach((x) => setPhase(x, x.phase)); s.refresh(); toast(`${plural(auto.length, 'propuesta dada por buena', 'propuestas dadas por buenas')}`); } }, icon('check'), `Están bien (${auto.length})`) : null),
        grid] : h('p', { class: 'muted' }, all.length ? 'Ninguna en esta fase.' : 'Todavía no hay imágenes.'),
      bar,
    ];
  }, { cls: 'wide', onClose: () => { closed = true; nav.rerender?.(); } });
  const todo = list().filter((x) => !x.phase).length;
  if (todo) {
    busy = `Mirando ${plural(todo, 'imagen', 'imágenes')}…`; prog.textContent = busy;
    proposeAll(list(), (n, t) => { busy = `Mirando las imágenes: ${n} de ${t}`; prog.textContent = busy; }, () => closed).then((done) => {
      busy = done ? `La app ha propuesto la fase de ${plural(done, 'imagen', 'imágenes')}. Repásalas por encima.` : '';
      if (!closed) s.refresh();
    });
  }
}

// ── Descargar todas las de una fase ────────────────────────
const slug = (x) => st.norm(x).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'imagen';
export function downloadPhase(phase) {
  let size = 'real', which = 'normal', busy = null;
  const small = (x) => !x.file && Math.max(x.photo.w || 0, x.photo.h || 0) < 2400;
  const s = openSheet(`Descargar: ${phaseName(phase)}`, () => {
    const vec = new Set(allImages().filter((x) => x.phase === 'vector').map((x) => x.workId));
    const ws = st.works().filter((w) => usesPhases(w) && (which === 'all' || !st.isPersonal(w)) && (which !== 'novec' || !vec.has(w.id)) && (which !== 'shop' || w.sell === 'si'));
    const got = ws.map((w) => ({ w, l: imagesOf(w.id).filter((x) => x.phase === phase) }));
    const list = got.flatMap((x) => x.l), missing = got.filter((x) => !x.l.length).map((x) => x.w), low = list.filter(small), auto = list.filter((x) => x.by === 'auto');
    const bytes = st.sumBy(list, (x) => (x.file || x.photo).size || 0);
    if (busy) return [h('p', {}, h('b', {}, busy.text)), h('div', { class: 'progressbar' }, h('i', { style: `width:${Math.round(busy.k * 100)}%` })), h('p', { class: 'muted' }, 'No cierres la app hasta que termine.'), h('button', { class: 'btn block', onclick: () => { busy.stop = true; } }, 'Cancelar')];
    return [
      field('Qué diseños', select([['normal', 'Todos menos los personales'], ['shop', 'Solo los de «Para la tienda»'], ...(phase === 'vector' ? [] : [['novec', `Los que no tienen «${phaseName('vector')}»`]]), ['all', 'Todos, también los personales']], which, { onchange: (e) => { which = e.target.value; s.refresh(); } })),
      phase === 'vector' ? null : field('Tamaño', chips([['real', 'Real'], ['rec', 'Recomendado (JPG a 300 ppp)']], size, (v) => { size = v; }, { allowNone: false }), 'Para vectorizar, mejor el real'),
      h('p', {}, h('b', {}, plural(list.length, 'imagen', 'imágenes')), ` de ${plural(got.length - missing.length, 'diseño', 'diseños')}, unos ${fmtSize(bytes)}. Cada archivo lleva el código de su diseño: ${ws[0]?.code || 'D014'}_${slug(phaseName(phase))}.`),
      low.length ? h('div', { class: 'note-box' }, `${low.length === list.length ? 'De todas' : 'De ' + low.length} solo está la foto reducida (hasta ${Math.max(...low.map((x) => Math.max(x.photo.w || 0, x.photo.h || 0))).toLocaleString('es-ES')} px), no el original. Para un A3 conviene volver a subir los originales en «Subir archivos».`) : null,
      auto.length ? h('p', { class: 'hint' }, `${plural(auto.length, 'lleva la fase propuesta por la app y está', 'llevan la fase propuesta por la app y están')} sin repasar.`) : null,
      missing.length ? h('details', { class: 'hint', style: 'margin:8px 0' }, h('summary', {}, `${plural(missing.length, 'diseño no tiene', 'diseños no tienen')} esta fase`), h('p', {}, missing.map((w) => `${w.code || ''} ${st.workTitle(w)}`.trim()).join(', '))) : null,
      h('button', { class: 'btn block primary', disabled: !list.length, onclick: () => run(list, missing) }, icon('download'), 'Descargar en ZIP'),
    ];
  });
  async function run(list, missing) {
    const max = (+st.S.settings.phaseZip || 500) * 1048576, name = slug(phaseName(phase)), fail = [];
    let zip = new ZipWriter(), part = 1, inZip = 0;
    busy = { text: 'Preparando…', k: 0, stop: false }; s.refresh();
    const close = async (end) => {
      if (!inZip) return;
      if (end) { const notes = [missing.length ? 'Diseños sin esta fase:\r\n' + missing.map((w) => `${w.code || ''} ${st.workTitle(w)}`).join('\r\n') : '', fail.length ? 'No se han podido bajar:\r\n' + fail.join('\r\n') : ''].filter(Boolean).join('\r\n\r\n'); if (notes) await zip.add('LEEME.txt', '\uFEFF' + notes); }
      download(`${name}-${st.ymd()}${part > 1 || !end ? '-parte-' + part : ''}.zip`, await zip.finish());
      zip = new ZipWriter(); part++; inZip = 0;
    };
    try {
      for (let i = 0; i < list.length; i++) {
        if (busy.stop) { busy = null; s.refresh(); return toast('Descarga cancelada'); }
        const x = list[i], f = x.file || x.photo, w = st.getWork(x.workId);
        busy.text = `${w.code || st.workTitle(w)}: ${i + 1} de ${list.length}`; busy.k = i / list.length; s.refresh();
        try {
          let b = await g.fileBlob(f), e = extOf(f.orig || f.dname) || 'jpg';
          if (!b) throw new Error('todavía no ha subido desde el otro aparato');
          if (f.kind === 'photo') e = 'jpg';
          else if (size === 'rec' && RASTER.test(e)) { b = (await reduceScan(b, f.orig || f.dname, { box: scanBox(), maxMB: scanMB() })).blob; e = 'jpg'; }
          if (inZip && zip.offset + b.size > max) await close(false);
          await zip.add(`${w.code || slug(st.workTitle(w))}_${name}.${e}`, b, new Date(f.c || Date.now()));
          inZip++;
        } catch (e) { fail.push(`${w.code || ''} ${st.workTitle(w)} (${e.message})`); }
      }
      await close(true);
      busy = null; s.refresh();
      toast(fail.length ? `Descargadas ${list.length - fail.length}. ${fail.length === 1 ? 'Falta 1' : 'Faltan ' + fail.length}: ${fail.slice(0, 3).join(', ')}` : `${plural(list.length, 'imagen descargada', 'imágenes descargadas')}${part > 2 ? ` en ${part - 1} archivos` : ''}`, { ms: fail.length ? 9000 : 3500 });
    } catch (e) { busy = null; s.refresh(); toast('No se ha podido preparar: ' + e.message, { ms: 8000 }); }
  }
}

// ── Subir archivos, cada uno a su diseño ───────────────────
// Por el código del nombre (D014_linea.svg), por un código anterior o por llamarse como una imagen que ya está.
export function matchWork(name) {
  const base = String(name).replace(/\.[^.]+$/, ''), codes = (base.toUpperCase().match(/[A-ZÑ]{1,4}\d{2,}/g) || []);
  const files = st.alive(st.S.files).filter((f) => f.workId && !f.trashed && st.getWork(f.workId) && !st.getWork(f.workId).trashed);
  const ws = st.works();
  for (const c of codes) { const w = ws.find((x) => String(x.code).toUpperCase() === c); if (w) return { workId: w.id, how: 'code' }; }
  for (const c of codes) { const ids = new Set(files.filter((f) => String(f.dname || '').toUpperCase().startsWith(c + '_')).map((f) => f.workId)); if (ids.size === 1) return { workId: [...ids][0], how: 'old' }; }
  const same = files.filter((f) => baseOf(f.orig) === baseOf(name)), ids = new Set(same.map((f) => f.workId));
  if (ids.size === 1 && baseOf(name).length > 3) return { workId: [...ids][0], how: 'name', like: same[0] };
  return { workId: '', how: '' };
}
export async function uploadPhase({ files = null } = {}) {
  let rows = [], busy = '';
  const add = async (fs) => {
    for (const f of fs) {
      if (rows.some((r) => r.f.name === f.name && r.f.size === f.size)) continue;
      const m = matchWork(f.name), e = extOf(f.name);
      rows.push({ f, ...m, ok: VECTOR.test(e) || RASTER.test(e), phase: VECTOR.test(e) ? 'vector' : m.like?.phase || phaseByName(f.name.replace(/^[A-Z]+\d+/i, '')) || '' });
    }
    s.refresh();
    // Las que no dicen su fase en el nombre se miran.
    for (const r of rows.filter((x) => x.ok && !x.phase && !/^tiff?$/.test(extOf(x.f.name)))) { r.phase = await guessPhase(r.f, ''); }
    s.refresh();
  };
  const pick = async () => { const fs = await pickFiles('.svg,.ai,.eps,.png,.jpg,.jpeg,.tif,.tiff,.webp,image/*', { multiple: true }); if (fs.length) add(fs); };
  const phSel = (value, set) => select([['', 'Elegir fase…'], ...phases()], value, { onchange: (e) => { set(e.target.value); s.refresh(); } });
  const s = openSheet('Subir archivos, cada uno a su diseño', () => {
    if (busy) return h('p', {}, busy);
    const good = rows.filter((r) => r.ok && r.workId), lost = rows.filter((r) => r.ok && !r.workId), bad = rows.filter((r) => !r.ok), ready = good.filter((r) => r.phase);
    const line = (r) => {
      const w = st.getWork(r.workId), same = w && r.phase ? imagesOf(w.id).filter((x) => x.phase === r.phase) : [], joins = !VECTOR.test(extOf(r.f.name)) && same.some((x) => x.photo && !x.file);
      return h('div', { class: 'phup' }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, w ? `${w.code || ''} · ${st.workTitle(w)}` : r.f.name),
        h('div', { class: 'row-sub' }, [w ? r.f.name : '', fmtSize(r.f.size), joins ? 'se une a la foto reducida que ya está' : same.length ? 'ya tiene, se añade otra' : '', r.how === 'old' ? 'por su código anterior' : r.how === 'name' ? 'se llama como una que ya está' : ''].filter(Boolean).join(' · ')),
        h('div', { class: 'phopts' }, phSel(r.phase, (v) => { r.phase = v; }), h('button', { class: 'btn small', onclick: () => pickWork('¿De qué diseño es?', (id) => { r.workId = id; r.how = ''; s.refresh(); }, { photos: true }) }, w ? 'Cambiar' : 'Elegir diseño'),
          h('button', { class: 'icon-btn', 'aria-label': `Quitar ${r.f.name}`, onclick: () => { rows = rows.filter((x) => x !== r); s.refresh(); } }, icon('x')))));
    };
    return [
      h('p', { class: 'muted', style: 'margin-top:0' }, 'Suelta aquí todos los archivos juntos. Cada uno va a su diseño por el código del nombre (D014_linea.svg) o por llamarse igual que una imagen que ya esté. Lo que ya hay no se toca.'),
      h('button', { class: 'btn block' + (rows.length ? '' : ' primary'), onclick: pick }, icon('plus'), rows.length ? 'Añadir más' : 'Elegir archivos'),
      rows.length > 1 ? field('Fase de todos', phSel('', (v) => { if (v) rows.forEach((r) => { r.phase = v; }); })) : null,
      lost.length ? [h('h3', {}, `No reconocidos (${lost.length})`), lost.map(line)] : null,
      good.length ? [h('h3', {}, `Listos para subir (${ready.length})`), good.map(line)] : null,
      bad.length ? h('p', { class: 'hint' }, `No son imágenes y se quedan fuera: ${bad.map((r) => r.f.name).join(', ')}`) : null,
      rows.length ? h('button', { class: 'btn block primary', style: 'position:sticky;bottom:0', disabled: !ready.length, onclick: () => run(ready) }, `Subir ${plural(ready.length, 'archivo', 'archivos')}`) : null,
    ];
  }, { cls: 'wide' });
  const panel = s.body.parentElement;
  panel.addEventListener('dragover', (e) => { e.preventDefault(); panel.classList.add('drop-on'); });
  panel.addEventListener('dragleave', (e) => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('drop-on'); });
  panel.addEventListener('drop', (e) => { e.preventDefault(); panel.classList.remove('drop-on'); if (e.dataTransfer?.files?.length) add([...e.dataTransfer.files]); });
  if (files) add(files);
  async function run(list) {
    const done = [], fail = [];
    for (const [i, r] of list.entries()) {
      busy = `Guardando ${i + 1} de ${list.length}…`; s.refresh();
      try {
        const vector = VECTOR.test(extOf(r.f.name)), type = st.getType(st.getWork(r.workId)?.type), more = { phase: r.phase, phaseBy: 'user' };
        // El original de una imagen que solo estaba reducida se une a su foto; si no había ninguna, se crea la foto.
        const twin = vector ? null : imagesOf(r.workId).find((x) => x.photo && !x.file && x.phase === r.phase);
        if (twin) more.photoId = twin.photo.id;
        else if (!vector && !/^tiff?$/.test(extOf(r.f.name))) { const [id] = await addPhotos([r.f], { workId: r.workId, phase: r.phase, ids: true }); if (id) more.photoId = id; }
        await addAttachments([r.f], { workId: r.workId, role: vector ? ((type?.fileRoles || []).includes('vector') ? 'vector' : 'archivo') : 'escaneo', more });
        done.push(r);
      } catch (e) { console.warn(e); fail.push(r); }
    }
    busy = ''; rows = rows.filter((r) => !done.includes(r));
    const vec = [...new Set(done.filter((r) => r.phase === 'vector').map((r) => r.workId))];
    nav.rerender?.();
    if (fail.length) toast(`No se han podido guardar ${fail.length}: ${fail.map((r) => r.f.name).join(', ')}`, { ms: 9000 });
    if (!rows.length) s.close(); else s.refresh();
    if (vec.length) offerColouring(vec, done.length);
    else if (done.length) toast(`${plural(done.length, 'archivo añadido a su diseño', 'archivos añadidos a sus diseños')}`, { ms: 6000 });
  }
}
function offerColouring(ids, n) {
  const without = ids.filter((id) => (st.getType(st.getWork(id).type)?.supports || []).some((x) => x.code === 'COL' && !x.hidden) && !st.variantsOf(id).some((v) => v.support === 'COL'));
  if (!without.length) return toast(`${plural(n, 'archivo añadido a su diseño', 'archivos añadidos a sus diseños')}`, { ms: 6000 });
  const s = openSheet('Archivos añadidos', () => [h('p', {}, `${plural(n, 'archivo está ya en su diseño', 'archivos están ya en sus diseños')}. ¿Crear también la lámina para colorear de ${plural(without.length, 'ese diseño', 'esos diseños')}?`),
    h('button', { class: 'btn block primary', onclick: () => { s.close(); bulkProducts({ typeId: st.getWork(without[0]).type, code: 'COL', ids: without }); } }, 'Elegir en cuáles'), h('button', { class: 'btn block', onclick: () => s.close() }, 'Ahora no')]);
}

// ── Ajustes › Fases de las imágenes ────────────────────────
export function phasesPage() {
  const S = st.S.settings;
  return [
    h('p', { class: 'muted' }, 'En qué punto está cada imagen de un diseño. Sirven para descargar de una vez todas las de una fase.'),
    h('button', { class: 'row srow', onclick: () => openMenu('phases') }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Fases'), h('div', { class: 'row-sub' }, phases().map((x) => x[1]).join(', '))), icon('chevron')),
    h('p', { class: 'hint' }, 'La app reconoce sola las de fábrica. Las que añadáis las propone cuando el nombre del archivo las lleva: «casa_boceto.png» va a «Boceto».'),
    field('Tipos de obra que las usan', chips(st.types().map((t) => [t.id, `${t.icon || ''} ${t.short || t.name}`.trim()]), phaseTypes(), (v) => st.putSettings({ phaseTypes: v }), { multi: true })),
    toggle('Guardar también el original de los dibujos', S.phaseKeep !== false, 'Las fotos se reducen al subirlas. Con esto, un lápiz, una línea o una acuarela conservan además su archivo a tamaño completo', (on) => st.putSettings({ phaseKeep: on })),
    field('Partir el ZIP cada', select([[200, '200 MB'], [500, '500 MB (recomendado)'], [1000, '1 GB'], [2000, '2 GB']], S.phaseZip || 500, { onchange: (e) => st.putSettings({ phaseZip: +e.target.value }) }), 'Al descargar una fase con muchos escaneos'),
    h('button', { class: 'btn small', onclick: openPhases }, icon('images'), 'Clasificar, descargar y subir'),
  ];
}

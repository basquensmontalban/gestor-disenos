// Fases de las imágenes de un diseño (lápiz, línea, acuarela, foto…): proponer cuál es cada una, clasificarlas de golpe,
// descargar todas las de una fase y volver a subir los archivos trabajados, cada uno a su diseño.
// La fase se guarda en cada archivo: f.phase (su id en el menú «phases») y f.phaseBy ('auto' propuesta por la app, 'user' puesta a mano).
// Una foto y el escaneo del que sale son la misma imagen y llevan la misma fase.
import * as st from './store.js';
import * as g from './google.js';
import { blobGet } from './db.js';
import { PHASES } from './types.js';
import { decodeImage, makeThumb, keepsAlpha, fmtSize } from './media.js';
import { reduceScan, MID } from './scale.js';
import { ZipWriter, readZip } from './zip.js';
import { measure } from './checks.js';
import { BG, bgOf, canAlpha, setBg, look, lookAll, lookStored, flatCopies, wears, wearName, wearByName, proposeWear, saysCut, isPreview, alphaCls } from './fondo.js';
import { thumbImg, scanFor, addPhotos, addAttachments, MIME, openPhoto, openFile, scanBox, scanMB, MID_MB } from './files.js';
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
    out.push({ id: p.id, workId, photo: p, file: s || null, show: p, phase: p.phase || s?.phase || '', by: p.phase ? p.phaseBy : s?.phaseBy, bg: 'con', wear: '' });
  }
  for (const f of st.attachmentsOf(workId)) {
    const e = extOf(f.orig || f.dname);
    if (used.has(f.id) || !(RASTER.test(e) || VECTOR.test(e)) || (!f.phase && (type?.printRoles || []).concat('mockup').includes(f.role))) continue;
    out.push({ id: f.id, workId, photo: null, file: f, show: f, phase: f.phase || '', by: f.phaseBy, bg: bgOf(f), wear: f.wear || '' });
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
// Fases de dibujo en las que tiene sentido quitar el fondo: las tres de fábrica y las vuestras que ya tengan alguna sin él.
export const cutPhases = (all = allImages()) => phases().filter(([id]) => ['lapiz', 'linea', 'acuarela'].includes(id) || (!['fachada', 'lugar', 'vector'].includes(id) && all.some((x) => x.phase === id && x.bg === 'sin')));
// Le falta la versión sin fondo en esa fase: tiene el dibujo, pero ninguno sin fondo.
export function lacksCut(workId, phase) { const l = imagesOf(workId).filter((x) => x.phase === phase); return l.length > 0 && !l.some((x) => x.bg === 'sin'); }
export const openImage = (x, o) => (x.photo ? openPhoto(x.photo.id, o) : openFile(x.file.id, o));

// ── Qué fase parece ────────────────────────────────────────
// Por el nombre del archivo («casa_linea.png»): vale para cualquier fase, también las vuestras.
export function phaseByName(name) {
  const words = st.norm(name).split(/[^a-z0-9]+/).filter(Boolean), stem = (x) => x.replace(/(es|s)$/, '');
  const has = words.map(stem);
  const hit = phases().map(([id, label]) => ({ id, w: st.norm(label).split(/[^a-z0-9]+/).filter((x) => x.length > 2).map(stem) })).filter((x) => x.w.length && x.w.every((y) => has.includes(y))).sort((a, b) => b.w.length - a.w.length)[0];
  if (hit) return hit.id;
  // Otras maneras de llamar a la línea.
  return phases().some((x) => x[0] === 'linea') && (words.some((x) => /^(delinead[oa]r?|entintad[oa])$/.test(x)) || /relleno blanco/.test(words.join(' '))) ? 'linea' : '';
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
  let closed = false;
  const s = openSheet('Imágenes por fase', () => {
    const all = allImages(), ws = st.works().filter(usesPhases), un = all.filter((x) => !x.phase).length, auto = all.filter((x) => x.phase && x.by === 'auto').length;
    const row = ([id, label]) => {
      const l = all.filter((x) => x.phase === id), n = new Set(l.map((x) => x.workId)).size;
      return h('button', { class: 'row', disabled: !l.length, onclick: () => downloadPhase(id) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, label), h('div', { class: 'row-sub' }, l.length ? [`${plural(l.length, 'imagen', 'imágenes')} en ${plural(n, 'diseño', 'diseños')}`, cuts(l) ? `${cuts(l)} sin fondo` : ''].filter(Boolean).join(' · ') : 'ninguna todavía')), l.length ? icon('download') : null);
    };
    const cutN = all.filter((x) => x.bg === 'sin'), none = [...wears(true).map(([id, l]) => [id, l]), ['', 'Sin decidir']].map(([id, l]) => [l, cutN.filter((x) => x.wear === id).length]).filter((x) => x[1]);
    return [
      flatNote(() => s.refresh()),
      h('button', { class: 'btn block primary', onclick: () => classify() }, icon('grid'), un ? `Clasificar ${plural(un, 'imagen', 'imágenes')}` : auto ? `Repasar ${plural(auto, 'propuesta', 'propuestas')}` : 'Ver y cambiar las fases'),
      h('button', { class: 'btn block', onclick: () => uploadPhase() }, icon('cloud'), 'Subir archivos, cada uno a su diseño'),
      h('h3', {}, 'Descargar todas las de una fase'),
      h('div', { class: 'list' }, phases().map(row),
        h('button', { class: 'row', disabled: !cutN.length, onclick: () => downloadPhase(null) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Sin fondo, de cualquier fase'), h('div', { class: 'row-sub' }, cutN.length ? none.map(([l, n]) => `${l.toLowerCase()}: ${n}`).join(' · ') : 'ninguna todavía')), cutN.length ? icon('download') : null)),
      h('h3', {}, 'Sin versión sin fondo'),
      h('div', { class: 'list' }, cutPhases(all).map(([id, label]) => { const own = ws.filter((w) => lacksCut(w.id, id)), n = own.filter((w) => !st.isPersonal(w)).length, p = own.length - n;
        return h('button', { class: 'row', disabled: !own.length, onclick: () => downloadPhase(id, { lack: true }) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, label), h('div', { class: 'row-sub' }, own.length ? `le falta a ${plural(n, 'diseño', 'diseños')}${p ? ` y a ${plural(p, 'personal', 'personales')}` : ''}` : 'no le falta a ninguno')), own.length ? icon('download') : null); })),
      h('p', { class: 'hint' }, `Cuentan ${plural(ws.length, 'diseño', 'diseños')} de ${phaseTypes().map((t) => st.getType(t)?.name.toLowerCase()).filter(Boolean).join(', ')}. `, h('button', { class: 'linkbtn', style: 'padding:0', onclick: () => openMenu('phases') }, 'Cambiar o añadir fases')),
    ];
  }, { live: true, onClose: () => { closed = true; nav.rerender?.(); } });
  lookStored(() => closed).then((n) => { if (n && !closed) s.refresh(); });
}
// Un toque para quitar las copias con fondo blanco que dejó la versión anterior. Van a la papelera: se pueden recuperar.
function flatNote(done) {
  const l = flatCopies();
  return l.length ? h('div', { class: 'note-box' }, `${l.length === 1 ? 'Un dibujo sin fondo se subió' : `${l.length} dibujos sin fondo se subieron`} con una versión anterior y ${l.length === 1 ? 'dejó además una foto' : 'dejaron además fotos'} con el fondo blanco. ${l.length === 1 ? 'El dibujo está bien y la foto sobra' : 'Los dibujos están bien y esas fotos sobran'}. `,
    h('button', { class: 'linkbtn', style: 'padding:0', onclick: () => { l.forEach((f) => st.trashFile(f.id)); done(); nav.rerender?.(); toast(`${plural(l.length, 'foto quitada', 'fotos quitadas')}`, { action: 'Deshacer', onAction: () => { l.forEach((f) => st.restoreFile(f.id)); done(); nav.rerender?.(); } }); } }, l.length === 1 ? 'Quitar esa foto' : `Quitar esas ${l.length} fotos`)) : null;
}
const cuts = (l) => l.filter((x) => x.bg === 'sin').length;

// ── Clasificar varias a la vez ─────────────────────────────
export function classify({ workId = null } = {}) {
  let tab = null, bgF = '', closed = false, busy = '', last = null;
  const on = new Set(), list = () => (workId ? imagesOf(workId) : allImages());
  const bar = h('div', { class: 'phbar' });
  const prog = h('p', { class: 'muted', style: 'margin:0 0 8px' });
  const move = (ids, phase) => {
    const xs = list().filter((x) => ids.includes(x.id)), old = xs.map((x) => [x.id, x.phase, x.by]);
    xs.forEach((x) => setPhase(x, phase));
    on.clear(); s.refresh();
    toast(`${plural(xs.length, 'imagen', 'imágenes')} en «${phase ? phaseName(phase) : 'Sin fase'}»`, { action: 'Deshacer', onAction: () => { const now = list(); old.forEach(([id, p, by]) => { const x = now.find((y) => y.id === id); if (x) setPhase(x, p, by); }); s.refresh(); } });
  };
  // El fondo y las prendas, solo en las que pueden no tenerlo: un JPG siempre lo tiene.
  const change = (patch, text) => {
    const xs = list().filter((x) => on.has(x.id) && canAlpha(x.file) && (!('wear' in patch) || x.bg === 'sin')), old = xs.map(({ file: f }) => [f.id, { bg: f.bg || '', bgBy: f.bgBy || '', wear: f.wear || '', wearBy: f.wearBy || '' }]);
    if (!xs.length) return toast('Son fotos en JPG: siempre tienen fondo');
    const skip = on.size - xs.length;
    xs.forEach((x) => ('bg' in patch ? setBg(x.file, patch.bg) : st.updateFile(x.file.id, { ...patch, wearBy: 'user' })));
    on.clear(); s.refresh();
    toast(`${plural(xs.length, 'imagen', 'imágenes')}: ${text.toLowerCase()}${skip ? `. ${plural(skip, 'foto se queda', 'fotos se quedan')} igual` : ''}`, { action: 'Deshacer', onAction: () => { old.forEach(([id, p]) => st.updateFile(id, p)); s.refresh(); } });
  };
  const moreBar = () => {
    const xs = list().filter((x) => on.has(x.id) && canAlpha(x.file));
    return xs.length ? [h('div', { class: 'lbl', style: 'margin-top:8px' }, 'Fondo'), h('div', { class: 'chipset' }, BG.map(([id, l]) => h('button', { class: 'chip', onclick: () => change({ bg: id }, l) }, l)), xs.some((x) => x.bg === 'sin') ? wears().map(([id, l]) => h('button', { class: 'chip', onclick: () => change({ wear: id }, l) }, l)) : null)] : null;
  };
  const paintBar = () => setKids(bar, on.size ? [h('div', { class: 'lbl' }, `${plural(on.size, 'elegida', 'elegidas')}: pasar a`), h('div', { class: 'chipset' }, phases().filter((x) => x[0] !== tab).map(([id, l]) => h('button', { class: 'chip', onclick: () => move([...on], id) }, l)),
    h('button', { class: 'chip', onclick: () => move([...on], '') }, 'Ninguna'), h('button', { class: 'linkbtn', onclick: () => { on.clear(); s.refresh(); } }, 'Quitar la selección')), moreBar()] : null);
  const s = openSheet(workId ? `Fases de ${st.workTitle(st.getWork(workId))}` : 'Clasificar imágenes', () => {
    const every = list(), nCut = cuts(every);
    if (!nCut) bgF = '';
    const all = every.filter((x) => !bgF || (x.bg || 'con') === bgF), count = (id) => all.filter((x) => x.phase === id).length;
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
      box.append(h('button', { class: 'pth' + alphaCls(x.show), 'aria-label': `Elegir ${st.getWork(x.workId).code}`, onclick: flip }, h('span', { class: 'ph' }, icon('image')), /^image\//.test(x.show.mime || '') && (!/tiff/.test(x.show.mime) || g.thumbCached(x.show.id)) ? thumbImg(x.show) : null, x.bg === 'sin' ? h('span', { class: 'phase' }, x.wear ? wearName(x.wear) : 'Sin fondo') : null, h('span', { class: 'tick' }, icon('check'))),
        h('button', { class: 'phname', title: 'Verla grande', onclick: () => openImage(x, { onChange: () => s.refresh() }) }, st.getWork(x.workId).code || st.workTitle(st.getWork(x.workId))));
      return box;
    };
    const grid = h('div', { class: 'pgrid phgrid' }, here.map(cell));
    prog.textContent = busy;
    return [
      h('div', { class: 'chipset', style: 'margin-bottom:10px' }, tabs.map(([id, l]) => h('button', { class: 'chip' + (tab === id ? ' on' : ''), onclick: () => { tab = id; on.clear(); s.refresh(); } }, l, h('small', {}, String(count(id)))))),
      nCut ? h('div', { class: 'seg', style: 'margin-bottom:10px' }, [['', 'Todas'], ...BG].map(([id, l]) => h('button', { class: bgF === id ? 'on' : '', 'aria-pressed': String(bgF === id), onclick: () => { bgF = id; on.clear(); s.refresh(); } }, l))) : null,
      prog,
      here.length ? [h('p', { class: 'hint', style: 'margin-top:0' }, tab ? 'Toca las que no sean de aquí y elige su fase. Al tocar el código se ve grande.' : 'Toca varias y elige su fase.'),
        h('div', { class: 'btn-row' }, h('button', { class: 'btn small', onclick: () => { if (on.size === here.length) on.clear(); else here.forEach((x) => on.add(x.id)); s.refresh(); } }, on.size === here.length ? 'Quitar todas' : 'Elegir todas'),
          auto.length ? h('button', { class: 'btn small', onclick: () => { auto.forEach((x) => setPhase(x, x.phase)); s.refresh(); toast(`${plural(auto.length, 'propuesta dada por buena', 'propuestas dadas por buenas')}`); } }, icon('check'), `Están bien (${auto.length})`) : null),
        grid] : h('p', { class: 'muted' }, all.length ? 'Ninguna en esta fase.' : 'Todavía no hay imágenes.'),
      bar,
    ];
  }, { cls: 'wide', onClose: () => { closed = true; nav.rerender?.(); } });
  lookAll(list().map((x) => x.file).filter(Boolean), () => closed).then((n) => { if (n && !closed && !on.size) s.refresh(); });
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
// lack: solo los diseños a los que les falta la versión sin fondo en esa fase. ids: solo esos diseños (los que se ven en Diseños).
export function downloadPhase(phase, { lack = false, ids = null } = {}) {
  // Sin fase: todas las que no tienen fondo.
  const title = phase === null ? 'Sin fondo' : phaseName(phase);
  let size = lack ? 'mid' : 'real', which = 'normal', busy = null, bg = phase === null ? 'sin' : lack ? 'con' : '', wear = '';
  const off = new Set();
  let pickOpen = false;
  const plainName = (w) => [w.code, slug(st.workTitle(w)), slug(title)].filter(Boolean).join('_');
  const fits = (x) => (phase === null || x.phase === phase) && (!bg || (x.bg || 'con') === bg) && (bg !== 'sin' || !wear || x.wear === wear || (x.wear === 'todas' && wear !== '-') || (wear === '-' && !x.wear));
  const small = (x) => !x.file && Math.max(x.photo.w || 0, x.photo.h || 0) < 2400;
  const s = openSheet(lack ? `${title} sin versión sin fondo` : `Descargar: ${title}`, () => {
    const vec = new Set(allImages().filter((x) => x.phase === 'vector').map((x) => x.workId));
    const pool = st.works().filter((w) => usesPhases(w) && (!ids || ids.includes(w.id)) && (!lack || lacksCut(w.id, phase)));
    const ws = pool.filter((w) => ids || (which === 'all' || !st.isPersonal(w)) && (which !== 'novec' || !vec.has(w.id)) && (which !== 'shop' || w.sell === 'si')), pers = ids ? 0 : pool.filter((w) => st.isPersonal(w) && !ws.includes(w)).length;
    const got = ws.map((w) => ({ w, l: imagesOf(w.id).filter(fits) })), some = allImages().some((x) => x.bg === 'sin' && (phase === null || x.phase === phase));
    const whole = got.flatMap((x) => x.l), list = whole.filter((x) => !off.has(x.id)), missing = got.filter((x) => !x.l.length).map((x) => x.w), low = list.filter(small), auto = list.filter((x) => x.by === 'auto');
    const bytes = st.sumBy(list, (x) => (x.file || x.photo).size || 0);
    if (busy) return [h('p', {}, h('b', {}, busy.text)), h('div', { class: 'progressbar' }, h('i', { style: `width:${Math.round(busy.k * 100)}%` })), h('p', { class: 'muted' }, 'No cierres la app hasta que termine.'), h('button', { class: 'btn block', onclick: () => { busy.stop = true; } }, 'Cancelar')];
    const grid = () => h('details', { class: 'hint', style: 'margin:8px 0', open: pickOpen, ontoggle: (e) => { pickOpen = e.target.open; } }, h('summary', {}, off.size ? `Elegir cuáles (${list.length} de ${whole.length})` : 'Elegir cuáles'),
      h('div', { class: 'btn-row', style: 'margin:8px 0' }, h('button', { class: 'btn small', onclick: () => { if (off.size) off.clear(); else whole.forEach((x) => off.add(x.id)); s.refresh(); } }, off.size ? 'Elegir todas' : 'Quitar todas')),
      h('div', { class: 'pgrid phgrid' }, whole.map((x) => { const w = st.getWork(x.workId), on = !off.has(x.id); return h('div', { class: 'phc' + (on ? ' on' : '') }, h('button', { class: 'pth', 'aria-pressed': String(on), 'aria-label': `${w.code || ''} ${st.workTitle(w)}`, onclick: () => { if (on) off.add(x.id); else off.delete(x.id); s.refresh(); } }, h('span', { class: 'ph' }, icon('image')), !/tiff/.test(x.show.mime || '') || g.thumbCached(x.show.id) ? thumbImg(x.show) : null, h('span', { class: 'tick' }, icon('check'))), h('div', { class: 'phname', style: 'text-align:center' }, w.code || st.workTitle(w))); })));
    return [
      lack ? h('p', { class: 'muted', style: 'margin-top:0' }, `Diseños que tienen «${title}», pero todavía no en versión sin fondo.${ids ? ' Solo los que estabas viendo en Diseños.' : ''}`) : null,
      ids ? null : field('Qué diseños', select([['normal', 'Todos menos los personales'], ['shop', 'Solo los de «Para la tienda»'], ...(phase === 'vector' ? [] : [['novec', `Los que no tienen «${phaseName('vector')}»`]]), ['all', 'Todos, también los personales']], which, { onchange: (e) => { which = e.target.value; s.refresh(); } }), lack && pers ? `${plural(pers, 'personal también la necesita y no está incluido', 'personales también la necesitan y no están incluidos')}` : null),
      some && phase !== null && !lack ? field('Fondo', chips([['', 'Todas'], ...BG], bg, (v) => { bg = v; s.refresh(); }, { allowNone: false })) : null,
      some && bg === 'sin' ? field('Para qué prendas', select([['', 'Todas'], ...wears(), ['-', 'Sin decidir']], wear, { onchange: (e) => { wear = e.target.value; s.refresh(); } }), wear && wear !== '-' && wear !== 'todas' ? `Entran también las de «${wearName('todas')}»` : null) : null,
      phase === 'vector' || bg === 'sin' ? null : field('Tamaño', chips([['real', 'Real'], ['mid', `${MID} ppp (JPG)`], ['rec', 'Recomendado (JPG a 300 ppp)']], size, (v) => { size = v; s.refresh(); }, { allowNone: false }), lack ? `A ${MID} ppp basta para quitar el fondo y pesa mucho menos` : some ? 'Las que no tienen fondo bajan siempre enteras, en su formato: un JPG se lo pondría' : 'Para vectorizar, mejor el real'),
      h('p', {}, h('b', {}, plural(list.length, 'imagen', 'imágenes')), ` de ${plural(got.length - missing.length, 'diseño', 'diseños')}${size === 'real' || bg === 'sin' ? `, unos ${fmtSize(bytes)}` : ` (${fmtSize(bytes)} en tamaño real)`}. Cada archivo lleva el código de su diseño: ${lack && ws[0] ? plainName(ws[0]) : `${ws[0]?.code || 'D014'}_${slug(title)}`}.`),
      lack && whole.length ? grid() : null,
      low.length ? h('div', { class: 'note-box' }, `${low.length === list.length ? 'De todas' : 'De ' + low.length} solo está la foto reducida (hasta ${Math.max(...low.map((x) => Math.max(x.photo.w || 0, x.photo.h || 0))).toLocaleString('es-ES')} px), no el original. Para un A3 conviene volver a subir los originales en «Subir archivos».`) : null,
      auto.length ? h('p', { class: 'hint' }, `${plural(auto.length, 'lleva la fase propuesta por la app y está', 'llevan la fase propuesta por la app y están')} sin repasar.`) : null,
      missing.length && !lack ? h('details', { class: 'hint', style: 'margin:8px 0' }, h('summary', {}, `${plural(missing.length, 'diseño no tiene', 'diseños no tienen')} ${phase === null ? 'ninguna sin fondo' : 'esta fase'}`), h('p', {}, missing.map((w) => `${w.code || ''} ${st.workTitle(w)}`.trim()).join(', '))) : null,
      h('button', { class: 'btn block primary', disabled: !list.length, onclick: () => run(list, lack ? [] : missing) }, icon('download'), 'Descargar en ZIP'),
      // En el ordenador (Chrome y Edge) se pueden dejar directamente en una carpeta, sin ZIP.
      window.showDirectoryPicker ? [h('button', { class: 'btn block', disabled: !list.length, onclick: async () => { let dir; try { dir = await window.showDirectoryPicker({ mode: 'readwrite', id: 'dibujos' }); } catch (e) { if (e.name !== 'AbortError') toast('No se puede escribir en esa carpeta: ' + e.message, { ms: 7000 }); return; } run(list, [], dir); } }, icon('box'), 'Guardar en una carpeta'),
        h('p', { class: 'hint' }, 'Sin ZIP. Si se corta, elige la misma carpeta y sigue por donde iba.')] : null,
    ];
  });
  async function run(list, missing, dir = null) {
    const max = (+st.S.settings.phaseZip || 500) * 1048576, name = slug(title), fail = [];
    let zip = new ZipWriter(), part = 1, inZip = 0, had = 0;
    const used = new Map();
    busy = { text: 'Preparando…', k: 0, stop: false }; s.refresh();
    const close = async (end) => {
      if (!inZip) return;
      if (end) { const notes = [missing.length ? `Diseños que no tienen «${title}»:\r\n` + missing.map((w) => `${w.code || ''} ${st.workTitle(w)}`).join('\r\n') : '', fail.length ? 'No se han podido bajar:\r\n' + fail.join('\r\n') : ''].filter(Boolean).join('\r\n\r\n'); if (notes) await zip.add('LEEME.txt', '\uFEFF' + notes); }
      download(`${name}-${st.ymd()}${part > 1 || !end ? '-parte-' + part : ''}.zip`, await zip.finish());
      zip = new ZipWriter(); part++; inZip = 0;
    };
    try {
      for (let i = 0; i < list.length; i++) {
        if (busy.stop) { busy = null; s.refresh(); return toast('Descarga cancelada'); }
        const x = list[i], f = x.file || x.photo, w = st.getWork(x.workId);
        busy.text = `${w.code || st.workTitle(w)}: ${i + 1} de ${list.length}`; busy.k = i / list.length; s.refresh();
        try {
          let e = extOf(f.orig || f.dname) || 'jpg';
          const what = x.bg === 'sin' ? [x.phase && slug(phaseName(x.phase)), 'sin-fondo', x.wear && slug(wearName(x.wear))].filter(Boolean).join('_') : name;
          const stem = lack ? plainName(w) : `${w.code || slug(st.workTitle(w))}_${what}`, nth = (used.get(stem) || 0) + 1, base = nth > 1 ? `${stem}_v${String(nth).padStart(2, '0')}` : stem;
          used.set(stem, nth);
          if (dir) {
            const end = f.kind === 'photo' || (size !== 'real' && x.bg !== 'sin' && RASTER.test(e)) ? 'jpg' : e;
            if (await dir.getFileHandle(`${base}.${end}`).then((h2) => h2.getFile()).then((q) => q.size > 0, () => false)) { had++; continue; }
          }
          let b = await g.fileBlob(f);
          if (!b) throw new Error('todavía no ha subido desde el otro aparato');
          if (f.kind === 'photo') e = 'jpg';
          else if (size !== 'real' && x.bg !== 'sin' && RASTER.test(e)) { b = (await reduceScan(b, f.orig || f.dname, size === 'mid' ? { ppp: MID, src: f.meas?.ppp || null, maxMB: MID_MB } : { box: scanBox(), maxMB: scanMB() })).blob; e = 'jpg'; }
          if (dir) { const out = await (await dir.getFileHandle(`${base}.${e}`, { create: true })).createWritable(); await out.write(b); await out.close(); continue; }
          if (inZip && zip.offset + b.size > max) await close(false);
          await zip.add(`${base}.${e}`, b, new Date(f.c || Date.now()));
          inZip++;
        } catch (e) { fail.push(`${w.code || ''} ${st.workTitle(w)} (${e.message})`); }
      }
      await close(true);
      busy = null; s.refresh();
      toast(fail.length ? `Descargadas ${list.length - fail.length}. ${fail.length === 1 ? 'Falta 1' : 'Faltan ' + fail.length}: ${fail.slice(0, 3).join(', ')}` : `${plural(list.length - had, 'imagen descargada', 'imágenes descargadas')}${part > 2 ? ` en ${part - 1} archivos` : ''}${had ? `. ${plural(had, 'ya estaba', 'ya estaban')} en la carpeta` : ''}`, { ms: fail.length ? 9000 : 3500 });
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
  for (const c of codes) { const ids = new Set(files.filter((f) => [f.dname, f.orig].some((x) => String(x || '').toUpperCase().startsWith(c + '_'))).map((f) => f.workId)); if (ids.size === 1) return { workId: [...ids][0], how: 'old' }; }
  // Por el nombre del diseño («casitas-de-porto_linea.png»): el más largo que encaje, si solo hay uno.
  const n = `-${slug(base)}-`, hit = ws.map((w) => [w.id, slug(st.workTitle(w))]).filter(([, t]) => t.length > 5 && n.includes(`-${t}-`)).sort((a, b) => b[1].length - a[1].length);
  if (hit.length && hit[1]?.[1] !== hit[0][1]) return { workId: hit[0][0], how: 'title' };
  const same = files.filter((f) => baseOf(f.orig) === baseOf(name)), ids = new Set(same.map((f) => f.workId));
  if (ids.size === 1 && baseOf(name).length > 3) return { workId: [...ids][0], how: 'name', like: same[0] };
  return { workId: '', how: '' };
}
// El nombre del diseño que dice un archivo: de «SIN-CODIGO_farmacia-nadal_acuarela_sin-fondo_v01.png», «Farmacia nadal».
export function titleFrom(name) {
  const known = new Set(phases(true).map((x) => slug(x[1]))), parts = String(name).replace(/\.[^.]+$/, '').split('_').filter((p) => p && !/^(sin-codigo|[a-zñ]{1,4}\d{2,}|v\d+|sin-fondo|delineador|\d+|linea-.*|relleno-.*|escaneo.*|img|dsc|foto|scan)$/i.test(p) && !known.has(slug(p)));
  const t = (parts[0] || '').replace(/[-\s]+/g, ' ').trim();
  return /[a-zñ]{3}/i.test(t) && !/^(img|dsc|scan|image|foto|captura|whatsapp)\b/i.test(t) ? t[0].toUpperCase() + t.slice(1) : '';
}
// Lo bastante claro para guardarla sin preguntar. «IMG_0012» se repite en cualquier cámara: no vale por sí solo.
export const sure = (m, name) => !!m.workId && (m.how !== 'name' || !/^(img|dsc|dscn|pxl|image|imagen|foto|photo|scan|escaneo|captura|whatsapp)?[\s_-]*[\d\s_().-]*$/i.test(baseOf(name)));
export const isImage = (name) => RASTER.test(extOf(name)) || VECTOR.test(extOf(name));
export async function uploadPhase({ files = null } = {}) {
  const auto = st.S.settings.phaseAuto !== false, sent = [];
  const needs = (r) => usesPhases(st.getWork(r.workId));
  const isReady = (r) => !!r.workId && (!!r.phase || !needs(r));
  let dupOpen = null, rows = [], busy = '', looking = '', over = false, queue = Promise.resolve();
  // Si ya está en su diseño (mismo nombre y mismo peso), no se sube otra vez.
  const twinOf = (r) => (r.workId ? st.attachmentsOf(r.workId).find((f) => f.size === r.f.size && baseOf(f.orig) === baseOf(r.f.name)) : null);
  const isThere = (r) => !!twinOf(r);
  const expand = async (fs) => {
    const out = [];
    for (const f of fs) {
      if (extOf(f.name) !== 'zip') { out.push(f); continue; }
      try { out.push(...await readZip(f, MIME)); } catch (e) { toast(`No se puede abrir «${f.name}»: ${e.message}`, { ms: 9000 }); }
    }
    return out;
  };
  // Mira un archivo una sola vez: fondo, fase, para qué prendas, medidas y miniatura (así al guardarlo no se abre de nuevo).
  const inspect = async (r) => {
    const e = extOf(r.f.name), src = e === 'svg' ? null : await decodeImage(r.f);
    const thumb = await makeThumb(src ? null : r.f, { alpha: keepsAlpha(r.f.type, r.f.name), src });
    const seen = await look(src || thumb);
    if (!r.bgUser) r.bg = seen.bg;
    if (src && seen.bg === 'sin') r.pre = { thumb, meas: (await measure(r.f, r.f.name, { src })).meas };
    src?.close?.();
    r.tone = seen.tone;
    if (r.bg === 'sin' && !r.wear) { r.wear = proposeWear(r.f.name, seen.tone, r.pre?.meas.semi); r.wearAuto = !!r.wear; }
    if (!r.phase && seen.bg === 'sin' && phases().some((x) => x[0] === seen.draw)) r.phase = seen.draw;
    if (!r.phase && thumb) r.phase = await guessPhase(thumb, '');
  };
  const add = async (fs) => {
    looking = looking || 'Abriendo los archivos…'; s.refresh();
    await lookStored();
    const fresh = [];
    for (const f of await expand(fs)) {
      if (rows.some((r) => r.f.name === f.name && r.f.size === f.size)) continue;
      const m = matchWork(f.name), e = extOf(f.name), vector = VECTOR.test(e), says = saysCut(f.name);
      const r = { f, ...m, ok: (vector || RASTER.test(e)) && !isPreview(f.name), why: isPreview(f.name) ? 'vista' : '', says, bg: says ? 'sin' : vector ? '' : 'con', wear: says ? wearByName(f.name) : '', phase: vector ? 'vector' : m.like?.phase || phaseByName(f.name.replace(/^[A-Z]+\d+/i, '')) || '' };
      r.named = !!r.phase;
      rows.push(r); fresh.push(r);
    }
    const todo = fresh.filter((r) => r.ok && !isThere(r) && !/^(tiff?|ai|eps)$/.test(extOf(r.f.name)));
    let n = 0;
    for (const r of todo) {
      looking = todo.length > 1 ? `Mirando los archivos: ${++n} de ${todo.length}` : 'Mirando el archivo…'; s.refresh();
      // Un JPG siempre tiene fondo: solo se mira si falta su fase.
      await seeOnce(r);
    }
    looking = ''; s.refresh();
    // Las que están claras van solas a su diseño; solo se pregunta por las demás.
    const go = auto ? fresh.filter((r) => rows.includes(r) && r.ok && !isThere(r) && isReady(r) && sure(r, r.f.name) && !(r.says && r.bg === 'con')) : [];
    if (go.length) await run(go);
  };
  const seeOnce = async (r) => { try { if (/^jpe?g$/.test(extOf(r.f.name))) { r.bg = 'con'; if (!r.phase) r.phase = await guessPhase(r.f, ''); } else if (!/^(tiff?|ai|eps)$/.test(extOf(r.f.name))) await inspect(r); } catch (e) { console.warn('mirar', e); } };
  // Los repetidos no se suben, salvo los que se marquen uno a uno.
  const again = async (l) => {
    for (const [i, r] of l.entries()) { looking = `Mirando los archivos: ${i + 1} de ${l.length}`; s.refresh(); await seeOnce(r); r.again = true; r.mark = false; }
    looking = ''; s.refresh();
    const go = l.filter(isReady);
    if (go.length) await run(go);
  };
  const dupBlock = (dup) => {
    const mk = dup.filter((r) => r.mark);
    return h('details', { class: 'sec phdup', open: dupOpen ?? dup.length <= 8, ontoggle: (e) => { dupOpen = e.target.open; } },
      h('summary', {}, icon('chevron'), h('span', {}, `Ya estaban subidos (${dup.length})`), h('span', { class: 'hint', style: 'margin:0 0 0 auto;font-weight:400' }, mk.length ? plural(mk.length, 'marcado', 'marcados') : 'no se repiten')),
      h('div', { class: 'in' }, h('p', { class: 'hint', style: 'margin-top:0' }, 'Están en su diseño con el mismo nombre y el mismo peso, así que no se han vuelto a subir. No hace falta que hagas nada. Si quieres otra copia de alguno, márcalo.'),
        dup.map((r) => { const f = twinOf(r), w = st.getWork(r.workId); return h('div', { class: 'phup phdone' }, h('button', { class: 'pth' + alphaCls(f), 'aria-label': `Ver ${f.orig}`, onclick: () => openFile(f.id, { onChange: () => s.refresh() }) }, h('span', { class: 'ph' }, icon('image')), /^image\//.test(f.mime || '') ? thumbImg(f) : null),
          h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${w.code || ''} · ${st.workTitle(w)}`), h('div', { class: 'row-sub' }, r.f.name),
            h('div', { class: 'seg', style: 'margin-top:8px' }, [[false, 'No subir'], [true, 'Subir otra copia']].map(([v, l]) => h('button', { class: !!r.mark === v ? 'on' : '', 'aria-pressed': String(!!r.mark === v), onclick: () => { r.mark = v; s.refresh(); } }, l))))); }),
        h('div', { class: 'btn-row' }, mk.length ? h('button', { class: 'btn small primary', disabled: !!looking, onclick: () => again(mk) }, `Subir ${plural(mk.length, 'copia marcada', 'copias marcadas')}`) : null,
          dup.length > 1 ? h('button', { class: 'btn small', onclick: () => { const v = mk.length < dup.length; dup.forEach((r) => { r.mark = v; }); s.refresh(); } }, mk.length < dup.length ? 'Marcar todos' : 'No subir ninguno') : null)));
  };
  const feed = (fs) => { queue = queue.then(() => add(fs)).catch((e) => { looking = ''; toast('No se han podido mirar: ' + e.message, { ms: 7000 }); s.refresh(); }); };
  const pick = async () => { const fs = await pickFiles('.svg,.ai,.eps,.png,.jpg,.jpeg,.tif,.tiff,.webp,.zip,image/*', { multiple: true }); if (fs.length) feed(fs); };
  const sel = (first, list, value, set, label) => select([['', first], ...list], value, { 'aria-label': label, onchange: (e) => { set(e.target.value); s.refresh(); } });
  const phSel = (value, set) => sel('Elegir fase…', phases(), value, set, 'Fase');
  const putBg = (r, v) => { if (/^jpe?g$/.test(extOf(r.f.name))) return; r.bg = v; r.bgUser = true; if (v !== 'sin') r.wear = ''; else if (!r.wear) { r.wear = proposeWear(r.f.name, r.tone, r.pre?.meas.semi); r.wearAuto = !!r.wear; } };
  const putWear = (r, v) => { if (r.bg === 'sin') { r.wear = v; r.wearAuto = false; } };
  // Lo ya guardado, por si algo no es lo que parecía: se corrige aquí mismo.
  const doneBlock = () => {
    const l = sent.map((x) => ({ ...x, f: st.getFile(x.ids[x.ids.length - 1]) })).filter((x) => x.f && !x.f.trashed), ws = new Set(l.map((x) => x.f.workId));
    if (!l.length) return null;
    const all = (x, patch) => { x.ids.forEach((id) => st.updateFile(id, patch)); s.refresh(); };
    return [h('h3', { style: 'margin-top:0' }, `${plural(l.length, 'archivo nuevo guardado', 'archivos nuevos guardados')} en ${ws.size === 1 ? 'su diseño' : plural(ws.size, 'diseño', 'diseños')}`),
      l.map((x) => { const w = st.getWork(x.f.workId), cut = bgOf(x.f) === 'sin'; return h('div', { class: 'phup phdone' }, h('button', { class: 'pth' + alphaCls(x.f), 'aria-label': `Ver ${x.f.orig}`, onclick: () => (x.f.kind === 'photo' ? openPhoto : openFile)(x.f.id, { onChange: () => s.refresh() }) }, h('span', { class: 'ph' }, icon('image')), thumbImg(x.f)),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${w.code || ''} · ${st.workTitle(w)}`), h('div', { class: 'row-sub' }, [x.f.orig, canAlpha(x.f) ? (cut ? 'sin fondo' : 'con fondo') : ''].filter(Boolean).join(' · ')),
          h('div', { class: 'phopts' }, usesPhases(w) ? phSel(x.f.phase || '', (v) => all(x, { phase: v, phaseBy: 'user' })) : null, cut ? sel('¿Para qué prendas?', wears(), x.f.wear || '', (v) => all(x, { wear: v, wearBy: 'user' }), 'Para qué prendas') : null,
            h('button', { class: 'btn small', onclick: () => pickWork('¿De qué diseño es?', (id) => all(x, { workId: id }), { photos: true }) }, 'Cambiar diseño')))); }),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn small', onclick: () => { const n = l.length; l.forEach((x) => x.ids.forEach((id) => st.trashFile(id))); sent.length = 0; s.refresh(); nav.rerender?.(); toast(`${plural(n, 'archivo quitado', 'archivos quitados')}`, { action: 'Rehacer', onAction: () => { l.forEach((x) => { x.ids.forEach((id) => st.restoreFile(id)); sent.push({ ids: x.ids }); }); s.refresh(); nav.rerender?.(); } }); } }, 'Deshacer'), rows.some((r) => r.ok && !(isThere(r) && !r.again)) ? null : h('button', { class: 'btn small primary', onclick: () => s.close() }, icon('check'), 'Listo'))];
  };
  const s = openSheet('Subir archivos, cada uno a su diseño', () => {
    if (busy) return h('p', {}, busy);
    const fine = rows.filter((r) => r.ok), dup = fine.filter((r) => isThere(r) && !r.again), use = fine.filter((r) => !dup.includes(r));
    const good = use.filter((r) => r.workId), lost = use.filter((r) => !r.workId), bad = rows.filter((r) => !r.ok && !r.why), views = rows.filter((r) => r.why), ready = good.filter(isReady), cut = use.filter((r) => r.bg === 'sin');
    const line = (r) => {
      const e = extOf(r.f.name), w = st.getWork(r.workId), isCut = r.bg === 'sin', same = w && r.phase ? imagesOf(w.id).filter((x) => x.phase === r.phase && (x.bg === 'sin') === isCut) : [], joins = !isCut && !VECTOR.test(e) && same.some((x) => x.photo && !x.file);
      return h('div', { class: 'phup' }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, w ? `${w.code || ''} · ${st.workTitle(w)}` : r.f.name),
        h('div', { class: 'row-sub' }, [w ? r.f.name : '', fmtSize(r.f.size), joins ? 'se une a la foto reducida que ya está' : same.length ? (isCut ? 'ya tiene sin fondo, se añade otra' : 'ya tiene, se añade otra') : '', r.how === 'old' ? 'por su código anterior' : r.how === 'name' ? 'se llama como una que ya está' : r.how === 'title' ? 'por el nombre del diseño' : ''].filter(Boolean).join(' · ')),
        r.says && r.bg === 'con' && !r.bgUser ? h('div', { class: 'note-box', style: 'margin:6px 0 0' }, 'El nombre dice «sin fondo», pero la imagen lo tiene. Quizá se guardó en JPG o con el fondo blanco.') : null,
        h('div', { class: 'phopts' }, w && !needs(r) ? null : phSel(r.phase, (v) => { r.phase = v; r.named = true; }),
          /^jpe?g$/.test(e) ? null : sel('Fondo…', BG, r.bg, (v) => putBg(r, v), 'Fondo'),
          isCut ? sel('¿Para qué prendas?', wears(), r.wear, (v) => putWear(r, v), 'Para qué prendas') : null,
          h('button', { class: 'btn small', onclick: () => pickWork('¿De qué diseño es?', (id) => { r.workId = id; r.how = ''; s.refresh(); }, { photos: true }) }, w ? 'Cambiar diseño' : 'Elegir diseño'),
          !w && titleFrom(r.f.name) ? h('button', { class: 'btn small', onclick: () => { const t = titleFrom(r.f.name), n = st.createWork({ name: t, type: phaseTypes()[0] || 'ilustracion' }); rows.forEach((x) => { if (!x.workId && titleFrom(x.f.name) === t) { x.workId = n.id; x.how = ''; } }); s.refresh(); toast(`Diseño creado: ${n.code || ''} ${t}`); } }, icon('plus'), `Crear «${titleFrom(r.f.name)}»`) : null,
          h('button', { class: 'icon-btn', 'aria-label': `Quitar ${r.f.name}`, onclick: () => { rows = rows.filter((x) => x !== r); s.refresh(); } }, icon('x')))));
    };
    return [
      looking ? null : flatNote(() => s.refresh()),
      // Lo primero, qué ha pasado con cada uno.
      dup.length && !looking ? h('p', { class: 'phsum' }, h('b', {}, sent.length ? `${plural(sent.length, 'nuevo subido', 'nuevos subidos')}` : use.length ? `${plural(use.length, 'nuevo', 'nuevos')}` : 'Ninguno nuevo'), `. ${dup.length === 1 ? 'Otro ya estaba y no se ha repetido' : `Otros ${dup.length} ya estaban y no se han repetido`}.`) : null,
      dup.length && !looking ? dupBlock(dup) : null,
      sent.length ? (use.length ? null : doneBlock()) : h('p', { class: 'muted', style: 'margin-top:0' }, 'Suelta aquí todos los archivos juntos, o el ZIP que los lleva. Cada uno va a su diseño por el código del nombre (D014_linea.svg) o por el nombre del diseño. La app mira qué fase es y si tienen fondo. Lo que ya hay no se toca.'),
      h('button', { class: 'btn block' + (rows.length || sent.length ? '' : ' primary'), onclick: pick }, icon('plus'), rows.length || sent.length ? 'Añadir más' : 'Elegir archivos'),
      looking ? h('p', { class: 'muted', role: 'status' }, looking) : null,
      use.length > 1 ? h('div', { class: 'grid2' }, field('Fase de todos', phSel('', (v) => { if (v) use.forEach((r) => { r.phase = v; r.named = true; }); })),
        cut.length > 1 ? field(`Prendas de los ${cut.length} sin fondo`, sel('Elegir…', wears(), '', (v) => { if (v) cut.forEach((r) => putWear(r, v)); }, 'Prendas de todos')) : null) : null,
      lost.length ? [h('h3', {}, `No reconocidos (${lost.length})`), lost.map(line)] : null,
      good.length ? [h('h3', {}, auto && !looking ? `Por confirmar (${good.length})` : `Listos para subir (${ready.length})`), good.map(line)] : null,
      sent.length && use.length ? doneBlock() : null,
      views.length ? h('p', { class: 'hint' }, `Son vistas de comprobación y se quedan fuera: ${views.map((r) => r.f.name).join(', ')}. `, h('button', { class: 'linkbtn', style: 'padding:0', onclick: () => { views.forEach((r) => { r.ok = true; r.why = ''; }); s.refresh(); } }, 'Subir igualmente')) : null,
      bad.length ? h('p', { class: 'hint' }, `No son imágenes y se quedan fuera: ${bad.map((r) => r.f.name).join(', ')}`) : null,
      ready.length || looking ? h('button', { class: 'btn block primary', style: 'position:sticky;bottom:0', disabled: !ready.length || !!looking, onclick: () => run(ready) }, looking ? 'Un momento…' : `Subir ${plural(ready.length, 'archivo', 'archivos')}`) : null,
    ];
  }, { cls: 'wide', onClose: () => { over = true; } });
  // Si se cierra mientras guarda, sigue hasta terminar.
  const refresh = s.refresh;
  s.refresh = (...a) => { if (!over) refresh(...a); };
  const panel = s.body.parentElement;
  panel.addEventListener('dragover', (e) => { e.preventDefault(); panel.classList.add('drop-on'); });
  panel.addEventListener('dragleave', (e) => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('drop-on'); });
  panel.addEventListener('drop', (e) => { e.preventDefault(); panel.classList.remove('drop-on'); if (e.dataTransfer?.files?.length) feed([...e.dataTransfer.files]); });
  if (files) feed(files);
  async function run(list) {
    const done = [], fail = [];
    for (const [i, r] of list.entries()) {
      busy = `Guardando ${i + 1} de ${list.length}…`; s.refresh();
      try {
        const vector = VECTOR.test(extOf(r.f.name)), type = st.getType(st.getWork(r.workId)?.type), more = { phase: r.phase, phaseBy: r.named ? 'user' : 'auto' };
        if (!needs(r)) {
          // Cerámica, vidrio…: no llevan fases. Un JPG es una foto; lo demás, un archivo.
          const ids = /^(jpe?g|webp)$/.test(extOf(r.f.name)) && r.bg !== 'sin' ? await addPhotos([r.f], { workId: r.workId, ids: true }) : await addAttachments([r.f], { workId: r.workId, pre: r.pre || null });
          if (!ids.length) throw new Error('no se ha podido leer');
          sent.push({ ids }); done.push(r); continue;
        }
        const ids = [];
        if (r.bg && !/^jpe?g$/.test(extOf(r.f.name))) Object.assign(more, { bg: r.bg, bgBy: r.bgUser ? 'user' : 'auto' });
        if (r.bg === 'sin' && r.wear) Object.assign(more, { wear: r.wear, wearBy: r.wearAuto ? 'auto' : 'user' });
        if (r.bg === 'sin' && !vector) {
          // Sin fondo: entero y tal cual. No es el original de ninguna foto, y pasarlo a JPG le pondría fondo.
          sent.push({ ids: await addAttachments([r.f], { workId: r.workId, role: 'archivo', pre: r.pre || null, more }) });
          done.push(r); continue;
        }
        // El original de una imagen que solo estaba reducida se une a su foto; si no había ninguna, se crea la foto.
        const twin = vector ? null : imagesOf(r.workId).find((x) => x.photo && !x.file && x.phase === r.phase);
        if (twin) more.photoId = twin.photo.id;
        else if (!vector) { const [id] = await addPhotos([r.f], { workId: r.workId, phase: r.phase, ids: true }); if (id) { more.photoId = id; ids.push(id); st.updateFile(id, { phaseBy: more.phaseBy }); } }
        ids.push(...await addAttachments([r.f], { workId: r.workId, role: vector ? ((type?.fileRoles || []).includes('vector') ? 'vector' : 'archivo') : 'escaneo', more }));
        sent.push({ ids }); done.push(r);
      } catch (e) { console.warn(e); fail.push(r); }
    }
    busy = ''; rows = rows.filter((r) => !done.includes(r));
    const vec = [...new Set(done.filter((r) => r.phase === 'vector').map((r) => r.workId))], nCut = done.filter((r) => r.bg === 'sin').length;
    nav.rerender?.();
    if (fail.length) toast(`No se han podido guardar ${fail.length}: ${fail.map((r) => r.f.name).join(', ')}`, { ms: 9000 });
    if (!auto && !rows.some((r) => r.ok && !isThere(r))) s.close(); else s.refresh();
    if (vec.length) offerColouring(vec, done.length);
    else if (done.length && (!auto || over)) toast(`${plural(done.length, 'archivo añadido a su diseño', 'archivos añadidos a sus diseños')}${nCut ? `, ${nCut === done.length ? '' : nCut + ' '}sin fondo` : ''}`, { ms: 6000 });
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
    toggle('Guardar solas las que se reconocen', S.phaseAuto !== false, 'Al soltar archivos en la app, los que llevan el código o el nombre de su diseño se guardan sin preguntar. Siempre se pueden deshacer', (on) => st.putSettings({ phaseAuto: on })),
    field('Partir el ZIP cada', select([[200, '200 MB'], [500, '500 MB (recomendado)'], [1000, '1 GB'], [2000, '2 GB']], S.phaseZip || 500, { onchange: (e) => st.putSettings({ phaseZip: +e.target.value }) }), 'Al descargar una fase con muchos escaneos'),
    h('button', { class: 'btn small', onclick: openPhases }, icon('images'), 'Clasificar, descargar y subir'),
  ];
}

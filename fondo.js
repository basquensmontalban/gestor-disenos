// Imágenes con y sin fondo. Se guarda en cada archivo: f.bg ('sin' | 'con') y f.wear (para qué prendas vale, menú «wears»),
// con f.bgBy y f.wearBy ('auto' propuesto por la app, 'user' puesto a mano). Una foto JPG siempre tiene fondo: no se apunta.
// Lo que manda son los píxeles: si el nombre dice «sin fondo» pero la imagen lo tiene, cuenta como con fondo.
import * as st from './store.js';
import { blobGet } from './db.js';
import { PHASES, WEARS } from './types.js';
import { decodeImage } from './media.js';

const extOf = (n) => (String(n || '').match(/\.([a-z0-9]{1,8})$/i)?.[1] || '').toLowerCase();
const dash = (x) => st.norm(x).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const label = (list, id) => list.find((x) => x[0] === id)?.[1] || '';
export const wears = (all = false) => WEARS.filter((x) => all || !x.off);
export const wearName = (id) => label(WEARS, id);
export const BG = [['con', 'Con fondo'], ['sin', 'Sin fondo']];
// Solo estos formatos pueden no tener fondo.
export const canAlpha = (f) => f?.kind === 'file' && /^(png|webp|tiff?|svg|ai|eps)$/.test(extOf(f.orig || f.dname));
export const bgOf = (f) => (!f ? '' : f.kind === 'photo' || /^(jpe?g|hei[cf])$/.test(extOf(f.orig || f.dname)) ? 'con' : f.bg || '');
export const cutsOf = (workId) => st.attachmentsOf(workId).filter((f) => bgOf(f) === 'sin');
// Cómo se enseña: sobre cuadros, y sobre oscuro las que son para prendas oscuras (una línea blanca no se vería).
export const alphaCls = (f) => (bgOf(f) !== 'sin' ? '' : f.wear === 'oscuras' ? ' alfa osc' : ' alfa');

// ── Por el nombre ──────────────────────────────────────────
export const saysCut = (name) => /(^|-)(sin-fondo|fondo-transparente|transparente|recortad[oa])(-|$)/.test(dash(String(name).replace(/\.[^.]+$/, '')));
export function wearByName(name) {
  const n = `-${dash(String(name).replace(/\.[^.]+$/, ''))}-`, has = (re) => re.test(n), ok = (id) => (wears().some((x) => x[0] === id) ? id : '');
  const own = wears().find((x) => n.includes(`-${dash(x[1])}-`));
  if (own) return own[0];
  if (has(/-relleno-blanco-/)) return ok('todas');
  if (has(/-(linea|trazo)-blanc[ao]-|-prendas?-oscuras?-/)) return ok('oscuras');
  if (has(/-(linea|trazo)-negr[ao]-|-prendas?-claras?-/)) return ok('claras');
  return '';
}
// Vistas de comprobación que acompañan a los dibujos: no son imágenes del diseño.
export const isPreview = (name) => /(^|-)(comprobacion(es)?|vista-general)(-|$)/.test(dash(String(name).replace(/\.[^.]+$/, '')));

// ── Por los píxeles ────────────────────────────────────────
export function readAlpha({ data, width: w, height: h }) {
  const b = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  let clear = 0, edge = 0, eClear = 0, vis = 0, grey = 0, white = 0, colour = 0;
  const tones = new Uint32Array(256);
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
    const off = data[o + 3] < 128;
    if (off) clear++;
    if (x < b || y < b || x >= w - b || y >= h - b) { edge++; if (off) eClear++; }
    if (off) continue;
    const R = data[o], G = data[o + 1], B = data[o + 2], l = (R + G + B) / 3, c = Math.max(R, G, B) - Math.min(R, G, B);
    vis++; tones[Math.round(l)]++;
    if (c > 45) colour++;
    if (c < 45 && l < 170) grey++; else if (c < 30 && l > 215) white++;
  }
  const bg = clear / (w * h) >= 0.08 || eClear / edge >= 0.25 ? 'sin' : 'con';
  // Solo trazo oscuro: se pierde en una prenda oscura. Solo trazo blanco: en una clara. Con relleno, vale en las dos.
  let mid = 0, k = 0;
  while (mid < 255 && (k += tones[mid]) < vis / 2) mid++;
  // Qué dibujo parece, mirando solo lo dibujado: con color, acuarela; si no, línea, o lápiz cuando el trazo es más flojo.
  const draw = bg === 'con' || !vis ? '' : colour / vis > 0.04 ? 'acuarela' : grey / vis > 0.85 && mid > 52 ? 'lapiz' : 'linea';
  return { bg, draw, tone: bg === 'con' || !vis ? '' : grey / vis > 0.85 ? 'claras' : white / vis > 0.85 ? 'oscuras' : 'mixto' };
}
// src: imagen ya abierta o archivo.
export async function look(src) {
  const im = src instanceof Blob ? await decodeImage(src) : src, W = im.width || im.naturalWidth, H = im.height || im.naturalHeight, k = Math.min(1, 500 / Math.max(W, H));
  const c = document.createElement('canvas');
  c.width = Math.max(4, Math.round(W * k)); c.height = Math.max(4, Math.round(H * k));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
  if (src instanceof Blob) im.close?.();
  return readAlpha(x.getImageData(0, 0, c.width, c.height));
}
// Para qué prendas se propone. Con bordes difuminados (más de lo admitido en Comprobaciones), solo claras.
export function proposeWear(name, tone, semi = 0) {
  const ok = (id) => (wears().some((x) => x[0] === id) ? id : '');
  return wearByName(name) || (tone === 'mixto' ? ok(semi > (+(st.S.settings.checks || {}).semiMax || 10) ? 'claras' : 'todas') : tone ? ok(tone) : '');
}
// ¿Esta imagen elegida como foto viene sin fondo? Solo se abre si el formato puede llevar transparencia.
export async function isCut(file) {
  const e = extOf(file.name);
  if (e === 'png') { const b = new Uint8Array(await file.slice(25, 26).arrayBuffer()); if (![3, 4, 6].includes(b[0])) return false; } else if (e !== 'webp') return false;
  try { return (await look(file)).bg === 'sin'; } catch { return false; }
}
// Miniatura muy pequeña que viaja con los datos: así otro aparato no baja el archivo entero solo para enseñarla.
export const MINI_FROM = 3e6;
export async function mini(blob) {
  try {
    const im = await decodeImage(blob), W = im.width || im.naturalWidth, H = im.height || im.naturalHeight;
    for (const max of [240, 150]) {
      const k = Math.min(1, max / Math.max(W, H)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
      const u = c.toDataURL('image/webp', 0.6);
      if (u.length < 24000) return u;
    }
  } catch {}
  return '';
}

// ── Cambiar y mirar ────────────────────────────────────────
export function setBg(f, bg, by = 'user') {
  if (!canAlpha(f)) return false;
  st.updateFile(f.id, { bg, bgBy: by, ...(bg === 'sin' ? {} : { wear: '', wearBy: '' }) });
  return true;
}
// Mira el fondo de las que ya estaban subidas. Con la miniatura que hay en el aparato, y si no la hay, por el nombre: no baja nada.
// Antes de la 0.32 un PNG sin fondo se guardaba como «escaneo» de una foto hecha a partir de él: pasa a ser un archivo suelto.
export async function lookAll(files, stop = () => false) {
  let n = 0;
  for (const f of files) {
    if (stop()) break;
    if (!canAlpha(f) || f.bg) continue;
    try {
      const t = await blobGet('t:' + f.id), ok = t && t.type !== 'image/jpeg';
      if (!ok && !saysCut(f.orig)) continue;
      const r = ok ? await look(t) : { bg: 'sin', tone: { lapiz: 'claras', acuarela: 'mixto' }[f.phase] || '' }, p = { bg: r.bg, bgBy: 'auto' };
      if (r.bg === 'sin') {
        const wear = f.wear ? '' : proposeWear(f.orig, r.tone, f.meas?.semi), twin = st.getFile(f.photoId);
        if (wear) Object.assign(p, { wear, wearBy: 'auto' });
        if (f.role === 'escaneo') Object.assign(p, { role: 'archivo', photoId: '' }, twin && twin.orig === f.orig ? { flatId: twin.id } : {});
        if (ok && !f.mini && f.size > MINI_FROM) { const u = await mini(t); if (u) p.mini = u; }
      }
      if (st.getFile(f.id)?.bg) continue;
      st.updateFile(f.id, p); n++;
    } catch {}
  }
  return n;
}
export const lookStored = (stop) => lookAll(st.alive(st.S.files).filter((f) => f.kind === 'file' && f.workId && !f.trashed), stop);
// Las fotos con fondo blanco que salieron de un dibujo sin fondo: sobran, porque el dibujo ya está.
export const flatCopies = () => { const l = [...new Set(st.alive(st.S.files).filter((f) => f.flatId && f.bg === 'sin' && !f.trashed).map((f) => st.getFile(f.flatId)).filter((p) => p && !p.trashed && p.kind === 'photo'))];
  // La única foto de un diseño no se toca: se quedaría sin imagen en la galería.
  return l.filter((p) => st.photosOf(p.workId).some((x) => !l.includes(x))); };
// En el nombre de Drive: «linea-sin-fondo-prendas-claras».
export const cutSlug = (f) => (f.bg === 'sin' && canAlpha(f) && (!f.role || f.role === 'archivo') ? [label(PHASES, f.phase), 'sin fondo', wearName(f.wear)].filter(Boolean).map(dash).join('-') : '');

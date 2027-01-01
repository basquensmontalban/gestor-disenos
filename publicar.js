// Anuncios: la redacción de cada uno, sus fotos a medida y las pantallas (pestaña Anuncios, ficha, y Ajustes › Anuncios).
// Los datos y las reglas de cada sitio están en anuncios.js. Nunca salen costes, márgenes, notas ni nombres vuestros.
import * as st from './store.js';
import * as a from './anuncios.js';
import * as g from './google.js';
import { product, shopPhotos } from './shop.js';
import { LANGS, LANG_NAME, word, money } from './idiomas.js';
import { DEFAULT_TONE } from './redactar.js';
import { thumbImg } from './files.js';
import { toBitmap, fmtSize } from './media.js';
import { ZipWriter } from './zip.js';
import { startDrag } from './drag.js';
import { openSale } from './economy.js';
import { openVariant } from './work.js';
import { h, icon, field, inp, numInput, num, toggle, select, chips, toast, sheets, openSheet, confirmSheet, setKids, copyText, download, nav } from './ui.js';

const plural = (n, x, y) => `${n} ${n === 1 ? x : y}`;
const nil = (x) => x === null || x === undefined || x === '';
const day = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(d.slice(0, 4) === st.ymd().slice(0, 4) ? {} : { year: 'numeric' }) }) : '');
const len = (s) => [...String(s || '')].length;
const undoToast = (msg, undo) => toast(msg, { ms: 9000, action: 'Deshacer', onAction: () => { undo(); nav.rerender(); } });

// ── La redacción ───────────────────────────────────────────
const L = {
  es: { material: 'Material', medidas: 'Medidas', tallas: 'Tallas', colores: 'Colores', acabado: 'Acabado', composicion: 'Composición', cuidados: 'Cuidados', lim: 'Edición limitada', de: 'piezas', dem: 'Se hace al pedirlo.', precio: 'Precio', desde: 'desde' },
  ca: { material: 'Material', medidas: 'Mides', tallas: 'Talles', colores: 'Colors', acabado: 'Acabat', composicion: 'Composició', cuidados: 'Cura', lim: 'Edició limitada', de: 'peces', dem: 'Es fa en demanar-ho.', precio: 'Preu', desde: 'des de' },
  en: { material: 'Material', medidas: 'Size', tallas: 'Sizes', colores: 'Colours', acabado: 'Finish', composicion: 'Composition', cuidados: 'Care', lim: 'Limited edition', de: 'pieces', dem: 'Made to order.', precio: 'Price', desde: 'from' },
};
// Recorta por una frase entera si se puede; si no, por una palabra.
export function cut(s, max) {
  const t = String(s || '').trim();
  if (nil(max) || len(t) <= max) return t;
  if (max < 12) return '';
  const r = [...t].slice(0, max - 1).join(''), dot = Math.max(r.lastIndexOf('. '), r.lastIndexOf('.\n'));
  if (dot > max * 0.5) return r.slice(0, dot + 1);
  const sp = r.search(/\s+\S*$/);
  return (sp > 0 ? r.slice(0, sp) : r).replace(/[\s,;:·-]+$/, '') + '…';
}
const tagOf = (s) => '#' + String(s).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
export function tagsFor(v, max, lang = 'es') {
  if (!max) return [];
  const w = st.getWork(v.workId), type = st.getType(w.type), own = String(st.S.settings.adTags || '').split(/[\s,#]+/).filter(Boolean);
  const list = [...own, ...(w.themes || []).slice(0, 2).map((x) => word(x, lang)), word(type?.name || '', lang), word(v.supportName, lang), ...(w.styles || []).map((x) => word(x, lang)), w.collection];
  return [...new Set(list.filter(Boolean).map(tagOf).filter((x) => x.length > 2 && x.length < 31))].slice(0, max);
}
export function autoTitle(v, s, lang) {
  if (s.title === 0) return '';
  return cut(product(v).titulos[lang].replace(' · ', ', '), s.title);
}
export function autoText(v, s, lang, price) {
  const p = product(v), l = L[lang], w = (x) => word(x, lang), facts = [];
  for (const k of ['material', 'medidas', 'tallas', 'colores', 'acabado', 'composicion', 'cuidados']) if (p[k]) facts.push(`${l[k]}: ${w(p[k])}`);
  if (p.edicionLimitada) facts.push(p.piezasEdicion ? `${l.lim}: ${p.piezasEdicion} ${l.de}` : l.lim);
  if (p.bajoDemanda) facts.push(l.dem);
  if (s.showPrice && price) facts.push(`${l.precio}: ${price.to > price.from ? l.desde + ' ' : ''}${money(price.from, lang)}`);
  const tail = [facts.join('\n'), String(s.foot || '').trim(), tagsFor(v, s.tags, lang).join(' ')].filter(Boolean).join('\n\n');
  const head = s.title === 0 ? p.titulos[lang].replace(' · ', ', ') : '';
  const room = nil(s.text) ? null : s.text - len(tail) - (tail ? 2 : 0) - (head ? len(head) + 2 : 0);
  const desc = room !== null && room < 12 ? '' : cut(p.descripcion[lang], room);
  return cut([head, desc, tail].filter(Boolean).join('\n\n'), s.text);
}
// Las fotos que se pueden elegir: las del producto y todas las del diseño (también las de proceso, que en Instagram gustan).
const choices = (v) => { const l = shopPhotos(v), ids = new Set(l.map((f) => f.id)); return [...l, ...st.photosOf(v.workId).filter((f) => !ids.has(f.id))]; };
// El anuncio tal como está ahora: lo escrito a mano y, donde no hay nada, lo que propone la app.
export function view(p) {
  const s = a.siteOf(p.site) || { id: p.site, name: 'un sitio quitado', title: null, text: null, photos: null, tags: 0, shape: '', sale: true }, v = a.productOf(p), lang = L[p.lang] ? p.lang : 'es';
  const price = v ? (nil(p.price) ? a.priceNow(v, p.site) : { from: +p.price, to: +p.price }) : nil(p.pub?.price) ? null : { from: p.pub.price, to: p.pub.price };
  const all = v ? choices(v) : [], auto = all.filter((f) => f.tag !== 'proceso' && !(s.strict && f.tag === 'mockup'));
  const photos = Array.isArray(p.photos) ? p.photos.map((id) => all.find((f) => f.id === id)).filter(Boolean) : (nil(s.photos) ? auto : auto.slice(0, s.photos)).slice(0, 10);
  return { s, v, lang, price, all, photos, title: nil(p.title) ? (v ? autoTitle(v, s, lang) : '') : p.title, text: nil(p.text) ? (v ? autoText(v, s, lang, price) : '') : p.text };
}
const URLISH = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|es|cat|net|org|shop)\b)/i, MAIL = /\S+@\S+\.\S+/;
// Qué no cuadra con ese sitio. Lo que impide publicar va primero.
export function problems(p, x = view(p)) {
  const { s, title, text, price, photos } = x, out = [], tags = (text.match(/#[\p{L}\p{N}_]+/gu) || []).length;
  if (s.title !== 0 && !title.trim()) out.push('Falta el título.');
  if (s.title && len(title) > s.title) out.push(`El título pasa de ${s.title} letras.`);
  if (s.title !== 0 && title.trim() && s.minTitle && len(title.trim()) < s.minTitle) out.push(`El título necesita al menos ${s.minTitle} letras.`);
  if (s.text && len(text) > s.text) out.push(`El texto pasa de ${s.text} letras.`);
  if (s.minText && len(text.trim()) < s.minText) out.push(`El texto necesita al menos ${s.minText} letras.`);
  if (s.sale && !price) out.push('Falta el precio en la ficha del producto.');
  if (!photos.length) out.push('No hay fotos.');
  if (s.photos && photos.length > s.photos) out.push(`Hay ${photos.length} fotos y admite ${s.photos}.`);
  if (s.tags && tags > s.tags) out.push(`Hay ${tags} etiquetas y admite ${s.tags}.`);
  if (s.strict) {
    if (URLISH.test(title + ' ' + text) || MAIL.test(title + ' ' + text)) out.push(`En ${s.name} no se puede poner la dirección de otra web ni un correo.`);
    if (/\p{Lu}{7,}/u.test(title) || /[^\p{L}\p{N}\s]{3,}/u.test(title)) out.push('El título no puede llevar más de seis mayúsculas ni más de dos signos seguidos.');
    if (photos.some((f) => f.tag === 'mockup')) out.push(`${s.name} pide fotos de la pieza de verdad, no montajes (mockups).`);
  }
  return out;
}
const snap = (x) => ({ title: x.title, text: x.text, price: x.price?.from ?? null, photos: x.photos.map((f) => f.id) });
export const publishNow = (id) => a.publish(id, snap(view(a.getPost(id))));

// ── Las fotos a medida ─────────────────────────────────────
const ready = new Map();          // «foto|forma|encaje» → promesa del JPG, para tenerlo listo antes de pulsar
async function make(f, shape, fit) {
  const blob = await g.fileBlob(f);
  if (!blob) throw new Error('foto sin descargar');
  const src = await toBitmap(new File([blob], f.orig || f.dname || 'foto.jpg', { type: blob.type || f.mime || 'image/jpeg' }), 2048);
  const sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight, c = document.createElement('canvas'), x = c.getContext('2d');
  if (!shape) { const k = Math.min(1, 2048 / Math.max(sw, sh)); c.width = Math.round(sw * k); c.height = Math.round(sh * k); } else { const [p, q] = shape.split(':').map(Number); c.width = 1080; c.height = Math.round((1080 * q) / p); }
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
  const k = shape && fit === 'corta' ? Math.max(c.width / sw, c.height / sh) : Math.min(c.width / sw, c.height / sh), W = sw * k, H = sh * k;
  x.drawImage(src, (c.width - W) / 2, (c.height - H) / 2, W, H);
  src.close?.();
  const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  if (!out) throw new Error('foto ilegible');
  return out;
}
function photoBlob(f, shape, fit) {
  const k = [f.id, f.driveId || '', f.u || '', shape, fit].join('|');
  if (!ready.has(k)) { if (ready.size > 40) ready.delete(ready.keys().next().value); const p = make(f, shape, fit); p.catch(() => ready.delete(k)); ready.set(k, p); }
  return ready.get(k);
}
const baseName = (p, s) => g.slug([s.name, p.code, a.postName(p)].filter(Boolean).join(' ')).slice(0, 60);
export async function photoFiles(p, x = view(p)) {
  const fit = p.fit || 'borde', out = [];
  let lost = 0;
  for (const [i, f] of x.photos.entries()) try { out.push(new File([await photoBlob(f, x.s.shape || '', fit)], `${baseName(p, x.s)}-${i + 1}.jpg`, { type: 'image/jpeg' })); } catch { lost += 1; }
  return { files: out, lost };
}
const lostText = (n) => `${n === 1 ? 'Una foto no se ha podido preparar' : `${n} fotos no se han podido preparar`}: está${n === 1 ? '' : 'n'} en Drive y hace falta conexión.`;
const canShare = (files) => { try { return !!files.length && matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files }); } catch { return false; } };
async function saveFiles(files) { for (const f of files) { download(f.name, f, 'image/jpeg'); await new Promise((r) => setTimeout(r, 250)); } }
// Varios de una vez: un ZIP con una carpeta por anuncio, sus fotos y su texto.
export async function zipAds(list) {
  const z = new ZipWriter(); let lost = 0;
  for (const p of list) {
    const x = view(p), dir = `${g.slug(x.s.name)}/${baseName(p, x.s)}-${p.id.slice(-4)}/`, r = await photoFiles(p, x);
    lost += r.lost;
    for (const f of r.files) await z.add(dir + f.name, f);
    await z.add(dir + 'texto.txt', '\ufeff' + [x.title, x.price && x.s.sale ? st.fmtMoney(x.price.from) : '', x.text].filter(Boolean).join('\r\n\r\n').replace(/\r?\n/g, '\r\n'));
  }
  download(`anuncios-${st.ymd()}.zip`, await z.finish(), 'application/zip');
  toast(lost ? lostText(lost) : 'ZIP guardado: una carpeta por anuncio', { ms: 7000 });
}

// ── La ficha de un anuncio ─────────────────────────────────
// queue: los que vienen detrás, para ir publicando uno tras otro.
export function openAd(id, { queue = [], onClose } = {}) {
  if (!a.getPost(id)) return;
  const upd = (patch, again = false) => { a.postsDb.update(id, patch); if (again) s.refresh(); };
  let url = null, date = st.ymd();
  const s = openSheet('', (sh) => {
    const p = a.getPost(id);
    if (!p) { setTimeout(() => s.close(), 0); return []; }
    const x = view(p), { s: site, v } = x, pub = p.state === 'publicado', al = a.alertOf(p), gone = a.goneWhy(p);
    sh.title.replaceChildren(h('span', { class: 'codechip' }, site.name), ' ', a.postName(p));
    const warnBox = h('div');
    const paint = () => { const l = problems(a.getPost(id)); setKids(warnBox, l.length && a.getPost(id).state !== 'retirado' ? h('div', { class: 'note-box' }, l.map((t) => h('div', {}, t))) : null); };
    const writing = (key, el, max) => {
      const back = h('button', { class: 'linkbtn', hidden: nil(p[key]) || p.state !== 'borrador' || !v, onclick: () => upd({ [key]: null }, true) }, 'Volver al propuesto');
      const n = h('span', { class: 'count-of' }), fill = () => { const k = len(el.value); n.textContent = max ? `${k} de ${max}` : `${k} letras`; n.classList.toggle('bad', !!max && k > max); };
      el.value = x[key]; fill();
      el.addEventListener('input', () => { fill(); clearTimeout(el.t); el.t = setTimeout(save, 400); });
      const save = () => { clearTimeout(el.t); const now = a.getPost(id); if (now && el.value !== view(now)[key]) { upd({ [key]: el.value }); back.hidden = now.state !== 'borrador' || !v; paint(); } };
      el.addEventListener('change', save);
      return h('div', { class: 'field' }, h('div', { class: 'adlab' }, h('span', { class: 'lbl' }, key === 'title' ? 'Título' : 'Texto'), n,
        back,
        h('button', { class: 'btn small', onclick: async () => { save(); if (await copyText(el.value)) toast(key === 'title' ? 'Título copiado' : 'Texto copiado'); } }, icon('copy'), 'Copiar')), el);
    };
    // Las fotos: tocar una la quita o la pone la última. El número es el orden en que se suben.
    const ids = x.photos.map((f) => f.id), setPhotos = (l) => upd({ photos: l }, true);
    const pics = h('div', { class: 'pgrid adpics' }, x.all.map((f) => { const i = ids.indexOf(f.id); return h('button', { class: 'adpic' + (i >= 0 ? ' on' : ''), 'aria-pressed': String(i >= 0), 'aria-label': `Foto ${i >= 0 ? i + 1 : 'sin poner'}`, onclick: () => setPhotos(i >= 0 ? ids.filter((y) => y !== f.id) : [...ids, f.id]) }, thumbImg(f), i >= 0 ? h('b', {}, String(i + 1)) : null, f.tag ? h('small', {}, st.menuName('photoTags', f.tag)) : null); }));
    const files = x.photos.length ? h('button', { class: 'btn block', disabled: true }, icon('download'), h('span', {}, 'Preparando las fotos…')) : null;
    if (files) photoFiles(p, x).then(({ files: l, lost }) => {
      if (!files.isConnected) return;
      const share = canShare(l), kb = l.reduce((n, f) => n + f.size, 0);
      files.disabled = !l.length;
      files.lastChild.textContent = !l.length ? lostText(lost) : `${share ? 'Compartir o guardar' : 'Descargar'} ${l.length === 1 ? 'la foto' : `las ${l.length} fotos`} (${fmtSize(kb)})`;
      files.onclick = async () => { if (!share) return saveFiles(l); try { await navigator.share({ files: l }); } catch (e) { if (e.name !== 'AbortError') saveFiles(l); } };
      if (lost && l.length) files.after(h('p', { class: 'hint' }, lostText(lost)));
    });
    const link = inp({ type: 'url', value: url ?? p.url ?? '', placeholder: 'Dirección del anuncio, si la tienes a mano' });
    link.addEventListener('change', () => { url = link.value.trim(); if (pub) { upd({ url }); } });
    const when = inp({ type: 'date', value: p.when || '' }); when.addEventListener('change', () => upd({ when: when.value }));
    const on = inp({ type: 'date', value: date, max: st.ymd() }); on.addEventListener('change', () => { date = on.value || st.ymd(); });
    const own = numInput(nil(p.price) ? '' : st.fmtNum(p.price), { placeholder: x.price && nil(p.price) ? st.fmtNum(x.price.from) : '' });
    own.addEventListener('change', () => { const n = num(own.value); upd({ price: n === null || isNaN(n) ? null : n }, true); });
    setTimeout(paint, 0);
    const go = () => {
      for (const el of sh.body.querySelectorAll('[data-write]')) el.dispatchEvent(new Event('change'));
      const undo = a.undoOf(id), now = view(a.getPost(id));
      a.publish(id, snap(now), { date, ...(url === null ? {} : { url: url.trim() }) });
      const rest = queue.filter((q) => a.getPost(q)?.state === 'borrador');
      s.close(); nav.rerender();
      undoToast(`Apuntado en ${site.name}${rest.length ? `. ${rest.length === 1 ? 'Queda uno' : `Quedan ${rest.length}`}` : ''}`, undo);
      if (rest.length) openAd(rest[0], { queue: rest.slice(1), onClose });
    };
    return [
      gone && !pub && p.state !== 'retirado' ? h('div', { class: 'note-box' }, `Ahora no se puede vender: ${gone}.`) : null,
      al ? h('div', { class: 'note-box' }, `${{ retirar: 'Hay que quitarlo', precio: 'Hay que cambiar el precio', repasar: 'Toca mirar si sigue puesto' }[al.t]}: ${al.why}.`,
        h('div', { class: 'btn-row' }, alertButtons(p, al, () => s.refresh()))) : null,
      pub ? h('p', { class: 'cmeta', style: 'margin-top:0' }, [`Publicado el ${day(p.at)}`, nil(p.pub?.price) ? '' : st.fmtMoney(p.pub.price), LANG_NAME[x.lang]].filter(Boolean).join(' · ')) : null,
      p.state === 'retirado' ? h('p', { class: 'cmeta', style: 'margin-top:0' }, `Estuvo publicado del ${day(p.at)} al ${day(p.end)}`) : null,
      site.warn && p.state === 'borrador' ? h('div', { class: 'note-box' }, site.warn, site.link ? [' ', h('a', { href: site.link, target: '_blank', rel: 'noopener noreferrer' }, 'Ver las normas')] : null) : null,
      warnBox,
      pub ? null : h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Idioma'), chips(LANGS, x.lang, (l) => upd({ lang: l, title: null, text: null }, true), { allowNone: false })),
      !pub && v && x.lang !== 'es' && !product(v).descripcion[x.lang] ? h('p', { class: 'hint' }, `El diseño no tiene descripción en ${LANG_NAME[x.lang]}.`) : null,
      !pub && v && x.lang === 'es' && !product(v).descripcion.es ? h('p', { class: 'hint' }, 'El diseño no tiene descripción todavía: el texto solo lleva sus datos. Se puede escribir aquí o pedírselo a Claude.') : null,
      site.title === 0 ? null : writing('title', h('input', { class: 'inp', 'data-write': 'title', autocomplete: 'off' }), site.title),
      writing('text', h('textarea', { class: 'inp', 'data-write': 'text', rows: 9 }), site.text),
      p.state === 'borrador' && v ? h('button', { class: 'linkbtn', style: 'padding:0 0 12px;text-align:left', onclick: () => claudeAds([id], () => s.refresh()) }, 'Escribirlo con Claude') : null,
      site.sale ? h('div', { class: 'grid2' },
        h('div', { class: 'field' }, h('div', { class: 'adlab' }, h('span', { class: 'lbl' }, 'Precio'), x.price ? h('button', { class: 'btn small', onclick: async () => { if (await copyText(String(x.price.from).replace('.', ','))) toast('Precio copiado'); } }, icon('copy'), 'Copiar') : null),
          h('p', { class: 'cbig', style: 'margin:4px 0' }, x.price ? st.fmtMoney(x.price.from) : 'Sin precio'), x.price?.to > x.price?.from ? h('p', { class: 'hint' }, `Según la variante, hasta ${st.fmtMoney(x.price.to)}`) : null),
        field('Otro precio aquí', h('div', { class: 'inline' }, own, h('span', { class: 'unit' }, '€')), 'Vacío: el de la ficha, con sus descuentos')) : null,
      x.all.length ? h('div', { class: 'field' }, h('div', { class: 'adlab' }, h('span', { class: 'lbl' }, 'Fotos'), h('span', { class: 'count-of' + (site.photos && ids.length > site.photos ? ' bad' : '') }, site.photos ? `${ids.length} de ${site.photos}` : String(ids.length)),
        Array.isArray(p.photos) && !pub ? h('button', { class: 'linkbtn', onclick: () => setPhotos(null) }, 'Volver a las propuestas') : null), pics, h('p', { class: 'hint' }, 'Toca para quitar o poner. El número es el orden: la primera es la portada.')) : null,
      site.shape && ids.length ? h('div', { class: 'field' }, h('span', { class: 'lbl' }, `Para que quepan en ${a.SHAPES.find((y) => y[0] === site.shape)?.[1].toLowerCase() || site.shape}`), chips([['borde', 'Enteras, con borde blanco'], ['corta', 'Recortadas']], p.fit || 'borde', (f) => upd({ fit: f }, true), { allowNone: false })) : null,
      files,
      p.state === 'borrador' ? [
        h('div', { class: 'card adgo' },
          site.url ? h('a', { class: 'btn block', href: site.url, target: '_blank', rel: 'noopener noreferrer' }, icon('link'), `Abrir ${site.name}`) : null,
          h('div', { class: 'grid2' }, field('Publicado el', on), field('Enlace', link)),
          h('button', { class: 'btn block primary', onclick: go }, icon('check'), 'Ya está publicado')),
        field('O dejarlo para el día', when, 'Sale en el Calendario y en Hoy'),
      ] : [
        field('Enlace', link),
        p.url && /^https?:\/\//i.test(p.url) ? h('a', { class: 'btn block', href: p.url, target: '_blank', rel: 'noopener noreferrer' }, icon('link'), 'Ver el anuncio') : null,
        pub ? h('div', { class: 'btn-row' },
          v && site.sale ? h('button', { class: 'btn', onclick: () => { s.close(); soldHere(id); } }, icon('euro'), 'Se ha vendido') : null,
          h('button', { class: 'btn', onclick: () => { const u = a.undoOf(id); a.retire(id); s.close(); nav.rerender(); undoToast('Apuntado como retirado', u); } }, 'Ya no está publicado')) : null,
        v ? h('button', { class: 'btn block', style: 'margin-top:8px', onclick: () => { const u = a.undoOf(id); upd({ state: 'borrador', url: '', title: null, text: null, photos: null }); url = null; s.refresh(); nav.rerender(); undoToast('Otra vez en «Por publicar», con los datos de hoy', () => { u(); s.refresh(); }); } }, pub ? 'Prepararlo de nuevo' : 'Volver a publicarlo') : null,
        p.hist?.length ? h('p', { class: 'hint' }, `Antes: ${p.hist.map((y) => `del ${day(y.at)} al ${day(y.end)}`).join(', ')}.`) : null,
      ],
      h('div', { class: 'btn-row', style: 'margin-top:14px' },
        v ? h('button', { class: 'btn small', onclick: () => openVariant(v.id, () => s.refresh()) }, 'Ver el producto') : null,
        h('button', { class: 'btn small danger', onclick: () => { const copy = a.postsDb.remove(id); s.close(); nav.rerender(); undoToast(pub ? 'Quitado del registro. En el sitio sigue puesto' : 'Anuncio eliminado', () => a.postsDb.restore(copy)); } }, icon('trash'), 'Eliminar')),
    ];
  }, { side: !sheets.some((x) => !x.side), live: true, sig: () => sigAd(id), onClose: () => { for (const el of s.body.querySelectorAll('[data-write]')) if (document.activeElement === el) el.dispatchEvent(new Event('change')); onClose?.(); nav.rerender(); } });
  return s;
}
// Se redibuja si cambia algo de fuera (el otro aparato, la ficha del producto), no al escribir aquí.
const sigAd = (id) => { const p = a.getPost(id); if (!p) return ''; const v = a.productOf(p); return JSON.stringify([p.state, p.photos, p.fit, p.lang, p.at, v && [v.u, st.getWork(v.workId).u, a.goneWhy(p), a.priceNow(v, p.site), st.ownPhotos(v.id).length], st.S.settings.adSites]); };
function soldHere(id) {
  const p = a.getPost(id), s = a.siteOf(p.site), v = a.productOf(p), ch = (st.S.settings.channels || []).includes(s?.channel) ? s.channel : '';
  const x = st.addSale({ variantId: v.id, ...(ch ? { channel: ch } : {}), ...(nil(p.pub?.price) || st.hasOpts(v) ? {} : { amount: p.pub.price }) });
  openSale(x.id, () => nav.rerender());
}
// Los botones de cada aviso: sirven en la ficha, en la lista y en «Hoy».
export function alertButtons(p, al, done = () => nav.rerender()) {
  const run = (msg, f) => () => { const u = a.undoOf(p.id); f(); done(); nav.rerender(); undoToast(msg, () => { u(); done(); }); };
  const gone = h('button', { class: 'btn small', onclick: run('Apuntado como retirado', () => a.retire(p.id)) }, al.t === 'retirar' ? 'Ya lo he quitado' : 'Ya no está');
  if (al.t === 'retirar') return [gone];
  if (al.t === 'precio') return [h('button', { class: 'btn small', onclick: run('Precio al día', () => a.repriced(p.id, al.price)) }, 'Ya lo he cambiado')];
  return [h('button', { class: 'btn small', onclick: run('Visto', () => a.seen(p.id)) }, 'Sigue puesto'), gone];
}

// ── Con Claude ─────────────────────────────────────────────
export function askAds(list) {
  const data = list.map((p) => { const { s, v, lang } = view(p), d = product(v);
    return Object.fromEntries(Object.entries({ id: p.id, sitio: s.name, idioma: LANG_NAME[lang], ...(s.title === 0 ? { titulo: 'no lleva' } : { titulo_maximo: s.title }), texto_maximo: s.text, hashtags_maximo: s.tags || 0, sin_enlaces: s.strict || undefined, nombre: d.titulos[lang], tipo: d.tipo, producto: d.soporte, descripcion: d.descripcion[lang] || d.descripcion.es, material: d.material, medidas: d.medidas, tallas: d.tallas, colores: d.colores, acabado: d.acabado, tematica: d.tematicas.join(', '), se_hace_al_pedirlo: d.bajoDemanda || undefined, cierre: s.foot }).filter(([, x]) => !nil(x))); });
  return ['Escribe anuncios para una tienda de ilustración y artesanía. Responde solo con el JSON que se pide al final.', '', 'Tono: ' + (st.S.settings.webTone || DEFAULT_TONE), '', 'Reglas:',
    '- Uno por cada elemento de los datos, pensado para su sitio y en su idioma.', '- No pases de «titulo_maximo» ni de «texto_maximo» (en letras, contando espacios), ni del número de hashtags.',
    '- No inventes nada: ni medidas, ni materiales, ni plazos, ni formas de envío. Usa solo los datos y lo que se vea en las fotos adjuntas, si las hay.', '- No pongas el precio, ni correos, ni direcciones de webs. Las marcas de otros, tampoco.',
    '- Incluye material, medidas, tallas y colores cuando estén. Si hay «cierre», acaba con esa idea.', '', 'Datos:', JSON.stringify({ anuncios: data }, null, 1), '', 'Responde solo con este JSON:', JSON.stringify({ app: 'gestor-disenos', kind: 'anuncios', anuncios: [{ id: 'el mismo', titulo: '…', texto: '…' }] }, null, 1)].join('\n');
}
export function readAds(text) {
  const s = String(text || ''), i = s.indexOf('{'), j = s.lastIndexOf('}');
  try { const o = JSON.parse(s.slice(i, j + 1)); return Array.isArray(o.anuncios) ? o.anuncios.filter((x) => a.getPost(x?.id) && [x.titulo, x.texto].some((y) => typeof y === 'string' && y.trim())) : null; } catch { return null; }
}
export function claudeAds(ids, done) {
  const list = ids.map(a.getPost).filter((p) => p && p.state === 'borrador' && a.productOf(p));
  if (!list.length) return toast('Solo se escriben los que están por publicar.');
  const back = h('textarea', { class: 'inp', rows: 5, placeholder: 'Pega aquí lo que responda Claude', 'aria-label': 'Respuesta de Claude' });
  const s = openSheet('Anuncios con Claude', () => [
    h('h3', { style: 'margin-top:0' }, '1. Llévaselo a Claude'),
    h('p', { class: 'muted' }, `Pide ${plural(list.length, 'anuncio', 'anuncios')}, con el máximo de letras de cada sitio. No lleva precios, costes, notas ni nombres vuestros.`),
    h('button', { class: 'btn block primary', onclick: async () => { if (await copyText(askAds(list))) toast('Copiado. Pégalo en un chat con Claude.'); } }, icon('copy'), 'Copiar el encargo'),
    h('h3', {}, '2. Trae la respuesta'), back,
    h('button', { class: 'btn block', onclick: () => {
      const r = readAds(back.value);
      if (!r?.length) return toast('No es la respuesta que se esperaba. Copia entero lo que ha escrito Claude, desde la primera llave hasta la última.', { ms: 8000 });
      const undo = st.batch(() => { for (const x of r) { const t = a.siteOf(a.getPost(x.id).site)?.title === 0 ? '' : String(x.titulo || '').trim(), b = String(x.texto || '').trim(); a.postsDb.update(x.id, { ...(t ? { title: t } : {}), ...(b ? { text: b } : {}) }); } });
      s.close(); done?.(); nav.rerender(); undoToast(`${plural(r.length, 'anuncio escrito', 'anuncios escritos')}. Léelo${r.length === 1 ? '' : 's'} antes de publicar`, () => { undo(); done?.(); });
    } }, 'Cargar la respuesta')]);
}

// ── Elegir productos y sitios ──────────────────────────────
const sellable = () => st.works().filter((w) => !w.dest && !st.isPersonal(w)).flatMap((w) => st.variantsOf(w.id)).filter((v) => !['Pausada', 'Retirada'].includes(v.state) && !(st.counted(v) && st.freeOf(v) <= 0));
export function pickAds(vids = null) {
  const sites = new Set(a.liveSites().length === 1 ? [a.liveSites()[0].id] : []), on = new Set(vids || []);
  let query = '', busy = false;
  const list = vids ? vids.map(st.getVariant).filter(Boolean) : sellable();
  if (!list.length) return toast('No hay productos que se puedan anunciar.');
  const go = h('button', { class: 'btn block primary', style: 'position:sticky;bottom:0' });
  const plan = () => [...on].flatMap((id) => [...sites].filter((x) => !a.livePost(id, x)).map((x) => [id, x]));
  const paint = () => { const n = plan().length; go.disabled = !n; go.textContent = n ? `Preparar ${plural(n, 'anuncio', 'anuncios')}` : !sites.size ? 'Elige dónde' : on.size ? 'Ya están todos' : 'Elige productos'; };
  go.onclick = () => {
    if (busy) return; busy = true;
    const made = []; const undo = st.batch(() => { for (const [id, x] of plan()) made.push(a.addPost(id, x).id); });
    s.close(); tab = 'borrador'; only = '';
    if (made.length === 1) { nav.rerender(); openAd(made[0]); } else { nav.setTab('ads'); undoToast(plural(made.length, 'anuncio preparado', 'anuncios preparados'), undo); }
  };
  const s = openSheet(vids?.length === 1 ? 'Anunciarlo en…' : 'Preparar anuncios', () => {
    const box = h('div', { class: 'list' }), q = h('input', { type: 'search', placeholder: 'Buscar un producto…', value: query, autocomplete: 'off' });
    const fill = () => { const t = st.norm(query); setKids(box, list.map((v) => ({ v, w: st.getWork(v.workId) })).filter(({ v, w }) => !t || st.norm(`${v.code} ${w.name} ${v.supportName}`).includes(t)).slice(0, 150).map(({ v, w }) => {
      const has = a.postsOf(v.id).filter((p) => p.state !== 'retirado').map((p) => a.siteName(p.site));
      return h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: on.has(v.id), style: 'width:22px;height:22px;flex:none', onchange: (e) => { if (e.target.checked) on.add(v.id); else on.delete(v.id); paint(); } }),
        h('span', { class: 'ficon' }, h('span', { class: 'ph' }, icon('image')), (st.ownPhotos(v.id)[0] || st.coverOf(w)) ? thumbImg(st.ownPhotos(v.id)[0] || st.coverOf(w)) : null),
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${st.workTitle(w)} · ${v.supportName}`), h('div', { class: 'row-sub' }, [v.code, st.rangeText(v) || 'sin precio', has.length ? `ya en ${has.join(', ')}` : ''].filter(Boolean).join(' · '))));
    })); };
    q.addEventListener('input', () => { query = q.value; fill(); });
    fill(); paint();
    return [
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Dónde'), chips(a.liveSites().map((x) => [x.id, x.name]), [...sites], (l) => { sites.clear(); l.forEach((x) => sites.add(x)); s.refresh(); }, { multi: true })),
      a.liveSites().filter((x) => sites.has(x.id) && x.warn).map((x) => h('div', { class: 'note-box' }, x.warn, x.link ? [' ', h('a', { href: x.link, target: '_blank', rel: 'noopener noreferrer' }, 'Ver las normas')] : null)),
      vids?.length === 1 ? null : [h('div', { class: 'search' }, icon('search'), q), box], go];
  });
}
// En la ficha del producto: en qué sitios está.
export function adsBlock(vid, refresh) {
  const posts = a.postsOf(vid), mine = (s) => posts.find((p) => p.site === s.id && p.state !== 'retirado');
  return [a.liveSites().map((s) => {
    const p = mine(s), al = p && a.alertOf(p);
    return h('button', { class: 'row srow', style: 'margin-bottom:6px', onclick: () => openAd((p || a.addPost(vid, s.id)).id, { onClose: refresh }) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, s.name),
      h('div', { class: 'row-sub' + (al ? ' bad' : '') }, al ? al.why : !p ? 'Preparar el anuncio' : p.state === 'borrador' ? (p.when ? `Para el ${day(p.when)}` : 'Preparado, sin publicar') : `Publicado el ${day(p.at)}`)), icon('chevron'));
  }), h('p', { class: 'hint' }, 'La app prepara el texto y las fotos de cada sitio. Publicarlo lo hacéis vosotros.')];
}
export const adsNow = (vid) => a.postsOf(vid).filter((p) => p.state === 'publicado').map((p) => a.siteName(p.site)).join(', ');

// ── La pestaña ─────────────────────────────────────────────
let tab = 'borrador', only = '', search = '';
const ALERT = { retirar: 'Quitarlo', precio: 'Cambiar el precio', repasar: 'Mirar si sigue' };
export function adRow(p, { queue = [], buttons = true } = {}) {
  const v = a.productOf(p), al = a.alertOf(p), x = v && view(p), bad = p.state === 'borrador' && x ? problems(p, x) : [], pic = x?.photos[0] || (v && st.coverOf(st.getWork(v.workId)));
  const sub = al ? `${ALERT[al.t]}: ${al.why}` : p.state === 'borrador' ? [p.when ? `para el ${day(p.when)}` : '', bad[0] || 'listo para publicar'].filter(Boolean).join(' · ') : p.state === 'publicado' ? `desde el ${day(p.at)}` : `del ${day(p.at)} al ${day(p.end)}`;
  return h('div', { class: 'row crow', 'data-pick': 'a:' + p.id }, h('button', { class: 'crow-main', onclick: () => openAd(p.id, { queue }) },
    h('span', { class: 'ficon', style: 'margin-left:10px' }, h('span', { class: 'ph' }, icon('image')), pic ? thumbImg(pic) : null),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, a.postName(p)), h('div', { class: 'row-sub' + (al || bad.length ? ' bad' : '') }, `${a.siteName(p.site)} · ${sub}`))),
    buttons && al ? alertButtons(p, al) : p.state === 'borrador' ? null : !nil(p.pub?.price) && a.siteOf(p.site)?.sale ? h('b', {}, st.fmtMoney(p.pub.price)) : null);
}
export function adsCsv() {
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`, n = (x) => (nil(x) ? '' : String(x).replace('.', ','));
  return '\ufeff' + [['Producto', 'Código', 'Sitio', 'Situación', 'Publicado el', 'Retirado el', 'Precio', 'Idioma', 'Título', 'Enlace', 'Notas'].map(q).join(';'), ...a.allPosts().filter((p) => p.at).map((p) => [q(a.postName(p)), q(p.code), q(a.siteName(p.site)), q(a.POST_STATES.find((y) => y[0] === p.state)?.[1]), q(p.at), q(p.end), n(p.pub?.price), q(LANG_NAME[p.pub?.lang || p.lang]), q(p.pub?.title), q(p.url), q(p.notes)].join(';'))].join('\r\n');
}
export function renderAds(main) {
  const all = a.allPosts(), alerts = a.adAlerts(), count = (k) => all.filter((p) => p.state === k).length;
  const used = a.adSites().filter((s) => all.some((p) => p.site === s.id)), t = st.norm(search);
  if (only && !used.some((s) => s.id === only)) only = '';
  const q = h('input', { type: 'search', placeholder: 'Buscar un anuncio…', value: search, autocomplete: 'off' }), box = h('div');
  const fill = () => {
    const k = st.norm(search), l = all.filter((p) => p.state === tab && (!only || p.site === only) && (!k || st.norm([a.postName(p), p.code, a.siteName(p.site), p.title, p.text, p.notes].join(' ')).includes(k)));
    l.sort((x, y) => (tab === 'borrador' ? String(x.when || '9999').localeCompare(String(y.when || '9999')) || (x.c || 0) - (y.c || 0) : tab === 'publicado' ? !!a.alertOf(y) - !!a.alertOf(x) || String(y.at).localeCompare(String(x.at)) : String(y.end).localeCompare(String(x.end))));
    const ids = l.map((p) => p.id), none = { borrador: ['No hay anuncios por publicar.', 'Elige los productos y los sitios, y salen con su texto, su precio y sus fotos a medida.'], publicado: ['Todavía no hay nada publicado.', 'Al marcar un anuncio como publicado se queda apuntado aquí, y la app avisa si se vende o cambia de precio.'], retirado: ['No hay ninguno retirado.', 'Aquí quedan los que ya no están publicados.'] }[tab];
    setKids(box, l.length ? h('div', { class: 'list' }, l.map((p, i) => adRow(p, { queue: tab === 'borrador' ? ids.slice(i + 1) : [] }))) : k ? h('p', { class: 'muted' }, 'Ninguno coincide.') : h('div', { class: 'empty' }, icon('msg'), h('p', {}, h('b', {}, none[0])), h('p', {}, none[1])));
  };
  q.addEventListener('input', () => { search = q.value; fill(); });
  main.replaceChildren(h('div', {},
    h('div', { class: 'btn-row', style: 'margin-top:12px' }, h('button', { class: 'btn primary', onclick: () => pickAds() }, icon('plus'), 'Preparar anuncios'),
      all.some((p) => p.at) ? h('button', { class: 'btn', onclick: () => download(`anuncios-${st.ymd()}.csv`, adsCsv(), 'text/csv;charset=utf-8') }, icon('download'), 'Registro en CSV') : null,
      h('button', { class: 'btn', onclick: () => nav.openSettings('anuncios') }, icon('gear'), 'Sitios')),
    h('div', { class: 'chips' }, a.POST_STATES.map(([k, n]) => h('button', { class: 'chip' + (tab === k ? ' on' : ''), onclick: () => { tab = k; nav.rerender(); } }, n, count(k) ? h('span', { class: 'n' + (k === 'publicado' && alerts.length ? ' warn' : '') }, String(count(k))) : null))),
    used.length > 1 ? h('div', { class: 'chips' }, used.map((s) => h('button', { class: 'chip' + (only === s.id ? ' on' : ''), onclick: () => { only = only === s.id ? '' : s.id; nav.rerender(); } }, s.name))) : null,
    all.length > 7 || search ? h('div', { class: 'search', style: 'margin-top:8px' }, icon('search'), q) : null, box));
  fill();
}
export const showAds = (k = 'borrador') => { tab = k; only = ''; search = ''; nav.setTab('ads'); };

// ── Ajustes › Anuncios ─────────────────────────────────────
export function adsPage() {
  const l = a.adSites(), redraw = () => nav.rerender(), tags = inp({ value: st.S.settings.adTags || '', placeholder: 'ilustracion hechoamano' });
  tags.addEventListener('change', () => st.putSettings({ adTags: tags.value.trim() }));
  const move = (id, i) => { const r = l.map((x) => x.id).filter((x) => x !== id); r.splice(i, 0, id); a.orderSites(r); redraw(); };
  const box = h('div', { class: 'llist' }, l.map((s, i) => h('div', { class: 'litem', style: '--d:0', 'data-site': s.id },
    h('button', { class: 'grip', 'aria-label': `Mover ${s.name}`, title: 'Arrastra para mover', onkeydown: (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); move(s.id, Math.max(0, i + d)); } },
      onpointerdown: (e) => startDrag(e, { box, id: s.id, rows: () => [...box.children].filter((el) => el.dataset.site).map((el) => ({ el, id: el.dataset.site, depth: 0 })), drop: ({ id, index }) => move(id, index) }) }, icon('grip')),
    h('button', { class: 'ltext', onclick: () => siteSheet(s.id) }, h('div', { class: 'row-title' }, s.name), h('div', { class: 'row-sub' }, s.off ? 'Oculto' : [s.title === 0 ? 'sin título' : s.title ? `título ${s.title}` : '', s.text ? `texto ${s.text}` : '', s.photos ? `${s.photos} fotos` : ''].filter(Boolean).join(' · ') || 'sin límites puestos')), icon('chevron'))));
  const fresh = inp({ placeholder: 'Etsy, Facebook, Pinterest…', 'aria-label': 'Añadir un sitio' }), add = () => { const n = fresh.value.trim(); if (!n) return; if (l.some((x) => st.norm(x.name) === st.norm(n))) return toast('Ese sitio ya está'); const id = a.addSite(n); redraw(); siteSheet(id); };
  fresh.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  return h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Dónde publicáis. De cada sitio se puede cambiar todo: lo que admite, cómo acaba el texto y cada cuánto repasarlo.'), box,
    h('div', { class: 'inline', style: 'margin:10px 0 14px' }, fresh, h('button', { class: 'btn', onclick: add }, 'Añadir')),
    field('Etiquetas vuestras', tags, 'Van siempre las primeras donde se usan hashtags. Las demás salen de la temática y del producto'));
}
function siteSheet(id) {
  const s = openSheet('', (sh) => {
    const x = a.siteOf(id);
    if (!x) { setTimeout(() => s.close(), 0); return []; }
    sh.title.textContent = x.name;
    const put = (k, v, again) => { a.putSite(id, { [k]: v }); if (again) s.refresh(); };
    const text = (k, p = {}) => { const i = inp({ value: x[k] || '', ...p }); i.addEventListener('change', () => { if (k === 'name' && !i.value.trim()) { i.value = x.name; return; } put(k, i.value.trim(), k === 'name'); }); return i; };
    const int = (k, zero) => { const i = numInput(x[k] ?? ''); i.addEventListener('change', () => { const n = num(i.value); put(k, n === null || isNaN(n) || n < 0 ? null : zero || n ? Math.round(n) : null); }); return i; };
    const foot = h('textarea', { class: 'inp', rows: 2 }, x.foot || ''); foot.addEventListener('change', () => put('foot', foot.value.trim()));
    const used = a.allPosts().filter((p) => p.site === id).length;
    return [
      toggle('A la vista', !x.off, 'Apagado, no se ofrece ni avisa', (on) => put('off', !on)),
      field('Nombre', text('name')), field('Cómo acaba el texto', foot, 'Envío, recogida en mano, cómo pedirlo…'),
      toggle('Es un anuncio de venta', !!x.sale, 'Lleva precio, y la app avisa al venderse y si cambia el precio', (on) => put('sale', on, true)),
      toggle('Poner el precio en el texto', !!x.showPrice, null, (on) => put('showPrice', on)),
      field('Canal de venta', select([['', 'Ninguno'], ...[...new Set([...(st.S.settings.channels || []), x.channel].filter(Boolean))].map((c) => [c, c])], x.channel || '', { onchange: (e) => put('channel', e.target.value) }), 'De ahí salen sus descuentos, y ahí se apuntan las ventas'),
      field('Idioma', select(LANGS, x.lang, { onchange: (e) => put('lang', e.target.value) })),
      field('Forma de las fotos', select(a.SHAPES, x.shape || '', { onchange: (e) => put('shape', e.target.value) })),
      h('div', { class: 'grid2' }, field('Letras del título', int('title', true), '0: no lleva título. Vacío: sin límite'), field('Letras del texto', int('text')), field('Fotos', int('photos')), field('Hashtags', int('tags', true), '0: ninguno')),
      x.about ? h('p', { class: 'hint' }, x.about) : null,
      x.sale ? field('Mirar si sigue puesto', select([[0, 'No avisar'], [15, 'Cada 15 días'], [30, 'Cada mes'], [60, 'Cada dos meses'], [90, 'Cada tres meses']], x.review || 0, { onchange: (e) => put('review', +e.target.value) })) : null,
      field('Dirección para publicar', text('url', { type: 'url' })), x.warn ? h('div', { class: 'note-box' }, x.warn, x.link ? [' ', h('a', { href: x.link, target: '_blank', rel: 'noopener noreferrer' }, 'Ver las normas')] : null) : null,
      a.isFactory(id) ? h('p', { class: 'hint' }, 'Los límites se consultaron el 1 de enero de 2027. Si el sitio los cambia, ponlos aquí.')
        : h('button', { class: 'btn small danger', onclick: async () => { if (used && !(await confirmSheet('¿Quitar este sitio?', `Tiene ${plural(used, 'anuncio', 'anuncios')} en el registro. Se quedan apuntados, pero sin avisos.`, { ok: 'Quitar', danger: true }))) return; a.putSite(id, { gone: true }); s.close(); nav.rerender(); } }, icon('trash'), 'Quitar'),
    ];
  }, { onClose: () => nav.rerender() });
}

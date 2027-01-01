// Anuncios y publicaciones: los datos. La app prepara el texto y las fotos de cada sitio y apunta lo que está publicado;
// publicar lo hacéis vosotros en cada sitio. Las pantallas están en publicar.js.
// Cada anuncio es de un producto en un sitio: { variantId, site, lang, title, text, price, photos, state, when, at, seen, url, end, pub }
//   · title, text, price y photos vacíos (null) = lo propone la app y va al día con la ficha
//   · al publicarlo se guarda lo que se publicó (pub) y deja de cambiar solo
import * as st from './store.js';
import { crud } from './ledger.js';

const S = () => st.S;
const nil = (x) => x === null || x === undefined || x === '';
export const postsDb = crud('posts', () => ({ variantId: '', workId: '', name: '', code: '', site: '', lang: '', title: null, text: null, price: null, photos: null, fit: '', state: 'borrador', when: '', at: '', seen: '', url: '', end: '', pub: null, hist: [], notes: '' }));
export const POST_STATES = [['borrador', 'Por publicar'], ['publicado', 'Publicado'], ['retirado', 'Retirado']];

// ── Los sitios ─────────────────────────────────────────────
// title, text, photos, tags: lo máximo que admite (0 = sin título; null = sin límite conocido). min: lo mínimo.
// sale: es un anuncio de venta (si no, es una publicación: no hay que retirarla al vender ni cambiarle el precio).
// Límites consultados el 1 de enero de 2027; las fuentes están en el README. Se cambian en Ajustes › Anuncios.
export const SHAPES = [['', 'Como está la foto'], ['4:5', 'Vertical 4:5'], ['1:1', 'Cuadrada'], ['9:16', 'Historia 9:16']];
const FACTORY = [
  { id: 'insta', name: 'Instagram', title: 0, text: 2200, photos: 20, tags: 5, shape: '4:5', sale: false, channel: 'Venta directa', url: 'https://www.instagram.com/', showPrice: true, foot: 'Si te gusta, escríbenos por mensaje.' },
  { id: 'walla', name: 'Wallapop', title: 50, minTitle: 3, text: 640, minText: 10, photos: 10, tags: 0, shape: '', sale: true, channel: 'Wallapop', url: 'https://es.wallapop.com/',
    warn: 'Las condiciones de Wallapop distinguen entre particulares y profesionales: la cuenta normal es para uso personal, sin fines comerciales. Para vender como tienda está la cuenta profesional.' },
  { id: 'vinted', name: 'Vinted', title: 100, minTitle: 5, text: 2000, minText: 10, photos: 20, tags: 0, shape: '', sale: true, channel: 'Vinted', url: 'https://www.vinted.es/', strict: true,
    warn: 'Las normas de Vinted no dejan vender artículos hechos a mano para venderlos, ni con cuenta normal ni con cuenta Pro: solo un número reducido de piezas únicas en la cuenta normal. Pueden quitar el anuncio o cerrar la cuenta.', link: 'https://www.vinted.es/catalog-rules' },
  { id: 'mila', name: 'Milanuncios', title: 70, text: 500, photos: 9, tags: 0, shape: '', sale: true, channel: 'Venta directa', url: 'https://www.milanuncios.com/', about: 'El máximo de letras es aproximado: Milanuncios no lo publica.' },
];
const cfg = () => S().settings.adSites || {};
export const adSites = () => {
  const c = cfg(), own = Object.entries(c).filter(([id, x]) => x.own && !x.gone && !FACTORY.some((f) => f.id === id)).map(([id, x]) => ({ id, title: null, text: null, photos: null, tags: 0, shape: '', sale: true, channel: '', url: '', ...x }));
  return [...FACTORY.map((f) => ({ ...f, ...(c[f.id] || {}) })), ...own].map((x, i) => ({ review: x.sale ? 60 : 0, lang: 'es', foot: '', warn: '', ...x, ord: x.ord ?? i })).sort((a, b) => a.ord - b.ord);
};
export const siteOf = (id) => adSites().find((x) => x.id === id) || null;
export const liveSites = () => adSites().filter((x) => !x.off);
export const siteName = (id) => siteOf(id)?.name || 'un sitio quitado';
export const putSite = (id, patch) => st.putSettings({ adSites: { ...cfg(), [id]: { ...(cfg()[id] || {}), ...patch } } });
export const addSite = (name) => { const id = 's' + st.uid(); putSite(id, { own: true, name, ord: adSites().length }); return id; };
export const orderSites = (ids) => st.putSettings({ adSites: { ...cfg(), ...Object.fromEntries(ids.map((id, i) => [id, { ...(cfg()[id] || {}), ord: i }])) } });
export const isFactory = (id) => FACTORY.some((f) => f.id === id);

// ── Los anuncios ───────────────────────────────────────────
export const getPost = (id) => postsDb.get(id);
export const productOf = (p) => { const v = st.getVariant(p.variantId), w = v && st.getWork(v.workId); return v && w && !w.trashed ? v : null; };
export const postName = (p) => { const v = productOf(p); return v ? [st.workTitle(st.getWork(v.workId)), v.supportName].filter(Boolean).join(' · ') : p.name || p.code || 'Producto eliminado'; };
// Un borrador de un producto que ya no está no sirve; uno publicado sí, para acordarse de quitarlo.
export const allPosts = () => st.alive(S().posts).filter((p) => p.state !== 'borrador' || productOf(p));
export const postsOf = (vid) => allPosts().filter((p) => p.variantId === vid);
export const livePost = (vid, site) => postsOf(vid).find((p) => p.site === site && p.state !== 'retirado') || null;
export function addPost(vid, site, data = {}) {
  const old = livePost(vid, site);
  if (old) return old;
  const v = st.getVariant(vid), w = st.getWork(v.workId);
  return postsDb.add({ variantId: vid, workId: v.workId, code: v.code, name: [st.workTitle(w), v.supportName].filter(Boolean).join(' · '), site, lang: siteOf(site)?.lang || 'es', ...data });
}

// El precio de hoy en ese sitio, con IVA y con el descuento que toque. Con variantes, el más bajo; to, el más alto si cambia.
export function priceNow(v, site) {
  const ch = siteOf(site)?.channel || null;
  const one = (price) => (nil(price) ? null : st.priceGross(st.cutPrice({ ...v, price, opts: [] }, ch)));
  const l = (st.hasOpts(v) ? st.combosOf(v).map((c) => one(c.price)) : [one(v.price)]).filter((x) => !nil(x)).map((x) => st.round(x)).sort((a, b) => a - b);
  return l.length ? { from: l[0], to: l[l.length - 1] } : null;
}
// Por qué ya no se puede vender, o ''.
export function goneWhy(p) {
  const v = productOf(p);
  if (!v) return 'el producto ya no está en la app';
  const w = st.getWork(v.workId);
  if (w.dest === 'vendida') return 'ya está vendido';
  if (w.dest) return 'el diseño ya tiene destino';
  if (st.isPersonal(w)) return 'el diseño es personal';
  if (v.state === 'Retirada') return 'el producto está retirado';
  if (v.state === 'Pausada') return 'el producto está en pausa';
  if (st.counted(v) && st.freeOf(v) <= 0) return 'no queda ninguno';
  return '';
}
const DAY = 864e5, at = (d) => Date.parse(d + 'T12:00:00Z');
export const ageOf = (p) => (p.at ? Math.max(0, Math.round((at(st.ymd()) - at([p.at, p.seen].filter(Boolean).sort().pop())) / DAY)) : null);
// Lo que hay que hacer con un anuncio publicado: { t: retirar | precio | repasar, why, price }
export function alertOf(p) {
  const s = siteOf(p.site);
  if (p.state !== 'publicado' || !s || s.off || !s.sale) return null;
  const why = goneWhy(p);
  if (why) return { t: 'retirar', why };
  const now = nil(p.price) ? priceNow(productOf(p), p.site)?.from ?? null : +p.price;
  if (now !== null && !nil(p.pub?.price) && Math.abs(now - p.pub.price) > 0.004) return { t: 'precio', why: `pone ${st.fmtMoney(p.pub.price)} y ahora vale ${st.fmtMoney(now)}`, price: now };
  if (+s.review > 0 && ageOf(p) >= +s.review) return { t: 'repasar', why: `hace ${ageOf(p)} días que no se mira` };
  return null;
}
export const adAlerts = () => allPosts().map((p) => ({ p, a: alertOf(p) })).filter((x) => x.a);
export const dueDrafts = () => allPosts().filter((p) => p.state === 'borrador' && p.when && p.when <= st.ymd());
export const adsCount = () => adAlerts().length + dueDrafts().length;

// Publicarlo: se queda con lo que se publicó. Devolver a la venta uno retirado apunta otra vez, y la anterior queda en hist.
export function publish(id, pub, { date = st.ymd(), url } = {}) {
  const p = getPost(id);
  postsDb.update(id, { state: 'publicado', at: date, seen: '', end: '', when: '', pub: { ...pub, lang: p.lang }, title: pub.title, text: pub.text, photos: pub.photos, ...(url === undefined ? {} : { url }), hist: p.at ? [...(p.hist || []), { at: p.at, end: p.end || date }] : p.hist || [] });
}
export const retire = (id) => postsDb.update(id, { state: 'retirado', end: st.ymd() });
export const seen = (id) => postsDb.update(id, { seen: st.ymd() });
export const repriced = (id, price) => postsDb.update(id, { pub: { ...(getPost(id).pub || {}), price }, seen: st.ymd() });
export const undoOf = (id) => { const was = st.clone(getPost(id)); return () => postsDb.restore(was); };

// Idiomas de la web: castellano (el de partida), catalán e inglés. Aquí se decide qué se lee en cada idioma y qué
// falta por traducir. Manda lo que escribís vosotros; si no hay nada escrito, vale la traducción de fábrica (textos.js)
// mientras no hayáis cambiado el castellano; y si tampoco, se ve en castellano.
//   · textos de las páginas: colección «web», { id, es, ca, en }
//   · palabras de los productos (materiales, colores, secciones…): la misma colección, con id «voc.…»
//   · diseños: descEs, descCa, descEn, y nameCa y nameEn si el nombre cambia de idioma
import * as st from './store.js';
import { TEXTS, FIXED, WORDS } from './textos.js';

export const LANGS = [['es', 'Castellano'], ['ca', 'Català'], ['en', 'English']];
export const LANG_NAME = { es: 'castellano', ca: 'catalán', en: 'inglés' };
export const OTHERS = ['ca', 'en'];
const at = (lang) => OTHERS.indexOf(lang);
export const DESC = { es: 'descEs', ca: 'descCa', en: 'descEn' };
export const NAME = { ca: 'nameCa', en: 'nameEn' };

// ── Textos de las páginas ──────────────────────────────────
export const defText = (id, lang) => TEXTS[id]?.[at(lang)] || '';
export function pageText(id, lang, def) {
  const r = st.webText(id);
  if (lang === 'es') return r?.es || def;
  return r?.[lang] || (r?.es ? r.es : defText(id, lang) || def);
}
export function lacksText(id, lang) { const r = st.webText(id); return !r?.[lang] && (!!r?.es || !defText(id, lang)); }
// El castellano cambió después de traducirlo.
export const staleText = (id, lang) => !!st.webText(id)?.old?.includes(lang);

// ── Lo fijo de la web ──────────────────────────────────────
export const tr = (s, lang) => (lang === 'es' ? s : FIXED[s]?.[at(lang)] || s);
export const money = (n, lang) => (lang === 'en' && n !== null && n !== undefined && n !== '' ? (n < 0 ? '−' : '') + '€' + Math.abs(+n).toFixed(2) : st.fmtMoney(n));

// ── Palabras de los productos ──────────────────────────────
const index = new Map();
for (const src of [FIXED, WORDS]) for (const [k, x] of Object.entries(src)) index.set(st.norm(k), x);
const hash = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = (Math.imul(x, 33) ^ s.charCodeAt(i)) >>> 0; return x.toString(36); };
export const wordId = (s) => 'voc.' + hash(st.norm(s));
// Una medida, una talla o un número se leen igual en todos los idiomas.
const plain = (s) => !/\p{L}{3,}/u.test(String(s).replace(/\b(cm|mm|kg|ml|XXS|XXL|XXXL)\b/gi, ''));
const one = (s, lang) => { const r = st.webText(wordId(s)); return r?.[lang] || index.get(st.norm(s))?.[at(lang)] || ''; };
const low = (s, like) => (/^\p{Ll}/u.test(like) && !/^\p{Lu}{2}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
// La traducción, o '' si falta. «Azul, verde y rojo» se traduce palabra a palabra.
export function wordFor(s, lang) {
  const t = String(s ?? '').trim();
  if (!t || lang === 'es' || plain(t)) return t;
  const whole = one(t, lang);
  if (whole) return low(whole, t);
  const parts = t.split(/(,\s*|\s+y\s+|\s*\/\s*)/);
  if (parts.length < 3) return '';
  const out = parts.map((p, i) => (i % 2 ? (/y/.test(p) ? { ca: ' i ', en: ' and ' }[lang] : p) : plain(p) ? p : one(p, lang) && low(one(p, lang), p)));
  return out.every((x) => x !== '' && x !== undefined) ? out.join('') : '';
}
export const word = (s, lang) => wordFor(s, lang) || String(s ?? '');
export const setWord = (s, x) => st.setWebText(wordId(s), { es: String(s).trim(), ca: x.ca ?? st.webText(wordId(s))?.ca ?? '', en: x.en ?? st.webText(wordId(s))?.en ?? '' });

// ── Diseños y productos ────────────────────────────────────
export const descOf = (w, lang) => w?.[DESC[lang]] || '';
export const nameOf = (w, lang) => (lang !== 'es' && w[NAME[lang]]) || st.workTitle(w);
export function titleOf(w, v, lang = 'es') {
  const own = String(v.shop?.title || '').trim();
  if (own) return (lang !== 'es' && String(v.shop[{ ca: 'titleCa', en: 'titleEn' }[lang]] || '').trim()) || own;
  if (st.variantsOf(w.id).length === 1 || v.support === 'ORI') return nameOf(w, lang);
  return `${nameOf(w, lang)} · ${word(v.supportName, lang)}${v.label ? ' ' + word(v.label, lang) : ''}`;
}
// Todas las palabras de un producto que lee el cliente (p: lo que devuelve product() en shop.js).
export const wordsOf = (p) => {
  const opts = p.opciones || [], joined = new Set(opts.map((o) => o.valores.join(', ')));   // «Azul, verde» ya va palabra a palabra
  const t = p.titulo.includes(' · ');
  return [t ? p.soporte : '', t ? p.variante : '', p.material, p.acabado, p.composicion, p.cuidados, p.medidas, p.tallas, p.colores].filter((x) => !joined.has(x))
    .concat(opts.flatMap((o) => [o.nombre, ...o.valores])).map((x) => String(x || '').trim()).filter((x, i, l) => x && !plain(x) && l.indexOf(x) === i);
};
export function allWords(products) {
  const m = new Map();
  for (const p of products) for (const x of wordsOf(p)) if (!m.has(st.norm(x))) m.set(st.norm(x), x);
  return [...m.values()].sort((a, b) => a.localeCompare(b, 'es'));
}

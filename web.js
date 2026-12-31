// Pestaña Web: la web de la tienda dentro del gestor. Las páginas salen de site-pages.js; los productos, de las
// fichas marcadas «Vender en la web»; los textos y las fotos que cambiáis se guardan con el resto de los datos
// (Drive › Tienda, con las mismas copias de seguridad). Es una vista privada: no la ve nadie de fuera.
import * as st from './store.js';
import * as g from './google.js';
import { LANGS, OTHERS, LANG_NAME, pageText, defText, lacksText, staleText, tr, money, word, wordFor, setWord, allWords, DESC } from './idiomas.js';
import { openWriter, wordGaps } from './redactar.js';
import { CSS, BOLA, PIE, PAGES } from './site-pages.js';
import { shopVariants, shopOf, product, checkShop, shopSheet, sectionName, shopPhotos } from './shop.js';
import { addPhotos } from './files.js';
import { h, icon, badge, chips, inp, field, select, toggle, toast, openSheet, sheets, pickFiles, fmtDateTime, setKids } from './ui.js';

const MENU = [['inicio', 'Inicio'], ['ilustracion', 'Ilustración'], ['ceramica', 'Cerámica'], ['libro', 'Libro'], ['regalos', 'Regalos y packs'], ['proyectos', 'Proyectos'], ['nosotros', 'Nosotros']];
const FONTS = 'https://fonts.googleapis.com/css2?family=Alegreya:wght@700&family=Alegreya+Sans:wght@400;500;700&display=swap';

// ── Huecos de cada página (textos y fotos) ─────────────────
const parsed = new Map();
function slots(page) {
  if (!parsed.has(page)) {
    const d = new DOMParser().parseFromString(page === 'pie' ? PIE : PAGES[page], 'text/html');
    parsed.set(page, {
      texts: [...d.querySelectorAll('[data-t]')].map((e) => ({ id: e.dataset.t, def: e.textContent })),
      photos: [...d.querySelectorAll('[data-f]')].map((e) => ({ id: e.dataset.f, label: e.dataset.l || 'Foto' })),
    });
  }
  return parsed.get(page);
}
const defOf = (id) => slots(id.split('.')[0]).texts.find((t) => t.id === id)?.def || '';
const textOf = (id, lang = 'es') => pageText(id, lang, defOf(id));
// Todos los textos de la web, para traducirlos o rellenar los de Shopify.
export const allTexts = () => [...MENU.map((x) => x[0]), 'pie'].flatMap((p) => slots(p).texts);
const notDone = (id, lang) => lacksText(id, lang) || staleText(id, lang);
const hasGap = (s) => /\[[^\]]+\]/.test(s);
export function progress(page) {
  const { texts, photos } = slots(page);
  return { gaps: texts.filter((t) => hasGap(textOf(t.id))), noPhoto: photos.filter((p) => !st.webPhoto(p.id)), texts, photos, toDo: Object.fromEntries(OTHERS.map((l) => [l, texts.filter((t) => notDone(t.id, l))])) };
}

// ── La pestaña ─────────────────────────────────────────────
export function renderWeb(main) {
  const vs = shopVariants();
  const count = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const row = (id, name) => {
    const p = progress(id);
    const left = [p.gaps.length ? count(p.gaps.length, 'texto por completar', 'textos por completar') : '', p.noPhoto.length ? count(p.noPhoto.length, 'foto por poner', 'fotos por poner') : '', ...OTHERS.map((l) => (p.toDo[l].length ? `${p.toDo[l].length} en ${LANG_NAME[l]}` : ''))].filter(Boolean).join(' · ');
    return h('button', { class: 'row', style: 'margin-bottom:6px', onclick: () => (id === 'pie' ? listSheet('pie') : openSite(id)) },
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, name), h('div', { class: 'row-sub' }, left || 'Completa')), icon('chevron'));
  };
  setKids(main,
    h('div', { class: 'card' },
      h('p', { class: 'muted' }, 'Vuestra web con vuestros productos. Abridla, tocad un texto o una foto y cambiadlo: se guarda en Drive como todo lo demás. Solo la veis vosotros.'),
      h('button', { class: 'btn block primary', onclick: () => openSite('inicio') }, icon('image'), 'Abrir la web')),
    h('div', { class: 'card' }, h('h2', {}, 'Páginas'), MENU.map(([id, name]) => row(id, name)), row('pie', 'Pie de página')),
    languagesCard(vs),
    h('div', { class: 'card' }, h('h2', {}, 'Productos'),
      h('p', {}, vs.length ? `${count(vs.length, 'producto marcado', 'productos marcados')} para la web, ${vs.filter((v) => !checkShop(v).need.length).length} con lo imprescindible.` : 'Todavía no hay ninguno. En la ficha de un producto, marcad «Vender en la web».'),
      h('button', { class: 'btn small', onclick: shopSheet }, icon('link'), 'Enviar a la tienda o traer datos')));
}

// ── Idiomas ────────────────────────────────────────────────
const noDesc = (vs, lang) => [...new Set(vs.map((v) => v.workId))].filter((id) => !st.getWork(id)[DESC[lang]]);
function languagesCard(vs) {
  const words = allWords(vs.map(product)), texts = allTexts();
  const line = ([l, name]) => {
    const t = l === 'es' ? 0 : texts.filter((x) => notDone(x.id, l)).length, d = noDesc(vs, l).length, w = l === 'es' ? 0 : words.filter((x) => !wordFor(x, l)).length;
    const left = [t ? `${t} ${t === 1 ? 'texto' : 'textos'}` : '', d ? `${d} ${d === 1 ? 'descripción' : 'descripciones'}` : '', w ? `${w} ${w === 1 ? 'palabra' : 'palabras'}` : ''].filter(Boolean).join(', ');
    return h('button', { class: 'row', style: 'margin-bottom:6px', 'data-lang': l, onclick: () => langSheet(l) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, name), h('div', { class: 'row-sub' }, left ? 'Falta: ' + left : 'Completo')), icon('chevron'));
  };
  return h('div', { class: 'card' }, h('h2', {}, 'Idiomas'),
    h('p', { class: 'muted' }, 'La web sale en los tres. Las páginas ya vienen traducidas; repasadlas a vuestro gusto.'),
    LANGS.map(line),
    h('div', { class: 'btn-row' }, h('button', { class: 'btn small', onclick: wordsSheet }, icon('list'), 'Palabras de los productos'),
      h('button', { class: 'btn small', onclick: () => openWriter([...new Set(vs.map((v) => v.workId))], { defs: allTexts(), web: true }) }, icon('edit'), 'Traducir con Claude')));
}
function langSheet(lang) {
  let all = false;
  const s = openSheet(LANGS.find((x) => x[0] === lang)[1], () => {
    const vs = shopVariants(), desc = noDesc(vs, lang), again = () => s.refresh(), words = lang === 'es' ? [] : wordGaps().filter((x) => !wordFor(x, lang));
    const texts = allTexts().filter((x) => all || (lang === 'es' ? hasGap(textOf(x.id)) : notDone(x.id, lang)));
    const item = (title, sub, fn) => h('button', { class: 'row', style: 'margin-bottom:6px', onclick: fn }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, title), sub ? h('div', { class: 'row-sub' }, sub) : null), icon('edit'));
    return [
      h('button', { class: 'btn block', onclick: () => { s.close(); openSite('inicio', lang); } }, icon('image'), `Ver la web en ${LANG_NAME[lang]}`),
      desc.length ? [h('h3', {}, 'Sin descripción'), desc.map((id) => item(`${st.getWork(id).code || ''} ${st.workTitle(st.getWork(id))}`.trim(), '', async () => (await import('./work.js')).openWork(id)))] : null,
      words.length ? [h('h3', {}, 'Palabras sin traducir'), words.map((x) => item(x, '', () => editWord(x, again)))] : null,
      h('h3', {}, all ? 'Todos los textos' : lang === 'es' ? 'Textos con algo por completar' : 'Textos por traducir'),
      texts.length ? texts.map((x) => { const t = textOf(x.id, lang); return item(t.length > 90 ? t.slice(0, 90) + '…' : t, lang !== 'es' ? (staleText(x.id, lang) ? 'El castellano cambió después: repásalo' : all ? textOf(x.id).slice(0, 90) : 'Se ve en castellano') : '', () => editText(x.id, again)); }) : h('p', { class: 'muted' }, 'Ninguno.'),
      toggle('Ver todos los textos', all, null, (on) => { all = on; s.refresh(); }),
    ];
  });
}
function editWord(w, after) {
  const s = openSheet('Palabra', () => {
    const box = Object.fromEntries(OTHERS.map((l) => { const el = inp({ value: wordFor(w, l) }); return [l, el]; }));
    return [h('p', {}, h('b', {}, w)), field('Catalán', box.ca), field('Inglés', box.en),
      h('button', { class: 'btn block primary', onclick: () => { setWord(w, { ca: box.ca.value.trim(), en: box.en.value.trim() }); s.close(); after?.(); } }, 'Guardar'),
      h('p', { class: 'hint' }, 'Sirve para todos los productos que la lleven.')];
  });
}
function wordsSheet() {
  const s = openSheet('Palabras de los productos', () => {
    const l = allWords(shopVariants().map(product)).sort((a, b) => OTHERS.every((x) => wordFor(a, x)) - OTHERS.every((x) => wordFor(b, x)));
    return [h('p', { class: 'muted' }, 'Materiales, colores, cuidados y demás palabras de los productos marcados para la web. Las más habituales ya vienen traducidas.'),
      l.length ? h('div', { class: 'list' }, l.map((x) => h('button', { class: 'row', onclick: () => editWord(x, () => s.refresh()) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x), h('div', { class: 'row-sub' }, OTHERS.map((y) => wordFor(x, y) || `falta en ${LANG_NAME[y]}`).join(' · '))), OTHERS.every((y) => wordFor(x, y)) ? null : badge('Falta', 'warn')))) : h('p', {}, 'Todavía no hay productos marcados para la web.')];
  });
}

// ── Editar un texto ────────────────────────────────────────
function editText(id, after) {
  const s = openSheet('Texto', () => {
    const r = st.webText(id), def = defOf(id);
    const area = (key, value, ph) => { const a = h('textarea', { class: 'inp', rows: Math.min(9, 2 + Math.ceil((value || ph).length / 42)), placeholder: ph }); a.value = value; a.dataset.k = key; return a; };
    const es = area('es', r?.es || def, def), tl = Object.fromEntries(OTHERS.map((l) => [l, area(l, r?.[l] || (r?.es ? '' : defText(id, l)), 'Si lo dejas vacío, se ve en castellano')]));
    const back = (l) => (tl[l].value.trim() === defText(id, l) && (es.value.trim() || def) === def ? '' : tl[l].value.trim());
    return [
      field('Castellano', es, hasGap(es.value) ? 'Cambia lo que va entre corchetes' : null), OTHERS.map((l) => field(l === 'ca' ? 'Catalán' : 'Inglés', tl[l], staleText(id, l) ? 'El castellano cambió después: repásalo' : null)),
      h('button', { class: 'btn block primary', onclick: () => {
        const e = es.value.trim(), x = { es: e === def ? '' : e, ca: back('ca'), en: back('en') };
        // Si cambia el castellano y la traducción de fábrica sigue igual, ya no dice lo mismo: queda por repasar.
        for (const l of OTHERS) if (x.es && x[l] === defText(id, l) && !r?.[l]) x[l] = '';
        st.setWebText(id, x);
        s.close(); after?.();
      } }, 'Guardar'),
      r?.prev?.length ? h('details', { class: 'hint' }, h('summary', {}, 'Versiones anteriores'), r.prev.map((p) => h('div', { class: 'imp' },
        h('div', { class: 'row-sub' }, [fmtDateTime(p.at), st.person(p.by)?.name].filter(Boolean).join(' · ')), h('div', {}, p.es || def), OTHERS.map((l) => (p[l] ? h('div', { class: 'muted' }, p[l]) : null)),
        h('button', { class: 'linkbtn', onclick: () => { st.setWebText(id, { es: p.es || '', ca: p.ca || '', en: p.en || '' }); s.close(); after?.(); toast('Versión recuperada'); } }, 'Recuperar')))) : null,
    ];
  });
}

// ── Cambiar una foto ───────────────────────────────────────
function editPhoto(id, label, after) {
  const cur = st.webPhoto(id);
  const done = () => { s.close(); after?.(); };
  const add = async (capture) => {
    const files = await pickFiles('image/*', { capture });
    if (!files.length) return;
    toast('Preparando la foto…');
    if (await addPhotos(files.slice(0, 1), { webSlot: id })) { if (cur) st.trashFile(cur.id); done(); }
  };
  const s = openSheet(label || 'Foto', () => [
    h('button', { class: 'btn block primary', onclick: () => add(false) }, icon('images'), 'Elegir del aparato'),
    h('button', { class: 'btn block', onclick: () => add(true) }, icon('camera'), 'Hacer una foto'),
    h('button', { class: 'btn block', onclick: () => fromWorks(id, cur, done) }, icon('palette'), 'Usar una de vuestras obras'),
    cur ? h('button', { class: 'btn block danger', onclick: () => { st.trashFile(cur.id); done(); toast('Foto quitada. Está en la papelera.'); } }, icon('trash'), 'Quitar la foto') : null,
  ]);
}
function fromWorks(id, cur, done) {
  const s = openSheet('Elegir foto', () => {
    const ws = st.works().filter((w) => st.photosOf(w.id).length);
    if (!ws.length) return h('p', { class: 'muted' }, 'Todavía no hay fotos en las fichas.');
    return ws.map((w) => [h('h3', {}, `${w.code || ''} ${st.workTitle(w)}`.trim()), h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px' }, st.photosOf(w.id).map((f) => {
      const img = h('img', { alt: '', style: 'width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;background:var(--line)' });
      g.thumbURL(f).then((u) => { if (u) img.src = u; });
      return h('button', { style: 'padding:0;border:0;background:none', 'aria-label': `Foto de ${st.workTitle(w)}`, onclick: async () => {
        // Se guarda una copia: si más adelante se borra la obra, la web no pierde la foto.
        try {
          const b = await g.fileBlob(f);
          if (!b) return toast('Esa foto todavía no ha subido desde el otro aparato.');
          if (await addPhotos([new File([b], f.dname || 'foto.jpg', { type: b.type || 'image/jpeg' })], { webSlot: id })) { if (cur) st.trashFile(cur.id); s.close(); done(); }
        } catch (e) { toast('No se ha podido usar: ' + e.message); }
      } }, img);
    }))]);
  });
}

// Lista de lo que hay en una página, con lo pendiente primero.
function listSheet(page, after) {
  const s = openSheet('Textos y fotos', () => {
    const p = progress(page), again = () => { s.refresh(); after?.(); };
    const photos = [...p.photos].sort((a, b) => !!st.webPhoto(a.id) - !!st.webPhoto(b.id));
    const texts = [...p.texts].sort((a, b) => hasGap(textOf(b.id)) - hasGap(textOf(a.id)));
    const item = (title, sub, fn) => h('button', { class: 'row', style: 'margin-bottom:6px', onclick: fn }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, title), h('div', { class: 'row-sub' }, sub)), icon('edit'));
    return [
      photos.length ? h('h3', {}, 'Fotos') : null, photos.map((x) => item(x.label, st.webPhoto(x.id) ? 'Puesta' : 'Por poner', () => editPhoto(x.id, x.label, again))),
      h('h3', {}, 'Textos'), texts.map((x) => { const t = textOf(x.id); return item(t.length > 70 ? t.slice(0, 70) + '…' : t, [hasGap(t) ? 'Por completar' : '', ...OTHERS.map((l) => (lacksText(x.id, l) ? `Falta en ${LANG_NAME[l]}` : staleText(x.id, l) ? `Repasar en ${LANG_NAME[l]}` : ''))].filter(Boolean).join(' · ') || 'Completo', () => editText(x.id, again)); }),
    ];
  });
}

// ── La web ─────────────────────────────────────────────────
let site = null;   // { refresh, close } de la web abierta
export const siteOpen = () => !!site;
export const refreshSite = () => site?.refresh();

const urls = new Map();   // foto entera (o la miniatura, si no hay conexión)
async function bigUrl(f) {
  if (urls.has(f.id)) return urls.get(f.id);
  try { const b = await g.fileBlob(f); if (b) { urls.set(f.id, URL.createObjectURL(b)); return urls.get(f.id); } } catch { /* sin conexión: vale la miniatura */ }
  return g.thumbURL(f);
}

export function openSite(first = 'inicio', start = 'es') {
  if (site) return;
  let page = first, code = null, lang = start, edit = true, ready = false, sig = '';
  const frame = h('iframe', { title: 'Vista de la web', style: 'flex:1;border:0;width:100%;background:#fbf8f1' });
  const bar = h('div', { style: 'display:flex;gap:6px;align-items:center;padding:8px 10px;padding-top:calc(8px + env(safe-area-inset-top));background:var(--card,#fff);color:var(--ink,#222);border-bottom:1px solid var(--line)' });
  // Por debajo de las hojas (50) y por encima de las pestañas (30).
  const el = h('div', { class: 'site-view', style: 'position:fixed;inset:0;z-index:45;display:flex;flex-direction:column;background:#fbf8f1' }, bar, frame);
  const win = () => frame.contentWindow, doc = () => frame.contentDocument;

  function fillBar() {
    const btn = (label, on, fn) => h('button', { class: 'btn small' + (on ? ' primary' : ''), 'aria-pressed': String(on), onclick: fn }, label);
    setKids(bar,
      h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, icon('x')),
      btn('Editar', edit, () => { edit = !edit; fillBar(); draw(true); }),
      h('span', { class: 'seg', role: 'group', 'aria-label': 'Idioma' }, LANGS.map(([l, n]) => h('button', { class: l === lang ? 'on' : '', 'aria-label': n, 'aria-pressed': String(l === lang), onclick: () => setLang(l) }, l.toUpperCase()))),
      h('span', { style: 'flex:1' }),
      h('button', { class: 'btn small', onclick: () => listSheet(code ? 'inicio' : page, () => draw(true)) }, 'Lista'));
  }
  const setLang = (l) => { lang = l; fillBar(); draw(true); }, T = (x) => tr(x, lang), M = (n) => money(n, lang);
  const go = (p, c = null, at = '') => { page = p; code = c; draw(); win().scrollTo(0, 0); if (at) doc().getElementById(at)?.scrollIntoView(); };

  // El precio de hoy y, si hay descuento, el de antes tachado.
  function priceInto(d, el, x, before = '') {
    if (!x || x.precio === null) return el.append(T('Sin precio'));
    if (x.precioAntes) { const o = d.createElement('s'); o.style.cssText = 'opacity:.65;font-weight:400;margin-right:8px'; o.textContent = M(x.precioAntes); el.append(o); }
    el.append(before + M(x.precio));
  }
  // Tarjeta de un producto.
  function card(d, v) {
    const p = product(v), a = d.createElement('a');
    a.href = '#'; a.dataset.p = v.id; a.style.cssText = 'color:inherit;text-decoration:none;display:block';
    const ph = d.createElement('div'); ph.className = 'papel';
    ph.style.cssText = 'width:100%;aspect-ratio:1;background-color:#d3dac6;border-radius:16px 9px 20px 11px/10px 18px 9px 16px;overflow:hidden;display:grid;place-items:center';
    const cover = shopPhotos(v)[0] || null;
    if (cover) g.thumbURL(cover).then((u) => { if (u) { const i = d.createElement('img'); i.src = u; i.alt = ''; i.style.cssText = 'width:100%;height:100%;object-fit:cover'; ph.replaceChildren(i); } }); else ph.textContent = 'Sin foto';
    const t = d.createElement('h3'); t.style.cssText = 'margin:12px 0 0;font-size:20px;font-weight:700'; t.textContent = p.titulos[lang];
    const s = d.createElement('p'); s.style.cssText = 'margin:0;color:#65574a';
    const l = p.variantes?.length ? p.variantes : [p], best = l.filter((x) => x.precio !== null).sort((a, b) => a.precio - b.precio)[0], many = new Set(l.map((x) => x.precio)).size > 1;
    s.append(p.edicionLimitada ? T('Edición limitada') : word(p.material, lang));
    if (s.textContent) s.append(', ');
    priceInto(d, s, best, many ? T('desde') + ' ' : '');
    if (!p.bajoDemanda && p.existencias < 1) s.append(', ' + T('Agotado'));
    a.append(ph, t, s);
    return a;
  }
  // Elegir talla, color…: cambia el precio, y al tocar un color salen primero sus fotos.
  function chooser(d, v, p, { price, gal, pics }) {
    const box = d.createElement('div'), axes = st.axesOf(v), combos = st.combosOf(v), pickd = [...combos[0].vals];
    box.style.cssText = 'display:grid;gap:12px';
    const paint = (i = -1) => {
      let c = combos.find((x) => x.vals.every((y, j) => y === pickd[j]));
      if (!c) { c = combos.find((x) => x.vals[i] === pickd[i]) || combos[0]; pickd.splice(0, pickd.length, ...c.vals); }
      const one = p.variantes[combos.indexOf(c)];
      price.replaceChildren(); priceInto(d, price, one); if (one.existencias === 0) price.append(' · ' + T('agotado'));
      const mine = new Set(st.photosOfCombo(v, c).map((f) => f.val).filter(Boolean));
      if (mine.size) gal.append(...[...pics].sort((a, b) => mine.has(b.dataset.val) - mine.has(a.dataset.val)));
      box.querySelectorAll('button').forEach((b) => { const on = pickd.includes(b.dataset.opt); b.setAttribute('aria-pressed', on); b.style.background = on ? '#33291f' : 'none'; b.style.color = on ? '#fbf8f1' : '#33291f'; });
    };
    axes.forEach((a, i) => {
      const row = d.createElement('div'), t = d.createElement('strong');
      row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center'; t.textContent = word(st.axisName(a.id), lang) + ':'; row.append(t);
      a.values.filter((x) => combos.some((c) => c.vals[i] === st.vid(a, x))).forEach((x) => { const b = d.createElement('button'); b.type = 'button'; b.textContent = word(x.name, lang); b.dataset.opt = st.vid(a, x); b.style.cssText = 'font:inherit;border:2px solid #33291f;border-radius:8px;padding:6px 14px;cursor:pointer'; b.addEventListener('click', () => { pickd[i] = b.dataset.opt; paint(i); }); row.append(b); });
      box.append(row);
    });
    paint();
    return box;
  }
  function productPage(d, v) {
    const p = product(v), w = st.getWork(v.workId), root = d.createElement('section'); root.dataset.prod = '';
    root.style.cssText = 'max-width:1240px;margin:0 auto;padding:40px 20px 72px;box-sizing:border-box;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:40px;align-items:start';
    const el2 = (tag, css, text) => { const e = d.createElement(tag); e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
    const gal = el2('div', 'display:grid;gap:12px'), info = el2('div', 'display:grid;gap:14px;justify-items:start');
    const photos = shopPhotos(v);
    const pics = [];
    photos.forEach((f) => { const i = el2('img', 'width:100%;border-radius:16px 9px 20px 11px;display:block;background:#d3dac6;min-height:160px'); i.alt = ''; bigUrl(f).then((u) => { if (u) i.src = u; }); i.dataset.val = f.val || ''; pics.push(i); gal.append(i); });
    if (!photos.length) gal.append(el2('div', 'aspect-ratio:1;background:#d3dac6;border-radius:16px 9px 20px 11px;display:grid;place-items:center', 'Sin foto'));
    info.append(el2('div', 'color:#65574a', sectionName(p.seccion, lang) || 'Sin sección'), el2('h1', 'margin:0;font:700 44px/1.05 Alegreya,serif', p.titulos[lang]));
    if (p.edicionLimitada) info.append(el2('strong', 'color:#a4573a', p.piezasEdicion ? T('Edición limitada a {n} piezas').replace('{n}', p.piezasEdicion) : T('Edición limitada')));
    const price = el2('div', 'font:700 30px Alegreya,serif');
    priceInto(d, price, p);
    info.append(price);
    if (p.variantes?.length) info.append(chooser(d, v, p, { price, gal, pics }));
    info.append(el2('p', 'margin:0;white-space:pre-line', p.descripcion[lang] || p.descripcion.es || 'Falta la descripción.'));
    for (const [k, x] of [['Medidas', p.medidas], ['Material', p.material], ['Acabado', p.acabado], ['Composición', p.composicion], ['Tallas', p.opciones ? '' : p.tallas], ['Colores', p.opciones ? '' : p.colores], ['Cuidados', p.cuidados]]) if (x) { const r = el2('div', ''); r.append(el2('strong', '', T(k) + ': '), d.createTextNode(word(x, lang))); info.append(r); }
    const out = !p.bajoDemanda && p.existencias < 1, b = el2('button', 'font:inherit;font-weight:700;background:#33291f;color:#fbf8f1;border:0;border-radius:9px 19px 11px 17px;padding:14px 26px;cursor:pointer', T(out ? 'Agotado' : 'Añadir a la cesta'));
    b.disabled = out; b.dataset.aviso = '';
    const m = el2('p', 'margin:0;font-weight:700', T('Vista privada: aquí no se envía ni se compra nada.')); m.dataset.msg = ''; m.hidden = true;
    info.append(b, m);
    if (edit) { const e = el2('button', 'font:inherit;background:none;border:2px dashed #a4573a;color:#33291f;border-radius:8px;padding:10px 16px;cursor:pointer', 'Abrir su ficha en el gestor'); e.dataset.ficha = v.id; info.append(e); }
    root.append(gal, info);
    return root;
  }

  function draw(keep = false) {
    if (!ready) return;
    const d = doc(), y = win().scrollY;
    sig = signature();
    const v = code ? st.getVariant(code) : null;
    if (code && !v) { code = null; page = 'inicio'; }
    // Cabecera
    const nav = MENU.slice(1).map(([id, n]) => `<a href="#" data-go="${id}" style="color:#33291f;text-decoration:none;font-weight:${id === page && !v ? 700 : 500};padding:11px 0">${T(n)}</a>`).join('');
    d.body.innerHTML = `<div class="papel" style="font-family:Alegreya Sans,sans-serif;font-size:19px;line-height:1.5;color:#33291f;background-color:#fbf8f1;overflow-x:clip"><header style="background-color:#fbf8f1;font-size:18px"><div style="max-width:1240px;margin:0 auto;padding:12px 20px;box-sizing:border-box;display:flex;flex-wrap:wrap;gap:4px 24px;align-items:center;justify-content:space-between"><a href="#" data-go="inicio" data-brand style="font:700 27px Alegreya,serif;color:#3f5f73;text-decoration:none;padding:8px 0">[Vuestra marca]</a><span style="display:flex;gap:18px;align-items:center"><span data-fijo role="group" aria-label="Idioma" style="display:flex;gap:2px">${LANGS.map(([l, n]) => `<button type="button" data-idioma="${l}" lang="${l}" aria-label="${n}" aria-pressed="${l === lang}" style="font:inherit;font-size:16px;background:none;border:0;border-bottom:2px solid ${l === lang ? '#a4573a' : 'transparent'};color:#33291f;padding:9px 6px;cursor:pointer;font-weight:${l === lang ? 700 : 400}">${l.toUpperCase()}</button>`).join('')}</span><span style="font-weight:700">Cesta (0)</span></span><nav aria-label="Principal" style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:0 20px">${nav}</nav></div></header><main></main>${PIE}</div>`;
    const main = d.querySelector('main');
    if (v) main.append(productPage(d, v)); else main.innerHTML = PAGES[page];
    // Marca, textos y fotos: siempre como texto, nunca como HTML
    if (st.S.settings.brand) d.querySelectorAll('[data-brand]').forEach((e) => { e.textContent = st.S.settings.brand; });
    d.querySelectorAll('[data-t]').forEach((e) => { const t = textOf(e.dataset.t, lang); if (t !== e.textContent) { e.textContent = t; if (t.includes('\n')) e.style.whiteSpace = 'pre-line'; } if (edit && hasGap(t)) e.dataset.gap = ''; });
    d.querySelectorAll('[data-f]').forEach((e) => {
      const f = st.webPhoto(e.dataset.f);
      e.textContent = f ? '' : edit ? `${e.dataset.l} · tocar para ponerla` : '';
      if (f) bigUrl(f).then((u) => { if (!u) return; const i = d.createElement('img'); i.src = u; i.alt = e.dataset.l; i.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block'; e.style.overflow = 'hidden'; e.style.display = 'block'; e.replaceChildren(i); });
    });
    // Lo fijo que no se escribe a mano: botones, medidas, menú y pie
    if (lang !== 'es') {
      const it = d.createTreeWalker(d.body, 4), ns = [];
      while (it.nextNode()) if (!it.currentNode.parentElement.closest('[data-t], [data-f], [data-fijo], main > section[data-prod], style, script')) ns.push(it.currentNode);
      for (const n of ns) { const x = n.data.trim(), y = T(x); if (x && y !== x) n.data = n.data.replace(x, y); }
      for (const k of ['aria-label', 'placeholder']) d.querySelectorAll(`[${k}]`).forEach((e) => { if (!e.closest('[data-fijo]')) e.setAttribute(k, T(e.getAttribute(k))); });
    }
    // Productos
    const list = shopVariants();
    d.querySelectorAll('[data-prods]').forEach((e) => {
      const sec = e.dataset.prods;
      const vs = sec === 'nuevo' ? [...list].sort((a, b) => (b.c || 0) - (a.c || 0)).slice(0, 4) : list.filter((x) => shopOf(x).sec === sec);
      if (vs.length) e.append(...vs.map((x) => card(d, x)));
      else if ('opt' in e.dataset) { (e.closest('[data-optsec]') || e).hidden = true; }
      else { const p = d.createElement('p'); p.style.cssText = 'margin:0;color:#65574a;grid-column:1/-1'; p.textContent = edit ? 'Aquí saldrán los productos que marquéis con «Vender en la web» en esta sección.' : T('Muy pronto.'); e.append(p); }
    });
    d.querySelectorAll('[data-optsec]').forEach((e) => { if ([...e.querySelectorAll('[data-optsec]')].length && [...e.querySelectorAll('[data-optsec]')].every((x) => x.hidden)) e.hidden = true; });
    d.body.classList.toggle('editar', edit);
    d.documentElement.lang = lang;
    filter('todo'); balls(6); scroll();
    if (keep) win().scrollTo(0, y);
  }
  function filter(k) {
    const d = doc();
    d.querySelectorAll('[data-filtro]').forEach((b) => { const on = b.dataset.filtro === k; b.setAttribute('aria-pressed', on); b.style.background = on ? '#33291f' : '#fbf8f1'; b.style.color = on ? '#fbf8f1' : '#33291f'; });
    d.querySelectorAll('[data-g]').forEach((s) => { s.hidden = k !== 'todo' && s.dataset.g !== k; });
  }
  function balls(n) {
    const d = doc(), box = d.querySelector('[data-bolas]');
    if (!box) return;
    const c = [['#d3dac6', '#3f5f73'], ['#d9bf8c', '#33291f'], ['#c48a6a', '#33291f'], ['#87915f', '#33291f']];
    box.style.gridTemplateColumns = `repeat(${n === 12 ? 4 : 3}, minmax(0, 1fr))`;
    box.innerHTML = Array.from({ length: n }, (_, i) => { const [a, b] = c[(i + Math.floor(i / 4)) % 4]; return BOLA.replaceAll('__C__', a).replaceAll('__D__', b); }).join('');
    d.querySelector('[data-packn]').textContent = n;
    d.querySelectorAll('[data-pack]').forEach((b) => { const on = +b.dataset.pack === n; b.setAttribute('aria-pressed', on); b.style.background = on ? '#fbf8f1' : '#a4573a'; b.style.color = on ? '#33291f' : '#fbf8f1'; });
  }
  // El libro: la fachada se dibuja según se baja.
  function scroll() {
    const d = doc(), caps = [...d.querySelectorAll('[data-cap]')];
    if (!caps.length) return;
    const line = win().innerHeight * 0.62, r = caps.map((c) => c.getBoundingClientRect()), lim = (x) => Math.max(0, Math.min(1, x));
    let n = 0;
    r.forEach((b, i) => { if (b.top <= line) n = i; });
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vals = {
      falta: 1 - (n > 0 || still ? 1 : lim(0.04 + (line - r[0].top) / (r[0].height * 0.9))),
      avance: Math.round(lim((line - r[0].top) / (r[r.length - 1].bottom - r[0].top)) * 100) + '%',
      etapa: T(['Lápiz', 'Apuntes', 'Tinta', 'Color', 'Vida', 'Libro'][n]), fondo: ['#efe7d7', '#efe7d7', '#efe7d7', '#d3dac6', '#d3dac6', '#d9bf8c'][n],
      oNotas: +(n === 1), oTinta: +(n >= 2), oColor: +(n >= 3), oVida: +(n >= 4), oLibro: +(n >= 5),
      encaje: n >= 5 ? 'translate(239px, 160px) scale(0.46)' : 'translate(0px, 0px) scale(1)',
    };
    d.querySelectorAll('[data-b]').forEach((e) => { const [k, x] = e.dataset.b.split(':'); e.style.setProperty(k === 'background' ? 'background-color' : k, vals[x]); });
    d.querySelectorAll('[data-bt]').forEach((e) => { e.textContent = vals[e.dataset.bt]; });
  }
  async function onClick(e) {
    const t = e.target.closest ? e.target : e.target.parentElement, at = (s) => t.closest(s);
    const a = at('a, button');
    if (a) e.preventDefault();
    const again = () => draw(true);
    let x;
    if ((x = at('[data-ficha]'))) { const { openVariant } = await import('./work.js'); return openVariant(x.dataset.ficha, again); }
    if ((x = at('[data-idioma]'))) return setLang(x.dataset.idioma);
    if (at('header') && (x = at('[data-go]'))) return go(x.dataset.go);
    if (edit && at('[data-brand]')) return shopSheet();
    if (edit && (x = at('[data-f]'))) return editPhoto(x.dataset.f, x.dataset.l, again);
    if (edit && (x = at('[data-t]'))) return editText(x.dataset.t, again);
    if ((x = at('[data-p]'))) return go(page, x.dataset.p);
    if ((x = at('[data-go]'))) return go(x.dataset.go, null, x.dataset.ancla);
    if ((x = at('[data-ir]'))) return doc().getElementById(x.dataset.ir)?.scrollIntoView({ behavior: 'smooth' });
    if ((x = at('[data-filtro]'))) return filter(x.dataset.filtro);
    if ((x = at('[data-pack]'))) return balls(+x.dataset.pack);
    if ((x = at('[data-aviso]')) || (a?.type === 'submit' && (x = at('form')))) { const m = x.parentElement.querySelector('[data-msg]') || x.querySelector('[data-msg]'); if (m) m.hidden = false; }
  }
  // Solo se vuelve a pintar si ha cambiado algo de lo que se ve (al sincronizar no salta la página).
  const signature = () => JSON.stringify([st.S.settings.brand, st.alive(st.S.web).map((r) => [r.id, r.es, r.ca, r.en]), st.alive(st.S.files).filter((f) => f.webSlot && !f.trashed).map((f) => f.id), shopVariants().map((v) => [product(v), st.photosOf(v.workId).length])]);

  function onPop(e) { if (!e.state?.web && !e.state?.sheet) shut(); }
  function shut() { if (!site) return; site = null; removeEventListener('popstate', onPop); el.remove(); document.body.style.overflow = ''; import('./ui.js').then((m) => m.nav.rerender?.()); }
  function close() { if (history.state?.web) history.back(); else shut(); }

  frame.addEventListener('load', () => {
    const d = doc();
    if (!d || ready) return;
    ready = true;
    d.addEventListener('click', onClick);
    d.addEventListener('submit', (e) => e.preventDefault());
    d.addEventListener('keydown', (e) => { if (edit && (e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-t], [data-f]')) onClick(e); });
    let raf = 0;
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (site) scroll(); }); };
    win().addEventListener('scroll', later, { passive: true });
    win().addEventListener('resize', later);
    draw();
  });
  frame.srcdoc = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><base href="${new URL('./', location.href)}"><link rel="stylesheet" href="${FONTS.replace(/&/g, '&amp;')}"><style>${CSS}
[hidden]{display:none!important}
.editar [data-t]{outline:1px dashed rgba(164,87,58,.55);outline-offset:3px;cursor:text}.editar [data-f]{cursor:pointer;text-align:center;font-size:16px;padding:6px;box-sizing:border-box}.editar [data-f]:has(img){padding:0}
.editar [data-gap]{outline:2px solid #a4573a;background:rgba(217,191,140,.35)}</style></head><body></body></html>`;
  site = { refresh: () => { if (ready && signature() !== sig) draw(true); }, close };
  history.pushState({ web: 1 }, '');
  addEventListener('popstate', onPop);
  document.body.style.overflow = 'hidden';
  fillBar();
  document.body.append(el);
}

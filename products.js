// Productos: lo que se vende de cada obra. Su ficha, su siguiente paso, crear varios de una vez y sus ajustes.
import { adsBlock, adsNow } from './publicar.js';
import { postsOf } from './anuncios.js';
import { cutsOf, alphaCls, wearName } from './fondo.js';
import * as st from './store.js';
import { setDeviceIn } from './device.js';
import { METHODS, SCAL_LEVELS, VARIANT_STATES, VATS } from './types.js';
import { fieldCtl, section, sigOf } from './work.js';
import { thumbImg } from './files.js';
import { phases, phaseName, phaseTypes, usesPhases, imagesOf, phaseImages, phasePhoto, openImage, uploadPhase } from './phases.js';
import { shopBlock, checkShop, sellOnWeb, sectionSelect, sectionName } from './shop.js';
import { openSale } from './economy.js';
import { openStock } from './stock.js';
import { sampleRow, newSample, openSample } from './samples.js';
import { supplierLink, unitCost, shipKnown, daysText, openSupplier } from './suppliers.js';
import { listSheet } from './lists.js';
import { variantsBlock, variantsSummary, photosBlock, comboStock, pickCombo, priceTable, kindAxesBlock } from './variants.js';
import { priceNode, discountBlock } from './rebajas.js';
import { h, icon, badge, field, inp, numInput, num, toggle, select, toast, openSheet, confirmSheet, chips, suggestInput, tagsInput, nav, setKids } from './ui.js';

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const { isSet } = st;
const show = (v) => (v === 'si' ? 'sí' : v === 'unknown' ? 'sin comprobar' : [].concat(v).join(', '));
export const productName = (v) => `${v.supportName}${v.label ? ' · ' + v.label : ''}`;
const STATE_CLS = { 'Muestra pedida': 'warn', Aprobada: 'low', Publicada: 'ok', Pausada: 'warn', Retirada: 'bad' };
const kindsOf = (type) => (type?.supports || []).filter((x) => !x.hidden);

// ── El siguiente paso ──────────────────────────────────────
function sold(vid, refresh, combo = null) {
  const v0 = st.getVariant(vid);
  if (combo === null && st.hasOpts(v0) && st.combosOf(v0).length) return pickCombo(v0, (c) => sold(vid, refresh, c), '¿Cuál se ha vendido?');
  const x = st.sellOne(vid, combo || '');
  if (!x) return;
  refresh();
  const v = st.getVariant(vid);
  toast(v?.onDemand ? 'Venta apuntada' : `Vendida una. Quedan ${v?.qty ?? 0}`, { action: 'Ver la venta', ms: 7000, onAction: () => openSale(x.id, refresh) });
}
function askPrice(vid, then) {
  const v = st.getVariant(vid), none = st.hasOpts(v) ? st.unpriced(v) : null;
  const i = numInput('', { 'aria-label': 'Precio', enterkeyhint: 'done' });
  const go = () => { const p = num(i.value); if (!(p > 0)) return toast('Escribe un precio'); if (none) st.editCombo(vid, none.map((c) => c.key), { price: st.round(p) }); else st.updateVariant(vid, { price: st.round(p) }); s.close(); then(); };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  const s = openSheet('¿A qué precio?', () => [
    none ? h('p', { class: 'muted', style: 'margin-top:0' }, `Falta el de ${none.length > 4 ? plural(none.length, 'variante', 'variantes') : none.map((c) => c.label).join(', ')}. ${none.length > 1 ? 'Si no es el mismo para todas, ponedlos en «Precio y margen».' : ''}`) : null,
    field(st.S.settings.priceWithVat ? 'Precio (con IVA)' : 'Precio (sin IVA)', h('div', { class: 'inline' }, i, h('span', { class: 'unit' }, '€'))),
    h('button', { class: 'btn block primary', onclick: go }, 'Guardar y ponerlo a la venta')]);
  setTimeout(() => i.focus(), 60);
}
async function publish(vid, refresh) {
  const v = st.getVariant(vid), w = st.getWork(v.workId);
  if (st.hasOpts(v) && !st.combosOf(v).length) return toast('Marca al menos una variante en «Precio y margen»', { ms: 6000 });
  if (!st.priced(v)) return askPrice(vid, () => publish(vid, refresh));
  if (st.isPersonal(w) && !(await confirmSheet('Esta obra es personal', 'Si la pones a la venta deja de ser personal: volverá a verse en la vista normal y podrá ir a la tienda.', { ok: 'Ponerla a la venta' }))) return;
  const was = { state: v.state, on: !!v.shop?.on, sell: w.sell || '', channels: [...(v.channels || [])] };
  const web = !was.channels.length || was.channels.includes(st.shopChannel());
  st.updateVariant(vid, { state: 'Publicada' });
  if (web) sellOnWeb(vid, true); else if (w.sell !== 'si') st.updateWork(w.id, { sell: 'si' });
  refresh();
  const need = web ? checkShop(st.getVariant(vid)).need : [];
  toast(need.length ? `A la venta. Para la web falta: ${need.join(', ')}.` : 'A la venta', { ms: 8000, action: 'Deshacer', onAction: () => {
    if (web) st.updateShop(vid, { on: was.on });
    st.updateVariant(vid, { state: was.state, channels: was.channels }); st.updateWork(w.id, { sell: was.sell }); refresh();
  } });
}
function runStep(vid, step, refresh) {
  if (step.id === 'sample') return newSample(vid, refresh);
  if (step.id === 'arrived') { st.updateSample(step.sample, { received: st.ymd() }); refresh(); return openSample(step.sample, refresh); }
  if (step.id === 'decide') return openSample(step.sample, refresh);
  if (step.id === 'publish') return publish(vid, refresh);
  if (step.id === 'sell') return sold(vid, refresh);
  if (step.id === 'stock') return openStock(vid, refresh);
}
const stepBtn = (v, refresh, cls = '') => { const x = st.nextStep(v); return x ? h('button', { class: 'btn ' + cls, onclick: () => runStep(v.id, x, refresh) }, x.label) : null; };

// ── En la ficha de la obra ─────────────────────────────────
const picOf = (v) => st.ownPhotos(v.id)[0] || (usesPhases(st.getWork(v.workId)) ? phasePhoto(v) : null);
function productCard(v, refresh) {
  const w = st.getWork(v.workId), m = st.worstMargin(v);
  const facts = st.fieldsOf(v).filter((d) => isSet(st.valueOf(v, d.id)) && ['proveedor', 'medidas', 'material', 'colores', 'tallas', 'prenda'].includes(d.id)).map((d) => show(st.valueOf(v, d.id))).slice(0, 3);
  const stock = v.onDemand ? 'bajo demanda' : isSet(v.qty) ? `${v.qty} ud.${st.isLow(v) && !w.dest ? ' (quedan pocas)' : ''}` : '';
  return h('div', { class: 'pcard', 'data-pick': 'v:' + v.id },
    h('button', { class: 'vcard', onclick: () => openProduct(v.id, refresh) },
      picOf(v) ? h('span', { class: 'ficon' }, h('span', { class: 'ph' }, icon('image')), thumbImg(picOf(v))) : null,
      h('div', { class: 'row-main' },
        h('div', { class: 'row-title' }, productName(v)),
        h('div', { class: 'row-sub' }, [v.code, usesPhases(w) && v.phase ? phaseName(v.phase) : '', ...facts, st.hasOpts(v) ? plural(st.combosOf(v).length, 'variante', 'variantes') : '', stock].filter(Boolean).join(' · '))),
      h('div', { class: 'price' }, priceNode(v) || h('span', { class: 'muted', style: 'font-weight:400' }, 'Sin precio'), m ? h('div', { class: 'row-sub', style: 'text-align:right' }, `margen ${m.pct} %`) : null)),
    h('div', { class: 'pfoot' }, badge(st.menuName('variantStates', v.state), STATE_CLS[v.state] || ''), stepBtn(v, refresh, 'small')));
}
export function addProduct(workId, code, refresh) {
  const v = st.createProduct(workId, code);
  refresh?.();
  if (v) openProduct(v.id, refresh);
}
export function productsBlock(workId, refresh, setType) {
  const w = st.getWork(workId), type = st.getType(w.type), vs = st.variantsOf(workId), kinds = kindsOf(type);
  return [
    vs.map((v) => productCard(v, refresh)),
    !type ? [h('p', { class: 'muted' }, 'Di qué tipo de obra es y saldrán los productos que se pueden hacer con ella.'), chips(st.types().map((t) => [t.id, `${t.icon || ''} ${t.short || t.name}`.trim()]), '', setType)] : [
      vs.length ? h('div', { class: 'lbl', style: 'margin:10px 0 6px' }, 'Añadir otro') : h('p', { class: 'muted', style: 'margin:4px 0 8px' }, '¿Qué vais a vender de esta obra? Toca uno y sale con los datos del último que hicisteis de ese tipo.'),
      h('div', { class: 'chipset' }, kinds.map((x) => h('button', { class: 'chip', onclick: () => addProduct(workId, x.code, refresh) }, icon('plus'), x.name)),
        !kinds.length ? h('button', { class: 'chip', onclick: () => addProduct(workId, null, refresh) }, icon('plus'), 'Producto') : null)],
  ];
}

// ── Elegir proveedor ───────────────────────────────────────
function pickSupplier(vid, refresh) {
  const v0 = st.getVariant(vid), k = st.kindFor(v0);
  const use = (x, o) => {
    const old = st.clone(st.getVariant(vid)), p = st.offerPatch(k, x, o), byOpts = st.hasOpts(old);
    // Con variantes, el coste va a las de su tamaño o calidad; si el proveedor no dice cuál, a todas.
    let hit = null;
    if (byOpts) {
      const cost = p.costMat, l = st.combosOf(old), key = (y) => st.norm(y).replace(/[^a-z0-9]+/g, ''), says = [o?.size, o?.quality, o?.finish].filter(Boolean).map(key);
      const mine = st.axesOf(old).map((a, j) => l.filter((c) => says.some((y) => key(c.names[j]).length > 1 && (y.startsWith(key(c.names[j])) || key(c.names[j]).startsWith(y))))).filter((y) => y.length);
      const sized = o?.size && st.axesOf(old).some((a) => a.id === 'tamano');
      hit = mine.length ? l.filter((c) => mine.every((m) => m.includes(c))) : sized ? [] : l;
      delete p.costMat; if (p.fields && sized) delete p.fields.medidas;
      if (isSet(cost) && hit.length) st.editCombo(vid, hit.map((c) => c.key), { costMat: cost });
      p.shown = cost;
    }
    const { shown, ...patch } = p;
    st.updateVariant(vid, patch);
    s.close(); refresh();
    const undo = { costMat: old.costMat, ...(byOpts ? { price: old.price, combos: old.combos || {}, opts: old.opts, byCombo: !!old.byCombo } : {}), material: old.material, finish: old.finish, fields: Object.fromEntries(Object.keys(p.fields).map((id) => [id, old.fields?.[id] ?? ''])) };
    toast(byOpts && o && isSet(o.price) ? (hit.length ? `${x.name}: ${st.fmtMoney(shown)} sin IVA, puesto como coste en ${hit.length > 3 ? plural(hit.length, 'variante', 'variantes') : hit.map((c) => c.label).join(', ')}.` : `${x.name} puesto como proveedor. Ese precio es para ${o.size}, que no está entre las variantes: el coste no ha cambiado.`) : o && isSet(o.price) ? `${x.name}: ${st.fmtMoney(p.costMat)} sin IVA por unidad, puesto como coste. El envío va aparte.` : `${x.name} puesto como proveedor`, { ms: 7000, action: 'Deshacer', onAction: () => { st.updateVariant(vid, undo); refresh(); } });
  };
  const s = openSheet(`Proveedores: ${k.name.toLowerCase()}`, () => {
    const list = st.suppliersFor(k);
    const rows = list.flatMap((x) => st.offersFor(k, x).filter((o) => isSet(o.price)).map((o) => ({ x, o, c: unitCost(x, o) }))).sort((a, b) => a.c - b.c);
    const rest = list.filter((x) => !rows.some((r) => r.x === x));
    return [
      h('p', { class: 'muted', style: 'margin-top:0' }, `Los que hacen ${k.makes.join(' o ').toLowerCase()}, del más barato por unidad al más caro. Al elegir un precio se rellenan el proveedor, la calidad, el tamaño y el coste.`),
      rows.length ? h('div', { class: 'list' }, rows.map(({ x, o, c }) => h('button', { class: 'row', onclick: () => use(x, o) },
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x.name), h('div', { class: 'row-sub' }, [[o.quality, o.size, o.finish].filter(Boolean).join(', '), +o.qty > 1 ? `al pedir ${o.qty}` : '', daysText(x)].filter(Boolean).join(' · '))),
        h('div', { class: 'row-qty' }, h('b', {}, st.fmtMoney(c)), h('small', { style: 'display:block' }, shipKnown(x, o) ? 'con IVA y envío' : 'con IVA, sin envío'))))) : null,
      rest.length ? [h('h3', {}, 'Sin precio apuntado'), h('div', { class: 'list' }, rest.map((x) => h('button', { class: 'row', onclick: () => use(x, null) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x.name), h('div', { class: 'row-sub' }, [daysText(x), x.minOrder && `mínimo: ${x.minOrder}`].filter(Boolean).join(' · ') || 'Pedid presupuesto'))))) ] : null,
      !list.length ? h('p', {}, 'Ninguna ficha de proveedor dice que haga esto. Añadid el proveedor y ponedlo en «Qué hace», o cambiad qué se busca en Ajustes › Productos.') : null,
      h('div', { class: 'btn-row', style: 'margin-top:12px' }, h('button', { class: 'btn small', onclick: () => { const x = st.addSupplier({ makes: k.makes.slice(0, 1) }); openSupplier(x.id, () => s.refresh()); } }, icon('plus'), 'Proveedor nuevo')),
    ];
  });
}

// ── Partir de otro producto ────────────────────────────────
function pickSource(vid, refresh) {
  const v = st.getVariant(vid), k = st.kindFor(v);
  const use = (src) => { const old = st.refill(vid, src); s.close(); refresh(); toast(src === 'empty' ? 'Vaciado' : 'Datos copiados', { action: 'Deshacer', ms: 7000, onAction: () => { st.updateVariant(vid, { ...old, fields: { ...Object.fromEntries(Object.keys(st.getVariant(vid).fields || {}).map((x) => [x, ''])), ...old.fields } }); refresh(); } }); };
  const s = openSheet('Copiar los datos de…', () => [
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Se copia lo que es común: no el nombre de la versión, las existencias, las muestras ni la publicación.'),
    h('div', { class: 'list' }, st.likes(k.type.id, v.support, vid).slice(0, 25).map((x) => h('button', { class: 'row', onclick: () => use(x.id) },
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${x.code} · ${st.workTitle(st.getWork(x.workId))}`), h('div', { class: 'row-sub' }, [x.label, ...st.fieldsOf(x).filter((d) => isSet(st.valueOf(x, d.id))).slice(0, 3).map((d) => show(st.valueOf(x, d.id)))].filter(Boolean).join(' · '))),
      h('div', { class: 'row-qty' }, st.rangeText(x))))),
    h('div', { class: 'btn-row', style: 'margin-top:12px' }, h('button', { class: 'btn small', onclick: () => use('base') }, 'Valores de partida'), h('button', { class: 'btn small', onclick: () => use('empty') }, 'Dejarlo vacío')),
  ]);
}

// ── De qué fase del diseño sale ────────────────────────────
function phaseField(v, refresh) {
  const w = st.getWork(v.workId), type = st.getType(w.type), all = imagesOf(w.id), mine = phaseImages(v);
  const set = (phase) => {
    const old = v.phase || '';
    st.updateVariant(v.id, { phase }); refresh();
    const rest = phase ? st.ofKind(type.id, v.support).filter((x) => x.id !== v.id && !x.phase) : [];
    if (rest.length) toast(`«${v.supportName}» con «${phaseName(phase)}»`, { ms: 9000, action: `Ponerla en ${rest.length === 1 ? 'el otro' : `los otros ${rest.length}`}`, onAction: () => { rest.forEach((x) => st.updateVariant(x.id, { phase })); refresh(); toast(`${plural(rest.length, 'producto cambiado', 'productos cambiados')}`, { ms: 7000, action: 'Deshacer', onAction: () => { rest.forEach((x) => st.updateVariant(x.id, { phase: '' })); refresh(); } }); } });
    else if (old) toast(phase ? `Ahora sale de «${phaseName(phase)}»` : 'Sin fase concreta', { action: 'Deshacer', onAction: () => { st.updateVariant(v.id, { phase: old }); refresh(); } });
  };
  const opts = phases(true).filter((x) => !x.off || x[0] === v.phase).map(([id, l]) => ({ id, l, x: all.find((y) => y.phase === id) })).sort((a, b) => !!b.x - !!a.x);
  const pic = ({ id, x }) => { const f = phasePhoto({ workId: w.id, phase: id }); return f && x ? thumbImg(f) : x ? icon('check') : null; };
  return h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'De qué fase del diseño sale'),
    h('div', { class: 'phpick' }, opts.map((o) => h('button', { class: 'pho' + (o.id === v.phase ? ' on' : '') + (o.x ? '' : ' none'), 'aria-pressed': String(o.id === v.phase), onclick: () => set(o.id === v.phase ? '' : o.id) }, h('span', { class: 'phoi' }, pic(o)), o.l))),
    v.phase && !mine.length ? h('div', { class: 'note-box', style: 'margin-top:8px' }, `Este diseño no tiene todavía ninguna imagen en «${phaseName(v.phase)}». `, h('button', { class: 'linkbtn', style: 'padding:0', onclick: () => uploadPhase() }, 'Subirla')) : null,
    mine.length ? h('button', { class: 'linkbtn', onclick: () => openImage(mine[0], { onChange: refresh }) }, 'Ver o descargar su imagen') : null,
    !v.phase ? h('p', { class: 'hint' }, 'Sin elegir, vale cualquiera de las imágenes del diseño.') : null,
    garmentCuts(v, type, refresh));
}
// En prenda se imprime el dibujo sin fondo: cuáles hay y para qué color de prenda es cada uno.
function garmentCuts(v, type, refresh) {
  if (!(type?.supports || []).some((x) => x.code === v.support && x.garment)) return null;
  const l = cutsOf(v.workId).filter((f) => !v.phase || f.phase === v.phase);
  return h('div', { style: 'margin-top:10px' }, h('span', { class: 'lbl' }, 'Dibujo sin fondo para imprimir'),
    l.length ? h('div', { class: 'pgrid' }, l.map((f) => h('button', { class: 'pth' + alphaCls(f), onclick: () => openFile(f.id, { onChange: refresh }) }, h('span', { class: 'ph' }, icon('image')), thumbImg(f), h('span', { class: 'phase' }, wearName(f.wear) || 'Sin decidir'))))
      : h('p', { class: 'hint' }, `No hay ninguno${v.phase ? ` en «${phaseName(v.phase)}»` : ''}. En prenda, el fondo del papel también se imprimiría. `, h('button', { class: 'linkbtn', style: 'padding:0', onclick: () => uploadPhase() }, 'Subirlo')));
}
const phaseSelect = (value, set) => select([['', 'Sin fase concreta'], ...phases()], value || '', { onchange: (e) => set(e.target.value) });

// ── Ficha de un producto ───────────────────────────────────
const sigP = (vid) => sigP0(vid) + JSON.stringify(postsOf(vid).map((p) => [p.id, p.state, p.at, p.when]));
const sigP0 = (vid) => { const v = st.getVariant(vid); return v ? sigOf(v, st.getWork(v.workId), st.samplesOf(vid), st.movesOf(vid), st.photosOf(v.workId), st.attachmentsOf(v.workId), st.ownPhotos(vid), st.getType(st.getWork(v.workId)?.type), st.people(), st.S.settings, st.alive(st.S.suppliers).map((x) => [x.name, x.makes, x.state])) : ''; };
export function openProduct(vid, onClose) {
  if (!st.getVariant(vid)) return;
  const refresh = () => { s.refresh(); onClose?.(); };
  const upd = (patch, rebuild = false) => { st.updateVariant(vid, patch); if (rebuild) s.refresh(); else fillMargin(); };
  let marginEl = null;
  function fillMargin() {
    const v = st.getVariant(vid);
    if (!v || !marginEl) return;
    const ms = st.marginsOf(v);
    if (!ms.length) { setKids(marginEl, h('div', { class: 'mrg' }, 'Pon el precio y los costes para ver el margen.')); return; }
    const parts = (m) => [`precio sin IVA ${st.fmtMoney(m.net)}`, m.mat ? `material ${st.fmtMoney(m.mat)}` : '', m.labor ? `mano de obra ${st.fmtMoney(m.labor)}` : '', m.fee ? `comisión ${st.fmtMoney(m.fee)}` : '', m.ship ? `envío ${st.fmtMoney(m.ship)}` : '', m.reserve ? `reserva ${st.fmtMoney(m.reserve)}` : ''].filter(Boolean).join(' − ');
    setKids(marginEl,
      ms.map((m) => h('div', { class: 'mrg ' + m.level }, h('b', {}, `${m.channel ? m.channel + ': ' : 'Margen: '}${m.dto ? `con ${st.discountText(m.dto)}, ` : ''}${st.fmtMoney(m.margin)} (${m.pct} %)`), h('div', {}, parts(m)))),
      ms[0].hoursIgnored ? h('p', { class: 'hint' }, 'Las horas no cuentan todavía: falta la tarifa por hora en Ajustes › Números.') : null,
      !ms[0].channel ? h('p', { class: 'hint' }, 'Sin comisiones ni envío: elige abajo dónde se vende para verlo por canal.') : null);
  }
  const s = openSheet('', (sh) => {
    const v = st.getVariant(vid);
    if (!v) return null;
    const w = st.getWork(v.workId), type = st.getType(w?.type), k = st.kindFor(v);
    sh.title.replaceChildren(h('span', { class: 'codechip' }, v.code), ' ', v.supportName);
    const text = (key, props = {}) => { const i = inp({ value: v[key] ?? '', ...props }); i.addEventListener('change', () => upd({ [key]: i.value.trim() })); return i; };
    const number = (key, unit) => { const i = numInput(v[key]); i.addEventListener('change', () => { const x = num(i.value); upd({ [key]: x === null || isNaN(x) ? null : x }); }); return h('div', { class: 'inline' }, i, unit ? h('span', { class: 'unit' }, unit) : null); };
    marginEl = h('div');
    fillMargin();
    const warn = w ? st.warningsFor(w).filter((t) => t.startsWith(v.code + ':')) : [];
    const samples = st.samplesOf(vid), step = st.nextStep(v), cover = picOf(v) || st.coverOf(w), draft = v.state === 'Borrador';
    const src = v.seed && st.getVariant(v.seed), others = st.likes(type?.id, v.support, vid).length;
    const same = st.ofKind(type?.id, v.support).filter((x) => x.id !== vid);
    const nSup = st.suppliersFor(k).length, last = samples[0];
    const path = ['Borrador', ...(k.sample || samples.length || v.state === 'Muestra pedida' ? ['Muestra pedida', 'Aprobada'] : []), 'Publicada'], at = path.indexOf(v.state);

    const fields = st.fieldsOf(v).map((d) => {
      const set = (x) => upd(st.patchOf(d.id, x), !!(d.warnIfSelling || d.warnIfPublishing || st.drivesKind(v, d.id) || d.id === 'proveedor'));
      const opts = d.kind === 'suggest' ? st.suggestions(d.core ? d.id : 'vf:' + d.id, type?.id, d.seed, same) : null;
      if (d.id === 'proveedor') return [
        field(d.label, suggestInput(v.fields?.proveedor, [...new Set([...opts, ...st.suppliersFor(k).map((x) => x.name)])], set, { placeholder: 'Quién lo hace' })),
        h('div', { class: 'btn-row', style: 'margin:-4px 0 12px' }, k.makes.length ? h('button', { class: 'btn small', onclick: () => pickSupplier(vid, refresh) }, icon('truck'), nSup ? `Elegir entre ${plural(nSup, 'proveedor', 'proveedores')}` : 'Buscar proveedor') : null, supplierLink(v.fields?.proveedor))];
      return field(d.label + (d.left ? ' (ya no se usa)' : ''), fieldCtl(d, st.valueOf(v, d.id), set, 'vf', type?.id, opts), d.hint);
    });
    const channels = field('Dónde se vende', chips(st.S.settings.channels || [], v.channels || [], (x) => upd({ channels: x }), { multi: true }), 'Las comisiones y el envío de cada canal se ponen en Ajustes › Canales de venta');
    const places = st.placesOf(vid).filter((p) => p.n);
    return [
      h('div', { class: 'phead' }, cover ? h('span', { class: 'ficon big' }, thumbImg(cover)) : null,
        h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, st.workTitle(w)),
          h('button', { class: 'linkbtn', style: 'padding:0;text-align:left', onclick: () => pickState() }, st.menuName('variantStates', v.state), at >= 0 && step ? h('span', { class: 'muted', style: 'font-weight:400' }, ` · paso ${at + 1} de ${path.length}`) : null),
          at >= 0 ? h('div', { class: 'steps', style: 'margin-top:6px', title: path.map((x) => st.menuName('variantStates', x)).join(' → ') }, path.map((_, i) => h('i', { class: i <= at ? 'on' : '' }))) : null)),
      step ? h('div', { class: 'btn-row', style: 'margin:0 0 12px' }, h('button', { class: 'btn primary', style: 'flex:1', onclick: () => runStep(vid, step, refresh) }, step.label),
        step.alt ? h('button', { class: 'btn', onclick: () => { const old = v.state; upd({ state: 'Aprobada' }); refresh(); toast('Aprobado sin muestra', { action: 'Deshacer', onAction: () => { st.updateVariant(vid, { state: old }); refresh(); } }); } }, 'No hace falta muestra') : null) : null,
      warn.map((t) => h('div', { class: 'note-box' }, t)),
      draft && v.seed ? h('div', { class: 'note-box soft' }, src ? `Lleva los datos de ${src.code}, ${st.workTitle(st.getWork(src.workId))}. Repasa lo que cambie. ` : 'Lleva los valores de partida de Ajustes. ', h('button', { class: 'linkbtn', onclick: () => pickSource(vid, refresh) }, others > 1 ? 'Copiar de otro' : 'Cambiar'))
        : draft && others ? h('button', { class: 'linkbtn', style: 'padding:0 0 10px', onclick: () => pickSource(vid, refresh) }, `Copiar los datos de otro (${others})`) : null,

      section('p_datos', 'Cómo es', null,
        usesPhases(w) ? phaseField(v, refresh) : null,
        field('Versión', text('label', { placeholder: 'Solo si tenéis dos fichas iguales. Tallas y colores, en Variantes' })), fields,
        h('button', { class: 'linkbtn', onclick: () => openKind(type.id, v.support, () => s.refresh()) }, 'Elegir qué casillas salen aquí')),
      section('p_var', 'Variantes', variantsSummary(v), variantsBlock(vid, refresh)),
      section('p_fotos', 'Fotos del producto', st.ownPhotos(vid).length ? String(st.ownPhotos(vid).length) : 'ninguna propia', photosBlock(vid, refresh)),
      section('p_precio', 'Precio y margen', st.hasOpts(v) && st.unpriced(v).length ? `falta en ${st.unpriced(v).length}` : st.rangeText(v) || 'falta el precio', st.hasOpts(v) ? [
        priceTable(vid, refresh),
        h('div', { class: 'grid2' }, field('IVA', select(VATS, v.vat, { onchange: (e) => upd({ vat: +e.target.value }, true) }), 'Propuesto según autor y producto'), field('Mano de obra', number('hours', 'h'), 'La misma en todas'))] : [
        h('div', { class: 'grid2' }, field(st.S.settings.priceWithVat ? 'Precio (con IVA)' : 'Precio (sin IVA)', number('price', '€')), field('IVA', select(VATS, v.vat, { onchange: (e) => upd({ vat: +e.target.value }) }), 'Propuesto según autor y producto')),
        h('div', { class: 'grid2' }, field(k.quality ? 'Coste por unidad' : 'Coste de material', number('costMat', '€'), v.onDemand ? 'Lo que cobra el proveedor, sin IVA ni envío' : 'Sin IVA'), field('Mano de obra', number('hours', 'h'))),
        marginEl], discountBlock(vid, refresh), channels),
      section('p_muestras', 'Muestras', samples.length ? [String(samples.length), last && !last.received && !last.decision ? 'esperando' : ''].filter(Boolean).join(' · ') : k.sample ? 'ninguna todavía' : 'opcional',
        samples.map((x) => sampleRow(x, () => openSample(x.id, refresh))),
        h('button', { class: 'btn block', style: 'margin:8px 0 4px', onclick: () => newSample(vid, refresh) }, icon('plus'), 'Pedir una muestra')),
      section('p_venta', 'Tienda online', v.shop?.on ? sectionName(v.shop.sec) || 'falta la sección' : 'no está', shopBlock(vid, refresh)),
      section('p_ads', 'Anuncios', adsNow(vid) || 'en ningún sitio', adsBlock(vid, refresh)),
      section('p_stock', 'Existencias', v.onDemand ? 'bajo demanda' : isSet(v.qty) ? `${v.qty} ud.` : 'sin contar',
        toggle('Bajo demanda', !!v.onDemand, 'Sin existencias: se produce al venderse', (on) => upd({ onDemand: on, qty: on ? null : v.qty }, true)),
        !v.onDemand && st.combosOf(v).length ? comboStock(vid, refresh) : null,
        v.onDemand ? h('button', { class: 'btn block', style: 'margin:10px 0 4px', onclick: () => sold(vid, refresh) }, icon('euro'), 'Apuntar una venta') : [
          h('div', { class: 'grid2', style: 'margin-top:10px' }, st.combosOf(v).length ? null : field('Cantidad', number('qty', 'ud.')), field(' ', h('button', { class: 'btn', disabled: !(+v.qty > 0), onclick: () => sold(vid, refresh) }, 'Vendida una'))),
          field('Ubicación', suggestInput(v.location, st.suggestions('location'), (x) => upd({ location: x }), { placeholder: 'Taller, casa, en depósito en…' })),
          h('button', { class: 'btn block', style: 'margin:0 0 4px;height:auto;min-height:46px;padding:8px 14px', onclick: () => openStock(vid, refresh) }, icon('box'), h('span', {}, ['Lugares, reservas e historial', st.heldOf(v) ? `${st.heldOf(v)} reservada${st.heldOf(v) === 1 ? '' : 's'}` : '', places.length > 1 ? places.map((p) => `${p.place || 'sin sitio'} ${p.n}`).join(', ') : ''].filter(Boolean).join(' · ')))]),
      section('p_mas', 'Más opciones', null,
        field('Tipo de producto', chips(kindsOf(type).concat((type?.supports || []).filter((x) => x.hidden && x.code === v.support)).map((x) => [x.code, x.name]), v.support, (c) => upd({ support: c }, true), { allowNone: false })),
        field('Método de producción', select(Object.entries(METHODS).map(([id, m]) => Object.assign([id, m.name], { off: m.off })), v.method, { onchange: (e) => upd({ method: e.target.value, scal: null }, true) })),
        field('Escalabilidad', select([['', `Automática: ${st.menuName('scal', METHODS[v.method]?.scal) || '—'}`], ...SCAL_LEVELS], v.scal || '', { onchange: (e) => upd({ scal: e.target.value || null }) })),
        field('Enlace', text('url', { type: 'url', placeholder: 'Dirección de la publicación, si la hay' })),
        h('fieldset', {}, h('legend', {}, 'Ficha lista'), [['fotos', 'Fotos'], ['ficha', 'Ficha técnica'], ['gpsr', 'Datos GPSR']].map(([id, t]) => toggle(t, !!v.ready?.[id], null, (on) => upd({ ready: { ...(st.getVariant(vid).ready || {}), [id]: on } })))),
        others ? h('button', { class: 'linkbtn', onclick: () => pickSource(vid, refresh) }, 'Copiar aquí los datos de otro') : null),
      h('div', { class: 'btn-row', style: 'margin-top:14px' },
        h('button', { class: 'btn small', onclick: () => bulkProducts({ src: vid }) }, icon('grid'), 'Repetir en otras obras'),
        h('button', { class: 'btn small', onclick: () => { const c = st.duplicateVariant(vid); s.close(); if (c) openProduct(c.id, onClose); } }, icon('copy'), 'Duplicar'),
        h('button', { class: 'btn small danger', onclick: () => { const copy = st.deleteVariant(vid); s.close(); toast('Producto eliminado', { action: 'Deshacer', onAction: () => { st.restoreVariant(copy); onClose?.(); } }); } }, icon('trash'), 'Eliminar')),
    ];
  }, { live: true, sig: () => sigP(vid), onClose: () => onClose?.() });
  function pickState() {
    const p = openSheet('Estado del producto', () => VARIANT_STATES.filter((x) => !x.off || x[0] === st.getVariant(vid).state).map((x) => h('button', { class: 'btn block' + (x[0] === st.getVariant(vid).state ? ' primary' : ''), style: 'margin-bottom:8px', onclick: () => { upd({ state: x[0] }); p.close(); refresh(); } }, x[1])));
  }
}

// ── El mismo producto en varias obras ──────────────────────
export function bulkProducts({ src = null, typeId = '', code: code0 = '', ids = [] } = {}) {
  const from = src && st.getVariant(src);
  let type = st.getType(from ? st.getWork(from.workId).type : typeId) || st.types().find((t) => st.works().some((w) => w.type === t.id)) || st.types()[0];
  let code = from?.support || code0 || kindsOf(type)[0]?.code || '', query = '';
  let phase = null;
  const on = new Set(ids);
  const withPhase = (p) => new Set(st.alive(st.S.files).filter((f) => f.phase === p && !f.trashed).map((f) => f.workId));
  const go = h('button', { class: 'btn block primary', style: 'position:sticky;bottom:0' });
  const paint = () => { go.hidden = !on.size; go.textContent = `Crear ${plural(on.size, 'producto', 'productos')}`; };
  go.onclick = () => {
    const made = [...on].map((id) => st.createProduct(id, code, { src, patch: phase === null ? {} : { phase } }).id);
    s.close(); nav.rerender?.();
    toast(plural(made.length, 'producto creado', 'productos creados'), { ms: 9000, action: 'Deshacer', onAction: () => { made.forEach((id) => st.deleteVariant(id)); nav.rerender?.(); } });
  };
  const s = openSheet('El mismo producto en varias obras', () => {
    paint();
    const k = st.kindOf(type, code), { data, from: f } = code ? st.startData(type.id, code, src) : { data: { fields: {} } }, base = f && st.getVariant(f), ph = phaseTypes().includes(type.id) ? phase ?? data.phase ?? '' : '', has = withPhase(ph);
    const all = st.works().filter((w) => w.type === type.id && !w.dest && !st.isPersonal(w) && !st.variantsOf(w.id).some((v) => v.support === code)).sort((a, b) => ids.includes(b.id) - ids.includes(a.id) || String(b.code).localeCompare(String(a.code), 'es', { numeric: true }));
    const box = h('div', { class: 'list' });
    const q = h('input', { type: 'search', placeholder: 'Buscar por nombre, código o temática…', value: query, autocomplete: 'off' });
    const seen = () => { const t = st.norm(query); return all.filter((w) => !t || st.norm(`${w.code} ${w.name} ${(w.themes || []).join(' ')}`).includes(t)); };
    const fill = () => setKids(box, seen().map((w) => h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: on.has(w.id), onchange: (e) => { if (e.target.checked) on.add(w.id); else on.delete(w.id); paint(); }, style: 'width:22px;height:22px;flex:none;accent-color:var(--accent)' }),
      h('span', { class: 'ficon' }, h('span', { class: 'ph' }, icon('image')), st.coverOf(w) ? thumbImg(st.coverOf(w)) : null),
      h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, `${w.code || ''} · ${st.workTitle(w)}`), h('div', { class: 'row-sub' }, [st.variantsOf(w.id).map((v) => v.supportName).join(', ') || 'sin productos', ph && !has.has(w.id) ? `sin «${phaseName(ph)}»` : ''].filter(Boolean).join(' · '))))));
    q.addEventListener('input', () => { query = q.value; fill(); });
    fill();
    const facts = [base ? st.rangeText(base) || 'sin precio' : isSet(data.price) ? st.fmtMoney(data.price) : 'sin precio', ...k.fields.filter((d) => isSet(d.core ? data[d.id] : data.fields?.[d.id])).slice(0, 4).map((d) => show(d.core ? data[d.id] : data.fields[d.id]))];
    return [
      from ? null : [field('Tipo de obra', chips(st.types().filter((t) => st.works().some((w) => w.type === t.id)).map((t) => [t.id, `${t.icon || ''} ${t.short || t.name}`.trim()]), type.id, (x) => { phase = null; type = st.getType(x); code = kindsOf(type)[0]?.code || ''; on.clear(); s.refresh(); }, { allowNone: false })),
        field('Producto', chips(kindsOf(type).map((x) => [x.code, x.name]), code, (x) => { code = x; phase = null; on.clear(); s.refresh(); }, { allowNone: false }))],
      h('p', { class: 'note-box soft' }, base ? `${k.name} con los datos de ${base.code}: ` : f === 'base' ? `${k.name} con los valores de partida: ` : `${k.name} sin datos previos: `, facts.join(' · ')),
      phaseTypes().includes(type.id) ? field('De qué fase del diseño salen', phaseSelect(ph, (x) => { phase = x; s.refresh(); })) : null,
      all.length ? [h('div', { class: 'search', style: 'margin-bottom:8px' }, icon('search'), q),
        h('div', { class: 'btn-row' }, h('button', { class: 'btn small', onclick: () => { const l = seen(); if (l.every((w) => on.has(w.id))) l.forEach((w) => on.delete(w.id)); else l.forEach((w) => on.add(w.id)); paint(); fill(); } }, 'Marcar o quitar todas'),
          ph ? h('button', { class: 'btn small', onclick: () => { on.clear(); all.filter((w) => has.has(w.id)).forEach((w) => on.add(w.id)); paint(); fill(); if (!on.size) toast(`Ninguna tiene todavía «${phaseName(ph)}»`); } }, `Con «${phaseName(ph)}»`) : null), box, go]
        : h('p', { class: 'muted' }, 'Todas las obras de este tipo tienen ya este producto. No se cuentan las personales ni las que tienen destino.'),
    ];
  });
}

// ── Ajustes › Productos ────────────────────────────────────
const FROM = [['last', 'Con los datos del último que hicisteis'], ['base', 'Siempre con los valores de partida'], ['none', 'Vacío']];
export function productsPage() {
  return [
    h('p', { class: 'muted' }, 'Cada tipo de producto tiene sus casillas, sus proveedores y sus datos de partida. Tocad uno para cambiarlo.'),
    toggle('El estado avanza solo', st.S.settings.autoState !== false, 'Al pedir una muestra pasa a «Muestra pedida», y al aprobarla, a «Aprobada»', (on) => st.putSettings({ autoState: on })),
    h('button', { class: 'btn small', style: 'margin:6px 0 4px', onclick: () => bulkProducts() }, icon('grid'), 'Crear el mismo producto en varias obras'),
    st.types().map((t) => [h('h3', {}, `${t.icon || ''} ${t.name}`.trim()),
      kindsOf(t).map((x) => { const k = st.kindOf(t, x.code); return h('button', { class: 'row srow', onclick: () => openKind(t.id, x.code) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, x.name),
        h('div', { class: 'row-sub' }, [plural(k.fields.filter((f) => !f.off).length, 'casilla', 'casillas'), k.makes.length ? plural(st.suppliersFor(k).length, 'proveedor', 'proveedores') : '', plural(st.ofKind(t.id, x.code).length, 'hecho', 'hechos')].filter(Boolean).join(' · '))), icon('chevron')); }),
      h('button', { class: 'linkbtn', onclick: () => openKinds(t.id) }, `Añadir, ordenar o quitar productos de ${(t.short || t.name).toLowerCase()}`)]),
  ];
}
// Qué productos se pueden hacer con un tipo de obra.
export function openKinds(id) {
  const change = (fn) => { const t = st.clone(st.getType(id)); fn(t); st.putType({ ...t, source: t.source || 'builtin' }); };
  return listSheet('Productos de ' + (st.getType(id).name || '').toLowerCase(), {
    hint: 'Qué se puede vender de una obra de este tipo. El código va en el de cada producto y no cambia.', placeholder: 'Llavero, puzle, funda…',
    items: () => { const n = new Map(); for (const w of st.works()) if (w.type === id) for (const v of st.variantsOf(w.id)) n.set(v.support, (n.get(v.support) || 0) + 1); return st.getType(id).supports.map((x) => ({ id: x.code, label: x.name, off: !!x.hidden, used: n.get(x.code) || 0, locked: st.isFactoryKind(id, x.code) })); },
    rename: (x, v) => st.renameSupport(id, x.id, v),
    move: (l) => change((t) => { t.supports = l.map((x) => t.supports.find((y) => y.code === x.id)); }),
    hide: (x, off) => change((t) => { t.supports.find((y) => y.code === x.id).hidden = off; }),
    remove: (x) => change((t) => { t.supports = t.supports.filter((y) => y.code !== x.id); }),
    extra: (x) => h('button', { class: 'linkbtn', style: 'padding:2px 0', onclick: () => openKind(id, x.id) }, `Casillas y datos · código ${x.id}`),
    add: (v) => {
      let code = '';
      change((t) => {
        const base = (st.norm(v).replace(/[^a-z0-9]/g, '').toUpperCase() + 'XXX').slice(0, 3);
        code = base;
        for (let i = 2; t.supports.some((y) => y.code === code); i++) code = base.slice(0, i > 9 ? 1 : 2) + i;
        t.supports.push({ code, name: v, method: t.handmade ? 'unica' : 'digital', ...(t.handmade ? {} : { onDemand: true }) });
      });
      const word = st.wordItems('makes').map((m) => m.label).find((m) => st.norm(m).startsWith(st.norm(v).slice(0, 5)));
      if (word) st.putKind(id, code, { makes: [word] });
      openKind(id, code);
    },
  });
}
// Las casillas de datos de partida, atadas a un objeto { price, …, fields }.
function baseSheet(typeId, code, onChange) {
  const k0 = st.kindOf(st.getType(typeId), code);
  const get = () => st.kindOf(st.getType(typeId), code).base;
  const put = (patch) => { const b = get(); st.putKind(typeId, code, { base: { ...b, ...patch, fields: { ...(b.fields || {}), ...(patch.fields || {}) } } }); };
  const s = openSheet('Valores de partida', () => {
    const b = get(), type = st.getType(typeId), last = st.likes(typeId, code)[0], same = st.ofKind(typeId, code);
    const number = (key, unit) => { const i = numInput(b[key]); i.addEventListener('change', () => { const x = num(i.value); put({ [key]: x === null || isNaN(x) ? null : x }); }); return h('div', { class: 'inline' }, i, h('span', { class: 'unit' }, unit)); };
    return [
      h('p', { class: 'muted', style: 'margin-top:0' }, `Lo que lleva un producto nuevo (${k0.name.toLowerCase()}) cuando todavía no hay otro del que copiar, o siempre, si así lo elegís.`),
      last ? h('button', { class: 'btn small', onclick: () => { const { onDemand, method, scal, ...d } = st.commonData(last, { ...st.kindOf(type, code), single: [] }); put(d); s.refresh(); toast(`Traídos de ${last.code}`); } }, `Traer los de ${last.code}`) : null,
      h('div', { class: 'grid2', style: 'margin-top:10px' }, field('Precio', number('price', '€')), field('Coste', number('costMat', '€'))),
      field('Mano de obra', number('hours', 'h')),
      field('Dónde se vende', chips(st.S.settings.channels || [], b.channels || [], (x) => put({ channels: x }), { multi: true })),
      phaseTypes().includes(typeId) ? field('Fase del diseño', phaseSelect(b.phase, (x) => put({ phase: x })), 'Por ejemplo, la lámina de la línea y la camiseta de la acuarela') : null,
      field('Sección de la web', sectionSelect(b.sec || '', (x) => put({ sec: x }))),
      st.kindOf(type, code).fields.filter((d) => !d.off && !d.when).map((d) => field(d.label, fieldCtl(d, d.core ? b[d.id] : b.fields?.[d.id], (x) => put(st.patchOf(d.id, x)), 'vf', typeId, d.kind === 'suggest' ? [...new Set([...st.suggestions(d.core ? d.id : 'vf:' + d.id, typeId, d.seed, same), ...(d.id === 'proveedor' ? st.suppliersFor(k0).map((x) => x.name) : [])])] : null))),
      h('button', { class: 'btn small', onclick: () => { st.putKind(typeId, code, { base: {} }); s.refresh(); } }, 'Vaciarlos'),
    ];
  }, { onClose: () => onChange?.() });
}
const KINDS = [['text', 'Texto'], ['suggest', 'Texto con sugerencias'], ['number', 'Número'], ['yesno', 'Sí o no'], ['choice', 'Lista (una opción)'], ['multi', 'Lista (varias)'], ['date', 'Fecha'], ['long', 'Texto largo']];
export function openKind(typeId, code, onClose) {
  const get = () => st.kindOf(st.getType(typeId), code);
  const s = openSheet('', (sh) => {
    const k = get();
    sh.title.replaceChildren(h('span', { class: 'codechip' }, code), ' ', k.name);
    const again = () => { s.refresh(); nav.rerender?.(); };
    const fields = (fn) => { const l = get().fields; st.putKindFields(k, fn(l) || l); again(); };
    const single = (id, copy) => { st.putKind(typeId, code, { single: copy ? get().single.filter((x) => x !== id) : [...new Set([...get().single, id])] }); again(); };
    const name = inp({ value: k.name });
    name.addEventListener('change', () => { const v = name.value.trim(); if (v && v !== k.name) { st.renameSupport(typeId, code, v); again(); } else name.value = k.name; });
    const nBase = Object.keys(k.base).filter((x) => x !== 'fields' && isSet(k.base[x])).length + Object.values(k.base.fields || {}).filter(isSet).length;
    const other = st.otherFields(k);
    return [
      field('Nombre', name),
      h('h3', {}, 'Al crear uno nuevo'),
      field('Empieza', select(FROM, k.from, { onchange: (e) => { st.putKind(typeId, code, { from: e.target.value }); again(); } })),
      h('button', { class: 'row srow', onclick: () => baseSheet(typeId, code, () => s.refresh()) }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, 'Valores de partida'), h('div', { class: 'row-sub' }, nBase ? `${nBase} puestos` : 'Ninguno: precio, proveedor, calidad…')), icon('chevron')),
      h('details', { class: 'hint', style: 'margin:8px 0' }, h('summary', {}, 'Qué se copia de uno a otro, además de sus casillas'), st.COPIED.map(([id, t]) => toggle(t, !k.single.includes(id), null, (on) => single(id, on)))),
      toggle('Pedir una muestra antes de venderlo', k.sample, 'Es el primer paso que propone la app; siempre se puede saltar', (on) => { st.putKind(typeId, code, { sample: on }); again(); }),
      field('Días que tarda en estar listo', (() => { const i = inp({ type: 'text', inputmode: 'numeric', value: k.days || '', placeholder: 'Sin decir' }); i.addEventListener('change', () => { const n = Math.round(+i.value.replace(',', '.') || 0); st.putKind(typeId, code, { days: n > 0 ? n : null }); again(); }); return i; })(), 'Hacerlo vosotros o recibirlo. El Calendario avisa de cuándo empezar los encargos y los pedidos de tiendas'),

      h('h3', {}, 'En qué cambia (variantes)'),
      kindAxesBlock(k, (patch) => { st.putKind(typeId, code, patch); again(); }),

      h('h3', {}, 'Quién lo hace'),
      field('Busca proveedores que hagan', tagsInput(k.makes, st.wordItems('makes').map((x) => x.label), (v) => { st.putKind(typeId, code, { makes: v }); again(); }, 'Camisetas, láminas…'), (() => { const l = st.suppliersFor(k); return l.length ? `${l.length}: ${l.map((x) => x.name).join(', ')}` : 'Ninguna ficha de proveedor lo hace todavía'; })()),

      h('h3', {}, 'Casillas de su ficha'),
      k.fields.map((f, i) => {
        const label = inp({ value: f.label, 'aria-label': 'Nombre de la casilla' });
        label.addEventListener('change', () => { const v = label.value.trim(); if (v) fields((l) => l.map((x) => (x.id === f.id ? { ...x, label: v } : x))); else label.value = f.label; });
        const move = (d) => fields((l) => { const o = [...l], [x] = o.splice(i, 1); o.splice(i + d, 0, x); return o; });
        const key = f.options ? 'options' : f.kind === 'suggest' && f.id !== 'proveedor' ? 'seed' : null;
        return h('div', { class: 'lrow' + (f.off ? ' off' : '') }, h('div', { class: 'lmain' }, label,
          f.off ? null : h('div', { class: 'kopts' }, h('button', { class: 'linkbtn', onclick: () => single(f.id, k.single.includes(f.id)) }, k.single.includes(f.id) ? 'No se copia' : 'Se copia'),
            key ? h('button', { class: 'linkbtn', onclick: () => valuesSheet(typeId, code, f.id, key, again) }, key === 'options' ? 'Opciones' : 'Sugerencias') : null)),
        h('button', { class: 'icon-btn up', 'aria-label': `Subir ${f.label}`, disabled: !i, onclick: () => move(-1) }, icon('chevron')),
        h('button', { class: 'icon-btn down', 'aria-label': `Bajar ${f.label}`, disabled: i === k.fields.length - 1, onclick: () => move(1) }, icon('chevron')),
        f.off ? h('button', { class: 'btn small', onclick: () => fields((l) => l.map((x) => (x.id === f.id ? { ...x, off: false } : x))) }, 'Mostrar')
          : h('button', { class: 'icon-btn', 'aria-label': `Quitar ${f.label}`, title: 'Quitar de la ficha (lo escrito se conserva)', onclick: () => fields((l) => (f.factory ? l.map((x) => (x.id === f.id ? { ...x, off: true } : x)) : l.filter((x) => x.id !== f.id))) }, icon('x')));
      }),
      h('button', { class: 'btn block', style: 'margin-top:8px', onclick: () => addField(k, other, again) }, icon('plus'), 'Añadir una casilla'),
      k.changed ? h('button', { class: 'linkbtn', style: 'margin-top:10px', onclick: async () => { if (await confirmSheet('¿Volver a lo de fábrica?', 'Se pierden los cambios de este producto en Ajustes: casillas, valores de partida y proveedores que busca. Lo escrito en vuestros productos se conserva.', { ok: 'Volver a lo de fábrica' })) { st.resetKind(typeId, code); again(); } } }, 'Volver a lo de fábrica') : null,
    ];
  }, { live: true, sig: () => sigOf(st.S.settings, st.getType(typeId)), onClose: () => { onClose?.(); nav.rerender?.(); } });
}
function addField(k, other, after) {
  let label = '', kind = 'text';
  const s = openSheet('Añadir una casilla', () => {
    const i = inp({ placeholder: 'Nombre' });
    i.addEventListener('input', () => { label = i.value.trim(); });
    return [
      other.length ? [h('p', { class: 'muted', style: 'margin-top:0' }, 'De las que ya llevan otros productos:'), h('div', { class: 'chipset' }, other.map((d) => h('button', { class: 'chip', onclick: () => { st.putKindFields(k, [...k.fields, d]); s.close(); after(); } }, icon('plus'), d.label))), h('h3', {}, 'O una nueva')] : null,
      field('Nombre', i), field('Clase', select(KINDS, kind, { onchange: (e) => { kind = e.target.value; } })),
      h('button', { class: 'btn block primary', onclick: () => {
        if (!label) return toast('Escribe un nombre');
        const id = st.newKindField(k, { label, kind, ...(['choice', 'multi'].includes(kind) ? { options: [] } : kind === 'suggest' ? { seed: [] } : {}) });
        s.close(); after();
        if (['choice', 'multi'].includes(kind)) valuesSheet(k.type.id, k.code, id, 'options', after);
      } }, 'Añadir'),
    ];
  });
}
function valuesSheet(typeId, code, fid, key, after) {
  const get = () => st.kindOf(st.getType(typeId), code), at = () => get().fields.find((x) => x.id === fid);
  const put = (list) => { st.putKindFields(get(), get().fields.map((x) => (x.id === fid ? { ...x, [key]: list } : x))); after(); };
  listSheet(at().label, {
    hint: key === 'seed' ? 'Lo que se propone al escribir. Lo que escribáis en vuestros productos se propone solo.' : null, join: true,
    items: () => { const n = new Map(); for (const v of st.ofKind(typeId, code)) for (const x of [].concat(st.valueOf(v, fid) ?? [])) n.set(x, (n.get(x) || 0) + 1); return (at()[key] || []).map((x) => ({ id: x, label: x, used: n.get(x) || 0 })); },
    rename: (x, v) => { st.renameKindValue(get(), fid, x.id, v); after(); }, move: (l) => put(l.map((x) => x.id)), add: (v) => put([...(at()[key] || []), v]),
    remove: (x) => { if (x.used && key === 'options') return toast(`La usan ${x.used}. Ponedle el nombre de otra opción para pasarlos a esa.`, { ms: 6000 }); put(at()[key].filter((y) => y !== x.id)); },
  });
}

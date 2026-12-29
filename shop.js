// Conexión con la tienda online. El gestor es la fuente de los datos de cada producto; la tienda lo es de las
// ventas, las existencias y lo que está publicado. Aquí se prepara lo que va a la web y se lee lo que vuelve de ella.
//
// Cada variante que se vende en la web lleva «shop»:
//   on        va a la tienda
//   sec       sección del menú de la web (SHOP_SECTIONS)
//   title     nombre en la web, si no vale el automático
//   limited / edition   edición limitada y de cuántas piezas
//   handle    dirección del producto en la web. Es el enlace entre los dos programas: una vez enviado, no cambia
//   sentAt / sentSig    cuándo se envió y una huella de lo enviado, para saber si hay cambios sin subir
//   status, stock, readAt   lo último que se ha leído de la tienda
//   orders    { número de pedido: unidades }, para no contar dos veces la misma venta
import * as st from './store.js';
import * as g from './google.js';
import { ZipWriter } from './zip.js';
import { SHOP_SECTIONS } from './types.js';
import { h, icon, badge, field, inp, toggle, select, toast, openSheet, download, pickFiles, fmtDateTime, setKids } from './ui.js';

export const FORMAT = 'taller-tienda';
export const FORMAT_VERSION = 1;
const NS = 'custom';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const paras = (s) => String(s || '').split(/\n{2,}/).filter(Boolean).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const isNil = (x) => x === null || x === undefined || x === '';
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

// ── Secciones de la web ────────────────────────────────────
export const sectionOf = (id) => SHOP_SECTIONS.find((s) => s.id === id) || null;
export const sectionName = (id) => { const s = sectionOf(id); return s ? (s.group === s.name ? s.name : `${s.group} › ${s.name}`) : ''; };
// Propone la sección cuando no hay duda; si la hay, se deja vacía para que la elijáis.
export function proposedSection(w, v) {
  if (w?.type === 'ilustracion') return { CAM: 'ilustracion-ropa', SUD: 'ilustracion-ropa', BOL: 'ilustracion-complementos', LAM: 'ilustracion-papel' }[v.support] || '';
  if (w?.type === 'forja' || (w?.type === 'vidriera' && !['LAM', 'PDF'].includes(v.support))) return 'otras';
  return '';
}

// ── Lo que se envía de cada variante ───────────────────────
export const shopOf = (v) => v.shop || {};
export function shopTitle(w, v) {
  const own = String(shopOf(v).title || '').trim();
  if (own) return own;
  const one = st.variantsOf(w.id).length === 1;
  return one || v.support === 'ORI' ? st.workTitle(w) : `${st.workTitle(w)} · ${v.supportName}${v.label ? ' ' + v.label : ''}`;
}
// Las fotos de proceso no van a la ficha de venta. Primero, la principal.
export function shopPhotos(w) {
  const cover = st.coverOf(w)?.id;
  return st.photosOf(w.id).filter((f) => f.tag !== 'proceso').sort((a, b) => (b.id === cover) - (a.id === cover)).slice(0, 10);
}
export function product(v) {
  const w = st.getWork(v.workId);
  if (!w) return null;
  const x = shopOf(v);
  const type = st.getType(w.type);
  const title = shopTitle(w, v);
  const handle = x.handle || g.slug(`${v.code} ${title}`);
  const f = v.fields || {};
  const unit = (type?.variantFields || []).find((d) => d.id === 'medidas')?.unit;
  const price = isNil(v.price) || isNaN(+v.price) ? null : st.round(st.S.settings.priceWithVat ? +v.price : +v.price * (1 + (+v.vat || 0) / 100));
  // Solo lo que puede ver un cliente: ni costes, ni márgenes, ni notas, ni autores.
  return {
    codigo: v.code, obra: w.code, enlace: handle, titulo: title, seccion: x.sec || '', tipo: type?.name || '', soporte: v.supportName,
    variante: v.label || '', precio: price, iva: +v.vat || 0, bajoDemanda: !!v.onDemand, existencias: v.onDemand ? null : +v.qty || 0,
    edicionLimitada: !!x.limited, piezasEdicion: x.limited && +x.edition > 0 ? +x.edition : null,
    descripcion: { es: w.descEs || '', ca: w.descCa || '' },
    material: v.material || '', acabado: v.finish || '', medidas: f.medidas ? String(f.medidas) + (unit && !/[a-z]/i.test(String(f.medidas)) ? ' ' + unit : '') : '',
    pesoGramos: +f.peso > 0 ? Math.round(+f.peso) : null, cuidados: f.cuidados || f.lavado || '', composicion: f.composicion || '',
    tallas: f.tallas || '', colores: f.colores || '', fragil: f.fragil === 'si', aptoAlimentos: f.alimentos || '',
    tematicas: [...(w.themes || [])], estilos: [...(w.styles || [])], coleccion: w.collection || '',
    fotos: shopPhotos(w).map((p, i) => `fotos/${handle}-${i + 1}.jpg`),
  };
}
const hash = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(36); };
// Las existencias no cuentan como cambio: las manda la tienda.
export function signature(v) {
  const p = product(v);
  if (!p) return '';
  const { existencias, fotos, ...rest } = p;
  return hash(JSON.stringify([rest, shopPhotos(st.getWork(v.workId)).map((f) => f.id)]));
}

// ── Qué le falta ───────────────────────────────────────────
// need: sin esto no puede ir a la tienda. tip: puede ir, pero conviene arreglarlo antes de publicarlo.
export function checkShop(v) {
  const w = st.getWork(v.workId);
  const need = [], tip = [];
  if (!w) return { need: ['la obra'], tip };
  const x = shopOf(v), f = v.fields || {};
  if (!w.name && !x.title) need.push('un nombre');
  if (isNil(v.price) || !(+v.price > 0)) need.push('el precio');
  if (!sectionOf(x.sec)) need.push('la sección de la web');
  if (v.onDemand && !x.handle) need.push('crearlo antes en el proveedor (Printful) y enlazarlo');
  if (!shopPhotos(w).length) tip.push('No tiene fotos para la ficha.');
  else if (st.getType(w.type)?.backlit && !shopPhotos(w).some((p) => p.tag === 'contraluz')) tip.push('Falta una foto a contraluz (se marca al tocar la foto).');
  if (!w.descEs) tip.push('Falta la descripción en castellano.');
  if (!w.descCa) tip.push('Falta la descripción en catalán.');
  if (!v.onDemand) {
    if (!(+v.qty > 0)) tip.push('No quedan existencias.');
    if (!f.medidas) tip.push('Faltan las medidas.');
    if (!(+f.peso > 0)) tip.push('Falta el peso: hace falta para calcular el envío.');
  }
  if (x.sec === 'ceramica-mesa' && f.alimentos !== 'si') tip.push('Sección «Mesa y té»: no consta que sea apta para alimentos.');
  if (!v.ready?.gpsr) tip.push('Los datos de seguridad del producto (GPSR) no están marcados como listos.');
  if (st.needsRights(w) && !w.rights?.ceded) tip.push('«Derechos cedidos» no está marcado.');
  for (const t of st.warningsFor(w)) if ((t.startsWith(v.code + ':') || /original/i.test(t)) && !tip.includes(t)) tip.push(t);
  return { need, tip };
}
export const STATES = { need: 'Falta algo', fresh: 'Nuevo', changed: 'Con cambios', ok: 'Al día' };
export function shopState(v) {
  if (checkShop(v).need.length) return 'need';
  const x = shopOf(v);
  if (!x.sentAt) return x.handle ? 'changed' : 'fresh';
  return x.sentSig === signature(v) ? 'ok' : 'changed';
}
// Lo que va a la tienda. Fuera: obras personales, con destino (vendida, regalada…) y variantes pausadas o retiradas.
export const shopVariants = () => st.works().filter((w) => !w.dest && !st.isPersonal(w)).flatMap((w) => st.variantsOf(w.id)).filter((v) => shopOf(v).on && !['Pausada', 'Retirada'].includes(v.state));

// ── CSV de Shopify ─────────────────────────────────────────
const META = [
  ['Código', 'codigo', (p) => p.codigo], ['Descripción en catalán', 'descripcion_ca', (p) => p.descripcion.ca],
  ['Material', 'material', (p) => p.material], ['Acabado', 'acabado', (p) => p.acabado], ['Medidas', 'medidas', (p) => p.medidas],
  ['Composición', 'composicion', (p) => p.composicion], ['Cuidados', 'cuidados', (p) => p.cuidados],
  ['Apto para alimentos', 'alimentos', (p) => ({ si: 'Sí', no: 'No' })[p.aptoAlimentos] || ''],
  ['Edición', 'edicion', (p) => (p.edicionLimitada ? (p.piezasEdicion ? `Limitada a ${p.piezasEdicion} piezas` : 'Limitada') : '')],
];
const metaHead = ([name, key]) => `${name} (product.metafields.${NS}.${key})`;
const HEAD_TEXT = ['Title', 'URL handle', 'Description', 'Type', 'Tags'];
const HEAD_PRICE = ['SKU', 'Option1 name', 'Option1 value', 'Price', 'Weight value (grams)', 'Weight unit for display'];
const HEAD_NEW = ['Vendor', 'Published on online store', 'Status', 'Charge tax', 'Inventory tracker', 'Inventory quantity', 'Requires shipping', 'Fulfillment service', 'Gift card'];
export function csvRow(p) {
  const row = {
    Title: p.titulo, 'URL handle': p.enlace, Description: paras(p.descripcion.es), Type: p.tipo,
    Tags: [`sec-${p.seccion}`, p.edicionLimitada ? 'edicion-limitada' : '', ...p.tematicas, ...p.estilos, p.coleccion].filter(Boolean).map((t) => t.replace(/,/g, ' ')).join(', '),
    SKU: p.codigo, 'Option1 name': 'Title', 'Option1 value': 'Default Title', Price: p.precio === null ? '' : p.precio.toFixed(2),
    'Weight value (grams)': p.pesoGramos ?? '', 'Weight unit for display': p.pesoGramos ? 'g' : '',
    Vendor: st.S.settings.brand || '', 'Published on online store': 'FALSE', Status: 'draft', 'Charge tax': 'TRUE', 'Inventory tracker': 'shopify',
    'Inventory quantity': p.existencias ?? 0, 'Requires shipping': 'TRUE', 'Fulfillment service': 'manual', 'Gift card': 'FALSE',
  };
  for (const m of META) row[metaHead(m)] = m[2](p);
  return row;
}
const toCsv = (head, rows) => {
  const c = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  return [head.map(c).join(','), ...rows.map((r) => head.map((k) => c(r[k])).join(','))].join('\r\n');
};
// Tres archivos, porque Shopify vacía o cambia lo que venga en una columna:
//  · nuevos: todo, como borrador.
//  · cambios: sin existencias, estado ni publicación, para no pisar lo que ya hay en la tienda.
//  · bajo demanda: solo textos y sección; el precio, las tallas y los códigos son del proveedor.
export function csvFiles(list) {
  const metas = META.map(metaHead);
  const rows = (f) => list.filter(f).map((v) => csvRow(product(v)));
  const own = (v) => !v.onDemand;
  return [
    ['1-productos-nuevos.csv', [...HEAD_TEXT, ...HEAD_NEW, ...HEAD_PRICE, ...metas], rows((v) => own(v) && !shopOf(v).handle)],
    ['2-cambios.csv', [...HEAD_TEXT, ...HEAD_PRICE, ...metas], rows((v) => own(v) && shopOf(v).handle)],
    ['3-cambios-bajo-demanda.csv', [...HEAD_TEXT, ...metas], rows((v) => v.onDemand && shopOf(v).handle)],
  ].filter((x) => x[2].length).map(([name, head, r]) => ({ name, count: r.length, text: toCsv(head, r) }));
}
// El mismo catálogo en el formato propio, para cualquier otra web o programa.
export const catalogJson = (list) => ({
  formato: FORMAT, version: FORMAT_VERSION, creado: new Date().toISOString(), marca: st.S.settings.brand || '', moneda: 'EUR', preciosConIva: true,
  secciones: SHOP_SECTIONS.map(({ id, group, name }) => ({ id, grupo: group, nombre: name })),
  productos: list.map(product),
});

async function buildZip(list, onStep) {
  const zip = new ZipWriter();
  const failed = [];
  const files = csvFiles(list);
  for (const f of files) await zip.add(f.name, f.text);
  await zip.add('catalogo.json', JSON.stringify(catalogJson(list), null, 1));
  const photos = list.flatMap((v) => { const p = product(v); return shopPhotos(st.getWork(v.workId)).map((f, i) => ({ f, path: p.fotos[i] })); });
  let done = 0;
  for (const { f, path } of photos) {
    try { const b = await g.fileBlob(f); if (b) await zip.add(path, b); else failed.push(path); } catch { failed.push(path); }
    onStep(++done, photos.length);
  }
  await zip.add('LEEME.txt', '\ufeff' + [
    'Paquete para la tienda', `Hecho el ${fmtDateTime(Date.now())}. ${plural(list.length, 'producto', 'productos')}.`, '',
    'En Shopify: Productos > Importar, un archivo cada vez.',
    ...files.map((f) => `  ${f.name}  (${f.count})  ${f.name.startsWith('1') ? 'Entran como borrador.' : 'Marca «Sobrescribir productos con identificadores coincidentes».'}`), '',
    'Fotos: Shopify no las acepta dentro del CSV. En cada producto, arrastra las que empiezan por su enlace.', '',
    'Solo la primera vez, en Shopify > Configuración > Datos personalizados > Productos, crea estos campos:',
    ...META.map(([n, k]) => `  ${n}  ->  ${NS}.${k}  (texto${k === 'descripcion_ca' ? ' de varias líneas' : ''})`), '',
    'Y una colección automática por sección, con la condición «La etiqueta es igual a»:',
    ...SHOP_SECTIONS.map((s) => `  ${sectionName(s.id)}  ->  sec-${s.id}`), '  Ediciones limitadas  ->  edicion-limitada', '',
    'catalogo.json lleva los mismos productos en un formato propio, para leerlos desde otra web o programa.',
    failed.length ? '\r\nFotos que no se han podido incluir:\r\n' + failed.map((x) => '  ' + x).join('\r\n') : '',
  ].join('\r\n'));
  return { blob: zip.finish(), failed };
}
export function markSent(list) {
  for (const v of list) {
    const p = product(v);
    st.updateShop(v.id, { handle: p.enlace, sentAt: Date.now() });
    st.updateShop(v.id, { sentSig: signature(st.getVariant(v.id)) });
  }
}

// ── Leer de la tienda ──────────────────────────────────────
export function parseCsv(text) {
  const s = String(text || '').replace(/^\ufeff/, '');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x !== '')) rows.push(row);
  const head = (rows.shift() || []).map((x) => x.trim());
  return { head, rows: rows.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? '']))) };
}
// Shopify ha cambiado los nombres de las columnas: valen los nuevos y los antiguos.
const pick = (r, ...names) => { for (const n of names) if (r[n] !== undefined && r[n] !== '') return r[n]; return ''; };
const toNum = (x) => (isNil(x) || isNaN(+x) ? null : +x);
export function readShopFile(text) {
  const { head, rows } = parseCsv(text);
  if (head.includes('Lineitem quantity')) {
    const orders = {}, byKey = {}, head1 = {}, sums = {};
    const cancelled = new Set(rows.filter((r) => r['Cancelled at']).map((r) => r.Name));
    for (const r of rows) {
      const sku = (r['Lineitem sku'] || '').trim(), n = toNum(r['Lineitem quantity']);
      if (r.Name && !isNil(r.Total) && !head1[r.Name]) head1[r.Name] = r;   // el total y la fecha solo vienen en la primera fila del pedido
      if (!r.Name || !n) continue;
      const key = sku || r['Lineitem name'];
      (byKey[key] = byKey[key] || { sku, name: r['Lineitem name'] || sku, orders: {} }).orders[r.Name] = (cancelled.has(r.Name) ? 0 : n) + (byKey[key].orders[r.Name] || 0);
      const line = Math.max(0, (toNum(r['Lineitem price']) || 0) * n - (toNum(r['Lineitem discount']) || 0));
      sums[r.Name] = (sums[r.Name] || 0) + line;
      const part = byKey[key].parts = byKey[key].parts || {};
      part[r.Name] = (part[r.Name] || 0) + line;
      orders[r.Name] = 1;
    }
    // Lo cobrado por cada producto: su parte del total del pedido (con envío y descuentos), menos lo devuelto.
    for (const l of Object.values(byKey)) {
      l.info = {};
      for (const o of Object.keys(l.orders)) {
        const f = head1[o], total = f ? toNum(f.Total) : null;
        const share = sums[o] ? l.parts[o] / sums[o] : null;
        const amount = total !== null && share !== null ? (total - (toNum(f['Refunded Amount']) || 0)) * share : sums[o] ? l.parts[o] : null;
        l.info[o] = { amount: amount === null ? null : st.round(amount), date: String(f ? f['Paid at'] || f['Created at'] || '' : '').slice(0, 10) };
      }
    }
    return { kind: 'orders', count: Object.keys(orders).length, lines: Object.values(byKey) };
  }
  if (head.includes('URL handle') || head.includes('Handle')) {
    const by = {}; const codeCol = head.find((k) => k.includes(`metafields.${NS}.codigo`));
    for (const r of rows) {
      const handle = pick(r, 'URL handle', 'Handle');
      if (!handle) continue;
      const p = (by[handle] = by[handle] || { handle, title: '', status: '', skus: [], code: '', price: null, stock: null, variants: 0 });
      p.title = p.title || r.Title || '';
      p.status = p.status || String(r.Status || '').toLowerCase();
      if (codeCol && r[codeCol]) p.code = r[codeCol].trim();
      const price = toNum(pick(r, 'Price', 'Variant Price')), stock = toNum(pick(r, 'Inventory quantity', 'Variant Inventory Qty'));
      const sku = pick(r, 'SKU', 'Variant SKU').replace(/^'/, '').trim();
      if (sku) p.skus.push(sku);
      if (price !== null || sku) p.variants++;
      if (p.price === null) p.price = price;
      if (stock !== null) p.stock = (p.stock || 0) + stock;
    }
    return { kind: 'products', items: Object.values(by) };
  }
  return null;
}
const allVariants = () => st.works().flatMap((w) => st.variantsOf(w.id));
export function matchProduct(p) {
  const vs = allVariants();
  return vs.find((v) => shopOf(v).handle === p.handle) || vs.find((v) => p.code && v.code === p.code) || vs.find((v) => p.skus.includes(v.code)) || null;
}
const STATUS = { active: 'Publicado', draft: 'Borrador', archived: 'Archivado', unlisted: 'Oculto' };
export const statusName = (x) => STATUS[x] || x || '';

export function planProducts(items) {
  return items.map((p) => {
    const v = matchProduct(p);
    const here = v ? product(v) : null;
    const diffs = [];
    if (v && !v.onDemand && p.stock !== null && p.stock !== (+v.qty || 0)) diffs.push({ k: 'qty', on: true, label: `Existencias: en la tienda ${p.stock}, aquí ${+v.qty || 0}`, val: p.stock });
    if (v && !v.onDemand && p.price !== null && here.precio !== p.price) diffs.push({ k: 'price', on: false, label: `Precio: en la tienda ${st.fmtMoney(p.price)}, aquí ${st.fmtMoney(here.precio) || 'sin precio'}`, val: p.price });
    return { p, vid: v?.id || '', diffs };
  });
}
export function applyProducts(plan) {
  let n = 0;
  for (const { p, vid, diffs } of plan) {
    const v = st.getVariant(vid);
    if (!v) continue;
    n++;
    if (st.getWork(v.workId).sell !== 'si') st.updateWork(v.workId, { sell: 'si' });
    // Un producto enlazado por primera vez: lo que hay aquí todavía no se ha enviado.
    st.updateShop(vid, { on: true, handle: p.handle, status: p.status, stock: p.stock, readAt: Date.now(), ...(shopOf(v).sec ? {} : { sec: proposedSection(st.getWork(v.workId), v) }) });
    const patch = {};
    if (p.status === 'active' && ['Borrador', 'Muestra pedida', 'Aprobada'].includes(v.state)) patch.state = 'Publicada';
    for (const d of diffs.filter((x) => x.on)) {
      if (d.k === 'qty') patch.qty = Math.max(0, d.val);
      if (d.k === 'price') patch.price = st.S.settings.priceWithVat ? d.val : st.round(d.val / (1 + (+v.vat || 0) / 100));
    }
    if (Object.keys(patch).length) st.updateVariant(vid, patch);
    if ('qty' in patch && patch.qty === 0) st.markSoldOut(v.workId);
  }
  return n;
}
export const soldOnline = (v) => Object.values(shopOf(v).orders || {}).reduce((a, n) => a + (+n || 0), 0);
export function planOrders(lines) {
  const used = new Set();
  return lines.map((l) => {
    const v = l.sku ? allVariants().find((x) => x.code === l.sku) : null;
    const old = v ? shopOf(v).orders || {} : {};
    const news = Object.entries(l.orders).filter(([k, n]) => (old[k] ?? 0) !== n);
    // Pedidos que ya se habían apuntado a mano con «Vendida una»: se quedan con el pedido, sin contarlos dos veces.
    const twins = {};
    if (v) for (const [k, n] of Object.entries(l.orders)) {
      if (!n || st.S.sales[st.orderSaleId(k, v.id)]) continue;
      const m = st.manualTwin(v.id, l.info?.[k]?.date, used);
      if (m) { twins[k] = m.id; used.add(m.id); }
    }
    return { l, vid: v?.id || '', units: news.reduce((a, [k, n]) => a + n - (old[k] ?? 0), 0), twins };
  });
}
export function applyOrders(plan, { join = true } = {}) {
  let n = 0;
  for (const { l, vid, units, twins } of plan) {
    const v = st.getVariant(vid);
    if (!v) continue;
    st.updateShop(vid, { orders: { ...(shopOf(v).orders || {}), ...l.orders } });
    for (const [k, u] of Object.entries(l.orders)) st.syncOrderSale(vid, k, { units: u, ...(l.info?.[k] || {}) }, join ? twins?.[k] : null);
    n += units;
  }
  return n;
}

// ── Pantallas ──────────────────────────────────────────────
const stateBadge = (s) => badge(STATES[s], { need: 'warn', fresh: 'low', changed: 'low', ok: 'ok' }[s]);

// Bloque de la ficha de una variante.
export function shopBlock(vid, refresh) {
  const v = st.getVariant(vid), w = st.getWork(v.workId), x = shopOf(v);
  const upd = (patch) => { st.updateShop(vid, patch); refresh(); };
  const kids = [toggle('Vender en la web', !!x.on, 'Pasa a la lista de productos de la tienda', (on) => {
    if (on && w.sell !== 'si') st.updateWork(w.id, { sell: 'si' });
    const ch = st.shopChannel();
    if (on && (st.S.settings.channels || []).includes(ch) && !(v.channels || []).includes(ch)) st.updateVariant(vid, { channels: [...(v.channels || []), ch] });
    upd({ on, ...(on && !x.sec ? { sec: proposedSection(w, v) } : {}) });
  })];
  if (x.on) {
    const { need, tip } = checkShop(v);
    const title = inp({ value: x.title || '', placeholder: shopTitle(w, { ...v, shop: {} }) });
    title.addEventListener('change', () => upd({ title: title.value.trim() }));
    const ed = inp({ inputmode: 'numeric', value: x.edition || '', placeholder: 'De cuántas piezas' });
    ed.addEventListener('change', () => upd({ edition: +ed.value > 0 ? Math.round(+ed.value) : null }));
    const groups = [...new Set(SHOP_SECTIONS.filter((s) => !s.off || s.id === x.sec).map((s) => s.group))];
    const sec = h('select', { class: 'inp', onchange: (e) => upd({ sec: e.target.value }) }, h('option', { value: '', selected: !x.sec }, 'Elegir…'),
      groups.map((gr) => h('optgroup', { label: gr }, SHOP_SECTIONS.filter((s) => s.group === gr && (!s.off || s.id === x.sec)).map((s) => h('option', { value: s.id, selected: s.id === x.sec }, s.name)))));
    kids.push(
      h('p', { class: 'row-sub', style: 'margin:8px 0' }, stateBadge(shopState(v)), ' ', [x.status ? `en la tienda: ${statusName(x.status).toLowerCase()}` : '', x.sentAt ? `enviado el ${fmtDateTime(x.sentAt)}` : '', soldOnline(v) ? plural(soldOnline(v), 'vendida', 'vendidas') : ''].filter(Boolean).join(' · ')),
      field('Sección de la web', sec), field('Nombre en la web', title, 'Vacío: se usa el que se ve en gris'),
      toggle('Edición limitada', !!x.limited, null, (on) => upd({ limited: on })), x.limited ? field('Piezas de la edición', ed) : null,
      need.length ? h('div', { class: 'note-box' }, 'Para enviarlo falta: ' + need.join(', ') + '.') : null,
      tip.length ? h('details', { class: 'hint' }, h('summary', {}, `${plural(tip.length, 'cosa', 'cosas')} por repasar`), h('ul', { class: 'imp-doubts' }, tip.map((t) => h('li', {}, t)))) : null,
      h('button', { class: 'btn small', onclick: () => previewSheet(vid) }, icon('image'), 'Ver cómo queda en la web'));
  }
  return h('fieldset', {}, h('legend', {}, 'Tienda online'), kids);
}

// Vista previa con el aspecto de la web.
export function previewSheet(vid) {
  let ca = false;
  const s = openSheet('Vista previa', () => {
    const v = st.getVariant(vid), w = st.getWork(v.workId), p = product(v), cover = shopPhotos(w)[0];
    const img = h('div', { style: 'aspect-ratio:1;background:#d3dac6;border-radius:16px 9px 20px 11px;overflow:hidden;display:grid;place-items:center' }, 'Sin foto');
    if (cover) g.thumbURL(cover).then((u) => { if (u) setKids(img, h('img', { src: u, alt: '', style: 'width:100%;height:100%;object-fit:cover' })); });
    const facts = [['Medidas', p.medidas], ['Material', p.material], ['Acabado', p.acabado], ['Composición', p.composicion], ['Tallas', p.tallas], ['Cuidados', p.cuidados]].filter((x) => x[1]);
    const text = ca ? p.descripcion.ca : p.descripcion.es;
    return [
      h('div', { style: 'background:#fbf8f1;color:#33291f;border-radius:12px;padding:18px;display:grid;gap:12px' },
        h('div', { style: 'font-size:13px;color:#65574a' }, sectionName(p.seccion) || 'Sin sección'), img,
        h('div', { style: 'font:700 28px/1.1 Alegreya,Georgia,serif' }, p.titulo),
        p.edicionLimitada ? h('div', { style: 'color:#a4573a;font-weight:700' }, p.piezasEdicion ? `Edición limitada a ${p.piezasEdicion} piezas` : 'Edición limitada') : null,
        h('div', { style: 'font:700 22px Alegreya,Georgia,serif' }, st.fmtMoney(p.precio) || 'Sin precio'),
        h('div', { style: 'white-space:pre-line' }, text || (ca ? 'Falta la descripción en catalán.' : 'Falta la descripción en castellano.')),
        facts.length ? h('div', {}, facts.map(([k, x]) => h('div', {}, h('b', {}, k + ': '), String(x)))) : null,
        h('div', { style: 'background:#33291f;color:#fbf8f1;text-align:center;padding:12px;border-radius:9px 19px 11px 17px;font-weight:700' }, p.bajoDemanda || p.existencias > 0 ? 'Añadir a la cesta' : 'Agotado')),
      h('button', { class: 'btn block', onclick: () => { ca = !ca; s.refresh(); } }, ca ? 'Ver en castellano' : 'Ver en catalán'),
      h('p', { class: 'hint' }, 'Es una aproximación: el aspecto final depende del diseño de la tienda.'),
    ];
  });
}

export function shopSheet() {
  let busy = null, onlyPending = true;
  const off = new Set();
  const brand = inp({ value: st.S.settings.brand || '', placeholder: 'El nombre de la marca' });
  brand.addEventListener('change', () => st.putSettings({ brand: brand.value.trim() }));
  const s = openSheet('Tienda online', () => {
    if (busy) return h('p', {}, `Preparando… ${busy[0]} de ${plural(busy[1], 'foto', 'fotos')}`);
    const all = shopVariants().map((v) => ({ v, state: shopState(v) }));
    const count = (k) => all.filter((x) => x.state === k).length;
    const list = onlyPending ? all.filter((x) => x.state !== 'ok') : all;
    const chosen = list.filter((x) => x.state !== 'need' && !off.has(x.v.id)).map((x) => x.v);
    return [
      h('p', { class: 'muted' }, 'Lo que escribís aquí es lo que sale en la web. Las ventas, las existencias y lo publicado se leen de la tienda.'),
      field('Marca', brand),
      h('h3', {}, 'De aquí a la tienda'),
      all.length ? h('p', {}, Object.keys(STATES).filter(count).map((k) => `${STATES[k]}: ${count(k)}`).join(' · ')) : h('p', { class: 'note-box' }, 'Todavía no hay productos. En la ficha de una variante, marcad «Vender en la web».'),
      all.length ? toggle('Ver solo lo pendiente', onlyPending, null, (on) => { onlyPending = on; s.refresh(); }) : null,
      list.map(({ v, state }) => {
        const w = st.getWork(v.workId), c = checkShop(v);
        return h('div', { class: 'imp' + (state === 'need' || off.has(v.id) ? ' off' : '') },
          state === 'need' ? h('b', {}, `${v.code} · ${shopTitle(w, v)}`) : toggle(`${v.code} · ${shopTitle(w, v)}`, !off.has(v.id), [STATES[state], sectionName(shopOf(v).sec), st.fmtMoney(product(v).precio)].filter(Boolean).join(' · '), (on) => { if (on) off.delete(v.id); else off.add(v.id); s.refresh(); }),
          c.need.length ? h('div', { class: 'row-sub' }, 'Falta: ' + c.need.join(', ')) : c.tip.length ? h('div', { class: 'row-sub' }, `${plural(c.tip.length, 'cosa', 'cosas')} por repasar`) : null,
          h('button', { class: 'linkbtn', onclick: async () => { const { openVariant } = await import('./work.js'); openVariant(v.id, () => s.refresh()); } }, 'Abrir'));
      }),
      h('button', { class: 'btn block primary', disabled: !chosen.length, onclick: () => send(chosen) }, icon('download'), chosen.length ? `Preparar ${plural(chosen.length, 'producto', 'productos')}` : 'Nada que enviar'),
      h('p', { class: 'hint' }, 'Descarga un ZIP con los archivos para Shopify, las fotos con su nombre y las instrucciones. Los productos nuevos entran como borrador. Nunca lleva costes, márgenes ni autores.'),
      h('h3', {}, 'De la tienda aquí'),
      h('button', { class: 'btn block', onclick: () => readFiles(() => s.refresh()) }, icon('plus'), 'Traer datos de la tienda'),
      h('p', { class: 'hint' }, 'En Shopify, exportad Productos o Pedidos en CSV y elegid aquí el archivo. Antes de guardar se ve todo.'),
    ];
  });
  async function send(list) {
    busy = [0, list.flatMap((v) => shopPhotos(st.getWork(v.workId))).length]; s.refresh();
    try {
      const { blob, failed } = await buildZip(list, (a, b) => { busy = [a, b]; s.refresh(); });
      download(`para-la-tienda-${st.ymd()}.zip`, blob);
      busy = null; s.refresh();
      const c = openSheet('¿Lo has subido a la tienda?', () => [
        h('p', {}, 'Importa los archivos en Shopify siguiendo LEEME.txt y vuelve aquí. Así el gestor sabe qué está al día.'),
        failed.length ? h('p', { class: 'note-box' }, `${plural(failed.length, 'foto no ha entrado', 'fotos no han entrado')}: están apuntadas en LEEME.txt.`) : null,
        h('button', { class: 'btn block primary', onclick: () => { markSent(list); c.close(); s.refresh(); toast('Marcado como enviado'); } }, 'Sí, ya está subido'),
        h('button', { class: 'btn block', onclick: () => c.close() }, 'Todavía no'),
      ]);
    } catch (e) { busy = null; s.refresh(); toast('No se ha podido hacer: ' + e.message, { ms: 7000 }); }
  }
}

async function readFiles(onDone) {
  const [file] = await pickFiles('.csv,text/csv');
  if (!file) return;
  const r = readShopFile(await file.text());
  if (!r) return toast('No parece una exportación de productos o de pedidos de Shopify.', { ms: 6000 });
  if (r.kind === 'orders') {
    const plan = planOrders(r.lines), known = plan.filter((x) => x.vid), lost = plan.filter((x) => !x.vid);
    const total = known.reduce((a, x) => a + x.units, 0);
    const twins = known.reduce((a, x) => a + Object.keys(x.twins).length, 0);
    let join = true;
    const s = openSheet('Pedidos de la tienda', () => [
      h('p', {}, `${plural(r.count, 'pedido', 'pedidos')} en el archivo. ${plural(total, 'unidad nueva', 'unidades nuevas')} por apuntar.`),
      known.filter((x) => x.units).map((x) => h('div', { class: 'imp' }, h('b', {}, `${x.l.sku} · ${x.l.name}`), h('div', { class: 'row-sub' }, `${x.units > 0 ? '+' : ''}${x.units}`))),
      lost.length ? h('p', { class: 'note-box' }, 'Sin ficha en el gestor (no se apuntan): ' + lost.map((x) => x.l.name).join(', ')) : null,
      twins ? toggle(twins === 1 ? 'Una ya estaba apuntada a mano' : `${twins} ya estaban apuntadas a mano`, join, 'Son del mismo producto y de esos días: se juntan con su pedido para no contarlas dos veces', (on) => { join = on; }) : null,
      h('p', { class: 'hint' }, 'Las ventas pasan también a Economía, con su fecha y lo cobrado. Aquí no cambian las existencias. Para poner al día las existencias, traed después la exportación de productos.'),
      h('button', { class: 'btn block primary', disabled: !known.length, onclick: () => { applyOrders(plan, { join }); s.close(); toast('Ventas apuntadas'); onDone(); } }, 'Guardar'),
    ]);
    return;
  }
  const plan = planProducts(r.items);
  const opts = () => [['', 'Sin enlazar'], ...allVariants().filter((v) => !shopOf(v).handle && !plan.some((x) => x.auto && x.vid === v.id)).map((v) => [v.id, `${v.code} · ${shopTitle(st.getWork(v.workId), v)}`])];
  plan.forEach((x) => { x.auto = !!x.vid; });
  const s = openSheet('Productos de la tienda', () => [
    h('p', {}, `${plural(plan.length, 'producto', 'productos')} en la tienda, ${plan.filter((x) => x.vid).length} con ficha aquí.`),
    plan.map((x) => h('div', { class: 'imp' }, h('b', {}, x.p.title || x.p.handle), h('div', { class: 'row-sub' }, [x.auto ? st.getVariant(x.vid).code : '', statusName(x.p.status)].filter(Boolean).join(' · ')),
      x.auto ? x.diffs.map((d) => toggle(d.label, d.on, 'Usar el dato de la tienda', (on) => { d.on = on; })) : field('Enlazar con', select(opts(), x.vid, { onchange: (e) => { x.vid = e.target.value; } }), 'Para los de Printful: elegid la variante que le corresponde'))),
    h('button', { class: 'btn block primary', onclick: () => {
      const ids = plan.map((x) => x.vid).filter(Boolean);
      if (new Set(ids).size !== ids.length) return toast('Hay dos productos enlazados con la misma variante.');
      const n = applyProducts(plan); s.close(); toast(plural(n, 'ficha actualizada', 'fichas actualizadas')); onDone();
    } }, 'Guardar'),
  ]);
}

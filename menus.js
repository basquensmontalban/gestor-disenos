// Menús de la app: las listas de opciones que se eligen en las fichas. Las de fábrica están en types.js;
// los cambios hechos en Ajustes › Menús y listas se guardan en settings.menus y se aplican encima.
// Lo que se guarda en cada obra es el «id», así que cambiar un nombre no toca los datos. Las opciones fijas (locked)
// tienen un significado para la app: se pueden renombrar, ordenar u ocultar, pero no eliminar.
import * as T from './types.js';

const m = (id, title, group, list, locked = [], hint = '') => ({ id, title, group, list, locked, hint, kind: 'pairs' });
export const MENUS = [
  m('sell', 'Tienda o personal', 'Obras', T.SELL, ['si', 'quiza', 'no'], 'Solo las de «Para la tienda» van a la web. Las personales no salen en la vista normal.'),
  m('dests', 'Destino', 'Obras', T.DESTS, ['', 'vendida', 'descartada'], 'Una obra con destino ya no se ofrece en la tienda.'),
  m('photoTags', 'Etiquetas de las fotos', 'Obras', T.PHOTO_TAGS, ['', 'proceso', 'contraluz'], 'Las fotos de proceso no van a la web.'),
  m('variantStates', 'Estado de la variante', 'Variantes y venta', T.VARIANT_STATES, ['Borrador', 'Muestra pedida', 'Aprobada', 'Publicada', 'Pausada', 'Retirada'], 'En pausa y retiradas no se envían a la tienda.'),
  { ...m('methods', 'Método de producción', 'Variantes y venta', T.METHODS, ['digital', 'molde', 'serie', 'unica'], 'Cada método propone una escalabilidad.'), kind: 'methods' },
  m('scal', 'Escalabilidad', 'Variantes y venta', T.SCAL_LEVELS, ['Muy alta', 'Media', 'Baja', 'Ninguna'], 'De más a menos: el orden se usa en Números.'),
  { ...m('vats', 'Tipos de IVA', 'Variantes y venta', T.VATS, [21, 10], 'Poned el porcentaje, por ejemplo 5.'), kind: 'vats' },
  { ...m('sections', 'Secciones de la web', 'Variantes y venta', T.SHOP_SECTIONS, T.SHOP_SECTIONS.map((x) => x.id), 'Donde se coloca cada producto. Las nuevas viajan a la tienda, pero en el menú de la web hay que crearlas aparte.'), kind: 'sections' },
  m('decisions', 'Decisión', 'Muestras', T.DECISIONS, ['aprobada']),
  m('fits', 'Tallaje', 'Muestras', T.FITS),
  m('vs', 'Frente a la serigrafía', 'Muestras', T.VS),
  m('supStates', 'Situación', 'Proveedores', T.SUPPLIER_STATES, ['descartado'], 'Los descartados no salen al comparar precios.'),
  m('supPay', 'Formas de pago', 'Proveedores', T.SUPPLIER_PAY),
  m('supExtra', 'Datos añadidos por vosotros', 'Proveedores', T.SUPPLIER_EXTRA, [], 'Cada uno es una casilla más en la ficha de todos los proveedores: «Tiene muestrario», «Horario de recogida»…'),
  m('expenseCats', 'Categorías de gasto', 'Economía', T.EXPENSE_CATS, ['muestras']),
  m('askReactions', 'Reacción', 'Registro de la calle', T.ASK_REACTIONS),
  m('askWho', 'Quién pregunta', 'Registro de la calle', T.ASK_WHO),
];
export const menu = (id) => MENUS.find((x) => x.id === id);

const readList = (d) => (d.kind === 'methods' ? Object.entries(d.list).map(([id, x]) => ({ id, label: x.name, scal: x.scal }))
  : d.kind === 'sections' ? d.list.map((x) => ({ id: x.id, label: x.name, group: x.group })) : d.list.map(([id, label]) => ({ id, label })));
for (const d of MENUS) d.base = readList(d);

// Lista completa de un menú: el orden y los nombres guardados, y al final lo que haya de fábrica que no conozcan.
export function menuItems(id, saved) {
  const d = menu(id);
  const list = Array.isArray(saved?.[id]) ? saved[id] : [];
  const known = new Set(list.map((x) => x.id));
  return [...list.map((x) => ({ ...(d.base.find((b) => b.id === x.id) || {}), ...x })), ...d.base.filter((b) => !known.has(b.id))]
    .filter((x) => !x.gone && x.label !== undefined).map((x) => ({ ...x, locked: d.locked.includes(x.id), factory: d.base.some((b) => b.id === x.id) }));
}
let last = '';
// Pone los menús guardados en las listas que usa toda la app (las mismas listas, cambiadas por dentro).
export function applyMenus(saved) {
  const key = JSON.stringify(saved || {});
  if (key === last) return;
  last = key;
  for (const d of MENUS) {
    const items = menuItems(d.id, saved);
    if (d.kind === 'methods') {
      for (const k of Object.keys(d.list)) delete d.list[k];
      for (const x of items) d.list[x.id] = { name: x.label, scal: x.scal || '', off: !!x.off };
    } else if (d.kind === 'sections') d.list.splice(0, d.list.length, ...items.map((x) => ({ id: x.id, group: x.group || 'Otras', name: x.label, off: !!x.off })));
    else d.list.splice(0, d.list.length, ...items.map((x) => Object.assign([x.id, x.label], { off: !!x.off })));
  }
}
export const menuName = (id, value) => (menu(id).list.find((x) => x[0] === value)?.[1] ?? value ?? '') || '';

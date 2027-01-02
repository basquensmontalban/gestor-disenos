// Menús de la app: las listas de opciones que se eligen en las fichas. Las de fábrica están en types.js;
// los cambios hechos en Ajustes › Menús y listas se guardan en settings.menus y se aplican encima.
// Lo que se guarda en cada obra es el «id», así que cambiar un nombre no toca los datos. Las opciones fijas (locked)
// tienen un significado para la app: se pueden renombrar, ordenar u ocultar, pero no eliminar.
import * as T from './types.js';

const m = (id, title, group, list, locked = [], hint = '') => ({ id, title, group, list, locked, hint, kind: 'pairs' });
export const MENUS = [
  m('sell', 'Tienda o personal', 'Obras', T.SELL, ['si', 'quiza', 'no'], 'Solo las de «Para la tienda» van a la web. Las personales no salen en la vista normal.'),
  m('dests', 'Destino', 'Obras', T.DESTS, ['', 'vendida', 'descartada'], 'Una obra con destino ya no se ofrece en la tienda.'),
  m('phases', 'Fases de las imágenes', 'Obras', T.PHASES, ['lapiz', 'linea', 'acuarela', 'fachada', 'lugar', 'vector'], 'En qué punto está cada imagen de un diseño. La app reconoce sola las de fábrica; las que añadáis, cuando el nombre del archivo las lleva.'),
  m('wears', 'Para qué prendas', 'Obras', T.WEARS, ['claras', 'oscuras', 'todas'], 'De las imágenes sin fondo. La app propone una de las tres de fábrica según el dibujo; las que añadáis, cuando el nombre del archivo las lleva.'),
  m('photoTags', 'Etiquetas de las fotos', 'Obras', T.PHOTO_TAGS, ['', 'proceso', 'contraluz'], 'Las fotos de proceso no van a la web.'),
  m('variantStates', 'Estado del producto', 'Productos y venta', T.VARIANT_STATES, ['Borrador', 'Muestra pedida', 'Aprobada', 'Publicada', 'Pausada', 'Retirada'], 'Los que están en pausa y los retirados no se envían a la tienda.'),
  m('axes', 'En qué cambian los productos', 'Productos y venta', T.AXES, ['color', 'talla', 'tamano'], 'Color, talla, tamaño… Qué opciones se ofrecen en cada producto se cambia en Ajustes › Productos.'),
  { ...m('methods', 'Método de producción', 'Productos y venta', T.METHODS, ['digital', 'molde', 'serie', 'unica'], 'Cada método propone una escalabilidad.'), kind: 'methods' },
  m('scal', 'Escalabilidad', 'Productos y venta', T.SCAL_LEVELS, ['Muy alta', 'Media', 'Baja', 'Ninguna'], 'De más a menos: el orden se usa en Números.'),
  { ...m('vats', 'Tipos de IVA', 'Productos y venta', T.VATS, [21, 10], 'Poned el porcentaje, por ejemplo 5.'), kind: 'vats' },
  { ...m('sections', 'Secciones de la web', 'Productos y venta', T.SHOP_SECTIONS, T.SHOP_SECTIONS.map((x) => x.id), 'Donde se coloca cada producto. Las nuevas viajan a la tienda, pero en el menú de la web hay que crearlas aparte.'), kind: 'sections' },
  m('decisions', 'Decisión', 'Muestras', T.DECISIONS, ['aprobada']),
  m('fits', 'Tallaje', 'Muestras', T.FITS),
  m('vs', 'Frente a la serigrafía', 'Muestras', T.VS),
  m('supStates', 'Situación', 'Proveedores', T.SUPPLIER_STATES, ['descartado'], 'Los descartados no salen al comparar precios.'),
  m('supPay', 'Formas de pago', 'Proveedores', T.SUPPLIER_PAY),
  m('supExtra', 'Datos añadidos por vosotros', 'Proveedores', T.SUPPLIER_EXTRA, [], 'Cada uno es una casilla más en la ficha de todos los proveedores: «Tiene muestrario», «Horario de recogida»…'),
  m('outStates', 'Situación', 'Tiendas físicas', T.OUTLET_STATES, ['mirar', 'activa', 'cerrada'], 'Las de «Ya no» se quedan al final de la lista.'),
  m('outKinds', 'Clase de tienda', 'Tiendas físicas', T.OUTLET_KINDS),
  m('outDeals', 'Acuerdo', 'Tiendas físicas', T.OUTLET_DEALS, ['deposito', 'firme', 'alquiler'], 'De fábrica: en depósito pagan lo vendido menos su comisión, o compran las piezas, o pagáis vosotros el espacio. Los que añadáis funcionan como un depósito.'),
  m('outSpaces', 'Clases de espacio', 'Tiendas físicas', T.OUTLET_SPACES),
  m('outExtra', 'Datos añadidos por vosotros', 'Tiendas físicas', T.OUTLET_EXTRA, [], 'Cada uno es una casilla más en la ficha de todas las tiendas.'),
  m('jobStates', 'Situación de un encargo', 'Calendario', T.JOB_STATES, ['nuevo', 'aceptado', 'haciendo', 'listo', 'entregado', 'anulado']),
  m('calKinds', 'Tipos de evento', 'Calendario', T.CAL_KINDS, ['pago', 'cobro', 'pedido', 'tienda', 'reserva', 'encargo', 'reponer', 'tarea', 'apertura', 'muestra', 'diseno', 'campana', 'anuncio', 'impuesto', 'feria', 'otro'], 'El color y el aviso de cada uno se cambian en Ajustes › Calendario.'),
  m('expenseCats', 'Categorías de gasto', 'Economía', T.EXPENSE_CATS, ['muestras']),
  m('moveKinds', 'Qué ha pasado (movimientos)', 'Existencias y materiales', T.MOVE_KINDS, ['inicial', 'entrada', 'venta', 'devolucion', 'traslado', 'recuento'], 'Los motivos por los que entra o sale una pieza o un material.'),
  m('materialCats', 'Clases de material', 'Existencias y materiales', T.MATERIAL_CATS),
  m('materialUnits', 'Unidades de medida', 'Existencias y materiales', T.MATERIAL_UNITS, ['ud']),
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

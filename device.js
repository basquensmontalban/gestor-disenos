// Ajustes de ESTE aparato (cada aparato tiene los suyos). Se guardan en el aparato y en Drive.
import { kvGet, kvSet } from './db.js';
import { uid } from './store.js';

export const DEFAULTS = {
  name: '',
  person: null,               // quién usa este aparato (id de persona)
  theme: 'auto',              // auto | light | dark
  fontScale: 1,               // 1 | 1.1 | 1.2
  cardSize: 'm',              // s | m | l
  view: 'cards',              // cards | table (la tabla solo en pantalla ancha)
  sort: 'recent',             // recent | code | name
  typeTab: '',                // tipo elegido en las pestañas de arriba ('' = todos)
  filters: { mine: false, author: '', state: '', dest: '', sell: '', theme: '', collection: '', tag: '', prod: '', pub: '', bg: '' },
  lastType: 'ilustracion',    // tipo marcado por defecto en el alta rápida
  lastOrigin: 'Digital',
  open: { productos: true, general: true, tipo: false, fotos: true, archivos: false, calle: true, textos: false, notas: false, p_datos: true, p_var: true, p_fotos: true, p_precio: true, p_muestras: true, p_venta: false, p_stock: true, p_mas: false },
  showProgress: true,         // indicador «7/15 campos»
  tabs: { hoy: true, ads: true, samples: true, sup: true, stock: true, nums: true, eco: true, web: true, tiendas: true, cal: true, listas: true },   // pestañas que se ven (Diseños y Ajustes siempre)
  tabOrder: [],               // orden de las pestañas (vacío = el de fábrica; Ajustes va siempre al final)
  startTab: 'hoy',            // qué se ve al abrir la app: hoy | works
  hoyOff: [],                 // apartados de «Hoy» que no se ven
  hoyOrder: [],               // y su orden (vacío = el de fábrica)
  planOpen: true,             // los pasos para abrir la tienda, al final de Listas, desplegados
  askButton: true,            // botón «＋1» de la calle en las tarjetas de la galería
  exportSnooze: 0,            // hasta cuándo no recordar la copia completa fuera de Google
  recent: [],                 // lo último abierto desde el buscador general
  scanKeep: true,             // fichas de escaneos: guardar también el original a tamaño completo
};

export let D = null;
const TAB_IDS = ['hoy', 'works', 'stock', 'eco', 'cal', 'listas', 'ads', 'tiendas', 'samples', 'sup', 'nums', 'web'];
export const tabOrder = () => { const o = (D?.tabOrder || []).filter((x) => TAB_IDS.includes(x)); const left = TAB_IDS.filter((x) => !o.includes(x)); return o.length && left.includes('hoy') ? ['hoy', ...o, ...left.filter((x) => x !== 'hoy')] : [...o, ...left]; };   // «Hoy» entra la primera aunque ya hubiera un orden puesto
const listeners = new Set();
export const onDeviceChange = (fn) => listeners.add(fn);

function guessName() {
  const ua = navigator.userAgent;
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return 'Android';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  return 'Este aparato';
}

// Completa con los valores por defecto (también dentro de los objetos anidados).
function withDefaults(o) {
  const out = { ...DEFAULTS, ...(o || {}) };
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = { ...v, ...((o || {})[k] || {}) };
  }
  return out;
}

export async function loadDevice() {
  D = withDefaults(await kvGet('device'));
  // Los filtros duran mientras la app está abierta (también al ir a Google y volver). Al abrirla de nuevo se ve todo.
  if (!sessionStorage.getItem('filters_live')) D.filters = { ...DEFAULTS.filters };
  sessionStorage.setItem('filters_live', '1');
  if (!D.id) {
    D.id = uid();
    D.name = D.name || guessName();
    D.u = Date.now();
    await kvSet('device', D);
  }
}

export function setDevice(patch, { quiet = false } = {}) {
  Object.assign(D, patch, { u: Date.now() });
  kvSet('device', D);
  if (!quiet) listeners.forEach((f) => f());
}

// Cambia una opción dentro de un objeto anidado, p. ej. setDeviceIn('filters', 'mine', true).
export function setDeviceIn(group, key, value, opts) {
  setDevice({ [group]: { ...D[group], [key]: value } }, opts);
}

// Aplica una configuración recuperada (se mantiene el identificador de este aparato).
export function applyDevice(settings) {
  const { id, u, ...rest } = settings || {};
  const keepName = D.name;
  setDevice({ ...withDefaults(rest), name: rest.name || keepName });
}

export function resetDevice() {
  const { id, name, person } = D;
  setDevice({ ...withDefaults({}), id, name, person });
}

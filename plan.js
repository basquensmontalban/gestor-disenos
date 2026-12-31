// Fechas que la app calcula para el Calendario: cuándo reponer, cuándo llegan las muestras, campañas e impuestos.
import * as st from './store.js';

const at = (d) => Date.parse(d + 'T12:00:00Z'), iso = (t) => new Date(t).toISOString().slice(0, 10);
const add = (d, n) => iso(at(d) + Math.round(n) * 864e5), days = (a, b) => Math.round((at(b) - at(a)) / 864e5);
const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '');

// ── Lo que tarda en llegar ─────────────────────────────────
export const supplierDays = (name) => { const s = st.supplierByName(name); return +s?.daysMax || +s?.daysMin || st.supplierUse(name || '').days || null; };
export const restockDays = (v) => st.kindFor(v).days || supplierDays(v.fields?.proveedor) || null;

// ── Reponer ────────────────────────────────────────────────
// Ritmo de los últimos 90 días. Con menos de tres unidades vendidas no se calcula nada: sería inventarlo.
export function paceOf(vid) {
  const today = st.ymd(), l = st.allSales().filter((x) => x.variantId === vid && isDay(x.date) && x.date <= today), last = l.filter((x) => days(x.date, today) <= 90);
  const n = st.sumBy(last, (x) => x.units);
  if (n < 3) return null;
  return n / Math.min(90, Math.max(30, days(l.map((x) => x.date).sort()[0], today)));
}
// Lo que está en marcha deja de contar en cuanto entran unidades.
export const restockOf = (v) => (v.restock?.eta && !st.movesOf(v.id).some((m) => m.kind === 'entrada' && m.n > 0 && m.c > v.restock.c) ? v.restock : null);
export const putRestock = (vid, r) => { const v = st.getVariant(vid); if (!v) return; const u = st.stamp(); v.restock = r ? { c: u, ...r } : null; v.u = u; st.commit(); };
export function startRestock(vid) {
  const v = st.getVariant(vid), n = restockDays(v) || 14;
  putRestock(vid, { at: st.ymd(), eta: add(st.ymd(), n) });
  return () => putRestock(vid, null);
}
// Qué día conviene reponer: antes de quedarse en la cantidad de aviso, contando lo que tarda en llegar.
export function restockDay(v) {
  if (!st.counted(v) || v.method === 'unica' || v.support === 'ORI' || restockOf(v)) return null;
  const pace = paceOf(v.id);
  if (!pace) return null;
  const today = st.ymd(), lim = Math.max(0, v.lowAt === null || v.lowAt === undefined || v.lowAt === '' ? +(st.S.settings.lowStock ?? 2) : +v.lowAt), lead = restockDays(v) || 0;
  const n = Math.floor((st.freeOf(v) - lim) / pace - lead);
  if (n > 60) return null;
  let date = n <= 0 ? today : add(today, n);
  if (n > 7) date = add(date, -((new Date(at(date)).getUTCDay() + 6) % 7));   // en semanas: el cálculo no da para más, y así no baila de un día a otro
  return { date, month: Math.round(pace * 30), lead, left: st.freeOf(v) };
}
export const restockable = () => st.works().filter((w) => !w.dest).flatMap((w) => st.variantsOf(w.id)).filter((v) => st.counted(v) && !['Pausada', 'Retirada'].includes(v.state));

// ── Muestras ───────────────────────────────────────────────
export function sampleEta(x) {
  if (x.received || !isDay(x.ordered)) return null;
  if (isDay(x.eta)) return { date: x.eta };
  const n = supplierDays(x.supplier), date = n && add(x.ordered, n);
  return date && days(date, st.ymd()) <= 30 ? { date, est: n } : null;   // las antiguas sin marcar no se convierten en atrasos
}

// ── Campañas e impuestos ───────────────────────────────────
// Apagados de inicio. Al encenderlos se guarda el día: nada anterior sale como atrasado.
const nth = (y, m, wd, k) => { const d = new Date(Date.UTC(y, m - 1, 1, 12)); return iso(d.getTime() + (((wd - d.getUTCDay() + 7) % 7) + (k - 1) * 7) * 864e5); };
export const CAMPAIGNS = [['reyes', 'Reyes', (y) => `${y}-01-06`], ['valentin', 'San Valentín', (y) => `${y}-02-14`], ['padre', 'Día del Padre', (y) => `${y}-03-19`], ['jordi', 'Sant Jordi', (y) => `${y}-04-23`], ['madre', 'Día de la Madre', (y) => nth(y, 5, 0, 1)], ['black', 'Black Friday', (y) => add(nth(y, 11, 4, 4), 1)], ['navidad', 'Navidad', (y) => `${y}-12-25`]];
export const calSets = () => st.S.settings.calSets || {};
export const putSet = (id, on) => st.putSettings({ calSets: { ...calSets(), [id]: on ? st.ymd() : '' } });
export const prepDays = () => +(st.S.settings.calPrep ?? 45);
export const calDone = (key) => !!st.S.settings.calDone?.[key];
export function setCalDone(key, on) { const d = { ...(st.S.settings.calDone || {}) }; if (on) d[key] = st.ymd(); else delete d[key]; st.putSettings({ calDone: d }); return () => setCalDone(key, !on); }
const QUARTERS = [['-04-20', 0, '1.er', 'del 1 al 20 de abril'], ['-07-20', 0, '2.º', 'del 1 al 20 de julio'], ['-10-20', 0, '3.er', 'del 1 al 20 de octubre'], ['-01-30', -1, '4.º', 'del 1 al 30 de enero']];
export function datedSets(from, to) {
  const out = [], today = st.ymd(), sets = calSets(), y0 = +from.slice(0, 4), y1 = +to.slice(0, 4) + 1;
  const years = (since) => { const a = Math.max(y0, +since.slice(0, 4)); return Array.from({ length: Math.max(0, y1 - a + 1) }, (_, i) => a + i); };
  for (const [id, name, day] of CAMPAIGNS) {
    if (!sets[id]) continue;
    for (const y of years(sets[id])) {
      const d = day(y), key = `campprep|${id}|${y}`;
      if (d < sets[id]) continue;
      out.push({ key: `camp|${id}|${y}`, kind: 'campana', date: d, title: name, sub: '', src: { t: 'camp' }, done: d < today, fixed: true });
      const p = add(d, -prepDays());
      if (prepDays()) out.push({ key, kind: 'campana', date: p < sets[id] ? sets[id] : p, title: name, verb: 'Preparar', sub: `es el ${new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`, src: { t: 'campprep', key }, done: calDone(key) || d < today, fixed: true });
    }
  }
  if (sets.iva) for (const y of years(sets.iva)) for (const [md, dy, q, when] of QUARTERS) {
    const date = y + md, key = `iva|${date}`;
    if (date >= sets.iva) out.push({ key, kind: 'impuesto', date, title: `Impuestos del ${q} trimestre de ${y + dy}`, sub: `se presentan ${when}`, src: { t: 'iva', key }, done: calDone(key), fixed: true });
  }
  return out;
}

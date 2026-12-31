// Encargos a medida: los datos. Un encargo no toca Economía hasta que se entrega: entonces se convierte en una venta.
//   { title, client, contact, due, state, price, vat, got (señal), gotTo, kind ('tipo:CÓDIGO'), days, workId, notes, saleId, doneAt }
import * as st from './store.js';
import { crud } from './ledger.js';
import { kindOf, putKind } from './kinds.js';

export const jobsDb = crud('jobs', () => ({ title: '', client: '', contact: '', due: '', state: 'aceptado', price: null, vat: 21, got: null, gotTo: '', kind: '', days: null, workId: null, notes: '', saleId: null, doneAt: '' }));
const CLOSED = ['entregado', 'anulado'];
export const jobOpen = (j) => !CLOSED.includes(j.state);
export const allJobs = () => st.alive(st.S.jobs).sort((a, b) => jobOpen(b) - jobOpen(a) || (jobOpen(a) ? String(a.due || '9999').localeCompare(String(b.due || '9999')) : String(b.doneAt).localeCompare(String(a.doneAt))) || b.c - a.c);
export const jobLeft = (j) => Math.max(0, st.round((+j.price || 0) - (+j.got || 0)));
export const jobPhotos = (id) => st.alive(st.S.files).filter((f) => !f.trashed && f.jobId === id).sort((a, b) => (a.c || 0) - (b.c || 0));

// ── Días que se tarda en tener listo un producto ───────────
const split = (key) => { const i = key.indexOf(':'); return [key.slice(0, i), key.slice(i + 1)]; };
export const kindDays = (key) => { if (!key) return null; const [t, code] = split(key); return +kindOf(st.getType(t), code).days || null; };
export const kindList = () => st.types().flatMap((t) => (t.supports || []).map((x) => [`${t.id}:${x.code}`, `${t.name}: ${x.name}`]));
export const jobDays = (j) => +j.days || kindDays(j.kind) || 0;
const before = (date, n) => new Date(Date.parse(date + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
export const jobStart = (j) => (j.due && jobDays(j) ? before(j.due, jobDays(j)) : '');
// Lo escrito en el primer encargo de un tipo de producto vale para los siguientes.
export function putDays(j, n) {
  if (n && j.kind && !kindDays(j.kind)) { putKind(...split(j.kind), { days: n }); jobsDb.update(j.id, { days: null }); return true; }
  jobsDb.update(j.id, { days: n && n === kindDays(j.kind) ? null : n });
  return false;
}
// Cuándo hay que empezar el pedido de una tienda: cuenta lo que más tarda de lo que aún no tenéis.
export function orderDays(x) {
  return Math.max(0, ...x.lines.filter((l) => { const n = st.linePending(l); return l.variantId && n && st.getVariant(l.variantId) && st.atHand(l.variantId, l.combo) < n; }).map((l) => +st.kindFor(st.getVariant(l.variantId)).days || 0));
}
export const orderStart = (x) => { const n = x.due ? orderDays(x) : 0; return n ? before(x.due, n) : ''; };

// Al eliminarlo, sus fotos van a la papelera. Devuelve cómo deshacerlo.
export function removeJob(id) {
  const t = st.stamp(), photos = jobPhotos(id);
  for (const f of photos) { f.trashed = t; f.u = t; }
  const copy = jobsDb.remove(id);
  return () => { const u = st.stamp(); for (const { id: k } of photos) { const f = st.S.files[k]; if (f && !f.del) { f.trashed = null; f.u = u; } } jobsDb.restore(copy); };
}

// ── Entregar ───────────────────────────────────────────────
export function deliverJob(id, { paid = true, date = st.ymd() } = {}) {
  const j = st.clone(jobsDb.get(id)), w = st.getWork(j.workId), left = jobLeft(j);
  const s = st.addSale({ workId: w?.id || null, code: w?.code || '', name: ['Encargo', j.title].filter(Boolean).join(': '), date, amount: j.price === null ? null : st.round(j.price), vat: j.vat, cost: null, fee: null, ship: null, owed: !paid && left > 0, got: !paid && left > 0 ? j.got : null, paidAt: paid ? date : '', paidTo: j.gotTo || '', notes: j.client ? `Encargo de ${j.client}` : '' }, { stock: false });
  jobsDb.update(id, { state: 'entregado', saleId: s.id, doneAt: date });
  return () => { st.deleteSale(s.id); jobsDb.update(id, { state: j.state, saleId: null, doneAt: '' }); };
}

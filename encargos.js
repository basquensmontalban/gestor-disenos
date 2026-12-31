// Encargos a medida: lista (dentro de Calendario) y ficha. Los datos están en jobs.js.
import * as st from './store.js';
import * as jb from './jobs.js';
import { JOB_STATES, VATS } from './types.js';
import { openSale } from './economy.js';
import { addPhotos, thumbImg, openPhoto } from './files.js';
import { h, icon, badge, field, inp, numInput, num, select, toast, openSheet, chips, suggestInput, pickFiles, nav } from './ui.js';

const euro = (n) => st.fmtMoney(st.round(n) || 0);
const comma = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));
const day = (d) => new Date(d + 'T12:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) === st.ymd().slice(0, 4) ? {} : { year: 'numeric' }) });
const euros = (i) => h('div', { class: 'inline' }, i, h('span', { class: 'unit' }, '€'));
const stateName = (s) => JOB_STATES.find((x) => x[0] === s)?.[1] || s;
export const jobTitle = (j) => j.title || (j.client ? `Encargo de ${j.client}` : 'Encargo sin título');

export function deliverSheet(id, onDone) {
  const j = jb.jobsDb.get(id), left = jb.jobLeft(j);
  let date = st.ymd();
  const go = (paid) => { const undo = jb.deliverJob(id, { paid, date }); s.close(); onDone?.(); toast('Entregado. La venta ya está en Economía', { action: 'Deshacer', ms: 7000, onAction: undo }); };
  const s = openSheet('Entregar el encargo', () => {
    const d = inp({ type: 'date', value: date }); d.addEventListener('change', () => { date = d.value || date; });
    return [
      h('p', { style: 'margin-top:0' }, h('b', {}, jobTitle(j)), j.price === null ? '' : `: ${euro(j.price)}${+j.got ? `, con ${euro(j.got)} de señal` : ''}`),
      j.price === null ? h('p', { class: 'note-box' }, 'No tiene precio. La venta se apunta igual y después se pone el importe.') : null,
      field('Fecha', d),
      h('button', { class: 'btn block primary', onclick: () => go(true) }, icon('check'), left && +j.got ? `Entregado, y han pagado los ${euro(left)}` : 'Entregado y pagado'),
      left ? h('button', { class: 'btn block', onclick: () => go(false) }, `Entregado, falta cobrar ${euro(left)}`) : null,
    ];
  });
}

export function openJob(id, { fresh = false } = {}) {
  let more = false, self = false;
  const upd = (patch, again) => { self = true; jb.jobsDb.update(id, patch); self = false; if (again) s.refresh(); };
  const s = openSheet(fresh ? 'Nuevo encargo' : 'Encargo', () => {
    const j = jb.jobsDb.get(id);
    if (!j) { setTimeout(() => s.close(), 0); return []; }
    const text = (key, props) => { const i = inp({ value: j[key] || '', autocomplete: 'off', ...props }); i.addEventListener('change', () => upd({ [key]: i.value.trim() }, key === 'contact')); return i; };
    const money = (key) => { const i = numInput(comma(j[key])); i.addEventListener('change', () => { const n = num(i.value.trim()); upd({ [key]: n === null || isNaN(n) ? null : st.round(n) }, true); }); return euros(i); };
    const due = inp({ type: 'date', value: j.due || '' }); due.addEventListener('change', () => upd({ due: due.value }, true));
    const days = inp({ type: 'text', inputmode: 'numeric', value: jb.jobDays(j) || '', placeholder: 'Sin decir' });
    days.addEventListener('change', () => { const n = Math.round(num(days.value.trim()) || 0); self = true; const all = jb.putDays(j, n > 0 ? n : null); self = false; if (all) toast('Vale también para los próximos de este tipo'); s.refresh(); });
    const notes = h('textarea', { class: 'inp', placeholder: 'Medidas, colores, texto…' }, j.notes || ''); notes.addEventListener('change', () => upd({ notes: notes.value.trim() }));
    const seen = (key) => [...new Set(jb.allJobs().filter((x) => x.id !== id).map((x) => x[key]).filter(Boolean))];
    const works = st.works().map((w) => [w.id, [w.code, st.workTitle(w)].filter(Boolean).join(' ')]), w = st.getWork(j.workId), sale = st.getSale(j.saleId), start = jb.jobStart(j);
    const pick = async (capture) => { const fs = await pickFiles('image/*', { multiple: !capture, capture }); if (fs.length) { await addPhotos(fs, { jobId: id }); s.refresh(); } };
    if (j.kind || j.workId || jb.jobPhotos(id).length || j.contact) more = true;
    const c = String(j.contact || '').trim(), tel = c.replace(/[^\d+]/g, '');
    const link = /^\S+@\S+\.\S+$/.test(c) ? ['mailto:' + c, 'Escribir'] : tel.length >= 9 && /^[\d+\s().-]+$/.test(c) ? ['tel:' + tel, 'Llamar'] : null;
    return [
      field('Qué te han pedido', text('title', { placeholder: 'Retrato de un perro, A4…' })),
      h('div', { class: 'grid2' }, field('Para quién', suggestInput(j.client, seen('client'), (v) => { const same = jb.allJobs().find((x) => x.id !== id && x.client === v && x.contact); upd({ client: v, ...(same && !j.contact ? { contact: same.contact } : {}) }); })), field('Lo quiere para el', due)),
      h('div', { class: 'grid2' }, field('Precio (con IVA)', money('price')), field('Señal ya cobrada', money('got'))),
      j.price !== null && jb.jobOpen(j) ? h('p', { class: 'hint' }, `Al entregarlo faltarán por cobrar ${euro(jb.jobLeft(j))}.${+j.got ? ' La señal entrará en Economía ese día, con el resto.' : ''}`) : null,
      +j.got && st.people().length > 1 && jb.jobOpen(j) ? field('Quién tiene la señal', chips(st.payers(), j.gotTo || '', (p) => upd({ gotTo: p }))) : null,
      sale ? null : field('Cómo va', chips(JOB_STATES.filter((x) => x[0] !== 'entregado' || j.state === 'entregado').map((x) => Object.assign([x[0], x[1]], { off: x.off })), j.state, (v) => upd({ state: v }, true), { allowNone: false })),
      field('Notas', notes),
      !more ? h('button', { class: 'linkbtn', onclick: () => { more = true; s.refresh(); } }, 'Días de trabajo, contacto, fotos y más') : [
        h('div', { class: 'grid2' }, field('Tipo de producto', select([['', 'Sin decir'], ...jb.kindList()], j.kind, { onchange: (e) => upd({ kind: e.target.value, days: null }, true) })), field('Días para hacerlo', days, start && jb.jobOpen(j) ? `Hay que empezar el ${day(start)}` : 'Con la entrega, dice cuándo empezar')),
        field('Teléfono, correo o Instagram', text('contact')),
        link ? h('a', { class: 'btn small', href: link[0] }, link[1]) : null,
        field('Diseño', suggestInput(w ? works.find((x) => x[0] === w.id)?.[1] || '' : '', works.map((x) => x[1]), (v) => { const hit = works.find((x) => st.norm(x[1]) === st.norm(v)); if (v && !hit) toast('Elige uno de la lista'); upd({ workId: hit?.[0] || null }, true); }, { placeholder: 'Si sale de uno vuestro' })),
        field('Fotos de referencia', h('div', { class: 'pgrid' }, jb.jobPhotos(id).map((f) => h('button', { class: 'pth', 'aria-label': 'Ver la foto', onclick: () => openPhoto(f.id, { onChange: () => s.refresh() }) }, thumbImg(f))),
          h('button', { class: 'pth add', onclick: () => pick(true) }, icon('camera'), 'Foto'), h('button', { class: 'pth add', onclick: () => pick(false) }, icon('images'), 'Galería'))),
        field('IVA', select(VATS, j.vat, { onchange: (e) => upd({ vat: +e.target.value }) }))],
      fresh ? h('button', { class: 'btn block primary', onclick: () => s.close() }, 'Listo') : sale ? h('button', { class: 'btn block', onclick: () => { s.close(); openSale(sale.id, () => nav.rerender()); } }, `Entregado el ${day(j.doneAt)}: ver la venta`)
        : j.state !== 'anulado' ? h('button', { class: 'btn block primary', onclick: () => { document.activeElement?.blur?.(); s.close(); deliverSheet(id, () => nav.rerender()); } }, icon('check'), 'Entregar') : null,
      fresh ? null : h('div', { class: 'btn-row' }, h('button', { class: 'btn small danger', onclick: () => { const undo = jb.removeJob(id); s.close(); toast(sale ? 'Encargo eliminado. La venta se queda.' : 'Encargo eliminado', { action: 'Deshacer', ms: 7000, onAction: undo }); } }, icon('trash'), 'Eliminar')),
    ];
  }, { live: true, sig: () => JSON.stringify([jb.jobsDb.get(id), jb.jobPhotos(id).map((f) => f.id)]), onClose: () => {
    document.activeElement?.blur?.();
    const j = jb.jobsDb.get(id);
    if (j && !j.title && !j.client && !j.notes && j.price === null && !j.due && !j.contact && !jb.jobPhotos(id).length) jb.jobsDb.remove(id);
    nav.rerender();
  } });
  const auto = s.auto; s.auto = () => (self ? s.seen() : auto());
  if (fresh) setTimeout(() => s.body.querySelector('input')?.focus(), 250);
}
export const newJob = (data = {}) => openJob(jb.jobsDb.add(data).id, { fresh: true });

function jobRow(j) {
  const ph = jb.jobPhotos(j.id)[0] || (st.getWork(j.workId) && st.coverOf(st.getWork(j.workId))), on = jb.jobOpen(j), late = on && j.due && j.due < st.ymd(), start = jb.jobStart(j);
  return h('button', { class: 'row', 'data-pick': 'j:' + j.id, onclick: () => openJob(j.id) }, h('span', { class: 'ficon' }, h('span', { class: 'ph' }, icon('edit')), ph ? thumbImg(ph) : null),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, jobTitle(j)),
      h('div', { class: 'row-sub' + (late ? ' bad' : '') }, [j.title ? j.client : '', on ? (j.due ? `para el ${day(j.due)}` : 'sin fecha') : j.doneAt ? `entregado el ${day(j.doneAt)}` : '', on && start && ['nuevo', 'aceptado'].includes(j.state) ? `empezar el ${day(start)}` : ''].filter(Boolean).join(' · '))),
    h('div', { class: 'row-qty', style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end' }, j.price === null ? null : h('span', { style: 'font-weight:600;white-space:nowrap' }, euro(j.price)), on ? badge(stateName(j.state), j.state === 'listo' ? 'ok' : j.state === 'nuevo' ? 'warn' : '') : j.state === 'anulado' ? badge(stateName(j.state)) : null));
}
export function jobsView() {
  const all = jb.allJobs(), on = all.filter(jb.jobOpen), off = all.filter((j) => !jb.jobOpen(j));
  if (!all.length) return [h('div', { class: 'empty' }, icon('edit'), h('p', {}, h('b', {}, 'Ningún encargo.')), h('p', {}, 'Cuando os pidan algo a medida, apuntad aquí para quién es, el precio, la señal y la entrega. Al entregarlo se convierte en una venta.'))];
  return [
    on.length ? h('div', { class: 'estats two' }, h('div', { class: 'estat' }, h('span', {}, 'En marcha'), h('b', {}, String(on.length)), h('small', {}, euro(st.sumBy(on, (j) => +j.price || 0)))), h('div', { class: 'estat' }, h('span', {}, 'Por cobrar al entregar'), h('b', {}, euro(st.sumBy(on, jb.jobLeft))), h('small', {}, `${euro(st.sumBy(on, (j) => +j.got || 0))} en señales`))) : h('p', { class: 'muted' }, 'No hay ninguno en marcha.'),
    h('div', { class: 'list' }, on.map(jobRow)),
    off.length ? h('details', { style: 'margin-top:16px' }, h('summary', { class: 'muted' }, `Terminados (${off.length})`), h('div', { class: 'list', style: 'margin-top:8px' }, off.map(jobRow))) : null,
  ];
}
const cq = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`, cn = (x) => (x === null || x === undefined || x === '' ? '' : String(st.round(x)).replace('.', ','));
export const jobsCsv = () => '\ufeff' + [['Encargo', 'Cliente', 'Contacto', 'Entrega', 'Estado', 'Precio', 'Señal', 'Falta', 'Diseño', 'Entregado el', 'Notas'], ...jb.allJobs().map((j) => [j.title, j.client, j.contact, j.due, stateName(j.state), cn(j.price), cn(j.got), jb.jobOpen(j) ? cn(jb.jobLeft(j)) : '', st.getWork(j.workId)?.code, j.doneAt, j.notes])].map((r) => r.map(cq).join(';')).join('\r\n');

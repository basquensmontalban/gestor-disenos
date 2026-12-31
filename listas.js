// Pestaña Listas: apartados, elementos con niveles y su ficha. Los datos están en todo.js.
import * as st from './store.js';
import * as td from './todo.js';
import * as c from './calendar.js';
import * as gc from './gcal.js';
import { LINKS } from './agenda.js';
import { addPhotos, thumbImg, openPhoto } from './files.js';
import { D } from './device.js';
import { planBlock, findSteps, planToggle, planText } from './pasos.js';
import { startDrag, dragging } from './drag.js';
import { h, icon, badge, field, inp, toggle, select, toast, openSheet, confirmSheet, chips, suggestInput, pickFiles, copyText, setKids, nav } from './ui.js';

let sec = '', find = '', under = '', showDone = false;
const shut = new Set(), draft = {};
const fmt = (d) => new Date(d + 'T12:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) === st.ymd().slice(0, 4) ? {} : { year: 'numeric' }) });
const near = (d) => { const n = c.daysBetween(st.ymd(), d); return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n < 0 ? `hace ${-n} días` : fmt(d); };
const nameOf = (l) => LINKS[l.t]?.list().find((x) => x[0] === l.id)?.[1] || '';
export const nextDate = (x) => { const from = c.addDays(x.date > st.ymd() ? x.date : st.ymd(), 1); return c.expand(x.date, x.rule, from, c.addDays(from, 800))[0] || ''; };
export function check(x, done) {
  const on = !x.done, { undo, next } = td.setItemDone(x.id, on, nextDate);
  done?.();
  if (on) toast(next ? `Hecho. La próxima, ${near(next)}` : 'Hecho', { action: 'Deshacer', ms: 6000, onAction: undo });
}
const redraw = () => nav.render();   // aunque el cursor esté en «Añadir», que es lo normal al apuntar varias seguidas
const focus = (id) => setTimeout(() => document.getElementById(id)?.focus({ preventScroll: true }), 0);

// Una línea para escribir: Intro añade y deja el cursor listo para la siguiente.
function adder(id, placeholder, where) {
  const i = inp({ id, value: draft[id] || '', placeholder, autocomplete: 'off', enterkeyhint: 'send', 'aria-label': placeholder });
  const go = (text) => { const made = td.addLines({ ...where, text }); draft[id] = ''; if (!made.length) return; if (where.parent) shut.delete(where.parent); redraw(); focus(id); if (made.length > 1) toast(`${made.length} añadidas`); };
  i.addEventListener('input', () => { draft[id] = i.value; });
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(i.value); } if (e.key === 'Escape' && where.parent) { under = ''; redraw(); } });
  i.addEventListener('paste', (e) => { const t = e.clipboardData?.getData('text/plain') || ''; if (/\n/.test(t.trim())) { e.preventDefault(); go(i.value.trim() ? `${i.value.trim()}\n${t}` : t); } });
  return h('div', { class: 'ladd' }, i, h('button', { class: 'btn', onclick: () => { go(i.value); focus(id); } }, icon('plus'), 'Añadir'));
}
function subOf(x, { path = false } = {}) {
  const late = x.date && !x.done && x.date < st.ymd(), kids = td.kidsOf(x.id), ph = td.itemPhotos(x.id).length;
  const bits = [path ? [td.getSec(td.secOf(x))?.name, ...td.pathOf(x).map((p) => p.text)].filter(Boolean).join(' › ') : '', x.date && !x.done ? `${near(x.date)}${x.rule ? ', se repite' : ''}` : '', kids.length ? `${kids.filter((k) => k.done).length} de ${kids.length}` : '', st.personNames(x.who || []), ...(x.links || []).map(nameOf), ph ? (ph === 1 ? 'una foto' : `${ph} fotos`) : '', x.notes ? x.notes.split('\n')[0].slice(0, 80) : ''].filter(Boolean);
  return bits.length ? h('div', { class: 'row-sub' + (late ? ' bad' : '') }, bits.join(' · ')) : null;
}
function rowOf(x, depth, opts = {}) {
  const kids = opts.flat ? [] : td.kidsOf(x.id), open = !shut.has(x.id), ph = td.itemPhotos(x.id)[0];
  return [h('div', { class: 'litem' + (x.done ? ' done' : ''), style: `--d:${Math.min(depth, 8)}`, 'data-item': x.id, 'data-pick': 'l:' + x.id },
    opts.flat || x.done && !depth ? null : grip(x),
    kids.length ? h('button', { class: 'ltog' + (open ? ' open' : ''), 'aria-label': `${open ? 'Plegar' : 'Desplegar'} ${x.text}`, 'aria-expanded': String(open), onclick: () => { if (open) shut.add(x.id); else shut.delete(x.id); redraw(); } }, icon('chevron')) : h('span', { class: 'ltog' }),
    h('button', { class: 'check', 'aria-label': `${x.done ? 'Quitar la marca de' : 'Marcar como hecho'} ${x.text}`, onclick: () => check(x, redraw) }, x.done ? icon('check') : null),
    h('button', { class: 'ltext', onclick: () => openItem(x.id) }, h('div', { class: 'row-title' }, x.star ? h('span', { class: 'lstar' }, icon('star')) : null, x.text), subOf(x, opts)),
    ph ? h('button', { class: 'lph', 'aria-label': 'Ver la foto', onclick: () => openPhoto(ph.id, { onChange: () => nav.rerender() }) }, thumbImg(ph)) : null,
    opts.flat ? null : h('button', { class: 'icon-btn', 'aria-label': `Añadir dentro de ${x.text}`, title: 'Añadir dentro', onclick: () => { under = under === x.id ? '' : x.id; shut.delete(x.id); redraw(); if (under) focus('add-' + x.id); } }, icon('plus'))),
  open ? kids.map((k) => rowOf(k, depth + 1)) : null,
  under === x.id && !opts.flat ? h('div', { class: 'lin', style: `--d:${Math.min(depth + 1, 8)}` }, adder('add-' + x.id, `Dentro de «${x.text.slice(0, 40)}»`, { parent: x.id })) : null];
}
// ── Ordenar ────────────────────────────────────────────────
// El asa: se arrastra, o con el teclado: arriba y abajo cambian el orden; izquierda y derecha, el nivel.
function grip(x) {
  const key = (e) => { const f = { ArrowUp: () => td.shift(x.id, -1), ArrowDown: () => td.shift(x.id, 1), ArrowRight: () => td.indent(x.id), ArrowLeft: () => td.outdent(x.id) }[e.key]; if (f) { e.preventDefault(); f(); redraw(); setTimeout(() => document.querySelector(`[data-item="${x.id}"] .grip`)?.focus(), 0); } };
  return h('button', { class: 'grip', 'aria-label': `Mover ${x.text}`, title: 'Arrastra para mover', onkeydown: key, onpointerdown: (e) => {
    const box = e.currentTarget.closest('.llist');
    startDrag(e, { box, id: x.id, levels: true, rows: () => [...box.querySelectorAll('.litem')].map((el) => ({ el, id: el.dataset.item, depth: td.pathOf(td.getItem(el.dataset.item)).length })), drop: ({ id, index, depth, list }) => {
      let parent = '', before = null;
      for (let i = index - 1; i >= 0 && depth; i--) if (list[i].depth === depth - 1) { parent = list[i].id; break; }
      for (let i = index; i < list.length && list[i].depth >= depth; i++) if (list[i].depth === depth) { before = list[i].id; break; }
      if (parent) shut.delete(parent);
      td.placeItem(id, { sec, parent, before }); redraw();
    } });
  } }, icon('grip'));
}
function secRows(open, again) {
  const box = h('div', { class: 'llist' }, td.allSecs().map((x, i) => h('div', { class: 'litem', style: '--d:0', 'data-sec': x.id },
    h('button', { class: 'grip', 'aria-label': `Mover ${x.name}`, title: 'Arrastra para mover', onkeydown: (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); td.placeSec(x.id, Math.max(0, i + d)); again(); setTimeout(() => document.querySelector(`[data-sec="${x.id}"] .grip`)?.focus(), 0); } },
      onpointerdown: (e) => startDrag(e, { box, id: x.id, rows: () => [...box.children].filter((el) => el.dataset.sec).map((el) => ({ el, id: el.dataset.sec, depth: 0 })), drop: ({ id, index }) => { td.placeSec(id, index); again(); } }) }, icon('grip')),
    h('button', { class: 'ltext', onclick: () => open(x.id) }, h('div', { class: 'row-title' }, x.name || 'Sin nombre'), h('div', { class: 'row-sub' }, x.desc)), icon('chevron'))));
  return box;
}
function orderSheet() {
  const by = (k, t) => h('button', { class: 'btn small', onclick: () => { const undo = td.sortItems(sec, k); s.close(); redraw(); toast(`Ordenado: ${t.toLowerCase()}`, { action: 'Deshacer', ms: 7000, onAction: undo }); } }, t);
  const s = openSheet('Ordenar', () => [
    h('h3', { style: 'margin-top:0' }, `Lo que hay en «${td.getSec(sec)?.name || ''}»`),
    h('div', { class: 'btn-row' }, by('star', 'Importante primero'), by('fecha', 'Por fecha'), by('nombre', 'Por nombre'), by('nuevo', 'Lo último primero')),
    h('p', { class: 'hint' }, 'Para colocarlos a mano, arrastra los seis puntos de cada elemento. Hacia la derecha entra en el de arriba; hacia la izquierda sale.'),
    h('h3', {}, 'Los apartados'), secRows((id) => { s.close(); openSec(id); }, () => s.refresh())], { onClose: () => nav.rerender() });
}

export function renderListas(main) {
  if (dragging) { setTimeout(() => nav.rerender(), 600); return; }   // no se redibuja mientras se arrastra
  const secs = td.allSecs();
  if (!secs.some((s) => s.id === sec)) sec = secs[0]?.id || '';
  const cur = td.getSec(sec), roots = sec ? td.rootsOf(sec) : [], on = roots.filter((x) => !x.done), off = roots.filter((x) => x.done).sort((a, b) => b.done.localeCompare(a.done));
  const box = inp({ type: 'search', value: find, placeholder: 'Buscar en las listas', 'aria-label': 'Buscar en las listas' }), out = h('div', {});
  const paint = () => {
    const q = st.norm(find).trim();
    if (q) { const ps = findSteps(q), l = td.allItems().filter((x) => st.norm([x.text, x.notes, ...(x.links || []).map(nameOf)].join(' ')).includes(q)); return setKids(out, l.length || ps.length ? [l.length ? h('div', { class: 'llist' }, l.map((x) => rowOf(x, 0, { flat: true, path: true }))) : null, ps.length ? [h('h4', {}, 'Pasos para abrir la tienda'), h('div', { class: 'llist' }, ps)] : null] : h('p', { class: 'muted' }, 'No hay nada con ese texto.')); }
    setKids(out,
      h('div', { class: 'chips' }, secs.map((s) => { const n = td.openCount(s.id); return h('button', { class: 'chip' + (s.id === sec ? ' on' : ''), onclick: () => { sec = s.id; under = ''; showDone = false; redraw(); } }, s.name || 'Sin nombre', n ? h('span', { class: 'n' }, String(n)) : null); }),
        h('button', { class: 'chip', 'aria-label': 'Nuevo apartado', onclick: () => newSec() }, icon('plus'))),
      !cur ? h('div', { class: 'empty' }, icon('list'), h('p', {}, h('b', {}, 'No hay ningún apartado.')), h('button', { class: 'btn', onclick: () => newSec() }, 'Crear uno')) : [
        h('div', { class: 'ldesc' }, h('p', { class: 'muted' }, cur.desc || 'Sin descripción'), h('button', { class: 'linkbtn', onclick: () => openSec(sec) }, 'Editar'),
          h('button', { class: 'linkbtn', onclick: orderSheet }, 'Ordenar'),
          roots.length ? h('button', { class: 'linkbtn', onclick: async () => toast(await copyText(`${cur.name}\n\n${td.asText(on, 0, extraOf)}`) ? 'Copiado: lo que está sin hacer' : 'No se ha podido copiar') }, 'Copiar') : null),
        adder('add-top', 'Escribe y pulsa Intro', { sec }),
        on.length ? h('div', { class: 'llist' }, on.map((x) => rowOf(x, 0))) : h('p', { class: 'muted', style: 'margin:18px 2px' }, off.length ? 'Todo hecho.' : 'Todavía no hay nada. También puedes pegar aquí una lista entera.'),
        off.length ? h('button', { class: 'linkbtn', style: 'margin-top:14px', onclick: () => { showDone = !showDone; redraw(); } }, `${showDone ? 'Ocultar' : 'Ver'} lo hecho (${off.length})`) : null,
        off.length && showDone ? [h('div', { class: 'llist' }, off.map((x) => rowOf(x, 0))), h('button', { class: 'btn small', style: 'margin-top:10px', onclick: async () => { if (!(await confirmSheet('¿Eliminar lo hecho?', `Se eliminan ${off.length === 1 ? 'un elemento hecho' : `${off.length} elementos hechos`} de «${cur.name}», con lo que llevan dentro.`, { ok: 'Eliminar', danger: true }))) return; const undo = off.map((x) => td.removeItem(x.id)); redraw(); toast('Eliminados', { action: 'Deshacer', ms: 7000, onAction: () => undo.forEach((f) => f()) }); } }, icon('trash'), 'Eliminar lo hecho')] : null], planBlock());
  };
  box.addEventListener('input', () => { find = box.value; paint(); });
  setKids(main, h('div', { class: 'bar' }, h('div', { class: 'search', style: 'flex:1' }, icon('search'), box)), out);
  paint();
}
const extraOf = (x) => { const b = [x.star ? 'importante' : '', x.date ? fmt(x.date) : '', ...(x.links || []).map(nameOf)].filter(Boolean); return b.length ? ` (${b.join(', ')})` : ''; };

// ── Apartados ──────────────────────────────────────────────
function newSec() { const id = td.addSec(); sec = id; find = ''; openSec(id, true); }
function openSec(id, fresh = false) {
  let gone = false;
  const s = openSheet(fresh ? 'Nuevo apartado' : 'Apartado', () => {
    const x = td.getSec(id); if (!x) return [];
    const l = td.allSecs(), i = l.findIndex((y) => y.id === id), n = td.rootsOf(id).reduce((a, y) => a + 1 + td.below(y.id).length, 0);
    const name = inp({ value: x.name, placeholder: 'Compras, preparar una feria…' }); name.addEventListener('change', () => td.putSec(id, { name: name.value.trim() || x.name }));
    const desc = h('textarea', { class: 'inp', placeholder: 'En pocas palabras' }, x.desc || ''); desc.addEventListener('change', () => td.putSec(id, { desc: desc.value.trim() }));
    return [field('Nombre', name), field('Qué va aquí', desc),
      fresh ? h('button', { class: 'btn block primary', onclick: () => s.close() }, 'Listo') : [
        h('div', { class: 'btn-row' }, h('button', { class: 'btn small', disabled: !i, onclick: () => { td.moveSec(id, -1); s.refresh(); } }, 'Mover a la izquierda'), h('button', { class: 'btn small', disabled: i === l.length - 1, onclick: () => { td.moveSec(id, 1); s.refresh(); } }, 'Mover a la derecha')),
        h('button', { class: 'btn small danger', style: 'margin-top:12px', onclick: async () => { if (n && !(await confirmSheet(`¿Quitar «${x.name}»?`, `Se quitan también ${n === 1 ? 'su elemento' : `sus ${n} elementos`}.`, { ok: 'Quitar', danger: true }))) return; gone = true; const undo = td.removeSec(id); s.close(); toast('Apartado quitado', { action: 'Deshacer', ms: 7000, onAction: () => { undo(); sec = id; redraw(); } }); } }, icon('trash'), 'Quitar el apartado')]];
  }, { onClose: () => {
    const v = s.body.querySelector('input')?.value.trim();
    if (!gone && fresh) { if (v || td.getSec(id)?.name) td.putSec(id, { name: v || td.getSec(id).name }); else td.removeSec(id); }
    nav.rerender();
  } });
  if (fresh) setTimeout(() => s.body.querySelector('input')?.focus(), 250);
}
export const listasSettings = () => [
  h('p', { class: 'muted' }, 'Los apartados de la pestaña Listas. Son los mismos en todos los aparatos.'),
  secRows((id) => openSec(id), () => nav.render()),
  h('button', { class: 'btn small', style: 'margin-top:8px', onclick: () => newSec() }, icon('plus'), 'Añadir apartado'), planToggle()];
export const secNames = () => td.allSecs().map((x) => x.name).join(', ');

// ── Ficha de un elemento ───────────────────────────────────
export function openItem(id) {
  let self = false, linking = false;
  const upd = (patch, again) => { self = true; td.itemsDb.update(id, patch); self = false; if (again) s.refresh(); };
  const run = (f) => { self = true; f(); self = false; s.refresh(); };
  const s = openSheet('', (sh) => {
    const x = td.getItem(id); if (!x) { setTimeout(() => s.close(), 0); return []; }
    const path = [td.getSec(td.secOf(x))?.name, ...td.pathOf(x).map((p) => p.text)].filter(Boolean).join(' › ');
    sh.title.replaceChildren(path);
    const text = h('textarea', { class: 'inp', rows: 2, 'aria-label': 'Texto' }, x.text); text.addEventListener('change', () => { const v = text.value.replace(/\s*\n\s*/g, ' ').trim(); if (v) upd({ text: v }); else text.value = x.text; });
    const notes = h('textarea', { class: 'inp' }, x.notes || ''); notes.addEventListener('change', () => upd({ notes: notes.value.trim() }));
    const rep = c.repeatOf(x.rule, x.date), date = inp({ type: 'date', value: x.date }); date.addEventListener('change', () => upd({ date: date.value, rule: date.value && x.rule ? c.ruleFor(rep, date.value) : '' }, true));
    const all = linking ? Object.entries(LINKS).flatMap(([t, k]) => k.list().map(([i, n]) => [n, { t, id: i }])) : [];
    const pick = async (capture) => { const fs = await pickFiles('image/*', { multiple: !capture, capture }); if (fs.length) { await addPhotos(fs, { itemId: id }); s.refresh(); } };
    const kids = td.kidsOf(id), inside = inp({ placeholder: 'Añadir algo dentro', enterkeyhint: 'send', id: 'sheet-add' });
    const addIn = () => { if (!inside.value.trim()) return; run(() => td.addLines({ parent: id, text: inside.value })); focus('sheet-add'); };
    inside.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addIn(); } });
    inside.addEventListener('paste', (e) => { const t = e.clipboardData?.getData('text/plain') || ''; if (/\n/.test(t.trim())) { e.preventDefault(); run(() => td.addLines({ parent: id, text: t })); focus('sheet-add'); } });
    const mine = new Set([id, ...td.below(id).map((y) => y.id)]), spots = [];
    const walk = (l, d, sc) => { for (const y of l) if (!mine.has(y.id) && !y.done) { spots.push([`i:${y.id}`, `${'\u00a0\u00a0\u00a0'.repeat(d)}${y.text.slice(0, 50)}`]); walk(td.kidsOf(y.id), d + 1, sc); } };
    for (const sc of td.allSecs()) { spots.push([`s:${sc.id}`, sc.name.toUpperCase()]); walk(td.rootsOf(sc.id), 1, sc.id); }
    const sib = td.siblings(x).filter((y) => !y.done === !x.done), i = sib.findIndex((y) => y.id === id), parent = td.parentOf(x);
    const isWork = (x.links || []).some((l) => l.t === 'w' && st.getWork(l.id));
    return [
      field('Texto', text),
      h('button', { class: 'btn block' + (x.done ? '' : ' primary'), onclick: () => { document.activeElement?.blur?.(); check(td.getItem(id), () => {}); if (td.getItem(id).done) s.close(); else s.refresh(); } }, x.done ? `Hecho el ${fmt(x.done)}. Volver a ponerlo` : [icon('check'), 'Hecho']),
      toggle('Importante', !!x.star, 'Sube al principio de su apartado', (v) => run(() => td.setStar(id, v))),
      h('div', { class: 'grid2', style: 'margin-top:12px' }, field('Fecha', date, x.date ? null : 'Con fecha sale en el Calendario'), x.date ? field('Se repite', select([...c.REPEATS, ...(rep === 'otra' ? [['otra', 'Otra']] : [])], rep, { onchange: (e) => upd({ rule: c.ruleFor(e.target.value, x.date) }, true) }), x.rule ? 'Al marcarlo pasa a la siguiente fecha, con todo lo de dentro sin hacer' : null) : null),
      x.date ? field('Aviso', select([['', 'Lo normal en las tareas'], ...c.WARNS], x.warn || '', { onchange: (e) => upd({ warn: e.target.value }) }), gc.conf().on ? 'Lo da Google Calendar en la cuenta común' : 'Necesita Google Calendar: se conecta en Ajustes › Calendario') : null,
      st.people().length > 1 ? field('Quién lo hace', chips(st.people().map((p) => [p.id, p.name, p.color]), x.who || [], (v) => upd({ who: v }), { multi: true })) : null,
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Enlaces'),
        (x.links || []).map((l) => { const n = nameOf(l); return h('div', { class: 'lrow' }, h('button', { class: 'linkbtn lmain', disabled: !n, onclick: () => { s.close(); LINKS[l.t].open(l.id); } }, n || 'Ya no existe'), h('button', { class: 'icon-btn', 'aria-label': `Quitar el enlace a ${n}`, onclick: () => upd({ links: x.links.filter((y) => y !== l) }, true) }, icon('x'))); }),
        linking ? suggestInput('', all.map((a) => a[0]), (v) => { const hit = all.find(([n]) => st.norm(n) === st.norm(v)); if (!v) return; if (!hit) return toast('Elige uno de la lista'); linking = false; upd({ links: [...(x.links || []).filter((l) => l.t !== hit[1].t || l.id !== hit[1].id), hit[1]] }, true); }, { placeholder: 'Diseño, producto, tienda, proveedor, encargo o evento' })
          : h('button', { class: 'btn small', onclick: () => { linking = true; s.refresh(); setTimeout(() => s.body.querySelector('[placeholder^="Diseño, producto"]')?.focus(), 0); } }, icon('link'), 'Enlazar')),
      field('Fotos', h('div', { class: 'pgrid' }, td.itemPhotos(id).map((f) => h('button', { class: 'pth', 'aria-label': 'Ver la foto', onclick: () => openPhoto(f.id, { onChange: () => s.refresh() }) }, thumbImg(f))),
        h('button', { class: 'pth add', onclick: () => pick(true) }, icon('camera'), 'Foto'), h('button', { class: 'pth add', onclick: () => pick(false) }, icon('images'), 'Galería'))),
      field('Notas', notes),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, `Dentro${kids.length ? ` (${kids.filter((k) => k.done).length} de ${kids.length})` : ''}`),
        kids.map((k) => h('div', { class: 'litem' + (k.done ? ' done' : ''), style: '--d:0' }, h('button', { class: 'check', 'aria-label': `${k.done ? 'Quitar la marca de' : 'Marcar como hecho'} ${k.text}`, onclick: () => run(() => td.setItemDone(k.id, !k.done, nextDate)) }, k.done ? icon('check') : null), h('button', { class: 'ltext', onclick: () => { s.close(); openItem(k.id); } }, h('div', { class: 'row-title' }, k.text), subOf(k)), icon('chevron'))),
        h('div', { class: 'ladd' }, inside, h('button', { class: 'btn', onclick: addIn }, 'Añadir'))),
      field('Está en', select(spots, parent ? `i:${parent.id}` : `s:${td.secOf(x)}`, { onchange: (e) => { const [t, ...r] = e.target.value.split(':'), to = r.join(':'); run(() => td.placeItem(id, t === 's' ? { sec: to } : { parent: to })); } }), 'Se mueve con todo lo que lleva dentro'),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn small', disabled: i <= 0, onclick: () => run(() => td.shift(id, -1)) }, 'Subir'), h('button', { class: 'btn small', disabled: i === sib.length - 1, onclick: () => run(() => td.shift(id, 1)) }, 'Bajar'),
        td.prevOf(x) ? h('button', { class: 'btn small', onclick: () => run(() => td.indent(id)) }, 'Meter en el de arriba') : null, parent ? h('button', { class: 'btn small', onclick: () => run(() => td.outdent(id)) }, 'Sacar un nivel') : null),
      h('div', { class: 'btn-row', style: 'margin-top:12px' },
        !isWork ? h('button', { class: 'btn small', onclick: () => { document.activeElement?.blur?.(); s.close(); pickType(id); } }, icon('palette'), 'Convertir en diseño') : null,
        h('button', { class: 'btn small danger', onclick: () => { const undo = td.removeItem(id), n = mine.size - 1; s.close(); toast(n ? `Eliminado, con ${n === 1 ? 'uno' : n} dentro` : 'Eliminado', { action: 'Deshacer', ms: 7000, onAction: undo }); } }, icon('trash'), 'Eliminar')),
    ];
  }, { live: true, sig: () => JSON.stringify([td.getItem(id), td.below(id), td.itemPhotos(id).map((f) => f.id)]), onClose: () => nav.rerender() });
  const auto = s.auto; s.auto = () => (self ? s.seen() : auto());
}
function pickType(id) {
  const s = openSheet('¿Qué tipo de diseño?', () => [h('p', { class: 'muted', style: 'margin-top:0' }, 'Se crea con el nombre, las notas y las fotos. Aquí queda enlazado.'),
    [...st.types()].sort((a, b) => (b.id === D.lastType) - (a.id === D.lastType)).map((t) => h('button', { class: 'btn block', style: 'margin-bottom:8px', onclick: () => { const w = td.toWork(id, t.id); s.close(); toast(`Diseño creado: ${[w.code, st.workTitle(w)].filter(Boolean).join(' ')}`); nav.openWork(w.id); } }, `${t.icon || ''} ${t.name}`.trim()))]);
}

// ── En la ficha de un diseño ───────────────────────────────
export function workListBlock(wid, again) {
  const l = td.itemsOfWork(wid), vs = st.variantsOf(wid), secs = td.allSecs();
  let to = td.getSec('mejoras') ? 'mejoras' : secs[0]?.id || '', about = '';
  const i = inp({ placeholder: 'Qué mejorar o qué falta por hacer', enterkeyhint: 'send', id: 'work-add' });
  const go = () => { const v = i.value.trim(); if (!v || !to) return; i.value = ''; td.addItem({ sec: to, text: v, links: [about ? { t: 'v', id: about } : { t: 'w', id: wid }] }); again(); focus('work-add'); };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
  return [l.length ? h('div', { class: 'llist' }, l.map((x) => rowOf(x, 0, { flat: true, path: true }))) : null,
    !secs.length ? null : [h('div', { class: 'ladd' }, i, h('button', { class: 'btn', onclick: go }, 'Añadir')),
      h('div', { class: 'grid2', style: 'margin-top:8px' }, select(secs.map((s) => [s.id, s.name]), to, { 'aria-label': 'En qué lista', onchange: (e) => { to = e.target.value; } }), vs.length ? select([['', 'Todo el diseño'], ...vs.map((v) => [v.id, `${v.supportName}${v.label ? ' · ' + v.label : ''}`])], '', { 'aria-label': 'Sobre qué producto', onchange: (e) => { about = e.target.value; } }) : null)]];
}
export const listsText = () => '\ufeff' + [...td.allSecs().map((s) => `${s.name}\n${s.desc || ''}\n\n${td.asText(td.rootsOf(s.id), 0, extraOf)}`), planText()].join('\n\n\n').replace(/\n/g, '\r\n');

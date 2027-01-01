// Pasos para abrir la tienda: lo que se ve al final de Listas y la ficha de cada paso. Los datos y las fechas están en apertura.js.
import * as st from './store.js';
import * as a from './apertura.js';
import { D, setDevice } from './device.js';
import { h, icon, field, inp, toggle, select, toast, openSheet, confirmSheet, chips, suggestInput, copyText, nav } from './ui.js';

const D12 = (d) => new Date(d + 'T12:00');
const fmt = (d) => D12(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(d.slice(0, 4) === st.ymd().slice(0, 4) ? {} : { year: 'numeric' }) });
const long = (d) => D12(d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', ...(d.slice(0, 4) === st.ymd().slice(0, 4) ? {} : { year: 'numeric' }) });
const gap = (d) => Math.round((D12(d) - D12(st.ymd())) / 864e5);
const n = (k, one, many) => (k === 1 ? one : `${k} ${many}`);
const spans = [[7, 'Una semana'], [14, 'Dos semanas'], [28, 'Cuatro semanas'], [91, 'Tres meses']];
const TABS = { works: 'Diseños', samples: 'Muestras', web: 'Web', eco: 'Economía', set: 'Ajustes' };
const open = new Set();          // partes desplegadas
let shown = false;               // enseñar lo hecho dentro de cada parte

const undoToast = (msg, undo, after) => toast(msg, { action: 'Deshacer', ms: 8000, onAction: () => { undo(); after?.(); nav.render(); } });
const said = (r, after) => undoToast(`Pasa al ${fmt(r.date)}${r.moved ? `, y con él ${n(r.moved, 'un paso más', 'pasos más')}` : ''}`, r.undo, after);
export function check(id, done) {
  const on = !a.getStep(id).done, { undo, next } = a.finish(id, on);
  done?.();
  if (on) undoToast(next.length ? `Hecho. Ahora entra: ${next.map((x) => `${x.text} (${fmt(x.date)})`).join('; ')}` : 'Hecho', undo, done);
}
// Atrasar: cuatro toques fijos o un día concreto.
export function delaySheet(id, done) {
  const x = a.getStep(id); if (!x) return;
  const v = a.view(), down = v.down(id), last = down.length ? down.map((y) => v.at.get(y.id)).sort().pop() : '';
  const go = (f) => { const r = f(); s.close(); done?.(); said(r, done); };
const ok = (d) => /^20\d\d-\d\d-\d\d$/.test(d), date = inp({ type: 'date', value: v.at.get(id), 'aria-label': 'Otro día' });
  const s = openSheet('Atrasar o cambiar de día', () => [
    h('p', { style: 'margin-top:0' }, h('b', {}, x.text), h('br'), h('span', { class: 'muted' }, `Ahora, para el ${long(v.at.get(id))}`)),
    h('div', { class: 'dgrid' }, spans.map(([k, t]) => h('button', { class: 'btn', onclick: () => go(() => a.delayStep(id, k)) }, t))),
    field('U otro día', h('div', { class: 'ladd', style: 'margin:0' }, date, h('button', { class: 'btn', onclick: () => { if (ok(date.value)) go(() => a.moveStep(id, date.value)); else toast('Elige un día'); } }, 'Mover'))),
    h('p', { class: 'hint' }, down.length ? `Se mueven los mismos días ${n(down.length, 'el paso que depende', 'pasos que dependen')} de este. El último ahora es el ${fmt(last)}.` : 'Ningún otro paso depende de este.')]);
}

// ── Al final de Listas ─────────────────────────────────────
function row(v, x, { now = false } = {}) {
  const d = v.at.get(x.id), late = !x.done && v.active.has(x.id) && d < v.today, subs = a.subsOf(x), ok = subs.filter((s) => s.done).length, wait = x.done || v.ready(x) ? [] : v.needs(x.id).filter((k) => !v.list.find((y) => y.id === k).done);
  const when = x.done ? `hecho el ${fmt(x.done)}` : late ? `era para el ${fmt(d)}` : now ? `para el ${long(d)}` : `para el ${fmt(d)}`;
  return h('div', { class: 'litem' + (x.done ? ' done' : ''), style: '--d:0', 'data-step': x.id },
    h('button', { class: 'check', 'aria-label': `${x.done ? 'Quitar la marca de' : 'Marcar como hecho'} ${x.text}`, onclick: () => check(x.id, () => nav.render()) }, x.done ? icon('check') : null),
    h('button', { class: 'ltext', onclick: () => openStep(x.id) }, h('div', { class: 'row-title' }, x.text),
      h('div', { class: 'row-sub' + (late ? ' bad' : '') }, [when, ok && !x.done ? `${ok} de ${subs.length}` : '', st.personNames(x.who), wait.length ? `después de ${wait.length === 1 ? `«${v.list.find((y) => y.id === wait[0]).text}»` : `${wait.length} pasos`}` : ''].filter(Boolean).join(' · '))),
    x.done ? null : h('button', { class: 'btn small', 'aria-label': `Atrasar ${x.text}`, onclick: () => delaySheet(x.id, () => nav.render()) }, 'Atrasar'));
}
// Los que tocan ahora, para la pantalla «Hoy».
export const nowRows = () => { const v = a.view(); return v.now.map((x) => row(v, x, { now: true })); };
export function planBlock() {
  if (a.planOff()) return null;
  const v = a.view(), total = v.list.length, ok = total - v.open.length, up = D.planOpen !== false;
  const goals = a.goals().map((g) => `${g.name}: ${g.x.done ? 'abierta' : fmt(g.date)}`).join(' · ');
  const head = h('button', { class: 'phead', 'aria-expanded': String(up), onclick: () => { setDevice({ planOpen: !up }); nav.render(); } },
    h('span', { class: 'ltog' + (up ? ' open' : '') }, icon('chevron')), h('div', { class: 'row-main' }, h('h3', {}, 'Pasos para abrir la tienda'), h('div', { class: 'row-sub' }, `${ok} de ${total} hechos${goals ? ' · ' + goals : ''}`)));
  if (!up) return h('section', { class: 'card plan' }, head);
  const parts = a.PARTS.map((p) => ({ p, l: v.list.filter((x) => x.part === p.id) })).filter(({ l }) => l.length);
  return h('section', { class: 'card plan' }, head,
    h('div', { class: 'progressbar' }, h('i', { style: `width:${total ? (ok / total) * 100 : 0}%` })),
    v.now.length ? [h('h4', {}, 'Ahora toca'), h('div', { class: 'llist' }, v.now.map((x) => row(v, x, { now: true }))), h('p', { class: 'hint' }, 'Estos salen en el Calendario. Al acabar uno entra el siguiente.')] : h('p', {}, h('b', {}, 'Todo hecho.')),
    h('h4', {}, 'Todo el plan, por partes'),
    parts.map(({ p, l }) => {
      const is = open.has(p.id), done = l.filter((x) => x.done), left = l.filter((x) => !x.done), last = left.map((x) => v.at.get(x.id)).sort().pop();
      return h('div', { class: 'ppart' },
        h('button', { class: 'phead', 'aria-expanded': String(is), onclick: () => { if (is) open.delete(p.id); else open.add(p.id); nav.render(); } }, h('span', { class: 'ltog' + (is ? ' open' : '') }, icon('chevron')),
          h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, p.name), h('div', { class: 'row-sub' }, `${done.length} de ${l.length}${last ? ` · hasta el ${fmt(last)}` : ' · hecho'}`))),
        is ? [h('p', { class: 'muted' }, p.desc), h('div', { class: 'llist' }, (shown ? l : left).map((x) => row(v, x))), h('button', { class: 'linkbtn', onclick: () => newStep(p.id) }, 'Añadir un paso aquí')] : null);
    }),
    h('div', { class: 'pfoot' },
      ok ? h('button', { class: 'linkbtn', onclick: () => { shown = !shown; if (shown) for (const { p, l } of parts) if (l.some((x) => x.done)) open.add(p.id); nav.render(); } }, `${shown ? 'Ocultar' : 'Ver'} lo hecho (${ok})`) : null,
      h('button', { class: 'linkbtn', onclick: () => { const all = parts.every(({ p }) => open.has(p.id)); parts.forEach(({ p }) => (all ? open.delete(p.id) : open.add(p.id))); nav.render(); } }, parts.every(({ p }) => open.has(p.id)) ? 'Plegar todo' : 'Desplegar todo'),
      h('button', { class: 'linkbtn', onclick: async () => { if (!(await confirmSheet('¿Recalcular las fechas?', 'Reparte otra vez todo lo que falta, contando desde hoy. Se olvidan los días que hayáis puesto a mano.', { ok: 'Recalcular' }))) return; const undo = a.relay(); nav.render(); undoToast('Fechas recalculadas', undo); } }, 'Recalcular fechas'),
      h('button', { class: 'linkbtn', onclick: async () => toast(await copyText(planText()) ? 'Copiado: el plan entero' : 'No se ha podido copiar') }, 'Copiar'),
      a.hiddenSteps().length ? h('button', { class: 'linkbtn', onclick: () => { a.bringBack(); nav.render(); } }, `Recuperar los quitados (${a.hiddenSteps().length})`) : null));
}
export const findSteps = (q) => { if (a.planOff()) return []; const v = a.view(); return v.list.filter((x) => st.norm([x.text, x.how, x.notes, ...a.subsOf(x).map((s) => s.text)].join(' ')).includes(q)).map((x) => row(v, x)); };
export function planText() {
  const v = a.view();
  return ['Pasos para abrir la tienda', ...a.PARTS.flatMap((p) => { const l = v.list.filter((x) => x.part === p.id); return l.length ? ['', p.name, ...l.flatMap((x) => [`- [${x.done ? 'x' : ' '}] ${x.text} (${x.done ? 'hecho el ' : 'para el '}${fmt(v.at.get(x.id))})`, ...a.subsOf(x).map((s) => `  - [${s.done || x.done ? 'x' : ' '}] ${s.text}`), ...(x.notes ? x.notes.split('\n').map((l) => '  ' + l) : [])])] : []; })].join('\n');
}
export const planToggle = () => toggle('Pasos para abrir la tienda', !a.planOff(), 'Al final de Listas, con los tres que tocan en el Calendario', (on) => { st.putSettings({ planOff: !on }); });

function newStep(part) {
  const i = inp({ placeholder: 'Qué hay que hacer', enterkeyhint: 'done' });
  const go = () => { const t = i.value.trim(); if (!t) return; const id = a.addStep(part, t); open.add(part); s.close(); nav.render(); openStep(id); };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) go(); });
  const s = openSheet('Nuevo paso', () => [field(a.partOf(part).name, i), h('button', { class: 'btn block primary', onclick: go }, 'Añadir')]);
  setTimeout(() => i.focus(), 250);
}

// ── Ficha de un paso ───────────────────────────────────────
export function openStep(id) {
  let self = false, adding = false;
  const run = (f) => { self = true; const r = f(); self = false; s.refresh(); return r; };
  const s = openSheet('', (sh) => {
    const x = a.getStep(id); if (!x) { setTimeout(() => s.close(), 0); return []; }
    const v = a.view(), d = v.at.get(id), down = v.down(id), subs = a.subsOf(x), name = (k) => v.list.find((y) => y.id === k)?.text || '', needs = v.needs(id);
    sh.title.replaceChildren(a.partOf(x.part).name);
    const text = h('textarea', { class: 'inp', rows: 2, 'aria-label': 'Paso' }, x.text); text.addEventListener('change', () => { const t = text.value.replace(/\s*\n\s*/g, ' ').trim(); if (t) run(() => a.updateStep(id, { text: t })); else text.value = x.text; });
    const notes = h('textarea', { class: 'inp' }, x.notes); notes.addEventListener('change', () => run(() => a.updateStep(id, { notes: notes.value.trim() })));
    const inside = inp({ placeholder: 'Añadir algo', enterkeyhint: 'send', id: 'step-add' }), add = () => { const t = inside.value.trim(); if (!t) return; run(() => a.addSub(id, t)); setTimeout(() => document.getElementById('step-add')?.focus(), 0); };
    inside.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } });
    const weeks = [[7, 'Una semana'], [14, 'Dos semanas'], [21, 'Tres semanas'], [28, 'Cuatro semanas'], [35, 'Cinco semanas'], [42, 'Seis semanas'], [56, 'Ocho semanas'], [84, 'Doce semanas']];
    const can = adding ? a.canPrecede(id).filter((y) => !needs.includes(y.id)) : [];
    return [
      field('Paso', text),
      x.how ? h('p', { class: 'phow' }, x.how) : null,
      x.done ? null : h('p', { class: gap(d) < 0 && v.active.has(id) ? 'bad' : 'muted' }, `Para el ${long(d)}${v.active.has(id) ? '' : '. Entrará en el Calendario cuando le toque'}`),
      h('button', { class: 'btn block' + (x.done ? '' : ' primary'), onclick: () => { document.activeElement?.blur?.(); s.close(); check(id, () => nav.render()); } }, x.done ? `Hecho el ${fmt(x.done)}. Volver a ponerlo` : [icon('check'), 'Hecho']),
      x.done ? null : h('button', { class: 'btn block', onclick: () => delaySheet(id, () => { if (a.getStep(id)) s.refresh(); }) }, 'Atrasar o cambiar de día'),
      h('div', { class: 'btn-row' }, x.go && TABS[x.go] ? h('button', { class: 'btn small', onclick: () => { s.close(); nav.setTab(x.go); } }, `Ir a ${TABS[x.go]}`) : null, x.url ? h('a', { class: 'btn small', href: x.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir la página') : null),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, `Qué incluye${subs.length ? ` (${subs.filter((y) => y.done).length} de ${subs.length})` : ''}`),
        h('div', { class: 'llist' }, subs.map((y) => h('div', { class: 'litem' + (y.done ? ' done' : ''), style: '--d:0' },
          h('button', { class: 'check', 'aria-label': `${y.done ? 'Quitar la marca de' : 'Marcar como hecho'} ${y.text}`, onclick: () => run(() => a.tick(id, y.id, !y.done)) }, y.done ? icon('check') : null),
          h('button', { class: 'ltext', onclick: () => run(() => a.tick(id, y.id, !y.done)) }, h('div', { class: 'row-title' }, y.text)),
          h('button', { class: 'icon-btn', 'aria-label': `Quitar ${y.text}`, onclick: () => { const undo = run(() => a.dropSub(id, y.id)); toast('Quitado', { action: 'Deshacer', onAction: () => { undo(); s.refresh(); } }); } }, icon('x'))))),
        h('div', { class: 'ladd' }, inside, h('button', { class: 'btn', onclick: add }, 'Añadir'))),
      field('Notas', notes),
      st.people().length > 1 ? field('Quién lo hace', chips(st.people().map((p) => [p.id, p.name, p.color]), x.who, (w) => { self = true; a.updateStep(id, { who: w }); self = false; }, { multi: true })) : null,
      x.done ? null : field('Cuánto se tarda', select([...weeks, ...(weeks.some(([k]) => k === x.days) ? [] : [[x.days, `${x.days} días`]])], x.days, { onchange: (e) => said(run(() => a.setDays(id, +e.target.value)), () => s.refresh()) })),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Antes hace falta'),
        needs.map((k) => h('div', { class: 'lrow' }, h('button', { class: 'linkbtn lmain', onclick: () => { s.close(); openStep(k); } }, `${name(k)}${v.list.find((y) => y.id === k).done ? ' (hecho)' : ''}`), h('button', { class: 'icon-btn', 'aria-label': `Ya no hace falta ${name(k)}`, onclick: () => run(() => a.updateStep(id, { after: needs.filter((y) => y !== k) })) }, icon('x')))),
        !needs.length && !adding ? h('p', { class: 'muted', style: 'margin:2px 0 6px' }, 'Nada, se puede empezar ya') : null,
        adding ? suggestInput('', can.map((y) => y.text), (t) => { const hit = can.find((y) => st.norm(y.text) === st.norm(t)); if (!t) return; if (!hit) return toast('Elige uno de la lista'); adding = false; run(() => a.updateStep(id, { after: [...needs, hit.id] })); }, { placeholder: 'Otro paso del plan' }) : h('button', { class: 'btn small', onclick: () => { adding = true; s.refresh(); } }, icon('plus'), 'Añadir')),
      down.length && !x.done ? h('p', { class: 'hint' }, `${n(down.length, 'Un paso depende', 'pasos dependen')} de este: si se atrasa, se mueven con él.`) : null,
      h('button', { class: 'btn small danger', onclick: () => { const undo = a.removeStep(id); s.close(); nav.render(); undoToast('Paso quitado del plan', undo); } }, icon('trash'), 'Quitar del plan'),
    ];
  }, { live: true, sig: () => JSON.stringify([a.getStep(id), a.view().at.get(id)]), onClose: () => nav.rerender() });
  const auto = s.auto; s.auto = () => (self ? s.seen() : auto());
}

// Vistas guardadas de «Diseños»: una combinación de filtros, tipo, orden y búsqueda con nombre, a un toque.
// Son de los dos (st.S.settings.views): { id, name, filters, typeTab, sort, query, review }
import * as st from './store.js';
import { startDrag } from './drag.js';
import { h, icon, field, inp, toast, openSheet, nav } from './ui.js';

export const views = () => st.S.settings.views || [];
const put = (l) => st.putSettings({ views: l });
const on = (f) => Object.fromEntries(Object.entries(f || {}).filter(([, v]) => v));
export const sameView = (a, b) => JSON.stringify([Object.entries(on(a.filters)).sort(), a.typeTab || '', st.norm(a.query), !!a.review]) === JSON.stringify([Object.entries(on(b.filters)).sort(), b.typeTab || '', st.norm(b.query), !!b.review]);
export const clean = (x) => ({ filters: on(x.filters), typeTab: x.typeTab || '', sort: x.sort || 'recent', query: String(x.query || '').trim(), review: !!x.review });

export function saveView(cur, suggested) {
  const name = inp({ value: suggested || '', placeholder: 'Láminas sin publicar' });
  const go = () => {
    const n = name.value.trim();
    if (!n) return toast('Ponle un nombre');
    const old = views().find((v) => st.norm(v.name) === st.norm(n));
    put(old ? views().map((v) => (v === old ? { ...clean(cur), id: old.id, name: n } : v)) : [...views(), { ...clean(cur), id: st.uid(), name: n }]);
    s.close(); nav.rerender?.(); toast(old ? 'Vista cambiada' : 'Vista guardada');
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  const s = openSheet('Guardar esta vista', () => [field('Nombre', name, 'Saldrá arriba, en Diseños, para los dos. Con el nombre de otra, la cambia'), h('button', { class: 'btn block primary', onclick: go }, 'Guardar')]);
  setTimeout(() => { name.focus(); name.select(); }, 60);
}
// Ordenar arrastrando, cambiar el nombre y quitar. Sirve en Ajustes y en su propia hoja.
export function viewsList(again, words) {
  const l = views(), done = () => { again(); nav.rerender?.(); };
  if (!l.length) return h('p', { class: 'muted' }, 'Todavía no hay ninguna. En Diseños, elige filtros o busca algo y toca «Guardar vista».');
  const move = (id, i) => { const x = views().find((v) => v.id === id), r = views().filter((v) => v.id !== id); r.splice(i, 0, x); put(r); done(); };
  const box = h('div', { class: 'llist' }, l.map((v, i) => {
    const name = inp({ value: v.name, 'aria-label': 'Nombre' });
    name.addEventListener('change', () => { if (name.value.trim()) put(views().map((x) => (x.id === v.id ? { ...x, name: name.value.trim() } : x))); done(); });
    return h('div', { class: 'litem', style: '--d:0', 'data-view': v.id },
      h('button', { class: 'grip', 'aria-label': `Mover ${v.name}`, title: 'Arrastra para mover', onkeydown: (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); move(v.id, Math.max(0, i + d)); } },
        onpointerdown: (e) => startDrag(e, { box, id: v.id, rows: () => [...box.children].filter((el) => el.dataset.view).map((el) => ({ el, id: el.dataset.view, depth: 0 })), drop: ({ id, index }) => move(id, index) }) }, icon('grip')),
      h('div', { class: 'row-main' }, name, h('div', { class: 'row-sub' }, words(v))),
      h('button', { class: 'icon-btn', 'aria-label': `Quitar ${v.name}`, onclick: () => { const was = views(); put(was.filter((x) => x.id !== v.id)); done(); toast('Vista quitada', { action: 'Deshacer', onAction: () => { put(was); done(); } }); } }, icon('trash')));
  }));
  return box;
}

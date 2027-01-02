// Editor de menús: la misma hoja sirve para cualquier lista de opciones de la app.
import * as st from './store.js';
import { MENUS, menu, menuItems } from './menus.js';
import { SCAL_LEVELS } from './types.js';
import { h, icon, inp, field, select, toast, openSheet, confirmSheet, nav } from './ui.js';

const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const uses = (n) => (n ? `en ${plural(n, 'sitio', 'sitios')}` : '');

// o: { hint, items(), rename(x, texto), add(texto), move(lista), remove(x), hide(x, sí), extra(x), foot() }
// Cada elemento: { id, label, used, locked (no se elimina), fixed (tampoco se renombra), off (oculta) }
export function listSheet(title, o) {
  const s = openSheet(title, () => {
    const items = o.items();
    const again = () => { s.refresh(); nav.rerender?.(); };
    const move = (i, d) => { const l = [...items]; const [x] = l.splice(i, 1); l.splice(i + d, 0, x); o.move(l); again(); };
    const fresh = inp({ placeholder: o.placeholder || 'Añadir una opción', enterkeyhint: 'done', 'aria-label': 'Añadir una opción' });
    const add = () => {
      const v = fresh.value.trim();
      if (!v) return;
      if (items.some((x) => st.norm(x.label) === st.norm(v))) return toast('Esa opción ya está');
      if (o.add(v) === false) return;
      again();
      s.body.querySelector('.ladd input')?.focus();
    };
    fresh.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    return [
      o.hint ? h('p', { class: 'muted', style: 'margin-top:0' }, o.hint) : null,
      items.map((x, i) => {
        const name = inp({ value: x.label, disabled: !!x.fixed, 'aria-label': 'Nombre de la opción' });
        name.addEventListener('change', async () => {
          const v = name.value.trim();
          if (!v || v === x.label) { name.value = x.label; return; }
          const twin = items.find((y) => y !== x && st.norm(y.label) === st.norm(v));
          if (twin && !o.join) { toast('Ya hay una opción con ese nombre'); name.value = x.label; return; }
          if (twin && !(await confirmSheet(`¿Juntar «${x.label}» con «${twin.label}»?`, 'Todo lo que lleva la primera pasará a llevar la segunda.', { ok: 'Juntar' }))) { name.value = x.label; return; }
          o.rename(x, twin ? twin.label : v);
          again();
        });
        return h('div', { class: 'lrow' + (x.off ? ' off' : '') },
          h('div', { class: 'lmain' }, name, o.extra ? o.extra(x, again) : null, x.off || x.used ? h('small', { class: 'hint' }, [x.off ? 'oculta' : '', uses(x.used)].filter(Boolean).join(' · ')) : null),
          o.move ? h('button', { class: 'icon-btn up', 'aria-label': `Subir ${x.label}`, disabled: !i, onclick: () => move(i, -1) }, icon('chevron')) : null,
          o.move ? h('button', { class: 'icon-btn down', 'aria-label': `Bajar ${x.label}`, disabled: i === items.length - 1, onclick: () => move(i, 1) }, icon('chevron')) : null,
          x.off ? h('button', { class: 'btn small', onclick: () => { o.hide(x, false); again(); } }, 'Mostrar')
            : x.fixed || (x.locked && !o.hide) || x.id === '' ? h('span', { class: 'lgap' })
              : h('button', { class: 'icon-btn', 'aria-label': `Quitar ${x.label}`, onclick: async () => {
                if (o.hide && (x.locked || x.used)) { o.hide(x, true); again(); return toast(x.used ? 'Oculta: ya no se ofrece, y sigue donde estaba puesta' : 'Oculta: ya no se ofrece', { action: 'Deshacer', onAction: () => { o.hide(x, false); again(); } }); }
                if (x.used && !(await confirmSheet(`¿Quitar «${x.label}»?`, `Está ${uses(x.used)}: desaparecerá también de ahí. Para cambiarla por otra, escribe el nombre de la otra.`, { ok: 'Quitar', danger: true }))) return;
                o.remove(x); again();
              } }, icon('x')));
      }),
      !items.length ? h('p', { class: 'muted' }, 'Todavía no hay ninguna.') : null,
      o.add ? h('div', { class: 'ladd' }, fresh, h('button', { class: 'btn', onclick: add }, icon('plus'), 'Añadir')) : null,
      o.foot ? o.foot(again) : null,
    ];
  }, { live: true, sig: () => JSON.stringify(o.items()), onClose: () => nav.rerender?.() });
  return s;
}

// ── Menús fijos de la app ──────────────────────────────────
const works = (f) => () => st.alive(st.S.works).map(f), vars = (f) => () => st.alive(st.S.variants).map(f), of = (col, f) => () => st.alive(st.S[col]).map(f);
const VALUES = {
  sell: works((w) => w.sell), dests: works((w) => w.dest), photoTags: of('files', (f) => f.tag), wears: of('files', (f) => (f.trashed ? '' : f.wear)), phases: () => [...of('files', (f) => (f.trashed ? '' : f.phase))(), ...vars((v) => v.phase)()], axes: () => st.alive(st.S.variants).flatMap((v) => (v.opts || []).map((a) => a.id)), variantStates: vars((v) => v.state), methods: vars((v) => v.method), scal: vars((v) => v.scal),
  vats: () => [...st.alive(st.S.variants), ...st.alive(st.S.sales), ...st.alive(st.S.expenses)].map((x) => x.vat), sections: vars((v) => v.shop?.sec),
  decisions: of('samples', (x) => x.decision), fits: of('samples', (x) => x.fit), vs: of('samples', (x) => x.vsRef), supStates: of('suppliers', (x) => x.state), supPay: () => st.alive(st.S.suppliers).flatMap((x) => x.pay || []),
  jobStates: of('jobs', (x) => x.state), outStates: of('outlets', (x) => x.state), outKinds: of('outlets', (x) => x.kind), outDeals: of('outlets', (x) => x.deal), outSpaces: () => st.alive(st.S.outlets).flatMap((x) => (x.spaces || []).map((y) => y.kind)), outExtra: () => st.alive(st.S.outlets).flatMap((x) => Object.keys(x.extra || {}).filter((k) => x.extra[k])),
  calKinds: of('events', (x) => x.kind),
  supExtra: () => st.alive(st.S.suppliers).flatMap((x) => Object.keys(x.extra || {}).filter((k) => x.extra[k])), expenseCats: of('expenses', (x) => x.cat), moveKinds: of('moves', (x) => x.kind), materialCats: of('materials', (x) => x.cat), materialUnits: of('materials', (x) => x.unit), askReactions: of('asks', (x) => x.reaction), askWho: of('asks', (x) => x.who),
};
function countOf(id) {
  const n = new Map();
  for (const v of VALUES[id]()) if (v !== null && v !== undefined && v !== '') n.set(v, (n.get(v) || 0) + 1);
  return n;
}
export function openMenu(id) {
  const d = menu(id);
  const items = () => { const n = countOf(id); return menuItems(id, st.S.settings.menus).map((x) => ({ ...x, used: n.get(x.id) || 0, fixed: d.kind === 'vats' })); };
  const plain = () => menuItems(id, st.S.settings.menus);
  const edit = (xid, patch) => st.putMenu(id, plain().map((x) => (x.id === xid ? { ...x, ...patch } : x)));
  listSheet(d.title, {
    hint: d.hint, items,
    rename: (x, label) => edit(x.id, { label }),
    move: (l) => st.putMenu(id, l.map(({ used, fixed, ...x }) => x)),
    hide: (x, off) => edit(x.id, { off }),
    remove: (x) => st.putMenu(id, plain().filter((y) => y.id !== x.id)),
    placeholder: d.kind === 'vats' ? 'Porcentaje, por ejemplo 5' : 'Añadir una opción',
    add: (label) => {
      let x;
      if (d.kind === 'vats') {
        const n = +label.replace('%', '').replace(',', '.');
        if (!(n >= 0 && n <= 100)) { toast('Escribe un porcentaje, por ejemplo 5'); return false; }
        if (plain().some((y) => y.id === n)) { toast('Ese porcentaje ya está'); return false; }
        x = { id: n, label: `${st.fmtNum(n)} %` };
      } else x = { id: `${st.norm(label).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'op'}-${st.uid().slice(-4)}`, label, ...(d.kind === 'methods' ? { scal: 'Baja' } : {}), ...(d.kind === 'sections' ? { group: 'Otras' } : {}) };
      st.putMenu(id, [...plain(), x]);
      return true;
    },
    extra: d.kind === 'methods' ? (x, again) => field('Escalabilidad que propone', select(SCAL_LEVELS, x.scal, { onchange: (e) => { edit(x.id, { scal: e.target.value }); again(); } }))
      : d.kind === 'sections' ? (x, again) => { const i = inp({ value: x.group || '' }); i.addEventListener('change', () => { edit(x.id, { group: i.value.trim() || 'Otras' }); again(); }); return field('Apartado', i); } : null,
    foot: (again) => (st.S.settings.menus?.[id] ? h('button', { class: 'linkbtn', onclick: async () => {
      if (!(await confirmSheet('¿Volver a las opciones de fábrica?', 'Recuperan su nombre y su orden. Las que habéis añadido se quedan al final.', { ok: 'Volver' }))) return;
      st.resetMenu(id); again();
    } }, 'Volver a las opciones de fábrica') : null),
  });
}

// ── Palabras que se van escribiendo ────────────────────────
export const WORDS = [['tags', 'Etiquetas', 'Lista cerrada: son las que se pueden elegir en cada obra.'], ['themes', 'Temáticas'], ['styles', 'Estilos'], ['collection', 'Colecciones'], ['material', 'Materiales de los productos'], ['finish', 'Acabados'], ['location', 'Ubicaciones'], ['makes', 'Qué hace cada proveedor']];
export function openWords(key) {
  const [, title, hint] = WORDS.find((x) => x[0] === key);
  listSheet(title, {
    join: true, items: () => st.wordItems(key), hint: hint || 'Al cambiar una, cambia en todas partes. Si le ponéis el nombre de otra, se juntan.',
    rename: (x, v) => st.renameWord(key, x.id, v), add: (v) => { st.addWord(key, v); }, remove: (x) => st.renameWord(key, x.id, ''),
  });
}

// Página de Ajustes: todos los menús, por grupos.
export function menusPage(openTypes) {
  const row = (title, sub, onclick) => h('button', { class: 'row srow', onclick }, h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, title), h('div', { class: 'row-sub' }, sub)), icon('chevron'));
  const names = (l) => l.filter((x) => !x.off).map((x) => x.label).join(', ') || 'vacío';
  return [
    h('p', { class: 'muted' }, 'Todas las listas de opciones de la app, comunes a todos los aparatos. Tocad una para cambiar nombres, añadir, ordenar o quitar.'),
    [...new Set(MENUS.map((x) => x.group))].map((g) => [h('h3', {}, g), MENUS.filter((x) => x.group === g).map((x) => row(x.title, names(menuItems(x.id, st.S.settings.menus)), () => openMenu(x.id)))]),
    h('h3', {}, 'Palabras que vais escribiendo'),
    WORDS.map(([k, t]) => row(t, names(st.wordItems(k)), () => openWords(k))),
    h('h3', {}, 'Estados y campos de cada tipo de obra'),
    st.types().map((t) => row(`${t.icon || ''} ${t.name}`.trim(), `${t.workStates.length} estados, ${t.workFields.length} campos`, () => openTypes(t.id))),
  ];
}

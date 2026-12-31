// Elegir varios a la vez, en cualquier lista. Cada fila lleva data-pick="grupo:id"; lo que se puede cambiar de cada grupo
// está en masivo.js. Mayús elige todo lo que hay entre dos; Ctrl (o Cmd), de uno en uno; en el móvil, pulsación larga.
import { h, icon, sheets, setKids } from './ui.js';

const S = { on: false, scope: '', ids: new Set(), root: null };
const subs = new Set();
let anchor = null, base = new Set(), skip = 0, info = null, bar, btn;
export const onPick = (f) => { subs.add(f); return () => subs.delete(f); };
export const picked = () => [...S.ids];
export const pickScope = () => (S.on ? S.scope : '');

const split = (el) => { const s = el.dataset.pick, i = s.indexOf(':'); return [s.slice(0, i), s.slice(i + 1)]; };
const rootOf = (el) => el.closest('.sheet') || document.querySelector('#main');
const shown = (root, scope) => [...root.querySelectorAll('[data-pick]')].filter((el) => split(el)[0] === scope && el.getClientRects().length);
const idsIn = (root, scope) => [...new Set(shown(root, scope).map((el) => split(el)[1]))];
// El botón, la casilla o el campo que hay dentro de una fila siguen haciendo lo suyo; solo cuenta tocar la fila.
const rowAt = (t, mod = false) => {
  const el = t.closest?.('[data-pick]');
  if (!el) return null;
  const inner = t.closest('button,a,input,select,textarea,label,summary');
  return inner && inner !== el && el.contains(inner) && !inner.matches('.ltext,.vcard,.crow-main,.cname' + (mod ? ',.toggle' : '')) || t.matches('input') ? null : el;
};
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && !/checkbox|radio/.test(document.activeElement.type || '');
const editing = () => sheets.some((s) => s.bulk);

function changed() {
  paint();
  subs.forEach((f) => f());
}
export function clearPick() {
  if (!S.on) return;
  Object.assign(S, { on: false, scope: '', root: null });
  S.ids.clear(); base = new Set(); anchor = null;
  changed();
}
function begin(scope, root) {
  if (S.on && S.scope === scope && S.root === root) return;
  if (S.on) S.ids.clear();
  Object.assign(S, { on: true, scope, root });
  base = new Set();
}
function flip(el) {
  const [scope, id] = split(el);
  begin(scope, rootOf(el));
  if (S.ids.has(id)) S.ids.delete(id); else S.ids.add(id);
  anchor = { scope, id }; base = new Set(S.ids);
  if (!S.ids.size) return clearPick();
  changed();
}
function range(el) {
  const [scope, id] = split(el), root = rootOf(el), from = anchor?.scope === scope ? anchor.id : null, all = idsIn(root, scope), a = all.indexOf(from), b = all.indexOf(id);
  if (a < 0) { begin(scope, root); if (!S.ids.has(id)) flip(el); return; }
  begin(scope, root);
  S.ids = new Set([...base, ...all.slice(Math.min(a, b), Math.max(a, b) + 1)]);
  changed();
}

function paint() {
  document.querySelectorAll('[data-pick]').forEach((el) => {
    const [scope, id] = split(el), on = S.on && scope === S.scope && S.ids.has(id);
    if (el.classList.contains('picked') !== on) el.classList.toggle('picked', on);
    if (on) el.setAttribute('aria-selected', 'true'); else if (el.hasAttribute('aria-selected')) el.removeAttribute('aria-selected');
  });
  document.body.classList.toggle('picking', S.on);
  const main = document.querySelector('#main'), first = main?.querySelector('[data-pick]');
  btn.hidden = S.on || !first || idsIn(main, split(first)[0]).length < 2;
  const n = S.ids.size, here = S.on ? idsIn(S.root, S.scope) : [], out = S.on ? [...S.ids].filter((id) => !here.includes(id)).length : 0;
  const sig = JSON.stringify([S.on, S.scope, n, out, here.length, editing()]);
  if (bar.dataset.sig === sig) return;
  bar.dataset.sig = sig;
  bar.hidden = !S.on || editing();
  bar.classList.toggle('main', S.root === document.querySelector('#main'));
  if (!S.on) return;
  setKids(bar, h('div', { class: 'pickn' }, h('b', {}, n ? info.count(S.scope, n) : 'Toca los que quieras'), h('small', {}, out ? `${out} no se ${out === 1 ? 've' : 'ven'} ahora` : n ? '' : 'Con Mayús eliges todos los que hay entre dos')),
    n < here.length ? h('button', { class: 'btn small', onclick: all }, 'Todos') : null,
    n ? h('button', { class: 'btn small primary', onclick: () => info.open(S.scope) }, icon('edit'), 'Editar') : null,
    h('button', { class: 'icon-btn', 'aria-label': 'Quitar la selección', title: 'Quitar la selección (Esc)', onclick: clearPick }, icon('x')));
}
function all() { idsIn(S.root, S.scope).forEach((id) => S.ids.add(id)); base = new Set(S.ids); changed(); }

// info: { count(grupo, n) → «3 diseños», open(grupo) }
export function initPick(i) {
  info = i;
  bar = h('div', { class: 'pickbar', role: 'toolbar', 'aria-label': 'Selección', hidden: true });
  btn = h('button', { class: 'icon-btn', id: 'pickBtn', 'aria-label': 'Elegir varios', title: 'Elegir varios (Ctrl o Mayús al hacer clic)', hidden: true, onclick: () => { const el = document.querySelector('#main [data-pick]'); if (el) { begin(split(el)[0], rootOf(el)); changed(); } } }, icon('checks'));
  document.querySelector('.top').insertBefore(btn, document.querySelector('#syncPill'));
  document.body.append(bar);

  // Que Mayús + clic no marque el texto de la página.
  let shift = false, last = null;
  document.addEventListener('keydown', (e) => { shift = e.shiftKey; }, true);
  document.addEventListener('mousedown', (e) => { shift = e.shiftKey; if (shift && e.target.closest?.('label.row')) return e.preventDefault(); if ((e.shiftKey || e.ctrlKey || e.metaKey) && e.button === 0 && rowAt(e.target, true)) e.preventDefault(); }, true);
  document.addEventListener('click', (e) => {
    if (Date.now() < skip) { skip = 0; e.preventDefault(); e.stopImmediatePropagation(); return; }
    const mod = e.ctrlKey || e.metaKey, el = rowAt(e.target, mod || e.shiftKey);
    if (!el) return;
    const [scope, id] = split(el);
    if (!e.shiftKey && !mod && !(S.on && S.scope === scope && S.root === rootOf(el))) { anchor = { scope, id }; if (!S.on) base = new Set(); return; }
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.shiftKey) range(el); else flip(el);
  }, true);
  // En las listas con casillas, Mayús marca o desmarca todas las que hay entre dos.
  document.addEventListener('change', (e) => {
    const c = e.target;
    if (c.type !== 'checkbox' || !c.closest('label.row') || !e.isTrusted) return;
    const l = [...(c.closest('.list')?.querySelectorAll('label.row input[type=checkbox]') || [])], a = l.indexOf(last), b = l.indexOf(c);
    if (shift && a >= 0) l.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => { if (x !== c && x.checked !== c.checked) { x.checked = c.checked; x.dispatchEvent(new Event('change', { bubbles: true })); } });
    last = c;
  }, true);

  // Pulsación larga con el dedo.
  let timer = 0, at = null;
  const stop = () => { clearTimeout(timer); timer = 0; };
  document.addEventListener('pointerdown', (e) => {
    stop();
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    const el = rowAt(e.target);
    if (!el) return;
    at = [e.clientX, e.clientY];
    timer = setTimeout(() => { timer = 0; skip = Date.now() + 1500; navigator.vibrate?.(12); flip(el); }, 450);
  }, true);
  document.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 10) stop(); }, true);
  for (const t of ['pointerup', 'pointercancel', 'scroll']) document.addEventListener(t, () => { stop(); if (skip) skip = Math.min(skip, Date.now() + 350); }, true);
  document.addEventListener('contextmenu', (e) => { if ((timer || Date.now() < skip) && rowAt(e.target)) e.preventDefault(); }, true);

  document.addEventListener('keydown', (e) => {
    if (!S.on || typing() || editing()) return;
    if (e.key === 'Escape') { e.preventDefault(); clearPick(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); all(); }
  });

  // Las listas se redibujan solas al sincronizar, buscar o filtrar: la marca se vuelve a poner.
  let queued = false;
  new MutationObserver((l) => {
    if (queued || l.every((m) => bar.contains(m.target))) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; if (S.on && !S.root.isConnected) clearPick(); else paint(); });
  }).observe(document.body, { childList: true, subtree: true });
  paint();
}

// Ordenar arrastrando un asa, con el dedo o con el ratón. Sirve para listas simples y para listas con niveles.
//   box: el contenedor · rows(): las filas a la vista, [{ el, id, depth }] · drop({ id, index, depth, list }): list son las filas sin la que se arrastra
import { h } from './ui.js';

const STEP = 22;   // lo que mide un nivel
export let dragging = false;
export function startDrag(e, { box, id, rows, drop, levels = false }) {
  if (e.button) return;
  e.preventDefault();
  const handle = e.currentTarget, all = rows(), at = all.findIndex((r) => r.id === id);
  if (at < 0) return;
  const me = all[at]; let end = at + 1;
  while (levels && end < all.length && all[end].depth > me.depth) end++;   // lo que lleva dentro va con él
  const group = all.slice(at, end), list = [...all.slice(0, at), ...all.slice(end)];
  const line = h('div', { class: 'dropline' }), x0 = e.clientX; let index = at, depth = me.depth, y = e.clientY, x = x0, moved = false, raf = 0;
  const scroller = (() => { for (let p = box; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if (/auto|scroll/.test(o) && p.scrollHeight > p.clientHeight) return p; } return document.scrollingElement; })();
  dragging = true;
  try { handle.setPointerCapture(e.pointerId); } catch { /* sin captura también funciona */ }
  const place = () => {
    index = list.findIndex((r) => { const b = r.el.getBoundingClientRect(); return y < b.top + b.height / 2; });
    if (index < 0) index = list.length;
    const prev = list[index - 1], next = list[index];
    depth = !levels ? 0 : Math.max(next ? next.depth : 0, Math.min(prev ? prev.depth + 1 : 0, me.depth + Math.round((x - x0) / STEP)));
    const b = box.getBoundingClientRect(), ref = next ? next.el.getBoundingClientRect().top : prev ? prev.el.getBoundingClientRect().bottom : b.top;
    line.style.top = `${ref - b.top + box.scrollTop - 1}px`; line.style.left = `${8 + Math.min(depth, 8) * STEP}px`;
  };
  const tick = () => {   // cerca del borde, la página avanza sola
    const lim = 90, v = y < lim ? -(lim - y) / 6 : y > innerHeight - lim ? (y - innerHeight + lim) / 6 : 0;
    if (v) { scroller.scrollTop += v; place(); }
    raf = requestAnimationFrame(tick);
  };
  const onMove = (ev) => {
    x = ev.clientX; y = ev.clientY;
    if (!moved) { if (Math.abs(y - e.clientY) < 5 && Math.abs(x - x0) < 5) return; moved = true; group.forEach((r) => r.el.classList.add('moving')); box.classList.add('dragbox'); box.append(line); tick(); }
    place();
  };
  const stop = (ok) => {
    cancelAnimationFrame(raf); dragging = false;
    for (const [t, f] of [['pointermove', onMove], ['pointerup', up], ['pointercancel', cancel]]) removeEventListener(t, f);
    removeEventListener('keydown', esc);
    line.remove(); box.classList.remove('dragbox'); group.forEach((r) => r.el.classList.remove('moving'));
    if (ok && moved) drop({ id, index, depth, list });
  };
  const up = () => stop(true), cancel = () => stop(false), esc = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); stop(false); } };
  addEventListener('pointermove', onMove); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', esc);
}

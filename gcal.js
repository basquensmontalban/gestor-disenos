// Google Calendar: un calendario aparte («Tienda») en la cuenta común, con los mismos eventos que la pestaña Calendario.
// Lo que sale solo se copia de aquí a Google. Lo escrito a mano va y vuelve. El permiso solo alcanza a los calendarios que crea la app.
// En Google cada evento lleva apuntado lo que la app escribió la última vez (h): si no coincide, lo ha cambiado alguien allí.
import * as st from './store.js';
import * as g from './google.js';
import * as c from './calendar.js';

const API = 'https://www.googleapis.com/calendar/v3/calendars';
export const CAL_SCOPE = 'https://www.googleapis.com/auth/calendar.app.created';
export const conf = () => st.S.settings.gcal || {};
export const putConf = (patch) => st.putSettings({ gcal: { ...conf(), ...patch } });
export const state = { s: '', msg: '', url: '' };   // '' · ok · busy · perm (falta permiso) · api (sin activar) · gone (borrado) · error
const subs = new Set();
export const onState = (f) => subs.add(f);
const set = (s, msg = '', url = '') => { if (state.s === s && state.msg === msg) return; Object.assign(state, { s, msg, url }); subs.forEach((f) => f()); };

const TZ = () => conf().tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid';
const hash = (o) => { const s = JSON.stringify(o); let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const k = s.charCodeAt(i); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
// Los identificadores de Google solo admiten cifras y letras de la a a la v.
const gidOf = (key) => 'gd' + [...new TextEncoder().encode(key)].map((x) => x.toString(16).padStart(2, '0')).join('');
const compact = (d) => d.replace(/-/g, '');

// ── De la app a Google y al revés ──────────────────────────
const plus = (time, m) => { const [a, b] = time.split(':').map(Number), t = Math.min(23 * 60 + 59, a * 60 + b + m); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const text = (s) => { s = String(s || ''); if (/<[a-z/][^>]*>/i.test(s)) s = s.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n').replace(/<[^>]+>/g, ''); return s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\r/g, '').trim(); };
// Lo que se compara de un evento propio, en la misma forma venga de donde venga.
const localN = (e) => ({ t: e.title || '', d: e.date, e: e.end && e.end > e.date ? e.end : e.date, a: e.time || '', b: e.time ? e.timeEnd || plus(e.time, 60) : '', r: c.normRule(e.rule), x: Object.entries(e.ex || {}).filter(([, v]) => v?.del).map(([d]) => d).sort().join(), n: text(e.notes), l: e.place || '' });
function local(dt) {   // { date } o { dateTime } de Google, en la hora de la tienda
  if (!dt) return ['', ''];
  if (dt.date) return [dt.date, ''];
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(dt.dateTime)).map((x) => [x.type, x.value]));
  return [`${p.year}-${p.month}-${p.day}`, `${p.hour}:${p.minute}`];
}
const exDays = (l) => (l || []).filter((x) => /^EXDATE/.test(x)).flatMap((x) => x.split(':').pop().split(',')).map((x) => `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6, 8)}`).sort();
function remoteN(i) {
  const [d, a] = local(i.start), [e, b] = local(i.end);
  return { t: i.summary || '', d, e: a ? (e < d ? d : e) : e ? c.addDays(e, -1) : d, a, b, r: c.normRule((i.recurrence || []).find((x) => /^RRULE/.test(x)) || ''), x: exDays(i.recurrence).join(), n: text(i.description), l: i.location || '' };
}
function warnsOf(w, time) {   // minutos de antelación: los días cuentan hasta las 9 de la mañana
  if (!w || w === 'no') return [];
  const [a, b] = (time || '00:00').split(':').map(Number);
  const m = w[0] === 'm' ? (time ? +w.slice(1) : 900) : +w.slice(1) * 1440 + a * 60 + b - 540;
  return m >= 0 && m <= 40320 ? [{ method: 'popup', minutes: m }] : [];
}
const remind = (w, time) => ({ useDefault: false, overrides: warnsOf(w, time) });
function ownBody(e) {
  const n = localN(e), k = c.kindCfg(e.kind || 'otro'), tz = TZ();
  const at = (d, t) => (t ? { dateTime: `${d}T${t}:00`, timeZone: tz, date: null } : { date: d, dateTime: null, timeZone: null });
  const rule = n.r && n.a && /UNTIL=/.test(n.r) ? n.r.replace(/UNTIL=\d{8}/, (x) => `${x}T235959Z`) : n.r;
  const rec = [rule ? 'RRULE:' + rule : '', rule && n.x ? (n.a ? `EXDATE;TZID=${tz}:${n.x.split(',').map((d) => `${compact(d)}T${n.a.replace(':', '')}00`).join()}` : `EXDATE;VALUE=DATE:${n.x.split(',').map(compact).join()}`) : ''].filter(Boolean);
  const look = { colorId: k.color, reminders: remind(e.warn || k.warn, n.a) };
  const mine = !e.gid || !!e.kind || !!e.warn;   // a uno creado en Google no se le tocan el color ni los avisos si no se han elegido aquí
  return { h: hash(n), w: mine ? hash(look) : '', body: { summary: n.t, description: n.n, location: n.l, start: at(n.d, n.a), end: n.a ? at(n.b < n.a && n.e === n.d ? c.addDays(n.e, 1) : n.e, n.b) : at(c.addDays(n.e, 1), ''), recurrence: rec, ...(mine ? look : {}) } };
}
function autoBody(x) {
  const k = c.kindCfg(x.kind), plain = !!conf().plain;
  const body = { summary: c.fullTitle(x, plain), description: [x.sub, 'Sale solo del gestor: se resuelve allí.', location.origin + location.pathname].filter(Boolean).join('\n'), start: { date: x.date, dateTime: null, timeZone: null }, end: { date: c.addDays(x.date, 1), dateTime: null, timeZone: null }, colorId: k.color, transparency: 'transparent', reminders: remind(x.warn || k.warn, '') };
  return { h: hash(body), body };
}

// ── Sincronización ─────────────────────────────────────────
// meta.cal: lo que este aparato sabe que hay en Google. items[gid] = { k, i, d, h, w, n, up, off (borrado), p (de quién es excepción) }
const box = () => { const m = st.meta; if (!m.cal || m.cal.id !== conf().id) m.cal = { id: conf().id, token: '', items: {}, gone: {} }; return m.cal; };
const send = (url, method, body) => g.api(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const evUrl = (id = '') => `${API}/${encodeURIComponent(conf().id)}/events${id ? '/' + encodeURIComponent(id) : ''}`;

function note(cal, i) {   // apunta cómo está un evento en Google
  if (i.eventType && i.eventType !== 'default') return;
  const old = cal.items[i.id], pr = i.extendedProperties?.private || {};
  if (i.status === 'cancelled') { cal.items[i.id] = { ...(old || {}), k: pr.k || old?.k || '', i: pr.i || old?.i || '', off: true, at: Date.now(), p: i.recurringEventId || '', o: i.recurringEventId ? local(i.originalStartTime)[0] : '' }; return; }
  cal.items[i.id] = { k: pr.k || '', i: pr.i || '', d: pr.d || '', h: pr.h || '', w: pr.w || '', n: remoteN(i), up: Date.parse(i.updated) || Date.now(), p: i.recurringEventId || '', o: i.recurringEventId ? local(i.originalStartTime)[0] : '' };
  delete cal.gone[i.id];
}
async function pull(cal) {
  let page = '', token = cal.token;
  const seen = [];
  for (let n = 0; n < 200; n++) {
    const q = new URLSearchParams({ maxResults: '250', showDeleted: 'true' });
    if (token) q.set('syncToken', token);
    if (page) q.set('pageToken', page);
    let r;
    try { r = await g.api(`${evUrl()}?${q}`); } catch (e) {
      if (e.status !== 410 || !token) throw e;
      token = ''; page = ''; cal.items = {}; seen.length = 0; continue;   // Google pide empezar de nuevo
    }
    for (const i of r.items || []) { note(cal, i); seen.push(i.id); }
    if (r.nextPageToken) { page = r.nextPageToken; continue; }
    cal.token = r.nextSyncToken || '';
    break;
  }
  return seen;
}
const fromN = (n) => ({ title: n.t, date: n.d, end: n.e > n.d ? n.e : '', time: n.a, timeEnd: n.b, rule: n.r, notes: n.n, place: n.l });

// Trae a la app lo escrito o cambiado en Google. Devuelve si ha cambiado algo.
function bring(cal) {
  let ch = false;
  const E = st.S.events, byGid = new Map(st.alive(E).map((e) => [e.gid || gidOf('ev|' + e.id), e]));
  const save = (e, patch, u = st.stamp()) => { E[e.id] = { ...e, ...patch, u }; byGid.set(e.gid || gidOf('ev|' + e.id), E[e.id]); ch = true; };
  for (const [gid, it] of Object.entries(cal.items)) {
    if (it.k && it.k !== 'ev') continue;
    if (it.p) continue;
    const id = it.i || 'g-' + gid, rec = E[id], e = rec && !rec.del ? rec : byGid.get(gid);
    if (it.off) {
      if (cal.gone[gid] === undefined) cal.gone[gid] = Date.now();
      if (e && e.u <= cal.gone[gid]) { E[e.id] = { id: e.id, del: true, u: st.stamp() }; ch = true; }
      continue;
    }
    if (!e) {
      if (it.i && !rec) continue;                       // aún no ha llegado por Drive, o ya no existe: lo decide push
      if (rec?.del && rec.u >= it.up) continue;        // eliminado aquí después
      const t = st.stamp();
      E[id] = { id, c: t, u: t, by: null, gid: it.i ? undefined : gid, kind: '', ex: {}, todo: false, done: {}, who: [], link: null, warn: '', ...fromN(it.n) };
      const x = it.n.x ? it.n.x.split(',') : []; for (const d of x) E[id].ex[d] = { del: 1 };
      byGid.set(gid, E[id]); ch = true;
      continue;
    }
    const mine = localN(e), hm = hash(mine), hr = hash(it.n);
    if (hm === hr || hr === it.h || e.u > it.up) continue;
    const ex = Object.fromEntries(Object.entries(e.ex || {}).filter(([, v]) => !v?.del)); for (const d of it.n.x ? it.n.x.split(',') : []) ex[d] = { del: 1 };
    save(e, { ...fromN(it.n), ex });
  }
  // Un solo día de un evento repetido, movido o borrado en Google.
  for (const it of Object.values(cal.items)) {
    if (!it.p || !it.o) continue;
    const e = byGid.get(it.p);
    if (!e || !e.rule) continue;
    const now = e.ex?.[it.o], want = it.off ? { del: 1 } : it.n.d === it.o && it.n.a === (e.time || '') && it.n.t === e.title ? null : { date: it.n.d, time: it.n.a, title: it.n.t };
    if (it.seenEx === JSON.stringify(want)) continue;
    it.seenEx = JSON.stringify(want);
    if (JSON.stringify(now || null) === JSON.stringify(want)) continue;
    const ex = { ...(e.ex || {}) }; if (want) ex[it.o] = want; else delete ex[it.o];
    save(e, { ex });
  }
  return ch;
}
// Lo que tiene que haber en Google: un mes atrás y algo más de un año adelante.
const range = () => [c.addDays(st.ymd(), -31), c.addDays(st.ymd(), 400)];
function autoWanted() {
  const [from, to] = range(), m = new Map(), today = st.ymd();
  const late = c.autoItems('2000-01-01', c.addDays(today, -1)).filter((x) => !x.done);
  for (const x of [...late, ...c.autoItems(from, to)]) if (!c.kindCfg(x.kind).noG && !st.S.calOff[gidOf(x.key)]?.on) m.set(gidOf(x.key), x);
  return m;
}
// Lo que otro aparato ha escrito en Google después de la última vez que este leyó Drive no se toca: aquí faltan sus datos.
const unread = (it) => (it.off ? it.at || 0 : it.up || 0) > (st.meta.lastSync || 0);
function plan(cal) {
  const ops = [], want = autoWanted();
  const priv = (o) => ({ extendedProperties: { private: o } });
  for (const [gid, x] of want) {
    const it = cal.items[gid], { h, body } = autoBody(x), full = { id: gid, ...body, ...priv({ k: x.key, d: x.date, h }) };
    if (!it) { ops.push({ gid, m: 'POST', body: full }); continue; }
    if (it.off) {
      if (cal.gone[gid] === 'app') ops.push({ gid, m: 'PUT', body: { ...full, status: 'confirmed' } });
      else if (!unread(it)) st.S.calOff[gid] = { id: gid, u: st.stamp(), on: true, key: x.key };   // lo han borrado en Google: allí no vuelve a salir
      continue;
    }
    if (unread(it)) continue;
    const moved = it.n.d !== it.d;
    if (moved && !x.fixed && it.force !== x.date && it.n.d !== x.date) continue;   // movido en Google: antes hay que preguntar
    if (it.h !== h || it.d !== x.date || it.n.d !== x.date) ops.push({ gid, m: 'PATCH', body: { ...body, ...priv({ k: x.key, d: x.date, h }) } });
  }
  const evs = new Map(st.alive(st.S.events).filter((e) => c.isDay(e.date) && !c.kindCfg(e.kind || 'otro').noG).map((e) => [e.gid || gidOf('ev|' + e.id), e]));
  for (const [gid, e] of evs) {
    if (!e.title) continue;
    const it = cal.items[gid], { h, w, body } = ownBody(e), pr = priv({ k: 'ev', i: e.id, h, w });
    if (!it) { if (!e.gid) ops.push({ gid, m: 'POST', body: { id: gid, ...body, ...pr } }); continue; }
    if (unread(it)) continue;
    if (it.off) { ops.push({ gid, m: 'PUT', body: { id: gid, ...body, ...pr, status: 'confirmed' } }); continue; }
    if (hash(it.n) !== h || (w && it.w !== w)) ops.push({ gid, m: 'PATCH', body: { ...body, ...pr } });
  }
  for (const [gid, it] of Object.entries(cal.items)) {
    if (it.off) { if (it.k && it.k !== 'ev' && !want.has(gid)) cal.gone[gid] = 'app'; continue; }
    if (it.p || unread(it)) continue;
    const auto = it.k && it.k !== 'ev';
    // De lo pasado y ya resuelto hace tiempo no se borra nada: en Google queda como recuerdo.
    const rec = st.S.events[it.i || 'g-' + gid];
    if (auto ? !want.has(gid) && it.d >= range()[0] : !evs.has(gid) && (rec?.del || (rec && c.kindCfg(rec.kind || 'otro').noG))) ops.push({ gid, m: 'DELETE' });
  }
  return ops;
}
const bare = (o) => JSON.parse(JSON.stringify(o, (k, v) => (v === null ? undefined : v)));
async function run(cal, op) {
  const url = evUrl(op.m === 'POST' ? '' : op.gid);
  try {
    if (op.m === 'DELETE') { await g.api(url, { method: 'DELETE' }); cal.items[op.gid] = { ...cal.items[op.gid], off: true }; cal.gone[op.gid] = cal.items[op.gid].k === 'ev' || !cal.items[op.gid].k ? Date.now() : 'app'; return; }
    note(cal, await send(url, op.m, op.m === 'PATCH' ? op.body : bare(op.body)));
  } catch (e) {
    if (op.m === 'DELETE' && (e.status === 404 || e.status === 410)) { cal.items[op.gid] = { ...cal.items[op.gid], off: true }; return; }
    // Ya estaba (lo ha puesto el otro aparato) o estaba en la papelera de Google.
    if (op.m === 'POST' && e.status === 409) { note(cal, await send(evUrl(op.gid), 'PUT', { ...bare(op.body), status: 'confirmed' })); return; }
    if (op.m === 'PATCH' && (e.status === 404 || e.status === 410)) { cal.items[op.gid] = { ...cal.items[op.gid], off: true }; return; }
    throw e;
  }
}
let busy = null, again = false, wait = 0;
export function syncCal() {
  if (busy) { again = true; return busy; }
  busy = work().finally(() => { busy = null; if (again) { again = false; syncCal(); } });
  return busy;
}
let shown = '';
async function work() {
  if (!conf().on) return set('');
  if (!g.token() || !navigator.onLine || Date.now() < wait) return;
  if (!g.hasScope(CAL_SCOPE)) return set('perm');
  try {
    if (!state.s) set('busy');
    if (!conf().id) {
      const tz = TZ(), r = await send(API, 'POST', { summary: 'Tienda', description: 'Lo escribe el gestor de diseños.', timeZone: tz });
      putConf({ id: r.id, tz });
    }
    const cal = box();
    await pull(cal);
    if (bring(cal)) st.commit();
    const marks = Object.keys(st.S.calOff).length, ops = plan(cal);
    if (Object.keys(st.S.calOff).length !== marks) st.commit();
    for (let i = 0; i < ops.length; i += 4) {
      const r = await Promise.allSettled(ops.slice(i, i + 4).map((op) => run(cal, op)));
      const bad = r.find((x) => x.status === 'rejected');
      if (bad) { await st.saveMeta(); throw bad.reason; }
    }
    cal.at = Date.now();
    await st.saveMeta();
    set('ok');
    const sig = movedInGoogle().map((m) => m.gid + m.to).join();
    if (sig !== shown) { shown = sig; subs.forEach((f) => f()); }   // hay algo que preguntar, o ya no
  } catch (e) {
    if (e instanceof g.AuthError) return;
    console.warn('calendario', e);
    const msg = String(e.message || '');
    if (e.status === 403 && /insufficient|scope/i.test(msg)) return set('perm');
    if (e.status === 403 && /not been used|disabled|accessNotConfigured/i.test(msg)) return set('api', msg, msg.match(/https:\/\/console\S+?project=\d+/)?.[0] || 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com');
    if (e.status === 429 || (e.status === 403 && /limit|quota/i.test(msg))) { wait = Date.now() + 60e3; return set('error', 'Google pide ir más despacio. Sigue solo en un minuto.'); }
    if (e.status === 404 || e.status === 410) return set('gone');
    set('error', msg);
  }
}
let t;
export const later = (ms = 1500) => { clearTimeout(t); t = setTimeout(syncCal, ms); };

// ── Lo que preguntan las pantallas ─────────────────────────
export async function turnOn() {
  putConf({ on: true });
  await st.flush();
  if (g.token() && g.hasScope(CAL_SCOPE)) return syncCal();
  sessionStorage.setItem('return_tab', 'cal');
  g.login({ calendar: true });
}
export const turnOff = () => { putConf({ on: false }); set(''); };
export function makeNew() { putConf({ id: '' }); st.meta.cal = null; for (const e of st.alive(st.S.events)) if (e.gid) { delete e.gid; e.u = st.stamp(); } st.S.calOff = Object.fromEntries(Object.keys(st.S.calOff).map((k) => [k, { id: k, del: true, u: st.stamp() }])); st.commit(); set('busy'); return syncCal(); }
export const inGoogle = (x) => { const it = st.meta.cal?.items?.[x.own ? x.ev.gid || gidOf('ev|' + x.ev.id) : gidOf(x.key)]; return !!it && !it.off; };
export const hiddenAuto = (x) => !!st.S.calOff[gidOf(x.key)]?.on;
export function showAuto(x, on) { const id = gidOf(x.key); st.S.calOff[id] = { id, u: st.stamp(), on: !on, key: x.key }; if (on && st.meta.cal) st.meta.cal.gone[id] = 'app'; st.commit(); later(300); }
// Cosas que salen solas y alguien ha movido de día en Google: [{ x, to }]
export function movedInGoogle() {
  const cal = st.meta.cal;
  if (!conf().on || !cal?.items || cal.id !== conf().id) return [];
  const out = [];
  let want;
  for (const [gid, it] of Object.entries(cal.items)) {
    if (it.off || !it.k || it.k === 'ev' || !it.n || it.n.d === it.d) continue;
    const x = (want = want || autoWanted()).get(gid);
    if (x && !x.fixed && it.n.d !== x.date && it.force !== x.date) out.push({ x, to: it.n.d, gid });
  }
  return out;
}
export function putBack(m) { st.meta.cal.items[m.gid].force = m.x.date; st.saveMeta(); return syncCal(); }
export function acceptMove(m) { c.moveAuto(m.x, m.to); later(300); }

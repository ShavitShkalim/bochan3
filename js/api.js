// נתונים: סנכרון מול הגיליונות, שמירה מיידית על המסך וכתיבה בתור.
import { API } from './config.js';

export const LS = { get: k => { try { return localStorage.getItem('bochan3.' + k) || ''; } catch { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem('bochan3.' + k, v) : localStorage.removeItem('bochan3.' + k); } catch { /* מצב פרטי */ } } };
export const session = {
  get url() { return API || LS.get('url'); }, set url(v) { LS.set('url', v); }, fixedUrl: !!API,
  get password() { return LS.get('password'); }, set password(v) { LS.set('password', v); },
  /** ריק: הסגל. אחרת: החמ"ל שמחובר, למשל bn או a. */
  get room() { return LS.get('room'); }, set room(v) { LS.set('room', v); },
  get who() { return LS.get('who'); }, set who(v) { LS.set('who', v); }
};

const base = new Map();       // מה שהגיע מהשרת
const pending = [];           // שינויים שעוד לא אושרו
let view = new Map();         // מה שמוצג: base ועליו pending
const subs = new Set();
export const status = { state: 'idle', code: '', at: 0, msg: '', saving: 0, errors: {} };
export const onChange = fn => subs.add(fn);
const emit = () => subs.forEach(f => f());

export async function call(action, body = {}, ms = 45000) {
  let res;
  try {
    // text/plain: כך הדפדפן שולח בלי בקשת preflight, שהשרת של Google לא עונה עליה
    res = await fetch(session.url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, action, password: session.password, who: session.who }), signal: AbortSignal.timeout(ms) });
  } catch { throw Object.assign(new Error('אין חיבור לשרת'), { code: 'net' }); }
  let out;
  try { out = await res.json(); } catch { throw Object.assign(new Error('השרת החזיר תשובה לא צפויה'), { code: 'net' }); }
  if (!out.ok) throw Object.assign(new Error(out.msg || 'הפעולה נכשלה'), { code: out.code });
  return out.data;
}

export const key = (file, tab) => file + '|' + tab;
export const warKey = room => 'war|' + room, TASKS = 'tasks', FLOW = 'flow';

// ---------- התעבורה: האם השרת מכיר הודעות בין החמ"לים והקפצות ----------
let rooms = null;
try { rooms = JSON.parse(LS.get('flow') || 'null'); } catch { /* אין */ }
/** החמ"לים: מנהלת, גדודי, וחמ"ל אחד לכל פיקוד. ריק כשהקובץ Flow עוד לא נפרס, ואז האתר עובד בדיוק כמו קודם. */
export const flowRooms = () => (rooms || []).filter(r => r.kind !== 'ar');
/** הזירות. השרת מכיר אותן כחמ"לים, אבל באתר הן רק השם שעל הידיעה: שתיהן עובדות מהחמ"ל של הפיקוד (up). */
export const zonesOf = id => (rooms || []).filter(r => r.kind === 'ar' && (!id || r.up === id));
export const flowOn = () => !!rooms;
/** מחזיר true אם התשובה שונה ממה שהיה ידוע. */
export async function ping() {
  const was = LS.get('flow');
  try { rooms = (await call('flow.ping', {}, 20000)).rooms; LS.set('flow', JSON.stringify(rooms)); } catch (e) { if (e.code === 'auth' || e.code === 'version') { rooms = null; LS.set('flow', ''); } }
  return LS.get('flow') !== was;
}
export const get = k => view.get(k)?.data;
export const loaded = k => base.has(k);

function rebuild(k) {
  const b = base.get(k), ps = pending.filter(p => p.key === k);
  if (!b) return;
  if (!ps.length) { view.set(k, b); return; }
  const data = structuredClone(b.data);
  ps.forEach(p => { try { p.apply(data); } catch (e) { console.warn(e); } });
  view.set(k, { h: b.h, data });
}
function store(k, v) { base.set(k, v); rebuild(k); }

/**
 * מה המסך צריך: טבלאות, אירועים וקבצים, או war עם שם החמ"ל כשמוצגת מפה.
 * tasks: גם המשימות של אותו חמ"ל. alert: להמשיך לסנכרן כשהלשונית ברקע, כדי שהתראה תגיע.
 * טבלה היא [קובץ, לשונית], ואפשר להוסיף כל כמה אלפיות שנייה לקרוא אותה שוב.
 */
const readAt = new Map();
let want = () => ({ tables: [] }), timer = 0, running = null, lastWrite = 0, wait = 8000, stopped = true;
export function watch(fn) { want = fn; }
export function start() { stopped = false; }
export function stop() { stopped = true; clearTimeout(timer); base.clear(); readAt.clear(); view = new Map(); pending.length = 0; status.errors = {}; }

export function refresh(fresh = false) {
  clearTimeout(timer);
  const missing = () => { const w = want(); if (w.flow && !base.has(FLOW) && !status.errors[FLOW]) return true; return w.flow && session.room ? !!w.war && !base.has(warKey(w.war)) : w.war ? !base.has(warKey(w.war)) || (w.tasks && !base.has(TASKS) && !status.errors[TASKS]) : w.tables.some(t => !base.has(key(...t))); };
  if (running) return running.then(() => (fresh || missing() ? refresh(fresh) : undefined));
  running = sync(fresh).finally(() => {
    running = null;
    clearTimeout(timer);
    if (!stopped && (!document.hidden || want().alert)) timer = setTimeout(refresh, wait);
  });
  return running;
}

async function sync(fresh) {
  const w = want(), t0 = Date.now(), h = k => base.get(k)?.h;
  const take = (k, v) => { if (v?.error) status.errors[k] = v.error; else if (v) { delete status.errors[k]; if (!v.same) store(k, { h: v.h, data: v.data }); } };
  try {
    if (w.flow && session.room) {
      const k = w.war && warKey(w.war), r = await call('flow.sync', { room: session.room, h: h(FLOW), ...(k && { map: { h: h(k) } }) });
      if (stopped) return;
      if (t0 < lastWrite || status.saving) { wait = 1500; return; }
      take(FLOW, r); if (k) take(k, r.map);
      Object.assign(status, { state: 'ok', code: '', at: Date.now(), msg: '' });
      wait = 8000;
      return emit();
    }
    if (w.war) {
      const k = warKey(w.war), r = await call('war.sync', { room: w.war, h: h(k), ...(w.tasks && { tasks: { h: h(TASKS) } }) });
      if (stopped) return;
      if (t0 < lastWrite || status.saving) { wait = 1500; return; }
      if (!r.same) store(k, { h: r.h, data: r.data });
      // שרת שעוד אין בו את הקובץ Drill מחזיר את המפה בלבד
      if (w.tasks) take(TASKS, r.tasks || { error: 'version' });
      Object.assign(status, { state: 'ok', code: '', at: Date.now(), msg: '' });
      wait = w.tasks ? 8000 : 15000;
      return emit();
    }
    const due = w.tables.filter(([f, t, every]) => fresh || !every || !(t0 - readAt.get(key(f, t)) < every));
    const q = { tables: due.map(([file, tab]) => ({ file, tab, h: h(key(file, tab)) })), fresh };
    if (w.events) q.events = { h: h('events') };
    if (w.files) q.files = { h: h('files') };
    const [r, fl] = await Promise.all([call('sync', q), w.flow ? call('flow.sync', { room: 'hq', h: h(FLOW) }).catch(e => ({ error: e.message })) : null]);
    if (stopped) return;
    // תשובה שיצאה לפני שמירה אחרונה כבר לא עדכנית
    if (t0 < lastWrite || status.saving) { wait = 1500; return; }
    due.forEach(([f, t], i) => { const k = key(f, t), v = r.tables?.[i]; take(k, v); if (v && !v.error) readAt.set(k, t0); });
    take(FLOW, fl); take('events', r.events); take('files', r.files);
    Object.assign(status, { state: 'ok', code: '', at: Date.now(), msg: '' });
    // רשימת הקבצים הגיעה, ועכשיו המסך יודע שהוא צריך עוד טבלה: קוראים אותה מיד
    wait = want().tables.some(([f, t]) => !base.has(key(f, t)) && !w.tables.some(x => x[0] === f && x[1] === t)) ? 50 : 8000;
  } catch (e) {
    Object.assign(status, { state: e.code === 'auth' ? 'auth' : 'error', code: e.code || '', msg: e.message });
    wait = Math.min(60000, wait * 2);
  }
  emit();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !stopped) refresh(); });
addEventListener('online', () => { if (!stopped) refresh(); });

let queue = Promise.resolve();
/** שולח שינוי. apply מציג אותו מיד, והשורה חוזרת לקדמותה אם השמירה נכשלה. */
export function write(k, action, body, apply) {
  const p = { key: k, apply: apply || (() => {}) };
  pending.push(p); rebuild(k); status.saving++; emit();
  const job = queue.then(async () => {
    try {
      const r = await call(action, body);
      pending.splice(pending.indexOf(p), 1);
      if (r?.data) store(k, r); else rebuild(k);
      Object.assign(status, { state: 'ok', at: Date.now(), msg: '' });
      return r;
    } catch (e) {
      pending.splice(pending.indexOf(p), 1);
      rebuild(k);
      if (base.has(k)) base.get(k).h = '';
      if (e.code === 'auth') status.state = 'auth';
      throw e;
    } finally {
      lastWrite = Date.now(); status.saving--; emit();
      if (!status.saving && !stopped) refresh();
    }
  });
  queue = job.catch(() => {});
  return job;
}
addEventListener('beforeunload', e => { if (status.saving) e.preventDefault(); });

// ---------- שורות בטבלה ----------
/** עמודות ששמן הוחלף: פלוגה היא פיקוד, ומה שהיה גזרה הוא זירה. הקוד מכיר את השם הישן, והגיליון יכול להחזיק כל אחד מהם. */
const RENAMED = { 'פיקודים מעורבים': 'זירות מעורבות', 'פיקוד מוביל': 'זירה מובילה', 'מענה מלכ"א ולוגיסטיקה': 'מענה מלכ"א' };
export const canon = n => RENAMED[n] || n;
/** בקובץ הנתונים העמודות "פיקוד" ו"זירה" מחליפות את "זירה" ו"גזרה". */
const SHIFT = { 'זירה': 'פיקוד', 'גזרה': 'זירה' };

/** גישה נוחה לטבלה: עמודות לפי שם (או '#3' לפי מיקום), ופעולות על שורות. */
export function table(file, tab, n = 0) {
  const k = key(file, tab), data = get(k), b = data?.blocks[n];
  if (!b) return null;
  const heads = b.cols.map(c => c.name), shift = file === 'data' && heads.includes('פיקוד');
  const idx = name => { const n = shift && SHIFT[name] || name, i = heads.indexOf(n); return i >= 0 ? i : heads.findIndex(h => canon(h) === canon(n)); };
  const head = { file, tab, col: b.col, heads }, find = d => d.blocks.find(x => x.col === b.col);
  const toSet = o => Object.fromEntries(Object.entries(o).map(([name, v]) => [name[0] === '#' ? +name.slice(1) : idx(name), String(v ?? '')]).filter(([i]) => i >= 0));
  const same = (r, row) => r.r === row.r && r.v.join('\u0001') === row.v.join('\u0001');
  return {
    ...b, key: k, file, tab, idx, data,
    val: (row, name) => row.v[idx(name)] ?? '',
    add(o) {
      const set = toSet(o);
      return write(k, 'row.add', { ...head, set }, d => { const t = find(d), v = heads.map((_, i) => set[i] ?? ''); t.rows.push({ r: 0, v, tmp: true }); });
    },
    update(row, o) {
      const set = toSet(o);
      for (const i in set) if (set[i] === row.v[i]) delete set[i];
      if (!Object.keys(set).length) return Promise.resolve();
      return write(k, 'row.update', { ...head, row: { r: row.r, v: row.v }, set }, d => { const r = find(d).rows.find(x => same(x, row)); if (r) for (const i in set) r.v[i] = set[i]; });
    },
    remove: row => write(k, 'row.delete', { ...head, row: { r: row.r, v: row.v } }, d => { const t = find(d); t.rows = t.rows.filter(x => !same(x, row)); }),
    upsert(name, o) {
      const set = toSet(o), kc = idx(name);
      return write(k, 'row.upsert', { ...head, key: kc, set }, d => { const t = find(d); let r = t.rows.find(x => x.v[kc] === set[kc]); if (!r) t.rows.push(r = { r: 0, v: heads.map(() => '') }); for (const i in set) r.v[i] = set[i]; });
    },
    addToList: (name, value, max) => write(k, 'list.add', { ...head, tab, value, max, col: b.col, listCol: name }, d => { const t = find(d), i = idx(name); let r = t.rows.find(x => !x.v[i]); if (!r) t.rows.push(r = { r: 0, v: heads.map(() => '') }); r.v[i] = value; })
  };
}

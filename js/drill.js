// ניהול האירועים: המאגר שבקובץ ניהול התרחיש, הורדת משימות לחמ"ל הגדודי, בדיקת התוצר וההמשך.
// הגיליון הוא המקור היחיד: תוכן האירועים בלשוניות השלבים, ומה שקורה בפועל בלשונית "מהלך הבוחן".
import { table, get, loaded, canon, flowOn, call, refresh, key, status, session, onChange, LS } from './api.js';
import { $, $$, esc, icon, act, change, toast, save, open, close, twice, options, empty, loading } from './ui.js';
import { S, live, kind, mark, clock, ago, due, isTime, tick, compose, PARTS, rich, rounds, addRound, fileCell, fileList, beep, badge, fresh, pickDue, lastDue } from './drop.js';
import { brief, briefing, intelList, intelText, meta, title } from './intel.js';
import { duty, ROOM } from './duty.js';
import { render, go } from './app.js';
import { flowRows, compose as writeForm } from './flow.js';
import { dropToArenas, chainView, waitingReport, verdict as tell, cancelDrop, darkBar, trafficView, joltView, joltList, JOLTS } from './flowhq.js';

const SHEET = 'application/vnd.google-apps.spreadsheet', BOOK = /ניהול התרחיש/, STAGE = /^\d+\s/, RUN = 'מהלך הבוחן', INTEL = 'ידיעות', SPLIT = 'משימות לזירות', FREE = 'חופשיות';
const C = { id: 'מספר אירוע', name: 'שם אירוע', status: 'סטטוס', at: 'שעת הורדה', sent: 'שעת הגשה', took: "זמן מענה (דק')", rounds: 'סבבי תיקון', branch: 'המשך שנבחר', notes: 'דגשים שנמסרו', by: 'בודק', text: 'נוסח לחמ"ל', due: 'להגשה עד', seen: 'אישור קבלה', reply: 'תוצר שהוגש', files: 'קבצים שהוגשו', plan: 'האירוע כפי שתוכנן', drop: 'מזהה הורדה' };
/** עמודות שהשרת מוסיף ל"מהלך הבוחן". בלעדיהן אפשר לנהל מצבים, אבל לא לשלוח נוסח או מועד הגשה. */
const EXTRA = [C.text, C.due, C.seen, C.reply];
const PASS = 'עמדו', FAIL = 'לא עמדו', DONE = 'מאושר';

const PICK = 'בחירה בזמן אמת', RULE = 'רק ק. בוחן מאשר הורדת אירוע.';

const V = { view: 'pool', stage: '', id: '', q: '', arena: '', st: '', content: '' };
try { Object.assign(V, JSON.parse(sessionStorage.getItem('drill') || '{}'), { id: '' }); } catch { /* אין */ }
const keep = () => { try { sessionStorage.setItem('drill', JSON.stringify(V)); } catch { /* אין */ } };

// ---------- הקובץ ----------
const saved = () => { try { return JSON.parse(LS.get('drill') || '{}'); } catch { return {}; } };
let book = { id: '', stages: [], parts: false, ...saved(), known: false, busy: false, error: '' };
const here = () => /^#\/events(\/|$)/.test(location.hash) && !session.room;

/** מוצא את הקובץ לפי שמו בתיקייה ואת לשוניות השלבים שבו, וזוכר אותם לכניסה הבאה. */
async function connect() {
  if (!here() || book.busy || book.known) return;
  if (!book.id) {
    const f = (get('files') || []).filter(x => x.type === SHEET && BOOK.test(x.name)).sort((a, b) => b.at - a.at)[0];
    if (!f) return;
    book.id = f.id;
  }
  book.busy = true;
  try {
    const tabs = (await call('tabs', { file: book.id })).map(t => t.name);
    book.stages = tabs.filter(n => STAGE.test(n)).slice(0, 10);
    Object.assign(book, { known: true, parts: tabs.includes(SPLIT), error: book.stages.length ? '' : 'אין בקובץ לשוניות של שלבים. השם שלהן צריך להתחיל במספר.' });
    LS.set('drill', JSON.stringify({ id: book.id, stages: book.stages, parts: book.parts }));
  } catch (e) { book.error = e.message; }
  book.busy = false;
  render();
  if (book.known) refresh();
}
const forgetBook = () => { LS.set('drill', ''); book = { id: '', stages: [], parts: false, known: false, busy: false, error: '' }; render(true); refresh(true); };

// ---------- הנתונים ----------
const clean = s => String(s ?? '').trim().replace(/^'/, '');
const split = s => String(s || '').split(/\s*[,\n]\s*/).map(clean).filter(Boolean);
const run = () => book.id ? table(book.id, RUN) : null;
const ready = () => { const t = run(); return !!t && EXTRA.every(n => t.idx(n) >= 0); };

/** עמודת הקבצים נוספה אחרי שאר העמודות. בלעדיה הכול עובד, רק בלי קבצים. */
const canFiles = () => run()?.idx(C.files) >= 0;
/** החלוקה לפיקודים, והאור הירוק עם האירוע כפי שתוכנן. שניהם נוספו אחרי הקבצים. */
const canSplit = () => book.parts && [C.plan, C.drop].every(n => run()?.idx(n) >= 0);
const sentBody = r => text(r.reply) + fileList(fileCell(r.files));

function runOf(t, row) {
  const v = n => row ? t.val(row, n) : '';
  return { ...Object.fromEntries(Object.entries(C).map(([k, n]) => [k, v(n)])), row, status: v(C.status) || S.plan, rounds: parseInt(v(C.rounds), 10) || 0 };
}
/** מה שהחמ"ל הגדודי הוריד לזירות מתוך ההורדה הנוכחית של האירוע. המנהלת רק צופה. */
function partsOf(e) {
  const t = book.parts && dropped(e) ? table(book.id, SPLIT) : null;
  if (!t) return [];
  const v = (r, n) => clean(t.val(r, n));
  return t.rows.filter(r => v(r, C.id) === e.id && v(r, C.drop) === clean(e.run.drop)).map(r => ({ room: v(r, 'חמ"ל'), zone: v(r, 'זירה'), name: v(r, 'כותרת'), text: t.val(r, 'נוסח'), status: v(r, C.status), at: v(r, C.at), due: v(r, C.due), seen: v(r, C.seen), sent: v(r, C.sent), rounds: v(r, C.rounds), notes: t.val(r, C.notes), reply: t.val(r, C.reply), files: t.val(r, C.files) }));
}
let memo = { sig: [], out: [] };
/** כל האירועים לפי שלב וסדר, וכל אחד עם מה שקרה לו בפועל. */
export function pool() {
  const t = run();
  if (!t) return [];
  const sig = [t.data, ...book.stages.map(s => get(key(book.id, s)))];
  if (sig.length === memo.sig.length && sig.every((x, i) => x === memo.sig[i])) return memo.out;
  const rows = new Map();
  t.rows.forEach(r => { const id = clean(t.val(r, C.id)); if (id && !rows.has(id)) rows.set(id, r); });
  const out = book.stages.flatMap(stage => {
    const sheet = table(book.id, stage);
    return !sheet ? [] : sheet.rows.map(row => {
      const v = n => sheet.val(row, n), id = clean(v(C.id));
      return { id, stage, sheet, row, v, name: v(C.name) || 'אירוע בלי שם', type: v('סוג'), order: Number.isNaN(parseFloat(v('סדר'))) ? 1e6 : parseFloat(v('סדר')), arenas: split(v('זירות מעורבות')), related: split(v('אירועים קשורים')), content: v('סטטוס תוכן'), run: runOf(t, rows.get(id)) };
    }).filter(e => e.id).sort((a, b) => a.order - b.order);
  });
  if (book.stages.every(s => loaded(key(book.id, s)))) {
    const known = new Set(out.map(e => e.id));
    rows.forEach((r, id) => {
      if (known.has(id)) return;
      const x = runOf(t, r), free = /^ח-\d+$/.test(id);
      if (free || x.status !== S.plan) out.push({ id, stage: FREE, free: true, v: () => '', name: x.name || (free ? 'משימה חופשית' : 'אירוע שלא נמצא במאגר'), type: '', arenas: [], related: [], content: '', order: 0, run: x });
    });
  }
  memo = { sig, out };
  return out;
}
const byId = id => pool().find(e => e.id === id);
const dropped = e => live(e.run.status) || e.run.status === S.ok || (e.run.status === S.off && !!e.run.at);
const link = e => '#/events/' + encodeURIComponent(e.id);
const branchText = (e, b = e.run.branch) => b === PASS ? e.v('המשך אם עמדו') : b === FAIL ? e.v('המשך אם לא עמדו') : '';
/** האם הטקסט מזכיר את מספר האירוע, למשל "ב-1.3", בלי להתבלבל עם 1.31 או 11.3. */
const mentions = (text, id) => new RegExp((/^\d/.test(id) ? '(^|[^\\d.])' : '(^|[^א-ת])') + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\dא-ת])(?!\\.\\d)').test(text);
/** מה שכבר נקבע באירועים קודמים ומשפיע על האירוע הזה. */
const effects = e => pool().filter(p => p.id !== e.id && p.run.branch && mentions(branchText(p), e.id));
/** האירועים שההמשך שנבחר מוביל אליהם, ואחריהם שאר הקשורים. */
const nexts = e => { const t = branchText(e), all = pool().filter(p => p.id !== e.id); return [...all.filter(p => t && mentions(t, p.id)), ...all.filter(p => !(t && mentions(t, p.id)) && e.related.includes(p.id))]; };

/** השם ב"מהלך הבוחן" הוא נוסחה שמועתקת מהשורה שמעל. מתחת למשימה חופשית אין ממה להעתיק, ואז כותבים את השם עצמו. */
const calcName = r => !!r?.f?.includes(run().idx(C.name));
const addRun = (id, name, o) => run().add({ [C.id]: id, ...(!calcName(run().rows.at(-1)) && { [C.name]: name }), ...o });
/** שינוי ב"מהלך הבוחן". אירוע שעוד אין לו שורה שם מקבל אחת. */
function setRun(e, o, msg, undo = true) {
  const t = run(), r = e.run.row, set = Object.fromEntries(Object.entries(o).map(([k, v]) => [C[k], v]));
  if (!r) return save(addRun(e.id, e.name, set), msg);
  const was = Object.fromEntries(Object.keys(set).map(n => [n, t.val(r, n)]));
  toast.clear();
  return save(t.update(r, set), msg, undo && { undo: () => {
    const x = byId(e.id);
    // אם החמ"ל כבר הגיב, ביטול היה מוחק את מה שהוא עשה
    if (!x?.run.row || (o.status && x.run.status !== o.status)) return toast('האירוע כבר התקדם, ואי אפשר לבטל', { bad: true });
    save(run().update(x.run.row, was), 'הפעולה בוטלה');
  } });
}

// ---------- המסך ----------
const btn = (e, a, text, cls = '', ic = '') => `<button class="${cls}" data-act="${a}" data-id="${esc(e.id)}"${e.run.row?.tmp ? ' disabled' : ''}>${ic ? icon(ic) : ''}${text}</button>`;
const no = e => `<b class="no">${esc(e.id)}</b>`;

function head(es) {
  const n = f => es.filter(f).length, w = n(e => e.run.status === S.wait), a = n(e => live(e.run.status)), k = n(e => e.run.status === S.ok);
  const sub = es.length ? [a ? flowOn() ? `${a === 1 ? 'אירוע אחד פתוח' : a + ' אירועים פתוחים'}` : `${a === 1 ? 'משימה אחת' : a + ' משימות'} אצל החמ"ל הגדודי` : flowOn() ? 'אין כרגע אירועים פתוחים' : 'אין כרגע משימות אצל החמ"ל הגדודי', w && (w === 1 ? 'אחת מחכה לבדיקה' : `${w} מחכות לבדיקה`), k && (k === 1 ? 'אחת קיבלה אור ירוק' : `${k} קיבלו אור ירוק`)].filter(Boolean).join(', ') : '';
  return `<div class="ph"><div><h1>אירועים</h1><p>${sub}</p></div><div class="act">${book.id ? `<a class="btn" href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(book.id)}/edit" target="_blank" rel="noopener">${icon('out')}הגיליון</a>` : ''}<button data-act="e-new">${icon('plus')}אירוע חדש</button><button data-act="e-free">${icon('drop')}משימה חופשית</button></div></div>
  <div class="tools"><div class="seg" role="group" aria-label="תצוגה">${[['pool', 'מאגר והורדה'], ...(flowOn() ? [['flow', 'תעבורה'], ['jolt', 'הקפצות']] : []), ['log', 'מה קרה'], ...(flowOn() ? [] : [['duty', 'מה החמ"ל רואה']])].map(([k, t]) => `<button data-act="e-view" data-k="${k}" aria-pressed="${V.view === k}">${t}</button>`).join('')}</div></div>${flowOn() ? darkBar() : ''}`;
}

/** מה שדורש תשומת לב עכשיו: קודם מה שהוגש, אחר כך מה שאצל החמ"ל. */
function nowStrip(es) {
  const rank = { wait: 0, fix: 1, down: 2 }, on = es.filter(e => live(e.run.status)).sort((a, b) => rank[kind(a.run.status)] - rank[kind(b.run.status)]);
  if (!on.length) return '';
  return `<section class="now" aria-label="אצל החמ&quot;ל הגדודי עכשיו">${on.map(e => {
    const r = e.run, rep = flowOn() && waitingReport(e), w = r.status === S.wait || !!rep;
    return `<article class="ac r-${kind(r.status)}"><a href="${link(e)}">${no(e)}<span>${esc(e.name)}</span></a>
    <p>${mark(r.status)}${rep ? `<span class="unseen">הגיע דיווח מהגדוד ${ago(rep.at.slice(11))}</span>` : w ? `<span>הוגש ${ago(r.sent)}</span>` : `<span>ירד ${ago(r.at)}</span>${due(r.due)}`}${!w && !r.seen && ready() && !flowOn() ? '<span class="unseen">עוד לא אושרה קבלה</span>' : ''}</p>${btn(e, 'e-check', 'בדיקה', w ? 'go' : '')}</article>`;
  }).join('')}</section>`;
}

const filtered = () => V.q || V.arena || V.st || V.content;
const match = e => (!V.q || [e.id, e.name, e.free ? e.run.text : e.row.v.join(' ')].join(' ').includes(V.q)) && (!V.arena || e.arenas.includes(V.arena)) && (!V.st || e.run.status === V.st) && (!V.content || e.content === V.content);

function row(e) {
  const s = e.run.status, sub = [e.type && e.type !== 'אירוע' && e.type, e.arenas.length > 4 ? 'כל הפיקודים' : e.arenas.join(', ')].filter(Boolean).join(' · ');
  return `<li class="er${e.id === V.id ? ' on' : ''}${s === S.skip || s === S.off || s === S.ok ? ' dim' : ''}"><a href="${link(e)}"${e.id === V.id ? ' aria-current="true"' : ''}>${no(e)}<span class="en">${esc(e.name)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></a>${s === S.plan ? btn(e, 'e-drop', 'הורדה', 'dbtn') : mark(s)}</li>`;
}

function listPane(es) {
  const stages = [...book.stages, ...(es.some(e => e.stage === FREE) ? [FREE] : [])], cur = stages.includes(V.stage) ? V.stage : stages.findLast(s => es.some(e => e.stage === s && dropped(e))) || stages[0];
  const show = filtered() ? es.filter(match) : es.filter(e => e.stage === cur), groups = filtered() ? stages.filter(s => show.some(e => e.stage === s)) : [cur];
  const uniq = a => [...new Set(a.filter(Boolean))], arenas = uniq(es.flatMap(e => e.arenas)), stat = Object.values(S).filter(s => es.some(e => e.run.status === s)), cont = uniq(es.map(e => e.content));
  return `<div class="el"><div class="stg" role="group" aria-label="שלב">${stages.map(s => { const m = es.filter(e => e.stage === s), d = m.filter(dropped).length; return `<button data-act="e-stage" data-k="${esc(s)}" aria-pressed="${!filtered() && s === cur}" title="כמה ירדו מתוך האירועים בשלב">${esc(s)}<small>${s === FREE ? m.length : `${d} מתוך ${m.length}`}</small></button>`; }).join('')}</div>
  <div class="tools"><label class="find">${icon('search')}<input id="eq" type="search" data-in="eq" value="${esc(V.q)}" placeholder="חיפוש אירוע" aria-label="חיפוש אירוע"></label>
  <select id="ef-a" data-ch="ef" data-k="arena" class="${V.arena ? 'on' : ''}" aria-label="סינון לפי פיקוד">${options(arenas, V.arena, { empty: 'כל פיקוד' })}</select>
  <select id="ef-s" data-ch="ef" data-k="st" class="${V.st ? 'on' : ''}" aria-label="סינון לפי סטטוס">${options(stat, V.st, { empty: 'כל סטטוס' })}</select>
  <select id="ef-c" data-ch="ef" data-k="content" class="${V.content ? 'on' : ''}" aria-label="סינון לפי סטטוס תוכן">${options(cont, V.content, { empty: 'כל תוכן' })}</select>
  ${filtered() ? '<button class="txt" data-act="e-clear">ניקוי הסינון</button>' : ''}</div>
  ${groups.map(g => `${filtered() ? `<h3>${esc(g)}</h3>` : ''}<ul>${show.filter(e => e.stage === g).map(row).join('')}</ul>`).join('')}${show.length ? '' : empty(filtered() ? 'אין אירועים שמתאימים לסינון' : 'אין אירועים בשלב הזה')}</div>`;
}

// ---------- אירוע אחד ----------
const lines = s => String(s || '').split('\n').map(x => x.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
const part = (title, body, cls = '') => body ? `<section class="ep ${cls}"><h3>${title}</h3>${body}</section>` : '';
const text = s => s ? `<p class="rich">${rich(s)}</p>` : '';
const answers = e => e.free ? [] : e.sheet.cols.map(c => c.name).filter(n => /^מענה /.test(n) && n !== 'מענה כולל' && e.v(n)).map(n => [n.replace('מענה ', ''), e.v(n)]);

function track(e) {
  const r = e.run;
  if (!dropped(e) && !r.reply && !r.files) return '';
  const steps = [['ירד', r.at, true], ready() && (!flowOn() || r.seen) && ['התקבל', r.seen, !!r.seen], ['הוגש', r.sent, !!r.sent && r.status !== S.fix], r.status === S.off ? ['בוטל', '', true] : [r.status === S.fix ? 'חזר לתיקון' : 'אור ירוק', '', r.status === S.ok || r.status === S.fix]].filter(Boolean);
  const facts = [r.took && `זמן מענה: ${r.took} דק׳`, r.rounds && `סבבי תיקון: ${r.rounds}`, r.branch && `תוצאה: ${r.branch}`, r.by && `בודק: ${r.by}`].filter(Boolean);
  return `<section class="ep trk"><ol class="steps">${steps.map(([n, t, on]) => `<li class="${on ? 'on' : ''}"><b>${n}</b>${t ? `<bdi>${esc(t)}</bdi>` : ''}</li>`).join('')}</ol>
  ${live(r.status) && r.due ? `<p>להגשה עד <bdi>${esc(r.due)}</bdi>${r.status === S.wait || !isTime(r.due) ? '' : ', ' + due(r.due)}</p>` : ''}${facts.length ? `<p class="mute">${esc(facts.join(', '))}</p>` : ''}
  ${r.reply || r.files ? `<div class="sent"><b>מה הוגש</b>${sentBody(r)}</div>` : ''}
  ${rounds(r.notes).map(x => `<div class="fixbox"><b>דגשים שנמסרו${x.head ? `, ${esc(x.head)}` : ''}</b>${text(x.text)}</div>`).join('')}
  ${r.plan ? `<details><summary>מה ירד עם האור הירוק</summary>${text(r.plan)}</details>` : ''}
  ${r.text ? `<details><summary>הנוסח שנשלח לחמ"ל</summary>${briefing(r.text)}</details>` : ''}</section>`;
}

/** מה ירד לכל זירה ומה חזר ממנה, לצפייה. */
function partsView(e) {
  const a = partsOf(e);
  if (!a.length) return '';
  return `<ul class="sp">${a.map(p => `<li><details><summary><b>${esc(p.zone || p.room)}</b>${p.zone ? `<small>${esc(p.room)}</small>` : ''}${mark(p.status)}</summary>
  <p class="mute">${[p.at && `ירד ב-<bdi>${esc(p.at)}</bdi>`, p.seen ? `התקבל ב-<bdi>${esc(p.seen)}</bdi>` : 'עוד לא אושרה קבלה', p.sent && `הוגש ב-<bdi>${esc(p.sent)}</bdi>`, p.rounds && `סבבי תיקון: ${esc(p.rounds)}`].filter(Boolean).join(', ')}</p>
  ${p.reply || p.files ? `<div class="sent"><b>מה הזירה הגישה</b>${sentBody(p)}</div>` : ''}<p><b>מה ירד אליה: ${esc(p.name)}</b></p>${briefing(p.text)}</details></li>`).join('')}</ul>`;
}

function buttons(e) {
  const s = e.run.status, more = [];
  if (s === S.down || s === S.fix) more.push(btn(e, 'e-sent', 'הוגש בעל פה'));
  if (live(s)) more.push(btn(e, 'e-off', 'ביטול המשימה', 'txt'));
  if (s === S.plan) more.push(btn(e, 'e-skip', 'לא יורד', 'txt'));
  if (s === S.ok || s === S.off) more.push(btn(e, 'e-back', 'איפוס והחזרה למאגר', 'txt'));
  const main = live(s) ? btn(e, 'e-check', 'בדיקת התוצר', 'go') : s === S.ok || s === S.off ? '' : btn(e, 'e-drop', flowOn() ? 'הורדה לפיקודים' : 'הורדה לחמ"ל הגדודי', 'go', 'drop');
  return `<div class="act eb">${main}${more.join('')}<span class="end act">${e.free ? '' : btn(e, 'e-edit', 'עריכת האירוע')}${e.run.row ? btn(e, 'e-run', 'תיקון המהלך', 'txt') : ''}</span></div>`;
}

function detail(es) {
  const e = es.find(x => x.id === V.id);
  if (!e) return V.id ? empty('האירוע לא נמצא', `אין במאגר אירוע ${V.id}.`) : guide(es);
  const eff = effects(e), nx = nexts(e), r = e.run, crit = lines(e.v('קריטריונים לאור ירוק')), opt = e.free ? [] : e.sheet.cols[e.sheet.idx('סטטוס תוכן')]?.options || [];
  const branch = (b, name) => { const t = branchText(e, b); return t ? `<div class="br${r.branch === b ? ' on' : r.branch ? ' off' : ''}"><b>${name}</b>${text(t)}</div>` : ''; };
  const meta = [e.stage, e.type, e.v('זירה מובילה') && 'מוביל: פיקוד ' + e.v('זירה מובילה'), e.v('אחראי') && 'אחראי: ' + e.v('אחראי')].filter(Boolean).join(' · ');
  return `<a class="back" href="#/events">כל האירועים</a><header class="eh"><div>${no(e)}${mark(r.status)}${opt.length ? `<select id="ec" class="cst${e.content === DONE ? ' yes' : ''}" data-ch="e-content" data-id="${esc(e.id)}" aria-label="סטטוס התוכן">${options(opt, e.content, { empty: 'בלי סטטוס תוכן' })}</select>` : ''}</div><h2>${esc(e.name)}</h2><p class="mute">${esc(meta)}</p></header>
  ${buttons(e)}${track(e)}
  ${r.status === S.ok && nx.length ? part('ההמשך', `${text(branchText(e))}<ul class="nx">${nx.map(row).join('')}</ul>`, 'hot') : ''}
  ${part('השפעה מאירועים קודמים', eff.map(p => `<p class="rich"><a href="${link(p)}">${esc(p.id)}</a> (${esc(p.run.branch)}): ${rich(branchText(p))}</p>`).join(''), 'hot')}
  ${flowOn() ? part('הציר: מה ירד, מי דיווח ולמי זה עבר', chainView(e, intel.get(e.id)?.items)) : ''}${part('החלוקה לפיקודים', partsView(e))}
  ${intelView(e)}
  ${part('פירוט', text(e.v('פירוט')))}${part('משימה', text(e.v('משימה')))}${part('תוצר נדרש', text(e.v('תוצר נדרש')))}
  ${e.free ? '' : `<div class="staff"><p class="only">מכאן והלאה למנהלת בלבד. לא נשלח לחמ"ל.</p>
  ${part('המענה המצופה', text(e.v('מענה כולל')) + (answers(e).length ? `<dl>${answers(e).map(([n, t]) => `<dt>${esc(n)}</dt><dd>${rich(t)}</dd>`).join('')}</dl>` : ''))}
  ${part('מה החמ"ל הגדודי צריך לחלק', text(e.v('חלוקה בחמ"ל הגדודי')))}
  ${part('קריטריונים לאור ירוק', crit.length ? `<ol class="crit">${crit.map(c => `<li>${rich(c)}</li>`).join('')}</ol>` : '')}
  ${part('דגשים אם חוזר לתיקון', text(e.v('דגשים אם חוזר לתיקון')))}
  ${part('איך זה ממשיך', branch(PASS, 'אם עמדו') + branch(FAIL, 'אם לא עמדו'))}
  ${r.status !== S.ok && nx.length ? part('אירועים קשורים', `<ul class="nx">${nx.map(row).join('')}</ul>`) : ''}
  ${part('פרטים נוספים', (x => x.length ? `<dl>${x.map(([n, t]) => `<dt>${esc(n)}</dt><dd>${rich(t)}</dd>`).join('')}</dl>` : '')(['זירות מעורבות', 'אמצעים נדרשים', 'מיקום במפה', 'שכבות במפה', 'הערות'].map(n => [n === 'זירות מעורבות' ? 'פיקודים מעורבים' : n, e.v(n)]).filter(x => x[1])))}</div>`}`;
}

/** כשלא נבחר אירוע: מה הבא בתור בשלב הנוכחי. */
function guide(es) {
  const at = book.stages.findLast(s => es.some(e => e.stage === s && dropped(e))) || book.stages[0], i = book.stages.indexOf(at);
  const plan = s => es.filter(e => e.stage === s && e.run.status === S.plan), stage = plan(at).length ? at : book.stages.slice(i + 1).find(s => plan(s).length), next = stage ? plan(stage).slice(0, 3) : [];
  return `<div class="gd">${next.length ? `<h2>הבא בתור, ${esc(stage)}</h2><ul class="nx">${next.map(row).join('')}</ul>` : '<h2>כל האירועים המתוכננים ירדו</h2>'}<p class="tnote"><b>${RULE}</b> ירידת אירועים מסמנים רק בלשונית "${PICK}" שבקובץ המשאבים, ולא ידנית ב"${RUN}".</p><p class="mute">האירועים הם מאגר לבחירה, ואפשר להוריד כל אחד מהם. לחיצה על אירוע פותחת את הפירוט, המענה המצופה וההמשכים.</p></div>`;
}

// ---------- מה קרה ----------
function logView(es) {
  const d = es.filter(e => dropped(e)), ok = d.filter(e => e.run.status === S.ok), t = d.map(e => parseInt(e.run.took, 10)).filter(x => !Number.isNaN(x));
  if (!d.length) return empty('עוד לא ירדו אירועים', 'אחרי ההורדה הראשונה יופיעו כאן השעות, זמני המענה והתוצאות.');
  const box = (n, l) => `<div><b>${n}</b><span>${l}</span></div>`;
  return `<div class="nums">${box(d.length, 'ירדו')}${box(ok.length, 'קיבלו אור ירוק')}${box(t.length ? Math.round(t.reduce((a, b) => a + b, 0) / t.length) : '-', 'דקות מענה בממוצע')}${box(d.reduce((a, e) => a + e.run.rounds, 0), 'סבבי תיקון')}${box(`${ok.filter(e => e.run.branch === PASS).length}/${ok.filter(e => e.run.branch).length}`, 'עמדו בקריטריונים')}</div>
  <div class="et" data-keep="et"><table><thead><tr>${['אירוע', 'סטטוס', 'ירד', 'התקבל', 'הוגש', 'מענה (דק׳)', 'תיקונים', 'תוצאה', 'בודק'].map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${d.map(e => { const r = e.run; return `<tr><td><a href="${link(e)}">${no(e)}${esc(e.name)}</a></td><td>${mark(r.status)}</td>${[r.at, r.seen, r.sent, r.took, r.rounds || '', r.branch, r.by].map(x => `<td>${esc(x)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
}

const setupNote = () => ready() && canFiles() && canSplit() ? '' : `<div class="setup"><div>${ready() ? `<b>עוד צעד אחד כדי שהחמ"ל הגדודי יוכל להוריד משימות לזירות</b><p>בקובץ תיווצר הלשונית "${SPLIT}", וללשונית "${RUN}" ייתווספו עמודות לקבצים, לאירוע כפי שתוכנן ולמזהה ההורדה. בתיקיית בוחן 3 תיווצר תיקייה לתוצרים. שום דבר קיים לא משתנה.</p>` : `<b>עוד צעד אחד כדי לשלוח משימות לחמ"ל</b><p>ללשונית "${RUN}" ייתווספו בסוף העמודות ${[...EXTRA, C.files, C.plan, C.drop].map(esc).join(', ')}, תיווצר הלשונית "${SPLIT}", ובתיקיית בוחן 3 תיווצר תיקייה לתוצרים. שום דבר קיים לא משתנה.</p>`}</div><button class="go" data-act="e-setup">הכנת הגיליון</button></div>`;

export const drillView = {
  want: () => V.view === 'duty' && !flowOn() ? { tables: [], war: ROOM, tasks: true } : book.id ? { tables: [[book.id, RUN], ...[...book.stages, ...(book.parts ? [SPLIT] : [])].map(t => [book.id, t]), ...(flowOn() ? [[book.id, JOLTS, 60000]] : [])], flow: flowOn(), alert: true } : { tables: [], files: true },
  enter([id]) { V.id = id || ''; if (id && V.view !== 'pool') V.view = 'pool'; keep(); connect(); },
  html() {
    const t = run(), es = pool(), h = head(es), err = book.error || status.errors[key(book.id, RUN)] || status.errors[book.stages.map(s => key(book.id, s)).find(k => status.errors[k])];
    if (V.view === 'duty' && !flowOn()) return h + `<div class="duty look"><p class="tnote">כך נראה עכשיו המסך של החמ"ל הגדודי, לצפייה בלבד.</p>${duty(true)}</div>`;
    if (!book.id) return h + (loaded('files') ? empty('קובץ ניהול התרחיש לא נמצא', 'צריך להיות בתיקיית בוחן 3 גיליון ששמו כולל "ניהול התרחיש".') : status.errors.files || status.state === 'error' ? empty('התיקייה לא נטענה', status.errors.files || status.msg) : loading);
    if (err && (!t || !es.length)) return h + `<div class="empty"><b>קובץ ניהול התרחיש לא נטען</b><p>${esc(err)}</p><button data-act="e-rescan">חיפוש הקובץ מחדש</button></div>`;
    if (!t || !es.length) return h + loading;
    if (V.view === 'log') return h + logView(es);
    if (flowOn() && V.view === 'flow') return h + `<div class="duty">${trafficView(id => { const e = byId(id); return e ? `<a href="${link(e)}">${esc(id)} ${esc(e.name)}</a>` : esc(id); })}</div>`;
    if (flowOn() && V.view === 'jolt') return h + `<div class="duty">${joltView(table(book.id, JOLTS), status.errors[key(book.id, JOLTS)])}</div>`;
    // מעבר לאירוע משלב אחר מזיז גם את הרשימה אליו
    const cur = V.id !== placed && es.find(e => e.id === V.id);
    if (cur) { placed = V.id; V.stage = cur.stage; }
    return h + (err ? `<p class="err">חלק מהגיליון לא נטען: ${esc(err)}</p>` : '') + setupNote() + nowStrip(es) + `<div class="dr${V.id ? ' open' : ''}">${listPane(es)}<div class="ed" data-keep="ed-${esc(V.id)}">${detail(es)}</div></div>`;
  },
  after() { tick(); const n = $('.er.on'), l = $('.el'); if (n && l && getComputedStyle(l).overflowY === 'auto' && V.id !== shown) l.scrollTop = Math.max(0, n.offsetTop - l.clientHeight / 2); if (V.id !== shown) { shown = V.id; const d = $('.ed'); if (d) d.scrollTop = 0; if (V.id && matchMedia('(max-width:900px)').matches) scrollTo(0, 0); } }
};
let shown = '', placed = '';

// ---------- ידיעות ----------
const intel = new Map();      // הידיעות של כל אירוע, לפי הלשונית "ידיעות"
const FRESH = 60000;
/** הלשונית "ידיעות" היא המקום היחיד שעורכים בו ידיעות. "מקור ברפרנס" הוא לסגל בלבד, ולא נכנס לנוסח. */
async function readIntel() {
  const t = (await call('sync', { tables: [{ file: book.id, tab: INTEL }] })).tables[0], b = t.data?.blocks[0], at = n => b.cols.findIndex(c => c.name === n);
  if (!b) throw new Error(t.error || `הלשונית "${INTEL}" ריקה.`);
  const gone = [C.id, 'מספר ידיעה', 'כותרת', 'נוסח'].find(n => at(n) < 0);
  if (gone) throw new Error(`בלשונית "${INTEL}" חסרה העמודה "${gone}".`);
  return b.rows.map(r => { const v = n => clean(r.v[at(n)]); return { event: v(C.id), text: v('מספר ידיעה') && intelText(v), targets: split(v('זירת יעד')), expect: split(v('פיקודים שאמורים לקבל')).filter(x => x !== 'אין') }; }).filter(i => i.text);
}
/** הידיעות של אירוע. נקרא שוב אחרי דקה, כדי שעריכה של הגיליון תיראה בהורדה הבאה. */
function loadIntel(e, force) {
  const was = intel.get(e.id);
  if (was && !force && (was.busy || Date.now() - was.at < FRESH)) return was.wait;
  const x = { items: was?.items || null, busy: true, at: Date.now() };
  intel.set(e.id, x);
  return x.wait = readIntel().then(all => { x.items = all.filter(i => i.event === e.id).map(i => ({ ...brief(i.text).items[0], targets: i.targets, expect: i.expect })).filter(i => i.id); }).catch(err => { x.err = err.message; }).then(() => { x.busy = false; x.at = Date.now(); return x; });
}
function intelView(e) {
  if (e.free) return '';
  const x = intel.get(e.id);
  if (!x || (!x.busy && !x.err && Date.now() - x.at > FRESH)) loadIntel(e).then(() => { if (V.id === e.id) render(); });
  const y = intel.get(e.id);
  return y.items?.length ? part('ידיעות', `<details><summary>${y.items.length === 1 ? 'ידיעה אחת' : y.items.length + ' ידיעות'}</summary>${intelList(y.items)}</details>`) : y.err ? part('ידיעות', `<p class="mute">הידיעות לא נטענו. ${esc(y.err)}</p>`) : '';
}

// ---------- חלון ההורדה ----------
const RESET = { sent: '', rounds: '', branch: '', notes: '', by: '', seen: '', reply: '', files: '', plan: '', drop: '' };
/** מזהה חדש לכל הורדה, כדי שמשימות של זירות מניסיון קודם לא יחזרו. */
const dropId = () => 'd' + Date.now().toString(36);

function dropForm(e) {
  if (e.free) return freeForm(e);
  const can = ready(), base = PARTS.slice(0, 3).map(p => p[0]).filter(c => e.v(c)), others = pool().filter(x => live(x.run.status)).length, eff = effects(e);
  const warn = [e.content && e.content !== DONE && `סטטוס התוכן של האירוע הוא "${esc(e.content)}", ועוד לא "${DONE}".`, e.run.status === S.skip && 'האירוע מסומן "לא מתוכנן לרדת".', others > 1 && `כבר יש ${others} משימות אצל החמ"ל הגדודי.`].filter(Boolean);
  if (flowOn()) return dropToArenas({
    e, warn: warn.map(w => w.replace('משימות אצל החמ"ל הגדודי', 'אירועים פתוחים')), effects: eff.length ? `<div class="fixbox"><b>השפעה מאירועים קודמים</b>${eff.map(p => `<p>${esc(p.id)}, ${esc(p.run.branch)}: ${esc(branchText(p))}</p>`).join('')}</div>` : '',
    load: force => loadIntel(e, force), jolts: joltList(table(book.id, JOLTS)), key: dropId,
    done: o => { const cur = byId(e.id); if (cur && can) setRun(cur, { ...RESET, status: S.down, at: clock(), ...o }, `${e.id} ירד לפיקודים`, false); else if (cur) setRun(cur, { status: S.down, at: clock() }, '', false); }
  });
  const d = open(`הורדה לחמ"ל הגדודי`, `<form id="dr"><p class="dn">${no(e)}<b>${esc(e.name)}</b></p>
  <p class="tnote">${RULE}</p>
  ${warn.length ? `<ul class="warn">${warn.map(w => `<li>${w}</li>`).join('')}</ul>` : ''}
  ${eff.length ? `<div class="fixbox"><b>השפעה מאירועים קודמים</b>${eff.map(p => `<p>${esc(p.id)}, ${esc(p.run.branch)}: ${esc(branchText(p))}</p>`).join('')}</div>` : ''}
  <fieldset><legend>הידיעות שיורדות</legend><div id="dr-i"></div></fieldset>
  <fieldset><legend>מה עוד נכנס להודעה</legend><div class="chips" id="dr-p"></div></fieldset>
  <label for="dr-t">הנוסח שהחמ"ל יראה</label><textarea id="dr-t" rows="11" maxlength="5000" required${can ? '' : ' readonly'}></textarea>
  <p class="mute" id="dr-n"></p>
  <fieldset${can ? '' : ' hidden'}><legend>זמן להגשה</legend><div class="chips" id="dr-d"></div></fieldset>
  <div class="act"><button class="go">${icon('drop')}הורדה לחמ"ל</button><button type="button" data-act="close">ביטול</button></div></form>`, true);
  const x = $('#dr-t', d), box = $('#dr-p', d), note = $('#dr-n', d), when = pickDue($('#dr-d', d), lastDue());
  const list = $('#dr-i', d), go = $('.go', d), off = new Set();
  let items = [], state = null, on = [...base], auto = '';
  const picked = () => items.filter(i => !off.has(i.id)), fill = () => { x.value = auto = compose(e.v, on, picked()); };
  const draw = () => {
    const free = x.value === auto, dis = free && can ? '' : ' disabled';
    list.innerHTML = !state ? '<p class="mute">קורא את הידיעות מהגיליון</p>' : state.err ? `<p class="unseen">הידיעות לא נטענו. ${esc(state.err)} אפשר להוריד בלעדיהן. <button type="button" class="txt" data-again>ניסיון נוסף</button></p>` : !items.length ? '<p class="mute">בלשונית "ידיעות" אין ידיעות לאירוע הזה. תרד רק המשימה.</p>' : `<ul class="pick-i">${items.map(i => `<li><label class="ck1"><input type="checkbox" data-it="${esc(i.id)}"${off.has(i.id) ? '' : ' checked'}${dis}><span>${title(i)}${meta(i)}</span></label></li>`).join('')}</ul>`;
    go.disabled = !state;
    box.innerHTML = PARTS.filter(([c]) => e.v(c)).map(([c]) => `<button type="button" class="chip" data-p="${esc(c)}" aria-pressed="${on.includes(c)}"${dis}>${esc(c === 'זירות מעורבות' ? 'פיקודים מעורבים' : c)}</button>`).join('') + (free ? '' : '<button type="button" class="txt" data-back>חזרה לנוסח מהגיליון</button>');
    note.textContent = !can ? 'כדי לערוך את הנוסח ולקבוע זמן להגשה צריך קודם להכין את הגיליון.' : free ? 'המענה המצופה, הקריטריונים וההמשכים לא נשלחים.' : 'הנוסח נערך ידנית. השינוי נשמר רק בהורדה הזאת, והאירוע במאגר לא משתנה.';
  };
  box.onclick = ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.p) { const i = on.indexOf(b.dataset.p); if (i < 0) on.push(b.dataset.p); else on.splice(i, 1); }
    fill(); draw();
  };
  list.onchange = ev => { const id = ev.target.dataset.it; if (!id) return; if (ev.target.checked) off.delete(id); else off.add(id); fill(); draw(); $(`[data-it="${CSS.escape(id)}"]`, list)?.focus(); };
  list.onclick = ev => { if (ev.target.closest('[data-again]')) pull(true); };
  /** כשיש ידיעות הפירוט לא נשלח, כי הוא כבר מספר מה התמונה שהחמ"ל צריך לבנות מהן. */
  const pull = force => {
    state = null; draw();
    loadIntel(e, force).then(s => {
      if (!d.contains(x)) return;
      const mine = x.value !== auto;
      state = s; items = s.err ? [] : s.items; on = base.filter(c => !items.length || c !== 'פירוט');
      if (!mine) fill();
      draw();
    });
  };
  fill(); x.oninput = draw; pull();
  $('#dr', d).onsubmit = ev => {
    ev.preventDefault();
    const cur = byId(e.id), body = x.value.trim();
    if (!body) return x.focus();
    if (body.length > 5000) { toast(`הנוסח ארוך מדי: ${body.length} תווים, ואפשר עד 5000`, { bad: true }); return x.focus(); }
    if (!cur || live(cur.run.status)) { close(); return toast('האירוע כבר ירד בינתיים', { bad: true }); }
    close();
    setRun(cur, { ...RESET, status: S.down, at: clock(), text: body, due: when(), drop: dropId() }, `${e.id} ירד לחמ"ל הגדודי`);
  };
}

/** משימה שאינה במאגר, או הורדה חוזרת של אחת כזאת. */
function freeForm(e) {
  if (flowOn() && !e) return writeForm();
  if (!ready()) return toast('כדי לשלוח משימה חופשית צריך קודם להכין את הגיליון', { bad: true });
  const d = open('משימה חופשית לחמ"ל הגדודי', `<form id="fr"><label for="fr-n">כותרת</label><input id="fr-n" maxlength="120" required autocomplete="off" value="${esc(e?.name || '')}"${e ? ' readonly' : ''}>
  <label for="fr-t">מה נדרש</label><textarea id="fr-t" rows="7" maxlength="4900" required>${esc((e?.run.text || '').replace(/^תרגיל, תרגיל, תרגיל\.\s*/, ''))}</textarea><p class="mute">"תרגיל, תרגיל, תרגיל" נוסף לבד בתחילת ההודעה. שורה כמו "ידיעה 1 – כותרת" פותחת ידיעה, ושורה שמתחילה ב"משימה:" סוגרת את הידיעות.</p>
  <fieldset><legend>זמן להגשה</legend><div class="chips" id="fr-d"></div></fieldset>
  <div class="act"><button class="go">${icon('drop')}הורדה לחמ"ל</button><button type="button" data-act="close">ביטול</button></div></form>`, true), when = pickDue($('#fr-d', d), lastDue());
  $('#fr', d).onsubmit = ev => {
    ev.preventDefault();
    const name = $('#fr-n', d).value.trim(), body = $('#fr-t', d).value.trim().replace(/^תרגיל, תרגיל, תרגיל\.?\s*/, '');
    if (!name || !body) return toast('צריך כותרת וטקסט', { bad: true });
    const set = { status: S.down, at: clock(), text: 'תרגיל, תרגיל, תרגיל.\n\n' + body, due: when(), drop: dropId() };
    close();
    if (e) return setRun(e, { ...RESET, ...set }, `${e.id} ירדה לחמ"ל הגדודי`);
    const n = Math.max(0, ...run().rows.map(r => +(clean(run().val(r, C.id)).match(/^ח-(\d+)$/)?.[1] || 0))) + 1;
    save(run().add(Object.fromEntries(Object.entries({ id: 'ח-' + n, name, ...set }).map(([k, v]) => [C[k], v]))), 'המשימה ירדה לחמ"ל הגדודי');
  };
}

// ---------- חלון הבדיקה ----------
const ticks = new Map();      // מה סומן בבדיקה שנסגרה באמצע
/** מה שיורד עם האור הירוק: האירוע כפי שהמנהלת הגדירה אותו. אפשר לערוך לפני ההורדה. */
const planned = (e, branch) => [branch === PASS && 'הצלחתם!', !e.free && `האירוע כפי שתוכנן: ${e.name}`, e.v('פירוט'), e.v('מענה כולל') && 'המענה המצופה: ' + e.v('מענה כולל')].filter(Boolean).join('\n\n');
function checkForm(e, note = '') {
  // השאלה הראשונה זהה בכל האירועים, ואחריה הקריטריונים שהוגדרו לאירוע הזה
  const r = e.run, crit = ['המענה הגיוני ביחס לאירוע שתכננו', ...lines(e.v('קריטריונים לאור ירוק'))], rep = flowOn() && waitingReport(e), tk = `${e.id}|${r.sent}|${r.rounds}`, on = ticks.get(tk) || new Set();
  ticks.set(tk, on);
  let verdict = '', branch = '';
  const d = open('בדיקת התוצר', `<form id="ck"><p class="dn">${no(e)}<b>${esc(e.name)}</b></p>
  <div class="ckg"><div>${rep ? `<h3>מה החמ"ל הגדודי דיווח ב-<bdi>${esc(rep.at.slice(11))}</bdi></h3><div class="sent">${briefing(rep.text)}${fileList(rep.files)}</div>` : `<h3>מה הוגש${r.sent && r.status === S.wait ? ` ב-<bdi>${esc(r.sent)}</bdi>` : ''}</h3>${r.reply || r.files ? `<div class="sent">${sentBody(r)}</div>` : `<p class="mute">${r.status === S.wait ? 'ההגשה נמסרה בעל פה.' : 'עוד לא הוגש תוצר באתר. אפשר לאשר גם הגשה בעל פה.'}</p>`}`}
  ${e.v('תוצר נדרש') ? `<h3>מה התבקש</h3>${text(e.v('תוצר נדרש'))}` : ''}${partsOf(e).length ? `<h3>החלוקה לפיקודים</h3>${partsView(e)}` : ''}${flowOn() ? `<h3>הציר</h3>${chainView(e, intel.get(e.id)?.items, true) || '<p class="mute">עוד לא עברו הודעות.</p>'}` : ''}</div>
  <div><h3>קריטריונים</h3><ul class="cks">${crit.map((c, i) => `<li><label><input type="checkbox" data-t="${i}"${on.has(i) ? ' checked' : ''}><span>${esc(c)}</span></label></li>`).join('')}</ul>
  ${e.v('מענה כולל') || answers(e).length ? `<details><summary>המענה המצופה</summary>${text(e.v('מענה כולל'))}${answers(e).map(([n, t]) => `<p class="rich"><b>${esc(n)}:</b> ${rich(t)}</p>`).join('')}</details>` : ''}</div></div>
  <fieldset><legend>החלטה</legend><div class="seg full">${[['ok', 'אור ירוק'], ['fix', 'חזרה לתיקון']].map(([k, n]) => `<label><input type="radio" name="vd" value="${k}"><span>${n}</span></label>`).join('')}</div></fieldset>
  <div id="ck-ok" hidden><fieldset><legend>איך ממשיכים</legend><div class="chips">${[PASS, FAIL].map(b => `<button type="button" class="chip" data-b="${b}" aria-pressed="false">${b}</button>`).join('')}</div></fieldset><p class="rich mute" id="ck-b"></p>${canSplit() ? `<label for="ck-p">מה יורד לחמ"ל הגדודי עם האור הירוק</label><textarea id="ck-p" rows="6" maxlength="5000"></textarea><p class="mute">כאן מגלים את האירוע כפי שתוכנן. תא ריק: יורד רק האור הירוק.</p>` : ''}</div>
  <div id="ck-fix" hidden><label for="ck-n">מה נמסר לחמ"ל</label><textarea id="ck-n" rows="4" maxlength="2000">${esc(e.v('דגשים אם חוזר לתיקון'))}</textarea><p class="mute">החמ"ל הגדודי רואה את הטקסט הזה. כדאי לשאול, בלי לגלות את התשובה.</p><fieldset${ready() ? '' : ' hidden'}><legend>זמן לתיקון</legend><div class="chips" id="ck-d"></div></fieldset></div>
  <p class="err" id="ck-e" role="alert">${esc(note)}</p><div class="act"><button class="go">שמירת ההחלטה</button><button type="button" data-act="close">ביטול</button></div></form>`, true);
  const plan = $('#ck-p', d);
  let auto = '';
  // נוסח שנערך ידנית לא משתנה כשמחליפים בין עמדו ללא עמדו
  const refill = () => { if (plan && plan.value === auto) plan.value = auto = planned(e, branch).slice(0, 5000); };
  refill();
  const when = pickDue($('#ck-d', d), 0), pick = b => { branch = b; refill(); $$('[data-b]', d).forEach(x => x.setAttribute('aria-pressed', x.dataset.b === b)); $('#ck-b', d).textContent = b ? branchText(e, b) : ''; $('#ck-e', d).textContent = ''; };
  const choose = v => { verdict = v; $$('[name=vd]', d).forEach(x => { x.checked = x.value === v; }); $('#ck-ok', d).hidden = v !== 'ok'; $('#ck-fix', d).hidden = v !== 'fix'; $('#ck-e', d).textContent = ''; $('.go', d).textContent = v === 'ok' ? 'אור ירוק' : v === 'fix' ? 'החזרה לתיקון' : 'שמירת ההחלטה'; };
  $$('[name=vd]', d).forEach(x => { x.onchange = () => { choose(x.value); if (x.value === 'ok' && !branch) pick(on.size === crit.length ? PASS : on.size ? FAIL : ''); }; });
  $$('[data-b]', d).forEach(x => { x.onclick = () => pick(x.dataset.b); });
  $$('[data-t]', d).forEach(x => { x.onchange = () => { const i = +x.dataset.t; if (x.checked) on.add(i); else on.delete(i); if (on.size === crit.length) { choose('ok'); pick(PASS); } }; });
  $('#ck', d).onsubmit = ev => {
    ev.preventDefault();
    const cur = byId(e.id), err = m => { $('#ck-e', d).textContent = m; }, body = $('#ck-n', d).value.trim();
    if (!verdict) return err('צריך לבחור אור ירוק או חזרה לתיקון.');
    if (verdict === 'ok' && !branch) return err('צריך לבחור אם עמדו או לא עמדו, כדי לדעת איך ממשיכים.');
    if (verdict === 'fix' && !body) return err('צריך לכתוב מה לתקן.');
    if (!cur || !live(cur.run.status)) { close(); return toast('מישהו כבר סגר את האירוע בינתיים', { bad: true }); }
    // הגיעה הגשה חדשה בזמן שהחלון היה פתוח
    if (cur.run.sent !== r.sent || cur.run.reply !== r.reply || cur.run.files !== r.files) { close(); return checkForm(cur, 'ההגשה התעדכנה בינתיים, וזאת הגרסה החדשה. צריך להחליט מחדש.'); }
    const reveal = plan ? { plan: plan.value.trim() } : {};
    close();
    const n = cur.run.rounds + 1, by = session.who || cur.run.by, sent = cur.run.sent && cur.run.status === S.wait ? {} : { sent: clock() };
    if (flowOn()) tell(cur, { ok: verdict === 'ok', note: body, plan: reveal.plan, due: when() });
    if (verdict === 'fix') return setRun(cur, { status: S.fix, rounds: n, notes: addRound(cur.run.notes, n, body), due: when(), by }, `${e.id} חזר לתיקון, סבב ${n}`);
    setRun(cur, { status: S.ok, branch, by, ...reveal, ...sent }, `אור ירוק ל-${e.id}`);
    go(link(e));
  };
}

// ---------- עריכה ----------
const MANY = ['אחראי', 'זירות מעורבות', 'שכבות במפה'], SMALL = ['שם אירוע', 'אירועים קשורים', 'אמצעים נדרשים', 'מיקום במפה'];
const GROUPS = [['האירוע', ['שם אירוע', 'סוג', 'סדר', 'סטטוס תוכן', 'אחראי']], ['מה החמ"ל רואה', ['פירוט', 'משימה', 'תוצר נדרש']], ['המענה המצופה', ['זירות מעורבות', 'זירה מובילה', /^מענה /]], ['בקרת מנהלת', ['קריטריונים לאור ירוק', 'דגשים אם חוזר לתיקון', 'המשך אם עמדו', 'המשך אם לא עמדו', 'חלוקה בחמ"ל הגדודי']], ['קישור, מפה והערות', [/./]]];

/** טופס לפי העמודות שבגיליון. עמודה שתתווסף שם תופיע כאן לבד. */
function editForm(e) {
  const first = book.stages.includes(V.stage) ? V.stage : book.stages[0], sheetOf = s => table(book.id, s), s0 = e?.sheet || sheetOf(first);
  if (!s0) return;
  const calc = new Set(s0.rows.flatMap(r => r.f || [])), left = new Set(s0.cols.map((c, i) => i).filter(i => !calc.has(i) && ![C.id, 'שלב', 'מכלולים מעורבים'].includes(s0.cols[i].name))), picks = {};
  const field = i => {
    const c = s0.cols[i], v = e ? e.row.v[i] : c.name === 'סטטוס תוכן' ? 'טיוטה' : c.name === 'סוג' ? 'אירוע' : '', id = 'ev' + i, lab = `<label for="${id}">${esc(c.name)}</label>`;
    if (MANY.includes(canon(c.name))) { picks[i] = split(v); return `<fieldset><legend>${esc(c.name)}</legend><div class="chips">${[...new Set([...(c.options || []), ...picks[i]])].map(x => `<button type="button" class="chip" data-many="${i}" data-v="${esc(x)}" aria-pressed="${picks[i].includes(x)}">${esc(x)}</button>`).join('')}</div></fieldset>`; }
    if (c.options) return `<div>${lab}<select id="${id}" data-c="${i}">${options(c.options, v, { empty: '' })}</select></div>`;
    if (c.name === 'סדר') return `<div>${lab}<input id="${id}" data-c="${i}" type="number" step="any" value="${esc(v)}"></div>`;
    if (SMALL.includes(c.name)) return `<div>${lab}<input id="${id}" data-c="${i}" maxlength="300" value="${esc(clean(v))}"${c.name === C.name ? ' required' : ''}></div>`;
    return `<div>${lab}<textarea id="${id}" data-c="${i}" rows="${v.length > 160 ? 4 : 2}" maxlength="5000">${esc(v)}</textarea></div>`;
  };
  const html = GROUPS.map(([t, want]) => { const mine = want.flatMap(w => [...left].filter(i => typeof w === 'string' ? canon(s0.cols[i].name) === w : w.test(s0.cols[i].name))); mine.forEach(i => left.delete(i)); return mine.length ? `<section><h3>${t}</h3>${mine.map(field).join('')}</section>` : ''; }).join('');
  const d = open(e ? `עריכת אירוע ${e.id}` : 'אירוע חדש במאגר', `<form id="ef2" class="efm">${e ? '' : `<div class="g2"><div><label for="ev-s">שלב</label><select id="ev-s">${options(book.stages, first)}</select></div><div><label for="ev-i">מספר אירוע</label><input id="ev-i" required maxlength="20" autocomplete="off"></div></div>`}${html}
  <p class="err" id="ev-e" role="alert"></p><div class="act stick"><button class="go">שמירה בגיליון</button><button type="button" data-act="close">ביטול</button></div></form>`, true);
  if (!e) {
    const fill = () => { const st = $('#ev-s', d).value, es = pool().filter(x => x.stage === st), n = st.match(/^\d+/)[0], o = $$('[data-c]', d).find(x => s0.cols[x.dataset.c].name === 'סדר'); $('#ev-i', d).value = `${n}.${Math.max(0, ...es.map(x => +(x.id.match(/^\d+\.(\d+)$/)?.[1] || 0))) + 1}`; if (o) o.value = Math.max(0, ...es.map(x => x.order < 1e6 ? x.order : 0)) + 10; };
    $('#ev-s', d).onchange = fill; fill();
  }
  $$('[data-many]', d).forEach(b => { b.onclick = () => { const a = picks[b.dataset.many], i = a.indexOf(b.dataset.v); if (i < 0) a.push(b.dataset.v); else a.splice(i, 1); b.setAttribute('aria-pressed', i < 0); }; });
  $('#ef2', d).onsubmit = async ev => {
    ev.preventDefault();
    const o = {};
    $$('[data-c]', d).forEach(x => { const i = x.dataset.c, v = x.value.trim(); if (v !== clean(e ? e.row.v[i] : '')) o[s0.cols[i].name] = v; });
    Object.entries(picks).forEach(([i, a]) => { if (a.join() !== split(e ? e.row.v[i] : '').join()) o[s0.cols[i].name] = a.join(', '); });
    if (e) {
      close();
      if (Object.keys(o).length) save(e.sheet.update(e.row, o), `אירוע ${e.id} נשמר בגיליון`);
      const x = byId(e.id)?.run.row;
      if (o[C.name] && x && !calcName(x)) save(run().update(x, { [C.name]: o[C.name] }));
      return;
    }
    const id = $('#ev-i', d).value.trim(), stage = $('#ev-s', d).value;
    if (byId(id) || /[,\n/]/.test(id)) { $('#ev-e', d).textContent = byId(id) ? `כבר יש אירוע ${id}.` : 'מספר האירוע לא יכול לכלול פסיק או לוכסן.'; return; }
    close();
    if (!await save(sheetOf(stage).add({ [C.id]: id, ...o }), `אירוע ${id} נוסף למאגר`)) return;
    if (!run().rows.some(r => clean(run().val(r, C.id)) === id)) save(addRun(id, o[C.name] || '', { [C.status]: S.plan }));
    V.stage = stage; go('#/events/' + encodeURIComponent(id));
  };
}

/** תיקון ידני של מה שנרשם: שעה שגויה, סטטוס או בודק. */
function runForm(e) {
  const t = run(), r = e.run, opt = n => t.cols[t.idx(n)]?.options || [], time = (k, l) => t.idx(C[k]) < 0 ? '' : `<div><label for="rn-${k}">${l}</label><input id="rn-${k}" data-k="${k}" type="time" value="${isTime(r[k]) ? esc(r[k].padStart(5, '0')) : ''}"></div>`;
  const d = open(`תיקון המהלך של ${e.id}`, `<form id="rn"><p class="mute">לתיקון טעויות ברישום. מה שנרשם כאן נכתב בלשונית "${RUN}".</p>
  <label for="rn-s">סטטוס</label><select id="rn-s" data-k="status">${options(opt(C.status).length ? opt(C.status) : Object.values(S), r.status)}</select>
  <div class="g2">${time('at', 'ירד')}${time('due', 'להגשה עד')}${time('seen', 'התקבל')}${time('sent', 'הוגש')}</div>
  <div class="g2"><div><label for="rn-r">סבבי תיקון</label><input id="rn-r" data-k="rounds" type="number" min="0" max="99" value="${r.rounds || ''}"></div><div><label for="rn-b">תוצאה</label><select id="rn-b" data-k="branch">${options(opt(C.branch).length ? opt(C.branch) : [PASS, FAIL], r.branch, { empty: '' })}</select></div></div>
  <label for="rn-w">בודק</label><input id="rn-w" data-k="by" maxlength="60" value="${esc(r.by)}">
  <label for="rn-n">דגשים שנמסרו</label><textarea id="rn-n" data-k="notes" rows="3" maxlength="4000">${esc(r.notes)}</textarea>
  <div class="act"><button class="go">שמירה</button><button type="button" data-act="close">ביטול</button></div></form>`);
  $('#rn', d).onsubmit = ev => {
    ev.preventDefault();
    const cur = byId(e.id), o = {};
    $$('[data-k]', d).forEach(x => { const k = x.dataset.k, was = k === 'rounds' ? String(r.rounds || '') : String(r[k] ?? ''); if (x.value.trim() !== (x.type === 'time' ? was.padStart(was ? 5 : 0, '0') : was)) o[k] = x.value.trim(); });
    close();
    if (cur && Object.keys(o).length) setRun(cur, o, 'המהלך תוקן');
  };
}

async function setup(b) {
  b.disabled = true; b.textContent = 'מכין';
  try {
    // שרת מלפני ההורדה לזירות לא מחזיר את שם הלשונית
    if (!(await call('war.setup')).parts) throw Object.assign(new Error(), { code: 'version' });
    toast('הגיליון מוכן, ואפשר להוריד משימות'); book.known = false; await connect(); await refresh(true);
  }
  catch (e) { b.disabled = false; b.textContent = 'הכנת הגיליון'; if (e.code !== 'version') return toast(e.message, { bad: true }); open('צריך לעדכן את השרת', '<p>הקבצים War ו-Drill בפרויקט של Google Apps Script לא מעודכנים. עד שיעודכנו, מה שעבד קודם ממשיך לעבוד, ומה שחדש לא.</p><ol class="crit"><li>בפרויקט של Apps Script מחליפים את התוכן של הקובץ War.</li><li>מחליפים את התוכן של הקובץ Drill. אם הוא לא קיים, מוסיפים קובץ חדש בשם הזה.</li><li>פורסים: ניהול פריסות, עריכה, גרסה חדשה. הכתובת לא משתנה.</li><li>חוזרים לכאן ולוחצים שוב על "הכנת הגיליון".</li></ol><div class="act" style="margin-top:18px"><button class="go" data-act="close">הבנתי</button></div>'); }
}

// ---------- פעולות ----------
const on = f => b => { const e = byId(b.dataset.id); if (e && !e.run.row?.tmp) f(e, b); };
act({
  'e-view': b => { V.view = b.dataset.k; keep(); if (V.id && V.view !== 'pool') { V.id = ''; history.replaceState(null, '', '#/events'); } render(true); refresh(); },
  'e-stage': b => { Object.assign(V, { stage: b.dataset.k, q: '', arena: '', st: '', content: '' }); keep(); render(); },
  'e-clear': () => { Object.assign(V, { q: '', arena: '', st: '', content: '' }); keep(); render(); },
  'e-drop': on(dropForm), 'e-check': on(e => checkForm(e)), 'e-edit': on(editForm), 'e-run': on(runForm),
  'e-new': () => { if (run() && pool().length) editForm(null); }, 'e-free': () => { if (run()) freeForm(null); },
  'e-sent': on(e => setRun(e, { status: S.wait, sent: clock() }, `${e.id} סומן כהוגש`)),
  'e-off': on(e => { if (flowOn()) { cancelDrop(e); return setRun(e, { status: S.off }, `${e.id} בוטל, וגם ההודעות שירדו`, false); } setRun(e, { status: S.off }, `${e.id} בוטל`); }),
  'e-skip': on(e => setRun(e, { status: S.skip }, `${e.id} סומן שלא ירד`)),
  'e-back': on((e, b) => twice(b, () => setRun(e, { ...RESET, status: S.plan, at: '', text: '', due: '' }, `${e.id} חזר למאגר`), 'למחוק את מה שנרשם? לחיצה נוספת מאשרת')),
  'e-setup': setup, 'e-rescan': forgetBook
});
change({
  eq: x => { V.q = x.value.trim(); keep(); render(); },
  ef: x => { V[x.dataset.k] = x.value; keep(); x.blur(); render(); },
  'e-content': x => { const e = byId(x.dataset.id); x.blur(); if (e) save(e.sheet.update(e.row, { 'סטטוס תוכן': x.value }), x.value ? `תוכן האירוע: ${x.value}` : 'סטטוס התוכן נמחק'); }
});

// ---------- התראה על הגשה ----------
const news = fresh();
export const quiet = news.reset;
onChange(() => {
  if (!here()) return;
  connect();
  if (V.view === 'duty' || !run()) return;
  const wait = pool().filter(e => e.run.status === S.wait), hit = news(wait.filter(e => e.run.reply || e.run.files).map(e => [e.id, e.run.sent, e.run.rounds].join('|')));
  badge(wait.length);
  if (!hit.length) return;
  const e = byId(hit.at(-1).split('|')[0]);
  beep(); toast(`${e.id} הוגש לבדיקה: ${e.name}`);
});

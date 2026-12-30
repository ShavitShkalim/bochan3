// המשימות של חמ"ל: מה שירד אליו, אישור קבלה, הגשת תוצר ומה שחזר לתיקון.
// לחמ"ל הגדודי המשימות יורדות מהמנהלת, ולפלוגה מהחמ"ל הגדודי. כל אחד מגיש למי שהוריד לו.
import { session, get, loaded, status, write, onChange, LS, TASKS } from './api.js';
import { $, $$, esc, act, change, save, toast, empty, loading } from './ui.js';
import { S, GOT, live, mark, ago, due, tick, rich, rounds, clock, fileList, beep, badge, fresh } from './drop.js';
import { attach, attached, touched, upload, busy, clear } from './attach.js';
import { parts, merge, waiting, place, quietSplit } from './split.js';
import { render } from './app.js';

export const ROOM = 'bn';
/** פלוגה, לעומת החמ"ל הגדודי ותצוגת המנהלת עליו. */
const company = () => !!session.room && session.room !== ROOM;
const boss = (p = '') => p + (company() ? (p === 'ל' ? 'חמ"ל הגדודי' : 'החמ"ל הגדודי') : p === 'ל' ? 'מנהלת' : 'המנהלת');
const nameless = r => r.name || 'משימה ' + boss('מ');
const limit = () => get(TASKS)?.max || 5000;
const rows = () => get(TASKS)?.rows || [], byId = id => rows().find(r => r.id === id);
const draftKey = id => 'draft.' + id;
const editing = new Set();          // הגשות שכבר נשלחו ונפתחו לעדכון
const reply = r => `${r.reply ? `<p class="rich">${rich(r.reply)}</p>` : ''}${fileList(r.files)}`;

const meta = r => [r.at && `ירדה ב-<bdi>${esc(r.at)}</bdi>${ago(r.at) && ', ' + ago(r.at)}`, live(r.status) && r.due && `להגשה עד <bdi>${esc(r.due)}</bdi>${r.status === S.wait || !due(r.due) ? '' : ', ' + due(r.due)}`].filter(Boolean).map(x => `<span>${x}</span>`).join('');
const notes = r => { const [top, ...old] = rounds(r.notes); return top ? `<div class="fixbox"><b>${r.status === S.fix ? 'מה לתקן' : 'דגשים ' + boss('מ')}</b><p class="rich">${rich(top.text)}</p>${old.length ? `<details><summary>סבבים קודמים</summary>${old.map(x => `<p class="rich"><small>${esc(x.head)}</small>${rich(x.text)}</p>`).join('')}</details>` : ''}</div>` : ''; };

function card(r, look) {
  const id = esc(r.id), waiting = r.status === S.wait, form = !look && (!waiting || editing.has(r.id)), up = busy(r.id);
  return `<article class="job r-${r.status === S.fix ? 'fix' : waiting ? 'wait' : 'down'}" data-id="${id}"><header><h2>${esc(nameless(r))}</h2>${mark(r.status, r.status === S.down ? 'לביצוע' : '')}</header>
  <p class="meta">${meta(r)}</p>
  ${r.status === S.fix ? notes(r) : ''}
  <div class="rich">${rich(r.text) || '<span class="mute">הנוסח לא מולא. כדאי לשאול את ' + boss() + '.</span>'}</div>
  ${parts(r, look)}
  ${waiting ? `<div class="sent"><b>הוגש ב-<bdi>${esc(r.sent)}</bdi></b>${reply(r)}</div>` : ''}
  ${look || r.seen || waiting ? r.seen && !waiting ? `<p class="mute got">התקבלה ב-<bdi>${esc(r.seen)}</bdi></p>` : '' : `<button class="ack" data-act="ack" data-id="${id}">קיבלנו את המשימה</button>`}
  ${form ? `<form data-submit="hand" data-id="${id}"><label for="h-${id}">${waiting ? 'עדכון ההגשה' : r.status === S.fix ? 'חיתוך המצב המתוקן' : `חיתוך המצב ${boss('ל')}`}</label>${merge(r)}<textarea id="h-${id}" data-draft data-in="hdraft" data-id="${id}" rows="4" maxlength="${limit()}" placeholder="כותבים כאן את התוצר, או מדביקים קישור אליו"${up ? ' readonly' : ''}>${esc(r.status === S.down ? '' : r.reply)}</textarea>${attach(r)}<div class="act"><button class="go"${up ? ' disabled' : ''}>${up || (waiting ? 'שליחת העדכון' : 'הגשה ' + boss('ל'))}</button>${waiting && !up ? `<button type="button" data-act="hback" data-id="${id}">ביטול</button>` : ''}</div></form>` : waiting && !look ? `<button class="txt" data-act="hedit" data-id="${id}">עדכון ההגשה</button>` : ''}</article>`;
}

/** גוף המסך. look: כך המנהלת רואה את המסך של החמ"ל, בלי כפתורים. */
export function duty(look) {
  if (!loaded(TASKS)) {
    const e = status.errors[TASKS];
    return e === 'version' ? empty('המשימות עוד לא מחוברות לשרת', look ? 'צריך להוסיף את הקובץ Drill לפרויקט של Google Apps Script ולפרוס גרסה חדשה.' : 'המנהלת צריכה לעדכן את השרת. המפה עובדת כרגיל, בלשונית "מפה".') : e ? empty('המשימות לא נטענו', e) : status.state === 'error' ? empty('המשימות לא נטענו', status.msg) : loading;
  }
  // מה שחזר לתיקון קודם, אחריו לפי שעת ההגשה הנדרשת וסדר ההורדה
  const all = rows(), open = all.filter(r => r.status === S.down || r.status === S.fix).sort((a, b) => (b.status === S.fix) - (a.status === S.fix)), wait = all.filter(r => r.status === S.wait), done = all.filter(r => !live(r.status));
  return `${open.length ? `<div class="jobs">${open.map(r => card(r, look)).join('')}</div>` : empty('אין משימות פתוחות', look ? 'משימה שתרד מהמסך "אירועים" תופיע כאן.' : `משימה חדשה ${boss('מ')} תופיע כאן, עם צליל.`)}
  ${wait.length ? `<h2 class="dh2">ממתינות לבדיקת ${boss()} <small>${wait.length}</small></h2><div class="jobs">${wait.map(r => card(r, look)).join('')}</div>` : ''}
  ${done.length ? `<h2 class="dh2">הסתיימו <small>${done.length}</small></h2><ul class="dones">${[...done].reverse().map((r, i) => `<li><details${!i && r.plan ? ' open' : ''}><summary>${mark(r.status)}<span>${esc(nameless(r))}</span>${r.at ? `<small><bdi>${esc(r.at)}</bdi></small>` : ''}</summary>${r.plan ? `<div class="plan"><b>אור ירוק מהמנהלת</b><p class="rich">${rich(r.plan)}</p></div>` : ''}<div class="rich">${rich(r.text)}</div>${parts(r, look)}${r.reply || r.files?.length ? `<div class="sent"><b>מה הוגש</b>${reply(r)}</div>` : ''}${notes(r)}</details></li>`).join('')}</ul>` : ''}`;
}

const need = () => rows().reduce((n, r) => n + (r.status === S.fix || (r.status === S.down && !r.seen) ? 1 : 0) + waiting(r), 0);
export const dutyView = {
  want: () => ({ tables: [], war: session.room, tasks: true, alert: true }),
  html() { const n = rows().filter(r => r.status === S.down || r.status === S.fix).length; return `<div class="ph duty"><div><h1>משימות ${boss('מ')}</h1><p>${loaded(TASKS) ? n === 1 ? 'משימה אחת פתוחה' : n ? n + ' משימות פתוחות' : '' : ''}</p></div></div><div class="duty">${duty()}</div>`; },
  after() {
    // טקסט שנכתב ועוד לא הוגש נשמר בדפדפן, גם אחרי רענון של הדף
    $$('[data-in=hdraft]').forEach(x => { const d = LS.get(draftKey(x.dataset.id)); if (d) x.value = d; });
    tick();
  }
};

// ---------- פעולות ----------
const post = (r, action, body, set) => write(TASKS, action, { room: session.room, id: r.id, ...body }, d => { const x = d.rows.find(y => y.id === r.id); if (x) Object.assign(x, set); });
act({
  ack: b => { const r = byId(b.dataset.id); if (r) save(post(r, 'war.ack', {}, { seen: clock() }), boss() + ' רואה שהמשימה התקבלה'); },
  hand: async f => {
    const x = $('textarea', f), text = x.value.trim();
    let r = byId(f.dataset.id);
    if (!r || busy(r.id)) return;
    if (!text && !attached(r).length) { x.focus(); return toast('צריך לכתוב מה מגישים או לצרף קובץ', { bad: true }); }
    if (text.length > limit()) { x.focus(); return toast(`הטקסט ארוך ב-${text.length - limit()} תווים מהמותר. צריך לקצר או לצרף קובץ`, { bad: true }); }
    if (r.status === S.fix && text === r.reply && !touched(r)) return toast('ההגשה זהה לקודמת. צריך לתקן לפי הדגשים', { bad: true });
    // אם משהו נכשל, הטיוטה עדיין בדפדפן והטופס חוזר איתה ועם הקבצים
    LS.set(draftKey(r.id), text);
    x.blur();
    let files;
    try { files = await upload(r); } catch (e) { return toast(e.message, { bad: true }); }
    r = byId(r.id);
    if (!r || !live(r.status)) return toast('המשימה נסגרה בינתיים, וההגשה לא נשלחה', { bad: true });
    editing.delete(r.id);
    save(post(r, 'war.submit', { text, ...(files && { files: files.map(y => y.key) }) }, { status: S.wait, sent: clock(), reply: text, seen: r.seen || clock(), ...(files && { files }) }).then(() => { LS.set(draftKey(r.id), ''); clear(r.id); }), 'ההגשה נשלחה ' + boss('ל'));
  },
  hedit: b => { editing.add(b.dataset.id); render(); document.getElementById('h-' + b.dataset.id)?.focus(); },
  hback: b => { editing.delete(b.dataset.id); clear(b.dataset.id); LS.set(draftKey(b.dataset.id), ''); render(true); }
});
change({ hdraft: x => { LS.set(draftKey(x.dataset.id), x.value); } });

// ---------- התראות ----------
const news = fresh();
export const quiet = () => { news.reset(); clear(); editing.clear(); quietSplit(); };
onChange(() => {
  if (!session.room || !loaded(TASKS)) return;
  // המפתח כולל את שעת ההורדה ואת הסבב, כדי שהורדה חוזרת ותיקון שני יתריעו שוב
  const hit = news([...rows().filter(r => [S.down, S.fix, S.ok, GOT].includes(r.status)).map(r => [r.id, r.status, r.at, r.status === S.fix ? r.rounds : ''].join('|')),
    ...rows().flatMap(r => (r.parts || []).filter(p => live(r.status) && p.status === S.wait && !p.tmp).map(p => ['', p.room, p.id, p.v].join('|')))]);
  badge(need());
  if (!hit.length) return;
  const [id, s] = hit.at(-1).split('|'), r = byId(id);
  beep();
  if (!id) return toast(`${place(s)}: הוגש תוצר לבדיקה`);
  toast((s === S.fix ? 'חזרה לתיקון: ' : s === S.ok ? 'אור ירוק: ' : s === GOT ? 'התוצר התקבל: ' : 'משימה חדשה: ') + (r ? nameless(r) : ''));
});

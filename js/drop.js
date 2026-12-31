// משותף למנהלת ולחמ"לים: מצבי המשימה, שעונים, נוסח ההודעה והתראות.
import { LS } from './api.js';
import { $, $$, esc, icon, link, now, hm, span } from './ui.js';

/** הסטטוסים כמו ברשימה שבגיליון, לפי סדר החיים של משימה. */
export const S = { plan: 'מתוכנן', down: 'ירד', wait: 'ממתין לבדיקה', fix: 'חזר לתיקון', ok: 'אור ירוק', off: 'בוטל', skip: 'לא מתוכנן לרדת' };
/** רק במשימות של זירות: תוצר שהחמ"ל הגדודי קיבל, ומשימה פתוחה של אירוע שכבר נסגר. */
export const GOT = 'התקבל', SHUT = 'נסגר';
const KIND = { ...Object.fromEntries(Object.entries(S).map(([k, v]) => [v, k])), [GOT]: 'ok', [SHUT]: 'off' };
export const kind = s => KIND[s] || 'plan';
/** משימות שנמצאות עכשיו אצל מי שקיבל אותן, או שמחכות לבדיקה. */
export const live = s => s === S.down || s === S.wait || s === S.fix;
export const mark = (s, text) => `<span class="rs r-${kind(s)}">${esc(text || s)}</span>`;

// ---------- שעות ----------
// בגיליון נשמרת רק השעה, בלי תאריך. ההפרשים מחושבים כך שגם מעבר חצות יוצא נכון.
const DAY = 1440, min = t => { const m = String(t).match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : NaN; };
export const clock = (add = 0) => { const m = (min(hm(now())) + add + DAY) % DAY; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const since = t => { const m = (min(clock()) - min(t) + DAY) % DAY; return m > DAY - 60 ? 0 : m; };
const until = t => (min(t) - min(clock()) + DAY * 1.5) % DAY - DAY / 2;
export const isTime = t => !Number.isNaN(min(t));
/** שעה עם מונה שמתעדכן לבד, בלי לצייר את המסך מחדש. */
export const ago = t => isTime(t) ? `<span data-since="${esc(t)}"></span>` : '';
export const due = t => isTime(t) ? `<span class="dl" data-until="${esc(t)}"></span>` : '';
export function tick() {
  $$('[data-since]').forEach(x => { const m = since(x.dataset.since), t = m < 1 ? 'עכשיו' : 'לפני ' + span(m); if (x.textContent !== t) x.textContent = t; });
  $$('[data-until]').forEach(x => {
    const m = until(x.dataset.until), t = m > 0 ? 'נותרו ' + span(m) : m === 0 ? 'הזמן נגמר' : 'באיחור של ' + span(-m);
    if (x.textContent !== t) x.textContent = t;
    x.classList.toggle('late', m <= 0); x.classList.toggle('soon', m > 0 && m <= 3);
  });
}
setInterval(tick, 5000);

const TIMES = [0, 5, 10, 15, 20, 30, 45, 60];
/** בחירת זמן להגשה. מחזיר פונקציה שנותנת את השעה, או ריק. */
export function pickDue(box, start) {
  let m = start;
  const draw = () => { box.innerHTML = TIMES.map(x => `<button type="button" class="chip" data-m="${x}" aria-pressed="${x === m}">${x ? x + ' דק׳' : 'בלי הגבלה'}</button>`).join('') + (m ? `<span class="mute">עד <bdi>${clock(m)}</bdi></span>` : ''); };
  box.onclick = e => { const b = e.target.closest('[data-m]'); if (b) { m = +b.dataset.m; draw(); $(`[data-m="${m}"]`, box).focus(); } };
  draw();
  return () => { LS.set('drill.due', m ? String(m) : ''); return m ? clock(m) : ''; };
}
export const lastDue = () => TIMES.includes(+LS.get('drill.due')) ? +LS.get('drill.due') : 0;

// ---------- נוסח ----------
/** העמודות שאפשר לשלוח, והכותרת של כל אחת בתוך ההודעה. */
export const PARTS = [['פירוט', ''], ['משימה', 'משימה'], ['תוצר נדרש', 'תוצר נדרש'], ['זירות מעורבות', 'פיקודים מעורבים'], ['מיקום במפה', 'מיקום']];
const LABEL = new RegExp(`^(${PARTS.map(p => p[1]).filter(Boolean).join('|')}|זירות מעורבות|זירה|הערות|מהימנות):`, 'gm');
/** הפתיחה של כל הודעה בתרגיל. */
export const OPENING = /^\s*תרגיל, תרגיל, תרגיל\.?\s*/;
/** הנוסח שהחמ"ל הגדודי מקבל: הרקע, הידיעות אחת אחרי השנייה, ואז המשימה. לפי חוקי התרגיל, כל הודעה נפתחת ב"תרגיל" שלוש פעמים. */
export const compose = (v, on, items = []) => { const a = PARTS.map(([c, l]) => on.includes(c) && v(c) ? (l ? l + ': ' : '') + v(c) : ''); return ['תרגיל, תרגיל, תרגיל.', a[0], ...items.map(x => x.text), ...a.slice(1)].filter(Boolean).join('\n\n'); };
/** טקסט חופשי לתצוגה: שורות, כותרות מודגשות וקישורים. */
export const rich = s => String(s ?? '').split(/(https:\/\/[^\s<>"']+)/).map((x, i) => i % 2 ? `<a href="${link(x)}" target="_blank" rel="noopener" dir="ltr">${esc(x)}</a>` : esc(x).replace(LABEL, '<b>$1:</b>')).join('');

/** הדגשים נשמרים בתא אחד, סבב אחרי סבב. כאן הם חוזרים כרשימה, החדש ראשון. */
export const rounds = s => String(s || '').split(/\n(?=סבב \d+ )/).filter(x => x.trim()).map(x => { const m = x.match(/^(סבב \d+ \(\d{1,2}:\d{2}\)):\s*([\s\S]*)$/); return m ? { head: m[1], text: m[2] } : { head: '', text: x }; }).reverse();
export const addRound = (was, n, text) => (was ? was + '\n' : '') + `סבב ${n} (${clock()}): ${text}`;

// ---------- קבצים ----------
/** התא שבגיליון: בכל שורה שם וקישור. */
export const fileCell = s => String(s || '').trim().replace(/^'/, '').split('\n').map(x => x.match(/^(.*): (https:\/\/\S+)$/)).filter(Boolean).map(m => ({ name: m[1], url: m[2] }));
/** הקבצים שהוגשו. למנהלת עם קישור לדרייב, ולחמ"ל הגדודי רק השמות. */
export const fileList = a => a?.length ? `<ul class="fl">${a.map(f => `<li>${icon('doc')}${f.url ? `<a href="${link(f.url)}" target="_blank" rel="noopener"><bdi>${esc(f.name)}</bdi></a>` : `<bdi>${esc(f.name)}</bdi>`}</li>`).join('')}</ul>` : '';

// ---------- התראות ----------
let audio;
// הדפדפן מרשה צליל רק אחרי לחיצה ראשונה בדף
const wake = () => { try { audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume(); } catch { /* אין צליל */ } };
['pointerdown', 'keydown'].forEach(n => document.addEventListener(n, wake, { passive: true }));
export function beep() {
  if (audio?.state !== 'running') return;
  [[660, 0], [880, .18]].forEach(([f, at]) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.25, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .3);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .32);
  });
}
/** מספר בכותרת הלשונית, כדי שיראו אותו גם כשהאתר ברקע. */
export const badge = n => { const w = (n ? `(${n}) ` : '') + document.title.replace(/^\(\d+\) /, ''); if (document.title !== w) document.title = w; };
/** מחזיר רק את מה שעוד לא הופיע מאז הכניסה. בקריאה הראשונה אין חדשים. */
export function fresh() {
  let seen = null;
  const f = ids => { const was = seen; seen = new Set([...(was || []), ...ids]); return was ? ids.filter(x => !was.has(x)) : []; };
  f.reset = () => { seen = null; };
  return f;
}

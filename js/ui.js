// כלים משותפים: טקסט בטוח, זמן, חלונות, הודעות, סמלים.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const link = u => /^https:\/\//.test(u) ? esc(u) : '#';

const I = {
  home: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>', board: '<path d="M4 4h4.5v16H4zM9.8 4h4.5v10H9.8zM15.5 4H20v13h-4.5z"/>',
  time: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>', table: '<path d="M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14"/>',
  files: '<path d="M3.5 6h6l2 2.5h9V19h-17z"/>', plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>',
  menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>', search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>', out: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  trash: '<path d="M5 7h14M9.5 7V4h5v3M7 7l1 13h8l1-13"/>', link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  doc: '<path d="M6 3h8l4 4v14H6zM9 11h6M9 15h6"/>', slides: '<path d="M3.5 5h17v12h-17zM9 21h6M12 17v4"/>', undo: '<path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/>',
  clip: '<path d="m20 11.5-8.3 8.3a5 5 0 0 1-7-7l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.7-7.7"/>',
  sub: '<path d="M20 6.5 18.5 8 16 5.5M13 7H4M20 13.5 18.5 15 16 12.5M13 14h-2M6.5 12v8M2.5 16h8"/>',
  map: '<path d="m3.5 6.5 5.5-2 6 2.5 5.5-2v13l-5.5 2-6-2.5-5.5 2zM9 4.5v13M15 7v13"/>', layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5zM4 12.5l8 4.2 8-4.2M4 16.3l8 4.2 8-4.2"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l3 3M13.5 9.5l2 2"/>', copy: '<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>', full: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>', target: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>', minus: '<path d="M5 12h14"/>',
  live: '<path d="M12 12v.01M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>', alert: '<path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.01"/>', screen: '<path d="M3.5 5h17v11h-17zM8.5 20h7M12 16v4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>', people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 19.5c0-3.5 2.9-5.5 6.5-5.5s6.5 2 6.5 5.5M16 5a3.3 3.3 0 0 1 0 6.2M18 14.5c2.2.7 3.5 2.3 3.5 5"/>', pin: '<path d="M12 21c-4-4.5-6.5-7.7-6.5-11a6.5 6.5 0 0 1 13 0c0 3.3-2.5 6.5-6.5 11z"/><circle cx="12" cy="10" r="2.2"/>',
  // סוגי כוחות
  shield: '<path d="M12 3.5 5 6v6c0 4 3 7 7 8.5 4-1.5 7-4.5 7-8.5V6z"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>', rocket: '<path d="M12 3c3 2.5 4 6 4 9.5V16H8v-3.5C8 9 9 5.5 12 3zM8 12l-3 4v2l3-1M16 12l3 4v2l-3-1M12 16v5"/>',
  wrench: '<path d="M20 7.5a5 5 0 0 1-6.7 5L7 19a2.1 2.1 0 0 1-3-3l6.5-6.3a5 5 0 0 1 6.2-6.2L13.5 6.7l.5 3 3 .5z"/>', cross: '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z"/>', truck: '<path d="M2.5 6h11v10h-11zM13.5 9.5h4.3l3.2 3.3V16h-7.5"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>', radio: '<path d="M12 21V10M8.8 13a4.5 4.5 0 1 1 6.4 0M6 15.8a8.5 8.5 0 1 1 12 0"/>', dots: '<path d="M6 12v.01M12 12v.01M18 12v.01"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.8M12 16.6v.01"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  drop: '<path d="M12 3v11M7.5 9.5 12 14l4.5-4.5M4 15v5h16v-5"/>', up: '<path d="m7 14 5-5 5 5"/>', down: '<path d="m7 10 5 5 5-5"/>', sync: '<path d="M19 8a8 8 0 0 0-14-1M5 3v4h4M5 16a8 8 0 0 0 14 1M19 21v-4h-4"/>'
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n] || ''}</svg>`;

// ---------- זמן, תמיד לפי שעון ישראל ----------
const fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });
export const now = () => fmt.format(new Date());                         // 2027-01-07 21:30
export const today = () => now().slice(0, 10);
export const ms = s => Date.parse(s.slice(0, 10) + 'T' + (s.slice(11, 16) || '00:00') + ':00Z');
export const iso = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
export const hm = s => s.slice(11, 16);
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const dayName = s => DAYS[new Date(ms(s)).getUTCDay()];
export const dm = s => /^\d{4}-\d{2}-\d{2}/.test(s) ? +s.slice(8, 10) + '.' + +s.slice(5, 7) : s;
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
export function dueText(s) {
  if (!isDate(s)) return s;
  const d = Math.round((ms(s) - ms(today())) / 864e5);
  return d === 0 ? 'היום' : d === 1 ? 'מחר' : d === -1 ? 'אתמול' : d < 0 ? `באיחור ${-d} ימים` : d < 7 ? 'יום ' + dayName(s) : dm(s);
}
export function span(min) {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? (h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : h + ' שעות') + (m ? ` ו-${m} דק׳` : '') : m + ' דק׳';
}
export function ago(s) {
  const m = Math.max(0, (ms(now()) - ms(s)) / 6e4);
  return m < 1 ? 'עכשיו' : m < 60 ? `לפני ${Math.round(m)} דק׳` : s.slice(0, 10) === today() ? hm(s) : dm(s) + (hm(s) ? ' ' + hm(s) : '');
}

// ---------- פעולות על לחיצה ושינוי ----------
const acts = {}, changes = {};
export const act = o => Object.assign(acts, o);
export const change = o => Object.assign(changes, o);
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && acts[el.dataset.act]) acts[el.dataset.act](el, e); });
document.addEventListener('change', e => { const el = e.target.closest('[data-ch]'); if (el && changes[el.dataset.ch]) changes[el.dataset.ch](el, e); });
document.addEventListener('input', e => { const el = e.target.closest('[data-in]'); if (el && changes[el.dataset.in]) changes[el.dataset.in](el, e); });
document.addEventListener('submit', e => { e.preventDefault(); const el = e.target; if (acts[el.dataset.submit]) acts[el.dataset.submit](el, e); });

// ---------- הודעה קצרה ----------
let tt;
export function toast(msg, o) {
  o = o || {};
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${o.undo ? '<button>ביטול הפעולה</button>' : ''}`;
  t.className = 'on' + (o.bad ? ' bad' : '');
  if (o.undo) $('button', t).onclick = () => { t.className = ''; o.undo(); };
  clearTimeout(tt); tt = setTimeout(() => { t.className = ''; }, o.bad || o.undo ? 8000 : 3000);
}
/** פעולה חדשה מסלקת את ההודעה הקודמת, כדי ש"ביטול הפעולה" לא יבטל את הפעולה הלא נכונה. */
toast.clear = () => { $('#toast').className = ''; };
/** מריץ שמירה ומראה הודעה אם נכשלה. */
export const save = (p, msg, o) => p.then(r => { if (msg) toast(msg, o); return r; }, e => { toast(e.message, { bad: true }); });

// ---------- חלון ----------
export function open(title, body, wide) {
  const d = $('#dlg');
  d.className = wide ? 'wide' : '';
  d.innerHTML = `<div class="dh"><h2 id="dlg-h">${esc(title)}</h2><button class="ic" data-act="close" aria-label="סגירה">${icon('x')}</button></div>${body}`;
  if (!d.open) d.showModal();
  return d;
}
export const close = () => $('#dlg').open && $('#dlg').close();
act({ close });
$('#dlg').addEventListener('mousedown', e => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); } });

/** אישור לפני מחיקה, בתוך הכפתור עצמו: לחיצה ראשונה שואלת, שנייה מבצעת. */
export function twice(btn, fn, ask = 'למחוק? לחיצה נוספת מאשרת') {
  if (btn.dataset.sure) return fn();
  const was = btn.innerHTML;
  btn.dataset.sure = 1; btn.textContent = ask; btn.classList.add('danger');
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; btn.innerHTML = was; btn.classList.remove('danger'); } }, 4000);
}

export const NEW = '\u0001new';
/** תפריט בחירה עם אפשרות "הוספה…". */
export const options = (list, cur, o = {}) => (o.empty != null ? `<option value="">${esc(o.empty)}</option>` : '')
  + [...new Set([...list, ...(cur && !list.includes(cur) ? [cur] : [])])].map(x => `<option${x === cur ? ' selected' : ''} value="${esc(x)}">${esc(x)}</option>`).join('')
  + (o.add ? `<option value="${NEW}">הוספה…</option>` : '');

const HUES = ['#2f6b4f', '#b8480a', '#2b5d86', '#7a4a8c', '#8a6a12', '#a03050', '#28717a', '#5b5f9e'];
export const hue = s => { let h = 8; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return HUES[(h >>> 13) % HUES.length]; };
export const face = n => n ? `<span class="face" style="background:${hue(n)}" title="${esc(n)}">${esc([...n][0])}</span>` : '<span class="face none" title="ללא אחראי">?</span>';
/** כמה אחראים יחד: עד שלושה עיגולים, והשאר במספר. */
export const faces = a => a.length < 2 ? face(a[0]) : `<span class="faces" title="${esc(a.join(', '))}">${a.slice(0, a.length > 3 ? 2 : 3).map(face).join('')}${a.length > 3 ? `<span class="face rest">+${a.length - 2}</span>` : ''}</span>`;
export const empty = (t, p = '') => `<div class="empty"><b>${esc(t)}</b>${p ? `<p>${esc(p)}</p>` : ''}</div>`;
export const loading = '<div class="empty"><span class="spin"></span><p>טוען מהגיליון</p></div>';

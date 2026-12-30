// לו"ז: המופעים מיומן Google "בוחן 3 אלון 6". סימוני ביצוע נשמרים בלשונית "ביצוע לו"ז".
import { table, get, loaded, write, status } from './api.js';
import { $, $$, esc, icon, act, change, save, open, close, twice, options, empty, loading, now, ms, iso, hm, dm, dayName, span } from './ui.js';
import { session } from './api.js';
import { render } from './app.js';

export const LANES = ['גדודי', 'פלוגה א', 'פלוגה ב', 'פלוגה ג', 'פלוגה ד', 'פלוגה ה'];
// מופע ששמו מתחיל ב"פיקוד X" או "פיקוד X (פלוגה א׳)" מקבל שורה משלו, וגם השם הקודם, "זירת X". השמות נקראים מהיומן ולא רשומים כאן.
const ZONE = /^\s*((?:פיקוד|זירת)\s+[^\s:()\-–]+(?:\s*\(פלוגה\s+[א-ה]['׳]?\))?)\s*[:\-–]?\s*/, COMPANY = /פלוגה\s+([א-ה])(?![א-ת])['׳]?\s*[:\-–]?\s*/;
let lanes = LANES;
/** השם לתצוגה. עד שהיומן יעודכן, "זירת X" מוצג כפיקוד. */
const shownLane = s => s.replace(/^זירת\s+/, 'פיקוד ');
const MARKS = ['בביצוע', 'הושלם', 'נדחה', 'בוטל'], MTAB = 'ביצוע לו"ז';
export const marksWant = ['data', MTAB];
const V = { mode: innerWidth < 700 ? 'list' : 'axis', lane: '', zoom: 'fit' };
let placed = false;

const KINDS = [[/שינה|שנת/, 'sleep'], [/קרב מגע/, 'krav'], [/האקתון/, 'hack'], [/אלון במלחמה|מתפרצות|סימולצי/, 'war'], [/דיבייט|מנהיגות/, 'war'], [/תדרוך|הקפצה|סיכום|עיבוד|דפי זהב/, 'talk'], [/ניווט/, 'nav']];
export const KIND_NAME = { war: 'אלון במלחמה', krav: 'קרב מגע', hack: 'האקתון', talk: 'תדרוך ועיבוד', nav: 'ניווט', sleep: 'שינה', misc: 'התארגנות וארוחות' };
export function events() {
  const m = table(...marksWant), marks = new Map(m ? m.rows.map(r => [m.val(r, 'מזהה מופע'), m.val(r, 'סטטוס')]) : []);
  const raw = get('events') || [];
  lanes = [...LANES, ...new Set([...raw].sort((a, b) => ms(a.start) - ms(b.start)).map(e => e.title.match(ZONE)?.[1]).filter(Boolean).map(shownLane))];
  return raw.map(e => {
    const zone = e.title.match(ZONE), hit = zone || e.title.match(COMPANY), lane = hit ? lanes.indexOf(zone ? shownLane(zone[1]) : 'פלוגה ' + hit[1]) : 0;
    const name = (hit ? e.title.replace(hit[0], ' ').trim() : e.title) || e.title;
    const from = ms(e.start), to = Math.max(from, ms(e.end));
    return { ...e, name, lane, laneName: lanes[lane], pre: zone ? zone[0] : '', from, to, min: (to - from) / 6e4, kind: (KINDS.find(k => k[0].test(name)) || [0, 'misc'])[1], mark: marks.get(e.id) || '' };
  }).sort((a, b) => a.from - b.from || a.lane - b.lane);
}
/** תחילת הבוחן: מופע ההקפצה, ואם אין כזה המופע הראשון. */
export const startOf = es => es.find(e => /הקפצה/.test(e.name)) || es[0];
const range = e => `<bdi>${hm(e.start)}${e.min ? '-' + hm(e.end) : ''}</bdi>`;

/** ציר זמן לפי פיקוד או פלוגה. fit: כל הבוחן ברוחב המסך. */
export function gantt(es, { fit, dark } = {}) {
  if (!es.length) return '';
  const H = 36e5, a = Math.floor(es[0].from / H) * H, b = Math.ceil(Math.max(...es.map(e => e.to)) / H) * H, len = b - a, hours = len / H;
  const pct = t => (t - a) / len * 100, step = fit ? (hours > 30 ? 6 : 3) : 1, n = ms(now());
  const ticks = [];
  for (let t = a; t <= b; t += H) { const h = new Date(t).getUTCHours(); if (h % step === 0 && t < b) ticks.push(`<i style="inset-inline-start:${pct(t)}%"${h ? '' : ' class="mid"'}>${h ? String(h).padStart(2, '0') + ':00' : `<b>יום ${dayName(iso(t))}</b>`}</i>`); }
  const rowsHtml = lanes.map((name, l) => {
    const rows = [];
    es.filter(e => e.lane === l).forEach(e => { let r = rows.findIndex(x => x <= e.from); if (r < 0) r = rows.push(0) - 1; rows[r] = Math.max(e.to, e.from + (fit ? 0 : 12e5)); e.y = r; });
    if (!rows.length) return '';
    return `<div class="lane"><span class="ln">${name}</span><div class="lr" style="--n:${rows.length}">${es.filter(e => e.lane === l).map(e => `<button class="ev k-${e.kind}${e.mark ? ' m' + MARKS.indexOf(e.mark) : ''}${n >= e.from && n < e.to ? ' live' : ''}${fit && (e.to - e.from) / len < .046 ? ' sm' : ''}" data-act="event" data-id="${esc(e.id)}" style="inset-inline-start:${pct(e.from)}%;width:${Math.max((e.to - e.from) / len * 100, .35)}%;--y:${e.y}" title="${esc(e.name)}, ${hm(e.start)}-${hm(e.end)}"><span>${esc(e.name)}</span>${fit ? '' : `<small>${range(e)}</small>`}</button>`).join('')}</div></div>`;
  }).join('');
  return `<div class="gscroll" data-keep="g${fit ? 'f' : 'z'}" tabindex="0" role="region" aria-label="ציר הזמן לפי פיקוד או פלוגה"><div class="gantt${fit ? ' fit' : ''}${dark ? ' dark' : ''}" style="--h:${hours}"><div class="ax">${ticks.join('')}</div>${rowsHtml}${n >= a && n <= b ? `<div class="nl"><i style="inset-inline-start:${pct(n)}%"><b>עכשיו</b></i></div>` : ''}</div></div>`;
}

/** גולל את הציר אל השעה הנוכחית, ולפני הבוחן אל תחילתו. */
export function focusAxis() {
  const g = $('.gscroll'), x = startOf(events()), t = g && ($('.nl i', g) || $$('.ev', g).find(e => e.dataset.id === x?.id));
  if (t) g.scrollLeft += t.getBoundingClientRect().left - g.getBoundingClientRect().left - g.clientWidth * .6;
}

export const schedule = {
  want: () => ({ tables: [marksWant], events: true }),
  html() {
    const headHtml = p => `<div class="ph"><div><h1>לו"ז</h1><p>${p}</p></div><div class="act"><button class="go" data-act="event-new">${icon('plus')}מופע חדש</button></div></div>`;
    if (!loaded('events')) return headHtml('') + (status.errors.events ? empty('היומן לא נטען', status.errors.events) : loading);
    const all = events(), es = all.filter(e => !V.lane || e.lane === 0 || e.laneName === V.lane), n = ms(now());
    if (!all.length) return headHtml('') + empty('היומן ריק', 'מופע שתוסיפו כאן ייכנס ליומן Google.');
    const days = [...new Set(es.map(e => e.start.slice(0, 10)))];
    return headHtml(`השעות נקראות מהיומן "בוחן 3 אלון 6", ושינוי כאן נכתב אליו`) + `
    <div class="tools"><div class="seg" role="group" aria-label="תצוגה">${[['axis', 'ציר זמן'], ['list', 'רשימה']].map(([k, t]) => `<button data-act="smode" data-k="${k}" aria-pressed="${V.mode === k}">${t}</button>`).join('')}</div>
    ${V.mode === 'axis' ? `<div class="seg" role="group" aria-label="קנה מידה">${[['fit', 'כל הבוחן'], ['hour', 'לפי שעות']].map(([k, t]) => `<button data-act="szoom" data-k="${k}" aria-pressed="${V.zoom === k}">${t}</button>`).join('')}</div>` : ''}
    <select id="sl" data-ch="slane" aria-label="פיקוד או פלוגה" class="${V.lane ? 'on' : ''}">${options(lanes.filter((l, i) => i && all.some(e => e.lane === i)), V.lane, { empty: all.some(e => e.pre) ? 'כל הפיקודים' : 'כל הפלוגות' })}</select></div>
    ${V.mode === 'axis' ? gantt(es, { fit: V.zoom === 'fit' }) + `<div class="legend">${[...new Set(es.map(e => e.kind))].map(k => `<span><i class="k-${k}"></i>${KIND_NAME[k]}</span>`).join('')}</div>` : ''}
    <div class="days">${V.mode === 'list' ? days.map(d => `<section class="day"><h2>יום ${dayName(d)} <span>${dm(d)}</span></h2><ol>${es.filter(e => e.start.startsWith(d)).map(e => `<li class="${n >= e.to ? 'past' : n >= e.from ? 'live' : ''}"><button data-act="event" data-id="${esc(e.id)}"><i class="bar k-${e.kind}"></i><span class="hr">${range(e)}</span><span class="nm">${esc(e.name)}${e.lane ? `<em>${esc(e.laneName)}</em>` : ''}</span><span class="ln2">${e.mark ? `<b class="mk m${MARKS.indexOf(e.mark)}">${e.mark}</b>` : e.min ? span(e.min) : ''}</span></button></li>`).join('')}</ol></section>`).join('') : ''}</div>`;
  },
  after(first) { if (first) placed = false; if (!placed && loaded('events')) { placed = true; focusAxis(); } }
};

const mark = (e, s) => save(table(...marksWant).upsert('מזהה מופע', { 'מזהה מופע': e.id, 'מופע': e.title, 'סטטוס': s, 'עדכן': session.who, 'זמן עדכון': now() }), s ? `${e.name}: ${s}` : 'הסימון הוסר');
const saveEvent = (e, set, msg, o) => {
  const body = e ? { id: e.id, was: { title: e.title, start: e.start, end: e.end }, set } : { set };
  return save(write('events', 'event.save', body, d => { const x = e && d.find(y => y.id === e.id); if (x) Object.assign(x, set); else if (!e) d.push({ id: '', desc: '', place: '', ...set }); }), msg, o);
};
const TIMEDAY = (d, t) => d + ' ' + t;

function form(e) {
  const es = events(), base = e || { title: '', name: '', lane: Math.max(0, lanes.indexOf(V.lane)), start: (startOf(es)?.start || now()).slice(0, 10) + ' 12:00', end: (startOf(es)?.start || now()).slice(0, 10) + ' 13:00', desc: '', place: '' };
  const d = open(e ? e.name : 'מופע חדש', `<form id="ef">
    ${e ? `<fieldset><legend>סימון ביצוע</legend><div class="chips">${MARKS.map(m => `<button type="button" class="chip" data-m="${m}" aria-pressed="${e.mark === m}">${m}</button>`).join('')}</div></fieldset>` : ''}
    <label for="e-name">שם המופע</label><input id="e-name" maxlength="180" required value="${esc(base.name)}">
    <label for="e-lane">למי</label><select id="e-lane">${options(lanes, lanes[base.lane])}</select>
    <div class="g2 w"><div><label for="e-d1">התחלה</label><div class="dt"><input id="e-d1" type="date" required value="${base.start.slice(0, 10)}"><input id="e-t1" type="time" required aria-label="שעת התחלה" value="${hm(base.start)}"></div></div>
    <div><label for="e-d2">סיום</label><div class="dt"><input id="e-d2" type="date" required value="${base.end.slice(0, 10)}"><input id="e-t2" type="time" required aria-label="שעת סיום" value="${hm(base.end)}"></div></div></div>
    <div class="chips" aria-label="הזזה מהירה">${[-15, 15, 30, 60].map(m => `<button type="button" class="chip" data-mv="${m}">${m < 0 ? 'הקדמה ב-15 דק׳' : 'דחייה ב-' + (m === 60 ? 'שעה' : m + ' דק׳')}</button>`).join('')}</div>
    <label for="e-place">מיקום</label><input id="e-place" maxlength="200" value="${esc(base.place)}">
    <label for="e-desc">הערות</label><textarea id="e-desc" rows="3" maxlength="4000">${esc(base.desc)}</textarea>
    <p class="err" id="e-err" role="alert"></p>
    <div class="act"><button class="go">${e ? 'שמירה ביומן' : 'הוספה ליומן'}</button><button type="button" data-act="close">ביטול</button>${e ? `<button type="button" class="txt end" id="e-del">${icon('trash')}מחיקה</button>` : ''}</div></form>`);
  const val = i => TIMEDAY($('#e-d' + i).value, $('#e-t' + i).value), put = (i, s) => { $('#e-d' + i).value = s.slice(0, 10); $('#e-t' + i).value = hm(s); };
  let len = ms(base.end) - ms(base.start);
  $$('#e-d1,#e-t1', d).forEach(x => { x.onchange = () => { if ($('#e-d1').value && $('#e-t1').value) put(2, iso(ms(val(1)) + len)); }; });
  $$('#e-d2,#e-t2', d).forEach(x => { x.onchange = () => { len = ms(val(2)) - ms(val(1)) || len; }; });
  $$('[data-mv]', d).forEach(b => { b.onclick = () => { put(1, iso(ms(val(1)) + b.dataset.mv * 6e4)); put(2, iso(ms(val(2)) + b.dataset.mv * 6e4)); }; });
  $$('[data-m]', d).forEach(b => { b.onclick = () => { close(); mark(e, e.mark === b.dataset.m ? '' : b.dataset.m); }; });
  $('#ef', d).onsubmit = ev => {
    ev.preventDefault();
    const name = $('#e-name').value.trim(), lane = lanes.indexOf($('#e-lane').value);
    const set = { title: e && name === e.name && lane === e.lane ? e.title : (lane >= LANES.length ? e && lane === e.lane ? e.pre : lanes[lane] + ': ' : lane > 0 ? LANES[lane] + '׳: ' : '') + name, start: val(1), end: val(2), desc: $('#e-desc').value.trim(), place: $('#e-place').value.trim() };
    if (!name) return;
    if (!(ms(set.end) > ms(set.start))) { $('#e-err').textContent = 'שעת הסיום צריכה להיות אחרי שעת ההתחלה.'; return; }
    close();
    if (e && ['title', 'start', 'end', 'desc', 'place'].every(k => set[k] === e[k])) return;
    saveEvent(e, set, e ? 'היומן עודכן' : 'המופע נוסף ליומן', e && { undo: () => { const c = events().find(x => x.id === e.id); if (c) saveEvent(c, { title: e.title, start: e.start, end: e.end, desc: e.desc, place: e.place }, 'השינוי בוטל'); } });
  };
  if (e) $('#e-del', d).onclick = ev => twice(ev.currentTarget, () => {
    close();
    save(write('events', 'event.delete', { id: e.id, was: { title: e.title, start: e.start, end: e.end } }, x => { const i = x.findIndex(y => y.id === e.id); if (i >= 0) x.splice(i, 1); }), 'המופע נמחק מהיומן', { undo: () => saveEvent(null, { title: e.title, start: e.start, end: e.end, desc: e.desc, place: e.place }, 'המופע הוחזר') });
  });
}
act({
  event: el => { const e = events().find(x => x.id === el.dataset.id); if (e && e.id) form(e); },
  'event-new': () => form(null),
  smode: el => { V.mode = el.dataset.k; render(); },
  szoom: el => { V.zoom = el.dataset.k; render(); schedule.after(true); }
});
change({ slane: el => { V.lane = el.value; el.blur(); render(); } });

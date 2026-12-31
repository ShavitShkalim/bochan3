// מבט על: איפה עומדים, מה דורש טיפול, ומה קורה עכשיו.
import { table, get, loaded, session, status } from './api.js';
import { $, esc, act, change, save, open, close, twice, options, empty, loading, face, now, ms, hm, dm, dayName, dueText, isDate, today, span, ago, icon } from './ui.js';
import { tasks, list, late, STATUS, team, wants } from './board.js';
import { events, gantt, startOf, marksWant, focusAxis, LANES, KIND_NAME } from './schedule.js';

const DEC = ['data', 'החלטות'], LOG = ['data', 'יומן אירועים'], HIST = ['data', 'יומן שינויים'];
const DST = ['פתוחה', 'בבירור', 'הוחלט'], LST = ['פתוח', 'בטיפול', 'נסגר'], TYPES = ['לו"ז', 'תרחיש', 'לוגיסטיקה', 'רפואי', 'בטיחות', 'אחר'];
let allDec = false, allLog = false, placed = false;

function hero(es) {
  if (!loaded('events')) return `<section class="hero"><div class="in"><h1>בוחן 3</h1><p>${status.errors.events ? esc('היומן לא נטען: ' + status.errors.events) : 'טוען את הלו"ז'}</p></div></section>`;
  if (!es.length) return '<section class="hero"><div class="in"><h1>בוחן 3</h1><p>אין עדיין מופעים ביומן.</p></div></section>';
  const n = ms(now()), x = startOf(es), end = Math.max(...es.map(e => e.to)), live = es.filter(e => n >= e.from && n < e.to), next = es.filter(e => e.from > n), at = next[0]?.from;
  const until = (x.from - n) / 6e4;
  let title, sub;
  if (n >= end) { title = 'הבוחן הסתיים'; sub = `המופע האחרון היה ביום ${dayName(es.at(-1).start)}, ${dm(es.at(-1).start)}`; }
  else if (live.length || n >= x.from) { title = live.length ? [...new Set(live.filter(e => e.kind !== 'misc' || live.length === 1).map(e => e.name))].slice(0, 2).join(' · ') || live[0].name : 'בין מופעים'; sub = next.length ? `הבא בתור: ${next.filter(e => e.from === at).map(e => e.name + (e.lane ? ` (${e.laneName})` : '')).join(', ')}, ב-${hm(next[0].start)}, בעוד ${span((at - n) / 6e4)}` : ''; }
  else { const d = Math.round((ms(x.start.slice(0, 10)) - ms(today())) / 864e5); title = d > 1 ? `עוד ${d} ימים לבוחן` : until > 1440 || d === 1 ? 'הבוחן מתחיל מחר' : `הבוחן מתחיל בעוד ${span(until)}`; sub = `${x.name}, יום ${dayName(x.start)} ${dm(x.start)} בשעה ${hm(x.start)}`; }
  return `<section class="hero"><div class="in"><div class="ht"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><a class="btn" href="#/schedule">ללו"ז המלא</a></div>${gantt(es, { fit: true, dark: true })}
  <div class="legend">${[...new Set(es.map(e => e.kind))].map(k => `<span><i class="k-${k}"></i>${KIND_NAME[k]}</span>`).join('')}</div></div></section>`;
}

function taskPanel() {
  if (!loaded(wants[0].join('|'))) return `<section class="pn"><h2>משימות</h2>${status.errors[wants[0].join('|')] ? empty('הקנבן לא נטען', status.errors[wants[0].join('|')]) : loading}</section>`;
  // ההתקדמות נספרת לפי משימות ראשיות. תתי-משימות נכנסות לאיחורים, לקרובות ולעומס של מי שאחראי עליהן
  const all = tasks(), ts = all.filter(t => !t.parent), n = ts.length, by = STATUS.map(s => ts.filter(t => t.status === s).length), openT = all.filter(t => t.status !== 'בוצע');
  const lateT = openT.filter(late), free = openT.filter(t => !t.owners.length && !t.parent), soon = openT.filter(t => t.owners.length && isDate(t.due) && !late(t)).sort((a, b) => a.due < b.due ? -1 : 1).slice(0, 4);
  const load = [...new Set([...list('owner'), ...openT.flatMap(t => t.owners)])].map(o => [o, openT.filter(t => t.owners.includes(o)).length]), max = Math.max(1, ...load.map(l => l[1]));
  const row = t => `<li><button class="ttl" data-act="task" data-id="${esc(t.id)}">${esc(t.title)}${t.parent ? `<small>תת-משימה של ${esc(t.parent.title)}</small>` : ''}</button>${t.due ? `<span class="due${late(t) ? ' late' : ''}">${esc(dueText(t.due))}</span>` : ''}${team(t)}</li>`;
  return `<section class="pn"><div class="hd"><h2>משימות</h2><a href="#/tasks">ללוח</a></div>
  ${n ? `<p class="big"><b>${by[3]}</b> מתוך ${n} הושלמו</p><div class="sbar" role="img" aria-label="${STATUS.map((s, i) => `${s}: ${by[i]}`).join(', ')}">${[3, 1, 2, 0].map(i => by[i] ? `<i class="p${i}" style="flex:${by[i]}"></i>` : '').join('')}</div>
  <div class="legend">${[3, 1, 2, 0].map(i => `<span><i class="p${i}"></i>${STATUS[i]} ${by[i]}</span>`).join('')}</div>` : empty('עדיין אין משימות')}
  ${lateT.length ? `<h3>באיחור</h3><ul class="tl">${lateT.map(row).join('')}</ul>` : ''}
  ${free.length ? `<h3>מחכות לאחראי (${free.length})</h3><ul class="tl">${free.slice(0, 6).map(row).join('')}</ul>${free.length > 6 ? `<a href="#/tasks">עוד ${free.length - 6}</a>` : ''}` : ''}
  ${soon.length ? `<h3>הקרובות</h3><ul class="tl">${soon.map(row).join('')}</ul>` : ''}
  ${load.some(l => l[1]) ? `<h3>משימות פתוחות לאדם</h3><ul class="load">${load.map(([o, c]) => `<li><span>${esc(o)}</span><i><b style="width:${c / max * 100}%"></b></i><em>${c}</em></li>`).join('')}</ul>` : ''}</section>`;
}

function decPanel() {
  const t = table(...DEC);
  if (!t) return `<section class="pn"><h2>החלטות</h2>${status.errors[DEC.join('|')] ? empty('ההחלטות לא נטענו', status.errors[DEC.join('|')]) : loading}</section>`;
  const v = (r, n) => t.val(r, n), done = r => v(r, 'סטטוס') === 'הוחלט', openR = t.rows.filter(r => !done(r)).sort((a, b) => (v(a, 'תג"ב') || '9') < (v(b, 'תג"ב') || '9') ? -1 : 1);
  const show = allDec ? [...openR, ...t.rows.filter(done)] : openR.slice(0, 6);
  return `<section class="pn"><div class="hd"><h2>החלטות פתוחות</h2><button class="txt" data-act="dec-new">${icon('plus')}החלטה</button></div>
  <p class="big"><b>${openR.length}</b> מתוך ${t.rows.length} עוד לא הוכרעו</p>
  <ul class="tl dec">${show.map(r => { const s = v(r, 'סטטוס'), d = v(r, 'תג"ב'); return `<li class="${done(r) ? 'done' : ''}"><button class="ttl" data-act="dec" data-n="${esc(v(r, 'מס׳'))}">${esc(v(r, 'החלטה'))}<small>${esc(v(r, 'מי מחליט'))}</small></button>${d && !done(r) ? `<span class="due${isDate(d) && d < today() ? ' late' : ''}">${esc(dueText(d))}</span>` : ''}<select data-ch="dec-st" data-n="${esc(v(r, 'מס׳'))}" class="st st${DST.indexOf(s)}" aria-label="סטטוס ההחלטה">${options(DST, s || DST[0])}</select></li>`; }).join('')}</ul>
  ${t.rows.length > 6 ? `<button class="txt" data-act="dec-all">${allDec ? 'רק הדחופות' : `כל ההחלטות (${t.rows.length})`}</button>` : ''}</section>`;
}

function logPanel() {
  const t = table(...LOG);
  if (!t) return '';
  const v = (r, n) => t.val(r, n), rows = [...t.rows].reverse().sort((a, b) => (v(a, 'סטטוס') === 'נסגר') - (v(b, 'סטטוס') === 'נסגר')), openN = rows.filter(r => v(r, 'סטטוס') !== 'נסגר').length;
  return `<section class="pn"><div class="hd"><h2>יומן אירועים</h2><span class="mute">${rows.length ? `${openN} פתוחים` : ''}</span></div>
  <form class="lf" data-submit="log-add"><input id="lg-t" data-draft maxlength="1000" placeholder="מה קרה? למשל: פלוגה ב מאחרת ב-15 דק׳" aria-label="מה קרה" autocomplete="off"><select id="lg-p" data-draft aria-label="פלוגה">${options(LANES, LANES[0])}</select><select id="lg-k" data-draft aria-label="סוג">${options(TYPES, TYPES[0])}</select><button class="go">דיווח</button></form>
  ${rows.length ? `<ul class="tl">${rows.slice(0, allLog ? 100 : 5).map(r => `<li class="${v(r, 'סטטוס') === 'נסגר' ? 'done' : ''}"><button class="ttl" data-act="log" data-i="${t.rows.indexOf(r)}">${esc(v(r, 'מה קרה'))}<small>${esc([ago(v(r, 'זמן')), v(r, 'פלוגה'), v(r, 'סוג'), v(r, 'מטפל') && 'מטפל: ' + v(r, 'מטפל')].filter(Boolean).join(' · '))}</small></button><select data-ch="log-st" data-i="${t.rows.indexOf(r)}" class="st st${LST.indexOf(v(r, 'סטטוס'))}" aria-label="סטטוס האירוע">${options(LST, v(r, 'סטטוס') || LST[0])}</select></li>`).join('')}</ul>${rows.length > 5 ? `<button class="txt" data-act="log-all">${allLog ? 'פחות' : `כל האירועים (${rows.length})`}</button>` : ''}` : '<p class="mute">תקלות, איחורים ועדכונים מהשטח נרשמים כאן ובגיליון.</p>'}</section>`;
}

function histPanel() {
  const t = table(...HIST);
  if (!t || !t.rows.length) return '';
  const v = (r, n) => t.val(r, n);
  return `<section class="pn"><div class="hd"><h2>שינויים אחרונים</h2></div><ul class="hist">${t.rows.slice(0, 7).map(r => `<li>${face(v(r, 'מי'))}<div><b>${esc(v(r, 'מי'))}</b> <span>${esc(v(r, 'פעולה'))} ב${esc(v(r, 'טבלה'))}</span><p>${esc(v(r, 'פירוט'))}</p></div><time>${esc(ago(v(r, 'זמן')))}</time></li>`).join('')}</ul></section>`;
}

/** הסיסמאות עצמן נטענות רק בלחיצה, כדי שלא יופיעו על מסך שפתוח ליד צוערים. */
const passPanel = () => `<section class="pn"><div class="hd"><h2>כניסה לחמ"לים</h2><button class="txt" data-act="mpass">${icon('key')}סיסמאות</button></div><p class="mute">סיסמה וקישור כניסה לגדוד, לכל ק. אג"ם פלוגתי ולכל זירה.</p></section>`;

export const home = {
  want: () => ({ tables: [...wants, DEC, LOG, HIST, marksWant], events: true }),
  after(first) { if (first) placed = false; if (!placed && loaded('events')) { placed = true; focusAxis(); } },
  html: () => hero(events()) + `<div class="wrap duo"><div>${taskPanel()}</div><div>${passPanel()}${logPanel()}${decPanel()}${histPanel()}</div></div>`
};

const dec = n => { const t = table(...DEC); return [t, t?.rows.find(r => t.val(r, 'מס׳') === n)]; };
function decForm(n) {
  const [t, r] = n ? dec(n) : [table(...DEC), null], v = x => r ? t.val(r, x) : '';
  if (!t || (n && !r)) return;
  const d = open(r ? 'החלטה ' + n : 'החלטה חדשה', `<form id="df"><label for="d-t">מה צריך להחליט</label><textarea id="d-t" rows="2" maxlength="400" required>${esc(v('החלטה'))}</textarea>
  <div class="g2"><div><label for="d-w">מי מחליט</label><input id="d-w" maxlength="80" value="${esc(v('מי מחליט'))}"></div><div><label for="d-d">תג"ב</label><input id="d-d" type="date" value="${isDate(v('תג"ב')) ? v('תג"ב') : ''}"></div></div>
  <label for="d-s">סטטוס</label><select id="d-s">${options(DST, v('סטטוס') || DST[0])}</select>
  <label for="d-b">המלצה ורקע</label><textarea id="d-b" rows="3" maxlength="3000">${esc(v('המלצה ורקע'))}</textarea>
  <label for="d-a">מה הוחלט</label><textarea id="d-a" rows="3" maxlength="3000">${esc(v('מה הוחלט'))}</textarea>
  <div class="act"><button class="go">שמירה</button><button type="button" data-act="close">ביטול</button>${r ? `<button type="button" class="txt end" id="d-x">${icon('trash')}מחיקה</button>` : ''}</div></form>`);
  $('#d-a', d).oninput = e => { if (e.target.value.trim() && !v('מה הוחלט')) $('#d-s').value = 'הוחלט'; };
  $('#df', d).onsubmit = e => {
    e.preventDefault();
    const o = { 'החלטה': $('#d-t').value.trim(), 'מי מחליט': $('#d-w').value.trim(), 'סטטוס': $('#d-s').value, 'תג"ב': $('#d-d').value, 'המלצה ורקע': $('#d-b').value.trim(), 'מה הוחלט': $('#d-a').value.trim() };
    close();
    save(r ? t.update(r, o) : t.add(o), 'ההחלטה נשמרה');
  };
  if (r) $('#d-x', d).onclick = e => twice(e.currentTarget, () => { close(); save(t.remove(r), 'ההחלטה נמחקה', { undo: () => save(table(...DEC).add(Object.fromEntries(r.v.map((x, i) => ['#' + i, x])))) }); });
}
function logForm(i) {
  const t = table(...LOG), r = t?.rows[i], v = x => t.val(r, x);
  if (!r || r.tmp) return;
  const d = open('אירוע מ-' + ago(v('זמן')), `<form id="lf"><label for="l-t">מה קרה</label><textarea id="l-t" rows="3" maxlength="1000" required>${esc(v('מה קרה'))}</textarea>
  <div class="g2"><div><label for="l-p">פלוגה</label><select id="l-p">${options(LANES, v('פלוגה'))}</select></div><div><label for="l-k">סוג</label><select id="l-k">${options(TYPES, v('סוג'))}</select></div></div>
  <div class="g2"><div><label for="l-w">מטפל</label><input id="l-w" list="l-o" maxlength="60" value="${esc(v('מטפל'))}"><datalist id="l-o">${list('owner').map(o => `<option value="${esc(o)}">`).join('')}</datalist></div><div><label for="l-s">סטטוס</label><select id="l-s">${options(LST, v('סטטוס') || LST[0])}</select></div></div>
  <p class="mute">דיווח: ${esc(v('מדווח') || 'לא ידוע')}</p>
  <div class="act"><button class="go">שמירה</button><button type="button" data-act="close">ביטול</button><button type="button" class="txt end" id="l-x">${icon('trash')}מחיקה</button></div></form>`);
  $('#lf', d).onsubmit = e => { e.preventDefault(); const o = { 'מה קרה': $('#l-t').value.trim(), 'פלוגה': $('#l-p').value, 'סוג': $('#l-k').value, 'מטפל': $('#l-w').value.trim(), 'סטטוס': $('#l-s').value }; close(); save(t.update(r, o), 'האירוע עודכן'); };
  $('#l-x', d).onclick = e => twice(e.currentTarget, () => { close(); save(t.remove(r), 'האירוע נמחק', { undo: () => save(table(...LOG).add(Object.fromEntries(r.v.map((x, j) => ['#' + j, x])))) }); });
}
import { render } from './app.js';
act({
  dec: el => decForm(el.dataset.n), 'dec-new': () => decForm(''), 'dec-all': () => { allDec = !allDec; render(); }, 'log-all': () => { allLog = !allLog; render(); }, log: el => logForm(+el.dataset.i),
  'log-add': f => { const i = $('#lg-t', f), x = i.value.trim(); if (!x) return i.focus(); i.value = ''; save(table(...LOG).add({ 'זמן': now(), 'פלוגה': $('#lg-p', f).value, 'סוג': $('#lg-k', f).value, 'מה קרה': x, 'סטטוס': LST[0], 'מדווח': session.who }), 'הדיווח נרשם'); }
});
change({
  'dec-st': el => { const [t, r] = dec(el.dataset.n); el.blur(); if (!r) return; if (el.value === 'הוחלט' && !t.val(r, 'מה הוחלט')) { decForm(el.dataset.n); $('#d-s').value = 'הוחלט'; $('#d-a').focus(); render(true); return; } save(t.update(r, { 'סטטוס': el.value }), 'ההחלטה עודכנה'); },
  'log-st': el => { const t = table(...LOG), r = t?.rows[+el.dataset.i]; el.blur(); if (r) save(t.update(r, { 'סטטוס': el.value }), 'האירוע עודכן'); }
});

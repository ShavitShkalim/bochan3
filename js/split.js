// הורדה לפיקודים: החמ"ל הגדודי מקטלג את הידיעות של אירוע, מוריד משימה לכל פלוגה, בודק את התוצרים ומאגד אותם.
// למנהלת יש כאן תצוגה בלבד. גם השרת מקבל את הפעולות האלה רק מהחמ"ל הגדודי.
import { session, get, call, write, LS, TASKS } from './api.js';
import { $, $$, esc, icon, act, change, open, close, save, toast, twice } from './ui.js';
import { S, GOT, SHUT, live, mark, ago, due, tick, rich, rounds, clock, fileList, pickDue, lastDue, OPENING } from './drop.js';
import { include } from './attach.js';
import { brief, briefing, has, meta, title } from './intel.js';
import { ROOMS } from './config.js';

const rows = () => get(TASKS)?.rows || [], event = id => rows().find(r => r.id === id);
const find = id => { for (const r of rows()) { const p = r.parts?.find(x => x.id === id); if (p) return { r, p }; } return {}; };
/** הפלוגות והפיקודים שלהן מגיעות מהשרת. שרת שעוד לא תומך בהורדה לפיקודים לא שולח אותן, ואז אין כפתור. */
const rooms = () => get(TASKS)?.rooms || [];
const company = id => ROOMS.find(r => r[0] === id)?.[1] || '';
const zone = id => rooms().find(r => r.id === id)?.zones.join(', ') || '';
/** השם הקצר של היעד: הפיקוד, ואם עוד לא שויך פיקוד, הפלוגה. */
export const place = id => zone(id) || company(id);
const label = id => zone(id) ? `<b>${esc(zone(id))}</b> <small>${esc(company(id))}</small>` : `<b>${esc(company(id))}</b>`;
const long = id => zone(id) ? `${zone(id)} (${company(id)})` : company(id);

// ---------- בתוך הכרטיס של האירוע ----------
function line(p, r, look) {
  const w = p.status === S.wait, off = p.status === S.off || p.status === SHUT;
  const time = w ? `הוגש ${ago(p.sent)}` : live(p.status) ? [`ירד ${ago(p.at)}`, !p.seen && '<span class="unseen">עוד לא אושרה קבלה</span>', due(p.due)].filter(Boolean).join(', ') : p.status === GOT && p.sent ? `הוגש ב-<bdi>${esc(p.sent)}</bdi>` : '';
  return `<li class="ptk${off ? ' dim' : ''}"><div><p>${label(p.room)} ${mark(p.status)}</p><p class="mute">${p.name && p.name !== r.name ? `<span>${esc(p.name)}</span>` : ''}${time ? `<span>${time}</span>` : ''}</p></div>${look || p.tmp ? '' : `<button class="${w ? 'go' : ''}" data-act="part" data-id="${esc(p.id)}">${w ? 'בדיקה' : 'פתיחה'}</button>`}</li>`;
}
/** החלוקה לפיקודים של אירוע אחד. look: בלי כפתורים. */
export function parts(r, look) {
  if (!rooms().length || !r.parts) return '';
  const on = live(r.status), n = r.parts.filter(p => p.status === GOT).length, all = r.parts.filter(p => p.status !== S.off).length;
  if (!on && !r.parts.length) return '';
  const items = on ? brief(r.text).items : [], left = r.parts.length ? items.filter(x => !r.parts.some(p => p.status !== S.off && has(p.text, x.id))).length : 0;
  return `<section class="pts"><header><h3>פיקודים${all ? ` <small>${n} מתוך ${all} התקבלו</small>` : ''}</h3>${on && !look ? `<button class="${r.parts.length ? '' : 'go'}" data-act="split" data-id="${esc(r.id)}">${icon('drop')}הורדה לפיקודים</button>` : ''}</header>
  ${r.parts.length ? `<ul>${r.parts.map(p => line(p, r, look)).join('')}</ul>` : `<p class="mute">${look ? 'עוד לא ירדו משימות לפיקודים.' : items.length ? 'מקטלגים את הידיעות. כל ידיעה יכולה לרדת לכמה פיקודים.' : 'בוחרים לאילו פיקודים המשימה יורדת.'}</p>`}
  ${left ? `<p class="unseen">${left === 1 ? 'ידיעה אחת עוד לא ירדה לאף פיקוד.' : `${left} ידיעות עוד לא ירדו לאף פיקוד.`}</p>` : ''}</section>`;
}
/** כמה תוצרים של פלוגות מחכים לבדיקה. */
export const waiting = r => live(r.status) ? (r.parts || []).filter(p => p.status === S.wait).length : 0;

// ---------- קטלוג ----------
const compose = (rest, items, task, want) => ['תרגיל, תרגיל, תרגיל.', rest, ...items.map(x => x.text), task && 'משימה: ' + task, want && 'תוצר נדרש: ' + want].filter(Boolean).join('\n\n');
const MAX = 5000;             // המגבלה של השרת לנוסח של פיקוד אחד

const plans = new Map();      // חלוקה שנסגרה באמצע נשמרת עד שהיא יורדת
export const quietSplit = () => plans.clear();

function splitForm(r) {
  const b = brief(r.text), list = b.items, all = rooms().map(z => z.id), key = r.id + '|' + r.at;
  // נוסח שאין בו ידיעות ולא מסומנת בו משימה הוא כולו המשימה. רקע יורד עם המשימה רק כשאין ידיעות
  if (!list.length && !b.task) { b.task = b.rest; b.rest = ''; }
  const P = plans.get(key) || { pick: {}, own: {}, name: r.name, task: b.task, want: b.want, rest: !list.length };
  plans.set(key, P);
  const sent = x => r.parts.filter(p => p.status !== S.off && has(p.text, x.id)).map(p => p.room);
  const chips = i => `<div class="chips" role="group" aria-label="הפיקודים של ידיעה ${esc(list[i].id)}">${rooms().map(z => `<button type="button" class="chip" data-i="${i}" data-r="${z.id}" title="${esc(company(z.id))}">${esc(place(z.id))}</button>`).join('')}<button type="button" class="txt" data-every="${i}"></button></div>`;
  const cat = `<fieldset><legend>הידיעות</legend><p class="mute">כל ידיעה יכולה לרדת לכמה פיקודים.</p>
  <ol class="cat">${list.map((x, i) => { const s = sent(x); return `<li><details><summary>${title(x)}${meta(x)}</summary><p class="rich">${rich(x.body)}</p></details>${chips(i)}${s.length ? `<small class="mute">כבר ירדה: ${esc(s.map(place).join(', '))}</small>` : ''}</li>`; }).join('')}</ol><p class="mute" id="sp-l"></p></fieldset>`;
  const where = '<div class="chips" id="sp-r"></div>';
  const d = open('הורדה לפיקודים', `<form id="sp"><p class="dn"><b>${esc(r.name)}</b></p>
  ${list.length ? cat : `<fieldset><legend>לאילו פיקודים המשימה יורדת</legend><p class="mute">באירוע הזה אין ידיעות, רק משימה.</p>${where}</fieldset>`}
  <label for="sp-m">המשימה לפיקודים</label><textarea id="sp-m" rows="2" maxlength="2000" placeholder="מה כל פיקוד צריך לעשות עם מה שקיבל">${esc(P.task)}</textarea>
  ${b.rest ? `<label class="ck1"><input type="checkbox" id="sp-b"${P.rest ? ' checked' : ''}><span>לצרף את הרקע מהמנהלת<small>${esc(b.rest)}</small></span></label>` : ''}
  <div class="g2"><div><label for="sp-n">כותרת המשימה</label><input id="sp-n" maxlength="120" required autocomplete="off" value="${esc(P.name)}"></div>
  <div><label for="sp-w">תוצר נדרש מהפיקודים</label><input id="sp-w" maxlength="300" autocomplete="off" placeholder="למשל: חיתוך מצב והמלצה" value="${esc(P.want.replace(/\s*\n\s*/g, ' '))}"></div></div>
  <fieldset><legend>זמן להגשה</legend><div class="chips" id="sp-d"></div></fieldset>
  <fieldset><legend>מה כל פיקוד יראה</legend>${list.length ? where : ''}<div id="sp-o"></div></fieldset>
  <p class="err" id="sp-e" role="alert"></p><div class="act stick"><button class="go" id="sp-go"></button><button type="button" data-act="close">סגירה</button></div></form>`, true);
  const when = pickDue($('#sp-d', d), lastDue()), out = $('#sp-o', d), go = $('#sp-go', d), on = () => all.filter(z => P.pick[z]);
  const auto = z => compose(P.rest && b.rest, [...P.pick[z]].sort((x, y) => x - y).map(i => list[i]), P.task, P.want), text = z => P.own[z] ?? auto(z);
  const every = i => all.every(z => P.pick[z]?.has(i));
  const set = (z, i, yes) => { const s = P.pick[z] ||= new Set(); if (yes) s.add(i); else s.delete(i); if (!s.size && P.own[z] == null) delete P.pick[z]; };
  const buttons = () => {
    $$('[data-i]', d).forEach(b => b.setAttribute('aria-pressed', !!P.pick[b.dataset.r]?.has(+b.dataset.i)));
    $$('[data-every]', d).forEach(x => { x.textContent = every(+x.dataset.every) ? 'ניקוי' : 'כל הפיקודים'; });
    $('#sp-r', d).innerHTML = rooms().map(z => `<button type="button" class="chip" data-z="${z.id}" aria-pressed="${!!P.pick[z.id]}">${esc(place(z.id))}</button>`).join('') + `<button type="button" class="txt" data-zall>${on().length === all.length ? 'ניקוי' : 'כל הפיקודים'}</button>`;
    const n = on().length, left = list.filter((x, i) => !sent(x).length && !all.some(z => P.pick[z]?.has(i))).length;
    if (list.length) $('#sp-l', d).textContent = !left ? 'לכל הידיעות נבחר פיקוד.' : left === list.length ? '' : left === 1 ? 'ידיעה אחת עוד בלי פיקוד.' : `${left} ידיעות עוד בלי פיקוד.`;
    go.innerHTML = icon('drop') + (n === 1 ? `הורדה ל${esc(place(on()[0]))}` : n ? `הורדה ל-${n} פיקודים` : 'הורדה לפיקודים');
  };
  const note = z => { const c = $(`[data-own="${z}"]`, out); if (c) c.innerHTML = P.own[z] == null ? '' : 'הנוסח נערך ידנית, ולכן הקטלוג כבר לא משנה אותו. <button type="button" class="txt" data-back="' + z + '">חזרה לנוסח מהקטלוג</button>'; };
  const draw = () => {
    out.innerHTML = on().map(z => `<div class="zt"><label for="sp-${z}">${label(z)}</label><textarea id="sp-${z}" data-t="${z}" rows="4" maxlength="5000"></textarea><p class="mute" data-own="${z}"></p></div>`).join('') || `<p class="mute">${list.length ? 'הנוסח של כל פיקוד יופיע כאן אחרי שבוחרים לה ידיעה. אפשר גם לבחור כאן פיקוד שתקבל רק את המשימה.' : 'הנוסח של כל פיקוד יופיע כאן אחרי שבוחרים אותה.'}</p>`;
    on().forEach(z => { $('#sp-' + z, out).value = text(z); note(z); });
    buttons(); $('#sp-e', d).textContent = '';
  };
  d.querySelector('form').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.i) { const z = b.dataset.r, i = +b.dataset.i; set(z, i, !P.pick[z]?.has(i)); draw(); }
    else if (b.dataset.every) { const i = +b.dataset.every, yes = !every(i); all.forEach(z => set(z, i, yes)); draw(); }
    else if ('zall' in b.dataset) { const yes = on().length < all.length; all.forEach(z => { if (yes) P.pick[z] ||= new Set(); else { delete P.pick[z]; delete P.own[z]; } }); draw(); $('#sp-r [data-zall]', d).focus(); }
    else if (b.dataset.z) { const z = b.dataset.z; if (P.pick[z]) { delete P.pick[z]; delete P.own[z]; } else P.pick[z] = new Set(); draw(); $(`#sp-r [data-z="${z}"]`, d).focus(); }
    else if (b.dataset.back) { delete P.own[b.dataset.back]; draw(); }
  };
  out.oninput = e => { const z = e.target.dataset.t; if (e.target.value === auto(z)) delete P.own[z]; else P.own[z] = e.target.value; note(z); };
  $('#sp-n', d).oninput = e => { P.name = e.target.value; };
  const again = () => on().forEach(z => { if (P.own[z] == null) $('#sp-' + z, out).value = auto(z); });
  $('#sp-w', d).oninput = e => { P.want = e.target.value.trim(); again(); };
  $('#sp-m', d).oninput = e => { P.task = e.target.value.trim(); again(); };
  if (b.rest) $('#sp-b', d).onchange = e => { P.rest = e.target.checked; again(); };
  draw();
  $('#sp', d).onsubmit = e => {
    e.preventDefault();
    const cur = event(r.id), err = m => { $('#sp-e', d).textContent = m; }, name = P.name.trim(), zs = on();
    if (!zs.length) return err('צריך לבחור לפחות פיקוד אחד.');
    if (!name) return $('#sp-n', d).focus();
    const none = zs.find(z => !text(z).replace(OPENING, '').trim());
    if (none) { err(`אין מה להוריד ל${place(none)}. צריך לבחור ידיעה או לכתוב נוסח.`); return $('#sp-' + none, d).focus(); }
    const big = zs.find(z => text(z).trim().length > MAX);
    if (big) { err(`הנוסח ל${place(big)} ארוך מדי: ${text(big).trim().length} תווים, ואפשר עד ${MAX}.`); return $('#sp-' + big, d).focus(); }
    if (!cur || !live(cur.status)) { close(); return toast('האירוע נסגר בינתיים, ואי אפשר להוריד ממנו משימות', { bad: true }); }
    const t = when(), items = zs.map(z => ({ room: z, name, text: text(z).trim(), due: t }));
    close();
    save(write(TASKS, 'war.split', { room: session.room, id: r.id, items }, x => { x.rows.find(y => y.id === r.id)?.parts.push(...items.map(i => ({ id: '', tmp: true, room: i.room, name, text: i.text, due: t, status: S.down, at: clock(), seen: '', sent: '', reply: '', notes: '', rounds: '', files: [] }))); })
      .then(() => plans.delete(key)), zs.length === 1 ? `המשימה ירדה ל${place(zs[0])}` : `המשימות ירדו ל-${zs.length} פיקודים`);
  };
}

// ---------- בדיקה של תוצר פלוגתי ----------
const files = p => p.files?.length ? `<ul class="fl">${p.files.map(f => `<li>${icon('doc')}<button type="button" class="txt" data-act="fget" data-id="${esc(p.id)}" data-key="${esc(f.key)}"><bdi>${esc(f.name)}</bdi></button></li>`).join('')}</ul>` : '';

function review(id, note = '') {
  const { r, p } = find(id);
  if (!p) return;
  const w = p.status === S.wait, can = live(r.status) && p.status !== S.off && p.status !== SHUT, got = p.status === GOT;
  let verdict = got ? 'fix' : '';
  const d = open(w ? 'בדיקת התוצר' : 'משימה של פיקוד', `<form id="pr"><p class="dn"><span>${label(p.room)}</span><span>${esc(p.name)}</span>${mark(p.status)}</p>
  <div class="ckg"><div><h3>מה הוגש${p.sent && p.status !== S.fix ? ` ב-<bdi>${esc(p.sent)}</bdi>` : ''}</h3>${p.reply || p.files?.length ? `<div class="sent">${p.reply ? `<p class="rich">${rich(p.reply)}</p>` : ''}${files(p)}</div>` : `<p class="mute">${got ? 'התוצר נמסר בעל פה.' : 'עוד לא הוגש תוצר באתר. אפשר לקבל גם תוצר שנמסר בעל פה.'}</p>`}
  ${rounds(p.notes).map(x => `<div class="fixbox"><b>דגשים שנמסרו${x.head ? `, ${esc(x.head)}` : ''}</b><p class="rich">${rich(x.text)}</p></div>`).join('')}</div>
  <div><h3>מה ירד לפיקוד${p.at ? ` ב-<bdi>${esc(p.at)}</bdi>` : ''}</h3>${briefing(p.text)}<p class="mute">${[p.due && `להגשה עד <bdi>${esc(p.due)}</bdi>`, p.seen ? `התקבלה ב-<bdi>${esc(p.seen)}</bdi>` : 'עוד לא אושרה קבלה'].filter(Boolean).join(', ')}</p></div></div>
  ${can ? `${got ? '' : `<fieldset><legend>החלטה</legend><div class="seg full">${[['ok', 'קבלת התוצר'], ['fix', 'חזרה לתיקון']].map(([k, n]) => `<label><input type="radio" name="pv" value="${k}"><span>${n}</span></label>`).join('')}</div></fieldset>`}
  <div id="pr-f" hidden><label for="pr-n">${got ? 'להחזיר לתיקון? מה חסר' : 'מה לתקן'}</label><textarea id="pr-n" rows="3" maxlength="2000"></textarea><fieldset><legend>זמן לתיקון</legend><div class="chips" id="pr-d"></div></fieldset></div>
  <p class="err" id="pr-e" role="alert">${esc(note)}</p><div class="act"><button class="go">שמירת ההחלטה</button><button type="button" data-act="close">סגירה</button>${got ? '' : '<button type="button" class="txt end" id="pr-x">ביטול המשימה</button>'}</div>` : `<p class="mute">${p.status === SHUT ? 'האירוע נסגר, ולכן גם המשימה.' : p.status === S.off ? 'המשימה בוטלה.' : 'האירוע נסגר.'}</p><div class="act"><button type="button" data-act="close">סגירה</button></div>`}</form>`, true);
  if (!can) return;
  const when = pickDue($('#pr-d', d), 0), err = m => { $('#pr-e', d).textContent = m; };
  const choose = v => { verdict = v; $('#pr-f', d).hidden = v !== 'fix'; $('.go', d).textContent = v === 'ok' ? 'קבלת התוצר' : v === 'fix' ? 'החזרה לתיקון' : 'שמירת ההחלטה'; if (v !== 'fix' || !note) err(''); };
  $$('[name=pv]', d).forEach(x => { x.onchange = () => { note = ''; choose(x.value); }; });
  choose(verdict); if (note) err(note);
  const send = (body, set, msg) => { close(); save(write(TASKS, 'war.review', { room: session.room, id, v: p.v, ...body }, x => { x.rows.forEach(y => y.parts?.forEach(z => { if (z.id === id) Object.assign(z, set); })); }), msg); };
  if (!got) $('#pr-x', d).onclick = e => twice(e.currentTarget, () => send({ verdict: 'off' }, { status: S.off }, `המשימה של ${place(p.room)} בוטלה`), 'לבטל? לחיצה נוספת מאשרת');
  $('#pr', d).onsubmit = e => {
    e.preventDefault();
    const now = find(id), body = $('#pr-n', d).value.trim();
    if (!verdict) return err('צריך לבחור קבלה או חזרה לתיקון.');
    if (verdict === 'fix' && !body) { err('צריך לכתוב מה לתקן.'); return $('#pr-n', d).focus(); }
    if (!now.p || !live(now.r.status) || now.p.status === S.off) { close(); return toast('המשימה נסגרה בינתיים', { bad: true }); }
    // הגיעה הגשה חדשה בזמן שהחלון היה פתוח
    if (now.p.v !== p.v) { close(); return review(id, 'ההגשה התעדכנה בינתיים, וזאת הגרסה החדשה. צריך להחליט מחדש.'); }
    if (verdict === 'ok') return send({ verdict }, { status: GOT, sent: p.sent || clock() }, `התוצר של ${place(p.room)} התקבל`);
    const t = when();
    send({ verdict, text: body, due: t }, { status: S.fix, due: t }, `${place(p.room)}: חזר לתיקון`);
  };
}

/** הקובץ מגיע דרך השרת, כי לחמ"ל אין גישה לדרייב. הוא תמיד יורד למחשב ולא נפתח בתוך האתר. */
async function download(b) {
  const { p } = find(b.dataset.id), f = p?.files.find(x => x.key === b.dataset.key);
  if (!f || b.disabled) return;
  b.disabled = true; toast('מוריד את ' + f.name);
  try {
    const x = await call('war.file', { room: session.room, id: p.id, key: f.key }, 120000), raw = atob(x.data), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' })), a = Object.assign(document.createElement('a'), { href: url, download: x.name });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { toast(e.message, { bad: true }); }
  b.disabled = false;
}

// ---------- איגוד לחיתוך ----------
const ready = r => (r.parts || []).filter(p => p.status === GOT && (p.reply || p.files?.length));
export const merge = r => { const n = ready(r).length; return n ? `<button type="button" class="mrg" data-act="merge" data-id="${esc(r.id)}">${icon('layers')}${n === 1 ? 'הוספת תמונת המצב שהתקבלה' : `הוספת ${n} תמונות המצב שהתקבלו`}</button>` : ''; };

act({
  split: b => { const r = event(b.dataset.id); if (r) splitForm(r); },
  part: b => review(b.dataset.id),
  fget: download,
  /** מוסיף לטיוטה את מה שהפלוגות הגישו והתקבל. מה שכבר נמצא בה לא נוסף שוב, ומה שנכתב לא נמחק. */
  merge: b => {
    const r = event(b.dataset.id), x = $(`#h-${CSS.escape(b.dataset.id)}`);
    if (!r || !x) return;
    const add = ready(r).filter(p => p.reply && !x.value.includes(p.reply)).map(p => `${long(p.room)}:\n${p.reply}`);
    const n = include(r, ready(r).flatMap(p => p.files.map(f => ({ key: f.key, name: `${company(p.room)} - ${f.name}`, from: place(p.room) }))));
    if (!add.length && !n) return toast('כל מה שהתקבל כבר נמצא בחיתוך');
    const field = $(`#h-${CSS.escape(b.dataset.id)}`);
    field.value = [field.value.trim(), ...add].filter(Boolean).join('\n\n');
    LS.set('draft.' + r.id, field.value);
    field.focus(); toast('נוסף לחיתוך. עכשיו מאגדים לתמונה אחת ומגישים'); tick();
  }
});

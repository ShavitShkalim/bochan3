// הצד של המנהלת בתעבורה: הורדת אירוע לפיקודים לפי זירה, מעקב אחרי הציר, הקפצות לפי פלוגה והשחרת מסכים.
import { session, get, loaded, status, write, call, FLOW, LS, flowRooms, zonesOf } from './api.js';
import { $, $$, esc, icon, act, change, open, close, save, toast, twice, options, empty, loading, hm } from './ui.js';
import { compose, PARTS, rich, pickDue, lastDue, ago, OPENING } from './drop.js';
import { has, title, meta, briefing } from './intel.js';
import { R, F, UP, TASK, INFO, JOLT, GREEN, FIXES, card, chip, kindTag, stamp, nameOf, fullName, fromName, toName, zoneTags, flowRows, darkRooms, send, mark, todo, compose as writeForm } from './flow.js';
import { render } from './app.js';

const RULE = 'רק ק. בוחן מאשר הורדת אירוע.';
export const DARK = /מסכים[^.]*שחור|בלי מחשבים|קרסו השרתים/, WAR = 'מעבר למלחמה כוללת';
const cos = () => flowRooms().filter(r => r.kind === 'co');
/** הפיקודים שהזירות האלה שייכות אליהם. */
const homes = zs => cos().map(c => c.id).filter(id => zonesOf(id).some(z => zs.has(z.id)));
const shorts = (zs, room) => zonesOf(room).filter(z => zs.has(z.id)).map(z => z.short);
/** הידיעה כפי שהפיקוד מקבל אותה: בשורת הפרטים רשומה הזירה שהמנהלת בחרה. */
const inZone = (i, names) => ({ ...i, text: [i.text.split('\n')[0], [...(i.meta || '').split(' | ').filter(x => x && !x.startsWith('זירה:')), 'זירה: ' + names.join(', ')].join(' | ') + (i.meta ? '' : ' | '), i.body].filter(Boolean).join('\n') });
/** שם זירה או פיקוד כפי שהוא כתוב בגיליון, עם גרש או גרשיים מכל סוג. */
const flat = s => String(s || '').replace(/[״”“]/g, '"').replace(/[׳’']/g, "'").replace(/^(זירת|פיקוד)\s+/, '').trim();
export const byShort = (name, kind) => (kind === 'ar' ? zonesOf() : flowRooms()).find(r => r.kind === kind && flat(r.short) === flat(name));
const ids = (names, kind) => names.map(n => byShort(n, kind)?.id).filter(Boolean);

// ---------- הציר של אירוע ----------
/** כל ההודעות של ההורדה האחרונה של האירוע, לפי הסדר. */
export const chainOf = e => { const d = String(e.run.drop || '').trim().replace(/^'/, ''); return d ? flowRows().filter(r => r.root.startsWith(d + '-') && r.status !== F.off) : []; };
/** דיווח של החמ"ל הגדודי על האירוע שעוד מחכה לבדיקה. */
export const waitingReport = e => chainOf(e).filter(r => r.from === 'bn' && r.to === 'hq' && todo(r)).at(-1);

/** look: בלי כפתורים, בתוך חלון הבדיקה. */
export function chainView(e, items, look) {
  const a = chainOf(e);
  if (!a.length) return '';
  const first = a.filter(r => r.ref === ''), below = r => a.filter(x => x.ref === r.id);
  const node = r => `<li><details><summary>${kindTag(r.kind)}<span>${esc(fromName(r.from))} אל ${esc(fromName(r.to))}<small>${stamp(r)}${r.seen ? `, נקרא ב-<bdi>${esc(r.seen)}</bdi>` : ', עוד לא אושרה קבלה'}${r.title ? '. ' + esc(r.title) : ''}</small></span>${chip(r)}</summary>${r.to === 'hq' && !look ? card(r) : `${r.note ? `<div class="fixbox"><p class="rich">${rich(r.note)}</p></div>` : ''}${briefing(r.text)}`}</details>${below(r).length ? `<ul>${below(r).map(node).join('')}</ul>` : ''}</li>`;
  // לכל ידיעה: לאילו פיקודים היה צריך להגיע, ולאילו כבר הגיע דרך הגדוד
  const want = (items || []).filter(i => i.expect?.length).map(i => {
    const roots = new Set(a.filter(r => r.from === 'hq' && has(r.text, i.id)).map(r => r.root));
    return { i, list: ids(i.expect, 'co').map(c => [c, a.some(r => r.from === 'bn' && r.to === c && (has(r.text, i.id) || roots.has(r.root)))]) };
  }).filter(x => x.list.length);
  return `<ul class="fls tree">${first.map(node).join('')}</ul>${want.length ? `<h4>לאן כל ידיעה הייתה צריכה להגיע דרך הגדוד</h4><ul class="want">${want.map(({ i, list }) => `<li>${title(i)}<span>${list.map(([c, ok]) => `<span class="rs r-${ok ? 'ok' : 'plan'}">${esc(R(c).short)}: ${ok ? 'הגיע' : 'עוד לא'}</span>`).join(' ')}</span></li>`).join('')}</ul>` : ''}`;
}

// ---------- הורדת אירוע לפיקודים ----------
/**
 * p: e האירוע, warn ו-effects לתצוגה, load טוען את הידיעות, jolts ההקפצות, done נקרא אחרי שההורדה נשלחה.
 */
export function dropToArenas({ e, warn, effects, load, jolts, key, done }) {
  const parts = PARTS.map(p => p[0]).filter(c => e.v(c)), base = PARTS.slice(1, 3).map(p => p[0]).filter(c => e.v(c));
  const own = ids(String(e.v('זירת יעד')).split(/\s*[,\n]\s*/), 'ar'), black = DARK.test(e.v('פירוט') + ' ' + e.v('הערות'));
  const war = jolts.filter(j => j.type === WAR && j.room && !j.sent);
  const d = open('הורדת אירוע לפיקודים', `<form id="fd"><p class="dn"><b class="no">${esc(e.id)}</b><b>${esc(e.name)}</b></p><p class="tnote">${RULE}</p>
  ${warn.length ? `<ul class="warn">${warn.map(w => `<li>${w}</li>`).join('')}</ul>` : ''}${effects}
  <fieldset><legend>הידיעות, ובאיזו זירה כל אחת</legend><div id="fd-i"></div></fieldset>
  <fieldset id="fd-xw"><legend>עוד חמ"לים שמקבלים את המשימה, בלי ידיעות</legend><div class="chips tog" id="fd-x"></div></fieldset>
  <fieldset><legend>מה עוד נכנס להודעה</legend><div class="chips" id="fd-p"></div></fieldset>
  <fieldset><legend>מה כל חמ"ל יראה</legend><div id="fd-o"></div></fieldset>
  <fieldset><legend>זמן לדיווח</legend><div class="chips" id="fd-d"></div></fieldset>
  <fieldset class="blk"><label class="ck1"><input type="checkbox" id="fd-b"${black ? ' checked' : ''}><span><b>השחרת המסכים</b><small><span id="fd-bw"></span>: מסך שחור עם דגל איראן, עד שהמנהלת תשחרר. חמ"ל מושחר לא רואה את הידיעות באתר, ולכן מוסרים אותן בקשר.</small></span></label>
  ${war.length ? `<label class="ck1" id="fd-jw"><input type="checkbox" id="fd-j" checked><span><b>להוריד יחד גם את הקפצות "${WAR}"</b><small>${war.map(j => esc(R(j.room).short)).join(', ')}. מוצגות מעל המסך השחור.</small></span></label>` : ''}</fieldset>
  <p class="err" id="fd-e" role="alert"></p><div class="act"><button class="go" disabled></button><button type="button" data-act="close">ביטול</button></div></form>`, true);
  const go = $('.go', d), out = $('#fd-o', d), when = pickDue($('#fd-d', d), lastDue()), err = m => { $('#fd-e', d).textContent = m; }, mine = new Map();
  let st = null, items = [], on = [...base], extra = new Set();
  const to = i => i.off ? [] : homes(i.to), blackout = () => darkFor([...new Set([...used(), ...homes(new Set(own))])]), used = () => flowRooms().map(r => r.id).filter(id => extra.has(id) || items.some(i => to(i).includes(id)));
  const auto = id => {
    const t = compose(e.v, on, items.filter(i => to(i).includes(id)).map(i => inZone(i, shorts(i.to, id)))), z = items.length ? [] : shorts(new Set(own), id);
    return z.length ? t.replace(OPENING, m => `${m.trimEnd()}\n\nזירה: ${z.join(', ')}\n\n`) : t;
  };
  const text = id => mine.get(id) ?? auto(id);
  const chips = (sel, attr) => [R('bn'), ...cos()].map(r => `<button type="button" class="chip" ${attr}="${r.id}" aria-pressed="${sel.has(r.id)}">${esc(r.short || 'גדודי')}</button>`).join('');
  const paint = () => {
    $('#fd-i', d).innerHTML = !st ? '<p class="mute">קורא את הידיעות מהגיליון</p>' : st.err ? `<p class="unseen">הידיעות לא נטענו. ${esc(st.err)} <button type="button" class="txt" data-again>ניסיון נוסף</button></p>` : !items.length ? '<p class="mute">בלשונית "ידיעות" אין ידיעות לאירוע הזה. תרד רק המשימה.</p>' : `<ul class="pick-i">${items.map((i, n) => `<li><label class="ck1"><input type="checkbox" data-it="${n}"${i.off ? '' : ' checked'}><span>${title(i)}${meta(i)}</span></label>${i.off ? '' : `<details class="tgt"${i.edit || !i.to.size ? ' open' : ''} data-n="${n}"><summary>${i.to.size ? homes(i.to).map(id => `זירת ${esc(shorts(i.to, id).join(', '))}, יורדת לחמ"ל ${esc(nameOf(id))}`).join('. ') : '<span class="unseen">לא נבחרה זירה</span>'}</summary><div class="chips tog">${zonesOf().map(r => `<button type="button" class="chip" data-n="${n}" data-r="${r.id}" aria-pressed="${i.to.has(r.id)}">${esc(r.short)}</button>`).join('')}</div></details>${i.expect?.length ? `<small class="mute">למנהלת: צריכה להגיע דרך הגדוד גם אל ${esc(i.expect.join(', '))}</small>` : ''}`}</li>`).join('')}</ul>`;
    $('#fd-x', d).innerHTML = chips(extra, 'data-x');
    $('#fd-p', d).innerHTML = parts.map(c => `<button type="button" class="chip" data-p="${esc(c)}" aria-pressed="${on.includes(c)}">${esc(c === 'זירות מעורבות' ? 'פיקודים מעורבים' : c)}</button>`).join('');
    const u = used(), was = new Set($$('details[open]', out).map(x => x.dataset.r));
    out.innerHTML = u.map(id => `<details data-r="${id}"${was.has(id) ? ' open' : ''}><summary>${esc(fullName(id))}${mine.has(id) ? ' <small>נערך ידנית</small>' : ''}</summary><textarea rows="9" maxlength="12000" data-t="${id}" aria-label="הנוסח של ${esc(nameOf(id))}"></textarea></details>`).join('') || '<p class="mute">עוד לא נבחר חמ"ל.</p>';
    $$('[data-t]', out).forEach(t => { t.value = text(t.dataset.t); });
    $('#fd-bw', d).textContent = blackout().map(id => id === 'bn' ? 'החמ"ל הגדודי' : nameOf(id)).join(', ') || 'מי שיקבל';
    go.disabled = !st || !u.length;
    go.innerHTML = icon('drop') + (u.length === 1 ? `הורדה ל${esc(toName(u[0]))}` : u.length ? `הורדה ל-${u.length} חמ"לים` : 'הורדה');
    if ($('#fd-jw', d)) $('#fd-jw', d).hidden = !$('#fd-b', d).checked;
  };
  const pull = force => { st = null; paint(); load(force).then(s => { if (!d.contains(go)) return; st = s; items = (s.err ? [] : s.items).map(i => ({ ...i, to: new Set(ids(i.targets || [], 'ar')) })); if (!items.length) { on = parts.filter(c => PARTS.slice(0, 3).some(p => p[0] === c)); extra = new Set(own.length ? homes(new Set(own)) : ['bn', ...cos().map(c => c.id)]); } paint(); }); };
  d.querySelector('#fd').onclick = ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    const flip = (s, k) => { if (s.has(k)) s.delete(k); else s.add(k); };
    if (b.dataset.r) { const i = items[+b.dataset.n]; i.edit = true; flip(i.to, b.dataset.r); } else if (b.dataset.x) flip(extra, b.dataset.x);
    else if (b.dataset.p) { on = on.includes(b.dataset.p) ? on.filter(c => c !== b.dataset.p) : [...on, b.dataset.p]; } else if ('again' in b.dataset) return pull(true); else return;
    err(''); paint();
  };
  $('#fd-i', d).onchange = ev => { const n = ev.target.dataset.it; if (n) { items[+n].off = !ev.target.checked; paint(); } };
  $('#fd-b', d).onchange = paint;
  out.oninput = ev => { const id = ev.target.dataset.t; if (id) { if (ev.target.value === auto(id)) mine.delete(id); else mine.set(id, ev.target.value); } };
  pull();
  $('#fd', d).onsubmit = async ev => {
    ev.preventDefault();
    const u = used(), lost = items.find(i => !i.off && !i.to.size), long = u.find(id => text(id).length > 11900), none = u.find(id => !text(id).trim());
    if (lost) return err(`לידיעה ${lost.id} לא נבחרה זירה. בוחרים זירה, או מורידים את הסימון שלה.`);
    if (long || none) return err(`הנוסח של ${nameOf(long || none)} ${long ? 'ארוך מדי' : 'ריק'}.`);
    const due = when(), k = key(), dark = $('#fd-b', d).checked ? blackout() : [];
    // כותרת שלא מגלה את שם האירוע
    const name = id => { const l = items.filter(i => to(i).includes(id)); return l.length === 1 ? l[0].name || 'ידיעה ' + l[0].id : l.length ? `${l.length} ידיעות` : 'משימה מהמנהלת'; };
    const list = u.map(id => ({ to: id, kind: items.some(i => to(i).includes(id)) ? INFO : TASK, title: name(id), text: text(id), due, event: e.id }));
    close();
    if (!await save(send(list, { key: k, dark }), `${e.id} ירד ל-${u.length} חמ"לים`)) return;
    if (dark.length && $('#fd-j', d)?.checked !== false) for (const j of war.filter(x => dark.includes(x.room))) await save(joltSend(j, j.text));
    done({ drop: k, due, text: list.map(m => `אל ${nameOf(m.to)}:\n${m.text.replace(OPENING, '')}`).join('\n\n').slice(0, 4900) });
  };
}
/** מי נכנס להשחרה: מי שקיבל, והגדוד רק כשכל הפיקודים בפנים. */
function darkFor(u) {
  const s = new Set(u.filter(id => id !== 'hq'));
  if (cos().every(c => s.has(c.id))) s.add('bn');
  return [...s];
}

/** החלטת המנהלת על אירוע מגיעה לגדוד: הדיווח שלו מאושר או חוזר, והאירוע כפי שתוכנן יורד עם האור הירוק. */
export async function verdict(e, { ok, note = '', plan = '', due = '' }) {
  const r = waitingReport(e), root = chainOf(e)[0]?.id || '';
  if (r) await save(mark(r, ok ? 'ok' : 'fix', ok ? '' : note));
  if (ok && plan) await save(send([{ to: 'bn', kind: GREEN, title: 'אור ירוק מהמנהלת', text: plan, ref: r?.id || root }]));
  if (!ok && !r) await save(send([{ to: 'bn', kind: FIXES, title: 'דגשים מהמנהלת', text: note, due, ref: root }]));
}
export const cancelDrop = e => { const d = chainOf(e)[0]?.root.replace(/-\d+$/, ''); return d ? save(write(FLOW, 'flow.mark', { room: 'hq', drop: d, set: 'off' })) : null; };

// ---------- מסך שחור: שליטה ----------
const V = { room: '' };
export const darkBar = () => { const on = darkRooms(); return on.length ? `<div class="dkb"><b>${on.length === 1 ? 'מסך אחד מושחר' : on.length + ' מסכים מושחרים'}</b><span>${on.map(id => esc(nameOf(id))).join(', ')}</span><button data-act="fh-dark">שחרור או שינוי</button></div>` : ''; };
function darkForm() {
  const was = new Set(darkRooms()), sel = new Set(was), all = [R('bn'), ...cos()];
  const d = open('השחרת מסכים', `<form id="fk"><p class="mute">חמ"ל מסומן רואה מסך שחור עם דגל איראן ועובד בקשר. רק המנהלת משחררת, והשינוי מגיע לחמ"ל בתוך כ-10 שניות.</p><div class="act"><button type="button" class="txt" data-all="1">כולם</button><button type="button" class="txt" data-all="">שחרור כולם</button></div><div class="chips tog" id="fk-c"></div><div class="act"><button class="go">שמירה</button><button type="button" data-act="close">ביטול</button></div></form>`);
  const paint = () => { $('#fk-c', d).innerHTML = all.map(r => `<button type="button" class="chip" data-r="${r.id}" aria-pressed="${sel.has(r.id)}">${esc(nameOf(r.id))}</button>`).join(''); };
  paint();
  $('#fk', d).onclick = e => { const b = e.target.closest('button'); if (b?.dataset.r) { if (!sel.delete(b.dataset.r)) sel.add(b.dataset.r); paint(); } else if (b && 'all' in b.dataset) { sel.clear(); if (b.dataset.all) all.forEach(r => sel.add(r.id)); paint(); } };
  $('#fk', d).onsubmit = async e => {
    e.preventDefault(); close();
    const add = [...sel].filter(x => !was.has(x)), off = [...was].filter(x => !sel.has(x)), go = (rooms, v) => save(write(FLOW, 'flow.dark', { room: 'hq', rooms, on: v }, x => { x.dark = v ? [...new Set([...x.dark, ...rooms])] : x.dark.filter(y => !rooms.includes(y)); }), v ? 'המסכים מושחרים' : 'המסכים שוחררו');
    if (off.length) await go(off, false);
    if (add.length) await go(add, true);
  };
}

// ---------- מסך התעבורה ----------
export function trafficView(link) {
  if (!loaded(FLOW)) return status.errors[FLOW] ? empty('ההודעות לא נטענו', status.errors[FLOW]) : loading;
  const all = flowRows().filter(r => r.status !== F.off), open = all.filter(r => r.to === 'hq' && todo(r)), show = [...all].reverse().filter(r => !V.room || r.from === V.room || r.to === V.room);
  const ev = r => r.event && !/^הק-/.test(r.event) ? `<p class="mute">קשור לאירוע ${link(r.event)}</p>` : '';
  return `<div class="tools"><select id="fh-r" data-ch="fh-room" aria-label="סינון לפי חמ&quot;ל" class="${V.room ? 'on' : ''}"><option value="">כל החמ"לים</option>${flowRooms().filter(r => r.id !== 'hq').map(r => `<option value="${r.id}"${r.id === V.room ? ' selected' : ''}>${esc(nameOf(r.id))}</option>`).join('')}</select><button data-act="fw-new">${icon('plus')}הודעה או משימה לכל חמ"ל</button><button data-act="fh-dark">${icon('screen')}השחרת מסכים</button></div>
  ${open.length ? `<h2 class="dh2">דיווחים שמחכים למנהלת <small>${open.length}</small></h2><div class="jobs">${open.map(r => card(r, ev(r))).join('')}</div>` : ''}
  <h2 class="dh2">כל התעבורה <small>${show.length}</small></h2>${show.length ? `<ul class="fls">${show.map(r => `<li><details><summary>${kindTag(r.kind)}<span>${esc(fromName(r.from))} אל ${esc(fromName(r.to))}<small>${zoneTags(r)}${stamp(r)}${r.title ? '. ' + esc(r.title) : ''}${r.seen ? '' : '. עוד לא נקרא'}</small></span>${chip(r)}</summary>${card(r, ev(r))}</details></li>`).join('')}</ul>` : empty('עוד לא עברו הודעות', 'אירוע שיורד לפיקודים וכל דיווח שעולה ממנו יופיעו כאן.')}`;
}

// ---------- הקפצות ----------
export const JOLTS = 'הקפצות';
/** השורות של הלשונית "הקפצות", עם מה שכבר ירד. */
export function joltList(t) {
  if (!t) return [];
  const v = (r, n) => String(t.val(r, n) || '').trim().replace(/^'/, ''), plain = s => s.replace(/[׳’']/g, '').trim();
  return t.rows.map(r => ({ id: v(r, 'מזהה'), type: v(r, 'סוג'), at: v(r, 'שעת הורדה מוצעת'), title: v(r, 'כותרת'), text: v(r, 'נוסח'), notes: v(r, 'הערות למנהלה'), room: (byShort(v(r, 'פיקוד'), 'co') || cos().find(c => plain(c.co) === plain(v(r, 'פלוגה'))))?.id || '' }))
    .filter(j => j.id && j.text).map(j => ({ ...j, sent: flowRows().filter(x => x.kind === JOLT && x.event === j.id && x.status !== F.off).at(-1) }));
}
const joltSend = (j, text, dark) => send([{ to: j.room, kind: JOLT, title: j.title, text, event: j.id }], { dark });
let jolts = [];
export function joltView(t, err) {
  jolts = joltList(t);
  if (!t) return err ? empty('ההקפצות לא נטענו', err) : loading;
  if (!jolts.length) return empty('אין הקפצות', 'כותבים אותן בלשונית "הקפצות" שבקובץ ניהול התרחיש.');
  const types = [...new Set(jolts.map(j => j.type))];
  return `<p class="tnote"><b>רק ק. בוחן מאשר הורדת הקפצה.</b> ההקפצה קופצת רק על המסך של חמ"ל הפיקוד. מוסרים לו גם דף מודפס, ואם המחשבים מושבתים הדף הוא העיקר. את הנוסח עורכים בלשונית "${JOLTS}".</p>
  <div class="tools"><button data-act="fh-print" data-id="">${icon('doc')}הדפסת כל הדפים</button><button data-act="fh-dark">${icon('screen')}השחרת מסכים</button></div>
  ${types.map(ty => `<h2 class="dh2">${esc(ty)}</h2><ul class="jl">${jolts.filter(j => j.type === ty).map(j => `<li class="${j.sent ? 'dim' : ''}"><div><b>${esc(j.title)}</b><small>${j.room ? esc(fullName(j.room)) : '<span class="unseen">הפיקוד לא זוהה</span>'}${j.at ? `. הצעה: <bdi>${esc(j.at)}</bdi>` : ''}${j.sent ? `. ירדה ב-${stamp(j.sent)}${j.sent.seen ? `, אושרה ב-<bdi>${esc(j.sent.seen)}</bdi>` : ', עוד לא אושרה קבלה'}` : ''}</small>
  <details><summary>הנוסח וההערות</summary><p class="rich">${rich(j.text)}</p>${j.notes ? `<p class="only">למנהלת בלבד</p><p class="rich">${rich(j.notes)}</p>` : ''}</details></div><div class="act"><button data-act="fh-print" data-id="${esc(j.id)}">הדפסה</button><button class="${j.sent ? '' : 'go'}" data-act="fh-jolt" data-id="${esc(j.id)}"${j.room ? '' : ' disabled'}>${j.sent ? 'הורדה חוזרת' : 'הורדה'}</button></div></li>`).join('')}</ul>`).join('')}`;
}
function joltForm(j) {
  const war = j.type === WAR, own = [j.room], off = own.every(x => darkRooms().includes(x));
  const d = open('הורדת הקפצה', `<form id="fj"><p><b>${esc(j.title)}</b><br><small>${esc(fullName(j.room))}</small></p><p class="tnote"><b>רק ק. בוחן מאשר הורדת הקפצה.</b></p>${j.sent ? `<p class="unseen">ההקפצה כבר ירדה ב-${stamp(j.sent)}.</p>` : ''}
  <label for="fj-t">הנוסח</label><textarea id="fj-t" rows="14" maxlength="6000" required>${esc(j.text)}</textarea><p class="mute">שינוי כאן נשמר רק בהורדה הזאת.</p>
  ${off ? '' : `<label class="ck1"><input type="checkbox" id="fj-b"${war ? ' checked' : ''}><span><b>להשחיר גם את המסך של הפיקוד</b></span></label>`}
  <div class="act"><button class="go">${icon('drop')}הורדה</button><button type="button" data-act="close">ביטול</button></div></form>`, true);
  $('#fj', d).onsubmit = e => { e.preventDefault(); const t = $('#fj-t', d).value.trim(), b = $('#fj-b', d)?.checked; if (!t) return; close(); save(joltSend(j, t, b ? own : []), `ההקפצה ירדה ל${nameOf(j.room)}`); };
}
function print(list) {
  $('#paper')?.remove();
  const p = document.createElement('div');
  p.id = 'paper';
  p.innerHTML = list.map(j => `<section><header><b>הקפצה</b><span>${esc(j.room ? fullName(j.room) : '')}</span></header><h1>${esc(j.title)}</h1><div>${rich(j.text)}</div><footer>תרגיל</footer></section>`).join('');
  document.body.append(p);
  addEventListener('afterprint', () => p.remove(), { once: true });
  window.print();
}
act({
  'fh-dark': darkForm, 'fh-jolt': b => { const j = jolts.find(x => x.id === b.dataset.id); if (j) joltForm(j); },
  'fh-print': b => print(jolts.filter(j => !b.dataset.id || j.id === b.dataset.id))
});
change({ 'fh-room': x => { V.room = x.value; x.blur(); render(); } });

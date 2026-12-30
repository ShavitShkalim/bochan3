// תמונת מצב: מה קורה עכשיו בכל גזרה, מה הסד"כ ואיפה כל דבר מאויש. מתעדכן לבד מהגיליון.
import { session, status } from './api.js';
import { $, esc, icon, act, change, toast, empty, loading, now, ms, hm, ago, span, options, save, open } from './ui.js';
import { want, missing, failed, ready, broken, build, picture, feed, todo, where, step, runLink, total, idOf, LEVELS, INC, CLOSED, KINDS, FORCE, TABS } from './sectors.js';
import { mount, bars, kindIcon, forget } from './livemap.js';
import { stepped, usual, onStep } from './liveforms.js';
import { due, tick } from './drop.js';
import { go, render } from './app.js';

const V = { zone: '', part: null, table: false, wall: false, done: false, all: false, map: true, q: '', kind: '', st: '' }, WHOLE = '~', TABLE = '~force';
let P = null, building = false;
const href = (z, p) => '#/live' + (z ? '/' + encodeURIComponent(z) + (p == null ? '' : '/' + encodeURIComponent(p || WHOLE)) : '');
const hrefOf = id => { const s = P.sectors.find(x => x.id === id), z = s && P.zones.find(x => x.name === s.zone); return s ? href(s.zone, z.sectors.length > 1 ? s.part : null) : href(id); };
const small = l => l.filter(Boolean).map(esc).join(' · ');

// ---------- מה חדש ----------
const seen = new Map();
let primed = false, tell = [];
/** מה שמישהו אחר שינה מודגש לזמן קצר, ואירוע דחוף או גזרה שהחמירה מקפיצים הודעה. */
function news(p) {
  const n = Date.now(), say = [], look = (id, sig, by, text) => {
    const was = seen.get(id);
    if (!id || was?.sig === sig) return;
    const other = primed && by !== session.who;
    seen.set(id, { sig, at: other ? n : 0 });
    if (other) { const t = text(was); if (t) say.push(t); }
  };
  p.sectors.forEach(s => look('s|' + s.id, s.level + '|' + s.text, s.by, was => s.manual && was && s.level > +was.sig[0] && `${s.full}: ${LEVELS[s.level]}`));
  p.incs.forEach(i => look('i|' + i.id, [i.status, i.urgent, i.text, i.place, i.owner].join('|'), i.by, was => !was && i.urgent && i.status !== CLOSED && `דחוף, ${i.part || i.zone}: ${i.text}`));
  p.forces.forEach(f => look('f|' + f.id, [f.have, f.need, f.place, f.status, f.part].join('|'), f.by, () => ''));
  p.posts.forEach(f => look('p|' + f.id, [f.have, f.need].join('|'), f.by, () => ''));
  primed ||= !p.waiting;
  tell.push(...say);
}
const fresh = k => seen.get(k)?.at > Date.now() - 45e3 ? ' fresh' : '';

// ---------- חלקים ----------
export const chip = l => `<span class="lv l${l}">${bars(l)}${LEVELS[l]}</span>`;
/** כמה מאויש מתוך כמה צריך. הצבע רק מחזק את המספר. */
function meter(have, need, label, none = 'בלי מצבה') {
  if (have == null && need == null) return `<span class="mn none">${none}</span>`;
  if (!need) return `<span class="mn"><b>${have ?? '?'}</b></span>`;
  const k = (have ?? 0) / need;
  return `<span class="mn ${have == null ? 'none' : k >= .9 ? 'ok' : k >= .6 ? 'mid' : 'low'}" title="${esc(label || 'מצבה')}: ${have ?? 'לא דווח'} מתוך ${need}"><span><b>${have ?? '?'}</b> מתוך ${need}</span><i><b style="width:${Math.min(100, Math.round(k * 100))}%"></b></i></span>`;
}
const NEXT = ['לטיפול', 'סגירה', 'פתיחה מחדש'];
const tag = i => `<span class="tg n${INC.indexOf(i.status)}">${i.status}</span>`;
/** הכפתור אומר מה יקרה בלחיצה. המצב הנוכחי כתוב בשורה עצמה. */
const nextBtn = i => { const n = NEXT[INC.indexOf(i.status)]; return `<button class="nxt" data-act="lv-next" data-id="${esc(i.id)}" aria-label="${n}: ${esc(i.text)}"${i.id ? '' : ' disabled'}>${n}</button>`; };
const editBtn = (a, id, name) => `<button class="ic pen" data-act="${a}" data-id="${esc(id)}" aria-label="עריכה: ${esc(name)}" title="עריכה"${id ? '' : ' disabled'}>${icon('edit')}</button>`;
const incText = (i, full) => `<button class="ttl" data-act="lv-inc" data-id="${esc(i.id)}"${i.id ? '' : ' disabled'}>${i.urgent ? '<em>דחוף</em> ' : ''}${esc(i.text)}<small>${tag(i)} ${small([i.start && ago(i.start), i.place, i.owner && 'מטפל: ' + i.owner, full && i.by && 'עדכון: ' + i.by])}</small></button>`;
const incRow = (i, full) => `<li class="inc${i.urgent && i.status !== CLOSED ? ' urg' : ''}${i.status === CLOSED ? ' done' : ''}${fresh('i|' + i.id)}">${icon('alert')}${incText(i, full)}${full ? nextBtn(i) + editBtn('lv-inc', i.id, i.text) : ''}</li>`;
const forceRow = (f, full) => `<li class="frc${f.status === FORCE[4] ? ' off' : ''}${fresh('f|' + f.id)}"><span class="fk" title="${esc(f.kind)}">${kindIcon(f.kind)}</span><button class="ttl" data-act="lv-force" data-id="${esc(f.id)}"${f.id ? '' : ' disabled'}>${esc(f.name)}<small>${small([f.place || (f.point ? 'מסומן במפה' : 'בלי מיקום'), f.status, full && f.boss && 'אחראי: ' + f.boss, full && f.notes])}</small></button>${meter(f.have, f.need)}${full ? editBtn('lv-force', f.id, f.name) : ''}</li>`;
const more = (n, id) => n > 0 ? `<a class="more" href="${esc(hrefOf(id))}">עוד ${n}</a>` : '';

const byKind = l => [...l].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
const when = s => { const hint = s.behind ? 'התרחיש עלה שלב מאז העדכון' : s.stale ? 'לא עודכן זמן מה' : ''; return `<p class="when">${s.textAt ? `<span>עודכן ${ago(s.textAt)}${s.by ? ', ' + esc(s.by) : ''}</span>` : ''}${!s.manual && P.hasStage ? '<span>המצב לפי אירועי התרחיש</span>' : ''}${hint ? `<b>${hint}</b>` : ''}</p>`; };
const say = s => `<button class="say${s.text ? '' : ' none'}" data-act="lv-state" data-id="${esc(s.id)}">${s.text ? esc(s.text) : 'עוד לא נכתב מה קורה כאן'}</button>`;
const stateBtn = s => `<button class="up" data-act="lv-state" data-id="${esc(s.id)}" aria-label="עדכון מצב: ${esc(s.full)}">עדכון מצב</button>`;
const add = (a, s, text) => `<button class="txt" data-act="${a}" data-id="${esc(s.id)}" aria-label="${text}: ${esc(s.full)}">${icon('plus')}${text}</button>`;

/** גזרה אחת בכרטיס. במסך של זירה עם כל מה שיש בה ועם הפעולות, ובהקרנה בקיצור ובלי כפתורים. */
function card(s, full) {
  const nI = full ? 99 : 2, nF = full ? 99 : 3, fs = byKind(s.forces), shut = s.incs.filter(i => i.status === CLOSED);
  return `<article class="sc l${s.level}${fresh('s|' + s.id)}" aria-label="${esc(s.full)}"><header><h3>${esc(s.label)}</h3>${chip(s.level)}${full ? stateBtn(s) : ''}</header>
  ${full ? say(s) : s.text ? `<p class="say">${esc(s.text)}</p>` : ''}${when(s)}
  ${full || s.open.length ? `<section${s.open.length ? '' : ' class="bare"'}><h4>אירועים פתוחים${s.open.length ? ` <b>${s.open.length}</b>` : '<em>אין</em>'}${full ? add('lv-new-inc', s, 'אירוע') : ''}</h4>${s.open.length ? `<ul>${s.open.slice(0, nI).map(i => incRow(i, full)).join('')}</ul>${more(s.open.length - nI, s.id)}` : ''}</section>` : ''}
  ${full || fs.length ? `<section${fs.length ? '' : ' class="bare"'}><h4>סד"כ${!fs.length ? '<em>לא הוזן</em>' : s.man.need ? ` <span>${s.man.have} מתוך ${s.man.need}</span>` : ''}${full ? add('lv-new-force', s, 'כוח') : ''}</h4>${fs.length ? `<ul>${fs.slice(0, nF).map(f => forceRow(f, full)).join('')}</ul>${more(fs.length - nF, s.id)}` : ''}</section>` : ''}
  ${full && shut.length ? `<section class="shut"><button class="txt" data-act="lv-done" aria-expanded="${V.done}">${icon(V.done ? 'up' : 'down')}נסגרו (${shut.length})</button>${V.done ? `<ul>${shut.map(i => incRow(i, true)).join('')}</ul>` : ''}</section>` : ''}</article>`;
}

/** גזרה אחת בשורה של המסך הראשי: מה קורה, אירועים, ואיפה הכוחות. כפתור אחד, והשאר במסך של הגזרה. */
function row(s) {
  const fs = byKind(s.forces);
  return `<tr class="sr l${s.level}${fresh('s|' + s.id)}" aria-label="${esc(s.full)}"><th scope="row"><a href="${esc(hrefOf(s.id))}">${esc(s.label)}</a>${chip(s.level)}</th>
  <td data-h="מה קורה">${say(s)}${when(s)}</td>
  <td data-h="אירועים פתוחים">${s.open.length ? `<ul>${s.open.slice(0, 2).map(i => incRow(i)).join('')}</ul>${more(s.open.length - 2, s.id)}` : '<span class="mute">אין</span>'}</td>
  <td data-h="סד&quot;כ">${fs.length ? `<ul>${fs.slice(0, 3).map(f => forceRow(f)).join('')}</ul>${more(fs.length - 3, s.id)}` : '<span class="mute">לא הוזן</span>'}</td>
  <td class="do">${stateBtn(s)}</td></tr>`;
}
/** איפה המשימה של הזירה עומדת, ולידה השעון שלה כל עוד לא הוגש תוצר. */
const steps = d => [...new Set(d.mine.map(t => { const s = step(t); return esc(s.text) + (s.run && due(t.due) ? ', ' + due(t.due) : ''); }))];
const evLink = d => `<a href="${esc(runLink(d.id))}"><b>${esc(d.id)}</b> ${esc(d.name)}</a>`;
/** האירועים הפתוחים של התרחיש, ואיפה כל אחד עומד בציר. */
const chain = p => p.chain && p.drops.length ? `<section class="chn"><div class="hd"><h2>אירועי התרחיש</h2></div><ul>${[...p.drops].reverse().map(d => `<li>${evLink(d)}<small>${esc(where(d))}${d.at ? ` · ירד ${esc(ago(d.at))}` : ''}</small></li>`).join('')}</ul></section>` : '';
const overview = p => `<table class="ov"><thead><tr><th scope="col">זירה ומצב</th><th scope="col">מה קורה</th><th scope="col">אירועים פתוחים</th><th scope="col">סד"כ ואיפה הוא</th><td></td></tr></thead>${p.zones.map(z => `<tbody style="--z:${esc(z.color)}"><tr class="oz"><th colspan="5" scope="rowgroup"><div class="lzh"><i></i><h2><a href="${esc(href(z.name))}">פיקוד ${esc(z.name)}</a></h2>${crew(z)}</div>${out(z)}${z.drops.length ? `<p class="odr"><span>מהתרחיש</span>${z.drops.slice(0, 3).map(d => `<span>${evLink(d)}${steps(d).map(x => ` <small>${x}</small>`).join('')}</span>`).join('')}${more(z.drops.length - 3, z.name)}</p>` : ''}</th></tr>${z.sectors.map(row).join('')}</tbody>`).join('')}</table>`;

/** מה מחכה לטיפול. בכל שורה כתוב מה קרה, ולידה כפתור אחד שמטפל בזה. */
function tasks(p) {
  const all = todo(p), max = 6, names = l => `<span class="nms">${l.map(s => `<button data-act="lv-state" data-id="${esc(s.id)}">${esc(s.full.replace(/^פיקוד /, ''))}</button>`).join('')}</span>`, at = i => p.sectors.find(s => s.id === idOf(i.zone, i.part))?.full || 'פיקוד ' + i.zone;
  const li = (cls, ic, body, btn = '') => `<li class="${cls}">${icon(ic)}<div>${body}</div>${btn}</li>`;
  const draw = {
    inc: ({ x }) => li(x.urgent ? 'urg' : '', 'alert', `<button class="ttl" data-act="lv-inc" data-id="${esc(x.id)}"${x.id ? '' : ' disabled'}>${x.urgent ? '<em>דחוף</em> ' : ''}${esc(x.text)}</button><small>${small([at(x), x.place, x.start && ago(x.start), x.owner ? 'מטפל: ' + x.owner : 'אף אחד עוד לא מטפל'])}</small>`, nextBtn(x)),
    drop: ({ x }) => li('', 'doc', `<p><b>${esc(x.id)}</b> ${esc(x.name)} ממתין לבדיקה</p><small>${small([x.lead && 'מוביל: פיקוד ' + x.lead, x.at && 'ירד ' + ago(x.at)])}</small>`, `<a class="btn" href="${esc(runLink(x.id))}">לבדיקה</a>`),
    split: ({ x }) => li('', 'drop', `<p><b>${esc(x.id)}</b> ${esc(x.name)}: החמ"ל הגדודי עוד לא הוריד לפיקודים</p><small>${small(['ירד ' + ago(x.at)])}</small>`, `<a class="btn" href="${esc(runLink(x.id))}">פתיחת האירוע</a>`),
    behind: ({ x }) => li('', 'edit', `<p>${esc(x.full)}: התרחיש כבר בשלב ${LEVELS[x.auto]}, והזירה מסומנת ${LEVELS[x.level]}</p><small>נקבע ידנית ${ago(x.textAt)}</small>`, stateBtn(x)),
    post: ({ l }) => li('', 'people', `<p>חמ"ל ${esc(l[0].zone)}: אין אף אחד ב${esc(l.map(x => x.name).join(', '))}</p>`, l.length === 1 ? `<button data-act="lv-post" data-id="${esc(l[0].id)}">עדכון איוש</button>` : `<a class="btn" href="${esc(href(l[0].zone))}">עדכון איוש</a>`),
    old: ({ l }) => li('', 'time', `<p>${l.length === 1 ? 'זירה אחת לא עודכנה' : l.length + ' זירות לא עודכנו'} זמן מה. מה המצב בהן עכשיו?</p>${names(l)}`),
    blank: ({ l }) => li('', 'edit', `<p>עוד לא נכתב מה קורה ב${l.length === 1 ? 'זירה אחת' : '-' + l.length + ' זירות'}</p>${names(l)}`),
    force: () => li('', 'shield', '<p>עוד לא הוזנו כוחות באף זירה</p>', '<button data-act="lv-new-force" data-id="">הוספת כוח</button>'),
    crew: ({ l }) => li('', 'people', `<p>עוד לא דווח מי מאייש את ${l.length === 1 ? 'החמ"ל' : 'החמ"לים'}</p><span class="nms">${l.map(z => `<a class="btn" href="${esc(href(z.name))}">${esc(z.name)}</a>`).join('')}</span>`)
  };
  return `<section class="todo" aria-labelledby="lv-td"><div class="hd"><h2 id="lv-td">דורש טיפול${all.length ? ` <b>${all.length}</b>` : ''}</h2></div>${all.length ? `<ul>${all.slice(0, V.all ? 999 : max).map(t => draw[t.k](t)).join('')}</ul>${all.length > max ? `<button class="txt" data-act="lv-all" aria-expanded="${V.all}">${icon(V.all ? 'up' : 'down')}${V.all ? 'הצגת החשובים בלבד' : `עוד ${all.length - max}`}</button>` : ''}` : `<p class="fine">${icon('check')}הכול מטופל ומעודכן</p>`}</section>`;
}

function crew(z) {
  const m = total(z.posts), full = V.zone === z.name;
  if (!full) return z.posts.length ? `<a class="hq" href="${esc(href(z.name))}">${icon('people')}<span>חמ"ל${z.company ? ' ' + esc(z.company) : ''}</span>${m.need ? meter(m.have, m.need, 'איוש החמ"ל') : '<small>האיוש לא דווח</small>'}</a>` : '';
  return `<section class="crew"><div class="hd"><h2>איוש החמ"ל${z.company ? ', ' + esc(z.company) : ''}</h2>${m.need ? meter(m.have, m.need, 'איוש החמ"ל') : ''}</div>
  ${z.posts.length ? `<ul>${z.posts.map(x => { const have = stepped(x), need = usual(P, x); return `<li class="pt${fresh('p|' + x.id)}"><button class="ttl" data-act="lv-post" data-id="${esc(x.id)}">${esc(x.name)}<small>${small([x.boss || 'בלי אחראי', x.notes, x.at && ago(x.at)])}</small></button><span class="stp"><button data-act="lv-step" data-d="-1" id="m-${esc(x.id)}" data-id="${esc(x.id)}" aria-label="פחות אחד ב${esc(x.name)}"${have ? '' : ' disabled'}>${icon('minus')}</button>${meter(have, need, 'איוש', 'לא דווח')}<button data-act="lv-step" data-d="1" id="p-${esc(x.id)}" data-id="${esc(x.id)}" aria-label="עוד אחד ב${esc(x.name)}">${icon('plus')}</button></span>${editBtn('lv-post', x.id, x.name)}</li>`; }).join('')}</ul>` : '<p class="mute">רשימת המכלולים נקראת מקובץ ניהול התרחיש. אפשר גם להוסיף תפקיד ידנית.</p>'}
  <button class="txt add" data-act="lv-new-post" data-id="${esc(z.name)}">${icon('plus')}תפקיד נוסף</button></section>`;
}

/** האירועים שהתרחיש הוריד לזירה והטיפול בהם עוד לא נגמר, איפה הפלוגה, ומה דווח ליומן של המנהלת. */
const out = z => z.out ? `<p class="out">${icon('time')}<span>הפלוגה עכשיו ב${esc(z.out.name)}, עד <bdi>${hm(z.out.end)}</bdi></span></p>` : z.next ? `<p class="out ahead">${icon('time')}<span>בשעה <bdi>${hm(z.next.start)}</bdi> הפלוגה יוצאת ל${esc(z.next.name)}, בעוד ${span((z.next.from - ms(now())) / 6e4)}</span></p>` : '';
function around(z) {
  const drops = z.drops.map(d => `<li><b>${esc(d.id)}</b><span>${V.wall ? esc(d.name) : `<a href="${esc(runLink(d.id))}">${esc(d.name)}</a>`}<small>${[small([d.at && 'ירד ' + ago(d.at), d.place, d.status !== 'ירד' && d.status, d.lead === z.name && 'הפיקוד המוביל']), ...steps(d)].filter(Boolean).join(' · ')}</small></span></li>`).join('');
  return out(z) + (drops ? `<div class="drp"><h3>מהתרחיש</h3><ul>${drops}</ul></div>` : '') + (z.reports.length && !V.wall ? `<div class="drp adm"><h3>ביומן המנהלת</h3><ul>${z.reports.slice(-3).reverse().map(r => `<li><span>${esc(r.text)}<small>${small([r.kind, r.at && ago(r.at)])}</small></span></li>`).join('')}</ul></div>` : '');
}
function zone(z) {
  const full = V.zone === z.name, list = z.sectors.filter(s => !full || V.part == null || s.part === V.part);
  return `<section class="lz${full ? ' full' : ''}" style="--z:${esc(z.color)};--n:${list.length}" aria-label="פיקוד ${esc(z.name)}">${full && V.part == null ? '' : `<div class="lzh"><i></i><h2>${V.wall && !full ? 'פיקוד ' + esc(z.name) : `<a href="${esc(href(z.name))}">פיקוד ${esc(z.name)}</a>`}</h2>${full ? '' : crew(z)}</div>`}${around(z)}
  <div class="scs">${list.map(s => card(s, full && !V.wall)).join('')}</div>${full && !V.wall ? crew(z) : ''}</section>`;
}

// ---------- מספרים למעלה ----------
function tiles(p) {
  const hot = p.open.filter(i => i.urgent).length, hq = total(p.posts), n = LEVELS.map((_, l) => p.sectors.filter(s => s.level === l).length);
  const box = (cls, name, big, sub) => `<div class="tile ${cls}"><h2>${name}</h2>${big}${sub ? `<p>${sub}</p>` : ''}</div>`;
  const num = (a, b) => `<p class="big"><b>${a}</b>${b != null ? ` מתוך ${b}` : ''}</p>`;
  return `<div class="tiles">${box('lvls', 'מצב הזירות', `<ul>${n.map((c, l) => `<li class="l${l}${c ? '' : ' zero'}">${bars(l)}<b>${c}</b> ${LEVELS[l]}</li>`).join('')}</ul>`)}
  ${box(hot ? 'urg' : '', 'אירועים פתוחים', num(p.open.length), hot ? (hot === 1 ? 'אחד מהם דחוף' : `${hot} דחופים`) : 'אין דחופים')}
  ${box('', 'סד"כ בשטח', p.man.need ? num(p.man.have, p.man.need) : num(p.forces.length || 0), p.forces.length ? [p.man.need ? `${p.forces.length === 1 ? 'כוח אחד' : p.forces.length + ' כוחות'}` : 'כוחות, בלי תקן', p.man.blank && `${p.man.blank} בלי מצבה`].filter(Boolean).join(', ') : 'עוד לא הוזנו כוחות')}
  ${box('', 'איוש החמ"לים', hq.need ? num(hq.have, hq.need) : num('0'), hq.need ? [...new Set(p.posts.filter(x => x.have === 0).map(x => `${x.name} ב${x.zone}`))].slice(0, 2).map(x => 'ריק: ' + esc(x)).join(', ') || 'אין תפקיד ריק' : 'עוד לא דווח')}
  ${!V.wall ? '' : box(p.stale.length ? 'warn' : '', 'מחכות לעדכון', num(p.stale.length, p.sectors.length), p.stale.length ? p.stale.slice(0, 3).map(s => `<a href="${esc(hrefOf(s.id))}">${esc(s.part || s.zone)}</a>`).join(', ') + (p.stale.length > 3 ? ` ועוד ${p.stale.length - 3}` : '') : p.sectors.some(s => s.at) ? 'הכול עדכני' : 'עוד לא עודכנה אף זירה')}</div>`;
}

// ---------- טבלת הסד"כ ----------
function forces(p) {
  const all = [...p.forces.map(f => ({ ...f, where: P.sectors.find(s => s.id === idOf(f.zone, f.part))?.full || 'פיקוד ' + f.zone })), ...p.posts.map(f => ({ ...f, where: 'חמ"ל ' + f.zone, post: true, place: 'חמ"ל' }))];
  const q = V.q.trim(), list = all.filter(f => (!V.kind || f.kind === V.kind) && (!V.st || f.status === V.st) && (!q || [f.name, f.where, f.place, f.boss, f.notes].some(x => x?.includes(q)))).sort((a, b) => (a.post || 0) - (b.post || 0) || p.zones.findIndex(z => z.name === a.zone) - p.zones.findIndex(z => z.name === b.zone) || (a.where < b.where ? -1 : a.where > b.where ? 1 : 0));
  const m = total(list), kinds = [...new Set(all.map(f => f.kind))].filter(Boolean), sts = [...new Set(all.map(f => f.status))].filter(Boolean);
  return `<div class="tools"><div class="find">${icon('search')}<input id="lv-q" type="search" data-in="lv-q" value="${esc(V.q)}" placeholder="כוח, מקום או אחראי" aria-label="חיפוש בסד&quot;כ"></div><select id="lv-k" data-ch="lv-k" aria-label="סוג הכוח"${V.kind ? ' class="on"' : ''}>${options(kinds, V.kind, { empty: 'כל הסוגים' })}</select><select id="lv-s" data-ch="lv-s" aria-label="מצב הכוח"${V.st ? ' class="on"' : ''}>${options(sts, V.st, { empty: 'כל המצבים' })}</select><span class="mute end">${list.length === 1 ? 'שורה אחת' : list.length + ' שורות'}${m.need ? `, מאויש ${m.have} מתוך ${m.need}` : ''}</span></div>
  ${list.length ? `<div class="tw" data-keep="lvf" tabindex="0" role="region" aria-label="טבלת הסד&quot;כ"><table class="ft-t"><thead><tr>${['כוח', 'זירה', 'מיקום', 'מצבה', 'מצב', 'אחראי', 'עודכן'].map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${list.map(f => `<tr class="${f.status === FORCE[4] ? 'off' : ''}"><td><button class="ttl" data-act="${f.post ? 'lv-post' : 'lv-force'}" data-id="${esc(f.id)}"${f.id ? '' : ' disabled'}><span class="fk">${f.post ? icon('people') : kindIcon(f.kind)}</span>${esc(f.name)}</button></td><td data-h="זירה">${esc(f.where)}</td><td data-h="מיקום">${esc(f.place) || (f.point ? 'מסומן במפה' : '<span class="mute">בלי מיקום</span>')}</td><td data-h="מצבה">${meter(f.have, f.need)}</td><td data-h="מצב">${esc(f.status)}</td><td data-h="אחראי">${esc(f.boss)}</td><td data-h="עודכן">${f.at ? esc(ago(f.at)) : ''}</td></tr>`).join('')}</tbody></table></div>` : empty(all.length ? 'אין כוח שמתאים לסינון' : 'עוד לא הוזנו כוחות', all.length ? '' : 'מוסיפים כוח בכפתור למעלה, או בתוך כל זירה.')}`;
}

// ---------- עזרה ----------
const help = () => open('איך עובדים עם תמונת המצב', `<dl class="hlp">
  <dt>דורש טיפול</dt><dd>הרשימה בראש המסך אומרת מה מחכה לכם, מהדחוף לפחות דחוף. הכפתור בכל שורה הוא הפעולה שצריך לעשות, וכשהיא נעשתה השורה יורדת.</dd>
  <dt>עדכון מצב</dt><dd>קובעים לזירה מצב וכותבים במשפט מה קורה בה. בלי קביעה שלכם, המצב עולה לבד לפי אירועי התרחיש שירדו לפיקוד.</dd>
  <dd class="lvk">${LEVELS.map((_, l) => chip(l)).join('')}</dd>
  <dt>אירועי התרחיש</dt><dd>אירוע יורד לחמ"ל הגדודי, והוא מחלק את הידיעות לפיקודים. האירוע מופיע בפיקוד רק אחרי שירדה אליו משימה ממנו, ולידו כתוב אם הפיקוד עובד עליו או כבר הגיש.</dd>
  <dt>דיווח אירוע</dt><dd>משהו שקרה בזירה בתוך התרחיש. "לטיפול" אומר שמישהו עליו, ו"סגירה" מורידה אותו מהמסך. אירועי התרחיש עצמם מנוהלים במסך "אירועים", ותקלה בבוחן רושמים ביומן שבמסך "מבט על".</dd>
  <dt>הוספת כוח</dt><dd>מי נמצא איפה, וכמה אנשים יש מתוך כמה שצריך. אפשר לכתוב שם של יישוב או לסמן נקודה על המפה.</dd>
  <dt>איוש החמ"ל</dt><dd>נכנסים לפיקוד בלשוניות למעלה, ומעדכנים כל תפקיד בפלוס ובמינוס.</dd>
  <dt>טעיתם?</dt><dd>אחרי סגירת אירוע או מחיקה מופיע בתחתית המסך "ביטול הפעולה". כל שינוי מגיע לשאר המנהלת תוך כמה שניות.</dd></dl><div class="act"><button class="go" data-act="close">סגירה</button></div>`);

// ---------- המסך ----------
function setup() {
  const m = missing();
  return `<div class="wrap set"><h1>תמונת מצב</h1><p class="lead">המסך מראה בזמן אמת מה קורה בכל זירה, מה הסד"כ בה ואיפה כל דבר מאויש. כדי להתחיל צריך להוסיף לקובץ הנתונים ${m.length === 1 ? 'לשונית אחת' : m.length + ' לשוניות'}:</p>
  <ul>${m.map(k => `<li><b>${esc(TABS[k][0])}</b><span>${esc(TABS[k][1].slice(1, -2).join(', '))}</span></li>`).join('')}</ul>
  <button class="go" data-act="lv-build"${building ? ' disabled' : ''}>${building ? 'מקים את הטבלאות' : 'הקמת הטבלאות'}</button><p class="mute">הלשוניות הקיימות לא משתנות. הפיקודים והזירות נקראים מהלשונית "זירות במפה", והתרחיש מקובץ ניהול התרחיש.</p></div>`;
}
/** מה קורה עכשיו בלו"ז, כדי שיהיה ברור אם התרחיש רץ. */
const clock = p => [p.running.map(e => `${e.name} עד ${hm(e.end)}`).slice(0, 2).join(', '), !p.running.length && p.coming && `המופע הבא: ${p.coming.name}, ${p.coming.from - ms(now()) < 864e5 ? 'ב-' + hm(p.coming.start) : 'ב-' + +p.coming.start.slice(8, 10) + '.' + +p.coming.start.slice(5, 7)}`].filter(Boolean).join('');

function screen() {
  const p = P = picture();
  news(p);
  if (!p.zones.length) return `<div class="wrap set"><h1>תמונת מצב</h1>${empty('עוד לא הוגדרו פיקודים', 'מוסיפים אותן בלשונית "זירות במפה" בקובץ הנתונים.')}</div>`;
  if (V.zone && !p.zones.some(z => z.name === V.zone)) V.zone = '';
  const z = p.zones.find(x => x.name === V.zone);
  if (V.part != null && !z?.sectors.some(s => s.part === V.part)) V.part = null;
  const s = z && V.part != null ? z.sectors.find(x => x.part === V.part) : z?.sectors.length === 1 ? z.sectors[0] : null, at = s?.id || '';
  const bad = V.wall ? [] : broken(), recent = V.wall ? [] : feed(p, 8, V.zone), tabs = [['', 'כל הפיקודים', !V.zone && !V.table, href()], ...p.zones.map(x => [x.name, x.name, V.zone === x.name, href(x.name), x.level, x.sectors.some(y => y.open.some(i => i.urgent))]), ...(V.wall ? [] : [[TABLE, 'טבלת סד"כ', V.table, '#/live/' + TABLE]])];
  const title = s ? s.full : z ? 'פיקוד ' + z.name : 'תמונת מצב';
  return `<div class="lv${V.wall ? ' wall' : ''}"><div class="ph"><div><h1>${esc(title)}</h1><p>${p.hasStage ? `<span class="phase">התרחיש בשלב ${LEVELS[p.stage]}</span>` : p.waiting ? '<span>קורא את התרחיש</span>' : p.scenario ? '<span class="phase">התרחיש עוד לא התחיל</span>' : ''}${clock(p) ? `<span>${esc(clock(p))}</span>` : ''}${V.wall && p.chain ? p.drops.filter(d => d.held).map(d => `<span>${esc(d.id)} ${esc(d.name)}: אצל החמ"ל הגדודי</span>`).join('') : ''}</p></div>
  <div class="act">${V.wall ? `<time>${hm(now())}</time><button class="ic" data-act="lv-wall" aria-label="יציאה מההקרנה" title="יציאה מההקרנה">${icon('x')}</button>` : `<button class="go" data-act="lv-new-inc" data-id="${esc(at)}">${icon('alert')}דיווח אירוע</button><button data-act="lv-new-force" data-id="${esc(at)}">${icon('plus')}הוספת כוח</button><button class="tv" data-act="lv-wall" title="תצוגה נקייה למסך גדול">${icon('screen')}הקרנה</button><button class="hp" data-act="lv-help" title="עזרה">${icon('help')}<span>עזרה</span></button>`}</div></div>
  ${bad.map(([t, c]) => `<p class="tnote err">בלשונית "${esc(t)}" חסרות העמודות: ${esc(c.join(', '))}. מה שנרשם בהן לא יישמר עד שיוחזרו.</p>`).join('')}
  <nav class="seg lvn" aria-label="פיקודים" data-keep="lvn">${tabs.map(([id, n, on, u, l, hot]) => `<a href="${esc(u)}"${on ? ' aria-current="page"' : ''}>${l == null ? '' : `<span class="l${l}">${bars(l)}</span>`}${esc(n)}${hot ? '<i class="hotdot" title="יש אירוע דחוף"></i>' : ''}</a>`).join('')}</nav>
  ${V.table ? forces(p) : `${z ? '' : tiles(p)}<div class="lvg${V.map ? '' : ' nomap'}"><aside><button class="txt mapt" data-act="lv-map" aria-expanded="${V.map}">${icon('map')}${V.map ? 'הסתרת המפה' : 'הצגת המפה'}</button><div id="lvm"></div>${recent.length ? `<section class="pn"><div class="hd"><h2>עדכונים אחרונים</h2></div><ul class="hist">${recent.map(x => `<li><div><a href="${esc(hrefOf(x.sector))}"><b>${esc(x.where)}</b></a><p>${esc(x.text)}</p></div><time>${esc(ago(x.at))}${x.by ? `<br>${esc(x.by)}` : ''}</time></li>`).join('')}</ul></section>` : ''}</aside>
  <div class="zs">${z || V.wall ? (z ? [z] : p.zones).map(zone).join('') : tasks(p) + chain(p) + overview(p)}</div></div>`}</div>`;
}

export const liveView = {
  want,
  enter([z, part]) {
    V.table = z === TABLE; V.zone = V.table ? '' : z || ''; V.part = part == null || part === '' ? null : part === WHOLE ? '' : part; V.done = V.all = false;
    if (V.table) wall(false);
  },
  html() {
    if (ready()) return screen();
    const m = missing(), bad = failed();
    if (m.length && status.state === 'ok') return setup();
    return bad || status.state === 'error' ? empty('תמונת המצב לא נטענה', bad || status.msg) : loading;
  },
  after() {
    if (!ready() || !P) return;
    if (tell.length) toast(tell.length === 1 ? tell[0] : `${tell[0]}, ועוד ${tell.length - 1}`, { bad: true });
    tell = [];
    const hold = $('#lvm');
    if (hold && V.map) mount(hold, P, V.zone, V.part, id => go(hrefOf(id)));
    if (V.wall) scale();
    tick();
  }
};

// ---------- הקרנה ----------
let lock = null;
/** מסך נקי למקרן: בלי תפריט וכפתורים, והכול מוקטן או מוגדל עד שנכנס בגובה המסך. */
function wall(on) {
  if (V.wall === on) return;
  V.wall = on; document.body.classList.toggle('wall', on);
  if (on) { V.map = true; document.documentElement.requestFullscreen?.().catch(() => {}); awake(); }
  else { lock?.release().catch(() => {}); lock = null; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
}
const awake = () => navigator.wakeLock?.request('screen').then(l => { if (V.wall) lock = l; else l.release(); }, () => {});
document.addEventListener('visibilitychange', () => { if (V.wall && !document.hidden) awake(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && V.wall) { wall(false); render(true); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && V.wall && !document.fullscreenElement && !$('#dlg').open) { wall(false); render(true); } });
addEventListener('resize', () => { if (V.wall) scale(); });
addEventListener('hashchange', () => { if (!location.hash.startsWith('#/live')) wall(false); });
let fit = { sig: '', n: 3, k: .5 };
function scale() {
  const box = $('.wall .zs');
  if (!box || innerWidth < 1001) return;
  const set = (n, k) => { box.style.columnCount = n; box.style.zoom = k; }, fits = (n, k) => { set(n, k); return box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1; };
  // אם כמות התוכן לא השתנתה והכול עדיין נכנס, הגודל נשאר. אחרת מחפשים כמה טורים נותנים את הכתב הגדול ביותר
  const sig = [innerWidth, innerHeight, V.zone, box.querySelectorAll('article,li,p').length].join();
  if (sig === fit.sig && fits(fit.n, fit.k)) return;
  let best = [3, .5];
  for (const n of [1, 2, 3, 4]) {
    let a = best[1], b = 1.8;
    if (!fits(n, a)) continue;
    for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (fits(n, m)) a = m; else b = m; }
    best = [n, a];
  }
  set(...best);
  fit = { sig, n: best[0], k: best[1] };
}

export function forgetLive() { wall(false); forget(); seen.clear(); primed = false; tell = []; P = null; Object.assign(V, { zone: '', part: null, table: false, q: '', kind: '', st: '' }); }
onStep(() => render(true));
act({
  'lv-wall': () => { wall(!V.wall); render(true); }, 'lv-help': help, 'lv-all': () => { V.all = !V.all; render(true); }, 'lv-done': () => { V.done = !V.done; render(true); }, 'lv-map': () => { V.map = !V.map; render(true); },
  'lv-build': async () => { building = true; render(true); await save(build(), 'הטבלאות מוכנות'); building = false; render(true); }
});
change({ 'lv-q': i => { V.q = i.value; render(true); }, 'lv-k': s => { V.kind = s.value; s.blur(); render(true); }, 'lv-s': s => { V.st = s.value; s.blur(); render(true); } });

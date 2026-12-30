// מפות החמ"לים: מפה גדודית עם בחירת זירות, ומפה פלוגתית שגזורה לפי הזירה של הפלוגה.
import { session, flowOn, flowRooms, call, get, status, onChange, warKey, LS } from './api.js';
import { $, $$, esc, icon, act, change, toast, open, loading } from './ui.js';
import { ROOMS } from './config.js';
import { createMap, tint, pale, bright } from './map.js';

export const roomName = id => { const f = flowOn() && id !== 'hq' && flowRooms().find(x => x.id === id); if (f) return f.kind === 'co' ? 'ק. אג"ם ' + f.name : f.name; const r = ROOMS.find(x => x[0] === id); return !r ? '' : r[0].length > 1 ? 'חמ"ל ' + r[1] : r[1]; };
let room = 'hq';

/** המפה נבנית פעם אחת וחיה מחוץ לציור של המסך, כדי שרענון לא יאפס אותה. */
const el = document.createElement('div');
el.className = 'mp';
el.innerHTML = `<div class="mp-map" dir="ltr" role="application" aria-label="מפה"></div><section class="mp-side" aria-label="פיקודים"></section>
<div class="mp-btns"><button data-act="mzoom" data-d="1" aria-label="התקרבות" title="התקרבות">${icon('plus')}</button><button data-act="mzoom" data-d="-1" aria-label="התרחקות" title="התרחקות">${icon('minus')}</button><button data-act="mhome" aria-label="חזרה לתצוגה המלאה" title="חזרה לתצוגה המלאה">${icon('target')}</button>${document.fullscreenEnabled ? `<button data-act="mfull" aria-label="מסך מלא" title="מסך מלא">${icon('full')}</button>` : ''}</div><div class="mp-msg" role="status"></div>`;
const side = $('.mp-side', el), msg = $('.mp-msg', el);
const narrow = () => matchMedia('(max-width:700px)').matches;
let map = null, making = null, broken = '', drawn = { room: '', sig: '', area: '' }, fold = narrow();
const views = {};     // איפה כל חמ"ל עצר, למעבר בין לשוניות
new ResizeObserver(() => { if (map && el.isConnected) map.map.invalidateSize({ pan: false }); }).observe(el);

// ---------- שכבות ----------
const data = () => get(warKey(room));
const SIDES = [['i', 'בישראל', 'שטח בישראל'], ['e', 'אויב', 'שטח האויב']];
/** הזירות כמו בגיליון. שורה בלי שם גזרה היא שטח של הזירה כולה. */
const zones = () => (data()?.zones || []).map((z, i) => {
  const parts = new Map();
  z.parts.forEach(p => parts.set(p.name, [...(parts.get(p.name) || []), ...p.areas]));
  return { name: z.name, color: tint(z.color, i), parts: [...parts].map(([name, areas]) => ({ name, areas })) };
});
/** מה שאפשר לסמן בנפרד: בכל גזרה, השטח שבישראל והשטח שמעבר לגבול. האויב בצבע הזירה, בהיר יותר. */
const bits = zs => zs.flatMap(z => {
  const own = z.parts.some(p => p.areas.some(map.home));
  return z.parts.flatMap(p => SIDES.map(([s]) => ({ id: [z.name, p.name, s].join('/'), z: z.name, p: p.name, s, color: s === 'e' && own ? pale(z.color) : z.color, areas: p.areas.filter(n => map.has(n) && map.home(n) === (s === 'i')) })).filter(b => b.areas.length));
});
const hidden = () => { try { return new Set(JSON.parse(LS.get('layers.' + room) || '[]')); } catch { return new Set(); } };
const hide = set => { LS.set('layers.' + room, set.size ? JSON.stringify([...set]) : ''); draw(); };
const areasOf = zs => zs.flatMap(z => z.parts.flatMap(p => p.areas));

function panel() {
  const zs = zones(), d = data();
  if (!d || !zs.length || !map) return '';
  const all = bits(zs), off = hidden(), lost = session.room ? [] : [...new Set(areasOf(zs).filter(n => !map.has(n)))];
  const attr = o => Object.entries(o).filter(x => x[1]).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  const box = (list, o, label) => {
    if (!list.length) return '<i></i>';
    const on = list.filter(b => !off.has(b.id)).length, c = o.z && list[0].color;
    return `<label class="bx"><input type="checkbox" id="mx-${esc([o.z, o.p, o.s].join('-'))}" data-ch="mset"${attr(o)}${c ? ` style="--c:${c}"${bright(c) ? ' class="dk"' : ''}` : ''}${on === list.length ? ' checked' : ''}${on && on < list.length ? ' data-half' : ''} aria-label="${esc(label)}"></label>`;
  };
  const cells = (list, o, name) => SIDES.map(([s, , long]) => box(list.filter(b => b.s === s), { ...o, s }, name + ', ' + long)).join('');
  const line = (cls, list, o, name, small) => `<li class="${cls}"><button class="nm" data-act="mrow"${attr(o)}>${esc(name)}${small ? `<small>${esc(small)}</small>` : ''}</button>${cells(list, o, name)}<button class="ic" data-act="mfit"${attr(o)} aria-label="התמקדות על ${esc(name)}" title="התמקדות על ${esc(name)}">${icon('target')}</button></li>`;
  const rows = zs.map(z => {
    const mine = all.filter(b => b.z === z.name), subs = z.parts.filter(p => p.name !== z.name && mine.some(b => b.p === p.name)), one = subs.length === 1 && z.parts.length === 1;
    return line('mz', mine, { z: z.name }, !d.all && zs.length === 1 ? 'כל הפיקוד' : z.name, one && subs[0].name) + (one ? '' : subs.map(p => line('mp-s', mine.filter(b => b.p === p.name), { z: z.name, p: p.name }, p.name)).join(''));
  }).join('');
  const list = all.length > 1 && `<div class="mp-c"><span>${d.all ? '<button class="txt" data-act="mall">הכול</button><button class="txt" data-act="mnone">ניקוי</button>' : ''}</span>${SIDES.map(([s, short, long]) => { const l = all.filter(b => b.s === s); return l.length ? `<span class="mp-hd"><small aria-hidden="true">${short}</small>${box(l, { s }, 'כל ' + long)}</span>` : '<i></i>'; }).join('')}<i></i></div><ul>${rows}</ul>`;
  const title = d.all ? 'בחירת פיקודים וזירות' : zs.map(z => 'פיקוד ' + z.name).join(', ');
  return `<div class="mp-h${list ? '' : ' solo'}" style="--z:${esc(zs[0].color)}">${d.all ? icon('layers') : '<i></i>'}<h2>${esc(title)}</h2>${list ? `<button class="ic" data-act="mfold" aria-expanded="${!fold}" aria-label="${fold ? 'פתיחת הרשימה' : 'סגירת הרשימה'}">${icon(fold ? 'down' : 'up')}</button>` : ''}</div>
  ${fold || !list ? '' : `<div class="mp-b">${list}${lost.length ? `<p class="err">אזורים שלא נמצאו במפה: ${esc(lost.join(', '))}</p>` : ''}</div>`}`;
}

function message() {
  const d = data(), staff = !session.room;
  if (broken) return ['המפה לא נטענה', broken, `<button data-act="mretry">ניסיון נוסף</button>`];
  if (d) return d.zones.length ? null : d.all ? ['עוד לא הוגדרו פיקודים', staff ? 'מוסיפים אותן בלשונית "זירות במפה".' : ''] : ['עוד לא נקבע פיקוד', staff ? 'משייכים לפלוגה פיקוד בלשונית "חמ"לים".' : 'המפה תופיע כאן כשהמנהלת תשייך פיקוד.'];
  if (status.code === 'version') return ['המפות עוד לא מחוברות לשרת', 'צריך להוסיף את הקובץ War לפרויקט של Google Apps Script ולפרוס גרסה חדשה. שאר האתר עובד כרגיל.'];
  if (status.state === 'error') return ['הפיקודים לא נטענו', status.msg];
  return ['', 'טוען את המפה'];
}

let shown = '';
/** מעדכן את הלוח ואת המפה לפי מה שיש עכשיו. נקרא בכל שינוי בנתונים, במסך או בבחירה. */
function draw() {
  if (!el.isConnected) return;
  const h = panel(), m = message(), f = side.contains(document.activeElement) ? document.activeElement : null;
  if (h !== shown) {
    const again = f && (f.id ? '#' + CSS.escape(f.id) : f.dataset.act && `[data-act="${f.dataset.act}"]${f.dataset.z ? `[data-z="${CSS.escape(f.dataset.z)}"]` : ''}${f.dataset.p ? `[data-p="${CSS.escape(f.dataset.p)}"]` : ''}`);
    side.innerHTML = shown = h; side.hidden = !h;
    $$('[data-half]', side).forEach(x => { x.indeterminate = true; });
    if (again) $(again, side)?.focus();
  }
  const mh = m ? `<div>${m[0] ? `<b>${esc(m[0])}</b>` : '<span class="spin"></span>'}<p>${esc(m[1])}</p>${m[2] || ''}</div>` : '';
  if (msg.innerHTML !== mh) msg.innerHTML = mh;
  if (!map) { make(); return; }
  const d = data(), all = d ? d.all : room.length > 1, zs = zones(), off = hidden();
  // השטח שבישראל מצויר אחרון, כדי שקו הגבול שלו יהיה למעלה
  const parts = bits(zs).filter(b => !off.has(b.id)).sort((a, b) => (a.s === 'i') - (b.s === 'i')).map(({ id, areas, color }) => ({ id, areas, color }));
  // המפה של פלוגה מוסתרת עד שידוע מה הגזרה שלה
  el.classList.toggle('wait', !all && !zs.length);
  const sig = JSON.stringify([all, parts]), area = all ? '' : areasOf(zs).join();
  if (drawn.room === room && drawn.sig === sig) return;
  // הגזרה של פלוגה השתנתה: גם התצוגה זזה אליה
  const moved = drawn.room !== room || drawn.empty || drawn.area !== area;
  if (drawn.room === room && drawn.area !== area) delete views[room];
  if (drawn.room && drawn.room !== room && !drawn.empty) views[drawn.room] = { c: map.map.getCenter(), z: map.map.getZoom() };
  drawn = { room, sig, area, empty: !d };
  if (moved) map.crop(all ? null : areasOf(zs), (d && views[room]) || 'fit');
  map.layers(parts);
}

async function make() {
  if (making || broken) return;
  making = createMap($('.mp-map', el));
  try { map = await making; } catch (e) { broken = navigator.onLine ? e.message : 'אין חיבור לאינטרנט'; console.warn(e); }
  making = null;
  shown = ''; draw();
}
onChange(draw);

const mount = () => { $('#mp').append(el); if (map) map.map.invalidateSize({ pan: false }); draw(); };
const HOLD = '<div id="mp"></div>';

/** מסך המפות של המנהלת: המפה שלה, ומה שכל חמ"ל אחר רואה. */
export const mapsView = {
  want: () => ({ tables: [], war: room }),
  enter([id]) { room = ROOMS.some(r => r[0] === id) ? id : 'hq'; },
  html: () => `<h1 class="vh">מפות</h1><div class="mbar"><nav class="seg" aria-label="חמ&quot;לים">${ROOMS.map(([id, n]) => `<a id="mt-${id}" href="#/maps/${id}"${id === room ? ' aria-current="page"' : ''}>${esc(n)}</a>`).join('')}</nav><div class="act end"><a class="btn" href="#/tables/data/${encodeURIComponent('זירות במפה')}">${icon('table')}<span>עריכת הפיקודים</span></a><button data-act="mpass">${icon('key')}<span>סיסמאות</span></button></div></div>${HOLD}`,
  after: mount
};
/** המפה של חמ"ל שנכנס עם הסיסמה שלו. */
export const roomView = { want: () => ({ tables: [], war: room }), enter() { room = session.room; }, html: () => `<h1 class="vh">המפה של ${esc(roomName(session.room))}</h1>${HOLD}`, after: mount };
/** יציאה: שום דבר מהחמ"ל הקודם לא נשאר על המסך. */
export function forget() { map?.map.remove(); map = null; broken = shown = ''; fold = narrow(); drawn = { room: '', sig: '', area: '' }; side.innerHTML = msg.innerHTML = ''; for (const k in views) delete views[k]; const m = $('.mp-map', el), n = m.cloneNode(false); n.className = 'mp-map'; m.replaceWith(n); }

const pick = ({ dataset: d }) => map ? bits(zones()).filter(b => (!d.z || b.z === d.z) && (!d.p || b.p === d.p) && (!d.s || b.s === d.s)) : [];
const set = (list, on) => { const h = hidden(); list.forEach(b => (on ? h.delete(b.id) : h.add(b.id))); hide(h); };
act({
  mzoom: b => map?.map.zoomIn(+b.dataset.d), mhome: () => map?.fit(null, true),
  // מתמקד במה שמסומן בשורה, ואם שום דבר לא מסומן, בכולה
  mfit: b => { const l = pick(b), off = hidden(), on = l.filter(x => !off.has(x.id)); if (l.length) map.fit((on.length ? on : l).flatMap(x => x.areas), true); if (narrow()) { fold = true; draw(); } },
  mrow: b => { const l = pick(b), off = hidden(); set(l, l.some(x => off.has(x.id))); },
  mfold: () => { fold = !fold; draw(); }, mretry: () => { broken = ''; draw(); },
  mall: () => hide(new Set()), mnone: b => set(pick(b), false),
  mfull: () => (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen()).catch(() => {}),
  mpass: passwords
});
change({ mset: b => set(pick(b), b.checked) });

// ---------- סיסמאות ----------
const copy = async (text, what) => { try { await navigator.clipboard.writeText(text); toast(what); } catch { toast('ההעתקה נחסמה בדפדפן. אפשר לסמן ולהעתיק ידנית', { bad: true }); } };
const linkOf = id => location.origin + location.pathname + '#/room/' + id;

async function passwords() {
  const d = open('סיסמאות החמ"לים', `<div id="pw">${loading}</div>`, true), box = $('#pw', d);
  let list = [], edit = '';
  const paint = () => {
    box.innerHTML = `<p class="mute">כל סיסמה פותחת רק את המפה ואת המשימות של אותו חמ"ל. חמ"ל מנהלת נכנס עם סיסמת הסגל ורואה הכול.</p><ul class="pw">${list.map(r => `<li><b>${esc(roomName(r.id))}</b>${edit === r.id
      ? `<form data-id="${r.id}"><input id="pw-n" dir="ltr" minlength="8" maxlength="40" placeholder="ריק: סיסמה אקראית" aria-label="סיסמה חדשה ל${esc(roomName(r.id))}" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="go">שמירה</button><button type="button" class="txt" data-x>ביטול</button><small>מי שמחובר עם הסיסמה הקודמת ינותק.</small></form>`
      : `<code dir="ltr">${esc(r.password)}</code><span class="act"><button data-c="${r.id}">${icon('copy')}העתקה</button><button data-l="${r.id}">${icon('link')}קישור</button><button data-e="${r.id}">החלפה</button></span>`}</li>`).join('')}</ul>`;
    const row = id => list.find(r => r.id === id);
    $$('[data-c]', box).forEach(b => { b.onclick = () => copy(row(b.dataset.c).password, 'הסיסמה הועתקה'); });
    $$('[data-l]', box).forEach(b => { b.onclick = () => copy(linkOf(b.dataset.l), 'הקישור לכניסה הועתק'); });
    $$('[data-e]', box).forEach(b => { b.onclick = () => { edit = b.dataset.e; paint(); $('#pw-n', box).focus(); }; });
    const f = $('form', box);
    if (!f) return;
    $('[data-x]', f).onclick = () => { edit = ''; paint(); };
    f.onsubmit = async e => {
      e.preventDefault();
      const go = $('.go', f); go.disabled = true; go.textContent = 'שומר';
      try { const id = f.dataset.id, value = $('#pw-n', f).value.trim(), fresh = /\d$/.test(id) ? await call('flow.passwords', { set: id, value }) : await call('war.password', { room: id, value }); list = list.map(x => fresh.find(y => y.id === x.id) || x); edit = ''; paint(); toast('הסיסמה הוחלפה'); } catch (x) { go.disabled = false; go.textContent = 'שמירה'; toast(x.message, { bad: true }); }
    };
  };
  // הסיסמאות של עשר הזירות נשמרות בקובץ Flow, ושל השאר בקובץ War
  try {
    const [a, b] = await Promise.all([call('war.rooms'), flowOn() ? call('flow.passwords') : []]), ar = id => b.filter(r => r.id[0] === id && id.length === 1);
    list = a.flatMap(r => [r, ...ar(r.id)]); paint();
  } catch (e) { box.innerHTML = `<div class="empty"><b>הסיסמאות לא נטענו</b><p>${esc(e.code === 'version' ? 'צריך להוסיף את הקובץ War לפרויקט של Google Apps Script ולפרוס גרסה חדשה.' : e.message)}</p></div>`; }
}

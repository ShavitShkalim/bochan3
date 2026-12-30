// כניסה, ניווט וציור המסך.
import { session, flowOn, flowRooms, ping, call, watch, start, stop, refresh, onChange, status, loaded, LS } from './api.js';
import { $, $$, esc, icon, act, open, close, toast, face, options, now, hm } from './ui.js';
import { home } from './home.js';
import { board, dragging, list, wants } from './board.js';
import { schedule } from './schedule.js';
import { tablesView, editing } from './tables.js';
import { filesView } from './files.js';
import { mapsView, roomView, roomName, forget } from './maps.js';
import { drillView, quiet as quietStaff } from './drill.js';
import { dutyView, quiet as quietDuty } from './duty.js';
import { liveView, forgetLive } from './live.js';
import { flowView, quietFlow, fullName } from './flow.js';
import { ROOMS } from './config.js';

const ROUTES = { '': [home, 'מבט על', 'home'], live: [liveView, 'תמונת מצב', 'live'], events: [drillView, 'אירועים', 'drop'], tasks: [board, 'משימות', 'board'], schedule: [schedule, 'לו"ז', 'time'], maps: [mapsView, 'מפות', 'map'], tables: [tablesView, 'טבלאות', 'table'], files: [filesView, 'קבצים', 'files'] };
/** חמ"ל שנכנס עם הסיסמה שלו רואה רק את המשימות ואת המפה שלו. גם השרת לא נותן לו יותר מזה. */
const ROOM_ROUTES = { '': [dutyView, 'משימות', 'board'], map: [roomView, 'מפה', 'map'] };
const FLOW_ROUTES = { '': [flowView, 'הודעות', 'board'], map: [roomView, 'מפה', 'map'] };
const routes = () => session.room ? (flowOn() ? FLOW_ROUTES : ROOM_ROUTES) : ROUTES;
const main = $('#main');
let route = '', last = '', inside = false;

export const go = h => { if (location.hash === h) onHash(); else location.hash = h; };
const view = () => routes()[route][0];

// עדכון שמגיע באמצע לחיצה מחליף את הכפתור שמתחת לאצבע, והלחיצה הולכת לאיבוד. לכן מחכים לסופה
let pressed = -1e9, owed = 0;
document.addEventListener('pointerdown', () => { pressed = performance.now(); }, true);
document.addEventListener('click', () => { pressed = -1e9; }, true);

/** מצייר רק אם משהו השתנה, ושומר על מיקוד, על טקסט שעוד לא נשלח ועל מיקום הגלילה. */
export function render(force) {
  if (!inside) return;
  head();
  clearTimeout(owed);
  if (performance.now() - pressed < 700) { owed = setTimeout(render, 200, force); return; }
  const a = document.activeElement;
  if (dragging || editing || (force !== true && a?.tagName === 'SELECT' && main.contains(a))) return;
  const html = view().html();
  if (html === last && force !== true) return;
  const first = last === '', focus = main.contains(a) && a.id ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
  const drafts = $$('[data-draft]', main).map(x => [x.id, x.value]), pos = $$('[data-keep]', main).map(x => [x.dataset.keep, x.scrollLeft, x.scrollTop]);
  main.innerHTML = last = html;
  drafts.forEach(([id, v]) => { const x = document.getElementById(id); if (x && v) x.value = v; });
  pos.forEach(([k, l, t]) => { const x = $(`[data-keep="${k}"]`, main); if (x) { x.scrollLeft = l; x.scrollTop = t; } });
  if (focus) { const x = document.getElementById(focus.id); if (x) { x.focus({ preventScroll: true }); try { x.setSelectionRange(focus.s, focus.e); } catch { /* לא שדה טקסט */ } } }
  view().after?.(first);
}

// ---------- תפריט המסכים ----------
const top = $('#top'), burger = $('#menu');
/** פותח או סוגר את התפריט. לחמ"ל יש שני מסכים, והם תמיד גלויים בראש הדף. לכן אצלו הכפתור מוסתר. */
function menu(on) {
  if (!on && $('#nav').contains(document.activeElement)) burger.focus();
  top.classList.toggle('open', on);
  burger.setAttribute('aria-expanded', on);
  burger.innerHTML = icon(on ? 'x' : 'menu');
}
menu(false);
// לחיצה על הכפתור מחליפה מצב. כל לחיצה אחרת בראש הדף, על קישור או על הרקע הכהה, סוגרת
top.onclick = e => menu(!!e.target.closest('#menu') && !top.classList.contains('open'));
top.addEventListener('focusout', e => { if (e.relatedTarget && !top.contains(e.relatedTarget)) menu(false); });
addEventListener('keydown', e => { if (e.key === 'Escape' && top.classList.contains('open')) { menu(false); burger.focus(); } });

let nav = '';
function head() {
  const tabs = Object.entries(routes());
  const links = (session.room ? `<b>${esc(roomName(session.room))}</b>` : '') + (tabs.length > 1 ? tabs.map(([r, [, n, i]]) => `<a href="#/${r}"${r === route ? ' aria-current="page"' : ''}>${icon(i)}<span>${n}</span></a>`).join('') : '');
  // נכתב רק כשהשתנה, כדי שרענון הנתונים לא יאפס מיקוד בתוך תפריט פתוח
  if (links !== nav) $('#nav').innerHTML = nav = links;
  const s = $('#sync'), at = status.at ? hm(now()) : '';
  s.className = status.saving ? 'busy' : status.state;
  const text = status.saving ? 'שומר' : status.state === 'error' ? status.msg : status.state === 'ok' ? 'מסונכרן' : 'מתחבר';
  if (s.textContent !== text) s.textContent = text;
  s.title = at ? 'קריאה אחרונה מהגיליונות: ' + new Date(status.at).toLocaleTimeString('he-IL') : '';
  $('#me').innerHTML = session.room ? `${icon('out')}<span>יציאה</span>` : `${face(session.who)}<span>${esc(session.who || 'מי אני')}</span>`;
}

function onHash() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  if (!inside) { if (parts[0] === 'room') login('', parts[1]); return; }
  if (parts[0] === 'room' && !session.room) return location.replace('#/maps/' + parts[1]);
  const changed = route !== parts[0];
  route = Object.hasOwn(routes(), parts[0]) ? parts[0] : '';
  view().enter?.(parts.slice(1));
  document.title = (session.room ? roomName(session.room) + ' · ' : route ? ROUTES[route][1] + ' · ' : '') + 'בוחן 3';
  if (changed) { last = ''; scrollTo(0, 0); }
  render(changed);
  refresh();
}
addEventListener('hashchange', () => { close(); menu(false); onHash(); });
// חמ"ל מקבל את המשימות בכל מסך, כדי שהתראה תגיע גם מעל המפה
watch(() => { const w = view().want(); return !session.room ? w : flowOn() ? { ...w, flow: true, alert: true } : { ...w, tasks: true, alert: true }; });
onChange(() => { if (status.state === 'auth') return login('הסיסמה הוחלפה. צריך להיכנס מחדש', session.room || 'hq'); render(); });
setInterval(() => { if (inside && !document.hidden) render(); }, 30000);

// ---------- כניסה ----------
const all = () => flowOn() ? flowRooms().map(r => [r.id, r.name]) : ROOMS, known = id => all().some(r => r[0] === id) && id;
/** כשהשרת מכיר כניסה לכל זירה: שורה לכל פיקוד, ובה ק. אג"ם ושתי הזירות. */
const radio = (id, n, tab) => `<label><input type="radio" name="room" value="${id}"${id === tab ? ' checked' : ''}><span>${esc(n)}</span></label>`;
const doors = tab => flowOn() ? flowRooms().filter(r => r.kind === 'hq' || r.kind === 'bn').map(r => radio(r.id, r.kind === 'bn' ? 'גדודי (מטכ"ל)' : r.name, tab)).join('') + flowRooms().filter(r => r.kind === 'co').map(c => `<b>${esc(fullName(c.id))}</b>${radio(c.id, 'ק. אג"ם', tab)}${flowRooms().filter(r => r.up === c.id).map(r => radio(r.id, r.short, tab)).join('')}`).join('') : ROOMS.map(([id, n]) => radio(id, n, tab)).join('');
function login(msg = '', tab) {
  tab = known(tab) || known(location.hash.match(/^#\/room\/(\w+)/)?.[1]) || known(LS.get('tab')) || 'hq';
  inside = false; stop(); forget(); forgetLive(); quietStaff(); quietDuty(); quietFlow(); last = ''; session.password = ''; session.room = '';
  document.body.classList.remove('room'); document.title = 'בוחן 3';
  status.state = 'idle';
  menu(false); top.hidden = true;
  main.innerHTML = `<div class="login"><form id="lgn"><img src="img/logo.png" alt="גדוד אלון" width="120" height="120"><h1>בוחן 3</h1>
  <fieldset class="rooms${flowOn() ? ' many' : ''}"><legend>לאיזה חמ"ל נכנסים?</legend>${doors(tab)}</fieldset>
  ${session.fixedUrl ? '' : `<label for="in-u">כתובת החיבור</label><input id="in-u" dir="ltr" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(session.url)}" required>`}
  <label for="in-p" id="in-l"></label><input id="in-p" type="password" autocomplete="current-password" required>
  <p class="err" role="alert">${esc(msg)}</p><button class="go">כניסה</button></form></div>`;
  const chosen = () => $('[name=room]:checked', main).value, label = () => { $('#in-l').textContent = chosen() === 'hq' ? 'סיסמת הסגל' : 'הסיסמה של ' + roomName(chosen()); };
  label();
  $$('[name=room]', main).forEach(r => { r.onchange = () => { label(); $('.err', main).textContent = ''; $('#in-p').value = ''; }; });
  $('#lgn').onsubmit = async e => {
    e.preventDefault();
    const id = chosen(), b = $('.go', main), er = $('.err', main);
    if (!session.fixedUrl) {
      const u = $('#in-u').value.trim();
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) && !u.startsWith(location.origin + '/')) { er.textContent = 'הכתובת צריכה להתחיל ב-script.google.com ולהסתיים ב-/exec.'; return; }
      session.url = u;
    }
    session.password = $('#in-p').value.trim(); b.disabled = true; b.textContent = 'בודק'; er.textContent = '';
    try {
      await (id === 'hq' ? call('hello') : call(flowOn() ? 'flow.hello' : 'war.hello', { room: id }));
      session.room = id === 'hq' ? '' : id; LS.set('tab', id); enter();
    } catch (x) { session.password = ''; b.disabled = false; b.textContent = 'כניסה'; er.textContent = x.message; }
  };
  $(session.fixedUrl || session.url ? '#in-p' : '#in-u').focus();
  if (session.url) ping().then(diff => { if (diff && !inside && $('#lgn') && !$('#in-p').value && !$('.go', main).disabled) login(msg, tab); });
}

async function enter() {
  inside = true; top.hidden = false; route = '\u0001';
  document.body.classList.toggle('room', !!session.room);
  if (session.room && !Object.hasOwn(routes(), location.hash.replace(/^#\/?/, ''))) history.replaceState(null, '', '#/');
  start(); onHash();
  ping().then(diff => { if (diff && inside) { last = ''; onHash(); } });
  if (!session.who && !session.room) who();
}

/** השם נשמר בדפדפן ונרשם ביומן השינויים. */
async function who() {
  for (let i = 0; i < 40 && !loaded(wants[1].join('|')); i++) await new Promise(r => setTimeout(r, 250));
  const names = list('owner');
  const d = open('מי משתמש באתר?', `<form id="wf"><p class="mute">השם נרשם ליד כל שינוי, כדי שכולם יידעו מי עדכן.</p><div class="chips">${names.map(n => `<button type="button" class="chip" data-w="${esc(n)}" aria-pressed="${n === session.who}">${esc(n)}</button>`).join('')}</div>
  <label for="w-n">שם אחר</label><input id="w-n" maxlength="40" value="${names.includes(session.who) ? '' : esc(session.who)}" autocomplete="name"><div class="act"><button class="go">שמירה</button><button type="button" class="txt end" id="w-out">יציאה מהאתר</button></div></form>`);
  const set = n => { if (!n) return; session.who = n; close(); render(true); };
  $$('[data-w]', d).forEach(b => { b.onclick = () => set(b.dataset.w); });
  $('#wf', d).onsubmit = e => { e.preventDefault(); set($('#w-n', d).value.trim()); };
  $('#w-out', d).onclick = () => { session.who = ''; close(); login('', 'hq'); };
}
act({ me: () => session.room ? login('', session.room) : who() });

if (session.url && session.password) enter(); else login();

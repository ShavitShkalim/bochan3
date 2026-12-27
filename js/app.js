// כניסה, ניווט וציור המסך.
import { session, call, watch, start, stop, refresh, onChange, status, table, loaded } from './api.js';
import { $, $$, esc, icon, act, open, close, toast, face, options, now, hm } from './ui.js';
import { home } from './home.js';
import { board, dragging, list, wants } from './board.js';
import { schedule } from './schedule.js';
import { tablesView, editing } from './tables.js';
import { filesView } from './files.js';

const ROUTES = { '': [home, 'מבט על', 'home'], tasks: [board, 'משימות', 'board'], schedule: [schedule, 'לו"ז', 'time'], tables: [tablesView, 'טבלאות', 'table'], files: [filesView, 'קבצים', 'files'] };
const main = $('#main');
let route = '', last = '', inside = false;

export const go = h => { if (location.hash === h) onHash(); else location.hash = h; };
const view = () => ROUTES[route][0];

/** מצייר רק אם משהו השתנה, ושומר על מיקוד, על טקסט שעוד לא נשלח ועל מיקום הגלילה. */
export function render(force) {
  if (!inside) return;
  head();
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

function head() {
  $('#nav').innerHTML = Object.entries(ROUTES).map(([r, [, n, i]]) => `<a href="#/${r}"${r === route ? ' aria-current="page"' : ''}>${icon(i)}<span>${n}</span></a>`).join('');
  const s = $('#sync'), at = status.at ? hm(now()) : '';
  s.className = status.saving ? 'busy' : status.state;
  const text = status.saving ? 'שומר' : status.state === 'error' ? status.msg : status.state === 'ok' ? 'מסונכרן' : 'מתחבר';
  if (s.textContent !== text) s.textContent = text;
  s.title = at ? 'קריאה אחרונה מהגיליונות: ' + new Date(status.at).toLocaleTimeString('he-IL') : '';
  $('#me').innerHTML = `${face(session.who)}<span>${esc(session.who || 'מי אני')}</span>`;
}

function onHash() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  const changed = route !== parts[0];
  route = ROUTES[parts[0]] ? parts[0] : '';
  if (!inside) return;
  view().enter?.(parts.slice(1));
  document.title = (route ? ROUTES[route][1] + ' · ' : '') + 'בוחן 3';
  if (changed) { last = ''; scrollTo(0, 0); }
  render(changed);
  refresh();
}
addEventListener('hashchange', () => { close(); onHash(); });
watch(() => { const w = view().want(); return { ...w, tables: w.tables }; });
onChange(() => { if (status.state === 'auth') return login('הסיסמה הוחלפה. צריך להיכנס מחדש'); render(); });
setInterval(() => { if (inside && !document.hidden) render(); }, 30000);

// ---------- כניסה ----------
function login(msg = '') {
  inside = false; stop(); last = '';
  status.state = 'idle';
  $('#top').hidden = true;
  main.innerHTML = `<div class="login"><form id="lgn"><img src="icon.svg" alt="" width="64" height="64"><h1>בוחן 3</h1><p>משימות, לו"ז וטבלאות של צוות הבוחן.</p>
  ${session.fixedUrl ? '' : `<label for="in-u">כתובת החיבור</label><input id="in-u" dir="ltr" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(session.url)}" required>`}
  <label for="in-p">סיסמה</label><input id="in-p" type="password" autocomplete="current-password" required>
  <p class="err" role="alert">${esc(msg)}</p><button class="go">כניסה</button></form></div>`;
  $('#lgn').onsubmit = async e => {
    e.preventDefault();
    const b = $('.go', main), er = $('.err', main);
    if (!session.fixedUrl) {
      const u = $('#in-u').value.trim();
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) && !u.startsWith(location.origin + '/')) { er.textContent = 'הכתובת צריכה להתחיל ב-script.google.com ולהסתיים ב-/exec.'; return; }
      session.url = u;
    }
    session.password = $('#in-p').value.trim(); b.disabled = true; b.textContent = 'בודק'; er.textContent = '';
    try { await call('hello'); enter(); } catch (x) { session.password = ''; b.disabled = false; b.textContent = 'כניסה'; er.textContent = x.message; }
  };
  $(session.fixedUrl || session.url ? '#in-p' : '#in-u').focus();
}

async function enter() {
  inside = true; $('#top').hidden = false; route = '\u0001';
  start(); onHash();
  if (!session.who) who();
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
  $('#w-out', d).onclick = () => { session.password = ''; session.who = ''; close(); login(); };
}
act({ me: who });

if (session.url && session.password) enter(); else login();

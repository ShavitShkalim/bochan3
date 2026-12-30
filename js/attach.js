// קבצים שחמ"ל מצרף להגשה: בחירה, גרירה או הדבקה, ושליחה לדרייב רגע לפני ההגשה עצמה.
import { session, call, get, TASKS } from './api.js';
import { $, esc, icon, act, toast, hm, now } from './ui.js';
import { render } from './app.js';

const MB = 1048576, boxes = new Map();      // לכל משימה: מה צורף ועוד לא הוגש, ומה הוסר מההגשה הקודמת
/** המגבלות מגיעות מהשרת. שרת שעוד לא תומך בקבצים לא שולח אותן, ואז אין צירוף. */
const limits = () => get(TASKS)?.upload;
const box = id => boxes.get(id) || boxes.set(id, { add: [], off: new Set(), busy: '' }).get(id);
const kept = r => (r.files || []).filter(f => !boxes.get(r.id)?.off.has(f.key));
const size = n => n < MB ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / MB).toFixed(1) + ' MB';

/** כל הקבצים שייכנסו להגשה, ישנים וחדשים. */
export const attached = r => [...kept(r), ...(boxes.get(r.id)?.add || [])];
/** האם הקבצים שונים ממה שכבר הוגש. */
export const touched = r => !!boxes.get(r.id) && (boxes.get(r.id).add.length > 0 || kept(r).length !== (r.files || []).length);
export const busy = id => boxes.get(id)?.busy || '';
export const clear = id => { if (id) boxes.delete(id); else boxes.clear(); };

const STATE = { up: '<span class="spin" role="img" aria-label="נשלח"></span>', ok: '<span class="up1">נשלח</span>', bad: '<span class="up0">לא נשלח</span>' };
export function attach(r) {
  if (!limits()) return '';
  const id = esc(r.id), b = boxes.get(r.id), off = b?.busy ? ' disabled' : '';
  const li = (name, info, data) => `<li>${icon('doc')}<bdi>${esc(name)}</bdi>${info}<button type="button" class="ic" data-act="fdel" data-id="${id}" ${data}${off} aria-label="הסרת ${esc(name)}">${icon('x')}</button></li>`;
  const all = kept(r).map(f => li(f.name, '<small>הוגש קודם</small>', `data-key="${esc(f.key)}"`)).concat((b?.add || []).map(f => li(f.name, f.file ? `<small dir="ltr">${size(f.file.size)}</small>${STATE[f.state] || ''}` : `<small>${esc(f.from)}</small>`, `data-n="${f.n}"`)));
  return `<div class="att">${all.length ? `<ul class="fl">${all.join('')}</ul>` : ''}<button type="button" class="pick" data-act="fpick" data-id="${id}"${off}>${icon('clip')}צירוף קבצים</button><small class="mute"><span class="pc">אפשר גם לגרור לכאן קבצים או להדביק צילום מסך. </span>עד ${limits().mb} MB לקובץ.</small></div>`;
}

// ---------- צירוף ----------
let n = 0, target = '';
// שדה אחד קבוע מחוץ למסך: עדכון שמצייר את המסך מחדש בזמן שחלון הבחירה פתוח לא מאבד את הבחירה
const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, hidden: true });
input.id = 'fup';
document.body.append(input);
input.onchange = () => { add(target, [...input.files]); input.value = ''; };

function add(id, files) {
  const r = get(TASKS)?.rows.find(x => x.id === id), lim = limits();
  if (!r || !lim || !files.length || busy(id)) return;
  const b = box(id), no = [];
  for (const file of files) {
    if (b.add.some(f => f.file?.name === file.name && f.file.size === file.size && f.file.lastModified === file.lastModified)) continue;
    if (attached(r).length >= lim.max) { no.push(`אפשר לצרף עד ${lim.max} קבצים`); break; }
    if (!file.size) { no.push(`${file.name}: הקובץ ריק, או שזאת תיקייה`); continue; }
    if (file.size > lim.mb * MB) { no.push(`${file.name}: גדול מ-${lim.mb} MB. אפשר להעלות אותו לדרייב ולהדביק קישור`); continue; }
    b.add.push({ n: ++n, file, name: file.name, state: '', key: '' });
  }
  render();
  if (no.length) toast(no.slice(0, 2).join('. '), { bad: true });
}
/** קבצים שכבר בדרייב, למשל מהגשה של פלוגה. הם מצטרפים להגשה בלי לעלות שוב. מחזיר כמה נוספו. */
export function include(r, files) {
  const lim = limits(), have = new Set(attached(r).map(f => f.key)), add = files.filter(f => !have.has(f.key));
  if (!lim || busy(r.id) || !add.length) return 0;
  const room = lim.max - attached(r).length, b = box(r.id);
  add.slice(0, room).forEach(f => { if ((r.files || []).some(x => x.key === f.key)) b.off.delete(f.key); else b.add.push({ n: ++n, name: f.name, key: f.key, from: f.from, state: '' }); });
  render();
  if (add.length > room) toast(`אפשר לצרף עד ${lim.max} קבצים, ולכן לא כולם נוספו`, { bad: true });
  return Math.min(add.length, room);
}
act({
  fpick: b => { target = b.dataset.id; input.click(); },
  fdel: b => { const x = box(b.dataset.id); if (x.busy) return; if (b.dataset.key) x.off.add(b.dataset.key); else x.add = x.add.filter(f => f.n !== +b.dataset.n); render(); }
});

// ---------- גרירה והדבקה ----------
const has = e => session.room && [...(e.dataTransfer?.types || [])].includes('Files');
const spot = e => e.target.closest?.('.job')?.querySelector('[data-submit=hand]')?.closest('.job');
const glow = el => { const was = $('.job.over'); if (was !== el) { was?.classList.remove('over'); el?.classList.add('over'); } };
// גם מחוץ לכרטיס: בלי זה, קובץ שנשמט ליד הטופס נפתח בדפדפן במקום האתר
document.addEventListener('dragover', e => { if (!has(e)) return; e.preventDefault(); const j = limits() && spot(e); e.dataTransfer.dropEffect = j ? 'copy' : 'none'; glow(j); });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) glow(null); });
document.addEventListener('drop', e => { if (!has(e)) return; e.preventDefault(); glow(null); const j = spot(e); if (j) add(j.dataset.id, [...e.dataTransfer.files]); });
document.addEventListener('paste', e => {
  const x = e.target.closest?.('[data-in=hdraft]'), files = [...(e.clipboardData?.files || [])];
  // הדבקה מ-Word או מ-Excel מביאה גם טקסט וגם תמונה שלו. במקרה כזה הטקסט הוא מה שרצו
  if (!x || !files.length || !limits() || e.clipboardData.getData('text/plain')) return;
  e.preventDefault();
  add(x.dataset.id, files.map(f => f.name === 'image.png' ? new File([f], `צילום מסך ${hm(now()).replace(':', '-')}.png`, { type: f.type, lastModified: ++n }) : f));
});

// ---------- שליחה ----------
const b64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.slice(f.result.indexOf(',') + 1)); f.onerror = () => no(new Error('הקובץ לא נקרא. ייתכן שהוא נמחק או השתנה')); f.readAsDataURL(blob); });
async function send(id, f) {
  const data = await b64(f.file), sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)));
  const body = { room: session.room, id, name: f.name, type: f.file.type, hash: [...sum].map(x => x.toString(16).padStart(2, '0')).join(''), data };
  // השרת מזהה קובץ שכבר הגיע, ולכן ניסיון נוסף אחרי ניתוק לא יוצר עותק
  try { return await call('war.upload', body, 330000); } catch (e) { if (e.code !== 'net' && e.code !== 'busy') throw e; await new Promise(r => setTimeout(r, 1500)); return call('war.upload', body, 330000); }
}
/** שולח את מה שעוד לא נשלח ומחזיר את כל הקבצים של ההגשה. אם קובץ נכשל, מה שכבר עבר לא נשלח שוב. */
export async function upload(r) {
  if (!limits()) return null;
  const b = box(r.id), todo = b.add.filter(f => !f.key);
  try {
    for (const [i, f] of todo.entries()) {
      b.busy = todo.length > 1 ? `שולח קובץ ${i + 1} מתוך ${todo.length}` : 'שולח את הקובץ'; f.state = 'up'; render();
      try { Object.assign(f, await send(r.id, f), { state: 'ok' }); } catch (e) { f.state = 'bad'; throw Object.assign(new Error(`${f.name} לא נשלח. ${e.message}`), { code: e.code }); }
    }
  } finally { b.busy = ''; render(); }
  return [...new Map(attached(r).map(f => [f.key, { name: f.name, key: f.key }])).values()];
}
addEventListener('beforeunload', e => { if (session.room && [...boxes.values()].some(b => b.add.some(f => f.file))) e.preventDefault(); });

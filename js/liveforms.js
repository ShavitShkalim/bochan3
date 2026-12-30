// הטפסים של תמונת המצב: עדכון גזרה, דיווח אירוע, כוח ותפקיד בחמ"ל.
import { $, $$, esc, icon, act, change, save, open, close, twice, toast, options, now } from './ui.js';
import { tab, rowOf, stamp, picture, roles, idOf, LEVELS, URGENCY, URGENT, INC, CLOSED, KINDS, FORCE, POST } from './sectors.js';
import { bars, pick, spot, like, loadedMap, dragged } from './livemap.js';

/** שומר רק את מה שהשתנה בטופס, על השורה כמו שהיא עכשיו, כדי לא לדרוס עדכון של מישהו אחר. */
function put(k, id, was, o) {
  const t = tab(k);
  if (!t) return Promise.reject(new Error('הטבלה עוד לא נטענה'));
  if (!id) return t.add({ ...o, ...stamp() });
  const row = rowOf(k, id), diff = Object.fromEntries(Object.entries(o).filter(([n, v]) => String(v) !== String(was[n] ?? '')));
  if (!row) return Promise.reject(new Error('השורה כבר לא קיימת. אולי מישהו מחק אותה'));
  return Object.keys(diff).length ? t.update(row, { ...diff, ...stamp() }) : Promise.resolve();
}
/** שורה עם מזהה קבוע (גזרה או תפקיד): מעדכן אם היא קיימת, ואחרת מוסיף אותה. */
function set(k, id, was, o, fixed) {
  const t = tab(k);
  if (!t) return Promise.reject(new Error('הטבלה עוד לא נטענה'));
  // שורה שעוד נשמרת אין לה מספר, ואז השרת מוצא אותה לפי המזהה
  const row = was.row?.r && t.rows.find(r => r.r === was.row.r && t.val(r, 'מזהה') === t.val(was.row, 'מזהה'));
  return row ? t.update(row, { ...o, ...stamp() }) : t.upsert('מזהה', { 'מזהה': id, ...fixed, ...o, ...stamp() });
}
function drop(k, id, what) {
  const t = tab(k), row = rowOf(k, id);
  if (!row) return;
  close();
  save(t.remove(row), what, { undo: () => save(tab(k).add(Object.fromEntries(row.v.map((x, i) => ['#' + i, x]))), 'השורה חזרה') });
}
const find = (list, id) => list.find(x => x.id === id);

// ---------- חלקים משותפים ----------
const seg = (name, list, cur, label = x => esc(x)) => `<div class="seg full">${list.map(([v, n]) => `<label><input type="radio" name="${name}" value="${esc(v)}"${v === cur ? ' checked' : ''}><span>${label(n, v)}</span></label>`).join('')}</div>`;
const pairs = l => l.map(x => [x, x]);
const val = (d, name) => $(`[name="${name}"]:checked`, d)?.value ?? '';
const sectorPick = (p, id) => `<label for="lf-s">זירה</label><select id="lf-s" required>${p.sectors.some(s => s.id === id) || p.zones.some(z => z.name === id) ? '' : '<option value="" disabled selected>בחירת זירה</option>'}${p.zones.map(z => z.sectors.length === 1 ? `<option value="${esc(z.sectors[0].id)}"${z.sectors[0].id === id ? ' selected' : ''}>${esc(z.sectors[0].full)}</option>` : `<optgroup label="פיקוד ${esc(z.name)}">${(z.sectors.some(s => !s.part) ? z.sectors : [{ id: z.name, label: 'כל הפיקוד' }, ...z.sectors]).map(s => `<option value="${esc(s.id)}"${s.id === id ? ' selected' : ''}>${esc(z.name)}: ${esc(s.label)}</option>`).join('')}</optgroup>`).join('')}</select>`;
/** מזהה של גזרה בחזרה לזירה ולגזרה. שם זירה יכול להכיל לוכסן, ולכן מחפשים ולא מפצלים. */
const whereOf = (p, id) => { const s = find(p.sectors, id); return { 'זירה': s ? s.zone : id, 'גזרה': s ? s.part : '' }; };
const placeField = x => `<label for="lf-p">מיקום</label><div class="lf-pl"><input id="lf-p" maxlength="120" value="${esc(x.place)}" list="lf-l" data-in="lf-place" autocomplete="off" placeholder="שם יישוב, או סימון על המפה"><button type="button" id="lf-m">${icon('pin')}סימון על המפה</button></div><datalist id="lf-l"></datalist><p class="lf-at mute" id="lf-at" role="status"></p>`;
const foot = (go, x, del) => `<div class="act"><button class="go">${go}</button><button type="button" data-act="close">ביטול</button>${x ? `<button type="button" class="txt end" id="lf-x">${icon('trash')}${del}</button>` : ''}</div>`;
const by = x => x?.at ? `<p class="mute lf-by">עודכן ${esc(x.at.slice(0, 10) === now().slice(0, 10) ? 'ב-' + x.at.slice(11) : x.at)}${x.by ? ', ' + esc(x.by) : ''}</p>` : '';

let point = null;
/** אומר למלא הטופס אם המקום שכתב מוכר למפה. */
function where() {
  const p = $('#lf-at'), t = $('#lf-p')?.value.trim() ?? '';
  if (!p) return;
  p.innerHTML = point ? `מסומן על המפה בנקודה <bdi>${point.join(', ')}</bdi> <button type="button" class="txt" id="lf-c">ביטול הסימון</button>` : !t || !loadedMap() ? '' : spot({ place: t }) ? 'יופיע על המפה לפי שם המקום.' : like(t).length ? 'אפשר לבחור מהרשימה.' : 'המקום לא מוכר למפה. אפשר לסמן אותו ידנית.';
  const c = $('#lf-c'); if (c) c.onclick = () => { point = null; where(); };
}
change({ 'lf-place': i => { $('#lf-l').innerHTML = like(i.value).map(n => `<option value="${esc(n)}">`).join(''); where(); } });
/** מחבר את שדה המיקום. בזמן הסימון החלון נסגר, ואחריו נפתח שוב עם מה שכבר נכתב. */
function wirePlace(d, start, again) {
  point = start; where();
  $('#lf-m', d).onclick = async () => {
    const draft = $$('input,textarea,select', d).filter(x => x.id || x.name).map(x => [x.id, x.name, x.value, x.checked]), had = point;
    close();
    const got = await pick(picture(), $('#lf-s', d).value, point);
    const n = again();
    if (!n) return;
    draft.forEach(([id, name, v, on]) => { const x = id ? n.querySelector('#' + CSS.escape(id)) : $$(`[name="${name}"]`, n).find(r => r.value === v); if (!x) return; if (x.type === 'radio') x.checked = on; else x.value = v; });
    point = got || had; where();
  };
}
/** שומר טופס: סוגר מיד, והנתון מופיע במסך עוד לפני שהגיליון ענה. */
const submit = (d, fn) => { $('form', d).onsubmit = e => { e.preventDefault(); fn(); }; };
const whole = s => s.trim() === '' ? '' : String(Math.max(0, Math.round(+s) || 0));

// ---------- מצב הגזרה ----------
const AUTO = '';
export function stateForm(id) {
  const p = picture(), s = find(p.sectors, id);
  if (!s) return;
  const t = tab('state'), row = t?.rows.find(r => (t.val(r, 'מזהה') || idOf(t.val(r, 'זירה'), t.val(r, 'גזרה'))) === id);
  const d = open(s.full, `<form><fieldset><legend>מצב</legend>${seg('lf-v', [...LEVELS.map((n, i) => [n, i])], s.manual ? LEVELS[s.level] : AUTO, i => `${bars(i)}${LEVELS[i]}`).replace('seg full', 'seg full lf-lv')}
  <label class="lf-auto"><input type="radio" name="lf-v" value="${AUTO}"${s.manual ? '' : ' checked'}>${p.hasStage ? `לפי אירועי התרחיש בפיקוד, עכשיו ${LEVELS[s.auto]}` : 'בלי קביעה. המצב יעלה לבד עם אירועי התרחיש'}</label></fieldset>
  <label for="lf-t">מה מתרחש בזירה</label><textarea id="lf-t" rows="3" maxlength="400" placeholder="משפט או שניים, כמו שמוסרים בחילופי משמרת">${esc(s.text)}</textarea>${by({ at: s.textAt, by: s.by })}<p class="mute lf-hint">אין שינוי? לחיצה על "עדכון" רושמת שבדקתם עכשיו.</p>${foot('עדכון')}</form>`);
  submit(d, () => {
    const o = { 'מצב': val(d, 'lf-v'), 'תמונת מצב': $('#lf-t', d).value.trim() };
    close();
    save(set('state', id, { row }, o, { 'זירה': s.zone, 'גזרה': s.part }), 'תמונת המצב עודכנה');
  });
}

// ---------- אירוע ----------
export function incForm(id, sector) {
  const p = picture(), x = id ? find(p.incs, id) : null;
  if (id && !x) return;
  const v = x || { text: '', place: '', point: null, status: INC[0], owner: '', urgent: false };
  const d = open(x ? 'אירוע בזירה' : 'דיווח על אירוע', `<form><label for="lf-t">מה קורה</label><textarea id="lf-t" rows="2" maxlength="500" required>${esc(v.text)}</textarea>
  <div class="g2"><div>${sectorPick(p, x ? idOf(x.zone, x.part) : sector)}</div><fieldset><legend>דחיפות</legend>${seg('lf-u', pairs(URGENCY), v.urgent ? URGENT : URGENCY[0])}</fieldset></div>
  ${placeField(v)}
  <div class="g2"><fieldset><legend>סטטוס</legend>${seg('lf-st', pairs(INC), v.status)}</fieldset><div><label for="lf-o">מי מטפל</label><input id="lf-o" maxlength="80" value="${esc(v.owner)}" list="lf-ol" autocomplete="off"><datalist id="lf-ol">${roles().map(r => `<option value="${esc(r)}">`).join('')}</datalist></div></div>
  ${by(x)}${foot(x ? 'שמירה' : 'דיווח', x, 'מחיקה')}</form>`);
  wirePlace(d, v.point, () => incForm(id, sector));
  submit(d, () => {
    const o = { ...whereOf(p, $('#lf-s', d).value), 'מה קורה': $('#lf-t', d).value.trim(), 'דחיפות': val(d, 'lf-u'), 'מיקום': $('#lf-p', d).value.trim(), 'נקודה במפה': point ? point.join(', ') : '', 'סטטוס': val(d, 'lf-st'), 'מטפל': $('#lf-o', d).value.trim() };
    if (!o['מה קורה']) return $('#lf-t', d).focus();
    close();
    const was = x && { 'זירה': x.zone, 'גזרה': x.part, 'מה קורה': x.text, 'דחיפות': x.urgent ? URGENT : URGENCY[0], 'מיקום': x.place, 'נקודה במפה': x.point ? x.point.join(', ') : '', 'סטטוס': x.status, 'מטפל': x.owner };
    save(put('inc', id, was, x ? o : { ...o, 'זמן': stamp()['עודכן'] }), x ? 'האירוע עודכן' : 'האירוע דווח');
  });
  if (x) $('#lf-x', d).onclick = e => twice(e.currentTarget, () => drop('inc', id, 'האירוע נמחק'));
  else $('#lf-t', d).focus();
  return d;
}

// ---------- כוח ----------
export function forceForm(id, sector) {
  const p = picture(), x = id ? find(p.forces, id) : null;
  if (id && !x) return;
  const v = x || { name: '', kind: KINDS[0], place: '', point: null, need: null, have: null, boss: '', status: FORCE[0], notes: '' };
  const d = open(x ? x.name : 'כוח חדש', `<form><div class="g2"><div><label for="lf-t">שם הכוח</label><input id="lf-t" maxlength="80" required value="${esc(v.name)}" autocomplete="off"></div><div><label for="lf-k">סוג</label><select id="lf-k">${options(KINDS, v.kind)}</select></div></div>
  ${sectorPick(p, x ? idOf(x.zone, x.part) : sector)}${placeField(v)}
  <div class="g2 lf-n"><div><label for="lf-h">מצבה, כמה יש</label><input id="lf-h" type="number" inputmode="numeric" min="0" max="99999" value="${v.have ?? ''}"></div><div><label for="lf-n">תקן, כמה צריך</label><input id="lf-n" type="number" inputmode="numeric" min="0" max="99999" value="${v.need ?? ''}"></div></div>
  <div class="g2"><div><label for="lf-st">מצב הכוח</label><select id="lf-st">${options(FORCE, v.status, { empty: 'לא נקבע' })}</select></div><div><label for="lf-b">אחראי</label><input id="lf-b" maxlength="80" value="${esc(v.boss)}" autocomplete="off"></div></div>
  <label for="lf-r">הערות</label><textarea id="lf-r" rows="2" maxlength="500">${esc(v.notes)}</textarea>${by(x)}${foot(x ? 'שמירה' : 'הוספה', x, 'מחיקה')}</form>`);
  wirePlace(d, v.point, () => forceForm(id, sector));
  submit(d, () => {
    const o = { ...whereOf(p, $('#lf-s', d).value), 'כוח': $('#lf-t', d).value.trim(), 'סוג': $('#lf-k', d).value, 'מיקום': $('#lf-p', d).value.trim(), 'נקודה במפה': point ? point.join(', ') : '', 'תקן': whole($('#lf-n', d).value), 'מצבה': whole($('#lf-h', d).value), 'אחראי': $('#lf-b', d).value.trim(), 'מצב': $('#lf-st', d).value, 'הערות': $('#lf-r', d).value.trim() };
    if (!o['כוח']) return $('#lf-t', d).focus();
    close();
    const was = x && { 'זירה': x.zone, 'גזרה': x.part, 'כוח': x.name, 'סוג': x.kind, 'מיקום': x.place, 'נקודה במפה': x.point ? x.point.join(', ') : '', 'תקן': x.need ?? '', 'מצבה': x.have ?? '', 'אחראי': x.boss, 'מצב': x.status, 'הערות': x.notes };
    save(put('force', id, was, o), x ? 'הכוח עודכן' : 'הכוח נוסף');
  });
  if (x) $('#lf-x', d).onclick = e => twice(e.currentTarget, () => drop('force', id, 'הכוח נמחק'));
  else $('#lf-t', d).focus();
  return d;
}

// ---------- תפקיד בחמ"ל ----------
const postOf = (p, id) => find(p.zones.flatMap(z => z.posts), id);
/** התקן של אותו תפקיד בחמ"ל אחר, כדי לא להקליד אותו מחדש בכל זירה. */
export const usual = (p, x) => x.need ?? p.posts.find(o => o.name === x.name && o.need != null)?.need ?? null;
const savePost = (x, o) => set('force', x.id, x, o, { 'זירה': x.zone, 'גזרה': '', 'כוח': x.name, 'סוג': POST });
export function postForm(id) {
  const p = picture(), x = postOf(p, id);
  if (!x) return;
  const d = open(`${x.name}, חמ"ל ${x.zone}`, `<form><div class="g2 lf-n"><div><label for="lf-h">כמה מאיישים עכשיו</label><input id="lf-h" type="number" inputmode="numeric" min="0" max="999" value="${x.have ?? ''}"></div><div><label for="lf-n">כמה צריך</label><input id="lf-n" type="number" inputmode="numeric" min="0" max="999" value="${usual(p, x) ?? ''}"></div></div>
  <label for="lf-b">מי אחראי</label><input id="lf-b" maxlength="80" value="${esc(x.boss)}" autocomplete="off"><label for="lf-r">הערות</label><textarea id="lf-r" rows="2" maxlength="500">${esc(x.notes)}</textarea>${by(x)}${foot('שמירה', x.row, 'ניקוי')}</form>`);
  submit(d, () => {
    const o = { 'מצבה': whole($('#lf-h', d).value), 'תקן': whole($('#lf-n', d).value), 'אחראי': $('#lf-b', d).value.trim(), 'הערות': $('#lf-r', d).value.trim() };
    close(); steps.delete(id);
    save(savePost(x, o), 'האיוש עודכן');
  });
  if (x.row) $('#lf-x', d).onclick = e => twice(e.currentTarget, () => { steps.delete(id); drop('force', x.id, 'הדיווח של התפקיד נמחק'); }, 'לנקות? לחיצה נוספת מאשרת');
}
export function newPost(zone) {
  const d = open('תפקיד נוסף בחמ"ל ' + zone, `<form><label for="lf-t">שם התפקיד</label><input id="lf-t" maxlength="60" required autocomplete="off"><div class="g2 lf-n"><div><label for="lf-h">כמה מאיישים עכשיו</label><input id="lf-h" type="number" inputmode="numeric" min="0" max="999"></div><div><label for="lf-n">כמה צריך</label><input id="lf-n" type="number" inputmode="numeric" min="0" max="999"></div></div>${foot('הוספה')}</form>`);
  submit(d, () => {
    const name = $('#lf-t', d).value.trim(), z = picture().zones.find(x => x.name === zone);
    if (!name) return;
    if (z.posts.some(x => x.name === name)) return toast('התפקיד כבר מופיע בחמ"ל הזה', { bad: true });
    const o = { 'מצבה': whole($('#lf-h', d).value), 'תקן': whole($('#lf-n', d).value) };
    close();
    save(savePost({ id: [POST, zone, name].join('/'), zone, name }, o), 'התפקיד נוסף');
  });
  $('#lf-t', d).focus();
}

/** פלוס ומינוס מהירים: המספר זז מיד, והשמירה יוצאת אחרי שהלחיצות נגמרו. */
const steps = new Map();
export const stepped = x => steps.get(x.id)?.n ?? x.have;
let redraw = () => {};
export const onStep = fn => { redraw = fn; };
function step(b) {
  const id = b.dataset.id, p = picture(), x = postOf(p, id);
  if (!x) return;
  const s = steps.get(id) || {}, n = Math.max(0, Math.min(999, (s.n ?? x.have ?? 0) + +b.dataset.d));
  clearTimeout(s.t);
  steps.set(id, { n, t: setTimeout(async () => {
    const q = picture(), y = postOf(q, id), need = usual(q, y || x);
    if (!y) return steps.delete(id);
    const job = n === y.have ? null : savePost(y, { 'מצבה': n, ...(y.need == null && need != null ? { 'תקן': need } : {}) });
    if (steps.get(id)?.n === n) steps.delete(id);
    if (job) await save(job); else redraw();
  }, 700) });
  redraw();
}

/** מעביר אירוע לשלב הבא: פתוח, בטיפול, נסגר. */
function next(b) {
  const id = b.dataset.id, x = find(picture().incs, id);
  if (!x) return;
  const to = INC[(INC.indexOf(x.status) + 1) % 3], go = s => { const t = tab('inc'), r = rowOf('inc', id); return r ? t.update(r, { 'סטטוס': s, ...stamp() }) : Promise.reject(new Error('האירוע כבר לא קיים')); };
  save(go(to), to === CLOSED ? 'האירוע נסגר' : 'האירוע: ' + to, { undo: () => save(go(x.status)) });
}
const guard = fn => b => { if (!b.closest('.lm') || !dragged()) fn(b); };
act({
  'lv-state': b => stateForm(b.dataset.id), 'lv-inc': guard(b => incForm(b.dataset.id)), 'lv-force': guard(b => forceForm(b.dataset.id)), 'lv-post': b => postForm(b.dataset.id),
  'lv-new-inc': b => incForm('', b.dataset.id), 'lv-new-force': b => forceForm('', b.dataset.id), 'lv-new-post': b => newPost(b.dataset.id),
  'lv-step': step, 'lv-next': next
});

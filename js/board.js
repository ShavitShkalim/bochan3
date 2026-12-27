// קנבן: המשימות מלשונית "משימות", הרשימות מלשונית "רשימות".
import { table, loaded, key, status, onChange } from './api.js';
import { $, $$, esc, icon, act, change, toast, save, open, close, twice, options, NEW, face, faces, hue, empty, loading, dueText, isDate, today } from './ui.js';
import { render } from './app.js';

export const STATUS = ['לביצוע', 'בתהליך', 'ממתין', 'בוצע'], OPEN = 'פתוח', DONE = 'בוצע', MAX_TOPICS = 8;
const LISTS = { owner: 'מבצעים', topic: 'נושאים', tag: 'תגיות' };
const NOUN = { owner: 'שם האחראי', topic: 'שם הנושא', tag: 'שם התגית' };
export const wants = [['kanban', 'משימות'], ['kanban', 'רשימות']];
const F = { by: 'status', q: '', owner: '', topic: '', tag: '' };
try { Object.assign(F, JSON.parse(sessionStorage.getItem('board') || '{}')); } catch { /* אין */ }
const keep = () => { try { sessionStorage.setItem('board', JSON.stringify(F)); } catch { /* אין */ } };

const sheet = () => table('kanban', 'משימות'), listSheet = () => table('kanban', 'רשימות');
const names = s => [...new Set(s.split(/\s*,\s*/).filter(Boolean))];
export function tasks() {
  const t = sheet();
  if (!t) return [];
  const all = t.rows.map(row => {
    const v = n => t.val(row, n), st = v('סטטוס');
    return { row, id: v('מזהה') || 'r' + row.r, title: v('משימה'), topic: v('נושא'), owners: names(v('אחראי')).filter(x => x !== OPEN), status: STATUS.includes(st) ? st : STATUS[0], tags: names(v('תגיות')), due: v('תג"ב'), notes: v('הערות'), under: v(COL.parent), parent: null, subs: [] };
  }).filter(x => x.title);
  // תת-משימה מצביעה על השם של משימת האב. יש רמה אחת בלבד, ומי שהאב שלה לא נמצא מוצגת כמשימה רגילה. אותו כלל כתוב בנוסחאות של הלוח בגיליון.
  const titles = new Set(all.map(x => x.title)), top = new Map();
  const free = all.filter(x => !x.under || x.under === x.title || !titles.has(x.under));
  free.forEach(x => { if (!top.has(x.title)) top.set(x.title, x); });
  all.forEach(x => { const up = !free.includes(x) && top.get(x.under); if (up) { x.parent = up; x.topic = up.topic; up.subs.push(x); } });
  return all;
}
const canSplit = () => sheet()?.idx(COL.parent) >= 0;
const doneOf = t => t.subs.filter(x => x.status === DONE).length;
/** שם של משימה עם תתי-משימות חייב להיות יחיד, אחרת לא ברור למי הן שייכות. */
const clash = (title, id) => tasks().some(x => !x.parent && x.title === title && x.id !== id) && !toast('כבר יש משימה בשם הזה. כדי לפצל לתתי-משימות צריך שם אחר', { bad: true });
export const list = kind => { const l = listSheet(), n = LISTS[kind]; return l && l.idx(n) >= 0 ? l.rows.map(r => l.val(r, n)).filter(x => x && x !== OPEN) : []; };
export const late = t => isDate(t.due) && t.due < today() && t.status !== 'בוצע';
const byId = id => tasks().find(t => t.id === id);

const COL = { title: 'משימה', topic: 'נושא', owners: 'אחראי', status: 'סטטוס', tags: 'תגיות', due: 'תג"ב', notes: 'הערות', parent: 'משימת אב' };
const pack = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [COL[k], k === 'tags' ? v.join(', ') : k === 'owners' ? v.join(', ') || OPEN : v]));
export const edit = (t, o) => save(sheet().update(t.row, pack(o)));
export const create = o => save(sheet().add(pack({ status: STATUS[0], owners: [], ...o })), 'המשימה נוספה');
async function addTo(kind, name) {
  name = name.trim().replace(kind === 'topic' ? /$^/ : /[\s,]+/g, ' ').trim().slice(0, kind === 'tag' ? 30 : 60);
  if (!name || list(kind).includes(name)) return name;
  if (kind === 'topic' && list('topic').length >= MAX_TOPICS) { toast(`אפשר עד ${MAX_TOPICS} נושאים`, { bad: true }); return ''; }
  // מחיקה משאירה תא ריק באמצע הרשימה. ממלאים אותו קודם, כדי שהנושאים יישארו בשמונה השורות שהקטלוג קורא
  const l = listSheet(), n = LISTS[kind], last = l.rows.findLastIndex(r => l.val(r, n)), gap = l.rows.find((r, i) => i < last && !l.val(r, n));
  if (gap) return await save(l.update(gap, { [n]: name })) ? name : '';
  return await save(l.addToList(LISTS[kind], name, kind === 'topic' ? MAX_TOPICS : 0)) ? name : '';
}
/** שואל על שם חדש לרשימה ומחזיר אותו אחרי שנשמר. */
function ask(kind, done) {
  const d = document.createElement('dialog');
  d.className = 'mini';
  d.innerHTML = `<form><label for="nw">${NOUN[kind]}</label><input id="nw" maxlength="60" autocomplete="off" required><div class="act"><button class="go">הוספה</button><button type="button" id="nw-x">ביטול</button></div></form>`;
  document.body.append(d);
  let val = '';
  $('form', d).onsubmit = e => { e.preventDefault(); e.stopPropagation(); val = $('#nw', d).value; d.close(); };
  $('#nw-x', d).onclick = () => d.close();
  d.onclose = async () => { d.remove(); done(val.trim() ? await addTo(kind, val) : ''); };
  d.showModal();
}

/** כפתורי בחירה מרובה מתוך רשימה, עם אפשרות להוסיף שם חדש. sel משתנה במקום. */
function chips(box, kind, sel) {
  const draw = () => { box.innerHTML = [...new Set([...list(kind), ...sel])].map(x => `<button type="button" class="chip" aria-pressed="${sel.includes(x)}" data-pick="${esc(x)}">${esc(x)}</button>`).join('') + '<button type="button" class="chip add">הוספה…</button>'; };
  draw();
  box.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('add')) return ask(kind, n => { if (n && !sel.includes(n)) sel.push(n); draw(); });
    const x = b.dataset.pick, i = sel.indexOf(x);
    if (i < 0) sel.push(x); else sel.splice(i, 1);
    b.setAttribute('aria-pressed', i < 0);
  };
}
function pickTeam(t) {
  const d = document.createElement('dialog'), sel = [...t.owners];
  d.className = 'mini';
  d.setAttribute('aria-labelledby', 'tm-h');
  d.innerHTML = `<form><h2 id="tm-h">מי על המשימה?</h2><p class="mute">${esc(t.title)}</p><div class="chips"></div><div class="act"><button class="go">שמירה</button><button type="button" id="tm-x">ביטול</button></div></form>`;
  document.body.append(d);
  chips($('.chips', d), 'owner', sel);
  $('form', d).onsubmit = e => {
    e.preventDefault(); e.stopPropagation(); d.close();
    const n = byId(t.id);
    if (n && sel.join() !== n.owners.join()) withUndo(n, { owners: sel }, sel.length ? `על המשימה: ${sel.join(', ')}` : 'המשימה ללא אחראי');
  };
  $('#tm-x', d).onclick = () => d.close();
  d.onclose = () => d.remove();
  d.showModal();
}

// ---------- ניהול הרשימות ----------
const TITLES = { owner: 'אחראים', topic: 'נושאים', tag: 'תגיות' }, FIELD = { owner: 'owners', topic: 'topic', tag: 'tags' };
/** המשימות שהשם רשום בהן. נושא נבדק בשורה עצמה, כי תת-משימה מציגה את הנושא של האב. */
const using = (kind, name) => tasks().filter(t => kind === 'topic' ? sheet().val(t.row, COL.topic) === name : t[FIELD[kind]].includes(name));
const inTasks = n => n === 1 ? 'משימה אחת' : n + ' משימות';
/** מוחק שם מהרשימה ומכל המשימות. מחזיר את השמירה ופעולת ביטול. */
function drop(kind, name) {
  const k = FIELD[kind], l = listSheet(), n = LISTS[kind], hit = using(kind, name).map(t => ({ id: t.id, was: t[k] }));
  const listed = list(kind).includes(name), jobs = using(kind, name).map(t => sheet().update(t.row, pack({ [k]: kind === 'topic' ? '' : t[k].filter(x => x !== name) })));
  l.rows.filter(r => l.val(r, n) === name).forEach(r => jobs.push(listSheet().update(r, { [n]: '' })));
  if (F[kind] === name) { F[kind] = ''; keep(); }
  const undo = async () => {
    if ((listed || kind === 'topic') && !await addTo(kind, name)) return;
    hit.forEach(({ id, was }) => {
      const t = byId(id);
      if (!t) return;
      if (kind === 'topic') { if (!sheet().val(t.row, COL.topic)) edit(t, { topic: name }); return; }
      if (!t[k].includes(name)) edit(t, { [k]: was.filter(x => x !== name).join() === t[k].join() ? was : [...t[k], name] });
    });
  };
  return { job: Promise.all(jobs), undo };
}
function manage() {
  const d = open('ניהול רשימות', '<p class="mute">מחיקה מסירה את השם מהרשימה וגם מהמשימות שהוא רשום בהן. המשימות עצמן לא נמחקות.</p><div id="ls"></div><div id="ls-msg" role="status" hidden></div>');
  const box = $('#ls', d), msg = $('#ls-msg', d);
  let was = '';
  const draw = () => {
    if (!box.isConnected) { redraw = null; return; }
    const ts = tasks();
    const html = Object.keys(LISTS).map(kind => {
      const all = [...new Set([...list(kind), ...ts.flatMap(t => kind === 'topic' ? sheet().val(t.row, COL.topic) || [] : t[FIELD[kind]])])];
      return `<section><h3>${TITLES[kind]}</h3>${all.length ? `<ul>${all.map(x => { const c = using(kind, x).length; return `<li><span>${esc(x)}</span><small>${c ? inTasks(c) : 'לא בשימוש'}</small><button type="button" class="ic" data-del="${esc(x)}" data-kind="${kind}" aria-label="מחיקת ${esc(x)}">${icon('trash')}</button></li>`; }).join('')}</ul>` : '<p class="mute">הרשימה ריקה</p>'}<button type="button" class="txt" data-new="${kind}">${icon('plus')}הוספה</button></section>`;
    }).join('');
    if (html !== was) box.innerHTML = was = html;
  };
  const say = (text, undo) => {
    msg.hidden = false;
    msg.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button" class="txt">ביטול הפעולה</button>' : ''}`;
    if (undo) $('button', msg).onclick = () => { msg.hidden = true; undo(); };
  };
  box.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.new) return ask(b.dataset.new, () => draw());
    const { del: name, kind } = b.dataset, c = using(kind, name).length;
    twice(b, () => {
      const { job, undo } = drop(kind, name);
      draw();
      say(`"${name}" נמחק${c ? ` והוסר מ${c === 1 ? 'משימה אחת' : `-${c} משימות`}` : ''}`, undo);
      job.catch(x => { say(`"${name}" לא נמחק מכל המקומות: ${x.message}`); toast(x.message, { bad: true }); });
    }, c ? `להסיר גם מ${c === 1 ? 'משימה אחת' : `-${c} משימות`}?` : 'למחוק?');
  };
  redraw = draw;
  draw();
}

// ---------- הלוח ----------
const GROUP = {
  status: { name: 'לפי סטטוס', cols: () => STATUS, set: v => ({ status: v }) },
  owner: { name: 'לפי אחראי', cols: ts => ['', ...new Set([...list('owner'), ...ts.flatMap(t => t.owners)])], none: 'ללא אחראי', set: (v, t, from) => ({ owners: !v ? [] : t ? [...new Set(t.owners.includes(from) ? t.owners.map(x => x === from ? v : x) : [...t.owners, v])] : [v] }) },
  topic: { name: 'לפי נושא', cols: ts => ['', ...new Set([...list('topic'), ...ts.map(t => t.topic).filter(Boolean)])], none: 'ללא נושא', set: v => ({ topic: v }) }
};
const match = t => (!F.q || [t.title, t.notes, ...t.owners, t.topic, ...t.tags].join(' ').includes(F.q)) && (!F.owner || (F.owner === OPEN ? !t.owners.length : t.owners.includes(F.owner))) && (!F.topic || t.topic === F.topic) && (!F.tag || t.tags.includes(F.tag));
const order = (a, b) => (isDate(a.due) ? a.due : '9') < (isDate(b.due) ? b.due : '9') ? -1 : (isDate(a.due) ? a.due : '9') > (isDate(b.due) ? b.due : '9') ? 1 : 0;

/** בחלוקה לפי אחראי, תת-משימה של מישהו אחר מקבלת כרטיס משלה בעמודה שלו. */
const others = t => t.owners.filter(x => !t.parent.owners.includes(x));
const apart = t => F.by === 'owner' && t.parent && others(t).length;
/** משימה עם כמה אחראים מופיעה בעמודה של כל אחד מהם. */
const inCol = (t, c) => F.by !== 'owner' ? t[F.by] === c : t.parent ? others(t).includes(c) : c ? t.owners.includes(c) : !t.owners.length;
/** העיגולים של האחראים, ולחיצה עליהם פותחת את בחירת הצוות. */
export const team = t => `<button type="button" class="own" data-act="team" data-id="${esc(t.id)}"${t.row.tmp ? ' disabled' : ''} title="${esc(t.owners.join(', ') || 'ללא אחראי')}" aria-label="אחראים על ${esc(t.title)}: ${esc(t.owners.join(', ') || 'אין')}. שינוי">${faces(t.owners)}</button>`;
const shown = t => t.parent ? apart(t) && match(t) : match(t) || t.subs.some(x => match(x) && !apart(x));
const tick = (t, pre) => `<label class="tick"><input type="checkbox" id="${pre}-${esc(t.id)}" data-ch="sub-done" data-id="${esc(t.id)}"${t.status === DONE ? ' checked' : ''}${t.row.tmp ? ' disabled' : ''} aria-label="${esc(t.title)}: בוצע"></label>`;
const meter = t => `<div class="meter"><span>${doneOf(t)} מתוך ${t.subs.length} תתי-משימות</span><i><b style="width:${doneOf(t) / t.subs.length * 100}%"></b></i></div>`;
const pill = t => { const i = STATUS.indexOf(t.status); return i === 1 || i === 2 ? `<span class="pill p${i}">${t.status}</span>` : ''; };
const openFirst = subs => [...subs].sort((a, b) => (a.status === DONE) - (b.status === DONE));
const SHOW = 5;
const subList = (t, n) => meter(t) + `<ul class="subs">${openFirst(t.subs).slice(0, SHOW).map(x => `<li class="s${STATUS.indexOf(x.status)}${x.row.tmp ? ' tmp' : ''}">${tick(x, 'sc' + n)}<button class="ttl" data-act="task" data-id="${esc(x.id)}">${esc(x.title)}</button>${pill(x)}${late(x) ? `<span class="due late">${esc(dueText(x.due))}</span>` : ''}${x.owners.length ? faces(x.owners) : ''}</li>`).join('')}</ul>${t.subs.length > SHOW ? `<button class="txt more" data-act="task" data-id="${esc(t.id)}">עוד ${t.subs.length - SHOW}</button>` : ''}`;

function card(t, n) {
  const by = F.by;
  return `<article class="card s${STATUS.indexOf(t.status)}${t.row.tmp ? ' tmp' : ''}" draggable="${!t.row.tmp}" data-id="${esc(t.id)}">
  <button class="ttl" data-act="task" data-id="${esc(t.id)}">${esc(t.title)}</button>
  ${t.parent ? `<div class="tpc">תת-משימה של ${esc(t.parent.title)}</div>` : ''}
  ${t.topic && by !== 'topic' ? `<div class="tpc"><i style="background:${hue(t.topic)}"></i>${esc(t.topic)}</div>` : ''}
  ${t.tags.length ? `<div class="tags">${t.tags.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
  ${t.subs.length ? subList(t, n) : ''}
  <div class="ft">${team(t)}
  ${t.due ? `<span class="due${late(t) ? ' late' : ''}">${esc(dueText(t.due))}</span>` : ''}
  ${by !== 'status' ? `<span class="pill p${STATUS.indexOf(t.status)}">${t.status}</span>` : ''}
  <label class="mv"><select data-ch="task-status" data-id="${esc(t.id)}" aria-label="סטטוס של ${esc(t.title)}">${options(STATUS, t.status)}</select></label>
  ${!t.parent && canSplit() ? `<button class="ic split1" data-act="sub-new" data-id="${esc(t.id)}" title="הוספת תת-משימה" aria-label="הוספת תת-משימה אל ${esc(t.title)}">${icon('sub')}</button>` : ''}</div></article>`;
}

export const board = {
  want: () => ({ tables: wants }),
  html() {
    if (!loaded(key(...wants[0]))) return head('') + (status.errors[key(...wants[0])] ? empty('הקנבן לא נטען', status.errors[key(...wants[0])]) : loading);
    const every = tasks(), all = every.filter(t => !t.parent), ts = every.filter(shown).sort(order), g = GROUP[F.by];
    const cols = g.cols(every).filter(c => c || F.by === 'status' || F.by === 'owner' || ts.some(t => !t[F.by]));
    const filtered = F.q || F.owner || F.topic || F.tag;
    return head(filtered ? `${ts.length} מתוך ${all.length} משימות` : `${all.filter(t => t.status !== 'בוצע').length} משימות פתוחות`) + `
    <div class="tools">
      <div class="seg" role="group" aria-label="חלוקת הלוח">${Object.entries(GROUP).map(([k, x]) => `<button data-act="by" data-k="${k}" aria-pressed="${F.by === k}">${x.name}</button>`).join('')}</div>
      <label class="find">${icon('search')}<input id="bq" type="search" data-in="bq" value="${esc(F.q)}" placeholder="חיפוש משימה" aria-label="חיפוש משימה"></label>
      <select id="fo" data-ch="bf" data-k="owner" aria-label="סינון לפי אחראי" class="${F.owner ? 'on' : ''}">${options([OPEN, ...list('owner')], F.owner, { empty: 'כל האחראים', add: true }).replace(`>${OPEN}<`, '>ללא אחראי<')}</select>
      <select id="ft" data-ch="bf" data-k="topic" aria-label="סינון לפי נושא" class="${F.topic ? 'on' : ''}">${options(list('topic'), F.topic, { empty: 'כל הנושאים', add: true })}</select>
      <select id="fg" data-ch="bf" data-k="tag" aria-label="סינון לפי תגית" class="${F.tag ? 'on' : ''}">${options(list('tag'), F.tag, { empty: 'כל התגיות', add: true })}</select>
      ${filtered ? '<button class="txt" data-act="bclear">ניקוי הסינון</button>' : ''}
    </div>
    <div class="board" data-keep="board">${cols.map((c, n) => {
      const mine = ts.filter(t => inCol(t, c)), si = STATUS.indexOf(c);
      return `<section class="col${F.by === 'status' ? ' c' + si : ''}" data-col="${esc(c)}"><h2>${F.by === 'owner' ? face(c) : F.by === 'topic' && c ? `<i class="dot" style="background:${hue(c)}"></i>` : ''}<span>${esc(c || g.none)}</span><b>${mine.length}</b></h2>
      <form data-submit="quick" data-col="${esc(c)}"><input id="qa-${esc(c) || 'none'}" data-draft placeholder="משימה חדשה" aria-label="משימה חדשה, ${esc(c || g.none)}" maxlength="200" autocomplete="off"><button class="ic" aria-label="הוספה">${icon('plus')}</button></form>
      <div class="cards">${mine.map(t => card(t, n)).join('') || `<p class="none">${filtered ? 'אין משימות שמתאימות לסינון' : 'אפשר לגרור לכאן משימה'}</p>`}</div></section>`;
    }).join('')}</div>`;
  }
};
const head = sub => `<div class="ph"><div><h1>משימות</h1><p>${sub}</p></div><div class="act"><button data-act="lists">${icon('table')}ניהול רשימות</button><button data-act="copy">${icon('link')}העתקת קישור</button><button class="go" data-act="task-new">${icon('plus')}משימה חדשה</button></div></div>`;

const withUndo = (t, o, msg) => {
  const was = Object.fromEntries(Object.keys(o).map(k => [k, t[k]]));
  save(sheet().update(t.row, pack(o)), msg, { undo: () => { const n = byId(t.id); if (n) edit(n, was); } });
};
const statusMsg = (t, s) => {
  const left = t.subs.length - doneOf(t), sibs = t.parent?.subs.filter(x => x.id !== t.id && x.status !== DONE).length;
  if (s === DONE && left) return `הסטטוס עודכן: בוצע. ${left === 1 ? 'נשארה תת-משימה אחת פתוחה' : `נשארו ${left} תתי-משימות פתוחות`}`;
  if (s === DONE && t.parent && !sibs && t.parent.status !== DONE) return `כל תתי-המשימות של "${t.parent.title}" בוצעו`;
  return `הסטטוס עודכן: ${s}`;
};
act({
  'sub-new': el => { const t = byId(el.dataset.id); if (t && !t.row.tmp) { form(t); $('#t-sub')?.focus(); } },
  by: el => { F.by = el.dataset.k; keep(); render(); },
  bclear: () => { Object.assign(F, { q: '', owner: '', topic: '', tag: '' }); keep(); render(); },
  quick: f => { const i = $('input', f), title = i.value.trim(); if (!title) return i.focus(); i.value = ''; create({ title, ...GROUP[F.by].set(f.dataset.col) }); },
  task: el => { const t = byId(el.dataset.id); if (t && !t.row.tmp) form(t); },
  'task-new': () => form(null),
  lists: () => { if (listSheet() && sheet()) manage(); },
  team: el => { const t = byId(el.dataset.id); if (t && !t.row.tmp) pickTeam(t); },
  copy: async () => { try { await navigator.clipboard.writeText(location.href); toast('הקישור הועתק. הסיסמה נשלחת בנפרד'); } catch { toast(location.href); } }
});
change({
  bq: el => { F.q = el.value.trim(); keep(); render(); },
  bf: el => { const k = el.dataset.k; if (el.value === NEW) { el.value = F[k]; el.blur(); ask(k, () => render()); return; } F[k] = el.value; keep(); el.blur(); render(); },
  'task-status': el => { const t = byId(el.dataset.id); el.blur(); if (t) withUndo(t, { status: el.value }, statusMsg(t, el.value)); },
  'sub-done': el => { const t = byId(el.dataset.id), s = el.checked ? DONE : STATUS[0]; if (t) withUndo(t, { status: s }, statusMsg(t, s)); }
});

// גרירה בין עמודות
export let dragging = false;
let dragId = '', dragCol = '';
document.addEventListener('dragstart', e => { const c = e.target.closest?.('.card'); if (!c) return; dragging = true; dragId = c.dataset.id; dragCol = c.closest('.col').dataset.col; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); requestAnimationFrame(() => c.classList.add('drag')); });
document.addEventListener('dragover', e => { const c = dragId && e.target.closest?.('.col'); if (!c) return; e.preventDefault(); $$('.col.over').forEach(x => x !== c && x.classList.remove('over')); c.classList.add('over'); });
document.addEventListener('drop', e => {
  const c = dragId && e.target.closest?.('.col'), t = c && byId(dragId);
  if (!c) return;
  e.preventDefault(); dragging = false;
  if (t && dragCol !== c.dataset.col) withUndo(t, GROUP[F.by].set(c.dataset.col, t, dragCol), F.by === 'status' ? statusMsg(t, c.dataset.col) : `המשימה עברה אל ${c.dataset.col || GROUP[F.by].none}`);
});
document.addEventListener('dragend', () => { dragging = false; dragId = ''; render(true); });

// ---------- טופס משימה ----------
let redraw = null;
onChange(() => { if ($('#dlg').open) redraw?.(); });
function form(t) {
  const cur = t || { title: '', topic: F.topic, owners: F.owner && F.owner !== OPEN ? [F.owner] : [], status: STATUS[0], tags: F.tag ? [F.tag] : [], due: '', notes: '', parent: null, subs: [] };
  const tags = [...cur.tags], owners = [...cur.owners];
  const draft = [], ups = canSplit() && !cur.subs.length ? tasks().filter(x => !x.parent && x.id !== cur.id && !x.row.tmp).map(x => x.title) : [];
  const d = open(cur.parent ? 'עריכת תת-משימה' : t ? 'עריכת משימה' : 'משימה חדשה', `<form id="tf">
    <label for="t-title">משימה</label><textarea id="t-title" rows="2" maxlength="200" required>${esc(cur.title)}</textarea>
    <fieldset><legend>סטטוס</legend><div class="seg full">${STATUS.map(s => `<label><input type="radio" name="st" value="${s}"${s === cur.status ? ' checked' : ''}><span>${s}</span></label>`).join('')}</div></fieldset>
    <fieldset><legend>אחראים</legend><div class="chips" id="t-owners"></div></fieldset>
    <div class="g2"><div id="t-topicbox"><label for="t-topic">נושא</label><select id="t-topic">${options(list('topic'), cur.topic, { empty: 'ללא נושא', add: true })}</select></div>
    <div><label for="t-due">תג"ב</label><input id="t-due" type="date" value="${isDate(cur.due) ? cur.due : ''}"></div>
    ${ups.length ? `<div><label for="t-up">משימת אב</label><select id="t-up">${options(ups, cur.parent?.title || '', { empty: 'ללא, משימה עצמאית' })}</select></div>` : ''}</div>
    ${canSplit() && !cur.parent ? `<fieldset id="t-subbox"><legend>תתי-משימות</legend><div id="t-subs"></div><div class="addsub"><input id="t-sub" maxlength="200" placeholder="תת-משימה חדשה" aria-label="תת-משימה חדשה" autocomplete="off"><button type="button" id="t-subadd">${icon('plus')}הוספה</button></div></fieldset>` : ''}
    <fieldset><legend>תגיות</legend><div class="chips" id="t-tags"></div></fieldset>
    <label for="t-notes">הערות</label><textarea id="t-notes" rows="4" maxlength="2000">${esc(cur.notes)}</textarea>
    <div class="act"><button class="go">${t ? 'שמירה' : 'הוספת המשימה'}</button><button type="button" data-act="close">ביטול</button>${t ? `<button type="button" class="txt end" id="t-del">${icon('trash')}מחיקה</button>` : ''}</div></form>`);
  chips($('#t-owners', d), 'owner', owners);
  chips($('#t-tags', d), 'tag', tags);
  const topic = $('#t-topic', d); let topicWas = topic.value;
  topic.onchange = () => { if (topic.value !== NEW) { topicWas = topic.value; return; } topic.value = topicWas; ask('topic', n => { if (!n) return; topic.innerHTML = options(list('topic'), n, { empty: 'ללא נושא', add: true }); topic.value = topicWas = n; }); };
  // ---- תתי-משימות: במשימה קיימת נשמרות מיד, במשימה חדשה נוצרות יחד איתה
  const box = $('#t-subs', d), up = $('#t-up', d), live = () => byId(t?.id) || t;
  const drawSubs = () => {
    if (!box?.isConnected) { redraw = null; return; }
    const a = document.activeElement;
    const n = live(), had = box.contains(a) && a.id;
    box.innerHTML = t ? n.subs.length ? meter(n) + `<ul class="subs">${n.subs.map(x => `<li class="s${STATUS.indexOf(x.status)}${x.row.tmp ? ' tmp' : ''}">${tick(x, 'sf')}<button type="button" class="ttl" data-act="task" data-id="${esc(x.id)}">${esc(x.title)}</button>${pill(x)}${x.due ? `<span class="due${late(x) ? ' late' : ''}">${esc(dueText(x.due))}</span>` : ''}${team(x)}</li>`).join('')}</ul>` : ''
      : draft.length ? `<ul class="subs">${draft.map((x, i) => `<li><span class="ttl">${esc(x)}</span><button type="button" class="ic" data-drop="${i}" aria-label="הסרת ${esc(x)}">${icon('x')}</button></li>`).join('')}</ul>` : '';
    if (had) document.getElementById(had)?.focus();
    if (up) up.disabled = !!(t ? n.subs.length : draft.length);
  };
  const addSub = () => {
    const i = $('#t-sub', d), title = i?.value.trim().replace(/\s+/g, ' ');
    if (!title) return;
    const have = t ? live().subs.map(x => x.title) : draft;
    if (have.includes(title)) return toast('כבר יש תת-משימה בשם הזה', { bad: true });
    if (t && clash(live().title, t.id)) return;
    i.value = '';
    if (t) save(sheet().add(pack({ title, status: STATUS[0], owners: [], parent: live().title })), 'תת-המשימה נוספה'); else draft.push(title);
    drawSubs();
  };
  redraw = drawSubs;
  if (box) {
    drawSubs();
    $('#t-subadd', d).onclick = () => { addSub(); $('#t-sub', d).focus(); };
    $('#t-sub', d).onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addSub(); } };
    box.onclick = e => { const b = e.target.closest('[data-drop]'); if (b) { draft.splice(+b.dataset.drop, 1); drawSubs(); $('#t-sub', d).focus(); } };
  }
  const fit = () => { $('#t-topicbox', d).hidden = !!up?.value; if (box && !t) $('#t-subbox', d).hidden = !!up?.value; };
  if (up) up.onchange = fit;
  fit();

  $('#tf', d).onsubmit = e => {
    e.preventDefault();
    const o = { title: $('#t-title').value.trim().replace(/\s+/g, ' '), status: $('input[name=st]:checked', d).value, owners, topic: $('#t-topic').value, tags, due: $('#t-due').value || (isDate(cur.due) ? '' : cur.due), notes: $('#t-notes').value.trim() };
    if (!o.title) return;
    const was = live(), under = up?.value || '';
    if (up && !up.disabled) { o.parent = under; if (under) o.topic = ''; }
    if (!under) addSub();
    const subs = t ? live().subs : under ? [] : draft;
    if (subs.length && o.title !== was?.title && clash(o.title, t?.id)) return;
    close();
    if (!t) { create(o); subs.forEach(title => save(sheet().add(pack({ title, status: STATUS[0], owners: [], parent: o.title })))); return; }
    // רק מה שהשתנה נשלח, כדי ששני אנשים לא ידרסו זה את זה
    const diff = Object.fromEntries(Object.entries(o).filter(([k, v]) => k === 'parent' ? v !== (cur.parent?.title || '') : String(v) !== String(cur[k])));
    if ('parent' in diff) diff.topic = o.topic;
    if (!Object.keys(diff).length) return;
    const job = sheet().update((byId(t.id) || t).row, pack(diff));
    save(job, 'המשימה עודכנה');
    // תתי-המשימות מצביעות על השם, ולכן שינוי שם מתעדכן גם אצלן
    if (diff.title) {
      const point = name => subs.forEach(x => { const n = byId(x.id); if (n) edit(n, { parent: name }); });
      point(o.title); job.catch(() => point(was.title));
    }
  };
  if (t) $('#t-del', d).onclick = e => {
    const n = live(), k = n.subs.length;
    twice(e.currentTarget, () => {
      close();
      // מהשורה התחתונה למעלה, כדי שמחיקה אחת לא תזיז את השורות שעוד מחכות
      const gone = [n, ...n.subs], jobs = [...gone].sort((a, b) => b.row.r - a.row.r).map(x => sheet().remove(x.row));
      save(Promise.all(jobs), k ? `המשימה נמחקה יחד עם ${k === 1 ? 'תת-משימה אחת' : k + ' תתי-משימות'}` : 'המשימה נמחקה', { undo: () => gone.forEach(x => save(sheet().add(Object.fromEntries(x.row.v.map((v, i) => ['#' + i, v]))))) });
    }, k ? `למחוק עם ${k === 1 ? 'תת-משימה אחת' : k + ' תתי-משימות'}? לחיצה נוספת מאשרת` : undefined);
  };
  if (!t) $('#t-title', d).focus();
}
export { form as taskForm };

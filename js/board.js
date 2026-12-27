// קנבן: המשימות מלשונית "משימות", הרשימות מלשונית "רשימות".
import { table, loaded, key, status } from './api.js';
import { $, $$, esc, icon, act, change, toast, save, open, close, twice, options, NEW, face, hue, empty, loading, dueText, isDate, today } from './ui.js';
import { render } from './app.js';

export const STATUS = ['לביצוע', 'בתהליך', 'ממתין', 'בוצע'], OPEN = 'פתוח', MAX_TOPICS = 8;
const LISTS = { owner: 'מבצעים', topic: 'נושאים', tag: 'תגיות' };
const NOUN = { owner: 'שם האחראי', topic: 'שם הנושא', tag: 'שם התגית' };
export const wants = [['kanban', 'משימות'], ['kanban', 'רשימות']];
const F = { by: 'status', q: '', owner: '', topic: '', tag: '' };
try { Object.assign(F, JSON.parse(sessionStorage.getItem('board') || '{}')); } catch { /* אין */ }
const keep = () => { try { sessionStorage.setItem('board', JSON.stringify(F)); } catch { /* אין */ } };

const sheet = () => table('kanban', 'משימות'), listSheet = () => table('kanban', 'רשימות');
export function tasks() {
  const t = sheet();
  if (!t) return [];
  return t.rows.map(row => {
    const v = n => t.val(row, n), st = v('סטטוס'), who = v('אחראי');
    return { row, id: v('מזהה') || 'r' + row.r, title: v('משימה'), topic: v('נושא'), owner: who === OPEN ? '' : who, status: STATUS.includes(st) ? st : STATUS[0], tags: v('תגיות').split(/\s*,\s*/).filter(Boolean), due: v('תג"ב'), notes: v('הערות') };
  }).filter(x => x.title);
}
export const list = kind => { const l = listSheet(), n = LISTS[kind]; return l && l.idx(n) >= 0 ? l.rows.map(r => l.val(r, n)).filter(x => x && x !== OPEN) : []; };
export const late = t => isDate(t.due) && t.due < today() && t.status !== 'בוצע';
const byId = id => tasks().find(t => t.id === id);

const COL = { title: 'משימה', topic: 'נושא', owner: 'אחראי', status: 'סטטוס', tags: 'תגיות', due: 'תג"ב', notes: 'הערות' };
const pack = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [COL[k], k === 'tags' ? v.join(', ') : k === 'owner' ? v || OPEN : v]));
export const edit = (t, o) => save(sheet().update(t.row, pack(o)));
export const create = o => save(sheet().add(pack({ status: STATUS[0], owner: '', ...o })), 'המשימה נוספה');
async function addTo(kind, name) {
  name = name.trim().replace(kind === 'tag' ? /,/g : /$^/, ' ').slice(0, kind === 'tag' ? 30 : 60);
  if (!name || list(kind).includes(name)) return name;
  if (kind === 'topic' && list('topic').length >= MAX_TOPICS) { toast(`אפשר עד ${MAX_TOPICS} נושאים`, { bad: true }); return ''; }
  return await save(listSheet().addToList(LISTS[kind], name, kind === 'topic' ? MAX_TOPICS : 0)) ? name : '';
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

// ---------- הלוח ----------
const GROUP = {
  status: { name: 'לפי סטטוס', cols: () => STATUS, set: v => ({ status: v }) },
  owner: { name: 'לפי אחראי', cols: ts => ['', ...new Set([...list('owner'), ...ts.map(t => t.owner).filter(Boolean)])], none: 'ללא אחראי', set: v => ({ owner: v }) },
  topic: { name: 'לפי נושא', cols: ts => ['', ...new Set([...list('topic'), ...ts.map(t => t.topic).filter(Boolean)])], none: 'ללא נושא', set: v => ({ topic: v }) }
};
const match = t => (!F.q || [t.title, t.notes, t.owner, t.topic, ...t.tags].join(' ').includes(F.q)) && (!F.owner || (F.owner === OPEN ? !t.owner : t.owner === F.owner)) && (!F.topic || t.topic === F.topic) && (!F.tag || t.tags.includes(F.tag));
const order = (a, b) => (isDate(a.due) ? a.due : '9') < (isDate(b.due) ? b.due : '9') ? -1 : (isDate(a.due) ? a.due : '9') > (isDate(b.due) ? b.due : '9') ? 1 : 0;

function card(t) {
  const by = F.by;
  return `<article class="card s${STATUS.indexOf(t.status)}${t.row.tmp ? ' tmp' : ''}" draggable="${!t.row.tmp}" data-id="${esc(t.id)}">
  <button class="ttl" data-act="task" data-id="${esc(t.id)}">${esc(t.title)}</button>
  ${t.topic && by !== 'topic' ? `<div class="tpc"><i style="background:${hue(t.topic)}"></i>${esc(t.topic)}</div>` : ''}
  ${t.tags.length ? `<div class="tags">${t.tags.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
  <div class="ft"><label class="own">${face(t.owner)}<select data-ch="task-owner" data-id="${esc(t.id)}" aria-label="אחראי על ${esc(t.title)}">${options(list('owner'), t.owner, { empty: 'ללא אחראי', add: true })}</select></label>
  ${t.due ? `<span class="due${late(t) ? ' late' : ''}">${esc(dueText(t.due))}</span>` : ''}
  ${by !== 'status' ? `<span class="pill p${STATUS.indexOf(t.status)}">${t.status}</span>` : ''}
  <label class="mv"><select data-ch="task-status" data-id="${esc(t.id)}" aria-label="סטטוס של ${esc(t.title)}">${options(STATUS, t.status)}</select></label></div></article>`;
}

export const board = {
  want: () => ({ tables: wants }),
  html() {
    if (!loaded(key(...wants[0]))) return head('') + (status.errors[key(...wants[0])] ? empty('הקנבן לא נטען', status.errors[key(...wants[0])]) : loading);
    const all = tasks(), ts = all.filter(match).sort(order), g = GROUP[F.by];
    const cols = g.cols(all).filter(c => c || F.by === 'status' || ts.some(t => !t[F.by]) || F.by === 'owner');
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
    <div class="board" data-keep="board">${cols.map(c => {
      const mine = ts.filter(t => t[F.by] === c), si = STATUS.indexOf(c);
      return `<section class="col${F.by === 'status' ? ' c' + si : ''}" data-col="${esc(c)}"><h2>${F.by === 'owner' ? face(c) : F.by === 'topic' && c ? `<i class="dot" style="background:${hue(c)}"></i>` : ''}<span>${esc(c || g.none)}</span><b>${mine.length}</b></h2>
      <form data-submit="quick" data-col="${esc(c)}"><input id="qa-${esc(c) || 'none'}" data-draft placeholder="משימה חדשה" aria-label="משימה חדשה, ${esc(c || g.none)}" maxlength="200" autocomplete="off"><button class="ic" aria-label="הוספה">${icon('plus')}</button></form>
      <div class="cards">${mine.map(card).join('') || `<p class="none">${filtered ? 'אין משימות שמתאימות לסינון' : 'אפשר לגרור לכאן משימה'}</p>`}</div></section>`;
    }).join('')}</div>`;
  }
};
const head = sub => `<div class="ph"><div><h1>משימות</h1><p>${sub}</p></div><div class="act"><button data-act="copy">${icon('link')}העתקת קישור</button><button class="go" data-act="task-new">${icon('plus')}משימה חדשה</button></div></div>`;

const withUndo = (t, o, msg) => {
  const was = Object.fromEntries(Object.keys(o).map(k => [k, t[k]]));
  save(sheet().update(t.row, pack(o)), msg, { undo: () => { const n = byId(t.id); if (n) edit(n, was); } });
};
act({
  by: el => { F.by = el.dataset.k; keep(); render(); },
  bclear: () => { Object.assign(F, { q: '', owner: '', topic: '', tag: '' }); keep(); render(); },
  quick: f => { const i = $('input', f), title = i.value.trim(); if (!title) return i.focus(); i.value = ''; create({ title, ...GROUP[F.by].set(f.dataset.col) }); },
  task: el => { const t = byId(el.dataset.id); if (t && !t.row.tmp) form(t); },
  'task-new': () => form(null),
  copy: async () => { try { await navigator.clipboard.writeText(location.href); toast('הקישור הועתק. הסיסמה נשלחת בנפרד'); } catch { toast(location.href); } }
});
change({
  bq: el => { F.q = el.value.trim(); keep(); render(); },
  bf: el => { const k = el.dataset.k; if (el.value === NEW) { el.value = F[k]; el.blur(); ask(k, () => render()); return; } F[k] = el.value; keep(); el.blur(); render(); },
  'task-owner': el => { const t = byId(el.dataset.id); el.blur(); if (!t) return; if (el.value === NEW) { el.value = t.owner; ask('owner', n => n && edit(byId(t.id), { owner: n })); return; } withUndo(t, { owner: el.value }, el.value ? `המשימה עברה אל ${el.value}` : 'המשימה ללא אחראי'); },
  'task-status': el => { const t = byId(el.dataset.id); el.blur(); if (t) withUndo(t, { status: el.value }, `הסטטוס עודכן: ${el.value}`); }
});

// גרירה בין עמודות
export let dragging = false;
let dragId = '';
document.addEventListener('dragstart', e => { const c = e.target.closest?.('.card'); if (!c) return; dragging = true; dragId = c.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); requestAnimationFrame(() => c.classList.add('drag')); });
document.addEventListener('dragover', e => { const c = dragId && e.target.closest?.('.col'); if (!c) return; e.preventDefault(); $$('.col.over').forEach(x => x !== c && x.classList.remove('over')); c.classList.add('over'); });
document.addEventListener('drop', e => {
  const c = dragId && e.target.closest?.('.col'), t = c && byId(dragId);
  if (!c) return;
  e.preventDefault(); dragging = false;
  if (t && t[F.by] !== c.dataset.col) withUndo(t, GROUP[F.by].set(c.dataset.col), `המשימה עברה אל ${c.dataset.col || GROUP[F.by].none}`);
});
document.addEventListener('dragend', () => { dragging = false; dragId = ''; render(true); });

// ---------- טופס משימה ----------
function form(t) {
  const cur = t || { title: '', topic: F.topic, owner: F.owner === OPEN ? '' : F.owner, status: STATUS[0], tags: F.tag ? [F.tag] : [], due: '', notes: '' };
  let tags = [...cur.tags];
  const d = open(t ? 'עריכת משימה' : 'משימה חדשה', `<form id="tf">
    <label for="t-title">משימה</label><textarea id="t-title" rows="2" maxlength="200" required>${esc(cur.title)}</textarea>
    <fieldset><legend>סטטוס</legend><div class="seg full">${STATUS.map(s => `<label><input type="radio" name="st" value="${s}"${s === cur.status ? ' checked' : ''}><span>${s}</span></label>`).join('')}</div></fieldset>
    <div class="g2"><div><label for="t-owner">אחראי</label><select id="t-owner">${options(list('owner'), cur.owner, { empty: 'ללא אחראי', add: true })}</select></div>
    <div><label for="t-topic">נושא</label><select id="t-topic">${options(list('topic'), cur.topic, { empty: 'ללא נושא', add: true })}</select></div></div>
    <label for="t-due">תג"ב</label><input id="t-due" type="date" value="${isDate(cur.due) ? cur.due : ''}">
    <fieldset><legend>תגיות</legend><div class="chips" id="t-tags"></div></fieldset>
    <label for="t-notes">הערות</label><textarea id="t-notes" rows="4" maxlength="2000">${esc(cur.notes)}</textarea>
    <div class="act"><button class="go">${t ? 'שמירה' : 'הוספת המשימה'}</button><button type="button" data-act="close">ביטול</button>${t ? `<button type="button" class="txt end" id="t-del">${icon('trash')}מחיקה</button>` : ''}</div></form>`);
  const drawTags = () => { $('#t-tags', d).innerHTML = [...new Set([...list('tag'), ...tags])].map(x => `<button type="button" class="chip" aria-pressed="${tags.includes(x)}" data-tag="${esc(x)}">${esc(x)}</button>`).join('') + '<button type="button" class="chip add" id="t-newtag">הוספה…</button>'; };
  drawTags();
  $('#t-tags', d).onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 't-newtag') return ask('tag', n => { if (n && !tags.includes(n)) tags.push(n); drawTags(); });
    const x = b.dataset.tag; tags = tags.includes(x) ? tags.filter(y => y !== x) : [...tags, x]; drawTags();
  };
  for (const k of ['owner', 'topic']) {
    const s = $('#t-' + k, d); let was = s.value;
    s.onchange = () => { if (s.value !== NEW) { was = s.value; return; } s.value = was; ask(k, n => { if (!n) return; s.innerHTML = options(list(k), n, { empty: k === 'owner' ? 'ללא אחראי' : 'ללא נושא', add: true }); s.value = was = n; }); };
  }
  $('#tf', d).onsubmit = e => {
    e.preventDefault();
    const o = { title: $('#t-title').value.trim().replace(/\s+/g, ' '), status: $('input[name=st]:checked', d).value, owner: $('#t-owner').value, topic: $('#t-topic').value, tags, due: $('#t-due').value || (isDate(cur.due) ? '' : cur.due), notes: $('#t-notes').value.trim() };
    if (!o.title) return;
    close();
    if (!t) return create(o);
    // רק מה שהשתנה נשלח, כדי ששני אנשים לא ידרסו זה את זה
    const diff = Object.fromEntries(Object.entries(o).filter(([k, v]) => String(v) !== String(cur[k])));
    if (Object.keys(diff).length) save(sheet().update((byId(t.id) || t).row, pack(diff)), 'המשימה עודכנה');
  };
  if (t) $('#t-del', d).onclick = e => twice(e.currentTarget, () => { close(); const n = byId(t.id) || t; save(sheet().remove(n.row), 'המשימה נמחקה', { undo: () => save(sheet().add(Object.fromEntries(n.row.v.map((v, i) => ['#' + i, v])))) }); });
  if (!t) $('#t-title', d).focus();
}
export { form as taskForm };

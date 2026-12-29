// טבלאות: כל הגיליונות שבתיקיית בוחן 3, לעריכה מתוך האתר.
import { table, get, loaded, call, refresh, key, status } from './api.js';
import { $, $$, esc, link, icon, act, change, toast, save, open, close, twice, options, empty, loading, isDate, dm } from './ui.js';
import { render, go } from './app.js';

const SHEET = 'application/vnd.google-apps.spreadsheet', KANBAN = 'kanban';
const V = { file: '', tab: '', n: 0, q: '', f: {}, sort: null, show: 150 }, tabs = {};
export let editing = false;
const files = () => [{ id: KANBAN, name: 'קנבן בוחן 3', fixed: ['משימות', 'רשימות'] }, ...(get('files') || []).filter(f => f.type === SHEET && f.name !== 'קנבן בוחן 3')];
const t = () => V.tab && table(V.file, V.tab, V.n);

async function loadTabs(file, fresh) {
  if (tabs[file] && !fresh) return;
  try { tabs[file] = await call('tabs', { file, fresh }); } catch (e) { tabs[file] = { error: e.message }; }
  render();
}
const tabList = f => f.fixed ? f.fixed.map(name => ({ name })) : tabs[f.id];
/** ערכים שחוזרים בעמודה, לסינון ולהשלמה. */
const distinct = (b, i) => [...new Set(b.rows.map(r => r.v[i]).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'he', { numeric: true }));
const show = (v, c) => c.type === 'bool' ? `<span class="ck${v === 'TRUE' ? ' on' : ''}">${v === 'TRUE' ? 'כן' : 'לא'}</span>` : isDate(v) ? dm(v) + '.' + v.slice(2, 4) : esc(v);

function side() {
  return `<aside class="side" aria-label="הגיליונות בתיקייה">${files().map(f => {
    const on = f.id === V.file, ts = tabList(f);
    return `<div class="${on ? 'on' : ''}"><button data-act="tfile" data-id="${esc(f.id)}" aria-expanded="${on}">${icon('table')}<span>${esc(f.name)}</span></button>${on ? ts?.error ? `<p class="err">${esc(ts.error)}</p>` : ts ? `<ul>${ts.map(x => `<li><a href="#/tables/${encodeURIComponent(f.id)}/${encodeURIComponent(x.name)}"${x.name === V.tab ? ' aria-current="page"' : ''}>${esc(x.name)}</a></li>`).join('')}</ul>` : '<p class="mute">טוען</p>' : ''}</div>`;
  }).join('')}${loaded('files') ? '' : status.errors.files ? `<p class="err">${esc(status.errors.files)}</p>` : '<p class="mute">טוען את התיקייה</p>'}<button data-act="tnew" class="add">${icon('plus')}טבלה חדשה</button></aside>`;
}

function rowsOf(b) {
  let rows = b.rows.filter(r => (!V.q || r.v.join(' ').includes(V.q)) && Object.entries(V.f).every(([i, x]) => !x || r.v[i] === x));
  if (V.sort) { const { i, d } = V.sort; rows = [...rows].sort((x, y) => d * (!x.v[i] - !y.v[i] ? d * (!x.v[i] - !y.v[i]) : x.v[i].localeCompare(y.v[i], 'he', { numeric: true }))); }
  return rows;
}

function grid() {
  const k = key(V.file, V.tab);
  if (!V.tab) return empty('בחרו טבלה', 'הטבלאות נקראות ישירות מהגיליונות שבתיקיית בוחן 3. כל עריכה כאן נשמרת בגיליון.');
  if (!loaded(k)) return status.errors[k] ? empty('הטבלה לא נטענה', status.errors[k]) : loading;
  const b = t(), f = files().find(x => x.id === V.file), url = f?.url || (V.file === KANBAN ? '' : ''), all = get(k).blocks;
  if (!b) return empty('הלשונית ריקה', 'כשתהיה בה שורת כותרות, הטבלה תופיע כאן.');
  const rows = rowsOf(b), fcols = b.cols.map((c, i) => [c, i, b.rows.length > 6 || c.options ? distinct(b, i) : []]).filter(([c, , d]) => c.type !== 'date' && d.length > 1 && d.length <= 25 && (c.options || d.length <= b.rows.length / 2)).slice(0, 4);
  const on = V.q || Object.values(V.f).some(Boolean), log = V.tab === 'יומן שינויים', ro = b.readonly || log;
  return `<div class="ph sub"><div><h1>${esc(V.tab)}</h1><p>${on ? `${rows.length} מתוך ${b.rows.length} שורות` : `${b.rows.length} שורות`}${b.data.cut ? ', מוצגות הראשונות' : ''}${ro ? (log ? ', נרשם אוטומטית' : ', מחושב בנוסחה ולכן לצפייה בלבד') : ''}</p></div><div class="act">${url ? `<a class="btn" href="${link(url)}" target="_blank" rel="noopener">${icon('out')}פתיחה בגיליון</a>` : ''}${ro ? '' : `<button class="go" data-act="radd">${icon('plus')}שורה חדשה</button>`}</div></div>
  ${all.length === 1 && b.title.length > 25 ? `<p class="tnote">${esc(b.title)}</p>` : ''}
  ${all.length > 1 ? `<div class="seg wrapx" role="group" aria-label="טבלאות בלשונית">${all.map((x, i) => `<button data-act="tblock" data-n="${i}" aria-pressed="${V.n === i}">${esc(x.title || x.cols[0].name)} <small>${x.rows.length}</small></button>`).join('')}</div>` : ''}
  <div class="tools"><label class="find">${icon('search')}<input id="tq" type="search" data-in="tq" value="${esc(V.q)}" placeholder="חיפוש בטבלה" aria-label="חיפוש בטבלה"></label>${fcols.map(([c, i, d]) => `<select id="tf${i}" data-ch="tfl" data-i="${i}" aria-label="סינון לפי ${esc(c.name)}" class="${V.f[i] ? 'on' : ''}">${options(d, V.f[i] || '', { empty: c.name + ': הכול' })}</select>`).join('')}${on ? '<button class="txt" data-act="tclear">ניקוי הסינון</button>' : ''}</div>
  ${rows.length ? `<div class="tw" data-keep="tw"><table><thead><tr>${b.cols.map((c, i) => `<th aria-sort="${V.sort?.i === i ? (V.sort.d > 0 ? 'ascending' : 'descending') : 'none'}"><button data-act="tsort" data-i="${i}">${esc(c.name)}${V.sort?.i === i ? icon(V.sort.d > 0 ? 'up' : 'down') : ''}</button></th>`).join('')}${ro ? '' : '<th class="opn"><span class="vh">עריכה</span></th>'}</tr></thead><tbody>${rows.slice(0, V.show).map(r => { const at = b.rows.indexOf(r); return `<tr data-r="${at}"${r.tmp ? ' class="tmp"' : ''}>${r.v.map((v, i) => `<td data-i="${i}"${ro || r.f?.includes(i) ? ' class="ro"' : ''}><div>${show(v, b.cols[i])}</div></td>`).join('')}${ro ? '' : `<td class="opn"><button data-act="redit" data-r="${at}">עריכה</button></td>`}</tr>`; }).join('')}</tbody></table></div>${rows.length > V.show ? `<button data-act="tmore">עוד ${Math.min(150, rows.length - V.show)} שורות</button>` : ''}` : empty(on ? 'אין שורות שמתאימות לסינון' : 'הטבלה ריקה', on || ro ? '' : 'השורה הראשונה שתוסיפו תישמר בגיליון.')}`;
}

export const tablesView = {
  want: () => ({ tables: V.tab ? [[V.file, V.tab]] : [], files: true }),
  enter([file, tab]) {
    file = file || V.file; tab = tab || (file === V.file ? V.tab : '');
    if (file !== V.file || tab !== V.tab) Object.assign(V, { file, tab, n: 0, q: '', f: {}, sort: null, show: 150 });
    if (file && file !== KANBAN) loadTabs(file);
  },
  html: () => `<div class="split${V.tab ? ' open' : ''}">${side()}<div class="pane">${V.tab ? `<a class="back" href="#/tables" data-act="tback">כל הטבלאות</a>` : ''}${grid()}</div></div>`
};

function field(c, i, v, b, id) {
  const label = `<label for="${id}">${esc(c.name)}</label>`;
  if (c.type === 'bool') return label + `<select id="${id}" data-c="${i}">${`<option value="FALSE">לא</option><option value="TRUE"${v === 'TRUE' ? ' selected' : ''}>כן</option>`}</select>`;
  // עמודה עם כמה ערכים בתא, מופרדים בפסיק: שדה טקסט, כדי שבחירה לא תמחק את האחרים
  const many = c.options && b.rows.some(r => r.v[i].includes(', ') && r.v[i].split(', ').every(x => c.options.includes(x)));
  if (c.options && !many) return label + `<select id="${id}" data-c="${i}">${options(c.options, v, { empty: '' })}</select>`;
  if (c.type === 'date' && (!v || isDate(v))) return label + `<input id="${id}" data-c="${i}" type="date" value="${esc(v)}">`;
  const d = many ? c.options : distinct(b, i), max = many ? 200 : 40;
  if (v.length > 60 || b.rows.some(r => r.v[i].length > 60)) return label + `<textarea id="${id}" data-c="${i}" rows="3" maxlength="5000">${esc(v)}</textarea>`;
  return label + `<input id="${id}" data-c="${i}" maxlength="5000" value="${esc(v)}"${d.length && d.length <= max ? ` list="${id}l"` : ''} autocomplete="off">` + (d.length && d.length <= max ? `<datalist id="${id}l">${d.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : '');
}

function rowForm(row) {
  const b = t(), auto = i => /^(מזהה|מס׳)$/.test(b.cols[i].name);
  const start = row ? row.v : b.cols.map((_, i) => V.f[i] || '');
  const d = open(row ? row.v.find(Boolean) || 'עריכת שורה' : 'שורה חדשה', `<form id="rf">${b.cols.map((c, i) => auto(i) ? '' : row?.f?.includes(i) ? `<label>${esc(c.name)}</label><p class="mute">${esc(row.v[i])} (נוסחה)</p>` : field(c, i, start[i], b, 'r' + i)).join('')}
  <div class="act"><button class="go">${row ? 'שמירה בגיליון' : 'הוספה לגיליון'}</button><button type="button" data-act="close">ביטול</button>${row ? `<button type="button" class="txt end" id="r-x">${icon('trash')}מחיקת השורה</button>` : ''}</div></form>`);
  $('#rf', d).onsubmit = e => {
    e.preventDefault();
    const o = {};
    $$('[data-c]', d).forEach(x => { if (x.value.trim() !== start[x.dataset.c] || (!row && x.value.trim())) o['#' + x.dataset.c] = x.value.trim(); });
    if (!Object.values(o).some(x => x && x !== 'FALSE') && !row) return toast('צריך למלא לפחות שדה אחד', { bad: true });
    close();
    if (row) save(b.update(row, o), 'נשמר בגיליון'); else save(b.add(o), 'השורה נוספה לגיליון');
  };
  if (row) $('#r-x', d).onclick = e => twice(e.currentTarget, () => { close(); save(b.remove(row), 'השורה נמחקה', { undo: () => save(b.add(Object.fromEntries(row.v.map((x, i) => ['#' + i, x])))) }); });
}

/** עריכה ישירה בתא: Enter שומר, Tab עובר לתא הבא, Esc מבטל. */
function cellEdit(td) {
  const b = t(), row = b?.rows[+td.parentElement.dataset.r], i = +td.dataset.i;
  if (!row || row.tmp || editing) return;
  const c = b.cols[i], v = row.v[i], tr = td.parentElement.dataset.r;
  if (c.type === 'bool') return save(b.update(row, { ['#' + i]: v === 'TRUE' ? 'FALSE' : 'TRUE' }));
  editing = true;
  const long = v.length > 40, w = td.offsetWidth;
  td.classList.add('ed');
  td.innerHTML = field({ ...c, name: '' }, i, v, b, 'ce').replace(/^<label.*?<\/label>/, '');
  const x = $('#ce', td);
  x.setAttribute('aria-label', c.name); td.style.minWidth = Math.max(w, long ? 280 : 120) + 'px';
  x.focus(); x.select?.();
  let done = false;
  const end = (ok, next) => {
    if (done) return; done = true; editing = false;
    if (ok && x.value.trim() !== v) save(b.update(row, { ['#' + i]: x.value.trim() }), 'נשמר בגיליון');
    render(true);
    if (next) { const n = $(`tr[data-r="${tr}"] td[data-i="${i + next}"]:not(.ro)`); if (n) cellEdit(n); }
  };
  x.onkeydown = e => {
    if (e.key === 'Escape') { e.stopPropagation(); end(false); } else if (e.key === 'Enter' && !(x.tagName === 'TEXTAREA' && e.shiftKey)) { e.preventDefault(); end(true); } else if (e.key === 'Tab') { e.preventDefault(); end(true, e.shiftKey ? -1 : 1); }
  };
  if (x.tagName === 'SELECT') x.onchange = () => end(true);
  x.onblur = () => end(true);
}
document.addEventListener('click', e => {
  const td = e.target.closest('.tw tbody td');
  if (!td || td.classList.contains('ro') || td.classList.contains('opn') || td.classList.contains('ed')) return;
  if (matchMedia('(max-width:700px)').matches) { const r = t()?.rows[+td.parentElement.dataset.r]; if (r && !r.tmp) rowForm(r); } else cellEdit(td);
});

function newTable() {
  const own = files().filter(f => !f.fixed);
  const d = open('טבלה חדשה', `<form id="nf"><label for="n-t">שם הטבלה</label><input id="n-t" maxlength="80" required autocomplete="off">
  <label for="n-c">עמודות, אחת בכל שורה</label><textarea id="n-c" rows="6" required placeholder="שם&#10;פלוגה&#10;סטטוס"></textarea>
  <label for="n-f">איפה לשמור</label><select id="n-f"><option value="">קובץ חדש בתיקיית בוחן 3</option>${own.map(f => `<option value="${esc(f.id)}">לשונית בקובץ ${esc(f.name)}</option>`).join('')}</select>
  <div class="act"><button class="go">יצירת הטבלה</button><button type="button" data-act="close">ביטול</button></div></form>`);
  $('#nf', d).onsubmit = async e => {
    e.preventDefault();
    const go1 = $('.go', d); go1.disabled = true; go1.textContent = 'יוצר בדרייב';
    try {
      const r = await call('table.create', { title: $('#n-t').value, cols: $('#n-c').value.split('\n'), file: $('#n-f').value });
      close(); toast('הטבלה נוצרה בתיקייה'); delete tabs[r.file];
      go(`#/tables/${encodeURIComponent(r.file)}/${encodeURIComponent(r.tab)}`); refresh();
    } catch (x) { go1.disabled = false; go1.textContent = 'יצירת הטבלה'; toast(x.message, { bad: true }); }
  };
}
act({
  tfile: async el => { const f = files().find(x => x.id === el.dataset.id); if (V.file === f.id) { Object.assign(V, { file: '', tab: '' }); return go('#/tables'); } Object.assign(V, { file: f.id, tab: '' }); render(); if (!f.fixed) await loadTabs(f.id); const ts = tabList(f); if (V.file === f.id && ts?.length === 1) go(`#/tables/${encodeURIComponent(f.id)}/${encodeURIComponent(ts[0].name)}`); },
  tback: () => { V.tab = ''; }, tnew: newTable, radd: () => rowForm(null), redit: el => { const r = t()?.rows[+el.dataset.r]; if (r && !r.tmp) rowForm(r); },
  tblock: el => { Object.assign(V, { n: +el.dataset.n, q: '', f: {}, sort: null, show: 150 }); render(); }, tmore: () => { V.show += 150; render(); }, tclear: () => { V.q = ''; V.f = {}; render(); },
  tsort: el => { const i = +el.dataset.i; V.sort = V.sort?.i !== i ? { i, d: 1 } : V.sort.d > 0 ? { i, d: -1 } : null; render(); }
});
change({ tq: el => { V.q = el.value.trim(); render(); }, tfl: el => { V.f[el.dataset.i] = el.value; el.blur(); render(); } });

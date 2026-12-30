// קבצים: כל מה שבתיקיית בוחן 3 בדרייב.
import { get, loaded, refresh, status } from './api.js';
import { esc, link, icon, act, change, toast, empty, loading, ago } from './ui.js';
import { render } from './app.js';

const TYPES = [[/spreadsheet|excel|csv/, 'גיליון', 'table', '#2f6b4f'], [/presentation|powerpoint/, 'מצגת', 'slides', '#b8480a'], [/document|word/, 'מסמך', 'doc', '#2b5d86'], [/pdf/, 'PDF', 'doc', '#a03050'], [/./, 'קובץ', 'doc', '#56655c']];
let q = '';
const local = t => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' }).format(t);
export const filesView = {
  want: () => ({ tables: [], files: true }),
  html() {
    const all = (get('files') || []).filter(f => !f.type.endsWith('.folder')), out = (get('files') || []).find(f => f.type.endsWith('.folder') && f.name === 'תוצרים שהוגשו'), fs = all.filter(f => !q || (f.name + ' ' + f.path.join(' ')).includes(q)).sort((a, b) => b.at - a.at);
    const groups = [...new Set(fs.map(f => f.path.join(' / ')))].sort((a, b) => a.length ? b.length ? a.localeCompare(b, 'he') : 1 : -1);
    return `<div class="ph"><div><h1>קבצים</h1><p>${loaded('files') ? `${all.length} קבצים בתיקיית בוחן 3 בדרייב` : ''}</p></div><div class="act">${out ? `<a class="btn" href="${link(out.url)}" target="_blank" rel="noopener">${icon('out')}תוצרים שהוגשו</a>` : ''}<button data-act="ffresh">${icon('sync')}רענון</button></div></div>
    <div class="tools"><label class="find">${icon('search')}<input id="fq" type="search" data-in="fq" value="${esc(q)}" placeholder="חיפוש קובץ" aria-label="חיפוש קובץ"></label></div>
    ${!loaded('files') ? (status.errors.files ? empty('התיקייה לא נטענה', status.errors.files) : loading) : fs.length ? groups.map(g => `<section class="fg"><h2>${esc(g || 'בתיקייה הראשית')}</h2><ul>${fs.filter(f => f.path.join(' / ') === g).map(f => { const [, n, i, c] = TYPES.find(t => t[0].test(f.type)); return `<li><a href="${link(f.url)}" target="_blank" rel="noopener"><span class="fi" style="background:${c}">${icon(i)}</span><span class="fn">${esc(f.name)}<small>${n}, עודכן ${esc(ago(local(f.at)))}</small></span></a>${n === 'גיליון' && f.type.includes('google') ? `<a class="btn" href="#/tables/${encodeURIComponent(f.id)}">עריכה כאן</a>` : ''}</li>`; }).join('')}</ul></section>`).join('') : empty('לא נמצאו קבצים')}`;
  }
};
act({ ffresh: async () => { await refresh(true); toast('התיקייה נקראה מחדש'); } });
change({ fq: el => { q = el.value.trim(); render(); } });

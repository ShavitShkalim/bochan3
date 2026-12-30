// ידיעות: קריאה של נוסח שירד (ידיעות, משימה ותוצר נדרש), והצגה שלו.
// ידיעה מזוהה רק לפי הכותרת שלה, "ידיעה 0.2.1 – כותרת". טקסט רגיל אף פעם לא נחתך לידיעות.
import { esc } from './ui.js';
import { OPENING, rich } from './drop.js';

const HEAD = /^ידיעה\s+(\S*\d)\s*(?:[–—:-]\s*(.*))?$/;

/** הנוסח של ידיעה אחת מתוך השורה שלה בגיליון. v מחזירה תא לפי שם העמודה. */
export function intelText(v) {
  const from = [v('מכלול'), v('מקור')].filter(Boolean).join(' – '), min = v('דקה באירוע'), place = v('מיקום').replace(/\.$/, ''), at = v('נ"צ');
  return [
    `ידיעה ${v('מספר ידיעה')}${v('כותרת') && ' – ' + v('כותרת')}`,
    [v('סוג ידיעה'), from, v('זירת הידיעה') && 'זירה: ' + v('זירת הידיעה'), min && `+${min} דק'`].filter(Boolean).join(' | '),
    v('נוסח'), v('הערות') && 'הערות:\n' + v('הערות'),
    [place && `מיקום: ${place}.`, at && `נ"צ: ${at}`].filter(Boolean).join(' '), v('מהימנות') && 'מהימנות: ' + v('מהימנות')
  ].filter(Boolean).join('\n');
}

/** items: הידיעות, task ו-want: המשימה והתוצר הנדרש, rest: כל השאר, כלומר רקע שאינו ידיעה. */
export function brief(text) {
  const out = { items: [], task: '', want: '', rest: '' };
  let to = 'rest', it = null;
  for (const line of String(text || '').replace(OPENING, '').split('\n')) {
    const l = line.trim(), h = l.match(HEAD), m = l.match(/^(משימה|תוצר נדרש):\s*(.*)$/);
    if (h) { out.items.push(it = { id: h[1], name: h[2] || '', lines: [] }); continue; }
    if (m) { it = null; to = m[1] === 'משימה' ? 'task' : 'want'; out[to] += (out[to] && '\n') + m[2]; continue; }
    if (!it && /^(זירות מעורבות|פיקודים מעורבים|מיקום):/.test(l)) to = 'rest';
    if (it) it.lines.push(l); else out[to] += '\n' + l;
  }
  for (const k of ['task', 'want', 'rest']) out[k] = out[k].trim().replace(/\n{3,}/g, '\n\n');
  out.items = out.items.map(({ id, name, lines }) => {
    const meta = lines[0]?.includes(' | ') ? lines[0] : '', body = lines.slice(meta ? 1 : 0).join('\n').trim();
    return { id, name, meta, body, text: [`ידיעה ${id}${name && ' – ' + name}`, meta, body].filter(Boolean).join('\n') };
  });
  return out;
}
/** האם הידיעה נמצאת בנוסח שירד לזירה. לפי המספר, ולכן גם אחרי שהנוסח נערך. */
export const has = (text, id) => brief(text).items.some(x => x.id === id);

export const title = x => `<b><bdi>${esc(x.id)}</bdi>${x.name ? ' ' + esc(x.name) : ''}</b>`;
export const meta = x => x.meta ? `<small>${esc(x.meta).replace(/[+-]\d+/g, '<bdi dir="ltr">$&</bdi>')}</small>` : '';
const block = x => `<li><p>${title(x)}</p>${meta(x)}${x.body ? `<p class="rich">${rich(x.body)}</p>` : ''}</li>`;
export const intelList = items => `<ol class="intel">${items.map(block).join('')}</ol>`;
/** הנוסח שירד, לתצוגה. בלי ידיעות הוא נראה בדיוק כמו שנכתב. */
export function briefing(text) {
  const b = brief(text), p = s => s ? `<p class="rich">${rich(s)}</p>` : '';
  if (!b.items.length) return `<div class="rich">${rich(text)}</div>`;
  return `<div class="bf">${p((text.match(OPENING)?.[0] || '').trim())}${p(b.rest)}${intelList(b.items)}${p(b.task && 'משימה: ' + b.task)}${p(b.want && 'תוצר נדרש: ' + b.want)}</div>`;
}

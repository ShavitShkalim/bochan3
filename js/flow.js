// התעבורה בין החמ"לים: המנהלת מורידה לפיקוד ידיעה עם שם הזירה שלה, הפיקוד מדווח לגדוד, והגדוד מעביר לפיקודים אחרים.
// למי מותר לשלוח נקבע בשרת, בקובץ Flow. כאן רק מציגים את מה שהוא מאפשר.
import { session, get, loaded, status, write, call, onChange, LS, FLOW, flowRooms, zonesOf, flowOn } from './api.js';
import { $, $$, esc, icon, act, open, close, save, toast, twice, empty, loading, hm } from './ui.js';
import { ago, due, tick, rich, beep, badge, fresh, pickDue, OPENING } from './drop.js';
import { brief, briefing, title as itemTitle, meta as itemMeta } from './intel.js';
import { render } from './app.js';

export const UP = 'דיווח', TASK = 'משימה', INFO = 'ידיעות', NOTE = 'עדכון', JOLT = 'הקפצה', GREEN = 'אור ירוק', FIXES = 'דגשים';
export const F = { sent: 'נשלח', seen: 'התקבל', answered: 'דווח', fix: 'חזר לתיקון', ok: 'אושר', off: 'בוטל' };
const CLS = { [F.sent]: 'down', [F.seen]: 'down', [F.answered]: 'wait', [F.fix]: 'fix', [F.ok]: 'ok', [F.off]: 'off' };
const START = 'תרגיל, תרגיל, תרגיל.';

export const me = () => session.room || 'hq';
export const R = id => flowRooms().find(r => r.id === id) || { id, name: id, kind: '', up: '' };
export const nameOf = id => R(id).name;
/** השם המלא, למשל "פיקוד דרום (פלוגה א׳)". */
export const fullName = id => { const r = R(id); return r.kind === 'bn' ? 'חמ"ל גדודי (מטכ"ל)' : r.kind === 'co' ? `${r.name} (${r.co})` : r.name; };
/** הזירות שכתובות בהודעה, לפי השורה "זירה:" או לפי הפרטים של כל ידיעה. */
export const zonesIn = text => { const known = zonesOf().map(z => z.short), got = [...String(text || '').matchAll(/(?:^|\| )זירה: ([^|\n]+)/gm)].flatMap(m => m[1].split(',').map(x => x.trim())); return known.filter(z => got.includes(z)); };
export const zoneTags = r => zonesIn(r.text).map(z => `<span class="zn">${esc(z)}</span>`).join('');
/** המנהלת והחמ"ל הגדודי ביידוע: "דיווח לחמ"ל הגדודי". */
export const toName = id => id === 'hq' ? 'מנהלת' : id === 'bn' ? 'חמ"ל הגדודי' : nameOf(id);
export const fromName = id => id === 'hq' ? 'המנהלת' : id === 'bn' ? 'החמ"ל הגדודי' : nameOf(id);
export const kids = id => flowRooms().filter(r => r.up === id);
/** למי החמ"ל הזה יכול לשלוח, מהקרוב לרחוק. */
const targets = () => me() === 'hq' ? flowRooms().filter(r => r.id !== 'hq') : [R(R(me()).up), ...kids(me())];

export const flowRows = () => get(FLOW)?.rows || [];
export const flowRow = id => flowRows().find(r => r.id === id);
export const darkRooms = () => get(FLOW)?.dark || [];
const limit = () => get(FLOW)?.max || 12000;
export const chip = r => `<span class="rs r-${CLS[r.status] || 'plan'}">${esc(r.status === F.sent && r.to === me() ? 'חדש' : r.status)}</span>`;
export const stamp = r => `<bdi>${esc(hm(r.at))}</bdi>`;
export const kindTag = k => `<span class="kd k-${{ [UP]: 'up', [JOLT]: 'jolt', [TASK]: 'task', [GREEN]: 'ok', [FIXES]: 'fix' }[k] || 'info'}">${esc(k)}</span>`;
const files = r => r.files?.length ? `<ul class="fl">${r.files.map(f => `<li>${icon('doc')}${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener"><bdi>${esc(f.name)}</bdi></a>` : `<button class="txt" data-act="fw-file" data-key="${esc(f.key)}"><bdi>${esc(f.name)}</bdi></button>`}</li>`).join('')}</ul>` : '';

// ---------- מה דורש טיפול ----------
const key = () => (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 14);
/** ידיעות ומשימות פתוחות עד שמדווחים. דיווח שהתקבל פתוח עד שמאשרים או מחזירים. כל השאר עד שמאשרים קבלה. */
function waits(r) {
  const who = me();
  if (r.status === F.off) return false;
  if (r.to === who) return r.kind === UP ? r.status !== F.ok && r.status !== F.fix : r.kind === TASK || r.kind === INFO ? who !== 'hq' && r.status !== F.answered : !r.seen;
  return r.from === who && r.status === F.fix && !flowRows().some(x => x.from === who && x.ref === r.id);
}

// ---------- שני חדרים באותו חמ"ל ----------
// לכל פיקוד שני חדרים שמחוברים יחד. מה שחדר אחד אישר או דיווח עליו נשאר "לטיפול" בחדר השני עד שגם שם ראו אותו.
// מה כבר ראו כאן נשמר בדפדפן של המחשב הזה, כי בשביל השרת שני החדרים הם אותו חמ"ל.
const shared = () => R(me()).kind === 'co', ackKey = () => 'ack.' + me();
const acks = () => { try { return JSON.parse(LS.get(ackKey()) || 'null'); } catch { return null; } };
const here = r => !shared() || (acks() || []).includes(r.id);
function ackHere(id) { if (shared() && id && !here({ id })) LS.set(ackKey(), JSON.stringify([...(acks() || []), id].slice(-600))); }
/** בכניסה הראשונה במחשב הזה, מה שכבר טופל לא חוזר כחדש. */
const baseline = () => { if (session.room && loaded(FLOW) && shared() && !acks()) LS.set(ackKey(), JSON.stringify(flowRows().filter(r => r.to === me() && !waits(r)).map(r => r.id).slice(-600))); };
const drafted = r => !!LS.get(`fd.${me()}.${r.id}.${R(me()).up}`);
/** טופל בחדר השני, וכאן עוד לא ראו אותו או שיש עליו טיוטה פתוחה. */
const late = r => shared() && r.to === me() && r.status !== F.off && !r.tmp && !waits(r) && (!here(r) || drafted(r));
export const todo = r => waits(r) || late(r);

// ---------- כרטיס ----------
const btn = (a, r, text, cls = '') => `<button class="${cls}" data-act="${a}" data-id="${esc(r.id)}">${text}</button>`;
/** head: כפתורים נוספים של המנהלת. */
export function card(r, extra = '') {
  const who = me(), mine = r.from === who, back = mine && r.status === F.fix, up = R(who).up, low = who !== 'hq' && kids(who).length, open = todo(r), b = [];
  if (!r.tmp && !mine) {
    if (!r.seen || !here(r)) b.push(btn('fw-seen', r, r.seen ? 'ראינו' : 'קיבלנו', 'ack'));
    if (r.kind === UP && open) b.push(btn('fw-ok', r, 'אישור הדיווח', 'go'), btn('fw-fix', r, 'החזרה לתיקון'));
    if (up && r.kind !== JOLT) b.push(btn('fw-up', r, `דיווח ל${esc(toName(up))}`, r.kind !== UP && open ? 'go' : ''));
    if (low && r.kind !== JOLT) b.push(btn('fw-pass', r, 'העברה לפיקודים'));
  }
  if (back) b.push(btn('fw-again', r, 'תיקון ושליחה מחדש', 'go'));
  if (mine && !r.seen && r.status === F.sent && !r.tmp) b.push(btn('fw-off', r, 'ביטול השליחה', 'txt'));
  return `<article class="job fj r-${back ? 'fix' : r.kind === JOLT ? 'fix' : r.kind === UP ? 'up' : 'down'}" data-id="${esc(r.id)}"><header><h2>${kindTag(r.kind)} ${zoneTags(r)} ${esc(r.title || r.kind)}</h2>${chip(r)}</header>
  <p class="meta"><span>${mine ? 'אל ' + esc(fromName(r.to)) : 'מאת ' + esc(fromName(r.from))}, ${stamp(r)}, ${ago(hm(r.at))}</span>${r.due && open ? `<span>לדווח עד <bdi>${esc(r.due)}</bdi>, ${due(r.due)}</span>` : ''}</p>
  ${r.note && (r.status === F.fix || r.status === F.ok) ? `<div class="fixbox"><b>${r.status === F.fix ? 'מה לתקן' : 'הערה עם האישור'}</b><p class="rich">${rich(r.note)}</p></div>` : ''}
  ${!mine && r.seen && !here(r) ? `<p class="unseen">${r.status === F.answered ? 'החדר השני של הפיקוד כבר דיווח על זה. אפשר להוסיף דיווח גם מכאן.' : 'החדר השני של הפיקוד כבר אישר קבלה.'}</p>` : ''}${briefing(r.text)}${files(r)}${extra}${b.length ? `<div class="act">${b.join('')}</div>` : ''}</article>`;
}
const line = r => `<li><details><summary>${kindTag(r.kind)}<span>${zoneTags(r)}${esc(r.title || r.kind)}<small>${r.from === me() ? 'אל ' + esc(fromName(r.to)) : 'מאת ' + esc(fromName(r.from))}, ${stamp(r)}${r.from === me() && r.seen ? `, נקרא ב-<bdi>${esc(r.seen)}</bdi>` : ''}</small></span>${chip(r)}</summary>${card(r)}</details></li>`;
const newest = a => [...a].reverse();

// ---------- המסך של חמ"ל ----------
export const flowView = {
  want: () => ({ tables: [], flow: true, alert: true }),
  html() {
    baseline();
    const r = R(me());
    if (!loaded(FLOW)) return `<div class="duty">${status.errors[FLOW] || status.state === 'error' ? empty('ההודעות לא נטענו', status.errors[FLOW] || status.msg) : loading}</div>`;
    const all = flowRows().filter(x => x.status !== F.off), open = all.filter(todo), rest = all.filter(x => !todo(x)), got = rest.filter(x => x.to === r.id), out = rest.filter(x => x.from === r.id);
    const rank = x => (x.status === F.fix ? 0 : x.kind === JOLT ? 1 : !x.seen ? 2 : 3);
    const way = r.kind === 'co' ? `חמ"ל אחד לשתי הזירות: ${esc(zonesOf(r.id).map(z => z.short).join(', '))}. על כל ידיעה רשום באיזו זירה היא. בונים תמונה אחת ומדווחים לחמ"ל הגדודי.` : 'הפיקודים מדווחים לכם. בונים תמונה אחת, מעבירים כל דבר לפיקודים שהוא נוגע להם, ומדווחים למנהלת.';
    return `<div class="ph duty"><div><h1>${esc(fullName(r.id))}</h1><p>${way}</p></div><div class="act"><button class="go" data-act="fw-new">${icon('plus')}${kids(r.id).length ? 'הודעה חדשה' : 'דיווח חדש'}</button></div></div>
    <div class="duty">${open.length ? `<h2 class="dh2">לטיפול <small>${open.length}</small></h2><div class="jobs">${[...open].sort((a, b) => rank(a) - rank(b)).map(x => card(x)).join('')}</div>` : empty('אין הודעות שמחכות לטיפול', 'הודעה חדשה תופיע כאן, עם צליל.')}
    ${out.length ? `<h2 class="dh2">מה שלחנו <small>${out.length}</small></h2><ul class="fls">${newest(out).map(line).join('')}</ul>` : ''}
    ${got.length ? `<h2 class="dh2">מה קיבלנו וטופל <small>${got.length}</small></h2><ul class="fls">${newest(got).map(line).join('')}</ul>` : ''}</div>`;
  },
  after: tick
};

// ---------- כתיבה ----------
/** שולח הודעות. list: לכל אחת to, kind, title, text, ואפשר גם due, ref, event ו-files. */
export function send(list, o = {}) {
  const k = o.key || key(), at = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' }).format(new Date());
  const body = list.map(m => ({ ...m, text: OPENING.test(m.text) || !m.text ? m.text : START + '\n\n' + m.text }));
  return write(FLOW, 'flow.send', { room: me(), key: k, list: body, ...(o.dark?.length && { dark: o.dark }) }, d => body.forEach((m, i) => d.rows.push({ id: k + '-' + i, at, from: me(), status: F.sent, seen: '', note: '', due: '', ref: '', root: '', event: '', ...m, files: [], tmp: true })));
}
export const mark = (r, set, note = '') => write(FLOW, 'flow.mark', { room: me(), id: r.id, set, note }, d => { const x = d.rows.find(y => y.id === r.id); if (x) Object.assign(x, set === 'seen' ? { seen: ' ', ...(x.status === F.sent && { status: F.seen }) } : { status: F[set], note, ...(set !== 'off' && { seen: x.seen || ' ' }) }); });

/** חלקים שאפשר לצרף להודעה: כל ידיעה בנפרד, ומה שנכתב סביבן כדיווח אחד. */
function blocks(r) {
  const b = brief(r.text), own = [b.rest, b.task && r.kind === UP ? b.task : ''].filter(Boolean).join('\n');
  return [...(own ? [{ id: 'r:' + r.id, head: `${r.kind} מאת ${fromName(r.from)}, ${hm(r.at)}`, text: own, from: r }] : []), ...b.items.map(i => ({ id: 'i:' + i.id, item: i, text: i.text, from: r }))];
}
const inPlain = b => `${b.head}: ${b.text}`;

/**
 * חלון הכתיבה. base: ההודעה שעליה עונים או שאותה מעבירים. to: למי מסומן מראש. again: תיקון של דיווח שחזר.
 */
export function compose({ base, to = [], again } = {}) {
  const who = me(), all = targets(), up = R(who).up, only = all.length === 1, dk = `fd.${who}.${base?.id || 'new'}.${to[0] || ''}`, isUp = id => id === up;
  const pick = new Set(only ? [all[0].id] : to), list = [], seen = new Set(), on = new Set();
  const put = (r, mark) => blocks(r).forEach(b => { if (seen.has(b.id)) return; seen.add(b.id); list.push(b); if (mark) on.add(b.id); });
  if (base && !again) put(base, true);
  // לריכוז תמונה: גם מה שהגיע מאחרים בשעות האחרונות, לא מסומן
  if (who !== 'hq' && !again) newest(flowRows()).filter(r => r.to === who && r.kind !== JOLT && r.status !== F.off && r !== base).slice(0, 25).forEach(r => put(r, false));
  const old = again && brief(again.text), text0 = LS.get(dk) || (again ? again.text.replace(OPENING, '') : '');
  let files_ = [], kind = TASK, busy = false;
  const group = r => `<button type="button" class="chip" data-to="${r.id}" aria-pressed="${pick.has(r.id)}">${esc(r.id === up ? toName(up) : r.kind === 'co' ? r.short : 'חמ"ל גדודי')}</button>`;
    const d = open(again ? 'תיקון הדיווח' : only || (to.length === 1 && isUp(to[0])) ? `דיווח ל${toName(to[0] || all[0].id)}` : base ? 'העברה' : 'הודעה חדשה', `<form id="fw">
  ${only ? '' : `<fieldset><legend>אל מי</legend><div class="chips tog">${all.map(group).join('')}</div></fieldset>`}
  <fieldset id="fw-k"><legend>סוג ההודעה</legend><div class="seg full">${[[TASK, 'משימה, עם דיווח חזרה'], [NOTE, 'עדכון, לידיעה']].map(([k, n]) => `<label><input type="radio" name="fk" value="${k}"${k === kind ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>
  <label for="fw-n">כותרת</label><input id="fw-n" maxlength="120" required autocomplete="off" value="${esc(again?.title || base?.title || '')}">
  <label for="fw-t" id="fw-l"></label><textarea id="fw-t" rows="${again ? 10 : 6}" maxlength="${limit()}">${esc(text0)}</textarea>
  ${list.length ? `<fieldset><legend>מה מצרפים מההודעות שהתקבלו</legend><ul class="pick-i" id="fw-b">${list.map((b, i) => `<li><label class="ck1"><input type="checkbox" data-b="${i}"${on.has(b.id) ? ' checked' : ''}><span>${b.item ? itemTitle(b.item) + itemMeta(b.item) : `<b>${esc(b.head)}</b><small>${esc(b.text.slice(0, 110))}</small>`}</span></label></li>`).join('')}</ul></fieldset>` : ''}
  <div class="att"><ul class="fl" id="fw-fl"></ul><button type="button" class="pick" id="fw-fp">${icon('clip')}צירוף קבצים</button><input type="file" id="fw-ff" multiple hidden><small class="mute">עד 5 קבצים, 20 MB לקובץ.</small></div>
  <fieldset id="fw-dd"><legend>זמן לדיווח</legend><div class="chips" id="fw-d"></div></fieldset>
  <p class="err" id="fw-e" role="alert"></p><div class="act"><button class="go">שליחה</button><button type="button" data-act="close">ביטול</button></div></form>`, true);
  const x = $('#fw-t', d), when = pickDue($('#fw-d', d), 0), go = $('.go', d), err = m => { $('#fw-e', d).textContent = m; };
  const paint = () => {
    const down = !pick.size || [...pick].some(id => !isUp(id));
    $('#fw-k', d).hidden = !down; $('#fw-dd', d).hidden = !down || kind !== TASK;
    $('#fw-l', d).textContent = down ? (kind === TASK ? 'מה נדרש' : 'מה חשוב שיידעו') : 'מה קרה, מה המשמעות ומה ההמלצה';
    $('#fw-fl', d).innerHTML = files_.map((f, i) => `<li>${icon('doc')}<bdi>${esc(f.name)}</bdi><button type="button" class="ic" data-fx="${i}" aria-label="הסרת ${esc(f.name)}">${icon('x')}</button></li>`).join('');
  };
  paint();
  d.querySelectorAll('[data-to]').forEach(b => { b.onclick = () => { const id = b.dataset.to; if (pick.has(id)) pick.delete(id); else pick.add(id); b.setAttribute('aria-pressed', pick.has(id)); err(''); paint(); }; });
  $$('[name=fk]', d).forEach(r => { r.onchange = () => { kind = r.value; paint(); }; });
  $$('[data-b]', d).forEach(c => { c.onchange = () => { const b = list[+c.dataset.b]; if (c.checked) on.add(b.id); else on.delete(b.id); }; });
  x.oninput = () => LS.set(dk, x.value);
  $('#fw-fp', d).onclick = () => $('#fw-ff', d).click();
  $('#fw-ff', d).onchange = e => { for (const f of e.target.files) { if (f.size > 20 * 1048576) err(`${f.name} גדול מ-20 MB.`); else if (files_.length < 5) files_.push(f); } e.target.value = ''; paint(); };
  $('#fw-fl', d).onclick = e => { const b = e.target.closest('[data-fx]'); if (b) { files_.splice(+b.dataset.fx, 1); paint(); } };
  $('#fw', d).onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    const chosen = list.filter(b => on.has(b.id)), body = [x.value.trim(), ...chosen.filter(b => !b.item).map(inPlain), ...chosen.filter(b => b.item).map(b => b.text)].filter(Boolean).join('\n\n'), name = $('#fw-n', d).value.trim();
    if (!pick.size) return err('צריך לבחור אל מי.');
    if (!body && !files_.length) { x.focus(); return err('צריך לכתוב משהו, או לצרף.'); }
    if (body.length + 30 > limit()) return err(`הנוסח ארוך מדי: ${body.length} תווים, ואפשר עד ${limit()}. כדאי לצרף פחות.`);
    busy = go.disabled = true;
    let keys;
    try { keys = await uploadAll(files_, t => { go.textContent = t; }); } catch (z) { busy = go.disabled = false; go.textContent = 'שליחה'; return err(z.message); }
    const till = when();
    if (base) ackHere(base.id);
    close();
    const p = save(send([...pick].map(id => ({ to: id, kind: isUp(id) ? UP : kind, title: name, text: body, ref: (again || base)?.id || '', files: keys, ...(!isUp(id) && kind === TASK && { due: till }) }))), pick.size === 1 ? `נשלח אל ${fromName([...pick][0])}` : `נשלח ל-${pick.size} חמ"לים`);
    // הטיוטה נמחקת רק אחרי שהשרת אישר
    if (await p) { LS.set(dk, ''); render(); }
  };
  if (old || !base) $('#fw-n', d).focus(); else x.focus();
}

const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(new Error(f.name + ' לא נקרא. ייתכן שהוא נמחק או השתנה')); r.readAsDataURL(f); });
async function uploadAll(fs, say) {
  const out = [];
  for (const [i, f] of fs.entries()) { say(`שולח קובץ ${i + 1} מתוך ${fs.length}`); f.key ||= (await call('flow.upload', { room: me(), name: f.name, type: f.type, data: await b64(f) }, 330000)).key; out.push(f.key); }
  return out;
}

function fixForm(r) {
  const d = open('החזרה לתיקון', `<form id="ffx"><p>${esc(r.title)}, מאת ${esc(fromName(r.from))}</p><label for="ffx-n">מה לתקן</label><textarea id="ffx-n" rows="4" maxlength="3000" required></textarea><div class="act"><button class="go">החזרה</button><button type="button" data-act="close">ביטול</button></div></form>`);
  $('#ffx', d).onsubmit = e => { e.preventDefault(); const n = $('#ffx-n', d).value.trim(); if (!n) return; close(); save(mark(r, 'fix', n), 'הדיווח חזר לתיקון'); };
}
const on = f => b => { const r = flowRow(b.dataset.id); if (r && !r.tmp) f(r, b); };
act({
  'fw-new': () => compose({ to: me() === 'hq' || kids(me()).length ? [] : [R(me()).up] }),
  'fw-seen': on(r => { ackHere(r.id); if (r.seen) { dark(); return render(true); } return save(mark(r, 'seen'), `${fromName(r.from)} ${r.from === 'hq' ? 'רואה' : 'יראה'} שההודעה התקבלה`); }),
  'fw-up': on(r => compose({ base: r, to: [R(me()).up] })), 'fw-pass': on(r => compose({ base: r })),
  'fw-again': on(r => compose({ base: r, to: [r.to], again: r })),
  'fw-ok': on(r => save(mark(r, 'ok'), 'הדיווח אושר')), 'fw-fix': on(fixForm),
  'fw-off': on((r, b) => twice(b, () => save(mark(r, 'off'), 'השליחה בוטלה'), 'לבטל? לחיצה נוספת מאשרת')),
  'fw-file': async b => {
    b.disabled = true;
    try {
      const f = await call('flow.file', { room: me(), key: b.dataset.key }, 120000), u = URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data), c => c.charCodeAt(0))], { type: f.type }));
      Object.assign(document.createElement('a'), { href: u, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    } catch (e) { toast(e.message, { bad: true }); }
    b.disabled = false;
  }
});

// ---------- מסך שחור ----------
const veil = document.createElement('div');
veil.id = 'veil'; veil.hidden = true; veil.setAttribute('role', 'alertdialog'); veil.setAttribute('aria-label', 'המחשבים מושבתים. תרגיל');
document.body.append(veil);
let shown = '';
/** מכסה את כל המסך כל עוד המנהלת לא שחררה. הקפצות מוצגות מעליו. נשמר בדפדפן, כדי שרענון או ניתוק לא יחזירו את המסך. */
function dark() {
  baseline();
  if (!session.room || !session.password || !flowOn()) { veil.hidden = true; shown = ''; return; }
  const d = get(FLOW);
  if (d) LS.set('dark', d.dark ? session.room : '');
  const on = d ? d.dark : LS.get('dark') === session.room, jolts = (d?.rows || []).filter(r => r.kind === JOLT && r.to === session.room && r.status !== F.off && (!r.seen || !here(r)));
  const h = on || jolts.length ? `${on ? '<div class="vl-f"><img src="img/iran.svg" alt=""></div>' : ''}<div class="vl-j">${jolts.map(r => `<article>${`<header><b>הקפצה</b>${stamp(r)}</header>`}<h2>${esc(r.title)}</h2><div class="rich">${rich(r.text)}</div><button class="go" data-act="fw-seen" data-id="${esc(r.id)}">קיבלנו, יוצאים לביצוע</button></article>`).join('')}</div>${on ? '<small class="vl-x">תרגיל</small>' : ''}` : '';
  if (h !== shown) {
    veil.innerHTML = shown = h; veil.className = on ? 'on' : 'pop'; veil.hidden = !h;
    if (h) { close(); document.activeElement?.blur(); }
  }
  for (const x of [$('#main'), $('#top')]) x.inert = !!h;
}

// ---------- התראות ----------
const news = fresh();
export const quietFlow = () => { news.reset(); veil.hidden = true; shown = ''; for (const x of [$('#main'), $('#top')]) x.inert = false; };
onChange(() => {
  if (!flowOn()) return;
  if (session.room) dark();
  if (!loaded(FLOW)) return;
  baseline();
  const wait = flowRows().filter(r => !r.tmp && todo(r)), hit = news(wait.map(r => r.id + '|' + (r.status === F.fix ? 'fix' : '')));
  if (session.room) badge(wait.length);
  if (!hit.length) return;
  const r = flowRow(hit.at(-1).split('|')[0]);
  beep(); toast(r.from === me() ? `דיווח חזר לתיקון: ${r.title}` : `${r.kind} מאת ${fromName(r.from)}: ${r.title}`);
});

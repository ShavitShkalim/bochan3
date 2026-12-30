// תמונת המצב, חלק הנתונים: מה קורה בכל גזרה, איזה סד"כ יש בה, ואיפה כל דבר מאויש. בלי ציור.
import { table, get, loaded, call, refresh, status, key, session, flowOn, flowRooms } from './api.js';
import { flowRows } from './flow.js';
import { now, ms, today } from './ui.js';
import { tint } from './map.js';
import { events, marksWant } from './schedule.js';
import { wants } from './board.js';

const SHEET = 'application/vnd.google-apps.spreadsheet', MIN = 6e4;
/** הלשוניות של המסך, בקובץ הנתונים. ההקמה מהאתר יוצרת אותן עם העמודות האלה. */
export const TABS = {
  state: ['מצב גזרות', ['מזהה', 'זירה', 'גזרה', 'מצב', 'תמונת מצב', 'עודכן', 'עדכן']],
  force: ['סד"כ ואיוש', ['מזהה', 'זירה', 'גזרה', 'כוח', 'סוג', 'מיקום', 'נקודה במפה', 'תקן', 'מצבה', 'אחראי', 'מצב', 'הערות', 'עודכן', 'עדכן']],
  inc: ['אירועים בגזרות', ['מזהה', 'זמן', 'זירה', 'גזרה', 'מה קורה', 'דחיפות', 'מיקום', 'נקודה במפה', 'סטטוס', 'מטפל', 'עודכן', 'עדכן']]
};
/** רמות המצב, כמו ארבעת השלבים של התרחיש. */
export const LEVELS = ['שגרה', 'התראה', 'חירום', 'מלחמה'];
export const URGENT = 'דחוף', URGENCY = ['רגיל', URGENT], INC = ['פתוח', 'בטיפול', 'נסגר'], CLOSED = 'נסגר';
export const KINDS = ['לוחם', 'איסוף', 'אש', 'הגנה אווירית', 'הנדסה', 'רפואה', 'לוגיסטיקה', 'קשר', 'עורף', 'אחר'], POST = 'חמ"ל';
export const FORCE = ['בעמדה', 'במשימה', 'בתנועה', 'עתודה', 'לא כשיר'];
const COMMANDER = 'ק. אג"ם', STALE = [90, 30, 30, 30];   // אחרי כמה דקות בלי עדכון הגזרה מסומנת, לפי הרמה

const T = k => table('data', TABS[k][0]);
export const tab = T;
const ZONES = ['data', 'זירות במפה'], ROOMS = ['data', 'חמ"לים'], LOG = ['data', 'יומן אירועים'];
/** קובץ ניהול התרחיש מזוהה לפי שמו בתיקייה. אם יש כמה, החדש ביותר. */
export const scenario = () => (get('files') || []).filter(f => f.type === SHEET && /ניהול התרחיש/.test(f.name)).sort((a, b) => b.at - a.at)[0]?.id;
const RUN = 'מהלך הבוחן', SPLIT = 'משימות לזירות', CHECK = 'ממתין לבדיקה', FIX = 'חזר לתיקון', GREEN = 'אור ירוק', GOT = 'התקבל', SLOW = 10;   // אחרי כמה דקות אירוע שלא חולק דורש טיפול
/** הקישור לאירוע תרחיש במסך "אירועים", שם מורידים ובודקים אותו. */
export const runLink = id => '#/events/' + encodeURIComponent(id);
const sc = name => { const f = scenario(); return f && table(f, name); };
/** האם החמ"ל הגדודי כבר יכול להוריד לזירות. הכנת הגיליון במסך "אירועים" יוצרת יחד את העמודה הזאת ואת הלשונית. */
const splits = () => sc(RUN)?.idx('מזהה הורדה') >= 0;

export function want() {
  const f = scenario();
  return {
    tables: [...Object.values(TABS).map(([t]) => ['data', t]), LOG, [...ZONES, MIN], [...ROOMS, MIN], [...marksWant, MIN],
      ...(f ? [[f, RUN], ...(splits() ? [[f, SPLIT]] : []), [f, 'כל האירועים', 5 * MIN], [f, 'רשימות', 5 * MIN]] : []),
      // מי שעוד לא אמר מי הוא נשאל מיד, ובשביל זה צריך את רשימת השמות
      ...(session.who ? [] : [[...wants[1], 5 * MIN]])],
    events: true, flow: flowOn(), files: !loaded('files')
  };
}

// ---------- הקמה ----------
const errorOf = k => status.errors[key('data', TABS[k][0])];
/** הלשוניות שעוד לא קיימות בקובץ. */
export const missing = () => Object.keys(TABS).filter(k => !loaded(key('data', TABS[k][0])) && /לא נמצאה הלשונית/.test(errorOf(k) || ''));
export const failed = () => status.errors[key(...ZONES)] || Object.keys(TABS).map(errorOf).find(e => e && !/לא נמצאה הלשונית/.test(e)) || '';
export const ready = () => loaded(key(...ZONES)) && Object.keys(TABS).every(k => loaded(key('data', TABS[k][0])));
/** עמודות שמישהו מחק או שינה בגיליון. בלעדיהן מה שנרשם בהן היה הולך לאיבוד. */
export const broken = () => Object.values(TABS).map(([name, cols]) => { const t = table('data', name); return [name, cols.filter(c => !t || t.idx(c) < 0)]; }).filter(x => x[1].length);
export async function build() {
  for (const k of missing()) {
    const [title, cols] = TABS[k];
    try { await call('table.create', { file: 'data', title, cols }); } catch (e) { if (!/כבר יש לשונית/.test(e.message)) throw e; }
  }
  await refresh(true);
}

// ---------- קריאה ----------
const rowsOf = t => t ? t.rows.map(row => ({ row, v: n => t.val(row, n) })) : [];
const list = s => s.split(/[,\n]/).map(x => x.trim()).filter(Boolean);
/** מזהה של שורה. שורה שהוקלדה ישר בגיליון בלי מזהה מוכרת לפי מספרה, ושורה שעוד נשמרת מחזירה ריק. */
const idIn = (row, v) => v('מזהה') || (row.tmp ? '' : '#' + row.r);
/** השורה כמו שהיא עכשיו בטבלה, אחרי מה שאחרים שינו בינתיים. */
export const rowOf = (k, id) => { const t = T(k); return id && t?.rows.find(r => (id[0] === '#' ? '#' + r.r : t.val(r, 'מזהה')) === id); };
const plain = s => s.replace(/["'׳״’`\s]/g, '');
const num = s => /^\d+$/.test(s) ? +s : null;
export const point = s => { const m = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(s); return m ? [+m[1], +m[2]] : null; };
/** מה שנרשם בעמודות "עודכן" ו"עדכן". חצות בדיוק חוזרת מהגיליון כתאריך בלי שעה, ולכן נרשמת דקה אחריה. */
export const stamp = () => ({ 'עודכן': now().replace(' 00:00', ' 00:01'), 'עדכן': session.who });
const passed = s => s ? Math.max(0, (ms(now()) - ms(s)) / MIN) : Infinity;
/** שעה בלי תאריך, כמו שנרשמת בקובץ התרחיש: הפעם האחרונה שהשעה הזאת הייתה. */
function lastTime(s) {
  if (/^\d{4}-/.test(s)) return s;
  const m = /(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return '';
  const at = `${today()} ${m[1].padStart(2, '0')}:${m[2]}`;
  return ms(at) - ms(now()) > 30 * MIN ? new Date(ms(at) - 864e5).toISOString().slice(0, 16).replace('T', ' ') : at;
}

/** זירות וגזרות כמו בגיליון. שורה בלי שם גזרה היא הזירה כולה, ושורה בלי שם זירה ממשיכה את זו שמעליה. */
function zoneList() {
  const zones = [];
  rowsOf(table(...ZONES)).forEach(({ v }) => {
    const name = v('זירה') || zones.at(-1)?.name;
    if (!name) return;
    let z = zones.find(x => x.name === name);
    if (!z) zones.push(z = { name, color: '', parts: [] });
    z.color ||= v('צבע');
    const part = v('גזרה') === name ? '' : v('גזרה');
    let p = z.parts.find(x => x.name === part);
    if (!p) z.parts.push(p = { name: part, areas: [] });
    p.areas.push(...list(v('אזורים במפה')));
  });
  return zones.map((z, i) => ({ ...z, color: tint(z.color, i) }));
}
export const idOf = (zone, part) => part ? zone + '/' + part : zone;
export const postId = (zone, role) => [POST, zone, role].join('/');

/**
 * האירועים שירדו בתרחיש. מה שעוד לא ירד לא חוזר מכאן, כדי שלא יופיע במסך שמוקרן מול צוערים.
 * מאותה סיבה אירוע פתוח משויך רק לזירות שהחמ"ל הגדודי הוריד להן משימה, ולא לאלה שתוכננו: החלוקה היא המבחן שלו.
 * parts: המשימות של הזירות, או ריק כשעוד אין הורדה לזירות. held: האירוע אצל החמ"ל הגדודי, ועוד לא חולק.
 */
function dropped(zoneOf) {
  const id0 = s => s.trim().replace(/^'/, ''), on = splits(), tasks = rowsOf(sc(SPLIT)).filter(({ v }) => v('סטטוס') !== 'בוטל').map(({ v }) => ({ event: id0(v('מספר אירוע')), drop: id0(v('מזהה הורדה')), zones: v('זירה') ? list(v('זירה')) : zoneOf(v('חמ"ל')), status: v('סטטוס'), seen: !!v('אישור קבלה'), due: v('להגשה עד') }));
  // כשהאירוע ירד ישר לזירות, הפיקוד רואה אותו לפי ההודעות שהגיעו לזירות שלו
  if (flowOn()) for (const r of flowRows()) {
    if (!r.event || r.from !== 'hq' || r.kind === 'הקפצה' || r.status === 'בוטל') continue;
    const to = flowRooms().find(x => x.id === r.to), co = to?.kind === 'ar' ? flowRooms().find(x => x.id === to.up) : to;
    tasks.push({ event: r.event, drop: r.root.replace(/-\d+$/, ''), zones: co?.short ? [co.short] : [], status: { 'נשלח': 'ירד', 'דווח': GOT }[r.status] || 'ירד', seen: !!r.seen, due: r.due });
  }
  const run = rowsOf(sc(RUN)), bank = new Map(rowsOf(sc('כל האירועים')).map(({ v }) => [v('מספר אירוע'), v]));
  return run.filter(({ v }) => !['', 'מתוכנן', 'בוטל', 'לא מתוכנן לרדת'].includes(v('סטטוס'))).map(({ v }) => {
    const b = bank.get(v('מספר אירוע')) || (() => ''), lead = b('זירה מובילה'), open = v('סטטוס') !== GREEN, plan = list(b('זירות מעורבות'));
    const parts = on ? tasks.filter(t => t.event === id0(v('מספר אירוע')) && t.drop === id0(v('מזהה הורדה'))) : null, went = parts?.flatMap(t => t.zones) || [];
    return { id: v('מספר אירוע'), name: v('שם אירוע'), status: v('סטטוס'), at: lastTime(v('שעת הורדה')), stage: parseInt(b('שלב'), 10) || 0, zones: !on ? plan : open ? [...new Set(went)] : [...new Set([...plan, ...went])], lead, place: b('מיקום במפה'), open, parts, held: on && open && !parts.length };
  });
}
export const roles = () => { const own = rowsOf(sc('רשימות')).map(({ v }) => v('מכלול')).filter(Boolean); return own.length ? [COMMANDER, ...own] : []; };

/** איפה הפלוגה של הזירה עכשיו, לפי היומן: בחמ"ל, או בחוץ בקרב מגע או בדיבייט. */
function presence(zone, company, es) {
  const n = ms(now()), out = /קרב מגע|דיבייט/, on = e => !['בוטל', 'נדחה'].includes(e.mark);
  // השורה ביומן היא "פיקוד X", "פיקוד X (פלוגה א׳)" או רק הפלוגה
  const lane = e => plain((e.laneName || '').replace(/\s*\(.*$/, ''));
  const mine = es.filter(e => on(e) && out.test(e.name) && (lane(e) === plain('פיקוד ' + zone) || (company && lane(e) === plain(company))));
  const cur = mine.find(e => n >= e.from && n < e.to), next = mine.find(e => e.from > n && e.from - n <= 45 * MIN);
  return { out: cur, next: !cur && next };
}
const sum = fs => {
  const known = fs.filter(f => f.need != null && f.have != null);
  return { need: known.reduce((s, f) => s + f.need, 0), have: known.reduce((s, f) => s + f.have, 0), blank: fs.filter(f => f.have == null).length, n: fs.length };
};
export const total = sum;

/** כל תמונת המצב. נבנית מחדש בכל ציור, כי הנתונים קטנים והזמנים בה זזים. */
export function picture() {
  const es = events(), crew = new Map(rowsOf(table(...ROOMS)).flatMap(({ v }) => list(v('זירה')).map(z => [z, v('חמ"ל')])));
  const drops = dropped(room => [...crew].filter(([, c]) => plain(c) === plain(room)).map(([z]) => z)), stage = Math.max(0, ...drops.map(d => d.stage));
  // בלי קביעה ידנית, המצב של זירה הוא השלב הגבוה ביותר מבין אירועי התרחיש שירדו אליה
  const reach = zone => { const own = drops.filter(d => !d.held && (!d.zones.length || d.zones.includes(zone))), top = Math.max(0, ...own.map(d => d.stage)); return { top, since: own.filter(d => d.stage === top).map(d => d.at).filter(Boolean).sort()[0] || '' }; };
  const states = new Map(rowsOf(T('state')).map(({ row, v }) => [v('מזהה') || idOf(v('זירה'), v('גזרה')), { row, level: LEVELS.indexOf(v('מצב')), text: v('תמונת מצב'), at: v('עודכן'), by: v('עדכן') }]));
  const place = v => ({ zone: v('זירה'), part: v('גזרה') === v('זירה') ? '' : v('גזרה') });
  const all = rowsOf(T('force')).map(({ row, v }) => ({ row, id: idIn(row, v), ...place(v), name: v('כוח'), kind: v('סוג'), place: v('מיקום'), point: point(v('נקודה במפה')), need: num(v('תקן')), have: num(v('מצבה')), boss: v('אחראי'), status: v('מצב'), notes: v('הערות'), at: v('עודכן'), by: v('עדכן') })).filter(f => f.name && f.zone);
  const incs = rowsOf(T('inc')).map(({ row, v }) => ({ row, id: idIn(row, v), ...place(v), text: v('מה קורה'), urgent: v('דחיפות') === URGENT, place: v('מיקום'), point: point(v('נקודה במפה')), status: INC.includes(v('סטטוס')) ? v('סטטוס') : INC[0], owner: v('מטפל'), start: v('זמן'), at: v('עודכן') || v('זמן'), by: v('עדכן') })).filter(i => i.text && i.zone);
  incs.sort((a, b) => (a.status === CLOSED) - (b.status === CLOSED) || b.urgent - a.urgent || (a.start < b.start ? 1 : -1));
  const forces = all.filter(f => f.kind !== POST), posts = all.filter(f => f.kind === POST), log = rowsOf(table(...LOG)).filter(({ v }) => v('סטטוס') !== CLOSED);
  const zones = zoneList().map(z => {
    const company = crew.get(z.name) || '', here = x => x.zone === z.name, known = p => z.parts.some(x => x.name === p);
    const fs = forces.filter(here), is = incs.filter(here);
    // כוח או אירוע בלי גזרה מוכרת לא נעלם: הוא מוצג תחת הזירה כולה
    const { top, since } = reach(z.name);
    const parts = [...(!known('') && [...fs, ...is].some(x => !known(x.part)) ? [{ name: '', areas: [] }] : []), ...z.parts];
    const sectors = parts.map(p => {
      const own = x => x.part === p.name || (!p.name && !known(x.part)), id = idOf(z.name, p.name), s = states.get(id);
      const f = fs.filter(own), i = is.filter(own), manual = s && s.level >= 0, level = manual ? s.level : top;
      const at = [s?.at, ...f.map(x => x.at), ...i.map(x => x.at)].filter(Boolean).sort().at(-1) || '';
      // הרמה נקבעה ידנית לפני שהתרחיש עלה שלב
      const behind = manual && level < top && since > s.at;
      return { id, zone: z.name, part: p.name, auto: top, label: p.name || (parts.length > 1 ? 'כל הפיקוד' : z.name), full: p.name ? z.name + ', ' + p.name : 'פיקוד ' + z.name, areas: p.areas, color: z.color, level, manual, text: s?.text || '', textAt: s?.at || '', by: s?.by || '', at, behind, stale: behind || (at !== '' && passed(at) > STALE[level]), forces: f, incs: i, open: i.filter(x => x.status !== CLOSED), man: sum(f) };
    });
    const names = [...new Set([...roles(), ...posts.filter(here).map(p => p.name)])];
    return {
      name: z.name, color: z.color, company, sectors, level: Math.max(...sectors.map(s => s.level)), ...presence(z.name, company, es),
      posts: names.map(role => posts.find(p => here(p) && p.name === role) || { id: postId(z.name, role), zone: z.name, name: role, need: null, have: null, boss: '', notes: '', at: '' }),
      drops: drops.filter(d => d.open && d.zones.includes(z.name)).map(d => ({ ...d, mine: (d.parts || []).filter(t => t.zones.includes(z.name)) })).reverse(),
      reports: company ? log.filter(({ v }) => plain(v('פלוגה')) === plain(company)).map(({ v }) => ({ text: v('מה קרה'), kind: v('סוג'), at: v('זמן') })) : []
    };
  });
  const sectors = zones.flatMap(z => z.sectors);
  const n = ms(now()), main = es.filter(e => !e.lane && !['בוטל', 'נדחה'].includes(e.mark));
  return { zones, sectors, stage, drops: drops.filter(d => d.open), chain: !!sc(SPLIT), hasStage: drops.length > 0, scenario: !!scenario(), waiting: !loaded('files') || (!!scenario() && !sc(RUN) && !status.errors[key(scenario(), RUN)]), running: main.filter(e => n >= e.from && n < e.to), coming: main.find(e => e.from > n), forces, posts, incs, open: incs.filter(i => i.status !== CLOSED), man: sum(forces), stale: sectors.filter(s => s.stale) };
}

/** מה מחכה עכשיו לטיפול של המנהלת, מהדחוף לפחות דחוף. גזרות וחמ"לים מקובצים לשורה אחת, כדי שהרשימה תישאר קצרה. */
export function todo(p) {
  const idle = p.incs.filter(i => i.status === INC[0]), one = (k, l) => l.map(x => ({ k, x })), group = (k, l) => l.length ? [{ k, l }] : [];
  // לזירה עם כמה גזרות לא חייבים לכתוב גם תמונה כללית
  const blank = p.sectors.filter(s => !s.text && !s.stale && (s.part || p.zones.find(z => z.name === s.zone).sectors.length === 1));
  return [
    ...one('inc', idle.filter(i => i.urgent)), ...one('drop', p.drops.filter(d => d.status === CHECK)), ...one('split', p.chain ? p.drops.filter(d => d.held && d.status !== CHECK && passed(d.at) >= SLOW) : []), ...one('behind', p.sectors.filter(s => s.behind)),
    ...p.zones.flatMap(z => group('post', z.posts.filter(x => x.have === 0))), ...group('old', p.sectors.filter(s => s.stale && !s.behind)), ...one('inc', idle.filter(i => !i.urgent)),
    ...group('blank', blank), ...(p.forces.length ? [] : [{ k: 'force' }]), ...group('crew', p.zones.filter(z => z.posts.length && z.posts.every(x => x.have == null)))
  ];
}

/** איפה אירוע עומד בציר: אצל החמ"ל הגדודי, בזירות, או אצל המנהלת. */
export function where(d) {
  const n = d.parts.length, got = d.parts.filter(t => t.status === GOT).length;
  if (d.status === CHECK) return 'החיתוך הגדודי הוגש, וממתין לבדיקת המנהלת';
  if (d.status === FIX) return 'חזר לחמ"ל הגדודי לתיקון';
  if (!n) return 'אצל החמ"ל הגדודי, עוד לא ירד לפיקודים';
  return `ירד ל${d.zones.join(', ')}. ` + (got === n ? 'כל התוצרים התקבלו, והחמ"ל הגדודי מאגד לחיתוך' : `התקבלו ${got} מתוך ${n} תוצרים`);
}
/** איפה המשימה של זירה אחת עומדת. run: אפשר עוד להגיש, ולכן השעון רץ. */
export const step = t => ({ run: ['ירד', FIX].includes(t.status), text: t.status === CHECK ? 'הוגש לחמ"ל הגדודי' : t.status === FIX ? 'החמ"ל הגדודי החזיר לתיקון' : t.status === GOT ? 'החמ"ל הגדודי קיבל' : t.seen ? 'הפיקוד עובד על זה' : 'הפיקוד עוד לא אישר קבלה' });

/** מה השתנה לאחרונה, מכל הלשוניות יחד. zone: רק בזירה הזאת. */
export function feed(p, n, zone) {
  const where = new Map(p.sectors.map(s => [s.id, s.full])), at = x => where.get(idOf(x.zone, x.part)) || x.zone;
  return [
    ...p.sectors.filter(s => s.textAt).map(s => ({ zone: s.zone, sector: s.id, at: s.textAt, by: s.by, where: s.full, text: s.manual ? 'המצב: ' + LEVELS[s.level] : 'עדכון תמונת המצב' })),
    ...p.incs.map(i => ({ zone: i.zone, sector: idOf(i.zone, i.part), at: i.at, by: i.by, where: at(i), text: (i.status === CLOSED ? 'נסגר: ' : i.status === INC[1] ? 'בטיפול: ' : '') + i.text })),
    ...p.forces.map(f => ({ zone: f.zone, sector: idOf(f.zone, f.part), at: f.at, by: f.by, where: at(f), text: [f.name, f.status, f.have != null && (f.need != null ? `${f.have} מתוך ${f.need}` : f.have + ' אנשים')].filter(Boolean).join(', ') })),
    ...p.posts.map(f => ({ zone: f.zone, sector: f.zone, at: f.at, by: f.by, where: 'חמ"ל ' + f.zone, text: f.name + (f.have != null ? ': ' + (f.need != null ? `${f.have} מתוך ${f.need}` : f.have) : '') }))
  ].filter(x => x.at && (!zone || x.zone === zone)).sort((a, b) => a.at < b.at ? 1 : -1).slice(0, n);
}

// המפה של תמונת המצב: הגזרות צבועות לפי הרמה, והכוחות והאירועים מסומנים במקום שלהם.
import { $, esc, icon, act, open } from './ui.js';
import { createMap } from './map.js';
import { LEVELS, KINDS, CLOSED } from './sectors.js';

/** ארבעת צבעי המצב, ולצידם גוון כהה לקו הגבול. תמיד מופיעים עם סמל ושם, לא לבד. */
const COLOR = ['#0aac23', '#fbb315', '#f18a59', '#dc3c3d'], LINE = ['#0a6b1c', '#94650a', '#a8481c', '#8f1a1c'];
const GLYPH = ['shield', 'eye', 'target', 'rocket', 'wrench', 'cross', 'truck', 'radio', 'home', 'dots'];
export const kindIcon = k => icon(GLYPH[KINDS.indexOf(k)] || 'dots');
/** סמל הרמה: ארבעה פסים עולים. הרמה נקראת גם בלי צבע. */
export const bars = n => `<svg class="lvl l${n}" viewBox="0 0 19 16" aria-hidden="true">${[0, 1, 2, 3].map(i => `<rect x="${i * 5}" y="${11 - i * 3.6}" width="4" height="${5 + i * 3.6}" rx="1"${i <= n ? ' class="on"' : ''}/>`).join('')}</svg>`;

/** נבנית פעם אחת וחיה מחוץ לציור של המסך, כדי שרענון לא יאפס את התצוגה. */
const el = document.createElement('div');
el.className = 'mp lm';
el.innerHTML = `<div class="mp-map" dir="ltr" role="application" aria-label="מפת הזירות"></div>
<div class="mp-btns"><button data-act="lm-zoom" data-d="1" aria-label="התקרבות" title="התקרבות">${icon('plus')}</button><button data-act="lm-zoom" data-d="-1" aria-label="התרחקות" title="התרחקות">${icon('minus')}</button><button data-act="lm-home" aria-label="חזרה לתצוגה המלאה" title="חזרה לתצוגה המלאה">${icon('target')}</button></div>
<div class="lm-key" aria-hidden="true">${LEVELS.map((n, i) => `<span>${bars(i)}${n}</span>`).join('')}</div>
<div class="lm-pick" role="status"><b>לוחצים על המקום במפה</b><button data-act="lm-stop">ביטול</button></div><div class="mp-msg" role="status"></div>`;
const msg = $('.mp-msg', el);
let map = null, making = null, broken = '', now = null, drawn = { sig: '', view: null }, picking = null;
new ResizeObserver(() => { if (map && el.isConnected) { map.map.invalidateSize({ pan: false }); label(); } }).observe(el);

const homeOf = s => s.areas.filter(a => map.home(a)), awayOf = s => s.areas.filter(a => map.has(a) && !map.home(a));
/** הגזרות שהמסך מתמקד בהן עכשיו. */
const chosen = () => now.p.sectors.filter(s => (!now.zone || s.zone === now.zone) && (now.part == null || s.part === now.part));
/** המקום של כוח או אירוע: הנקודה שסומנה, ואם אין, לפי שם המקום. */
export const spot = x => x.point || (map && x.place ? map.find(x.place) : null);
export const like = t => map ? map.like(t, 12) : [];
export const loadedMap = () => !!map;

let busy = [];
function draw() {
  const m = broken ? `<div><b>המפה לא נטענה</b><p>${esc(broken)}</p><button data-act="lm-retry">ניסיון נוסף</button></div>` : map ? '' : '<div><span class="spin"></span><p>טוען את המפה</p></div>';
  if (msg.innerHTML !== m) msg.innerHTML = m;
  if (!map) { if (!broken) make(); return; }
  if (!now) return;
  const on = chosen(), ids = new Set(on.map(s => s.id)), all = on.length === now.p.sectors.length;
  const parts = now.p.sectors.flatMap(s => {
    const o = { color: COLOR[s.level], line: LINE[s.level], weight: !all && ids.has(s.id) ? 3.5 : 1.5 }, k = ids.has(s.id) ? 1 : .3;
    return [{ ...o, id: s.id + '|e', areas: awayOf(s), fade: .5 * k }, { ...o, id: s.id + '|i', areas: homeOf(s), fade: k }].filter(x => x.areas.length);
  }).sort((a, b) => a.id.endsWith('i') - b.id.endsWith('i') || a.weight - b.weight);
  const sig = JSON.stringify(parts);
  if (sig !== drawn.sig) { drawn.sig = sig; map.layers(parts); }
  const view = now.zone + '/' + (now.part ?? '*');
  if (view !== drawn.view) {
    const first = drawn.view === null;
    if (first) map.crop(null, 'fit');
    drawn.view = view; focus(!first);
  }
  marks();
}
function focus(animate, on = now?.zone ? chosen() : null) {
  if (!on) return map.fit(null, animate);
  const home = on.flatMap(homeOf), at = items().filter(x => on.some(s => s.forces.includes(x) || s.open.includes(x))).map(spot);
  map.frame(home.length ? home : on.flatMap(awayOf), at, animate);
}
const items = () => [...now.p.open, ...now.p.forces].filter(spot);

function marks() {
  const on = new Set(chosen().map(s => s.id)), groups = new Map(), names = !!now.zone, list = [], px = at => map.map.latLngToContainerPoint(at);
  const here = now.p.sectors.filter(s => on.has(s.id));
  // אירועים קודמים לכוחות. מה שהיה מכסה אחד את השני בהגדלה הזאת מוצג יחד
  [...here.flatMap(s => s.open.map(x => [x, 'inc'])), ...here.flatMap(s => s.forces.map(x => [x, 'force']))].forEach(([x, k]) => {
    const at = spot(x);
    if (!at) return;
    const p = px(at), near = [...groups.values()].find(g => Math.hypot(g.p.x - p.x, g.p.y - p.y) < 42);
    if (near) return near.all.push([x, k]);
    groups.set(at.join(), { at, p, all: [[x, k]] });
  });
  groups.forEach((g, key) => {
    const show = g.all.length > 3 ? g.all.slice(0, 1) : g.all, hot = g.all.some(([x]) => x.urgent);
    const html = `<div class="pins${hot ? ' urg' : ''}">${show.map(([x, k]) => k === 'inc'
      ? `<button class="p-inc${x.urgent ? ' urg' : ''}" data-act="lv-inc" data-id="${esc(x.id)}" title="${esc(x.text)}" aria-label="אירוע: ${esc(x.text)}">${icon('alert')}</button>`
      : `<button class="p-force${x.status === 'לא כשיר' ? ' off' : ''}" data-act="lv-force" data-id="${esc(x.id)}" title="${esc([x.name, x.have != null && (x.need != null ? x.have + ' מתוך ' + x.need : x.have), x.status].filter(Boolean).join(', '))}" aria-label="כוח: ${esc(x.name)}">${kindIcon(x.kind)}</button>`).join('')}${show.length < g.all.length ? `<button class="p-more" data-act="lm-spot" data-key="${key}" aria-label="כל מה שנמצא כאן">+${g.all.length - show.length}</button>` : ''}${names && g.all.length === 1 ? `<span>${esc(g.all[0][0].name || g.all[0][0].text)}</span>` : ''}</div>`;
    list.push({ id: 'g' + key, at: g.at, html, z: hot ? 2000 : 1000 });
  });
  busy = [...groups.values()].map(g => g.at); spots = groups; pinned = list; zoomed = map.map.getZoom();
  label();
}
let spots = new Map(), pinned = [], zoomed = 0;
/** שמות הגזרות יושבים במרכז החלק שרואים, ולכן מתעדכנים בכל תזוזה. */
function label() {
  if (!map || !now || !map.map._loaded) return;
  const placed = [...busy], names = [];
  chosen().forEach(s => {
    const at = map.seen(s.areas.filter(map.has), placed);
    if (!at) return;
    placed.push(at);
    names.push({ id: 's' + s.id, at, z: -1000, html: `<button class="p-sec l${s.level}" data-act="lm-go" data-id="${esc(s.id)}">${bars(s.level)}${esc(s.part || s.zone)}${s.open.length ? `<b>${s.open.length}</b>` : ''}</button>` });
  });
  map.marks([...pinned, ...names]);
}

async function make() {
  if (making) return;
  making = createMap($('.mp-map', el));
  try {
    map = await making;
    map.map.on('moveend', () => { if (now && map.map.getZoom() !== zoomed) marks(); else label(); });
    map.map.on('click', e => {
      if (picking) return stop(e.latlng);
      if (e.originalEvent.target.closest?.('[data-act]') || !now) return;
      const bits = now.p.sectors.flatMap(s => [{ id: s.id, areas: homeOf(s) }, { id: s.id, areas: awayOf(s), e: 1 }]).filter(b => b.areas.length).sort((a, b) => (a.e || 0) - (b.e || 0));
      const id = map.at(e.latlng, bits);
      if (id) now.go(id);
    });
  } catch (e) { broken = navigator.onLine ? e.message : 'אין חיבור לאינטרנט'; console.warn(e); }
  making = null; drawn = { sig: '', view: null };
  draw();
}

/** מציג את המפה בתוך המסך. go: מה קורה בלחיצה על גזרה. */
export function mount(hold, p, zone, part, go) {
  now = { p, zone, part, go };
  if (picking) return;
  if (el.parentNode !== hold) { hold.append(el); map?.map.invalidateSize({ pan: false }); }
  draw();
}

/** סימון נקודה: המפה נפתחת על כל המסך, על הגזרה שנבחרה בטופס. התשובה היא [lat, lon], או null אם ביטלו. */
export function pick(p, id, at) {
  const was = map?.map._loaded && el.isConnected ? { c: map.map.getCenter(), z: map.map.getZoom() } : null, s = p.sectors.find(x => x.id === id);
  now ||= { p, zone: '', part: null, go() {} };
  if (!el.isConnected) document.body.append(el);
  el.classList.add('picking'); document.body.classList.add('lm-picking');
  draw();
  if (map) { map.map.invalidateSize({ pan: false }); if (at) map.map.setView(at, 11, { animate: false }); else focus(false, s && [s]); }
  return new Promise(ok => { picking = { ok, was }; });
}
function stop(at) {
  if (!picking) return;
  const { ok, was } = picking; picking = null;
  el.classList.remove('picking'); document.body.classList.remove('lm-picking');
  if (el.parentNode === document.body) el.remove();
  else if (map) { map.map.invalidateSize({ pan: false }); if (was) map.map.setView(was.c, was.z, { animate: false }); }
  ok(at ? [+at.lat.toFixed(4), +at.lng.toFixed(4)] : null);
}
addEventListener('keydown', e => { if (e.key === 'Escape' && picking) { e.preventDefault(); setTimeout(stop); } });   // אחרי ההקשה, אחרת אותו Escape סוגר גם את הטופס שנפתח

/** יציאה מהאתר: שום דבר לא נשאר על המפה. */
export function forget() { stop(); map?.map.remove(); map = null; now = null; broken = ''; spots.clear(); pinned = []; busy = []; drawn = { sig: '', view: null }; const m = $('.mp-map', el), n = m.cloneNode(false); n.className = 'mp-map'; m.replaceWith(n); el.remove(); }

/** לחיצה שסיימה גרירה של המפה לא נחשבת לחיצה על סימון. */
export const dragged = () => !!map?.map.dragging.moved();
act({
  'lm-zoom': b => map?.map.zoomIn(+b.dataset.d), 'lm-home': () => map && focus(true), 'lm-stop': () => stop(), 'lm-retry': () => { broken = ''; draw(); },
  'lm-go': b => { if (!dragged()) now?.go(b.dataset.id); },
  'lm-spot': b => {
    const g = spots.get(b.dataset.key);
    if (!g || dragged()) return;
    open('מה נמצא כאן', `<ul class="tl">${g.all.map(([x, k]) => `<li>${k === 'inc' ? icon('alert') : kindIcon(x.kind)}<button class="ttl" data-act="lv-${k}" data-id="${esc(x.id)}">${esc(x.name || x.text)}<small>${esc([x.part || x.zone, x.place, x.status !== CLOSED && x.status].filter(Boolean).join(' · '))}</small></button></li>`).join('')}</ul>`);
  }
});

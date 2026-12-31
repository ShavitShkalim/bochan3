// מנוע המפה: ציור מפת הבסיס, שכבות הזירות והתוויות. כל הקבצים יושבים באתר, בלי שרת מפות חיצוני.
const L0 = [22.5, 10], L1 = [65.5, 43.5];            // גבולות הגרירה: כל המזרח התיכון
const HOME = [[29.45, 34.2], [33.35, 35.95]];        // ישראל בשלמותה
const TILE = 256, TOP = 13;

const PAL = {
  light: { sea: '#c9dde4', land: '#f4f1e8', il: '#fffdf6', river: '#8fb8ca', coast: '#7d9aa5', border: '#5b5348', soft: '#8a8073', road: '#fffefa', edge: '#a99f8d', thin: '#b9ae9b', ink: '#22302a', dim: '#5a675f', water: '#3f6e85', halo: '#fffdf6e6', blend: 'multiply' },
  dark: { sea: '#0f1c22', land: '#1a231e', il: '#202b25', river: '#2f5a6c', coast: '#41606c', border: '#b3aa98', soft: '#7d7769', road: '#5d665f', edge: '#0f1613', thin: '#4c564f', ink: '#eef3ee', dim: '#a9b7ae', water: '#7fb2c9', halo: '#0f1613e0', blend: 'overlay' }
};
const night = matchMedia('(prefers-color-scheme:dark)');
const pal = () => night.matches ? PAL.dark : PAL.light;

// ---------- טעינה ----------
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('קובצי המפה לא נטענו')); document.head.append(s); });
const json = async n => { const r = await fetch(`map/${n}.json`); if (!r.ok) throw new Error('קובצי המפה לא נטענו'); return r.json(); };
let data;
const load = () => data ||= (async () => {
  if (!document.querySelector('link[href*="leaflet"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/leaflet/leaflet.css'; document.head.prepend(l); }
  const [topo, near, far, names, relief] = await Promise.all([json('areas'), json('near'), json('far'), json('places'), json('relief'), script('vendor/leaflet/leaflet.js'), script('vendor/topojson-client.min.js')]);
  return prepare(topo, near, far, names, relief);
})().catch(e => { data = null; throw e; });

// ---------- גיאומטריה ----------
const mx = lon => (lon + 180) / 360, my = lat => .5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI);
/** קו מוכן לציור: נקודות בהיטל המפה (0 עד 1) והתיבה שתוחמת אותן. */
function pack(pts) {
  const p = new Float64Array(pts.length * 2), b = [1, 1, 0, 0];
  pts.forEach(([lon, lat], i) => { const x = mx(lon), y = my(lat); p[2 * i] = x; p[2 * i + 1] = y; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); });
  return { p, b };
}
function unzip(a, q) { const out = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) out.push([(x += a[i]) / q, (y += a[i + 1]) / q]); return out; }

const NATION = p => p.il ? 'ישראל' : /^(יהודה ושומרון|בקעת הירדן)$/.test(p.n) ? 'יו"ש' : /^(סיני|מצרים)/.test(p.n) ? 'מצרים' : p.n;
function prepare(topo, near, far, names, relief) {
  const T = window.topojson, obj = topo.objects.areas, gs = obj.geometries;
  const rings = list => T.merge(topo, list).coordinates.flat().map(pack);
  const size = r => { const x = r.map(p => p[0]), y = r.map(p => p[1]); return (Math.max(...x) - Math.min(...x)) * (Math.max(...y) - Math.min(...y)); };   // סדקים זעירים בין אזורים
  const mesh = f => T.mesh(topo, obj, f).coordinates.filter(r => r.length > 4 || r.some(([x, y]) => Math.abs(x - r[0][0]) + Math.abs(y - r[0][1]) > .004)).map(pack);
  const na = g => NATION(g.properties), inner = n => n === 'יו"ש' || n === 'רצועת עזה';
  // שם יכול לתאר כמה חלקים, וחלק יכול להשתייך לכמה שמות: חלק מנפת עכו הוא גם הגליל העליון
  const group = { 'ישראל': gs.filter(g => g.properties.il), 'מצרים': gs.filter(g => na(g) === 'מצרים'), 'כל יהודה ושומרון': gs.filter(g => na(g) === 'יו"ש') };
  gs.forEach(g => (g.properties.g || [g.properties.n]).forEach(n => (group[n] ||= []).push(g)));
  // חלוקת פיקוד העורף: המרכז, וכל מה שסביבו
  const mid = /^נפת (תל אביב|השרון|פתח תקווה)$/, rest = group['ישראל (ללא הצפון והדרום)'] || [];
  group['מרכז הארץ'] = rest.filter(g => mid.test(g.properties.n)); group['סביב המרכז'] = rest.filter(g => !mid.test(g.properties.n));
  // חלוקת פיקוד הדרום בתוך ישראל: מה שמול הרצועה, ומה שמול סיני
  const south = group['דרום ישראל'] || [], negev = g => g.properties.n.startsWith('נפת באר שבע');
  group['העוטף הדרומי'] = south.filter(g => !negev(g)); group['הנגב והערבה'] = south.filter(negev);
  const home = new Set(Object.keys(group).filter(n => group[n].every(g => g.properties.il || na(g) === 'יו"ש')));
  const latlng = r => r.map(([x, y]) => [y, x]);
  const lines = (src, k) => (src[k] || []).map(a => pack(unzip(a, src.q))), lakes = src => src.lakes.map(r => r.map(a => latlng(unzip(a, src.q))));
  const tiles = Object.fromEntries(Object.entries(relief).map(([z, xs]) => [z, Object.fromEntries(Object.entries(xs).map(([x, ys]) => [x, new Set(ys)]))]));
  return {
    names, tiles, home, areas: Object.keys(group),
    /** האזורים בשמות האלה, מאוחדים לשטח אחד. */
    shape(list) { const hit = list.flatMap(n => group[n] || []); if (!hit.length) return null; const m = T.merge(topo, [...new Set(hit)]); m.coordinates = m.coordinates.map(([out, ...holes]) => [out, ...holes.filter(r => size(r) > 1e-5)]); return m; },
    land: rings(gs), il: rings(group['ישראל']),
    coast: mesh((a, b) => a === b), border: mesh((a, b) => na(a) !== na(b) && !inner(na(a)) && !inner(na(b))), soft: mesh((a, b) => na(a) !== na(b) && (inner(na(a)) || inner(na(b)))),
    lakes: [...lakes(near), ...lakes(far)], rivers: [...lines(near, 'rivers'), ...lines(far, 'rivers')], far: lines(far, 'roads'),
    roads: ['secondary', 'primary', 'trunk', 'motorway'].map(k => [k, near.roads[k].map(a => pack(unzip(a, near.q)))])
  };
}

// ---------- מפת הבסיס ----------
const images = new Map();
const image = src => { if (!images.has(src)) images.set(src, new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { images.delete(src); ok(null); }; i.src = src; })); return images.get(src); };
/** התבליט המפורט ביותר שיש לריבוע הזה, וגזירת החלק המתאים מתוכו. */
function reliefAt(D, z, x, y) {
  for (let k = Math.min(z, 10); k >= 5; k--) {
    const d = 2 ** (z - k), X = Math.floor(x / d), Y = Math.floor(y / d);
    if (D.tiles[k]?.[X]?.has(Y)) return { src: `map/relief/${k}/${X}/${Y}.webp`, sx: (x / d - X) * TILE, sy: (y / d - Y) * TILE, w: TILE / d };
  }
  return null;
}
const FROM = { secondary: 11, primary: 9, trunk: 7, motorway: 6 }, FAT = { secondary: .8, primary: 1.1, trunk: 1.5, motorway: 2 };

async function drawTile(D, c, { x, y, z }, dpr) {
  const g = c.getContext('2d'), C = pal(), S = TILE * 2 ** z, ox = x * TILE, oy = y * TILE, m = 6 / S;
  const box = [ox / S - m, oy / S - m, (ox + TILE) / S + m, (oy + TILE) / S + m], hit = o => o.b[0] <= box[2] && o.b[2] >= box[0] && o.b[1] <= box[3] && o.b[3] >= box[1];
  const r = reliefAt(D, z, x, y), img = r && await image(r.src);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineJoin = g.lineCap = 'round';
  const path = (list, shut) => { g.beginPath(); for (const o of list) { if (!hit(o)) continue; const p = o.p; g.moveTo(p[0] * S - ox, p[1] * S - oy); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] * S - ox, p[i + 1] * S - oy); if (shut) g.closePath(); } };
  const line = (list, color, w, dash) => { path(list); g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash || []); g.stroke(); };
  g.fillStyle = C.sea; g.fillRect(0, 0, TILE, TILE);
  path(D.land, true); g.fillStyle = C.land; g.fill();
  path(D.il, true); g.fillStyle = C.il; g.fill();
  if (img) { g.save(); path(D.land, true); g.clip(); g.globalCompositeOperation = C.blend; g.imageSmoothingQuality = 'high'; g.drawImage(img, r.sx, r.sy, r.w, r.w, 0, 0, TILE, TILE); g.restore(); }
  if (z >= 7) line(D.rivers, C.river, z >= 10 ? 1.4 : .8);
  line(D.coast, C.coast, .8);
  if (z >= 6) line(D.far, C.thin, .8);
  for (const [k, list] of D.roads) {
    if (z < FROM[k]) continue;
    const w = FAT[k] * Math.max(1, 1 + (z - 9) * .45);
    if (z < 9) line(list, C.thin, w * .7);
    else { line(list, C.edge, w + 1.4); line(list, C.road, w); }
  }
  line(D.soft, C.soft, z >= 9 ? 1.4 : 1, [5, 4]);
  line(D.border, C.border, z >= 9 ? 2 : 1.3);
}

// ---------- תוויות ----------
function drawLabels(D, map, cv, inside) {
  const pad = 160, size = map.getSize(), dpr = Math.min(2, devicePixelRatio || 1), w = size.x + 2 * pad, h = size.y + 2 * pad, z = map.getZoom(), C = pal();
  window.L.DomUtil.setPosition(cv, map.containerPointToLayerPoint([-pad, -pad]));
  cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const g = cv.getContext('2d'), used = [], S = map.options.crs.scale(z), o = map.getPixelBounds().min;
  g.scale(dpr, dpr); g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.lineJoin = 'round';
  // במפה גזורה, שם שמחוץ לגזרה מוצג חלש
  const put = (text, lon, lat, font, color, dot) => {
    const x = mx(lon) * S - o.x + pad, y = my(lat) * S - o.y + pad;
    if (x < 0 || y < 0 || x > w || y > h) return;
    g.font = font;
    const t = g.measureText(text).width / 2 + 3, f = parseInt(font.slice(4), 10) * .62, cy = dot ? y - f - 5 : y, b = [x - t, cy - f, x + t, (dot ? y + 4 : cy + f)];
    if (used.some(u => u[0] < b[2] && u[2] > b[0] && u[1] < b[3] && u[3] > b[1])) return;
    used.push(b); g.globalAlpha = inside && !inside(lon, lat) ? .38 : 1;
    if (dot) { g.beginPath(); g.arc(x, y, dot, 0, 7); g.fillStyle = C.ink; g.fill(); g.lineWidth = 1.5; g.strokeStyle = C.halo; g.stroke(); }
    g.lineWidth = 3.5; g.strokeStyle = C.halo; g.strokeText(text, x, cy); g.fillStyle = color; g.fillText(text, x, cy);
  };
  const { lands, seas, places } = D.names;
  for (const [n, x, y, k] of lands) if (z >= k && z < k + 4) put(n, x, y, `700 ${k > 7 ? 14 : 16}px Rubik,Heebo,Arial`, C.dim);
  for (const [n, x, y, k] of seas) if (z >= k && z < Math.max(k + 5, 13)) put(n, x, y, `500 ${k > 6 ? 12 : 14}px Heebo,Arial`, C.water);
  for (const [n, x, y, k] of places) if (z >= k) put(n, x, y, k < 8 ? '700 14px Heebo,Arial' : k < 10 ? '500 13px Heebo,Arial' : '400 12px Heebo,Arial', C.ink, k < 8 ? 3 : 2.2);
}

/** האם נקודה נמצאת בשטח, או צמודה אליו: ערי חוף נופלות לפעמים מעט מחוץ לקו. e = 0 בודק את הקו עצמו. */
function within(shape, e = .03) {
  const rings = shape.coordinates.map(p => p[0]);
  const inn = (x, y) => rings.some(r => { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) k = !k; return k; });
  return e ? (x, y) => [[0, 0], [e, 0], [-e, 0], [0, e], [0, -e]].some(([a, b]) => inn(x + a, y + b)) : inn;
}

// ---------- מקום לפי שם ----------
const bare = s => s.replace(/["'׳״’`]/g, '').replace(/[-–־,.;:()]/g, ' ').replace(/\s+/g, ' ').trim();
/** מוצא יישוב או אזור לפי שם, גם בתוך משפט: "ליד מטולה", "בקריית שמונה". השם הארוך ביותר קובע. */
function finder(D) {
  const at = new Map(), mid = n => { const b = window.L.geoJSON(D.shape([n])).getBounds().getCenter(); return [b.lat, b.lng]; };
  [...D.names.places].sort((a, b) => a[3] - b[3]).forEach(([n, lon, lat]) => { const k = bare(n); if (!at.has(k)) at.set(k, [lat, lon]); });
  D.areas.forEach(n => { const k = bare(n); if (!at.has(k)) at.set(k, n); });
  const get = k => { const v = at.get(k); if (typeof v !== 'string') return v; const c = mid(v); at.set(k, c); return c; };
  return {
    find(text, exact) {
      const w = bare(text).split(' ').filter(Boolean);
      for (let len = exact ? w.length : Math.min(4, w.length); len > 0; len--) {
        for (let i = 0; i + len <= w.length; i++) {
          const k = w.slice(i, i + len).join(' ');
          const hit = (k.length > 2 && get(k)) || (!exact && /^[בלמהו]/.test(k) && k.length > 3 && get(k.slice(1)));
          if (hit) return hit;
        }
        if (exact) break;
      }
      return null;
    },
    like(text, n) { const k = bare(text); return k ? D.names.places.filter(p => bare(p[0]).startsWith(k)).sort((a, b) => a[3] - b[3]).slice(0, n).map(p => p[0]) : []; }
  };
}

// ---------- המפה ----------
/** הצבעים שאפשר לכתוב בגיליון בשמם. זירה בלי צבע מקבלת את הבא בתור. */
const COLORS = { 'ירוק': '#2f9e62', 'זית': '#80762f', 'צהוב': '#efd51f', 'כתום': '#e07527', 'אדום': '#d42f2f', 'כחול': '#3d6fb4', 'סגול': '#8e4fa8', 'טורקיז': '#1f8f96', 'ורוד': '#cc5f9c', 'חום': '#8a6236', 'אפור': '#6d7780' };
export const tint = (name, i) => COLORS[name] || (/^#[0-9a-f]{6}$/i.test(name) ? name : Object.values(COLORS)[i % 11]);
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
/** אותו צבע, בהיר יותר: כך מסומן שטח האויב של אותה זירה. */
export const pale = c => '#' + rgb(c).map(v => Math.round(v + (255 - v) * .4).toString(16).padStart(2, '0')).join('');
/** אותו צבע, כהה יותר: כך נבדלת הזירה השנייה של אותו פיקוד. */
export const deep = c => '#' + rgb(c).map(v => Math.round(v * .62).toString(16).padStart(2, '0')).join('');
/** האם סימון על הצבע הזה צריך להיות כהה. */
export const bright = c => { const [r, g, b] = rgb(c); return r * .3 + g * .59 + b * .11 > 150; };

export async function createMap(el) {
  const D = await load(), L = window.L, world = L.latLngBounds([L0[1], L0[0]], [L1[1], L1[0]]);
  const map = L.map(el, { zoomControl: false, attributionControl: false, zoomSnap: .5, zoomDelta: 1, wheelPxPerZoomLevel: 90, maxZoom: TOP, maxBounds: world, maxBoundsViscosity: 1, keyboard: true });
  L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map).addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener">Overture</a>, <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Terrain Tiles</a>');
  const scale = L.control.scale({ position: 'bottomleft', imperial: false, maxWidth: 120 });
  scale._updateScale = (s, text, ratio) => { s.style.width = Math.round(120 * ratio) + 'px'; s.dir = 'rtl'; s.textContent = text.replace('km', 'ק"מ').replace(/ m$/, ' מ׳'); };
  scale.addTo(map);
  [['zones', 300], ['water', 320], ['mask', 350], ['names', 380]].forEach(([n, z]) => { const p = map.createPane(n); p.style.zIndex = z; p.style.pointerEvents = 'none'; });

  const Base = L.GridLayer.extend({
    createTile(c, done) {
      const cv = document.createElement('canvas'), dpr = Math.min(2, Math.max(1, devicePixelRatio || 1));
      cv.width = cv.height = TILE * dpr;
      drawTile(D, cv, c, dpr).then(() => done(null, cv), e => done(e, cv));
      return cv;
    }
  });
  const base = new Base({ minNativeZoom: 5, maxNativeZoom: TOP, keepBuffer: 3, updateWhenIdle: false }).addTo(map);
  const cv = L.DomUtil.create('canvas', 'leaflet-zoom-hide', map.getPane('names'));
  const names = () => map._loaded && drawLabels(D, map, cv, inside);
  map.on('moveend zoomend resize viewreset', names);
  document.fonts?.ready.then(names);
  night.addEventListener('change', () => { base.redraw(); names(); paint(); });

  const svg = L.svg({ pane: 'zones', padding: .4 }), veil = L.svg({ pane: 'mask', padding: 1 }), blue = L.svg({ pane: 'water', padding: .4 });
  // האגמים והימות מעל צבע הזירה, כדי שמים יישארו כחולים
  L.polygon(D.lakes, { pane: 'water', renderer: blue, interactive: false, stroke: false, fillOpacity: 1, className: 'lake', smoothFactor: .3 }).addTo(map);
  let layers = [], mask = null, focus = null, inside = null;
  const box = shape => L.geoJSON(shape).getBounds();
  const paint = () => layers.forEach(l => l.layer.setStyle(style(l)));
  const style = l => ({ color: l.line || l.color, weight: l.weight || 2.5, opacity: .95, fillColor: l.color, fillOpacity: (night.matches ? .38 : .5) * (l.fade || 1) });
  const pins = new Map(), names2 = finder(D), shapes = new Map();
  const shapeOf = areas => { const k = areas.join(); if (!shapes.has(k)) { const s = areas.length ? D.shape(areas) : null; shapes.set(k, s && { box: box(s), in: within(s, 0) }); } return shapes.get(k); };

  const fit = (b, animate) => map.fitBounds(b || focus || HOME, { padding: [18, 18], animate, maxZoom: 11 });

  /** כמה אפשר להתרחק ולגרור. place קובע את התצוגה כשהגבולות כבויים, אחרת Leaflet גורר אותה בחזרה לגבול הישן. */
  function limits(place) {
    const b = focus ? focus.pad(.35) : world;
    map.setMaxBounds(null); map.setMinZoom(0);
    const min = Math.max(4, focus ? Math.min(TOP - 2, map.getBoundsZoom(focus.pad(.04))) : map.getBoundsZoom(world, true));
    place?.();
    if (map._loaded && map.getZoom() < min) map.setView(map.getCenter(), min, { animate: false });
    map.setMaxBounds(b); map.setMinZoom(min);
  }
  map.on('resize', () => limits());

  return {
    map, areas: D.areas,
    /** parts: [{ id, areas, color }], ואפשר גם line, weight ו-fade. מצייר רק את מה שקיבל. */
    layers(parts) {
      layers.forEach(l => l.layer.remove());
      layers = parts.map(p => ({ ...p, shape: D.shape(p.areas) })).filter(p => p.shape);
      layers.forEach(l => { l.layer = L.geoJSON(l.shape, { pane: 'zones', renderer: svg, interactive: false, smoothFactor: .6, style: style(l) }).addTo(map); });
    },
    /** מפה גזורה: רק השטח הזה, וכל השאר מעומעם. בלי שמות אזורים: המפה המלאה. view: 'fit', או מקום שנשמר. */
    crop(areas, view) {
      const shape = areas?.length ? D.shape(areas) : null;
      mask?.remove(); mask = null; focus = shape && box(shape); inside = shape && within(shape);
      if (shape) {
        const flip = r => r.map(([x, y]) => [y, x]);
        mask = L.polygon([[[-20, -40], [-20, 120], [70, 120], [70, -40]], ...shape.coordinates.map(p => flip(p[0]))], { pane: 'mask', renderer: veil, interactive: false, stroke: false, className: 'veil', fillOpacity: 1, fillRule: 'evenodd', smoothFactor: .6 }).addTo(map);
      }
      el.classList.toggle('cropped', !!shape);
      limits(() => (view === 'fit' ? fit(null, false) : map.setView(view.c, view.z, { animate: false }))); names();
    },
    fit(areas, animate) {
      const shape = areas?.length ? D.shape(areas) : null;
      fit(shape && box(shape), !!animate);
    },
    /** מקום על המפה לפי שם, והשלמה של שמות יישובים. */
    find: names2.find, like: names2.like,
    /** סימונים על המפה: [{ id, at: [lat, lon], html, z }]. סימון שלא השתנה לא מצויר שוב. */
    marks(list) {
      const keep = new Set(list.map(m => m.id));
      pins.forEach((p, id) => { if (!keep.has(id)) { p.mark.remove(); pins.delete(id); } });
      list.forEach(m => {
        let p = pins.get(m.id);
        if (!p) pins.set(m.id, p = { mark: L.marker(m.at, { interactive: false, keyboard: false }) });
        if (p.html !== m.html) { p.mark.setIcon(L.divIcon({ className: 'pin', html: m.html, iconSize: null })); p.html = m.html; }
        p.mark.setLatLng(m.at).setZIndexOffset(m.z || 0);
        if (!map.hasLayer(p.mark)) p.mark.addTo(map);
      });
    },
    /** הראשון ברשימת השטחים שהנקודה בתוכו: [{ id, areas }]. */
    at: ({ lat, lng }, list) => list.find(p => shapeOf(p.areas)?.in(lng, lat))?.id,
    /** מרכז החלק של השטח שרואים עכשיו על המסך, או null אם אף חלק ממנו לא נראה. busy: נקודות שעדיף לא לכסות. */
    seen(areas, busy = []) {
      const s = shapeOf(areas), v = map.getBounds(), n = 13;
      if (!s || !s.box.intersects(v)) return null;
      const w = Math.max(v.getWest(), s.box.getWest()), e = Math.min(v.getEast(), s.box.getEast()), a = Math.max(v.getSouth(), s.box.getSouth()), b = Math.min(v.getNorth(), s.box.getNorth()), pts = [];
      for (let i = .5; i < n; i++) for (let j = .5; j < n; j++) { const x = w + (e - w) * i / n, y = a + (b - a) * j / n; if (s.in(x, y)) pts.push([y, x]); }
      if (!pts.length) return null;
      const c = [0, 1].map(k => pts.reduce((t, p) => t + p[k], 0) / pts.length), px = p => map.latLngToContainerPoint(p), cp = px(c), full = busy.map(px), size = map.getSize();
      const far = p => { const a = px(p); return Math.hypot(a.x - cp.x, a.y - cp.y) + (full.some(f => Math.abs(f.x - a.x) < 76 && Math.abs(f.y - a.y) < 30) ? 150 : 0) + (a.x < 50 || a.x > size.x - 50 || a.y < 20 || a.y > size.y - 20 ? 90 : 0); };
      return pts.reduce((x, p) => (far(p) < far(x) ? p : x));
    },
    /** התצוגה על השטח הזה יחד עם הנקודות. */
    frame(areas, points, animate) {
      const s = shapeOf(areas), b = L.latLngBounds(points);
      if (s) b.extend(s.box);
      if (b.isValid()) fit(b, !!animate); else fit(null, !!animate);
    },
    has: n => D.areas.includes(n),
    /** שטח בישראל, להבדיל משטח שמעבר לגבול. */
    home: n => D.home.has(n)
  };
}

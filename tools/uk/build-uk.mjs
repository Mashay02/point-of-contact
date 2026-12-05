// Builds public/uk/uk.json, the data for the whole-UK prototype map (uk.html).
//
// Sources (all open data):
//   - Commuting: 2011 Census WU03UK, location of usual residence and place of work, every
//     council area in the UK to every other (Nomis dataset NM_1207_1, all methods of travel).
//   - Population: 2011 Census KS101UK usual residents (Nomis NM_158_1), England, Wales, Scotland.
//   - Council outlines: ONS Census Merged LADs Dec 2011 (England, Wales) and LADs Dec 2011
//     (Scotland), super/generalised, from the ONS Open Geography Portal.
//   - Coastline: Natural Earth 1:50m admin 0 countries (the UK and, for context, Ireland).
//   - Northern Ireland: its 26 (1993) districts are placed at their main town (approximate,
//     as OSNI's boundary service was not reachable), and their population is estimated from
//     the commuting table's head count using the GB ratio of residents to workers.
//
// Usage: node tools/uk/build-uk.mjs <raw folder>
//   raw folder holds od_*.csv, pop.csv, cmlad.geojson, scot.geojson, countries.geojson, residence-codes.json
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const raw = process.argv[2];
if (!raw) throw new Error('Usage: node tools/uk/build-uk.mjs <raw folder>');

// ---- projection: kilometres from 54.5° N, 3° W, east and north
const LAT0 = 54.5, LON0 = -3;
const KX = 111.32 * Math.cos((LAT0 * Math.PI) / 180), KY = 110.57;
const proj = (lon, lat) => [Math.round((lon - LON0) * KX * 10) / 10, Math.round((lat - LAT0) * KY * 10) / 10];

const csv = (text) => text.trim().split(/\r?\n/).slice(1).map((l) => [...l.matchAll(/"([^"]*)"|([^,]+)/g)].map((m) => m[1] ?? m[2]));

// ---- commuting flows
const od = new Map(); // "a|b" -> commuters living in a, working in b
const codes = new Set();
for (const f of (await readdir(raw)).filter((f) => /^od_\d+\.csv$/.test(f))) {
  for (const [a, b, v] of csv(await readFile(join(raw, f), 'utf8'))) {
    codes.add(a);
    const n = Number(v);
    if (n > 0) od.set(`${a}|${b}`, n);
  }
}
const names = Object.fromEntries(JSON.parse(await readFile(join(raw, 'residence-codes.json'), 'utf8')));

// ---- outlines and centroids
const ring = (r) => r.map(([lon, lat]) => proj(lon, lat));
function polys(geom) {
  return geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
}
/** Area-weighted centroid of a polygon's outer ring, in projected km. */
function centroid(rings) {
  let a = 0, cx = 0, cy = 0;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
      a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f;
    }
  }
  return [Math.round((cx / (3 * a)) * 10) / 10, Math.round((cy / (3 * a)) * 10) / 10];
}
/** Drop points closer than tol km to the last one kept. */
function thin(r, tol) {
  const out = [r[0]];
  for (const p of r) { const q = out[out.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= tol) out.push(p); }
  return out.length >= 4 ? out : null;
}
const flat = (r) => r.flatMap((p) => p);

const shapes = new Map(); // code -> { outline: number[][], centre }
for (const [file, codeKey] of [['cmlad.geojson', 'cmlad11cd'], ['scot.geojson', 'lad11cd']]) {
  const g = JSON.parse(await readFile(join(raw, file), 'utf8'));
  for (const f of g.features) {
    const code = f.properties[codeKey];
    const outers = polys(f.geometry).map((p) => ring(p[0]));
    const biggest = outers.reduce((m, r) => (r.length > m.length ? r : m));
    shapes.set(code, { outline: outers.map((r) => thin(r, 1.2)).filter(Boolean).map(flat), centre: centroid([biggest]) });
  }
}

// Northern Ireland: each 1993 district at its main town (lon, lat). Approximate.
const NI_TOWNS = {
  '95AA': [-6.22, 54.72], '95BB': [-5.68, 54.59], '95CC': [-6.65, 54.35], '95DD': [-6.28, 54.86],
  '95EE': [-6.51, 55.07], '95FF': [-6.27, 54.35], '95GG': [-5.93, 54.60], '95HH': [-5.81, 54.72],
  '95II': [-5.88, 54.57], '95JJ': [-6.67, 55.13], '95KK': [-6.75, 54.64], '95LL': [-6.40, 54.45],
  '95MM': [-7.31, 55.00], '95NN': [-5.71, 54.33], '95OO': [-6.77, 54.51], '95PP': [-7.64, 54.34],
  '95QQ': [-5.82, 54.85], '95RR': [-6.93, 55.05], '95SS': [-6.04, 54.51], '95TT': [-6.61, 54.76],
  '95UU': [-6.24, 55.20], '95VV': [-6.34, 54.18], '95WW': [-5.91, 54.66], '95XX': [-5.67, 54.65],
  '95YY': [-7.30, 54.60], '95ZZ': [-7.46, 54.83],
};

// ---- populations
// (Scotland is in both of the census area lists it came from: count each code once.)
const popByName = new Map(), seen = new Set();
for (const [code, name, v] of csv(await readFile(join(raw, 'pop.csv'), 'utf8'))) {
  if (!/^[EWS]/.test(code) || seen.has(code)) continue;
  seen.add(code);
  popByName.set(name.toLowerCase(), (popByName.get(name.toLowerCase()) ?? 0) + Number(v));
}
const workers = (c) => [...codes].reduce((s, b) => s + (od.get(`${c}|${b}`) ?? 0), 0);
function censusPop(code) {
  // Merged areas are named "Westminster,City of London" and "Cornwall,Isles of Scilly".
  const ALIAS = { shepway: 'folkestone and hythe', 'the vale of glamorgan': 'vale of glamorgan', 'rhondda cynon taf': 'rhondda cynon taff', 'eilean siar': 'na h-eileanan siar' };
  const whole = names[code].toLowerCase();
  if (popByName.has(ALIAS[whole] ?? whole)) return popByName.get(ALIAS[whole] ?? whole);
  const parts = whole.split(',').map((s) => s.trim());
  let sum = 0;
  for (const p of parts) { const v = popByName.get(p); if (v === undefined) return null; sum += v; }
  return sum;
}
const ratios = [];
for (const c of codes) if (!c.startsWith('95')) { const p = censusPop(c); if (p) ratios.push(p / workers(c)); }
ratios.sort((a, b) => a - b);
const median = ratios[Math.floor(ratios.length / 2)];

const areas = [];
const missing = [];
for (const code of [...codes].sort()) {
  const ni = code.startsWith('95');
  const shape = shapes.get(code);
  const pop = ni ? Math.round(workers(code) * median) : censusPop(code);
  const centre = ni ? (NI_TOWNS[code] ? proj(...NI_TOWNS[code]) : null) : shape?.centre;
  if (!centre || !pop) { missing.push(`${code} ${names[code]}`); continue; }
  areas.push({ code, name: /,(Isles|City of L)/.test(names[code]) ? names[code].replace(',', ' & ') : names[code].replace(/^(.*), (City|County) of$/, '$1'), pop, x: centre[0], y: centre[1], ni: ni || undefined, outline: shape?.outline });
}
const index = new Map(areas.map((a, i) => [a.code, i]));

// ---- links: commuters both ways between two areas, the strongest ones only
const pair = new Map();
for (const [k, n] of od) {
  const [a, b] = k.split('|');
  if (a === b || !index.has(a) || !index.has(b)) continue;
  const i = index.get(a), j = index.get(b);
  const key = i < j ? `${i}|${j}` : `${j}|${i}`;
  pair.set(key, (pair.get(key) ?? 0) + n);
}
// Keep each area's 8 strongest links, and any link of 500 or more commuters.
const byArea = areas.map(() => []);
for (const [k, n] of pair) { const [i, j] = k.split('|').map(Number); byArea[i].push([j, n]); byArea[j].push([i, n]); }
const keep = new Set();
byArea.forEach((l, i) => l.sort((a, b) => b[1] - a[1]).forEach(([j, n], r) => { if (r < 8 || n >= 500) keep.add(i < j ? `${i}|${j}` : `${j}|${i}`); }));
const links = [...keep].map((k) => { const [i, j] = k.split('|').map(Number); return [i, j, pair.get(k)]; });
// Daily commuters within each area (live and work there).
const local = areas.map((a) => od.get(`${a.code}|${a.code}`) ?? 0);

// ---- land: the UK and Ireland from Natural Earth
const ne = JSON.parse(await readFile(join(raw, 'countries.geojson'), 'utf8'));
const land = [];
for (const f of ne.features) {
  const iso = f.properties.ISO_A3 ?? f.properties.ADM0_A3;
  if (iso !== 'GBR' && iso !== 'IRL') continue;
  for (const p of polys(f.geometry)) { const r = thin(ring(p[0]), 0.8); if (r) land.push({ uk: iso === 'GBR', pts: flat(r) }); }
}

await mkdir('public/uk', { recursive: true });
const out = {
  note: '2011 Census commuting (Nomis WU03UK) and population (KS101UK); ONS and Natural Earth outlines. NI districts placed at their main town, population estimated.',
  areas: areas.map(({ outline, ...a }) => a), outlines: areas.map((a) => a.outline ?? []), links, local, land,
};
await writeFile('public/uk/uk.json', JSON.stringify(out));
console.log(`${areas.length} areas, ${links.length} links, ${land.length} land polygons; NI people per worker ${median.toFixed(2)}`);
if (missing.length) console.log('Missing:', missing.join('; '));

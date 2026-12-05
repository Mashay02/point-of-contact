// Turns a raw Overpass download (data/raw/<pack>.json) into the game's map pack
// (public/maps/<pack>/map.json): local metre coordinates, guessed building heights,
// road classes, parks and water, and points of interest for the simulation.
// Usage: node tools/build-mappack.mjs [packId]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PACKS } from './packs.mjs';

const id = process.argv[2] ?? 'london-angel';
const pack = PACKS[id];
if (!pack) throw new Error(`Unknown pack "${id}"`);
const raw = JSON.parse(await readFile(`data/raw/${id}.json`, 'utf8'));

// ---- projection: local equirectangular, metres, x = east, y = north, origin at bbox centre
const [S, W, N, E] = pack.bbox;
const lat0 = (S + N) / 2, lon0 = (W + E) / 2;
const R = 6378137;
const kx = (Math.PI / 180) * R * Math.cos((lat0 * Math.PI) / 180);
const ky = (Math.PI / 180) * R;
const px = (lon) => (lon - lon0) * kx;
const py = (lat) => (lat - lat0) * ky;
const halfW = ((E - W) / 2) * kx, halfH = ((N - S) / 2) * ky;
const r1 = (v) => Math.round(v * 10) / 10;
const inside = (x, y, m = 0) => Math.abs(x) <= halfW + m && Math.abs(y) <= halfH + m;

const ring = (geom) => {
  const pts = [];
  for (const g of geom) pts.push(r1(px(g.lon)), r1(py(g.lat)));
  // drop closing duplicate
  if (pts.length >= 4 && pts[0] === pts[pts.length - 2] && pts[1] === pts[pts.length - 1]) pts.length -= 2;
  return pts;
};
const area = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; };
const centroid = (p) => { let x = 0, y = 0; const n = p.length / 2; for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; } return [x / n, y / n]; };

// Deterministic per-building randomness so a pack always builds the same.
const rand = (seed) => { let t = (seed * 2654435761) >>> 0; t ^= t >>> 15; t = Math.imul(t, 2246822507) >>> 0; t ^= t >>> 13; t = Math.imul(t, 3266489909) >>> 0; t ^= t >>> 16; return (t >>> 0) / 4294967296; };

// ---- building kinds and heights
const KIND = {
  house: 'house', terrace: 'house', detached: 'house', semidetached_house: 'house',
  apartments: 'flats', residential: 'flats',
  retail: 'shop', commercial: 'shop', supermarket: 'shop',
  office: 'office', hotel: 'office',
  school: 'school', college: 'school', university: 'school',
  pub: 'pub', church: 'church', chapel: 'church',
  industrial: 'shed', warehouse: 'shed', garage: 'shed', garages: 'shed', shed: 'shed', service: 'shed', roof: 'roof', parking: 'shed',
  public: 'civic', civic: 'civic', hospital: 'civic',
};
const STOREY = 3.1;

function guessHeight(tags, kind, footprint, seed) {
  const r = rand(seed), r2 = rand(seed + 7);
  if (tags.height) { const h = parseFloat(tags.height); if (h > 1) return h; }
  if (tags['building:levels']) {
    const l = parseFloat(tags['building:levels']);
    const roof = parseFloat(tags['roof:levels'] ?? '0') || 0;
    if (l > 0) return (l + roof * 0.6) * STOREY + 0.5 + r * 1.2;
  }
  const a = footprint;
  switch (kind) {
    case 'house': return (r < 0.55 ? 3 : r < 0.85 ? 2 : 4) * STOREY + r2 * 1.5;   // London terraces: mostly 3 storeys
    case 'flats': return a < 250 ? (3 + Math.floor(r * 3)) * STOREY : (4 + Math.floor(r * 5) + (r2 > 0.9 ? 8 : 0)) * STOREY;
    case 'shop': return (2 + Math.floor(r * 3)) * STOREY;
    case 'office': return (4 + Math.floor(r * 6)) * STOREY;
    case 'school': return (2 + Math.floor(r * 3)) * STOREY;
    case 'pub': return (2 + Math.floor(r * 2)) * STOREY + 1;
    case 'church': return 12 + r * 8;
    case 'shed': return 3 + r * 3;
    case 'roof': return 3.5;
    case 'civic': return (3 + Math.floor(r * 3)) * STOREY;
  }
  // Untyped "building=yes": guess from footprint, with a long tail so it never looks regular.
  if (a < 25) return 3 + r * 2;                                       // outhouses, kiosks
  if (a < 140) return (r < 0.6 ? 3 : r < 0.85 ? 4 : 2) * STOREY + r2;  // terrace-sized
  if (a < 600) return (3 + Math.floor(r * 4)) * STOREY + r2;          // mid-size blocks
  if (a < 2500) return r < 0.25 ? 5 + r2 * 3 : (4 + Math.floor(r * 6)) * STOREY; // big sheds or blocks
  return r < 0.3 ? 6 + r2 * 4 : (6 + Math.floor(r * 10)) * STOREY;    // the odd tower
}

// ---- roads
const ROAD = {
  trunk: ['major', 16], trunk_link: ['major', 10], primary: ['major', 14], primary_link: ['major', 9],
  secondary: ['major', 12], tertiary: ['street', 10], unclassified: ['street', 8], residential: ['street', 8],
  living_street: ['street', 6], service: ['service', 4.5], pedestrian: ['path', 5],
  footway: ['path', 2], path: ['path', 2], cycleway: ['path', 2.2], steps: ['path', 2],
};

const buildings = [], roads = [], areas = [], waterways = [], pois = [];
let seq = 0;

function addBuilding(tags, outer, holes, osmId) {
  if (outer.length < 6) return;
  const a = Math.abs(area(outer));
  if (a < 4) return;
  const [cx, cy] = centroid(outer);
  if (!inside(cx, cy)) return;
  const kind = KIND[tags.building] ?? (tags.amenity === 'pub' ? 'pub' : tags.amenity === 'school' ? 'school' : 'other');
  const levels = tags['building:levels'] ? parseFloat(tags['building:levels']) : undefined;
  const h = guessHeight(tags, kind, a, osmId);
  const b = { id: seq++, osm: osmId, kind, h: r1(Math.min(h, 120)), area: Math.round(a), c: [r1(cx), r1(cy)], outer };
  if (levels) b.levels = levels;
  if (holes?.length) b.holes = holes;
  if (tags.name) b.name = tags.name;
  if (tags['addr:housenumber'] && tags['addr:street']) b.addr = `${tags['addr:housenumber']} ${tags['addr:street']}`;
  buildings.push(b);
}

function clipLine(pts, margin) {
  // Split a polyline into runs of points within the pack (plus margin).
  const runs = []; let cur = [];
  for (let i = 0; i < pts.length; i += 2) {
    const ok = inside(pts[i], pts[i + 1], margin);
    if (ok) cur.push(pts[i], pts[i + 1]);
    else { if (cur.length >= 4) runs.push(cur); cur = []; }
  }
  if (cur.length >= 4) runs.push(cur);
  return runs;
}

for (const el of raw.elements) {
  const t = el.tags ?? {};
  if (el.type === 'way' && el.geometry) {
    const pts = ring(el.geometry);
    if (t.building) { addBuilding(t, pts, null, el.id); }
    else if (t.highway && ROAD[t.highway]) {
      const [kind, width] = ROAD[t.highway];
      const full = el.geometry.map((g) => [r1(px(g.lon)), r1(py(g.lat))]).flat();
      for (const run of clipLine(full, 60)) roads.push({ kind, w: width, pts: run, ...(t.name ? { name: t.name } : {}) });
    }
    else if (t.leisure || t.landuse) { if (pts.length >= 6) areas.push({ kind: 'park', pts }); }
    else if (t.natural === 'water') { if (pts.length >= 6) areas.push({ kind: 'water', pts }); }
    else if (t.waterway) {
      const full = el.geometry.map((g) => [r1(px(g.lon)), r1(py(g.lat))]).flat();
      // Water that runs underground is not drawn: culverts, and tunnels longer than a bridge
      // (Manchester's Medlock and Irk, canal tunnels). Short tunnels under a road stay, so canals keep whole.
      if (t.tunnel && t.tunnel !== 'no') {
        let len = 0;
        for (let i = 2; i < full.length; i += 2) len += Math.hypot(full[i] - full[i - 2], full[i + 1] - full[i - 1]);
        if (t.tunnel === 'culvert' || len > 80) continue;
      }
      for (const run of clipLine(full, 60)) waterways.push({ kind: t.waterway, w: t.waterway === 'canal' ? 12 : 8, pts: run });
    }
  }
  if (el.type === 'relation' && t.building && el.members) {
    const outers = el.members.filter((m) => m.role === 'outer' && m.geometry).map((m) => ring(m.geometry));
    const inners = el.members.filter((m) => m.role === 'inner' && m.geometry).map((m) => ring(m.geometry));
    for (const o of outers) addBuilding(t, o, inners, el.id);
  }
  // Points of interest (nodes, or the centre of a tagged way) for the simulation's venues.
  const poiKind = t.amenity === 'pub' || t.amenity === 'bar' ? 'pub'
    : t.amenity === 'school' || t.amenity === 'college' || t.amenity === 'kindergarten' ? 'school'
    : t.amenity === 'cafe' || t.amenity === 'restaurant' || t.amenity === 'fast_food' ? 'food'
    : t.amenity === 'doctors' || t.amenity === 'clinic' || t.amenity === 'hospital' || t.amenity === 'pharmacy' || t.amenity === 'dentist' ? 'health'
    : t.amenity === 'place_of_worship' ? 'worship'
    : t.amenity === 'theatre' || t.amenity === 'cinema' || t.amenity === 'nightclub' ? 'leisure'
    : t.amenity === 'bank' || t.amenity === 'post_office' || t.amenity === 'library' ? 'service'
    : t.shop ? 'shop' : null;
  if (poiKind) {
    let x, y;
    if (el.type === 'node') { x = px(el.lon); y = py(el.lat); }
    else if (el.bounds) { x = px((el.bounds.minlon + el.bounds.maxlon) / 2); y = py((el.bounds.minlat + el.bounds.maxlat) / 2); }
    if (x !== undefined && inside(x, y)) pois.push({ kind: poiKind, x: r1(x), y: r1(y), ...(t.name ? { name: t.name } : {}) });
  }
}

// ---- big water shapes (the Thames and friends), from tools/fetch-water.mjs if it was run
try {
  const water = JSON.parse(await readFile(`data/raw/${id}.water.json`, 'utf8'));
  const m = 80; // keep a little beyond the map edge so the river runs off screen
  let added = 0;
  for (const rel of water.elements) {
    const lines = (role) => rel.members.filter((mb) => mb.type === 'way' && mb.role === role && mb.geometry?.length)
      .map((mb) => mb.geometry.map((g) => [px(g.lon), py(g.lat)]));
    const outers = joinRings(lines('outer')).map((r) => clipRing(r, halfW + m, halfH + m)).filter((r) => r.length >= 3);
    const inners = joinRings(lines('inner')).map((r) => clipRing(r, halfW + m, halfH + m)).filter((r) => r.length >= 3);
    for (const o of outers) {
      const holes = inners.filter((h) => pointInRingXY(h[0][0], h[0][1], o));
      areas.push({ kind: 'water', pts: o.flat().map(r1), ...(holes.length ? { holes: holes.map((h) => h.flat().map(r1)) } : {}) });
      added++;
    }
  }
  console.log(`water shapes added: ${added}`);
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}

/** Join way pieces (lists of [x, y]) end to end into closed rings. */
function joinRings(pieces) {
  const key = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const left = pieces.map((p) => [...p]);
  const rings = [];
  while (left.length) {
    let ring = left.pop();
    for (let guard = 0; guard < 10000 && key(ring[0]) !== key(ring[ring.length - 1]); guard++) {
      const end = key(ring[ring.length - 1]);
      const i = left.findIndex((p) => key(p[0]) === end || key(p[p.length - 1]) === end);
      if (i < 0) break; // an open piece: close it as it is
      const next = left.splice(i, 1)[0];
      if (key(next[0]) !== end) next.reverse();
      ring = ring.concat(next.slice(1));
    }
    if (key(ring[0]) === key(ring[ring.length - 1])) ring.pop();
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}

/** Cut a ring to the rectangle |x| <= hw, |y| <= hh (Sutherland-Hodgman). */
function clipRing(ring, hw, hh) {
  const edges = [
    (p) => p[0] >= -hw, (p) => p[0] <= hw, (p) => p[1] >= -hh, (p) => p[1] <= hh,
  ];
  const cut = [
    (a, b) => lerpAt(a, b, (-hw - a[0]) / (b[0] - a[0])), (a, b) => lerpAt(a, b, (hw - a[0]) / (b[0] - a[0])),
    (a, b) => lerpAt(a, b, (-hh - a[1]) / (b[1] - a[1])), (a, b) => lerpAt(a, b, (hh - a[1]) / (b[1] - a[1])),
  ];
  let out = ring;
  for (let k = 0; k < 4 && out.length; k++) {
    const input = out; out = [];
    for (let i = 0; i < input.length; i++) {
      const a = input[i], b = input[(i + 1) % input.length];
      const ina = edges[k](a), inb = edges[k](b);
      if (ina) out.push(a);
      if (ina !== inb) out.push(cut[k](a, b));
    }
  }
  return out;
}
function lerpAt(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
function pointInRingXY(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

const out = {
  format: 1,
  id,
  name: pack.name,
  region: pack.region,
  attribution: '© OpenStreetMap contributors. Map data available under the Open Database License (ODbL).',
  origin: { lat: lat0, lon: lon0 },
  // How many people the game simulates on this map.
  people: pack.people ?? 4000,
  bounds: { halfW: r1(halfW), halfH: r1(halfH) },
  buildings, roads, areas, waterways, pois,
};

await mkdir(`public/maps/${id}`, { recursive: true });
const json = JSON.stringify(out);
await writeFile(`public/maps/${id}/map.json`, json);

const kinds = {}; buildings.forEach((b) => (kinds[b.kind] = (kinds[b.kind] ?? 0) + 1));
const poiKinds = {}; pois.forEach((p) => (poiKinds[p.kind] = (poiKinds[p.kind] ?? 0) + 1));
const hs = buildings.map((b) => b.h).sort((a, b) => a - b);
console.log(`${id}: ${(halfW * 2).toFixed(0)} x ${(halfH * 2).toFixed(0)} m, ${(json.length / 1024).toFixed(0)} KB`);
console.log(`buildings ${buildings.length}`, kinds);
console.log(`heights min ${hs[0]} median ${hs[hs.length >> 1]} p90 ${hs[Math.floor(hs.length * 0.9)]} max ${hs[hs.length - 1]}`);
console.log(`roads ${roads.length}, areas ${areas.length}, waterways ${waterways.length}`);
console.log('pois', poiKinds);

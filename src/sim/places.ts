import type { Building, MapPack, PoiKind } from '../data/mapPack';
import type { RoadGraph } from './roadGraph';
import { hash01 } from './rng';

// Places are where people spend time: homes, workplaces, schools, pubs and so on.
// One building can hold several (a shop on the ground floor, flats above).

export type PlaceKind =
  | 'home' | 'office' | 'industrial' | 'shop' | 'food' | 'pub' | 'school'
  | 'health' | 'worship' | 'leisure' | 'service';

export interface Place {
  id: number;
  kind: PlaceKind;
  /** Map metres. */
  x: number;
  y: number;
  /** Building index in the map pack, or -1 for a place with no building (a market stall). */
  building: number;
  /** How far from the centre people can stand inside, in metres. */
  radius: number;
  /** Homes only: how many households live here. */
  dwellings: number;
  /** Rough size, used to weight how many staff or visitors it attracts. */
  weight: number;
  name?: string;
  /** Real street address from the map data, when it has one ("52 Upper Street"). */
  address?: string;
  /** Nearest named street, for places with no address. */
  street?: string;
  /** Nearest road-network node. */
  node: number;
}

const STOREY = 3.1;
const FLAT_M2 = 85; // floor area per dwelling in flats

export function buildPlaces(pack: MapPack, graph: RoadGraph): Place[] {
  const places: Place[] = [];
  const streetAt = nearestStreet(pack);
  const add = (p: Omit<Place, 'id' | 'node'>) => {
    const b = p.building >= 0 ? pack.buildings[p.building] : undefined;
    const place: Place = { ...p, id: places.length, node: graph.nearest(p.x, p.y), street: streetAt(p.x, p.y) };
    if (b?.addr) place.address = b.addr;
    places.push(place);
    return place;
  };

  // --- which building holds each point of interest
  const grid = new Map<number, number[]>();
  const CELL = 50;
  const key = (x: number, y: number) => Math.floor(x / CELL) * 100003 + Math.floor(y / CELL);
  pack.buildings.forEach((b, i) => {
    const k = key(b.c[0], b.c[1]);
    let cell = grid.get(k);
    if (!cell) grid.set(k, (cell = []));
    cell.push(i);
  });
  const near = (x: number, y: number) => {
    const out: number[] = [];
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let i = cx - 2; i <= cx + 2; i++) for (let j = cy - 2; j <= cy + 2; j++) out.push(...(grid.get(i * 100003 + j) ?? []));
    return out;
  };

  const venuesIn = new Map<number, PoiKind[]>();
  for (const poi of pack.pois) {
    const cands = near(poi.x, poi.y);
    let bi = cands.find((i) => pointInRing(poi.x, poi.y, pack.buildings[i].outer));
    if (bi === undefined) {
      let bd = 25 * 25;
      for (const i of cands) {
        const d = (pack.buildings[i].c[0] - poi.x) ** 2 + (pack.buildings[i].c[1] - poi.y) ** 2;
        if (d < bd) { bd = d; bi = i; }
      }
    }
    const b = bi !== undefined ? pack.buildings[bi] : undefined;
    const kind = poiPlaceKind(poi.kind);
    add({
      kind,
      x: b ? b.c[0] : poi.x,
      y: b ? b.c[1] : poi.y,
      building: bi ?? -1,
      radius: b ? insideRadius(b) : 4,
      dwellings: 0,
      weight: VENUE_WEIGHT[kind],
      name: poi.name,
    });
    if (bi !== undefined) {
      const list = venuesIn.get(bi) ?? [];
      list.push(poi.kind);
      venuesIn.set(bi, list);
    }
  }

  // --- homes and unnamed workplaces from the buildings themselves
  pack.buildings.forEach((b, bi) => {
    const floors = Math.max(1, b.levels ?? Math.round(b.h / STOREY));
    const venues = venuesIn.get(bi);
    const r = hash01(b.osm, 11);
    const base = { x: b.c[0], y: b.c[1], building: bi, radius: insideRadius(b) };
    let dwellings = 0;
    switch (b.kind) {
      case 'house':
        dwellings = b.area > 220 ? Math.max(2, Math.round((b.area * floors) / 110)) : 1; // big "houses" are converted into flats
        break;
      case 'flats':
        dwellings = Math.max(2, Math.round((b.area * floors) / FLAT_M2));
        break;
      case 'office':
        add({ ...base, kind: 'office', dwellings: 0, weight: (b.area * floors) / 40, name: b.name });
        break;
      case 'shed':
        if (b.area > 60) add({ ...base, kind: 'industrial', dwellings: 0, weight: b.area / 60, name: b.name });
        break;
      case 'school':
        if (!venues?.includes('school')) add({ ...base, kind: 'school', dwellings: 0, weight: VENUE_WEIGHT.school, name: b.name });
        break;
      case 'shop': case 'pub': case 'other': case 'civic': {
        if (venues?.length) {
          // A shop or pub on the ground floor, usually flats above.
          if (floors >= 2 && b.area < 1500) dwellings = Math.round((b.area * (floors - 1)) / FLAT_M2);
        } else if (b.kind === 'shop') {
          add({ ...base, kind: 'shop', dwellings: 0, weight: VENUE_WEIGHT.shop, name: b.name });
          if (floors >= 2) dwellings = Math.round((b.area * (floors - 1)) / FLAT_M2);
        } else if (b.area < 30) {
          // sheds, kiosks, substations: nobody lives here
        } else if (b.area < 220) {
          dwellings = floors <= 3 ? 1 : Math.round((b.area * floors) / FLAT_M2); // terrace house, or a thin block
        } else if (b.area < 4000 && r < 0.72) {
          dwellings = Math.round((b.area * floors) / FLAT_M2);
        } else {
          add({ ...base, kind: 'office', dwellings: 0, weight: (b.area * floors) / 40, name: b.name });
        }
        break;
      }
      default:
        break; // church, roof and so on
    }
    if (dwellings > 0) add({ ...base, kind: 'home', dwellings, weight: dwellings });
  });

  return places;
}

/** Finds the nearest named street to a point, from points sampled along the named roads. */
function nearestStreet(pack: MapPack) {
  const CELL = 40;
  // Sample points every 10 m along each named road: where they are, and which name they carry.
  const sx: number[] = [], sy: number[] = [], sn: number[] = [];
  const names: string[] = [], nameIds = new Map<string, number>();
  const grid = new Map<number, number[]>();
  const put = (x: number, y: number, name: number) => {
    const k = Math.floor(x / CELL) * 100003 + Math.floor(y / CELL);
    let c = grid.get(k);
    if (!c) grid.set(k, (c = []));
    c.push(sx.length);
    sx.push(x); sy.push(y); sn.push(name);
  };
  for (const r of pack.roads) {
    if (!r.name || r.kind === 'path') continue;
    let id = nameIds.get(r.name);
    if (id === undefined) { id = names.length; names.push(r.name); nameIds.set(r.name, id); }
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const ax = r.pts[i], ay = r.pts[i + 1], bx = r.pts[i + 2], by = r.pts[i + 3];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 10));
      for (let s = 0; s <= steps; s++) put(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps, id);
    }
  }
  return (x: number, y: number): string | undefined => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    let best = -1, bd = 120 * 120, bi = 0, bj = 0;
    // Rings of cells outwards from the point's own; most places find their street in the first two.
    for (let r = 0; r <= 3; r++) {
      for (let i = cx - r; i <= cx + r; i++) for (let j = cy - r; j <= cy + r; j++) {
        if (Math.max(Math.abs(i - cx), Math.abs(j - cy)) !== r) continue;
        const cell = grid.get(i * 100003 + j);
        if (!cell) continue;
        for (let k = 0; k < cell.length; k++) {
          const s = cell[k];
          const d = (sx[s] - x) ** 2 + (sy[s] - y) ** 2;
          // Nearest wins. Exactly as near: the cell further west, then further south.
          if (d < bd || (d === bd && best >= 0 && (i < bi || (i === bi && j < bj)))) { bd = d; best = s; bi = i; bj = j; }
        }
      }
      if (bd < (r * CELL) ** 2) break; // every point in a further ring is at least r cells away
    }
    return best >= 0 ? names[sn[best]] : undefined;
  };
}

const VENUE_WEIGHT: Record<PlaceKind, number> = {
  home: 1, office: 20, industrial: 6, shop: 4, food: 6, pub: 8, school: 40,
  health: 8, worship: 3, leisure: 10, service: 4,
};

function poiPlaceKind(k: PoiKind): PlaceKind {
  return k;
}

function insideRadius(b: Building) {
  return Math.max(2, Math.min(14, Math.sqrt(b.area) / 3));
}

export function pointInRing(x: number, y: number, ring: number[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], yi = ring[i + 1], xj = ring[j], yj = ring[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Places in a coarse grid, for "what is near here" questions on a map of any size: the homes
 * on a delivery round, the buildings rats can reach, where a pigeon might land.
 */
export class PlaceGrid {
  private readonly x0: number;
  private readonly y0: number;
  private readonly w: number;
  private readonly h: number;
  /** Place ids by cell, row by row: cell c holds ids[start[c]..start[c + 1]). */
  private readonly start: Int32Array;
  private readonly ids: Int32Array;
  private readonly px: Float64Array;
  private readonly py: Float64Array;

  constructor(places: readonly Place[], readonly cell: number, keep?: (p: Place) => boolean) {
    this.px = Float64Array.from(places, (p) => p.x);
    this.py = Float64Array.from(places, (p) => p.y);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of places) {
      if (keep && !keep(p)) continue;
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
    }
    if (minX > maxX) { minX = maxX = 0; minY = maxY = 0; }
    this.x0 = minX; this.y0 = minY;
    this.w = Math.floor((maxX - minX) / cell) + 1;
    this.h = Math.floor((maxY - minY) / cell) + 1;
    const cellOf = (p: Place) => Math.floor((p.y - minY) / cell) * this.w + Math.floor((p.x - minX) / cell);
    this.start = new Int32Array(this.w * this.h + 1);
    let n = 0;
    for (const p of places) if (!keep || keep(p)) { this.start[cellOf(p) + 1]++; n++; }
    for (let c = 0; c < this.w * this.h; c++) this.start[c + 1] += this.start[c];
    this.ids = new Int32Array(n);
    const fill = this.start.slice(0, this.w * this.h);
    for (const p of places) if (!keep || keep(p)) this.ids[fill[cellOf(p)]++] = p.id;
  }

  /** Calls fn with every place within r metres of the point. */
  forEachWithin(x: number, y: number, r: number, fn: (id: number) => void) {
    const { cell, w, h, start, ids, px, py } = this;
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / cell)), i1 = Math.min(w - 1, Math.floor((x + r - this.x0) / cell));
    const j0 = Math.max(0, Math.floor((y - r - this.y0) / cell)), j1 = Math.min(h - 1, Math.floor((y + r - this.y0) / cell));
    const r2 = r * r;
    for (let j = j0; j <= j1; j++) {
      // The cells of one row sit next to each other, so a row is one run of ids.
      for (let k = start[j * w + i0], end = start[j * w + i1 + 1]; k < end; k++) {
        const id = ids[k], dx = px[id] - x, dy = py[id] - y;
        if (dx * dx + dy * dy <= r2) fn(id);
      }
    }
  }

  /**
   * One place picked evenly from those within r metres of the point (never `not`), or -1 if
   * there are none. `random` gives numbers from 0 up to 1.
   */
  randomWithin(x: number, y: number, r: number, random: () => number, not = -1): number {
    const { cell, w, h, start, ids, px, py } = this;
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / cell)), i1 = Math.min(w - 1, Math.floor((x + r - this.x0) / cell));
    const j0 = Math.max(0, Math.floor((y - r - this.y0) / cell)), j1 = Math.min(h - 1, Math.floor((y + r - this.y0) / cell));
    if (i0 > i1 || j0 > j1) return -1;
    let total = 0;
    for (let j = j0; j <= j1; j++) total += start[j * w + i1 + 1] - start[j * w + i0];
    if (!total) return -1;
    const r2 = r * r;
    // Pick from the square of cells around the point until one falls inside the circle
    // (about three in four do), which is even over the places in the circle.
    for (let attempt = 0; attempt < 12; attempt++) {
      let k = Math.floor(random() * total);
      for (let j = j0; j <= j1; j++) {
        const from = start[j * w + i0], n = start[j * w + i1 + 1] - from;
        if (k >= n) { k -= n; continue; }
        const id = ids[from + k], dx = px[id] - x, dy = py[id] - y;
        if (id !== not && dx * dx + dy * dy <= r2) return id;
        break;
      }
    }
    // Unlucky, or hardly anything in range: list what is there and pick from that.
    const found: number[] = [];
    this.forEachWithin(x, y, r, (id) => { if (id !== not) found.push(id); });
    return found.length ? found[Math.floor(random() * found.length)] : -1;
  }
}

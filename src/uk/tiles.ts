// Street maps for the UK prototype, loaded only when you zoom in on a place: OpenStreetMap
// vector tiles from OpenFreeMap (free, no key), decoded here and turned into paths in the
// map's own kilometres so they draw through the same view as everything else.

/** The map's projection: kilometres east and north of 54.5° N, 3° W (as tools/uk/build-uk.mjs). */
const LAT0 = 54.5, LON0 = -3;
const KX = 111.32 * Math.cos((LAT0 * Math.PI) / 180), KY = 110.57;

import type { MapPack, Road } from '../data/mapPack';

export interface TileShapes {
  /** The tile as downloaded, kept for building it in 3D (tilePack). */
  buf: Uint8Array; z: number; x: number; y: number;
  buildings: Path2D; parks: Path2D; water: Path2D; waterways: Path2D;
  /** Roads by weight: 0 motorway, 1 main, 2 secondary, 3 minor, 4 service and paths. */
  roads: Path2D[];
  rail: Path2D;
}

// ---------------------------------------------------------------- a minimal vector-tile reader

class Reader {
  pos = 0;
  constructor(readonly b: Uint8Array, readonly end = b.length) {}
  varint(): number {
    let r = 0, s = 0, byte: number;
    do { byte = this.b[this.pos++]; r += (byte & 0x7f) * 2 ** s; s += 7; } while (byte & 0x80);
    return r;
  }
  sub(): Reader { const len = this.varint(); const r = new Reader(this.b, this.pos + len); r.pos = this.pos; this.pos += len; return r; }
  str(): string { const len = this.varint(); const s = new TextDecoder().decode(this.b.subarray(this.pos, this.pos + len)); this.pos += len; return s; }
  skip(wire: number) {
    if (wire === 0) this.varint();
    else if (wire === 1) this.pos += 8;
    else if (wire === 2) this.pos += this.varint();
    else if (wire === 5) this.pos += 4;
  }
  packed(): number[] { const r = this.sub(), out: number[] = []; while (r.pos < r.end) out.push(r.varint()); return out; }
}

interface Feature { type: number; tags: number[]; geom: number[] }
interface Layer { name: string; extent: number; keys: string[]; values: (string | number | boolean)[]; features: Feature[] }

function readValue(r: Reader): string | number | boolean {
  let v: string | number | boolean = '';
  while (r.pos < r.end) {
    const tag = r.varint(), f = tag >> 3, wire = tag & 7;
    if (f === 1) v = r.str();
    else if (f === 2) { v = new DataView(r.b.buffer, r.b.byteOffset + r.pos, 4).getFloat32(0, true); r.pos += 4; }
    else if (f === 3) { v = new DataView(r.b.buffer, r.b.byteOffset + r.pos, 8).getFloat64(0, true); r.pos += 8; }
    else if (f === 4 || f === 5) v = r.varint();
    else if (f === 6) { const z = r.varint(); v = z % 2 ? -(z + 1) / 2 : z / 2; }
    else if (f === 7) v = !!r.varint();
    else r.skip(wire);
  }
  return v;
}

function readLayers(buf: Uint8Array, want: Set<string>): Layer[] {
  const r = new Reader(buf), out: Layer[] = [];
  while (r.pos < r.end) {
    const tag = r.varint();
    if (tag >> 3 !== 3) { r.skip(tag & 7); continue; }
    const l = r.sub(), layer: Layer = { name: '', extent: 4096, keys: [], values: [], features: [] };
    const feats: Reader[] = [];
    while (l.pos < l.end) {
      const t = l.varint(), f = t >> 3;
      if (f === 1) layer.name = l.str();
      else if (f === 2) feats.push(l.sub());
      else if (f === 3) layer.keys.push(l.str());
      else if (f === 4) layer.values.push(readValue(l.sub()));
      else if (f === 5) layer.extent = l.varint();
      else l.skip(t & 7);
    }
    if (!want.has(layer.name)) continue;
    for (const fr of feats) {
      const feat: Feature = { type: 0, tags: [], geom: [] };
      while (fr.pos < fr.end) {
        const t = fr.varint(), f = t >> 3;
        if (f === 2) feat.tags = fr.packed();
        else if (f === 3) feat.type = fr.varint();
        else if (f === 4) feat.geom = fr.packed();
        else fr.skip(t & 7);
      }
      layer.features.push(feat);
    }
    out.push(layer);
  }
  return out;
}

const tagOf = (l: Layer, f: Feature, key: string) => {
  for (let i = 0; i < f.tags.length; i += 2) if (l.keys[f.tags[i]] === key) return l.values[f.tags[i + 1]];
  return undefined;
};

/** Add a feature's geometry to a path, in map kilometres. */
function addGeom(path: Path2D, f: Feature, extent: number, z: number, tx: number, ty: number) {
  const n = 2 ** z;
  let x = 0, y = 0, i = 0;
  const g = f.geom;
  const to = (px: number, py: number): [number, number] => {
    const lon = ((tx + px / extent) / n) * 360 - 180;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + py / extent)) / n))) * 180) / Math.PI;
    return [(lon - LON0) * KX, (lat - LAT0) * KY];
  };
  while (i < g.length) {
    const cmd = g[i] & 7, count = g[i] >> 3;
    i++;
    if (cmd === 7) { path.closePath(); continue; }
    for (let k = 0; k < count; k++) {
      const dx = g[i++], dy = g[i++];
      x += dx & 1 ? -(dx + 1) / 2 : dx / 2;
      y += dy & 1 ? -(dy + 1) / 2 : dy / 2;
      const [kx, ky] = to(x, y);
      if (cmd === 1) path.moveTo(kx, ky); else path.lineTo(kx, ky);
    }
  }
}

const ROAD_WEIGHT: Record<string, number> = {
  motorway: 0, trunk: 1, primary: 1, secondary: 2, tertiary: 2, minor: 3, service: 4, track: 4, path: 4,
};
const LAYERS = new Set(['building', 'park', 'landcover', 'water', 'waterway', 'transportation']);

function decode(buf: Uint8Array, z: number, x: number, y: number): TileShapes {
  const s: TileShapes = { buf, z, x, y, buildings: new Path2D(), parks: new Path2D(), water: new Path2D(), waterways: new Path2D(), roads: [0, 1, 2, 3, 4].map(() => new Path2D()), rail: new Path2D() };
  for (const l of readLayers(buf, LAYERS)) {
    for (const f of l.features) {
      let into: Path2D | undefined;
      if (l.name === 'building') into = s.buildings;
      else if (l.name === 'park') into = s.parks;
      else if (l.name === 'landcover') { if (tagOf(l, f, 'class') === 'grass' || tagOf(l, f, 'class') === 'wood') into = s.parks; }
      else if (l.name === 'water') { if (tagOf(l, f, 'class') !== 'ocean') into = s.water; }
      else if (l.name === 'waterway') into = s.waterways;
      else if (l.name === 'transportation') {
        const c = String(tagOf(l, f, 'class') ?? '');
        if (c === 'rail' || c === 'transit') into = s.rail;
        else if (c in ROAD_WEIGHT && f.type === 2) into = s.roads[ROAD_WEIGHT[c]];
      }
      if (into) addGeom(into, f, l.extent, z, x, y);
    }
  }
  return s;
}

// ---------------------------------------------------------------- the same tile, for the 3D city

/** A tile point in map kilometres. */
function tileToKm(px: number, py: number, extent: number, z: number, tx: number, ty: number): [number, number] {
  const n = 2 ** z;
  const lon = ((tx + px / extent) / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + py / extent)) / n))) * 180) / Math.PI;
  return [(lon - LON0) * KX, (lat - LAT0) * KY];
}

/** A feature's rings (or lines), in metres from the origin (map kilometres). */
function rings(f: Feature, extent: number, z: number, tx: number, ty: number, ox: number, oy: number): number[][] {
  const out: number[][] = [];
  let cur: number[] = [], x = 0, y = 0, i = 0;
  const g = f.geom;
  while (i < g.length) {
    const cmd = g[i] & 7, count = g[i] >> 3;
    i++;
    if (cmd === 7) continue;
    for (let k = 0; k < count; k++) {
      const dx = g[i++], dy = g[i++];
      x += dx & 1 ? -(dx + 1) / 2 : dx / 2;
      y += dy & 1 ? -(dy + 1) / 2 : dy / 2;
      if (cmd === 1) { if (cur.length >= 4) out.push(cur); cur = []; }
      const [kx, ky] = tileToKm(x, y, extent, z, tx, ty);
      cur.push((kx - ox) * 1000, (ky - oy) * 1000);
    }
  }
  if (cur.length >= 4) out.push(cur);
  return out;
}

const signedArea = (r: number[]) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; };

/** Polygons from a feature's rings: each outer ring with the holes that follow it. */
function polygons(rs: number[][]): { outer: number[]; holes: number[][] }[] {
  const out: { outer: number[]; holes: number[][] }[] = [];
  let sign = 0;
  for (const r of rs) {
    const a = signedArea(r);
    if (Math.abs(a) < 1) continue;
    if (!out.length || Math.sign(a) === sign) { sign = Math.sign(a); out.push({ outer: r, holes: [] }); }
    else out[out.length - 1].holes.push(r);
  }
  return out;
}

const ROAD_KIND: Record<string, [Road['kind'], number]> = {
  motorway: ['major', 14], trunk: ['major', 12], primary: ['major', 11], secondary: ['street', 9], tertiary: ['street', 8],
  minor: ['street', 7], service: ['service', 4], track: ['path', 2.5], path: ['path', 2],
};

/**
 * A tile as one of Ryan's map packs, in metres from the origin (map kilometres), ready for
 * his MapRenderer: buildings at their real heights where OpenStreetMap has them.
 */
export function tilePack(t: TileShapes, ox: number, oy: number): MapPack {
  const pack: MapPack = {
    format: 1, id: `${t.z}/${t.x}/${t.y}`, name: '', region: '', attribution: '', origin: { lat: LAT0, lon: LON0 },
    bounds: { halfW: 0, halfH: 0 }, buildings: [], roads: [], areas: [], waterways: [], pois: [],
  };
  let id = 0;
  for (const l of readLayers(t.buf, LAYERS)) {
    for (const f of l.features) {
      const cls = String(tagOf(l, f, 'class') ?? '');
      if (l.name === 'building') {
        if (Number(tagOf(l, f, 'render_min_height') ?? 0) > 0) continue; // parts held up in the air (bridges, overhangs)
        const h = Math.max(3, Number(tagOf(l, f, 'render_height') ?? 8));
        for (const p of polygons(rings(f, l.extent, t.z, t.x, t.y, ox, oy))) {
          pack.buildings.push({ id: id, osm: id * 7919 + t.x * 31 + t.y, kind: 'other', h, area: Math.abs(signedArea(p.outer)), c: [p.outer[0], p.outer[1]], outer: p.outer, holes: p.holes.length ? p.holes : undefined });
          id++;
        }
      } else if (l.name === 'park' || (l.name === 'landcover' && (cls === 'grass' || cls === 'wood')) || (l.name === 'water' && cls !== 'ocean')) {
        const kind = l.name === 'water' ? 'water' : 'park';
        for (const p of polygons(rings(f, l.extent, t.z, t.x, t.y, ox, oy))) pack.areas.push({ kind, pts: p.outer, holes: p.holes.length ? p.holes : undefined });
      } else if (l.name === 'waterway') {
        for (const r of rings(f, l.extent, t.z, t.x, t.y, ox, oy)) pack.waterways.push({ kind: cls, w: cls === 'river' ? 14 : 5, pts: r });
      } else if (l.name === 'transportation' && f.type === 2 && cls in ROAD_KIND) {
        const [kind, w] = ROAD_KIND[cls];
        for (const r of rings(f, l.extent, t.z, t.x, t.y, ox, oy)) pack.roads.push({ kind, w, pts: r });
      }
    }
  }
  return pack;
}

// ---------------------------------------------------------------- loading and caching

/** Tiles worth of kilometres at each zoom, at this latitude. */
export const tileKm = (z: number) => (40075 * Math.cos((LAT0 * Math.PI) / 180)) / 2 ** z;

/** Tile column and row covering a point in map kilometres. */
export function tileAt(kx: number, ky: number, z: number): [number, number] {
  const n = 2 ** z;
  const lon = kx / KX + LON0, lat = ky / KY + LAT0;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return [x, y];
}

export class TileCache {
  private url: Promise<string> | null = null;
  private readonly tiles = new Map<string, TileShapes | 'loading' | 'failed'>();
  private readonly order: string[] = [];
  private active = 0;
  private readonly queue: [number, number, number][] = [];

  /** The tile now, or null while it loads (asking for it starts the load). */
  get(z: number, x: number, y: number): TileShapes | null {
    const key = `${z}/${x}/${y}`;
    const t = this.tiles.get(key);
    if (t === undefined) { this.tiles.set(key, 'loading'); this.queue.push([z, x, y]); this.pump(); return null; }
    return typeof t === 'string' ? null : t;
  }

  /** Already loaded? (Does not start a load.) */
  peek(z: number, x: number, y: number): TileShapes | null {
    const t = this.tiles.get(`${z}/${x}/${y}`);
    return t && typeof t !== 'string' ? t : null;
  }

  /** Forget tiles no longer wanted that have not started loading. */
  keepOnly(wanted: Set<string>) {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const [z, x, y] = this.queue[i], key = `${z}/${x}/${y}`;
      if (!wanted.has(key)) { this.queue.splice(i, 1); this.tiles.delete(key); }
    }
  }

  private pump() {
    while (this.active < 6 && this.queue.length) {
      const [z, x, y] = this.queue.pop()!; // newest first: what the view wants now
      this.active++;
      void this.load(z, x, y).finally(() => { this.active--; this.pump(); });
    }
  }

  private async load(z: number, x: number, y: number) {
    const key = `${z}/${x}/${y}`;
    try {
      this.url ??= fetch('https://tiles.openfreemap.org/planet').then((r) => r.json()).then((j) => j.tiles[0] as string);
      const res = await fetch((await this.url).replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)));
      if (!res.ok) throw new Error(String(res.status));
      this.tiles.set(key, decode(new Uint8Array(await res.arrayBuffer()), z, x, y));
      this.order.push(key);
      while (this.order.length > 160) this.tiles.delete(this.order.shift()!);
    } catch {
      this.tiles.set(key, 'failed');
    }
  }
}

import { loadMapPack, type MapPack } from './mapPack';

// The playable maps, in the order they unlock. Bigger London stages are cut from the one
// central London map pack, so they share a single download. Every dot is one person, and each
// stage adds more of them, up to what a browser can simulate one by one.

export interface MapDef {
  id: string;
  name: string;
  blurb: string;
  /** The map pack file it comes from. */
  file: string;
  /** Cut to this rectangle of the pack (metres from its centre), or the whole pack. */
  crop?: { cx: number; cy: number; halfW: number; halfH: number };
  /** People on the map, each one a dot. */
  people: number;
  /** Map that must be won first, if any. */
  after?: string;
}

export const MAPS: MapDef[] = [
  {
    id: 'london-angel', name: 'Angel, Islington', file: 'london-angel', people: 4000,
    blurb: 'Terraces, pubs, schools and the canal. 1.3 × 1.2 km. The first game.',
  },
  {
    id: 'london-westend', name: 'West End', file: 'london-central', after: 'london-angel',
    crop: { cx: 300, cy: 150, halfW: 1200, halfH: 900 }, people: 12000,
    blurb: 'Soho, Covent Garden and Holborn. 2.4 × 1.8 km of theatres, offices and crowds.',
  },
  {
    id: 'manchester-centre', name: 'Manchester', file: 'manchester-centre', after: 'london-westend',
    people: 14000,
    blurb: 'Castlefield to Ancoats, the Irwell and the canals. 2.7 × 2.7 km of mills, offices and bars.',
  },
  {
    id: 'london-inner', name: 'Inner London', file: 'london-central', after: 'london-westend',
    crop: { cx: 300, cy: 0, halfW: 2500, halfH: 1700 }, people: 25000,
    blurb: 'Hyde Park to the City, across the Thames. 5 × 3.4 km.',
  },
  {
    id: 'london-central', name: 'Central London', file: 'london-central', after: 'london-inner',
    people: 40000,
    blurb: 'All of zone 1: Kensington to Whitechapel, King’s Cross to Elephant & Castle. 9.7 × 5.6 km.',
  },
];

export const mapDef = (id: string) => MAPS.find((m) => m.id === id);

const files = new Map<string, Promise<MapPack>>();

/** Load a map: its pack file (downloaded once), cut to its area, carrying its people counts. */
export async function loadMap(id: string): Promise<MapPack> {
  const def = mapDef(id) ?? MAPS[0];
  let file = files.get(def.file);
  if (!file) files.set(def.file, (file = loadMapPack(def.file)));
  const base = await file;
  const pack = def.crop ? cropPack(base, def.crop) : { ...base };
  return { ...pack, id: def.id, name: def.name, people: def.people };
}

/** The whole map pack a stage is cut from (for drawing the city around it). */
export async function loadMapFile(id: string): Promise<MapPack> {
  const def = mapDef(id) ?? MAPS[0];
  let file = files.get(def.file);
  if (!file) files.set(def.file, (file = loadMapPack(def.file)));
  return file;
}

/** A rectangle of a map pack, moved so its centre is the new origin. */
export function cropPack(p: MapPack, c: NonNullable<MapDef['crop']>): MapPack {
  const inside = (x: number, y: number, m = 0) => Math.abs(x - c.cx) <= c.halfW + m && Math.abs(y - c.cy) <= c.halfH + m;
  const shift = (pts: number[]) => pts.map((v, i) => (i % 2 ? v - c.cy : v - c.cx));
  const anyInside = (pts: number[], m: number) => { for (let i = 0; i < pts.length; i += 2) if (inside(pts[i], pts[i + 1], m)) return true; return false; };
  /** Keep the runs of a line within the area (plus a margin), as the map builder does. */
  const clipLine = (pts: number[], m: number) => {
    const runs: number[][] = []; let cur: number[] = [];
    for (let i = 0; i < pts.length; i += 2) {
      if (inside(pts[i], pts[i + 1], m)) cur.push(pts[i], pts[i + 1]);
      else { if (cur.length >= 4) runs.push(cur); cur = []; }
    }
    if (cur.length >= 4) runs.push(cur);
    return runs;
  };
  return {
    ...p,
    bounds: { halfW: c.halfW, halfH: c.halfH },
    buildings: p.buildings.filter((b) => inside(b.c[0], b.c[1])).map((b, id) => ({
      ...b, id, c: [b.c[0] - c.cx, b.c[1] - c.cy] as [number, number], outer: shift(b.outer), holes: b.holes?.map(shift),
    })),
    roads: p.roads.flatMap((r) => clipLine(r.pts, 60).map((run) => ({ ...r, pts: shift(run) }))),
    areas: p.areas.filter((a) => anyInside(a.pts, 400)).map((a) => ({ ...a, pts: shift(a.pts), holes: a.holes?.map(shift) })),
    waterways: p.waterways.flatMap((w) => clipLine(w.pts, 60).map((run) => ({ ...w, pts: shift(run) }))),
    pois: p.pois.filter((q) => inside(q.x, q.y)).map((q) => ({ ...q, x: q.x - c.cx, y: q.y - c.cy })),
  };
}

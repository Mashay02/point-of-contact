// The map pack format, shared by the simulation and the renderer.
// Coordinates are local metres: x = east, y = north, origin at the pack centre.
// Neither side should depend on how the other works; both only read this data.

export type BuildingKind =
  | 'house' | 'flats' | 'shop' | 'office' | 'school' | 'pub'
  | 'church' | 'shed' | 'roof' | 'civic' | 'other';

export interface Building {
  id: number;
  osm: number;
  kind: BuildingKind;
  /** Height in metres (real where tagged, guessed otherwise). */
  h: number;
  /** Footprint area in square metres. */
  area: number;
  /** Centre point [x, y]. */
  c: [number, number];
  /** Outer ring, flat [x0, y0, x1, y1, ...]. */
  outer: number[];
  holes?: number[][];
  levels?: number;
  name?: string;
  addr?: string;
}

export type RoadKind = 'major' | 'street' | 'service' | 'path';

export interface Road {
  kind: RoadKind;
  /** Width in metres. */
  w: number;
  pts: number[];
  name?: string;
}

export interface Area {
  kind: 'park' | 'water';
  pts: number[];
  /** Islands and other gaps inside the area. */
  holes?: number[][];
}

export interface Waterway {
  kind: string;
  w: number;
  pts: number[];
}

export type PoiKind = 'pub' | 'school' | 'food' | 'health' | 'worship' | 'leisure' | 'service' | 'shop';

export interface Poi {
  kind: PoiKind;
  x: number;
  y: number;
  name?: string;
}

export interface MapPack {
  format: 1;
  id: string;
  name: string;
  region: string;
  attribution: string;
  origin: { lat: number; lon: number };
  /** How many people the game simulates on this map. */
  people?: number;
  bounds: { halfW: number; halfH: number };
  buildings: Building[];
  roads: Road[];
  areas: Area[];
  waterways: Waterway[];
  pois: Poi[];
}

export async function loadMapPack(id: string): Promise<MapPack> {
  const res = await fetch(`${import.meta.env.BASE_URL}maps/${id}/map.json`);
  if (!res.ok) throw new Error(`Could not load map pack "${id}" (${res.status})`);
  const pack = (await res.json()) as MapPack;
  if (pack.format !== 1) throw new Error(`Map pack "${id}" has unsupported format ${pack.format}`);
  return pack;
}

import * as THREE from 'three';
import { MapRenderer } from '../render/MapRenderer';
import { PALETTE } from '../render/palette';
import { tileAt, tilePack, type TileCache, type TileShapes } from './tiles';
import type { UkModel } from './model';

/** What the walking people show: for an area, the shares who have each strain now, and who have had it. */
export interface PeopleSource { shares(area: number): [number, number, number] }
/** The second strain's colour in a head-to-head game (the first is Ryan's red). */
export const TEAL = 0x35d0c0;

/** The single-player map as a people source: one strain. */
export const oneStrain = (m: UkModel): PeopleSource => ({
  shares: (i) => { const N = m.pop(i); return [(m.E[i] + m.I[i]) / N, 0, m.caught(i) / N]; },
});

// The UK prototype's street level: zoom in far enough and the flat map hands over to Ryan's
// 3D city (his MapRenderer, fed with OpenStreetMap tiles), tilting as you come closer, with
// people walking the real streets. There is no person-by-person simulation here: each dot
// is coloured by the numbers for the council area it is in, so the share of red dots on a
// street is the share of that area who have it.

/** Pixels per kilometre at which the 3D city takes over from the flat map. */
export const STREET_3D = 160;
/** How far the camera tilts at its closest, and when it gets there (pixels per km). */
const MAX_PITCH = 0.95, FULL_TILT = 900;
const TILE_Z = 14;
/** Most tiles built at once, nearest first; each holds a few hundred metres of city. */
const MAX_TILES = 20;

interface Built { group: THREE.Group; dots: Dots; key: string }

/** People walking back and forth along a tile's streets. */
class Dots {
  readonly points: THREE.Points;
  readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly road: Int32Array;
  /** Which stretch of its road each person is on, kept as they walk (no search each frame). */
  private readonly seg: Int32Array;
  private readonly along: Float32Array;
  private readonly dir: Float32Array;
  readonly luck: Float32Array;
  private readonly lines: { pts: number[]; cum: number[] }[];
  /** The shares the colours were last worked out for (they only change when these do). */
  private shown = [-1, -1, -1];
  /** Someone drawn in a strain's colour whatever the dice say (a patient zero), and in which. */
  forced = -1; forcedSide = 0;

  constructor(pack: ReturnType<typeof tilePack>, readonly area: number, readonly key: string) {
    this.lines = pack.roads.filter((r) => r.kind !== 'major' || r.w < 12).map((r) => {
      const cum = [0];
      for (let i = 2; i < r.pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(r.pts[i] - r.pts[i - 2], r.pts[i + 1] - r.pts[i - 1]));
      return { pts: r.pts, cum };
    }).filter((l) => l.cum[l.cum.length - 1] > 20);
    // Busier streets where there are more buildings.
    const n = this.lines.length ? Math.min(900, 50 + Math.floor(pack.buildings.length / 4)) : 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    this.road = new Int32Array(n); this.seg = new Int32Array(n).fill(1); this.along = new Float32Array(n); this.dir = new Float32Array(n); this.luck = new Float32Array(n);
    const total = this.lines.reduce((s, l) => s + l.cum[l.cum.length - 1], 0);
    for (let i = 0; i < n; i++) {
      // Spread along the streets in proportion to their length.
      let r = Math.random() * total, k = 0;
      while (k < this.lines.length - 1 && r > this.lines[k].cum[this.lines[k].cum.length - 1]) { r -= this.lines[k].cum[this.lines[k].cum.length - 1]; k++; }
      this.road[i] = k; this.along[i] = r;
      this.dir[i] = (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 0.6);
      this.luck[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true }));
    this.points.renderOrder = 20;
    this.points.frustumCulled = false;
  }

  get count() { return this.road.length; }

  /** What person i looks like now: 0 or 1 has that strain, 2 has had it, -1 healthy. */
  state(i: number, people: PeopleSource): number {
    if (i === this.forced) return this.forcedSide;
    const [a, b, had] = people.shares(this.area), u = this.luck[i];
    return u < a ? 0 : u < a + b ? 1 : u < had ? 2 : -1;
  }

  /** Walk on (metres), and colour everyone by their area's numbers. */
  update(metres: number, people: PeopleSource) {
    const n = this.road.length;
    for (let i = 0; i < n; i++) {
      const l = this.lines[this.road[i]], cum = l.cum, len = cum[cum.length - 1];
      let a = this.along[i] + this.dir[i] * metres;
      if (a < 0 || a > len) { this.dir[i] = -this.dir[i]; a = Math.min(len, Math.max(0, a)); }
      this.along[i] = a;
      let s = this.seg[i];
      while (s < cum.length - 1 && cum[s] < a) s++;
      while (s > 1 && cum[s - 1] > a) s--;
      this.seg[i] = s;
      const f = (a - cum[s - 1]) / Math.max(0.01, cum[s] - cum[s - 1]);
      const p = l.pts, j = (s - 1) * 2;
      this.pos[i * 3] = p[j] + (p[j + 2] - p[j]) * f; this.pos[i * 3 + 1] = 1.6; this.pos[i * 3 + 2] = -(p[j + 1] + (p[j + 3] - p[j + 1]) * f);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    const sh = people.shares(this.area);
    if (sh[0] !== this.shown[0] || sh[1] !== this.shown[1] || sh[2] !== this.shown[2]) { this.shown = sh.slice(); this.recolour(people); }
  }

  recolour(people: PeopleSource) {
    const cs = [COLOURS.sick, COLOURS.sick2, COLOURS.over, COLOURS.healthy];
    for (let i = 0; i < this.road.length; i++) {
      const st = this.state(i, people), c = cs[st < 0 ? 3 : st];
      this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
    }
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
const COLOURS = { healthy: new THREE.Color(PALETTE.moving), sick: new THREE.Color(PALETTE.carrier), sick2: new THREE.Color(TEAL), over: new THREE.Color(PALETTE.inside) };

/** A person picked out on the street: which tile's dots, and which of them. */
export interface PickedPerson { key: string; i: number; area: number }

export class Street3D {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 5, 60000);
  private readonly built = new Map<string, Built>();
  /** The 3D scene's origin in map kilometres; tiles are built in metres from it. */
  private origin: [number, number] | null = null;
  private readonly ray = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  /** Turned and tilted by the player (right-drag), on top of the automatic tilt. */
  yaw = 0;
  tilt = 0;
  active = false;
  /** The person picked out (their card is open), circled where they walk. */
  selected: PickedPerson | null = null;
  private readonly ring: THREE.Mesh;
  /** Where each strain's patient zero was picked (map km), marked on the street. */
  private readonly pins: THREE.Mesh[];

  constructor(private readonly canvas: HTMLCanvasElement, private readonly tiles: TileCache, private readonly people: PeopleSource, private readonly areaAt: (kx: number, ky: number) => number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setClearColor(PALETTE.ground); // the ground between the tiles' streets
    this.scene.fog = new THREE.Fog(PALETTE.background, 2000, 8000);
    const flat = (inner: number, outer: number, colour: number) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: colour, depthTest: false, transparent: true }));
      m.renderOrder = 30; m.visible = false; this.scene.add(m);
      return m;
    };
    this.ring = flat(5, 7, 0xffffff);
    this.pins = [flat(9, 12, PALETTE.carrier), flat(9, 12, TEAL)];
  }

  /** Mark where strain k's patient zero was picked (map km), or clear it. */
  pin(k: number, at: [number, number] | null) { (this.pins[k] as THREE.Mesh & { at?: [number, number] | null }).at = at; }

  /** Where a point (map km) is on screen, or null if it is behind the camera. */
  screenOf(kx: number, ky: number, w: number, h: number): [number, number] | null {
    if (!this.origin) return null;
    const v = new THREE.Vector3((kx - this.origin[0]) * 1000, 0, -(ky - this.origin[1]) * 1000).project(this.camera);
    if (v.z > 1) return null;
    return [(v.x + 1) * 0.5 * w, (1 - v.y) * 0.5 * h];
  }

  /** The person nearest a screen point (within a few pixels), if any. */
  personAt(px: number, py: number, w: number, h: number): PickedPerson | null {
    if (!this.active) return null;
    const v = new THREE.Vector3();
    let best: PickedPerson | null = null, bd = 14 * 14;
    for (const b of this.built.values()) {
      const d = b.dots, pos = d.pos;
      for (let i = 0; i < d.count; i++) {
        v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).project(this.camera);
        if (v.z > 1) continue;
        const dx = (v.x + 1) * 0.5 * w - px, dy = (1 - v.y) * 0.5 * h - py, dd = dx * dx + dy * dy;
        if (dd < bd) { bd = dd; best = { key: b.key, i, area: d.area }; }
      }
    }
    return best;
  }

  /** What a picked person looks like now (see Dots.state), or null if their street has gone. */
  stateOf(p: PickedPerson): number | null {
    const b = this.built.get(p.key);
    return b ? b.dots.state(p.i, this.people) : null;
  }

  /** Where a picked person is now, in map km. */
  whereIs(p: PickedPerson): [number, number] | null {
    const b = this.built.get(p.key);
    if (!b || !this.origin) return null;
    return [this.origin[0] + b.dots.pos[p.i * 3] / 1000, this.origin[1] - b.dots.pos[p.i * 3 + 2] / 1000];
  }

  /** Keep this person in a strain's colour from now on (they are its patient zero). */
  force(p: PickedPerson, side: number) {
    const b = this.built.get(p.key);
    if (!b) return;
    b.dots.forced = p.i; b.dots.forcedSide = side; b.dots.recolour(this.people);
  }

  pitch(s: number) {
    return Math.min(1.25, Math.max(0, MAX_PITCH * Math.min(1, Math.max(0, (s - STREET_3D) / (FULL_TILT - STREET_3D))) + this.tilt));
  }

  /** Point the camera to match the flat view (centre in km, s pixels per km), then draw. */
  frame(view: { cx: number; cy: number; s: number }, w: number, h: number, dpr: number, dtWalk: number) {
    this.active = view.s >= STREET_3D;
    this.canvas.hidden = !this.active;
    if (!this.active) { this.yaw = 0; this.tilt = 0; return; }
    if (!this.origin || Math.hypot(view.cx - this.origin[0], view.cy - this.origin[1]) > 40) this.rebase(view.cx, view.cy);
    const [ox, oy] = this.origin!;
    this.renderer.setPixelRatio(dpr);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    // The distance at which one kilometre on the ground is s pixels, as on the flat map.
    const dist = h / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * (view.s / 1000));
    const p = this.pitch(view.s), yaw = this.yaw;
    const tx = (view.cx - ox) * 1000, tz = -(view.cy - oy) * 1000;
    cam.position.set(tx + dist * Math.sin(p) * Math.sin(yaw), dist * Math.cos(p), tz + dist * Math.sin(p) * Math.cos(yaw));
    cam.up.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    cam.lookAt(tx, 0, tz);
    cam.near = Math.max(2, dist / 50); cam.far = dist * 12 + 4000;
    cam.updateProjectionMatrix();
    const fog = this.scene.fog as THREE.Fog;
    fog.near = dist * 1.4; fog.far = dist * 4 + 1500;

    this.loadAround(view.cx, view.cy, dist / 1000);
    for (const b of this.built.values()) b.dots.update(dtWalk, this.people);
    // The ring round the picked person, and the patient-zero marks, sized to stay readable.
    const grow = Math.max(1, dist / 900);
    const sel = this.selected && this.built.get(this.selected.key);
    this.ring.visible = !!sel;
    if (sel) { const i = this.selected!.i; this.ring.position.set(sel.dots.pos[i * 3], 2, sel.dots.pos[i * 3 + 2]); this.ring.scale.setScalar(grow); }
    for (const m of this.pins as (THREE.Mesh & { at?: [number, number] | null })[]) {
      m.visible = !!m.at;
      if (m.at) { m.position.set((m.at[0] - ox) * 1000, 2, -(m.at[1] - oy) * 1000); m.scale.setScalar(grow); }
    }
    this.renderer.render(this.scene, cam);
  }

  /** Where a screen point lands on the ground, in map kilometres. */
  groundAt(px: number, py: number, w: number, h: number): [number, number] | null {
    if (!this.origin) return null;
    this.ray.setFromCamera(new THREE.Vector2((px / w) * 2 - 1, -(py / h) * 2 + 1), this.camera);
    const hit = this.ray.ray.intersectPlane(this.ground, new THREE.Vector3());
    return hit ? [this.origin[0] + hit.x / 1000, this.origin[1] - hit.z / 1000] : null;
  }

  private rebase(cx: number, cy: number) {
    for (const b of this.built.values()) this.drop(b);
    this.built.clear();
    this.selected = null;
    this.origin = [cx, cy];
  }

  private drop(b: Built) {
    this.scene.remove(b.group);
    b.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); });
  }

  /** Build the nearest street tiles that are missing (one a frame, so the picture keeps moving). */
  private loadAround(cx: number, cy: number, distKm: number) {
    const reach = Math.min(6, Math.max(1.2, distKm * 1.6));
    const [ax, ay] = tileAt(cx - reach, cy + reach, TILE_Z), [bx, by] = tileAt(cx + reach, cy - reach, TILE_Z);
    const [mx, my] = tileAt(cx, cy, TILE_Z);
    const want: [number, number, number][] = [];
    for (let x = ax; x <= bx; x++) for (let y = ay; y <= by; y++) want.push([x, y, (x - mx) ** 2 + (y - my) ** 2]);
    want.sort((a, b) => a[2] - b[2]);
    const keep = new Set(want.slice(0, MAX_TILES).map(([x, y]) => `${x}/${y}`));
    for (const [k, b] of this.built) if (!keep.has(k)) { this.drop(b); this.built.delete(k); if (this.selected?.key === k) this.selected = null; }
    let builtThisFrame = false;
    for (const [x, y] of want.slice(0, MAX_TILES)) {
      const key = `${x}/${y}`;
      if (this.built.has(key)) continue;
      const t = this.tiles.get(TILE_Z, x, y);
      if (!t || builtThisFrame) continue;
      this.build(key, t);
      builtThisFrame = true;
    }
  }

  private build(key: string, t: TileShapes) {
    const [ox, oy] = this.origin!;
    const pack = tilePack(t, ox, oy);
    const group = new THREE.Group();
    // Ryan's renderer expects a town: a countryside tile with no buildings gets one too small to
    // see, under the road, rather than none (none throws, and that stopped the whole map).
    if (!pack.buildings.length && pack.roads.length) {
      const [x, y] = [pack.roads[0].pts[0], pack.roads[0].pts[1]];
      pack.buildings.push({ id: 0, osm: 0, kind: 'other', h: 0.01, area: 0.01, c: [x, y], outer: [x, y, x + 0.1, y, x + 0.1, y + 0.1, x, y + 0.1] });
    }
    try {
      const city = new MapRenderer(pack);
      group.add(city.group);
      // Tiles touch, so each tile's own ground square is not needed (the clear colour is the ground).
      city.ground.visible = false;
    } catch (err) {
      // A tile it cannot draw is left as bare ground (with its people) rather than stopping the map.
      console.warn('Street tile not drawn', key, err);
    }
    // The council area this tile is in, from its middle.
    const n = 2 ** t.z, lonC = ((t.x + 0.5) / n) * 360 - 180;
    const latC = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (t.y + 0.5)) / n))) * 180) / Math.PI;
    const kx = (lonC + 3) * 111.32 * Math.cos((54.5 * Math.PI) / 180), ky = (latC - 54.5) * 110.57;
    const dots = new Dots(pack, Math.max(0, this.areaAt(kx, ky)), key);
    group.add(dots.points);
    this.scene.add(group);
    this.built.set(key, { group, dots, key });
  }
}

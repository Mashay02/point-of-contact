import * as THREE from 'three';
import type { MapPack } from '../data/mapPack';
import { Health, PState, type Simulation } from '../sim/Simulation';
import { hash01 } from '../sim/rng';
import { PALETTE } from './palette';
import type { DotView } from '../ui/ViewSwitch';

// Draws everyone as a dot. People out and about are bright dots on the streets;
// people inside a building are smaller, dimmer dots on its roof, so you can see
// who is where from above. People away from the patch are not drawn.

const MOVING = PALETTE.moving;
const INSIDE = PALETTE.inside;
const CARRIER = PALETTE.carrier;
const CARRIER_INSIDE = PALETTE.carrierInside;
const ILL = PALETTE.ill;
/** Found by tracers and isolating. */
const ISOLATED = PALETTE.isolated;

/** The looks a dot can have, and the colour of each (as plain 0..1 RGB, written straight to the screen). */
const LOOK = { Moving: 1, Inside: 2, Carrier: 3, CarrierInside: 4, Ill: 5, Isolated: 6 } as const;
/** Height of a dot in the street, as the draw buffer holds it. */
const STREET_Y = Math.fround(1.2);
const LOOK_RGB = new Float32Array(7 * 3);
[0, MOVING, INSIDE, CARRIER, CARRIER_INSIDE, ILL, ISOLATED].forEach((hex, i) => {
  LOOK_RGB[i * 3] = ((hex >> 16) & 255) / 255; LOOK_RGB[i * 3 + 1] = ((hex >> 8) & 255) / 255; LOOK_RGB[i * 3 + 2] = (hex & 255) / 255;
});
// Dot sizes, as the numbers the size buffer actually holds (so "has it changed?" compares like with like).
const SIZE_WALKING = 5, SIZE_WALKING_SICK = 6, SIZE_INSIDE = Math.fround(3.2), SIZE_INSIDE_SICK = 4;

const vertex = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float px = aSize * uScale / -mv.z;
    gl_PointSize = aSize <= 0.0 ? 0.0 : clamp(px, 2.0, 18.0);
    vColor = aColor;
    // Zoomed out, healthy people indoors would all be two-pixel specks, which reads as static
    // over a crowded district: let them fade instead. Infected people (bigger dots) stay solid.
    vAlpha = aSize >= 4.0 ? 1.0 : (aSize < 3.5 ? clamp(px / 3.5, 0.18, 1.0) : 1.0);
  }
`;

const fragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    // A slightly darker rim so dots stay readable on light roofs.
    gl_FragColor = vec4(vColor * mix(1.0, 0.55, smoothstep(0.32, 0.5, d)), vAlpha);
  }
`;

const ringVertex = /* glsl */ `
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = 30.0;
  }
`;
const ringFragment = /* glsl */ `
  uniform vec3 uRing;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5 || d < 0.36) discard;
    gl_FragColor = vec4(uRing, 1.0);
  }
`;

/** Game minutes it takes to walk from the stop to the bus doors (the bus waits three). */
const WALK_IN = 1.4;

export class PeopleRenderer {
  readonly points: THREE.Points;
  /** White ring around the selected person, drawn on top of everything. */
  readonly ring: THREE.Points;
  /** Selected person, or -1. Always drawn, even on a crowded roof. */
  selected = -1;
  private dotView: DotView = 'all';
  /** Which dots to draw: everyone, only infected people, or only healthy people (the selected person always shows). */
  set view(v: DotView) { if (v !== this.dotView) { this.dotView = v; this.lastTime = NaN; } }
  get view() { return this.dotView; }
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly size: Float32Array;
  private readonly lane: Float32Array;
  private readonly material: THREE.ShaderMaterial;
  /** People in a fixed shuffled order, so the dots kept on a crowded roof are a fair sample. */
  private readonly order: Int32Array;
  /** Indoor dots drawn so far this frame, per building. */
  private readonly shown: Uint16Array;
  /** Most indoor dots a roof shows: about one per 30 m², at least 4. */
  private readonly roofCap: Uint16Array;
  /** The building each place is in (or -1), and the height dots sit at on each roof. */
  private readonly placeBuilding: Int32Array;
  private readonly roofY: Float32Array;
  /** The look each dot was last drawn with. Colours change far less often than positions. */
  private readonly look: Uint8Array;
  // What the last update saw: with the clock stopped and nothing else changed, there is nothing to redo.
  private lastTime = NaN;
  private lastSelected = -2;
  private lastInfected = -1;

  constructor(private readonly sim: Simulation, pack: MapPack) {
    const n = sim.population;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    // Each person keeps to their own side of the street, so a busy road is not one line of dots.
    this.lane = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      this.lane[i * 2] = (hash01(i, 1) - 0.5) * 4;
      this.lane[i * 2 + 1] = (hash01(i, 2) - 0.5) * 4;
    }
    this.order = Int32Array.from({ length: n }, (_, i) => i).sort((a, b) => hash01(a, 7) - hash01(b, 7));
    this.shown = new Uint16Array(pack.buildings.length);
    this.roofCap = Uint16Array.from(pack.buildings, (b) => Math.min(65535, Math.max(4, Math.floor(b.area / 30))));
    this.placeBuilding = Int32Array.from(sim.places, (pl) => pl.building);
    this.roofY = Float32Array.from(pack.buildings, (b) => b.h + 0.4);
    this.look = new Uint8Array(n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, transparent: true, uniforms: { uScale: { value: 600 } } });
    this.points = new THREE.Points(geo, this.material);
    this.points.name = 'people';
    this.points.renderOrder = 20;
    this.points.frustumCulled = false;

    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    this.ring = new THREE.Points(ringGeo, new THREE.ShaderMaterial({ vertexShader: ringVertex, fragmentShader: ringFragment, depthTest: false, transparent: true, uniforms: { uRing: { value: new THREE.Color(PALETTE.selected) } } }));
    this.ring.renderOrder = 30;
    this.ring.frustumCulled = false;
    this.ring.visible = false;
  }

  /** Map position (x east, y north) of where person i is drawn, or null when away. */
  drawnAt(i: number): THREE.Vector3 | null {
    if (this.sim.state[i] === PState.Away) return null;
    // From the simulation, not the draw buffer: someone left out of a crowded roof has no dot to read.
    return new THREE.Vector3(this.sim.x[i], this.pos[i * 3 + 1], -this.sim.y[i]);
  }

  /** The drawn dot nearest a screen point (within a few pixels), or -1. */
  pick(clientX: number, clientY: number, camera: THREE.Camera, dom: HTMLElement): number {
    const r = dom.getBoundingClientRect();
    const v = new THREE.Vector3();
    let best = -1, bestScore = Infinity;
    for (let i = 0; i < this.size.length; i++) {
      if (this.size[i] <= 0) continue;
      v.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]).project(camera);
      if (v.z > 1) continue; // behind the camera
      const sx = ((v.x + 1) / 2) * r.width + r.left, sy = ((1 - v.y) / 2) * r.height + r.top;
      const d = Math.hypot(sx - clientX, sy - clientY);
      if (d > 14) continue;
      // Prefer the closest on screen, then the one nearer the camera.
      const score = d + v.z * 2;
      if (score < bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  /** Pixels per metre at distance 1, for sizing dots in world units. */
  setViewport(heightPx: number, fovDeg: number) {
    this.material.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  update() {
    const { sim, pos, col, size, lane, order, shown, roofCap, placeBuilding, roofY, look } = this;
    const sel = this.selected;
    if (sim.time === this.lastTime && sel === this.lastSelected && sim.infectedCount === this.lastInfected) return;
    this.lastTime = sim.time; this.lastSelected = sel; this.lastInfected = sim.infectedCount;
    const { health, state, place, found, isolatedUntil, time } = sim;
    const xs = sim.x, ys = sim.y;
    const view = this.dotView;
    let moved = false, recoloured = false, resized = false;
    shown.fill(0);
    // Everyone is still simulated and counted; a crowded roof just draws a sample of them.
    // Two passes so infected people are always among the dots drawn on a crowded roof.
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < order.length; k++) {
        const i = order[k];
        const h = health[i];
        if ((pass === 0) !== (h !== Health.Healthy)) continue;
        const s = state[i];
        let sz = 0, lk = 0, x = 0, y = 0, z = 0;
        const filtered = i !== sel && (view === 'infected' ? h === Health.Healthy : view === 'healthy' ? h !== Health.Healthy : false);
        // On a bus or behind the wheel, the vehicle stands for them (unless they are the one picked),
        // except for the moment they are stepping from the stop to the bus doors.
        const bus = s === PState.Moving && sim.mode[i] === 2 ? sim.onBus[i] : -1;
        const boarding = bus >= 0 ? (time - sim.boardAt[i]) / WALK_IN : 1;
        const riding = s === PState.Moving && sim.mode[i] !== 0 && i !== sel && boarding >= 1;
        if (s === PState.Away || (h === Health.Dead && i !== sel) || filtered || riding) {
          // not drawn
        } else if (boarding < 1 && i !== sel) {
          const [dx, dy] = sim.buses.door(sim.busPose[bus]);
          const f = Math.max(0, boarding);
          x = sim.boardX[i] + (dx - sim.boardX[i]) * f; y = STREET_Y; z = -(sim.boardY[i] + (dy - sim.boardY[i]) * f);
          lk = h === Health.Ill ? LOOK.Ill : h ? LOOK.Carrier : LOOK.Moving;
          sz = h ? SIZE_WALKING_SICK : SIZE_WALKING;
          // not drawn
        } else if (s === PState.Moving) {
          x = xs[i] + lane[i * 2]; y = STREET_Y; z = -(ys[i] + lane[i * 2 + 1]);
          lk = h === Health.Ill ? LOOK.Ill : h ? LOOK.Carrier : LOOK.Moving;
          sz = h ? SIZE_WALKING_SICK : SIZE_WALKING;
        } else {
          const pl = place[i], b = pl >= 0 ? placeBuilding[pl] : -1;
          if (b < 0 || shown[b]++ < roofCap[b] || i === sel) {
            x = xs[i]; y = b >= 0 ? roofY[b] : STREET_Y; z = -ys[i];
            lk = found[i] === 1 && time < isolatedUntil[i] ? LOOK.Isolated : h === Health.Ill ? LOOK.Ill : h ? LOOK.CarrierInside : LOOK.Inside;
            sz = h ? SIZE_INSIDE_SICK : SIZE_INSIDE;
          }
        }
        if (size[i] !== sz) { size[i] = sz; resized = true; }
        if (sz === 0) continue;
        const o = i * 3;
        if (pos[o] !== x || pos[o + 2] !== z || pos[o + 1] !== y) { pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; moved = true; }
        if (look[i] !== lk) {
          look[i] = lk;
          col[o] = LOOK_RGB[lk * 3]; col[o + 1] = LOOK_RGB[lk * 3 + 1]; col[o + 2] = LOOK_RGB[lk * 3 + 2];
          recoloured = true;
        }
      }
    }
    this.ring.visible = sel >= 0 && size[sel] > 0;
    if (this.ring.visible) {
      const rp = this.ring.geometry.attributes.position as THREE.BufferAttribute;
      rp.setXYZ(0, pos[sel * 3], pos[sel * 3 + 1], pos[sel * 3 + 2]);
      rp.needsUpdate = true;
    }
    // Only what changed goes to the graphics card.
    const g = this.points.geometry;
    if (moved) g.attributes.position.needsUpdate = true;
    if (recoloured) g.attributes.aColor.needsUpdate = true;
    if (resized) g.attributes.aSize.needsUpdate = true;
  }
}

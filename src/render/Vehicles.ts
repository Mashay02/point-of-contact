import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PState, Health, SPEEDS, type Simulation } from '../sim/Simulation';
import { BUS_LANE, Mode } from '../sim/transit';
import { PALETTE } from './palette';

// The buses, cars and vans on the map, made to look like worn die-cast toys from the 90s:
// lacquered enamel paint chipped at the edges, chrome hubs, flat dark windows. Each one is a
// real journey in the simulation: a bus carries the people who got on it, a car is someone
// driving. When anyone inside is carrying the disease, the windows light up in the infection
// colour, so a bus full of carriers is obvious from across the map.

/** How much bigger than life, so they read as toys at city zoom. */
const SCALE = 1.7;
/** Distance from the road's centre line to the middle of the left lane, in metres (buses: see transit.ts). */
const CAR_LANE = 1.8;
/** Most cars and vans drawn at once. */
const MAX_CARS = 900;
/** Fastest the wheels are drawn turning, radians per real second (any faster just flickers). */
const MAX_SPIN = 14;

const BUS_RED = 0x9e1022;
/** Manchester's buses are yellow. */
const BUS_YELLOW = 0xe0b020;
/** Die-cast colours for cars; vans are white. None of them red, so red stays the disease's. */
const CAR_COLOURS = [0x1f4d3a, 0x1c2f5a, 0xd9cfae, 0x9aa3ad, 0xc8a032, 0x2a2a2a, 0x2d6e73, 0x5a3a5e];
const VAN_WHITE = 0xe6e3da;
const GLASS = 0x2e3d52;

interface Kit { body: THREE.BufferGeometry; trim: THREE.BufferGeometry; glass: THREE.BufferGeometry; dark: THREE.BufferGeometry; chrome: THREE.BufferGeometry; lamp: THREE.BufferGeometry; tail: THREE.BufferGeometry; wheels: [number, number, number][] }

export class Vehicles {
  readonly group = new THREE.Group();
  private readonly busMeshes: THREE.InstancedMesh[] = [];
  private readonly busGlass: THREE.InstancedMesh;
  private readonly busWheels: THREE.InstancedMesh[];
  private readonly carMeshes: THREE.InstancedMesh[] = [];
  private readonly carBody: THREE.InstancedMesh;
  private readonly carGlass: THREE.InstancedMesh;
  private readonly carWheels: THREE.InstancedMesh[];
  /** A soft red glow on the road under any vehicle with a carrier in it, like the trails. */
  private readonly halo: THREE.InstancedMesh;
  private haloN = 0;
  private readonly busKit: Kit;
  private readonly carKit: Kit;
  private readonly busHeading: Float32Array;
  private readonly busOdo: Float64Array;
  private readonly busSpin: Float32Array;
  private readonly carHeading: Float32Array;
  private readonly carSpin: Float32Array;
  private readonly carSeen: Uint32Array;
  private readonly carLastX: Float32Array;
  private readonly carLastY: Float32Array;
  private frameNo = 1;
  private readonly m = new THREE.Matrix4();
  private readonly w = new THREE.Matrix4();
  private readonly tmp = new THREE.Matrix4();
  private readonly c = new THREE.Color();
  private readonly glassColour = new THREE.Color(GLASS);
  private readonly sickColour = new THREE.Color(PALETTE.infection);

  constructor(readonly sim: Simulation, renderer: THREE.WebGLRenderer) {
    this.group.name = 'vehicles';
    this.group.userData.sim = sim; // for poking at from the console
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    // Lights for the vehicles only: the map is drawn unlit and ignores them.
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
    sun.position.set(-300, 600, 400);
    this.group.add(new THREE.HemisphereLight(0xcfdcff, 0x1a2230, 0.9), sun, sun.target);

    const wear = wearTexture();
    const lacquer = { envMap: env, envMapIntensity: 0.8, clearcoat: 1, clearcoatRoughness: 0.12 };
    const paint = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.4, map: wear, ...lacquer });
    const cream = new THREE.MeshPhysicalMaterial({ color: 0xeadfc4, metalness: 0.15, roughness: 0.4, map: wear, ...lacquer });
    // Windows are flat colour, so they can switch to the infection colour per vehicle and still read in the dark.
    const glass = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.85 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd6d6d6, metalness: 1, roughness: 0.22, envMap: env, envMapIntensity: 1.3 });
    const lamp = new THREE.MeshStandardMaterial({ color: 0xfff1c2, emissive: 0xffe2a0, emissiveIntensity: 0.6 });
    const tail = new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xc01808, emissiveIntensity: 0.7 });

    const nb = Math.max(1, sim.buses.count);
    this.busKit = busKit();
    this.carKit = carKit();
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 10; // after the flat map layers, which paint without depth testing
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      return mesh;
    };
    const busBody = inst(this.busKit.body, paint, nb);
    for (let i = 0; i < nb; i++) busBody.setColorAt(i, this.c.set(sim.pack.id.startsWith('manchester') ? BUS_YELLOW : BUS_RED));
    this.busMeshes.push(busBody, inst(this.busKit.trim, cream, nb), inst(this.busKit.dark, rubber, nb), inst(this.busKit.chrome, chrome, nb), inst(this.busKit.lamp, lamp, nb), inst(this.busKit.tail, tail, nb));
    this.busGlass = inst(this.busKit.glass, glass, nb);
    this.busGlass.setColorAt(0, this.glassColour);
    const [tyre, hub] = wheelGeometry();
    this.busWheels = [inst(tyre, rubber, nb * 4), inst(hub, chrome, nb * 4)];

    this.carBody = inst(this.carKit.body, paint, MAX_CARS);
    this.carBody.setColorAt(0, this.c.set(CAR_COLOURS[0]));
    this.carMeshes.push(this.carBody, inst(this.carKit.dark, rubber, MAX_CARS), inst(this.carKit.chrome, chrome, MAX_CARS), inst(this.carKit.lamp, lamp, MAX_CARS), inst(this.carKit.tail, tail, MAX_CARS));
    this.carGlass = inst(this.carKit.glass, glass, MAX_CARS);
    this.carGlass.setColorAt(0, this.glassColour);
    this.carWheels = [inst(tyre.clone().scale(0.62, 0.62, 0.8), rubber, MAX_CARS * 4), inst(hub.clone().scale(0.62, 0.62, 0.8), chrome, MAX_CARS * 4)];

    const haloGeo = new THREE.PlaneGeometry(1, 1);
    haloGeo.rotateX(-Math.PI / 2);
    this.halo = new THREE.InstancedMesh(haloGeo, new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float d = length((vUv - 0.5) * 2.0);
          float a = pow(max(0.0, 1.0 - d), 1.6);
          gl_FragColor = vec4(uColor * a * 1.4, 1.0);
        }`,
      uniforms: { uColor: { value: new THREE.Color(PALETTE.infection) } },
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }), nb + MAX_CARS);
    this.halo.count = 0;
    this.halo.frustumCulled = false;
    this.halo.renderOrder = 11;
    this.group.add(this.halo);

    this.addShelters(chrome, tail);

    const N = sim.population;
    this.busHeading = new Float32Array(nb).fill(NaN);
    this.busOdo = new Float64Array(nb).fill(NaN);
    this.busSpin = new Float32Array(nb);
    this.carHeading = new Float32Array(N);
    this.carSpin = new Float32Array(N);
    this.carSeen = new Uint32Array(N);
    this.carLastX = new Float32Array(N);
    this.carLastY = new Float32Array(N);
    this.update(0);
  }

  /** A shelter at every stop, on the pavement where people wait, facing the road. */
  private addShelters(metal: THREE.Material, sign: THREE.Material) {
    const { sim } = this;
    const seen = new Set<string>(), spots: [number, number, number][] = [];
    for (const L of sim.buses.lines) {
      for (let k = 0; k < L.kerbX.length; k++) {
        const key = `${Math.round(L.kerbX[k])},${Math.round(L.kerbY[k])}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // Along the road, with the road on the shelter's right (its open side).
        const h = Math.atan2(L.kerbY[k] - L.stopY[k], L.kerbX[k] - L.stopX[k]) - Math.PI / 2;
        spots.push([L.kerbX[k], L.kerbY[k], h]);
      }
    }
    if (!spots.length) return;
    const panel = new THREE.MeshBasicMaterial({ color: 0x3a4d66, transparent: true, opacity: 0.75 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x2b3442, roughness: 0.6 });
    const parts: [THREE.BufferGeometry, THREE.Material][] = [
      [merge([at(box(3.2, 0.1, 1.5), 0, 2.5, -0.35)]), roof],
      [merge([at(box(3.0, 1.9, 0.05), 0, 1.35, -1.05), at(box(0.05, 1.9, 1.2), -1.5, 1.35, -0.45)]), panel],
      [merge([
        at(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), -1.55, 1.25, -1.05), at(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), 1.55, 1.25, -1.05),
        at(new THREE.CylinderGeometry(0.05, 0.05, 3.0, 6), 2.4, 1.5, 0.4),
      ]), metal],
      [merge([at(box(0.06, 0.55, 0.55), 2.4, 3.0, 0.4)]), sign],
    ];
    const m = new THREE.Matrix4(), sc = new THREE.Vector3(SCALE, SCALE, SCALE);
    for (const [geo, mat] of parts) {
      const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
      spots.forEach(([x, y, h], i) => mesh.setMatrixAt(i, m.makeRotationY(h).scale(sc).setPosition(x, 0.05, -y)));
      mesh.renderOrder = 10;
      this.group.add(mesh);
    }
  }

  /** Where bus b is drawn, in world coordinates. */
  busWorld(b: number): { x: number; z: number } {
    const p = this.sim.busPose[b];
    return { x: p.x - Math.sin(p.heading) * BUS_LANE + this.group.position.x, z: -(p.y + Math.cos(p.heading) * BUS_LANE) + this.group.position.z };
  }

  /** The bus under a screen point, or -1. */
  pickBus(clientX: number, clientY: number, camera: THREE.PerspectiveCamera, dom: HTMLElement): number {
    const r = dom.getBoundingClientRect();
    const focal = r.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    const v = new THREE.Vector3();
    let best = -1, bestD = Infinity;
    for (let b = 0; b < this.sim.buses.count; b++) {
      const w = this.busWorld(b);
      v.set(w.x, 3.2 * SCALE, w.z);
      const dist = v.distanceTo(camera.position);
      v.project(camera);
      if (v.z > 1) continue;
      const sx = ((v.x + 1) / 2) * r.width + r.left, sy = ((1 - v.y) / 2) * r.height + r.top;
      const reach = Math.max(14, (6.5 * SCALE * focal) / dist);
      const d = Math.hypot(sx - clientX, sy - clientY);
      if (d < reach && d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  update(dt: number) {
    this.haloN = 0;
    this.updateBuses(dt);
    this.updateCars(dt);
    this.halo.count = this.haloN;
    this.halo.instanceMatrix.needsUpdate = true;
  }

  /** Glow under the vehicle just placed (this.m), length and width in model metres. */
  private glow(length: number, width: number) {
    this.w.makeScale(length, 1, width).setPosition(0, 0.15, 0).premultiply(this.m);
    this.halo.setMatrixAt(this.haloN++, this.w);
  }

  /** Body matrix for a vehicle at (x, y) map metres facing heading, shifted into the left lane. */
  private place(x: number, y: number, heading: number, lane: number) {
    const lx = x - Math.sin(heading) * lane, ly = y + Math.cos(heading) * lane;
    this.m.makeRotationY(heading).scale(new THREE.Vector3(SCALE, SCALE, SCALE)).setPosition(lx, 0.05, -ly);
    return this.m;
  }

  private wheel(i: number, at: [number, number, number], spin: number, meshes: THREE.InstancedMesh[]) {
    this.w.makeTranslation(at[0], at[1], at[2]).multiply(this.tmp.makeRotationZ(-spin));
    this.w.premultiply(this.m);
    for (const mesh of meshes) mesh.setMatrixAt(i, this.w);
  }

  private updateBuses(dt: number) {
    const { sim } = this;
    const n = sim.buses.count;
    for (let b = 0; b < n; b++) {
      const pose = sim.busPose[b];
      // The timetable already steers it smoothly round bends and turns it at the ends of the line.
      this.busHeading[b] = pose.heading;
      const moved = Number.isNaN(this.busOdo[b]) ? 0 : pose.odo - this.busOdo[b];
      this.busOdo[b] = pose.odo;
      this.busSpin[b] += Math.min(moved / (0.5 * SCALE), MAX_SPIN * dt);
      this.place(pose.x, pose.y, this.busHeading[b], BUS_LANE);
      for (const mesh of this.busMeshes) mesh.setMatrixAt(b, this.m);
      this.busGlass.setMatrixAt(b, this.m);
      this.busGlass.setColorAt(b, sim.busSick[b] > 0 ? this.sickColour : this.glassColour);
      if (sim.busSick[b] > 0) this.glow(22, 13);
      this.busKit.wheels.forEach((at, k) => this.wheel(b * 4 + k, at, this.busSpin[b], this.busWheels));
    }
    for (const mesh of [...this.busMeshes, this.busGlass, ...this.busWheels]) {
      mesh.count = mesh === this.busWheels[0] || mesh === this.busWheels[1] ? n * 4 : n;
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.busGlass.instanceColor) this.busGlass.instanceColor.needsUpdate = true;
  }

  private updateCars(dt: number) {
    const { sim } = this;
    const frame = ++this.frameNo;
    // Steer by game time, not real time, so cars still take corners cleanly at fast forward.
    const steer = Math.min(1, dt * 10 * Math.max(1, (SPEEDS[sim.speed] ?? 2.5) / 2.5));
    let n = 0;
    for (let pid = 0; pid < sim.population && n < MAX_CARS; pid++) {
      if (sim.state[pid] !== PState.Moving) continue;
      const mode = sim.mode[pid];
      if (mode !== Mode.Car && mode !== Mode.Van) continue;
      const x = sim.x[pid], y = sim.y[pid];
      const fresh = this.carSeen[pid] !== frame - 1;
      this.carSeen[pid] = frame;
      const dx = x - this.carLastX[pid], dy = y - this.carLastY[pid];
      const moved = fresh ? 0 : Math.hypot(dx, dy);
      this.carLastX[pid] = x; this.carLastY[pid] = y;
      const want = sim.headingOf(pid);
      if (fresh) this.carHeading[pid] = want;
      else {
        let diff = want - this.carHeading[pid];
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        this.carHeading[pid] += diff * steer;
      }
      this.carSpin[pid] += Math.min(moved / (0.33 * SCALE), MAX_SPIN * dt);
      this.place(x, y, this.carHeading[pid], CAR_LANE);
      for (const mesh of this.carMeshes) mesh.setMatrixAt(n, this.m);
      this.carGlass.setMatrixAt(n, this.m);
      const sick = sim.health[pid] === Health.Carrier || sim.health[pid] === Health.Ill;
      this.carGlass.setColorAt(n, sick ? this.sickColour : this.glassColour);
      if (sick) this.glow(11, 7);
      this.carBody.setColorAt(n, this.c.set(mode === Mode.Van ? VAN_WHITE : CAR_COLOURS[pid % CAR_COLOURS.length]));
      this.carKit.wheels.forEach((at, k) => this.wheel(n * 4 + k, at, this.carSpin[pid], this.carWheels));
      n++;
    }
    for (const mesh of [...this.carMeshes, this.carGlass]) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; }
    for (const mesh of this.carWheels) { mesh.count = n * 4; mesh.instanceMatrix.needsUpdate = true; }
    if (this.carGlass.instanceColor) this.carGlass.instanceColor.needsUpdate = true;
    if (this.carBody.instanceColor) this.carBody.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      (mesh.material as THREE.Material | undefined)?.dispose?.();
    });
  }
}

// ---------------------------------------------------------------- models (metres, facing +x, wheels on the ground)

const at = (g: THREE.BufferGeometry, x: number, y: number, z = 0) => g.translate(x, y, z);
const box = (w: number, h: number, d: number, r = 0) => (r > 0 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d));
const merge = (geos: THREE.BufferGeometry[]) => {
  const out = mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)))!;
  geos.forEach((g) => g.dispose());
  return out;
};

/**
 * A double-decker, facing +x. Windows down both sides between red pillars, a cream band; the
 * front has a big windscreen, a lit destination board, headlamps and a grille; the back is
 * a plain red panel with a rear window up top, tail lights and the engine grille.
 * The doors are on the nearside (the kerb side, on the left: -z).
 */
function busKit(): Kit {
  const pillars: THREE.BufferGeometry[] = [];
  for (const [y, h] of [[1.9, 0.86], [3.6, 0.8]]) {
    for (let x = -4.3; x <= 4.0; x += 1.15) pillars.push(at(box(0.14, h, 2.6), x, y));
  }
  return {
    body: merge([
      at(box(10.4, 2.1, 2.5, 0.28), 0, 1.5),     // lower deck
      at(box(10.3, 1.95, 2.5, 0.5), 0, 3.55),    // upper deck, rounder roof
      ...pillars,
    ]),
    trim: merge([
      at(box(10.46, 0.22, 2.56, 0.1), 0, 2.62),  // cream band
      at(box(0.05, 0.2, 0.7), 5.23, 0.42),       // front number plate
    ]),
    glass: merge([
      at(box(9.0, 0.86, 2.54), -0.3, 1.9),       // lower deck windows, sides only
      at(box(9.3, 0.8, 2.54), -0.15, 3.6),       // upper deck windows, sides only
      at(box(0.1, 1.0, 2.1), 5.17, 1.85),        // windscreen
      at(box(0.1, 0.78, 0.98), 5.12, 3.6, 0.56), // upper front windows
      at(box(0.1, 0.78, 0.98), 5.12, 3.6, -0.56),
      at(box(0.1, 0.62, 1.5), -5.12, 3.62),      // rear window, upstairs only
    ]),
    dark: merge([
      at(box(10.1, 0.4, 2.3), 0, 0.55),          // chassis
      at(box(1.0, 1.55, 0.06), 3.9, 1.35, -1.26),// doors, kerb side
      at(box(0.06, 0.5, 1.7), -5.21, 1.0),       // engine grille at the back
    ]),
    chrome: merge([
      at(box(0.14, 0.2, 2.44), 5.25, 0.62),      // bumpers
      at(box(0.14, 0.2, 2.44), -5.25, 0.62),
      at(box(0.06, 0.42, 1.2), 5.22, 1.0),       // radiator grille
    ]),
    lamp: merge([
      at(new THREE.SphereGeometry(0.17, 10, 8), 5.2, 1.0, 0.9),
      at(new THREE.SphereGeometry(0.17, 10, 8), 5.2, 1.0, -0.9),
      at(box(0.08, 0.34, 1.7), 5.18, 2.95),      // lit destination board
    ]),
    tail: merge([
      at(box(0.06, 0.34, 0.2), -5.22, 1.05, 1.05),
      at(box(0.06, 0.34, 0.2), -5.22, 1.05, -1.05),
    ]),
    wheels: [[3.4, 0.5, 1.15], [3.4, 0.5, -1.15], [-3.3, 0.5, 1.15], [-3.3, 0.5, -1.15]],
  };
}

/** A boxy 90s saloon. */
function carKit(): Kit {
  return {
    body: merge([
      at(box(4.3, 0.75, 1.8, 0.22), 0, 0.68),      // body
      at(box(2.2, 0.12, 1.62, 0.06), -0.25, 1.68), // roof
      at(box(0.12, 0.56, 1.62), 0.82, 1.36),       // windscreen pillar
      at(box(0.12, 0.56, 1.62), -1.32, 1.36),      // rear pillar
      at(box(0.12, 0.56, 1.64), -0.25, 1.36),      // middle pillar
    ]),
    trim: new THREE.BufferGeometry(),
    glass: merge([at(box(2.3, 0.56, 1.6, 0.12), -0.25, 1.36)]),
    dark: merge([at(box(4.0, 0.25, 1.6), 0, 0.38)]),
    chrome: merge([
      at(box(0.1, 0.16, 1.84), 2.17, 0.5),
      at(box(0.1, 0.16, 1.84), -2.17, 0.5),
    ]),
    lamp: merge([
      at(new THREE.SphereGeometry(0.13, 8, 6), 2.12, 0.78, 0.6),
      at(new THREE.SphereGeometry(0.13, 8, 6), 2.12, 0.78, -0.6),
    ]),
    tail: merge([
      at(box(0.05, 0.16, 0.3), -2.16, 0.82, 0.62),
      at(box(0.05, 0.16, 0.3), -2.16, 0.82, -0.62),
    ]),
    wheels: [[1.35, 0.33, 0.82], [1.35, 0.33, -0.82], [-1.35, 0.33, 0.82], [-1.35, 0.33, -0.82]],
  };
}

/** A tyre, and a chrome hub with a cross through it so you can see it turn. Centred, axle along z. */
function wheelGeometry(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const tyre = new THREE.CylinderGeometry(0.5, 0.5, 0.32, 20);
  tyre.rotateX(Math.PI / 2);
  const cap = new THREE.CylinderGeometry(0.27, 0.27, 0.34, 16);
  cap.rotateX(Math.PI / 2);
  const hub = merge([cap, box(0.5, 0.08, 0.37), box(0.08, 0.5, 0.37)]);
  return [tyre, hub];
}

/**
 * Worn paint: a faint mottle all over, and small chips showing the bare metal underneath,
 * mostly along the edges of each face where a toy gets knocked about.
 */
function wearTexture(): THREE.Texture {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 1400; i++) {
    const v = 232 + Math.floor(Math.random() * 23);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * S, Math.random() * S, 2, 2);
  }
  for (let i = 0; i < 70; i++) {
    const side = Math.floor(Math.random() * 4), along = Math.random() * S, into = Math.random() ** 2 * 14;
    const x = side === 0 ? into : side === 1 ? S - into : along;
    const y = side === 2 ? into : side === 3 ? S - into : along;
    const r = 1 + Math.random() * 3;
    ctx.fillStyle = `rgba(${150 + Math.random() * 40},${150 + Math.random() * 40},${160 + Math.random() * 40},0.9)`;
    ctx.beginPath();
    ctx.ellipse(x, y, r * (1 + Math.random()), r, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

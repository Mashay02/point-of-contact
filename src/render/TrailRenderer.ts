import * as THREE from 'three';
import type { Simulation } from '../sim/Simulation';
import { PALETTE } from './palette';

// The infection trail: the streets the disease has travelled along (from where each carrier
// caught it to where they passed it on).
//
// Each street glows with a soft falloff and a bright core. Fresh spread is brightest and
// fades over about a day to a faint resting glow, so late in a game the map shows where
// it is moving now. Streets the disease has used many times are thicker. Bright pulses
// flow along recent streets in the direction the disease travelled, and every new
// infection sends out a ripple. "Show trail" picks out one person's chain in white, and
// carriers on the move show where they are heading as a dashed amber line.

const FADE_MINUTES = 18 * 60;
const REST = 0.1;
/** Full width of a trail quad in metres; the glow fades out inside it. */
const WIDTH = 12;
const MAX_PINGS = 256;
const PING_SECONDS = 1.8;

const trailVertex = () => /* glsl */ `
  attribute vec2 aUV;      // x: metres along the street from its first end, y: -1..1 across
  attribute float aLen;    // street length in metres
  attribute vec3 aState;   // x: game minute last used (-1 never), y: direction (+1/-1), z: thickness 0..1
  uniform float uNow;      // game minutes now
  uniform float uFixedHeat; // > 0: draw at this heat regardless of time (the Show trail overlay)
  varying vec2 vUV;
  varying float vLen;
  varying vec3 vState;
  void main() {
    vUV = aUV; vLen = aLen;
    // Fresh spread glows brightest and fades over about a day to a faint resting glow.
    float heat = aState.x < 0.0 ? 0.0 : ${REST.toFixed(3)} + ${(1 - REST).toFixed(3)} * exp(-(uNow - aState.x) / ${FADE_MINUTES.toFixed(1)});
    if (uFixedHeat > 0.0) heat = uFixedHeat;
    vState = vec3(heat, aState.y, aState.z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const trailFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uGlow;
  uniform vec3 uCore;
  uniform vec3 uPulse;
  uniform float uPulses;
  varying vec2 vUV;
  varying float vLen;
  varying vec3 vState;
  void main() {
    float heat = vState.x;
    if (heat <= 0.0) discard;
    float a = abs(vUV.y) / vState.z;               // 0 at the centre line, 1 at this street's edge
    float core = 1.0 - smoothstep(0.05, 0.14, a);  // crisp bright line
    float glow = exp(-a * a * 6.0);                // soft halo
    if (glow < 0.01) discard;
    // Pulses travelling along the street in the direction the disease went.
    float d = vState.y > 0.0 ? vUV.x : vLen - vUV.x;
    float wave = max(0.0, sin(d * 0.08 - uTime * 2.4));
    float pulse = pow(wave, 28.0) * smoothstep(0.3, 0.95, heat) * uPulses;
    vec3 col = uGlow * glow * 0.42 * heat
             + uCore * core * heat * (0.45 + 0.55 * heat)
             + uPulse * pulse * (core * 1.4 + glow * 0.5);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const pingVertex = /* glsl */ `
  attribute float aStart;
  uniform float uTime;
  uniform float uScale;
  varying float vAge;
  void main() {
    vAge = (uTime - aStart) / ${PING_SECONDS.toFixed(2)};
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (vAge < 0.0 || vAge > 1.0) ? 0.0 : clamp(60.0 * uScale / -mv.z, 10.0, 140.0);
  }
`;

const pingFragment = /* glsl */ `
  uniform vec3 uColor;
  varying float vAge;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float ring = 1.0 - smoothstep(0.0, 0.12, abs(r - vAge));
    float fill = (1.0 - smoothstep(0.0, vAge + 0.01, r)) * 0.25;
    float fade = 1.0 - vAge;
    float a = (ring + fill) * fade * fade;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor * a, 1.0);
  }
`;

/** Plain 0..1 RGB of a hex colour, passed straight to the shaders. */
const rgb = (hex: number) => new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);

export class TrailRenderer {
  readonly group = new THREE.Group();
  private readonly lines: THREE.Mesh;
  private readonly state: Float32Array;
  private readonly mine: THREE.Mesh;
  private readonly heading: THREE.LineSegments;
  private readonly pings: THREE.Points;
  private readonly pingStart: Float32Array;
  private readonly pingPos: Float32Array;
  private nextPing = 0;
  private logSeen = 0;
  private readonly material: THREE.ShaderMaterial;
  private readonly pingMaterial: THREE.ShaderMaterial;
  private time = 0;
  private mineFor = -1;
  private mineVersion = -1;
  private headingTimer = 0;

  /** Person whose own trail is highlighted, or -1. */
  showTrailOf = -1;

  constructor(private readonly sim: Simulation) {
    const E = sim.graph.edgeCount;
    const all = Int32Array.from({ length: E }, (_, i) => i);

    this.material = trailMaterial(PALETTE.infection, PALETTE.infectionCore, 0xffd9c8, 1);
    const geo = this.buildQuads(all);
    this.state = new Float32Array(E * 4 * 3);
    for (let i = 0; i < this.state.length; i += 3) { this.state[i] = -1; this.state[i + 1] = 1; this.state[i + 2] = 0.5; }
    geo.setAttribute('aState', new THREE.BufferAttribute(this.state, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.Mesh(geo, this.material);
    // Drawn after the buildings and tested against them, so a block hides the streets behind it.
    this.lines.renderOrder = 12;

    // The selected person's chain, in white, rebuilt when it changes.
    this.mine = new THREE.Mesh(new THREE.BufferGeometry(), trailMaterial(0xffffff, 0xffffff, 0xffffff, 0.6, 1, false));
    // The chain you asked to see stays on top of everything, so it can be followed behind blocks.
    this.mine.renderOrder = 13;

    this.heading = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({
      color: PALETTE.heading, dashSize: 5, gapSize: 7, transparent: true, opacity: 0.9, depthWrite: false,
    }));
    this.heading.renderOrder = 13;

    // A ripple for every new infection.
    this.pingPos = new Float32Array(MAX_PINGS * 3);
    this.pingStart = new Float32Array(MAX_PINGS).fill(-100);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pingPos, 3).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aStart', new THREE.BufferAttribute(this.pingStart, 1).setUsage(THREE.DynamicDrawUsage));
    this.pingMaterial = new THREE.ShaderMaterial({
      vertexShader: pingVertex, fragmentShader: pingFragment,
      uniforms: { uTime: { value: 0 }, uScale: { value: 600 }, uColor: { value: rgb(PALETTE.infectionCore) } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.pings = new THREE.Points(pg, this.pingMaterial);
    this.pings.renderOrder = 14;
    this.logSeen = sim.log.length; // no ripples for infections from before (a loaded game)

    for (const o of [this.lines, this.mine, this.heading, this.pings]) o.frustumCulled = false;
    this.group.add(this.lines, this.mine, this.heading, this.pings);
    this.group.name = 'trail';
  }

  /** Pixels per metre at distance 1, for sizing the ripples. */
  setViewport(heightPx: number, fovDeg: number) {
    this.pingMaterial.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  /** Quads along the given edges, with along/across coordinates for the shader. */
  private buildQuads(edges: ArrayLike<number>): THREE.BufferGeometry {
    const g = this.sim.graph;
    const n = edges.length;
    const pos = new Float32Array(n * 4 * 3), uv = new Float32Array(n * 4 * 2), len = new Float32Array(n * 4);
    const idx = new Uint32Array(n * 6);
    const h = WIDTH / 2;
    for (let k = 0; k < n; k++) {
      const e = edges[k];
      const a = g.edgeNodes[e * 2], b = g.edgeNodes[e * 2 + 1];
      const ax = g.xs[a], ay = g.ys[a], bx = g.xs[b], by = g.ys[b];
      let dx = bx - ax, dy = by - ay;
      const L = Math.hypot(dx, dy) || 1;
      dx /= L; dy /= L;
      // Each end extends by a little so neighbouring streets join without gaps.
      const ext = 1.5, nx = -dy * h, ny = dx * h;
      const corners = [
        [ax - dx * ext + nx, ay - dy * ext + ny, -ext, 1], [ax - dx * ext - nx, ay - dy * ext - ny, -ext, -1],
        [bx + dx * ext + nx, by + dy * ext + ny, L + ext, 1], [bx + dx * ext - nx, by + dy * ext - ny, L + ext, -1],
      ];
      corners.forEach(([x, y, along, across], i) => {
        const v = k * 4 + i;
        pos[v * 3] = x; pos[v * 3 + 1] = 0; pos[v * 3 + 2] = -y;
        uv[v * 2] = along; uv[v * 2 + 1] = across;
        len[v] = L;
      });
      const v = k * 4;
      idx.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], k * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aLen', new THREE.BufferAttribute(len, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    return geo;
  }

  update(realDt: number) {
    const { sim } = this;
    this.time += realDt;
    this.material.uniforms.uTime.value = this.time;
    (this.mine.material as THREE.ShaderMaterial).uniforms.uTime.value = this.time;
    this.pingMaterial.uniforms.uTime.value = this.time;

    this.material.uniforms.uNow.value = sim.time;
    if (sim.trailDirty.length) this.restate();
    if (this.showTrailOf !== this.mineFor || (this.showTrailOf >= 0 && sim.trailVersion !== this.mineVersion)) {
      this.mineFor = this.showTrailOf;
      this.mineVersion = sim.trailVersion;
      this.rebuildMine();
    }
    this.headingTimer -= realDt;
    if (this.headingTimer <= 0) { this.headingTimer = 0.15; this.rebuildHeading(); }
    this.addPings();
  }

  /** Copy the streets that changed (time, direction, thickness) to the graphics card. */
  private restate() {
    const { sim, state } = this;
    const attr = this.lines.geometry.attributes.aState as THREE.BufferAttribute;
    let lo = Infinity, hi = -1;
    for (const e of sim.trailDirty) {
      // Busy routes are thicker: one trip is thin, sixteen or more is full width.
      const thick = 0.42 + 0.58 * Math.min(1, Math.log2(1 + sim.trailCount[e]) / 4);
      for (let v = 0; v < 4; v++) {
        const i = (e * 4 + v) * 3;
        state[i] = sim.trailTime[e]; state[i + 1] = sim.trailDir[e]; state[i + 2] = thick;
      }
      lo = Math.min(lo, e); hi = Math.max(hi, e);
    }
    sim.trailDirty.length = 0;
    // Upload only the span of edges that changed.
    attr.clearUpdateRanges();
    attr.addUpdateRange(lo * 12, (hi - lo + 1) * 12);
    attr.needsUpdate = true;
  }

  private rebuildMine() {
    const edges = this.showTrailOf >= 0 ? [...this.sim.trailFor(this.showTrailOf)] : [];
    const geo = this.buildQuads(edges);
    const st = new Float32Array(edges.length * 4 * 3);
    edges.forEach((e, k) => { for (let v = 0; v < 4; v++) st.set([1, this.sim.trailDir[e], 0.55], (k * 4 + v) * 3); });
    geo.setAttribute('aState', new THREE.BufferAttribute(st, 3));
    this.mine.geometry.dispose();
    this.mine.geometry = geo;
  }

  /** A ripple where each new infection happened. */
  private addPings() {
    const { sim } = this;
    if (sim.log.length <= this.logSeen) return;
    const fresh = sim.log.slice(Math.max(this.logSeen, sim.log.length - 40));
    this.logSeen = sim.log.length;
    for (const e of fresh) {
      const x = e.where >= 0 ? sim.places[e.where].x : sim.x[e.to];
      const y = e.where >= 0 ? sim.places[e.where].y : sim.y[e.to];
      const i = this.nextPing++ % MAX_PINGS;
      this.pingPos.set([x, 1.5, -y], i * 3);
      // Spread a burst out over a moment so a busy minute does not flash all at once.
      this.pingStart[i] = this.time + Math.random() * 0.4;
    }
    const g = this.pings.geometry;
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.aStart as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Dashed amber line along the rest of each moving carrier's journey. */
  private rebuildHeading() {
    const { sim } = this;
    const pts: number[] = [];
    let carriers = 0;
    for (let pid = 0; pid < sim.population && carriers < 400; pid++) {
      if (!sim.health[pid] || sim.state[pid] !== 1) continue;
      const r = sim.remainingRoute(pid);
      if (!r || r.length < 4) continue;
      carriers++;
      for (let i = 0; i + 3 < r.length; i += 2) pts.push(r[i], 0.5, -r[i + 1], r[i + 2], 0.5, -r[i + 3]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.heading.geometry.dispose();
    this.heading.geometry = geo;
    this.heading.computeLineDistances();
  }
}

function trailMaterial(glow: number, core: number, pulse: number, pulses: number, fixedHeat = 0, depthTest = true) {
  return new THREE.ShaderMaterial({
    vertexShader: trailVertex(), fragmentShader: trailFragment,
    uniforms: {
      uTime: { value: 0 }, uNow: { value: 0 }, uFixedHeat: { value: fixedHeat },
      uGlow: { value: rgb(glow) }, uCore: { value: rgb(core) },
      uPulse: { value: rgb(pulse) }, uPulses: { value: pulses },
    },
    transparent: true, blending: THREE.AdditiveBlending, depthTest, depthWrite: false, side: THREE.DoubleSide,
  });
}

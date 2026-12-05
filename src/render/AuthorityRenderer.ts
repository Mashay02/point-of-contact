import * as THREE from 'three';
import type { Simulation } from '../sim/Simulation';
import type { MapPack } from '../data/mapPack';

// The authorities on the map: a blue marker over every place they have closed, and a blue
// ripple where contact tracers have just sent someone home. Reads the simulation only.

const vertex = /* glsl */ `
  attribute float aAge;   // 0 = a closed place (steady marker); >0 = a ripple, 0..1 through its life
  uniform float uScale;
  varying float vAge;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float metres = aAge > 0.0 ? 10.0 + 50.0 * aAge : 26.0;
    gl_PointSize = clamp(metres * uScale / -mv.z, aAge > 0.0 ? 6.0 : 12.0, 70.0);
    vAge = aAge;
  }
`;
const fragment = /* glsl */ `
  varying float vAge;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    vec3 blue = vec3(0.36, 0.72, 1.0);
    if (vAge > 0.0) {
      // Ripple: a thin ring that fades as it grows.
      float ring = smoothstep(0.34, 0.42, d) * (1.0 - smoothstep(0.46, 0.5, d));
      gl_FragColor = vec4(blue, ring * (1.0 - vAge) * 0.9);
    } else {
      // Closed: a ring with a bar across it, like a no-entry sign.
      float ring = smoothstep(0.36, 0.4, d);
      float bar = 1.0 - smoothstep(0.05, 0.09, abs(c.x + c.y) * 0.7071);
      float a = max(ring, bar * (1.0 - smoothstep(0.38, 0.4, d)));
      gl_FragColor = vec4(blue, a * 0.95);
    }
    if (gl_FragColor.a < 0.02) discard;
  }
`;

const RIPPLE_MINUTES = 90;
const MAX = 2048;

export class AuthorityRenderer {
  readonly points: THREE.Points;
  private readonly pos = new Float32Array(MAX * 3);
  private readonly age = new Float32Array(MAX);
  private readonly material: THREE.ShaderMaterial;
  private readonly height: Float32Array;
  private lastKey = '';

  constructor(private readonly sim: Simulation, pack: MapPack) {
    this.height = Float32Array.from(sim.places, (p) => (p.building >= 0 ? pack.buildings[p.building].h : 0) + 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, transparent: true, depthTest: false, depthWrite: false, uniforms: { uScale: { value: 600 } } });
    this.points = new THREE.Points(geo, this.material);
    this.points.name = 'authorities';
    this.points.renderOrder = 25;
    this.points.frustumCulled = false;
  }

  setViewport(heightPx: number, fovDeg: number) {
    this.material.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  update() {
    const { sim, pos, age } = this;
    const traced = sim.traced;
    // Nothing to draw, and nothing drawn: the usual case before the outbreak is noticed.
    const quiet = sim.closedCount === 0 && (traced.length === 0 || sim.time - traced[traced.length - 1].t > RIPPLE_MINUTES);
    const key = quiet ? 'quiet' : `${sim.time.toFixed(1)}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    let n = 0;
    if (!quiet) {
      if (sim.closedCount > 0) {
        const until = sim.closedUntil;
        for (let pl = 0; pl < until.length && n < MAX; pl++) {
          if (until[pl] <= sim.time) continue;
          const p = sim.places[pl];
          pos[n * 3] = p.x; pos[n * 3 + 1] = this.height[pl]; pos[n * 3 + 2] = -p.y;
          age[n++] = 0;
        }
      }
      for (let i = traced.length - 1; i >= 0 && n < MAX; i--) {
        const a = (sim.time - traced[i].t) / RIPPLE_MINUTES;
        if (a >= 1) break;
        const home = sim.places[sim.people[traced[i].pid].home];
        pos[n * 3] = home.x; pos[n * 3 + 1] = this.height[home.id]; pos[n * 3 + 2] = -home.y;
        age[n++] = Math.max(0.001, a);
      }
    }
    const geo = this.points.geometry;
    geo.setDrawRange(0, n);
    if (n) { geo.attributes.position.needsUpdate = true; geo.attributes.aAge.needsUpdate = true; }
  }
}

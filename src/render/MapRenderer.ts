import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MapPack, Road } from '../data/mapPack';
import { PALETTE } from './palette';

// Draws a map pack: ground, parks and water, roads as flat ribbons, and buildings
// as flat-coloured extruded blocks. World space: x = east, y = up, z = south
// (map y becomes -z so north stays at the top of the screen).

const tmpColor = new THREE.Color();

// Everything flat (ground, grass, water, roads) lies at height 0 and is painted in this
// order, back to front, without depth testing. Layers a few centimetres apart flicker
// through each other from far away (z-fighting); a fixed paint order cannot.
// Buildings draw after all of them with normal depth testing.
const LAYER = { ground: 0, park: 1, water: 2, path: 3, service: 4, street: 5, major: 6, buildings: 10 } as const;

function flatMaterial(color: number) {
  return new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
}

/**
 * The play area, in world x/z. Everything outside it is drawn darker, so a stage cut from a
 * bigger map sits inside the rest of the city instead of floating in empty space.
 */
const playArea = { value: new THREE.Vector4(-1e9, 1e9, -1e9, 1e9) };
const outsideColour = { value: new THREE.Color(PALETTE.background) };

/** Teach a material to fade towards the background outside the play area. */
function fadeOutside(m: THREE.Material) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPlay = playArea;
    sh.uniforms.uOutside = outsideColour;
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', `varying vec2 vPlayXZ;
void main() {`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vPlayXZ = (modelMatrix * vec4(transformed, 1.0)).xz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `uniform vec4 uPlay;
uniform vec3 uOutside;
varying vec2 vPlayXZ;
void main() {`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        float dx = max(uPlay.x - vPlayXZ.x, vPlayXZ.x - uPlay.y);
        float dz = max(uPlay.z - vPlayXZ.y, vPlayXZ.y - uPlay.w);
        float outside = smoothstep(0.0, 60.0, max(dx, dz));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uOutside, outside * 0.62);`);
  };
}

export class MapRenderer {
  readonly group = new THREE.Group();
  readonly ground: THREE.Mesh;
  /** The map pack file this draws (several stages can share one). */
  readonly file: string;

  /**
   * Show the stage whose centre is at `centre` on this map (map metres), playable within
   * `half` of it; the rest of the map stays visible but darkened. No arguments: all of it.
   */
  frame(centre = { x: 0, y: 0 }, half?: { halfW: number; halfH: number }) {
    this.group.position.set(-centre.x, 0, centre.y);
    if (half) playArea.value.set(-half.halfW, half.halfW, -half.halfH, half.halfH);
    else playArea.value.set(-1e9, 1e9, -1e9, 1e9);
  }

  constructor(pack: MapPack, file = pack.id) {
    this.file = file;
    const { halfW, halfH } = pack.bounds;
    const pad = 400;

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry((halfW + pad) * 2, (halfH + pad) * 2).rotateX(-Math.PI / 2),
      flatMaterial(PALETTE.ground),
    );
    this.ground.name = 'ground';
    this.ground.renderOrder = LAYER.ground;
    this.group.add(this.ground);

    this.group.add(this.buildAreas(pack));
    this.group.add(this.buildRoads(pack));
    const { blocks, edges } = this.buildBuildings(pack);
    this.group.add(blocks, edges);
    this.group.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) fadeOutside(m as THREE.Material); });
  }

  private buildAreas(pack: MapPack): THREE.Object3D {
    const g = new THREE.Group();
    const byKind: Record<string, THREE.BufferGeometry[]> = { park: [], water: [] };
    for (const a of pack.areas) {
      const shape = new THREE.Shape(toVec2(a.pts));
      for (const h of a.holes ?? []) shape.holes.push(new THREE.Path(toVec2(h)));
      // ShapeGeometry is built in the x/y plane; rotating -90° about x maps map y -> -z.
      const geo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
            geo.deleteAttribute('uv');
      geo.deleteAttribute('normal');
      byKind[a.kind].push(geo.toNonIndexed());
    }
    // Canals and rivers as ribbons on the water layer.
    for (const w of pack.waterways) byKind.water.push(ribbon(w.pts, w.w, 0));

    for (const [kind, geos] of Object.entries(byKind)) {
      if (!geos.length) continue;
      const mesh = new THREE.Mesh(
        mergeGeometries(geos),
        flatMaterial(kind === 'water' ? PALETTE.water : PALETTE.park),
      );
      mesh.name = kind;
      mesh.renderOrder = kind === 'water' ? LAYER.water : LAYER.park;
      g.add(mesh);
    }
    return g;
  }

  private buildRoads(pack: MapPack): THREE.Object3D {
    const g = new THREE.Group();
    const layers: [Road['kind'], number, number][] = [
      ['path', PALETTE.roadPath, LAYER.path],
      ['service', PALETTE.roadService, LAYER.service],
      ['street', PALETTE.roadStreet, LAYER.street],
      ['major', PALETTE.roadMajor, LAYER.major],
    ];
    for (const [kind, color, order] of layers) {
      const geos = pack.roads.filter((r) => r.kind === kind).map((r) => ribbon(r.pts, r.w, 0));
      if (!geos.length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(geos), flatMaterial(color));
      mesh.name = `roads-${kind}`;
      mesh.renderOrder = order;
      g.add(mesh);
    }
    return g;
  }

  private buildBuildings(pack: MapPack) {
    const geos: THREE.BufferGeometry[] = [];
    const top = new THREE.Color(PALETTE.buildingTop);
    const side = new THREE.Color(PALETTE.buildingSide);
    const light = new THREE.Vector3(-0.45, 0, -0.9).normalize(); // sides facing north-west catch a little light

    for (const b of pack.buildings) {
      const shape = new THREE.Shape(toVec2(b.outer));
      if (b.holes) for (const h of b.holes) shape.holes.push(new THREE.Path(toVec2(h)));
      let geo: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth: b.h, bevelEnabled: false });
      // Extrusion runs along +z in shape space; tip it up so height runs along +y and map y -> -z.
      geo.rotateX(-Math.PI / 2);
      geo = geo.index ? geo.toNonIndexed() : geo;
      geo.computeVertexNormals();

      // Flat colours: lighter roofs, darker walls shaded by facing, slight per-building variation.
      const n = geo.getAttribute('normal');
      const p = geo.getAttribute('position');
      const colors = new Uint8Array(n.count * 3); // a byte a channel is plenty, and a quarter of the memory
      const jitter = (Math.imul(b.osm % 2147483647, 2654435761) >>> 0) / 4294967296;
      const tint = 0.92 + jitter * 0.16 + Math.min(b.h, 60) / 300; // taller blocks read a touch brighter
      for (let i = 0; i < n.count; i++) {
        const ny = n.getY(i);
        if (ny > 0.5) tmpColor.copy(top).multiplyScalar(tint);
        else if (ny < -0.5) tmpColor.copy(side);
        else {
          // Walls: shaded by which way they face, and darker towards the ground so blocks read as solid.
          const facing = n.getX(i) * light.x + n.getZ(i) * light.z;
          const lift = PALETTE.wallFoot + (1 - PALETTE.wallFoot) * Math.min(1, p.getY(i) / Math.max(b.h, 1));
          tmpColor.copy(side).multiplyScalar((0.75 + 0.5 * Math.max(0, facing)) * lift);
        }
        colors[i * 3] = Math.min(255, tmpColor.r * 255); colors[i * 3 + 1] = Math.min(255, tmpColor.g * 255); colors[i * 3 + 2] = Math.min(255, tmpColor.b * 255);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
      geo.deleteAttribute('uv');
      geo.deleteAttribute('normal'); // only needed to work out the colours above
      geos.push(geo);
    }

    const merged = mergeGeometries(geos);
    const blocks = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ vertexColors: true }));
    blocks.name = 'buildings';
    blocks.renderOrder = LAYER.buildings;

    // Roof outlines only: crisp building shapes from above without washing out the walls.
    const seg: number[] = [];
    for (const b of pack.buildings) {
      for (const ring of [b.outer, ...(b.holes ?? [])]) {
        const n = ring.length / 2;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          seg.push(ring[i * 2], b.h + 0.05, -ring[i * 2 + 1], ring[j * 2], b.h + 0.05, -ring[j * 2 + 1]);
        }
      }
    }
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    const edges = new THREE.LineSegments(
      edgeGeo,
      new THREE.LineBasicMaterial({ color: PALETTE.buildingEdge, transparent: true, opacity: 0.55 }),
    );
    edges.name = 'building-edges';
    edges.renderOrder = LAYER.buildings + 1;
    return { blocks, edges };
  }
}

function toVec2(pts: number[]): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < pts.length; i += 2) out.push(new THREE.Vector2(pts[i], pts[i + 1]));
  return out;
}

/** A flat strip of the given width along a polyline, lying on the ground at height y. */
function ribbon(pts: number[], width: number, y: number): THREE.BufferGeometry {
  const half = width / 2;
  const pos: number[] = [];
  const idx: number[] = [];
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2], z = -pts[i * 2 + 1];
    // Average the directions of the segments either side for a mitred join.
    const pi = Math.max(0, i - 1), ni = Math.min(n - 1, i + 1);
    let dx = pts[ni * 2] - pts[pi * 2];
    let dz = -(pts[ni * 2 + 1] - pts[pi * 2 + 1]);
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    pos.push(x - dz * half, y, z + dx * half, x + dz * half, y, z - dx * half);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  // Joins are mitred (each point uses the average direction of the segments either side),
  // which is enough to hide gaps at bends without extra geometry on a big map.
  return geo.toNonIndexed();
}

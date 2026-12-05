import * as THREE from 'three';

// Map camera from the brief: scroll to zoom (towards the cursor), hold the middle
// mouse button and drag to tilt down towards street level (and sideways to turn).
// Left-drag pans by grabbing the ground. Right-drag also turns and tilts.
// All movement eases towards a goal so it feels smooth.

const MIN_DIST = 25;
/** Furthest zoom out; bigger maps raise it (see setLimits). */
let MAX_DIST = 2600;
const MIN_PITCH = THREE.MathUtils.degToRad(8);   // nearly street level
const MAX_PITCH = THREE.MathUtils.degToRad(89);  // straight down

interface View { x: number; z: number; dist: number; pitch: number; yaw: number }

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private goal: View;
  private cur: View;
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ray = new THREE.Raycaster();
  private drag: { button: number; x: number; y: number; grab?: THREE.Vector3 } | null = null;
  /** While set, the camera keeps this ground point (x, z) in the middle. Moving the map by hand stops it. */
  follow: (() => { x: number; z: number } | null) | null = null;

  constructor(private readonly dom: HTMLElement, private limits: { halfW: number; halfH: number }) {
    this.camera = new THREE.PerspectiveCamera(45, 1, 1, 20000);
    this.goal = { x: 0, z: 0, dist: 1500, pitch: THREE.MathUtils.degToRad(62), yaw: 0 };
    this.cur = { ...this.goal };
    this.apply(this.cur);

    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    // Stop the browser's middle-click auto-scroll.
    dom.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Point on the ground under a screen position, or null when looking at the sky. */
  groundAt(clientX: number, clientY: number, view = this.cur): THREE.Vector3 | null {
    this.apply(view);
    const r = this.dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    return this.ray.ray.intersectPlane(this.plane, hit) ? hit : null;
  }

  /** A new map: keep the camera inside it, and let it zoom out far enough to see all of it. */
  setLimits(limits: { halfW: number; halfH: number }) {
    this.limits = limits;
    MAX_DIST = Math.max(2600, Math.max(limits.halfW, limits.halfH) * 1.8);
    this.clampGoal();
  }

  /** Glide towards a view: a ground point, distance, tilt (radians above the ground) and turn. */
  setView(v: { x?: number; z?: number; dist?: number; pitch?: number; yaw?: number }) {
    Object.assign(this.goal, Object.fromEntries(Object.entries(v).filter(([, n]) => n !== undefined)));
    this.clampGoal();
  }

  /** Turn the view slowly (the menu backdrop). */
  spin(radians: number) { this.goal.yaw += radians; this.cur.yaw += radians; }

  /** Glide to centre on a ground point, optionally zooming in to a distance. */
  centreOn(x: number, z: number, dist?: number) {
    this.goal.x = x; this.goal.z = z;
    if (dist !== undefined) this.goal.dist = Math.min(this.goal.dist, dist);
    this.clampGoal();
  }

  update(dt: number) {
    const target = this.follow?.();
    if (target) { this.goal.x = target.x; this.goal.z = target.z; this.clampGoal(); }
    const k = 1 - Math.exp(-dt * 12);
    const c = this.cur, g = this.goal;
    c.x += (g.x - c.x) * k;
    c.z += (g.z - c.z) * k;
    c.dist *= Math.pow(g.dist / c.dist, k);
    c.pitch += (g.pitch - c.pitch) * k;
    // Turn the short way round: after a long spin on the menu the two can be whole turns apart.
    const turn = g.yaw - c.yaw;
    if (Math.abs(turn) > Math.PI) c.yaw += Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
    c.yaw += (g.yaw - c.yaw) * k;
    this.apply(c);
  }

  get distance() { return this.cur.dist; }

  private apply(v: View) {
    const horiz = Math.cos(v.pitch) * v.dist;
    this.camera.position.set(v.x + Math.sin(v.yaw) * horiz, Math.sin(v.pitch) * v.dist, v.z + Math.cos(v.yaw) * horiz);
    this.camera.lookAt(v.x, 0, v.z);
    this.camera.updateMatrixWorld();
  }

  private clampGoal() {
    const g = this.goal;
    g.dist = THREE.MathUtils.clamp(g.dist, MIN_DIST, MAX_DIST);
    g.pitch = THREE.MathUtils.clamp(g.pitch, MIN_PITCH, MAX_PITCH);
    g.x = THREE.MathUtils.clamp(g.x, -this.limits.halfW, this.limits.halfW);
    g.z = THREE.MathUtils.clamp(g.z, -this.limits.halfH, this.limits.halfH);
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const before = this.groundAt(e.clientX, e.clientY, this.goal);
    const factor = Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
    this.goal.dist *= factor;
    this.clampGoal();
    // Keep the point under the cursor fixed while zooming.
    const after = this.groundAt(e.clientX, e.clientY, this.goal);
    if (before && after) {
      this.goal.x += before.x - after.x;
      this.goal.z += before.z - after.z;
      this.clampGoal();
    }
    this.apply(this.cur);
  };

  private onDown = (e: PointerEvent) => {
    if (e.target !== this.dom) return;
    this.drag = { button: e.button, x: e.clientX, y: e.clientY };
    if (e.button === 0) this.drag.grab = this.groundAt(e.clientX, e.clientY, this.goal) ?? undefined;
    this.dom.setPointerCapture?.(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    const d = this.drag;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    if (d.button === 0 && d.grab) {
      if (Math.abs(dx) + Math.abs(dy) > 0) this.follow = null;
      const now = this.groundAt(e.clientX, e.clientY, this.goal);
      if (now) { this.goal.x += d.grab.x - now.x; this.goal.z += d.grab.z - now.z; }
    } else if (d.button === 1 || d.button === 2) {
      // Drag down = tilt down towards street level; drag sideways = turn.
      this.goal.pitch -= dy * 0.005;
      this.goal.yaw -= dx * 0.005;
    }
    this.clampGoal();
    this.apply(this.cur);
  };

  private onUp = () => { this.drag = null; };
}

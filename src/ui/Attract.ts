import * as THREE from 'three';
import type { MapPack } from '../data/mapPack';
import { PeopleRenderer } from '../render/PeopleRenderer';
import { TrailRenderer } from '../render/TrailRenderer';
import type { CameraRig } from '../render/CameraRig';
import { Simulation } from '../sim/Simulation';
import { clockText, dayName, dayNumber } from '../sim/clock';

// The main menu's background: a real outbreak playing itself, filmed by a slow, low camera
// that drifts after the newest infections. It is the game, not a video, so it is different
// every time and costs nothing to ship. When it ends (or runs long) a new one starts.

const NAMES = ['Grey Flu', 'Canal Fever', 'Night Bus Cough', 'The Quiet One', 'Kettle Fever', 'Pint Pox'];
/** Skills the background outbreak evolves over its first days, for some drama. */
const SCRIPT = ['coughing', 'dirtyhands', 'sneezing', 'sharedfood', 'crowds', 'surfaces', 'airborne', 'rats', 'pigeons'];

export class Attract {
  /** The outbreak playing behind the menu (replaced when it starts over). */
  sim!: Simulation;
  private people: PeopleRenderer | null = null;
  private trail: TrailRenderer | null = null;
  /** Game minute the head start runs to; the town is shown once it gets there. */
  private warmUntil = 0;
  private script: string[] = [];
  private lastBuy = 0;
  private focus = new THREE.Vector2();
  private yaw = Math.random() * Math.PI * 2;
  private t = 0;
  private readonly reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * pack: the town the outbreak runs in. offset: where that town's centre sits on the map
   * drawn behind it (the menu shows all of central London, with the outbreak in the West End).
   */
  constructor(private readonly pack: MapPack, private readonly scene: THREE.Scene,
    private readonly renderer: THREE.WebGLRenderer, private readonly rig: CameraRig,
    private readonly offset = { x: 0, y: 0 }) {
    this.start();
  }

  /**
   * Build a new town and outbreak. Building the town is one short step; its head start
   * (the morning rush, then a day and a half of spread) runs a few milliseconds per frame
   * in frame(), so the menu never freezes while it gets going.
   */
  private start() {
    const sim = new Simulation(this.pack, {
      seed: Math.floor(Math.random() * 1e9),
      diseaseName: NAMES[Math.floor(Math.random() * NAMES.length)],
      // A lighter crowd than the real stage: it only has to look alive, and the menu must stay smooth.
      targetPeople: 4000,
      events: false,
    });
    sim.speed = 3;
    sim.points = 999;
    this.script = [...SCRIPT];
    this.lastBuy = 0;
    this.warmUntil = 7 * 60 + 40;
    this.sim = sim;
  }

  /** Run part of the head start, within a small time budget. Returns true once it is done. */
  private warm(budgetMs: number): boolean {
    const { sim } = this;
    const t0 = performance.now();
    while (sim.time < this.warmUntil && performance.now() - t0 < budgetMs) { sim.update(0.25); this.evolve(sim); }
    if (sim.time < this.warmUntil) return false;
    if (sim.patientZero < 0) {
      // Morning rush reached: start the outbreak with a busy person, then give it a head start.
      const busy = sim.people.filter((p) => ['teacher', 'bar', 'primary', 'office'].includes(p.template) && sim.state[p.id] === 0);
      sim.startOutbreak((busy[Math.floor(Math.random() * busy.length)] ?? sim.people[0]).id);
      sim.points = 999;
      this.lastBuy = sim.time;
      this.warmUntil = sim.time + 1.1 * 1440;
      return false;
    }
    sim.speed = 2;
    this.people = new PeopleRenderer(sim, this.pack);
    this.trail = new TrailRenderer(sim);
    for (const o of [this.people.points, this.trail.group]) o.position.set(this.offset.x, 0, -this.offset.y);
    this.scene.add(this.people.points, this.trail.group);
    this.resize();
    this.focus.copy(this.hotspot());
    return true;
  }

  /** Evolve the next scripted skill every half game day. */
  private evolve(sim: Simulation) {
    if (!this.script.length || sim.time - this.lastBuy < 720) return;
    sim.buySkill(this.script.shift()!);
    this.lastBuy = sim.time;
  }

  /** Where the newest infections are, so the camera follows the front of the spread. */
  private hotspot(): THREE.Vector2 {
    const { sim } = this;
    const recent = sim.log.slice(-30);
    const v = new THREE.Vector2();
    let n = 0;
    for (const e of recent) {
      if (e.where < 0) continue;
      const pl = sim.places[e.where];
      v.x += pl.x; v.y += pl.y; n++;
    }
    return n ? v.divideScalar(n) : v;
  }

  resize() {
    if (!this.people || !this.trail) return;
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.people.setViewport(size.y, this.rig.camera.fov);
    this.trail.setViewport(size.y, this.rig.camera.fov);
  }

  /** Ready to show (head start done)? */
  get ready() { return !!this.people; }

  frame(dt: number) {
    if (!this.people || !this.trail) {
      // Still getting going: a few milliseconds of head start a frame, while the map turns.
      this.warm(10);
      this.rig.spin(dt * 0.04);
      return;
    }
    const { sim } = this;
    sim.update(dt);
    this.evolve(sim);
    this.people.update();
    this.trail.update(dt);
    this.t += dt;

    // Ease the camera's target towards the front of the spread, slowly circling and breathing.
    const h = this.hotspot();
    this.focus.lerp(h, 1 - Math.exp(-dt * 0.25));
    if (!this.reduceMotion) this.yaw += dt * 0.035;
    this.rig.setView({
      x: this.focus.x + this.offset.x, z: -(this.focus.y + this.offset.y),
      dist: 520 + Math.sin(this.t * 0.07) * 140,
      pitch: 0.52 + Math.sin(this.t * 0.05) * 0.1,
      yaw: this.yaw,
    });

    if (sim.outcome || sim.time > 9 * 1440) { this.dispose(); this.start(); }
  }

  /** For the menu's LIVE panel. */
  live() {
    const { sim } = this;
    return {
      disease: sim.disease.name,
      when: `Day ${dayNumber(sim.time)} · ${dayName(sim.time)} ${clockText(sim.time)}`,
      infected: sim.infectedCount,
      share: sim.infectedCount / sim.population,
      noticed: sim.detectedAt >= 0,
      headline: sim.news.at(-1)?.text ?? '',
    };
  }

  dispose() {
    if (!this.people || !this.trail) return;
    for (const o of [this.people.points, this.trail.group]) {
      this.scene.remove(o);
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
      });
    }
    this.people = null;
    this.trail = null;
  }
}

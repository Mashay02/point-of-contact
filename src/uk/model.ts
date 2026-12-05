// The whole-UK prototype's outbreak: every council area is a town of numbers rather than dots.
// Inside an area people are Susceptible, Exposed, Infectious or Recovered; between areas the
// disease travels with the real 2011 Census commuters. An area with no cases yet catches it by
// chance, in proportion to the infectious commuters coming its way, so the spread jumps from
// town to town along the links people really travel, and the map remembers the way it came.

export interface Area { code: string; name: string; pop: number; x: number; y: number; ni?: boolean }
export interface UkData { note: string; areas: Area[]; outlines: number[][][]; links: [number, number, number][]; local: number[]; land: { uk: boolean; pts: number[] }[] }

/** Days from catching it to being infectious, and days infectious. */
let INCUBATION = 1.5, INFECTIOUS = 4;
/** Infections per infectious person per day, where everyone is susceptible (R0 = BETA * INFECTIOUS). */
let BETA = 1;
/** Of each day, the share commuters spend at the other end (the working day). */
const AWAY = 0.5;
/**
 * How much of that mixing carries it to another area. Below 1 because the census counts
 * everyone who works there, not just the ones who meet anyone: lower is slower between areas.
 */
export let COUPLING = 0.008;
export const setCoupling = (c: number) => { COUPLING = c; };
/** For tuning runs: change the disease's numbers. */
export function tune(t: { beta?: number; coupling?: number; incubation?: number; infectious?: number }) {
  BETA = t.beta ?? BETA; COUPLING = t.coupling ?? COUPLING; INCUBATION = t.incubation ?? INCUBATION; INFECTIOUS = t.infectious ?? INFECTIOUS;
}

export interface Reach { day: number; area: number; from: number; commuters: number }

export class UkModel {
  readonly n: number;
  readonly S: Float64Array; readonly E: Float64Array; readonly I: Float64Array; readonly R: Float64Array;
  /** Game hours since the start. */
  hours = 0;
  /** Day each area got its first case, or -1, and the link it came along. */
  readonly reachedAt: Float64Array;
  readonly reachedFrom: Int32Array;
  /** Hour each link last carried a new case to an area, or -1. */
  readonly linkCarried: Float64Array;
  /** First cases, in order. */
  readonly reached: Reach[] = [];
  started = false;
  /** Each area's links: [other area, commuters both ways, link index]. */
  private readonly nb: [number, number, number][][];
  private readonly pressure: Float64Array;

  constructor(readonly data: UkData, private readonly random = Math.random) {
    const n = (this.n = data.areas.length);
    this.S = Float64Array.from(data.areas, (a) => a.pop);
    this.E = new Float64Array(n); this.I = new Float64Array(n); this.R = new Float64Array(n);
    this.reachedAt = new Float64Array(n).fill(-1);
    this.reachedFrom = new Int32Array(n).fill(-1);
    this.linkCarried = new Float64Array(data.links.length).fill(-1);
    this.pressure = new Float64Array(n);
    this.nb = data.areas.map(() => []);
    data.links.forEach(([i, j, c], k) => { this.nb[i].push([j, c, k]); this.nb[j].push([i, c, k]); });
  }

  get day() { return this.hours / 24; }
  pop(i: number) { return this.data.areas[i].pop; }
  /** Everyone who has caught it, now or before. */
  caught(i: number) { return this.E[i] + this.I[i] + this.R[i]; }
  totals() {
    let caught = 0, ill = 0, areas = 0;
    for (let i = 0; i < this.n; i++) { caught += this.caught(i); ill += this.I[i]; if (this.reachedAt[i] >= 0) areas++; }
    return { caught, ill, areas };
  }

  /** Patient zero: one case in this area. */
  start(i: number) {
    if (this.started) return;
    this.started = true;
    this.seed(i, -1, -1, 0);
  }

  private seed(i: number, from: number, link: number, commuters: number) {
    this.S[i] -= 1; this.E[i] += 1;
    this.reachedAt[i] = this.day;
    this.reachedFrom[i] = from;
    if (link >= 0) this.linkCarried[link] = this.hours;
    this.reached.push({ day: this.day, area: i, from, commuters });
  }

  /** Run the outbreak on by some game hours, an hour at a time. */
  advance(hours: number) {
    for (let h = 0; h < hours; h++) this.step();
  }

  private step() {
    const { n, S, E, I, R, nb, pressure } = this;
    const dt = 1 / 24;
    // How infectious each area's air is, in the day: its own people, plus the commuters
    // coming in from elsewhere (and less its own who are away at work).
    for (let i = 0; i < n; i++) {
      const N = this.pop(i);
      let inf = I[i];
      for (const [j, c] of nb[i]) {
        const share = (c / 2) * AWAY * COUPLING; // half the link's commuters come this way
        inf += share * (I[j] / this.pop(j)) - share * (I[i] / N);
      }
      pressure[i] = Math.max(0, inf) / N; // as many leave as arrive, near enough
    }
    const sigma = 1 / INCUBATION, gamma = 1 / INFECTIOUS;
    for (let i = 0; i < n; i++) {
      if (E[i] + I[i] < 1 && this.reachedAt[i] < 0) {
        // No cases yet: does a commuter bring one home today?
        let expected = 0;
        for (const [j, c] of nb[i]) expected += BETA * dt * (c / 2) * AWAY * COUPLING * (I[j] / this.pop(j));
        if (expected > 0 && this.random() < 1 - Math.exp(-expected)) {
          // Which link it came along, in proportion to what each carries.
          let r = this.random() * expected, pick = nb[i][0];
          for (const l of nb[i]) { r -= BETA * dt * (l[1] / 2) * AWAY * COUPLING * (I[l[0]] / this.pop(l[0])); if (r <= 0) { pick = l; break; } }
          this.seed(i, pick[0], pick[2], pick[1]);
        }
        continue;
      }
      const infect = Math.min(S[i], BETA * dt * S[i] * pressure[i]);
      const turn = sigma * dt * E[i], recover = gamma * dt * I[i];
      S[i] -= infect; E[i] += infect - turn; I[i] += turn - recover; R[i] += recover;
    }
    this.hours++;
  }
}

import type { MapPack } from '../data/mapPack';
import { RoadGraph } from './roadGraph';
import { Rng } from './rng';

// Buses: each one runs its own route along the main roads, out to the far end and back,
// calling at a stop every few hundred metres. Where a bus is depends only on the clock, so
// nothing about the buses themselves needs saving; only who is on board does (Simulation).

/** Metres per game minute while driving (about 18 km/h). */
export const BUS_SPEED = 300;
/** Game minutes a bus waits at each stop. */
export const BUS_DWELL = 3;
/** Metres between stops. */
const STOP_GAP = 450;
/** Most people one bus carries. */
export const BUS_SEATS = 40;
/** Car speed in metres per game minute, and the shortest trip worth driving. */
export const CAR_SPEED = 320;
export const DRIVE_FROM = 400;
/** Shortest walk worth checking the buses for, in metres. */
export const BUS_FROM = 350;
/** Longest anyone waits at a stop before giving up and walking, in game minutes. */
export const GIVE_UP = 35;
/** How far the bus drives left of the road's centre line, and its door from the bus's middle (map metres). */
export const BUS_LANE = 2.2;
const DOOR_AHEAD = 6.6, DOOR_LEFT = 2.2;
/** Where people stand at a stop: this far left of the centre line, on the pavement. */
const KERB = 9.5;
/** How the person is getting about: on foot (or not travelling), car, bus or work van. */
export const Mode = { Foot: 0, Car: 1, Bus: 2, Van: 3 } as const;

export interface BusLine {
  /** Number on the front, for the person card ("on the 38"). */
  number: number;
  /** The route there, on the road centre line, and the distance to each point. */
  pts: Float32Array;
  cum: Float32Array;
  len: number;
  /** Stops in order round the loop (there and back): loop distance and position. */
  stopAt: Float32Array;
  stopX: Float32Array;
  stopY: Float32Array;
  /** Where people wait for each stop, on the pavement on the bus's side, and the stop's street. */
  kerbX: Float32Array;
  kerbY: Float32Array;
  stopName: string[];
  /** Street names at the two ends of the route. */
  fromName: string;
  toName: string;
  /** Game minutes for one full loop, and how far into it the bus was at minute 0. */
  cycle: number;
  phase: number;
}

export interface BusPose {
  x: number; y: number;
  /** Direction of travel, radians from east, anticlockwise. */
  heading: number;
  /** Stop it is standing at, or -1 while driving. */
  stop: number;
  /** Distance driven since minute 0, for turning the wheels. */
  odo: number;
}

export class BusNetwork {
  readonly lines: BusLine[] = [];

  constructor(pack: MapPack, seed: number) {
    const majors = pack.roads.filter((r) => r.kind === 'major');
    if (!majors.length) return;
    const g = new RoadGraph({ ...pack, roads: majors });
    const nodes: number[] = [];
    for (let n = 0; n < g.xs.length; n++) if (g.inMain[n]) nodes.push(n);
    if (nodes.length < 2) return;
    let length = 0;
    for (const r of majors) for (let i = 2; i < r.pts.length; i += 2) length += Math.hypot(r.pts[i] - r.pts[i - 2], r.pts[i + 1] - r.pts[i - 1]);
    // Each route has two buses, half a loop apart.
    const count = Math.round(Math.min(16, Math.max(3, length / 2200)));
    const rng = new Rng(seed ^ 0xb05b05);
    const used = new Set<number>();
    for (let b = 0, tries = 0; b < count && tries < count * 20; tries++) {
      const a = rng.pick(nodes), z = rng.pick(nodes);
      if (a === z || Math.hypot(g.xs[a] - g.xs[z], g.ys[a] - g.ys[z]) < 900) continue;
      const route = g.route(a, z, false);
      if (route.length < 2) continue;
      const pts = new Float32Array(route.length * 2), cum = new Float32Array(route.length);
      for (let i = 0; i < route.length; i++) {
        pts[i * 2] = g.xs[route[i]]; pts[i * 2 + 1] = g.ys[route[i]];
        if (i) cum[i] = cum[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
      }
      const len = cum[cum.length - 1];
      if (len < 700 || hasHairpin(pts)) continue;
      // Stops evenly along the way there, then the same stops on the way back.
      const n = Math.max(2, Math.round(len / STOP_GAP));
      const there: number[] = [];
      for (let k = 0; k <= n; k++) there.push((len * k) / n);
      const loop = [...there, ...there.slice(1, -1).reverse().map((s) => 2 * len - s)];
      const stopAt = Float32Array.from(loop), stopX = new Float32Array(loop.length), stopY = new Float32Array(loop.length);
      const kerbX = new Float32Array(loop.length), kerbY = new Float32Array(loop.length);
      const line: BusLine = {
        number: 0, pts, cum, len, stopAt, stopX, stopY, kerbX, kerbY, stopName: [], fromName: '', toName: '',
        cycle: (2 * len) / BUS_SPEED + loop.length * BUS_DWELL, phase: 0,
      };
      loop.forEach((s, k) => {
        const p = pointAt(line, s);
        stopX[k] = p[0]; stopY[k] = p[1];
        // At the ends of the line the bus pulls in facing the way it came.
        const h = s === 0 ? lookHeading(line, 2 * len) : s === len ? lookHeading(line, len) : lookHeading(line, s);
        kerbX[k] = p[0] - Math.sin(h) * KERB; kerbY[k] = p[1] + Math.cos(h) * KERB;
        line.stopName.push(streetNear(majors, p[0], p[1]));
      });
      line.fromName = line.stopName[0]; line.toName = line.stopName[n];
      line.phase = rng.next() * line.cycle;
      let num = rng.int(4, 399);
      while (used.has(num)) num++;
      used.add(num);
      line.number = num;
      this.lines.push(line, { ...line, phase: line.phase + line.cycle / 2 });
      b++;
    }
  }

  get count() { return this.lines.length; }

  /**
   * Where bus b is at game minute t. It pulls away from each stop, speeds up, and brakes into
   * the next (so the stop-to-stop times match the timetable), faces along the road a little
   * ahead and behind so it takes bends in a smooth curve at any game speed, and at each end
   * of the line turns round slowly while it waits.
   */
  pose(b: number, t: number, out: BusPose): BusPose {
    const L = this.lines[b];
    const whole = t + L.phase;
    const laps = Math.floor(whole / L.cycle);
    const tt = whole - laps * L.cycle;
    const K = L.stopAt.length, loop = 2 * L.len;
    let d = 0, stop = -1, turn = -1;
    for (let k = 0; k <= K; k++) {
      // Stop K is the start of the next lap.
      const at = k < K ? L.stopAt[k] : loop;
      const arrive = at / BUS_SPEED + k * BUS_DWELL;
      if (tt < arrive) {
        const from = L.stopAt[k - 1], leave = from / BUS_SPEED + (k - 1) * BUS_DWELL + BUS_DWELL;
        const u = Math.min(1, Math.max(0, (tt - leave) / ((at - from) / BUS_SPEED)));
        d = from + (at - from) * u * u * (3 - 2 * u);
        break;
      }
      if (k < K && tt < arrive + BUS_DWELL) {
        d = at; stop = k;
        // At either end of the line: turn round over the wait.
        if (at === 0 || at === L.len) turn = (tt - arrive) / BUS_DWELL;
        break;
      }
      if (k === K) d = loop;
    }
    if (d >= loop) d -= loop;
    const p = pointAt(L, d);
    let heading: number;
    if (turn >= 0) {
      // Arriving: the way it came in; leaving: the opposite way, swung round smoothly.
      // The way it was facing as it pulled in (the same look along the road as when driving).
      const end = d === 0 ? loop : d;
      const a = pointAt(L, end - 20), z = pointAt(L, end);
      const arriving = Math.atan2(z[1] - a[1], z[0] - a[0]);
      heading = arriving + Math.PI * turn * turn * (3 - 2 * turn);
    } else {
      heading = lookHeading(L, d);
    }
    out.x = p[0]; out.y = p[1]; out.heading = heading; out.stop = stop; out.odo = laps * loop + d;
    return out;
  }

  /** Where the doors are on a bus at this pose (map metres): front left, on the kerb side. */
  door(pose: BusPose): [number, number] {
    const h = pose.heading, left = BUS_LANE + DOOR_LEFT;
    return [pose.x + Math.cos(h) * DOOR_AHEAD - Math.sin(h) * left, pose.y + Math.sin(h) * DOOR_AHEAD + Math.cos(h) * left];
  }

  /** The stop bus b calls at next (or is standing at). */
  nextStop(b: number, pose: BusPose): number {
    if (pose.stop >= 0) return pose.stop;
    const L = this.lines[b], loop = 2 * L.len;
    const d = ((pose.odo % loop) + loop) % loop;
    for (let k = 0; k < L.stopAt.length; k++) if (L.stopAt[k] > d) return k;
    return 0;
  }

  /** Game minutes until bus b next stands at stop k (0 if it is there now). */
  waitFor(b: number, k: number, t: number): number {
    const L = this.lines[b];
    const tt = ((t + L.phase) % L.cycle + L.cycle) % L.cycle;
    const arrive = L.stopAt[k] / BUS_SPEED + k * BUS_DWELL;
    if (tt >= arrive && tt < arrive + BUS_DWELL) return 0;
    return ((arrive - tt) % L.cycle + L.cycle) % L.cycle;
  }

  /**
   * The quickest bus from (sx, sy) to (ex, ey) leaving now, if it beats walking: walk to the
   * stop, wait, ride, walk on. Returns [bus, board stop, alight stop, minutes] or null.
   */
  plan(sx: number, sy: number, ex: number, ey: number, walk: number, t: number): [number, number, number, number] | null {
    let best: [number, number, number, number] | null = null;
    for (let b = 0; b < this.lines.length; b++) {
      const L = this.lines[b];
      // The nearest stop on this route, if it is a short walk away.
      let k = -1, kd = 500;
      for (let j = 0; j < L.stopX.length; j++) {
        const d = Math.hypot(L.stopX[j] - sx, L.stopY[j] - sy);
        if (d < kd) { kd = d; k = j; }
      }
      if (k < 0) continue;
      const toStop = kd / walk;
      let wait = this.waitFor(b, k, t + toStop);
      if (wait > GIVE_UP) continue;
      const [j, rest] = this.bestAlight(b, k, ex, ey, walk);
      if (j < 0) continue;
      const total = toStop + wait + rest;
      if (!best || total < best[3]) best = [b, k, j, total];
    }
    return best;
  }

  /**
   * Best stop to get off at for somewhere (x, y), boarding at stop `from`: the one that gets
   * them there soonest, counting the ride and the walk after. Returns [stop, minutes].
   */
  bestAlight(b: number, from: number, x: number, y: number, walk: number): [number, number] {
    const L = this.lines[b], K = L.stopAt.length;
    let best = -1, bestT = Infinity;
    for (let j = 1; j < K; j++) {
      const k = (from + j) % K;
      const ride = ((L.stopAt[k] - L.stopAt[from] + 2 * L.len) % (2 * L.len)) / BUS_SPEED + j * BUS_DWELL;
      const t = ride + Math.hypot(L.stopX[k] - x, L.stopY[k] - y) / walk;
      if (t < bestT) { bestT = t; best = k; }
    }
    return [best, bestT];
  }
}

/** Point on a line's loop at loop distance d: [x, y, heading]. Past the far end it is on the way back. */
function pointAt(L: BusLine, d: number): [number, number, number] {
  const back = d > L.len;
  const s = back ? 2 * L.len - d : d;
  const { cum, pts } = L;
  let lo = 0, hi = cum.length - 2;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid - 1; }
  const a = lo, seg = cum[a + 1] - cum[a];
  const f = seg > 0 ? Math.min(1, Math.max(0, (s - cum[a]) / seg)) : 0;
  const dx = pts[a * 2 + 2] - pts[a * 2], dy = pts[a * 2 + 3] - pts[a * 2 + 1];
  const h = Math.atan2(dy, dx);
  return [pts[a * 2] + dx * f, pts[a * 2 + 1] + dy * f, back ? h + Math.PI : h];
}

/** Does a route double back on itself anywhere (a turn sharper than about 110 degrees)? Buses do not. */
function hasHairpin(pts: Float32Array): boolean {
  let px = 0, py = 0, have = false;
  for (let i = 2; i < pts.length; i += 2) {
    const dx = pts[i] - pts[i - 2], dy = pts[i + 1] - pts[i - 1], l = Math.hypot(dx, dy);
    if (l < 1) continue;
    const ux = dx / l, uy = dy / l;
    if (have && ux * px + uy * py < -0.34) return true;
    px = ux; py = uy; have = true;
  }
  return false;
}

/** Direction along the road at loop distance d, looking 20 m behind and ahead on the same leg. */
function lookHeading(L: BusLine, d: number): number {
  const loop = 2 * L.len;
  const lo = d <= L.len ? 0 : L.len, hi = d <= L.len ? L.len : loop;
  const a = pointAt(L, Math.max(lo, d - 20)), z = pointAt(L, Math.min(hi, d + 20));
  return Math.hypot(z[0] - a[0], z[1] - a[1]) > 0.5 ? Math.atan2(z[1] - a[1], z[0] - a[0]) : pointAt(L, d)[2];
}

/** Name of the nearest named main road to a point, for stop and route names. */
function streetNear(roads: { pts: number[]; name?: string }[], x: number, y: number): string {
  let best = '', bd = 80 * 80;
  for (const r of roads) {
    if (!r.name) continue;
    for (let i = 0; i < r.pts.length; i += 2) {
      const d = (r.pts[i] - x) ** 2 + (r.pts[i + 1] - y) ** 2;
      if (d < bd) { bd = d; best = r.name; }
    }
  }
  return best || 'the main road';
}

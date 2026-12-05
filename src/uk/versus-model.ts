// Two strains fighting over the UK: the head-to-head version of model.ts. Both strains draw on
// the same healthy people in every council area; whoever reaches a place first and grows
// fastest gets most of it. Having had one strain gives some protection against the other.
//
// Each player evolves their strain with Ryan's skill tree (uk-skills.ts), fresh every game.
// The country fights back against both: an area where enough cases are noticed locks down
// (which slows both strains there), and the more of a strain is noticed, the sooner a
// vaccine against it arrives. It travels with commuters, on domestic flights between the
// real airports, and (with the Animals branch) to nearby areas. Plain numbers only: this
// runs on the game server.

import type { UkData } from './model';
import { AIRPORTS, kmOf, routes, type Route } from './airports';
import { fxOf, reachable, UK_SKILLS, type Fx } from './uk-skills';
import { SKILLS } from '../sim/skills';

export type Side = 0 | 1;
export const SIDE_NAMES = ['Red', 'Teal'] as const;

const BETA = 1, INCUBATION = 1.5, INFECTIOUS = 4, AWAY = 0.5, COUPLING = 0.0035;
/** Flights carry it less readily than the census numbers alone would say (slower jumps). */
const AIR = 0.45;
/** How much having had one strain protects against the other. */
const CROSS = 0.8;
/** Areas of at least this many people count as big places (Crowds and the like). */
const BIG = 250000;
/** How strongly animals carry it to nearby areas (per day, per share infectious nearby). */
const NEAR_RATE = 25;
/** Noticed cases (share of an area ill now) that bring on a lockdown, and what gets through one. */
const LOCK_AT = 0.002, LOCK_LOCAL = 0.4, LOCK_TRAVEL = 0.3;
/** Points each player starts with, and the game's length in days. */
export const START_POINTS = 8;
export const GAME_DAYS = 120;

/** Sabotage cards: drawn over time (no points), up to three in hand. */
export interface Card { id: string; name: string; desc: string; target: boolean }
export const CARDS: Card[] = [
  { id: 'tipoff', name: 'Tip-off', target: true, desc: 'Report their cases in one of their areas: it locks down for 7 days.' },
  { id: 'muscle', name: 'Muscle in', target: true, desc: 'In an area where you both have cases, your strain takes 40% of theirs.' },
  { id: 'ground', name: 'Grounded', target: false, desc: "Their strain can't board a plane anywhere for 3 days." },
  { id: 'travelban', name: 'Travel ban', target: false, desc: 'For 3 days their strain reaches new areas a third as often, by road, rail or air.' },
  { id: 'rumour', name: 'Scare story', target: false, desc: 'The papers say their strain is deadly: for 5 days twice as many of their cases are noticed, so their areas lock down sooner.' },
  { id: 'leak', name: 'Leaked sample', target: false, desc: 'Send a sample of theirs to the labs: their vaccine jumps 12 points.' },
  { id: 'strike', name: 'Lab strike', target: false, desc: 'Research on the vaccine against you stops for 6 days.' },
  { id: 'coverup', name: 'Cover-up', target: false, desc: 'Keep it in play: the next card they use against you does nothing.' },
];
/** Hours between new cards, and the most a hand holds. */
const DRAW_EVERY = 96, HAND = 3;

/** Things that turn up on the map; whoever clicks first gets them. */
export type EventKind = 'festival' | 'hotspot' | 'flight' | 'lab';
export const EVENT_INFO: Record<EventKind, { name: string; desc: string }> = {
  festival: { name: 'Festival', desc: 'Thousands packed in: claim it and 400 people here catch your strain.' },
  hotspot: { name: 'Mutation hotspot', desc: 'Claim it for 6 points.' },
  flight: { name: 'Packed flight', desc: 'Get a carrier on board: 300 people catch your strain where it lands.' },
  lab: { name: 'Vaccine lab', desc: 'Break in: research on the vaccine against you loses 15 points.' },
};
export interface MapEvent { id: number; kind: EventKind; area: number; route: number; until: number; by: Side | -1 }
/** Event lifetime in hours, and the gap between events. */
const EVENT_LIFE = 48, EVENT_GAP: [number, number] = [26, 50];
const LAB_CITIES = ['Oxford', 'Cambridge', 'Manchester', 'City of Edinburgh', 'Glasgow City', 'Birmingham', 'Bristol', 'Leeds', 'Newcastle upon Tyne', 'Cardiff', 'Camden', 'Nottingham', 'Sheffield', 'Southampton', 'Belfast'];

/** Cities worth holding: points for whoever has had most cases there. Capitals pay double. */
export const CITIES: [string, string, boolean][] = [
  ['Westminster & City of London', 'London', true], ['City of Edinburgh', 'Edinburgh', true], ['Cardiff', 'Cardiff', true], ['Belfast', 'Belfast', true],
  ['Birmingham', 'Birmingham', false], ['Manchester', 'Manchester', false], ['Glasgow City', 'Glasgow', false], ['Leeds', 'Leeds', false],
  ['Liverpool', 'Liverpool', false], ['Bristol', 'Bristol', false], ['Newcastle upon Tyne', 'Newcastle', false], ['Sheffield', 'Sheffield', false],
];
export interface City { area: number; name: string; capital: boolean; holder: Side | -1 }

/** Street actions on one person, in one area, once a day each. */
export const STREET = {
  pub: { name: 'Take them to the pub', cost: 2, desc: 'A crowded night out: 150 people here catch your strain.' },
  report: { name: 'Report them to a GP', cost: 2, desc: "Contact tracers find a quarter of your rival's cases here." },
} as const;
export type StreetAct = keyof typeof STREET;

/** Something one player did (a card, an event claimed, a street action), for the news. */
export interface Move { side: Side; id: string; area: number; day: number; blocked?: boolean }

/** How it reached an area: by commuters, by plane, or by animals from nearby. */
export type Via = 'commute' | 'air' | 'animals';
/** A first case in an area: which strain, where, from where, and how. */
export interface Reach { side: Side; day: number; area: number; from: number; link: number; commuters: number; via: Via; route: number }
/** A flight carrying someone with a strain. */
export interface Flight { side: Side; route: number; back: boolean; depart: number; land: number }
/** The person a player picked to start their strain. */
export interface Zero { name: string; area: number; x: number; y: number }

export interface StrainState {
  placed: boolean;
  zero: Zero | null;
  points: number;
  owned: string[];
  /** Vaccine research against this strain (0-100), and the share vaccinated once it is done. */
  vaccine: number; vaccinated: number;
  /** Areas held now (more active cases there than the rival), and the people in them. */
  held: number; heldPop: number;
  /** Territory score: millions of people held, added up day by day. */
  score: number;
  caught: number; active: number; deaths: number;
  /** Sabotage cards in hand, and whether a Cover-up is waiting. */
  hand: string[]; shield: boolean;
  /** Game hour each effect on this strain runs out (grounded, travelban, rumour, strike). */
  until: Record<string, number>;
  /** Game hour this player can next act on the street in each area. */
  street: Record<number, number>;
  /** Cities held now. */
  cities: number;
}

export class VersusModel {
  readonly n: number;
  readonly S: Float64Array;
  /** Per strain: incubating, infectious, recovered. */
  readonly E: [Float64Array, Float64Array]; readonly I: [Float64Array, Float64Array]; readonly R: [Float64Array, Float64Array];
  readonly reachedAt: [Float64Array, Float64Array];
  readonly reached: Reach[] = [];
  readonly strains: [StrainState, StrainState];
  /** Game hour each area's lockdown ends (0 if never). */
  readonly lockUntil: Float64Array;
  readonly routes: Route[];
  /** The area each airport is in, and the areas it serves (within 35 km), weighted by people. */
  readonly airportArea: number[];
  private readonly catchment: [number, number][][];
  /** Every flight that has carried a strain, in order of take-off. */
  readonly flights: Flight[] = [];
  /** The ones still in the air. */
  private aloft: Flight[] = [];
  /** What the players did, in order. */
  readonly moves: Move[] = [];
  /** Events on the map (the last few, claimed or not). */
  events: MapEvent[] = [];
  private nextEvent = 20;
  private eventId = 0;
  readonly cities: City[];
  private readonly bigAreas: number[];
  private readonly labAreas: number[];
  hours = 0;
  speed = 0;
  winner: Side | 'draw' | null = null;
  private readonly nb: [number, number, number][][];
  /** Areas within 60 km of each: [area, km]. */
  private readonly nearby: [number, number][][];
  private readonly pressure = [new Float64Array(0), new Float64Array(0)];
  private fx: [Fx, Fx] = [fxOf([]), fxOf([])];
  private lastDay = 0;
  private readonly illBank = [0, 0];
  private readonly deathBank = [0, 0];
  private readonly lastCaught = [0, 0];
  private readonly areaBank = [0, 0];

  constructor(readonly data: UkData, private readonly random = Math.random) {
    const n = (this.n = data.areas.length);
    this.S = Float64Array.from(data.areas, (a) => a.pop);
    const z = () => new Float64Array(n);
    this.E = [z(), z()]; this.I = [z(), z()]; this.R = [z(), z()];
    this.reachedAt = [z().fill(-1), z().fill(-1)];
    this.pressure = [z(), z()];
    this.lockUntil = z();
    const blank = (): StrainState => ({ placed: false, zero: null, points: START_POINTS, owned: [], vaccine: 0, vaccinated: 0, held: 0, heldPop: 0, score: 0, caught: 0, active: 0, deaths: 0, hand: [], shield: false, until: {}, street: {}, cities: 0 });
    this.strains = [blank(), blank()];
    this.nb = data.areas.map(() => []);
    data.links.forEach(([i, j, c], k) => { this.nb[i].push([j, c, k]); this.nb[j].push([i, c, k]); });
    const A = data.areas;
    this.nearby = A.map((a, i) => A.map((b, j) => [j, Math.hypot(a.x - b.x, a.y - b.y)] as [number, number]).filter(([j, d]) => j !== i && d < 60));
    this.routes = routes();
    this.airportArea = AIRPORTS.map((p) => areaAt(data, ...kmOf(p.lat, p.lon)));
    this.catchment = AIRPORTS.map((p, k) => {
      const [x, y] = kmOf(p.lat, p.lon);
      const near = A.map((a, j) => [j, Math.hypot(a.x - x, a.y - y)] as [number, number]).filter(([, d]) => d < 35).map(([j]) => [j, A[j].pop] as [number, number]);
      const own = this.airportArea[k];
      if (!near.some(([j]) => j === own)) near.push([own, A[own].pop]);
      return near;
    });
    const named = (n: string) => A.findIndex((a) => a.name === n);
    this.cities = CITIES.map(([n, name, capital]) => ({ area: named(n), name, capital, holder: -1 as const })).filter((c) => c.area >= 0);
    this.bigAreas = A.map((_, i) => i).filter((i) => A[i].pop >= 150000);
    this.labAreas = LAB_CITIES.map(named).filter((i) => i >= 0);
    for (const s of this.strains) { s.hand = [this.draw(), this.draw()]; s.until.nextCard = DRAW_EVERY; }
  }

  private draw() { return CARDS[Math.floor(this.random() * CARDS.length)].id; }
  private active(k: Side, i: number) { return this.E[k][i] + this.I[k][i]; }
  private add(k: Side, i: number, n: number) {
    const take = Math.min(n, this.S[i]);
    this.S[i] -= take; this.E[k][i] += take;
    if (this.reachedAt[k][i] < 0) { this.reachedAt[k][i] = this.day; this.reached.push({ side: k, day: this.day, area: i, from: -1, link: -1, commuters: 0, via: 'commute', route: -1 }); }
  }
  private on(k: Side, effect: string) { return (this.strains[k].until[effect] ?? 0) > this.hours; }
  /** How readily strain k jumps to new areas now (a Travel ban cuts it). */
  private travel(k: Side) { return this.on(k, 'travelban') ? 0.33 : 1; }
  /** How much of strain k's illness is noticed (a Scare story doubles it). */
  private noticedBy(k: Side) { return this.fx[k].seen * this.fx[k].hide * (this.on(k, 'rumour') ? 2 : 1); }

  /** Why strain k cannot play this card from its hand now (on area i, for a targeted card), or null. */
  whyNotPlay(k: Side, slot: number, i: number): string | null {
    const s = this.strains[k], o = (1 - k) as Side, id = s.hand[slot];
    const c = CARDS.find((x) => x.id === id);
    if (!c) return 'No card there';
    if (!this.started) return 'The game has not started';
    if (this.winner !== null) return 'The game is over';
    if (id === 'coverup' && s.shield) return 'You already have a cover-up waiting';
    if (!c.target) return null;
    if (!(i >= 0 && i < this.n) || this.active(o, i) < 1) return 'Pick one of their areas';
    if (id === 'tipoff' && this.lockUntil[i] > this.hours) return 'Already locked down';
    if (id === 'muscle' && this.active(k, i) < 1) return 'You need cases there too';
    return null;
  }

  /** Play a sabotage card. Returns why not, or null. */
  play(k: Side, slot: number, i: number): string | null {
    const why = this.whyNotPlay(k, slot, i);
    if (why) return why;
    const s = this.strains[k], o = (1 - k) as Side, r = this.strains[o], id = s.hand[slot];
    s.hand.splice(slot, 1);
    const area = CARDS.find((c) => c.id === id)!.target ? i : -1;
    const against = id !== 'coverup' && id !== 'strike';
    if (against && r.shield) { r.shield = false; this.moves.push({ side: k, id, area, day: this.day, blocked: true }); return null; }
    if (id === 'tipoff') this.lockUntil[i] = this.hours + 24 * 7;
    if (id === 'muscle') { const e = this.E[o][i] * 0.4, inf = this.I[o][i] * 0.4; this.E[o][i] -= e; this.I[o][i] -= inf; this.E[k][i] += e; this.I[k][i] += inf; }
    if (id === 'ground') r.until.grounded = this.hours + 72;
    if (id === 'travelban') r.until.travelban = this.hours + 72;
    if (id === 'rumour') r.until.rumour = this.hours + 120;
    if (id === 'leak') r.vaccine = Math.min(100, r.vaccine + 12);
    if (id === 'strike') s.until.strike = this.hours + 144;
    if (id === 'coverup') s.shield = true;
    this.moves.push({ side: k, id, area, day: this.day });
    return null;
  }

  /** Claim an event on the map: first to click gets it. Returns why not, or null. */
  claim(k: Side, eventId: number): string | null {
    const e = this.events.find((x) => x.id === eventId);
    if (!e || e.until <= this.hours) return 'Too late: it has gone';
    if (e.by !== -1) return e.by === k ? 'Already yours' : `${SIDE_NAMES[e.by]} got there first`;
    if (!this.started || this.winner !== null) return 'Not now';
    e.by = k;
    if (e.kind === 'festival') this.add(k, e.area, 400);
    if (e.kind === 'flight') this.add(k, e.area, 300);
    if (e.kind === 'hotspot') this.strains[k].points += 6;
    if (e.kind === 'lab') this.strains[k].vaccine = Math.max(0, this.strains[k].vaccine - 15);
    this.moves.push({ side: k, id: `event:${e.kind}`, area: e.area, day: this.day });
    return null;
  }

  /** Why strain k cannot do this to a person in area i now, or null. */
  whyNotStreet(k: Side, act: string, i: number): string | null {
    const a = STREET[act as StreetAct];
    if (!a) return 'Not something you can do';
    const s = this.strains[k], o = (1 - k) as Side;
    if (!this.started || this.winner !== null) return 'Not now';
    if (!(i >= 0 && i < this.n)) return 'Not a place';
    if ((s.street[i] ?? 0) > this.hours) return `You can act here again in ${Math.ceil((s.street[i] - this.hours) / 24)} day`;
    if (s.points < a.cost) return `Needs ${a.cost - s.points} more points`;
    if (act === 'pub' && this.active(k, i) < 1) return 'Your strain is not here yet';
    if (act === 'report' && this.active(o, i) < 1) return 'Their strain is not here';
    return null;
  }

  /** Act on someone in the street. Returns why not, or null. */
  street(k: Side, act: string, i: number): string | null {
    const why = this.whyNotStreet(k, act, i);
    if (why) return why;
    const s = this.strains[k], o = (1 - k) as Side;
    s.points -= STREET[act as StreetAct].cost;
    s.street[i] = this.hours + 24;
    if (act === 'pub') this.add(k, i, 150);
    if (act === 'report') { this.E[o][i] *= 0.75; this.I[o][i] *= 0.75; }
    this.moves.push({ side: k, id: `street:${act}`, area: i, day: this.day });
    return null;
  }

  /** New events now and then, cards dealt, and old events cleared away. */
  private happenings() {
    if (this.hours >= this.nextEvent) {
      this.nextEvent = this.hours + EVENT_GAP[0] + this.random() * (EVENT_GAP[1] - EVENT_GAP[0]);
      const roll = this.random(), pick = <T,>(xs: T[]) => xs[Math.floor(this.random() * xs.length)];
      let kind: EventKind = roll < 0.35 ? 'festival' : roll < 0.6 ? 'hotspot' : roll < 0.8 ? 'flight' : 'lab';
      let area = -1, route = -1;
      if (kind === 'festival') area = pick(this.bigAreas);
      else if (kind === 'lab') area = pick(this.labAreas);
      else if (kind === 'flight') { route = Math.floor(this.random() * this.routes.length); area = this.airportArea[this.routes[route].b]; }
      else area = Math.floor(this.random() * this.n);
      if (area < 0) { kind = 'hotspot'; area = Math.floor(this.random() * this.n); }
      this.events.push({ id: ++this.eventId, kind, area, route, until: this.hours + EVENT_LIFE, by: -1 });
      if (this.events.length > 12) this.events.shift();
    }
    for (const s of this.strains) {
      if (this.hours >= (s.until.nextCard ?? 0)) { s.until.nextCard = this.hours + DRAW_EVERY; if (s.hand.length < HAND) s.hand.push(this.draw()); }
    }
  }

  get day() { return this.hours / 24; }
  pop(i: number) { return this.data.areas[i].pop; }
  get started() { return this.strains[0].placed && this.strains[1].placed; }

  /** Patient zero for one side. Returns why not, or null. The clock starts once both have picked. */
  place(k: Side, area: number, zero?: { name?: unknown; x?: unknown; y?: unknown }): string | null {
    if (this.strains[k].placed) return 'Already placed';
    if (this.winner !== null) return 'The game is over';
    if (!(area >= 0 && area < this.n)) return 'Not a place';
    if (this.E[1 - k][area] + this.I[1 - k][area] > 0) return 'Your rival is already there';
    const s = this.strains[k];
    s.placed = true;
    const x = Number(zero?.x), y = Number(zero?.y);
    s.zero = { name: String(zero?.name ?? 'Someone').slice(0, 40), area, x: Number.isFinite(x) ? x : this.data.areas[area].x, y: Number.isFinite(y) ? y : this.data.areas[area].y };
    this.seed(k, area, -1, -1, 0, 'commute', -1);
    if (this.started && this.speed === 0) this.speed = 1;
    return null;
  }

  /** Why strain k cannot evolve this skill now, or null. */
  whyNot(k: Side, id: string): string | null {
    const e = SKILLS.get(id);
    if (!e || !UK_SKILLS[id]) return 'Unknown skill';
    const s = this.strains[k], owned = new Set(s.owned);
    if (owned.has(id)) return 'Already evolved';
    if (!s.placed) return 'Pick your patient zero first';
    if (this.winner !== null) return 'The game is over';
    if (!reachable(id, owned)) return 'Needs a skill before it';
    if (s.points < e.skill.cost) return `Needs ${e.skill.cost - s.points} more points`;
    return null;
  }

  /** Evolve a skill. Returns why not, or null. */
  buy(k: Side, id: string): string | null {
    const why = this.whyNot(k, id);
    if (why) return why;
    const s = this.strains[k];
    s.points -= SKILLS.get(id)!.skill.cost;
    s.owned.push(id);
    const before = this.fx[k].knock;
    this.fx[k] = fxOf(s.owned);
    s.vaccine = Math.max(0, s.vaccine - (this.fx[k].knock - before));
    return null;
  }

  private seed(k: Side, i: number, from: number, link: number, commuters: number, via: Via, route: number) {
    const take = Math.min(1, this.S[i]);
    this.S[i] -= take; this.E[k][i] += take;
    this.reachedAt[k][i] = this.day;
    this.reached.push({ side: k, day: this.day, area: i, from, link, commuters, via, route });
    if (from >= 0) this.areaBank[k] += 1 / 3; // a point for every three new areas
  }

  advance(hours: number) {
    for (let h = 0; h < hours && this.winner === null; h++) this.step();
  }

  /** How much of strain k's spread gets through in area i (lockdowns). */
  private open(k: Side, i: number, base: number) { return this.lockUntil[i] > this.hours ? Math.min(1, base + this.fx[k].lockLeak) : 1; }

  private step() {
    const { n, S, E, I, R, nb } = this;
    const dt = 1 / 24, sigma = 1 / INCUBATION, gamma = 1 / INFECTIOUS;
    const placed = [this.strains[0].placed, this.strains[1].placed];
    // How infectious each area's air is for each strain: its own people, plus commuters in.
    for (const k of [0, 1] as Side[]) {
      if (!placed[k]) continue;
      const P = this.pressure[k], Ik = I[k], ck = COUPLING * this.fx[k].commute * this.travel(k);
      for (let i = 0; i < n; i++) {
        let inf = Ik[i];
        const gi = this.open(k, i, LOCK_TRAVEL);
        for (const [j, c] of nb[i]) if (Ik[j] > 0) inf += (c / 2) * AWAY * ck * gi * this.open(k, j, LOCK_TRAVEL) * (Ik[j] / this.pop(j));
        P[i] = inf / this.pop(i);
      }
    }
    for (let i = 0; i < n; i++) {
      const N = this.pop(i);
      // Areas a strain has not reached yet: do commuters or animals bring it in today?
      for (const k of [0, 1] as Side[]) {
        if (!placed[k] || this.reachedAt[k][i] >= 0 || S[i] < 1) continue;
        const f = this.fx[k], b = this.beta(k, i), ck = COUPLING * f.commute * this.travel(k) * this.open(k, i, LOCK_TRAVEL);
        let expected = 0;
        for (const [j, c] of nb[i]) expected += b * dt * (c / 2) * AWAY * ck * this.open(k, j, LOCK_TRAVEL) * (I[k][j] / this.pop(j));
        if (expected > 0 && this.random() < 1 - Math.exp(-expected)) {
          let r = this.random() * expected, pick = nb[i][0];
          for (const l of nb[i]) { r -= b * dt * (l[1] / 2) * AWAY * ck * this.open(k, l[0], LOCK_TRAVEL) * (I[k][l[0]] / this.pop(l[0])); if (r <= 0) { pick = l; break; } }
          this.seed(k, i, pick[0], pick[2], pick[1], 'commute', -1);
          continue;
        }
        if (f.nearKm > 0) {
          let near = 0, from = -1, best = 0;
          for (const [j, d] of this.nearby[i]) if (d <= f.nearKm && I[k][j] > 0) { const v = I[k][j] / this.pop(j); near += v; if (v > best) { best = v; from = j; } }
          if (near > 0 && this.random() < 1 - Math.exp(-NEAR_RATE * f.near * near * dt)) this.seed(k, i, from, -1, 0, 'animals', -1);
        }
      }
      // Both strains draw on the same healthy people; if they would take more than there are,
      // they share what there is in proportion.
      const want = [0, 0];
      for (const k of [0, 1] as Side[]) {
        if (this.reachedAt[k][i] < 0) continue;
        const f = this.fx[k], vac = 1 - this.strains[k].vaccinated;
        want[k] = (this.beta(k, i) * dt * this.pressure[k][i] + f.water * dt) * S[i] * vac;
      }
      const scale = want[0] + want[1] > S[i] ? S[i] / (want[0] + want[1]) : 1;
      S[i] -= (want[0] + want[1]) * scale;
      for (const k of [0, 1] as Side[]) {
        if (this.reachedAt[k][i] < 0) continue;
        const o = (1 - k) as Side;
        // People who had the rival strain, not fully protected.
        const again = Math.min(R[o][i], this.beta(k, i) * dt * R[o][i] * (1 - CROSS) * this.pressure[k][i]);
        R[o][i] -= again;
        E[k][i] += want[k] * scale + again;
      }
      for (const k of [0, 1] as Side[]) {
        if (this.reachedAt[k][i] < 0) continue;
        const turn = sigma * dt * E[k][i], recover = gamma * dt * I[k][i];
        E[k][i] -= turn; I[k][i] += turn - recover; R[k][i] += recover;
        const died = recover * this.fx[k].seen * this.fx[k].deaths;
        this.strains[k].deaths += died; this.deathBank[k] += died;
        if (E[k][i] + I[k][i] < 0.05) { R[k][i] += E[k][i] + I[k][i]; E[k][i] = 0; I[k][i] = 0; }
      }
      // Noticed cases bring on a lockdown (once a day is enough to check).
      if (this.hours % 24 === 0 && this.lockUntil[i] <= this.hours) {
        for (const k of [0, 1] as Side[]) {
          const f = this.fx[k];
          if (I[k][i] * this.noticedBy(k) >= LOCK_AT * f.lockAt * N) { this.lockUntil[i] = this.hours + 24 * f.lockDays; break; }
        }
      }
    }
    this.fly();
    if (this.started) this.happenings();
    this.hours++;
    this.tally();
  }

  /** Strain k's spread in area i: its skills, big places, and the ill who stay home. */
  private beta(k: Side, i: number) {
    const f = this.fx[k];
    const home = 1 - f.seen * (1 - f.goOut) * 0.6;
    return BETA * f.local * (this.pop(i) >= BIG ? f.crowd : 1) * home * this.open(k, i, LOCK_LOCAL);
  }

  /** This hour's departures; anyone infectious in an airport's catchment may be on board. */
  private fly() {
    const hod = this.hours % 24;
    this.routes.forEach((r, ri) => {
      for (const t of r.times) {
        if (Math.floor(t) !== hod) continue;
        for (const back of [false, true]) {
          const from = back ? r.b : r.a;
          for (const k of [0, 1] as Side[]) {
            if (!this.strains[k].placed || this.on(k, 'grounded')) continue;
            let ill = 0, all = 0;
            for (const [j, w] of this.catchment[from]) { ill += this.I[k][j]; all += w; }
            if (!ill) continue;
            const lambda = r.seats * AIR * this.fx[k].air * this.travel(k) * (ill / all) * this.open(k, this.airportArea[from], LOCK_TRAVEL);
            if (this.random() < 1 - Math.exp(-lambda)) {
              const depart = this.hours + (t - Math.floor(t));
              const fl = { side: k, route: ri, back, depart, land: depart + r.hours };
              this.flights.push(fl); this.aloft.push(fl);
            }
          }
        }
      }
    });
    // Landings: it starts where the plane comes down.
    for (const f of this.aloft) {
      if (f.land > this.hours + 1) continue;
      const r = this.routes[f.route], to = this.airportArea[f.back ? r.a : r.b], from = this.airportArea[f.back ? r.b : r.a];
      if (this.reachedAt[f.side][to] < 0) this.seed(f.side, to, from, -1, 0, 'air', f.route);
      else { const take = Math.min(1, this.S[to]); this.S[to] -= take; this.E[f.side][to] += take; }
    }
    this.aloft = this.aloft.filter((f) => f.land > this.hours + 1);
  }

  /** Who holds what, the daily score, points and vaccines, and whether the game is over. */
  private tally() {
    const st = this.strains;
    for (const s of st) { s.held = 0; s.heldPop = 0; s.caught = 0; s.active = 0; }
    let noticed = [0, 0];
    for (let i = 0; i < this.n; i++) {
      const a0 = this.E[0][i] + this.I[0][i], a1 = this.E[1][i] + this.I[1][i];
      st[0].caught += a0 + this.R[0][i]; st[1].caught += a1 + this.R[1][i];
      st[0].active += a0; st[1].active += a1;
      noticed[0] += this.I[0][i]; noticed[1] += this.I[1][i];
      if (Math.max(a0, a1) < 0.5) continue;
      const k = a0 > a1 ? 0 : 1;
      st[k].held++; st[k].heldPop += this.pop(i);
    }
    noticed = noticed.map((v, k) => v * this.noticedBy(k as Side));
    const day = Math.floor(this.day);
    if (day > this.lastDay) {
      this.lastDay = day;
      st.forEach((s, k) => {
        if (!s.placed) return;
        const f = this.fx[k];
        s.score += s.heldPop / 1e6;
        // Points: one every other day, plus what Symptoms skills earn from the ill and the dead.
        if (day % 2 === 0) s.points += 1;
        this.illBank[k] += f.illPoints * (s.caught - this.lastCaught[k]) / 20000;
        this.lastCaught[k] = s.caught;
        const whole = Math.floor(this.illBank[k]) + Math.floor(this.deathBank[k] / 20000) + Math.floor(this.areaBank[k] + 1e-9);
        s.points += whole;
        this.illBank[k] -= Math.floor(this.illBank[k]); this.deathBank[k] %= 20000; this.areaBank[k] -= Math.floor(this.areaBank[k] + 1e-9);
        // The vaccine: slow research from the start, faster the more of it is noticed and the
        // more it kills. Once it is ready, a share of the healthy is protected each day.
        if (this.on(k as Side, 'strike')) { /* research stopped */ } else if (s.vaccine < 100) s.vaccine = Math.min(100, s.vaccine + f.vaccine * (0.3 + f.vaxPressure * (noticed[k] / 1e6 * 4 + s.deaths / 2e5)));
        else s.vaccinated = Math.min(0.9, s.vaccinated + 0.015);
      });
      // Cities: held by whoever has had most cases there; a point every four days each, every two for a capital.
      for (const s of st) s.cities = 0;
      for (const c of this.cities) {
        const had = [0, 1].map((k) => this.active(k as Side, c.area) + this.R[k][c.area]);
        c.holder = Math.max(had[0], had[1]) < this.pop(c.area) * 0.005 ? -1 : had[0] >= had[1] ? 0 : 1;
        if (c.holder !== -1) { st[c.holder].cities++; this.areaBank[c.holder] += c.capital ? 0.5 : 0.25; }
      }
      // Wiped out: a strain that has started and has no cases left anywhere loses.
      const out = st.map((s) => s.placed && this.day > 3 && s.active < 0.5);
      if (out[0] && out[1]) this.winner = 'draw';
      else if (out[0] && st[1].placed) this.winner = 1;
      else if (out[1] && st[0].placed) this.winner = 0;
      else if (this.day >= GAME_DAYS) this.winner = st[0].score === st[1].score ? 'draw' : st[0].score > st[1].score ? 0 : 1;
      if (this.winner !== null) this.speed = 0;
    }
  }
}

/** The council area a point (map km) is in: inside its outline, else the nearest. */
export function areaAt(data: UkData, x: number, y: number): number {
  for (let a = 0; a < data.outlines.length; a++) {
    let inside = false;
    for (const ring of data.outlines[a]) {
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const xi = ring[i], yi = ring[i + 1], xj = ring[j], yj = ring[j + 1];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
    }
    if (inside) return a;
  }
  let best = 0, bd = Infinity;
  data.areas.forEach((a, i) => { const d = (a.x - x) ** 2 + (a.y - y) ** 2; if (d < bd) { bd = d; best = i; } });
  return best;
}

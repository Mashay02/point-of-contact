import type { MapPack } from '../data/mapPack';
import { RoadGraph, MinHeap } from './roadGraph';
import { buildPlaces, pointInRing, PlaceGrid, type Place } from './places';
import type { Building } from '../data/mapPack';
import { buildPopulation, type Activity, type Household, type Person } from './population';
import { DAY, weekday } from './clock';
import { hash01, Rng } from './rng';
import { BusNetwork, BUS_FROM, BUS_SEATS, CAR_SPEED, DRIVE_FROM, GIVE_UP, Mode, type BusPose } from './transit';
import { startingDisease, strainOf, type Disease, type StrainId } from './disease';
import { SKILLS, prerequisites } from './skills';
import { spreadProfile } from './profile';
import * as news from './news';
import { DIFFICULTIES, type Difficulty, type DifficultyId } from './difficulty';
import { EVENTS, GP_SUSPICION, LAB_VACCINE, CASE_GAP, CASE_POINTS, CLUSTER_HOURS, CLUSTER_MAX, CLUSTER_MIN, CROWD_POINTS, MAX_CASES, MAX_THREATS, SWEEP_RADIUS, THREAT_ODDS, type EventKind, type MapEvent } from './events';

// The simulation: a game clock, and everyone moving between places on their routine.
// It knows nothing about how it is drawn. The renderer reads the typed arrays below.

export const PState = { AtPlace: 0, Moving: 1, Away: 2 } as const;
/** Infection status per person. */
export const Health = { Healthy: 0, Carrier: 1, Ill: 2, Dead: 3 } as const;

/** How often (game minutes) close contact is checked. */
const CONTACT_STEP = 5;

/** One infection: who gave it to whom, where and when, and the streets it travelled along to get there. */
/** How someone caught it. */
export type Via = 'start' | 'contact' | 'street' | 'surface' | 'animal' | 'transport';
export interface Infection { t: number; by: number; to: number; where: number; edges: Int32Array; via: Via }

export const SAVE_VERSION = 8;

/** Things the player can do during a game, each on a cooldown. */
export interface Ability { id: 'surge' | 'lielow' | 'mutate'; name: string; key: string; cost: number; cooldownDays: number; hours: number; desc: string }
export const ABILITIES: Ability[] = [
  { id: 'surge', name: 'Super-spreader event', key: 'Q', cost: 5, cooldownDays: 2, hours: 6,
    desc: 'For six hours every close contact away from home counts double. If nobody has noticed yet, it raises suspicion.' },
  { id: 'lielow', name: 'Lie low', key: 'W', cost: 4, cooldownDays: 3, hours: 12,
    desc: 'For twelve hours it spreads half as fast, but suspicion, testing and tracing drop to a third.' },
  { id: 'mutate', name: 'Mutate', key: 'E', cost: 8, cooldownDays: 3, hours: 0,
    desc: 'Knocks vaccine research back by 8 points. Only once research has started.' },
];

const VIAS: Via[] = ['start', 'contact', 'street', 'surface', 'animal', 'transport'];

/**
 * A saved game, as kept in the browser's database: plain values and number arrays, copied
 * as they are (no text conversion), so saving a 40,000-person game takes a few milliseconds.
 */
export interface SaveData {
  v: number; pack: string; seed: number; targetPeople: number; diseaseName: string; savedAt: string;
  difficulty: DifficultyId; unlocked: string[];
  time: number; nextMinute: number; rng: number;
  x: Float32Array; y: Float32Array; state: Uint8Array; place: Int32Array;
  /** What each person is doing, as an index into doingText. */
  doing: Int32Array; doingText: string[];
  onRounds: Uint8Array; rounds: [number, number][];
  /**
   * Journeys under way, packed end to end. Trip k belongs to person tripWho[k]; its road nodes
   * are tripNodes[tripNodeOff[k]..tripNodeOff[k + 1]) and its points tripPts[tripPtOff[k]..tripPtOff[k + 1]).
   */
  tripWho: Int32Array; tripDepart: Float64Array; tripSeg: Int32Array; tripDest: Int32Array;
  /** How each trip is made and how fast (see transit.ts). Optional, so older saves still load. */
  tripMode?: Uint8Array; tripSpeed?: Float32Array;
  /** Bus riders: the bus each person is on (-1 if none), the stop they get off at, and where they are going after. */
  onBus?: Int32Array; alightStop?: Int32Array; rideDest?: Int32Array;
  /** People heading for or waiting at a stop: the bus they want and the stop; tripToStop marks the walk there. */
  waitBus?: Int32Array; waitStop?: Int32Array; waitSince?: Float32Array; tripToStop?: Uint8Array;
  tripNodeOff: Int32Array; tripNodes: Int32Array; tripPtOff: Int32Array; tripPts: Float32Array;
  health: Uint8Array; infectedAt: Float32Array; infectedBy: Int32Array; infectedWhere: Int32Array; illAt: Float32Array; caughtVia: Int32Array;
  /** Every infection in order; infection i travelled the streets logEdges[logEdgeOff[i]..logEdgeOff[i + 1]). */
  logT: Float64Array; logBy: Int32Array; logTo: Int32Array; logWhere: Int32Array; logVia: Uint8Array;
  logEdgeOff: Int32Array; logEdges: Int32Array;
  trailTime: Float32Array; trailDir: Int8Array; trailCount: Uint16Array; contamUntil: Float32Array;
  patientZero: number; points: number; owned: string[];
  news: NewsItem[]; milestones: string[]; lastDayRewarded: number;
  infectedCount: number; illCount: number;
  suspicion: number; reports: number; detectedAt: number; vaccineStartAt: number; vaccine: number;
  outcome: 'won' | 'lost' | null; outcomeAt: number;
  found: Uint8Array; isolatedUntil: Float32Array; isolatedCount: number; closedUntil: Float32Array; closedCount: number; closures: number;
  reportAt: Float32Array; clusterCount: Int32Array; traceQueue: Int32Array;
  deathCount: number; deathAt: Float32Array; errands: [number, number][]; errandPlace: Int32Array;
  strain: string; abilityReady: number[]; surgeUntil: number; lowUntil: number;
  shareAtDetect: number; firstClosureAt: number; peakIsolated: number; abilitiesUsed: number;
  /** Map events (see events.ts). Optional, so saves from before them still load. */
  events?: MapEvent[]; nextEventId?: number; hotspot?: number; hotspotUntil?: number;
  eventsStopped?: number; eventsMissed?: number; lastCaseAt?: number;
}

/** A line in the news ticker; pts is any points it earned. */
export interface NewsItem { t: number; text: string; pts: number }

/** What patient zero costs by how busy they are. (Starting points depend on the difficulty.) */
const PATIENT_ZERO_COST = { Low: 2, Medium: 5, High: 8 } as const;
/** Points for the first infection at each kind of place. */
const FIRST_PLACE: Partial<Record<Place['kind'], number>> = {
  school: 5, pub: 3, food: 2, shop: 2, office: 2, industrial: 1, health: 3, worship: 2, leisure: 2, service: 1,
};
/** Skills that knock points off the vaccine bar when bought. */
const SETBACKS: Record<string, number> = { mutation: 15, antigendrift: 10, vaccineescape: 20 };
/** Points for reaching outbreak sizes. The last four only come into play on the bigger maps. */
const THRESHOLDS: [number, number][] = [
  [10, 2], [25, 3], [50, 3], [100, 4], [250, 5], [500, 5], [1000, 6], [2000, 6], [3000, 8],
  [5000, 8], [10000, 8], [20000, 8], [30000, 8],
];
/**
 * Pigeons and foxes used to pick anywhere on the map and give up if it was out of range: on
 * the first map that left 29% of pigeon jumps and 85% of fox jumps, and almost none on a big
 * map. Now every jump lands in range, at these odds, so they work the same on any map.
 */
/** How many real pass-bys in the street each sampled one stands for. */
const STREET_SEEN = 36;
const PIGEON_LANDS = 0.29;
const FOX_LANDS = 0.85;

/** Game minutes that pass per real second at each speed setting (paused, play, fast, faster). */
export const SPEEDS = [0, 2.5, 10, 40] as const;

export interface SimOptions {
  seed?: number; targetPeople?: number; startTime?: number; diseaseName?: string;
  /** Which starting disease (see disease.ts STRAINS). */
  strain?: string;
  difficulty?: DifficultyId;
  /** Skills the player has unlocked between games. Leave out to allow every skill (tests). */
  unlocked?: string[];
  /** Threats and chances on the map to click (see events.ts). Off for the menu backdrop. */
  events?: boolean;
}

interface Trip {
  pts: Float32Array;   // x0,y0,x1,y1...
  cum: Float32Array;   // distance along the path at each point
  nodes: Int32Array;   // road nodes along the path (for re-routing mid-trip)
  depart: number;      // game minute it set off
  seg: number;         // current segment, advances as they go
  dest: number;        // place id, or -1 for away
  speed: number;       // metres per game minute for this trip
  mode: number;        // Mode.Foot, Car or Van
  toStop?: boolean;    // a walk to a bus stop: on arrival they wait there for the bus
}

export class Simulation {
  readonly graph: RoadGraph;
  readonly places: Place[];
  readonly people: Person[];
  readonly households: Household[];

  /** Game minutes since Day 1, Monday 00:00. */
  time: number;
  speed = 1;

  // Per-person state, read by the renderer.
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly state: Uint8Array;
  /** Place they are at, or heading to while moving, or -1 when away. */
  readonly place: Int32Array;
  /** What they are doing now, for the person card. */
  readonly doing: string[];
  /** How each person is getting about right now (transit.ts Mode): drawn as a car, inside a bus, or as a dot. */
  readonly mode: Uint8Array;
  /** Buses and their routes; where each bus is comes from the clock. */
  readonly buses: BusNetwork;
  /** The bus each person is riding, or -1; the stop they get off at; and where they are going after. */
  readonly onBus: Int32Array;
  private readonly alightStop: Int32Array;
  private readonly rideDest: Int32Array;
  /** Heading for or waiting at a stop: the bus they want (-1 if none), the stop, and when they got there. */
  private readonly waitBus: Int32Array;
  /** When each rider got on and where they stepped from, so the map can show them walking to the door (not saved). */
  readonly boardAt: Float32Array;
  readonly boardX: Float32Array;
  readonly boardY: Float32Array;
  private readonly waitStop: Int32Array;
  private readonly waitSince: Float32Array;
  /** Everyone heading for or standing at a stop. */
  private readonly waiters = new Set<number>();
  /** Who is on each bus. */
  readonly riders: number[][];
  /** Where each bus is now, and how many on board are infectious (recounted every frame). */
  readonly busPose: BusPose[];
  readonly busSick: Int32Array;
  /** Car owners: adults with a car, who drive any trip longer than DRIVE_FROM. */
  private readonly hasCar: Uint8Array;

  // ---- the outbreak
  disease: Disease;
  /** Health.Healthy / Carrier / Ill. */
  readonly health: Uint8Array;
  /** Game minute they caught it, or -1. */
  readonly infectedAt: Float32Array;
  /** Who gave it to them (-1 for patient zero or not infected). */
  readonly infectedBy: Int32Array;
  /** Place they caught it (-1 for patient zero or not infected). */
  readonly infectedWhere: Int32Array;
  /** Who each person has passed it on to. */
  readonly infectees = new Map<number, number[]>();
  /** Every infection in order. */
  readonly log: Infection[] = [];
  patientZero = -1;
  points: number;
  /** Skills bought, and the order they were bought in. */
  readonly owned = new Set<string>();
  private readonly ownedOrder: string[] = [];
  readonly news: NewsItem[] = [];
  private readonly milestones = new Set<string>();
  private lastDayRewarded = -1;
  // ---- the authorities
  /** 0 to 100. At 100 the outbreak is noticed. */
  suspicion = 0;
  /** GP reports so far. */
  reports = 0;
  /** Game minute the outbreak was noticed, or -1. */
  detectedAt = -1;
  /** Game minute vaccine research starts, or -1. */
  vaccineStartAt = -1;
  /** Vaccine research, 0 to 100. At 100 the game is lost. */
  vaccine = 0;
  // ---- for the end-of-game recap
  /** Share of the map infected when the outbreak was noticed, or -1. */
  shareAtDetect = -1;
  firstClosureAt = -1;
  peakIsolated = 0;
  abilitiesUsed = 0;
  // ---- abilities (see ABILITIES)
  /** Game minute each ability can be used again. */
  readonly abilityReady = ABILITIES.map(() => 0);
  surgeUntil = -1;
  lowUntil = -1;
  /** People the tracers have just sent home, newest last (for the map; not saved). */
  readonly traced: { t: number; pid: number }[] = [];
  readonly strain: StrainId;
  // ---- map events (see events.ts)
  /** Threats and chances on the map right now. */
  readonly events: MapEvent[] = [];
  private nextEventId = 1;
  readonly eventsOn: boolean;
  /** Threats stopped and threats that landed. */
  eventsStopped = 0;
  eventsMissed = 0;
  /** A crowd turned into a hotspot: contact there counts triple until hotspotUntil. */
  hotspot = -1;
  hotspotUntil = -1;
  private lastCaseAt = -Infinity;
  /** How the game ended, once it has. */
  outcome: 'won' | 'lost' | null = null;
  outcomeAt = -1;
  /** Found by contact tracers: 0 not found, 1 isolating, 2 tested clear (False negatives). */
  readonly found: Uint8Array;
  readonly isolatedUntil: Float32Array;
  /** People isolating at home right now (recounted every game hour). */
  isolatedCount = 0;
  /** Game minute each place reopens after being closed over a cluster, or 0. */
  readonly closedUntil: Float32Array;
  /** Places shut right now (recounted every game hour). */
  closedCount = 0;
  /** Places closed over a cluster so far this game, reopened or not. */
  closures = 0;
  /** Game minute an ill person reports to their GP, or Infinity. */
  private readonly reportAt: Float32Array;
  private readonly clusterCount: Int32Array;
  private traceQueue: number[] = [];
  /** Game minute each place stops being infectious after a carrier leaves (Lingering air, Surfaces). */
  private readonly contamUntil: Float32Array;
  infectedCount = 0;
  illCount = 0;
  deathCount = 0;
  /** Game minute an ill person dies (Collapse), or Infinity. */
  private readonly deathAt: Float32Array;
  /** Carriers out on an errand (Restless): when they head home, and where they went. */
  private readonly errandQueue = new MinHeap();
  private readonly errandPlace: Int32Array;

  // ---- the trail: the streets the disease has travelled along
  /** Game minute the disease last travelled along each road edge, or -1. */
  readonly trailTime: Float32Array;
  /** Bumped whenever the trail changes, so the renderer knows to redraw. */
  trailVersion = 0;
  /** Which way the disease last travelled along each edge: 1 from its first node to its second, -1 back. */
  readonly trailDir: Int8Array;
  /** How many times the disease has travelled along each edge. */
  readonly trailCount: Uint16Array;
  /** Edges whose trail changed since the renderer last looked (it empties this). */
  readonly trailDirty: number[] = [];
  /** Index into log of the infection that reached each person, or -1. */
  private readonly caughtVia: Int32Array;
  private readonly illAt: Float32Array;

  private readonly trips: (Trip | null)[];
  private readonly onRounds: Uint8Array;
  /** Activities indexed by weekday and minute: entries are person * 7 * 32 + srcDay * 32 + index. */
  private readonly buckets: Int32Array[];
  private readonly roundsQueue = new MinHeap();
  private readonly homePlaces: Place[];
  /** Per-person lookups as plain number arrays, for the loops that run over everyone. */
  private readonly homeOf: Int32Array;
  private readonly hhOf: Int32Array;
  /** The childminder's home, and the household there, for a minded child (else -1). */
  private readonly minderOf: Int32Array;
  private readonly minderHh: Int32Array;
  /** Every place, and just the homes, in grids for "what is near here". */
  private readonly placeGrid: PlaceGrid;
  private readonly homeGrid: PlaceGrid;
  private readonly rng: Rng;
  private nextMinute: number;

  readonly seed: number;
  readonly targetPeople: number;
  /** How much contact away from home is scaled up on thinly simulated maps (1 on Angel). */
  readonly spreadScale: number;
  readonly difficulty: Difficulty;
  /** Skills that can be evolved in this game (unlocked between games). */
  readonly unlocked: Set<string>;

  constructor(readonly pack: MapPack, opts: SimOptions = {}) {
    const seed = opts.seed ?? 20261204;
    this.seed = seed;
    this.targetPeople = opts.targetPeople ?? 4000;
    this.difficulty = DIFFICULTIES[opts.difficulty ?? 'casual'];
    this.unlocked = new Set(opts.unlocked ?? [...SKILLS.keys()]);
    this.strain = strainOf(opts.strain).id;
    this.eventsOn = opts.events ?? true;
    this.points = this.difficulty.startPoints + strainOf(this.strain).points;
    this.disease = startingDisease(opts.diseaseName ?? 'Strain 1', this.strain);
    this.rng = new Rng(seed ^ 0x5eed);
    this.graph = new RoadGraph(pack);
    this.places = buildPlaces(pack, this.graph);
    const pop = buildPopulation(this.places, this.graph, { seed, targetPeople: this.targetPeople });
    this.people = pop.people;
    this.households = pop.households;
    // On a big map only a sample of homes is lived in, so shops, pubs and offices are emptier than
    // in real life. Each simulated person stands for several real ones, so contact away from home
    // counts for more. On the small Angel map nearly every home is lived in and this stays near 1.
    // Angel (about 10% of homes lived in) is the reference, so it stays at exactly 1.
    this.spreadScale = Math.min(6, Math.max(1, Math.pow(0.1 / Math.max(pop.occupancy, 0.005), 0.8)));
    this.homePlaces = this.places.filter((p) => p.kind === 'home');
    this.homeOf = Int32Array.from(this.people, (p) => p.home);
    this.hhOf = Int32Array.from(this.people, (p) => p.household);
    this.minderOf = Int32Array.from(this.people, (p) => p.minder);
    this.minderHh = Int32Array.from(this.people, (p) => (p.minderPerson >= 0 ? this.people[p.minderPerson].household : -1));
    this.placeGrid = new PlaceGrid(this.places, 120);
    this.homeGrid = new PlaceGrid(this.places, 150, (p) => p.kind === 'home');

    const N = this.people.length;
    this.x = new Float32Array(N);
    this.y = new Float32Array(N);
    this.state = new Uint8Array(N);
    this.place = new Int32Array(N);
    this.doing = new Array(N).fill('Home');
    this.trips = new Array(N).fill(null);
    this.mode = new Uint8Array(N);
    this.buses = new BusNetwork(pack, seed);
    this.onBus = new Int32Array(N).fill(-1);
    this.alightStop = new Int32Array(N).fill(-1);
    this.rideDest = new Int32Array(N).fill(-1);
    this.waitBus = new Int32Array(N).fill(-1);
    this.boardAt = new Float32Array(N).fill(-Infinity);
    this.boardX = new Float32Array(N);
    this.boardY = new Float32Array(N);
    this.waitStop = new Int32Array(N).fill(-1);
    this.waitSince = new Float32Array(N).fill(Infinity);
    this.riders = Array.from({ length: this.buses.count }, () => []);
    this.busPose = Array.from({ length: this.buses.count }, () => ({ x: 0, y: 0, heading: 0, stop: -1, odo: 0 }));
    this.busSick = new Int32Array(this.buses.count);
    // Two in five adults in inner London have a car to hand.
    this.hasCar = Uint8Array.from(this.people, (p) => (p.age >= 18 && hash01(p.id, 4242) < 0.4 ? 1 : 0));
    this.onRounds = new Uint8Array(N);
    this.health = new Uint8Array(N);
    this.infectedAt = new Float32Array(N).fill(-1);
    this.infectedBy = new Int32Array(N).fill(-1);
    this.infectedWhere = new Int32Array(N).fill(-1);
    this.illAt = new Float32Array(N).fill(Infinity);
    this.trailTime = new Float32Array(this.graph.edgeCount).fill(-1);
    this.trailDir = new Int8Array(this.graph.edgeCount).fill(1);
    this.trailCount = new Uint16Array(this.graph.edgeCount);
    this.caughtVia = new Int32Array(N).fill(-1);
    this.deathAt = new Float32Array(N).fill(Infinity);
    this.errandPlace = new Int32Array(N).fill(-1);
    this.contamUntil = new Float32Array(this.places.length);
    this.found = new Uint8Array(N);
    this.isolatedUntil = new Float32Array(N);
    this.closedUntil = new Float32Array(this.places.length);
    this.reportAt = new Float32Array(N).fill(Infinity);
    this.clusterCount = new Int32Array(this.places.length);
    const P = this.places.length, H = this.households.length;
    this.contact = {
      occ: new Int32Array(P), inf: new Int32Array(P), res: new Int32Array(P), resInf: new Int32Array(P),
      hhInf: new Int32Array(H),
      firstAt: new Int32Array(P), lastAt: new Int32Array(P), nextAt: new Int32Array(N),
      firstIn: new Int32Array(H), lastIn: new Int32Array(H), nextIn: new Int32Array(N),
      ratHits: new Uint8Array(P), petHits: new Uint8Array(P), hitStamp: new Uint32Array(P),
      infPlaces: [], well: new Uint16Array(P),
    };

    this.buckets = this.buildBuckets();

    // Start early on Monday morning with everyone at home.
    this.time = opts.startTime ?? 5 * 60 + 30;
    this.nextMinute = Math.floor(this.time) + 1;
    for (const p of this.people) this.settle(p.id, p.home);
  }

  get population() { return this.people.length; }
  /** Advance by real seconds at the current speed. */
  update(realSeconds: number) {
    const rate = SPEEDS[this.speed];
    if (!rate) return;
    const target = this.time + realSeconds * rate;
    while (this.nextMinute <= target) {
      this.time = this.nextMinute;
      this.runRounds(this.time);
      this.fireMinute(this.nextMinute);
      const day = Math.floor(this.nextMinute / DAY);
      if (this.patientZero >= 0 && day > this.lastDayRewarded) {
        this.lastDayRewarded = day;
        this.say(news.newDay(this), this.detectedAt < 0 ? 2 : 1);
      }
      if (this.nextMinute % 60 === 0 && this.patientZero >= 0 && !this.outcome) { this.authorityStep(); this.behaviourStep(); this.eventStep(); }
      if (this.events.length) this.expireEvents();
      this.runErrands(this.nextMinute);
      if (this.buses.count) { this.moveBuses(); this.busStops(); }
      if (this.nextMinute % CONTACT_STEP === 0 && this.infectedCount > 0) {
        this.move(); // so arrivals have happened before close contact is checked
        this.contactStep(CONTACT_STEP);
      }
      this.nextMinute++;
      if (this.outcome) break; // the game is over: the final numbers stay as they were scored
    }
    this.time = target;
    this.runRounds(this.time);
    this.move();
    if (this.buses.count) this.moveBuses();
  }

  counts() {
    let at = 0, moving = 0, away = 0;
    for (let i = 0; i < this.state.length; i++) {
      const s = this.state[i];
      if (s === PState.AtPlace) at++; else if (s === PState.Moving) moving++; else away++;
    }
    return { at, moving, away };
  }

  // ---------------------------------------------------------------- routines

  private buildBuckets(): Int32Array[] {
    const lists: number[][] = Array.from({ length: 7 * DAY }, () => []);
    for (const p of this.people) {
      p.days.forEach((acts, day) => acts.forEach((a, i) => {
        const abs = day * DAY + Math.round(a.t);
        const slot = ((abs % (7 * DAY)) + 7 * DAY) % (7 * DAY);
        lists[slot].push(p.id * 224 + day * 32 + i);
      }));
    }
    return lists.map((l) => Int32Array.from(l));
  }

  private fireMinute(minute: number) {
    const slot = weekday(minute) * DAY + (minute % DAY);
    for (const code of this.buckets[slot]) {
      const pid = Math.floor(code / 224), rest = code % 224;
      const act = this.people[pid].days[rest >> 5][rest & 31];
      this.startActivity(pid, act);
    }
  }

  private startActivity(pid: number, act: Activity) {
    const p = this.people[pid];
    if (this.health[pid] === Health.Dead) return;
    this.errandPlace[pid] = -1; // the timetable has moved on: an errand's "head home" timer no longer applies
    if (this.health[pid] === Health.Ill && act.go !== 'home' && !this.illButOut(pid)) return; // off sick: stays home
    if (act.go !== 'home' && this.isIsolating(pid) && !this.breaksIsolation(pid)) { this.doing[pid] = 'Isolating at home'; return; }
    if (act.go !== 'rounds' && act.go !== 'away' && act.go !== 'home') {
      const dest = this.resolve(p, act.go);
      if (dest >= 0 && this.closedUntil[dest] > this.time) {
        this.doing[pid] = `${act.label} cancelled: closed`;
        this.onRounds[pid] = 0;
        this.travel(pid, p.home);
        return;
      }
    }
    this.doing[pid] = act.label;
    if (act.go === 'rounds') {
      this.onRounds[pid] = 1;
      this.nextStop(pid);
      return;
    }
    this.onRounds[pid] = 0;
    this.travel(pid, this.resolve(p, act.go));
  }

  /** Place id for a destination, or -1 for "away from the patch". */
  resolve(p: Person, go: Activity['go']): number {
    switch (go) {
      case 'home': return p.home;
      case 'work': return p.work;
      case 'school': return p.school;
      case 'childSchool': return p.childSchool >= 0 ? p.childSchool : p.home;
      case 'pub': return p.pub;
      case 'food': return p.food;
      case 'shop': return p.shop;
      case 'worship': return p.worship;
      case 'leisure': return p.leisure >= 0 ? p.leisure : p.pub;
      case 'minder': return p.minder >= 0 ? p.minder : p.home;
      default: return -1;
    }
  }

  // ---------------------------------------------------------------- rounds (delivery drivers, trades)

  private nextStop(pid: number) {
    const p = this.people[pid];
    const away = this.state[pid] === PState.Away;
    const x = away ? this.graph.xs[p.exitNode] : this.x[pid], y = away ? this.graph.ys[p.exitNode] : this.y[pid];
    // A round stays local: nearly always a home within 450 m, now and then one further off.
    // (On a map of any size: nobody drives a parcel from Kensington to Whitechapel and back.)
    const here = this.place[pid];
    let stop = this.rng.chance(0.92) ? this.homeGrid.randomWithin(x, y, 450, this.random, here) : -1;
    if (stop < 0) stop = this.homeGrid.randomWithin(x, y, 1500, this.random, here);
    if (stop < 0) stop = this.rng.pick(this.homePlaces).id;
    if (stop === here) stop = this.homePlaces[(this.homePlaces.indexOf(this.places[here]) + 1) % this.homePlaces.length].id;
    this.travel(pid, stop);
  }

  private readonly random = () => this.rng.next();

  private runRounds(now: number) {
    while (this.roundsQueue.size && this.roundsQueue.peekPriority() <= now) {
      const pid = this.roundsQueue.pop();
      if (this.onRounds[pid] && this.state[pid] === PState.AtPlace) this.nextStop(pid);
    }
  }

  // ---------------------------------------------------------------- movement

  private travel(pid: number, dest: number, fromStop = false) {
    const p = this.people[pid];
    const g = this.graph;
    // On a bus: change where they get off instead.
    if (this.onBus[pid] >= 0) { this.rideTo(pid, dest); return; }
    // Plans changed on the way to a stop, or standing at one: forget the bus and go from here.
    if (this.waitBus[pid] >= 0) { if (!this.trips[pid]) fromStop = true; this.stopWaiting(pid); }
    const st = this.state[pid];
    if (st === PState.AtPlace && this.place[pid] === dest) return;
    if (st === PState.Away && dest === -1) return;

    // Where they set off from.
    let sx: number, sy: number, sn: number;
    const trip = this.trips[pid];
    if (fromStop) {
      // Just off a bus: walk on from the stop.
      sx = this.x[pid]; sy = this.y[pid]; sn = g.nearest(sx, sy);
    } else if (st === PState.Moving && trip) {
      sx = this.x[pid]; sy = this.y[pid];
      // Continue from the next road node ahead of them on the current path.
      const nodeIdx = Math.min(trip.nodes.length - 1, Math.max(0, trip.seg));
      sn = trip.nodes[nodeIdx];
    } else if (st === PState.Away) {
      sn = p.exitNode; sx = g.xs[sn]; sy = g.ys[sn];
    } else {
      const here = this.places[this.place[pid]];
      sx = this.x[pid]; sy = this.y[pid]; sn = here.node;
    }

    const destPlace = dest >= 0 ? this.places[dest] : null;
    const en = destPlace ? destPlace.node : p.exitNode;
    // A round's next drop is a one-off journey: not worth remembering the way.
    const nodes = g.route(sn, en, !this.onRounds[pid]);

    const pts = new Float32Array((nodes.length + 2) * 2);
    pts[0] = sx; pts[1] = sy;
    for (let i = 0; i < nodes.length; i++) { pts[2 + i * 2] = g.xs[nodes[i]]; pts[3 + i * 2] = g.ys[nodes[i]]; }
    const end = destPlace ? this.spotInside(pid, destPlace) : [g.xs[en], g.ys[en]];
    pts[pts.length - 2] = end[0]; pts[pts.length - 1] = end[1];
    const cum = distanceAlong(pts);
    const far = cum[cum.length - 1];
    // Vans for the trades and couriers; a car for an owner going further than a short walk.
    const mode = p.speed >= 200 ? Mode.Van : this.hasCar[pid] && far > DRIVE_FROM ? Mode.Car : Mode.Foot;
    // Anyone else with a long walk checks the buses: if one gets them there sooner, they walk to its stop instead.
    if (mode === Mode.Foot && far > BUS_FROM && this.buses.count && !this.onRounds[pid] && p.age >= 8) {
      const plan = this.buses.plan(sx, sy, end[0], end[1], p.speed, this.time);
      // Londoners will hop on a bus that is about as quick as walking: it saves the legs.
      if (plan && plan[3] < (far / p.speed) * 1.4) {
        const [b, k, j] = plan, L = this.buses.lines[b];
        const sp = g.route(sn, g.nearest(L.stopX[k], L.stopY[k]), true);
        const walk = new Float32Array((sp.length + 2) * 2);
        walk[0] = sx; walk[1] = sy;
        for (let i = 0; i < sp.length; i++) { walk[2 + i * 2] = g.xs[sp[i]]; walk[3 + i * 2] = g.ys[sp[i]]; }
        // Wait on the pavement by the stop, spread out a little along it.
        const along = (hash01(pid, 99) - 0.5) * 11, h = Math.atan2(L.kerbY[k] - L.stopY[k], L.kerbX[k] - L.stopX[k]) - Math.PI / 2;
        walk[walk.length - 2] = L.kerbX[k] + Math.cos(h) * along; walk[walk.length - 1] = L.kerbY[k] + Math.sin(h) * along;
        this.trips[pid] = { pts: walk, cum: distanceAlong(walk), nodes: sp, depart: this.time, seg: 0, dest, speed: p.speed, mode: Mode.Foot, toStop: true };
        this.waitBus[pid] = b; this.waitStop[pid] = k; this.alightStop[pid] = j; this.rideDest[pid] = dest;
        this.waitSince[pid] = Infinity;
        this.waiters.add(pid);
        this.mode[pid] = Mode.Foot;
        this.state[pid] = PState.Moving;
        this.place[pid] = dest;
        return;
      }
    }
    const speed = mode === Mode.Car ? CAR_SPEED : p.speed;
    this.trips[pid] = { pts, cum, nodes, depart: this.time, seg: 0, dest, speed, mode };
    this.mode[pid] = mode;
    this.state[pid] = PState.Moving;
    this.place[pid] = dest;
  }

  // ---------------------------------------------------------------- buses

  /** Put each bus where the clock says, and its riders with it. */
  private moveBuses() {
    const { buses, riders, busPose, health } = this;
    for (let b = 0; b < buses.count; b++) {
      const pose = buses.pose(b, this.time, busPose[b]);
      let sick = 0;
      for (const pid of riders[b]) {
        this.x[pid] = pose.x; this.y[pid] = pose.y;
        if (health[pid] === Health.Carrier || health[pid] === Health.Ill) sick++;
      }
      this.busSick[b] = sick;
    }
  }

  /**
   * Every game minute, at each bus standing at a stop: riders for this stop get off and walk
   * on, and people walking past (within 60 m) get on if the bus gets them there sooner.
   */
  private busStops() {
    const { buses, busPose } = this;
    const waiting: number[] = [];
    for (let b = 0; b < buses.count; b++) {
      const k = busPose[b].stop;
      if (k < 0) continue;
      waiting.push(b);
      const list = this.riders[b];
      for (let i = list.length - 1; i >= 0; i--) {
        const pid = list[i];
        if (this.alightStop[pid] !== k) continue;
        const dest = this.rideDest[pid];
        this.leaveBus(pid);
        // Step off at the doors and walk on.
        const [dx, dy] = buses.door(busPose[b]);
        this.x[pid] = dx; this.y[pid] = dy;
        this.travel(pid, dest, true);
      }
    }
    // People at a stop get on their bus; anyone kept waiting too long gives up and walks.
    for (const pid of [...this.waiters].sort((a, b) => a - b)) {
      if (this.trips[pid]) continue; // still walking to the stop
      const b = this.waitBus[pid], k = this.waitStop[pid];
      if (busPose[b].stop === k && this.riders[b].length < BUS_SEATS) {
        const dest = this.rideDest[pid], j = this.alightStop[pid];
        this.stopWaiting(pid);
        this.board(pid, b, j, dest);
      } else if (this.time - this.waitSince[pid] > GIVE_UP) {
        const dest = this.rideDest[pid];
        this.stopWaiting(pid);
        this.travel(pid, dest, true);
      }
    }
    if (!waiting.length) return;
    const R2 = 60 * 60;
    for (let pid = 0; pid < this.trips.length; pid++) {
      const t = this.trips[pid];
      if (!t || t.toStop || t.mode !== Mode.Foot || this.onRounds[pid] || this.state[pid] !== PState.Moving) continue;
      const x = this.x[pid], y = this.y[pid];
      for (const b of waiting) {
        const L = buses.lines[b], k = busPose[b].stop;
        if ((L.stopX[k] - x) ** 2 + (L.stopY[k] - y) ** 2 > R2 || this.riders[b].length >= BUS_SEATS) continue;
        const ex = t.pts[t.pts.length - 2], ey = t.pts[t.pts.length - 1];
        const speed = this.people[pid].speed;
        const left = (t.cum[t.cum.length - 1] - (this.time - t.depart) * speed) / speed;
        const [stop, ride] = buses.bestAlight(b, k, ex, ey, speed);
        // Only worth it if it saves a good chunk of the walk.
        if (stop < 0 || ride > left * 0.8 || left - ride < 3) continue;
        this.trips[pid] = null;
        this.board(pid, b, stop, t.dest);
        break;
      }
    }
  }

  private board(pid: number, b: number, alight: number, dest: number) {
    this.onBus[pid] = b;
    this.alightStop[pid] = alight;
    this.rideDest[pid] = dest;
    this.mode[pid] = Mode.Bus;
    const list = this.riders[b];
    let at = list.length;
    while (at > 0 && list[at - 1] > pid) at--;
    list.splice(at, 0, pid); // kept in id order, so a loaded game has the same order
    this.boardAt[pid] = this.time; this.boardX[pid] = this.x[pid]; this.boardY[pid] = this.y[pid];
    this.x[pid] = this.busPose[b].x; this.y[pid] = this.busPose[b].y;
  }

  /** People standing at stop k for bus b. */
  waitingAt(b: number, k: number): number {
    let n = 0;
    for (const pid of this.waiters) if (this.waitBus[pid] === b && this.waitStop[pid] === k && !this.trips[pid]) n++;
    return n;
  }

  private stopWaiting(pid: number) {
    this.waiters.delete(pid);
    this.waitBus[pid] = -1;
    this.waitStop[pid] = -1;
    this.waitSince[pid] = Infinity;
    this.alightStop[pid] = -1;
    this.rideDest[pid] = -1;
  }

  /** Waiting at a bus stop (for the person card): the bus number, or null. */
  waitingFor(pid: number): number | null {
    const b = this.waitBus[pid];
    return b >= 0 && !this.trips[pid] ? this.buses.lines[b].number : null;
  }

  /** A rider's plans changed: get off where it is quickest for the new destination. */
  private rideTo(pid: number, dest: number) {
    const b = this.onBus[pid], k = this.busPose[b].stop;
    const p = this.people[pid];
    const [x, y] = dest >= 0 ? [this.places[dest].x, this.places[dest].y] : [this.graph.xs[p.exitNode], this.graph.ys[p.exitNode]];
    const L = this.buses.lines[b];
    // From the stop it is at, or the one it last left.
    let from = k;
    if (from < 0) {
      const d = ((this.busPose[b].odo % (2 * L.len)) + 2 * L.len) % (2 * L.len);
      from = 0;
      for (let j = 0; j < L.stopAt.length; j++) if (L.stopAt[j] <= d) from = j;
    }
    this.rideDest[pid] = dest;
    this.place[pid] = dest;
    this.alightStop[pid] = this.buses.bestAlight(b, from, x, y, p.speed)[0];
  }

  private leaveBus(pid: number) {
    const list = this.riders[this.onBus[pid]];
    const i = list.indexOf(pid);
    if (i >= 0) list.splice(i, 1);
    this.onBus[pid] = -1;
    this.alightStop[pid] = -1;
    this.rideDest[pid] = -1;
    this.mode[pid] = Mode.Foot;
  }

  /** Which way someone travelling is facing, radians from east (for drawing cars). */
  headingOf(pid: number): number {
    const t = this.trips[pid];
    if (!t) return 0;
    const a = Math.min(t.seg, t.pts.length / 2 - 2);
    return Math.atan2(t.pts[a * 2 + 3] - t.pts[a * 2 + 1], t.pts[a * 2 + 2] - t.pts[a * 2]);
  }

  /** Bus a person is on and its number, for the person card, or null. */
  busOf(pid: number): number | null {
    const b = this.onBus[pid];
    return b >= 0 ? this.buses.lines[b].number : null;
  }

  /** Move everyone who is travelling to where they should be now. */
  private move() {
    for (let pid = 0; pid < this.trips.length; pid++) {
      const t = this.trips[pid];
      if (!t) continue;
      const d = (this.time - t.depart) * t.speed;
      const total = t.cum[t.cum.length - 1];
      if (d >= total) { this.arrive(pid, t); continue; }
      while (t.seg < t.cum.length - 2 && t.cum[t.seg + 1] < d) t.seg++;
      const a = t.seg, len = t.cum[a + 1] - t.cum[a];
      const f = len > 0 ? (d - t.cum[a]) / len : 1;
      this.x[pid] = t.pts[a * 2] + (t.pts[a * 2 + 2] - t.pts[a * 2]) * f;
      this.y[pid] = t.pts[a * 2 + 1] + (t.pts[a * 2 + 3] - t.pts[a * 2 + 1]) * f;
    }
  }

  private arrive(pid: number, t: Trip) {
    this.trips[pid] = null;
    this.mode[pid] = Mode.Foot;
    if (t.toStop) {
      // At the stop: stand there until the bus comes (still out in the street).
      this.x[pid] = t.pts[t.pts.length - 2]; this.y[pid] = t.pts[t.pts.length - 1];
      this.waitSince[pid] = this.time;
      return;
    }
    if (t.dest < 0) {
      this.state[pid] = PState.Away;
      this.place[pid] = -1;
      return;
    }
    this.state[pid] = PState.AtPlace;
    this.place[pid] = t.dest;
    this.x[pid] = t.pts[t.pts.length - 2];
    this.y[pid] = t.pts[t.pts.length - 1];
    if (this.onRounds[pid]) {
      // Timed from when they really got there, not from when it was noticed, so a round has
      // the same number of stops at every game speed and frame rate.
      const [a, b] = this.people[pid].dwell;
      const got = Math.min(this.time, t.depart + t.cum[t.cum.length - 1] / t.speed);
      this.roundsQueue.push(pid, got + a + this.rng.next() * (b - a));
    }
  }

  // ---------------------------------------------------------------- the outbreak

  /** Points cost to start the outbreak with this person: busier people cost more. */
  patientZeroCost(pid: number) {
    return PATIENT_ZERO_COST[spreadProfile(this, pid).contactLevel];
  }

  /** Start the outbreak with one person, paying their cost in points. Only works once. */
  startOutbreak(pid: number) {
    if (this.patientZero >= 0) return false;
    const cost = this.patientZeroCost(pid);
    if (this.points < cost) return false;
    this.points -= cost;
    this.patientZero = pid;
    this.lastDayRewarded = Math.floor(this.time / DAY);
    this.infect(pid, -1, this.state[pid] === PState.AtPlace ? this.place[pid] : -1, 'start');
    this.say(news.start(this, pid), 0);
    return true;
  }

  // ---- skills

  /** Can this skill be bought now? Returns why not, or null. */
  whyNot(id: string): string | null {
    const e = SKILLS.get(id);
    if (!e) return 'Unknown skill';
    if (this.owned.has(id)) return 'Already owned';
    if (e.skill.later) return e.skill.later;
    if (!this.unlocked.has(id)) return 'Not unlocked yet. Unlock it from the main menu between games.';
    const pre = prerequisites(id);
    if (pre.length && !pre.some((s) => this.owned.has(s.id))) return `Needs ${pre.map((s) => s.name).join(' or ')} first`;
    if (this.patientZero < 0) return 'Pick patient zero first';
    if (this.points < e.skill.cost) return `Needs ${e.skill.cost - this.points} more points`;
    return null;
  }

  buySkill(id: string): boolean {
    if (this.whyNot(id)) return false;
    const e = SKILLS.get(id)!;
    this.points -= e.skill.cost;
    this.owned.add(id);
    this.ownedOrder.push(id);
    const before = this.disease;
    this.rebuildDisease();
    this.applyLate(before);
    const setback = SETBACKS[id];
    if (setback) this.vaccine = Math.max(0, this.vaccine - setback);
    this.say(news.skill(this.disease.name, e.skill.name), 0);
    return true;
  }

  /** Why an ability cannot be used right now, or null if it can. */
  whyNotAbility(id: Ability['id']): string | null {
    const i = ABILITIES.findIndex((a) => a.id === id), a = ABILITIES[i];
    if (!a) return 'Unknown';
    if (this.patientZero < 0) return 'Pick patient zero first';
    if (this.outcome) return 'The game is over';
    if (this.time < this.abilityReady[i]) {
      const h = Math.ceil((this.abilityReady[i] - this.time) / 60);
      return h >= 24 ? `Ready in ${Math.ceil(h / 24)} days` : `Ready in ${h} h`;
    }
    if (id === 'mutate' && !(this.detectedAt >= 0 && this.time >= this.vaccineStartAt && this.vaccine > 0)) return 'Needs vaccine research under way';
    if (this.points < a.cost) return `Needs ${a.cost - this.points} more points`;
    return null;
  }

  useAbility(id: Ability['id']): boolean {
    if (this.whyNotAbility(id)) return false;
    const i = ABILITIES.findIndex((a) => a.id === id), a = ABILITIES[i];
    this.points -= a.cost;
    this.abilityReady[i] = this.time + a.cooldownDays * DAY;
    this.abilitiesUsed++;
    if (id === 'surge') {
      this.surgeUntil = this.time + a.hours * 60;
      this.lowUntil = -1;
      if (this.detectedAt < 0) this.suspicion = Math.min(99, this.suspicion + 6);
    } else if (id === 'lielow') {
      this.lowUntil = this.time + a.hours * 60;
      this.surgeUntil = -1;
    } else {
      this.vaccine = Math.max(0, this.vaccine - 8);
    }
    this.say(news.ability(this, id), 0);
    return true;
  }

  /** A skill bought after the event still counts: it moves what is already under way. */
  private applyLate(before: Disease) {
    const d = this.disease;
    // Vaccine research starts later (and stops until then, if it had begun).
    if (this.detectedAt >= 0) this.vaccineStartAt += (d.testDelayHours - before.testDelayHours) * 60;
    // People already isolating and places already shut get the shorter time too.
    const iso = (d.isolateDays - before.isolateDays) * DAY, shut = (d.closeDays - before.closeDays) * DAY;
    if (iso) for (let pid = 0; pid < this.isolatedUntil.length; pid++) if (this.found[pid] === 1 && this.isolatedUntil[pid] > this.time) this.isolatedUntil[pid] += iso;
    if (shut) for (let pl = 0; pl < this.closedUntil.length; pl++) if (this.closedUntil[pl] > this.time) this.closedUntil[pl] += shut;
  }

  private rebuildDisease() {
    const d = startingDisease(this.disease.name, this.strain);
    // In the tree's order, not the order bought: some skills set a floor and others add to it,
    // so the same set of skills must always give the same disease.
    for (const [id, e] of SKILLS) if (this.owned.has(id)) e.skill.apply?.(d);
    this.disease = d;
  }

  // ---- points and news

  /** Points given outside the normal milestones (the tutorial's top-up), with a news line. */
  givePoints(pts: number, text: string) { if (pts > 0) this.say(text, pts); }

  private say(text: string, pts: number) {
    this.points += pts;
    this.news.push({ t: this.time, text: text.charAt(0).toUpperCase() + text.slice(1), pts });
  }

  private award(key: string, pts: number, text: string) {
    if (this.milestones.has(key)) return;
    this.milestones.add(key);
    this.say(text, pts);
  }

  /** Milestones for a new infection: the first at each kind of place, and outbreak sizes. */
  private milestonesFor(where: number) {
    const pl = where >= 0 ? this.places[where] : null;
    if (pl && pl.kind !== 'home') {
      const m = FIRST_PLACE[pl.kind];
      if (m && !this.milestones.has(`first:${pl.kind}`)) this.award(`first:${pl.kind}`, m, news.firstPlace(this, pl.kind, where));
    }
    for (let i = 0; i < THRESHOLDS.length; i++) {
      const [n, pts] = THRESHOLDS[i];
      if (this.infectedCount < n) break;
      if (!this.milestones.has(`n:${n}`)) this.award(`n:${n}`, pts, news.threshold(this, n, i));
    }
  }

  private infect(pid: number, by: number, where: number, via: Via, atNode = -1) {
    if (this.health[pid]) return;
    this.health[pid] = Health.Carrier;
    this.infectedAt[pid] = this.time;
    this.infectedBy[pid] = by;
    this.infectedWhere[pid] = where;
    this.infectedCount++;
    // Animals and water do not follow the streets, so they leave no trail.
    const edges = via === 'contact' || via === 'street' ? this.routeOfInfection(by, where, atNode) : new Int32Array(0);
    this.caughtVia[pid] = this.log.length;
    this.log.push({ t: this.time, by, to: pid, where, edges, via });
    for (const e of edges) { this.trailTime[e] = this.time; this.trailDirty.push(e); }
    if (edges.length) this.trailVersion++;
    if (by >= 0) {
      const list = this.infectees.get(by) ?? [];
      list.push(pid);
      this.infectees.set(by, list);
    }
    const d = this.disease;
    if (this.rng.chance(d.symptomChance)) this.illAt[pid] = this.time + 60 * this.rng.range(d.symptomDelayHours[0], d.symptomDelayHours[1]);
    if (via !== 'start') this.milestonesFor(where);
  }

  // ---------------------------------------------------------------- map events

  private addEvent(kind: EventKind, place: number, pid = -1, pts?: number) {
    this.events.push({ id: this.nextEventId++, kind, place, pid, born: this.time, until: this.time + EVENTS[kind].hours * 60, pts });
  }

  /** Now and then, where cases have bunched up at one place: a cluster to cash in, worth more the bigger it is. */
  private clusterStep() {
    if (this.time - this.lastCaseAt < CASE_GAP || this.events.filter((e) => e.kind === 'case').length >= MAX_CASES) return;
    if (!this.rng.chance(0.35)) return;
    const since = this.time - CLUSTER_HOURS * 60, count = new Map<number, number>();
    let last = -1;
    for (let i = this.log.length - 1; i >= 0 && this.log[i].t >= since; i--) {
      const w = this.log[i].where;
      if (w < 0 || this.places[w].kind === 'home' || this.events.some((e) => e.place === w)) continue;
      count.set(w, (count.get(w) ?? 0) + 1);
    }
    let best = -1, n = 0;
    for (const [w, c] of count) if (c > n) { n = c; best = w; }
    if (best < 0 || n < CLUSTER_MIN) return;
    for (let i = this.log.length - 1; i >= 0; i--) if (this.log[i].where === best) { last = this.log[i].to; break; }
    this.lastCaseAt = this.time;
    this.addEvent('case', best, last, Math.min(CLUSTER_MAX, n));
  }

  /** Places of the most recent infections away from home, newest first. */
  private recentPlaces(kinds?: Place['kind'][], max = 60): number[] {
    const out: number[] = [];
    for (let i = this.log.length - 1; i >= 0 && out.length < max && this.log.length - i < 400; i--) {
      const w = this.log[i].where;
      if (w < 0) continue;
      const k = this.places[w].kind;
      if (k === 'home' || (kinds && !kinds.includes(k)) || out.includes(w)) continue;
      out.push(w);
    }
    return out;
  }

  /** A random place of one of these kinds (or any place that is not a home), not already marked. */
  private placeOfKind(kinds: Place['kind'][]): number {
    const taken = new Set(this.events.map((e) => e.place));
    let list = this.places.filter((p) => kinds.includes(p.kind) && !taken.has(p.id));
    if (!list.length) list = this.places.filter((p) => p.kind !== 'home' && !taken.has(p.id));
    return list.length ? this.rng.pick(list).id : -1;
  }

  /** Every game hour: the authorities may open a new front, and a crowd may gather. */
  private eventStep() {
    if (!this.eventsOn) return;
    this.clusterStep();
    const detected = this.detectedAt >= 0;
    const researching = detected && this.time >= this.vaccineStartAt;
    const hour = (Math.floor(this.time) % DAY) / 60;
    const threats = () => this.events.filter((e) => EVENTS[e.kind].threat).length;
    const has = (k: EventKind) => this.events.some((e) => e.kind === k);
    const taken = new Set(this.events.map((e) => e.place));
    const tries: [EventKind, boolean, () => number][] = [
      ['gp', !detected && this.suspicion >= 20, () => this.placeOfKind(['health'])],
      ['lab', researching, () => this.placeOfKind(['health', 'office', 'industrial'])],
      ['testing', detected, () => this.recentPlaces().find((w) => !taken.has(w)) ?? this.placeOfKind(['health', 'service'])],
      ['crowd', hour >= 10 && hour < 22, () => this.recentPlaces(['pub', 'food', 'leisure', 'shop', 'worship', 'school'])
        .find((w) => !taken.has(w) && this.closedUntil[w] <= this.time) ?? -1],
    ];
    for (const [kind, can, where] of tries) {
      if (!can || has(kind) || !this.rng.chance(THREAT_ODDS[kind] ?? 0)) continue;
      if (EVENTS[kind].threat && threats() >= MAX_THREATS) continue;
      const pl = where();
      if (pl < 0) continue;
      taken.add(pl);
      this.addEvent(kind, pl);
      this.say(news.eventAppears(this, kind, pl), 0);
    }
  }

  /** Every game minute: chances fade, and threats nobody stopped land. */
  private expireEvents() {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i];
      const gone = (e.kind === 'gp' && this.detectedAt >= 0) || (this.outcome !== null);
      if (!gone && e.until > this.time) continue;
      this.events.splice(i, 1);
      if (gone || !EVENTS[e.kind].threat) continue;
      this.eventsMissed++;
      if (e.kind === 'gp') {
        this.suspicion = Math.min(100, this.suspicion + GP_SUSPICION);
        if (this.suspicion >= 100) this.detect();
      } else if (e.kind === 'lab') {
        if (this.time >= this.vaccineStartAt) this.vaccine = Math.min(100, this.vaccine + LAB_VACCINE);
      } else if (e.kind === 'testing') {
        const c = this.places[e.place], r2 = SWEEP_RADIUS * SWEEP_RADIUS;
        let n = 0;
        for (let pid = 0; pid < this.people.length && n < 40; pid++) {
          const h = this.health[pid];
          if ((h !== Health.Carrier && h !== Health.Ill) || this.found[pid]) continue;
          const at = this.place[pid] >= 0 ? this.places[this.place[pid]] : null, home = this.places[this.homeOf[pid]];
          const near = (p: Place | null) => !!p && (p.x - c.x) ** 2 + (p.y - c.y) ** 2 <= r2;
          if (near(at) || near(home)) { this.traceQueue.unshift(pid); n++; }
        }
      }
      this.say(news.eventLands(this, e.kind, e.place), 0);
    }
  }

  /** Why this event cannot be clicked now, or null. */
  whyNotEvent(id: number): string | null {
    const e = this.events.find((x) => x.id === id);
    if (!e) return 'Gone';
    if (this.outcome) return 'The game is over';
    const cost = EVENTS[e.kind].cost;
    if (this.points < cost) return `Needs ${cost - this.points} more point${cost - this.points === 1 ? '' : 's'}`;
    return null;
  }

  /** Click an event: stop a threat (paying for it), collect a case, or stir up a crowd. Returns why not, or null. */
  actOnEvent(id: number): string | null {
    const why = this.whyNotEvent(id);
    if (why) return why;
    const i = this.events.findIndex((x) => x.id === id), e = this.events[i];
    this.events.splice(i, 1);
    const def = EVENTS[e.kind];
    if (def.threat) {
      this.points -= def.cost;
      this.eventsStopped++;
      this.say(news.eventStopped(this, e.kind, e.place), 0);
    } else if (e.kind === 'case') {
      this.say(`Cluster at ${news.nameOf(this, e.place)} cashed in`, e.pts ?? CASE_POINTS);
    } else {
      this.hotspot = e.place;
      this.hotspotUntil = this.time + 180;
      this.say(news.crowd(this, e.place), CROWD_POINTS);
    }
    return null;
  }

  /** Does an ill person keep to their routine today? (Mild cases, Looks like a cold.) */
  private illButOut(pid: number) {
    return hash01(pid, Math.floor(this.time / DAY)) < this.disease.illGoesOut;
  }

  /** Scratch space for contactStep, reused every time. */
  private readonly contact: {
    /** People at each place, and how many of them are infectious. */
    occ: Int32Array; inf: Int32Array;
    /** Residents (and minded children) at each place, and the infectious ones among them. */
    res: Int32Array; resInf: Int32Array;
    /** Infectious members of each household who are at home. */
    hhInf: Int32Array;
    /** The infectious people at each place, as a chain: first, last, and each one's next. */
    firstAt: Int32Array; lastAt: Int32Array; nextAt: Int32Array;
    /** The same for each household at home. */
    firstIn: Int32Array; lastIn: Int32Array; nextIn: Int32Array;
    /** Neighbouring places with a carrier in them, for rats and for pets (4 is as high as it counts). */
    ratHits: Uint8Array; petHits: Uint8Array; hitStamp: Uint32Array;
    /** Places with a carrier in them, in the order they were found. */
    infPlaces: number[];
    /** Healthy people at each place (only counted while pigeons or foxes are about). */
    well: Uint16Array;
  };
  private contactStamp = 0;

  /**
   * Spread over the last few minutes. At home the household are all close contacts; at a
   * home you are visiting it is a short doorstep contact; anywhere else you have a few
   * close contacts among everyone there. Skills add more routes: the street, places a
   * carrier has left, shared ventilation, travel outside the area, water, and animals.
   */
  private contactStep(dt: number) {
    const { occ, inf, res, resInf, hhInf, firstAt, lastAt, nextAt, firstIn, lastIn, nextIn, ratHits, petHits, hitStamp, infPlaces, well } = this.contact;
    const { health, state, place: placeOf, places } = this;
    const N = this.people.length;
    const d = this.disease;
    occ.fill(0); inf.fill(0); res.fill(0); resInf.fill(0); hhInf.fill(0);
    infPlaces.length = 0;
    const share = this.infectedCount / N;
    const street = d.streetChance > 0 ? new Map<number, number[]>() : null;
    // Daily life: rush hours, nights out and match days make contact stronger.
    const mins = Math.floor(this.time) % DAY, hourNow = mins / 60, wd = weekday(this.time);
    const rush = wd < 5 && ((hourNow >= 7 && hourNow < 9.5) || (hourNow >= 17 && hourNow < 19)) ? d.rushMult : 1;
    const nightBoost = hourNow >= 20 || hourNow < 2 ? d.nightMult : 1;
    const match = wd >= 5 && hourNow >= 13 && hourNow < 18 ? d.matchMult : 1;
    // Passers-by are only looked at every few minutes, so most real pass-bys are never seen:
    // each one that is seen stands for the many that were missed (and, on a thin map, for the
    // crowd that is not simulated).
    const streetChance = Math.min(0.95, d.streetChance * rush * STREET_SEEN * this.spreadScale);
    const R = Math.max(1, d.streetRadius);
    const cellOf = (x: number, y: number) => Math.floor(x / R) * 100003 + Math.floor(y / R);
    // Pigeons by day, foxes by night: the chance per place with a carrier in it, this step.
    const hour = Math.floor(this.time / 60) % 24;
    const night = hour >= 22 || hour < 5;
    const jump = (d.pigeonRate * (night ? 0 : 1) + d.foxRate * d.scavengerMult * (night ? 1 : 0)) * d.animalMult * dt / 60;
    if (jump > 0) well.fill(0);
    /** Healthy people who are at a place. */
    let wellIndoors = 0;

    for (let pid = 0; pid < N; pid++) {
      // Symptoms appear on their own clock; the ill go home unless they shrug it off.
      if (health[pid] === Health.Carrier && this.time >= this.illAt[pid]) {
        health[pid] = Health.Ill;
        this.illCount++;
        if (this.rng.chance(this.disease.reportChance)) this.reportAt[pid] = this.time + 60 * this.rng.range(6, 30);
        if (this.rng.chance(this.disease.illPoints)) this.points++;
        if (this.rng.chance(this.disease.lethality)) this.deathAt[pid] = this.time + 60 * this.rng.range(48, 96);
        if (!this.illButOut(pid)) {
          this.onRounds[pid] = 0; // or a courier would walk home and then carry on delivering
          this.doing[pid] = 'Off sick at home';
          if (!(state[pid] === PState.AtPlace && placeOf[pid] === this.homeOf[pid])) this.travel(pid, this.homeOf[pid]);
        }
      }
      if (health[pid] === Health.Ill && this.time >= this.deathAt[pid]) this.die(pid);
      const h = health[pid];
      const sick = h === Health.Carrier || h === Health.Ill;
      if (sick && street && state[pid] === PState.Moving && this.mode[pid] === Mode.Foot) {
        const k = cellOf(this.x[pid], this.y[pid]);
        const l = street.get(k); if (l) l.push(pid); else street.set(k, [pid]);
      }
      if (state[pid] !== PState.AtPlace) continue;
      const pl = placeOf[pid];
      occ[pl]++;
      if (sick) {
        if (inf[pl]++ === 0) { firstAt[pl] = pid; infPlaces.push(pl); } else nextAt[lastAt[pl]] = pid;
        lastAt[pl] = pid;
        if (d.contamHours > 0) this.contamUntil[pl] = this.time + d.contamHours * 60;
      } else if (h === Health.Healthy) { wellIndoors++; if (jump > 0) well[pl]++; }
      const hhKey = this.householdAt(pid, pl);
      if (hhKey >= 0) {
        res[pl]++;
        if (sick) {
          resInf[pl]++;
          if (hhInf[hhKey]++ === 0) firstIn[hhKey] = pid; else nextIn[lastIn[hhKey]] = pid;
          lastIn[hhKey] = pid;
        }
      }
    }

    // Rats and pets: how many neighbouring places have a carrier in them (up to 4 count).
    // While few places are infected, each one tells its neighbours. Once most are, it is
    // quicker for the places that still hold healthy people to look around them instead.
    const surge = this.time < this.surgeUntil ? 2 : 1, low = this.time < this.lowUntil ? 0.5 : 1;
    const rats = d.ratRate > 0, pets = d.petRate > 0;
    const animals = rats || pets;
    const lookAround = animals && infPlaces.length > wellIndoors;
    const stamp = ++this.contactStamp;
    if (animals && !lookAround) {
      ratHits.fill(0); petHits.fill(0);
      for (let s = 0; s < infPlaces.length; s++) {
        const pl = infPlaces[s];
        if (rats) { const l = this.ratsReach(pl); for (let k = 0; k < l.length; k++) if (ratHits[l[k]] < 4) ratHits[l[k]]++; }
        if (pets && places[pl].kind === 'home') { const l = this.petsReach(pl); for (let k = 0; k < l.length; k++) if (petHits[l[k]] < 4) petHits[l[k]]++; }
      }
    }
    const carriersIn = (list: Int32Array) => {
      let n = 0;
      for (let k = 0; k < list.length; k++) if (inf[list[k]] && ++n === 4) break;
      return n;
    };

    for (let pid = 0; pid < N; pid++) {
      if (health[pid] !== Health.Healthy) continue;
      const st = state[pid];

      // Out of the patch: only Public transport reaches them.
      if (st === PState.Away) {
        if (d.awayRate > 0 && this.rng.chance(1 - Math.exp(-d.awayRate * share * dt))) this.infect(pid, -1, -1, 'transport');
        continue;
      }

      // On a bus: a few close contacts among the other riders, like a café.
      if (st === PState.Moving && this.onBus[pid] >= 0) {
        const b = this.onBus[pid], list = this.riders[b], others = list.length - 1, sickN = this.busSick[b];
        if (!sickN || others <= 0) continue;
        const c = 3 * (d.crowds ? 1 + others / d.crowdSize : 1);
        const hz = d.contactRate * Math.min(c, others) * (sickN / others) * rush * this.spreadScale * surge * low * dt;
        if (!this.rng.chance(1 - Math.exp(-hz))) continue;
        const carriers = list.filter((q) => health[q] === Health.Carrier || health[q] === Health.Ill);
        this.infect(pid, carriers.length ? this.rng.pick(carriers) : -1, -1, 'contact', this.graph.nearest(this.x[pid], this.y[pid]));
        continue;
      }
      // In the street: only Sneezing and Airborne reach passers-by. Not from inside a car.
      if (st === PState.Moving) {
        if (!street || this.mode[pid] !== Mode.Foot) continue;
        const x = this.x[pid], y = this.y[pid];
        const cx = Math.floor(x / R), cy = Math.floor(y / R);
        let near = -1, n = 0;
        for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) {
          const l = street.get(i * 100003 + j);
          if (!l) continue;
          for (const q of l) {
            if ((this.x[q] - x) ** 2 + (this.y[q] - y) ** 2 <= R * R) { n++; near = q; }
          }
        }
        if (n && this.rng.chance(1 - Math.pow(1 - streetChance, n))) this.infect(pid, near, -1, 'street', this.graph.nearest(x, y));
        continue;
      }

      const pl = placeOf[pid];
      const place = places[pl];
      let hHome = 0, hHere = 0, hOther = 0;
      const hhKey = this.householdAt(pid, pl);
      if (inf[pl]) {
        if (hhKey >= 0) {
          hHome = d.homeRate * hhInf[hhKey];
          const visitorsInf = inf[pl] - resInf[pl];
          // A carrier at the door (a delivery, a builder) meets one household in the building.
          if (visitorsInf > 0) hHere = d.contactRate * d.doorstep * visitorsInf / Math.max(1, place.dwellings);
          // Vents: other infectious households in the same block.
          const othersInf = resInf[pl] - hhInf[hhKey];
          if (d.ventRate > 0 && othersInf > 0 && place.dwellings > 1) hOther += d.ventRate * Math.min(othersInf, 5);
        } else if (place.kind === 'home') {
          if (resInf[pl] > 0) hHere = d.contactRate * d.doorstep / 3 * (resInf[pl] / Math.max(1, res[pl]));
        } else {
          const others = occ[pl] - 1;
          if (others > 0) {
            const c = d.contacts[place.kind] * (d.crowds ? 1 + others / d.crowdSize : 1);
            const when = rush * (place.kind === 'pub' || place.kind === 'food' ? nightBoost : 1) * (place.kind === 'pub' ? match : 1);
            hHere = d.contactRate * Math.min(c, others) * (inf[pl] / others) * when;
          }
        }
      } else if (this.contamUntil[pl] > this.time && place.kind !== 'home') {
        // Lingering air or Surfaces: a carrier was here recently.
        hOther += d.contactRate * 1.5;
      }
      if (d.waterRate > 0 && hhKey >= 0) hOther += d.waterRate * share;
      if (animals) {
        if (lookAround && hitStamp[pl] !== stamp) {
          hitStamp[pl] = stamp;
          ratHits[pl] = rats ? carriersIn(this.ratsReach(pl)) : 0;
          petHits[pl] = pets && place.kind === 'home' ? carriersIn(this.petsReach(pl)) : 0;
        }
        hOther += d.ratRate * d.animalMult * d.scavengerMult * ratHits[pl];
        if (place.kind === 'home') hOther += d.petRate * d.animalMult * petHits[pl];
      }

      if (pl === this.hotspot && this.time < this.hotspotUntil) hHere *= 3;
      hHere *= this.spreadScale * surge;
      const total = (hHome + hHere + hOther) * low;
      const hazard = total * dt;
      if (hazard <= 0 || !this.rng.chance(1 - Math.exp(-hazard))) continue;
      // Who gave it to them, in proportion to the risk from each route.
      const r = this.rng.next() * total;
      if (r < hHome) this.infect(pid, this.pickCarrier(firstIn, nextIn, hhKey, hhInf[hhKey]), pl, 'contact');
      else if (r < hHome + hHere) this.infect(pid, this.pickCarrier(firstAt, nextAt, pl, inf[pl]), pl, 'contact');
      else this.infect(pid, -1, pl, animals ? 'animal' : 'surface');
    }

    // Pigeons by day and foxes by night carry it from a place with a carrier in it to somewhere
    // new within their range. Places are emptier on the thinly simulated big maps, so the odds
    // rise with the same scale as contact away from home.
    if (jump > 0) {
      const range = night ? 900 : 400;
      const chance = Math.min(0.5, jump * this.spreadScale) * (night ? FOX_LANDS : PIGEON_LANDS);
      for (let s = 0; s < infPlaces.length; s++) {
        const pl = infPlaces[s];
        if (!this.rng.chance(chance)) continue;
        const from = places[pl];
        const target = this.placeGrid.randomWithin(from.x, from.y, range, this.random);
        if (target < 0 || !well[target]) continue; // nobody there to catch it
        const victims: number[] = [];
        for (let q = 0; q < N; q++) if (!health[q] && state[q] === PState.AtPlace && placeOf[q] === target) victims.push(q);
        if (victims.length) {
          const victim = this.rng.pick(victims);
          this.infect(victim, this.pickCarrier(firstAt, nextAt, pl, inf[pl]), target, 'animal');
        }
      }
    }
  }

  /** One of the infectious people in a chain (at a place, or in a household at home), picked evenly. */
  private pickCarrier(first: Int32Array, next: Int32Array, key: number, count: number): number {
    if (key < 0 || count <= 0) return -1;
    let q = first[key];
    for (let k = Math.floor(this.rng.next() * count); k > 0; k--) q = next[q];
    return q;
  }

  // ---------------------------------------------------------------- the authorities

  isIsolating(pid: number) { return this.found[pid] === 1 && this.time < this.isolatedUntil[pid]; }

  /**
   * Every game hour. Before the outbreak is noticed, GP reports from ill people and the
   * sheer size of the outbreak raise suspicion; at 100 it is noticed. After that, vaccine
   * research runs against the clock, random community testing finds carriers, and
   * contact tracers work back along the trail,
   * isolating the infected people they find and closing places where clusters started.
   * Infect 90% of the patch before the vaccine is ready to win.
   */
  private authorityStep() {
    const N = this.people.length;
    const d = this.disease;
    const share = this.infectedCount / N;
    const detected = this.detectedAt >= 0;
    // A bigger city has more doctors, testers and tracers, and takes longer to cross: the
    // authorities' numbers are set for Angel's 4,000 people and grow with the head count, and
    // the vaccine gets the same extra days as the Speed score's day to beat.
    const size = Math.max(1, N / 4000);
    const slower = 1 + Math.log2(size) / 8;
    // Lie low: fewer people at the doctor's, fewer tests, tracers with less to go on.
    const quiet = this.time < this.lowUntil ? 1 / 3 : 1;

    for (let pid = 0; pid < N; pid++) {
      if (this.reportAt[pid] > this.time) continue;
      this.reportAt[pid] = Infinity;
      this.reports++;
      if (!detected) this.suspicion += (quiet * d.reportWeight * this.difficulty.suspicionMult) / Math.sqrt(size);
      else this.traceQueue.push(pid);
    }

    if (!detected) {
      // A big enough outbreak gets noticed even with no symptoms: absences, clusters, tests.
      this.suspicion = Math.min(100, this.suspicion + quiet * (25 * share * share * this.difficulty.suspicionMult + this.difficulty.sizeNotice * share));
      if (this.suspicion >= 100) this.detect();
    } else {
      if (this.time >= this.vaccineStartAt) {
        const pressure = 1 + d.vaccinePressure * (this.illCount / N) + 3 * (this.deathCount / N);
        this.vaccine = Math.min(100, this.vaccine + (100 / (this.difficulty.vaccineDays * slower * 24)) * d.vaccineMult * pressure);
      }
      const days = (this.time - this.detectedAt) / DAY;
      // Community testing: random people tested every hour, more each day. Infected ones go to the tracers.
      const tests = Math.floor((8 + 8 * days) * d.testMult * this.difficulty.testMult * size * quiet);
      for (let i = 0; i < tests; i++) {
        const q = this.rng.int(0, N - 1);
        if (this.state[q] !== PState.Away && this.health[q] && !this.found[q]) this.traceQueue.unshift(q);
      }
      let capacity = Math.floor((4 + 3 * days) * this.difficulty.traceCapMult * d.traceCap * size * quiet);
      while (capacity > 0 && this.traceQueue.length) {
        if (this.trace(this.traceQueue.shift()!)) capacity--;
      }
    }

    // People come out of isolation and places reopen, so count who is isolating and what is shut now.
    let isolating = 0, shut = 0;
    for (let pid = 0; pid < N; pid++) if (this.found[pid] === 1 && this.time < this.isolatedUntil[pid] && this.health[pid] !== Health.Dead) isolating++;
    for (let pl = 0; pl < this.closedUntil.length; pl++) if (this.closedUntil[pl] > this.time) shut++;
    this.isolatedCount = isolating;
    if (isolating > this.peakIsolated) this.peakIsolated = isolating;
    this.closedCount = shut;

    if (this.infectedCount >= 0.9 * N) this.end('won');
    else if (this.vaccine >= 100) this.end('lost');
  }

  private detect() {
    this.detectedAt = this.time;
    this.shareAtDetect = this.infectedCount / this.people.length;
    this.vaccineStartAt = this.time + this.disease.testDelayHours * 60;
    this.say(news.detected(this), 0);
    // The people who reported in are where the tracers start.
    for (let pid = 0; pid < this.people.length; pid++) if (this.health[pid] === Health.Ill && this.rng.chance(0.6)) this.traceQueue.push(pid);
    if (!this.traceQueue.length && this.patientZero >= 0) this.traceQueue.push(this.rng.pick(this.log).to);
  }

  /** Tracers reach one person. Returns false if there was nothing to do (already found, or healthy). */
  private trace(pid: number): boolean {
    if (this.found[pid] || !this.health[pid] || this.health[pid] === Health.Dead) return false;
    const d = this.disease;
    if (this.rng.chance(d.falseNegative)) {
      this.found[pid] = 2;
    } else {
      this.found[pid] = 1;
      this.isolatedUntil[pid] = this.time + d.isolateDays * DAY;
      this.isolatedCount++;
      this.traced.push({ t: this.time, pid });
      if (this.traced.length > 400) this.traced.splice(0, 200);
      this.onRounds[pid] = 0;
      this.doing[pid] = 'Isolating at home';
      if (!(this.state[pid] === PState.AtPlace && this.place[pid] === this.people[pid].home)) this.travel(pid, this.people[pid].home);
    }
    // Places where several traced cases caught it are closed for three days.
    const w = this.infectedWhere[pid];
    if (w >= 0 && this.places[w].kind !== 'home' && ++this.clusterCount[w] >= 3 && this.closedUntil[w] <= this.time) {
      this.clusterCount[w] = 0; // three more traced cases after it reopens close it again
      this.closedUntil[w] = this.time + d.closeDays * DAY;
      this.closedCount++;
      this.closures++;
      if (this.firstClosureAt < 0) this.firstClosureAt = this.time;
      this.say(news.closed(this, w), 0);
    }
    // Work back and forward along the trail.
    const by = this.infectedBy[pid];
    if (by >= 0 && this.rng.chance(0.7 * d.traceMult)) this.traceQueue.push(by);
    for (const k of this.infectees.get(pid) ?? []) if (this.rng.chance(0.5 * d.traceMult)) this.traceQueue.push(k);
    return true;
  }

  /** An isolating person ignores it today (Isolation fatigue)? */
  private breaksIsolation(pid: number) {
    return hash01(pid + 7919, Math.floor(this.time / DAY)) < this.disease.isolateBreak;
  }

  /**
   * Every game hour: restless carriers (Restless, Super-spreader) at home in the daytime
   * may pop out to one of their usual cafés, shops or pubs for an hour or so.
   */
  private behaviourStep() {
    const d = this.disease;
    if (d.restless <= 0) return;
    const hour = (Math.floor(this.time) % DAY) / 60;
    if (hour < 9 || hour >= 22) return;
    for (let pid = 0; pid < this.people.length; pid++) {
      const h = this.health[pid];
      if (h !== Health.Carrier && !(h === Health.Ill && this.illButOut(pid))) continue;
      const p = this.people[pid];
      if (this.state[pid] !== PState.AtPlace || this.place[pid] !== p.home || this.isIsolating(pid) || p.age < 12) continue;
      if (!this.rng.chance(d.restless)) continue;
      const to = hour >= 18 ? p.pub : this.rng.chance(0.5) ? p.food : p.shop;
      if (to < 0 || to === p.home || this.closedUntil[to] > this.time) continue;
      this.doing[pid] = 'Popped out';
      this.travel(pid, to);
      this.errandPlace[pid] = to;
      this.errandQueue.push(pid, this.time + 45 + this.rng.next() * 60);
    }
  }

  private runErrands(now: number) {
    while (this.errandQueue.size && this.errandQueue.peekPriority() <= now) {
      const pid = this.errandQueue.pop();
      // Only head home if they are still where the errand took them.
      if (this.place[pid] === this.errandPlace[pid] && this.state[pid] !== PState.Away) {
        this.doing[pid] = 'Home';
        this.travel(pid, this.people[pid].home);
      }
      this.errandPlace[pid] = -1;
    }
  }

  /** Collapse: an ill person dies at home. */
  private die(pid: number) {
    this.health[pid] = Health.Dead;
    this.illCount--;
    this.deathCount++;
    this.deathAt[pid] = Infinity;
    this.onRounds[pid] = 0;
    this.doing[pid] = 'Died';
    this.settle(pid, this.people[pid].home);
    if (this.detectedAt < 0) this.suspicion = Math.min(100, this.suspicion + 8 * this.difficulty.suspicionMult);
    this.points++; // Collapse: every death earns a point
    this.award('first-death', 5, news.firstDeath(this));
  }

  private end(outcome: 'won' | 'lost') {
    this.outcome = outcome;
    this.outcomeAt = this.time;
    this.speed = 0;
    this.say(outcome === 'won' ? news.won(this) : news.lost(this), 0);
  }

  // ---------------------------------------------------------------- saving

  /** Everything needed to carry on later, as a copy. The town itself is rebuilt from the seed. */
  toSave(): SaveData {
    const N = this.people.length;
    // What people are doing: a short list of the different lines, and which one each person has.
    const doingText: string[] = [], doingIds = new Map<string, number>(), doing = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      let k = doingIds.get(this.doing[i]);
      if (k === undefined) { k = doingText.length; doingText.push(this.doing[i]); doingIds.set(this.doing[i], k); }
      doing[i] = k;
    }
    // Journeys under way, packed end to end.
    let trips = 0, nodes = 0, pts = 0;
    for (const t of this.trips) if (t) { trips++; nodes += t.nodes.length; pts += t.pts.length; }
    const tripWho = new Int32Array(trips), tripDepart = new Float64Array(trips), tripSeg = new Int32Array(trips), tripDest = new Int32Array(trips);
    const tripMode = new Uint8Array(trips), tripSpeed = new Float32Array(trips), tripToStop = new Uint8Array(trips);
    const tripNodeOff = new Int32Array(trips + 1), tripNodes = new Int32Array(nodes), tripPtOff = new Int32Array(trips + 1), tripPts = new Float32Array(pts);
    for (let pid = 0, k = 0; pid < N; pid++) {
      const t = this.trips[pid];
      if (!t) continue;
      tripWho[k] = pid; tripDepart[k] = t.depart; tripSeg[k] = t.seg; tripDest[k] = t.dest; tripMode[k] = t.mode; tripSpeed[k] = t.speed; tripToStop[k] = t.toStop ? 1 : 0;
      tripNodes.set(t.nodes, tripNodeOff[k]); tripNodeOff[k + 1] = tripNodeOff[k] + t.nodes.length;
      tripPts.set(t.pts, tripPtOff[k]); tripPtOff[k + 1] = tripPtOff[k] + t.pts.length;
      k++;
    }
    // The infection log, the same way.
    const L = this.log.length;
    let edges = 0;
    for (const e of this.log) edges += e.edges.length;
    const logT = new Float64Array(L), logBy = new Int32Array(L), logTo = new Int32Array(L), logWhere = new Int32Array(L), logVia = new Uint8Array(L);
    const logEdgeOff = new Int32Array(L + 1), logEdges = new Int32Array(edges);
    for (let i = 0; i < L; i++) {
      const e = this.log[i];
      logT[i] = e.t; logBy[i] = e.by; logTo[i] = e.to; logWhere[i] = e.where; logVia[i] = VIAS.indexOf(e.via);
      logEdges.set(e.edges, logEdgeOff[i]); logEdgeOff[i + 1] = logEdgeOff[i] + e.edges.length;
    }
    return {
      v: SAVE_VERSION,
      pack: this.pack.id, seed: this.seed, targetPeople: this.targetPeople, diseaseName: this.disease.name,
      difficulty: this.difficulty.id, unlocked: [...this.unlocked],
      savedAt: new Date().toISOString(),
      time: this.time, nextMinute: this.nextMinute, rng: this.rng.state,
      x: this.x.slice(), y: this.y.slice(), state: this.state.slice(), place: this.place.slice(), doing, doingText,
      onRounds: this.onRounds.slice(), rounds: this.roundsQueue.entries(),
      tripWho, tripDepart, tripSeg, tripDest, tripNodeOff, tripNodes, tripPtOff, tripPts, tripMode, tripSpeed,
      onBus: this.onBus.slice(), alightStop: this.alightStop.slice(), rideDest: this.rideDest.slice(),
      waitBus: this.waitBus.slice(), waitStop: this.waitStop.slice(), waitSince: this.waitSince.slice(), tripToStop,
      health: this.health.slice(), infectedAt: this.infectedAt.slice(), infectedBy: this.infectedBy.slice(),
      infectedWhere: this.infectedWhere.slice(), illAt: this.illAt.slice(), caughtVia: this.caughtVia.slice(),
      logT, logBy, logTo, logWhere, logVia, logEdgeOff, logEdges,
      trailTime: this.trailTime.slice(), trailDir: this.trailDir.slice(), trailCount: this.trailCount.slice(),
      contamUntil: this.contamUntil.slice(),
      patientZero: this.patientZero, points: this.points, owned: [...this.ownedOrder],
      news: this.news.slice(-40), milestones: [...this.milestones], lastDayRewarded: this.lastDayRewarded,
      infectedCount: this.infectedCount, illCount: this.illCount,
      suspicion: this.suspicion, reports: this.reports, detectedAt: this.detectedAt, vaccineStartAt: this.vaccineStartAt,
      vaccine: this.vaccine, outcome: this.outcome, outcomeAt: this.outcomeAt,
      found: this.found.slice(), isolatedUntil: this.isolatedUntil.slice(), isolatedCount: this.isolatedCount,
      closedUntil: this.closedUntil.slice(), closedCount: this.closedCount, closures: this.closures,
      reportAt: this.reportAt.slice(), clusterCount: this.clusterCount.slice(), traceQueue: Int32Array.from(this.traceQueue),
      deathCount: this.deathCount, deathAt: this.deathAt.slice(),
      errands: this.errandQueue.entries(), errandPlace: this.errandPlace.slice(),
      strain: this.strain, abilityReady: [...this.abilityReady], surgeUntil: this.surgeUntil, lowUntil: this.lowUntil,
      shareAtDetect: this.shareAtDetect, firstClosureAt: this.firstClosureAt, peakIsolated: this.peakIsolated, abilitiesUsed: this.abilitiesUsed,
      events: this.events.map((e) => ({ ...e })), nextEventId: this.nextEventId, hotspot: this.hotspot, hotspotUntil: this.hotspotUntil,
      eventsStopped: this.eventsStopped, eventsMissed: this.eventsMissed, lastCaseAt: Number.isFinite(this.lastCaseAt) ? this.lastCaseAt : -1e9,
    };
  }

  /** Rebuild a saved game: a fresh town from the same seed, then the saved state on top. */
  static fromSave(pack: MapPack, d: SaveData): Simulation {
    if (d.v !== SAVE_VERSION) throw new Error('This save is from an older version of the game.');
    const sim = new Simulation(pack, { seed: d.seed, targetPeople: d.targetPeople, diseaseName: d.diseaseName, difficulty: d.difficulty, unlocked: d.unlocked, strain: d.strain });
    if (d.x.length !== sim.population || d.trailTime.length !== sim.trailTime.length || d.closedUntil.length !== sim.places.length) {
      throw new Error('This save does not match the map.');
    }
    sim.time = d.time; sim.nextMinute = d.nextMinute; sim.rng.state = d.rng;
    sim.x.set(d.x); sim.y.set(d.y); sim.state.set(d.state); sim.place.set(d.place);
    for (let i = 0; i < d.doing.length; i++) sim.doing[i] = d.doingText[d.doing[i]] ?? 'Home';
    sim.onRounds.set(d.onRounds);
    for (let k = 0; k < d.tripWho.length; k++) {
      const pts = d.tripPts.slice(d.tripPtOff[k], d.tripPtOff[k + 1]);
      const who = d.tripWho[k], mode = d.tripMode?.[k] ?? Mode.Foot;
      sim.trips[who] = { pts, cum: distanceAlong(pts), nodes: d.tripNodes.slice(d.tripNodeOff[k], d.tripNodeOff[k + 1]), depart: d.tripDepart[k], seg: d.tripSeg[k], dest: d.tripDest[k], speed: d.tripSpeed?.[k] ?? sim.people[who].speed, mode, toStop: !!d.tripToStop?.[k] };
      sim.mode[who] = mode;
    }
    sim.health.set(d.health); sim.infectedAt.set(d.infectedAt); sim.infectedBy.set(d.infectedBy); sim.infectedWhere.set(d.infectedWhere);
    sim.illAt.set(d.illAt);
    sim.caughtVia.set(d.caughtVia);
    for (let i = 0; i < d.logT.length; i++) {
      const by = d.logBy[i], to = d.logTo[i];
      sim.log.push({ t: d.logT[i], by, to, where: d.logWhere[i], via: VIAS[d.logVia[i]] ?? 'contact', edges: d.logEdges.slice(d.logEdgeOff[i], d.logEdgeOff[i + 1]) });
      if (by >= 0) { const l = sim.infectees.get(by); if (l) l.push(to); else sim.infectees.set(by, [to]); }
    }
    sim.trailTime.set(d.trailTime); sim.trailDir.set(d.trailDir); sim.trailCount.set(d.trailCount);
    sim.contamUntil.set(d.contamUntil);
    sim.trailVersion++;
    for (let e = 0; e < sim.trailTime.length; e++) if (sim.trailTime[e] >= 0) sim.trailDirty.push(e);
    sim.patientZero = d.patientZero; sim.points = d.points;
    for (const id of d.owned) { sim.owned.add(id); sim.ownedOrder.push(id); }
    sim.rebuildDisease();
    sim.news.push(...d.news);
    for (const m of d.milestones) sim.milestones.add(m);
    sim.lastDayRewarded = d.lastDayRewarded;
    sim.infectedCount = d.infectedCount; sim.illCount = d.illCount;
    sim.suspicion = d.suspicion; sim.reports = d.reports; sim.detectedAt = d.detectedAt; sim.vaccineStartAt = d.vaccineStartAt;
    sim.vaccine = d.vaccine; sim.outcome = d.outcome; sim.outcomeAt = d.outcomeAt;
    sim.found.set(d.found); sim.isolatedUntil.set(d.isolatedUntil); sim.isolatedCount = d.isolatedCount;
    sim.closedUntil.set(d.closedUntil); sim.closedCount = d.closedCount; sim.closures = d.closures;
    sim.reportAt.set(d.reportAt);
    sim.clusterCount.set(d.clusterCount); sim.traceQueue = Array.from(d.traceQueue);
    sim.deathCount = d.deathCount;
    sim.deathAt.set(d.deathAt);
    for (const [id, t] of d.errands) sim.errandQueue.push(id, t);
    sim.errandPlace.set(d.errandPlace);
    for (const [id, t] of d.rounds) sim.roundsQueue.push(id, t);
    d.abilityReady.forEach((t, i) => { if (i < sim.abilityReady.length) sim.abilityReady[i] = t; });
    sim.surgeUntil = d.surgeUntil; sim.lowUntil = d.lowUntil;
    if (d.onBus && d.alightStop && d.rideDest && d.onBus.length === sim.population) {
      for (let pid = 0; pid < d.onBus.length; pid++) {
        const b = d.onBus[pid];
        if (b < 0 || b >= sim.buses.count) continue;
        sim.onBus[pid] = b; sim.alightStop[pid] = d.alightStop[pid]; sim.rideDest[pid] = d.rideDest[pid];
        sim.mode[pid] = Mode.Bus; sim.riders[b].push(pid);
      }
    }
    if (d.waitBus && d.waitStop && d.waitSince && d.waitBus.length === sim.population) {
      for (let pid = 0; pid < d.waitBus.length; pid++) {
        const b = d.waitBus[pid];
        if (b < 0 || b >= sim.buses.count || sim.onBus[pid] >= 0) continue;
        sim.waitBus[pid] = b; sim.waitStop[pid] = d.waitStop[pid]; sim.waitSince[pid] = d.waitSince[pid];
        sim.alightStop[pid] = d.alightStop?.[pid] ?? -1; sim.rideDest[pid] = d.rideDest?.[pid] ?? -1;
        sim.waiters.add(pid);
      }
    }
    if (sim.buses.count) sim.moveBuses();
    sim.shareAtDetect = d.shareAtDetect; sim.firstClosureAt = d.firstClosureAt; sim.peakIsolated = d.peakIsolated; sim.abilitiesUsed = d.abilitiesUsed;
    for (const e of d.events ?? []) if (e.place >= 0 && e.place < sim.places.length) sim.events.push({ ...e });
    sim.nextEventId = d.nextEventId ?? sim.events.reduce((m, e) => Math.max(m, e.id + 1), 1);
    sim.hotspot = d.hotspot ?? -1; sim.hotspotUntil = d.hotspotUntil ?? -1;
    sim.eventsStopped = d.eventsStopped ?? 0; sim.eventsMissed = d.eventsMissed ?? 0; sim.lastCaseAt = d.lastCaseAt ?? -1e9;
    return sim;
  }

  private readonly ratNb: (Int32Array | undefined)[] = [];
  private readonly petNb: (Int32Array | undefined)[] = [];
  /** Places rats can reach from here: within 40 m, in a different building. Worked out when first needed. */
  private ratsReach(pl: number): Int32Array {
    let list = this.ratNb[pl];
    if (!list) {
      const p = this.places[pl], out: number[] = [];
      this.placeGrid.forEachWithin(p.x, p.y, 40.5, (q) => {
        const o = this.places[q];
        if (q !== pl && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < 40 * 40 && o.building !== p.building) out.push(q);
      });
      this.ratNb[pl] = list = Int32Array.from(out);
    }
    return list;
  }

  /** Homes that pets wander between from this home: within 120 m. Worked out when first needed. */
  private petsReach(pl: number): Int32Array {
    let list = this.petNb[pl];
    if (!list) {
      const p = this.places[pl], out: number[] = [];
      if (p.kind === 'home') this.placeGrid.forEachWithin(p.x, p.y, 120.5, (q) => {
        const o = this.places[q];
        if (q !== pl && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < 120 * 120 && o.kind === 'home') out.push(q);
      });
      this.petNb[pl] = list = Int32Array.from(out);
    }
    return list;
  }

  /**
   * The household someone is part of at this place for close contact: their own at home,
   * or their childminder's while being minded there. -1 anywhere else.
   */
  private householdAt(pid: number, pl: number): number {
    if (pl === this.homeOf[pid]) return this.hhOf[pid];
    if (pl === this.minderOf[pid]) return this.minderHh[pid];
    return -1;
  }

  /**
   * The streets the disease travelled along to reach a new person: from where the
   * carrier caught it (patient zero: where they started) to where they passed it on.
   */
  private routeOfInfection(by: number, where: number, atNode = -1): Int32Array {
    if (by < 0 || (where < 0 && atNode < 0)) return new Int32Array(0);
    const fromPlace = this.infectedWhere[by] >= 0 ? this.infectedWhere[by] : this.people[by].home;
    const a = this.places[fromPlace].node, b = where >= 0 ? this.places[where].node : atNode;
    if (a === b) return new Int32Array(0);
    const nodes = this.graph.route(a, b);
    const edges: number[] = [];
    for (let i = 1; i < nodes.length; i++) {
      const e = this.graph.edgeBetween(nodes[i - 1], nodes[i]);
      if (e < 0) continue;
      edges.push(e);
      this.trailDir[e] = this.graph.edgeNodes[e * 2] === nodes[i - 1] ? 1 : -1;
      if (this.trailCount[e] < 65535) this.trailCount[e]++;
    }
    return Int32Array.from(edges);
  }

  /** How someone caught it, or null if healthy. */
  viaOf(pid: number): Via | null {
    const i = this.caughtVia[pid];
    return i >= 0 ? this.log[i].via : null;
  }

  /** Streets for "Show trail": the chain from patient zero to this person, and on to everyone they infected. */
  trailFor(pid: number): Set<number> {
    const out = new Set<number>();
    for (let q = pid, guard = 0; q >= 0 && guard < 10000; q = this.infectedBy[q], guard++) {
      const i = this.caughtVia[q];
      if (i >= 0) for (const e of this.log[i].edges) out.add(e);
    }
    for (const k of this.infectees.get(pid) ?? []) {
      const i = this.caughtVia[k];
      if (i >= 0) for (const e of this.log[i].edges) out.add(e);
    }
    return out;
  }

  /** The rest of someone's current journey, from where they are now: [x0, y0, x1, y1, ...]. */
  remainingRoute(pid: number): Float32Array | null {
    const t = this.trips[pid];
    if (!t) return null;
    const rest = t.pts.subarray((t.seg + 1) * 2);
    const out = new Float32Array(rest.length + 2);
    out[0] = this.x[pid]; out[1] = this.y[pid];
    out.set(rest, 2);
    return out;
  }

  /** Put someone straight into a place with no journey. */
  private settle(pid: number, placeId: number) {
    if (this.onBus[pid] >= 0) this.leaveBus(pid);
    if (this.waitBus[pid] >= 0) this.stopWaiting(pid);
    this.mode[pid] = Mode.Foot;
    const [x, y] = this.spotInside(pid, this.places[placeId]);
    this.x[pid] = x; this.y[pid] = y;
    this.state[pid] = PState.AtPlace;
    this.place[pid] = placeId;
    this.trips[pid] = null;
  }

  /**
   * A stable spot for this person inside a place, scattered over the building's real
   * footprint (not a circle round its centre), so big blocks do not show one round clump
   * and L-shaped or courtyard buildings keep everyone on the roof.
   */
  private spotInside(pid: number, pl: Place): [number, number] {
    const b = pl.building >= 0 ? this.pack.buildings[pl.building] : undefined;
    if (!b) {
      const a = hash01(pid, pl.id) * Math.PI * 2;
      const r = Math.sqrt(hash01(pl.id, pid)) * pl.radius;
      return [pl.x + Math.cos(a) * r, pl.y + Math.sin(a) * r];
    }
    const box = this.footprintBox(pl.building);
    for (let i = 0; i < 24; i++) {
      // Keep away from the very edge of the roof: sample, then pull 15% towards the middle.
      let x = box[0] + hash01(pid * 31 + i, pl.id) * (box[2] - box[0]);
      let y = box[1] + hash01(pl.id * 17 + i, pid) * (box[3] - box[1]);
      if (!inFootprint(x, y, b)) continue;
      const nx = x + (b.c[0] - x) * 0.15, ny = y + (b.c[1] - y) * 0.15;
      if (inFootprint(nx, ny, b)) { x = nx; y = ny; }
      return [x, y];
    }
    return [b.c[0], b.c[1]];
  }

  private readonly boxes = new Map<number, [number, number, number, number]>();
  private footprintBox(bi: number) {
    let box = this.boxes.get(bi);
    if (!box) {
      const r = this.pack.buildings[bi].outer;
      box = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i < r.length; i += 2) {
        box[0] = Math.min(box[0], r[i]); box[1] = Math.min(box[1], r[i + 1]);
        box[2] = Math.max(box[2], r[i]); box[3] = Math.max(box[3], r[i + 1]);
      }
      this.boxes.set(bi, box);
    }
    return box;
  }
}

/** Distance travelled by each point of a path [x0, y0, x1, y1, ...], from its start. */
function distanceAlong(pts: Float32Array): Float32Array {
  const cum = new Float32Array(pts.length / 2);
  for (let i = 1; i < cum.length; i++) {
    const dx = pts[i * 2] - pts[i * 2 - 2], dy = pts[i * 2 + 1] - pts[i * 2 - 1];
    cum[i] = cum[i - 1] + Math.sqrt(dx * dx + dy * dy);
  }
  return cum;
}

function inFootprint(x: number, y: number, b: Building) {
  if (!pointInRing(x, y, b.outer)) return false;
  return !(b.holes ?? []).some((h) => pointInRing(x, y, h));
}

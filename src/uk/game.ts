// What the UK map draws: one game, played alone on this computer (LocalGame, the single-strain
// model) or head to head against someone else through the game server (RemoteGame). The map
// only asks these questions, so it draws either the same way.

import { UkModel, type UkData } from './model';
import type { City, Flight, MapEvent, Move, Reach, Side, StrainState, Via } from './versus-model';

export interface FirstCase { side: Side; day: number; area: number; from: number; commuters: number; via?: Via; route?: number }

export interface Game {
  /** How many strains (1 alone, 2 head to head). */
  readonly sides: 1 | 2;
  /** Which strain is mine (-1 when watching someone else's game). */
  readonly me: Side | -1;
  readonly started: boolean;
  readonly hours: number;
  readonly speed: number;
  /** People who have strain k now, and who have had it, in area i. */
  active(k: Side, i: number): number;
  had(k: Side, i: number): number;
  reachedAt(k: Side, i: number): number;
  reachedFrom(k: Side, i: number): number;
  /** Game hour strain k last carried a first case along this link, or -1. */
  linkCarried(k: Side, link: number): number;
  readonly firstCases: FirstCase[];
  /** Click on an area: start there, if I have not started yet. */
  click(area: number): void;
  setSpeed(v: number): void;
  /** Run on by this many real seconds (only the local game runs itself). */
  tick(seconds: number): void;
}

/** Game hours per real second at each speed. */
export const SPEEDS = [0, 2.4, 4.8];

export class LocalGame implements Game {
  readonly sides = 1 as const;
  readonly me = 0 as const;
  speed = 0;
  private acc = 0;
  private readonly firsts: FirstCase[] = [];
  constructor(readonly model: UkModel) {}
  get started() { return this.model.started; }
  get hours() { return this.model.hours; }
  active(_k: Side, i: number) { return this.model.E[i] + this.model.I[i]; }
  had(_k: Side, i: number) { return this.model.R[i]; }
  reachedAt(_k: Side, i: number) { return this.model.reachedAt[i]; }
  reachedFrom(_k: Side, i: number) { return this.model.reachedFrom[i]; }
  linkCarried(_k: Side, link: number) { return this.model.linkCarried[link]; }
  get firstCases() {
    for (let n = this.firsts.length; n < this.model.reached.length; n++) this.firsts.push({ side: 0, ...this.model.reached[n] });
    return this.firsts;
  }
  click(area: number) { if (!this.model.started) { this.model.start(area); this.speed = 1; } }
  setSpeed(v: number) { this.speed = v; }
  tick(seconds: number) {
    if (!this.model.started || !this.speed) return;
    this.acc += seconds * SPEEDS[this.speed];
    const whole = Math.floor(this.acc);
    if (whole) { this.model.advance(whole); this.acc -= whole; }
  }
}

/** The state the game server sends a few times a second (see versus-server.ts). */
export interface VersusState {
  full: boolean;
  hours: number; speed: number; winner: Side | 'draw' | null;
  strains: [StrainState, StrainState]; players: boolean[];
  active: [number[], number[]]; had: [number[], number[]];
  reachedStart: number; reached: Reach[];
  flightsStart: number; flights: Flight[];
  /** Areas locked down now. */
  locked: number[];
  moves: Move[];
  events: MapEvent[];
  cities: City[];
}

export class RemoteGame implements Game {
  readonly sides = 2 as const;
  me: Side | -1 = -1;
  state: VersusState | null = null;
  readonly firstCases: FirstCase[] = [];
  private readonly reachedAtArr: [Float64Array, Float64Array];
  private readonly reachedFromArr: [Int32Array, Int32Array];
  private readonly carried: [Float64Array, Float64Array];
  /** Flights carrying a strain that took off in the last two days. */
  flights: Flight[] = [];
  private flightsEnd = 0;
  /** Areas locked down now. */
  locked = new Set<number>();
  /** The last thing the server turned down, for the page to show. */
  error: { msg: string; at: number } | null = null;
  private readonly id: string;

  constructor(readonly data: UkData) {
    const n = data.areas.length, L = data.links.length;
    this.reachedAtArr = [new Float64Array(n).fill(-1), new Float64Array(n).fill(-1)];
    this.reachedFromArr = [new Int32Array(n).fill(-1), new Int32Array(n).fill(-1)];
    this.carried = [new Float64Array(L).fill(-1), new Float64Array(L).fill(-1)];
    // Keep the same player (and side) across a reload of this tab.
    let id = sessionStorage.getItem('poc.versus.id');
    if (!id) { id = Math.random().toString(36).slice(2); sessionStorage.setItem('poc.versus.id', id); }
    this.id = id;
    const hot = import.meta.hot;
    if (!hot) throw new Error('Head to head needs the game server (the dev server).');
    hot.on('versus:you', (d: { side: Side | -1 }) => { this.me = d.side; });
    hot.on('versus:error', (d: { msg: string }) => { this.error = { msg: d.msg, at: performance.now() }; });
    hot.on('versus:state', (s: VersusState) => this.receive(s));
    hot.send('versus:hello', { id });
    setInterval(() => hot.send('versus:ping', { id }), 2000);
  }

  private send(event: string, d: object = {}) { import.meta.hot?.send(`versus:${event}`, { id: this.id, ...d }); }

  private receive(s: VersusState) {
    if (s.full) { this.clear(); this.flights = []; this.flightsEnd = s.flightsStart; }
    // Missed some: ask for everything.
    if (s.reachedStart !== this.firstCases.length || s.flightsStart !== this.flightsEnd) { this.send('hello'); return; }
    this.flights.push(...s.flights);
    this.flightsEnd += s.flights.length;
    if (this.flights.length && this.flights[0].land < s.hours - 48) this.flights = this.flights.filter((f) => f.land > s.hours - 48);
    this.locked = new Set(s.locked);
    for (const r of s.reached) {
      this.firstCases.push(r);
      this.reachedAtArr[r.side][r.area] = r.day;
      this.reachedFromArr[r.side][r.area] = r.from;
      if (r.link >= 0) this.carried[r.side][r.link] = r.day * 24;
    }
    this.state = s;
  }

  private clear() {
    this.firstCases.length = 0;
    for (const k of [0, 1]) { this.reachedAtArr[k].fill(-1); this.reachedFromArr[k].fill(-1); this.carried[k].fill(-1); }
  }

  get started() { return !!this.state && (this.state.strains[0].placed || this.state.strains[1].placed); }
  get hours() { return this.state?.hours ?? 0; }
  get speed() { return this.state?.speed ?? 0; }
  active(k: Side, i: number) { return this.state?.active[k][i] ?? 0; }
  had(k: Side, i: number) { return this.state?.had[k][i] ?? 0; }
  reachedAt(k: Side, i: number) { return this.reachedAtArr[k][i]; }
  reachedFrom(k: Side, i: number) { return this.reachedFromArr[k][i]; }
  linkCarried(k: Side, link: number) { return this.carried[k][link]; }
  /** Head to head, you start by picking a person (see main.ts), so a click on an area does nothing here. */
  click() { /* see place() */ }
  /** Start my strain with this person. */
  place(area: number, zero: { name: string; x: number; y: number }) { if (this.me !== -1 && !this.state?.strains[this.me].placed) this.send('place', { area, zero }); }
  setSpeed(v: number) { this.send('speed', { v }); }
  buy(skill: string) { this.send('buy', { skill }); }
  play(slot: number, area = -1) { this.send('play', { slot, area }); }
  claim(event: number) { this.send('claim', { event }); }
  street(act: string, area: number) { this.send('street', { act, area }); }
  reset() { this.send('reset'); }
  tick() { /* the server runs the clock */ }
}

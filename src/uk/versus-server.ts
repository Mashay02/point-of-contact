// The head-to-head game server: one shared game, run here so neither player's browser is in
// charge. It rides on the dev server's own live connection (Vite's websocket), so there is
// nothing extra to install or open. The first player in is Red, the second Teal; anyone
// after that watches. Players send what they do (start, upgrades, speed); the server sends
// everyone the state of the map a few times a second.

import { VersusModel, type Side } from './versus-model';
import type { UkData } from './model';

/** Game hours per real second at each speed: 1x plays the whole 120 days in 20 minutes. */
const SPEEDS = [0, 2.4, 4.8];

interface Client { send(event: string, payload?: unknown): void }
interface Hub {
  on(event: string, cb: (data: any, client: Client) => void): void;
  send(event: string, payload?: unknown): void;
}

/** Start the game server on the dev server's live connection, with the UK map's data. */
export function attach(ws: Hub, data: UkData) {
  let model = new VersusModel(data);
  /** Who has which side: player id -> side, and when each was last heard from. */
  const sides: [string | null, string | null] = [null, null];
  const lastSeen = new Map<string, number>();
  let sentReached = 0, sentFlights = 0;

  const sideOf = (id: string): Side | -1 => (sides[0] === id ? 0 : sides[1] === id ? 1 : -1);
  const round = (a: Float64Array, b?: Float64Array) => Array.from(a, (v, i) => Math.round(v + (b ? b[i] : 0)));
  const snapshot = (full: boolean) => {
    const recent = model.flights.findIndex((f) => f.land > model.hours - 48);
    const fStart = full ? (recent < 0 ? model.flights.length : recent) : sentFlights;
    return {
    full,
    hours: model.hours, speed: model.speed, winner: model.winner,
    strains: model.strains, players: sides.map((s) => s !== null),
    active: [round(model.E[0], model.I[0]), round(model.E[1], model.I[1])],
    had: [round(model.R[0]), round(model.R[1])],
    reachedStart: full ? 0 : sentReached,
    reached: model.reached.slice(full ? 0 : sentReached),
    // Flights: only the recent ones on a full send (older ones have landed long ago).
    flightsStart: fStart,
    flights: model.flights.slice(fStart),
    moves: model.moves,
    events: model.events,
    cities: model.cities,
    locked: Array.from(model.lockUntil).flatMap((u, i) => (u > model.hours ? [i] : [])),
    };
  };

  ws.on('versus:hello', (d: { id: string }, client) => {
    if (!d?.id) return;
    lastSeen.set(d.id, Date.now());
    if (sideOf(d.id) === -1) {
      const free = sides.indexOf(null);
      if (free >= 0) sides[free] = d.id;
    }
    client.send('versus:you', { side: sideOf(d.id) });
    client.send('versus:state', snapshot(true));
  });
  ws.on('versus:ping', (d: { id: string }) => { if (d?.id) lastSeen.set(d.id, Date.now()); });
  const act = (name: string, fn: (side: Side, d: any) => string | null) => ws.on(`versus:${name}`, (d: any, client) => {
    const side = sideOf(d?.id);
    if (side === -1) { client.send('versus:error', { msg: 'You are watching this game' }); return; }
    const why = fn(side, d);
    if (why) client.send('versus:error', { msg: why });
  });
  act('place', (side, d) => model.place(side, Number(d.area), d.zero));
  act('buy', (side, d) => model.buy(side, String(d.skill)));
  act('play', (side, d) => model.play(side, Number(d.slot), Number(d.area)));
  act('claim', (side, d) => model.claim(side, Number(d.event)));
  act('street', (side, d) => model.street(side, String(d.act), Number(d.area)));
  act('speed', (_side, d) => {
    if (!model.started) return 'Waiting for both players to pick patient zero';
    if (model.winner === null) model.speed = Math.min(SPEEDS.length - 1, Math.max(0, Number(d.v) | 0));
    return null;
  });
  act('reset', () => { model = new VersusModel(data); sentReached = 0; sentFlights = 0; ws.send('versus:state', snapshot(true)); return null; });

  // The clock, and the broadcast.
  let acc = 0, ticks = 0;
  setInterval(() => {
    acc += 0.1 * SPEEDS[model.speed];
    const whole = Math.floor(acc);
    if (whole) { model.advance(whole); acc -= whole; }
    // A side whose player has gone quiet for 10 seconds is free for someone else.
    for (const k of [0, 1] as Side[]) {
      const id = sides[k];
      if (id && Date.now() - (lastSeen.get(id) ?? 0) > 10000) sides[k] = null;
    }
    if (++ticks % 2 === 0) {
      ws.send('versus:state', snapshot(false));
      sentReached = model.reached.length;
      sentFlights = model.flights.length;
    }
  }, 100);
}

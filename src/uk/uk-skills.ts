// Ryan's skill tree (src/sim/skills.ts: the same seven branches, names, icons, costs and
// shape) for the head-to-head UK map. His descriptions say what each skill does on his
// street-level map; this map counts people by council area, so each skill here works on the
// numbers the UK map has, and its description says exactly that. Everything is open from
// the start of every game: there is nothing to unlock between games.

import { BRANCHES, EDGES, SKILLS } from '../sim/skills';

/** What a strain's skills come to. Multipliers start at 1, additions at 0. */
export interface Fx {
  /** Spread inside every area, and extra inside big places (over 250,000 people). */
  local: number; crowd: number;
  /** How often commuters and flights carry it to a new area. */
  commute: number; air: number;
  /** Animals carrying it to nearby areas: how far (km) and how strongly. */
  nearKm: number; near: number;
  /** Share of cases that show (and get noticed), and share of those who go out anyway. */
  seen: number; goOut: number;
  /** How much of what shows the authorities notice. */
  hide: number;
  /** Vaccine research speed, how much illness speeds it, and points knocked off when bought. */
  vaccine: number; vaxPressure: number; knock: number;
  /** Lockdowns: days they last, how much leaks through them, how many cases bring one on. */
  lockDays: number; lockLeak: number; lockAt: number;
  /** Points for each 20,000 people who fall ill, and share of the ill who die. */
  illPoints: number; deaths: number;
  /** Catching it at home from the water, in areas it has reached (share of the healthy a day). */
  water: number;
}

export const baseFx = (): Fx => ({
  local: 1, crowd: 1, commute: 1, air: 1, nearKm: 0, near: 1, seen: 0.2, goOut: 0, hide: 1,
  vaccine: 1, vaxPressure: 1, knock: 0, lockDays: 10, lockLeak: 0, lockAt: 1, illPoints: 0, deaths: 0, water: 0,
});

interface UkSkill { desc: string; apply: (f: Fx) => void }
const pct = (m: number) => `${Math.round((m - 1) * 100)}%`;
const local = (m: number): UkSkill['apply'] => (f) => { f.local *= m; };

export const UK_SKILLS: Record<string, UkSkill> = {
  // ---- Airways
  coughing: { desc: `Carriers cough: it spreads ${pct(1.15)} faster in every area, but 10% more of them show it and get noticed.`, apply: (f) => { f.local *= 1.15; f.seen += 0.1; } },
  sneezing: { desc: `Passers-by in the street catch it: ${pct(1.1)} faster spread in every area.`, apply: local(1.1) },
  deepcough: { desc: `Spreads through homes, offices and schools: ${pct(1.12)} faster in every area, but another 10% show it.`, apply: (f) => { f.local *= 1.12; f.seen += 0.1; } },
  lingering: { desc: `Hangs in the air after a carrier leaves: ${pct(1.15)} faster spread in every area.`, apply: local(1.15) },
  crowds: { desc: `The bigger the place, the more it spreads: ${pct(1.3)} faster in areas of more than 250,000 people.`, apply: (f) => { f.crowd *= 1.3; } },
  vents: { desc: `Travels through the shared air in blocks of flats: ${pct(1.15)} faster in big places, and ${pct(1.05)} faster everywhere.`, apply: (f) => { f.crowd *= 1.15; f.local *= 1.05; } },
  finedroplets: { desc: `Droplets so fine they hang everywhere: ${pct(1.12)} faster spread in every area.`, apply: local(1.12) },
  carriages: { desc: `Packed trains and buses: commuters carry it to new areas ${pct(1.3)} more often.`, apply: (f) => { f.commute *= 1.3; } },
  aircon: { desc: `Shared air in offices, shops and planes: ${pct(1.1)} faster spread in every area, and flights carry it ${pct(1.3)} more often.`, apply: (f) => { f.local *= 1.1; f.air *= 1.3; } },
  airborne: { desc: `Fully airborne: ${pct(1.3)} faster spread in every area, and flights carry it ${pct(1.5)} more often.`, apply: (f) => { f.local *= 1.3; f.air *= 1.5; } },
  // ---- Touch
  dirtyhands: { desc: `Handshakes and shared things: ${pct(1.12)} faster spread in every area.`, apply: local(1.12) },
  surfaces: { desc: `Survives on door handles and counters: ${pct(1.1)} faster spread in every area.`, apply: local(1.1) },
  sharedfood: { desc: `Cafés and pubs pass it round: ${pct(1.12)} faster spread in every area.`, apply: local(1.12) },
  cash: { desc: `Every till becomes a hand-off: ${pct(1.1)} faster spread in every area, and ${pct(1.1)} more in big places.`, apply: (f) => { f.local *= 1.1; f.crowd *= 1.1; } },
  transport: { desc: `Caught on the bus and the train and taken home: commuters carry it to new areas ${pct(1.5)} more often.`, apply: (f) => { f.commute *= 1.5; } },
  takeaways: { desc: `Deliveries carry it to the door: ${pct(1.1)} faster spread in every area.`, apply: local(1.1) },
  doorhandles: { desc: `Every door handle passes it on: ${pct(1.1)} faster spread in every area.`, apply: local(1.1) },
  rail: { desc: `Packed rush-hour trains: commuters carry it to new areas ${pct(1.6)} more often.`, apply: (f) => { f.commute *= 1.6; } },
  apps: { desc: `Couriers on every doorstep: ${pct(1.08)} faster spread in every area, and commuters carry it ${pct(1.1)} more often.`, apply: (f) => { f.local *= 1.08; f.commute *= 1.1; } },
  water: { desc: 'Gets into the water: in every area it has reached, a few healthy people catch it at home each day without meeting a carrier.', apply: (f) => { f.water += 0.00004; } },
  // ---- Animals
  rats: { desc: 'Rats carry it to nearby areas, up to 10 km away, without anyone travelling.', apply: (f) => { f.nearKm = Math.max(f.nearKm, 10); } },
  pigeons: { desc: 'Pigeons drop it somewhere new: animals now carry it up to 25 km.', apply: (f) => { f.nearKm = Math.max(f.nearKm, 25); } },
  pets: { desc: `Dogs and cats pass it between homes: ${pct(1.08)} faster spread in every area.`, apply: local(1.08) },
  fleas: { desc: `Fleas move it between animals and people: animals carry it to nearby areas ${pct(1.5)} more often, and ${pct(1.05)} faster spread everywhere.`, apply: (f) => { f.near *= 1.5; f.local *= 1.05; } },
  foxes: { desc: 'Foxes roam at night: animals now carry it up to 40 km.', apply: (f) => { f.nearKm = Math.max(f.nearKm, 40); } },
  bins: { desc: 'Bins become meeting points: animals carry it to nearby areas twice as often.', apply: (f) => { f.near *= 2; } },
  sewers: { desc: `Rats run the sewers: animals carry it to nearby areas ${pct(1.6)} more often.`, apply: (f) => { f.near *= 1.6; } },
  nightraids: { desc: 'Foxes raid further every night: animals carry it 15 km further.', apply: (f) => { if (f.nearKm) f.nearKm += 15; } },
  strays: { desc: `Strays roam between homes: ${pct(1.1)} faster spread in every area.`, apply: local(1.1) },
  speciesjump: { desc: 'Passes freely between animals and people: animals carry it to nearby areas twice as often.', apply: (f) => { f.near *= 2; } },
  // ---- Stealth
  slowonset: { desc: 'Symptoms take longer to show: the authorities notice 20% fewer cases.', apply: (f) => { f.hide *= 0.8; } },
  mildcases: { desc: 'Some ill people feel well enough to carry on: 40% of those who show it keep going out and passing it on.', apply: (f) => { f.goOut += 0.4; } },
  cold: { desc: 'People shrug it off as a cold: another 30% of those who show it keep going out, and 15% fewer cases are noticed.', apply: (f) => { f.goOut += 0.3; f.hide *= 0.85; } },
  hardtotest: { desc: 'Tests take longer to develop: 30% fewer cases noticed, and vaccine research 10% slower.', apply: (f) => { f.hide *= 0.7; f.vaccine *= 0.9; } },
  falseneg: { desc: 'Tests come back clear: lockdowns against it are leakier, letting another 15% of its spread through.', apply: (f) => { f.lockLeak += 0.15; } },
  scrambled: { desc: 'Contact tracers lose the thread: an area needs half as many cases again before it locks down.', apply: (f) => { f.lockAt *= 1.5; } },
  quietcarriers: { desc: 'Even ill people rarely see a doctor: 40% fewer cases noticed.', apply: (f) => { f.hide *= 0.6; } },
  lostsystem: { desc: 'Results go missing: lockdowns let another 10% of its spread through.', apply: (f) => { f.lockLeak += 0.1; } },
  fakeaddress: { desc: 'Contacts give the wrong details: an area needs 30% more cases before it locks down.', apply: (f) => { f.lockAt *= 1.3; } },
  mutation: { desc: 'Changes fast enough to undo vaccine work: knocks 15 points off its vaccine bar when bought, and research runs a quarter slower.', apply: (f) => { f.knock += 15; f.vaccine *= 0.75; } },
  // ---- Daily life
  restless: { desc: `Carriers pop out to the shops and cafés: ${pct(1.08)} faster spread in every area.`, apply: local(1.08) },
  rushhour: { desc: `Weekday rush hours: commuters carry it to new areas ${pct(1.3)} more often.`, apply: (f) => { f.commute *= 1.3; } },
  schoolgate: { desc: `Packed school gates and classrooms: ${pct(1.1)} faster spread in every area.`, apply: local(1.1) },
  nightowl: { desc: `Late nights out: ${pct(1.15)} faster spread in big places.`, apply: (f) => { f.crowd *= 1.15; } },
  matchday: { desc: `Weekends in the pub for the football: ${pct(1.2)} faster spread in big places.`, apply: (f) => { f.crowd *= 1.2; } },
  playdates: { desc: `Children visit each other after school: ${pct(1.08)} faster spread in every area.`, apply: local(1.08) },
  lastorders: { desc: `One more for the road: ${pct(1.08)} faster spread in every area, and 15% of those who show it still go out.`, apply: (f) => { f.local *= 1.08; f.goOut += 0.15; } },
  derby: { desc: `The big game packs every pub: ${pct(1.2)} faster spread in big places, and commuters carry it ${pct(1.15)} more often.`, apply: (f) => { f.crowd *= 1.2; f.commute *= 1.15; } },
  sleepovers: { desc: `Children stay over at friends' homes: ${pct(1.08)} faster spread in every area.`, apply: local(1.08) },
  superspreader: { desc: `Carriers cannot sit still: ${pct(1.25)} faster spread in every area, and ${pct(1.15)} more in big places.`, apply: (f) => { f.local *= 1.25; f.crowd *= 1.15; } },
  // ---- Resistance
  toughshell: { desc: 'Harder to study in the lab: vaccine research against it runs 8% slower.', apply: (f) => { f.vaccine *= 0.92; } },
  shrugsoff: { desc: 'Treatment barely helps, so the authorities worry less: illness speeds up the vaccine half as much.', apply: (f) => { f.vaxPressure *= 0.5; } },
  slippery: { desc: 'Hard to pin down: lockdowns let another 10% of its spread through.', apply: (f) => { f.lockLeak += 0.1; } },
  shapeshifter: { desc: 'Keeps changing its outer coat: vaccine research 15% slower.', apply: (f) => { f.vaccine *= 0.85; } },
  testdodger: { desc: 'Hides from swabs: 25% fewer cases noticed.', apply: (f) => { f.hide *= 0.75; } },
  'fatigue-iso': { desc: 'People get fed up of staying in: lockdowns let another 20% of its spread through.', apply: (f) => { f.lockLeak += 0.2; } },
  antigendrift: { desc: 'Drifts away from the vaccine: knocks 10 points off its vaccine bar when bought, and research runs 10% slower.', apply: (f) => { f.knock += 10; f.vaccine *= 0.9; } },
  quickrecovery: { desc: 'People feel better fast: lockdowns against it end after 6 days instead of 10.', apply: (f) => { f.lockDays = Math.min(f.lockDays, 6); } },
  reopening: { desc: 'Pressure to reopen: lockdowns against it end after 3 days.', apply: (f) => { f.lockDays = Math.min(f.lockDays, 3); } },
  vaccineescape: { desc: 'Slips past the vaccine: knocks 20 points off its vaccine bar when bought, and research runs 30% slower.', apply: (f) => { f.knock += 20; f.vaccine *= 0.7; } },
  // ---- Symptoms
  fever: { desc: 'Carriers run a temperature: 12% more show it (and stay home and get noticed), but you earn a quarter of a point for every 20,000 people who fall ill.', apply: (f) => { f.seen += 0.12; f.illPoints += 0.25; } },
  rash: { desc: `Itching and scratching: ${pct(1.1)} faster spread in every area, and 8% more show it.`, apply: (f) => { f.local *= 1.1; f.seen += 0.08; } },
  fatigue: { desc: `Exhausted people stay in together: ${pct(1.08)} faster spread in every area, and more points for the people who fall ill.`, apply: (f) => { f.local *= 1.08; f.illPoints += 0.15; } },
  vomiting: { desc: `Messy: ${pct(1.12)} faster spread in every area, and 10% more show it.`, apply: (f) => { f.local *= 1.12; f.seen += 0.1; } },
  delirium: { desc: 'Confused people wander out: a quarter of those who show it keep going out and passing it on.', apply: (f) => { f.goOut += 0.25; } },
  nightsweats: { desc: `Sleepless nights at home: ${pct(1.08)} faster spread in every area.`, apply: local(1.08) },
  seizures: { desc: 'Frightening symptoms: 10% more show it, and a quarter of a point more for every 20,000 who fall ill.', apply: (f) => { f.seen += 0.1; f.illPoints += 0.25; } },
  paranoia: { desc: 'Ill people distrust doctors: 30% fewer cases noticed.', apply: (f) => { f.hide *= 0.7; } },
  insomnia: { desc: `Ill people roam at night: 15% of those who show it keep going out, and ${pct(1.1)} faster spread in big places.`, apply: (f) => { f.goOut += 0.15; f.crowd *= 1.1; } },
  collapse: { desc: 'The deadly late upgrade: a fifth of the people who show it die. Each 20,000 deaths earns a point, but deaths speed up the vaccine against it.', apply: (f) => { f.deaths += 0.2; } },
};

/** A strain's Fx from the skills it owns. */
export function fxOf(owned: Iterable<string>): Fx {
  const f = baseFx();
  for (const id of owned) UK_SKILLS[id]?.apply(f);
  f.seen = Math.min(0.9, f.seen); f.goOut = Math.min(1, f.goOut); f.lockLeak = Math.min(0.8, f.lockLeak);
  return f;
}

/** Can a strain that owns these skills evolve this one next? (The first of each branch is always open.) */
export function reachable(id: string, owned: Set<string>): boolean {
  const e = SKILLS.get(id);
  if (!e) return false;
  const from = EDGES.filter(([, to]) => to === e.index).map(([f]) => e.branch.skills[f].id);
  return !from.length || from.some((p) => owned.has(p));
}

export const ALL_SKILLS = BRANCHES.flatMap((b) => b.skills.map((s) => s.id));

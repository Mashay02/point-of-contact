import type { Simulation } from './Simulation';
import type { PlaceKind } from './places';
import type { EventKind } from './events';
import { dayName } from './clock';

// Headlines for the news ticker. The simulation is played straight; the humour lives here.
// Until the authorities notice the outbreak, the news cheerfully misses what is going on.

export const nameOf = (sim: Simulation, id: number) => {
  const p = sim.places[id];
  const w = KIND_WORD[p.kind];
  return p.name ?? (p.street ? `${/^[aeiou]/.test(w) ? 'an' : 'a'} ${w} on ${p.street}` : `a local ${w}`);
};

const KIND_WORD: Record<PlaceKind, string> = {
  home: 'home', office: 'office', industrial: 'workshop', shop: 'shop', food: 'café', pub: 'pub',
  school: 'school', health: 'surgery', worship: 'church', leisure: 'venue', service: 'bank',
};

export function start(sim: Simulation, pid: number) {
  const p = sim.people[pid];
  return `${p.first} ${p.last}, ${p.age}, feels absolutely fine`;
}

export function firstPlace(sim: Simulation, kind: PlaceKind, id: number) {
  const n = nameOf(sim, id);
  switch (kind) {
    case 'school': return `${n} praises "full attendance" this week`;
    case 'pub': return `Quiz night at ${n} busier than ever`;
    case 'food': return `Queue out the door at ${n}`;
    case 'shop': return `${n} reports a record week`;
    case 'office': return `Hot-desking at ${n} "a great success", says management`;
    case 'industrial': return `Workers at ${n} share one kettle between forty`;
    case 'health': return `${n} waiting room "a bit full", says receptionist`;
    case 'worship': return `Bring-and-share lunch at ${n} goes down a treat`;
    case 'leisure': return `Sell-out crowd packs into ${n}`;
    case 'service': return `${n} brings back the free pen on a chain`;
    default: return `Busy day at ${n}`;
  }
}

/** The outbreak reaches n people (the i-th size milestone). The bigger ones go by the share of the map. */
export function threshold(sim: Simulation, n: number, i = 0) {
  const area = sim.pack.name;
  const share = n / sim.population;
  const one = (lines: string[]) => lines[i % lines.length];
  if (n <= 25) return `${area}: neighbours "getting on better than ever"`;
  if (n <= 100) return `Local GP: "nothing out of the ordinary this week"`;
  if (share < 0.2) return one([
    `Tissues sell out across ${area}`,
    `Chemists in ${area} run short of throat sweets`,
    `${area} offices report "a few people off this week"`,
    `Bus drivers in ${area} notice "a lot of coughing"`,
    `Honey and lemon fly off the shelves in ${area}`,
    `${area} schools send a letter home about "seasonal sniffles"`,
  ]);
  if (share < 0.45) return one([`${area} council: "no cause for concern"`, `${area} council, again: "still no cause for concern"`]);
  if (share < 0.7) return `Half of ${area} insists it has "just a bit of a cold"`;
  return `Most of ${area} now "a bit under the weather", survey finds`;
}

export function newDay(sim: Simulation) {
  if (sim.detectedAt < 0) return `${dayName(sim.time)}: another day, nobody suspects a thing`;
  return `${dayName(sim.time)}: ${sim.isolatedCount.toLocaleString()} isolating, vaccine ${Math.round(sim.vaccine)}% done`;
}

export function detected(sim: Simulation) {
  return `Health officials investigate "unusual cluster" of illness in ${sim.pack.name}`;
}

export function closed(sim: Simulation, id: number) {
  return `${nameOf(sim, id)} closes for ${sim.disease.closeDays === 1 ? 'a day' : `${sim.disease.closeDays} days`} after cases linked to it`;
}

export function won(sim: Simulation) {
  return `${sim.disease.name} has reached nine in ten people in ${sim.pack.name}`;
}

export function lost(sim: Simulation) {
  return `Vaccine ready: ${sim.pack.name} rolls up its sleeves`;
}

export function skill(disease: string, name: string) {
  return `${disease} evolves: ${name}`;
}

export function firstDeath(sim: Simulation) {
  return `Coroner puzzled by sudden death in ${sim.pack.name}`;
}

export function ability(sim: Simulation, id: string) {
  if (id === 'surge') return `Queues round the block in ${sim.pack.name} as everyone turns up at once`;
  if (id === 'lielow') return `Quiet day in ${sim.pack.name}: "nothing to report", say surgeries`;
  return 'Lab results "inconsistent", researchers start a batch again';
}

// ---- map events (see events.ts)

export function eventAppears(sim: Simulation, kind: EventKind, id: number) {
  const n = nameOf(sim, id);
  switch (kind) {
    case 'gp': return `A GP at ${n} starts comparing notes`;
    case 'lab': return `Researchers at ${n} say they are "very close"`;
    case 'testing': return `Testing tent goes up outside ${n}`;
    case 'crowd': return `Crowd building at ${n}`;
    default: return `Something is happening at ${n}`;
  }
}

export function eventLands(sim: Simulation, kind: EventKind, id: number) {
  const n = nameOf(sim, id);
  switch (kind) {
    case 'gp': return `GP at ${n} writes to the health authority`;
    case 'lab': return `Breakthrough at ${n} puts the vaccine ahead`;
    case 'testing': return `Testing at ${n} hands the tracers a list of names`;
    default: return `${n} gets its way`;
  }
}

export function eventStopped(sim: Simulation, kind: EventKind, id: number) {
  const n = nameOf(sim, id);
  switch (kind) {
    case 'gp': return `GP at ${n} can't find the notes`;
    case 'lab': return `Freezer failure at ${n} sets the research back`;
    case 'testing': return `Testing at ${n} comes back all clear, somehow`;
    default: return `Nothing comes of it at ${n}`;
  }
}

export function crowd(sim: Simulation, id: number) {
  return `${nameOf(sim, id)} packed shoulder to shoulder`;
}

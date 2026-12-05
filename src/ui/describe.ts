import type { BuildingKind } from '../data/mapPack';
import type { Place } from '../sim/places';
import type { Person } from '../sim/population';
import { PState, type Simulation } from '../sim/Simulation';

// Plain-English descriptions of people and places for the UI. Reads the simulation only.

const KIND_WORD: Record<Place['kind'], string> = {
  home: 'a home', office: 'an office', industrial: 'a workshop', shop: 'a shop', food: 'a café',
  pub: 'a pub', school: 'a school', health: 'a surgery', worship: 'a church', leisure: 'a venue', service: 'a bank',
};

export function placeName(sim: Simulation, id: number): string {
  const pl = sim.places[id];
  if (!pl) return 'somewhere';
  if (pl.name) return pl.name;
  if (pl.kind !== 'home' && pl.address) return `${cap(KIND_WORD[pl.kind])}, ${pl.address}`;
  return pl.street ? `${cap(KIND_WORD[pl.kind])} on ${pl.street}` : cap(KIND_WORD[pl.kind]);
}

/** Address of someone's home. Blocks of flats get a flat number per household. */
export function homeAddress(sim: Simulation, p: Person): string {
  const home = sim.places[p.home];
  const where = home.address ?? (home.street ? home.street : 'an unnamed street');
  if (home.dwellings <= 1) return home.address ?? `A house on ${where}`;
  const flat = sim.households.filter((h) => h.home === home.id).findIndex((h) => h.id === p.household) + 1;
  return `Flat ${flat}, ${where}`;
}

const BUILDING_WORD: Record<BuildingKind, string> = {
  house: 'Terraced house', flats: 'Block of flats', shop: 'Flat above a shop', office: 'Converted office',
  school: 'School house', pub: 'Flat above a pub', church: 'Church house', shed: 'Converted workshop',
  roof: 'Home', civic: 'Flat', other: 'Home',
};

export function homeKind(sim: Simulation, p: Person): string {
  const home = sim.places[p.home];
  const b = home.building >= 0 ? sim.pack.buildings[home.building] : undefined;
  if (!b) return 'Home';
  if (b.kind === 'other') return home.dwellings > 1 ? 'Block of flats' : 'Terraced house';
  return BUILDING_WORD[b.kind];
}

/** Where someone is right now, in a few words. */
export function whereNow(sim: Simulation, pid: number): string {
  const p = sim.people[pid];
  const st = sim.state[pid];
  const dest = sim.place[pid];
  if (sim.health[pid] === 3) return 'Died at home';
  if (st === PState.Away) return `Away · ${lower(sim.doing[pid])}`;
  if (st === PState.Moving) {
    const bus = sim.busOf(pid), stop = sim.waitingFor(pid), m = sim.mode[pid];
    const how = bus !== null ? `On the ${bus} bus` : stop !== null ? `Waiting for the ${stop} bus` : m === 1 ? 'Driving' : m === 3 ? 'In the van' : 'Out and about';
    if (dest < 0) return `${how} · leaving the area`;
    if (dest === p.home) return `${how} · heading home`;
    return `${how} · heading to ${placeName(sim, dest)}`;
  }
  if (dest === p.home) return p.minding.length ? `At home, minding ${p.minding.length} ${p.minding.length === 1 ? 'child' : 'children'}` : 'At home';
  if (dest === p.minder && p.minderPerson >= 0) return `At the childminder's (${sim.people[p.minderPerson].first} ${sim.people[p.minderPerson].last})`;
  return `At ${placeName(sim, dest)}`;
}

export function activityPlace(sim: Simulation, p: Person, go: Parameters<Simulation['resolve']>[1]): string {
  if (go === 'rounds') return 'around the area';
  if (go === 'home') return 'home';
  if (go === 'minder' && p.minderPerson >= 0) {
    const m = sim.people[p.minderPerson];
    return `${m.first} ${m.last}'s home`;
  }
  const id = sim.resolve(p, go);
  return id < 0 ? 'outside the area' : placeName(sim, id);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

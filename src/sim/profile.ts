import type { Simulation } from './Simulation';
import type { Activity } from './population';
import { DAY } from './clock';

// A person's "spread profile", worked out from their real weekly routine, so the player
// can judge a patient zero: how long they are out in the patch, how many close contacts
// that gives them compared with everyone else, whether they leave the area, and the
// moments in their week that matter most.

export type ContactLevel = 'Low' | 'Medium' | 'High';

export interface SpreadProfile {
  /** Average hours a day spent out of the house but inside the patch. */
  outHoursPerDay: number;
  contactLevel: ContactLevel;
  /** Hours a week spent outside the patch (commuting, shifts, lectures). */
  awayHoursPerWeek: number;
  /** Up to two activities that give the most close contact, e.g. "School (weekdays)". */
  busiest: string[];
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Close contacts from doorstep rounds per hour (deliveries, trades): brief, so they count for little until skills like Surfaces. */
const ROUNDS_CONTACTS = 1;

interface Weekly { out: number; away: number; score: number; byLabel: Map<string, { score: number; days: Set<number> }> }

function weekly(sim: Simulation, pid: number): Weekly {
  const p = sim.people[pid];
  const hh = sim.households[p.household];
  const res: Weekly = { out: 0, away: 0, score: 0, byLabel: new Map() };
  for (let d = 0; d < 7; d++) {
    const acts = [...p.days[d]].sort((a, b) => a.t - b.t);
    // Each activity lasts until the next one (or until bedtime for the last of the day).
    for (let i = 0; i < acts.length; i++) {
      const a = acts[i];
      const end = i + 1 < acts.length ? acts[i + 1].t : Math.max(a.t, DAY);
      const minutes = Math.max(0, Math.min(end, a.t + 16 * 60) - a.t);
      const hours = minutes / 60;
      const w = contactsAt(sim, p, a) * hours;
      if (a.go === 'home') continue;
      if (a.go === 'away' || sim.resolve(p, a.go) < 0 && a.go !== 'rounds') { res.away += hours; continue; }
      res.out += hours;
      res.score += w;
      const e = res.byLabel.get(a.label) ?? { score: 0, days: new Set<number>() };
      e.score += w; e.days.add(d);
      res.byLabel.set(a.label, e);
    }
  }
  // Housemates are close contacts for everyone, every night.
  res.score += (hh.members.length - 1) * 0.5 * 7;
  // A childminder has other families' children in the house all weekday.
  if (p.minding.length) {
    const w = p.minding.length * 9.5 * 5;
    res.score += w;
    res.byLabel.set(`Minding ${p.minding.length} ${p.minding.length === 1 ? 'child' : 'children'}`, { score: w, days: new Set([0, 1, 2, 3, 4]) });
  }
  return res;
}

function contactsAt(sim: Simulation, p: Simulation['people'][number], a: Activity): number {
  if (a.go === 'rounds') return ROUNDS_CONTACTS;
  if (a.go === 'minder') return 3; // a day in someone else's home with their family and the other children
  if (a.go === 'home' || a.go === 'away') return 0;
  const id = sim.resolve(p, a.go);
  if (id < 0) return 0;
  const kind = sim.places[id].kind;
  return kind === 'home' ? 1 : sim.disease.contacts[kind];
}

const cache = new WeakMap<Simulation, { thresholds: [number, number] }>();

/** Low / Medium / High are thirds of the whole population, so they always mean "compared with everyone else". */
function thresholds(sim: Simulation): [number, number] {
  let c = cache.get(sim);
  if (!c) {
    const scores = sim.people.map((p) => weekly(sim, p.id).score).sort((a, b) => a - b);
    c = { thresholds: [scores[Math.floor(scores.length / 3)], scores[Math.floor((scores.length * 2) / 3)]] };
    cache.set(sim, c);
  }
  return c.thresholds;
}

export function spreadProfile(sim: Simulation, pid: number): SpreadProfile {
  const w = weekly(sim, pid);
  const [lo, hi] = thresholds(sim);
  const busiest = [...w.byLabel.entries()]
    .filter(([, e]) => e.score > 0)
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, 2)
    .map(([label, e]) => `${label} (${dayList(e.days)})`);
  return {
    outHoursPerDay: w.out / 7,
    contactLevel: w.score <= lo ? 'Low' : w.score <= hi ? 'Medium' : 'High',
    awayHoursPerWeek: w.away,
    busiest,
  };
}

function dayList(days: Set<number>): string {
  const d = [...days].sort((a, b) => a - b);
  const key = d.join();
  if (key === '0,1,2,3,4') return 'weekdays';
  if (key === '5,6') return 'weekends';
  if (d.length === 7) return 'every day';
  if (d.length >= 5) return `${d.length} days a week`;
  return d.map((x) => DAY_SHORT[x]).join(', ');
}

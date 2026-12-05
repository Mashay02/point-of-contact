import type { Place, PlaceKind } from './places';
import type { RoadGraph } from './roadGraph';
import { Rng } from './rng';
import { FIRST_NAMES, LAST_NAMES, OLDER_FIRST_NAMES } from './names';

// Households, people and their weekly routines. Every person comes from one of a
// small set of templates (shift worker, student, pensioner, delivery driver...),
// with randomised times so no two routines are identical.

/** Where an activity sends someone. Resolved to a real place per person. */
export type Dest =
  | 'home' | 'work' | 'school' | 'childSchool' | 'pub' | 'food' | 'shop' | 'worship' | 'leisure'
  | 'away' | 'rounds' | 'minder';

export interface Activity {
  /** Minute of the day it starts (may run past 1440 into the next morning). */
  t: number;
  go: Dest;
  label: string;
}

export interface Person {
  id: number;
  first: string;
  last: string;
  age: number;
  job: string;
  template: TemplateId;
  household: number;
  home: number;
  /** Workplace place id, or -1 (works away from the patch, or does not work). */
  work: number;
  school: number;
  childSchool: number;
  pub: number;
  food: number;
  shop: number;
  worship: number;
  /** Their usual cinema, theatre or gym, or -1 if none is near. */
  leisure: number;
  /** Road-network node this person uses to leave the patch. */
  exitNode: number;
  /** Toddlers looked after by a childminder: the childminder's home, and the childminder. -1 if none. */
  minder: number;
  minderPerson: number;
  /** Childminders: the children they look after. */
  minding: number[];
  /** Walking or driving speed in metres per game minute. */
  speed: number;
  /** For delivery drivers and trades: how long each stop lasts, in minutes. */
  dwell: [number, number];
  /** Monday..Sunday. */
  days: Activity[][];
}

export interface Household { id: number; home: number; members: number[] }

export type TemplateId =
  | 'commuter' | 'office' | 'shop' | 'food' | 'bar' | 'teacher' | 'health' | 'nurse'
  | 'delivery' | 'trades' | 'remote' | 'uni' | 'jobless' | 'parent' | 'pensioner'
  | 'primary' | 'secondary' | 'toddler' | 'childminder';

interface Template {
  job: (r: Rng) => string;
  work?: PlaceKind[];
  speed?: number;
  dwell?: [number, number];
  build: (r: Rng, p: Person) => Activity[][];
}

const at = (h: number, m = 0) => h * 60 + m;
const WALK = 80; // m per minute, about 5 km/h
const VAN = 260;

/** Days off: a bit of shopping, maybe lunch out, maybe the pub. */
function dayOff(r: Rng, social: number, day: number): Activity[] {
  const a: Activity[] = [];
  let t = at(9, 30) + r.int(0, 150);
  if (r.chance(0.7)) {
    a.push({ t, go: 'shop', label: 'Shopping' });
    t += r.int(30, 80);
    a.push({ t, go: 'home', label: 'Home' });
  }
  if (r.chance(day >= 5 ? 0.45 : 0.25)) {
    t = Math.max(t + 30, at(12, 30) + r.int(-30, 60));
    a.push({ t, go: 'food', label: 'Lunch out' });
    a.push({ t: t + r.int(50, 100), go: 'home', label: 'Home' });
  }
  if (r.chance(social * (day >= 4 ? 1 : 0.4))) {
    t = at(19, 30) + r.int(-45, 60);
    a.push({ t, go: 'pub', label: 'Pub' });
    a.push({ t: t + r.int(120, 240), go: 'home', label: 'Home' });
  }
  return a;
}

/** Pick n distinct working days from the week (0 = Monday). */
function workDays(r: Rng, n: number, from: number[] = [0, 1, 2, 3, 4, 5, 6]): Set<number> {
  const pool = [...from];
  const out = new Set<number>();
  while (out.size < n && pool.length) out.add(pool.splice(r.int(0, pool.length - 1), 1)[0]);
  return out;
}

function week(r: Rng, social: number, works: Set<number>, shift: (d: number) => Activity[]): Activity[][] {
  return [0, 1, 2, 3, 4, 5, 6].map((d) => (works.has(d) ? shift(d) : dayOff(r, social, d)));
}

const TEMPLATES: Record<TemplateId, Template> = {
  commuter: {
    job: (r) => r.pick(['Office worker', 'Accountant', 'Civil servant', 'Solicitor', 'Analyst', 'Marketing assistant']),
    build: (r) => {
      const social = r.range(0.2, 0.8);
      return week(r, social, new Set([0, 1, 2, 3, 4]), (d) => {
        const leave = at(7, 45) + r.int(-35, 35);
        const back = at(18, 20) + r.int(-40, 50);
        const a: Activity[] = [{ t: leave, go: 'away', label: 'Commutes to work' }];
        if (d === 4 && r.chance(social)) {
          a.push({ t: back, go: 'pub', label: 'Friday drinks' }, { t: back + r.int(120, 220), go: 'home', label: 'Home' });
        } else a.push({ t: back, go: 'home', label: 'Home' });
        return a;
      });
    },
  },
  office: {
    job: (r) => r.pick(['Office manager', 'Designer', 'Receptionist', 'Architect', 'Charity worker', 'Estate agent']),
    work: ['office', 'service', 'industrial'],
    build: (r) => {
      const social = r.range(0.2, 0.7);
      return week(r, social, new Set([0, 1, 2, 3, 4]), (d) => {
        const a: Activity[] = [{ t: at(8, 40) + r.int(-25, 25), go: 'work', label: 'Work' }];
        if (r.chance(0.3)) a.push({ t: at(12, 45) + r.int(-20, 30), go: 'food', label: 'Lunch' }, { t: at(13, 35) + r.int(0, 15), go: 'work', label: 'Work' });
        const out = at(17, 40) + r.int(-25, 40);
        if (d === 3 || d === 4 ? r.chance(social) : false) a.push({ t: out, go: 'pub', label: 'After-work drinks' }, { t: out + r.int(90, 200), go: 'home', label: 'Home' });
        else a.push({ t: out, go: 'home', label: 'Home' });
        return a;
      });
    },
  },
  shop: {
    job: (r) => r.pick(['Shop assistant', 'Shop manager', 'Cashier', 'Hairdresser', 'Pharmacy assistant']),
    work: ['shop'],
    build: (r) => week(r, 0.4, workDays(r, 5), () => [
      { t: at(8, 30) + r.int(-20, 20), go: 'work', label: 'Shift' },
      { t: at(17, 45) + r.int(-15, 30), go: 'home', label: 'Home' },
    ]),
  },
  food: {
    job: (r) => r.pick(['Barista', 'Chef', 'Waiter', 'Kitchen porter', 'Café owner']),
    work: ['food'],
    build: (r) => {
      const early = r.chance(0.5);
      return week(r, 0.4, workDays(r, 5), () => early
        ? [{ t: at(6, 40) + r.int(-15, 15), go: 'work', label: 'Early shift' }, { t: at(15) + r.int(-20, 20), go: 'home', label: 'Home' }]
        : [{ t: at(15, 30) + r.int(-20, 20), go: 'work', label: 'Late shift' }, { t: at(23) + r.int(-20, 30), go: 'home', label: 'Home' }]);
    },
  },
  bar: {
    job: () => 'Bar staff',
    work: ['pub'],
    build: (r) => week(r, 0.6, workDays(r, 5, [2, 3, 4, 5, 6, 1]), () => [
      { t: at(16) + r.int(-30, 30), go: 'work', label: 'Bar shift' },
      { t: at(24, 15) + r.int(-15, 30), go: 'home', label: 'Home' },
    ]),
  },
  teacher: {
    job: (r) => r.pick(['Teacher', 'Teaching assistant', 'School cook', 'Caretaker']),
    work: ['school'],
    build: (r) => {
      const social = r.range(0.2, 0.6);
      return week(r, social, new Set([0, 1, 2, 3, 4]), (d) => {
        const a: Activity[] = [{ t: at(7, 55) + r.int(-15, 15), go: 'work', label: 'School' }];
        const out = at(16, 45) + r.int(-30, 45);
        if (d === 4 && r.chance(social)) a.push({ t: out, go: 'pub', label: 'Friday drinks' }, { t: out + r.int(90, 180), go: 'home', label: 'Home' });
        else a.push({ t: out, go: 'home', label: 'Home' });
        return a;
      });
    },
  },
  health: {
    job: (r) => r.pick(['GP receptionist', 'Pharmacist', 'Dental nurse', 'GP']),
    work: ['health'],
    build: (r) => week(r, 0.3, workDays(r, 5, [0, 1, 2, 3, 4, 5]), () => [
      { t: at(8, 15) + r.int(-15, 15), go: 'work', label: 'Work' },
      { t: at(18, 10) + r.int(-15, 20), go: 'home', label: 'Home' },
    ]),
  },
  nurse: {
    job: (r) => r.pick(['Nurse', 'Paramedic', 'Care worker', 'Hospital porter', 'Security guard']),
    build: (r) => week(r, 0.3, workDays(r, 4), () => [
      { t: at(6, 40) + r.int(-10, 10), go: 'away', label: 'Leaves for a 12-hour shift' },
      { t: at(20) + r.int(-10, 30), go: 'home', label: 'Home' },
    ]),
  },
  delivery: {
    job: (r) => r.pick(['Delivery driver', 'Courier', 'Postie']),
    speed: VAN,
    dwell: [2, 7],
    build: (r) => week(r, 0.3, workDays(r, 6, [0, 1, 2, 3, 4, 5]), () => [
      { t: at(6) + r.int(-10, 10), go: 'away', label: 'Depot' },
      { t: at(7, 10) + r.int(-10, 10), go: 'rounds', label: 'Doorstep drops' },
      { t: at(16, 10) + r.int(-15, 20), go: 'home', label: 'Home' },
    ]),
  },
  trades: {
    job: (r) => r.pick(['Builder', 'Plumber', 'Electrician', 'Decorator', 'Cleaner']),
    speed: VAN,
    dwell: [50, 150],
    build: (r) => week(r, 0.5, workDays(r, 5, [0, 1, 2, 3, 4, 5]), () => [
      { t: at(7, 45) + r.int(-20, 20), go: 'rounds', label: 'Jobs around the area' },
      { t: at(16) + r.int(-30, 30), go: 'home', label: 'Home' },
    ]),
  },
  remote: {
    job: (r) => r.pick(['Software developer', 'Writer', 'Translator', 'Freelance designer', 'Recruiter']),
    build: (r) => {
      const social = r.range(0.2, 0.7);
      return week(r, social, new Set([0, 1, 2, 3, 4]), (d) => {
        const a: Activity[] = [];
        if (r.chance(0.5)) { const t = at(12, 30) + r.int(-30, 40); a.push({ t, go: 'food', label: 'Lunch at a café' }, { t: t + r.int(30, 70), go: 'home', label: 'Works from home' }); }
        if (r.chance(0.4)) { const t = at(17, 30) + r.int(-30, 40); a.push({ t, go: 'shop', label: 'Shopping' }, { t: t + r.int(20, 40), go: 'home', label: 'Home' }); }
        if (d >= 3 && r.chance(social)) { const t = at(19, 30) + r.int(-30, 45); a.push({ t, go: 'pub', label: 'Pub' }, { t: t + r.int(100, 200), go: 'home', label: 'Home' }); }
        return a;
      });
    },
  },
  uni: {
    job: () => 'University student',
    build: (r) => [0, 1, 2, 3, 4, 5, 6].map((d) => {
      if (d >= 5) {
        const t = at(21) + r.int(-30, 60);
        return [
          { t: at(13) + r.int(-30, 60), go: 'food', label: 'Brunch' }, { t: at(14, 30) + r.int(0, 30), go: 'home', label: 'Home' },
          ...(r.chance(0.6) ? [{ t, go: 'pub' as Dest, label: 'Night out' }, { t: t + r.int(180, 270), go: 'home' as Dest, label: 'Home' }] : []),
        ];
      }
      const a: Activity[] = [
        { t: at(9, 40) + r.int(-40, 60), go: 'away', label: 'Lectures' },
        { t: at(16) + r.int(-60, 60), go: 'home', label: 'Home' },
      ];
      if ((d === 1 || d === 3 || d === 4) && r.chance(0.6)) { const t = at(20, 30) + r.int(-30, 30); a.push({ t, go: 'pub', label: 'Pub' }, { t: t + r.int(150, 240), go: 'home', label: 'Home' }); }
      return a;
    }),
  },
  jobless: {
    job: (r) => r.pick(['Between jobs', 'Job hunting', 'On sick leave']),
    build: (r) => [0, 1, 2, 3, 4, 5, 6].map(() => {
      const a: Activity[] = [];
      const t = at(11, 30) + r.int(-60, 90);
      if (r.chance(0.7)) a.push({ t, go: 'shop', label: 'Shopping' }, { t: t + r.int(30, 90), go: 'home', label: 'Home' });
      if (r.chance(0.35)) { const p = at(20) + r.int(-45, 60); a.push({ t: p, go: 'pub', label: 'Pub' }, { t: p + r.int(150, 270), go: 'home', label: 'Home' }); }
      return a;
    }),
  },
  parent: {
    job: () => 'Stay-at-home parent',
    build: (r) => [0, 1, 2, 3, 4, 5, 6].map((d) => {
      if (d >= 5) return dayOff(r, 0.3, d);
      const a: Activity[] = [
        { t: at(8, 32) + r.int(-4, 4), go: 'childSchool', label: 'School run' },
        { t: at(9) + r.int(0, 15), go: 'home', label: 'Home' },
      ];
      if (r.chance(0.7)) { const t = at(11) + r.int(-30, 60); a.push({ t, go: 'shop', label: 'Shopping' }, { t: t + r.int(30, 60), go: 'home', label: 'Home' }); }
      a.push({ t: at(15, 5) + r.int(-4, 4), go: 'childSchool', label: 'School pick-up' }, { t: at(15, 30) + r.int(0, 10), go: 'home', label: 'Home' });
      return a;
    }),
  },
  childminder: {
    job: () => 'Childminder',
    build: (r) => [0, 1, 2, 3, 4, 5, 6].map((d) => {
      if (d >= 5) return dayOff(r, 0.3, d);
      const t = at(10, 30) + r.int(-30, 60);
      return [{ t, go: 'shop', label: 'Shopping with the toddler' }, { t: t + r.int(30, 70), go: 'home', label: 'Home' }];
    }),
  },
  pensioner: {
    job: () => 'Retired',
    build: (r) => {
      const churchgoer = r.chance(0.3);
      const lunch = r.range(0.1, 0.5);
      return [0, 1, 2, 3, 4, 5, 6].map((d) => {
        if (d === 6 && churchgoer) return [{ t: at(10, 15) + r.int(-10, 10), go: 'worship', label: 'Church' }, { t: at(12) + r.int(0, 30), go: 'home', label: 'Home' }];
        const a: Activity[] = [];
        if (r.chance(0.75)) { const t = at(10) + r.int(-60, 60); a.push({ t, go: 'shop', label: 'Shopping' }, { t: t + r.int(30, 70), go: 'home', label: 'Home' }); }
        if (r.chance(lunch)) { const t = at(13, 45) + r.int(-30, 30); a.push({ t, go: 'food', label: 'Café with friends' }, { t: t + r.int(60, 100), go: 'home', label: 'Home' }); }
        return a;
      });
    },
  },
  primary: {
    job: () => 'Primary school pupil',
    build: (r) => [0, 1, 2, 3, 4, 5, 6].map((d) => d >= 5 ? [] : [
      { t: at(8, 40) + r.int(-6, 6), go: 'school', label: 'School' },
      { t: at(15, 15) + r.int(-5, 10), go: 'home', label: 'Home' },
    ]),
  },
  secondary: {
    job: () => 'Secondary school pupil',
    build: (r) => [0, 1, 2, 3, 4, 5, 6].map((d) => {
      if (d >= 5) {
        if (!r.chance(0.5)) return [];
        const t = at(13) + r.int(-60, 120);
        return [{ t, go: r.chance(0.5) ? 'food' : 'shop', label: 'Out with friends' }, { t: t + r.int(60, 180), go: 'home', label: 'Home' }];
      }
      const a: Activity[] = [{ t: at(8, 15) + r.int(-10, 10), go: 'school', label: 'School' }];
      const out = at(15, 30) + r.int(-5, 15);
      if (r.chance(0.3)) a.push({ t: out, go: 'food', label: 'Chicken shop after school' }, { t: out + r.int(25, 60), go: 'home', label: 'Home' });
      else a.push({ t: out, go: 'home', label: 'Home' });
      return a;
    }),
  },
  toddler: {
    job: () => 'Toddler',
    build: () => [[], [], [], [], [], [], []],
  },
};

const ADULT_MIX: (readonly [TemplateId, number])[] = [
  ['commuter', 24], ['office', 8], ['shop', 7], ['food', 6], ['bar', 3], ['teacher', 3], ['health', 2],
  ['nurse', 5], ['delivery', 4], ['trades', 5], ['remote', 9], ['jobless', 5],
];

export interface PopulationOptions { seed: number; targetPeople: number }

export function buildPopulation(places: Place[], graph: RoadGraph, opts: PopulationOptions) {
  const r = new Rng(opts.seed);
  const homes = places.filter((p) => p.kind === 'home');
  const byKind = (k: PlaceKind[]) => places.filter((p) => k.includes(p.kind));
  const exits = graph.exits.length ? graph.exits : [0];

  const totalDwellings = homes.reduce((s, h) => s + h.dwellings, 0);
  const occupancy = Math.min(1, opts.targetPeople / 2.2 / totalDwellings);

  const people: Person[] = [];
  const households: Household[] = [];

  // Nearby favourites and workplaces come from a grid of places by kind, so finding
  // "the nearest few pubs" is quick even on a map the size of central London.
  const indexes = new Map<string, PlaceIndex>();
  const indexFor = (kinds: PlaceKind[]) => {
    const k = kinds.join();
    let ix = indexes.get(k);
    if (!ix) indexes.set(k, (ix = new PlaceIndex(byKind(kinds))));
    return ix;
  };
  const nearest = (from: Place, kinds: PlaceKind[], n: number) => indexFor(kinds).nearest(from.x, from.y, n);
  /** A workplace near home: one of the closest few dozen, bigger ones more likely. */
  const pickWork = (kinds: PlaceKind[], home: Place) => {
    const near = nearest(home, kinds, 40);
    return near.length ? r.weighted(near.map((p) => [p, p.weight] as const)).id : -1;
  };

  for (const home of homes) {
    let near: Record<'pub' | 'food' | 'shop' | 'worship' | 'school' | 'leisure', Place[]> | null = null;
    let homeExits: number[] = [];

    for (let d = 0; d < home.dwellings; d++) {
      if (!r.chance(occupancy)) continue;
      if (!near) {
        // Worked out only for homes someone actually lives in.
        near = {
          pub: nearest(home, ['pub'], 4), food: nearest(home, ['food'], 6), shop: nearest(home, ['shop'], 6),
          worship: nearest(home, ['worship'], 1), school: nearest(home, ['school'], 3),
          leisure: nearest(home, ['leisure'], 3),
        };
        homeExits = nearestThree(exits, graph, home);
      }
      const hh: Household = { id: households.length, home: home.id, members: [] };
      households.push(hh);
      const last = r.pick(LAST_NAMES);
      const childSchool = near.school.length ? r.pick(near.school).id : -1;

      const kind = r.weighted([['single', 33], ['couple', 24], ['family', 25], ['share', 10], ['elderly', 8]] as const);
      const members: [TemplateId, number][] = [];
      const adult = (min: number, max: number): [TemplateId, number] => {
        const age = r.int(min, max);
        if (age >= 67) return ['pensioner', age];
        return [r.weighted(ADULT_MIX), age];
      };
      if (kind === 'single') members.push(r.chance(0.12) ? ['pensioner', r.int(67, 92)] : adult(21, 66));
      else if (kind === 'couple') { const a = adult(23, 70); members.push(a, adult(Math.max(21, a[1] - 6), a[1] + 6)); }
      else if (kind === 'elderly') { const age = r.int(67, 88); members.push(['pensioner', age]); if (r.chance(0.6)) members.push(['pensioner', age + r.int(-4, 4)]); }
      else if (kind === 'share') { const n = r.int(3, 4); for (let i = 0; i < n; i++) { const age = r.int(19, 33); members.push([age <= 23 && r.chance(0.6) ? 'uni' : r.weighted(ADULT_MIX), age]); } }
      else {
        const kids: number[] = [];
        const nk = r.weighted([[1, 40], [2, 42], [3, 18]] as const);
        for (let i = 0; i < nk; i++) kids.push(r.int(1, 17));
        const parentAge = Math.max(...kids) + r.int(22, 38);
        const hasYoung = kids.some((k) => k < 4);
        const twoParents = r.chance(0.72);
        const p1 = adult(parentAge, parentAge);
        if (hasYoung && r.chance(0.5)) p1[0] = 'childminder';
        else if (kids.some((k) => k >= 4 && k <= 10) && r.chance(0.3)) p1[0] = 'parent';
        members.push(p1);
        if (twoParents) members.push(adult(parentAge - 3, parentAge + 4));
        for (const k of kids) members.push([k < 4 ? 'toddler' : k <= 10 ? 'primary' : 'secondary', k]);
      }

      for (const [tpl, age] of members) {
        const T = TEMPLATES[tpl];
        const p: Person = {
          id: people.length,
          first: age >= 60 && r.chance(0.75) ? r.pick(OLDER_FIRST_NAMES) : r.pick(FIRST_NAMES),
          last,
          age,
          job: T.job(r),
          template: tpl,
          household: hh.id,
          home: home.id,
          work: T.work ? pickWork(T.work, home) : -1,
          school: -1,
          childSchool,
          pub: near.pub.length ? r.pick(near.pub).id : home.id,
          food: near.food.length ? r.pick(near.food).id : home.id,
          shop: near.shop.length ? r.pick(near.shop).id : home.id,
          worship: near.worship.length ? near.worship[0].id : home.id,
          leisure: -1,
          exitNode: r.pick(homeExits),
          minder: -1,
          minderPerson: -1,
          minding: [],
          speed: (T.speed ?? WALK) * r.range(0.85, 1.15) * (age >= 75 ? 0.7 : 1),
          dwell: T.dwell ?? [5, 10],
          days: [],
        };
        if (tpl === 'primary') p.school = childSchool;
        // Secondary pupils travel further than primary ones, but not across the whole city:
        // one of the eight nearest schools (or, half the time, a school outside the patch).
        if (tpl === 'secondary') { const reach = nearest(home, ['school'], 8); p.school = reach.length && r.chance(0.5) ? r.pick(reach).id : -1; }
        if (tpl === 'teacher' && p.work < 0) p.template = 'office';
        p.days = T.build(r, p);
        // Cinemas, theatres and gyms: some evenings out go there instead of the pub, and so do
        // some weekend lunches.
        if (near.leisure.length && age >= 12) {
          p.leisure = r.pick(near.leisure).id;
          p.days = p.days.map((day, d) => day.map((a) => {
            if (a.go === 'pub' && r.chance(0.3)) return { ...a, go: 'leisure' as Dest, label: 'Evening out' };
            if (a.go === 'food' && d >= 5 && r.chance(0.3)) return { ...a, go: 'leisure' as Dest, label: 'Afternoon out' };
            return a;
          }));
        }
        // Jobs with no workplace in the patch fall back to working away.
        if (T.work && p.work < 0) p.days = p.days.map((day) => day.map((a) => (a.go === 'work' ? { ...a, go: 'away' as Dest } : a)));
        if (tpl === 'secondary' && p.school < 0) p.days = p.days.map((day) => day.map((a) => (a.go === 'school' ? { ...a, go: 'away' as Dest, label: 'School outside the area' } : a)));
        hh.members.push(p.id);
        people.push(p);
      }
    }
  }
  assignChildminders(r, people, households, places);
  return { people, households, occupancy };
}

/**
 * Toddlers whose parents both go out to work are looked after by a childminder nearby
 * (up to three each, within about 800 m). On weekdays a parent drops them off around
 * 08:00 on the way to work and collects them around 17:30.
 */
function assignChildminders(r: Rng, people: Person[], households: Household[], places: Place[]) {
  const minders = people.filter((p) => p.template === 'childminder');
  if (!minders.length) return;
  const stayHome = new Set<TemplateId>(['childminder', 'parent', 'remote', 'jobless', 'pensioner']);
  const toddlers = people.filter((p) => p.template === 'toddler' &&
    !households[p.household].members.some((m) => stayHome.has(people[m].template)));
  for (let i = toddlers.length - 1; i > 0; i--) { const j = r.int(0, i); [toddlers[i], toddlers[j]] = [toddlers[j], toddlers[i]]; }

  for (const kid of toddlers) {
    const home = places[kid.home];
    let best: Person | undefined, bd = 800 * 800;
    for (const m of minders) {
      if (m.minding.length >= 3) continue;
      const mh = places[m.home];
      const d = (mh.x - home.x) ** 2 + (mh.y - home.y) ** 2;
      if (d < bd) { bd = d; best = m; }
    }
    if (!best) continue;
    best.minding.push(kid.id);
    kid.minder = best.home;
    kid.minderPerson = best.id;
    kid.job = 'Toddler (childminder on weekdays)';

    // The parent who does drop-off and pick-up: an adult in the household, not a pensioner.
    const parent = households[kid.household].members.map((m) => people[m]).find((q) => q.age >= 18 && q.template !== 'pensioner');
    const drop = 7 * 60 + 50 + r.int(-10, 10);
    const pick = 17 * 60 + 25 + r.int(-10, 10);
    for (let d = 0; d < 5; d++) {
      kid.days[d] = [
        { t: drop, go: 'minder', label: 'At the childminder' },
        { t: pick, go: 'home', label: 'Collected, home' },
      ];
      if (!parent) continue;
      parent.minder = best.home; // where their drop-off and pick-up go
      // Parent: drop-off on the way out (their day starts after it), pick-up on the way back.
      const day = parent.days[d].map((a) => ({ ...a }));
      for (const a of day) if (a.t < drop + 15 && a.go !== 'home') a.t = drop + 15;
      const keep = day.filter((a) => !(a.go === 'home' && a.t >= pick - 30 && a.t <= pick + 40));
      keep.push(
        { t: drop - 2, go: 'minder', label: 'Drop-off at the childminder' },
        { t: pick - 5, go: 'minder', label: 'Pick-up from the childminder' },
        { t: pick + 12, go: 'home', label: 'Home' },
      );
      // If they were coming home later than pick-up, the evening plans after it still stand.
      parent.days[d] = keep.sort((a, b) => a.t - b.t);
    }
  }
  // Nobody nearby needed one: they are at home with their own little one.
  for (const m of minders) if (!m.minding.length) m.job = 'Stay-at-home parent';
}

/** The three ways out of the map nearest a home, nearest first. */
function nearestThree(exits: number[], graph: RoadGraph, home: Place): number[] {
  const best: number[] = [], dist: number[] = [];
  for (const n of exits) {
    const d = (graph.xs[n] - home.x) ** 2 + (graph.ys[n] - home.y) ** 2;
    let k = best.length;
    while (k > 0 && d < dist[k - 1]) k--;
    if (k >= 3) continue;
    best.splice(k, 0, n); dist.splice(k, 0, d);
    if (best.length > 3) { best.pop(); dist.pop(); }
  }
  return best;
}

/**
 * Places of some kinds in a grid, for quick "nearest n" questions. The cells are sized to
 * hold a handful of places each, so a search looks at a few dozen places whether it is
 * for one of the City's thousands of offices or one of a handful of churches.
 */
class PlaceIndex {
  private readonly list: Place[];
  private readonly cell: number;
  private readonly x0: number;
  private readonly y0: number;
  private readonly w: number;
  private readonly h: number;
  /** Positions in list by cell, row by row: cell c holds at[start[c]..start[c + 1]). */
  private readonly start: Int32Array;
  private readonly at: Int32Array;

  constructor(places: Place[]) {
    this.list = places;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of places) {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
    }
    if (!places.length) { minX = maxX = 0; minY = maxY = 0; }
    this.cell = Math.min(500, Math.max(40, Math.sqrt(((maxX - minX) * (maxY - minY) * 6) / Math.max(1, places.length))));
    this.x0 = minX; this.y0 = minY;
    this.w = Math.floor((maxX - minX) / this.cell) + 1;
    this.h = Math.floor((maxY - minY) / this.cell) + 1;
    const cellOf = (p: Place) => Math.floor((p.y - minY) / this.cell) * this.w + Math.floor((p.x - minX) / this.cell);
    this.start = new Int32Array(this.w * this.h + 1);
    for (const p of places) this.start[cellOf(p) + 1]++;
    for (let c = 0; c < this.w * this.h; c++) this.start[c + 1] += this.start[c];
    this.at = new Int32Array(places.length);
    const fill = this.start.slice(0, this.w * this.h);
    places.forEach((p, i) => { this.at[fill[cellOf(p)]++] = i; });
  }

  /** The n places nearest a point, nearest first (equally near: the earlier place first). */
  nearest(x: number, y: number, n: number): Place[] {
    const { list, cell: C, w, h, start, at } = this;
    if (!list.length) return [];
    const want = Math.min(n, list.length);
    const cx = Math.floor((x - this.x0) / C), cy = Math.floor((y - this.y0) / C);
    // The best so far, kept in order: positions in list, and their squared distances.
    const best: number[] = [], dist: number[] = [];
    // Rings of cells outwards from the point's own cell, until the grid is covered.
    const rings = Math.max(cx, w - 1 - cx, cy, h - 1 - cy, 0);
    for (let r = 0; r <= rings; r++) {
      const i0 = Math.max(0, cx - r), i1 = Math.min(w - 1, cx + r);
      if (i0 <= i1) for (let j = Math.max(0, cy - r); j <= Math.min(h - 1, cy + r); j++) {
        const edge = Math.abs(j - cy) === r; // top or bottom of the ring: the whole row; else just its two ends
        for (let side = 0; side < (edge ? 1 : 2); side++) {
          let from: number, to: number;
          if (edge) { from = start[j * w + i0]; to = start[j * w + i1 + 1]; }
          else {
            const i = side ? cx + r : cx - r;
            if (i < 0 || i >= w) continue;
            from = start[j * w + i]; to = start[j * w + i + 1];
          }
          for (let k = from; k < to; k++) {
            const pos = at[k], p = list[pos];
            const d = (p.x - x) ** 2 + (p.y - y) ** 2;
            let m = best.length;
            if (m === want && !(d < dist[m - 1] || (d === dist[m - 1] && pos < best[m - 1]))) continue;
            while (m > 0 && (d < dist[m - 1] || (d === dist[m - 1] && pos < best[m - 1]))) m--;
            best.splice(m, 0, pos); dist.splice(m, 0, d);
            if (best.length > want) { best.pop(); dist.pop(); }
          }
        }
      }
      // Anything in a further ring is at least r cells away: stop once the nth closest is nearer than that.
      if (best.length === want && dist[want - 1] <= (r * C) ** 2) break;
    }
    return best.map((pos) => list[pos]);
  }
}

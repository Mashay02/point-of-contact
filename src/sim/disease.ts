import type { PlaceKind } from './places';

// How the disease behaves. The starting disease is weak and quiet; skills change these
// numbers during a game (see skills.ts).
//
// Spread is checked every few game minutes:
// - At home, the household (and minded children) are all close contacts.
// - Anywhere else, each person has a few close contacts among everyone present
//   (workmates, the next table), so a bigger place dilutes the risk.
// - A carrier at the door (deliveries, trades) is a short doorstep contact.
// - Passers-by in the street are safe until skills such as Sneezing.

export type VenueKind = Exclude<PlaceKind, 'home'>;

export interface Disease {
  name: string;
  /** Chance per minute of catching it from one infectious housemate. */
  homeRate: number;
  /** Chance per minute of catching it from one infectious close contact elsewhere. */
  contactRate: number;
  /** How many close contacts someone has at each kind of place. */
  contacts: Record<VenueKind, number>;
  /** How strong a doorstep visit is, in close-contact minutes per minute. */
  doorstep: number;
  /** Close contacts grow with the size of the crowd instead of being diluted (Crowds). */
  crowds: boolean;

  /** Chance of passing it to each person within `streetRadius` metres in the street, per check. */
  streetChance: number;
  streetRadius: number;
  /** Hours a place stays infectious after a carrier leaves (Lingering air, Surfaces). */
  contamHours: number;
  /** Per minute, from another infectious household in the same block of flats (Vents). */
  ventRate: number;
  /** Per minute while away from the patch, times the share of the patch infected (Public transport). */
  awayRate: number;
  /** Per minute at home, times the share of the patch infected (Water supply). */
  waterRate: number;

  /** Animals. Per minute, per neighbouring building with a carrier in it (Rats). */
  ratRate: number;
  /** Per minute, per neighbouring home with a carrier in it (Pets). */
  petRate: number;
  /** Per hour, per place with a carrier in it: chance a bird carries it up to 400 m (Pigeons). */
  pigeonRate: number;
  /** Per hour at night, per place with a carrier in it: chance a fox carries it up to 900 m (Foxes). */
  foxRate: number;
  /** Multiplies every animal route (Fleas, Species jump). */
  animalMult: number;
  /** Multiplies rats and foxes (Bins). */
  scavengerMult: number;

  /** Chance a carrier goes on to show symptoms (0 for the starting disease). */
  symptomChance: number;
  /** Hours from infection to symptoms, for those who get them. */
  symptomDelayHours: [number, number];
  /** Chance an ill person still keeps to their routine each day (Mild cases, Looks like a cold). */
  illGoesOut: number;

  // The authorities (see Simulation: authorityStep).
  /** Chance an ill person goes to their GP, which raises suspicion. */
  reportChance: number;
  /** How much each GP report raises suspicion (Hard to test lowers it). */
  reportWeight: number;
  /** Hours between being noticed and vaccine research starting (Hard to test adds to it). */
  testDelayHours: number;
  /** How many community tests are done, 1 = normal (Hard to test lowers it). */
  testMult: number;
  /** Chance someone the tracers find tests clear and carries on (False negatives). */
  falseNegative: number;
  /** How well tracers follow the trail back, 1 = normally (Scrambled trail lowers it). */
  traceMult: number;
  /** Speed of vaccine research, 1 = normal (Mutation lowers it). */
  vaccineMult: number;
  /** How many people contact tracers reach each hour, 1 = normal (Slippery lowers it). */
  traceCap: number;
  /** How much ill people speed up vaccine research (pressure on the authorities). */
  vaccinePressure: number;
  /** Days a traced person isolates for. */
  isolateDays: number;
  /** Chance an isolating person ignores it on a given day. */
  isolateBreak: number;
  /** Days a place stays closed after a cluster. */
  closeDays: number;

  // Daily life: how carriers behave.
  /** Chance per hour that a carrier at home in the daytime pops out to a café, shop or pub. */
  restless: number;
  /** Close contact and street spread during weekday rush hours. */
  rushMult: number;
  /** Close contact in pubs and cafés from 8pm to 2am. */
  nightMult: number;
  /** Close contact in pubs on weekend afternoons (match days). */
  matchMult: number;
  /** Bigger crowds stop diluting at this many people (Crowds); lower means crowds count for more. */
  crowdSize: number;

  // Symptoms.
  /** Chance each person who falls ill earns a point. */
  illPoints: number;
  /** Chance an ill person dies (Collapse). */
  lethality: number;
}

/** A starting disease: the same skill tree, a different opening. */
export interface Strain {
  id: StrainId; name: string;
  /** One line for the new-game screen. */
  blurb: string;
  /** Points added to the difficulty's starting points. */
  points: number;
  apply: (d: Disease) => void;
}
export type StrainId = 'quiet' | 'loud' | 'stray';

export const STRAINS: Strain[] = [
  { id: 'quiet', name: 'The Whisper', blurb: 'No symptoms and nobody looking. Slow to start, hard to notice. The classic.', points: 0, apply: () => {} },
  {
    id: 'loud', name: 'The Blaze', blurb: 'A third more close contacts everywhere and 3 extra points, but one carrier in five falls ill, so doctors notice sooner.', points: 3,
    apply: (d) => { for (const k of Object.keys(d.contacts) as VenueKind[]) d.contacts[k] *= 1.35; d.symptomChance += 0.2; },
  },
  {
    id: 'stray', name: 'The Stray', blurb: 'Lives in city wildlife: rats carry it between buildings from the start and every animal route is a third stronger, but it passes between people a little less easily.', points: 0,
    apply: (d) => { d.ratRate += 0.000015; d.animalMult *= 1.3; d.contactRate *= 0.85; d.homeRate *= 0.9; },
  },
];
export const strainOf = (id: string | undefined) => STRAINS.find((s) => s.id === id) ?? STRAINS[0];

export function startingDisease(name: string, strain?: string): Disease {
  const d = baseDisease(name);
  strainOf(strain).apply(d);
  return d;
}

function baseDisease(name: string): Disease {
  return {
    name,
    // About a 50% chance of passing it to each housemate over a shared night at home.
    homeRate: 0.0011,
    contactRate: 0.0007,
    contacts: {
      office: 4, industrial: 4, shop: 2, food: 3, pub: 4, school: 6,
      health: 3, worship: 3, leisure: 3, service: 2,
    },
    doorstep: 6,
    crowds: false,
    streetChance: 0,
    streetRadius: 0,
    contamHours: 0,
    ventRate: 0,
    awayRate: 0,
    waterRate: 0,
    ratRate: 0,
    petRate: 0,
    pigeonRate: 0,
    foxRate: 0,
    animalMult: 1,
    scavengerMult: 1,
    symptomChance: 0,
    symptomDelayHours: [36, 96],
    illGoesOut: 0,
    reportChance: 0.6,
    reportWeight: 6,
    testDelayHours: 12,
    testMult: 1,
    falseNegative: 0,
    traceMult: 1,
    vaccineMult: 1,
    traceCap: 1,
    vaccinePressure: 1.5,
    isolateDays: 10,
    isolateBreak: 0,
    closeDays: 3,
    restless: 0,
    rushMult: 1,
    nightMult: 1,
    matchMult: 1,
    crowdSize: 40,
    illPoints: 0,
    lethality: 0,
  };
}

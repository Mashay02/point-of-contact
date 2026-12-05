import type { Disease, VenueKind } from './disease';

// The skill tree: seven branches of ten skills each, laid out as one first skill that
// splits into two, then three, then three more, then joins into one final skill (see EDGES).
// The first four branches' original names, costs and icons come from the skill tree
// mockup (docs/mockups/SkillTree.dc.html); the fourth column and the last three branches
// (Daily life, Resistance, Symptoms) were added later.
// Each description says exactly what the skill does in this build.

export interface Skill {
  id: string;
  name: string;
  cost: number;
  /** SVG path data, 24x24, drawn as a stroke. */
  icon: string;
  desc: string;
  apply?: (d: Disease) => void;
  /** Why it cannot be bought yet. */
  later?: string;
}

export interface Branch { id: string; name: string; sub: string; skills: Skill[] }

/** Each branch's accent colour on the skill tree screen. */
export const BRANCH_COLOURS: Record<string, string> = {
  airways: '#5cb8ff', touch: '#ffb03d', animals: '#5fd38d', stealth: '#a88bff',
  daily: '#ff8a3d', resistance: '#3dd6c8', symptoms: '#ff4d6d',
};

/** Short tags for what a skill mostly changes, shown on the skill tree. */
export function skillTags(id: string): string[] {
  const tags: Record<string, string[]> = {
    coughing: ['Spread', 'Symptoms'], sneezing: ['Street'], deepcough: ['Spread', 'Symptoms'], lingering: ['Places'],
    crowds: ['Crowds'], vents: ['Flats'], finedroplets: ['Places', 'Street'], carriages: ['Crowds'], aircon: ['Workplaces'], airborne: ['Spread', 'Street'],
    dirtyhands: ['Spread', 'Doorstep'], surfaces: ['Places'], sharedfood: ['Cafés', 'Pubs'], cash: ['Shops'], transport: ['Travel'],
    takeaways: ['Doorstep'], doorhandles: ['Places'], rail: ['Travel', 'Rush hour'], apps: ['Doorstep', 'Cafés'], water: ['Homes'],
    rats: ['Animals'], pigeons: ['Animals', 'Jumps'], pets: ['Animals', 'Homes'], fleas: ['Animals', 'Homes'], foxes: ['Animals', 'Jumps'],
    bins: ['Animals'], sewers: ['Animals'], nightraids: ['Animals', 'Jumps'], strays: ['Animals', 'Homes'], speciesjump: ['Animals'],
    slowonset: ['Stealth'], mildcases: ['Stealth'], cold: ['Stealth'], hardtotest: ['Stealth', 'Vaccine'], falseneg: ['Tracers'],
    scrambled: ['Tracers'], quietcarriers: ['Stealth'], lostsystem: ['Tracers'], fakeaddress: ['Tracers'], mutation: ['Vaccine'],
    restless: ['Behaviour'], rushhour: ['Rush hour'], schoolgate: ['Schools'], nightowl: ['Nights out'], matchday: ['Pubs', 'Weekends'],
    playdates: ['Homes', 'Schools'], lastorders: ['Pubs'], derby: ['Pubs', 'Rush hour'], sleepovers: ['Homes'], superspreader: ['Behaviour', 'Spread'],
    toughshell: ['Vaccine'], shrugsoff: ['Vaccine'], slippery: ['Tracers'], shapeshifter: ['Vaccine'], testdodger: ['Testing'],
    'fatigue-iso': ['Isolation'], antigendrift: ['Vaccine'], quickrecovery: ['Isolation'], reopening: ['Closures'], vaccineescape: ['Vaccine'],
    fever: ['Symptoms', 'Points'], rash: ['Spread', 'Symptoms'], fatigue: ['Homes', 'Points'], vomiting: ['Places', 'Symptoms'], delirium: ['Behaviour'],
    nightsweats: ['Homes'], seizures: ['Symptoms', 'Points'], paranoia: ['Stealth'], insomnia: ['Nights out'], collapse: ['Deaths', 'Points'],
  };
  return tags[id] ?? [];
}

/** Which skill leads to which, by index within a branch. A skill can be bought once any skill leading to it is owned. */
export const EDGES: [number, number][] = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [3, 6], [4, 7], [5, 8], [6, 9], [7, 9], [8, 9]];

const mulContacts = (d: Disease, kinds: VenueKind[] | 'all', m: number) => {
  for (const k of Object.keys(d.contacts) as VenueKind[]) if (kinds === 'all' || kinds.includes(k)) d.contacts[k] *= m;
};

export const BRANCHES: Branch[] = [
  {
    id: 'airways', name: 'Airways', sub: 'Spreads through the air', skills: [
      { id: 'coughing', name: 'Coughing', cost: 4, icon: 'M4 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M3 21c0-4 2-6 5-6 2 0 3.5 1 4.5 2.5M14 9h3M15 5l3-1.5M15 13l3 1.5M20 9h1',
        desc: 'Carriers cough. Everyone has half as many close contacts again wherever they go, but 15% of carriers start to feel ill and stay home.',
        apply: (d) => { mulContacts(d, 'all', 1.5); d.symptomChance += 0.15; } },
      { id: 'sneezing', name: 'Sneezing', cost: 6, icon: 'M3 9a4 4 0 1 0 8 0a4 4 0 1 0-8 0M2 21c0-4 2-5.5 5-5.5 2 0 3.5.8 4.5 2.5M14 9h.01M17 6h.01M17.5 11h.01M20.5 8h.01M21 13h.01M20 4h.01',
        desc: 'Carriers can now infect people they pass in the street, within a couple of metres. The first time passers-by are at risk.',
        apply: (d) => { d.streetChance += 0.03; d.streetRadius = Math.max(d.streetRadius, 3); } },
      { id: 'deepcough', name: 'Deep cough', cost: 5, icon: 'M12 3v9M12 12c-1.5-2-3-3-4.5-3C5 9 3 13 3 17c0 2 1 3 2.5 3S9 19 9 17v-3M12 12c1.5-2 3-3 4.5-3C19 9 21 13 21 17c0 2-1 3-2.5 3S15 19 15 17v-3',
        desc: 'Spreads half as much again inside homes, and more in offices and schools, but another 15% of carriers fall ill.',
        apply: (d) => { d.homeRate *= 1.5; mulContacts(d, ['office', 'industrial', 'school'], 1.3); d.symptomChance += 0.15; } },
      { id: 'lingering', name: 'Lingering air', cost: 12, icon: 'M7 17a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5a4.25 4.25 0 0 1 .5 8.5zM9 21h.01M13 21h.01M17 21h.01',
        desc: 'Hangs in a room for two hours after a carrier leaves, so later visitors can still catch it.',
        apply: (d) => { d.contamHours = Math.max(d.contamHours, 2); } },
      { id: 'crowds', name: 'Crowds', cost: 10, icon: 'M9.5 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M7 20c0-3.5 2-5.5 5-5.5s5 2 5 5.5M3 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0M17 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0M2 18c0-2 1-3.5 3-3.5M22 18c0-2-1-3.5-3-3.5',
        desc: 'The bigger the crowd, the more close contacts: packed pubs, schools and offices stop diluting it and start feeding it.',
        apply: (d) => { d.crowds = true; } },
      { id: 'vents', name: 'Vents', cost: 11, icon: 'M4 5h16v14H4zM8 9h8M8 12h8M8 15h8',
        desc: 'Travels through shared ventilation, reaching other households in the same block of flats.',
        apply: (d) => { d.ventRate += 0.00015; mulContacts(d, ['office'], 1.3); } },
      { id: 'finedroplets', name: 'Fine droplets', cost: 9, icon: 'M6 6h.01M10 4h.01M14 6h.01M18 4h.01M8 10h.01M12 9h.01M16 10h.01M6 14h.01M10 13h.01M14 15h.01M18 13h.01M9 18h.01M13 19h.01M17 18h.01',
        desc: 'Droplets so fine they hang everywhere: rooms stay infectious an hour longer after a carrier leaves, and street spread is a third stronger.',
        apply: (d) => { d.contamHours += 1; d.streetChance *= 1.33; } },
      { id: 'carriages', name: 'Packed carriages', cost: 10, icon: 'M3 7h18v9H3zM6 16l-1 3M18 16l1 3M7 10h2M11 10h2M15 10h2M3 13h18',
        desc: 'Crowds count for even more: the busiest places pass it around as if they were twice as full.',
        apply: (d) => { d.crowdSize = Math.min(d.crowdSize, 20); } },
      { id: 'aircon', name: 'Air conditioning', cost: 9, icon: 'M3 5h18v6H3zM6 8h12M7 14c0 2-2 2-2 4M12 14c0 2-2 2-2 4M17 14c0 2-2 2-2 4',
        desc: 'Shared air in offices, shops and venues: half as many close contacts again in each.',
        apply: (d) => mulContacts(d, ['office', 'shop', 'leisure'], 1.5) },
      { id: 'airborne', name: 'Airborne', cost: 20, icon: 'M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7a2.5 2.5 0 1 1-2.5 2.5',
        desc: 'Fully airborne. Street spread reaches 8 metres and is three times as strong, and every close contact counts for more.',
        apply: (d) => { d.streetChance = Math.max(d.streetChance, 0.03) * 3; d.streetRadius = Math.max(d.streetRadius, 8); mulContacts(d, 'all', 1.3); } },
    ],
  },
  {
    id: 'touch', name: 'Touch', sub: 'Hands, surfaces and food', skills: [
      { id: 'dirtyhands', name: 'Dirty hands', cost: 4, icon: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4a1.5 1.5 0 0 1 3 0v7m0-5.5a1.5 1.5 0 0 1 3 0V13m0-3a1.5 1.5 0 0 1 3 0v5a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.8-2.4L5 15.5a1.6 1.6 0 0 1 2.5-2z',
        desc: 'Passes on through handshakes and shared objects: every close contact counts for a third more, and doorstep visits twice as much.',
        apply: (d) => { d.contactRate *= 1.33; d.doorstep *= 2; } },
      { id: 'surfaces', name: 'Surfaces', cost: 7, icon: 'M7.5 3h9a1.5 1.5 0 0 1 1.5 1.5V21H6V4.5A1.5 1.5 0 0 1 7.5 3zM14.5 12h.01M3 21h18',
        desc: 'Survives on door handles and counters for four hours after a carrier leaves, so later visitors can catch it.',
        apply: (d) => { d.contamHours = Math.max(d.contamHours, 4); } },
      { id: 'sharedfood', name: 'Shared food', cost: 8, icon: 'M7 12a6 6 0 1 0 12 0a6 6 0 1 0-12 0M10.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M3 4v6a1.5 1.5 0 0 0 3 0V4M4.5 11.5V20',
        desc: 'Anyone handling food can infect a whole room: twice the close contacts in cafés and pubs.',
        apply: (d) => mulContacts(d, ['food', 'pub'], 2) },
      { id: 'cash', name: 'Cash and cards', cost: 9, icon: 'M3 6h18v12H3zM3 10h18M7 15h4',
        desc: 'Every till and card reader becomes a hand-off: two and a half times the close contacts in shops and banks.',
        apply: (d) => mulContacts(d, ['shop', 'service'], 2.5) },
      { id: 'transport', name: 'Public transport', cost: 10, icon: 'M5 5h14a1 1 0 0 1 1 1v11H4V6a1 1 0 0 1 1-1zM4 12h16M8 17v2M16 17v2M8 15h.01M16 15h.01M12 5v7',
        desc: 'People who leave the area can catch it on the bus or Tube and bring it home. The bigger the outbreak, the likelier.',
        apply: (d) => { d.awayRate += 0.002; } },
      { id: 'takeaways', name: 'Takeaways', cost: 9, icon: 'M6 8h12l-1 13H7zM9 8V6a3 3 0 0 1 6 0v2',
        desc: 'Deliveries carry it into homes the carrier never goes inside: doorstep visits are four times as risky.',
        apply: (d) => { d.doorstep *= 4; } },
      { id: 'doorhandles', name: 'Door handles', cost: 9, icon: 'M6 3h9a1 1 0 0 1 1 1v17H5V4a1 1 0 0 1 1-1zM12 12h6a2 2 0 0 1 0 4h-2',
        desc: 'Every door handle passes it on: places stay infectious for two more hours after a carrier leaves.',
        apply: (d) => { d.contamHours += 2; } },
      { id: 'rail', name: 'Rush-hour rail', cost: 10, icon: 'M7 3h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM5 11h14M8 21l2-4M16 21l-2-4M9 14h.01M15 14h.01',
        desc: 'Packed trains: people who leave the area catch it twice as often, and weekday rush hours count a fifth more.',
        apply: (d) => { d.awayRate *= 2; d.rushMult *= 1.2; } },
      { id: 'apps', name: 'Delivery apps', cost: 9, icon: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM10 6h4M10 11h4l-1 4h-2zM11 19h2',
        desc: 'Couriers on every doorstep: doorstep visits half as risky again, and a third more close contacts in cafés.',
        apply: (d) => { d.doorstep *= 1.5; mulContacts(d, ['food'], 1.3); } },
      { id: 'water', name: 'Water supply', cost: 22, icon: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11zM9.5 15a2.5 2.5 0 0 0 2.5 2.5',
        desc: 'Gets into the shared water: anyone at home can catch it without meeting a carrier, more often as the outbreak grows.',
        apply: (d) => { d.waterRate += 0.0005; } },
    ],
  },
  {
    id: 'animals', name: 'Animals', sub: 'City wildlife and pets', skills: [
      { id: 'rats', name: 'Rats', cost: 5, icon: 'M3 15c0-4 3-6.5 7-6.5 3.5 0 6 1.5 8 4l3 1.5-1.5 2H6a3 3 0 0 1-3-1zM10 7.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M17 13h.01M3 15c-1.5 0-2 1.5-1 3s3 2 5 2',
        desc: 'Rats carry it between buildings that stand close together, ignoring doors and walls.',
        apply: (d) => { d.ratRate += 0.000015; } },
      { id: 'pigeons', name: 'Pigeons', cost: 8, icon: 'M15 6a2.5 2.5 0 0 1 5 0l1.5 1H20c0 6-3 10-8 10H8l-5 3 3-6c0-4 3-7 7-7 .7 0 1.4.1 2 .3M11 17v4M14 17v4M17.5 6h.01',
        desc: 'Pigeons pick it up where carriers gather and drop it somewhere new, up to 400 metres away.',
        apply: (d) => { d.pigeonRate += 0.05; } },
      { id: 'pets', name: 'Pets', cost: 8, icon: 'M4 10a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M16 10a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 12c-3 0-5 2.5-5 5 0 1.5 1 2.5 2.5 2.5 1 0 1.5-.5 2.5-.5s1.5.5 2.5.5c1.5 0 2.5-1 2.5-2.5 0-2.5-2-5-5-5z',
        desc: 'Dogs and cats pass it between neighbouring homes, and between dog walkers.',
        apply: (d) => { d.petRate += 0.00001; } },
      { id: 'fleas', name: 'Fleas', cost: 10, icon: 'M8 13a4 5 0 1 0 8 0a4 5 0 1 0-8 0M12 8V5M10 5h4M8 11L4 9M8 14H3M8 17l-4 2M16 11l4-2M16 14h5M16 17l4 2',
        desc: 'Fleas move it between animals and people: every animal route half as strong again, and a little more spread at home.',
        apply: (d) => { d.animalMult *= 1.5; d.homeRate *= 1.15; } },
      { id: 'foxes', name: 'Foxes', cost: 9, icon: 'M4 3l4 5h8l4-5 1 9-9 9-9-9zM9 13h.01M15 13h.01M11 17.5h2',
        desc: 'Foxes roam at night and carry it between neighbourhoods, up to 900 metres away.',
        apply: (d) => { d.foxRate += 0.08; } },
      { id: 'bins', name: 'Bins', cost: 9, icon: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v6M14 11v6',
        desc: 'Bins become meeting points: rats and foxes are twice as active.',
        apply: (d) => { d.scavengerMult *= 2; } },
      { id: 'sewers', name: 'Sewers', cost: 10, icon: 'M4 12a8 8 0 0 1 16 0v8H4zM4 16h16M8 12v8M12 12v8M16 12v8',
        desc: 'Rats run the sewers between buildings: rat spread is twice as strong.',
        apply: (d) => { d.ratRate *= 2; } },
      { id: 'nightraids', name: 'Night raids', cost: 9, icon: 'M20 15A8 8 0 1 1 9 4a6 6 0 0 0 11 11zM15 8l1 2 2 .5-1.5 1.5.5 2-2-1-2 1 .5-2L12 10.5 14 10z',
        desc: 'Foxes raid further every night: fox jumps happen half as often again.',
        apply: (d) => { d.foxRate *= 1.5; } },
      { id: 'strays', name: 'Strays', cost: 9, icon: 'M5 10a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 10a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 13c-3 0-5 2-5 4.5 0 1.5 1 2.5 2.5 2.5 1 0 1.5-.5 2.5-.5s1.5.5 2.5.5c1.5 0 2.5-1 2.5-2.5 0-2.5-2-4.5-5-4.5zM4 4l16 16',
        desc: 'Stray cats and dogs roam between homes: pet spread twice as strong, even without Pets.',
        apply: (d) => { d.petRate = Math.max(d.petRate, 0.00001) * 2; } },
      { id: 'speciesjump', name: 'Species jump', cost: 20, icon: 'M4 8h13l-3-3M20 16H7l3 3',
        desc: 'Passes freely between animals and people: every animal route is twice as strong.',
        apply: (d) => { d.animalMult *= 2; } },
    ],
  },
  {
    id: 'stealth', name: 'Stealth', sub: 'Harder to notice and trace', skills: [
      { id: 'slowonset', name: 'Slow onset', cost: 5, icon: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3.5 2',
        desc: 'Symptoms take half as long again to appear, so carriers who will fall ill keep to their routine for longer.',
        apply: (d) => { d.symptomDelayHours = [d.symptomDelayHours[0] * 1.5, d.symptomDelayHours[1] * 1.5]; } },
      { id: 'mildcases', name: 'Mild cases', cost: 8, icon: 'M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0zM12 11v6',
        desc: 'Some ill people feel well enough to carry on: 40% keep to their routine instead of staying home.',
        apply: (d) => { d.illGoesOut = Math.min(1, d.illGoesOut + 0.4); } },
      { id: 'cold', name: 'Looks like a cold', cost: 8, icon: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M4 4l16 16',
        desc: 'People shrug it off as a cold: another 30% of ill people keep going out.',
        apply: (d) => { d.illGoesOut = Math.min(1, d.illGoesOut + 0.3); } },
      { id: 'hardtotest', name: 'Hard to test', cost: 11, icon: 'M9 3h6M10 3v6l-4.5 8.5A2.5 2.5 0 0 0 7.7 21h8.6a2.5 2.5 0 0 0 2.2-3.5L14 9V3M4 4l16 16',
        desc: 'Tests take longer to develop: GP reports raise suspicion a third less, community testing finds 40% fewer carriers, and vaccine research starts a day later.',
        apply: (d) => { d.reportWeight *= 0.67; d.testDelayHours += 24; d.testMult *= 0.6; } },
      { id: 'falseneg', name: 'False negatives', cost: 10, icon: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M9 9l6 6M15 9l-6 6',
        desc: 'A third of the people contact tracers find test clear and go straight back out instead of isolating.',
        apply: (d) => { d.falseNegative = Math.min(0.9, d.falseNegative + 0.33); } },
      { id: 'scrambled', name: 'Scrambled trail', cost: 12, icon: 'M9 15l-2 2a3 3 0 0 1-4-4l3-3a3 3 0 0 1 4 0M15 9l2-2a3 3 0 0 1 4 4l-3 3a3 3 0 0 1-4 0M9 4v2M4 9h2M15 20v-2M20 15h-2',
        desc: 'Contact tracers lose the thread: they follow the trail back from each case half as often.',
        apply: (d) => { d.traceMult *= 0.5; } },
      { id: 'quietcarriers', name: 'Quiet carriers', cost: 9, icon: 'M12 4a3 3 0 1 0 0 6a3 3 0 1 0 0-6M6 21c0-4 2.5-7 6-7s6 3 6 7M3 3l18 18',
        desc: 'Even ill people rarely bother the doctor: 40% fewer GP visits.',
        apply: (d) => { d.reportChance *= 0.6; } },
      { id: 'lostsystem', name: 'Lost in the system', cost: 10, icon: 'M4 4h16v16H4zM8 9h8M8 13h5M15 15l4 4M19 15l-4 4',
        desc: 'Test results go missing: another 20% of the people tracers find test clear and carry on.',
        apply: (d) => { d.falseNegative = Math.min(0.9, d.falseNegative + 0.2); } },
      { id: 'fakeaddress', name: 'Fake addresses', cost: 10, icon: 'M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10zM12 8v3M12 14h.01',
        desc: 'Contacts give the wrong details: tracers follow the trail back 30% less often.',
        apply: (d) => { d.traceMult *= 0.7; } },
      { id: 'mutation', name: 'Mutation', cost: 22, icon: 'M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9M8.5 6h7M8.5 18h7M10 12h4',
        desc: 'Changes fast enough to undo vaccine work: knocks 15 points off the vaccine bar when bought and slows research by a quarter.',
        apply: (d) => { d.vaccineMult *= 0.75; } },
    ],
  },
  {
    id: 'daily', name: 'Daily life', sub: 'How carriers live their days', skills: [
      { id: 'restless', name: 'Restless', cost: 3, icon: 'M13 4a2 2 0 1 0 0 .01M10 21l2-6 3 3v4M8 12l3-3 3 2 3 1M11 9l-2 5',
        desc: 'Carriers get itchy feet: at home in the daytime, each has a 10% chance each hour of popping out to a café, shop or pub for an hour.',
        apply: (d) => { d.restless += 0.1; } },
      { id: 'rushhour', name: 'Rush hour', cost: 5, icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l4 2M3 12h2M19 12h2',
        desc: 'Weekday rush hours (7 to 9:30am and 5 to 7pm): close contact and street spread twice as strong.',
        apply: (d) => { d.rushMult *= 2; } },
      { id: 'schoolgate', name: 'School gate', cost: 5, icon: 'M3 21V9l9-6 9 6v12M9 21v-6h6v6M3 13h18',
        desc: 'Packed school gates and classrooms: 60% more close contacts at schools.',
        apply: (d) => mulContacts(d, ['school'], 1.6) },
      { id: 'nightowl', name: 'Night owl', cost: 7, icon: 'M12 4a6 6 0 0 0 0 12a6 6 0 0 0 0-12M9 9h.01M15 9h.01M10 13l2 1 2-1M6 4l2 3M18 4l-2 3M9 20h6',
        desc: 'Late nights out: in pubs and cafés from 8pm to 2am, close contact is 60% stronger.',
        apply: (d) => { d.nightMult *= 1.6; } },
      { id: 'matchday', name: 'Match day', cost: 8, icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7l4 3-1.5 4.5h-5L8 10zM12 3v4M21 10l-5 0M3 10h5M15 15l2 5M9 15l-2 5',
        desc: 'Weekend afternoons in the pub for the football: close contact there two and a half times as strong.',
        apply: (d) => { d.matchMult *= 2.5; } },
      { id: 'playdates', name: 'Playdates', cost: 7, icon: 'M8 7a2.5 2.5 0 1 0 0 .01M16 7a2.5 2.5 0 1 0 0 .01M4 20c0-3.5 1.8-6 4-6s4 2.5 4 6M12 20c0-3.5 1.8-6 4-6s4 2.5 4 6',
        desc: 'Children visit each other after school: spread at home a fifth stronger, and a fifth more close contacts at schools.',
        apply: (d) => { d.homeRate *= 1.2; mulContacts(d, ['school'], 1.2); } },
      { id: 'lastorders', name: 'Last orders', cost: 9, icon: 'M7 4h10l-1 16H8zM7 8h10M12 11v5',
        desc: 'One more for the road: half as many close contacts again in pubs, and ill people still go out 15% of days.',
        apply: (d) => { mulContacts(d, ['pub'], 1.5); d.illGoesOut = Math.min(1, d.illGoesOut + 0.15); } },
      { id: 'derby', name: 'Derby day', cost: 10, icon: 'M4 6h16v12H4zM12 6v12M8 12h.01M16 12h.01M2 9h2M2 15h2M20 9h2M20 15h2',
        desc: 'The big game packs every pub: match-day contact 60% stronger still, and weekday rush hours a fifth busier.',
        apply: (d) => { d.matchMult *= 1.6; d.rushMult *= 1.2; } },
      { id: 'sleepovers', name: 'Sleepovers', cost: 9, icon: 'M3 18v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6M3 15h18M7 10V8a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2',
        desc: 'Children stay over at friends\' homes: spread at home a quarter stronger.',
        apply: (d) => { d.homeRate *= 1.25; } },
      { id: 'superspreader', name: 'Super-spreader', cost: 20, icon: 'M12 12a2 2 0 1 0 0 .01M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8',
        desc: 'Carriers cannot sit still: twice as restless, and half as many close contacts again everywhere outside the home.',
        apply: (d) => { d.restless = Math.max(d.restless, 0.1) * 2; mulContacts(d, 'all', 1.5); } },
    ],
  },
  {
    id: 'resistance', name: 'Resistance', sub: 'Against the vaccine and tracers', skills: [
      { id: 'toughshell', name: 'Tough shell', cost: 4, icon: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
        desc: 'Harder to study in the lab: vaccine research runs 8% slower.',
        apply: (d) => { d.vaccineMult *= 0.92; } },
      { id: 'shrugsoff', name: 'Shrugs off treatment', cost: 6, icon: 'M9 3h6v4l3 3v11H6V10l3-3zM9 13h6M12 10v6M4 4l16 16',
        desc: 'Treatment barely helps, so ill people worry the authorities less: illness speeds up the vaccine half as much.',
        apply: (d) => { d.vaccinePressure *= 0.5; } },
      { id: 'slippery', name: 'Slippery', cost: 6, icon: 'M4 14c2-3 4-3 6 0s4 3 6 0 4-3 4-3M4 9c2-3 4-3 6 0s4 3 6 0 4-3 4-3M4 19c2-3 4-3 6 0s4 3 6 0',
        desc: 'Hard to pin down: contact tracers reach 15% fewer people each hour.',
        apply: (d) => { d.traceCap *= 0.85; } },
      { id: 'shapeshifter', name: 'Shape-shifter', cost: 9, icon: 'M12 3l3 5 5 1-3.5 4 1 5.5L12 16l-5.5 2.5 1-5.5L4 9l5-1z',
        desc: 'Keeps changing its outer coat: vaccine research 15% slower.',
        apply: (d) => { d.vaccineMult *= 0.85; } },
      { id: 'testdodger', name: 'Test dodger', cost: 8, icon: 'M9 3h6M10 3v7l-4 8a2 2 0 0 0 2 3h8a2 2 0 0 0 2-3l-4-8V3M8 15h8',
        desc: 'Hides from swabs: community testing finds 25% fewer carriers.',
        apply: (d) => { d.testMult *= 0.75; } },
      { id: 'fatigue-iso', name: 'Isolation fatigue', cost: 8, icon: 'M4 21V9l8-6 8 6v12M9 21v-6h6v6M14 9l4 4M18 9l-4 4',
        desc: 'People get fed up of isolating: on any given day, 30% of isolating people go out as normal.',
        apply: (d) => { d.isolateBreak = Math.min(0.9, d.isolateBreak + 0.3); } },
      { id: 'antigendrift', name: 'Antigen drift', cost: 10, icon: 'M4 12c3-6 5-6 8 0s5 6 8 0M4 6h4M16 18h4',
        desc: 'Drifts away from the vaccine: knocks 10 off the vaccine bar when evolved, and research runs 10% slower.',
        apply: (d) => { d.vaccineMult *= 0.9; } },
      { id: 'quickrecovery', name: 'Quick recovery', cost: 9, icon: 'M3 12h4l3-8 4 16 3-8h4',
        desc: 'People feel better fast and stop isolating after 5 days instead of 10.',
        apply: (d) => { d.isolateDays = Math.min(d.isolateDays, 5); } },
      { id: 'reopening', name: 'Reopening', cost: 9, icon: 'M4 21V8l8-5 8 5v13M9 21v-7h6v7M12 3v3',
        desc: 'Pressure to reopen: places closed over a cluster reopen after 1 day instead of 3.',
        apply: (d) => { d.closeDays = 1; } },
      { id: 'vaccineescape', name: 'Vaccine escape', cost: 22, icon: 'M18 3l3 3-2 2M14 7l3 3M5 14l5 5M3 21l3-3M8 11l5 5 7-7-5-5zM15 15l6 6',
        desc: 'Slips past the vaccine: knocks 20 off the vaccine bar when evolved, and research runs 30% slower.',
        apply: (d) => { d.vaccineMult *= 0.7; } },
    ],
  },
  {
    id: 'symptoms', name: 'Symptoms', sub: 'Visible illness: more spread, more attention', skills: [
      { id: 'fever', name: 'Fever', cost: 3, icon: 'M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0zM12 9v8M17 4h3M17 8h2',
        desc: 'Carriers run a temperature: 12% more fall ill (and usually stay home and see their GP), but each person who falls ill has a 1 in 4 chance of earning you a point.',
        apply: (d) => { d.symptomChance += 0.12; d.illPoints += 0.25; } },
      { id: 'rash', name: 'Rash', cost: 5, icon: 'M5 5h14v14H5zM9 9h.01M14 9h.01M12 12h.01M9 15h.01M15 15h.01',
        desc: 'Itchy skin and scratching: 15% more close contacts everywhere outside the home, and 8% more fall ill.',
        apply: (d) => { mulContacts(d, 'all', 1.15); d.symptomChance += 0.08; } },
      { id: 'fatigue', name: 'Fatigue', cost: 5, icon: 'M3 12h14a3 3 0 0 1 0 6H3zM3 12V8M7 6h3l-3 3h3',
        desc: 'Exhausted people stay in together: spread at home a third stronger, and each ill person more likely to earn a point.',
        apply: (d) => { d.homeRate *= 1.3; d.illPoints += 0.15; } },
      { id: 'vomiting', name: 'Vomiting', cost: 7, icon: 'M8 5a4 4 0 0 1 8 0v4a4 4 0 0 1-8 0zM12 13v2M9 18c1 1 2 1 3 0s2-1 3 0M10 21h.01M14 21h.01',
        desc: 'Messy: places stay infectious three hours after an ill person leaves, every contact is 15% stronger, and 10% more fall ill.',
        apply: (d) => { d.contamHours = Math.max(d.contamHours, 3); d.contactRate *= 1.15; d.symptomChance += 0.1; } },
      { id: 'delirium', name: 'Delirium', cost: 8, icon: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 8c2 0 3 1 3 2.5S13.5 13 12 13s-3-1-3-2.5M12 16h.01',
        desc: 'Confused people wander out: a quarter of ill people keep to their routine anyway.',
        apply: (d) => { d.illGoesOut = Math.min(1, d.illGoesOut + 0.25); } },
      { id: 'nightsweats', name: 'Night sweats', cost: 6, icon: 'M20 15A8 8 0 1 1 9 4a6 6 0 0 0 11 11zM7 17v2M11 18v2',
        desc: 'Sleepless nights at home: home spread a quarter stronger.',
        apply: (d) => { d.homeRate *= 1.25; } },
      { id: 'seizures', name: 'Seizures', cost: 9, icon: 'M13 2L4 14h7l-1 8 9-12h-7z',
        desc: 'Frightening symptoms: 10% more fall ill, and each ill person a quarter more likely to earn a point.',
        apply: (d) => { d.symptomChance += 0.1; d.illPoints += 0.25; } },
      { id: 'paranoia', name: 'Paranoia', cost: 9, icon: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M12 2v2M12 20v2',
        desc: 'Ill people distrust doctors: 30% fewer GP visits.',
        apply: (d) => { d.reportChance *= 0.7; } },
      { id: 'insomnia', name: 'Insomnia', cost: 8, icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 2M4 4l16 16',
        desc: 'Ill people roam at night: 15% more keep going out, and late-night contact in pubs and cafés a fifth stronger.',
        apply: (d) => { d.illGoesOut = Math.min(1, d.illGoesOut + 0.15); d.nightMult *= 1.2; } },
      { id: 'collapse', name: 'Collapse', cost: 22, icon: 'M12 3a5 5 0 0 0-5 5c0 3 2 4 2 6h6c0-2 2-3 2-6a5 5 0 0 0-5-5zM9 17h6M10 20h4',
        desc: 'The deadly late upgrade: a fifth of people who fall ill die two to four days later. Each death earns a point, but deaths raise suspicion and speed up the vaccine.',
        apply: (d) => { d.lethality += 0.2; } },
    ],
  },
];

export const SKILLS = new Map<string, { skill: Skill; branch: Branch; index: number }>();
for (const b of BRANCHES) b.skills.forEach((skill, index) => SKILLS.set(skill.id, { skill, branch: b, index }));

/** Skills that lead to this one (any one of them unlocks it). */
export function prerequisites(id: string): Skill[] {
  const e = SKILLS.get(id);
  if (!e) return [];
  return EDGES.filter(([, to]) => to === e.index).map(([from]) => e.branch.skills[from]);
}

/** Skills a new player starts with: the first skill of the four original branches. */
export const STARTER_SKILLS = ['coughing', 'dirtyhands', 'rats', 'slowonset'];

/** Unlock points to unlock a skill between games: dearer the further along its branch. */
export function unlockCost(id: string): number {
  const i = SKILLS.get(id)?.index ?? 0;
  if (i === 0) return STARTER_SKILLS.includes(id) ? 0 : 3;
  return i <= 2 ? 3 : i <= 5 ? 5 : i <= 8 ? 6 : 10;
}

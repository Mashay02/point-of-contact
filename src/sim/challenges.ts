import type { Simulation } from './Simulation';
import { DAY } from './clock';
import { SKILLS } from './skills';

// Challenges: extra goals for a win, each worth unlock points the first time. They are checked
// when a game is won; the profile remembers which are done (see ui/storage.ts).

export interface Challenge { id: string; name: string; desc: string; points: number; test: (sim: Simulation) => boolean }

const days = (sim: Simulation) => (sim.outcomeAt - (sim.log[0]?.t ?? 0)) / DAY;
const par = (sim: Simulation) => Math.round(16 + 2 * Math.log2(Math.max(1, sim.population / 4000)));
const ownsBranch = (sim: Simulation, branch: string) => [...sim.owned].some((id) => SKILLS.get(id)?.branch.id === branch);

export const CHALLENGES: Challenge[] = [
  { id: 'ghost', name: 'Under the radar', desc: 'Win having stayed unnoticed for at least 8 days.', points: 4,
    test: (s) => s.detectedAt < 0 || (s.detectedAt - (s.log[0]?.t ?? 0)) / DAY >= 8 },
  { id: 'wildfire', name: 'Wildfire', desc: 'Win at least 8 days inside the map\'s day to beat.', points: 4, test: (s) => days(s) <= par(s) - 8 },
  { id: 'minimal', name: 'Bare minimum', desc: 'Win on Normal or Hard having evolved no more than 8 skills.', points: 5, test: (s) => s.difficulty.id !== 'casual' && s.owned.size <= 8 },
  { id: 'noanimals', name: 'People person', desc: 'Win without evolving any Animals skill.', points: 3, test: (s) => !ownsBranch(s, 'animals') },
  { id: 'nostealth', name: 'In plain sight', desc: 'Win without evolving any Stealth or Resistance skill.', points: 5, test: (s) => !ownsBranch(s, 'stealth') && !ownsBranch(s, 'resistance') },
  { id: 'handsoff', name: 'Hands off', desc: 'Win without using an ability.', points: 3, test: (s) => s.abilitiesUsed === 0 },
  { id: 'photo', name: 'Photo finish', desc: 'Win with the vaccine at 90% or more.', points: 3, test: (s) => s.vaccine >= 90 },
  { id: 'hard', name: 'The hard way', desc: 'Win on Hard.', points: 6, test: (s) => s.difficulty.id === 'hard' },
  { id: 'stray', name: 'Gone feral', desc: 'Win with The Stray.', points: 3, test: (s) => s.strain === 'stray' },
  { id: 'blaze', name: 'Burn bright', desc: 'Win with The Blaze.', points: 3, test: (s) => s.strain === 'loud' },
];

/** Challenges this won game completes. */
export function challengesMet(sim: Simulation): Challenge[] {
  return sim.outcome === 'won' ? CHALLENGES.filter((c) => c.test(sim)) : [];
}

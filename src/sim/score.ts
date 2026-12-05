import type { Simulation } from './Simulation';
import { DAY } from './clock';

// The end-of-game score: how well you did, line by line, times the difficulty.
// It earns stars and unlock points, which are spent on the skill tree between games.

export interface ScoreLine { label: string; detail: string; points: number }
export interface Score {
  lines: ScoreLine[];
  /** Before the difficulty multiplier. */
  subtotal: number;
  multiplier: number;
  total: number;
  stars: 0 | 1 | 2 | 3;
  /** Unlock points earned: one per 100 points of score, at least 1 for finishing. */
  unlockPoints: number;
}

/** A loss earns at most one star (from 300 points); a win earns two, or three from 1,300 points. */
const ONE_STAR = 300;
const THREE_STARS = 1300;

export function scoreGame(sim: Simulation): Score {
  const N = sim.population;
  const pct = Math.round((100 * sim.infectedCount) / N);
  const won = sim.outcome === 'won';
  const days = Math.max(1, Math.round((sim.outcomeAt - (sim.log[0]?.t ?? 0)) / DAY));
  const hiddenDays = sim.detectedAt >= 0 ? (sim.detectedAt - (sim.log[0]?.t ?? 0)) / DAY : days;
  const lines: ScoreLine[] = [
    { label: 'Infected', detail: `${pct}% of the patch`, points: pct * 5 },
    { label: won ? 'Outbreak complete' : 'Vaccine got there first', detail: won ? 'Reached 90%' : 'No bonus', points: won ? 300 : 0 },
  ];
  if (won) {
    // Bigger maps take longer to cross, so the day to beat moves with the head count:
    // 16 for Angel's 4,000 people, two more for every doubling (19, 21 and 23 on the London stages).
    const par = Math.round(16 + 2 * Math.log2(Math.max(1, N / 4000)));
    lines.push({ label: 'Speed', detail: `${days} day${days === 1 ? '' : 's'} (${par} to beat)`, points: Math.max(0, (par - days) * 30) });
    lines.push({ label: 'Vaccine left to go', detail: `${Math.round(100 - sim.vaccine)}% unfinished`, points: Math.round((100 - sim.vaccine) * 3) });
  }
  lines.push({ label: 'Stayed hidden', detail: `${hiddenDays.toFixed(1)} days before anyone noticed`, points: Math.round(hiddenDays * 25) });
  const subtotal = lines.reduce((s, l) => s + l.points, 0);
  const multiplier = sim.difficulty.scoreMult;
  const total = Math.round(subtotal * multiplier);
  const stars: Score['stars'] = won ? (total >= THREE_STARS ? 3 : 2) : total >= ONE_STAR ? 1 : 0;
  return { lines, subtotal, multiplier, total, stars, unlockPoints: Math.max(1, Math.floor(total / 100)) };
}

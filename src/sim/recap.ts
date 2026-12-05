import type { Simulation } from './Simulation';
import { DAY, dayNumber } from './clock';

// The end-of-game recap: the handful of moments that decided the game, in order, and one line
// on why it went the way it did. Worked out from what the simulation recorded; nothing here
// changes the game.

export interface Recap {
  /** The moments, oldest first. */
  events: { day: number; text: string; kind: 'you' | 'them' | 'end'; t: number }[];
  /** Why it was won or lost, in a sentence or two. */
  verdict: string;
  /** What to try next time (losses and narrow wins). */
  tip: string;
}

const KIND_WORD: Record<string, string> = {
  home: 'at home', office: 'at work', industrial: 'at work', shop: 'in shops', food: 'in cafés and restaurants', pub: 'in pubs',
  school: 'at school', health: 'at surgeries', worship: 'at places of worship', leisure: 'at venues', service: 'in banks and offices',
};

export function recapGame(sim: Simulation): Recap {
  const N = sim.population;
  const events: Recap['events'] = [];
  const day = (t: number) => dayNumber(t);
  const start = sim.log[0]?.t ?? 0;
  const p0 = sim.people[sim.patientZero];
  if (p0) events.push({ t: start, day: day(start), text: `Patient zero: ${p0.first} ${p0.last}, ${p0.job.toLowerCase()}`, kind: 'you' });
  for (const n of [100, 1000, 10000]) {
    if (sim.log.length >= n && n < N * 0.9) events.push({ t: sim.log[n - 1].t, day: day(sim.log[n - 1].t), text: `${n.toLocaleString()} people infected`, kind: 'you' });
  }
  if (sim.detectedAt >= 0) {
    events.push({ t: sim.detectedAt, day: day(sim.detectedAt), text: `Noticed, with ${Math.round(sim.shareAtDetect * 100)}% of the map infected`, kind: 'them' });
    events.push({ t: sim.vaccineStartAt, day: day(sim.vaccineStartAt), text: 'Vaccine research starts', kind: 'them' });
  }
  if (sim.firstClosureAt >= 0) events.push({ t: sim.firstClosureAt, day: day(sim.firstClosureAt), text: `First place closed (${sim.closures} closure${sim.closures === 1 ? '' : 's'} in all)`, kind: 'them' });
  const half = Math.ceil(N * 0.5);
  if (sim.log.length >= half) events.push({ t: sim.log[half - 1].t, day: day(sim.log[half - 1].t), text: 'Half the map infected', kind: 'you' });
  const won = sim.outcome === 'won';
  events.push({ t: sim.outcomeAt, day: day(sim.outcomeAt), text: won ? `90% infected, vaccine at ${Math.floor(sim.vaccine)}%` : `Vaccine ready, with ${Math.round((100 * sim.infectedCount) / N)}% infected`, kind: 'end' });
  events.sort((a, b) => a.t - b.t);

  // Where it spread, and who spread it most.
  const byKind = new Map<string, number>(), byPerson = new Map<number, number>();
  for (const e of sim.log) {
    if (e.by >= 0) byPerson.set(e.by, (byPerson.get(e.by) ?? 0) + 1);
    const k = e.via === 'street' ? 'street' : e.via === 'animal' ? 'animal' : e.where >= 0 ? sim.places[e.where].kind : 'other';
    byKind.set(k, (byKind.get(k) ?? 0) + 1);
  }
  const top = [...byKind].filter(([k]) => k !== 'other').sort((a, b) => b[1] - a[1])[0];
  const topWord = top ? (top[0] === 'street' ? 'in the street' : top[0] === 'animal' ? 'through animals' : KIND_WORD[top[0]] ?? top[0]) : '';
  const best = [...byPerson].sort((a, b) => b[1] - a[1])[0];
  const spreader = best ? `${sim.people[best[0]].first} ${sim.people[best[0]].last} passed it to ${best[1]} people` : '';
  const where = top ? `Most infections happened ${topWord} (${Math.round((100 * top[1]) / sim.log.length)}%)` : '';
  const facts = [where, spreader, sim.peakIsolated ? `at the worst point ${sim.peakIsolated.toLocaleString()} carriers were isolating` : ''].filter(Boolean).join('; ');

  const hidden = sim.detectedAt >= 0 ? (sim.detectedAt - start) / DAY : -1;
  const race = sim.detectedAt >= 0 ? (sim.outcomeAt - sim.detectedAt) / DAY : 0;
  let verdict: string, tip = '';
  if (won) {
    verdict = sim.detectedAt < 0
      ? 'Nobody ever noticed. The vaccine was never started.'
      : `You stayed hidden for ${hidden.toFixed(1)} days and finished ${race.toFixed(1)} days after being noticed, with the vaccine at ${Math.floor(sim.vaccine)}%.`;
    if (sim.vaccine >= 80) tip = 'That was close. Staying hidden longer, or slowing the vaccine with Resistance skills, buys more room.';
  } else {
    const share = Math.round(sim.shareAtDetect * 100);
    verdict = `You were noticed on day ${day(sim.detectedAt)} with ${share}% infected, and the vaccine took ${race.toFixed(1)} days from there. You needed 90% and reached ${Math.round((100 * sim.infectedCount) / N)}%.`;
    if (sim.shareAtDetect < 0.15) tip = 'You were noticed early. Stealth skills (Slow onset, Mild cases) and fewer symptoms keep doctors quiet for longer.';
    else if (sim.peakIsolated > N * 0.08) tip = 'Tracers took a lot of carriers off the streets. Resistance and Stealth skills that dodge tests and tracers would keep them spreading.';
    else tip = 'It spread too slowly once the race began. More routes (street, surfaces, animals) or a busier patient zero would speed it up, and Mutate knocks the vaccine back.';
  }
  return { events, verdict: facts ? `${verdict} ${facts}.` : verdict, tip };
}

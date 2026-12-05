// Difficulty levels: how hard the authorities fight back. Casual is the original balance.
// Winning a level unlocks the next one (see ui/storage.ts, the player profile).

export type DifficultyId = 'casual' | 'normal' | 'hard';

export interface Difficulty {
  id: DifficultyId;
  name: string;
  /** One line for the difficulty screen. */
  blurb: string;
  /** Points you start a game with. */
  startPoints: number;
  /** How fast suspicion rises, from GP reports and from the size of the outbreak. */
  suspicionMult: number;
  /** Game days of vaccine research, before pressure from ill people speeds it up. */
  vaccineDays: number;
  /** Community tests per hour. */
  testMult: number;
  /** How many people contact tracers can reach per hour. */
  traceCapMult: number;
  /** Multiplies the end-of-game score. */
  scoreMult: number;
}

export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  casual: {
    id: 'casual', name: 'Casual', blurb: 'The authorities are slow to notice and slow to act. Winnable with the starting skills.',
    startPoints: 15, suspicionMult: 0.7, vaccineDays: 9, testMult: 0.7, traceCapMult: 0.75, scoreMult: 1,
  },
  normal: {
    id: 'normal', name: 'Normal', blurb: 'Doctors pay attention, and the vaccine comes sooner.',
    startPoints: 11, suspicionMult: 1.8, vaccineDays: 5.5, testMult: 1.6, traceCapMult: 1.4, scoreMult: 1.5,
  },
  hard: {
    id: 'hard', name: 'Hard', blurb: 'Fast tests, busy tracers and a vaccine in a hurry.',
    startPoints: 10, suspicionMult: 3, vaccineDays: 4.5, testMult: 2.4, traceCapMult: 1.9, scoreMult: 2,
  },
};

export const DIFFICULTY_ORDER: DifficultyId[] = ['casual', 'normal', 'hard'];

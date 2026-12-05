// Things that turn up on the map during a game, to click before they run out.
//
// Threats are the holes in the ship: the authorities opening a new front (a lab close to a
// breakthrough, a GP asking questions, a testing site). Each runs on a clock; pay points to
// stop it, or let it land. Chances are the other side, and rarer: a cluster of cases to cash in
// (worth more the bigger it is), or a crowd you can turn into a hotspot. Collecting chances pays for stopping threats.

export type EventKind = 'case' | 'crowd' | 'gp' | 'lab' | 'testing';

export interface MapEvent {
  id: number;
  kind: EventKind;
  /** Place it is pinned to. */
  place: number;
  /** For a new case, who caught it; else -1. */
  pid: number;
  /** Points a chance is worth when collected (older saves: none, so CASE_POINTS). */
  pts?: number;
  /** Game minute it appeared, and the game minute it runs out. */
  born: number;
  until: number;
}

export interface EventDef {
  /** True for a threat (lands if left alone), false for a chance (just fades). */
  threat: boolean;
  /** Points to stop it (threats) or 0. */
  cost: number;
  /** Game hours before it runs out. */
  hours: number;
  /** What the click does, shown on the marker. */
  action: string;
  /** What happens if a threat is left alone, shown on the marker. */
  lands?: string;
}

export const EVENTS: Record<EventKind, EventDef> = {
  case: { threat: false, cost: 0, hours: 5, action: 'Cash in the cluster' },
  crowd: { threat: false, cost: 0, hours: 4, action: 'Spreads 3× here for 3 h' },
  gp: { threat: true, cost: 2, hours: 6, action: 'Lose the notes', lands: 'Suspicion +12' },
  lab: { threat: true, cost: 4, hours: 6, action: 'Sabotage it', lands: 'Vaccine +6%' },
  testing: { threat: true, cost: 3, hours: 5, action: 'Rig the results', lands: 'Tracers sweep the area' },
};

/** Points for a cluster from an older save, which did not record its size. */
export const CASE_POINTS = 3;
/** Points for turning a crowd into a hotspot, on top of the spread. */
export const CROWD_POINTS = 2;
/**
 * Game minutes between cluster chances, at least, at normal speed. Fast forward stretches it
 * (x1.5 at 4x, x2.5 at 16x), so they stay an occasional event rather than a stream of clicks.
 */
export const CASE_GAP = 6 * 60;
/** A cluster needs this many cases at one place within the last CLUSTER_HOURS; it is worth 2 + that many points, up to CLUSTER_MAX. */
export const CLUSTER_MIN = 2;
export const CLUSTER_HOURS = 8;
export const CLUSTER_MAX = 8;
/** How many of each side can be on the map at once. */
export const MAX_CASES = 1;
export const MAX_THREATS = 2;
/** Chance each game hour that each threat turns up, when it can. */
export const THREAT_ODDS: Partial<Record<EventKind, number>> = { gp: 0.07, lab: 0.1, testing: 0.06, crowd: 0.05 };
/** How far a testing sweep reaches, in metres. */
export const SWEEP_RADIUS = 300;

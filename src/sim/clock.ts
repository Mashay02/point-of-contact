// Game time is counted in minutes from Day 1, Monday 00:00.

export const DAY = 1440;
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function dayNumber(t: number) { return Math.floor(t / DAY) + 1; }
export function weekday(t: number) { return Math.floor(t / DAY) % 7; }
export function dayName(t: number) { return DAY_NAMES[weekday(t)]; }

export function clockText(t: number) {
  const m = Math.floor(t) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** What part of the day it is, for the top bar. Weekdays have rush hours and school runs. */
export function periodLabel(t: number) {
  const m = Math.floor(t) % DAY;
  const wk = weekday(t) < 5;
  if (m < 5 * 60 || m >= 23 * 60) return 'Night';
  if (wk && m >= 8 * 60 + 25 && m < 9 * 60) return 'School run';
  if (wk && m >= 15 * 60 && m < 15 * 60 + 40) return 'School run';
  if (wk && m >= 7 * 60 && m < 9 * 60 + 30) return 'Rush hour';
  if (wk && m >= 17 * 60 && m < 19 * 60) return 'Rush hour';
  if (m < 9 * 60) return 'Early morning';
  if (m < 12 * 60) return 'Morning';
  if (m < 14 * 60) return 'Lunchtime';
  if (m < 17 * 60) return 'Afternoon';
  return 'Evening';
}

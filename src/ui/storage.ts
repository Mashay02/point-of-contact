import type { SaveData, Simulation } from '../sim/Simulation';
import { SAVE_VERSION } from '../sim/Simulation';
import { dayNumber } from '../sim/clock';
import { DIFFICULTIES, DIFFICULTY_ORDER, type DifficultyId } from '../sim/difficulty';
import { STARTER_SKILLS, prerequisites, unlockCost } from '../sim/skills';
import type { Score } from '../sim/score';
import { MAPS, mapDef } from '../data/maps';

/** A map can be played once the map before it has been won (or with the testing switch on). */
export function mapOpen(p: Profile, settings: Settings, id: string): boolean {
  const def = mapDef(id);
  return !def?.after || settings.unlockAllMaps || (p.mapsWon ?? []).includes(def.after);
}

// Saved game and settings, kept in the browser's local storage. (When the game is
// wrapped for Steam this moves to a file, behind the same functions.)

const SETTINGS_KEY = 'poc.settings.v1';
const PROFILE_KEY = 'poc.profile.v1';

/** What carries over between games: unlocked skills, unlock points, levels beaten, best scores. */
export interface Profile {
  unlockPoints: number;
  unlocked: string[];
  beaten: DifficultyId[];
  best: Partial<Record<DifficultyId, number>>;
  games: number;
  /** The first-game tutorial has been finished or skipped. */
  tutorialDone?: boolean;
  /** Maps won at least once (each opens the next). */
  mapsWon?: string[];
  /** Best result on each map: score, stars and the difficulty it was on. */
  mapBest?: Record<string, { score: number; stars: number; difficulty: DifficultyId }>;
  /** Challenges completed (see sim/challenges.ts). */
  challenges?: string[];
}

export function loadProfile(): Profile {
  const base: Profile = { unlockPoints: 0, unlocked: [...STARTER_SKILLS], beaten: [], best: {}, games: 0 };
  try {
    const p = { ...base, ...JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}') } as Profile;
    for (const s of STARTER_SKILLS) if (!p.unlocked.includes(s)) p.unlocked.push(s);
    return p;
  } catch { return base; }
}
export function saveProfile(p: Profile) { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); }

/** A difficulty is open once the one before it has been won. */
export function difficultyOpen(p: Profile, id: DifficultyId): boolean {
  const i = DIFFICULTY_ORDER.indexOf(id);
  return i === 0 || p.beaten.includes(DIFFICULTY_ORDER[i - 1]);
}

/** Why a skill cannot be unlocked yet, or null if it can. */
export function whyNotUnlock(p: Profile, id: string): string | null {
  if (p.unlocked.includes(id)) return 'Already unlocked';
  const pre = prerequisites(id);
  if (pre.length && !pre.some((s) => p.unlocked.includes(s.id))) return `Unlock ${pre.map((s) => s.name).join(' or ')} first`;
  const cost = unlockCost(id);
  if (p.unlockPoints < cost) return `Needs ${cost - p.unlockPoints} more unlock points`;
  return null;
}

export function unlockSkill(p: Profile, id: string): boolean {
  if (whyNotUnlock(p, id)) return false;
  p.unlockPoints -= unlockCost(id);
  p.unlocked.push(id);
  saveProfile(p);
  return true;
}

/** Record a finished game. Returns what it changed, for the end screen. */
export function recordGame(p: Profile, difficulty: DifficultyId, won: boolean, score: Score, mapId: string, met: { id: string; points: number }[] = []) {
  p.games++;
  // Challenges pay out once each.
  const fresh = met.filter((c) => !(p.challenges ?? []).includes(c.id));
  p.challenges = [...(p.challenges ?? []), ...fresh.map((c) => c.id)];
  p.unlockPoints += fresh.reduce((n, c) => n + c.points, 0);
  const mb = (p.mapBest ??= {});
  if (!mb[mapId] || score.total > mb[mapId].score) mb[mapId] = { score: score.total, stars: Math.max(score.stars, mb[mapId]?.stars ?? 0), difficulty };
  else if (score.stars > mb[mapId].stars) mb[mapId].stars = score.stars;
  let mapOpened: string | null = null;
  if (won && !(p.mapsWon ?? []).includes(mapId)) {
    p.mapsWon = [...(p.mapsWon ?? []), mapId];
    mapOpened = MAPS.filter((m) => m.after === mapId).map((m) => m.name).join(' and ') || null;
  }
  p.unlockPoints += score.unlockPoints;
  const newBest = score.total > (p.best[difficulty] ?? 0);
  if (newBest) p.best[difficulty] = score.total;
  let opened: DifficultyId | null = null;
  if (won && !p.beaten.includes(difficulty)) {
    p.beaten.push(difficulty);
    const next = DIFFICULTY_ORDER[DIFFICULTY_ORDER.indexOf(difficulty) + 1];
    if (next) opened = next;
  }
  saveProfile(p);
  return { newBest, opened: opened ? DIFFICULTIES[opened].name : null, mapOpened, challenges: fresh.map((c) => c.id) };
}

export interface Settings {
  /** Show the controls hint at the bottom of the map. */
  hints: boolean;
  /** Speed the clock runs at once patient zero is picked: 1 = normal, 2 = fast. */
  startSpeed: 1 | 2;
  /** Save automatically at the start of every game day. */
  autosave: boolean;
  /** Sound effects volume, 0 to 1. */
  volume: number;
  /** Testing: every map playable without winning the one before. */
  unlockAllMaps: boolean;
}

const DEFAULTS: Settings = { hints: true, startSpeed: 1, autosave: true, volume: 0.7, unlockAllMaps: false };

export function loadSettings(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') }; } catch { return { ...DEFAULTS }; }
}
export function saveSettings(s: Settings) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); }

// A saved game is a few megabytes of number arrays on a big map, more than the browser's
// simple storage holds, so the game itself goes in IndexedDB (which stores the arrays as they
// are). A small summary stays in simple storage so the menu can show "Continue: Grey Flu,
// Day 3..." straight away.
const META_KEY = 'poc.save.meta.v1';
const DB_NAME = 'point-of-contact';
const STORE = 'saves';

/** Enough about a save for the Continue button. */
export interface SaveMeta { v: number; diseaseName: string; difficulty: DifficultyId; time: number; infectedCount: number; patientZero: number; pack: string; packName: string }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// One connection for the life of the page: with it already open, a save asked for as the window
// closes is handed to the browser at once instead of waiting for the database to open first.
let dbOpen: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbOpen) {
    dbOpen = openDb();
    dbOpen.then((d) => { d.onclose = d.onversionchange = () => { d.close(); dbOpen = null; }; }, () => { dbOpen = null; });
  }
  return dbOpen;
}

async function dbDo<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    // A full disk aborts the transaction without an error event on it, so listen for both.
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('The browser would not store the save'));
    if (mode === 'readwrite') tx.commit?.();
  });
}

/** Goes up each time the save is deleted, so a save still being written cannot bring its summary back. */
let deletions = 0;

/** Save the game. Resolves to an error message if it could not be saved, or null. */
export async function saveGame(sim: Simulation): Promise<string | null> {
  // A finished game has been scored already: continuing it would score it again.
  if (sim.outcome) return 'This game is over, so there is nothing to save';
  const deletionsBefore = deletions;
  try {
    const data = sim.toSave();
    await dbDo('readwrite', (st) => st.put(data, 'current'));
    if (deletions !== deletionsBefore) return null; // deleted while it was being written (the game ended)
    const meta: SaveMeta = {
      v: data.v, diseaseName: data.diseaseName, difficulty: data.difficulty, time: data.time,
      infectedCount: data.infectedCount, patientZero: data.patientZero, pack: data.pack, packName: sim.pack.name,
    };
    localStorage.setItem(META_KEY, JSON.stringify(meta));
    return null;
  } catch (e) { return e instanceof Error ? e.message : 'Could not save'; }
}

/** The saved game's summary, if there is one (instant, for the menus). */
export function loadSaveMeta(): SaveMeta | null {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) ?? 'null') as SaveMeta | null;
    return m && m.v === SAVE_VERSION ? m : null;
  } catch { return null; }
}

export async function loadSave(): Promise<SaveData | null> {
  try {
    const d = await dbDo<SaveData | undefined>('readonly', (st) => st.get('current'));
    return d && d.v === SAVE_VERSION ? d : null;
  } catch { return null; }
}

/** Open the save database ahead of time, so the first save does not wait for it. */
export function warmSaves() { void db().catch(() => {}); }

export function deleteSave() {
  deletions++;
  localStorage.removeItem(META_KEY);
  localStorage.removeItem('poc.save.v1'); // the old simple-storage save, from before maps got big
  void dbDo('readwrite', (st) => st.delete('current')).catch(() => {});
}

/** One line describing a save, for the Continue button. */
export function describeSave(d: SaveMeta): string {
  const started = d.patientZero >= 0;
  return `${d.diseaseName} · ${d.packName} · ${DIFFICULTIES[d.difficulty]?.name ?? 'Casual'} · Day ${dayNumber(d.time)} · ${started ? `${d.infectedCount.toLocaleString()} infected` : 'no patient zero yet'}`;
}

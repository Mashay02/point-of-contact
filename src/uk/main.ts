import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/space-grotesk/700.css';
import './uk.css';
import { UkModel, type UkData } from './model';
import { TileCache, tileAt, tileKm, type TileShapes } from './tiles';
import { Street3D, STREET_3D, type PeopleSource, type PickedPerson } from './street3d';
import { LocalGame, RemoteGame, type Game } from './game';
import { CARDS, EVENT_INFO, GAME_DAYS, SIDE_NAMES, STREET, type Side, type StreetAct } from './versus-model';
import { AIRPORTS, kmOf, routes } from './airports';
import { reachable, UK_SKILLS } from './uk-skills';
import { SKILLS } from '../sim/skills';
import { SkillTree } from '../ui/SkillTree';
import { addTreeStyles } from './treeStyle';
import { FIRST_NAMES, LAST_NAMES, OLDER_FIRST_NAMES } from '../sim/names';

// The whole-UK prototype: every council area as a point on the map, joined by the commuting
// links in the 2011 Census. Pick where it starts; the red runs along the real commutes.
// Drag to move, scroll to zoom, Space pauses, 1 2 3 set the speed. On versus.html the same map
// is a head-to-head game against another player, run by the game server (versus-server.ts).
/** Pixels per km where the street map starts to show, and where it is fully in. */
const STREETS_FROM = 10, STREETS_IN = 25;
const C = { park: '#1d3a2e', water: '#134a57', road: ['#55657f', '#465670', '#3a495f', '#2f3c50', '#283446'], rail: '#3d4a5e', building: '#3a4a66', buildingEdge: '#4d6082', bg: '#131b27', ireland: '#182030', land: '#1f2939', edge: '#2f3a4f', border: 'rgba(255,255,255,0.05)', link: 'rgba(170,190,220,0.07)', red: '#ff4d3d', dot: '#d3ddec', label: '#9aa6b8' };

const canvas = document.getElementById('uk') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const $ = (id: string) => document.getElementById(id)!;

const data: UkData = await (await fetch(`${import.meta.env.BASE_URL}uk/uk.json`)).json();
const versus = !!document.getElementById('vs-players');
const game: Game = versus ? new RemoteGame(data) : new LocalGame(new UkModel(data));
const remote = game instanceof RemoteGame ? game : null;
const areas = data.areas;
/** Each strain's colour: Ryan's red, and teal for the rival. */
const SIDE_RGB = ['255, 77, 61', '53, 208, 192'], SIDE_HEX = ['#ff4d3d', '#35d0c0'];
const SIDES = (versus ? [0, 1] : [0]) as Side[];
/** The strain with the most cases in an area now (or the only one there), or -1. */
function holder(i: number): Side | -1 {
  let best: Side | -1 = -1, n = 0;
  for (const k of SIDES) { const a = game.active(k, i); if (a > n) { n = a; best = k; } }
  if (best === -1) for (const k of SIDES) if (game.reachedAt(k, i) >= 0) return k;
  return best;
}

/** The cities named on the map when zoomed out: their council area's name, and the label. */
const CITIES = new Map<number, string>();
for (const [area, label] of [
  ['Westminster & City of London', 'London'], ['Birmingham', 'Birmingham'], ['Manchester', 'Manchester'], ['Leeds', 'Leeds'],
  ['Liverpool', 'Liverpool'], ['Newcastle upon Tyne', 'Newcastle'], ['Bristol', 'Bristol'], ['Sheffield', 'Sheffield'],
  ['Nottingham', 'Nottingham'], ['Glasgow City', 'Glasgow'], ['City of Edinburgh', 'Edinburgh'], ['Aberdeen City', 'Aberdeen'],
  ['Cardiff', 'Cardiff'], ['Belfast', 'Belfast'], ['Plymouth', 'Plymouth'], ['Southampton', 'Southampton'], ['Norwich', 'Norwich'],
  ['Highland', 'Highlands'], ['Kingston upon Hull', 'Hull'], ['Swansea', 'Swansea'], ['Derry', 'Derry'],
] as const) {
  const i = data.areas.findIndex((a) => a.name === area);
  if (i >= 0) CITIES.set(i, label);
}

// Shapes as paths in kilometres, drawn through the view transform.
const toPath = (pts: number[]) => { const p = new Path2D(); for (let i = 0; i < pts.length; i += 2) (i ? p.lineTo : p.moveTo).call(p, pts[i], pts[i + 1]); p.closePath(); return p; };
const landUk = new Path2D(), landIe = new Path2D();
for (const l of data.land) (l.uk ? landUk : landIe).addPath(toPath(l.pts));
const outlines = data.outlines.map((rings) => { const p = new Path2D(); for (const r of rings) p.addPath(toPath(r)); return rings.length ? p : null; });
const bordersAll = new Path2D();
for (const p of outlines) if (p) bordersAll.addPath(p);
/** Each area's bounding box (km), so a point is only tested against outlines it could be in. */
const boxes = data.outlines.map((rings) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of rings) for (let i = 0; i < r.length; i += 2) { b[0] = Math.min(b[0], r[i]); b[1] = Math.min(b[1], r[i + 1]); b[2] = Math.max(b[2], r[i]); b[3] = Math.max(b[3], r[i + 1]); }
  return b;
});
function inOutline(kx: number, ky: number): number {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < outlines.length; i++) {
    const p = outlines[i], b = boxes[i];
    if (p && kx >= b[0] && kx <= b[2] && ky >= b[1] && ky <= b[3] && ctx.isPointInPath(p, kx, ky)) return i;
  }
  return -1;
}

// ---- the view: centre (km) and pixels per km
let w = 0, h = 0, dpr = 1;
const view = { cx: -30, cy: -60, s: 1 };
function fit() {
  dpr = Math.min(window.devicePixelRatio, 2);
  w = window.innerWidth; h = window.innerHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
}
function home() { view.cx = -70; view.cy = -80; view.s = Math.min(w / 760, h / 1120); }
const sx = (x: number) => w / 2 + (x - view.cx) * view.s;
const sy = (y: number) => h / 2 - (y - view.cy) * view.s;
const wx = (px: number) => view.cx + (px - w / 2) / view.s;
const wy = (py: number) => view.cy - (py - h / 2) / view.s;
const worldTransform = () => ctx.setTransform(view.s * dpr, 0, 0, -view.s * dpr, (w / 2 - view.cx * view.s) * dpr, (h / 2 + view.cy * view.s) * dpr);
fit(); home();
window.addEventListener('resize', () => { fit(); });

// ---- input: drag to pan, scroll to zoom at the cursor, click to pick; in the 3D city,
// right-drag turns and tilts the view
let drag: { x: number; y: number; moved: number; turn: boolean } | null = null;
let hover = -1;
const in3d = () => view.s >= STREET_3D;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0, turn: e.button === 2 }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (in3d() && street) {
      if (drag.turn) { street.yaw += dx * 0.005; street.tilt = Math.min(0.6, Math.max(-0.9, street.tilt + dy * 0.004)); }
      else {
        // Move the ground under the pointer, turned with the view and stretched by the tilt.
        const yaw = street.yaw, k = 1 / Math.max(0.35, Math.cos(street.pitch(view.s)));
        view.cx -= (dx * Math.cos(yaw) - dy * k * Math.sin(yaw)) / view.s;
        view.cy -= (dx * Math.sin(yaw) - dy * k * Math.cos(yaw)) / view.s;
      }
    } else { view.cx -= dx / view.s; view.cy += dy / view.s; }
    drag.x = e.clientX; drag.y = e.clientY;
  }
  hover = pick(e.clientX, e.clientY);
  tip(e.clientX, e.clientY);
});
canvas.addEventListener('pointerup', (e) => {
  const click = drag && drag.moved < 6;
  drag = null;
  if (!click) return;
  closeCards();
  if (in3d() && street) {
    const p = street.personAt(e.clientX, e.clientY, w, h);
    if (p) { openPerson(p, e.clientX, e.clientY); return; }
  }
  const i = pick(e.clientX, e.clientY);
  if (i < 0) return;
  if (game.me !== -1 && !mineStarted()) { if (!in3d()) flyTo(i); return; }
  if (remote && aiming >= 0) { remote.play(aiming, i); aiming = -1; lastHand = ''; }
});
const mineStarted = () => (remote ? !!(remote.me !== -1 && remote.state?.strains[remote.me].placed) : game.started);

/** Glide the view down onto an area, to street level, so a person can be picked there. */
let flight: { from: typeof view; to: typeof view; t: number } | null = null;
function flyTo(i: number) {
  flight = { from: { ...view }, to: { cx: areas[i].x, cy: areas[i].y, s: 320 }, t: 0 };
}
function flyStep(dt: number) {
  if (!flight) return;
  flight.t = Math.min(1, flight.t + dt / 1.4);
  const e = flight.t < 0.5 ? 2 * flight.t * flight.t : 1 - (-2 * flight.t + 2) ** 2 / 2;
  view.cx = flight.from.cx + (flight.to.cx - flight.from.cx) * e;
  view.cy = flight.from.cy + (flight.to.cy - flight.from.cy) * e;
  view.s = Math.exp(Math.log(flight.from.s) + (Math.log(flight.to.s) - Math.log(flight.from.s)) * e);
  if (flight.t >= 1) flight = null;
}
canvas.addEventListener('pointerdown', () => { flight = null; });
canvas.addEventListener('pointerleave', () => { hover = -1; $('uk-tip').hidden = true; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const x = wx(e.clientX), y = wy(e.clientY);
  const was3d = in3d();
  flight = null;
  view.s = Math.min(4000, Math.max(0.3, view.s * Math.exp(-e.deltaY * 0.0015)));
  // On the flat map, zoom towards the pointer; in the tilted city, towards the middle.
  if (!was3d) { view.cx = x - (e.clientX - w / 2) / view.s; view.cy = y + (e.clientY - h / 2) / view.s; }
}, { passive: false });

/** The area under the pointer: inside its outline, or the nearest point within reach. */
function pick(px: number, py: number): number {
  if (in3d()) { const g = street?.groundAt(px, py, w, h); return g ? areaAt(g[0], g[1]) : -1; }
  const inside = inOutline(wx(px), wy(py));
  if (inside >= 0) return inside;
  let best = -1, bd = 28 * 28;
  areas.forEach((a, i) => { const d = (sx(a.x) - px) ** 2 + (sy(a.y) - py) ** 2; if (d < bd) { bd = d; best = i; } });
  return best;
}

/** The council area at a point in map kilometres: inside its outline, else the nearest. */
const areaCache = new Map<number, number>();
function areaAt(kx: number, ky: number): number {
  // Remembered on a 250 m grid: the 3D view asks for the point under the pointer every move.
  const key = Math.round(kx * 4) * 100000 + Math.round(ky * 4);
  const hit = areaCache.get(key);
  if (hit !== undefined) return hit;
  let best = inOutline(kx, ky);
  if (best < 0) {
    let bd = Infinity;
    areas.forEach((a, i) => { const d = (a.x - kx) ** 2 + (a.y - ky) ** 2; if (d < bd) { bd = d; best = i; } });
  }
  if (areaCache.size > 50000) areaCache.clear();
  areaCache.set(key, best);
  return best;
}

const num = (n: number) => Math.round(n).toLocaleString();
function tip(px: number, py: number) {
  const el = $('uk-tip');
  if (hover < 0) { el.hidden = true; return; }
  const a = areas[hover];
  const lines = SIDES.map((k) => {
    const at = game.reachedAt(k, hover), from = game.reachedFrom(k, hover);
    if (at < 0) return '';
    const who = versus ? `${SIDE_NAMES[k]}: ` : '';
    return `<span style="color:${SIDE_HEX[k]}">${who}${num(game.active(k, hover) + game.had(k, hover))} caught it · ${num(game.active(k, hover))} have it now</span><span>First case on day ${Math.floor(at) + 1}${from >= 0 ? `, from ${esc(areas[from].name)}` : ''}</span>`;
  }).join('');
  const mine = game.me !== -1 && !mineStarted();
  const locked = remote?.locked.has(hover) ? '<span>Locked down</span>' : '';
  const rival = remote && aiming >= 0 && remote.me !== -1 && game.active((1 - remote.me) as Side, hover) >= 1 ? '<span>Click to play your card here</span>' : '';
  const city = remote?.state?.cities.find((c) => c.area === hover);
  const cityLine = city ? `<span>${city.capital ? 'Capital' : 'City'}: ${city.holder === -1 ? 'nobody holds it yet' : `held by ${SIDE_NAMES[city.holder]}`}</span>` : '';
  el.innerHTML = `<b>${esc(a.name)}</b><span>${num(a.pop)} people</span>${lines || (mine ? '<span>Click to zoom in and pick someone</span>' : '<span>No cases yet</span>')}${cityLine}${locked}${rival}`;
  el.hidden = false;
  el.style.transform = `translate(${Math.min(px + 16, w - 250)}px, ${Math.min(py + 16, h - 110)}px)`;
}

// ---- people on the street: who they are, and starting your strain with one of them
/** The same person always gets the same name: it comes from where their dot was made. */
function personOf(p: PickedPerson) {
  let h = 2166136261;
  for (const c of `${p.key}#${p.i}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const age = 16 + Math.floor(r() * 70);
  const first = (age > 60 && r() < 0.6 ? OLDER_FIRST_NAMES : FIRST_NAMES)[Math.floor(r() * (age > 60 ? OLDER_FIRST_NAMES.length : FIRST_NAMES.length))] ?? FIRST_NAMES[0];
  const last = LAST_NAMES[Math.floor(r() * LAST_NAMES.length)];
  const jobs = age < 19 ? ['Sixth-former', 'Apprentice', 'Shop assistant'] : age > 66 ? ['Retired', 'Retired', 'Volunteer'] : JOBS;
  return { name: `${first} ${last}`, age, job: jobs[Math.floor(r() * jobs.length)] };
}
const JOBS = ['Nurse', 'Bus driver', 'Teacher', 'Barista', 'Electrician', 'Office worker', 'Delivery driver', 'Chef', 'Student', 'Care worker', 'Builder', 'Shop manager', 'Accountant', 'Cleaner', 'Hairdresser', 'Software developer', 'Warehouse worker', 'Pharmacist', 'Taxi driver', 'Solicitor'];
const STATE_WORDS = (k: number) => k === -1 ? 'Healthy' : k === 2 ? 'Has had it' : versus ? `Has ${SIDE_NAMES[k]}` : 'Has it';

let personOpen: PickedPerson | null = null;
function placeCard(el: HTMLElement, px: number, py: number) {
  el.hidden = false;
  el.style.transform = `translate(${Math.min(px + 18, w - el.offsetWidth - 12)}px, ${Math.min(Math.max(py - 30, 90), h - el.offsetHeight - 12)}px)`;
}
function openPerson(p: PickedPerson, px: number, py: number) {
  if (!street) return;
  street.selected = p;
  personOpen = p;
  const who = personOf(p), el = $('uk-person');
  const canStart = game.me !== -1 && !mineStarted();
  const st = street.stateOf(p) ?? -1;
  // Once you are both under way: start a cluster with a healthy person, or report a rival carrier.
  let acts = '';
  if (remote && remote.me !== -1 && remote.started && remote.state) {
    const me = remote.me, x = remote.state.strains[me], wait = (x.street[p.area] ?? 0) - remote.hours;
    const act: StreetAct | null = st === 1 - me ? 'report' : st === -1 ? 'pub' : null;
    if (act) {
      const a = STREET[act];
      const why = wait > 0 ? 'You acted here today already' : x.points < a.cost ? `Needs ${a.cost} points` : act === 'pub' && game.active(me, p.area) < 1 ? 'Your strain is not in this area yet' : '';
      acts = `<button class="pc-go" data-act="${act}" ${why ? 'disabled' : ''}>${a.name} · ${a.cost} pts</button><span class="pc-why">${why || a.desc}</span>`;
    }
  }
  el.innerHTML = `<b>${esc(who.name)}</b><span>${who.age} · ${esc(who.job)}</span><span>${esc(areas[p.area].name)}</span>
    <span class="pc-state" style="${st === 0 || st === 1 ? `color:${SIDE_HEX[st]}` : ''}">${STATE_WORDS(st)}</span>
    ${canStart ? `<button class="pc-go" data-go>Make ${esc(who.name.split(' ')[0])} patient zero</button>` : acts}`;
  placeCard(el, px, py);
}
$('uk-person').addEventListener('click', (e) => {
  if (!personOpen || !street) return;
  const t = e.target as HTMLElement, p = personOpen;
  const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
  if (act && remote) { remote.street(act, p.area); closeCards(); return; }
  if (!t.closest('[data-go]')) return;
  const who = personOf(p), at = street.whereIs(p);
  if (remote) { if (remote.me === -1) return; remote.place(p.area, { name: who.name, x: at?.[0] ?? areas[p.area].x, y: at?.[1] ?? areas[p.area].y }); street.force(p, remote.me); }
  else { game.click(p.area); street.force(p, 0); }
  closeCards();
});
function closeCards() {
  $('uk-person').hidden = true; personOpen = null; if (street) street.selected = null;
}
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeCards(); aiming = -1; } });

// ---- sabotage cards: a hand of up to three, drawn over time
/** The card waiting for a target (its slot in the hand), or -1. */
let aiming = -1;
let lastHand = '';
function cardsHud() {
  const box = document.getElementById('vs-cards');
  if (!box || !remote) return;
  const x = remote.me === -1 ? null : remote.state?.strains[remote.me];
  box.hidden = !x || !remote.started || remote.state?.winner !== null;
  if (!x) return;
  const key = JSON.stringify([x.hand, x.shield, aiming, Math.floor((x.until.nextCard - remote.hours) / 24)]);
  if (key === lastHand) return;
  lastHand = key;
  // Rebuilt only when the hand changes, so a click is never lost.
  const next = Math.max(0, Math.ceil((x.until.nextCard - remote.hours) / 24));
  box.innerHTML = x.hand.map((id, slot) => {
    const c = CARDS.find((k) => k.id === id)!;
    return `<button class="vs-card${aiming === slot ? ' aim' : ''}" data-slot="${slot}"><b>${esc(c.name)}</b><span>${esc(c.desc)}</span>${c.target ? '<small>Pick one of their areas</small>' : ''}</button>`;
  }).join('') + `<p class="vs-hand">${x.shield ? 'Cover-up ready · ' : ''}${x.hand.length < 3 ? `New card in ${next} day${next === 1 ? '' : 's'}` : 'Hand full'}</p>`;
}
document.getElementById('vs-cards')?.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-slot]');
  if (!b || !remote || remote.me === -1 || !remote.state) return;
  const slot = Number(b.dataset.slot), id = remote.state.strains[remote.me].hand[slot];
  const c = CARDS.find((k) => k.id === id);
  if (!c) return;
  if (c.target) { aiming = aiming === slot ? -1 : slot; lastHand = ''; return; }
  remote.play(slot);
  aiming = -1;
});

// ---- events on the map: whoever clicks first gets it
const eventEls = new Map<number, HTMLElement>();
function eventsHud() {
  const box = document.getElementById('vs-events');
  if (!box || !remote?.state) return;
  const now = remote.hours, seen = new Set<number>();
  for (const e of remote.state.events) {
    const live = e.by === -1 && e.until > now;
    const justTaken = e.by !== -1 && eventEls.has(e.id) && !eventEls.get(e.id)!.dataset.gone;
    if (!live && !justTaken) continue;
    seen.add(e.id);
    let el = eventEls.get(e.id);
    if (!el) {
      el = document.createElement('button');
      el.className = 'vs-ev';
      el.dataset.ev = String(e.id);
      const info = EVENT_INFO[e.kind];
      const where = e.kind === 'flight' ? `${AIRPORTS[ROUTES[e.route].a].name} to ${AIRPORTS[ROUTES[e.route].b].name}` : areas[e.area].name;
      el.innerHTML = `<b>${esc(info.name)}</b><span>${esc(where)}</span><small>${esc(info.desc)}</small><i></i>`;
      box.appendChild(el);
      eventEls.set(e.id, el);
    }
    if (!live) {
      if (!el.classList.contains('taken')) { const gone = el; el.classList.add('taken'); setTimeout(() => { gone.dataset.gone = '1'; }, 1600); el.style.setProperty('--side', SIDE_HEX[e.by as Side]); el.querySelector('small')!.textContent = e.by === remote.me ? 'Yours' : `${SIDE_NAMES[e.by as Side]} got it`; }
    } else el.querySelector('i')!.style.width = `${Math.max(0, ((e.until - now) / 48) * 100)}%`;
    // Where it is on screen (kept inside the edges when it is off them).
    const a = areas[e.area];
    let px: number, py: number;
    if (in3d() && street) { const p = street.screenOf(a.x, a.y, w, h); px = p ? p[0] : w / 2; py = p ? p[1] : h / 2; }
    else { px = sx(a.x); py = sy(a.y); }
    px = Math.min(w - 120, Math.max(120, px)); py = Math.min(h - 200, Math.max(130, py));
    el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
  }
  for (const [id, el] of eventEls) if (!seen.has(id)) { el.remove(); eventEls.delete(id); }
}
document.getElementById('vs-events')?.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ev]');
  if (b && remote && !b.classList.contains('taken')) remote.claim(Number(b.dataset.ev));
});

// ---- speed (head to head, either player can change it, for both)
const speedBox = $('uk-speed');
['Pause', '1×', '2×'].forEach((label, i) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.addEventListener('click', () => game.setSpeed(i));
  speedBox.appendChild(b);
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); game.setSpeed(game.speed ? 0 : 1); }
  if (e.key === '1' || e.key === '2') game.setSpeed(Number(e.key));
});

// ---- the news feed: first cases in the biggest places, and every place early on
let fed = 0;
function feed() {
  const list = $('uk-feed');
  const all = game.firstCases;
  if (all.length < fed) { fed = 0; list.innerHTML = ''; } // a new game
  for (; fed < all.length; fed++) {
    const r = all[fed], a = areas[r.area];
    if (fed > 12 && a.pop < 250000 && r.from >= 0) continue;
    const li = document.createElement('li');
    const who = versus ? `<b style="color:${SIDE_HEX[r.side]}">${SIDE_NAMES[r.side]}</b> ` : '';
    const zero = r.from < 0 && remote ? remote.state?.strains[r.side].zero : null;
    li.innerHTML = r.from < 0
      ? `<span class="d">Day ${Math.floor(r.day) + 1}</span>${who}Patient zero${zero ? ` ${esc(zero.name)}` : ''}, ${esc(a.name)}`
      : r.via === 'air' ? `<span class="d">Day ${Math.floor(r.day) + 1}</span>${who}${esc(a.name)}, flown in from ${esc(areas[r.from].name)}`
      : r.via === 'animals' ? `<span class="d">Day ${Math.floor(r.day) + 1}</span>${who}${esc(a.name)}, carried by animals from ${esc(areas[r.from].name)}`
      : `<span class="d">Day ${Math.floor(r.day) + 1}</span>${who}${esc(a.name)}, from ${esc(areas[r.from].name)} <span class="c">${num(r.commuters)} commute between them</span>`;
    list.prepend(li);
    while (list.children.length > 5) list.lastElementChild!.remove();
  }
  // Moves the players made against each other.
  const moves = remote?.state?.moves ?? [];
  if (moves.length < movesFed) movesFed = 0;
  for (; movesFed < moves.length; movesFed++) {
    const m = moves[movesFed], li = document.createElement('li');
    const them = SIDE_NAMES[1 - m.side], where = m.area >= 0 ? esc(areas[m.area].name) : '';
    const said: Record<string, string> = {
      tipoff: `tipped off the authorities: ${where} locks down`, muscle: `muscled in on ${them} in ${where}`, ground: `grounded ${them}'s flights`,
      travelban: `got a travel ban on ${them}`, rumour: `ran a scare story about ${them}`, leak: `leaked a sample of ${them} to the labs`,
      strike: 'called a lab strike: vaccine research against them stops', coverup: 'has a cover-up ready',
      'event:festival': `took the festival in ${where}`, 'event:hotspot': `took the mutation hotspot in ${where}`, 'event:flight': `got a carrier on the flight to ${where}`, 'event:lab': `broke into the vaccine lab in ${where}`,
      'street:pub': `took someone to the pub in ${where}`, 'street:report': `reported one of ${them}'s carriers in ${where}`,
    };
    const name = CARDS.find((c) => c.id === m.id)?.name ?? m.id;
    const what = m.blocked ? `played ${name}, but ${them}'s cover-up stopped it` : said[m.id] ?? m.id;
    li.className = 'move';
    li.innerHTML = `<span class="d">Day ${Math.floor(m.day) + 1}</span><b style="color:${SIDE_HEX[m.side]}">${SIDE_NAMES[m.side]}</b> ${what}`;
    list.prepend(li);
    while (list.children.length > 5) list.lastElementChild!.remove();
  }
}
let movesFed = 0;

// ---- drawing
function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
  if (in3d()) return; // the 3D city covers it
  worldTransform();
  ctx.fillStyle = C.ireland; ctx.fill(landIe);
  ctx.fillStyle = C.land; ctx.fill(landUk);
  const streets = Math.min(1, Math.max(0, (view.s - STREETS_FROM) / (STREETS_IN - STREETS_FROM)));
  if (streets > 0) drawStreets(streets);
  // Areas fill with each strain's colour as people catch it (fainter over the street map, so
  // the streets show through). Head to head, the strain holding an area is drawn on top.
  for (let i = 0; i < outlines.length; i++) {
    const p = outlines[i];
    if (!p) continue;
    const top = holder(i);
    for (const k of SIDES.slice().sort((a) => (a === top ? 1 : -1))) {
      if (game.reachedAt(k, i) < 0) continue;
      const share = (game.active(k, i) + game.had(k, i)) / areas[i].pop;
      ctx.fillStyle = `rgba(${SIDE_RGB[k]}, ${((0.06 + 0.5 * Math.min(1, share * 1.6)) * (1 - 0.55 * streets) * (k === top ? 1 : 0.6)).toFixed(3)})`;
      ctx.fill(p);
    }
  }
  ctx.lineWidth = 1 / view.s;
  ctx.strokeStyle = C.border; ctx.stroke(bordersAll);
  ctx.strokeStyle = C.edge; ctx.stroke(landUk);
  // Locked-down areas: a dashed edge (the tip says so too).
  if (remote?.locked.size) {
    ctx.setLineDash([5 / view.s, 4 / view.s]);
    ctx.lineWidth = 1.3 / view.s;
    ctx.strokeStyle = 'rgba(238, 242, 247, 0.5)';
    for (const i of remote.locked) { const p = outlines[i]; if (p) ctx.stroke(p); }
    ctx.setLineDash([]);
  }

  // Zoomed right in, the links and places fade out and the streets take over.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const far = Math.min(1, Math.max(0, 1 - (view.s - 40) / 120));
  if (far <= 0) return;
  ctx.globalAlpha = far;
  // Links: faint for the big commutes; red, and brightest when new, for the ones it travelled.
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.link; ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [i, j, c] of data.links) if (c >= 3000) { ctx.moveTo(sx(areas[i].x), sy(areas[i].y)); ctx.lineTo(sx(areas[j].x), sy(areas[j].y)); }
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  for (const side of SIDES) data.links.forEach(([i, j], k) => {
    const t = game.linkCarried(side, k);
    if (t < 0) return;
    const fresh = Math.exp(-(game.hours - t) / 48);
    ctx.strokeStyle = `rgba(${SIDE_RGB[side]}, ${(0.35 + 0.65 * fresh).toFixed(3)})`;
    ctx.lineWidth = 1.2 + 2 * fresh;
    ctx.beginPath(); ctx.moveTo(sx(areas[i].x), sy(areas[i].y)); ctx.lineTo(sx(areas[j].x), sy(areas[j].y)); ctx.stroke();
  });
  ctx.globalCompositeOperation = 'source-over';

  // Places: pale until reached, then red, with a bright core for how many are ill now.
  const zoom = Math.min(2.5, Math.max(0.7, Math.sqrt(view.s / 0.9)));
  areas.forEach((a, i) => {
    const x = sx(a.x), y = sy(a.y);
    if (x < -20 || y < -20 || x > w + 20 || y > h + 20) return;
    const r = (1.3 + Math.sqrt(a.pop) / 330) * zoom;
    const top = holder(i), hit = top !== -1;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = hit ? SIDE_HEX[top] : C.dot;
    ctx.globalAlpha = (hit ? 1 : 0.45) * far;
    ctx.fill();
    ctx.globalAlpha = far;
    if (hit) {
      const ill = Math.min(1, (game.active(top as Side, i) / a.pop) * 12);
      if (ill > 0.02) { ctx.beginPath(); ctx.arc(x, y, r * 0.55 * ill + 0.6, 0, Math.PI * 2); ctx.fillStyle = '#ffd2c8'; ctx.fill(); }
    }
    if (i === hover) { ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
  });

  // Cities worth holding: a square round them in the holder's colour (two for a capital).
  if (remote?.state) for (const c of remote.state.cities) {
    const a = areas[c.area], x = sx(a.x), y = sy(a.y), r = (6 + Math.sqrt(a.pop) / 220) * zoom;
    ctx.globalAlpha = far;
    ctx.strokeStyle = c.holder === -1 ? 'rgba(238, 242, 247, 0.55)' : SIDE_HEX[c.holder];
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x - r, y - r, r * 2, r * 2);
    if (c.capital) ctx.strokeRect(x - r - 3.5, y - r - 3.5, r * 2 + 7, r * 2 + 7);
  }
  ctx.globalAlpha = far;

  // City names zoomed out; every area's name once zoomed in far enough to fit them.
  const zoomedIn = view.s > 4;
  ctx.font = '500 12px Inter, system-ui, sans-serif';
  ctx.fillStyle = C.label;
  ctx.textBaseline = 'middle';
  // Biggest first; a name that would overlap one already drawn is left off.
  const taken: [number, number, number, number][] = [];
  for (const i of BY_SIZE) {
    const a = areas[i];
    const label = zoomedIn ? a.name : CITIES.get(i);
    if (!label) continue;
    const x = sx(a.x) + 6 + (Math.sqrt(a.pop) / 330) * zoom, y = sy(a.y);
    if (x < 0 || y < 0 || x > w || y > h) continue;
    const box: [number, number, number, number] = [x - 2, y - 8, x + ctx.measureText(label).width + 2, y + 8];
    if (taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
    taken.push(box);
    ctx.fillText(label, x, y);
  }
  ctx.globalAlpha = 1;
}
const BY_SIZE = areas.map((_, i) => i).sort((a, b) => areas[b].pop - areas[a].pop);

// ---- the street map, from OpenStreetMap tiles, only when zoomed in
const tiles = new TileCache();
function drawStreets(alpha: number) {
  // A tile zoom that makes each tile about 512 pixels across.
  const z = Math.min(14, Math.max(8, Math.round(Math.log2((tileKm(0) * view.s) / 512))));
  const [x0, y0] = tileAt(wx(0), wy(0), z), [x1, y1] = tileAt(wx(w), wy(h), z);
  const shown: TileShapes[] = [], wanted = new Set<string>(), seen = new Set<TileShapes>();
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    wanted.add(`${z}/${x}/${y}`);
    let t = tiles.get(z, x, y);
    // While it loads, a coarser tile already loaded stands in.
    for (let up = 1; !t && up <= 4 && z - up >= 8; up++) t = tiles.peek(z - up, x >> up, y >> up);
    if (t && !seen.has(t)) { seen.add(t); shown.push(t); }
  }
  tiles.keepOnly(wanted);
  if (!shown.length) return;
  worldTransform();
  ctx.globalAlpha = alpha;
  const px = 1 / view.s;
  ctx.fillStyle = C.park; for (const t of shown) ctx.fill(t.parks);
  ctx.fillStyle = C.water; for (const t of shown) ctx.fill(t.water);
  ctx.strokeStyle = C.water; ctx.lineWidth = 2 * px; for (const t of shown) ctx.stroke(t.waterways);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const widths = [2.6, 2, 1.5, 1.1, 0.7];
  for (let k = 4; k >= 0; k--) {
    if ((k === 4 && view.s < 300) || (k === 3 && view.s < 60)) continue;
    ctx.strokeStyle = C.road[k]; ctx.lineWidth = widths[k] * px * Math.min(3, Math.max(1, view.s / 400));
    for (const t of shown) ctx.stroke(t.roads[k]);
  }
  ctx.strokeStyle = C.rail; ctx.lineWidth = 1 * px; ctx.setLineDash([4 * px, 3 * px]);
  for (const t of shown) ctx.stroke(t.rail);
  ctx.setLineDash([]);
  if (view.s >= 150) {
    ctx.fillStyle = C.building; for (const t of shown) ctx.fill(t.buildings);
    if (view.s >= 900) { ctx.strokeStyle = C.buildingEdge; ctx.lineWidth = 0.8 * px; for (const t of shown) ctx.stroke(t.buildings); }
  }
  ctx.globalAlpha = 1;
}

// ---- airports, and the planes between them
const ROUTES = routes();
const AIR_KM = AIRPORTS.map((p) => kmOf(p.lat, p.lon));
const AIRPORT_AREAS = AIR_KM.map(([x, y]) => areaAt(x, y));
/** A point along a route's gentle arc (t from 0 to 1), and which way the plane is heading. */
function along(a: number, b: number, t: number): [number, number, number] {
  const [ax, ay] = AIR_KM[a], [bx, by] = AIR_KM[b];
  const mx = (ax + bx) / 2 - (by - ay) * 0.12, my = (ay + by) / 2 + (bx - ax) * 0.12;
  const u = 1 - t;
  const x = u * u * ax + 2 * u * t * mx + t * t * bx, y = u * u * ay + 2 * u * t * my + t * t * by;
  const dx = 2 * u * (mx - ax) + 2 * t * (bx - mx), dy = 2 * u * (my - ay) + 2 * t * (by - my);
  return [x, y, Math.atan2(-dy, dx)];
}
function drawPlane(x: number, y: number, ang: number, size: number, colour: string) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath();
  // Nose, wings, tail: a small plane seen from above.
  ctx.moveTo(size, 0); ctx.lineTo(-size * 0.2, -size * 0.9); ctx.lineTo(-size * 0.35, -size * 0.9); ctx.lineTo(-size * 0.05, -size * 0.12);
  ctx.lineTo(-size * 0.7, -size * 0.12); ctx.lineTo(-size * 0.95, -size * 0.45); ctx.lineTo(-size, -size * 0.45); ctx.lineTo(-size * 0.85, 0);
  ctx.lineTo(-size, size * 0.45); ctx.lineTo(-size * 0.95, size * 0.45); ctx.lineTo(-size * 0.7, size * 0.12); ctx.lineTo(-size * 0.05, size * 0.12);
  ctx.lineTo(-size * 0.35, size * 0.9); ctx.lineTo(-size * 0.2, size * 0.9); ctx.closePath();
  ctx.fillStyle = colour; ctx.fill();
  ctx.restore();
}
const ROUTE_PATH = new Path2D();
for (const r of ROUTES) for (let t = 0; t <= 1.001; t += 0.1) { const [x, y] = along(r.a, r.b, t); (t ? ROUTE_PATH.lineTo : ROUTE_PATH.moveTo).call(ROUTE_PATH, x, y); }
/** Which scheduled flights carry a strain: worked out again only when new ones come in. */
let carrierMap = new Map<string, Side>(), carrierFrom: unknown = null, carrierLen = -1;
function carriers() {
  const f = remote?.flights;
  if (!f) return carrierMap;
  if (f !== carrierFrom || f.length !== carrierLen) {
    carrierMap = new Map();
    for (const x of f) carrierMap.set(`${x.route}|${+x.back}|${Math.round(x.depart * 100)}`, x.side);
    carrierFrom = f; carrierLen = f.length;
  }
  return carrierMap;
}
function drawAir() {
  if (in3d()) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const hours = game.hours;
  const fade = Math.min(1, Math.max(0, 1 - (view.s - 60) / 120));
  if (fade <= 0) return;
  // Routes, faintly (one path, made once, drawn through the view).
  worldTransform();
  ctx.lineWidth = 1 / view.s;
  ctx.strokeStyle = `rgba(170, 190, 220, ${0.05 * fade})`;
  ctx.stroke(ROUTE_PATH);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const carrying = carriers();
  // The flights that brought a strain somewhere new light their route for two days, as the
  // commuter links do. (Flights carrying it somewhere it already is just show as coloured planes.)
  const all = game.firstCases;
  for (let n = all.length - 1; n >= 0; n--) {
    const c = all[n];
    if (hours - c.day * 24 > 48) break;
    if (c.via !== 'air' || c.route === undefined || c.route < 0) continue;
    const r = ROUTES[c.route], fresh = Math.exp(-(hours - c.day * 24) / 16);
    const toB = AIRPORT_AREAS[r.b] === c.area;
    ctx.strokeStyle = `rgba(${SIDE_RGB[c.side]}, ${(0.3 + 0.6 * fresh) * fade})`; ctx.lineWidth = 1.2 + 1.5 * fresh;
    ctx.beginPath();
    for (let t = 0; t <= 1.001; t += 0.1) { const [x, y] = along(toB ? r.a : r.b, toB ? r.b : r.a, t); (t ? ctx.lineTo : ctx.moveTo).call(ctx, sx(x), sy(y)); }
    ctx.stroke();
  }
  // Airports.
  const zoom = Math.min(1.6, Math.max(0.8, Math.sqrt(view.s / 1.2)));
  ctx.font = '600 10px Inter, system-ui, sans-serif'; ctx.textBaseline = 'middle';
  AIR_KM.forEach(([x, y], k) => {
    const px = sx(x), py = sy(y), r = 2.6 * zoom;
    ctx.globalAlpha = fade;
    ctx.fillStyle = '#131b27'; ctx.strokeStyle = '#aab8cc'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.rect(px - r, py - r, r * 2, r * 2); ctx.fill(); ctx.stroke();
    if (view.s > 4.5) { ctx.fillStyle = '#aab8cc'; ctx.fillText(`${AIRPORTS[k].name} airport`, px + r + 4, py + 12); }
  });
  // Planes in the air now, on their real schedules. Zoomed out, only the ones taking a strain
  // somewhere it has not reached yet, in its colour; zoomed in, the ordinary traffic too.
  const traffic = view.s > 3;
  const day = Math.floor(hours / 24);
  ROUTES.forEach((r, ri) => {
    for (const t of r.times) for (const d of [day - 1, day]) {
      const dep = d * 24 + t, p = (hours - dep) / r.hours;
      if (p < 0 || p > 1) continue;
      for (const back of [false, true]) {
        const side = carrying.get(`${ri}|${+back}|${Math.round(dep * 100)}`);
        const invading = side !== undefined && game.reachedAt(side, AIRPORT_AREAS[back ? r.a : r.b]) < 0;
        if (!invading && !traffic) continue;
        const [x, y, ang] = along(back ? r.b : r.a, back ? r.a : r.b, p);
        ctx.globalAlpha = fade * (invading ? 1 : 0.5);
        drawPlane(sx(x), sy(y), ang, invading ? 6.5 * zoom : 4 * zoom, invading ? SIDE_HEX[side!] : side !== undefined ? SIDE_HEX[side] : '#c9d4e4');
      }
    }
  });
  ctx.globalAlpha = 1;
}

let lastTop = '';
function hud() {
  const day = Math.floor(game.hours / 24);
  if (remote) { versusHud(remote, day); return; }
  const model = (game as LocalGame).model, t = model.totals();
  const key = `${day}|${Math.round(t.caught)}|${t.areas}|${game.speed}`;
  if (key === lastTop) return;
  lastTop = key;
  $('uk-prompt').hidden = game.started;
  $('uk-day').textContent = `Day ${day + 1}`;
  $('uk-caught').textContent = num(t.caught);
  $('uk-ill').textContent = t.caught ? `${num(t.ill)} ill now · ${(100 * t.caught / 62.9e6).toFixed(t.caught < 6.29e5 ? 2 : 0)}% of the UK` : 'Nobody yet';
  $('uk-areas').textContent = String(t.areas);
  [...speedBox.children].forEach((b, i) => b.classList.toggle('on', i === game.speed));
}

// ---- head to head: both players, the skill tree, and the result
function versusHud(g: RemoteGame, day: number) {
  const s = g.state;
  if (!s) return;
  const me = g.me;
  const key = JSON.stringify([day, s.speed, s.winner, s.players, me, aiming, s.strains.map((x) => [x.placed, x.points, x.held, x.cities, Math.round(x.score), Math.round(x.caught / 1000), x.owned.length, Math.floor(x.vaccine), Math.round(x.vaccinated * 100), x.until])]);
  if (key !== lastTop) {
    lastTop = key;
    $('uk-day').textContent = `Day ${day + 1} of ${GAME_DAYS}`;
    $('vs-players').innerHTML = SIDES.map((k) => {
      const x = s.strains[k];
      const tag = k === me ? 'You' : s.players[k] ? 'Rival' : 'Waiting for a player';
      const vac = x.vaccine >= 100 ? `Vaccine out: ${Math.round(x.vaccinated * 100)}% protected` : `Vaccine ${Math.floor(x.vaccine)}%`;
      return `<div class="vs-side" style="--side:${SIDE_HEX[k]}">
        <span class="uk-label"><i class="vs-chip"></i>${SIDE_NAMES[k]} · ${tag}</span>
        <span class="uk-num">${Math.round(x.score).toLocaleString()}<small> territory</small></span>
        <span class="uk-sub">${x.placed ? `${x.held} area${x.held === 1 ? '' : 's'} · ${x.cities} cit${x.cities === 1 ? 'y' : 'ies'} · ${num(x.caught)} caught it` : 'Picking patient zero'}</span>
        <span class="vs-vac"><i style="width:${Math.min(100, x.vaccine)}%"></i></span><span class="uk-sub">${vac}</span>
        ${effects(x, g.hours)}
      </div>`;
    }).join('');
    const prompt = $('uk-prompt');
    const mine = me !== -1 && s.strains[me].placed, theirs = me !== -1 && s.strains[1 - me].placed;
    const card = aiming >= 0 && me !== -1 ? CARDS.find((c) => c.id === s.strains[me].hand[aiming]) : null;
    prompt.hidden = !card && (s.winner !== null || (mine && theirs) || (me === -1 && s.strains[0].placed && s.strains[1].placed));
    prompt.textContent = card ? `Click one of ${SIDE_NAMES[1 - me]}'s areas to play ${card.name}. Esc to cancel.`
      : me === -1 ? 'Two players are already in: you are watching.'
      : !mine ? `You are ${SIDE_NAMES[me]}. Zoom in on a town and click a person to make them patient zero.`
      : `Waiting for ${SIDE_NAMES[1 - me]} to pick their patient zero. The clock starts when you both have.`;
    const btn = $('vs-skills') as HTMLButtonElement;
    btn.hidden = me === -1;
    if (me !== -1) btn.innerHTML = `<span>Skill tree</span><b>${s.strains[me].points}</b><small>points</small>`;
    tree.refresh();
    const banner = $('vs-banner');
    banner.hidden = s.winner === null;
    if (s.winner !== null) {
      const text = s.winner === 'draw' ? 'A draw' : s.winner === me ? 'You win' : `${SIDE_NAMES[s.winner]} wins`;
      banner.innerHTML = `<b>${text}</b><span>Territory: Red ${Math.round(s.strains[0].score).toLocaleString()}, Teal ${Math.round(s.strains[1].score).toLocaleString()}</span><button id="vs-again">New game</button>`;
      $('vs-again').addEventListener('click', () => g.reset());
    }
    [...speedBox.children].forEach((b, i) => b.classList.toggle('on', i === s.speed));
    for (const k of SIDES) { const z = s.strains[k].zero; street?.pin(k, z ? [z.x, z.y] : null); }
  }
  const err = $('vs-error');
  const showErr = !!g.error && performance.now() - g.error.at < 3000;
  err.hidden = !showErr;
  if (showErr) err.textContent = g.error!.msg;
}

/** What is slowing a strain down now (from the rival's cards, or its own Lab strike). */
function effects(x: { until: Record<string, number> }, hours: number) {
  const on = (k: string) => (x.until[k] ?? 0) > hours;
  const days = (k: string) => Math.ceil((x.until[k] - hours) / 24);
  const list = [['grounded', 'Grounded'], ['travelban', 'Travel ban'], ['rumour', 'Scare story'], ['strike', 'Lab strike']].filter(([k]) => on(k)).map(([k, n]) => `${n} ${days(k)}d`);
  return list.length ? `<span class="uk-sub vs-fx">${list.join(' · ')}</span>` : '';
}

// Ryan's skill tree, for this game only: everything is open from the start, nothing carries over.
const tree = remote ? new SkillTree() : { refresh() {} };
if (remote) {
  addTreeStyles();
  const t = tree as SkillTree;
  const mine = () => (remote.me === -1 ? null : remote.state?.strains[remote.me] ?? null);
  $('vs-skills').addEventListener('click', () => t.openWith({
    title: 'Skill tree', pointsLabel: 'Points to spend', inGame: true,
    points: () => mine()?.points ?? 0,
    owned: (id) => !!mine()?.owned.includes(id),
    reachable: (id) => reachable(id, new Set(mine()?.owned ?? [])),
    unavailable: () => false,
    why: (id) => {
      const x = mine(), sk = SKILLS.get(id)?.skill;
      if (!x || !sk) return 'You are watching';
      if (x.owned.includes(id)) return 'Already evolved';
      if (!x.placed) return 'Pick your patient zero first';
      if (!reachable(id, new Set(x.owned))) return 'Needs a skill before it';
      return x.points < sk.cost ? `Needs ${sk.cost - x.points} more points` : null;
    },
    cost: (sk) => sk.cost, costText: (sk) => `${sk.cost} points`, buyText: (sk) => `Evolve for ${sk.cost} points`,
    ownedText: 'Owned',
    buy: (id) => remote.buy(id),
    desc: (sk) => UK_SKILLS[sk.id]?.desc ?? sk.desc,
    legend: [['owned', 'Owned'], ['buy', 'Can evolve'], ['locked', 'Needs a skill before it']],
  }));
}

let street: Street3D | null = null;
/** What the walking people show: each strain's share of the area now, and who has had either. */
const people: PeopleSource = {
  shares: (i) => {
    const N = areas[i].pop;
    const a = game.active(0, i) / N, b = versus ? game.active(1, i) / N : 0;
    const had = SIDES.reduce<number>((s, k) => s + game.active(k, i) + game.had(k, i), 0) / N;
    return [a, b, had];
  },
};
let last = performance.now();
function frame(now: number) {
  // Asked for first, so one bad frame can never stop the map.
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  game.tick(dt);
  street ??= new Street3D(document.getElementById('uk3d') as HTMLCanvasElement, tiles, people, areaAt);
  flyStep(dt);
  // People walk at a steady pace whatever the game speed (it is only the numbers that run fast).
  street.frame(view, w, h, dpr, dt * 2.2);
  draw();
  drawAir();
  if (remote) { cardsHud(); eventsHud(); }
  feed();
  hud();
}
requestAnimationFrame(frame);
Object.assign(window, { __uk: { game, model: (game as LocalGame).model, view, draw, street: () => street, size: () => ({ w, h, dpr }) } });

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

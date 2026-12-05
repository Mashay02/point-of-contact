import * as THREE from 'three';
import { type MapPack } from './data/mapPack';
import { loadMap, loadMapFile, mapDef } from './data/maps';
import { MapRenderer } from './render/MapRenderer';
import { PeopleRenderer } from './render/PeopleRenderer';
import { viewSwitch } from './ui/ViewSwitch';
import { TrailRenderer } from './render/TrailRenderer';
import { AuthorityRenderer } from './render/AuthorityRenderer';
import { Vehicles } from './render/Vehicles';
import { Abilities } from './ui/Abilities';
import { MapEvents } from './ui/MapEvents';
import { recapGame } from './sim/recap';
import { CHALLENGES, challengesMet } from './sim/challenges';
import { CameraRig } from './render/CameraRig';
import { PALETTE } from './render/palette';
import { Simulation } from './sim/Simulation';
import { Hud } from './ui/Hud';
import { PersonCard } from './ui/PersonCard';
import { BusCard } from './ui/BusCard';
import { SkillTree } from './ui/SkillTree';
import { Attract } from './ui/Attract';
import { Sound, sfx } from './ui/Sound';
import { Tutorial } from './ui/Tutorial';
import { Menus } from './ui/Menus';
import { deleteSave, warmSaves, loadProfile, loadSave, loadSettings, recordGame, saveGame, type Settings } from './ui/storage';
import { scoreGame } from './sim/score';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import './style.css';

/** The menu shows all of central London, with its live outbreak running in the West End. */
const MENU_MAP = 'london-central';
const MENU_TOWN = 'london-westend';

// Start-up: load the map and show it slowly turning behind the main menu. Choosing New game
// or Continue builds the simulation and the game screen on top of the same map.

async function start() {
  const app = document.getElementById('app')!;
  const status = document.getElementById('loading')!;

  status.textContent = 'Loading London…';
  const pack = await loadMap(MENU_MAP);
  const town = await loadMap(MENU_TOWN);
  const crop = mapDef(MENU_TOWN)!.crop!;
  warmSaves();
  try { localStorage.removeItem('poc.save.v1'); } catch { /* storage blocked: the game still runs, without saving */ } // the old simple-storage save, from before maps got big

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(PALETTE.background);
  app.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.background, 1000, 4000);
  let map = new MapRenderer(pack, MENU_MAP);
  let currentPack = pack;
  scene.add(map.group);
  const rig = new CameraRig(renderer.domElement, pack.bounds);
  rig.setLimits(pack.bounds);
  document.getElementById('attribution')!.textContent = pack.attribution;

  let game: Game | null = null;
  const sound = new Sound(loadSettings().volume);
  // Quiet UI sounds: a tick when hovering menu items and skills, a click on any button.
  document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button:not(:disabled)')) sfx('click'); }, true);
  let hovered: Element | null = null;
  document.addEventListener('mouseover', (e) => {
    const el = (e.target as HTMLElement).closest('.mm-item, .hub, .tile, .m-btn, .m-map, .m-diff, .ib, #skill-btn');
    if (el && el !== hovered && !(el as HTMLButtonElement).disabled) sfx('hover');
    hovered = el;
  });
  let attract: Attract | null = null;
  let menuBuses: Vehicles | null = null;
  const tree = new SkillTree();
  let settings = loadSettings();

  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    rig.resize(window.innerWidth, window.innerHeight);
    game?.resize();
    attract?.resize();
  };
  window.addEventListener('resize', resize);
  resize();

  const say = async (text: string) => { status.textContent = text; status.hidden = false; await new Promise((r) => setTimeout(r, 30)); };

  /**
   * Switch to a stage's map. Stages cut from a bigger pack draw the whole pack around them,
   * darkened outside the play area, and reuse it if it is already drawn (the menu draws all
   * of central London, so London stages start without redrawing anything).
   */
  async function usePack(id: string): Promise<MapPack> {
    if (id === currentPack.id) return currentPack;
    await say('Loading the map…');
    const p = await loadMap(id);
    const def = mapDef(id);
    if (def?.file !== map.file) {
      const whole = await loadMapFile(id);
      await say(`Drawing ${whole.buildings.length.toLocaleString()} buildings…`);
      scene.remove(map.group);
      map.group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | undefined;
        mat?.dispose?.();
      });
      map = new MapRenderer(whole, def?.file);
      scene.add(map.group);
    }
    const crop = def?.crop;
    map.frame(crop ? { x: crop.cx, y: crop.cy } : undefined, crop ? p.bounds : undefined);
    rig.setLimits(p.bounds);
    document.getElementById('attribution')!.textContent = p.attribution;
    currentPack = p;
    return p;
  }

  const menus = new Menus({
    newGame: (name, difficulty, packId, strain) => begin(async () => {
      const p = await usePack(packId);
      await say(`Moving ${(p.people ?? 4000).toLocaleString()} people in…`);
      return new Simulation(p, { targetPeople: p.people ?? 4000, diseaseName: name, difficulty, strain, unlocked: loadProfile().unlocked });
    }, true),
    openUnlocks: () => { menus.hide(); tree.openForUnlocks(() => menus.show('main')); },
    continueGame: () => begin(async () => {
      await say('Loading your game…');
      const save = await loadSave();
      if (!save || save.outcome) {
        deleteSave(); // so the Continue button does not offer it again
        throw new Error(save ? 'That game had already finished.' : 'The saved game could not be read.');
      }
      // A save from a map that has since changed can never load: drop it, or Continue fails for ever.
      if (!mapDef(save.pack)) { deleteSave(); throw new Error('That game was on a map that no longer exists.'); }
      const p = await usePack(save.pack);
      await say('Rebuilding the town…');
      try { return Simulation.fromSave(p, save); } catch (err) { deleteSave(); throw err; }
    }, false),
    resume: () => game?.resume(),
    finished: () => !!game?.sim.outcome,
    save: () => (game ? saveGame(game.sim) : Promise.resolve('No game running')),
    quit: async () => {
      const failed = game && !game.sim.outcome ? await saveGame(game.sim) : null;
      if (failed && !confirm(`The game could not be saved (${failed}). Quit anyway?`)) return;
      location.reload();
    },
    settingsChanged: (s) => { settings = s; game?.applySettings(s); sound.setVolume(s.volume); },
  });

  /** Build the simulation (behind a loading message) and the game screen. */
  let starting = false;
  async function begin(make: () => Promise<Simulation>, fresh: boolean) {
    if (starting || game) return; // a double click must not build two games
    starting = true;
    // Cover the screen before anything changes behind it, so the old map never flashes up.
    await say('Getting ready…');
    menus.hide();
    attract?.dispose();
    attract = null;
    menuBuses?.dispose();
    menuBuses = null;
    sfx('start');
    try {
      const sim = await make();
      await say('Getting ready…');
      game = new Game(sim, scene, renderer, rig, menus, tree, () => settings);
      if (fresh) void saveGame(sim); // so Continue works straight away
      if (fresh && !loadProfile().tutorialDone) game.startTutorial();
      document.body.classList.remove('in-menu');
      status.hidden = true;
      Object.assign(window, { __poc: { pack: sim.pack, sim, scene, rig, renderer, game, menus, select: game.select, frame, sound } });
    } catch (err) {
      status.hidden = true;
      alert(`Could not start the game: ${err instanceof Error ? err.message : err}`);
      location.reload();
    }
  }

  // Menu backdrop: a live outbreak playing itself, filmed by a slowly drifting camera.
  rig.centreOn(crop.cx, -crop.cy, 1300);
  // Build its town while the loading screen is still up, so the menu is never frozen when it appears.
  status.textContent = 'Building the town…';
  await new Promise((r) => setTimeout(r, 30));
  attract = new Attract(town, scene, renderer, rig, { x: crop.cx, y: crop.cy });
  menus.livePlace = `${town.name}, London`;
  status.hidden = true;
  document.body.classList.add('in-menu');
  menus.show('main');
  let wantUnlocks = false;
  try { wantUnlocks = !!sessionStorage.getItem('poc.openUnlocks'); sessionStorage.removeItem('poc.openUnlocks'); } catch { /* storage blocked */ }
  if (wantUnlocks) {
    menus.hide();
    tree.openForUnlocks(() => menus.show('main'));
  }

  const clock = new THREE.Clock();
  let liveTimer = 0;
  function frame(dt: number) {
    if (game) game.frame(dt);
    else if (attract) {
      attract.frame(dt);
      // The menu's outbreak has its own buses and cars: draw them once it is running (and again if it starts over).
      if (attract.ready && menuBuses?.sim !== attract.sim) {
        menuBuses?.dispose();
        menuBuses = new Vehicles(attract.sim, renderer);
        menuBuses.group.position.set(crop.cx, 0, -crop.cy);
        scene.add(menuBuses.group);
      }
      menuBuses?.update(dt);
      liveTimer -= dt;
      if (liveTimer <= 0 && attract.ready) { liveTimer = 0.25; menus.setLive(attract.live()); }
    }
    else rig.spin(dt * 0.04);
    rig.update(dt);
    const fog = scene.fog as THREE.Fog;
    fog.near = rig.distance * 1.1;
    fog.far = rig.distance * 3.2 + 600;
    // Mood for the ambience: calm until suspicion builds, tense as the vaccine nears.
    const s = game?.sim;
    sound.setMood(s && s.patientZero >= 0 && !s.outcome
      ? { playing: true, paused: s.speed === 0, tension: s.detectedAt >= 0 ? 0.35 + 0.65 * (s.vaccine / 100) : 0.3 * (s.suspicion / 100), share: s.infectedCount / s.population }
      : { playing: false, paused: false, tension: 0, share: 0 });
    // Paused behind a menu, the tree or the end card, nothing on the map changes: draw it
    // a couple of times and then leave the graphics card alone until something does.
    const frozen = !!game && game.sim.speed === 0 && (menus.isOpen || tree.isOpen || !document.getElementById('end')!.hidden);
    still = frozen ? still + 1 : 0;
    if (still <= 3) renderer.render(scene, rig.camera);
  }
  let still = 0;
  window.addEventListener('resize', () => { still = 0; });
  // One bad frame must not stop the picture for good: report it once and carry on.
  let reported = false;
  renderer.setAnimationLoop(() => {
    try { frame(Math.min(clock.getDelta(), 0.1)); }
    catch (err) { if (!reported) { reported = true; console.error(err); } }
  });
  Object.assign(window, { __poc: { pack, scene, rig, renderer, menus, frame, sound } });

  // Keep the save fresh if the window is closed or hidden mid-game.
  const autosaveNow = () => { if (game && game.sim.patientZero >= 0 && !game.sim.outcome) void saveGame(game.sim); };
  window.addEventListener('beforeunload', autosaveNow);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') autosaveNow(); });
}

/** Everything that exists once a game is running. */
class Game {
  readonly people: PeopleRenderer;
  readonly trail: TrailRenderer;
  readonly authorities: AuthorityRenderer;
  readonly vehicles: Vehicles;
  readonly abilities: Abilities;
  readonly events: MapEvents;
  readonly hud: Hud;
  readonly card: PersonCard;
  readonly busCard: BusCard;
  private resumeSpeed = 1;
  private lastSavedDay: number;
  private endShown = false;
  private tutorial: Tutorial | null = null;
  // What the last frame saw, so new events can play a sound.
  private seen = { infected: 0, detected: false, closed: 0, owned: 0, p0: false };

  constructor(
    readonly sim: Simulation, scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer,
    private readonly rig: CameraRig, private readonly menus: Menus, private readonly tree: SkillTree,
    private readonly settings: () => Settings,
  ) {
    const pack = sim.pack;
    this.lastSavedDay = Math.floor(sim.time / 1440);
    this.people = new PeopleRenderer(sim, pack);
    scene.add(this.people.points, this.people.ring);
    viewSwitch().attach((v) => { this.people.view = v; });
    this.trail = new TrailRenderer(sim);
    scene.add(this.trail.group);
    this.authorities = new AuthorityRenderer(sim, pack);
    scene.add(this.authorities.points);
    this.vehicles = new Vehicles(sim, renderer);
    scene.add(this.vehicles.group);
    this.abilities = new Abilities(sim, () => this.menus.isOpen || this.tree.isOpen || !document.getElementById('end')!.hidden);
    this.events = new MapEvents(sim, () => this.menus.isOpen || this.tree.isOpen || !document.getElementById('end')!.hidden);
    this.hud = new Hud(sim, `${pack.name} · ${pack.region}`);
    document.getElementById('infected-label')!.textContent = `Infected · ${sim.disease.name}`;

    const { people, trail } = this;
    const followSelected = () => {
      const v = people.drawnAt(people.selected);
      return v ? { x: v.x, z: v.z } : null;
    };
    this.card = new PersonCard(sim, {
      select: (id) => {
        this.select(id);
        const v = people.drawnAt(id);
        if (v && !rig.follow) rig.centreOn(v.x, v.z);
      },
      close: () => this.select(-1),
      follow: (on) => { rig.follow = on ? followSelected : null; },
      patientZero: (id) => { if (sim.startOutbreak(id)) { sim.speed = this.settings().startSpeed; void saveGame(sim); } },
      showTrail: (id, on) => { trail.showTrailOf = on ? id : -1; },
    });
    this.followSelected = followSelected;
    this.busCard = new BusCard(sim, {
      select: (id) => {
        this.select(id);
        const v = people.drawnAt(id);
        if (v && !rig.follow) rig.centreOn(v.x, v.z);
      },
      close: () => this.select(-1),
      follow: (on) => { rig.follow = on ? () => this.vehicles.busWorld(this.busCard.selected) : null; },
    });

    // Click a dot (a click, not a drag) to open their card.
    const dom = renderer.domElement;
    let down: { x: number; y: number } | null = null;
    dom.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY }; });
    dom.addEventListener('pointerup', (e) => {
      if (e.button !== 0 || !down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 5) return;
      // A bus first (its passengers have no dots of their own), then a person.
      const bus = this.vehicles.pickBus(e.clientX, e.clientY, rig.camera, dom);
      if (bus >= 0) this.selectBus(bus);
      else this.select(people.pick(e.clientX, e.clientY, rig.camera, dom));
    });

    document.getElementById('skill-btn')!.addEventListener('click', () => this.tree.openForGame(sim));
    document.getElementById('gear')!.addEventListener('click', () => this.pause());
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.menus.isOpen) this.resume();
        else if (!document.getElementById('end')!.hidden) return; // the end screen is answered with its buttons
        else if (people.selected >= 0 || this.busCard.selected >= 0) this.select(-1);
        else this.pause();
      }
      if ((e.key === 'k' || e.key === 'K') && sim.patientZero >= 0 && !this.menus.isOpen && document.getElementById('end')!.hidden) {
        if (this.tree.isOpen) this.tree.close(); else this.tree.openForGame(sim);
      }
    });

    this.applySettings(this.settings());
    this.resize();
    this.seen = { infected: sim.infectedCount, detected: sim.detectedAt >= 0, closed: sim.closures, owned: sim.owned.size, p0: sim.patientZero >= 0 };
    rig.setView({ x: 0, z: 0, dist: Math.max(1500, pack.bounds.halfW * 1.15), pitch: 1.05, yaw: 0 });
  }

  private readonly followSelected: () => { x: number; z: number } | null;

  readonly select = (id: number) => {
    this.people.selected = id;
    if (id < 0) { this.card.hide(); this.busCard.hide(); this.rig.follow = null; return; }
    this.busCard.release();
    this.card.show(id);
    if (this.rig.follow) this.rig.follow = this.followSelected;
  };

  /** Open a bus's card in place of the person card. */
  selectBus(b: number) {
    this.people.selected = -1;
    this.card.hide();
    if (this.rig.follow) this.rig.follow = () => this.vehicles.busWorld(b);
    this.busCard.show(b);
  }

  pause() {
    if (this.menus.isOpen) return;
    if (this.tree.isOpen) this.tree.close();
    // Carry on at the speed it was running at (a finished game stays stopped unless it was set going again).
    this.resumeSpeed = this.sim.speed || (this.sim.outcome ? 0 : 1);
    this.sim.speed = 0;
    this.menus.pause();
  }

  resume() {
    this.menus.hide();
    this.sim.speed = this.resumeSpeed;
  }

  applySettings(s: Settings) {
    document.getElementById('hint')!.classList.toggle('off', !s.hints);
  }

  resize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.people.setViewport(size.y, this.rig.camera.fov);
    this.trail.setViewport(size.y, this.rig.camera.fov);
    this.authorities.setViewport(size.y, this.rig.camera.fov);
  }

  startTutorial() {
    this.tutorial = new Tutorial({
      sim: this.sim,
      selected: () => this.people.selected,
      treeOpen: () => this.tree.isOpen,
    });
  }

  /** Sounds for things that just happened in the simulation. */
  private eventSounds() {
    const { sim, seen } = this;
    if (sim.patientZero >= 0 && !seen.p0) { seen.p0 = true; sfx('heartbeat'); }
    else if (sim.infectedCount > seen.infected && seen.p0) sfx('ping', 1 / (1 + sim.infectedCount / 600));
    if (sim.detectedAt >= 0 && !seen.detected) sfx('alarm');
    if (sim.closures > seen.closed) sfx('closure');
    if (sim.owned.size > seen.owned) sfx('evolve');
    seen.infected = sim.infectedCount; seen.detected = sim.detectedAt >= 0; seen.closed = sim.closures; seen.owned = sim.owned.size;
  }

  /** Win or lose: the score, line by line, the unlock points it earns, then what next. */
  private showEnd() {
    const { sim } = this;
    this.endShown = true;
    this.menus.hide();
    if (this.tree.isOpen) this.tree.close();
    sim.speed = 0; // closing the tree puts back the speed from before it opened
    deleteSave();
    const won = sim.outcome === 'won';
    sfx(won ? 'win' : 'lose');
    const score = scoreGame(sim);
    const profile = loadProfile();
    const { newBest, opened, mapOpened, challenges } = recordGame(profile, sim.difficulty.id, won, score, sim.pack.id, challengesMet(sim));
    const recap = recapGame(sim);
    const chDone = CHALLENGES.filter((c) => challenges.includes(c.id));
    const p0 = sim.people[sim.patientZero];
    const pct = Math.round((100 * sim.infectedCount) / sim.population);
    const stars = [1, 2, 3].map((i) => `<span class="star${i <= score.stars ? ' on' : ''}" aria-hidden="true">★</span>`).join('');
    const el = document.getElementById('end')!;
    el.hidden = false;
    el.innerHTML = `
      <div class="end-card ${won ? 'won' : 'lost'}">
        <span class="label">${won ? 'Outbreak complete' : 'Vaccine ready'} · ${sim.difficulty.name}</span>
        <h1>${won ? `${esc(sim.disease.name)} wins` : 'The vaccine got there first'}</h1>
        <p>${won
          ? `Nine in ten people in ${esc(sim.pack.name)} caught it before the vaccine was ready.`
          : `${pct}% of ${esc(sim.pack.name)} caught it. You needed 90% before the vaccine was ready.`}
          Patient zero was ${esc(p0.first)} ${esc(p0.last)}, ${esc(p0.job.toLowerCase())}.</p>
        <div class="stars" role="img" aria-label="${score.stars} of 3 stars">${stars}</div>
        <div class="tally">
          ${score.lines.map((l) => `<div class="t-row"><span>${l.label}<span class="sub">${esc(l.detail)}</span></span><b>${l.points.toLocaleString()}</b></div>`).join('')}
          ${score.multiplier !== 1 ? `<div class="t-row"><span>${sim.difficulty.name} difficulty</span><b>×${score.multiplier}</b></div>` : ''}
          <div class="t-row total"><span>Score${newBest ? '<span class="best">New best</span>' : ''}</span><b>${score.total.toLocaleString()}</b></div>
        </div>
        <div class="recap">
          <h3>What happened</h3>
          <ol>${recap.events.map((e) => `<li class="${e.kind}"><span class="d">Day ${e.day}</span><span class="t">${esc(e.text)}</span></li>`).join('')}</ol>
          <p>${esc(recap.verdict)}</p>
          ${recap.tip ? `<p class="tip">${esc(recap.tip)}</p>` : ''}
        </div>
        <div class="earned">
          <b>+${score.unlockPoints + chDone.reduce((n, c) => n + c.points, 0)} unlock points</b>
          ${chDone.map((c) => `<span class="ch-done">Challenge complete: ${esc(c.name)} (+${c.points})</span>`).join('')}
          <span class="sub">You have ${profile.unlockPoints} to spend on the skill tree from the main menu.</span>
          ${opened ? `<span class="opened">${opened} difficulty unlocked</span>` : ''}
          ${mapOpened ? `<span class="opened">New map unlocked: ${esc(mapOpened)}</span>` : ''}
        </div>
        <div class="end-actions">
          <button class="m-btn primary" data-end="unlocks">Unlock skills</button>
          <button class="m-btn" data-end="menu">Main menu</button>
          <button class="m-btn" data-end="watch">Keep looking</button>
        </div>
      </div>`;
    el.querySelector('[data-end=unlocks]')!.addEventListener('click', () => { sessionStorage.setItem('poc.openUnlocks', '1'); location.reload(); });
    el.querySelector('[data-end=menu]')!.addEventListener('click', () => location.reload());
    // Keep looking hides the results; a button on the map brings them back.
    const back = document.getElementById('results-btn')!;
    el.querySelector('[data-end=watch]')!.addEventListener('click', () => { el.hidden = true; back.hidden = false; });
    back.onclick = () => { back.hidden = true; el.hidden = false; (el.querySelector('[data-end=unlocks]') as HTMLElement).focus(); };
    (el.querySelector('[data-end=unlocks]') as HTMLElement).focus();
  }

  frame(dt: number) {
    const { sim } = this;
    sim.update(dt);
    this.eventSounds();
    this.tutorial?.update();
    if (sim.outcome && !this.endShown) this.showEnd();
    this.people.update();
    this.trail.update(dt);
    this.authorities.update();
    this.vehicles.update(dt);
    this.abilities.update();
    this.events.update(this.rig.camera);
    this.hud.update();
    this.card.update();
    this.busCard.update();
    if (!this.rig.follow) { this.card.setFollowing(false); this.busCard.setFollowing(false); }
    // Autosave at the start of each game day (a few milliseconds, even on the biggest map).
    const day = Math.floor(sim.time / 1440);
    if (day > this.lastSavedDay) {
      this.lastSavedDay = day;
      if (this.settings().autosave && sim.patientZero >= 0 && !sim.outcome) void saveGame(sim);
    }
  }
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

start().catch((err) => {
  console.error(err);
  const status = document.getElementById('loading');
  if (status) { status.hidden = false; status.textContent = `Could not start: ${err.message}`; }
});

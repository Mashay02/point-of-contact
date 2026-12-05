import { deleteSave, describeSave, difficultyOpen, loadProfile, loadSaveMeta, loadSettings, mapOpen, saveProfile, saveSettings, type Settings } from './storage';
import { DIFFICULTIES, DIFFICULTY_ORDER, type DifficultyId } from '../sim/difficulty';
import { SKILLS } from '../sim/skills';
import { MAPS } from '../data/maps';
import { STRAINS } from '../sim/disease';
import { CHALLENGES } from '../sim/challenges';

// The front end: main menu (New game, Continue, Skill tree, Settings), map select (each London
// stage opens once the one before it is won), difficulty, naming the disease, settings, and
// the in-game pause menu. Screens are drawn into #menu over the live map.

export interface MenuEvents {
  newGame: (diseaseName: string, difficulty: DifficultyId, pack: string, strain: string) => void;
  /** Main menu: open the skill tree to unlock skills with unlock points. */
  openUnlocks: () => void;
  continueGame: () => void;
  /** In-game only. */
  resume?: () => void;
  save?: () => Promise<string | null>;
  quit?: () => void;
  /** In-game: has the game been won or lost? (Nothing left to save.) */
  finished?: () => boolean;
  settingsChanged?: (s: Settings) => void;
}

type Screen = 'main' | 'maps' | 'difficulty' | 'name' | 'settings' | 'pause' | 'challenges';

const NAMES = [
  'Grey Flu', 'The Angel Sniffle', 'Upper Street Lurgy', 'Canal Fever', 'Pint Pox', 'The Quiet One',
  'Night Bus Cough', 'Chapel Market Chill', 'The Islington Itch', 'Commuter Creep', 'Kettle Fever', 'The Long Wait',
];

export class Menus {
  private readonly root: HTMLElement;
  private screen: Screen = 'main';
  private back: Screen = 'main';
  private settings = loadSettings();
  private confirmDelete = false;
  private name = '';
  private difficulty: DifficultyId = 'casual';
  private pack = 'london-angel';
  private strain = 'quiet';
  private message = '';
  /** Where the outbreak behind the main menu is playing, for its LIVE panel. */
  livePlace = '';

  constructor(private readonly on: MenuEvents) {
    this.root = document.getElementById('menu')!;
    this.root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (el && !(el as HTMLButtonElement).disabled) this.act(el.dataset.act!, el);
    });
    this.root.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (t.id === 'disease-name') this.name = t.value;
      if (t.id === 'volume') {
        this.settings.volume = Number(t.value) / 100;
        saveSettings(this.settings);
        this.on.settingsChanged?.(this.settings);
        const out = document.getElementById('volume-out');
        if (out) out.textContent = `${t.value}%`;
      }
    });
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.target as HTMLElement).id === 'disease-name') this.act('start');
    });
    // Escape steps back a screen (the pause menu handles its own Escape: back to the game).
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || this.root.hidden) return;
      if (this.screen === 'maps' || this.screen === 'challenges' || this.screen === 'difficulty' || this.screen === 'name' || (this.screen === 'settings' && this.back !== 'pause')) {
        e.preventDefault();
        this.act('back');
      }
    });
  }

  get isOpen() { return !this.root.hidden; }

  show(screen: Screen) {
    this.screen = screen;
    this.root.hidden = false;
    this.root.classList.toggle('in-game', screen === 'pause' || this.back === 'pause');
    this.root.classList.toggle('is-main', screen === 'main');
    this.render();
    (this.root.querySelector('[data-focus]') as HTMLElement | null)?.focus();
  }

  hide() { this.root.hidden = true; this.message = ''; }

  /** The LIVE panel on the main menu, fed by the outbreak playing in the background. */
  setLive(l: { disease: string; when: string; infected: number; share: number; noticed: boolean; headline: string }) {
    if (this.root.hidden || this.screen !== 'main') return;
    const $ = (id: string) => document.getElementById(id);
    const set = (id: string, t: string) => { const e = $(id); if (e && e.textContent !== t) e.textContent = t; };
    set('mm-live-when', l.when);
    set('mm-live-infected', l.infected.toLocaleString());
    set('mm-live-disease', `infected with ${l.disease}${l.noticed ? ', and people have noticed' : ''}`);
    set('mm-live-news', l.headline);
  }

  /** In-game: open the pause menu. */
  pause() { this.back = 'pause'; this.show('pause'); }

  private act(a: string, el?: HTMLElement) {
    switch (a) {
      case 'new': this.show('maps'); break;
      case 'continue': this.on.continueGame(); break;
      case 'settings': this.back = this.screen === 'pause' ? 'pause' : 'main'; this.confirmDelete = false; this.show('settings'); break;
      case 'back': this.show(this.screen === 'name' ? 'difficulty' : this.screen === 'difficulty' ? 'maps' : this.screen === 'settings' ? this.back : 'main'); break;
      case 'map': this.pack = el!.dataset.pack ?? 'london-angel'; this.show('difficulty'); break;
      case 'difficulty':
        this.difficulty = el!.dataset.id as DifficultyId;
        this.name = this.name || NAMES[Math.floor(Math.random() * NAMES.length)];
        this.show('name');
        break;
      case 'unlocks': this.on.openUnlocks(); break;
      case 'challenges': this.show('challenges'); break;
      case 'strain': this.strain = el!.dataset.id ?? 'quiet'; this.render(); break;
      case 'random': {
        this.readName();
        const others = NAMES.filter((n) => n !== this.name);
        this.name = others[Math.floor(Math.random() * others.length)];
        this.render();
        break;
      }
      case 'start': {
        const n = this.name.trim().slice(0, 40);
        if (!n) { this.message = 'Give your disease a name first.'; this.render(); return; }
        this.on.newGame(n, this.difficulty, this.pack, this.strain);
        break;
      }
      case 'toggle': {
        const k = el!.dataset.key as 'hints' | 'autosave' | 'unlockAllMaps';
        this.settings[k] = !this.settings[k];
        this.commitSettings();
        break;
      }
      case 'tutorial': {
        const p = loadProfile();
        p.tutorialDone = false;
        saveProfile(p);
        this.message = 'The tutorial will play at the start of your next new game.';
        this.render();
        break;
      }
      case 'speed': this.settings.startSpeed = Number(el!.dataset.v) as 1 | 2; this.commitSettings(); break;
      case 'delete':
        if (!this.confirmDelete) { this.confirmDelete = true; this.render(); break; }
        deleteSave(); this.confirmDelete = false; this.message = 'Saved game deleted.'; this.render(); break;
      case 'resume': this.on.resume?.(); break;
      case 'save':
        this.message = 'Saving…'; this.render();
        void this.on.save?.().then((err) => { this.message = err ? `Could not save: ${err}` : 'Game saved.'; this.render(); });
        break;
      case 'quit': this.on.quit?.(); break;
    }
  }

  /** Keep what has been typed when the screen is redrawn. */
  private readName() { const i = document.getElementById('disease-name') as HTMLInputElement | null; if (i) this.name = i.value; }

  private commitSettings() {
    saveSettings(this.settings);
    this.on.settingsChanged?.(this.settings);
    this.render();
  }

  private render() {
    const save = loadSaveMeta();
    const profile = loadProfile();
    const msg = this.message ? `<p class="m-msg" role="status">${esc(this.message)}</p>` : '';
    const backBtn = `<button class="m-back" data-act="back">${ICON_BACK} Back</button>`;
    let html = '';
    switch (this.screen) {
      case 'main': {
        // One clear action, the rest as plain links; nothing heavy over the outbreak behind.
        const link = (act: string, title: string, note = '', opts = '') =>
          `<button class="mm-link" data-act="${act}" ${opts}>${title}${note ? ` <span class="mm-note">${note}</span>` : ''}</button>`;
        html = `
          <div class="mm">
            <div class="mm-left">
              <h1 class="mm-logo"><span class="mm-word">Point of<br>Contact</span><span class="mm-spot" aria-hidden="true"><i></i><i></i><i></i></span></h1>
              <p class="mm-tag">Somebody in London has caught something. Where it goes next is up to you.</p>
              <button class="mm-new" data-act="new" data-focus>New game</button>
              <nav class="mm-links" aria-label="Main menu">
                ${link('continue', 'Continue', save ? esc(describeSave(save)) : '', save ? '' : 'disabled')}
                ${link('unlocks', 'Skill tree', profile.unlockPoints ? `<span class="mm-hot">${profile.unlockPoints} unlock points to spend</span>` : '')}
                ${link('challenges', 'Challenges', `${(profile.challenges ?? []).length} of ${CHALLENGES.length} done`)}
                ${link('settings', 'Settings')}
              </nav>
              ${msg}
            </div>
            <aside class="mm-live" aria-label="The outbreak playing behind the menu">
              <p class="mm-live-place">${esc(this.livePlace)} <span id="mm-live-when"></span></p>
              <p class="mm-live-count"><b id="mm-live-infected">0</b> <span id="mm-live-disease">infected</span></p>
              <p class="mm-live-news" id="mm-live-news"></p>
            </aside>
            <div class="mm-foot">Map data © OpenStreetMap contributors (ODbL). Point of Contact is a working title.</div>
          </div>`;
        break;
      }
      case 'difficulty':
        html = `
          <div class="m-card">
            ${backBtn}
            <h2>Choose a difficulty</h2>
            <div class="m-diffs">
              ${DIFFICULTY_ORDER.map((id, i) => {
                const d = DIFFICULTIES[id];
                const open = difficultyOpen(profile, id);
                const best = profile.best[id];
                const prev = i > 0 ? DIFFICULTIES[DIFFICULTY_ORDER[i - 1]].name : '';
                return `
                  <button class="m-diff${id === this.difficulty && open ? ' on' : ''}" data-act="difficulty" data-id="${id}" ${open ? '' : 'disabled'} ${i === 0 ? 'data-focus' : ''}>
                    <span class="stack grow">
                      <span class="m-diff-name">${open ? '' : ICON_LOCK} ${d.name}</span>
                      <span class="m-sub">${open ? d.blurb : `Win a game on ${prev} to unlock`}</span>
                    </span>
                    <span class="stack" style="align-items:flex-end">
                      <span class="x">×${d.scoreMult} score</span>
                      ${best ? `<span class="m-sub">Best ${best.toLocaleString()}</span>` : ''}
                    </span>
                  </button>`;
              }).join('')}
            </div>
            <p class="m-note">You can evolve ${profile.unlocked.length} of the ${SKILLS.size} skills. Unlock more from the main menu with points from the end of each game.</p>
          </div>`;
        break;
      case 'maps':
        html = `
          <div class="m-card m-wide">
            ${backBtn}
            <h2>Choose a map</h2>
            <div class="m-maps">
              ${MAPS.map((m, i) => {
                const open = mapOpen(profile, this.settings, m.id);
                const won = (profile.mapsWon ?? []).includes(m.id);
                const testing = open && m.after && !(profile.mapsWon ?? []).includes(m.after);
                const people = m.people.toLocaleString();
                const mb = profile.mapBest?.[m.id];
                const best = mb ? `<span class="m-best"><span class="m-stars" role="img" aria-label="${mb.stars} of 3 stars">${[1, 2, 3].map((n) => `<span class="${n <= mb.stars ? 'on' : ''}">★</span>`).join('')}</span> Best ${mb.score.toLocaleString()} on ${DIFFICULTIES[mb.difficulty].name}</span>` : '';
                const prev = MAPS.find((x) => x.id === m.after)?.name;
                return open ? `
                <button class="m-map${testing ? ' preview' : ''}" data-act="map" data-pack="${m.id}" ${i === 0 ? 'data-focus' : ''}>
                  <span class="m-map-name">${m.name}${testing ? ' <span class="m-tag-preview">Testing</span>' : ''}${won ? ' <span class="m-won">Won</span>' : ''}</span>
                  <span class="m-sub">${m.blurb}</span>
                  <span class="m-sub"><b>${people} people</b> · every dot is one person</span>
                  ${best}
                  <span class="m-play">Play</span>
                </button>` : `
                <div class="m-map locked" aria-disabled="true">
                  <span class="m-map-name">${ICON_LOCK} ${m.name}</span>
                  <span class="m-sub">${m.blurb}</span>
                  <span class="m-sub">Win a game in ${prev} to unlock · ${people} people</span>
                </div>`;
              }).join('')}
              <div class="m-map locked" aria-disabled="true">
                <span class="m-map-name">${ICON_LOCK} England</span>
                <span class="m-sub">Street, town, county, country</span>
              </div>
            </div>
            ${save ? '<p class="m-note">Starting a new game replaces your saved game.</p>' : ''}
          </div>`;
        break;
      case 'challenges': {
        const done = profile.challenges ?? [];
        html = `
          <div class="m-card m-wide">
            ${backBtn}
            <h2>Challenges</h2>
            <p class="m-note">Extra goals for a win on any map. Each pays unlock points the first time.</p>
            <div class="m-challenges">
              ${CHALLENGES.map((c) => `
                <div class="m-ch${done.includes(c.id) ? ' done' : ''}">
                  <span class="m-ch-tick" aria-hidden="true">${done.includes(c.id) ? '✓' : ''}</span>
                  <span class="stack grow"><span class="m-diff-name">${c.name}</span><span class="m-sub">${c.desc}</span></span>
                  <span class="x">${done.includes(c.id) ? 'Done' : `+${c.points}`}</span>
                </div>`).join('')}
            </div>
          </div>`;
        break;
      }
      case 'name':
        html = `
          <div class="m-card">
            ${backBtn}
            <h2>Name your disease</h2>
            <label class="m-label" for="disease-name">It will appear in the headlines once people notice.</label>
            <div class="m-row">
              <input id="disease-name" maxlength="40" value="${esc(this.name)}" autocomplete="off" spellcheck="false" data-focus>
              <button class="m-btn small" data-act="random">Random</button>
            </div>
            <span class="m-label">Starting disease</span>
            <div class="m-strains" role="radiogroup" aria-label="Starting disease">
              ${STRAINS.map((s) => `
                <button class="m-strain${s.id === this.strain ? ' on' : ''}" data-act="strain" data-id="${s.id}" role="radio" aria-checked="${s.id === this.strain}">
                  <span class="m-diff-name">${s.name}</span><span class="m-sub">${s.blurb}</span>
                </button>`).join('')}
            </div>
            <button class="m-btn primary" data-act="start">Start</button>
            ${msg}
          </div>`;
        break;
      case 'settings':
        html = `
          <div class="m-card">
            ${backBtn}
            <h2>Settings</h2>
            <div class="m-set">
              <label for="volume">Sound effects</label>
              <span class="m-vol"><input type="range" id="volume" min="0" max="100" step="5" value="${Math.round(this.settings.volume * 100)}"><span id="volume-out">${Math.round(this.settings.volume * 100)}%</span></span>
            </div>
            <div class="m-set">
              <span>Show controls hint on the map</span>
              <button class="m-toggle${this.settings.hints ? ' on' : ''}" data-act="toggle" data-key="hints" role="switch" aria-checked="${this.settings.hints}">${this.settings.hints ? 'On' : 'Off'}</button>
            </div>
            <div class="m-set">
              <span>Speed once patient zero is picked</span>
              <span class="m-seg">
                <button class="${this.settings.startSpeed === 1 ? 'on' : ''}" data-act="speed" data-v="1" aria-pressed="${this.settings.startSpeed === 1}">1×</button>
                <button class="${this.settings.startSpeed === 2 ? 'on' : ''}" data-act="speed" data-v="2" aria-pressed="${this.settings.startSpeed === 2}">4×</button>
              </span>
            </div>
            <div class="m-set">
              <span>Save automatically every game day</span>
              <button class="m-toggle${this.settings.autosave ? ' on' : ''}" data-act="toggle" data-key="autosave" role="switch" aria-checked="${this.settings.autosave}">${this.settings.autosave ? 'On' : 'Off'}</button>
            </div>
            <div class="m-set">
              <span>Unlock all maps (testing)<span class="m-sub">Play any map without winning the one before</span></span>
              <button class="m-toggle${this.settings.unlockAllMaps ? ' on' : ''}" data-act="toggle" data-key="unlockAllMaps" role="switch" aria-checked="${this.settings.unlockAllMaps}">${this.settings.unlockAllMaps ? 'On' : 'Off'}</button>
            </div>
            <div class="m-set">
              <span>Tutorial<span class="m-sub">${profile.tutorialDone === false || profile.tutorialDone === undefined ? 'Plays on your next new game' : 'Finished'}</span></span>
              <button class="m-btn small" data-act="tutorial">Play it again</button>
            </div>
            <div class="m-set">
              <span>Saved game<span class="m-sub">${save ? esc(describeSave(save)) : 'None'}</span></span>
              <button class="m-btn small danger" data-act="delete" ${save ? '' : 'disabled'}>${this.confirmDelete ? 'Really delete?' : 'Delete'}</button>
            </div>
            <p class="m-credits">Map data © OpenStreetMap contributors, available under the Open Database License (ODbL).<br>Point of Contact is a working title.</p>
            ${msg}
          </div>`;
        break;
      case 'pause': {
        // Once the game is won or lost there is nothing to save: it has been scored.
        const over = this.on.finished?.() ?? false;
        html = `
          <div class="m-card m-main">
            <h2>${over ? 'Game over' : 'Paused'}</h2>
            <div class="m-buttons">
              <button class="m-btn primary" data-act="resume" data-focus>${over ? 'Back to the map' : 'Resume'}</button>
              ${over ? '' : '<button class="m-btn" data-act="save">Save game</button>'}
              <button class="m-btn" data-act="settings">Settings</button>
              <button class="m-btn" data-act="quit">${over ? 'Quit to menu' : 'Save and quit to menu'}</button>
            </div>
            ${msg}
          </div>`;
        break;
      }
    }
    this.root.innerHTML = html;
  }
}

const ICON_BACK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const ICON_LOCK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

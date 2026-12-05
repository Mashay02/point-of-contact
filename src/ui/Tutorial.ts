import type { Simulation } from '../sim/Simulation';
import { loadProfile, saveProfile } from './storage';
import { sfx } from './Sound';

// The first-game tutorial: short coach marks that point at the real thing on screen and
// move on when the player does what they ask (or presses Next). Skippable at any point.
// It plays on the first new game, and again if the player asks for it in Settings.

interface Step {
  title: string;
  text: string;
  /** What to highlight, or nothing for a centred message. */
  target?: string;
  /** Moves on by itself once this is true; without it the step has a Next button. */
  done?: () => boolean;
  /** Text on the button for a step that moves on with a button. */
  button?: string;
  /** Leave the screen bright (no dimming around the target) and park the card in the bottom-left corner. */
  corner?: boolean;
  /** Runs once when the step starts. */
  enter?: () => void;
}

export interface TutorialHooks {
  sim: Simulation;
  selected: () => number;
  treeOpen: () => boolean;
}

export class Tutorial {
  private readonly root: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly steps: Step[];
  private i = 0;
  private ownedAtStart = 0;
  private active = true;

  constructor(h: TutorialHooks) {
    const { sim } = h;
    this.steps = [
      {
        title: `Welcome to ${sim.pack.name}`,
        text: `${sim.population.toLocaleString()} people live here, on real streets, each with a job, a home and a daily routine. Your disease, ${sim.disease.name.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}, starts with just one of them.`,
        button: 'Show me',
      },
      {
        title: 'Look around',
        text: 'Scroll to zoom in. Hold the middle mouse button and drag to tilt down towards street level and turn. Left-drag to move the map.',
        target: '#hint',
        button: 'Next',
      },
      {
        title: 'Pick someone',
        text: 'Click any dot to see who it is. Bright dots are people out and about; dim dots on the rooftops are people inside.',
        done: () => h.selected() >= 0,
      },
      {
        title: 'Read their spread profile',
        text: 'This shows how busy they are. Lots of close contacts spreads it fast, but busy people cost more points to start with. If they leave the area, the disease goes with them.',
        target: '#person-card .profile',
        button: 'Got it',
      },
      {
        title: 'Make them patient zero',
        text: 'Happy with them? Press Make patient zero. Not sure? Close the card and click someone else first.',
        target: '#person-card [data-act=p0]',
        done: () => sim.patientZero >= 0,
      },
      {
        title: 'Watch it spread',
        text: 'Red dots are carriers. The red lines are the streets it has travelled along, and every new case sends out a ripple. Points come from milestones. Fast forward with the buttons in the bottom right.',
        target: '#topbar',
        button: 'Next',
      },
      {
        title: 'Evolve',
        text: 'Spend points in the skill tree to change how it spreads. Open it now.',
        target: '#skill-btn',
        // Make sure there is enough for a first skill, whoever was picked as patient zero.
        enter: () => { if (sim.points < 5) sim.givePoints(5 - sim.points, 'Tutorial gift: points for your first skill'); },
        done: () => h.treeOpen(),
      },
      {
        title: 'Pick a skill',
        text: 'Click a skill that glows (Coughing or Dirty hands to start with), then press the Evolve button on the right. Each skill says exactly what it does. More unlock between games.',
        corner: true,
        enter: () => { this.ownedAtStart = sim.owned.size; },
        done: () => sim.owned.size > this.ownedAtStart || !h.treeOpen(),
      },
      {
        title: 'Evolved!',
        text: 'Your disease just changed. Close the skill tree (Back to map, or Esc) to see it spread.',
        corner: true,
        done: () => !h.treeOpen(),
      },
      {
        title: 'Stay hidden',
        text: 'Ill people visit their GP, which raises suspicion. Once you are noticed, tracers hunt along your trail and the vaccine race starts. Infect 90% of the patch before the vaccine is ready to win.',
        target: '#suspicion-panel',
        button: "Let's go",
      },
    ];

    this.root = document.createElement('div');
    this.root.id = 'tutorial';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-live', 'polite');
    this.ring = document.createElement('div');
    this.ring.id = 'tut-ring';
    document.body.append(this.ring, this.root);
    document.body.classList.add('tutorial');
    this.root.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-tut]')?.dataset.tut;
      if (act === 'next') this.next();
      if (act === 'skip') this.finish();
    });
    this.render();
  }

  get isActive() { return this.active; }

  private next() {
    this.i++;
    if (this.i >= this.steps.length) { this.finish(); return; }
    sfx('points');
    this.steps[this.i].enter?.();
    // Skip "Evolved!" if they closed the tree without evolving anything.
    if (this.steps[this.i].title === 'Evolved!' && this.steps[this.i].done?.()) { this.next(); return; }
    this.render();
  }

  private finish() {
    this.active = false;
    this.root.remove();
    this.ring.remove();
    document.body.classList.remove('tutorial');
    const p = loadProfile();
    p.tutorialDone = true;
    saveProfile(p);
  }

  private render() {
    const s = this.steps[this.i];
    this.root.innerHTML = `
      <div class="tut-head"><span class="tut-step">${this.i + 1} / ${this.steps.length}</span><button class="tut-skip" data-tut="skip">Skip tutorial</button></div>
      <h3>${s.title}</h3>
      <p>${s.text}</p>
      ${s.button ? `<button class="tut-next" data-tut="next">${s.button}</button>` : '<span class="tut-wait">Waiting for you…</span>'}`;
    this.place();
  }

  /** Called every frame: move on when the step is done, and keep the highlight on its target. */
  update() {
    if (!this.active) return;
    const s = this.steps[this.i];
    if (s.done?.()) { this.next(); return; }
    this.place();
  }

  private place() {
    const s = this.steps[this.i];
    this.root.classList.toggle('corner', !!s.corner);
    if (s.corner) {
      this.ring.style.display = 'none';
      this.root.classList.remove('centre');
      this.root.style.left = ''; this.root.style.top = '';
      return;
    }
    const el = s.target ? document.querySelector<HTMLElement>(s.target) : null;
    // getClientRects is empty for anything not displayed (works for fixed-position panels too).
    const r = el && el.getClientRects().length ? el.getBoundingClientRect() : null;
    if (!r || (r.width === 0 && r.height === 0)) {
      this.ring.style.display = 'none';
      this.root.classList.add('centre');
      this.root.style.left = ''; this.root.style.top = '';
      return;
    }
    this.root.classList.remove('centre');
    const pad = 6;
    Object.assign(this.ring.style, {
      display: 'block', left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`,
    });
    // Sit the card beside the target: below it if the target is high up, above it otherwise.
    const w = this.root.offsetWidth || 360, hgt = this.root.offsetHeight || 180;
    const below = r.top + r.height / 2 < window.innerHeight * 0.5;
    let left = Math.min(window.innerWidth - w - 16, Math.max(16, r.left + r.width / 2 - w / 2));
    let top = below ? r.bottom + 18 : r.top - hgt - 18;
    // Tall targets (the person card, the skill details) get the card beside them instead.
    const tall = r.height > window.innerHeight * 0.45 || (r.left < 40 && r.width < 360 && r.height > 120);
    if (tall) {
      left = r.left + r.width / 2 > window.innerWidth / 2 ? r.left - w - 18 : r.right + 18;
      top = r.top + 24;
    }
    this.root.style.left = `${left}px`;
    this.root.style.top = `${Math.max(16, Math.min(window.innerHeight - hgt - 16, top))}px`;
  }
}

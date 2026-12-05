import type { Simulation } from '../sim/Simulation';
import { BRANCHES, BRANCH_COLOURS, EDGES, prerequisites, skillTags, unlockCost, type Skill } from '../sim/skills';
import { loadProfile, unlockSkill, whyNotUnlock, type Profile } from './storage';
import { sfx } from './Sound';

// The skill tree screen, as in the mockup: four branch buttons down the left; the chosen
// branch's ten skills as a tree in the middle (one, two, three, three, then one);
// the selected skill's description, cost, what it needs and the button on the right.
//
// It has two modes:
// - In a game, you evolve skills with points earned at milestones. Only skills you have
//   unlocked can be evolved; the rest show as not unlocked.
// - From the main menu, you unlock skills for future games with unlock points earned on
//   the end-of-game score screen.

/** Where each of a branch's ten skills sits in the tree area (px): columns of 1, 2, 3, 3, 1. */
const POS: [number, number][] = [
  [0, 150], [138, 85], [138, 215], [276, 20], [276, 150], [276, 280], [414, 20], [414, 150], [414, 280], [552, 150],
];

type NodeState = 'owned' | 'buy' | 'locked' | 'unavailable';

export interface TreeMode {
  title: string;
  /** Opened from inside a game that is not this map's (the online UK map): the in-game wording. */
  inGame?: boolean;
  /** What the skill does, where it says something other than its own description. */
  desc?(s: Skill): string;
  pointsLabel: string;
  points(): number;
  owned(id: string): boolean;
  /** Its place in the tree is open (a skill before it is owned), whatever the cost. */
  reachable(id: string): boolean;
  /** Not available in this mode at all (not unlocked for this game). */
  unavailable(id: string): boolean;
  why(id: string): string | null;
  cost(s: Skill): number;
  costText(s: Skill): string;
  buyText(s: Skill): string;
  ownedText: string;
  buy(id: string): void;
  legend: [NodeState, string][];
}

export class SkillTree {
  private readonly root: HTMLElement;
  private branch = 0;
  private sel = 0;
  private resumeSpeed = 1;
  private mode: TreeMode | null = null;
  private sim: Simulation | null = null;
  private onClose: () => void = () => {};
  /** Play the nodes' pop-in on the next render (opening the tree, or switching branch). */
  private enter = true;

  constructor() {
    this.root = document.getElementById('skill-tree')!;
    this.root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!el || !this.mode) return;
      const act = el.dataset.act;
      if (act === 'back') this.close();
      else if (act === 'branch') { this.branch = Number(el.dataset.i); this.sel = 0; this.enter = true; this.render(); }
      else if (act === 'node') { this.sel = Number(el.dataset.i); this.render(); }
      else if (act === 'buy') { this.mode.buy(BRANCHES[this.branch].skills[this.sel].id); this.render(); }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.isOpen) return;
      this.close();
      // That is all this Escape does: it must not go on to open the pause menu or drop the selected person.
      e.stopImmediatePropagation();
    });
    window.addEventListener('resize', () => { if (this.isOpen) this.fit(); });
  }

  /**
   * Scale the tree to fill its panel: bigger on large screens, smaller on small ones,
   * limited by whichever of the panel's width or height runs out first.
   */
  private fit() {
    const box = this.root.querySelector<HTMLElement>('.tree-box');
    const tree = this.root.querySelector<HTMLElement>('.tree');
    const title = this.root.querySelector<HTMLElement>('.tree-title');
    const legend = this.root.querySelector<HTMLElement>('.legend');
    if (!box || !tree || !title || !legend) return;
    const availW = box.clientWidth - 44 - 40;   // panel padding, plus room for the end nodes' labels
    const availH = box.clientHeight - title.offsetHeight - legend.offsetHeight - 30 - 52 - 36; // padding, column labels, gaps
    const scale = Math.min(availW / 652, availH / 392);
    tree.style.zoom = String(Math.max(0.55, Math.min(1.75, scale)));
  }

  get isOpen() { return !this.root.hidden; }

  /** In a game: worded for evolving, not unlocking. */
  private get inGame() { return !!this.sim || !!this.mode?.inGame; }

  /** Open with a mode supplied by another game (the online UK map). It does not pause anything. */
  openWith(mode: TreeMode, onClose?: () => void) {
    this.sim = null;
    this.mode = mode;
    this.show(onClose);
  }

  /** Redraw with the latest points and skills, if open. */
  refresh() { if (this.isOpen) this.render(); }

  /** In a game: evolve unlocked skills with points. The game pauses while it is open. */
  openForGame(sim: Simulation, onClose?: () => void) {
    this.sim = sim;
    this.resumeSpeed = sim.speed;
    sim.speed = 0;
    this.mode = {
      title: 'Skill tree',
      pointsLabel: 'Points to spend',
      points: () => sim.points,
      owned: (id) => sim.owned.has(id),
      reachable: (id) => { const pre = prerequisites(id); return !pre.length || pre.some((p) => sim.owned.has(p.id)); },
      unavailable: (id) => !sim.unlocked.has(id),
      why: (id) => sim.whyNot(id),
      cost: (s) => s.cost,
      costText: (s) => `${s.cost} points`,
      buyText: (s) => `Evolve for ${s.cost} points`,
      ownedText: 'Owned',
      buy: (id) => sim.buySkill(id),
      legend: [['owned', 'Owned'], ['buy', 'Can evolve'], ['locked', 'Needs a skill before it'], ['unavailable', 'Not unlocked yet (unlock between games)']],
    };
    this.show(onClose);
  }

  /** From the main menu: unlock skills for future games with unlock points. */
  openForUnlocks(onClose?: () => void) {
    this.sim = null;
    const p: Profile = loadProfile();
    this.mode = {
      title: 'Unlock skills',
      pointsLabel: 'Unlock points',
      points: () => p.unlockPoints,
      owned: (id) => p.unlocked.includes(id),
      reachable: (id) => { const pre = prerequisites(id); return !pre.length || pre.some((s) => p.unlocked.includes(s.id)); },
      unavailable: () => false,
      why: (id) => whyNotUnlock(p, id),
      cost: (s) => unlockCost(s.id),
      costText: (s) => `${unlockCost(s.id)} unlock points`,
      buyText: (s) => `Unlock for ${unlockCost(s.id)} points`,
      ownedText: 'Unlocked',
      buy: (id) => { if (unlockSkill(p, id)) sfx('unlock'); },
      legend: [['owned', 'Unlocked'], ['buy', 'Can unlock'], ['locked', 'Needs a skill before it']],
    };
    this.show(onClose);
  }

  private show(onClose?: () => void) {
    this.onClose = onClose ?? (() => {});
    this.root.hidden = false;
    this.enter = true;
    this.render();
    (this.root.querySelector('[data-act=back]') as HTMLElement | null)?.focus();
  }

  close() {
    if (!this.isOpen) return;
    this.root.hidden = true;
    if (this.sim) this.sim.speed = this.resumeSpeed;
    this.onClose();
  }

  private state(s: Skill): NodeState {
    const m = this.mode!;
    if (m.owned(s.id)) return 'owned';
    if (m.unavailable(s.id)) return 'unavailable';
    return m.reachable(s.id) ? 'buy' : 'locked';
  }

  private render() {
    const m = this.mode!;
    const b = BRANCHES[this.branch];
    const accent = BRANCH_COLOURS[b.id] ?? '#ff4d3d';
    const skill = b.skills[this.sel];
    const st = this.state(skill);
    const why = m.why(skill.id);
    const ownedHere = b.skills.filter((s) => m.owned(s.id)).length;

    const hubs = BRANCHES.map((br, i) => {
      const owned = br.skills.filter((s) => m.owned(s.id)).length;
      const c = BRANCH_COLOURS[br.id];
      return `
        <button class="hub${i === this.branch ? ' on' : ''}" style="--c:${c}" data-act="branch" data-i="${i}" aria-pressed="${i === this.branch}">
          <span class="hub-icon">${icon(br.skills[0].icon, 22)}</span>
          <span class="hub-text">
            <span class="hub-name">${br.name}</span>
            <span class="hub-bar"><span style="width:${(owned / br.skills.length) * 100}%"></span></span>
          </span>
          <span class="hub-count">${owned}/${br.skills.length}</span>
        </button>`;
    }).join('');

    // Curved connecting lines, drawn as one SVG under the nodes. Owned paths glow and flow.
    const TILE = 64, NODE_W = 100;
    const paths = EDGES.map(([a, c]) => {
      const lit = m.owned(b.skills[a].id);
      const next = m.owned(b.skills[c].id);
      const [ax, ay] = POS[a], [cx, cy] = POS[c];
      const sx = ax + (NODE_W + TILE) / 2, sy = ay + TILE / 2;
      const ex = cx + (NODE_W - TILE) / 2, ey = cy + TILE / 2;
      const mx = (sx + ex) / 2;
      const d = `M${sx} ${sy} C${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`;
      return `<path class="ln${lit ? ' lit' : ''}${lit && next ? ' done' : ''}" d="${d}"/>${lit ? `<path class="ln-flow" d="${d}"/>` : ''}`;
    }).join('');

    const nodes = b.skills.map((s, i) => {
      const ns = this.state(s);
      const label = ns === 'owned' ? m.ownedText : ns === 'buy' ? `${m.cost(s)} pts` : ns === 'unavailable' ? 'Not unlocked' : 'Locked';
      const badge = ns === 'owned' ? `<span class="badge ok">${ICON_TICK}</span>` : ns === 'unavailable' || ns === 'locked' ? `<span class="badge lock">${ICON_LOCK}</span>` : '';
      return `
        <div class="node" style="left:${POS[i][0]}px;top:${POS[i][1]}px;animation-delay:${i * 35}ms">
          <button class="tile ${ns}${i === this.sel ? ' sel' : ''}" data-act="node" data-i="${i}" aria-label="${s.name}, ${label}" title="${s.name}: ${label}">
            ${icon(s.icon, 30)}${badge}
          </button>
          <span class="node-name ${ns}">${s.name}</span>
          <span class="node-cost ${ns}">${label}</span>
        </div>`;
    }).join('');

    const cols = ['I', 'II', 'III', 'IV', 'V'].map((t, i) => `<span class="col-label" style="left:${i * 138}px">${t}</span>`).join('');
    const pre = prerequisites(skill.id);
    const [btnText, canBuy] = st === 'owned' ? [`${ICON_TICK} ${m.ownedText}`, false] : why ? [why, false] : [m.buyText(skill), true];
    const stateWord = st === 'owned' ? m.ownedText : st === 'buy' ? (canBuy ? (this.inGame ? 'Ready to evolve' : 'Ready to unlock') : 'Not enough points') : st === 'unavailable' ? 'Not unlocked yet' : 'Locked';

    this.root.style.setProperty('--c', accent);
    this.root.innerHTML = `
      <div class="st-head">
        <button class="back" data-act="back">${icon('M15 5l-7 7 7 7', 14, 2.5)} ${this.inGame ? 'Back to map' : 'Back to menu'}</button>
        <div class="st-title">
          <span class="st-kicker">${this.inGame ? 'Evolve your disease' : 'Between games'}</span>
          <h1>${m.title}</h1>
        </div>
        <span class="grow"></span>
        <div class="st-points"><span class="label">${m.pointsLabel}</span><span class="pts">${m.points()}</span></div>
      </div>
      <div class="st-body">
        <nav class="hubs" aria-label="Branches">${hubs}</nav>
        <section class="tree-box">
          <div class="tree-title">
            <span class="tree-swatch"></span>
            <span class="tree-name">${b.name}</span>
            <span class="sub">${b.sub}</span>
            <span class="grow"></span>
            <span class="tree-progress">${ownedHere} of ${b.skills.length} ${m.ownedText.toLowerCase()}</span>
          </div>
          <div class="tree${this.enter ? ' enter' : ''}">
            ${cols}
            <svg class="lines" width="652" height="392" viewBox="0 0 652 392" aria-hidden="true">${paths}</svg>
            ${nodes}
          </div>
          <div class="legend">${m.legend.map(([k, t]) => `<span><i class="sw ${k}"></i>${t}</span>`).join('')}</div>
        </section>
        <aside class="detail">
          <div class="d-icon ${st}">${icon(skill.icon, 40)}</div>
          <div class="d-titles">
            <span class="label">${b.name} · tier ${['I', 'II', 'II', 'III', 'III', 'III', 'IV', 'IV', 'IV', 'V'][this.sel]}</span>
            <span class="d-name">${skill.name}</span>
            <span class="d-state ${st}">${stateWord}</span>
          </div>
          <div class="d-tags">${skillTags(skill.id).map((t) => `<span class="tag">${t}</span>`).join('')}</div>
          <p>${m.desc?.(skill) ?? skill.desc}</p>
          <div class="d-rows">
            <div class="row"><span class="sub">${this.inGame ? 'Cost' : 'Unlock cost'}</span><span class="chip">${st === 'owned' ? m.ownedText : m.costText(skill)}</span></div>
            ${this.inGame ? '' : `<div class="row"><span class="sub">Cost in a game</span><span class="chip dim">${skill.cost} points</span></div>`}
            <div class="row needs"><span class="sub">Needs</span><span class="needs-list">${pre.length
              ? pre.map((p) => `<span class="chip ${m.owned(p.id) ? 'have' : 'dim'}">${m.owned(p.id) ? ICON_TICK : ''}${p.name}</span>`).join('<span class="or">or</span>')
              : '<span class="chip have">Starts the branch</span>'}</span></div>
          </div>
          <span class="grow"></span>
          <button class="buy-btn${canBuy ? ' go' : ''}${st === 'owned' ? ' owned' : ''}" data-act="buy" ${canBuy ? '' : 'disabled'}>${btnText}</button>
        </aside>
      </div>`;
    this.enter = false;
    this.fit();
  }
}

const ICON_TICK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
const ICON_LOCK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

function icon(d: string, size: number, stroke = 1.8) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

import { ABILITIES, type Simulation } from '../sim/Simulation';

// The ability bar (bottom left, above the skill tree button): three things the player can do
// during a game, each costing points and then resting for a few game days. Keys Q, W and E.

export class Abilities {
  private readonly root: HTMLElement;
  private last = '';

  constructor(private readonly sim: Simulation, private readonly blocked: () => boolean) {
    this.root = document.getElementById('abilities')!;
    this.root.innerHTML = ABILITIES.map((a) => `
      <button class="ab" data-ab="${a.id}" title="${a.desc}">
        <span class="ab-key" aria-hidden="true">${a.key}</span>
        <span class="ab-text"><span class="ab-name">${a.name}</span><span class="ab-sub" data-sub></span></span>
      </button>`).join('');
    this.root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ab]');
      if (b) this.sim.useAbility(b.dataset.ab as never);
    });
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.repeat || e.ctrlKey || e.metaKey || e.altKey || this.blocked()) return;
      const a = ABILITIES.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      if (a) this.sim.useAbility(a.id);
    });
  }

  update() {
    const { sim } = this;
    const started = sim.patientZero >= 0;
    const state = ABILITIES.map((a) => {
      const why = sim.whyNotAbility(a.id);
      const active = (a.id === 'surge' && sim.time < sim.surgeUntil) || (a.id === 'lielow' && sim.time < sim.lowUntil);
      const left = a.id === 'surge' ? sim.surgeUntil - sim.time : sim.lowUntil - sim.time;
      return { a, why, active, text: active ? `Active · ${Math.ceil(left / 60)} h left` : why ?? `${a.cost} points` };
    });
    const key = `${started}|${state.map((s) => `${s.text}${s.active}`).join('|')}`;
    if (key === this.last) return;
    this.last = key;
    this.root.hidden = !started;
    state.forEach((s, i) => {
      const b = this.root.children[i] as HTMLButtonElement;
      b.disabled = !!s.why;
      b.classList.toggle('active', s.active);
      b.querySelector('[data-sub]')!.textContent = s.text;
      b.setAttribute('aria-label', `${s.a.name}. ${s.a.desc} ${s.text}`);
    });
  }
}

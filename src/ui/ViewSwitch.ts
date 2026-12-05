// Which dots the map shows: everyone, only the people the disease has reached, or only
// the people it has not. Bottom right, beside the speed controls; V cycles through them.
// One switch for the whole page: each new game attaches itself with `attach`.

export type DotView = 'all' | 'infected' | 'healthy';

const VIEWS: { id: DotView; label: string; title: string }[] = [
  { id: 'all', label: 'All', title: 'Show everyone' },
  { id: 'infected', label: 'Infected', title: 'Show only infected people' },
  { id: 'healthy', label: 'Healthy', title: 'Show only people not yet infected' },
];

export class ViewSwitch {
  private view: DotView = 'all';
  private target: ((v: DotView) => void) | null = null;
  private readonly root = document.getElementById('view')!;

  constructor() {
    this.root.innerHTML = VIEWS.map((v) => `
      <button data-view="${v.id}" role="radio" title="${v.title} (V)"><span class="vw-dot vw-${v.id}" aria-hidden="true"></span>${v.label}</button>`).join('');
    this.root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-view]');
      if (b) this.set(b.dataset.view as DotView);
    });
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== 'v' && e.key !== 'V') return;
      if (!this.target || document.body.classList.contains('in-menu')) return;
      if (['menu', 'skill-tree', 'end'].some((id) => !document.getElementById(id)!.hidden)) return;
      const i = VIEWS.findIndex((v) => v.id === this.view);
      this.set(VIEWS[(i + 1) % VIEWS.length].id);
    });
    this.paint();
  }

  /** A new game takes over the switch; it is told the current view straight away. */
  attach(apply: (v: DotView) => void) {
    this.target = apply;
    apply(this.view);
  }

  private set(v: DotView) {
    this.view = v;
    this.target?.(v);
    this.paint();
  }

  private paint() {
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-view]')) {
      const on = b.dataset.view === this.view;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    }
  }
}

let only: ViewSwitch | null = null;
/** The page's one view switch, made the first time a game asks for it. */
export function viewSwitch() { return (only ??= new ViewSwitch()); }

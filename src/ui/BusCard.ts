import { Health, PState, type Simulation } from '../sim/Simulation';
import { BUS_SEATS } from '../sim/transit';

// The card that opens when you click a bus (in the same place as the person card): its route,
// where it is heading and its next stop, how many are on board and how many of them carry the
// disease, who is on board (click a name to open their card), and Follow.

export interface BusCardEvents {
  select: (pid: number) => void;
  close: () => void;
  follow: (on: boolean) => void;
}

export class BusCard {
  private readonly root: HTMLElement;
  private bus = -1;
  private following = false;
  private lastHtml = '';
  private lastKey = '';

  constructor(private readonly sim: Simulation, private readonly on: BusCardEvents) {
    this.root = document.getElementById('person-card')!;
    this.root.addEventListener('click', (e) => {
      if (this.bus < 0) return;
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-bact]');
      if (!el) return;
      const act = el.dataset.bact;
      if (act === 'close') this.on.close();
      else if (act === 'member') this.on.select(Number(el.dataset.pid));
      else if (act === 'follow') { this.following = !this.following; this.on.follow(this.following); this.render(true); }
    });
  }

  get selected() { return this.bus; }

  show(b: number) {
    if (b !== this.bus) this.following = false;
    this.bus = b;
    this.render(true);
  }

  /** Stop drawing into the card (another card has taken it over). */
  release() { this.bus = -1; this.following = false; this.lastHtml = ''; }

  hide() {
    if (this.bus < 0) return;
    this.release();
    this.root.hidden = true;
  }

  setFollowing(on: boolean) {
    if (this.bus >= 0 && on !== this.following) { this.following = on; this.render(true); }
  }

  update() { if (this.bus >= 0) this.render(false); }

  private render(force: boolean) {
    const { sim, bus: b } = this;
    const L = sim.buses.lines[b], pose = sim.busPose[b];
    const riders = sim.riders[b];
    const key = `${b}|${Math.floor(sim.time)}|${riders.length}|${sim.busSick[b]}|${pose.stop}`;
    if (!force && key === this.lastKey) return;
    this.lastKey = key;
    const loop = 2 * L.len, d = ((pose.odo % loop) + loop) % loop;
    const towards = d < L.len ? L.toName : L.fromName;
    const next = sim.buses.nextStop(b, pose);
    const waiting = sim.waitingAt(b, next);
    const sick = sim.busSick[b];
    const status = pose.stop >= 0 ? `Stopped at ${esc(L.stopName[pose.stop])}` : `Next stop ${esc(L.stopName[next])}`;
    const member = (pid: number) => {
      const p = sim.people[pid];
      const ill = sim.health[pid] === Health.Ill, carrier = sim.health[pid] === Health.Carrier;
      const dot = ill || carrier ? 'infected' : sim.state[pid] === PState.Moving ? 'moving' : 'inside';
      const dest = sim.place[pid];
      const where = dest < 0 ? 'leaving the area' : dest === p.home ? 'going home' : `going to ${sim.places[dest].name ?? sim.places[dest].street ?? 'town'}`;
      return `<button class="member" data-bact="member" data-pid="${pid}">
          <span class="dot ${dot}"></span>
          <span class="who"><b>${esc(p.first)} ${esc(p.last)}, ${p.age}</b><span class="sub">${ill ? 'Ill · ' : carrier ? 'Carrier · ' : ''}${esc(where)}</span></span>
        </button>`;
    };
    this.root.hidden = false;
    const html = `
      <div class="head">
        <div class="stack">
          <span class="label">Bus</span>
          <span class="name">Route ${L.number}</span>
          <span>Towards ${esc(towards)}</span>
          <span class="status${sick ? ' carrier' : ''}">${riders.length} of ${BUS_SEATS} seats taken${sick ? ` · ${sick} infected on board` : riders.length ? ' · nobody infected' : ''}</span>
          <span class="sub">${status}${waiting ? ` · ${waiting} waiting there` : ''}</span>
        </div>
        <button class="x" data-bact="close" aria-label="Close">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>
      <div class="routine">
        <span class="label">On board</span>
        ${riders.length ? `<div class="members">${riders.map(member).join('')}</div>` : '<span class="sub">Nobody on board right now</span>'}
      </div>
      <div class="actions">
        <button class="btn${this.following ? ' on' : ''}" data-bact="follow" aria-pressed="${this.following}">${this.following ? 'Following' : 'Follow'}</button>
      </div>`;
    if (html !== this.lastHtml) { this.lastHtml = html; this.root.innerHTML = html; }
  }
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

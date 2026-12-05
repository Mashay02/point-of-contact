import type { Simulation } from '../sim/Simulation';
import { Health, PState } from '../sim/Simulation';
import { clockText, dayName, DAY, weekday } from '../sim/clock';
import { spreadProfile } from '../sim/profile';
import { activityPlace, homeAddress, homeKind, placeName, whereNow } from './describe';

// The card that opens when you click a dot: name, job and age, where they are now,
// their infection (who they caught it from, who they have passed it to), where they live
// (opens the household), today's routine, Show trail and Follow. Before the outbreak
// starts, it offers to make this person patient zero.

export interface PersonCardEvents {
  select: (pid: number) => void;
  close: () => void;
  follow: (on: boolean) => void;
  patientZero: (pid: number) => void;
  showTrail: (pid: number, on: boolean) => void;
}

export class PersonCard {
  private readonly root: HTMLElement;
  private pid = -1;
  private householdOpen = false;
  private following = false;
  private trailOn = false;
  private infecteesOpen = false;
  private lastKey = '';
  private lastHtml = '';

  constructor(private readonly sim: Simulation, private readonly on: PersonCardEvents) {
    this.root = document.getElementById('person-card')!;
    this.root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      if (act === 'close') this.on.close();
      else if (act === 'household') { this.householdOpen = !this.householdOpen; this.render(true); }
      else if (act === 'follow') { this.following = !this.following; this.on.follow(this.following); this.render(true); }
      else if (act === 'member') this.on.select(Number(el.dataset.pid));
      else if (act === 'p0') { this.on.patientZero(this.pid); this.render(true); }
      else if (act === 'trail') { this.trailOn = !this.trailOn; this.on.showTrail(this.pid, this.trailOn); this.render(true); }
      else if (act === 'infectees') { this.infecteesOpen = !this.infecteesOpen; this.render(true); }
    });
  }

  get selected() { return this.pid; }

  show(pid: number) {
    if (pid !== this.pid) {
      this.householdOpen = false;
      this.infecteesOpen = false;
      if (this.trailOn) { this.trailOn = false; this.on.showTrail(this.pid, false); }
    }
    this.pid = pid;
    this.render(true);
  }

  hide() {
    if (this.trailOn) { this.trailOn = false; this.on.showTrail(this.pid, false); }
    this.pid = -1;
    this.following = false;
    this.root.hidden = true;
  }

  /** Following stops when the player moves the map by hand. */
  setFollowing(on: boolean) {
    if (on !== this.following) { this.following = on; this.render(true); }
  }

  /** Called every frame; only rebuilds when the game minute or the person's state changes. */
  update() { if (this.pid >= 0) this.render(false); }

  private render(force: boolean) {
    const { sim, pid } = this;
    if (pid < 0) return;
    const key = `${pid}|${Math.floor(sim.time)}|${sim.state[pid]}|${sim.place[pid]}|${sim.infectedCount}|${sim.found[pid]}`;
    if (!force && key === this.lastKey) return;
    this.lastKey = key;

    const p = sim.people[pid];
    const hh = sim.households[p.household];
    const now = Math.floor(sim.time) % DAY;
    const today = p.days[weekday(sim.time)];
    let current = -1;
    today.forEach((a, i) => { if (a.t <= now) current = i; });

    const routine = today.length
      ? today.map((a, i) => `
          <li class="${i === current ? 'now' : ''}">
            <span class="t">${clockText(a.t)}</span>
            <span>${esc(a.label)}${a.go === 'home' ? '' : `<span class="sub"> · ${esc(activityPlace(sim, p, a.go))}</span>`}</span>
          </li>`).join('')
      : '<li><span class="sub">Nothing planned today, stays at home</span></li>';

    const nameBtn = (q: number) => `<button class="link" data-act="member" data-pid="${q}">${esc(sim.people[q].first)} ${esc(sim.people[q].last)}</button>`;
    const h = sim.health[pid];
    const status = h === Health.Dead ? `<span class="status ill">Died · caught it ${ago(sim.time - sim.infectedAt[pid])}</span>`
      : sim.isIsolating(pid) ? `<span class="status isolating">Found by tracers · isolating at home</span>`
      : sim.found[pid] === 2 ? `<span class="status carrier">Tested clear (wrongly) · caught it ${ago(sim.time - sim.infectedAt[pid])}</span>`
      : h === Health.Ill ? `<span class="status ill">Ill · caught it ${ago(sim.time - sim.infectedAt[pid])}</span>`
      : h ? `<span class="status carrier">Carrier · caught it ${ago(sim.time - sim.infectedAt[pid])} · no symptoms yet</span>`
      : '<span class="status">Healthy</span>';
    const hhInfected = hh.members.filter((m) => sim.health[m]).length;

    const member = (m: number) => {
      const q = sim.people[m];
      const dot = sim.health[m] ? 'infected' : sim.state[m] === PState.Moving ? 'moving' : sim.state[m] === PState.Away ? 'away' : 'inside';
      return `
        <button class="member${m === pid ? ' me' : ''}" data-act="member" data-pid="${m}">
          <span class="dot ${dot}"></span>
          <span class="who"><b>${esc(q.first)} ${esc(q.last)}, ${q.age}</b><span class="sub">${esc(q.job)} · ${esc(whereNow(sim, m))}</span></span>
        </button>`;
    };
    let infection = '';
    if (h) {
      const by = sim.infectedBy[pid];
      const where = sim.infectedWhere[pid];
      const via: string = sim.viaOf(pid) ?? 'contact';
      const caughtWhere = (v: string, w: number) =>
        v === 'street' ? 'passing in the street' : v === 'transport' ? 'on public transport outside the area'
        : v === 'animal' ? `via an animal${w >= 0 ? `, at ${w === p.home ? 'home' : placeName(sim, w)}` : ''}`
        : v === 'surface' ? `without meeting them${w >= 0 ? `, at ${w === p.home ? 'home' : placeName(sim, w)}` : ''}`
        : w >= 0 ? `at ${w === p.home ? 'home' : placeName(sim, w)}` : '';
      const kids = sim.infectees.get(pid) ?? [];
      infection = `
        <div class="pair">
          <div class="stack"><span class="label">Caught it from</span>
            ${pid === sim.patientZero ? '<b>Patient zero</b>' : by >= 0 ? `<b>${nameBtn(by)}</b>` : `<b>${VIA_NOBODY[via] ?? 'Unknown'}</b>`}
            ${pid === sim.patientZero ? '' : `<span class="sub">${esc(caughtWhere(via, where))}</span>`}
          </div>
          <div class="stack"><span class="label">Has infected</span>
            ${kids.length ? `<button class="link" data-act="infectees"><b>${kids.length} ${kids.length === 1 ? 'person' : 'people'}</b></button>` : '<b>Nobody yet</b>'}
          </div>
        </div>
        ${this.infecteesOpen && kids.length ? `<div class="members">${kids.slice(0, 30).map((k) => member(k)).join('')}${kids.length > 30 ? `<span class="sub">and ${kids.length - 30} more</span>` : ''}</div>` : ''}`;
    }

    const members = hh.members.map(member).join('');

    const prof = spreadProfile(sim, pid);
    const hrs = (h: number) => (h < 0.75 ? 'under an hour' : `about ${Math.round(h)} hour${Math.round(h) === 1 ? '' : 's'}`);
    const profile = `
      <div class="profile">
        <span class="label">Spread profile</span>
        <div class="row"><span class="sub">Out and about</span><span>${hrs(prof.outHoursPerDay)} a day</span></div>
        <div class="row"><span class="sub">Close contacts</span><span class="lvl ${prof.contactLevel.toLowerCase()}">${prof.contactLevel}</span></div>
        <div class="row"><span class="sub">Leaves the area</span><span>${prof.awayHoursPerWeek < 2 ? 'No' : `${hrs(prof.awayHoursPerWeek)} a week`}</span></div>
        <div class="row"><span class="sub">Busiest moments</span><span class="right">${prof.busiest.length ? prof.busiest.map(esc).join('<br>') : 'Rarely goes out'}</span></div>
      </div>`;

    this.root.hidden = false;
    const html = `
      <div class="head">
        <div class="stack">
          <span class="label">Selected person</span>
          <span class="name">${esc(p.first)} ${esc(p.last)}</span>
          <span>${esc(p.job)}, ${p.age}</span>
          ${status}
          <span class="sub">${esc(whereNow(sim, pid))}</span>
        </div>
        <button class="x" data-act="close" aria-label="Close">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>
      <button class="lives" data-act="household" aria-expanded="${this.householdOpen}">
        <span class="stack"><span class="label">Lives at</span><b>${esc(homeAddress(sim, p))}</b><span class="sub">${esc(homeKind(sim, p))}</span></span>
        <span class="count${hhInfected && hh.members.length > 1 ? ' hot' : ''}">${hh.members.length === 1 ? 'Lives alone' : hhInfected ? `${hhInfected} of ${hh.members.length} infected` : `${hh.members.length} people`}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${this.householdOpen ? 'open' : ''}"><path d="M9 5l7 7-7 7"/></svg>
        </span>
      </button>
      ${this.householdOpen ? `<div class="members">${members}</div>` : ''}
      ${infection}
      ${profile}
      <div class="routine">
        <span class="label">Routine · ${dayName(sim.time)}</span>
        <ul>${routine}</ul>
      </div>
      <div class="actions">
        ${sim.patientZero < 0 ? (() => { const c = sim.patientZeroCost(pid); const ok = sim.points >= c; return `<button class="btn primary" data-act="p0" ${ok ? '' : 'disabled'}>Make patient zero · ${c} pts</button>`; })() : ''}
        ${h ? `<button class="btn${this.trailOn ? ' on' : ''}" data-act="trail" aria-pressed="${this.trailOn}">${this.trailOn ? 'Hide trail' : 'Show trail'}</button>` : ''}
        <button class="btn${this.following ? ' on' : ''}" data-act="follow" aria-pressed="${this.following}">${this.following ? 'Following' : 'Follow'}</button>
      </div>`;
    // Only touch the page when something changed, so a click is never lost to a rebuild.
    if (html !== this.lastHtml) { this.lastHtml = html; this.root.innerHTML = html; }
  }
}

const VIA_NOBODY: Record<string, string> = {
  transport: 'A stranger', animal: 'An animal', surface: 'Something they touched or breathed', street: 'A passer-by',
};

function ago(minutes: number) {
  if (minutes < 60) return 'just now';
  if (minutes < 24 * 60) { const h = Math.floor(minutes / 60); return `${h} hour${h === 1 ? '' : 's'} ago`; }
  const d = Math.floor(minutes / (24 * 60));
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

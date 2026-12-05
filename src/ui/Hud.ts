import type { Simulation } from '../sim/Simulation';
import { sfx } from './Sound';
import { clockText, dayName, dayNumber, periodLabel } from '../sim/clock';

// The in-game panels: place, day and time, who is out and about, points, the infected count,
// suspicion and the vaccine, the news ticker, and pause / play / fast forward.
// Space pauses; 1, 2 and 3 pick a speed.

const ICONS = {
  pause: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',
  play: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>',
  fast: '<svg width="22" height="20" viewBox="0 0 26 24" fill="currentColor" aria-hidden="true"><path d="M2 4l11 8-11 8zM13 4l11 8-11 8z"/></svg>',
};

export class Hud {
  private readonly el = {
    place: byId('place'),
    day: byId('day'),
    time: byId('time'),
    period: byId('period'),
    people: byId('people'),
    moving: byId('moving'),
    speedLabel: byId('speed-label'),
    infectedPanel: byId('infected-panel'),
    infected: byId('infected'),
    infectedSub: byId('infected-sub'),
    prompt: byId('pz-prompt'),
    points: byId('points'),
    pointsSub: byId('points-sub'),
    skillBtn: byId('skill-btn'),
    skillPts: byId('skill-pts'),
    ticker: byId('ticker-items'),
    toasts: byId('toasts'),
    hint: byId('hint'),
    suspicionPanel: byId('suspicion-panel'),
    suspicionVal: byId('suspicion-val'),
    suspicionBar: byId('suspicion-bar'),
    suspicionSub: byId('suspicion-sub'),
    vaccinePanel: byId('vaccine-panel'),
    vaccineVal: byId('vaccine-val'),
    vaccineBar: byId('vaccine-bar'),
    vaccineSub: byId('vaccine-sub'),
  };
  private newsSeen = -1;
  /** News from before this session (a loaded game) shows in the ticker but does not pop up again. */
  private readonly toastFrom: number;
  private readonly buttons: HTMLButtonElement[] = [];
  private lastMinute = -1;
  private lastSpeed = -1;
  private lastPoints = NaN;
  private lastStarted: boolean | null = null;

  constructor(private readonly sim: Simulation, placeName: string) {
    this.el.place.textContent = placeName;
    this.toastFrom = sim.news.length;
    // A loaded game starts on its real count rather than ticking up from nothing.
    this.infectedShown = this.infectedTarget = sim.infectedCount;
    this.el.infected.textContent = sim.infectedCount.toLocaleString();
    const box = byId('speed');
    const defs: [string, string, number][] = [
      ['Pause', ICONS.pause, 0],
      ['Play, normal speed', ICONS.play, 1],
      ['Fast forward', ICONS.fast, 2],
    ];
    for (const [label, icon, speed] of defs) {
      const b = document.createElement('button');
      b.className = 'ib';
      b.setAttribute('aria-label', label);
      b.title = label;
      b.innerHTML = icon;
      b.addEventListener('click', () => {
        // Fast forward toggles between fast and faster.
        if (speed === 2 && (this.sim.speed === 2 || this.sim.speed === 3)) this.sim.speed = this.sim.speed === 2 ? 3 : 2;
        else this.sim.speed = speed;
      });
      box.appendChild(b);
      this.buttons.push(b);
    }
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      // The pause menu, the skill tree and the end screen hold the clock: keys must not start it behind them.
      if (['menu', 'skill-tree', 'end'].some((id) => !document.getElementById(id)!.hidden)) return;
      if (e.code === 'Space') { e.preventDefault(); this.sim.speed = this.sim.speed === 0 ? 1 : 0; }
      if (e.key === '1') this.sim.speed = 1;
      if (e.key === '2') this.sim.speed = 2;
      if (e.key === '3') this.sim.speed = 3;
    });
  }

  /** A short "+5 First school" pop-up under the top bar. */
  private toast(pts: number, text: string) {
    sfx('points');
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<b>+${pts}</b>${esc(text)}`;
    this.el.toasts.prepend(t);
    setTimeout(() => t.remove(), 4000);
    while (this.el.toasts.children.length > 4) this.el.toasts.lastElementChild?.remove();
  }

  /** The infected count counts up smoothly towards the real total. */
  private infectedTarget = 0;
  private infectedShown = 0;
  private tickBudget = 0;
  private lastFrame = performance.now();

  update() {
    const { sim, el } = this;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (this.infectedShown !== this.infectedTarget) {
      // Count up one person at a time, as fast as the eye can follow (up to about 40 a second).
      // If the real total runs more than a couple of seconds ahead (a big map at top speed),
      // catch up faster rather than falling ever further behind.
      const gap = this.infectedTarget - this.infectedShown;
      this.tickBudget += dt * 40;
      let step = Math.floor(this.tickBudget);
      if (Math.abs(gap) > 80) step = Math.max(step, Math.ceil(Math.abs(gap) * dt * 1.5));
      if (step > 0) {
        this.tickBudget -= Math.min(this.tickBudget, step);
        this.infectedShown += Math.sign(gap) * Math.min(step, Math.abs(gap));
        el.infected.textContent = this.infectedShown.toLocaleString();
      }
    } else this.tickBudget = 0;
    // Points and news can change while paused (buying a skill), so check them every frame.
    if (sim.news.length !== this.newsSeen) {
      for (const n of sim.news.slice(Math.max(this.newsSeen, this.toastFrom))) if (n.pts > 0) this.toast(n.pts, n.text);
      this.newsSeen = sim.news.length;
      el.ticker.innerHTML = sim.news.slice(-6).reverse()
        .map((n) => `<span>${esc(n.text)}${n.pts > 0 ? `<b class="pts">+${n.pts}</b>` : ''}</span>`).join('<span>·</span>');
    }
    if (sim.points !== this.lastPoints) {
      this.lastPoints = sim.points;
      el.points.textContent = String(sim.points);
      el.skillPts.textContent = String(sim.points);
    }
    const started = sim.patientZero >= 0;
    if (started !== this.lastStarted) {
      this.lastStarted = started;
      el.skillBtn.hidden = !started;
      el.hint.hidden = started;
      el.pointsSub.textContent = started ? 'Earned at milestones' : 'Patient zero costs points';
      this.lastMinute = -1; // the panels below change the moment patient zero is picked, even if paused
    }
    // At speed the clock would change dozens of times a second and the whole bar would shimmer,
    // so the readouts tick in bigger steps: every 10 game minutes at 16x, every 2 at 4x.
    const step = sim.speed === 3 ? 10 : sim.speed === 2 ? 2 : 1;
    const minute = Math.floor(sim.time / step) * step;
    if (minute !== this.lastMinute) {
      this.lastMinute = minute;
      el.day.textContent = `Day ${dayNumber(sim.time)} · ${dayName(sim.time)}`;
      el.time.textContent = clockText(sim.time);
      el.period.textContent = periodLabel(sim.time);
      const c = sim.counts();
      // Every dot is one person, so the totals are plain counts.
      const num = (n: number) => n.toLocaleString();
      el.people.textContent = num(sim.population);
      el.moving.textContent = `${num(c.moving)} out and about · ${num(c.away)} away`;
      el.suspicionPanel.hidden = !started;
      el.vaccinePanel.hidden = !started;
      if (started) {
        const noticed = sim.detectedAt >= 0;
        const sus = noticed ? 100 : sim.suspicion;
        el.suspicionVal.textContent = noticed ? 'Noticed' : sus < 30 ? 'Low' : sus < 70 ? 'Rising' : 'High';
        (el.suspicionBar as HTMLElement).style.width = `${sus}%`;
        el.suspicionSub.textContent = noticed
          ? `${num(sim.isolatedCount)} isolating · ${num(sim.closedCount)} closed`
          : `${sim.reports} GP report${sim.reports === 1 ? '' : 's'}`;
        el.suspicionPanel.classList.toggle('alarm', sus >= 70);
        el.vaccineVal.textContent = noticed ? `${Math.floor(sim.vaccine)}%` : '';
        (el.vaccineBar as HTMLElement).style.width = `${sim.vaccine}%`;
        el.vaccineSub.textContent = !noticed ? 'Starts once you are noticed'
          : sim.time < sim.vaccineStartAt ? `Research starts in ${Math.ceil((sim.vaccineStartAt - sim.time) / 60)} h`
          : 'Infect 90% before it is ready';
      }
      el.prompt.hidden = started;
      el.infectedPanel.hidden = !started;
      if (started) {
        this.infectedTarget = sim.infectedCount;
        const pct = (100 * sim.infectedCount) / sim.population;
        el.infectedSub.textContent = `${pct < 1 ? pct.toFixed(1) : Math.round(pct)}% of the patch · ${sim.illCount ? `${num(sim.illCount)} ill` : 'no symptoms anywhere'}${sim.deathCount ? ` · ${num(sim.deathCount)} dead` : ''}`;
      }
    }
    if (sim.speed !== this.lastSpeed) {
      this.lastSpeed = sim.speed;
      const active = sim.speed === 0 ? 0 : sim.speed === 1 ? 1 : 2;
      this.buttons.forEach((b, i) => b.classList.toggle('on', i === active));
      el.speedLabel.textContent = ['Paused', '1×', '4×', '16×'][sim.speed];
    }
  }
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function byId(id: string) {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing #${id}`);
  return e;
}

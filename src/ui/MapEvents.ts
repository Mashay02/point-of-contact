import * as THREE from 'three';
import type { Simulation } from '../sim/Simulation';
import { EVENTS, CASE_POINTS, CROWD_POINTS, type MapEvent } from '../sim/events';
import { nameOf } from '../sim/news';
import { sfx } from './Sound';

// Markers pinned to the map for the events in events.ts: threats to stop before their clock
// runs out, new cases to collect, crowds to stir up. Plain HTML buttons, placed every frame
// over the building they belong to; one that is off screen waits at the edge, pointing in.

const TITLES: Record<MapEvent['kind'], (n: string) => string> = {
  case: (n) => `Cluster at ${n}`,
  crowd: (n) => `Crowd at ${n}`,
  gp: (n) => `GP asking questions at ${n}`,
  lab: (n) => `Lab near a breakthrough at ${n}`,
  testing: (n) => `Mass testing at ${n}`,
};

/** Room kept clear at the screen edges for markers waiting there (top bar, bottom bar). */
const EDGE = { top: 110, bottom: 190, side: 28 };
const RING = 2 * Math.PI * 9;
const BADGE_RING = 2 * Math.PI * 20;
const REDUCED = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Marker { el: HTMLButtonElement; ring: SVGCircleElement | null; sub: HTMLElement | null; e: MapEvent; height: number; why: string | null | undefined; taken: boolean; x: number; y: number }

export class MapEvents {
  private readonly root: HTMLElement;
  private readonly markers = new Map<number, Marker>();
  private readonly v = new THREE.Vector3();

  constructor(private readonly sim: Simulation, private readonly blocked: () => boolean) {
    this.root = document.getElementById('events')!;
    this.root.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-ev]');
      if (!b) return;
      const id = Number(b.dataset.ev), m = this.markers.get(id);
      const e = m?.e;
      const why = this.sim.actOnEvent(id);
      if (why) { sfx('error'); b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); return; }
      if (!m || !e) return;
      m.taken = true;
      const def = EVENTS[e.kind];
      if (def.threat) { sfx('evolve'); this.burst(m, false); }
      else { this.burst(m, true); this.fly(m, `+${e.kind === 'case' ? e.pts ?? CASE_POINTS : CROWD_POINTS}`); }
    });
  }

  update(camera: THREE.PerspectiveCamera) {
    const { sim, root } = this;
    const hide = sim.patientZero < 0 || this.blocked();
    root.hidden = hide;
    if (hide) return;

    // Add markers for new events, drop the ones that have gone.
    const live = new Set<number>();
    for (const e of sim.events) {
      live.add(e.id);
      if (!this.markers.has(e.id)) this.add(e);
    }
    for (const [id, m] of this.markers) if (!live.has(id)) { this.leave(m); this.markers.delete(id); }

    const w = window.innerWidth, h = window.innerHeight;
    for (const m of this.markers.values()) {
      const { e } = m, pl = sim.places[e.place];
      this.v.set(pl.x, m.height, -pl.y).project(camera);
      const behind = this.v.z > 1;
      let x = (this.v.x * 0.5 + 0.5) * w, y = (-this.v.y * 0.5 + 0.5) * h;
      if (behind) { x = w - x; y = h - EDGE.bottom; }
      const cx = Math.min(w - EDGE.side, Math.max(EDGE.side, x));
      const cy = Math.min(h - EDGE.bottom, Math.max(EDGE.top, y));
      const edge = behind || cx !== x || cy !== y;
      m.el.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`;
      m.x = cx; m.y = cy;
      m.el.classList.toggle('edge', edge);
      // The clock: the ring empties as time runs out.
      if (m.ring) {
        const left = Math.max(0, (e.until - sim.time) / (e.until - e.born));
        m.ring.style.strokeDashoffset = String((m.e.kind === 'case' ? BADGE_RING : RING) * (1 - left));
      }
      const why = EVENTS[e.kind].cost ? sim.whyNotEvent(e.id) : null;
      if (why !== m.why && m.sub) {
        m.why = why;
        m.el.classList.toggle('short', !!why);
        m.sub.textContent = why ?? `${EVENTS[e.kind].action} · ${EVENTS[e.kind].cost} pts`;
      }
    }
  }

  private add(e: MapEvent) {
    const { sim } = this;
    const def = EVENTS[e.kind];
    const pl = sim.places[e.place];
    const height = (pl.building >= 0 ? sim.pack.buildings[pl.building].h : 0) + 6;
    const el = document.createElement('button');
    el.dataset.ev = String(e.id);
    let ring: SVGCircleElement | null = null, sub: HTMLElement | null = null;
    if (e.kind === 'case') {
      // A cluster: the points it is worth in a red badge, with its clock round the edge.
      const pts = e.pts ?? CASE_POINTS, title = TITLES.case(nameOf(sim, e.place));
      el.className = 'ev ev-card ev-chance ev-cluster';
      el.innerHTML = `
        <span class="ev-box">
          <span class="ev-badge">
            <svg class="ev-clock" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
              <circle cx="22" cy="22" r="20" class="ev-track"/>
              <circle cx="22" cy="22" r="20" class="ev-left" stroke-dasharray="${BADGE_RING.toFixed(2)}" transform="rotate(-90 22 22)"/>
            </svg>
            <b>+${pts}</b>
          </span>
          <span class="ev-text">
            <span class="ev-title">${esc(title)}</span>
            <span class="ev-sub">${pts - 2} cases in a few hours · cash in</span>
          </span>
        </span>
        <span class="ev-stem" aria-hidden="true"></span>`;
      ring = el.querySelector('.ev-left');
      el.setAttribute('aria-label', `${title}: collect ${pts} points`);
      sfx('ping');
    } else {
      const title = TITLES[e.kind](nameOf(sim, e.place));
      el.className = `ev ev-card ${def.threat ? 'ev-threat' : 'ev-chance'}`;
      el.innerHTML = `
        <span class="ev-box">
          <svg class="ev-clock" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <circle cx="11" cy="11" r="9" class="ev-track"/>
            <circle cx="11" cy="11" r="9" class="ev-left" stroke-dasharray="${RING.toFixed(2)}" transform="rotate(-90 11 11)"/>
          </svg>
          <span class="ev-text">
            <span class="ev-title">${esc(title.charAt(0).toUpperCase() + title.slice(1))}</span>
            <span class="ev-sub">${def.threat ? '' : `+${CROWD_POINTS} · ${esc(def.action)}`}</span>
            ${def.lands ? `<span class="ev-lands">If left: ${esc(def.lands)}</span>` : ''}
          </span>
        </span>
        <span class="ev-stem" aria-hidden="true"></span>`;
      ring = el.querySelector('.ev-left');
      if (def.threat) sub = el.querySelector('.ev-sub');
      el.setAttribute('aria-label', `${title}. ${def.threat ? `${def.action} for ${def.cost} points. If left: ${def.lands}.` : def.action}`);
      if (def.threat) sfx('closure');
    }
    this.root.appendChild(el);
    this.markers.set(e.id, { el, ring, sub, e, height, why: undefined, taken: false, x: 0, y: 0 });
  }

  /** The marker leaves: snapped up if it was clicked, faded if it ran out. */
  private leave(m: Marker) {
    const { el } = m;
    el.classList.add(m.taken ? 'ev-taken' : 'ev-gone');
    el.style.pointerEvents = 'none';
    setTimeout(() => el.remove(), m.taken ? 320 : 360);
  }

  /** A ring and a scatter of sparks where a marker was clicked. */
  private burst(m: Marker, chance: boolean) {
    if (REDUCED()) return;
    const box = m.el.querySelector<HTMLElement>(m.e.kind === 'case' ? '.ev-badge' : '.ev-box');
    const r = box?.getBoundingClientRect();
    const x = r ? r.left + r.width / 2 : m.x, y = r ? r.top + r.height / 2 : m.y;
    const b = document.createElement('div');
    b.className = `ev-burst ${chance ? 'ev-chance' : 'ev-threat'}`;
    b.style.transform = `translate(${x}px, ${y}px)`;
    b.innerHTML = '<i class="ev-ring"></i>' + Array.from({ length: 8 }, (_, i) => `<i class="ev-spark" style="--a:${i * 45 + 22}deg"></i>`).join('');
    this.root.appendChild(b);
    setTimeout(() => b.remove(), 700);
  }

  /** The points fly up from the marker into the points total, which bumps when they land. */
  private fly(m: Marker, text: string) {
    const target = document.getElementById('points');
    const panel = document.getElementById('points-panel');
    const bump = () => { sfx('points'); if (!panel) return; panel.classList.remove('bump'); void panel.offsetWidth; panel.classList.add('bump'); };
    if (!target || REDUCED()) { bump(); return; }
    const box = m.el.querySelector<HTMLElement>(m.e.kind === 'case' ? '.ev-badge' : '.ev-box')?.getBoundingClientRect();
    const sx = box ? box.left + box.width / 2 : m.x, sy = box ? box.top + box.height / 2 : m.y;
    const t = target.getBoundingClientRect(), tx = t.left + t.width / 2, ty = t.top + t.height / 2;
    const f = document.createElement('div');
    f.className = 'ev-fly';
    f.textContent = text;
    document.body.appendChild(f);
    // Up and over in an arc, shrinking as it goes into the total.
    const mx = (sx + tx) / 2, my = Math.min(sy, ty) - 80;
    const anim = f.animate([
      { transform: `translate(${sx}px, ${sy}px) translate(-50%, -50%) scale(0.6)`, opacity: 0 },
      { transform: `translate(${sx}px, ${sy - 30}px) translate(-50%, -50%) scale(1.5)`, opacity: 1, offset: 0.18 },
      { transform: `translate(${mx}px, ${my}px) translate(-50%, -50%) scale(1.15)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${tx}px, ${ty}px) translate(-50%, -50%) scale(0.5)`, opacity: 0.2 },
    ], { duration: 900, easing: 'cubic-bezier(.45,0,.55,1)' });
    anim.onfinish = () => { f.remove(); bump(); };
  }
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

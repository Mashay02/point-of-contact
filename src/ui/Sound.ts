// Sound effects, synthesised live with the Web Audio API: no audio files to license or ship.
// The brief asks for sound effects only, no music. Anything in the game can play one with
// sfx('ping') etc.; the Sound engine listens and plays it at the set volume.
//
// Browsers only allow audio after the player has clicked or pressed a key, so the engine
// starts on the first input.

export type SfxName =
  | 'ping' | 'click' | 'hover' | 'points' | 'evolve' | 'unlock' | 'alarm' | 'closure'
  | 'heartbeat' | 'win' | 'lose' | 'start' | 'error';

/** Ask the sound engine to play an effect. Safe to call anywhere, any time. */
export function sfx(name: SfxName, strength = 1) {
  window.dispatchEvent(new CustomEvent('poc:sfx', { detail: { name, strength } }));
}

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private volume: number;
  private lastPing = 0;
  private pingBudget = 0;
  private lastHover = 0;

  constructor(volume: number) {
    this.volume = volume;
    const unlock = () => this.ensure();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    window.addEventListener('poc:sfx', (e) => {
      const { name, strength } = (e as CustomEvent<{ name: SfxName; strength: number }>).detail;
      this.play(name, strength);
    });
  }

  /** For testing: whether audio is running, and how many effects have played. */
  get status() { return { state: this.ctx?.state ?? 'not started', played: this.played }; }
  private played = 0;

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v * 0.6, this.ctx.currentTime, 0.02);
  }

  private ensure() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume * 0.6;
      // A gentle compressor keeps bursts of pings from clipping.
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  play(name: SfxName, strength = 1) {
    if (!this.ctx || !this.master || this.volume <= 0 || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    this.played++;
    switch (name) {
      case 'ping': {
        // New infections: at most a few pings a second, a little higher and quieter each time.
        const now = performance.now();
        this.pingBudget = Math.min(4, this.pingBudget + (now - this.lastPing) / 250);
        this.lastPing = now;
        if (this.pingBudget < 1) return;
        this.pingBudget -= 1;
        const f = 880 * Math.pow(2, Math.floor(Math.random() * 5) / 12 * 2);
        this.tone(f, t, 0.35, 0.12 * strength, 'sine', 0.002);
        this.tone(f * 2, t, 0.18, 0.03 * strength, 'sine', 0.002);
        break;
      }
      case 'click': this.tone(1400, t, 0.05, 0.06, 'triangle', 0.001); break;
      case 'hover': {
        const now = performance.now();
        if (now - this.lastHover < 60) return;
        this.lastHover = now;
        this.tone(2200, t, 0.03, 0.02, 'sine', 0.001);
        break;
      }
      case 'points': [660, 990].forEach((f, i) => this.tone(f, t + i * 0.07, 0.3, 0.1, 'triangle', 0.003)); break;
      case 'evolve':
      case 'unlock':
        [392, 523, 659, 784].forEach((f, i) => this.tone(f, t + i * 0.06, 0.5, 0.09, 'sawtooth', 0.004, 1800));
        this.whoosh(t, 0.5, 0.08);
        break;
      case 'alarm':
        for (let i = 0; i < 3; i++) { this.tone(740, t + i * 0.5, 0.24, 0.12, 'square', 0.01, 1400); this.tone(554, t + i * 0.5 + 0.25, 0.24, 0.12, 'square', 0.01, 1400); }
        break;
      case 'closure': this.tone(90, t, 0.4, 0.3, 'sine', 0.003); this.whoosh(t, 0.15, 0.06, 400); break;
      case 'heartbeat': this.tone(60, t, 0.25, 0.5, 'sine', 0.004); this.tone(55, t + 0.22, 0.3, 0.4, 'sine', 0.004); break;
      case 'win': [523, 659, 784, 1047].forEach((f) => this.tone(f, t, 1.8, 0.08, 'triangle', 0.02)); this.tone(1568, t + 0.3, 1.2, 0.04, 'sine', 0.02); break;
      case 'lose': [440, 392, 330, 262].forEach((f, i) => this.tone(f, t + i * 0.28, 0.6, 0.09, 'triangle', 0.01, 1200)); break;
      case 'start': this.whoosh(t, 0.9, 0.12); this.tone(110, t + 0.1, 0.8, 0.15, 'sine', 0.2); break;
      case 'error': this.tone(180, t, 0.15, 0.08, 'square', 0.005, 600); break;
    }
  }

  /** One enveloped note. */
  private tone(freq: number, at: number, dur: number, vol: number, type: OscillatorType, attack: number, lowpass = 0) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    let node: AudioNode = osc;
    if (lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; osc.connect(f); node = f; }
    node.connect(g).connect(this.master!);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  /** A filtered noise swoosh. */
  private whoosh(at: number, dur: number, vol: number, centre = 1200) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(centre * 0.4, at);
    f.frequency.exponentialRampToValueAtTime(centre * 2, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(at);
    src.stop(at + dur + 0.05);
  }
}

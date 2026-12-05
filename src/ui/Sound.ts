// Sound effects, synthesised live with the Web Audio API: no audio files to license or ship.
// The brief asks for sound effects only, no music. Anything in the game can play one with
// sfx('ping') etc.; the Sound engine listens and plays it at the set volume.
//
// Browsers only allow audio after the player has clicked or pressed a key, so the engine
// starts on the first input.
//
// There is also a quiet ambient bed (setMood): a city hum and a low drone that grow uneasy as
// the authorities close in. It is texture, not music: no melody, no rhythm you could hum.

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
  // The ambient bed: built the first time a game is playing, torn down once it has faded out.
  private amb: Ambience | null = null;
  private ambNoise: AudioBuffer | null = null;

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

  /**
   * Tell the ambient bed what the game is doing. Cheap enough to call every frame: it only
   * touches the audio graph when something has changed by more than a hair.
   * Not playing (menu, game over) = silent. Paused = ducked to almost nothing.
   */
  setMood(m: { playing: boolean; paused: boolean; tension: number; share: number }): void {
    const ctx = this.ctx;
    // No context yet (no click so far) or still suspended: nothing to do; the next call retries.
    if (!ctx || !this.master || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    if (!this.amb) {
      if (!m.playing || this.volume <= 0) return;
      this.amb = this.buildAmbience(ctx, this.master);
    }
    const a = this.amb;
    if (!m.playing && t > a.silentAt) { this.dropAmbience(); return; }

    const tension = clamp01(m.tension), share = clamp01(m.share);
    if (m.playing !== a.playing || m.paused !== a.paused) {
      // Fades take a second or two, so starting, pausing and stopping never click.
      const level = !m.playing ? 0 : m.paused ? 0.06 : 1;
      a.bus.gain.setTargetAtTime(level, t, !m.playing ? 0.6 : m.paused ? 0.4 : 0.9);
      // Once the fade-out is far below hearing the oscillators can be stopped for good.
      a.silentAt = m.playing ? Infinity : t + 6;
      a.playing = m.playing; a.paused = m.paused;
    }
    // NaN on the first call, so this always runs once after building.
    if (!(Math.abs(tension - a.tension) < 0.01) || !(Math.abs(share - a.share) < 0.01)) {
      a.tension = tension; a.share = share;
      const tc = 2; // seconds; moods drift, they do not jump
      // The city goes quiet as it falls ill: the hum thins and dulls.
      a.humLevel.gain.setTargetAtTime(0.08 * (1 - 0.6 * share), t, tc);
      a.humFilter.frequency.setTargetAtTime(520 - 260 * share, t, tc);
      a.droneLevel.gain.setTargetAtTime(0.03 * (1 + 0.3 * tension), t, tc);
      // The throb only appears once the authorities are properly on to you, then quickens.
      const p = clamp01((tension - 0.2) / 0.8);
      a.pulseDepth.gain.setTargetAtTime(0.07 * p * p * (3 - 2 * p), t, tc);
      a.pulseRate.frequency.setTargetAtTime(0.8 + 0.7 * tension, t, tc);
      const d = clamp01((tension - 0.35) / 0.65);
      a.partialLevel.gain.setTargetAtTime(0.012 * d * d, t, tc);
    }
  }

  /** For testing: whether the ambient bed exists, and the mood it was last given. */
  get ambience() {
    const a = this.amb;
    return a ? { built: true, playing: a.playing, paused: a.paused, tension: a.tension, share: a.share } : { built: false };
  }

  /** Everything in the bed runs forever; setMood only moves gains and filters. */
  private buildAmbience(ctx: AudioContext, master: GainNode): Ambience {
    const t = ctx.currentTime;
    const sources: AudioScheduledSourceNode[] = [];
    const osc = (type: OscillatorType, freq: number) => {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = freq;
      o.start(t); sources.push(o);
      return o;
    };
    const gain = (v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const lowpass = (freq: number) => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = 0.5; return f; };
    /** A very slow wobble on a gain, so nothing sits perfectly still for twenty minutes. */
    const wobble = (target: GainNode, hz: number, depth: number) => osc('sine', hz).connect(gain(depth)).connect(target.gain);

    // Starts silent and fades up, and goes through the master so the volume setting applies.
    const bus = gain(0);
    bus.connect(master);

    // City hum: low rumbling noise. Its own long buffer, because the one-second effects buffer
    // would repeat audibly when looped.
    const hum = ctx.createBufferSource();
    hum.buffer = this.ambNoise ??= this.makeHumNoise(ctx);
    hum.loop = true;
    hum.start(t); sources.push(hum);
    const rumbleCut = ctx.createBiquadFilter();
    rumbleCut.type = 'highpass'; rumbleCut.frequency.value = 70; rumbleCut.Q.value = 0.5;
    const humFilter = lowpass(520);
    const humBreath = gain(1);
    const humLevel = gain(0);
    hum.connect(rumbleCut).connect(humFilter).connect(humBreath).connect(humLevel).connect(bus);
    // Two wobbles at unrelated speeds, so the swell never repeats in an obvious way.
    wobble(humBreath, 0.071, 0.2);
    wobble(humBreath, 0.113, 0.12);

    // Drone: a low D and the A above it, a hair out of tune so they beat slowly.
    const droneFilter = lowpass(300);
    const droneBreath = gain(1);
    const droneLevel = gain(0);
    osc('sine', 73.42).connect(droneFilter);
    osc('triangle', 110.17).connect(gain(0.45)).connect(droneFilter);
    droneFilter.connect(droneBreath).connect(droneLevel).connect(bus);
    wobble(droneBreath, 0.047, 0.22);

    // Throb: a low note whose loudness is driven by a slow wave. The shaper keeps only the top
    // of each wave, so it is a soft thump once a beat with silence between, not a tremolo.
    const pulseRate = osc('sine', 0.8);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(257);
    for (let i = 0; i < curve.length; i++) { const x = i / 128 - 1; curve[i] = x > 0 ? x * x * x : 0; }
    shaper.curve = curve;
    const pulseDepth = gain(0);
    const pulseGain = gain(0);
    pulseRate.connect(shaper).connect(pulseDepth).connect(pulseGain.gain);
    osc('triangle', 61.7).connect(lowpass(220)).connect(pulseGain).connect(bus);

    // Unease: a faint tone a tritone above the drone, doubled a little sharp so it shimmers.
    const partialLevel = gain(0);
    osc('sine', 415.3).connect(gain(0.5)).connect(partialLevel);
    osc('sine', 415.75).connect(gain(0.5)).connect(partialLevel);
    partialLevel.connect(bus);

    return {
      bus, humFilter, humLevel, droneLevel, pulseRate, pulseDepth, partialLevel, sources,
      playing: false, paused: false, tension: NaN, share: NaN, silentAt: Infinity,
    };
  }

  /** Seven seconds of soft low noise whose end is blended into its start, so the loop has no seam. */
  private makeHumNoise(ctx: AudioContext): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 7), fade = Math.floor(sr * 0.5);
    const raw = new Float32Array(len + fade);
    // White noise smoothed towards the bass (rolls off above about 150 Hz).
    const k = Math.exp(-2 * Math.PI * 150 / sr);
    let b = 0, peak = 0;
    for (let i = 0; i < raw.length; i++) {
      b = k * b + (1 - k) * (Math.random() * 2 - 1);
      raw[i] = b;
      peak = Math.max(peak, Math.abs(b));
    }
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    const norm = 0.9 / (peak || 1);
    for (let i = 0; i < len; i++) {
      let v = raw[i];
      // The first half second fades in over the samples that would have followed the end.
      if (i < fade) { const x = i / fade; v = v * Math.sqrt(x) + raw[len + i] * Math.sqrt(1 - x); }
      data[i] = v * norm;
    }
    return buf;
  }

  /** Stop the bed's oscillators. Only called once it has faded to silence. */
  private dropAmbience() {
    const a = this.amb;
    if (!a) return;
    this.amb = null;
    for (const s of a.sources) { try { s.stop(); } catch { /* already stopped */ } s.disconnect(); }
    a.bus.disconnect();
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

/** The parts of the ambient bed that setMood steers, and the mood it was last given. */
interface Ambience {
  bus: GainNode;
  humFilter: BiquadFilterNode;
  humLevel: GainNode;
  droneLevel: GainNode;
  pulseRate: OscillatorNode;
  pulseDepth: GainNode;
  partialLevel: GainNode;
  sources: AudioScheduledSourceNode[];
  playing: boolean;
  paused: boolean;
  tension: number;
  share: number;
  /** Audio-clock time after which a stopped bed is inaudible and can be torn down. */
  silentAt: number;
}

/** Clamp to 0..1; anything that is not a number counts as 0. */
function clamp01(v: number) { return v > 0 ? (v < 1 ? v : 1) : 0; }

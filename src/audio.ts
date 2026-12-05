// All sounds and music are synthesized at runtime with WebAudio: no audio files,
// no licensing issues, tiny app size.

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

interface ToneOpts {
  type?: OscillatorType;
  freq: number;
  freqEnd?: number;
  glide?: number;
  dur: number;
  gain?: number;
  attack?: number;
  when?: number;
  dest?: AudioNode;
  detune?: number;
  lp?: number;
  wet?: number;
}

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private verb!: ConvolverNode;
  private verbIn!: GainNode;
  private noiseBuf!: AudioBuffer;
  sfxOn = true;
  musicOn = true;
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step16 = 0;
  private musicPlaying = false;
  private lastPlay: Record<string, number> = {};
  intensity = 0;
  quiet = false;

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC({ latencyHint: 'interactive' });
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = 0.9;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(c.destination);
      this.sfxBus = c.createGain();
      this.sfxBus.gain.value = this.sfxOn ? 1 : 0;
      this.sfxBus.connect(this.master);
      this.musicBus = c.createGain();
      this.musicBus.gain.value = this.musicOn ? 0.42 : 0;
      this.musicBus.connect(this.master);
      this.verb = c.createConvolver();
      this.verb.buffer = this.impulse(2.2);
      this.verbIn = c.createGain();
      this.verbIn.gain.value = 0.35;
      this.verbIn.connect(this.verb).connect(this.master);
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.musicOn && !this.musicPlaying) this.startMusic();
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setSfx(on: boolean) {
    this.sfxOn = on;
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
  }
  setMusic(on: boolean) {
    this.musicOn = on;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(on ? 0.42 : 0, this.ctx.currentTime, 0.2);
    if (on && !this.musicPlaying) this.startMusic();
  }

  private impulse(sec: number) {
    const c = this.ctx!;
    const len = Math.floor(c.sampleRate * sec);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    return buf;
  }

  private throttle(key: string, ms: number) {
    const now = performance.now();
    if ((this.lastPlay[key] ?? 0) + ms > now) return false;
    this.lastPlay[key] = now;
    return true;
  }

  private tone(o: ToneOpts) {
    const c = this.ctx;
    if (!c) return;
    const t = o.when ?? c.currentTime;
    const osc = c.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.freq, t);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t + (o.glide ?? o.dur));
    if (o.detune) osc.detune.value = o.detune;
    const g = c.createGain();
    const peak = o.gain ?? 0.2;
    const a = o.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.dur);
    let node: AudioNode = osc;
    if (o.lp) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      node.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(o.dest ?? this.sfxBus);
    if (o.wet) {
      const w = c.createGain();
      w.gain.value = o.wet;
      g.connect(w).connect(this.verbIn);
    }
    osc.start(t);
    osc.stop(t + a + o.dur + 0.05);
  }

  private noise(dur: number, gain: number, type: BiquadFilterType, f0: number, f1: number, q = 1, when?: number, dest?: AudioNode) {
    const c = this.ctx;
    if (!c) return;
    const t = when ?? c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest ?? this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  // ---------- SFX ----------
  click() {
    this.tone({ freq: 1250, freqEnd: 900, dur: 0.05, gain: 0.12 });
  }
  drop() {
    if (this.quiet) return;
    this.tone({ freq: 380, freqEnd: 760, dur: 0.09, glide: 0.07, gain: 0.18 });
  }
  plop(size: number) {
    if (this.quiet) return;
    if (!this.throttle('plop', 40)) return;
    const f = 340 / Math.sqrt(Math.max(1, size)) + 90;
    this.tone({ freq: f * 1.9, freqEnd: f, dur: 0.13, glide: 0.06, gain: 0.22 });
    this.noise(0.08, 0.08, 'lowpass', 900, 200);
  }
  merge(size: number, combo: number) {
    if (this.quiet) return;
    if (!this.throttle('merge', 30)) return;
    const idx = Math.min(PENTA.length - 1, Math.max(0, combo - 1));
    const base = 72 - Math.min(14, Math.round(Math.log2(size) * 4));
    const f = midi(base + PENTA[idx]);
    this.tone({ freq: f * 0.6, freqEnd: f, glide: 0.05, dur: 0.22, gain: 0.22, wet: 0.25 });
    this.tone({ type: 'triangle', freq: f * 2, dur: 0.12, gain: 0.05, when: (this.ctx?.currentTime ?? 0) + 0.02, wet: 0.4 });
    this.noise(0.1, 0.05, 'bandpass', 1400, 500, 2);
  }
  mix() {
    if (this.quiet) return;
    if (!this.throttle('mix', 60)) return;
    this.noise(0.32, 0.1, 'bandpass', 500, 2600, 4);
    const t = this.ctx?.currentTime ?? 0;
    this.tone({ type: 'triangle', freq: midi(79), dur: 0.25, gain: 0.07, when: t + 0.08, wet: 0.5 });
    this.tone({ type: 'triangle', freq: midi(84), dur: 0.3, gain: 0.07, when: t + 0.16, wet: 0.5 });
  }
  order() {
    if (this.quiet) return;
    const t = this.ctx?.currentTime ?? 0;
    this.noise(0.35, 0.14, 'bandpass', 1800, 260, 3);
    [72, 76, 79, 84].forEach((n, i) =>
      this.tone({ type: 'triangle', freq: midi(n + 12), dur: 0.22, gain: 0.09, when: t + 0.28 + i * 0.07, wet: 0.45 }),
    );
  }
  coin() {
    if (this.quiet) return;
    const t = this.ctx?.currentTime ?? 0;
    this.tone({ type: 'square', freq: midi(88), dur: 0.06, gain: 0.04, lp: 4000, when: t });
    this.tone({ type: 'square', freq: midi(95), dur: 0.16, gain: 0.04, lp: 4000, when: t + 0.06 });
  }
  jumbo() {
    if (this.quiet) return;
    const t = this.ctx?.currentTime ?? 0;
    this.tone({ freq: 140, freqEnd: 45, dur: 0.6, gain: 0.35 });
    [60, 64, 67, 72, 76, 79, 84].forEach((n, i) =>
      this.tone({ type: 'triangle', freq: midi(n + 12), dur: 0.35, gain: 0.08, when: t + i * 0.06, wet: 0.6 }),
    );
  }
  newColor() {
    if (this.quiet) return;
    const t = this.ctx?.currentTime ?? 0;
    [67, 71, 74, 79, 83, 86].forEach((n, i) =>
      this.tone({ freq: midi(n + 12), dur: 0.4, gain: 0.07, when: t + i * 0.05, wet: 0.8 }),
    );
  }
  levelUp() {
    if (this.quiet) return;
    const t = this.ctx?.currentTime ?? 0;
    [[60, 0], [64, 0.1], [67, 0.2], [72, 0.3], [67, 0.42], [72, 0.5]].forEach(([n, d]) => {
      this.tone({ type: 'triangle', freq: midi(n + 12), dur: 0.25, gain: 0.1, when: t + d, wet: 0.4 });
      this.tone({ type: 'square', freq: midi(n), dur: 0.2, gain: 0.025, lp: 1800, when: t + d });
    });
  }
  danger() {
    if (this.quiet) return;
    if (!this.throttle('danger', 480)) return;
    const t = this.ctx?.currentTime ?? 0;
    this.tone({ type: 'square', freq: 880, dur: 0.08, gain: 0.05, lp: 2400, when: t });
    this.tone({ type: 'square', freq: 660, dur: 0.1, gain: 0.05, lp: 2400, when: t + 0.12 });
  }
  pop() {
    if (this.quiet) return;
    if (!this.throttle('pop', 35)) return;
    this.tone({ freq: 500 + Math.random() * 500, freqEnd: 180, dur: 0.1, gain: 0.14 });
  }
  gameOver() {
    if (this.quiet) return;
    const t = this.ctx?.currentTime ?? 0;
    [72, 67, 64, 60, 55].forEach((n, i) =>
      this.tone({ type: 'triangle', freq: midi(n), dur: 0.3, gain: 0.1, when: t + i * 0.13, wet: 0.5 }),
    );
  }
  water() {
    if (this.quiet) return;
    this.noise(0.4, 0.18, 'highpass', 3000, 800, 0.7);
    this.tone({ freq: 900, freqEnd: 300, dur: 0.18, gain: 0.1 });
  }
  rainbow() {
    if (this.quiet) return;
    const t = this.ctx?.currentTime ?? 0;
    for (let i = 0; i < 10; i++) this.tone({ freq: midi(72 + PENTA[i]), dur: 0.2, gain: 0.05, when: t + i * 0.035, wet: 0.7 });
  }
  whoosh() {
    if (this.quiet) return;
    this.noise(0.25, 0.08, 'bandpass', 300, 1800, 1.2);
  }

  // ---------- generative music ----------
  private startMusic() {
    if (!this.ctx || this.musicPlaying) return;
    this.musicPlaying = true;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.step16 = 0;
    this.musicTimer = window.setInterval(() => this.schedule(), 30);
  }

  stopMusic() {
    if (this.musicTimer !== null) clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.musicPlaying = false;
  }

  private schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const bpm = 98;
    const s16 = 60 / bpm / 4;
    // C, Am, F, G (Maj7-ish voicings) - warm, happy, loops forever
    const chords = [
      [48, 55, 59, 64, 67],
      [45, 52, 55, 60, 64],
      [41, 48, 52, 57, 60],
      [43, 50, 55, 59, 62],
    ];
    while (this.nextNoteTime < c.currentTime + 0.15) {
      const t = this.nextNoteTime;
      const st = this.step16;
      const bar = Math.floor(st / 16);
      const chord = chords[Math.floor(bar / 2) % 4];
      const inBar = st % 16;
      const dest = this.musicBus;
      if (inBar === 0 && bar % 2 === 0) {
        for (const n of chord.slice(1, 4)) {
          this.tone({ type: 'triangle', freq: midi(n), dur: 3.6, attack: 0.5, gain: 0.03, when: t, dest, lp: 1100, wet: 0.5 });
          this.tone({ type: 'sine', freq: midi(n + 12), dur: 3.2, attack: 0.7, gain: 0.012, when: t, dest, detune: 8 });
        }
      }
      if (inBar === 0 || inBar === 8 || (inBar === 14 && Math.random() < 0.4)) {
        this.tone({ type: 'sine', freq: midi(chord[0] - 12), dur: 0.42, gain: 0.11, when: t, dest, lp: 400 });
      }
      if (inBar % 2 === 0) {
        const pat = [1, 0, 0.6, 0.3, 0.9, 0.2, 0.7, 0.45];
        if (Math.random() < pat[inBar / 2] * (0.55 + this.intensity * 0.45)) {
          const n = chord[1 + Math.floor(Math.random() * 4)] + 24;
          this.tone({ type: 'sine', freq: midi(n), dur: 0.28, gain: 0.05, when: t, dest, wet: 0.35 });
          this.tone({ type: 'sine', freq: midi(n) * 4.01, dur: 0.05, gain: 0.012, when: t, dest });
        }
      }
      if (inBar % 4 === 2) this.noise(0.035, 0.018, 'highpass', 8000, 7000, 0.8, t, dest);
      if ((inBar === 4 || inBar === 12) && this.intensity > 0.3) this.noise(0.08, 0.03, 'bandpass', 1800, 900, 1, t, dest);
      this.nextNoteTime += s16;
      this.step16++;
    }
  }
}

export const audio = new AudioEngine();

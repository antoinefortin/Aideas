// Procedural sound: rolling rumble, jump, landing, gems, checkpoints,
// bounce pads, bumpers, falling and the level-complete fanfare.

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];

export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  start() {
    if (this.ctx) return this.ctx.resume();
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(ctx.destination);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; // brown-ish noise
      d[i] = last * 6;
    }
    this.noise = buf;
    // Rolling loop
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    this.rollFilter = ctx.createBiquadFilter();
    this.rollFilter.type = 'lowpass';
    this.rollFilter.frequency.value = 300;
    this.rollGain = ctx.createGain();
    this.rollGain.gain.value = 0;
    src.connect(this.rollFilter).connect(this.rollGain).connect(this.master);
    src.start();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.55 : 0;
  }

  roll(speed, grounded) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = grounded ? Math.min(0.5, speed / 14) * 0.9 : 0;
    this.rollGain.gain.setTargetAtTime(g, t, 0.05);
    this.rollFilter.frequency.setTargetAtTime(160 + speed * 55, t, 0.05);
  }

  #tone(type, f0, f1, dur, level, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  #noise(dur, f, level, type = 'lowpass') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const fl = this.ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  jump() {
    this.#tone('sine', 280, 620, 0.14, 0.22);
  }
  land(s) {
    this.#noise(0.18, 260, Math.min(0.9, s / 14));
    this.#tone('sine', 110, 55, 0.12, Math.min(0.4, s / 30));
  }
  gem(i = 0) {
    const n = PENTA[i % PENTA.length];
    const f = 660 * Math.pow(2, n / 12);
    this.#tone('triangle', f, 0, 0.25, 0.16);
    this.#tone('sine', f * 2, 0, 0.35, 0.07, 0.05);
  }
  checkpoint() {
    [0, 4, 7, 12].forEach((n, i) => this.#tone('triangle', 440 * Math.pow(2, n / 12), 0, 0.3, 0.14, i * 0.07));
  }
  bounce() {
    this.#tone('sine', 140, 700, 0.35, 0.3);
  }
  bumper() {
    this.#tone('square', 880, 440, 0.1, 0.08);
  }
  fall() {
    this.#tone('sawtooth', 500, 70, 0.7, 0.07);
  }
  goal() {
    [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.#tone('triangle', 392 * Math.pow(2, n / 12), 0, 0.45, 0.13, i * 0.08));
  }
}

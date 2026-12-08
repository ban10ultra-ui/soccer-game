// GOAL RUSH sound: every noise is synthesized with WebAudio — whistle, boot on ball,
// the ping of a post and a living crowd bed that swells when the ball crosses the line.
// No audio files, nothing loaded. The context starts on the first user gesture.

export class SoundKit {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
    this.crowdFilter = null;
    this.excitement = 0; // 0 calm .. 1 roaring, decays back to a murmur
  }

  /** Create the context on a user gesture (browser autoplay rules). Safe to call often. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.startCrowd();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.9;
  }

  /** Looping filtered noise: the stadium murmur under everything else. */
  startCrowd() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03; // brownish, crowd-like
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    this.crowdFilter = ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = 700;
    this.crowdFilter.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.05;
    src.connect(this.crowdFilter).connect(this.crowdGain).connect(this.master);
    src.start();
  }

  /** Called every frame: excitement fades, the crowd bed follows it. */
  update(dt) {
    this.excitement = Math.max(0, this.excitement - dt * 0.22);
    if (!this.crowdGain) return;
    const t = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(0.05 + this.excitement * 0.30, t, 0.12);
    this.crowdFilter.frequency.setTargetAtTime(700 + this.excitement * 900, t, 0.2);
  }

  cheer(strength = 1) {
    this.excitement = Math.min(1, this.excitement + strength);
  }

  tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noiseBurst(dur, { gain = 0.2, freq = 1200, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  whistle(long = false) {
    const dur = long ? 0.85 : 0.28;
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2350, t0);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 38;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain).connect(osc.frequency);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.10, t0 + 0.03);
    g.gain.setValueAtTime(0.10, t0 + dur - 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    lfo.start(t0);
    osc.stop(t0 + dur + 0.02);
    lfo.stop(t0 + dur + 0.02);
  }

  kick(power = 0.5) {
    this.tone(120 + power * 60, 0.13, { type: 'sine', gain: 0.35 + power * 0.3, slideTo: 55 });
    this.noiseBurst(0.05, { gain: 0.10 + power * 0.12, freq: 900 });
  }

  passBall() {
    this.tone(150, 0.09, { type: 'sine', gain: 0.22, slideTo: 80 });
  }

  tackle() {
    this.noiseBurst(0.09, { gain: 0.16, freq: 500 });
    this.tone(90, 0.1, { type: 'triangle', gain: 0.2, slideTo: 50 });
  }

  postPing() {
    this.tone(1720, 0.5, { type: 'triangle', gain: 0.16 });
    this.tone(2580, 0.32, { type: 'sine', gain: 0.08 });
    this.cheer(0.45);
  }

  save() {
    this.noiseBurst(0.07, { gain: 0.18, freq: 700 });
    this.cheer(0.5);
  }

  goalRoar() {
    this.cheer(1);
    this.whistle(false);
    this.noiseBurst(0.7, { gain: 0.22, freq: 2400 });
    this.tone(523, 0.16, { type: 'triangle', gain: 0.10 });
    this.tone(659, 0.16, { type: 'triangle', gain: 0.10, delay: 0.12 });
    this.tone(784, 0.3, { type: 'triangle', gain: 0.12, delay: 0.24 });
  }

  ooh() {
    this.cheer(0.35);
    this.tone(420, 0.35, { type: 'sine', gain: 0.05, slideTo: 300 });
  }

  click() {
    this.tone(880, 0.06, { type: 'triangle', gain: 0.10 });
  }
}

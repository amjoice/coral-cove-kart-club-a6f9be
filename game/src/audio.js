// audio.js — all sound is synthesized with WebAudio: a steel-drum style
// island loop, engine hum, and one-shot effects. No audio files.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = 0;
    this.step = 0;
    this.engineOsc = null;
    this.engineGain = null;
  }

  // Browsers require a user gesture; the menu click / first key calls this.
  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startEngine();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.2, when = 0, slideTo = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, vol = 0.15, when = 0, freq = 1200) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
  }

  startEngine() {
    if (!this.ctx) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  // Engine pitch follows speed; called every frame while racing.
  engine(speedFrac, boosting) {
    if (!this.ctx || !this.engineOsc) return;
    const target = 55 + speedFrac * 165 + (boosting ? 40 : 0);
    this.engineOsc.frequency.setTargetAtTime(target, this.ctx.currentTime, 0.06);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.028 + speedFrac * 0.03, this.ctx.currentTime, 0.1);
  }

  // Cheerful C-major island loop: plucked melody over a soft bass.
  updateMusic(dt, racing) {
    if (!this.ctx || this.muted || !racing) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.21;
    const melody = [523, 587, 659, 784, 659, 587, 523, 587, 440, 523, 587, 659, 587, 523, 440, 392];
    const bass = [131, 98, 110, 98];
    const note = melody[this.step % melody.length];
    this.tone(note, 0.34, 'triangle', 0.11);
    this.tone(note * 2, 0.16, 'sine', 0.035);
    if (this.step % 4 === 0) this.tone(bass[(this.step / 4) % bass.length], 0.8, 'sine', 0.16);
    if (this.step % 2 === 1) this.noise(0.05, 0.03, 0, 6000);
    this.step++;
  }

  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.55 : 0.22, 'square', 0.14); }
  pickup() { this.tone(740, 0.12, 'sine', 0.18); this.tone(1108, 0.2, 'sine', 0.18, 0.09); }
  rouletteTick() { this.tone(990, 0.05, 'square', 0.06); }
  boost() { this.noise(0.55, 0.22, 0, 900); this.tone(300, 0.5, 'sawtooth', 0.07, 0, 900); }
  driftSpark() { this.noise(0.08, 0.05, 0, 3800); }
  shellLaunch() { this.tone(500, 0.35, 'square', 0.1, 0, 1400); }
  bananaDrop() { this.tone(700, 0.25, 'sine', 0.14, 0, 240); }
  shieldUp() { this.tone(620, 0.3, 'sine', 0.14, 0, 1240); }
  storm() { this.noise(0.7, 0.3, 0, 300); this.tone(140, 0.7, 'sawtooth', 0.12, 0, 60); }
  hit() { this.noise(0.3, 0.28, 0, 700); this.tone(220, 0.4, 'square', 0.12, 0, 90); }
  blocked() { this.tone(1046, 0.25, 'sine', 0.16); }
  bump() { this.noise(0.12, 0.16, 0, 500); }
  lapJingle(finalLap) {
    const base = finalLap ? [659, 784, 988, 1319] : [523, 659, 784];
    base.forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.16, i * 0.11));
  }
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.18, i * 0.16));
  }
}

// audio.js — every sound is synthesized with WebAudio. No audio files, no network.
// One job: kick thump, whistle, crowd roar, UI clicks, goal eruption.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
  }
  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  tone(freq, dur, type, vol, slideTo) {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol, lowpass) {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = lowpass || 1200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  }
  kick(power) { this.tone(150, 0.12, 'sine', 0.5 * power, 55); this.noise(0.06, 0.25 * power, 900); }
  pass() { this.tone(220, 0.07, 'triangle', 0.25, 140); }
  whistle(long) {
    this.tone(2350, long ? 0.7 : 0.22, 'square', 0.12);
    this.tone(2450, long ? 0.7 : 0.22, 'square', 0.08);
  }
  click() { this.tone(660, 0.05, 'square', 0.12); }
  bounce() { this.tone(95, 0.08, 'sine', 0.22, 60); }
  goalCheer() {
    this.noise(1.6, 0.5, 2600);
    this.tone(523, 0.5, 'triangle', 0.2, 784);
    this.tone(659, 0.5, 'triangle', 0.18, 988);
    setTimeout(() => this.whistle(false), 900);
  }
  stormRumble() { this.noise(1.2, 0.2, 320); }
}

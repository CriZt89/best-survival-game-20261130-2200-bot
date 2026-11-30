// audio.js — tiny synthesized sound effects (WebAudio, no assets).
// Every sound is generated, so the game loads nothing over the network.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(t0); osc.stop(t0 + dur);
  }

  play(name) {
    this.ensure();
    if (!this.ctx) return;
    switch (name) {
      case 'chop': this.tone(180, 0.09, 'square', 0.08, 90); break;
      case 'pickup': this.tone(660, 0.1, 'sine', 0.1, 990); break;
      case 'swing': this.tone(300, 0.12, 'sawtooth', 0.05, 140); break;
      case 'hit': this.tone(140, 0.12, 'square', 0.12, 70); break;
      case 'hurt': this.tone(220, 0.25, 'sawtooth', 0.14, 60); break;
      case 'eat': this.tone(520, 0.08, 'sine', 0.09); setTimeout(() => this.tone(700, 0.09, 'sine', 0.09), 90); break;
      case 'craft': this.tone(440, 0.1, 'triangle', 0.1); setTimeout(() => this.tone(587, 0.12, 'triangle', 0.1), 100); break;
      case 'cook': this.tone(330, 0.15, 'sine', 0.09, 495); break;
      case 'howl': this.tone(520, 0.9, 'sine', 0.07, 780); setTimeout(() => this.tone(780, 0.7, 'sine', 0.05, 520), 350); break;
      case 'wolfDown': this.tone(300, 0.2, 'square', 0.08, 90); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.25, 'triangle', 0.11), i * 140)); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'sine', 0.1), i * 180)); break;
      default: break;
    }
  }
}

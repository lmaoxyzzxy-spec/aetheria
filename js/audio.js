'use strict';
/* ===== BỘ TỔNG HỢP NHẠC NỀN GIAO HƯỞNG NHẸ & SFX NGUYÊN TỐ ===== */
const SCALES = {
  meadow: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25], // C major pentatonic breezy
  city: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99],   // D major warm harp
  crag: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],     // Eastern pentatonic
  snow: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 739.99],   // Crystalline alpine
  void: [146.83, 174.61, 196.0, 207.65, 220.0, 261.63, 293.66, 329.63],    // Dramatic minor
  boss: [130.81, 155.56, 174.61, 196.0, 207.65, 261.63, 311.13, 392.0],    // Epic boss theme
};

class SoundEngine {
  constructor() { this.ctx = null; this.muted = false; this.mode = ''; this.timer = null; this.step = 0; this.vol = { mus: 0.35, sfx: 0.55 }; }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
    this.musGain = this.ctx.createGain(); this.musGain.gain.value = this.vol.mus; this.musGain.connect(this.master);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = this.vol.sfx; this.sfxGain.connect(this.master);
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 1; return this.muted; }
  setVol(k, v) { this.vol[k] = v; if (k === 'mus' && this.musGain) this.musGain.gain.value = v; if (k === 'sfx' && this.sfxGain) this.sfxGain.gain.value = v; }
  tone(freq, dur, type = 'sine', gain = 0.14, dest = null, delay = 0, slide = 0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g); g.connect(dest || this.sfxGain);
    osc.start(now); osc.stop(now + dur + 0.04);
  }
  music(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    const sc = SCALES[mode] || SCALES.meadow;
    const tempo = mode === 'boss' ? 280 : mode === 'void' ? 520 : mode === 'snow' ? 680 : 460;
    const arp = mode === 'boss' ? [0, 3, 4, 2, 0, 5, 4, 1] : [0, 2, 4, 5, 4, 2, 3, 1];
    this.timer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
      const i = this.step++;
      const note = sc[(arp[i % arp.length] + (Math.floor(i / 8) % 2 ? 1 : 0)) % sc.length];
      if (mode === 'boss') {
        this.tone(note * 0.5, 0.34, 'sawtooth', 0.055, this.musGain);
        if (i % 2 === 0) this.tone(note * 2, 0.25, 'triangle', 0.05, this.musGain);
      } else if (mode === 'snow') {
        this.tone(note * 2, 1.35, 'sine', 0.05, this.musGain);
        if (i % 4 === 0) this.tone(sc[0] * 0.5, 2.2, 'triangle', 0.045, this.musGain);
      } else {
        this.tone(note, 0.95, 'triangle', 0.06, this.musGain);
        if (i % 4 === 0) this.tone(sc[(Math.floor(i / 8) * 2) % sc.length] * 0.5, 1.7, 'sine', 0.065, this.musGain);
        if (i % 8 === 3) this.tone(note * 2, 1.1, 'sine', 0.036, this.musGain, 0.06);
      }
    }, tempo);
  }
  play(name) {
    if (!this.ctx || this.muted) return;
    this.resume();
    switch (name) {
      case 'jump': this.tone(240, 0.14, 'sine', 0.12, null, 0, 260); break;
      case 'glide': this.tone(520, 0.24, 'triangle', 0.09, null, 0, 220); this.tone(780, 0.3, 'sine', 0.07, null, 0.06, 160); break;
      case 'dash': this.tone(360, 0.12, 'triangle', 0.1, null, 0, -140); break;
      case 'hit': this.tone(170, 0.09, 'sawtooth', 0.12, null, 0, -60); break;
      case 'switch': this.tone(523, 0.12, 'sine', 0.08); this.tone(784, 0.14, 'sine', 0.06, null, 0.04); break;
      case 'anemo': this.tone(420, 0.35, 'triangle', 0.1, null, 0, 380); this.tone(660, 0.3, 'sine', 0.08, null, 0.05, 220); break;
      case 'pyro': this.tone(160, 0.3, 'sawtooth', 0.13, null, 0, -50); this.tone(290, 0.24, 'square', 0.07, null, 0.04, 140); break;
      case 'cryo': this.tone(1046, 0.24, 'sine', 0.09, null, 0, 220); this.tone(1318, 0.28, 'triangle', 0.07, null, 0.05); break;
      case 'electro': this.tone(580, 0.14, 'sawtooth', 0.1, null, 0, -280); this.tone(880, 0.12, 'square', 0.06, null, 0.05, -340); break;
      case 'react': this.tone(523, 0.18, 'triangle', 0.12); this.tone(659, 0.22, 'triangle', 0.1, null, 0.05); this.tone(1046, 0.3, 'sine', 0.1, null, 0.1); break;
      case 'orb': [523, 659, 784, 1046].forEach((f, idx) => this.tone(f, 0.36, 'sine', 0.1, null, idx * 0.065)); break;
      case 'chest': [392, 523, 659, 784, 1046].forEach((f, idx) => this.tone(f, 0.42, 'triangle', 0.11, null, idx * 0.08)); break;
      case 'teleport': this.tone(330, 0.45, 'sine', 0.12, null, 0, 660); this.tone(660, 0.45, 'triangle', 0.08, null, 0.08, 440); break;
      case 'heal': [440, 554, 659, 880].forEach((f, idx) => this.tone(f, 0.4, 'sine', 0.09, null, idx * 0.07)); break;
      case 'wish3': this.tone(523, 0.45, 'sine', 0.11); this.tone(659, 0.45, 'sine', 0.09, null, 0.09); break;
      case 'wish4': [523, 659, 784, 988].forEach((f, idx) => this.tone(f, 0.5, 'triangle', 0.12, null, idx * 0.08)); break;
      case 'wish5': [523, 659, 784, 1046, 1318].forEach((f, idx) => this.tone(f, 0.65, 'sine', 0.13, null, idx * 0.09)); break;
      case 'cook': this.tone(587, 0.15, 'triangle', 0.1); this.tone(880, 0.28, 'sine', 0.1, null, 0.12); break;
      case 'ui': this.tone(680, 0.07, 'sine', 0.07); break;
    }
  }
}
export const SFX = new SoundEngine();

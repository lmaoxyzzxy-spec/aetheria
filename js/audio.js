'use strict';
/* ===== BỘ TỔNG HỢP NHẠC NỀN GIAO HƯỞNG CÓ VANG ÂM & SFX CHIẾN ĐẤU ĐIỆN ẢNH ===== */
const SCALES = {
  meadow: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25], // C major pentatonic breezy harp
  city:   [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99], // D major warm lute/celesta
  crag:   [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],   // Liyue eastern pentatonic
  snow:   [246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 739.99], // Dragonspine crystalline
  void:   [146.83, 174.61, 196.0, 207.65, 220.0, 261.63, 293.66, 329.63],  // Dramatic minor
  boss:   [130.81, 155.56, 174.61, 196.0, 207.65, 261.63, 311.13, 392.0],  // Epic Dvalos orchestral
};

class SoundEngine {
  constructor() {
    this.ctx = null; this.muted = false; this.mode = ''; this.timer = null; this.step = 0;
    this.vol = { mus: 0.34, sfx: 0.56 }; this.noiseBuf = null;
  }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
    this.musGain = this.ctx.createGain(); this.musGain.gain.value = this.vol.mus; this.musGain.connect(this.master);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = this.vol.sfx; this.sfxGain.connect(this.master);
    // Warm cathedral echo bus for lush Genshin harp/celesta & resonant combat reverb!
    const delay = this.ctx.createDelay(0.6); delay.delayTime.value = 0.28;
    const fb = this.ctx.createGain(); fb.gain.value = 0.34;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(this.master);
    this.revSend = this.ctx.createGain(); this.revSend.gain.value = 0.26;
    this.revSend.connect(delay);
    this.musGain.connect(this.revSend);
    // Pre-generate crisp white noise buffer for wind, flames, thunder & blade whoosh
    const len = this.ctx.sampleRate * 1.2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 1; return this.muted; }
  setVol(k, v) { this.vol[k] = v; if (k === 'mus' && this.musGain) this.musGain.gain.value = v; if (k === 'sfx' && this.sfxGain) this.sfxGain.gain.value = v; }

  tone(freq, dur, type = 'sine', gain = 0.14, dest = null, delay = 0, slide = 0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(36, freq + slide), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.016);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g); g.connect(dest || this.sfxGain);
    osc.start(now); osc.stop(now + dur + 0.04);
  }
  noise(dur, fStart, fEnd, gain = 0.14, q = 2.0, type = 'bandpass', delay = 0) {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter(); flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(fStart, now);
    flt.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd), now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt); flt.connect(g); g.connect(this.sfxGain);
    src.start(now); src.stop(now + dur + 0.04);
  }

  music(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    const sc = SCALES[mode] || SCALES.meadow;
    const tempo = mode === 'boss' ? 270 : mode === 'void' ? 500 : mode === 'snow' ? 660 : 450;
    const arp = mode === 'boss' ? [0, 3, 4, 2, 0, 5, 4, 1] : [0, 2, 4, 5, 7, 5, 4, 2];
    this.timer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
      const i = this.step++;
      const bar = Math.floor(i / 8) % 4;
      const rootShift = [0, 2, 3, 1][bar];
      const note = sc[(arp[i % arp.length] + rootShift) % sc.length];
      if (mode === 'boss') {
        this.tone(note * 0.5, 0.34, 'sawtooth', 0.055, this.musGain);
        if (i % 2 === 0) this.tone(note * 2, 0.28, 'triangle', 0.048, this.musGain);
        if (i % 4 === 0) this.tone(65, 0.22, 'sine', 0.09, this.musGain, 0, -25);
      } else if (mode === 'snow') {
        this.tone(note * 2, 1.5, 'sine', 0.048, this.musGain);
        if (i % 4 === 0) this.tone(sc[rootShift % sc.length] * 0.5, 2.4, 'triangle', 0.042, this.musGain);
      } else {
        // Harp pluck + gentle warm string pad + high celesta shimmer
        this.tone(note, 1.05, 'triangle', 0.056, this.musGain);
        if (i % 4 === 0) {
          const bass = sc[rootShift % sc.length] * 0.5;
          this.tone(bass, 2.1, 'sine', 0.062, this.musGain);
          this.tone(bass * 1.5, 1.9, 'sine', 0.032, this.musGain, 0.04);
        }
        if (i % 8 === 3 || i % 8 === 6) this.tone(note * 2, 1.25, 'sine', 0.032, this.musGain, 0.05);
      }
    }, tempo);
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    this.resume();
    switch (name) {
      case 'jump': this.tone(260, 0.14, 'sine', 0.11, null, 0, 280); this.noise(0.11, 900, 2400, 0.05, 1.5); break;
      case 'glide': this.noise(0.32, 600, 2200, 0.09, 1.4); this.tone(520, 0.26, 'triangle', 0.08, null, 0, 240); this.tone(780, 0.32, 'sine', 0.07, null, 0.06, 160); break;
      case 'dash': this.noise(0.18, 1800, 420, 0.14, 1.6); this.tone(360, 0.12, 'triangle', 0.09, null, 0, -160); break;
      case 'dodge':
        // Shimmering Perfect Dodge slow-mo time-warp + angelic chime!
        this.noise(0.38, 3600, 480, 0.16, 2.4);
        this.tone(180, 0.34, 'sine', 0.18, null, 0, -120);
        [880, 1174, 1568, 2093].forEach((f, idx) => this.tone(f, 0.55, 'sine', 0.09, this.revSend, idx * 0.045));
        break;
      case 'block':
        // Crisp steel-on-shield guard thud!
        this.noise(0.11, 2200, 620, 0.16, 2.5);
        this.tone(240, 0.14, 'triangle', 0.16, null, 0, -110);
        this.tone(680, 0.11, 'sine', 0.09, null, 0, -180);
        break;
      case 'parry':
        // Iconic Sekiro / Genshin metallic katana PERFECT PARRY ring!
        this.noise(0.16, 5200, 1400, 0.18, 3.2);
        this.tone(140, 0.28, 'sine', 0.22, null, 0, -80);
        [1046, 1568, 2349, 3136].forEach((f, idx) => this.tone(f, 0.62, 'triangle', 0.11, this.revSend, idx * 0.02));
        break;
      case 'stun':
        // Heavy dizzying concussion boom + descending vertigo chime!
        this.tone(95, 0.45, 'sawtooth', 0.18, null, 0, -52);
        this.noise(0.28, 820, 160, 0.20, 1.4, 'lowpass');
        [587, 466, 370].forEach((f, idx) => this.tone(f, 0.28, 'sine', 0.09, this.revSend, idx * 0.09));
        break;
      case 'guardBreak':
        // Shattering shield crystal break!
        this.noise(0.36, 4800, 320, 0.24, 1.8);
        this.tone(110, 0.42, 'sawtooth', 0.22, null, 0, -68);
        [1318, 988, 659, 440].forEach((f, idx) => this.tone(f, 0.26, 'square', 0.07, this.revSend, idx * 0.04));
        break;
      case 'hit': this.noise(0.09, 2600, 700, 0.14, 2.0); this.tone(165, 0.11, 'sawtooth', 0.12, null, 0, -75); break;
      case 'switch': this.tone(523, 0.13, 'sine', 0.08); this.tone(784, 0.16, 'sine', 0.065, null, 0.04); break;
      case 'anemo': this.noise(0.45, 700, 3200, 0.16, 2.2); this.tone(420, 0.36, 'triangle', 0.10, null, 0, 420); this.tone(660, 0.32, 'sine', 0.08, null, 0.05, 240); break;
      case 'pyro': this.noise(0.48, 950, 180, 0.22, 1.2, 'lowpass'); this.tone(145, 0.36, 'sawtooth', 0.14, null, 0, -65); this.tone(280, 0.26, 'triangle', 0.08, null, 0.03, 140); break;
      case 'cryo': this.noise(0.28, 4800, 1800, 0.11, 4.0); [1046, 1318, 1760].forEach((f, idx) => this.tone(f, 0.32, 'sine', 0.08, this.revSend, idx * 0.035)); break;
      case 'electro': this.noise(0.32, 4200, 260, 0.22, 1.5); this.tone(120, 0.28, 'sine', 0.16, null, 0, -70); this.tone(620, 0.14, 'sawtooth', 0.11, null, 0, -340); break;
      case 'react':
        // Deep cinematic impact sub-drop + crystalline elemental chord!
        this.tone(110, 0.38, 'sine', 0.20, null, 0, -68);
        this.noise(0.26, 2400, 500, 0.12, 1.8);
        [523, 659, 1046].forEach((f, idx) => this.tone(f, 0.34, 'triangle', 0.10, this.revSend, idx * 0.045));
        break;
      case 'orb': [523, 659, 784, 1046].forEach((f, idx) => this.tone(f, 0.42, 'sine', 0.1, this.revSend, idx * 0.065)); break;
      case 'chest': [392, 523, 659, 784, 1046, 1318].forEach((f, idx) => this.tone(f, 0.50, 'triangle', 0.11, this.revSend, idx * 0.07)); break;
      case 'teleport': this.noise(0.45, 500, 3200, 0.10, 1.8); this.tone(330, 0.45, 'sine', 0.12, this.revSend, 0, 660); this.tone(660, 0.45, 'triangle', 0.08, this.revSend, 0.08, 440); break;
      case 'heal': [440, 554, 659, 880].forEach((f, idx) => this.tone(f, 0.46, 'sine', 0.09, this.revSend, idx * 0.07)); break;
      case 'wish3': this.tone(523, 0.45, 'sine', 0.11, this.revSend); this.tone(659, 0.45, 'sine', 0.09, this.revSend, 0.09); break;
      case 'wish4': [523, 659, 784, 988].forEach((f, idx) => this.tone(f, 0.55, 'triangle', 0.12, this.revSend, idx * 0.08)); break;
      case 'wish5': [523, 659, 784, 1046, 1318, 1568].forEach((f, idx) => this.tone(f, 0.75, 'sine', 0.13, this.revSend, idx * 0.085)); break;
      case 'cook': this.tone(587, 0.15, 'triangle', 0.1); this.tone(880, 0.28, 'sine', 0.1, this.revSend, 0.12); break;
      case 'guide': [659, 880, 1175, 1568].forEach((f, idx) => this.tone(f, 0.48, 'sine', 0.085, this.revSend, idx * 0.055)); break;
      case 'finisher':
        this.noise(0.22, 4800, 900, 0.20, 3.0);
        this.tone(95, 0.46, 'sawtooth', 0.22, null, 0, -45);
        [523, 784, 1046, 1568].forEach((f, idx) => this.tone(f, 0.65, 'triangle', 0.12, this.revSend, idx * 0.03));
        break;
      case 'intro':
        this.noise(0.22, 1200, 3600, 0.12, 2.0);
        [659, 988, 1318].forEach((f, idx) => this.tone(f, 0.40, 'sine', 0.10, this.revSend, idx * 0.04));
        break;
      case 'mount':
        this.noise(0.26, 800, 2600, 0.10, 1.8);
        this.tone(392, 0.34, 'triangle', 0.11, this.revSend, 0, 392);
        this.tone(784, 0.36, 'sine', 0.08, this.revSend, 0.06, 260);
        break;
      case 'thunder':
        this.noise(0.65, 920, 140, 0.20, 1.1, 'lowpass');
        this.tone(82, 0.55, 'sawtooth', 0.16, null, 0, -42);
        break;
      case 'phase':
        this.noise(0.42, 1800, 240, 0.22, 1.5);
        this.tone(110, 0.62, 'sawtooth', 0.20, null, 0, -50);
        [220, 261, 311, 440].forEach((f, idx) => this.tone(f, 0.55, 'triangle', 0.10, this.revSend, idx * 0.045));
        break;
      case 'abyss':
        this.tone(146, 0.72, 'sine', 0.18, this.revSend, 0, -30);
        [293, 440, 587, 880].forEach((f, idx) => this.tone(f, 0.68, 'triangle', 0.09, this.revSend, idx * 0.07));
        break;
      case 'ui': this.tone(720, 0.065, 'sine', 0.065); break;
    }
  }
}
export const SFX = new SoundEngine();

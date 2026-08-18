// ---------------------------------------------------------------------------
// Fully procedural WebAudio engine: ambient wind, crickets, and all SFX.
// No audio files — everything is synthesized.
// ---------------------------------------------------------------------------

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambient = null;
    this.windGain = null;
    this.enabled = false;
    this.volume = 0.8;
  }

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      this.master.connect(comp);
      comp.connect(ctx.destination);
      this.enabled = true;
      this._buildAmbient();
    } catch (e) { /* audio unavailable */ }
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  _buildAmbient() {
    const ctx = this.ctx;
    // --- Wind: looped filtered noise, slowly modulated ---
    const wind = ctx.createBufferSource();
    const len = 2 * ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.7;
    wind.buffer = buf;
    wind.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 380;
    lp.Q.value = 0.6;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.05;
    wind.connect(lp); lp.connect(this.windGain); this.windGain.connect(this.master);
    wind.start(); lfo.start();

    // --- Night crickets: chirping scheduler ---
    this.cricketTimer = null;
    this.ambient = { wind, lfo };
  }

  setNight(nightFactor) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.windGain) this.windGain.gain.setTargetAtTime(0.035 + nightFactor * 0.03, t, 0.5);
    // start/stop crickets based on night
    if (nightFactor > 0.5 && !this._crickets) {
      this._crickets = true;
      this._startCrickets();
    } else if (nightFactor <= 0.5 && this._crickets) {
      this._crickets = false;
    }
  }

  _startCrickets() {
    if (!this.ctx || !this._crickets) return;
    const ctx = this.ctx;
    const chirp = () => {
      if (!this._crickets) return;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const f = 3600 + Math.random() * 2400;
        o.type = 'square';
        o.frequency.value = f;
        const now = ctx.currentTime + Math.random() * 0.2;
        const dur = 0.03 + Math.random() * 0.03;
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(0.015, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        o.connect(g); g.connect(this.master);
        o.start(now); o.stop(now + dur + 0.02);
      }
      const next = 0.4 + Math.random() * 1.1;
      this._cricketT = setTimeout(chirp, next * 1000);
    };
    chirp();
  }

  // -------------------------------------------------------------------------
  // SFX helpers
  // -------------------------------------------------------------------------
  _env(gain, t0, a, peak, d, sustain = 0) {
    gain.setValueAtTime(0, t0);
    gain.linearRampToValueAtTime(peak, t0 + a);
    gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain), t0 + a + d);
  }

  _noiseBurst({ dur = 0.3, from = 800, to = 300, type = 'bandpass', Q = 1, vol = 0.2, attack = 0.01, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.ceil(dur * ctx.sampleRate));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = Q;
    f.frequency.setValueAtTime(from, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    const g = ctx.createGain();
    this._env(g, t0, attack, vol, dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  _tone({ freq = 440, dur = 0.2, type = 'sine', vol = 0.15, slide = 0, delay = 0, attack = 0.01 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    const g = ctx.createGain();
    this._env(g, t0, attack, vol, dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  _arp(notes, step = 0.09, type = 'sine', vol = 0.14) {
    notes.forEach((f, i) => this._tone({ freq: f, dur: step * 2.2, type, vol, delay: i * step }));
  }

  // ---- named sounds ----
  jump() { this._noiseBurst({ dur: 0.14, from: 500, to: 900, vol: 0.06 }); }
  land(hard = false) { this._noiseBurst({ dur: hard ? 0.22 : 0.1, from: 300, to: 90, vol: hard ? 0.22 : 0.08 }); }
  footsteps(run) { this._noiseBurst({ dur: 0.06, from: 240, to: 120, vol: run ? 0.05 : 0.028 }); }
  climbGrab() { this._noiseBurst({ dur: 0.08, from: 700, to: 300, Q: 2, vol: 0.06 }); }
  swordSwing(i) { this._noiseBurst({ dur: 0.16, from: 1400 - i * 200, to: 300, vol: 0.16 }); }
  swordHit() { this._noiseBurst({ dur: 0.14, from: 700, to: 150, Q: 3, vol: 0.24 }); this._tone({ freq: 140, dur: 0.1, type: 'square', vol: 0.08 }); }
  arrowShot() { this._noiseBurst({ dur: 0.2, from: 2400, to: 400, Q: 2, vol: 0.13 }); }
  arrowThunk() { this._noiseBurst({ dur: 0.08, from: 500, to: 120, vol: 0.1 }); }
  enemyHit() { this._tone({ freq: 300, slide: -140, dur: 0.14, type: 'sawtooth', vol: 0.12 }); }
  enemyDie() { this._tone({ freq: 240, slide: -180, dur: 0.5, type: 'sawtooth', vol: 0.12 }); this._noiseBurst({ dur: 0.4, from: 900, to: 80, vol: 0.1 }); }
  enemyGrowl() { this._tone({ freq: 110, slide: -40, dur: 0.4, type: 'sawtooth', vol: 0.05 }); }
  hurt() { this._tone({ freq: 220, slide: -90, dur: 0.25, type: 'square', vol: 0.14 }); this._noiseBurst({ dur: 0.2, from: 500, to: 100, vol: 0.12 }); }
  heartPickup() { this._arp([660, 880, 1320], 0.05, 'sine', 0.12); }
  rupee() { this._arp([880, 1320], 0.06, 'triangle', 0.12); }
  korok() { this._arp([784, 988, 1319, 1568], 0.07, 'sine', 0.13); }
  chestOpen() { this._arp([392, 523, 659, 784], 0.09, 'triangle', 0.14); }
  uiClick() { this._tone({ freq: 700, dur: 0.06, type: 'sine', vol: 0.08 }); }
  uiBack() { this._tone({ freq: 400, dur: 0.08, type: 'sine', vol: 0.08 }); }
  bowDraw() { this._noiseBurst({ dur: 0.2, from: 2000, to: 3000, Q: 4, vol: 0.03 }); }
  glideWind() { /* handled by ambient wind gain */ }
  beamCharge(level) { this._tone({ freq: 220 + level * 260, slide: 60, dur: 0.5, type: 'sawtooth', vol: 0.06 }); }
  beamFire() { this._noiseBurst({ dur: 0.8, from: 3200, to: 200, Q: 1.5, vol: 0.2 }); this._tone({ freq: 400, slide: -300, dur: 0.6, type: 'square', vol: 0.08 }); }
  beamHit() { this._noiseBurst({ dur: 0.35, from: 1800, to: 90, Q: 1, vol: 0.25 }); }
  guardianDeath() { this._arp([440, 330, 220, 110], 0.22, 'sawtooth', 0.12); this._noiseBurst({ dur: 1.2, from: 2000, to: 40, vol: 0.25 }); }
  shrineChime() { this._arp([523, 659, 784, 1047, 1319], 0.1, 'sine', 0.13); }
  shrineComplete() { this._arp([523, 659, 784, 1047, 1319, 1568, 2093], 0.13, 'triangle', 0.15); }
  orbCollect() { this._arp([659, 880, 1109, 1319, 1760], 0.11, 'sine', 0.15); }
  upgrade() { this._arp([523, 659, 784, 1047, 784, 1047], 0.15, 'triangle', 0.15); }
  staminaOut() { this._tone({ freq: 520, slide: -220, dur: 0.3, type: 'sine', vol: 0.1 }); }
  waterSplash() { this._noiseBurst({ dur: 0.5, from: 1600, to: 200, Q: 0.8, vol: 0.16 }); }
  swim() { this._noiseBurst({ dur: 0.18, from: 900, to: 300, Q: 2, vol: 0.05 }); }
  menuOpen() { this._arp([523, 659, 784], 0.06, 'triangle', 0.1); }
  gameOver() { this._arp([392, 311, 262, 196, 131], 0.24, 'sawtooth', 0.1); }
  beamWarning() { this._tone({ freq: 900, dur: 0.09, type: 'square', vol: 0.05 }); }
  torchCrackle() { /* ambient fire noise, attached to lights */ }
  dialog() { this._tone({ freq: 950, dur: 0.05, type: 'triangle', vol: 0.05 }); }
  stepRock() { this._noiseBurst({ dur: 0.05, from: 500, to: 200, Q: 2, vol: 0.03 }); }
}

export const audio = new AudioEngine();

// Battle sounds synthesised with WebAudio: no audio files. Starts on the first tap.
export class Sound {
  constructor() { this.ctx = null; this.on = true; this.clashAcc = 0; this.looseT = 0; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.on ? 0.7 : 0;
      this.master.connect(this.ctx.destination);
      const n = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, n, n);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.ambient();
    } catch { this.ctx = null; }
  }
  setOn(on) { this.on = on; if (this.master) this.master.gain.value = on ? 0.7 : 0; }

  burst({ dur = 0.1, type = 'bandpass', f = 2000, q = 4, gain = 0.3, f2 = null, at = 0 }) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + at;
    const src = c.createBufferSource(); src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(fl).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  tone(freqs, dur, gain = 0.12, type = 'sawtooth') {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.08); g.gain.setValueAtTime(gain, t + dur - 0.25); g.gain.linearRampToValueAtTime(0, t + dur);
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1200;
    fl.connect(g).connect(this.master);
    freqs.forEach(([f, start, end]) => {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f, t + start);
      o.connect(fl); o.start(t + start); o.stop(t + (end ?? dur));
    });
  }

  ambient() {
    // soft wind
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 380;
    const g = c.createGain(); g.gain.value = 0.05;
    src.connect(fl).connect(g).connect(this.master); src.start();
  }

  horn(down = false) {
    if (down) this.tone([[220, 0, 0.5], [185, 0.45, 1.3]], 1.3, 0.1);
    else this.tone([[147, 0, 0.6], [220, 0.5, 1.6], [221.5, 0.5, 1.6]], 1.6, 0.11);
  }

  // called every frame with what happened and how loud the fighting is near the camera
  frame(dt, events, melee) {
    if (!this.ctx || !this.on) return;
    this.clashAcc += dt * Math.min(14, melee * 2.2);
    let n = 0;
    while (this.clashAcc > 1 && n < 4) {
      this.clashAcc -= 1; n++;
      this.burst({ dur: 0.07 + Math.random() * 0.08, f: 2400 + Math.random() * 2600, q: 9, gain: 0.08 + Math.random() * 0.07, at: Math.random() * 0.05 });
      if (Math.random() < 0.3) this.burst({ dur: 0.12, type: 'lowpass', f: 400, q: 1, gain: 0.1 });
    }
    this.looseT -= dt;
    for (const e of events) {
      if (e.k === 'loose' && this.looseT <= 0) { this.looseT = 0.25; this.burst({ dur: 0.35, type: 'highpass', f: 1800, f2: 500, q: 0.7, gain: 0.05 }); }
      else if (e.k === 'charge') { this.burst({ dur: e.cav ? 1.4 : 0.8, type: 'lowpass', f: e.cav ? 180 : 260, q: 1, gain: e.cav ? 0.45 : 0.25 }); }
      else if (e.k === 'begin') this.horn();
      else if (e.k === 'rout' || e.k === 'genDead') this.horn(true);
    }
  }
}

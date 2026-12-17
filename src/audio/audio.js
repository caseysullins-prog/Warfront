// Audio + haptics. Every sound is synthesized with WebAudio (noise bursts, filtered booms, tones).
// The AudioContext is created on the first user gesture. Mute is persisted and also silences vibration.
import { G } from '../core/state.js';
import { on, emit } from '../core/bus.js';

const KEY = 'warfront-mute', R = Math.random;
let ac = null, out = null, nb = null, muted = false;
const last = {};
try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { /* storage blocked */ }

export const isMuted = () => muted;
export function setMuted(m) {
  muted = !!m; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { /* ignore */ }
  if (out) out.gain.value = muted ? 0 : 0.8; emit('sound', !muted);
}

function unlock() {
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { ac = new C(); } catch (e) { return; }
    const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
    out = ac.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(comp);
    nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
}

// ---- primitives (t = start time in context seconds) ----
function noise(t, dur, { f = 1000, f2, q = 1, type = 'bandpass', g = 0.4 } = {}) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), gn = ac.createGain();
  s.buffer = nb; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(fl).connect(gn).connect(out); s.start(t, R() * 0.4); s.stop(t + dur + 0.05);
}
function tone(t, dur, f, { type = 'sine', f2, g = 0.25, a = 0.005 } = {}) {
  const o = ac.createOscillator(), gn = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(g, t + a); gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(gn).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
const notes = (t, fs, step, o) => fs.forEach((f, i) => tone(t + i * step, (o && o.len) || step * 1.6, f, o));

const SFX = {
  click: t => tone(t, 0.045, 1100, { type: 'square', f2: 700, g: 0.05 }),
  tick: t => tone(t, 0.03, 1800, { type: 'triangle', g: 0.05 }),
  shot: t => { noise(t, 0.08, { f: 2200, type: 'highpass', g: 0.35 }); tone(t, 0.07, 160, { type: 'square', f2: 60, g: 0.12 }); },
  eshot: t => noise(t, 0.06, { f: 1400, q: 0.7, g: 0.07 }),
  launch: t => { noise(t, 0.18, { f: 600, f2: 200, type: 'lowpass', g: 0.5 }); tone(t, 0.12, 220, { f2: 90, g: 0.2 }); },
  whoosh: t => noise(t, 0.7, { f: 500, f2: 3000, q: 2, g: 0.25 }),
  jet: t => { noise(t, 1.4, { f: 300, f2: 2400, q: 1.5, g: 0.35 }); noise(t + 0.4, 1, { f: 2400, f2: 400, q: 1.5, g: 0.3 }); },
  boom: t => { noise(t, 0.9, { f: 900, f2: 50, type: 'lowpass', g: 0.9 }); tone(t, 0.6, 110, { f2: 32, g: 0.6 }); },
  bigboom: t => { noise(t, 1.6, { f: 1200, f2: 40, type: 'lowpass', g: 1 }); tone(t, 1, 80, { f2: 25, g: 0.8 }); },
  farboom: t => { noise(t, 1.1, { f: 300, f2: 40, type: 'lowpass', g: 0.35 }); tone(t, 0.7, 70, { f2: 30, g: 0.2 }); },
  thud: t => { noise(t, 0.15, { f: 400, f2: 100, type: 'lowpass', g: 0.4 }); tone(t, 0.12, 90, { f2: 50, g: 0.25 }); },
  drum: t => { for (let i = 0; i < 3; i++) { tone(t + i * 0.14, 0.2, 90, { f2: 55, g: 0.4 }); noise(t + i * 0.14, 0.08, { f: 2500, type: 'highpass', g: 0.1 }); } },
  alert: t => { notes(t, [880, 660, 880, 660], 0.15, { type: 'sawtooth', g: 0.08, len: 0.14 }); tone(t, 0.6, 55, { type: 'sawtooth', g: 0.12 }); },
  fanfare: t => { notes(t, [523, 659, 784], 0.13, { type: 'triangle', g: 0.2 }); tone(t + 0.39, 0.9, 1047, { type: 'triangle', g: 0.22 }); tone(t + 0.39, 0.9, 523, { type: 'square', g: 0.05 }); },
  capture: t => { notes(t, [392, 494, 587, 784], 0.09, { type: 'triangle', g: 0.18 }); tone(t, 0.3, 98, { g: 0.3 }); },
  fall: t => { notes(t, [440, 370, 311, 233], 0.2, { type: 'sawtooth', g: 0.1, len: 0.3 }); tone(t, 1.2, 55, { type: 'sawtooth', g: 0.15 }); },
  cash: t => { tone(t, 0.08, 1320, { type: 'square', g: 0.06 }); tone(t + 0.07, 0.25, 1760, { type: 'square', g: 0.06 }); },
  build: t => { for (let i = 0; i < 2; i++) { noise(t + i * 0.16, 0.1, { f: 900, q: 3, g: 0.4 }); tone(t + i * 0.16, 0.1, 220, { type: 'square', g: 0.08 }); } },
  chime: t => notes(t, [988, 1319, 1976], 0.08, { g: 0.15, len: 0.5 }),
  streak: t => notes(t, [660, 880, 1320], 0.06, { type: 'square', g: 0.07, len: 0.12 }),
  win: t => { notes(t, [523, 659, 784, 1047, 784, 1047], 0.12, { type: 'triangle', g: 0.2 }); },
  lose: t => notes(t, [392, 349, 311, 262], 0.25, { type: 'sawtooth', g: 0.09, len: 0.4 }),
};

// Play a sound; gap = minimum seconds between two plays of the same sound (keeps rapid fire sane).
export function sfx(n, gap = 0.03, delay = 0) {
  if (!ac || muted || ac.state !== 'running' || !SFX[n]) return;
  const t = ac.currentTime; if (last[n] && t - last[n] < gap) return; last[n] = t;
  try { SFX[n](t + delay); } catch (e) { /* audio node errors are not worth crashing for */ }
}
let lv = 0;
export function buzz(p) {
  if (muted || !navigator.vibrate) return; const n = performance.now(); if (n - lv < 120) return; lv = n;
  try { navigator.vibrate(p); } catch (e) { /* not allowed */ }
}

export function initAudio() {
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) addEventListener(ev, unlock, { capture: true, passive: true });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.btn,.tab')) sfx('click', 0.04); });
  const mine = k => G.S.r[k] && G.S.r[k].o === 'A';
  on('battle:start', b => { if (b.side === 'E' && mine(b.to)) { sfx('alert', 1); buzz([60, 40, 60]); } else if (b.side === 'A') sfx('drum', 0.5); });
  on('battle:end', () => sfx('farboom', 0.3));
  on('capture', () => { sfx('capture', 0.3); buzz(40); });
  on('fall', k => { if (G.S.r[k] && G.S.r[k].lf !== 'A') return sfx('farboom', 0.2); sfx('fall', 0.5); sfx('farboom', 0.3); buzz([120, 60, 120]); }); // only your losses buzz; rivals' wars are distant booms
  on('promote', () => { sfx('fanfare', 1); buzz([50, 30, 50, 30, 140]); });
  on('buy', () => sfx('cash', 0.1));
  on('build', () => sfx('build', 0.2));
  on('select', () => sfx('tick', 0.05));
  on('end', w => { sfx(w ? 'win' : 'lose', 1); buzz(w ? [80, 40, 80, 40, 200] : 400); });
  on('ability', a => { const t = (a && a.type) || ''; if (/para/i.test(t)) sfx('drum'); else { sfx(/air|b2|bomb/i.test(t) ? 'jet' : 'whoosh', 0.3); sfx('bigboom', 0.3, 0.9); setTimeout(() => buzz(80), 900); } });
  on('raid', () => { sfx('jet', 0.5); sfx('farboom', 0.3, 1); });
  on('order:done', () => { sfx('chime', 0.3); sfx('cash', 0.1, 0.3); buzz(30); });
  on('supply', () => { sfx('chime', 0.3); });
  on('move:arrive', () => sfx('thud', 0.2));
  // personal battle
  on('mini:start', () => sfx('drum', 0.5));
  on('mini:wave', () => { sfx('alert', 0.5); buzz(50); });
  on('mini:shot', s => { const w = s && s.w; sfx(w === 'gl' ? 'launch' : w === 'jav' ? 'whoosh' : w === 'air' ? 'jet' : 'shot', w === 'mg' ? 0.05 : 0.1); });
  on('mini:efire', ty => sfx(ty === 'inf' ? 'eshot' : 'thud', 0.07));
  on('mini:hitmark', () => sfx('tick', 0.06));
  on('mini:boom', b => { sfx(b && b.big > 1 ? 'bigboom' : 'boom', 0.06); buzz(b && b.big > 1 ? 60 : 25); });
  on('mini:hit', h => { sfx('thud', 0.08); if (h && (h.d >= 2 || h.overrun)) buzz(h.overrun ? 90 : 35); });
  on('mini:streak', () => sfx('streak', 0.3));
  on('mini:weapon', () => sfx('tick', 0.05));
  on('mini:end', r => { sfx(r && r.won ? 'win' : 'lose', 1); buzz(r && r.won ? [60, 40, 120] : 300); });
}

// Simulation: economy, enemy AI, battles, player actions. No DOM here.
import { G, U, BL, RANKS, NB, HQ, CAPITAL, ZERO, fresh, save, rank, upw, inc, nm, fpow, odds, busy, cnt } from './state.js';
import { emit } from './bus.js';

export function log(m, h) { const S = G.S; S.log.unshift({ m, h: h ? 1 : 0, t: Math.floor(S.t) }); if (S.log.length > 30) S.log.length = 30; emit('log', { m, h }); }
export const toast = m => emit('toast', m);
export function gain(x) { const r0 = rank(); G.S.xp += x; const r1 = rank(); if (r1 > r0) { toast('Promoted to ' + RANKS[r1] + '!'); log('Promoted to ' + RANKS[r1], 1); emit('promote', r1); } }

export function win(k, A, D, lead) {
  const r = G.S.r[k]; r.o = 'A'; r.p = Math.max(2, A - D * 0.6);
  const loot = Math.round(D * 15); G.S.f += loot; gain(Math.round(20 + D * (lead ? 1.5 : 1)));
  log(`Captured ${nm(k)} (+$${Math.round(loot)})`, 1); toast(nm(k) + ' captured!'); emit('capture', k);
  if (k === CAPITAL) end(true);
}
export function lose(k, A) { const r = G.S.r[k]; r.p = Math.max(1, r.p - A * 0.5); gain(5); log('Assault on ' + nm(k) + ' was pushed back', 1); }
export function fall(k, p) {
  const r = G.S.r[k], was = r.o; r.o = 'E'; r.p = Math.max(3, p);
  if (was === 'A') { log(nm(k) + ' fell to the Iron Pact', 1); toast(nm(k) + ' has fallen!'); } else log('The Iron Pact seized ' + nm(k), 1);
  emit('fall', k);
  if (k === HQ) end(false);
}
function resolve(b) {
  const r = G.S.r[b.to]; G.B = G.B.filter(x => x !== b); let won = false;
  if (b.side === 'A') { if (r.o !== 'A') { if (Math.random() < odds(b.atk, r.p)) { win(b.to, b.atk, r.p); won = true; } else lose(b.to, b.atk); } }
  else if (r.o !== 'E') {
    const D = r.p, w = b.atk * (0.85 + Math.random() * 0.3);
    if (w > D) { fall(b.to, b.atk - D * 0.6); won = true; }
    else { r.p = Math.max(1, r.p - b.atk * 0.5); if (r.o === 'A') { log('Held the line at ' + nm(b.to)); gain(10); } }
  }
  emit('battle:end', { b, won }); save();
}
function ai() {
  const S = G.S; let best = null, bs = 0;
  for (const k in S.r) {
    const r = S.r[k]; if (r.o !== 'E' || r.p < 8) continue;
    for (const n of NB[k]) { const t = S.r[n]; if (t.o === 'E' || busy(n)) continue; const s = r.p / (t.p + 2) * (t.o === 'A' ? 1.3 : 1) * (0.7 + Math.random() * 0.6); if (s > bs) { bs = s; best = [k, n]; } }
  }
  if (!best || bs < 0.8) return;
  const [k, n] = best, src = S.r[k], atk = src.p * 0.6; src.p -= atk;
  const b = { side: 'E', from: k, to: n, atk, t: 9, dur: 9 }; G.B.push(b); emit('battle:start', b);
  if (S.r[n].o === 'A') { log(`Iron Pact attacking ${nm(n)} with ${Math.round(atk)} strength`, 1); toast(nm(n) + ' is under attack!'); }
}
export function end(w) { G.over = true; save(); emit('end', w); }
export function reset() {
  G.S = fresh(); G.B = []; G.sel = null; G.force = ZERO(); G.over = false;
  log('War has broken out. The Iron Pact is pushing west and you have been handed a US command.', 1); save(); emit('change');
}

// One simulation step of dt seconds.
export function tick(dt) {
  if (G.paused || G.over) return;
  const S = G.S; S.t += dt; S.f += inc() * dt;
  for (const k in S.r) { const r = S.r[k]; if (r.o === 'E') r.p = Math.min(220, r.p + dt * (0.12 + S.t / 1800)); }
  for (const b of [...G.B]) { b.t -= dt; if (b.t <= 0) resolve(b); }
  S.nx -= dt; if (S.nx <= 0) { S.nx = Math.max(6, 15 - S.t / 90) + Math.random() * 5; ai(); }
}

// Result of a personal ("led") battle. CONTRACT used by src/battle: keep this signature.
// o = the object passed to startMini ({mode:'atk'|'def', reg, A, D, b?}), won = bool,
// hpFrac = share of the player's line left (0..1), kills = enemies killed. Returns the result text.
export function ledResult(o, won, hpFrac, kills) {
  const r = G.S.r[o.reg]; let msg;
  if (o.mode === 'atk') {
    if (won && r.o !== 'A') { const D = r.p; win(o.reg, o.A, D, 1); gain(kills); msg = `${nm(o.reg)} is yours. ${kills} kills, +${Math.round(20 + D * 1.5 + kills)} XP.`; }
    else { lose(o.reg, o.A); msg = 'The assault was pushed back. Regroup and hit them harder.'; }
  } else {
    G.B = G.B.filter(x => x !== o.b);
    if (won) { gain(15 + kills); log('You personally held ' + nm(o.reg), 1); msg = `You held ${nm(o.reg)}. ${kills} kills, +${15 + kills} XP.`; }
    else { msg = nm(o.reg) + ' has fallen.'; fall(o.reg, o.D * 0.5); }
  }
  save(); return msg;
}

// ---- player actions (return true if something changed) ----
export const A = {
  deploy(k, u) { const r = G.S.r[k]; if (G.S.res[u] > 0 && r.o === 'A') { G.S.res[u]--; r.p += upw(u); return true; } },
  deployAll(k) { const r = G.S.r[k]; if (r.o !== 'A') return; for (const u in U) if (upw(u)) { r.p += G.S.res[u] * upw(u); G.S.res[u] = 0; } return true; },
  secureCost: k => Math.round(300 + G.S.r[k].p * 40),
  secure(k) { const r = G.S.r[k], c = A.secureCost(k); if (G.S.f >= c && r.o === 'N') { G.S.f -= c; r.o = 'A'; r.p = 4; gain(15); log(nm(k) + ' joined the Allies'); toast(nm(k) + ' secured'); emit('capture', k); return true; } },
  // Commit G.force against k. auto=true: map battle; else returns the personal-battle setup.
  assault(k, auto) {
    const fp = fpow(G.force); if (!fp || busy(k)) return;
    for (const u in U) G.S.res[u] -= G.force[u];
    const from = NB[k].find(n => G.S.r[n].o === 'A'); G.force = ZERO();
    if (auto) { const b = { side: 'A', from, to: k, atk: fp, t: 4, dur: 4 }; G.B.push(b); emit('battle:start', b); log('Assault launched on ' + nm(k)); return true; }
    return { mode: 'atk', reg: k, A: fp, D: G.S.r[k].p, from };
  },
  buildCost: k => Math.round(BL[k].c * 1.8 ** G.S.b[k]),
  build(k) { const l = G.S.b[k], c = A.buildCost(k); if (G.S.f < c) return; G.S.f -= c; G.S.b[k]++; log(BL[k].n + (l ? ' upgraded to level ' + (l + 1) : ' built')); emit('build', k); return true; },
  buy(k, n) { if (G.S.f < U[k].c * n) return; G.S.f -= U[k].c * n; G.S.res[k] += n; emit('buy', { k, n }); return true; },
};
export { cnt };

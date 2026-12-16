// Simulation: economy, attrition battles, enemy + allied AI, travel, abilities, orders. No DOM here.
import { G, U, UK, BL, ABL, RANKS, NB, HQ, CAPITAL, ZERO, FORT, INC, fresh, save, rank, upw, inc, nm, cpow, odds, busy, cnt,
  scale, addc, sync, hit, mix, travel, front, hops, fm, MODE, TOTAL, setHQ, facN } from './state.js';
import { emit, mute } from './bus.js';

// ---- tuning (tools/balance.mjs runs whole campaigns to pick these) ----
export const T = {
  k: 0.08,        // attrition rate per second
  bdur: 15,       // battles end after this many seconds
  eProd: 0.03,    // enemy growth per second per income point of each core region (conquests: half)
  eRamp: 900,     // enemy growth +100% per eRamp seconds of war
  eCap: 160,      // max strength of an ordinary enemy region (capital x2.5)
  offT: 300,      // one more concurrent enemy offensive every offT seconds (1 -> 4)
  eOdds: 1.35,    // enemy attacks only at this force ratio or better
  mil: 0.035,     // allied militia: strength per second per allied region (up to milCap)
  milCap: 18,
  raid: 0.14,     // bomber raid: share of region strength destroyed (before AA)
};

export function log(m, h) { const S = G.S; S.log.unshift({ m, h: h ? 1 : 0, t: Math.floor(S.t) }); if (S.log.length > 30) S.log.length = 30; emit('log', { m, h }); }
export const toast = m => emit('toast', m);
export function gain(x) { const r0 = rank(); G.S.xp += x; const r1 = rank(); if (r1 > r0) { toast('Promoted to ' + RANKS[r1] + '!'); log('Promoted to ' + RANKS[r1], 1); emit('promote', r1); } }
const R = (a, b) => a + Math.random() * (b - a);
const clone = c => addc(ZERO(), c);
const DB = { A: 1.25, E: 1.15, N: 1.25 };
// The enemy's industrial core (fast reinforcement) comes from the game mode: MODE.coreSet.
// Strength an enemy region keeps home (the capital keeps a big guard).
const keep = k => k === CAPITAL ? 40 + G.S.t / 6 : 4;

// Defense multiplier of a region (terrain + fortifications + capital).
export const defb = k => { const r = G.S.r[k]; return DB[r.o] * (G.ff && r.o === 'A' ? 2 : 1) * (1 + 0.3 * (r.fort || 0)) * (k === CAPITAL && r.o === 'E' ? 1.5 : 1); };
// Win chance estimate shown in the UI (square law: attacker needs A > D * sqrt(defense)).
export const chance = (a, k) => odds(a, G.S.r[k].p * Math.sqrt(defb(k)) * 1.1);

// ---- ownership changes ----
function capture(k, comp, d0, how) {
  const r = G.S.r[k], ai = how === 'ai'; r.o = 'A'; r.fort = 0; r.comp = comp; sync(r);
  if (r.p < 1) { r.comp.inf += 1; sync(r); }
  const loot = Math.round(d0 * (ai ? 6 : 15)); G.S.f += loot; gain(Math.round((20 + d0 * (how === 'lead' ? 1.5 : 1)) * (ai ? 0.4 : 1)));
  log(`${ai ? 'Local forces retook' : 'Captured'} ${nm(k)} (+$${loot})`, 1); toast(nm(k) + ' captured!'); emit('capture', k);
  prog('cap', 1, k);
  if (!ai) emit('capture:choice', k);
  if (!G.S.won && (MODE.all ? cnt('A') === TOTAL : k === CAPITAL)) end(true);
}
export function fall(k, p, fc) {
  if (G.ff && k === HQ) { G.S.r[k].p = Math.max(G.S.r[k].p, 10); return; } // away cushion: the HQ always holds
  const r = G.S.r[k], was = r.o; r.o = 'E'; r.fc = fc; r.p = Math.max(3, p); delete r.comp; r.fort = 0;
  if (was === 'A') { log(nm(k) + ' fell to the ' + facN(k), 1); toast(nm(k) + ' has fallen!'); } else log('The ' + facN(k) + ' seized ' + nm(k), 1);
  emit('fall', k);
  if (k === HQ) end(false);
}
export function end(w) { if (w) G.S.won = 1; else G.over = true; save(); emit('end', w); }
export function reset() {
  G.S = fresh(); G.B = []; G.moves = []; G.sel = null; G.force = ZERO(); G.over = false;
  fillOrders(); log(MODE.intro, 1); save(); emit('change');
}

// ---- battles: continuous attrition ----
function battle(side, from, to, atk, extra) {
  const r = G.S.r[to], b = Object.assign({ side, from, to, atk, def: r.p, d0: r.p, prog: 0.5, t: T.bdur, dur: T.bdur }, extra);
  G.B.push(b); emit('battle:start', b); return b;
}
function fight(b, dt) {
  const r = G.S.r[b.to];
  if (r.o === b.side) { // target already ours (another attack took it): attackers become its garrison
    G.B = G.B.filter(x => x !== b); if (b.comp && r.comp) addc(r.comp, b.comp); else r.p += b.atk; sync(r); emit('battle:end', { b, won: true }); return;
  }
  if (b.comp) b.atk = cpow(b.comp);
  const db = defb(b.to), A = b.atk, D = r.p;
  const la = Math.min(A, T.k * D * db * dt * R(0.7, 1.3)), ld = Math.min(D, T.k * A * dt * R(0.7, 1.3));
  if (b.comp) { scale(b.comp, A > 0 ? 1 - la / A : 0); b.atk = cpow(b.comp); } else b.atk = Math.max(0, A - la);
  hit(r, ld); b.def = r.p; b.t -= dt; b.prog = b.atk / (b.atk + b.def * db || 1);
  if (b.def < 0.5) done(b, true); else if (b.atk < 0.5 || b.t <= 0) done(b, false);
}
function done(b, won) {
  G.B = G.B.filter(x => x !== b); const S = G.S, r = S.r[b.to], src = b.from && S.r[b.from];
  if (b.side === 'A') {
    if (won) capture(b.to, b.comp, b.d0, b.ai ? 'ai' : 'auto');
    else {
      if (b.atk >= 0.5) { if (src && src.o === 'A') { addc(src.comp, b.comp); sync(src); } else addc(S.res, b.comp); }
      gain(3); log('Assault on ' + nm(b.to) + ' was pushed back', !b.ai);
    }
  } else if (won) fall(b.to, b.atk, b.fc);
  else {
    if (src && src.o === 'E') src.p += b.atk;
    if (r.o === 'A') { log('Held the line at ' + nm(b.to)); gain(8); }
  }
  emit('battle:end', { b, won }); save();
}

// ---- travel ----
function send(side, kind, from, to, units, extra) {
  const dur = travel(from, to), m = Object.assign({ side, kind, from, to, t: dur, dur, units }, extra);
  G.moves.push(m); return m;
}
// Nearest allied region to k (where troops / jets take off).
function base(k) { let best = HQ, bd = 99; for (const n in G.S.r) if (G.S.r[n].o === 'A') { const d = travel(n, k); if (d < bd) { bd = d; best = n; } } return best; }
function arrive(m) {
  const S = G.S, r = S.r[m.to]; emit('move:arrive', m);
  if (m.side === 'A') {
    if (m.kind === 'bomber') return strike(m.ab, m.to);
    if (r.o === 'A') { addc(r.comp, m.units); sync(r); if (m.kind !== 'reinf') log('Troops reinforced ' + nm(m.to)); return; }
    if (m.kind === 'reinf') { addc(S.res, m.units); log(`Convoy to ${nm(m.to)} turned back: the region was lost`); return; }
    const b = G.B.find(x => x.to === m.to && x.side === 'A');
    if (b) { addc(b.comp, m.units); b.atk = cpow(b.comp); b.t = Math.max(b.t, 8); return; }
    battle('A', m.at || null, m.to, cpow(m.units), { comp: clone(m.units) });
    if (m.kind === 'para') log('Paratroopers landed in ' + nm(m.to), 1);
    return;
  }
  if (m.kind === 'bomber') {
    if (r.o !== 'A') return;
    const dmg = Math.max(1, r.p * T.raid * (1 - Math.min(0.75, 0.25 * S.b.aa))); hit(r, dmg);
    log(`${MODE.e} bombers raided ${nm(m.to)} (-${Math.round(dmg)})${S.b.aa ? ', AA fire cut the damage' : ''}`, 1); emit('raid', { k: m.to }); return;
  }
  if (r.o === 'E' && (r.fc | 0) === (m.fc | 0)) { r.p += m.pw; return; }
  if (m.kind === 'reinf') { const s = S.r[m.from]; if (s.o === 'E') s.p += m.pw; return; }
  const b = G.B.find(x => x.to === m.to && x.side === 'E' && (x.fc | 0) === (m.fc | 0));
  if (b) { b.atk += m.pw; b.t = Math.max(b.t, 8); return; }
  battle('E', m.from, m.to, m.pw, { fc: m.fc });
  if (r.o === 'A') { log(`${MODE.e} attacking ${nm(m.to)} with ${Math.round(m.pw)} strength`, 1); toast(nm(m.to) + ' is under attack!'); }
}

// ---- Iron Pact AI ----
const eTargeted = n => G.B.some(b => b.to === n && b.side === 'E') || G.moves.some(m => m.side === 'E' && m.kind === 'convoy' && m.to === n);
function eOffensive() { for (let f = 0; f < (MODE.fac ? MODE.fac.length : 1); f++) eOff(f); }
function eOff(f) {
  const S = G.S, want = Math.min(4, 1 + Math.floor(S.t / T.offT)), mine = x => x.side === 'E' && (x.fc | 0) === f;
  if (G.B.filter(mine).length + G.moves.filter(m => mine(m) && m.kind === 'convoy').length >= want) return;
  const eg = typeof S.eg === 'object' ? S.eg : (S.eg = {});
  if (MODE.eGap && S.t < (eg[f] || 0)) return; // slow campaigns: minimum seconds between a faction's offensives
  let best = null, bs = 0;
  for (const k in S.r) {
    const r = S.r[k], av = (r.p - keep(k)) * 0.7; if (r.o !== 'E' || (r.fc | 0) !== f || av < 6) continue;
    for (const n of NB[k]) {
      const t = S.r[n]; if ((t.o === 'E' && (t.fc | 0) === f) || eTargeted(n) || G.B.some(b => b.to === n)) continue;
      const s = av / (t.p * Math.sqrt(defb(n)) + 2) * (t.o === 'A' ? 1.1 : 1) * (n === HQ ? 1.2 : 1) * R(0.85, 1.15);
      if (s > bs) { bs = s; best = [k, n]; }
    }
  }
  if (!best || bs < T.eOdds) return;
  const [k, n] = best, src = S.r[k], pw = (src.p - keep(k)) * 0.7; src.p -= pw;
  send('E', 'convoy', k, n, mix(pw), { pw, fc: f }); if (MODE.eGap) eg[f] = S.t + MODE.eGap;
  if (S.r[n].o === 'A') log(`${MODE.e} forces massing toward ${nm(n)}`, 1);
}
// Rear regions stream reinforcements toward the front.
function eReinforce() {
  const S = G.S, d = {}, q = [];
  const same = (a, b) => S.r[b].o === 'E' && (S.r[a].fc | 0) === (S.r[b].fc | 0);
  for (const k in S.r) if (S.r[k].o === 'E' && NB[k].some(n => !same(k, n))) { d[k] = 0; q.push(k); }
  for (let i = 0; i < q.length; i++) for (const n of NB[q[i]]) if (same(q[i], n) && d[n] === undefined) { d[n] = d[q[i]] + 1; q.push(n); }
  for (const k in d) {
    const r = S.r[k]; if (!d[k] || r.p < 14) continue;
    const to = NB[k].find(n => d[n] === d[k] - 1 && same(k, n)); if (!to) continue;
    const pw = (r.p - 8) * 0.6; r.p -= pw; send('E', 'reinf', k, to, mix(pw), { pw, fc: r.fc });
  }
}
function eRaid() {
  const S = G.S, t = [];
  for (const k in S.r) if (S.r[k].o === 'A' && S.r[k].p > 4) { const src = NB[k].find(n => S.r[n].o === 'E') || NB[k].flatMap(n => NB[n]).find(n => S.r[n].o === 'E'); if (src) t.push([k, src]); }
  if (!t.length) return;
  const [k, src] = t[Math.floor(Math.random() * t.length)];
  send('E', 'bomber', src, k, ZERO(), { pw: 0 }); toast('Bombers inbound: ' + nm(k));
}
// Allied AI: small local counterattacks at favorable odds, so the front moves both ways.
function aCounter() {
  const S = G.S; if (G.B.some(b => b.ai)) return;
  let best = null, bs = 0;
  for (const k in S.r) {
    const r = S.r[k]; if (r.o !== 'A' || r.p < 8 || busy(k)) continue;
    for (const n of NB[k]) { const t = S.r[n]; if (t.o !== 'E' || busy(n)) continue; const s = r.p * 0.5 / (t.p * Math.sqrt(defb(n)) + 1); if (s > bs) { bs = s; best = [k, n]; } }
  }
  if (!best || bs < 1.5) return;
  const [k, n] = best, r = S.r[k], comp = scale(clone(r.comp), 0.5); scale(r.comp, 0.5); sync(r);
  battle('A', k, n, cpow(comp), { comp, ai: 1 }); log(`Local counterattack from ${nm(k)} into ${nm(n)}`);
}

// ---- abilities ----
function strike(type, k) {
  const r = G.S.r[k], a = ABL[type]; if (r.o !== 'E') return;
  const d = Math.min(r.p, Math.max(a.m, r.p * a.f)); hit(r, d); const b = busy(k); if (b) b.def = r.p;
  gain(4); log(`${a.n} hit ${nm(k)} (-${Math.round(d)})`, 1);
}
export function abilityWhy(type, k) {
  const a = ABL[type], S = G.S, r = S.r[k];
  if (rank() < a.r) return 'Needs ' + RANKS[a.r];
  if (S.cd[type] > 0) return 'Ready in ' + Math.ceil(S.cd[type]) + 's';
  if (S.f < a.c) return 'Needs $' + a.c;
  if (r.o !== 'E') return 'Target an enemy region';
  if (type === 'para' && hops(k) > 2) return 'Too far behind the front';
  if (type === 'para' && !cpow(G.force)) return 'Pick troops first';
  return '';
}

// ---- orders (3 active missions) ----
function newOrder(last) {
  const S = G.S, have = [...S.ord.map(o => o.type), last], ty = ['cap', 'sec', 'led', 'kills', 'rec'].filter(t => !have.includes(t));
  const fr = Object.keys(S.r).filter(k => S.r[k].o === 'E' && front(k)), neu = Object.keys(S.r).some(k => S.r[k].o === 'N' && front(k));
  const ok = ty.filter(t => (t !== 'cap' || fr.length) && (t !== 'sec' || neu));
  const type = ok[Math.floor(Math.random() * ok.length)] || 'kills', lv = 1 + rank() * 0.4;
  const o = { type, got: 0, n: 1, $: Math.round((200 + inc() * 20) / 50) * 50, xp: Math.round(40 + 15 * rank()) };
  if (type === 'cap') { o.k = fr.sort((a, b) => S.r[a].p - S.r[b].p)[0]; o.txt = 'Capture ' + nm(o.k); o.$ = Math.round(o.$ * 1.5 / 50) * 50; }
  else if (type === 'sec') o.txt = 'Secure a neutral country';
  else if (type === 'led') { o.n = Math.min(3, Math.round(lv)); o.txt = `Win ${o.n} battle${o.n > 1 ? 's' : ''} you lead yourself`; }
  else if (type === 'kills') { o.n = Math.round(20 * lv / 5) * 5; o.txt = `Get ${o.n} kills in personal battles`; }
  else { const us = UK.filter(u => upw(u)); o.u = us[us.length - 1]; o.n = Math.max(3, Math.round(2500 * lv / U[o.u].c)); o.$ = Math.round(o.n * U[o.u].c * 0.3 / 50) * 50; o.txt = `Recruit ${o.n} × ${U[o.u].n}`; }
  return o;
}
export function fillOrders() { while (G.S.ord.length < 3) G.S.ord.push(newOrder()); }
export function prog(type, x, k) {
  const S = G.S;
  S.ord.forEach((o, i) => {
    if (o.type !== type || (o.k && o.k !== k) || (o.u && o.u !== k)) return;
    o.got += x; if (o.got < o.n) return;
    S.f += o.$; gain(o.xp); log(`Order complete: ${o.txt} (+$${o.$}, +${o.xp} XP)`, 1); toast('Order complete: ' + o.txt);
    emit('order:done', o); S.ord.splice(i, 1, newOrder(o.type));
  });
}

// ---- main loop: one simulation step of dt seconds ----
export function tick(dt) {
  if (G.paused || G.hold || G.over || G.away || G.S.pick) return;
  const S = G.S; S.t += dt; S.f += inc() * dt; S.sup = Math.max(0, S.sup - dt);
  for (const a in S.cd) S.cd[a] = Math.max(0, S.cd[a] - dt);
  // ramps with time, plus a last-stand boost when the Pact is down to its last regions
  const ramp = (1 + S.t / T.eRamp) * (1 + 0.3 * Math.max(0, 5 - cnt('E')));

  for (const k in S.r) {
    const r = S.r[k];
    if (r.o === 'E') r.p = Math.min((MODE.eCap || T.eCap) * (k === CAPITAL ? 2.5 : 1), r.p + dt * T.eProd * MODE.eProd * (INC[k] || 2) * (k === CAPITAL ? 3 : MODE.coreSet
.has(k) ? 1 : 0.5) * ramp);
    else if (r.o === 'N') { if (r.p < 25) r.p += dt * 0.02; }
    else if (r.o === 'A') { if (!r.comp) r.comp = { ...ZERO(), inf: r.p }; const h = k === HQ ? 2 : 1; if (r.p < T.milCap * h && !busy(k)) r.comp.inf += dt * T.mil * h; sync(r); }

  }
  for (const b of [...G.B]) fight(b, dt);
  for (const m of [...G.moves]) { m.t -= dt; if (m.t <= 0) { G.moves = G.moves.filter(x => x !== m); arrive(m); } }
  if ((S.nx -= dt) <= 0) { S.nx = Math.max(10, 70 - S.t / 15) * R(0.8, 1.2); eOffensive(); }
  if ((S.ne -= dt) <= 0) { S.ne = 8; eReinforce(); }
  if ((S.na -= dt) <= 0) { S.na = R(10, 16); aCounter(); }
  if ((S.nr -= dt) <= 0) { S.nr = Math.max(35, 80 - S.t / 30) * R(0.8, 1.2); eRaid(); }
}

// Result of a personal ("led") battle. CONTRACT used by src/battle: keep this signature.
// o = the object passed to startMini ({mode:'atk'|'def', reg, A, D, b?, comp?}), won = bool,
// hpFrac = share of the player's line left (0..1), kills = enemies killed. Returns the result text.
export function ledResult(o, won, hpFrac, kills) {
  const S = G.S, r = S.r[o.reg], comp = o.comp || { ...ZERO(), inf: o.A }; let msg;
  if (kills) prog('kills', kills);
  if (o.mode === 'atk') {
    if (won && r.o !== 'A') {
      const D = r.p; capture(o.reg, scale(clone(comp), Math.max(0.35, hpFrac)), D, 'lead'); gain(kills); prog('led', 1);
      msg = `${nm(o.reg)} is yours. ${kills} kills, +${Math.round(20 + D * 1.5 + kills)} XP.`;
    } else {
      hit(r, o.A * (0.3 + 0.3 * hpFrac)); addc(S.res, scale(clone(comp), hpFrac * 0.5)); gain(5);
      log('Assault on ' + nm(o.reg) + ' was pushed back', 1); msg = 'The assault was pushed back. Survivors fell back to reserves. Regroup and hit them harder.';
    }
  } else {
    G.B = G.B.filter(x => x !== o.b);
    if (won) { hit(r, r.p * 0.3 * (1 - hpFrac)); gain(15 + kills); prog('led', 1); log('You personally held ' + nm(o.reg), 1); msg = `You held ${nm(o.reg)}. ${kills} kills, +${15 + kills} XP.`; }
    else { msg = nm(o.reg) + ' has fallen.'; fall(o.reg, (o.b ? o.b.atk : o.D) * 0.5); }
  }
  save(); return msg;
}

// ---- player actions (return true if something changed) ----
const take = c => { for (const u of UK) G.S.res[u] = Math.max(0, G.S.res[u] - (c[u] || 0)); };
export const A = {
  // Reserves wait at HQ; deploying sends a convoy that takes 2-6 s to arrive.
  deploy(k, u, n = 1) {
    const r = G.S.r[k]; n = Math.min(n, Math.floor(G.S.res[u])); if (n < 1 || r.o !== 'A') return;
    const c = ZERO(); c[u] = n; take(c);
    if (k === HQ) { addc(r.comp, c); sync(r); } else send('A', 'reinf', HQ, k, c);
    return true;
  },
  deployAll(k) {
    const r = G.S.r[k], c = ZERO(); if (r.o !== 'A') return;
    for (const u of UK) c[u] = Math.floor(G.S.res[u]); if (!cpow(c)) return; take(c);
    if (k === HQ) { addc(r.comp, c); sync(r); } else send('A', 'reinf', HQ, k, c);
    return true;
  },
  secureCost: k => Math.round(300 + G.S.r[k].p * 40),
  secure(k) {
    const r = G.S.r[k], c = A.secureCost(k); if (G.S.f < c || r.o !== 'N' || !front(k) || busy(k)) return;
    G.S.f -= c; r.o = 'A'; r.comp = { ...ZERO(), inf: 4 }; sync(r); gain(15); log(nm(k) + ' joined ' + MODE.pp); toast(nm(k) + ' secured'); emit('capture', k); prog('sec', 1); return true;
  },
  // Strongest allied neighbor of k (its garrison can join an assault).
  src(k) { let b = null; for (const n of NB[k]) { const r = G.S.r[n]; if (r.o === 'A' && r.p >= 3 && (!b || r.p > G.S.r[b].p)) b = n; } return b; },
  // Commit G.force (from reserves at HQ) plus, if src, 70% of that neighbor's garrison against enemy region k.
  // auto=true: troops travel and fight a map battle; else returns the personal-battle setup for startMini.
  assault(k, auto, src) {
    const S = G.S, r = S.r[k]; if (r.o !== 'E' || !front(k)) return;
    const f = G.force, g = src && S.r[src].o === 'A' ? scale(clone(S.r[src].comp), 0.7) : ZERO();
    if (!cpow(f) && !cpow(g)) return; if (!auto && busy(k)) return;
    take(f); if (src) { addc(S.r[src].comp, g, -1); sync(S.r[src]); }
    const at = src || A.src(k) || NB[k].find(n => S.r[n].o === 'A'); G.force = ZERO();
    if (!auto) return { mode: 'atk', reg: k, A: cpow(f) + cpow(g), D: r.p, from: at, comp: addc(clone(f), g) };
    if (cpow(f)) send('A', 'convoy', HQ, k, f, { at });
    if (cpow(g)) send('A', 'convoy', src, k, g, { at });
    log('Assault launched on ' + nm(k)); return true;
  },
  ability(type, k) {
    if (abilityWhy(type, k)) return; const a = ABL[type], S = G.S; S.f -= a.c; S.cd[type] = a.cd;
    if (type === 'para') { const f = G.force; take(f); G.force = ZERO(); send('A', 'para', base(k), k, f); log('Paratroopers in the air toward ' + nm(k), 1); }
    else send('A', 'bomber', base(k), k, ZERO(), { ab: type });
    emit('ability', { type, k }); return true;
  },
  fortCost: k => FORT[G.S.r[k].fort || 0],
  fortify(k) {
    const r = G.S.r[k], l = r.fort || 0; if (r.o !== 'A' || l >= FORT.length || G.S.f < FORT[l]) return;
    G.S.f -= FORT[l]; r.fort = l + 1; log(`${nm(k)} fortified to level ${l + 1}`); emit('build', 'fort'); return true;
  },
  buildCost: k => Math.round(BL[k].c * 1.8 ** G.S.b[k]),
  build(k) { const l = G.S.b[k], c = A.buildCost(k); if (G.S.f < c || l >= 6 || rank() < BL[k].r + Math.max(0, l - 1)) return; G.S.f -= c; G.S.b[k]++; log(BL[k].n + (l ? ' upgraded to level ' + (l + 1) : ' built')); emit('build', k); return true; },
  buy(k, n) { if (!upw(k) || G.S.f < U[k].c * n) return; G.S.f -= U[k].c * n; G.S.res[k] += n; emit('buy', { k, n }); prog('rec', n, k); return true; },
  // After a capture: 'stab' = provisional government (full income, keep garrison);
  // 'req' = requisition assets (cash now, garrison -40%, half income for 4 min).
  reqAmt: k => Math.round((inc() * 25 + (INC[k] || 2) * 120) / 50) * 50,
  postCapture(k, how) {
    const r = G.S.r[k]; if (r.o !== 'A') return;
    if (how === 'req') { const c = A.reqAmt(k); G.S.f += c; for (const u in r.comp) r.comp[u] = Math.floor(r.comp[u] * 0.6); if (!Object.values(r.comp).some(v => v > 0)) r.comp.inf = 1; sync(r); r.req = G.S.t + 240; log(`Requisitioned ${nm(k)}: oil and industrial assets seized (+$${fm(c)})`, 1); emit('supply', c); }
    else { gain(10); log(`Provisional government installed in ${nm(k)}`); }
    save(); return true;
  },
  supplyAmt: () => Math.round(inc() * 60),
  supply() { const S = G.S; if (S.sup > 0) return; const a = A.supplyAmt(); S.f += a; S.sup = 180; log(`Supply drop collected (+$${a})`); emit('supply', a); return true; },
  // World Conquest: found your nation in region k.
  found(k) {
    const S = G.S, r = S.r[k]; if (!S.pick || r.o !== 'N') return false;
    r.o = 'A'; r.comp = { ...ZERO(), inf: 25 }; sync(r); S.hq = k; setHQ(k); S.pick = 0;
    log('Your nation was founded in ' + nm(k), 1); save(); emit('change'); return true;
  },
  // World Conquest: the world kept moving while you were away. Fast-forward with a defense cushion.
  catchUp(sec) {
    const S = G.S, own0 = cnt('A'), f0 = S.f, s = Math.min(sec * 0.1, 2 * 3600); // cushion: away time counts at 10%, max 2 h of war
    G.ff = 1; mute.on = 1; const was = G.paused; G.paused = false;
    try { for (let t = 0; t < s; t += 10) tick(10); } finally { G.ff = 0; mute.on = 0; G.paused = was; }
    save(); emit('change'); return { sec: s, gained: cnt('A') - own0, cash: Math.round(S.f - f0) };
  },
  awayPay: sec => Math.round(inc() * Math.min(sec, 7200) * 0.3),
};
if (!G.S.ord.length) fillOrders();
export { cnt };

// Simulation: economy, attrition battles, enemy + allied AI, travel, abilities, orders. No DOM here.
import { G, U, UK, BL, ABL, RANKS, NB, HQ, CAPITAL, ZERO, FORT, INC, fresh, save, rank, upw, inc, nm, cpow, odds, busy, cnt,
  scale, addc, sync, hit, mix, travel, front, hops, fm, MODE, TOTAL, setHQ, facN, setFac,
  AB, RXP, TECH, TC, TD, DOC, EXT, EXP, tkOf, hasDoc, uc, incOf, exCost, techName, under, leader, strain, SPC, spc, spOff } from './state.js';
import { emit } from './bus.js';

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
  warn: 20,       // seconds an enemy column takes to muster before an attack on you (your warning to send reserves)
  dig: 0.9,       // campaign: the enemy capital's garrison limit grows this much per home region it has lost (it digs in) ...
  digT: 3000,     // ... fading to nothing by this many seconds of war (a fast blitz meets a fortress, a long war an exhausted enemy)
  parti: 20,      // campaign: occupied enemy home regions held with less than this can rise up in their first 5 minutes
};

export function log(m, h) { const S = G.S; S.log.unshift({ m, h: h ? 1 : 0, t: Math.floor(S.t) }); if (S.log.length > 30) S.log.length = 30; emit('log', { m, h }); }
export const toast = m => emit('toast', m);
export function gain(x) { const r0 = rank(); G.S.xp += x; const r1 = rank(); if (r1 > r0) { toast('Promoted to ' + RANKS[r1] + '!'); log('Promoted to ' + RANKS[r1], 1); emit('promote', r1); } }
const R = (a, b) => a + Math.random() * (b - a);
const who = fc => MODE.fac ? 'The ' + MODE.fac[fc | 0].n : MODE.e;
// World news (rival factions fighting each other) goes to the log and ticker. Loud news (next to you, a capital, a faction
// wiped out) is highlighted and toasted, at most one toast every 25 s so your own alerts are not drowned out; loud = 2 always toasts.
function news(m, loud, h = loud) { const S = G.S; log(m, h); if (loud === 2 || (loud && !(S.wt > S.t))) { S.wt = S.t + 25; toast(m); } }
const clone = c => addc(ZERO(), c);
const DB = { A: 1.25, E: 1.15, N: 1.25 };
// The enemy's industrial core (fast reinforcement) comes from the game mode: MODE.coreSet.
// Strength an enemy region keeps home (the capital keeps a big guard).
const keep = k => k === CAPITAL ? Math.max(40 + G.S.t / 6, MODE.fac ? 0 : hold(k)) : 4;
// Campaign: strength the enemy wants in region k so that your best strike on it (70% of your biggest neighboring garrison,
// your reserves and every column or battle already aimed at it) has poor odds. Its capital never drops below this.
function hold(k) {
  const S = G.S; let a = Math.max(0, ...NB[k].map(n => S.r[n].o === 'A' ? S.r[n].p * 0.7 : 0)) + cpow(S.res);
  for (const x of [...G.B, ...G.moves]) if (x.side === 'A' && x.to === k) a += x.units ? cpow(x.units) : x.atk;
  return a / (1.55 * Math.sqrt(defb(k)));
}
// Campaign: most strength an enemy region builds up; the capital digs in as the enemy loses its home regions.
const eCap = k => (MODE.eCap || T.eCap) * (k === CAPITAL ? 2.5 * (1 + T.dig * Math.max(0, 1 - G.S.t / T.digT) * MODE.core.filter(c => G.S.r[c].o !== 'E').length) : 1);

// Defense multiplier of a region (terrain + fortifications + capital).
export const defb = k => { const r = G.S.r[k]; return DB[r.o] * (1 + 0.3 * (r.fort || 0)) * (k === CAPITAL && r.o === 'E' ? 1.5 : 1) * (r.o !== 'N' && hasDoc(5, r.o, r.fc) ? 1.25 : 1) * (r.o !== 'N' && hasDoc(6, r.o, r.fc) ? 1.2 : 1); };
// Win chance estimate shown in the UI (square law: attacker needs A > D * sqrt(defense)).
export const chance = (a, k) => odds(a, G.S.r[k].p * Math.sqrt(defb(k)) * 1.1);

// ---- ownership changes ----
function capture(k, comp, d0, how) {
  const r = G.S.r[k], ai = how === 'ai'; if (MODE.fac) { const a = aiOf(r.fc); a.gr = 'A'; a.pv = a.gt = r.lt = G.S.t; r.lf = r.fc | 0; } r.o = 'A'; r.fort = 0; r.comp = comp; r.sh = G.S.t + 60; r.ct = G.S.t; sync(r);
  if (r.p < 1) { r.comp.inf += 1; sync(r); }
  const loot = Math.round(Math.min(d0, 40) * (ai ? 6 : 15) + (G.S.tk.e3 ? 300 * (MODE.incMul || 1) : 0)); G.S.f += loot; gain(Math.round((20 + d0 * (how === 'lead' ? 1.5 : 1)) * (ai ? 0.4 : 1)));
  log(`${ai ? 'Local forces retook' : 'Captured'} ${nm(k)} (+$${loot})`, 1); toast(nm(k) + ' captured!'); emit('capture', k);
  if (!MODE.fac && MODE.coreSet.has(k) && G.S.t < T.digT) log(`The ${MODE.e} is pulling back to dig in around ${nm(CAPITAL)}`, 1);
  prog('cap', 1, k);
  if (!ai) emit('capture:choice', k);
  checkWin(k);
}
const checkWin = k => { if (!G.S.won && (MODE.all ? cnt('A') === TOTAL : k === CAPITAL)) end(true); };
export function fall(k, p, fc) {
  const S = G.S, r = S.r[k], was = r.o, wf = r.fc | 0; r.o = 'E'; r.fc = fc; r.sh = S.t + 60; r.ct = r.lt = S.t; r.lf = was === 'E' ? wf : was; // lf/lt: who lost it and when (they want it back)
  if (MODE.fac && was === 'E') { const a = aiOf(wf); a.gr = fc | 0; a.gt = S.t; }
  if (MODE.fac && fc != null) { const a = aiOf(fc); a.xp += 20 + p * 0.3; if (a.tk.e3) a.f += 300 * (MODE.incMul || 1); } r.p = Math.max(3, p); delete r.comp; r.fort = 0;
  if (was === 'A') { log(nm(k) + ' fell to the ' + facN(k), 1); toast(nm(k) + ' has fallen!'); }
  else if (!MODE.fac || fc == null) log('The ' + facN(k) + ' seized ' + nm(k), 1);
  else if (was === 'N') news(`${who(fc)} occupied ${nm(k)}`, front(k));
  else { const gone = !Object.values(S.r).some(x => x.o === 'E' && (x.fc | 0) === wf);
    news(`${who(fc)} seized ${nm(k)} from the ${MODE.fac[wf].n}${gone ? ': the ' + MODE.fac[wf].n + ' is wiped out' : ''}`, gone || front(k) || MODE.coreSet.has(k)); }
  emit('fall', k);
  if (k === HQ) { // the HQ falls: command moves to your strongest region; half the reserves are lost. Game over only with no land left.
    const S = G.S, nx = Object.keys(S.r).filter(n => S.r[n].o === 'A').sort((a, b) => S.r[b].p - S.r[a].p)[0];
    if (!nx) return end(false);
    scale(S.res, 0.5); S.hq = nx; setHQ(nx); log(`HQ lost! Command relocated to ${nm(nx)}. Half the reserves were lost.`, 1); toast('HQ relocated to ' + nm(nx)); emit('hq', nx);
  }
}
export function end(w) { if (w) G.S.won = 1; else G.over = true; save(); emit('end', w); }
export function reset() {
  G.S = fresh(); G.B = []; G.moves = []; G.sel = null; G.force = ZERO(); G.over = false;
  fillOrders(); log(MODE.intro, 1); save(); emit('change');
}

// ---- battles: continuous attrition ----
function battle(side, from, to, atk, extra) {
  const r = G.S.r[to]; if (side === 'A' && MODE.fac && r.o === 'E') aiOf(r.fc).pv = G.S.t; // you attacked this faction: it is at war with you now
  const b = Object.assign({ side, from, to, atk, a0: atk, def: r.p, d0: r.p, prog: 0.5, t: T.bdur, dur: T.bdur }, extra);
  G.B.push(b); emit('battle:start', b); return b;
}
function fight(b, dt) {
  const r = G.S.r[b.to];
  if (r.o === b.side && (b.side === 'A' || (r.fc | 0) === (b.fc | 0))) { // target already ours (another attack took it): attackers become its garrison
    G.B = G.B.filter(x => x !== b); if (b.comp && r.comp) addc(r.comp, b.comp); else r.p += b.atk; sync(r); emit('battle:end', { b, won: true }); return;
  }
  if (b.comp) b.atk = cpow(b.comp);
  const db = defb(b.to), A = b.atk, D = r.p, ta = tkOf(b.side, b.fc), td = r.o === 'N' ? {} : tkOf(r.o, r.fc); // tech: reactive armour, spearhead, counter-battery
  const la = Math.min(A, T.k * D * db * dt * R(0.7, 1.3) * (ta.a2 ? 0.9 : 1) * (td.f2 ? 1.2 : 1)), ld = Math.min(D, T.k * A * dt * R(0.7, 1.3) * (ta.a3 ? 1.2 : 1) * (td.a2 ? 0.9 : 1));
  if (b.comp) { scale(b.comp, A > 0 ? 1 - la / A : 0); b.atk = cpow(b.comp); } else b.atk = Math.max(0, A - la);
  hit(r, ld); b.def = r.p; b.t -= dt; b.prog = b.atk / (b.atk + b.def * db || 1);
  if (b.def < 0.5) done(b, true); else if (b.atk < 0.5 || b.t <= 0 || (b.side === 'A' && b.atk < b.a0 * 0.3)) done(b, false); // your attacks retreat at 30% left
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
    const aa = (1 - Math.min(0.75, 0.25 * S.b.aa)) * (S.tk.r2 ? 0.5 : 1), b = r.o === 'E' && G.B.find(x => x.to === m.to && x.side === 'A' && x.comp);
    if (b) { const dmg = b.atk * T.raid * aa; scale(b.comp, 1 - dmg / b.atk); b.atk = cpow(b.comp); log(`${who(m.fc)} bombers struck your assault on ${nm(m.to)} (-${Math.round(dmg)})${S.b.aa ? '' : ', build AA defense to cut raids'}`, 1); emit('raid', { k: m.to }); return; }
    if (r.o !== 'A') return;
    const dmg = Math.max(1, r.p * T.raid * aa); hit(r, dmg);
    log(`${who(m.fc)} bombers raided ${nm(m.to)} (-${Math.round(dmg)})${S.b.aa ? ', AA fire cut the damage' : ', build AA defense to cut raids'}`, 1); emit('raid', { k: m.to }); return;
  }
  if (r.o === 'E' && (r.fc | 0) === (m.fc | 0)) { r.p += m.pw; return; }
  if (m.kind === 'reinf') { const s = S.r[m.from]; if (s.o === 'E') s.p += m.pw; return; }
  const b = G.B.find(x => x.to === m.to && x.side === 'E' && (x.fc | 0) === (m.fc | 0));
  if (b) { b.atk += m.pw; b.t = Math.max(b.t, 8); return; }
  battle('E', m.from, m.to, m.pw, { fc: m.fc });
  if (m.to === HQ && r.o === 'A' && cpow(S.res) >= 1) { addc(r.comp, S.res); S.res = ZERO(); sync(r); log('Last stand: all reserves joined the defense of ' + nm(HQ), 1); }
  if (r.o === 'A') { log(`${who(m.fc)} attacking ${nm(m.to)} with ${Math.round(m.pw)} strength`, 1); toast(nm(m.to) + ' is under attack!'); }
}

// ---- Iron Pact AI ----
const eTargeted = n => G.B.some(b => b.to === n && b.side === 'E') || G.moves.some(m => m.side === 'E' && m.kind === 'convoy' && m.to === n);
function eOffensive() { for (let f = 0; f < (MODE.fac ? MODE.fac.length : 1); f++) eOff(f); }
// World Conquest personalities (index = faction), from each one's signature unit and doctrine.
// o: odds it needs (x T.eOdds), g: pause between offensives (x MODE.eGap), w: appetite for a side already at war,
// v: drive to retake land it just lost, a: hostility to you, n: appetite for neutral land, p: seconds it leaves you alone unless you attack it first.
const PER = [
  { o: 0.85, g: 0.8, w: 0.3, v: 1.5, a: 1.2, n: 1, p: 240, t: 'Relentless' }, // Iron Pact: Steel Avalanche, relentless
  { o: 1, g: 1, w: 0.8, v: 1.3, a: 1, n: 1, p: 480, t: 'Opportunist' }, // Atlantic Coalition: piles onto whoever is already fighting
  { o: 1.15, g: 1.2, w: 0.3, v: 2, a: 1, n: 1, p: 600, t: 'Cautious, never forgives a lost region' }, // Euro Accord: cautious, always retakes its land
  { o: 0.95, g: 0.9, w: 0.4, v: 1.3, a: 0.9, n: 1.4, p: 420, t: 'Expansionist' }, // Eastern Concord: expansionist
  { o: 1, g: 1, w: 1, v: 1.2, a: 1, n: 1, p: 360, t: 'Vulture, strikes the distracted' }, // Gulf Compact: vulture, strikes the distracted
  { o: 1.2, g: 1.2, w: 0.3, v: 2, a: 0.9, n: 1.2, p: 600, t: 'Defensive, never forgives a lost region' }, // Southern League: defensive
  { o: 0.9, g: 0.8, w: 0.5, v: 1.5, a: 1.1, n: 1, p: 300, t: 'Aggressive, attacks in waves' }, // Pan-African Front: waves of infantry
], P0 = { o: 1, g: 1, w: 0, v: 1, a: 1, n: 1, p: 0 };
// A rival's temperament and who it is fighting (region panel).
export function stance(f) {
  const S = G.S, w = S.war || {}, foes = new Set(); if (S.t - aiOf(f).pv < 600) foes.add('A');
  for (const key in w) if (S.t - w[key] < 600) { const [x, y] = key.split('>'); if (+x === f) foes.add(y); else if (y === String(f)) foes.add(x); }
  return PER[f].t + ' · ' + RANKS[aRank(aiOf(f))] + ' · Plan: ' + planOf(f).t + ' · ' + (foes.size ? 'at war with ' + [...foes].map(x => x === 'A' ? 'you' : 'the ' + MODE.fac[x].n).join(', ') : 'at peace');
}
// ---- AI war plans: each AI side picks a strategy per game and rethinks it every few minutes. Plans only move the same budget around. ----
// tr: peacetime share of income to troops, o: odds it needs, g: pause between offensives, n: appetite for neutral land, a: hostility to you,
// w: appetite for sides already at war, br: research branch, ex: builds exports even while researching, mix: weights for its battle units
const PLANS = {
  blitz: { t: 'Blitz', sp: 'oil', i: 'massing armour for a fast offensive', tr: 0.72, o: 0.85, g: 0.8, n: 1, a: 1.15, w: 0, br: 'a', mix: { tank: 1.6, arty: 0.8, heli: 0.9, drone: 0.8 } },
  fortress: { t: 'Fortress', sp: 'man', i: 'digging in along its borders', tr: 0.66, o: 1.3, g: 1.3, n: 0.8, a: 0.9, w: 0, br: 'f', mix: { arty: 1.6, heli: 0.8, drone: 0.8 } },
  economist: { t: 'Economist', sp: 'ind', i: 'building up industry and research', tr: 0.45, o: 1.2, g: 1.25, n: 1.2, a: 0.85, w: 0, br: 'e', ex: 1, mix: {} },
  air: { t: 'Air power', sp: 'oil', i: 'building an air war of helicopters and drones', tr: 0.6, o: 1, g: 1, n: 1, a: 1, w: 0, br: 'r', mix: { tank: 0.7, heli: 1.8, drone: 1.8 } },
  vulture: { t: 'Opportunist', sp: 'man', i: 'waiting to strike whoever is weakest', tr: 0.6, o: 0.95, g: 1, n: 1, a: 1, w: 0.6, br: '', mix: {} },
};
// how likely each side is to pick each plan (World Conquest faction index; campaigns use 0 = Iron Pact, 1 = Atlantic Coalition as the enemy)
const PW = [{ blitz: 3, fortress: 1, economist: 1, air: 1, vulture: 1 }, { air: 3, vulture: 2, blitz: 1, economist: 1, fortress: 1 },
  { fortress: 2, economist: 2, air: 1, blitz: 1, vulture: 1 }, { economist: 2, blitz: 2, air: 2, fortress: 1, vulture: 1 },
  { air: 3, vulture: 3, blitz: 1, economist: 1, fortress: 1 }, { fortress: 3, economist: 2, air: 1, blitz: 1, vulture: 1 },
  { blitz: 2, vulture: 2, fortress: 1, economist: 1, air: 1 }];
const pickW = w => { let x = Math.random() * Object.values(w).reduce((a, b) => a + b, 0); for (const k in w) if ((x -= w[k]) < 0) return k; return Object.keys(w)[0]; };
const eSide = f => (MODE.fac ? f : 0) | 0, ownN = f => Object.values(G.S.r).filter(r => r.o === 'E' && (!MODE.fac || (r.fc | 0) === f)).length;
export const planOf = f => { const a = aiOf(eSide(f)); if (!PLANS[a.pl]) { a.pl = pickW(PW[MODE.fac ? f | 0 : MODE.id === 'pact' ? 1 : 0] || PW[0]); a.pt = G.S.t; a.rn = ownN(f); } return PLANS[a.pl]; };
// Every few minutes each AI side reviews its plan: losing land -> dig in; a long build-up -> cash it in; otherwise sometimes change course.
function rethink(f) {
  const a = aiOf(eSide(f)), was = planOf(f), n = ownN(f), lost = (a.rn || n) - n, age = G.S.t - (a.pt || 0); let to = null;
  if (!n) return;
  if (lost >= 2 && a.pl !== 'fortress') to = 'fortress';
  else if (a.pl === 'economist' && age > 900) to = Math.random() < 0.5 ? 'blitz' : 'air';
  else if (a.pl === 'fortress' && lost <= 0 && age > 600) to = Math.random() < 0.5 ? 'blitz' : 'vulture';
  else if (Math.random() < 0.2) to = pickW(PW[MODE.fac ? f | 0 : MODE.id === 'pact' ? 1 : 0] || PW[0]);
  a.rn = n; if (!to || to === a.pl) return;
  a.pl = to; a.pt = G.S.t;
  const near = !MODE.fac || Object.keys(G.S.r).some(k => G.S.r[k].o === 'E' && (G.S.r[k].fc | 0) === f && NB[k].some(x => G.S.r[x].o === 'A'));
  if (near) log(`Intel: ${who(f).replace(/^The/, 'the')} is ${PLANS[to].i} (${was.t} \u2192 ${PLANS[to].t})`, 1);
}
// The AI's rank unlocks its units like yours: tanks at the motor pool's rank, rocket artillery, helicopters, drones, then air strikes and raids.
export const eRank = f => aRank(aiOf(eSide(f)));
export function eForce(f) {
  const rk = eRank(f), pl = planOf(f);
  return { rk, tank: rk >= BL.motor.r, arty: rk >= BL.arty.r, heli: rk >= BL.air.r, drone: rk >= BL.drone.r, air: rk >= ABL.air.r, mix: pl.mix, plan: pl.t };
}
function eOff(f) {
  const L = MODE.fac ? leader() : null, S = G.S, pl = planOf(f), P0f = MODE.fac ? PER[f] || P0 : P0,
    P = { ...P0f, o: P0f.o * pl.o, g: P0f.g * pl.g, n: P0f.n * pl.n, a: P0f.a * pl.a, w: P0f.w + pl.w }, a = MODE.fac && aiOf(f), want = Math.min(4, 1 + Math.floor(S.t / T.offT)), mine = x => x.side === 'E' && (x.fc | 0) === f;
  if (G.B.filter(mine).length + G.moves.filter(m => mine(m) && m.kind === 'convoy').length >= want) return;
  const eg = typeof S.eg === 'object' ? S.eg : (S.eg = {});
  if (MODE.eGap && S.t < (eg[f] || 0)) return; // slow campaigns: minimum seconds between a faction's offensives
  const own = k => S.r[k].o === 'E' && (S.r[k].fc | 0) === f, av = k => (S.r[k].p - keep(k)) * 0.7, id = t => t.o === 'A' ? 'A' : t.o === 'E' ? t.fc | 0 : null;
  const war = {}; for (const b of G.B) war[id(S.r[b.to])] = 1; // sides already fighting somewhere
  let best = null, bs = 0;
  for (const n in S.r) {
    const t = S.r[n]; if (own(n) || eTargeted(n) || busy(n) || t.sh > S.t) continue;
    if (t.o === 'A' && a && !(a.pv >= 0) && S.t < P.p && !(L && L.id === 'A' && L.n >= 12)) continue; // not at war with you yet
    const src = NB[n].filter(k => own(k) && av(k) >= 6).sort((x, y) => av(y) - av(x)); if (!src.length) continue;
    if (!MODE.fac && t.o === 'N' && front(n) && av(src[0]) - t.p * 1.2 < hold(n)) continue; // campaign: no land grab next to you that it could not hold
    src.length = !MODE.fac ? 1 : t.o === 'A' ? Math.min(2, src.length) : src.length; // campaign: one region attacks at a time; World Conquest: up to two against you, every bordering region against rivals and neutrals
    const tid = id(t), gang = L && L.n >= 12 && tid !== null ? (String(tid) === String(L.id) ? 1.5 : 0.7) : 1; // the world gangs up on the leader
    const s = src.reduce((x, k) => x + av(k), 0) / (t.p * Math.sqrt(defb(n)) + 2) * (t.o === 'A' ? 1.1 * P.a : 1) * (n === HQ ? 1.2 : 1) * gang * R(0.85, 1.15)
      * (t.lf === f && S.t - t.lt < 300 ? P.v : 1) * (a && tid !== null && String(a.gr) === String(tid) && S.t - a.gt < 300 ? 1.25 : 1) * (tid !== null && tid !== 'A' && war[tid] ? 1 + P.w : 1) * (t.o === 'N' ? P.n : 1) * (SPC[n] && MODE.fac ? (SPC[n] === pl.sp ? 1.3 : 1.1) : 1); // key regions, most of all the kind its plan needs
    if (s > bs) { bs = s; best = [src, n]; }
  }
  // aiEcon masses new troops next to the best target until the odds are good enough; it builds up against you only to retake its land or stop the leader
  if (a) { const t = best && S.r[best[1]]; a.tg = t && (t.o !== 'A' || t.lf === f || (L && L.id === 'A' && L.n >= 12)) ? best[1] : null; }
  // the longer a faction sits still, the lower the odds it accepts (stalemates break)
  if (!best || bs < T.eOdds * P.o * (a ? Math.max(0.7, 1 - (S.t - (a.lo || 0)) / 1500) : 1)) return;
  const [src, n] = best, t = S.r[n], tid = id(t);
  // World Conquest: against you a rival commits about 3.5x what it expects to need, so the warning gives you a fair chance to reinforce
  const all = src.reduce((x, k) => x + av(k), 0), sh = MODE.fac && t.o === 'A' ? Math.min(1, (t.p * Math.sqrt(defb(n)) + 2) * 3.5 / all) : 1;
  let tot = 0, eta = 0;
  for (const k of src) { const pw = av(k) * sh, d = travel(k, n) + (t.o === 'A' ? T.warn : 0); tot += pw; eta = Math.max(eta, d); S.r[k].p -= pw; send('E', 'convoy', k, n, mix(pw), { pw, fc: f, t: d, dur: d }); }
  if (MODE.eGap) eg[f] = S.t + MODE.eGap * P.g;
  let dw = false;
  if (a) { a.lo = S.t; const w = S.war || (S.war = {}), key = f + '>' + tid; // a new war (or one after 10 quiet minutes) makes the news
    if (tid !== null && !(S.t - w[key] < 600)) { dw = tid === 'A'; news(`${who(f)} declared war on ${dw ? 'you' : 'the ' + MODE.fac[tid].n}`, !dw && front(n), 1); }
    if (tid !== null) w[key] = S.t;
    if (t.lf === f && S.t - t.lt < 300 && tid !== null && tid !== 'A') news(`${who(f)} counterattacks to retake ${nm(n)}`, front(n)); }
  if (t.o === 'A') { log(`${who(f)} ${a && t.lf === f && S.t - t.lt < 300 ? 'counterattack' : 'forces'} massing toward ${nm(n)}: ${Math.round(tot)} strength, arriving in ${Math.round(eta)}s`, 1);
    toast(`${dw ? who(f) + ' declared war! ' : ''}${n === HQ ? 'Your HQ' : nm(n)}: ${Math.round(tot)} enemy strength arriving in ${Math.round(eta)}s. Send reserves!`); }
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
  if (!eForce(0).air && !MODE.fac) return; // no air force yet
  const S = G.S, t = [], b = !MODE.fac && G.B.find(b => b.side === 'A' && b.comp && S.r[b.to].o === 'E');
  if (b) { send('E', 'bomber', b.to, b.to, ZERO(), { pw: 0 }); toast('Bombers inbound: your assault on ' + nm(b.to)); return; } // campaign: it bombs your spearhead
  for (const k in S.r) if (S.r[k].o === 'A' && S.r[k].p > 4) { const src = NB[k].find(n => S.r[n].o === 'E') || NB[k].flatMap(n => NB[n]).find(n => S.r[n].o === 'E'); if (src) t.push([k, src]); }
  if (!t.length) return;
  const [k, src] = t[Math.floor(Math.random() * t.length)]; if (MODE.fac && !eForce(G.S.r[src].fc).air) return; // that rival has no air force yet
  send('E', 'bomber', src, k, ZERO(), { pw: 0, fc: G.S.r[src].fc }); toast('Bombers inbound: ' + nm(k));
}
// Allied AI: small local counterattacks at favorable odds, so the front moves both ways.
function aCounter() {
  const S = G.S; if (G.B.some(b => b.ai)) return;
  let best = null, bs = 0;
  for (const k in S.r) {
    const r = S.r[k]; if (r.o !== 'A' || r.p < 8 || busy(k)) continue;
    for (const n of NB[k]) { const t = S.r[n]; if (t.o !== 'E' || busy(n) || (MODE.me && !MODE.me.cont.includes(n))) continue; /* World Conquest: only retakes home land */ const s = r.p * 0.5 / (t.p * Math.sqrt(defb(n)) + 1); if (s > bs) { bs = s; best = [k, n]; } }
  }
  if (!best || bs < 1.5) return;
  const [k, n] = best, r = S.r[k], comp = scale(clone(r.comp), 0.5); scale(r.comp, 0.5); sync(r);
  battle('A', k, n, cpow(comp), { comp, ai: 1 }); log(`Local counterattack from ${nm(k)} into ${nm(n)}`);
}

// ---- abilities ----
function strike(type, k) {
  const r = G.S.r[k], a = ABL[type]; if (r.o !== 'E') return; if (MODE.fac) aiOf(r.fc).pv = G.S.t;
  const d = Math.min(r.p, Math.max(a.m, r.p * a.f) * (G.S.tk.f1 && type !== 'b2' ? 1.25 : 1) * (hasDoc(2) ? 1.5 : 1)); hit(r, d); const b = busy(k); if (b) b.def = r.p;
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

// ---- research: same tree and rules for you and every AI faction ----
// Each tech you already have makes the next one 12% dearer; underdogs research faster.
export const tcost = (id, tk = G.S.tk) => Math.round(TC[id === 'doc' ? 4 : +id[1]] * (MODE.incMul || 1) * 1.07 ** Object.keys(tk || {}).length * (tk === G.S.tk ? spOff('ind') : 1) / 50) * 50;
const tdur = (id, u = 0) => TD[id === 'doc' ? 4 : +id[1]] * (1 - 0.5 * u);
// Why tech id cannot be researched with tech set tk at rank rk ('' = it can).
export function techWhy(id, tk, rk) {
  if (tk[id]) return 'Researched';
  if (id === 'doc') return rk < 5 ? 'Needs ' + AB[5] : Object.keys(TECH).filter(b => tk[b + 3]).length < 2 ? 'Needs two tier-4 techs' : '';
  const t = +id[1]; return rk < t ? 'Needs ' + AB[t] : t && !tk[id[0] + (t - 1)] ? 'Needs ' + TECH[id[0]][1][t - 1][0] : '';
}

// ---- World Conquest: each AI faction runs your economy: income, export buildings, research, rank ----
const PB = ['a', 'r', 'f', 'r', 'e', 'f', 'a']; // each faction's favourite research branch
export const aiOf = f => (G.S.ai[f | 0] = G.S.ai[f | 0] || { f: 0, xp: 0, tk: {}, rs: null });
export const aRank = a => { let i = 0; while (i < 9 && a.xp >= RXP[i + 1]) i++; return i; };
function aiNext(a, f) {
  const rk = aRank(a); if (!techWhy('doc', a.tk, rk)) return 'doc';
  const br = [...new Set([planOf(f).br || PB[f], PB[f], 'e', 'a', 'f', 'r'])];
  for (let t = 0; t < 4; t++) for (const b of br) if (!techWhy(b + t, a.tk, rk)) return b + t;
}
// Unrest: thinly held conquests outside the owner's home continent can revolt to neutral in their first 5 minutes.
function unrest() {
  const S = G.S;
  for (const k in S.r) {
    const r = S.r[k]; if (r.o === 'N' || !r.ct || S.t - r.ct > 300 || r.p >= (MODE.fac ? 10 : T.parti) || busy(k) || k === HQ) continue;
    if (!MODE.fac) { if (r.o === 'A' && MODE.coreSet.has(k) && Math.random() < 0.08) { log(`Partisans rose up in ${nm(k)}`, 1); fall(k, 10 + r.p); } continue; } // campaign: the enemy's occupied homeland fights back
    const home = r.o === 'A' ? MODE.me && MODE.me.cont : MODE.fac[r.fc | 0].cont; if (home && home.includes(k)) continue;
    if (Math.random() < 0.06) { const was = r.o === 'A' ? MODE.pp : 'the ' + facN(k); r.lf = r.o === 'A' ? 'A' : r.fc | 0; r.lt = S.t; r.o = 'N'; r.p = 10; delete r.comp; delete r.fc; r.ex = 0; log(`Revolt in ${nm(k)}: it broke away from ${was}`, 1); emit('fall', k); }
  }
}
function aiEcon(dt) {
  const S = G.S, m = MODE.incMul || 1;
  MODE.fac.forEach((F, f) => {
    if (f === S.fac) return;
    const mine = Object.keys(S.r).filter(k => S.r[k].o === 'E' && (S.r[k].fc | 0) === f); if (!mine.length) return;
    const a = aiOf(f), got = incOf('E', f) * dt, rk = aRank(a); a.xp += dt * 0.25;
    if ((a.sd = (a.sd || 180) - dt) <= 0) { a.sd = 180; a.f += (400 + 200 * rk) * m; } // supply drop, like yours
    const hl = a.hq || 1, hc = Math.round(BL.hq.c * 1.8 ** hl); if (hl < 6 && rk >= hl - 1 && a.f >= hc) { a.f -= hc; a.hq = hl + 1; } // HQ upgrades, like yours
    if (a.rs && (a.rs.t -= dt) <= 0) { a.tk[a.rs.id] = 1; if (a.rs.id === 'doc') log(`The ${F.n} adopted its ${DOC[f][0]} doctrine`, 1); a.rs = null; }
    const foe = n => S.r[n].o === 'A' || (S.r[n].o === 'E' && (S.r[n].fc | 0) !== f);
    const press = k => Math.max(0, ...NB[k].filter(foe).map(n => S.r[n].p)) / (S.r[k].p + 1);
    const fr = mine.filter(k => NB[k].some(foe));
    const hit = x => S.r[x.to].o === 'E' && (S.r[x.to].fc | 0) === f && (x.fc | 0) !== f; // under attack, or a column on its way
    const att = G.B.some(hit) || G.moves.some(x => x.kind === 'convoy' && hit(x)), threat = att || fr.some(k => press(k) > 1.5) || S.t - a.gt < 90; // attacked, outnumbered, or just lost land
    // Split income like a player would: mostly troops under threat, otherwise invest in the economy and research.
    const pl = planOf(f), tr = threat ? 0.9 : pl.tr; a.f += got * (1 - tr); let buy = got * tr;
    if (G.B.some(hit) && a.f > 0) { buy += a.f * 0.5; a.f *= 0.5; } // dip into savings only while actually under attack
    const nx = aiNext(a, f), keepF = Math.max(nx ? tcost(nx, a.tk) : 0, 1000 * m) * 1.5; if (a.f > keepF) { const x = (a.f - keepF) * 0.25; buy += x; a.f -= x; } // no idle war chest beyond the next purchase
    const rsch = !a.rs && aiNext(a, f);
    if (rsch) { const id = aiNext(a, f), c = tcost(id, a.tk); if (a.f >= c) { a.f -= c; a.rs = { id, t: tdur(id, under('E', f)) }; } }
    if (!rsch || pl.ex) {
      const k = mine.filter(k => (S.r[k].ex || 0) < 3 && !busy(k)).sort((x, y) => fr.includes(x) - fr.includes(y) || EXT[EXP[y]][1] - EXT[EXP[x]][1])[0];
      const c = k && exCost(k, a.tk); if (k && a.f >= c) { a.f -= c; S.r[k].ex = (S.r[k].ex || 0) + 1; }
    }
    // Troops: about what a player gets per dollar, with the same rank and tech bonuses.
    const t = a.tk, pw = buy / 100 * 1.3 * (F.big ? 1.3 : 1) / strain('E', f) / (spOff('oil', 'E', f) * spOff('man', 'E', f) * spOff('ind', 'E', f)) * (1 + 0.5 * under('E', f)) * (1 + 0.05 * aRank(a)) * (1 + 0.05 * ['a0', 'f3', 'r1', 'r3'].filter(x => t[x]).length + (t.doc && [0, 1, 6].includes(f) ? 0.1 : 0));
    const stage = !att && a.tg && !mine.includes(a.tg) && NB[a.tg].filter(k => mine.includes(k)).sort((x, y) => S.r[y].p - S.r[x].p)[0]; // mass next to the planned target
    const to = stage || fr.sort((x, y) => press(y) - press(x))[0] || mine.find(k => NB[k].some(n => S.r[n].o === 'N')) || mine[0];
    S.r[to].p += pw;
  });
}

// ---- orders (3 active missions) ----
function newOrder(last, have0 = G.S.ord.map(o => o.type)) {
  const S = G.S, have = [...have0, last], ty = ['cap', 'sec', 'led', 'kills', 'rec'].filter(t => !have.includes(t));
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
// Promotion: pick one of two operations: a bigger version of an order with a large cash reward. Kept apart from the 3 orders.
export function opChoices() {
  const a = newOrder(null, []), b = newOrder(a.type, []);
  return [a, b].map(o => { const n = o.type === 'led' ? Math.max(2, Math.ceil(o.n * 1.5)) : o.n > 1 ? Math.ceil(o.n * 1.5 / (o.type === 'kills' ? 5 : 1)) * (o.type === 'kills' ? 5 : 1) : 1;
    return { ...o, op: 1, n, txt: o.txt.replace(/\d+/, n).replace('battle you', 'battles you'), $: Math.round(o.$ * 3 * (o.type === 'rec' ? n / o.n : 1) / 50) * 50, xp: Math.round(o.xp * 1.5) }; });
}
// Order text with the unit name of the faction you play now (names change with the faction; saved text can be stale).
export const otx = o => o.u ? `Recruit ${o.n} × ${U[o.u].n}` : o.txt;
export function fillOrders() { while (G.S.ord.length < 3) G.S.ord.push(newOrder()); }
export function prog(type, x, k) {
  const S = G.S;
  S.ord.forEach((o, i) => {
    if (o.type !== type || (o.k && o.k !== k) || (o.u && o.u !== k)) return;
    o.got += x; if (o.got < o.n) return;
    S.f += o.$; gain(o.xp); log(`Order complete: ${otx(o)} (+$${o.$}, +${o.xp} XP)`, 1); toast('Order complete: ' + otx(o));
    emit('order:done', o); S.ord.splice(i, 1, newOrder(o.type));
  });
  const p = S.op; if (!p || p.type !== type || (p.k && p.k !== k) || (p.u && p.u !== k)) return;
  p.got += x; if (p.got < p.n) return;
  S.op = null; S.f += p.$; gain(p.xp); log(`Operation complete: ${otx(p)} (+$${p.$}, +${p.xp} XP)`, 1); toast('Operation complete: ' + otx(p)); emit('order:done', p);
}

// ---- main loop: one simulation step of dt seconds ----
export function tick(dt) {
  if (G.paused || G.hold || G.over || G.away || G.S.pick) return;
  const S = G.S; S.t += dt; S.f += inc() * dt; S.sup = Math.max(0, S.sup - dt); gain(dt * 0.25 * (1 + under('A'))); // XP for holding the line, like the AI
  for (const a in S.cd) S.cd[a] = Math.max(0, S.cd[a] - dt);
  if (!MODE.fac) aiOf(0).xp += dt * 0.5; // the campaign enemy ranks up over the war, like you
  if ((S.npl = (S.npl ?? 240) - dt) <= 0) { S.npl = 240; for (let f = 0; f < (MODE.fac ? MODE.fac.length : 1); f++) if (!MODE.fac || f !== S.fac) rethink(f); }
  // ramps with time, plus a last-stand boost when the Pact is down to its last regions
  const ramp = (1 + S.t / T.eRamp) * (1 + 0.3 * Math.max(0, 5 - cnt('E'))) * (1 + 0.06 * (spc('oil', 'E') + spc('man', 'E') + spc('ind', 'E'))); // its key regions help it too

  for (const k in S.r) {
    const r = S.r[k];
    if (r.o === 'E') { if (!MODE.fac) r.p = Math.min(eCap(k), r.p + dt * T.eProd * MODE.eProd * (INC[k] || 2) * (k === CAPITAL ? 3 : MODE.coreSet
.has(k) ? 1 : 0.5) * ramp); }
    else if (r.o === 'N') { if (r.p < 25) r.p += dt * 0.02; }
    else if (r.o === 'A') { if (!r.comp) r.comp = { ...ZERO(), inf: r.p }; const h = k === HQ ? 2 : 1; if (r.p < T.milCap * h && !busy(k)) r.comp.inf += dt * T.mil * h; sync(r); }

  }
  for (const b of [...G.B]) fight(b, dt);
  for (const m of [...G.moves]) { m.t -= dt; if (m.t <= 0) { G.moves = G.moves.filter(x => x !== m); arrive(m); } }
  if ((S.nx -= dt) <= 0) { S.nx = Math.max(10, 70 - S.t / 15) * R(0.8, 1.2); eOffensive(); }
  if ((S.ne -= dt) <= 0) { S.ne = 8; eReinforce(); }
  if ((S.na -= dt) <= 0) { S.na = R(10, 16); aCounter(); }
  if (!S.rs && S.rq && S.rq.length) { S.rq = S.rq.filter(id => !S.tk[id]); const id = S.rq.find(id => !techWhy(id, S.tk, rank()) && S.f >= tcost(id)); if (id) { S.rq = S.rq.filter(x => x !== id); A.research(id); } }
  if ((S.nu = (S.nu || 20) - dt) <= 0) { S.nu = 20; unrest(); }
  if (S.rs && (S.rs.t -= dt) <= 0) { const id = S.rs.id; S.tk[id] = 1; S.rs = null; gain(id === 'doc' ? 60 : 10 + 10 * +id[1]); log('Research complete: ' + techName(id), 1); toast('Research complete: ' + techName(id)); emit('tech', id); }
  if (MODE.fac && (S.nai = (S.nai || 0) - dt) <= 0) { S.nai = 5; aiEcon(5); }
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
    else { msg = nm(o.reg) + ' has fallen.'; fall(o.reg, (o.b ? o.b.atk : o.D) * 0.5, o.b && o.b.fc); }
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
  secureCost: k => Math.round((300 + G.S.r[k].p * 40) * (MODE.fac ? 1.5 : 1) * (1 + 0.3 * (G.S.ns || 0))), // each country you win over costs 30% more than the last
  secure(k) {
    const r = G.S.r[k], c = A.secureCost(k); if (G.S.f < c || r.o !== 'N' || !front(k) || busy(k)) return;
    G.S.f -= c; G.S.ns = (G.S.ns || 0) + 1; r.o = 'A'; r.comp = { ...ZERO(), inf: 8 + 2 * (INC[k] || 2) }; r.sh = G.S.t + 60; r.ct = G.S.t; sync(r); gain(15); log(nm(k) + ' joined ' + MODE.pp); toast(nm(k) + ' secured'); emit('capture', k); prog('sec', 1); checkWin(k); return true;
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
    if (abilityWhy(type, k)) return; const a = ABL[type], S = G.S; S.f -= a.c; S.cd[type] = a.cd * (S.tk.f0 ? 0.75 : 1) * (type === 'para' && hasDoc(1) ? 0.5 : 1);
    if (type === 'para') { const f = G.force; take(f); G.force = ZERO(); send('A', 'para', base(k), k, f); log('Paratroopers in the air toward ' + nm(k), 1); }
    else send('A', 'bomber', base(k), k, ZERO(), { ab: type });
    emit('ability', { type, k }); return true;
  },
  fortCost: k => FORT[G.S.r[k].fort || 0],
  fortify(k) {
    const r = G.S.r[k], l = r.fort || 0; if (r.o !== 'A' || l >= FORT.length || G.S.f < FORT[l]) return;
    G.S.f -= FORT[l]; r.fort = l + 1; log(`${nm(k)} fortified to level ${l + 1}`); emit('build', 'fort'); return true;
  },
  buildCost: k => Math.round(BL[k].c * 1.8 ** G.S.b[k] * spOff('ind')),
  build(k) { const l = G.S.b[k], c = A.buildCost(k); if (G.S.f < c || l >= 6 || rank() < BL[k].r + Math.max(0, l - 1)) return; G.S.f -= c; G.S.b[k]++; gain(5); log(BL[k].n + (l ? ' upgraded to level ' + (l + 1) : ' built')); emit('build', k); return true; },
  buy(k, n) { if (!upw(k) || G.S.f < uc(k) * n) return; G.S.f -= uc(k) * n; G.S.res[k] += n; emit('buy', { k, n }); prog('rec', n, k); return true; },
  // After a capture: 'stab' = provisional government (full income, keep garrison);
  // 'req' = requisition assets (cash now, garrison -40%, half income for 4 min).
  reqAmt: k => Math.round((inc() * 25 + (INC[k] || 2) * 120) / 50) * 50,
  postCapture(k, how) {
    const r = G.S.r[k]; if (r.o !== 'A') return;
    if (how === 'req') { const c = A.reqAmt(k); G.S.f += c; for (const u in r.comp) r.comp[u] = Math.floor(r.comp[u] * 0.6); if (!Object.values(r.comp).some(v => v > 0)) r.comp.inf = 1; sync(r); r.req = G.S.t + 240; log(`Requisitioned ${nm(k)}: oil and industrial assets seized (+$${fm(c)})`, 1); emit('supply', c); }
    else { gain(10); log(`Provisional government installed in ${nm(k)}`); }
    save(); return true;
  },
  research(id) {
    const S = G.S, c = tcost(id); S.rq = S.rq || [];
    if (S.rs) { if (S.tk[id] || S.rs.id === id || S.rq.includes(id) || S.rq.length >= 3) return; S.rq.push(id); log('Queued: ' + techName(id)); return true; }
    if (techWhy(id, S.tk, rank()) || S.f < c) return;
    S.f -= c; S.rs = { id, t: tdur(id, under('A')) }; log('Research started: ' + techName(id)); return true;
  },
  export(k) {
    const r = G.S.r[k], c = exCost(k); if (r.o !== 'A' || (r.ex || 0) >= 3 || G.S.f < c) return;
    G.S.f -= c; r.ex = (r.ex || 0) + 1; gain(8); log(`${EXT[EXP[k]][0]} ${r.ex > 1 ? 'upgraded to level ' + r.ex : 'built'} in ${nm(k)}`); emit('build', 'ex'); return true;
  },
  supplyAmt: () => Math.round((400 + 200 * rank()) * (MODE.incMul || 1) / 50) * 50, // fixed by rank, not income
  supply() { const S = G.S; if (S.sup > 0) return; const a = A.supplyAmt(); S.f += a; S.sup = 180; log(`Supply drop collected (+$${a})`); emit('supply', a); return true; },
  // World Conquest: take command of faction f (its regions become yours, the other factions stay AI).
  playAs(f) {
    const S = G.S; if (!S.pick || !MODE.fac[f]) return false;
    for (const k in S.r) { const r = S.r[k]; if (r.o === 'E' && (r.fc | 0) === f) { r.o = 'A'; delete r.fc; r.comp = { ...ZERO(), inf: r.p }; sync(r); } }
    S.fac = f; S.hq = MODE.fac[f].core; setHQ(S.hq); setFac(f); S.pick = 0;
    log('You command the ' + MODE.fac[f].n, 1); save(); emit('change'); return true;
  },
};
if (!G.S.ord.length) fillOrders();
export { cnt };

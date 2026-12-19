// COMMAND BATTLE commander AI. aiStep(T, dt, side): thinks every ~1.5 s for `side` using only what that side can see.
// Defender: holds objectives from cover, keeps a reserve, counterattacks lost flags, pulls broken/weak squads back.
// Attacker: picks a main objective, sets a base of fire (MG/tank/IFV/sniper), flanks with rifle squads along covered spots away
// from known MGs, smokes open ground before the rush, artillery on the strongest known cluster, AT teams hunt tanks, tanks stay
// behind the infantry when AT is about. Private state lives in T.ai[side].
import { CS, TERR, KIND, SUPPORT } from './model.js';
import { order, callArty, callAir } from './sim.js';
import { los } from './geo.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const usable = s => s.state !== 'dead' && s.state !== 'routed';
const ground = s => usable(s) && !KIND[s.kind].fly;
const terrAt = (T, x, y) => { const i = Math.floor(x / CS), j = Math.floor(y / CS); return i < 0 || j < 0 || i >= T.gw || j >= T.gh ? -1 : T.c[j * T.gw + i]; };

function init(T, side) {
  const o = T.o || {}, k = side === 'E' ? clamp(Math.sqrt((o.D || 1) / (o.A || 1)), 0.8, 1.25) : 1;
  const A = { side, foe: side === 'A' ? 'E' : 'A', att: (T.mode === 'atk') === (side === 'A'), fy: side === 'A' ? -1 : 1, k, iv: clamp(1.5 / k, 1.2, 1.9), t: 0.3, mem: {}, R: {}, main: null, flank: 1, nextArty: 0, smokeReq: null };
  const z = T.dz[side]; A.home = { x: z.x + z.w / 2, y: z.y + z.h / 2 };
  const mine = T.sq.filter(s => s.side === side), rifles = mine.filter(s => s.kind === 'rifle');
  for (const s of mine) {
    const r = A.R[s.id] = { role: s.kind === 'rifle' ? 'man' : s.kind === 'at' ? 'at' : s.kind === 'mortar' ? 'mort' : KIND[s.kind].veh ? 'armor' : 'fire', hx: s.x, hy: s.y };
    if (!A.att && s.kind === 'rifle') { r.role = 'guard'; r.obj = nearObj(T, s).id; }
  }
  if (A.att) { // split rifles: most flank, one fixes frontally, one follows as reserve (if enough)
    rifles.forEach((s, n) => { A.R[s.id].role = rifles.length >= 3 && n === rifles.length - 1 ? 'res' : rifles.length >= 4 && n === 0 ? 'fix' : 'man'; A.R[s.id].lat = 110 + n * 45; });
  } else if (rifles.length >= 3) { const back = rifles.reduce((b, s) => (s.y - b.y) * A.fy < 0 ? s : b); A.R[back.id].role = 'res'; }
  return A;
}
const nearObj = (T, p, f = () => true) => T.obj.filter(f).reduce((b, o) => !b || dist(o, p) < dist(b, p) ? o : b, null);

// ---- perception: remember enemies the side can see (sim flags; LOS fallback) ----
function sense(T, A) {
  const mine = T.sq.filter(s => s.side === A.side && usable(s));
  for (const s of T.sq) {
    if (s.side !== A.foe) continue;
    if (s.state === 'dead') { delete A.mem[s.id]; continue; }
    let vis = A.side === 'E' ? s.seenE : s.seen;
    if (vis === undefined) vis = mine.some(m => dist(m, s) < KIND[m.kind].rng + 80 && los(T, m.x, m.y, s.x, s.y) > 0.3);
    if (vis) A.mem[s.id] = { id: s.id, x: s.x, y: s.y, k: s.kind, t: T.time, w: KIND[s.kind].cost * (s.str ?? 1) };
  }
  for (const id in A.mem) if (T.time - A.mem[id].t > 50) delete A.mem[id];
  for (const sh of T.shells) if (sh.side === A.foe && sh.kind === 'smoke' && sh.t < 3) A.fsm = { x: sh.x, y: sh.y, t: T.time }; // enemy smoke going down
  A.known = Object.values(A.mem);
}
const knownNear = (A, p, r, f) => A.known.filter(m => (!f || f(m.k)) && dist(m, p) < r);
const weightNear = (A, p, r) => knownNear(A, p, r).reduce((s, m) => s + m.w, 0);
const isArmor = k => k === 'tank' || k === 'ifv', isAT = k => k === 'at' || k === 'tank', isFire = k => k === 'mg' || k === 'tank' || k === 'ifv';
// ground targets this ground squad can hurt (its own fire still takes shots at aircraft in range; chasing them on foot is pointless)
const hurts = s => k => !KIND[k].fly && (!KIND[k].veh || KIND[s.kind].at > 0);

// best covered/elevated passable cell within rad of (x,y); vehicles look for tree/building edges (hull-down)
function spot(T, x, y, rad, veh, avoid) {
  const ci = Math.floor(x / CS), cj = Math.floor(y / CS), rc = Math.max(1, Math.ceil(rad / CS)); let best = null, bs = -9;
  for (let b = cj - rc; b <= cj + rc; b++) for (let a = ci - rc; a <= ci + rc; a++) {
    if (a < 0 || b < 0 || a >= T.gw || b >= T.gh) continue;
    const t = T.c[b * T.gw + a], P = TERR[t]; if (!(veh ? P.veh : P.inf)) continue;
    const px = (a + 0.5) * CS, py = (b + 0.5) * CS;
    let s = (veh ? 0 : P.cover) + 0.35 * T.h[b * T.gw + a] - 0.35 * Math.hypot(a - ci, b - cj) / rc + Math.random() * 0.05;
    if (veh) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = terrAt(T, px + u * CS, py + v * CS); if (n >= 0 && TERR[n].blk > 0.3) s += 0.12; }
    if (avoid) for (const m of avoid) if (Math.hypot(m.x - px, m.y - py) < 120) s -= 0.5;
    if (s > bs) { bs = s; best = { x: px, y: py }; }
  }
  return best || { x, y };
}
// issue an order only when it differs from the last one we gave
function go(T, s, r, x, y, t = 'move') {
  if (r.gx != null && Math.hypot(r.gx - x, r.gy - y) < 30 && r.gt === t && s.ord && s.ord.t !== 'idle') return;
  if (Math.hypot(s.x - x, s.y - y) < 18 && t !== 'fast') return;
  r.gx = x; r.gy = y; r.gt = t; order(T, s, { t, x: clamp(x, 10, T.W - 10), y: clamp(y, 10, T.H - 10) });
}
function engage(T, s, r, m) { if (r.tgt === m.id && s.ord && s.ord.t === 'attack') return; r.tgt = m.id; r.gx = null; order(T, s, { t: 'attack', tgt: m.id, x: m.x, y: m.y }); }
function hold(T, s, r) { if (s.ord && (s.ord.t === 'hold' || s.ord.t === 'attack')) return; r.gx = null; order(T, s, { t: 'hold' }); }
// fraction of open cells on the straight line a->b (0 = all cover)
function openness(T, a, b) { let n = 0, o = 0; const k = Math.ceil(dist(a, b) / 40); for (let q = 1; q < k; q++) { const t = terrAt(T, a.x + (b.x - a.x) * q / k, a.y + (b.y - a.y) * q / k); n++; if (t >= 0 && TERR[t].cover < 0.2 && TERR[t].blk < 0.2) o++; } return n ? o / n : 0; }

// bounding overwatch: squads of alternating parity move in ~150 px legs while the others cover; true when arrived
function bound(T, A, s, r, p, t = 'move') {
  const d = dist(s, p); if (d < 45) { r.leg = null; return true; }
  if ((Math.floor(T.time / 11) + s.id) % 2) { if (!r.leg || dist(s, r.leg) < 35) { hold(T, s, r); r.leg = null; return false; } }
  if (!r.leg || dist(s, r.leg) < 35) { const L = Math.min(150, d); r.leg = d < 190 ? p : spot(T, s.x + (p.x - s.x) / d * L, s.y + (p.y - s.y) / d * L, 50); }
  go(T, s, r, r.leg.x, r.leg.y, t); return false;
}
// specialists shared by both roles; return true if the squad was handled
function special(T, A, s, r) {
  const K = KIND[s.kind];
  if (K.fly) { airAI(T, A, s, r); return true; }
  if (s.state === 'broken') { if (r.st !== 'rally') { r.st = 'rally'; r.gx = null; const p = A.att ? A.home : spot(T, s.hx ?? s.x, (s.hy ?? s.y) - A.fy * 160, 80); order(T, s, { t: 'retreat', x: p.x, y: p.y }); } return true; }
  if (r.st === 'rally') { if (s.state === 'ok') r.st = null; else return true; }
  if (s.state === 'pinned') return true;
  if (K.veh && s.veh.ct != null) { // critical: pull back out of the fight, keep shooting from the rear
    if (!r.crit) { r.crit = 1; const p = spot(T, s.x, s.y - A.fy * 260, 90, 1); r.cp = p; order(T, s, { t: 'fast', x: p.x, y: p.y }); r.gx = null; }
    else if (dist(s, r.cp) < 40 || s.ord.t === 'idle') { const tg = knownNear(A, s, K.rng, hurts(s))[0]; tg ? engage(T, s, r, tg) : hold(T, s, r); }
    return true;
  }
  if (s.kind === 'at' || (s.kind === 'tank' && !A.att)) { // tank hunting
    const tk = knownNear(A, s, s.kind === 'at' ? 700 : K.rng, isArmor).sort((a, b) => dist(a, s) - dist(b, s))[0];
    if (tk) { if (dist(tk, s) < K.rng * 0.9) engage(T, s, r, tk); else { const d = dist(tk, s), p = spot(T, tk.x + (s.x - tk.x) / d * K.rng * 0.75, tk.y + (s.y - tk.y) / d * K.rng * 0.75, 80); go(T, s, r, p.x, p.y, 'sneak'); } return true; }
  }
  if (s.kind === 'mortar') {
    const tg = A.known.filter(m => { const d = dist(m, s); return d < K.rng && d > K.minRng && hurts(s)(m.k); }).sort((a, b) => weightNear(A, b, 90) - weightNear(A, a, 90))[0];
    if (tg) { engage(T, s, r, tg); return true; }
    if (A.att && A.main && dist(s, A.main) > K.rng * 0.8) { const p = spot(T, (s.x + A.main.x) / 2, A.main.y - A.fy * K.rng * 0.7, 60); go(T, s, r, p.x, p.y); return true; }
    hold(T, s, r); return true;
  }
  return false;
}

// ---------- defender ----------
// a callout for the player when the enemy commander makes a visible move
const say = (T, A, t, p) => { if (A.side !== 'E') return; T.msgs.push({ t, side: 'E', x: p.x, y: p.y, life: 3 }); if (T.msgs.length > 6) T.msgs.shift(); };
// ---- commander: reads the fight every 3 s and moves troops where they tip the balance ----
// Per held flag: enemy pressure (known enemies close, plus own squads taking fire from shooters it can't see) against
// what holds it (dug-in squads count for more). A flag that help can save gets the nearest spare squads, sent in on the
// side away from the attackers; one that can't be saved is given up, its guards fall back and the guns are called on it.
const pw = s => KIND[s.kind].cost * (s.str ?? 1);
function command(T, A, gnd) {
  if (T.time < (A.cmdT ?? 0)) return; A.cmdT = T.time + 3;
  const held = T.obj.filter(o => o.own === A.side); if (!held.length) return;
  const F = held.map(o => {
    let e = weightNear(A, o, 300) + 0.5 * (weightNear(A, o, 480) - weightNear(A, o, 300));
    for (const s of gnd) if (T.time - (s._hitT ?? -99) < 4 && nearObj(T, s) === o && !knownNear(A, s, 400).length) e += 3; // shot at by someone unseen
    const f = gnd.filter(s => dist(s, o) < 230 && !KIND[s.kind].indirect).reduce((w, s) => w + pw(s) * (s.dug ? 1.6 : 1.2), 0);
    return { o, e, f };
  });
  const quiet = q => q.e < 1, busyHere = (s, r) => r.task || (r.role === 'counter' && A.ca) || s.state !== 'ok';
  // spare squads: the reserve, armour/MGs with nothing to shoot, guards of quiet flags (one stays behind while enemies are about)
  const spare = [];
  for (const q of F) if (quiet(q)) gnd.filter(s => A.R[s.id]?.role === 'guard' && A.R[s.id].obj === q.o.id && !busyHere(s, A.R[s.id])).sort((a, b) => pw(a) - pw(b)).slice(A.known.length ? 1 : 0).forEach(s => spare.push(s));
  for (const s of gnd) { const r = A.R[s.id]; if (r && !busyHere(s, r) && (r.role === 'res' || ((r.role === 'fire' || r.role === 'armor') && s.kind !== 'mortar' && !knownNear(A, s, KIND[s.kind].rng, hurts(s)).length))) spare.push(s); }
  // release tasks whose flag has gone quiet for a while
  for (const s of gnd) { const r = A.R[s.id], t = r && r.task; if (!t) continue; const q = F.find(x => x.o.id === t.o); if (!q || (quiet(q) && T.time - t.t0 > 25) || T.time - t.t0 > 120) { r.task = null; r.hx = t.hx; r.hy = t.hy; if (t.obj) r.obj = t.obj; r.gx = null; } }
  const hot = F.filter(q => q.e >= 5 && q.e > q.f * 0.8 && T.time - (A['fb' + q.o.id] ?? -99) > 60).sort((a, b) => (b.e - b.f) - (a.e - a.f))[0];
  if (!hot) return;
  const o = hot.o, avail = spare.filter(s => dist(s, o) < 900).sort((a, b) => dist(a, o) - dist(b, o)), W = avail.reduce((w, s) => w + pw(s), 0);
  const ec = knownNear(A, o, 480), cx = ec.length ? ec.reduce((x, m) => x + m.x, 0) / ec.length : o.x;
  if (hot.f + W * 1.2 >= hot.e * 0.75) { // help can hold it: commit just enough, nearest first
    let got = hot.f, n = 0;
    for (const s of avail) {
      if (got >= hot.e * 1.1) break; const r = A.R[s.id];
      const side = cx > o.x ? -1 : 1, p = spot(T, o.x + side * (60 + n * 35), o.y - A.fy * 45, 70, !!KIND[s.kind].veh, ec);
      r.task = { o: o.id, x: p.x, y: p.y, t0: T.time, hx: r.hx, hy: r.hy, obj: r.obj }; if (r.role === 'guard') r.obj = o.id; r.hx = p.x; r.hy = p.y; r.gx = null;
      got += pw(s) * 1.2; n++;
    }
    if (n && T.time - (A['rs' + o.id] ?? -99) > 40) { A['rs' + o.id] = T.time; say(T, A, 'Enemy moving reinforcements toward ' + (o.name || o.id), o); }
  } else if (hot.e >= 9 && hot.e > 2.5 * (hot.f + W)) { // can't be held: pull out to the nearest flag that can, then shell this one
    const to = F.filter(q => q !== hot && q.e < q.f * 2 + 4).sort((a, b) => dist(a.o, o) - dist(b.o, o))[0]; if (!to) return;
    A['fb' + o.id] = T.time;
    for (const s of gnd) { const r = A.R[s.id]; if (!r || dist(s, o) > 260 || KIND[s.kind].indirect || s.state === 'broken') continue;
      const p = spot(T, to.o.x + (Math.random() - 0.5) * 140, to.o.y - A.fy * 35, 70, !!KIND[s.kind].veh); r.task = null; if (r.role === 'guard' || r.role === 'res') { r.role = 'guard'; r.obj = to.o.id; } r.hx = p.x; r.hy = p.y; r.gx = null; order(T, s, { t: 'retreat', x: p.x, y: p.y }); }
    A.prepAt = { x: o.x, y: o.y, t: T.time + 8 };
    say(T, A, 'Enemy pulling back from ' + (o.name || o.id), o);
  }
}
function defend(T, A) {
  const mine = T.sq.filter(s => s.side === A.side && usable(s)), gnd = mine.filter(ground);
  const lost = T.obj.filter(o => o.own !== A.side).sort((a, b) => weightNear(A, a, 200) - weightNear(A, b, 200));
  for (const o of T.obj) if (o.own === A.side) A['l' + o.id] = T.time;
  command(T, A, gnd);
  // counterattack a lost flag only once the enemy's main force has moved on from it: hit what they left behind
  const tgt = lost.find(o => T.time - (A['l' + o.id] ?? 0) > 20 / A.k && weightNear(A, o, 220) <= Math.max(6, gnd.reduce((w, s) => w + pw(s), 0) * 0.45));
  // threatened own flag (enemy close): the reserve reinforces it before it falls
  const hot = T.obj.filter(o => o.own === A.side && weightNear(A, o, 240) >= 4).sort((a, b) => weightNear(A, b, 240) - weightNear(A, a, 240))[0];
  // counterattack group for a lost flag: reserve + up to 2 guards from quiet flags (+ armour if no AT seen there).
  // It stages out of sight, calls prep fire / smoke, waits for it to land, then goes in together.
  let C = A.ca;
  if (C && (!tgt || C.o !== tgt.id)) C = A.ca = null;
  if (tgt && !C) {
    C = A.ca = { o: tgt.id, st: 'stage', t0: T.time, tw: 0 }; let n = 0;
    const quiet = r => { const o = T.obj.find(q => q.id === r.obj); return o && o.own === A.side && weightNear(A, o, 320) === 0 && gnd.filter(q => A.R[q.id]?.role === 'guard' && A.R[q.id].obj === o.id).length > 1; };
    for (const s of gnd) { const r = A.R[s.id]; if (r && !r.task && (r.role === 'res' || (r.role === 'guard' && n < 2 && quiet(r) && ++n))) { r.role = 'counter'; r.sp = null; r.gx = null; } }
  }
  if (C && C.st === 'stage') {
    const cs = gnd.filter(s => A.R[s.id]?.role === 'counter');
    if (!cs.length) A.ca = C = null;
    else if (T.time - C.t0 > 30 || cs.every(s => A.R[s.id].sp && dist(s, A.R[s.id].sp) < 60)) {
      C.st = 'go'; C.t1 = T.time;
      if (weightNear(A, tgt, 150) && !mine.some(s => dist(s, tgt) < SUPPORT.arty.r + 60)) { A.prep = { x: tgt.x, y: tgt.y }; C.tw = T.time + 9; }
      const c0 = cs[0]; if (openness(T, c0, tgt) > 0.45 && weightNear(A, tgt, 220)) { A.smokeReq = { x: (c0.x + tgt.x) / 2, y: (c0.y + tgt.y) / 2 }; C.tw = Math.max(C.tw, T.time + 4); }
      say(T, A, 'Enemy counterattack on ' + (tgt.name || tgt.id) + '!', tgt);
    }
  } else if (C && C.st === 'go' && T.time - C.t1 > 80) { C.st = 'stage'; C.t0 = T.time; for (const s of gnd) { const r = A.R[s.id]; if (r && r.role === 'counter') r.sp = null; } }
  for (const s of mine) {
    const r = A.R[s.id] || (A.R[s.id] = { role: s.wave ? 'counter' : 'fire', hx: s.x, hy: s.y }); // reinforcements go straight into the counterattack
    if (special(T, A, s, r)) continue;
    // weakened guards fall back into reserve, fresh reserve may take their place
    if (r.role === 'guard' && (s.str ?? 1) < 0.35 && mine.filter(q => A.R[q.id]?.obj === r.obj).length > 1) { r.role = 'res'; r.obj = null; const p = spot(T, s.x, s.y - A.fy * 180, 80); r.hx = p.x; r.hy = p.y; }
    if (C && r.role === 'counter') {
      const enemy = weightNear(A, tgt, 220);
      if (C.st === 'stage') { const p = r.sp || (r.sp = spot(T, tgt.x + (Math.random() - 0.5) * 160, tgt.y - A.fy * 190, 90)); go(T, s, r, p.x, p.y, 'move'); }
      else if (C.tw > T.time) hold(T, s, r); // let the prep fire / smoke land first
      else go(T, s, r, tgt.x + (Math.random() - 0.5) * 40, tgt.y + (Math.random() - 0.5) * 40, enemy > 8 ? 'move' : 'fast');
      continue;
    }
    if (r.task && !(C && r.role === 'counter')) { const d = dist(s, { x: r.hx, y: r.hy }); if (d > 40) { const tg = d < 160 && knownNear(A, s, KIND[s.kind].rng * 0.8, hurts(s))[0]; if (tg && KIND[s.kind].veh) engage(T, s, r, tg); else go(T, s, r, r.hx, r.hy, 'move'); continue; } }
    if (tgt && r.role === 'armor' && !knownNear(A, tgt, 380, isAT).length && T.time > 30) { const p = spot(T, tgt.x, tgt.y - A.fy * 200, 100, 1); const e = knownNear(A, s, KIND[s.kind].rng * 0.9, hurts(s))[0]; if (e && dist(s, p) < 120) engage(T, s, r, e); else go(T, s, r, p.x, p.y); continue; }
    if (r.role === 'counter') { const o = nearObj(T, s); r.role = 'guard'; r.obj = o.id; const p = spot(T, o.x, o.y + A.fy * 30, 60); r.hx = p.x; r.hy = p.y; r.sp = null; }
    // reserve rushes to a threatened flag, then back to its spot once it's quiet
    if (r.role === 'res' && hot && !C) { const p = spot(T, hot.x, hot.y - A.fy * 40, 60); if (dist(s, p) > 40) { go(T, s, r, p.x, p.y, dist(s, p) > 250 ? 'fast' : 'move'); continue; } }
    // armour: back off if enemy AT is close and no friendly infantry screens it
    if (r.role === 'armor') {
      const at = knownNear(A, s, 300, k => k === 'at')[0];
      if (at && !gnd.some(q => !q.veh && dist(q, s) < 140)) { const p = spot(T, s.x - (at.x - s.x) * 0.5, s.y - (at.y - s.y) * 0.5, 80, 1); go(T, s, r, p.x, p.y, 'fast'); continue; }
      const tg = knownNear(A, s, KIND[s.kind].rng, hurts(s))[0]; if (tg) { engage(T, s, r, tg); continue; }
    }
    // own flag being taken: its guards get onto it (a defender inside the ring stops the capture)
    const og = r.obj && T.obj.find(o => o.id === r.obj);
    if (og && og.own === A.side && (Math.abs(og.cap) < 0.95 || weightNear(A, og, og.r + 40)) && dist(s, og) > og.r * 0.6 && !gnd.some(q => q !== s && dist(q, og) < og.r * 0.85 && q.state !== 'broken')) { go(T, s, r, og.x, og.y, 'move'); continue; }
    if (dist(s, { x: r.hx, y: r.hy }) > 40) go(T, s, r, r.hx, r.hy, r.role === 'res' ? 'move' : 'sneak'); else hold(T, s, r);
  }
}

// ---------- attacker ----------
function planAttack(T, A, mine) {
  const c = mine.reduce((p, s) => ({ x: p.x + s.x / mine.length, y: p.y + s.y / mine.length }), { x: 0, y: 0 });
  const cand = T.obj.filter(o => o.own !== A.side);
  if (!cand.length) { A.main = null; return; }
  A.main = cand.map(o => ({ o, s: weightNear(A, o, 220) * 0.6 + dist(o, c) / 250 + Math.random() * 1.2 - (T.obj.some(q => q.own === A.side && dist(q, o) < 420) ? 1 : 0) })).sort((a, b) => a.s - b.s)[0].o;
  // flank away from known fire bases; else toward the side with more cover
  const fb = knownNear(A, A.main, 450, isFire);
  if (fb.length) A.flank = fb.reduce((s, m) => s + m.x, 0) / fb.length > A.main.x ? -1 : 1;
  else { const L = spot(T, A.main.x - 160, A.main.y - A.fy * 150, 60), Rr = spot(T, A.main.x + 160, A.main.y - A.fy * 150, 60); A.flank = openness(T, L, A.main) < openness(T, Rr, A.main) ? -1 : 1; }
  if (A.main.x + A.flank * 200 < 40 || A.main.x + A.flank * 200 > T.W - 40) A.flank = -A.flank;
  A.t0 = T.time;
  for (const s of mine) { const r = A.R[s.id]; if (r && r.role !== 'hold') { r.st = null; r.wp = null; r.gx = null; } }
}
function attack(T, A) {
  const all = T.sq.filter(s => s.side === A.side && usable(s)), mine = all.filter(ground);
  // beaten: under a third of the force left and no flag taken -> the attack is called off, everyone falls back
  if (A.fall || ((T._fr && T._fr[A.side]) < 0.33 && !T.obj.some(o => o.own === A.side) && T.time > 60)) {
    if (!A.fall) { A.fall = 1; say(T, A, 'The enemy attack is breaking: they are falling back!', A.home); }
    for (const s of all) { const r = A.R[s.id] || (A.R[s.id] = {}); if (KIND[s.kind].fly) { special(T, A, s, r); continue; } if (s.state === 'ok' && !r.fb) { r.fb = 1; order(T, s, { t: 'retreat', x: A.home.x + (Math.random() - 0.5) * 200, y: A.home.y }); } }
    return;
  }
  if (!A.main || A.main.own === A.side) {
    if (A.main && A.main.own === A.side) { // leave the weakest manoeuvre squad holding the captured flag
      const h = mine.filter(s => ['man', 'fix'].includes(A.R[s.id]?.role) && dist(s, A.main) < 180).sort((a, b) => (a.str ?? 1) - (b.str ?? 1))[0];
      if (h && mine.filter(s => s.kind === 'rifle').length > 2) { const r = A.R[h.id]; r.role = 'hold'; r.obj = A.main.id; const p = spot(T, A.main.x, A.main.y + A.fy * 40, 60); r.hx = p.x; r.hy = p.y; }
    }
    planAttack(T, A, mine); if (!A.main) return;
  }
  const M = A.main, late = T.time > T.limit * 0.65 || (T.time > 120 && mine.length >= 3 * Math.max(1, A.known.filter(m => T.time - m.t < 30).length)), threatsAT = knownNear(A, M, 500, isAT), fb = knownNear(A, M, 500, isFire);
  const base = (lat, d) => ({ x: M.x - A.flank * lat, y: M.y - A.fy * d });
  let baseReady = true;
  for (const s of all) {
    const r = A.R[s.id] || (A.R[s.id] = { role: 'man', lat: 140 });
    if (special(T, A, s, r)) continue;
    const K = KIND[s.kind];
    if (r.role === 'hold') { const o = T.obj.find(q => q.id === r.obj); if (o && o.own !== A.side && dist(s, o) > 40) go(T, s, r, o.x, o.y, 'fast'); else if (dist(s, { x: r.hx, y: r.hy }) > 40) go(T, s, r, r.hx, r.hy, 'sneak'); else hold(T, s, r); continue; }
    if (r.role === 'fire' || r.role === 'armor') { // base of fire, opposite side from the flankers
      let p = r.wp;
      if (!p) {
        if (r.role === 'armor' && threatsAT.length) { const lead = mine.filter(q => q.kind === 'rifle').sort((a, b) => dist(a, M) - dist(b, M))[0] || s; p = spot(T, lead.x, lead.y - A.fy * 90, 60, 1); }
        else p = spot(T, base(60 + (s.id % 3) * 50, K.rng * (late ? 0.45 : 0.72)).x, base(0, K.rng * (late ? 0.45 : 0.72)).y, 110, !!K.veh, fb);
        r.wp = p;
      }
      if (r.role === 'armor' && threatsAT.length && r.wpAT !== 1) { r.wp = null; r.wpAT = 1; }
      const tg = knownNear(A, s, K.rng * 0.95, hurts(s)).sort((a, b) => (isArmor(b.k) ? 9 : b.w) - (isArmor(a.k) ? 9 : a.w))[0];
      if (dist(s, p) > 45) { go(T, s, r, p.x, p.y, K.veh ? 'move' : 'sneak'); baseReady = baseReady && T.time - A.t0 > 25; }
      else if (tg) engage(T, s, r, tg); else hold(T, s, r);
      continue;
    }
    if (r.role === 'fix') { const p = r.wp || (r.wp = spot(T, M.x + (Math.random() - 0.5) * 80, M.y - A.fy * 200, 90)); if (!bound(T, A, s, r, p, 'sneak')) { /* moving up */ } else { const tg = knownNear(A, s, K.rng, hurts(s))[0]; tg ? engage(T, s, r, tg) : (late ? go(T, s, r, M.x, M.y, 'move') : hold(T, s, r)); } continue; }
    if (r.role === 'res') { const p = spot(T, M.x - A.flank * 30, M.y - A.fy * 330, 80); if (late || T.time - A.t0 > 200) { r.role = 'man'; r.lat = 80; } else go(T, s, r, p.x, p.y, 'move'); continue; }
    if (r.role === 'at') { const p = spot(T, M.x - A.flank * 40, M.y - A.fy * 260, 80); go(T, s, r, p.x, p.y, 'sneak'); continue; }
    // manoeuvre: covered waypoint on the flank, wait for the base of fire, smoke, then rush
    if (!r.st) { r.st = 'app'; r.t0 = T.time; r.wp = spot(T, M.x + A.flank * r.lat, M.y - A.fy * (130 + (s.id % 2) * 50), 100, 0, fb); }
    if (r.st === 'app') { if (bound(T, A, s, r, r.wp, dist(s, r.wp) > 300 ? 'move' : 'sneak') || T.time - r.t0 > 150) { r.st = 'wait'; r.t0 = T.time; } }
    else if (r.st === 'wait') {
      hold(T, s, r);
      if ((baseReady && T.time - r.t0 > 12 + (s.id % 3) * 6) || T.time - r.t0 > 55 || late) {
        r.st = 'go'; r.t0 = T.time;
        if (openness(T, s, M) > 0.45 && knownNear(A, M, 320).length) { A.smokeReq = { x: s.x + (M.x - s.x) * 0.55, y: s.y + (M.y - s.y) * 0.55 }; r.tw = T.time + 3.5; }
      }
    } else { if (!(r.tw > T.time)) go(T, s, r, M.x + (s.id % 3 - 1) * 25, M.y + (s.id % 2 ? 15 : -15), weightNear(A, M, 150) > 10 ? 'move' : 'fast'); if (T.time - r.t0 > 90 && M.own !== A.side) { r.st = null; } }
  }
}

// ---------- off-map support ----------
function support(T, A) {
  const S = T.sup && T.sup[A.side]; if (!S) return;
  const mine = T.sq.filter(s => s.side === A.side && ground(s));
  if (T.time < 30) return; // no off-map fire in the opening: the other side gets to move out of its start zone first
  // rocket artillery: precise salvo on (clustered) known armour
  if (S.n.rkt > 0 && !(S.rkt > 0) && T.time >= (A.nextRkt || 0)) {
    let rb = null, rw = 0;
    for (const m of A.known) {
      if (T.time - m.t > 6 || !isArmor(m.k) || mine.some(s => dist(s, m) < SUPPORT.rkt.r + 60)) continue;
      const w = weightNear(A, m, SUPPORT.rkt.r * 1.5) + knownNear(A, m, 90, isArmor).length * 3; if (w > rw) { rw = w; rb = m; }
    }
    if (rb && rw >= 9 / A.k) { callArty(T, A.side, 'rkt', rb.x, rb.y); A.nextRkt = T.time + 30; }
  }
  if (A.prepAt && T.time >= A.prepAt.t) { // guns onto a flag we just gave up, once our own men are clear of it
    const p = A.prepAt; A.prepAt = null;
    if (!mine.some(s => dist(s, p) < SUPPORT.arty.r + 50) && weightNear(A, p, 200) >= 6) {
      if (S.n.arty > 0 && S.arty <= 0) { callArty(T, A.side, 'arty', p.x, p.y); A.lastB = T.time; }
      else if (S.n.rkt > 0 && !(S.rkt > 0)) callArty(T, A.side, 'rkt', p.x, p.y);
      else if (S.n.air > 0 && S.air <= 0) callAir(T, A.side, p.x, p.y);
    }
  }
  if (A.smokeReq) { if (S.n.smoke > 0 && S.smoke <= 0) callArty(T, A.side, 'smoke', A.smokeReq.x, A.smokeReq.y); A.smokeReq = null; }
  // prep fire before a counterattack: guns, else the air strike, else rockets
  if (A.prep) {
    const p = A.prep; A.prep = null;
    if (S.n.arty > 0 && S.arty <= 0) { callArty(T, A.side, 'arty', p.x, p.y); A.lastB = T.time; }
    else if (S.n.air > 0 && S.air <= 0) callAir(T, A.side, p.x, p.y);
    else if (S.n.rkt > 0 && !(S.rkt > 0)) callArty(T, A.side, 'rkt', p.x, p.y);
  }
  // enemy smoke near our flag = an assault is coming through it: drop fire just behind the screen
  if (!A.att && A.fsm && T.time - A.fsm.t < 6 && T.time - (A.lastB ?? -99) >= 30) {
    const f = A.fsm, o = nearObj(T, f), p = { x: f.x, y: f.y + A.fy * 70 };
    if (o && dist(o, f) < 260 && !mine.some(s => dist(s, p) < SUPPORT.arty.r + 50)) {
      if (S.n.arty > 0 && S.arty <= 0) { callArty(T, A.side, 'arty', p.x, p.y); A.lastB = T.time; A.fsm = null; }
      else if (S.n.rkt > 0 && !(S.rkt > 0)) { callArty(T, A.side, 'rkt', p.x, p.y); A.lastB = T.time; A.fsm = null; }
    }
  }
  if (T.time < A.nextArty) return;
  let best = null, bw = 0;
  for (const m of A.known) {
    if (T.time - m.t > 12 || mine.some(s => dist(s, m) < SUPPORT.arty.r + 50)) continue;
    const w = weightNear(A, m, SUPPORT.arty.r * 1.3) + (isArmor(m.k) ? 3 : 0) + (T.obj.some(o => dist(o, m) < 150) ? 2 : 0);
    if (w > bw) { bw = w; best = m; }
  }
  if (!best) return;
  if (S.n.air > 0 && S.air <= 0 && (isArmor(best.k) || bw >= 9 / A.k)) { callAir(T, A.side, best.x, best.y); A.nextArty = T.time + 12; return; }
  // tube artillery: at least 60 s between barrages, sometimes holds fire (the player's barrage strength is unchanged)
  if (S.n.arty > 0 && S.arty <= 0 && bw >= 6 / A.k && T.time > 25 && T.time - (A.lastB ?? -99) >= 60) {
    if (Math.random() < 0.2) { A.nextArty = T.time + 15; return; }
    callArty(T, A.side, 'arty', best.x, best.y); A.lastB = T.time; A.nextArty = T.time + 20;
  }
}

// ---------- air: helicopters hunt armour/MGs away from AT teams and pull out when hurt; the drone orbits the main fight ----------
function airAI(T, A, s, r) {
  const K = KIND[s.kind];
  if (s.kind === 'drone') {
    const own = T.obj.filter(o => o.own === A.side), M = A.att ? (A.main || T.obj[1] || A.home)
      : (T.obj.filter(o => o.own !== A.side)[0] || own.sort((a, b) => weightNear(A, b, 300) - weightNear(A, a, 300))[0] || T.obj[1] || A.home);
    const p = { x: clamp(M.x, 40, T.W - 40), y: clamp(M.y + A.fy * 70, 40, T.H - 40) };
    if (!s.oc || dist(s.oc, p) > 60) order(T, s, { t: 'move', x: p.x, y: p.y });
    return;
  }
  if (s.rr) return;
  const hp = s.veh.hp / K.hp;
  if (hp <= 0.4 && !r.hurt) { r.hurt = 1; r.tgt = null; order(T, s, { t: 'retreat' }); return; }
  if (hp > 0.4) r.hurt = 0;
  let best = null, bs = -1;
  for (const m of A.known) {
    if (T.time - m.t > 8 || m.k === 'drone') continue;
    let sc = isArmor(m.k) ? (s.msl > 0 ? 3 : -9) : m.k === 'mg' || m.k === 'mortar' ? 2 : m.k === 'heli' ? 1.2 : m.k === 'at' ? 0.6 : 1;
    sc -= dist(m, s) / 500 + knownNear(A, m, 320, k => k === 'at').filter(q => q.id !== m.id).length * 0.8;
    if (sc > bs) { bs = sc; best = m; }
  }
  if (best) { engage(T, s, r, best); return; }
  const M = A.main || T.obj.filter(o => o.own !== A.side)[0] || T.obj[1], p = M ? { x: M.x + (s.id % 2 ? 90 : -90), y: M.y - A.fy * 300 } : A.home;
  go(T, s, r, clamp(p.x, 30, T.W - 30), clamp(p.y, 30, T.H - 30), 'move');
}

export function aiStep(T, dt, side) {
  if (T.end || T.paused) return;
  const A = (T.ai || (T.ai = {}))[side] || (T.ai[side] = init(T, side));
  if ((A.t -= dt) > 0) return;
  A.t = A.iv * (0.85 + Math.random() * 0.3);
  sense(T, A);
  (A.att ? attack : defend)(T, A);
  support(T, A);
}

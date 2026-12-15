// Shared battle engine used by both personal-battle modes (defense.js, assault.js):
// state, units and combat, player weapons, effects, biomes/modifiers, drawing helpers.
// World coordinates: x = screen x, y grows downward; the camera (M.cam) scrolls vertically (assault).
import { G, MODE, compOf } from '../core/state.js';
import { emit } from '../core/bus.js';

export const R = Math.random, rr = (a, b) => a + R() * (b - a), cl = (v, a, b) => Math.max(a, Math.min(b, v)), pick = a => a[Math.floor(R() * a.length)];
export let M = null, W = 0, H = 0, D = 1, BD = 1, cx, bx, bg;
let lc, lx;
export const setM = m => { M = m; };
export function initKit(cv) {
  cx = cv.getContext('2d'); bg = document.createElement('canvas'); bx = bg.getContext('2d');
  lc = document.createElement('canvas'); lx = lc.getContext('2d');
}
export function sizeKit(cv) {
  D = devicePixelRatio || 1; W = innerWidth; H = innerHeight; BD = Math.min(D, 2);
  cv.width = W * D; cv.height = H * D; cx.setTransform(D, 0, 0, D, 0, 0); lc.width = W; lc.height = H;
}
export function sizeBg(wh) { M.wh = wh; bg.width = W * BD; bg.height = wh * BD; bx.setTransform(BD, 0, 0, BD, 0, 0); }

export const WP = { mg: { n: 'MG', cd: 0.09, r: 0 }, gl: { n: 'Grenade', cd: 4, r: 1 }, jav: { n: 'Javelin', cd: 6, r: 2 }, air: { n: 'Airstrike', cd: 12, r: 0 } };
// Unit types. hp, v speed, r range, fi fire interval, ds/da damage vs soft/armored, sp splash radius,
// s hit size, arm armored, hard (bunker: only heavy weapons hurt it), fly, od line damage on overrun,
// lf damage when firing at your line. Allied types also carry c (deploy cost) and n (card name).
export const UT = {
  inf: { hp: 1.2, v: 28, r: 210, fi: 2.4, ds: 0.6, da: 0.1, s: 9, od: 5, lf: 0.8 },
  veh: { hp: 8, v: 15, r: 260, fi: 3.2, ds: 1.6, da: 3, sp: 18, s: 17, arm: 1, od: 15, lf: 2.5 },
  heli: { hp: 4, v: 40, r: 300, fi: 2.4, ds: 1, da: 0.8, s: 15, fly: 1, od: 9, lf: 1.2 },
  boss: { hp: 50, v: 8, r: 330, fi: 2.2, ds: 3, da: 6, sp: 30, s: 26, arm: 1, od: 40, lf: 4 },
  bunk: { hp: 24, v: 0, r: 270, fi: 0.25, ds: 0.2, da: 0.02, s: 22, hard: 1 },
  rifle: { hp: 6, v: 26, r: 230, fi: 1.1, ds: 0.5, da: 0.08, s: 14, c: 2, n: 'Rifles' },
  mg: { hp: 8, v: 0, r: 250, fi: 0.2, ds: 0.22, da: 0.02, s: 14, sup: 1, c: 3, n: 'MG nest' },
  jav: { hp: 5, v: 22, r: 340, fi: 4.5, ds: 2, da: 10, s: 13, aa: 1, c: 4, get n() { return MODE.short.at; } },
  tank: { hp: 30, v: 17, r: 300, fi: 2.6, ds: 1.6, da: 4, sp: 16, s: 18, arm: 1, c: 6, get n() { return MODE.short.tank; } },
  ah: { hp: 12, v: 0, r: 420, fi: 2.4, ds: 2, da: 1.5, s: 15, fly: 1 },
  uav: { hp: 8, v: 0, r: 640, fi: 6, ds: 3, da: 9, s: 12, fly: 1 },
};
const STREAK = { 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 5: 'RAMPAGE', 8: 'UNSTOPPABLE', 12: 'WAR MACHINE', 16: 'ONE-MAN ARMY' };
export const laneX = l => W * (l * 2 + 1) / 6, laneOf = x => (x < W / 3 ? 0 : x < W * 2 / 3 ? 1 : 2);
export const banner = (t, s, d = 2.4) => M.bq.push({ t, s, d, l: d });
export const call = (t, c = '#f0c419') => { M.call = { t, c, l: 1.8 }; };

// ---- biome and battle modifier ----
const BIO = {
  temperate: { g: '#4b5435', p: ['rgba(90,100,62,.5)', 'rgba(58,66,40,.5)'], road: '#5d5a4c', veg: 'tree', tr: ['#2f3b22', '#3e4c2c'], dirt: '#3a3324', du: '120,108,78', pave: 1 },
  snow: { g: '#b8c0c4', p: ['rgba(235,240,245,.6)', 'rgba(150,160,168,.45)'], road: '#8a8c86', veg: 'pine', tr: ['#24372c', '#36503f'], dirt: '#7f857f', du: '225,230,235', alt: 'drift' },
  desert: { g: '#a98d5a', p: ['rgba(200,172,115,.5)', 'rgba(140,112,68,.45)'], road: '#7c6a4a', veg: 'cactus', tr: ['#4f6b33', '#6b8a44'], dirt: '#7a6440', du: '196,168,112', alt: 'rock' },
  urban: { g: '#55544c', p: ['rgba(108,104,92,.5)', 'rgba(66,64,57,.5)'], road: '#3c3b35', veg: 'tree', tr: ['#2c3522', '#3a4630'], dirt: '#3a372f', du: '128,124,112', pave: 1, alt: 'ruin' },
  jungle: { g: '#2e4724', p: ['rgba(64,104,48,.5)', 'rgba(28,50,22,.55)'], road: '#5a4a33', veg: 'tree', tr: ['#1b3818', '#2c5a24'], dirt: '#3b3122', du: '104,92,62', dense: 1 },
};
const ZB = { snow: 'sib rfe sca ala cnw cne mos vol', desert: 'maf egy sau lev irn afp sah kaz mng tex mex', urban: 'uk fra ibe ger ita bal pol ukr tur use jpn kor', jungle: 'sea ins phl col bra con cam' };
export function setup(o) {
  const b = Object.keys(ZB).find(k => ZB[k].split(' ').includes(o.reg)) || 'temperate';
  const mods = [
    { k: 'night', n: 'NIGHT OPS', d: 'Flares light the field' },
    { k: 'storm', n: b === 'snow' ? 'BLIZZARD' : b === 'desert' ? 'SANDSTORM' : 'STORM FRONT', d: 'Visibility is limited' },
    { k: 'elite', n: 'ENEMY ELITE', d: 'More armor, tougher troops' },
    { k: 'air', n: 'AIR SUPERIORITY', d: 'Airstrike cooldown halved' },
    { k: 'fog', n: 'FOG OF WAR', d: 'Enemies appear late' },
  ];
  const md = o.mod ? mods.find(m => m.k === o.mod) : pick(mods);
  // enemy mix: strength, campaign time and the enemy region's real composition
  const src = (o.mode === 'def' && o.b && o.b.from) || o.reg, c = (G.S.r[src] && compOf(src)) || {}, tf = Math.min(1, (G.S.t || 0) / 1800);
  const s = (c.inf || 0) + (c.tank || 0) * 6 + (c.arty || 0) * 10 + (c.heli || 0) * 15 + (c.drone || 0) * 32 || 1;
  const arm = cl(0.3 + o.D / 70 + tf * 0.5 + ((c.tank || 0) * 6 + (c.arty || 0) * 10) / s, 0.2, 2.2) * (md.k === 'elite' ? 1.6 : 1);
  const air = cl(0.2 + o.D / 120 + tf * 0.4 + ((c.heli || 0) * 15 + (c.drone || 0) * 32) / s, 0.1, 1.6);
  return { bio: b, B: BIO[b], mod: md, arm, air, eh: md.k === 'elite' ? 1.3 : 1 };
}
export const cdOf = w => WP[w].cd * (w === 'air' && M.mod.k === 'air' ? 0.5 : 1);

// ---- units ----
export function mk(side, t, x, y, ex) {
  const T = UT[t], u = Object.assign({ side, t, x, y, hp: T.hp, cd: rr(0.3, 1.5), ph: R() * 6, ang: side === 'A' ? -Math.PI / 2 : Math.PI / 2, mf: 0, fl: 0, sup: 0, pin: 0 }, ex);
  if (side === 'E') u.hp *= M.eh * (u.hpx || 1); u.mh = u.hp; M.u.push(u); return u;
}
const foe = (u, o) => !o.dead && o.side !== u.side;
const dmgTo = (ds, da, t) => { const T = UT[t.t]; return (T.hard ? da * 0.8 : T.arm ? da : ds) * (t.cov && !T.arm ? 0.5 : 1); };
export function hit(u, d, p) {
  if (u.dead) return; u.hp -= d; u.fl = 0.08;
  if (p) { M.hits++; M.hm.push({ x: u.x, y: u.y, l: 0.22, k: u.hp <= 0 }); emit('mini:hitmark'); }
  if (u.hp > 0) return; u.dead = 1;
  const big = u.t !== 'inf' && u.t !== 'rifle' && u.t !== 'jav';
  if (big) { boom(u.x, u.y, 26, null, 160); if (M.wk.length < 12) M.wk.push({ t: u.t, side: u.side, x: u.x, y: u.y, a: u.da == null ? u.ang : u.da, l: 7 }); } else boom(u.x, u.y, 7, '#8f8468', 55);
  scorch(u.x, u.y, big ? 18 : 7);
  if (big) { M.sh = Math.max(M.sh, u.t === 'boss' ? 16 : 8); emit('mini:boom', { big: u.t === 'boss' ? 2 : 1 }); }
  if (u.side === 'A') { M.lost++; emit('mini:lost', u.t); return; }
  M.k++; emit('mini:kill', u.t); if (u.t === 'boss') { banner('HEAVY TANK DOWN', 'Outstanding work, commander', 1.8); emit('mini:boss', { dead: 1 }); }
  if (!p) return;
  M.st = M.time - M.lk < 2.5 ? M.st + 1 : 1; M.lk = M.time; M.best = Math.max(M.best, M.st);
  if (STREAK[M.st]) { M.co = { t: STREAK[M.st], l: 1.6 }; emit('mini:streak', { n: M.st, t: STREAK[M.st] }); }
}
// src: 'P' player, 'A' allied unit, 'E' enemy. Hits the other side.
export function splash(x, y, r, ds, da, src) {
  const side = src === 'E' ? 'A' : 'E';
  for (const u of M.u) if (!u.dead && u.side === side && Math.hypot(u.x - x, u.y - y) < r + UT[u.t].s) hit(u, dmgTo(ds, da, u), src === 'P');
  boom(x, y, Math.round(Math.min(26, r / 2)), null, r * 3.5); scorch(x, y, r * 0.5); M.sh = Math.max(M.sh, r / 6);
  emit('mini:boom', { big: r > 40 ? 2 : 1 }); if (r >= 30) M.lt.push({ x, y, r: r * 3, l: 0.5 });
}
// Visual particles (M.fx). k: undefined spark/debris, 'f' fireball, 's' smoke, 'd' dust, 'r' shock ring. Capped for phones.
const fxp = (k, x, y, vx, vy, l, r, c) => { if (M.fx.length < 220) M.fx.push({ k, x, y, vx, vy, l, l0: l, r, c }); };
export function boom(x, y, n, c, sp) {
  n = Math.min(n, 220 - M.fx.length); if (n <= 0) return;
  if (c) { // coloured puff: debris specks and a little dust
    fxp('d', x, y, 0, -6, 0.5, 5 + sp * 0.06, c);
    for (let i = 0; i < n; i++) { const a = R() * 6.28, v = R() * sp; fxp(0, x, y, Math.cos(a) * v, Math.sin(a) * v, 0.3 + R() * 0.4, 1.2 + R() * 1.6, c); }
    return;
  }
  const k = cl(sp / 150, 0.35, 1.35); // flash, fireball lobes, smoke, shock ring, sparks
  fxp('r', x, y, 0, 0, 0.3, 46 * k); fxp('f', x, y, 0, 0, 0.34, 30 * k);
  for (let i = 0; i < 3; i++) { const a = R() * 6.28, v = rr(20, 60) * k; fxp('f', x, y, Math.cos(a) * v, Math.sin(a) * v, rr(0.3, 0.5), rr(12, 20) * k); }
  for (let i = 0; i < (k > 0.7 ? 4 : 2); i++) fxp('s', x + rr(-6, 6) * k, y + rr(-6, 6) * k, rr(-14, 14), rr(-34, -10), rr(0.9, 1.6), rr(11, 19) * k);
  for (let i = 0; i < n * 0.5; i++) { const a = R() * 6.28, v = rr(0.3, 1) * sp * 1.3; fxp(0, x, y, Math.cos(a) * v, Math.sin(a) * v, 0.25 + R() * 0.4, 1 + R() * 1.4, R() < 0.5 ? '#ffe9a8' : '#ff9a45'); M.fx[M.fx.length - 1].g = 1; }
}
// burn mark and, for bigger blasts, a crater painted into the ground layer (persists)
function scorch(x, y, r) {
  const g = bx.createRadialGradient(x, y, 0, x, y, r * 1.7); g.addColorStop(0, 'rgba(16,13,9,.55)'); g.addColorStop(0.6, 'rgba(18,15,10,.28)'); g.addColorStop(1, 'rgba(20,16,10,0)');
  bx.fillStyle = g; bx.beginPath(); bx.ellipse(x, y, r * 1.7, r * 1.25, 0, 0, 7); bx.fill();
  if (r >= 10) crater(bx, x, y, r * 0.42);
  bx.fillStyle = 'rgba(14,12,8,.5)'; for (let i = 0; i < r / 3; i++) { const a = R() * 6.28, d = rr(0.5, 1.9) * r; bx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75, rr(0.8, 2), rr(0.8, 2)); }
}
export const tracer = (x1, y1, x2, y2, c, w, l = 0.06) => { if (M.tr.length < 90) M.tr.push({ x1, y1, x2, y2, l, l0: l, c, w }); };
export const near = (x, y, pad, f) => { let b = null, bd = 1e9; for (const e of M.u) { if (e.dead || e.side !== 'E' || (f && !f(e))) continue; const d = Math.hypot(e.x - x, e.y - y); if (d < UT[e.t].s + pad && d < bd) { b = e; bd = d; } } return b; };

// Move, block, suppress and fire for every unit. Mode hooks: M.onOverrun(u) when an enemy passes the
// bottom (M.cam + M.line), M.lineFire(u) when an enemy has nothing in range (defense shoots your line).
export function units(dt) {
  const top = M.cam - 30, bot = M.cam + M.line;
  for (const u of M.u) {
    if (u.dead) continue;
    const T = UT[u.t]; u.ph += dt; u.mf = Math.max(0, u.mf - dt); u.fl = Math.max(0, u.fl - dt); u.sup = Math.max(0, u.sup - dt); u.pin = Math.max(0, u.pin - dt);
    if (u.t === 'ah' || u.t === 'uav') { u.y = M.cam + M.line + u.oy; if (u.t === 'uav') u.x = u.fx * W + Math.sin(u.ph * 0.6) * W * 0.3; }
    else if (u.t === 'heli') { u.y = Math.min(u.hy, u.y + T.v * dt); u.x = cl(u.x + Math.sin(u.ph * 1.3) * 45 * dt, 20, W - 20); }
    else if (T.v && !u.st) move(u, T, dt);
    if (u.side === 'E' && u.y > bot - 8 && !T.fly) { u.dead = 1; M.onOverrun(u); continue; }
    u.cd -= dt * (u.side === 'A' ? M.pow * (u.pin ? 0.5 : 1) : 1);
    if (u.cd <= 0 && u.y > top) fire(u, T);
  }
  M.u = M.u.filter(u => !u.dead);
}
function move(u, T, dt) {
  const dir = u.side === 'E' ? 1 : -1, ln = laneOf(u.x);
  if (u.gy != null && (u.y - u.gy) * dir >= 0) return; // reached its objective
  let sp = T.v * (u.sup ? 0.4 : 1) * (u.pin ? 0.15 : 1);
  if (u.t === 'veh' && M.mode === 'def' && u.y > M.line - 140) sp *= 0.5;
  for (const o of M.u) {
    if (!foe(u, o) || UT[o.t].fly || laneOf(o.x) !== ln) continue;
    const d = (o.y - u.y) * dir;
    if (d > 0 && d < T.s + UT[o.t].s + 6) return; // blocked by an enemy unit in this lane
    if (M.hold && u.t !== 'tank' && u.t !== 'veh' && d > 0 && d < T.r * 0.55) return; // stop to engage
  }
  u.y += sp * dir * dt; if (u.t === 'inf' || u.t === 'rifle') u.x = cl(u.x + Math.sin(u.ph * 2) * 10 * dt, 8, W - 8);
}
function fire(u, T) {
  const heavy = T.da >= 4 || T.aa, vis = M.cam - 20;
  let t = null, bs = 1e9;
  for (const o of M.u) {
    if (!foe(u, o) || o.y < vis) continue;
    const d = Math.hypot(o.x - u.x, o.y - u.y); if (d > T.r + UT[o.t].s) continue;
    const ot = UT[o.t], s = d - (heavy && (ot.arm || ot.hard || (T.aa && ot.fly)) ? 220 : 0) + (u.t === 'bunk' && ot.arm ? 400 : 0);
    if (s < bs) { bs = s; t = o; }
  }
  if (!t) { if (u.side === 'E' && M.lineFire && u.y > M.line * 0.18) { u.cd = rr(T.fi, T.fi * 1.4); M.lineFire(u, T); } else u.cd = 0.4; return; }
  u.cd = T.fi * rr(0.8, 1.2); u.ang = Math.atan2(t.y - u.y, t.x - u.x); u.mf = 0.08;
  const E = u.side === 'E', tc = E ? (u.t === 'inf' ? '#ff6b4a' : '#ffae5a') : '#9fd0ff';
  if (E) emit('mini:efire', u.t === 'inf' || u.t === 'bunk' ? 'inf' : 'veh');
  if (T.sp) { tracer(u.x, u.y, t.x, t.y, E ? '#ffae5a' : '#fff3c4', 3, 0.07); splash(t.x, t.y, T.sp, T.ds, T.da, E ? 'E' : 'A'); return; }
  if (u.t === 'jav' || u.t === 'uav') { M.pr.push({ k: 'ujav', x0: u.x, y0: u.y, x: t.x, y: t.y, t: 0, T: 0.7, tg: t }); return; }
  if (u.t === 'ah') { for (const d of [-6, 6]) tracer(u.x + d, u.y, t.x + d, t.y, '#ffd27a', 2, 0.08); hit(t, dmgTo(T.ds, T.da, t), 0); return; }
  tracer(u.x, u.y - 4, t.x + rr(-6, 6), t.y, tc, u.t === 'mg' || u.t === 'bunk' ? 1.5 : 2, 0.05);
  if (R() < 0.55) hit(t, dmgTo(T.ds, T.da, t), 0);
  if (T.sup) for (const o of M.u) if (o.side === 'E' && o.t === 'inf' && laneOf(o.x) === laneOf(u.x) && Math.abs(o.y - u.y) < T.r) o.sup = 0.6;
  if (u.t === 'bunk') for (const o of M.u) if (o.side === 'A' && (o.t === 'rifle' || o.t === 'jav') && Math.hypot(o.x - u.x, o.y - u.y) < T.r) o.pin = 0.7;
}

// ---- player weapons ----
export function mg() {
  M.cd = WP.mg.cd; M.shots++; M.rc = 1;
  const x = M.ax + rr(-7, 7), y = M.ay + rr(-7, 7), e = near(x, y, 9);
  tracer(M.gx, M.gy - 10, x, y, '#ffe9a0', 2.5);
  if (e) { const T = UT[e.t]; hit(e, (T.hard ? 0.05 : e.t === 'boss' ? 0.15 : T.arm ? 0.25 : T.fly ? 0.5 : 1) * (e.cov ? 0.6 : 1), 1); } else boom(x, y, 3, '#cbbb90', 40);
  emit('mini:shot', { w: 'mg' });
}
export function special() {
  const w = M.w, x = M.ax, y = Math.min(M.ay, M.cam + M.line - 10); if (M.cds[w] > 0) return;
  M.cds[w] = cdOf(w); M.w = 'mg'; M.shots++;
  if (w === 'gl') M.pr.push({ k: 'gl', x0: M.gx, y0: M.gy, x, y, t: 0, T: 0.45 });
  else if (w === 'jav') M.pr.push({ k: 'jav', x0: M.gx, y0: M.gy, x, y, t: 0, T: 0.9, tg: near(x, y, 120, e => UT[e.t].arm || UT[e.t].hard || UT[e.t].fly) || near(x, y, 80) });
  else M.jet = { x: -90, y, bombs: [0.1, 0.3, 0.5, 0.7, 0.9].map(f => f * W) };
  emit('mini:shot', { w }); if (w === 'air') emit('mini:airstrike');
}
export function himars(x, y) {
  for (let i = 0; i < 6; i++) M.pr.push({ k: 'rkt', x0: W / 2 + rr(-60, 60), y0: M.cam + H + 30, x: x + rr(-45, 45), y: y + rr(-35, 35), t: -i * 0.12, T: 0.8 });
  call(MODE.short.arty.toUpperCase() + ' AWAY'); emit('mini:shot', { w: 'air' }); emit('mini:himars');
}
function land(p) {
  const T = p.tg && UT[p.tg.t];
  if (p.k === 'gl') splash(p.x, p.y, 50, 3, 2.5, 'P');
  else if (p.k === 'jav') { if (p.tg && !p.tg.dead) hit(p.tg, T.arm || T.hard ? 12 : 6, 1); splash(p.x, p.y, 26, 2, 2, 'P'); }
  else if (p.k === 'bomb') splash(p.x, p.y, 58, 8, 8, 'P');
  else if (p.k === 'rkt') splash(p.x, p.y, 36, 3, 6, 'P');
  else if (p.k === 'mortar') { splash(p.x, p.y, 44, 3, 1.5, 'E'); if (M.mortarHit) M.mortarHit(p); }
  else if (p.k === 'ujav') { if (p.tg && !p.tg.dead) hit(p.tg, dmgTo(3, 10, p.tg), 0); splash(p.x, p.y, 20, 1, 1, 'A'); }
}

// ---- shared per-frame update (effects, projectiles, telegraphs, weather) ----
export function common(dt) {
  M.cd -= dt; for (const k in M.cds) M.cds[k] = Math.max(0, M.cds[k] - dt);
  if (M.fire && M.w === 'mg' && M.cd <= 0 && !M.end) mg();
  if (M.jet) {
    const j = M.jet; j.x += 720 * dt;
    while (j.bombs.length && j.x >= j.bombs[0]) { const x = j.bombs.shift(); M.pr.push({ k: 'bomb', x0: x, y0: j.y - 40, x, y: j.y + rr(-14, 14), t: 0, T: 0.3 }); }
    if (j.x > W + 120) M.jet = null;
  }
  for (const p of M.pr) { p.t += dt; if (p.tg && !p.tg.dead) { p.x = p.tg.x; p.y = p.tg.y; } if (p.t >= p.T) { p.done = 1; land(p); } }
  M.pr = M.pr.filter(p => !p.done);
  for (const m of M.tel) if ((m.t -= dt) <= 0) { m.done = 1; M.pr.push({ k: 'mortar', x0: m.x, y0: m.y - 300, x: m.x, y: m.y, t: 0, T: 0.25 }); }
  M.tel = M.tel.filter(m => !m.done);
  for (const p of M.fx) { const d = p.k === 's' || p.k === 'd' ? 0.975 : 0.92; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= d; p.vy *= d; p.l -= dt; } M.fx = M.fx.filter(p => p.l > 0);
  for (const t of M.tr) t.l -= dt; M.tr = M.tr.filter(t => t.l > 0);
  for (const h of M.hm) h.l -= dt; M.hm = M.hm.filter(h => h.l > 0);
  for (const l of M.lt) l.l -= dt; M.lt = M.lt.filter(l => l.l > 0);
  // wrecks burn and smoke for a few seconds
  for (const w of M.wk) { w.l -= dt; if (w.l > 1.5 && R() < dt * 8) fxp('s', w.x + rr(-5, 5), w.y + rr(-5, 5), rr(4, 16), rr(-32, -14), 1.3, rr(7, 12)); } M.wk = M.wk.filter(w => w.l > 0);
  if (M.co && (M.co.l -= dt) <= 0) M.co = null;
  if (M.call && (M.call.l -= dt) <= 0) M.call = null;
  if (M.bq.length && (M.bq[0].l -= dt) <= 0) M.bq.shift();
  M.sh *= 0.88; M.hurt = Math.max(0, M.hurt - dt); M.rc = Math.max(0, (M.rc || 0) - dt * 12);
  M.cam += (M.camT - M.cam) * Math.min(1, dt * 2.2);
  const k = M.mod.k;
  if (k === 'night') { if ((M.flt -= dt) <= 0) { M.flt = rr(2.5, 4); M.fl.push({ x: rr(30, W - 30), y: M.cam + rr(0.1, 0.55) * M.line, l: 6 }); } for (const f of M.fl) { f.l -= dt; f.y += 8 * dt; } M.fl = M.fl.filter(f => f.l > 0); }
  if (k === 'storm') {
    const rain = M.bio !== 'snow' && M.bio !== 'desert';
    while (M.wx.length < (rain ? 80 : 60)) M.wx.push({ x: R() * W, y: R() * H, v: rr(120, 260), s: rr(1, 2.6) });
    for (const p of M.wx) {
      if (rain) { p.x += p.v * 0.9 * dt; p.y += p.v * 4 * dt; if (p.y > H) { p.y = -20; p.x = R() * W - 60; } }
      else { p.x += p.v * dt; p.y += p.v * 0.25 * dt; if (p.x > W) { p.x = -5; p.y = R() * H; } }
    }
    if (rain) { M.lf = Math.max(0, M.lf - dt); if ((M.lz -= dt) <= 0) { M.lz = rr(4, 9); M.lf = 0.5; let x = rr(0.15, 0.85) * W, y = 0; M.lb = [x, y]; while (y < M.line * 0.45) M.lb.push(x += rr(-22, 22), y += rr(14, 34)); } }
  }
}
// Telegraphed mortar shell: red circle for 2 s, then impact.
export const mortar = (x, y) => { M.tel.push({ x, y, r: 44, t: 2, T: 2 }); };


// ---- art: canvas helpers ----
const TAU = Math.PI * 2, HP = Math.PI / 2;
export const rrect = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
export const poly = (c, p) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); };
export const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
export const oval = (c, x, y, rx, ry, a = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, TAU); };
export const lgrad = (c, x0, y0, x1, y1, ...s) => { const g = c.createLinearGradient(x0, y0, x1, y1); s.forEach((v, i) => g.addColorStop(i / (s.length - 1), v)); return g; };
export const rgrad = (c, x, y, r, ...s) => { const g = c.createRadialGradient(x, y, 0, x, y, r); s.forEach((v, i) => g.addColorStop(i / (s.length - 1), v)); return g; };
// drop shadow for one-off drawing (sprites and the pre-rendered ground only, never per frame)
const shade = (c, on, o = 5) => { c.shadowColor = on ? 'rgba(0,0,0,.5)' : 'transparent'; c.shadowBlur = on ? 7 : 0; c.shadowOffsetX = on ? o : 0; c.shadowOffsetY = on ? o * 1.4 : 0; };
const fade = c => c.replace(/[\d.]+\)$/, '0)');
const star = (c, x, y, r, n, k, rot) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, d = i & 1 ? r * k : r; c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } c.closePath(); };

// ---- art: ground layer (painted once into the offscreen canvas bg) ----
export function paintGround(B) {
  const c = bx, h = M.wh, A = W * h; c.fillStyle = B.g; c.fillRect(0, 0, W, h);
  for (let i = 0; i < A / 7000; i++) { const x = R() * W, y = R() * h, r = rr(50, 120), p = B.p[i & 1]; c.fillStyle = rgrad(c, x, y, r, p, fade(p)); c.fillRect(x - r, y - r, r * 2, r * 2); }
  c.globalAlpha = 0.5; for (let i = 0; i < h / 14; i++) { c.fillStyle = B.p[i & 1]; oval(c, R() * W, R() * h, rr(8, 36), rr(5, 18), R() * 3); c.fill(); } c.globalAlpha = 1;
  for (let i = 0; i < A / 55; i++) { c.fillStyle = i & 1 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.07)'; c.fillRect(R() * W, R() * h, rr(0.8, 2.2), rr(0.8, 2.2)); }
  detail(c, h);
  c.fillStyle = lgrad(c, 0, 0, W, 0, 'rgba(0,0,0,.24)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,.24)'); c.fillRect(0, 0, W, h);
}
function tufts(c, n, cols) { c.lineWidth = 1.1; for (let i = 0; i < n; i++) { const x = R() * W, y = R() * M.wh; c.strokeStyle = cols[i & 1]; c.beginPath(); for (const d of [-3, 0, 3]) { c.moveTo(x, y); c.lineTo(x + d, y - rr(3, 6)); } c.stroke(); } }
function detail(c, h) {
  const A = W * h, bio = M.bio; c.lineCap = 'round';
  if (bio === 'urban') { // paving slabs, cracks, rubble
    c.strokeStyle = 'rgba(0,0,0,.13)'; c.lineWidth = 1; c.beginPath();
    for (let y = 0; y < h; y += 28) { c.moveTo(0, y); c.lineTo(W, y); } for (let x = 0; x < W; x += 28) { c.moveTo(x, 0); c.lineTo(x, h); } c.stroke();
    for (let i = 0; i < A / 5000; i++) { c.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.1)' : 'rgba(255,255,255,.05)'; c.fillRect(Math.floor(R() * W / 28) * 28 + 1, Math.floor(R() * h / 28) * 28 + 1, 26, 26); }
    for (let i = 0; i < A / 16000; i++) { let x = R() * W, y = R() * h; c.strokeStyle = 'rgba(15,14,10,.45)'; c.lineWidth = rr(0.6, 1.4); c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 6; j++) c.lineTo(x += rr(-12, 12), y += rr(4, 14)); c.stroke(); }
    for (let i = 0; i < A / 900; i++) { c.fillStyle = R() < 0.5 ? '#77736a' : '#3d3b35'; c.fillRect(R() * W, R() * h, rr(1, 3.5), rr(1, 3)); }
  } else if (bio === 'desert') { // wind ripples, pebbles
    c.strokeStyle = 'rgba(90,66,30,.17)'; c.lineWidth = 1.2;
    for (let i = 0; i < A / 9000; i++) { const x = R() * W, y = R() * h, w = rr(40, 110); for (let j = 0; j < 5; j++) { c.beginPath(); c.moveTo(x, y + j * 6); c.quadraticCurveTo(x + w / 2, y + j * 6 - rr(4, 9), x + w, y + j * 6 + rr(-2, 2)); c.stroke(); } }
    for (let i = 0; i < A / 1500; i++) { c.fillStyle = R() < 0.5 ? '#8a7448' : '#c8ae78'; oval(c, R() * W, R() * h, rr(1, 2.6), rr(0.8, 1.8)); c.fill(); }
  } else if (bio === 'snow') { // drifts and wind streaks, dead grass
    for (let i = 0; i < A / 6000; i++) { const x = R() * W, y = R() * h; c.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(105,122,140,.22)'; c.lineWidth = rr(1.5, 4); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 40, y + rr(-8, 8), x + rr(70, 130), y + rr(-6, 6)); c.stroke(); }
    tufts(c, A / 5000, ['#5c5a48', '#7a745c']);
  } else { // grassland / jungle floor
    const jg = bio === 'jungle';
    if (jg) for (let i = 0; i < A / 500; i++) { c.fillStyle = pick(['rgba(20,40,16,.5)', 'rgba(74,112,52,.4)', 'rgba(45,80,32,.5)']); oval(c, R() * W, R() * h, rr(2, 6), rr(1, 2.5), R() * 3); c.fill(); }
    tufts(c, A / (jg ? 900 : 1100), jg ? ['#1d3a18', '#4c7a36'] : ['#3a4627', '#6b7a45']);
    if (!jg) for (let i = 0; i < A / 5000; i++) { c.fillStyle = pick(['#d8d2a0', '#c9b45a', '#e8e4d0']); const x = R() * W, y = R() * h; for (let j = 0; j < 4; j++) c.fillRect(x + rr(-5, 5), y + rr(-5, 5), 1.6, 1.6); }
  }
}
export function road(x0, y0, x1, y1, w, B) {
  const c = bx, my = (y0 + y1) / 2;
  const P = (col, lw, dash) => { c.strokeStyle = col; c.lineWidth = lw; c.setLineDash(dash || []); c.beginPath(); c.moveTo(x0, y0); c.bezierCurveTo(x0 + 50, my, x1 - 50, my, x1, y1); c.stroke(); };
  c.lineCap = 'butt';
  P('rgba(0,0,0,.2)', w + 16); P(B.dirt, w + 9);                                             // verge
  P(B.pave ? 'rgba(228,222,196,.6)' : 'rgba(0,0,0,.28)', w); P(B.road, w - (B.pave ? 5 : 3)); // surface with edge lines
  P('rgba(0,0,0,.17)', w * 0.62); P(B.road, w * 0.62 - 9);                                    // wheel ruts
  // wear: stains and patches along the curve
  const bz = (t, a, b, d, e) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * e; };
  for (let i = 0; i < Math.abs(y1 - y0) / 14; i++) { const t = R(), x = bz(t, x0, x0 + 50, x1 - 50, x1) + rr(-w / 2 + 7, w / 2 - 7), y = bz(t, y0, my, my, y1); c.fillStyle = R() < 0.6 ? 'rgba(0,0,0,.1)' : 'rgba(255,255,255,.06)'; oval(c, x, y, rr(2, 7), rr(2, 9), R()); c.fill(); }
  if (B.pave) P('rgba(238,228,184,.62)', 2.5, [14, 14]);
  c.setLineDash([]);
}
function tree(c, x, y, r, B, palm) {
  c.fillStyle = 'rgba(0,0,0,.3)'; oval(c, x + r * 0.45, y + r * 0.6, r * 1.05, r * 0.95); c.fill();
  if (palm) {
    c.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + rr(-0.2, 0.2); for (const [col, lw] of [[B.tr[0], 4.6], [B.tr[1], 2]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + 0.5) * r * 0.7, y + Math.sin(a + 0.5) * r * 0.7, x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25); c.stroke(); } }
    c.fillStyle = '#3a2c18'; disc(c, x, y, 2.2); c.fill(); return;
  }
  c.fillStyle = B.tr[0]; disc(c, x, y, r * 0.8); c.fill();
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + R(); disc(c, x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.46); c.fill(); }
  c.fillStyle = B.tr[1]; for (let i = 0; i < 6; i++) { const a = R() * TAU, d = R() * r * 0.55; disc(c, x + Math.cos(a) * d - r * 0.18, y + Math.sin(a) * d - r * 0.18, r * rr(0.24, 0.4)); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,.11)'; for (let i = 0; i < 4; i++) { disc(c, x - r * rr(0.1, 0.55), y - r * rr(0.1, 0.55), r * rr(0.12, 0.24)); c.fill(); }
  c.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 3; i++) { disc(c, x + r * rr(0.2, 0.6), y + r * rr(0.2, 0.6), r * rr(0.14, 0.26)); c.fill(); }
}
function pine(c, x, y, r, B) {
  c.fillStyle = 'rgba(0,0,0,.28)'; star(c, x + r * 0.5, y + r * 0.65, r, 9, 0.55, 0); c.fill();
  for (let s = 0; s < 4; s++) {
    const q = r * (1 - s * 0.23); c.fillStyle = s & 1 ? B.tr[1] : B.tr[0]; star(c, x, y, q, 9, 0.55, s * 0.35); c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)'; star(c, x - q * 0.2, y - q * 0.2, q * 0.5, 9, 0.5, s * 0.35 + 0.2); c.fill();
  }
  c.fillStyle = 'rgba(255,255,255,.8)'; disc(c, x - 1, y - 1, r * 0.13); c.fill();
}
function rock(c, x, y, r, snow) {
  const p = []; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, d = r * rr(0.7, 1); p.push(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75); }
  c.save(); c.translate(4, 5); c.fillStyle = 'rgba(0,0,0,.28)'; poly(c, p); c.fill(); c.restore();
  c.fillStyle = snow ? '#d3dce2' : '#6f6553'; poly(c, p); c.fill();
  c.fillStyle = snow ? '#fbfdff' : '#93876f'; poly(c, [x + r * 0.15, y + r * 0.1, p[6], p[7], p[8], p[9], p[10], p[11], p[12], p[13]]); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 0.8; poly(c, p); c.stroke();
}
function ruin(c, x, y) {
  const w = rr(44, 68), h = rr(34, 54); x -= w / 2; y -= h / 2;
  c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x + 5, y + 7, w, h);
  c.fillStyle = '#4c483f'; c.fillRect(x, y, w, h);
  c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 1; c.beginPath(); for (let q = 9; q < w; q += 9) { c.moveTo(x + q, y); c.lineTo(x + q, y + h); } for (let q = 9; q < h; q += 9) { c.moveTo(x, y + q); c.lineTo(x + w, y + q); } c.stroke();
  c.fillStyle = rgrad(c, x + w * 0.55, y + h * 0.55, w * 0.42, 'rgba(14,11,8,.7)', 'rgba(14,11,8,0)'); c.fillRect(x, y, w, h);
  c.lineCap = 'butt';
  const wall = (a, b, d, e) => { for (const [col, lw, o] of [['rgba(0,0,0,.4)', 6, 2.5], ['#8d887a', 5, 0], ['#b0ab9b', 1.5, -1.3]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(a + o, b + o); c.lineTo(d + o, e + o); c.stroke(); } };
  wall(x, y, x + w * rr(0.5, 0.9), y); wall(x, y, x, y + h * rr(0.6, 1)); wall(x + w, y + h * rr(0.3, 0.6), x + w, y + h); wall(x + w * rr(0.2, 0.5), y + h, x + w, y + h);
  for (let j = 0; j < 18; j++) { c.fillStyle = pick(['#7d786a', '#5d594f', '#9a9484']); const s = rr(1.5, 4.5); c.fillRect(x + rr(-8, w + 8), y + rr(-6, h + 10), s, s * rr(0.6, 1)); }
}
function bldg(c, x, y) {
  const w = rr(46, 66), h = rr(36, 52); x -= w / 2; y -= h / 2;
  c.fillStyle = 'rgba(0,0,0,.36)'; c.fillRect(x + 7, y + 10, w, h);
  c.fillStyle = lgrad(c, x, y, x + w, y + h, '#8f8b7d', '#69655a'); c.fillRect(x, y, w, h);
  c.strokeStyle = '#aaa595'; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, h - 2);
  c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1; c.strokeRect(x + 4, y + 4, w - 8, h - 8);
  for (let j = 0; j < 3; j++) { const ax = x + rr(8, w - 18), ay = y + rr(8, h - 16); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(ax + 2, ay + 3, 9, 7); c.fillStyle = '#a19e92'; c.fillRect(ax, ay, 9, 7); c.fillStyle = '#55524a'; disc(c, ax + 4.5, ay + 3.5, 2.2); c.fill(); }
}
export function prop(k, x, y, B) {
  const c = bx;
  if (k === 'ruin') { if (M.bio === 'urban' && R() < 0.4) bldg(c, x, y); else ruin(c, x, y); }
  else if (k === 'tree') for (let j = 0; j < (B.dense ? 7 : 4); j++) tree(c, x + rr(-24, 24), y + rr(-16, 16), rr(9, B.dense ? 19 : 15), B, B.dense && R() < 0.4);
  else if (k === 'pine') for (let j = 0; j < 4; j++) pine(c, x + rr(-20, 20), y + rr(-12, 12), rr(9, 14), B);
  else if (k === 'cactus') for (let j = 0; j < 3; j++) {
    const tx = x + rr(-24, 24), ty = y + rr(-14, 14);
    if (j === 2) { c.strokeStyle = '#8d7a3e'; c.lineWidth = 1.2; c.beginPath(); for (let i = 0; i < 9; i++) { const a = R() * TAU; c.moveTo(tx, ty); c.lineTo(tx + Math.cos(a) * rr(4, 9), ty + Math.sin(a) * rr(3, 7)); } c.stroke(); continue; }
    c.fillStyle = 'rgba(0,0,0,.28)'; oval(c, tx + 5, ty + 6, 10, 5.5); c.fill();
    for (const [dx, dy, r] of [[-8, 1, 3.2], [8, -1, 3.2], [0, 0, 5.6]]) { c.fillStyle = B.tr[0]; disc(c, tx + dx, ty + dy, r); c.fill(); c.fillStyle = B.tr[1]; disc(c, tx + dx - r * 0.25, ty + dy - r * 0.25, r * 0.55); c.fill(); }
    c.strokeStyle = B.tr[0]; c.lineWidth = 2.4; c.beginPath(); c.moveTo(tx - 6, ty + 0.5); c.lineTo(tx + 6, ty - 0.5); c.stroke();
  } else if (k === 'rock') for (let j = 0; j < 3; j++) rock(c, x + rr(-20, 20), y + rr(-10, 10), rr(7, 16), 0);
  else if (k === 'drift') for (let j = 0; j < 3; j++) {
    const tx = x + rr(-20, 20), ty = y + rr(-10, 10), r = rr(9, 18);
    if (j === 2) { rock(c, tx, ty, r * 0.6, 1); continue; }
    c.fillStyle = 'rgba(96,116,138,.3)'; oval(c, tx + 4, ty + 4, r, r * 0.55); c.fill(); c.fillStyle = rgrad(c, tx - r * 0.3, ty - r * 0.2, r, '#ffffff', '#e3e9ee'); oval(c, tx, ty, r, r * 0.55); c.fill();
  }
}
export function bag(c, x, y, w, h, a, col) {
  c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; rrect(c, -w / 2, -h / 2, w, h, h * 0.42); c.fill(); c.strokeStyle = 'rgba(50,40,22,.6)'; c.lineWidth = 0.8; c.stroke();
  c.shadowColor = 'transparent'; c.fillStyle = 'rgba(255,255,255,.17)'; rrect(c, -w / 2 + 1.5, -h / 2 + 1, w - 3, h * 0.32, 1.5); c.fill();
  c.strokeStyle = 'rgba(50,40,22,.3)'; c.beginPath(); c.moveTo(w / 2 - 2.5, -h / 2 + 1.5); c.lineTo(w / 2 - 2.5, h / 2 - 1.5); c.stroke(); c.restore();
}
export function sandbags(y) { const c = bx; c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, y - 3, W, 23); for (let r = 0; r < 2; r++) for (let x = -13 * r; x < W; x += 26) bag(c, x + 13, y - 0.5 + r * 11, 25, 11.5, rr(-0.04, 0.04), r ? '#a8976c' : '#bfae80'); }
export function crate(x, y, w = 16, h = 11) {
  const c = bx; c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x - w / 2 + 3, y - h / 2 + 4, w, h); c.fillStyle = '#5a6340'; c.fillRect(x - w / 2, y - h / 2, w, h);
  c.strokeStyle = '#2c321f'; c.lineWidth = 1; c.strokeRect(x - w / 2 + 0.5, y - h / 2 + 0.5, w - 1, h - 1); c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x - w / 2 + 1, y - h / 2 + 1, w - 2, 2);
  c.fillStyle = '#d7c98c'; c.fillRect(x - 3, y - 1, 6, 2);
}
function crater(c, x, y, r) {
  c.fillStyle = rgrad(c, x, y, r * 2, 'rgba(30,26,18,.5)', 'rgba(30,26,18,.22)', 'rgba(30,26,18,0)'); oval(c, x, y, r * 2, r * 1.5); c.fill();
  c.fillStyle = rgrad(c, x - r * 0.2, y - r * 0.15, r, 'rgba(10,9,7,.9)', 'rgba(28,24,17,.8)', 'rgba(56,48,33,.6)'); oval(c, x, y, r, r * 0.72); c.fill();
  c.lineWidth = 1.4; c.strokeStyle = 'rgba(215,200,155,.32)'; c.beginPath(); c.ellipse(x, y, r, r * 0.72, 0, -0.3, 1.9); c.stroke();
  c.strokeStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(x, y, r, r * 0.72, 0, 2.8, 5); c.stroke();
  c.fillStyle = 'rgba(30,26,18,.5)'; for (let j = 0; j < 6; j++) { const a = R() * TAU, d = r * rr(1.2, 2); c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75, rr(1, 2.4), rr(1, 2)); }
}
export function craters(n, y0, y1) { for (let i = 0; i < n; i++) crater(bx, R() * W, rr(y0, y1), rr(6, 16)); }

// ---- art: sprite cache. Every unit part is drawn once at 2x (with its soft shadow) and blitted. ----
const SC = new Map();
function spr(key, w, h, fn) {
  let s = SC.get(key);
  if (!s) { s = document.createElement('canvas'); s.width = w * 2; s.height = h * 2; s.w = w; s.h = h; const c = s.getContext('2d'); c.scale(2, 2); c.translate(w / 2, h / 2); c.lineJoin = 'round'; fn(c); SC.set(key, s); }
  return s;
}
// flat-colour copy of a sprite (air shadows, burnt wrecks)
function tint(s, key, col) {
  let t = SC.get(key);
  if (!t) { t = document.createElement('canvas'); t.width = s.width; t.height = s.height; t.w = s.w; t.h = s.h; const c = t.getContext('2d'); c.drawImage(s, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = col; c.fillRect(0, 0, t.width, t.height); SC.set(key, t); }
  return t;
}
// soft radial blob in any colour (fire, smoke, dust, lights)
function glow(col, core = 0.25) {
  return spr('g:' + col + core, 32, 32, c => { c.fillStyle = rgrad(c, 0, 0, 16, 'rgba(0,0,0,1)', `rgba(0,0,0,${core + 0.5})`, 'rgba(0,0,0,.3)', 'rgba(0,0,0,0)'); c.fillRect(-16, -16, 32, 32); c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(-16, -16, 32, 32); });
}
const FIRE = () => spr('fire', 32, 32, c => { c.fillStyle = rgrad(c, 0, 0, 16, 'rgba(255,252,225,1)', 'rgba(255,214,96,.96)', 'rgba(255,120,34,.7)', 'rgba(170,40,8,0)'); c.fillRect(-16, -16, 32, 32); });
function put(s, x, y, a = 0, k = 1, fl = 0) {
  const w = s.w * k, h = s.h * k;
  if (a) { cx.save(); cx.translate(x, y); cx.rotate(a); x = y = 0; }
  cx.drawImage(s, x - w / 2, y - h / 2, w, h);
  if (fl) { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 0.75; cx.drawImage(s, x - w / 2, y - h / 2, w, h); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; }
  if (a) cx.restore();
}
// USA blue, Iron Pact red: when you play the Iron Pact your troops wear red and the enemy blue.
// Each faction has its own kit: c/d team colour, hull/hd/hl vehicle paint, uni uniform.
const FAC = {
  usa: { k: 'usa', c: '#4a90e2', d: '#2f5f99', hull: '#8f8c68', hd: '#5c5a43', hl: '#b0ad86', uni: '#78765a' },
  pact: { k: 'pact', c: '#e0513b', d: '#8c2f25', hull: '#52623f', hd: '#333e29', hl: '#70825a', uni: '#4a593b' },
};
const BPAL = { liberty: { me: FAC.usa, en: FAC.pact, gun: '#4a90e2' }, pact: { me: FAC.pact, en: FAC.usa, gun: '#e0513b' } };
const BP = () => BPAL[MODE.id] || BPAL.liberty;
const fac = side => (side === 'A' ? BP().me : BP().en);
export const teamCol = side => fac(side).c;

function soldierArt(c, f, kind) { // faces up; kind r rifleman, at launcher, mg gunner
  shade(c, 1, 4); c.fillStyle = f.hd; oval(c, 0, 1, 5.4, 3.5); c.fill(); shade(c, 0);
  c.fillStyle = '#35362a'; rrect(c, -2.8, 2.4, 5.6, 3.8, 1.3); c.fill();                       // pack
  c.fillStyle = lgrad(c, -5.4, 0, 5.4, 0, f.hd, f.uni, f.hl, f.uni); oval(c, 0, 1, 5.4, 3.3); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 0.6; c.stroke();
  c.lineCap = 'round'; c.strokeStyle = f.uni; c.lineWidth = 2.1; c.beginPath();              // arms
  if (kind === 'mg') { c.moveTo(4.2, 0.5); c.lineTo(1.4, -5); c.moveTo(-4.2, 0.5); c.lineTo(-1.4, -5); } else { c.moveTo(4.2, 0.5); c.lineTo(2.8, -3.8); c.moveTo(-4.2, 0.5); c.lineTo(2, -6.6); }
  c.stroke(); c.lineCap = 'butt';
  if (kind === 'at') { c.fillStyle = '#2c3323'; rrect(c, 2.2, -11, 3.2, 15.5, 1.2); c.fill(); c.fillStyle = '#596648'; c.fillRect(2.2, -11, 3.2, 2.4); c.fillStyle = '#14160f'; c.fillRect(2.6, 3.4, 2.4, 1.6); }
  else if (kind === 'mg') { c.fillStyle = '#15170f'; c.fillRect(-1, -16, 2, 13); c.fillStyle = '#2b2e24'; c.fillRect(-1.7, -8, 3.4, 6); c.strokeStyle = '#15170f'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(0, -11); c.lineTo(-3.4, -13.5); c.moveTo(0, -11); c.lineTo(3.4, -13.5); c.stroke(); }
  else { c.fillStyle = '#15170f'; c.fillRect(1.8, -11.5, 1.6, 12.5); c.fillStyle = '#3a2f20'; c.fillRect(1.6, -1.5, 2, 3.6); }
  c.fillStyle = f.c; c.fillRect(-5.3, 0, 1.7, 2.2); c.fillRect(3.6, 0, 1.7, 2.2);              // shoulder patches
  c.fillStyle = rgrad(c, -1.2, -1.8, 4.2, f.hl, f.uni, f.hd); disc(c, 0, -0.6, 3.6); c.fill(); // helmet
  c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.6; c.stroke();
  c.strokeStyle = f.c; c.lineWidth = 1.25; disc(c, 0, -0.6, 2.25); c.stroke();                 // team helmet band
}
const MUZ = { r: [2.6, -12.5], at: [3.8, -12], mg: [0, -17] };
function hullArt(c, f, boss, down) {
  if (down) c.rotate(Math.PI);
  const us = f.k === 'usa', hw = us ? 11.5 : 10.5, nose = us ? [-hw, -13, -8.5, -17.6, 8.5, -17.6, hw, -13] : [-hw, -13.5, -5.5, -18.2, 5.5, -18.2, hw, -13.5];
  shade(c, 1); c.fillStyle = '#191a15'; rrect(c, -16, -17, 32, 34, 2.5); c.fill(); shade(c, 0);
  c.strokeStyle = 'rgba(255,255,255,.15)'; c.lineWidth = 0.9; c.beginPath();                  // tread links
  for (let y = -15.5; y < 17; y += 2.6) { c.moveTo(-15.6, y); c.lineTo(-10, y); c.moveTo(10, y); c.lineTo(15.6, y); } c.stroke();
  c.fillStyle = f.hd; c.fillRect(-13.2, -16.4, 3, 32.4); c.fillRect(10.2, -16.4, 3, 32.4);     // fenders
  c.fillStyle = lgrad(c, -hw, 0, hw, 0, f.hd, f.hull, f.hl, f.hull, f.hd);
  poly(c, nose.concat(us ? [hw, 16.2, -hw, 16.2] : [hw, 15, -hw, 15])); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 0.7; c.stroke();
  c.fillStyle = 'rgba(255,255,255,.14)'; poly(c, nose); c.fill();                              // glacis
  c.strokeStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.moveTo(-hw, -13); c.lineTo(hw, -13); c.stroke();
  c.fillStyle = us ? 'rgba(70,60,30,.22)' : 'rgba(20,24,12,.28)'; for (const [px, py, pr] of [[-5, -8, 4.5], [6, 2, 5], [-6, 10, 4]]) { oval(c, px, py, pr, pr * 0.7, 0.6); c.fill(); }
  c.fillStyle = 'rgba(0,0,0,.3)'; rrect(c, -8.5, 8.6, 17, 6.2, 1); c.fill();                    // engine deck
  c.strokeStyle = 'rgba(255,255,255,.13)'; c.lineWidth = 0.6; c.beginPath(); for (let x = -7; x <= 7; x += 2) { c.moveTo(x, 9.4); c.lineTo(x, 14); } c.stroke();
  c.fillStyle = f.c; c.fillRect(-4.5, 10, 9, 3.2); c.fillRect(-13.2, -15.6, 3, 2.4); c.fillRect(10.2, -15.6, 3, 2.4); // recognition panels
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.strokeRect(-4.5, 10, 9, 3.2);
  if (us) { c.fillStyle = '#16170f'; c.fillRect(-7, 15, 14, 1.3); }
  else for (const sx of [-8.8, 1.2]) { c.fillStyle = lgrad(c, 0, 14.8, 0, 18.4, f.hl, f.hd); rrect(c, sx, 14.8, 7.6, 3.6, 1.6); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.stroke(); } // fuel drums
  if (boss) {
    for (const sx of [-18.4, 15.6]) { c.fillStyle = f.hd; rrect(c, sx, -13, 2.8, 27, 1); c.fill(); c.strokeStyle = 'rgba(0,0,0,.55)'; c.stroke(); c.fillStyle = 'rgba(255,255,255,.2)'; for (let y = -10; y < 13; y += 5) c.fillRect(sx + 1, y, 0.9, 0.9); }
    c.fillStyle = 'rgba(240,196,25,.8)'; for (let x = -7; x < 7; x += 4) poly(c, [x, -14, x + 2, -14, x + 3.4, -16.8, x + 1.4, -16.8]), c.fill();
  }
}
function turretArt(c, f, boss) { // faces up, pivots on the sprite centre
  const us = f.k === 'usa';
  c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 6;
  c.fillStyle = '#1f211a'; c.fillRect(-1.35, -29, 2.7, 21); c.shadowColor = 'transparent';
  c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(-1.35, -29, 0.8, 21);
  c.fillStyle = f.hd; rrect(c, -2, us ? -21 : -18, 4, 5.6, 1); c.fill();                       // bore evacuator
  c.fillStyle = '#0d0e0a'; c.fillRect(-1.7, -30.4, 3.4, 2);
  if (boss) { c.fillStyle = '#16170f'; rrect(c, -2.8, -32, 5.6, 4.4, 1); c.fill(); c.fillStyle = '#000'; c.fillRect(-2.8, -30.6, 5.6, 0.9); }
  c.fillStyle = f.hd; rrect(c, -3.6, -11, 7.2, 4.4, 1); c.fill();                              // mantlet
  c.shadowColor = 'rgba(0,0,0,.5)'; c.fillStyle = rgrad(c, -2.5, -3, 12, f.hl, f.hull, f.hd);
  if (us) poly(c, [-5, -9, 5, -9, 9.6, -3, 9.6, 6.5, 7, 11, -7, 11, -9.6, 6.5, -9.6, -3]); else oval(c, 0, 0, 8.8, 8.4);
  c.fill(); c.shadowColor = 'transparent'; c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 0.7; c.stroke();
  if (us) {
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 0.6; c.beginPath(); for (let x = -5.5; x <= 5.5; x += 1.8) { c.moveTo(x, 7.6); c.lineTo(x, 10.6); } c.moveTo(-6.4, 7.6); c.lineTo(6.4, 7.6); c.stroke(); // bustle rack
    c.fillStyle = 'rgba(255,255,255,.12)'; poly(c, [-5, -9, 5, -9, 9.6, -3, 7, -3, 4, -7, -4, -7, -7, -3, -9.6, -3]); c.fill();
    c.fillStyle = '#22241c'; c.fillRect(3.4, -6, 3, 2.6);                                       // gunner sight
  } else {
    c.fillStyle = f.hd; for (let i = -3; i <= 3; i++) { if (!i) continue; c.save(); c.rotate(i * 0.3); c.fillRect(-1.3, -8.9, 2.6, 2.1); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.4; c.strokeRect(-1.3, -8.9, 2.6, 2.1); c.restore(); } // reactive armour bricks
    c.fillStyle = '#c9dbe2'; disc(c, 4.8, -4.6, 1.3); c.fill(); c.fillStyle = '#7a2218'; c.fillRect(-6.4, -5.6, 2.2, 1.7);
    c.fillStyle = f.hd; rrect(c, -6, 7.2, 12, 2.3, 1.1); c.fill(); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.5; c.stroke(); // snorkel tube
  }
  for (const [hx, hy, hr] of [[-3.6, 1.6, 2.5], [3.8, 2.4, 2.1]]) { c.fillStyle = f.hd; disc(c, hx, hy, hr); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 0.6; c.stroke(); c.fillStyle = 'rgba(255,255,255,.18)'; disc(c, hx - 0.6, hy - 0.6, hr * 0.4); c.fill(); }
  c.strokeStyle = '#15170f'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-3.6, 1.6); c.lineTo(-5.4, -4.6); c.stroke(); // commander's MG
  c.fillStyle = f.c; if (us) poly(c, [-2.4, 6.4, 0, 3.6, 2.4, 6.4, 1.3, 6.4, 0, 5, -1.3, 6.4]); else star(c, 0, 4.9, 2.1, 5, 0.45, -HP); c.fill(); // team mark
  if (boss) { c.fillStyle = f.c; c.fillRect(us ? -9.6 : -8.6, -1.2, us ? 19.2 : 17.2, 1.5); }
}
function heliArt(c, f) { // faces up; ground shadow is drawn separately
  const us = f.k === 'usa', ww = us ? 12.5 : 15;
  c.fillStyle = f.hd; poly(c, [-1.7, 6, 1.7, 6, 0.9, 25, -0.9, 25]); c.fill();                  // tail boom
  c.fillRect(-5.5, 20.5, 11, 2.1); c.fillStyle = '#15170f'; c.fillRect(1.6, 22.5, 1.1, 6);
  c.fillStyle = f.c; c.fillRect(-1.5, 12, 3, 3.2);
  c.fillStyle = lgrad(c, 0, -2, 0, 3, f.hull, f.hd); poly(c, [-ww, -0.5, ww, -0.5, ww, 2, 3, 3.6, -3, 3.6, -ww, 2]); c.fill(); // stub wings
  for (const sx of [-1, 1]) { c.fillStyle = '#2a2d24'; rrect(c, sx * (ww - 2.2) - 1.7, -4, 3.4, 8.5, 1.6); c.fill(); c.fillStyle = '#0d0e0a'; disc(c, sx * (ww - 2.2), -3.6, 1.1); c.fill(); if (!us) { c.fillStyle = '#2a2d24'; rrect(c, sx * (ww - 7) - 1.3, -3, 2.6, 7, 1.2); c.fill(); } }
  c.fillStyle = lgrad(c, -6, 0, 6, 0, f.hd, f.hull, f.hl, f.hull, f.hd); oval(c, 0, -1, us ? 5.4 : 6.4, 12.5); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 0.7; c.stroke();
  for (const sx of [-1, 1]) { c.fillStyle = f.hd; rrect(c, sx * 5.4 - 1.6, 0.5, 3.2, 7.5, 1.5); c.fill(); c.fillStyle = '#0d0e0a'; c.fillRect(sx * 5.4 - 1, 7, 2, 1.4); } // engines
  c.fillStyle = lgrad(c, -3, -11, 3, -5, '#cfeaff', '#5d95c4'); oval(c, 0, -8.6, 3, 3.5); c.fill(); c.fillStyle = lgrad(c, -3, -5, 3, 0, '#9fcdf0', '#3f6f9c'); oval(c, 0, -3.6, 3.3, 2.7); c.fill(); // canopy
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 0.5; oval(c, 0, -8.6, 3, 3.5); c.stroke();
  c.fillStyle = '#15170f'; c.fillRect(-0.7, -15.5, 1.4, 3);                                    // chin gun
}
function uavArt(c, f) {
  c.fillStyle = lgrad(c, 0, -2, 0, 3, '#a4ab9c', '#727868'); poly(c, [-24, -0.6, 24, -0.6, 24, 0.9, 3, 3.4, -3, 3.4, -24, 0.9]); c.fill(); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 0.5; c.stroke();
  c.fillStyle = f.c; c.fillRect(-23, -0.5, 4, 1.4); c.fillRect(19, -0.5, 4, 1.4);
  c.fillStyle = lgrad(c, -2.4, 0, 2.4, 0, '#6d7364', '#b0b7a8', '#6d7364'); rrect(c, -1.9, -11, 3.8, 23, 1.9); c.fill(); c.stroke();
  oval(c, 0, -9.5, 2.6, 3.4); c.fill(); c.fillStyle = '#2a2d24'; disc(c, 0, -11.5, 1.1); c.fill();
  c.fillStyle = '#7d8474'; poly(c, [-1, 9, -8, 13.5, -7.4, 14.6, 0, 11.6, 7.4, 14.6, 8, 13.5, 1, 9]); c.fill();
  c.fillStyle = '#2a2d24'; c.fillRect(-9, 1.2, 1.6, 4); c.fillRect(7.4, 1.2, 1.6, 4);
}
function bunkArt(c, f) { // slit faces down the field
  shade(c, 1, 6); c.fillStyle = '#5b584f'; poly(c, [-20, -18, 20, -18, 26, -11, 26, 10, 20, 16, -20, 16, -26, 10, -26, -11]); c.fill(); shade(c, 0);
  c.fillStyle = lgrad(c, -26, -18, 26, 16, '#9b978b', '#77746a', '#5f5c54'); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 0.8; c.stroke();
  c.fillStyle = lgrad(c, -18, -13, 18, 8, '#8a877c', '#66635b'); rrect(c, -19, -13, 38, 20, 5); c.fill(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1; c.stroke();
  c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(-12, -11); c.lineTo(-6, -3); c.lineTo(-9, 4); c.moveTo(8, -12); c.lineTo(11, -5); c.stroke(); // cracks
  c.fillStyle = 'rgba(60,72,40,.5)'; for (const [px, py, pr] of [[-10, -6, 6], [9, 0, 7], [0, -9, 4]]) { oval(c, px, py, pr, pr * 0.6, 0.5); c.fill(); }
  c.fillStyle = '#0b0a08'; rrect(c, -15, 8, 30, 5, 1.5); c.fill(); c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(-15, 13, 30, 1);
  c.fillStyle = f.c; c.fillRect(-4, -8, 8, 5); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 0.6; c.strokeRect(-4, -8, 8, 5);
  for (const [px, py, a] of [[-24, 15, 0.5], [24, 15, -0.5], [-27, 4, 1.5], [27, 4, 1.5]]) bag(c, px, py, 10, 5.5, a, '#a8976c');
}
// sandbag horseshoe, open to the rear
function nestArt(c, R0, n) {
  c.fillStyle = 'rgba(34,28,18,.6)'; oval(c, 0, 2, R0 - 2, R0 * 0.8); c.fill();
  const bw = 1.35 * Math.PI * R0 / n * 1.12, bh = Math.min(11, bw * 0.5);
  shade(c, 1, 4); for (let i = 0; i < n; i++) { const a = Math.PI * 0.83 + i / (n - 1) * Math.PI * 1.34; bag(c, Math.cos(a) * R0, Math.sin(a) * R0 * 0.86 + 2, bw, bh, a + HP, i & 1 ? '#a8976c' : '#bfae80'); c.shadowColor = 'rgba(0,0,0,.5)'; }
  shade(c, 0); for (let i = 0; i < n - 3; i++) { const a = Math.PI * 1.02 + i / (n - 4) * Math.PI * 0.96; bag(c, Math.cos(a) * (R0 - 1.5), Math.sin(a) * (R0 - 1.5) * 0.86 + 1, bw * 0.92, bh * 0.92, a + HP, i & 1 ? '#cdbd8e' : '#b7a678'); }
}
function pgunArt(c, f) { // the player's heavy MG: faces up, pivots on the sprite centre
  c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 6;
  c.fillStyle = '#15170f'; c.fillRect(-1.6, -39, 3.2, 28); c.shadowColor = 'transparent';
  c.fillStyle = '#2d3027'; rrect(c, -2.7, -31, 5.4, 15, 1.2); c.fill(); c.fillStyle = '#0d0e0a'; for (let y = -29; y < -18; y += 3) c.fillRect(-1.2, y, 2.4, 1.3);
  c.fillStyle = '#0d0e0a'; rrect(c, -2.3, -41, 4.6, 3.4, 1); c.fill();
  c.fillStyle = '#30342a'; rrect(c, -4, -14, 8, 18, 2); c.fill();
  c.fillStyle = '#4b5a36'; rrect(c, -11, -6, 6, 9, 1.2); c.fill(); c.strokeStyle = '#c9a53a'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-5.4, -3); c.lineTo(-3.4, -4.5); c.stroke();
  c.shadowColor = 'rgba(0,0,0,.5)'; c.fillStyle = lgrad(c, -14, 0, 14, 0, f.d, f.c, f.d); poly(c, [-14, -13, -3, -13, -3, -15, 3, -15, 3, -13, 14, -13, 12, -7.5, -12, -7.5]); c.fill(); c.shadowColor = 'transparent';
  c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 0.8; c.stroke(); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(-13, -12.6, 26, 1.1);
  c.fillStyle = lgrad(c, -8, 0, 8, 0, f.hd, f.uni, f.hl, f.uni); oval(c, 0, 10.5, 8, 4.8); c.fill(); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.6; c.stroke();
  c.lineCap = 'round'; c.strokeStyle = f.uni; c.lineWidth = 2.8; c.beginPath(); c.moveTo(6, 9); c.lineTo(3, 1); c.moveTo(-6, 9); c.lineTo(-3, 1); c.stroke();
  c.fillStyle = rgrad(c, -1.6, 6.4, 6.4, f.hl, f.uni, f.hd); disc(c, 0, 8, 5.4); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 0.7; c.stroke();
  c.strokeStyle = f.c; c.lineWidth = 1.8; disc(c, 0, 8, 3.4); c.stroke();
}

// ---- art: units ----
const rot = (lx, ly, a) => [lx * Math.cos(a) - ly * Math.sin(a), lx * Math.sin(a) + ly * Math.cos(a)];
function mflash(x, y, a, s) { // a = direction of fire
  const g = FIRE(); cx.drawImage(g, x - s * 1.7, y - s * 1.7, s * 3.4, s * 3.4);
  cx.save(); cx.translate(x, y); cx.rotate(a + HP); cx.fillStyle = '#fffbe0';
  poly(cx, [0, -s * 2.3, s * 0.42, -s * 0.2, s * 1.3, -s * 0.9, s * 0.4, s * 0.25, 0, s * 0.5, -s * 0.4, s * 0.25, -s * 1.3, -s * 0.9, -s * 0.42, -s * 0.2]); cx.fill(); cx.restore();
}
function hb(u, w = 24) {
  if (u.hp >= u.mh) return;
  const x = u.x - w / 2, y = u.y - UT[u.t].s - 11, f = Math.max(0, u.hp) / u.mh;
  cx.fillStyle = 'rgba(8,10,6,.82)'; rrect(cx, x - 1.5, y - 1.5, w + 3, 6.5, 2); cx.fill();
  cx.fillStyle = u.side === 'A' ? (f > 0.5 ? '#7ddc8a' : f > 0.25 ? '#f0c419' : '#ff6a4a') : '#ff5a40'; rrect(cx, x, y, w * f, 3.5, 1); cx.fill();
  cx.fillStyle = 'rgba(255,255,255,.35)'; cx.fillRect(x + 0.5, y, Math.max(0, w * f - 1), 1);
}
const ring = (x, y, r, col) => { cx.globalAlpha = 0.5; cx.strokeStyle = col; cx.lineWidth = 1.5; oval(cx, x, y, r, r * 0.72); cx.stroke(); cx.globalAlpha = 0.1; cx.fillStyle = col; cx.fill(); cx.globalAlpha = 1; };
function trooper(u, x, y, f, kind, a, mv, mf, i = 0) {
  const s = spr('sol:' + f.k + kind, 24, 36, c => soldierArt(c, f, kind)), b = mv ? Math.sin(u.ph * 10 + i * 2.1) : 0;
  put(s, x + Math.cos(a) * b * 0.7, y + Math.sin(a) * b * 0.7, a + HP + b * 0.07, 1, u.fl);
  if (mf) { const [mx, my] = rot(MUZ[kind][0], MUZ[kind][1], a + HP); mflash(x + mx, y + my, a, kind === 'at' ? 5 : 2.6); }
}
function tank(u, f, boss, a, mv) {
  const k = boss ? 1.55 : 1, E = u.side === 'E', rc = u.mf > 0 ? u.mf / 0.08 * 2.6 * k : 0, { x, y } = u;
  if (mv) { // ruts stay in the ground, dust trails behind
    if (Math.abs(y - (u.ty == null ? y + 9 : u.ty)) > 5) { u.ty = y; bx.fillStyle = 'rgba(20,16,10,.17)'; bx.fillRect(x - 15.5 * k, y, 5.5 * k, 3); bx.fillRect(x + 10 * k, y, 5.5 * k, 3); }
    if (R() < 0.22 && M.fx.length < 150) fxp('d', x + rr(-13, 13) * k, y + (E ? -15 : 15) * k, rr(-8, 8), (E ? -1 : 1) * rr(4, 14), 0.8, rr(5, 9) * k, `rgb(${M.B.du})`);
  }
  put(spr(`hull:${f.k}${E}${boss}`, 54, 60, c => hullArt(c, f, boss, E)), x, y + (mv ? Math.sin(u.ph * 34) * 0.3 : 0), 0, k, u.fl);
  put(spr(`tur:${f.k}${boss}`, 30, 70, c => turretArt(c, f, boss)), x - Math.cos(a) * rc, y - Math.sin(a) * rc, a + HP, k, u.fl);
  if (u.mf) mflash(x + Math.cos(a) * 31 * k, y + Math.sin(a) * 31 * k, a, 6.5 * k);
}
function rotor(x, y, a, r) {
  cx.fillStyle = 'rgba(16,18,14,.13)'; disc(cx, x, y, r); cx.fill(); cx.strokeStyle = 'rgba(16,18,14,.25)'; cx.lineWidth = 1; cx.stroke();
  cx.fillStyle = 'rgba(16,18,14,.2)'; for (let i = 0; i < 4; i++) { const b = a + i * HP; cx.beginPath(); cx.moveTo(x, y); cx.arc(x, y, r, b, b + 0.45); cx.closePath(); cx.fill(); }
  cx.strokeStyle = 'rgba(12,14,10,.7)'; cx.lineWidth = 1.6; cx.beginPath(); for (let i = 0; i < 4; i++) { const b = a + i * HP + 0.45; cx.moveTo(x, y); cx.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); } cx.stroke();
  cx.fillStyle = '#1a1c16'; disc(cx, x, y, 2.3); cx.fill();
}
const heliSpr = f => spr('heli:' + f.k, 48, 70, c => heliArt(c, f)), uavSpr = f => spr('uav:' + f.k, 56, 40, c => uavArt(c, f));
const flyY = u => (u.t === 'ah' ? u.y + Math.sin(u.ph * 2) * 3 : u.y), uavA = u => Math.cos(u.ph * 0.6) * 0.3;
function hidden(u) { return u.side === 'E' && M.mod.k === 'fog' && u.y - M.cam < M.line * 0.42 && !u.fl; } // fog: unseen until close
function flyShadow(u) {
  if (hidden(u)) return; const f = fac(u.side), uav = u.t === 'uav', s = uav ? uavSpr(f) : heliSpr(f);
  cx.globalAlpha = 0.26; put(tint(s, 'sh:' + u.t + f.k, '#000'), u.x + 15, u.y + (uav ? 26 : 31), uav ? uavA(u) : (u.da == null ? u.ang : u.da) + HP, 0.92); cx.globalAlpha = 1;
}
export function drawUnit(u) {
  if (hidden(u)) return;
  const { x, y } = u, t = u.t, f = fac(u.side), mv = u.py != null && u.py !== y; u.py = y;
  let d = u.ang - (u.da == null ? u.ang : u.da); d = Math.atan2(Math.sin(d), Math.cos(d)); const a = u.da = (u.da == null ? u.ang : u.da) + d * 0.25; // eased aim
  if (t === 'inf') { ring(x, y + 1, 8.5, f.c); if (u.cov) put(spr('cov', 26, 14, c => { shade(c, 1, 3); bag(c, -4.5, 0, 10, 5.5, 0.05, '#a8976c'); bag(c, 4.5, 0.5, 10, 5.5, -0.06, '#bfae80'); }), x, y + 7.5); trooper(u, x, y, f, 'r', a, mv, u.mf); }
  else if (t === 'veh' || t === 'boss' || t === 'tank') { tank(u, f, t === 'boss', a, mv); if (t !== 'boss') hb(u); }
  else if (t === 'heli' || t === 'ah') {
    const yy = flyY(u); put(heliSpr(f), x, yy, a + HP, 1, u.fl); rotor(x, yy, u.ph * 22, 22);
    if (u.mf) for (const s of [-10, 10]) { const [mx, my] = rot(s, -6, a + HP); mflash(x + mx, yy + my, a, 3.4); }
    if (t === 'heli') hb(u);
  } else if (t === 'bunk') { put(spr('bunk:' + f.k, 72, 54, c => bunkArt(c, f)), x, y - 1, 0, 1, u.fl); if (u.mf) mflash(x + rr(-10, 10), y + 13, HP, 3.6); hb(u, 40); }
  else if (t === 'rifle') { ring(x, y + 1, 17, f.c); [[-9, 4], [0, -4], [9, 4]].forEach(([dx, dy], i) => trooper(u, x + dx, y + dy, f, 'r', a, mv, u.mf && R() < 0.6, i)); hb(u); }
  else if (t === 'mg') { put(spr('nest', 52, 44, c => nestArt(c, 17, 9)), x, y + 2); trooper(u, x, y + 5, f, 'mg', a, 0, u.mf); hb(u); }
  else if (t === 'jav') { ring(x, y + 1, 14, f.c); trooper(u, x - 6, y + 2, f, 'r', a, mv, 0); trooper(u, x + 6, y, f, 'at', a, mv, u.mf, 1); hb(u); }
  else if (t === 'uav') put(uavSpr(f), x, y, uavA(u), 1, u.fl);
  if (u.pin && t !== 'tank') { cx.font = '700 8px Inter,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = 'rgba(120,20,10,.85)'; rrect(cx, x - 19, y + 16, 38, 11, 3); cx.fill(); cx.fillStyle = '#ffd9d0'; cx.fillText('PINNED', x, y + 22); }
}
function drawWreck(w) {
  const f = fac(w.side), E = w.side === 'E', k = w.t === 'boss' ? 1.55 : 1, al = Math.min(1, w.l / 1.5), burn = w.l > 2;
  cx.globalAlpha = al;
  if (w.t === 'bunk') put(tint(spr('bunk:' + f.k, 72, 54, c => bunkArt(c, f)), 'wk:bunk', 'rgba(20,17,13,.8)'), w.x, w.y - 1);
  else if (w.t === 'heli' || w.t === 'ah') put(tint(heliSpr(f), 'wk:heli' + f.k, 'rgba(18,15,12,.88)'), w.x, w.y, w.a + HP + 0.7, 0.95);
  else if (w.t === 'uav') put(tint(uavSpr(f), 'wk:uav' + f.k, 'rgba(18,15,12,.88)'), w.x, w.y, 0.8);
  else if (w.t === 'mg') put(tint(spr('nest', 52, 44, c => nestArt(c, 17, 9)), 'wk:nest', 'rgba(24,20,14,.7)'), w.x, w.y + 2);
  else {
    const boss = w.t === 'boss';
    put(tint(spr(`hull:${f.k}${E}${boss}`, 54, 60, c => hullArt(c, f, boss, E)), `wk:h${f.k}${E}${boss}`, 'rgba(18,15,12,.86)'), w.x, w.y, 0, k);
    put(tint(spr(`tur:${f.k}${boss}`, 30, 70, c => turretArt(c, f, boss)), `wk:t${f.k}${boss}`, 'rgba(18,15,12,.86)'), w.x + 3 * k, w.y - 2 * k, w.a + HP + 0.5, k);
  }
  if (burn) { const s = (15 + Math.sin(M.time * 23 + w.x) * 3 + Math.sin(M.time * 37) * 2) * k * Math.min(1, (w.l - 2) / 2 + 0.3); cx.globalAlpha = 0.9; cx.drawImage(FIRE(), w.x - s, w.y - s * 1.15, s * 2, s * 2); }
  cx.globalAlpha = 1;
}
function proj(p) {
  if (p.t < 0) return;
  const lift = { jav: 130, ujav: 80, gl: 40, rkt: 60 }[p.k] || 0, at = s => [p.x0 + (p.x - p.x0) * s, p.y0 + (p.y - p.y0) * s - Math.sin(Math.PI * s) * lift];
  const s = Math.min(1, p.t / p.T), [x, y] = at(s), [qx, qy] = at(Math.max(0, s - 0.04)), a = Math.atan2(y - qy, x - qx), up = Math.sin(Math.PI * s);
  if (lift) { cx.fillStyle = 'rgba(0,0,0,.25)'; oval(cx, p.x0 + (p.x - p.x0) * s + 4, p.y0 + (p.y - p.y0) * s + 5, 4, 2.4); cx.fill(); }
  if (p.k === 'gl') { const r = 3 + up * 2.6; cx.fillStyle = '#20281a'; disc(cx, x, y, r); cx.fill(); cx.fillStyle = '#6a7a4c'; disc(cx, x - r * 0.3, y - r * 0.3, r * 0.45); cx.fill(); return; }
  if (p.k === 'bomb' || p.k === 'mortar') {
    const r = p.k === 'bomb' ? 6 - s * 3 : 3.2;
    if (p.k === 'mortar') { cx.strokeStyle = 'rgba(255,255,255,.3)'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x, y - 46); cx.lineTo(x, y); cx.stroke(); }
    cx.fillStyle = '#23261d'; oval(cx, x, y, r * 0.62, r * 1.3); cx.fill(); cx.fillStyle = '#7a8068'; oval(cx, x - r * 0.15, y - r * 0.3, r * 0.22, r * 0.6); cx.fill(); return;
  }
  const k = 1 + up * 0.5; // missiles and rockets
  cx.save(); cx.translate(x, y); cx.rotate(a); cx.drawImage(FIRE(), -15 * k, -5 * k, 12 * k, 10 * k);
  cx.fillStyle = '#d9d6c4'; rrect(cx, -5 * k, -1.4 * k, 9 * k, 2.8 * k, 1.2); cx.fill(); cx.fillStyle = '#3a3d30'; poly(cx, [4 * k, -1.4 * k, 7.5 * k, 0, 4 * k, 1.4 * k]); cx.fill(); cx.fillRect(-5 * k, -2.6 * k, 2 * k, 5.2 * k); cx.restore();
  fxp('s', x - Math.cos(a) * 6, y - Math.sin(a) * 6, rr(-8, 8), rr(-8, 8), 0.5, 3.4, '#ddd');
}
export const TXT = (t, x, y, f, c) => { cx.font = f; cx.lineJoin = 'round'; cx.lineWidth = 4; cx.strokeStyle = 'rgba(10,12,8,.85)'; cx.strokeText(t, x, y); cx.fillStyle = c; cx.fillText(t, x, y); };
function particles() {
  const sm = glow('#2e2c28', 0.3), fire = FIRE();
  for (const p of M.fx) { // smoke and dust under the fire
    if (p.k !== 's' && p.k !== 'd') continue; const a = p.l / p.l0, r = p.r * (1.9 - a);
    cx.globalAlpha = Math.min(1, a * 1.5) * (p.k === 'd' ? 0.6 : 0.8); cx.drawImage(p.c ? glow(p.c, 0.2) : sm, p.x - r, p.y - r, r * 2, r * 2);
  }
  for (const p of M.fx) {
    const a = p.l / p.l0;
    if (p.k === 'f') { const r = p.r * (1.15 - a * 0.6); cx.globalAlpha = Math.min(1, a * 1.8); cx.drawImage(fire, p.x - r, p.y - r, r * 2, r * 2); }
    else if (p.k === 'r') { cx.globalAlpha = a * 0.55; cx.strokeStyle = '#fff0cc'; cx.lineWidth = 1 + a * 3; disc(cx, p.x, p.y, p.r * (1 - a * 0.85)); cx.stroke(); }
    else if (!p.k) {
      cx.globalAlpha = Math.min(1, p.l * 3);
      if (p.g) { cx.strokeStyle = p.c; cx.lineWidth = p.r; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); cx.stroke(); }
      else { cx.fillStyle = p.c; cx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); }
    }
  }
  cx.globalAlpha = 1;
}
function reticle() {
  const sp = M.w !== 'mg', him = M.sel === 'him', r = him ? 70 : sp ? (M.w === 'air' ? 58 : M.w === 'gl' ? 50 : 22) : 12, x = M.ax, y = M.ay, col = sp || him ? '#f0c419' : '#ffffff';
  cx.lineCap = 'butt';
  for (const [c, lw] of [['rgba(0,0,0,.45)', 4], [col, 2]]) {
    cx.strokeStyle = c; cx.lineWidth = lw;
    if (sp || him) { cx.setLineDash([r * 0.5, r * 0.28]); cx.lineDashOffset = -M.time * 30; }
    disc(cx, x, y, r); cx.stroke(); cx.setLineDash([]);
    cx.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { cx.moveTo(x + dx * (r - 4), y + dy * (r - 4)); cx.lineTo(x + dx * (r + 6), y + dy * (r + 6)); } cx.stroke();
  }
  cx.fillStyle = col; disc(cx, x, y, 1.6); cx.fill();
  if (sp || him) { cx.globalAlpha = 0.1; disc(cx, x, y, r); cx.fill(); cx.globalAlpha = 1; }
  if (sp && M.w === 'air') { cx.strokeStyle = 'rgba(240,196,25,.8)'; cx.lineWidth = 2; cx.setLineDash([10, 8]); cx.lineDashOffset = -M.time * 60; cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.stroke(); cx.setLineDash([]); }
}
// world layer: mode draws its own underlay (zones, slots) via M.under()
export function drawWorld() {
  cx.save(); cx.translate((R() - 0.5) * M.sh, (R() - 0.5) * M.sh - M.cam);
  cx.drawImage(bg, 0, M.cam * BD, W * BD, H * BD, 0, M.cam, W, H);
  M.under();
  for (const w of M.wk) drawWreck(w);
  for (const m of M.tel) { // mortar warning: pulsing zone, closing ring, cross
    const a = 0.5 + 0.5 * Math.sin(m.t * 18), k = m.t / m.T;
    cx.fillStyle = `rgba(255,50,30,${0.1 + a * 0.12})`; disc(cx, m.x, m.y, m.r); cx.fill();
    cx.strokeStyle = `rgba(255,70,45,${0.6 + a * 0.4})`; cx.lineWidth = 2; cx.setLineDash([12, 7]); cx.lineDashOffset = M.time * 40; cx.stroke(); cx.setLineDash([]);
    cx.lineWidth = 1.5; disc(cx, m.x, m.y, m.r * k); cx.stroke();
    cx.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { cx.moveTo(m.x + dx * 5, m.y + dy * 5); cx.lineTo(m.x + dx * 12, m.y + dy * 12); } cx.stroke();
  }
  for (const u of M.u) if (!UT[u.t].fly) drawUnit(u);
  // player MG nest
  const an = Math.atan2(M.ay - M.gy, M.ax - M.gx), rc = (M.rc || 0) * 3, pf = BP().me;
  put(spr('pnest', 80, 68, c => nestArt(c, 26, 12)), M.gx, M.gy + 4);
  put(spr('pgun:' + pf.k, 40, 100, c => pgunArt(c, pf)), M.gx - Math.cos(an) * rc, M.gy + 4 - Math.sin(an) * rc, an + HP);
  if (M.rc > 0.5) mflash(M.gx + Math.cos(an) * 44, M.gy + 4 + Math.sin(an) * 44, an, 5);
  for (const u of M.u) if (UT[u.t].fly) flyShadow(u);
  for (const p of M.pr) proj(p);
  particles();
  for (const u of M.u) if (UT[u.t].fly) drawUnit(u);
  cx.lineCap = 'round';
  for (const t of M.tr) { // tracers: a short bright streak racing along the line of fire, with a soft glow
    const f = 1 - t.l / (t.l0 || t.l), a = Math.min(1, f * 0.8), b = Math.min(1, a + 0.45), dx = t.x2 - t.x1, dy = t.y2 - t.y1;
    cx.beginPath(); cx.moveTo(t.x1 + dx * a, t.y1 + dy * a); cx.lineTo(t.x1 + dx * b, t.y1 + dy * b);
    cx.globalAlpha = 0.3; cx.strokeStyle = t.c; cx.lineWidth = t.w * 3.2; cx.stroke(); cx.globalAlpha = 1; cx.lineWidth = t.w * 0.9; cx.stroke();
    cx.strokeStyle = '#fff'; cx.lineWidth = t.w * 0.35; cx.stroke();
  }
  cx.lineCap = 'butt';
  for (const f of M.fl) { const g = FIRE(), s = 13 + Math.sin(M.time * 30 + f.x) * 2; cx.globalAlpha = Math.min(1, f.l); cx.drawImage(g, f.x - s, f.y - s, s * 2, s * 2); cx.fillStyle = '#fff'; disc(cx, f.x, f.y, 2.2); cx.fill(); cx.globalAlpha = 1; }
  if (M.jet) { // strike jet, flying left to right
    const { x, y } = M.jet, jet = (ox, oy, col, k) => { cx.fillStyle = col; cx.save(); cx.translate(x + ox, y + oy); cx.scale(k, k);
      poly(cx, [44, 0, 30, -4, 6, -6, -14, -30, -24, -30, -14, -6, -30, -5, -38, -15, -43, -15, -38, 0, -43, 15, -38, 15, -30, 5, -14, 6, -24, 30, -14, 30, 6, 6, 30, 4]); cx.fill(); cx.restore(); };
    jet(22, 6, 'rgba(0,0,0,.28)', 0.9); cx.drawImage(FIRE(), x - 62, y - 48, 26, 16); jet(0, -40, '#8f989c', 1);
    cx.fillStyle = '#b7c0c4'; poly(cx, [x + 44, y - 40, x + 30, y - 43, x - 30, y - 42, x - 30, y - 40]); cx.fill();
    cx.fillStyle = '#2f4a60'; oval(cx, x + 20, y - 40, 8, 2.6); cx.fill(); cx.fillStyle = teamCol('A'); cx.fillRect(x - 12, y - 62, 5, 5); cx.fillRect(x - 12, y - 23, 5, 5);
  }
  for (const h of M.hm) { // hit markers
    const s = 7 + (0.22 - h.l) * 20;
    for (const [c, lw] of [['rgba(0,0,0,.5)', 4.5], [h.k ? '#ff4a3a' : '#fff', 2.5]]) { cx.strokeStyle = c; cx.lineWidth = lw; cx.beginPath(); for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { cx.moveTo(h.x + dx * s * 0.45, h.y + dy * s * 0.45); cx.lineTo(h.x + dx * s, h.y + dy * s); } cx.stroke(); }
  }
  if (!M.end) reticle();
  cx.restore();
}
// screen layer: modifier overlays, damage vignette, boss bar, banners, callouts
let vg = null;
function vignette() {
  if (!vg || vg.W !== W || vg.H !== H) { vg = document.createElement('canvas'); vg.width = Math.ceil(W / 4); vg.height = Math.ceil(H / 4); vg.W = W; vg.H = H; const c = vg.getContext('2d'); c.scale(0.25, 0.25); const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.72); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.42)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  cx.drawImage(vg, 0, 0, W, H);
}
export function drawOverlay() {
  const k = M.mod.k, L = M.line;
  if (k === 'storm') {
    const sn = M.bio === 'snow', ds = M.bio === 'desert', g = cx.createLinearGradient(0, 0, 0, L);
    const col = sn ? '225,232,240' : ds ? '190,150,90' : '52,64,78'; g.addColorStop(0, `rgba(${col},.85)`); g.addColorStop(0.5, `rgba(${col},.4)`); g.addColorStop(1, `rgba(${col},${sn || ds ? 0.08 : 0.2})`);
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    if (sn) { cx.fillStyle = '#fff'; for (const p of M.wx) { cx.globalAlpha = 0.35 + p.s * 0.22; disc(cx, p.x, p.y, p.s); cx.fill(); } cx.globalAlpha = 1; }
    else { // slanted rain or driving sand
      cx.strokeStyle = ds ? 'rgba(236,208,150,.55)' : 'rgba(196,216,236,.5)'; cx.lineWidth = ds ? 1.6 : 1.1; cx.beginPath();
      for (const p of M.wx) { cx.moveTo(p.x, p.y); if (ds) cx.lineTo(p.x - 12 * p.s, p.y - 3 * p.s); else cx.lineTo(p.x - 3 * p.s, p.y - 13 * p.s); } cx.stroke();
    }
    if (M.lf > 0 && M.lb) { // lightning: bolt, then a flickering flash
      const a = M.lf / 0.5;
      if (a > 0.6) { cx.lineJoin = 'round'; for (const [c, lw] of [['rgba(170,200,255,.5)', 6], ['#fff', 2]]) { cx.strokeStyle = c; cx.lineWidth = lw; cx.beginPath(); for (let i = 0; i < M.lb.length; i += 2) cx.lineTo(M.lb[i], M.lb[i + 1]); cx.stroke(); } }
      cx.fillStyle = `rgba(215,230,255,${a * (0.22 + 0.2 * Math.sin(M.time * 70))})`; cx.fillRect(0, 0, W, H);
    }
  } else if (k === 'fog') {
    const g = cx.createLinearGradient(0, 0, 0, L * 0.6); g.addColorStop(0, 'rgba(160,170,165,.9)'); g.addColorStop(0.7, 'rgba(160,170,165,.45)'); g.addColorStop(1, 'rgba(160,170,165,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, L * 0.6);
    const s = glow('#c4cdc8', 0); // drifting banks
    for (let i = 0; i < 9; i++) { const r = 110 + (i % 3) * 40, x = ((i * 137 + M.time * (9 + i % 4 * 4)) % (W + r * 2)) - r, y = L * (0.06 + (i * 0.37 % 1) * 0.62); cx.globalAlpha = 0.34 - (y / L) * 0.25; cx.drawImage(s, x - r, y - r * 0.5, r * 2, r); }
    cx.globalAlpha = 1;
  } else if (k === 'night') {
    lx.globalCompositeOperation = 'source-over'; lx.clearRect(0, 0, W, H); lx.fillStyle = 'rgba(5,9,22,.87)'; lx.fillRect(0, 0, W, H); lx.globalCompositeOperation = 'destination-out';
    const light = (x, y, r, a = 1) => { y -= M.cam; if (y < -r || y > H + r) return; const g = lx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.5, `rgba(0,0,0,${a * 0.6})`); g.addColorStop(1, 'rgba(0,0,0,0)'); lx.fillStyle = g; lx.beginPath(); lx.arc(x, y, r, 0, 7); lx.fill(); };
    light(M.gx, M.gy, 140); for (const f of M.fl) light(f.x, f.y, 180 * Math.min(1, f.l / 1.5)); for (const l of M.lt) light(l.x, l.y, l.r, l.l * 2);
    for (const u of M.u) { if (u.side === 'A') light(u.x, u.y, 58, 0.7); if (u.mf) light(u.x, u.y, 62, 0.75); }
    for (const w of M.wk) if (w.l > 2) light(w.x, w.y, 70, 0.6);
    light(M.ax, M.ay, 62, 0.5); if (M.rc > 0.3) light(M.gx, M.gy - 30, 90, 0.5);
    cx.drawImage(lc, 0, 0, W, H);
  }
  vignette();
  if (M.hurt) { const g = cx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(200,30,20,0)'); g.addColorStop(1, `rgba(200,30,20,${Math.min(0.6, M.hurt)})`); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const boss = M.u.find(u => u.t === 'boss');
  if (boss) { // boss health bar
    const y = 84, w = W - 40, f = Math.max(0, boss.hp) / boss.mh;
    cx.fillStyle = 'rgba(10,12,8,.86)'; rrect(cx, 16, y - 6, w + 8, 26, 4); cx.fill(); cx.strokeStyle = 'rgba(255,90,64,.7)'; cx.lineWidth = 1; cx.stroke();
    cx.fillStyle = lgrad(cx, 0, y - 2, 0, y + 16, '#ff7a5c', '#d8301c', '#8f1a10'); rrect(cx, 20, y - 2, Math.max(2, w * f), 18, 2); cx.fill();
    cx.fillStyle = 'rgba(10,12,8,.5)'; for (let i = 1; i < 10; i++) cx.fillRect(20 + w * i / 10, y - 2, 1.5, 18);
    TXT('HEAVY TANK', W / 2, y + 8, '700 13px Oswald, Impact, sans-serif', '#fff');
  }
  const b = M.bq[0];
  if (b) { // announcement banner
    const a = Math.min(1, b.l * 2, (b.d - b.l) * 4), y = H * 0.34, sl = (1 - a) * 26; cx.globalAlpha = a;
    cx.fillStyle = lgrad(cx, 0, y - 46, 0, y + 46, 'rgba(22,28,16,.9)', 'rgba(8,10,6,.86)'); cx.fillRect(0, y - 46, W, 92);
    cx.fillStyle = '#f0c419'; cx.fillRect(0, y - 46, W, 3); cx.fillRect(0, y + 43, W, 3);
    cx.save(); cx.beginPath(); cx.rect(0, y - 43, W, 86); cx.clip(); cx.fillStyle = 'rgba(240,196,25,.5)';
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) { const x = sx < 0 ? 4 + i * 11 - sl : W - 4 - i * 11 + sl; cx.globalAlpha = a * (0.8 - i * 0.18); poly(cx, [x, y - 43, x + sx * 6, y - 43, x - sx * 14, y + 43, x - sx * 20, y + 43]); cx.fill(); }
    cx.restore(); cx.globalAlpha = a;
    const fs = b.t.length > 16 ? 32 : 42; cx.font = `700 ${fs}px Oswald, Impact, sans-serif`;
    cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillText(b.t, W / 2 - sl, y - 6); cx.fillStyle = lgrad(cx, 0, y - 8 - fs / 2, 0, y - 8 + fs / 2, '#ffe680', '#f0c419', '#d99e0b'); cx.fillText(b.t, W / 2 - sl, y - 8);
    cx.fillStyle = '#eceee4'; cx.font = '600 14px Inter, system-ui, sans-serif'; cx.fillText(b.s, W / 2 + sl, y + 26); cx.globalAlpha = 1;
  }
  if (M.call) { // short callout on a plate
    const a = Math.min(1, M.call.l * 2), y = H * 0.5; cx.globalAlpha = a; cx.font = '700 18px Oswald, Impact, sans-serif'; const w = cx.measureText(M.call.t).width + 34;
    cx.fillStyle = 'rgba(10,12,8,.8)'; poly(cx, [W / 2 - w / 2 + 8, y - 16, W / 2 + w / 2, y - 16, W / 2 + w / 2 - 8, y + 16, W / 2 - w / 2, y + 16]); cx.fill(); cx.strokeStyle = M.call.c; cx.lineWidth = 1.5; cx.stroke();
    cx.fillStyle = M.call.c; cx.fillText(M.call.t, W / 2, y + 1); cx.globalAlpha = 1;
  }
  if (M.co) { // kill-streak callout: pops in, gold on a dark slash
    const s = 1 + Math.max(0, M.co.l - 1.4) * 2.5, a = Math.min(1, M.co.l * 2), y = H * 0.22, fs = Math.round(34 * s); cx.globalAlpha = a;
    cx.font = `700 ${fs}px Oswald, Impact, sans-serif`; const w = cx.measureText(M.co.t).width + 60;
    cx.fillStyle = lgrad(cx, W / 2 - w / 2, 0, W / 2 + w / 2, 0, 'rgba(10,12,8,0)', 'rgba(10,12,8,.75)', 'rgba(10,12,8,.75)', 'rgba(10,12,8,0)'); cx.fillRect(W / 2 - w / 2, y - fs * 0.62, w, fs * 1.24);
    cx.fillStyle = lgrad(cx, W / 2 - w / 2, 0, W / 2 + w / 2, 0, 'rgba(240,196,25,0)', '#f0c419', 'rgba(240,196,25,0)'); cx.fillRect(W / 2 - w / 2, y - fs * 0.62, w, 2); cx.fillRect(W / 2 - w / 2, y + fs * 0.62 - 2, w, 2);
    cx.lineJoin = 'round'; cx.lineWidth = 5; cx.strokeStyle = 'rgba(10,12,8,.9)'; cx.strokeText(M.co.t, W / 2, y + 1);
    cx.fillStyle = lgrad(cx, 0, y - fs / 2, 0, y + fs / 2, '#fff1a6', '#f0c419', '#d8930a'); cx.fillText(M.co.t, W / 2, y + 1); cx.globalAlpha = 1;
  }
}

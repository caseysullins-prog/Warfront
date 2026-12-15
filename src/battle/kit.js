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
  temperate: { g: '#4b5435', p: ['rgba(90,100,62,.5)', 'rgba(58,66,40,.5)'], road: '#5d5a4c', veg: 'tree', tr: ['#2f3b22', '#3e4c2c'], dirt: '#3a3324' },
  snow: { g: '#b8c0c4', p: ['rgba(235,240,245,.6)', 'rgba(150,160,168,.45)'], road: '#8a8c86', veg: 'pine', tr: ['#24372c', '#36503f'], dirt: '#7f857f', alt: 'drift' },
  desert: { g: '#a98d5a', p: ['rgba(200,172,115,.5)', 'rgba(140,112,68,.45)'], road: '#7c6a4a', veg: 'cactus', tr: ['#4f6b33', '#6b8a44'], dirt: '#7a6440', alt: 'rock' },
  urban: { g: '#55544c', p: ['rgba(108,104,92,.5)', 'rgba(66,64,57,.5)'], road: '#3c3b35', veg: 'tree', tr: ['#2c3522', '#3a4630'], dirt: '#3a372f', alt: 'ruin' },
  jungle: { g: '#2e4724', p: ['rgba(64,104,48,.5)', 'rgba(28,50,22,.55)'], road: '#5a4a33', veg: 'tree', tr: ['#1b3818', '#2c5a24'], dirt: '#3b3122', dense: 1 },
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
  boom(u.x, u.y, big ? 26 : 8, null, big ? 160 : 60); scorch(u.x, u.y, big ? 18 : 7);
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
export function boom(x, y, n, c, sp) {
  n = Math.min(n, 220 - M.fx.length); // particle cap for older phones
  for (let i = 0; i < n; i++) { const a = R() * 6.28, v = R() * sp; M.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.35 + R() * 0.45, c: c || (R() < 0.5 ? '#ffcf5a' : '#ff7b39'), r: 2 + R() * 3 }); }
}
function scorch(x, y, r) { const g = bx.createRadialGradient(x, y, 0, x, y, r * 1.6); g.addColorStop(0, 'rgba(20,16,10,.5)'); g.addColorStop(1, 'rgba(20,16,10,0)'); bx.fillStyle = g; bx.beginPath(); bx.ellipse(x, y, r * 1.6, r * 1.1, 0, 0, 7); bx.fill(); }
export const tracer = (x1, y1, x2, y2, c, w, l = 0.06) => { if (M.tr.length < 90) M.tr.push({ x1, y1, x2, y2, l, c, w }); };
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
  for (const p of M.fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.l -= dt; } M.fx = M.fx.filter(p => p.l > 0);
  for (const t of M.tr) t.l -= dt; M.tr = M.tr.filter(t => t.l > 0);
  for (const h of M.hm) h.l -= dt; M.hm = M.hm.filter(h => h.l > 0);
  for (const l of M.lt) l.l -= dt; M.lt = M.lt.filter(l => l.l > 0);
  if (M.co && (M.co.l -= dt) <= 0) M.co = null;
  if (M.call && (M.call.l -= dt) <= 0) M.call = null;
  if (M.bq.length && (M.bq[0].l -= dt) <= 0) M.bq.shift();
  M.sh *= 0.88; M.hurt = Math.max(0, M.hurt - dt); M.rc = Math.max(0, (M.rc || 0) - dt * 12);
  M.cam += (M.camT - M.cam) * Math.min(1, dt * 2.2);
  const k = M.mod.k;
  if (k === 'night') { if ((M.flt -= dt) <= 0) { M.flt = rr(2.5, 4); M.fl.push({ x: rr(30, W - 30), y: M.cam + rr(0.1, 0.55) * M.line, l: 6 }); } for (const f of M.fl) { f.l -= dt; f.y += 8 * dt; } M.fl = M.fl.filter(f => f.l > 0); }
  if (k === 'storm') { while (M.wx.length < 55) M.wx.push({ x: R() * W, y: R() * H, v: rr(120, 260), s: rr(1, 2.6) }); for (const p of M.wx) { p.x += p.v * dt; p.y += p.v * 0.25 * dt; if (p.x > W) { p.x = -5; p.y = R() * H; } } }
}
// Telegraphed mortar shell: red circle for 2 s, then impact.
export const mortar = (x, y) => { M.tel.push({ x, y, r: 44, t: 2, T: 2 }); };

// ---- art ----
export function paintGround(B) {
  const c = bx, h = M.wh; c.fillStyle = B.g; c.fillRect(0, 0, W, h);
  for (let i = 0; i < h / 10; i++) { c.fillStyle = B.p[i & 1]; c.beginPath(); c.ellipse(R() * W, R() * h, rr(10, 50), rr(6, 26), R() * 3, 0, 7); c.fill(); }
}
export function road(x0, y0, x1, y1, w, B) {
  const c = bx, my = (y0 + y1) / 2, p = () => { c.beginPath(); c.moveTo(x0, y0); c.bezierCurveTo(x0 + 50, my, x1 - 50, my, x1, y1); c.stroke(); };
  c.lineCap = 'butt'; c.strokeStyle = B.road; c.lineWidth = w; p(); c.strokeStyle = 'rgba(200,190,150,.4)'; c.lineWidth = 2; c.setLineDash([14, 12]); p(); c.setLineDash([]);
}
export function prop(k, x, y, B) {
  const c = bx;
  if (k === 'ruin') {
    const w = rr(40, 66), h = rr(32, 54); x -= w / 2; y -= h / 2;
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x + 6, y + 6, w, h);
    c.fillStyle = '#6e6a5e'; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y);
    for (let s = 1; s <= 5; s++) c.lineTo(x + w * s / 5, y + (s % 2 ? rr(4, h * 0.5) : rr(0, 6)));
    c.lineTo(x + w, y + h); c.closePath(); c.fill();
    c.fillStyle = '#48443b'; c.fillRect(x + 5, y + h * 0.5, w - 10, h * 0.5 - 5);
    c.fillStyle = '#2c2a24'; for (let j = 0; j < 3; j++) c.fillRect(x + 8 + j * (w - 16) / 3, y + h * 0.58, 7, 8);
    c.fillStyle = '#7d786a'; for (let j = 0; j < 12; j++) { c.beginPath(); c.arc(x + rr(-10, w + 10), y + h + rr(-4, 10), rr(1.5, 4), 0, 7); c.fill(); }
  } else if (k === 'tree') {
    for (let j = 0; j < (B.dense ? 8 : 5); j++) { const tx = x + rr(-22, 22), ty = y + rr(-14, 14), r = rr(8, B.dense ? 19 : 15);
      c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.arc(tx + 5, ty + 5, r, 0, 7); c.fill();
      c.fillStyle = B.tr[0]; c.beginPath(); c.arc(tx, ty, r, 0, 7); c.fill(); c.fillStyle = B.tr[1]; c.beginPath(); c.arc(tx - r * 0.3, ty - r * 0.3, r * 0.55, 0, 7); c.fill(); }
  } else if (k === 'pine') {
    for (let j = 0; j < 4; j++) { const tx = x + rr(-20, 20), ty = y + rr(-12, 12), r = rr(9, 14);
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.arc(tx + 5, ty + 5, r, 0, 7); c.fill();
      for (let s = 0; s < 3; s++) { c.fillStyle = s ? B.tr[1] : B.tr[0]; c.beginPath(); for (let a = 0; a < 8; a++) { const rad = (a & 1 ? 0.5 : 1) * r * (1 - s * 0.3), an = a * Math.PI / 4; c.lineTo(tx + Math.cos(an) * rad, ty + Math.sin(an) * rad); } c.fill(); }
      c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(tx - 2, ty - 2, r * 0.3, 0, 7); c.fill(); }
  } else if (k === 'cactus') {
    for (let j = 0; j < 3; j++) { const tx = x + rr(-24, 24), ty = y + rr(-14, 14);
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(tx + 5, ty + 6, 9, 5, 0, 0, 7); c.fill();
      c.fillStyle = B.tr[0]; c.beginPath(); c.arc(tx, ty, 6, 0, 7); c.fill(); c.fillStyle = B.tr[1]; c.beginPath(); c.arc(tx - 1.5, ty - 1.5, 3, 0, 7); c.fill();
      c.strokeStyle = B.tr[0]; c.lineWidth = 3.5; c.beginPath(); c.moveTo(tx - 9, ty - 4); c.lineTo(tx - 9, ty + 3); c.moveTo(tx + 9, ty + 4); c.lineTo(tx + 9, ty - 3); c.stroke(); }
  } else if (k === 'rock' || k === 'drift') {
    for (let j = 0; j < 3; j++) { const tx = x + rr(-20, 20), ty = y + rr(-10, 10), r = rr(7, 16);
      c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(tx + 4, ty + 4, r, r * 0.6, 0, 0, 7); c.fill();
      c.fillStyle = k === 'rock' ? '#6d6250' : '#eef2f5'; c.beginPath(); c.ellipse(tx, ty, r, r * 0.6, 0, 0, 7); c.fill(); }
  }
}
export function sandbags(y) { for (let r = 0; r < 2; r++) for (let x = -13 * r; x < W; x += 26) { bx.fillStyle = r ? '#a8976c' : '#bcab7e'; bx.beginPath(); bx.roundRect(x + 1, y - 6 + r * 11, 24, 11, 4); bx.fill(); bx.strokeStyle = 'rgba(60,50,30,.5)'; bx.lineWidth = 1; bx.stroke(); } }
export function craters(n, y0, y1) { for (let i = 0; i < n; i++) { const x = R() * W, y = rr(y0, y1), r = rr(6, 16); bx.fillStyle = 'rgba(40,36,26,.7)'; bx.beginPath(); bx.ellipse(x, y, r, r * 0.65, 0, 0, 7); bx.fill(); bx.strokeStyle = 'rgba(160,150,110,.3)'; bx.lineWidth = 2; bx.stroke(); } }

const rotor = (x, y, a, r, c) => { cx.strokeStyle = c; cx.lineWidth = 2; cx.beginPath(); for (const o of [0, Math.PI / 2]) { cx.moveTo(x + Math.cos(a + o) * r, y + Math.sin(a + o) * r); cx.lineTo(x - Math.cos(a + o) * r, y - Math.sin(a + o) * r); } cx.stroke(); };
const flash = (x, y, r) => { cx.fillStyle = '#fff2a8'; cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fill(); };
function hb(u, w = 24) { if (u.hp < u.mh) { cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillRect(u.x - w / 2, u.y - UT[u.t].s - 10, w, 4); cx.fillStyle = u.side === 'A' ? '#7ddc8a' : '#ff6a4a'; cx.fillRect(u.x - w / 2, u.y - UT[u.t].s - 10, w * Math.max(0, u.hp) / u.mh, 4); } }
// USA blue, Iron Pact red: when you play the Iron Pact your troops wear red and the enemy blue.
const BPAL = { liberty: { ph: '#2f5f99', eb: '#8c3a2c', eh: '#3a2c22', ev: '#7a4634', et: '#93573f', bv: '#4e2a22', bt: '#6b382c', gun: '#4a90e2' },
  pact: { ph: '#8c2f25', eb: '#2f4f7a', eh: '#1e2c3d', ev: '#3c5675', et: '#4d6a8c', bv: '#26384f', bt: '#34506e', gun: '#e0513b' } };
const BP = () => BPAL[MODE.id] || BPAL.liberty;
function soldier(x, y, body, head, ang, mf) {
  cx.save(); cx.translate(x, y); cx.fillStyle = body; cx.fillRect(-4, -3, 8, 10); cx.fillStyle = head; cx.beginPath(); cx.arc(0, -3, 4.5, 0, 7); cx.fill();
  cx.rotate(ang + Math.PI / 2); cx.strokeStyle = '#151a12'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(3, -2); cx.lineTo(3, -14); cx.stroke(); if (mf) flash(3, -16, 3); cx.restore();
}
function tankSprite(u, sc, hull, tur, trk, ang) {
  const { x, y } = u; cx.save(); cx.translate(x, y); cx.scale(sc, sc); if (u.side === 'E') cx.rotate(Math.PI);
  cx.fillStyle = 'rgba(0,0,0,.3)'; cx.fillRect(-12, -12, 30, 36);
  cx.fillStyle = trk; cx.fillRect(-16, -16, 7, 32); cx.fillRect(9, -16, 7, 32); cx.fillStyle = u.fl ? '#fff' : hull; cx.fillRect(-11, -15, 22, 30);
  cx.rotate(ang + Math.PI / 2 - (u.side === 'E' ? Math.PI : 0)); cx.fillStyle = tur; cx.beginPath(); cx.roundRect(-8, -8, 16, 15, 3); cx.fill();
  cx.strokeStyle = trk; cx.lineWidth = 3.5; cx.beginPath(); cx.moveTo(0, -4); cx.lineTo(0, -26); cx.stroke(); if (u.mf) flash(0, -28, 7); cx.restore();
}
export function drawUnit(u) {
  const { x, y } = u, E = u.side === 'E';
  if (E && M.mod.k === 'fog' && y - M.cam < M.line * 0.42 && !u.fl) return; // fog: unseen until close
  const t = u.t;
  if (t === 'inf') { soldier(x, y, u.fl ? '#fff' : BP().eb, BP().eh, u.ang, u.mf); if (u.cov) { cx.fillStyle = 'rgba(90,80,60,.9)'; cx.fillRect(x - 8, y + 4, 16, 5); } }
  else if (t === 'veh' || t === 'boss') { tankSprite(u, t === 'boss' ? 1.55 : 1, t === 'boss' ? BP().bv : BP().ev, t === 'boss' ? BP().bt : BP().et, '#2a201b', u.ang); if (t === 'veh') hb(u); }
  else if (t === 'heli') {
    cx.fillStyle = 'rgba(0,0,0,.25)'; cx.beginPath(); cx.ellipse(x + 16, y + 30, 10, 5, 0, 0, 7); cx.fill();
    cx.strokeStyle = '#3a2c26'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(x, y - 6); cx.lineTo(x, y - 26); cx.stroke();
    cx.fillStyle = u.fl ? '#fff' : '#6b3b30'; cx.beginPath(); cx.ellipse(x, y, 8, 13, 0, 0, 7); cx.fill(); cx.fillStyle = '#bfe0ff'; cx.beginPath(); cx.arc(x, y + 6, 4, 0, 7); cx.fill();
    rotor(x, y, u.ph * 25, 21, 'rgba(30,20,20,.75)'); if (u.mf) { flash(x - 9, y + 8, 5); flash(x + 9, y + 8, 5); } hb(u);
  } else if (t === 'bunk') {
    cx.fillStyle = 'rgba(0,0,0,.35)'; cx.beginPath(); cx.roundRect(x - 22, y - 12, 50, 34, 8); cx.fill();
    cx.fillStyle = u.fl ? '#fff' : '#7d7a70'; cx.beginPath(); cx.roundRect(x - 26, y - 18, 52, 34, 9); cx.fill(); cx.fillStyle = '#5f5c54'; cx.beginPath(); cx.roundRect(x - 18, y - 12, 36, 20, 6); cx.fill();
    cx.fillStyle = '#141210'; cx.fillRect(x - 15, y + 8, 30, 5); if (u.mf) flash(x + rr(-10, 10), y + 13, 5); hb(u, 40);
  } else if (t === 'rifle') { for (const [dx, dy] of [[-9, 4], [0, -4], [9, 4]]) soldier(x + dx, y + dy, u.fl ? '#fff' : '#4f5d3a', BP().ph, u.ang, u.mf && R() < 0.6); hb(u); }
  else if (t === 'mg') {
    cx.fillStyle = '#a8976c'; cx.beginPath(); cx.arc(x, y + 4, 18, Math.PI, 0); cx.fill(); soldier(x, y + 6, u.fl ? '#fff' : '#4f5d3a', BP().ph, u.ang, u.mf); hb(u);
  } else if (t === 'jav') {
    soldier(x - 6, y + 2, u.fl ? '#fff' : '#4f5d3a', BP().ph, u.ang, 0); soldier(x + 6, y, u.fl ? '#fff' : '#4f5d3a', BP().ph, u.ang, 0);
    cx.save(); cx.translate(x + 6, y); cx.rotate(u.ang + Math.PI / 2); cx.fillStyle = '#39452c'; cx.fillRect(-2.5, -16, 5, 20); if (u.mf) flash(0, -18, 6); cx.restore(); hb(u);
  } else if (t === 'tank') { tankSprite(u, 1, '#5a6b45', '#6d8054', '#1f2a1a', u.ang); hb(u); }
  else if (t === 'ah') {
    const b = Math.sin(u.ph * 2) * 3; cx.save(); cx.translate(x, y + b); cx.fillStyle = 'rgba(0,0,0,.25)'; cx.beginPath(); cx.ellipse(14, 34 - b, 10, 5, 0, 0, 7); cx.fill();
    cx.strokeStyle = '#2b3622'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(0, 6); cx.lineTo(0, 26); cx.stroke(); cx.fillStyle = u.fl ? '#fff' : '#4f5d3a'; cx.beginPath(); cx.ellipse(0, 0, 8, 13, 0, 0, 7); cx.fill();
    cx.fillStyle = '#bfe0ff'; cx.beginPath(); cx.arc(0, -6, 4, 0, 7); cx.fill(); cx.fillStyle = '#2b3622'; cx.fillRect(-13, -1, 26, 4); rotor(0, 0, u.ph * 25, 22, 'rgba(20,25,20,.75)'); cx.restore();
  } else if (t === 'uav') { cx.fillStyle = '#8a9078'; cx.fillRect(x - 22, y - 1.5, 44, 3); cx.fillRect(x - 2.5, y - 10, 5, 22); cx.fillRect(x - 8, y + 9, 16, 2.5); }
  if (u.pin && t !== 'tank') { cx.fillStyle = '#ff6a4a'; cx.font = '700 9px Inter,sans-serif'; cx.textAlign = 'center'; cx.fillText('PINNED', x, y + 22); }
}
function proj(p) {
  if (p.t < 0) return;
  const s = Math.min(1, p.t / p.T), x = p.x0 + (p.x - p.x0) * s, lift = { jav: 130, ujav: 80, gl: 40, rkt: 60 }[p.k] || 0, y = p.y0 + (p.y - p.y0) * s - Math.sin(Math.PI * s) * lift;
  cx.fillStyle = p.k === 'gl' ? '#2b3622' : '#e8e2c8'; cx.beginPath(); cx.arc(x, y, p.k === 'gl' ? 4 + Math.sin(Math.PI * s) * 3 : 3, 0, 7); cx.fill();
  if ((p.k === 'jav' || p.k === 'ujav' || p.k === 'rkt') && M.fx.length < 200) M.fx.push({ x, y, vx: rr(-10, 10), vy: rr(-10, 10), l: 0.4, c: 'rgba(220,220,210,.6)', r: 3 });
}
const TXT = (t, x, y, f, c) => { cx.font = f; cx.lineWidth = 4; cx.strokeStyle = 'rgba(10,12,8,.85)'; cx.strokeText(t, x, y); cx.fillStyle = c; cx.fillText(t, x, y); };
// world layer: mode draws its own underlay (zones, slots) via M.under()
export function drawWorld() {
  cx.save(); cx.translate((R() - 0.5) * M.sh, (R() - 0.5) * M.sh - M.cam);
  cx.drawImage(bg, 0, M.cam * BD, W * BD, H * BD, 0, M.cam, W, H);
  for (const m of M.tel) { const a = 0.35 + 0.35 * Math.sin(m.t * 18); cx.strokeStyle = `rgba(255,60,40,${a + 0.3})`; cx.fillStyle = `rgba(255,60,40,${a * 0.35})`; cx.lineWidth = 2; cx.beginPath(); cx.arc(m.x, m.y, m.r, 0, 7); cx.fill(); cx.stroke(); cx.beginPath(); cx.arc(m.x, m.y, m.r * m.t / m.T, 0, 7); cx.stroke(); }
  M.under();
  for (const u of M.u) if (!UT[u.t].fly) drawUnit(u);
  for (const u of M.u) if (UT[u.t].fly) drawUnit(u);
  // player MG nest
  const an = Math.atan2(M.ay - M.gy, M.ax - M.gx), rc = (M.rc || 0) * 3;
  cx.fillStyle = '#a8976c'; cx.beginPath(); cx.arc(M.gx, M.gy + 4, 26, Math.PI, 0); cx.fill();
  cx.strokeStyle = '#1d2b3d'; cx.lineWidth = 6; cx.beginPath(); cx.moveTo(M.gx, M.gy); cx.lineTo(M.gx + Math.cos(an) * (36 - rc), M.gy + Math.sin(an) * (36 - rc)); cx.stroke();
  cx.fillStyle = BP().gun; cx.beginPath(); cx.arc(M.gx, M.gy + 6, 13, 0, 7); cx.fill(); cx.fillStyle = '#2f5f99'; cx.beginPath(); cx.arc(M.gx, M.gy + 6, 7, 0, 7); cx.fill();
  if (M.rc > 0.5) flash(M.gx + Math.cos(an) * 40, M.gy + Math.sin(an) * 40, 6);
  for (const p of M.pr) proj(p);
  for (const t of M.tr) { cx.globalAlpha = Math.min(1, t.l * 14); cx.strokeStyle = t.c; cx.lineWidth = t.w; cx.beginPath(); cx.moveTo(t.x1, t.y1); cx.lineTo(t.x2, t.y2); cx.stroke(); }
  for (const p of M.fx) { cx.globalAlpha = Math.min(1, p.l * 2); cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); }
  cx.globalAlpha = 1;
  for (const f of M.fl) { cx.fillStyle = '#fff6d0'; cx.beginPath(); cx.arc(f.x, f.y, 3, 0, 7); cx.fill(); }
  if (M.jet) { const { x, y } = M.jet; cx.fillStyle = 'rgba(0,0,0,.3)'; cx.beginPath(); cx.ellipse(x + 20, y + 40, 26, 7, 0, 0, 7); cx.fill(); cx.fillStyle = '#9aa3a8'; cx.beginPath(); cx.moveTo(x + 34, y - 40); cx.lineTo(x - 26, y - 50); cx.lineTo(x - 18, y - 40); cx.lineTo(x - 26, y - 30); cx.closePath(); cx.fill(); cx.beginPath(); cx.moveTo(x + 8, y - 40); cx.lineTo(x - 10, y - 66); cx.lineTo(x - 4, y - 40); cx.lineTo(x - 10, y - 14); cx.closePath(); cx.fill(); }
  cx.lineWidth = 2.5; for (const h of M.hm) { const s = 7 + (0.22 - h.l) * 20; cx.strokeStyle = h.k ? '#ff4a3a' : '#fff'; cx.beginPath(); for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { cx.moveTo(h.x + dx * s * 0.45, h.y + dy * s * 0.45); cx.lineTo(h.x + dx * s, h.y + dy * s); } cx.stroke(); }
  if (!M.end) { const sp = M.w !== 'mg', r = M.sel === 'him' ? 70 : sp ? (M.w === 'air' ? 58 : M.w === 'gl' ? 50 : 22) : 12; cx.strokeStyle = sp || M.sel === 'him' ? '#f0c419' : 'rgba(255,255,255,.75)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(M.ax, M.ay, r, 0, 7); cx.stroke(); if (sp && M.w === 'air') { cx.setLineDash([8, 8]); cx.beginPath(); cx.moveTo(0, M.ay); cx.lineTo(W, M.ay); cx.stroke(); cx.setLineDash([]); } }
  cx.restore();
}
// screen layer: modifier overlays, damage vignette, boss bar, banners, callouts
export function drawOverlay() {
  const k = M.mod.k, L = M.line;
  if (k === 'storm') {
    const sn = M.bio === 'snow', ds = M.bio === 'desert', g = cx.createLinearGradient(0, 0, 0, L);
    const col = sn ? '225,232,240' : ds ? '190,150,90' : '70,80,90'; g.addColorStop(0, `rgba(${col},.85)`); g.addColorStop(0.5, `rgba(${col},.4)`); g.addColorStop(1, `rgba(${col},.08)`);
    cx.fillStyle = g; cx.fillRect(0, 0, W, H); cx.fillStyle = sn ? '#fff' : ds ? '#e0c48a' : 'rgba(180,200,220,.7)';
    for (const p of M.wx) { if (sn || ds) { cx.beginPath(); cx.arc(p.x, p.y, p.s, 0, 7); cx.fill(); } else cx.fillRect(p.x, p.y, 1, 9); }
  } else if (k === 'fog') {
    const g = cx.createLinearGradient(0, 0, 0, L * 0.6); g.addColorStop(0, 'rgba(160,170,165,.9)'); g.addColorStop(0.7, 'rgba(160,170,165,.45)'); g.addColorStop(1, 'rgba(160,170,165,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, L * 0.6);
  } else if (k === 'night') {
    lx.globalCompositeOperation = 'source-over'; lx.clearRect(0, 0, W, H); lx.fillStyle = 'rgba(4,8,18,.86)'; lx.fillRect(0, 0, W, H); lx.globalCompositeOperation = 'destination-out';
    const light = (x, y, r, a = 1) => { y -= M.cam; if (y < -r || y > H + r) return; const g = lx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); lx.fillStyle = g; lx.beginPath(); lx.arc(x, y, r, 0, 7); lx.fill(); };
    light(M.gx, M.gy, 130); for (const f of M.fl) light(f.x, f.y, 170 * Math.min(1, f.l / 1.5)); for (const l of M.lt) light(l.x, l.y, l.r, l.l * 2);
    for (const u of M.u) if (u.side === 'A') light(u.x, u.y, 55, 0.7); else if (u.mf) light(u.x, u.y, 40, 0.6);
    light(M.ax, M.ay, 60, 0.5); cx.drawImage(lc, 0, 0, W, H);
  }
  if (M.hurt) { const g = cx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(200,30,20,0)'); g.addColorStop(1, `rgba(200,30,20,${Math.min(0.6, M.hurt)})`); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const boss = M.u.find(u => u.t === 'boss');
  if (boss) { const y = 84, w = W - 40; cx.fillStyle = 'rgba(10,12,8,.8)'; cx.fillRect(18, y - 4, w + 4, 22); cx.fillStyle = '#ff4a3a'; cx.fillRect(20, y - 2, w * Math.max(0, boss.hp) / boss.mh, 18); TXT('HEAVY TANK', W / 2, y + 7, '700 13px Oswald, Impact, sans-serif', '#fff'); }
  const b = M.bq[0];
  if (b) {
    const a = Math.min(1, b.l * 2, (b.d - b.l) * 4), y = H * 0.34; cx.globalAlpha = a;
    cx.fillStyle = 'rgba(10,12,8,.72)'; cx.fillRect(0, y - 46, W, 92); cx.fillStyle = '#f0c419'; cx.fillRect(0, y - 46, W, 3); cx.fillRect(0, y + 43, W, 3);
    cx.fillStyle = '#f0c419'; cx.font = `700 ${b.t.length > 16 ? 32 : 42}px Oswald, Impact, sans-serif`; cx.fillText(b.t, W / 2, y - 8);
    cx.fillStyle = '#eceee4'; cx.font = '600 14px Inter, system-ui, sans-serif'; cx.fillText(b.s, W / 2, y + 26); cx.globalAlpha = 1;
  }
  if (M.call) { cx.globalAlpha = Math.min(1, M.call.l * 2); TXT(M.call.t, W / 2, H * 0.5, '700 20px Oswald, Impact, sans-serif', M.call.c); cx.globalAlpha = 1; }
  if (M.co) { const s = 1 + Math.max(0, M.co.l - 1.4) * 2; cx.globalAlpha = Math.min(1, M.co.l * 2); TXT(M.co.t, W / 2, H * 0.22, `700 ${Math.round(34 * s)}px Oswald, Impact, sans-serif`, '#f0c419'); cx.globalAlpha = 1; }
}

// Personal battles 2.0: hold to fire (aim follows the finger, a tap fires once), weapon bar,
// 3 waves, enemies fire back, committed units fight along your line, 1-3 star result.
// startMini({mode:'atk'|'def', reg, A, D, b?, comp?}) — A = your strength, D = enemy strength,
// comp = optional {inf,tank,arty,heli,drone} unit counts. Outcome goes to ledResult() in sim.
import { G, nm, rank, AB } from '../core/state.js';
import { ledResult } from '../core/sim.js';
import { emit } from '../core/bus.js';

const $ = s => document.querySelector(s);
const R = Math.random, rr = (a, b) => a + R() * (b - a), cl = (v, a, b) => Math.max(a, Math.min(b, v));
const WP = { mg: { n: 'MG', cd: 0.09, r: 0 }, gl: { n: 'Grenade', cd: 4, r: 1 }, jav: { n: 'Javelin', cd: 6, r: 2 }, air: { n: 'Airstrike', cd: 12, r: 0 } };
// enemy types: hp, speed range, line damage on reaching it, fire interval, fire damage, hit size
const ET = {
  inf: { hp: 1, v: [22, 34], d: 5, fi: [2.2, 3.4], fd: 0.8, s: 9 },
  veh: { hp: 8, v: [12, 17], d: 15, fi: [3, 4.2], fd: 2.5, s: 17, arm: 1 },
  heli: { hp: 4, v: [34, 42], d: 9, fi: [2.2, 3.2], fd: 1.2, s: 15 },
};
// allied units: base fire interval, sprite y offset from the line
const AL = { inf: { fi: 2.2, y: 16 }, tank: { fi: 3.6, y: 26 }, arty: { fi: 5, y: 56 }, heli: { fi: 2.4, y: -46 }, drone: { fi: 6, y: -96 } };
const STREAK = { 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 5: 'RAMPAGE', 8: 'UNSTOPPABLE', 12: 'WAR MACHINE', 16: 'ONE-MAN ARMY' };

let ov, cv, cx, bg, bx, M = null, W = 0, H = 0, D = 1;

export function initBattle() {
  ov = $('#ov'); cv = $('#cv'); cx = cv.getContext('2d'); bg = document.createElement('canvas'); bx = bg.getContext('2d');
  addEventListener('resize', () => { if (M) fit(); });
  const aim = e => { M.ax = e.clientX; M.ay = e.clientY; };
  cv.addEventListener('pointerdown', e => {
    if (!M || M.end) return; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* synthetic */ }
    aim(e); if (M.w !== 'mg') return special();
    M.fire = 1; if (M.cd <= 0) mg();
  });
  cv.addEventListener('pointermove', e => { if (M && M.fire) aim(e); });
  const up = () => { if (M) M.fire = 0; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('#wbar').addEventListener('click', e => {
    const b = e.target.closest('[data-w]'); if (!b || b.disabled || !M || M.end) return;
    M.w = M.w === b.dataset.w ? 'mg' : b.dataset.w; emit('mini:weapon', M.w);
  });
  $('#back').onclick = () => { M = null; ov.hidden = true; G.paused = false; emit('change'); emit('mini:close'); };
  window.__mini = { get: () => M, start: startMini }; // test hook
}

function fit() {
  D = devicePixelRatio || 1; W = innerWidth; H = innerHeight;
  cv.width = bg.width = W * D; cv.height = bg.height = H * D; cx.setTransform(D, 0, 0, D, 0, 0); bx.setTransform(D, 0, 0, D, 0, 0);
  M.line = Math.round(Math.max(H * 0.6, H - 172)); M.gx = W / 2; M.gy = M.line + 30;
  for (const a of M.al) { a.x = a.fx * W; a.y = M.line + AL[a.t].y; }
  paintBg();
}

// Your units along the line: from comp if given, else inferred from strength.
function squad(o) {
  const c = o.comp || { inf: 2 + o.A / 3, tank: o.A > 10 ? o.A / 14 : 0, heli: o.A > 40 ? 1 : 0 };
  const cap = { inf: 6, tank: 3, arty: 2, heli: 2, drone: 1 }, L = [];
  for (const t in cap) for (let i = 0; i < Math.min(cap[t], Math.ceil(c[t] || 0)); i++) L.push({ t });
  if (!L.length) L.push({ t: 'inf' }, { t: 'inf' });
  const grp = t => L.filter(a => a.t === t), grd = [...grp('tank'), ...grp('inf')].sort(() => R() - 0.5);
  grd.forEach((a, i) => { const u = (i + 0.5) / grd.length; a.fx = u < 0.5 ? 0.06 + u * 0.68 : 0.6 + (u - 0.5) * 0.68; });
  grp('arty').forEach((a, i) => { a.fx = i ? 0.88 : 0.12; });
  grp('heli').forEach((a, i) => { a.fx = i ? 0.74 : 0.26; });
  grp('drone').forEach(a => { a.fx = 0.5; });
  for (const a of L) { a.cd = rr(0.5, 2); a.ang = -Math.PI / 2; a.ph = R() * 6; }
  return L;
}

export function startMini(o) {
  G.paused = true; ov.hidden = false; $('#mres').hidden = true;
  const n = Math.min(72, Math.round(9 + o.D * 0.9)), w1 = Math.round(n * 0.28), w2 = Math.round(n * 0.33);
  M = Object.assign({}, o, {
    waves: [w1, w2, n - w1 - w2], wave: 0, q: 0, en: [], fx: [], tr: [], pr: [], hm: [], al: squad(o),
    hp: 100, k: 0, st: 0, best: 0, lk: -9, time: 0, shots: 0, hits: 0, sp: 0, cd: 0, cds: { gl: 0, jav: 0, air: 3 },
    w: 'mg', fire: 0, sh: 0, hurt: 0, ban: 0, co: null, jet: null, end: 0, rk: rank(), last: performance.now(),
    pow: cl(o.A / Math.max(1, o.D), 0.3, 1.5) * 0.55,
  });
  fit(); M.ax = W / 2; M.ay = M.line * 0.5;
  $('#mt').textContent = (o.mode === 'atk' ? 'Assault on ' : 'Defending ') + nm(o.reg);
  for (const b of document.querySelectorAll('#wbar [data-w]')) b._s = null;
  wave(); emit('mini:start', o);
  const m = M; requestAnimationFrame(function f(now) { if (M !== m) return; step(now); requestAnimationFrame(f); });
}

function wave() { M.wave++; M.q = M.waves[M.wave - 1]; M.ban = 2.2; M.sp = 1.6; if (M.wave > 1) M.hp = Math.min(100, M.hp + 5); emit('mini:wave', { n: M.wave, of: 3 }); }
function spawn() {
  const r = R(), wv = M.wave, ty = r < Math.min(0.06 + wv * 0.04, M.D / 300) ? 'heli' : r < Math.min(0.18 + wv * 0.08, M.D / 90) ? 'veh' : 'inf', t = ET[ty];
  M.en.push({ ty, x: rr(30, W - 30), y: -26, hp: t.hp, mh: t.hp, v: rr(...t.v), ft: rr(...t.fi) + 0.5, ph: R() * 6, hy: rr(0.3, 0.55) * M.line, mf: 0, fl: 0 });
}
const near = (x, y, pad, f) => { let b = null, bd = 1e9; for (const e of M.en) { if (e.dead || (f && !f(e))) continue; const d = Math.hypot(e.x - x, e.y - y); if (d < ET[e.ty].s + pad && d < bd) { b = e; bd = d; } } return b; };

// ---- damage ----
function hit(e, d, p) {
  if (e.dead) return; e.hp -= d; e.fl = 0.08;
  if (p) { M.hits++; M.hm.push({ x: e.x, y: e.y, l: 0.22, k: e.hp <= 0 }); emit('mini:hitmark'); }
  if (e.hp <= 0) kill(e, p);
}
function kill(e, p) {
  e.dead = 1; M.k++; const big = e.ty !== 'inf';
  boom(e.x, e.y, big ? 28 : 8, null, big ? 160 : 60); scorch(e.x, e.y, big ? 18 : 7);
  if (big) { M.sh = Math.max(M.sh, 8); emit('mini:boom', { big: 1 }); }
  emit('mini:kill', e.ty);
  if (!p) return;
  M.st = M.time - M.lk < 2.5 ? M.st + 1 : 1; M.lk = M.time; M.best = Math.max(M.best, M.st);
  if (STREAK[M.st]) { M.co = { t: STREAK[M.st], l: 1.6 }; emit('mini:streak', { n: M.st, t: STREAK[M.st] }); }
}
function splash(x, y, r, d, da, p) {
  for (const e of M.en) if (Math.hypot(e.x - x, e.y - y) < r + ET[e.ty].s) hit(e, ET[e.ty].arm ? da : d, p);
  boom(x, y, Math.round(r / 2), null, r * 3.5); scorch(x, y, r * 0.5); M.sh = Math.max(M.sh, r / 6); emit('mini:boom', { big: r > 40 ? 2 : 1 });
}
function boom(x, y, n, c, sp) { for (let i = 0; i < n; i++) { const a = R() * 6.28, v = R() * sp; M.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.35 + R() * 0.45, c: c || (R() < 0.5 ? '#ffcf5a' : '#ff7b39'), r: 2 + R() * 3 }); } }
function scorch(x, y, r) { if (y > M.line - 4) return; const g = bx.createRadialGradient(x, y, 0, x, y, r * 1.6); g.addColorStop(0, 'rgba(20,16,10,.55)'); g.addColorStop(1, 'rgba(20,16,10,0)'); bx.fillStyle = g; bx.beginPath(); bx.ellipse(x, y, r * 1.6, r * 1.1, 0, 0, 7); bx.fill(); }

// ---- player weapons ----
function mg() {
  M.cd = WP.mg.cd; M.shots++; M.rc = 1;
  const x = M.ax + rr(-7, 7), y = M.ay + rr(-7, 7), e = near(x, y, 9);
  M.tr.push({ x1: M.gx, y1: M.gy - 10, x2: x, y2: y, l: 0.06, c: '#ffe9a0', w: 2.5 });
  if (e) hit(e, e.ty === 'inf' ? 1 : e.ty === 'heli' ? 0.5 : 0.25, 1); else boom(x, y, 3, '#cbbb90', 40);
  emit('mini:shot', { w: 'mg' });
}
function special() {
  const w = M.w, x = M.ax, y = Math.min(M.ay, M.line - 10); if (M.cds[w] > 0) return;
  M.cds[w] = WP[w].cd; M.w = 'mg'; M.shots++;
  if (w === 'gl') M.pr.push({ k: 'gl', x0: M.gx, y0: M.gy, x, y, t: 0, T: 0.45 });
  else if (w === 'jav') M.pr.push({ k: 'jav', x0: M.gx, y0: M.gy, x, y, t: 0, T: 0.9, tg: near(x, y, 120, e => ET[e.ty].arm || e.ty === 'heli') || near(x, y, 80) });
  else M.jet = { x: -90, y, bombs: [0.1, 0.3, 0.5, 0.7, 0.9].map(f => f * W) };
  emit('mini:shot', { w }); if (w === 'air') emit('mini:airstrike');
}
function land(p) {
  if (p.k === 'gl') splash(p.x, p.y, 50, 3, 2.5, 1);
  else if (p.k === 'jav') { if (p.tg && !p.tg.dead) hit(p.tg, ET[p.tg.ty].arm ? 12 : 6, 1); splash(p.x, p.y, 26, 2, 2, 1); }
  else if (p.k === 'bomb') splash(p.x, p.y, 58, 8, 8, 1);
  else if (p.k === 'arty') splash(p.x, p.y, 40, 2.5, 2, 0);
  else if (p.k === 'hell') { if (p.tg && !p.tg.dead) hit(p.tg, 9, 0); splash(p.x, p.y, 22, 2, 2, 0); }
}

// ---- allies and enemy fire ----
function allies(dt) {
  for (const a of M.al) {
    a.ph += dt; a.mf = Math.max(0, (a.mf || 0) - dt); a.cd -= dt * M.pow; if (a.cd > 0) continue;
    const armor = a.t === 'tank' || a.t === 'drone', pool = M.en.filter(e => e.y > 30 && !e.dead);
    if (!pool.length) { a.cd = 0.4; continue; }
    const e = pool.reduce((b, e) => { const s = e.y + rr(0, 90) + (armor && e.ty !== 'inf' ? 200 : 0) - Math.abs(e.x - a.x) * 0.3; return s > b.s ? { e, s } : b; }, { s: -1e9 }).e;
    a.cd = AL[a.t].fi * rr(0.8, 1.2); a.ang = Math.atan2(e.y - a.y, e.x - a.x); a.mf = 0.08;
    if (a.t === 'inf') { M.tr.push({ x1: a.x, y1: a.y - 6, x2: e.x + rr(-6, 6), y2: e.y, l: 0.05, c: '#9fd0ff', w: 1.5 }); if (R() < 0.3) hit(e, ET[e.ty].arm ? 0.3 : 1, 0); }
    else if (a.t === 'tank') { M.tr.push({ x1: a.x, y1: a.y, x2: e.x, y2: e.y, l: 0.07, c: '#fff3c4', w: 3 }); splash(e.x, e.y, 16, 1.5, 4, 0); }
    else if (a.t === 'heli') { for (const d of [-6, 6]) M.tr.push({ x1: a.x + d, y1: a.y, x2: e.x + d, y2: e.y, l: 0.08, c: '#ffd27a', w: 2 }); hit(e, 2, 0); }
    else M.pr.push({ k: a.t === 'arty' ? 'arty' : 'hell', x0: a.x, y0: a.y, x: e.x + rr(-12, 12), y: e.y + rr(-12, 12), t: 0, T: a.t === 'arty' ? 1.2 : 0.6, tg: a.t === 'arty' ? null : e });
  }
}
function efire(e) {
  const t = ET[e.ty], tx = cl(e.x + rr(-70, 70), 8, W - 8), on = R() < 0.7, ty = M.line + (on ? rr(-2, 8) : rr(30, 90));
  e.mf = 0.08; M.tr.push({ x1: e.x, y1: e.y + 8, x2: tx, y2: ty, l: 0.09, c: e.ty === 'inf' ? '#ff6b4a' : '#ffae5a', w: e.ty === 'inf' ? 2 : 3 });
  emit('mini:efire', e.ty);
  if (!on) return;
  M.hp -= t.fd; M.hurt = Math.max(M.hurt, 0.15 + t.fd * 0.08); boom(tx, ty, e.ty === 'inf' ? 3 : 10, e.ty === 'inf' ? '#c9b98c' : null, e.ty === 'inf' ? 40 : 90);
  emit('mini:hit', { d: t.fd });
}

// ---- main step ----
function step(now) {
  const dt = Math.min(0.05, (now - M.last) / 1000); M.last = now; M.time += dt;
  if (!M.end) {
    M.cd -= dt; for (const k in M.cds) M.cds[k] = Math.max(0, M.cds[k] - dt);
    if (M.fire && M.w === 'mg' && M.cd <= 0) mg();
    M.ban = Math.max(0, M.ban - dt); M.sp -= dt;
    if (M.q > 0 && M.sp <= 0) { spawn(); M.q--; M.sp = Math.max(0.35, 1.3 - M.D / 80) * rr(0.6, 1.4); }
    for (const e of M.en) {
      const t = ET[e.ty]; e.ph += dt; e.mf = Math.max(0, e.mf - dt); e.fl = Math.max(0, e.fl - dt);
      if (e.ty === 'heli') { e.y = Math.min(e.hy, e.y + e.v * dt); e.x = cl(e.x + Math.sin(e.ph * 1.3) * 45 * dt, 20, W - 20); }
      else { e.y += e.v * dt * (e.ty === 'veh' && e.y > M.line - 140 ? 0.5 : 1); if (e.ty === 'inf') e.x += Math.sin(e.ph * 2) * 10 * dt; }
      if (e.y > M.line * 0.18) { e.ft -= dt; if (e.ft <= 0) { e.ft = rr(...t.fi); efire(e); } }
      if (e.y > M.line - 8) { e.dead = 1; M.hp -= t.d; M.hurt = 0.6; M.sh = Math.max(M.sh, 9); boom(e.x, M.line, 16, '#ff5a3a', 110); emit('mini:hit', { d: t.d, overrun: 1 }); }
    }
    allies(dt);
    if (M.jet) {
      const j = M.jet; j.x += 720 * dt;
      while (j.bombs.length && j.x >= j.bombs[0]) { const x = j.bombs.shift(); M.pr.push({ k: 'bomb', x0: x, y0: j.y - 40, x, y: j.y + rr(-14, 14), t: 0, T: 0.3 }); }
      if (j.x > W + 120) M.jet = null;
    }
    M.en = M.en.filter(e => !e.dead);
    if (M.hp <= 0) finish(false);
    else if (M.q === 0 && !M.en.length && !M.pr.length) { if (M.wave < 3) wave(); else finish(true); }
  } else if (M.endT > 0 && (M.endT -= dt) <= 0) showRes();
  for (const p of M.pr) { p.t += dt; if (p.tg && !p.tg.dead) { p.x = p.tg.x; p.y = p.tg.y; } if (p.t >= p.T) { p.done = 1; land(p); } }
  M.pr = M.pr.filter(p => !p.done);
  for (const p of M.fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.l -= dt; } M.fx = M.fx.filter(p => p.l > 0);
  for (const t of M.tr) t.l -= dt; M.tr = M.tr.filter(t => t.l > 0);
  for (const h of M.hm) h.l -= dt; M.hm = M.hm.filter(h => h.l > 0);
  if (M.co && (M.co.l -= dt) <= 0) M.co = null;
  M.sh *= 0.88; M.hurt = Math.max(0, M.hurt - dt); M.rc = Math.max(0, (M.rc || 0) - dt * 12);
  draw(); mhud();
}

function finish(w) {
  M.end = 1; M.fire = 0; M.endT = 1.3;
  const hp = Math.max(0, M.hp) / 100, st = w ? (hp >= 0.7 ? 3 : hp >= 0.35 ? 2 : 1) : 0;
  if (!w) for (let i = 0; i < 6; i++) boom(rr(0, W), M.line, 14, '#ff5a3a', 120);
  M.res = { w, st, hp, msg: ledResult(M, w, hp, M.k) };
  emit('mini:end', { won: w, kills: M.k, stars: st, hp });
}
function showRes() {
  const { w, st, hp, msg } = M.res;
  $('#mrh').textContent = w ? 'Victory' : 'Defeat'; $('#mrh').className = w ? 'y' : 'r';
  document.querySelectorAll('#mstars i').forEach((s, i) => { s.className = i < st ? 'on' : ''; s.style.animationDelay = (0.2 + i * 0.25) + 's'; });
  $('#mstat').textContent = `${M.k} kills · line ${Math.round(hp * 100)}% · best streak ${M.best} · accuracy ${M.shots ? Math.round(M.hits / M.shots * 100) : 0}%`;
  $('#mrp').textContent = msg; $('#mres').hidden = false;
}

// ---- HUD ----
const txt = (s, v) => { const e = $(s); if (e.textContent !== v) e.textContent = v; };
function mhud() {
  $('#mhp').style.width = cl(M.hp, 0, 100) + '%'; $('#mhp').style.background = M.hp > 50 ? '#7ddc8a' : M.hp > 25 ? '#f0c419' : '#ff6a4a';
  txt('#mwave', 'Wave ' + M.wave + '/3'); txt('#mleft', (M.q + M.en.length) + ' left'); txt('#mk', M.k + ' kills');
  for (const b of document.querySelectorAll('#wbar [data-w]')) {
    const w = b.dataset.w, lock = M.rk < WP[w].r, cd = M.cds[w] || 0, sel = M.w === w;
    const s = lock + '|' + Math.ceil(cd) + '|' + sel + '|' + M.end; if (b._s === s) { if (cd) b.querySelector('i').style.height = cd / WP[w].cd * 100 + '%'; continue; } b._s = s;
    b.disabled = lock || cd > 0 || !!M.end; b.classList.toggle('on', sel || (w === 'mg' && M.w === 'mg'));
    b.querySelector('small').textContent = lock ? 'Needs ' + AB[WP[w].r] : cd > 0 ? Math.ceil(cd) + 's' : w === 'mg' ? 'Hold' : sel ? 'Tap target' : 'Ready';
    b.querySelector('i').style.height = (cd ? cd / WP[w].cd * 100 : 0) + '%';
  }
}

// ---- art: static battlefield (painted once per size), sprites ----
function paintBg() {
  const c = bx, L = M.line;
  c.fillStyle = '#4b5435'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { c.fillStyle = R() < 0.5 ? 'rgba(90,100,62,.5)' : 'rgba(58,66,40,.5)'; c.beginPath(); c.ellipse(R() * W, R() * L, rr(10, 50), rr(6, 26), R() * 3, 0, 7); c.fill(); }
  // roads: one winding road toward the line and a cross road
  const rx = W * rr(0.28, 0.4), cy = L * rr(0.3, 0.45);
  c.lineCap = 'butt'; c.strokeStyle = '#5d5a4c'; c.lineWidth = 44; c.beginPath(); c.moveTo(rx - 30, -10); c.bezierCurveTo(rx + 60, L * 0.3, rx - 50, L * 0.6, rx + 20, L + 10); c.stroke();
  c.lineWidth = 34; c.beginPath(); c.moveTo(-10, cy); c.bezierCurveTo(W * 0.4, cy - 30, W * 0.6, cy + 30, W + 10, cy - 10); c.stroke();
  c.strokeStyle = 'rgba(200,190,150,.5)'; c.lineWidth = 2; c.setLineDash([14, 12]);
  c.beginPath(); c.moveTo(rx - 30, -10); c.bezierCurveTo(rx + 60, L * 0.3, rx - 50, L * 0.6, rx + 20, L + 10); c.stroke();
  c.beginPath(); c.moveTo(-10, cy); c.bezierCurveTo(W * 0.4, cy - 30, W * 0.6, cy + 30, W + 10, cy - 10); c.stroke(); c.setLineDash([]);
  // ruined buildings
  for (let i = 0; i < 4; i++) {
    const w = rr(40, 70), h = rr(34, 56), x = i % 2 ? rr(W * 0.55, W - w - 8) : rr(8, W * 0.45 - w), y = rr(L * 0.08, L * 0.8 - h);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x + 6, y + 6, w, h);
    c.fillStyle = '#6e6a5e'; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y);
    for (let s = 1; s <= 5; s++) c.lineTo(x + w * s / 5, y + (s % 2 ? rr(4, h * 0.5) : rr(0, 6)));
    c.lineTo(x + w, y + h); c.closePath(); c.fill();
    c.fillStyle = '#48443b'; c.fillRect(x + 5, y + h * 0.5, w - 10, h * 0.5 - 5);
    c.fillStyle = '#2c2a24'; for (let j = 0; j < 3; j++) c.fillRect(x + 8 + j * (w - 16) / 3, y + h * 0.58, 7, 8);
    c.fillStyle = '#7d786a'; for (let j = 0; j < 14; j++) { c.beginPath(); c.arc(x + rr(-10, w + 10), y + h + rr(-4, 10), rr(1.5, 4), 0, 7); c.fill(); }
  }
  // trees
  for (let i = 0; i < 9; i++) {
    const x = R() * W, y = rr(10, L - 40);
    for (let j = 0; j < 5; j++) { const tx = x + rr(-22, 22), ty = y + rr(-14, 14), r = rr(8, 15);
      c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.arc(tx + 5, ty + 5, r, 0, 7); c.fill();
      c.fillStyle = '#2f3b22'; c.beginPath(); c.arc(tx, ty, r, 0, 7); c.fill(); c.fillStyle = '#3e4c2c'; c.beginPath(); c.arc(tx - r * 0.3, ty - r * 0.3, r * 0.55, 0, 7); c.fill(); }
  }
  for (let i = 0; i < 10; i++) { const x = R() * W, y = R() * (L - 30), r = rr(6, 16); c.fillStyle = '#3b3a2a'; c.beginPath(); c.ellipse(x, y, r, r * 0.65, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(160,150,110,.35)'; c.lineWidth = 2; c.stroke(); }
  // trench, sandbags, rear ground
  c.fillStyle = '#3a3324'; c.fillRect(0, L + 10, W, H); c.fillStyle = '#2a2a1d'; c.fillRect(0, L + 44, W, H);
  for (let r = 0; r < 2; r++) for (let x = -13 * r; x < W; x += 26) { c.fillStyle = r ? '#a8976c' : '#bcab7e'; c.beginPath(); c.roundRect(x + 1, L - 6 + r * 11, 24, 11, 4); c.fill(); c.strokeStyle = 'rgba(60,50,30,.5)'; c.lineWidth = 1; c.stroke(); }
}
function eInf(e) {
  const { x, y } = e; cx.fillStyle = e.fl ? '#fff' : '#8c3a2c'; cx.fillRect(x - 4, y - 3, 8, 10);
  cx.fillStyle = '#3a2c22'; cx.beginPath(); cx.arc(x, y - 4, 4.5, 0, 7); cx.fill();
  cx.strokeStyle = '#1b1410'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x + 5, y - 1); cx.lineTo(x + 5, y + 11); cx.stroke();
  if (e.mf) flash(x + 5, y + 13, 4);
}
function eVeh(e) {
  const { x, y } = e; cx.fillStyle = 'rgba(0,0,0,.3)'; cx.fillRect(x - 12, y - 14, 30, 36);
  cx.fillStyle = '#2a201b'; cx.fillRect(x - 15, y - 17, 7, 34); cx.fillRect(x + 8, y - 17, 7, 34);
  cx.fillStyle = e.fl ? '#fff' : '#7a4634'; cx.fillRect(x - 10, y - 15, 20, 30); cx.fillStyle = '#93573f'; cx.beginPath(); cx.arc(x, y - 1, 7.5, 0, 7); cx.fill();
  cx.strokeStyle = '#2a201b'; cx.lineWidth = 3.5; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x, y + 24); cx.stroke(); if (e.mf) flash(x, y + 27, 8); hb(e);
}
function eHeli(e) {
  const { x, y } = e; cx.fillStyle = 'rgba(0,0,0,.25)'; cx.beginPath(); cx.ellipse(x + 16, y + 30, 10, 5, 0, 0, 7); cx.fill();
  cx.strokeStyle = '#3a2c26'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(x, y - 6); cx.lineTo(x, y - 26); cx.stroke();
  cx.fillStyle = e.fl ? '#fff' : '#6b3b30'; cx.beginPath(); cx.ellipse(x, y, 8, 13, 0, 0, 7); cx.fill(); cx.fillStyle = '#bfe0ff'; cx.beginPath(); cx.arc(x, y + 6, 4, 0, 7); cx.fill();
  rotor(x, y, e.ph * 25, 21, 'rgba(30,20,20,.75)'); if (e.mf) { flash(x - 9, y + 8, 5); flash(x + 9, y + 8, 5); } hb(e);
}
const rotor = (x, y, a, r, c) => { cx.strokeStyle = c; cx.lineWidth = 2; cx.beginPath(); for (const o of [0, Math.PI / 2]) { cx.moveTo(x + Math.cos(a + o) * r, y + Math.sin(a + o) * r); cx.lineTo(x - Math.cos(a + o) * r, y - Math.sin(a + o) * r); } cx.stroke(); };
const flash = (x, y, r) => { cx.fillStyle = '#fff2a8'; cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fill(); };
function hb(e) { if (e.hp < e.mh) { cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillRect(e.x - 12, e.y - 28, 24, 4); cx.fillStyle = '#ff6a4a'; cx.fillRect(e.x - 12, e.y - 28, 24 * Math.max(0, e.hp) / e.mh, 4); } }
function ally(a) {
  if (a.t === 'drone') a.x = a.fx * W + Math.sin(a.ph * 0.6) * W * 0.3;
  cx.save(); cx.translate(a.x, a.y);
  if (a.t === 'inf') {
    cx.fillStyle = '#4f5d3a'; cx.fillRect(-5, -2, 10, 10); cx.fillStyle = '#2f5f99'; cx.beginPath(); cx.arc(0, -3, 5, 0, 7); cx.fill();
    cx.rotate(a.ang + Math.PI / 2); cx.strokeStyle = '#151a12'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(3, -2); cx.lineTo(3, -14); cx.stroke(); if (a.mf) flash(3, -16, 3);
  } else if (a.t === 'tank') {
    cx.fillStyle = '#1f2a1a'; cx.fillRect(-16, -16, 7, 32); cx.fillRect(9, -16, 7, 32); cx.fillStyle = '#5a6b45'; cx.fillRect(-11, -15, 22, 30);
    cx.rotate(a.ang + Math.PI / 2); cx.fillStyle = '#6d8054'; cx.beginPath(); cx.roundRect(-8, -8, 16, 15, 3); cx.fill(); cx.strokeStyle = '#2b3622'; cx.lineWidth = 3.5; cx.beginPath(); cx.moveTo(0, -4); cx.lineTo(0, -26); cx.stroke(); if (a.mf) flash(0, -28, 7);
  } else if (a.t === 'arty') {
    cx.fillStyle = '#1f2a1a'; cx.fillRect(-12, -18, 24, 36); cx.fillStyle = '#5a6b45'; cx.fillRect(-10, -20, 20, 12); cx.fillStyle = '#6d8054'; cx.fillRect(-9, -4, 18, 20); cx.fillStyle = '#2b3622'; for (let i = 0; i < 6; i++) cx.fillRect(-7 + (i % 3) * 5, -1 + Math.floor(i / 3) * 6, 3, 3); if (a.mf) flash(0, -8, 9);
  } else if (a.t === 'heli') {
    const b = Math.sin(a.ph * 2) * 3; cx.translate(0, b); cx.fillStyle = 'rgba(0,0,0,.25)'; cx.beginPath(); cx.ellipse(14, 34 - b, 10, 5, 0, 0, 7); cx.fill();
    cx.strokeStyle = '#2b3622'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(0, 6); cx.lineTo(0, 26); cx.stroke(); cx.fillStyle = '#4f5d3a'; cx.beginPath(); cx.ellipse(0, 0, 8, 13, 0, 0, 7); cx.fill();
    cx.fillStyle = '#bfe0ff'; cx.beginPath(); cx.arc(0, -6, 4, 0, 7); cx.fill(); cx.fillStyle = '#2b3622'; cx.fillRect(-13, -1, 26, 4); rotor(0, 0, a.ph * 25, 22, 'rgba(20,25,20,.75)');
  } else {
    cx.fillStyle = '#8a9078'; cx.fillRect(-22, -1.5, 44, 3); cx.fillRect(-2.5, -10, 5, 22); cx.fillRect(-8, 9, 16, 2.5);
  }
  cx.restore();
}
function proj(p) {
  const s = Math.min(1, p.t / p.T), x = p.x0 + (p.x - p.x0) * s, lift = p.k === 'jav' ? 130 : p.k === 'gl' ? 40 : p.k === 'arty' ? 220 : 0, y = p.y0 + (p.y - p.y0) * s - Math.sin(Math.PI * s) * lift;
  if (p.k === 'arty' && s < 0.6) return; // shell comes in from off-screen
  cx.fillStyle = p.k === 'gl' ? '#2b3622' : '#e8e2c8'; cx.beginPath(); cx.arc(x, y, p.k === 'gl' ? 4 + Math.sin(Math.PI * s) * 3 : 3, 0, 7); cx.fill();
  if (p.k === 'jav' || p.k === 'hell') { M.fx.push({ x, y, vx: rr(-10, 10), vy: rr(-10, 10), l: 0.4, c: 'rgba(220,220,210,.6)', r: 3 }); }
}
function draw() {
  const L = M.line; cx.save(); cx.translate((R() - 0.5) * M.sh, (R() - 0.5) * M.sh);
  cx.drawImage(bg, 0, 0, W, H);
  for (const e of M.en) (e.ty === 'inf' ? eInf : e.ty === 'veh' ? eVeh : eHeli)(e);
  for (const a of M.al) ally(a);
  // player MG nest
  const an = Math.atan2(M.ay - M.gy, M.ax - M.gx), rc = (M.rc || 0) * 3;
  cx.fillStyle = '#a8976c'; cx.beginPath(); cx.arc(M.gx, M.gy + 4, 26, Math.PI, 0); cx.fill();
  cx.strokeStyle = '#1d2b3d'; cx.lineWidth = 6; cx.beginPath(); cx.moveTo(M.gx, M.gy); cx.lineTo(M.gx + Math.cos(an) * (36 - rc), M.gy + Math.sin(an) * (36 - rc)); cx.stroke();
  cx.fillStyle = '#4a90e2'; cx.beginPath(); cx.arc(M.gx, M.gy + 6, 13, 0, 7); cx.fill(); cx.fillStyle = '#2f5f99'; cx.beginPath(); cx.arc(M.gx, M.gy + 6, 7, 0, 7); cx.fill();
  if (M.rc > 0.5) flash(M.gx + Math.cos(an) * 40, M.gy + Math.sin(an) * 40, 6);
  for (const p of M.pr) proj(p);
  for (const t of M.tr) { cx.globalAlpha = Math.min(1, t.l * 14); cx.strokeStyle = t.c; cx.lineWidth = t.w; cx.beginPath(); cx.moveTo(t.x1, t.y1); cx.lineTo(t.x2, t.y2); cx.stroke(); }
  for (const p of M.fx) { cx.globalAlpha = Math.min(1, p.l * 2); cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); }
  cx.globalAlpha = 1;
  if (M.jet) { const { x, y } = M.jet; cx.fillStyle = 'rgba(0,0,0,.3)'; cx.beginPath(); cx.ellipse(x + 20, y + 40, 26, 7, 0, 0, 7); cx.fill(); cx.fillStyle = '#9aa3a8'; cx.beginPath(); cx.moveTo(x + 34, y - 40); cx.lineTo(x - 26, y - 50); cx.lineTo(x - 18, y - 40); cx.lineTo(x - 26, y - 30); cx.closePath(); cx.fill(); cx.beginPath(); cx.moveTo(x + 8, y - 40); cx.lineTo(x - 10, y - 66); cx.lineTo(x - 4, y - 40); cx.lineTo(x - 10, y - 14); cx.closePath(); cx.fill(); }
  // hit markers
  cx.lineWidth = 2.5; for (const h of M.hm) { const s = 7 + (0.22 - h.l) * 20; cx.strokeStyle = h.k ? '#ff4a3a' : '#fff'; cx.beginPath(); for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { cx.moveTo(h.x + dx * s * 0.45, h.y + dy * s * 0.45); cx.lineTo(h.x + dx * s, h.y + dy * s); } cx.stroke(); }
  // aim reticle
  if (!M.end) { const sp = M.w !== 'mg'; cx.strokeStyle = sp ? '#f0c419' : 'rgba(255,255,255,.75)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(M.ax, M.ay, sp ? (M.w === 'air' ? 58 : M.w === 'gl' ? 50 : 22) : 12, 0, 7); cx.stroke(); if (sp && M.w === 'air') { cx.setLineDash([8, 8]); cx.beginPath(); cx.moveTo(0, M.ay); cx.lineTo(W, M.ay); cx.stroke(); cx.setLineDash([]); } }
  cx.restore();
  if (M.hurt) { const g = cx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(200,30,20,0)'); g.addColorStop(1, `rgba(200,30,20,${Math.min(0.6, M.hurt)})`); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if (M.ban > 0) {
    const a = Math.min(1, M.ban * 2, (2.2 - M.ban) * 4), y = H * 0.36; cx.globalAlpha = a;
    cx.fillStyle = 'rgba(10,12,8,.7)'; cx.fillRect(0, y - 46, W, 92); cx.fillStyle = '#f0c419'; cx.fillRect(0, y - 46, W, 3); cx.fillRect(0, y + 43, W, 3);
    cx.font = '700 44px Oswald, Impact, sans-serif'; cx.fillText((M.wave === 3 ? 'FINAL WAVE ' : 'WAVE ') + M.wave + '/3', W / 2, y - 8);
    cx.fillStyle = '#eceee4'; cx.font = '600 14px Inter, system-ui, sans-serif'; cx.fillText(M.wave === 1 ? 'Hold to fire. Stop them before they reach the line.' : M.wave === 2 ? 'Armor inbound. Use heavy weapons.' : 'Everything they have left. Hold.', W / 2, y + 26);
    cx.globalAlpha = 1;
  }
  if (M.co) { const s = 1 + Math.max(0, M.co.l - 1.4) * 2; cx.globalAlpha = Math.min(1, M.co.l * 2); cx.font = `700 ${Math.round(34 * s)}px Oswald, Impact, sans-serif`; cx.lineWidth = 5; cx.strokeStyle = 'rgba(10,12,8,.85)'; cx.strokeText(M.co.t, W / 2, H * 0.22); cx.fillStyle = '#f0c419'; cx.fillText(M.co.t, W / 2, H * 0.22); cx.globalAlpha = 1; }
}

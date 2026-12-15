// Personal battle mode (v1 port): full-screen canvas, tap to fire, airstrike.
// startMini({mode:'atk'|'def', reg, A, D, b?}) — A = your strength, D = enemy strength.
import { G, nm } from '../core/state.js';
import { ledResult } from '../core/sim.js';
import { emit } from '../core/bus.js';

const $ = s => document.querySelector(s);
let ov, cv, cx, M = null, W = 0, H = 0;

function fit() { const d = devicePixelRatio || 1; W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); }

export function initBattle() {
  ov = $('#ov'); cv = $('#cv'); cx = cv.getContext('2d');
  addEventListener('resize', () => { if (M) fit(); });
  cv.addEventListener('pointerdown', e => {
    if (!M || M.end) return; const x = e.clientX, y = e.clientY; M.ax = x; M.ay = y;
    if (M.armed) {
      M.armed = false; M.air = 10;
      for (let i = 0; i < 3; i++) { const ex = x + (i - 1) * 55, ey = y + (Math.random() - 0.5) * 30; M.tr.push({ x1: ex, y1: -10, x2: ex, y2: ey, l: 0.12, c: '#fff3c4' }); boom(ex, ey, 30, null, 230); dmg(ex, ey, 60, 6); }
      M.sh = 16; emit('mini:airstrike'); return;
    }
    if (M.cd > 0) return; M.cd = 0.13;
    M.tr.push({ x1: W / 2, y1: H - 46, x2: x, y2: y, l: 0.07, c: '#ffe9a0' }); boom(x, y, 4, '#d9c9a0', 50); dmg(x, y, 20, 1); emit('mini:shot');
  });
  $('#air').onclick = () => { if (M && !M.end && M.air <= 0) M.armed = !M.armed; };
  $('#back').onclick = () => { M = null; ov.hidden = true; G.paused = false; emit('change'); };
}

export function startMini(o) {
  G.paused = true; ov.hidden = false; fit();
  const n = Math.min(70, Math.round(8 + o.D * 0.9)), cr = [];
  for (let i = 0; i < 16; i++) cr.push([Math.random() * W, Math.random() * (H - 140), 8 + Math.random() * 24]);
  M = Object.assign({}, o, { q: n, tot: n, en: [], fx: [], tr: [], hp: 100, k: 0, sp: 0.6, cd: 0, air: 3, armed: false, sup: 1, sh: 0, cr, end: 0, last: performance.now(), ax: W / 2, ay: 0 });
  $('#mt').textContent = (o.mode === 'atk' ? 'Assault on ' : 'Defending ') + nm(o.reg); $('#mres').hidden = true;
  emit('mini:start', o); requestAnimationFrame(loop);
}

function spawn() {
  const D = M.D, r = Math.random(), ty = D > 30 && r < Math.min(0.15, D / 400) ? 'heli' : r < Math.min(0.4, D / 120) ? 'veh' : 'inf';
  const s = { inf: [1, 26 + Math.random() * 12, 4], veh: [4, 15 + Math.random() * 5, 14], heli: [2, 40, 9] }[ty];
  M.en.push({ ty, x: 30 + Math.random() * (W - 60), y: -24, hp: s[0], mh: s[0], v: s[1], d: s[2], ph: Math.random() * 6 });
}
function boom(x, y, n, c, sp) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = Math.random() * sp; M.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.4 + Math.random() * 0.4, c: c || (Math.random() < 0.5 ? '#ffcf5a' : '#ff7b39'), r: 2 + Math.random() * 3 }); } }
function dmg(x, y, rad, d) {
  for (const e of M.en) { const rr = rad + (e.ty === 'inf' ? 0 : 10); if ((e.x - x) ** 2 + (e.y - y) ** 2 < rr * rr && !e.dead) { e.hp -= d; if (e.hp <= 0) { e.dead = 1; M.k++; boom(e.x, e.y, e.ty === 'inf' ? 8 : 24, null, e.ty === 'inf' ? 60 : 150); if (e.ty !== 'inf') M.sh = Math.max(M.sh, 6); emit('mini:kill', e.ty); } } }
  M.en = M.en.filter(e => !e.dead);
}
function loop(now) {
  if (!M) return; const dt = Math.min(0.05, (now - M.last) / 1000); M.last = now; const line = H - 96;
  if (!M.end) {
    M.cd -= dt; M.air = Math.max(0, M.air - dt); M.sp -= dt;
    if (M.q > 0 && M.sp <= 0) { spawn(); M.q--; M.sp = Math.max(0.22, 1.1 - M.tot / 90) * (0.6 + Math.random() * 0.8); }
    for (const e of M.en) { e.ph += dt; e.y += e.v * dt; if (e.ty === 'heli') e.x += Math.sin(e.ph * 2) * 30 * dt; if (e.y > line) { e.dead = 1; M.hp -= e.d; M.sh = Math.max(M.sh, 7); boom(e.x, line, 12, '#ff5a3a', 90); emit('mini:hit'); } }
    M.en = M.en.filter(e => !e.dead);
    M.sup -= dt; if (M.sup <= 0 && M.en.length) { M.sup = 1.8 / (1 + M.A / 8); const t = M.en.reduce((a, b) => b.y > a.y ? b : a); M.tr.push({ x1: Math.random() * W, y1: H - 60, x2: t.x, y2: t.y, l: 0.06, c: '#9fd0ff' }); dmg(t.x, t.y, 8, 1); }
    if (M.hp <= 0) finish(false); else if (M.q === 0 && !M.en.length) finish(true);
  }
  for (const p of M.fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.l -= dt; } M.fx = M.fx.filter(p => p.l > 0);
  for (const t of M.tr) t.l -= dt; M.tr = M.tr.filter(t => t.l > 0); M.sh *= 0.88;
  draw(line); mhud(); requestAnimationFrame(loop);
}
function mhud() {
  $('#mhp').style.width = Math.max(0, M.hp) + '%'; $('#mleft').textContent = (M.q + M.en.length) + ' enemies left'; $('#mk').textContent = M.k + ' kills';
  const a = $('#air'); a.textContent = M.air > 0 ? 'Airstrike ' + Math.ceil(M.air) + 's' : M.armed ? 'Tap a target' : 'Airstrike ready'; a.className = 'btn ' + (M.air > 0 ? '' : 'ready'); a.disabled = M.air > 0;
}
function inf(e) { const { x, y } = e; cx.fillStyle = '#8c3a2c'; cx.fillRect(x - 4, y - 3, 8, 10); cx.fillStyle = '#3a2c22'; cx.beginPath(); cx.arc(x, y - 5, 4.5, 0, 7); cx.fill(); cx.strokeStyle = '#1b1410'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x + 5, y - 1); cx.lineTo(x + 5, y + 11); cx.stroke(); }
function veh(e) { const { x, y } = e; cx.fillStyle = '#2a201b'; cx.fillRect(x - 14, y - 17, 6, 34); cx.fillRect(x + 8, y - 17, 6, 34); cx.fillStyle = '#7a4634'; cx.fillRect(x - 10, y - 15, 20, 30); cx.fillStyle = '#93573f'; cx.beginPath(); cx.arc(x, y - 1, 7, 0, 7); cx.fill(); cx.strokeStyle = '#2a201b'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x, y + 22); cx.stroke(); hb(e); }
function heli(e) { const { x, y } = e; cx.fillStyle = 'rgba(0,0,0,.25)'; cx.beginPath(); cx.ellipse(x + 14, y + 28, 10, 5, 0, 0, 7); cx.fill(); cx.strokeStyle = '#3a2c26'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(x, y - 6); cx.lineTo(x, y - 26); cx.stroke(); cx.fillStyle = '#6b3b30'; cx.beginPath(); cx.ellipse(x, y, 8, 13, 0, 0, 7); cx.fill(); cx.fillStyle = '#bfe0ff'; cx.beginPath(); cx.arc(x, y + 6, 4, 0, 7); cx.fill(); const a = e.ph * 25; cx.strokeStyle = 'rgba(30,20,20,.75)'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x + Math.cos(a) * 21, y + Math.sin(a) * 21); cx.lineTo(x - Math.cos(a) * 21, y - Math.sin(a) * 21); cx.stroke(); hb(e); }
function hb(e) { if (e.hp < e.mh) { cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillRect(e.x - 12, e.y - 26, 24, 4); cx.fillStyle = '#ff6a4a'; cx.fillRect(e.x - 12, e.y - 26, 24 * e.hp / e.mh, 4); } }
function draw(line) {
  cx.save(); cx.translate((Math.random() - 0.5) * M.sh, (Math.random() - 0.5) * M.sh);
  cx.fillStyle = '#4a5236'; cx.fillRect(-20, -20, W + 40, H + 40); cx.fillStyle = '#545c3d'; cx.fillRect(W * 0.42, -20, W * 0.16, H + 40);
  cx.fillStyle = '#3a412a'; for (const [x, y, r] of M.cr) { cx.beginPath(); cx.ellipse(x, y, r, r * 0.6, 0, 0, 7); cx.fill(); }
  for (const e of M.en) (e.ty === 'inf' ? inf : e.ty === 'veh' ? veh : heli)(e);
  for (let r = 0; r < 2; r++) for (let x = -13 * r; x < W; x += 26) { cx.fillStyle = r ? '#a8976c' : '#bcab7e'; cx.fillRect(x + 1, line + r * 12, 24, 11); }
  cx.fillStyle = '#2b3a20'; cx.fillRect(0, line + 24, W, H);
  const gx = W / 2, gy = H - 46, an = Math.atan2(M.ay - gy, M.ax - gx); cx.strokeStyle = '#1d2b3d'; cx.lineWidth = 7; cx.beginPath(); cx.moveTo(gx, gy); cx.lineTo(gx + Math.cos(an) * 34, gy + Math.sin(an) * 34); cx.stroke();
  cx.fillStyle = '#4a90e2'; cx.beginPath(); cx.arc(gx, gy, 16, 0, 7); cx.fill(); cx.fillStyle = '#2f5f99'; cx.beginPath(); cx.arc(gx, gy, 8, 0, 7); cx.fill();
  for (const t of M.tr) { cx.globalAlpha = Math.min(1, t.l * 12); cx.strokeStyle = t.c; cx.lineWidth = 2.5; cx.beginPath(); cx.moveTo(t.x1, t.y1); cx.lineTo(t.x2, t.y2); cx.stroke(); }
  for (const p of M.fx) { cx.globalAlpha = Math.min(1, p.l * 2); cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); }
  cx.globalAlpha = 1; if (M.armed) { cx.strokeStyle = '#f0c419'; cx.lineWidth = 2; cx.setLineDash([6, 6]); cx.strokeRect(10, 70, W - 20, line - 80); cx.setLineDash([]); }
  cx.restore();
}
function finish(w) {
  M.end = 1;
  const msg = ledResult(M, w, Math.max(0, M.hp) / 100, M.k);
  emit('mini:end', { won: w, kills: M.k });
  $('#mrh').textContent = w ? 'Victory' : 'Defeat'; $('#mrp').textContent = msg; $('#mres').hidden = false;
}

// Map action layer: unit tokens on regions, moving convoys/jets/ships, attack arrows,
// artillery flashes along fronts, explosions. Pure decoration over the simulation state.
// Reads: G.S.r[k] {o,p,comp?}, G.B [{side,from,to,t,dur,prog?}], G.moves [{side,kind,from,to,t,dur,units}]
import { G, WORLD, RG, NB, SEA_SET, HQ, MODE, compOf } from '../core/state.js';
import { on } from '../core/bus.js';
import { addLayer, addScreenLayer, seaCurve, toScreen } from './mapview.js';

const W = WORLD.w;
// [body, outline, detail] per side
const BLUE = ['#dcecff', '#0b1f33', '#74a8e2'], RED = ['#ffdcd3', '#3d0f09', '#e98470'], RGB = { b: '74,144,226', r: '224,81,59' };
const FC = { A: BLUE, E: RED, N: ['#dfe3d3', '#242a1f', '#9aa088'] };
const FIRE = { b: '170,215,255', r: '255,176,120', n: '235,225,185' };
const fireCol = side => side === 'N' ? FIRE.n : (side === 'A') !== pact() ? FIRE.b : FIRE.r;
const pact = () => MODE.kit === 'pact';
const rnd = (a, b) => a + Math.random() * (b - a);

// ---- token slots: points inside each region around its label ----
const hit = document.createElement('canvas').getContext('2d');
const SLOTS = {};
for (const k in WORLD.regions) {
  const R = WORLD.regions[k], path = new Path2D();
  for (const poly of R.p) for (const ring of poly) { path.moveTo(ring[0], ring[1]); for (let i = 2; i < ring.length; i += 2) path.lineTo(ring[i], ring[i + 1]); path.closePath(); }
  const rad = Math.max(10, Math.min(70, Math.sqrt(R.a) * 0.45)), out = [];
  let seed = [...k].reduce((s, c) => s * 31 + c.charCodeAt(0), 7);
  const sr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let tries = 0; out.length < 12 && tries < 400; tries++) {
    const a = sr() * 6.283, d = rad * (0.35 + 0.65 * Math.sqrt(sr())), x = R.lx + Math.cos(a) * d, y = R.ly + Math.sin(a) * d;
    if (hit.isPointInPath(path, x, y, 'evenodd') && out.every(p => Math.hypot(p[0] - x, p[1] - y) > rad * 0.22)) out.push([x, y, sr() * 6.283]);
  }
  SLOTS[k] = out;
}

// Composition to show: allied regions use their real units; others a mix by strength and time.
const ORDER = ['drone', 'heli', 'arty', 'tank', 'inf'], PW = { inf: 1, tank: 6, arty: 10, heli: 15, drone: 32 };
function tokens(k) {
  const r = G.S.r[k], n = Math.max(1, Math.min(10, Math.round(r.p / 5)));
  const comp = compOf(k);
  const tot = ORDER.reduce((s, u) => s + (comp[u] || 0) * PW[u], 0) || 1, list = [];
  for (const u of ORDER) { const c = Math.round((comp[u] || 0) * PW[u] / tot * n); for (let i = 0; i < c && list.length < n; i++) list.push(u); }
  while (list.length < n) list.push('inf');
  return list;
}

// Facing per region: toward the nearest hostile neighbor (cached, refreshed each second).
const FACE = {}; let faceT = 0;
function refreshFacing() {
  for (const k in RG) {
    const o = G.S.r[k].o; let best = null, bd = 1e9;
    for (const n of NB[k]) { const on2 = G.S.r[n].o; if (on2 === o || (o === 'N' && on2 !== 'E') || (on2 === 'N' && o !== 'E')) continue; const d = Math.hypot(RG[n][1] - RG[k][1], RG[n][2] - RG[k][2]); if (d < bd && d < W / 2) { bd = d; best = n; } }
    FACE[k] = best ? Math.atan2(RG[best][2] - RG[k][2], RG[best][1] - RG[k][1]) : null;
  }
}

// ---- sprites: top-down silhouettes pre-rendered to bitmaps (drawn in world space, s = 1 screen pixel) ----
const SB = 36, SS = 4, SPR = {};
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const poly = (g, p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); };
const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
function drawUnit(g, u, lt, dk, md) {
  g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = 1; g.fillStyle = lt; g.strokeStyle = dk;
  const fs = () => { g.fill(); g.stroke(); };
  if (u === 'inf') {
    for (const [dx, dy] of [[-3.2, -2.4], [2.4, -3], [0.2, 3]]) { g.fillStyle = dk; dot(g, dx, dy, 2.7); g.fillStyle = lt; dot(g, dx, dy, 1.9); g.fillStyle = md; dot(g, dx + 0.3, dy, 1); g.lineWidth = 0.8; g.beginPath(); g.moveTo(dx + 0.6, dy + 1.5); g.lineTo(dx + 3.2, dy + 1.1); g.stroke(); }
  } else if (u === 'tank') { // main battle tank: tracks, hull, angular turret, long gun
    g.fillStyle = dk; rr(g, -7, -4.8, 14, 2.6, 1); g.fill(); rr(g, -7, 2.2, 14, 2.6, 1); g.fill();
    g.fillStyle = lt; poly(g, [-6.4, -3.3, 5.2, -3.3, 6.6, -2, 6.6, 2, 5.2, 3.3, -6.4, 3.3]); fs();
    g.fillStyle = dk; g.fillRect(-6, -1.6, 1.4, 3.2);
    g.fillStyle = dk; g.fillRect(2.6, -0.65, 7.6, 1.3); g.fillRect(6.4, -1, 1.8, 2);
    g.fillStyle = md; g.lineWidth = 0.8; poly(g, [-3.8, -2.4, 0.8, -2.7, 3.2, -1.2, 3.2, 1.2, 0.8, 2.7, -3.8, 2.4]); fs();
    g.fillStyle = dk; dot(g, -1.2, -1, 0.75); g.fillRect(-2.4, 0.7, 1.6, 0.9);
  } else if (u === 'arty') { // wheeled rocket launcher, box raised and slewed
    g.fillStyle = dk; for (const wx of [-5.6, -2.6, 3.2]) { g.fillRect(wx, -4.3, 2.2, 1.5); g.fillRect(wx, 2.8, 2.2, 1.5); }
    g.fillStyle = lt; rr(g, -6.8, -3.1, 13.6, 6.2, 1); fs();
    g.fillStyle = md; g.lineWidth = 0.8; rr(g, 3.2, -2.7, 3.2, 5.4, 0.9); fs(); g.fillStyle = dk; g.fillRect(5.2, -1.9, 0.8, 3.8);
    g.save(); g.translate(-1.6, 0); g.rotate(-0.42); g.fillStyle = md; rr(g, -4.6, -2.5, 9.4, 5, 0.6); fs();
    g.fillStyle = dk; for (const ty of [-1.5, 0, 1.5]) dot(g, 4, ty, 0.6); g.lineWidth = 0.5; g.beginPath(); for (const ty of [-0.75, 0.75]) { g.moveTo(-4.2, ty); g.lineTo(3, ty); } g.stroke(); g.restore();
  } else if (u === 'heli') { // attack helicopter (rotor drawn live)
    poly(g, [-2.5, -0.9, -10.4, -0.45, -10.4, 0.45, -2.5, 0.9]); fs();
    g.fillStyle = dk; g.fillRect(-11, -2.2, 0.9, 3.2); g.fillStyle = lt; g.lineWidth = 0.7; rr(g, -9.2, -2, 1.3, 4, 0.4); fs();
    g.fillStyle = md; rr(g, -1.4, -4.6, 2.2, 9.2, 0.6); fs(); g.fillStyle = dk; g.fillRect(-1, -4.9, 1.6, 0.9); g.fillRect(-1, 4, 1.6, 0.9);
    g.fillStyle = lt; g.lineWidth = 1; g.beginPath(); g.ellipse(0.6, 0, 4.8, 2.3, 0, 0, 7); fs();
    g.fillStyle = dk; g.beginPath(); g.ellipse(3.2, 0, 1.7, 1.25, 0, 0, 7); g.fill();
  } else if (u === 'drone') { // long-endurance UAV: slender body, long straight wings, V-tail
    g.lineWidth = 0.9; poly(g, [0.2, -9, 1.9, -9, 2.5, 0, 1.9, 9, 0.2, 9, -0.5, 0]); fs();
    g.strokeStyle = dk; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-4.4, 0); g.lineTo(-7, -3); g.moveTo(-4.4, 0); g.lineTo(-7, 3); g.stroke();
    g.strokeStyle = md; g.lineWidth = 1.3; g.stroke(); g.strokeStyle = dk; g.lineWidth = 0.9;
    poly(g, [6.6, 0, 5, -1.25, -4.6, -0.85, -5.8, 0, -4.6, 0.85, 5, 1.25]); fs();
    g.fillStyle = dk; dot(g, 4.6, 0, 0.85); g.fillRect(-6.6, -1.4, 0.7, 2.8);
  } else if (u === 'truck') { // canvas-top supply truck
    g.fillStyle = dk; for (const wx of [-5, -2.4, 3]) { g.fillRect(wx, -3.7, 2, 1.4); g.fillRect(wx, 2.3, 2, 1.4); }
    g.fillStyle = md; g.lineWidth = 0.9; rr(g, -6.4, -2.7, 8.6, 5.4, 0.8); fs();
    g.lineWidth = 0.5; g.beginPath(); for (const bx of [-4.4, -2.4, -0.4]) { g.moveTo(bx, -2.4); g.lineTo(bx, 2.4); } g.stroke();
    g.fillStyle = lt; g.lineWidth = 0.9; rr(g, 2.6, -2.4, 3.8, 4.8, 0.9); fs(); g.fillStyle = dk; g.fillRect(4.8, -1.6, 0.8, 3.2);
  } else if (u === 'jet') {
    poly(g, [8, 0, 3, -1.4, -1.5, -2, -5, -7.2, -6.4, -7.2, -4.2, -1.6, -6.8, -1.2, -8.2, -3.4, -9, -3.4, -8.4, 0, -9, 3.4, -8.2, 3.4, -6.8, 1.2, -4.2, 1.6, -6.4, 7.2, -5, 7.2, -1.5, 2, 3, 1.4]); fs();
    g.fillStyle = dk; g.beginPath(); g.ellipse(3, 0, 2.1, 0.8, 0, 0, 7); g.fill();
    g.fillStyle = md; g.fillRect(-7.6, -0.8, 2.2, 1.6);
  } else if (u === 'ship') { // warship: pointed bow, superstructure, forward gun
    poly(g, [9.6, 0, 5.4, -2.9, -7.4, -2.9, -8.6, -1.6, -8.6, 1.6, -7.4, 2.9, 5.4, 2.9]); fs();
    g.fillStyle = md; g.lineWidth = 0.6; rr(g, -5.2, -1.7, 7.2, 3.4, 0.6); fs();
    g.fillStyle = dk; g.fillRect(-3, -1.1, 2.8, 2.2); dot(g, 4.4, 0, 1); g.fillRect(4.4, -0.35, 2.6, 0.7); dot(g, -6.6, 0, 0.7);
  } else if (u === 'chute') {
    g.fillStyle = '#eef1e6'; g.strokeStyle = dk; g.lineWidth = 0.6; g.beginPath(); g.arc(0, -4, 4.4, Math.PI, 0); g.closePath(); fs();
    g.strokeStyle = '#eef1e6'; g.beginPath(); g.moveTo(-4.2, -4); g.lineTo(0, 1.2); g.lineTo(4.2, -4); g.moveTo(0, -4); g.lineTo(0, 1.2); g.stroke();
    g.fillStyle = dk; dot(g, 0, 1.8, 2.2); g.fillStyle = lt; dot(g, 0, 1.8, 1.5);
  }
}
function bmp(u, side) {
  const c3 = FC[side], key = u + c3[0]; let c = SPR[key]; if (c) return c;
  c = SPR[key] = document.createElement('canvas'); c.width = c.height = SB * SS;
  const g = c.getContext('2d'); g.setTransform(SS, 0, 0, SS, SB * SS / 2, SB * SS / 2); drawUnit(g, u, c3[0], c3[1], c3[2]); return c;
}
function shadowOf(u) {
  const key = '#' + u; let c = SPR[key]; if (c) return c;
  c = SPR[key] = document.createElement('canvas'); c.width = c.height = SB * SS;
  const g = c.getContext('2d'); g.drawImage(bmp(u, 'N'), 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); return c;
}
const AIR = { heli: 1, drone: 1, jet: 1, chute: 1 };
function sprite(cx, u, x, y, ang, s, side, t) {
  const o = (AIR[u] ? 3.4 : 1.1) * s, h = SB / 2;
  cx.save(); cx.translate(x + o * 0.8, y + o * 1.2); cx.rotate(ang); cx.scale(s, s); cx.globalAlpha = AIR[u] ? 0.28 : 0.5; cx.drawImage(shadowOf(u), -h, -h, SB, SB); cx.restore();
  cx.save(); cx.translate(x, y); cx.rotate(ang); cx.scale(s, s);
  if (u === 'ship') { // wake
    cx.strokeStyle = 'rgba(225,245,250,.4)'; cx.lineWidth = 0.9; cx.lineCap = 'round'; cx.beginPath();
    cx.moveTo(6, -2.6); cx.lineTo(-17, -7.5); cx.moveTo(6, 2.6); cx.lineTo(-17, 7.5); cx.stroke();
    cx.strokeStyle = 'rgba(225,245,250,.22)'; cx.lineWidth = 2.6; cx.beginPath(); cx.moveTo(-9, 0); cx.lineTo(-19 - Math.sin(t * 3 + x) * 1.5, 0); cx.stroke();
  }
  cx.drawImage(bmp(u, side), -h, -h, SB, SB);
  if (u === 'heli') { // rotor blur
    const a = t * 31; cx.fillStyle = 'rgba(235,242,245,.16)'; cx.beginPath(); cx.arc(0.4, 0, 7.6, 0, 7); cx.fill();
    cx.strokeStyle = 'rgba(240,246,248,.75)'; cx.lineWidth = 0.9; cx.beginPath();
    for (const b of [a, a + 1.5708]) { cx.moveTo(0.4 + Math.cos(b) * 7.6, Math.sin(b) * 7.6); cx.lineTo(0.4 - Math.cos(b) * 7.6, -Math.sin(b) * 7.6); }
    cx.stroke(); cx.fillStyle = FC[side][1]; cx.beginPath(); cx.arc(0.4, 0, 0.9, 0, 7); cx.fill();
  }
  cx.restore();
}

// ---- particles: flashes, smoke, dust, sparks, shells, impact rings (world coords, sizes in screen px) ----
const PT = [];
const MAXP = 420;
const GLOW = {};
function glow(c, hot) { // cached soft radial bitmap
  const key = c + (hot ? 'h' : ''); let cv = GLOW[key]; if (cv) return cv;
  cv = GLOW[key] = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (hot) { gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.38, `rgba(${c},.9)`); gr.addColorStop(1, `rgba(${c},0)`); }
  else { gr.addColorStop(0, `rgba(${c},.95)`); gr.addColorStop(0.55, `rgba(${c},.55)`); gr.addColorStop(1, `rgba(${c},0)`); }
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return cv;
}
const SMOKE = ['62,60,56', '88,84,78', '40,38,36'], DUST = '176,156,118';
function boom(x, y, size = 1, col) {
  if (PT.length > MAXP) PT.splice(0, PT.length - MAXP);
  PT.push({ k: 'flash', x, y, l: 0.35, m: 0.35, r: 9 * size, c: col || '255,196,84' });
  if (size > 0.6) PT.push({ k: 'ring', x, y, l: 0.5, m: 0.5, r: 15 * size, c: col || '255,226,170' });
  for (let i = 0; i < 3 + size * 3; i++) PT.push({ k: 'smoke', x: x + rnd(-3, 3) * size, y: y + rnd(-3, 3) * size, vx: rnd(-4, 4), vy: rnd(-8, -2), l: rnd(0.8, 1.6), m: 1.6, r: rnd(3, 6) * size, c: SMOKE[i % 3] });
  for (let i = 0; i < 4 * size; i++) { const a = rnd(0, 6.28), v = rnd(20, 60) * size; PT.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: rnd(0.2, 0.5), m: 0.5, r: 1.6 }); }
}
// muzzle flash at the gun, shell arcing to the target; size > 0 bursts on impact
function fire(x1, y1, x2, y2, col, size = 0) {
  const l = rnd(0.35, 0.6);
  PT.push({ k: 'flash', x: x1, y: y1, l: 0.16, m: 0.16, r: 5, c: '255,214,120' });
  PT.push({ k: 'shell', x: x1, y: y1, x2, y2, l, m: l, c: col, h: Math.hypot(x2 - x1, y2 - y1) * 0.28, size });
}
function dust(x, y) { PT.push({ k: 'smoke', x, y, vx: rnd(-3, 3), vy: rnd(-4, 0), l: rnd(0.6, 1.1), m: 1.1, r: rnd(1.6, 2.8), c: DUST }); }
// world-unit distance worth one screen pixel, set each frame
let PX = 1, DT = 0;
function drawParticles(cx, dt) {
  const hits = []; cx.lineCap = 'round';
  for (const p of PT) {
    p.l -= dt; if (p.vx !== undefined) { p.x += p.vx * dt * PX; p.y += p.vy * dt * PX; }
    const a = Math.max(0, p.l / p.m);
    if (p.k === 'flash') { const r = p.r * PX * (1.4 - a * 0.6); cx.globalAlpha = a; cx.drawImage(glow(p.c, 1), p.x - r, p.y - r, r * 2, r * 2); }
    else if (p.k === 'smoke') { const r = p.r * PX * (2.2 - a * 1.1); cx.globalAlpha = a * 0.6; cx.drawImage(glow(p.c, 0), p.x - r, p.y - r, r * 2, r * 2); }
    else if (p.k === 'spark') { cx.globalAlpha = a; cx.fillStyle = '#ffcf5e'; cx.fillRect(p.x, p.y, p.r * PX, p.r * PX); }
    else if (p.k === 'ring') { cx.globalAlpha = a * 0.75; cx.strokeStyle = `rgb(${p.c})`; cx.lineWidth = (0.8 + 1.6 * a) * PX; cx.beginPath(); cx.arc(p.x, p.y, (3 + p.r * (1 - a)) * PX, 0, 7); cx.stroke(); }
    else if (p.k === 'shell') {
      const s1 = 1 - a, s0 = Math.max(0, s1 - 0.16), at = s => [p.x + (p.x2 - p.x) * s, p.y + (p.y2 - p.y) * s - Math.sin(Math.PI * s) * p.h];
      const [ax, ay] = at(s0), [bx, by] = at(s1), r = 2.6 * PX;
      cx.globalAlpha = 0.9; cx.strokeStyle = `rgb(${p.c})`; cx.lineWidth = 1.4 * PX; cx.beginPath(); cx.moveTo(ax, ay); cx.lineTo(bx, by); cx.stroke();
      cx.globalAlpha = 1; cx.drawImage(glow(p.c, 1), bx - r, by - r, r * 2, r * 2);
      if (p.l <= 0) hits.push(p);
    }
  }
  cx.globalAlpha = 1;
  for (let i = PT.length - 1; i >= 0; i--) if (PT[i].l <= 0) PT.splice(i, 1);
  for (const p of hits) { if (p.size) boom(p.x2, p.y2, p.size); else PT.push({ k: 'flash', x: p.x2, y: p.y2, l: 0.2, m: 0.2, r: 5, c: p.c }); }
}

// ---- fronts: random points along hostile borders for ambient artillery ----
const BORD = {};
for (const key in WORLD.borders) {
  const pts = []; for (const l of WORLD.borders[key]) for (let i = 0; i < l.length; i += 2) pts.push([l[i], l[i + 1]]);
  BORD[key] = pts;
}
const borderPts = (a, b) => BORD[a + '|' + b] || BORD[b + '|' + a];
const isSea = (a, b) => SEA_SET.has(a + '|' + b) || SEA_SET.has(b + '|' + a);
function hostilePairs() {
  const out = [];
  for (const key in BORD) { const [a, b] = key.split('|'), oa = G.S.r[a].o, ob = G.S.r[b].o; if ((oa === 'A' && ob === 'E') || (oa === 'E' && ob === 'A') || (oa === 'E' && ob === 'N') || (oa === 'N' && ob === 'E')) out.push([a, b, oa === 'N' || ob === 'N']); }
  return out;
}

// ---- moving things ----
const curve = (x1, y1, x2, y2, bend = 0.18) => { const mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend; return s => [(1 - s) ** 2 * x1 + 2 * (1 - s) * s * mx + s * s * x2, (1 - s) ** 2 * y1 + 2 * (1 - s) * s * my + s * s * y2]; };
const JETS = [];
function spawnJet(side, from, to, kind = 'jet') {
  const [, x1, y1] = RG[from], [, x2, y2] = RG[to]; if (Math.abs(x2 - x1) > W / 2) return;
  JETS.push({ side, kind, P: curve(x1, y1, x2, y2, rnd(-0.25, 0.25)), s: 0, v: 1 / rnd(2.2, 3.5), trail: [], drop: kind === 'strike' });
}
function moveDraw(cx, m, PXs, t) {
  const [, x1, y1] = RG[m.from], [, x2, y2] = RG[m.to]; if (Math.abs(x2 - x1) > W / 2) return;
  const P = curve(x1, y1, x2, y2, isSea(m.from, m.to) ? 0.2 : 0.08), prog = Math.max(0, Math.min(1, 1 - m.t / m.dur));
  if (m.kind === 'bomber' || m.kind === 'para') {
    const [x, y] = P(prog), [px, py] = P(Math.max(0, prog - 0.02));
    sprite(cx, 'jet', x, y, Math.atan2(y - py, x - px), PXs * 1.5, m.side, t);
    if (m.kind === 'para' && prog > 0.75) for (let i = 0; i < 4; i++) { const [cxx, cyy] = P(0.75 + i * 0.05); if (0.75 + i * 0.05 < prog) sprite(cx, 'chute', cxx + Math.sin(t * 2 + i) * 2 * PXs, cyy + 8 * PXs, 0, PXs * 1.3, m.side, t); }
    return;
  }
  // ground convoy: road dashes + a column of vehicles behind the head
  const rc = (m.side === 'A') !== pact() ? RGB.b : RGB.r;
  cx.lineCap = 'round'; cx.beginPath();
  for (let i = 0; i <= 16; i++) { const [x, y] = P(i / 16); i ? cx.lineTo(x, y) : cx.moveTo(x, y); }
  cx.strokeStyle = 'rgba(6,10,12,.45)'; cx.lineWidth = 3.6 * PXs; cx.stroke();
  cx.strokeStyle = `rgba(${rc},.6)`; cx.lineWidth = 1.6 * PXs; cx.setLineDash([3 * PXs, 4 * PXs]); cx.lineDashOffset = -t * 14 * PXs; cx.stroke(); cx.setLineDash([]);
  const u = m.units || {}, col = [];
  for (const k of ['tank', 'arty', 'inf']) for (let i = 0; i < Math.min(3, Math.ceil((u[k] || 0) / (k === 'inf' ? 6 : 1))); i++) col.push(k === 'inf' ? 'truck' : k);
  if (!col.length) col.push('truck', 'tank', 'truck');
  const sea = isSea(m.from, m.to);
  col.slice(0, 6).forEach((k, i) => { const s = prog - i * 0.035; if (s < 0) return; const [x, y] = P(s), [px, py] = P(Math.max(0, s - 0.01)); if (!sea && Math.random() < DT * 5) dust(px + rnd(-2, 2) * PXs, py + rnd(-2, 2) * PXs); sprite(cx, sea ? 'ship' : k, x, y, Math.atan2(y - py, x - px), PXs * 1.1, m.side, t); });
  if (u.heli) { const [x, y] = P(Math.min(1, prog + 0.04)); sprite(cx, 'heli', x, y - 6 * PXs, 0, PXs * 1.1, m.side, t); }
}

let ambT = 0, jetT = 2, last = 0;
export function initFx() {
  addLayer((cx, V) => {
    const t = V.t, dt = V.dt, z = V.z; PX = 1 / z; DT = dt; FC.A = pact() ? RED : BLUE; FC.E = pact() ? BLUE : RED;
    if (t - faceT > 1 || !faceT) { refreshFacing(); faceT = t; }
    const view = [V.cam.x - 40, V.cam.y - 40, V.cam.x + V.cw / z + 40, V.cam.y + V.ch / z + 40];
    const inView = (x, y) => x > view[0] && y > view[1] && x < view[2] && y < view[3];
    // ships on calm sea lanes between friendly regions
    for (const [a, b] of WORLD.sea) {
      const oa = G.S.r[a].o, ob = G.S.r[b].o; if (oa !== ob || oa === 'N') continue;
      for (const c of seaCurve(a, b)) {
        const s = (Math.sin(t * 0.08 + a.length * 3 + b.charCodeAt(0)) + 1) / 2, P = qp(c), [x, y] = P(s), [px, py] = P(s + 0.01);
        if (inView(x, y)) sprite(cx, 'ship', x, y, Math.atan2(py - y, px - x), PX * 1.1, oa, t);
      }
    }
    // unit tokens on every region
    const scale = Math.min(1.7, Math.max(0.85, z * 1.9)), dens = Math.min(1, 0.6 + z * 0.8);
    for (const k in SLOTS) {
      const [, lx, ly] = RG[k]; if (!inView(lx, ly)) continue;
      const r = G.S.r[k], list = tokens(k), face = FACE[k], slots = SLOTS[k], n = Math.max(1, Math.round(list.length * dens));
      for (let i = 0; i < Math.min(n, slots.length); i++) {
        const [x, y, a0] = slots[i], u = list[i], bob = Math.sin(t * 2 + i * 1.7) * 0.6 * PX, air = u === 'heli' || u === 'drone';
        const lean = face == null ? 0 : 1.5 * PX, ang = face == null ? a0 : face;
        const ax = x + (face == null ? 0 : Math.cos(face) * lean) + (air ? Math.cos(t * 0.7 + i) * 3 * PX : 0), ay = y + (face == null ? 0 : Math.sin(face) * lean) + bob + (air ? Math.sin(t * 0.7 + i) * 3 * PX : 0);
        sprite(cx, u, ax, ay, ang, PX * scale, r.o, t);
      }
    }
    // battles: arrows + fire exchanged over the target
    for (const b of G.B) {
      if (!b.from) continue; arrow(cx, V, b);
      const [, tx, ty] = RG[b.to], [, fx, fy] = RG[b.from]; if (Math.abs(tx - fx) > W / 2 || !inView(tx, ty)) continue;
      if (Math.random() < dt * 7) { const ex = tx + rnd(-18, 18), ey = ty + rnd(-14, 14); boom(ex, ey, rnd(0.5, 1.1)); }
      if (Math.random() < dt * 14) { const s = rnd(0.45, 0.7); fire(fx + (tx - fx) * s + rnd(-8, 8), fy + (ty - fy) * s + rnd(-8, 8), tx + rnd(-12, 12), ty + rnd(-12, 12), fireCol(b.side)); }
    }
    // ambient artillery along every active front
    ambT -= dt;
    if (ambT <= 0) {
      ambT = 0.12; const hp = hostilePairs();
      for (const [a, b, quiet] of hp) if (Math.random() < (quiet ? 0.08 : 0.35)) { const pts = borderPts(a, b), p = pts[Math.floor(Math.random() * pts.length)]; if (!p || !inView(p[0], p[1])) continue;
        const sw = Math.random() < 0.5, src = sw ? b : a, dst = sw ? a : b, toward = (k, d) => { const dx = RG[k][1] - p[0], dy = RG[k][2] - p[1], l = Math.hypot(dx, dy) || 1, q = Math.min(l * 0.6, d); return [p[0] + dx / l * q + rnd(-5, 5), p[1] + dy / l * q + rnd(-5, 5)]; };
        const [gx, gy] = toward(src, rnd(14, 30)), [hx, hy] = toward(dst, rnd(3, 12));
        fire(gx, gy, hx, hy, fireCol(G.S.r[src].o), rnd(0.35, 0.8)); }
    }
    // jets patrolling toward fronts
    jetT -= dt;
    if (jetT <= 0) {
      jetT = rnd(1.2, 3);
      const fronts = []; for (const k in RG) if (FACE[k] != null && G.S.r[k].o !== 'N') fronts.push(k);
      const k = fronts[Math.floor(Math.random() * fronts.length)];
      if (k) { const tgt = NB[k].filter(n => G.S.r[n].o !== G.S.r[k].o && G.S.r[n].o !== 'N'); if (tgt.length) spawnJet(G.S.r[k].o, k, tgt[Math.floor(Math.random() * tgt.length)]); }
    }
    for (const j of JETS) {
      j.s += j.v * dt; const [x, y] = j.P(Math.min(1, j.s)), [px, py] = j.P(Math.max(0, j.s - 0.02));
      j.trail.push([x, y]); if (j.trail.length > 26) j.trail.shift();
      cx.lineCap = 'round'; cx.strokeStyle = '#eef4f8';
      for (let i = 1, n = j.trail.length; i < n; i++) { const f = i / n; cx.globalAlpha = f * f * 0.55; cx.lineWidth = (3.4 - 2.2 * f) * PX; cx.beginPath(); cx.moveTo(j.trail[i - 1][0], j.trail[i - 1][1]); cx.lineTo(j.trail[i][0], j.trail[i][1]); cx.stroke(); }
      cx.globalAlpha = 1;
      sprite(cx, 'jet', x, y, Math.atan2(y - py, x - px), PX * (j.kind === 'strike' ? 1.6 : 1.2), j.side, t);
      if (j.s >= 1 && !j.done) { j.done = 1; if (j.drop) for (let i = 0; i < 5; i++) boom(x + rnd(-14, 14), y + rnd(-10, 10), rnd(0.9, 1.5)); else boom(x, y, 0.5); }
    }
    for (let i = JETS.length - 1; i >= 0; i--) if (JETS[i].s >= 1) JETS.splice(i, 1);
    for (const m of G.moves || []) moveDraw(cx, m, PX, t);
    drawParticles(cx, dt);
  });
  // tug-of-war badge over battles (screen space)
  addScreenLayer((cx, V) => {
    for (const b of G.B) {
      if (b.prog == null) continue;
      const [sx, sy] = toScreen(RG[b.to][1], RG[b.to][2]), w = 50, h = 7, x = Math.round(sx - w / 2), y = Math.round(sy - 38);
      const pa = Math.max(0, Math.min(1, b.side === 'A' ? b.prog : 1 - b.prog)), mx = x + w * pa;
      cx.fillStyle = 'rgba(0,0,0,.4)'; rr(cx, x - 3, y - 2, w + 6, h + 7, 5); cx.fill();
      cx.fillStyle = 'rgba(8,13,17,.94)'; cx.strokeStyle = 'rgba(255,255,255,.3)'; cx.lineWidth = 1; rr(cx, x - 3, y - 3, w + 6, h + 6, 5); cx.fill(); cx.stroke();
      cx.save(); rr(cx, x, y, w, h, 2.5); cx.clip();
      cx.fillStyle = pact() ? '#e0513b' : '#4a90e2'; cx.fillRect(x, y, w * pa, h); cx.fillStyle = pact() ? '#4a90e2' : '#e0513b'; cx.fillRect(mx, y, w * (1 - pa), h);
      cx.fillStyle = 'rgba(255,255,255,.22)'; cx.fillRect(x, y, w, h * 0.45); cx.fillStyle = 'rgba(0,0,0,.22)'; cx.fillRect(x, y + h - 1.5, w, 1.5);
      cx.restore();
      cx.fillStyle = 'rgba(255,255,255,.55)'; cx.fillRect(x + w / 2 - 0.5, y - 3, 1, 2.5); cx.fillRect(x + w / 2 - 0.5, y + h + 0.5, 1, 2.5);
      cx.fillStyle = '#fff'; cx.strokeStyle = '#080d11'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(mx, y - 2.5); cx.lineTo(mx + 3, y + h / 2); cx.lineTo(mx, y + h + 2.5); cx.lineTo(mx - 3, y + h / 2); cx.closePath(); cx.fill(); cx.stroke();
    }
  });
  on('capture', k => { const [, x, y] = RG[k]; for (let i = 0; i < 6; i++) boom(x + rnd(-20, 20), y + rnd(-15, 15), rnd(0.8, 1.4), '120,190,255'); });
  on('fall', k => { const [, x, y] = RG[k]; for (let i = 0; i < 6; i++) boom(x + rnd(-20, 20), y + rnd(-15, 15), rnd(0.8, 1.4)); });
  on('ability', e => { if (!e || !RG[e.k]) return; const src = NB[e.k].find(n => G.S.r[n].o === 'A') || HQ; spawnJet('A', src, e.k, 'strike'); if (e.type !== 'airstrike') spawnJet('A', src, e.k, 'strike'); });
  on('raid', e => { const k = e && e.k; if (!RG[k]) return; const src = NB[k].find(n => G.S.r[n].o === 'E'); if (src) spawnJet('E', src, k, 'strike'); });
}
const qp = c => s => [(1 - s) ** 2 * c[0] + 2 * (1 - s) * s * c[2] + s * s * c[4], (1 - s) ** 2 * c[1] + 2 * (1 - s) * s * c[3] + s * s * c[5]];

// Tapered military map arrow: narrow tail swelling to a broad head, gradient fill, flowing centre dashes.
function arrow(cx, V, b) {
  const [, x1, y1] = RG[b.from], [, x2, y2] = RG[b.to];
  if (Math.abs(x2 - x1) > W / 2) return;
  const z = V.z, prog = Math.max(0, Math.min(1, 1 - b.t / b.dur)), P = curve(x1, y1, x2, y2, 0.2);
  const end = 0.25 + 0.6 * prog, col = (b.side === 'A') !== pact() ? RGB.b : RGB.r, N = 16, L = [], R = [], C = [];
  let nx = 0, ny = 0, dx = 1, dy = 0;
  for (let i = 0; i <= N; i++) {
    const s = end * i / N, [x, y] = P(s), [qx, qy] = P(s + 0.01), l = Math.hypot(qx - x, qy - y) || 1, hw = (1.4 + 4.6 * (i / N) ** 1.5) / z;
    dx = (qx - x) / l; dy = (qy - y) / l; nx = -dy; ny = dx; C.push(x, y); L.push(x + nx * hw, y + ny * hw); R.push(x - nx * hw, y - ny * hw);
  }
  const hx = C[N * 2], hy = C[N * 2 + 1], hl = 17 / z, hwd = 11.5 / z, tx = hx + dx * hl, ty = hy + dy * hl;
  cx.beginPath();
  for (let i = 0; i < L.length; i += 2) cx.lineTo(L[i], L[i + 1]);
  cx.lineTo(hx + nx * hwd - dx * 3 / z, hy + ny * hwd - dy * 3 / z); cx.lineTo(tx, ty); cx.lineTo(hx - nx * hwd - dx * 3 / z, hy - ny * hwd - dy * 3 / z);
  for (let i = R.length - 2; i >= 0; i -= 2) cx.lineTo(R[i], R[i + 1]);
  cx.closePath();
  const g = cx.createLinearGradient(C[0], C[1], tx, ty); g.addColorStop(0, `rgba(${col},.12)`); g.addColorStop(0.55, `rgba(${col},.82)`); g.addColorStop(1, `rgba(${col},1)`);
  cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(5,9,12,.8)'; cx.lineWidth = 3 / z; cx.stroke();
  cx.fillStyle = g; cx.fill();
  cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 0.8 / z; cx.stroke();
  cx.lineCap = 'butt'; cx.setLineDash([5 / z, 7 / z]); cx.lineDashOffset = -V.t * 42 / z; cx.strokeStyle = 'rgba(255,255,255,.6)'; cx.lineWidth = 1.7 / z;
  cx.beginPath(); for (let i = 4; i < C.length; i += 2) cx.lineTo(C[i], C[i + 1]); cx.stroke(); cx.setLineDash([]);
}

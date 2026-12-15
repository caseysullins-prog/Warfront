// Map action layer: unit tokens on regions, moving convoys/jets/ships, attack arrows,
// artillery flashes along fronts, explosions. Pure decoration over the simulation state.
// Reads: G.S.r[k] {o,p,comp?}, G.B [{side,from,to,t,dur,prog?}], G.moves [{side,kind,from,to,t,dur,units}]
import { G, WORLD, RG, NB, SEA_SET, HQ, MODE, compOf } from '../core/state.js';
import { on } from '../core/bus.js';
import { addLayer, addScreenLayer, seaCurve, toScreen } from './mapview.js';

const W = WORLD.w;
const FC = { A: ['#d4e8ff', '#0f2740'], E: ['#ffd2c8', '#4a120b'], N: ['#e2e6d6', '#2a3024'] };
const BLUE = ['#d4e8ff', '#0f2740'], RED = ['#ffd2c8', '#4a120b'], RGB = { b: '74,144,226', r: '224,81,59' };
const pact = () => MODE.id === 'pact';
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

// ---- sprites (drawn in world space, s = 1 screen pixel) ----
function sprite(cx, u, x, y, ang, s, side, t) {
  const [lt, dk] = FC[side];
  cx.save(); cx.translate(x, y); cx.rotate(ang); cx.scale(s, s);
  cx.fillStyle = lt; cx.strokeStyle = dk; cx.lineWidth = 1.2;
  if (u === 'inf') { for (const [dx, dy] of [[-3, -2], [2, -3], [0, 3]]) { cx.beginPath(); cx.arc(dx, dy, 1.9, 0, 7); cx.fill(); cx.stroke(); } }
  else if (u === 'tank') { cx.fillRect(-5, -3.5, 10, 7); cx.strokeRect(-5, -3.5, 10, 7); cx.fillStyle = dk; cx.fillRect(-1.5, -1.5, 3, 3); cx.fillRect(0, -0.7, 7, 1.4); }
  else if (u === 'arty') { cx.fillRect(-5, -3, 8, 6); cx.strokeRect(-5, -3, 8, 6); cx.strokeStyle = dk; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(8, -3); cx.stroke(); }
  else if (u === 'heli') { cx.beginPath(); cx.ellipse(0, 0, 4.5, 2.4, 0, 0, 7); cx.fill(); cx.stroke(); cx.fillRect(-9, -0.6, 5, 1.2); const a = t * 25; cx.strokeStyle = 'rgba(230,240,240,.8)'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7); cx.lineTo(-Math.cos(a) * 7, -Math.sin(a) * 7); cx.stroke(); }
  else if (u === 'drone') { cx.beginPath(); cx.moveTo(5, 0); cx.lineTo(-3, -6); cx.lineTo(-1, 0); cx.lineTo(-3, 6); cx.closePath(); cx.fill(); cx.stroke(); }
  else if (u === 'truck') { cx.fillRect(-5, -2.5, 10, 5); cx.strokeRect(-5, -2.5, 10, 5); cx.fillStyle = dk; cx.fillRect(3, -2.5, 2, 5); }
  else if (u === 'jet') { cx.beginPath(); cx.moveTo(7, 0); cx.lineTo(-2, -2); cx.lineTo(-5, -7); cx.lineTo(-6, -7); cx.lineTo(-4, -1.5); cx.lineTo(-7, -1); cx.lineTo(-8, -3); cx.lineTo(-8, 3); cx.lineTo(-7, 1); cx.lineTo(-4, 1.5); cx.lineTo(-6, 7); cx.lineTo(-5, 7); cx.lineTo(-2, 2); cx.closePath(); cx.fill(); cx.stroke(); }
  else if (u === 'ship') { cx.beginPath(); cx.moveTo(8, 0); cx.lineTo(4, -3); cx.lineTo(-7, -3); cx.lineTo(-7, 3); cx.lineTo(4, 3); cx.closePath(); cx.fill(); cx.stroke(); cx.fillStyle = dk; cx.fillRect(-3, -1.5, 4, 3); }
  else if (u === 'chute') { cx.fillStyle = '#e8ecdf'; cx.beginPath(); cx.arc(0, -4, 4, Math.PI, 0); cx.fill(); cx.strokeStyle = '#e8ecdf'; cx.lineWidth = 0.6; cx.beginPath(); cx.moveTo(-4, -4); cx.lineTo(0, 1); cx.lineTo(4, -4); cx.stroke(); cx.fillStyle = lt; cx.beginPath(); cx.arc(0, 1.5, 1.6, 0, 7); cx.fill(); }
  cx.restore();
}

// ---- particles: flashes, smoke, tracers (world coords, sizes in screen px) ----
const PT = [];
const MAXP = 420;
function boom(x, y, size = 1, col) {
  if (PT.length > MAXP) PT.splice(0, PT.length - MAXP);
  PT.push({ k: 'flash', x, y, l: 0.35, m: 0.35, r: 9 * size, c: col || '255,210,90' });
  for (let i = 0; i < 3 + size * 3; i++) PT.push({ k: 'smoke', x: x + rnd(-3, 3) * size, y: y + rnd(-3, 3) * size, vx: rnd(-4, 4), vy: rnd(-8, -2), l: rnd(0.8, 1.6), m: 1.6, r: rnd(3, 6) * size });
  for (let i = 0; i < 4 * size; i++) { const a = rnd(0, 6.28), v = rnd(20, 60) * size; PT.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: rnd(0.2, 0.5), m: 0.5, r: 1.6 }); }
}
function tracer(x1, y1, x2, y2, col) { PT.push({ k: 'tracer', x: x1, y: y1, x2, y2, l: 0.12, m: 0.12, c: col }); }
// world-unit distance worth one screen pixel, set each frame
let PX = 1;
function drawParticles(cx, dt) {
  for (const p of PT) {
    p.l -= dt; if (p.vx !== undefined) { p.x += p.vx * dt * PX; p.y += p.vy * dt * PX; }
    const a = Math.max(0, p.l / p.m);
    if (p.k === 'flash') { const r = p.r * PX * (1.4 - a * 0.6); const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, `rgba(255,255,220,${a})`); g.addColorStop(0.4, `rgba(${p.c},${a * 0.9})`); g.addColorStop(1, `rgba(${p.c},0)`); cx.fillStyle = g; cx.beginPath(); cx.arc(p.x, p.y, r, 0, 7); cx.fill(); }
    else if (p.k === 'smoke') { cx.fillStyle = `rgba(60,60,55,${a * 0.45})`; cx.beginPath(); cx.arc(p.x, p.y, p.r * PX * (2 - a), 0, 7); cx.fill(); }
    else if (p.k === 'spark') { cx.fillStyle = `rgba(255,200,80,${a})`; cx.fillRect(p.x, p.y, p.r * PX, p.r * PX); }
    else if (p.k === 'tracer') { cx.strokeStyle = `rgba(${p.c},${a / 0.12 * 0.9})`; cx.lineWidth = 1.3 * PX; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x2, p.y2); cx.stroke(); }
  }
  for (let i = PT.length - 1; i >= 0; i--) if (PT[i].l <= 0) PT.splice(i, 1);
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
  cx.strokeStyle = m.side === 'A' ? 'rgba(127,182,240,.35)' : 'rgba(255,143,122,.35)'; cx.lineWidth = 2 * PXs; cx.setLineDash([3 * PXs, 4 * PXs]); cx.beginPath();
  for (let i = 0; i <= 16; i++) { const [x, y] = P(i / 16); i ? cx.lineTo(x, y) : cx.moveTo(x, y); }
  cx.stroke(); cx.setLineDash([]);
  const u = m.units || {}, col = [];
  for (const k of ['tank', 'arty', 'inf']) for (let i = 0; i < Math.min(3, Math.ceil((u[k] || 0) / (k === 'inf' ? 6 : 1))); i++) col.push(k === 'inf' ? 'truck' : k);
  if (!col.length) col.push('truck', 'tank', 'truck');
  const sea = isSea(m.from, m.to);
  col.slice(0, 6).forEach((k, i) => { const s = prog - i * 0.035; if (s < 0) return; const [x, y] = P(s), [px, py] = P(Math.max(0, s - 0.01)); sprite(cx, sea ? 'ship' : k, x, y, Math.atan2(y - py, x - px), PXs * 1.1, m.side, t); });
  if (u.heli) { const [x, y] = P(Math.min(1, prog + 0.04)); sprite(cx, 'heli', x, y - 6 * PXs, 0, PXs * 1.1, m.side, t); }
}

let ambT = 0, jetT = 2, last = 0;
export function initFx() {
  addLayer((cx, V) => {
    const t = V.t, dt = V.dt, z = V.z; PX = 1 / z; FC.A = pact() ? RED : BLUE; FC.E = pact() ? BLUE : RED;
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
      if (Math.random() < dt * 14) { const s = rnd(0.45, 0.7); tracer(fx + (tx - fx) * s, fy + (ty - fy) * s, tx + rnd(-12, 12), ty + rnd(-12, 12), b.side === 'A' ? '160,210,255' : '255,170,120'); }
    }
    // ambient artillery along every active front
    ambT -= dt;
    if (ambT <= 0) {
      ambT = 0.12; const hp = hostilePairs();
      for (const [a, b, quiet] of hp) if (Math.random() < (quiet ? 0.08 : 0.35)) { const pts = borderPts(a, b), p = pts[Math.floor(Math.random() * pts.length)]; if (p && inView(p[0], p[1])) boom(p[0] + rnd(-6, 6), p[1] + rnd(-6, 6), rnd(0.35, 0.8)); }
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
      cx.strokeStyle = 'rgba(235,240,245,.35)'; cx.lineWidth = 1.4 * PX; cx.beginPath(); j.trail.forEach(([a, b], i) => i ? cx.lineTo(a, b) : cx.moveTo(a, b)); cx.stroke();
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
      const [sx, sy] = toScreen(RG[b.to][1], RG[b.to][2]), w = 44, x = sx - w / 2, y = sy - 34;
      const pa = b.side === 'A' ? b.prog : 1 - b.prog;
      cx.fillStyle = 'rgba(10,14,9,.85)'; cx.fillRect(x - 2, y - 2, w + 4, 9);
      cx.fillStyle = pact() ? '#e0513b' : '#4a90e2'; cx.fillRect(x, y, w * pa, 5); cx.fillStyle = pact() ? '#4a90e2' : '#e0513b'; cx.fillRect(x + w * pa, y, w * (1 - pa), 5);
    }
  });
  on('capture', k => { const [, x, y] = RG[k]; for (let i = 0; i < 6; i++) boom(x + rnd(-20, 20), y + rnd(-15, 15), rnd(0.8, 1.4), '120,190,255'); });
  on('fall', k => { const [, x, y] = RG[k]; for (let i = 0; i < 6; i++) boom(x + rnd(-20, 20), y + rnd(-15, 15), rnd(0.8, 1.4)); });
  on('ability', e => { if (!e || !RG[e.k]) return; const src = NB[e.k].find(n => G.S.r[n].o === 'A') || HQ; spawnJet('A', src, e.k, 'strike'); if (e.type !== 'airstrike') spawnJet('A', src, e.k, 'strike'); });
  on('raid', e => { const k = e && e.k; if (!RG[k]) return; const src = NB[k].find(n => G.S.r[n].o === 'E'); if (src) spawnJet('E', src, k, 'strike'); });
}
const qp = c => s => [(1 - s) ** 2 * c[0] + 2 * (1 - s) * s * c[2] + s * s * c[4], (1 - s) ** 2 * c[1] + 2 * (1 - s) * s * c[3] + s * s * c[5]];

function arrow(cx, V, b) {
  const [, x1, y1] = RG[b.from], [, x2, y2] = RG[b.to];
  if (Math.abs(x2 - x1) > W / 2) return;
  const z = V.z, prog = Math.max(0, Math.min(1, 1 - b.t / b.dur)), P = curve(x1, y1, x2, y2, 0.2);
  const end = 0.25 + 0.6 * prog, col = (b.side === 'A') !== pact() ? RGB.b : RGB.r;
  cx.lineCap = 'round'; cx.strokeStyle = 'rgba(10,14,9,.6)'; cx.lineWidth = 10 / z; cx.beginPath();
  for (let i = 0; i <= 20; i++) { const [x, y] = P(end * i / 20); i ? cx.lineTo(x, y) : cx.moveTo(x, y); }
  cx.stroke(); cx.strokeStyle = `rgba(${col},.9)`; cx.lineWidth = 7 / z; cx.stroke();
  const [hx, hy] = P(end), [px, py] = P(end - 0.03), a = Math.atan2(hy - py, hx - px), s = 15 / z;
  cx.fillStyle = `rgb(${col})`; cx.strokeStyle = 'rgba(10,14,9,.8)'; cx.lineWidth = 1.5 / z; cx.beginPath();
  cx.moveTo(hx + Math.cos(a) * s, hy + Math.sin(a) * s); cx.lineTo(hx + Math.cos(a + 2.4) * s, hy + Math.sin(a + 2.4) * s); cx.lineTo(hx + Math.cos(a - 2.4) * s, hy + Math.sin(a - 2.4) * s);
  cx.closePath(); cx.fill(); cx.stroke();
}

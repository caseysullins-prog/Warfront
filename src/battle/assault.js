// "Breakthrough": push up the field through 3 objectives (trench line, bunker, command post).
// Send squads up a lane from the staging area (reinforcement meter), capture zones while
// uncontested, survive counterattacks and beat the clock.
import { M, W, H, R, rr, cl, pick, UT, mk, laneX, laneOf, banner, call, mortar, sizeBg, paintGround, road, prop, craters, cx, bx } from './kit.js';
import { emit } from '../core/bus.js';

const OBJ = [
  { n: 'TRENCH LINE', s: 'Clear the trench and hold the zone' },
  { n: 'BUNKER', s: 'MG bunkers pin infantry. Use Javelins, armor or air' },
  { n: 'COMMAND POST', s: 'Take the command post to break their line' },
];
const COST = { rifle: 25, jav: 35, tank: 55 }, TL = 165, ZR = 62, LN = ['left', 'center', 'right'];
const ground = u => !UT[u.t].fly;

export const assault = {
  cards: ['rifle', 'jav', 'tank', 'him'],
  init(o) {
    const c = o.comp || { inf: o.A * 0.6, tank: o.A / 12 }, pool = { rifle: cl(Math.round(3 + (c.inf || 0) / 2), 4, 14), jav: cl(1 + Math.round((c.inf || 0) / 6), 2, 5), tank: cl(Math.round(c.tank || 0), o.A >= 12 ? 1 : 0, 5) };
    Object.assign(M, { pool, f0: pool.rifle + pool.jav + pool.tank, him: 1 + Math.min(2, Math.ceil(c.arty || 0)), met: 60, tl: TL, obj: 0, cap: 0, cst: '', el: 0, ca: 5, mt: 14, cw: [50, 100], cq: 0, hold: 1, sel: 'rifle' });
    M.cam = M.camT = camOf(0); M.under = under;
    M.onOverrun = () => { M.met = Math.max(0, M.met - 25); M.tl -= 4; M.hurt = 0.4; call('STAGING AREA HIT', '#ff6a4a'); emit('mini:hit', { d: 4, overrun: 1 }); };
    const D = o.D, inf = (n, y) => { for (let i = 0; i < n; i++) mk('E', 'inf', cl((i + 0.5) / n * W + rr(-14, 14), 14, W - 14), y + rr(-8, 8), { st: 1, cov: 1 }); };
    // garrisons, waiting at each objective
    inf(cl(Math.round(4 + D / 10), 4, 10), M.oy[0]); if (D > 50) mk('E', 'veh', laneX(pick([0, 2])), M.oy[0] - 30, { st: 1 });
    const nb = D > 45 ? [0, 2] : [pick([0, 1, 2])];
    for (const l of nb) mk('E', 'bunk', laneX(l), M.oy[1] - 8, { st: 1, hpx: 1 + D / 150 });
    inf(cl(Math.round(3 + D / 20), 3, 8), M.oy[1] + 12);
    mk('E', 'bunk', laneX(1), M.oy[2] - 8, { st: 1, hpx: 1.2 + D / 150 });
    for (let i = 0; i < 1 + (D > 40) + (D > 90); i++) mk('E', 'veh', laneX(i % 2 ? 2 : 0), M.oy[2] - 20, { st: 1 });
    inf(cl(Math.round(4 + D / 15), 4, 10), M.oy[2] + 14);
    banner('OBJECTIVE 1/3: ' + OBJ[0].n, OBJ[0].s, 2.4);
  },
  layout() {
    const L = M.line, S = M.S = Math.round(L * 0.62), B = M.B; M.oy = [0, 1, 2].map(k => (2 - k) * S + L * 0.3);
    sizeBg(H + 2 * S); paintGround(B); const h = M.wh;
    road(laneX(1) + rr(-20, 20), h + 10, laneX(1) + rr(-20, 20), -10, 46, B);
    for (let i = 0; i < 6 + h / 150; i++) { const x = R() < 0.5 ? rr(10, W * 0.36) : rr(W * 0.64, W - 10); prop(R() < 0.65 ? B.veg : B.alt || 'ruin', x, rr(10, h - 20), B); }
    craters(14, 0, h);
    // trench line: zigzag ditch with sandbag lip
    const ty = M.oy[0] + 10; bx.lineJoin = 'round';
    for (const [c, w, d] of [['#a8976c', 18, -3], ['#2a2418', 12, 0]]) { bx.strokeStyle = c; bx.lineWidth = w; bx.beginPath(); for (let x = -10, i = 0; x < W + 20; x += 34, i++) bx.lineTo(x, ty + d + (i % 2 ? 8 : -8)); bx.stroke(); }
    // wire before the trench
    bx.strokeStyle = 'rgba(30,30,26,.8)'; bx.lineWidth = 1.5; for (let x = 10; x < W; x += 22) { const y = ty + 46 + rr(-4, 4); bx.beginPath(); bx.moveTo(x - 6, y - 6); bx.lineTo(x + 6, y + 6); bx.moveTo(x + 6, y - 6); bx.lineTo(x - 6, y + 6); bx.stroke(); }
    // command post building and mast
    const px = W * 0.5, py = M.oy[2] - 62; bx.fillStyle = 'rgba(0,0,0,.35)'; bx.fillRect(px - 54, py - 18, 116, 50); bx.fillStyle = '#6b675b'; bx.fillRect(px - 60, py - 24, 116, 48); bx.fillStyle = '#4c493f'; bx.fillRect(px - 52, py - 16, 100, 32);
    bx.strokeStyle = '#2a2822'; bx.lineWidth = 2; bx.beginPath(); bx.moveTo(px + 40, py - 20); bx.lineTo(px + 40, py - 70); bx.stroke(); bx.beginPath(); bx.arc(px + 40, py - 70, 4, 0, 7); bx.stroke();
  },
  step(dt) {
    M.el += dt; M.tl -= dt; M.met = Math.min(100, M.met + dt * 10);
    const top = M.cam - 30, mv = M.u.filter(u => u.side === 'E' && !u.st).length;
    // counterattacks grow over time; two big pushes are announced
    if (M.cw.length && M.el >= M.cw[0]) { M.cw.shift(); M.cq = Math.round(5 + M.D / 15); M.cl = pick([0, 1, 2]); banner('COUNTERATTACK', 'Enemy push down the ' + LN[M.cl] + ' lane', 1.8); emit('mini:wave', { n: 0, of: 0 }); }
    if (M.cq > 0 && (M.cqt = (M.cqt || 0) - dt) <= 0) { M.cqt = 0.45; M.cq--; mk('E', M.cq === 0 && M.D > 20 ? 'veh' : 'inf', laneX(M.cl) + rr(-30, 30), top); }
    if ((M.ca -= dt) <= 0 && mv < 22) {
      M.ca = Math.max(1.6, 6 - M.el / 30 - M.D / 60) * rr(0.7, 1.3);
      const ty = ['inf', 'veh', 'heli'][R() < 0.12 * M.air ? 2 : R() < 0.22 * M.arm ? 1 : 0];
      mk('E', ty, cl(laneX(pick([0, 1, 2])) + rr(-34, 34), 12, W - 12), top, { hy: M.cam + rr(0.2, 0.45) * M.line });
    }
    if ((M.mt -= dt) <= 0) {
      M.mt = Math.max(7, rr(10, 15) - M.el / 40); const a = M.u.filter(u => u.side === 'A' && ground(u));
      if (a.length) { const t = pick(a); for (let i = 0; i < 2; i++) mortar(cl(t.x + rr(-36, 36), 20, W - 20), t.y + rr(-30, 20)); call('MORTARS INCOMING', '#ff6a4a'); emit('mini:mortar'); }
    }
    // capture: fills while you hold the zone uncontested (enemies inside stop it)
    const oy = M.oy[M.obj], inZ = u => ground(u) && Math.abs(u.y - oy) < ZR;
    const a = M.u.filter(u => u.side === 'A' && inZ(u)).length, e = M.u.filter(u => u.side === 'E' && inZ(u)).length;
    if (a && !e) M.cap = Math.min(1, M.cap + dt * (0.07 + 0.03 * Math.min(a, 4))); else if (e && !a) M.cap = Math.max(0, M.cap - dt * 0.04);
    M.cst = a && e ? 'CONTESTED' : a ? 'CAPTURING' : e ? 'ENEMY HELD' : 'UNCONTROLLED';
    if (M.cap >= 1) capture();
    if (M.obj === 3) { M.won = true; return; }
    if (M.tl <= 0) { M.tl = 0; M.why = 'Out of time'; M.won = false; return; }
    if (!M.pool.rifle && !M.pool.jav && !M.pool.tank && !M.u.some(u => u.side === 'A' && ground(u))) { M.why = 'Force exhausted'; M.won = false; }
  },
  // tap in the staging strip (below the line) sends the selected unit up that lane
  tap(x, y) {
    if (y - M.cam < M.line + 4) return false;
    const t = M.sel; if (!M.pool[t]) { call('NO ' + UT[t].n.toUpperCase() + ' LEFT', '#ff6a4a'); return true; }
    if (M.met < COST[t]) { call('REINFORCEMENTS NOT READY', '#ff6a4a'); return true; }
    M.met -= COST[t]; M.pool[t]--; send(t, laneOf(x));
    if (!M.pool[t]) M.sel = ['rifle', 'jav', 'tank'].find(k => M.pool[k]) || t;
    return true;
  },
  useHim() { if (M.him > 0) { M.him--; return true; } return false; },
  hud() {
    const s = Math.ceil(M.tl);
    return {
      wave: 'Objective ' + Math.min(3, M.obj + 1) + '/3', lbl: 'Time', bar: M.tl / TL * 100, left: Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'),
      badge: [Math.floor(M.met), 'Reinf', M.met / 100], go: null,
      card: k => k === 'him' ? { dis: !M.him, sm: 'x' + M.him } : { dis: !M.pool[k], sm: 'x' + M.pool[k] + ' · ' + COST[k], on: M.sel === k },
    };
  },
  result(w) {
    const f = (M.pool.rifle + M.pool.jav + M.pool.tank + M.u.filter(u => u.side === 'A' && ground(u)).length) / Math.max(1, M.f0);
    const hp = w ? cl(0.25 + 0.45 * f + 0.3 * Math.min(1, M.tl / 80), 0.2, 1) : cl(M.obj / 6 + f * 0.3, 0, 0.8), s = Math.ceil(M.tl);
    return { hp, stat: `Objectives ${M.obj}/3 · ${w ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' left' : M.why || 'Pushed back'} · force ${Math.round(f * 100)}% · ${M.k} kills` };
  },
};

const camOf = k => (2 - k) * M.S;
function send(t, l) { mk('A', t, cl(laneX(l) + rr(-24, 24), 12, W - 12), M.cam + M.line + 14, { gy: M.oy[M.obj] + rr(-36, 30) }); emit('mini:deploy', t); }
function capture() {
  const k = M.obj++; M.cap = 0; M.tl += 20; M.met = Math.min(100, M.met + 30); emit('mini:capture', { n: M.obj }); emit('mini:streak', { n: 0, t: OBJ[k].n });
  banner(OBJ[k].n + ' SECURED', M.obj < 3 ? '+20 s. Push on to the ' + OBJ[M.obj].n.toLowerCase() : 'Their line is broken', 2);
  if (M.obj === 3) return;
  M.camT = camOf(M.obj); for (const u of M.u) if (u.side === 'A' && ground(u)) u.gy = M.oy[M.obj] + rr(-36, 30);
  banner('OBJECTIVE ' + (M.obj + 1) + '/3: ' + OBJ[M.obj].n, OBJ[M.obj].s, 2.4);
}
function under() {
  for (let k = 0; k < 3; k++) { // captured objectives fly your flag
    const y = M.oy[k]; if (k >= M.obj) continue; cx.strokeStyle = '#ddd'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(18, y + 10); cx.lineTo(18, y - 26); cx.stroke(); cx.fillStyle = '#4a90e2'; cx.fillRect(19, y - 26, 20, 12);
  }
  if (M.obj < 3) {
    const y = M.oy[M.obj], col = { CONTESTED: '240,196,25', CAPTURING: '74,144,226', 'ENEMY HELD': '224,81,59' }[M.cst] || '236,238,228';
    cx.fillStyle = `rgba(${col},.1)`; cx.fillRect(0, y - ZR, W, ZR * 2); cx.strokeStyle = `rgba(${col},.6)`; cx.lineWidth = 2; cx.setLineDash([10, 8]);
    cx.beginPath(); cx.moveTo(0, y - ZR); cx.lineTo(W, y - ZR); cx.moveTo(0, y + ZR); cx.lineTo(W, y + ZR); cx.stroke(); cx.setLineDash([]);
    const bw = W - 24, by = y - ZR + 6; cx.fillStyle = 'rgba(10,12,8,.7)'; cx.fillRect(10, by, bw + 4, 28);
    cx.fillStyle = `rgb(${col})`; cx.fillRect(12, by + 18, bw * M.cap, 8); cx.font = '700 11px Inter,sans-serif'; cx.textBaseline = 'middle';
    cx.textAlign = 'left'; cx.fillText('OBJ ' + String.fromCharCode(65 + M.obj) + ': ' + OBJ[M.obj].n, 14, by + 9); cx.textAlign = 'right'; cx.fillText(M.cst + ' ' + Math.floor(M.cap * 100) + '%', W - 14, by + 9);
  }
  // staging strip with three lane pads
  const sy = M.cam + M.line + 4; cx.fillStyle = 'rgba(20,20,14,.6)'; cx.fillRect(0, sy, W, H);
  for (let l = 0; l < 3; l++) {
    const x = laneX(l), ok = M.pool[M.sel] && M.met >= COST[M.sel];
    cx.strokeStyle = ok ? 'rgba(74,144,226,.9)' : 'rgba(236,238,228,.3)'; cx.lineWidth = 2; cx.beginPath(); cx.roundRect(x - W / 6 + 6, sy + 6, W / 3 - 12, 56, 8); cx.stroke();
    cx.fillStyle = ok ? '#9fd0ff' : 'rgba(236,238,228,.4)'; for (let j = 0; j < 2; j++) { const yy = sy + 14 + j * 9; cx.beginPath(); cx.moveTo(x - 12, yy + 8); cx.lineTo(x, yy); cx.lineTo(x + 12, yy + 8); cx.lineTo(x, yy + 4); cx.closePath(); cx.fill(); }
    if (l !== 1) { cx.font = '600 11px Inter,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('SEND ' + UT[M.sel].n.toUpperCase(), x, sy + 46); }
  }
}

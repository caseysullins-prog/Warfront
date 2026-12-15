// "Hold the Line": 3 lanes, a deploy phase before each wave (spend Command Points on units in
// 6 slots), announced waves that favor lanes, telegraphed mortars, a heavy-tank boss in wave 3.
import { M, W, H, R, rr, cl, pick, UT, mk, laneX, banner, call, mortar, boom, tracer, sizeBg, paintGround, road, prop, sandbags, craters, crate, disc, poly, lgrad, cx, bx } from './kit.js';
import { emit } from '../core/bus.js';
import { MODE } from '../core/state.js';

// themes: n name, b lane bias, m spawn weights [inf, veh, heli]
const TH = [
  { n: 'INFANTRY RUSH, LEFT FLANK', b: [0.68, 0.2, 0.12], m: [1, 0.12, 0] },
  { n: 'INFANTRY RUSH, RIGHT FLANK', b: [0.12, 0.2, 0.68], m: [1, 0.12, 0] },
  { n: 'COMBINED ASSAULT, ALL LANES', b: [0.33, 0.34, 0.33], m: [1, 0.3, 0.1] },
  { n: 'ARMOR COLUMN ON THE ROAD', b: [0.15, 0.7, 0.15], m: [0.8, 0.8, 0.05] },
  { n: 'HELICOPTERS INBOUND', b: [0.3, 0.4, 0.3], m: [1, 0.15, 0.55] },
];
const PICK = [[0, 1, 2], [3, 4, 2], [3, 4, 0, 1]], HIM = 5;
const wpick = w => { let r = R() * w.reduce((a, b) => a + b, 0); return w.findIndex(x => (r -= x) < 0); };

export const defense = {
  cards: ['rifle', 'mg', 'jav', 'tank', 'him'],
  init(o) {
    const n = Math.min(60, Math.round(10 + o.D * 0.8)), w1 = Math.round(n * 0.28), w2 = Math.round(n * 0.33);
    const c = o.comp || { inf: 2 + o.A / 3, tank: o.A > 10 ? o.A / 14 : 0 };
    Object.assign(M, { waves: [w1, w2, n - w1 - w2], wave: 0, q: 0, hp: 100, cp: cl(Math.round(8 + o.A * 0.25), 8, 26), him: Math.min(2, Math.ceil(c.arty || 0)), boss: 0, mt: 0 });
    M.onOverrun = u => { const d = UT[u.t].od; M.hp -= d; M.hurt = 0.6; M.sh = Math.max(M.sh, 9); boom(u.x, M.line, 16, '#ff5a3a', 110); emit('mini:hit', { d, overrun: 1 }); };
    M.lineFire = (u, T) => {
      const tx = cl(u.x + rr(-70, 70), 8, W - 8), on = R() < 0.7, ty = M.line + (on ? rr(-2, 8) : rr(30, 90)), inf = u.t === 'inf';
      u.mf = 0.08; tracer(u.x, u.y + 8, tx, ty, inf ? '#ff6b4a' : '#ffae5a', inf ? 2 : 3, 0.09); emit('mini:efire', inf ? 'inf' : 'veh');
      if (!on) return; M.hp -= T.lf; M.hurt = Math.max(M.hurt, 0.15 + T.lf * 0.08); boom(tx, ty, inf ? 3 : 10, inf ? '#c9b98c' : null, inf ? 40 : 90); emit('mini:hit', { d: T.lf });
    };
    M.mortarHit = p => { if (p.y > M.line - 50) { M.hp -= 3; M.hurt = 0.3; emit('mini:hit', { d: 3 }); } };
    M.under = under;
    // committed units take their places on the line
    const put = (t, k, at) => { for (let i = 0; i < k; i++) place(t, M.slots[at[i]]); };
    put('tank', Math.min(2, Math.ceil(c.tank || 0)), [3, 1]); put('rifle', Math.min(2, Math.ceil((c.inf || 0) / 3)), [0, 4]);
    intel(14);
  },
  layout() {
    const L = M.line; M.slots = M.slots || [];
    for (let i = 0; i < 6; i++) { const s = M.slots[i] = M.slots[i] || {}; s.x = laneX(i >> 1); s.y = L - (i & 1 ? 42 : 112); if (s.u) { s.u.x = s.x; s.u.y = s.y; } }
    sizeBg(H); const B = M.B; paintGround(B);
    road(laneX(1) - 8, -10, laneX(1) + 8, L + 10, 56, B);
    craters(8, 10, L - 30);
    for (let i = 0; i < 3; i++) prop('ruin', rr(30, W / 3 - 30), rr(30, L - 170), B);
    for (let i = 0; i < 4; i++) prop(B.veg, rr(W * 2 / 3 + 20, W - 20), rr(20, L - 160), B);
    if (B.alt) for (let i = 0; i < 3; i++) prop(B.alt, R() * W, rr(20, L - 180), B);
    // lane dividers
    bx.strokeStyle = 'rgba(236,238,228,.13)'; bx.lineWidth = 1.5; bx.setLineDash([3, 10]);
    for (const x of [W / 3, W * 2 / 3]) { bx.beginPath(); bx.moveTo(x, 64); bx.lineTo(x, L - 10); bx.stroke(); } bx.setLineDash([]);
    // your trench: duckboards, ammo crates, sandbag parapet
    bx.fillStyle = B.dirt; bx.fillRect(0, L + 10, W, H);
    for (let x = 0, i = 0; x < W; x += 13, i++) { bx.fillStyle = i & 1 ? 'rgba(128,102,64,.32)' : 'rgba(98,78,48,.32)'; bx.fillRect(x, L + 22, 12, 40); }
    bx.fillStyle = lgrad(bx, 0, L + 10, 0, L + 72, 'rgba(0,0,0,.5)', 'rgba(0,0,0,.08)', 'rgba(0,0,0,.45)'); bx.fillRect(0, L + 10, W, 62); bx.fillStyle = 'rgba(0,0,0,.45)'; bx.fillRect(0, L + 72, W, H);
    crate(30, L + 40); crate(50, L + 47, 12, 9); crate(W - 36, L + 42); crate(W - 58, L + 48, 11, 8);
    sandbags(L);
  },
  step(dt) {
    if (M.ph === 'deploy') { if ((M.dt -= dt) <= 0) go(); return; }
    if (M.q > 0 && (M.sp -= dt) <= 0 && M.u.length < 44) { spawn(); M.q--; M.sp = Math.max(0.35, 1.3 - M.D / 80) * rr(0.6, 1.4); }
    if (!M.q && M.boss === 1) { M.boss = 2; mk('E', 'boss', laneX(1), -40, { hpx: 1 + M.D / 100 }); banner('HEAVY TANK INBOUND', `${MODE.short.at}s and ${MODE.short.tank}s on the road`, 2); emit('mini:boss', {}); }
    if ((M.mt -= dt) <= 0) {
      M.mt = rr(8, 13) - M.wave; const tg = M.slots.filter(s => s.u && !s.u.dead);
      for (let i = 0; i < 3; i++) { const s = tg.length ? pick(tg) : { x: rr(30, W - 30), y: M.line - 20 }; mortar(cl(s.x + rr(-30, 30), 20, W - 20), s.y + rr(-20, 20)); }
      call('MORTARS INCOMING', '#ff6a4a'); emit('mini:mortar');
    }
    if (M.hp <= 0) { M.won = false; return; }
    if (!M.q && M.boss !== 1 && !M.tel.length && !M.u.some(u => u.side === 'E')) {
      if (M.wave === 3) { M.won = true; return; }
      const g = 5 + M.wave * 2; M.cp += g; M.hp = Math.min(100, M.hp + 5); emit('mini:waveclear', { n: M.wave });
      banner('WAVE ' + M.wave + ' HELD', `+${g} CP. Reinforce the line.`, 2); intel(9);
    }
  },
  // tap on the field (world coords): place the selected unit in a slot during deploy
  tap(x, y) {
    const s = M.sel; if (!s || M.ph !== 'deploy') return false;
    const sl = M.slots.find(q => Math.hypot(q.x - x, q.y - y) < 38); if (!sl) return false;
    if (sl.u && !sl.u.dead) { call('SLOT TAKEN'); return true; }
    if (M.cp < UT[s].c) { call('NOT ENOUGH CP', '#ff6a4a'); return true; }
    M.cp -= UT[s].c; place(s, sl); emit('mini:deploy', s); return true;
  },
  useHim() { if (M.him > 0) { M.him--; return true; } if (M.cp >= HIM) { M.cp -= HIM; return true; } call('NOT ENOUGH CP', '#ff6a4a'); return false; },
  hud() {
    const dep = M.ph === 'deploy';
    return {
      wave: dep ? 'Deploy ' + (M.wave + 1) + '/3' : 'Wave ' + M.wave + '/3', lbl: 'Line', bar: M.hp, left: dep ? M.th.n.split(',')[0].toLowerCase() : (M.q + M.u.filter(u => u.side === 'E').length) + ' left',
      badge: [M.cp, 'CP', 0], go: dep ? 'GO ' + Math.ceil(M.dt) : null,
      card: k => k === 'him' ? { dis: !M.him && M.cp < HIM, sm: M.him ? M.him + ' free' : HIM + ' CP' } : { dis: !dep || M.cp < UT[k].c, sm: UT[k].c + ' CP' },
    };
  },
  result(w) { const hp = Math.max(0, M.hp) / 100; return { hp, stat: `Waves ${w ? 3 : Math.max(0, M.wave - 1)}/3 held · line ${Math.round(hp * 100)}% · ${M.k} kills · ${M.lost} units lost` }; },
};

function place(t, sl) { if (sl) sl.u = mk('A', t, sl.x, sl.y, { st: 1 }); }
// deploy phase: pick the next wave's plan and show it as intel so you can prepare
function intel(t) {
  M.ph = 'deploy'; M.dt = t; M.th = TH[pick(PICK[M.wave])];
  banner('INTEL: WAVE ' + (M.wave + 1) + '/3', M.th.n, 2.4);
}
function go() {
  M.ph = 'wave'; M.wave++; M.q = M.waves[M.wave - 1]; M.sp = 1; M.boss = M.wave === 3 ? 1 : 0;
  M.mt = M.wave === 1 && M.D < 40 ? 99 : rr(6, 10); M.sel = null;
  banner((M.wave === 3 ? 'FINAL WAVE ' : 'WAVE ') + M.wave + '/3', M.th.n, 2); emit('mini:wave', { n: M.wave, of: 3 });
}
function spawn() {
  const m = M.th.m, ty = ['inf', 'veh', 'heli'][wpick([m[0], m[1] * M.arm * Math.min(1, 0.3 + M.D / 50), m[2] * M.air])] || 'inf';
  const l = wpick(M.th.b), x = cl(laneX(l) + rr(-36, 36), 12, W - 12);
  mk('E', ty, x, -26, { hy: rr(0.25, 0.5) * M.line });
}
function under() {
  const dep = M.ph === 'deploy', pulse = 0.5 + 0.5 * Math.sin(M.time * 6);
  if (dep) { // threat: the lanes the next wave favors glow red, chevrons run down them
    M.th.b.forEach((b, l) => {
      if (b < 0.3) return; const x = laneX(l), h = M.line * 0.5;
      cx.fillStyle = lgrad(cx, 0, 0, 0, h, `rgba(224,81,59,${0.2 + pulse * 0.1})`, 'rgba(224,81,59,0)'); cx.fillRect(x - W / 6 + 3, 0, W / 3 - 6, h);
      for (let j = 0; j < 3; j++) {
        const k = (M.time * 0.8 + j / 3) % 1, y = 64 + k * 78; cx.globalAlpha = Math.sin(k * Math.PI);
        cx.fillStyle = '#e0513b'; poly(cx, [x - 18, y, x, y + 16, x + 18, y, x, y + 7]); cx.fill(); cx.strokeStyle = 'rgba(40,8,4,.7)'; cx.lineWidth = 1; cx.stroke();
      }
      cx.globalAlpha = 1;
    });
  }
  for (const s of M.slots) { // empty deploy pads
    if (s.u && !s.u.dead) continue;
    const act = dep && M.sel;
    cx.fillStyle = act ? `rgba(240,196,25,${0.1 + pulse * 0.08})` : 'rgba(10,12,8,.2)'; disc(cx, s.x, s.y, 24); cx.fill();
    cx.strokeStyle = act ? `rgba(240,196,25,${0.6 + pulse * 0.4})` : dep ? 'rgba(236,238,228,.5)' : 'rgba(236,238,228,.25)'; cx.lineWidth = 2; cx.setLineDash([9, 6.1]); cx.lineDashOffset = act ? -M.time * 22 : 0; cx.stroke(); cx.setLineDash([]);
    if (act) { const k = (M.time * 0.9) % 1; cx.globalAlpha = 1 - k; cx.lineWidth = 1.5; disc(cx, s.x, s.y, 24 + k * 12); cx.stroke(); cx.globalAlpha = 1; }
    if (dep) { cx.fillStyle = act ? '#f0c419' : 'rgba(236,238,228,.75)'; cx.fillRect(s.x - 7, s.y - 1.5, 14, 3); cx.fillRect(s.x - 1.5, s.y - 7, 3, 14); }
  }
}

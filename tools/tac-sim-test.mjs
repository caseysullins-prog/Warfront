// Headless smoke test for the command-battle sim: node tools/tac-sim-test.mjs
import { CS, TR, KIND } from '../src/battle/tac/model.js';
import { findPath, los, passable } from '../src/battle/tac/geo.js';
import { step, order, result, penetrates, callArty } from '../src/battle/tac/sim.js';

const ok = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } };
const gw = 24, gh = 40, c = new Uint8Array(gw * gh);
const fill = (i0, j0, w, h, t) => { for (let j = j0; j < j0 + h; j++) for (let i = i0; i < i0 + w; i++) c[j * gw + i] = t; };
fill(9, 18, 6, 4, TR.BUILD); fill(2, 12, 4, 3, TR.TREES); fill(17, 25, 4, 3, TR.TREES); fill(0, 19, 4, 1, TR.WALL); fill(11, 0, 2, gh, TR.ROAD); fill(11, 18, 2, 4, TR.BUILD);
let id = 0;
const S = (side, kind, x, y) => { const s = { id: ++id, side, kind, name: (side === 'A' ? '' : 'Enemy ') + KIND[kind].n, x, y, a: side === 'A' ? -Math.PI / 2 : Math.PI / 2, men: [], veh: null };
  if (KIND[kind].veh) s.veh = { x, y, a: s.a }; else for (let k = 0; k < KIND[kind].men; k++) s.men.push({ x: x + (k % 3) * 14 - 14, y: y + (k / 3 | 0) * 14 }); return s; };
const T = { mode: 'atk', W: gw * CS, H: gh * CS, gw, gh, c, h: new Float32Array(gw * gh), bld: [{ x: 180, y: 360, w: 120, h: 80, hp: 5, roof: 1 }], props: [],
  obj: [{ id: 'A', name: 'Crossroads', x: 240, y: 330, r: 70, own: 'E', cap: -1 }],
  dz: { A: { x: 80, y: 700, w: 320, h: 90 }, E: { x: 80, y: 10, w: 320, h: 90 } },
  sq: [S('A', 'rifle', 140, 720), S('A', 'mg', 330, 730), S('A', 'tank', 240, 760), S('E', 'rifle', 120, 120), S('E', 'at', 340, 110), S('E', 'tank', 240, 60)],
  ent: [], shells: [], fx: [], wrecks: [], craters: [], msgs: [], time: 0, limit: 200, paused: 0, speed: 1, won: null, end: 0, seed: 42, cam: { x: 0, y: 0, z: 1 }, sel: [] };

// path around building (vehicle)
let t0 = performance.now();
const p = findPath(T, 240, 470, 240, 300, 1);
const pt = performance.now() - t0;
ok(p.length > 0, 'path found');
let prev = [240, 470], clean = true;
for (const q of p) { for (let s = 0; s <= 20; s++) { const x = prev[0] + (q[0] - prev[0]) * s / 20, y = prev[1] + (q[1] - prev[1]) * s / 20; if (!passable(T, x, y, 1)) clean = false; } prev = q; }
ok(clean, 'vehicle path avoids buildings');
ok(los(T, 240, 470, 240, 300) === 0, 'building blocks LOS');
// armor: side shots penetrate more than frontal (AT team, at 9)
const tank = T.sq[5]; let f = 0, sd = 0;
for (let i = 0; i < 2000; i++) { if (penetrates(tank, 9, 240, 260)) f++; if (penetrates(tank, 9, 440, 60)) sd++; }
ok(sd > f * 3 && sd > 1000, `side pen ${sd} vs front ${f}`);

const nearest = s => { let b = null, bd = 1e9; for (const e of T.sq) if (e.side !== s.side && e.state !== 'dead') { const d = Math.hypot(e.x - s.x, e.y - s.y); if (d < bd) { bd = d; b = e; } } return b; };
let maxSup = 0, nan = false, arty = false;
for (let k = 0; k < 200 * 20 && !T.end; k++) {
  if (k % 400 === 0) for (const s of T.sq) if (s.state !== 'dead') { const e = nearest(s); if (e) order(T, s, k % 800 ? { t: 'move', x: 240, y: 330 } : { t: 'attack', tgt: e.id }); }
  if (k === 600) arty = callArty(T, 'A', 'arty', 240, 150);
  step(T, 0.05);
  for (const s of T.sq) { maxSup = Math.max(maxSup, s.sup); if (!Number.isFinite(s.x + s.y)) nan = true; for (const m of s.men) if (!Number.isFinite(m.x + m.y + m.hp)) nan = true; }
}
const dead = T.sq.reduce((n, s) => n + s.men.filter(m => m.st === 'dead').length + (s.state === 'dead' && s.veh ? 1 : 0), 0);
ok(!nan, 'no NaN'); ok(dead > 0, 'someone died'); ok(maxSup > 20, 'suppression rises'); ok(arty, 'arty called'); ok(T.won !== null || T.time >= 199, 'ends');
const r = result(T);
console.log(`path ${p.length} pts in ${pt.toFixed(2)}ms · armor pen side ${sd}/2000 vs front ${f}/2000 · max sup ${maxSup.toFixed(0)}`);
console.log(`t=${T.time.toFixed(1)}s won=${T.won} kills A/E ${T.kills.A}/${T.kills.E} lost ${T.lost.A}/${T.lost.E} wrecks ${T.wrecks.length} fx ${T.fx.length}`);
console.log(JSON.stringify(r), '· states', T.sq.map(s => s.kind + ':' + s.state).join(' '));

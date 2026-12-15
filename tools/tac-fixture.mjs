// Hand-made Command-battle state T for renderer tests (tools/tac-render-shot.mjs). Code-generated, deterministic.
import { CS, TR, KIND, rnd } from '../src/battle/tac/model.js';

export function fixture(bio = 'temperate', o = {}) {
  const W = 960, H = 1600, gw = W / CS, gh = H / CS, c = new Uint8Array(gw * gh), h = new Float32Array(gw * gh), R = rnd(42);
  const set = (i, j, v) => { if (i >= 0 && j >= 0 && i < gw && j < gh) c[j * gw + i] = v; };
  const get = (i, j) => c[j * gw + i];
  const disk = (x, y, r, v, p = 1) => { for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const d = Math.hypot(i * CS + 10 - x, j * CS + 10 - y); if (d < r * (0.8 + R() * 0.3) && R() < p) set(i, j, v); } };
  // hills
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = i * CS, y = j * CS; h[j * gw + i] = Math.min(1, 0.9 * Math.exp(-((x - 740) ** 2 + (y - 520) ** 2) / (2 * 150 ** 2)) + 0.5 * Math.exp(-((x - 180) ** 2 + (y - 300) ** 2) / (2 * 120 ** 2))); }
  // fields + hedges, woods
  for (let j = 54; j < 72; j++) for (let i = 30; i < 47; i++) set(i, j, j === 62 || i === 30 ? TR.HEDGE : TR.FIELD);
  for (let j = 8; j < 20; j++) for (let i = 2; i < 16; i++) set(i, j, TR.FIELD);
  disk(200, 1000, 150, TR.TREES); disk(800, 250, 120, TR.TREES); disk(90, 640, 70, TR.TREES, 0.8);
  // river with banks (wavy), roads, bridge
  for (let i = 0; i < gw; i++) { const jc = 44 + Math.round(Math.sin(i * 0.25) * 1.6); for (let k = -1; k <= 1; k++) set(i, jc + k, TR.WATER); }
  for (let j = 0; j < gh; j++) for (let i = 23; i <= 25; i++) set(i, j, TR.ROAD);
  for (let i = 6; i < 42; i++) for (let j = 29; j <= 30; j++) set(i, j, TR.ROAD);
  // village buildings
  const urban = bio === 'urban', bld = [];
  const B = (x, y, w, hh) => { for (let j = y / CS; j < (y + hh) / CS; j++) for (let i = x / CS; i < (x + w) / CS; i++) { if (get(i, j) === TR.ROAD || get(i, j) === TR.WATER) return; } bld.push({ x, y, w, h: hh, hp: 1, roof: 1 }); for (let j = y / CS; j < (y + hh) / CS; j++) for (let i = x / CS; i < (x + w) / CS; i++) set(i, j, TR.BUILD); };
  B(380, 500, 60, 40); B(380, 640, 40, 60); B(520, 500, 80, 40); B(540, 640, 60, 40); B(300, 520, 40, 40); B(620, 640, 40, 60); B(440, 380, 40, 40);
  if (urban) for (let y = 120; y < 1500; y += 120) for (let x = 60; x < 900; x += 140) if (R() < 0.55 && !(y > 840 && y < 940)) B(x, y, 40 + (R() * 3 | 0) * 20, 40 + (R() * 2 | 0) * 20);
  // farm walls + yard
  for (let i = 32; i < 42; i++) { set(i, 50, TR.WALL); } for (let j = 46; j < 51; j++) set(41, j, TR.WALL);
  for (let i = 8; i < 18; i++) if (i !== 12) set(i, 36, TR.WALL);
  // rubble, craters
  for (const [i, j] of [[20, 33], [21, 33], [27, 27], [18, 26]]) set(i, j, TR.RUBBLE);
  const craters = [[460, 760, 12], [620, 820, 9], [300, 900, 11], [520, 980, 8], [700, 600, 10], [420, 460, 9]].map(([x, y, r]) => ({ x, y, r }));
  const props = [];
  for (let k = 0; k < 18; k++) props.push({ k: 'tree', x: 40 + R() * 880, y: 1200 + R() * 380, a: R() * 6, s: 0.8 + R() * 0.5 });
  props.push({ k: 'car', x: 460, y: 470, a: 0.3 }, { k: 'car', x: 515, y: 740, a: 1.6 }, { k: 'crate', x: 600, y: 610 }, { k: 'crate', x: 607, y: 618, a: 0.4 },
    { k: 'sandbag', x: 400, y: 730, a: 0 }, { k: 'sandbag', x: 560, y: 720, a: 0.1 }, { k: 'wire', x: 470, y: 820, a: 0 }, { k: 'wire', x: 330, y: 820, a: 0.2 },
    { k: 'tankTrap', x: 600, y: 790 }, { k: 'tankTrap', x: 630, y: 795 }, { k: 'rock', x: 760, y: 1000, s: 1.3 }, { k: 'rock', x: 150, y: 1300 }, { k: 'rock', x: 820, y: 700, s: 1.6 });
  // squads
  let id = 0; const sq = [];
  const S = (side, kind, x, y, a, ex = {}) => {
    const K = KIND[kind], men = [];
    for (let i = 0; i < K.men; i++) { const r = 10 + (i >> 1) * 9, s = i & 1 ? 1 : -1, b = a + Math.PI + s * (0.9 + (i >> 1) * 0.15); men.push({ x: x + Math.cos(b) * r * (i ? 1 : 0) , y: y + Math.sin(b) * r * (i ? 1 : 0), a: a + (R() - 0.5) * 0.4, hp: 1, st: 'ok', cd: 0, fire: R() < 0.35 ? R() : 0 }); }
    const q = { id: id++, side, kind, name: K.n, x, y, a, men, veh: K.veh ? { x, y, a, ta: a + (ex.dt || 0), hp: K.hp, cd: 0, fire: ex.vf || 0 } : null,
      ord: { t: 'idle', x, y, tgt: null, path: [] }, sup: 0, state: 'ok', ammo: 1, vet: 0, seen: 1, lx: x, ly: y, tgt: null, str: 1, ...ex };
    delete q.dt; delete q.vf; sq.push(q); return q;
  };
  const up = -Math.PI / 2, dn = Math.PI / 2;
  const a1 = S('A', 'rifle', 430, 900, up, { vet: 1 }), a2 = S('A', 'rifle', 600, 960, up - 0.3, { sup: 35 }), a3 = S('A', 'mg', 340, 980, up + 0.2, { sup: 70, state: 'pinned' });
  S('A', 'at', 640, 1060, up); const a5 = S('A', 'tank', 480, 1110, up, { dt: 0.25, vf: 0.6 }); S('A', 'mortar', 300, 1250, up - 0.4);
  const e1 = S('E', 'rifle', 410, 670, dn); const e2 = S('E', 'rifle', 560, 560, dn + 0.2, { state: 'broken', sup: 92 }); S('E', 'mg', 470, 735, dn, { sup: 40 });
  S('E', 'at', 660, 720, dn, { seen: 0, lx: 650, ly: 700 }); const e5 = S('E', 'tank', 520, 430, dn, { dt: -0.2, veh_hp: 1 }); S('E', 'ifv', 300, 470, dn + 0.4, { seen: 0, lx: 310, ly: 480 });
  e5.veh.hp = 1;
  a1.men[4].st = 'down'; a1.men[5].st = 'dead'; e1.men[2].st = 'dead'; e1.men[3].st = 'dead'; e2.men[1].st = 'down'; a3.men[2].st = 'dead';
  a1.ord = { t: 'move', x: 400, y: 700, path: [[420, 820], [395, 760], [400, 700]] }; a5.ord = { t: 'attack', tgt: e5.id, x: e5.x, y: e5.y, path: [] };
  a2.ord = { t: 'fast', x: 560, y: 800, path: [] };
  // fx
  const fx = [], F = (k, x, y, e = {}) => fx.push({ k, x, y, life: e.life ?? 0.3, l0: e.l0 ?? 0.6, ...e });
  for (const [s, t] of [[a1, e1], [a3, e1], [a2, e2], [a1, e2]]) for (let k = 0; k < 6; k++) { const m = s.men[k % s.men.length]; const tm = t.men[k % t.men.length]; F('tracer', m.x, m.y, { x2: tm.x + (R() - 0.5) * 20, y2: tm.y + (R() - 0.5) * 20, life: 0.05 + R() * 0.1, l0: 0.15 }); }
  for (let k = 0; k < 5; k++) F('tracer', 470, 735, { x2: 430 + R() * 40, y2: 880 + R() * 40, life: R() * 0.15, l0: 0.15 });
  F('boom', 540, 600, { s: 1.6, life: 0.85, l0: 1 }); F('boom', 380, 780, { s: 1, life: 0.4, l0: 1 }); F('boom', 700, 880, { s: 1.2, life: 0.95, l0: 1 });
  for (let k = 0; k < 14; k++) F(k & 1 ? 'smoke' : 'dust', 300 + R() * 400, 600 + R() * 500, { s: 1 + R(), life: R() * 2, l0: 2 });
  for (let k = 0; k < 10; k++) F('hit', 400 + R() * 200, 540 + R() * 180, { life: R() * 0.3, l0: 0.3 });
  F('plane', 660, -300, { x2: 660, y2: 1500, s: 1, life: 1.2, l0: 2 });
  F('flash', 480, 1080, { s: 2, life: 0.1, l0: 0.2 });
  // smoke screen
  const sm = new Float32Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const d = Math.hypot(i * CS - 700, j * CS - 840); if (d < 90) sm[j * gw + i] = Math.min(1, (90 - d) / 50); }
  const shells = [{ side: 'A', kind: 'ranging', x: 420, y: 600, t: 2 }, ...[0, 1, 2, 3, 4].map(k => ({ side: 'E', kind: 'he', x: 580 + Math.cos(k * 1.3) * 40, y: 980 + Math.sin(k * 1.3) * 40, t: 0.5 + k * 0.6 }))];
  const vis = new Uint8Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) for (const s of sq) if (s.side === 'A' && Math.hypot(i * CS - s.x, j * CS - s.y) < 420) { vis[j * gw + i] = 1; break; }
  return {
    o: {}, mode: 'atk', bio, W, H, gw, gh, c, h, sm, bld, props, vis,
    obj: [{ id: 'A', name: 'Village', x: 480, y: 600, r: 60, own: 'E', cap: -0.4 }, { id: 'B', name: 'Woods', x: 200, y: 1000, r: 60, own: 'A', cap: 1 }, { id: 'C', name: 'Hill', x: 740, y: 520, r: 60, own: null, cap: 0.3 }],
    dz: { A: { x: 0, y: 1380, w: 960, h: 220 }, E: { x: 0, y: 0, w: 960, h: 200 } },
    sq, ent: [], shells, fx, wrecks: [{ x: 720, y: 960, a: 2.2, k: 'tank' }], craters,
    sup: { A: { arty: 0, smoke: 0, air: 0, n: { arty: 2, smoke: 2, air: 1 } }, E: { arty: 0, smoke: 0, air: 0, n: { arty: 2, smoke: 2, air: 1 } } },
    msgs: [], time: o.time ?? 30, limit: 480, paused: 0, speed: 1, won: null, end: 0, kills: { A: 0, E: 0 }, lost: { A: 0, E: 0 }, start: { A: 30, E: 30 },
    cam: { x: 280, y: 480, z: 1 }, sel: [a1.id, a5.id, a2.id], autoA: 0, seed: 7,
  };
}

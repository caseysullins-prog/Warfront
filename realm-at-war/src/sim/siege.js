// Sieges: the settlement layout (walls, gates, towers, stairs, houses, plaza) and the rules that only apply
// inside a siege: walls that block movement, the wall walkway, ladders, siege towers, rams, arrow towers,
// the plaza capture. Layout and all changing state live in b.s.siege (plain JSON); this file adds a runtime
// helper with derived caches that are rebuilt on load.
import { rand, clamp, makeRng } from './rng.js';
import { lineLayout } from './formation.js';

// walls: thickness, walkway height (where men stand), top of the wall, gate strength
export const WALLS = [
  null,
  { thick: 2.6, walk: 3.2, top: 4.6, gateHp: 520, stone: false, ranks: 2, lat: 0.55 },
  { thick: 3.6, walk: 6.4, top: 7.6, gateHp: 900, stone: true, ranks: 3, lat: 1.2 },
  { thick: 4.4, walk: 8.4, top: 9.8, gateHp: 1300, stone: true, ranks: 3, lat: 1.5 },
];
// full width and depth of the walled area (or the village with no walls)
const SIZE = {
  castle: [[90, 76], [100, 84], [124, 104], [150, 124]],
  city: [[190, 150], [180, 140], [220, 170], [256, 196]],
};
export const SIEGE_LIMIT = 1500; // seconds; the defenders win if they still hold by then
export const CAPTURE = 60; // seconds the attackers must hold the plaza uncontested

const inRect = (x, z, r, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;

// ---------- layout ----------
export function makeSiege(opt, seed, nUnits) {
  const def = opt.defender ? 1 : 0, att = 1 - def;
  const walls = clamp(opt.walls | 0, 0, 3);
  const kind = opt.kind === 'city' ? 'city' : 'castle';
  const eqIn = opt.equipment || (walls ? { rams: 1, ladders: 3, towers: walls >= 2 ? 1 : 0 } : {});
  const eq = { rams: walls ? eqIn.rams | 0 : 0, ladders: walls ? eqIn.ladders | 0 : 0, towers: walls ? eqIn.towers | 0 : 0 };
  const fs = def ? 1 : -1; // the settlement lies on +z when the defenders are side 1
  const [W, D] = SIZE[kind][walls];
  const hw = W / 2, hd = D / 2;
  const frontZ = fs * 40;
  const cx = 0, cz = frontZ + fs * hd;
  const Wd = WALLS[walls];
  const g = {
    defender: def, attacker: att, walls, kind, eq, fs, cx, cz, hw, hd, frontZ,
    thick: Wd ? Wd.thick : 0, walk: Wd ? Wd.walk : 0, top: Wd ? Wd.top : 0,
    gates: [], towers: [], xp: [], bld: [], eng: [], ladders: [],
    plaza: { x: cx, z: cz + fs * (kind === 'castle' ? -4 : 0), r: kind === 'castle' ? 15 : 20 },
    capT: 0, capBy: -1, limit: SIEGE_LIMIT,
  };
  const R = makeRng((seed * 7919 + 13) >>> 0);
  const geo = new Loop(g);
  if (walls) {
    // gates: the middle of the front wall, and for great walls a second gate on the left side near the front
    const frontEdge = def ? 0 : 2;
    const gw = walls === 1 ? 6 : 7;
    const addGate = (p) => {
      const [x, z, nx, nz, tx, tz] = geo.pt(p);
      g.gates.push({ x, z, nx, nz, tx, tz, p, w: gw, hp: Wd.gateHp, max: Wd.gateHp, broken: false, open: false, cap: 0 });
    };
    addGate(geo.P[frontEdge] + geo.len[frontEdge] / 2);
    if (walls === 3) addGate(geo.paramOf(cx - hw, frontZ + fs * D * 0.3)[0]);
    // towers: corners, both sides of each gate, and more along long stretches
    const tp = [];
    for (let e = 0; e < 4; e++) tp.push(geo.P[e]);
    for (const G of g.gates) tp.push(G.p - gw / 2 - 3.4, G.p + gw / 2 + 3.4);
    if (walls >= 2) {
      const maxSp = walls === 3 ? 52 : kind === 'city' ? 62 : 72;
      tp.sort((a, b) => a - b);
      const extra = [];
      for (let k = 0; k < tp.length; k++) {
        const a = tp[k], bb = k + 1 < tp.length ? tp[k + 1] : tp[0] + geo.L;
        const n = Math.floor((bb - a) / maxSp);
        for (let q = 1; q <= n; q++) extra.push(a + ((bb - a) * q) / (n + 1));
      }
      tp.push(...extra);
    }
    tp.sort((a, b) => a - b);
    const tsize = Wd.thick + (walls === 1 ? 2.2 : 3.2);
    for (const p0 of tp) {
      const p = ((p0 % geo.L) + geo.L) % geo.L;
      const gateFlank = g.gates.some((G) => geo.dist(p, G.p) < gw / 2 + 5);
      if (walls === 1 && !gateFlank) continue; // a palisade only has its gate towers
      const [x, z, nx, nz] = geo.pt(p);
      g.towers.push({ x: x + nx * 0.8, z: z + nz * 0.8, p, s: tsize, h: g.top + (walls === 1 ? 2.4 : 3.6), fire: walls >= 2, cd: 1 + R() * 2, held: true });
    }
    // stairs beside every tower and at the corners, on the inside
    const sp = [];
    for (const T of g.towers) {
      const away = g.gates.find((G) => geo.dist(T.p, G.p) < gw + 4);
      const sgn = away ? Math.sign(geo.signed(T.p, away.p)) || 1 : 1;
      sp.push(T.p + sgn * (tsize / 2 + 3));
    }
    if (walls === 1) for (let e = 0; e < 4; e++) sp.push(geo.P[e] + 7);
    for (const p0 of sp) {
      const p = ((p0 % geo.L) + geo.L) % geo.L;
      const [x, z, nx, nz, tx, tz] = geo.pt(p);
      const wl = Wd.lat - 0.1;
      g.xp.push({
        k: 'stair', side: -1, gin: 1, p, lanes: 2, gap: 0.35, dur: 1.6, next: [0, 0],
        g: [[x - nx * (Wd.thick / 2 + 1.6) - tx * 1, z - nz * (Wd.thick / 2 + 1.6) - tz * 1], [x - nx * (Wd.thick / 2 + 1.6) + tx * 1, z - nz * (Wd.thick / 2 + 1.6) + tz * 1]],
        w: [[x - nx * wl - tx * 0.6, z - nz * wl - tz * 0.6], [x - nx * wl + tx * 0.6, z - nz * wl + tz * 0.6]],
      });
    }
    // siege engines wait in front of the attackers' deployment area
    const parkZ = frontZ - fs * 172;
    for (let k = 0; k < eq.rams; k++) g.eng.push({ k: 'ram', x: 14 + k * 12, z: parkZ, a: def ? 0 : Math.PI, u: -1, st: 'park', hitT: 0, sw: 0 });
    for (let k = 0; k < eq.towers; k++) g.eng.push({ k: 'tower', x: -40 - k * 30, z: parkZ, a: def ? 0 : Math.PI, u: -1, st: 'park', xp: -1 });
  }
  layoutBuildings(g, geo, R);
  // deployment zones
  const zA = [frontZ - fs * 330, frontZ - fs * 165];
  const attZone = { x0: -280, x1: 280, z0: Math.min(...zA), z1: Math.max(...zA) };
  const m = walls ? -(g.thick / 2 + 1) : 25;
  const defZone = { x0: cx - hw - m, x1: cx + hw + m, z0: cz - hd - m, z1: cz + hd + m };
  void nUnits;
  return { g, zones: def ? [attZone, defZone] : [defZone, attZone] };
}

function layoutBuildings(g, geo, R) {
  const { cx, cz, hw, hd, fs, kind, walls } = g;
  const P = g.plaza;
  const blocked = [];
  const isFree = (x0, x1, z0, z1) => !blocked.some((b) => x0 < b.x1 && x1 > b.x0 && z0 < b.z1 && z1 > b.z0);
  const add = (b) => { g.bld.push(b); blocked.push({ x0: b.x - b.w / 2 - 2.5, x1: b.x + b.w / 2 + 2.5, z0: b.z - b.d / 2 - 2.5, z1: b.z + b.d / 2 + 2.5 }); };
  // streets: gate to plaza for each gate, and a cross street through the plaza
  const streets = [];
  const gates = g.gates.length ? g.gates : [{ x: cx, z: g.frontZ, nx: 0, nz: -fs }];
  for (const G of gates) {
    streets.push({ x0: Math.min(G.x, P.x) - 7, x1: Math.max(G.x, P.x) + 7, z0: Math.min(G.z, P.z) - 7, z1: Math.max(G.z, P.z) + 7 });
    if (G.nx !== 0) streets.push({ x0: Math.min(G.x, P.x) - 7, x1: Math.max(G.x, P.x) + 7, z0: G.z - 7, z1: G.z + 7 });
  }
  streets.push({ x0: cx - hw, x1: cx + hw, z0: P.z - 6, z1: P.z + 6 });
  for (const s of streets) blocked.push(s);
  blocked.push({ x0: P.x - P.r - 5, x1: P.x + P.r + 5, z0: P.z - P.r - 5, z1: P.z + P.r + 5 });
  // the great buildings
  const back = cz + fs * hd * 0.55;
  if (kind === 'castle') {
    const big = walls >= 2;
    const s = big ? 18 : 13;
    add({ k: big ? 'keep' : 'hall', x: cx, z: back, w: s, d: big ? s : s * 1.4, h: big ? 17 + walls * 2 : 7, c: 0 });
  } else {
    add({ k: 'church', x: cx + P.r + 16, z: P.z + fs * 6, w: 13, d: 26, h: 10, c: 0 });
    if (walls >= 2) add({ k: 'keep', x: cx - hw * 0.55, z: back, w: 16, d: 16, h: 16 + walls * 2, c: 0 });
  }
  // houses in a loose grid with alleys between them
  const inset = walls ? g.thick / 2 + 10 : 0;
  const density = kind === 'city' ? 0.78 : 0.4;
  const cell = 13;
  for (let x = cx - hw + inset + cell / 2; x < cx + hw - inset - 3; x += cell) {
    for (let z = cz - hd + inset + cell / 2; z < cz + hd - inset - 3; z += cell) {
      if (R() > density) continue;
      const w = 6 + R() * 3.5, d = 6 + R() * 3, h = 3.4 + R() * 2.4;
      const bx = x + (R() - 0.5) * 2.5, bz = z + (R() - 0.5) * 2.5;
      if (!isFree(bx - w / 2, bx + w / 2, bz - d / 2, bz + d / 2)) continue;
      add({ k: 'house', x: bx, z: bz, w, d, h, c: Math.floor(R() * 6), rot: R() < 0.5 ? 0 : 1 });
    }
  }
  void geo;
}

// The wall loop: a rectangle walked anticlockwise from the corner (x0, z0). Edges 0..3 are south, east, north, west.
export class Loop {
  constructor(g) {
    const { cx, cz, hw, hd } = g;
    const W = hw * 2, D = hd * 2;
    this.E = [
      { sx: cx - hw, sz: cz - hd, dx: 1, dz: 0, nx: 0, nz: -1 },
      { sx: cx + hw, sz: cz - hd, dx: 0, dz: 1, nx: 1, nz: 0 },
      { sx: cx + hw, sz: cz + hd, dx: -1, dz: 0, nx: 0, nz: 1 },
      { sx: cx - hw, sz: cz + hd, dx: 0, dz: -1, nx: -1, nz: 0 },
    ];
    this.len = [W, D, W, D];
    this.P = [0, W, W + D, 2 * W + D];
    this.L = 2 * W + 2 * D;
    this.r = { x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd };
  }
  wrap(p) { const L = this.L; p %= L; return p < 0 ? p + L : p; }
  // point, outward normal and tangent at loop parameter p
  pt(p) {
    p = this.wrap(p);
    const e = p < this.P[1] ? 0 : p < this.P[2] ? 1 : p < this.P[3] ? 2 : 3;
    const E = this.E[e], t = p - this.P[e];
    return [E.sx + E.dx * t, E.sz + E.dz * t, E.nx, E.nz, E.dx, E.dz];
  }
  // nearest loop parameter and the signed outward offset from the wall's centre line
  paramOf(x, z) {
    let best = 0, bd = Infinity, lat = 0;
    for (let e = 0; e < 4; e++) {
      const E = this.E[e];
      const t = clamp((x - E.sx) * E.dx + (z - E.sz) * E.dz, 0, this.len[e]);
      const px = E.sx + E.dx * t, pz = E.sz + E.dz * t;
      const d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < bd) { bd = d; best = this.P[e] + t; lat = (x - px) * E.nx + (z - pz) * E.nz; }
    }
    return [best, lat];
  }
  signed(a, b) { let d = this.wrap(a - b); if (d > this.L / 2) d -= this.L; return d; }
  dist(a, b) { return Math.abs(this.signed(a, b)); }
}

// does the segment (x0,z0)-(x1,z1) pass through the box?
function segHitsRect(x0, z0, x1, z1, bx0, bx1, bz0, bz1) {
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dz = z1 - z0;
  for (const [p, q] of [[-dx, x0 - bx0], [dx, bx1 - x0], [-dz, z0 - bz0], [dz, bz1 - z0]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t0 <= t1;
}

// ---------- runtime ----------
export class SiegeRT {
  constructor(b) {
    this.b = b;
    const g = (this.g = b.s.siege);
    this.loop = new Loop(g);
    this.walls = g.walls > 0;
    this.W = WALLS[g.walls];
    this.lat = this.W ? this.W.lat : 0;
    const n = b.s.sol.x.length;
    this.ins = new Uint8Array(n);
    this.gz = new Uint8Array(n);
    this.upN = new Int16Array(b.s.units.length);
    this.rect = this.loop.r;
    this.buildObstacles();
  }

  // obstacles as boxes in a coarse grid: wall stretches, gate leaves, towers, buildings
  buildObstacles() {
    const g = this.g, L = this.loop, t2 = g.thick / 2;
    const boxes = (this.boxes = []);
    const seg = (p0, p1, gate = -1) => {
      if (p1 - p0 < 0.01) return;
      const [x0, z0] = L.pt(p0), [x1, z1] = L.pt(p1 - 1e-6);
      boxes.push({ x0: Math.min(x0, x1) - t2, x1: Math.max(x0, x1) + t2, z0: Math.min(z0, z1) - t2, z1: Math.max(z0, z1) + t2, gate });
    };
    if (this.walls) {
      for (let e = 0; e < 4; e++) {
        const a = L.P[e], bnd = L.P[e] + L.len[e];
        const cuts = g.gates.map((G, k) => ({ k, p: G.p, w: G.w })).filter((c) => c.p > a && c.p < bnd).sort((p, q) => p.p - q.p);
        let cur = a;
        for (const c of cuts) {
          seg(cur, c.p - c.w / 2);
          seg(c.p - c.w / 2, c.p + c.w / 2, c.k);
          cur = c.p + c.w / 2;
        }
        seg(cur, bnd);
      }
      for (const T of g.towers) boxes.push({ x0: T.x - T.s / 2, x1: T.x + T.s / 2, z0: T.z - T.s / 2, z1: T.z + T.s / 2, gate: -1 });
    }
    for (const B of g.bld) {
      const w = B.rot ? B.d : B.w, d = B.rot ? B.w : B.d;
      boxes.push({ x0: B.x - w / 2, x1: B.x + w / 2, z0: B.z - d / 2, z1: B.z + d / 2, gate: -1 });
    }
    const C = 8, N = 125;
    this.grid = new Map();
    boxes.forEach((B, i) => {
      for (let gx = Math.floor((B.x0 - 1 + 500) / C); gx <= Math.floor((B.x1 + 1 + 500) / C); gx++) {
        for (let gz = Math.floor((B.z0 - 1 + 500) / C); gz <= Math.floor((B.z1 + 1 + 500) / C); gz++) {
          const key = gx + gz * N;
          if (!this.grid.has(key)) this.grid.set(key, []);
          this.grid.get(key).push(i);
        }
      }
    });
  }

  inside(x, z) { return this.walls && inRect(x, z, this.rect); }
  inSettlement(x, z, m = 0) { return inRect(x, z, this.rect, m); }
  passable(G, side) { return G.broken || G.open || side === this.g.defender; }

  // ---------- per step ----------
  pre() {
    const b = this.b, S = b.s.sol, U = b.s.units, g = this.g;
    this.upN.fill(0);
    const pass = g.gates.map((G) => G.broken || G.open);
    for (let i = 0; i < S.x.length; i++) {
      if (S.al[i] !== 1) continue;
      if (S.lv[i] === 1) this.upN[S.u[i]]++;
      if (!this.walls) continue;
      const x = S.x[i], z = S.z[i];
      this.ins[i] = inRect(x, z, this.rect) ? 1 : 0;
      let gz = 0;
      for (let k = 0; k < g.gates.length; k++) {
        const G = g.gates[k];
        if (!pass[k] && U[S.u[i]].side !== g.defender) continue;
        const rx = x - G.x, rz = z - G.z;
        if (Math.abs(rx * G.tx + rz * G.tz) < G.w / 2 + 1 && Math.abs(rx * G.nx + rz * G.nz) < g.thick / 2 + 3) gz = 1;
      }
      this.gz[i] = gz;
    }
  }

  // may soldier i strike soldier j? (same level, and not through a wall)
  canMelee(i, j) {
    const S = this.b.s.sol;
    const li = S.lv[i];
    if (li !== S.lv[j] || S.xf[i] !== 0 || S.xf[j] !== 0) return false;
    if (li === 1 || !this.walls) return true;
    return this.ins[i] === this.ins[j] || this.gz[i] === 1 || this.gz[j] === 1;
  }

  // the height bonus of a unit standing on the walls
  unitUp(u) { return this.upN[u.id] > u.alive * 0.5; }

  // ---------- wall walkway ----------
  wallSlot(u, k) {
    const files = Math.max(1, Math.min(u.wf || 1, u.alive));
    const rank = Math.floor(k / files), file = k % files;
    const inRank = Math.min(files, u.alive - rank * files);
    const ranks = Math.ceil(u.alive / files);
    const p = u.wp + (file - (inRank - 1) / 2) * u.T.spacing * 0.95;
    const lat = clamp(((ranks - 1) / 2 - rank) * 0.95, -this.lat, this.lat);
    const [x, z, nx, nz] = this.loop.pt(p);
    return [x + nx * lat, z + nz * lat];
  }
  wallFiles(u) { return Math.max(1, Math.ceil(u.alive / this.W.ranks)); }

  // a walkway soldier walks along the loop toward (gx, gz), a few metres at a time so corners work
  alongWall(i, gx, gz) {
    const S = this.b.s.sol, L = this.loop;
    const [ps] = L.paramOf(S.x[i], S.z[i]);
    const [pg, lg] = L.paramOf(gx, gz);
    const d = L.signed(pg, ps);
    if (Math.abs(d) <= 4) return [gx, gz];
    const [x, z, nx, nz] = L.pt(ps + Math.sign(d) * 4);
    const lat = clamp(lg, -this.lat, this.lat);
    return [x + nx * lat, z + nz * lat];
  }

  // a ground soldier whose goal is on the other side of the wall heads for a gate he can pass
  viaGate(x, z, side, gx, gz, inside) {
    if (!this.walls || inRect(gx, gz, this.rect) === !!inside) return null;
    const g = this.g;
    let best = null, bd = Infinity;
    for (const G of g.gates) {
      if (!this.passable(G, side)) continue;
      const d = (G.x - x) ** 2 + (G.z - z) ** 2 + (G.x - gx) ** 2 + (G.z - gz) ** 2;
      if (d < bd) { bd = d; best = G; }
    }
    if (!best) return null;
    const G = best, sg = inside ? -1 : 1;
    const rx = x - G.x, rz = z - G.z;
    const ax = rx * G.tx + rz * G.tz, cr = rx * G.nx + rz * G.nz;
    const t2 = g.thick / 2;
    if (Math.abs(ax) < G.w / 2 - 0.3 && Math.abs(cr) < t2 + 3.5) {
      return [G.x - G.nx * sg * (t2 + 6) + G.tx * ax * 0.5, G.z - G.nz * sg * (t2 + 6) + G.tz * ax * 0.5, G];
    }
    const lat = clamp(ax, -G.w / 2 + 1, G.w / 2 - 1);
    return [G.x + G.nx * sg * (t2 + 3) + G.tx * lat, G.z + G.nz * sg * (t2 + 3) + G.tz * lat, G];
  }

  // which ladder, tower or stair a soldier uses to change level
  usable(X, side) { return X.side < 0 || X.side === side; }
  nearestXp(p, side, wantGin) {
    let best = -1, bd = Infinity;
    this.g.xp.forEach((X, k) => {
      if (!this.usable(X, side) || (wantGin != null && X.gin !== wantGin)) return;
      const d = this.loop.dist(X.p, p);
      if (d < bd) { bd = d; best = k; }
    });
    return best;
  }
  xpForSoldier(i, u) {
    const S = this.b.s.sol, xp = this.g.xp;
    let k = u.xfer;
    if (S.lv[i] === 0) {
      const gin = this.ins[i] ? 1 : 0;
      if (k >= 0 && xp[k].gin === gin && this.usable(xp[k], u.side)) return k;
      return this.nearestXp(this.loop.paramOf(S.x[i], S.z[i])[0], u.side, gin);
    }
    if (k >= 0 && this.usable(xp[k], u.side)) return k;
    return this.nearestXp(this.loop.paramOf(S.x[i], S.z[i])[0], u.side, u.side === this.g.defender ? 1 : null);
  }

  // per-soldier goal in a siege. Returns the goal, or null if the soldier just began climbing.
  goal(i, u, sx, sz) {
    const b = this.b, S = b.s.sol;
    const lv = S.lv[i];
    const want = u.state === 'rout' || u.state === 'shattered' ? 0 : u.lv;
    if (lv !== want && this.walls) {
      const k = this.xpForSoldier(i, u);
      if (k < 0) return lv === 1 ? this.alongWall(i, sx, sz) : this.ground(i, u, sx, sz);
      const X = this.g.xp[k], lane = i % X.lanes;
      const end = lv === 0 ? X.g[lane] : X.w[lane];
      const dd = Math.hypot(end[0] - S.x[i], end[1] - S.z[i]);
      if (dd < 1.8 && X.next[lane] <= b.s.time) {
        X.next[lane] = b.s.time + X.gap;
        S.xf[i] = (lv === 0 ? 1 : -1) * (k + 1);
        S.tg[i] = -1;
        return null;
      }
      return lv === 1 ? this.alongWall(i, end[0], end[1]) : this.ground(i, u, end[0], end[1]);
    }
    if (lv === 1) return this.alongWall(i, sx, sz);
    return this.ground(i, u, sx, sz);
  }
  ground(i, u, gx, gz) {
    if (!this.walls) return [gx, gz];
    const S = this.b.s.sol;
    const v = this.viaGate(S.x[i], S.z[i], u.side, gx, gz, this.ins[i]);
    return v ? [v[0], v[1]] : [gx, gz];
  }

  // a soldier on a ladder, in a tower or on the stairs
  climb(i, dt) {
    const S = this.b.s.sol;
    const xf = S.xf[i], up = xf > 0, X = this.g.xp[Math.abs(xf) - 1], lane = i % X.lanes;
    let lv = S.lv[i] + (up ? dt : -dt) / X.dur;
    const G = X.g[lane], Wp = X.w[lane];
    S.vx[i] = 0; S.vz[i] = 0; S.tg[i] = -1;
    if (up && lv >= 1) { lv = 1; S.xf[i] = 0; S.x[i] = Wp[0]; S.z[i] = Wp[1]; }
    else if (!up && lv <= 0) { lv = 0; S.xf[i] = 0; S.x[i] = G[0]; S.z[i] = G[1]; }
    else {
      S.x[i] = G[0] + (Wp[0] - G[0]) * lv; S.z[i] = G[1] + (Wp[1] - G[1]) * lv;
    }
    S.lv[i] = lv;
  }

  // walls and houses push men out; men on the walkway stay on it
  post(dt) {
    const b = this.b, S = b.s.sol, U = b.s.units, g = this.g, boxes = this.boxes, grid = this.grid, L = this.loop;
    for (let i = 0; i < S.x.length; i++) {
      if (S.al[i] !== 1 || S.xf[i] !== 0) continue;
      if (S.lv[i] === 1) {
        const [p, lat] = L.paramOf(S.x[i], S.z[i]);
        const l = clamp(lat, -this.lat, this.lat);
        if (l !== lat || Math.abs(lat) > 1e-9) {
          const [x, z, nx, nz] = L.pt(p);
          S.x[i] = x + nx * l; S.z[i] = z + nz * l;
        }
        continue;
      }
      const list = grid.get((((S.x[i] + 500) / 8) | 0) + (((S.z[i] + 500) / 8) | 0) * 125);
      if (!list) continue;
      const u = U[S.u[i]], r = u.T.rad;
      let x = S.x[i], z = S.z[i];
      for (const bi of list) {
        const B = boxes[bi];
        if (B.gate >= 0 && this.passable(g.gates[B.gate], u.side)) continue;
        const nx = x < B.x0 ? B.x0 : x > B.x1 ? B.x1 : x, nz = z < B.z0 ? B.z0 : z > B.z1 ? B.z1 : z;
        const dx = x - nx, dz = z - nz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-10) { const d = Math.sqrt(d2), k = (r - d) / d; x += dx * k; z += dz * k; }
        else {
          const l = x - B.x0, rr = B.x1 - x, t = z - B.z0, bt = B.z1 - z, m = Math.min(l, rr, t, bt);
          if (m === l) x = B.x0 - r; else if (m === rr) x = B.x1 + r; else if (m === t) z = B.z0 - r; else z = B.z1 + r;
        }
      }
      S.x[i] = x; S.z[i] = z;
    }
    this.updateEngines(dt);
    if (this.walls) this.towersFire(dt);
    if (b.tick % 10 === 0) this.plazaCheck(0.5);
    if (b.tick % 20 === 5) this.gateCapture(1);
  }

  // count active soldiers of a side near a point (on one level or any)
  count(x, z, r, side, lv = -1, insideOnly = false) {
    const b = this.b, S = b.s.sol, U = b.s.units;
    const C = 4, G = 250;
    const g0x = clamp(((x - r + 500) / C) | 0, 0, G - 1), g1x = clamp(((x + r + 500) / C) | 0, 0, G - 1);
    const g0z = clamp(((z - r + 500) / C) | 0, 0, G - 1), g1z = clamp(((z + r + 500) / C) | 0, 0, G - 1);
    let n = 0;
    for (let gz = g0z; gz <= g1z; gz++) for (let gx = g0x; gx <= g1x; gx++) {
      for (let j = b.head[gx + gz * G]; j !== -1; j = b.next[j]) {
        if (S.al[j] !== 1) continue;
        const v = U[S.u[j]];
        if (v.side !== side || !b.active(v)) continue;
        if (lv >= 0 && S.lv[j] !== lv) continue;
        if (insideOnly && !this.ins[j]) continue;
        if ((S.x[j] - x) ** 2 + (S.z[j] - z) ** 2 < r * r) n++;
      }
    }
    return n;
  }

  plazaCheck(dt) {
    const g = this.g, P = g.plaza;
    const a = this.count(P.x, P.z, P.r, g.attacker, 0);
    const d = this.count(P.x, P.z, P.r + 8, g.defender, 0);
    if (a >= 6 && d === 0) { g.capT = Math.min(CAPTURE, g.capT + dt); g.capBy = g.attacker; }
    else if (d > 0) { g.capT = Math.max(0, g.capT - dt * 2); if (g.capT === 0) g.capBy = -1; }
  }

  // attackers who reach the gate from the inside throw it open
  gateCapture(dt) {
    const g = this.g;
    for (const G of g.gates) {
      if (G.broken || G.open) continue;
      const ix = G.x - G.nx * (g.thick / 2 + 4), iz = G.z - G.nz * (g.thick / 2 + 4);
      const a = this.count(ix, iz, 9, g.attacker, 0, true) + this.count(G.x, G.z, 6, g.attacker, 1);
      const d = this.count(ix, iz, 14, g.defender, 0) + this.count(G.x, G.z, 8, g.defender, 1);
      if (a >= 4 && d === 0) { G.cap += dt; if (G.cap >= 5) { G.open = true; this.b.events.push({ k: 'gateOpen', x: G.x, z: G.z }); } }
      else G.cap = 0;
    }
  }

  towersFire(dt) {
    const b = this.b, s = b.s, g = this.g, U = s.units, S = s.sol;
    for (const T of g.towers) {
      if (!T.fire) continue;
      T.cd -= dt;
      if (T.cd > 0) continue;
      T.cd = 2 + rand(s) * 0.6;
      // the tower shoots while the defenders hold the walls around it
      let near = false;
      for (const u of U) if (u.side === g.defender && b.active(u) && Math.hypot(u.cx - T.x, u.cz - T.z) < 75) { near = true; break; }
      T.held = near && this.count(T.x, T.z, 12, g.attacker, 1) <= this.count(T.x, T.z, 12, g.defender, 1);
      if (!T.held) continue;
      let best = null, bd = 165;
      for (const u of U) {
        if (u.side !== g.attacker || u.alive === 0) continue;
        let d = Math.hypot(u.cx - T.x, u.cz - T.z);
        if (u.state === 'rout' || u.state === 'shattered') d += 60;
        if (d < bd) { bd = d; best = u; }
      }
      if (!best) continue;
      for (let q = 0; q < 2; q++) {
        const j = best.soldiers[Math.floor(rand(s) * best.soldiers.length)];
        let tx = best.cx, tz = best.cz;
        if (S.al[j] === 1) { tx = S.x[j]; tz = S.z[j]; }
        const d = Math.hypot(tx - T.x, tz - T.z);
        const flight = 0.5 + d / 65;
        if (S.al[j] === 1) { tx += S.vx[j] * flight * 0.8; tz += S.vz[j] * flight * 0.8; }
        const spread = 0.8 + d * 0.025;
        const ang = rand(s) * Math.PI * 2, rr = spread * Math.sqrt(-2 * Math.log(rand(s) + 1e-9)) * 0.7;
        tx += Math.cos(ang) * rr; tz += Math.sin(ang) * rr;
        const y0 = b.terrain.height(T.x, T.z) + T.h - 0.5;
        const p = { x0: T.x, z0: T.z, y0, x1: tx, z1: tz, t: 0, T: flight, side: g.defender, u: -1, ap: false, dmg: 5, bolt: false };
        if (S.al[j] === 1 && S.lv[j] > 0) p.y1 = b.terrain.height(tx, tz) + S.lv[j] * g.walk + 0.8;
        s.proj.push(p);
      }
      if (b.tick % 2 === 0) b.events.push({ k: 'loose', x: T.x, z: T.z });
    }
  }

  // ---------- unit orders ----------
  // Returns true when the siege rules fully handled the unit this step.
  unitStep(u, dt) {
    const b = this.b, s = b.s, o = u.order, g = this.g;
    if (u.gt > 0) u.gt = Math.max(0, u.gt - dt);
    if (u.T.role === 'ranged' && u.ammo > 0 && u.ammo < 1) u.ammo = 0; // the last few arrows don't keep a unit out of the fight
    u.gf = u.gt > 0 ? u.gf : 0;
    if (!this.walls) return false;
    // which level the order wants
    let want = u.lv, wallP = null;
    if (o.k === 'wall') { want = 1; wallP = o.p; }
    else if (o.k === 'move' || o.k === 'ram' || o.k === 'stower') want = 0;
    else if (o.k === 'attack') {
      const t = s.units[o.tgt];
      const shooting = u.T.role === 'ranged' && u.ammo > 0;
      if (t && !shooting) {
        const up = this.unitUp(t) || t.lv === 1;
        if (up && u.T.cls === 'inf') { want = 1; wallP = t.lv === 1 ? t.wp : this.loop.paramOf(t.cx, t.cz)[0]; }
        else if (!up) want = 0;
      } else if (shooting) want = u.lv;
    }
    if (want === 1 && u.T.cls !== 'inf') want = 0;
    if (want !== u.lv) {
      if (want === 1) {
        if (!this.goUp(u, wallP ?? this.loop.paramOf(u.x, u.z)[0])) return this.groundToWall(u, wallP ?? this.loop.paramOf(u.x, u.z)[0], dt);
      } else this.goDown(u, o);
    }
    if (u.lv === 1) { this.wallUnit(u, dt, wallP); return true; }
    // men still coming down: gather at the foot of the stairs or ladder
    if (u.xfer >= 0 && this.upN[u.id] > u.alive * 0.3) {
      const X = g.xp[u.xfer];
      const gp = X.g[0];
      b.advance(u, { x: gp[0], z: gp[1], d: Math.hypot(gp[0] - u.x, gp[1] - u.z) }, null, dt);
      return true;
    }
    if (o.k === 'ram') return this.ramStep(u, dt);
    if (o.k === 'stower') return this.towerStep(u, dt);
    return false;
  }

  goUp(u, p) {
    const g = this.g;
    let k = -1;
    if (this.inside(u.x, u.z) || u.side === g.defender) k = this.nearestXp(p, u.side, 1);
    else {
      // outside: a ladder or tower of ours near that stretch of wall
      let bd = 30;
      g.xp.forEach((X, q) => { if (X.side === u.side && X.gin === 0) { const d = this.loop.dist(X.p, p); if (d < bd) { bd = d; k = q; } } });
    }
    if (k < 0) return false;
    u.lv = 1; u.xfer = k; u.wp = g.xp[k].p; u.wf = this.wallFiles(u);
    u.engaged = false;
    return true;
  }

  goDown(u, o) {
    const g = this.g;
    let dest = null;
    if (o.k === 'move') dest = o;
    else if (o.k === 'attack') { const t = this.b.s.units[o.tgt]; if (t) dest = { x: t.cx, z: t.cz }; }
    const outside = dest && !this.inside(dest.x, dest.z);
    let k = -1;
    if (outside && u.side === g.attacker) k = this.nearestXp(u.wp, u.side, 0);
    if (k < 0) k = this.nearestXp(u.wp, u.side, 1);
    u.lv = 0; u.xfer = k; u.engaged = false;
    if (k >= 0) {
      const X = g.xp[k];
      u.x = X.g[0][0]; u.z = X.g[0][1];
      if (dest) u.a = Math.atan2(dest.x - u.x, dest.z - u.z);
    }
  }

  // an attacking unit outside the walls with no way up yet: carry a ladder to the wall, or wait at its foot
  groundToWall(u, p, dt) {
    const b = this.b, g = this.g;
    p = this.snapClimb(p);
    if (u.order.k === 'wall') u.order.p = p;
    const [x, z, nx, nz, tx, tz] = this.loop.pt(p);
    const t2 = g.thick / 2;
    const fx = x + nx * (t2 + 3.5), fz = z + nz * (t2 + 3.5);
    const d = Math.hypot(fx - u.x, fz - u.z);
    if (this.inside(u.x, u.z)) { u.order = { k: 'idle' }; return false; }
    u.gf = 10; u.gt = 0.2;
    if (d < 4 && g.eq.ladders > 0 && u.side === g.attacker && this.b.active(u)) {
      g.eq.ladders--;
      const wl = this.lat - 0.1;
      const X = {
        k: 'ladder', side: u.side, gin: 0, p, lanes: 2, gap: 0.5, dur: 2.8, next: [0, 0],
        g: [[x + nx * (t2 + 2.2) - tx * 1.6, z + nz * (t2 + 2.2) - tz * 1.6], [x + nx * (t2 + 2.2) + tx * 1.6, z + nz * (t2 + 2.2) + tz * 1.6]],
        w: [[x + nx * wl - tx * 1.6, z + nz * wl - tz * 1.6], [x + nx * wl + tx * 1.6, z + nz * wl + tz * 1.6]],
      };
      g.xp.push(X);
      g.ladders.push(g.xp.length - 1);
      b.events.push({ k: 'ladder', x, z, side: u.side });
      this.goUp(u, p);
      return true;
    }
    b.advance(u, { x: fx, z: fz, d }, Math.atan2(-nx, -nz), dt);
    if (d < 6) b.turnToward(u, Math.atan2(-nx, -nz), 1.2, dt);
    return true;
  }

  // ladders and towers go against plain wall, not against a tower or the gate
  snapClimb(p) {
    const g = this.g, L = this.loop;
    for (let it = 0; it < 3; it++) {
      for (const T of g.towers) { const d = L.signed(p, T.p); if (Math.abs(d) < T.s / 2 + 4) p = T.p + (d >= 0 ? 1 : -1) * (T.s / 2 + 4.5); }
      for (const G of g.gates) { const d = L.signed(p, G.p); if (Math.abs(d) < G.w / 2 + 10) p = G.p + (d >= 0 ? 1 : -1) * (G.w / 2 + 10.5); }
      for (let e = 0; e < 4; e++) { const d = L.signed(p, L.P[e]); if (Math.abs(d) < 8) p = L.P[e] + (d >= 0 ? 1 : -1) * 8.5; }
    }
    return L.wrap(p);
  }

  wallUnit(u, dt, wallP) {
    const b = this.b, o = u.order, L = this.loop;
    let target = u.wp;
    if (o.k === 'wall') target = o.p;
    else if (o.k === 'attack' && wallP != null) {
      const t = b.s.units[o.tgt];
      if (!t || t.alive === 0) u.order = { k: 'idle' };
      else target = L.paramOf(t.cx, t.cz)[0];
    }
    u.wf = this.wallFiles(u);
    const up = this.upN[u.id];
    const ready = up >= u.alive * 0.6 || u.xfer < 0 || b.s.time - (u.upT || 0) > 25;
    if (!(up >= u.alive * 0.6)) u.upT = u.upT || b.s.time; else u.upT = 0;
    const d = L.signed(target, u.wp);
    const speed = b.unitSpeed(u) * 0.8;
    let moved = 0;
    if (ready && Math.abs(d) > 0.3) {
      moved = Math.min(Math.abs(d), speed * dt) * Math.sign(d);
      // don't walk into a fight in a column: stop when the men ahead are fighting
      u.wp = L.wrap(u.wp + moved);
    }
    const [x, z, nx, nz] = L.pt(u.wp);
    u.x = x; u.z = z; u.a = Math.atan2(nx, nz);
    u.moving = Math.abs(moved) > 0.01; u.speed = Math.abs(moved) / dt;
    if (b.tick % 10 === u.id % 10) u.engaged = b.fightingCount(u) > 0;
    if (o.k === 'wall' && Math.abs(d) <= 0.3) u.run = false;
  }

  // ---------- siege engines ----------
  ramStep(u, dt) {
    const b = this.b, g = this.g, o = u.order;
    const G = g.gates[o.g], E = g.eng[o.e];
    if (!G || !E || G.broken || G.open) { this.release(E); u.order = { k: 'idle' }; return false; }
    const t2 = g.thick / 2;
    if (E.u !== u.id) {
      if (E.u >= 0 && E.u !== u.id) { u.order = { k: 'idle' }; return false; }
      // walk to the ram and take hold of it
      const [ex, ez] = [E.x + Math.sin(E.a) * 4, E.z + Math.cos(E.a) * 4];
      const d = Math.hypot(ex - u.x, ez - u.z);
      if (d < 3) { E.u = u.id; E.st = 'push'; u.a = E.a; u.x = ex; u.z = ez; }
      else b.advance(u, { x: ex, z: ez, d }, Math.atan2(ex - u.x, ez - u.z), dt);
      return true;
    }
    u.gf = 6; u.gt = 0.2;
    const ax = G.x + G.nx * (t2 + 0.6), az = G.z + G.nz * (t2 + 0.6);
    const rel = (u.x - G.x) * G.nx + (u.z - G.z) * G.nz, lat = (u.x - G.x) * G.tx + (u.z - G.z) * G.tz;
    let tx = ax, tz = az;
    const d = Math.hypot(ax - u.x, az - u.z);
    if (rel < 18 && Math.abs(lat) > 2.5) { tx = G.x + G.nx * 26; tz = G.z + G.nz * 26; } // swing round to face the gate square on
    const dd = Math.hypot(tx - u.x, tz - u.z);
    if (d > 0.8) {
      E.st = 'push';
      b.advance(u, { x: tx, z: tz, d: dd }, Math.atan2(tx - u.x, tz - u.z), dt, -2.2);
    } else {
      E.st = 'bash';
      b.turnToward(u, Math.atan2(-G.nx, -G.nz), 1, dt);
      u.speed = 0;
      E.hitT -= dt;
      if (E.hitT <= 0) {
        E.hitT = 2.4; E.sw = 1;
        const crew = Math.min(1, u.alive / 10);
        G.hp -= 55 * crew;
        b.events.push({ k: 'ram', x: G.x, z: G.z });
        if (G.hp <= 0) {
          G.hp = 0; G.broken = true;
          b.events.push({ k: 'gateBroken', x: G.x, z: G.z, g: o.g });
          this.release(E); E.st = 'done';
          E.x += G.tx * 7; E.z += G.tz * 7;
          u.order = { k: 'idle' };
          return true;
        }
      }
    }
    E.sw = Math.max(0, (E.sw || 0) - dt * 1.6);
    const [fx, fz] = [Math.sin(u.a), Math.cos(u.a)];
    E.x = u.x - fx * 3.6; E.z = u.z - fz * 3.6; E.a = u.a;
    return true;
  }

  towerStep(u, dt) {
    const b = this.b, g = this.g, o = u.order;
    const E = g.eng[o.e];
    if (!E || E.st === 'dock' || E.st === 'done') { u.order = { k: 'idle' }; return false; }
    if (E.u !== u.id) {
      if (E.u >= 0) { u.order = { k: 'idle' }; return false; }
      const [ex, ez] = [E.x - Math.sin(E.a) * 3.5, E.z - Math.cos(E.a) * 3.5];
      const d = Math.hypot(ex - u.x, ez - u.z);
      if (d < 3) { E.u = u.id; E.st = 'push'; u.a = E.a; u.x = ex; u.z = ez; }
      else b.advance(u, { x: ex, z: ez, d }, Math.atan2(ex - u.x, ez - u.z), dt);
      return true;
    }
    u.gf = 6; u.gt = 0.2;
    const [x, z, nx, nz, tx, tz] = this.loop.pt(o.p);
    const t2 = g.thick / 2;
    // the anchor is the back of the tower; the tower is 6 m deep
    const ax = x + nx * (t2 + 6.4), az = z + nz * (t2 + 6.4);
    const rel = (u.x - x) * nx + (u.z - z) * nz, lat = (u.x - x) * tx + (u.z - z) * tz;
    let wx = ax, wz = az;
    const d = Math.hypot(ax - u.x, az - u.z);
    if (rel < 20 && Math.abs(lat) > 3) { wx = x + nx * 30; wz = z + nz * 30; }
    const dd = Math.hypot(wx - u.x, wz - u.z);
    const face = d > 6 ? Math.atan2(wx - u.x, wz - u.z) : Math.atan2(-nx, -nz);
    if (d > 0.8) b.advance(u, { x: wx, z: wz, d: dd }, face, dt, -1.2);
    else {
      E.st = 'dock';
      const wl = this.lat - 0.1;
      g.xp.push({
        k: 'tower', side: u.side, gin: 0, p: o.p, lanes: 2, gap: 0.45, dur: 2.4, next: [0, 0],
        g: [[x + nx * (t2 + 3.4) - tx * 1, z + nz * (t2 + 3.4) - tz * 1], [x + nx * (t2 + 3.4) + tx * 1, z + nz * (t2 + 3.4) + tz * 1]],
        w: [[x + nx * wl - tx * 1, z + nz * wl - tz * 1], [x + nx * wl + tx * 1, z + nz * wl + tz * 1]],
      });
      E.xp = g.xp.length - 1;
      this.release(E); E.st = 'dock';
      E.x = x + nx * (t2 + 3.2); E.z = z + nz * (t2 + 3.2); E.a = Math.atan2(-nx, -nz);
      b.events.push({ k: 'towerDock', x, z });
      u.order = { k: 'wall', p: o.p };
      this.goUp(u, o.p);
      return true;
    }
    E.x = u.x + Math.sin(u.a) * 3.2; E.z = u.z + Math.cos(u.a) * 3.2; E.a = u.a;
    return true;
  }

  // ---------- orders from the player or the AI ----------
  orderRam(id, gi) {
    const b = this.b, g = this.g, u = b.s.units[id], G = g.gates[gi];
    if (!u || !b.active(u) || u.T.cls !== 'inf' || u.side !== g.attacker || !G || G.broken || G.open) return false;
    let e = -1, bd = Infinity;
    g.eng.forEach((E, k) => {
      if (E.k !== 'ram' || E.st === 'done' || (E.u >= 0 && E.u !== id)) return;
      const d = Math.hypot(E.x - u.cx, E.z - u.cz);
      if (d < bd) { bd = d; e = k; }
    });
    if (e < 0) return false;
    u.order = { k: 'ram', g: gi, e }; u.engaged = false; u.stance = 'normal';
    return true;
  }
  freeTower(u) {
    let e = -1, bd = Infinity;
    this.g.eng.forEach((E, k) => {
      if (E.k !== 'tower' || E.st === 'dock' || E.st === 'done' || (E.u >= 0 && E.u !== u.id)) return;
      const d = Math.hypot(E.x - u.cx, E.z - u.cz);
      if (d < bd) { bd = d; e = k; }
    });
    return e;
  }
  orderTower(id, p) {
    const b = this.b, g = this.g, u = b.s.units[id];
    if (!u || !b.active(u) || u.T.cls !== 'inf' || u.side !== g.attacker) return false;
    const e = this.freeTower(u);
    if (e < 0) return false;
    u.order = { k: 'stower', e, p: this.snapClimb(p) }; u.engaged = false; u.stance = 'normal';
    return true;
  }
  // man (or climb) the wall at loop parameter p. Returns how many units got the order.
  orderWall(ids, p) {
    const b = this.b, g = this.g;
    if (!this.walls) return 0;
    const units = ids.map((id) => b.s.units[id]).filter((u) => u && b.active(u) && u.T.cls === 'inf');
    let n = 0, ladders = g.eq.ladders, off = 0;
    for (const u of units) {
      const outside = !this.inside(u.cx, u.cz) && u.lv !== 1;
      let q = this.loop.wrap(p + off);
      if (outside && u.side === g.attacker) {
        q = this.snapClimb(q);
        const near = g.xp.some((X) => X.side === u.side && this.loop.dist(X.p, q) < 30);
        if (!near) {
          if (ladders > 0) { ladders--; off += 16; }
          else if (this.freeTower(u) >= 0) { if (this.orderTower(u.id, q)) { n++; off += 20; } continue; }
          else continue;
        }
      } else if (outside) continue;
      else off += u.alive * u.T.spacing * 0.95 / this.W.ranks + 4;
      u.order = { k: 'wall', p: q }; u.engaged = false;
      if (u.stance === 'brace') u.stance = 'normal';
      n++;
    }
    return n;
  }

  // how likely an arrow is to find a man: the parapet shields defenders on the walls, a ram's roof its crew
  cover(i, v) {
    const S = this.b.s.sol, g = this.g;
    let c = 1;
    if (S.lv[i] === 1 && v.side === g.defender) c *= 0.5;
    else if (S.xf[i] !== 0 && g.xp[Math.abs(S.xf[i]) - 1].k === 'tower') c *= 0.15;
    if (v.order.k === 'ram') {
      const E = g.eng[v.order.e];
      if (E && E.u === v.id && Math.hypot(S.x[i] - E.x, S.z[i] - E.z) < 5.5) c *= 0.25;
    }
    return c;
  }

  release(E) { if (E && E.u >= 0) { E.u = -1; if (E.st === 'push' || E.st === 'bash') E.st = 'park'; } }

  updateEngines() {
    const U = this.b.s.units;
    for (const E of this.g.eng) {
      if (E.u < 0) continue;
      const u = U[E.u];
      const k = E.k === 'ram' ? 'ram' : 'stower';
      if (!u || u.alive === 0 || u.order.k !== k || !this.b.active(u)) this.release(E);
    }
  }

  // ---------- anchors ----------
  // a unit's anchor heading for the other side of the wall goes through a gate in a narrow column
  route(u, stepTo) {
    if (!this.walls) return stepTo;
    const inA = this.inside(u.x, u.z);
    if (inA === this.inside(stepTo.x, stepTo.z)) {
      if (inA) return stepTo;
      // both outside: walk round the corner rather than through the walls
      const r = this.rect, m = 0;
      if (!segHitsRect(u.x, u.z, stepTo.x, stepTo.z, r.x0 - m, r.x1 + m, r.z0 - m, r.z1 + m)) return stepTo;
      const c = this.g.thick / 2 + 13;
      let best = null, bd = Infinity;
      for (const [cx, cz] of [[r.x0 - c, r.z0 - c], [r.x1 + c, r.z0 - c], [r.x1 + c, r.z1 + c], [r.x0 - c, r.z1 + c]]) {
        if (Math.hypot(cx - u.x, cz - u.z) < 2 || segHitsRect(u.x, u.z, cx, cz, r.x0 - m, r.x1 + m, r.z0 - m, r.z1 + m)) continue;
        const d = Math.hypot(cx - u.x, cz - u.z) + Math.hypot(stepTo.x - cx, stepTo.z - cz);
        if (d < bd) { bd = d; best = [cx, cz]; }
      }
      if (!best) return stepTo;
      return { x: best[0], z: best[1], d: Math.hypot(best[0] - u.x, best[1] - u.z) };
    }
    const v = this.viaGate(u.x, u.z, u.side, stepTo.x, stepTo.z, inA);
    if (v) {
      const G = v[2];
      u.gf = Math.max(3, Math.floor((G.w - 1.2) / u.T.spacing)); u.gt = 5;
      return { x: v[0], z: v[1], d: Math.hypot(v[0] - u.x, v[1] - u.z) };
    }
    // no way through: stop at the wall on our side
    const r = this.rect, m = this.g.thick / 2 + 3;
    let x = stepTo.x, z = stepTo.z;
    if (inA) { x = clamp(x, r.x0 + m, r.x1 - m); z = clamp(z, r.z0 + m, r.z1 - m); }
    else {
      const [p, lat] = this.loop.paramOf(x, z);
      if (lat < m) { const [px, pz, nx, nz] = this.loop.pt(p); x = px + nx * m; z = pz + nz * m; }
    }
    return { x, z, d: Math.hypot(x - u.x, z - u.z) };
  }

  // ---------- morale ----------
  moraleMod(u) {
    const g = this.g;
    if (u.side !== g.defender) {
      // the blood is up: men carrying the assault to the walls hold on longer
      const k = u.order.k;
      return k === 'ram' || k === 'stower' || k === 'wall' || u.lv === 1 || this.inside(u.cx, u.cz) ? 8 : 0;
    }
    if (this.inSettlement(u.cx, u.cz, this.walls ? 2 : 25)) return (this.walls ? 12 : 6) + (this.unitUp(u) ? 4 : 0);
    return 0;
  }
  defInside(u) { return u.side === this.g.defender && this.inSettlement(u.cx, u.cz, this.walls ? 2 : 25); }

  // ---------- deployment ----------
  setWall(u, p) {
    const b = this.b, S = b.s.sol;
    u.lv = 1; u.wp = this.loop.wrap(p); u.wf = this.wallFiles(u); u.xfer = -1;
    u.order = { k: 'wall', p: u.wp };
    for (const i of u.soldiers) if (S.al[i] === 1) { S.lv[i] = 1; S.xf[i] = 0; }
    const [x, z, nx, nz] = this.loop.pt(u.wp);
    u.x = x; u.z = z; u.a = Math.atan2(nx, nz);
  }
  setGround(u) {
    const S = this.b.s.sol;
    u.lv = 0; u.xfer = -1;
    for (const i of u.soldiers) if (S.al[i] === 1) { S.lv[i] = 0; S.xf[i] = 0; }
  }
  // deployment placement near the wall puts the defenders on the wall
  deployAt(u, p) {
    if (!this.walls || u.side !== this.g.defender || u.T.cls !== 'inf') return false;
    const [wp, lat] = this.loop.paramOf(p.x, p.z);
    if (Math.abs(lat) > this.g.thick / 2 + 7) return false;
    this.setWall(u, wp);
    return true;
  }

  deploy(side) {
    const b = this.b, g = this.g, L = this.loop;
    const units = b.unitsOf(side);
    const fs = g.fs;
    if (side === g.attacker) {
      const z = g.frontZ - fs * 205;
      const hint = [0, fs];
      b.place(lineLayout(units, { x: -150, z }, { x: 150, z }, hint));
      return;
    }
    const P = g.plaza;
    if (!this.walls) {
      const z = g.frontZ + fs * 10;
      b.place(lineLayout(units, { x: P.x - 70, z }, { x: P.x + 70, z }, [0, -fs]));
      return;
    }
    const ranged = units.filter((u) => u.T.role === 'ranged');
    const melee = units.filter((u) => u.T.cls === 'inf' && u.T.role !== 'ranged').sort((a, c) => (c.T.def + c.T.armor) - (a.T.def + a.T.armor));
    const rest = units.filter((u) => u.T.cls === 'cav');
    const G = g.gates[0];
    // archers on the front wall either side of the gate
    ranged.forEach((u, k) => {
      const w = u.alive * u.T.spacing * 0.95 / this.W.ranks;
      const off = (G.w / 2 + 8 + w / 2 + Math.floor(k / 2) * (w + 6)) * (k % 2 ? 1 : -1);
      this.setWall(u, G.p + off);
    });
    const placements = [];
    // the gate guard: the stoutest spearmen in a line behind the gate
    const guard = melee.shift();
    const inward = [-G.nx, -G.nz];
    if (guard) {
      const c = { x: G.x + inward[0] * 16, z: G.z + inward[1] * 16 };
      placements.push(...lineLayout([guard], { x: c.x - G.tx * 14, z: c.z - G.tz * 14 }, { x: c.x + G.tx * 14, z: c.z + G.tz * 14 }, [G.nx, G.nz]));
    }
    // a second gate gets a guard too
    if (g.gates[1] && melee.length) {
      const G2 = g.gates[1], u = melee.shift();
      const c = { x: G2.x - G2.nx * 16, z: G2.z - G2.nz * 16 };
      placements.push(...lineLayout([u], { x: c.x - G2.tx * 12, z: c.z - G2.tz * 12 }, { x: c.x + G2.tx * 12, z: c.z + G2.tz * 12 }, [G2.nx, G2.nz]));
    }
    // melee on the walls when there are enough men; reserves at the plaza
    const onWall = melee.length >= 3 ? melee.splice(0, Math.min(2, melee.length - 1)) : [];
    onWall.forEach((u, k) => {
      const frontEdge = g.defender ? 0 : 2;
      const p = L.P[frontEdge] + L.len[frontEdge] * (k % 2 ? 0.8 : 0.2);
      this.setWall(u, p);
    });
    const reserve = [...melee, ...rest];
    if (reserve.length) {
      const z = P.z - fs * (P.r * 0.3);
      placements.push(...lineLayout(reserve, { x: P.x - P.r * 1.6, z }, { x: P.x + P.r * 1.6, z }, [0, -fs]));
    }
    b.place(placements);
    for (const u of units) if (u.lv !== 1 && u.T.canBrace && u === guard) u.stance = 'brace';
  }
}

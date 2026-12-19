// Real-time battle simulation. Every soldier is simulated; the state is plain JSON so it can be saved.
// No rendering here: the renderer reads b.s and draws it.
import { rand, clamp } from './rng.js';
import { makeTerrain, PLAY } from './terrain.js';
import { TYPES } from './units.js';
import { fwd, right, spacingOf, rankGap, depthOf, lineLayout } from './formation.js';
import { makeSiege, SiegeRT, CAPTURE } from './siege.js';

export const DT = 0.05; // fixed step, 20 Hz
const CELL = 4, GRID = 250, GOFF = 500; // spatial hash over 1000 m

const ZONES = [
  { x0: -330, x1: 330, z0: -400, z1: -150 },
  { x0: -330, x1: 330, z0: 150, z1: 400 },
];

// siege: { defender: 0|1, walls: 0-3, kind: 'castle'|'city', equipment: { rams, ladders, towers } }
// army.units entries are a type name, or { type, men } for a unit that has lost men in earlier battles.
export function createBattle({ seed = 1, armies, playerSide = 0, siege = null }) {
  const sg = siege ? makeSiege(siege, seed) : null;
  const s = {
    v: 1, seed, rng: (seed * 2654435761) >>> 0, time: 0, phase: 'deploy', winner: -1, playerSide,
    sides: armies.map((a, i) => ({ name: a.name, color: a.color, color2: a.color2, genDead: false, zone: sg ? sg.zones[i] : ZONES[i] })),
    units: [], sol: { x: [], z: [], vx: [], vz: [], hp: [], al: [], u: [], tg: [], cd: [], st: [], hd: [], sw: [], am: [] },
    proj: [], ai: [{}, {}], stats: [{ lost: 0, kills: 0 }, { lost: 0, kills: 0 }],
  };
  if (sg) { s.siege = sg.g; s.sol.lv = []; s.sol.xf = []; s.siegeTaken = false; }
  armies.forEach((army, side) => {
    for (const entry of army.units) {
      const type = typeof entry === 'string' ? entry : entry.type;
      const T = TYPES[type];
      const men = typeof entry === 'string' ? T.men : clamp(Math.round(entry.men ?? T.men), 1, T.men);
      const u = {
        id: s.units.length, side, type, x: 0, z: 0, a: side ? Math.PI : 0, files: T.files, alive: men, men: T.men, start: men,
        order: { k: 'idle' }, stance: 'normal', faw: true, run: false, morale: T.morale, shock: 0, stam: 100,
        state: 'ok', routs: 0, rallyT: 0, charge: 0, engaged: false, meleeT: 0, moving: false, speed: 0,
        kills: 0, lost: 0, cx: 0, cz: 0, rearW: 0, flankW: 0, kW: 0, lW: 0, fireT: -1, fleeX: 0, fleeZ: 0, soldiers: [],
        ammo: T.ammo || 0,
      };
      if (sg) Object.assign(u, { lv: 0, xfer: -1, wp: 0, wf: 1, gf: 0, gt: 0, upT: 0 });
      for (let k = 0; k < men; k++) {
        const i = s.sol.x.length;
        u.soldiers.push(i);
        s.sol.x.push(0); s.sol.z.push(0); s.sol.vx.push(0); s.sol.vz.push(0); s.sol.hp.push(T.hp); s.sol.al.push(1);
        s.sol.u.push(u.id); s.sol.tg.push(-1); s.sol.cd.push(0); s.sol.st.push(0); s.sol.hd.push(u.a); s.sol.sw.push(0);
        s.sol.am.push(T.ammo || 0);
        if (sg) { s.sol.lv.push(0); s.sol.xf.push(0); }
      }
      s.units.push(u);
    }
  });
  const b = new Battle(s);
  for (let side = 0; side < 2; side++) b.autoDeploy(side);
  return b;
}

export class Battle {
  constructor(s) {
    this.s = s;
    const g = s.siege;
    if (g) {
      const rx = g.hw + 30, rz = g.hd + 30;
      this.terrain = makeTerrain(s.seed, {
        flat: { x: g.cx, z: g.cz, hw: rx, hd: rz, m: 90 },
        // no woods on the settlement or across the approach to it
        clear: (x, z, r) => (Math.abs(x - g.cx) < rx + r + 30 && Math.abs(z - g.cz) < rz + r + 30) || (Math.abs(x) < 260 + r && (z - g.frontZ) * g.fs < r + 20),
      });
    } else this.terrain = makeTerrain(s.seed);
    for (const u of s.units) Object.defineProperty(u, 'T', { value: TYPES[u.type], enumerable: false, writable: true });
    this.lvA = g ? s.sol.lv : null;
    this.sg = g ? new SiegeRT(this) : null;
    const n = s.sol.x.length;
    this.head = new Int32Array(GRID * GRID);
    this.next = new Int32Array(n);
    this.h = new Float32Array(n);
    this.events = [];
    s.tick = s.tick || 0; s.mT = s.mT || 0;
    this.tick = s.tick;
    for (let i = 0; i < n; i++) this.h[i] = this.hOf(i);
    for (const u of s.units) this.centroid(u);
    if (this.sg) this.sg.pre();
  }

  // height of a soldier's feet: the ground, or the wall walk, or partway up a ladder
  hOf(i) {
    const S = this.s.sol;
    const h = this.terrain.height(S.x[i], S.z[i]);
    return this.lvA && this.lvA[i] !== 0 ? h + this.lvA[i] * this.s.siege.walk : h;
  }
  // height a unit shoots from
  uH(u) {
    const h = this.heightAt(u.cx, u.cz);
    return this.sg && this.sg.unitUp(u) ? h + this.s.siege.walk : h;
  }

  static load(json) { return new Battle(typeof json === 'string' ? JSON.parse(json) : json); }
  save() { return JSON.stringify(this.s); }

  unitsOf(side) { return this.s.units.filter((u) => u.side === side); }
  active(u) { return u.alive > 0 && (u.state === 'ok' || u.state === 'waver'); }

  // ---------- deployment ----------
  autoDeploy(side) {
    if (this.sg) { this.sg.deploy(side); return; }
    const z = side ? 225 : -225;
    const hint = side ? [0, -1] : [0, 1];
    const A = { x: side ? 140 : -140, z }, B = { x: side ? -140 : 140, z };
    this.place(lineLayout(this.unitsOf(side), A, B, hint));
  }

  inZone(side, x, z) {
    const Z = this.s.sides[side].zone;
    return { x: clamp(x, Z.x0, Z.x1), z: clamp(z, Z.z0, Z.z1) };
  }

  // Deployment: units jump to their places. In battle: a move order.
  place(placements, run = false) {
    const s = this.s;
    for (const p of placements) {
      const u = s.units[p.id];
      if (!u || u.alive === 0) continue;
      if (s.phase === 'deploy') {
        const q = this.inZone(u.side, p.x, p.z);
        if (this.sg && this.sg.deployAt(u, q)) { this.snapSoldiers(u); this.centroid(u); continue; }
        if (this.sg && u.lv === 1) this.sg.setGround(u);
        u.x = q.x; u.z = q.z; u.a = p.a; u.files = p.files ?? u.files;
        u.order = { k: 'idle' };
        this.snapSoldiers(u);
        this.centroid(u);
      } else {
        if (!this.active(u)) continue;
        u.order = { k: 'move', x: p.x, z: p.z, a: p.a, files: p.files ?? u.files };
        u.run = run; u.engaged = false;
        if (u.stance === 'brace') u.stance = 'normal';
      }
    }
  }

  orderAttack(ids, targetId, run = false) {
    const t = this.s.units[targetId];
    for (const id of ids) {
      const u = this.s.units[id];
      if (!u || !this.active(u) || !t || t.side === u.side) continue;
      u.order = { k: 'attack', tgt: targetId, via: null };
      u.run = run;
      if (u.stance === 'brace') u.stance = 'normal';
    }
  }
  orderAttackVia(id, targetId, via, run = true) {
    this.orderAttack([id], targetId, run);
    const u = this.s.units[id];
    if (u.order.k === 'attack') u.order.via = via;
  }
  halt(ids) {
    for (const id of ids) {
      const u = this.s.units[id];
      if (!this.active(u)) continue;
      u.order = { k: 'idle' }; u.engaged = false;
    }
  }
  setStance(ids, stance) {
    for (const id of ids) {
      const u = this.s.units[id];
      if (!u || u.alive === 0) continue;
      if (stance === 'brace' && !u.T.canBrace) continue;
      if (stance === 'loose' && u.T.cls === 'cav') continue;
      u.stance = u.stance === stance ? 'normal' : stance;
      if (u.stance === 'brace') { u.order = { k: 'idle' }; u.engaged = false; }
    }
  }
  // siege orders: push a ram to a gate, carry ladders or push a siege tower to a stretch of wall, man the walls
  orderRam(id, gate) { return this.sg ? this.sg.orderRam(id, gate) : false; }
  orderWall(ids, p) { return this.sg ? this.sg.orderWall(ids, p) : 0; }
  orderTower(id, p) { return this.sg ? this.sg.orderTower(id, p) : false; }
  setRun(ids, run) { for (const id of ids) { const u = this.s.units[id]; if (u) u.run = run; } }
  setFireAtWill(ids, on) { for (const id of ids) { const u = this.s.units[id]; if (u) u.faw = on; } }

  begin() { if (this.s.phase === 'deploy') { this.s.phase = 'battle'; this.events.push({ k: 'begin' }); } }

  // ---------- geometry ----------
  slotOf(u, k) {
    if (u.lv === 1) return this.sg.wallSlot(u, k);
    const sp = spacingOf(u), rg = rankGap(u);
    const files = Math.max(1, Math.min(u.gf || u.files, u.alive));
    const rank = Math.floor(k / files), file = k % files;
    const inRank = Math.min(files, u.alive - rank * files);
    const lat = (file - (inRank - 1) / 2) * sp + (rank % 2 ? sp * 0.25 : 0);
    const [fx, fz] = fwd(u.a), [rx, rz] = right(u.a);
    return [u.x + rx * lat - fx * (rank * rg + rg * 0.5), u.z + rz * lat - fz * (rank * rg + rg * 0.5)];
  }
  snapSoldiers(u) {
    const S = this.s.sol;
    let k = 0;
    for (const i of u.soldiers) {
      if (S.al[i] !== 1) continue;
      const [x, z] = this.slotOf(u, k++);
      S.x[i] = x; S.z[i] = z; S.vx[i] = 0; S.vz[i] = 0; S.hd[i] = u.a;
      this.h[i] = this.hOf(i);
    }
  }
  centroid(u) {
    const S = this.s.sol;
    let x = 0, z = 0, n = 0;
    for (const i of u.soldiers) if (S.al[i] === 1) { x += S.x[i]; z += S.z[i]; n++; }
    u.alive = n;
    if (n) { u.cx = x / n; u.cz = z / n; }
    return n;
  }

  buildGrid() {
    const S = this.s.sol, head = this.head, next = this.next;
    head.fill(-1);
    for (let i = 0; i < S.x.length; i++) {
      if (S.al[i] !== 1) continue;
      const gx = clamp(((S.x[i] + GOFF) / CELL) | 0, 0, GRID - 1), gz = clamp(((S.z[i] + GOFF) / CELL) | 0, 0, GRID - 1);
      const c = gx + gz * GRID;
      next[i] = head[c]; head[c] = i;
    }
  }
  // nearest living enemy soldier (not routing unless allowed) within r of (x,z)
  nearestEnemy(x, z, side, r, allowRout = true, i = -1) {
    const S = this.s.sol, U = this.s.units;
    const g0x = clamp(((x - r + GOFF) / CELL) | 0, 0, GRID - 1), g1x = clamp(((x + r + GOFF) / CELL) | 0, 0, GRID - 1);
    const g0z = clamp(((z - r + GOFF) / CELL) | 0, 0, GRID - 1), g1z = clamp(((z + r + GOFF) / CELL) | 0, 0, GRID - 1);
    let best = -1, bd = r * r;
    for (let gz = g0z; gz <= g1z; gz++) for (let gx = g0x; gx <= g1x; gx++) {
      for (let j = this.head[gx + gz * GRID]; j !== -1; j = this.next[j]) {
        const v = U[S.u[j]];
        if (v.side === side) continue;
        if (!allowRout && v.state !== 'ok' && v.state !== 'waver') continue;
        if (i >= 0 && this.sg && !this.sg.canMelee(i, j)) continue;
        const d = (S.x[j] - x) ** 2 + (S.z[j] - z) ** 2;
        if (d < bd) { bd = d; best = j; }
      }
    }
    return best;
  }

  // ---------- main step ----------
  step(dt = DT) {
    const s = this.s;
    if (s.phase !== 'battle') return;
    s.time += dt;
    this.tick = ++s.tick;
    const S = s.sol;
    if (this.sg) this.sg.pre();
    for (let i = 0; i < S.x.length; i++) if (S.al[i] === 1) this.h[i] = this.hOf(i);
    this.buildGrid();
    for (const u of s.units) if (u.alive > 0) this.updateUnit(u, dt);
    s.mT += dt;
    if (s.mT >= 0.25 - 1e-9) { for (const u of s.units) if (u.alive > 0) this.updateMorale(u, s.mT); s.mT = 0; }
    this.updateSoldiers(dt);
    this.separate();
    if (this.sg) this.sg.post(dt);
    this.updateProjectiles(dt);
    for (const u of s.units) if (u.alive > 0) this.centroid(u);
    this.checkEnd();
  }

  unitSpeed(u) {
    const T = u.T;
    let v = u.run ? T.run : T.walk;
    if (u.state === 'rout' || u.state === 'shattered') v = T.run * 1.05;
    const st = u.stam;
    if (st < 15) v *= 0.75; else if (st < 35) v *= 0.9;
    if (u.stance === 'loose') v *= 1.05;
    return v;
  }

  turnToward(u, a, rate, dt) {
    let d = a - u.a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const m = rate * dt;
    u.a += Math.abs(d) <= m ? d : Math.sign(d) * m;
    return Math.abs(d) <= m;
  }

  // how far the men are from their places: the formation waits for stragglers
  cohesion(u) {
    const S = this.s.sol;
    let err = 0, k = 0, n = 0;
    for (let q = 0; q < u.soldiers.length && n < 12; q += 5) {
      const i = u.soldiers[q];
      if (S.al[i] !== 1) continue;
      const [x, z] = this.slotOf(u, Math.min(k, u.alive - 1));
      err += Math.hypot(S.x[i] - x, S.z[i] - z); n++; k += 5;
    }
    return n ? err / n : 0;
  }

  updateUnit(u, dt) {
    const s = this.s, T = u.T;
    u.charge = Math.max(0, u.charge - dt);
    u.rearW *= Math.exp(-dt / 3); u.flankW *= Math.exp(-dt / 3);
    u.kW *= Math.exp(-dt / 10); u.lW *= Math.exp(-dt / 10);
    const wasMoving = u.moving;
    u.moving = false;
    if (u.state === 'rout' || u.state === 'shattered') {
      if (this.tick % 20 === u.id % 20) this.computeFlee(u);
      u.engaged = false;
      this.fatigue(u, dt, 'run');
      return;
    }
    const o = u.order;
    const speed = this.unitSpeed(u);
    let stepTo = null, faceA = null;
    if (this.sg && this.sg.unitStep(u, dt)) {
      // handled by the siege rules (walls, ladders, rams)
    } else if (o.k === 'move') {
      const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz);
      if (d > 0.5) {
        if (d > 8) faceA = Math.atan2(dx, dz);
        stepTo = { x: o.x, z: o.z, d };
      } else {
        u.files = o.files;
        if (this.turnToward(u, o.a, 1.2, dt)) u.order = { k: 'idle' };
      }
      if (d <= 8) { this.turnToward(u, o.a, 1.0, dt); u.files = o.files; }
    } else if (o.k === 'attack') {
      const t = s.units[o.tgt];
      if (!t || t.alive === 0 || (t.state === 'shattered' && Math.hypot(t.cx - u.cx, t.cz - u.cz) > 120)) {
        u.order = { k: 'idle' }; u.engaged = false;
      } else if (o.via) {
        const d = Math.hypot(o.via.x - u.x, o.via.z - u.z);
        if (d < 12) o.via = null;
        else { stepTo = { x: o.via.x, z: o.via.z, d }; faceA = Math.atan2(o.via.x - u.x, o.via.z - u.z); }
      } else if (T.role === 'ranged' && u.ammo > 0 && !u.engaged) {
        const range = T.range + (this.uH(u) - this.uH(t)) * 1.5;
        const d = Math.hypot(t.cx - u.cx, t.cz - u.cz);
        faceA = Math.atan2(t.cx - u.cx, t.cz - u.cz);
        if (d > range * 0.92) stepTo = { x: t.cx, z: t.cz, d: d - range * 0.85 };
        else this.turnToward(u, faceA, 1.5, dt);
        u.fireT = t.id;
      } else {
        const d = Math.hypot(t.cx - u.x, t.cz - u.z);
        faceA = Math.atan2(t.cx - u.x, t.cz - u.z);
        const contact = depthOf(t) / 2 + 3;
        if (!u.engaged) {
          if (d < 30 && T.cls === 'inf' && u.stam > 25) u.run = true; // final charge
          if (d < 55 && T.cls === 'cav') u.run = true;
          if (d < contact + 4 || this.fightingCount(u) > u.alive * 0.15) {
            u.engaged = true;
            if (u.speed > T.run * 0.55) { u.charge = 3; this.events.push({ k: 'charge', x: u.x, z: u.z, cav: T.cls === 'cav' }); }
          } else stepTo = { x: t.cx, z: t.cz, d: Math.max(0, d - contact) };
        } else {
          // keep the anchor near the fight so the formation follows it
          if (d > 45) u.engaged = false;
          u.x += (t.cx - u.x) * 0.02; u.z += (t.cz - u.z) * 0.02;
          this.turnToward(u, faceA, 0.6, dt);
        }
      }
    }
    if (stepTo) this.advance(u, stepTo, faceA, dt, speed);
    else if (!u.moving) u.speed = 0;
    if (wasMoving && !u.moving && o.k !== 'attack') u.run = false;

    // firing target
    if (T.role === 'ranged' && this.tick % 10 === u.id % 10) {
      if (!(o.k === 'attack' && s.units[o.tgt] && u.fireT === o.tgt)) u.fireT = -1;
      if (u.fireT < 0 && u.faw && u.ammo > 0 && !u.moving) u.fireT = this.pickMissileTarget(u);
    }
    if (u.engaged) u.meleeT += dt; else u.meleeT = 0;
    this.fatigue(u, dt, u.moving ? (u.run ? 'run' : 'walk') : u.engaged ? 'fight' : 'rest');
  }

  // move a unit's anchor toward stepTo; the formation waits for stragglers
  advance(u, stepTo, faceA, dt, speed = null) {
    const T = u.T;
    if (speed == null) speed = this.unitSpeed(u);
    else if (speed < 0) speed = Math.min(this.unitSpeed(u), -speed);
    if (this.sg) {
      const r = this.sg.route(u, stepTo);
      if (r !== stepTo) { stepTo = r; if (r.d > 0.5) faceA = Math.atan2(r.x - u.x, r.z - u.z); }
    }
    if (faceA != null) this.turnToward(u, faceA, T.cls === 'cav' ? 1.4 : 1.0, dt);
    const coh = this.cohesion(u);
    const mul = coh > 8 ? 0.35 : coh > 4 ? 0.7 : 1;
    const step = Math.min(stepTo.d, speed * mul * dt);
    const dx = stepTo.x - u.x, dz = stepTo.z - u.z, dd = Math.hypot(dx, dz) || 1;
    u.x += (dx / dd) * step; u.z += (dz / dd) * step;
    u.moving = step > 0.01;
    u.speed = step / dt;
  }

  fightingCount(u) {
    const S = this.s.sol;
    let n = 0;
    for (const i of u.soldiers) if (S.al[i] === 1 && S.tg[i] >= 0) n++;
    return n;
  }

  heightAt(x, z) { return this.terrain.height(x, z); }

  pickMissileTarget(u) {
    let best = -1, bs = Infinity;
    const range = u.T.range;
    for (const t of this.s.units) {
      if (t.side === u.side || t.alive === 0) continue;
      const d = Math.hypot(t.cx - u.cx, t.cz - u.cz);
      if (d > range + (this.uH(u) - this.uH(t)) * 1.5) continue;
      let sc = d;
      if (t.state === 'rout' || t.state === 'shattered') sc += 120;
      if (t.engaged) sc += 60; // avoid shooting into a melee where our own men are
      if (sc < bs) { bs = sc; best = t.id; }
    }
    return best;
  }

  fatigue(u, dt, mode) {
    const heavy = 1 + u.T.armor / 15;
    const r = mode === 'run' ? -0.9 * heavy : mode === 'walk' ? -0.08 * heavy : mode === 'fight' ? -0.45 * heavy : 0.5;
    u.stam = clamp(u.stam + r * dt, 0, 100);
  }

  computeFlee(u) {
    // run away from the nearest enemies, toward home
    const s = this.s;
    if (this.sg && this.sg.defInside(u)) {
      // nowhere to run inside the walls: fall back to the plaza
      const P = s.siege.plaza;
      u.fleeX = P.x + ((u.id * 7) % 11 - 5) * 2; u.fleeZ = P.z + ((u.id * 3) % 7 - 3) * 2;
      return;
    }
    let ex = 0, ez = 0, n = 0;
    for (const t of s.units) {
      if (t.side === u.side || !this.active(t)) continue;
      const d = Math.hypot(t.cx - u.cx, t.cz - u.cz);
      if (d < 150) { const w = 1 / (d + 10); ex += (u.cx - t.cx) * w; ez += (u.cz - t.cz) * w; n++; }
    }
    const home = u.side ? 1 : -1;
    let dx = n ? ex : 0, dz = (n ? ez : 0);
    const l = Math.hypot(dx, dz) || 1;
    dx = dx / l + 0; dz = dz / l + home * 0.8;
    const l2 = Math.hypot(dx, dz) || 1;
    u.fleeX = u.cx + (dx / l2) * 600; u.fleeZ = u.cz + (dz / l2) * 600;
  }

  updateMorale(u, dt) {
    const s = this.s, T = u.T;
    u.shock = Math.max(0, u.shock - dt * 1.3);
    const loss = 1 - u.alive / (u.start || u.men);
    let M = T.morale - loss * 40 - u.shock;
    const side = s.sides[u.side];
    const gen = s.units.find((g) => g.side === u.side && g.T.role === 'general');
    if (gen && gen !== u && this.active(gen) && Math.hypot(gen.cx - u.cx, gen.cz - u.cz) < 80) M += 10;
    if (side.genDead) M -= 12;
    M -= Math.min(26, u.rearW * 1.6) + Math.min(12, u.flankW * 0.6);
    const st = u.stam;
    M -= st < 15 ? 15 : st < 35 ? 8 : st < 60 ? 3 : 0;
    let routing = 0;
    for (const f of s.units) {
      if (f === u || f.side !== u.side || f.alive === 0) continue;
      if ((f.state === 'rout' || f.state === 'shattered') && Math.hypot(f.cx - u.cx, f.cz - u.cz) < 90) routing++;
    }
    M -= Math.min(18, routing * 6);
    if (u.engaged && u.kW > u.lW * 1.5 + 1) M += 8;
    if (u.stance === 'brace') M += 4;
    const inside = this.sg ? this.sg.defInside(u) : false;
    if (this.sg) M += this.sg.moraleMod(u);
    u.morale = clamp(M, 0, 100);

    if (u.state === 'ok' || u.state === 'waver') {
      if (M < 6) this.rout(u);
      else u.state = M < 25 ? 'waver' : 'ok';
    } else if (u.state === 'rout') {
      const near = this.nearestEnemy(u.cx, u.cz, u.side, inside ? 25 : 45, false) >= 0;
      u.rallyT = near ? 0 : u.rallyT + dt;
      if (u.rallyT > (inside ? 3 : 7) && M > (inside ? 12 : 18)) {
        u.state = 'waver'; u.shock *= 0.5; u.order = { k: 'idle' }; u.engaged = false; u.run = false;
        u.x = u.cx; u.z = u.cz; u.a = u.side ? Math.PI : 0;
        this.events.push({ k: 'rally', id: u.id, x: u.cx, z: u.cz });
      }
    }
  }

  rout(u) {
    const s = this.s;
    u.routs++;
    u.state = u.routs >= 3 || u.alive / (u.start || u.men) < 0.15 ? 'shattered' : 'rout';
    u.engaged = false; u.order = { k: 'idle' }; u.rallyT = 0; u.stance = 'normal';
    if (this.sg) { u.lv = 0; u.xfer = -1; u.gf = 0; u.gt = 0; }
    this.computeFlee(u);
    this.events.push({ k: 'rout', id: u.id, side: u.side, x: u.cx, z: u.cz });
    for (const f of s.units) {
      if (f !== u && f.side === u.side && f.alive && Math.hypot(f.cx - u.cx, f.cz - u.cz) < 90) f.shock += 6;
    }
  }

  // ---------- soldiers ----------
  updateSoldiers(dt) {
    const s = this.s, S = s.sol, U = s.units;
    const slotIdx = new Map();
    for (let i = 0; i < S.x.length; i++) {
      if (S.al[i] !== 1) continue;
      const u = U[S.u[i]], T = u.T;
      let k = slotIdx.get(u.id) || 0; slotIdx.set(u.id, k + 1);
      S.sw[i] = Math.max(0, S.sw[i] - dt);
      S.cd[i] -= dt;
      if (this.lvA && S.xf[i] !== 0) { this.sg.climb(i, dt); continue; }
      if (S.st[i] > 0) { S.st[i] -= dt; S.vx[i] *= 0.8; S.vz[i] *= 0.8; this.move(i, dt); continue; }
      let gx, gz, vmax;
      const routing = u.state === 'rout' || u.state === 'shattered';
      if (routing) {
        gx = u.fleeX; gz = u.fleeZ; vmax = T.run * 1.05; S.tg[i] = -1;
        if (this.sg) { const r = this.sg.goal(i, u, gx, gz); if (!r) continue; gx = r[0]; gz = r[1]; }
      } else {
        let [sx, sz] = this.slotOf(u, k);
        if (this.sg) { const r = this.sg.goal(i, u, sx, sz); if (!r) continue; sx = r[0]; sz = r[1]; }
        gx = sx; gz = sz;
        const far = Math.hypot(sx - S.x[i], sz - S.z[i]);
        vmax = Math.min(T.run, this.unitSpeed(u) * (far > 3 ? 1.35 : 1.05) + (far > 1 ? 0.6 : 0));
        // look for someone to fight, staggered so every man searches ~3 times a second
        if ((i + this.tick) % 6 === 0 || (S.tg[i] >= 0 && S.al[S.tg[i]] !== 1)) {
          const r = u.engaged ? 14 : 3.6;
          S.tg[i] = this.nearestEnemy(S.x[i], S.z[i], u.side, this.lvA && S.lv[i] === 1 ? r + 2.5 : r, true, this.sg ? i : -1);
          if (S.tg[i] < 0 && u.engaged && u.order.k === 'attack') S.tg[i] = this.nearestOf(U[u.order.tgt], S.x[i], S.z[i], this.sg ? i : -1);
        }
        const j = S.tg[i];
        if (j >= 0 && S.al[j] === 1 && (!this.sg || this.sg.canMelee(i, j))) {
          const dx = S.x[j] - S.x[i], dz = S.z[j] - S.z[i], d = Math.hypot(dx, dz);
          const reach = T.reach + U[S.u[j]].T.rad;
          const free = u.engaged || Math.hypot(sx - S.x[i], sz - S.z[i]) < 4 || d < reach + 0.5;
          if (d > 40 || !free) S.tg[i] = -1;
          else {
            S.hd[i] = Math.atan2(dx, dz);
            if (d > reach) { gx = S.x[j]; gz = S.z[j]; vmax = u.engaged ? Math.max(this.unitSpeed(u), T.walk * 1.3) : T.walk; }
            else {
              gx = S.x[i]; gz = S.z[i];
              if (S.cd[i] <= 0) { this.strike(i, j, u); S.cd[i] = (T.cls === 'cav' ? 1.5 : 1.25) * (0.75 + 0.5 * rand(s)); }
            }
          }
        } else S.tg[i] = -1;
        // missiles
        if (S.tg[i] < 0 && T.role === 'ranged' && u.fireT >= 0 && !u.moving && S.am[i] > 0 && S.cd[i] <= 0) {
          this.fire(i, u, U[u.fireT]);
          S.cd[i] = T.reload * (0.85 + 0.3 * rand(s));
        }
        if (S.tg[i] < 0) {
          if (T.role === 'ranged' && u.fireT >= 0 && !u.moving) { const t = U[u.fireT]; S.hd[i] = Math.atan2(t.cx - S.x[i], t.cz - S.z[i]); }
          else if (far < 1) S.hd[i] = u.a;
        }
      }
      // steer
      const dx = gx - S.x[i], dz = gz - S.z[i], d = Math.hypot(dx, dz);
      let tvx = 0, tvz = 0;
      if (d > 0.15) { const v = Math.min(vmax, d * 2.5); tvx = (dx / d) * v; tvz = (dz / d) * v; }
      const acc = (T.cls === 'cav' ? 5 : 8) * dt;
      const ax = tvx - S.vx[i], az = tvz - S.vz[i], al = Math.hypot(ax, az);
      if (al > acc) { S.vx[i] += (ax / al) * acc; S.vz[i] += (az / al) * acc; } else { S.vx[i] = tvx; S.vz[i] = tvz; }
      if (routing || (S.tg[i] < 0 && d > 1.5)) { const v2 = S.vx[i] ** 2 + S.vz[i] ** 2; if (v2 > 0.3) S.hd[i] = Math.atan2(S.vx[i], S.vz[i]); }
      this.move(i, dt);
      if (routing && (Math.abs(S.x[i]) > PLAY || Math.abs(S.z[i]) > PLAY)) { S.al[i] = 2; u.alive--; }
    }
  }

  nearestOf(t, x, z, i = -1) {
    if (!t) return -1;
    const S = this.s.sol;
    let best = -1, bd = Infinity;
    for (const j of t.soldiers) {
      if (S.al[j] !== 1) continue;
      if (i >= 0 && !this.sg.canMelee(i, j)) continue;
      const d = (S.x[j] - x) ** 2 + (S.z[j] - z) ** 2;
      if (d < bd) { bd = d; best = j; }
    }
    return best;
  }

  move(i, dt) {
    const S = this.s.sol, T = this.s.units[S.u[i]].T;
    let mul = 1;
    const x = S.x[i], z = S.z[i];
    const vx = S.vx[i], vz = S.vz[i];
    if (vx * vx + vz * vz > 0.01 && !(this.lvA && this.lvA[i] !== 0)) {
      if (this.terrain.forestAt(x, z)) mul *= T.cls === 'cav' ? 0.55 : 0.78;
      const h1 = this.terrain.height(x + vx * 0.3, z + vz * 0.3);
      const sp = Math.hypot(vx, vz) * 0.3 || 1;
      mul *= clamp(1 - ((h1 - this.h[i]) / sp) * 1.2, 0.6, 1.12);
    }
    S.x[i] = x + vx * dt * mul; S.z[i] = z + vz * dt * mul;
    this.h[i] = this.lvA ? this.hOf(i) : this.terrain.height(S.x[i], S.z[i]);
  }

  separate() {
    const S = this.s.sol, U = this.s.units, head = this.head, next = this.next;
    this.buildGrid();
    const lv = this.lvA, xf = this.s.sol.xf;
    for (let i = 0; i < S.x.length; i++) {
      if (S.al[i] !== 1) continue;
      if (lv && xf[i] !== 0) continue;
      const Ti = U[S.u[i]].T;
      const gx = clamp(((S.x[i] + GOFF) / CELL) | 0, 1, GRID - 2), gz = clamp(((S.z[i] + GOFF) / CELL) | 0, 1, GRID - 2);
      for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
        for (let j = head[gx + ox + (gz + oz) * GRID]; j !== -1; j = next[j]) {
          if (j <= i) continue;
          if (lv && (lv[j] !== lv[i] || xf[j] !== 0)) continue;
          const Tj = U[S.u[j]].T;
          const dx = S.x[j] - S.x[i], dz = S.z[j] - S.z[i];
          const min = Ti.rad + Tj.rad;
          const d2 = dx * dx + dz * dz;
          if (d2 >= min * min || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), push = (min - d) * 0.5;
          const wi = Tj.mass / (Ti.mass + Tj.mass), wj = Ti.mass / (Ti.mass + Tj.mass);
          const nx = dx / d, nz = dz / d;
          S.x[i] -= nx * push * wi * 2 * 0.6; S.z[i] -= nz * push * wi * 2 * 0.6;
          S.x[j] += nx * push * wj * 2 * 0.6; S.z[j] += nz * push * wj * 2 * 0.6;
        }
      }
    }
  }

  // ---------- combat ----------
  armorFactor(armor, ap) { return ap ? Math.max(0.35, 1 - armor * 0.035) : Math.max(0.15, 1 - armor * 0.075); }
  fatigueMods(u) {
    const st = u.stam;
    return st < 15 ? [-3, -2] : st < 35 ? [-2, -1] : st < 60 ? [-1, 0] : [0, 0];
  }

  strike(i, j, u) {
    const s = this.s, S = s.sol, v = s.units[S.u[j]], A = u.T, B = v.T;
    S.sw[i] = 0.45;
    const [fa] = this.fatigueMods(u), [, vfd] = this.fatigueMods(v);
    let atk = A.atk + fa + clamp((this.h[i] - this.h[j]) * 0.3, -3, 3);
    if (B.cls === 'cav' && A.antiCav) atk += A.antiCav;
    // where is the blow coming from, relative to the defender's facing?
    const [vfx, vfz] = fwd(v.a);
    const dx = S.x[i] - S.x[j], dz = S.z[i] - S.z[j], dl = Math.hypot(dx, dz) || 1;
    let cos = (vfx * dx + vfz * dz) / dl;
    let def = B.def + vfd;
    if (this.lvA && this.lvA[j] === 1) {
      // on the walkway men fight face to face, and defenders have the parapet
      cos = 1;
      if (v.side === s.siege.defender) def += 1;
    }
    const routing = v.state === 'rout' || v.state === 'shattered';
    const braced = v.stance === 'brace' && cos > 0.35 && !routing;
    let charging = u.charge > 0;
    if (charging && braced && A.cls === 'cav') {
      // horses run onto braced spears: no charge bonus, and the spears strike back hard
      charging = false;
      atk -= 2;
      u.shock += 0.8;
      if (!this.countering) { this.countering = true; this.strike(j, i, v); this.countering = false; }
    }
    if (charging) atk += A.charge * (u.charge / 3);
    if (routing) def = 0;
    else if (cos > 0.35) def += B.shield;
    else if (cos > -0.4) { def *= 0.6; v.flankW += 1; }
    else { def = 0; v.rearW += 1; }
    if (braced) def += 3;
    const p = clamp(0.35 + 0.04 * (atk - def), 0.06, 0.92);
    if (rand(s) < p) {
      let dmg = A.dmg * this.armorFactor(B.armor, A.ap || (B.cls === 'cav' && A.antiCav)) * (charging ? 1 + A.charge / 12 : 1) * (0.8 + 0.4 * rand(s));
      if (B.cls === 'cav' && A.antiCav) dmg *= 1 + A.antiCav / 8;
      S.hp[j] -= dmg;
      if (charging && A.mass > 2 && B.mass < 2 && !braced && S.st[j] <= 0 && rand(s) < 0.6) {
        // knocked flying
        S.st[j] = 0.7 + rand(s) * 0.5;
        S.vx[j] = (-dx / dl) * 4.5; S.vz[j] = (-dz / dl) * 4.5;
      }
      if (S.hp[j] <= 0) this.kill(j, u);
    }
  }

  kill(j, killer) {
    const s = this.s, S = s.sol, v = s.units[S.u[j]];
    S.al[j] = 0; S.tg[j] = -1;
    v.alive--; v.lost++; v.lW += 1; v.shock += 130 / v.men;
    s.stats[v.side].lost++;
    if (killer) { killer.kills++; killer.kW += 1; s.stats[killer.side].kills++; }
    this.events.push({ k: 'death', x: S.x[j], z: S.z[j] });
    if (v.alive <= 0) {
      this.events.push({ k: 'destroyed', id: v.id });
      if (v.T.role === 'general') {
        s.sides[v.side].genDead = true;
        for (const f of s.units) if (f.side === v.side && f.alive) f.shock += 18;
        this.events.push({ k: 'genDead', side: v.side });
      }
    }
  }

  fire(i, u, t) {
    const s = this.s, S = s.sol, T = u.T;
    const j = t.soldiers[Math.floor(rand(s) * t.soldiers.length)];
    let tx = t.cx, tz = t.cz;
    if (S.al[j] === 1) { tx = S.x[j]; tz = S.z[j]; }
    const d = Math.hypot(tx - S.x[i], tz - S.z[i]);
    if (d > T.range * 1.15 + 20) return;
    const flight = 0.6 + d / 60;
    if (S.al[j] === 1) { tx += S.vx[j] * flight * 0.8; tz += S.vz[j] * flight * 0.8; }
    const spread = 0.8 + d * T.accuracy;
    const ang = rand(s) * Math.PI * 2, rr = spread * Math.sqrt(-2 * Math.log(rand(s) + 1e-9)) * 0.7;
    tx += Math.cos(ang) * rr; tz += Math.sin(ang) * rr;
    S.am[i]--; S.sw[i] = 0.5;
    const pr = { x0: S.x[i], z0: S.z[i], y0: this.h[i] + 1.6, x1: tx, z1: tz, t: 0, T: flight, side: u.side, u: u.id, ap: T.map, dmg: T.mdmg, bolt: T.map };
    if (this.lvA && S.al[j] === 1 && this.lvA[j] > 0) pr.y1 = this.h[j] + 0.8;
    s.proj.push(pr);
    if (this.tick % 3 === 0) this.events.push({ k: 'loose', x: S.x[i], z: S.z[i], bolt: T.map });
    // the unit's ammunition is the average of its men's
    if ((i & 7) === 0) {
      let a = 0, n = 0;
      for (const q of u.soldiers) if (S.al[q] === 1) { a += S.am[q]; n++; }
      u.ammo = n ? a / n : 0;
    }
  }

  updateProjectiles(dt) {
    const s = this.s, S = s.sol, U = s.units;
    const keep = [];
    for (const p of s.proj) {
      p.t += dt;
      if (p.t < p.T) { keep.push(p); continue; }
      // landed: find a man within 0.85 m
      let best = -1, bd = 0.85 * 0.85;
      const gx = clamp(((p.x1 + GOFF) / CELL) | 0, 0, GRID - 1), gz = clamp(((p.z1 + GOFF) / CELL) | 0, 0, GRID - 1);
      for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
        const c = clamp(gx + ox, 0, GRID - 1) + clamp(gz + oz, 0, GRID - 1) * GRID;
        for (let j = this.head[c]; j !== -1; j = this.next[j]) {
          if (S.al[j] !== 1) continue;
          const d = (S.x[j] - p.x1) ** 2 + (S.z[j] - p.z1) ** 2;
          const r = U[S.u[j]].T.rad;
          if (d < bd + r * r) { bd = d; best = j; }
        }
      }
      if (best >= 0) {
        const v = U[S.u[best]], B = v.T;
        let hit = v.side === p.side ? 0.5 : 0.85;
        const [vfx, vfz] = fwd(v.a);
        const dx = p.x0 - p.x1, dz = p.z0 - p.z1, dl = Math.hypot(dx, dz) || 1;
        if ((vfx * dx + vfz * dz) / dl > 0.3) hit *= 1 - B.shield * 0.09;
        if (v.stance === 'loose') hit *= 0.8;
        if (this.sg) hit *= this.sg.cover(best, v);
        if (rand(s) < hit) {
          S.hp[best] -= p.dmg * this.armorFactor(B.armor, p.ap) * (0.8 + 0.4 * rand(s));
          v.shock += s.siege && v.side === s.siege.attacker ? 0.12 : 0.25;
          if (S.hp[best] <= 0) {
            this.kill(best, U[p.u]);
            if (p.u < 0) s.stats[p.side].kills++;
          }
        }
      }
      if (s.proj.length < 3000) this.events.push({ k: 'land', x: p.x1, z: p.z1, hit: best >= 0 });
    }
    s.proj = keep;
  }

  checkEnd() {
    const s = this.s;
    if (s.phase !== 'battle') return;
    const act = [0, 1].map((side) => s.units.some((u) => u.side === side && this.active(u)));
    if (s.siege) {
      const g = s.siege, d = g.defender, a = g.attacker;
      let w = -1;
      if (!act[a]) w = d;
      else if (!act[d] || g.capT >= CAPTURE) w = a;
      else if (s.time > g.limit) w = d;
      if (w < 0) return;
      s.phase = 'over'; s.winner = w; s.siegeTaken = w === a;
      this.events.push({ k: 'end', winner: w, taken: s.siegeTaken });
      return;
    }
    if (!act[0] || !act[1] || s.time > 1800) {
      s.phase = 'over';
      if (act[0] && !act[1]) s.winner = 0;
      else if (act[1] && !act[0]) s.winner = 1;
      else s.winner = this.strength(0) >= this.strength(1) ? 0 : 1;
      this.events.push({ k: 'end', winner: s.winner });
    }
  }

  strength(side) {
    let v = 0;
    for (const u of this.s.units) {
      if (u.side !== side || u.alive === 0) continue;
      const T = u.T;
      const w = (T.atk + T.def + T.armor + T.charge * 0.5 + (T.range ? 6 : 0)) * (T.hp / 10);
      v += u.alive * w * (this.active(u) ? 1 : 0.15);
    }
    return v;
  }
}

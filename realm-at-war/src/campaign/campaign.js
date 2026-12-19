// Campaign state and rules in action: armies, settlements, money, sieges, battles, turns.
// The state (c.s) is plain JSON, so a save game is simply JSON.stringify(c.s).
import { rand } from '../sim/rng.js';
import { TYPES } from '../sim/units.js';
import { FACTIONS, SETTLEMENTS, WARS, START_YEAR } from './data.js';
import {
  TURNS_PER_YEAR, MOVE_PER_TURN, ARMY_MAX, BUILDINGS, POP_FOR_LEVEL, LEVEL_COST, RECRUIT, UPKEEP, NAMES,
  wallsOf, income, growth, order, recruitOptions, recruitSlots,
} from './rules.js';

const START_POP = [0, 900, 2200, 5000, 9000, 15000];
export const REACH = 16; // how close an army must get to attack
const pick = (s, arr) => arr[Math.floor(rand(s) * arr.length)];

export function newCampaign(world, player, seed = (Math.random() * 1e9) | 0) {
  const s = {
    v: 1, seed, rng: seed >>> 0, turn: 0, player, nid: 1, log: [], pending: [], over: null,
    factions: {}, settlements: [], armies: [],
  };
  for (const [id, f] of Object.entries(FACTIONS)) {
    s.factions[id] = { id, gold: id === 'rebels' ? 0 : 2500, alive: true, capital: -1, rel: {}, ai: {}, used: [] };
  }
  for (const a of Object.keys(FACTIONS)) for (const b of Object.keys(FACTIONS)) {
    if (a === b) continue;
    s.factions[a].rel[b] = a === 'rebels' || b === 'rebels' ? 'war' : 'peace';
  }
  for (const [a, b] of WARS) { s.factions[a].rel[b] = 'war'; s.factions[b].rel[a] = 'war'; }
  SETTLEMENTS.forEach(([name, , , owner, kind, level, cap, cult], i) => {
    const [x, z] = world.towns[i];
    const st = {
      id: i, name, x, z, owner, kind, level, pop: START_POP[level] * (0.85 + rand(s) * 0.3) | 0,
      b: { barracks: 1, farms: level > 1 ? 1 : 0, market: kind === 'city' && level > 1 ? 1 : 0, temple: level > 2 ? 1 : 0 },
      build: null, queue: [], garrison: [], tax: 1, order: 1, besieged: false, unrest: 0,
      culture: cult || FACTIONS[owner].culture, coastal: world.coast[world.idx(x, z)] <= 2,
    };
    if (level >= 2) st.b.range = 1;
    if (kind === 'castle' && level >= 2) st.b.stables = 1;
    if (st.coastal && level >= 2) st.b.port = 1;
    if (cap) s.factions[owner].capital = i;
    s.settlements.push(st);
  });
  const c = new Campaign(world, s);
  // garrisons and starting armies
  for (const st of s.settlements) {
    const f = FACTIONS[st.owner];
    const n = st.owner === 'rebels' ? 2 + st.level : 1 + st.level;
    for (let k = 0; k < n; k++) st.garrison.push(c.unit(k % 3 === 2 && st.b.range ? 'archers' : k % 4 === 3 && st.level > 1 ? 'serjeants' : 'spears'));
    void f;
  }
  for (const id of Object.keys(FACTIONS)) {
    if (id === 'rebels') continue;
    const f = s.factions[id];
    const cap = s.settlements[f.capital];
    if (!cap) continue;
    const big = s.settlements.filter((t) => t.owner === id).sort((a, b) => b.level - a.level);
    big.slice(0, big.length >= 4 ? 2 : 1).forEach((t, k) => {
      const units = k === 0
        ? (big.length >= 4 ? ['spears', 'spears', 'serjeants', 'archers', 'archers', 'menAtArms', 'sergeants', 'knights'] : ['spears', 'spears', 'archers', 'serjeants', 'sergeants', 'knights'])
        : ['spears', 'spears', 'archers', 'sergeants'];
      const a = c.newArmy(id, t.x, t.z, units, true);
      a.inside = t.id;
      if (k === 0) a.gen.leader = true;
    });
  }
  c.refresh();
  return c;
}

export class Campaign {
  constructor(world, s) {
    this.w = world;
    this.s = s;
    this.events = []; // UI-facing events of the current action
  }
  static load(world, json) { return new Campaign(world, typeof json === 'string' ? JSON.parse(json) : json); }
  save() { return JSON.stringify(this.s); }

  get year() { return START_YEAR + Math.floor(this.s.turn / TURNS_PER_YEAR); }
  get season() { return this.s.turn % TURNS_PER_YEAR === 0 ? 'Summer' : 'Winter'; }
  f(id) { return this.s.factions[id]; }
  atWar(a, b) { return a !== b && this.s.factions[a]?.rel[b] === 'war'; }
  army(id) { return this.s.armies.find((a) => a.id === id); }
  log(text, fid = null, kind = '') { this.s.log.push({ t: this.s.turn, text, fid, kind }); if (this.s.log.length > 120) this.s.log.shift(); }

  unit(type) { return { type, men: TYPES[type].men, xp: 0 }; }

  newArmy(owner, x, z, types, withGeneral) {
    const s = this.s;
    const a = { id: s.nid++, owner, x, z, units: [], mp: MOVE_PER_TURN, path: null, inside: -1, siege: null, gen: null };
    if (withGeneral) {
      a.gen = this.newGeneral(owner);
      a.units.push(this.unit('general'));
    }
    for (const t of types) a.units.push(this.unit(t));
    s.armies.push(a);
    return a;
  }

  newGeneral(owner) {
    const f = this.s.factions[owner];
    const cul = FACTIONS[owner].culture;
    let name = pick(this.s, NAMES[cul] || NAMES.west);
    let n = 0;
    while (f.used.includes(name) && n++ < 10) name = pick(this.s, NAMES[cul] || NAMES.west);
    f.used.push(name);
    return { name, stars: 1 + Math.floor(rand(this.s) * 3), age: 20 + Math.floor(rand(this.s) * 25), wins: 0 };
  }

  // ---------- derived ----------
  settlementsOf(fid) { return this.s.settlements.filter((t) => t.owner === fid); }
  armiesOf(fid) { return this.s.armies.filter((a) => a.owner === fid); }
  armiesIn(sid) { return this.s.armies.filter((a) => a.inside === sid); }

  unitValue(u) {
    const T = TYPES[u.type];
    return u.men * (T.atk + T.def + T.armor + T.charge * 0.5 + (T.range ? 7 : 0)) * (T.hp / 10) * (1 + (u.xp || 0) * 0.08);
  }
  armyValue(a) { return a.units.reduce((v, u) => v + this.unitValue(u), 0) * (a.gen ? 1 + a.gen.stars * 0.05 : 1); }
  defenseValue(t) {
    let v = t.garrison.reduce((n, u) => n + this.unitValue(u), 0);
    for (const a of this.armiesIn(t.id)) v += this.armyValue(a);
    return v;
  }
  factionValue(fid) {
    let v = 0;
    for (const a of this.armiesOf(fid)) v += this.armyValue(a);
    for (const t of this.settlementsOf(fid)) v += t.garrison.reduce((n, u) => n + this.unitValue(u), 0);
    return v;
  }
  upkeep(fid) {
    let up = 0, free = 0;
    for (const t of this.settlementsOf(fid)) { let g = 0; for (const u of t.garrison) g += UPKEEP[u.type] || 100; up += g; free += Math.min(g, (t.level + 1) * (t.kind === 'castle' ? 140 : 100)); }
    for (const a of this.armiesOf(fid)) for (const u of a.units) up += UPKEEP[u.type] || 100;
    return Math.max(0, Math.round(up - free));
  }
  incomeOf(fid) { return this.settlementsOf(fid).reduce((n, t) => n + income(t, this.s.factions[fid]), 0); }

  refresh() {
    // drop empty armies, and generals whose bodyguard is gone
    for (const a of this.s.armies) {
      a.units = a.units.filter((u) => u.men >= 3);
      if (a.gen && !a.units.some((u) => u.type === 'general')) a.gen = null;
    }
    this.s.armies = this.s.armies.filter((a) => a.units.length > 0);
    for (const t of this.s.settlements) {
      const f = this.s.factions[t.owner];
      const cap = this.s.settlements[f.capital];
      const men = t.garrison.reduce((n, u) => n + u.men, 0) + this.armiesIn(t.id).reduce((n, a) => n + a.units.reduce((m, u) => m + u.men, 0), 0);
      const same = FACTIONS[t.owner].religion === religionOfCulture(t.culture);
      t.order = order(t, f, cap, men, same);
    }
  }

  // ---------- movement ----------
  blockedFor(a, target) {
    // foreign armies and settlements hold the ground around them
    const w = this.w;
    if (!this._blk || this._blk.length !== w.cols * w.rows) { this._blk = new Uint32Array(w.cols * w.rows); this._bgen = 0; }
    const blk = this._blk, gen = ++this._bgen;
    const mark = (x, z, r) => {
      const c0 = Math.floor((x - r) / w.cell), c1 = Math.floor((x + r) / w.cell), r0 = Math.floor((z - r) / w.cell), r1 = Math.floor((z + r) / w.cell);
      for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) blk[cc + rr * w.cols] = gen;
    };
    for (const o of this.s.armies) if (o.owner !== a.owner && o !== target && o.inside < 0) mark(o.x, o.z, 8);
    for (const t of this.s.settlements) if (t.owner !== a.owner && t !== target) mark(t.x, t.z, 7);
    return (i) => blk[i] === gen;
  }

  planPath(a, x, z, target = null) {
    const fromPort = a.inside >= 0 && this.s.settlements[a.inside].coastal && (this.s.settlements[a.inside].b.port || 0) > 0;
    const block = this.blockedFor(a, target);
    let p = this.w.path(a.x, a.z, x, z, { block });
    if (fromPort) {
      const ps = this.w.path(a.x, a.z, x, z, { block, sea: true });
      if (ps && (!p || ps.costs[ps.costs.length - 1] < p.costs[p.costs.length - 1] * 0.8)) p = ps;
    }
    return p;
  }

  // order an army to a point or a target ({army} or {settlement}); moves as far as this turn allows
  order(aid, x, z, target = null) {
    const a = this.army(aid);
    if (!a || a.mp <= 0) return { ok: false, why: 'No movement left this turn' };
    const tgtObj = target?.army != null ? this.army(target.army) : target?.settlement != null ? this.s.settlements[target.settlement] : null;
    if (tgtObj) { x = tgtObj.x; z = tgtObj.z; }
    const p = this.planPath(a, x, z, tgtObj);
    if (!p) return { ok: false, why: 'No route there' };
    a.path = { pts: p.pts, costs: p.costs, target };
    return this.advance(a);
  }

  // walk along the stored path as far as movement points allow
  advance(a) {
    const P = a.path;
    if (!P) return { ok: true, moved: [] };
    const start = P.costs[0];
    let k = 0;
    const tgt = P.target;
    const tgtObj = tgt?.army != null ? this.army(tgt.army) : tgt?.settlement != null ? this.s.settlements[tgt.settlement] : null;
    while (k + 1 < P.pts.length && P.costs[k + 1] - start <= a.mp) {
      k++;
      if (tgtObj && Math.hypot(P.pts[k][0] - tgtObj.x, P.pts[k][1] - tgtObj.z) < REACH * 0.7) break;
    }
    const moved = P.pts.slice(0, k + 1);
    if (k > 0) {
      if (a.siege) this.liftSiege(a);
      a.inside = -1;
      a.mp -= P.costs[k] - start;
      a.x = P.pts[k][0]; a.z = P.pts[k][1];
    }
    const rest = { pts: P.pts.slice(k), costs: P.costs.slice(k), target: P.target };
    a.path = rest.pts.length > 1 ? rest : null;
    let result = { ok: true, moved, arrived: !a.path };
    // arrived at something?
    if (tgtObj && Math.hypot(a.x - tgtObj.x, a.z - tgtObj.z) <= REACH) {
      a.path = null;
      result = { ...result, ...this.interact(a, tgt) };
    } else if (!a.path) {
      // entered one of our settlements?
      const t = this.s.settlements.find((q) => q.owner === a.owner && Math.hypot(q.x - a.x, q.z - a.z) < 6);
      if (t) { a.inside = t.id; a.x = t.x; a.z = t.z; }
      this.mergeAt(a);
    }
    return result;
  }

  // an army that ends its move on a friendly army joins it (two generals stay apart)
  mergeAt(a) {
    for (const o of this.s.armies) {
      if (o === a || o.owner !== a.owner || Math.hypot(o.x - a.x, o.z - a.z) > 4) continue;
      if (o.units.length + a.units.length > ARMY_MAX || (a.gen && o.gen)) continue;
      if (a.gen) o.gen = a.gen;
      o.units.push(...a.units);
      o.units.sort((p, q) => (q.type === 'general') - (p.type === 'general'));
      o.mp = Math.min(o.mp, a.mp);
      if (a.inside >= 0) o.inside = a.inside;
      this.s.armies = this.s.armies.filter((q) => q !== a);
      return o;
    }
    return a;
  }

  // ---------- interactions ----------
  interact(a, tgt) {
    if (tgt.army != null) {
      const d = this.army(tgt.army);
      if (!d) return {};
      if (d.owner === a.owner) { this.mergeAt(Object.assign(a, { x: d.x, z: d.z })); return { merged: true }; }
      if (!this.atWar(a.owner, d.owner)) this.declareWar(a.owner, d.owner);
      if (d.inside >= 0) return this.interact(a, { settlement: d.inside });
      a.mp = 0;
      return this.battle({ kind: 'field', att: a.id, def: d.id });
    }
    const t = this.s.settlements[tgt.settlement];
    if (t.owner === a.owner) { a.inside = t.id; a.x = t.x; a.z = t.z; this.mergeAt(a); return { entered: t.id }; }
    if (!this.atWar(a.owner, t.owner)) this.declareWar(a.owner, t.owner);
    a.mp = 0;
    if (this.defenseValue(t) <= 0) { this.capture(t, a); return { captured: t.id }; }
    if (!a.siege) { a.siege = { sid: t.id, turns: 0 }; t.besieged = true; this.log(`${a.gen?.name ?? 'An army'} lays siege to ${t.name}`, a.owner, 'siege'); this.events.push({ k: 'siege', sid: t.id, aid: a.id }); }
    return { siege: t.id };
  }

  liftSiege(a) {
    const t = this.s.settlements[a.siege.sid];
    a.siege = null;
    if (t && !this.s.armies.some((o) => o.siege && o.siege.sid === t.id)) t.besieged = false;
  }

  siegeEquipment(a) {
    const n = a.siege.turns;
    return { rams: n >= 1 ? Math.min(2, n) : 0, ladders: n >= 1 ? 3 : 0, towers: n >= 2 ? 2 : 0 };
  }
  canAssault(a) {
    if (!a.siege) return false;
    const t = this.s.settlements[a.siege.sid];
    return wallsOf(t) === 0 || a.siege.turns >= 1;
  }
  assault(aid) {
    const a = this.army(aid);
    if (!a || !this.canAssault(a)) return { ok: false };
    return this.battle({ kind: 'siege', att: a.id, sid: a.siege.sid });
  }

  // A battle: player involvement -> pending (the UI asks fight or auto-resolve); otherwise resolved now.
  battle(b) {
    const att = this.army(b.att);
    const defOwner = b.kind === 'siege' ? this.s.settlements[b.sid].owner : this.army(b.def).owner;
    b.attOwner = att.owner; b.defOwner = defOwner;
    if (att.owner === this.s.player || defOwner === this.s.player) {
      this.s.pending.push(b);
      return { battle: b };
    }
    this.autoResolve(b);
    return { resolved: b };
  }

  // armies as the battle simulation wants them: up to 20 units each side
  battleArmies(b) {
    const att = this.army(b.att);
    let defUnits, defName;
    if (b.kind === 'siege') {
      const t = this.s.settlements[b.sid];
      defUnits = [...this.armiesIn(t.id).flatMap((a) => a.units), ...t.garrison];
      defName = t.name;
    } else { defUnits = this.army(b.def).units; defName = null; }
    const mk = (owner, units) => {
      const F = FACTIONS[owner];
      return { name: F.name, color: F.color, color2: F.color2, units: units.slice(0, ARMY_MAX).map((u) => ({ type: u.type, men: u.men })) };
    };
    return { att: mk(att.owner, att.units), def: mk(b.defOwner, defUnits), defName, attUnits: att.units.slice(0, ARMY_MAX), defUnits: defUnits.slice(0, ARMY_MAX) };
  }

  autoResolve(b) {
    const s = this.s;
    const A = this.battleArmies(b);
    const att = this.army(b.att);
    const val = (units) => units.reduce((v, u) => v + this.unitValue(u), 0);
    let va = val(A.attUnits) * (att.gen ? 1 + att.gen.stars * 0.06 : 1);
    let vd = val(A.defUnits);
    if (b.kind === 'siege') {
      const t = s.settlements[b.sid];
      vd *= 1 + wallsOf(t) * 0.22;
      if (wallsOf(t) > 0 && !this.siegeEquipment(att).rams && !this.siegeEquipment(att).ladders) vd *= 3;
    } else { const d = this.army(b.def); if (d.gen) vd *= 1 + d.gen.stars * 0.06; }
    va *= 0.8 + rand(s) * 0.4; vd *= 0.8 + rand(s) * 0.4;
    const attWins = va > vd;
    const ratio = attWins ? vd / va : va / vd; // loser/winner strength
    const lossW = 0.08 + ratio * 0.3, lossL = 0.45 + (1 - ratio) * 0.4;
    const apply = (units, frac) => units.map((u) => ({ start: u.men, alive: Math.max(0, Math.round(u.men * (1 - frac * (0.7 + rand(s) * 0.6)))) }));
    const res = { winner: attWins ? 'att' : 'def', att: apply(A.attUnits, attWins ? lossW : lossL), def: apply(A.defUnits, attWins ? lossL : lossW), auto: true };
    return this.applyBattle(b, res);
  }

  // res: { winner: 'att'|'def', att: [{alive}], def: [{alive}] } in the order of battleArmies()
  applyBattle(b, res) {
    const s = this.s;
    s.pending = s.pending.filter((p) => p !== b);
    const att = this.army(b.att);
    if (!att) return {};
    const A = this.battleArmies(b);
    const setMen = (units, r) => units.forEach((u, i) => { if (r[i]) u.men = r[i].alive; });
    setMen(A.attUnits, res.att);
    setMen(A.defUnits, res.def);
    const clean = (arr) => arr.filter((u) => u.men >= 3);
    const winnerOwner = res.winner === 'att' ? b.attOwner : b.defOwner;
    const loserOwner = res.winner === 'att' ? b.defOwner : b.attOwner;
    const out = { winner: winnerOwner, loser: loserOwner, kind: b.kind };
    // generals: no bodyguard left means the general is dead
    const genCheck = (a) => {
      if (!a) return;
      a.units = clean(a.units);
      if (a.gen && !a.units.some((u) => u.type === 'general')) { this.log(`${a.gen.name} has fallen in battle`, a.owner, 'death'); a.gen = null; }
      if (!a.units.length) s.armies = s.armies.filter((q) => q !== a);
    };
    if (b.kind === 'field') {
      const def = this.army(b.def);
      genCheck(att); genCheck(def);
      const win = res.winner === 'att' ? att : def, lose = res.winner === 'att' ? def : att;
      if (win && win.gen && this.army(win.id)) win.gen.wins++;
      if (win) for (const u of win.units) u.xp = Math.min(9, (u.xp || 0) + 0.5);
      if (lose && this.army(lose.id)) this.retreat(lose, win);
      this.log(`Battle: ${FACTIONS[winnerOwner].short} defeat ${FACTIONS[loserOwner].short}`, null, 'battle');
    } else {
      const t = s.settlements[b.sid];
      t.garrison = clean(t.garrison);
      for (const a of this.armiesIn(t.id)) genCheck(a);
      genCheck(att);
      if (res.winner === 'att' && this.army(att.id)) {
        // defenders who survived are cut down or flee
        for (const a of this.armiesIn(t.id)) s.armies = s.armies.filter((q) => q !== a);
        t.garrison = [];
        this.capture(t, att);
        out.captured = t.id;
      } else if (this.army(att.id)) {
        this.liftSiege(att);
        this.retreat(att, null, t);
      }
    }
    this.refresh();
    this.checkDeaths();
    return out;
  }

  retreat(a, from, place = null) {
    const ox = from ? from.x : place ? place.x : a.x + 1, oz = from ? from.z : place ? place.z : a.z;
    let dx = a.x - ox, dz = a.z - oz;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    for (let tries = 0; tries < 12; tries++) {
      const ang = (tries % 2 ? 1 : -1) * Math.ceil(tries / 2) * 0.45;
      const rx = dx * Math.cos(ang) - dz * Math.sin(ang), rz = dx * Math.sin(ang) + dz * Math.cos(ang);
      const x = a.x + rx * 30, z = a.z + rz * 30;
      if (this.w.isLand(x, z)) { a.x = x; a.z = z; a.inside = -1; a.mp = 0; a.path = null; if (a.siege) this.liftSiege(a); return; }
    }
    // trapped: the army is lost
    this.s.armies = this.s.armies.filter((q) => q !== a);
  }

  capture(t, a) {
    const s = this.s;
    const old = t.owner;
    t.owner = a.owner;
    t.garrison = []; t.queue = []; t.build = null; t.besieged = false; t.unrest = 0.35;
    for (const o of s.armies) if (o.siege && o.siege.sid === t.id) o.siege = null;
    a.inside = t.id; a.x = t.x; a.z = t.z; a.siege = null;
    if (s.factions[old] && s.factions[old].capital === t.id) {
      const rest = this.settlementsOf(old).sort((p, q) => q.pop - p.pop);
      s.factions[old].capital = rest.length ? rest[0].id : -1;
    }
    this.log(`${FACTIONS[a.owner].short} take ${t.name} from ${FACTIONS[old].short}`, null, 'capture');
    this.events.push({ k: 'capture', sid: t.id, by: a.owner, from: old });
    if (a.owner === s.player) s.pendingCapture = t.id;
    else if (s.factions[a.owner].gold < 1000 && rand(s) < 0.5) this.sack(t);
    this.checkDeaths();
  }
  sack(t) {
    const gold = Math.round(t.pop * 0.35);
    this.s.factions[t.owner].gold += gold;
    t.pop = Math.round(t.pop * 0.75);
    t.unrest += 0.2;
    return gold;
  }

  declareWar(a, b) {
    if (this.atWar(a, b)) return;
    this.s.factions[a].rel[b] = 'war'; this.s.factions[b].rel[a] = 'war';
    this.log(`${FACTIONS[a].short} declare war on ${FACTIONS[b].short}`, null, 'war');
    this.events.push({ k: 'war', a, b });
  }
  makePeace(a, b) {
    this.s.factions[a].rel[b] = 'peace'; this.s.factions[b].rel[a] = 'peace';
    this.log(`${FACTIONS[a].short} and ${FACTIONS[b].short} make peace`, null, 'peace');
  }
  ally(a, b) {
    this.s.factions[a].rel[b] = 'ally'; this.s.factions[b].rel[a] = 'ally';
    this.log(`${FACTIONS[a].short} and ${FACTIONS[b].short} form an alliance`, null, 'peace');
  }

  // AI answer to a player's proposal
  proposal(from, to, kind) {
    const vf = this.factionValue(from) + 1, vt = this.factionValue(to) + 1;
    const ai = this.s.factions[to].ai;
    const weary = ai.warTurns?.[from] || 0;
    if (kind === 'peace') return vt < vf * 0.9 || weary > 8 || rand(this.s) < 0.15;
    if (kind === 'ally') return this.s.factions[to].rel[from] === 'peace' && FACTIONS[from].religion === FACTIONS[to].religion && rand(this.s) < 0.35 + (vf / vt) * 0.1;
    return false;
  }

  checkDeaths() {
    for (const [id, f] of Object.entries(this.s.factions)) {
      if (!f.alive || id === 'rebels') continue;
      if (!this.settlementsOf(id).length && !this.armiesOf(id).length) {
        f.alive = false;
        this.log(`${FACTIONS[id].name} has been destroyed`, null, 'death');
        this.events.push({ k: 'destroyed', fid: id });
        if (id === this.s.player) this.s.over = 'defeat';
      }
    }
    if (this.settlementsOf(this.s.player).length >= 45 && !this.s.over) this.s.over = 'victory';
  }

  // ---------- settlements ----------
  buildOptions(t) {
    const out = [];
    const f = this.s.factions[t.owner];
    if (t.level < 5 && !t.build) {
      const need = POP_FOR_LEVEL[t.level];
      out.push({ key: 'level', label: `Upgrade to ${t.kind === 'city' ? ['Town', 'Large Town', 'City', 'Large City'][t.level - 1] : ['Wooden Castle', 'Castle', 'Fortress', 'Citadel'][t.level - 1]}`, cost: LEVEL_COST[t.level], turns: 2 + t.level, ok: t.pop >= need, why: t.pop >= need ? '' : `needs ${need} people` });
    }
    for (const [key, B] of Object.entries(BUILDINGS)) {
      if (B.coastal && !t.coastal) continue;
      const cur = t.b[key] || 0;
      if (cur >= B.levels.length) continue;
      const [name, cost, turns, minLevel] = B.levels[cur];
      out.push({ key, label: name, cost, turns, ok: t.level >= minLevel, why: t.level >= minLevel ? '' : `needs a larger settlement` });
    }
    return out.map((o) => ({ ...o, afford: f.gold >= o.cost }));
  }
  startBuild(t, key) {
    if (t.build) return false;
    const o = this.buildOptions(t).find((q) => q.key === key);
    if (!o || !o.ok || !o.afford) return false;
    this.s.factions[t.owner].gold -= o.cost;
    t.build = { key, turns: o.turns, cost: o.cost };
    return true;
  }
  cancelBuild(t) { if (!t.build) return; this.s.factions[t.owner].gold += t.build.cost; t.build = null; }

  recruit(t, type) {
    const f = this.s.factions[t.owner];
    const r = recruitOptions(t, FACTIONS[t.owner].culture).find((q) => q.type === type);
    if (!r || f.gold < r.cost || t.queue.length >= recruitSlots(t) * 2) return false;
    f.gold -= r.cost;
    t.queue.push({ type, cost: r.cost });
    return true;
  }
  unqueue(t, k) { const q = t.queue.splice(k, 1)[0]; if (q) this.s.factions[t.owner].gold += q.cost; }

  // units leave the garrison as a new army (led by a captain)
  leadOut(t, idxs) {
    const units = idxs.sort((a, b) => b - a).map((i) => t.garrison.splice(i, 1)[0]).filter(Boolean).reverse();
    if (!units.length) return null;
    const a = { id: this.s.nid++, owner: t.owner, x: t.x, z: t.z, units, mp: MOVE_PER_TURN, path: null, inside: t.id, siege: null, gen: null };
    this.s.armies.push(a);
    return a;
  }
  // units of an army inside a settlement stay behind as garrison
  leaveBehind(a, idxs) {
    if (a.inside < 0) return;
    const t = this.s.settlements[a.inside];
    const keep = [];
    a.units.forEach((u, i) => { if (idxs.includes(i) && u.type !== 'general') t.garrison.push(u); else keep.push(u); });
    a.units = keep;
    if (!a.units.length) this.s.armies = this.s.armies.filter((q) => q !== a);
  }

  // ---------- turns ----------
  // the player ends the turn: AI factions move, then the world advances
  endTurn(aiTurn) {
    const s = this.s;
    this.events = [];
    for (const id of Object.keys(s.factions)) {
      if (id === s.player || !s.factions[id].alive) continue;
      aiTurn(this, id);
    }
    this.advanceWorld();
  }

  advanceWorld() {
    const s = this.s;
    s.turn++;
    for (const [id, f] of Object.entries(s.factions)) {
      if (!f.alive) continue;
      const inc = this.incomeOf(id), up = this.upkeep(id);
      f.gold += inc - up;
      f.lastIncome = inc; f.lastUpkeep = up;
      if (f.gold < -500 && id !== 'rebels') this.disbandForDebt(id);
      for (const r of Object.keys(f.rel)) if (f.rel[r] === 'war') { f.ai.warTurns = f.ai.warTurns || {}; f.ai.warTurns[r] = (f.ai.warTurns[r] || 0) + 1; }
    }
    for (const t of s.settlements) {
      // construction
      if (t.build && --t.build.turns <= 0) {
        if (t.build.key === 'level') t.level++;
        else t.b[t.build.key] = (t.b[t.build.key] || 0) + 1;
        if (t.owner === s.player) this.log(`${t.name}: ${t.build.key === 'level' ? 'the settlement has grown' : 'construction finished'}`, t.owner, 'build');
        t.build = null;
      }
      // recruitment: a few units per turn
      const n = recruitSlots(t);
      for (let k = 0; k < n && t.queue.length; k++) {
        if (t.besieged) break;
        t.garrison.push(this.unit(t.queue.shift().type));
      }
      t.pop = Math.max(400, Math.round(t.pop * (1 + growth(t))));
      t.unrest = Math.max(0, t.unrest - 0.05);
      // replenish damaged units slowly in garrison
      if (!t.besieged) for (const u of t.garrison) u.men = Math.min(TYPES[u.type].men, u.men + Math.ceil(TYPES[u.type].men * 0.15));
    }
    for (const a of s.armies) {
      a.mp = MOVE_PER_TURN * (a.units.every((u) => TYPES[u.type].cls === 'cav') ? 1.3 : 1);
      if (a.inside >= 0) for (const u of a.units) u.men = Math.min(TYPES[u.type].men, u.men + Math.ceil(TYPES[u.type].men * 0.1));
      if (a.gen && s.turn % TURNS_PER_YEAR === 0) a.gen.age++;
    }
    // sieges
    for (const a of [...s.armies]) {
      if (!a.siege) continue;
      a.siege.turns++;
      const t = s.settlements[a.siege.sid];
      const food = 3 + wallsOf(t) * 2;
      if (a.siege.turns > food) {
        for (const u of t.garrison) u.men = Math.floor(u.men * 0.85);
        t.garrison = t.garrison.filter((u) => u.men >= 3);
        if (this.defenseValue(t) <= 0) this.capture(t, a);
      }
    }
    // rebellion and new generals
    this.refresh();
    for (const t of s.settlements) {
      if (t.order < 0.25 && t.owner !== 'rebels' && !t.besieged) {
        t.revolt = (t.revolt || 0) + 1;
        if (t.revolt >= 2) this.revolt(t);
      } else t.revolt = 0;
    }
    for (const [id, f] of Object.entries(s.factions)) {
      if (!f.alive || id === 'rebels') continue;
      const gens = this.armiesOf(id).filter((a) => a.gen).length;
      const towns = this.settlementsOf(id);
      if (towns.length && gens < Math.ceil(towns.length / 3) + 1 && rand(s) < 0.18) {
        const t = towns.find((q) => q.id === f.capital) || towns[0];
        const a = this.newArmy(id, t.x, t.z, [], true);
        a.inside = t.id;
        if (id === s.player) this.log(`${a.gen.name} has come of age and joins your court at ${t.name}`, id, 'general');
      }
    }
    // armies with a long march keep going
    for (const a of [...s.armies]) if (a.path && this.army(a.id) && a.owner === s.player) this.advance(a);
    this.checkDeaths();
  }

  disbandForDebt(id) {
    const armies = this.armiesOf(id).sort((a, b) => this.armyValue(a) - this.armyValue(b));
    if (armies[0]) { const u = armies[0].units.findIndex((q) => q.type !== 'general'); if (u >= 0) armies[0].units.splice(u, 1); }
  }

  revolt(t) {
    const s = this.s;
    const old = t.owner;
    for (const a of this.armiesIn(t.id)) { a.inside = -1; this.retreat(a, t); }
    t.owner = 'rebels'; t.revolt = 0; t.unrest = 0; t.queue = []; t.build = null;
    t.garrison = [this.unit('spears'), this.unit('spears'), this.unit('archers')];
    this.log(`${t.name} rises in revolt against ${FACTIONS[old].short}!`, old, 'revolt');
    this.events.push({ k: 'revolt', sid: t.id, from: old });
    void s;
  }
}

export function religionOfCulture(c) {
  return { west: 'catholic', north: 'catholic', iberia: 'catholic', italy: 'catholic', east: 'catholic', greek: 'orthodox', rus: 'orthodox', turk: 'islam', arab: 'islam', moor: 'islam' }[c] || 'catholic';
}
export { RECRUIT };

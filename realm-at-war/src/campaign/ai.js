// Campaign AI for one faction: build, recruit, form armies, pick wars, march, besiege, assault.
import { rand } from '../sim/rng.js';
import { FACTIONS } from './data.js';
import { ARMY_MAX, recruitOptions } from './rules.js';
import { REACH } from './campaign.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function aiTurn(c, fid) {
  const s = c.s, f = s.factions[fid];
  const mine = c.settlementsOf(fid);
  if (fid === 'rebels') { rebelTurn(c); return; }
  if (!mine.length && !c.armiesOf(fid).length) return;
  const enemies = Object.keys(f.rel).filter((o) => f.rel[o] === 'war' && s.factions[o].alive);
  const threat = (t) => s.armies.filter((a) => enemies.includes(a.owner) && dist(a, t) < 140).reduce((v, a) => v + c.armyValue(a), 0);

  // ---- economy: build where the treasury allows
  for (const t of mine) {
    if (t.build || t.besieged) continue;
    const opts = c.buildOptions(t).filter((o) => o.ok && o.afford && f.gold - o.cost > 600);
    if (!opts.length) continue;
    const war = enemies.length > 0;
    const score = (o) => ({ level: 9, farms: 6, market: t.kind === 'city' ? 8 : 4, barracks: war ? 7 : 4, range: war ? 6 : 3, stables: t.kind === 'castle' ? 6 : 2, temple: t.order < 0.8 ? 9 : 3, port: 5 }[o.key] || 1) + rand(s) * 3;
    opts.sort((a, b) => score(b) - score(a));
    c.startBuild(t, opts[0].key);
  }

  // ---- recruitment: keep garrisons and a field army proportional to the realm
  const wantUnits = 6 + mine.length * 2.2 + enemies.length * 3;
  const have = c.armiesOf(fid).reduce((n, a) => n + a.units.length, 0) + mine.reduce((n, t) => n + t.garrison.length, 0);
  let room = Math.max(0, Math.round(wantUnits - have));
  const byThreat = [...mine].sort((a, b) => threat(b) - threat(a));
  for (const t of byThreat) {
    if (room <= 0 || t.besieged) break;
    const opts = recruitOptions(t, FACTIONS[fid].culture);
    if (!opts.length) continue;
    for (let k = 0; k < 2 && room > 0; k++) {
      const pref = opts.filter((o) => f.gold - o.cost > 300);
      if (!pref.length) break;
      const r = pref[Math.floor(rand(s) * pref.length)];
      if (c.recruit(t, r.type)) room--;
    }
  }

  // ---- form field armies from big garrisons
  for (const t of mine) {
    const keep = 2 + (threat(t) > 0 ? 2 : 0);
    const gen = c.armiesIn(t.id).find((a) => a.gen && a.units.length < ARMY_MAX);
    if (t.garrison.length > keep + 2) {
      const idx = t.garrison.map((_, i) => i).slice(keep).slice(0, gen ? ARMY_MAX - gen.units.length : 8);
      if (gen) { const moved = idx.sort((a, b) => b - a).map((i) => t.garrison.splice(i, 1)[0]); gen.units.push(...moved.reverse()); }
      else c.leadOut(t, idx);
    }
  }

  // ---- diplomacy
  diplomacy(c, fid);
  const enemies2 = Object.keys(f.rel).filter((o) => f.rel[o] === 'war' && s.factions[o].alive);

  // ---- armies
  for (const a of c.armiesOf(fid)) {
    if (!c.army(a.id)) continue;
    const v = c.armyValue(a);
    if (a.siege) {
      const t = s.settlements[a.siege.sid];
      if (t.owner === fid) { a.siege = null; continue; }
      const dv = c.defenseValue(t) * (1 + (t.kind === 'castle' ? 0.4 : 0.25));
      if (c.canAssault(a) && (v > dv * 1.4 || a.siege.turns >= 3)) c.assault(a.id);
      continue;
    }
    if (a.units.length < 3 && !a.gen) continue; // garrison-sized stacks stay put
    // defend a threatened home settlement first
    const danger = mine.filter((t) => threat(t) > c.defenseValue(t) * 0.8 && dist(a, t) < 260).sort((p, q) => dist(a, p) - dist(a, q))[0];
    if (danger && a.inside !== danger.id) { c.order(a.id, danger.x, danger.z, { settlement: danger.id }); continue; }
    if (!enemies2.length || a.units.length < 5) continue;
    // weak enemy army nearby?
    const foe = s.armies.filter((o) => enemies2.includes(o.owner) && o.inside < 0 && dist(a, o) < 200 && c.armyValue(o) < v * 0.8).sort((p, q) => dist(a, p) - dist(a, q))[0];
    if (foe) { c.order(a.id, foe.x, foe.z, { army: foe.id }); continue; }
    // otherwise the best settlement to take
    let best = null, bs = Infinity;
    for (const t of s.settlements) {
      if (!enemies2.includes(t.owner)) continue;
      const d = dist(a, t);
      if (d > 700) continue;
      const dv = c.defenseValue(t);
      if (dv > v * 0.9) continue;
      const sc = d + dv / Math.max(1, v) * 300 - (t.level * 20);
      if (sc < bs) { bs = sc; best = t; }
    }
    if (best) {
      const res = c.order(a.id, best.x, best.z, { settlement: best.id });
      if (!res.ok) a.ai_skip = (a.ai_skip || 0) + 1;
    }
  }
  void REACH;
}

function diplomacy(c, fid) {
  const s = c.s, f = s.factions[fid];
  const myV = c.factionValue(fid) + 1;
  const mine = c.settlementsOf(fid);
  const neighbours = new Set();
  for (const t of mine) for (const j of c.w.adj[t.id] || []) { const o = s.settlements[j]?.owner; if (o && o !== fid) neighbours.add(o); }
  const atWar = Object.keys(f.rel).filter((o) => f.rel[o] === 'war' && o !== 'rebels' && s.factions[o].alive);
  // make peace when a war goes badly or drags on
  for (const o of atWar) {
    const ov = c.factionValue(o) + 1;
    const turns = f.ai.warTurns?.[o] || 0;
    if (o === s.player) { if (ov > myV * 1.6 && turns > 6 && rand(s) < 0.08) c.makePeace(fid, o); continue; }
    if ((ov > myV * 1.3 && turns > 4 && rand(s) < 0.25) || (turns > 16 && rand(s) < 0.08)) { c.makePeace(fid, o); f.ai.warTurns[o] = 0; }
  }
  // start a war with a weaker neighbour when not busy
  if (atWar.length < 2 && rand(s) < 0.12) {
    const targets = [...neighbours].filter((o) => o !== 'rebels' && f.rel[o] === 'peace' && s.factions[o].alive && c.factionValue(o) * 1.4 < myV);
    if (targets.length) c.declareWar(fid, targets[Math.floor(rand(s) * targets.length)]);
  }
}

function rebelTurn(c) {
  // rebels only recruit a little to hold their towns
  const s = c.s;
  for (const t of c.settlementsOf('rebels')) {
    if (t.garrison.length < 2 + t.level && rand(s) < 0.3) t.garrison.push(c.unit(rand(s) < 0.6 ? 'spears' : 'archers'));
  }
}

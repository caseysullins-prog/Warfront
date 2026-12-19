// Siege battle AI for both roles. Thinks once a second; memory lives in b.s.ai[side].
// Attackers: rams on the gates, ladders and towers on the walls, archers shoot the walls, then a push to the plaza.
// Defenders: archers and some foot on the walls, a guard behind each gate, reserves and horse at the plaza.
import { groupLayout, lineLayout } from './formation.js';

const dist = (a, b) => Math.hypot(a.cx - b.cx, a.cz - b.cz);

export function siegeThink(b, side) {
  const s = b.s, m = s.ai[side];
  m.t = (m.t || 0) + 1;
  const my = s.units.filter((u) => u.side === side && b.active(u));
  const en = s.units.filter((u) => u.side !== side && b.active(u));
  if (!my.length || !en.length) return;
  if (!b.sg.walls) return side === s.siege.attacker ? openAttack(b, side, m, my, en) : openDefend(b, side, m, my, en);
  if (side === s.siege.attacker) attack(b, side, m, my, en);
  else defend(b, side, m, my, en);
}

const isMelee = (u) => u.T.cls === 'inf' && u.T.role !== 'ranged';
const isCav = (u) => u.T.cls === 'cav' && u.T.role !== 'general';

function moveTo(b, u, x, z, a = null, run = false) {
  if (u.order.k === 'move' && Math.hypot(u.order.x - x, u.order.z - z) < 4) return;
  if (Math.hypot(u.x - x, u.z - z) < 5 && u.order.k === 'idle' && u.lv !== 1) return;
  b.place(groupLayout([u], { x, z }, a), run);
}

function attackIfNew(b, u, t, run = false) {
  if (u.order.k === 'attack' && u.order.tgt === t.id) return;
  b.orderAttack([u.id], t.id, run);
}

// ---------- attackers ----------
function attack(b, side, m, my, en) {
  const s = b.s, g = s.siege, sg = b.sg, L = sg.loop, fs = g.fs;
  const breach = g.gates.some((G) => G.broken || G.open);
  const ourLadders = g.xp.filter((X) => X.side === side);
  const melee = my.filter(isMelee), ranged = my.filter((u) => u.T.role === 'ranged'), cav = my.filter(isCav);
  const gen = my.find((u) => u.T.role === 'general');
  const jobs = (m.jobs = m.jobs || {});
  const P = g.plaza;
  const G0 = g.gates[0];

  if (!m.init) {
    m.init = 1;
    const pool = melee.slice().sort((a, c) => (a.T.atk + a.T.armor) - (c.T.atk + c.T.armor));
    // the cheapest foot push the rams
    g.gates.forEach((G, gi) => {
      if (!g.eng.some((E) => E.k === 'ram' && E.st !== 'done') || !pool.length) return;
      if (g.eng.filter((E) => E.k === 'ram').length <= gi) return;
      jobs[pool.shift().id] = { k: 'ram', g: gi };
    });
    // the best fighters go up the towers and ladders
    pool.reverse();
    const spots = [];
    for (let k = 0; k < 8; k++) spots.push(G0.p + (k % 2 ? 1 : -1) * (24 + Math.floor(k / 2) * 26));
    let sp = 0;
    for (const E of g.eng) if (E.k === 'tower' && pool.length) jobs[pool.shift().id] = { k: 'tower', p: spots[sp++] };
    const ladders = Math.min(g.eq.ladders, Math.max(0, pool.length - (pool.length >= 3 ? 1 : 0)));
    for (let k = 0; k < ladders; k++) jobs[pool.shift().id] = { k: 'climb', p: spots[sp++ % spots.length] };
    for (const u of pool) jobs[u.id] = { k: 'assault' };
  }

  // the ground in front of the wall, out of bowshot from the towers
  const stageZ = g.frontZ - fs * 185;
  const enemyInside = en.filter((e) => sg.inside(e.cx, e.cz) && !sg.unitUp(e));
  const enemyUp = en.filter((e) => sg.unitUp(e));

  const assault = (u) => {
    const inside = sg.inside(u.cx, u.cz) || u.lv === 1;
    if (!breach && !inside) {
      // no gate open: use a ladder or tower our men already hold, else wait
      const X = ourLadders.find((Xp) => my.some((f) => f.lv === 1 && L.dist(f.wp, Xp.p) < 40));
      if (X && u.T.cls === 'inf') { if (u.order.k !== 'wall') b.orderWall([u.id], X.p); return; }
      if (u.order.k === 'wall' && u.lv === 0) return;
      const near = en.find((e) => dist(e, u) < 35 && !sg.inside(e.cx, e.cz));
      if (near) { attackIfNew(b, u, near, true); return; }
      moveTo(b, u, clampX(u.cx), stageZ, fs > 0 ? 0 : Math.PI);
      return;
    }
    if (u.lv === 1) { onWall(u); return; }
    const t = nearestOf(u, enemyInside.length ? enemyInside : en.filter((e) => !sg.unitUp(e)));
    if (t && (dist(t, u) < 90 || dist(t, P) < 50)) { if (!(u.order.k === 'attack' && valid(b, s.units[u.order.tgt]))) attackIfNew(b, u, t, dist(t, u) < 40); return; }
    // nobody in the way: take the plaza
    if (Math.hypot(u.cx - P.x, u.cz - P.z) > P.r * 0.6 || u.order.k !== 'move') moveTo(b, u, P.x + ((u.id % 3) - 1) * 6, P.z + (((u.id >> 2) % 3) - 1) * 6);
  };

  // men who reached the walkway: clear it, then open the gate from inside or go down to the plaza
  const onWall = (u) => {
    if (sg.upN[u.id] < u.alive * 0.6) return;
    let t = null, bd = 70;
    for (const e of enemyUp) { const d = L.dist(e.wp, u.wp); if (d < bd) { bd = d; t = e; } }
    if (t) { attackIfNew(b, u, t); return; }
    jobs[u.id] = { k: 'assault' }; // done with the walls: from here on fight like the rest
    if (!breach && G0) {
      const ix = G0.x - G0.nx * (g.thick / 2 + 5), iz = G0.z - G0.nz * (g.thick / 2 + 5);
      moveTo(b, u, ix, iz, Math.atan2(G0.nx, G0.nz), true);
      return;
    }
    moveTo(b, u, P.x, P.z);
  };

  // no way in left: sound the retreat rather than stand under the walls until dark
  const canRam = !breach && g.gates.some((G) => !G.broken && !G.open) && g.eng.some((E) => E.k === 'ram' && E.st !== 'done');
  const foot = my.filter((u) => u.T.cls === 'inf' && u.lv !== 1);
  const canClimb = g.eq.ladders > 0 || g.eng.some((E) => E.k === 'tower' && E.st !== 'done') || ourLadders.length > 0;
  const hopeless = !breach && !my.some((u) => u.lv === 1 || sg.inside(u.cx, u.cz)) && !(foot.length && (canRam || canClimb));
  m.hopeless = hopeless ? (m.hopeless || 0) + 1 : 0;
  if (m.hopeless > 40) { for (const u of my) b.rout(u); return; }

  // a ram left standing by a broken crew gets a new one
  g.gates.forEach((G, gi) => {
    if (G.broken || G.open) return;
    if (!g.eng.some((E) => E.k === 'ram' && E.st !== 'done')) return;
    if (my.some((u) => jobs[u.id] && jobs[u.id].k === 'ram' && jobs[u.id].g === gi)) return;
    const cand = my.filter((u) => u.T.cls === 'inf' && u.lv !== 1 && !sg.inside(u.cx, u.cz) && (jobs[u.id]?.k === 'assault' || (u.T.role === 'ranged' && u.ammo <= 1)))
      .sort((a, c) => dist(a, G0) - dist(c, G0))[0];
    if (cand) jobs[cand.id] = { k: 'ram', g: gi };
  });

  for (const u of my) {
    const job = jobs[u.id] || (jobs[u.id] = { k: u.T.role === 'ranged' ? 'shoot' : isCav(u) || u.T.role === 'general' ? 'horse' : 'assault' });
    if (u.lv === 1) { onWall(u); continue; }
    if (job.k === 'ram') {
      const G = g.gates[job.g];
      if (!G || G.broken || G.open) { job.k = 'assault'; continue; }
      if (u.order.k !== 'ram' && !b.orderRam(u.id, job.g)) job.k = 'assault';
      continue;
    }
    if (job.k === 'tower') {
      const E = g.eng.find((e) => e.k === 'tower' && (e.u === u.id || (e.u < 0 && e.st === 'park')));
      if (u.order.k === 'stower' || u.order.k === 'wall') continue;
      if (!E || !b.orderTower(u.id, job.p)) job.k = 'climb';
      continue;
    }
    if (job.k === 'climb') {
      if (sg.inside(u.cx, u.cz)) { job.k = 'assault'; assault(u); continue; }
      if (u.order.k === 'wall') continue;
      if (!b.orderWall([u.id], job.p)) job.k = 'assault';
      continue;
    }
    if (job.k === 'assault') { assault(u); continue; }
  }

  // archers: walk up to bowshot of the wall and shoot the men on it
  for (const u of ranged) {
    if (jobs[u.id]?.k === 'ram') continue;
    if (u.ammo <= 1) { if (breach) assault(u); continue; }
    const threat = en.find((e) => !sg.inside(e.cx, e.cz) && dist(e, u) < 40);
    if (threat) { attackIfNew(b, u, threat); continue; }
    const want = g.frontZ - fs * u.T.range * 0.7;
    if (Math.abs(u.cz - want) > 15 && u.order.k !== 'move' && !(u.order.k === 'attack' && u.fireT === u.order.tgt)) {
      moveTo(b, u, clampX(u.cx * 0.6), want, fs > 0 ? 0 : Math.PI);
      continue;
    }
    if (u.order.k === 'move') continue;
    let t = null, bd = u.T.range + 10;
    for (const e of en) {
      let d = dist(e, u);
      if (sg.unitUp(e)) d -= 30;
      if (sg.inside(e.cx, e.cz) && !sg.unitUp(e)) d += 40;
      if (d < bd) { bd = d; t = e; }
    }
    if (t) attackIfNew(b, u, t);
  }

  // horse and the lord wait out of bowshot until the gate is down, then ride for the plaza
  const horse = [...cav, ...(gen ? [gen] : [])];
  for (const u of horse) {
    const near = en.find((e) => dist(e, u) < 50 && !sg.inside(e.cx, e.cz));
    if (near) { attackIfNew(b, u, near, true); continue; }
    if (breach && (u !== gen || m.t > 120)) { assault(u); continue; }
    moveTo(b, u, clampX(u.cx), g.frontZ - fs * 215, fs > 0 ? 0 : Math.PI);
  }
}

const clampX = (x) => Math.max(-200, Math.min(200, x));
function valid(b, t) { return t && t.alive > 0 && b.active(t); }
function nearestOf(u, list) {
  let best = null, bd = Infinity;
  for (const e of list) { const d = dist(e, u); if (d < bd) { bd = d; best = e; } }
  return best;
}

// ---------- defenders ----------
function defend(b, side, m, my, en) {
  const s = b.s, g = s.siege, sg = b.sg, L = sg.loop;
  const P = g.plaza;
  const post = (m.post = m.post || {});
  for (const u of my) {
    if (post[u.id]) continue;
    if (u.lv === 1) post[u.id] = { k: 'wall', p: u.wp };
    else {
      const gate = g.gates.findIndex((G) => Math.hypot(G.x - u.cx, G.z - u.cz) < 30);
      post[u.id] = gate >= 0 ? { k: 'gate', g: gate, x: u.x, z: u.z, a: u.a } : { k: 'reserve', x: u.x, z: u.z, a: u.a };
    }
  }
  // where are the attackers?
  const climbing = en.filter((e) => sg.unitUp(e) || (e.lv === 1) || (e.order.k === 'wall' && Math.abs(L.paramOf(e.cx, e.cz)[1]) < 14));
  const inside = en.filter((e) => sg.inside(e.cx, e.cz) && !sg.unitUp(e) && e.lv !== 1);
  const nearPlaza = en.filter((e) => Math.hypot(e.cx - P.x, e.cz - P.z) < P.r + 40);
  const taken = {};
  const claim = (e) => { taken[e.id] = (taken[e.id] || 0) + 1; };

  // the walls: the foot on them meet the men coming over
  for (const u of my) {
    const ps = post[u.id];
    if (ps.k !== 'wall' || u.T.role === 'ranged') continue;
    let t = null, bd = 80;
    for (const e of climbing) {
      const d = L.dist(L.paramOf(e.cx, e.cz)[0], u.lv === 1 ? u.wp : L.paramOf(u.cx, u.cz)[0]);
      if (d < bd && (taken[e.id] || 0) < 2) { bd = d; t = e; }
    }
    if (t) { claim(t); if (sg.unitUp(t) || u.lv === 1) { attackIfNew(b, u, t); continue; } }
    if (u.order.k === 'attack' && valid(b, s.units[u.order.tgt])) continue;
    if (u.lv !== 1 || L.dist(u.wp, ps.p) > 6) { if (u.order.k !== 'wall') b.orderWall([u.id], ps.p); }
  }

  // archers stay up; once empty they fight like foot near their post
  // reserves and gate guards
  for (const u of my) {
    const ps = post[u.id];
    if (ps.k === 'wall') continue;
    if (u.T.role === 'general') continue;
    let t = null;
    const pool = nearPlaza.length ? nearPlaza : inside;
    if (pool.length) {
      let bd = Infinity;
      for (const e of pool) {
        let d = dist(e, u) + (taken[e.id] || 0) * 30;
        if (ps.k === 'gate' && Math.hypot(e.cx - g.gates[ps.g].x, e.cz - g.gates[ps.g].z) > 60 && !nearPlaza.length) d += 200;
        if (d < bd) { bd = d; t = e; }
      }
    }
    if (t && (ps.k !== 'gate' || dist(t, u) < 60 || nearPlaza.length)) { claim(t); if (!(u.order.k === 'attack' && valid(b, s.units[u.order.tgt]) && dist(s.units[u.order.tgt], u) < 60)) attackIfNew(b, u, t, true); continue; }
    // a free reserve climbs to meet attackers on a wall no one else holds
    if (ps.k === 'reserve' && isMelee(u)) {
      const lone = climbing.find((e) => sg.unitUp(e) && !taken[e.id]);
      if (lone) { claim(lone); attackIfNew(b, u, lone, true); continue; }
    }
    if (u.order.k === 'attack' && valid(b, s.units[u.order.tgt])) {
      const tg = s.units[u.order.tgt];
      if (sg.inside(tg.cx, tg.cz) || sg.unitUp(tg)) continue;
    }
    // back to post
    if (Math.hypot(u.x - ps.x, u.z - ps.z) > 8 || u.lv === 1) {
      if (u.order.k !== 'move' || Math.hypot(u.order.x - ps.x, u.order.z - ps.z) > 4) b.place([{ id: u.id, x: ps.x, z: ps.z, a: ps.a, files: u.T.files }]);
    } else if (ps.k === 'gate' && u.T.canBrace && u.stance !== 'brace' && u.order.k === 'idle') b.setStance([u.id], 'brace');
  }

  // the lord holds the plaza and only fights who comes to him
  const gen = my.find((u) => u.T.role === 'general');
  if (gen) {
    const t = en.find((e) => dist(e, gen) < 35 || (Math.hypot(e.cx - P.x, e.cz - P.z) < P.r + 10));
    if (t) attackIfNew(b, gen, t, true);
    else if (Math.hypot(gen.x - P.x, gen.z - P.z) > P.r) moveTo(b, gen, P.x, P.z);
  }
}

// ---------- no walls: a fight among the houses ----------
function openAttack(b, side, m, my, en) {
  const s = b.s, P = s.siege.plaza;
  for (const u of my) {
    if (u.T.role === 'ranged' && u.ammo > 1) {
      const t = nearestOf(u, en);
      if (t && dist(t, u) < u.T.range + 20) attackIfNew(b, u, t);
      else if (t && u.order.k !== 'move') moveTo(b, u, (u.cx + t.cx) / 2, (u.cz + t.cz) / 2);
      continue;
    }
    if (u.T.role === 'general' && m.t < 120) {
      const t = en.find((e) => dist(e, u) < 40);
      if (t) attackIfNew(b, u, t, true);
      continue;
    }
    if (u.order.k === 'attack' && valid(b, s.units[u.order.tgt])) continue;
    const t = nearestOf(u, en);
    if (t && (dist(t, u) < 200 || dist(t, P) < 60)) attackIfNew(b, u, t, dist(t, u) < 50);
    else moveTo(b, u, P.x, P.z);
  }
}

function openDefend(b, side, m, my, en) {
  const s = b.s, P = s.siege.plaza;
  if (!m.home) { m.home = {}; for (const u of my) m.home[u.id] = { x: u.x, z: u.z, a: u.a }; }
  for (const u of my) {
    const h = m.home[u.id] || { x: P.x, z: P.z, a: u.a };
    const t = en.filter((e) => dist(e, u) < (u.T.role === 'ranged' ? u.T.range : 55) || Math.hypot(e.cx - P.x, e.cz - P.z) < 60)
      .sort((a, c) => dist(a, u) - dist(c, u))[0];
    if (t) { if (!(u.order.k === 'attack' && valid(b, s.units[u.order.tgt]))) attackIfNew(b, u, t, u.T.cls === 'cav'); continue; }
    if (u.order.k === 'attack') continue;
    if (Math.hypot(u.x - h.x, u.z - h.z) > 10 && u.order.k !== 'move') b.place([{ id: u.id, x: h.x, z: h.z, a: h.a, files: u.T.files }]);
  }
  void lineLayout;
}

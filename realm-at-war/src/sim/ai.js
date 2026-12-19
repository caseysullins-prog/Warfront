// Battle AI for one side. Thinks once a second; its memory lives in b.s.ai[side] so saves keep it.
import { lineLayout, groupLayout, fwd } from './formation.js';
import { siegeThink } from './siegeAi.js';

const dist = (a, b) => Math.hypot(a.cx - b.cx, a.cz - b.cz);

export function aiThink(b, side) {
  if (b.sg) { siegeThink(b, side); return; }
  const s = b.s, m = s.ai[side];
  m.t = (m.t || 0) + 1;
  const my = s.units.filter((u) => u.side === side && b.active(u));
  const en = s.units.filter((u) => u.side !== side && b.active(u));
  if (!my.length || !en.length) return;
  const rangedMen = (list) => list.filter((u) => u.T.role === 'ranged' && u.ammo > 2).reduce((n, u) => n + u.alive, 0);
  const myR = rangedMen(my), enR = rangedMen(en);
  if (!m.plan) { m.plan = myR >= enR * 1.25 && myR > 0 ? 'defend' : 'attack'; m.since = s.time; }
  const c = (list) => { let x = 0, z = 0; for (const u of list) { x += u.cx; z += u.cz; } return { cx: x / list.length, cz: z / list.length }; };
  const core = (list) => { const l = list.filter((u) => u.T.role !== 'general'); return l.length ? l : list; };
  const mc = c(core(my)), ec = c(core(en));
  const D = dist(mc, ec);
  const myLoss = 1 - my.reduce((n, u) => n + u.alive, 0) / my.reduce((n, u) => n + u.men, 0);
  if (m.plan === 'defend' && (s.time - m.since > 110 || myR < enR * 0.6 || (myLoss > 0.12 && D > 120))) m.plan = 'attack';

  const melee = my.filter((u) => u.T.cls === 'inf' && u.T.role !== 'ranged');
  const ranged = my.filter((u) => u.T.role === 'ranged');
  const cav = my.filter((u) => u.T.cls === 'cav' && u.T.role !== 'general');
  const gen = my.find((u) => u.T.role === 'general');
  const toEnemy = [ec.cx - mc.cx, ec.cz - mc.cz];
  const tl = Math.hypot(...toEnemy) || 1;
  const dir = [toEnemy[0] / tl, toEnemy[1] / tl];

  // ---- the line: advance in formation, then each unit picks a fight
  const lineFree = [...melee, ...ranged.filter((u) => u.ammo <= 2)];
  const close = (u) => en.some((e) => dist(u, e) < 70);
  if (m.plan === 'attack' && D > 95 && !melee.some(close)) {
    if (!m.lastAdv || s.time - m.lastAdv > 6) {
      m.lastAdv = s.time;
      const line = [...melee, ...ranged];
      const step = Math.min(60, D - 85);
      const dest = { x: c(line).cx + dir[0] * step, z: c(line).cz + dir[1] * step };
      b.place(groupLayout(line, dest, Math.atan2(dir[0], dir[1])));
    }
  } else {
    for (const u of lineFree) {
      if (u.order.k === 'attack' && validTarget(b, u, s.units[u.order.tgt])) continue;
      const near = en.filter((e) => dist(u, e) < (m.plan === 'defend' ? 60 : 900));
      if (!near.length) continue;
      const t = pick(u, near, my, s);
      if (t) b.orderAttack([u.id], t.id, false);
    }
    // missile units keep clear of enemy infantry
    for (const u of ranged) {
      if (u.ammo <= 2) continue;
      const threat = en.find((e) => e.T.role !== 'ranged' && dist(u, e) < 40);
      if (threat && melee.length && !(u.order.k === 'move') && (!u.backT || s.time - u.backT > 10)) {
        u.backT = s.time;
        const [fx, fz] = [u.cx - threat.cx, u.cz - threat.cz];
        const l = Math.hypot(fx, fz) || 1;
        const dest = { x: u.cx + (fx / l) * 30 - dir[0] * 15, z: u.cz + (fz / l) * 30 - dir[1] * 15 };
        b.place([{ id: u.id, x: dest.x, z: dest.z, a: Math.atan2(dir[0], dir[1]), files: u.files }], true);
      }
    }
  }

  // ---- horse: hunt archers, hit engaged enemies in the flank or rear, pull out and charge again
  for (const u of cav) {
    const mm = (m.cav = m.cav || {});
    const st = (mm[u.id] = mm[u.id] || { mode: 'wait', t: 0 });
    if (st.mode === 'cycle') {
      if (s.time - st.t > 7) st.mode = 'wait';
      continue;
    }
    if (u.engaged && u.meleeT > 9 && !(u.kW > u.lW * 2)) {
      const t = s.units[u.order.tgt];
      const away = t ? [u.cx - t.cx, u.cz - t.cz] : [-dir[0], -dir[1]];
      const l = Math.hypot(...away) || 1;
      b.place([{ id: u.id, x: u.cx + (away[0] / l) * 70, z: u.cz + (away[1] / l) * 70, a: Math.atan2(-away[0], -away[1]), files: u.files }], true);
      st.mode = 'cycle'; st.t = s.time;
      continue;
    }
    if (u.order.k === 'attack' && validTarget(b, u, s.units[u.order.tgt])) continue;
    let best = null, bs = Infinity;
    for (const e of en) {
      const d = dist(u, e);
      let sc = d;
      if (e.T.role === 'ranged') sc -= 90;
      if (e.engaged) sc -= 70;
      if (e.T.antiCav && !e.engaged) sc += 160;
      if (e.T.cls === 'cav') sc += 30;
      if (m.plan === 'defend' && !e.engaged && e.T.role !== 'ranged' && s.time < 60) sc += 400;
      if (sc < bs) { bs = sc; best = e; }
    }
    if (!best || bs > 380) continue;
    // swing round to the side or back of a target that is fighting someone else
    let via = null;
    const [tfx, tfz] = fwd(best.a);
    const front = (u.cx - best.cx) * tfx + (u.cz - best.cz) * tfz > 0;
    if (best.engaged && front) {
      const side2 = (u.cx - best.cx) * tfz - (u.cz - best.cz) * tfx > 0 ? 1 : -1;
      via = { x: best.cx - tfx * 30 + tfz * side2 * 35, z: best.cz - tfz * 30 - tfx * side2 * 35 };
    }
    b.orderAttackVia(u.id, best.id, via, true);
  }

  // ---- the lord: stay behind the line, defend himself, join in when it is decided
  if (gen) {
    if (gen.order.k === 'attack' && !validTarget(b, gen, s.units[gen.order.tgt])) b.halt([gen.id]);
    const threat = en.find((e) => dist(gen, e) < 40);
    const losing = my.length < s.units.filter((u) => u.side === side).length * 0.5;
    if (threat) { if (gen.order.k !== 'attack') b.orderAttack([gen.id], threat.id, true); }
    else if (losing || m.t > 140) {
      const eng = en.filter((e) => e.engaged && dist(gen, e) < 140).sort((a, b2) => a.alive - b2.alive)[0];
      if (eng && gen.order.k !== 'attack') b.orderAttack([gen.id], eng.id, true);
    } else if (gen.order.k !== 'attack') {
      const line = melee.length ? c(melee) : mc;
      const p = { x: line.cx - dir[0] * 45, z: line.cz - dir[1] * 45 };
      if (Math.hypot(p.x - gen.x, p.z - gen.z) > 25) b.place([{ id: gen.id, x: p.x, z: p.z, a: Math.atan2(dir[0], dir[1]), files: gen.files }]);
    }
  }
}

function validTarget(b, u, t) {
  return t && t.alive > 0 && b.active(t) && Math.hypot(t.cx - u.cx, t.cz - u.cz) < 220;
}

function pick(u, near, my, s) {
  let best = null, bs = Infinity;
  for (const e of near) {
    let sc = Math.hypot(e.cx - u.cx, e.cz - u.cz);
    if (u.T.antiCav && e.T.cls === 'cav') sc -= 30;
    if (!u.T.antiCav && e.T.cls === 'cav') sc += 15;
    if (e.T.role === 'ranged') sc -= 10;
    sc += my.filter((f) => f !== u && f.order.k === 'attack' && f.order.tgt === e.id).length * 25;
    if (sc < bs) { bs = sc; best = e; }
  }
  void s;
  return best;
}

export function aiDeploy(b, side) {
  if (b.sg) { b.sg.deploy(side); return; }
  // a straight line on a good spot of its zone: prefer the higher ground
  const Z = b.s.sides[side].zone, T = b.terrain;
  let best = null, bh = -Infinity;
  for (let x = -120; x <= 120; x += 40) for (let z = Z.z0 + 50; z <= Z.z1 - 40; z += 25) {
    const h = T.height(x - 70, z) + T.height(x, z) + T.height(x + 70, z) - Math.abs(x) * 0.01 - (side ? (z - 150) : (-150 - z)) * 0.02;
    if (h > bh) { bh = h; best = { x, z }; }
  }
  const hint = side ? [0, -1] : [0, 1];
  b.place(lineLayout(b.unitsOf(side), { x: best.x - 130, z: best.z }, { x: best.x + 130, z: best.z }, hint));
}

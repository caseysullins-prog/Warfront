// Headless battle tests: AI vs AI on several maps, plus a few rules that must hold.
// Run: node tests/sim.test.mjs
import { createBattle, Battle, DT } from '../src/sim/battle.js';
import { aiThink, aiDeploy } from '../src/sim/ai.js';
import { ARMIES } from '../src/sim/units.js';

let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } };

function run(b, maxT = 1500, ai = [true, true]) {
  let acc = 0;
  const t0 = performance.now();
  let steps = 0;
  while (b.s.phase === 'battle' && b.s.time < maxT) {
    b.step(DT); steps++;
    acc += DT;
    if (acc >= 1) { acc = 0; if (ai[0]) aiThink(b, 0); if (ai[1]) aiThink(b, 1); }
    b.events.length = 0;
  }
  return (performance.now() - t0) / steps;
}

function nanCheck(b) {
  const S = b.s.sol;
  for (let i = 0; i < S.x.length; i++) if (!Number.isFinite(S.x[i]) || !Number.isFinite(S.z[i])) return false;
  return b.s.units.every((u) => Number.isFinite(u.x) && Number.isFinite(u.morale));
}

// 1. AI vs AI battles finish, with no NaN, both directions
const wins = [0, 0];
for (let seed = 1; seed <= 8; seed++) {
  const b = createBattle({ seed, armies: [ARMIES.england, ARMIES.scotland] });
  aiDeploy(b, 0); aiDeploy(b, 1);
  b.begin();
  const ms = run(b);
  ok(nanCheck(b), `seed ${seed}: NaN`);
  ok(b.s.phase === 'over', `seed ${seed}: battle did not end by ${b.s.time.toFixed(0)} s`);
  const st = b.s.stats;
  wins[b.s.winner]++;
  const routed = b.s.units.filter((u) => u.state === 'rout' || u.state === 'shattered').length;
  console.log(`seed ${seed}: ${b.s.time.toFixed(0)} s, winner ${b.s.winner ? 'Scotland' : 'England'}, losses E ${st[0].lost} / S ${st[1].lost}, routed units ${routed}, ${ms.toFixed(2)} ms/step`);
  ok(b.s.time > 60, `seed ${seed}: battle too short (${b.s.time.toFixed(0)} s)`);
}
console.log('wins England/Scotland', wins);

// 2. save and load mid-battle gives the same result as not saving
{
  const a = createBattle({ seed: 42, armies: [ARMIES.england, ARMIES.scotland] });
  aiDeploy(a, 0); aiDeploy(a, 1); a.begin();
  for (let k = 0; k < 1200; k++) { a.step(DT); if (k % 20 === 19) { aiThink(a, 0); aiThink(a, 1); } }
  const b = Battle.load(a.save());
  for (let k = 0; k < 1200; k++) {
    a.step(DT); b.step(DT);
    if (k % 20 === 19) { aiThink(a, 0); aiThink(a, 1); aiThink(b, 0); aiThink(b, 1); }
  }
  ok(a.save() === b.save(), 'save/load diverged');
}

// 3. knights charging archers in the rear beat them fast
function duel(attType, defType, opts = {}) {
  const b = createBattle({ seed: 7, armies: [{ name: 'A', units: [attType] }, { name: 'B', units: [defType] }] });
  const A = b.s.units[0], D = b.s.units[1];
  b.place([{ id: A.id, x: 0, z: opts.az ?? -60, a: 0, files: A.T.files }]);
  b.place([{ id: D.id, x: 0, z: 0, a: opts.da ?? Math.PI, files: D.T.files }]);
  if (opts.brace) b.setStance([D.id], 'brace');
  b.begin();
  b.orderAttack([A.id], D.id, true);
  const t0 = b.s.time;
  while (b.s.phase === 'battle' && b.s.time < 240) { b.step(DT); b.events.length = 0; }
  return { winner: b.s.winner, t: b.s.time - t0, aLost: A.lost, dLost: D.lost };
}
{
  const front = duel('knights', 'archers');
  const rear = duel('knights', 'archers', { da: 0 });
  console.log('knights vs archers front', front, 'rear', rear);
  ok(rear.winner === 0, 'knights should beat archers from behind');
  const braced = duel('knights', 'spears', { brace: true });
  const unbraced = duel('knights', 'spears', { da: 0 });
  console.log('knights vs braced spears', braced, 'vs spears from behind', unbraced);
  ok(braced.aLost > unbraced.aLost, 'braced spears should hurt charging knights more than a rear charge does');
  const mva = duel('menAtArms', 'spears');
  console.log('men-at-arms vs spear levy', mva);
  ok(mva.winner === 0, 'men-at-arms should beat spear levy');
}

// 4. armies from the campaign: units below full strength
{
  const b = createBattle({ seed: 3, armies: [{ name: 'A', units: [{ type: 'spears', men: 23 }, 'archers'] }, { name: 'B', units: [{ type: 'knights', men: 99 }] }] });
  const [sp, ar, kn] = b.s.units;
  ok(sp.alive === 23 && sp.start === 23 && sp.men === 60 && sp.soldiers.length === 23, 'a depleted unit spawns only its men');
  ok(ar.alive === 60 && kn.alive === 30, 'full units and clamped men');
  b.begin(); for (let k = 0; k < 40; k++) b.step(DT);
  ok(sp.morale > 30, 'a depleted unit does not start the battle shaken');
}

// 5. sieges
const GARRISON = { name: 'Garrison', color: '#1f4e9c', color2: '#eef1f6', units: ['general', 'spears', 'spears', 'serjeants', 'archers', 'archers'] };
function siege(att, def, walls, kind, seed, defSide = 1, equipment = { rams: 1, ladders: 3, towers: walls >= 2 ? 1 : 0 }) {
  const b = createBattle({ seed, armies: defSide ? [att, def] : [def, att], siege: { defender: defSide, walls, kind, equipment } });
  aiDeploy(b, 0); aiDeploy(b, 1); b.begin();
  const ms = run(b, 1700);
  ok(nanCheck(b), `siege ${walls} ${kind} seed ${seed}: NaN`);
  ok(b.s.phase === 'over', `siege ${walls} ${kind} seed ${seed}: did not end by ${b.s.time.toFixed(0)} s`);
  ok(typeof b.s.siegeTaken === 'boolean' && b.s.siegeTaken === (b.s.winner === 1 - defSide), `siege ${walls} ${kind} seed ${seed}: siegeTaken matches the winner`);
  const g = b.s.siege;
  console.log(`siege walls ${walls} ${kind} seed ${seed}: ${b.s.siegeTaken ? 'TAKEN' : 'held'} at ${b.s.time.toFixed(0)} s, gates ${g.gates.map((G) => Math.round(G.hp))}, ladders used ${g.ladders.length}, plaza ${g.capT.toFixed(0)} s, lost att ${b.s.stats[1 - defSide].lost} / def ${b.s.stats[defSide].lost}, ${ms.toFixed(2)} ms/step`);
  return b;
}
{
  // a strong army with rams and ladders takes small garrisons behind a palisade and behind stone
  let taken1 = 0, taken2 = 0, held = 0;
  for (const seed of [1, 2]) if (siege(ARMIES.england, GARRISON, 1, 'castle', seed, seed % 2).s.siegeTaken) taken1++;
  for (const seed of [1, 3]) if (siege(ARMIES.england, GARRISON, 2, 'castle', seed, seed % 2).s.siegeTaken) taken2++;
  if (siege(ARMIES.england, GARRISON, 2, 'city', 2, 0).s.siegeTaken) taken2++;
  ok(taken1 === 2, `level-1 castle should fall to a strong army (${taken1}/2)`);
  ok(taken2 >= 2, `level-2 settlements should mostly fall to a strong army (${taken2}/3)`);
  // an equal army behind stone walls usually holds
  for (const seed of [1, 2]) if (!siege(ARMIES.england, ARMIES.scotland, 2, 'castle', seed, seed % 2).s.siegeTaken) held++;
  if (!siege(ARMIES.england, ARMIES.scotland, 3, 'castle', 3, 1).s.siegeTaken) held++;
  ok(held >= 2, `defenders should usually hold with even odds (${held}/3)`);
  // no walls: a street fight that ends
  siege(ARMIES.england, ARMIES.scotland, 0, 'city', 4, 1);
  // with no siege equipment the attackers cannot get in and give up
  const none = siege(ARMIES.england, GARRISON, 2, 'castle', 5, 1, { rams: 0, ladders: 0, towers: 0 });
  ok(!none.s.siegeTaken, 'no equipment: the walls hold');
}
{
  // walls stop men: nobody on the ground crosses a wall except through a broken or open gate
  const b = createBattle({ seed: 9, armies: [ARMIES.england, GARRISON], siege: { defender: 1, walls: 2, kind: 'castle', equipment: { rams: 0, ladders: 0, towers: 0 } } });
  aiDeploy(b, 1); b.begin();
  const mine = b.s.units.filter((u) => u.side === 0).map((u) => u.id);
  b.place(mine.map((id) => ({ id, x: b.s.siege.cx, z: b.s.siege.cz, a: 0, files: 10 })));
  let crossed = 0;
  for (let k = 0; k < 2400; k++) {
    b.step(DT);
    const S = b.s.sol;
    for (let i = 0; i < S.x.length; i++) if (S.al[i] === 1 && b.s.units[S.u[i]].side === 0 && S.lv[i] === 0 && b.sg.inside(S.x[i], S.z[i])) crossed++;
  }
  ok(crossed === 0, `men walked through the walls (${crossed})`);
}
{
  // save and load in the middle of a siege gives the same result
  const mk = () => { const b = createBattle({ seed: 11, armies: [ARMIES.england, ARMIES.scotland], siege: { defender: 1, walls: 2, kind: 'castle', equipment: { rams: 1, ladders: 3, towers: 1 } } }); aiDeploy(b, 0); aiDeploy(b, 1); b.begin(); return b; };
  const a = mk();
  for (let k = 0; k < 2600; k++) { a.step(DT); if (k % 20 === 19) { aiThink(a, 0); aiThink(a, 1); } }
  const b = Battle.load(JSON.parse(a.save()));
  for (let k = 0; k < 1600; k++) {
    a.step(DT); b.step(DT);
    if (k % 20 === 19) { aiThink(a, 0); aiThink(a, 1); aiThink(b, 0); aiThink(b, 1); }
  }
  ok(a.save() === b.save(), 'siege save/load diverged');
  ok(a.s.siege.xp.some((X) => X.k === 'ladder'), 'ladders were raised before the save check ended');
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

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

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

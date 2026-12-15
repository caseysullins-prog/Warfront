// Command battle scenario + AI test: node tools/tac-ai-test.mjs [--all] [--seed N]
// Builds battles for several regions/modes, prints map stats + ASCII preview, checks objectives/deploy zones are reachable,
// and (if src/battle/tac/sim.js exists) runs aiStep for both sides with step() for 300 s. geo.js/sim.js are stubbed if missing.
import * as esbuild from 'esbuild';
import { writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = 'src/battle/tac', hasGeo = existsSync(`${dir}/geo.js`), hasSim = existsSync(`${dir}/sim.js`);
const STUB = {
  geo: `import { CS, TERR, TR } from './model.js';
export const passable = (T, x, y, veh) => { const i = Math.floor(x / CS), j = Math.floor(y / CS); if (i < 0 || j < 0 || i >= T.gw || j >= T.gh) return false; const t = TERR[T.c[j * T.gw + i]]; return !!(veh ? t.veh : t.inf); };
export const coverAt = (T, x, y) => { const i = Math.floor(x / CS), j = Math.floor(y / CS); return i < 0 || j < 0 || i >= T.gw || j >= T.gh ? 0 : TERR[T.c[j * T.gw + i]].cover; };
export function los(T, x1, y1, x2, y2) { const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / CS); let v = 1; for (let k = 1; k < n; k++) { const i = Math.floor((x1 + (x2 - x1) * k / n) / CS), j = Math.floor((y1 + (y2 - y1) * k / n) / CS); v -= TERR[T.c[j * T.gw + i]].blk; if (v <= 0) return 0; } return v; }
export function findPath(T, x1, y1, x2, y2, veh) {
  const W = T.gw, H = T.gh, s = Math.floor(y1 / CS) * W + Math.floor(x1 / CS), g = Math.floor(y2 / CS) * W + Math.floor(x2 / CS);
  const d = new Float32Array(W * H).fill(1e9), pr = new Int32Array(W * H).fill(-1), q = [[0, s]]; d[s] = 0;
  while (q.length) { let bi = 0; for (let k = 1; k < q.length; k++) if (q[k][0] < q[bi][0]) bi = k; const [dc, u] = q.splice(bi, 1)[0]; if (u === g) break; if (dc > d[u]) continue;
    const ui = u % W, uj = (u / W) | 0; for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1]]) { const vi = ui + a, vj = uj + b; if (vi < 0 || vj < 0 || vi >= W || vj >= H) continue; const v = vj * W + vi, cst = veh ? TERR[T.c[v]].veh : TERR[T.c[v]].inf; if (!cst) continue; const nd = dc + cst; if (nd < d[v]) { d[v] = nd; pr[v] = u; q.push([nd, v]); } } }
  if (d[g] >= 1e9) return null; const p = []; for (let u = g; u >= 0; u = pr[u]) p.unshift([(u % W + 0.5) * CS, (((u / W) | 0) + 0.5) * CS]); return p; }`,
  // movement-only stub: squads walk straight to their order, everyone within 300 px is seen, objectives flip to the side alone on them
  sim: `import { KIND, alive } from './model.js';
export let orders = 0;
export function order(T, s, o) { for (const q of Array.isArray(s) ? s.map(id => T.sq.find(z => z.id === id)) : [s]) { q.ord = { ...o }; orders++; } }
export function callArty(T, side, k, x, y) { T.msgs.push({ t: side + ' ' + k + ' @' + (x | 0) + ',' + (y | 0), side, life: 3 }); T.sup[side].n[k]--; T.sup[side][k] = 30; }
export function callAir(T, side, x, y) { T.msgs.push({ t: side + ' air @' + (x | 0) + ',' + (y | 0), side, life: 3 }); T.sup[side].n.air--; T.sup[side].air = 60; }
export function step(T, dt) { T.time += dt; for (const k of ['arty','smoke','air']) for (const s of 'AE') T.sup[s][k] = Math.max(0, T.sup[s][k] - dt);
  for (const s of T.sq) { s.seen = s.side === 'A' || T.sq.some(o => o.side === 'A' && Math.hypot(o.x - s.x, o.y - s.y) < 300) ? 1 : 0; s.seenE = s.side === 'E' || T.sq.some(o => o.side === 'E' && Math.hypot(o.x - s.x, o.y - s.y) < 300) ? 1 : 0;
    const o = s.ord; if (o.x == null || o.t === 'hold' || o.t === 'attack') continue; const dx = o.x - s.x, dy = o.y - s.y, d = Math.hypot(dx, dy), v = KIND[s.kind].spd * (o.t === 'fast' ? 1.6 : o.t === 'sneak' ? 0.5 : 1) * dt; if (d < 4) { s.ord = { t: 'idle' }; continue; } s.x += dx / d * Math.min(v, d); s.y += dy / d * Math.min(v, d); }
  for (const ob of T.obj) { const n = { A: 0, E: 0 }; for (const s of T.sq) if (alive(s) && Math.hypot(s.x - ob.x, s.y - ob.y) < ob.r) n[s.side]++; if (n.A && !n.E) ob.own = 'A'; if (n.E && !n.A) ob.own = 'E'; } }
export const result = T => null;`,
};
const plug = { name: 'stub', setup(b) {
  b.onResolve({ filter: /(^|\/)(geo|sim)\.js$/ }, a => { const k = a.path.slice(-6, -3); return (k === 'geo' ? hasGeo : hasSim) ? undefined : { path: k, namespace: 'stub' }; });
  b.onLoad({ filter: /.*/, namespace: 'stub' }, a => ({ contents: STUB[a.path], resolveDir: dir, loader: 'js' }));
} };
const r = await esbuild.build({ stdin: { contents: `export * from './${dir}/scenario.js'; export * from './${dir}/ai.js'; export * from './${dir}/model.js'; export { findPath } from './${dir}/geo.js'; export * as SIM from './${dir}/sim.js';`, resolveDir: process.cwd() },
  bundle: true, format: 'esm', write: false, loader: { '.json': 'json' }, plugins: [plug] });
const f = join(mkdtempSync(join(tmpdir(), 'tac-')), 'b.mjs'); writeFileSync(f, r.outputFiles[0].text);
const M = await import(pathToFileURL(f).href);
const { makeBattle, aiStep, findPath, SIM, TR, CS, TERR, KIND } = M;

const args = process.argv.slice(2), all = args.includes('--all'), seed0 = +(args[args.indexOf('--seed') + 1]) || 7;
const CH = '.=T#|~o%",', TN = Object.keys(TR);
const CASES = [
  { reg: 'ger', mode: 'atk', A: 20, D: 18, comp: { inf: 14, tank: 2, arty: 1, heli: 0, drone: 0 } },
  { reg: 'sah', mode: 'def', A: 12, D: 24 },
  { reg: 'sib', mode: 'atk', A: 30, D: 22, comp: { inf: 20, tank: 4, arty: 1, heli: 1, drone: 0 } },
  { reg: 'bra', mode: 'def', A: 16, D: 16 },
  { reg: 'use', mode: 'atk', tpl: 'town', A: 40, D: 60, comp: { inf: 26, tank: 6, arty: 2, heli: 1, drone: 1 } },
  { reg: 'tur', mode: 'atk', A: 10, D: 8, tpl: 'river' },
  { reg: 'kaz', mode: 'atk', A: 14, D: 14, tpl: 'forest' },
];
let fails = 0;
const ascii = T => { const g = []; for (let j = 0; j < T.gh; j++) { const row = []; for (let i = 0; i < T.gw; i++) { const t = T.c[j * T.gw + i]; row.push(t === TR.OPEN && T.h[j * T.gw + i] > 0.5 ? '^' : CH[t]); } g.push(row); }
  for (const s of T.sq) g[Math.floor(s.y / CS)][Math.floor(s.x / CS)] = s.side === 'A' ? (s.veh ? 'V' : 'a') : (s.veh ? 'W' : 'e');
  for (const o of T.obj) g[Math.floor(o.y / CS)][Math.floor(o.x / CS)] = '@' + o.id; return g.map(r => r.join('').replace(/@(.)/g, '$1')); };
const maps = [];
for (const [n, cs] of CASES.entries()) {
  const T = makeBattle({ ...cs, seed: seed0 + n * 101 }), cnt = {};
  for (const t of T.c) cnt[TN[t]] = (cnt[TN[t]] || 0) + 1;
  const sq = s => T.sq.filter(q => q.side === s).map(q => q.kind).join(',');
  console.log(`\n#${n} ${cs.reg} ${cs.mode} bio=${T.bio} tpl=${T.tpl} limit=${T.limit} bld=${T.bld.length} props=${T.props.length} bridges=${T.bridges.length}`);
  console.log('  terrain', Object.entries(cnt).map(([k, v]) => `${k}:${v}`).join(' '));
  console.log(`  A(${T.sq.filter(q => q.side === 'A').length}): ${sq('A')}\n  E(${T.sq.filter(q => q.side === 'E').length}): ${sq('E')}`);
  console.log('  obj', T.obj.map(o => `${o.id}:${o.name}(${o.x | 0},${o.y | 0},${o.own})`).join(' '), 'sup', JSON.stringify(T.sup.A.n), JSON.stringify(T.sup.E.n));
  // checks
  const chk = (ok, m) => { if (!ok) { fails++; console.log('  FAIL', m); } };
  for (const o of T.obj) chk(TERR[T.c[Math.floor(o.y / CS) * T.gw + Math.floor(o.x / CS)]].veh > 0, `obj ${o.id} not passable`);
  for (const s of T.sq) chk(TERR[T.c[Math.floor(s.y / CS) * T.gw + Math.floor(s.x / CS)]][s.veh ? 'veh' : 'inf'] > 0, `${s.name} on impassable`);
  for (const sd of 'AE') { const L = T.sq.filter(q => q.side === sd), g = L.filter(q => !KIND[q.kind].fly).length; chk(g >= 4 && g <= 8 && L.length <= 10, sd + ' squad count'); }
  const bodies = T.sq.reduce((n, q) => n + (q.veh ? 1 : q.men.length), 0); chk(bodies <= 80, 'bodies ' + bodies);
  for (const side of 'AE') { const z = T.dz[side], x = z.x + z.w / 2, y = z.y + z.h / 2; chk(TERR[T.c[Math.floor(y / CS) * T.gw + Math.floor(x / CS)]].veh > 0, `dz ${side} centre`);
    for (const o of T.obj) for (const veh of [0, 1]) chk(findPath(T, x, y, o.x, o.y, veh), `no ${veh ? 'vehicle' : 'foot'} path dz ${side} -> ${o.id}`); }
  maps.push([`#${n} ${T.bio}/${T.tpl}`, ascii(T)]);
  if (n === 0 || hasSim) { // AI run (real sim if present, else movement stub)
    T.autoA = 1; let t = 0; const ordersBefore = SIM.orders ?? 0;
    const tl = []; while (t < 300 && !T.end) { aiStep(T, 0.05, 'E'); aiStep(T, 0.05, 'A'); SIM.step(T, 0.05); t += 0.05; if (Math.abs(t % 30) < 0.05) tl.push(`${t | 0}s:` + T.obj.map(o => o.own || '-').join('') + ' ' + ['A', 'E'].map(sd => T.sq.filter(q => q.side === sd && q.state !== 'dead' && q.state !== 'routed').length).join('v')); }
    console.log('  timeline', tl.join(' | '), T.end ? `END at ${T.time | 0}s` : '');
    const own = T.obj.map(o => o.id + ':' + o.own).join(' '), res = SIM.result ? SIM.result(T) : null;
    console.log(`  AI ${hasSim ? 'sim' : 'stub'} 300s: obj ${own} won=${T.won} result=${JSON.stringify(res)} kills=${JSON.stringify(T.kills)} orders=${(SIM.orders ?? 0) - ordersBefore} msgs=${T.msgs.slice(0, 6).map(m => m.t).join('; ')}`);
    console.log('  roles', JSON.stringify(Object.fromEntries(['A', 'E'].map(s => [s, T.ai[s] && Object.values(T.ai[s].R).map(r => r.role + (r.st ? '/' + r.st : '')).join(',')]))));
  }
}
// full AI-vs-AI battles with air + rocket artillery on both sides: support usage per side should be comparable at equal strength
if (hasSim) {
  console.log('\nAI vs AI (air + rockets both sides):');
  const B = [{ reg: 'ger', mode: 'atk', A: 30, D: 30 }, { reg: 'use', mode: 'def', A: 30, D: 30, tpl: 'town' }, { reg: 'kaz', mode: 'atk', A: 40, D: 40 }, { reg: 'sib', mode: 'def', A: 50, D: 50 }];
  const tot = { A: {}, E: {} };
  for (const [n, b] of B.entries()) {
    const comp = { inf: b.A * 0.6, tank: b.A / 10, arty: 1.4, heli: 1.6, drone: 1 }, T = makeBattle({ ...b, comp, ecomp: { ...comp }, seed: seed0 * 7 + n });
    T.autoA = 1; while (!T.end && T.time < T.limit + 1) { aiStep(T, 0.05, 'E'); aiStep(T, 0.05, 'A'); SIM.step(T, 0.05); }
    const k = sd => T.sq.filter(q => q.side === sd).map(q => q.kind[0] + (q.kind === 'heli' ? 'h' : q.kind === 'drone' ? 'd' : '')).join('');
    const air = sd => T.sq.filter(q => q.side === sd && KIND[q.kind].fly).map(q => q.kind + ':' + q.state + (q.veh.hp < KIND[q.kind].hp ? `(${q.veh.hp.toFixed(1)})` : '')).join(',');
    for (const sd of 'AE') for (const [kk, v] of Object.entries(T.st[sd])) tot[sd][kk] = (tot[sd][kk] || 0) + v;
    console.log(`  #${n} ${b.reg} ${b.mode} ${b.A}v${b.D} won=${T.won} len=${T.time | 0}s  A[${k('A')}] E[${k('E')}]  rounds A ${JSON.stringify(T.st.A)} E ${JSON.stringify(T.st.E)}  air A ${air('A')} E ${air('E')} kills ${T.kills.A}/${T.kills.E}`);
    if (!Number.isFinite(T.time) || T.sq.some(q => !Number.isFinite(q.x + q.y))) { fails++; console.log('  FAIL NaN'); }
  }
  console.log('  totals A', JSON.stringify(tot.A), 'E', JSON.stringify(tot.E));
}
const show = all ? maps : maps.slice(0, 1);
for (let k = 0; k < show.length; k += 3) { const grp = show.slice(k, k + 3); console.log('\n' + grp.map(g => g[0].padEnd(50)).join('')); for (let j = 0; j < grp[0][1].length; j++) console.log(grp.map(g => g[1][j].padEnd(50)).join('')); }
console.log(fails ? `\n${fails} FAILURES` : '\nall checks passed'); process.exit(fails ? 1 : 0);

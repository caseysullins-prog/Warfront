// Headless balance simulator: runs whole campaigns fast with scripted player strategies.
// Usage: node tools/balance.mjs [runs per strategy=6] [max minutes=70]
// Bundles src/core with esbuild (JSON import), stubs localStorage, seeds Math.random.
import * as esbuild from 'esbuild';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const RUNS = +process.argv[2] || 6, MAXMIN = +process.argv[3] || 70;
globalThis.localStorage = { getItem: () => null, setItem() {} };
let seed = 1; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const r = await esbuild.build({ stdin: { contents: "export * from './src/core/state.js'; export * from './src/core/sim.js'; export * from './src/core/bus.js';", resolveDir: process.cwd() }, bundle: true, format: 'esm', write: false, loader: { '.json': 'json' } });
const f = join(mkdtempSync(join(tmpdir(), 'wfbal-')), 'core.mjs'); writeFileSync(f, r.outputFiles[0].text);
const W = await import(pathToFileURL(f).href);
const { on, G, U, UK, BL, NB, HQ, CAPITAL, ZERO, A, tick, reset, rank, inc, cpow, upw, chance, abilityWhy, front } = W;

// ---- scripted players ----
const owned = o => Object.keys(G.S.r).filter(k => G.S.r[k].o === o);
function spend(minKeep) {
  const S = G.S, order = ['hq', 'motor', 'hq', 'aa', 'arty', 'barracks', 'hq', 'air', 'motor', 'arty', 'hq', 'drone', 'air', 'motor', 'arty', 'drone', 'hq', 'air'];
  for (const b of order) { if (S.b[b] < order.filter(x => x === b).length && A.buildCost(b) < S.f * 0.6) { A.build(b); break; } }
  // best strength per dollar among unlocked units
  const u = UK.filter(x => upw(x)).sort((a, b) => upw(b) / U[b].c - upw(a) / U[a].c)[0];
  const n = Math.floor((S.f - minKeep) / U[u].c); if (n > 0) A.buy(u, n);
}
function threatened() {
  const S = G.S; let worst = null, ws = 9;
  const hit = [...G.B, ...G.moves].find(x => x.side === 'E' && x.kind !== 'reinf' && x.kind !== 'bomber' && S.r[x.to].o === 'A'); if (hit) return hit.to;
  for (const k of owned('A')) {
    const e = NB[k].filter(n => S.r[n].o === 'E').reduce((m, n) => Math.max(m, S.r[n].p), 0); if (!e) continue;
    const s = S.r[k].p / (e * 0.6 + 1) * (k === HQ ? 0.6 : 1); if (s < ws) { ws = s; worst = k; }
  }
  return ws < 1.4 ? worst : null;
}
function play(style) {
  const S = G.S; if (style === 'idle') return;
  if (S.sup <= 0) A.supply();
  spend(style === 'aggressive' ? 0 : 200);
  const t = threatened();
  if (t) { for (const u of UK) if (S.res[u] >= 1) A.deploy(t, u, Math.ceil(S.res[u] * (style === 'cautious' ? 0.7 : 0.5))); }
  // attack: weakest reachable enemy region, prefer toward Moscow
  const thr = style === 'aggressive' ? 0.6 : 0.8;
  const tg = owned('E').filter(k => front(k) && !G.B.some(b => b.to === k && b.side === 'A') && !G.moves.some(m => m.to === k && m.side === 'A'))
    .sort((a, b) => S.r[a].p * (a === CAPITAL ? 0.7 : 1) - S.r[b].p * (b === CAPITAL ? 0.7 : 1));
  for (const k of tg.slice(0, style === 'aggressive' ? 2 : 1)) {
    const src = A.src(k), g = src ? S.r[src].p * 0.7 * (src === HQ ? 0 : 1) : 0, res = UK.reduce((s, u) => s + Math.floor(S.res[u]) * upw(u), 0);
    if (style === 'aggressive') for (const ab of ['b2', 'missile', 'air']) if (!abilityWhy(ab, k) && S.r[k].p > 15) A.ability(ab, k);
    if (chance(res + g, k) >= thr) {
      G.force = ZERO(); for (const u of UK) G.force[u] = Math.floor(S.res[u]);
      A.assault(k, true, src && src !== HQ && g > 2 ? src : null);
    }
  }
  if (style === 'aggressive') { const n = owned('N').find(k => front(k) && A.secureCost(k) < S.f * 0.3); if (n) A.secure(n); }
}

function trace(min) {
  const S = G.S, sum = o => Math.round(owned(o).reduce((s, k) => s + S.r[k].p, 0));
  console.log(`${min}m A${owned('A').length}:${sum('A')}+res${Math.round(cpow(S.res))} E${owned('E').length}:${sum('E')} N${owned('N').length} f${Math.round(S.f)} inc${inc()} r${rank()} | ${owned('E').map(k => k + Math.round(S.r[k].p)).join(' ')}`);
}
function run(style, sd) {
  seed = sd * 7919; reset(); const S = G.S, out = { style, end: null, t: 0, at3: null, at10: null, lost3: [] };
  const a0 = owned('A'), full = []; W.on('log', l => full.push({ ...l, t: Math.floor(G.S.t) }));
  for (let i = 0; i < MAXMIN * 240; i++) {
    tick(0.25); if (i % 8 === 0) play(style);
    if (i === 3 * 240) { out.at3 = owned('A').length + 'A/' + owned('E').length + 'E'; out.lost3 = a0.filter(k => S.r[k].o !== 'A'); }
    if (i === 10 * 240) out.at10 = owned('A').length + 'A/' + owned('E').length + 'E';
    if (process.env.TRACE === style && i % 480 === 0) trace(i / 240);
    if (G.over) { out.end = 'lost'; break; }
    if (S.won) { out.end = 'won'; break; }
  }
  out.t = +(S.t / 60).toFixed(1); out.rank = rank(); out.final = owned('A').length + 'A/' + owned('E').length + 'E';
  if (process.env.LOG === style) console.log(full.map(l => `${Math.floor(l.t / 60)}:${String(l.t % 60).padStart(2, '0')} ${l.m}`).join('\n'));
  out.nan = Object.values(S.r).some(x => !Number.isFinite(x.p));
  return out;
}

for (const style of ['idle', 'cautious', 'aggressive']) {
  const rs = []; for (let i = 1; i <= RUNS; i++) rs.push(run(style, i));
  console.log(`\n== ${style} ==`);
  for (const o of rs) console.log(`${o.end || 'timeout'} at ${o.t} min | 3min ${o.at3} lost [${o.lost3}] | 10min ${o.at10} | final ${o.final} rank ${o.rank}${o.nan ? ' NaN!' : ''}`);
  const sum = e => { const tt = rs.filter(o => o.end === e).map(o => o.t).sort((a, b) => a - b); return `${e} ${tt.length}/${RUNS}` + (tt.length ? ` (median ${tt[tt.length >> 1]} min, range ${tt[0]}-${tt[tt.length - 1]})` : ''); };
  const l3 = rs.reduce((s, o) => s + o.lost3.length, 0) / RUNS;
  console.log(`SUMMARY ${style}: ${sum('won')} | ${sum('lost')} | avg allied regions lost by 3 min: ${l3.toFixed(1)}`);
}

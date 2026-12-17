import * as esbuild from 'esbuild';
import { writeFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url';
globalThis.localStorage = { getItem: () => null, setItem() {} };
let seed = +process.argv[2] || 1; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const r = await esbuild.build({ stdin: { contents: "export * from './src/core/state.js'; export * from './src/core/sim.js'; export * from './src/core/bus.js';", resolveDir: '/home/user/warfront' }, bundle: true, format: 'esm', write: false, loader: { '.json': 'json' } });
const f = join(mkdtempSync(join(tmpdir(), 'wfai-')), 'core.mjs'); writeFileSync(f, r.outputFiles[0].text);
const W = await import(pathToFileURL(f).href); const { G, A, tick, setMode, incOf, MODE, aRank } = W;
const C = { bs: 0, fall: 0, cap: 0, win: 0 }; W.on('battle:start', b => b.side === 'E' && C.bs++); W.on('fall', () => C.fall++); W.on('battle:end', e => e.b.side === 'E' && e.won && C.win++);
setMode('world'); G.S = W.fresh(); A.playAs(+process.argv[3] || 3);
const rep = () => { const S = G.S, o = {}; for (const k in S.r) { const x = S.r[k], id = x.o === 'E' ? x.fc | 0 : x.o; (o[id] = o[id] || { n: 0, p: 0, ex: 0 }); o[id].n++; o[id].p += x.p; o[id].ex += x.ex ? 1 : 0; }
  return Object.entries(o).map(([id, v]) => { const a = S.ai[id]; return `${id}:${v.n}r/${Math.round(v.p)}p/${v.ex}ex` + (a ? `/rk${aRank(a)}/t${Object.keys(a.tk).length}/$${Math.round(incOf('E', +id))}` : ''); }).join(' '); };
for (let m = 0; m <= +(process.argv[4] || 60); m++) { if (m % 10 === 0) console.log(m + 'm', rep(), JSON.stringify(C)); for (let i = 0; i < 120; i++) tick(0.5); }


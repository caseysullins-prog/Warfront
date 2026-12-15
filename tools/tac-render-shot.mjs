// Screenshots of the Command-battle renderer on the hand-made fixture + draw() timing.
// usage: node tools/tac-render-shot.mjs [outDir]   (needs global playwright: NODE_PATH=$(npm root -g))
import { createRequire } from 'module';
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { tmpdir } from 'os';
const require = createRequire(import.meta.url), root = join(dirname(fileURLToPath(import.meta.url)), '..');
const esbuild = require('esbuild'), { chromium } = require('playwright');
const out = process.argv[2] || join(tmpdir(), 'tac-shots'); mkdirSync(out, { recursive: true });
const entry = `import { fixture } from './tools/tac-fixture.mjs'; import * as R from './src/battle/tac/render.js'; import { makeBattle } from './src/battle/tac/scenario.js';
const cv = document.getElementById('c'); R.initRender(cv); R.resizeRender(390, 844, devicePixelRatio);
window.shot = (bio, z, x, y, time) => { const T = bio.startsWith('reg:') ? makeBattle({ mode: 'atk', reg: bio.slice(4), A: 40, D: 30, seed: 5 }) : fixture(bio, { time }); if (bio.startsWith('reg:')) { T.time = time; for (const s of T.sq) s.seen = 1; } T.cam = { x, y, z }; for (let i = 0; i < 3; i++) R.draw(T, 0.016); window.T = T; }; Object.defineProperty(window,'TT',{get:()=>window.T});
window.strip = () => { const T = window.T; T.fx = []; T.sq = []; T.sm = null; T.vis = null; }; window.perf = n => { const T = window.T; R.draw(T, 0.016); const t0 = performance.now(); for (let i = 0; i < n; i++) { T.time += 0.016; for (const f of T.fx) { f.life -= 0.004; if (f.life < 0) f.life += f.l0; } R.draw(T, 0.016); } return (performance.now() - t0) / n; };`;
const js = esbuild.buildSync({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, format: 'iife', write: false, logLevel: 'error' }).outputFiles[0].text;
const page_ = join(out, 'page.html');
writeFileSync(page_, `<!doctype html><html><body style="margin:0;background:#000"><canvas id="c"></canvas><script>${js}</script></body></html>`);
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
p.on('pageerror', e => console.log('PAGE ERROR', e.message)); p.on('console', m => m.type() === 'error' && console.log('console', m.text()));
await p.goto('file://' + page_);
const shots = (process.env.SHOTS ? JSON.parse(process.env.SHOTS) : [['temperate', 1, 280, 480, 30], ['temperate', 0.45, 0, 0, 6], ['urban', 1, 280, 480, 30], ['desert', 0.45, 0, 0, 30], ['snow', 1.8, 380, 560, 30], ['reg:ger', 0.45, 0, 0, 5], ['reg:bra', 0.45, 0, 0, 5], ['reg:bra', 1, 300, 600, 30]]);
for (const [bio, z, x, y, t] of shots) { await p.evaluate(a => window.shot(...a), [bio, z, x, y, t]); const f = join(out, `${bio.replace(':', '-')}-z${z}.png`); await p.screenshot({ path: f }); console.log(f); }
await p.evaluate(() => window.shot('temperate', 1, 280, 480, 30));
console.log('draw ms avg (z1, 120 frames):', (await p.evaluate(() => window.perf(120))).toFixed(2));
await p.evaluate(() => window.shot('urban', 0.45, 0, 0, 30));
console.log('draw ms avg (z0.45 overview, 120 frames):', (await p.evaluate(() => window.perf(120))).toFixed(2));
await p.evaluate(() => window.shot('reg:bra', 0.45, 0, 0, 30));
console.log('draw ms avg (makeBattle bra forest, z0.45, 120 frames):', (await p.evaluate(() => window.perf(120))).toFixed(2));
if (process.env.BREAK) for (const k of ["fx", "sq", "sm", "vis", "shells", "wrecks"]) { await p.evaluate(k => { window.shot("temperate", 1, 280, 480, 30); window.T[k] = k === "sm" || k === "vis" ? null : []; }, k); console.log("without", k, (await p.evaluate(() => window.perf(120))).toFixed(2)); }
await b.close();

// Command battle (tac) test at phone size: deploy -> START -> select + order + support call -> auto-play to the end
// -> after-action report -> back to the map. One 'atk' and one 'def' run. Fails on page errors or a stuck world.
// usage: NODE_PATH=$(npm root -g) node tools/tac-test.mjs [shotsDir]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'shots'; mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const errs = [], fail = m => { console.error('FAIL', m); errs.push(m); };

async function run(mode) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  p.setDefaultTimeout(5000);
  p.on('console', m => { if (m.type() === 'error') errs.push(mode + ': ' + m.text()); });
  p.on('pageerror', e => errs.push(mode + ': ' + String(e)));
  await p.clock.install();
  await p.goto(pathToFileURL(process.cwd() + '/index.html').href);
  await p.clock.runFor(500);
  await p.click('#tgo'); await p.clock.runFor(300);
  await p.evaluate(m => {
    window.__tac.start({ mode: m, reg: 'ger', A: 40, D: 30, comp: { inf: 24, tank: 3, arty: 1, heli: 1, drone: 0 } });
  }, mode);
  await p.clock.runFor(600);
  const T = (f, a) => p.evaluate(f, a);
  if (!(await T(() => window.__warfront.paused))) fail(mode + ': world not paused during battle');
  if (!(await p.isVisible('#tstart'))) fail(mode + ': no START in deploy');
  // deploy: drag the first squad a little (stays in the zone)
  const s0 = await T(() => { const t = window.__tac.get(), s = t.sq.find(q => q.side === 'A'); return { id: s.id, x: s.x, y: s.y }; });
  await p.click('#tsq .sc'); await p.clock.runFor(200);
  if (mode === 'atk') await p.screenshot({ path: `${out}/tac-deploy.png` });
  if (mode === 'def') { // placement phase: Auto-place puts squads at the flags and digs trenches
    if (!(await p.isVisible('#tauto'))) fail('def: no Auto-place button');
    await p.click('#tauto'); await p.clock.runFor(200);
    const tr = await T(() => window.__tac.get().trn.list.length); if (!tr) fail('def: Auto-place dug no trenches');
    await p.screenshot({ path: `${out}/tac-deploy-def.png` });
  }
  await p.click('#tstart'); await p.clock.runFor(400);
  if (await T(() => window.__tac.get().paused)) fail(mode + ': still paused after START');
  await p.clock.runFor(12000);
  // select first card, tap ground -> move order
  await p.click('#tsq .sc'); await p.clock.runFor(200);
  if (!(await T(() => window.__tac.get().sel.length))) fail(mode + ': card did not select');
  await p.click('.to[data-o="fast"]');
  await p.mouse.click(120, 330); await p.clock.runFor(300);
  const ot = await T(() => { const t = window.__tac.get(); return t.sel.length && t.sq.find(q => q.id === t.sel[0]).ord.t; });
  if (ot !== 'fast') fail(mode + ': tap did not give a fast order, got ' + ot);
  // support: artillery on a map point
  await p.click('.ts[data-s="arty"]'); await p.mouse.click(230, 260); await p.clock.runFor(100);
  if (mode === 'atk') await p.screenshot({ path: `${out}/tac-target.png` });
  await p.click('#tfire'); await p.clock.runFor(200);
  if (!(await T(() => window.__tac.get().sup.A.arty > 0))) fail(mode + ': artillery not called');
  await p.click('#tsq .sc:nth-child(2)'); await p.clock.runFor(2500);
  if (mode === 'atk') await p.screenshot({ path: `${out}/tac-battle.png` });
  // pause-and-plan
  await p.click('#tpause'); await p.clock.runFor(500);
  const t0 = await T(() => window.__tac.get().time); await p.clock.runFor(1000);
  if ((await T(() => window.__tac.get().time)) !== t0) fail(mode + ': pause did not stop the sim');
  await p.click('#tpause');
  // let both AIs finish it
  await T(() => { const t = window.__tac.get(); t.autoA = 1; t.speed = 8; });
  for (let i = 0; i < 400 && !(await T(() => window.__tac.get().end)); i++) await p.clock.runFor(1000);
  if (!(await T(() => window.__tac.get().end))) fail(mode + ': battle never ended');
  await p.clock.runFor(4000);
  if (!(await p.isVisible('#tres'))) fail(mode + ': no result screen');
  else await p.screenshot({ path: `${out}/tac-result-${mode}.png` });
  await p.click('#tback'); await p.clock.runFor(300);
  if (await T(() => window.__warfront.paused)) fail(mode + ': world still paused after Back');
  if (await p.isVisible('#tac')) fail(mode + ': overlay still visible');
  console.log(mode, 'ok', await T(() => document.querySelector('#trh').textContent));
  await p.close();
}
await run('atk');
await run('def');
await b.close();
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log('tac-test passed');

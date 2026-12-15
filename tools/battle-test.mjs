// Personal battle test at phone size: one battle won by actually playing it (launched through the
// Region panel's "Lead the assault"), one lost by doing nothing. Fails on console errors or wrong outcome.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { pathToFileURL } from 'node:url';
const out = process.argv[2] || 'shots';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
const errs = [], fail = m => { console.error('FAIL', m); errs.push(m); };
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push(String(e)));
await p.clock.install();
await p.goto(pathToFileURL(process.cwd() + '/index.html').href);
await p.clock.runFor(500);
await p.click('#tgo'); await p.clock.runFor(300);
const M = () => p.evaluate(() => { const m = window.__mini.get(); return m && { end: m.end, hp: m.hp, k: m.k, wave: m.wave, res: m.res, en: m.en.map(e => [e.x, e.y]), line: m.line, cds: m.cds }; });

// ---- 1. win: weak enemy region, rank CPT so every weapon is unlocked ----
await p.evaluate(() => { const G = window.__warfront; G.S.xp = 300; G.S.res.inf = 20; });
let lead = false;
for (const k of await p.evaluate(() => Object.keys(window.__warfront.S.r).filter(k => window.__warfront.S.r[k].o === 'E').sort((a, b) => (a === 'mos') - (b === 'mos')))) {
  await p.evaluate(k => { const G = window.__warfront; G.sel = k; G.S.r[k].p = 25; }, k);
  await p.clock.runFor(300);
  if (await p.locator('#panel [data-a=all][data-u=inf]').count()) { await p.evaluate(() => document.querySelector('#panel [data-a=all][data-u=inf]').click()); await p.clock.runFor(300); if (await p.locator('#panel [data-a=lead]:not([disabled])').count()) { lead = k; await p.evaluate(() => document.querySelector('#panel [data-a=lead]').click()); break; } }
}
if (!lead) fail('no enemy region on the front to attack');
await p.clock.runFor(2500);
if (await p.locator('#ov').isHidden()) fail('battle overlay did not open');
let held = false, i = 0, shot = false;
for (; i < 1500; i++) {
  const m = await M(); if (!m || m.end) break;
  if (m.wave >= 2 && !shot && m.en.length > 3) { await p.screenshot({ path: `${out}/battle-play.png` }); shot = true; }
  const t = m.en.reduce((a, e) => (!a || e[1] > a[1] ? e : a), null);
  if (!t || t[1] < 0) { await p.clock.runFor(100); continue; }
  // every so often use a heavy weapon (tap button, then tap target)
  const w = ['gl', 'jav', 'air'].find(w => m.cds[w] <= 0 && m.en.length > 4);
  if (w && i % 10 === 0) {
    if (held) { await p.mouse.up(); held = false; }
    await p.click(`#wbar [data-w=${w}]`); await p.mouse.click(t[0], t[1] + 6); await p.clock.runFor(60); continue;
  }
  await p.mouse.move(t[0], t[1] + 6); if (!held) { await p.mouse.down(); held = true; }
  await p.clock.runFor(80);
}
if (held) await p.mouse.up();
await p.clock.runFor(2000);
const r1 = await M();
await p.screenshot({ path: `${out}/battle-won.png` });
const own1 = await p.evaluate(k => window.__warfront.S.r[k].o, lead);
console.log('won battle:', JSON.stringify({ region: lead, res: r1 && r1.res, kills: r1 && r1.k, owner: own1, steps: i }));
if (!r1 || !r1.res || !r1.res.w) fail('expected a win');
if (r1 && r1.res && !(r1.res.st >= 1)) fail('a win should give at least 1 star');
if (own1 !== 'A') fail('won region should now be allied');
if (await p.locator('#mres').isHidden()) fail('result screen not shown');
await p.click('#back'); await p.clock.runFor(300);
if (await p.locator('#ov').isVisible()) fail('overlay should close');
// victory dialog (if the capital fell) would cover the map; close it for the next test
if (await p.locator('#end').isVisible()) await p.click('#again');
while (await p.locator('.mdl button').count()) { await p.locator('.mdl button').first().click(); await p.clock.runFor(200); }

// ---- 2. lose: hopeless defense, no input ----
await p.evaluate(() => { const G = window.__warfront; G.S.r.ger.o = 'A'; window.__mini.start({ mode: 'def', reg: 'ger', A: 2, D: 150 }); });
for (let j = 0; j < 600; j++) { const m = await M(); if (!m || m.end) break; if (j === 120) await p.screenshot({ path: `${out}/battle-losing.png` }); await p.clock.runFor(250); }
await p.clock.runFor(2000);
const r2 = await M();
await p.screenshot({ path: `${out}/battle-lost.png` });
const own2 = await p.evaluate(() => window.__warfront.S.r.ger.o);
console.log('lost battle:', JSON.stringify({ res: r2 && r2.res, kills: r2 && r2.k, owner: own2 }));
if (!r2 || !r2.res || r2.res.w) fail('expected a loss');
if (r2 && r2.res && r2.res.st !== 0) fail('a loss gives 0 stars');
if (own2 !== 'E') fail('lost defense should hand the region to the Iron Pact');
await p.click('#back'); await p.clock.runFor(300);
const paused = await p.evaluate(() => window.__warfront.paused);
if (paused) fail('world should resume after the battle');
console.log(JSON.stringify({ errs }));
await b.close();
if (errs.length) process.exit(1);

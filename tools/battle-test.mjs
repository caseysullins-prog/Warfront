// Personal battle test at phone size. For each mode one win by actually playing (a bot that taps
// unit cards, slots / lane pads, holds the MG on the nearest threat and uses heavy weapons) and one
// loss by doing nothing. The assault win is launched through the Region panel ("Lead the assault").
// Fails on console errors, wrong outcomes or a world that stays paused.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { pathToFileURL } from 'node:url';
const out = process.argv[2] || 'shots';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
p.setDefaultTimeout(5000);
const errs = [], fail = m => { console.error('FAIL', m); errs.push(m); };
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push(String(e)));
await p.clock.install();
await p.goto(pathToFileURL(process.cwd() + '/index.html').href);
await p.clock.runFor(500);
await p.click('#tgo'); await p.clock.runFor(300);
await p.evaluate(() => { window.__warfront.S.xp = 400; }); // CPT: every weapon unlocked

// battle snapshot in screen coordinates
const M = () => p.evaluate(() => {
  const m = window.__mini.get(); if (!m) return null;
  const hard = { veh: 1, boss: 1, bunk: 1, heli: 1 };
  return { end: m.end, res: m.res, k: m.k, mode: m.mode, ph: m.ph, wave: m.wave, obj: m.obj, cp: m.cp, met: m.met, pool: m.pool, sel: m.sel, him: m.him, hp: m.hp, tl: m.tl, line: m.line, cds: m.cds, mod: m.mod.k,
    en: m.u.filter(u => u.side === 'E' && u.y - m.cam > 70 && u.y - m.cam < m.line).map(u => [u.x, u.y - m.cam, hard[u.t] ? 1 : 0]),
    slots: m.slots && m.slots.map(s => [s.x, s.y, s.u && !s.u.dead ? 1 : 0]) };
});
let held = false;
const release = async () => { if (held) { await p.mouse.up(); held = false; } };
const tap = async (x, y) => { await release(); await p.mouse.click(x, y); };
const COST = { tank: 6, jav: 4, mg: 3, rifle: 2 }, ACOST = { rifle: 25, jav: 35, tank: 55 };

async function play(maxSteps, shotAt) {
  let i = 0, shot = false;
  for (; i < maxSteps; i++) {
    const m = await M(); if (!m || m.end) break;
    if (!shot && shotAt(m)) { await p.screenshot({ path: `${out}/battle-${m.mode}-play.png` }); shot = true; }
    if (m.mode === 'def' && m.ph === 'deploy') { // fill the line: heavy units first, then go
      const free = m.slots.map((s, j) => [s, j]).filter(([s]) => !s[2]), t = ['tank', 'jav', 'mg', 'rifle'].find(t => m.cp >= COST[t]);
      if (free.length && t) {
        if (m.sel !== t) { await release(); await p.click(`#cmd [data-c=${t}]`); }
        const [s] = free.sort((a, b) => (t === 'tank' ? (b[1] & 1) - (a[1] & 1) : (a[1] & 1) - (b[1] & 1)))[0]; await tap(s[0], s[1]); await p.clock.runFor(50); continue;
      }
      await release(); await p.click('#mgo'); await p.clock.runFor(100); continue;
    }
    if (m.mode === 'atk' && i % 4 === 0) { // send the next unit up the busiest lane
      const t = m.en.some(e => e[2]) && m.pool.jav && i % 8 === 0 ? 'jav' : m.pool.tank && m.met >= 55 ? 'tank' : m.pool.rifle ? 'rifle' : m.pool.jav ? 'jav' : 'tank';
      if (m.pool[t] && m.met >= ACOST[t]) {
        if (m.sel !== t) { await release(); await p.click(`#cmd [data-c=${t}]`); }
        const cnt = [0, 1, 2].map(l => m.en.filter(e => Math.floor(e[0] / (390 / 3)) === l).length), l = m.en.length ? cnt.indexOf(Math.max(...cnt)) : i % 3;
        await tap(390 * (l * 2 + 1) / 6, m.line + 36); await p.clock.runFor(50); continue;
      }
    }
    const t = m.en.find(e => e[2] && e[1] > 120) || m.en.reduce((a, e) => (!a || e[1] > a[1] ? e : a), null);
    if (!t) { await release(); await p.clock.runFor(100); continue; }
    if (m.him > 0 && m.en.length > 5 && i % 15 === 0) { await release(); await p.click('#cmd [data-c=him]'); await p.mouse.click(t[0], t[1]); await p.clock.runFor(60); continue; }
    const w = (t[2] && m.cds.jav <= 0 && 'jav') || ['gl', 'air'].find(w => m.cds[w] <= 0 && m.en.length > 3);
    if (w && i % 5 === 0 && await p.locator(`#wbar [data-w=${w}]`).isEnabled()) { await release(); await p.click(`#wbar [data-w=${w}]`); await p.mouse.click(t[0], t[1] + 6); await p.clock.runFor(60); continue; }
    await p.mouse.move(t[0], t[1] + 6); if (!held) { await p.mouse.down(); held = true; }
    await p.clock.runFor(90);
  }
  await release(); await p.clock.runFor(2000);
  return { m: await M(), i };
}
async function check(name, r, win, reg, owner) {
  const { m, i } = r, own = await p.evaluate(k => window.__warfront.S.r[k].o, reg);
  console.log(name + ':', JSON.stringify({ reg, mod: m && m.mod, res: m && m.res, kills: m && m.k, owner: own, steps: i }));
  if (!m || !m.res || m.res.w !== win) fail(`${name}: expected a ${win ? 'win' : 'loss'}`);
  else if (win ? !(m.res.st >= 1) : m.res.st !== 0) fail(`${name}: wrong stars`);
  if (own !== owner) fail(`${name}: region owner should be ${owner}, is ${own}`);
  if (await p.locator('#mres').isHidden()) fail(`${name}: result screen not shown`);
  await p.screenshot({ path: `${out}/battle-${name}.png` });
  await p.click('#back'); await p.clock.runFor(300);
  if (await p.locator('#ov').isVisible()) fail(`${name}: overlay should close`);
  if (await p.evaluate(() => window.__warfront.paused)) fail(`${name}: world should resume after the battle`);
  if (await p.locator('#end').isVisible()) await p.click('#again');
  while (await p.locator('.mdl button').count()) { await p.locator('.mdl button').first().click(); await p.clock.runFor(200); }
}

// ---- 1. assault win, launched from the Region panel ----
await p.evaluate(() => { window.__warfront.S.res.inf = 20; window.__warfront.S.res.tank = 3; });
let lead = false;
for (const k of await p.evaluate(() => Object.keys(window.__warfront.S.r).filter(k => window.__warfront.S.r[k].o === 'E').sort((a, b) => (a === 'mos') - (b === 'mos')))) {
  await p.evaluate(k => { const G = window.__warfront; G.sel = k; G.S.r[k].p = 20; delete G.S.r[k].comp; }, k);
  await p.clock.runFor(300);
  if (await p.locator('#panel [data-a=all][data-u=inf]').count()) {
    await p.evaluate(() => { for (const u of ['inf', 'tank']) document.querySelector(`#panel [data-a=all][data-u=${u}]`)?.click(); }); await p.clock.runFor(300);
    if (await p.locator('#panel [data-a=qlead]:not([disabled])').count()) { lead = k; await p.evaluate(() => document.querySelector('#panel [data-a=qlead]').click()); break; }
  }
}
if (!lead) fail('no enemy region on the front to attack');
await p.clock.runFor(2500);
if (await p.locator('#ov').isHidden()) fail('battle overlay did not open');
await check('atk-won', await play(2600, m => m.obj >= 1 && m.en.length > 3), true, lead, 'A');

// ---- 2. assault loss: no input, the clock runs out ----
await p.evaluate(() => { const G = window.__warfront; G.S.r.kaz.o = 'E'; window.__mini.start({ mode: 'atk', reg: 'kaz', A: 6, D: 60 }); });
for (let j = 0; j < 200; j++) { const m = await M(); if (!m || m.end) break; await p.clock.runFor(1000); }
await p.clock.runFor(2000);
await check('atk-lost', { m: await M(), i: 0 }, false, 'kaz', 'E');

// ---- 3. defense win: deploy units each phase and fight ----
await p.evaluate(() => { const G = window.__warfront; G.S.r.fra.o = 'A'; window.__mini.start({ mode: 'def', reg: 'fra', A: 24, D: 30, comp: { inf: 8, tank: 1, arty: 1, heli: 0, drone: 0 } }); });
await check('def-won', await play(2600, m => m.wave >= 2 && m.en.length > 4), true, 'fra', 'A');

// ---- 4. defense loss: hopeless, no input ----
await p.evaluate(() => { const G = window.__warfront; G.S.r.ger.o = 'A'; window.__mini.start({ mode: 'def', reg: 'ger', A: 2, D: 150 }); });
for (let j = 0; j < 400; j++) { const m = await M(); if (!m || m.end) break; if (j === 60) await p.screenshot({ path: `${out}/battle-def-losing.png` }); await p.clock.runFor(500); }
await p.clock.runFor(2000);
await check('def-lost', { m: await M(), i: 0 }, false, 'ger', 'E');

console.log(JSON.stringify({ errs }));
await b.close();
if (errs.length) process.exit(1);

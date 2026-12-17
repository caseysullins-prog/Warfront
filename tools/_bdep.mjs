import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)(process.env.NODE_PATH + '/playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.clock.install(); await p.goto(pathToFileURL('/home/user/warfront/index.html').href); await p.clock.runFor(500);
await p.click('#tgo'); await p.clock.runFor(300);
await p.evaluate(() => window.__tac.start({ mode: 'def', reg: 'ger', A: 40, D: 34, comp: { inf: 24, tank: 3, arty: 1, heli: 1, drone: 0 } }));
await p.clock.runFor(800);
const before = await p.evaluate(() => { const T = window.__tac.get(), s = T.sq.find(q => q.side === 'A' && q.kind === 'rifle'); return { id: s.id, x: Math.round(s.x), y: Math.round(s.y), dz: T.dz.A }; });
// select the squad via its card, then tap a spot 250px higher in its half
await p.evaluate(id => { window.__tac.get().sel = [id]; }, before.id);
const tgt = { x: before.x + 120, y: before.y - 200 };
await p.evaluate(t => { const T = window.__tac.get(), s = T.sq.find(q => q.id === T.sel[0]); }, tgt);
await p.screenshot({ path: '/tmp/claude-0/s/752126119002/scratchpad/bt/def-deploy.png' });
console.log(JSON.stringify(before), errs); await b.close();

// Headless check: loads the game in Chromium at phone sizes, plays a battle, saves screenshots.
// Usage: node tools/shot.mjs [outdir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const out = process.argv[2] || join(root, 'shots');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  try {
    const p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const f = p.endsWith('/') ? join(p, 'index.html') : p;
    res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' });
    res.end(await readFile(f));
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = server.address().port;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function page(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => errors.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // the page loads three.js from jsdelivr; serve it from node_modules instead
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.187.0/**', async (route) => {
    const rel = new URL(route.request().url()).pathname.replace('/npm/three@0.187.0/', '');
    route.fulfill({ body: await readFile(join(root, 'node_modules/three', rel)), contentType: 'text/javascript' });
  });
  await pg.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto(`http://localhost:${port}/index.html`);
  await pg.waitForFunction(() => document.getElementById('hQuick'), null, { timeout: 30000 });
  return pg;
}
const p1 = await page(844, 390);
await p1.screenshot({ path: join(out, 'title.png') });
await p1.click('#hQuick');
await p1.waitForTimeout(800);
await p1.evaluate(() => { const g = window.__game; g.sel = g.b.s.units.filter((u) => u.side === 0).map((u) => u.id); });
await p1.waitForTimeout(500);
await p1.screenshot({ path: join(out, 'deploy.png') });
await p1.click('#begin');
// advance the whole player army, then fast-forward
await p1.evaluate(() => {
  const g = window.__game, b = g.b;
  const mine = b.s.units.filter((u) => u.side === 0);
  for (const u of mine) b.orderAttack([u.id], b.s.units.find((e) => e.side === 1 && e.T.cls === u.T.cls)?.id ?? 12, false);
});
await p1.click('#bSpeed'); await p1.click('#bSpeed');
await p1.waitForTimeout(12000);
await p1.evaluate(() => { const g = window.__game; const u = g.b.s.units.find((x) => x.engaged) || g.b.s.units[3]; g.view.cam.x = u.cx; g.view.cam.z = u.cz; g.view.cam.tdist = 45; g.sel = [3, 4]; });
await p1.waitForTimeout(1200);
await p1.screenshot({ path: join(out, 'melee.png') });
await p1.evaluate(() => { const g = window.__game; g.view.cam.tdist = 18; g.view.cam.dist = 18; });
await p1.waitForTimeout(1500);
await p1.screenshot({ path: join(out, 'close.png') });
await p1.evaluate(() => { const g = window.__game; g.view.cam.tdist = 260; });
await p1.waitForTimeout(1200);
await p1.screenshot({ path: join(out, 'wide.png') });
const fps = await p1.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }));
const st = await p1.evaluate(() => ({ time: window.__game.b.s.time, phase: window.__game.b.s.phase, lost: window.__game.b.s.stats }));
const p2 = await page(390, 844);
await p2.click('#hQuick');
await p2.waitForTimeout(800);
await p2.screenshot({ path: join(out, 'portrait.png') });
console.log(JSON.stringify({ fps, st, errors }, null, 1));
await browser.close();
server.close();

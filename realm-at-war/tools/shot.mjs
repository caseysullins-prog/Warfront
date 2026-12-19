// Headless check: loads the game in Chromium at phone sizes, plays a battle, saves screenshots.
// Usage: node tools/shot.mjs [outdir] [siege [walls] [kind]]   (siege: opens a siege battle instead of the field battle)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const args = process.argv.slice(2);
const si = args.indexOf('siege');
const siegeMode = si >= 0 ? { walls: +(args[si + 1] ?? 2), kind: args[si + 2] || 'castle' } : null;
const out = (si !== 0 && args[0]) || join(root, 'shots');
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
if (siegeMode) {
  await siegeShots();
  await browser.close();
  server.close();
  process.exit(0);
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

// ---------- siege ----------
async function siegeShots() {
  const pg = await page(844, 390);
  const { walls, kind } = siegeMode;
  await pg.evaluate(async ({ walls, kind }) => {
    const m = await import('/src/ui/battleScreen.js');
    const { ARMIES } = await import('/src/sim/units.js');
    document.getElementById('app').hidden = true;
    const garrison = { name: 'Kingdom of Scotland', color: '#1f4e9c', color2: '#eef1f6', units: ['general', 'spears', 'spears', 'serjeants', 'archers', 'archers', 'sergeants'] };
    m.openBattle({ quick: true, seed: 3, armies: [ARMIES.england, garrison], playerSide: 0, siege: { defender: 1, walls, kind, equipment: { rams: 1, ladders: 3, towers: walls >= 2 ? 1 : 0 } } });
  }, { walls, kind });
  await pg.waitForTimeout(1200);
  const cam = (x, z, dist, yaw = 0) => pg.evaluate(([x, z, dist, yaw]) => { const v = window.__game.view; v.cam.x = x; v.cam.z = z; v.cam.tdist = v.cam.dist = dist; v.cam.yaw = yaw; }, [x, z, dist, yaw]);
  const g = await pg.evaluate(() => { const g = window.__game.b.s.siege; return { cx: g.cx, cz: g.cz, frontZ: g.frontZ, hd: g.hd }; });
  await cam(0, g.frontZ - 60, 260);
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: join(out, 'siege-deploy.png') });
  await cam(g.cx, g.cz, 120, 0.6);
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: join(out, 'siege-town.png') });
  await pg.click('#begin');
  // the player's taps: the gate with foot selected orders the ram, a wall orders a climb
  await cam(0, g.frontZ - 70, 110);
  await pg.waitForTimeout(600);
  const tapAt = async (id, wx, wy, wz) => {
    const p = await pg.evaluate(([id, wx, wy, wz]) => { window.__game.sel = [id]; return window.__game.view.project(wx, wy, wz); }, [id, wx, wy, wz]);
    await pg.touchscreen.tap(p[0], p[1]);
    await pg.waitForTimeout(150);
    return pg.evaluate((id) => window.__game.b.s.units[id].order.k, id);
  };
  const gate = await pg.evaluate(() => { const b = window.__game.b, G = b.s.siege.gates[0]; return [G.x, b.terrain.h0 + 2, G.z + G.nz * 2]; });
  const wall = await pg.evaluate(() => { const b = window.__game.b, g = b.s.siege, [x, z] = b.sg.loop.pt(g.gates[0].p + 30); return [x, b.terrain.h0 + g.walk, z]; });
  const taps = { gate: await tapAt(4, ...gate), wall: await tapAt(3, ...wall) };
  await pg.evaluate(() => { window.__game.sel = []; });
  // let the AI play both sides at triple speed
  await pg.evaluate(async () => {
    const { aiThink } = await import('/src/sim/ai.js');
    setInterval(() => { const b = window.__game.b; if (b.s.phase === 'battle') aiThink(b, 0); }, 333);
  });
  await pg.click('#bSpeed'); await pg.click('#bSpeed');
  const t0 = Date.now();
  const waitFor = async (fn, ms) => { for (let k = 0; k < ms / 250; k++) { if (await pg.evaluate(fn)) return true; await pg.waitForTimeout(250); } return false; };
  await waitFor(() => window.__game.b.s.siege.xp.some((X) => X.k === 'ladder') && window.__game.b.s.sol.lv.some((v) => v > 0.2 && v < 0.9), 60000);
  const lad = await pg.evaluate(() => { const b = window.__game.b, g = b.s.siege; const X = g.xp.find((x) => x.k === 'ladder'); return X ? X.g[0] : [0, g.frontZ]; });
  await cam(lad[0], lad[1] + 4, 34, 0.5);
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: join(out, 'siege-ladders.png') });
  await cam(0, g.frontZ - 4, 40, -0.4);
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: join(out, 'siege-gate.png') });
  await waitFor(() => window.__game.b.s.siege.gates[0].broken || window.__game.b.s.phase === 'over', 120000);
  await pg.waitForTimeout(6000);
  await cam(0, g.frontZ + 12, 60, 0.2);
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: join(out, 'siege-breach.png') });
  await cam(g.cx, g.cz, 300, 0.3);
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: join(out, 'siege-wide.png') });
  const fps = await pg.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }));
  const calls = await pg.evaluate(() => window.__game.view.renderer.info.render.calls);
  const st = await pg.evaluate(() => { const b = window.__game.b; return { time: Math.round(b.s.time), phase: b.s.phase, gate: b.s.siege.gates.map((G) => Math.round(G.hp)), cap: b.s.siege.capT, lost: b.s.stats }; });
  // portrait, playing the defenders
  const p2 = await page(390, 844);
  await p2.evaluate(async ({ walls, kind }) => {
    const m = await import('/src/ui/battleScreen.js');
    const { ARMIES } = await import('/src/sim/units.js');
    document.getElementById('app').hidden = true;
    m.openBattle({ quick: true, seed: 4, armies: [ARMIES.england, ARMIES.scotland], playerSide: 1, siege: { defender: 1, walls, kind: kind === 'castle' ? 'city' : 'castle', equipment: { rams: 1, ladders: 3, towers: 1 } } });
  }, { walls, kind });
  await p2.waitForTimeout(1500);
  await p2.screenshot({ path: join(out, 'siege-portrait.png') });
  console.log(JSON.stringify({ siege: siegeMode, taps, wall: Date.now() - t0, fps, calls, st, errors }, null, 1));
}

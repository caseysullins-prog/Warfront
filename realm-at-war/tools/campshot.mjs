// Headless check of the campaign at phone size: new game, select, march, end turns. Screenshots to shots/.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(new URL('..', import.meta.url).pathname);
const out = join(root, 'shots');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try { const f = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }); res.end(await readFile(f)); } catch { res.writeHead(404); res.end(); }
}).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const [W, H] = (process.argv[2] || '844x390').split('x').map(Number);
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const pg = await ctx.newPage();
pg.on('pageerror', (e) => errors.push(String(e.stack || e)));
pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await pg.route('https://cdn.jsdelivr.net/npm/three@0.187.0/**', async (route) => {
  const rel = new URL(route.request().url()).pathname.replace('/npm/three@0.187.0/', '');
  route.fulfill({ body: await readFile(join(root, 'node_modules/three', rel)), contentType: 'text/javascript' });
});
await pg.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await pg.goto(`http://localhost:${server.address().port}/index.html`);
await pg.waitForSelector('#hNew');
await pg.click('#hNew');
await pg.click('button[data-f="england"]');
await pg.waitForFunction(() => window.__camp?.c, null, { timeout: 60000 });
await pg.waitForTimeout(1500);
await pg.screenshot({ path: join(out, 'camp-start.png') });
await pg.click('#modal .main');
// set up an assault: English king against the nearest foreign settlement, then fight it
const setup = await pg.evaluate((mode) => {
  const C = window.__camp, c = C.c;
  const a = c.armiesOf('england')[0];
  if (mode === 'siege') {
    const t = c.s.settlements.filter((s) => s.owner !== 'england').sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0];
    a.inside = null; a.x = t.x + 10; a.z = t.z + 10;
    if (!c.atWar('england', t.owner)) c.declareWar('england', t.owner);
    a.siege = { sid: t.id, turns: 2 }; t.besieged = true;
    const r = c.assault(a.id);
    C.fight(c.s.pending.shift());
    return { town: t.name, owner: t.owner, ok: !!r.battle };
  }
  const e = c.s.armies.find((o) => o.owner === 'scotland');
  a.inside = null; e.inside = null; a.x = e.x + 20; a.z = e.z; e.siege = null;
  if (!c.atWar('england', 'scotland')) c.declareWar('england', 'scotland');
  c.battle({ kind: 'field', att: a.id, def: e.id });
  C.fight(c.s.pending.shift());
  return { field: true };
}, process.argv[3] || 'siege');
await pg.waitForTimeout(2500);
await pg.screenshot({ path: join(out, 'cb-deploy.png') });
await pg.evaluate(() => { const g = window.__game; g.b.begin(); });
await pg.waitForTimeout(6000);
await pg.screenshot({ path: join(out, 'cb-fight.png') });
const fin = await pg.evaluate(() => { const b = window.__game.b; let i = 0; while (b.s.phase !== 'over' && i++ < 40000) b.step(); return { phase: b.s.phase, time: Math.round(b.s.time), taken: b.s.siegeTaken ?? null }; });
await pg.waitForSelector('#rAgain', { state: 'visible', timeout: 20000 });
await pg.screenshot({ path: join(out, 'cb-result.png') });
await pg.click('#rAgain');
await pg.waitForTimeout(1500);
await pg.screenshot({ path: join(out, 'cb-after.png') });
const after = await pg.evaluate(() => ({ camp: !document.getElementById('camp').hidden, saves: Object.keys(localStorage).filter((k) => k.includes('save')), toasts: document.getElementById('ctoasts').innerText, modal: document.getElementById('modal').hidden ? '' : document.getElementById('modal').innerText.slice(0, 120), king: window.__camp.c.armiesOf('england')[0]?.units.map((u) => u.men).join(',') }));
console.log(JSON.stringify({ setup, fin, after }, null, 1));
const st = await pg.evaluate(() => ({ turn: window.__camp.c.s.turn, pending: window.__camp.c.s.pending.length, modal: document.getElementById('modal').innerText.slice(0, 200) }));
console.log(JSON.stringify({ st, errors }, null, 1));
await browser.close(); server.close();

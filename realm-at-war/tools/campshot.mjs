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
// zoom out for overview
await pg.evaluate(() => { window.__camp.view.cam.tdist = 2200; });
await pg.waitForTimeout(1500);
await pg.screenshot({ path: join(out, 'camp-overview.png') });
// select the king's army in London and march toward Nottingham
const info = await pg.evaluate(() => {
  const C = window.__camp, c = C.c;
  const a = c.armiesOf('england')[0];
  C.view.focus(a.x, a.z, 300);
  C.select({ army: a.id });
  return { id: a.id };
});
await pg.waitForTimeout(800);
await pg.screenshot({ path: join(out, 'camp-army.png') });
const r = await pg.evaluate(() => {
  const C = window.__camp, c = C.c;
  const a = c.armiesOf('england')[0];
  const t = c.s.settlements.find((s) => s.name === 'Caernarfon');
  const res = c.order(a.id, t.x, t.z, { settlement: t.id });
  C.view.refresh();
  return { ok: res.ok, why: res.why, moved: res.moved?.length, path: !!c.army(a.id)?.path };
});
await pg.waitForTimeout(600);
for (let k = 0; k < 3; k++) {
  await pg.evaluate(() => window.__camp.endTurn());
  await pg.waitForTimeout(1500);
  await pg.evaluate(() => { const m = document.getElementById('modal'); const b = m.querySelector('[data-mb]'); if (!m.hidden && b && /Continue|Begin/.test(b.textContent)) b.click(); });
}
await pg.screenshot({ path: join(out, 'camp-turns.png') });
// open a settlement panel
await pg.evaluate(() => { const C = window.__camp; const t = C.c.s.settlements.find((s) => s.name === 'London'); C.view.focus(t.x, t.z, 200); C.select({ settlement: t.id }); });
await pg.waitForTimeout(900);
await pg.screenshot({ path: join(out, 'camp-town.png') });
const st = await pg.evaluate(() => ({ turn: window.__camp.c.s.turn, pending: window.__camp.c.s.pending.length, modal: document.getElementById('modal').innerText.slice(0, 200) }));
console.log(JSON.stringify({ info, r, st, errors }, null, 1));
await browser.close(); server.close();

// Battle playtest server: node tools/_bsrv.mjs PORT  then  curl -s "localhost:PORT/?c=<command>"
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import http from 'node:http';
const { chromium } = createRequire(import.meta.url)(process.env.NODE_PATH + '/playwright');
const PORT = +process.argv[2] || 8701, SH = '/tmp/claude-0/s/752126119002/scratchpad/pt' + PORT + '/'; (await import('node:fs')).mkdirSync(SH, { recursive: true });
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.clock.install(); await p.goto(pathToFileURL('/home/user/warfront/index.html').href); await p.clock.runFor(500);
await p.click('#tgo').catch(() => {}); await p.clock.runFor(300);
const E = (f, a) => p.evaluate(f, a);
const state = () => E(() => {
  const T = window.__tac.get(); if (!T) return 'no battle';
  const sq = s => `${s.side}#${s.id} ${s.name} [${s.kind}] ${s.state}${s.dug ? ' dug-in' : ''} ord=${s.ord.t} @${Math.round(s.x)},${Math.round(s.y)} str${Math.round(s.str * 100)}% sup${Math.round(s.sup)}`;
  const A = T.sq.filter(s => s.side === 'A' && s.state !== 'dead'), E = T.sq.filter(s => s.side === 'E' && s.state !== 'dead' && s.seen);
  return [`t=${Math.round(T.time)}s mode=${T.mode} map ${T.W}x${T.H} (you start at the bottom) ${T.end ? 'ENDED won=' + T.won : ''} deployZone=${JSON.stringify(T.dz.A)}`,
    'objectives: ' + T.obj.map(o => `${o.id} ${o.name} @${Math.round(o.x)},${Math.round(o.y)} owner=${o.own || '-'} cap=${(+o.cap || 0).toFixed(2)}`).join(' | '),
    `kills by you=${T.kills.A} by enemy=${T.kills.E} | squads lost: yours=${T.lost.A} enemy=${T.lost.E}`, 'YOUR UNITS:', ...A.map(sq), 'SEEN ENEMIES:', ...E.map(sq),
    'support (cooldown s/uses left): ' + ['arty', 'smoke', 'rkt', 'air'].map(k => `${k} ${Math.ceil(T.sup.A[k] || 0)}s/${T.sup.A.n[k] ?? 0}`).join(' '), 'recent messages: ' + T.msgs.slice(-8).map(m => m.t).join(' | ')].join('\n');
});
const H = {
  async start(m = 'atk', reg = 'ger', A = 40, D = 34) { await E(o => window.__tac.start(o), { mode: m, reg, A: +A, D: +D, comp: { inf: +A * 0.6, tank: 3, arty: 1, heli: 1, drone: 1 } }); await p.clock.runFor(600); return state(); },
  async place(id, x, y) { return E(([id, x, y]) => { const T = window.__tac.get(), s = T.sq.find(q => q.id == id), z = T.dz.A; if (x < z.x || x > z.x + z.w || y < z.y || y > z.y + z.h) return 'outside deploy zone'; const dx = x - s.x, dy = y - s.y; s.x = s.hx = s.lx = +x; s.y = s.hy = s.ly = +y; for (const m of s.men) { m.x += dx; m.y += dy; } if (s.veh) { s.veh.x += dx; s.veh.y += dy; } return 'ok'; }, [id, x, y]); },
  async begin() { await p.click('#tstart'); await p.clock.runFor(300); return state(); },
  async order(ids, t, a, b2) { return E(([ids, t, a, b2]) => { const T = window.__tac.get(); window.__tac.order(ids.split(',').map(Number), t === 'attack' ? { t, tgt: +a } : { t, x: +a, y: +b2 }); return T.msgs.slice(-2).map(m => m.t).join(' | ') || 'ok'; }, [ids, t, a, b2]); },
  async arty(kind, x, y) { return E(([k, x, y]) => window.__tac.sup(k, +x, +y) ? 'called' : 'refused: ' + (window.__tac.get().msgs.slice(-1)[0]?.t || ''), [kind, x, y]); },
  async run(s = 10) { await p.clock.runFor(Math.min(120, +s) * 1000); return state(); },
  state, async tap(x, y) { await p.touchscreen.tap(+x, +y); await p.clock.runFor(200); return 'tapped'; },
  async shot(n = 'shot') { await p.screenshot({ path: SH + n + '.png' }); return SH + n + '.png'; },
  async errors() { return errs.join('\n') || 'none'; }
};
http.createServer(async (q, r) => { const c = new URL(q.url, 'http://x').searchParams.get('c') || 'state', [k, ...a] = c.trim().split(/\s+/);
  try { r.end(String(H[k] ? await H[k](...a) : 'commands: start [atk|def] [region] [yourStrength] [enemyStrength] | place id x y | begin | order ids move|fast|sneak|attack|hold|retreat x y (attack: enemyId) | arty arty|smoke|rkt|air x y | run seconds | state | tap screenX screenY | shot name | errors') + '\n'); }
  catch (e) { r.end('error: ' + e.message + '\n'); } }).listen(PORT, () => console.log('ready ' + PORT));

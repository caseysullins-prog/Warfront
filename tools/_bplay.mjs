import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)(process.env.NODE_PATH + '/playwright');
const D = '/tmp/claude-0/s/752126119002/scratchpad/bt/';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.clock.install(); await p.goto(pathToFileURL('/home/user/warfront/index.html').href); await p.clock.runFor(500);
await p.click('#tgo'); await p.clock.runFor(300);
const mode = process.argv[2] || 'atk';
await p.evaluate(m => window.__tac.start({ mode: m, reg: 'ger', A: 40, D: 34, comp: { inf: 24, tank: 3, arty: 1, heli: 1, drone: 0 } }), mode);
await p.clock.runFor(600); await p.click('#tstart'); await p.clock.runFor(300);
const E = (f, a) => p.evaluate(f, a);
// player-like orders every 10 s: each squad moves toward the nearest objective not ours, attacks a seen enemy within 300px
const log = [];
for (let t = 0; t < 30; t++) {
  const r = await E(() => {
    const T = window.__tac.get(), out = [], A = T.sq.filter(s => s.side === 'A' && s.state !== 'dead');
    for (const s of A) {
      const prev = s._pp || [s.x, s.y], dist = Math.hypot(s.x - prev[0], s.y - prev[1]); s._pp = [s.x, s.y];
      out.push(`${s.kind}#${s.id}:${s.state}/${s.ord.t}/mv${Math.round(dist)}/sup${Math.round(s.sup)}${s.seen ? '' : ''}`);
    }
    return { time: Math.round(T.time), out: out.join(' '), obj: T.obj.map(o => o.id + ':' + (o.own || '-') + ':' + o.cap.toFixed(1)).join(' '), k: T.kills, end: T.end, won: T.won, msgs: T.msgs.map(m => m.t).join(' | ') };
  });
  log.push(r); if (r.end) break;
  // issue orders through the real tap path: select a squad card, then tap ground/enemy on screen
  await E(() => {
    const T = window.__tac.get(), A = T.sq.filter(s => s.side === 'A' && s.state === 'ok' && !s._K?.fly);
    window.__ord = A.map(s => {
      const foes = T.sq.filter(e => e.side === 'E' && e.state !== 'dead' && e.seen).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y));
      const f = foes[0], o = T.obj.filter(o => o.own !== 'A').sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
      return f && Math.hypot(f.x - s.x, f.y - s.y) < 320 ? { id: s.id, t: 'attack', x: f.x, y: f.y } : o ? { id: s.id, t: 'move', x: o.x, y: o.y } : null;
    }).filter(Boolean);
  });
  const ords = process.env.HOLD ? [] : await E(() => window.__ord);
  await E(os => { const T = window.__tac.get(); for (const o of os) window.__tac.order([o.id], o.t === 'attack' ? { t: 'attack', tgt: T.sq.find(e => e.side === 'E' && Math.hypot(e.x - o.x, e.y - o.y) < 2).id } : { t: 'move', x: o.x, y: o.y }); }, ords);
  if (t % 6 === 2) await p.screenshot({ path: D + `b${t}.png` });
  await p.clock.runFor(10000);
}
console.log(log.map(r => `t${r.time} ${r.obj} kills A${r.k.A}/E${r.k.E} ${r.end ? 'END won=' + r.won : ''}\n  ${r.out}\n  msgs: ${r.msgs}`).join('\n'));
console.log(errs); await b.close();

// Playtest driver: plays World Conquest with the real game rules, one command at a time.
// node tools/_play.mjs <save.json> <command> [args...]   (several commands: separate with " ; ")
// Commands:
//   new <faction 0-6>        start a fresh World Conquest as that faction
//   state                    what a player sees: funds, rank, research, your regions, the front, rivals, orders, log
//   buy <unit> <n>           recruit (inf tank arty heli drone) into reserves at HQ
//   build <building>         build/upgrade a base building (hq barracks motor aa arty air drone)
//   deploy <region> <unit> <n> | deployall <region>    send reserves to one of your regions
//   attack <enemyRegion> [useGarrison=1] [unit=n ...]  auto-resolve assault with reserves (e.g. attack mos 1 tank=5 inf=20)
//   secure <neutralRegion> | fort <region> | export <region> (build/upgrade, 3 levels) | research <techId|doc> (queues if lab busy) | supply
//   ability <air|para|missile|b2> <enemyRegion>
//   wait <seconds>           let game time pass (max 600 per command)
//   tech                     show the research tree with what is available
//   shot <tab> [region]      screenshot of the real phone UI (tab: region army base orders log) -> prints png path
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
globalThis.localStorage = { getItem: () => null, setItem() {} };
const BUNDLE = '/tmp/claude-0/s/752126119002/scratchpad/pt/core.mjs';
const newest = Math.max(...['state.js', 'sim.js', 'bus.js'].map(f => statSync('/home/user/warfront/src/core/' + f).mtimeMs));
if (!existsSync(BUNDLE) || statSync(BUNDLE).mtimeMs < newest) {
  const r = await esbuild.build({ stdin: { contents: "export * from './src/core/state.js'; export * from './src/core/sim.js'; export * from './src/core/bus.js';", resolveDir: '/home/user/warfront' }, bundle: true, format: 'esm', write: false, loader: { '.json': 'json' } });
  writeFileSync(BUNDLE, r.outputFiles[0].text);
}
const W = await import(pathToFileURL(BUNDLE).href);
const { G, A, U, UK, BL, NB, TECH, DOC, EXT, EXP, EXN, AB, RANKS, tick, setMode, setHQ, setFac, fresh, rank, inc, incOf, cpow, upw, uc, nm, front, chance, abilityWhy, techWhy, tcost, aiOf, aRank, exCost, exRate, ZERO, cnt, TOTAL, hops } = W;
const [file, ...rest] = process.argv.slice(2);
const cmds = rest.join(' ').split(';').map(s => s.trim().split(/\s+/)).filter(c => c[0]);
setMode('world');
const out = [];
const events = []; W.on('log', e => events.push(e.m)); W.on('toast', m => events.push('! ' + m));
if (cmds[0] && cmds[0][0] !== 'new') {
  if (!existsSync(file)) { console.log('No save. Use: new <faction 0-6>'); process.exit(); }
  const s = JSON.parse(readFileSync(file, 'utf8')); G.S = s.S; G.B = s.B; G.moves = s.M; G.over = s.over; G.force = ZERO();
  setHQ(G.S.hq); setFac(G.S.fac);
}
const own = o => Object.keys(G.S.r).filter(k => G.S.r[k].o === o);
const R = x => Math.round(x);
function state() {
  const S = G.S, rk = rank();
  out.push(`TIME ${Math.floor(S.t / 60)}m${R(S.t % 60)}s | ${W.MODE.me.n} | ${RANKS[rk]} (${AB[rk]}) XP ${R(S.xp)}/${W.RXP[rk + 1] || '-'} | FUNDS $${R(S.f)} +$${inc()}/s | regions ${cnt('A')}/${TOTAL}${G.over ? ' | GAME OVER: ALL LAND LOST' : ''}${S.won ? ' | YOU WON' : ''}`);
  out.push(`HQ ${nm(G.S.hq)} | reserves: ${UK.filter(u => S.res[u] >= 1).map(u => `${u} ${Math.floor(S.res[u])}`).join(', ') || 'none'} | base: ${Object.keys(BL).map(b => `${b}${S.b[b]}`).join(' ')}`);
  out.push(`units: ${UK.map(u => `${u}(${U[u].n}) $${uc(u)} str ${upw(u) ? upw(u).toFixed(1) : 'LOCKED:' + BL[U[u].b].n + ' ' + AB[BL[U[u].b].r]}`).join(' | ')}`);
  out.push(`underdog bonus ${Math.round(W.under('A') * 100)}% | research: ${S.rs ? W.techName(S.rs.id) + ' ' + Math.ceil(S.rs.t) + 's left' : 'idle'}${S.rq && S.rq.length ? ' queue: ' + S.rq.join(',') : ''} | done: ${Object.keys(S.tk).map(W.techName).join(', ') || 'none'}`);
  out.push('YOUR REGIONS (key name str export fort):');
  for (const k of own('A')) { const r = S.r[k]; out.push(`  ${k} ${nm(k)} ${R(r.p)} ${EXN[EXP[k]]}${r.ex ? '[lvl ' + r.ex + ']' : ''}${(r.ex || 0) < 3 ? `(${r.ex ? 'upgrade' : 'build'} $${exCost(k)} +$${R(exRate(k))}/s)` : ''}${r.sh > S.t ? ' protected ' + Math.ceil(r.sh - S.t) + 's' : ''}${r.fort ? ' fort' + r.fort : ''}${G.B.some(b => b.to === k) ? ' UNDER ATTACK' : ''}`); }
  out.push('BORDER TARGETS (key name owner str your-odds-with-all-reserves):');
  const res = cpow(S.res), seen = new Set();
  for (const k of own('A')) for (const n of NB[k]) { const r = S.r[n]; if (r.o === 'A' || seen.has(n)) continue; seen.add(n);
    out.push(`  ${n} ${nm(n)} ${r.o === 'N' ? 'neutral (secure $' + A.secureCost(n) + ')' : W.facN(n)} ${R(r.p)}${r.o === 'E' ? ' odds ' + R(chance(res, n) * 100) + '%' : ''}${r.ex ? ' has ' + EXT[EXP[n]][0] : ''}`); }
  const inc2 = G.moves.filter(m => m.side === 'E' && m.kind === 'convoy' && S.r[m.to].o === 'A');
  if (inc2.length) out.push('INCOMING: ' + inc2.map(m => `${R(m.pw)} toward ${nm(m.to)} in ${Math.ceil(m.t)}s`).join('; '));
  out.push('RIVALS: ' + W.MODE.fac.map((f, i) => { if (i === S.fac) return null; const a = aiOf(i), n = Object.values(S.r).filter(r => r.o === 'E' && (r.fc | 0) === i).length; return n ? `${f.n} ${n} regions ${AB[aRank(a)]} ${Object.keys(a.tk).length} techs +$${R(incOf('E', i))}/s` : `${f.n} ELIMINATED`; }).filter(Boolean).join(' | '));
  out.push('ORDERS: ' + S.ord.map(o => `${o.txt} (${Math.min(o.got, o.n)}/${o.n}, $${o.$})`).join(' | ') + ` | supply drop ${S.sup > 0 ? 'in ' + Math.ceil(S.sup) + 's' : 'READY'}`);
}
async function shot(tab, k) {
  const { createRequire } = await import('node:module'); const req = createRequire(import.meta.url);
  const { chromium } = req(process.env.NODE_PATH + '/playwright');
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const data = JSON.stringify({ ...G.S, bt: G.B, mv: G.moves });
  await p.addInitScript(d => { if (sessionStorage.x) return; sessionStorage.x = 1; localStorage.setItem('warfront-mode', 'world'); localStorage.setItem('warfront3-world', d); }, data);
  await p.goto('file:///home/user/warfront/index.html'); await p.waitForTimeout(500);
  if (await p.$('#tgo')) await p.click('#tgo', { timeout: 2000 }).catch(() => {});
  await p.evaluate(([t, k]) => { window.__warfront.paused = true; if (k) window.__warfront.sel = k; document.querySelector(`.tab[data-t=${t}]`)?.click(); }, [tab, k]); await p.waitForTimeout(600);
  const f = `/tmp/claude-0/s/752126119002/scratchpad/pt/${file.split('/').pop()}-${tab}-${Date.now() % 1e5}.png`; await p.screenshot({ path: f }); await b.close(); out.push('screenshot: ' + f);
}
// The reason the real UI shows on a greyed-out button.
function why(c, a) {
  const S = G.S, r = S.r[a[0]], k = a[0];
  if (c === 'buy') return !U[k] ? 'unknown unit' : !upw(k) ? `locked: build the ${BL[U[k].b].n} (rank ${AB[BL[U[k].b].r]})` : `costs $${uc(k) * (+a[1] || 1)}, you have $${Math.floor(S.f)}`;
  if (c === 'build') { if (!BL[k]) return 'unknown building'; const l = S.b[k], req = BL[k].r + Math.max(0, l - 1); return l >= 6 ? 'max level' : rank() < req ? 'needs rank ' + AB[req] : `costs $${A.buildCost(k)}, you have $${Math.floor(S.f)}`; }
  if (c === 'supply') return 'supply drop not ready';
  if (c === 'research' || c === 'ability') return 'see why above';
  if (!r) return 'unknown region key';
  if (c === 'export') return r.o !== 'A' ? 'not your region' : (r.ex || 0) >= 3 ? 'already level 3' : `costs $${exCost(k)}, you have $${Math.floor(S.f)}`;
  if (c === 'fort') return r.o !== 'A' ? 'not your region' : (r.fort || 0) >= 3 ? 'fully fortified' : `costs $${W.FORT[r.fort || 0]}`;
  if (c === 'secure') return r.o !== 'N' ? 'not neutral' : !front(k) ? 'not next to your land' : G.B.some(b => b.to === k) ? 'a battle is on there' : `costs $${A.secureCost(k)}, you have $${Math.floor(S.f)}`;
  if (c === 'attack') return r.o !== 'E' ? 'not an enemy region (neutral: use secure)' : !front(k) ? 'not on your front line' : 'no troops picked (reserves empty?)';
  if (c === 'deploy' || c === 'deployall') return r.o !== 'A' ? 'not your region' : 'no such troops in reserve';
  return 'see why above';
}
for (const [c, ...a] of cmds) {
  let ok = true;
  try {
    if (c === 'new') { G.S = fresh(); G.B = []; G.moves = []; G.over = false; W.fillOrders(); ok = A.playAs(+a[0]); }
    else if (c === 'state') state();
    else if (c === 'buy') ok = A.buy(a[0], +a[1] || 1);
    else if (c === 'build') ok = A.build(a[0]);
    else if (c === 'deploy') ok = A.deploy(a[0], a[1], +a[2] || 1);
    else if (c === 'deployall') ok = A.deployAll(a[0]);
    else if (c === 'secure') ok = A.secure(a[0]);
    else if (c === 'fort') ok = A.fortify(a[0]);
    else if (c === 'export') ok = A.export(a[0]);
    else if (c === 'research') { ok = A.research(a[0]); if (ok && G.S.rq && G.S.rq.includes(a[0])) out.push('  queued (lab busy)'); if (!ok) out.push('  why: ' + (G.S.tk[a[0]] ? 'already researched' : G.S.rs ? 'queue full or already queued' : techWhy(a[0], G.S.tk, rank()) || 'need $' + tcost(a[0]))); }
    else if (c === 'supply') ok = A.supply();
    else if (c === 'ability') { const w = abilityWhy(a[0], a[1]); ok = !w && A.ability(a[0], a[1]); if (w) out.push('  why: ' + w); }
    else if (c === 'attack') {
      G.force = ZERO(); const us = a.slice(1).filter(x => x.includes('='));
      if (us.length) for (const x of us) { const [u, n] = x.split('='); G.force[u] = Math.min(+n, Math.floor(G.S.res[u])); } else for (const u of UK) G.force[u] = Math.floor(G.S.res[u]);
      const src = a[1] === '1' ? A.src(a[0]) : null; out.push(`  odds before launch ${R(chance(cpow(G.force) + (src ? G.S.r[src].p * 0.7 : 0), a[0]) * 100)}%`);
      ok = A.assault(a[0], true, src);
    }
    else if (c === 'wait') { const n = Math.min(600, +a[0] || 30); for (let i = 0; i < n * 4 && !G.over; i++) tick(0.25); out.push(`  waited ${n}s`); }
    else if (c === 'tech') { const rk = rank(); for (const b in TECH) out.push(`  ${TECH[b][0]}: ` + TECH[b][1].map(([n, d], t) => `${b}${t} ${n} (${d}) $${tcost(b + t)} ${G.S.tk[b + t] ? 'DONE' : techWhy(b + t, G.S.tk, rk) || 'AVAILABLE'}`).join(' | ')); out.push(`  doc ${DOC[G.S.fac][0]} (${DOC[G.S.fac][1]}) $${tcost('doc')} ${G.S.tk.doc ? 'DONE' : techWhy('doc', G.S.tk, rk) || 'AVAILABLE'}`); }
    else if (c === 'shot') await shot(a[0] || 'region', a[1]);
    else { out.push('unknown command ' + c); ok = true; }
  } catch (e) { out.push('ERROR ' + c + ': ' + e.message + (process.env.DBG ? e.stack : '')); }
  if (!ok) out.push(`  ${c} ${a.join(' ')}: refused: ${why(c, a)}`);
}
if (events.length) out.push('EVENTS: ' + [...new Set(events)].slice(-14).join(' / '));
writeFileSync(file, JSON.stringify({ S: G.S, B: G.B, M: G.moves, over: G.over }));
console.log(out.join('\n'));

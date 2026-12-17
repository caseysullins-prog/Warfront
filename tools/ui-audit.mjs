// Functional audit of the strategic layer through the real phone UI. Prints a PASS/FAIL table.
// node tools/ui-audit.mjs [outDir]   (NODE_PATH=$(npm root -g) for playwright)
// Builds src/ into outDir/audit.html (same bundle as tools/build.mjs plus window.__t = core/map modules for setup),
// then plays Operation Liberty, Operation Iron Tide and World Conquest (several factions) by tapping the real buttons.
// Setup shortcuts (funds, XP, ownership) go through window.__t; every checked action is a real click.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, existsSync, symlinkSync } from 'node:fs';
import * as esbuild from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = '/home/user/warfront', OUT = process.argv[2] || '/tmp/ui-audit';
mkdirSync(OUT, { recursive: true });
if (!existsSync(OUT + '/art')) symlinkSync(ROOT + '/art', OUT + '/art');
const r0 = await esbuild.build({ stdin: { contents: `import './src/main.js'; import * as S from './src/core/state.js'; import * as M from './src/core/sim.js'; import * as V from './src/map/mapview.js'; import * as B from './src/core/bus.js'; window.__t = { S, M, V, B };`, resolveDir: ROOT },
  bundle: true, format: 'iife', write: false, target: 'es2020', loader: { '.json': 'json' } });
writeFileSync(OUT + '/audit.html', readFileSync(ROOT + '/src/index.html', 'utf8').replace('<script>/*APP*/</script>', () => '<script>' + r0.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script>'));

// page-side helpers for picking test regions (setup only)
const HELP = () => { window.H = {
  get G() { return window.__warfront; }, get S() { return window.__t.S; }, get M() { return window.__t.M; },
  own: o => Object.keys(H.G.S.r).filter(k => H.G.S.r[k].o === o),
  frontE: () => H.own('E').filter(k => H.S.front(k) && !H.S.busy(k)).sort((a, b) => H.G.S.r[a].p - H.G.S.r[b].p),
  frontN: () => H.own('N').filter(k => H.S.front(k) && !H.S.busy(k)),
  farN: () => H.own('N').filter(k => !H.S.front(k)),
  hop2E: () => H.own('E').filter(k => H.S.hops(k) === 2),
  deepE: () => H.own('E').filter(k => H.S.hops(k) > 2),
  ally: () => H.own('A').filter(k => k !== H.S.HQ && !H.S.busy(k)),
  rich: () => { const G = H.G; G.S.f = 1e7; G.S.xp = H.S.RXP[9]; for (const b in G.S.b) G.S.b[b] = Math.max(1, G.S.b[b]); },
  // an enemy battle against your region k (as the AI would start it)
  attack: (k, atk) => { const G = H.G, r = G.S.r[k], from = H.S.NB[k].find(n => G.S.r[n].o === 'E') || H.own('E')[0], fc = G.S.r[from].fc;
    const b = { side: 'E', from, to: k, atk, a0: atk, def: r.p, d0: r.p, prog: 0.5, t: 15, dur: 15, fc }; G.B.push(b); return from; },
}; };
const res = [], errs = [], T00 = Date.now();
let sec = '';
const chk = (name, ok, detail = '') => { res.push({ sec, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 160) }); if (process.env.V) console.error(Math.round((Date.now() - T00) / 1000) + 's ' + (ok ? 'pass ' : 'FAIL ') + sec + ': ' + name + (ok ? '' : ' -> ' + String(detail).slice(0, 200))); return !!ok; };
const b = await chromium.launch();
let p, ctx;
async function open(vw = 390, vh = 844, keep = false) {
  if (p) await p.close();
  if (!keep && ctx) { await ctx.close(); ctx = null; }
  ctx = ctx || await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, hasTouch: true });
  p = await ctx.newPage(); await p.setViewportSize({ width: vw, height: vh }); p.setDefaultTimeout(3000);
  p.on('console', m => { if (m.type() === 'error') errs.push(sec + ': ' + m.text()); });
  p.on('pageerror', e => errs.push(sec + ': ' + String(e)));
  await p.clock.install();
  if (!keep) await p.addInitScript(() => { if (!sessionStorage.c) { sessionStorage.c = 1; localStorage.clear(); } });
  await p.addInitScript(HELP);
  await p.goto('file://' + OUT + '/audit.html');
  await p.clock.runFor(300);
}
const run = ms => p.clock.runFor(ms);
const ev = (f, a) => p.evaluate(f, a);
const G = () => ev(() => { const G = window.__warfront; return { f: G.S.f, xp: G.S.xp, res: { ...G.S.res }, sel: G.sel, t: G.S.t }; });
// real tap on a button; returns '' or why it could not be tapped
async function tap(sel, o = {}) {
  const l = p.locator(sel).first();
  if (!(await l.count())) return 'missing ' + sel;
  if (await l.isDisabled().catch(() => false)) return 'disabled ' + sel + ' (' + (await l.innerText().catch(() => '')).replace(/\s+/g, ' ') + ')';
  try { await l.click({ timeout: 1500, ...o }); } catch (e) { return 'not tappable ' + sel + ': ' + e.message.split('\n').find(x => /intercepts|outside|not visible|detached/.test(x) || 0) || e.message.split('\n')[0]; }
  await run(300); return '';
}
const txt = sel => p.locator(sel).first().evaluate(e => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
const has = async sel => (await p.locator(sel).count()) > 0;
// setup helpers (not the thing under test)
const hold = (on = true) => ev(o => { window.__warfront.hold = o; }, on);
const setS = (f) => ev(f);
async function tab(t) {
  const st = await ev(t => ({ a: document.querySelector(`.tab[data-t=${t}]`).getAttribute('aria-selected') === 'true', o: document.querySelector('#sheet').classList.contains('open') }), t);
  if (!(st.a && st.o)) { const w = await tap(`.tab[data-t=${t}]`); if (w) chk('tab ' + t + ' opens', false, w); }
  await run(200);
}
async function pick(k) { if (await p.locator('#capcard').count()) await p.locator('#capcard [data-c=stab]').click({ timeout: 1000 }).catch(() => {}); await ev(k => { const { V, B } = window.__t, G = window.__warfront; V.centerOn(k); G.sel = k; B.emit('select', k); }, k); await run(500); await tab('region'); }
// real tap on the map at region k's label point; returns the selected key
async function mapTap(k) {
  const pt = await ev(k => { const { S, V } = window.__t, cv = document.querySelector('#map'), r = cv.getBoundingClientRect(); if (!V.inBand(k)) V.centerOn(k);
    for (let i = 0; i < 6; i++) { const [x, y] = V.toScreen(S.RG[k][1], S.RG[k][2]); if (document.elementFromPoint(r.left + x, r.top + y) === cv) return [r.left + x, r.top + y]; V.cam.x += 60 / V.cam.z; } // step clear of overlays (alerts, map buttons)
    return [0, 0]; }, k);
  await p.mouse.click(pt[0], pt[1]); await run(500);
  return (await G()).sel;
}
// visible text sanity
async function textOK(where) {
  const bad = await ev(() => { const t = document.body.innerText; const m = t.match(/.{0,30}(NaN|undefined|\[object|Infinity|null\b).{0,30}/); return m && m[0]; });
  chk('no NaN/undefined in visible text: ' + where, !bad, bad);
}
// layout: nothing wider than the viewport, no clipped button text, HUD items not overlapping
async function layout(where) {
  const r = await ev(() => {
    const W = innerWidth, out = [], vis = e => { const s = getComputedStyle(e); return e.offsetParent !== null && s.visibility !== 'hidden' && s.opacity !== '0'; };
    for (const e of document.querySelectorAll('.hud *, .sheet .pane:not([hidden]) *, .mdl *, #capcard *, #hint *, #alerts *, #menu:not([hidden]) *, #end:not([hidden]) *')) {
      if (!vis(e)) continue; const b = e.getBoundingClientRect(); if (!b.width) continue;
      if (b.right > W + 1 || b.left < -1) out.push('off-screen ' + (e.id || e.className || e.tagName) + ' ' + Math.round(b.left) + '..' + Math.round(b.right));
      if (e.matches('.btn') && (e.scrollWidth > e.clientWidth + 2) && getComputedStyle(e).overflow !== 'visible') out.push('clipped text: ' + e.innerText.replace(/\s+/g, ' ').slice(0, 40));
      if (e.matches('.btn:not(:disabled)') && (b.height < 40 || b.width < 40)) out.push('small tap target ' + Math.round(b.width) + 'x' + Math.round(b.height) + ': ' + e.innerText.replace(/\s+/g, ' ').slice(0, 30));
    }
    const hud = [...document.querySelectorAll('.hud > *')].filter(vis).map(e => [e, e.getBoundingClientRect()]);
    for (let i = 0; i < hud.length; i++) for (let j = i + 1; j < hud.length; j++) { const [a, A] = hud[i], [c, C] = hud[j]; if (A.width && C.width && A.left < C.right - 1 && C.left < A.right - 1 && A.top < C.bottom - 1 && C.top < A.bottom - 1) out.push('HUD overlap ' + (a.id || a.className) + ' / ' + (c.id || c.className)); }
    for (const e of document.querySelectorAll('.hud b, .hud small, .hud .ab')) if (vis(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis') out.push('HUD text clipped: ' + e.textContent);
    return [...new Set(out)];
  });
  chk('layout ok: ' + where, !r.length, r.slice(0, 4).join(' | '));
}

const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const vis = async s => (await p.locator(s).count()) > 0 && await p.locator(s).first().isVisible();
async function section(name, fn) { if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name) && !/start$/.test(name)) return; sec = name; try { await fn(); } catch (e) { chk('section ran without exceptions', false, e.message.split('\n')[0]); } }
const S = (f, a) => ev(f, a);
// fast-forward the war n seconds with the game's own tick (long waits only; UI and battles use the real clock)
const ff = async n => { await S(n => { const G = H.G, h = G.hold; G.hold = false; for (let i = 0; i < n * 4 && !G.over; i++) H.M.tick(0.25); G.hold = h; }, n); await run(300); };
const logHas = re => ev(s => H.G.S.log.slice(0, 12).some(l => new RegExp(s).test(l.m)), re);

// ---------- title / main menu ----------
async function title() {
  chk('title shown with 3 campaigns', await vis('#title') && (await p.locator('#title .mm-c').count()) === 3);
  let w = await tap('#title [data-m=pact]');
  chk('tap Iron Tide card switches mode', !w && await S(() => H.S.MODE.id) === 'pact' && /IRON PACT COMMAND/.test(await txt('#title .mm-logo')), w);
  w = await tap('#title [data-a=how]');
  chk('How to play (Iron Tide): goal is the US East Coast', !w && /US East Coast/.test(await txt('#title .mm-how')), w || await txt('#title .mm-how'));
  await tap('#title [data-m=world]');
  chk('How to play (World Conquest): goal fits the mode', !/Moscow|East Coast/.test(await txt('#title .mm-how')), await txt('#title .mm-how'));
  await tap('#title [data-m=liberty]');
  chk('How to play (Liberty): goal is Moscow', /Moscow/.test(await txt('#title .mm-how')), await txt('#title .mm-how'));
  chk('button says Start with no save', /Start/.test(await txt('#tgo')), await txt('#tgo'));
  w = await tap('#tgo');
  chk('Start closes the title and runs the war', !w && !(await vis('#title')) && !(await S(() => H.G.paused)), w);
  const t0 = await S(() => H.G.S.t); await run(2000);
  chk('war clock runs after Start', (await S(() => H.G.S.t)) > t0 + 1);
}
async function startMode(mode, fac) {
  await open();
  if (mode !== 'liberty') await tap(`#title [data-m=${mode}]`);
  await tap('#title [data-a=new]'); const w = await tap('#title [data-a=new]');
  chk('New campaign (title, tap twice) starts fresh', !w && !(await vis('#title')) && await S(m => H.S.MODE.id === m && H.G.S.t < 2, mode), w);
  if (mode !== 'world') return;
  chk('World: the clock waits while you pick a faction', await S(() => H.G.S.pick === 1));
  await S(() => H.S.save()); await open(390, 844, true);
  chk('World: reload while picking a faction is not a game over', !(await vis('#end')) && !(await S(() => H.G.over)), await txt('#end'));
  await tap('#tgo');
  const core = await S(f => H.S.MODE.fac[f].core, fac), got = await mapTap(core), t = await txt('#panel');
  chk('World: tapping faction land offers Play as', got === core && /Play as/.test(t), got + ' ' + t.slice(0, 60));
  const w2 = await tap('#panel [data-a=fac]');
  const st = await S(() => ({ fac: H.G.S.fac, pick: H.G.S.pick, hq: H.S.HQ, own: H.G.S.r[H.S.HQ].o }));
  chk('World: Play as takes command (HQ = faction core)', !w2 && st.fac === fac && !st.pick && st.hq === core && st.own === 'A', w2 || JSON.stringify(st));
}
async function hudChk() {
  const h = await S(() => { const q = s => document.querySelector(s).textContent; return { rn: q('#rn'), ab: q('#ab'), fd: q('#fd'), ic: q('#ic'), rc: q('#rc'), want: [H.S.RANKS[H.S.rank()], H.S.AB[H.S.rank()], H.S.MODE.ranks[H.S.rank()]], inc: H.S.inc(), n: H.S.cnt('A'), T: H.S.TOTAL }; });
  chk('HUD: rank, funds, income, regions', h.rn === h.want[0] && h.rn === h.want[2] && h.ab === h.want[1] && /^\$[\d,.]+[kM]?$/.test(h.fd) && h.ic === '+$' + h.inc + '/s' && h.rc === h.n + ' / ' + h.T, JSON.stringify(h));
}
// ---------- next-step hints (fresh Liberty game) ----------
async function hints() {
  let t = await txt('#hint');
  chk('Hint 1: recruit', await vis('#hint') && /Recruit/.test(t), t);
  let w = await tap('#hint .hgo');
  chk('Hint 1 tap opens the Army tab', !w && await S(() => document.querySelector('.tab[data-t=army]').getAttribute('aria-selected') === 'true' && document.querySelector('#sheet').classList.contains('open')), w);
  await tap('#units [data-u=inf][data-n="1"]'); await run(300);
  t = await txt('#hint'); const nf = await S(() => H.frontN()[0]);
  chk('Hint 2: secure a neutral next to you', /Secure/.test(t), t);
  w = await tap('#hint .hgo'); await run(700);
  chk('Hint 2 tap selects that country', !w && await S(() => H.G.sel) === nf, w + ' sel=' + await S(() => H.G.sel));
  await S(() => { H.G.S.f += 5000; }); await run(300); await tap('#panel [data-a=sec]');
  t = await txt('#hint');
  chk('Hint 3: attack', /Attack/.test(t), t);
  w = await tap('#hint .hgo'); await run(700); const e = await S(() => H.G.sel);
  chk('Hint 3 tap selects an enemy region', !w && await S(e => H.G.S.r[e] && H.G.S.r[e].o === 'E', e), w + ' sel=' + e);
  await tap('#panel [data-a=all][data-u=inf]'); await tap('#panel [data-a=auto]');
  t = await txt('#hint');
  chk('Hint 4: orders', /Orders/.test(t), t);
  w = await tap('#hint .hgo');
  chk('Hint 4 tap opens Orders, hints end', !w && await S(() => document.querySelector('.tab[data-t=orders]').getAttribute('aria-selected') === 'true') && !(await vis('#hint')), w);
}
// ---------- Army ----------
async function army() {
  await hold(true); await tab('army');
  await S(() => { H.G.S.f = 1e6; }); await run(300);
  const info = await S(() => H.S.UK.map(u => ({ u, ok: !!H.S.upw(u), c: H.S.uc(u), want: H.S.MODE.units[u] })));
  const names = await p.locator('#units .ucard h4').allTextContents();
  chk('Army: unit names are this side\'s', names.join('|') === info.map(x => x.want).join('|'), names.join('|'));
  const bad = [];
  for (const x of info.filter(x => x.ok)) {
    let a = await G(), w = await tap(`#units [data-u=${x.u}][data-n="1"]`), b = await G();
    if (w || !near(a.f - b.f, x.c) || b.res[x.u] - a.res[x.u] !== 1) bad.push(`${x.u} x1: ${w || 'paid ' + (a.f - b.f) + ' want ' + x.c}`);
    a = b; w = await tap(`#units [data-u=${x.u}][data-n="5"]`); b = await G();
    if (w || !near(a.f - b.f, 5 * x.c) || b.res[x.u] - a.res[x.u] !== 5) bad.push(`${x.u} x5: ${w || 'paid ' + (a.f - b.f)}`);
  }
  chk('Recruit x1 / x5: right cost, troops to reserves', !bad.length && info.some(x => x.ok), bad.join('; '));
  const lk = info.filter(x => !x.ok);
  if (lk.length) { const t = await txt(`#units .ucard.lock`); chk('Locked unit says which building and rank', /first \(/.test(t), t); }
  await S(() => { H.G.S.f = 10; }); await run(300);
  chk('Recruit disabled without funds', await p.locator('#units [data-u=inf][data-n="1"]').isDisabled());
  await sleep(500);
  const im = await S(() => [...document.querySelectorAll('#units .ucard .thumb')].map(t => { const i = t.querySelector('img'); return i ? (i.complete && i.naturalWidth > 0 ? i.getAttribute('src') : 'broken ' + i.getAttribute('src')) : 'svg'; }));
  const id = await S(() => { const m = H.S.MODE, f = m.me; return f ? (f.a || (f.kit === 'pact' ? 'ip' : 'us')) : m.kit === 'pact' ? 'ip' : 'us'; });
  chk(`Unit portraits load (art/${id}/*.webp)`, im.length === 5 && im.every((s, i) => s === `art/${id}/${['inf', 'tank', 'arty', 'heli', 'drone'][i]}.webp`), im.join(', '));
}
// ---------- Base + research ----------
async function locks() { // fresh rank 0
  await tab('base');
  const t = await txt('#blds [data-b=motor]');
  chk('Locked building (Motor pool at start) says why', /Needs/.test(t) && await p.locator('#blds [data-b=motor]').isDisabled(), t);
  const r = await txt('#tech [data-tk=a1]');
  chk('Locked research tile says why', /Needs/.test(r), r);
  const e = await S(() => H.frontE()[0]); await pick(e);
  const a = await txt('#panel [data-a=ab][data-t=air]');
  chk('Locked ability (Airstrike at start) says why', /Needs/.test(a) && await p.locator('#panel [data-a=ab][data-t=air]').isDisabled(), a);
}
async function base() {
  await hold(true); await S(() => H.rich()); await tab('base'); await run(300);
  const bad = [], ks = await S(() => Object.keys(H.S.BL));
  for (const k of ks) {
    for (let i = 0; i < 6; i++) {
      const s0 = await S(k => ({ l: H.G.S.b[k], c: H.M.A.buildCost(k), inc: H.S.inc(), inf: H.S.upw('inf') }), k); if (s0.l >= 6) break;
      const a = await G(), w = await tap(`#blds [data-b=${k}]`), b = await G(), s1 = await S(k => ({ l: H.G.S.b[k], inc: H.S.inc(), inf: H.S.upw('inf') }), k);
      if (w || !near(a.f - b.f, s0.c) || s1.l !== s0.l + 1) { bad.push(`${k} L${s0.l}: ${w || 'paid ' + (a.f - b.f) + '/' + s0.c + ' lvl ' + s1.l}`); break; }
      if (k === 'hq' && s1.inc - s0.inc !== 12) bad.push(`hq L${s1.l}: income +${s1.inc - s0.inc}, says +12`);
      if (k === 'barracks' && !near(s1.inf / s0.inf, (1 + 0.25 * (s1.l - 1)) / (1 + 0.25 * Math.max(0, s0.l - 1)), 0.001)) bad.push('barracks strength');
    }
  }
  chk('Every building builds and upgrades to level 6 at the right cost', !bad.length, bad.join('; '));
  chk('Level 6 buildings show Max', (await p.locator('#blds .maxed').count()) === ks.length, await p.locator('#blds .maxed').count());
}
async function research() {
  await hold(true); await S(() => H.rich()); await tab('base');
  const c0 = await S(() => H.M.tcost('a0'));
  let w = await tap('#tech [data-tk=a0]');
  chk('Tech tile tap shows its details', !w && /Hardened hulls/.test(await txt('#tech .tdet')), w);
  let a = await G(); w = await tap('#tech [data-rs]'); let b = await G();
  chk('Research: right cost, lab busy', !w && near(a.f - b.f, c0) && await S(() => H.G.S.rs && H.G.S.rs.id === 'a0'), w || `paid ${a.f - b.f}/${c0}`);
  await tap('#tech [data-tk=f0]'); const q = await txt('#tech [data-rs]');
  chk('Busy lab offers Queue', /Queue/.test(q), q);
  a = await G(); w = await tap('#tech [data-rs]'); b = await G();
  chk('Queue: no charge yet, tech queued', !w && a.f === b.f && await S(() => (H.G.S.rq || []).includes('f0')), w);
  const c1 = await S(() => H.M.tcost('f0', { ...H.G.S.tk, a0: 1 }));
  await S(() => { H.G.S.rs.t = 0.5; }); await hold(false); a = await G(); await run(1000); await hold(true); b = await G();
  const st = await S(() => ({ a0: H.G.S.tk.a0, rs: H.G.S.rs && H.G.S.rs.id, rq: H.G.S.rq }));
  chk('Research completes; queued tech starts and is charged', st.a0 && st.rs === 'f0' && !st.rq.includes('f0') && a.f - b.f > c1 - 200 * 4, JSON.stringify(st) + ` paid ${Math.round(a.f - b.f)}/${c1}`);
  const d = await S(() => H.S.DOC[H.S.docOf('A')][0]), dt = await txt('#tech [data-tk=doc]');
  chk('Doctrine tile is this side\'s', dt.includes(d), dt + ' want ' + d);
}
// ---------- Region: your land ----------
async function ownRegion() {
  await hold(true); await S(() => { H.rich(); H.G.S.res.inf = 30; H.G.S.res.tank = 10; H.G.S.res.arty = 0; H.G.S.res.heli = 0; H.G.S.res.drone = 0; });
  const k = await S(() => H.ally().filter(k => H.S.travel(H.S.HQ, k) < 5)[0] || H.ally()[0]); await pick(k);
  let a = await G(), w = await tap('#panel [data-a=dep][data-u=inf][data-n="1"]'), b = await G();
  let mv = await S(k => H.G.moves.filter(m => m.side === 'A' && m.kind === 'reinf' && m.to === k).map(m => m.units.inf), k);
  chk('Send +1: leaves reserves, convoy heads out', !w && a.res.inf - b.res.inf === 1 && mv.includes(1), w || JSON.stringify(mv));
  a = b; w = await tap('#panel [data-a=dep][data-u=inf][data-n="5"]'); b = await G();
  chk('Send +5', !w && a.res.inf - b.res.inf === 5, w || a.res.inf - b.res.inf);
  w = await tap('#panel [data-a=depall]'); b = await G();
  chk('Send all empties the reserves', !w && b.res.inf === 0 && b.res.tank === 0, w || JSON.stringify(b.res));
  const p0 = await S(k => H.G.S.r[k].p, k); await ff(7);
  const p1 = await S(k => H.G.S.r[k].p, k), left = await S(k => H.G.moves.filter(m => m.side === 'A' && m.to === k).length, k);
  chk('Convoys arrive and add their strength', p1 > p0 + 20 && !left, `${Math.round(p0)} -> ${Math.round(p1)}, ${left} still moving`);
  const bad = [];
  for (let l = 0; l < 3; l++) { const c = await S(l => H.S.FORT[l], l); a = await G(); w = await tap('#panel [data-a=fort]'); b = await G(); if (w || !near(a.f - b.f, c) || await S(k => H.G.S.r[k].fort, k) !== l + 1) bad.push(`L${l + 1}: ${w || 'paid ' + (a.f - b.f)}`); }
  chk('Fortify 1-3 at the right cost', !bad.length && /Fully fortified/.test(await txt('#panel')), bad.join('; '));
  bad.length = 0;
  for (let l = 0; l < 3; l++) {
    const s0 = await S(k => ({ c: H.S.exCost(k), r: H.S.exRate(k), i: H.S.incOf('A') }), k); a = await G(); w = await tap('#panel [data-a=ex]'); b = await G();
    const s1 = await S(k => ({ l: H.G.S.r[k].ex, i: H.S.incOf('A') }), k);
    if (w || !near(a.f - b.f, s0.c) || s1.l !== l + 1 || !near(s1.i - s0.i, s0.r, 0.6)) bad.push(`L${l + 1}: ${w || `paid ${a.f - b.f}/${s0.c} inc +${(s1.i - s0.i).toFixed(1)} want ${s0.r}`}`);
  }
  chk('Export building 1-3: right cost, income goes up', !bad.length && !(await has('#panel [data-a=ex]')), bad.join('; '));
  await S(() => { H.G.S.res.inf = 3; }); const hq = await S(() => H.S.HQ); await pick(hq);
  a = await S(hq => H.G.S.r[hq].p, hq); w = await tap('#panel [data-a=dep][data-u=inf][data-n="1"]'); b = await S(hq => H.G.S.r[hq].p, hq);
  chk('Send +1 at HQ joins at once', !w && b > a, w || `${a} -> ${b}`);
  await S(() => { H.G.S.f = 0; }); await pick(k); await run(300);
  const k2 = await S(() => H.ally().find(k => !H.G.S.r[k].fort)); if (k2) await pick(k2);
  chk('Fortify / export disabled without funds', await p.locator('#panel [data-a=fort]').isDisabled() && await p.locator('#panel [data-a=ex]').isDisabled());
}
// ---------- Region: neutral ----------
async function neutral() {
  await hold(true);
  const far = await S(() => H.farN()[0]);
  if (far) { await pick(far); const t = await txt('#panel'); chk('Far neutral says what to take first', /Not bordering your territory: (secure|take) /.test(t), t.slice(-120)); }
  const k = await S(() => H.frontN()[0]);
  if (!chk('A neutral borders you', k)) return;
  await S(() => { H.G.S.f = 5; }); await pick(k);
  const t = await txt('#panel [data-a=sec]');
  chk('Secure without funds is disabled and says why', await p.locator('#panel [data-a=sec]').isDisabled() && /Need \$/.test(t), t);
  await S(() => { H.G.S.f = 1e7; H.G.S.ord = [{ type: 'kills', got: 0, n: 99, $: 1, xp: 1, txt: 'k' }, { type: 'led', got: 0, n: 9, $: 1, xp: 1, txt: 'l' }, { type: 'sec', got: 0, n: 1, $: 432, xp: 13, txt: 'Secure a neutral country' }]; }); await run(300);
  const c = await S(k => H.M.A.secureCost(k), k), a = await G(), w = await tap('#panel [data-a=sec]'), b = await G();
  chk('Secure: right cost, it joins you', !w && near(a.f - b.f, c - 432) && await S(k => H.G.S.r[k].o === 'A', k), w || `paid ${a.f - b.f}/${c} (-432 order)`);
  chk('Order "Secure a neutral" pays $ and XP', await logHas('Order complete: Secure') && near(b.xp - a.xp, 15 + 13, 1), `xp +${b.xp - a.xp}`);
}
// ---------- Region: enemy ----------
async function attackAuto() {
  await hold(true); await S(() => { const S = H.G.S; S.f = 1e7; S.res.inf = 40; S.res.tank = 10; });
  const e = await S(() => H.frontE().filter(k => k !== H.S.CAPITAL)[0]); if (!chk('An enemy region borders you', e)) return;
  await pick(e);
  await tap('#panel [data-a=p][data-u=inf]'); const f1 = await S(() => H.G.force.inf);
  await tap('#panel [data-a=m][data-u=inf]'); const f0 = await S(() => H.G.force.inf);
  await tap('#panel [data-a=all][data-u=inf]'); const fa = await S(() => H.G.force.inf);
  chk('Troop picker + / − / All', f1 === 1 && f0 === 0 && fa === 40, [f1, f0, fa].join(','));
  const bop = await txt('#panel .bop');
  chk('Balance of power shows a verdict and odds', /\d+%/.test(bop), bop);
  const src = await S(e => H.M.A.src(e), e); let sp = 0;
  if (src) { sp = await S(s => H.G.S.r[s].p, src); const w = await tap('#panel [data-a=src]'); chk('"Also bring troops" toggles on', !w && await S(() => H.G.useSrc) && /Bringing/.test(await txt('#panel [data-a=src]')), w); }
  const w = await tap('#panel [data-a=auto]'), b = await G(), mv = await S(e => H.G.moves.filter(m => m.side === 'A' && m.kind === 'convoy' && m.to === e).length, e);
  const sp1 = src ? await S(s => H.G.S.r[s].p, src) : 0;
  chk('Auto-resolve: troops leave (reserves + 70% of the neighbour)', !w && b.res.inf === 0 && mv >= 1 && (!src || near(sp1, sp * 0.3, 0.6)), w || `moves ${mv} src ${sp}->${sp1}`);
  let seen = false, end = false;
  for (let i = 0; i < 40 && !end; i++) { await ff(1); const s = await S(e => ({ b: H.G.B.some(b => b.to === e && b.side === 'A'), m: H.G.moves.some(m => m.to === e && m.side === 'A') }), e); seen = seen || s.b; end = seen && !s.b && !s.m; }
  chk('Auto-resolve battle starts on arrival and resolves', seen && end, `seen ${seen} end ${end}`);
  await hold(true);
}
async function commandAtk(force = 'tac') {
  await hold(true); await S(() => { const S = H.G.S; S.f = 1e7; S.res.inf = 60; S.res.tank = 10; });
  const e = await S(() => H.frontE().filter(k => k !== H.S.CAPITAL)[0]); if (!chk('An enemy region to lead an assault on', e)) return;
  await S(e => { H.G.S.ord[0] = { type: 'cap', k: e, got: 0, n: 1, $: 777, xp: 33, txt: 'Capture ' + H.S.nm(e) }; H.G.S.ord[1] = { type: 'led', got: 0, n: 1, $: 555, xp: 22, txt: 'Win 1 battle you lead yourself' }; H.G.S.ord[2] = { type: 'kills', got: 0, n: 3, $: 333, xp: 11, txt: 'Get 3 kills in personal battles' }; }, e);
  await pick(e); await tap('#panel [data-a=all][data-u=inf]');
  const lbl = force === 'tac' ? 'lead' : 'qlead', ov = force === 'tac' ? '#tac' : '#ov';
  let w = await tap(`#panel [data-a=${lbl}]`); await hold(false); await run(2200);
  chk(`${force === 'tac' ? 'Command the assault' : 'Quick battle'} opens the battle, map paused`, !w && await vis(ov) && await S(() => H.G.paused), w);
  const a = await G();
  await S(t => { if (t === 'tac') { const T = window.__tac.get(); T.won = true; T.end = 1; T.kills.A = 4; } else { const M = window.__mini.get(); M.k = 4; M.won = true; } }, force);
  await run(3500);
  const rep = force === 'tac' ? '#tres' : '#mres';
  chk('Battle report shows', await vis(rep), await txt(rep));
  w = await tap(force === 'tac' ? '#tback' : '#back'); await run(1200);
  const s = await S(e => ({ o: H.G.S.r[e].o, paused: H.G.paused }), e);
  chk('Back to the map: region captured, war resumes', !w && !(await vis(ov)) && s.o === 'A' && !s.paused, w || JSON.stringify(s));
  const b = await G();
  chk('Orders capture + led + kills all pay out', await logHas('Order complete: Capture') && await logHas('Order complete: Win 1') && await logHas('Order complete: Get 3'), (await S(() => H.G.S.log.slice(0, 8).map(l => l.m))).join(' / '));
  chk('Capture card offers Stabilize / Requisition', await vis('#capcard'));
  await hold(true);
  if (force === 'tac') {
    const amt = await S(e => H.M.A.reqAmt(e), e), a2 = await G(), w2 = await tap('#capcard [data-c=req]'), b2 = await G();
    chk('Requisition: +cash now, half income for 4 min', !w2 && near(b2.f - a2.f, amt) && await S(e => H.G.S.r[e].req > H.G.S.t, e), w2 || `got ${b2.f - a2.f}/${amt}`);
  } else {
    const a2 = await G(), w2 = await tap('#capcard [data-c=stab]'), b2 = await G();
    chk('Stabilize: +10 XP', !w2 && near(b2.xp - a2.xp, 10, 0.5), w2 || `xp +${b2.xp - a2.xp}`);
  }
}
async function defense() {
  await hold(true);
  for (const [lbl, ov, won] of [['def', '#tac', true], ['qdef', '#ov', true], ['qdef', '#ov', false]]) {
    const d = await S(() => H.ally()[0]); await S(d => { H.G.S.r[d].comp.inf += 10; H.S.sync(H.G.S.r[d]); H.attack(d, 25); }, d); await pick(d);
    const t = await txt('#panel .alert');
    if (lbl === 'def') chk('Under attack: panel shows the fight and both defend buttons', /Under attack/.test(t) && await has('#panel [data-a=def]') && await has('#panel [data-a=qdef]'), t);
    let w = await tap(`#panel [data-a=${lbl}]`); await run(2200);
    const name = lbl === 'def' ? 'Command the defense' : 'Quick battle (defend)';
    chk(`${name} opens the battle`, !w && await vis(ov), w);
    await S(([t, won]) => { if (t === '#tac') { const T = window.__tac.get(); T.won = won; T.end = 1; } else { const M = window.__mini.get(); M.won = won; } }, [ov, won]); await run(3500);
    w = await tap(ov === '#tac' ? '#tback' : '#back'); await run(1200);
    const s = await S(d => ({ o: H.G.S.r[d].o, b: H.G.B.some(b => b.to === d), p: H.G.paused }), d);
    chk(`${name} ${won ? 'won: region held' : 'lost: region falls'}, fight over`, !w && s.o === (won ? 'A' : 'E') && !s.b && !s.p, w || JSON.stringify(s));
  }
}
async function abilities() {
  await hold(true); await S(() => H.rich());
  const e = await S(() => H.frontE()[0]); await pick(e); const bad = [];
  for (const t of ['air', 'missile', 'b2']) {
    const s0 = await S(t => ({ c: H.S.ABL[t].c, cd: H.S.ABL[t].cd * (H.G.S.tk.f0 ? 0.75 : 1), n: H.S.ABL[t].n }), t);
    const a = await G(), w = await tap(`#panel [data-a=ab][data-t=${t}]`), b = await G();
    const s1 = await S(([t, e]) => ({ cd: H.G.S.cd[t], mv: H.G.moves.some(m => m.kind === 'bomber' && m.ab === t && m.to === e) }), [t, e]);
    const bt = await txt(`#panel [data-a=ab][data-t=${t}]`);
    if (w || !near(a.f - b.f, s0.c) || !near(s1.cd, s0.cd) || !s1.mv || !/Ready in/.test(bt)) bad.push(`${t}: ${w || `paid ${a.f - b.f}/${s0.c} cd ${s1.cd}/${s0.cd} jets ${s1.mv} btn "${bt}"`}`);
  }
  chk('Airstrike / missiles / bombers: cost, cooldown, jets fly, button says Ready in', !bad.length, bad.join('; '));
  await ff(7); const hits = await S(() => ['air', 'missile', 'b2'].filter(t => H.G.S.log.some(l => l.m.startsWith(H.S.ABL[t].n + ' hit '))));
  chk('Strikes land: log reports each hit', hits.length === 3, hits.join(','));
  await run(300); const tl = await S(() => H.G.S.cd.air);
  await ff(tl + 0.5); await pick(await S(() => H.frontE()[0]));
  chk('Airstrike ready again after its cooldown', await has('#panel [data-a=ab][data-t=air]') && !(await p.locator('#panel [data-a=ab][data-t=air]').isDisabled()), await txt('#panel [data-a=ab][data-t=air]'));
  const k = await S(() => H.hop2E()[0]);
  if (!chk('An enemy region 2 hops away for paratroopers', k)) return;
  await S(() => { H.G.S.res.inf = 20; }); await pick(k);
  let bt = await txt('#panel [data-a=ab][data-t=para]');
  chk('Paratroopers before picking troops: disabled, says why', await has('#panel [data-a=ab][data-t=para]') && await p.locator('#panel [data-a=ab][data-t=para]').isDisabled() && /Pick troops/.test(bt), bt || k + ': ' + (await txt('#panel')).slice(0, 300));
  for (let i = 0; i < 3; i++) await tap('#panel [data-a=p][data-u=inf]');
  const a = await G(), w = await tap('#panel [data-a=ab][data-t=para]'), b = await G();
  const s = await S(k => ({ mv: H.G.moves.some(m => m.kind === 'para' && m.to === k), cd: H.G.S.cd.para }), k);
  chk('Paratroopers: cost, 3 troops fly, cooldown', !w && near(a.f - b.f, 600) && a.res.inf - b.res.inf === 3 && s.mv && s.cd > 0, w || JSON.stringify(s) + ` paid ${a.f - b.f}`);
  await ff(7);
  chk('Paratroopers land and fight', await logHas('Paratroopers landed'), '');
}
async function supply() {
  await hold(true); await S(() => { H.G.S.sup = 0; }); await tab('orders'); await run(300);
  const t = await txt('#orders [data-a=sup]'), amt = await S(() => H.M.A.supplyAmt());
  const a = await G(), w = await tap('#orders [data-a=sup]'), b = await G();
  chk('Supply drop: Collect pays, then counts down', /Collect/.test(t) && !w && near(b.f - a.f, amt) && await S(() => H.G.S.sup === 180) && await p.locator('#orders [data-a=sup]').isDisabled(), w || t + ` got ${b.f - a.f}/${amt}`);
  const n = await p.locator('#orders .ord').count();
  chk('Orders tab lists 3 missions with rewards', n === 3 && !/NaN|undefined/.test(await txt('#orders')), n);
  await S(() => { H.G.S.ord = [{ type: 'kills', got: 0, n: 99, $: 1, xp: 1, txt: 'k' }, { type: 'rec', u: 'inf', got: 0, n: 2, $: 321, xp: 12, txt: 'Recruit 2 test' }, { type: 'led', got: 0, n: 9, $: 1, xp: 1, txt: 'l' }]; H.G.S.f = 1e6; });
  await tab('army'); const a2 = await G(); await tap('#units [data-u=inf][data-n="5"]'); const b2 = await G(), uc = await S(() => H.S.uc('inf'));
  chk('Order "Recruit N" pays $ and XP', near(b2.f - a2.f, 321 - 5 * uc) && near(b2.xp - a2.xp, 12, 0.5) && await S(() => H.G.S.ord.length === 3 && H.G.S.ord[1].txt !== 'Recruit 2 test'), `f ${b2.f - a2.f} xp ${b2.xp - a2.xp}`);
}
async function promotions() {
  await hold(true); const bad = [];
  for (let r = 1; r <= 9; r++) {
    await S(r => { H.G.S.xp = H.S.RXP[r] - 0.05; }, r); await hold(false); await run(500); await hold(true);
    const m = await S(() => { const d = [...document.querySelectorAll('.mdl')].pop(); return d ? d.textContent : ''; });
    const v = await S(r => { const S = H.S, M = H.M, out = [], e = H.own('E')[0];
      for (const k in S.BL) if (S.BL[k].r === r && S.rank() < S.BL[k].r) out.push('build ' + k);
      for (const t in S.ABL) if (S.ABL[t].r === r && /^Needs/.test(M.abilityWhy(t, e))) out.push('ability ' + t);
      if (r <= 3) for (const b in S.TECH) { const tk = {}; for (let i = 0; i < r; i++) tk[b + i] = 1; if (M.techWhy(b + r, tk, r)) out.push('tech ' + b + r); }
      return { out, rank: S.rank(), name: S.RANKS[r] }; }, r);
    if (!/Promoted/.test(m) || !m.includes(v.name) || v.rank !== r || v.out.length) bad.push(`r${r}: ${v.rank} ${v.out.join(',')} modal "${m.slice(0, 40)}"`);
    await run(500); await S(() => document.querySelectorAll('.mdl [data-i]').forEach(b => b.click())); await run(200);
  }
  chk('Promotion at each rank: modal lists unlocks and they work', !bad.length, bad.join('; '));
}
// ---------- capture / fall / HQ / game over / victory ----------
async function endgame(win) {
  await hold(true);
  const d = await S(() => H.ally()[0]); await S(d => { const r = H.G.S.r[d]; r.comp = { ...H.S.ZERO(), inf: 1 }; H.S.sync(r); H.attack(d, 60); }, d);
  await ff(3);
  chk('Region falls to an attack: log + toast', await S(d => H.G.S.r[d].o === 'E', d) && await logHas('fell to the'), await S(() => H.G.S.log[0].m));
  const hq0 = await S(() => H.S.HQ); await S(() => { H.G.S.res.inf = 10; });
  await S(hq => { H.attack(hq, 900); }, hq0); await ff(3);
  const s = await S(() => ({ hq: H.S.HQ, shq: H.G.S.hq, o: H.G.S.r[H.S.HQ].o, inf: H.G.S.res.inf, over: H.G.over }));
  chk('HQ falls: command moves to the strongest region, half the reserves lost', s.hq !== hq0 && s.shq === s.hq && s.o === 'A' && near(s.inf, 5) && !s.over && await logHas('HQ lost'), JSON.stringify(s));
  await S(k => window.__t.V.centerOn(k), hq0); const wz = await tap('#zhq');
  chk('HQ button centres on the new HQ', !wz && await S(() => window.__t.V.inBand(H.S.HQ)), wz);
  await pick(s.hq); chk('New HQ panel sends reserves straight in', !/they travel from HQ/.test(await txt('#panel')), await txt('#panel'));
  if (win) await win();
  await hold(true);
  await S(() => { const own = H.own('A'), e = H.own('E')[0], fc = H.G.S.r[e].fc; for (const k of own) if (k !== H.S.HQ) { const r = H.G.S.r[k]; r.o = 'E'; r.fc = fc; r.p = 10; delete r.comp; } H.attack(H.S.HQ, 900); });
  await ff(3); await run(500);
  const et = await txt('#end');
  chk('Last region lost: game over screen', await vis('#end') && /HQ lost/.test(et) && !/undefined|NaN/.test(et) && await S(() => H.G.over), et);
  await S(() => H.S.save()); await open(390, 844, true);
  chk('Reload a lost war: main menu is on top (campaigns can be switched)', await S(() => { const b = document.querySelector('#tgo').getBoundingClientRect(); return !!document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('#title'); }));
  await tap('#tgo'); chk('Continue a lost war shows the game over screen', await vis('#end'));
  const w = await tap('#again');
  chk('Game over -> New campaign restarts', !w && !(await vis('#end')) && await S(() => !H.G.over && H.G.S.t < 2), w);
}
async function victory() {
  await hold(true);
  const all = await S(() => !!H.S.MODE.all), cap = await S(() => H.S.CAPITAL);
  await S(([all, cap]) => { const S = H.G.S, Z = H.S.ZERO;
    if (all) { const keep = H.frontE()[0] || H.own('E')[0]; for (const k in S.r) if (k !== keep && S.r[k].o !== 'A') { S.r[k] = { o: 'A', p: 10, comp: { ...Z(), inf: 10 } }; } }
    else { const n = H.S.NB[cap].find(k => S.r[k].o !== 'E') || H.S.NB[cap][0]; S.r[n] = { o: 'A', p: 30, comp: { ...Z(), inf: 30 } }; }
    S.res.inf = 60; }, [all, cap]);
  const t = all ? await S(() => H.own('E').concat(H.own('N'))[0]) : cap;
  await S(t => { const r = H.G.S.r[t]; r.o = 'E'; r.p = 5; r.fc = r.fc || 0; }, t);
  await pick(t); await tap('#panel [data-a=all][data-u=inf]'); let w = await tap('#panel [data-a=lead]'); await hold(false); await run(2200);
  await S(() => { const T = window.__tac.get(); if (T) { T.won = true; T.end = 1; } }); await run(3500); await tap('#tback'); await run(1000);
  const m = await S(() => { const d = [...document.querySelectorAll('.mdl')].pop(); return d ? d.textContent : ''; });
  const want = await S(() => H.S.MODE.all ? 'Every region' : H.S.nm(H.S.CAPITAL) + ' has fallen and the ' + H.S.MODE.e);
  chk('Winning: Victory dialog with the right text', !w && /Victory/.test(m) && m.includes(want) && await S(() => H.G.S.won === 1), w || m.slice(0, 120));
  w = await tap('.mdl:last-of-type [data-i="0"]'); const t0 = await S(() => H.G.S.t); await run(2000);
  chk('Keep playing closes it and the war goes on', !w && !(await has('.mdl:not(.nb)')) && (await S(() => H.G.S.t)) > t0, w);
}
// ---------- World Conquest: rival panel ----------
async function rivals() {
  const k = await S(() => H.own('E').find(k => H.S.front(k)) || H.own('E')[0]); await pick(k);
  const t = await txt('#panel');
  chk('Rival panel: faction, rank, techs, income, stance', /techs · \+\$\d+\/s/.test(t) && /(at peace|at war with)/.test(t) && t.includes(await S(k => H.S.facN(k), k)), t.slice(-160));
}
// ---------- save / load / continue / switching / pause / sound ----------
async function saves() {
  await hold(false);
  let w = await tap('#pause'); const t0 = await S(() => H.G.S.t); await run(3000);
  chk('Pause opens the menu and freezes the war', !w && await vis('#menu') && await S(() => H.G.hold) && (await S(() => H.G.S.t)) === t0, w);
  w = await tap('#menu [data-a=save][data-n="1"]');
  chk('Save to slot 1', !w && /Saved to slot 1/.test(await txt('#menu')) && /regions/.test(await txt('#menu .slot')), w || await txt('#menu'));
  const fs = await S(() => H.G.S.f);
  w = await tap('#menu [data-a=resume]'); await run(2000);
  chk('Resume restarts the war', !w && !(await vis('#menu')) && (await S(() => H.G.S.t)) > t0 + 1, w);
  await S(() => { H.G.S.f = 4242; }); await tap('#pause'); w = await tap('#menu [data-a=load][data-n="1"]');
  chk('Load slot 1 restores that game', !w && !(await vis('#menu')) && near(await S(() => H.G.S.f), fs, 1), w || `f ${await S(() => H.G.S.f)} saved ${fs}`);
  await run(3000); await S(() => { H.S.save(); }); const ts = await S(() => H.G.S.t), mode = await S(() => H.S.MODE.id);
  await open(390, 844, true);
  chk('Reload: title offers Continue', /Continue/.test(await txt('#tgo')) && /In progress|Victory/.test(await txt(`#title [data-m=${mode}]`)), await txt('#tgo'));
  w = await tap('#tgo');
  chk('Continue resumes the saved war', !w && near(await S(() => H.G.S.t), ts, 1), `${await S(() => H.G.S.t)} vs ${ts}`);
  const other = mode === 'pact' ? 'liberty' : 'pact';
  await open(390, 844, true); await tap(`#title [data-m=${other}]`);
  const tk = await txt('#tick'), lg = await S(() => H.G.S.log.map(l => l.m).join(' | ')), intro = await S(m => H.S.MODES[m].intro, mode);
  chk('Switching mode: ticker and log show only that war', !tk.includes(intro.slice(0, 30)) && !lg.includes(intro.slice(0, 30)), tk.slice(0, 100));
  await tap('#tgo'); await run(500);
  await open(390, 844, true); await tap(`#title [data-m=${mode}]`); await tap('#tgo');
  chk('Switching back keeps the first war\'s save', near(await S(() => H.G.S.t), ts, 2) && await S(m => H.S.MODE.id === m, mode), await S(() => H.G.S.t));
  await tap('#pause');
  if (await has('#menu [data-a=main]')) { w = await tap('#menu [data-a=main]'); chk('Pause menu -> Main menu shows the campaign list', !w && await vis('#title'), w); await tap('#tgo'); }
  else { chk('Pause menu has a way back to the main menu (switch campaign)', false, 'no Main menu button: switching campaign needs a page reload'); await tap('#menu [data-a=resume]'); }
  await tab('log'); await tap('#reset'); w = await tap('#reset');
  chk('Log tab: New campaign (tap twice) wipes the war', !w && await S(() => H.G.S.t < 1 && H.G.S.log.length <= 2), w);
  const s0 = await S(() => document.querySelector('#snd').getAttribute('aria-pressed')); await tap('#snd'); const s1 = await S(() => document.querySelector('#snd').getAttribute('aria-pressed')); await tap('#snd');
  chk('Sound toggle flips', s0 !== s1 && await S(() => document.querySelector('#snd').getAttribute('aria-pressed')) === s0, s0 + s1);
}
// ---------- map ----------
async function mapChk() {
  await hold(true); await tab('region');
  const k = await S(() => H.ally()[0] || H.S.HQ); const got = await mapTap(k);
  chk('Tap a region with the sheet open selects it, sheet stays open', got === k && await S(() => document.querySelector('#sheet').classList.contains('open')) && await S(k => window.__t.V.inBand(k), k), got);
  const c0 = await S(() => ({ ...window.__t.V.cam })), box = await p.locator('#map').boundingBox(), cx = box.x + 70, cy = box.y + 200;
  await p.mouse.move(cx, cy); await p.mouse.down(); for (let i = 1; i <= 6; i++) await p.mouse.move(cx - i * 15, cy + i * 5); await p.mouse.up(); await run(300);
  const c1 = await S(() => ({ ...window.__t.V.cam }));
  chk('Drag pans the map (sheet open), no selection change', c1.x !== c0.x && await S(() => H.G.sel) === k, JSON.stringify([c0, c1]));
  await p.mouse.move(cx, cy); await p.mouse.wheel(0, -400); await run(200);
  const z2 = await S(() => window.__t.V.cam.z);
  chk('Wheel zooms in', z2 > c1.z, `${c1.z} -> ${z2}`);
  const w1 = await tap('#zout'), z3 = await S(() => window.__t.V.cam.z), w2 = await tap('#zin'), z4 = await S(() => window.__t.V.cam.z);
  chk('Zoom buttons work with the sheet open', !w1 && !w2 && z3 < z2 && z4 > z3, w1 || w2 || [z2, z3, z4].join(' '));
}
async function texts(where) {
  const r = await S(() => { const me = H.S.MODE.id, bad = [], tk = document.querySelector('#tick').textContent + ' ' + document.querySelector('#log').textContent;
    for (const m in H.S.MODES) if (m !== me && tk.includes(H.S.MODES[m].intro.slice(0, 30))) bad.push('other mode intro: ' + m);
    if (me === 'pact' && /\b(the Allies|Allied)\b/.test(tk)) bad.push('Allied text in Iron Tide');
    if (me === 'world' && /Iron Pact is pushing west|US command/.test(tk)) bad.push('Liberty text in World Conquest');
    return bad; });
  chk('Ticker/log: no other mode\'s text (' + where + ')', !r.length, r.join('; '));
  await textOK(where);
}
async function sweep(label) {
  for (const t of ['region', 'army', 'base', 'orders', 'log']) { await tab(t); await run(200); await layout(`${label} ${t}`); await textOK(`${label} ${t}`); }
  const e = await S(() => H.frontE()[0]); if (e) { await pick(e); await tap('#panel [data-a=all][data-u=inf]'); await layout(`${label} enemy panel`); await textOK(`${label} enemy panel`); }
  const n = await S(() => H.frontN()[0]); if (n) { await pick(n); await layout(`${label} neutral panel`); }
  await pick(await S(() => H.S.HQ)); await layout(`${label} HQ panel`);
}

// ================= run =================
const T0 = Date.now();
await open(); sec = 'title'; await section('title', title);
await section('liberty: hints', hints);
await open(); await tap('#tgo');
for (const [name, fn] of [['hud', hudChk], ['locks', locks], ['army', army], ['base', base], ['research', research], ['own region', ownRegion], ['neutral', neutral], ['attack auto', attackAuto], ['command assault', () => commandAtk('tac')], ['quick assault', () => commandAtk('mini')], ['defense', defense], ['abilities', abilities], ['supply+orders', supply], ['promotions', promotions], ['map', mapChk], ['texts', () => texts('liberty')], ['sweep 390', () => sweep('liberty 390')]]) await section('liberty: ' + name, fn);
await section('liberty: endgame', () => endgame(victory));
await section('liberty: saves', saves);
for (const [mode, fac] of [['pact'], ['world', 2], ['world', 0], ['world', 3], ['world', 6]]) {
  const L = mode === 'world' ? 'world/' + fac : mode;
  await section(L + ': start', () => startMode(mode, fac));
  const full = mode === 'pact' || fac === 2;
  const list = [['hud', hudChk], ['locks', locks], ['army', army], ['texts', () => texts(L)]];
  if (mode === 'world') list.push(['rivals', rivals]);
  if (full) list.push(['base', base], ['research', research], ['own region', ownRegion], ['neutral', neutral], ['attack auto', attackAuto], ['command assault', () => commandAtk('tac')], ['quick assault', () => commandAtk('mini')], ['defense', defense], ['abilities', abilities], ['supply+orders', supply], ['promotions', promotions], ['sweep 390', () => sweep(L + ' 390')]);
  else list.push(['command assault', () => commandAtk('tac')]);
  for (const [name, fn] of list) await section(L + ': ' + name, fn);
  await section(L + ': endgame', () => endgame(full ? victory : null));
}
await open(360, 740); await tap('#tgo'); await section('liberty 360x740', async () => { await hold(true); await S(() => { H.rich(); for (const u in H.G.S.res) H.G.S.res[u] = 12; }); await sweep('360'); await S(() => { H.G.S.xp = H.S.RXP[3] - 0.05; }); await hold(false); await run(400); await layout('360 promotion card'); await tap('#pause'); await layout('360 pause menu'); });
await open(360, 740); await section('360 title', async () => { await layout('360 title'); });
sec = 'all'; chk('No console errors', !errs.length, errs.slice(0, 3).join(' | '));
await b.close();
const fails = res.filter(r => !r.ok);
for (const r of res) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.sec.padEnd(26)} ${r.name}${r.ok ? '' : '  -> ' + r.detail}`);
console.log(`\n${res.length - fails.length}/${res.length} PASS, ${fails.length} FAIL (${Math.round((Date.now() - T0) / 1000)}s)`);
if (errs.length) console.log('console errors:\n' + [...new Set(errs)].slice(0, 10).join('\n'));
process.exit(fails.length ? 1 : 0);

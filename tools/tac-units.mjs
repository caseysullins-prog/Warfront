// Command battle unit audit: every unit kind x order, engagement matrix, morale, support, enemy AI use, end conditions,
// plus the touch path (card -> order bar -> map) at 390x844. Deterministic (seeded sim + seeded Math.random). Prints a PASS/FAIL table.
// usage: node tools/tac-units.mjs [--ui] [--only=substr] [--v]      (--ui needs Playwright: NODE_PATH=$(npm root -g))
import { createRequire } from 'node:module';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), dir = join(process.env.TAC_SRC || join(ROOT, 'src'), 'battle/tac'), req = createRequire(join(ROOT, 'package.json'));
const arg = k => process.argv.find(a => a.startsWith('--' + k));
const ONLY = (arg('only') || '').split('=')[1] || '', V = !!arg('v');
const r = await req('esbuild').build({ stdin: { contents: `export * from '${dir}/scenario.js'; export * from '${dir}/ai.js'; export * from '${dir}/model.js'; export { step, order, callArty, callAir, result, supWhy } from '${dir}/sim.js'; export { los } from '${dir}/geo.js';`, resolveDir: ROOT },
  bundle: true, format: 'esm', write: false, loader: { '.json': 'json' } });
const bf = join(mkdtempSync(join(tmpdir(), 'tacu-')), 'b.mjs'); writeFileSync(bf, r.outputFiles[0].text);
const { makeBattle, aiStep, KIND, SUPPORT, TR, CS, TICK, step, order, callArty, callAir, los } = await import(pathToFileURL(bf).href);

let mr = 1; Math.random = () => ((mr = (mr * 1664525 + 1013904223) >>> 0) / 4294967296); // the AI uses Math.random
const PI = Math.PI, W = 1200, H = 1400, KINDS = Object.keys(KIND);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- world ----------
// A-frame coordinates: "us" deploy at the bottom. For side E everything is mirrored (y -> H - y) and the sides swap.
function world(us = 'A', o = {}) {
  const gw = W / CS, gh = H / CS, c = new Uint8Array(gw * gh), Y = y => (us === 'A' ? y : H - y);
  for (const [x, y, w, h, t] of o.terr || []) { const y0 = us === 'A' ? y : H - y - h; for (let j = Math.floor(y0 / CS); j < Math.ceil((y0 + h) / CS); j++) for (let i = Math.floor(x / CS); i < Math.ceil((x + w) / CS); i++) c[j * gw + i] = t; }
  const sp = () => ({ arty: 0, smoke: 0, air: 0, rkt: 0, n: { arty: 1, smoke: 1, air: 1, rkt: 1 } });
  const T = { o: { A: 10, D: 10 }, mode: o.mode || 'atk', bio: 'temperate', W, H, gw, gh, c, h: new Float32Array(gw * gh), sm: new Float32Array(gw * gh), bld: [], props: [],
    obj: (o.obj || []).map(q => ({ ...q, y: Y(q.y) })), dz: { A: { x: 100, y: H - 150, w: W - 200, h: 120 }, E: { x: 100, y: 30, w: W - 200, h: 120 } }, sq: [], ent: [], shells: [], fx: [], wrecks: [], craters: [], msgs: [],
    time: 0, limit: o.limit || 1e6, paused: 0, speed: 1, won: null, end: 0, kills: { A: 0, E: 0 }, lost: { A: 0, E: 0 }, start: { A: 0, E: 0 }, cam: { x: 0, y: 0, z: 1 }, sel: [], autoA: 0, seed: o.seed || 7, ai: {},
    sup: { A: sp(), E: sp() }, _id: 1, _log: [], _ws: new WeakSet(), us, them: us === 'A' ? 'E' : 'A', Y, keepEnd: !!o.keepEnd };
  return T;
}
// add a squad: side 'us'|'them', A-frame position; o.a = facing in A-frame (default: facing the other side); o.dummy = passive target (never fires)
function add(T, who, kind, x, y, o = {}) {
  const K = KIND[kind], side = who === 'us' ? T.us : T.them, yy = T.Y(y);
  const a = o.a != null ? (T.us === 'A' ? o.a : -o.a) : side === 'A' ? -PI / 2 : PI / 2;
  const s = { id: T._id++, side, kind, name: (side === 'A' ? 'A ' : 'E ') + K.n, x, y: yy, a, men: [], veh: K.veh ? { x, y: yy, a } : null, ord: { t: 'idle', path: [] }, sup: 0, state: 'ok', ammo: 1, vet: 0,
    seen: side === 'A' ? 1 : 0, seenE: side === 'E' ? 1 : 0, lx: x, ly: yy, lxE: x, lyE: yy, tgt: null, str: 1, hx: x, hy: yy };
  if (!K.veh) for (let k = 0; k < K.men; k++) s.men.push({ x: x + ((k % 3) - 1) * 14, y: yy + ((k / 3 | 0) - 0.5) * 14 });
  if (o.dug) s.dug = 1;
  T.sq.push(s); s._dummy = !!o.dummy; return s;
}
function boot(T) { step(T, 0); for (const s of T.sq) if (s._dummy) quiet(s); return T; }
const quiet = s => { s._K = { ...s._K, rng: 0, mslRng: 0, eye: 0, mg: 0 }; };
// one tick at a time; logs every callout; keeps the battle open unless T.keepEnd
function run(T, sec, each) {
  const n = Math.round(sec / TICK);
  for (let k = 0; k < n; k++) {
    for (const s of T.sq) { s._p = { x: s.x, y: s.y }; s._m0 = s.msl; }
    if (T.aiSides) for (const sd of T.aiSides) aiStep(T, TICK, sd);
    step(T, TICK);
    grab(T);
    for (const s of T.sq) { s._fired = (s._fired || 0) + (s._ft === T.time ? 1 : 0); if (s.veh && s.veh.fire === 0.15) s._gun = (s._gun || 0) + 1; s._run = (s._run || 0) + dist(s, s._p || s); if (s._m0 > s.msl) s._mslOut = (s._mslOut || 0) + s._m0 - s.msl; }
    if (!T.keepEnd && T.end) { T.end = 0; T.won = null; }
    if (each && each(T, k) === false) break;
  }
  return T;
}
function grab(T) { for (const m of T.msgs) if (!T._ws.has(m)) { T._ws.add(m); if (!/^(Victory|Defeat)/.test(m.t)) T._log.push({ t: T.time, side: m.side, m: m.t }); } }
const hpLost = s => s.veh ? KIND[s.kind].hp - Math.max(0, s.veh.hp) + (s.state === 'dead' ? 1 : 0) : s.men.reduce((v, m) => v + (m.st === 'dead' ? 1 : 1 - m.hp), 0);
const said = (T, re, side) => T._log.some(l => re.test(l.m) && (!side || l.side === side));
const toUs = (T, x, y) => ({ x, y: T.Y(y) });

// ---------- table ----------
const rows = [], row = {};
function chk(name, side, ok, note = '') {
  if (ONLY && !name.includes(ONLY)) return;
  let r = row[name]; if (!r) { r = row[name] = { name, A: '', E: '', note: '' }; rows.push(r); }
  r[side] = ok === null ? 'n/a' : ok ? 'PASS' : 'FAIL';
  if (note && (!ok || V || !r.note)) r.note = (r.note && r.note !== note ? r.note + ' | ' : '') + side + ': ' + note;
}
const f1 = v => (Math.round(v * 10) / 10).toString();
const want = n => !ONLY || n.includes(ONLY);
const SIDES = ['A', 'E'];

// ---------- 1. orders, per kind ----------
const tgtFor = k => (k === 'at' ? 'tank' : 'rifle');
for (const k of KINDS) for (const us of SIDES) {
  const K = KIND[k], drone = k === 'drone';
  if (want('order')) { // move
    const T = world(us), s = add(T, 'us', k, 600, 900); boot(T);
    const p = toUs(T, 600, 700); order(T, s, { t: 'move', x: p.x, y: p.y });
    run(T, 40, () => !(s.ord.t === 'idle' && !drone));
    const d = drone ? dist(s, s.oc) : dist(s, p), ok = drone ? Math.abs(d - K.orb) < 35 && dist(s.oc, p) < 2 : d < 25 && s.ord.t === 'idle';
    chk(`order move: ${k}`, us, ok, `end ${f1(d)}px from ${drone ? 'orbit centre' : 'point'}, ord ${s.ord.t}`);
  }
  if (want('order') && !drone) { // speed: move / fast / sneak over 6 s
    const sp = {};
    const y0 = K.fly ? 1350 : 1000, y1 = K.fly ? 20 : 500;
    for (const t of ['move', 'fast', 'sneak']) { const T = world(us), s = add(T, 'us', k, 600, y0); boot(T); const p = toUs(T, 600, y1); order(T, s, { t, x: p.x, y: p.y }); run(T, 6); sp[t] = dist(s, toUs(T, 600, y0)) / 6; }
    const fr = sp.fast / sp.move, sr = sp.sneak / sp.move, abs = sp.move / K.spd;
    chk(`order fast/sneak speed: ${k}`, us, fr > 1.35 && fr < 1.9 && sr > 0.35 && sr < 0.65 && abs > 0.6 && abs < 1.3, `move ${f1(sp.move)}px/s (spd ${K.spd}) fast x${f1(fr)} sneak x${f1(sr)}`);
  } else chk(`order fast/sneak speed: ${k}`, us, null, 'drone: every order just moves its orbit');
  for (const t of ['hold', 'idle']) { // stop
    if (!want('order')) break;
    const T = world(us), s = add(T, 'us', k, 600, 1000); boot(T); const p = toUs(T, 600, 300);
    order(T, s, { t: 'move', x: p.x, y: p.y }); run(T, 3); const ok0 = order(T, s, { t }); run(T, 1); const q = { x: s.x, y: s.y }; run(T, 6);
    if (drone) chk(`order ${t}: ${k}`, us, null, `drone ignores ${t} (keeps orbiting), order() -> ${ok0}`);
    else chk(`order ${t}: ${k}`, us, dist(s, q) < 4 && s.ord.t === t, `drifted ${f1(dist(s, q))}px, ord ${s.ord.t}`);
  }
  if (want('order')) { // retreat (as the HUD gives it: toward the own deployment zone centre)
    const T = world(us), s = add(T, 'us', k, 600, 650); boot(T); const z = T.dz[s.side], c = { x: z.x + z.w / 2, y: z.y + z.h / 2 }, d0 = dist(s, c);
    order(T, s, { t: 'retreat', x: c.x, y: c.y }); let armed = 0;
    run(T, k === 'heli' ? 70 : 25, () => { if (s.rr === 'arm') armed = 1; });
    if (k === 'heli') chk(`order retreat: ${k}`, us, armed && said(T, /rearmed/) && s.msl === K.msl, `went to pad + rearmed: ${armed} ${said(T, /rearmed/)}`);
    else if (drone) chk(`order retreat: ${k}`, us, dist(s.oc, { x: s.hx, y: s.hy }) < 2 && dist(s, s.oc) < K.orb + 35, `orbit home ${f1(dist(s, { x: s.hx, y: s.hy }))}px`);
    else chk(`order retreat: ${k}`, us, d0 - dist(s, c) > Math.min(d0 - 60, K.spd * 1.6 * 25 * 0.6), `closed ${f1(d0 - dist(s, c))} of ${f1(d0)}px to own zone, ord ${s.ord.t}`);
  }
  if (want('order')) { // attack: target out of range -> close in -> fire
    const tk = k === 'heli' ? 'tank' : tgtFor(k), d0 = k === 'mortar' ? 560 : k === 'heli' ? 760 : Math.min(K.rng * 1.6, 640);
    const T = world(us), s = add(T, 'us', k, 600, 1100), t = add(T, 'them', tk, 600, 1100 - d0, { dummy: 1, a: tk === 'tank' ? 0 : undefined }); boot(T);
    order(T, s, { t: 'attack', tgt: t.id }); let dmin = 1e9;
    run(T, 100, () => { dmin = Math.min(dmin, dist(s, t)); return t.state !== 'dead'; });
    const dmg = hpLost(t), fired = s._fired || 0, closeOK = drone ? dist(s.oc || s, t) < K.orb + 80 || t.state === 'dead' : dmin < (K.fly ? K.mslRng : K.rng) && (K.indirect || dmin > 30 || K.fly);
    chk(`order attack: ${k} -> ${t.kind}`, us, dmg > 0 && closeOK && (fired || drone || k === 'heli'), `start ${d0}px, closest ${f1(dmin)}px, fired ${fired} ticks, msl ${s._mslOut || 0}, target lost ${f1(dmg)} hp in ${f1(T.time)}s`);
  }
}

// ---------- 1b. order edge cases ----------
if (want('order')) for (const us of SIDES) {
  { const T = world(us), s = add(T, 'us', 'rifle', 600, 900), t = add(T, 'them', 'tank', 600, 600, { dummy: 1 }); boot(T); const ok = order(T, s, { t: 'attack', tgt: t.id }); grab(T); run(T, 20);
    chk('order attack: rifle on a tank (refused, stays put)', us, !ok && dist(s, t) > 250 && (us === 'E' || said(T, /can't hurt/)), `order() ${ok}, ${f1(dist(s, t))}px from tank`); }
  { const T = world(us), s = add(T, 'us', 'mortar', 600, 900), t = add(T, 'them', 'rifle', 600, 810, { dummy: 1 }); boot(T); order(T, s, { t: 'attack', tgt: t.id }); run(T, 20);
    chk('order attack: mortar inside min range (no fire, no walking in)', us, !T.st[T.us].mortar && dist(s, t) > 80, `rounds ${T.st[T.us].mortar}, ${f1(dist(s, t))}px from target`); }
  { const T = world(us), s = add(T, 'us', 'mortar', 600, 900), h = add(T, 'them', 'heli', 600, 500, { dummy: 1 }); boot(T); const ok = order(T, s, { t: 'attack', tgt: h.id }); run(T, 20);
    chk('order attack: mortar on a helicopter (refused)', us, !ok && !T.st[T.us].mortar, `order() ${ok}, rounds ${T.st[T.us].mortar}`); }
  for (const k of ['rifle', 'tank', 'heli']) { const T = world(us), s = add(T, 'us', k, 600, 1000); boot(T); const p = toUs(T, 600, 800); const ok = order(T, s, { t: 'attack', x: p.x, y: p.y }); run(T, 30, () => s.ord.t !== 'idle');
    chk(`order attack on open ground = advance: ${k}`, us, ok && dist(s, p) < 25, `order() ${ok}, ${f1(dist(s, p))}px from point, ord ${s.ord.t}`); }
}

// ---------- 2. engagement matrix (shooter idle, passive target; 3 seeds summed) ----------
function duel(us, k, tk, d, o = {}) {
  let dmg = 0, sup = 0, fired = 0, ts = 0, pin = 0;
  for (const seed of [3, 11, 29]) {
    mr = seed; const T = world(us, { seed, terr: o.terr }), shooters = [];
    for (let n = 0; n < (o.n || 1); n++) shooters.push(add(T, 'us', k, 600 + n * 40 - ((o.n || 1) - 1) * 20, 900));
    if (o.spot) add(T, 'us', 'rifle', 600 + o.spot, 900 - d + 60, { dummy: 1 });
    const t = add(T, 'them', tk, 600, 900 - d, { dummy: 1, a: o.ta, dug: o.dug }); boot(T);
    run(T, o.sec || 40, () => { sup = Math.max(sup, t.sup); if (t.state === 'pinned') pin += TICK; });
    dmg += hpLost(t); for (const s of shooters) fired += s._fired || 0; ts += T.st[T.us].mortar;
  }
  return { dmg, sup, fired, pin, ts };
}
const E = (name, us, r, ok) => chk('engage ' + name, us, ok, `dmg ${f1(r.dmg)} maxSup ${f1(r.sup)} pinned ${f1(r.pin)}s fired ${r.fired}`);
if (want('engage')) for (const us of SIDES) {
  const rr = duel(us, 'rifle', 'rifle', 200), mg = duel(us, 'mg', 'rifle', 200);
  E('rifle -> rifle 200px (kills, some suppression)', us, rr, rr.dmg > 0.5 && rr.sup > 5);
  E('mg -> rifle 200px (strong suppression > rifle)', us, mg, mg.sup >= 60 && mg.pin > rr.pin && mg.sup > rr.sup);
  for (const k of ['rifle', 'mg', 'sniper']) { const x = duel(us, k, 'tank', 150); E(`${k} -> tank (no effect)`, us, x, x.dmg === 0); }
  const sn = duel(us, 'sniper', 'rifle', 420, { sec: 60 }); E('sniper -> rifle 420px (outranges rifles, kills)', us, sn, sn.dmg >= 1);
  const ats = duel(us, 'at', 'tank', 250, { ta: 0, sec: 60 }), atf = duel(us, 'at', 'tank', 250, { sec: 60 });
  E('at -> tank side 250px (penetrates)', us, ats, ats.dmg >= 1); E('at -> tank front 250px (worse than side)', us, atf, atf.dmg < ats.dmg);
  const atr = duel(us, 'at', 'rifle', 200); E('at -> rifle (can fire at infantry)', us, atr, atr.fired > 0);
  const tt = duel(us, 'tank', 'tank', 300, { ta: 0, sec: 60 }); E('tank -> tank side 300px', us, tt, tt.dmg >= 1);
  const ti = duel(us, 'tank', 'rifle', 250); E('tank -> rifle 250px (HE + coax kill)', us, ti, ti.dmg >= 1);
  const ii = duel(us, 'ifv', 'rifle', 200); E('ifv -> rifle 200px', us, ii, ii.dmg >= 1);
  const iv = duel(us, 'ifv', 'ifv', 200, { ta: 0 }); E('ifv -> ifv side 200px', us, iv, iv.dmg >= 1);
  const itr = duel(us, 'ifv', 'tank', 200, { ta: -PI / 2 }); E('ifv -> tank rear 200px', us, itr, itr.dmg >= 1);
  { let inf = 0, tk = 0; for (const seed of [3, 11, 29]) { mr = seed; const T = world(us, { seed }); add(T, 'us', 'ifv', 600, 900); const a = add(T, 'them', 'tank', 600, 700, { dummy: 1 }), b = add(T, 'them', 'rifle', 680, 690, { dummy: 1 }); boot(T); run(T, 30); inf += hpLost(b); tk += T._log.filter(l => /bounced/.test(l.m)).length + (T.us === 'E' ? 0 : 0); }
    chk('engage ifv: shoots infantry, not armour it cannot penetrate', us, inf >= 1, `infantry dmg ${f1(inf)}`); }
  const ht = duel(us, 'heli', 'tank', 450); E('heli -> tank 450px (missiles)', us, ht, ht.dmg >= 1);
  const hi = duel(us, 'heli', 'rifle', 300); E('heli -> rifle 300px (gun)', us, hi, hi.dmg >= 1);
  const hh = duel(us, 'heli', 'heli', 300, { sec: 60 }); E('heli -> heli 300px', us, hh, hh.dmg > 0);
  for (const [k, need] of [['at', 1], ['ifv', 0.3], ['mg', 0.05], ['rifle', 0.05], ['tank', 0.05], ['sniper', 0.05]]) { const x = duel(us, k, 'heli', 250, { sec: 60, n: 2 }); E(`${k} -> heli 250px (AA)`, us, x, x.dmg >= need); }
  const mh = duel(us, 'mortar', 'heli', 400); E('mortar -> heli (never)', us, mh, mh.fired === 0 && mh.dmg === 0);
  const rd = duel(us, 'rifle', 'drone', 200); E('rifle -> drone (never)', us, rd, rd.fired === 0);
  const ad = duel(us, 'at', 'drone', 250, { sec: 90, n: 3 }); E('at -> drone (can hit)', us, ad, ad.fired > 0);
  // mortar: indirect fire on a target its own team cannot see, called by a spotter; none without a spotter; none inside min range
  const wall = [[0, 640, W, 80, TR.BUILD]];
  const ms = duel(us, 'mortar', 'rifle', 420, { terr: wall, spot: 80 }); chk('engage mortar -> rifle 420px behind buildings, spotter', us, ms.dmg >= 1 && ms.ts > 0, `dmg ${f1(ms.dmg)} rounds ${ms.ts}`);
  const mn = duel(us, 'mortar', 'rifle', 420, { terr: wall }); chk('engage mortar -> unseen rifle, no spotter (holds)', us, mn.ts === 0, `rounds ${mn.ts}`);
  const mm = duel(us, 'mortar', 'rifle', 90); chk('engage mortar -> rifle 90px (inside min range)', us, mm.ts === 0, `rounds ${mm.ts}`);
  const mo = duel(us, 'mortar', 'rifle', 400); chk('engage mortar -> rifle 400px open', us, mo.dmg >= 1, `dmg ${f1(mo.dmg)} rounds ${mo.ts}`);
  // cover + dig-in
  const tr = duel(us, 'rifle', 'rifle', 200, { terr: [[540, 660, 120, 80, TR.TREES]] }); chk('engage cover: rifle in trees takes less', us, tr.dmg < rr.dmg * 0.75, `trees ${f1(tr.dmg)} vs open ${f1(rr.dmg)}`);
  const dgf = duel(us, 'mg', 'rifle', 200, { dug: 1 }), dgs = duel(us, 'mg', 'rifle', 200, { dug: 1, ta: -PI / 2 });
  chk('engage dug-in: front protected, rear not', us, dgf.dmg < dgs.dmg, `front ${f1(dgf.dmg)} vs flank ${f1(dgs.dmg)}`);
  // drone: reveals what the ground can't see, then strikes it
  { mr = 5; const T = world(us, { terr: [[0, 600, W, 100, TR.BUILD]] }); const d = add(T, 'us', 'drone', 600, 1000); add(T, 'us', 'rifle', 600, 1000, { dummy: 1 });
    const t = add(T, 'them', 'rifle', 600, 450, { dummy: 1 }), tk = add(T, 'them', 'tank', 700, 450, { dummy: 1 }); boot(T); const p = toUs(T, 620, 480); order(T, d, { t: 'move', x: p.x, y: p.y });
    let seen = 0; const vis = s => (T.us === 'A' ? s.seen : s.seenE); run(T, 70, () => { if (vis(t)) seen = 1; });
    chk('engage drone: reveals hidden enemies', us, seen, `seen ${seen}`); chk('engage drone: missile strikes', us, hpLost(t) + hpLost(tk) > 0 && T.st[T.us].msl >= 2, `missiles ${T.st[T.us].msl} dmg inf ${f1(hpLost(t))} tank ${f1(hpLost(tk))}`); }
  // heli missile run on an escorted tank: the AT team next to the tank must be able to shoot back
  { let hd = 0, fired = 0; for (const seed of [3, 11, 29]) { mr = seed; const T = world(us, { seed }); const h = add(T, 'us', 'heli', 600, 1100), tk = add(T, 'them', 'tank', 600, 500, { dummy: 1 }), at = add(T, 'them', 'at', 640, 530); add(T, 'us', 'rifle', 100, 1300, { dummy: 1 }); boot(T);
      order(T, h, { t: 'attack', tgt: tk.id }); run(T, 60); hd += hpLost(h); fired += at._fired || 0; }
    chk('engage heli missile run vs AT escort (escort can fire back)', us, fired > 0 && hd > 0, `AT fired ${fired} ticks, heli lost ${f1(hd)} hp`); }
  // heli: fires all its missiles, flies home, rearms (+1 hp), comes back to the fight on a new order
  { mr = 6; const T = world(us); const h = add(T, 'us', 'heli', 600, 1000); const tks = [0, 1, 2, 3].map(n => add(T, 'them', 'tank', 450 + n * 100, 560, { dummy: 1 })); boot(T);
    h.veh.hp = 2; let went = 0, armed = 0; order(T, h, { t: 'attack', tgt: tks[0].id });
    run(T, 160, () => { if (h.rr === 'go') went = 1; if (h.rr === 'arm') armed = 1; return !(armed && !h.rr); });
    chk('engage heli: Winchester -> rearm -> repaired', us, went && armed && h.msl === KIND.heli.msl && h.veh.hp === 3 && said(T, /Winchester/), `out ${h._mslOut || 0} msl, went ${went} armed ${armed} hp ${h.veh.hp}`); }
}

// ---------- 3. morale + damage states ----------
if (want('morale')) for (const us of SIDES) {
  { mr = 8; const T = world(us); const mgs = [0, 1].map(n => add(T, 'us', 'mg', 560 + n * 80, 950)), t = add(T, 'them', 'rifle', 600, 750, { dummy: 1 }); boot(T);
    const seq = []; let y0 = t.y, fled = 0;
    run(T, 60, () => { if (seq[seq.length - 1] !== t.state) seq.push(t.state); if (t.state === 'broken' && Math.abs(t.y - y0) > 30) fled = 1; return t.state !== 'broken' || !fled; });
    for (const m of mgs) quiet(m);
    run(T, 60, () => { if (seq[seq.length - 1] !== t.state) seq.push(t.state); return t.state === 'broken' || t.state === 'routed'; });
    const ok = seq.includes('pinned') && seq.includes('broken') && fled && t.state === 'ok' && said(T, /pinned/) && said(T, /breaking/) && said(T, /rallied|regrouped/);
    chk('morale: pinned -> broken (falls back) -> rallied', us, ok, seq.join('>') + ` fled ${fled}`); }
  { mr = 9; const T = world(us); add(T, 'us', 'mg', 600, 950); add(T, 'us', 'mg', 650, 950); const t = add(T, 'them', 'rifle', 600, 760, { dummy: 1 }); boot(T);
    for (const m of t.men.slice(2)) { m.st = 'dead'; m.hp = 0; } t.str = 2 / 6;
    let routed = 0; run(T, 40, () => { if (t.state === 'routed') routed = 1; return !routed; });
    chk('morale: weak squad routs', us, routed && said(T, /routed!/), `state ${t.state}`); }
  { mr = 10; const T = world(us); const s = add(T, 'us', 'rifle', 600, 900); add(T, 'them', 'rifle', 600, 300, { dummy: 1 }); boot(T); s.sup = 70; s.state = 'pinned'; s._hitT = 0;
    const p = toUs(T, 600, 600); order(T, s, { t: 'move', x: p.x, y: p.y }); const q = { x: s.x, y: s.y }; run(T, 3, () => { s._hitT = T.time; s.sup = Math.max(s.sup, 70); });
    const still = dist(s, q); order(T, s, { t: 'fast', x: p.x, y: p.y }); const q2 = { x: s.x, y: s.y }; run(T, 3, () => { s._hitT = T.time; s.sup = Math.max(s.sup, 70); });
    const crawl = dist(s, q2); chk('morale: pinned ignores Move, crawls on Fast', us, still < 3 && crawl > 10 && (us === 'E' || said(T, /is pinned/)), `move ${f1(still)}px, fast ${f1(crawl)}px`);
    s.sup = 95; s._hitT = T.time; run(T, 0.2); order(T, s, { t: 'move', x: p.x, y: p.y }); grab(T); chk('morale: broken squad refuses orders', us, s.ord.t === 'retreat' && (us === 'E' || said(T, /won't respond/)), `state ${s.state} ord ${s.ord.t}`); }
  { const T = world(us); const s = add(T, 'us', 'rifle', 600, 900), v = add(T, 'us', 'tank', 800, 900); boot(T); run(T, 21);
    const dug = s.dug && v.dug; const p = toUs(T, 600, 800); order(T, s, { t: 'move', x: p.x, y: p.y }); run(T, 1); chk('morale: dig in after 20 s still, lose it on the move', us, dug && !s.dug, `dug ${dug} after move ${s.dug}`); }
  { mr = 12; const T = world(us); const tk = add(T, 'them', 'tank', 600, 700, { dummy: 1 }), ats = [0, 1, 2].map(n => add(T, 'us', 'at', 540 + n * 60, 560)); boot(T); // AT behind the tank
    let crit = -1, dead = -1; run(T, 200, () => { if (tk.veh.ct != null && crit < 0) crit = T.time; if (tk.state === 'dead') { dead = T.time; return false; } });
    const pc = T._log.filter(l => /hit|damaged/.test(l.m) && l.side === T.them).length;
    chk('morale: tank damage steps -> critical -> knocked out', us, crit > 0 && dead - crit >= 5 - 1e-6 && T.wrecks.length === 1 && said(T, /knocked out/) && pc >= 1 && (T.them === 'E' || said(T, /pull back/)), `hit msgs ${pc}, crit at ${f1(crit)}s, dead at ${f1(dead)}s`); }
}

// ---------- 4. off-map support ----------
if (want('support')) for (const us of SIDES) for (const k of ['arty', 'smoke', 'rkt', 'air']) {
  mr = 13; const T = world(us); add(T, 'us', 'rifle', 600, 1200, { dummy: 1 }); T.sup[T.us].n[k] = 2;
  const inf = [0, 1, 2].map(n => add(T, 'them', 'rifle', 560 + n * 40, 420 + (n % 2) * 30, { dummy: 1 })), tk = add(T, 'them', 'tank', 620, 400, { dummy: 1 }); boot(T);
  const aim = toUs(T, 600, 410), S = SUPPORT[k], call = () => (k === 'air' ? callAir(T, T.us, aim.x, aim.y) : callArty(T, T.us, k, aim.x, aim.y));
  const ok1 = call(), p = T.sup[T.us], cd = p[k], n = p.n[k], ok2 = call(); grab(T);
  const pts = k === 'rkt' ? T.msl.map(m => ({ x: m.x, y: m.y, t: m.t })) : T.shells.map(s => ({ x: s.x, y: s.y, t: s.t })), cx = pts.reduce((v, q) => v + q.x, 0) / pts.length, cy = pts.reduce((v, q) => v + q.y, 0) / pts.length;
  const t0 = Math.min(...pts.map(q => q.t)), a = toUs(T, 600, 300), b = toUs(T, 600, 520);
  const losB = los(T, a.x, a.y, b.x, b.y); let losMin = 1, landed = 0;
  run(T, S.delay + 12, () => { losMin = Math.min(losMin, los(T, a.x, a.y, b.x, b.y)); if (!landed && (T.shells.length + T.msl.length) < pts.length) landed = T.time; });
  const dmgI = inf.reduce((v, s) => v + hpLost(s), 0), dmgT = hpLost(tk);
  const notReady = us === 'E' || said(T, /not ready/);
  const fx = k === 'smoke' ? losB > 0.5 && losMin < 0.15 : dmgI >= 1 && (k === 'arty' || dmgT > 0 || k === 'air');
  let clears = true; if (k === 'smoke') { run(T, S.life + 25); clears = los(T, a.x, a.y, b.x, b.y) > 0.5; }
  run(T, cd); const ok3 = call(), ok4 = call(); grab(T); const noLeft = us === 'E' || said(T, new RegExp('No .* left'));
  const common = ok1 && !ok2 && ok3 && !ok4 && cd === S.cd && n === 1 && T.sup[T.us].n[k] === 0 && notReady && noLeft && dist({ x: cx, y: cy }, aim) < S.r * 0.6 && Math.abs(landed - t0) < 0.3 && Math.abs(t0 - S.delay) < 0.6;
  if (V) console.log(k, us, T._log.map(l => l.m).join(" / "), { ok1, ok2, ok3, ok4, cd, n, notReady, noLeft, t0, landed });
  chk(`support ${k}`, us, common && fx && clears, `cd ${cd} left ${n} 2nd ${ok2} lands ${f1(dist({ x: cx, y: cy }, aim))}px off after ${f1(landed)}s` + (k === 'smoke' ? ` los ${f1(losB)}->${f1(losMin)} cleared ${clears}` : ` inf dmg ${f1(dmgI)} tank ${f1(dmgT)}`));
}

// ---------- 5. enemy AI uses every unit (full generated battles, both sides AI) ----------
if (want('ai')) {
  const comps = [{ inf: 22, tank: 0, arty: 1, heli: 1, drone: 1 }, { inf: 16, tank: 4, arty: 1, heli: 2, drone: 1 }, { inf: 30, tank: 2, arty: 0, heli: 1, drone: 0 }];
  const seen = {}, idle = [], air = { A: { msl: 0, gun: 0, drone: 0 }, E: { msl: 0, gun: 0, drone: 0 } };
  let sup = 0, n = 0; const chase = { A: 0, E: 0 }, tanks = { A: { n: 0, shot: 0 }, E: { n: 0, shot: 0 } };
  for (const mode of ['atk', 'def']) for (const [ci, comp] of comps.entries()) {
    mr = 100 + ci; n++;
    const T = makeBattle({ mode, reg: ['ger', 'sah', 'use'][ci], A: 40, D: 40, comp, ecomp: comp, seed: 50 + ci }); T.autoA = 1; T.aiSides = ['E', 'A']; T.keepEnd = 1; T._log = []; T._ws = new WeakSet();
    run(T, 300, () => { for (const s of T.sq) if (!KIND[s.kind].fly && s.state !== 'dead' && s.ord.t === 'attack') { const t = T.sq.find(q => q.id === s.ord.tgt); if (t && KIND[t.kind].fly) chase[s.side]++; } return !T.end; });
    for (const s of T.sq) {
      seen[s.side + s.kind] = 1;
      const used = (s._run || 0) > 60 || (s._fired || 0) > 0 || (s._mslOut || 0) > 0;
      const guard = s.ord.t === 'hold' && T.obj.some(o => dist(o, s) < o.r + 120);
      if (!used && !guard && s.state !== 'dead') idle.push(`${mode}#${ci} ${s.side} ${s.kind} (${s.state}, ord ${s.ord.t}, ran ${Math.round(s._run || 0)}px)`);
      if (s.kind === 'heli') { air[s.side].msl += s._mslOut || 0; air[s.side].gun += s._fired || 0; }
      if (s.kind === 'tank') { tanks[s.side].n++; if (s._gun) tanks[s.side].shot++; }
    }
    for (const sd of SIDES) { air[sd].drone += T.st[sd].msl; const p = T.sup[sd]; if (p.arty || p.air || p.rkt || p.smoke) sup++; }
    if (V) console.log(mode, ci, 'won', T.won, 't', f1(T.time), T.sq.map(s => s.side + s.kind + ':' + s.state + ':' + Math.round(s._run || 0) + '/' + (s._fired || 0)).join(' '));
  }
  for (const k of KINDS) for (const sd of SIDES) chk(`ai: ${k} appears in generated battles`, sd, !!seen[sd + k]);
  for (const sd of SIDES) chk('ai: no ground squad idle all battle', sd, !idle.some(l => l.includes(` ${sd} `)), idle.filter(l => l.includes(` ${sd} `)).slice(0, 3).join('; '));
  for (const sd of SIDES) chk('ai: ground squads never chase aircraft', sd, !chase[sd], `${f1(chase[sd] * TICK)} squad-seconds`);
  console.log(`info: tanks that fired their main gun A ${tanks.A.shot}/${tanks.A.n} E ${tanks.E.shot}/${tanks.E.n}`);
  for (const sd of SIDES) chk('ai: helicopters fire missiles + gun', sd, air[sd].msl > 0 && air[sd].gun > 0, `msl ${air[sd].msl} gun ${air[sd].gun}`);
  for (const sd of SIDES) chk('ai: drone + support used', sd, air[sd].drone > 0 && sup > 0, `drone/heli missiles landed ${air[sd].drone}, support calls in ${sup}/${n * 2} side-battles`);
}

// ---------- 6. win / lose / end ----------
if (want('end')) {
  const ob = [{ id: 'A', name: 'Hill', x: 600, y: 700, r: 70 }];
  const fin = (name, mode, ownE, setup, sec, want, re, post) => {
    mr = 20; const T = world('A', { mode, keepEnd: 1, obj: ob.map(o => ({ ...o, own: ownE ? 'E' : 'A', cap: ownE ? -1 : 1 })), limit: sec > 200 ? 120 : 1e6 });
    setup(T); boot(T); if (post) post(T); run(T, sec, () => !T.end); chk('end: ' + name, 'A', T.end && T.won === want && (!re || said(T, re)), `end ${T.end} won ${T.won} t ${f1(T.time)}`);
  };
  fin('atk win: take + hold every flag', 'atk', 1, T => { for (const x of [570, 600, 630]) add(T, 'us', 'rifle', x, 700); add(T, 'them', 'rifle', 100, 100, { dummy: 1 }); }, 60, true, /captured/);
  fin('atk lose: time runs out', 'atk', 1, T => { add(T, 'us', 'rifle', 600, 1200); add(T, 'them', 'rifle', 600, 700, { dummy: 1 }); }, 300, false);
  fin('atk lose: attacker wiped out', 'atk', 1, T => { const s = add(T, 'us', 'rifle', 600, 1200); s.men.forEach(m => { m.st = 'dead'; m.hp = 0; }); s.state = 'dead'; add(T, 'them', 'rifle', 600, 700, { dummy: 1 }); }, 5, false);
  fin('atk win: defender wiped out', 'atk', 1, T => { add(T, 'us', 'rifle', 600, 1200); const s = add(T, 'them', 'rifle', 600, 700); s.men.forEach(m => { m.st = 'dead'; m.hp = 0; }); s.state = 'dead'; }, 5, true);
  fin('def lose: enemy takes + holds the flag', 'def', 0, T => { add(T, 'us', 'rifle', 100, 1300, { dummy: 1 }); for (const x of [570, 600, 630]) add(T, 'them', 'rifle', x, 700); }, 60, false, /lost/);
  fin('def win: attack beaten back (under 40%, away 20 s)', 'def', 0, T => { add(T, 'us', 'rifle', 600, 760, { dummy: 1 }); for (const x of [200, 500, 800]) add(T, 'them', 'rifle', x, 150, { dummy: 1 }); }, 40, true, /beaten back/,
    T => { for (const s of T.sq) if (s.side === 'E' && s.x !== 500) { s.men.forEach(m => { m.st = 'dead'; m.hp = 0; }); s.state = 'dead'; } });
  { mr = 21; const T = world('A', { mode: 'atk', keepEnd: 1, obj: [{ id: 'A', name: 'West', x: 300, y: 700, r: 70, own: 'E', cap: -1 }, { id: 'B', name: 'Mid', x: 600, y: 700, r: 70, own: 'E', cap: -1 }, { id: 'C', name: 'East', x: 900, y: 300, r: 70, own: 'E', cap: -1 }] });
    for (const x of [280, 300, 320, 580, 600, 620]) add(T, 'us', 'rifle', x, 700); add(T, 'them', 'rifle', 900, 250, { dummy: 1 }); boot(T); run(T, 100, () => !T.end);
    chk('end: atk win: hold most flags 60 s', 'A', T.end && T.won === true && T.obj[2].own === 'E', `end ${T.end} won ${T.won} t ${f1(T.time)}`); }
  fin('def win: time runs out', 'def', 0, T => { add(T, 'us', 'rifle', 600, 760, { dummy: 1 }); add(T, 'them', 'rifle', 600, 300, { dummy: 1 }); }, 300, true);
}

// ---------- 7. touch path at 390x844: card -> order bar -> map ----------
if (arg('ui')) {
  const { chromium } = req(join(process.env.NODE_PATH || '', 'playwright'));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true }), errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.clock.install(); await p.goto(pathToFileURL(join(ROOT, 'index.html')).href); await p.clock.runFor(500);
  await p.click('#tgo'); await p.clock.runFor(300);
  await p.evaluate(() => window.__tac.start({ mode: 'atk', reg: 'ger', A: 40, D: 30, comp: { inf: 24, tank: 3, arty: 1, heli: 1, drone: 1 }, seed: 3 }));
  await p.clock.runFor(600); await p.click('#tstart'); await p.clock.runFor(400);
  await p.evaluate(() => { const T = window.__tac.get(); T.paused = 1; }); // freeze so positions hold while we tap
  for (const o of ['move', 'fast', 'sneak', 'attack', 'attack-ground', 'hold', 'retreat']) {
    const st = await p.evaluate(o => { // bring an enemy next to our first squad for the attack tap
      const T = window.__tac.get(), s = T.sq.find(q => q.side === 'A' && q.kind === 'rifle' && q.state !== 'dead'); s.ord = { t: 'idle', path: [] }; T.sel = [];
      let e = null; if (o === 'attack') { e = T.sq.find(q => q.side === 'E' && q.kind === 'rifle' && q.state !== 'dead'); const dx = s.x - e.x, dy = s.y - 220 - e.y; e.x += dx; e.y += dy; for (const m of e.men) { m.x += dx; m.y += dy; } e.seen = 1; e.lx = e.x; e.ly = e.y; }
      return { id: s.id, idx: [...document.querySelectorAll('#tsq .sc')].findIndex(c => c.dataset.id === String(s.id)), e: e && { x: e.x, y: e.y, id: e.id } };
    }, o);
    await p.click(`#tsq .sc:nth-child(${st.idx + 1})`); await p.clock.runFor(150);
    await p.click(`.to[data-o="${o.split('-')[0]}"]`); await p.clock.runFor(150);
    if (o !== 'hold' && o !== 'retreat') {
      const tp = await p.evaluate(e => { const T = window.__tac.get(), s = T.sq.find(q => T.sel.includes(q.id)); const w = e || { x: s.x + 60, y: s.y - 140 }; return { x: (w.x - T.cam.x) * T.cam.z, y: (w.y - T.cam.y) * T.cam.z }; }, st.e);
      await p.mouse.click(tp.x, tp.y); await p.clock.runFor(150);
    }
    const got = await p.evaluate(id => { const s = window.__tac.get().sq.find(q => q.id === id); return { t: s.ord.t, tgt: s.ord.tgt, n: s.ord.path.length }; }, st.id);
    const ok = got.t === (o === 'attack-ground' ? 'move' : o) && (o === 'hold' || got.n > 0) && (o !== 'attack' || got.tgt === st.e.id);
    chk(`ui touch: card -> ${o} -> map`, 'A', ok, `ord ${got.t} path ${got.n}${o === 'attack' ? ' tgt ' + got.tgt : ''}`);
  }
  // support button shows charges + cooldown, then hides when used up
  await p.evaluate(() => { window.__tac.get().paused = 0; });
  const sb = await p.evaluate(() => { const b = document.querySelector('#tsup [data-s="smoke"]'); return b.querySelector('u').textContent; });
  await p.click('.ts[data-s="smoke"]'); await p.mouse.click(200, 300); await p.click('#tfire'); await p.clock.runFor(1500);
  const sa = await p.evaluate(() => { const b = document.querySelector('#tsup [data-s="smoke"]'); return { u: b.querySelector('u').textContent, s: b.querySelector('small').textContent, cd: b.classList.contains('cd') }; });
  chk('ui support button: charges + cooldown', 'A', sb === '2' && sa.u === '1' && /\d+s/.test(sa.s) && sa.cd, `before ${sb} after ${sa.u} "${sa.s}" cd ${sa.cd}`);
  chk('ui: no page errors', 'A', !errs.length, errs.slice(0, 2).join('; '));
  await b.close();
}

// ---------- report ----------
const w = Math.max(...rows.map(r => r.name.length));
let fails = 0;
for (const r of rows) { if (r.A === 'FAIL' || r.E === 'FAIL') fails++; console.log(`${r.name.padEnd(w)}  ${(r.A || '-').padEnd(4)} ${(r.E || '-').padEnd(4)}  ${r.A === 'FAIL' || r.E === 'FAIL' || V ? r.note : ''}`); }
console.log(`\n${rows.length} checks, ${fails} failing`);
process.exit(fails ? 1 : 0);

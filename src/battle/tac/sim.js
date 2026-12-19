// Command battle simulation: fixed-step squad tactics (movement, spotting, fire, suppression/morale, armor, support, objectives).
// Pure logic. Private per-squad scratch lives in underscore fields (_K kind, _t target, _idx, ...); render/hud should ignore them.
import { CS, TR, TERR, KIND, SUPPORT, MORALE, TICK, AA, rnd, alive, terr } from './model.js';
import { passable, coverAt, los, findPath } from './geo.js';

const TAU = Math.PI * 2, other = s => (s === 'A' ? 'E' : 'A');
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
let R = Math.random;
const gauss = () => (R() + R() + R() - 1.5) * 1.15;

function msg(T, t, side, x, y) { T.msgs.push({ t, side, x, y, life: 3 }); if (T.msgs.length > 6) T.msgs.shift(); }
function fx(T, k, x, y, x2, y2, s, life) { if (T.fx.length < 300) T.fx.push({ k, x, y, x2, y2, s, life, l0: life }); }
const byId = (T, id) => { if (id == null) return null; for (const s of T.sq) if (s.id === id) return s; return null; };
const hAt = (T, x, y) => { if (!T.h) return 0; const i = Math.floor(x / CS), j = Math.floor(y / CS); return i < 0 || j < 0 || i >= T.gw || j >= T.gh ? 0 : T.h[j * T.gw + i]; };
const spotted = (s, bySide) => (bySide === 'A' ? s.seen : s.seenE);
// can squad s hurt e at all? (aircraft: needs an AA value, mortars can't, drones only by AT/heli/IFV; armour: needs penetration)
const canHit = (s, e) => (e._K.fly ? !!AA[s.kind] && !s._K.indirect && (e.kind !== 'drone' || s.kind === 'at' || s.kind === 'heli' || s.kind === 'ifv') : !e._K.veh || s._K.at > 0);
// path for an order: air units fly straight, ground units path-find
const fp = (T, s, x, y) => (s._K.fly ? [[clamp(x, 10, T.W - 10), clamp(y, 10, T.H - 10)]] : findPath(T, s.x, s.y, x, y, s._K.veh));
const ST0 = () => ({ arty: 0, mortar: 0, rkt: 0, msl: 0, air: 0 });
// who did it, for callouts: a squad (its name) or a plain label ('artillery')
const by = src => (!src ? '' : ' by ' + (typeof src === 'string' ? src : src.name));
const SN = { arty: 'Artillery', smoke: 'Smoke', air: 'Air strike', rkt: 'Rockets' };
// dig-in: defenders start dug in, anyone who holds still DIG s digs in; moving loses it. Dug-in men count as in good cover
// even on open ground against fire from their front (k = share of exposure left) and partly against blasts; they are harder to
// spot and suppress. Dug-in vehicles sit hull-down. Fire from the flank ignores the foxholes: flanking pays.
const DIG = 20, cov = (T, s, x, y, k) => { const c = coverAt(T, x, y); return k < 1 ? 1 - (1 - c) * k : c; };
const digK = (t, sx, sy) => (t.dug && Math.abs(wrap(Math.atan2(sy - t.y, sx - t.x) - t.a)) < 1.75 ? 0.55 : 1); // front arc only
// vehicles: the last hp is a CRIT s warning ("pull back") before the vehicle can be destroyed
const CRIT = 5;
const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const TN = { [TR.TREES]: 'the treeline', [TR.BUILD]: 'the buildings', [TR.RUBBLE]: 'the ruins', [TR.HEDGE]: 'the hedgerow', [TR.WALL]: 'the walls', [TR.FIELD]: 'the fields', [TR.CRATER]: 'the craters', [TR.TRENCH]: 'the trenches' };
function from(T, s, t) { // "Kornet Team to the north" / "the treeline to the north-east"
  const d = DIRS[(Math.round(Math.atan2(s.y - t.y, s.x - t.x) / (Math.PI / 4)) + 8) % 8], w = TN[terr(T, s.x, s.y)];
  return (s.side === 'E' ? s.seen : s.seenE) ? `${s.name} to the ${d}` : w ? `${w} to the ${d}` : `the ${d}`;
}

// ---------- init ----------
function initSq(T, s) {
  const K = s._K = KIND[s.kind];
  s.sup ??= 0; s.state ||= 'ok'; s.ammo ??= 1; s.vet ??= 0; s.str ??= 1; s.a ??= s.side === 'A' ? -Math.PI / 2 : Math.PI / 2;
  s.ord ||= { t: 'idle', path: [] }; s.ord.path ||= [];
  s.seen ??= 0; s.seenE ??= 0; s.lx ??= s.x; s.ly ??= s.y; s.lxE ??= s.x; s.lyE ??= s.y;
  s._pi = 0; s._halt = 0; s._ft = -99; s._hitT = -99; s._mv = 0; s._rp = -99; s._cd = R() * 2; s._mt = -99; s._shots = 0; s._t = null; s._ct = null; s._lag = 0;
  if (K.veh) {
    const v = s.veh ||= { x: s.x, y: s.y, a: s.a };
    v.a ??= s.a; v.ta ??= v.a; v.hp ??= K.hp; v.cd ??= R() * 2; v.fire ||= 0; v.mcd = 0;
    s.men ||= []; s.n0 = 1; s.x = v.x; s.y = v.y;
    if (K.fly) { s.msl ??= K.msl || 0; s.mt ??= 4 + R() * 4; s.rr ??= null; s.rt ??= 0; s.oc ??= null; s.hx ??= s.x; s.hy ??= s.y; }
  } else {
    if (!s.men || !s.men.length) s.men = Array.from({ length: K.men }, () => ({ x: s.x + (R() - 0.5) * 30, y: s.y + (R() - 0.5) * 30 }));
    s.n0 = s.men.length;
    s.men.forEach((m, k) => {
      m.hp ??= 1; m.st ||= 'ok'; m.cd ??= R() * 2; m.fire ||= 0; m.a ??= s.a;
      m.ox = ((k % 3) - 1) * 17 + (R() - 0.5) * 8; m.oy = ((k / 3 | 0) - 0.5) * 15 + (R() - 0.5) * 8; m.gx = m.x; m.gy = m.y;
    });
  }
}
function init(T) {
  T._i = 1; T._acc = 0; T._rng = rnd((T.seed | 0) || 7); R = T._rng;
  T.time ||= 0; T.limit ||= 480; T.speed ||= 1; T.fx ||= []; T.msgs ||= []; T.shells ||= []; T.wrecks ||= []; T.craters ||= []; T.obj ||= [];
  T.kills ||= { A: 0, E: 0 }; T.msl ||= []; T.st ||= { A: ST0(), E: ST0() }; T.lost ||= { A: 0, E: 0 }; T.won ??= null; T.end ||= 0;
  if (!T.sm) T.sm = new Float32Array(T.gw * T.gh);
  T.sup ||= {};
  for (const sd of ['A', 'E']) { const p = T.sup[sd] ||= {}; p.arty ||= 0; p.smoke ||= 0; p.air ||= 0; p.rkt ||= 0; p.n ||= { arty: 2, smoke: 2, air: 1 }; p.n.rkt ??= 0; }
  for (const s of T.sq) initSq(T, s);
  T._s0 = { A: sideStr(T, 'A') || 1, E: sideStr(T, 'E') || 1 };
  T.start ||= { A: T._s0.A, E: T._s0.E };
  T._hold = 0; T._vt = 0; T._smT = 0; T._fr = { A: 1, E: 1 };
}
function sqStr(s) {
  if (s._K.veh) return s.state === 'dead' ? 0 : Math.max(0, s.veh.hp) / s._K.hp;
  let h = 0; for (const m of s.men) if (m.st !== 'dead') h += m.st === 'ok' ? 1 : 0.5; return h / s.n0;
}
function sideStr(T, sd) { let t = 0; for (const s of T.sq) if (s.side === sd && !s._K.fly) t += sqStr(s) * (s._K.veh ? 4 : s.n0); return t; }

// ---------- public ----------
export function step(T, dt) {
  if (!T._i) init(T);
  R = T._rng;
  if (T.paused) return;
  T._acc += Math.min(dt, 0.25) * (T.speed || 1);
  let n = 0;
  while (T._acc >= TICK && n++ < 12) { T._acc -= TICK; tick(T, TICK); }
  if (n >= 12) T._acc = 0;
}

export function order(T, who, ord) {
  if (!T._i) init(T);
  R = T._rng;
  const list = (Array.isArray(who) ? who : [who]).map(w => (w && typeof w === 'object' ? w : byId(T, w))).filter(s => s && alive(s));
  const n = list.length; let k = 0, any = false;
  // a move onto (or next to) a flag ends inside its capture ring: a point at or past the edge is pulled in, a group closes up instead of fanning out past it
  const ob = ord.x != null && ord.t !== 'attack' && ord.t !== 'retreat' ? T.obj.find(o => Math.hypot(ord.x - o.x, ord.y - o.y) < o.r + 40) : null;
  let ox = ord.x, oy = ord.y, sr = 26 + 5 * n;
  if (ob) { const d = Math.hypot(ord.x - ob.x, ord.y - ob.y), m = ob.r * (n > 1 ? 0.3 : 0.75), q = d > m ? m / d : 1; ox = ob.x + (ord.x - ob.x) * q; oy = ob.y + (ord.y - ob.y) * q; sr = Math.min(sr, ob.r * 0.5); }
  for (const s of list) {
    if (s.state === 'broken' || s.state === 'routed') { if (s.side === 'A') msg(T, `${s.name} won't respond — ${s.state}!`, s.side, s.x, s.y); continue; }
    if (s._K.fly && s.rr && (s.rr === 'arm' || !(s.msl > 0))) { msg(T, `${s.name} is rearming`, s.side, s.x, s.y); continue; }
    let t = ord.t || 'move';
    const tg0 = t === 'attack' && s.kind !== 'drone' && byId(T, ord.tgt);
    if (tg0 && !canHit(s, tg0)) { if (s.side === 'A') msg(T, `${s.name} can't hurt ${tg0.name}`, s.side, s.x, s.y); k++; continue; }
    if (t === 'attack' && !tg0 && s.kind !== 'drone' && ord.x != null) t = 'move'; // Attack on open ground = advance there, firing on the way
    if (s.state === 'pinned' && s.side === 'A' && t !== 'retreat' && t !== 'fast' && t !== 'hold') msg(T, `${s.name} is pinned: use Fast or Retreat to pull them out`, s.side, s.x, s.y);
    let x = ox, y = oy;
    if (s.kind === 'drone') { // drone: every order just moves its orbit (attack = orbit the target, retreat = orbit home)
      const tg = t === 'attack' && byId(T, ord.tgt);
      if (tg) { x = tg.x; y = tg.y; } else if (t === 'retreat') { x = s.hx; y = s.hy; }
      if (x == null) { k++; continue; }
      s.oc = { x: clamp(x, 10, T.W - 10), y: clamp(y, 10, T.H - 10) }; s.ord = { t: 'move', x: s.oc.x, y: s.oc.y, tgt: null, path: [] }; any = true; k++; continue;
    }
    if (s.kind === 'heli' && s.rr === 'go' && t !== 'retreat') s.rr = null; // called back off a voluntary rearm run
    if (s.kind === 'heli' && t === 'retreat') { s.rr = 'go'; s.ord = { t: 'retreat', x: s.hx, y: s.hy, tgt: null, path: [] }; any = true; k++; msg(T, `${s.name} returning to rearm`, s.side, s.x, s.y); continue; }
    if (n > 1 && x != null && t !== 'attack' && k) { const a = (k / n) * TAU; x += Math.cos(a) * sr; y += Math.sin(a) * sr; }
    k++;
    const o = s.ord = { t, x, y, tgt: ord.tgt ?? null, path: [] };
    s._pi = 0; s._halt = 0; s._rp = T.time; any = true;
    if (t === 'attack') {
      const tg = byId(T, ord.tgt);
      if (!tg || !alive(tg)) { o.t = 'idle'; continue; }
      const see = spotted(tg, s.side); o.x = see ? tg.x : s.side === 'A' ? tg.lx : tg.lxE; o.y = see ? tg.y : s.side === 'A' ? tg.ly : tg.lyE;
      o.path = fp(T, s, o.x, o.y);
    } else if (t === 'retreat') { o.path = x != null && s.side !== 'A' ? fp(T, s, x, y) : retreatPath(T, s); } // AI picks its own rally point
    else if (t !== 'idle' && t !== 'hold' && x != null) o.path = fp(T, s, x, y);
  }
  return any;
}

// why a support call can't go out now ('' = ready)
export function supWhy(T, side, kind) {
  const p = T.sup && T.sup[side];
  if (!p || !SUPPORT[kind]) return 'No support';
  if (!(p.n[kind] > 0)) return `No ${SN[kind].toLowerCase()} left`;
  return p[kind] > 0 ? `${SN[kind]} not ready: ${Math.ceil(p[kind])}s` : '';
}
const supOk = (T, side, kind) => { const w = supWhy(T, side, kind); if (w && side === 'A' && !T.end) msg(T, w, 'N'); return !w; };
export function callArty(T, side, kind, x, y) {
  if (!T._i) init(T);
  R = T._rng;
  const p = T.sup[side], S = SUPPORT[kind];
  if (T.end || !p || !S || kind === 'air' || !supOk(T, side, kind)) return false;
  p[kind] = S.cd; p.n[kind]--;
  if (kind === 'rkt') { // rocket artillery: no ranging, fast tight salvo streaking in from the own map edge
    const ey = side === 'A' ? y + 1100 : y - 1100;
    for (let k = 0; k < S.rounds; k++) { const t = S.delay + k * 0.2 + R() * 0.1; T.msl.push({ side, kind: 'rocket', x: x + gauss() * S.r * 0.45, y: y + gauss() * S.r * 0.45, sx: x + (R() - 0.5) * 260, sy: ey, t, t0: t, sv: T.time }); }
    msg(T, side === 'A' ? 'Rockets inbound' : 'Incoming rockets!', side, x, y);
    return true;
  }
  if (kind === 'arty') {
    for (let i = 0; i < S.rangeShots; i++) { const sc = S.r * (1.8 - 1.2 * i / S.rangeShots); T.shells.push({ side, kind: 'ranging', x: x + gauss() * sc, y: y + gauss() * sc, t: S.delay + i * 1.8 }); }
    const t0 = S.delay + S.rangeShots * 1.8 + 1;
    for (let k = 0; k < S.rounds; k++) T.shells.push({ side, kind: 'he', x: x + gauss() * S.r * 0.6, y: y + gauss() * S.r * 0.6, t: t0 + k * 0.45 + R() * 0.3 });
    msg(T, side === 'A' ? 'Artillery on the way' : 'Enemy ranging fire! Clear the red zone!', side, x, y);
  } else {
    for (let k = 0; k < 5; k++) T.shells.push({ side, kind: 'smoke', x: x + gauss() * S.r * 0.5, y: y + gauss() * S.r * 0.5, t: S.delay + k * 0.25 });
    msg(T, side === 'A' ? 'Smoke rounds out' : 'Enemy smoke', side, x, y);
  }
  return true;
}

export function callAir(T, side, x, y) {
  if (!T._i) init(T);
  R = T._rng;
  const p = T.sup[side], S = SUPPORT.air;
  if (T.end || !p || !supOk(T, side, 'air')) return false;
  p.air = S.cd; p.n.air--;
  const dir = side === 'A' ? -1 : 1, L = S.r * 1.8;
  for (let k = 0; k < 9; k++) T.shells.push({ side, kind: 'bomb', x: x + gauss() * 10, y: y - dir * L / 2 + dir * L * k / 8, t: S.delay + k * 0.09 });
  fx(T, 'plane', x, y - dir * 900, x, y + dir * 900, 1, S.delay * 2);
  msg(T, side === 'A' ? 'Air strike inbound' : 'Enemy aircraft!', side, x, y);
  return true;
}

export function result(T) {
  if (!T._i) init(T);
  const hp = clamp(sideStr(T, 'A') / T._s0.A, 0, 1), objA = T.obj.filter(o => o.own === 'A').length;
  return { won: T.won === true, hp, kills: T.kills.A, stat: `Objectives ${objA}/${T.obj.length} · ${T.kills.A} kills · ${T.lost.A} squads lost` };
}

// armor check (exported for tests): does a round with penetration `at`, fired from (sx,sy), get through tgt's armor?
export function penetrates(tgt, at, sx, sy) { return at * (0.65 + R() * 0.7) > KIND[tgt.kind].arm[face(tgt, sx, sy)]; }
// which armour face a round from (sx,sy) strikes: 'f' | 's' | 'r'
function face(tgt, sx, sy) { const v = tgt.veh, rel = Math.abs(wrap(Math.atan2(sy - v.y, sx - v.x) - v.a)); return rel < 0.8 ? 'f' : rel > 2.35 ? 'r' : 's'; }

// ---------- tick ----------
function tick(T, dt) {
  T.time += dt; T._pfb = 2; // max repaths per tick
  for (const sd of ['A', 'E']) { const p = T.sup[sd]; p.arty = Math.max(0, p.arty - dt); p.smoke = Math.max(0, p.smoke - dt); p.air = Math.max(0, p.air - dt); p.rkt = Math.max(0, (p.rkt || 0) - dt); }
  if ((T._vt -= dt) <= 0) { T._vt = 0.3; vision(T); }
  for (const s of T.sq) {
    if (!s._K) initSq(T, s);
    if (s.state === 'dead') continue;
    if (!s._K.veh) morale(T, s, dt);
    move(T, s, dt);
    fire(T, s, dt);
  }
  shells(T, dt); missiles(T, dt);
  if (T._smk && (T._smT -= dt) <= 0) {
    T._smT = 0.5; let any = 0; const sm = T.sm, d = 0.5 * 1.3 / SUPPORT.smoke.life;
    for (let k = 0; k < sm.length; k++) if (sm[k] > 0) { sm[k] -= d; if (sm[k] < 0) sm[k] = 0; else any = 1; }
    T._smk = any;
  }
  age(T.fx, dt); age(T.msgs, dt);
  if (T.wave && !T.end && (T.obj.some(o => o.own === 'A') || T.time >= 150)) { // the defender's reserve arrives (scenario.js wave)
    const W = T.wave.sq; T.wave = null;
    for (const s of W) { T.sq.push(s); initSq(T, s); T._s0.E += sqStr(s) * (s._K.veh ? 4 : s.n0); }
    msg(T, 'Enemy reinforcements arriving from the north', 'E', W[0].x, W[0].y + 60);
  }
  if (!T.end) { objectives(T, dt); victory(T, dt); }
}
function age(a, dt) { let w = 0; for (let r = 0; r < a.length; r++) { const f = a[r]; f.life -= dt; if (f.life > 0) a[w++] = f; } a.length = w; }

// ---------- spotting + targeting (every 0.3 s, per squad pair) ----------
function spotR(T, ob, tg) {
  let r = 480 * (1 + hAt(T, ob.x, ob.y) * 0.6);
  const ot = tg.ord.t;
  if (ot === 'sneak') r *= 0.5; else if (ot === 'fast' && tg._mv) r *= 1.25;
  if (tg.kind === 'drone') r *= 0.45; else if (tg._K.veh) r *= 1.5; else if (!tg._mv && (tg.dug || coverAt(T, tg.x, tg.y) > 0.3)) r *= tg.dug && coverAt(T, tg.x, tg.y) <= 0.3 ? 0.85 : 0.7;
  if (T.time - tg._ft < 3) r *= 1.8;
  if (ob._K.veh && !ob._K.fly) r *= 0.8;
  return r;
}
function vision(T) {
  const S = T.sq, n = S.length;
  if (!T._vis || T._vis.length !== n * n) T._vis = new Float32Array(n * n);
  const vis = T._vis; vis.fill(0);
  for (let i = 0; i < n; i++) { S[i]._idx = i; S[i]._sp = 0; }
  for (let i = 0; i < n; i++) {
    const a = S[i]; if (a.state === 'dead') continue;
    for (let j = i + 1; j < n; j++) {
      const b = S[j]; if (b.side === a.side || b.state === 'dead') continue;
      const v = a._K.fly || b._K.fly ? 1 : los(T, a.x, a.y, b.x, b.y); // altitude sees over everything
      vis[i * n + j] = vis[j * n + i] = v;
      if (v > 0.15) {
        const d = Math.hypot(a.x - b.x, a.y - b.y), q = Math.sqrt(v);
        if (d < spotR(T, a, b) * q) b._sp = 1;
        if (d < spotR(T, b, a) * q) a._sp = 1;
      }
    }
  }
  for (const d of S) { // drones reveal everything around their orbit
    if (d.kind !== 'drone' || d.state === 'dead') continue; const c = d.oc || d, r2 = d._K.eye * d._K.eye;
    for (const e of S) if (e.side !== d.side && e.state !== 'dead' && (e.x - c.x) ** 2 + (e.y - c.y) ** 2 < r2) e._sp = 1;
  }
  for (const s of S) {
    if (s.side === 'E' && s._sp && !s._spd && s._K.veh && s.state !== 'dead') { s._spd = 1; msg(T, `Enemy ${s.kind === 'heli' ? 'attack helicopter' : s.kind === 'drone' ? 'drone' : 'armour'} spotted: ${s.name}`, 'E', s.x, s.y); }
    if (s.side === 'E') { s.seen = s.state === 'dead' ? 0 : s._sp; if (s.seen) { s.lx = s.x; s.ly = s.y; } }
    else { s.seenE = s.state === 'dead' ? 0 : s._sp; if (s.seenE) { s.lxE = s.x; s.lyE = s.y; } }
  }
  let fA = 0, fE = 0;
  for (const s of S) { s.str = sqStr(s); if (s.state !== 'dead') pick(T, s); }
  fA = sideStr(T, 'A') / T._s0.A; fE = sideStr(T, 'E') / T._s0.E; T._fr.A = fA; T._fr.E = fE;
}
function pick(T, s) {
  const K = s._K, n = T.sq.length;
  s._t = null; s.tgt = null; s._ct = null;
  if (s.state === 'broken' || s.state === 'routed') return;
  const rng = (K.fly && s.msl > 0 ? K.mslRng : K.rng) * (1 + hAt(T, s.x, s.y) * 0.3), o = s.ord, recent = T.time - s._hitT < 3;
  let best = null, bs = -1e9;
  if (o.t === 'attack') {
    const f = byId(T, o.tgt);
    const fd = f && Math.hypot(f.x - s.x, f.y - s.y);
    if (f && alive(f) && spotted(f, s.side) && fd < rng && (K.indirect ? fd >= K.minRng : T._vis[s._idx * n + f._idx] > 0.15) && canHit(s, f)) best = f;
  }
  if (!best) for (const e of T.sq) {
    if (e.side === s.side || e.state === 'dead' || !spotted(e, s.side)) continue;
    if (!K.indirect && T._vis[s._idx * n + e._idx] < 0.15) continue;
    const d = Math.hypot(e.x - s.x, e.y - s.y);
    if (d > rng || (K.indirect && d < K.minRng)) continue;
    const ev = e._K.veh;
    if (e._K.fly) { if (K.indirect || K.veh && !K.fly && s.kind !== 'ifv' || !AA[s.kind] || (e.kind === 'drone' && s.kind !== 'at' && s.kind !== 'heli' && s.kind !== 'ifv')) continue; }
    else if (ev && (!K.at || (K.fly && !(s.msl > 0)))) continue;
    if (o.t === 'hold' && d > rng * 0.6 && !recent) continue;
    if (o.t === 'sneak' && d > 150 && !recent) continue;
    let sc = 1 - d / rng + R() * 0.1;
    if (ev) sc += K.at >= 5 && (e._K.fly || K.at * 1.35 > KIND[e.kind].arm[face(e, s.x, s.y)]) ? 1.5 : -0.8; else if (K.at >= 9 && !K.veh) sc -= 0.6; // armour it can't penetrate from here: not worth the rounds
    if (e.kind === 'mg') sc += 0.3;
    if (e.state === 'broken' || e.state === 'routed') sc -= 0.4;
    if (e === s._lt) sc += 0.3;
    if (sc > bs) { bs = sc; best = e; }
  }
  s._t = s._lt = best; s.tgt = best ? best.id : null;
  if (K.mg) { // tank coax: nearest visible infantry
    let bd = 330;
    for (const e of T.sq) {
      if (e.side === s.side || e.state === 'dead' || (e._K.veh && e.kind !== 'heli') || !spotted(e, s.side) || T._vis[s._idx * n + e._idx] < 0.15) continue;
      const d = Math.hypot(e.x - s.x, e.y - s.y); if (d < bd) { bd = d; s._ct = e; }
    }
  }
}

// ---------- morale ----------
function addSup(T, s, v) {
  if (s.state === 'dead') return;
  s._hitT = T.time;
  if (s._K.veh) { s.sup = Math.min(40, s.sup + v * 0.1); return; }
  s.sup = Math.min(100, s.sup + v * 0.24 * (s.sup >= MORALE.pin ? 0.5 : 1) * (1 - 0.08 * s.vet) * (s.dug ? 0.8 : 1));
}
// back toward the own deployment zone; lim = fall back at most that far (broken squads rally near the fight, not at the map edge)
function retreatPath(T, s, lim) {
  const z = T.dz && T.dz[s.side];
  let x = z ? z.x + z.w / 2 : s.x, y = z ? z.y + z.h / 2 : (s.side === 'A' ? T.H - 40 : 40);
  const d = Math.hypot(x - s.x, y - s.y); if (lim && d > lim) { x = s.x + (x - s.x) * lim / d; y = s.y + (y - s.y) * lim / d; }
  return findPath(T, s.x, s.y, x + (R() - 0.5) * 60, y + (R() - 0.5) * 30, s._K.veh);
}
function morale(T, s, dt) {
  const st = s.state;
  if (T.time - s._hitT > 1.5) s.sup = Math.max(0, s.sup - MORALE.rec * (1 + 0.25 * s.vet) * dt);
  else s.sup = Math.max(0, s.sup - 1.5 * dt);
  if (st === 'routed') { if (s.str >= 0.25 && s.sup < 10 && T.time - s._hitT > 10) { s.state = 'ok'; s.ord = { t: 'idle', path: [] }; s._halt = 0; msg(T, `${s.name} regrouped${s.side === 'A' ? ': ready for orders' : ''}`, s.side, s.x, s.y); } return; }
  if (st === 'broken') {
    if (s.sup < 25 && T.time - s._hitT > 4) { s.state = 'ok'; s.ord = { t: 'idle', path: [] }; s._halt = 0; msg(T, `${s.name} rallied${s.side === 'A' ? ': ready for orders' : ''}`, s.side, s.x, s.y); }
    return;
  }
  if (s.sup >= MORALE.brk) {
    s._brk = (s._brk || 0) + 1;
    s.state = s.str < 0.35 || s._brk >= 3 ? 'routed' : 'broken';
    s.ord = { t: 'retreat', path: retreatPath(T, s, s.state === 'broken' ? 300 : 0) }; s._pi = 0; s._halt = 0;
    if (s.state === 'routed' && !s._lost) { s._lost = 1; T.lost[s.side]++; }
    msg(T, `${s.name} ${s.state === 'routed' ? 'routed!' : 'is breaking!'}`, s.side, s.x, s.y);
  } else if (s.sup >= MORALE.pin) {
    if (st !== 'pinned') { s.state = 'pinned'; s._halt = 0; if (T.time - s._mt > 6) { s._mt = T.time; msg(T, `${s.name} pinned`, s.side, s.x, s.y); } }
  } else if (st === 'pinned' && s.sup < MORALE.pin - 15) { s.state = 'ok'; s._halt = 0; }
}

// ---------- movement ----------
function move(T, s, dt) {
  const K = s._K, o = s.ord, veh = K.veh;
  if (K.fly) return airMove(T, s, dt);
  if (o.t === 'attack') {
    const t = byId(T, o.tgt);
    if (!t || !alive(t)) { o.t = 'idle'; o.path = []; s._pi = 0; }
    else if ((s._t === t || (K.indirect && Math.hypot(t.x - s.x, t.y - s.y) < K.minRng)) && (K.indirect || Math.hypot(t.x - s.x, t.y - s.y) < K.rng * (veh ? 0.7 : 0.5))) { if (s._pi < o.path.length) { o.path = []; s._pi = 0; s._halt = 0; } } // attack = close to effective range, then fight (mortar inside min range: just stop)
    else if (T.time - s._rp > 2.5 && T._pfb-- > 0) {
      s._rp = T.time + R() * 0.5;
      const see = spotted(t, s.side), x = see ? t.x : s.side === 'A' ? t.lx : t.lxE, y = see ? t.y : s.side === 'A' ? t.ly : t.lyE;
      if (Math.hypot(x - s.x, y - s.y) > 30) { o.path = findPath(T, s.x, s.y, x, y, veh); s._pi = 0; }
    }
  }
  const go = (s.state !== 'pinned' || o.t === 'retreat' || o.t === 'fast') && s._pi < o.path.length && s._lag < 1;
  let mv = 0;
  const mult = (o.t === 'fast' || o.t === 'retreat' ? 1.6 : o.t === 'sneak' ? 0.5 : 1) * (s.state === 'pinned' ? 0.4 : 1); // pinned: crawl
  if (go) {
    const wp = o.path[s._pi], dx = wp[0] - s.x, dy = wp[1] - s.y, d = Math.hypot(dx, dy);
    const k = T.c[clamp(Math.floor(s.y / CS), 0, T.gh - 1) * T.gw + clamp(Math.floor(s.x / CS), 0, T.gw - 1)];
    const tc = veh ? TERR[k].veh : TERR[k].inf;
    let spd = K.spd * mult / Math.max(0.5, tc || 1);
    if (veh) {
      const v = s.veh, da = wrap(Math.atan2(dy, dx) - v.a), tr = 1.4 * dt;
      v.a = wrap(v.a + clamp(da, -tr, tr));
      if (Math.abs(da) < 0.6 || d < 6) {
        const L = Math.min(d, spd * dt * (1 - Math.abs(da) * 0.8));
        v.x += Math.cos(v.a) * L; v.y += Math.sin(v.a) * L;
        if (d - L < 8) s._pi++;
      }
      s.x = v.x; s.y = v.y; s.a = v.a; mv = 1;
    } else {
      if (s._dn) spd *= 0.7;
      const L = spd * dt;
      if (d <= L) { s.x = wp[0]; s.y = wp[1]; s._pi++; } else { s.x += dx / d * L; s.y += dy / d * L; }
      if (d > 1) s.a = Math.atan2(dy, dx);
      mv = 1;
    }
    s._halt = 0;
    if (s._pi >= o.path.length) {
      o.path = []; s._pi = 0;
      if (o.t === 'move' || o.t === 'fast' || o.t === 'sneak') o.t = 'idle';
      if (o.t === 'retreat' && s.state === 'ok') o.t = 'idle';
    }
  }
  s._mv = mv;
  if (mv) { s.dug = 0; s._still = 0; } else if (!s.dug && s.state !== 'broken' && s.state !== 'routed' && (s._still = (s._still || 0) + dt) >= DIG) { s.dug = 1; if (!veh) { const e = s._lt; s.a = e && e.state !== 'dead' ? Math.atan2(e.y - s.y, e.x - s.x) : s.side === 'A' ? -Math.PI / 2 : Math.PI / 2; } } // foxholes face the threat
  if (veh) { if (s.veh.fire > 0) s.veh.fire -= dt; return; }
  // men: loose formation around the centre while moving, spread into cover when halted
  const ca = Math.cos(s.a), sa = Math.sin(s.a);
  if (!mv && !s._halt) {
    s._halt = 1;
    const t = s._t || s._lt, fa = t ? Math.atan2(t.y - s.y, t.x - s.x) : s.a, fc = Math.cos(fa), fs = Math.sin(fa);
    for (const m of s.men) {
      if (m.st === 'dead') continue;
      const bx = s.x - fs * m.ox * 1.2 - fc * m.oy, by = s.y + fc * m.ox * 1.2 - fs * m.oy;
      let best = -9, gx = bx, gy = by;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = bx + di * CS * 0.9, y = by + dj * CS * 0.9;
        if (!passable(T, x, y, 0)) continue;
        const sc = coverAt(T, x, y) - (di || dj ? 0.08 : 0) + R() * 0.03;
        if (sc > best) { best = sc; gx = x; gy = y; }
      }
      m.gx = gx; m.gy = gy;
    }
  }
  let lag = 0, dn = 0;
  for (const m of s.men) {
    if (m.fire > 0) m.fire -= dt;
    if (m.st === 'dead') continue;
    if (m.st === 'down') dn = 1;
    let gx = m.gx, gy = m.gy;
    if (mv) { gx = s.x - sa * m.ox - ca * m.oy; gy = s.y + ca * m.ox - sa * m.oy; }
    const dx = gx - m.x, dy = gy - m.y, d = Math.hypot(dx, dy);
    if (m.st === 'ok' && d > 60) lag++;
    // facing: toward the target while halted or shooting, else the way he walks; halted with no target, the squad's facing
    const tg = m.st === 'ok' && s._t && (!mv || m.fire > 0) ? s._t : null;
    if (d > 1.5) {
      const L = Math.min(d, K.spd * mult * (m.st === 'down' ? 0.45 : 1.35) * dt), nx = m.x + dx / d * L, ny = m.y + dy / d * L;
      if (passable(T, nx, ny, 0)) { m.x = nx; m.y = ny; } else if (d > 80) { m.x = gx; m.y = gy; }
      if (!tg) m.a = Math.atan2(dy, dx);
    } else if (!tg && !mv && m.st === 'ok') m.a = turn(m.a ?? s.a, s.a, dt * 3);
    if (tg) m.a = turn(m.a ?? s.a, Math.atan2(tg.y - m.y, tg.x - m.x), dt * 9);
  }
  s._lag = lag > 1 ? 1 : 0; s._dn = dn;
}

// ---------- fire ----------
function fire(T, s, dt) {
  const K = s._K, st = s.state;
  if (K.fly) return airFire(T, s, dt);
  if (st === 'broken' || st === 'routed') return;
  const fast = (s.ord.t === 'fast' || s.ord.t === 'retreat') && s._mv;
  const rm = (st === 'pinned' ? 0.5 : 1) * (s.ammo > 0 ? 1 : 0.25);
  const t = s._t, n = T.sq.length, vis = t ? T._vis[s._idx * n + t._idx] || 0 : 0;
  if (K.veh) {
    const v = s.veh;
    const want = t ? Math.atan2(t.y - v.y, t.x - v.x) : v.a, da = wrap(want - v.ta), tr = 1.6 * dt;
    v.ta = wrap(v.ta + clamp(da, -tr, tr));
    v.cd -= dt;
    if (t && t.state !== 'dead' && Math.abs(da) < 0.1 && v.cd <= 0 && !fast) {
      v.cd = (0.8 + R() * 0.4) / (K.rof * rm);
      v.fire = 0.15; s._ft = T.time; drain(T, s);
      const mx = v.x + Math.cos(v.ta) * 14, my = v.y + Math.sin(v.ta) * 14;
      fx(T, 'flash', mx, my, 0, 0, K.rof < 1 ? 3 : 1.5, 0.12);
      if (t._K.veh || K.rof >= 1) shoot(T, s, mx, my, t, vis, K.rng, K.dmg, K.sup, K.at, K.rof < 1 ? 2 : 1.5);
      else he(T, s, mx, my, t, vis);
    }
    if (K.mg) {
      v.mcd -= dt; const c = s._ct;
      if (c && c.state !== 'dead' && v.mcd <= 0 && !fast) {
        v.mcd = (0.8 + R() * 0.4) / 4; s._ft = T.time;
        shoot(T, s, v.x, v.y, c, T._vis[s._idx * n + c._idx] || 0, 320, 0.07, 8, 0, 1);
      }
    }
    return;
  }
  if (!t || t.state === 'dead' || fast) return;
  if (K.indirect) {
    if ((s._cd -= dt) > 0) return;
    let ok = 0; for (const m of s.men) if (m.st === 'ok') ok++;
    if (!ok) return;
    s._cd = (0.8 + R() * 0.4) / (K.rof * 2 * rm * Math.min(1, ok / 2));
    if (s._mt0 === t) s._shots++; else { s._mt0 = t; s._shots = 0; }
    const sc = Math.max(10, 55 - s._shots * 12), d = Math.hypot(t.x - s.x, t.y - s.y);
    T.shells.push({ side: s.side, kind: 'mortar', x: t.x + gauss() * sc, y: t.y + gauss() * sc, t: 1.5 + d / 250, src: s.name });
    for (const m of s.men) if (m.st === 'ok') { m.fire = 0.15; m.a = Math.atan2(t.y - m.y, t.x - m.x); fx(T, 'flash', m.x, m.y, 0, 0, 1.5, 0.15); break; }
    s._ft = T.time; drain(T, s);
    return;
  }
  for (const m of s.men) {
    if (m.st !== 'ok') continue;
    if ((m.cd -= dt) > 0) continue;
    m.cd = (0.75 + R() * 0.5) / (K.rof * rm);
    if (shoot(T, s, m.x, m.y, t, vis, K.rng, K.dmg, K.sup, K.at, K.at >= 9 ? 2 : 1) >= 0) { m.fire = 0.08; m.a = Math.atan2(t.y - m.y, t.x - m.x); drain(T, s); }
  }
}
const turn = (a, b, k) => { const d = ((b - a) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI; return a + (d > k ? k : d < -k ? -k : d); }; // a toward b, at most k rad
function drain(T, s) {
  const K = s._K;
  s.ammo = Math.max(0, s.ammo - 1 / (K.rof * s.n0 * (s.kind === 'mg' ? 160 : 240)));
  if (s.ammo < 0.2 && !s._la && (s.kind === 'mg' || K.veh)) { s._la = 1; msg(T, `${s.name}: low on ammo!`, s.side, s.x, s.y); }
}
function pickMan(t) {
  const n = t.men.length, o = (R() * n) | 0;
  for (let i = 0; i < n; i++) { const m = t.men[(i + o) % n]; if (m.st !== 'dead') return m; }
  return null;
}
// direct fire shot from (sx,sy). returns -1 if out of reach, else 0/1 miss/hit
function shoot(T, s, sx, sy, t, vis, rng, dmg, sup, at, big) {
  if (t._K.fly) return shootAir(T, s, sx, sy, t, rng, big);
  const tv = t._K.veh; let tx, ty, tm = null;
  if (tv) { tx = t.x; ty = t.y; } else { tm = pickMan(t); if (!tm) return -1; tx = tm.x; ty = tm.y; }
  const d = Math.hypot(tx - sx, ty - sy);
  if (d > rng * 1.25) return -1;
  if (t.side === 'A' && T.time - t._hitT > 6 && T.time - t._ft > 8 && T.time - (t._uf ?? -99) > 20) { // fire out of the blue (not mid-firefight)
    t._uf = T.time; msg(T, `${t.name} under fire from ${from(T, s, t)}`, 'A', t.x, t.y); }
  let p = 0.3 * (1 - 0.65 * Math.min(1, d / rng)) // slower firefights leave time to give orders
    * (0.35 + 0.65 * vis) * (1 - s.sup / 160) * (1 + 0.12 * s.vet) * (s._mv ? 0.5 : 1);
  if (t._mv) p *= t.ord.t === 'fast' ? 0.9 : t.ord.t === 'sneak' ? 0.8 : 0.7;
  if (tv) p *= digK(t, sx, sy) < 1 ? 0.65 : 0.9; else p *= 1 - cov(T, t, tx, ty, digK(t, sx, sy)) * 0.75;
  const hit = R() < p, sp = 20 + d * 0.08;
  const mx = hit ? tx : tx + (R() - 0.5) * sp, my = hit ? ty : ty + (R() - 0.5) * sp;
  fx(T, 'tracer', sx, sy, mx, my, big, 0.12);
  s._ft = T.time;
  if (!tv) addSup(T, t, sup * (hit ? 1 : 0.6) * (0.5 + 0.5 * (1 - Math.min(1, d / rng))) * (0.4 + 0.6 * vis));
  if (!hit) { if (big >= 2) fx(T, 'dust', mx, my, 0, 0, 6, 0.6); return 0; }
  if (tv) hitVeh(T, s.side, t, sx, sy, s._K.veh ? at * (1.05 - 0.2 * Math.min(1, d / rng)) : at, s); // gun rounds lose punch with range, missiles don't
  else wound(T, s.side, t, tm, dmg * (0.6 + R() * 0.8), s);
  return 1;
}
// tank HE vs infantry: lands near a man with scatter
function he(T, s, sx, sy, t, vis) {
  const tm = pickMan(t); if (!tm) return;
  const K = s._K, d = Math.hypot(tm.x - sx, tm.y - sy), err = (10 + d * 0.12) * (s._mv ? 2 : 1) * (1.6 - vis * 0.6);
  const x = tm.x + gauss() * err, y = tm.y + gauss() * err;
  fx(T, 'tracer', sx, sy, x, y, 2, 0.12);
  blast(T, s.side, x, y, 26, K.dmg * 0.75, K.sup, false, 0, s);
}
function wound(T, side, t, m, dmg, src) {
  if (m.st === 'dead') return;
  if (R() < dmg * 0.25) m.hp = 0; else m.hp -= dmg;
  if (m.hp <= 0) {
    m.hp = 0; m.st = 'dead'; m.dt = T.time;
    if (side && side !== t.side) T.kills[side] += 1;
    addSup(T, t, 14);
    let left = 0; for (const q of t.men) if (q.st !== 'dead') left++;
    if (!left) {
      t.state = 'dead'; t.str = 0; t._t = null; t.tgt = null;
      if (!t._lost) { t._lost = 1; T.lost[t.side]++; }
      msg(T, `${t.name} wiped out${by(src)}`, t.side, t.x, t.y);
    }
  } else if (m.hp < 0.45 && m.st === 'ok') { m.st = 'down'; addSup(T, t, 6); }
}
function hitVeh(T, side, t, sx, sy, at, src) {
  const v = t.veh;
  if (t.state === 'dead') return;
  fx(T, 'hit', v.x + (R() - 0.5) * 8, v.y + (R() - 0.5) * 8, 0, 0, 3, 0.3);
  addSup(T, t, 20);
  const f = face(t, sx, sy);
  if (!penetrates(t, at, sx, sy)) { // armour held: tell the player the front matters
    if (t.side === 'A' && T.time - (t._bo ?? -99) > 12) { t._bo = T.time; msg(T, `${t.name}: round bounced off the ${f === 'f' ? 'front' : f === 's' ? 'side' : 'rear'} armour`, 'A', v.x, v.y); }
    return;
  }
  dmgVeh(T, side, t, f === 'r' ? 2 : 1, src);
}
// vehicle damage. Callout on every lost pip; the last hp holds CRIT s (critical warning) before the vehicle can be destroyed
function dmgVeh(T, side, t, d, src) {
  const v = t.veh, K = t._K, pip = Math.ceil(v.hp);
  if (t.state === 'dead') return;
  v.hp -= d;
  if (v.hp <= 0) { if (v.ct != null && T.time - v.ct >= CRIT) return killVeh(T, side, t, src); v.hp = 0.3; }
  const crit = v.hp <= Math.max(1, K.hp * 0.34);
  if (crit) v.ct ??= T.time; else { v.ct = null; t._cw = 0; } // repaired (heli rearm) -> warning again next time
  if (crit ? t._cw : Math.ceil(v.hp) >= pip) return; // one critical warning, else one callout per lost pip
  const pc = Math.round(v.hp / K.hp * 100);
  if (crit) t._cw = 1;
  if (t.side === 'A') msg(T, `${t.name} hit${by(src)}, ${pc}%${crit ? ': pull back!' : ''}`, 'A', v.x, v.y);
  else msg(T, crit ? `${t.name} badly damaged` : `${t.name} hit${by(src)}`, t.side, v.x, v.y);
}
function killVeh(T, side, t, src) {
  const v = t.veh;
  v.hp = 0; t.state = 'dead'; t.str = 0; t._t = null; t.tgt = null; t.ord = { t: 'idle', path: [] };
  if (t.kind !== 'drone') T.wrecks.push({ x: v.x, y: v.y, a: v.a, k: t._K.fly ? 'ifv' : t.kind, air: t._K.fly ? 1 : 0 });
  fx(T, 'boom', v.x, v.y, 0, 0, t.kind === 'drone' ? 16 : 40, 1.2); if (t.kind !== 'drone') fx(T, 'smoke', v.x, v.y, 0, 0, 24, 20);
  if (t._K.fly) { t.rr = null; if (side && side !== t.side) T.kills[side] += 3; if (!t._lost) { t._lost = 1; T.lost[t.side]++; } msg(T, `${t.name} shot down${by(src)}`, t.side, v.x, v.y); return; }
  if (side && side !== t.side) T.kills[side] += 3;
  if (!t._lost) { t._lost = 1; T.lost[t.side]++; }
  msg(T, `${t.name} knocked out${by(src)}`, t.side, v.x, v.y);
}
// explosion: damages men in r (cover helps), suppresses nearby squads, top-hit chance vs vehicles. ff = hurts own side too
function blast(T, side, x, y, r, dmg, sup, ff, top, src) {
  fx(T, 'boom', x, y, 0, 0, r, 0.8);
  for (const s of T.sq) {
    if (s.state === 'dead' || s._K.fly || (!ff && s.side === side)) continue;
    const dc = Math.hypot(s.x - x, s.y - y);
    if (dc > r + 70) continue;
    if (s._K.veh) {
      if (dc < r * 0.5 && R() < top) { fx(T, 'hit', s.x, s.y, 0, 0, 4, 0.3); dmgVeh(T, side, s, 1, src); }
      addSup(T, s, sup * 0.3);
      continue;
    }
    for (const m of s.men) {
      if (m.st === 'dead') continue;
      const d = Math.hypot(m.x - x, m.y - y);
      if (d < r) wound(T, side, s, m, dmg * (1 - d / r) * (1 - cov(T, s, m.x, m.y, s.dug ? 0.75 : 1) * 0.7) * (0.7 + R() * 0.6), src);
    }
    if (s.state !== 'dead') addSup(T, s, sup * (1 - dc / (r + 70)));
  }
  if (r >= 30) {
    if (T.craters.length >= 80) T.craters.shift();
    T.craters.push({ x, y, r: r * 0.4 });
    const i = Math.floor(x / CS), j = Math.floor(y / CS);
    if (i >= 0 && j >= 0 && i < T.gw && j < T.gh) { const k = j * T.gw + i, c = T.c[k]; if (c === TR.OPEN || c === TR.FIELD) T.c[k] = TR.CRATER; }
  }
}
function shells(T, dt) {
  const a = T.shells;
  for (let i = a.length - 1; i >= 0; i--) {
    const sh = a[i];
    if ((sh.t -= dt) > 0) continue;
    a[i] = a[a.length - 1]; a.pop();
    const k = sh.kind, st = T.st[sh.side]; if (st) st[k === 'he' || k === 'ranging' ? 'arty' : k === 'bomb' ? 'air' : k === 'smoke' ? 'air' : 'mortar'] += k === 'smoke' ? 0 : 1;
    if (k === 'smoke') { smoke(T, sh.x, sh.y, SUPPORT.smoke.r * 0.6); continue; }
    if (k === 'he') blast(T, sh.side, sh.x, sh.y, 42, 1.0, 45, true, 0.3, 'artillery');
    else if (k === 'bomb') blast(T, sh.side, sh.x, sh.y, 34, 1.0, 45, true, 0.45, 'air strike');
    else if (k === 'ranging') blast(T, sh.side, sh.x, sh.y, 30, 0.6, 25, true, 0.1, 'artillery');
    else blast(T, sh.side, sh.x, sh.y, 30, KIND.mortar.dmg, KIND.mortar.sup, true, 0.12, sh.src || 'mortar fire');
  }
}
function smoke(T, x, y, r) {
  const gw = T.gw, gh = T.gh, sm = T.sm, rc = Math.ceil(r / CS), ci = Math.floor(x / CS), cj = Math.floor(y / CS);
  for (let j = cj - rc; j <= cj + rc; j++) for (let i = ci - rc; i <= ci + rc; i++) {
    if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
    const d = Math.hypot((i + 0.5) * CS - x, (j + 0.5) * CS - y);
    if (d < r) { const k = j * gw + i; sm[k] = Math.min(1.5, sm[k] + 0.3 + (1 - d / r)); }
  }
  T._smk = 1;
  fx(T, 'smoke', x, y, 0, 0, r, SUPPORT.smoke.life);
}

// ---------- objectives + victory ----------
function objectives(T, dt) {
  for (const o of T.obj) {
    let a = 0, e = 0;
    const r2 = o.r * o.r;
    for (const s of T.sq) {
      if ((s.state !== 'ok' && s.state !== 'pinned') || s._K.fly) continue;
      const dx = s.x - o.x, dy = s.y - o.y;
      if (dx * dx + dy * dy < r2) { if (s.side === 'A') a++; else e++; }
    }
    o.cap ??= 0;
    if (a && !e) o.cap = Math.min(1, o.cap + dt * 0.08 * Math.min(3, a));
    else if (e && !a) o.cap = Math.max(-1, o.cap - dt * 0.08 * Math.min(3, e));
    if (o.cap >= 1 && o.own !== 'A') { o.own = 'A'; msg(T, `${o.name || o.id} captured`, 'A', o.x, o.y); }
    else if (o.cap <= -1 && o.own !== 'E') { o.own = 'E'; msg(T, `${o.name || o.id} lost`, 'E', o.x, o.y); }
    else if ((o.own === 'A' && o.cap < 0) || (o.own === 'E' && o.cap > 0)) o.own = null;
  }
}
function victory(T, dt) {
  const att = T.mode === 'def' ? 'E' : 'A', def = other(att);
  let actA = 0, actD = 0;
  for (const s of T.sq) if (s.state !== 'dead' && s.state !== 'routed' && !s._K.fly) { if (s.side === att) actA++; else actD++; }
  if (T.obj.length && T.obj.every(o => o.own === att)) T._hold += dt; else T._hold = 0;
  // holding most of the flags breaks the defence too, just slower: the defender has MAJ s to retake one
  const MAJ = 60;
  if (T.obj.filter(o => o.own === att).length * 2 > T.obj.length) { if ((T._maj = (T._maj || 0) + dt) >= MAJ - 30 && !T._mw) { T._mw = 1; msg(T, att === 'A' ? 'Hold on: the enemy line is breaking' : 'Retake a flag or the line breaks!', 'N'); } } else { T._maj = 0; T._mw = 0; }
  // defending: the enemy attack counts as beaten back once it is under 40% and nobody of it has been near a flag for 20 s
  if (att === 'E') { const near = T.obj.some(o => o.own === 'E') || T.sq.some(s => s.side === 'E' && (s.state === 'ok' || s.state === 'pinned') && !s._K.fly && T.obj.some(o => Math.hypot(s.x - o.x, s.y - o.y) < o.r + 150)); T._rep = T._fr.E < 0.4 && !near ? (T._rep || 0) + dt : 0; }
  let w = null;
  if (T._hold >= 10 || T._maj >= MAJ || T._fr[def] < 0.2 || !actD) w = att;
  else if (T._fr[att] < 0.2 || !actA || T.time >= T.limit || T._rep >= 20) w = def;
  if (w) { T.won = w === 'A'; T.end = 1; msg(T, T._rep >= 20 ? 'Enemy attack beaten back: Victory!' : T.won ? 'Victory!' : 'Defeat', 'A'); }
}

// ---------- air units ----------
function airMove(T, s, dt) {
  const K = s._K, v = s.veh, o = s.ord;
  if (v.fire > 0) v.fire -= dt;
  let tx = null, ty = null, face = null, stop = 0;
  const mult = o.t === 'fast' || o.t === 'retreat' ? 1.5 : o.t === 'sneak' ? 0.6 : 1;
  if (s.kind === 'heli' && s.rr) {
    tx = s.hx; ty = s.hy;
    if (s.rr === 'go' && Math.hypot(tx - v.x, ty - v.y) < 20) { s.rr = 'arm'; s.rt = K.rearm; msg(T, `${s.name} rearming`, s.side, v.x, v.y); }
    if (s.rr === 'arm') {
      stop = 1;
      if ((s.rt -= dt) <= 0) { s.rr = null; s.msl = K.msl; s.ammo = 1; s._la = 0; v.hp = Math.min(K.hp, v.hp + 1); v.ct = null; s._cw = 0; s.ord = { t: 'idle', path: [] }; msg(T, `${s.name} rearmed`, s.side, v.x, v.y); }
    }
  } else if (s.kind === 'drone') {
    const c = s.oc || (s.oc = { x: s.hx, y: s.hy }), d = Math.hypot(v.x - c.x, v.y - c.y), R0 = K.orb;
    if (d > R0 + 25) { tx = c.x + (v.x - c.x) / (d || 1) * R0; ty = c.y + (v.y - c.y) / (d || 1) * R0; }
    else { const ph = Math.atan2(v.y - c.y, v.x - c.x) + (K.spd * dt * 3) / R0; tx = c.x + Math.cos(ph) * R0; ty = c.y + Math.sin(ph) * R0; if (o.t !== 'idle') { o.t = 'idle'; o.path = []; } }
  } else if (o.t === 'attack') {
    const t = byId(T, o.tgt);
    if (!t || !alive(t)) { o.t = 'idle'; o.path = []; }
    else {
      const see = spotted(t, s.side), x = see ? t.x : s.side === 'A' ? t.lx : t.lxE, y = see ? t.y : s.side === 'A' ? t.ly : t.lyE, d = Math.hypot(x - v.x, y - v.y);
      // missile runs hover ~310 px out: inside AT/IFV/MG reach (340 px), so escorts can fight back (0.85 = 440 px was out of every ground weapon's range)
      const want = (t._K.veh && !t._K.fly) || t.kind === 'mg' || t.kind === 'mortar' || t.kind === 'at', stand = (want && s.msl > 0 ? K.mslRng * 0.6 : K.rng * 0.8);
      if (see && d < stand) { stop = 1; face = Math.atan2(y - v.y, x - v.x); } else { tx = x; ty = y; }
    }
  } else if (o.t !== 'idle' && o.t !== 'hold' && o.x != null) {
    tx = o.x; ty = o.y;
    if (Math.hypot(tx - v.x, ty - v.y) < 6) { o.t = 'idle'; o.path = []; tx = null; }
  }
  let mv = 0;
  if (!stop && tx != null) {
    const dx = tx - v.x, dy = ty - v.y, d = Math.hypot(dx, dy);
    if (d > 0.5) { const L = Math.min(d, K.spd * mult * dt); v.x = clamp(v.x + dx / d * L, 5, T.W - 5); v.y = clamp(v.y + dy / d * L, 5, T.H - 5); face ??= Math.atan2(dy, dx); mv = 1; }
  }
  if (face == null && s._t) face = Math.atan2(s._t.y - v.y, s._t.x - v.x);
  if (face != null) { const da = wrap(face - v.a), tr = (s.kind === 'heli' ? 3 : 1.2) * dt; v.a = wrap(v.a + clamp(da, -tr, tr)); }
  v.ta = s._t ? Math.atan2(s._t.y - v.y, s._t.x - v.x) : v.a;
  s.x = v.x; s.y = v.y; s.a = v.a; s._mv = mv;
}
function airFire(T, s, dt) {
  const K = s._K, v = s.veh;
  if (s.kind === 'drone') {
    if ((s.mt -= dt) > 0) return;
    const c = s.oc || s; let best = null, bs = 0;
    for (const e of T.sq) {
      if (e.side === s.side || e.state === 'dead' || e._K.fly || !spotted(e, s.side)) continue;
      const d = Math.hypot(e.x - c.x, e.y - c.y); if (d > K.eye) continue;
      const sc = (e._K.veh ? 3 : e.kind === 'mg' || e.kind === 'mortar' ? 2.2 : e.kind === 'at' || e.kind === 'sniper' ? 1.6 : 1) * (1.2 - 0.4 * d / K.eye) * (e.state === 'routed' ? 0.3 : 1);
      if (sc > bs) { bs = sc; best = e; }
    }
    if (!best) { s.mt = 2; return; }
    s.mt = K.mcd * (0.9 + R() * 0.2); launch(T, s, best);
    msg(T, s.side === 'A' ? `${s.name}: missile away` : 'Enemy drone strike!', s.side, best.x, best.y);
    return;
  }
  if (s.rr === 'arm') return;
  const t = s._t; v.cd -= dt; v.mcd -= dt;
  if (!t || t.state === 'dead') return;
  const d = Math.hypot(t.x - v.x, t.y - v.y);
  const want = (t._K.veh && !t._K.fly) || ((t.kind === 'mg' || t.kind === 'mortar' || t.kind === 'at') && s.msl > 3);
  if (want && s.msl > 0 && v.mcd <= 0 && d < K.mslRng && !s.rr) {
    v.mcd = 6.5 + R() * 2; s.msl--; // ~8 s between missiles: a tank gets time to pull back or call escorts before it is stripped
    launch(T, s, t); v.fire = 0.12;
    if (!s.msl) { s.rr = 'go'; msg(T, `${s.name}: Winchester, returning to rearm`, s.side, v.x, v.y); }
    return;
  }
  if ((!t._K.veh || t._K.fly) && v.cd <= 0 && d < K.rng) {
    v.cd = (0.8 + R() * 0.4) / (K.rof * (s.ammo > 0 ? 1 : 0.25)); v.fire = 0.1; drain(T, s);
    const n = T.sq.length, vis = T._vis[s._idx * n + t._idx] || 1;
    shoot(T, s, v.x + Math.cos(v.a) * 8, v.y + Math.sin(v.a) * 8, t, vis, K.rng, K.dmg, K.sup, 0, 1.5);
    if (!t._K.fly) { const m = pickMan(t); if (m) fx(T, 'dust', m.x + (R() - 0.5) * 16, m.y + (R() - 0.5) * 16, 0, 0, 4, 0.4); }
  }
}
// guided missile from an air unit at a squad (tracks it)
function launch(T, s, t) {
  const d = Math.hypot(t.x - s.x, t.y - s.y), tt = 0.5 + d / 450;
  T.msl.push({ side: s.side, kind: 'missile', x: t.x, y: t.y, sx: s.x, sy: s.y, t: tt, t0: tt, tgt: t.id, at: s._K.at, src: s.name });
  fx(T, 'flash', s.x, s.y, 0, 0, 3, 0.15);
}
function missiles(T, dt) {
  const a = T.msl; if (!a.length) return;
  for (let i = a.length - 1; i >= 0; i--) {
    const m = a[i], tg = m.tgt != null ? byId(T, m.tgt) : null;
    if (tg && alive(tg)) { m.x = tg.x; m.y = tg.y; } // guided
    if ((m.t -= dt) > 0) continue;
    a[i] = a[a.length - 1]; a.pop();
    const st = T.st[m.side];
    if (m.kind === 'rocket') {
      if (st) st.rkt++;
      blast(T, m.side, m.x, m.y, 38, 1.1, 50, true, 0, 'rocket artillery');
      for (const s of T.sq) if (s._K.veh && !s._K.fly && s.state !== 'dead' && Math.hypot(s.x - m.x, s.y - m.y) < 32 && R() < 0.8) {
        fx(T, 'hit', s.x, s.y, 0, 0, 5, 0.3); addSup(T, s, 30);
        if (s._rs !== m.sv) { s._rs = m.sv; dmgVeh(T, m.side, s, 1, 'rocket artillery'); } // one salvo damages a vehicle once
      }
      continue;
    }
    if (st) st.msl++;
    const miss = R() < 0.1, x = m.x + (miss ? (R() - 0.5) * 50 : 0), y = m.y + (miss ? (R() - 0.5) * 50 : 0);
    if (!miss && tg && alive(tg) && tg._K.veh && !tg._K.fly) { fx(T, 'boom', x, y, 0, 0, 22, 0.8); hitVeh(T, m.side, tg, m.sx, m.sy, m.at || 13, m.src); blast(T, m.side, x, y, 18, 0.7, 25, false, 0, m.src); }
    else blast(T, m.side, x, y, 28, 1.0, 40, false, 0, m.src);
  }
}
function hitAir(T, side, t, dmg, src) {
  const v = t.veh; if (t.state === 'dead') return;
  fx(T, 'hit', v.x + (R() - 0.5) * 8, v.y + (R() - 0.5) * 8, 0, 0, dmg >= 1 ? 5 : 2, 0.3);
  addSup(T, t, 10);
  if (T.time - (t._hm ?? -99) > 15 && v.hp - dmg > 0 && Math.ceil(v.hp - dmg) >= Math.ceil(v.hp)) { t._hm = T.time; msg(T, `${t.name} taking fire from ${from(T, src, t)}`, t.side, v.x, v.y); }
  dmgVeh(T, side, t, dmg, src);
}
function shootAir(T, s, sx, sy, t, rng, big) {
  const aa = AA[s.kind], d = Math.hypot(t.x - sx, t.y - sy);
  if (!aa || d > rng * 1.15) return -1;
  let p = aa[0] * (1 - 0.5 * Math.min(1, d / rng)) * (1 - s.sup / 160) * (t._mv ? 0.8 : 1);
  if (t.kind === 'drone') p *= 0.3;
  const hit = R() < p, sp = 16 + d * 0.06, mx = hit ? t.x : t.x + (R() - 0.5) * sp, my = hit ? t.y : t.y + (R() - 0.5) * sp;
  fx(T, 'tracer', sx, sy, mx, my, big, 0.12); s._ft = T.time;
  if (hit) hitAir(T, s.side, t, aa[1] * (0.7 + R() * 0.6), s);
  return hit ? 1 : 0;
}

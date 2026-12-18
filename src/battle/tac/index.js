// Command battle entry: overlay DOM, touch/mouse input, game loop, result. Contract in model.js.
import { G, nm, MODE } from '../../core/state.js';
import { emit } from '../../core/bus.js';
import { ledResult, eForce } from '../../core/sim.js';
import { SUPPORT, alive, sqById } from './model.js';
import { makeBattle, stage, autoPlace, digTrench, fillTrench, trenchAt, canDig, moveSq } from './scenario.js';
import { aiStep } from './ai.js';
import { step, order, callArty, callAir, result, supWhy } from './sim.js';
import { passable } from './geo.js';
import { initRender, resizeRender, draw, screenToWorld, worldToScreen, setFoe, invalidateTerrain } from './render.js';
import { HTML, CSS, resetHud, updateHud, drawMini, mmToWorld, showReport } from './hud.js';

const ZMIN = 0.35, ZMAX = 2.2, cl = (v, a, b) => v < a ? a : v > b ? b : v;
const $ = s => document.querySelector(s);
let root, cv, T = null, O = null, ui = null, W = 390, H = 844;

function mount() {
  if (root) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  root = document.createElement('div'); root.id = 'tac'; root.hidden = true; root.innerHTML = HTML; document.body.appendChild(root);
  cv = $('#tcv'); initRender(cv);
  addEventListener('resize', () => { if (T) fit(); });
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { if (!T) return; e.preventDefault(); zoomAt(e.clientX, e.clientY, T.cam.z * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  $('#tpause').onclick = () => { if (T && !ui.deploy && !T.end) T.paused = T.paused ? 0 : 1; };
  $('#tspd').onclick = () => { if (T) T.speed = T.speed > 1 ? 1 : 2; };
  $('#tmmb').onclick = () => { ui.mm = !ui.mm; $('#tmm').classList.toggle('off', !ui.mm); $('#tmmb').classList.toggle('on', ui.mm); if (ui.mm) drawMini(T, ui); };
  $('#tmm').addEventListener('pointerdown', e => { if (!T) return; const w = mmToWorld(T, e.clientX, e.clientY); center(w.x, w.y); });
  $('#tall').onclick = () => {
    if (!T || T.end) return; const own = T.sq.filter(s => s.side === 'A' && alive(s)).map(s => s.id);
    T.sel = T.sel.length >= own.length ? [] : own;
  };
  $('#tsq').addEventListener('click', e => {
    const c = e.target.closest('.sc'); if (!c || !T || T.end) return;
    const s = T.sq.find(q => String(q.id) === c.dataset.id); if (!s || !alive(s)) return;
    const on = T.sel.includes(s.id);
    T.sel = on && T.sel.length === 1 ? [] : [s.id]; center(s.x, s.y);
  });
  $('#tact').addEventListener('click', e => {
    const b = e.target.closest('[data-o]'); if (!b || !T) return; const k = b.dataset.o;
    if (k === 'hold' || k === 'retreat') { const z = T.dz.A; give(k, k === 'retreat' ? z.x + z.w / 2 : undefined, k === 'retreat' ? z.y + z.h / 2 : undefined); ui.om = null; }
    else ui.om = ui.om === k ? null : k;
  });
  $('#tsup').addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (!b || !T || ui.deploy || T.end) return; const k = b.dataset.s;
    if (ui.sup === k) return cancel();
    const why = supWhy(T, 'A', k); if (why) return note(why);
    ui.sup = k; ui.ret = null; root.classList.add('tgt'); hint();
  });
  $('#tfire').onclick = fire; $('#tcan').onclick = cancel;
  $('#tauto').onclick = () => { if (!T || !T.pz) return; autoPlace(T); invalidateTerrain(); T.sel = []; note(`Squads placed, ${T.trn.list.length} trench${T.trn.list.length === 1 ? '' : 'es'} dug`); };
  $('#tdig').onclick = () => {
    if (!T || !T.trn) return; const s = T.sel.length === 1 && sqById(T, T.sel[0]), here = s && trenchAt(T, s), left = T.trn.max - T.trn.list.length;
    if (!s) return note('Select an infantry squad first');
    if (!canDig(s)) return note('Only infantry can dig trenches');
    if (here) { fillTrench(T, here); invalidateTerrain(); return note('Trench filled in'); }
    if (left <= 0) return note('No trenches left: move a squad onto one and fill it in');
    if (!digTrench(T, s)) return note("Can't dig here: move the squad onto open ground");
    invalidateTerrain(); note(left > 1 ? `Trench dug: ${left - 1} left` : 'Trench dug: that was the last one');
  };
  $('#tstart').onclick = () => { if (!T) return; ui.deploy = false; T.paused = 0; T.sel = []; root.classList.remove('dep'); clamp(); banner(O.mode === 'atk' ? 'Attack' : 'Hold'); };
  $('#tfeed').addEventListener('click', e => { const d = e.target.closest('[data-x]'); if (d) center(+d.dataset.x, +d.dataset.y); });
  $('#tback').onclick = () => { T = null; root.hidden = true; G.paused = false; emit('change'); emit('mini:close'); };
}

export function startTac(o) {
  mount(); G.paused = true; O = o;
  const er = o.b || G.S.r[o.reg]; setFoe(o.foe = MODE.fac && er ? MODE.fac[er.fc | 0] : null); o.eu = eForce(er && er.fc); // what the enemy has unlocked, and its plan's unit mix // World Conquest: the rival faction's look
  T = makeBattle(o); T.sel = T.sel || []; T.speed = T.speed || 1; T.paused = 1; T.msgs = T.msgs || [];
  ui = { deploy: true, om: null, sup: null, ret: null, mm: true, done: false, endT: 0, view: null, last: performance.now(), lastTap: null };
  root.hidden = false; root.className = 'dep'; $('#tres').hidden = true; $('#tmm').classList.remove('off'); $('#tmmb').classList.add('on');
  resetHud(T, (o.mode === 'atk' ? 'Assault on ' : 'Defend ') + nm(o.reg));
  fit();
  const z = T.dz.A; $('#tdrow').hidden = !T.pz; $('#tdtx').innerHTML = T.pz ? DEFTX : ATKTX; ui.dl = '';
  if (T.pz) { // defence: placement phase from the reserve band; open on the flags and the band
    stage(T); invalidateTerrain();
    const xs = T.obj.map(o => o.x), x0 = Math.min(...xs), x1 = Math.max(...xs);
    T.cam.z = cl(W / (x1 - x0 + 300), ZMIN, ZMAX); center((x0 + x1) / 2, (Math.min(...T.pz.map(r => r.y)) + z.y + 60) / 2, H * 0.4);
  } else { T.cam.z = cl(Math.max(0.6, W / T.W * 1.5), ZMIN, ZMAX); center(z.x + z.w / 2, z.y + z.h / 2, H * 0.4); } // open on our deployment zone at a readable zoom
  emit('mini:start', o);
  const t = T; requestAnimationFrame(function f(now) { if (T !== t) return; frame(now); requestAnimationFrame(f); });
  return T;
}

function fit() { W = innerWidth; H = innerHeight; resizeRender(W, H, Math.min(2, devicePixelRatio || 1)); clamp(); }

// ---------- loop ----------
function frame(now) {
  const real = Math.min(0.1, Math.max(0, (now - ui.last) / 1000)); ui.last = now;
  if (!ui.deploy && (!T.paused || T.end)) { // sim applies T.speed itself; the AI gets the scaled time
    if (!T.end) { const ad = real * (T.speed || 1); aiStep(T, ad, 'E'); if (T.autoA) aiStep(T, ad, 'A'); }
    step(T, T.end ? real * 0.3 : real); // slow-mo beat after the end
  }
  if (T.end && !ui.done) finish();
  if (ui.endT > 0 && (ui.endT -= real) <= 0) showReport(ui.res);
  T.sel = T.sel.filter(id => { const s = sqById(T, id); return s && alive(s); });
  draw(T, real); overlay(now); updateHud(T, ui);
}

function finish() {
  ui.done = true; cancel(); T.sel = [];
  const r = result(T), won = !!r.won, hp = cl(+r.hp || 0, 0, 1), kills = r.kills | 0;
  const stars = won ? (hp >= 0.7 ? 3 : hp >= 0.35 ? 2 : 1) : 0;
  ui.res = { won, stars, hp, stat: r.stat, msg: ledResult(O, won, hp, kills) };
  emit('mini:end', { won, kills, stars, hp });
  ui.endT = 2; banner(won ? 'Victory' : 'Defeat', won ? 'win' : 'lose');
}

// world-anchored DOM bits: deploy zone, order marker, artillery reticle; viewport for the minimap
function overlay(now) {
  const a = screenToWorld(T, 0, 0), b = screenToWorld(T, W, H); ui.view = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  if (ui.deploy) box($('#tdz'), T.dz.A);
  if (ui.deploy && T.trn) { // trench button: what a tap would do for the selected squad
    const s = T.sel.length === 1 && sqById(T, T.sel[0]), here = s && trenchAt(T, s), left = T.trn.max - T.trn.list.length;
    const lab = (here ? 'Fill in trench' : `Dig trench · ${left} left`) + (s && canDig(s) && (here || left > 0) ? '' : ' ');
    if (ui.dl !== lab) { ui.dl = lab; const b = $('#tdig'); b.textContent = lab.trim(); b.classList.toggle('off', lab.endsWith(' ')); }
  }
  const m = ui.mark; if (m) { const p = worldToScreen(T, m.x, m.y); const e = $('#tmk'); e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; if (now - m.t > 1000) ui.mark = null; }
  const r = $('#tret');
  if (ui.sup && ui.ret) {
    const p = worldToScreen(T, ui.ret.x, ui.ret.y), d = SUPPORT[ui.sup].r * 2 * T.cam.z;
    Object.assign(r.style, { left: p.x - d / 2 + 'px', top: p.y - d / 2 + 'px', width: d + 'px', height: d + 'px' });
    r.className = 'on ' + ui.sup;
  } else if (r.className) r.className = '';
}
function box(el, z) { const p = worldToScreen(T, z.x, z.y), q = worldToScreen(T, z.x + z.w, z.y + z.h); Object.assign(el.style, { left: p.x + 'px', top: p.y + 'px', width: q.x - p.x + 'px', height: q.y - p.y + 'px' }); }
function banner(t, c = '') { const b = $('#tban'); b.textContent = t; b.className = ''; void b.offsetWidth; b.className = 'go ' + c; }
const ATKTX = '<b>Deploy</b>Drag squads inside the highlighted zone. Tap a squad, then the ground, to place it.',
  DEFTX = '<b>Prepare the defence</b>Drag squads into the rings around your flags. Select infantry and dig a trench: troops in it are much harder to hit.';
function note(t) { T.msgs.push({ t, side: 'N', life: 3 }); }
function hint() { $('#thtx').textContent = ui.ret ? 'Adjust target' : 'Tap the target'; $('#tfire').disabled = !ui.ret; $('#tfire').textContent = ui.sup === 'smoke' ? 'Smoke' : 'Fire'; }
function cancel() { ui.sup = null; ui.ret = null; root.classList.remove('tgt'); }
function fire() {
  if (!ui.sup || !ui.ret || !T) return;
  const k = ui.sup, { x, y } = ui.ret;
  if (k === 'air' ? callAir(T, 'A', x, y) : callArty(T, 'A', k, x, y)) mark(x, y, 'attack'); cancel();
}

// ---------- camera (convention-free: works through screenToWorld only) ----------
function anchor(w, sx, sy) { const c = screenToWorld(T, sx, sy); T.cam.x += w.x - c.x; T.cam.y += w.y - c.y; }
function clamp() { // keep the map on screen; y gets extra slack for the HUD bars
  if (!T) return; const a = screenToWorld(T, 0, 0), b = screenToWorld(T, W, H);
  for (const [k, lim, m] of [['x', T.W, 12], ['y', T.H, (ui && ui.deploy ? 200 : 100) / T.cam.z]]) {
    const lo = a[k], hi = b[k];
    if (hi - lo >= lim + 2 * m) T.cam[k] += lim / 2 - (lo + hi) / 2;
    else if (lo < -m) T.cam[k] += -m - lo;
    else if (hi > lim + m) T.cam[k] -= hi - lim - m;
  }
}
function zoomAt(sx, sy, z) { const w = screenToWorld(T, sx, sy); T.cam.z = cl(z, ZMIN, ZMAX); anchor(w, sx, sy); clamp(); }
function center(x, y, sy = H * 0.47) { anchor({ x, y }, W / 2, sy); clamp(); }

// ---------- input ----------
const P = new Map(); let g = null;
const own = (sx, sy, r = 30) => pick(sx, sy, r, s => s.side === 'A');
const foe = (sx, sy) => pick(sx, sy, 34, s => s.side === 'E' && s.seen);
function pick(sx, sy, r, f) {
  let best = null, bd = r * r;
  for (const s of T.sq) {
    if (!alive(s) || !f(s)) continue;
    const pts = s.veh ? [s.veh] : [s, ...s.men.filter(m => m.st !== 'dead')];
    for (const q of pts) { const p = worldToScreen(T, q.x, q.y), d = (p.x - sx) ** 2 + (p.y - sy) ** 2; if (d < bd) { bd = d; best = s; } }
  }
  return best;
}
const two = () => { const [a, b] = [...P.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
function down(e) {
  if (!T || T.end) return; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* synthetic */ }
  P.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (P.size === 2) { if (g) clearTimeout(g.lp); const t = two(); g = { pinch: 1, d: t.d, z: T.cam.z, w: screenToWorld(T, t.x, t.y) }; return; }
  if (P.size > 2) return;
  const x = e.clientX, y = e.clientY, s = own(x, y);
  const nearRet = ui.sup && ui.ret && (() => { const p = worldToScreen(T, ui.ret.x, ui.ret.y); return Math.hypot(p.x - x, p.y - y) < Math.max(40, SUPPORT[ui.sup].r * T.cam.z); })();
  g = { x0: x, y0: y, moved: 0, s: ui.sup ? null : s, ret: nearRet, w: screenToWorld(T, x, y) };
  if (s && !ui.sup) g.lp = setTimeout(() => { if (g && !g.moved && !g.pinch) { g.done = 1; toggle(s); try { navigator.vibrate && navigator.vibrate(15); } catch (_) { /* no */ } } }, 450);
}
function move(e) {
  if (!T || !P.has(e.pointerId)) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!g) return;
  if (g.pinch) { if (P.size < 2) return; const t = two(); T.cam.z = cl(g.z * t.d / g.d, ZMIN, ZMAX); anchor(g.w, t.x, t.y); clamp(); return; }
  const x = e.clientX, y = e.clientY;
  if (!g.moved && Math.hypot(x - g.x0, y - g.y0) > 9) { g.moved = 1; clearTimeout(g.lp); }
  if (!g.moved) return;
  const w = screenToWorld(T, x, y);
  if (ui.deploy && g.s) { place(g.s, w.x, w.y); T.sel = [g.s.id]; }
  else if (g.ret) { ui.ret = w; }
  else { anchor(g.w, x, y); clamp(); }
}
function up(e) {
  if (!P.has(e.pointerId)) return; P.delete(e.pointerId);
  if (!g) return;
  if (g.pinch) { if (!P.size) g = null; return; }
  clearTimeout(g.lp);
  if (!g.moved && !g.done && T && !T.end) tap(e.clientX, e.clientY);
  g = null;
}
function toggle(s) { const i = T.sel.indexOf(s.id); if (i < 0) T.sel = [...T.sel, s.id]; else T.sel = T.sel.filter(id => id !== s.id); }
function tap(x, y) {
  const w = screenToWorld(T, x, y), now = performance.now(), lt = ui.lastTap;
  const dbl = lt && now - lt.t < 320 && Math.hypot(lt.x - x, lt.y - y) < 40; ui.lastTap = dbl ? null : { t: now, x, y };
  if (ui.sup) { ui.ret = w; hint(); return; }
  const s = own(x, y);
  if (s) { T.sel = T.sel.length === 1 && T.sel[0] === s.id ? [] : [s.id]; return; }
  if (dbl) { zoomAt(x, y, T.cam.z < 1.2 ? Math.max(T.cam.z * 1.8, 1.2) : 0.7); return; }
  if (!T.sel.length) return;
  if (ui.deploy) { const q = sqById(T, T.sel[0]); if (q) place(q, w.x, w.y); return; }
  const f = foe(x, y);
  if (f) { give('attack', f.x, f.y, f.id); return; }
  give(ui.om || 'move', w.x, w.y); ui.om = null;
}
function give(t, x, y, tgt) {
  const ids = T.sel.filter(id => { const s = sqById(T, id); return s && alive(s); }); if (!ids.length) return;
  if (ids.length > 1 && x !== undefined && !tgt && t !== 'retreat') { // spread a group into a line across the direction of travel
    const sq = ids.map(id => sqById(T, id)), cx = sq.reduce((v, s) => v + s.x, 0) / sq.length, cy = sq.reduce((v, s) => v + s.y, 0) / sq.length;
    const d = Math.hypot(x - cx, y - cy) || 1, px = -(y - cy) / d, py = (x - cx) / d, gap = 46;
    sq.sort((a, b) => (a.x - cx) * px + (a.y - cy) * py - ((b.x - cx) * px + (b.y - cy) * py));
    let ok = false;
    sq.forEach((s, i) => {
      const o = (i - (sq.length - 1) / 2) * gap; let tx = x + px * o, ty = y + py * o;
      for (let k = 0; k < 6 && !passable(T, tx, ty, !!s.veh); k++) { tx += (x - tx) * 0.35; ty += (y - ty) * 0.35; }
      if (!passable(T, tx, ty, !!s.veh)) { tx = x; ty = y; }
      ok = order(T, [s.id], { t, x: tx, y: ty }) || ok;
    });
    if (ok) mark(x, y, t); return;
  }
  if (order(T, ids, { t, x, y, tgt }) && x !== undefined) mark(x, y, t);
}
function mark(x, y, k) { ui.mark = { x, y, t: performance.now() }; const e = $('#tmk'); e.className = ''; void e.offsetWidth; e.className = 'go ' + k; }
// deploy: move a squad (bodies keep their formation) onto passable ground inside our zone, or (defending) the nearest flag ring
function place(s, x, y) {
  const z = T.dz.A, c = [[cl(x, z.x + 12, z.x + z.w - 12), cl(y, z.y + 12, z.y + z.h - 12)]];
  for (const r of T.pz || []) { const d = Math.hypot(x - r.x, y - r.y), k = d > r.r - 10 ? (r.r - 10) / d : 1; c.push([r.x + (x - r.x) * k, r.y + (y - r.y) * k]); }
  [x, y] = c.reduce((b, p) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(b[0] - x, b[1] - y) ? p : b);
  if (!passable(T, x, y, !!s.veh)) return;
  moveSq(s, x, y);
}

window.__tac = { get: () => T, start: startTac, order: (ids, o) => order(T, ids, o), sup: (k, x, y) => k === 'air' ? callAir(T, 'A', x, y) : callArty(T, 'A', k, x, y) };

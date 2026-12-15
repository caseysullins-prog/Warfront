// Personal battles: entry point, input, HUD and result. Two modes share the engine in kit.js:
// defense.js ("Hold the Line", mode 'def') and assault.js ("Breakthrough", mode 'atk').
// startMini({mode:'atk'|'def', reg, A, D, b?, comp?}) — A = your strength, D = enemy strength,
// comp = optional {inf,tank,arty,heli,drone} committed units. Outcome goes to ledResult() in sim.
import { G, MODE, nm, rank, AB } from '../core/state.js';
import { ledResult } from '../core/sim.js';
import { emit } from '../core/bus.js';
import { M, W, setM, initKit, sizeKit, cl, rr, WP, UT, mk, common, units, mg, special, himars, boom, setup, cdOf, banner, drawWorld, drawOverlay } from './kit.js';
import { defense } from './defense.js';
import { assault } from './assault.js';

const $ = s => document.querySelector(s);
const CSS = `.cmd{position:absolute;left:0;right:0;bottom:calc(74px + env(safe-area-inset-bottom));display:flex;gap:5px;padding:0 8px 2px}
.cmd .btn{flex:1;min-width:0;min-height:50px;padding:4px 2px;background:rgba(26,32,22,.92);border-color:#4b5642;font:600 14px Oswald,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.15}
.cmd .btn small{font:500 10px Inter,sans-serif;opacity:.85}.cmd .btn.on{border-color:#4a90e2;color:#9fd0ff;box-shadow:inset 0 0 0 1px #4a90e2}.cmd .btn:disabled{opacity:.45}
.cpb{flex:0 0 54px;position:relative;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:8px;background:rgba(10,12,8,.85);border:1px solid #4b5642;color:#f0c419;font:700 18px Oswald,sans-serif;line-height:1}
.cpb small{font:500 10px Inter,sans-serif;color:#a3ab98}.cpb i{position:absolute;left:0;right:0;bottom:0;background:rgba(74,144,226,.35)}.cpb b,.cpb small{position:relative}
#mgo{position:absolute;right:12px;min-width:120px;min-height:52px;font:700 20px Oswald,sans-serif;letter-spacing:.06em;background:#f0c419;color:#141006;border-color:#f0c419}`;
let ov, cv, mode;

export function initBattle() {
  ov = $('#ov'); cv = $('#cv'); initKit(cv);
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  addEventListener('resize', () => { if (M) fit(); });
  const aim = e => { M.sx = e.clientX; M.sy = e.clientY; M.ax = M.sx; M.ay = M.sy + M.cam; };
  cv.addEventListener('pointerdown', e => {
    if (!M || M.end) return; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* synthetic */ }
    aim(e);
    if (M.hx) { if (M.sy < M.line && mode.useHim()) himars(M.ax, M.ay); M.hx = false; return; }
    if (M.w !== 'mg') return special();
    if (mode.tap(M.ax, M.ay)) return;
    M.fire = 1; if (M.cd <= 0) mg();
  });
  cv.addEventListener('pointermove', e => { if (M && M.fire) aim(e); });
  const up = () => { if (M) M.fire = 0; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('#wbar').addEventListener('click', e => {
    const b = e.target.closest('[data-w]'); if (!b || b.disabled || !M || M.end) return;
    M.w = M.w === b.dataset.w ? 'mg' : b.dataset.w; M.hx = false; emit('mini:weapon', M.w);
  });
  $('#cmd').addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (!b || b.disabled || !M || M.end) return; const k = b.dataset.c;
    if (k === 'him') { M.hx = !M.hx; M.w = 'mg'; } else { M.sel = M.mode === 'def' && M.sel === k ? null : k; M.hx = false; }
    emit('mini:weapon', k);
  });
  $('#mgo').onclick = () => { if (M && M.ph === 'deploy') M.dt = 0; };
  $('#back').onclick = () => { setM(null); ov.hidden = true; G.paused = false; emit('change'); emit('mini:close'); };
  window.__mini = { get: () => M, start: startMini }; // test hook
}

function fit() {
  sizeKit(cv); M.line = Math.round($('#cmd').getBoundingClientRect().top - 66); M.gx = W / 2;
  $('#mgo').style.top = (M.line - 76) + 'px'; mode.layout();
}

export function startMini(o) {
  G.paused = true; ov.hidden = false; $('#mres').hidden = true;
  mode = o.mode === 'atk' ? assault : defense;
  const env = setup(o);
  setM(Object.assign({}, o, {
    bio: env.bio, B: env.B, mod: env.mod, arm: env.arm, air: env.air, eh: env.eh,
    u: [], fx: [], tr: [], pr: [], hm: [], tel: [], lt: [], fl: [], wx: [], bq: [], slots: null,
    k: 0, st: 0, best: 0, lk: -9, time: 0, shots: 0, hits: 0, lost: 0, cd: 0, cds: { gl: 0, jav: 0, air: 3 },
    w: 'mg', fire: 0, sh: 0, hurt: 0, co: null, call: null, jet: null, end: 0, won: null, rk: rank(), last: performance.now(),
    cam: 0, camT: 0, flt: 1, pow: 1 + 0.04 * rank(), sel: null, hx: false, hold: 0, under() {}, onOverrun() {}, lineFire: null, mortarHit: null,
  }));
  $('#cmd').innerHTML = '<div class="cpb"><i></i><b></b><small></small></div>' + mode.cards.map(k => `<button class="btn" data-c="${k}">${k === 'him' ? MODE.short.arty : UT[k].n}<small></small></button>`).join('');
  for (const b of document.querySelectorAll('#wbar [data-w],#cmd [data-c]')) b._s = null;
  fit(); M.sx = W / 2; M.sy = M.line * 0.5; M.ax = M.sx; M.ay = M.sy + M.cam;
  banner(o.mode === 'atk' ? 'BREAKTHROUGH' : 'HOLD THE LINE', M.mod.n + ': ' + M.mod.d, 2.6);
  mode.init(o); M.ay = M.sy + M.cam;
  // air support from committed helicopters and drones flies over your line
  const c = o.comp || { heli: o.A > 40 ? 1 : 0 };
  for (let i = 0; i < Math.min(2, Math.ceil(c.heli || 0)); i++) mk('A', 'ah', (i ? 0.74 : 0.26) * W, 0, { fx: i ? 0.74 : 0.26, oy: -56, st: 1 });
  if (c.drone) mk('A', 'uav', W / 2, 0, { fx: 0.5, oy: -110, st: 1 });
  $('#mt').textContent = (o.mode === 'atk' ? 'Breakthrough: ' : 'Hold the line: ') + nm(o.reg);
  emit('mini:start', o);
  const m = M; requestAnimationFrame(function f(now) { if (M !== m) return; step(now); requestAnimationFrame(f); });
}

function step(now) {
  const dt = Math.min(0.05, (now - M.last) / 1000); M.last = now; M.time += dt;
  M.gy = M.cam + M.line + 30; M.ay = M.sy + M.cam;
  if (!M.end) { mode.step(dt); units(dt); if (M.won !== null) finish(M.won); }
  else if (M.endT > 0 && (M.endT -= dt) <= 0) showRes();
  common(dt); drawWorld(); drawOverlay(); hud();
}

function finish(w) {
  M.end = 1; M.fire = 0; M.endT = 1.4; M.hx = false;
  const r = mode.result(w), hp = r.hp, st = w ? (hp >= 0.7 ? 3 : hp >= 0.35 ? 2 : 1) : 0;
  if (!w) for (let i = 0; i < 6; i++) boom(rr(0, W), M.cam + M.line, 14, '#ff5a3a', 120);
  M.res = { w, st, hp, stat: r.stat, msg: ledResult(M, w, hp, M.k) };
  emit('mini:end', { won: w, kills: M.k, stars: st, hp });
}
function showRes() {
  const { w, st, stat, msg } = M.res;
  $('#mrh').textContent = w ? 'Victory' : 'Defeat'; $('#mrh').className = w ? 'y' : 'r';
  document.querySelectorAll('#mstars i').forEach((s, i) => { s.className = i < st ? 'on' : ''; s.style.animationDelay = (0.2 + i * 0.25) + 's'; });
  $('#mstat').textContent = `${stat} · best streak ${M.best} · accuracy ${M.shots ? Math.round(M.hits / M.shots * 100) : 0}%`;
  $('#mrp').textContent = msg; $('#mres').hidden = false;
}

// ---- HUD (DOM writes only when something changed) ----
const txt = (s, v) => { const e = $(s); if (e.textContent !== v) e.textContent = v; };
function hud() {
  const h = mode.hud(), bar = cl(h.bar, 0, 100);
  $('#mhp').style.width = bar + '%'; $('#mhp').style.background = bar > 50 ? '#7ddc8a' : bar > 25 ? '#f0c419' : '#ff6a4a';
  txt('#mwave', h.wave); txt('#mlbl', h.lbl); txt('#mleft', h.left); txt('#mk', M.k + ' kills');
  txt('.cpb b', String(h.badge[0])); txt('.cpb small', h.badge[1]); $('.cpb i').style.height = h.badge[2] * 100 + '%';
  const go = $('#mgo'); go.hidden = !h.go || !!M.end; if (h.go) txt('#mgo', h.go);
  for (const b of document.querySelectorAll('#cmd [data-c]')) {
    const k = b.dataset.c, c = h.card(k), on = k === 'him' ? M.hx : (c.on != null ? c.on : M.sel === k), s = c.dis + '|' + c.sm + '|' + on + '|' + M.end;
    if (b._s === s) continue; b._s = s; b.disabled = !!c.dis || !!M.end; b.classList.toggle('on', !!on); b.querySelector('small').textContent = k === 'him' && on ? 'Tap target' : c.sm;
  }
  for (const b of document.querySelectorAll('#wbar [data-w]')) {
    const w = b.dataset.w, lock = M.rk < WP[w].r, cd = M.cds[w] || 0, sel = M.w === w, full = cdOf(w);
    const s = lock + '|' + Math.ceil(cd) + '|' + sel + '|' + M.end; if (b._s === s) { if (cd) b.querySelector('i').style.height = cd / full * 100 + '%'; continue; } b._s = s;
    b.disabled = lock || cd > 0 || !!M.end; b.classList.toggle('on', sel || (w === 'mg' && M.w === 'mg'));
    b.querySelector('small').textContent = lock ? 'Needs ' + AB[WP[w].r] : cd > 0 ? Math.ceil(cd) + 's' : w === 'mg' ? 'Hold' : sel ? 'Tap target' : 'Ready';
    b.querySelector('i').style.height = (cd ? cd / full * 100 : 0) + '%';
  }
}

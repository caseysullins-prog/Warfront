// Personal battles: entry point, input, HUD and result. Two modes share the engine in kit.js:
// defense.js ("Hold the Line", mode 'def') and assault.js ("Breakthrough", mode 'atk').
// startMini({mode:'atk'|'def', reg, A, D, b?, comp?}) — A = your strength, D = enemy strength,
// comp = optional {inf,tank,arty,heli,drone} committed units. Outcome goes to ledResult() in sim.
import { G, MODE, nm, rank, AB } from '../core/state.js';
import { ledResult } from '../core/sim.js';
import { emit } from '../core/bus.js';
import { M, W, setM, initKit, sizeKit, cl, rr, WP, UT, mk, common, units, mg, special, himars, boom, setup, cdOf, banner, drawWorld, drawOverlay, teamCol } from './kit.js';
import { defense } from './defense.js';
import { assault } from './assault.js';

const $ = s => document.querySelector(s);
// Battle HUD skin. Sizes that feed the layout (command row height, weapon bar height) match the base sheet.
const CSS = `#ov{--tc:#4a90e2;--ol:#4b5642}
.mh{padding:8px 12px 12px;padding-top:max(8px,env(safe-area-inset-top));gap:5px 8px;background:linear-gradient(rgba(12,16,10,.95),rgba(12,16,10,.74) 68%,rgba(12,16,10,0));font:600 12px Inter,sans-serif;text-shadow:0 1px 2px #000}
.mh b{font:600 15px Oswald,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#dfe2d2;display:flex;align-items:center;gap:8px}
.mh b::before{content:"";width:4px;height:15px;background:var(--y);transform:skewX(-14deg)}
.mh b::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--ol),transparent)}
#mwave{background:var(--y);color:#141006;font:700 12px Oswald,sans-serif;letter-spacing:.07em;text-transform:uppercase;padding:3px 10px;clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%);text-shadow:none}
#mlbl{color:#a3ab98;text-transform:uppercase;letter-spacing:.1em;font-size:10px}
.mh .hp{position:relative;height:12px;border-radius:3px;background:rgba(0,0,0,.6);border:1px solid var(--ol);box-shadow:inset 0 1px 2px #000}
.mh .hp::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 1px),rgba(0,0,0,.5) calc(10% - 1px) 10%)}
.mh .hp i{box-shadow:inset 0 2px 0 rgba(255,255,255,.28)}
#mleft{font:600 14px Oswald,sans-serif;letter-spacing:.05em;text-transform:uppercase;text-align:right}
#mk{font:600 12px Oswald,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:var(--y);border:1px solid rgba(240,196,25,.45);border-radius:3px;padding:2px 7px;background:rgba(0,0,0,.45)}
.cmd{position:absolute;left:0;right:0;bottom:calc(74px + env(safe-area-inset-bottom));display:flex;gap:5px;padding:0 8px 2px}
.cmd .btn,.wbar .btn{position:relative;overflow:hidden;border-radius:6px;border:1px solid var(--ol);background:linear-gradient(#2b3424,#151a11);box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 2px 6px rgba(0,0,0,.5);color:#e8ebdc;text-transform:uppercase;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1}
.cmd .btn svg,.wbar .btn svg{display:block;fill:currentColor;flex:none}
.cmd .btn{flex:1;min-width:0;height:50px;min-height:50px;padding:2px;font:600 11px Oswald,sans-serif;letter-spacing:.05em}
.cmd .btn svg{width:27px;height:17px}
.cmd .btn small{font:600 9.5px Inter,sans-serif;opacity:1;color:var(--y);text-transform:none;letter-spacing:0;white-space:nowrap}
.cmd .btn.on{border-color:var(--tc);color:#fff;box-shadow:inset 0 0 0 1px var(--tc),inset 0 -16px 18px -10px var(--tc),0 0 12px -2px var(--tc)}
.cmd .btn.on::after{content:"";position:absolute;top:0;left:0;right:0;height:3px;background:var(--tc)}
.cmd .btn:disabled{opacity:.45;filter:saturate(.3)}
.cpb{flex:0 0 54px;height:50px;position:relative;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:6px;background:linear-gradient(#1c2116,#0b0e08);border:1px solid #6b5a12;box-shadow:inset 0 0 0 1px rgba(240,196,25,.14),0 2px 6px rgba(0,0,0,.5);color:var(--y);font:700 20px Oswald,sans-serif;line-height:1}
.cpb small{font:600 9px Inter,sans-serif;color:#a3ab98;letter-spacing:.1em;text-transform:uppercase;margin-top:2px}
.cpb i{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(rgba(240,196,25,.4),rgba(240,196,25,.12));box-shadow:0 -1px 0 rgba(240,196,25,.7)}.cpb b,.cpb small{position:relative}
.wbar{background:linear-gradient(rgba(8,10,6,0),rgba(8,10,6,.92) 42%)}
.wbar .btn{font:600 13px Oswald,sans-serif;letter-spacing:.06em;padding:3px 2px}
.wbar .btn svg{width:30px;height:18px;margin-bottom:1px}
.wbar .btn small{font:600 10px Inter,sans-serif;opacity:.85;text-transform:none;letter-spacing:0}
.wbar .btn i{top:0;height:auto;background:conic-gradient(rgba(0,0,0,.66) calc(var(--cd,0)*1%),transparent 0)}
.wbar .btn.on{border-color:var(--y);color:var(--y);box-shadow:inset 0 0 0 1px var(--y),inset 0 -18px 20px -12px rgba(240,196,25,.55),0 0 12px -3px var(--y)}
.wbar .btn:disabled{opacity:1;color:#8f9684}.wbar .btn.lock{opacity:.42}
#mgo{position:absolute;right:12px;min-width:120px;min-height:52px;border-radius:6px;font:700 20px Oswald,sans-serif;letter-spacing:.1em;background:linear-gradient(#ffdf52,#e2a80c);color:#141006;border:1px solid #fff0a0;box-shadow:0 0 0 2px rgba(20,16,6,.7),0 4px 18px rgba(240,196,25,.45);animation:mgo 1.1s ease-in-out infinite}
@keyframes mgo{50%{box-shadow:0 0 0 2px rgba(20,16,6,.7),0 4px 26px 4px rgba(240,196,25,.7)}}
#mres{background:radial-gradient(ellipse at 50% 42%,rgba(14,18,10,.6),rgba(0,0,0,.92));backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
#mres .dlg{--rc:var(--y);position:relative;overflow:hidden;padding:0 0 16px;border-radius:10px;border:1px solid var(--ol);background:linear-gradient(#222a1c,#11150d);box-shadow:0 24px 60px rgba(0,0,0,.75),inset 0 1px 0 rgba(255,255,255,.07);animation:rin .4s cubic-bezier(.2,1.25,.4,1) backwards}
#mres.lose .dlg{--rc:#e0513b}
@keyframes rin{from{transform:translateY(24px) scale(.94);opacity:0}}
.rhd{position:relative;padding:20px 16px 12px;border-bottom:1px solid var(--ol);background:repeating-linear-gradient(-45deg,rgba(255,255,255,.03) 0 8px,transparent 8px 16px),radial-gradient(ellipse at 50% 0,color-mix(in srgb,var(--rc) 30%,transparent),transparent 75%)}
.rhd::before{content:"";position:absolute;left:0;right:0;top:0;height:4px;background:var(--rc)}
.rhd span{font:600 10px Inter,sans-serif;letter-spacing:.24em;text-transform:uppercase;color:#a3ab98}
#mres h2{font:700 56px/1 Oswald,sans-serif;letter-spacing:.07em;margin:6px 0 0;color:var(--rc);text-shadow:0 3px 0 rgba(0,0,0,.55)}
#mstars{gap:12px;margin:16px 0 8px;filter:drop-shadow(0 3px 0 rgba(0,0,0,.6))}
#mstars i{width:52px;height:52px;background:#2b3325}#mstars i:nth-child(2){width:64px;height:64px;margin-top:-8px}
#mstars i.on{background:linear-gradient(#fff0a0,#f0c419 50%,#c48a06);animation:pop .45s cubic-bezier(.2,1.6,.4,1) backwards}
#mstat{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:8px 14px 4px;margin:0}
#mstat div{background:rgba(0,0,0,.34);border:1px solid #333d2c;border-radius:6px;padding:8px 2px 6px;min-width:0}
#mstat b{display:block;font:600 21px/1.1 Oswald,sans-serif;color:#eceee4}#mstat b.t{font-size:13px;line-height:1.75;text-transform:uppercase;letter-spacing:.03em}
#mstat span{display:block;font:600 9px Inter,sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#a3ab98;margin-top:2px}
#mrp{margin:10px 18px 14px;font-size:13px;line-height:1.45;color:#c9cebd}
#back{width:calc(100% - 28px);min-height:50px;border-radius:6px;background:linear-gradient(#ffdf52,#e2a80c);border:1px solid #fff0a0;color:#141006;font:700 17px Oswald,sans-serif;letter-spacing:.12em;text-transform:uppercase;box-shadow:0 4px 14px rgba(0,0,0,.5)}`;
// card and weapon icons (32x20, drawn in currentColor)
const svg = d => `<svg viewBox="0 0 32 20" aria-hidden="true">${d}</svg>`;
const ICON = {
  rifle: svg('<path d="M2 8h16l2-2h8v2h-3v2h-7l-1 2h-3l1-2H9l-2 6H4l1-6H2z"/>'),
  mg: svg('<path d="M3 6h15V4h3v2h9v2h-9v2h-5l4 8h-2l-4-7-4 7H8l4-8H3z"/>'),
  jav: svg('<path d="M2 6h21l6-2v9l-6-2H2z"/><path d="M9 12h3v6H9zM16 12h2v3h-2z"/>'),
  tank: svg('<path d="M9 4h9l1 3h5V6h7v2h-7v1l4 2v2H4v-2l4-2z"/><rect x="2" y="13" width="28" height="6" rx="3"/>'),
  him: svg('<path d="M2 12h24v3H2z"/><path d="M5 9l18-8 2 4L7 13z"/><circle cx="7" cy="17" r="2.4"/><circle cx="15" cy="17" r="2.4"/><circle cx="23" cy="17" r="2.4"/>'),
  gl: svg('<circle cx="16" cy="12.5" r="6.5"/><path d="M13 3h6v3h-6zM19 3h6v2h-6z"/>'),
  air: svg('<path d="M30 10l-9-2-6-7h-3l3 7H8L5 5H3l1 5-1 5h2l3-3h7l-3 7h3l6-7z"/>'),
};
ICON.msl = svg('<path d="M3 10l5-3h14l7 3-7 3H8z"/><path d="M4 3l7 4H6zM4 17l7-4H6z"/>');
let ov, cv, mode;

export function initBattle() {
  ov = $('#ov'); cv = $('#cv'); initKit(cv);
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  // dress the static overlay markup: weapon icons, result card
  for (const b of document.querySelectorAll('#wbar [data-w]')) { const w = b.dataset.w; b.innerHTML = (w === 'jav' ? ICON.msl : ICON[w]) + `<span>${b.firstChild.textContent}</span><small></small><i></i>`; }
  $('#mres .dlg').innerHTML = '<div class="rhd"><span>After-action report</span><h2 id="mrh"></h2></div><div id="mstars"><i></i><i></i><i></i></div><div id="mstat"></div><p id="mrp"></p><button class="btn" id="back">Back to the map</button>';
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
    u: [], fx: [], tr: [], pr: [], hm: [], tel: [], lt: [], fl: [], wx: [], bq: [], wk: [], lz: rr(2, 5), lf: 0, lb: null, slots: null,
    k: 0, st: 0, best: 0, lk: -9, time: 0, shots: 0, hits: 0, lost: 0, cd: 0, cds: { gl: 0, jav: 0, air: 3 },
    w: 'mg', fire: 0, sh: 0, hurt: 0, co: null, call: null, jet: null, end: 0, won: null, rk: rank(), last: performance.now(),
    cam: 0, camT: 0, flt: 1, pow: 1 + 0.04 * rank(), sel: null, hx: false, hold: 0, under() {}, onOverrun() {}, lineFire: null, mortarHit: null,
  }));
  $('#cmd').innerHTML = '<div class="cpb"><i></i><b></b><small></small></div>' + mode.cards.map(k => `<button class="btn" data-c="${k}">${ICON[k]}<span>${k === 'him' ? MODE.short.arty : UT[k].n}</span><small></small></button>`).join('');
  for (const b of document.querySelectorAll('#wbar [data-w],#cmd [data-c]')) b._s = null;
  ov.style.setProperty('--tc', teamCol('A'));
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
  $('#mrh').textContent = w ? 'Victory' : 'Defeat'; $('#mres').className = w ? 'win' : 'lose';
  document.querySelectorAll('#mstars i').forEach((s, i) => { s.className = i < st ? 'on' : ''; s.style.animationDelay = (0.2 + i * 0.25) + 's'; });
  // stat line -> tiles: the number becomes the value, the rest the label
  $('#mstat').innerHTML = `${stat} · best streak ${M.best} · accuracy ${M.shots ? Math.round(M.hits / M.shots * 100) : 0}%`.split(' · ').map(p => {
    const m = p.match(/\d[\d/:%]*/); return m ? `<div><b>${m[0]}</b><span>${p.replace(m[0], '').trim()}</span></div>` : `<div><b class="t">${p}</b><span>outcome</span></div>`;
  }).join('');
  $('#mrp').textContent = msg; $('#mres').hidden = false;
}

// ---- HUD (DOM writes only when something changed) ----
const txt = (s, v) => { const e = $(s); if (e.textContent !== v) e.textContent = v; };
function hud() {
  const h = mode.hud(), bar = cl(h.bar, 0, 100);
  $('#mhp').style.width = bar + '%'; $('#mhp').style.background = bar > 50 ? 'linear-gradient(#9af0a4,#4fb863)' : bar > 25 ? 'linear-gradient(#ffe066,#d9a90c)' : 'linear-gradient(#ff8a6e,#d83a22)';
  txt('#mwave', h.wave); txt('#mlbl', h.lbl); txt('#mleft', h.left); txt('#mk', M.k + ' kills');
  txt('.cpb b', String(h.badge[0])); txt('.cpb small', h.badge[1]); $('.cpb i').style.height = h.badge[2] * 100 + '%';
  const go = $('#mgo'); go.hidden = !h.go || !!M.end; if (h.go) txt('#mgo', h.go);
  for (const b of document.querySelectorAll('#cmd [data-c]')) {
    const k = b.dataset.c, c = h.card(k), on = k === 'him' ? M.hx : (c.on != null ? c.on : M.sel === k), s = c.dis + '|' + c.sm + '|' + on + '|' + M.end;
    if (b._s === s) continue; b._s = s; b.disabled = !!c.dis || !!M.end; b.classList.toggle('on', !!on); b.querySelector('small').textContent = k === 'him' && on ? 'Tap target' : c.sm;
  }
  for (const b of document.querySelectorAll('#wbar [data-w]')) {
    const w = b.dataset.w, lock = M.rk < WP[w].r, cd = M.cds[w] || 0, sel = M.w === w, full = cdOf(w);
    const s = lock + '|' + Math.ceil(cd) + '|' + sel + '|' + M.end; if (b._s === s) { if (cd) b.querySelector('i').style.setProperty('--cd', cd / full * 100); continue; } b._s = s;
    b.disabled = lock || cd > 0 || !!M.end; b.classList.toggle('lock', lock); b.classList.toggle('on', sel || (w === 'mg' && M.w === 'mg'));
    b.querySelector('small').textContent = lock ? 'Needs ' + AB[WP[w].r] : cd > 0 ? Math.ceil(cd) + 's' : w === 'mg' ? 'Hold' : sel ? 'Tap target' : 'Ready';
    b.querySelector('i').style.setProperty('--cd', cd ? cd / full * 100 : 0);
  }
}

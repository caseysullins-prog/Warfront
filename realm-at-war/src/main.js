// Battle prototype: wires the simulation, the 3D view, touch controls and the HUD together.
import { createBattle, Battle, DT } from './sim/battle.js';
import { aiThink, aiDeploy } from './sim/ai.js';
import { ARMIES, ICON } from './sim/units.js';
import { lineLayout, groupLayout } from './sim/formation.js';
import { BattleView } from './render/view.js';
import { Sound } from './audio.js';
import { drawIcon } from './ui/icons.js';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'realm-at-war.battle.v1';
const store = {
  get() { try { return localStorage.getItem(SAVE_KEY); } catch { return null; } },
  set(v) { try { localStorage.setItem(SAVE_KEY, v); } catch { /* storage full or blocked */ } },
  clear() { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } },
};

const canvas = $('gl');
const view = new BattleView(canvas);
const sound = new Sound();
let b = null, P = 0, sel = [], speed = 1, paused = false, run = false, preview = null, acc = 0;
let cards = [], hudT = 0, lastSave = 0, started = false, resultShown = false;

function resize() { view.resize(window.innerWidth, window.innerHeight); }
window.addEventListener('resize', resize);
resize();

// ---------- battles ----------
function newBattle(seed = (Math.random() * 1e9) | 0) {
  b = createBattle({ seed, armies: [ARMIES.england, ARMIES.scotland], playerSide: 0 });
  aiDeploy(b, 1);
  setup();
}
function loadBattle(state) {
  b = new Battle(state);
  setup();
}
function setup() {
  P = b.s.playerSide;
  sel = []; preview = null; acc = 0; paused = false; resultShown = false;
  view.setBattle(b);
  buildCards();
  $('nameA').textContent = b.s.sides[P].name.replace('Kingdom of ', '');
  $('nameB').textContent = b.s.sides[1 - P].name.replace('Kingdom of ', '');
  $('result').hidden = true;
  phaseUi();
}

function saveNow() {
  if (b && b.s.phase !== 'over') store.set(b.save());
  lastSave = performance.now();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
window.addEventListener('pagehide', saveNow);

// ---------- HUD ----------
const SHORT = { general: 'Lord', knights: 'Knights', sergeants: 'Mounted Sergeants', spears: 'Spear Levy', serjeants: 'Spear Sergeants', menAtArms: 'Men-at-Arms', axemen: 'Axemen', archers: 'Archers', crossbows: 'Crossbows' };
function buildCards() {
  const box = $('cards');
  box.innerHTML = '';
  const side = b.s.sides[P];
  cards = b.s.units.filter((u) => u.side === P).map((u) => {
    const el = document.createElement('div');
    el.className = 'card';
    el.title = u.T.name;
    el.innerHTML = '<canvas width="116" height="112"></canvas><div class="st"></div><div class="n"></div><div class="hp"><i></i></div><div class="mo"><i></i></div>';
    const g = el.querySelector('canvas').getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 112);
    grd.addColorStop(0, side.color); grd.addColorStop(1, '#1a120a');
    g.fillStyle = grd; g.fillRect(0, 0, 116, 112);
    drawIcon(g, ICON[u.type], 58, 54, 74, side.color2);
    let lastTap = 0;
    el.addEventListener('click', (e) => {
      sound.unlock();
      const now = performance.now();
      if (now - lastTap < 320) { sel = [u.id]; focusUnit(u); }
      else if (e.shiftKey || sel.length === 0 || !sel.includes(u.id)) sel = e.shiftKey || sel.length ? [...new Set([...sel, u.id])] : [u.id];
      else sel = sel.filter((id) => id !== u.id);
      lastTap = now;
      refreshActions();
    });
    box.appendChild(el);
    return { u, el, n: el.querySelector('.n'), hp: el.querySelector('.hp i'), mo: el.querySelector('.mo i'), st: el.querySelector('.st') };
  });
}

function focusUnit(u) { view.cam.x = u.cx; view.cam.z = u.cz; view.cam.tdist = Math.min(view.cam.tdist, 90); }

function updateHud() {
  for (const c of cards) {
    const u = c.u;
    c.n.textContent = u.alive;
    c.hp.style.width = `${(100 * u.alive) / u.men}%`;
    c.mo.style.width = `${u.morale}%`;
    c.mo.style.background = u.state === 'rout' || u.state === 'shattered' ? '#777' : u.morale < 25 ? '#d9534f' : u.morale < 45 ? '#e8b83f' : '#7bb04a';
    c.el.classList.toggle('sel', sel.includes(u.id));
    c.el.classList.toggle('fight', u.engaged && u.alive > 0);
    c.el.classList.toggle('rout', u.state === 'rout' || u.state === 'shattered');
    c.el.classList.toggle('dead', u.alive === 0);
    c.st.textContent = u.state === 'rout' ? 'FLEE' : u.state === 'shattered' ? 'LOST' : u.state === 'waver' ? '!' : u.T.role === 'ranged' ? Math.round(u.ammo) : '';
  }
  const s0 = b.strength(P), s1 = b.strength(1 - P);
  $('barA').style.width = `${(100 * s0) / (s0 + s1 || 1)}%`;
  const t = Math.floor(b.s.time);
  $('clock').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

const ICONS = {
  run: '<svg viewBox="0 0 24 24"><path d="M13 4a2 2 0 1 0 0 .1M9 21l3-6 3 2v4M7 12l3-4 4 2 3 3M12 15l-2-5"/></svg>',
  halt: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  brace: '<svg viewBox="0 0 24 24"><path d="M4 20 20 4M9 20 20 9M4 15 15 4"/></svg>',
  loose: '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="1.5"/><circle cx="18" cy="6" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="6" cy="18" r="1.5"/><circle cx="18" cy="18" r="1.5"/></svg>',
  fire: '<svg viewBox="0 0 24 24"><path d="M5 19 19 5M19 5h-6M19 5v6"/></svg>',
  clear: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};
function refreshActions() {
  const box = $('actions');
  const units = selUnits();
  if (!units.length) { box.hidden = true; tipUpdate(); return; }
  const battle = b.s.phase === 'battle';
  const acts = [];
  if (battle) acts.push(['run', run ? 'Running' : 'Run', run]);
  if (battle) acts.push(['halt', 'Halt', false]);
  if (units.some((u) => u.T.canBrace)) acts.push(['brace', 'Brace', units.every((u) => !u.T.canBrace || u.stance === 'brace')]);
  if (units.some((u) => u.T.cls === 'inf')) acts.push(['loose', 'Loose', units.every((u) => u.T.cls !== 'inf' || u.stance === 'loose')]);
  if (units.some((u) => u.T.role === 'ranged')) { const on = units.filter((u) => u.T.role === 'ranged').every((u) => u.faw); acts.push(['fire', on ? 'Fire at will' : 'Hold fire', on]); }
  acts.push(['clear', 'Deselect', false]);
  box.innerHTML = acts.map(([k, label, on]) => `<button data-k="${k}" class="${on ? 'on' : ''}">${ICONS[k]}<span>${label}</span></button>`).join('');
  box.hidden = false;
  tipUpdate();
}
$('actions').addEventListener('click', (e) => {
  const k = e.target.closest('button')?.dataset.k;
  if (!k) return;
  const ids = sel.slice();
  if (k === 'run') { run = !run; b.setRun(ids, run); }
  else if (k === 'halt') b.halt(ids);
  else if (k === 'brace') b.setStance(ids.filter((id) => b.s.units[id].T.canBrace), 'brace');
  else if (k === 'loose') b.setStance(ids.filter((id) => b.s.units[id].T.cls === 'inf'), 'loose');
  else if (k === 'fire') { const r = ids.filter((id) => b.s.units[id].T.role === 'ranged'); const on = !r.every((id) => b.s.units[id].faw); b.setFireAtWill(r, on); }
  else if (k === 'clear') sel = [];
  refreshActions();
});

function tipUpdate() {
  const tip = $('tip');
  let t = '';
  if (b.s.phase === 'deploy') t = sel.length ? 'Drag on the ground to place the selected units' : 'Tap a card or a soldier to select a unit';
  else if (b.s.phase === 'battle' && sel.length) t = 'Tap ground to march · tap an enemy to attack · drag to form a line';
  tip.textContent = t; tip.hidden = !t;
}

function phaseUi() {
  const deploy = b.s.phase === 'deploy';
  $('begin').hidden = !deploy;
  const msg = $('msg');
  if (deploy) { msg.innerHTML = '<h2>Deployment</h2><p>Arrange your army inside the gold line</p>'; msg.hidden = false; }
  else msg.hidden = true;
  refreshActions();
}
$('begin').addEventListener('click', () => {
  sound.unlock();
  b.begin(); sel = []; phaseUi();
  toast('Sound the advance!', 'good');
});
$('bAll').addEventListener('click', () => {
  const mine = b.s.units.filter((u) => u.side === P && u.alive > 0).map((u) => u.id);
  sel = sel.length === mine.length ? [] : mine;
  refreshActions();
});
$('bPause').addEventListener('click', () => setPaused(!paused));
function setPaused(p) {
  paused = p;
  $('bPause').classList.toggle('on', paused);
  $('bPause').innerHTML = paused ? '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>';
}
$('bSpeed').addEventListener('click', () => {
  const opts = [1, 2, 3, 0.5];
  speed = opts[(opts.indexOf(speed) + 1) % opts.length];
  $('bSpeed').textContent = speed === 0.5 ? '½×' : `${speed}×`;
});
$('bSound').addEventListener('click', () => { sound.unlock(); sound.setOn(!sound.on); $('bSound').classList.toggle('on', !sound.on); $('bSound').style.opacity = sound.on ? 1 : 0.5; });
$('bMenu').addEventListener('click', () => { $('menu').hidden = false; });
$('mBack').addEventListener('click', () => { $('menu').hidden = true; });
$('mNew').addEventListener('click', () => { $('menu').hidden = true; store.clear(); newBattle(); });
$('mHelp').addEventListener('click', () => { $('menu').hidden = true; $('bResume').hidden = true; $('bFight').textContent = 'Back to battle'; $('title').hidden = false; });

function toast(text, kind = '') {
  const box = $('toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  box.prepend(el);
  while (box.children.length > 3) box.lastChild.remove();
  setTimeout(() => el.remove(), 3500);
}

function handleEvents() {
  for (const e of b.events) {
    if (e.k === 'rout') {
      const u = b.s.units[e.id];
      if (u.side === P) toast(`Your ${SHORT[u.type]} are fleeing!`, 'bad');
      else toast(`Their ${SHORT[u.type]} break and run!`, 'good');
    } else if (e.k === 'rally') {
      const u = b.s.units[e.id];
      if (u.side === P) toast(`Your ${SHORT[u.type]} have rallied`, 'good');
    } else if (e.k === 'genDead') {
      toast(e.side === P ? 'Your lord has fallen!' : 'Their lord has fallen!', e.side === P ? 'bad' : 'good');
    } else if (e.k === 'end') showResult();
  }
}

function showResult() {
  if (resultShown) return;
  resultShown = true;
  store.clear();
  const won = b.s.winner === P;
  const st = b.s.stats;
  const mine = st[P], theirs = st[1 - P];
  const ratio = theirs.lost / Math.max(1, mine.lost);
  const title = won ? (ratio > 2.5 ? 'Heroic Victory' : ratio > 1.2 ? 'Decisive Victory' : 'Close Victory') : (ratio < 0.4 ? 'Crushing Defeat' : 'Defeat');
  const tm = Math.floor(b.s.time);
  $('resBox').innerHTML = `<h1>${title}</h1><h3>${won ? 'The enemy flees the field' : 'Your army has broken'} after ${Math.floor(tm / 60)} min ${tm % 60} s</h3>
    <div class="stats"><div><b>${theirs.lost}</b><span>enemy fallen</span></div><div><b>${mine.lost}</b><span>of your men lost</span></div><div><b>${b.s.units.filter((u) => u.side !== P && (u.state === 'rout' || u.state === 'shattered')).length}</b><span>enemy units routed</span></div></div>
    <div class="btns"><button id="rWatch">Watch the field</button><button id="rAgain" class="main">Fight again</button></div>`;
  $('result').hidden = false;
  $('rWatch').onclick = () => { $('result').hidden = true; };
  $('rAgain').onclick = () => newBattle();
}

// ---------- input ----------
const selUnits = () => sel.map((id) => b.s.units[id]).filter((u) => u && u.alive > 0);
const pts = new Map();
let gest = null;

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  canvas.setPointerCapture(e.pointerId);
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pts.size === 2) {
    preview = null;
    const [p, q] = [...pts.values()];
    gest = { k: 'two', mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2, len: Math.hypot(p.x - q.x, p.y - q.y), ang: Math.atan2(q.y - p.y, q.x - p.x) };
  } else if (pts.size === 1) {
    gest = { k: 'maybe', id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), btn: e.button, shift: e.shiftKey };
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId)) return;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!gest) return;
  if (gest.k === 'two' && pts.size >= 2) {
    const [p, q] = [...pts.values()];
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, len = Math.hypot(p.x - q.x, p.y - q.y), ang = Math.atan2(q.y - p.y, q.x - p.x);
    panBy(mx - gest.mx, my - gest.my);
    if (gest.len > 10 && len > 10) view.cam.tdist = clampDist(view.cam.tdist * (gest.len / len));
    let da = ang - gest.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    view.cam.yaw -= da;
    Object.assign(gest, { mx, my, len, ang });
    return;
  }
  if (e.pointerId !== gest.id) return;
  const moved = Math.hypot(e.clientX - gest.sx, e.clientY - gest.sy);
  if (gest.k === 'maybe' && moved > 10) {
    if (gest.btn === 1 || gest.btn === 2) gest.k = 'rotate';
    else if (selUnits().length && b.s.phase !== 'over') { gest.k = 'line'; gest.A = view.ground(gest.sx, gest.sy); }
    else gest.k = 'pan';
  }
  if (gest.k === 'pan') panBy(e.clientX - gest.lx, e.clientY - gest.ly);
  else if (gest.k === 'rotate') { view.cam.yaw += (e.clientX - gest.lx) * 0.006; view.cam.tdist = clampDist(view.cam.tdist * Math.exp((e.clientY - gest.ly) * 0.004)); }
  else if (gest.k === 'line') {
    const B = view.ground(e.clientX, e.clientY);
    if (gest.A && B) preview = lineLayout(selUnits().filter((u) => b.active(u) || b.s.phase === 'deploy'), gest.A, B, view.camForward());
  }
  gest.lx = e.clientX; gest.ly = e.clientY;
});
const endPointer = (e) => {
  if (!pts.has(e.pointerId)) return;
  pts.delete(e.pointerId);
  if (gest && gest.k === 'two') { if (pts.size === 0) gest = null; else gest = { k: 'none' }; return; }
  if (!gest || e.pointerId !== gest.id) { if (pts.size === 0) gest = null; return; }
  if (gest.k === 'maybe' && performance.now() - gest.t < 700 && e.type === 'pointerup') tap(e.clientX, e.clientY, gest.shift, gest.btn === 2);
  else if (gest.k === 'line' && preview) { b.place(preview, run); if (b.s.phase === 'deploy') view.beforeStep(); }
  preview = null;
  gest = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.cam.tdist = clampDist(view.cam.tdist * Math.exp(e.deltaY * 0.0012)); }, { passive: false });

const clampDist = (d) => Math.max(16, Math.min(650, d));
function panBy(dx, dy) {
  const k = view.cam.dist * 0.0022 * (900 / Math.max(500, view.h));
  const c = view.cam, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  c.x += (rx * dx + fx * dy) * k; c.z += (rz * dx + fz * dy) * k;
}

function tap(x, y, shift, rightClick) {
  if (b.s.phase === 'over') return;
  const u = view.pickUnit(x, y);
  if (u && u.side === P && !rightClick) {
    sel = shift ? (sel.includes(u.id) ? sel.filter((i) => i !== u.id) : [...sel, u.id]) : [u.id];
  } else if (u && u.side !== P) {
    if (sel.length && b.s.phase === 'battle') { b.orderAttack(sel, u.id, run); flashCards(); }
  } else if (sel.length) {
    const g = view.ground(x, y);
    if (g) {
      const units = selUnits().filter((q) => b.active(q) || b.s.phase === 'deploy');
      b.place(groupLayout(units, g), run);
      if (b.s.phase === 'deploy') view.beforeStep();
    }
  }
  refreshActions();
}
function flashCards() { for (const c of cards) if (sel.includes(c.u.id)) { c.el.animate([{ transform: 'translateY(-4px)' }, { transform: 'none' }], 200); } }

const keys = new Set();
window.addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  if (e.key === ' ') { e.preventDefault(); setPaused(!paused); }
  if (e.key === 'Escape') { sel = []; refreshActions(); }
  if (e.key.toLowerCase() === 'r') { run = !run; b.setRun(sel, run); refreshActions(); }
  if (e.key.toLowerCase() === 'h') b.halt(sel);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); $('bAll').click(); }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
function keyPan(dt) {
  const s = view.cam.dist * 1.1 * dt;
  const c = view.cam, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  let f = 0, r = 0;
  if (keys.has('w') || keys.has('arrowup')) f += 1;
  if (keys.has('s') || keys.has('arrowdown')) f -= 1;
  if (keys.has('d') || keys.has('arrowright')) r += 1;
  if (keys.has('a') || keys.has('arrowleft')) r -= 1;
  if (keys.has('q')) c.yaw -= dt * 1.4;
  if (keys.has('e')) c.yaw += dt * 1.4;
  // screen right is (-cos yaw, sin yaw)
  c.x += (fx * f - Math.cos(c.yaw) * r) * s; c.z += (fz * f + Math.sin(c.yaw) * r) * s;
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (b) {
    if (b.s.phase === 'battle' && !paused && started) {
      acc += dt * speed;
      let n = 0;
      while (acc >= DT && n < 12) {
        view.beforeStep();
        b.step(DT);
        b.s.aiAcc = (b.s.aiAcc || 0) + DT;
        if (b.s.aiAcc >= 1) { b.s.aiAcc -= 1; aiThink(b, 1 - P); }
        acc -= DT; n++;
      }
      if (n === 12) acc = 0;
    } else if (b.s.phase === 'deploy') { view.beforeStep(); acc = 0; }
    // how loud the fighting is near the camera
    let melee = 0;
    for (const u of b.s.units) if (u.engaged && u.alive) melee += Math.exp(-Math.hypot(u.cx - view.cam.x, u.cz - view.cam.z) / (80 + view.cam.dist * 0.6));
    sound.frame(dt, b.events, paused ? 0 : melee);
    handleEvents();
    b.events.length = 0;
    keyPan(dt);
    view.render(Math.min(1, acc / DT), sel, preview, now / 1000, dt);
    hudT -= dt;
    if (hudT <= 0) { hudT = 0.2; updateHud(); }
    if (now - lastSave > 20000 && b.s.phase === 'battle') saveNow();
  }
  requestAnimationFrame(frame);
}

// ---------- boot ----------
function start(data) {
  const saved = data?.state ? null : store.get();
  if (data?.state) { loadBattle(data.state); if (data.cam) Object.assign(view.cam, data.cam); $('title').hidden = true; started = true; }
  else newBattle();
  $('bResume').hidden = !saved;
  $('bResume').onclick = () => { try { loadBattle(JSON.parse(saved)); } catch { newBattle(); } $('title').hidden = true; started = true; sound.unlock(); };
  $('bFight').onclick = () => { $('title').hidden = true; started = true; sound.unlock(); $('bFight').textContent = 'To battle'; };
  $('loading').hidden = true;
  requestAnimationFrame(frame);
}
window.claude?.hot?.snapshot?.(() => (b && b.s.phase !== 'over' ? { state: b.s, cam: { ...view.cam } } : {}));
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
window.__game = { get b() { return b; }, view, get sel() { return sel; }, set sel(v) { sel = v; refreshActions(); } };

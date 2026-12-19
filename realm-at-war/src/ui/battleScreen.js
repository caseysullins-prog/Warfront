// Battle screen: wires the battle simulation, the 3D view, touch controls and the HUD together.
// open({ armies, seed, playerSide, siege, onEnd }) starts a battle; onEnd(result) fires when the player leaves it.
import { createBattle, DT } from '../sim/battle.js';
import { aiThink, aiDeploy } from '../sim/ai.js';
import { ICON } from '../sim/units.js';
import { lineLayout, groupLayout } from '../sim/formation.js';
import { BattleView } from '../render/view.js';
import { Sound } from '../audio.js';
import { drawIcon } from './icons.js';

const $ = (id) => document.getElementById(id);

const canvas = $('gl');
const view = new BattleView(canvas);
const sound = new Sound();
let b = null, P = 0, sel = [], speed = 1, paused = false, run = false, preview = null, acc = 0;
let cards = [], hudT = 0, started = false, resultShown = false, opts = null, running = false;

// siege HUD: gate strength and the plaza capture, injected so the page needs no extra markup
const siegeCss = document.createElement('style');
siegeCss.textContent = `#siegeHud{position:absolute;left:max(8px,env(safe-area-inset-left));top:calc(max(8px,env(safe-area-inset-top)) + 58px);display:flex;gap:10px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:5px 10px;font:600 12px "Alegreya Sans",sans-serif;pointer-events:none;white-space:nowrap}
#siegeHud .g{display:flex;align-items:center;gap:5px}#siegeHud .bar{width:54px;height:7px;border-radius:4px;background:#0008;overflow:hidden}#siegeHud .bar i{display:block;height:100%;background:#c9a15a}
#siegeHud .cap .bar i{background:var(--red)}#siegeHud .eq{color:var(--dim)}#siegeHud svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
body.siege #toasts{top:100px}
@media (max-width:560px){#siegeHud{font-size:11px;gap:7px}#siegeHud .bar{width:36px}#siegeHud .eq{display:none}}`;
document.head.appendChild(siegeCss);
const siegeHud = document.createElement('div');
siegeHud.id = 'siegeHud'; siegeHud.hidden = true;
$('hud').appendChild(siegeHud);
const GATE_SVG = '<svg viewBox="0 0 24 24"><path d="M4 21V9l8-5 8 5v12M9 21v-6a3 3 0 0 1 6 0v6"/></svg>';
const FLAG_SVG = '<svg viewBox="0 0 24 24"><path d="M6 21V4M6 4h11l-2 4 2 4H6"/></svg>';

function resize() { view.resize(window.innerWidth, window.innerHeight); }
window.addEventListener('resize', resize);
resize();

// ---------- battles ----------
function newBattle() {
  const seed = opts.seed ?? ((Math.random() * 1e9) | 0);
  b = createBattle({ seed, armies: opts.armies, playerSide: opts.playerSide ?? 0, siege: opts.siege });
  aiDeploy(b, 1 - b.s.playerSide);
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
  buildSiegeHud();
  phaseUi();
}

function buildSiegeHud() {
  const g = b.s.siege;
  siegeHud.hidden = !g;
  document.body.classList.toggle('siege', !!g);
  if (!g) return;
  const gates = g.gates.map((G, k) => `<div class="g" title="Gate">${GATE_SVG}<div class="bar"><i id="sgG${k}"></i></div></div>`).join('');
  siegeHud.innerHTML = `${gates}<div class="g cap" title="Plaza">${FLAG_SVG}<div class="bar"><i id="sgCap"></i></div><span id="sgCapT"></span></div>${P === g.attacker && g.walls ? '<span class="eq" id="sgEq"></span>' : ''}`;
}
function updateSiegeHud() {
  const g = b.s.siege;
  if (!g) return;
  g.gates.forEach((G, k) => {
    const el = $(`sgG${k}`);
    el.style.width = `${(100 * G.hp) / G.max}%`;
    el.style.background = G.broken || G.open ? '#777' : G.hp < G.max * 0.4 ? '#d9534f' : '#c9a15a';
  });
  $('sgCap').style.width = `${(100 * g.capT) / 60}%`;
  $('sgCapT').textContent = g.capT > 0 ? `${Math.ceil(60 - g.capT)} s` : 'Plaza';
  const eq = $('sgEq');
  if (eq) {
    const rams = g.eng.filter((E) => E.k === 'ram' && E.st !== 'done').length, tw = g.eng.filter((E) => E.k === 'tower' && E.st !== 'dock').length;
    eq.textContent = `Rams ${rams} · Ladders ${g.eq.ladders} · Towers ${tw}`;
  }
}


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
  updateSiegeHud();
}

const ICONS = {
  run: '<svg viewBox="0 0 24 24"><path d="M13 4a2 2 0 1 0 0 .1M9 21l3-6 3 2v4M7 12l3-4 4 2 3 3M12 15l-2-5"/></svg>',
  halt: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  brace: '<svg viewBox="0 0 24 24"><path d="M4 20 20 4M9 20 20 9M4 15 15 4"/></svg>',
  loose: '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="1.5"/><circle cx="18" cy="6" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="6" cy="18" r="1.5"/><circle cx="18" cy="18" r="1.5"/></svg>',
  fire: '<svg viewBox="0 0 24 24"><path d="M5 19 19 5M19 5h-6M19 5v6"/></svg>',
  clear: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  ram: '<svg viewBox="0 0 24 24"><path d="M3 14h13M16 11v6M5 14l4-6h7l3 6M7 19a1.5 1.5 0 1 0 0 .1M15 19a1.5 1.5 0 1 0 0 .1"/></svg>',
  tower: '<svg viewBox="0 0 24 24"><path d="M7 21V5h10v16M7 9h10M7 13h10M7 17h10M5 21h14M17 7l3 2"/></svg>',
};
// siege actions for the selected units
const siegeInf = () => selUnits().filter((u) => u.T.cls === 'inf' && b.active(u));
function canRam() {
  const g = b.s.siege;
  return g && g.walls && P === g.attacker && siegeInf().length && g.gates.some((G) => !G.broken && !G.open) && g.eng.some((E) => E.k === 'ram' && E.st !== 'done');
}
function canTower() {
  const g = b.s.siege;
  return g && g.walls && P === g.attacker && siegeInf().length && g.eng.some((E) => E.k === 'tower' && E.st !== 'dock' && E.st !== 'done');
}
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
  if (battle && canRam()) acts.push(['ram', 'Ram gate', units.some((u) => u.order.k === 'ram')]);
  if (battle && canTower()) acts.push(['tower', 'Siege tower', units.some((u) => u.order.k === 'stower')]);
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
  else if (k === 'ram') {
    const u = siegeInf()[0], g = b.s.siege;
    let best = -1, bd = Infinity;
    g.gates.forEach((G, gi) => { if (!G.broken && !G.open) { const d = Math.hypot(G.x - u.cx, G.z - u.cz); if (d < bd) { bd = d; best = gi; } } });
    if (best >= 0 && b.orderRam(u.id, best)) toast(`${SHORT[u.type]} take up the ram`, 'good'); else toast('No ram free');
  } else if (k === 'tower') {
    const u = siegeInf()[0];
    if (b.orderTower(u.id, b.sg.loop.paramOf(u.cx, u.cz)[0])) toast(`${SHORT[u.type]} push the siege tower`, 'good'); else toast('No siege tower free');
  }
  refreshActions();
});

function tipUpdate() {
  const tip = $('tip');
  let t = '';
  if (b.s.phase === 'deploy') t = sel.length ? 'Drag on the ground to place the selected units' : 'Tap a card or a soldier to select a unit';
  else if (b.s.phase === 'battle' && sel.length && b.s.siege?.walls && P === b.s.siege.attacker) t = 'Tap the gate to ram it · tap a wall to climb · tap an enemy to attack';
  else if (b.s.phase === 'battle' && sel.length && b.s.siege?.walls) t = 'Tap a wall to man it · tap ground to march · tap an enemy to attack';
  else if (b.s.phase === 'battle' && sel.length) t = 'Tap ground to march · tap an enemy to attack · drag to form a line';
  else if (b.s.phase === 'deploy' && sel.length && b.s.siege?.walls && P === b.s.siege.defender) t = 'Drag on the ground to place · drop foot by a wall to put them on it';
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
$('mNew').addEventListener('click', () => { $('menu').hidden = true; if (opts.quick) newBattle(); else leave(true); });
$('mHelp').addEventListener('click', () => { $('menu').hidden = true; $('title').hidden = false; });
$('bFight').addEventListener('click', () => { $('title').hidden = true; });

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
    } else if (e.k === 'gateBroken') {
      const g = b.s.siege;
      toast(g.attacker === P ? 'The gate is broken!' : 'They have broken the gate!', g.attacker === P ? 'good' : 'bad');
      sound.horn(g.attacker !== P);
    } else if (e.k === 'gateOpen') {
      toast(b.s.siege.attacker === P ? 'Our men have opened the gate!' : 'They have opened the gate!', b.s.siege.attacker === P ? 'good' : 'bad');
    } else if (e.k === 'ladder') {
      if (Math.hypot(e.x - view.cam.x, e.z - view.cam.z) < 200) toast(e.side === P ? 'Ladders up!' : 'Ladders on the walls!', e.side === P ? 'good' : 'bad');
    } else if (e.k === 'towerDock') toast('A siege tower reaches the wall!', b.s.siege.attacker === P ? 'good' : 'bad');
    else if (e.k === 'ram') {
      const d = Math.hypot(e.x - view.cam.x, e.z - view.cam.z);
      if (d < 260 && sound.on && sound.burst) sound.burst({ dur: 0.45, type: 'lowpass', f: 140, f2: 60, q: 1.2, gain: 0.5 * Math.exp(-d / 120) });
    } else if (e.k === 'end') showResult();
  }
}

function showResult() {
  if (resultShown) return;
  resultShown = true;
  const won = b.s.winner === P;
  const st = b.s.stats;
  const mine = st[P], theirs = st[1 - P];
  const ratio = theirs.lost / Math.max(1, mine.lost);
  const title = won ? (ratio > 2.5 ? 'Heroic Victory' : ratio > 1.2 ? 'Decisive Victory' : 'Close Victory') : (ratio < 0.4 ? 'Crushing Defeat' : 'Defeat');
  const tm = Math.floor(b.s.time);
  const g = b.s.siege, place = g ? (g.kind === 'city' ? 'city' : 'castle') : '';
  const sub = g ? (b.s.siegeTaken ? (g.attacker === P ? `The ${place} is yours` : `The ${place} has fallen`) : (g.defender === P ? 'The walls held' : `The ${place} still stands`))
    : (won ? 'The enemy flees the field' : 'Your army has broken');
  $('resBox').innerHTML = `<h1>${title}</h1><h3>${sub} after ${Math.floor(tm / 60)} min ${tm % 60} s</h3>
    <div class="stats"><div><b>${theirs.lost}</b><span>enemy fallen</span></div><div><b>${mine.lost}</b><span>of your men lost</span></div><div><b>${b.s.units.filter((u) => u.side !== P && (u.state === 'rout' || u.state === 'shattered')).length}</b><span>enemy units routed</span></div></div>
    <div class="btns"><button id="rWatch">Watch the field</button>${opts.quick ? '<button id="rMenu">Main menu</button><button id="rAgain" class="main">Fight again</button>' : '<button id="rAgain" class="main">Continue</button>'}</div>`;
  $('result').hidden = false;
  $('rWatch').onclick = () => { $('result').hidden = true; };
  $('rAgain').onclick = () => (opts.quick ? newBattle() : leave());
  if ($('rMenu')) $('rMenu').onclick = () => leave();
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
  // the gate or a wall under the finger wins over an enemy that is only near it
  let sh = b.s.phase === 'battle' && sel.length && !(u && u.side === P && !rightClick) ? view.pickSiege(x, y) : null;
  if (sh && u && u.side !== P && (view.pickD < 14 || !(sh.k === 'gate' ? canRam() : true))) sh = null;
  if (sh && siegeOrder(sh)) { refreshActions(); return; }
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
// a tap on the gate or a wall with foot selected
function siegeOrder(h) {
  const g = b.s.siege, inf = siegeInf();
  if (!inf.length) return false;
  if (h.k === 'gate' && P === g.attacker) {
    const G = g.gates[h.g];
    if (G.broken || G.open) return false; // an open gate is just ground to march through
    if (b.orderRam(inf[0].id, h.g)) { toast(`${SHORT[inf[0].type]} take up the ram`, 'good'); flashCards(); }
    else toast('No ram free: build one before the assault');
    return true;
  }
  const p = h.k === 'gate' ? g.gates[h.g].p + 10 : h.p;
  const n = b.orderWall(inf.map((u) => u.id), p);
  if (n) { flashCards(); if (P === g.attacker && inf.some((u) => !b.sg.inside(u.cx, u.cz) && u.lv !== 1)) toast('To the walls!', 'good'); }
  else if (P === g.attacker) toast('No ladders or towers left');
  return n > 0 || P === g.attacker;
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
    if (!running) return;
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
  }
  requestAnimationFrame(frame);
}

// ---------- open / leave ----------
// result: who won and how many men each unit has left, for the campaign to apply
function result(retreated) {
  const s = b.s;
  let winner = s.winner;
  if (retreated || s.phase !== 'over') winner = 1 - s.playerSide;
  return { winner, playerSide: s.playerSide, time: s.time, stats: s.stats, units: s.units.map((u) => ({ id: u.id, side: u.side, type: u.type, alive: u.alive, men: u.men, start: u.start ?? u.men, lost: u.lost, state: u.state, kills: u.kills })), siegeTaken: s.siegeTaken ?? null };
}
function leave(retreated = false) {
  running = false;
  $('hud').hidden = true; canvas.hidden = true;
  document.body.classList.remove('siege');
  $('result').hidden = true; $('menu').hidden = true;
  const r = result(retreated);
  opts.onEnd?.(r);
}
export function openBattle(o) {
  opts = o;
  $('hud').hidden = false; canvas.hidden = false;
  resize();
  newBattle();
  started = true; running = true;
  $('mNew').textContent = opts.quick ? 'New battle' : 'Retreat';
  last = performance.now();
  requestAnimationFrame(frame);
}
export { sound };
window.__game = { get b() { return b; }, view, get sel() { return sel; }, set sel(v) { sel = v; refreshActions(); } };

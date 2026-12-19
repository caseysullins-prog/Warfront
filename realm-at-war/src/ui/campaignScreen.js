// Campaign screen: the map, the realm's panels, turns, battles and saves.
import { MapView } from '../render/mapview.js';
import { Campaign, newCampaign } from '../campaign/campaign.js';
import { aiTurn } from '../campaign/ai.js';
import { FACTIONS } from '../campaign/data.js';
import { LEVEL_NAMES, BUILDINGS, TEMPLE_NAME, wallsOf, recruitOptions, recruitSlots, income, UPKEEP } from '../campaign/rules.js';
import { listSaves, writeSave, readSave } from '../campaign/save.js';
import { TYPES, ICON } from '../sim/units.js';
import { drawIcon } from './icons.js';
import { openBattle } from './battleScreen.js';

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
let world, c, view, sel = null, plan = null, busy = false, running = false, onQuit = null;
let unitSel = new Set(), tab = 'overview';

const iconCache = {};
function unitIcon(type, owner) {
  const key = type + owner;
  if (!iconCache[key]) {
    const cv = document.createElement('canvas');
    cv.width = 72; cv.height = 72;
    const g = cv.getContext('2d');
    const F = FACTIONS[owner];
    const grd = g.createLinearGradient(0, 0, 0, 72);
    grd.addColorStop(0, F.color); grd.addColorStop(1, '#1a120a');
    g.fillStyle = grd; g.fillRect(0, 0, 72, 72);
    drawIcon(g, ICON[type], 36, 36, 50, F.color2);
    iconCache[key] = cv.toDataURL();
  }
  return iconCache[key];
}
const unitCard = (u, owner, i, selected) => {
  const T = TYPES[u.type];
  return `<button class="ucard ${selected ? 'sel' : ''}" data-u="${i}" title="${esc(T.name)}"><img src="${unitIcon(u.type, owner)}" alt=""><span class="um">${u.men}</span><i style="width:${(100 * u.men) / T.men}%"></i>${u.xp >= 1 ? `<b class="ux">${'|'.repeat(Math.min(3, Math.floor(u.xp)))}</b>` : ''}</button>`;
};

// ---------- start ----------
export async function openCampaign(w, opts, quit) {
  world = w; onQuit = quit;
  $('camp').hidden = false;
  if (!view) {
    view = new MapView($('map'));
    bindInput();
    window.addEventListener('resize', () => view.resize(window.innerWidth, window.innerHeight));
  }
  view.resize(window.innerWidth, window.innerHeight);
  c = opts.load ? Campaign.load(world, opts.load) : newCampaign(world, opts.faction);
  view.setCampaign(c, $('labels'));
  const cap = c.s.settlements[c.f(c.s.player).capital] || c.settlementsOf(c.s.player)[0];
  if (cap) view.focus(cap.x, cap.z, 420);
  sel = null; plan = null;
  running = true;
  last = performance.now();
  requestAnimationFrame(frame);
  updateTop(); renderPanel();
  if (!opts.load) {
    autosave('auto');
    const F = FACTIONS[c.s.player];
    modal(`<h1>${esc(F.name)}</h1><h3>${c.season} ${c.year}</h3><p>Your realm holds ${c.settlementsOf(c.s.player).length} settlements. Grow rich, raise armies and take ${45} settlements to rule the age.</p>
      <ul><li>Tap one of your armies, then tap a destination: the green line is this turn's march. Tap again to go.</li><li>Tap a town or castle to build, recruit and set taxes.</li><li>March into an enemy army or settlement to fight or lay siege. You may fight the battle yourself or let it be decided.</li></ul>`, [['Begin', 'main', closeModal]]);
  } else afterTurnChecks();
}
function autosave(slot) {
  const F = FACTIONS[c.s.player];
  writeSave(slot, c, { faction: F.short, turn: c.s.turn, when: `${c.season} ${c.year}` });
}

// ---------- loop ----------
let last = 0;
function frame(now) {
  if (!running) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  view.render(dt, sel);
  requestAnimationFrame(frame);
}

// ---------- top bar ----------
function updateTop() {
  const f = c.f(c.s.player), F = FACTIONS[c.s.player];
  const net = c.incomeOf(c.s.player) - c.upkeep(c.s.player);
  $('ctFaction').textContent = F.short;
  $('ctShield').style.background = `linear-gradient(135deg, ${F.color} 55%, ${F.color2} 55%)`;
  $('ctGold').textContent = Math.round(f.gold).toLocaleString();
  $('ctNet').textContent = `${net >= 0 ? '+' : ''}${net}`;
  $('ctNet').className = net >= 0 ? 'pos' : 'neg';
  $('ctDate').textContent = `${c.season} ${c.year}`;
  $('ctCount').textContent = `${c.settlementsOf(c.s.player).length}/45`;
}

// ---------- panels ----------
function renderPanel() {
  const p = $('cpanel');
  if (!sel) { p.hidden = true; return; }
  p.hidden = false;
  if (sel.army != null) {
    const a = c.army(sel.army);
    if (!a) { sel = null; p.hidden = true; return; }
    armyPanel(p, a);
  } else settlementPanel(p, c.s.settlements[sel.settlement]);
}

function armyPanel(p, a) {
  const mine = a.owner === c.s.player;
  const F = FACTIONS[a.owner];
  const title = a.gen ? `${a.gen.name}${a.gen.leader ? ' (faction leader)' : ''}` : 'Army under a captain';
  const stars = a.gen ? '★'.repeat(a.gen.stars) : '';
  const where = a.inside >= 0 ? `in ${c.s.settlements[a.inside].name}` : a.siege ? `besieging ${c.s.settlements[a.siege.sid].name} (turn ${a.siege.turns})` : 'in the field';
  if (!mine) {
    p.innerHTML = `<header><div><h2>${esc(title)}</h2><p>${esc(F.short)} · ${a.units.length} units · ${where}</p></div><button class="x" data-act="close">✕</button></header>
      <p class="note">Strength about ${Math.round(c.armyValue(a) / 1000)} · ${relText(a.owner)}</p>`;
    return;
  }
  const mp = Math.max(0, Math.round((100 * a.mp) / 150));
  const acts = [];
  if (a.siege) {
    const eq = c.siegeEquipment(a);
    if (c.canAssault(a)) acts.push(['assault', 'Assault the walls', 'main']);
    acts.push(['lift', 'Lift siege', '']);
    p.dataset.eq = `${eq.rams} rams · ${eq.ladders} ladders · ${eq.towers} siege towers`;
  }
  const near = c.armiesOf(a.owner).find((o) => o !== a && Math.hypot(o.x - a.x, o.z - a.z) < 25 && o.units.length + a.units.length <= 20 && !(o.gen && a.gen));
  if (near && !unitSel.size) acts.push(['merge', `Merge with ${near.gen ? near.gen.name : 'nearby army'}`, '']);
  if (unitSel.size) {
    acts.push(['split', `Split off ${unitSel.size}`, '']);
    if (a.inside >= 0) acts.push(['leave', 'Leave in garrison', '']);
    acts.push(['disband', 'Disband', 'warn']);
  }
  p.innerHTML = `<header><div><h2>${esc(title)} <span class="stars">${stars}</span></h2><p>${a.units.length}/20 units · ${where}</p></div><button class="x" data-act="close">✕</button></header>
    <div class="mp"><i style="width:${mp}%"></i><span>Movement ${mp}%</span></div>
    ${a.siege ? `<p class="note">Siege works: ${p.dataset.eq}. ${c.canAssault(a) ? 'Ready to storm the walls.' : 'Build for a turn before you can storm.'}</p>` : ''}
    <div class="ugrid">${a.units.map((u, i) => unitCard(u, a.owner, i, unitSel.has(i))).join('')}</div>
    <div class="acts">${acts.map(([k, l, cl]) => `<button data-act="${k}" class="${cl}">${l}</button>`).join('')}</div>
    <p class="hint">Tap a destination on the map to march. Tap units to select them.</p>`;
}

function relText(o) {
  const r = c.f(c.s.player).rel[o];
  return o === c.s.player ? 'your realm' : r === 'war' ? 'at war with you' : r === 'ally' ? 'your ally' : 'at peace with you';
}

function settlementPanel(p, t) {
  const mine = t.owner === c.s.player;
  const F = FACTIONS[t.owner];
  const lvl = LEVEL_NAMES[t.kind][t.level - 1];
  const head = `<header><div><h2>${esc(t.name)}</h2><p>${esc(lvl)} · ${esc(F.short)}${t.besieged ? ' · under siege' : ''}</p></div><button class="x" data-act="close">✕</button></header>`;
  if (!mine) {
    const dv = c.defenseValue(t);
    p.innerHTML = `${head}<p class="note">${relText(t.owner)} · population ${t.pop.toLocaleString()} · walls ${['none', 'palisade', 'stone', 'great stone'][wallsOf(t)]} · garrison strength about ${Math.round(dv / 1000)}</p>`;
    return;
  }
  const f = c.f(t.owner);
  const tabs = ['overview', 'build', 'recruit', 'garrison'];
  let body = '';
  if (tab === 'overview') {
    const g = Math.round(((t.pop * 0.008 + (t.b.farms || 0) * t.pop * 0.005) / 1) );
    void g;
    const bl = Object.entries(BUILDINGS).filter(([k]) => t.b[k]).map(([k, B]) => (k === 'temple' ? `${TEMPLE_NAME[FACTIONS[t.owner].religion]} ${t.b[k]}` : B.levels[t.b[k] - 1][0]));
    body = `<div class="stats2">
      <div><b>${t.pop.toLocaleString()}</b><span>people</span></div>
      <div><b>${income(t, f)}</b><span>florins a turn</span></div>
      <div><b class="${t.order < 0.5 ? 'neg' : t.order < 0.8 ? 'mid' : 'pos'}">${Math.round(t.order * 100)}%</b><span>public order</span></div>
      <div><b>${['none', 'palisade', 'stone', 'great'][wallsOf(t)]}</b><span>walls</span></div></div>
      <div class="row"><span>Taxes</span><div class="seg">${['Low', 'Normal', 'High'].map((n, i) => `<button data-tax="${i}" class="${t.tax === i ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      ${t.build ? `<p class="note">Building: <b>${esc(buildLabel(t, t.build.key))}</b>, ${t.build.turns} turn${t.build.turns > 1 ? 's' : ''} left <button class="mini" data-act="cancelBuild">Cancel</button></p>` : '<p class="note">Nothing is being built.</p>'}
      <p class="note">Buildings: ${bl.map(esc).join(', ') || 'none'}</p>
      ${t.order < 0.4 ? '<p class="note neg">Unrest! Lower taxes, add a garrison or build a church, or the people will revolt.</p>' : ''}`;
  } else if (tab === 'build') {
    const opts = c.buildOptions(t);
    body = t.build ? `<p class="note">Building <b>${esc(buildLabel(t, t.build.key))}</b>: ${t.build.turns} turn(s) left. One project at a time.</p>` :
      `<div class="list">${opts.map((o) => `<button class="opt" data-build="${o.key}" ${o.ok && o.afford ? '' : 'disabled'}><b>${esc(o.key === 'temple' ? o.label.replace('Church', TEMPLE_NAME[FACTIONS[t.owner].religion]) : o.label)}</b><span>${o.cost} florins · ${o.turns} turns${o.why ? ' · ' + o.why : !o.afford ? ' · not enough gold' : ''}</span></button>`).join('')}</div>`;
  } else if (tab === 'recruit') {
    const opts = recruitOptions(t, FACTIONS[t.owner].culture);
    body = `<p class="note">${recruitSlots(t)} unit(s) trained per turn. Queue: ${t.queue.length ? '' : 'empty'}</p>
      <div class="ugrid">${t.queue.map((q, k) => `<button class="ucard queued" data-unq="${k}"><img src="${unitIcon(q.type, t.owner)}" alt=""><span class="um">✕</span></button>`).join('')}</div>
      <div class="list">${opts.map((r) => `<button class="opt unit" data-rec="${r.type}" ${f.gold >= r.cost && !t.besieged ? '' : 'disabled'}><img src="${unitIcon(r.type, t.owner)}" alt=""><b>${esc(TYPES[r.type].name)}</b><span>${r.cost} florins · upkeep ${r.upkeep} · ${TYPES[r.type].men} men</span></button>`).join('') || '<p class="note">Build barracks, a range or stables to recruit.</p>'}</div>`;
  } else {
    const inside = c.armiesIn(t.id);
    body = `<div class="ugrid">${t.garrison.map((u, i) => unitCard(u, t.owner, i, unitSel.has(i))).join('') || '<p class="note">No garrison.</p>'}</div>
      <div class="acts">${unitSel.size ? `<button data-act="leadout" class="main">Lead out ${unitSel.size} unit(s)</button>` : ''}${inside.map((a) => `<button data-army="${a.id}">${esc(a.gen ? a.gen.name : 'Army')} (${a.units.length})</button>`).join('')}</div>
      <p class="hint">Tap garrison units to select them, then lead them out as an army. Tap an army to command it.</p>`;
  }
  p.innerHTML = `${head}<nav class="tabs">${tabs.map((k) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</nav><div class="pbody">${body}</div>`;
}
function buildLabel(t, key) {
  if (key === 'level') return 'Settlement upgrade';
  const B = BUILDINGS[key];
  return B.levels[(t.b[key] || 0)]?.[0] ?? B.label;
}

$('cpanel').addEventListener('click', (e) => {
  if (busy) return;
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  const t = sel?.settlement != null ? c.s.settlements[sel.settlement] : null;
  const a = sel?.army != null ? c.army(sel.army) : null;
  if (d.act === 'close') { sel = null; unitSel.clear(); view.setPath(null); }
  else if (d.tab) { tab = d.tab; unitSel.clear(); }
  else if (d.tax && t) { t.tax = +d.tax; c.refresh(); }
  else if (d.build && t) c.startBuild(t, d.build);
  else if (d.act === 'cancelBuild' && t) c.cancelBuild(t);
  else if (d.rec && t) c.recruit(t, d.rec);
  else if (d.unq && t) c.unqueue(t, +d.unq);
  else if (d.u != null) { const i = +d.u; unitSel.has(i) ? unitSel.delete(i) : unitSel.add(i); }
  else if (d.act === 'leadout' && t) { const na = c.leadOut(t, [...unitSel]); unitSel.clear(); if (na) { sel = { army: na.id }; view.refresh(); } }
  else if (d.army) { sel = { army: +d.army }; unitSel.clear(); }
  else if (d.act === 'split' && a) {
    const idx = [...unitSel].sort((x, y) => y - x);
    const units = idx.map((i) => a.units.splice(i, 1)[0]).reverse();
    if (units.length && a.units.length) {
      const na = { id: c.s.nid++, owner: a.owner, x: a.x + (a.inside >= 0 ? 0 : 5), z: a.z + (a.inside >= 0 ? 0 : 5), units, mp: a.mp, path: null, inside: a.inside, siege: null, gen: null };
      if (units.some((u) => u.type === 'general')) { na.gen = a.gen; a.gen = null; }
      c.s.armies.push(na); sel = { army: na.id };
    } else a.units.push(...units);
    unitSel.clear(); view.refresh();
  } else if (d.act === 'leave' && a) { c.leaveBehind(a, [...unitSel]); unitSel.clear(); if (!c.army(a.id)) sel = { settlement: a.inside }; view.refresh(); }
  else if (d.act === 'disband' && a) {
    a.units = a.units.filter((u, i) => !unitSel.has(i) || u.type === 'general');
    unitSel.clear(); c.refresh(); if (!c.army(a.id)) sel = null; view.refresh();
  } else if (d.act === 'assault' && a) { const r = c.assault(a.id); if (r.battle) preBattle(r.battle); }
  else if (d.act === 'merge' && a) {
    const o = c.armiesOf(a.owner).find((q) => q !== a && Math.hypot(q.x - a.x, q.z - a.z) < 25 && q.units.length + a.units.length <= 20 && !(q.gen && a.gen));
    if (o) { a.x = o.x; a.z = o.z; a.inside = o.inside; const m = c.mergeAt(a); sel = { army: m.id }; view.refresh(); }
  } else if (d.act === 'lift' && a) { c.liftSiege(a); view.refresh(); }
  renderPanel(); updateTop();
});

// ---------- map input ----------
function bindInput() {
  const cv = $('map');
  const pts = new Map();
  let g = null;
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [p, q] = [...pts.values()]; g = { k: 'two', mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2, len: Math.hypot(p.x - q.x, p.y - q.y) }; }
    else g = { k: 'maybe', id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now() };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.k === 'two' && pts.size >= 2) {
      const [p, q] = [...pts.values()];
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, len = Math.hypot(p.x - q.x, p.y - q.y);
      pan(mx - g.mx, my - g.my);
      if (g.len > 10 && len > 10) view.cam.tdist = clampD(view.cam.tdist * (g.len / len));
      Object.assign(g, { mx, my, len });
      return;
    }
    if (e.pointerId !== g.id) return;
    if (g.k === 'maybe' && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 10) g.k = 'pan';
    if (g.k === 'pan') pan(e.clientX - g.lx, e.clientY - g.ly);
    g.lx = e.clientX; g.ly = e.clientY;
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (g && g.k === 'maybe' && e.pointerId === g.id && e.type === 'pointerup' && performance.now() - g.t < 700) tap(e.clientX, e.clientY);
    if (!pts.size) g = null; else if (g && g.k === 'two') g = { k: 'none' };
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); view.cam.tdist = clampD(view.cam.tdist * Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  $('endTurn').addEventListener('click', endTurn);
  $('ctMenu').addEventListener('click', menu);
  $('ctRealm').addEventListener('click', realm);
  $('goBtn').addEventListener('click', () => plan && go());
}
const clampD = (d) => Math.max(60, Math.min(2600, d));
function pan(dx, dy) { const k = view.cam.dist * 0.0016 * (900 / Math.max(500, view.h)); view.cam.x -= dx * k; view.cam.z -= dy * k; }

function tap(x, y) {
  if (busy) return;
  const hit = view.pick(x, y);
  const a = sel?.army != null ? c.army(sel.army) : null;
  const mineA = a && a.owner === c.s.player;
  // second tap on the planned destination confirms
  if (plan && mineA) {
    const p = view.project(plan.x, view.hAt(plan.x, plan.z), plan.z);
    if (p && Math.hypot(p[0] - x, p[1] - y) < 30) { go(); return; }
  }
  if (hit?.army != null) {
    const o = c.army(hit.army);
    if (o.owner !== c.s.player && mineA) { planTo(o.x, o.z, { army: o.id }); return; }
    select({ army: o.id }); return;
  }
  if (hit?.settlement != null) {
    const t = c.s.settlements[hit.settlement];
    if (mineA && (t.owner !== c.s.player || a.inside !== t.id)) {
      if (t.owner === c.s.player) {
        // own settlement: tapping it while an army is selected marches there; tap the army's own town to open it
        planTo(t.x, t.z, { settlement: t.id }); return;
      }
      planTo(t.x, t.z, { settlement: t.id }); return;
    }
    select({ settlement: t.id }); return;
  }
  if (mineA) { const gp = view.ground(x, y); if (gp) planTo(gp.x, gp.z, null); return; }
  select(null);
}

function select(s) { sel = s; plan = null; unitSel.clear(); tab = 'overview'; view.setPath(null); $('goBtn').hidden = true; renderPanel(); }

function planTo(x, z, target) {
  const a = c.army(sel.army);
  if (target) { const o = target.army != null ? c.army(target.army) : c.s.settlements[target.settlement]; x = o.x; z = o.z; }
  const p = c.planPath(a, x, z, target ? (target.army != null ? c.army(target.army) : c.s.settlements[target.settlement]) : null);
  if (!p) { toast('No route there'); view.setPath(null); plan = null; $('goBtn').hidden = true; return; }
  plan = { x, z, target, p };
  view.setPath(p, a.mp);
  const tgt = target?.army != null ? c.army(target.army) : target?.settlement != null ? c.s.settlements[target.settlement] : null;
  const enemy = tgt && tgt.owner !== c.s.player;
  const turns = Math.max(1, Math.ceil((p.costs[p.costs.length - 1] - a.mp) / 150) + 1);
  $('goBtn').textContent = enemy ? (target.settlement != null ? 'Lay siege' : 'Attack') : turns > 1 ? `March (${turns} turns)` : 'March';
  $('goBtn').classList.toggle('war', !!enemy);
  $('goBtn').hidden = false;
}

function go() {
  const a = c.army(sel.army);
  if (!a || !plan) return;
  const tgtOwner = plan.target ? (plan.target.army != null ? c.army(plan.target.army)?.owner : c.s.settlements[plan.target.settlement].owner) : null;
  const doIt = () => {
    const r = c.order(a.id, plan.x, plan.z, plan.target);
    plan = null; $('goBtn').hidden = true; view.setPath(null);
    if (!r.ok) { toast(r.why || 'Cannot move'); return; }
    busy = true;
    view.animateArmy(a.id, r.moved, () => {
      busy = false;
      view.refresh();
      if (c.army(a.id)?.path) view.setPath(c.army(a.id).path, 0);
      if (r.battle) preBattle(r.battle);
      if (r.captured != null) captured(r.captured);
      if (r.siege != null) toast(`Siege of ${c.s.settlements[r.siege].name} begins`);
      if (r.entered != null || (c.army(a.id)?.inside ?? -1) >= 0) { /* inside a town */ }
      renderPanel(); updateTop();
    });
    view.refresh();
  };
  if (tgtOwner && tgtOwner !== c.s.player && !c.atWar(c.s.player, tgtOwner)) {
    modal(`<h1>Declare war?</h1><p>You are at peace with ${esc(FACTIONS[tgtOwner].name)}. Attacking them means war.</p>`, [['Declare war', 'main', () => { closeModal(); doIt(); }], ['Cancel', '', closeModal]]);
  } else doIt();
}

// ---------- battles ----------
function preBattle(b) {
  const A = c.battleArmies(b);
  const att = c.army(b.att);
  const pAtt = b.attOwner === c.s.player;
  const where = b.kind === 'siege' ? `Siege of ${c.s.settlements[b.sid].name}` : 'Battle in the field';
  const side = (name, owner, units) => {
    const men = units.reduce((n, u) => n + u.men, 0);
    return `<div class="side"><h4 style="border-color:${FACTIONS[owner].color}">${esc(FACTIONS[owner].short)}</h4><p>${units.length} units · ${men} men</p><div class="ugrid small">${units.map((u, i) => unitCard(u, owner, i, false)).join('')}</div></div>`;
  };
  const va = A.attUnits.reduce((n, u) => n + c.unitValue(u), 0), vd = A.defUnits.reduce((n, u) => n + c.unitValue(u), 0);
  const pct = Math.round((100 * va) / (va + vd));
  const t = b.kind === 'siege' ? c.s.settlements[b.sid] : null;
  const eq = b.kind === 'siege' ? c.siegeEquipment(att) : null;
  modal(`<h1>${where}</h1><h3>${pAtt ? 'You attack' : 'You are attacked'}${t ? ` · walls: ${['none', 'palisade', 'stone', 'great stone'][wallsOf(t)]}` : ''}${eq ? ` · ${eq.rams} rams, ${eq.ladders} ladders, ${eq.towers} towers` : ''}</h3>
    <div class="vs">${side('', b.attOwner, A.attUnits)}${side('', b.defOwner, A.defUnits)}</div>
    <div class="bal"><i style="width:${pct}%;background:${FACTIONS[b.attOwner].color}"></i></div>`,
  [['Fight the battle', 'main', () => { closeModal(); fight(b); }], ['Auto-resolve', '', () => { closeModal(); const r = c.autoResolve(b); battleDone(b, r); }],
    ...(pAtt ? [['Withdraw', '', () => { c.s.pending = c.s.pending.filter((q) => q !== b); closeModal(); nextPending(); }]] : [])], true);
}

function fight(b) {
  autosave('pre');
  const A = c.battleArmies(b);
  const t = b.kind === 'siege' ? c.s.settlements[b.sid] : null;
  const pSide = b.attOwner === c.s.player ? 0 : 1;
  running = false;
  $('camp').hidden = true;
  const siege = t ? { defender: 1, walls: wallsOf(t), kind: t.kind, equipment: c.siegeEquipment(c.army(b.att)) } : undefined;
  openBattle({
    armies: [A.att, A.def], playerSide: pSide, siege, seed: (c.s.turn * 7919 + b.att * 31) >>> 0,
    onEnd: (r) => {
      const conv = (side) => r.units.filter((u) => u.side === side).map((u) => ({ alive: u.start != null && u.lost != null ? Math.max(0, u.start - u.lost) : u.alive }));
      const res = { winner: r.winner === 0 ? 'att' : 'def', att: conv(0), def: conv(1) };
      $('camp').hidden = false;
      running = true; last = performance.now(); requestAnimationFrame(frame);
      const out = c.applyBattle(b, res);
      battleDone(b, out);
    },
  });
}

function battleDone(b, out) {
  view.refresh(); updateTop();
  autosave('post');
  const won = out.winner === c.s.player;
  const msg = b.kind === 'siege' ? (out.captured != null ? `${c.s.settlements[b.sid].name} has fallen.` : 'The walls held.') : won ? 'The enemy flees the field.' : 'Your army falls back.';
  toast(`${won ? 'Victory' : 'Defeat'}: ${msg}`, won ? 'good' : 'bad');
  if (c.s.pendingCapture != null) { captured(c.s.pendingCapture); return; }
  renderPanel();
  nextPending();
}

function captured(sid) {
  const t = c.s.settlements[sid];
  c.s.pendingCapture = null;
  view.refresh(); updateTop();
  modal(`<h1>${esc(t.name)} is yours</h1><p>The garrison is broken and the gates are open. What is to become of the town?</p>`,
    [['Occupy', 'main', () => { closeModal(); toast(`You occupy ${t.name}`); renderPanel(); nextPending(); }],
      ['Sack', '', () => { const g = c.sack(t); closeModal(); toast(`Your men sack ${t.name}: ${g} florins`); updateTop(); renderPanel(); nextPending(); }]], true);
}

function nextPending() {
  if (c.s.pending.length) { preBattle(c.s.pending[0]); return; }
  if (c.s.over) gameOver();
}

// ---------- turns ----------
function endTurn() {
  if (busy || c.s.pending.length) return;
  busy = true;
  $('endTurn').disabled = true;
  $('turnNote').hidden = false;
  plan = null; view.setPath(null); $('goBtn').hidden = true;
  setTimeout(() => {
    const before = c.s.log.length;
    c.endTurn(aiTurn);
    busy = false;
    $('endTurn').disabled = false;
    $('turnNote').hidden = true;
    view.refresh(); updateTop(); renderPanel();
    autosave('auto');
    const news = c.s.log.slice(before).filter((l) => !l.fid || l.fid === c.s.player || /war|peace|destroyed|take/.test(l.kind));
    dispatches(news);
  }, 30);
}

function dispatches(news) {
  const mine = news.filter((n) => n.fid === c.s.player || /capture|war|revolt|peace|death/.test(n.kind));
  const show = mine.filter((n) => n.fid === c.s.player || n.text.includes(FACTIONS[c.s.player].short)).slice(-8);
  const other = mine.filter((n) => !show.includes(n)).slice(-4);
  const list = [...show, ...other];
  const go2 = () => { closeModal(); afterTurnChecks(); };
  if (!list.length) { toast(`${c.season} ${c.year}`); afterTurnChecks(); return; }
  modal(`<h1>${c.season} ${c.year}</h1><ul class="news">${list.map((n) => `<li class="${n.kind}">${esc(n.text)}</li>`).join('')}</ul>`, [['Continue', 'main', go2]]);
}
function afterTurnChecks() { if (c.s.pendingCapture != null) captured(c.s.pendingCapture); else nextPending(); }

function gameOver() {
  const win = c.s.over === 'victory';
  modal(`<h1>${win ? 'Your Realm Triumphs' : 'Your Realm Has Fallen'}</h1><p>${win ? `With ${c.settlementsOf(c.s.player).length} settlements under your banner, no ruler can stand against you.` : 'Your last lands are lost.'}</p>`,
    [...(win ? [['Keep playing', 'main', () => { c.s.over = 'continued'; closeModal(); }]] : []), ['Main menu', '', () => { closeModal(); quit(); }]], true);
}

// ---------- realm & menu ----------
function realm() {
  const me = c.s.player, f = c.f(me);
  const rows = Object.keys(FACTIONS).filter((id) => id !== me && id !== 'rebels' && c.f(id).alive).map((id) => {
    const r = f.rel[id];
    return `<div class="frow"><span class="sw" style="background:${FACTIONS[id].color}"></span><b>${esc(FACTIONS[id].short)}</b><span class="rel ${r}">${r === 'ally' ? 'Allied' : r === 'war' ? 'War' : 'Peace'}</span><span class="n">${c.settlementsOf(id).length} towns</span>
      <span class="b">${r === 'war' ? `<button class="mini" data-dip="peace" data-f="${id}">Offer peace</button>` : `${r === 'peace' ? `<button class="mini" data-dip="ally" data-f="${id}">Alliance</button>` : ''}<button class="mini warn" data-dip="war" data-f="${id}">War</button>`}</span></div>`;
  }).join('');
  const inc = c.incomeOf(me), up = c.upkeep(me);
  modal(`<h1>${esc(FACTIONS[me].name)}</h1><div class="stats2"><div><b>${inc}</b><span>income</span></div><div><b>${up}</b><span>army upkeep</span></div><div><b>${c.settlementsOf(me).length}</b><span>settlements</span></div><div><b>${c.armiesOf(me).length}</b><span>armies</span></div></div>
    <h3>Diplomacy</h3><div class="flist">${rows}</div>`, [['Close', 'main', closeModal]]);
  $('modal').querySelector('.flist').onclick = (e) => {
    const b = e.target.closest('button[data-dip]');
    if (!b) return;
    const o = b.dataset.f, k = b.dataset.dip;
    if (k === 'war') { c.declareWar(me, o); toast(`War with ${FACTIONS[o].short}!`, 'bad'); }
    else if (c.proposal(me, o, k)) { k === 'peace' ? c.makePeace(me, o) : c.ally(me, o); toast(`${FACTIONS[o].short} accept`, 'good'); }
    else toast(`${FACTIONS[o].short} refuse`, 'bad');
    realm();
  };
}

function menu() {
  const saves = listSaves();
  const row = (s) => `<div class="srow"><div><b>${esc(s.label)}</b><span>${s.time ? `${esc(s.faction)} · ${esc(s.when)}` : 'empty'}</span></div><span class="b">${s.slot.startsWith('m') ? `<button class="mini" data-save="${s.slot}">Save</button>` : ''}${s.time ? `<button class="mini" data-load="${s.slot}">Load</button>` : ''}</span></div>`;
  modal(`<h1>Menu</h1><div class="slist">${saves.map(row).join('')}</div>
    <details><summary>Export or import a save</summary><textarea id="exp" rows="3" spellcheck="false" placeholder="Paste a save here to import it"></textarea>
    <div class="acts"><button class="mini" id="bExp">Copy this campaign</button><button class="mini" id="bImp">Import pasted save</button></div></details>`,
  [['Back', 'main', closeModal], ['Quit to main menu', '', () => { closeModal(); autosave('auto'); quit(); }]]);
  const m = $('modal');
  m.querySelector('.slist').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.save) { autosave(b.dataset.save); toast('Saved', 'good'); menu(); }
    if (b.dataset.load) { const j = readSave(b.dataset.load); if (j) { closeModal(); openCampaign(world, { load: j }, onQuit); toast('Loaded'); } }
  };
  $('bExp').onclick = async () => { const s = c.save(); $('exp').value = s; try { await navigator.clipboard.writeText(s); toast('Copied to clipboard', 'good'); } catch { $('exp').select(); toast('Select and copy the text'); } };
  $('bImp').onclick = () => { try { const j = $('exp').value.trim(); JSON.parse(j); closeModal(); openCampaign(world, { load: j }, onQuit); } catch { toast('That is not a valid save', 'bad'); } };
}

function quit() { running = false; $('camp').hidden = true; onQuit?.(); }

// ---------- small UI helpers ----------
function modal(html, buttons, block = false) {
  const m = $('modal');
  m.innerHTML = `<div class="box">${html}<div class="btns">${buttons.map(([l, cl], i) => `<button class="${cl}" data-mb="${i}">${l}</button>`).join('')}</div></div>`;
  m.hidden = false;
  m.dataset.block = block ? '1' : '';
  m.querySelectorAll('[data-mb]').forEach((b) => { b.onclick = buttons[+b.dataset.mb][2]; });
}
function closeModal() { $('modal').hidden = true; $('modal').innerHTML = ''; }
function toast(text, kind = '') {
  const box = $('ctoasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  box.prepend(el);
  while (box.children.length > 3) box.lastChild.remove();
  setTimeout(() => el.remove(), 3200);
}
window.__camp = { get c() { return c; }, get view() { return view; }, select: (s) => select(s), tap: (x, y) => tap(x, y), go: () => go(), endTurn: () => endTurn(), fight: (b) => fight(b) };
void UPKEEP;

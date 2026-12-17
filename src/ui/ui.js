// DOM UI: HUD, region panel, base, recruit, orders, war log, toasts and in-page dialogs.
import { G, U, UK, BL, ABL, RANKS, AB, RXP, TOTAL, HQ, CAPITAL, MODE, facN, FORT, NB, SPC, SPN, CONT, rank, upw, cnt, inc, fm, nm, cpow, front, busy, hops, save, ZERO,
  TECH, DOC, EXT, EXN, EXP, docOf, techName, uc, exCost, exRate, incOf, under } from '../core/state.js';
import { A, reset, chance, abilityWhy, defb, techWhy, tcost, aiOf, aRank, stance, opChoices, otx } from '../core/sim.js';
import { on, emit } from '../core/bus.js';
import { startMini } from '../battle/battle.js';
import { startTac } from '../battle/tac/index.js';
import { cinematic } from './command.js';
import { zoomAt, centerOn, flyTo, cam } from '../map/mapview.js';
import { art } from './unitart.js';

const $ = s => document.querySelector(s);
// A re-render under a finger swaps the button between press and release and the tap is lost: hold it while pressed.
let held = null;
const unhold = () => setTimeout(() => { held = null; });
addEventListener('pointerdown', e => { held = e.target; }, true);
addEventListener('pointerup', unhold, true); addEventListener('pointercancel', unhold, true); addEventListener('click', () => { held = null; }, true);
const set = (el, h) => { if (el && el._h !== h && !(held && el.contains(held))) { el.innerHTML = h; el._h = h; } };
// The region to take (or secure) first on the way to k: the nearest one that borders your territory.
function via(k) {
  const S = G.S, q = [k], seen = new Set(q);
  for (let i = 0; i < q.length; i++) { if (i && front(q[i])) return (S.r[q[i]].o === 'N' ? 'secure ' : 'take ') + nm(q[i]); for (const n of NB[q[i]]) if (!seen.has(n) && S.r[n].o !== 'A') { seen.add(n); q.push(n); } }
  return 'take a neighbouring region';
}
const cap = t => t[0].toUpperCase() + t.slice(1);
const rkLock = (req, c) => 'Needs ' + AB[req] + (G.S.f >= c ? ': complete Orders for XP' : ''); // money piling up behind a rank lock
const chips = c => UK.filter(u => c[u] >= 0.5).map(u => `<span class="chip">${MODE.short[u]}<b>${Math.round(c[u])}</b></span>`).join('') || '<span class="mute">No troops</span>';
const fl = x => Math.floor(x + 1e-6);

const sv = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const BI = {
  hq: sv('<path d="M3 21h18M5 21V11h14v10M9 21v-5h6v5M12 11V3M12 3h6l-1.5 2 1.5 2h-6"/>'),
  barracks: sv('<path d="M2 20h20M4 20l8-14 8 14M12 6V3M10 20l2-5 2 5"/>'),
  motor: sv('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.900l2.1 2.100M17 17l2.1 2.100M4.9 19.100L7 17M17 7l2.1-2.1"/><circle cx="12" cy="12" r="7"/>'),
  aa: sv('<path d="M4 20h16M8 20l2-6h4l2 6M12 14V9M6 9a6 6 0 0 1 12 0M3 7a9 9 0 0 1 18 0"/><circle cx="12" cy="8.5" r="1" fill="currentColor"/>'),
  arty: sv('<circle cx="8" cy="17" r="3.5"/><path d="M8 17L21 6M10.5 12L18 5.500M2 21h14"/>'),
  air: sv('<path d="M12 2c1 0 1.5 1.5 1.5 3.500V9l8 5v2l-8-2.500V18l2.5 2v1.500L12 20.5 8 21.500V20l2.5-2v-4.500L2.5 16v-2l8-5V5.500C10.5 3.5 11 2 12 2z"/>'),
  drone: sv('<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M7 8l3 2.500M17 8l-3 2.500M7 16l3-2.500M17 16l-3-2.5"/><rect x="9.5" y="10" width="5" height="4" rx="1"/>'),
};
const pips = l => `<div class="pips" aria-label="Level ${l} of 6">${[1, 2, 3, 4, 5, 6].map(i => `<i${i <= l ? ' class="on"' : ''}></i>`).join('')}</div>`;

function hud() {
  const S = G.S, r = rank(), a = RXP[r], b = RXP[r + 1];
  $('#ab').textContent = AB[r]; $('#rn').textContent = RANKS[r];
  $('#xpb').style.width = (b ? Math.min(100, (S.xp - a) / (b - a) * 100) : 100) + '%';
  $('#xpt').textContent = b ? Math.floor(S.xp) + ' / ' + b + ' XP' : 'Top rank';
  $('#fd').textContent = '$' + fm(S.f); $('#ic').textContent = '+$' + inc() + '/s'; $('#rc').textContent = cnt('A') + ' / ' + TOTAL;
}

// Force picker (reserves at HQ) used for assaults and paratroopers.
function picker(sel) {
  const S = G.S, f = G.force, av = UK.filter(k => upw(k) && (fl(S.res[k]) > 0 || f[k] > 0));
  if (!av.length) return '<p class="mute">No troops in reserve. Recruit some in the Army tab.</p>';
  return `<p class="lab">Pick troops from your reserves</p>${av.map(k => `<div class="st"><span>${U[k].n}<small>${fl(S.res[k])} in reserve</small></span><button class="btn sq" data-a="m" data-u="${k}" aria-label="Fewer ${U[k].n}">−</button><b>${f[k]}</b><button class="btn sq" data-a="p" data-u="${k}" aria-label="More ${U[k].n}">+</button><button class="btn w" data-a="all" data-u="${k}">All</button></div>`).join('')}`;
}

function panel() {
  const P = $('#panel'), S = G.S, sel = G.sel;
  if (!sel) { set(P, `<h2>Command</h2><p class="mute">${MODE.blurb} Tap a region on the map to reinforce it, attack across the front line, or secure a neutral country. Drag to pan, pinch or scroll to zoom.</p>`); return; }
  const r = S.r[sel], bt = busy(sel), own = { A: MODE.p, E: facN(sel), N: 'Neutral' }[r.o];
  let h = `<div class="ph o${r.o}"><div><h3>${nm(sel)}</h3><span class="tag ${r.o}"><i></i>${own}</span>${r.fort ? ` <span class="tag F">Fort ${r.fort}</span>` : ''}${r.sh > S.t ? ` <span class="tag F">Protected ${Math.ceil(r.sh - S.t)}s</span>` : ''}</div><div class="big">${Math.round(r.p)}<small>strength</small></div></div>`;
  if (r.comp) h += `<div class="chips">${chips(r.comp)}</div>`;
  if (S.pick) { // World Conquest: choose a faction by tapping its territory
    const f = r.o === 'E' && MODE.fac[r.fc | 0], K = ['inf', 'tank', 'arty', 'heli', 'drone'];
    set(P, h + (f ? `<p class="mute">${f.n}: ${MODE.fac.length - 1} rival factions, every region a target. Signature unit +25%: <b>${f.u[K.indexOf(f.spec)]}</b>.</p><div class="chips">${f.u.slice(1, 5).map(n => `<span class="chip">${n}</span>`).join('')}</div><button class="btn gold blk" data-a="fac" data-n="${r.fc | 0}">Play as ${f.n}</button>` : `<p class="mute">Neutral land. Tap a coloured territory to pick a faction.</p>`)); return;
  }
  if (bt) {
    const al = bt.side === 'A', ap = Math.round(bt.atk), dp = Math.round(bt.def ?? r.p), w = Math.round((al ? bt.prog : 1 - bt.prog) * 100);
    h += `<div class="alert">${al ? 'Your assault is under way' : 'Under attack from ' + nm(bt.from)} · ${Math.ceil(bt.t)}s left
      <div class="tug"><i style="width:${w}%"></i></div><div class="tugl"><span>${al || r.o === 'A' ? MODE.p : r.o === 'N' ? 'Neutral' : facN(sel)} ${al ? ap : dp}</span><span>${MODE.fac ? MODE.fac[(al ? r.fc : bt.fc) | 0].n : MODE.e} ${al ? dp : ap}</span></div></div>`;
    if (!al && r.o === 'A') h += `<button class="btn gold blk" data-a="def">Command the defense</button><button class="btn blk" data-a="qdef">Quick battle</button>`;
  }
  const mv = G.moves.filter(m => m.to === sel && m.kind !== 'bomber');
  for (const m of mv) h += `<p class="mv">${m.side === 'A' ? (m.kind === 'para' ? 'Paratroopers' : 'Your convoy') + ' (' + Math.round(cpow(m.units)) + ')' : (MODE.fac ? MODE.fac[m.fc | 0].n : MODE.e) + ' column (' + Math.round(m.pw) + ')'} arriving in ${Math.ceil(m.t)}s</p>`;
  if (r.o === 'A') {
    const any = UK.filter(k => fl(S.res[k]) > 0 && upw(k)), far = sel !== HQ;
    h += any.length ? `<p class="lab">Send reserves here${far ? ' (they travel from HQ)' : ''}</p><div class="row">${any.map(k => `<button class="btn sm" data-a="dep" data-u="${k}" data-n="1">+1 ${MODE.short[k]}<small>${fl(S.res[k])} ready</small></button>${S.res[k] >= 5 ? `<button class="btn sm" data-a="dep" data-u="${k}" data-n="5">+5</button>` : ''}`).join('')}<button class="btn sm" data-a="depall">Send all</button></div>` : `<p class="mute">No troops in reserve. Recruit some in the Army tab.</p>`;
    const l = r.fort || 0;
    h += l < FORT.length ? `<div class="row"><button class="btn sm" data-a="fort" ${S.f < FORT[l] ? 'disabled' : ''}>Fortify to level ${l + 1} $${fm(FORT[l])}<small>+30% defense</small></button></div>` : '<p class="mute">Fully fortified.</p>';
    const E = EXT[EXP[sel]], ec = exCost(sel);
    const xl = r.ex || 0;
    h += `<p class="lab">Main export: ${EXN[EXP[sel]]}</p>` + (xl ? `<p class="mute">${E[0]} level ${xl}: +$${Math.round(exRate(sel) * xl)}/s</p>` : '') + (xl < 3 ? `<div class="row"><button class="btn sm" data-a="ex" ${S.f < ec ? 'disabled' : ''}>${xl ? 'Upgrade to level ' + (xl + 1) : 'Build ' + E[0].toLowerCase()} $${fm(ec)}<small>+$${Math.round(exRate(sel))}/s income</small></button></div>` : '');
  } else if (r.o === 'N') {
    if (!front(sel)) h += `<p class="mute">Not bordering your territory: ${via(sel)} first.</p>`;
    else { const c = A.secureCost(sel), why = bt ? 'Wait for the battle here to end' : S.f < c ? 'Need $' + fm(Math.ceil(c - S.f)) + ' more' : ''; h += `<p class="mute">Neutral country. Secure it with aid and a small peacekeeping force before ${MODE.fac ? 'a rival faction' : 'the ' + MODE.e} grabs it.</p><div class="row"><button class="btn gold" data-a="sec" ${why ? 'disabled' : ''}>Secure for $${fm(c)}${why ? `<small>${why}</small>` : ''}</button></div>`; }
  } else {
    const fr = front(sel), hp = hops(sel), src = fr && A.src(sel);
    if (fr || hp <= 2) {
      h += picker(sel);
      const g = src && G.useSrc ? S.r[src].p * 0.7 : 0, fp = cpow(G.force) + g, o = Math.round(chance(fp, sel) * 100);
      if (fr) {
        if (src) { const sp = Math.round(S.r[src].p * 0.7), kp = Math.round(S.r[src].p - sp); h += `<div class="row"><button class="btn sm ${G.useSrc ? 'gold' : ''}" data-a="src">${G.useSrc ? 'Bringing' : 'Also bring'} troops from ${nm(src)}<small>${G.useSrc ? `+${sp} strength · ${kp} stay in ${nm(src)} · tap to undo` : `+${sp} strength · leaves ${kp} to hold ${nm(src)}`}</small></button></div>`; }
        const ev = Math.round(r.p * Math.sqrt(defb(sel)) * 1.1), pct = fp + ev ? Math.round(fp / (fp + ev) * 100) : 50, verdict = !fp ? 'Pick troops to see the odds' : o >= 75 ? 'Decisive victory' : o >= 55 ? 'Likely victory' : o >= 40 ? 'Close fight' : o >= 20 ? 'Likely defeat' : 'Crushing defeat';
        h += `<div class="bop" aria-label="Balance of power"><div class="bb"><i style="width:${pct}%"></i><u></u></div><div class="lb"><span><b>${Math.round(fp)}</b> you</span><span class="${o >= 60 ? 'g' : o >= 35 ? 'y' : 'r'}">${verdict}${fp ? ' · ' + o + '%' : ''}</span><span>them <b>${ev}</b></span></div></div>
        <div class="row two atk"><button class="btn ${fp && o < 35 ? 'risk' : 'hot'}" data-a="auto" ${fp ? '' : 'disabled'}>${bt ? 'Send to the fight' : fp && o < 35 ? 'Attack anyway' : 'Auto-resolve'}${fp ? `<small>${o}% to win</small>` : ''}</button><button class="btn gold" data-a="lead" ${fp && !bt ? '' : 'disabled'}>Command the assault${bt ? '<small>Battle under way here</small>' : ''}</button></div><button class="btn blk" data-a="qlead" ${fp && !bt ? '' : 'disabled'}>Quick battle</button>`;
      } else h += `<p class="mute">Not bordering your territory, so no ground assault yet. ${cap(via(sel))} first, or drop paratroopers.</p>`;
    } else h += `<p class="mute">Deep behind enemy lines: ${via(sel)} first, or soften it up with missiles or bombers.</p>`;
    h += `<p class="lab">Support</p><div class="abl">${Object.keys(ABL).filter(t => t !== 'para' || hp <= 2).map(t => { const a = ABL[t], w = abilityWhy(t, sel), why = w === 'Needs ' + RANKS[a.r] ? rkLock(a.r, a.c) : w; return `<button class="btn sm ${t === 'para' ? 'sup2' : ''}" data-a="ab" data-t="${t}" ${why ? 'disabled' : ''}><span>${a.n}<em>$${fm(a.c)}</em></span><small>${why || a.d}</small></button>`; }).join('')}</div>`;
  }
  if (r.o !== 'A') h += `<p class="mute">Main export: ${EXN[EXP[sel]]}${r.ex ? ' · ' + EXT[EXP[sel]][0].toLowerCase() + ' running' : ''}</p>`;
  if (SPC[sel]) h += `<p class="mute"><b style="color:#f0c419">${SPN[SPC[sel]][0]}.</b> ${SPN[SPC[sel]][1]} for whoever holds it (up to 3 of a kind).</p>`;
  if (MODE.fac) { const c = Object.keys(CONT).find(c => CONT[c].includes(sel)); if (c) h += `<p class="mute">${c}: you hold ${CONT[c].filter(k => G.S.r[k].o === 'A').length} of ${CONT[c].length}. Hold all of it for +4% income.</p>`; }
  if (r.o === 'E' && MODE.fac) { const a = aiOf(r.fc); h += `<p class="mute">${facN(sel)}: ${AB[aRank(a)]} · ${Object.keys(a.tk).length} techs · +$${Math.round(incOf('E', r.fc))}/s${a.rs ? ' · researching ' + (a.rs.id === 'doc' ? DOC[r.fc | 0][0] : TECH[a.rs.id[0]][1][+a.rs.id[1]][0]) : ''}</p><p class="mute">${stance(r.fc | 0)}</p>`; }
  set(P, h);
}

function base() {
  const S = G.S, r = rank(); let h = '';
  for (const k in BL) {
    const d = BL[k], l = S.b[k], c = A.buildCost(k), req = d.r + Math.max(0, l - 1), max = l >= 6, ok = !max && S.f >= c && r >= req;
    h += `<div class="bcard${l ? '' : ' off'}"><span class="bi">${BI[k] || BI.hq}</span><div><h4>${d.n}</h4>${pips(l)}<p>${d.d || (l ? 'Level ' + l : 'Not built')}</p></div>${max ? '<span class="maxed">Max</span>' : `<button class="btn sm ${ok ? 'gold' : ''}" data-b="${k}" ${ok ? '' : 'disabled'}>${l ? 'Upgrade' : 'Build'}<small>${r < req ? rkLock(req, c) : '$' + fm(c)}</small></button>`}</div>`;
  }
  set($('#blds'), h);
  let u = '';
  for (const k of UK) {
    const p = upw(k), l = S.b[U[k].b], c = uc(k);
    u += `<div class="ucard${l ? '' : ' lock'}"><div class="thumb">${art(k, 'me')}${l ? `<u>×${fl(S.res[k])}</u>` : ''}</div><div><h4>${U[k].n}</h4>${l ? `<div class="kv"><span><small>Strength</small>${Math.round(p * 10) / 10}</span><span><small>Cost</small>$${fm(c)}</span><span><small>Ready</small>${fl(S.res[k])}</span></div>` : `<p class="req">Build the ${BL[U[k].b].n.toLowerCase()} first (${AB[BL[U[k].b].r]})</p>`}</div>${l ? `<div class="row"><button class="btn sm ${S.f >= c ? 'gold' : ''}" data-u="${k}" data-n="1" ${S.f >= c ? '' : 'disabled'}>Recruit · $${fm(c)}</button><button class="btn sm" data-u="${k}" data-n="5" ${S.f >= c * 5 ? '' : 'disabled'}>×5 · $${fm(c * 5)}</button></div>` : ''}</div>`;
  }
  const ud = under('A'); if (MODE.fac) u = `<p class="mute ud">${ud > 0.05 ? `Underdog bonus: troops ${Math.round(40 * ud)}% cheaper, research ${Math.round(50 * ud)}% faster, XP +${Math.round(100 * ud)}%.` : 'No underdog bonus: you are keeping pace with the leading faction.'}</p>` + u;
  set($('#units'), u);
  research();
}

// Research tree: 4 branches x 4 rows (rank-gated) + your faction's doctrine. Tap a tech, then research it.
function research() {
  const S = G.S, rk = rank(), d = docOf('A'), sel = G.tsel || 'a0';
  const node = (id, n) => { const why = techWhy(id, S.tk, rk), st = S.tk[id] ? 'dn' : S.rs && S.rs.id === id ? 'rs' : why ? 'lk' : 'av';
    return `<button class="tn ${st}${id === 'doc' ? ' doc' : ''}${sel === id ? ' sel' : ''}" data-tk="${id}">${n}<small>${st === 'dn' ? 'Done' : st === 'rs' ? Math.ceil(S.rs.t) + 's' : st === 'lk' ? why : '$' + fm(tcost(id))}</small></button>`; };
  let h = `<p class="mute">${S.rs ? `Researching <b>${techName(S.rs.id)}</b>, ${Math.ceil(S.rs.t)}s left.${S.rq && S.rq.length ? ' Queued: ' + S.rq.map(techName).join(', ') + '.' : ''}` : S.rq && S.rq.length ? `Queue waiting: ${techName(S.rq[0])} needs ${techWhy(S.rq[0], S.tk, rk) || '$' + fm(tcost(S.rq[0]))}.` : 'One project at a time; queue up to 3 more. Each rank unlocks a new row and needs the tech above it.'}</p>`;
  // the selected tech's details sit above the grid and stay in view while you scroll it
  if (sel !== 'doc' || d != null) {
    const why = techWhy(sel, S.tk, rk), [n, fx] = sel === 'doc' ? DOC[d] : TECH[sel[0]][1][+sel[1]], c = tcost(sel), q = S.rs && !S.tk[sel] && S.rs.id !== sel && !(S.rq || []).includes(sel), ok = q || (!why && !S.rs && S.f >= c);
    h += `<div class="card tdet"><h4>${n}</h4><p>${fx}</p><div class="row"><button class="btn sm ${ok ? 'gold' : ''}" data-rs="1" ${ok ? '' : 'disabled'}>${S.tk[sel] ? 'Researched' : S.rs && S.rs.id === sel ? 'Researching' : (S.rq || []).includes(sel) ? 'Queued' : q ? 'Queue · $' + fm(c) : 'Research $' + fm(c)}<small>${q ? 'Starts when the lab is free' + (why ? ' and ' + why.toLowerCase() : '') : why && !S.tk[sel] ? (AB.includes(why.slice(6)) ? rkLock(AB.indexOf(why.slice(6)), c) : why) : ''}</small></button></div></div>`;
  }
  h += `<div class="tt">${Object.values(TECH).map(b => `<b>${b[0]}</b>`).join('')}`;
  for (let t = 0; t < 4; t++) for (const b in TECH) h += node(b + t, TECH[b][1][t][0]);
  if (d != null) h += node('doc', DOC[d][0] + ' doctrine');
  set($('#tech'), h + '</div>');
}

function orders() {
  const S = G.S, s = Math.ceil(S.sup);
  let h = `<div class="sup"><div><b>Supply drop</b><br><small class="mute">${s ? 'Next drop in ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : 'Ready: about a minute of income'}</small></div><button class="btn ${s ? '' : 'gold'}" data-a="sup" ${s ? 'disabled' : ''}>${s ? 'Incoming' : 'Collect $' + fm(A.supplyAmt())}</button></div>`;
  for (const o of S.op ? [S.op, ...S.ord] : S.ord) h += `<div class="ord${o.op ? ' op' : ''}">${o.op ? '<span class="ins">Operation</span>' : ''}<b>${otx(o)}</b><div class="rw">Reward<em>$${fm(o.$)}</em><em>${o.xp} XP</em><span>${Math.min(o.got, o.n)} / ${o.n}</span></div><div class="bar"><i style="width:${Math.min(100, o.got / o.n * 100)}%"></i></div></div>`;
  set($('#orders'), h);
}

const logR = () => set($('#log'), G.S.log.map(x => `<li class="${x.h ? 'h' : ''}"><time>${Math.floor(x.t / 60)}:${String(x.t % 60).padStart(2, '0')}</time>${x.m}</li>`).join(''));
// First minutes only: one "next step" for a new player, read from the game state. Tap it to go there; x hides tips for good.
let tipsOff = false; try { tipsOff = localStorage.getItem('warfront-tips') === 'off'; } catch (e) { /* private mode */ }
function tip() {
  const S = G.S, T = S.tut || {}, K = Object.keys(S.r), fr = o => K.filter(k => S.r[k].o === o && front(k));
  let t = null;
  if (!tipsOff && !S.pick && !G.paused && !G.over && S.t < 900) {
    const nf = fr('N')[0], ef = fr('E').sort((a, b) => S.r[a].p - S.r[b].p)[0];
    if (!T.r) t = ['army', 'Recruit troops in the Army tab. They wait at HQ until you send them.'];
    else if (!T.s && nf) t = [nf, `Secure ${nm(nf)}: a neutral country next to you, for income and a new border.`];
    else if (!T.a && ef) t = [ef, `Attack ${nm(ef)}: pick troops, check the odds, then auto-resolve or command it.`];
    else if (!T.o) t = ['orders', 'Orders pay most of your XP. Promotions unlock units, buildings and research rows.'];
  }
  const el = $('#hint'); if (!el) return; el.hidden = !t;
  if (t) set(el, `<button class="hgo" data-go="${t[0]}"><small>Next step</small>${t[1]}</button><button class="hx" aria-label="Hide tips">×</button>`);
}
const done = f => { (G.S.tut = G.S.tut || {})[f] = 1; };
export function renderUI() { hud(); panel(); base(); orders(); logR(); tip(); }

// In-page dialog. btns: [[label, fn, cls]]; a button closes the dialog after running fn.
// Dialogs wait while a personal battle is on screen, then show once you're back on the map.
const queued = [];
on('mini:close', () => { while (queued.length) { const q = queued.shift(); modal(q[0], q[1], q[2]); } });
// nb = non-blocking card: taps around it reach the game. Taps in the first 450 ms were meant for something else and are ignored.
export function modal(html, btns, nb) {
  if (!document.querySelector('#ov').hidden || document.querySelector('#tac')?.hidden === false) { queued.push([html, btns, nb]); return null; }
  const m = document.createElement('div'), t0 = performance.now(); m.className = nb ? 'mdl nb arm' : 'mdl'; m.setAttribute('role', 'dialog');
  setTimeout(() => m.classList.remove('arm'), 450);
  m.innerHTML = `<div class="dlg">${html}<div class="row">${btns.map((b, i) => `<button class="btn ${b[2] || ''}" data-i="${i}">${b[0]}</button>`).join('')}</div></div>`;
  m.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || performance.now() - t0 < 450) return; m.remove(); const f = btns[+t.dataset.i][1]; if (f) f(); save(); renderUI(); });
  document.body.appendChild(m); return m;
}
function promoted(r) {
  const un = [...Object.keys(BL).filter(k => BL[k].r === r).map(k => 'Build: ' + BL[k].n),
    ...UK.filter(u => BL[U[u].b].r === r).map(u => 'Unit: ' + U[u].n),
    ...Object.keys(ABL).filter(k => ABL[k].r === r).map(k => 'Ability: ' + ABL[k].n + ' (' + ABL[k].d.toLowerCase() + ')'),
    ...(r <= 3 ? ['Research: row ' + (r + 1) + ' of the tech tree'] : r === 5 ? ['Research: your faction doctrine'] : []),
    'Your buildings can go one level higher (up to 6)', 'All units +5% strength'];
  const ops = opChoices();
  modal(`<span class="ins">${AB[r]}</span><h2>Promoted</h2><p>You are now ${RANKS[r]}. Unlocked:</p><ul>${un.map(x => `<li>${x}</li>`).join('')}</ul><p class="lab">Choose your next operation${G.S.op ? ' (replaces the current one)' : ''}</p>`,
    ops.map(o => [`${otx(o)}<small>$${fm(o.$)} · ${o.xp} XP</small>`, () => { G.S.op = o; }, 'gold op']), 1);
}

let tt;
function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }

export function initUI() {
  if (!$('#orders')) { const s = document.createElement('section'); s.className = 'box'; s.innerHTML = '<h2>Orders</h2><div id="orders"></div>'; const p = $('#panel'); p.parentNode.insertBefore(s, p.nextSibling); }
  on('toast', toast);
  on('change', renderUI);
  on('promote', promoted);
  on('capture', () => done('s'));
  const hn = document.createElement('div'); hn.id = 'hint'; hn.hidden = true; document.body.appendChild(hn);
  hn.addEventListener('click', e => {
    const x = e.target.closest('.hx'), g = e.target.closest('[data-go]');
    if (x) { tipsOff = true; try { localStorage.setItem('warfront-tips', 'off'); } catch (er) { /* private mode */ } hn.hidden = true; return; }
    if (!g) return; const k = g.dataset.go;
    if (k === 'army' || k === 'orders') { if (k === 'orders') done('o'); $(`.tab[data-t=${k}]`).click(); }
    else { flyTo(k, Math.max(cam.z, 1.3), 600); G.sel = k; emit('select', k); }
    renderUI();
  });
  $('.tabs').addEventListener('click', e => { if (e.target.closest('[data-t=orders]')) done('o'); });
  on('select', () => {
    G.force = ZERO(); G.useSrc = false; renderUI();
    const P = $('#panel'), t = P.getBoundingClientRect().top; if (t > innerHeight - 80) P.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  const lost = () => { $('#eh').textContent = 'HQ lost'; $('#ep').textContent = `The ${facN(HQ)} took ${nm(HQ)}. Regroup and start a new campaign.`; $('#end').hidden = false; };
  on('end', w => {
    if (!w) return lost();
    modal(`<h2>Victory</h2><p>${MODE.all ? 'Every region on the map flies your flag.' : nm(CAPITAL) + ' has fallen and the ' + MODE.e + ' is broken.'} You won the war as ${RANKS[rank()]}.</p>`,
      [['Keep playing', null, 'gold'], ['New campaign', () => { reset(); }, 'dgr']]);
  });
  // a saved war that is already lost shows the end screen (not while a World Conquest faction is being picked); another campaign hides it
  const endChk = () => { if (!G.S.pick && G.S.r[HQ].o !== 'A') { G.over = true; lost(); } else $('#end').hidden = true; };
  endChk(); on('change', endChk);
  $('#panel').addEventListener('click', e => {
    const t = e.target.closest('[data-a]'), sel = G.sel; if (!t || t.disabled || !sel) return;
    const a = t.dataset.a, u = t.dataset.u, f = G.force;
    if (a === 'dep') A.deploy(sel, u, +t.dataset.n);
    else if (a === 'depall') A.deployAll(sel);
    else if (a === 'p') { if (f[u] < fl(G.S.res[u])) f[u]++; }
    else if (a === 'm') { if (f[u] > 0) f[u]--; }
    else if (a === 'all') f[u] = fl(G.S.res[u]);
    else if (a === 'src') G.useSrc = !G.useSrc;
    else if (a === 'sec') A.secure(sel);
    else if (a === 'fort') A.fortify(sel);
    else if (a === 'ex') A.export(sel);
    else if (a === 'ab') A.ability(t.dataset.t, sel);
    else if (a === 'auto') { if (A.assault(sel, true, G.useSrc ? A.src(sel) : null)) done('a'); G.useSrc = false; }
    else if (a === 'fac') { if (A.playAs(+t.dataset.n)) centerOn(HQ); }
    else if (a === 'lead' || a === 'qlead') { const o = A.assault(sel, false, G.useSrc ? A.src(sel) : null); G.useSrc = false; if (o) done('a'); if (o) cinematic(sel, 'atk', () => (a === 'lead' ? startTac : startMini)(o)); }
    else if (a === 'def' || a === 'qdef') { const b = busy(sel); if (b && b.side === 'E') { const o = { mode: 'def', reg: sel, A: G.S.r[sel].p, D: b.atk, b, comp: G.S.r[sel].comp }; G.paused = true; cinematic(sel, 'def', () => (a === 'def' ? startTac : startMini)(o)); } }
    save(); renderUI();
  });
  $('#orders').addEventListener('click', e => { const t = e.target.closest('[data-a="sup"]'); if (!t || t.disabled) return; A.supply(); save(); renderUI(); });
  $('#blds').addEventListener('click', e => { const t = e.target.closest('[data-b]'); if (!t || t.disabled) return; A.build(t.dataset.b); save(); renderUI(); });
  $('#tech').addEventListener('click', e => { const t = e.target.closest('[data-tk],[data-rs]'); if (!t || t.disabled) return; if (t.dataset.tk) G.tsel = t.dataset.tk; else A.research(G.tsel || 'a0'); save(); renderUI(); });
  $('#units').addEventListener('click', e => { const t = e.target.closest('[data-u]'); if (!t || t.disabled) return; A.buy(t.dataset.u, +t.dataset.n); done('r'); save(); renderUI(); });
  let rs = 0;
  $('#reset').onclick = () => { const b = $('#reset'); if (rs) { reset(); rs = 0; b.textContent = 'New campaign'; $('#end').hidden = true; return; } rs = 1; b.textContent = 'Tap again to wipe progress'; setTimeout(() => { rs = 0; b.textContent = 'New campaign'; }, 3000); };
  $('#again').onclick = () => { reset(); $('#end').hidden = true; };
  // The world pauses while the page is hidden: no offline play in any mode.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { G.away = true; save(); }
    else G.away = false;
  });
  // map controls
  const mid = () => { const r = $('#map').getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
  $('#zin').onclick = () => zoomAt(...mid(), 1.5);
  $('#zout').onclick = () => zoomAt(...mid(), 1 / 1.5);
  $('#zhq').onclick = () => centerOn(HQ, Math.max(cam.z, 1.2));
}

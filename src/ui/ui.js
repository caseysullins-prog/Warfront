// DOM UI: HUD, region panel, base, recruit, orders, war log, toasts and in-page dialogs.
import { G, U, UK, BL, ABL, RANKS, AB, RXP, TOTAL, HQ, FORT, rank, upw, cnt, inc, fm, nm, cpow, front, busy, hops, save, ZERO } from '../core/state.js';
import { A, reset, chance, abilityWhy, defb } from '../core/sim.js';
import { on, emit } from '../core/bus.js';
import { startMini } from '../battle/battle.js';
import { cinematic } from './command.js';
import { zoomAt, centerOn, cam } from '../map/mapview.js';

const $ = s => document.querySelector(s);
const set = (el, h) => { if (el && el._h !== h) { el.innerHTML = h; el._h = h; } };
const SHORT = { inf: 'Inf', tank: 'Abrams', arty: 'HIMARS', heli: 'Apache', drone: 'Reaper' };
const chips = c => UK.filter(u => c[u] >= 0.5).map(u => `<span class="chip">${SHORT[u]} ${Math.round(c[u])}</span>`).join('') || '<span class="mute">No troops</span>';
const fl = x => Math.floor(x + 1e-6);

const CSS = `
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.chip{font-size:13px;padding:3px 8px;border-radius:99px;background:rgba(74,144,226,.16);color:#cfe2f8}
.tug{position:relative;height:14px;border-radius:7px;background:var(--e);overflow:hidden;margin-top:8px}.tug i{position:absolute;inset:0 auto 0 0;background:var(--a);transition:width .25s}
.tugl{display:flex;justify-content:space-between;font-size:13px;margin-top:4px;color:var(--mu)}
.mv{font-size:13px;color:var(--mu);margin:6px 0 0}
.abl{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin-top:8px}.abl .btn{text-align:left}
.ord{padding:10px 0;border-top:1px solid var(--ln)}.ord b{display:block;font-size:15px}.ord small{color:var(--mu);font-size:13px}
.ord .bar i{background:var(--a)}.sup{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:10px}
.btn.gold{background:var(--y);border-color:var(--y);color:#141006}
.mdl{position:fixed;inset:0;z-index:45;display:grid;place-items:center;background:rgba(0,0,0,.7);padding:16px}
.mdl .dlg ul{text-align:left;color:var(--ink);padding-left:20px;margin:10px 0 16px}.mdl .dlg li{margin:4px 0}
.mdl .ins{display:inline-block;background:var(--a);color:#06121f;font:700 22px Oswald,sans-serif;padding:6px 12px;border-radius:8px;margin-bottom:8px}
.mdl .row{justify-content:center}`;

function hud() {
  const S = G.S, r = rank(), a = RXP[r], b = RXP[r + 1];
  $('#ab').textContent = AB[r]; $('#rn').textContent = RANKS[r];
  $('#xpb').style.width = (b ? Math.min(100, (S.xp - a) / (b - a) * 100) : 100) + '%';
  $('#xpt').textContent = b ? Math.floor(S.xp) + ' / ' + b + ' XP' : 'Top rank';
  $('#fd').textContent = '$' + fm(S.f); $('#ic').textContent = '+$' + inc() + '/s income'; $('#rc').textContent = cnt('A') + ' / ' + TOTAL;
}

// Force picker (reserves at HQ) used for assaults and paratroopers.
function picker(sel) {
  const S = G.S, f = G.force, av = UK.filter(k => upw(k) && (fl(S.res[k]) > 0 || f[k] > 0));
  if (!av.length) return '<p class="mute">No troops in reserve. Recruit some below.</p>';
  return `<p class="lab">Pick troops from your reserves</p>${av.map(k => `<div class="st"><span>${U[k].n}<small>${fl(S.res[k])} in reserve</small></span><button class="btn sq" data-a="m" data-u="${k}" aria-label="Fewer ${U[k].n}">−</button><b>${f[k]}</b><button class="btn sq" data-a="p" data-u="${k}" aria-label="More ${U[k].n}">+</button><button class="btn w" data-a="all" data-u="${k}">All</button></div>`).join('')}`;
}

function panel() {
  const P = $('#panel'), S = G.S, sel = G.sel;
  if (!sel) { set(P, '<h2>Command</h2><p class="mute">The Iron Pact is pushing west from Moscow. Tap a region on the map to reinforce it, attack across the front line, or secure a neutral country. Capture Moscow to win. Drag to pan, pinch or scroll to zoom.</p>'); return; }
  const r = S.r[sel], bt = busy(sel), own = { A: 'Allied', E: 'Iron Pact', N: 'Neutral' }[r.o];
  let h = `<div class="ph"><div><h3>${nm(sel)}</h3><span class="tag ${r.o}">${own}</span>${r.fort ? ` <span class="tag A">Fort ${r.fort}</span>` : ''}</div><div class="big">${Math.round(r.p)}<small>strength</small></div></div>`;
  if (r.comp) h += `<div class="chips">${chips(r.comp)}</div>`;
  if (bt) {
    const al = bt.side === 'A', ap = Math.round(bt.atk), dp = Math.round(bt.def ?? r.p), w = Math.round((al ? bt.prog : 1 - bt.prog) * 100);
    h += `<div class="alert">${al ? 'Your assault is under way' : 'Under attack from ' + nm(bt.from)} · ${Math.ceil(bt.t)}s left
      <div class="tug"><i style="width:${w}%"></i></div><div class="tugl"><span>Allied ${al ? ap : dp}</span><span>Iron Pact ${al ? dp : ap}</span></div></div>`;
    if (!al && r.o === 'A') h += `<button class="btn hot" data-a="def">Lead the defense yourself</button>`;
  }
  const mv = G.moves.filter(m => m.to === sel && m.kind !== 'bomber');
  for (const m of mv) h += `<p class="mv">${m.side === 'A' ? (m.kind === 'para' ? 'Paratroopers' : 'Your convoy') + ' (' + Math.round(cpow(m.units)) + ')' : 'Iron Pact column (' + Math.round(m.pw) + ')'} arriving in ${Math.ceil(m.t)}s</p>`;
  if (r.o === 'A') {
    const any = UK.filter(k => fl(S.res[k]) > 0 && upw(k)), far = sel !== HQ;
    h += any.length ? `<p class="lab">Send reserves here${far ? ' (they travel from HQ)' : ''}</p><div class="row">${any.map(k => `<button class="btn sm" data-a="dep" data-u="${k}" data-n="1">+1 ${SHORT[k]}<small>${fl(S.res[k])} ready</small></button>${S.res[k] >= 5 ? `<button class="btn sm" data-a="dep" data-u="${k}" data-n="5">+5</button>` : ''}`).join('')}<button class="btn sm" data-a="depall">Send all</button></div>` : `<p class="mute">No troops in reserve. Recruit some below.</p>`;
    const l = r.fort || 0;
    h += l < FORT.length ? `<div class="row"><button class="btn sm" data-a="fort" ${S.f < FORT[l] ? 'disabled' : ''}>Fortify to level ${l + 1} $${fm(FORT[l])}<small>+30% defense</small></button></div>` : '<p class="mute">Fully fortified.</p>';
  } else if (r.o === 'N') {
    if (!front(sel)) h += `<p class="mute">Not on your front line. Take a neighboring region first.</p>`;
    else { const c = A.secureCost(sel); h += `<p class="mute">Neutral country. Secure it with aid and a small peacekeeping force before the Iron Pact grabs it.</p><div class="row"><button class="btn" data-a="sec" ${S.f < c || bt ? 'disabled' : ''}>Secure for $${fm(c)}</button></div>`; }
  } else {
    const fr = front(sel), hp = hops(sel), src = fr && A.src(sel);
    if (fr || hp <= 2) {
      h += picker(sel);
      const g = src && G.useSrc ? S.r[src].p * 0.7 : 0, fp = cpow(G.force) + g, o = Math.round(chance(fp, sel) * 100);
      if (fr) {
        if (src) h += `<div class="row"><button class="btn sm ${G.useSrc ? 'gold' : ''}" data-a="src">${G.useSrc ? 'Using' : 'Add'} ${nm(src)} garrison<small>+${Math.round(S.r[src].p * 0.7)} strength</small></button></div>`;
        const ev = Math.round(r.p * Math.sqrt(defb(sel)) * 1.1), pct = fp + ev ? Math.round(fp / (fp + ev) * 100) : 50, verdict = !fp ? 'Pick troops to see the odds' : o >= 75 ? 'Decisive victory' : o >= 55 ? 'Likely victory' : o >= 40 ? 'Close fight' : o >= 20 ? 'Likely defeat' : 'Crushing defeat';
        h += `<div class="bop" aria-label="Balance of power"><div class="bb"><i style="width:${pct}%"></i><u></u></div><div class="lb"><span><b>${Math.round(fp)}</b> you</span><span class="${o >= 60 ? 'g' : o >= 35 ? 'y' : 'r'}">${verdict}${fp ? ' · ' + o + '%' : ''}</span><span>them <b>${ev}</b></span></div></div>
        <div class="row"><button class="btn" data-a="auto" ${fp ? '' : 'disabled'}>${bt ? 'Send to the fight' : 'Auto-resolve'}</button><button class="btn hot" data-a="lead" ${fp && !bt ? '' : 'disabled'}>Lead the assault</button></div>`;
      }
    } else h += `<p class="mute">Deep behind enemy lines. Soften it up with missiles or bombers.</p>`;
    h += `<p class="lab">Support</p><div class="abl">${Object.keys(ABL).filter(t => t !== 'para' || hp <= 2).map(t => { const a = ABL[t], why = abilityWhy(t, sel); return `<button class="btn sm ${t === 'para' ? '' : 'hot'}" data-a="ab" data-t="${t}" ${why ? 'disabled' : ''}>${a.n} $${fm(a.c)}<small>${why || a.d}</small></button>`; }).join('')}</div>`;
  }
  set(P, h);
}

function base() {
  const S = G.S, r = rank(); let h = '';
  for (const k in BL) {
    const d = BL[k], l = S.b[k], c = A.buildCost(k), req = d.r + Math.max(0, l - 1), max = l >= 6, ok = !max && S.f >= c && r >= req;
    h += `<div class="card"><div><h4>${d.n}<small>${l ? 'Level ' + l : 'Not built'}</small></h4><p>${d.d}</p></div>${max ? '<span class="mute">Max</span>' : `<button class="btn sm" data-b="${k}" ${ok ? '' : 'disabled'}>${l ? 'Upgrade' : 'Build'} $${fm(c)}${r < req ? '<small>Needs ' + AB[req] + '</small>' : ''}</button>`}</div>`;
  }
  set($('#blds'), h);
  let u = '';
  for (const k of UK) {
    const p = upw(k), l = S.b[U[k].b];
    u += `<div class="card"><div><h4>${U[k].n}<small>${fl(S.res[k])} ready</small></h4><p>${l ? 'Strength ' + (Math.round(p * 10) / 10) + ' each' : 'Build the ' + BL[U[k].b].n.toLowerCase() + ' first (' + AB[BL[U[k].b].r] + ')'}</p></div>${l ? `<div class="row"><button class="btn sm" data-u="${k}" data-n="1" ${S.f >= U[k].c ? '' : 'disabled'}>Buy $${fm(U[k].c)}</button><button class="btn sm" data-u="${k}" data-n="5" ${S.f >= U[k].c * 5 ? '' : 'disabled'}>×5</button></div>` : ''}</div>`;
  }
  set($('#units'), u);
}

function orders() {
  const S = G.S, s = Math.ceil(S.sup);
  let h = `<div class="sup"><div><b>Supply drop</b><br><small class="mute">${s ? 'Next drop in ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : 'Ready: about a minute of income'}</small></div><button class="btn ${s ? '' : 'gold'}" data-a="sup" ${s ? 'disabled' : ''}>${s ? 'Incoming' : 'Collect $' + fm(A.supplyAmt())}</button></div>`;
  for (const o of S.ord) h += `<div class="ord"><b>${o.txt}</b><small>Reward $${fm(o.$)} · ${o.xp} XP · ${Math.min(o.got, o.n)} / ${o.n}</small><div class="bar"><i style="width:${Math.min(100, o.got / o.n * 100)}%"></i></div></div>`;
  set($('#orders'), h);
}

const logR = () => set($('#log'), G.S.log.map(x => `<li class="${x.h ? 'h' : ''}"><time>${Math.floor(x.t / 60)}:${String(x.t % 60).padStart(2, '0')}</time>${x.m}</li>`).join(''));
export function renderUI() { hud(); panel(); base(); orders(); logR(); }

// In-page dialog. btns: [[label, fn, cls]]; a button closes the dialog after running fn.
// Dialogs wait while a personal battle is on screen, then show once you're back on the map.
const queued = [];
on('mini:close', () => { while (queued.length) { const q = queued.shift(); modal(q[0], q[1]); } });
export function modal(html, btns) {
  if (!document.querySelector('#ov').hidden) { queued.push([html, btns]); return null; }
  const m = document.createElement('div'); m.className = 'mdl'; m.setAttribute('role', 'dialog');
  m.innerHTML = `<div class="dlg">${html}<div class="row">${btns.map((b, i) => `<button class="btn ${b[2] || ''}" data-i="${i}">${b[0]}</button>`).join('')}</div></div>`;
  m.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t) return; m.remove(); const f = btns[+t.dataset.i][1]; if (f) f(); save(); renderUI(); });
  document.body.appendChild(m); return m;
}
function promoted(r) {
  const un = [...Object.keys(BL).filter(k => BL[k].r === r).map(k => 'Build: ' + BL[k].n),
    ...UK.filter(u => BL[U[u].b].r === r).map(u => 'Unit: ' + U[u].n),
    ...Object.keys(ABL).filter(k => ABL[k].r === r).map(k => 'Ability: ' + ABL[k].n + ' (' + ABL[k].d.toLowerCase() + ')'),
    'Buildings can now be upgraded to level ' + Math.min(6, r + 1), 'All units +5% strength'];
  modal(`<span class="ins">${AB[r]}</span><h2>Promoted</h2><p>You are now ${RANKS[r]}. Unlocked:</p><ul>${un.map(x => `<li>${x}</li>`).join('')}</ul>`, [['Carry on', null, 'gold']]);
}
function awayCheck(sec) {
  if (sec < 60 || G.over || !G.S.t) return;
  const a = A.awayPay(sec), m = Math.round(Math.min(sec, 7200) / 60);
  modal(`<h2>While you were away…</h2><p>The front held for ${m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min'}. Your regions kept paying in.</p><p class="big">$${fm(a)}</p>`,
    [['Collect', () => { G.S.f += a; emit('offline', a); }, 'gold']]);
}

let tt;
function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }

export function initUI() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  if (!$('#orders')) { const s = document.createElement('section'); s.className = 'box'; s.innerHTML = '<h2>Orders</h2><div id="orders"></div>'; const p = $('#panel'); p.parentNode.insertBefore(s, p.nextSibling); }
  on('toast', toast);
  on('change', renderUI);
  on('promote', promoted);
  on('select', () => {
    G.force = ZERO(); G.useSrc = false; renderUI();
    const P = $('#panel'), t = P.getBoundingClientRect().top; if (t > innerHeight - 80) P.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  const lost = () => { $('#eh').textContent = 'HQ lost'; $('#ep').textContent = 'The Iron Pact took the US East Coast. Regroup and start a new campaign.'; $('#end').hidden = false; };
  on('end', w => {
    if (!w) return lost();
    modal(`<h2>Victory</h2><p>Moscow has fallen and the Iron Pact is broken. You won the war as ${RANKS[rank()]}.</p>`,
      [['Keep playing', null, 'gold'], ['New campaign', () => { reset(); }]]);
  });
  if (G.S.r[HQ].o !== 'A') { G.over = true; lost(); }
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
    else if (a === 'ab') A.ability(t.dataset.t, sel);
    else if (a === 'auto') { A.assault(sel, true, G.useSrc ? A.src(sel) : null); G.useSrc = false; }
    else if (a === 'lead') { const o = A.assault(sel, false, G.useSrc ? A.src(sel) : null); G.useSrc = false; if (o) cinematic(sel, 'atk', () => startMini(o)); }
    else if (a === 'def') { const b = busy(sel); if (b && b.side === 'E') { const o = { mode: 'def', reg: sel, A: G.S.r[sel].p, D: b.atk, b, comp: G.S.r[sel].comp }; G.paused = true; cinematic(sel, 'def', () => startMini(o)); } }
    save(); renderUI();
  });
  $('#orders').addEventListener('click', e => { const t = e.target.closest('[data-a="sup"]'); if (!t || t.disabled) return; A.supply(); save(); renderUI(); });
  $('#blds').addEventListener('click', e => { const t = e.target.closest('[data-b]'); if (!t || t.disabled) return; A.build(t.dataset.b); save(); renderUI(); });
  $('#units').addEventListener('click', e => { const t = e.target.closest('[data-u]'); if (!t || t.disabled) return; A.buy(t.dataset.u, +t.dataset.n); save(); renderUI(); });
  let rs = 0;
  $('#reset').onclick = () => { const b = $('#reset'); if (rs) { reset(); rs = 0; b.textContent = 'New campaign'; $('#end').hidden = true; return; } rs = 1; b.textContent = 'Tap again to wipe progress'; setTimeout(() => { rs = 0; b.textContent = 'New campaign'; }, 3000); };
  $('#again').onclick = () => { reset(); $('#end').hidden = true; };
  // The world pauses while the page is hidden; coming back pays offline earnings.
  awayCheck((Date.now() - (G.S.ts || Date.now())) / 1000);
  let hid = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { G.away = true; hid = Date.now(); save(); }
    else { G.away = false; if (hid) awayCheck((Date.now() - hid) / 1000); hid = 0; }
  });
  // map controls
  const mid = () => { const r = $('#map').getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
  $('#zin').onclick = () => zoomAt(...mid(), 1.5);
  $('#zout').onclick = () => zoomAt(...mid(), 1 / 1.5);
  $('#zhq').onclick = () => centerOn('use', Math.max(cam.z, 1.2));
}

// DOM UI (v1 layout): HUD, region panel, base, recruit, war log, toasts, end dialog.
import { G, U, BL, RANKS, AB, RXP, TOTAL, rank, upw, cnt, inc, fm, nm, fpow, odds, front, busy, save, ZERO } from '../core/state.js';
import { A, reset } from '../core/sim.js';
import { on, emit } from '../core/bus.js';
import { startMini } from '../battle/battle.js';
import { zoomAt, centerOn, cam } from '../map/mapview.js';

const $ = s => document.querySelector(s);
const set = (el, h) => { if (el._h !== h) { el.innerHTML = h; el._h = h; } };

function hud() {
  const S = G.S, r = rank(), a = RXP[r], b = RXP[r + 1];
  $('#ab').textContent = AB[r]; $('#rn').textContent = RANKS[r];
  $('#xpb').style.width = (b ? Math.min(100, (S.xp - a) / (b - a) * 100) : 100) + '%';
  $('#xpt').textContent = b ? Math.floor(S.xp) + ' / ' + b + ' XP' : 'Top rank';
  $('#fd').textContent = '$' + fm(S.f); $('#ic').textContent = '+$' + inc() + '/s income'; $('#rc').textContent = cnt('A') + ' / ' + TOTAL;
}

function panel() {
  const P = $('#panel'), S = G.S, sel = G.sel, force = G.force;
  if (!sel) { set(P, '<h2>Command</h2><p class="mute">The Iron Pact is pushing west from Moscow. Tap a region on the map to reinforce it, attack across the front line, or secure a neutral country. Capture Moscow to win. Drag to pan, pinch or scroll to zoom.</p>'); return; }
  const r = S.r[sel], bt = busy(sel), own = { A: 'Allied', E: 'Iron Pact', N: 'Neutral' }[r.o];
  let h = `<div class="ph"><div><h3>${nm(sel)}</h3><span class="tag ${r.o}">${own}</span></div><div class="big">${Math.round(r.p)}<small>strength</small></div></div>`;
  if (bt) {
    const pct = Math.round((1 - bt.t / bt.dur) * 100);
    h += `<div class="alert">${bt.side === 'E' ? 'Under attack: ' + Math.round(bt.atk) + ' strength coming from ' + nm(bt.from) : 'Your assault is under way with ' + Math.round(bt.atk) + ' strength'} · ${Math.ceil(bt.t)}s<div class="bar"><i style="width:${pct}%"></i></div></div>`;
    if (bt.side === 'E' && r.o !== 'E') h += `<button class="btn hot" data-a="def">Lead the defense yourself</button>`;
  }
  if (r.o === 'A') {
    const any = Object.keys(U).filter(k => S.res[k] > 0 && upw(k));
    h += any.length ? `<p class="lab">Deploy reserves here</p><div class="row">${any.map(k => `<button class="btn sm" data-a="dep" data-u="${k}">+1 ${U[k].n}<small>${S.res[k]} in reserve</small></button>`).join('')}<button class="btn sm" data-a="depall">Deploy all</button></div>` : `<p class="mute">No troops in reserve. Recruit some below.</p>`;
  } else if (!front(sel)) h += `<p class="mute">Not on your front line. Take a neighboring region first.</p>`;
  else if (r.o === 'N') { const c = A.secureCost(sel); h += `<p class="mute">Neutral country. Secure it with aid and a small peacekeeping force before the Iron Pact grabs it.</p><div class="row"><button class="btn" data-a="sec" ${S.f < c || bt ? 'disabled' : ''}>Secure for $${fm(c)}</button></div>`; }
  else if (!bt) {
    const fp = fpow(force), o = Math.round(odds(fp, r.p) * 100), av = Object.keys(U).filter(k => upw(k) && (S.res[k] > 0 || force[k] > 0));
    h += av.length ? `<p class="lab">Pick your assault force</p>${av.map(k => `<div class="st"><span>${U[k].n}<small>${S.res[k]} in reserve</small></span><button class="btn sq" data-a="m" data-u="${k}" aria-label="Fewer ${U[k].n}">−</button><b>${force[k]}</b><button class="btn sq" data-a="p" data-u="${k}" aria-label="More ${U[k].n}">+</button><button class="btn w" data-a="all" data-u="${k}">All</button></div>`).join('')}
      <p class="odds">Your ${Math.round(fp)} vs their ${Math.round(r.p)} · <b class="${o >= 60 ? 'g' : o >= 35 ? 'y' : 'r'}">${o}% chance</b> on auto-resolve</p>
      <div class="row"><button class="btn" data-a="auto" ${fp ? '' : 'disabled'}>Auto-resolve</button><button class="btn hot" data-a="lead" ${fp ? '' : 'disabled'}>Lead the assault</button></div>` : `<p class="mute">No troops in reserve. Recruit some below.</p>`;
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
  for (const k in U) {
    const p = upw(k), l = S.b[U[k].b];
    u += `<div class="card"><div><h4>${U[k].n}<small>${S.res[k]} ready</small></h4><p>${l ? 'Strength ' + (Math.round(p * 10) / 10) + ' each' : 'Build the ' + BL[U[k].b].n.toLowerCase() + ' first'}</p></div>${l ? `<div class="row"><button class="btn sm" data-u="${k}" data-n="1" ${S.f >= U[k].c ? '' : 'disabled'}>Buy $${fm(U[k].c)}</button><button class="btn sm" data-u="${k}" data-n="5" ${S.f >= U[k].c * 5 ? '' : 'disabled'}>×5</button></div>` : ''}</div>`;
  }
  set($('#units'), u);
}
const logR = () => set($('#log'), G.S.log.map(x => `<li class="${x.h ? 'h' : ''}"><time>${Math.floor(x.t / 60)}:${String(x.t % 60).padStart(2, '0')}</time>${x.m}</li>`).join(''));
export function renderUI() { hud(); panel(); base(); logR(); }

let tt;
function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }

export function initUI() {
  on('toast', toast);
  on('change', renderUI);
  on('select', () => {
    G.force = ZERO(); renderUI();
    const P = $('#panel'), t = P.getBoundingClientRect().top; if (t > innerHeight - 80) P.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  on('end', w => {
    $('#eh').textContent = w ? 'Victory' : 'HQ lost';
    $('#ep').textContent = w ? `Moscow has fallen and the Iron Pact is broken. You finished the war as ${RANKS[rank()]}.` : 'The Iron Pact took the US East Coast. Regroup and start a new campaign.';
    $('#end').hidden = false;
  });
  $('#panel').addEventListener('click', e => {
    const t = e.target.closest('[data-a]'), sel = G.sel; if (!t || t.disabled || !sel) return;
    const a = t.dataset.a, u = t.dataset.u, f = G.force;
    if (a === 'dep') A.deploy(sel, u);
    else if (a === 'depall') A.deployAll(sel);
    else if (a === 'p') { if (f[u] < G.S.res[u]) f[u]++; }
    else if (a === 'm') { if (f[u] > 0) f[u]--; }
    else if (a === 'all') f[u] = G.S.res[u];
    else if (a === 'sec') A.secure(sel);
    else if (a === 'auto') A.assault(sel, true);
    else if (a === 'lead') { const o = A.assault(sel, false); if (o) startMini(o); }
    else if (a === 'def') { const b = busy(sel); if (b && b.side === 'E') startMini({ mode: 'def', reg: sel, A: G.S.r[sel].p, D: b.atk, b }); }
    save(); renderUI();
  });
  $('#blds').addEventListener('click', e => { const t = e.target.closest('[data-b]'); if (!t || t.disabled) return; A.build(t.dataset.b); save(); renderUI(); });
  $('#units').addEventListener('click', e => { const t = e.target.closest('[data-u]'); if (!t || t.disabled) return; A.buy(t.dataset.u, +t.dataset.n); save(); renderUI(); });
  let rs = 0;
  $('#reset').onclick = () => { const b = $('#reset'); if (rs) { reset(); rs = 0; b.textContent = 'New campaign'; $('#end').hidden = true; return; } rs = 1; b.textContent = 'Tap again to wipe progress'; setTimeout(() => { rs = 0; b.textContent = 'New campaign'; }, 3000); };
  $('#again').onclick = () => { reset(); $('#end').hidden = true; };
  // map controls
  const mid = () => { const r = $('#map').getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
  $('#zin').onclick = () => zoomAt(...mid(), 1.5);
  $('#zout').onclick = () => zoomAt(...mid(), 1 / 1.5);
  $('#zhq').onclick = () => centerOn('use', Math.max(cam.z, 1.2));
}

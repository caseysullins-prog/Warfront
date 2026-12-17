// Command layer (Total War / HOI4 inspired): alerts list, cinematic battle transitions,
// post-capture decision card, three-height swipeable sheet. Never blocks the game.
import { G, RG, nm, fm } from '../core/state.js';
import { A } from '../core/sim.js';
import { on, emit } from '../core/bus.js';
import { flyTo, cam, setInsets, inBand } from '../map/mapview.js';

const $ = s => document.querySelector(s);
const el = (tag, attrs, html) => { const e = document.createElement(tag); Object.assign(e, attrs); if (html) e.innerHTML = html; document.body.appendChild(e); return e; };
// ---- alerts (HOI4 outliner) ----
const box = el('div', { id: 'alerts', role: 'list', ariaLabel: 'Alerts' });
function alerts() {
  const L = [];
  for (const b of G.B) {
    const mine = G.S.r[b.to] && G.S.r[b.to].o === 'A';
    if (b.side === 'E' && mine) L.push(['E', b.to, 'Under attack', nm(b.to) + ' · ' + Math.ceil(b.t) + 's']);
    else if (b.side === 'A') L.push(['A', b.to, 'Assault', nm(b.to) + ' · ' + Math.round((b.prog ?? 0.5) * 100) + '%']);
  }
  for (const m of G.moves) if (m.side === 'E' && m.kind !== 'bomber' && G.S.r[m.to] && G.S.r[m.to].o === 'A' && !L.some(x => x[1] === m.to)) L.push(['E', m.to, 'Enemy column', nm(m.to) + ' · ' + Math.round(G.moves.reduce((s, x) => s + (x.side === 'E' && x.to === m.to ? x.pw || 0 : 0), 0)) + ' vs ' + Math.round(G.S.r[m.to].p) + ' · ' + Math.ceil(m.t) + 's']);
  L.sort((a, b) => (a[0] === 'E' ? 0 : 1) - (b[0] === 'E' ? 0 : 1));
  const h = L.slice(0, 4).map(([s, k, t, d]) => `<button class="${s}" data-k="${k}" role="listitem"><i></i><span>${t}<small>${d}</small></span></button>`).join('') + (L.length > 4 ? `<button class="A" disabled><span>+${L.length - 4} more</span></button>` : '');
  if (box._h !== h) { box.innerHTML = h; box._h = h; }
  box.hidden = !L.length || !!G.paused;
}
box.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; flyTo(k, Math.max(cam.z, 1.3), 600); G.sel = k; emit('select', k); });
setInterval(alerts, 400);

// ---- cinematic transition into and out of personal battles ----
const cine = el('div', { id: 'cine', ariaHidden: true });
let back = null;
export function cinematic(k, mode, go) {
  back = { k, z: cam.z };
  cine.innerHTML = `<div><small>${mode === 'atk' ? 'YOU ARE LEADING' : 'HOLD THE LINE'}</small><b>${mode === 'atk' ? 'ASSAULT ON' : 'DEFENDING'}<br>${nm(k).toUpperCase()}</b></div>`;
  flyTo(k, Math.max(cam.z * 2.5, 2.4), 750, () => { cine.classList.add('on'); setTimeout(() => { go(); setTimeout(() => cine.classList.remove('on'), 250); }, 1000); });
}
on('mini:close', () => { if (!back) return; const { k, z } = back; back = null; flyTo(k, Math.min(z, cam.z / 2), 900); });

// ---- post-capture decision (modern take on occupy / sack) ----
let cc = null;
on('capture:choice', k => {
  if (cc) cc.pick('stab');
  const amt = A.reqAmt(k), card = el('div', { id: 'capcard', role: 'dialog', ariaLabel: nm(k) + ' captured' },
    `<span class="kick">Region captured</span><h3>${nm(k)}</h3><p>Install a provisional government for steady income, or requisition its oil and industry for cash now (garrison weakened, half income for 4 min).</p>
    <div class="row"><button class="btn gold" data-c="stab">Stabilize<small>Full income · +10 XP</small></button><button class="btn hot" data-c="req">Requisition<small>+$${fm(amt)} now</small></button></div><div class="bar"><i style="width:100%"></i></div>`);
  const pick = c => { if (!cc || cc.card !== card) return; A.postCapture(k, c); card.remove(); cc = null; emit('change'); };
  cc = { card, pick };
  card.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) pick(b.dataset.c); });
  const bar = card.querySelector('.bar i'); requestAnimationFrame(() => { bar.style.transitionDuration = '8s'; bar.style.width = '0%'; });
  setTimeout(() => pick('stab'), 8000);
});

// ---- sheet: peek / half / full, swipe on the handle or tabs, tap open sea to close ----
// Map first: the map camera works in the band between the ticker and the sheet, so regions you pick stay in view.
const sheet = $('#sheet'), grab = $('#grab');
const state = () => sheet.classList.contains('full') ? 2 : sheet.classList.contains('open') ? 1 : 0;
const band = () => {
  const t = $('.ticker').getBoundingClientRect().bottom, peek = $('.tabs').getBoundingClientRect().bottom - sheet.getBoundingClientRect().top;
  const b = innerWidth >= 900 ? 0 : state() ? sheet.offsetHeight : peek;
  if (state() < 2 || !b) { setInsets(t, b, b && peek); document.documentElement.style.setProperty('--sh', b + 'px'); } // --sh: tips sit above the sheet
};
const setS = n => { sheet.classList.toggle('open', n > 0); sheet.classList.toggle('full', n === 2); band(); };
new MutationObserver(band).observe(sheet, { attributes: true, attributeFilter: ['class'] }); // tabs open it too
addEventListener('resize', band); band();
let y0 = null, swiped = false;
for (const t of [grab, $('.tabs')]) {
  if (!t) continue;
  t.addEventListener('pointerdown', e => { y0 = e.clientY; swiped = false; });
  t.addEventListener('pointerup', e => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; if (Math.abs(dy) < 35) return; swiped = true; setS(Math.max(0, Math.min(2, state() + (dy < 0 ? 1 : -1)))); });
}
grab.onclick = () => { if (swiped) { swiped = false; return; } setS((state() + 1) % 3); };
sheet.addEventListener('click', e => { if (swiped && e.target.closest('.tabs')) { swiped = false; e.stopPropagation(); } }, true);
on('map:blank', () => { G.sel = null; setS(0); emit('change'); });
on('select', k => {
  setS(1); // short half sheet, so the map stays the main view (also syncs the map band before the check below)
  if (k && RG[k] && !inBand(k)) flyTo(k, cam.z, 450); // glide it into the band above the sheet, never re-pan a region you can see
});

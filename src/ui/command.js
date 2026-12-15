// Command layer (Total War / HOI4 inspired): alerts list, cinematic battle transitions,
// post-capture decision card, three-height swipeable sheet. Never blocks the game.
import { G, RG, nm, fm } from '../core/state.js';
import { A } from '../core/sim.js';
import { on, emit } from '../core/bus.js';
import { flyTo, cam } from '../map/mapview.js';

const $ = s => document.querySelector(s);
const el = (tag, attrs, html) => { const e = document.createElement(tag); Object.assign(e, attrs); if (html) e.innerHTML = html; document.body.appendChild(e); return e; };
el('style', {}, `
#alerts{position:fixed;right:8px;top:calc(var(--hud) + var(--tk) + 8px + env(safe-area-inset-top));z-index:4;display:flex;flex-direction:column;gap:6px;width:min(46vw,200px)}
#alerts button{display:flex;align-items:center;gap:8px;min-height:44px;padding:6px 10px;border-radius:10px;border:1px solid var(--ln);background:rgba(16,20,14,.88);color:var(--ink);font:600 13px Inter,sans-serif;text-align:left;cursor:pointer}
#alerts button i{flex:none;width:10px;height:10px;border-radius:50%}
#alerts .E i{background:var(--e);box-shadow:0 0 8px var(--e);animation:pl 1s infinite}#alerts .A i{background:var(--a)}
#alerts small{display:block;color:var(--mu);font-weight:500;font-size:11.5px}
@keyframes pl{50%{opacity:.3}}
#cine{position:fixed;inset:0;z-index:15;display:grid;place-items:center;pointer-events:none;opacity:0;transition:opacity .35s;background:radial-gradient(ellipse at center,rgba(0,0,0,.15),rgba(0,0,0,.85))}
#cine.on{opacity:1}
#cine b{font:700 clamp(28px,9vw,56px)/1.05 Oswald,Impact,sans-serif;color:#fff;letter-spacing:.04em;text-align:center;text-shadow:0 4px 24px #000;transform:scale(1.15);transition:transform .9s cubic-bezier(.2,.8,.2,1)}
#cine.on b{transform:none}#cine small{display:block;font:600 14px Inter,sans-serif;letter-spacing:.2em;color:var(--y);margin-bottom:6px}
#capcard{position:fixed;left:50%;bottom:calc(var(--peek) + 12px);transform:translateX(-50%);z-index:9;width:min(94vw,420px);background:var(--pn);border:1px solid var(--y);border-radius:14px;padding:14px;box-shadow:0 10px 30px rgba(0,0,0,.55)}
#capcard h3{margin:0 0 2px;font:600 20px Oswald,sans-serif}#capcard p{margin:0 0 10px;color:var(--mu);font-size:13.5px}
#capcard .row{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0}#capcard .bar{height:4px;margin-top:10px}#capcard .bar i{transition:width linear}
.bop{margin:12px 0 4px}.bop .bb{display:flex;height:12px;border-radius:6px;overflow:hidden;border:1px solid rgba(0,0,0,.5)}
.bop .bb i{background:linear-gradient(#5aa0ee,#2d6fbf)}.bop .bb u{flex:1;background:linear-gradient(#ee6a55,#a3342a)}
.bop .lb{display:flex;justify-content:space-between;font:600 13px Inter,sans-serif;margin-top:4px}.bop .lb b{font:700 15px Oswald,sans-serif}
.sheet.full{height:calc(100dvh - var(--hud) - var(--tk) - 10px)}
@media (min-width:900px){#alerts{right:calc(var(--side) + 8px)}#capcard{left:calc(50% - var(--side) / 2);bottom:24px}}
`);

// ---- alerts (HOI4 outliner) ----
const box = el('div', { id: 'alerts', role: 'list', ariaLabel: 'Alerts' });
function alerts() {
  const L = [];
  for (const b of G.B) {
    const mine = G.S.r[b.to] && G.S.r[b.to].o === 'A';
    if (b.side === 'E' && mine) L.push(['E', b.to, 'Under attack', nm(b.to) + ' · ' + Math.ceil(b.t) + 's']);
    else if (b.side === 'A') L.push(['A', b.to, 'Assault', nm(b.to) + ' · ' + Math.round((b.prog ?? 0.5) * 100) + '%']);
  }
  for (const m of G.moves) if (m.side === 'E' && m.kind !== 'bomber' && G.S.r[m.to] && G.S.r[m.to].o === 'A' && !L.some(x => x[1] === m.to)) L.push(['E', m.to, 'Enemy column', nm(m.to) + ' · ' + Math.ceil(m.t) + 's']);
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
    `<h3>${nm(k)} captured</h3><p>Install a provisional government for steady income, or requisition its oil and industry for cash now (garrison weakened, half income for 4 min).</p>
    <div class="row"><button class="btn" data-c="stab">Stabilize<small>Full income · +10 XP</small></button><button class="btn hot" data-c="req">Requisition<small>+$${fm(amt)} now</small></button></div><div class="bar"><i style="width:100%"></i></div>`);
  const pick = c => { if (!cc || cc.card !== card) return; A.postCapture(k, c); card.remove(); cc = null; emit('change'); };
  cc = { card, pick };
  card.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) pick(b.dataset.c); });
  const bar = card.querySelector('.bar i'); requestAnimationFrame(() => { bar.style.transitionDuration = '8s'; bar.style.width = '0%'; });
  setTimeout(() => pick('stab'), 8000);
});

// ---- sheet: peek / half / full, swipe on the handle or tabs, tap open sea to close ----
const sheet = $('#sheet'), grab = $('#grab');
const state = () => sheet.classList.contains('full') ? 2 : sheet.classList.contains('open') ? 1 : 0;
const setS = n => { sheet.classList.toggle('open', n > 0); sheet.classList.toggle('full', n === 2); };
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
  if (state() === 0) setS(1);
  // phones: glide the region into the map area left visible above the sheet
  if (innerWidth < 900 && k && RG[k]) setTimeout(() => { const top = sheet.getBoundingClientRect().top, [, x, y] = RG[k], sy = (y - cam.y) * cam.z; if (sy > top - 40 || sy < 90) flyTo([x, y + (innerHeight - top) / 2 / cam.z], cam.z, 450); }, 30);
});

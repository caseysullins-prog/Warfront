// Main menu: illustrated hero (art/title), three campaign cards, objective, actions, unit showcase.
// USA / Allies are always blue and the Iron Pact always red here, whichever side you play.
import { art } from './unitart.js';
import { G, U, UK, MODES, MODE, RXP, setMode } from '../core/state.js';
import { reset, log } from '../core/sim.js';
import { emit, on } from '../core/bus.js';
import { openMenu } from './menu.js';

const BLUE = '#4a90e2', RED = '#e0513b';
const SIDE = { liberty: { c: BLUE, tag: 'United States', foe: 'Iron Pact', fc: RED }, pact: { c: RED, tag: 'Iron Pact', foe: 'Atlantic Coalition', fc: BLUE }, world: { c: '#4caf6a', tag: 'Your nation', foe: '6 rival factions', fc: RED } };
const CARD = { liberty: 'liberty', pact: 'iron-tide', world: 'world' };
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  ok: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#2a1f02" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  aim: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#f0c419" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="#f0c419"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
  go: '<svg viewBox="0 0 30 24" width="34" height="26" aria-hidden="true"><path d="M3 3l9 9-9 9h7l9-9-9-9zM14 3l9 9-9 9h4l9-9-9-9z" fill="#2a1f02"/></svg>',
  flag: svg('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/><path d="M9.5 7.5l1 2 2-.2-1.5 1.4.5 2-2-1-2 1 .5-2L6.5 9.3l2 .2z" stroke-width="1.1"/>'),
  load: svg('<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M3 10h18"/>'),
  book: svg('<path d="M12 6c-2-1.5-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5c-3-.5-6 0-8 1.5zM12 6v14.5"/>'),
};
const $ = s => document.querySelector(s);
const title = $('#title');

const st = document.createElement('style');
st.textContent = `
#title{background:#0c100a}
.mm{max-width:560px;margin:0 auto;padding:0 16px calc(28px + env(safe-area-inset-bottom));position:relative;font-family:Inter,system-ui,sans-serif}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.mm-hero{position:relative;margin:0 -16px;padding-top:env(safe-area-inset-top);height:min(124.9vw,600px,57svh);overflow:hidden;background:#0c100a}
.mm-hero img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 0}
.mm-hero::after{content:"";position:absolute;left:0;right:0;bottom:0;height:27%;background:linear-gradient(transparent,#0c100a);pointer-events:none}
.mm h2{position:relative;font:700 13px Oswald,sans-serif;letter-spacing:.24em;color:#e8dcb0;margin:22px 0 10px;text-transform:uppercase;display:flex;align-items:center;justify-content:center;gap:10px;text-align:center}
.mm h2::before,.mm h2::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,#a67c0a 70%,#f0c419);-webkit-mask:none}
.mm h2::after{transform:scaleX(-1)}
.mm h2 i{width:6px;height:6px;background:#f0c419;transform:rotate(45deg);flex:none}
.mm .mm-sel{margin-top:-46px;z-index:1}
.mm-camps{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;position:relative;z-index:1}
.mm-c{position:relative;display:block;width:100%;aspect-ratio:111/136;padding:0;border:0;border-radius:8px;overflow:hidden;cursor:pointer;color:#fff;background:#141a11 center/cover no-repeat;font:inherit;container-type:inline-size;transition:transform .1s;clip-path:polygon(9% 0,100% 0,100% 91%,91% 100%,0 100%,0 9%)}
.mm-c:active{transform:scale(.97)}
.mm-c::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35),transparent 30%,transparent 46%,color-mix(in srgb,var(--fc) 55%,#000) 100%)}
.mm-c::after{content:"";position:absolute;inset:0;border:1.5px solid var(--fc);border-radius:8px;pointer-events:none}
.mm-c[aria-pressed=true]::after{border:3px solid #f0c419;box-shadow:inset 0 0 14px rgba(240,196,25,.45)}
.mm-c .sd{position:absolute;left:0;top:0;padding:4px 8px 4px 11px;font:700 max(10px,8.5cqi) Oswald,sans-serif;letter-spacing:.06em;text-transform:uppercase;background:var(--fc);clip-path:polygon(0 0,100% 0,88% 100%,0 100%)}
.mm-c .ok{position:absolute;right:6px;top:6px;width:24px;height:24px;border-radius:50%;background:#f0c419;display:grid;place-items:center;box-shadow:0 2px 6px rgba(0,0,0,.6)}
.mm-c .nm{position:absolute;left:0;right:0;bottom:7%;text-align:center;text-shadow:0 2px 4px #000;line-height:1}
.mm-c .nm small{display:block;font:600 max(9px,9cqi) Oswald,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#e8e2c8}
.mm-c .nm b{display:block;margin-top:3px;font:700 max(15px,17cqi) Oswald,Impact,sans-serif;letter-spacing:.02em;text-transform:uppercase}
.mm-obj{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 10px;margin:14px 2px 0;font-size:14px;color:#eceee4}
.mm-obj b{display:inline-flex;align-items:center;gap:8px;font-weight:600}
.mm-obj span{font-size:12px;color:#a3ab98}.mm-obj span.on{color:#7ddc8a}
.mm-desc{margin:6px 2px 0;font-size:13px;line-height:1.4;color:#a3ab98}
.mm-act{display:grid;gap:10px;margin-top:16px}
.mm-act #tgo{display:flex;align-items:center;justify-content:center;gap:14px;width:100%;min-height:64px;padding:0 16px;font:700 25px Oswald,Impact,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#2a1f02;background:linear-gradient(#ffe27a,#f0c419 48%,#d9a90c 52%,#c48f06);border:1px solid #ffe9a0;border-radius:6px;clip-path:polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px);box-shadow:inset 0 -4px 0 rgba(120,80,0,.45),inset 0 2px 0 rgba(255,255,255,.55);text-shadow:0 1px 0 rgba(255,240,180,.6);cursor:pointer}
.mm-act #tgo:active{transform:translateY(2px)}
.mm-act .two{display:grid;grid-template-columns:1fr 1fr 1fr;gap:9px}
.mm-act .two .btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:60px;padding:8px 4px;font:600 13px Oswald,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#eceee4;background:linear-gradient(#232b1d,#151a11);border:1px solid #4a5640;border-radius:6px}
.mm-act .two .btn svg{width:22px;height:22px;fill:none;stroke:#e8dcb0;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
.mm-act .two .btn.warn{border-color:#e0513b;color:#ffb3a6}
.mm-how{margin-top:10px;padding:12px 14px;border:1px solid #3a4632;border-left:3px solid #f0c419;border-radius:8px;background:#141a11}
.mm-how ol{margin:0;padding-left:20px;display:grid;gap:6px;font-size:14px;color:#c9cfb8}.mm-how b{color:#eceee4}
.mm-units{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -16px;padding:2px 16px 12px;scrollbar-width:none}
.mm-units::-webkit-scrollbar{display:none}
.mm-u{position:relative;flex:0 0 84%;max-width:330px;scroll-snap-align:center;border:1px solid #3a4632;border-radius:12px;background:linear-gradient(#1b2217,#10140d);overflow:hidden;box-shadow:0 10px 24px rgba(0,0,0,.45)}
.mm-u .pic{position:relative;padding:0;border-bottom:2px solid var(--fc)}
.mm-u .pic::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 26px rgba(0,0,0,.55);pointer-events:none}
.mm-u svg,.mm-u img{display:block;width:100%;height:auto}
.mm-u .tag{position:absolute;left:10px;top:10px;z-index:1;font:600 10px Oswald,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#fff;background:rgba(10,13,8,.72);border-left:3px solid var(--fc);padding:4px 8px;border-radius:2px}
.mm-u .inf{padding:10px 14px 14px}
.mm-u b{display:block;font:600 21px/1.2 Oswald,sans-serif;letter-spacing:.02em;color:#eceee4}
.mm-u .row{display:grid;grid-template-columns:64px 1fr 44px;align-items:center;gap:8px;margin-top:8px;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#a3ab98}
.mm-u .row em{font:600 15px Oswald,sans-serif;font-style:normal;color:#f0c419;text-align:right;letter-spacing:0}
.mm-u .pw{height:8px;border-radius:2px;background:#0a0d08;border:1px solid #2d3627;overflow:hidden}
.mm-u .pw i{display:block;height:100%;background:linear-gradient(90deg,color-mix(in srgb,var(--bc,var(--fc)) 60%,#000),var(--bc,var(--fc)));-webkit-mask-image:repeating-linear-gradient(90deg,#000 0 7px,transparent 7px 9px);mask-image:repeating-linear-gradient(90deg,#000 0 7px,transparent 7px 9px)}
.mm-ft{margin:18px 0 0;text-align:center;font-size:12px;color:#7d8672}
`;
document.head.appendChild(st);

// ---------- save info per mode (read straight from localStorage) ----------
function info(m) {
  try {
    const s = JSON.parse(localStorage.getItem(m.key) || 'null'); if (!s || !(s.t > 1)) return null;
    let r = 0; while (r < 9 && s.xp >= RXP[r + 1]) r++;
    return { rank: m.ab[r], t: s.t, own: Object.values(s.r || {}).filter(x => x.o === 'A').length, won: s.won };
  } catch (e) { return null; }
}
const mins = t => t < 3600 ? Math.floor(t / 60) + ' min' : (t / 3600).toFixed(1) + ' h';

// ---------- render ----------
let sel = MODE.id, confirmNew = 0, how = false, ct = 0;
function render() {
  const fc = SIDE[sel].c, m = MODES[sel], i = info(m);
  const camps = Object.values(MODES).map(md => {
    const sd = SIDE[md.id] || SIDE.liberty, [w1, ...w2] = md.n.split(' ');
    return `<button class="mm-c" data-m="${md.id}" aria-pressed="${md.id === sel}" style="--fc:${sd.c};background-image:url(art/title/${CARD[md.id] || 'world'}.webp)"><span class="sd">${md.side}</span>${md.id === sel ? `<span class="ok" aria-hidden="true">${ICON.ok}</span>` : ''}<span class="nm"><small>${w1}</small><b>${w2.join(' ')}</b></span></button>`;
  }).join('');
  const pmax = Math.max(...UK.map(k => U[k].p)), cmax = Math.max(...UK.map(k => U[k].c));
  const units = UK.map(u => `<div class="mm-u"><span class="tag">${m.kind[u]}</span><div class="pic">${art(u, sel)}</div><div class="inf"><b>${U[u].n}</b>
<div class="row"><span>Strength</span><div class="pw"><i style="width:${Math.round(100 * Math.sqrt(U[u].p / pmax))}%"></i></div><em>${U[u].p}</em></div>
<div class="row"><span>Cost</span><div class="pw"><i style="--bc:#f0c419;width:${Math.round(100 * Math.sqrt(U[u].c / cmax))}%"></i></div><em>$${U[u].c}</em></div></div></div>`).join('');
  const goal = m.all ? 'Hold every region to win.' : m.id === 'pact' ? 'Capture the US East Coast to win.' : 'Capture Moscow to win.';
  title.innerHTML = `<div class="mm" style="--fc:${fc}"><div class="mm-hero"><img src="art/title/hero.webp" alt=""></div><div class="mm-logo vh"><p>${m.side === 'USA' ? 'US COMMAND' : m.side === 'Iron Pact' ? 'IRON PACT COMMAND' : 'WORLD COMMAND'}</p><h1>Warfront</h1></div>
<h2 class="mm-sel"><i></i>Select campaign<i></i></h2><div class="mm-camps">${camps}</div>
<div class="mm-obj"><b>${ICON.aim}${goal}</b><span class="${i ? 'on' : ''}">${i ? (i.won ? 'Victory' : 'In progress') + ` · ${i.rank} · ${i.own} regions · ${mins(i.t)}` : 'No save yet'}</span></div>
<p class="mm-desc">${m.blurb.split('. ')[0].replace(/\.?$/, '.')}</p>
<div class="mm-act"><button id="tgo">${i ? 'Continue' : 'Start campaign'} ${ICON.go}</button>
<div class="two"><button class="btn${confirmNew ? ' warn' : ''}" data-a="new">${ICON.flag}${confirmNew ? 'Tap to confirm' : 'New campaign'}</button><button class="btn" data-a="load">${ICON.load}Load game</button><button class="btn" data-a="how" aria-expanded="${how}">${ICON.book}How to play</button></div>
${how ? `<div class="mm-how"><ol><li><b>Tap a region</b> to reinforce it, secure neutral countries, or attack across the front line.</li><li><b>Recruit and build</b> in the Army and Base tabs. Every region you hold pays income and earns promotions.</li><li><b>Lead battles yourself</b> and ${m.all ? 'outgrow six rival factions: hold every region on the map to win' : 'push for the enemy capital: ' + (m.id === 'pact' ? 'capture the US East Coast' : 'capture Moscow') + ' to win'}.</li></ol></div>` : ''}</div>
<h2><i></i>Unit showcase<i></i></h2><div class="mm-units">${units}</div>
<p class="mm-ft">Prototype. All factions and units are fictionalized. USA is always blue, the Iron Pact always red.</p></div>`;
}

const go = () => { title.hidden = true; G.paused = false; };
on('title', () => { sel = MODE.id; confirmNew = 0; title.hidden = false; G.paused = true; render(); }); // pause menu -> Main menu
title.addEventListener('click', e => {
  const c = e.target.closest('[data-m]'), b = e.target.closest('[data-a],#tgo');
  if (c) { if (c.dataset.m !== sel) { sel = c.dataset.m; if (!setMode(sel)) log(MODE.intro, 1); emit('change'); confirmNew = 0; render(); } return; }
  if (!b) return;
  if (b.id === 'tgo') { if (MODE.id !== sel) { setMode(sel); emit('change'); } go(); return; }
  const a = b.dataset.a;
  if (a === 'how') { how = !how; render(); }
  else if (a === 'load') { go(); openMenu('Pick a save to load.'); }
  else if (a === 'new') {
    if (confirmNew) { confirmNew = 0; reset(); go(); return; }
    confirmNew = 1; render(); clearTimeout(ct); ct = setTimeout(() => { if (confirmNew) { confirmNew = 0; if (!title.hidden) render(); } }, 3000);
  }
});

render();

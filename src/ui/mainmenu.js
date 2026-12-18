// Main menu (Frontline): one cover per campaign behind a fixed wordmark, campaign tabs, objective, actions, unit showcase.
// USA / Allies are always blue and the Iron Pact always red here, whichever side you play.
import { art } from './unitart.js';
import { G, U, UK, MODES, MODE, RXP, setMode } from '../core/state.js';
import { reset, log } from '../core/sim.js';
import { emit, on } from '../core/bus.js';
import { openMenu } from './menu.js';

const BLUE = '#4a90e2', RED = '#e0513b';
const SIDE = { liberty: { c: BLUE, tag: 'United States', foe: 'Iron Pact', fc: RED }, pact: { c: RED, tag: 'Iron Pact', foe: 'Atlantic Coalition', fc: BLUE }, world: { c: '#5aa99a', tag: 'Your nation', foe: '6 rival factions', fc: RED } };
const CARD = { liberty: 'liberty', pact: 'iron-tide', world: 'world' }, FL = 'art/title/frontline/';
const img = (n, c = '') => `<img src="${FL}${n}.svg" alt="" aria-hidden="true"${c ? ` class="${c}"` : ''}>`;
const $ = s => document.querySelector(s);
const title = $('#title');

const st = document.createElement('style');
st.textContent = `
#title{background:#151914}
.mm{max-width:560px;margin:0 auto;padding:0 18px calc(24px + env(safe-area-inset-bottom));position:relative;font-family:Inter,system-ui,sans-serif;color:#f8f2df}
.mm::before{content:"";position:absolute;inset:0;background:url(art/title/frontline/contours.svg) center top/560px auto repeat-y;opacity:.5;pointer-events:none}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.mm-top{position:relative;margin:0 -18px;height:max(330px,min(59svh,135vw));padding-top:env(safe-area-inset-top)}
.mm-cov{position:absolute;left:0;right:0;top:0;height:calc(100% + 120px);overflow:hidden;background:#0b0f0e}
.mm-cov img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 0}
.mm-cov img.in{animation:mmwipe .33s ease-out both}
@keyframes mmwipe{from{clip-path:polygon(0 0,0 0,0 0,0 0)}to{clip-path:polygon(0 0,200% 0,0 200%,0 0)}}
@media (prefers-reduced-motion:reduce){.mm-cov img.in{animation:none}}
.mm-cov::after{content:"";position:absolute;left:0;right:0;bottom:0;height:52%;background:linear-gradient(rgba(21,25,20,0),rgba(21,25,20,.8) 55%,#151914);pointer-events:none}
.mm-word{position:absolute;left:20px;top:calc(env(safe-area-inset-top) + min(56px,5.5svh));width:min(350px,calc(100% - 40px));height:auto;filter:drop-shadow(0 3px 6px rgba(0,0,0,.55))}
.mm-camps{position:relative;z-index:1;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:-13px}
.mm-c{position:relative;display:block;width:100%;aspect-ratio:116/75;padding:0;border:0;background:none;cursor:pointer;font:inherit;color:#f8f2df;transition:transform .1s;container-type:inline-size}
.mm-c:active{transform:translateY(2px) scale(.98)}
.mm-c>img{position:absolute;inset:0;width:100%;height:100%}
.mm-c .nm{position:absolute;left:31%;right:2%;top:24%;bottom:6%;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;line-height:1;text-transform:uppercase}
.mm-c .nm small{font:600 max(8px,9cqi) Oswald,sans-serif;letter-spacing:.12em;opacity:.85}
.mm-c .nm b{margin-top:2px;font:700 max(12px,14cqi) Oswald,Impact,sans-serif;letter-spacing:.02em;white-space:nowrap}
.mm-c[aria-pressed=true]{color:#151914}
.mm-obj,.mm-desc,.mm-units,.mm-ft,.mm h2:not(.vh){position:relative}
.mm-obj{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 10px;margin:12px 0 0}
.mm-obj b{display:inline-flex;align-items:center;gap:8px;font:600 16px Oswald,sans-serif;letter-spacing:.02em;color:#f8f2df}
.mm-obj b img{width:18px;height:18px}
.mm-obj span{font-size:12px;color:#d6d2c0}.mm-obj span.on{color:#ffa14e}.mm-obj span.won{color:#7ddc8a}
.mm-desc{margin:4px 0 0;font-size:13px;line-height:1.4;color:#d6d2c0}
.mm-act{position:relative;display:grid;gap:8px;margin-top:14px}
.mm-act #tgo{position:relative;display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:354/64;min-height:56px;padding:0 0 4px;border:0;background:url(art/title/frontline/start.svg) center/100% 100% no-repeat;font:700 25px Oswald,Impact,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#151914;cursor:pointer}
.mm-act #tgo:active{transform:translateY(2px)}
.mm-act .two{display:grid;grid-template-columns:1fr 1fr 1fr}
.mm-act .two .btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:60px;padding:6px 2px;font:600 13px Oswald,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#f8f2df;background:none;border:0;border-radius:0}
.mm-act .two .btn+.btn{border-left:1px solid rgba(214,210,192,.18)}
.mm-act .two .btn img{width:24px;height:24px}
.mm-act .two .btn.warn{color:#ff8a72}
.mm h2{position:relative;font:600 13px Oswald,sans-serif;letter-spacing:.2em;color:#d6d2c0;margin:14px 0 12px;text-transform:uppercase;display:flex;align-items:center;justify-content:center;gap:10px;text-align:center}
.mm h2::before,.mm h2::after{content:"";flex:1;height:1px;background:rgba(214,210,192,.22)}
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
let sel = MODE.id, confirmNew = 0, how = false, ct = 0, shown = null;
function render() {
  const fc = SIDE[sel].c, m = MODES[sel], i = info(m);
  const camps = Object.values(MODES).map(md => {
    const [w1, ...w2] = md.n.split(' '), on = md.id === sel, k = CARD[md.id] || 'world';
    return `<button class="mm-c" data-m="${md.id}" aria-pressed="${on}" aria-label="${md.n}: ${md.side}">${img(k + (on ? '-selected' : '-idle'))}<span class="nm" aria-hidden="true"><small>${w1}</small><b>${w2.join(' ')}</b></span></button>`;
  }).join('');
  const pmax = Math.max(...UK.map(k => U[k].p)), cmax = Math.max(...UK.map(k => U[k].c));
  const units = UK.map(u => `<div class="mm-u"><span class="tag">${m.kind[u]}</span><div class="pic">${art(u, sel)}</div><div class="inf"><b>${U[u].n}</b>
<div class="row"><span>Strength</span><div class="pw"><i style="width:${Math.round(100 * Math.sqrt(U[u].p / pmax))}%"></i></div><em>${U[u].p}</em></div>
<div class="row"><span>Cost</span><div class="pw"><i style="--bc:#f0c419;width:${Math.round(100 * Math.sqrt(U[u].c / cmax))}%"></i></div><em>$${U[u].c}</em></div></div></div>`).join('');
  const goal = m.all ? 'Hold every region' : m.id === 'pact' ? 'Capture the US East Coast' : 'Capture Moscow';
  const cov = CARD[sel] || 'world', wipe = shown && shown !== cov, prev = shown; shown = cov; // the new cover wipes in over the old one
  title.innerHTML = `<div class="mm" style="--fc:${fc}"><div class="mm-top"><div class="mm-cov">${wipe ? `<img src="${FL}${prev}.webp" alt="">` : ''}<img${wipe ? ' class="in"' : ''} src="${FL}${cov}.webp" alt="" onerror="this.onerror=null;this.src='art/title/hero.webp'"></div>
<img class="mm-word" src="${FL}warfront.svg" alt=""><div class="mm-logo vh"><p>${m.side === 'USA' ? 'US COMMAND' : m.side === 'Iron Pact' ? 'IRON PACT COMMAND' : 'WORLD COMMAND'}</p><h1>Warfront</h1></div></div>
<h2 class="vh">Select campaign</h2><div class="mm-camps">${camps}</div>
<div class="mm-obj"><b>${img('target')}${goal}</b><span class="${i ? (i.won ? 'won' : 'on') : ''}">${i ? (i.won ? 'Victory' : 'In progress') : 'No save yet'}</span></div>
<p class="mm-desc">${i ? `${i.rank} / ${i.own} regions / ${mins(i.t)}` : m.blurb.split('. ')[0].replace(/\.?$/, '.')}</p>
<div class="mm-act"><button id="tgo">${i ? 'Continue' : 'Start campaign'}</button>
<div class="two"><button class="btn${confirmNew ? ' warn' : ''}" data-a="new">${img('new')}${confirmNew ? 'Tap to confirm' : 'New campaign'}</button><button class="btn" data-a="load">${img('load')}Load game</button><button class="btn" data-a="how" aria-expanded="${how}">${img('how')}How to play</button></div>
${how ? `<div class="mm-how"><ol><li><b>Tap a region</b> to reinforce it, secure neutral countries, or attack across the front line.</li><li><b>Recruit and build</b> in the Army and Base tabs. Every region you hold pays income and earns promotions.</li><li><b>Lead battles yourself</b> and ${m.all ? 'outgrow six rival factions: hold every region on the map to win' : 'push for the enemy capital: ' + (m.id === 'pact' ? 'capture the US East Coast' : 'capture Moscow') + ' to win'}.</li></ol></div>` : ''}</div>
<h2>Unit showcase</h2><div class="mm-units">${units}</div>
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

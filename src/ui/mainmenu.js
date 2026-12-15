// Main menu: hero with radar backdrop, campaign cards (one per mode), actions, unit showcase.
// USA / Allies are always blue and the Iron Pact always red here, whichever side you play.
import { art } from './unitart.js';
import { G, U, UK, MODES, MODE, RXP, setMode } from '../core/state.js';
import { reset } from '../core/sim.js';
import { emit } from '../core/bus.js';
import { openMenu } from './menu.js';

const BLUE = '#4a90e2', RED = '#e0513b';
const SIDE = { liberty: { c: BLUE, tag: 'United States', foe: 'Iron Pact', fc: RED }, pact: { c: RED, tag: 'Iron Pact', foe: 'Atlantic Coalition', fc: BLUE } };
const $ = s => document.querySelector(s);
const title = $('#title');

const st = document.createElement('style');
st.textContent = `
#title{background:radial-gradient(120% 50% at 50% 0%,#222c1a 0%,#0a0d08 72%)}
.mm{max-width:560px;margin:0 auto;padding:0 16px calc(28px + env(safe-area-inset-bottom));position:relative;font-family:Inter,system-ui,sans-serif}
.mm-hero{position:relative;height:264px;margin:0 -16px;overflow:hidden;display:grid;place-items:center;text-align:center;border-bottom:2px solid #f0c419}
.mm-hero canvas{position:absolute;inset:0;width:100%;height:100%}
.mm-hero::before{content:"";position:absolute;left:0;right:0;bottom:0;height:8px;z-index:2;background:repeating-linear-gradient(-45deg,#f0c419 0 10px,#15190f 10px 20px);opacity:.9}
.mm-hero::after{content:"";position:absolute;inset:0;background:radial-gradient(70% 60% at 50% 48%,rgba(10,13,8,.72),transparent 75%),linear-gradient(transparent 50%,#0c100a);pointer-events:none}
.mm-logo{position:relative;z-index:1;padding-top:env(safe-area-inset-top)}
.mm-logo p{margin:0;display:inline-block;font:600 12px Oswald,sans-serif;letter-spacing:.4em;color:#eceee4;padding:4px 6px 4px 14px;border:1px solid var(--fc);border-radius:3px;background:color-mix(in srgb,var(--fc) 22%,rgba(10,13,8,.6))}
.mm-logo h1{margin:8px 0 0;font:700 clamp(60px,19.5vw,96px)/.92 Oswald,Impact,sans-serif;letter-spacing:.04em;background:linear-gradient(#ffe680 10%,#f0c419 48%,#a67c0a 52%,#e0b113 90%);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;filter:drop-shadow(0 3px 0 #3d3205) drop-shadow(0 12px 22px rgba(0,0,0,.8))}
.mm-logo small{display:block;margin-top:8px;font:500 11px Oswald,sans-serif;letter-spacing:.34em;color:#a3ab98;text-transform:uppercase}
.mm-logo .bar{display:flex;justify-content:center;align-items:center;gap:6px;margin-top:10px}.mm-logo .bar i{width:40px;height:3px;border-radius:2px}
.mm h2{font:600 13px Oswald,sans-serif;letter-spacing:.26em;color:#c9cfb8;margin:24px 0 10px;text-transform:uppercase;display:flex;align-items:center;gap:10px}
.mm h2::before{content:"";width:10px;height:10px;background:#f0c419;clip-path:polygon(0 0,100% 50%,0 100%)}
.mm h2::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,#3a4632,transparent)}
.mm-camps{display:grid;gap:10px}
.mm-c{position:relative;display:block;width:100%;text-align:left;padding:14px 14px 12px 20px;border-radius:10px;border:1px solid #2d3627;background:linear-gradient(135deg,#1c2318,#11160e);color:#eceee4;cursor:pointer;overflow:hidden;font:inherit;min-height:44px;transition:border-color .15s,transform .1s}
.mm-c:active{transform:scale(.985)}
.mm-c::before{content:"";position:absolute;left:0;top:0;bottom:0;width:6px;background:var(--fc)}
.mm-c .bgart{position:absolute;right:-8px;top:0;bottom:0;width:62%;opacity:.3;pointer-events:none;-webkit-mask-image:linear-gradient(90deg,transparent,#000 65%);mask-image:linear-gradient(90deg,transparent,#000 65%)}
.mm-c .bgart svg{width:100%;height:100%;display:block}
.mm-c[aria-pressed=true] .bgart{opacity:.6}
.mm-c>*:not(.bgart){position:relative}
.mm-c[aria-pressed=true]{border-color:var(--fc);box-shadow:0 0 0 1px var(--fc),0 10px 26px rgba(0,0,0,.5);background:linear-gradient(135deg,color-mix(in srgb,var(--fc) 24%,#1c2318),#11160e 72%)}
.mm-c .hd{display:flex;align-items:center;gap:8px}
.mm-c b{font:600 22px/1.15 Oswald,sans-serif;letter-spacing:.02em;flex:1;text-shadow:0 1px 3px #000}
.mm-c .sd{font:600 11px Oswald,sans-serif;letter-spacing:.14em;text-transform:uppercase;padding:4px 9px;border-radius:3px;background:var(--fc);color:#fff;flex:none;box-shadow:0 2px 6px rgba(0,0,0,.4)}
.mm-c p{margin:6px 0 9px;color:#c9cfb8;font-size:14px;line-height:1.4;text-shadow:0 1px 3px #000;max-width:34ch}
.mm-c .sv{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:12px;color:#c9cfb8;text-shadow:0 1px 2px #000}.mm-c .sv span{display:inline-flex;align-items:center;gap:5px}
.mm-c .sv i{width:8px;height:8px;border-radius:50%;background:#5e6a52}.mm-c .sv i.on{background:#7ddc8a;box-shadow:0 0 6px #7ddc8a}
.mm-c .vs{font-size:12px;color:#a3ab98}.mm-c .vs em{font-style:normal;font-weight:700;color:var(--ec)}
.mm-c.lock{cursor:default;opacity:.6;--fc:#5e6a52;border-style:dashed}.mm-c.lock svg{width:18px;height:18px;flex:none}
.mm-act{display:grid;gap:8px;margin-top:16px}
.mm-act .btn{width:100%;min-height:52px;font:600 19px Oswald,sans-serif;letter-spacing:.08em;text-transform:uppercase}
.mm-act #tgo{min-height:62px;font-size:24px;letter-spacing:.12em;color:#fff;background:linear-gradient(color-mix(in srgb,var(--fc) 82%,#fff),var(--fc) 45%,color-mix(in srgb,var(--fc) 72%,#000));border:1px solid color-mix(in srgb,var(--fc) 60%,#fff);border-radius:10px;box-shadow:0 5px 0 color-mix(in srgb,var(--fc) 45%,#000),0 12px 24px rgba(0,0,0,.5);text-shadow:0 2px 3px rgba(0,0,0,.45)}
.mm-act #tgo:active{transform:translateY(3px);box-shadow:0 2px 0 color-mix(in srgb,var(--fc) 45%,#000)}
.mm-act .two{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:4px}
.mm-act .two .btn{font-size:14px;min-height:48px;padding:6px 4px;background:linear-gradient(#222a1c,#161b12);border:1px solid #3a4632;border-radius:8px;letter-spacing:.05em;color:#eceee4}
.mm-act .two .btn.warn{border-color:#e0513b;color:#ffb3a6}
.mm-how{margin-top:10px;padding:12px 14px;border:1px solid #3a4632;border-left:3px solid #f0c419;border-radius:8px;background:#141a11}
.mm-how ol{margin:0;padding-left:20px;display:grid;gap:6px;font-size:14px;color:#c9cfb8}.mm-how b{color:#eceee4}
.mm-units{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -16px;padding:2px 16px 12px;scrollbar-width:none}
.mm-units::-webkit-scrollbar{display:none}
.mm-u{position:relative;flex:0 0 84%;max-width:330px;scroll-snap-align:center;border:1px solid #3a4632;border-radius:12px;background:linear-gradient(#1b2217,#10140d);overflow:hidden;box-shadow:0 10px 24px rgba(0,0,0,.45)}
.mm-u .pic{position:relative;padding:0;border-bottom:2px solid var(--fc)}
.mm-u .pic::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 26px rgba(0,0,0,.55);pointer-events:none}
.mm-u svg{display:block;width:100%;height:auto}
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
const lock = '<svg viewBox="0 0 24 24" fill="#a3ab98"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V11a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z"/></svg>';
function render() {
  const fc = SIDE[sel].c, m = MODES[sel], i = info(m);
  const camps = Object.values(MODES).map(md => {
    const s = info(md), sd = SIDE[md.id] || SIDE.liberty;
    return `<button class="mm-c" data-m="${md.id}" aria-pressed="${md.id === sel}" style="--fc:${sd.c};--ec:${sd.fc}"><span class="bgart" aria-hidden="true">${art('tank', SIDE[md.id] ? md.id : 'liberty')}</span><div class="hd"><b>${md.n}</b><span class="sd">${md.side}</span></div>
<p>${md.blurb}</p><div class="sv"><span class="vs">vs <em>${sd.foe}</em></span><span><i class="${s ? 'on' : ''}"></i>${s ? (s.won ? 'Victory' : 'In progress') + ` · ${s.rank} · ${s.own} regions · ${mins(s.t)}` : 'No save yet'}</span></div></button>`;
  }).join('') + `<div class="mm-c lock" aria-disabled="true"><div class="hd"><b>World Conquest</b>${lock}</div><p>Pick any nation and conquer the globe. Coming soon.</p></div>`;
  const pmax = Math.max(...UK.map(k => U[k].p)), cmax = Math.max(...UK.map(k => U[k].c));
  const units = UK.map(u => `<div class="mm-u"><span class="tag">${m.kind[u]}</span><div class="pic">${art(u, sel)}</div><div class="inf"><b>${U[u].n}</b>
<div class="row"><span>Strength</span><div class="pw"><i style="width:${Math.round(100 * Math.sqrt(U[u].p / pmax))}%"></i></div><em>${U[u].p}</em></div>
<div class="row"><span>Cost</span><div class="pw"><i style="--bc:#f0c419;width:${Math.round(100 * Math.sqrt(U[u].c / cmax))}%"></i></div><em>$${U[u].c}</em></div></div></div>`).join('');
  title.innerHTML = `<div class="mm" style="--fc:${fc}"><div class="mm-hero"><canvas id="mmc" aria-hidden="true"></canvas><div class="mm-logo"><p>${m.side === 'USA' ? 'US COMMAND' : 'IRON PACT COMMAND'}</p><h1>WARFRONT</h1><small>Global strategy command</small><div class="bar"><i style="background:${BLUE}"></i><i style="background:#f0c419"></i><i style="background:${RED}"></i></div></div></div>
<h2>Select campaign</h2><div class="mm-camps">${camps}</div>
<div class="mm-act"><button class="btn" id="tgo">${i ? 'Continue' : 'Start'} <span style="opacity:.75;font-size:15px">· ${m.n.replace('Operation ', '')}</span></button>
<div class="two"><button class="btn${confirmNew ? ' warn' : ''}" data-a="new">${confirmNew ? 'Tap to confirm' : 'New campaign'}</button><button class="btn" data-a="load">Load game</button><button class="btn" data-a="how" aria-expanded="${how}">How to play</button></div>
${how ? `<div class="mm-how"><ol><li><b>Tap a region</b> to reinforce it, secure neutral countries, or attack across the front line.</li><li><b>Recruit and build</b> in the Army and Base tabs. Every region you hold pays income and earns promotions.</li><li><b>Lead battles yourself</b> and push for the enemy capital: ${m.id === 'pact' ? 'capture the US East Coast' : 'capture Moscow'} to win.</li></ol></div>` : ''}</div>
<h2>Unit showcase</h2><div class="mm-units">${units}</div>
<p class="mm-ft">Prototype. All factions and units are fictionalized. USA is always blue, the Iron Pact always red.</p></div>`;
  radar();
}

const go = () => { title.hidden = true; G.paused = false; };
title.addEventListener('click', e => {
  const c = e.target.closest('[data-m]'), b = e.target.closest('[data-a],#tgo');
  if (c) { if (c.dataset.m !== sel) { sel = c.dataset.m; setMode(sel); emit('change'); confirmNew = 0; render(); } return; }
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

// ---------- animated backdrop: radar sweep over a stylized world grid ----------
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const blips = Array.from({ length: 14 }, (_, k) => ({ a: Math.random() * 6.283, r: .25 + Math.random() * .7, c: k % 2 ? BLUE : RED, l: 0 }));
// coarse continent silhouettes as lon/lat-ish boxes (stylized, dotted)
const LAND = [[-125, -70, 25, 50], [-110, -80, 50, 68], [-80, -35, -55, 10], [-10, 40, 36, 70], [-15, 50, -35, 35], [40, 140, 45, 72], [60, 120, 10, 45], [110, 155, -40, -12]];
let raf = 0, t0 = 0;
function radar() {
  const cv = $('#mmc'); if (!cv) return; cancelAnimationFrame(raf);
  const w = cv.clientWidth, h = cv.clientHeight; cv.width = w; cv.height = h; const x = cv.getContext('2d');
  const cx = w / 2, cy = h * .55, R = Math.max(w, h) * .75;
  const frame = ts => {
    if (title.hidden || !cv.isConnected) return;
    const t = (ts || 0) / 1000, sw = (t * .9) % 6.283, pan = (t * 6) % 360;
    x.fillStyle = '#10160d'; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(122,150,96,.22)';
    for (let lon = -180; lon < 180; lon += 6) for (let lat = -50; lat < 75; lat += 6) {
      if (!LAND.some(([a, b, c, d]) => lon >= a && lon <= b && lat >= c && lat <= d)) continue;
      const px = ((lon + 180 + pan) % 360) / 360 * w * 1.6 - w * .3, py = h * .5 - lat / 90 * h * .55;
      if (px > -4 && px < w + 4) x.fillRect(px, py, 2, 2);
    }
    x.strokeStyle = 'rgba(125,220,138,.12)'; x.lineWidth = 1;
    for (let k = 1; k <= 4; k++) { x.beginPath(); x.arc(cx, cy, R * k / 4, 0, 6.283); x.stroke(); }
    x.beginPath(); x.moveTo(0, cy); x.lineTo(w, cy); x.moveTo(cx, 0); x.lineTo(cx, h); x.stroke();
    const g = x.createConicGradient ? x.createConicGradient(sw - 0.9, cx, cy) : null;
    if (g) { g.addColorStop(0, 'rgba(125,220,138,0)'); g.addColorStop(.143, 'rgba(125,220,138,.22)'); g.addColorStop(.144, 'rgba(125,220,138,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, sw - .9, sw); x.fill(); }
    for (const b of blips) {
      const d = (sw - b.a + 6.283) % 6.283; const al = Math.max(0, 1 - d / 4);
      if (al <= 0) continue; const bx = cx + Math.cos(b.a) * b.r * R * .6, by = cy + Math.sin(b.a) * b.r * R * .6;
      x.globalAlpha = al; x.fillStyle = b.c; x.beginPath(); x.arc(bx, by, 3.5, 0, 6.283); x.fill();
      x.strokeStyle = b.c; x.beginPath(); x.arc(bx, by, 3.5 + (1 - al) * 10, 0, 6.283); x.stroke(); x.globalAlpha = 1;
    }
    if (!still) raf = requestAnimationFrame(frame);
  };
  t0 = 0; frame(t0 ? t0 : 3000);
}
render();

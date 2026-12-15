// Main menu: hero with radar backdrop, campaign cards (one per mode), actions, unit showcase.
// USA / Allies are always blue and the Iron Pact always red here, whichever side you play.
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
#title{background:radial-gradient(120% 60% at 50% 0%,#1d2617 0%,#0b0f09 70%)}
.mm{max-width:560px;margin:0 auto;padding:0 16px calc(24px + env(safe-area-inset-bottom));position:relative}
.mm-hero{position:relative;height:250px;margin:0 -16px;overflow:hidden;display:grid;place-items:center;text-align:center;border-bottom:1px solid #2d3627}
.mm-hero canvas{position:absolute;inset:0;width:100%;height:100%}
.mm-hero::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 55%,#0e130c);pointer-events:none}
.mm-logo{position:relative;z-index:1;padding-top:env(safe-area-inset-top)}
.mm-logo p{margin:0;font:600 13px Oswald,sans-serif;letter-spacing:.42em;color:#c9cfb8}
.mm-logo h1{margin:2px 0 0;font:700 clamp(58px,19vw,92px)/.95 Oswald,Impact,sans-serif;letter-spacing:.05em;color:#f0c419;text-shadow:0 3px 0 #5a4a08,0 10px 30px rgba(0,0,0,.7)}
.mm-logo .bar{display:flex;justify-content:center;gap:6px;margin-top:10px}.mm-logo .bar i{width:34px;height:4px;border-radius:2px}
.mm h2{font:600 14px Oswald,sans-serif;letter-spacing:.24em;color:#a3ab98;margin:22px 0 10px;text-transform:uppercase;display:flex;align-items:center;gap:10px}
.mm h2::after{content:"";flex:1;height:1px;background:#2d3627}
.mm-camps{display:grid;gap:10px}
.mm-c{position:relative;display:block;width:100%;text-align:left;padding:14px 14px 12px 18px;border-radius:12px;border:1px solid #2d3627;background:linear-gradient(135deg,#1c2318,#141a11);color:#eceee4;cursor:pointer;overflow:hidden;font:inherit;min-height:44px}
.mm-c::before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--fc)}
.mm-c[aria-pressed=true]{border-color:var(--fc);box-shadow:0 0 0 1px var(--fc),0 8px 24px rgba(0,0,0,.45);background:linear-gradient(135deg,color-mix(in srgb,var(--fc) 18%,#1c2318),#141a11 70%)}
.mm-c .hd{display:flex;align-items:center;gap:8px}
.mm-c b{font:600 21px/1.15 Oswald,sans-serif;letter-spacing:.02em;flex:1}
.mm-c .sd{font:600 11px Oswald,sans-serif;letter-spacing:.14em;text-transform:uppercase;padding:3px 8px;border-radius:99px;background:var(--fc);color:#fff;flex:none}
.mm-c p{margin:6px 0 8px;color:#a3ab98;font-size:14px;line-height:1.4}
.mm-c .sv{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:12px;color:#c9cfb8}.mm-c .sv span{display:inline-flex;align-items:center;gap:5px}
.mm-c .sv i{width:8px;height:8px;border-radius:50%;background:#5e6a52}.mm-c .sv i.on{background:#7ddc8a;box-shadow:0 0 6px #7ddc8a}
.mm-c .vs{font-size:12px;color:#a3ab98}.mm-c .vs em{font-style:normal;font-weight:700;color:var(--ec)}
.mm-c.lock{cursor:default;opacity:.62;--fc:#5e6a52}.mm-c.lock svg{width:18px;height:18px;flex:none}
.mm-act{display:grid;gap:8px;margin-top:16px}
.mm-act .btn{width:100%;min-height:52px;font:600 19px Oswald,sans-serif;letter-spacing:.08em;text-transform:uppercase}
.mm-act #tgo{min-height:60px;font-size:23px;background:var(--fc);border-color:var(--fc);box-shadow:0 6px 0 rgba(0,0,0,.35)}
.mm-act .two{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
.mm-act .two .btn{font-size:14px;min-height:48px;padding:6px 4px;background:#1a2016;border-color:#3a4632;letter-spacing:.05em}
.mm-act .two .btn.warn{border-color:#e0513b;color:#ffb3a6}
.mm-how{margin-top:10px;padding:12px 14px;border:1px solid #3a4632;border-radius:10px;background:#141a11}
.mm-how ol{margin:0;padding-left:20px;display:grid;gap:6px;font-size:14px;color:#c9cfb8}.mm-how b{color:#eceee4}
.mm-units{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -16px;padding:2px 16px 10px;scrollbar-width:none}
.mm-units::-webkit-scrollbar{display:none}
.mm-u{flex:0 0 76%;max-width:300px;scroll-snap-align:center;border:1px solid #2d3627;border-radius:12px;background:linear-gradient(#1f2a1b,#131910);overflow:hidden}
.mm-u svg{display:block;width:100%;height:auto;background:radial-gradient(90% 80% at 50% 30%,#2c3a26,#151c12)}
.mm-u div{padding:10px 12px 12px}.mm-u b{display:block;font:600 18px Oswald,sans-serif}.mm-u small{color:#a3ab98;font-size:12px;letter-spacing:.06em;text-transform:uppercase}
.mm-u .st3{display:flex;gap:14px;margin-top:6px;font-size:13px;color:#c9cfb8}.mm-u .st3 em{font-style:normal;font-weight:700;color:#f0c419}
.mm-u .pw{height:5px;border-radius:3px;background:#2d3627;margin-top:8px;overflow:hidden}.mm-u .pw i{display:block;height:100%;background:var(--fc)}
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

// ---------- unit illustrations (side profile, inline SVG) ----------
function art(u, side) {
  const id = u + side, mk = side === 'liberty' ? BLUE : RED;
  const base = side === 'liberty' ? ['#8a8a5c', '#5c5f3b', '#3b3d26'] : ['#6f7d56', '#4a5638', '#2c3421'];
  const defs = `<defs><linearGradient id="p${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${base[0]}"/><stop offset=".55" stop-color="${base[1]}"/><stop offset="1" stop-color="${base[2]}"/></linearGradient>
<linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe6ff"/><stop offset=".5" stop-color="#5a7c99"/><stop offset="1" stop-color="#1d2a36"/></linearGradient>
<radialGradient id="f${id}"><stop offset="0" stop-color="#fff6c4"/><stop offset=".4" stop-color="#f0a019"/><stop offset="1" stop-color="#e0513b" stop-opacity="0"/></radialGradient></defs>`;
  const P = `url(#p${id})`, GL = `url(#g${id})`, FL = `url(#f${id})`, D = '#1a1d12', shadow = (x, w) => `<ellipse cx="${x}" cy="104" rx="${w}" ry="5" fill="#000" opacity=".35"/>`;
  const star = (x, y, r) => { let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r; p += `${(x + q * Math.cos(a)).toFixed(1)},${(y + q * Math.sin(a)).toFixed(1)} `; } return `<polygon points="${p}" fill="#fff"/>`; };
  const emb = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${mk}" stroke="#fff" stroke-width="1"/>${star(x, y, r * .7)}`;
  const S = {
    inf: `${shadow(100, 46)}
<path d="M88 104l6-30h12l4 14 10 16h-9l-8-12-5 12z" fill="${base[2]}"/><path d="M94 74h12l2 10H92z" fill="${P}"/>
<path d="M86 46q14-6 24 2l2 28H88z" fill="${P}"/><path d="M90 52h18v16H90z" fill="${base[2]}" opacity=".6"/><rect x="92" y="55" width="5" height="6" rx="1" fill="${base[1]}"/><rect x="100" y="55" width="5" height="6" rx="1" fill="${base[1]}"/>
<rect x="86" y="50" width="6" height="7" fill="${mk}"/>
<circle cx="99" cy="38" r="7" fill="#c89a72"/><path d="M90 37q1-11 11-11 10 0 11 10h3v3H89z" fill="${P}"/><path d="M90 37h24" stroke="${D}" stroke-width="1.2"/>
<path d="M104 40l5 1" stroke="#7a5a40" stroke-width="1.4"/>
<path d="M70 58h62l4 3H74z" fill="#22251a"/><rect x="108" y="56" width="10" height="3" fill="#33382a"/><rect x="134" y="58.5" width="16" height="2" fill="#22251a"/><path d="M94 61l-3 10h5l3-10z" fill="#22251a"/><path d="M104 61l2 7h4l-2-7z" fill="#22251a"/>
<path d="M90 60l14-2 10 4-4 4-16-2z" fill="${base[1]}"/><circle cx="111" cy="62" r="3" fill="#c89a72"/>
<path d="M44 104l4-22h9l3 10 7 12h-7l-6-8-3 8z" fill="${base[2]}" opacity=".7"/><path d="M45 66q9-4 16 1l1 17H46z" fill="${base[1]}" opacity=".75"/><circle cx="53" cy="60" r="5" fill="#9c7a5a" opacity=".75"/><path d="M47 59q1-8 7-8 7 0 7 7z" fill="${base[1]}" opacity=".8"/><path d="M40 72h38" stroke="#22251a" stroke-width="2.4" opacity=".75"/>`,
    tank: `${shadow(100, 80)}
<rect x="24" y="78" width="152" height="24" rx="12" fill="#22251a"/><rect x="28" y="81" width="144" height="18" rx="9" fill="#2f3324"/>
${[40, 60, 80, 100, 120, 140, 160].map(x => `<circle cx="${x}" cy="90" r="8" fill="#4a4f39" stroke="#1a1d12" stroke-width="2"/><circle cx="${x}" cy="90" r="2.5" fill="#1a1d12"/>`).join('')}
<path d="M18 78l10-16h146l10 10-6 6z" fill="${P}"/><path d="M28 62h146" stroke="#fff" stroke-opacity=".18"/><path d="M18 78h160" stroke="${D}" stroke-width="2"/>
<rect x="30" y="72" width="140" height="3" fill="${base[2]}"/>
<path d="M64 62l8-16h66l12 6 4 10z" fill="${P}"/><path d="M72 46h66" stroke="#fff" stroke-opacity=".22"/>
<rect x="128" y="40" width="10" height="6" rx="1" fill="${base[2]}"/><rect x="88" y="40" width="14" height="6" rx="2" fill="${base[1]}"/><path d="M95 40v-8" stroke="${D}" stroke-width="1.5"/>
<rect x="152" y="49" width="44" height="5" rx="2" fill="${base[2]}"/><rect x="160" y="48" width="10" height="7" rx="2" fill="${base[1]}"/>
<rect x="74" y="52" width="40" height="5" fill="${mk}"/>${emb(124, 55, 6)}
${[36, 54, 160].map(x => `<rect x="${x}" y="66" width="10" height="4" fill="${base[2]}" opacity=".7"/>`).join('')}`,
    arty: `${shadow(100, 78)}
<rect x="26" y="74" width="148" height="8" fill="#2a2d1f"/>
<path d="M140 46h22l10 14v18h-32z" fill="${P}"/><path d="M146 50h12l8 11h-20z" fill="${GL}"/><rect x="140" y="64" width="32" height="3" fill="${mk}"/>
<rect x="166" y="70" width="8" height="5" fill="#f0c419" opacity=".85"/>
<path d="M34 56l70-18 22 2 2 12-74 20H32z" fill="${P}"/><path d="M36 58l70-18" stroke="#fff" stroke-opacity=".2"/>
${[0, 1, 2].map(r => [0, 1, 2].map(c => `<circle cx="${112 + c * 6}" cy="${43 + r * 6}" r="2.3" fill="${D}"/>`).join('')).join('')}
<path d="M30 68h106v8H30z" fill="${base[1]}"/><rect x="40" y="58" width="12" height="10" fill="${base[2]}"/><path d="M48 68l14-10h8l-10 10z" fill="${base[2]}"/>
<path d="M140 30l30-12" stroke="#d8d8c8" stroke-width="4" stroke-linecap="round"/><path d="M172 17l6-3-4 6z" fill="#e0513b"/><ellipse cx="136" cy="32" rx="10" ry="5" fill="${FL}" transform="rotate(-22 136 32)"/>
${emb(70, 62, 5)}
${[48, 76, 150].map(x => `<circle cx="${x}" cy="88" r="13" fill="#22251a"/><circle cx="${x}" cy="88" r="7" fill="#4a4f39"/><circle cx="${x}" cy="88" r="2.5" fill="${D}"/>`).join('')}`,
    heli: `${shadow(100, 50)}
<path d="M10 34h180" stroke="#2a2d1f" stroke-width="3" stroke-linecap="round"/><rect x="96" y="30" width="8" height="10" fill="#2a2d1f"/>
<path d="M60 58q2-18 30-20h34q22 0 30 16l10 6q-4 12-24 14H86q-24 0-26-16z" fill="${P}"/><path d="M90 40h34" stroke="#fff" stroke-opacity=".2"/>
<path d="M124 42q16 2 24 12l-26 2z" fill="${GL}"/><path d="M100 42h20v14h-22z" fill="${GL}" opacity=".85"/>
<path d="M62 54L14 48l-4-14 8 0 8 10 36 4z" fill="${P}"/><circle cx="16" cy="44" r="10" fill="none" stroke="#2a2d1f" stroke-width="2" opacity=".7"/><path d="M8 52l16-16" stroke="#2a2d1f" stroke-width="2"/>
<path d="M156 66l14 2" stroke="${D}" stroke-width="3"/><circle cx="172" cy="68" r="3" fill="${D}"/>
<rect x="84" y="62" width="34" height="5" rx="2" fill="${base[2]}"/><rect x="86" y="67" width="24" height="7" rx="3" fill="#33382a"/>${[90, 96, 102].map(x => `<circle cx="${x}" cy="70.5" r="1.8" fill="${D}"/>`).join('')}
<path d="M92 76v14M132 74v16" stroke="#22251a" stroke-width="2.5"/><path d="M86 92h12M126 92h12" stroke="#22251a" stroke-width="3" stroke-linecap="round"/>
<rect x="34" y="47" width="22" height="4" fill="${mk}"/>${emb(78, 56, 5)}`,
    drone: `${shadow(100, 60)}
<path d="M30 60q0-10 22-11h92q22 0 30 9-8 9-30 9H52q-22 0-22-7z" fill="${P}" transform="translate(-10 -2)"/><path d="M44 48h90" stroke="#fff" stroke-opacity=".2"/>
<path d="M134 48q30 0 40 10-6 4-12 5-20 2-28-2z" fill="${P}"/><ellipse cx="160" cy="66" rx="8" ry="6" fill="#33382a"/><circle cx="158" cy="67" r="3" fill="${GL}"/>
<path d="M30 54L18 34h8l20 18zM30 58L18 74h8l18-14z" fill="${P}"/><path d="M24 50v12" stroke="${D}" stroke-width="2"/><ellipse cx="22" cy="56" rx="2" ry="12" fill="#2a2d1f" opacity=".75"/>
<path d="M66 54h70" stroke="${base[2]}" stroke-width="5" stroke-linecap="round"/><path d="M92 58v10" stroke="#22251a" stroke-width="2"/>
<path d="M76 68h36l6 3-6 3H76z" fill="#d8d8c8"/><path d="M76 68l-4-3v12l4-3z" fill="#8a8a7a"/><rect x="104" y="68" width="3" height="6" fill="${RED}"/>
<rect x="50" y="52" width="14" height="4" fill="${mk}"/>${emb(120, 56, 4.5)}`,
  };
  // Iron Pact gear has its own silhouettes: rounded ERA turret, 8x8 rocket truck, coaxial-rotor gunship, flying-wing drone.
  const rs = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x}" cy="${y}" r="${r - 1}" fill="${mk}"/>${star(x, y, r * .72)}`;
  const wheel = (x, r = 9) => `<circle cx="${x}" cy="94" r="${r}" fill="#1c1f15"/><circle cx="${x}" cy="94" r="${r * .55}" fill="#3e4330"/><circle cx="${x}" cy="94" r="${r * .2}" fill="${D}"/>`;
  const SP = {
    inf: `${shadow(100, 60)}
<g opacity=".5"><path d="M18 86l8-14h44l10 10v8H18z" fill="${base[1]}"/><path d="M30 72l4-6h22l4 6z" fill="${base[2]}"/><path d="M44 66v-5h10" stroke="#22251a" stroke-width="2"/>${[30, 46, 62].map(x => `<circle cx="${x}" cy="92" r="6" fill="#1c1f15"/>`).join('')}</g>
<path d="M90 104l6-30h12l4 14 10 16h-9l-8-12-5 12z" fill="${base[2]}"/><path d="M96 74h12l2 10H94z" fill="${P}"/>
<path d="M86 46q14-7 26 1l2 29H88z" fill="${P}"/><path d="M89 50h22v20H89z" fill="${base[2]}" opacity=".55"/>${[91, 98, 105].map(x => `<rect x="${x}" y="54" width="5" height="9" rx="1" fill="${base[1]}"/>`).join('')}
<path d="M82 46q-6 2-6 12v14h10V48z" fill="${base[2]}"/>
<rect x="104" y="48" width="7" height="6" fill="${mk}"/>
<circle cx="101" cy="38" r="7" fill="#c89a72"/><path d="M91 38q0-13 11-13 11 0 12 12l1 4h-4l-1-3H93v3h-3z" fill="${P}"/><path d="M93 33q4-2 8 1M100 30q4-2 9 1" stroke="${base[2]}" stroke-width="1.6"/>
<path d="M95 41h10" stroke="#3b2a1d" stroke-width="1.5"/>
<path d="M66 60h40l4-2h22l3 2-3 3H70z" fill="#22251a"/><path d="M66 60l-6 5h8l4-4z" fill="#22251a"/><path d="M114 63q3 5 1 11h5q2-6-1-11z" fill="#2c2f22"/><path d="M134 60h12" stroke="#22251a" stroke-width="2"/>
<path d="M90 60l14-2 10 4-4 4-16-2z" fill="${base[1]}"/><circle cx="112" cy="62" r="3" fill="#c89a72"/>`,
    tank: `${shadow(100, 82)}
<rect x="24" y="82" width="152" height="22" rx="11" fill="#1c1f15"/>${[44, 66, 88, 110, 132, 154].map(x => wheel(x, 9.5)).join('')}<circle cx="32" cy="90" r="6" fill="#33382a"/><circle cx="168" cy="88" r="6" fill="#33382a"/>
<path d="M18 82l10-18h144l14 12-6 6z" fill="${P}"/><path d="M28 64h144" stroke="#fff" stroke-opacity=".18"/>
<rect x="34" y="68" width="132" height="13" fill="${base[1]}"/>${[34, 50, 66, 82, 98, 114, 130, 146].map(x => `<rect x="${x + 1}" y="69" width="14" height="11" fill="${P}" stroke="${D}" stroke-width=".8"/>`).join('')}
<path d="M60 64q2-14 34-18h30q20 2 26 10l2 8z" fill="${P}"/><path d="M78 50q14-4 44-4" stroke="#fff" stroke-opacity=".22"/>
<path d="M126 50l22 4 6 10h-24z" fill="${base[1]}" stroke="${D}" stroke-width=".8"/><path d="M134 52l-4 12M144 54l-4 10" stroke="${D}" stroke-width=".8"/>
<path d="M50 52v12M56 51v13M62 50v14M46 54h18M46 59h18" stroke="#2a2d1f" stroke-width="1.4"/>
<rect x="150" y="53" width="46" height="4.5" rx="2" fill="${base[2]}"/><rect x="158" y="52" width="14" height="6.5" rx="2" fill="${base[1]}"/><rect x="192" y="52.5" width="5" height="5.5" fill="${base[2]}"/>
<rect x="92" y="38" width="18" height="8" rx="3" fill="${base[1]}"/><path d="M104 40h18" stroke="${D}" stroke-width="2"/><rect x="114" y="40" width="9" height="6" rx="1" fill="#33382a"/><circle cx="119" cy="43" r="2" fill="${GL}"/>
${[0, 1, 2].map(i => `<circle cx="${134 + i * 5}" cy="${50 - i}" r="2" fill="#33382a"/>`).join('')}
${rs(84, 56, 6)}`,
    arty: `${shadow(100, 84)}
<rect x="22" y="76" width="160" height="7" fill="#22251a"/>
<path d="M146 46h26q6 0 8 6l4 24h-38z" fill="${P}"/><path d="M152 50h20l4 12h-24z" fill="${GL}"/><path d="M146 70h38" stroke="${D}" stroke-width="1.5"/>
<path d="M136 52h10v24h-10z" fill="${base[1]}"/><rect x="138" y="56" width="6" height="2" fill="${D}"/><rect x="138" y="61" width="6" height="2" fill="${D}"/>
<path d="M24 60h112v16H24z" fill="${base[1]}"/><rect x="24" y="60" width="112" height="3" fill="${base[2]}"/>
<g transform="rotate(-16 40 60)"><rect x="34" y="36" width="104" height="22" rx="2" fill="${P}" stroke="${D}" stroke-width="1.2"/>${[0, 1, 2, 3].map(r => `<path d="M34 ${41 + r * 5}h104" stroke="${D}" stroke-width=".8" opacity=".6"/>`).join('')}
<rect x="136" y="35" width="6" height="24" rx="1" fill="${base[2]}"/>${[0, 1, 2, 3].map(r => [0, 1, 2].map(c => `<circle cx="${139}" cy="${39 + r * 5.3}" r="1.9" fill="${D}"/>`).join('')).join('')}</g>
<path d="M40 60l16-14h8l-12 14z" fill="${base[2]}"/><rect x="30" y="64" width="14" height="10" fill="${base[2]}"/>
<path d="M162 14l20-10" stroke="#d8d8c8" stroke-width="4" stroke-linecap="round"/><path d="M184 3l6-2-4 5z" fill="#e0513b"/><ellipse cx="156" cy="18" rx="11" ry="5" fill="${FL}" transform="rotate(-26 156 18)"/>
${rs(110, 68, 5)}
${[40, 62, 106, 128, 160].map(x => wheel(x, 10)).join('')}`,
    heli: `${shadow(100, 52)}
<path d="M16 22h170M22 32h164" stroke="#2a2d1f" stroke-width="3" stroke-linecap="round"/><rect x="98" y="20" width="6" height="22" fill="#2a2d1f"/><rect x="94" y="26" width="14" height="4" rx="1" fill="#3a3e2c"/><rect x="94" y="36" width="14" height="4" rx="1" fill="#3a3e2c"/>
<path d="M58 60q2-18 30-20h36q26 0 34 14l10 4q-2 14-28 16H84q-24 0-26-14z" fill="${P}"/><path d="M88 42h36" stroke="#fff" stroke-opacity=".2"/>
<path d="M126 44q22 0 30 12q-10 4-30 2z" fill="${GL}"/><path d="M132 47q14 1 20 8" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>
<path d="M60 56L18 52l-6-6 6-2 44 6z" fill="${P}"/><path d="M14 30l8 16-6 2-8-16zM14 30h6l4 14h-6z" fill="${P}"/><path d="M10 60l8-12 4 2-6 12z" fill="${P}"/>
<path d="M150 64l18 6" stroke="${D}" stroke-width="3"/><rect x="138" y="62" width="10" height="6" rx="2" fill="#33382a"/>
<path d="M84 64h40" stroke="${base[2]}" stroke-width="5" stroke-linecap="round"/><rect x="84" y="68" width="10" height="8" rx="2" fill="#33382a"/><rect x="110" y="68" width="10" height="8" rx="2" fill="#33382a"/>${[86, 89, 92].map(x => `<circle cx="${x}" cy="72" r="1.2" fill="${D}"/>`).join('')}
<path d="M96 76v14M146 74v16M40 56v12" stroke="#22251a" stroke-width="2.5"/><circle cx="96" cy="92" r="5" fill="#22251a"/><circle cx="146" cy="92" r="5" fill="#22251a"/><circle cx="40" cy="70" r="3.5" fill="#22251a"/>
${rs(74, 56, 5.5)}`,
    drone: `<ellipse cx="96" cy="104" rx="64" ry="5" fill="#000" opacity=".3"/>
<path d="M184 56L66 10l-6 8 30 22-22 4 22 8-22 8 30 22-6 8z" fill="#3f454a" stroke="#22272a" stroke-width="1.2"/>
<path d="M184 56L66 10l-6 8 30 22-22 4" fill="none" stroke="#fff" stroke-opacity=".18"/>
<path d="M184 56q-30-10-70-6-26 2-38 6 12 4 38 6 40 4 70-6z" fill="#4c5358"/><path d="M150 52q-16-2-30 0" stroke="#22272a" stroke-width="1.2"/>
<ellipse cx="160" cy="56" rx="7" ry="2.6" fill="#22272a"/><rect x="74" y="54" width="10" height="4" rx="1" fill="#1b1f22"/><ellipse cx="72" cy="56" rx="5" ry="3" fill="${FL}" opacity=".7"/>
${rs(110, 30, 5)}${rs(110, 82, 5)}`,
  };
  const T = side === 'pact' ? SP : S;
  return `<svg viewBox="0 0 200 112" role="img" aria-label="${U[u].n}">${defs}${T[u]}</svg>`;
}

// ---------- render ----------
let sel = MODE.id, confirmNew = 0, how = false, ct = 0;
const lock = '<svg viewBox="0 0 24 24" fill="#a3ab98"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V11a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z"/></svg>';
function render() {
  const fc = SIDE[sel].c, m = MODES[sel], i = info(m);
  const camps = Object.values(MODES).map(md => {
    const s = info(md), sd = SIDE[md.id] || SIDE.liberty;
    return `<button class="mm-c" data-m="${md.id}" aria-pressed="${md.id === sel}" style="--fc:${sd.c};--ec:${sd.fc}"><div class="hd"><b>${md.n}</b><span class="sd">${md.side}</span></div>
<p>${md.blurb}</p><div class="sv"><span class="vs">vs <em>${sd.foe}</em></span><span><i class="${s ? 'on' : ''}"></i>${s ? (s.won ? 'Victory' : 'In progress') + ` · ${s.rank} · ${s.own} regions · ${mins(s.t)}` : 'No save yet'}</span></div></button>`;
  }).join('') + `<div class="mm-c lock" aria-disabled="true"><div class="hd"><b>World Conquest</b>${lock}</div><p>Pick any nation and conquer the globe. Coming soon.</p></div>`;
  const units = UK.map(u => `<div class="mm-u"><div style="padding:0">${art(u, sel)}</div><div><small>${m.kind[u]}</small><b>${U[u].n}</b>
<div class="st3"><span>Cost <em>$${U[u].c}</em></span><span>Strength <em>${U[u].p}</em></span></div><div class="pw"><i style="width:${Math.round(100 * Math.sqrt(U[u].p / 32))}%"></i></div></div></div>`).join('');
  title.innerHTML = `<div class="mm" style="--fc:${fc}"><div class="mm-hero"><canvas id="mmc" aria-hidden="true"></canvas><div class="mm-logo"><p>${m.side === 'USA' ? 'US COMMAND' : 'IRON PACT COMMAND'}</p><h1>WARFRONT</h1><div class="bar"><i style="background:${BLUE}"></i><i style="background:#f0c419"></i><i style="background:${RED}"></i></div></div></div>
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

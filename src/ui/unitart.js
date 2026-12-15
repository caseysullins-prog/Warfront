// Unit portraits: inline SVG, one per unit per side. art(u, side) -> svg string. u: inf|tank|arty|heli|drone; side: 'liberty'|'pact'.
import { U } from '../core/state.js';
const BLUE = '#4a90e2', RED = '#e0513b';
// ---------- unit illustrations (side profile, inline SVG) ----------
export function art(u, side) {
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


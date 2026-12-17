// Unit portraits: inline SVG, one per unit per side. art(u, side[, bg]) -> svg string.
// u: inf|tank|arty|heli|drone; side: 'liberty'|'pact'; bg=false drops the environment backdrop.
// liberty: M1A2 Abrams, M142 HIMARS, AH-64 Apache, MQ-9 Reaper, US rifleman.
// pact: T-90M, Tornado-S, Ka-52, S-70 Okhotnik, motor rifleman.
import { U, MODE } from '../core/state.js';
import * as euro from './art/euro.js'; import * as gulf from './art/gulf.js'; import * as east from './art/east.js'; import * as south from './art/south.js'; import * as afr from './art/afr.js';
const FA = { euro, gulf, east, south, afr }; // World Conquest factions with their own portraits
const BLUE = '#4a90e2', RED = '#e0513b';
// [highlight, mid, shadow, outline]
const TAN = ['#e3d3a6', '#b8a172', '#7b6843', '#32291a'], GRN = ['#8a9d6c', '#53683f', '#2b3922', '#11170d'];
const PAL = {
  liberty: { tank: TAN, arty: TAN, heli: ['#98a172', '#687248', '#3c4429', '#191d10'], drone: ['#f4f6f7', '#c1c8ce', '#838c95', '#363c44'], inf: ['#cdbd92', '#a39269', '#6c5e40', '#2c2518'] },
  pact: { tank: GRN, arty: GRN, heli: ['#8a957c', '#566251', '#2e372e', '#10140e'], drone: ['#7c848d', '#4a5159', '#25292f', '#0b0d0f'], inf: ['#86956a', '#5a6843', '#353f29', '#151a0f'] }
};
const star = (x, y, r, f = '#fff') => { let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .42 : r; p += `${(x + q * Math.cos(a)).toFixed(1)},${(y + q * Math.sin(a)).toFixed(1)} `; } return `<polygon points="${p}" fill="${f}" stroke="none"/>`; };
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const ln = (d, c, w = .6, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;

export function art(u, side, bg = true) {
  let fa = null; if (side === 'me') { side = MODE.kit; fa = MODE.me && FA[MODE.me.a]; } // 'me' = the army you are playing (World Conquest faction); a mode id = that campaign's army
  if (bg) { // painted portrait (art/<faction>/<unit>.webp); the drawn SVG below is the fallback if it fails to load
    const id = fa ? MODE.me.a : side === 'pact' ? 'ip' : 'us', fb = (fa ? fa.art(u, bg) : art(u, side, false)).replace(/"/g, '&quot;');
    return `<img class="uimg" src="art/${id}/${u}.webp" alt="" decoding="async" onerror="this.outerHTML=this.dataset.f" data-f="${fb}">`;
  }
  if (fa) return fa.art(u, bg); // your faction's own equipment
  if (side !== 'pact') side = 'liberty'; // World Conquest plays the Allied kit
  const id = u + side, lib = side === 'liberty', mk = lib ? BLUE : RED, air = u === 'heli' || u === 'drone';
  const [H, M, Lo, K] = PAL[side][u];
  const sky = lib ? (air ? ['#17406e', '#5f9bd0', '#dcecf6'] : ['#1d3345', '#6f8a93', '#ecc587']) : (air ? ['#1c2331', '#56607a', '#d19c80'] : ['#20282c', '#5f6f75', '#b9c4bb']);
  const gnd = lib ? ['#b08f59', '#58452a'] : ['#5d634a', '#272b1e'];
  const lg = (k, s, x2 = 0, y2 = 1) => `<linearGradient id="${k}${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${s.map((c, i) => `<stop offset="${(i / (s.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const defs = `<defs>${lg('b', [H, M, M, Lo])}${lg('d', [M, Lo])}${lg('s', sky)}${lg('q', gnd)}${lg('g', ['#e4f3ff', '#6d93b3', '#1b2936'], 1, 1)}<radialGradient id="f${id}"><stop offset="0" stop-color="#fffbe0"/><stop offset=".35" stop-color="#ffc233"/><stop offset=".7" stop-color="#f0681c" stop-opacity=".7"/><stop offset="1" stop-color="#e0513b" stop-opacity="0"/></radialGradient></defs>`;
  const B = `url(#b${id})`, D = `url(#d${id})`, GL = `url(#g${id})`, FL = `url(#f${id})`, X = '#14150f';
  const roundel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${mk}" stroke="#fff" stroke-width=".7"/>${star(x, y, r * .72)}`;
  const shadow = (x, w) => `<ellipse cx="${x}" cy="99" rx="${w}" ry="4" fill="#000" opacity=".42"/>`;
  const smoke = (pts, c = '#f4efe2') => pts.map(([x, y, r, o]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`).join('');
  const flash = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${FL}"/>`;
  // tracked running gear: sprocket xa (rear), idler xb (front), road wheels ws
  const tracks = (xa, xb, ya, r, ws, wy, wr) => {
    const d = `M${xa - r},${ya}A${r},${r} 0 0 1 ${xa},${ya - r}L${xb},${ya - r}A${r},${r} 0 0 1 ${xb + r},${ya}L${ws[ws.length - 1] + 4},98L${ws[0] - 4},98Z`;
    return `<path d="${d}" fill="#191a13" stroke="#0a0a07" stroke-width="2.2"/><path d="${d}" fill="none" stroke="#6a6c5a" stroke-width="1.5" stroke-dasharray="2 1.5"/>`
      + [[xa, 1], [xb, 0]].map(([x, s]) => `<circle cx="${x}" cy="${ya}" r="${r - 1.6}" fill="${Lo}" stroke="${X}" stroke-width="${s ? 1.4 : .7}" ${s ? 'stroke-dasharray="1.4 1.2"' : ''}/><circle cx="${x}" cy="${ya}" r="1.5" fill="${X}"/>`).join('')
      + ws.map(x => `<circle cx="${x}" cy="${wy}" r="${wr}" fill="#0d0e0a"/><circle cx="${x}" cy="${wy}" r="${wr - 1.5}" fill="${M}" stroke="${X}" stroke-width=".5"/><circle cx="${x}" cy="${wy}" r="${wr * .52}" fill="none" stroke="${Lo}" stroke-width="1" stroke-dasharray=".9 1.3"/><circle cx="${x}" cy="${wy}" r="1.5" fill="${Lo}" stroke="${X}" stroke-width=".4"/>`).join('');
  };
  const tyre = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#121310" stroke="#2c2d26" stroke-width="1.4" stroke-dasharray="1.6 1.2"/><circle cx="${x}" cy="${y}" r="${r * .56}" fill="${M}" stroke="${X}" stroke-width=".6"/><circle cx="${x}" cy="${y}" r="${r * .36}" fill="none" stroke="${Lo}" stroke-width="1" stroke-dasharray="1 1.3"/><circle cx="${x}" cy="${y}" r="${r * .16}" fill="${Lo}"/>`;
  const rotor = (x, y, rx, t) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="3.4" fill="#0c0d0a" opacity=".13"/><path d="M${x},${y - .9}L${x + rx},${y - 2.4 * t}v1.5L${x},${y + .9}L${x - rx},${y + 2.4 * t}v-1.5Z" fill="#15160f" opacity=".85"/><path d="M${x},${y}l${rx * .46},${4 * t}M${x},${y}l${-rx * .5},${-3.6 * t}" stroke="#15160f" stroke-width="1.1" opacity=".55"/>`;
  const G = s => `<g stroke="${K}" stroke-width=".7" stroke-linejoin="round" stroke-linecap="round">${s}</g>`;

  // ---------- environment ----------
  let env = '';
  if (bg) {
    env = `<rect width="200" height="112" fill="url(#s${id})"/>`;
    if (air) env += smoke([[40, 88, 16, .2], [64, 92, 20, .22], [150, 94, 22, .2], [176, 86, 14, .16], [104, 100, 26, .18], [30, 22, 10, .1], [46, 24, 14, .1]], '#fff') + `<path d="M0,104Q50,97 100,103T200,100V112H0Z" fill="${lib ? '#8d7a55' : '#2d3430'}" opacity=".6"/>`;
    else env += `<ellipse cx="${lib ? 150 : 60}" cy="92" rx="110" ry="30" fill="#fff" opacity=".13"/>`
      + (lib ? `<path d="M0,88L16,82H38L46,75H72L80,84L112,86L128,79H152L162,86L200,84V112H0Z" fill="#7d7f78" opacity=".5"/>`
        : `<path d="M0,112V84${seq(41, i => `L${i * 5},${(i % 2 ? 76 : 86) + (i * 7 % 5)}`)}V112Z" fill="#27332c" opacity=".75"/>`)
      + `<rect y="93" width="200" height="19" fill="url(#q${id})"/><path d="M0,93H200" stroke="#fff" stroke-width=".5" opacity=".2"/>`;
  }

  // ---------- infantry ----------
  const soldier = () => {
    const gun = '#1c1e1b', gh = '#454841', skin = lib ? '#c99a73' : '#d3a988', glove = lib ? '#8b7a55' : '#2c3122', vest = lib ? '#8d7d57' : '#47553a', vlo = lib ? '#63573b' : '#2e3826';
    const veh = lib
      ? `<g fill="#3c4a50" opacity=".5"><path d="M130,93V80L138,78L145,67H176L183,78L198,81V93Z"/><circle cx="147" cy="93" r="7.5"/><circle cx="184" cy="93" r="7.5"/><path d="M158,67V58h2v9Z"/></g>`
      : `<g fill="#1f2a25" opacity=".6"><path d="M122,93L119,83L128,75H186L200,81V93Z"/><path d="M150,75L153,68H167L170,75ZM166,70L188,66.5v1.4L166,72Z"/>${seq(4, i => `<circle cx="${134 + i * 17}" cy="93" r="6.5"/>`)}</g>`;
    const rifle = lib
      ? `<g fill="${gun}" stroke="#050505" stroke-width=".4"><path d="M95,41H110V46.5L99,48.5L95,47Z"/><rect x="110" y="40" width="23" height="7"/><path d="M123,47L121.5,61H128L129.5,47Z"/><rect x="133" y="40.4" width="24" height="5.8" rx=".8"/><rect x="157" y="42.2" width="15" height="1.9"/><rect x="171.5" y="41.6" width="5.5" height="3" rx=".6"/><path d="M160,42V38.6h2V42Z"/><rect x="113" y="33.6" width="15" height="5.2" rx="1.2"/><rect x="116" y="38.6" width="9" height="1.6"/><rect x="146" y="37.8" width="8" height="2.8" fill="${M}"/></g><circle cx="128" cy="36.2" r="1.7" fill="${GL}"/>${ln('M134,42H156M111,42H132', gh, .6)}`
      : `<g fill="${gun}" stroke="#050505" stroke-width=".4"><path d="M93,41.5H110V46L98,49.5L93,48Z"/><rect x="110" y="40" width="27" height="6.6"/><path d="M125,46.5L122.5,57Q122.5,63 128,65.5L134,63Q130.5,58 131.5,46.5Z" fill="#2a211a"/><rect x="137" y="40.6" width="20" height="6" rx=".8" fill="#2b2f24"/><rect x="157" y="40.4" width="11" height="1.7"/><rect x="157" y="43" width="19" height="1.9"/><path d="M166,43V37.6h2.2V43Z"/><rect x="175.5" y="42.2" width="7" height="3.5" rx=".5"/><rect x="115" y="33" width="11" height="6.4" rx="1"/></g><path d="M97,44.5h8v2.5l-8,1.3Z" fill="${vlo}"/><circle cx="126" cy="36.2" r="1.7" fill="${GL}"/>${ln('M111,41.6H136M177.5,42.4v3M179.5,42.4v3', gh, .6)}`;
    const helm = lib
      ? `<path d="M79,33Q77,15.5 94,14.6Q110,15 110.5,30L98.5,30.6L96.5,36.4L84,37.2Q80,36.4 79,33Z" fill="${B}"/>${ln('M80,27Q95,22 110,26', Lo, .9)}<rect x="107.4" y="21.6" width="4.6" height="5.6" rx=".8" fill="${X}"/><rect x="85" y="28.6" width="11" height="2.6" rx=".6" fill="${X}"/><rect x="85.6" y="32.4" width="9.6" height="11" rx="3.4" fill="${vlo}"/>${ln('M91,42.6Q97,47 104.6,45.6', X, .9)}<path d="M100.5,31.8H109.6L110,35.6L103,37Z" fill="#1d262c" stroke-width=".4"/>`
      : `<path d="M78,36.5Q76,15 94,14Q111,14.4 111.6,31L100.5,31.4L98.5,39L82.5,40Q78.4,40 78,36.5Z" fill="${B}"/>${ln('M79,29Q95,23.4 111.4,27', Lo, 1.6)}<rect x="99.6" y="18.4" width="10.4" height="6.6" rx="2.4" fill="${GL}"/>${ln('M85,40L88,47.5', vlo, 1.2)}`;
    return veh + shadow(90, 40) + G(
      `<path d="M63,60Q57.5,63 58,76L60,112H77V58Z" fill="${vlo}"/>` + (lib ? ln('M66,58L62,22', X, .7) : `<rect x="60" y="62" width="15" height="12" rx="3" fill="${Lo}"/>`)
      + `<path d="M69,112L72,63Q78,52.5 92,51L104,54Q112.5,60 110.5,76L108.5,112Z" fill="${B}"/>`
      + `<path d="M104,60L126,57L145,47.5" fill="none" stroke="${K}" stroke-width="10.4"/><path d="M104,60L126,57L145,47.5" fill="none" stroke="${M}" stroke-width="9"/><circle cx="146" cy="47.6" r="4.8" fill="${glove}"/>`
      + `<path d="M89,43H100V55H89Z" fill="${skin}" stroke="none"/><path d="M96,30H108.6L111.4,37.4L108.8,39.6L109.2,44L105,48.8L94,47.4L91,38Z" fill="${skin}"/>${ln('M96.5,36.5L102,47.6', X, .9, .8)}`
      + helm
      + `<path d="M75,61Q84,54 96,55.6L106.4,60L109.6,99H73Z" fill="${vest}"/>${ln('M76,67H107M75.4,73H108M75,79H108.6', vlo, .8)}${lib ? '' : `<path d="M85,57Q94,49.6 104.6,54.6V59.6H85Z" fill="${vest}"/>`}`
      + seq(3, i => `<rect x="${79 + i * 10}" y="${lib ? 82 : 80}" width="${lib ? 8 : 8.8}" height="${lib ? 15 : 18}" rx="1.2" fill="${vlo}"/>`) + ln('M80,86h6M90,86h6M100,86h6', vest, .7)
    ) + rifle + G(
      `<path d="M83,63L95,85L114.6,56" fill="none" stroke="${K}" stroke-width="13.4"/><path d="M83,63L95,85" fill="none" stroke="${B}" stroke-width="12"/><path d="M95,85L114.6,56" fill="none" stroke="${M}" stroke-width="10"/><circle cx="115.4" cy="53.6" r="5.2" fill="${glove}"/>${ln('M88,60L99,80', H, 1.4, .5)}`
    ) + roundel(86.5, 68, 4.4);
  };

  const T = {
    inf: soldier,
    tank: () => lib
      // ----- M1A2 Abrams -----
      ? smoke([[12, 95, 9, .3], [2, 90, 8, .22], [22, 97, 6, .3]], '#e9d6a6') + shadow(88, 78) + tracks(26, 144, 86, 6, [38, 53, 68, 83, 98, 113, 128], 91.6, 5.9) + G(
        `<path d="M19,71L124,69L152,79.6L149,85H21Z" fill="${B}"/>${ln('M21,74v8M23.4,74v8M25.8,74v8', K, .6)}`
        + `<path d="M33,72.5H138L147,80.5L143,86.4H38L33,82Z" fill="${B}"/>${ln('M34,74H138', H, .8, .8)}${ln(seq(6, i => `M${50 + i * 16},72.5V86.4`), K, .6)}${ln('M36,84.6H142', Lo, 1.2, .6)}`
        + `<path d="M30,55H46V67.4H30Z" fill="${Lo}" fill-opacity=".55"/>${ln('M30,59h16M30,63.2h16M35.4,55v12.4M40.6,55v12.4', K, .5)}<rect x="32" y="51.6" width="11" height="3.6" rx="1.6" fill="${M}"/><rect x="36" y="58" width="9" height="6.4" fill="#6d6a4f"/>`
        + `<path d="M46,56L50,52.6H105L128,64.6L126,69.6H57L46,67Z" fill="${B}"/><path d="M105,52.6L128,64.6L126,69.6H111Z" fill="${Lo}" fill-opacity=".35"/>${ln('M51,54H104', H, .9, .8)}${ln('M57,69.6L59,59.6H109L119,69', K, .5, .7)}<rect x="61" y="61" width="21" height="6" rx=".6" fill="${M}"/><rect x="100" y="57.4" width="9" height="4" rx=".6" fill="${Lo}"/>${ln('M102.2,57.4v4M104.5,57.4v4M106.8,57.4v4', K, .4)}`
        + `<rect x="122" y="59.6" width="8" height="9" rx="1" fill="${D}"/><rect x="130" y="62.3" width="57" height="3.5" fill="${B}"/><rect x="151" y="61.3" width="15" height="5.5" rx="1.6" fill="${B}"/><rect x="184" y="61.8" width="4" height="4.5" rx=".6" fill="${M}"/>${ln('M128,65.4H184', Lo, .7, .7)}`
        + `<g transform="translate(0 -3.4)"><rect x="79" y="52" width="15" height="4" rx="1" fill="${M}"/><rect x="84.6" y="46" width="3" height="6" fill="${Lo}"/><rect x="82" y="42.6" width="9" height="4.4" rx=".8" fill="${M}"/><rect x="78.4" y="44" width="3.6" height="4.6" fill="${Lo}"/>${ln('M91,44.6H106', X, 1.5)}<rect x="97.6" y="49" width="5.4" height="7" rx="1" fill="${M}"/><rect x="98.6" y="50" width="3.4" height="2.4" fill="${GL}" stroke-width=".3"/>`
        + `<rect x="64" y="53" width="11" height="3" rx="1" fill="${M}"/>${ln('M68,53L71,49.4L84,48.6', X, 1.1)}${ln('M51,56.6L47,29M56,56L54.6,34', X, .5)}</g>`
      ) + roundel(91.6, 64, 4.2)
      // ----- T-90M -----
      : smoke([[10, 80, 8, .2], [0, 72, 9, .14], [16, 86, 5, .2]], '#cfd4cc') + shadow(86, 76) + tracks(29, 136, 86.4, 6.2, [42, 58, 74, 90, 106, 122], 91, 6.8) + G(
        `<path d="M24,74L27,72H116L142,83L139,87.4H26Z" fill="${B}"/><path d="M116,72L141,82.6L138.4,85L113,75Z" fill="${H}"/>${ln('M121,74.4L118.6,77.2M127,77L124.6,79.8M133,79.6L130.6,82.4', K, .5)}`
        + `<circle cx="20.6" cy="68.6" r="5.6" fill="${B}"/><circle cx="20.6" cy="68.6" r="3.4" fill="none" stroke-width=".5"/><circle cx="19" cy="79.6" r="3.4" fill="#6f5033"/><circle cx="19" cy="79.6" r="1.5" fill="#8d6a45" stroke-width=".3"/>`
        + `<path d="M33,75H128L135,81V86.6H33Z" fill="${D}"/><path d="M33,75H68V86.6H33Z" fill="#141a10" fill-opacity=".6"/>${ln('M33,78H68M33,81H68M33,84H68' + seq(6, i => `M${38 + i * 5.6},75V86.6`), H, .5, .8)}`
        + seq(4, i => `<path d="M${69.6 + i * 14.6},75.6h13.4v10.4h-13.4Z" fill="${B}"/><path d="M${71.2 + i * 14.6},77.2h10.2v7.2h-10.2Z" fill="none" stroke-width=".4" opacity=".7"/>`)
        + `<path d="M38,60H58V71.4H38Z" fill="#141a10" fill-opacity=".6"/>${ln('M38,63.8H58M38,67.6H58' + seq(7, i => `M${40.6 + i * 2.6},60v11.4`), H, .5, .8)}<rect x="40" y="56" width="19" height="3.6" rx="1.8" fill="${M}"/>`
        + `<path d="M56,72L58,63L67,57.6H100L120,68L118,72Z" fill="${B}"/><path d="M100,57.6L120,68L118,72H102L95,64Z" fill="${H}"/>${ln('M102,72L105.6,60.6M109,72L112.4,64.2M95,64L100,57.6', K, .5)}${ln('M68,59H99', H, .9, .8)}`
        + `<rect x="116" y="63.6" width="7" height="7" rx="1" fill="${D}"/><rect x="123" y="65.6" width="63" height="3.2" fill="${B}"/><rect x="144" y="64.7" width="13" height="5" rx="1.4" fill="${B}"/><rect x="183.6" y="65.2" width="3.4" height="4" rx=".5" fill="${M}"/>${ln('M133,65.6v3.2M169,65.6v3.2M176,65.6v3.2', K, .5)}${ln('M120,68.4H183', Lo, .7, .7)}`
        + `<g transform="translate(0 -3.4)"><rect x="85.6" y="56" width="3" height="5" fill="${Lo}"/><rect x="82.6" y="52.6" width="9.4" height="3.8" rx=".7" fill="${M}"/>${ln('M92,54.2L107,52.6', X, 1.4)}<rect x="95.6" y="55.6" width="4.4" height="5.4" rx=".8" fill="${M}"/><rect x="96.4" y="56.4" width="2.8" height="2" fill="${GL}" stroke-width=".3"/><rect x="72.6" y="57" width="8" height="4" rx=".8" fill="${M}"/>${ln('M69,61V50M67.4,50H70.6M62,64L58.4,36', X, .5)}</g>`
      ) + roundel(80, 65.4, 4.2),
    arty: () => lib
      // ----- M142 HIMARS -----
      ? shadow(100, 80) + G(
        `<rect x="30" y="74" width="136" height="6.4" fill="${D}"/><rect x="98" y="69" width="27" height="13" rx="1.6" fill="${B}"/>${ln('M103,69v13M120,69v13', K, .5)}<rect x="165" y="75" width="7" height="7" rx="1" fill="${Lo}"/><path d="M30,74L32,88H35L36,74Z" fill="${X}"/>`
        + `<path d="M126,80V50L130.6,45.6H160L170.6,56.4V80Z" fill="${B}"/>${ln('M131,47H159.6', H, .9, .8)}<path d="M135.4,80A12.6,12.6 0 0 1 160.6,80Z" fill="${X}"/>`
        + `<path d="M132,50.4H152.6V62H132Z" fill="${GL}"/><path d="M155.6,50.4H159.4L167.6,58V62H155.6Z" fill="${GL}"/>${ln('M132,53.3h20.6M132,56.2h20.6M132,59.1h20.6M155.6,53.3h6.6M155.6,56.2h9.8M155.6,59.1h12', K, 1)}${ln('M154,48V79M130,66H152M168,66h2.6M168,69h2.6M168,72h2.6', K, .5)}<rect x="146" y="65.4" width="4" height="1.5" fill="${X}"/><rect x="138" y="42.6" width="12" height="3" rx="1" fill="${M}"/>${ln('M129,46L126.4,24', X, .5)}`
        + `<rect x="50" y="68" width="42" height="6.4" rx="1" fill="${D}"/><path d="M54,68L62,57H72L78,68Z" fill="${M}"/>${ln('M96,72L104,52', X, 2.2)}`
      ) + `<g transform="rotate(-22 62 64)">${smoke([[52, 54, 6, .5], [40, 55, 9, .4], [24, 57, 12, .3], [5, 60, 15, .2]])}${flash(52, 53, 8)}`
      + G(`<rect x="58" y="60.6" width="74" height="4.6" fill="${D}"/><rect x="58" y="43" width="72" height="18" rx="1" fill="${B}"/><rect x="127.6" y="43" width="3.4" height="18" fill="${Lo}"/><rect x="58" y="43" width="3" height="18" fill="${Lo}"/>${ln('M62,44.6H126', H, .9, .8)}${ln(seq(5, i => `M${72 + i * 11},43v18`) + 'M61,52H127.6', K, .5)}${ln('M62,59.4H126', Lo, 1.2, .6)}<circle cx="64" cy="63" r="3" fill="${Lo}"/>`)
      + `<path d="M133,47L152,45.4V48.6Z" fill="#fff3c2" opacity=".85"/>${flash(136, 47, 9)}${smoke([[141, 47, 3.4, .5], [147, 47, 2.6, .4]])}<g stroke="${K}" stroke-width=".5"><path d="M152,45.4H166L171,47L166,48.6H152Z" fill="#dfe2dc"/><path d="M152,45.4L149.4,43.4V50.6L152,48.6Z" fill="${Lo}"/></g></g>`
      + [60, 84, 148].map(x => tyre(x, 88, 10)).join('') + roundel(139.6, 70.6, 4)
      // ----- Tornado-S (9K515) -----
      : shadow(100, 90) + G(
        `<rect x="14" y="72" width="170" height="7" fill="${D}"/><rect x="84" y="62" width="26" height="14" rx="1" fill="${B}"/><rect x="112" y="60" width="26" height="16" rx="1" fill="${B}"/>${ln('M116,63h18M116,66h18M116,69h18M90,62v14', K, .5)}<path d="M13,72L15,90H19L20,72Z" fill="${X}"/>${ln('M96,76V96M93,96.6H99', X, 1.6)}`
        + `<path d="M140,79V62L146,56.6H174L187,66V79Z" fill="${B}"/>${ln('M147,58H173', H, .9, .8)}<path d="M148,59.4H172L181,66H148Z" fill="${GL}"/>${ln('M160,59.4V66M156,68V78M148,71h6', K, .6)}<rect x="183" y="72" width="5" height="7" rx="1" fill="${Lo}"/><rect x="178" y="68.6" width="5" height="3" rx="1" fill="#f1e6b0" stroke-width=".4"/><path d="M139.6,79A11.6,11.6 0 0 1 162.4,79Z" fill="${X}"/>${ln('M143,57L141,30', X, .5)}`
        + `<rect x="28" y="64" width="44" height="8" rx="1" fill="${D}"/><path d="M30,64L38,56H50L56,64Z" fill="${M}"/>${ln('M86,72L93.6,47', X, 2.4)}`
      ) + `<g transform="rotate(-16 40 62)">${smoke([[30, 50, 7, .5], [16, 51, 11, .4], [-2, 54, 14, .28], [-22, 57, 17, .18]])}${flash(31, 49, 9)}`
      + G(seq(3, i => `<rect x="36" y="${40 + i * 7}" width="118" height="7" rx="3.4" fill="${B}"/><ellipse cx="153.4" cy="${43.5 + i * 7}" rx="1.5" ry="2.9" fill="${X}"/>`) + seq(5, i => `<rect x="${42 + i * 25}" y="39" width="4.4" height="23" rx="1" fill="${Lo}"/>`) + ln('M40,41.4H150', H, .9, .7) + `<rect x="34" y="60.6" width="70" height="4" fill="${D}"/><circle cx="41" cy="63" r="3" fill="${Lo}"/>`)
      + `<path d="M156,43.5L172,41.8V45.2Z" fill="#fff3c2" opacity=".85"/>${flash(159, 43.5, 10)}${smoke([[164, 43.5, 3.6, .5], [169, 43.5, 2.6, .4]])}<g stroke="${K}" stroke-width=".5"><path d="M171,41.6H184L189,43.5L184,45.4H171Z" fill="#d9ddd6"/><path d="M171,41.6L168.4,39.4V47.6L171,45.4Z" fill="${Lo}"/></g></g>`
      + [40, 66, 124, 151].map(x => tyre(x, 88, 10)).join('') + roundel(98, 69, 3.8),
    heli: () => lib
      // ----- AH-64 Apache -----
      ? `<g transform="rotate(3 100 56)">` + G(
        `<circle cx="15" cy="32" r="11.4" fill="#0c0d0a" fill-opacity=".1" stroke-opacity=".25"/>${ln('M8,23.6L22,40.4M8.6,39.6L21.4,24.4', X, 1.7)}`
        + `<path d="M8,56.4L31,54L33,57.4L10,60.4Z" fill="${D}"/><path d="M37,51.4L19,22H10.6L22,55Z" fill="${B}"/><circle cx="15" cy="32" r="1.8" fill="${X}"/>${ln('M31,56L26.6,66', X, 1.4)}<circle cx="25.6" cy="67.6" r="2.9" fill="${X}"/>`
        + `<rect x="107.6" y="29" width="5" height="12" fill="${D}"/><ellipse cx="110" cy="23" rx="9.4" ry="4" fill="${B}"/><rect x="108" y="26" width="4" height="3" fill="${Lo}"/>`
        + `<path d="M173,62L163,53.4L152,46L138,45L134,40.4H118L114,44L84,46L78,52L30,51L22,50.4V55.4L74,62L86,70L120,74H150L168,70Z" fill="${B}"/>${ln('M32,52.4L78,53.6', H, .8, .7)}${ln('M60,52v8M44,51.6v6', K, .4, .6)}`
        + `<path d="M112,60H156L162.6,66L158,71.4H112Z" fill="${D}"/>${ln('M126,60v11.4M142,60v11.4', K, .5)}${ln('M114,61.2H155', H, .7, .6)}`
        + `<path d="M82,48Q82,43 88,43H116Q120.6,43 120.6,48V57H87Q82,57 82,52Z" fill="${B}"/><rect x="81" y="45" width="8" height="8.6" rx="2.4" fill="${X}"/><ellipse cx="119.6" cy="49.6" rx="2" ry="4.2" fill="${X}"/>${ln('M90,44.4H115', H, .8, .7)}${ln('M100,43v14', K, .4, .6)}`
        + `<path d="M159.6,55L151.4,47.4L140,47V56Z" fill="${GL}"/><path d="M138,46L134.6,41.6H120V52H138Z" fill="${GL}"/>${ln('M150,48.6V55.6M129,41.6V52', K, .7)}${ln('M142,49L147,49.6M122,43.6L127,43.8', '#fff', .9, .7)}`
        + `<rect x="165" y="60.4" width="8.4" height="8" rx="2.2" fill="${D}"/><circle cx="170.6" cy="64.4" r="1.7" fill="${GL}" stroke-width=".3"/><rect x="163" y="55.6" width="5.4" height="4.2" rx="1.2" fill="${M}"/>`
        + `<rect x="132" y="75" width="12" height="4" rx="1" fill="${Lo}"/>${ln('M142,78.4L162,79.6', X, 1.7)}${ln('M124,72L130,84L137,73.4', X, 1.5)}<circle cx="130" cy="85.6" r="5.2" fill="${X}"/><circle cx="130" cy="85.6" r="2" fill="${M}" stroke-width=".3"/>`
        + `${ln('M103,62v6M114,62v7', X, 1.6)}<rect x="110" y="69" width="13" height="1.4" fill="${X}"/>${seq(2, i => `<rect x="108" y="${71 + i * 3.6}" width="19" height="2.8" rx="1.4" fill="#2a2e21"/><circle cx="126.4" cy="${72.4 + i * 3.6}" r="1.2" fill="#c9c6b2" stroke-width=".3"/>`)}<rect x="91" y="67" width="20" height="7" rx="3" fill="${D}"/><ellipse cx="110.4" cy="70.5" rx="1.3" ry="3" fill="${X}"/><path d="M96,60H121L119,64.6H98Z" fill="${D}"/>`
      ) + rotor(110, 29.4, 90, 1) + roundel(66, 56.6, 3.6) + `</g>`
      // ----- Ka-52 Alligator -----
      : `<g transform="rotate(2 100 56)">` + G(
        `<rect x="100.6" y="17" width="5" height="26" fill="${D}"/><rect x="98" y="28.6" width="10" height="3" rx="1" fill="${Lo}"/><rect x="98.6" y="15.6" width="9" height="3" rx="1" fill="${Lo}"/>`
        + `<path d="M54,50L31,21H18L24,50L30,58.6H36Z" fill="${B}"/>${ln('M24.6,25L31,55', K, .5)}${ln('M20,22.4H30', H, .8, .7)}`
        + `<path d="M177,60Q173,53 160,51L150,43H128L122,46H84L60,50H34V58.6L62,64L84,72L150,74.4Q170,72.4 177,62Z" fill="${B}"/><path d="M177,60Q173.6,54 165,52L166.4,71.4Q174,68.4 177,62Z" fill="#23272a"/>${ln('M36,51.4L84,47.4', H, .8, .7)}${ln('M70,49v15M110,56v17M128,58V73.6', K, .4, .6)}`
        + `<path d="M40,45.6H51L55,58.6H44Z" fill="${D}"/>`
        + `<path d="M84,45Q84,41 90,41H120Q125.4,41 125.4,46V54.6H84Z" fill="${B}"/><rect x="79.6" y="42.6" width="9" height="9" rx="2.4" fill="${X}"/><ellipse cx="123.6" cy="47.6" rx="2.4" ry="4.2" fill="${X}"/>${ln('M92,42.4H119', H, .8, .7)}`
        + `<path d="M161,52L150.6,44H131L126.6,54.6L161,56.6Z" fill="${GL}"/>${ln('M142,44L141,55.6M151,44.4L152.6,56', K, .8)}${ln('M133,46L139,46.2M155,49.6L158,52', '#fff', .9, .7)}`
        + `<circle cx="151" cy="76.4" r="4" fill="${D}"/><circle cx="152.6" cy="77" r="1.5" fill="${GL}" stroke-width=".3"/>`
        + `<rect x="128" y="64.6" width="15" height="5.4" rx="1.2" fill="${Lo}"/>${ln('M142,67.4H167', X, 1.9)}<rect x="165.6" y="66" width="4.6" height="2.8" fill="${X}"/>`
        + `${ln('M146,74L148.6,86', X, 1.4)}<circle cx="148.6" cy="87.4" r="3.6" fill="${X}"/>${ln('M100,72L95,86L110,73', X, 1.5)}<circle cx="95" cy="87.4" r="4.8" fill="${X}"/><circle cx="95" cy="87.4" r="1.8" fill="${M}" stroke-width=".3"/>`
        + `${ln('M103,63v6M116,63v9', X, 1.6)}${seq(2, i => `<rect x="111" y="${72.4 + i * 3.2}" width="22" height="2.6" rx=".6" fill="#22261d"/><rect x="131" y="${72.4 + i * 3.2}" width="2" height="2.6" fill="#b9b6a2" stroke-width=".3"/>`)}<path d="M95,67.6H118L123.6,71.4L118,75.2H95Q92.6,71.4 95,67.6Z" fill="${D}"/>${ln('M118,67.6v7.6', K, .5)}<rect x="90" y="58.6" width="34" height="4.8" rx="2.4" fill="${B}"/>`
      ) + rotor(103, 30, 86, 1) + rotor(103, 17, 90, -1) + roundel(33.6, 40, 4.4) + `</g>`,
    drone: () => lib
      // ----- MQ-9 Reaper -----
      ? G(
        `<path d="M107,54L96,54.6L141,26.6L146.4,27.4Z" fill="${M}"/><path d="M41,53L33,30.6H27.6L32.6,54Z" fill="${M}"/>`
        + `<path d="M44,60L34,75.6H28.6L36,60Z" fill="${D}"/>`
        + `<path d="M175,58Q175,50 160,46Q146,43 132,49L60,51L34,53L30,56L34,59L60,62L130,63.4Q150,66 164,64.4Q175,62.6 175,58Z" fill="${B}"/>${ln('M140,47.4Q137.6,56 142,64.6M112,50v13M84,50.6v11.6', K, .4, .7)}${ln('M62,52L132,50Q146,45 160,47.4', '#fff', .9, .8)}${ln('M36,58.6L60,61L130,62.6Q150,65 164,63.4', Lo, 1.2, .6)}`
        + `<path d="M62,51L70,46.6H80L85,50.4Z" fill="${D}"/><circle cx="160.6" cy="66.6" r="4.3" fill="${D}"/><circle cx="162.4" cy="67.6" r="1.7" fill="${GL}" stroke-width=".3"/>`
        + `<path d="M49,53L35,27.6H28.6L38.6,54Z" fill="${B}"/>`
        + `<path d="M30,53L24,56L30,59Z" fill="${X}"/><ellipse cx="25" cy="56" rx="2.2" ry="13.4" fill="#0c0d0a" fill-opacity=".2" stroke-opacity=".3"/>${ln('M25,44V68', X, 1)}`
        + `${ln('M82,68v4M70,76v3', X, 1.4)}<rect x="73" y="71.4" width="19" height="2.8" rx="1.4" fill="#3a3f3a"/><circle cx="91.4" cy="72.8" r="1.2" fill="#d8d5c2" stroke-width=".3"/><rect x="60" y="78.6" width="21" height="4.4" rx="2.2" fill="#56604a"/><path d="M60,78.6L56.6,76.4V85.2L60,83Z" fill="#3a4232"/>`
        + `<path d="M111,58L94,59.6L45,91.4L52,92.6Z" fill="${B}"/>${ln('M110,58.4L51.6,92', '#fff', .8, .8)}${ln('M64,80L70,83.6', K, .4, .7)}`
      ) + roundel(121, 56.4, 3.6)
      // ----- S-70 Okhotnik-B -----
      : ln('M78,23L10,18M48,88L0,92', '#fff', 1.4, .22) + `<ellipse cx="96" cy="100" rx="60" ry="4" fill="#000" opacity=".18"/>` + G(
        `<path d="M177,52L84,20L72,25L104,46L92,50V60L102,65L44,84L52,92Z" fill="${B}"/><path d="M177,52L92,55V60L102,65L44,84L52,92Z" fill="${Lo}" fill-opacity=".55"/>`
        + `<path d="M170,52Q140,43.4 104,48.6L94,55L104,60.6Q140,61 170,52Z" fill="${H}" fill-opacity=".5"/>${ln('M160,50Q132,45.6 106,50', '#fff', .8, .5)}`
        + `<path d="M149,48.6Q156,46.4 161,49.6L152,53.4Z" fill="${X}"/><rect x="88" y="51.6" width="6" height="7" fill="${X}"/><rect x="88.6" y="53" width="3" height="4.2" fill="#f0681c" opacity=".7" stroke="none"/>`
        + ln('M81,26.4L109,45.6M56,83.4L104,67.6M132,36.6L120,45M126,69.4L112,62.6M140,52L104,54.6', K, .45, .7) + ln('M175,51.6L85,20.6', '#fff', .7, .5)
      ) + `<g transform="translate(88 73) scale(1 .7)">${roundel(0, 0, 5)}</g>`
  };
  return `<svg viewBox="0 0 200 112" role="img" aria-label="${U[u].n}">${defs}${env}${T[u]()}</svg>`;
}

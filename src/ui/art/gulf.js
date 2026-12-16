// Gulf Compact unit portraits (mockup). art(u[, bg]) -> svg string, same frame as src/ui/unitart.js.
// inf: commando (desert multicam, high-cut helmet, MPT-76), tank: Altay, arty: T-300 Kasirga, heli: T129 ATAK, drone: Bayraktar TB2.
const MK = '#d9c23b', FID = 'gulf';
const NAME = { inf: 'Commando squad', tank: 'Altay', arty: 'T-300 Kasirga', heli: 'T129 ATAK', drone: 'Bayraktar TB2' };
// [highlight, mid, shadow, outline]
const SAND = ['#ead2a0', '#c2a46e', '#85693f', '#352818'];
// Altay: olive base for NATO three-tone
const OLV = ['#b3b27c', '#7a7c4c', '#46492b', '#181a0f'];
const PAL = { tank: OLV, arty: SAND, heli: ['#8e9487', '#5f6559', '#363b32', '#121511'], drone: ['#f2f4f5', '#c3c9ce', '#858e97', '#363c44'], inf: ['#d0bc8e', '#a8925f', '#6f5d3b', '#2b2316'] };
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const ln = (d, c, w = .6, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;

export function art(u, bg = true) {
  const id = FID + u, air = u === 'heli' || u === 'drone';
  const [H, M, Lo, K] = PAL[u];
  const sky = air ? ['#2a6496', '#86b8db', '#f2e4c4'] : ['#3b5068', '#a3aeae', '#f1d49b'];
  const gnd = ['#d6b679', '#86663a'];
  const lg = (k, s, x2 = 0, y2 = 1) => `<linearGradient id="${k}${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${s.map((c, i) => `<stop offset="${(i / (s.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  // dust/weathering streaks (vehicles) and desert multicam (uniform)
  const dust = `<pattern id="c${id}" patternUnits="userSpaceOnUse" width="40" height="26"><g opacity=".22"><path d="M0,3H18L16,5H0Z" fill="#fff4d6"/><path d="M22,12Q30,10 38,13Q32,16 24,15Z" fill="#5a4426"/><path d="M4,18Q12,16 18,19Q12,23 5,22Z" fill="#fff4d6"/><path d="M28,22H40V24H30Z" fill="#5a4426"/></g></pattern>`;
  const mc = `<pattern id="k${id}" patternUnits="userSpaceOnUse" width="16" height="13"><g stroke="none"><path d="M0,2Q4,0 7,3Q5,6 1,5Z" fill="#8a8659"/><path d="M8,6Q12,4 15,7Q13,10 9,9Z" fill="#7a5a38"/><path d="M3,9Q6,8 8,10Q6,12.6 3,11.6Z" fill="#e0d1a6"/><path d="M10,0Q13,0 14,2Q12,3.4 10,2Z" fill="#e0d1a6"/><path d="M12,10.4Q14.6,10 15,12Q13,13 12,12Z" fill="#4a3a27"/><path d="M5,5Q6.4,4.6 7,6Q5.6,7 5,6Z" fill="#4a3a27"/></g></pattern>`;
  const defs = `<defs>${lg('b', [H, M, M, Lo])}${lg('d', [M, Lo])}${lg('s', sky)}${lg('q', gnd)}${lg('g', ['#e4f3ff', '#6d93b3', '#1b2936'], 1, 1)}${dust}${mc}<pattern id="n${id}" patternUnits="userSpaceOnUse" width="54" height="30"><g stroke="none"><path d="M0,2Q12,-2 20,6Q26,14 14,18Q4,20 0,12Z" fill="#33401f" opacity=".85"/><path d="M24,16Q34,10 44,16Q52,22 44,28Q32,32 24,24Z" fill="#5b4630" opacity=".85"/><path d="M30,0H48Q50,6 40,8Q32,8 30,0Z" fill="#5b4630" opacity=".85"/><path d="M20,6Q24,10 22,16L24,24Q20,26 18,18Z" fill="#17170f" opacity=".8"/><path d="M44,16Q50,12 54,14V22Q50,20 44,16Z" fill="#33401f" opacity=".85"/><path d="M2,22Q10,20 14,26L12,30H0Z" fill="#5b4630" opacity=".85"/></g></pattern><radialGradient id="f${id}"><stop offset="0" stop-color="#fffbe0"/><stop offset=".35" stop-color="#ffc233"/><stop offset=".7" stop-color="#f0681c" stop-opacity=".7"/><stop offset="1" stop-color="#e0513b" stop-opacity="0"/></radialGradient></defs>`;
  const B = `url(#b${id})`, D = `url(#d${id})`, GL = `url(#g${id})`, FL = `url(#f${id})`, CM = `url(#c${id})`, MC = `url(#k${id})`, X = '#14150f';
  const N = (d, f = B) => `<path d="${d}" fill="${f}"/><path d="${d}" fill="url(#n${id})" opacity=".8" stroke="none"/><path d="${d}" fill="${CM}" stroke="none"/>`; // three-tone + dust
  const P = (d, f = B) => `<path d="${d}" fill="${f}"/><path d="${d}" fill="${CM}" stroke="none"/>`; // weathered panel
  const roundel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${MK}" stroke="#fff" stroke-width=".7"/><path d="M${x},${y - r * .58}L${x + r * .46},${y}L${x},${y + r * .58}L${x - r * .46},${y}Z" fill="#3a2f12"/>`;
  const shadow = (x, w) => `<ellipse cx="${x}" cy="99" rx="${w}" ry="4" fill="#000" opacity=".42"/>`;
  const smoke = (pts, c = '#f4efe2') => pts.map(([x, y, r, o]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`).join('');
  const flash = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${FL}"/>`;
  const tracks = (xa, xb, ya, r, ws, wy, wr) => {
    const d = `M${xa - r},${ya}A${r},${r} 0 0 1 ${xa},${ya - r}L${xb},${ya - r}A${r},${r} 0 0 1 ${xb + r},${ya}L${ws[ws.length - 1] + 4},98L${ws[0] - 4},98Z`;
    return `<path d="${d}" fill="#191a13" stroke="#0a0a07" stroke-width="2.2"/><path d="${d}" fill="none" stroke="#6a6c5a" stroke-width="1.5" stroke-dasharray="2 1.5"/>`
      + [[xa, 1], [xb, 0]].map(([x, s]) => `<circle cx="${x}" cy="${ya}" r="${r - 1.6}" fill="${Lo}" stroke="${X}" stroke-width="${s ? 1.4 : .7}" ${s ? 'stroke-dasharray="1.4 1.2"' : ''}/><circle cx="${x}" cy="${ya}" r="1.5" fill="${X}"/>`).join('')
      + ws.map(x => `<circle cx="${x}" cy="${wy}" r="${wr}" fill="#0d0e0a"/><circle cx="${x}" cy="${wy}" r="${wr - 1.5}" fill="${M}" stroke="${X}" stroke-width=".5"/><circle cx="${x}" cy="${wy}" r="${wr * .52}" fill="none" stroke="${Lo}" stroke-width="1" stroke-dasharray=".9 1.3"/><circle cx="${x}" cy="${wy}" r="1.5" fill="${Lo}" stroke="${X}" stroke-width=".4"/>`).join('');
  };
  const tyre = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#121310" stroke="#2c2d26" stroke-width="1.4" stroke-dasharray="1.6 1.2"/><circle cx="${x}" cy="${y}" r="${r * .56}" fill="${M}" stroke="${X}" stroke-width=".6"/><circle cx="${x}" cy="${y}" r="${r * .36}" fill="none" stroke="${Lo}" stroke-width="1" stroke-dasharray="1 1.3"/><circle cx="${x}" cy="${y}" r="${r * .16}" fill="${Lo}"/>`;
  const rotor = (x, y, rx, t) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="3.4" fill="#0c0d0a" opacity=".13"/><path d="M${x},${y - .9}L${x + rx},${y - 2.4 * t}v1.5L${x},${y + .9}L${x - rx},${y + 2.4 * t}v-1.5Z" fill="#15160f" opacity=".85"/><path d="M${x},${y}l${rx * .46},${4 * t}M${x},${y}l${-rx * .5},${-3.6 * t}" stroke="#15160f" stroke-width="1.1" opacity=".55"/>`;
  const G = s => `<g stroke="${K}" stroke-width=".7" stroke-linejoin="round" stroke-linecap="round">${s}</g>`;

  // ---------- environment: desert, dunes, heat haze ----------
  let env = '';
  if (bg) {
    env = `<rect width="200" height="112" fill="url(#s${id})"/>`;
    if (air) env += smoke([[36, 26, 10, .12], [54, 22, 14, .12], [160, 18, 12, .1], [40, 92, 18, .16], [156, 96, 22, .16]], '#fff')
      + `<path d="M0,102Q40,96 80,101T160,98T200,100V112H0Z" fill="#c9a66a" opacity=".75"/><path d="M0,107Q60,103 120,106T200,105V112H0Z" fill="#a8844e" opacity=".6"/>`;
    else env += `<ellipse cx="60" cy="90" rx="110" ry="28" fill="#fff4d0" opacity=".18"/><path d="M0,88Q30,78 60,86T120,80T200,84V112H0Z" fill="#b89462" opacity=".55"/><path d="M118,82L126,74L132,82ZM150,84L157,77L163,84Z" fill="#8f7550" opacity=".5"/>`
      + `<rect y="93" width="200" height="19" fill="url(#q${id})"/><path d="M0,93H200" stroke="#fff" stroke-width=".5" opacity=".25"/>${ln('M10,100Q40,98 70,101M120,104Q150,101 190,104', '#fff4d6', .8, .3)}`;
  }

  // ---------- commando ----------
  const soldier = () => {
    const gun = '#1d1e1b', gh = '#454841', fur = '#7a6646', skin = '#b88a62', glove = '#6b5a3e', vest = '#9a8358', vlo = '#6a5838';
    const veh = `<g fill="#6e5c40" opacity=".5"><path d="M128,93V77L133,66H176L184,74L197,77V93Z"/><path d="M152,66V60H164V66Z"/>${seq(2, i => `<circle cx="${144 + i * 38}" cy="93" r="8"/>`)}</g>`; // 4x4 MRAP
    const rifle = `<g fill="${gun}" stroke="#050505" stroke-width=".4"><path d="M94,41H110V46.6L100,48.6L94,47.2Z" fill="${fur}"/><path d="M94,41V47.2" stroke-width="1.6"/><rect x="110" y="40" width="23" height="7.2"/><path d="M122.4,47.2L121.4,60H128.8L129.8,47.2Z" fill="${fur}"/><path d="M114,47L112.6,55H117.4L118.4,47Z"/>`
      + `<rect x="133" y="40.2" width="29" height="6.2" rx=".8"/><rect x="162" y="42" width="10" height="2.2"/><rect x="171.4" y="41.2" width="7" height="3.8" rx=".6"/><rect x="113" y="33.4" width="14" height="5.4" rx="1.6" fill="#2b2c28"/><rect x="116.4" y="38.6" width="7" height="1.6"/><path d="M156,40.2V37.6h2V40.2Z"/></g>`
      + `<circle cx="127" cy="36.1" r="1.7" fill="${GL}"/>${ln(seq(5, i => `M${136 + i * 5},42.2h3M${136 + i * 5},44.4h3`), gh, .7)}${ln('M111,42H132', gh, .6)}`;
    const hd = 'M79.4,31.4Q77.6,15.4 94,14.6Q110,15 110.6,28.6L104,29.2L101.6,32.6H94Q92,28.8 88,28.6Q84,29.6 82.6,33.2Q80,33.6 79.4,31.4Z';
    const helm = `<path d="${hd}" fill="${B}"/><path d="${hd}" fill="${MC}" stroke="none"/>${ln('M83.4,25.6Q95,21.6 107,24.2', Lo, 2)}<rect x="77.4" y="21.6" width="5" height="8.4" rx="1.6" fill="${vlo}"/><rect x="88" y="16.6" width="9" height="4.4" rx="1" fill="${vlo}"/>`
      + `<path d="M104.6,19.6L110,19.2L111,24.6L105.6,25.4Z" fill="${X}"/><ellipse cx="89" cy="33.2" rx="4.4" ry="5.4" fill="#2b2a24"/><ellipse cx="89" cy="33.2" rx="2.2" ry="3" fill="#3f3c33" stroke-width=".4"/>${ln('M92,36.6Q97,41 103,41.4', X, 1)}`
      + `<path d="M100.5,31.8H109.6L110,35.6L103,37Z" fill="#2a2620" stroke-width=".4"/>`;
    const camoBody = d => `<path d="${d}" fill="${B}"/><path d="${d}" fill="${MC}" stroke="none"/>`;
    const arm = (d, f) => `<path d="${d}" fill="none" stroke="${K}" stroke-width="${f + 1.4}"/><path d="${d}" fill="none" stroke="${M}" stroke-width="${f}"/><path d="${d}" fill="none" stroke="${MC}" stroke-width="${f}"/>`;
    return veh + shadow(90, 40) + G(
      `<path d="M63,60Q57.5,63 58,76L60,112H77V58Z" fill="${vlo}"/><rect x="60" y="62" width="15" height="11" rx="3" fill="${vest}"/>${ln('M66,58L62,22', X, .7)}`
      + camoBody('M69,112L72,63Q78,52.5 92,51L104,54Q112.5,60 110.5,76L108.5,112Z')
      + arm('M104,60L126,57L145,47.5', 9) + `<circle cx="146" cy="47.6" r="4.8" fill="${glove}"/>`
      + `<path d="M89,43H100V55H89Z" fill="${skin}" stroke="none"/><path d="M96,30H108.6L111.4,37.4L108.8,39.6L109.2,44L105,48.8L94,47.4L91,38Z" fill="${skin}"/>`
      + `<path d="M91,40Q93,47 100,48.6L105,48.8L102,52H90Z" fill="#c9b48a"/>` // shemagh
      + helm
      + `<path d="M75,61Q84,54 96,55.6L106.4,60L109.6,99H73Z" fill="${vest}"/>${ln('M76,66H107M75.4,71H108M75,76H108.4', vlo, .8)}`
      + seq(3, i => `<rect x="${79 + i * 10}" y="81" width="8.4" height="16" rx="1.2" fill="${vlo}"/>`) + `<rect x="95" y="62.6" width="9" height="13" rx="1" fill="${vlo}"/>${ln('M99.4,62.6v-4', X, .8)}`
    ) + rifle + G(
      arm('M83,63L95,85L114.6,56', 11) + `<circle cx="115.4" cy="53.6" r="5.2" fill="${glove}"/>`
    ) + roundel(86.5, 68.6, 4.2);
  };

  const T = {
    inf: soldier,
    // ----- Altay: tall arrowhead turret front, long bustle + basket, tall panoramic sight, 7 road wheels, short skirts, NATO three-tone -----
    tank: () => smoke([[10, 95, 9, .3], [1, 90, 8, .22], [20, 97, 6, .3]], '#e9d6a6') + shadow(86, 80) + tracks(20, 142, 86, 6, [32, 48, 64, 80, 96, 112, 128], 91.4, 6) + G(
      seq(3, i => `<circle cx="${40 + i * 32}" cy="81" r="1.7" fill="${Lo}"/>`)
      // hull + short skirts (upper run and rollers stay visible)
      + N('M14,69.6H128L151,78L147,84H18L14,78Z') + `<rect x="9" y="70.6" width="6" height="8.4" rx="1" fill="${D}"/>${ln('M10,73H14M10,75H14M10,77H14', X, .5)}`
      + N('M24,70.4H127L146.6,78L145.6,79.8H25Z') + ln('M68,70.4V79.8M86,70.4V79.8M104,70.4V79.8M118,70.4V79.8', K, .5, .8) + ln('M26,71.6H126', H, .8, .7)
      + `<circle cx="146" cy="75.6" r="1.3" fill="#fff6c8" stroke-width=".4"/>`
      // bustle basket
      + `<path d="M11,49H23V63H12Z" fill="${Lo}" fill-opacity=".75"/>${ln('M11,53.6H23M11,58.2H23M15,49V63M19,49V63', X, .5, .9)}`
      // gun: L/55 with thermal sleeve, fume extractor, muzzle reference
      + `<rect x="124" y="54.6" width="72" height="3.4" fill="${B}"/><rect x="152" y="53.4" width="14" height="5.8" rx="2" fill="${B}"/><rect x="190.4" y="54" width="5.6" height="4.6" rx=".6" fill="${M}"/>${ln('M140,54.6v3.4M176,54.6v3.4', K, .5)}${ln('M128,57.6H189', Lo, .7, .7)}<rect x="193" y="50.6" width="2.6" height="3.2" fill="${D}"/>`
      // turret: tall, long bustle, pointed arrowhead front
      + `<rect x="28" y="62" width="90" height="8" fill="${Lo}"/>` + N('M22,47L30,44.6H112L140,57.2L122,68.6H62L56,66H24L22,64Z')
      + `<path d="M112,44.6L140,57.2H110Z" fill="${H}" fill-opacity=".5" stroke="none"/><path d="M110,57.2H140L122,68.6H110Z" fill="${Lo}" fill-opacity=".45" stroke="none"/>`
      + ln('M26,57.2H140', K, .55, .8) + ln('M31,46H111', H, .9, .8) + ln('M62,44.6V68.6M40,45V65.4', K, .5, .7) + `<rect x="66" y="58.6" width="16" height="6" rx="1" fill="${D}"/>`
      + seq(3, i => `<circle cx="${100 + i * 3}" cy="${53 - i * .4}" r="1.15" fill="${X}" stroke="none"/>`)
      // tall panoramic commander sight, gunner sight, RCWS, antennas
      + `<path d="M94.6,44.6V34.6H99.6V44.6Z" fill="${D}"/><path d="M89.4,27.6H104.4L105.6,34.8H89Z" fill="${B}"/><path d="M89.4,27.6H104.4L104.8,29.4H89.2Z" fill="${H}" stroke="none" fill-opacity=".7"/><rect x="100.6" y="29.8" width="4" height="3.8" fill="${GL}" stroke-width=".3"/>`
      + `<path d="M106,40.6H115L116.6,44.6H106Z" fill="${D}"/><rect x="112.4" y="41.4" width="3" height="2.6" fill="${GL}" stroke-width=".3"/>`
      + `<path d="M64,39.6H77V44.6H64Z" fill="${M}"/><rect x="66" y="36" width="8" height="3.8" rx=".8" fill="${Lo}"/>${ln('M74,37.6H87', X, 1.2)}${ln('M30,45L26,20M36,44.8L34.6,27', X, .5)}`
    ) + roundel(52, 56.4, 4.2),
    // ----- T-300 Kasirga -----
    arty: () => shadow(100, 88) + G(
      `<rect x="28" y="72" width="150" height="7" fill="${D}"/><rect x="104" y="62" width="30" height="14" rx="1.4" fill="${B}"/>${ln('M108,65h22M108,68h22M108,71h22M119,62v14', K, .5)}<path d="M28,72L30,90H34L35,72Z" fill="${X}"/>${ln('M94,72L101,45M86,72L95,47', X, 2.2)}<path d="M33,72L38.4,59.6H48L54,72Z" fill="${D}"/>`
      + `<path d="M138,80V52L143,46H170L178,56L180,80Z" fill="${B}"/>${ln('M143,47.4H169', H, .9, .8)}<path d="M163.6,48.4H168.6L176.4,57.4V63H163.6Z" fill="${GL}"/><rect x="145" y="49.6" width="15" height="9" rx=".8" fill="${GL}"/>${ln('M162,47V79M145,62H160', K, .5)}${ln('M178,66H180M178,69H180M178,72H180', K, .7)}<rect x="176" y="75" width="7" height="5" rx="1" fill="${Lo}"/><rect x="171" y="64.6" width="5" height="3" rx="1" fill="#f1e6b0" stroke-width=".4"/>${ln('M178,53L183,51.6V59', X, .8)}<path d="M128.4,80A11.6,11.6 0 0 1 151.6,80ZM150.4,80A11.6,11.6 0 0 1 173.6,80Z" fill="${X}"/>${ln('M142,46L140,24', X, .5)}`
    ) + `<g transform="rotate(-16 40 66)">${smoke([[34, 50, 8, .5], [20, 52, 11, .4], [2, 55, 14, .28], [-18, 58, 17, .18]])}${flash(36, 49, 10)}`
      + G(`<rect x="38" y="60" width="98" height="5" fill="${D}"/>` + seq(2, i => `<rect x="40" y="${42 + i * 9}" width="96" height="9" rx="4.4" fill="${B}"/><ellipse cx="135.4" cy="${46.5 + i * 9}" rx="2" ry="3.8" fill="${X}"/>`) + seq(4, i => `<rect x="${50 + i * 22}" y="41" width="5" height="20" rx="1" fill="${Lo}"/>`) + ln('M44,43.6H132', H, .9, .7) + `<circle cx="44" cy="63" r="3" fill="${Lo}"/>`)
      + `<path d="M138,46.5L158,44.4V48.6Z" fill="#fff3c2" opacity=".85"/>${flash(142, 46.5, 11)}${smoke([[148, 46.5, 4, .5], [154, 46.5, 3, .4]])}<g stroke="${K}" stroke-width=".5"><path d="M158,43.6H178L185,46.5L178,49.4H158Z" fill="#e4e0d2"/><path d="M158,43.6L154.6,40.6V52.4L158,49.4Z" fill="${Lo}"/></g></g>`
      + [52, 74, 140, 162].map(x => tyre(x, 88, 10)).join('') + roundel(152, 70, 4),
    // ----- T129 ATAK -----
    heli: () => `<g transform="rotate(3 100 56)">` + G(
      `<circle cx="19" cy="34" r="9.6" fill="#0c0d0a" fill-opacity=".1" stroke-opacity=".25"/>${ln('M12,27L26,41', X, 1.8)}`
      + `<path d="M36,52.6L25,25H17L23,55.6Z" fill="${B}"/><circle cx="19" cy="34" r="1.8" fill="${X}"/>`
      + `<path d="M36,57.6L52,56.4L53,59.4L37,60.6Z" fill="${D}"/><rect x="35" y="53.6" width="3" height="9" rx="1" fill="${B}"/>${ln('M30,56L33,63', X, 1.2)}<circle cx="33.6" cy="64.6" r="2.4" fill="${X}"/>`
      + `<rect x="103" y="27" width="5" height="13" fill="${D}"/><ellipse cx="105.4" cy="25.6" rx="7" ry="2.6" fill="${M}"/>`
      + `<path d="M180,62L172,55L160,50.6L142,49L122,46.4L88,46L80,50L32,51.6L26,52V56.4L76,60L90,67L118,70L156,70Q174,68 180,64Z" fill="${B}"/>${ln('M34,53L78,53.2', H, .8, .7)}${ln('M52,52v6M64,52v7', K, .4, .6)}`
      + `<path d="M84,45.6Q85,39.6 92,39.4H118Q123.4,39.6 124.4,46H84Z" fill="${B}"/><path d="M84,40.6L77,37.4L78.6,45.4H85Z" fill="${X}"/>${ln('M92,40.8H117', H, .8, .7)}${ln('M96,43h8M108,43h8', K, .5, .6)}`
      + `<path d="M121,46.4L126.4,37.4H141L148,49.6Z" fill="${GL}"/><path d="M148,49.6L152,44H161.6L172,55.4L160,52.4Z" fill="${GL}"/>${ln('M134,37.4V48.4M157,44L156,52', K, .8)}${ln('M129,40L135,40.2M154,45.6L159,46.6', '#fff', .9, .7)}`
      + `<circle cx="180.6" cy="61" r="3.6" fill="${D}"/><circle cx="182" cy="61" r="1.6" fill="${GL}" stroke-width=".3"/>`
      + `<path d="M100,61.4L126,60.6L127.6,64.4L100,66Z" fill="${D}"/>${ln('M106,65.6V68.6M120,64.4V68', X, 1.4)}<rect x="96" y="68.4" width="18" height="7.4" rx="3.4" fill="#2c3026"/><ellipse cx="113.6" cy="72.1" rx="1.3" ry="3.4" fill="${X}"/>${seq(2, i => `<rect x="${114}" y="${67.6 + i * 3.4}" width="20" height="2.8" rx="1.4" fill="#3a3f33"/><path d="M134,${67.6 + i * 3.4}h1.8l1.6,1.4l-1.6,1.4h-1.8Z" fill="#d6d1b8" stroke-width=".3"/>`)}`
      + `<circle cx="164" cy="71.6" r="3.4" fill="${D}"/>${ln('M166,72.6H178M166,74.2H177', X, 1.1)}`
      + `${ln('M136,69.6L139,84M136,69.6L128,82', X, 1.5)}<circle cx="139" cy="86" r="4.4" fill="${X}"/><circle cx="139" cy="86" r="1.6" fill="${M}" stroke-width=".3"/>`
    ) + rotor(105.4, 27, 92, 1) + roundel(62, 55, 3.6) + `</g>`,
    // ----- Bayraktar TB2 -----
    drone: () => G(
      `<path d="M124,50L112,51L163,19.4L168,19.8Z" fill="${M}"/><path d="M82,42.4H126V44.8H82Z" fill="${M}"/><path d="M82,42.4L76,42.6L80,51.6L85,51Z" fill="${M}"/>`
      + `<path d="M172,57Q172,50 160,48L136,47.4L78,50L62,53.6V58.6L78,61L136,62.6Q158,63.6 166,62Q172,61 172,57Z" fill="${B}"/>${ln('M80,51L136,48.4Q154,47.6 162,49.4', '#fff', .9, .8)}${ln('M64,58L78,60.2L136,61.8Q156,62.8 166,61.2', Lo, 1.1, .6)}${ln('M150,48.6Q147,55 150,62.4M110,48.6V62M90,50v11.2', K, .4, .7)}`
      + `<path d="M62,54L58,56.1L62,58.2Z" fill="${X}"/><ellipse cx="57" cy="56.1" rx="2" ry="11" fill="#0c0d0a" fill-opacity=".2" stroke-opacity=".3"/>${ln('M57,45.6v21', X, 1)}`
      + `${ln('M158,62.6V70M112,61.4L106,71M112,61.4L118,71', X, 1.2)}<circle cx="158" cy="71.4" r="2" fill="${X}"/><circle cx="105.6" cy="72.4" r="2.2" fill="${X}"/><circle cx="118.4" cy="72.4" r="2.2" fill="${X}"/>`
      + `<circle cx="146" cy="65.6" r="3.6" fill="${D}"/><circle cx="147.4" cy="66.4" r="1.4" fill="${GL}" stroke-width=".3"/>`
      + `<path d="M126,57.6L113,59L54,96.6L60,97.4Z" fill="${B}"/>${ln('M125.6,57.8L60,97.2', '#fff', .8, .8)}`
      + `<path d="M72,66H110V68.6H72Z" fill="${B}"/><path d="M73,66.4L66,66.6L60,77L66,76.6Z" fill="${B}"/>${ln('M73,66.4H109', '#fff', .6, .7)}`
      + `${ln('M92,77V80', X, 1)}<path d="M84,80.2H98L101,81.6L98,83H84L82,81.6Z" fill="#5d6458"/><path d="M84,80.2L82,78.6V84.6L84,83Z" fill="#454b42"/>`
    ) + roundel(130, 55.4, 3.4)
  };
  return `<svg viewBox="0 0 200 112" role="img" aria-label="${NAME[u]}">${defs}${env}${T[u]()}</svg>`;
}

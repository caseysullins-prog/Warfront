// Euro Accord unit portraits (mockup). art(u[, bg]) -> svg string, same frame as src/ui/unitart.js.
// inf: Panzergrenadier (Flecktarn, G36, Gefechtshelm), tank: Leopard 2A7, arty: M270 MARS II, heli: Tiger UHT, drone: Eurodrone.
const MK = '#9a7ae0', FID = 'euro';
const NAME = { inf: 'Panzergrenadier squad', tank: 'Leopard 2A7', arty: 'MARS II', heli: 'Tiger UHT', drone: 'Eurodrone' };
// [highlight, mid, shadow, outline]
const NATO = ['#8c9468', '#58623e', '#313823', '#11150b'];
const PAL = { tank: NATO, arty: NATO, heli: ['#7f8669', '#515843', '#2c3125', '#0f120c'], drone: ['#e9ecee', '#b4bcc3', '#79838d', '#323840'], inf: ['#9aa274', '#6c7650', '#414a2e', '#171b10'] };
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const ln = (d, c, w = .6, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;

export function art(u, bg = true) {
  const id = FID + u, air = u === 'heli' || u === 'drone';
  const [H, M, Lo, K] = PAL[u];
  const sky = air ? ['#33506b', '#8ea6ba', '#e3e8e6'] : ['#28323c', '#7a8a92', '#d3d6c8'];
  const gnd = ['#66713f', '#2a311c'];
  const lg = (k, s, x2 = 0, y2 = 1) => `<linearGradient id="${k}${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${s.map((c, i) => `<stop offset="${(i / (s.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  // NATO three-tone blotches (vehicles) and Flecktarn dots (uniform)
  const camo = `<pattern id="c${id}" patternUnits="userSpaceOnUse" width="46" height="30"><g opacity=".72"><path d="M0,4Q8,0 14,5T26,6Q24,12 14,12T0,10Z" fill="#5d4a31"/><path d="M28,14Q36,10 44,15Q43,22 34,22Q26,22 28,14Z" fill="#1b1d15"/><path d="M5,19Q14,14 22,19Q20,28 10,27Q2,26 5,19Z" fill="#1b1d15"/><path d="M30,0Q40,-2 46,2V8Q38,9 32,7Z" fill="#5d4a31"/><path d="M18,23Q26,21 30,26Q28,31 20,30Z" fill="#5d4a31"/></g></pattern>`;
  const fleck = `<pattern id="k${id}" patternUnits="userSpaceOnUse" width="11" height="9">${[[1.5, 1.5, 1.4, '#2f3a22'], [6, 2.4, 1.2, '#4b3a26'], [9.5, 5.6, 1.3, '#151810'], [3.6, 6.4, 1.4, '#3f4a2a'], [7.4, 7.6, .9, '#5b4630'], [4.2, 3.8, .8, '#171a11'], [.6, 6, .8, '#4b3a26'], [9, .6, .9, '#2f3a22']].map(([x, y, r, c]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('')}</pattern>`;
  const defs = `<defs>${lg('b', [H, M, M, Lo])}${lg('d', [M, Lo])}${lg('s', sky)}${lg('q', gnd)}${lg('g', ['#e4f3ff', '#6d93b3', '#1b2936'], 1, 1)}${camo}${fleck}<radialGradient id="f${id}"><stop offset="0" stop-color="#fffbe0"/><stop offset=".35" stop-color="#ffc233"/><stop offset=".7" stop-color="#f0681c" stop-opacity=".7"/><stop offset="1" stop-color="#e0513b" stop-opacity="0"/></radialGradient></defs>`;
  const B = `url(#b${id})`, D = `url(#d${id})`, GL = `url(#g${id})`, FL = `url(#f${id})`, CM = `url(#c${id})`, FT = `url(#k${id})`, X = '#14150f';
  const P = (d, f = B) => `<path d="${d}" fill="${f}"/><path d="${d}" fill="${CM}" stroke="none"/>`; // camo-painted panel
  const roundel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${MK}" stroke="#fff" stroke-width=".7"/><path d="M${x - r * .5},${y + r * .28}L${x},${y - r * .3}L${x + r * .5},${y + r * .28}" fill="none" stroke="#fff" stroke-width="${r * .3}" stroke-linejoin="miter"/>`;
  const shadow = (x, w) => `<ellipse cx="${x}" cy="99" rx="${w}" ry="4" fill="#000" opacity=".42"/>`;
  const smoke = (pts, c = '#f4efe2') => pts.map(([x, y, r, o]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`).join('');
  const flash = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${FL}"/>`;
  const tracks = (xa, xb, ya, r, ws, wy, wr) => {
    const d = `M${xa - r},${ya}A${r},${r} 0 0 1 ${xa},${ya - r}L${xb},${ya - r}A${r},${r} 0 0 1 ${xb + r},${ya}L${ws[ws.length - 1] + 4},98L${ws[0] - 4},98Z`;
    return `<path d="${d}" fill="#191a13" stroke="#0a0a07" stroke-width="2.2"/><path d="${d}" fill="none" stroke="#6a6c5a" stroke-width="1.5" stroke-dasharray="2 1.5"/>`
      + [[xa, 1], [xb, 0]].map(([x, s]) => `<circle cx="${x}" cy="${ya}" r="${r - 1.6}" fill="${Lo}" stroke="${X}" stroke-width="${s ? 1.4 : .7}" ${s ? 'stroke-dasharray="1.4 1.2"' : ''}/><circle cx="${x}" cy="${ya}" r="1.5" fill="${X}"/>`).join('')
      + ws.map(x => `<circle cx="${x}" cy="${wy}" r="${wr}" fill="#0d0e0a"/><circle cx="${x}" cy="${wy}" r="${wr - 1.5}" fill="${M}" stroke="${X}" stroke-width=".5"/><circle cx="${x}" cy="${wy}" r="${wr * .52}" fill="none" stroke="${Lo}" stroke-width="1" stroke-dasharray=".9 1.3"/><circle cx="${x}" cy="${wy}" r="1.5" fill="${Lo}" stroke="${X}" stroke-width=".4"/>`).join('');
  };
  const rotor = (x, y, rx, t) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="3.4" fill="#0c0d0a" opacity=".13"/><path d="M${x},${y - .9}L${x + rx},${y - 2.4 * t}v1.5L${x},${y + .9}L${x - rx},${y + 2.4 * t}v-1.5Z" fill="#15160f" opacity=".85"/><path d="M${x},${y}l${rx * .46},${4 * t}M${x},${y}l${-rx * .5},${-3.6 * t}" stroke="#15160f" stroke-width="1.1" opacity=".55"/>`;
  const G = s => `<g stroke="${K}" stroke-width=".7" stroke-linejoin="round" stroke-linecap="round">${s}</g>`;

  // ---------- environment: overcast central Europe, treeline ----------
  let env = '';
  if (bg) {
    env = `<rect width="200" height="112" fill="url(#s${id})"/>`;
    if (air) env += smoke([[30, 20, 14, .16], [52, 16, 18, .14], [78, 22, 12, .12], [150, 14, 16, .14], [176, 20, 12, .12], [40, 90, 18, .18], [150, 96, 22, .18]], '#fff')
      + `<path d="M0,103L40,99L80,102L120,98L160,101L200,99V112H0Z" fill="#4b5a3a" opacity=".7"/><path d="M0,107L60,104L130,106L200,104V112H0Z" fill="#7a7a4a" opacity=".5"/>`;
    else env += `<ellipse cx="120" cy="90" rx="110" ry="26" fill="#fff" opacity=".1"/><path d="M0,88L30,82L60,85L100,79L140,84L170,80L200,83V112H0Z" fill="#59665e" opacity=".45"/>`
      + seq(23, i => `<circle cx="${i * 9.2}" cy="${88 + (i * 7 % 5) * .6}" r="${5 + (i * 3 % 4)}" fill="#25331f" opacity=".8"/>`)
      + `<rect y="93" width="200" height="19" fill="url(#q${id})"/><path d="M0,93H200" stroke="#fff" stroke-width=".5" opacity=".2"/>`;
  }

  // ---------- Panzergrenadier ----------
  const soldier = () => {
    const gun = '#24262a', gh = '#4a4d52', skin = '#d0a582', glove = '#2a2c24', vest = '#5d6444', vlo = '#3c4229';
    const veh = `<g fill="#34423c" opacity=".55"><path d="M126,93V80L132,75.6H190L198,80V93Z"/><path d="M152,75.6V69.4H174L177,72.6V75.6Z"/><path d="M175,70.4H195v1.6H175Z"/></g>`; // Puma IFV
    const rifle = `<g fill="${gun}" stroke="#050505" stroke-width=".4"><path d="M94,41.6H111V47L100,49.4L94,48Z"/><path d="M98,43.4H107.6V45.4L100,46.8Z" fill="${vlo}"/>`
      + `<rect x="110" y="39.8" width="31" height="7.2" rx=".6"/><path d="M113.6,46.8L112.4,53.4H117.4L118.4,46.8Z"/><path d="M123.4,47L121.4,57.6Q122,60.6 125,60.6L130,59.8L130.4,47Z" fill="#4c4434" fill-opacity=".9"/>`
      + `<path d="M111.4,40L113,33.8H134.6L136.6,40Z"/><path d="M117.6,38.4H131.6V36H117.6Z" fill="${vlo}"/><rect x="141" y="40.2" width="20" height="6.6" rx="1.2" fill="#2e3034"/><rect x="161" y="42.2" width="11" height="2"/><rect x="171.6" y="41.4" width="6" height="3.4" rx=".6"/></g>`
      + `<circle cx="113.4" cy="36.4" r="1.6" fill="${GL}"/>${ln('M144,42.4v2.8M147.4,42.4v2.8M150.8,42.4v2.8M154.2,42.4v2.8', '#55585e', .8)}${ln('M124,49.6L122.6,57M126.4,49.6l-.8,8', '#8a7d5e', .5, .7)}`;
    const helm = `<path d="M79,33Q77,15.5 94,14.6Q110,15 110.5,30L98.5,30.6L96.5,36.4L84,37.2Q80,36.4 79,33Z" fill="${B}"/><path d="M79,33Q77,15.5 94,14.6Q110,15 110.5,30L98.5,30.6L96.5,36.4L84,37.2Q80,36.4 79,33Z" fill="${FT}" stroke="none"/>`
      + `<path d="M80.4,26.6Q95,21 110.4,25.4V28.4Q95,24.4 80.2,30Z" fill="#2a2f1f"/><rect x="99" y="21" width="10" height="4.6" rx="2" fill="#1a1c18"/><rect x="100.4" y="21.8" width="7.2" height="2.8" rx="1.2" fill="#8a6a2a" opacity=".85" stroke="none"/>`
      + `${ln('M85,36.8Q90,45 103,47', '#2a2c22', 1)}<path d="M100.5,31.8H109.6L110,35.6L103,37Z" fill="#2a2c24" stroke-width=".4"/>`;
    const camoBody = d => `<path d="${d}" fill="${B}"/><path d="${d}" fill="${FT}" stroke="none"/>`;
    const arm = (d, f) => `<path d="${d}" fill="none" stroke="${K}" stroke-width="${f + 1.4}"/><path d="${d}" fill="none" stroke="${M}" stroke-width="${f}"/><path d="${d}" fill="none" stroke="${FT}" stroke-width="${f}"/>`;
    return veh + shadow(90, 40) + G(
      `<path d="M63,60Q57.5,63 58,76L60,112H77V58Z" fill="${vlo}"/><rect x="60" y="64" width="15" height="10" rx="3" fill="#2e3322"/>${ln('M64,58L61,30', X, .7)}`
      + camoBody('M69,112L72,63Q78,52.5 92,51L104,54Q112.5,60 110.5,76L108.5,112Z')
      + arm('M104,60L126,57L145,47.5', 9) + `<circle cx="146" cy="47.6" r="4.8" fill="${glove}"/>`
      + `<path d="M89,43H100V55H89Z" fill="${skin}" stroke="none"/><path d="M96,30H108.6L111.4,37.4L108.8,39.6L109.2,44L105,48.8L94,47.4L91,38Z" fill="${skin}"/>`
      + helm
      + `<path d="M75,61Q84,54 96,55.6L106.4,60L109.6,99H73Z" fill="${vest}"/>${ln('M76,66H107M75.4,71H108', vlo, .8)}`
      + seq(3, i => `<rect x="${78 + i * 10.4}" y="80" width="9" height="17" rx="1.4" fill="${vlo}"/><rect x="${78 + i * 10.4}" y="80" width="9" height="4" rx="1" fill="${vest}"/>`) + `<rect x="94" y="64" width="10" height="9" rx="1.2" fill="${vlo}"/>`
    ) + rifle + G(
      arm('M83,63L95,85L114.6,56', 11) + `<circle cx="115.4" cy="53.6" r="5.2" fill="${glove}"/>`
    ) + roundel(86.5, 68.6, 4.2);
  };

  const T = {
    inf: soldier,
    // ----- Leopard 2A7 -----
    tank: () => smoke([[10, 80, 8, .2], [2, 73, 9, .14], [17, 86, 5, .2]], '#cfd2c4') + shadow(88, 80) + tracks(22, 148, 86, 6, [34, 50, 66, 82, 98, 114, 130], 91.6, 5.7) + G(
      P('M15,71.4L130,70.6L155,78.6L152,86.2H20L15,80Z') + `<rect x="12" y="73" width="5" height="9" rx="1" fill="${D}"/>${ln('M131,71.4L153,78.4', H, .9, .7)}`
      + P('M28,72.4H110V86.4H30Z') + ln(seq(5, i => `M${44 + i * 16},72.4V86.4`), K, .5, .8) + ln('M29,84.8H110', Lo, 1.2, .6) + ln('M30,74H110', H, .8, .7)
      + P('M110,71.4H138L150,78.6L147,87H110Z', D) + ln('M124,71.4V87M136,71.6L138,87', K, .5) + seq(4, i => `<circle cx="${114 + i * 9}" cy="74" r=".7" fill="${X}" stroke="none"/>`)
      + `<path d="M33,54.6H48V67.6H33Z" fill="${Lo}" fill-opacity=".55"/>${ln('M33,59H48M33,63.2H48M38,54.6v13M43,54.6v13', K, .5)}<rect x="35" y="57" width="10" height="7" rx="1" fill="#6b6650"/>`
      + `<rect x="50" y="64" width="62" height="7.4" fill="${Lo}"/>` + P('M47,56.6L51,53.2H104L112,55.4V70H58L47,67.2Z') + ln('M52,54.6H103', H, .9, .8) + ln('M60,70V58.6H110M84,58.6V70', K, .5, .7) + seq(4, i => `<circle cx="${54 + i * 2.8}" cy="61.4" r="1.2" fill="${X}" stroke="none"/>`)
      + `<rect x="114" y="62.4" width="82" height="3.3" fill="${B}"/><rect x="148" y="61.4" width="14" height="5.3" rx="1.8" fill="${B}"/><rect x="191.6" y="61.8" width="5" height="4.5" rx=".6" fill="${M}"/><rect x="188.6" y="59.6" width="3" height="2.4" fill="${Lo}"/>${ln('M130,62.4v3.3M140,62.4v3.3M172,62.4v3.3M182,62.4v3.3', K, .5)}${ln('M118,65.3H190', Lo, .7, .7)}`
      + P('M102,53.2L140,63.8L137.6,66.6L113,70H104Z') + ln('M103,54L139,64', H, 1, .8) + ln('M113,70L112,55.6', K, .5)
      + `<rect x="92" y="48.6" width="10" height="5" rx=".8" fill="${D}"/><rect x="99.4" y="49.4" width="2.6" height="3.2" fill="${GL}" stroke-width=".3"/>`
      + `<rect x="77" y="46" width="3" height="7.4" fill="${Lo}"/><rect x="73.6" y="41.6" width="10" height="5" rx="1" fill="${M}"/><rect x="80.6" y="42.4" width="3" height="3.4" fill="${GL}" stroke-width=".3"/>`
      + `<rect x="58" y="49.6" width="12" height="3.8" rx="1" fill="${M}"/><rect x="61" y="46.4" width="6" height="3.6" rx=".8" fill="${Lo}"/>${ln('M66,47.6H80', X, 1.2)}${ln('M50,54L46,28M55,53.6L53.4,34', X, .5)}`
    ) + roundel(88, 63.8, 4.2),
    // ----- M270 MARS II -----
    arty: () => shadow(100, 84) + tracks(30, 162, 84, 6.6, [44, 64, 84, 104, 124, 144], 90.6, 6.6) + G(
      P('M24,68H162L172,76L168,86H28L24,80Z') + ln('M26,69.6H160', H, .9, .7) + ln('M28,84.4H166', Lo, 1.2, .6) + ln('M60,68v16M92,68v16M124,68v16', K, .5, .7)
      + `<rect x="34" y="71" width="20" height="8" rx="1" fill="${D}"/>${ln('M96,68L110,41.6M104,68L116.6,39.6', X, 2.2)}<path d="M37,68L41.6,59.6H48.4L53,68Z" fill="${D}"/>`
      + P('M126,70V48.6L131,44H161L172,56.6L174,70Z') + ln('M131,45.4H160', H, .9, .8)
      + `<path d="M161.4,46.6L170.6,57V61H161.4Z" fill="${GL}"/>${ln('M161.4,49.6h3M161.4,52.6h5.6M161.4,55.6h8.2M161.4,58.6h9.2', K, .9)}`
      + `<rect x="133" y="48.6" width="11" height="7" fill="${GL}"/><rect x="146.6" y="48.6" width="11" height="7" fill="${GL}"/>${ln('M133,51h11M133,53.4h11M146.6,51h11M146.6,53.4h11', K, .8)}`
      + `${ln('M145,58V69.6M130,60H143', K, .5)}<rect x="139" y="41" width="12" height="3" rx="1" fill="${M}"/>${ln('M129,44.6L126.4,22', X, .5)}`
    ) + `<g transform="rotate(-18 40 66)">${smoke([[34, 50, 7, .5], [22, 52, 10, .4], [6, 55, 13, .3], [-14, 58, 16, .2]])}${flash(36, 48, 9)}`
      + G(`<rect x="38" y="59.6" width="90" height="5" fill="${D}"/>` + P('M40,35H126V60H40Z') + `<rect x="122.4" y="35" width="3.6" height="25" fill="${Lo}"/><rect x="40" y="35" width="3" height="25" fill="${Lo}"/>${ln('M44,36.8H122', H, .9, .8)}${ln(seq(6, i => `M${54 + i * 11},35v25`) + 'M43,47.5H122.4', K, .5)}${ln('M44,58.4H122', Lo, 1.2, .6)}<circle cx="46" cy="63" r="3" fill="${Lo}"/>`)
      + `<path d="M127,41.4L148,39.8V43Z" fill="#fff3c2" opacity=".85"/>${flash(130, 41.4, 9)}${smoke([[136, 41.4, 3.4, .5], [142, 41.4, 2.6, .4]])}<g stroke="${K}" stroke-width=".5"><path d="M148,39.8H163L168,41.4L163,43H148Z" fill="#dfe2dc"/><path d="M148,39.8L145.4,37.8V45L148,43Z" fill="${Lo}"/></g></g>`
      + roundel(152, 63, 4),
    // ----- Tiger UHT -----
    heli: () => `<g transform="rotate(3 100 56)">` + G(
      `<circle cx="17" cy="31" r="10.4" fill="#0c0d0a" fill-opacity=".1" stroke-opacity=".25"/>${ln('M17,31L17,20.6M17,31L26,36.2M17,31L8,36.2', X, 1.7)}`
      + `<path d="M34,51L22,23H14L21,54Z" fill="${B}"/><circle cx="17" cy="31" r="1.8" fill="${X}"/>`
      + `<path d="M9,55L34,53L35,56.6L11,58.6Z" fill="${D}"/><rect x="8.6" y="50" width="3.6" height="12" rx="1" fill="${B}"/>${ln('M35,58L37,64', X, 1.2)}<circle cx="37.6" cy="65.6" r="2.4" fill="${X}"/>`
      + `<rect x="101.6" y="19" width="5" height="20.4" fill="${D}"/><ellipse cx="104" cy="15" rx="6.4" ry="5" fill="${B}"/><rect x="104.4" y="12.6" width="5.2" height="4.4" rx="1" fill="${GL}" stroke-width=".3"/>`
      + `<path d="M178,63L168,56L156,50L136,48L118,46L84,46L76,50L30,50.5L24,51V55L74,60L86,68L112,72L150,72Q170,70 178,65Z" fill="${B}"/>${ln('M32,52L76,52.4', H, .8, .7)}${ln('M50,51v6M62,51v7.4', K, .4, .6)}`
      + `<path d="M84,45Q85,38.6 92,38.4H118Q124,38.6 124.6,44.4V50H84Z" fill="${B}"/><path d="M77,40.6H86L87.4,47.4L77.6,48Z" fill="${X}"/>${ln('M92,39.8H117', H, .8, .7)}${ln('M104,38.4V50M96,42h6M108,42h6', K, .5, .6)}`
      + `<path d="M120,46.6L124.6,37.6H142L147,49Z" fill="${GL}"/><path d="M147,49L151,42.6L162,44L173,58.4L159,52.6Z" fill="${GL}"/>${ln('M133,37.6L133,48M158,43.6L156,52', K, .8)}${ln('M127,40L134,40.2M153,45L158,45.6', '#fff', .9, .7)}`
      + `<path d="M100,61.6L129,60.6L131,64.6L100,66.6Z" fill="${D}"/>${ln('M108,65.6V69M122,64.6V68.6', X, 1.4)}`
      + `${seq(2, i => `<rect x="${92 + i * 2}" y="${69 + i * 3.6}" width="34" height="3" rx="1.5" fill="#30352a"/><path d="M${126 + i * 2},${69 + i * 3.6}h3l1.6,1.5l-1.6,1.5h-3Z" fill="#c9c6b2" stroke-width=".3"/>`)}<rect x="102" y="68.6" width="14" height="7.6" rx="3.4" fill="#262a21"/>`
      + `${ln('M140,72L142,84M140,72L132,82', X, 1.5)}<circle cx="142" cy="86" r="4.4" fill="${X}"/><circle cx="142" cy="86" r="1.6" fill="${M}" stroke-width=".3"/>`
      + `<path d="M170,56.6L176,57.4L178,63Z" fill="${Lo}"/>${ln('M177,60L186,59', X, .7)}`
    ) + rotor(104, 29, 90, 1) + roundel(60, 54.4, 3.6) + `</g>`,
    // ----- Eurodrone (low wing, T-tail, twin pusher turboprops) -----
    drone: () => G(
      `<path d="M118,52L98,53L143,24.4L150,24.8Z" fill="${M}"/><path d="M110,47.6Q111,41.6 120,41.4H132Q135,43.4 132,46.6L114,48.6Z" fill="${D}"/><ellipse cx="108.6" cy="45" rx="1.6" ry="8.4" fill="#0c0d0a" fill-opacity=".2" stroke-opacity=".3"/>${ln('M108.6,37.4v15.2', X, .9)}`
      + `<path d="M48,51L38,27.6H31.6L33.6,52Z" fill="${M}"/><path d="M33,28.6L52,20.6L55.6,21.4L41,29.6Z" fill="${M}"/>`
      + `<path d="M176,56Q176,47 162,44Q150,38.4 134,44L64,48L36,51L28,54.4L36,58L64,60L132,62Q152,65.4 166,63Q176,61 176,56Z" fill="${B}"/>${ln('M134,44.6Q147,38 162,44.4', '#fff', .9, .8)}${ln('M64,49L132,45.4', '#fff', .7, .6)}${ln('M36,57.6L64,59.4L132,61.4Q152,64.4 166,62.4', Lo, 1.2, .6)}${ln('M140,46Q138,55 142,63.4M100,47v14M76,48.4v11', K, .4, .7)}`
      + `<circle cx="156" cy="66.6" r="4.3" fill="${D}"/><circle cx="157.8" cy="67.6" r="1.7" fill="${GL}" stroke-width=".3"/><rect x="150" y="46" width="7" height="3" rx="1.4" fill="${X}" opacity=".6"/>`
      + `<path d="M43,51L37,27.6H31L35.6,52Z" fill="${B}"/><path d="M33,29.4L18,38L22,38.6L42,29.6Z" fill="${B}"/>`
      + `<path d="M120,60L100,61.6L47,92L56,93.2Z" fill="${B}"/>${ln('M119.6,60.2L56,93', '#fff', .8, .8)}`
      + `<path d="M84,73Q85,65.6 96,65.4H108Q112,67.6 108,71.6L88,74Z" fill="${B}"/>${ln('M88,66.8H106', '#fff', .7, .7)}<ellipse cx="82.6" cy="70" rx="2" ry="8.6" fill="#0c0d0a" fill-opacity=".2" stroke-opacity=".3"/>${ln('M82.6,61.6v16.8', X, 1)}<path d="M84,67.4L81,69.6L84,72Z" fill="${X}"/>`
      + `${ln('M72,83V86.4', X, 1.2)}<rect x="63" y="86.2" width="18" height="4" rx="2" fill="#5a6050"/>`
    ) + roundel(118, 55.6, 3.6)
  };
  return `<svg viewBox="0 0 200 112" role="img" aria-label="${NAME[u]}">${defs}${env}${T[u]()}</svg>`;
}

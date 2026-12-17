// Southern League (south, #3bb3a6) unit portraits - mockup, same contract as src/ui/unitart.js art().
// inf: Fuzileiro naval (Brazilian marine woodland, IA2 rifle)
// tank: Leopard 1A5  arty: Astros II (6x6)  heli: AS550 Fennec  drone: Hermes 450
const MK = '#3bb3a6';
const NAME = { inf: 'Fuzileiros navais', tank: 'Leopard 1A5', arty: 'Astros II', heli: 'AS550 Fennec', drone: 'Hermes 450' };
// [highlight, mid, shadow, outline]
const PAL = {
  tank: ['#a2aa72', '#66733f', '#384224', '#13170b'], arty: ['#a2aa72', '#66733f', '#384224', '#13170b'],
  heli: ['#97a07c', '#626b4a', '#383f2a', '#12150d'], drone: ['#eceeee', '#b6bcbf', '#7a8287', '#2f3539'],
  inf: ['#a5a876', '#6c7243', '#3c4226', '#151a0c']
};
// woodland blobs: [colour, count, size]
const CAMO = [['#2c3d1f', 5, 5], ['#5a4127', 4, 4.4], ['#17190f', 4, 2.8], ['#b4a774', 2, 2.4]];
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const ln = (d, c, w = .6, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;
// deterministic organic blobs on a 24x24 tile, wrapped so the tile is seamless
const blobs = (() => { let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; let out = '';
  CAMO.forEach(([c, n, z]) => { for (let k = 0; k < n; k++) {
    const x = r() * 24, y = r() * 24, a = r() * 3.14, w = z * (1 + r()), h = z * (.5 + r() * .4), ca = Math.cos(a), sa = Math.sin(a);
    const P = [[-w, 0], [-w * .4, -h * 1.2], [w * .3, -h * .6], [w, -h * .2], [w * .5, h], [-w * .3, h * .7]].map(([px, py]) => [px * ca - py * sa, px * sa + py * ca]);
    for (const ox of [-24, 0, 24]) for (const oy of [-24, 0, 24]) {
      const q = P.map(([px, py]) => [(x + ox + px).toFixed(1), (y + oy + py).toFixed(1)]);
      out += `<path d="M${q[0]}${q.map((p, i) => `Q${p} ${q[(i + 1) % 6].map((v, j) => ((+v + +p[j]) / 2).toFixed(1))}`).join('')}Z" fill="${c}"/>`;
    } } }); return out; })();

export function art(u, bg = true) {
  const id = 'south' + u, air = u === 'heli' || u === 'drone';
  const [H, M, Lo, K] = PAL[u];
  const sky = air ? ['#1c4866', '#64a3c2', '#e3f0e6'] : ['#1d3434', '#6c938a', '#e6d59c'];
  const gnd = ['#93593a', '#43271a'];
  const ps = u === 'inf' ? .62 : 1.25;
  const lg = (k, s, x2 = 0, y2 = 1) => `<linearGradient id="${k}${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${s.map((c, i) => `<stop offset="${(i / (s.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const defs = `<defs>${lg('b', [H, M, M, Lo])}${lg('d', [M, Lo])}${lg('s', sky)}${lg('q', gnd)}${lg('g', ['#e4f3ff', '#6d93b3', '#1b2936'], 1, 1)}`
    + `<pattern id="c${id}" width="${24 * ps}" height="${24 * ps}" patternUnits="userSpaceOnUse"><g transform="scale(${ps})">${blobs}</g></pattern>`
    + `<radialGradient id="f${id}"><stop offset="0" stop-color="#fffbe0"/><stop offset=".35" stop-color="#ffc233"/><stop offset=".7" stop-color="#f0681c" stop-opacity=".7"/><stop offset="1" stop-color="#e0513b" stop-opacity="0"/></radialGradient></defs>`;
  const B = `url(#b${id})`, D = `url(#d${id})`, GL = `url(#g${id})`, FL = `url(#f${id})`, CM = `url(#c${id})`, X = '#14150f';
  const cm = (d, o = .6) => `<path d="${d}" fill="${CM}" opacity="${o}" stroke="none"/>`;
  const roundel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${MK}" stroke="#fff" stroke-width=".7"/><path d="M${x},${y - r * .66}L${x + r * .4},${y}L${x},${y + r * .66}L${x - r * .4},${y}Z" fill="#fff"/>`;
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
  const rotor = (x, y, rx, t) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="3.4" fill="#0c0d0a" opacity=".13"/><path d="M${x},${y - .9}L${x + rx},${y - 2.4 * t}v1.5L${x},${y + .9}L${x - rx},${y + 2.4 * t}v-1.5Z" fill="#15160f" opacity=".85"/><path d="M${x},${y}l${rx * .46},${4 * t}M${x},${y}l${-rx * .5},${-3.6 * t}M${x},${y}l${rx * .2},${-3 * t}" stroke="#15160f" stroke-width="1.1" opacity=".55"/>`;
  const G = s => `<g stroke="${K}" stroke-width=".7" stroke-linejoin="round" stroke-linecap="round">${s}</g>`;

  // ---------- environment: rainforest edge, red earth ----------
  let env = '';
  if (bg) {
    env = `<rect width="200" height="112" fill="url(#s${id})"/>`;
    if (air) env += smoke([[40, 88, 16, .2], [64, 92, 20, .22], [150, 94, 22, .2], [176, 86, 14, .16], [104, 100, 26, .18], [30, 22, 10, .1], [46, 24, 14, .1]], '#fff')
      + `<path d="M0,112V98${seq(21, i => `Q${i * 10 + 5},${91 + (i * 7 % 5)} ${i * 10 + 10},${98 + (i % 3)}`)}V112Z" fill="#24402c" opacity=".6"/>`;
    else env += `<ellipse cx="60" cy="92" rx="110" ry="30" fill="#fff" opacity=".12"/>`
      + `<path d="M0,112V84${seq(25, i => `Q${i * 8 + 4},${72 + (i * 7 % 6)} ${i * 8 + 8},${82 + (i * 3 % 5)}`)}V112Z" fill="#20372a" opacity=".7"/>`
      + `<g stroke="#1a2c21" stroke-width="1.4" fill="none" opacity=".75"><path d="M172,86Q171,70 175,58"/><path d="M175,58q-9,-2 -14,4M175,58q8,-3 13,2M175,58q-4,-6 -11,-6M175,58q5,-6 12,-5M175,58q0,-7 -2,-9"/></g>`
      + `<rect y="93" width="200" height="19" fill="url(#q${id})"/><path d="M0,93H200" stroke="#fff" stroke-width=".5" opacity=".2"/>`;
  }

  // ---------- infantry ----------
  const soldier = () => {
    const gun = '#1c1e1b', gh = '#474a43', skin = '#a8754f', glove = '#3a3a2a', vest = '#5e6740', vlo = '#363d22';
    // Guarani 6x6 in the treeline
    const veh = `<g fill="#1f3226" opacity=".62"><path d="M126,93L123,82L131,73H184L196,80L198,93Z"/><path d="M150,73L152,67H166L168,73ZM164,68.6L182,67v1.6L164,71Z"/>${seq(3, i => `<circle cx="${138 + i * 20}" cy="93" r="7"/>`)}</g>`;
    const rifle = `<g fill="${gun}" stroke="#050505" stroke-width=".4"><path d="M93,40.6H110V47L104,47.6L98,51.2L93,52.4Z"/><path d="M96.6,42.6H105.6V45.4L98.6,46.8Z" fill="#596052"/><path d="M110,40H132V47H110Z"/>`
      + `<path d="M121.6,47L120,59.6H126.4L128,47Z"/><path d="M113.4,47L112,53.4H116.6L117.2,47Z"/>`
      + `<rect x="132" y="40.4" width="20" height="6" rx=".8" fill="#2d3029"/><rect x="152" y="42.4" width="15" height="1.9"/><path d="M155,42.4V38.6h2.2V42.4Z"/><rect x="166.6" y="41.6" width="5.6" height="3.4" rx=".6"/>`
      + `<rect x="115" y="34.4" width="10" height="5.6" rx="2.4"/><rect x="117" y="39.6" width="6" height="1.4"/></g><ellipse cx="125" cy="37.2" rx=".9" ry="1.8" fill="${GL}"/>`
      + ln('M111,41.6H131M133,42H151M133,44.8H151', gh, .55);
    const shell = 'M78,36.5Q76,15 94,14Q111,14.4 111.6,31L100.5,31.4L98.5,39L82.5,40Q78.4,40 78,36.5Z';
    const helm = `<path d="${shell}" fill="${B}"/>${cm(shell, .75)}${ln('M79,29Q95,23.4 111.4,27', Lo, 1.6)}<path d="M79.6,27.6Q95,21.6 111.2,25.2L111.4,28.8Q95,25.4 80,31.4Z" fill="#2a2c1c"/>`
      + `<path d="M86,22l3,-5M92,21l1,-6M98,21l3,-5" stroke="#3b4a26" stroke-width="1.4"/>${ln('M85,40L88,47.5', vlo, 1.2)}`;
    const torso = 'M69,112L72,63Q78,52.5 92,51L104,54Q112.5,60 110.5,76L108.5,112Z', vestp = 'M75,61Q84,54 96,55.6L106.4,60L109.6,99H73Z';
    return veh + shadow(90, 40) + G(
      `<path d="M63,60Q57.5,63 58,76L60,112H77V58Z" fill="${vlo}"/>${ln('M66,58L63,26', X, .7)}<rect x="59.6" y="64" width="15" height="12" rx="3" fill="${D}"/>`
      + `<path d="${torso}" fill="${B}"/>${cm(torso)}`
      + `<path d="M104,60L126,57L145,47.5" fill="none" stroke="${K}" stroke-width="10.4"/><path d="M104,60L126,57L145,47.5" fill="none" stroke="${M}" stroke-width="9"/><path d="M104,60L126,57L145,47.5" fill="none" stroke="${CM}" stroke-width="9" opacity=".6"/><circle cx="146" cy="47.6" r="4.8" fill="${glove}"/>`
      + `<path d="M89,43H100V55H89Z" fill="${skin}" stroke="none"/><path d="M96,30H108.6L111.4,37.4L108.8,39.6L109.2,44L105,48.8L94,47.4L91,38Z" fill="${skin}"/>${ln('M96.5,36.5L102,47.6', X, .9, .8)}`
      + helm
      + `<path d="${vestp}" fill="${vest}"/>${cm(vestp, .4)}${ln('M76,67H107M75.4,73H108M75,79H108.6', vlo, .8)}<path d="M85,57Q94,49.6 104.6,54.6V59.6H85Z" fill="${vest}"/>`
      + seq(3, i => `<rect x="${79 + i * 10}" y="80" width="8.8" height="18" rx="1.2" fill="${vlo}"/>`) + ln('M80,85h6.6M90,85h6.6M100,85h6.6', vest, .8)
    ) + rifle + G(
      `<path d="M83,63L95,85L114.6,56" fill="none" stroke="${K}" stroke-width="13.4"/><path d="M83,63L95,85" fill="none" stroke="${B}" stroke-width="12"/><path d="M83,63L95,85" fill="none" stroke="${CM}" stroke-width="12" opacity=".6"/><path d="M95,85L114.6,56" fill="none" stroke="${M}" stroke-width="10"/><path d="M95,85L114.6,56" fill="none" stroke="${CM}" stroke-width="10" opacity=".6"/><circle cx="115.4" cy="53.6" r="5.2" fill="${glove}"/>${ln('M88,60L99,80', H, 1.4, .4)}`
    ) + roundel(86.5, 68, 4.4);
  };

  const T = {
    inf: soldier,
    // ----- Leopard 1A5 -----
    tank: () => {
      const hull = 'M20,73L23,70.6H122L147,80L144.6,85.4H22Z', skirt = 'M30,73.4H136L144,79.6L141.6,84H32Z', tur = 'M48,70L46.4,62L52,56.6H101L124,64L122.6,69.6L117,70Z';
      return smoke([[12, 93, 9, .3], [2, 88, 8, .22], [22, 96, 6, .3]], '#d6c9a2') + shadow(88, 78) + tracks(26, 146, 86, 6, [38, 53, 68, 83, 98, 113, 128], 91.6, 5.9) + G(
        `<path d="${hull}" fill="${B}"/>${cm(hull)}<path d="M122,70.6L147,80L144.6,82L121,73.2Z" fill="${H}" fill-opacity=".5"/><rect x="17.4" y="74" width="3.4" height="6" rx=".8" fill="${Lo}"/>`
        + `<path d="${skirt}" fill="${D}"/>${cm(skirt, .5)}${ln(seq(6, i => `M${46 + i * 16},73.4V84`), K, .55, .8)}${ln('M32,82.6H142', '#0d0e0a', 1.6, .8)}`
        + `<path d="M40,57.4H52V69H40Z" fill="#161a10" fill-opacity=".55"/>${ln('M40,61.2H52M40,65.1H52M44,57.4v11.6M48,57.4v11.6', H, .5, .8)}`
        + `<path d="${tur}" fill="${B}"/>${cm(tur)}<path d="M101,56.6L124,64L122.6,69.6L107,69.6L99,58Z" fill="${H}" fill-opacity=".35"/>${ln('M53,58H100', H, .9, .8)}${ln('M56,70L57.6,61H99L107,69.6', K, .45, .6)}`
        + seq(4, i => `<rect x="${54 + i * 3}" y="59.6" width="2.4" height="5" rx="1" fill="${Lo}" transform="rotate(-20 ${55 + i * 3} 62)"/>`)
        + `<rect x="117" y="61.6" width="8" height="8" rx="1" fill="${D}"/><rect x="125" y="63.8" width="53" height="3" fill="${B}"/><rect x="143" y="62.8" width="12" height="5" rx="1.8" fill="${B}"/><rect x="175.6" y="63.4" width="4" height="3.8" rx=".6" fill="${M}"/>${ln('M132,63.8v3M161,63.8v3M168,63.8v3', K, .5)}${ln('M126,66.4H175', Lo, .7, .7)}`
        // EMES-18 box, PERI R12 commander periscope, loader MG
        + `<g transform="translate(0 -3.4)"><path d="M90,60V52.6H104L108,56.6V62.6L101,60Z" fill="${M}"/><path d="M103,54H106.6L108,56.6H103Z" fill="${GL}" stroke-width=".3"/>`
        + `<rect x="74" y="56.4" width="10" height="3.6" rx=".8" fill="${M}"/><rect x="76.4" y="49.6" width="5" height="7" rx="1" fill="${M}"/><rect x="77.2" y="50.6" width="3.4" height="2.4" fill="${GL}" stroke-width=".3"/>`
        + `<rect x="60" y="57" width="10" height="3" rx="1" fill="${M}"/>${ln('M63,57L66,53.4L79,52.8', X, 1.1)}${ln('M54,60L51,34', X, .5)}</g>`
      ) + roundel(80, 65, 4.2);
    },
    // ----- Astros II (6x6, two-pod launcher) -----
    arty: () => {
      const pod = (y, f) => `<rect x="44" y="${y}" width="86" height="12.4" rx="1" fill="${f}"/>${cm(`M44,${y}h86v12.4h-86Z`, .5)}<rect x="44" y="${y}" width="3.4" height="12.4" fill="${Lo}"/><rect x="126.6" y="${y}" width="3.4" height="12.4" fill="${Lo}"/>${ln(`M48,${y + 1.4}H126`, H, .8, .7)}${ln(seq(3, i => `M${66 + i * 20},${y}v12.4`), K, .5)}`;
      return shadow(100, 84) + G(
        `<rect x="26" y="73" width="152" height="6.4" fill="${D}"/><rect x="23.4" y="78" width="6" height="3.2" rx=".6" fill="${X}"/><rect x="24" y="75" width="2.2" height="2.4" fill="#d8442c" stroke-width=".3"/><path d="M35,79.4H37.6V93H35Z" fill="${X}"/>${ln('M31,79.4V96M28,96.6H34M104,79V96M101,96.6H107', X, 1.6)}`
        + `<rect x="92" y="66" width="38" height="10" rx="1" fill="${B}"/>${cm('M92,66h38v10h-38Z', .5)}${ln('M100,66v10M120,66v10', K, .5)}`
        + `<path d="M134,79V55.4Q134,51.6 138,51.6H168Q174,51.6 177,57L186,66Q189,69 189,73V79Z" fill="${B}"/>${cm('M134,79V55.4Q134,51.6 138,51.6H168Q174,51.6 177,57L186,66Q189,69 189,73V79Z', .55)}${ln('M138,53H167', H, .9, .8)}`
        + `<path d="M154,54.4H168Q172,54.4 174.4,58L180.4,65H154Z" fill="${GL}"/><path d="M138,54.4H150V65H138Z" fill="${GL}"/>${ln('M152,51.6V79M166,54.4V65M134,68H188', K, .6)}<rect x="184.6" y="73" width="5" height="6" rx="1" fill="${Lo}"/><rect x="183" y="68.6" width="5" height="3" rx="1" fill="#f1e6b0" stroke-width=".4"/>${ln('M140,52L138,30', X, .5)}`
        + `<rect x="40" y="65" width="40" height="8" rx="1" fill="${D}"/><path d="M42,65L50,57H62L68,65Z" fill="${M}"/>${ln('M92,73L86,49', X, 2.4)}`
      ) + `<g transform="rotate(-24 52 62)">${smoke([[40, 46, 7, .5], [28, 46, 10, .4], [12, 49, 13, .28], [-6, 52, 16, .18]])}${flash(42, 45, 9)}`
        + G(pod(35.6, Lo) + pod(48.4, B) + `<rect x="42" y="60.6" width="60" height="4" fill="${D}"/><circle cx="52" cy="62.6" r="3" fill="${Lo}"/>`)
        + `<path d="M132,41.8L150,40.2V43.4Z" fill="#fff3c2" opacity=".85"/>${flash(135, 41.8, 10)}${smoke([[141, 41.8, 3.6, .5], [147, 41.8, 2.6, .4]])}<g stroke="${K}" stroke-width=".5"><path d="M150,39.8H164L169,41.8L164,43.8H150Z" fill="#dcdfd8"/><path d="M150,39.8L147.4,37.6V46L150,43.8Z" fill="${Lo}"/></g></g>`
        + [48, 72, 164].map(x => tyre(x, 88, 10)).join('') + roundel(111, 71, 3.8);
    },
    // ----- AS550 Fennec -----
    heli: () => `<g transform="rotate(2 100 56)">` + G(
      `<path d="M108,52L36,54.6L31,57L36,59.4L106,62Z" fill="${B}"/>${ln('M40,55.6L104,53.4', H, .8, .7)}`
      + `<path d="M58,54.4L52,53.6L50,60L60,59.4Z" fill="${D}"/><path d="M48,51L46,49L44,62.4L47,61.6Z" fill="${M}"/>`
      + `<path d="M42,55L32,34H25.6L24.4,47Q23.8,57.6 31,59.2L38,59Z" fill="${B}"/><path d="M33,59L29,67H25L29,58Z" fill="${D}"/>`
      + `<circle cx="30.4" cy="51.4" r="4.6" fill="#0d0e0a"/><circle cx="30.4" cy="51.4" r="3.6" fill="#2a2e22" stroke="none"/>${ln('M30.4,48.2V54.6M27.4,50.2L33.4,52.6M27.4,52.6L33.4,50.2', '#5d6450', .7)}<circle cx="30.4" cy="51.4" r="1.1" fill="${M}" stroke-width=".3"/>`
      + `<rect x="125.6" y="30" width="4.4" height="10" fill="${D}"/><ellipse cx="128" cy="30" rx="6" ry="2.6" fill="${B}"/>`
      + `<path d="M104,48L110,40.4H146L152,46H108Z" fill="${B}"/><path d="M102,45.6L109,44L110,49L103,50.4Z" fill="${X}"/>${ln('M114,40.4V46M140,40.4V46', K, .5, .7)}`
      + `<path d="M178,64Q179,50 164,44.6Q154,41.6 140,44L108,46L102,53L100,64L106,70.6H152Q174,70 178,64Z" fill="${B}"/>`
      + `<path d="M177.6,63.6Q178.6,50.6 164,45.4Q155,42.6 141,44.6L138,55L141,66.6H160Q174,67 177.6,63.6Z" fill="${GL}"/>${ln('M141,44.6L138,55L141,66.6M158,43.4L156,66.8M138,55H176', K, .7)}${ln('M146,47.4L152,46.6M162,48L166,50.6', '#fff', .9, .7)}`
      + `<path d="M118,48H134L136,66H120Z" fill="none" stroke-width=".6"/><path d="M121,50H132.6V57H121.6Z" fill="${GL}" fill-opacity=".8"/>${ln('M134,60h2', X, .8)}`
      + `${ln('M118,70.6L114,80M152,70.6L156,80', X, 1.5)}${ln('M100,81H168Q174,81 177,76.6', X, 1.9)}`
      + `<rect x="112" y="71.6" width="38" height="2" fill="${X}"/><rect x="114" y="73.4" width="30" height="6.4" rx="3.2" fill="#2c3026"/><ellipse cx="144" cy="76.6" rx="1.4" ry="3.2" fill="#151711"/>${ln('M118,73.4v6.4M138,73.4v6.4', '#4a4e43', .6)}`
    ) + rotor(128, 29, 80, 1) + roundel(82, 57, 3.4) + `</g>`,
    // ----- Hermes 450 -----
    drone: () => G(
      `<path d="M112,54L102,54.6L146,30L151,30.8Z" fill="${M}"/>`
      + `<path d="M44,55L38,36H33.6L38,56Z" fill="${M}"/>`
      + `<path d="M172,58Q172,52 160,50Q148,49 136,51L60,53.6L38,54.6L35,57L38,59.6L60,60.6L136,62.6Q150,64 162,63.4Q172,62.6 172,58Z" fill="${B}"/>${ln('M140,50.6Q138,56 140.6,62.8M114,52v9.6M86,53v8.4', K, .4, .7)}${ln('M62,54.6L136,52Q150,49.6 162,51', '#fff', .9, .8)}${ln('M40,58.8L62,59.8L136,61.6Q150,63 162,62.4', Lo, 1.2, .6)}`
      + `<path d="M52,55L40,32H34.6L44,56Z" fill="${B}"/>`
      + `<path d="M35,55L30,57L35,59Z" fill="${X}"/><ellipse cx="30.6" cy="57" rx="2" ry="11" fill="#0c0d0a" fill-opacity=".2" stroke-opacity=".3"/>${ln('M30.6,47V67', X, 1)}`
      + `<circle cx="104" cy="65.6" r="4.2" fill="${D}"/><circle cx="105.6" cy="66.6" r="1.7" fill="${GL}" stroke-width=".3"/>`
      + `${ln('M156,63L157,74M119,62L116,74.6M124,62.4L128,74.6', X, 1.2)}<circle cx="157" cy="75.4" r="2.4" fill="${X}"/><circle cx="128" cy="76" r="2.3" fill="#2a2e30"/><circle cx="116" cy="76" r="2.6" fill="${X}"/>`
      + `<path d="M116,57.6L100,59L50,90L56.6,91Z" fill="${B}"/>${ln('M115,58L56,90.6', '#fff', .8, .8)}`
    ) + roundel(126, 57, 3.4)
  };
  return `<svg viewBox="0 0 200 112" role="img" aria-label="${NAME[u]}">${defs}${env}${T[u]()}</svg>`;
}

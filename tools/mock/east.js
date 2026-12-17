// Eastern Concord (east, #e08a3b) unit portraits - mockup, same contract as src/ui/unitart.js art().
// inf: PLA mech infantryman (Type 07 digital woodland, QBZ-191, QGF helmet + goggles)
// tank: Type 99A  arty: PHL-16  heli: Z-10  drone: Wing Loong II
const MK = '#e08a3b';
const NAME = { inf: 'Mechanized infantry', tank: 'Type 99A', arty: 'PHL-16', heli: 'Z-10', drone: 'Wing Loong II' };
// [highlight, mid, shadow, outline]
const PAL = {
  tank: ['#a4a77c', '#6d7250', '#3d412b', '#15170f'], arty: ['#a4a77c', '#6d7250', '#3d412b', '#15170f'],
  heli: ['#a2b0be', '#647588', '#384656', '#11161c'], drone: ['#eef0ef', '#b9bfc2', '#7d858b', '#30363b'],
  inf: ['#9aa577', '#66733f', '#3a4425', '#141a0d']
};
// Type 07 woodland digital: [colour, density]
const CAMO = [['#2b3a1f', 9], ['#6a5634', 6], ['#b6b585', 4], ['#14170f', 4]];
// Z-10 blue-grey digital: remap the woodland pixel clusters
const HPX = { '#2b3a1f': '#3e4c5e', '#6a5634': '#7d8d9e', '#b6b585': '#b8c4cf', '#14170f': '#252f3b' };
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const ln = (d, c, w = .6, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;
// deterministic pixel clusters on a 12x12 grid tile
const pix = (() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; const out = [];
  CAMO.forEach(([c, n]) => { for (let k = 0; k < n; k++) { let x = r() * 12 | 0, y = r() * 12 | 0; const m = 2 + (r() * 3 | 0); for (let j = 0; j < m; j++) { out.push([x % 12, y % 12, c]); r() < .5 ? x++ : y++; } } }); return out; })();

export function art(u, bg = true) {
  const id = 'east' + u, air = u === 'heli' || u === 'drone';
  const [H, M, Lo, K] = PAL[u];
  const sky = air ? ['#25344a', '#7489a0', '#e8c49b'] : ['#232a2c', '#6e766f', '#dcb98c'];
  const gnd = ['#857957', '#3a3524'];
  const ps = u === 'inf' ? 1.25 : 2.1; // camo pixel size
  const lg = (k, s, x2 = 0, y2 = 1) => `<linearGradient id="${k}${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${s.map((c, i) => `<stop offset="${(i / (s.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const defs = `<defs>${lg('b', [H, M, M, Lo])}${lg('d', [M, Lo])}${lg('s', sky)}${lg('q', gnd)}${lg('g', ['#e4f3ff', '#6d93b3', '#1b2936'], 1, 1)}`
    + `<pattern id="c${id}" width="${12 * ps}" height="${12 * ps}" patternUnits="userSpaceOnUse">${pix.map(([x, y, c]) => `<rect x="${x * ps}" y="${y * ps}" width="${ps + .05}" height="${ps + .05}" fill="${c}"/>`).join('')}</pattern>`
    + `<pattern id="h${id}" width="26.4" height="26.4" patternUnits="userSpaceOnUse">${pix.map(([x, y, c]) => `<rect x="${x * 2.2}" y="${y * 2.2}" width="2.25" height="2.25" fill="${HPX[c]}"/>`).join('')}</pattern><radialGradient id="f${id}"><stop offset="0" stop-color="#fffbe0"/><stop offset=".35" stop-color="#ffc233"/><stop offset=".7" stop-color="#f0681c" stop-opacity=".7"/><stop offset="1" stop-color="#e0513b" stop-opacity="0"/></radialGradient></defs>`;
  const B = `url(#b${id})`, D = `url(#d${id})`, GL = `url(#g${id})`, FL = `url(#f${id})`, CM = `url(#c${id})`, X = '#14150f';
  const hz = d => `<path d="${d}" fill="${B}"/><path d="${d}" fill="url(#h${id})" opacity=".5" stroke="none"/>`;
  const cm = (d, o = .62) => `<path d="${d}" fill="${CM}" opacity="${o}" stroke="none"/>`;
  const roundel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${MK}" stroke="#fff" stroke-width=".7"/><path d="M${x},${y - r * .62}L${x + r * .56},${y + r * .36}H${x - r * .56}Z" fill="#fff"/><circle cx="${x}" cy="${y + .05 * r}" r="${r * .2}" fill="${MK}"/>`;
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

  // ---------- environment: hazy karst hills ----------
  let env = '';
  if (bg) {
    env = `<rect width="200" height="112" fill="url(#s${id})"/>`;
    if (air) env += smoke([[40, 88, 16, .2], [64, 92, 20, .22], [150, 94, 22, .2], [176, 86, 14, .16], [104, 100, 26, .18], [30, 22, 10, .1], [46, 24, 14, .1]], '#fff')
      + `<path d="M0,102Q6,90 12,100Q20,84 30,99Q38,92 46,100L200,101V112H0Z" fill="#3d4238" opacity=".55"/>`;
    else env += `<ellipse cx="140" cy="92" rx="110" ry="30" fill="#fff" opacity=".12"/>`
      + `<path d="M0,90Q6,64 14,84Q20,58 30,82Q36,72 42,86Q52,60 62,84L76,86Q84,70 92,85L120,88Q130,66 140,86Q146,74 154,87Q166,62 178,86Q186,76 200,84V112H0Z" fill="#4a5049" opacity=".45"/>`
      + `<path d="M0,112V88Q20,80 44,88T100,87T160,86T200,85V112Z" fill="#2e3529" opacity=".6"/>`
      + `<rect y="93" width="200" height="19" fill="url(#q${id})"/><path d="M0,93H200" stroke="#fff" stroke-width=".5" opacity=".2"/>`;
  }

  // ---------- infantry ----------
  const soldier = () => {
    const gun = '#1e201c', gh = '#484b43', skin = '#c9a07a', glove = '#2a2f20', vest = '#5d6a3c', vlo = '#38421f';
    // ZBD-04A IFV in the haze
    const veh = `<g fill="#252c27" opacity=".55"><path d="M124,93L120,84L127,76H184L198,84V93Z"/><path d="M150,76L153,69H168L171,76ZM166,71.4L186,69v1.6L166,73Z"/><rect x="140" y="71" width="6" height="5"/>${seq(5, i => `<circle cx="${131 + i * 14}" cy="93" r="5.6"/>`)}</g>`;
    const rifle = `<g fill="${gun}" stroke="#050505" stroke-width=".4"><path d="M93,40.8H100L108,41.6V46L101,48.2H93Z"/><rect x="99" y="40" width="9" height="2.2" fill="#2e312b"/><path d="M108,40H133V46.6H108Z"/>`
      + `<path d="M121.6,46.6L119.6,55Q119.4,60.6 124.4,63L130,61Q126.6,57.4 128,46.6Z" fill="#2a2c27"/><path d="M112,46.6L110.4,54H115.6L116.4,46.6Z"/>`
      + `<path d="M133,40H162.6L165,43.2L162.6,46.4H133Z" fill="#33372f"/><rect x="165" y="42.4" width="10" height="1.8"/><rect x="174" y="41.6" width="5.6" height="3.4" rx=".6"/>`
      + `<path d="M112,38.6H129L131,34.6L127,32.4H114L112,34Z"/><rect x="116" y="38.4" width="10" height="1.8"/></g><ellipse cx="130.4" cy="35.4" rx="1" ry="1.9" fill="${GL}"/>`
      + ln('M134,41.6H162M109,41.4H132M137,44.6H160', gh, .55) + ln(seq(7, i => `M${136 + i * 3.8},40v1.6`), '#0a0a09', .5);
    const helm = `<path d="M79,33.6Q76.6,15.4 94,14.4Q110.6,14.8 111,30.4L99,31L97,36.8L84,37.6Q80,37 79,33.6Z" fill="${B}"/>`
      + `<path d="M79,33.6Q76.6,15.4 94,14.4Q110.6,14.8 111,30.4L99,31L97,36.8L84,37.6Q80,37 79,33.6Z" fill="${CM}" opacity=".7" stroke="none"/>`
      + ln('M80.4,27.4Q95,22 110.6,26', Lo, .9)
      // goggles on the helmet brow, side rail, NVG shroud
      + `<path d="M84,24.6Q96,19.4 109.4,21.6L110.4,26.6Q97,24.6 85,29.6Z" fill="#26291f"/><path d="M101,21.4Q106,21.2 109.6,22.2L110,25.4Q105.6,24.4 101,24.8Z" fill="${GL}" stroke-width=".4"/>`
      + `<rect x="84.6" y="29.4" width="11.6" height="2.6" rx=".6" fill="${X}"/><path d="M106.6,26.8h4.6v5h-3.6Z" fill="${X}"/>`
      + `<rect x="85.6" y="33" width="9.6" height="10.4" rx="3.4" fill="${vlo}"/>${ln('M91,42.6Q97,47 104.6,45.6', X, .9)}`;
    const torso = 'M69,112L72,63Q78,52.5 92,51L104,54Q112.5,60 110.5,76L108.5,112Z', carrier = 'M75,61Q84,54 96,55.6L106.4,60L109.6,99H73Z';
    return veh + shadow(90, 40) + G(
      `<path d="M63,60Q57.5,63 58,76L60,112H77V58Z" fill="${vlo}"/><rect x="59.4" y="64" width="15" height="13" rx="3" fill="${D}"/>${ln('M60,68h14', X, .5)}`
      + `<path d="${torso}" fill="${B}"/>${cm(torso)}`
      + `<path d="M104,60L126,57L145,47.5" fill="none" stroke="${K}" stroke-width="10.4"/><path d="M104,60L126,57L145,47.5" fill="none" stroke="${M}" stroke-width="9"/><path d="M104,60L126,57L145,47.5" fill="none" stroke="${CM}" stroke-width="9" opacity=".6"/><circle cx="146" cy="47.6" r="4.8" fill="${glove}"/>`
      + `<path d="M89,43H100V55H89Z" fill="${skin}" stroke="none"/><path d="M96,30H108.6L111.4,37.4L108.8,39.6L109.2,44L105,48.8L94,47.4L91,38Z" fill="${skin}"/>${ln('M96.5,36.5L102,47.6', X, .9, .8)}`
      + helm
      + `<path d="${carrier}" fill="${vest}"/>${cm(carrier, .5)}${ln('M76,67H107M75.4,73H108M75,79H108.6', vlo, .8)}`
      + seq(3, i => `<rect x="${79 + i * 10}" y="81" width="8.4" height="16" rx="1.2" fill="${vlo}"/><rect x="${79 + i * 10}" y="81" width="8.4" height="4" rx="1" fill="${vest}"/>`)
      + `<rect x="100" y="61" width="5" height="11" rx="1" fill="#22261b"/><rect x="101" y="58" width="1" height="4" fill="${X}"/>`
    ) + rifle + G(
      `<path d="M83,63L95,85L114.6,56" fill="none" stroke="${K}" stroke-width="13.4"/><path d="M83,63L95,85" fill="none" stroke="${B}" stroke-width="12"/><path d="M83,63L95,85" fill="none" stroke="${CM}" stroke-width="12" opacity=".6"/><path d="M95,85L114.6,56" fill="none" stroke="${M}" stroke-width="10"/><path d="M95,85L114.6,56" fill="none" stroke="${CM}" stroke-width="10" opacity=".6"/><circle cx="115.4" cy="53.6" r="5.2" fill="${glove}"/>${ln('M88,60L99,80', H, 1.4, .4)}`
    ) + roundel(86.5, 68, 4.4);
  };

  const T = {
    inf: soldier,
    // ----- Type 99A -----
    tank: () => {
      const hull = 'M21,73.6L25,71.4H120L148,82.6L144.6,87.4H24Z', skirt = 'M32,74.8H131L139,81V86.8H32Z', tur = 'M52,72.2L53.6,62.4L60,57.4H98L127,64.6L124.4,69.6L120,72.2Z';
      return smoke([[10, 80, 8, .2], [0, 72, 9, .14], [16, 86, 5, .2]], '#d8d2c2') + shadow(86, 78) + tracks(28, 140, 86.4, 6.2, [42, 58, 74, 90, 106, 122], 91, 6.8) + G(
        `<path d="${hull}" fill="${B}"/>${cm(hull)}<rect x="17" y="73" width="6" height="9" rx="1" fill="${D}"/>${ln('M18.6,75v5M21,75v5', K, .5)}`
        + seq(4, i => `<path d="M${121 + i * 6.4},${72.6 + i * 2.56}l6,2.4l-1.6,2.8l-6,-2.4Z" fill="${H}" fill-opacity=".55"/>`)
        + `<path d="${skirt}" fill="${D}"/>${cm(skirt, .5)}${ln(seq(5, i => `M${38 + i * 9},74.8V86.8`), K, .5, .7)}`
        + seq(3, i => `<path d="M${84 + i * 15.4},75.6h14v10.4h-14Z" fill="${B}"/>${cm(`M${84 + i * 15.4},75.6h14v10.4h-14Z`, .45)}${ln(`M${84 + i * 15.4},80.8h14M${91 + i * 15.4},75.6v10.4`, K, .45)}`)
        + `<path d="M44,58.4H55V71H44Z" fill="#161a10" fill-opacity=".6"/>${ln('M44,62.6H55M44,66.8H55' + seq(4, i => `M${46.4 + i * 2.6},58.4v12.6`), H, .5, .8)}<rect x="45" y="55" width="12" height="3.6" rx="1.6" fill="${M}"/>`
        + `<path d="${tur}" fill="${B}"/>${cm(tur)}<path d="M98,57.4L127,64.6L124.4,69.6H104Z" fill="${H}" fill-opacity=".38"/>`
        + ln('M101,65.4L125.6,67.2M104,69.6L108.8,58.6M110.6,69.6L115.6,60.4M117,69.6L121.6,61.8', K, .5) + ln('M61,58.8H97', H, .9, .8) + ln('M56,72.2L57.6,63H96', K, .45, .6)
        + seq(3, i => `<rect x="${86 + i * 3.4}" y="61" width="2.6" height="5" rx="1" fill="${Lo}" transform="rotate(-25 ${87 + i * 3.4} 63)"/>`)
        + `<rect x="119" y="63" width="8" height="7.6" rx="1" fill="${D}"/><rect x="127" y="65.4" width="61" height="3.3" fill="${B}"/><rect x="147" y="64.4" width="14" height="5.3" rx="1.6" fill="${B}"/><rect x="184.6" y="65" width="3.8" height="4.1" rx=".5" fill="${M}"/>${ln('M137,65.4v3.3M168,65.4v3.3M176,65.4v3.3', K, .5)}${ln('M128,68.2H184', Lo, .7, .7)}`
        + `<g transform="translate(0 -3.4)"><rect x="60" y="53.6" width="11" height="7.4" rx="1.4" fill="${M}"/><circle cx="65.5" cy="57.2" r="2.4" fill="${GL}" stroke-width=".4"/>${ln('M63,53.6V50.6h5v3', K, .5)}`
        + `<rect x="76" y="56.4" width="11" height="4.6" rx="1" fill="${M}"/><rect x="79.6" y="50.4" width="6" height="6" rx="1" fill="${M}"/><rect x="80.6" y="51.4" width="4" height="2.6" fill="${GL}" stroke-width=".3"/>${ln('M87,54.6H101', X, 1.3)}`
        + `<rect x="98" y="56" width="6" height="5" rx=".8" fill="${M}"/><rect x="99" y="56.8" width="4" height="2" fill="${GL}" stroke-width=".3"/>${ln('M56,61L52,34M58.6,61L57,40', X, .5)}</g>`
      ) + roundel(80, 66.4, 4.2);
    },
    // ----- PHL-16 (8x8, two pods) -----
    arty: () => {
      const pod = (dx, dy, f, o) => G(`<g transform="translate(${dx} ${dy})" opacity="${o}"><rect x="34" y="40" width="118" height="21" rx="1.2" fill="${f}"/>${cm('M34,40h118v21h-118Z', .45)}<rect x="34" y="40" width="4" height="21" fill="${Lo}"/><rect x="148" y="40" width="4" height="21" fill="${Lo}"/>${ln('M38,41.6H148', H, .9, .7)}${ln(seq(4, i => `M${58 + i * 22},40v21`) + 'M38,50.5H148', K, .5)}${seq(4, i => `<rect x="${60 + i * 22}" y="38.4" width="5" height="2" fill="${X}"/>`)}</g>`);
      return shadow(100, 92) + G(
        `<rect x="12" y="72" width="176" height="7" fill="${D}"/><rect x="82" y="61" width="34" height="15" rx="1" fill="${B}"/>${cm('M82,61h34v15h-34Z', .5)}${ln('M90,61v15M108,61v15M86,66h26', K, .5)}<path d="M11,72L13,90H17L18,72Z" fill="${X}"/>${ln('M24,79V96M21,96.6H27M98,76V96M95,96.6H101', X, 1.6)}`
        + `<path d="M126,79V57L131,52H176L188,63.6L190,72V79Z" fill="${B}"/>${cm('M126,79V57L131,52H176L188,63.6L190,72V79Z', .55)}${ln('M131,53.4H175', H, .9, .8)}`
        + `<path d="M163,55H175L184,63.6H163Z" fill="${GL}"/><path d="M146,55H160V63.6H146Z" fill="${GL}"/><path d="M131,55H143V63.6H131Z" fill="${GL}"/>${ln('M145,52V79M161.6,52V79M130,66H189', K, .6)}<rect x="185" y="72" width="5" height="6" rx="1" fill="${Lo}"/><rect x="181" y="67" width="6" height="3" rx="1" fill="#f1e6b0" stroke-width=".4"/>${ln('M134,52L132,28', X, .5)}`
        + `<rect x="26" y="64" width="46" height="8" rx="1" fill="${D}"/><path d="M28,64L37,55.4H51L58,64Z" fill="${M}"/>${ln('M84,72L92,46', X, 2.6)}`
      ) + `<g transform="rotate(-16 40 62)">${smoke([[30, 50, 7, .5], [16, 51, 11, .4], [-2, 54, 14, .28], [-22, 57, 17, .18]])}${flash(31, 49, 9)}`
        + pod(5, -7, Lo, 1) + pod(0, 0, B, 1) + G(`<rect x="32" y="60.6" width="74" height="4" fill="${D}"/><circle cx="40" cy="63" r="3" fill="${Lo}"/>`)
        + `<path d="M154,45L172,43V47Z" fill="#fff3c2" opacity=".85"/>${flash(157, 45, 11)}${smoke([[163, 45, 4, .5], [169, 45, 3, .4]])}<g stroke="${K}" stroke-width=".5"><path d="M170,42.4H185L191,45L185,47.6H170Z" fill="#d9ddd6"/><path d="M170,42.4L167,40V50L170,47.6Z" fill="${Lo}"/></g></g>`
        + [30, 52, 142, 164].map(x => tyre(x, 88.4, 9.6)).join('') + roundel(99, 69, 3.8);
    },
    // ----- Z-10: faceted stealthy fuselage, sharp chined nose, flat-panel canopies, five-blade rotor, blue-grey digital paint, level hover pose -----
    heli: () => {
      const hx = 106, hy = 23, R = 88, r = 8.6;
      const blades = seq(5, i => { const a = (22 + i * 72) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), tx = hx + R * c, ty = hy + r * s, nx = -s * 2.2, ny = c * .8;
        return `<path d="M${hx + nx},${hy + ny}L${(tx + nx * .5).toFixed(1)},${(ty + ny * .5).toFixed(1)}L${(tx - nx * .5).toFixed(1)},${(ty - ny * .5).toFixed(1)}L${hx - nx},${hy - ny}Z" fill="#121518" opacity=".88" stroke="none"/>`; });
      return `<g transform="rotate(-2 100 56)">` + G(
        `<circle cx="17" cy="31" r="10.4" fill="#0c0d0a" fill-opacity=".1" stroke-opacity=".25"/>${ln('M10,24L24,38M10,38L24,24', X, 1.5)}`
        // angular fin, stabiliser with end plates, tail wheel
        + hz('M44,50L28,19H16L20,38L24,56Z') + `<circle cx="17" cy="31" r="1.7" fill="${X}"/>${ln('M27,21L40,48', H, .6, .6)}`
        + `<path d="M48,55L30,56.4V59.6L48,58.6Z" fill="${D}"/><path d="M29,51.6H33L34,64H30Z" fill="${D}"/>${ln('M32,59L31,66', X, 1.3)}<circle cx="31" cy="67.4" r="2.4" fill="${X}"/>`
        // faceted boom with chine
        + hz('M92,45.6L44,49.4L26,51.6V56L44,57.6L92,62.4Z') + `<path d="M26,54L92,55V62.4L44,57.6L26,56Z" fill="${Lo}" fill-opacity=".45" stroke="none"/>`
        // faceted fuselage, sharp chined nose
        + hz('M86,46L94,41.6H118L122,35.6H141L146,43.4H158L172,50.4L199,60L180,66.6L160,71H116L98,67.4L88,61Z')
        + `<path d="M88,53.6L199,60L180,66.6L160,71H116L98,67.4L88,61Z" fill="${Lo}" fill-opacity=".5" stroke="none"/><path d="M146,43.4H158L172,50.4L199,60L158,52Z" fill="${H}" fill-opacity=".45" stroke="none"/>`
        + ln('M88,53.6L199,60', K, .7) + ln('M90,52.4L196,58.6', H, .6, .7) + ln('M116,41.6V71M160,51v20', K, .45, .6)
        // faceted engine box with angled exhausts
        + hz('M86,46.4L91,37.6H116L121,41.6V47H86Z') + `<path d="M91,37.6H116L121,41.6H88.8Z" fill="${H}" fill-opacity=".55" stroke="none"/>${ln('M104,37.6V47', K, .45, .7)}`
        + `<path d="M90,39L82,33.4L79.6,36.6L86,44.4Z" fill="${D}"/><path d="M82,33.4L79.6,36.6L81.4,37.6L83.6,34.6Z" fill="${X}"/>`
        + `<path d="M103,27L104,38H109L110,27Z" fill="${D}"/><path d="M100,24.6L103,21H110L113,24.6L110,27H103Z" fill="${B}"/>`
        // flat-panel stepped canopies (straight frames, faceted glass)
        + `<path d="M122.8,36.6H131V43.4H122.8Z" fill="${GL}"/><path d="M131,36.6H140.4L144.6,43.4H131Z" fill="${GL}" opacity=".85"/><path d="M147,44.2H157V51.6H147Z" fill="${GL}"/><path d="M157,44.2L171,51.2L157,51.6Z" fill="${GL}" opacity=".85"/>`
        + ln('M122.8,43.4H145M147,51.6H171M131,36.6V43.4M157,44.2V51.6', K, .8) + ln('M124.6,38.4L128.6,38.4M159,46L164,48.6', '#fff', .9, .8)
        // nose sensor turret (faceted) + chin 23mm
        + `<path d="M176,65.6L182.6,64.6L186,68L182.6,71.4L176,70.6Z" fill="${D}"/><path d="M182,66.4L184.6,68L182,69.6Z" fill="${GL}" stroke-width=".3"/>`
        + `<path d="M150,71H160L161.4,74.6H152Z" fill="${Lo}"/>${ln('M159,72.8L178,73.6', X, 1.6)}`
        // fixed main gear
        + `${ln('M140,70.6L144,84M120,71L116,84', X, 1.5)}<circle cx="144" cy="85.6" r="3.6" fill="${X}"/><circle cx="116" cy="85.6" r="3.6" fill="${X}"/>`
        // anhedral stub wing with angular pod and HJ-10 boxes
        + `${ln('M103,63v5M114,63V75', X, 1.6)}<path d="M94,59.6H124L121,63.6L96,64.6Z" fill="${D}"/><path d="M90,67H108L111,70.4L108,73.8H90L88,70.4Z" fill="${D}"/><path d="M108,67L111,70.4L108,73.8Z" fill="${X}"/>`
        + seq(2, i => `<rect x="${106 + i}" y="${74.6 + i * 3.4}" width="20" height="2.6" fill="#2a2d30"/><path d="M${126 + i},${74.6 + i * 3.4}l2.4,1.3l-2.4,1.3Z" fill="#c9c6b2" stroke-width=".3"/>`)
      ) + `<ellipse cx="${hx}" cy="${hy}" rx="${R}" ry="${r}" fill="#0c0d0a" opacity=".1"/>${blades}<circle cx="${hx}" cy="${hy}" r="2.2" fill="${X}"/>` + roundel(66, 54.6, 3.6) + `</g>`;
    },
    // ----- Wing Loong II -----
    drone: () => G(
      `<path d="M104,54L94,54.6L138,27.6L143.4,28.4Z" fill="${M}"/><path d="M138,27.6L140,22.4L142.2,22.8L143.4,28.4Z" fill="${M}"/>`
      + `<path d="M46,53L37,32H32L36,54Z" fill="${M}"/>`
      + `<path d="M48,58.6L42,76H37L42,58.6Z" fill="${D}"/>`
      + `<path d="M177,57Q178,50 166,45Q152,40.6 134,48L62,51L36,53L32,56L36,59L62,61.6L132,63.4Q152,66 166,64Q177,62.4 177,57Z" fill="${B}"/>${ln('M140,46Q137.4,55 142,64.4M110,50v13M84,51v11', K, .4, .7)}${ln('M64,52L134,49Q150,42.6 166,46.4', '#fff', .9, .8)}${ln('M38,58.6L62,60.8L132,62.6Q152,65 166,63', Lo, 1.2, .6)}`
      + `<path d="M152,64.4Q157,72.4 163,64.6Z" fill="${D}"/><circle cx="157.6" cy="67.4" r="3" fill="${D}"/><circle cx="158.8" cy="68" r="1.4" fill="${GL}" stroke-width=".3"/>`
      + `<path d="M52,53L38,27.6H32L41,54Z" fill="${B}"/>`
      + `<path d="M32,53L26,56L32,59Z" fill="${X}"/><ellipse cx="27" cy="56" rx="2.2" ry="13" fill="#0c0d0a" fill-opacity=".2" stroke-opacity=".3"/>${ln('M27,44V68', X, 1)}`
            + `<path d="M110,58L93,59.6L43,92L50,93Z" fill="${B}"/><path d="M43,92L40,85.6L42.4,85L47,92.4Z" fill="${B}"/>${ln('M109,58.4L49.6,92.6', '#fff', .8, .8)}${ln('M62,80L68,83.6', K, .4, .7)}`
      + `${ln('M88,69.8V72.4M67,82.6V84.8', X, 1.4)}<rect x="78" y="72.2" width="20" height="2.8" rx="1.4" fill="#3a3f3a"/><path d="M98,72.2l3,1.4l-3,1.4Z" fill="#d8d5c2" stroke-width=".3"/><rect x="56" y="84.6" width="22" height="4.6" rx="2.3" fill="#5a5f56"/><path d="M78,84.6l3,2.3l-3,2.3Z" fill="#3a3f3a"/>`
    ) + roundel(122, 56, 3.6)
  };
  return `<svg viewBox="0 0 200 112" role="img" aria-label="${NAME[u]}">${defs}${env}${T[u]()}</svg>`;
}

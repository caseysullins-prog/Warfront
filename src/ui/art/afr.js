// Pan-African Front (afr) unit portraits. art(u[, bg]) -> svg string, same 200x112 viewBox and layering as src/ui/unitart.js.
// inf: SANDF rifleman (Soldier-2000 camo, R4), tank: Olifant Mk2, arty: Bateleur on SAMIL 100, heli: Rooivalk, drone: Seeker 400.
const MK = '#c9785a';
const NAMES = { inf: 'Rifle company', tank: 'Olifant Mk2', arty: 'Bateleur MLRS', heli: 'Rooivalk', drone: 'Seeker 400' };
// [highlight, mid, shadow, outline] - nutria brown vehicles, olive-grey helicopter, light grey drone, Soldier-2000 khaki
const NUT = ['#cdb68a', '#9a8259', '#64533a', '#261f14'];
const PAL = { tank: NUT, arty: NUT, heli: ['#d6bc8a', '#a8895a', '#6b5537', '#21190f'], drone: ['#eef0ee', '#bfc4c0', '#7f8681', '#343a37'], inf: ['#cbb88d', '#a08b62', '#6b5a3c', '#2a2216'] };
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const ln = (d, c, w = .6, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;

export function art(u, bg = true) {
  const id = u + 'afr', air = u === 'heli' || u === 'drone';
  const [H, M, Lo, K] = PAL[u];
  const sky = air ? ['#1d4470', '#6aa0c8', '#efdcb4'] : ['#2b2a3a', '#8e7466', '#f1b46a'];
  const gnd = ['#a86a42', '#4a2b1a'];
  const lg = (k, s, x2 = 0, y2 = 1) => `<linearGradient id="${k}${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${s.map((c, i) => `<stop offset="${(i / (s.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  // Soldier-2000 style camo: khaki base with brown and olive dapple, tiled
  const camo = `<pattern id="c${id}" patternUnits="userSpaceOnUse" width="18" height="16"><path d="M1,2Q5,0 8,3T6,8Q2,8 1,2ZM11,9Q15,7 17,10T13,15Q10,14 11,9Z" fill="#6e4b2c" opacity=".6"/><path d="M9,1Q13,0 14,3T10,6Q8,4 9,1ZM2,10Q6,9 7,12T3,15Q0,13 2,10Z" fill="#5a6238" opacity=".55"/><circle cx="15" cy="4.5" r="1.4" fill="#e2d2a6" opacity=".45"/><circle cx="7.5" cy="12" r="1.2" fill="#e2d2a6" opacity=".45"/></pattern>`;
  const hcamo = `<pattern id="h${id}" patternUnits="userSpaceOnUse" width="46" height="30"><g stroke="none"><path d="M0,4Q10,0 18,6T30,8Q36,14 26,18T8,16Q-2,12 0,4Z" fill="#5a3f27" opacity=".8"/><path d="M30,19Q40,14 46,20V30H34Q26,26 30,19Z" fill="#5a3f27" opacity=".8"/><path d="M18,21Q24,27 15,30H3Q7,22 18,21Z" fill="#6d6a40" opacity=".75"/><path d="M33,0H46V8Q39,10 33,0Z" fill="#6d6a40" opacity=".75"/></g></pattern>`;
  const defs = `<defs>${lg('b', [H, M, M, Lo])}${lg('d', [M, Lo])}${lg('s', sky)}${lg('q', gnd)}${lg('g', ['#e4f3ff', '#6d93b3', '#1b2936'], 1, 1)}${camo}${hcamo}<radialGradient id="f${id}"><stop offset="0" stop-color="#fffbe0"/><stop offset=".35" stop-color="#ffc233"/><stop offset=".7" stop-color="#f0681c" stop-opacity=".7"/><stop offset="1" stop-color="#e0513b" stop-opacity="0"/></radialGradient></defs>`;
  const B = `url(#b${id})`, D = `url(#d${id})`, GL = `url(#g${id})`, FL = `url(#f${id})`, CM = `url(#c${id})`, X = '#14150f';
  // faction mark: copper roundel with a white ring and centre diamond (no real insignia)
  const roundel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${MK}" stroke="#fff" stroke-width=".7"/><circle cx="${x}" cy="${y}" r="${r * .62}" fill="none" stroke="#fff" stroke-width=".6"/><path d="M${x},${y - r * .4}L${x + r * .3},${y}L${x},${y + r * .4}L${x - r * .3},${y}Z" fill="#fff"/>`;
  const shadow = (x, w) => `<ellipse cx="${x}" cy="99" rx="${w}" ry="4" fill="#000" opacity=".42"/>`;
  const smoke = (pts, c = '#f4efe2') => pts.map(([x, y, r, o]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`).join('');
  const flash = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${FL}"/>`;
  const acacia = (x, y, s, c, o) => `<g fill="${c}" opacity="${o}"><path d="M${x - .7 * s},${y}L${x - .3 * s},${y - 7 * s}L${x - 3 * s},${y - 10 * s}L${x - 2.4 * s},${y - 10.4 * s}L${x},${y - 8 * s}L${x + 2.6 * s},${y - 10.6 * s}L${x + 3 * s},${y - 10 * s}L${x + .4 * s},${y - 7 * s}L${x + .7 * s},${y}Z"/><ellipse cx="${x}" cy="${y - 11 * s}" rx="${9 * s}" ry="${1.9 * s}"/><ellipse cx="${x - 2 * s}" cy="${y - 12.2 * s}" rx="${6 * s}" ry="${1.4 * s}"/></g>`;
  const tracks = (xa, xb, ya, r, ws, wy, wr) => {
    const d = `M${xa - r},${ya}A${r},${r} 0 0 1 ${xa},${ya - r}L${xb},${ya - r}A${r},${r} 0 0 1 ${xb + r},${ya}L${ws[ws.length - 1] + 4},98L${ws[0] - 4},98Z`;
    return `<path d="${d}" fill="#191a13" stroke="#0a0a07" stroke-width="2.2"/><path d="${d}" fill="none" stroke="#6a6c5a" stroke-width="1.5" stroke-dasharray="2 1.5"/>`
      + [[xa, 1], [xb, 0]].map(([x, s]) => `<circle cx="${x}" cy="${ya}" r="${r - 1.6}" fill="${Lo}" stroke="${X}" stroke-width="${s ? 1.4 : .7}" ${s ? 'stroke-dasharray="1.4 1.2"' : ''}/><circle cx="${x}" cy="${ya}" r="1.5" fill="${X}"/>`).join('')
      + ws.map(x => `<circle cx="${x}" cy="${wy}" r="${wr}" fill="#0d0e0a"/><circle cx="${x}" cy="${wy}" r="${wr - 1.4}" fill="${M}" stroke="${X}" stroke-width=".5"/><circle cx="${x}" cy="${wy}" r="${wr * .5}" fill="none" stroke="${Lo}" stroke-width=".9" stroke-dasharray=".9 1.3"/><circle cx="${x}" cy="${wy}" r="1.3" fill="${Lo}" stroke="${X}" stroke-width=".4"/>`).join('');
  };
  const tyre = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#121310" stroke="#2c2d26" stroke-width="1.4" stroke-dasharray="1.6 1.2"/><circle cx="${x}" cy="${y}" r="${r * .56}" fill="${M}" stroke="${X}" stroke-width=".6"/><circle cx="${x}" cy="${y}" r="${r * .36}" fill="none" stroke="${Lo}" stroke-width="1" stroke-dasharray="1 1.3"/><circle cx="${x}" cy="${y}" r="${r * .16}" fill="${Lo}"/>`;
  const rotor = (x, y, rx, t) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="3.4" fill="#0c0d0a" opacity=".13"/><path d="M${x},${y - .9}L${x + rx},${y - 2.4 * t}v1.5L${x},${y + .9}L${x - rx},${y + 2.4 * t}v-1.5Z" fill="#15160f" opacity=".85"/><path d="M${x},${y}l${rx * .46},${4 * t}M${x},${y}l${-rx * .5},${-3.6 * t}" stroke="#15160f" stroke-width="1.1" opacity=".55"/>`;
  const G = s => `<g stroke="${K}" stroke-width=".7" stroke-linejoin="round" stroke-linecap="round">${s}</g>`;
  const hc = d => `<path d="${d}" fill="${B}"/><path d="${d}" fill="url(#h${id})" stroke="none"/>`;
  const cam = (d, f = B) => `<path d="${d}" fill="${f}"/><path d="${d}" fill="${CM}" stroke="none"/>`;

  // ---------- environment: bushveld at golden hour ----------
  let env = '';
  if (bg) {
    env = `<rect width="200" height="112" fill="url(#s${id})"/>`;
    if (air) env += smoke([[40, 88, 16, .2], [64, 92, 20, .22], [150, 94, 22, .2], [176, 86, 14, .16], [104, 100, 26, .18], [30, 22, 10, .1], [46, 24, 14, .1]], '#fff')
      + `<path d="M0,104Q50,97 100,103T200,100V112H0Z" fill="#8a5a3a" opacity=".6"/>` + acacia(20, 103, .7, '#5a3a24', .5) + acacia(186, 101, .6, '#5a3a24', .45);
    else env += `<circle cx="150" cy="76" r="15" fill="#ffe1a0" opacity=".35"/><ellipse cx="150" cy="90" rx="110" ry="30" fill="#fff" opacity=".1"/>`
      + `<path d="M0,88L10,84Q22,72 36,73Q46,74 54,84L84,87L118,86Q132,80 148,81L170,85L200,84V112H0Z" fill="#5c4a46" opacity=".55"/>`
      + acacia(16, 93, 1.1, '#2e211c', .8) + acacia(174, 93, .8, '#2e211c', .7) + acacia(118, 92, .5, '#2e211c', .5)
      + `<rect y="93" width="200" height="19" fill="url(#q${id})"/><path d="M0,93H200" stroke="#fff" stroke-width=".5" opacity=".2"/>`;
  }

  // ---------- infantry: SANDF rifleman, Soldier-2000 camo, R4 ----------
  const soldier = () => {
    const gun = '#1c1e1b', gh = '#454841', poly = '#2a2c22', skin = '#7a5238', glove = '#5e4630', vest = '#7b6a48', vlo = '#54472f', scarf = '#b9a57a';
    // Ratel 6x6 IFV in the haze
    const veh = `<g fill="#3e2e28" opacity=".5"><path d="M126,93V81L133,74H184L196,80V93Z"/><path d="M150,74L153,67.6H168L171,74ZM167,69.6L189,68.6v1.6L167,71.6Z"/>${seq(3, i => `<circle cx="${140 + i * 21}" cy="93" r="6.8"/>`)}</g>`;
    const rifle = `<g fill="${gun}" stroke="#050505" stroke-width=".4">`
      // folding skeleton stock
      + `<path d="M95,40.2H97.4V52.4H95Z"/></g>${ln('M96.4,41.2H111M96.4,51L111,44.4', gun, 1.7)}<g fill="${gun}" stroke="#050505" stroke-width=".4">`
      // receiver, rear sight, upturned cocking handle
      + `<rect x="110" y="40" width="27" height="6.6"/><path d="M111,40V37.4h4.4V40Z"/>${ln('M129,40.4L131,36.6', gun, 1.2)}`
      // pistol grip, curved 35-rd magazine
      + `<path d="M115.6,46.4L113.4,57H118.6L120.4,46.4Z" fill="${poly}"/><path d="M125,46.5L122.5,57Q122.5,63 128,65.5L134,63Q130.5,58 131.5,46.5Z" fill="#26241c"/>`
      // handguard with folded bipod, gas tube, barrel, tall front sight, flash hider
      + `<rect x="137" y="40.6" width="19" height="6" rx="1" fill="${poly}"/><rect x="139" y="46.6" width="16" height="1.5" rx=".6"/><rect x="156" y="40.4" width="9" height="1.6"/><rect x="156" y="43" width="17" height="1.9"/><path d="M164.6,43V36h1.4v-1h1.4v8Z"/><rect x="172.5" y="42.2" width="6.5" height="3.2" rx=".5"/></g>`
      + `${ln('M140,42.6h2M144,42.6h2M148,42.6h2M152,42.6h2', gh, 1)}${ln('M111,41.6H136M174.5,42.4v3M176.8,42.4v3', gh, .6)}`;
    // fibreglass helmet with cloth cover, band and scrim; dust scarf over lower face; goggles pushed onto the brim
    const helm = cam('M78.4,35Q76.4,15.4 94,14.4Q110.6,14.8 111,31L99,31.4L97,38L83,39Q79,38.6 78.4,35Z')
      + ln('M79.2,28.6Q95,23 110.8,27', vlo, 1.6) + ln('M83,19L90,33M90,16L97,31M98,15.4L104,29M80,24L102,16', '#4a3a26', .45, .7)
      + `<path d="M86,26.4Q85,24 88,23.6L102,22.6Q105,22.8 104.4,25.4Z" fill="#3a2e22"/><rect x="88" y="23.4" width="6" height="2.4" rx="1" fill="${GL}" stroke-width=".3"/><rect x="96" y="22.9" width="6" height="2.4" rx="1" fill="${GL}" stroke-width=".3"/>`;
    return veh + shadow(90, 40) + G(
      // patrol pack with bedroll
      `<path d="M63,60Q57.5,63 58,76L60,112H77V58Z" fill="${vlo}"/><rect x="58.6" y="52.6" width="18" height="7.6" rx="3.8" fill="#5a5a3c"/>${ln('M63,52.8v7.2M71,52.8v7.2', X, .5, .7)}<rect x="60" y="66" width="14" height="11" rx="2.4" fill="${Lo}"/>`
      + cam('M69,112L72,63Q78,52.5 92,51L104,54Q112.5,60 110.5,76L108.5,112Z')
      + `<path d="M104,60L126,57L145,47.5" fill="none" stroke="${K}" stroke-width="10.4"/><path d="M104,60L126,57L145,47.5" fill="none" stroke="${M}" stroke-width="9"/><path d="M104,60L126,57L145,47.5" fill="none" stroke="${CM}" stroke-width="9"/><circle cx="146" cy="47.6" r="4.8" fill="${glove}"/>`
      // neck + jaw in shade, wrapped by a dust scarf
      + `<path d="M89,43H100V55H89Z" fill="${skin}" stroke="none"/><path d="M96,30H108.6L111,36L109,39.4L96.4,40Z" fill="${skin}"/>`
      + `<path d="M91,37.6L109.4,38.4L110,43.6L105.4,49L93,48L89.6,43Z" fill="${scarf}"/>${ln('M92,41.4L109,41.6M93,45L106,45.6', '#8f7c55', .7, .8)}`
      + helm
      // SA chest webbing with mag pouches and a water bottle
      + `<path d="M75,61Q84,54 96,55.6L106.4,60L109.6,99H73Z" fill="${vest}"/>${ln('M76,67H107M75.4,73H108', vlo, .8)}<path d="M85,57Q94,49.6 104.6,54.6V59.6H85Z" fill="${vest}"/>`
      + seq(3, i => `<rect x="${78 + i * 10}" y="79" width="9" height="16" rx="1.6" fill="${vlo}"/><path d="M${78 + i * 10},79h9v4.4h-9Z" fill="${vest}"/>`) + `<rect x="66" y="84" width="9" height="13" rx="4" fill="#3c4230"/><rect x="67.6" y="81.6" width="5.6" height="3" rx="1" fill="${X}"/>`
    ) + rifle + G(
      `<path d="M83,63L95,85L114.6,56" fill="none" stroke="${K}" stroke-width="13.4"/><path d="M83,63L95,85" fill="none" stroke="${B}" stroke-width="12"/><path d="M83,63L95,85" fill="none" stroke="${CM}" stroke-width="12"/><path d="M95,85L114.6,56" fill="none" stroke="${M}" stroke-width="10"/><path d="M95,85L114.6,56" fill="none" stroke="${CM}" stroke-width="10"/><circle cx="115.4" cy="53.6" r="5.2" fill="${glove}"/>${ln('M88,60L99,80', H, 1.4, .5)}`
    ) + roundel(86.5, 68, 4.4);
  };

  const T = {
    inf: soldier,
    // ----- Olifant Mk2: Centurion hull, full bolted skirts, boxy welded turret, 105mm with fume extractor -----
    tank: () => smoke([[10, 92, 9, .32], [1, 86, 8, .24], [20, 96, 6, .32]], '#d8a77a') + shadow(90, 80)
      + tracks(24, 150, 86, 6, [36, 49, 62, 75, 88, 101, 114, 127, 140], 92.4, 5.2) + G(
        // hull, rear plate, sloped glacis
        `<path d="M18,72L22,69H138L158.6,79.4L157,84H20Z" fill="${B}"/><path d="M138,69L158.6,79.4L157.4,81.4L136,72Z" fill="${H}"/>${ln('M23,70.4H137', H, .8, .8)}`
        + `<rect x="13.6" y="68.6" width="8" height="9" rx="1.2" fill="${D}"/><rect x="12" y="66" width="6" height="3.6" rx="1" fill="${Lo}"/>`
        // engine deck grille
        + `<path d="M44,69V66.4H56V69Z" fill="${Lo}"/>${ln('M46,66.4v2.6M49,66.4v2.6M52,66.4v2.6', K, .4)}`
        // full-length skirts: 5 bolted panels, angled nose panel
        + `<path d="M22,74H148L158,80.4V85.6L152,89.4H22Z" fill="${B}"/>${ln('M23,75.4H147', H, .9, .8)}${ln(seq(4, i => `M${47 + i * 25},74V89.4`) + 'M146,74.6V89.4', K, .6)}${ln('M24,87.6H150', Lo, 1.2, .6)}`
        + seq(12, i => `<circle cx="${27 + i * 10.6}" cy="76.8" r=".55" fill="${K}" stroke="none"/>`)
        // turret basket, boxy turret, wedge front, mantlet
        + `<path d="M32,53H50V67H32Z" fill="${Lo}" fill-opacity=".55"/>${ln('M32,57.6h18M32,62.2h18M38,53v14M44,53v14', K, .5)}<rect x="36" y="58" width="10" height="7" fill="#6e5f45"/>`
        + `<path d="M50,68V54L56,49H104L124,57.6L125.4,64.6L121,68.6Z" fill="${B}"/><path d="M104,49L124,57.6L125.4,64.6L109,63Z" fill="${H}"/>${ln('M57,50.4H103', H, .9, .8)}${ln('M109,63L104,49M56,62.4H109', K, .5, .7)}`
        + `<rect x="60" y="60.6" width="20" height="5.4" rx=".6" fill="${M}"/>${ln('M66.6,60.6v5.4M73.2,60.6v5.4', K, .4)}`
        // smoke dischargers on the cheek
        + seq(2, i => `<rect x="${95 + i * 4.4}" y="${55.6 - i * .4}" width="3.6" height="4.4" rx="1.4" fill="${Lo}"/>`)
        + `<rect x="121" y="58" width="9" height="9.4" rx="1.2" fill="${D}"/>`
        // 105mm: thermal sleeve bands, fume extractor, muzzle
        + `<rect x="130" y="60.8" width="56" height="3.4" fill="${B}"/><rect x="146" y="59.6" width="14" height="5.8" rx="2.4" fill="${B}"/>${ln('M137,60.8v3.4M141,60.8v3.4M165,60.8v3.4M172,60.8v3.4', K, .5)}<rect x="183" y="60.4" width="4.4" height="4.2" rx=".6" fill="${M}"/>${ln('M130,63.6H183', Lo, .7, .7)}`
        // commander cupola with MG, loader hatch, antennas
        + `<g transform="translate(0 -5)"><rect x="76" y="50" width="15" height="4" rx="1" fill="${M}"/><rect x="79" y="46" width="9" height="4.4" rx="1.6" fill="${M}"/><rect x="80.4" y="47.2" width="2" height="1.6" fill="${GL}" stroke-width=".3"/><rect x="84" y="47.2" width="2" height="1.6" fill="${GL}" stroke-width=".3"/>${ln('M88,46.6H103', X, 1.4)}<rect x="60" y="51.6" width="11" height="3" rx="1" fill="${M}"/>${ln('M54,54.6L50,28M58,54L56.6,33', X, .5)}</g>`
      ) + roundel(114, 62.4, 3.8),
    // ----- Bateleur FV2: 40-tube 127mm pack on a mine-protected SAMIL 100 6x6 -----
    arty: () => shadow(100, 84) + G(
      `<rect x="24" y="74" width="146" height="6.4" fill="${D}"/><rect x="104" y="64" width="24" height="16" rx="1.4" fill="${B}"/>${ln('M108,67h16M108,70h16M108,73h16', K, .5)}<rect x="21.4" y="78.6" width="6" height="3.2" rx=".6" fill="${X}"/><rect x="22" y="75.6" width="2.2" height="2.4" fill="#d8442c" stroke-width=".3"/><path d="M38.4,80.4H41V93H38.4Z" fill="${X}"/>${ln('M31,80V95M28,95.6H34', X, 1.6)}`
      // mine-protected cab: tall armoured box, small slit windows, angled windscreen
      + `<path d="M130,82V52L136,46H160L171,56L174,66V82Z" fill="${B}"/><path d="M160,46L171,56L174,66H166L158,48Z" fill="${H}" fill-opacity=".45"/>${ln('M137,47.4H159', H, .9, .8)}`
      + `<path d="M137,50H156V60H137Z" fill="${GL}"/><path d="M159,50L167,57.4V62H160Z" fill="${GL}"/>${ln('M146.6,50v10M137,55h19', K, .9)}${ln('M134,64H164M150,62V82', K, .5)}<rect x="172" y="68" width="5" height="9" rx="1" fill="${Lo}"/><rect x="168" y="62" width="5" height="3" rx="1" fill="#f1e6b0" stroke-width=".4"/>`
      + `<path d="M137.4,82A11.6,11.6 0 0 1 160.6,82Z" fill="${X}"/>${ln('M157,46L159,26', X, .5)}<rect x="140" y="42.4" width="12" height="3.6" rx="1" fill="${M}"/>`
      // turntable and elevation ram
      + `<rect x="50" y="66" width="44" height="8" rx="1" fill="${D}"/><path d="M58,66L64,58H80L86,66Z" fill="${M}"/>${ln('M95.4,74L104,54', X, 2.4)}`
    ) + `<g transform="rotate(-14 64 60)">${smoke([[48, 52, 6, .5], [34, 53, 10, .4], [16, 55, 13, .28], [-4, 58, 16, .18]])}${flash(48, 51, 9)}`
      // tube pack seen from the side: 5 stacked rows framed by straps, tube mouths on the front face
      + G(`<rect x="50" y="38" width="80" height="22" rx="1" fill="${B}"/>${seq(5, i => `<rect x="51" y="${38.8 + i * 4.2}" width="78" height="3.6" rx="1.8" fill="${i % 2 ? M : B}" stroke-width=".4"/>`)}${seq(4, i => `<rect x="${58 + i * 19}" y="37" width="4" height="24" rx=".8" fill="${Lo}"/>`)}${ln('M52,39.6H128', H, .9, .7)}`
        + `<path d="M130,37L135,35V59L130,61Z" fill="${Lo}"/>${seq(5, r => seq(2, c => `<circle cx="${131.6 + c * 2}" cy="${39.4 + r * 4.4 - c * .8}" r=".9" fill="${X}" stroke="none"/>`))}<rect x="54" y="59.6" width="54" height="4" fill="${D}"/><circle cx="64" cy="62" r="3" fill="${Lo}"/>`)
      + `<path d="M136,40.6L154,39V42.2Z" fill="#fff3c2" opacity=".85"/>${flash(138, 40.6, 9)}${smoke([[143, 40.6, 3.4, .5], [149, 40.6, 2.6, .4]])}<g stroke="${K}" stroke-width=".5"><path d="M154,39.2H166L170,40.6L166,42H154Z" fill="#dfe2dc"/><path d="M154,39.2L151.6,37.4V43.8L154,42Z" fill="${Lo}"/></g></g>`
      + [52, 76, 150].map(x => tyre(x, 87.6, 10.4)).join('') + roundel(140, 71, 3.8),
    // ----- AH-2 Rooivalk: very long slender nose, high engines with upturned exhausts, swept fin + tail wheel, savanna disruptive paint, diving attack pose -----
    heli: () => `<g transform="rotate(8 100 56)">` + G(
      `<circle cx="16" cy="31" r="11" fill="#0c0d0a" fill-opacity=".1" stroke-opacity=".25"/>${ln('M8,25L24,37M9,38L23,24', X, 1.6)}`
      // swept fin, tailplane, tail wheel
      + hc('M46,50L22,17H12L22,48L28,56Z') + `<circle cx="16" cy="31" r="1.8" fill="${X}"/>${ln('M23,20L38,47', H, .6, .6)}`
      + `${ln('M27,56L25,66', X, 1.4)}<circle cx="25" cy="67.6" r="2.9" fill="${X}"/><circle cx="25" cy="67.6" r="1" fill="${M}" stroke="none"/>`
      // slim tail boom
      + hc('M94,46.6L44,50.4L24,52.4V56.4L44,57.4L94,61Z') + ln('M30,53.2L92,48.4', H, .7, .6) + `<path d="M48,55.6L30,58.4L32,61.4L50,58.6Z" fill="${D}"/>`
      // slender fuselage tapering to a very long pointed nose
      + hc('M88,47Q91,41.6 104,41.2H120L123,37.6H141L147,45L161,46.4Q184,50 199,60.8Q188,66 172,69.2L150,72.4H112L97,66.4L88,60Z')
      + ln('M106,42.6H120M150,46.6Q182,51 196,60', H, .9, .75) + ln('M98,64.6L114,70.8H150L172,67.6Q186,65 196,61.4', Lo, 1, .6) + ln('M100,44v20M176,52.6v14', K, .4, .6)
      // high-set engine nacelle on the spine with upturned IR exhaust
      + hc('M84,40.6Q84,33.4 91,33.4H114Q121,33.4 121,38V44.6H86Q84,44.6 84,42.6Z') + ln('M90,34.6H114', H, .9, .8) + ln('M102,33.4v11.2', K, .4, .6)
      + `<path d="M90,34.4Q80,34.4 76.6,23.6L83.4,21.6Q85.4,29.4 91,30Z" fill="${D}"/><ellipse cx="80" cy="22.6" rx="3.6" ry="1.4" transform="rotate(-16 80 22.6)" fill="${X}"/><g stroke="none">${smoke([[78, 16, 2.6, .18], [75, 10, 3.4, .12]], '#fff')}</g>`
      // rotor mast
      + `<rect x="105.6" y="26" width="5" height="8" fill="${D}"/><ellipse cx="108" cy="25" rx="6.6" ry="2.8" fill="${B}"/>`
      // stepped tandem canopy: pilot high and aft, gunner low and far forward on the long nose
      + `<path d="M123.6,38.4H140.6L146,45.2L146.6,50H123.6Z" fill="${GL}"/><path d="M148,45.8L160.6,47Q172,49 178,52.6L177,56.4H148Z" fill="${GL}"/>${ln('M134,38.4V50M147.2,45V56.4M162,47V56.4', K, .8)}${ln('M125.6,40L132,40M150,47.4L158,48.2', '#fff', .9, .75)}`
      // nose sight turret, chin 20mm cannon with long barrel
      + `<circle cx="186" cy="57.4" r="2.8" fill="${D}"/><circle cx="187.4" cy="57.2" r="1.3" fill="${GL}" stroke-width=".3"/>`
      + `<path d="M154,71H164L165.4,75.4H155Z" fill="${D}"/>${ln('M164,73.2H190', X, 1.7)}<rect x="165" y="71.8" width="5.6" height="2.8" rx=".6" fill="${X}"/>`
      // fixed trailing-arm main gear
      + `${ln('M128,71.6L134,84L139,72.6', X, 1.5)}<circle cx="134" cy="85.4" r="4.8" fill="${X}"/><circle cx="134" cy="85.4" r="1.8" fill="${M}" stroke-width=".3"/>`
      // short anhedral stub wing: rocket pod + 2 ATGM tubes
      + `${ln('M104,63v5M115,63v6', X, 1.5)}<path d="M94,59.6H124L121,63.4L96,64.6Z" fill="${D}"/><rect x="96" y="66.4" width="18" height="6.6" rx="3" fill="${D}"/><ellipse cx="113.6" cy="69.7" rx="1.2" ry="2.9" fill="${X}"/>${`<path d="M116.4,63.2H121.6V71.6H116.4Z" fill="${D}"/>` + seq(2, i => `<rect x="${113.4 + i * 1.4}" y="${65.6 + i * 3.2}" width="16" height="2.6" rx="1.3" fill="#2a2e21"/><circle cx="${129 + i * 1.4}" cy="${66.9 + i * 3.2}" r="1.1" fill="#c9c6b2" stroke-width=".3"/>`)}`
    ) + rotor(108, 25, 90, 1) + roundel(66, 53.6, 3.6) + `</g>`,
    // ----- Seeker 400: pod fuselage, high wing, twin booms, inverted-U tail, pusher prop, tricycle gear -----
    drone: () => G(
      // far wing, boom, fin, and the tailplane bridging both fins
      `<path d="M128,51L120,52L148,26.6L153,27.4Z" fill="${M}"/><path d="M128,48.4L60,47V49.6L128,51Z" fill="${D}"/><path d="M68,48L60,30H55L58,49Z" fill="${M}"/>`
      + `<path d="M58,31L28,52.4L33.6,53.2L62,33Z" fill="${B}"/>`
      // pod fuselage with nose, engine cowl
      + `<path d="M178,58Q178,51 166,49.4L130,48.6L104,51L98,54L98,62L104,64.6L132,66Q160,67.4 170,64.4Q178,62.4 178,58Z" fill="${B}"/>${ln('M106,52.4L130,50L166,50.8', '#fff', .9, .8)}${ln('M100,61.6L132,64.8Q158,66.2 170,63.4', Lo, 1.2, .6)}${ln('M150,49.4Q147,57 150,66.4M120,49.8v15', K, .4, .7)}`
      + `<path d="M166,50L170.6,51.6L168,55.4H160Z" fill="${GL}"/>`
      // pusher prop disc behind the pod
      + `<path d="M98,55L93,58L98,61Z" fill="${X}"/><ellipse cx="94" cy="58" rx="2" ry="12.6" fill="#0c0d0a" fill-opacity=".2" stroke-opacity=".3"/>${ln('M94,47V69', X, 1)}`
      // EO/IR turret, tricycle gear
      + `<circle cx="150" cy="68.6" r="4.2" fill="${D}"/><circle cx="151.8" cy="69.4" r="1.7" fill="${GL}" stroke-width=".3"/>`
      + `${ln('M168,65L170,77M124,66L122,78', X, 1.3)}<circle cx="170" cy="78.6" r="2.4" fill="${X}"/><circle cx="122" cy="79.6" r="2.8" fill="${X}"/>`
      // near boom and fin
      + `<path d="M99,66L34,66.6V69.4L99,70Z" fill="${B}"/>${ln('M36,67.2H102', '#fff', .7, .6)}<path d="M42,66.6L32,51.6H27.4L31,69Z" fill="${B}"/>`
      // near wing in front
      + `<path d="M122,57.4L108,59L56,90.6L63,91.8Z" fill="${B}"/>${ln('M121,57.8L62.6,91.2', '#fff', .8, .8)}${ln('M84,73.6L90,77', K, .4, .7)}`
    ) + roundel(138, 57.4, 3.6)
  };
  return `<svg viewBox="0 0 200 112" role="img" aria-label="${NAMES[u]}">${defs}${env}${T[u]()}</svg>`;
}

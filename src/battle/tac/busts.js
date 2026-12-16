// Squad-card portraits: bust(kind, side, mode) -> inline SVG string (viewBox 0 0 120 120), painted look, soft shading, muted camo.
// No faces: balaclava + goggles + helmet shadow; the detail lives in the gear. kind: rifle|mg|at|sniper|mortar (others -> rifle).
// side 'A'|'E' + mode 'liberty'|'pact' pick the army: liberty A = US/Coalition, E = Iron Pact; pact reversed.
const ARM = {
  us: { c: '#4a90e2', camo: ['#7f7a58', '#5e5b40', '#a39a72', '#3f3d2c'], gear: '#7a7152', gd: '#544d37', hel: '#6f6b4e', scarf: ['#c8bc98', '#2c2a22'] },
  ru: { c: '#e0513b', camo: ['#56633f', '#3c4630', '#76825a', '#2a3122'], gear: '#4b5538', gd: '#333b27', hel: '#4f5a3a', scarf: ['#5d6648', '#3e4532'], dig: 1 },
  // World Conquest factions (src/ui/art/*); dig 2 = Flecktarn dots
  euro: { c: '#9a7ae0', camo: ['#7f8862', '#2f3a22', '#4b3a26', '#151810'], gear: '#5c6446', gd: '#414a2e', hel: '#6c7650', scarf: ['#6c7650', '#3f4a2a'], dig: 2 },
  gulf: { c: '#d9c23b', camo: ['#b9a273', '#8a8659', '#7a5a38', '#e0d1a6'], gear: '#9c8558', gd: '#6f5d3b', hel: '#a8925f', scarf: ['#c9b48a', '#6f5d3b'] },
  east: { c: '#e08a3b', camo: ['#66733f', '#2b3a1f', '#6a5634', '#b6b585'], gear: '#56603a', gd: '#3a4425', hel: '#5c6838', scarf: ['#5d6648', '#3e4532'], dig: 1 },
  south: { c: '#3bb3a6', camo: ['#6c7243', '#2c3d1f', '#5a4127', '#17190f'], gear: '#5a6240', gd: '#3c4226', hel: '#5f6a3c', scarf: ['#6c7243', '#3c4226'] },
  afr: { c: '#c9785a', camo: ['#a8936a', '#6e4b2c', '#5a6238', '#e2d2a6'], gear: '#7d6c4a', gd: '#5a4a31', hel: '#8f7c55', scarf: ['#c8b48a', '#6b5a3c'] },
};
const rng = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const n = v => Math.round(v);

export function bust(kind, side, mode, army) { // army: optional ARM id (World Conquest faction look)
  const a = army || ((mode === 'pact') === (side === 'A') ? 'ru' : 'us'), P = ARM[a], k = ['mg', 'at', 'sniper', 'mortar'].includes(kind) ? kind : 'rifle';
  const id = 'b' + k[0] + a.slice(0, 2), R = rng(k.length * 31 + a.length * 7), cm = P.camo;
  const blobs = (cnt, x0, y0, w, h, dig) => { let s = ''; for (let i = 0; i < cnt; i++) { const x = n(x0 + R() * w), y = n(y0 + R() * h), c = cm[1 + (i % 3)]; s += dig === 2 ? `<circle cx="${x}" cy="${y}" r="${n(1.5 + R() * 2)}" fill="${c}"/>` : dig ? `<rect x="${x}" y="${y}" width="${n(3 + R() * 5)}" height="${n(2 + R() * 3)}" fill="${c}"/>` : `<ellipse cx="${x}" cy="${y}" rx="${n(4 + R() * 7)}" ry="${n(2 + R() * 4)}" fill="${c}"/>`; } return s; };
  const dig = P.dig, R2 = dig === 2 ? 2.4 : 1; // Flecktarn: more, smaller dots
  let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs>`
    + `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a312c"/><stop offset="1" stop-color="#0d100e"/></linearGradient>`
    + `<radialGradient id="${id}s" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>`
    + `<linearGradient id="${id}v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fc4d8"/><stop offset=".5" stop-color="#2c3a44"/><stop offset="1" stop-color="#11161a"/></linearGradient>`
    + `<clipPath id="${id}t"><path d="M4 120C6 98 16 88 36 82L48 76H72L84 82C104 88 114 98 116 120Z"/></clipPath>`
    + `<clipPath id="${id}h"><path d="M34 47C34 25 46 17 60 17S86 25 86 47C86 51 82 53 60 53S34 51 34 47Z"/></clipPath></defs>`
    + `<rect width="120" height="120" fill="url(#${id}g)"/><circle cx="60" cy="58" r="46" fill="#fff" opacity=".04"/>`;
  // torso: camo uniform, plate carrier with pouches, accent patch on the shoulder
  o += `<g clip-path="url(#${id}t)"><rect width="120" height="120" fill="${cm[0]}"/>${blobs(12 * R2, 4, 76, 112, 44, dig)}`
    + `<rect x="30" y="84" width="60" height="40" rx="6" fill="${P.gear}"/>`
    + `<path d="M34 100h14v16h-14zM50 100h14v16h-14zM66 100h14v16h-14z" fill="${P.gd}"/><path d="M34 102h46" stroke="#000" stroke-width="4" opacity=".25"/>`
    + `<path d="M36 86L44 80M84 86L76 80" stroke="${P.gd}" stroke-width="5"/><rect x="38" y="90" width="44" height="3" fill="${P.gd}"/>`
    + `<rect x="12" y="94" width="11" height="8" rx="1" fill="${P.c}" opacity=".9"/><rect width="120" height="120" fill="url(#${id}s)"/></g>`;
  // kit by kind (under the head)
  if (k === 'mg') o += `<path d="M24 86L92 120" stroke="#3a3426" stroke-width="8"/><path d="M26 85L90 117" stroke="#c9a24a" stroke-width="6" stroke-dasharray="2.5 2"/>`;
  if (k === 'rifle') o += `<path d="M98 120L112 70" stroke="#26251f" stroke-width="5"/><rect x="104" y="80" width="6" height="10" fill="#1a1a17" transform="rotate(16 107 85)"/><path d="M28 84L22 40" stroke="#222" stroke-width="1.5"/>`;
  // shemagh / scarf
  o += `<path d="M38 70C44 82 76 82 82 70L84 80C74 90 46 90 36 80Z" fill="${P.scarf[0]}"/>`
    + `<path d="M40 76C50 82 70 82 80 76M39 80C50 86 70 86 81 80" stroke="${P.scarf[1]}" stroke-width="1.5" stroke-dasharray="3 2" fill="none" opacity=".8"/>`;
  // head: balaclava (no face), goggles, headset + boom mic
  o += `<ellipse cx="60" cy="58" rx="17" ry="20" fill="#2a2b26"/><ellipse cx="60" cy="58" rx="17" ry="20" fill="url(#${id}s)"/>`
    + `<rect x="44" y="53" width="32" height="9" rx="4.5" fill="url(#${id}v)"/><path d="M43 57H35M77 57H85" stroke="#1d1d1a" stroke-width="3"/>`
    + `<circle cx="40" cy="60" r="6" fill="#33352e"/><path d="M40 64Q42 72 52 71" stroke="#1d1d1a" stroke-width="1.6" fill="none"/><circle cx="53" cy="71" r="2" fill="#1d1d1a"/>`;
  if (k === 'sniper') { // ghillie hood instead of a helmet
    o += `<path d="M30 60C28 30 44 18 60 18S92 30 90 60L84 52C80 40 72 36 60 36S40 40 36 52Z" fill="${cm[1]}"/>`;
    const d = ['', '', '', '']; for (let i = 0; i < 40; i++) { const x = n(28 + R() * 64), y = n(16 + R() * 40 + (Math.abs(x - 60) > 22 ? 20 : 0)); d[i & 3] += `M${x} ${y}l${n(R() * 6 - 3)} ${n(5 + R() * 8)}`; }
    o += d.map((q, i) => `<path d="${q}" stroke="${[cm[0], cm[2], '#7a6a44', cm[3]][i]}" stroke-width="2" stroke-linecap="round"/>`).join('');
  } else { // helmet with cover, netting, scrim; NVG mount (US) / Ratnik shape (RU)
    o += `<g clip-path="url(#${id}h)"><rect x="30" y="14" width="60" height="42" fill="${P.hel}"/>${blobs(7 * R2, 32, 16, 52, 34, dig)}`
      + `<path d="${Array.from({ length: 9 }, (_, i) => `M${30 + i * 7} 14l-14 42M${30 + i * 7} 14l14 42`).join('')}" stroke="#1b1c16" stroke-width=".7" opacity=".45"/>`
      + `<rect x="30" y="14" width="60" height="42" fill="url(#${id}s)"/></g>`
      + `<path d="M34 47C36 53 84 53 86 47" stroke="#1b1c16" stroke-width="3" fill="none" opacity=".6"/><path d="M38 40C50 43 70 43 82 40" stroke="${P.c}" stroke-width="2" fill="none"/>`
      + (!dig || dig === 2 ? `<rect x="53" y="19" width="14" height="9" rx="2" fill="#1e1f1b"/><rect x="56" y="28" width="8" height="5" fill="#2a2b26"/><path d="M36 40H44M76 40H84" stroke="#2a2b26" stroke-width="3"/>`
        : `<path d="M33 47C30 56 32 64 36 66M87 47C90 56 88 64 84 66" stroke="${P.hel}" stroke-width="5" fill="none"/>`);
    const d = ['', '']; for (let i = 0; i < 8; i++) { const x = n(36 + R() * 48); d[i & 1] += `M${x} ${n(26 + R() * 12)}q${n(R() * 6 - 3)} 8 ${n(R() * 4 - 2)} ${n(12 + R() * 8)}`; }
    o += d.map((q, i) => `<path d="${q}" stroke="${i ? '#6e5c3e' : cm[2]}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".9"/>`).join('');
  }
  if (k === 'at') o += `<g transform="rotate(-18 92 62)"><rect x="64" y="56" width="60" height="13" rx="4" fill="#59603f"/><rect x="64" y="56" width="60" height="4" fill="#fff" opacity=".12"/><rect x="62" y="54" width="6" height="17" rx="2" fill="#33372a"/><rect x="84" y="68" width="8" height="8" fill="#2e3126"/></g>`;
  if (k === 'mortar') o += `<rect x="46" y="48" width="12" height="15" rx="3" fill="#2b2c27"/><rect x="62" y="48" width="12" height="15" rx="3" fill="#2b2c27"/><rect x="56" y="52" width="8" height="5" fill="#1d1e1a"/><circle cx="52" cy="49" r="4" fill="#3d5260"/><circle cx="68" cy="49" r="4" fill="#3d5260"/>`
    + `<ellipse cx="47" cy="66" rx="7" ry="5" fill="${P.gd}"/><ellipse cx="73" cy="66" rx="7" ry="5" fill="${P.gd}"/>`;
  return o + '</svg>';
}

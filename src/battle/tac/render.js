// COMMAND BATTLE renderer: top-down battlefield drawn from T (see model.js). Terrain is painted once into an offscreen
// canvas (patched for new craters / destroyed buildings); units, roofs, tree crowns and effects come from cached sprites.
// No per-frame shadowBlur, everything outside the view is culled. Camera: screen = (world - T.cam) * T.cam.z.
import { CS, TR, KIND, SUPPORT, rnd, terr } from './model.js';
import { MODE } from '../../core/state.js';
import { vehArt, manArt as manImg, heliArt as heliImg, droneArt, sheet, infSheet, rotorSheet, SPEC } from './art.js';
import { rrect, poly, disc, oval, lgrad, rgrad, teamCol } from '../kit.js';

const TAU = Math.PI * 2, SS = 6, MK = 1.6, VK = 1.25; // MK/VK: man / vehicle draw scale // sprite pixels per world unit
let cv, cx, VW = 390, VH = 844, DPR = 1, rt = 0;
let occT = 0, tc = null, tx, TS = 2, cacheT = null, dirty = 1, nCr = 0, crowns = [], roofs = [], bio, fogC = null, fogX, fogRef = null, fogT = 0;
let cSnap = null, cc = null, CTS = 1.5, WZ = 1, OX = 0, OY = 0; // world transform: canvas px = world * WZ + O
const SPR = new Map(), mem = new WeakMap();
const fr = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const hash = (x, y) => fr(Math.floor(x) * 0.137 + Math.floor(y) * 0.731);

// ---- biome palettes ----
const BIO = {
  temperate: { g: '#5b7536', bl: ['#6b8640', '#4f6a2e', '#728a46', '#56692f', '#7a7a44'], sp: ['#86a050', '#3f5726', '#8c7a4e'], field: [['#b0a058', '#8f8245'], ['#7f9a42', '#5f7d2e'], ['#8a7048', '#6a5434']],
    floor: '#3a5324', road: ['#54462f', '#8d7a56', '#6c5c41'], water: ['#5f5236', '#1f4152', '#2c5f73', '#5a9cb0'], crown: ['#2a5220', '#3a6a28', '#4a7c32', '#5d903d'], tree: 'leaf',
    roof: ['#9c4b36', '#82402f', '#5a626b', '#8d5c3c'], flat: 0.15, wall: ['#5e594f', '#a8a292'], hedge: ['#24401a', '#36602a', '#4a7a34'], flr: '#8a6c4a', rub: ['#77716a', '#9a948a', '#5f5a52'] },
  desert: { g: '#c7a66a', bl: ['#d3b67c', '#b99859', '#dcc08a', '#c09a5c', '#b8a070'], sp: ['#e3cc98', '#9e7f4a', '#a99872'], field: [['#8e9a52', '#6f7e3c'], ['#a8a060', '#8a8448'], ['#9a8a5a', '#7e6e44']],
    floor: '#9a8a58', road: ['#8f7650', '#b49b70', '#9c8360'], water: ['#8f7a52', '#2a5a62', '#3a7a80', '#78b2b0'], crown: ['#4a5a28', '#5e6e30', '#72823a', '#8a9848'], tree: 'palm',
    roof: ['#cbb88e', '#bba57a', '#d8c8a2', '#b09468'], flat: 0.85, wall: ['#9a8562', '#d6c39a'], hedge: ['#5a5a2a', '#6e7036', '#848a44'], flr: '#b39a72', rub: ['#b8a888', '#d4c4a2', '#8f7f62'] },
  snow: { g: '#e4e9ed', bl: ['#d6dde3', '#f2f5f7', '#cdd6de', '#e9edf0', '#c8d0d6'], sp: ['#ffffff', '#b6c0c8', '#a3a89f'], field: [['#d9dde0', '#bfc6ca'], ['#e0e3e2', '#c7cbc6'], ['#d2d8dc', '#b8c0c4']],
    floor: '#c9d2d6', road: ['#8b8676', '#b9b4a8', '#7d7768'], water: ['#9aa4aa', '#2c4a5c', '#3f6a80', '#a9c8d6'], crown: ['#1d3a2c', '#28493a', '#345a46', '#eef4f6'], tree: 'pine',
    roof: ['#6a4a3a', '#55606a', '#704a36', '#4e565e'], flat: 0.1, wall: ['#77726a', '#c3c0b8'], hedge: ['#2a3e30', '#3a5242', '#dfe8ec'], flr: '#8a7258', rub: ['#8a8680', '#b4b0aa', '#6a6660'] },
  urban: { g: '#6f7266', bl: ['#7a7c70', '#62665a', '#6b7a52', '#84857a', '#5e6a48'], sp: ['#9a9a90', '#4a4c44', '#7a8a58'], field: [['#6e8a44', '#57703a'], ['#7c8a4c', '#607038'], ['#708048', '#5a6a3a']],
    floor: '#46573a', road: ['#2c2e30', '#45484b', '#3a3c3e'], water: ['#5a5a52', '#23404c', '#2e5868', '#5a8c9c'], crown: ['#2c5022', '#3a6428', '#4b7834', '#5a8a3c'], tree: 'leaf',
    roof: ['#5b5f63', '#6e6a64', '#7a4a3a', '#4d5156'], flat: 0.7, wall: ['#5a5650', '#9c968c'], hedge: ['#28441c', '#3a5e28', '#4c7434'], flr: '#7c7264', rub: ['#7c7872', '#a29e96', '#5e5a54'] },
  jungle: { g: '#3d6a2c', bl: ['#4a7a34', '#335a24', '#558a3a', '#2e5220', '#5a7a30'], sp: ['#6a9a44', '#244018', '#6a5a36'], field: [['#7a9a3a', '#5e7e2a'], ['#8aa848', '#6a8a34'], ['#6a8a30', '#527024']],
    floor: '#2a4a1e', road: ['#5a4228', '#87683f', '#6e5232'], water: ['#4f4a2a', '#2f4a30', '#3e6040', '#7a9a6a'], crown: ['#1e4a1a', '#2c6424', '#3c7c2e', '#55963c'], tree: 'leaf',
    roof: ['#7a6a3a', '#8a7a44', '#6a4a30', '#5a6060'], flat: 0.2, wall: ['#5e5a48', '#9a9478'], hedge: ['#1e3e16', '#2e5a22', '#448032'], flr: '#7a6444', rub: ['#7a7466', '#9c9688', '#5a564a'] },
};

// ---- terrain textures (art/tac/terrain/*.webp), loaded lazily per biome; until all have settled (or if one fails) the procedural look is used ----
const TXB = { temperate: { g: 'grass', g2: 'yard', rd: 'desert-road', rb: 'rubble', fd: 'field', cr: 'crater' }, urban: { g: 'yard', g2: 'paving', rd: 'asphalt', rb: 'rubble', fd: 'field', cr: 'crater' },
  desert: { g: 'desert-ground', rd: 'desert-road', rb: 'desert-rubble', fd: 'field' }, snow: { g: 'snow-ground', rd: 'snow-road', rb: 'snow-rubble' },
  jungle: { g: 'jungle-ground', rd: 'jungle-road', rb: 'jungle-rubble', fd: 'field', cr: 'crater' } };
const TXI = {}, TXM = {}; let txWait = 0, txOn = false;
const txSet = b => TXB[b] || TXB.temperate;
function txReq(b) { // starts loading biome b's set; true once every image has loaded or failed
  let all = 1;
  for (const k of new Set([...Object.values(txSet(b)), 'water', 'hedge'])) {
    let i = TXI[k];
    if (!i) { i = TXI[k] = new Image(); i.st = 0; i.onload = () => { i.st = 1; txDone(); }; i.onerror = () => { i.st = 2; txDone(); }; i.src = 'art/tac/terrain/' + k + '.webp'; }
    if (!i.st) all = 0;
  }
  return all;
}
function txDone() { if (txWait && txReq(bio)) { txWait = 0; dirty = 1; } }
function txWrap(src, hz) { // cross-fade the tile's borders with a half-shifted copy of itself -> wraps without a seam along one axis
  const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight, cv2 = () => { const q = document.createElement('canvas'); q.width = w; q.height = h; return q; };
  const m = cv2(), s = cv2(), g = m.getContext('2d'), q = s.getContext('2d'); g.drawImage(src, 0, 0);
  for (const d of [-0.5, 0.5]) q.drawImage(src, hz ? d * w : 0, hz ? 0 : d * h);
  const gr = hz ? q.createLinearGradient(0, 0, w, 0) : q.createLinearGradient(0, 0, 0, h); [[0, 1], [0.3, 0], [0.7, 0], [1, 1]].forEach(([o, a]) => gr.addColorStop(o, `rgba(0,0,0,${a})`));
  q.globalCompositeOperation = 'destination-in'; q.fillStyle = gr; q.fillRect(0, 0, w, h); g.drawImage(s, 0, 0); return m;
}
function txPat(k, ox, oy, s = 0.25, a = 0) { // repeating pattern of a texture made seamless, s world units per texture px
  const i = TXI[k]; if (!k || !i || i.st !== 1) return null;
  const m = TXM[k] || (TXM[k] = txWrap(txWrap(i, 1), 0));
  const p = tx.createPattern(m, 'repeat'); p.setTransform(new DOMMatrix().translate(ox, oy).rotate(a).scale(s)); return p;
}
const txOv = (c, x, y, rx, ry, a, al) => { for (const k of [1, 0.8, 0.6]) { c.globalAlpha = al; oval(c, x, y, rx * k, ry * k, a); c.fill(); } }; // soft-edged blotch

// ---- sprite cache ----
function spr(key, w, h, fn, s = SS) {
  let c = SPR.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = Math.ceil(w * s); c.height = Math.ceil(h * s); c.w = w; c.h = h;
  const g = c.getContext('2d'); g.setTransform(s, 0, 0, s, w * s / 2, h * s / 2); fn(g); SPR.set(key, c); return c;
}
const wt = () => cx.setTransform(WZ, 0, 0, WZ, OX, OY);
function put(s, x, y, a = 0, k = 1, al = 1) { // sprite centred at world x,y rotated a
  const z = WZ * k, co = Math.cos(a) * z, si = Math.sin(a) * z;
  cx.setTransform(co, si, -si, co, x * WZ + OX, y * WZ + OY); if (al !== 1) cx.globalAlpha = al;
  cx.drawImage(s, -s.w / 2, -s.h / 2, s.w, s.h); if (al !== 1) cx.globalAlpha = 1;
}
// one frame of an animation sheet centred at world x,y, rotated a, size = world units per cell; leaves the world transform set
function frameAt(S, f, x, y, a, size, al = 1, src = S.i) {
  const co = Math.cos(a) * WZ, si = Math.sin(a) * WZ, c = S.c; cx.setTransform(co, si, -si, co, x * WZ + OX, y * WZ + OY); if (al !== 1) cx.globalAlpha = al;
  cx.drawImage(src, (f % S.col) * c, Math.floor(f / S.col) * c, c, c, -size / 2, -size / 2, size, size); if (al !== 1) cx.globalAlpha = 1; wt();
}
const fi = (S, t) => S.loop ? Math.floor(t / S.sec * S.n) % S.n : Math.min(S.n - 1, Math.max(0, Math.floor(t / S.sec * S.n)));
function tint(s, key, col) {
  let c = SPR.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = s.width; c.height = s.height; c.w = s.w; c.h = s.h;
  const g = c.getContext('2d'); g.drawImage(s, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); SPR.set(key, c); return c;
}
const glow = (k, c0, c1, c2) => spr('g' + k, 16, 16, c => { c.fillStyle = rgrad(c, 0, 0, 8, c0, c1, c2, 'rgba(0,0,0,0)'); c.fillRect(-8, -8, 16, 16); }, 4);
const GLOW = () => glow('w', 'rgba(255,255,240,1)', 'rgba(255,220,120,.85)', 'rgba(255,140,40,.35)');
const FIRE = () => glow('f', 'rgba(255,240,190,1)', 'rgba(255,170,60,.95)', 'rgba(200,60,15,.6)');
function puff(k, col, a0 = 0.9) { // soft billowing cloud, 32x32 world
  return spr('p' + k, 32, 32, c => {
    const r = rnd(k.length * 99 + 3);
    for (let i = 0; i < 9; i++) {
      const a = r() * TAU, d = i ? 4 + r() * 6 : 0, x = Math.cos(a) * d, y = Math.sin(a) * d, rr = i ? 6 + r() * 4 : 9;
      c.fillStyle = rgrad(c, x, y, rr, col.replace('A', a0), col.replace('A', a0 * 0.55), col.replace('A', 0));
      c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  }, 3);
}
const SMOKE = () => puff('sm', 'rgba(206,206,200,A)', 0.8), DARK = () => puff('dk', 'rgba(48,44,40,A)', 0.85), DUST = () => puff('du', 'rgba(170,148,108,A)', 0.7);

// faction kit: the ARMY (uniform camo, vehicle models) follows the campaign mode; teamCol(side) is only a small accent
const INK = 'rgba(18,16,10,.5)', ARMY = {
  us: { k: 'u', camo: ['#8a8460', '#6a6646', '#a89f78', '#4f4d37', '#bcb08c'], dig: 0, hel: '#7a7556', gear: '#7f7756', gd: '#5c553c', pack: '#6a6449',
    tank: ['#a8946c', '#84724f', '#c4b18a', '#5a4c36'], tcam: ['#9c8862', '#b4a07a'] },
  ru: { k: 'r', camo: ['#5d6a47', '#434e33', '#7b875f', '#2f3626', '#8f9a72'], dig: 1, hel: '#58633f', gear: '#4f593b', gd: '#363f2a', pack: '#48513b',
    tank: ['#5d6a44', '#465236', '#7a885a', '#2e3624'], tcam: ['#4a5638', '#7d7a58'] },
  dead: { k: 'd', camo: ['#5e5c56', '#4c4a45', '#73706a', '#3c3a36', '#86837c'], dig: 0, hel: '#55534e', gear: '#4f4d48', gd: '#3e3c38', pack: '#4a4843',
    tank: ['#34302b', '#24211d', '#46413a', '#161412'], tcam: ['#2a2622', '#3c3630'] },
  // World Conquest factions (looks from src/ui/art/*): dig 2 = Flecktarn dots; m = [tank, ifv] model
  euro: { k: 'eu', camo: ['#7f8862', '#2f3a22', '#4b3a26', '#151810', '#5b4630'], dig: 2, hel: '#6c7650', gear: '#5c6446', gd: '#414a2e', pack: '#56603f',
    tank: ['#58623e', '#434b30', '#8c9468', '#313823'], tcam: ['#5d4a31', '#1b1d15'], m: ['abrams', 'stryker'] },
  gulf: { k: 'gu', camo: ['#b9a273', '#8a8659', '#7a5a38', '#e0d1a6', '#4a3a27'], dig: 0, hel: '#a8925f', gear: '#9c8558', gd: '#6f5d3b', pack: '#8f7a52',
    tank: ['#7a7c4c', '#5f6139', '#b3b27c', '#46492b'], tcam: ['#5b4630', '#33401f'], m: ['abrams', 'stryker'] },
  east: { k: 'ea', camo: ['#66733f', '#2b3a1f', '#6a5634', '#b6b585', '#14170f'], dig: 1, hel: '#5c6838', gear: '#56603a', gd: '#3a4425', pack: '#4e5836',
    tank: ['#6d7250', '#555b3d', '#a4a77c', '#3d412b'], tcam: ['#4e5538', '#8a8a62'], m: ['t90', 'btr'] },
  south: { k: 'so', camo: ['#6c7243', '#2c3d1f', '#5a4127', '#17190f', '#b4a774'], dig: 0, hel: '#5f6a3c', gear: '#5a6240', gd: '#3c4226', pack: '#535b39',
    tank: ['#66733f', '#4d5830', '#a2aa72', '#384224'], tcam: ['#2c3d1f', '#5a4127'], m: ['abrams', 'stryker'] },
  afr: { k: 'af', camo: ['#a8936a', '#6e4b2c', '#5a6238', '#e2d2a6', '#6b5a3c'], dig: 0, hel: '#8f7c55', gear: '#7d6c4a', gd: '#5a4a31', pack: '#76664a',
    tank: ['#9a8259', '#7a6645', '#cdb68a', '#64533a'], tcam: ['#5a3f27', '#6d6a40'], m: ['abrams', 'stryker'] },
};
const PAL = {};
// World Conquest: A wears MODE.me's look, E the rival faction's (setFoe, from startTac); otherwise by campaign kit
let FOE = null; export const setFoe = f => { FOE = f; };
const facArmy = f => f.a || (f.kit === 'pact' ? 'ru' : 'us');
export const armyOf = side => MODE && MODE.me && (side === 'A' || FOE) ? facArmy(side === 'A' ? MODE.me : FOE) : ((MODE && MODE.kit === 'pact') === (side === 'A') ? 'ru' : 'us');
function pal(side) {
  const a = side === 'X' ? 'dead' : armyOf(side), c = side === 'X' ? '#3a3632' : teamCol(side), key = a + c;
  return PAL[key] || (PAL[key] = { ...ARMY[a], a, c, k: ARMY[a].k + c.slice(1, 4) });
}
// soft shading (rotation-invariant: darkened rim + texture), faint edge. sh() adds a closed path (no beginPath)
function cel(c, sh, base, tex, d = 0.7, lw = 0.3) {
  c.beginPath(); sh(); c.fillStyle = base; c.fill();
  c.save(); c.clip(); if (tex) tex(); c.lineJoin = 'round';
  c.beginPath(); sh(); c.strokeStyle = 'rgba(12,12,6,.22)'; c.lineWidth = d * 4; c.stroke(); c.strokeStyle = 'rgba(12,12,6,.3)'; c.lineWidth = d * 1.8; c.stroke();
  c.restore(); if (lw) { c.beginPath(); sh(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); }
}
const camoTex = (c, f, R, n, x0, y0, w, h, cols = f.camo) => () => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = cols[1 + (i % (cols.length - 1))]; const x = x0 + R() * w, y = y0 + R() * h;
    if (f.dig === 2) { disc(c, x, y, 0.3 + R() * 0.35); c.fill(); } else if (f.dig) { const s = 0.3 + R() * 0.4; c.fillRect(x, y, s * 2, s); c.fillRect(x + s, y + s, s, s); } else { oval(c, x, y, 0.5 + R() * 1, 0.35 + R() * 0.6, R() * 3); c.fill(); }
  }
};
const ln = (c, pts, w, col) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
const inked = (c, pts, w, col) => { c.lineCap = 'round'; c.lineJoin = 'round'; ln(c, pts, w + 0.45, INK); ln(c, pts, w, col); };
const rr_ = (c, x, y, w, h, r) => () => c.roundRect(x, y, w, h, r);
const dsk = (c, x, y, r) => () => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); };
const ov_ = (c, x, y, rx, ry) => () => { c.moveTo(x + rx, y); c.ellipse(x, y, rx, ry, 0, 0, TAU); };

// ---- soldier sprites (face +x, right hand side = +y). No faces: detail goes into camo, carrier, helmet cover, pack, weapon ----
// pose: 'ok' (walk frame fr_ 0/1), 'kn' kneeling/firing, 'prone', 'down' (wounded / dead with grey palette); wp: r|mg|at|sn|mo
function manArt(c, f, pose, wp, fr_) {
  const R = rnd(7 + wp.length * 13 + fr_), boot = '#2a261d', gl = '#3a3527';
  if (pose === 'down') {
    inked(c, [-2.5, -1, -7.5, -2.6], 1.3, f.camo[1]); inked(c, [-2.5, 1, -7.2, 2.4], 1.3, f.camo[1]);
    inked(c, [0, -2, 1.6, -5], 1.1, f.camo[0]); inked(c, [0, 2, 2.6, 4.4], 1.1, f.camo[0]);
    cel(c, ov_(c, -1.2, 0, 3.1, 2.4), f.camo[0], camoTex(c, f, R, 10, -4.5, -2.5, 7, 5));
    cel(c, rr_(c, -2.8, -1.8, 3.2, 3.6, 0.7), f.gear);
    cel(c, dsk(c, 2.4, 0, 1.25), f.gd, null, 0.4); // balaclava / hood, no face
    cel(c, dsk(c, 3.8, -3.4, 1.5), f.hel, null, 0.4); // helmet dropped beside
    c.lineCap = 'butt'; ln(c, [5.2, 2.2, 10, 3.4], 0.9, '#2e2d27'); return;
  }
  const prone = pose === 'prone', kn = pose === 'kn', bx = prone ? -1.3 : 0, hx = prone ? 2.6 : 0.5;
  if (prone) { inked(c, [-3, -1.1, -8.4, -2.4], 1.4, f.camo[1]); inked(c, [-3, 1.1, -8.4, 2], 1.4, f.camo[1]); c.fillStyle = boot; disc(c, -8.8, -2.5, 0.8); c.fill(); disc(c, -8.8, 2.1, 0.8); c.fill(); }
  else if (kn) { inked(c, [0, -1.4, 2.8, -2.4], 1.4, f.camo[1]); inked(c, [-0.6, 1.4, -3.9, 1.8], 1.4, f.camo[1]); c.fillStyle = boot; disc(c, -4.3, 1.8, 0.8); c.fill(); }
  else { const s = fr_ ? -1 : 1; c.fillStyle = boot; oval(c, 1.7 * s, -1.5, 1.2, 0.75); c.fill(); oval(c, -1.5 * s, 1.5, 1.2, 0.75); c.fill(); }
  if (wp !== 'sn') cel(c, rr_(c, bx - 4.4, -2.3, 2.8, 4.6, 0.9), f.pack, () => { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(bx - 4.4, -0.2, 2.8, 0.4); c.fillStyle = f.gd; c.fillRect(bx - 4.2, -2.1, 1, 1.4); c.fillRect(bx - 4.2, 0.7, 1, 1.4); }, 0.5);
  cel(c, ov_(c, bx, 0, prone ? 3.2 : 2.4, 3.5), f.camo[0], camoTex(c, f, R, 16, bx - 3.5, -3.8, 7, 7.6));
  cel(c, rr_(c, bx - 1.9, -2.15, 3.8, 4.3, 0.9), f.gear, () => { c.fillStyle = f.gd; for (let i = -1; i <= 1; i++) c.fillRect(bx + 1.05, i * 1.25 - 0.5, 0.75, 1); c.fillRect(bx - 1.9, -0.25, 3.8, 0.5); c.fillStyle = 'rgba(255,255,230,.18)'; c.fillRect(bx - 1.6, -1.9, 2.4, 0.5); }, 0.5);
  c.fillStyle = f.c; c.fillRect(bx - 0.9, -3.65, 1.6, 0.8); // armband accent
  const gy = 0.7, gx = prone ? 1.2 : -0.3;
  if (wp === 'mo') {
    cel(c, dsk(c, gx + 7.4, 0.2, 2), '#3c3b33', null, 0.4); cel(c, dsk(c, gx + 7.4, 0.2, 1.05), '#5b5a4c', () => { c.fillStyle = '#111'; disc(c, gx + 7.6, 0.1, 0.55); c.fill(); }, 0.3);
    inked(c, [gx + 6.4, -1.5, gx + 5, -3], 0.4, '#555'); inked(c, [gx + 6.4, 1.8, gx + 5, 3.4], 0.4, '#555');
    inked(c, [bx + 0.4, -2.9, gx + 3.4, -1.4, gx + 6, -0.8], 1.1, f.camo[0]); inked(c, [bx + 0.4, 2.9, gx + 3.4, 1.8, gx + 6, 1.2], 1.1, f.camo[0]);
  } else {
    if (wp === 'at') { c.lineCap = 'butt'; ln(c, [gx - 4.4, 2.3, gx + 6.4, 2.3], 2.1, INK); ln(c, [gx - 4, 2.3, gx + 6, 2.3], 1.6, '#5c6444'); ln(c, [gx - 4, 1.85, gx + 6, 1.85], 0.4, '#808a64'); c.fillStyle = '#33372a'; c.fillRect(gx + 1, 1.3, 1.6, 2); c.fillRect(gx - 4.3, 1.4, 0.7, 1.8); c.fillRect(gx + 5.4, 1.4, 0.7, 1.8); }
    const L = wp === 'mg' ? 8.4 : wp === 'sn' ? 9.6 : wp === 'at' ? 4.5 : 6.6, w = wp === 'mg' ? 1.1 : 0.75;
    c.lineCap = 'butt'; ln(c, [gx, gy, gx + L, gy], w + 0.5, INK); ln(c, [gx, gy, gx + L, gy], w, '#2e2d27'); ln(c, [gx + 0.3, gy - w * 0.25, gx + L * 0.7, gy - w * 0.25], 0.25, '#77776a');
    if (wp === 'sn' || wp === 'r') { c.fillStyle = '#151513'; c.fillRect(gx + 2, gy - 0.6, wp === 'sn' ? 2.8 : 1.4, 1.2); }
    if (wp === 'mg') { inked(c, [gx + L - 0.6, gy, gx + L + 0.6, gy - 1.6], 0.3, '#333'); inked(c, [gx + L - 0.6, gy, gx + L + 0.6, gy + 1.6], 0.3, '#333'); cel(c, rr_(c, gx + 1.6, gy + 0.6, 1.8, 1.4, 0.3), '#5a6040', null, 0.3, 0.25); ln(c, [gx + 2.4, gy + 0.6, gx + 3.2, gy], 0.5, '#c8a040'); }
    if (wp === 'at') { inked(c, [bx + 0.4, -2.9, gx + 2.2, -0.6, gx + 3.8, gy], 1.05, f.camo[0]); inked(c, [bx + 0.3, 2.9, gx + 1.8, 2.3], 1.05, f.camo[0]); }
    else { inked(c, [bx + 0.4, -2.9, gx + 2.6, -0.9, gx + (wp === 'mg' ? 4.6 : 4), gy - 0.2], 1.05, f.camo[0]); inked(c, [bx + 0.2, 2.9, gx + 1.4, 2, gx + 1.8, gy + 0.3], 1.05, f.camo[0]); }
    c.fillStyle = gl; disc(c, gx + (wp === 'mg' ? 4.6 : 4), gy - 0.2, 0.55); c.fill(); disc(c, gx + 1.8, gy + 0.3, 0.55); c.fill();
  }
  const hr = 2.05; // helmet: camo cover + netting + scrim strips, band accent, NVG mount (US)
  cel(c, dsk(c, hx, 0, hr), f.hel, () => {
    camoTex(c, f, R, 8, hx - hr, -hr, hr * 2, hr * 2)();
    c.strokeStyle = 'rgba(20,20,12,.4)'; c.lineWidth = 0.14; c.beginPath(); for (let k = -3; k <= 3; k++) { c.moveTo(hx + k * 0.75 - 3, -3); c.lineTo(hx + k * 0.75 + 3, 3); c.moveTo(hx + k * 0.75 + 3, -3); c.lineTo(hx + k * 0.75 - 3, 3); } c.stroke();
    c.lineCap = 'round'; for (let k = 0; k < 7; k++) { const a = R() * TAU, d = R() * hr * 0.8; c.strokeStyle = k & 1 ? '#7a6644' : f.camo[2]; c.lineWidth = 0.35; c.beginPath(); c.moveTo(hx + Math.cos(a) * d, Math.sin(a) * d); c.lineTo(hx + Math.cos(a) * d + 0.8, Math.sin(a) * d + 0.5); c.stroke(); }
    c.fillStyle = 'rgba(255,255,235,.16)'; disc(c, hx - 0.3, -0.3, 1); c.fill();
  }, 0.55, 0.3);
  c.strokeStyle = f.c; c.lineWidth = 0.3; c.beginPath(); c.arc(hx, 0, hr - 0.45, 2.2, 4.1); c.stroke();
  if (f.a === 'us') { c.fillStyle = '#1c1c18'; c.fillRect(hx + hr - 0.9, -0.45, 1.1, 0.9); }
  if (wp === 'sn') {
    c.lineCap = 'round'; for (let k = 0; k < 46; k++) { const a = R() * TAU, d = R() * 3.6, x = bx - 0.6 + Math.cos(a) * d * 1.1, y = Math.sin(a) * d; c.strokeStyle = [f.camo[1], f.camo[2], '#7a6a44', f.camo[3]][k & 3]; c.lineWidth = 0.45; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 0.9 + R() * 0.4, y + (R() - 0.5) * 1.2); c.stroke(); }
  }
}
const manSpr = (side, pose, wp, fr_ = 0) => { const f = pal(side); return spr(`m${f.k}${pose}${wp}${fr_}`, 26, 18, c => manArt(c, f, pose, wp, fr_), 6); };
// long soft ground shadow (sun low, upper left): drawn rotated along SA, origin at the feet
const shSpr = () => spr('shm', 20, 8, c => { c.fillStyle = rgrad(c, 0, 0, 9, 'rgba(14,18,30,.62)', 'rgba(14,18,30,.5)', 'rgba(14,18,30,0)'); c.save(); c.scale(1, 0.38); disc(c, 0, 0, 9); c.fill(); c.restore(); }, 4);

// ---- vehicle sprites (face +x). model: abrams | t90 | stryker | btr; ph = track animation frame ----
const MODEL = (side, ifv) => { const a = side === 'X' ? 'us' : armyOf(side); return ARMY[a].m ? ARMY[a].m[ifv ? 1 : 0] : ifv ? (a === 'ru' ? 'btr' : 'stryker') : (a === 'ru' ? 't90' : 'abrams'); };
const DIM = { abrams: [16.5, 8.7], t90: [14, 8.3], stryker: [13.5, 6.6], btr: [14, 6.4] };
function hullArt(c, f, md, ph) {
  const [L, W] = DIM[md], [b0, b1, b2] = f.tank, R = rnd(md.length * 31), trk = md === 'abrams' || md === 't90';
  if (trk) for (const s of [-1, 1]) {
    const y0 = s > 0 ? W - 3.2 : -W;
    c.fillStyle = '#26241e'; c.beginPath(); c.roundRect(-L - 0.4, y0, L * 2 + 0.8, 3.2, 1.3); c.fill();
    c.fillStyle = '#4a463b'; for (let x = -L + 0.2 + ph * 0.47; x < L; x += 1.4) c.fillRect(x, y0 + 0.35, 0.6, 2.5);
    c.fillStyle = '#5d584a'; c.fillRect(-L, y0 + 1.4, L * 2, 0.4);
  } else for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = -L + 2.6 + i * (L * 2 - 5.2) / 3 + (i > 1 ? 0.6 : 0); cel(c, rr_(c, x - 1.6, s > 0 ? W - 2.2 : -W - 0.4, 3.2, 2.6, 0.9), '#24231e', () => { c.fillStyle = '#3d3a32'; for (let k = 0; k < 3; k++) c.fillRect(x - 1.3 + ((k + ph) % 3) * 1.05, -W - 1, 0.45, W * 2 + 2); }, 0.3, 0.3);
  }
  const tex = camoTex(c, { dig: 0 }, R, 14, -L, -W, L * 2, W * 2, [b0, ...f.tcam]);
  if (md === 'abrams') {
    cel(c, () => c.rect(-L + 0.4, -W + 0.6, L * 2 - 0.8, 2.4), b1, null, 0.4); cel(c, () => c.rect(-L + 0.4, W - 3, L * 2 - 0.8, 2.4), b1, null, 0.4);
    for (const y of [-W + 1.8, W - 1.8]) { c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 0.25; c.beginPath(); for (let x = -L + 3; x < L; x += 4.2) { c.moveTo(x, y - 1.2); c.lineTo(x, y + 1.2); } c.stroke(); }
    cel(c, () => c.rect(-L + 0.6, -W + 3, L * 2 - 1.2, W * 2 - 6), b0, tex, 0.8);
    cel(c, () => { c.moveTo(L - 0.6, -W + 3); c.lineTo(L + 0.6, -W + 4.2); c.lineTo(L + 0.6, W - 4.2); c.lineTo(L - 0.6, W - 3); c.lineTo(L - 3.4, W - 3); c.lineTo(L - 3.4, -W + 3); c.closePath(); }, b2, null, 0.4);
    cel(c, dsk(c, L - 2, 0, 0.9), b1, null, 0.3);
    cel(c, () => c.rect(-L + 0.8, -W + 3.6, 7.6, W * 2 - 7.2), b1, () => { c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.25; c.beginPath(); for (let x = -L + 1.2; x < -L + 8.4; x += 0.7) { c.moveTo(x, -W + 3.6); c.lineTo(x, W - 3.6); } c.stroke(); }, 0.4);
    c.fillStyle = f.c; c.fillRect(L - 6, -W + 0.9, 2.6, 0.9); c.fillRect(L - 6, W - 1.8, 2.6, 0.9);
  } else if (md === 't90') {
    cel(c, () => c.rect(-L + 0.2, -W + 0.4, L * 2 - 0.4, 1.4), '#2f3a24', null, 0.3); cel(c, () => c.rect(-L + 0.2, W - 1.8, L * 2 - 0.4, 1.4), '#2f3a24', null, 0.3);
    cel(c, () => { c.moveTo(-L + 0.6, -W + 2.4); c.lineTo(L - 2.6, -W + 2.4); c.lineTo(L + 0.4, -W + 3.6); c.lineTo(L + 0.4, W - 3.6); c.lineTo(L - 2.6, W - 2.4); c.lineTo(-L + 0.6, W - 2.4); c.closePath(); }, b0, tex, 0.8);
    for (let i = -3; i <= 3; i++) cel(c, rr_(c, L - 3.6 + Math.abs(i) * 0.35, i * 1.45 - 0.62, 1.7, 1.25, 0.2), b2, null, 0.25, 0.25); // ERA chevron
    cel(c, () => c.rect(-L + 0.8, -W + 3.2, 6.4, W * 2 - 6.4), b1, () => { c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.25; c.beginPath(); for (let y = -W + 3.6; y < W - 3.2; y += 0.7) { c.moveTo(-L + 0.8, y); c.lineTo(-L + 7.2, y); } c.stroke(); }, 0.4);
    for (const s of [-1, 1]) cel(c, ov_(c, -L - 0.6, s * 2.6, 1.2, 1.9), '#4c5536', () => { c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(-L - 1.8, s * 2.6 - 0.2, 2.4, 0.4); }, 0.4); // fuel drums
    cel(c, dsk(c, L - 4.6, 0, 0.85), b1, null, 0.3);
    c.fillStyle = f.c; c.fillRect(-L + 8, -W + 0.6, 2.6, 0.9); c.fillRect(-L + 8, W - 1.5, 2.6, 0.9);
  } else if (md === 'stryker') {
    cel(c, () => { c.moveTo(-L, -W + 0.4); c.lineTo(L - 3.2, -W + 0.4); c.lineTo(L + 0.4, -W + 2.4); c.lineTo(L + 0.4, W - 2.4); c.lineTo(L - 3.2, W - 0.4); c.lineTo(-L, W - 0.4); c.closePath(); }, b0, tex, 0.8);
    cel(c, () => c.rect(L - 3.2, -W + 1.4, 2.8, W * 2 - 2.8), b2, null, 0.3);
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 0.3; c.beginPath(); c.moveTo(-L + 1, -W + 1.6); c.lineTo(L - 4, -W + 1.6); c.moveTo(-L + 1, W - 1.6); c.lineTo(L - 4, W - 1.6); c.stroke();
    for (const [x, y] of [[-L + 3, -2], [-L + 3, 2], [L - 5.4, -3]]) cel(c, dsk(c, x, y, 1.2), b1, null, 0.3);
    cel(c, () => c.rect(-L - 0.2, -2.6, 1.4, 5.2), b1, null, 0.3); c.fillStyle = f.c; c.fillRect(-L + 5, -W + 0.6, 2.4, 0.8);
  } else {
    cel(c, () => { c.moveTo(-L, -W + 0.6); c.lineTo(L - 4, -W + 0.4); c.lineTo(L + 0.6, -1.4); c.lineTo(L + 0.6, 1.4); c.lineTo(L - 4, W - 0.4); c.lineTo(-L, W - 0.6); c.closePath(); }, b0, tex, 0.8);
    cel(c, () => { c.moveTo(L - 4, -W + 1.2); c.lineTo(L - 0.3, -1); c.lineTo(L - 0.3, 1); c.lineTo(L - 4, W - 1.2); c.closePath(); }, b2, null, 0.3);
    for (const s of [-1, 1]) { cel(c, rr_(c, L - 7.6, s * 2.4 - 0.7, 2, 1.4, 0.3), '#2a3238', null, 0.2); cel(c, dsk(c, -L + 4, s * 2.6, 1.1), b1, null, 0.3); }
    cel(c, () => c.rect(-L + 0.6, -3.6, 4, 7.2), b1, () => { c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.25; c.beginPath(); for (let x = -L + 1; x < -L + 4.6; x += 0.7) { c.moveTo(x, -3.6); c.lineTo(x, 3.6); } c.stroke(); }, 0.3);
    c.fillStyle = f.c; c.fillRect(-L + 7, -W + 0.8, 2.4, 0.8);
  }
}
function crew(c, f, x, y) { cel(c, dsk(c, x, y, 1.75), '#22211b', null, 0.3); cel(c, dsk(c, x, y, 1.05), f.hel, () => { c.fillStyle = f.camo[3]; c.fillRect(x - 0.6, y - 0.2, 0.7, 0.5); }, 0.35); }
function turretArt(c, f, md) {
  const [b0, b1, b2] = f.tank, R = rnd(md.length * 17), tex = camoTex(c, { dig: 0 }, R, 8, -9, -7, 18, 14, [b0, ...f.tcam]);
  if (md === 'abrams') {
    cel(c, () => c.rect(-10.6, -5.4, 5, 10.8), '#3a3628', () => { c.strokeStyle = b2; c.lineWidth = 0.3; c.beginPath(); for (let x = -10.2; x < -5.6; x += 1.1) { c.moveTo(x, -5.4); c.lineTo(x, 5.4); } for (let y = -4.8; y < 5.4; y += 1.3) { c.moveTo(-10.6, y); c.lineTo(-5.6, y); } c.stroke(); c.fillStyle = '#6a6a4a'; c.fillRect(-10, -4.4, 2.2, 4); c.fillStyle = '#7a5a3a'; c.fillRect(-8.6, 1.2, 2.4, 3.2); }, 0.3); // bustle rack
    cel(c, () => { c.moveTo(8, -1.5); c.lineTo(4.6, -6.1); c.lineTo(-5, -6.2); c.lineTo(-6.2, -5); c.lineTo(-6.2, 5); c.lineTo(-5, 6.2); c.lineTo(4.6, 6.1); c.lineTo(8, 1.5); c.closePath(); }, b0, tex, 0.9);
    c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 0.3; c.beginPath(); c.moveTo(4.6, -6); c.lineTo(3.4, -1.8); c.moveTo(4.6, 6); c.lineTo(3.4, 1.8); c.stroke();
    cel(c, () => c.rect(2.2, -4.4, 2, 1.6), '#2e2c26', () => { c.fillStyle = '#5a8aa0'; c.fillRect(3.4, -4.1, 0.6, 1); }, 0.2);
    cel(c, () => c.rect(-1.4, -2.2, 1.6, 1.4), b1, null, 0.2);
    crew(c, f, -2.2, 2.7); cel(c, () => c.rect(-1, 3.6, 2.6, 1.6), '#33322a', null, 0.2);
    cel(c, dsk(c, -2.4, -3.4, 1.5), b1, null, 0.3); inked(c, [-1.6, -4.2, 1.4, -5], 0.35, '#2a2a22');
    c.fillStyle = f.c; c.fillRect(-5.4, 5.2, 2.6, 0.8); c.fillRect(-5.4, -6, 2.6, 0.8);
  } else if (md === 't90') {
    c.strokeStyle = '#2a2a20'; c.lineWidth = 0.45; c.beginPath(); for (let x = -9.2; x < -5.8; x += 1) { c.moveTo(x, -5); c.lineTo(x, 5); } c.moveTo(-9.4, -5); c.lineTo(-9.4, 5); c.moveTo(-9.4, -5); c.lineTo(-6, -5); c.moveTo(-9.4, 5); c.lineTo(-6, 5); c.stroke(); // slat cage
    cel(c, () => c.rect(-7.2, -4, 2, 8), b1, null, 0.3);
    cel(c, () => { c.moveTo(6.8, -1.6); c.lineTo(5, -4.8); c.quadraticCurveTo(1, -6.8, -4.6, -5.4); c.quadraticCurveTo(-6.4, 0, -4.6, 5.4); c.quadraticCurveTo(1, 6.8, 5, 4.8); c.lineTo(6.8, 1.6); c.closePath(); }, b0, tex, 0.9);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = 5.6 - i * 1.5 - j * 0.3, y = s * (1.9 + i * 0.75 + j * 1.15); cel(c, rr_(c, x - 0.7, y - 0.5, 1.4, 1, 0.15), b2, null, 0.2, 0.2); } // Relikt ERA
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { c.fillStyle = '#2a2a22'; c.fillRect(1 - i * 0.9, s * 5.6 - 0.3, 0.6, 0.9); }
    crew(c, f, -1.6, -2.4); inked(c, [-0.8, -3.4, 2, -3.9], 0.35, '#2a2a22'); cel(c, dsk(c, -1.6, 2.6, 1.3), b1, null, 0.3);
    c.fillStyle = f.c; c.fillRect(-4.4, 4.6, 2.2, 0.8); c.fillRect(-4.4, -5.4, 2.2, 0.8);
  } else if (md === 'stryker') {
    cel(c, rr_(c, -2.8, -2.6, 5.4, 5.2, 0.8), b1, null, 0.4); cel(c, () => c.rect(-1, -1.8, 2.6, 1.8), '#2b2a24', () => { c.fillStyle = '#5a8aa0'; c.fillRect(1, -1.5, 0.5, 1.2); }, 0.2);
    crew(c, f, -3.6, 3); c.fillStyle = f.c; c.fillRect(-2.4, 2.4, 1.6, 0.7);
  } else {
    cel(c, () => { c.moveTo(4, -1.6); c.lineTo(1.6, -3.8); c.lineTo(-3.2, -3.6); c.lineTo(-4, 0); c.lineTo(-3.2, 3.6); c.lineTo(1.6, 3.8); c.lineTo(4, 1.6); c.closePath(); }, b0, tex, 0.6);
    cel(c, dsk(c, -1.4, -1.6, 1), b1, null, 0.2); c.fillStyle = f.c; c.fillRect(-2.6, 2.4, 1.8, 0.7);
  }
}
const GUN = { abrams: [6.8, 23.5, 1.5], t90: [6, 22, 1.35], stryker: [2.4, 11, 0.7], btr: [3.6, 13, 0.75] };
function gunArt(c, f, md) {
  const [x0, x1, w] = GUN[md], col = f.tank[1], hl = f.tank[2];
  c.lineCap = 'butt'; ln(c, [x0, 0, x1, 0], w + 0.5, INK); ln(c, [x0, 0, x1, 0], w, col); ln(c, [x0, -w * 0.25, x1 - 1, -w * 0.25], w * 0.3, hl);
  if (md === 'abrams') { cel(c, () => c.rect(x0 + 7, -1.15, 3.2, 2.3), col, null, 0.3); cel(c, () => c.rect(x0 - 1.6, -2, 2.4, 4), f.tank[0], null, 0.3); }
  if (md === 't90') { for (const k of [4, 8, 12]) { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x0 + k, -0.8, 0.35, 1.6); } cel(c, () => c.rect(x0 - 1.4, -2.2, 2.2, 4.4), f.tank[0], null, 0.3); }
  cel(c, () => c.rect(x1 - 1.8, -w * 0.8, 1.9, w * 1.6), '#26251f', () => { c.fillStyle = '#5a564a'; c.fillRect(x1 - 1.4, -w * 0.8, 0.4, w * 1.6); }, 0.2); // muzzle brake
}
const hullSpr = (side, ifv, ph = 0) => { const f = pal(side), md = MODEL(side, ifv); return spr(`h${f.k}${md}${ph}`, 40, 24, c => hullArt(c, f, md, ph), 6); };
const turSpr = (side, ifv) => { const f = pal(side), md = MODEL(side, ifv); return spr(`t${f.k}${md}`, 24, 18, c => turretArt(c, f, md), 6); };
const gunSpr = (side, ifv) => { const f = pal(side), md = MODEL(side, ifv); return spr(`g${f.k}${md}`, 52, 6, c => gunArt(c, f, md), 6); };

// ---- trees ----
function crownArt(c, r, B, seed) {
  const R = rnd(seed), [d0, d1, d2, d3] = B.crown;
  if (B.tree === 'pine') {
    for (const [k, col] of [[1, d0], [0.78, d1], [0.52, d2]]) { c.fillStyle = col; c.beginPath(); for (let i = 0; i < 18; i++) { const a = i * TAU / 18 + seed, d = r * k * (i & 1 ? 0.55 : 1); c.lineTo(Math.cos(a) * d, Math.sin(a) * d); } c.fill(); }
    c.fillStyle = 'rgba(240,246,250,.85)'; for (let i = 0; i < 7; i++) { const a = R() * TAU, d = R() * r * 0.75; oval(c, Math.cos(a) * d - 0.5, Math.sin(a) * d - 0.5, 1.4 + R(), 0.9, a); c.fill(); }
    return;
  }
  if (B.tree === 'palm') {
    c.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + R() * 0.4, ex = Math.cos(a) * r, ey = Math.sin(a) * r, mx = ex * 0.5 - ey * 0.12, my = ey * 0.5 + ex * 0.12;
      c.strokeStyle = i & 1 ? d1 : d2; c.lineWidth = 2.2; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(mx, my, ex, ey); c.stroke();
      c.strokeStyle = d3; c.lineWidth = 0.6; c.stroke();
    }
    c.fillStyle = '#6a5232'; disc(c, 0, 0, 1.6); c.fill(); return;
  }
  c.fillStyle = d0; disc(c, 0, 0, r); c.fill();
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + R() * 0.5, d = r * 0.55, br = r * (0.42 + R() * 0.12); c.fillStyle = rgrad(c, Math.cos(a) * d - br * 0.3, Math.sin(a) * d - br * 0.3, br * 1.3, d2, d1, d0); disc(c, Math.cos(a) * d, Math.sin(a) * d, br); c.fill(); }
  c.fillStyle = rgrad(c, -r * 0.25, -r * 0.25, r * 0.7, d3, d2, 'rgba(0,0,0,0)'); disc(c, -r * 0.1, -r * 0.1, r * 0.6); c.fill();
  c.fillStyle = 'rgba(255,255,220,.13)'; for (let i = 0; i < 6; i++) { const a = -2.4 + R() * 1.6, d = r * (0.3 + R() * 0.5); disc(c, Math.cos(a) * d, Math.sin(a) * d, 0.8 + R() * 1.2); c.fill(); }
  c.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 5; i++) { const a = 0.4 + R() * 1.6, d = r * (0.4 + R() * 0.45); disc(c, Math.cos(a) * d, Math.sin(a) * d, 0.8 + R()); c.fill(); }
}

// ---- low sun from the upper left: long soft shadows down-right; 3/4 view fakes height by lifting things up-left on screen ----
const SUN = [1.1, 0.68], SA = Math.atan2(SUN[1], SUN[0]), SK = -0.22, UP = -0.8;
const WALLC = { temperate: ['#b8a68a', '#a5876a', '#c4b49a', '#9a7a62'], desert: ['#cdb48a', '#c2a679', '#d6c19a', '#bfa074'], snow: ['#9a6e4c', '#8a5e40', '#7a6a5a', '#a8825e'], urban: ['#a29c90', '#8e8a82', '#b4ab98', '#7e7468'], jungle: ['#b0a27e', '#9c8e6a', '#c0b090'] };
const TRK = { snow: 'rgba(104,118,136,.3)', desert: 'rgba(116,88,52,.24)', urban: 'rgba(30,30,30,.12)' };
const bldH = b => 8 + fr(b.x * 0.71 + b.y * 0.37) * 8 + Math.min(8, b.w * b.h / 300);
function blockSpr(b, B, flat) { // extruded building: east wall, south wall (windows, door), roof on top
  const H = bldH(b), rx = SK * H, ry = UP * H, pad = 2, S = 3, w = b.w, h = b.h;
  const cvs = document.createElement('canvas'); cvs.w = w - rx + pad * 2; cvs.h = h - ry + pad * 2; cvs.width = Math.ceil(cvs.w * S); cvs.height = Math.ceil(cvs.h * S); cvs.ox = rx - pad; cvs.oy = ry - pad;
  const c = cvs.getContext('2d'), R = rnd((b.x * 3 + b.y * 5) | 0), wl = WALLC[bio] || WALLC.temperate, col = wl[(R() * wl.length) | 0], fl = Math.max(1, Math.round(H / 7)), des = bio === 'desert';
  c.setTransform(S, 0, 0, S, (pad - rx) * S, (pad - ry) * S);
  const face = (ox, oy, ux, uy, n, k) => {
    c.save(); c.transform(ux, uy, rx, ry, ox, oy);
    c.fillStyle = lgrad(c, 0, 0, 0, 1, shadeC(col, k * 0.72), shadeC(col, k)); c.fillRect(0, 0, 1, 1);
    const nx = Math.max(1, Math.round(n / (des ? 8 : 6))), door = (R() * nx) | 0;
    for (let f = 0; f < fl; f++) for (let i = 0; i < nx; i++) {
      const u = (i + 0.32) / nx, v = (f + 0.28) / fl, ww = (des ? 0.26 : 0.36) / nx, wh = 0.42 / fl;
      if (f === 0 && i === door) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(u - 0.03 / nx, 0, ww + 0.06 / nx, 0.66 / fl); c.fillStyle = '#3a2c20'; c.fillRect(u, 0, ww, 0.6 / fl); continue; }
      c.fillStyle = shadeC(col, k * 1.15); c.fillRect(u - 0.04 / nx, v - 0.05 / fl, ww + 0.08 / nx, wh + 0.1 / fl);
      c.fillStyle = des ? '#2e2620' : '#2a3038'; c.fillRect(u, v, ww, wh); c.fillStyle = des ? 'rgba(0,0,0,0)' : 'rgba(150,170,190,.35)'; c.fillRect(u, v + wh * 0.55, ww, wh * 0.45);
    }
    c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, 0.96, 1, 0.04); c.restore();
  };
  face(w, 0, 0, h, h, 0.6); face(0, h, w, 0, w, 0.86);
  const rs = roofSpr(b, B, flat); c.drawImage(rs, rx - 2, ry - 2, rs.w, rs.h);
  c.strokeStyle = 'rgba(255,250,235,.25)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(rx, ry + h); c.lineTo(rx, ry); c.lineTo(rx + w, ry); c.stroke();
  return cvs;
}
// canopy layer = tree crowns + building blocks, y-sorted, painted once; a region is repainted when a building's see-through state changes
function paintCanopy(x0, y0, x1, y1) {
  const g = cc.getContext('2d'), B = BIO[bio] || BIO.temperate; g.setTransform(CTS, 0, 0, CTS, 0, 0); g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.clearRect(x0, y0, x1 - x0, y1 - y0);
  let ri = 0; const blk = r => { if (r.dead) return; const b = r.b, q = r.s; if (b.x + q.ox > x1 || b.x + b.w < x0 || b.y + q.oy > y1 || b.y + b.h < y0) return; g.globalAlpha = r.occ ? 0.3 : 1; g.drawImage(q, b.x + q.ox, b.y + q.oy, q.w, q.h); };
  for (const t of crowns) {
    const k = t.r / 13.5, px = t.x + SK * t.h, py = t.y + UP * t.h, rr = 15 * k; if (px + rr < x0 || px - rr > x1 || py + rr < y0 || py - rr > y1) continue;
    while (ri < roofs.length && roofs[ri].b.y + roofs[ri].b.h < t.y) blk(roofs[ri++]);
    g.globalAlpha = 0.92; g.drawImage(spr(`c${bio}${t.v}`, 30, 30, q => crownArt(q, 13.5, B, t.v * 1.7 + 0.3), 4), px - rr, py - rr, rr * 2, rr * 2);
  }
  while (ri < roofs.length) blk(roofs[ri++]);
  g.restore();
}
function trackMark(x, y, a, ifv) {
  if (!tx) return; const W = (ifv ? 5.2 : 6.6) * VK, co = Math.cos(a), si = Math.sin(a); tx.fillStyle = TRK[bio] || 'rgba(48,38,22,.18)';
  for (const sd of [-1, 1]) { tx.save(); tx.translate(x - si * W * sd, y + co * W * sd); tx.rotate(a); tx.fillRect(-2.2, -1.4, 4.4, 2.8); tx.restore(); }
}

// ---- terrain cache ----
function paintTerrain(T) {
  bio = T.bio || 'temperate'; const B = BIO[bio] || BIO.temperate, W = T.W, H = T.H, gw = T.gw, gh = T.gh, R = rnd((T.seed || 7) + 11);
  if (!tc) { tc = document.createElement('canvas'); }
  TS = Math.min(2, Math.max(1, DPR)); tc.width = Math.ceil(W * TS); tc.height = Math.ceil(H * TS); tx = tc.getContext('2d'); tx.setTransform(TS, 0, 0, TS, 0, 0);
  const c = tx, at = (i, j) => (i < 0 || j < 0 || i >= gw || j >= gh ? -1 : T.c[j * gw + i]);
  const tok = txReq(bio), X = txSet(bio), pt = (k, s, a) => tok ? txPat(k, R() * 400, R() * 400, s, a) : null; txWait = !tok; txOn = tok;
  const gp = pt(X.g); c.fillStyle = gp || B.g; c.fillRect(0, 0, W, H);
  if (gp) { c.fillStyle = pt(X.g2 || X.g, 0.25, 90); for (let i = 0; i < W * H / 9000; i++) txOv(c, R() * W, R() * H, 25 + R() * 50, 15 + R() * 30, R() * 3, X.g2 ? 0.22 : 0.3); } // break up repetition
  for (let i = 0; i < 1500; i++) { c.globalAlpha = (0.18 + R() * 0.2) * (gp ? 0.45 : 1); c.fillStyle = B.bl[i % B.bl.length]; oval(c, R() * W, R() * H, 10 + R() * 40, 6 + R() * 24, R() * 3); c.fill(); }
  c.globalAlpha = gp ? 0.25 : 0.5; for (let i = 0; i < 9000; i++) { c.fillStyle = B.sp[i % 3]; c.fillRect(R() * W, R() * H, 0.6 + R() * 1.1, 0.6 + R() * 1.1); }
  if (bio === 'urban') { c.globalAlpha = 0.12; c.strokeStyle = '#2a2c28'; c.lineWidth = 0.5; for (let i = 0; i < 260; i++) { const x = R() * W, y = R() * H, l = 6 + R() * 20; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l * (R() - 0.5), y + l * (R() - 0.5)); c.stroke(); } }
  c.globalAlpha = 1;
  // network of cells: strokes between centres of neighbouring matching cells -> organic blobs
  const net = (set, w, col, dx = 0, dy = 0, al = 1) => {
    c.beginPath();
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      if (!set.includes(at(i, j))) continue; const x = i * CS + CS / 2 + dx, y = j * CS + CS / 2 + dy;
      c.moveTo(x, y); c.lineTo(x + 0.01, y);
      for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) if (set.includes(at(i + a, j + b))) { c.moveTo(x, y); c.lineTo(x + a * CS, y + b * CS); }
    }
    c.globalAlpha = al; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = col; c.stroke(); c.globalAlpha = 1;
  };
  const each = (code, fn) => { for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (at(i, j) === code) fn(i, j, i * CS, j * CS); };
  // fields (patchwork of crops with rows)
  const fp = [0, 1].map(h => pt(X.fd, 0.22, h * 90));
  each(TR.FIELD, (i, j, x, y) => {
    const p = ((i / 6 | 0) * 7 + (j / 5 | 0) * 3) % 3, [f0, f1] = B.field[p], hor = ((i / 6 | 0) + (j / 5 | 0)) & 1;
    if (fp[0]) { c.fillStyle = fp[hor]; c.fillRect(x, y, CS, CS); c.globalAlpha = 0.4; c.fillStyle = f0; c.fillRect(x, y, CS, CS); c.globalAlpha = 1; return; } // crop texture, tinted per patch
    c.fillStyle = f0; c.fillRect(x, y, CS, CS); c.strokeStyle = f1; c.lineWidth = 1.1; c.beginPath();
    for (let k = 1.5; k < CS; k += 3.3) { if (hor) { c.moveTo(x, y + k); c.lineTo(x + CS, y + k); } else { c.moveTo(x + k, y); c.lineTo(x + k, y + CS); } } c.stroke();
    c.fillStyle = 'rgba(0,0,0,.08)'; for (let k = 0; k < 4; k++) c.fillRect(x + R() * CS, y + R() * CS, 1.5, 1.5);
  });
  // woods floor
  net([TR.TREES], CS * 1.6, B.floor, 0, 0, 0.55); net([TR.TREES], CS * 1.1, B.floor, 0, 0, 0.8);
  // water: bank, deep edge, body, glints
  const wd = [TR.WATER];
  net(wd, CS * 2.1, B.water[0], 0, 0, 0.7); net(wd, CS * 1.7, B.water[0]); net(wd, CS * 1.42, B.water[1]); net(wd, CS * 1.05, B.water[2]); { const wp = pt('water', 0.2); if (wp) { net(wd, CS * 1.2, wp, 0, 0, 0.85); net(wd, CS * 0.9, B.water[2], 0, 0, 0.25); } } net(wd, CS * 0.45, B.water[3], 0, 0, 0.18);
  each(TR.WATER, (i, j, x, y) => { c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 0.6; for (let k = 0; k < 2; k++) { const a = x + R() * CS, b = y + R() * CS; c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(a + 3, b - 1, a + 6, b); c.stroke(); } });
  // roads
  const rd = [TR.ROAD];
  if (bio === 'urban') net(rd, CS * 1.8, '#8c8a84'); // kerb / pavement
  net(rd, CS * 1.55, B.road[0]); net(rd, CS * 1.28, B.road[1]);
  { const rp = pt(X.rd); if (rp) { net(rd, CS * 1.28, rp, 0, 0, 0.75); net(rd, CS * 0.8, pt(X.rd, 0.25, 90), 0, 0, 0.35); } } // road surface texture
  each(TR.ROAD, (i, j, x, y) => { c.fillStyle = 'rgba(0,0,0,.12)'; for (let k = 0; k < 6; k++) c.fillRect(x + R() * CS, y + R() * CS, 1 + R() * 1.5, 1); c.fillStyle = 'rgba(255,255,255,.07)'; for (let k = 0; k < 4; k++) c.fillRect(x + R() * CS, y + R() * CS, 1.2, 1.2); });
  const rr = (a, b) => a === TR.ROAD; // ruts along road centrelines (or lane marks on asphalt)
  c.strokeStyle = bio === 'urban' ? 'rgba(230,220,170,.55)' : B.road[2]; c.lineWidth = bio === 'urban' ? 0.9 : 1.6; c.lineCap = 'butt';
  c.beginPath();
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    if (!rr(at(i, j))) continue; const x = i * CS + CS / 2, y = j * CS + CS / 2;
    const run = (di, dj) => { let n = 0; for (let k = 1; k < 8 && rr(at(i + di * k, j + dj * k)); k++) n++; for (let k = 1; k < 8 && rr(at(i - di * k, j - dj * k)); k++) n++; return n; };
    const hl = run(1, 0), vl = run(0, 1), U = bio === 'urban';
    if (hl > vl + 2 && rr(at(i, j - 1)) && rr(at(i, j + 1)) && rr(at(i + 1, j))) for (const o of U ? [0] : [-4, 4]) { if (U && (i & 1)) continue; c.moveTo(x, y + o); c.lineTo(x + CS, y + o); }
    if (vl > hl + 2 && rr(at(i - 1, j)) && rr(at(i + 1, j)) && rr(at(i, j + 1))) for (const o of U ? [0] : [-4, 4]) { if (U && (j & 1)) continue; c.moveTo(x + o, y); c.lineTo(x + o, y + CS); }
  }
  c.globalAlpha = bio === 'urban' ? 1 : 0.55; c.stroke(); c.globalAlpha = 1;
  // bridges: road cells touching water
  const brs = T.bridges && T.bridges.length ? new Set(T.bridges.map(q => Math.floor(q.y / CS) * gw + Math.floor(q.x / CS))) : null;
  each(TR.ROAD, (i, j, x, y) => {
    const wl = at(i - 1, j) === TR.WATER, wr = at(i + 1, j) === TR.WATER, wu = at(i, j - 1) === TR.WATER, wdn = at(i, j + 1) === TR.WATER;
    const near = (di, dj) => { for (let k = 1; k <= 3; k++) { const v = at(i + di * k, j + dj * k); if (v === TR.WATER) return 1; if (v !== TR.ROAD) return 0; } return 0; };
    let vert = near(-1, 0) && near(1, 0), hor = near(0, -1) && near(0, 1);
    if (brs) { if (!brs.has(j * gw + i)) return; if (!vert && !hor) vert = wl || wr || !(wu || wdn); } else if (!vert && !hor) return;
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x + 2, y + 3, CS, CS);
    c.fillStyle = bio === 'urban' || bio === 'snow' ? '#8d8a82' : '#7a5e3e'; c.fillRect(x - (vert ? 0 : 0), y, CS, CS);
    c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 0.5; c.beginPath(); for (let k = 2; k < CS; k += 2.5) { if (vert) { c.moveTo(x, y + k); c.lineTo(x + CS, y + k); } else { c.moveTo(x + k, y); c.lineTo(x + k, y + CS); } } c.stroke();
    c.fillStyle = '#4a4036'; if (wl) c.fillRect(x, y, 1.6, CS); if (wr) c.fillRect(x + CS - 1.6, y, 1.6, CS); if (wu) c.fillRect(x, y, CS, 1.6); if (wdn) c.fillRect(x, y + CS - 1.6, CS, 1.6);
  });
  // hillshade + contours from T.h (2 world px per sample, upscaled smoothly)
  if (T.h) {
    const s = 2, iw = Math.ceil(W / s), ih = Math.ceil(H / s), img = new ImageData(iw, ih), d = img.data;
    const hs = (x, y) => { const fx = Math.min(gw - 1.001, Math.max(0, x / CS - 0.5)), fy = Math.min(gh - 1.001, Math.max(0, y / CS - 0.5)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * gw + i;
      return (T.h[k] * (1 - u) + T.h[k + 1] * u) * (1 - v) + (T.h[k + gw] * (1 - u) + T.h[k + gw + 1] * u) * v; };
    const row = new Float32Array(iw + 1), prev = new Float32Array(iw + 1);
    for (let y = 0; y < ih; y++) {
      for (let x = 0; x <= iw; x++) row[x] = hs(x * s, y * s);
      for (let x = 0; x < iw; x++) {
        const h0 = row[x], gx = row[x + 1] - h0, gy = y ? h0 - prev[x] : 0, sh = (-gx - gy) * 46, p = (y * iw + x) * 4;
        const lv = Math.floor(h0 * 10), con = h0 > 0.05 && (Math.floor(row[x + 1] * 10) !== lv || (y && Math.floor(prev[x] * 10) !== lv));
        if (con) { d[p] = 70; d[p + 1] = 52; d[p + 2] = 30; d[p + 3] = 30; }
        else if (sh > 0) { d[p] = 255; d[p + 1] = 250; d[p + 2] = 220; d[p + 3] = Math.min(90, sh * 255) + h0 * 22; }
        else { d[p] = 10; d[p + 1] = 18; d[p + 2] = 30; d[p + 3] = Math.min(120, -sh * 255); }
      }
      prev.set(row);
    }
    const hc = document.createElement('canvas'); hc.width = iw; hc.height = ih; hc.getContext('2d').putImageData(img, 0, 0);
    c.imageSmoothingEnabled = true; c.drawImage(hc, 0, 0, iw * s, ih * s);
  }
  // hedges, walls
  net([TR.HEDGE], 8, 'rgba(0,0,0,.3)', 2, 3); net([TR.HEDGE], 7, B.hedge[0]); net([TR.HEDGE], 4.5, B.hedge[1]); { const hp = pt('hedge', 0.12); if (hp) net([TR.HEDGE], 6, hp, 0, 0, 0.85); }
  each(TR.HEDGE, (i, j, x, y) => { for (let k = 0; k < 5; k++) { c.fillStyle = k & 1 ? B.hedge[2] : B.hedge[1]; disc(c, x + CS / 2 + (R() - 0.5) * CS, y + CS / 2 + (R() - 0.5) * CS * 0.6, 1.6 + R() * 1.6); c.fill(); } });
  net([TR.WALL], 4.6, 'rgba(0,0,0,.35)', 1.5, 2); net([TR.WALL], 4, B.wall[0]); net([TR.WALL], 2.4, B.wall[1]);
  each(TR.WALL, (i, j, x, y) => { c.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < 6; k++) c.fillRect(x + R() * CS, y + R() * CS, 0.5, 1.2); });
  // trenches (dug by defending infantry): spoil heap on the enemy side, dark floor, sandbags along the lip
  { const sp = bio === 'snow' ? ['#c9cfd2', '#e4e8ea'] : bio === 'desert' ? ['#a98a5c', '#c9ab7c'] : ['#6e5638', '#8e7249'];
    net([TR.TRENCH], 19, 'rgba(0,0,0,.28)', 1, 3); net([TR.TRENCH], 18, sp[0], 0, -1.5); net([TR.TRENCH], 13, sp[1], 0, -4);
    net([TR.TRENCH], 11, '#4a3923', 0, 1.5); net([TR.TRENCH], 7, '#2f2416', 0, 2.2); net([TR.TRENCH], 1.2, 'rgba(120,96,60,.6)', 0, 2.2);
    each(TR.TRENCH, (i, j, x, y) => { for (let k = 0; k < 3; k++) { c.fillStyle = 'rgba(0,0,0,.3)'; oval(c, x + 4 + k * 6.2, y + 1.2, 3.8, 2.4, 0); c.fill(); c.fillStyle = (k + i) & 1 ? '#b29c70' : '#9c875e'; oval(c, x + 3.6 + k * 6.2, y + 0.6, 3.5, 2.1, 0); c.fill(); } }); }
  // rubble cells and crater decals
  each(TR.RUBBLE, (i, j, x, y) => rubble(x + CS / 2, y + CS / 2, CS * 0.7, B, R));
  each(TR.CRATER, (i, j, x, y) => crater(x + CS / 2, y + CS / 2, 7 + R() * 3));
  for (const k of T.craters || []) crater(k.x, k.y, k.r || 10); nCr = (T.craters || []).length;
  // trees, props, buildings; long soft shadows baked through one blurred shadow layer (no double darkening)
  crowns = []; roofs = [];
  for (const p of T.props || []) { if (p.k === 'tree') crowns.push({ x: p.x, y: p.y, r: 8 + (p.s || 1) * 4, v: crowns.length % 6 }); else propArt(c, p, B); }
  each(TR.TREES, (i, j, x, y) => { const n = 1 + (R() < 0.35); for (let k = 0; k < n; k++) crowns.push({ x: x + 3 + R() * (CS - 6), y: y + 3 + R() * (CS - 6), r: 8 + R() * 5, v: (R() * 6) | 0 }); });
  for (const t of crowns) t.h = t.r * (B.tree === 'pine' ? 1.5 : B.tree === 'palm' ? 1.7 : 1.05) + 4;
  crowns.sort((a, q) => a.y - q.y);
  { const shc = document.createElement('canvas'); shc.width = tc.width; shc.height = tc.height; const s = shc.getContext('2d'); s.setTransform(TS, 0, 0, TS, 0, 0); s.fillStyle = s.strokeStyle = '#121a2a'; s.lineCap = 'round';
    for (const b of T.bld || []) { const h = bldH(b), dx = SUN[0] * h, dy = SUN[1] * h; poly(s, [b.x, b.y, b.x + b.w, b.y, b.x + b.w + dx, b.y + dy, b.x + b.w + dx, b.y + b.h + dy, b.x + dx, b.y + b.h + dy, b.x, b.y + b.h]); s.fill(); }
    s.beginPath(); for (const t of crowns) { s.moveTo(t.x, t.y); s.lineTo(t.x + SUN[0] * t.h * 0.7, t.y + SUN[1] * t.h * 0.7); } s.lineWidth = 1.6; s.stroke();
    for (const t of crowns) { oval(s, t.x + SUN[0] * t.h, t.y + SUN[1] * t.h, t.r * 1.2, t.r * 0.8, SA); s.fill(); }
    for (const p of T.props || []) if (p.k === 'car' || p.k === 'rock' || p.k === 'sandbag' || p.k === 'crate' || p.k === 'tankTrap') { const k = p.k === 'car' ? 3.5 : 2.5, sc = p.s || 1; oval(s, p.x + SUN[0] * k, p.y + SUN[1] * k, (p.k === 'car' ? 9.5 : p.k === 'sandbag' ? 10 : 4.5) * sc, (p.k === 'sandbag' ? 3 : 4.2) * sc, p.a || 0); s.fill(); }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = bio === 'snow' ? 0.3 : 0.4; c.filter = `blur(${1.6 * TS}px)`; c.drawImage(shc, 0, 0); c.restore(); }
  c.strokeStyle = '#3a2c1e'; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath(); for (const t of crowns) { c.moveTo(t.x, t.y); c.lineTo(t.x + SK * t.h * 0.6, t.y + UP * t.h * 0.6); } c.stroke();
  for (const b of T.bld || []) { floor(b, B); roofs.push({ b, s: blockSpr(b, B, fr(b.x * 0.31 + b.y * 0.17) < B.flat), dead: 0 }); }
  roofs.sort((a, q) => a.b.y + a.b.h - q.b.y - q.b.h);
  // canopy layer: all crowns painted once (forest maps carry ~2000 trees), lifted up by their height, blitted above units each frame
  if (!cc) cc = document.createElement('canvas'); CTS = Math.min(1.5, TS); cc.width = Math.ceil(W * CTS); cc.height = Math.ceil(H * CTS);
  paintCanopy(0, 0, W, H);

  // map edge vignette
  c.fillStyle = lgrad(c, 0, 0, 0, 60, 'rgba(0,0,0,.35)', 'rgba(0,0,0,0)'); c.fillRect(0, 0, W, 60);
  c.fillStyle = lgrad(c, 0, H - 60, 0, H, 'rgba(0,0,0,0)', 'rgba(0,0,0,.35)'); c.fillRect(0, H - 60, W, 60);
  dirty = 0; cacheT = T; cSnap = T.c.slice();
}
function crater(x, y, r) {
  const c = tx, k = txOn && txSet(bio).cr, i = k && TXI[k];
  if (i && i.st === 1) { // texture crater, feathered into the ground
    let m = TXM['~' + k];
    if (!m) { const s = i.naturalWidth; m = TXM['~' + k] = document.createElement('canvas'); m.width = m.height = s; const g = m.getContext('2d'); g.drawImage(i, 0, 0, s, s); g.globalCompositeOperation = 'destination-in';
      g.fillStyle = rgrad(g, s / 2, s / 2, s / 2, 'rgba(0,0,0,1)', 'rgba(0,0,0,.8)', 'rgba(0,0,0,0)'); g.fillRect(0, 0, s, s); }
    const d = r * 4.2, a = fr(x * 0.7 + y) * TAU; c.save(); c.translate(x, y); c.rotate(a); c.drawImage(m, -d / 2, -d / 2, d, d); c.restore(); return;
  }
  c.fillStyle = 'rgba(40,30,20,.28)'; disc(c, x, y, r * 1.7); c.fill();
  c.fillStyle = rgrad(c, x + r * 0.2, y + r * 0.25, r, 'rgba(24,18,12,.9)', 'rgba(50,38,26,.85)', 'rgba(110,92,66,.7)'); disc(c, x, y, r); c.fill();
  c.strokeStyle = 'rgba(160,140,108,.5)'; c.lineWidth = r * 0.22; c.beginPath(); c.arc(x, y, r * 0.95, Math.PI * 0.9, Math.PI * 1.9); c.stroke();
  c.fillStyle = 'rgba(30,24,16,.5)'; for (let i = 0; i < 7; i++) { const a = i * 0.9 + x, d = r * (1.2 + fr(x + i) * 0.6); disc(c, x + Math.cos(a) * d, y + Math.sin(a) * d, 0.6 + fr(y + i) * 1.2); c.fill(); }
}
function rubble(x, y, r, B, R) {
  const c = tx; c.fillStyle = 'rgba(0,0,0,.25)'; disc(c, x + 1, y + 1.5, r); c.fill();
  const p = txOn && txPat(txSet(bio).rb, x + fr(x) * 99, y + fr(y) * 99, 0.2, fr(x + y) * 360);
  if (p) { c.fillStyle = p; for (const [k, a] of [[1.15, 0.35], [1, 0.6], [0.85, 1]]) { c.globalAlpha = a; disc(c, x, y, r * k); c.fill(); } c.globalAlpha = 1; return; } // rubble texture, soft rim
  c.fillStyle = B.rub[2]; disc(c, x, y, r * 0.85); c.fill();
  for (let i = 0; i < 14; i++) { const a = R() * TAU, d = R() * r * 0.9, s = 1 + R() * 2.6; c.fillStyle = B.rub[i % 3]; c.save(); c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d); c.rotate(R() * 3); c.fillRect(-s / 2, -s / 3, s, s * 0.66); c.restore(); }
  c.strokeStyle = '#3a2e22'; c.lineWidth = 0.6; for (let i = 0; i < 3; i++) { const a = R() * TAU; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke(); }
}
function floor(b, B) {
  const c = tx; c.fillStyle = B.flr; c.fillRect(b.x, b.y, b.w, b.h);
  c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 0.5; c.beginPath(); for (let y = b.y + 2; y < b.y + b.h; y += 2.5) { c.moveTo(b.x, y); c.lineTo(b.x + b.w, y); } c.stroke();
  c.strokeStyle = '#4a4238'; c.lineWidth = 1.2; c.beginPath(); // interior partitions
  if (b.w > b.h) { c.moveTo(b.x + b.w * 0.55, b.y); c.lineTo(b.x + b.w * 0.55, b.y + b.h * 0.6); } else { c.moveTo(b.x, b.y + b.h * 0.5); c.lineTo(b.x + b.w * 0.6, b.y + b.h * 0.5); } c.stroke();
  c.fillStyle = 'rgba(60,40,24,.5)'; c.fillRect(b.x + 3, b.y + 3, 5, 3); c.fillRect(b.x + b.w - 8, b.y + b.h - 7, 4, 4);
  c.strokeStyle = B.wall[0]; c.lineWidth = 2.4; c.strokeRect(b.x + 1.2, b.y + 1.2, b.w - 2.4, b.h - 2.4);
  c.strokeStyle = B.flr; c.lineWidth = 2.6; c.beginPath(); c.moveTo(b.x + b.w * 0.3, b.y + b.h - 1.2); c.lineTo(b.x + b.w * 0.3 + 4, b.y + b.h - 1.2); c.stroke(); // door gap
}
function roofSpr(b, B, flat) {
  const S = 3, pad = 2, cvs = document.createElement('canvas'); cvs.width = (b.w + pad * 2) * S; cvs.height = (b.h + pad * 2) * S; cvs.w = b.w + pad * 2; cvs.h = b.h + pad * 2;
  const c = cvs.getContext('2d'), R = rnd((b.x * 7 + b.y * 13) | 0), w = b.w + 1, h = b.h + 1; c.setTransform(S, 0, 0, S, pad * S - S / 2, pad * S - S / 2);
  const col = B.roof[(R() * B.roof.length) | 0], snow = bio === 'snow';
  if (flat) {
    c.fillStyle = col; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 6; i++) { oval(c, R() * w, R() * h, 2 + R() * 6, 1.5 + R() * 4, R() * 3); c.fill(); }
    c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 1.2; c.strokeRect(1, 1, w - 2, h - 2); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 0.6; c.strokeRect(1.9, 1.9, w - 3.8, h - 3.8);
    for (let i = 0; i < 1 + (w * h > 1500) + (R() < 0.5); i++) { const bx = 4 + R() * (w - 12), by = 4 + R() * (h - 12), bw = 3 + R() * 4, bh = 3 + R() * 3; c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(bx + 1, by + 1.4, bw, bh); c.fillStyle = bio === 'desert' && i === 0 ? '#e8dcc0' : '#9a9a94'; if (bio === 'desert' && i === 0) { disc(c, bx + 2, by + 2, 2.4); c.fill(); } else { c.fillRect(bx, by, bw, bh); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(bx, by, bw, 0.8); } }
  } else {
    const hz = w >= h, L = hz ? w : h, Sd = hz ? h : w; c.save(); if (!hz) { c.translate(w, 0); c.rotate(Math.PI / 2); }
    c.fillStyle = lgrad(c, 0, 0, 0, Sd / 2, shadeC(col, 1.25), col); c.fillRect(0, 0, L, Sd / 2);
    c.fillStyle = lgrad(c, 0, Sd / 2, 0, Sd, shadeC(col, 0.7), shadeC(col, 0.55)); c.fillRect(0, Sd / 2, L, Sd / 2);
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 0.4; c.beginPath(); for (let y = 2; y < Sd; y += 2.2) { c.moveTo(0, y); c.lineTo(L, y); } c.stroke();
    c.strokeStyle = 'rgba(0,0,0,.1)'; c.beginPath(); for (let y = 0, r = 0; y < Sd; y += 2.2, r++) for (let x = (r & 1) * 1.6; x < L; x += 3.2) { c.moveTo(x, y); c.lineTo(x, y + 2.2); } c.stroke();
    if (snow) { c.fillStyle = 'rgba(240,245,248,.85)'; c.fillRect(0, 0, L, Sd / 2 - 0.5); c.fillStyle = 'rgba(220,228,234,.7)'; c.fillRect(0, Sd / 2 + 0.5, L, Sd / 2 - 2); }
    c.fillStyle = shadeC(col, 0.45); c.fillRect(0, Sd / 2 - 0.6, L, 1.2); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(0, Sd / 2 - 0.6, L, 0.4); // ridge
    for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(0,0,0,.1)'; oval(c, R() * L, R() * Sd, 2 + R() * 4, 1 + R() * 2); c.fill(); }
    const chx = L * (0.2 + R() * 0.6), chy = Sd * (0.18 + R() * 0.15); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(chx + 1, chy + 1.6, 3.6, 3.6); c.fillStyle = '#7a6a5e'; c.fillRect(chx, chy, 3.6, 3.6); c.fillStyle = '#2a2420'; c.fillRect(chx + 0.8, chy + 0.8, 2, 2);
    c.restore();
  }
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 0.7; c.strokeRect(0, 0, w, h);
  return cvs;
}
function shadeC(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function propArt(c, p, B) {
  const { x, y } = p, a = p.a || 0, s = p.s || 1; c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s);
  switch (p.k) {
    case 'rock': c.fillStyle = 'rgba(0,0,0,.3)'; oval(c, 1.5, 2, 5, 3.6); c.fill(); c.fillStyle = rgrad(c, -1.5, -1.5, 6, '#a8a49a', '#7a766e', '#55524c'); poly(c, [-5, 0, -3, -3.4, 1.5, -3.8, 4.6, -1, 4, 2.6, -1, 3.4, -4.4, 2.2]); c.fill(); break;
    case 'car': c.fillStyle = 'rgba(0,0,0,.35)'; rrect(c, -8, -2.6, 18, 9, 2.4); c.fill(); { const col = ['#7a2a24', '#3a4a5a', '#6a6a5a', '#2a3a2a'][(Math.abs(x * 7 + y) | 0) % 4]; c.fillStyle = col; rrect(c, -9, -4, 18, 8, 2.4); c.fill(); c.fillStyle = 'rgba(160,190,210,.75)'; rrect(c, 2, -3.2, 3, 6.4, 1); c.fill(); rrect(c, -6.4, -3, 2.2, 6, 1); c.fill(); c.fillStyle = shadeC(col.length === 7 ? col : '#555555', 1.3); rrect(c, -4, -3.2, 5.8, 6.4, 1); c.fill(); c.fillStyle = '#111'; for (const [u, v] of [[-5.6, -4.4], [4.4, -4.4], [-5.6, 3.6], [4.4, 3.6]]) c.fillRect(u, v, 2.4, 0.9); } break;
    case 'crate': c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(-2.6, -2, 7, 6); c.fillStyle = '#8a6a3e'; c.fillRect(-3.5, -3, 7, 6); c.strokeStyle = '#5a4428'; c.lineWidth = 0.5; c.strokeRect(-3.5, -3, 7, 6); c.beginPath(); c.moveTo(-3.5, -3); c.lineTo(3.5, 3); c.stroke(); break;
    case 'sandbag': c.fillStyle = 'rgba(0,0,0,.3)'; rrect(c, -9, -1.6, 20, 6, 2); c.fill(); for (let i = 0; i < 4; i++) { c.fillStyle = i & 1 ? '#a8976c' : '#bdac80'; rrect(c, -10 + i * 5, -3, 5.4, 4, 1.6); c.fill(); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.4; c.stroke(); } for (let i = 0; i < 3; i++) { c.fillStyle = i & 1 ? '#bdac80' : '#a8976c'; rrect(c, -7.5 + i * 5, 0.6, 5.4, 4, 1.6); c.fill(); c.stroke(); } break;
    case 'wire': c.strokeStyle = 'rgba(40,36,30,.85)'; c.lineWidth = 0.5; c.beginPath(); for (let i = -12; i < 12; i += 0.8) c.lineTo(i, Math.sin(i * 2.4) * 2 + Math.cos(i * 1.3)); c.stroke(); c.fillStyle = '#3a3028'; for (const i of [-12, 0, 12]) c.fillRect(i - 0.5, -2.5, 1, 5); break;
    case 'tankTrap': c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(-3, -0.5, 8, 4); c.strokeStyle = '#3a3a36'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-4, -4); c.lineTo(4, 4); c.moveTo(4, -4); c.lineTo(-4, 4); c.moveTo(0, -5); c.lineTo(0, 5); c.stroke(); c.strokeStyle = '#7a7a72'; c.lineWidth = 0.5; c.stroke(); break;
  }
  c.restore();
}
// patch the cache: new craters, destroyed buildings
function patch(T) {
  const C = T.c; if (C.length !== cSnap.length) return paintTerrain(T);
  for (let k = 0; k < C.length; k++) if (C[k] !== cSnap[k]) { // sim turned a cell into crater / rubble
    const v = C[k], x = (k % T.gw) * CS + CS / 2, y = ((k / T.gw) | 0) * CS + CS / 2; cSnap[k] = v;
    if (v === TR.CRATER) crater(x, y, 7 + fr(k) * 3); else if (v === TR.RUBBLE) rubble(x, y, CS * 0.7, BIO[bio], rnd(k)); else { dirty = 1; }
  }
  if (dirty) return paintTerrain(T);
  const cr = T.craters || []; for (; nCr < cr.length; nCr++) crater(cr[nCr].x, cr[nCr].y, cr[nCr].r || 10);
  const B = BIO[bio];
  for (const r of roofs) if (!r.dead && (r.b.hp <= 0 || r.b.roof === 0)) {
    r.dead = 1; const b = r.b, R = rnd((b.x + b.y) | 0); tx.fillStyle = 'rgba(30,26,22,.5)'; tx.fillRect(b.x, b.y, b.w, b.h);
    for (let y = b.y + 5; y < b.y + b.h; y += 9) for (let x = b.x + 5; x < b.x + b.w; x += 9) rubble(x, y, 7, B, R);
    tx.strokeStyle = B.wall[0]; tx.lineWidth = 2; tx.setLineDash([6, 5]); tx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); tx.setLineDash([]);
  }
}

// ---- public API ----
export function initRender(canvas) { cv = canvas; cx = cv.getContext('2d'); }
export function resizeRender(w, h, dpr = 1) { VW = w; VH = h; const old = DPR; DPR = dpr; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; if (Math.min(2, dpr) !== Math.min(2, old)) dirty = 1; }
export function invalidateTerrain() { dirty = 1; }
export const worldToScreen = (T, x, y) => ({ x: (x - T.cam.x) * T.cam.z, y: (y - T.cam.y) * T.cam.z });
export const screenToWorld = (T, x, y) => ({ x: x / T.cam.z + T.cam.x, y: y / T.cam.z + T.cam.y });

let vx0, vy0, vx1, vy1; // visible world rect
const vis = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;

export function draw(T, dtReal = 0.016) {
  rt += dtReal;
  if (dirty || T !== cacheT) paintTerrain(T); else patch(T);
  const z = T.cam.z, cam = T.cam; WZ = z * DPR; OX = -cam.x * WZ; OY = -cam.y * WZ;
  vx0 = cam.x; vy0 = cam.y; vx1 = cam.x + VW / z; vy1 = cam.y + VH / z;
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#1b1e17'; cx.fillRect(0, 0, cv.width, cv.height);
  // terrain: blit only the visible part
  const sx = Math.max(0, vx0), sy = Math.max(0, vy0), ex = Math.min(T.W, vx1), ey = Math.min(T.H, vy1);
  if (ex > sx && ey > sy) { cx.imageSmoothingEnabled = true; cx.drawImage(tc, sx * TS, sy * TS, (ex - sx) * TS, (ey - sy) * TS, (sx - cam.x) * WZ, (sy - cam.y) * WZ, (ex - sx) * WZ, (ey - sy) * WZ); }
  wt();
  const t = T.time || 0, own = 'A';
  // deploy zones
  if (T.dz && t < 10) { const a = Math.min(1, (10 - t) / 3); for (const s of ['A', 'E']) { const d = T.dz[s]; if (!d) continue; cx.globalAlpha = 0.14 * a; cx.fillStyle = teamCol(s); cx.fillRect(d.x, d.y, d.w, d.h); cx.globalAlpha = 0.6 * a; cx.strokeStyle = teamCol(s); cx.lineWidth = 2 / z; cx.setLineDash([10 / z, 6 / z]); cx.strokeRect(d.x, d.y, d.w, d.h); cx.setLineDash([]); }
    for (const r of T.pz || []) { cx.beginPath(); cx.arc(r.x, r.y, r.r, 0, TAU); cx.globalAlpha = 0.13 * a; cx.fillStyle = teamCol('A'); cx.fill(); cx.globalAlpha = 0.7 * a; cx.strokeStyle = teamCol('A'); cx.lineWidth = 2 / z; cx.setLineDash([10 / z, 6 / z]); cx.stroke(); cx.setLineDash([]); } // defence: placement rings around the flags
    cx.globalAlpha = 1; }
  objectivesGround(T, z);
  // dug in: a sandbag/earth berm in front of each man, a hull-down berm in front of vehicles
  cx.beginPath();
  for (const s of T.sq || []) {
    if (!s.dug || s.state === 'dead' || (s.side !== own && s.seen !== 1) || KIND[s.kind]?.fly) continue;
    if (s.veh) { const v = s.veh; if (vis(v.x, v.y, 30)) { cx.moveTo(v.x + Math.cos(v.a - 0.8) * 18, v.y + Math.sin(v.a - 0.8) * 18); cx.arc(v.x, v.y, 18, v.a - 0.8, v.a + 0.8); } continue; }
    for (const m of s.men) if (m.st !== 'dead' && vis(m.x, m.y, 12)) { const a = m.a ?? s.a; cx.moveTo(m.x + Math.cos(a - 1.1) * 6.5, m.y + Math.sin(a - 1.1) * 6.5); cx.arc(m.x, m.y, 6.5, a - 1.1, a + 1.1); }
  }
  cx.setLineDash([]); cx.globalAlpha = 1; cx.lineCap = 'round'; cx.lineWidth = 3.2; cx.strokeStyle = 'rgba(40,32,18,.55)'; cx.stroke(); cx.lineWidth = 2; cx.strokeStyle = '#a8946a'; cx.stroke(); cx.lineCap = 'butt';
  // wrecks
  for (const w of T.wrecks || []) if (vis(w.x, w.y, 40)) wreck(w);
  wt(); orders(T, z);
  // bodies first, then vehicles, then standing men
  const sq = T.sq || [];
  for (const s of sq) { if (s.side !== own && s.seen !== 1) continue; for (const m of s.men) if (m.st !== 'ok' && vis(m.x, m.y, 10)) body(T, s, m); }
  for (const s of sq) if (s.veh && !KIND[s.kind]?.fly && s.state !== 'dead' && (s.side === own || s.seen === 1) && vis(s.veh.x, s.veh.y, 40)) vehicle(T, s);
  { const sp = new Path2D(), ca = Math.cos(SA), sa = Math.sin(SA); // all standing men's long shadows in one fill (no double darkening)
    for (const s of sq) { if (s.veh || (s.side !== own && s.seen !== 1)) continue; for (const m of s.men) if (m.st === 'ok' && vis(m.x, m.y, 20)) { const r = mem.get(m), l = r && r.pr ? 3.5 : 7; sp.moveTo(m.x + ca * l * 1.9, m.y + sa * l * 1.9); sp.ellipse(m.x + ca * l, m.y + sa * l, l * 1.05, 2.3, SA, 0, TAU); } }
    cx.fillStyle = 'rgba(14,20,34,.3)'; cx.fill(sp); }
  for (const s of sq) { if (s.side !== own && s.seen !== 1) continue; const prone = s.state === 'pinned' || s.ord?.t === 'sneak' || s.state === 'broken' && 0; s.men.forEach((m, i) => { if (m.st === 'ok' && vis(m.x, m.y, 10)) man(T, s, m, i, prone); }); }
  // roofs (translucent when own troops inside), tree crowns above units
  wt();
  if (rt - occT > 0.2 || rt < occT) { occT = rt; for (const r of roofs) { const b = r.b, q = r.s; if (r.dead) { if (!r.gone) { r.gone = 1; paintCanopy(b.x + q.ox - 2, b.y + q.oy - 2, b.x + b.w + 2, b.y + b.h + 2); } continue; } if (!vis(b.x + b.w / 2, b.y + b.h / 2 - 10, Math.max(b.w, b.h) + 24)) continue; const o = occupied(T, b, q) ? 1 : 0; if (o !== (r.occ || 0)) { r.occ = o; paintCanopy(b.x + q.ox - 2, b.y + q.oy - 2, b.x + b.w + 2, b.y + b.h + 2); } } }
  cx.globalAlpha = 1;
  if ((crowns.length || roofs.length) && ex > sx && ey > sy) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(cc, sx * CTS, sy * CTS, (ex - sx) * CTS, (ey - sy) * CTS, (sx - cam.x) * WZ, (sy - cam.y) * WZ, (ex - sx) * WZ, (ey - sy) * WZ); cx.globalAlpha = 1; }
  wt();
  wreckFire(T); smokeField(T); effects(T, z); shells(T, z); fog(T); drawAir(T, z);
  // screen-space overlays
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  objectivesFlags(T, z); plates(T, z);
  cx.globalAlpha = 1;
}

function occupied(T, b, q) { // any visible unit inside or hidden behind the block
  const x0 = b.x + q.ox, y0 = b.y + q.oy, x1 = b.x + b.w + 2, y1 = b.y + b.h + 2;
  for (const s of T.sq) {
    if (s.state === 'dead' || (s.side !== 'A' && s.seen !== 1)) continue;
    if (s.veh) { if (s.veh.x > x0 && s.veh.x < x1 && s.veh.y > y0 && s.veh.y < y1) return true; continue; }
    if (s.x < x0 - 80 || s.x > x1 + 80 || s.y < y0 - 80 || s.y > y1 + 80) continue;
    for (const m of s.men) if (m.st === 'ok' && m.x > x0 && m.x < x1 && m.y > y0 && m.y < y1) return true;
  }
  return false;
}
const COVER = new Set([TR.TREES, TR.BUILD, TR.WALL, TR.CRATER, TR.RUBBLE, TR.HEDGE, TR.TRENCH]);
const wpOf = (s, i) => (i ? 'r' : s.kind === 'mg' ? 'mg' : s.kind === 'at' ? 'at' : s.kind === 'sniper' ? 'sn' : s.kind === 'mortar' ? 'mo' : 'r');
function man(T, s, m, i, prone) {
  let r = mem.get(m); if (!r) mem.set(m, r = { px: m.x, py: m.y, ph: 0, still: 0 });
  const mv = Math.hypot(m.x - r.px, m.y - r.py); r.ph += mv * 0.32; r.px = m.x; r.py = m.y; r.still = mv > 0.01 ? 0 : r.still + 1;
  const pr = prone || (r.still > 20 && COVER.has(terr(T, m.x, m.y))), pose = pr ? 'prone' : m.fire > 0 || (r.still > 20 && s.tgt != null) ? 'kn' : 'ok';
  const walk = pose === 'ok' && mv > 0.01, lift = pr ? 0.3 : 1 + (walk ? Math.abs(Math.sin(r.ph * Math.PI)) * 0.5 : 0);
  r.pr = pr;
  const ar = armyOf(s.side), wp = wpOf(s, i), mf = m.fire || 0; if (mf > (r.lf || 0) + 0.01) r.ft = rt; r.lf = mf; // a new shot starts the fire clip
  const st = r.ft != null ? rt - r.ft : 9, im = manImg(ar, wp, pr), y = m.y - lift, ph = hash(i * 7 + 3, s.id * 13); // ph: per-soldier phase offset
  const SA = !pr && wp === 'r' && infSheet(ar, st < 0.24 ? 'fire' : walk ? 'advance' : 'brace');
  if (SA) { // animated rifleman: walk by distance moved, idle brace, 8-frame fire clip on each shot
    const q = m.a + TAU / 4, f = st < 0.24 ? fi(SA, st) : walk ? Math.floor((r.ph + ph * 2) * 8) % 16 : fi(SA, rt + ph * 2.4), z = 24 * MK;
    frameAt(SA, f, m.x + SUN[0] * 1.2, m.y + SUN[1] * 1.2, q, z, 0.3, tint(SA.i, 'S' + SA.i.src, SHC)); frameAt(SA, f, m.x, y, q, z);
    const FL = st < 0.15 && sheet('flash');
    if (FL) { const c = Math.cos(q), n = Math.sin(q), lx = 0.035 * z, ly = -0.44 * z; frameAt(FL, fi(FL, st), m.x + lx * c - ly * n, y + lx * n + ly * c, q, 9 * MK); }
    else if (m.fire > 0) flash(m.x + Math.cos(m.a) * 8 * MK, y + Math.sin(m.a) * 8 * MK, (3 + m.fire * 3) * 0.8, m.a);
    return;
  }
  if (im) { const q = m.a + TAU / 4 + (walk ? Math.sin(r.ph * Math.PI) * 0.07 : 0); put(tint(im, 'S' + im.src, SHC), m.x + SUN[0] * 1.2, m.y + SUN[1] * 1.2, q, MK, 0.3); put(im, m.x, y, q, MK);
    const sp = SPEC[pr ? 'prone' : wp], SO = sp && st < 1 && sheet(sp[0]);
    if (SO && st < SO.sec) { // specialist shot overlay at the weapon (the AT one is the launcher's back-blast)
      const c = Math.cos(q), n = Math.sin(q), lx = (sp[1] - 0.5) * im.w * MK, ly = (wp === 'at' && !pr ? 0 : sp[2] - 0.5) * im.h * MK;
      frameAt(SO, fi(SO, st), m.x + lx * c - ly * n, y + lx * n + ly * c, q, sp[3] / 112 * im.h * MK);
      if (wp === 'at' && !pr && m.fire > 0) flash(m.x + Math.cos(m.a) * 8 * MK, y + Math.sin(m.a) * 8 * MK, (3 + m.fire * 3) * 0.8, m.a);
      return;
    }
  }
  else put(manSpr(s.side, pose, wp, walk ? Math.floor(r.ph) & 1 : 0), m.x, y, m.a, MK);
  if (m.fire > 0) { const d = (pr ? 9 : wp === 'mo' ? 7 : 8) * MK, fx = m.x + Math.cos(m.a) * d, fy = y + Math.sin(m.a) * d, k = s.kind === 'mg' && i === 0 ? 1.3 : 0.8; flash(fx, fy, (3 + m.fire * 3) * k, m.a); }
}
function body(T, s, m) {
  let r = mem.get(m); if (!r) mem.set(m, r = { px: m.x, py: m.y, ph: 0 });
  if (m.st === 'dead') { if (r.dt == null) r.dt = m.dt ?? T.time ?? 0; const age = (T.time || 0) - r.dt, al = age < 40 ? 0.85 : Math.max(0, 0.85 - (age - 40) / 5); if (al > 0) put(manSpr('X', 'down', 'r'), m.x, m.y, m.a, MK, al); return; }
  put(manSpr(s.side, 'down', 'r'), m.x, m.y, m.a, MK);
  if (s.side === 'A') { wt(); cx.fillStyle = 'rgba(255,255,255,.9)'; disc(cx, m.x, m.y - 6, 1.9); cx.fill(); cx.fillStyle = '#d0302a'; cx.fillRect(m.x - 1.2, m.y - 6.35, 2.4, 0.7); cx.fillRect(m.x - 0.35, m.y - 7.2, 0.7, 2.4); }
}
const TOFF = { abrams: -0.6, t90: 1, stryker: 3.2, btr: 3.6 }, SHC = '#121a2a';
function vehicle(T, s) {
  const v = s.veh, ifv = s.kind === 'ifv' ? 1 : 0, ta = v.ta ?? v.a, md = MODEL(s.side, ifv), f = pal(s.side);
  let r = mem.get(v); if (!r) mem.set(v, r = { px: v.x, py: v.y, d: 0, ld: 0 });
  r.d += Math.hypot(v.x - r.px, v.y - r.py); r.px = v.x; r.py = v.y; if (r.d - r.ld > 3.2) { r.ld = r.d; trackMark(v.x, v.y, v.a, ifv); }
  const A = vehArt(f.a, ifv);
  if (A) { // faction art: hull, turret and gun pieces (north-facing), turret and recoiling gun turn on the shared pivot
    const ha = v.a + TAU / 4, tq = ta + TAU / 4, c = Math.cos(ha) * VK, n = Math.sin(ha) * VK, px = v.x - (A.ox * c - A.oy * n), py = v.y - (A.ox * n + A.oy * c);
    const rec = (v.fire || 0) * (ifv ? 0.8 : 3) * VK, gx = px - Math.cos(ta) * rec, gy = py - Math.sin(ta) * rec;
    put(tint(A.h, 'S' + A.h.src, SHC), px + SUN[0] * 3, py + SUN[1] * 3, ha, VK, 0.36); put(tint(A.t, 'S' + A.t.src, SHC), px + SUN[0] * 5.5, py + SUN[1] * 5.5, tq, VK, 0.3);
    put(A.h, px, py - 1, ha, VK); put(A.g, gx, gy - 2, tq, VK); put(A.t, px, py - 2, tq, VK);
    if (v.fire > 0) flash(px + Math.cos(ta) * A.mz * VK, py - 2 + Math.sin(ta) * A.mz * VK, (ifv ? 5 : 12) * (0.5 + v.fire), ta);
  } else {
  const hs = hullSpr(s.side, ifv, Math.floor(r.d * 1.5) % 3), ts = turSpr(s.side, ifv), gs = gunSpr(s.side, ifv);
  const off = TOFF[md] * VK, tx0 = v.x + Math.cos(v.a) * off, ty0 = v.y + Math.sin(v.a) * off, rec = (v.fire || 0) * (ifv ? 0.8 : 3), gx = tx0 - Math.cos(ta) * rec * VK, gy = ty0 - Math.sin(ta) * rec * VK;
  put(tint(hullSpr(s.side, ifv), 'S' + f.k + md, SHC), v.x + SUN[0] * 3, v.y + SUN[1] * 3, v.a, VK, 0.36);
  put(tint(ts, 'ST' + f.k + md, SHC), tx0 + SUN[0] * 5.5, ty0 + SUN[1] * 5.5, ta, VK, 0.3); put(tint(gs, 'SG' + f.k + md, SHC), gx + SUN[0] * 5.5, gy + SUN[1] * 5.5, ta, VK, 0.3);
  put(hs, v.x, v.y - 1, v.a, VK); put(gs, gx, gy - 2, ta, VK); put(ts, tx0, ty0 - 2, ta, VK);
  const bl = GUN[md][1] + 1.5;
  if (v.fire > 0) flash(tx0 + Math.cos(ta) * bl * VK, ty0 - 2 + Math.sin(ta) * bl * VK, (ifv ? 5 : 12) * (0.5 + v.fire), ta);
  }
  const mx = KIND[s.kind]?.hp || 3;
  if (v.hp < mx) { wt(); const bk = BSMK(), n = v.hp < mx / 2 ? 4 : 2; for (let i = 0; i < n; i++) { const p = (rt * 0.45 + i / n) % 1, rr = 4 + p * 12; cx.globalAlpha = (1 - p) * 0.6 * Math.min(1, p * 5); cx.drawImage(bk, v.x - 4 - rr + p * 14, v.y - 3 - rr - p * 30, rr * 2, rr * 2); } cx.globalAlpha = 1; }
}
const wreckSpr = (md, k) => spr(`w${k}${md}`, k === 'h' ? 40 : k === 'g' ? 52 : 24, k === 'h' ? 24 : k === 'g' ? 6 : 18, c => { const f = pal('X'); k === 'h' ? hullArt(c, f, md, 0) : k === 'g' ? gunArt(c, f, md) : turretArt(c, f, md); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(20,16,12,.35)'; c.fillRect(-30, -20, 60, 40); c.fillStyle = 'rgba(120,60,30,.25)'; for (let i = 0; i < 6; i++) { disc(c, (fr(i + md.length) - 0.5) * 20, (fr(i * 3) - 0.5) * 10, 2 + fr(i) * 3); c.fill(); } }, 6);
const carWreck = () => spr('wcar', 22, 12, c => { c.fillStyle = '#2a2622'; c.beginPath(); c.roundRect(-9, -4, 18, 8, 2.4); c.fill(); c.fillStyle = '#4a3a2e'; c.beginPath(); c.roundRect(-5.5, -3.2, 9, 6.4, 1.2); c.fill(); c.fillStyle = '#151311'; c.fillRect(2, -3, 2.6, 6); c.fillStyle = 'rgba(140,70,30,.4)'; disc(c, -2, 1, 2.4); c.fill(); }, 6);
const heliWreck = () => spr('wheli', 50, 40, c => { heliArt(c, pal('X'), 0, 1); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(20,16,12,.35)'; c.fillRect(-25, -20, 50, 40); c.globalCompositeOperation = 'source-over';
  c.strokeStyle = '#1e1c18'; c.lineWidth = 1.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(2, 0); c.quadraticCurveTo(10, -6, 12, -15); c.moveTo(2, 0); c.quadraticCurveTo(-8, 4, -10, 14); c.moveTo(2, 0); c.lineTo(16, 5); c.moveTo(2, 0); c.quadraticCurveTo(-4, -8, -14, -10); c.stroke(); }, 6);
function wreck(w) {
  if (w.air) { const h = heliWreck(); put(tint(h, 'Swh', SHC), w.x + 3, w.y + 2, w.a, 1.25, 0.35); put(h, w.x, w.y - 0.5, w.a, 1.25); return; }
  if (w.k === 'car') { put(tint(carWreck(), 'Swc', SHC), w.x + 3, w.y + 2, w.a, 1, 0.35); put(carWreck(), w.x, w.y - 0.5, w.a); return; }
  const md = w.k === 'ifv' ? (hash(w.x, w.y) < 0.5 ? 'btr' : 'stryker') : (hash(w.x, w.y) < 0.5 ? 't90' : 'abrams'), h = wreckSpr(md, 'h'), t = wreckSpr(md, 't'), ta = w.a + 0.5 + hash(w.y, w.x);
  put(tint(h, 'Sw' + md, SHC), w.x + SUN[0] * 3, w.y + SUN[1] * 3, w.a, VK, 0.36); put(h, w.x, w.y - 0.6, w.a, VK);
  put(wreckSpr(md, 'g'), w.x - 1, w.y - 2, ta, VK); put(t, w.x - 1, w.y - 1.6, ta, VK);
}
// ---- air units + rockets/missiles (gameplay agent; self-contained) ----
function drawAir(T, z) {
  for (const s of T.sq || []) {
    const K = KIND[s.kind]; if (!K || !K.fly || s.state === 'dead' || (s.side !== 'A' && s.seen !== 1)) continue;
    if (!vis(s.veh.x, s.veh.y, (K.alt || 0) + (T.sel?.includes(s.id) ? 160 : 60))) continue;
    if (s.kind === 'heli') drawHeli(T, s, z); else drawDrone(T, s, z);
  }
  wt(); drawRocketSalvo(T, z);
}
const rot = (x, y, a, k = 1) => { const c = Math.cos(a) * WZ * k, n = Math.sin(a) * WZ * k; cx.setTransform(c, n, -n, c, x * WZ + OX, y * WZ + OY); };
function heliArt(c, f, ka, dead) { // Apache (tandem canopy, tail rotor) or Ka-52 (side-by-side, twin fins); nose +x
  const [b0, b1, b2] = dead ? f.tank : ka ? ['#56603f', '#3d4630', '#717c58'] : ['#4d5443', '#373d31', '#69705c'];
  cel(c, () => c.rect(-3, -8.6, 4, 17.2), b1, null, 0.4);
  for (const s of [-1, 1]) { cel(c, rr_(c, -3.8, s * 7.2 - 1.1, 5.6, 2.2, 1), '#2c2f28', () => { c.fillStyle = '#555'; c.fillRect(1.2, s * 7.2 - 0.8, 0.5, 1.6); }, 0.3); cel(c, rr_(c, -3.2, s * 4.6 - 0.8, 4.6, 1.6, 0.6), '#3b3e34', null, 0.3); }
  cel(c, () => { c.moveTo(-6, -1.5); c.lineTo(-22, -0.7); c.lineTo(-22, 0.7); c.lineTo(-6, 1.5); c.closePath(); }, b0, null, 0.4);
  cel(c, () => c.rect(ka ? -23.4 : -23, ka ? -4.8 : -4.2, ka ? 2.6 : 2.4, ka ? 9.6 : 8.4), b1, null, 0.3);
  for (const s of [-1, 1]) cel(c, rr_(c, -5, s * 2.7 - 1.25, 7.5, 2.5, 1.2), b1, () => { c.fillStyle = '#222'; c.fillRect(-5, s * 2.7 - 0.7, 0.8, 1.4); }, 0.4);
  cel(c, ov_(c, 2, 0, 11, ka ? 3.6 : 3.1), b0, camoTex(c, { dig: 0 }, rnd(ka ? 5 : 3), 9, -9, -3.6, 22, 7.2, [b0, b1, b2]), 0.8);
  const gl = '#28343e';
  if (ka) cel(c, ov_(c, 8, 0, 3.2, 2.7), gl, () => { c.fillStyle = 'rgba(200,225,240,.35)'; oval(c, 7.4, -1, 1.8, 0.7); c.fill(); }, 0.4);
  else { cel(c, ov_(c, 10, 0, 2.4, 1.5), gl, () => { c.fillStyle = 'rgba(200,225,240,.35)'; oval(c, 9.6, -0.6, 1.3, 0.4); c.fill(); }, 0.3); cel(c, ov_(c, 6, 0, 2.6, 1.7), gl, () => { c.fillStyle = 'rgba(200,225,240,.35)'; oval(c, 5.5, -0.7, 1.4, 0.45); c.fill(); }, 0.3); cel(c, dsk(c, 13.2, 0, 1.2), '#26251f', null, 0.3); }
  c.fillStyle = f.c; c.fillRect(-15, -0.6, 2.4, 1.2);
}
const heliSpr = side => { const f = pal(side), ka = f.a === 'ru'; return spr('heli' + f.k, 50, 24, c => heliArt(c, f, ka), 6); };
function rotor(x, y, a, k, ra, ka, al = 1) {
  rot(x, y, a, k); cx.globalAlpha = al;
  for (const [ox, dir, n] of ka ? [[2, 1, 3], [2, -1, 3]] : [[2, 1, 4]]) {
    disc(cx, ox, 0, 16); cx.fillStyle = 'rgba(30,30,28,.1)'; cx.fill();
    cx.strokeStyle = 'rgba(25,25,22,.5)'; cx.lineWidth = 1.2; cx.lineCap = 'round'; cx.beginPath();
    for (let b = 0; b < n; b++) { const q = ra * dir + b * TAU / n; cx.moveTo(ox, 0); cx.lineTo(ox + Math.cos(q) * 16, Math.sin(q) * 16); } cx.stroke();
  }
  if (!ka) { disc(cx, -22, 4.4, 3); cx.fillStyle = 'rgba(30,30,28,.25)'; cx.fill(); }
  cx.fillStyle = '#222'; disc(cx, 2, 0, 1.4); cx.fill(); cx.globalAlpha = 1;
}
function drawHeli(T, s, z) {
  const v = s.veh, K = KIND.heli, landed = s.rr === 'arm', alt = landed ? 1.5 : K.alt + Math.sin(rt * 1.7 + s.id) * 1.2, a = v.a, sk = 1.25, f = pal(s.side), ka = f.a === 'ru', hs = heliSpr(s.side);
  const sx = v.x + SUN[0] * alt * 1.7, sy = v.y + SUN[1] * alt * 1.7, y = v.y - alt * 0.3, ra = rt * (landed ? 6 : 34) + s.id;
  const H = heliImg(f.a), q = a + TAU / 4, hb = H ? (H.hub - 2) * sk : 0;
  if (H) put(tint(H.i, 'S' + H.i.src, SHC), sx, sy, q, sk, 0.3); else put(tint(hs, 'SH' + f.k, SHC), sx, sy, a, sk, 0.3);
  wt(); disc(cx, sx + Math.cos(a) * 2.5, sy + Math.sin(a) * 2.5, 19); cx.fillStyle = 'rgba(18,26,42,.1)'; cx.fill();
  if (H) put(H.i, v.x, y, q, sk); else put(hs, v.x, y, a, sk);
  const RS = H && rotorSheet(f.a); // blade sheet: one loop = one blade interval at 34 rad/s, so the angle picks the frame
  if (RS) { const iv = 34 * RS.sec; frameAt(RS, Math.floor((((ra % iv) + iv) % iv) / iv * RS.n) % RS.n, v.x + Math.cos(a) * hb, y + Math.sin(a) * hb, q, (ka ? 1.13 : 1.04) * 46 * sk); }
  else rotor(v.x + Math.cos(a) * hb, y + Math.sin(a) * hb, a, sk, ra, ka);
  wt(); if (v.fire > 0) flash(v.x + Math.cos(a) * 16 * sk, y + Math.sin(a) * 16 * sk, 5 * (0.6 + v.fire * 3), a);
}
function drawDrone(T, s, z) {
  const v = s.veh, K = KIND.drone, a = v.a, sk = 1.15, sel = T.sel?.includes(s.id);
  wt();
  if (sel && s.oc) { // orbit + sensor footprint
    cx.strokeStyle = 'rgba(255,255,255,.45)'; cx.lineWidth = 1.4 / z; cx.setLineDash([6 / z, 6 / z]); cx.lineDashOffset = -rt * 10 / z; disc(cx, s.oc.x, s.oc.y, K.orb); cx.stroke(); cx.setLineDash([]);
    cx.strokeStyle = 'rgba(140,220,255,.18)'; cx.lineWidth = 1 / z; disc(cx, s.oc.x, s.oc.y, K.eye); cx.stroke();
  }
  const shape = col => { cx.fillStyle = col; cx.fillRect(-9, -1.2, 18, 2.4); oval(cx, 8, 0, 3.2, 1.6); cx.fill(); cx.fillRect(0, -17, 3, 34); cx.beginPath(); cx.moveTo(-8, 0); cx.lineTo(-12, -5); cx.lineTo(-11, -5); cx.lineTo(-7, 0); cx.lineTo(-11, 5); cx.lineTo(-12, 5); cx.closePath(); cx.fill(); };
  const D = droneArt(pal(s.side).a);
  if (D) { put(tint(D, 'S' + D.src, SHC), v.x + SUN[0] * K.alt * 1.2, v.y + SUN[1] * K.alt * 1.2, a + TAU / 4, sk * 0.9, 0.14); put(D, v.x, v.y, a + TAU / 4, sk); rot(v.x, v.y, a, sk); }
  else { rot(v.x + SUN[0] * K.alt * 1.2, v.y + SUN[1] * K.alt * 1.2, a, sk * 0.9); cx.globalAlpha = 0.12; shape('#121a2a'); cx.globalAlpha = 1;
  rot(v.x, v.y, a, sk); shape(s.side === 'A' ? '#a9afb2' : '#8f938a'); }
  cx.fillStyle = teamCol(s.side); cx.fillRect(0, -17, 3, 3); cx.fillRect(0, 14, 3, 3);
  if (!D) { cx.fillStyle = 'rgba(255,255,255,.35)'; cx.fillRect(0.4, -16, 0.8, 32); }
  cx.strokeStyle = 'rgba(30,30,30,.4)'; cx.lineWidth = 0.7; const q = rt * 40; cx.beginPath(); cx.moveTo(-9.5, -Math.cos(q) * 3); cx.lineTo(-9.5, Math.cos(q) * 3); cx.stroke();
  wt();
}
function drawRocketSalvo(T, z) {
  for (const m of T.msl || []) {
    const p = Math.max(0, Math.min(1, 1 - m.t / m.t0)), rk = m.kind === 'rocket', e = rk ? p * p * 0.35 + p * 0.65 : p;
    const hx = m.sx + (m.x - m.sx) * e, hy = m.sy + (m.y - m.sy) * e;
    if (!vis(hx, hy, 300) && !vis(m.x, m.y, 60)) continue;
    const tl = rk ? 0.3 : 0.45, e0 = Math.max(0, e - tl), tx = m.sx + (m.x - m.sx) * e0, ty = m.sy + (m.y - m.sy) * e0;
    const g = cx.createLinearGradient(tx, ty, hx, hy); g.addColorStop(0, 'rgba(210,205,195,0)'); g.addColorStop(0.7, `rgba(215,210,200,${rk ? 0.55 : 0.4})`); g.addColorStop(1, 'rgba(255,240,200,.9)');
    cx.strokeStyle = g; cx.lineCap = 'round'; cx.lineWidth = (rk ? 4 : 2.4) / Math.max(0.6, z) ; cx.beginPath(); cx.moveTo(tx, ty); cx.lineTo(hx, hy); cx.stroke(); cx.lineCap = 'butt';
    const gl = FIRE(), r = rk ? 7 : 4.5; cx.drawImage(gl, hx - r, hy - r, r * 2, r * 2);
    if (rk && m.side === 'A' && m.t < 2.5) { cx.strokeStyle = `rgba(255,80,50,${0.5 + 0.4 * Math.sin(rt * 12)})`; cx.lineWidth = 1.2 / z; disc(cx, m.x, m.y, 4 + m.t * 6); cx.stroke(); }
  }
}
function flash(x, y, r, a = 0) {
  wt(); cx.globalCompositeOperation = 'lighter'; const g = GLOW(); cx.drawImage(g, x - r, y - r, r * 2, r * 2);
  put(STAR(), x, y, a + rt * 40 % 0.6, r / 6.5); cx.globalCompositeOperation = 'source-over'; wt();
}
const STAR = () => spr('star', 16, 16, c => { c.fillStyle = rgrad(c, 0, 0, 8, 'rgba(255,255,235,1)', 'rgba(255,210,110,.9)', 'rgba(255,120,30,0)'); for (const [l, w, a] of [[8, 1.3, 0], [4.5, 1, Math.PI / 2], [5, 0.7, 0.8], [5, 0.7, -0.8]]) { c.save(); c.rotate(a); c.beginPath(); c.moveTo(-l * (a ? 1 : 0.35), 0); c.lineTo(0, -w); c.lineTo(l, 0); c.lineTo(0, w); c.closePath(); c.fill(); c.restore(); } }, 6);
function billow(k, c0, c1, c2) { // volumetric cloud lit from the upper left
  return spr('b' + k, 32, 32, c => { const r = rnd(k.charCodeAt(0) * 77 + 5); for (let i = 0; i < 12; i++) { const a = r() * TAU, d = i ? 3 + r() * 7 : 0, x = Math.cos(a) * d, y = Math.sin(a) * d * 0.9, rr = i ? 4.5 + r() * 4 : 8; const g = c.createRadialGradient(x - rr * 0.4, y - rr * 0.45, rr * 0.1, x, y, rr); g.addColorStop(0, c0); g.addColorStop(0.6, c1); g.addColorStop(1, c2); c.fillStyle = g; disc(c, x, y, rr); c.fill(); } }, 3);
}
const BSMK = () => billow('k', 'rgba(118,112,104,.95)', 'rgba(50,46,42,.92)', 'rgba(28,26,24,0)'), BFIRE = () => billow('f', 'rgba(255,240,170,1)', 'rgba(250,140,40,.95)', 'rgba(150,40,10,0)');
const BDUST = () => bio === 'snow' ? billow('s', 'rgba(252,253,255,.95)', 'rgba(204,212,222,.85)', 'rgba(180,190,200,0)') : billow('d' + bio, 'rgba(236,220,186,.92)', 'rgba(172,148,110,.8)', 'rgba(140,118,86,0)');
function wreckFire(T) {
  const fire = BFIRE(), dk = BSMK();
  for (const w of T.wrecks || []) {
    if (!vis(w.x, w.y, 120)) continue; const burn = w.burn ?? 1; if (!burn) continue; const sd = w.x * 0.1 + w.y;
    for (let i = 0; i < 7; i++) { const p = (rt * 0.16 + i / 7 + fr(sd + i) * 0.1) % 1, rr = 5 + p * 22; cx.globalAlpha = (1 - p) * 0.75 * Math.min(1, p * 6); cx.drawImage(dk, w.x - rr + p * 36 + Math.sin(p * 5 + i) * 3, w.y - 4 - rr - p * 70, rr * 2, rr * 2); }
    const FM = sheet('flame'); if (FM) { cx.globalAlpha = 1; frameAt(FM, Math.floor((rt / FM.sec + fr(sd)) * FM.n) % FM.n, w.x, w.y - 5, 0, 18); continue; }
    const s = 6 + Math.sin(rt * 23 + w.x) * 1.4 + Math.sin(rt * 37) * 1.1; cx.globalAlpha = 0.95; cx.globalCompositeOperation = 'lighter';
    cx.drawImage(fire, w.x - s, w.y - 3 - s * 1.2, s * 2, s * 2); cx.drawImage(fire, w.x + 3 - s * 0.6, w.y - 6 - s * 0.6, s * 1.2, s * 1.2);
    cx.globalCompositeOperation = 'source-over';
  }
  cx.globalAlpha = 1;
}
function smokeField(T) {
  const sm = T.sm; if (!sm) return; const gw = T.gw, sp = SMOKE();
  const i0 = Math.max(0, (vx0 / CS | 0) - 2), i1 = Math.min(gw - 1, (vx1 / CS | 0) + 2), j0 = Math.max(0, (vy0 / CS | 0) - 2), j1 = Math.min(T.gh - 1, (vy1 / CS | 0) + 2);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const d = sm[j * gw + i]; if (d < 0.04) continue; const k = j * gw + i, r = CS * (1.1 + Math.min(1, d) * 0.6) * (0.85 + fr(k) * 0.3);
    const x = i * CS + CS / 2 + Math.sin(rt * 0.4 + k) * 4 + (fr(k * 3) - 0.5) * 8, y = j * CS + CS / 2 + Math.cos(rt * 0.33 + k * 1.7) * 4 + (fr(k * 5) - 0.5) * 8;
    cx.globalAlpha = Math.min(0.75, d * 0.8); cx.drawImage(sp, x - r, y - r, r * 2, r * 2);
  }
  cx.globalAlpha = 1;
}
function effects(T, z) {
  const fx = T.fx || []; if (!fx.length) return; const sm = SMOKE(), du = DUST(), bd = BDUST(), bk = BSMK(), fire = BFIRE(), g = GLOW();
  // pass 1: smoke / dust (normal blending)
  for (const e of fx) {
    const p = 1 - e.life / (e.l0 || 1), s = e.s || 1; if (e.k === 'plane') { plane(e, p); continue; } if (!vis(e.x, e.y, 80)) continue;
    const SK = sheet(e.k === 'boom' ? 'impact' : e.k === 'hit' ? 'splash' : e.k === 'smoke' || e.k === 'dust' ? e.k : '');
    if (SK) { frameAt(SK, Math.min(SK.n - 1, Math.floor(p * SK.n)), e.x, e.y, hash(e.x, e.y) * TAU, (e.k === 'boom' ? 5.2 : e.k === 'hit' ? 10 : e.k === 'dust' ? 14 : 5) * s); continue; } // sheet art; code-drawn below as fallback
    if (e.k === 'smoke' || e.k === 'dust' || e.k === 'hit') { const r = (e.k === 'hit' ? 3 : e.k === 'dust' ? 3 : 1) * s * (0.6 + p * 0.9); cx.globalAlpha = (1 - p) * (e.k === 'smoke' ? 0.65 : 0.55); cx.drawImage(e.k === 'smoke' ? sm : du, e.x - r, e.y - r - p * 6, r * 2, r * 2); }
    else if (e.k === 'boom') { const R = 1.25 * s, h = hash(e.x, e.y);
      for (let i = 0; i < 6; i++) { const a = (h + i / 6) * TAU, d = R * (0.3 + p * 1.1), r = R * (0.55 + p * 1.0); cx.globalAlpha = (1 - p) * 0.85 * Math.min(1, p * 6); cx.drawImage(bd, e.x + Math.cos(a) * d - r, e.y + Math.sin(a) * d * 0.7 - r, r * 2, r * 2); }
      for (let i = 0; i < 4; i++) { const q = p * (0.55 + i * 0.18), r = R * (0.45 + q * 1.2); cx.globalAlpha = (1 - p) * 0.9 * Math.min(1, p * 4); cx.drawImage(bk, e.x - r + q * 16 + (fr(h + i) - 0.5) * 8, e.y - r - q * R * 3.4, r * 2, r * 2); }
      if (p < 0.5) for (let i = 0; i < 3; i++) { const r = R * (0.6 + p * 1.2) * (1 - i * 0.2), hh = hash(e.x + i, e.y); cx.globalAlpha = Math.min(1, (1 - p / 0.5) * 1.6) * (1 - i * 0.15); cx.drawImage(fire, e.x - r + (hh - 0.5) * R * 0.7, e.y - r - p * R * (1 + i), r * 2, r * 2); } }
  }
  cx.globalAlpha = 1;
  // pass 2: light (additive)
  cx.globalCompositeOperation = 'lighter';
  const gl = new Path2D(), core = new Path2D();
  for (const e of fx) {
    const p = 1 - e.life / (e.l0 || 1), s = e.s || 1;
    if (e.k === 'tracer') {
      const x2 = e.x2 ?? e.x, y2 = e.y2 ?? e.y, L = Math.hypot(x2 - e.x, y2 - e.y) || 1, h = Math.min(1, p * 1.15), tl = Math.max(0, h - 22 / L);
      const ax = e.x + (x2 - e.x) * tl, ay = e.y + (y2 - e.y) * tl, bx = e.x + (x2 - e.x) * h, by = e.y + (y2 - e.y) * h;
      if (!vis(ax, ay, 20) && !vis(bx, by, 20)) continue; gl.moveTo(ax, ay); gl.lineTo(bx, by); core.moveTo(ax + (bx - ax) * 0.3, ay + (by - ay) * 0.3); core.lineTo(bx, by);
      continue;
    }
    if (!vis(e.x, e.y, 80)) continue;
    if (e.k === 'flash') { const r = 6 * s * (1 - p * 0.5); cx.globalAlpha = 1 - p; cx.drawImage(g, e.x - r, e.y - r, r * 2, r * 2); }
    else if (e.k === 'boom') {
      const R = 1.25 * s;
      if (p < 0.2) { const r = R * 2.6 * (1 - p * 2); cx.globalAlpha = 1 - p * 5; cx.drawImage(g, e.x - r, e.y - r, r * 2, r * 2); }
      if (p < 0.5) { const h = hash(e.y, e.x); cx.globalAlpha = 1 - p * 2; cx.fillStyle = '#ffc070'; for (let i = 0; i < 10; i++) { const a = (h + i * 0.1 + fr(h + i) * 0.08) * TAU, d = R * (0.4 + p * (1.8 + fr(i + h) * 1.4)); cx.fillRect(e.x + Math.cos(a) * d - 0.7, e.y + Math.sin(a) * d - 0.7, 1.4, 1.4); } }
    } else if (e.k === 'hit') { cx.globalAlpha = 1 - p; cx.fillStyle = '#ffe0a0'; const h = hash(e.x * 3, e.y); for (let i = 0; i < 3; i++) { const a = (h + i / 3) * TAU, d = 2 + p * 6; cx.fillRect(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 0.9, 0.9); } }
    else if (e.k === 'shell') { cx.globalAlpha = 1 - p; cx.strokeStyle = 'rgba(255,230,180,.8)'; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(e.x, e.y - 30 * (1 - p)); cx.lineTo(e.x, e.y - 30 * (1 - p) - 12); cx.stroke(); }
  }
  cx.globalAlpha = 1; cx.lineCap = 'round';
  cx.strokeStyle = 'rgba(255,160,60,.5)'; cx.lineWidth = Math.max(2.4, 3.4 / z); cx.stroke(gl);
  cx.strokeStyle = 'rgba(255,250,220,1)'; cx.lineWidth = Math.max(0.8, 1.2 / z); cx.stroke(core);
  cx.globalCompositeOperation = 'source-over';
  // shock rings (normal)
  for (const e of fx) if (e.k === 'boom') { const p = 1 - e.life / (e.l0 || 1); if (p < 0.3 && vis(e.x, e.y, 80)) { cx.globalAlpha = (0.3 - p) * 2; cx.strokeStyle = '#fff6e0'; cx.lineWidth = 1.5 / z; disc(cx, e.x, e.y, 1.25 * (e.s || 1) * (0.6 + p * 2.5)); cx.stroke(); } }
  cx.globalAlpha = 1;
}
const planeSpr = () => spr('plane', 44, 40, c => {
  c.fillStyle = lgrad(c, 0, -18, 0, 18, '#8a9078', '#6a7058', '#4a5040'); // faces +x
  poly(c, [20, 0, 15, -2, 3, -2.4, 1, -18, -4, -18, -5, -2.4, -14, -2, -17, -8, -20, -8, -19, 0, -20, 8, -17, 8, -14, 2, -5, 2.4, -4, 18, 1, 18, 3, 2.4, 15, 2]); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.5; c.stroke(); c.fillStyle = 'rgba(140,190,220,.8)'; oval(c, 9, 0, 3, 1.2); c.fill();
  c.fillStyle = '#2a2c24'; c.fillRect(-1, -12, 3, 1.4); c.fillRect(-1, 10.6, 3, 1.4);
}, 3);
function plane(e, p) {
  const x2 = e.x2 ?? e.x, y2 = e.y2 ?? e.y, x = e.x + (x2 - e.x) * p, y = e.y + (y2 - e.y) * p, a = Math.atan2(y2 - e.y, x2 - e.x), s = planeSpr();
  if (!vis(x, y, 120) && !vis(x + 60, y + 90, 120)) return; cx.globalAlpha = 1;
  put(tint(s, 'planeSh', '#000'), x + 50, y + 80, a, 1.2, 0.28); put(s, x, y, a, 1.3); wt();
}
function shells(T, z) {
  const L = T.shells || []; if (!L.length) return;
  const zone = [];
  for (const s of L) {
    if (!vis(s.x, s.y, 120)) continue; const pu = 0.5 + 0.5 * Math.sin(rt * 10);
    if (s.kind === 'ranging') { cx.strokeStyle = `rgba(255,220,90,${0.6 + pu * 0.4})`; cx.lineWidth = 1.6 / z; const r = 6 + s.t * 2; cx.beginPath(); cx.moveTo(s.x - r, s.y); cx.lineTo(s.x - r / 3, s.y); cx.moveTo(s.x + r / 3, s.y); cx.lineTo(s.x + r, s.y); cx.moveTo(s.x, s.y - r); cx.lineTo(s.x, s.y - r / 3); cx.moveTo(s.x, s.y + r / 3); cx.lineTo(s.x, s.y + r); cx.stroke(); disc(cx, s.x, s.y, r * 0.8); cx.stroke(); continue; }
    const smk = s.kind === 'smoke'; let zz = zone.find(q => q.smk === smk && Math.hypot(q.x - s.x, q.y - s.y) < 160);
    if (!zz) zone.push(zz = { x: s.x, y: s.y, n: 0, sx: 0, sy: 0, r: 0, smk, pts: [] }); zz.n++; zz.sx += s.x; zz.sy += s.y; zz.pts.push(s);
    // whistle: shrinking ring + falling shadow
    if (s.t < 2.5) { const k = s.t / 2.5; cx.strokeStyle = smk ? 'rgba(255,255,255,.7)' : 'rgba(255,70,50,.85)'; cx.lineWidth = 1.2 / z; disc(cx, s.x, s.y, 3 + k * 14); cx.stroke(); cx.fillStyle = 'rgba(0,0,0,.35)'; oval(cx, s.x, s.y, 2 + (1 - k) * 2, 1.2 + (1 - k)); cx.fill(); }
  }
  for (const q of zone) {
    const x = q.sx / q.n, y = q.sy / q.n; let r = q.smk ? SUPPORT.smoke.r : SUPPORT.arty.r; for (const s of q.pts) r = Math.max(r, Math.hypot(s.x - x, s.y - y) + 20);
    const pu = 0.5 + 0.5 * Math.sin(rt * 6); cx.fillStyle = q.smk ? 'rgba(255,255,255,.06)' : `rgba(255,40,30,${0.06 + pu * 0.05})`; disc(cx, x, y, r); cx.fill();
    cx.strokeStyle = q.smk ? 'rgba(255,255,255,.6)' : 'rgba(255,60,40,.85)'; cx.lineWidth = 2 / z; cx.setLineDash([8 / z, 5 / z]); cx.lineDashOffset = -rt * 20 / z; disc(cx, x, y, r); cx.stroke(); cx.setLineDash([]);
  }
}
function fog(T) {
  if (!T.vis) return; const gw = T.gw, gh = T.gh;
  if (!fogC) { fogC = document.createElement('canvas'); fogX = fogC.getContext('2d'); }
  if (fogRef !== T.vis || rt - fogT > 0.25) {
    fogRef = T.vis; fogT = rt; if (fogC.width !== gw) { fogC.width = gw; fogC.height = gh; }
    const img = fogX.createImageData(gw, gh), d = img.data; for (let k = 0; k < gw * gh; k++) { d[k * 4] = 8; d[k * 4 + 1] = 12; d[k * 4 + 2] = 20; d[k * 4 + 3] = T.vis[k] ? 0 : 92; } fogX.putImageData(img, 0, 0);
  }
  const sx = Math.max(0, vx0 / CS), sy = Math.max(0, vy0 / CS), ex = Math.min(gw, vx1 / CS), ey = Math.min(gh, vy1 / CS); if (ex <= sx || ey <= sy) return;
  cx.imageSmoothingEnabled = true; cx.drawImage(fogC, sx, sy, ex - sx, ey - sy, sx * CS, sy * CS, (ex - sx) * CS, (ey - sy) * CS);
}
// ---- objectives ----
function objectivesGround(T, z) {
  for (const o of T.obj || []) {
    if (!vis(o.x, o.y, o.r + 10)) continue; const c = o.own ? teamCol(o.own) : '#d8d4c4', cont = contested(T, o), pu = cont ? 0.5 + 0.5 * Math.sin(rt * 7) : 0;
    cx.fillStyle = c; cx.globalAlpha = 0.1 + pu * 0.08; disc(cx, o.x, o.y, o.r); cx.fill(); cx.globalAlpha = 0.55 + pu * 0.4;
    cx.strokeStyle = c; cx.lineWidth = 1.6 / z; cx.setLineDash([6 / z, 4 / z]); disc(cx, o.x, o.y, o.r); cx.stroke(); cx.setLineDash([]); cx.globalAlpha = 1;
    if (o.cap) { cx.strokeStyle = teamCol(o.cap > 0 ? 'A' : 'E'); cx.lineWidth = 4 / z; cx.beginPath(); cx.arc(o.x, o.y, o.r, -Math.PI / 2, -Math.PI / 2 + Math.abs(o.cap) * TAU); cx.stroke(); }
  }
}
function contested(T, o) {
  let a = 0, e = 0, r2 = o.r * o.r;
  for (const s of T.sq) { if (s.state === 'dead') continue; const dx = s.x - o.x, dy = s.y - o.y; if (dx * dx + dy * dy < r2 * 1.2) s.side === 'A' ? a++ : e++; }
  return a && e;
}
function objectivesFlags(T, z) {
  for (const o of T.obj || []) {
    const x = (o.x - T.cam.x) * z, y = (o.y - T.cam.y) * z; if (x < -30 || y < -40 || x > VW + 30 || y > VH + 30) continue;
    const c = o.own ? teamCol(o.own) : '#cfcab8', cont = contested(T, o), wave = Math.sin(rt * 5 + o.x) * 1.5;
    cx.fillStyle = 'rgba(0,0,0,.35)'; oval(cx, x + 2, y + 1, 4, 2); cx.fill();
    cx.strokeStyle = '#2a2a24'; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x, y - 28); cx.stroke();
    cx.fillStyle = c; cx.beginPath(); cx.moveTo(x, y - 28); cx.quadraticCurveTo(x + 9, y - 30 + wave, x + 19, y - 27 + wave); cx.lineTo(x + 19, y - 15 + wave); cx.quadraticCurveTo(x + 9, y - 18 + wave, x, y - 16); cx.fill();
    cx.strokeStyle = 'rgba(0,0,0,.4)'; cx.lineWidth = 0.8; cx.stroke();
    cx.font = '800 10px Inter,system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#fff'; cx.fillText(o.id, x + 9.5, y - 21.5 + wave * 0.6);
    if (cont) { cx.globalAlpha = 0.6 + 0.4 * Math.sin(rt * 7); cx.font = '800 8px Inter,system-ui,sans-serif'; pill(x + 9, y - 38, 'CONTESTED', '#e8a020', '#1a1408'); cx.globalAlpha = 1; }
  }
}
// ---- orders / selection (world space, under units) ----
const ORDC = { move: '#7fd0ff', fast: '#ffd36b', sneak: '#c3a2ff', retreat: '#ff9a5a', hold: '#9be37a', attack: '#ff4a3a', idle: '#ffffff' };
function orders(T, z) {
  const sel = T.sel || []; if (!sel.length) return;
  for (const id of sel) {
    const s = T.sq.find(q => q.id === id); if (!s || s.state === 'dead') continue;
    const cxs = s.veh ? s.veh.x : s.x, cys = s.veh ? s.veh.y : s.y;
    let rad = s.veh ? 20 : 10; for (const m of s.men) if (m.st === 'ok') rad = Math.max(rad, Math.hypot(m.x - cxs, m.y - cys) + 8);
    cx.strokeStyle = 'rgba(0,0,0,.4)'; cx.lineWidth = 3.5 / z; disc(cx, cxs, cys, rad); cx.stroke();
    cx.strokeStyle = '#fff'; cx.lineWidth = 1.8 / z; cx.setLineDash([7 / z, 4 / z]); cx.lineDashOffset = -rt * 14 / z; cx.stroke(); cx.setLineDash([]);
    const o = s.ord; if (!o) continue;
    if (o.t === 'attack' && o.tgt != null) { const tg = T.sq.find(q => q.id === o.tgt); if (tg && (tg.side === 'A' || tg.seen === 1)) { const tx1 = tg.veh ? tg.veh.x : tg.x, ty1 = tg.veh ? tg.veh.y : tg.y; cx.globalAlpha = 0.75; cx.setLineDash([10 / z, 5 / z]); arrow(cxs, cys, tx1, ty1, ORDC.attack, z, 0); cx.setLineDash([]); cx.globalAlpha = 1; cx.strokeStyle = ORDC.attack; cx.lineWidth = 2 / z; disc(cx, tx1, ty1, 16); cx.stroke(); continue; } }
    if (o.t === 'idle' || o.x == null) continue;
    const pts = [[cxs, cys], ...((o.path && o.path.length) ? o.path : []), [o.x, o.y]];
    const col = ORDC[o.t] || '#fff'; cx.beginPath(); cx.moveTo(pts[0][0], pts[0][1]); for (const p of pts) cx.lineTo(p[0], p[1]);
    cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(0,0,0,.4)'; cx.lineWidth = 4 / z; cx.stroke();
    cx.strokeStyle = col; cx.lineWidth = 2 / z; cx.setLineDash([8 / z, 6 / z]); cx.lineDashOffset = -rt * 24 / z; cx.stroke(); cx.setLineDash([]);
    const a = pts[pts.length - 2], b = pts[pts.length - 1]; arrowHead(a[0], a[1], b[0], b[1], col, z);
  }
}
function arrow(x0, y0, x1, y1, col, z) { cx.strokeStyle = 'rgba(0,0,0,.4)'; cx.lineWidth = 4 / z; cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(x1, y1); cx.stroke(); cx.strokeStyle = col; cx.lineWidth = 2.2 / z; cx.stroke(); arrowHead(x0, y0, x1, y1, col, z); }
function arrowHead(x0, y0, x1, y1, col, z) { const a = Math.atan2(y1 - y0, x1 - x0), l = 11 / z, w = 6 / z; cx.fillStyle = col; poly(cx, [x1, y1, x1 - Math.cos(a) * l - Math.sin(a) * w, y1 - Math.sin(a) * l + Math.cos(a) * w, x1 - Math.cos(a) * l + Math.sin(a) * w, y1 - Math.sin(a) * l - Math.cos(a) * w]); cx.fill(); cx.strokeStyle = 'rgba(0,0,0,.5)'; cx.lineWidth = 1 / z; cx.stroke(); }
// ---- squad plates (screen space) ----
function pill(x, y, t, bg, fg) { const w = cx.measureText(t).width + 8; cx.fillStyle = bg; rrect(cx, x - w / 2, y - 5.5, w, 11, 5.5); cx.fill(); cx.fillStyle = fg; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(t, x, y + 0.5); }
function icon(k, x, y, col) {
  cx.strokeStyle = col; cx.fillStyle = col; cx.lineWidth = 1.3; cx.lineCap = 'round'; cx.beginPath();
  switch (k) {
    case 'rifle': cx.moveTo(x - 4, y + 3); cx.lineTo(x + 4, y - 3); cx.stroke(); break;
    case 'mg': cx.moveTo(x - 4, y + 3); cx.lineTo(x + 4, y - 3); cx.moveTo(x - 4, y - 3); cx.lineTo(x + 4, y + 3); cx.stroke(); break;
    case 'at': poly(cx, [x + 4.5, y, x - 3, y - 3, x - 3, y + 3]); cx.fill(); break;
    case 'mortar': cx.arc(x, y + 1.5, 2.6, 0, TAU); cx.moveTo(x, y - 1); cx.lineTo(x + 2.5, y - 4.5); cx.stroke(); break;
    case 'sniper': cx.arc(x, y, 3.4, 0, TAU); cx.moveTo(x - 4.5, y); cx.lineTo(x + 4.5, y); cx.moveTo(x, y - 4.5); cx.lineTo(x, y + 4.5); cx.stroke(); break;
    case 'tank': rrect(cx, x - 4.5, y - 2.5, 7, 5, 1.2); cx.fill(); cx.fillRect(x + 1, y - 0.6, 4.5, 1.2); break;
    default: rrect(cx, x - 4.5, y - 2.2, 9, 4.4, 1.5); cx.fill(); cx.fillRect(x, y - 3.6, 1.2, 1.4);
  }
}
function plates(T, z) {
  cx.font = '800 7px Inter,system-ui,sans-serif';
  const sel = T.sel || [];
  for (const s of T.sq) {
    if (s.state === 'dead') continue; const mine = s.side === 'A';
    if (!mine && s.seen !== 1) { // last known position ghost
      if (s.lx == null) continue; const x = (s.lx - T.cam.x) * z, y = (s.ly - T.cam.y) * z; if (x < -20 || y < -20 || x > VW + 20 || y > VH + 20) continue;
      cx.globalAlpha = 0.45; cx.strokeStyle = teamCol('E'); cx.lineWidth = 1.2; cx.setLineDash([3, 2]); rrect(cx, x - 9, y - 7, 18, 14, 3); cx.stroke(); cx.setLineDash([]);
      icon(s.kind, x - 2, y, teamCol('E')); cx.fillStyle = teamCol('E'); cx.font = '800 8px Inter,system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('?', x + 5.5, y + 0.5); cx.font = '800 7px Inter,system-ui,sans-serif'; cx.globalAlpha = 1; continue;
    }
    const px = s.veh ? s.veh.x : s.x, py = s.veh ? s.veh.y : s.y, x = Math.round((px - T.cam.x) * z), y = Math.round((py - T.cam.y) * z - (s.veh ? 26 : 22) * Math.max(0.55, Math.min(1, z)) - 6);
    if (x < -40 || y < -30 || x > VW + 40 || y > VH + 40) continue;
    const K = KIND[s.kind] || KIND.rifle, n = s.veh ? (K.hp || 3) : (K.men || s.men.length), have = s.veh ? Math.max(0, Math.ceil(s.veh.hp)) : s.men.filter(m => m.st === 'ok').length;
    const w = 15 + n * 4 + 3, h = 13, x0 = x - w / 2, col = teamCol(s.side), isSel = sel.includes(s.id);
    cx.fillStyle = 'rgba(0,0,0,.35)'; rrect(cx, x0 + 1, y + 1.5, w, h, 3.5); cx.fill();
    cx.fillStyle = isSel ? 'rgba(30,38,30,.92)' : 'rgba(14,18,14,.78)'; rrect(cx, x0, y, w, h, 3.5); cx.fill();
    cx.fillStyle = col; rrect(cx, x0, y, 3, h, [3.5, 0, 0, 3.5]); cx.fill();
    if (isSel) { cx.strokeStyle = '#fff'; cx.lineWidth = 1.2; rrect(cx, x0, y, w, h, 3.5); cx.stroke(); }
    icon(s.kind, x0 + 9, y + 5.5, '#eef0e6');
    for (let i = 0; i < n; i++) { cx.fillStyle = i < have ? col : 'rgba(255,255,255,.16)'; cx.fillRect(x0 + 16 + i * 4, y + 3, 3, 5); }
    const su = Math.max(0, Math.min(1, (s.sup || 0) / 100)); cx.fillStyle = 'rgba(255,255,255,.12)'; cx.fillRect(x0 + 4, y + h - 3.2, w - 6, 2);
    if (su > 0) { cx.fillStyle = `rgb(255,${Math.round(220 - su * 180)},${Math.round(60 - su * 40)})`; cx.fillRect(x0 + 4, y + h - 3.2, (w - 6) * su, 2); }
    const st = s.veh && s.veh.ct != null ? ['CRITICAL', '#d8322a', '#fff'] : s.state === 'pinned' ? ['PINNED', '#e8a020', '#1a1408'] : s.state === 'broken' || s.state === 'routed' ? ['BROKEN', '#d8322a', '#fff'] : s.dug && mine && !s.veh && T.sel?.includes(s.id) ? ['DUG IN', '#8a7448', '#fff'] : null;
    if (st) pill(x, y - 7, st[0], st[1], st[2]);
    else if (s.vet) { cx.fillStyle = '#ffd36b'; for (let i = 0; i < s.vet; i++) { cx.beginPath(); cx.arc(x - (s.vet - 1) * 3 + i * 6, y - 3, 1.6, 0, TAU); cx.fill(); } }
  }
}

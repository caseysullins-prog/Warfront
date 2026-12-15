// COMMAND BATTLE renderer: top-down battlefield drawn from T (see model.js). Terrain is painted once into an offscreen
// canvas (patched for new craters / destroyed buildings); units, roofs, tree crowns and effects come from cached sprites.
// No per-frame shadowBlur, everything outside the view is culled. Camera: screen = (world - T.cam) * T.cam.z.
import { CS, TR, KIND, SUPPORT, rnd } from './model.js';
import { rrect, poly, disc, oval, lgrad, rgrad, teamCol } from '../kit.js';

const TAU = Math.PI * 2, SS = 6, MK = 1.55, VK = 1.25; // MK/VK: man / vehicle draw scale // sprite pixels per world unit
let cv, cx, VW = 390, VH = 844, DPR = 1, rt = 0;
let tc = null, tx, TS = 2, cacheT = null, dirty = 1, nCr = 0, crowns = [], roofs = [], bio, fogC = null, fogX, fogRef = null, fogT = 0;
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

// faction kit from the team colour (kit.js swaps USA blue / Iron Pact red with the campaign side)
const PAL = {};
function pal(side) {
  const c = teamCol(side); if (PAL[c]) return PAL[c];
  const blue = c === '#4a90e2';
  return PAL[c] = blue
    ? { c, k: 'b', hull: '#857f5c', hd: '#57533c', hl: '#aaa47e', uni: '#71704f', ud: '#4f4e36', hel: '#5b5c40' }
    : { c, k: 'r', hull: '#55653f', hd: '#344028', hl: '#76885c', uni: '#4b5a3c', ud: '#323e28', hel: '#3e4a32' };
}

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

// ---- soldier sprites (face +x) ----
function manArt(c, f, pose, wp, dead) {
  const uni = dead ? '#6c6b64' : f.uni, ud = dead ? '#55544e' : f.ud, hel = dead ? '#6a6a62' : f.hel, team = dead ? '#7a7a74' : f.c;
  c.lineCap = 'round';
  if (pose === 'ok') {
    c.fillStyle = 'rgba(0,0,0,.32)'; oval(c, 0.9, 1.3, 3.2, 3.1); c.fill();
    c.fillStyle = '#34342a'; rrect(c, -3.3, -1.7, 2.3, 3.4, 0.7); c.fill();                       // pack
    c.strokeStyle = uni; c.lineWidth = 1.15; c.beginPath(); c.moveTo(0.2, -2.5); c.lineTo(2.9, -0.1); c.moveTo(0.2, 2.5); c.lineTo(3.6, 0.5); c.stroke(); // arms
    gun(c, wp, 0);
    c.fillStyle = lgrad(c, 0, -3, 0, 3, f.hl ? uni : uni, uni, ud); oval(c, -0.2, 0, 1.9, 3.1); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 0.3; c.stroke();
    c.fillStyle = rgrad(c, -0.3, -0.5, 2, '#9a9c80', hel, '#2a2c20'); disc(c, 0.2, 0, 1.75); c.fill();
    c.strokeStyle = team; c.lineWidth = 0.5; disc(c, 0.2, 0, 1.6); c.stroke();
  } else {
    const down = pose === 'down';
    c.fillStyle = 'rgba(0,0,0,.28)'; oval(c, -1.6, 0.9, 5.2, 2.6); c.fill();
    c.strokeStyle = ud; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-2.5, -0.8); c.lineTo(-7, down ? -2.6 : -1.5); c.moveTo(-2.5, 0.8); c.lineTo(-7, down ? 2.2 : 1.3); c.stroke();
    if (down) { c.strokeStyle = uni; c.lineWidth = 1.05; c.beginPath(); c.moveTo(0, -1.6); c.lineTo(1.2, -4.4); c.moveTo(0, 1.6); c.lineTo(2.2, 3.6); c.stroke(); }
    else { c.strokeStyle = uni; c.lineWidth = 1.05; c.beginPath(); c.moveTo(0, -1.8); c.lineTo(2.5, -0.4); c.moveTo(0, 1.8); c.lineTo(2.8, 0.7); c.stroke(); gun(c, wp, 1); }
    c.fillStyle = uni; oval(c, -1.3, 0, 3, 1.95); c.fill(); c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 0.3; c.stroke();
    if (!down) { c.fillStyle = '#34342a'; rrect(c, -2.8, -1.2, 2, 2.4, 0.6); c.fill(); }
    c.fillStyle = down ? (dead ? '#8a8478' : '#c9a98a') : rgrad(c, 1.3, -0.4, 1.8, '#9a9c80', hel, '#2a2c20'); disc(c, 2.1, 0, down ? 1.25 : 1.6); c.fill();
    if (!down) { c.strokeStyle = team; c.lineWidth = 0.45; disc(c, 2.1, 0, 1.45); c.stroke(); }
    else if (!dead) { c.fillStyle = hel; disc(c, 3.4, -2.6, 1.3); c.fill(); }                   // helmet dropped beside
  }
}
function gun(c, wp, pr) {
  const y = pr ? 0.6 : 0.6, x0 = pr ? 1 : -0.4;
  if (wp === 'mg') { c.strokeStyle = '#22201a'; c.lineWidth = 1; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + 6.4, y); c.stroke(); c.lineWidth = 0.4; c.beginPath(); c.moveTo(x0 + 5.2, y); c.lineTo(x0 + 6, y - 1.2); c.moveTo(x0 + 5.2, y); c.lineTo(x0 + 6, y + 1.2); c.stroke(); c.fillStyle = '#4a4a3a'; c.fillRect(x0 + 1.2, y - 1.6, 1.6, 1); }
  else if (wp === 'at') { c.strokeStyle = '#4e5634'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x0 - 2.6, y + 0.9); c.lineTo(x0 + 5, y + 0.9); c.stroke(); c.fillStyle = '#6a6a50'; disc(c, x0 + 5.4, y + 0.9, 1); c.fill(); }
  else if (wp === 'sn') { c.strokeStyle = '#2a2218'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + 7.2, y); c.stroke(); c.fillStyle = '#1a1a1a'; c.fillRect(x0 + 1.8, y - 0.55, 2.2, 1.1); }
  else { c.strokeStyle = '#2a241c'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + 5.2, y); c.stroke(); }
}
const manSpr = (side, pose, wp, dead) => { const f = pal(side); return spr(`m${f.k}${pose}${wp}${dead ? 1 : 0}`, 18, 14, c => manArt(c, f, pose, wp, dead)); };

// ---- vehicle sprites (face +x) ----
function hullArt(c, f, ifv) {
  const L = ifv ? 13 : 15, Wd = ifv ? 7 : 8.5;
  c.fillStyle = 'rgba(0,0,0,.35)'; rrect(c, -L + 2.2, -Wd + 3, L * 2, Wd * 2, 2); c.fill();
  for (const s of [-1, 1]) { // tracks
    const y0 = s > 0 ? Wd - 3 : -Wd;
    c.fillStyle = '#25241e'; rrect(c, -L, y0, L * 2, 3, 1.2); c.fill();
    c.fillStyle = '#3c3a30'; for (let x = -L + 0.6; x < L - 0.5; x += 1.5) c.fillRect(x, y0 + 0.3, 0.7, 2.4);
  }
  c.fillStyle = lgrad(c, 0, -Wd + 2.6, 0, Wd - 2.6, f.hl, f.hull, f.hull, f.hd);
  if (ifv) poly(c, [-L + 0.5, -Wd + 2.4, L - 4, -Wd + 2.4, L, -2.5, L, 2.5, L - 4, Wd - 2.4, -L + 0.5, Wd - 2.4]);
  else rrect(c, -L + 0.8, -Wd + 2.2, L * 2 - 1.6, Wd * 2 - 4.4, 1.6);
  c.fill(); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.4; c.stroke();
  c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(L - (ifv ? 4.5 : 4), -Wd + 2.6, ifv ? 4 : 3, Wd * 2 - 5.2);            // glacis
  c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 0.35; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-L + 1.6 + i * 1.1, -Wd + 3.6); c.lineTo(-L + 1.6 + i * 1.1, Wd - 3.6); c.stroke(); } // engine grille
  c.fillStyle = f.hd; c.fillRect(-L + 7, -Wd + 2.4, 4, 1.4); c.fillRect(-L + 7, Wd - 3.8, 4, 1.4);                    // stowage
  c.fillStyle = f.c; c.fillRect(-L + 1, -1, 1.2, 2);                                                                    // rear id mark
  if (ifv) { c.fillStyle = f.hd; rrect(c, -L + 0.4, -2.6, 1.6, 5.2, 0.4); c.fill(); c.fillStyle = 'rgba(255,255,255,.12)'; disc(c, 6, -2.6, 1); c.fill(); }
}
function turretArt(c, f, ifv) {
  if (ifv) { c.fillStyle = 'rgba(0,0,0,.3)'; disc(c, 0.8, 1.2, 4.2); c.fill(); c.fillStyle = rgrad(c, -1, -1.5, 5, f.hl, f.hull, f.hd); poly(c, [-3.6, -3.4, 2.4, -3.6, 4, -1.4, 4, 1.4, 2.4, 3.6, -3.6, 3.4]); c.fill(); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.35; c.stroke(); c.fillStyle = f.c; disc(c, -1.4, 1.4, 0.9); c.fill(); c.fillStyle = '#2a2a22'; disc(c, -1.2, -1.4, 1.1); c.fill(); return; }
  c.fillStyle = 'rgba(0,0,0,.3)'; oval(c, 1, 1.6, 7, 6); c.fill();
  c.fillStyle = rgrad(c, -2, -2, 8, f.hl, f.hull, f.hd); poly(c, [-6.8, -3.8, -4, -5.6, 3.4, -5.4, 6.4, -2.6, 6.4, 2.6, 3.4, 5.4, -4, 5.6, -6.8, 3.8]); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 0.4; c.stroke();
  c.fillStyle = f.hd; c.fillRect(5.4, -1.9, 2.6, 3.8);                                       // mantlet
  c.fillStyle = '#2b2a22'; disc(c, -2.4, -2.2, 1.7); c.fill(); c.fillStyle = f.hl; disc(c, -2.6, -2.4, 1.1); c.fill(); // hatch
  c.strokeStyle = '#1e1e18'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(-2.2, -3.4); c.lineTo(1.5, -4.6); c.stroke(); // cupola MG
  c.fillStyle = f.c; disc(c, -2.4, 2.6, 1.5); c.fill(); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 0.3; c.stroke();
  c.fillStyle = 'rgba(255,255,255,.1)'; poly(c, [-6.8, -3.8, -4, -5.6, 3.4, -5.4, 0, -3, -5, -2.4]); c.fill();
}
const hullSpr = (side, ifv) => { const f = pal(side); return spr(`h${f.k}${ifv}`, 36, 24, c => hullArt(c, f, ifv)); };
const turSpr = (side, ifv) => { const f = pal(side); return spr(`t${f.k}${ifv}`, 18, 16, c => turretArt(c, f, ifv)); };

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

// ---- terrain cache ----
function paintTerrain(T) {
  bio = T.bio || 'temperate'; const B = BIO[bio] || BIO.temperate, W = T.W, H = T.H, gw = T.gw, gh = T.gh, R = rnd((T.seed || 7) + 11);
  if (!tc) { tc = document.createElement('canvas'); }
  TS = Math.min(2, Math.max(1, DPR)); tc.width = Math.ceil(W * TS); tc.height = Math.ceil(H * TS); tx = tc.getContext('2d'); tx.setTransform(TS, 0, 0, TS, 0, 0);
  const c = tx, at = (i, j) => (i < 0 || j < 0 || i >= gw || j >= gh ? -1 : T.c[j * gw + i]);
  c.fillStyle = B.g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 1500; i++) { c.globalAlpha = 0.18 + R() * 0.2; c.fillStyle = B.bl[i % B.bl.length]; oval(c, R() * W, R() * H, 10 + R() * 40, 6 + R() * 24, R() * 3); c.fill(); }
  c.globalAlpha = 0.5; for (let i = 0; i < 9000; i++) { c.fillStyle = B.sp[i % 3]; c.fillRect(R() * W, R() * H, 0.6 + R() * 1.1, 0.6 + R() * 1.1); }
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
  each(TR.FIELD, (i, j, x, y) => {
    const p = ((i / 6 | 0) * 7 + (j / 5 | 0) * 3) % 3, [f0, f1] = B.field[p], hor = ((i / 6 | 0) + (j / 5 | 0)) & 1;
    c.fillStyle = f0; c.fillRect(x, y, CS, CS); c.strokeStyle = f1; c.lineWidth = 1.1; c.beginPath();
    for (let k = 1.5; k < CS; k += 3.3) { if (hor) { c.moveTo(x, y + k); c.lineTo(x + CS, y + k); } else { c.moveTo(x + k, y); c.lineTo(x + k, y + CS); } } c.stroke();
    c.fillStyle = 'rgba(0,0,0,.08)'; for (let k = 0; k < 4; k++) c.fillRect(x + R() * CS, y + R() * CS, 1.5, 1.5);
  });
  // woods floor
  net([TR.TREES], CS * 1.6, B.floor, 0, 0, 0.55); net([TR.TREES], CS * 1.1, B.floor, 0, 0, 0.8);
  // water: bank, deep edge, body, glints
  const wd = [TR.WATER];
  net(wd, CS * 2.1, B.water[0], 0, 0, 0.7); net(wd, CS * 1.7, B.water[0]); net(wd, CS * 1.42, B.water[1]); net(wd, CS * 1.05, B.water[2]); net(wd, CS * 0.45, B.water[3], 0, 0, 0.18);
  each(TR.WATER, (i, j, x, y) => { c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 0.6; for (let k = 0; k < 2; k++) { const a = x + R() * CS, b = y + R() * CS; c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(a + 3, b - 1, a + 6, b); c.stroke(); } });
  // roads
  const rd = [TR.ROAD];
  if (bio === 'urban') net(rd, CS * 1.8, '#8c8a84'); // kerb / pavement
  net(rd, CS * 1.55, B.road[0]); net(rd, CS * 1.28, B.road[1]);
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
  net([TR.HEDGE], 8, 'rgba(0,0,0,.3)', 2, 3); net([TR.HEDGE], 7, B.hedge[0]); net([TR.HEDGE], 4.5, B.hedge[1]);
  each(TR.HEDGE, (i, j, x, y) => { for (let k = 0; k < 5; k++) { c.fillStyle = k & 1 ? B.hedge[2] : B.hedge[1]; disc(c, x + CS / 2 + (R() - 0.5) * CS, y + CS / 2 + (R() - 0.5) * CS * 0.6, 1.6 + R() * 1.6); c.fill(); } });
  net([TR.WALL], 4.6, 'rgba(0,0,0,.35)', 1.5, 2); net([TR.WALL], 4, B.wall[0]); net([TR.WALL], 2.4, B.wall[1]);
  each(TR.WALL, (i, j, x, y) => { c.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < 6; k++) c.fillRect(x + R() * CS, y + R() * CS, 0.5, 1.2); });
  // rubble cells and crater decals
  each(TR.RUBBLE, (i, j, x, y) => rubble(x + CS / 2, y + CS / 2, CS * 0.7, B, R));
  each(TR.CRATER, (i, j, x, y) => crater(x + CS / 2, y + CS / 2, 7 + R() * 3));
  for (const k of T.craters || []) crater(k.x, k.y, k.r || 10); nCr = (T.craters || []).length;
  // buildings: shadow + floor (roof sprite drawn per frame so it can go translucent)
  roofs = [];
  for (const b of T.bld || []) {
    c.fillStyle = 'rgba(0,0,0,.38)'; c.fillRect(b.x + 4, b.y + 5, b.w, b.h);
    floor(b, B);
    const flat = fr(b.x * 0.31 + b.y * 0.17) < B.flat;
    roofs.push({ b, s: roofSpr(b, B, flat), dead: 0 });
  }
  // props
  crowns = [];
  for (const p of T.props || []) { if (p.k === 'tree') crowns.push({ x: p.x, y: p.y, r: 8 + (p.s || 1) * 4, v: crowns.length % 6, a: p.a || 0 }); else propArt(c, p, B); }
  each(TR.TREES, (i, j, x, y) => { const n = 1 + (R() < 0.35); for (let k = 0; k < n; k++) crowns.push({ x: x + 3 + R() * (CS - 6), y: y + 3 + R() * (CS - 6), r: 8 + R() * 5, v: (R() * 6) | 0, a: R() * TAU }); });
  // crown shadows baked into the ground (one path -> no double-darkening)
  c.beginPath(); for (const t of crowns) { c.moveTo(t.x + 4 + t.r, t.y + 6); c.arc(t.x + 4, t.y + 6, t.r, 0, TAU); }
  c.fillStyle = 'rgba(0,0,0,.3)'; c.fill();
  // canopy layer: all crowns painted once (forest maps carry ~2000 trees), blitted above units each frame
  if (!cc) cc = document.createElement('canvas'); CTS = Math.min(1.5, TS); cc.width = Math.ceil(W * CTS); cc.height = Math.ceil(H * CTS);
  const g = cc.getContext('2d'); g.setTransform(CTS, 0, 0, CTS, 0, 0);
  for (const t of crowns) { const sp = spr(`c${bio}${t.v}`, 30, 30, q => crownArt(q, 13.5, B, t.v * 1.7 + 0.3), 4), k = t.r / 13.5; g.save(); g.translate(t.x, t.y); g.rotate(t.a); g.drawImage(sp, -15 * k, -15 * k, 30 * k, 30 * k); g.restore(); }
  // map edge vignette
  c.fillStyle = lgrad(c, 0, 0, 0, 60, 'rgba(0,0,0,.35)', 'rgba(0,0,0,0)'); c.fillRect(0, 0, W, 60);
  c.fillStyle = lgrad(c, 0, H - 60, 0, H, 'rgba(0,0,0,0)', 'rgba(0,0,0,.35)'); c.fillRect(0, H - 60, W, 60);
  dirty = 0; cacheT = T; cSnap = T.c.slice();
}
function crater(x, y, r) {
  const c = tx;
  c.fillStyle = 'rgba(40,30,20,.28)'; disc(c, x, y, r * 1.7); c.fill();
  c.fillStyle = rgrad(c, x + r * 0.2, y + r * 0.25, r, 'rgba(24,18,12,.9)', 'rgba(50,38,26,.85)', 'rgba(110,92,66,.7)'); disc(c, x, y, r); c.fill();
  c.strokeStyle = 'rgba(160,140,108,.5)'; c.lineWidth = r * 0.22; c.beginPath(); c.arc(x, y, r * 0.95, Math.PI * 0.9, Math.PI * 1.9); c.stroke();
  c.fillStyle = 'rgba(30,24,16,.5)'; for (let i = 0; i < 7; i++) { const a = i * 0.9 + x, d = r * (1.2 + fr(x + i) * 0.6); disc(c, x + Math.cos(a) * d, y + Math.sin(a) * d, 0.6 + fr(y + i) * 1.2); c.fill(); }
}
function rubble(x, y, r, B, R) {
  const c = tx; c.fillStyle = 'rgba(0,0,0,.25)'; disc(c, x + 1, y + 1.5, r); c.fill();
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
  if (T.dz && t < 10) { const a = Math.min(1, (10 - t) / 3); for (const s of ['A', 'E']) { const d = T.dz[s]; if (!d) continue; cx.globalAlpha = 0.14 * a; cx.fillStyle = teamCol(s); cx.fillRect(d.x, d.y, d.w, d.h); cx.globalAlpha = 0.6 * a; cx.strokeStyle = teamCol(s); cx.lineWidth = 2 / z; cx.setLineDash([10 / z, 6 / z]); cx.strokeRect(d.x, d.y, d.w, d.h); cx.setLineDash([]); } cx.globalAlpha = 1; }
  objectivesGround(T, z);
  // wrecks
  for (const w of T.wrecks || []) if (vis(w.x, w.y, 40)) { const ifv = w.k === 'ifv' ? 1 : 0; put(tint(hullSpr('E', ifv), 'wh' + ifv, 'rgba(24,20,16,.82)'), w.x, w.y, w.a, VK); put(tint(turSpr('E', ifv), 'wt' + ifv, 'rgba(24,20,16,.82)'), w.x - 2, w.y + 1, w.a + 0.6, VK); }
  wt(); orders(T, z);
  // bodies first, then vehicles, then standing men
  const sq = T.sq || [];
  for (const s of sq) { if (s.side !== own && s.seen !== 1) continue; for (const m of s.men) if (m.st !== 'ok' && vis(m.x, m.y, 10)) body(T, s, m); }
  for (const s of sq) if (s.veh && !KIND[s.kind]?.fly && s.state !== 'dead' && (s.side === own || s.seen === 1) && vis(s.veh.x, s.veh.y, 40)) vehicle(T, s);
  for (const s of sq) { if (s.side !== own && s.seen !== 1) continue; const prone = s.state === 'pinned' || s.ord?.t === 'sneak' || s.state === 'broken' && 0; s.men.forEach((m, i) => { if (m.st === 'ok' && vis(m.x, m.y, 10)) man(s, m, i, prone); }); }
  // roofs (translucent when own troops inside), tree crowns above units
  wt();
  for (const r of roofs) { if (r.dead) continue; const b = r.b; if (!vis(b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h))) continue; const inside = occupied(T, b); cx.globalAlpha = inside ? 0.28 : 1; cx.drawImage(r.s, b.x - 2, b.y - 2, r.s.w, r.s.h); }
  cx.globalAlpha = 1;
  if (crowns.length && ex > sx && ey > sy) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 0.9; cx.drawImage(cc, sx * CTS, sy * CTS, (ex - sx) * CTS, (ey - sy) * CTS, (sx - cam.x) * WZ, (sy - cam.y) * WZ, (ex - sx) * WZ, (ey - sy) * WZ); cx.globalAlpha = 1; }
  wt();
  wreckFire(T); smokeField(T); effects(T, z); shells(T, z); fog(T); drawAir(T, z);
  // screen-space overlays
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  objectivesFlags(T, z); plates(T, z);
  cx.globalAlpha = 1;
}

function occupied(T, b) {
  for (const s of T.sq) if (s.side === 'A' && s.state !== 'dead' && !s.veh) for (const m of s.men) if (m.st === 'ok' && m.x > b.x && m.x < b.x + b.w && m.y > b.y && m.y < b.y + b.h) return true;
  return false;
}
const wpOf = (s, i) => (i ? 'r' : s.kind === 'mg' ? 'mg' : s.kind === 'at' ? 'at' : s.kind === 'sniper' ? 'sn' : 'r');
function man(s, m, i, prone) {
  let r = mem.get(m); if (!r) mem.set(m, r = { px: m.x, py: m.y, ph: 0 });
  const mv = Math.hypot(m.x - r.px, m.y - r.py); r.ph += mv * 0.5; r.px = m.x; r.py = m.y;
  const bob = mv > 0.01 ? Math.sin(r.ph) * 0.06 : 0;
  put(manSpr(s.side, prone ? 'prone' : 'ok', wpOf(s, i), 0), m.x, m.y, m.a + bob, MK);
  if (s.kind === 'mortar' && i === 0) { const ox = m.x + Math.cos(m.a) * 9, oy = m.y + Math.sin(m.a) * 9; wt(); cx.fillStyle = '#2a2a22'; disc(cx, ox, oy, 1.8); cx.fill(); cx.fillStyle = '#555'; disc(cx, ox, oy, 0.9); cx.fill(); }
  if (m.fire > 0) { const d = (prone ? 8 : 6.8) * MK, fx = m.x + Math.cos(m.a) * d, fy = m.y + Math.sin(m.a) * d, k = s.kind === 'mg' && i === 0 ? 1.3 : 0.8; flash(fx, fy, (3 + m.fire * 3) * k); }
}
function body(T, s, m) {
  let r = mem.get(m); if (!r) mem.set(m, r = { px: m.x, py: m.y, ph: 0 });
  if (m.st === 'dead') { if (r.dt == null) r.dt = m.dt ?? T.time ?? 0; const age = (T.time || 0) - r.dt, al = age < 40 ? 0.85 : Math.max(0, 0.85 - (age - 40) / 5); if (al > 0) put(manSpr(s.side, 'down', 'r', 1), m.x, m.y, m.a, MK, al); return; }
  put(manSpr(s.side, 'down', 'r', 0), m.x, m.y, m.a, MK);
  if (s.side === 'A') { wt(); cx.fillStyle = 'rgba(255,255,255,.9)'; disc(cx, m.x, m.y - 6, 1.9); cx.fill(); cx.fillStyle = '#d0302a'; cx.fillRect(m.x - 1.2, m.y - 6.35, 2.4, 0.7); cx.fillRect(m.x - 0.35, m.y - 7.2, 0.7, 2.4); }
}
function vehicle(T, s) {
  const v = s.veh, ifv = s.kind === 'ifv' ? 1 : 0, ta = v.ta ?? v.a;
  let r = mem.get(v); if (!r) mem.set(v, r = { px: v.x, py: v.y, d: 0 });
  r.d += Math.hypot(v.x - r.px, v.y - r.py); r.px = v.x; r.py = v.y;
  put(hullSpr(s.side, ifv), v.x, v.y, v.a, VK);
  const off = (ifv ? 1.5 : -1) * VK, tx0 = v.x + Math.cos(v.a) * off, ty0 = v.y + Math.sin(v.a) * off, rec = (v.fire || 0) * (ifv ? 0.8 : 3);
  const co = Math.cos(ta) * WZ * VK, si = Math.sin(ta) * WZ * VK; cx.setTransform(co, si, -si, co, tx0 * WZ + OX, ty0 * WZ + OY);
  const f = pal(s.side), bl = ifv ? 13 : 20;
  cx.fillStyle = f.hd; cx.fillRect(4 - rec, ifv ? -0.45 : -0.85, bl - 4, ifv ? 0.9 : 1.7);
  cx.fillStyle = 'rgba(255,255,255,.15)'; cx.fillRect(4 - rec, ifv ? -0.45 : -0.85, bl - 4, 0.4);
  if (!ifv) { cx.fillStyle = '#2d2d24'; cx.fillRect(bl - 2.4 - rec, -1.3, 2.4, 2.6); }
  const ts = turSpr(s.side, ifv); cx.drawImage(ts, -ts.w / 2, -ts.h / 2, ts.w, ts.h);
  if (v.fire > 0) flash(tx0 + Math.cos(ta) * (bl + 2) * VK, ty0 + Math.sin(ta) * (bl + 2) * VK, (ifv ? 5 : 11) * (0.5 + v.fire));
  const mx = KIND[s.kind]?.hp || 3;
  if (v.hp < mx) { wt(); const sm = SMOKE(), n = v.hp < mx / 2 ? 3 : 1; for (let i = 0; i < n; i++) { const p = (rt * 0.5 + i / n) % 1, rr = 4 + p * 10; cx.globalAlpha = (1 - p) * 0.55; cx.drawImage(i === 2 ? DARK() : sm, v.x - 4 - rr + p * 10, v.y - rr - p * 22, rr * 2, rr * 2); } cx.globalAlpha = 1; }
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
function heliShape(f) { // local coords, nose at +x
  f(); oval(cx, 3, 0, 10, 3.2); cx.fill(); cx.fillRect(-21, -1, 16, 2); cx.fillRect(-2.5, -7.5, 4, 15); cx.fillRect(-23, -4, 2.5, 8);
}
function drawHeli(T, s, z) {
  const v = s.veh, K = KIND.heli, landed = s.rr === 'arm', alt = landed ? 1.5 : K.alt + Math.sin(rt * 1.7 + s.id) * 1.2, a = v.a, sk = 1.25;
  // ground shadow offset by altitude
  rot(v.x + alt * 0.55, v.y + alt * 0.85, a, sk * 0.92); cx.globalAlpha = 0.28; heliShape(() => { cx.fillStyle = '#000'; }); disc(cx, 2, 0, 15); cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fill(); cx.globalAlpha = 1;
  rot(v.x, v.y, a, sk);
  const body = s.side === 'A' ? '#4b5541' : '#5d5a45';
  heliShape(() => { cx.fillStyle = body; });
  cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fillRect(-2, -7.5, 3, 1.6); cx.fillRect(-2, 5.9, 3, 1.6); // rocket pods
  cx.fillStyle = teamCol(s.side); cx.fillRect(-23, -4, 2.5, 8); cx.fillRect(-12, -1, 3, 2);
  cx.fillStyle = 'rgba(170,215,235,.85)'; oval(cx, 9.5, 0, 2.6, 1.8); cx.fill(); oval(cx, 5.5, 0, 2.4, 2); cx.fill();
  cx.fillStyle = 'rgba(255,255,255,.18)'; oval(cx, 4, -1.4, 7, 1); cx.fill();
  // rotor: translucent disc + two spinning blades; tail rotor
  const sp = landed ? 6 : 34, ra = rt * sp + s.id;
  disc(cx, 2, 0, 16); cx.fillStyle = 'rgba(30,30,28,.16)'; cx.fill(); cx.strokeStyle = 'rgba(20,20,18,.28)'; cx.lineWidth = 0.6; cx.stroke();
  cx.strokeStyle = 'rgba(25,25,22,.55)'; cx.lineWidth = 1.3; cx.beginPath();
  for (let b = 0; b < 2; b++) { const q = ra + b * Math.PI / 2; cx.moveTo(2 - Math.cos(q) * 16, -Math.sin(q) * 16); cx.lineTo(2 + Math.cos(q) * 16, Math.sin(q) * 16); }
  cx.stroke(); disc(cx, 2, 0, 1.6); cx.fillStyle = '#222'; cx.fill();
  disc(cx, -22, 4.5, 3); cx.fillStyle = 'rgba(30,30,28,.25)'; cx.fill();
  wt(); if (v.fire > 0) flash(v.x + Math.cos(a) * 16 * sk, v.y + Math.sin(a) * 16 * sk, 5 * (0.6 + v.fire * 3));
  const hp = v.hp / K.hp; if (hp < 0.67) { const sm = hp < 0.34 ? DARK() : SMOKE(), p = (rt * 0.9) % 1, rr = 3 + p * 8; cx.globalAlpha = (1 - p) * 0.5; cx.drawImage(sm, v.x - Math.cos(a) * (12 + p * 18) - rr, v.y - Math.sin(a) * (12 + p * 18) - rr, rr * 2, rr * 2); cx.globalAlpha = 1; }
}
function drawDrone(T, s, z) {
  const v = s.veh, K = KIND.drone, a = v.a, sk = 1.15, sel = T.sel?.includes(s.id);
  wt();
  if (sel && s.oc) { // orbit + sensor footprint
    cx.strokeStyle = 'rgba(255,255,255,.45)'; cx.lineWidth = 1.4 / z; cx.setLineDash([6 / z, 6 / z]); cx.lineDashOffset = -rt * 10 / z; disc(cx, s.oc.x, s.oc.y, K.orb); cx.stroke(); cx.setLineDash([]);
    cx.strokeStyle = 'rgba(140,220,255,.18)'; cx.lineWidth = 1 / z; disc(cx, s.oc.x, s.oc.y, K.eye); cx.stroke();
  }
  const shape = col => { cx.fillStyle = col; cx.fillRect(-9, -1.2, 18, 2.4); oval(cx, 8, 0, 3.2, 1.6); cx.fill(); cx.fillRect(0, -17, 3, 34); cx.beginPath(); cx.moveTo(-8, 0); cx.lineTo(-12, -5); cx.lineTo(-11, -5); cx.lineTo(-7, 0); cx.lineTo(-11, 5); cx.lineTo(-12, 5); cx.closePath(); cx.fill(); };
  rot(v.x + K.alt * 0.45, v.y + K.alt * 0.7, a, sk * 0.85); cx.globalAlpha = 0.18; shape('#000'); cx.globalAlpha = 1;
  rot(v.x, v.y, a, sk); shape(s.side === 'A' ? '#a9afb2' : '#8f938a');
  cx.fillStyle = teamCol(s.side); cx.fillRect(0, -17, 3, 3); cx.fillRect(0, 14, 3, 3);
  cx.fillStyle = 'rgba(255,255,255,.35)'; cx.fillRect(0.4, -16, 0.8, 32);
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
function flash(x, y, r) {
  wt(); cx.globalCompositeOperation = 'lighter'; const g = GLOW(); cx.drawImage(g, x - r, y - r, r * 2, r * 2); cx.globalCompositeOperation = 'source-over';
}
function wreckFire(T) {
  const fire = FIRE(), dk = DARK();
  for (const w of T.wrecks || []) {
    if (!vis(w.x, w.y, 90)) continue; const burn = w.burn ?? 1; if (!burn) continue; const sd = w.x * 0.1 + w.y;
    for (let i = 0; i < 5; i++) { const p = (rt * 0.22 + i / 5 + fr(sd + i) * 0.1) % 1, rr = 6 + p * 22; cx.globalAlpha = (1 - p) * 0.7 * Math.min(1, p * 6); cx.drawImage(dk, w.x - rr + p * 26 + Math.sin(p * 5 + i) * 3, w.y - rr - p * 46, rr * 2, rr * 2); }
    const s = 7 + Math.sin(rt * 23 + w.x) * 1.6 + Math.sin(rt * 37) * 1.2; cx.globalAlpha = 0.95; cx.globalCompositeOperation = 'lighter';
    cx.drawImage(fire, w.x - s, w.y - s * 1.1, s * 2, s * 2); cx.drawImage(fire, w.x + 3 - s * 0.6, w.y - 3 - s * 0.6, s * 1.2, s * 1.2);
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
  const fx = T.fx || []; if (!fx.length) return; const sm = SMOKE(), dk = DARK(), du = DUST(), fire = FIRE(), g = GLOW();
  // pass 1: smoke / dust (normal blending)
  for (const e of fx) {
    const p = 1 - e.life / (e.l0 || 1), s = e.s || 1; if (e.k === 'plane') { plane(e, p); continue; } if (!vis(e.x, e.y, 80)) continue;
    if (e.k === 'smoke' || e.k === 'dust' || e.k === 'hit') { const r = (e.k === 'hit' ? 3 : 10) * s * (0.6 + p * 0.9); cx.globalAlpha = (1 - p) * (e.k === 'smoke' ? 0.65 : 0.55); cx.drawImage(e.k === 'smoke' ? sm : du, e.x - r, e.y - r - p * 6, r * 2, r * 2); }
    else if (e.k === 'boom') { const R = 14 * s, h = hash(e.x, e.y); for (let i = 0; i < 6; i++) { const a = (h + i / 6) * TAU, d = R * (0.3 + p * 0.9), r = R * (0.45 + p * 0.8); cx.globalAlpha = (1 - p) * 0.75 * Math.min(1, p * 5); cx.drawImage(i & 1 ? dk : du, e.x + Math.cos(a) * d - r, e.y + Math.sin(a) * d - r - p * 10, r * 2, r * 2); } }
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
      const R = 14 * s;
      if (p < 0.2) { const r = R * 2.6 * (1 - p * 2); cx.globalAlpha = 1 - p * 5; cx.drawImage(g, e.x - r, e.y - r, r * 2, r * 2); }
      if (p < 0.6) { const r = R * (0.7 + p * 1.1); cx.globalAlpha = 1 - p / 0.6; cx.drawImage(fire, e.x - r, e.y - r, r * 2, r * 2); }
      if (p < 0.5) { const h = hash(e.y, e.x); cx.globalAlpha = 1 - p * 2; cx.fillStyle = '#ffc070'; for (let i = 0; i < 10; i++) { const a = (h + i * 0.1 + fr(h + i) * 0.08) * TAU, d = R * (0.4 + p * (1.8 + fr(i + h) * 1.4)); cx.fillRect(e.x + Math.cos(a) * d - 0.7, e.y + Math.sin(a) * d - 0.7, 1.4, 1.4); } }
    } else if (e.k === 'hit') { cx.globalAlpha = 1 - p; cx.fillStyle = '#ffe0a0'; const h = hash(e.x * 3, e.y); for (let i = 0; i < 3; i++) { const a = (h + i / 3) * TAU, d = 2 + p * 6; cx.fillRect(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 0.9, 0.9); } }
    else if (e.k === 'shell') { cx.globalAlpha = 1 - p; cx.strokeStyle = 'rgba(255,230,180,.8)'; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(e.x, e.y - 30 * (1 - p)); cx.lineTo(e.x, e.y - 30 * (1 - p) - 12); cx.stroke(); }
  }
  cx.globalAlpha = 1; cx.lineCap = 'round';
  cx.strokeStyle = 'rgba(255,150,50,.38)'; cx.lineWidth = Math.max(2.2, 3 / z); cx.stroke(gl);
  cx.strokeStyle = 'rgba(255,244,200,.95)'; cx.lineWidth = Math.max(0.7, 1.1 / z); cx.stroke(core);
  cx.globalCompositeOperation = 'source-over';
  // shock rings (normal)
  for (const e of fx) if (e.k === 'boom') { const p = 1 - e.life / (e.l0 || 1); if (p < 0.3 && vis(e.x, e.y, 80)) { cx.globalAlpha = (0.3 - p) * 2; cx.strokeStyle = '#fff6e0'; cx.lineWidth = 1.5 / z; disc(cx, e.x, e.y, 14 * (e.s || 1) * (0.6 + p * 5)); cx.stroke(); } }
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
    const st = s.state === 'pinned' ? ['PINNED', '#e8a020', '#1a1408'] : s.state === 'broken' || s.state === 'routed' ? ['BROKEN', '#d8322a', '#fff'] : null;
    if (st) pill(x, y - 7, st[0], st[1], st[2]);
    else if (s.vet) { cx.fillStyle = '#ffd36b'; for (let i = 0; i < s.vet; i++) { cx.beginPath(); cx.arc(x - (s.vet - 1) * 3 + i * 6, y - 3, 1.6, 0, TAU); cx.fill(); } }
  }
}

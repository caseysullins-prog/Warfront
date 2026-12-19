// COMMAND BATTLE scenario: procedural battlefield (5 templates x 5 biomes) + both forces, dug-in defender. makeBattle(o) -> T (see model.js).
import { CS, MAP_W, MAP_H, TR, TERR, KIND, SUPPORT, rnd } from './model.js';
import { MODE } from '../../core/state.js';
import { passable, los } from './geo.js';

const BIO = {};
for (const [b, ks] of Object.entries({ desert: 'sah maf egy sau lev irn afp', snow: 'sib rfe sca ala cnw mng', urban: 'use uk ger fra mos chn kor ind', jungle: 'bra con sea ins cam col' })) for (const k of ks.split(' ')) BIO[k] = b;
// template weights per biome
const TPL = {
  temperate: { cross: 3, ridge: 3, river: 2, town: 1, forest: 2 }, desert: { cross: 3, ridge: 3, river: 1, town: 2 },
  snow: { cross: 2, ridge: 3, river: 2, forest: 3, town: 1 }, urban: { town: 6, cross: 2, river: 2 }, jungle: { forest: 4, river: 3, cross: 2 },
};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'], NATO = ['Alpha', 'Bravo', 'Charlie', 'Delta'];

let T, R, gw, gh, c; // generation context (makeBattle is synchronous)
const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
const inb = (i, j) => i >= 0 && j >= 0 && i < gw && j < gh;
const get = (i, j) => inb(i, j) ? c[j * gw + i] : -1;
const HARD = new Set([TR.ROAD, TR.BUILD, TR.WATER, TR.WALL]);
const put = (i, j, t, force) => { if (inb(i, j) && (force || !HARD.has(c[j * gw + i]))) c[j * gw + i] = t; };
const inDz = (i, j) => j < 11 || j >= gh - 11;
function blob(ci, cj, r, t, dens = 1, noDz = 1) {
  for (let j = Math.floor(cj - r); j <= cj + r; j++) for (let i = Math.floor(ci - r); i <= ci + r; i++) {
    const d = Math.hypot(i - ci, j - cj); if (d < r * (0.65 + 0.45 * R()) && R() < dens && !(noDz && inDz(i, j))) put(i, j, t);
  }
}
function line(i0, j0, i1, j1, t, w = 1, gap = 0, force) {
  const n = Math.max(Math.abs(i1 - i0), Math.abs(j1 - j0), 1);
  for (let k = 0; k <= n; k++) {
    if (gap && R() < gap) continue;
    const i = Math.round(i0 + (i1 - i0) * k / n), j = Math.round(j0 + (j1 - j0) * k / n);
    for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) put(i + a, j + b, t, force);
  }
}
// polyline road, width w; crossing water makes a bridge
function road(pts, w = 2) {
  for (let p = 0; p < pts.length - 1; p++) {
    const [i0, j0] = pts[p], [i1, j1] = pts[p + 1], n = Math.max(Math.abs(i1 - i0), Math.abs(j1 - j0), 1);
    for (let k = 0; k <= n; k++) {
      const i = Math.round(i0 + (i1 - i0) * k / n), j = Math.round(j0 + (j1 - j0) * k / n);
      for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) {
        const ii = i + a, jj = j + b; if (!inb(ii, jj)) continue;
        if (c[jj * gw + ii] === TR.WATER) T.bridges.push({ x: ii * CS, y: jj * CS, w: CS, h: CS });
        if (c[jj * gw + ii] !== TR.BUILD) c[jj * gw + ii] = TR.ROAD;
      }
    }
  }
}
const wig = (a, b, n, amp) => { const p = []; for (let k = 0; k <= n; k++) p.push([a[0] + (b[0] - a[0]) * k / n + (k && k < n ? (R() - 0.5) * amp : 0), a[1] + (b[1] - a[1]) * k / n]); return p.map(q => q.map(Math.round)); };
function hill(ci, cj, r, amp) { for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const d2 = ((i - ci) ** 2 + (j - cj) ** 2) / (r * r); if (d2 < 9) T.h[j * gw + i] += amp * Math.exp(-d2); } }
function addBld(i, j, w, h, ruin) {
  for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) c[b * gw + a] = ruin ? TR.RUBBLE : TR.BUILD;
  if (!ruin) T.bld.push({ x: i * CS, y: j * CS, w: w * CS, h: h * CS, hp: 1, roof: 1 });
}
const free = (i, j, w, h, m = 1) => { for (let b = j - m; b < j + h + m; b++) for (let a = i - m; a < i + w + m; a++) { const t = get(a, b); if (t < 0 || t === TR.BUILD || t === TR.WATER || (t === TR.ROAD && a >= i && a < i + w && b >= j && b < j + h) || inDz(a, b)) return false; } return true; };
// cluster of houses with alleys; walls around some gardens; ruin chance
function village(ci, cj, rad, n, ruin = 0.1) {
  let made = 0;
  for (let k = 0; k < n * 8 && made < n; k++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * rad, w = ri(2, 3), h = ri(2, 3), i = Math.round(ci + Math.cos(a) * d - w / 2), j = Math.round(cj + Math.sin(a) * d - h / 2);
    if (!free(i, j, w, h)) continue;
    addBld(i, j, w, h, R() < ruin); made++;
    if (R() < 0.35) { // garden wall on one side, with a gap
      const s = ri(0, 3), L = s < 2 ? w + 2 : h + 2;
      for (let q = 0; q < L; q++) { if (q === 1 || R() < 0.15) continue; const [x, y] = s === 0 ? [i - 1 + q, j - 2] : s === 1 ? [i - 1 + q, j + h + 1] : s === 2 ? [i - 2, j - 1 + q] : [i + w + 1, j - 1 + q]; if (get(x, y) === TR.OPEN || get(x, y) === TR.FIELD) put(x, y, TR.WALL); }
    }
  }
}
// countryside plots: fields with hedges / tree lines / woods depending on biome
function country(j0, j1) {
  const bio = T.bio;
  for (let j = j0; j < j1;) {
    const ph = ri(7, 12);
    for (let i = 0; i < gw;) {
      const pw = ri(7, 13), roll = R(), ie = Math.min(gw, i + pw), je = Math.min(j1, j + ph);
      const fillR = (t, p = 1) => { for (let b = j + 1; b < je; b++) for (let a = i + 1; a < ie; a++) if (R() < p && !inDz(a, b)) put(a, b, t); };
      const edges = (t, gap) => { line(i, j, ie - 1, j, t, 1, gap); line(i, j, i, je - 1, t, 1, gap); const g = ri(i + 1, ie - 3); put(g, j, TR.OPEN); put(g + 1, j, TR.OPEN); const g2 = ri(j + 1, je - 3); put(i, g2, TR.OPEN); put(i, g2 + 1, TR.OPEN); };
      if (bio === 'jungle') {
        if (roll < 0.55) fillR(TR.TREES, 0.85); else if (roll < 0.8) { fillR(TR.FIELD); edges(TR.HEDGE, 0.2); } else fillR(TR.TREES, 0.15);
      } else if (bio === 'desert') {
        if (roll < 0.18) { edges(TR.WALL, 0.25); if (R() < 0.5 && free(i + 2, j + 2, 2, 2, 0)) addBld(i + 2, j + 2, ri(2, 3), 2); }
        else if (roll < 0.3) fillR(TR.TREES, 0.3); else if (roll < 0.4) fillR(TR.FIELD, 0.9);
      } else {
        const snow = bio === 'snow';
        if (roll < (snow ? 0.15 : 0.42)) { fillR(TR.FIELD); edges(snow ? TR.TREES : TR.HEDGE, 0.22); }
        else if (roll < 0.6) edges(R() < 0.5 ? TR.TREES : TR.HEDGE, 0.35);
        else if (roll < (snow ? 0.85 : 0.75)) blob((i + ie) / 2, (j + je) / 2, Math.min(pw, ph) / 2, TR.TREES, 0.9);
      }
      i = ie;
    }
    j += ph;
  }
}
const OBJN = { farm: 'Farm', vil: 'Village', hill: 'Hill', bridge: 'Bridge', plaza: 'Plaza', park: 'Park', factory: 'Factory', church: 'Church', clearing: 'Clearing', saddle: 'Saddle', ridge: 'Ridge', hamlet: 'Hamlet', ruins: 'Ruins', woods: 'Woods' };

const TEMPLATES = {
  cross() {
    country(0, gh);
    const cx = ri(20, 27), cy = ri(37, 43);
    road(wig([ri(16, 30), 0], [cx, cy], 4, 6)); road(wig([cx, cy], [ri(18, 30), gh - 1], 4, 6));
    road(wig([0, ri(32, 46)], [cx, cy], 3, 4)); if (R() < 0.7) road(wig([cx, cy], [gw - 1, ri(32, 48)], 3, 4));
    village(cx, cy, T.bio === 'urban' ? 11 : 9, T.bio === 'urban' ? 24 : 15, T.bio === 'urban' ? 0.25 : 0.1);
    const fx = ri(5, 11), fy = ri(30, 38); blob(fx - 3, fy - 4, 5, TR.TREES, 0.9); village(fx, fy, 3, 3);
    const hx = ri(36, 42), hy = ri(44, 50); hill(hx, hy, 6, 0.75); blob(hx + 2, hy - 5, 3, TR.TREES, 0.8);
    hill(ri(5, 40), ri(14, 22), 7, 0.35);
    return [[fx, fy + 3, 'farm'], [cx, cy, R() < 0.5 ? 'church' : 'vil'], [hx, hy, 'hill']];
  },
  ridge() {
    country(0, gh);
    const y0 = ri(40, 46), y1 = ri(32, 38), sx = ri(16, 30), ry = i => y0 + (y1 - y0) * i / gw;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const d = j - ry(i); T.h[j * gw + i] += 0.9 * Math.exp(-(d * d) / 22) * (1 - 0.55 * Math.exp(-((i - sx) ** 2) / 18)); }
    for (let i = 0; i < gw; i++) if (R() < 0.6 && Math.abs(i - sx) > 2) { put(i, Math.round(ry(i)) - 2, TR.TREES); if (R() < 0.4) put(i, Math.round(ry(i)) - 3, TR.TREES); }
    for (let k = 0; k < 3; k++) blob(ri(4, 44), ry(24) - ri(6, 10), ri(3, 5), TR.TREES, 0.9); // reverse-slope woods
    road(wig([sx + ri(-6, 6), 0], [sx, Math.round(ry(sx))], 3, 5)); road(wig([sx, Math.round(ry(sx))], [sx + ri(-6, 6), gh - 1], 3, 5));
    const hx = ri(34, 41), hy = Math.round(ry(hx)) + 1; village(hx, hy, 4, 6, 0.2);
    const lx = ri(5, 10), ly = Math.round(ry(lx));
    for (let k = 0; k < 4; k++) { const cx = lx + ri(-3, 3), cy = ly + ri(-2, 2); put(cx, cy, TR.CRATER); }
    return [[lx, ly, 'ridge'], [sx, Math.round(ry(sx)), 'saddle'], [hx, hy, 'hamlet']];
  },
  river() {
    country(0, gh);
    const y0 = ri(37, 43), ph = R() * 6, ry = i => Math.round(y0 + 3 * Math.sin(i * 0.17 + ph));
    for (let i = 0; i < gw; i++) { const y = ry(i); for (let d = -1; d <= 1; d++) put(i, y + d, TR.WATER, 1); for (const d of [-3, -2, 2, 3]) if (R() < 0.35) put(i, y + d, TR.TREES); }
    const x1 = ri(8, 15), x2 = ri(30, 38);
    road(wig([x1 + ri(-4, 4), 0], [x1, ry(x1)], 3, 4)); road(wig([x1, ry(x1)], [x1 + ri(-5, 5), gh - 1], 3, 4));
    road(wig([x2 + ri(-4, 4), 0], [x2, ry(x2)], 3, 4)); road(wig([x2, ry(x2)], [x2 + ri(-4, 4), gh - 1], 3, 4));
    if (R() < 0.5) { const x3 = ri(21, 25); road([[x3, ry(x3) - 3], [x3, ry(x3) + 3]], 1); }
    const vy = ry(x2) - 7; village(x2, vy, 5, 9);
    const cx = ri(38, 43), cy = ry(cx) + 8; village(cx, cy, 3, 3, 0.7); blob(cx - 4, cy + 3, 3, TR.RUBBLE, 0.5);
    return [[x1, ry(x1), 'bridge'], [x2, vy, 'vil'], [cx, cy, 'ruins']];
  },
  town() {
    country(0, 18); country(62, gh);
    const xs = [0], ys = [18]; while (xs[xs.length - 1] < gw - 6) xs.push(xs[xs.length - 1] + ri(9, 12)); while (ys[ys.length - 1] < 58) ys.push(ys[ys.length - 1] + ri(8, 11));
    for (const x of xs.slice(1)) if (x < gw - 2) road([[x, 12], [x, 66]]);
    for (const y of ys) road([[0, y], [gw - 1, y]]);
    road(wig([xs[2] || 24, 0], [xs[2] || 24, 12], 2, 3)); road(wig([xs[2] || 24, 66], [xs[2] || 24, gh - 1], 2, 3));
    const blocks = []; for (let b = 0; b < ys.length - 1; b++) for (let a = 0; a < xs.length; a++) { const i0 = xs[a] + 2, i1 = (xs[a + 1] ?? gw) - 1, j0 = ys[b] + 2, j1 = ys[b + 1] - 1; if (i1 - i0 >= 4 && j1 - j0 >= 4) blocks.push([i0, j0, i1, j1]); }
    const mid = blocks.filter(q => q[1] >= 26 && q[3] <= 56).sort((p, q) => (p[0] + p[2]) - (q[0] + q[2]));
    const sp = { plaza: mid[Math.floor(mid.length / 2)], park: mid[0], factory: mid[mid.length - 1] };
    const ruin = T.bio === 'urban' ? 0.22 : 0.12;
    for (const q of blocks) {
      const [i0, j0, i1, j1] = q;
      if (q === sp.plaza) { blob((i0 + i1) / 2, (j0 + j1) / 2, 1.5, TR.TREES, 0.6, 0); const ci = Math.round((i0 + i1) / 2) - 1; if (free(ci, j0, 3, 2, 0)) addBld(ci, j0, 3, 2); continue; }
      if (q === sp.park) { for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (R() < 0.45) put(i, j, TR.TREES); line(i0, j0, i1 - 1, j0, TR.HEDGE, 1, 0.3); continue; }
      if (q === sp.factory) { const w = Math.min(5, i1 - i0 - 2), h = Math.min(4, j1 - j0 - 2); addBld(i0 + 1, j0 + 1, w, h); line(i0, j1 - 1, i1 - 1, j1 - 1, TR.WALL, 1, 0.2); blob(i1 - 2, j1 - 3, 1.5, TR.RUBBLE, 0.6, 0); continue; }
      // perimeter houses with alleys, courtyard inside
      for (let i = i0; i < i1 - 1;) { const w = Math.min(ri(2, 4), i1 - i); if (w >= 2) { addBld(i, j0, w, 2, R() < ruin); if (j1 - j0 >= 6) addBld(i, j1 - 2, w, 2, R() < ruin); } i += w + (R() < 0.45 ? 1 : 0); }
      for (let j = j0 + 3; j < j1 - 4;) { const h = ri(2, 3); for (const i of [i0, i1 - 2]) if (R() < 0.7 && free(i, j, 2, h, 0)) addBld(i, j, 2, h, R() < ruin); j += h + 1; }
      const yi = ri(i0 + 3, i1 - 4), yj = ri(j0 + 3, j1 - 4); if (R() < 0.5) put(yi, yj, TR.TREES); else if (R() < 0.5) line(yi - 1, yj, yi + 1, yj, TR.WALL);
    }
    for (let k = 0; k < (T.bio === 'urban' ? 30 : 15); k++) put(ri(0, gw - 1), ri(14, 64), R() < 0.6 ? TR.RUBBLE : TR.CRATER);
    const cen = q => [Math.round((q[0] + q[2]) / 2), Math.round((q[1] + q[3]) / 2)];
    return [[...cen(sp.park), 'park'], [...cen(sp.plaza), 'plaza'], [...cen(sp.factory), 'factory']];
  },
  forest() {
    country(0, 14); country(66, gh);
    for (let j = 12; j < 68; j++) for (let i = 0; i < gw; i++) if (R() < (T.bio === 'jungle' ? 0.92 : 0.82)) put(i, j, TR.TREES);
    const cl = [[ri(6, 12), ri(30, 38)], [ri(20, 28), ri(38, 46)], [ri(35, 42), ri(29, 37)]];
    for (const [i, j] of cl) { blob(i, j, ri(5, 7), TR.OPEN, 1); blob(i + ri(-2, 2), j + ri(-2, 2), 3, TR.FIELD, 0.6); }
    for (let k = 0; k < 4; k++) blob(ri(4, 44), ri(16, 64), ri(2, 4), TR.OPEN, 1); // glades
    road(wig([ri(18, 30), 0], [cl[1][0], cl[1][1]], 5, 6)); road(wig([cl[1][0], cl[1][1]], [ri(18, 30), gh - 1], 5, 6));
    road([[cl[0][0], cl[0][1]], [cl[1][0], cl[1][1]], [cl[2][0], cl[2][1]]], 1);
    road(wig([cl[0][0], cl[0][1]], [ri(4, 14), gh - 12], 3, 4), 1); road(wig([cl[2][0], cl[2][1]], [ri(34, 44), gh - 12], 3, 4), 1);
    road(wig([cl[0][0], cl[0][1]], [ri(4, 14), 12], 2, 3), 1); road(wig([cl[2][0], cl[2][1]], [ri(34, 44), 12], 2, 3), 1);
    village(cl[1][0], cl[1][1], 4, 4); hill(cl[2][0], cl[2][1], 5, 0.5);
    return [[...cl[0], 'clearing'], [...cl[1], 'hamlet'], [...cl[2], 'hill']];
  },
};

function pick(w) { let s = 0; for (const k in w) s += w[k]; let r = R() * s; for (const k in w) if ((r -= w[k]) < 0) return k; return Object.keys(w)[0]; }
const okObj = t => t === TR.OPEN || t === TR.ROAD || t === TR.FIELD || t === TR.RUBBLE || t === TR.CRATER;
function nearest(i, j, ok, rmax = 8) {
  for (let r = 0; r <= rmax; r++) for (let b = j - r; b <= j + r; b++) for (let a = i - r; a <= i + r; a++) if ((Math.abs(a - i) === r || Math.abs(b - j) === r) && inb(a, b) && ok(c[b * gw + a], a, b)) return [a, b];
  return [i, j];
}
// best covered cell near (x,y) px for a defender facing dir fy
// how much of the ground in front (toward the enemy, fy = +1 down / -1 up) can be seen and shot from here, 0..1
const view = (x, y, fy) => (los(T, x, y, x - 140, y + fy * 260) + los(T, x, y, x, y + fy * 280) + los(T, x, y, x + 140, y + fy * 260)) / 3;
function coverSpot(x, y, rad, veh, fy) {
  const ci = Math.floor(x / CS), cj = Math.floor(y / CS), rc = Math.ceil(rad / CS); let best = null, bs = -9;
  for (let b = cj - rc; b <= cj + rc; b++) for (let a = ci - rc; a <= ci + rc; a++) {
    const t = get(a, b); if (t < 0 || !(veh ? TERR[t].veh : TERR[t].inf)) continue;
    const s = (veh ? 0.3 * (get(a, b - 1) === TR.TREES || get(a, b + 1) === TR.TREES) : TERR[t].cover) + 0.3 * T.h[b * gw + a] - 0.4 * Math.hypot(a - ci, b - cj) / rc + R() * 0.1 + (fy ? 0.6 * view((a + 0.5) * CS, (b + 0.5) * CS, fy) : 0); // defenders want a field of fire, not just a hole
    if (s > bs && !T.sq.some(q => Math.hypot(q.x - (a + 0.5) * CS, q.y - (b + 0.5) * CS) < 36)) { bs = s; best = [(a + 0.5) * CS, (b + 0.5) * CS]; }
  }
  return best || [x, y];
}

// ---------- forces ----------
function plan(comp, foeTanks, cap0 = 8) { // ground squads: <= cap0 (8), and <= 10 together with the air assets
  const cap = Math.min(cap0, 10 - Math.min(2, Math.round(comp.heli || 0)) - ((comp.drone || 0) > 0 ? 1 : 0));
  const inf = comp.inf || 0, L = [];
  const nr = clamp(Math.round(inf / 4), 2, 5); for (let k = 0; k < nr; k++) L.push('rifle');
  if (inf >= 8) L.push('mg');
  if (inf >= 6 || foeTanks) L.push('at');
  const nt = clamp(Math.round((comp.tank || 0) / 2), 0, 3); for (let k = 0; k < nt; k++) L.push('tank');
  if (comp.arty) L.push('mortar');
  if (inf >= 16 && !comp.nv) L.push('ifv');
  if (inf >= 22) L.push('sniper');
  while (L.length > cap && L.filter(x => x === 'rifle').length > 3) L.splice(L.lastIndexOf('rifle'), 1); // big forces trade rifle squads for specialists first
  for (const k of ['sniper', 'ifv', 'mortar', 'rifle', 'tank']) while (L.length > cap && L.includes(k) && (k !== 'rifle' || L.filter(x => x === 'rifle').length > 2)) L.splice(L.lastIndexOf(k), 1);
  while (L.length < Math.max(4, cap)) L.splice(nr, 0, 'rifle'); // fill up to the force size the strength buys
  return L;
}
const IFV = { euro: 'Puma', gulf: 'Tulpar', east: 'ZBD-04A', south: 'Guarani', afr: 'Ratel' };
function names(kinds, pact, f) { // f: World Conquest faction with its own kit (names from f.u)
  const n = {}, tk = f ? f.u[1] : pact ? 'T-90M' : 'Abrams', ifv = f ? IFV[f.a] : pact ? 'BMP-3' : 'Bradley', at = f ? f.u[5] : pact ? 'Kornet' : 'Javelin';
  return kinds.map(k => { const i = n[k] = (n[k] || 0) + 1; return k === 'rifle' ? `${ORD[i - 1]} ${pact ? 'Section' : 'Squad'}` : k === 'mg' ? `MG Team ${NATO[i - 1]}` : k === 'at' ? `${at} Team` + (i > 1 ? ' ' + NATO[i - 1] : '') : k === 'mortar' ? 'Mortar Section' : k === 'sniper' ? 'Sniper Team' : k === 'tank' ? `${tk} ${i}-1` : `${ifv} ${i}`; });
}
// air assets: attack helicopters + one drone, parked at the rear of the deployment zone
const AIRN = (p, f) => f ? { heli: f.u[3], drone: f.u[4] } : p ? { heli: 'Ka-52', drone: 'Okhotnik' } : { heli: 'Apache', drone: 'Reaper' };
function air(side, comp, pact, f) {
  const nh = Math.min(2, Math.round(comp.heli || 0)), nd = (comp.drone || 0) > 0 ? 1 : 0, z = T.dz[side], a = side === 'A' ? -Math.PI / 2 : Math.PI / 2, y = side === 'A' ? z.y + z.h - 30 : z.y + 30, N = AIRN(pact, f);
  for (let k = 0; k < nh; k++) squad(side, 'heli', `${N.heli} ${k + 1}`, z.x + z.w * (k ? 0.72 : 0.28), y, a, 0);
  if (nd) squad(side, 'drone', N.drone, z.x + z.w / 2, y - (side === 'A' ? 30 : -30), a, 0);
}
let nid = 1;
function squad(side, kind, name, x, y, a, vet) {
  const K = KIND[kind], s = { id: nid++, side, kind, name, x, y, a, men: [], veh: null, ord: { t: 'idle' }, sup: 0, state: 'ok', ammo: 1, vet, seen: side === 'A' ? 1 : 0, seenE: side === 'E' ? 1 : 0, lx: x, ly: y, tgt: null, str: 1, hp: 1, st: 'ok', hx: x, hy: y };
  if (K.veh) s.veh = { x, y, a, ta: a, hp: K.hp, cd: 0, fire: 0 };
  else for (let m = 0; m < K.men; m++) {
    const col = m - (K.men - 1) / 2, ox = col * 13, oy = Math.abs(col) * 7 + (R() - 0.5) * 6;
    let mx = x + Math.cos(a + Math.PI / 2) * ox - Math.cos(a) * oy, my = y + Math.sin(a + Math.PI / 2) * ox - Math.sin(a) * oy;
    const t = c[clamp(Math.floor(my / CS), 0, gh - 1) * gw + clamp(Math.floor(mx / CS), 0, gw - 1)];
    if (!TERR[t].inf) { mx = x; my = y; }
    s.men.push({ x: mx, y: my, a, hp: 1, st: 'ok', cd: R() * 2, fire: 0 });
  }
  T.sq.push(s); return s;
}
function deploy(side, kinds, nm, vet) {
  const z = T.dz[side], a = side === 'A' ? -Math.PI / 2 : Math.PI / 2, inf = [], veh = [];
  kinds.forEach((k, n) => (KIND[k].veh ? veh : inf).push(n));
  const row = (list, fy) => list.forEach((n, q) => { const v = !!KIND[kinds[n]].veh, [x, y] = coverSpot(z.x + (q + 0.5) / list.length * z.w + (R() - 0.5) * 30, z.y + z.h * fy, 40, v); squad(side, kinds[n], nm[n], x, y, a, vet); });
  row(inf, side === 'A' ? 0.35 : 0.65); row(veh, side === 'A' ? 0.8 : 0.2);
}
// defender digs in around objectives: guards, MG on centre, reserve behind, armour hull-down, sandbags/wire/traps
function dig(side, kinds, nm, vet) {
  const fy = side === 'E' ? 1 : -1, a = fy > 0 ? Math.PI / 2 : -Math.PI / 2, ob = T.obj, mid = ob[1];
  let g = 0, rifles = kinds.filter(k => k === 'rifle').length;
  kinds.forEach((k, n) => {
    let x, y; const o = ob[g % 3];
    if (k === 'rifle' && rifles >= 3 && n === kinds.lastIndexOf('rifle')) { x = mid.x + (R() - 0.5) * 120; y = mid.y - fy * 170; }
    else if (k === 'rifle' || k === 'at') { x = o.x + (R() - 0.5) * 70; y = o.y + fy * (15 + R() * 35); g++; }
    else if (k === 'mg') { const q = ob[g % 3]; x = q.x + (R() - 0.5) * 60; y = q.y + fy * 25; }
    else if (k === 'sniper') { const q = ob[R() < 0.5 ? 0 : 2]; x = (q.x + mid.x) / 2; y = q.y - fy * 40; }
    else if (k === 'mortar') { x = mid.x + (R() - 0.5) * 200; y = mid.y - fy * 280; }
    else { const q = ob[ri(0, 2)]; x = q.x + (R() - 0.5) * 100; y = q.y - fy * 90; }
    y = clamp(y, 260, T.H - 260);
    const v = !!KIND[k].veh, [sx, sy] = coverSpot(x, y, v ? 80 : 60, v, k === 'mortar' ? 0 : fy), s = squad(side, k, nm[n], sx, sy, a, vet);
    s.dug = 1; if (side === 'A') { s.ax = sx; s.ay = sy; } // the player's defence: Auto-place spot; the player digs trenches instead of sandbags
    if (side === 'E' && !v && k !== 'mortar' && k !== 'sniper') { // sandbag arc + wire
      const ci = Math.floor(sx / CS), cj = Math.floor(sy / CS) + fy * 2;
      for (let d = -2; d <= 2; d++) { const t = get(ci + d, cj - (Math.abs(d) === 2 ? fy : 0)); if (t === TR.OPEN || t === TR.FIELD || t === TR.CRATER) { const jj = cj - (Math.abs(d) === 2 ? fy : 0); put(ci + d, jj, TR.WALL); prop('sandbag', (ci + d + 0.5) * CS, (jj + 0.5) * CS, Math.abs(d) === 2 ? Math.PI / 2 : 0, 1); } }
      if (R() < 0.75) for (let d = -3; d <= 3; d++) prop('wire', (ci + d + 0.5) * CS, (cj + fy * 4 + 0.5) * CS + (R() - 0.5) * 8, (R() - 0.5) * 0.4, 1);
    }
  });
  for (const o of ob) for (let k = 0; k < 3; k++) { const [i, j] = nearest(Math.floor(o.x / CS) + ri(-5, 5), Math.floor(o.y / CS) + fy * ri(5, 8), t => t === TR.OPEN || t === TR.FIELD, 4); prop('tankTrap', (i + 0.5) * CS, (j + 0.5) * CS, R() * 3, 1); }
}
const prop = (k, x, y, a, s) => T.props.push({ k, x, y, a, s });
// when the player attacks, the defender holds a reserve back: it drives in from the north once a flag falls (or at 2:30)
// and counterattacks, so pushing everything onto one flag leaves the ones behind you open. Bigger when the player outnumbers it.
function wave(ek, ratio, pact, f, vet) {
  const n = ratio >= 2.2 ? 3 : ratio >= 1.4 ? 2 : 1, wk = ['rifle'];
  if (n > 1) wk.push(ek.includes('tank') ? 'tank' : 'mg'); if (n > 2) wk.push('rifle');
  const nm = names([...ek, ...wk], pact, f).slice(ek.length), y = 24;
  T.wave = { sq: wk.map((k, q) => squad('E', k, nm[q], T.W * (0.3 + 0.4 * (q + 0.5) / wk.length), y, Math.PI / 2, vet)) };
  T.sq.length -= wk.length; for (const s of T.wave.sq) s.wave = 1;
}

// ---------- defence placement: trenches, Auto-place, staging (T passed in: also used by the battle screen) ----------
const DIGT = new Set([TR.OPEN, TR.FIELD, TR.CRATER, TR.ROAD]);
export const canDig = s => s.side === 'A' && !s.veh && !KIND[s.kind].fly;
export const trenchAt = (T, s) => T.trn && T.trn.list.find(t => Math.hypot(t.x - s.x, t.y - s.y) < 30);
export function moveSq(s, x, y) {
  const dx = x - s.x, dy = y - s.y; s.x = x; s.y = y;
  for (const m of s.men) { m.x += dx; m.y += dy; }
  if (s.veh) { s.veh.x += dx; s.veh.y += dy; }
  if (s.ord) { s.ord.x = x; s.ord.y = y; s.ord.path = []; }
  s.lx = x; s.ly = y;
}
// a 7-cell trench line through the squad, ends bent back; the squad's own cell must be diggable ground
export function digTrench(T, s) {
  const tr = T.trn; if (!tr || tr.list.length >= tr.max || !canDig(s) || trenchAt(T, s)) return null;
  const ci = Math.floor(s.x / CS), cj = Math.floor(s.y / CS), cells = [];
  for (let d = -3; d <= 3; d++) {
    const i = ci + d, j = cj + (Math.abs(d) === 3 ? 1 : 0); if (i < 0 || j < 0 || i >= T.gw || j >= T.gh) continue;
    const k = j * T.gw + i; if (DIGT.has(T.c[k])) cells.push([k, T.c[k]]);
  }
  if (cells.length < 4 || !cells.some(([k]) => k === cj * T.gw + ci)) return null;
  for (const [k] of cells) T.c[k] = TR.TRENCH;
  const t = { x: s.x, y: s.y, cells }; tr.list.push(t);
  const y = (cj + 0.5) * CS; for (const m of s.men) if (m.st === 'ok') m.y = y + (m.y - s.y) * 0.15; // men drop into the trench line
  s.dug = 1; return t;
}
export function fillTrench(T, t) { for (const [k, o] of t.cells) T.c[k] = o; T.trn.list = T.trn.list.filter(q => q !== t); }
const fillAll = T => { for (const t of [...T.trn.list].reverse()) fillTrench(T, t); };
// trenches for the squads nearest a flag, up to the limit; a squad in cover steps out to the nearest diggable ground (up to 3 cells)
const NEAR = []; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i || j) NEAR.push([i, j]); NEAR.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
function autoTrench(T) {
  const fd = s => Math.min(...T.obj.map(o => Math.hypot(o.x - s.x, o.y - s.y)));
  for (const s of T.sq.filter(s => s.ax != null && canDig(s)).sort((a, b) => fd(a) - fd(b))) {
    if (T.trn.list.length >= T.trn.max) break;
    if (digTrench(T, s)) continue;
    const x0 = s.x, y0 = s.y;
    const p = NEAR.find(([i, j]) => { const x = x0 + i * CS, y = y0 + j * CS; if (!passable(T, x, y, 0) || T.sq.some(q => q !== s && !KIND[q.kind].fly && Math.hypot(q.x - x, q.y - y) < 36)) return false; moveSq(s, x, y); if (digTrench(T, s)) return true; moveSq(s, x0, y0); return false; });
    if (!p) moveSq(s, x0, y0);
  }
}
// Auto-place: the dug-in layout the battle generator picked, with trenches
export function autoPlace(T) { fillAll(T); for (const s of T.sq) if (s.ax != null) moveSq(s, s.ax, s.ay); autoTrench(T); }
// start of the placement phase: no trenches yet, every ground squad lined up in the reserve band
export function stage(T) {
  fillAll(T);
  const z = T.dz.A, gr = T.sq.filter(s => s.side === 'A' && !KIND[s.kind].fly);
  const row = (l, fy) => l.forEach((s, q) => {
    let x = z.x + (q + 0.5) / l.length * z.w, y = z.y + z.h * fy;
    for (let r = 0; r < 6 && !passable(T, x, y, !!s.veh); r++) { x += (r & 1 ? -1 : 1) * CS * (r + 1); }
    moveSq(s, x, y);
  });
  row(gr.filter(s => !s.veh), 0.3); row(gr.filter(s => s.veh), 0.72);
}

export function makeBattle(o) {
  const bio = BIO[o.reg] || 'temperate', seed = (hash(o.reg) ^ (o.seed ?? Date.now())) >>> 0;
  R = rnd(seed); R(); gw = MAP_W / CS; gh = MAP_H / CS; nid = 1;
  T = {
    o, mode: o.mode === 'def' ? 'def' : 'atk', bio, tpl: '', W: MAP_W, H: MAP_H, gw, gh, c: (c = new Uint8Array(gw * gh)), h: new Float32Array(gw * gh), sm: new Float32Array(gw * gh),
    bld: [], props: [], obj: [], dz: { A: { x: 80, y: MAP_H - 200, w: MAP_W - 160, h: 160 }, E: { x: 80, y: 40, w: MAP_W - 160, h: 160 } }, sq: [], ent: [], shells: [], fx: [], wrecks: [], craters: [], bridges: [],
    sup: null, msgs: [], time: 0, limit: 480, paused: 0, speed: 1, won: null, end: 0, kills: { A: 0, E: 0 }, lost: { A: 0, E: 0 }, start: { A: 0, E: 0 }, cam: null, sel: [], autoA: 0, seed, ai: {},
  };
  T.tpl = o.tpl || pick(TPL[bio]);
  for (let k = 0; k < 3; k++) hill(ri(0, gw), ri(12, gh - 12), ri(4, 9), 0.15 + R() * 0.25);
  const spots = TEMPLATES[T.tpl]();
  // craters from earlier shelling
  for (let k = 0, n = bio === 'urban' ? 22 : 14; k < n; k++) { const i = ri(1, gw - 2), j = ri(12, gh - 13); if (okObj(get(i, j)) && get(i, j) !== TR.ROAD) { put(i, j, TR.CRATER); T.craters.push({ x: (i + 0.5) * CS, y: (j + 0.5) * CS, r: 10 + R() * 10 }); } }
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const k = j * gw + i; T.h[k] = clamp(T.h[k], 0, 1); if (inDz(i, j) && (c[k] === TR.WATER || c[k] === TR.BUILD || c[k] === TR.WALL)) c[k] = TR.OPEN; }
  T.bld = T.bld.filter(b => { const i = b.x / CS, j = b.y / CS; return c[j * gw + i] === TR.BUILD; });
  // objectives, sorted left to right
  spots.sort((p, q) => p[0] - q[0]);
  T.obj = spots.map(([i, j, n], k) => { const [a, b] = nearest(clamp(i, 2, gw - 3), clamp(j, 27, 53), okObj); return { id: 'ABC'[k], name: OBJN[n] || n, x: (a + 0.5) * CS, y: (b + 0.5) * CS, r: 70, own: null, cap: 0 }; });
  // forces
  const pact = MODE.kit === 'pact', A = o.A || 10, D = o.D || 10;
  // enemy support scales with how much it outnumbers us, not just its size (so even fights get comparable artillery)
  const big = D >= A * 1.4, pc = o.comp || { inf: A, tank: A >= 12 ? A / 12 : 0 };
  const ec = o.ecomp || { inf: Math.max(6, D * 0.65), tank: D >= 10 ? D / 20 : 0, arty: D >= 15 && (big || R() < 0.35) ? (D >= A * 2 && D >= 40 ? 2 : 1) : 0, heli: D >= 30 && (big || R() < 0.4) ? Math.min(2, D / 40) : 0, drone: D >= 45 && (big || R() < 0.35) ? 1 : 0 };
  if (o.eu) { ec.nv = !o.eu.tank; } if (o.eu) for (const k of ['tank', 'arty', 'heli', 'drone']) { if (!o.eu[k]) { ec.inf += (ec[k] || 0) * 2; ec[k] = 0; } else if (ec[k]) ec[k] *= o.eu.mix[k] || 1; } // enemy rank and plan
  // force size: up to 8 ground squads for big battles (fewer for skirmishes); the weaker side fields fewer, so a 2.5:1 edge plays like one
  const n8 = clamp(Math.round(4 + Math.max(A, D) / 10), 4, 8), sq = r => clamp(Math.round(n8 * Math.min(1, r) ** 0.8), 4, n8);
  const pa = o.mode === 'def' ? 0.8 : 1, pe = 1, // enemy defenders match the attacker's numbers 1:1 (fewer made rushing flag to flag unlosable); defending, the player's dug-in side fields a few fewer
    pk = plan(pc, ec.tank >= 1, sq(A * pa / (D * pe))), ek = plan(ec, (pc.tank || 0) >= 1, sq(D * pe / (A * pa))), fa = MODE.me && MODE.me.a && MODE.me, fe = o.foe && o.foe.a && o.foe, pn = names(pk, pact, fa), en = names(ek, !pact, fe);
  const ev = D > A * 1.4 ? 1 : 0, defSide = T.mode === 'atk' ? 'E' : 'A';
  for (const ob of T.obj) { ob.own = defSide; ob.cap = defSide === 'A' ? 1 : -1; }
  if (defSide === 'E') { dig('E', ek, en, ev); deploy('A', pk, pn, 0); wave(ek, A / D, !pact, fe, ev); } else {
    dig('A', pk, pn, 0); deploy('E', ek, en, ev);
    // defending: squads go in placement rings around the flags, or in the reserve band behind them; infantry can dig a few trenches
    const ys = Math.min(T.H - 200, Math.max(...T.obj.map(o => o.y)) + 230); T.dz.A = { x: 40, y: ys, w: T.W - 80, h: T.H - 40 - ys };
    T.pz = T.obj.map(o => ({ x: o.x, y: Math.max(o.y, 400), r: 200 }));
    T.trn = { max: Math.min(4, Math.max(1, Math.ceil(T.sq.filter(s => s.side === 'A' && canDig(s)).length * 0.6))), list: [] }; autoTrench(T);
  }
  air('A', pc, pact, fa); air('E', ec, !pact, fe);
  for (const s of T.sq) T.start[s.side] += KIND[s.kind].cost;
  // tube artillery from strength (enemy one less, min 1); rocket artillery (HIMARS/Tornado-S) from comp.arty; jets only for big forces
  const sup = (st, cp, a0, n) => ({ arty: 0, smoke: 0, air: 0, rkt: 0, n: { arty: a0, smoke: 2, air: st >= 30 ? 1 : 0, rkt: Math.min(3, Math.round(cp.arty || 0)), ...n } });
  T.sup = { A: sup(A, pc, 1 + (A >= 20 ? 1 : 0)), E: sup(D, ec, Math.max(1, (D >= 20 ? 1 : 0) + (D > A * 1.5 ? 1 : 0)), D > A * 1.5 ? { smoke: 3 } : {}) };
  if (o.eu) { const n = T.sup.E.n; if (!o.eu.arty) n.rkt = 0; if (!o.eu.air) n.air = 0; }
  T.limit = clamp(420 + (T.sq.length - 8) * 15, 420, 540);
  const z = T.dz.A; T.cam = { x: z.x + z.w / 2, y: z.y + z.h / 2, z: 1 };
  decorate();
  return T;
}

// decoration: trees over TREES cells, rocks, cars on roads, crates near buildings, old wrecks
function decorate() {
  const bio = T.bio, many = bio === 'urban' ? 2 : 1;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const t = c[j * gw + i], x = i * CS, y = j * CS;
    if (t === TR.TREES) { const deep = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => get(i + a, j + b) === TR.TREES), n = deep ? (R() < 0.3 ? 1 : 0) : R() < 0.3 ? 2 : 1; for (let k = 0; k < n; k++) prop('tree', x + 4 + R() * 12, y + 4 + R() * 12, R() * 6.28, 0.8 + R() * 0.6); }
    else if (t === TR.OPEN && R() < (bio === 'desert' ? 0.03 : 0.012)) prop('rock', x + R() * CS, y + R() * CS, R() * 6.28, 0.6 + R() * 0.8);
    else if (t === TR.ROAD && R() < 0.012 * many && !T.bridges.some(b => b.x === x && b.y === y)) prop('car', x + 10, y + 10, R() < 0.5 ? 0 : Math.PI / 2 + (R() - 0.5) * 0.6, 1);
    else if (t === TR.RUBBLE && R() < 0.25) prop('crate', x + R() * CS, y + R() * CS, R() * 6.28, 0.6 + R() * 0.5);
    else if ((t === TR.OPEN || t === TR.ROAD) && R() < 0.06 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => get(i + a, j + b) === TR.BUILD)) prop(R() < 0.6 ? 'crate' : 'car', x + 10, y + 10, R() * 6.28, 0.8);
  }
  for (let k = 0; k < (bio === 'urban' ? 4 : 2); k++) { const [i, j] = nearest(ri(3, gw - 4), ri(20, gh - 21), t => t === TR.OPEN || t === TR.ROAD, 6); T.wrecks.push({ x: (i + 0.5) * CS, y: (j + 0.5) * CS, a: R() * 6.28, k: R() < 0.5 ? 'tank' : 'car' }); }
  for (let k = 0; k < 4; k++) { const [i, j] = nearest(ri(3, gw - 4), ri(16, gh - 17), t => t === TR.OPEN, 6); prop('tankTrap', (i + 0.5) * CS, (j + 0.5) * CS, R() * 3, 1); }
}

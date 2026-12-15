// Grid queries for command battles: passability, cover, line of sight, A* pathing. Pure logic.
import { CS, TR, TERR } from './model.js';

export function passable(T, x, y, veh) {
  const i = Math.floor(x / CS), j = Math.floor(y / CS);
  if (i < 0 || j < 0 || i >= T.gw || j >= T.gh) return false;
  const t = TERR[T.c[j * T.gw + i]];
  return (veh ? t.veh : t.inf) > 0;
}

// cover that a hard cell offers to someone standing right next to it
const EDGE = new Float32Array(16);
EDGE[TR.BUILD] = 0.45; EDGE[TR.WALL] = 0.55; EDGE[TR.RUBBLE] = 0.35; EDGE[TR.HEDGE] = 0.25; EDGE[TR.TREES] = 0.2;

export function coverAt(T, x, y) {
  const gx = x / CS, gy = y / CS, i = Math.floor(gx), j = Math.floor(gy), gw = T.gw, gh = T.gh;
  if (i < 0 || j < 0 || i >= gw || j >= gh) return 0;
  let c = TERR[T.c[j * gw + i]].cover;
  const fx = gx - i, fy = gy - j;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!di && !dj) continue;
    const ni = i + di, nj = j + dj;
    if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
    const e = EDGE[T.c[nj * gw + ni]]; if (!e) continue;
    const ex = di < 0 ? fx : di > 0 ? 1 - fx : 0, ey = dj < 0 ? fy : dj > 0 ? 1 - fy : 0;
    const d = Math.sqrt(ex * ex + ey * ey);
    if (d < 0.6) { const v = e * (1 - d * 0.8); if (v > c) c = v; }
  }
  return c > 1 ? 1 : c;
}

// visibility 0..1 between two points. Trees/hedges/smoke accumulate; buildings block unless near an end (firing from a window/edge);
// height: a sightline well above a cell ignores its soft cover; a hill crest above the sightline blocks.
export function los(T, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy);
  if (L < CS) return 1;
  const n = Math.ceil(L / (CS * 0.5)), sx = dx / n, sy = dy / n, gw = T.gw, gh = T.gh, c = T.c, h = T.h, sm = T.sm;
  const k1 = (Math.floor(y1 / CS)) * gw + Math.floor(x1 / CS), k2 = (Math.floor(y2 / CS)) * gw + Math.floor(x2 / CS);
  const h1 = h ? (h[k1] || 0) + 0.04 : 0, h2 = h ? (h[k2] || 0) : 0, edge = CS * 1.5, sl = L / n;
  let sum = 0, x = x1, y = y1;
  for (let s = 1; s < n; s++) {
    x += sx; y += sy;
    const i = Math.floor(x / CS), j = Math.floor(y / CS);
    if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
    const k = j * gw + i;
    if (k === k1 || k === k2) continue;
    const t = c[k];
    let b = TERR[t].blk;
    const lh = h1 + (h2 - h1) * s / n, ch = h ? h[k] : 0;
    if (ch > lh + 0.06) sum += 0.5;
    if (t === TR.BUILD) { const ds = s * sl; b = (ds < edge || L - ds < edge) ? 0.15 : 1; }
    else if (b && lh - ch > 0.12) b *= 0.2;
    sum += b * 0.5;
    if (sm) sum += sm[k] * 0.5;
    if (sum >= 1) return 0;
  }
  return 1 - sum;
}

// ---- A* (8-dir, typed arrays, binary heap, generation stamps so nothing is cleared per call) ----
let P = null;
function pf(n) {
  if (P && P.n === n) return P;
  const m = n * 8;
  P = { n, g: new Float32Array(n), from: new Int32Array(n), stamp: new Uint32Array(n), shut: new Uint32Array(n), gen: 0, hk: new Int32Array(m), hf: new Float32Array(m) };
  return P;
}
const cost = (T, k, veh) => { const t = TERR[T.c[k]]; return veh ? t.veh : t.inf; };

function nearestOk(T, i, j, veh) {
  const gw = T.gw, gh = T.gh;
  for (let r = 0; r <= 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const a = i + di, b = j + dj;
    if (a >= 0 && b >= 0 && a < gw && b < gh && cost(T, b * gw + a, veh) > 0) return b * gw + a;
  }
  return -1;
}

// straight walk check used for smoothing: every sampled cell passable and no costlier than lim
function walk(T, ax, ay, bx, by, veh, lim) {
  const dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy), n = Math.ceil(L / (CS / 3)) || 1, gw = T.gw;
  for (let s = 1; s < n; s++) {
    const x = ax + dx * s / n, y = ay + dy * s / n, i = Math.floor(x / CS), j = Math.floor(y / CS);
    if (i < 0 || j < 0 || i >= gw || j >= T.gh) return false;
    const c = cost(T, j * gw + i, veh);
    if (c <= 0 || c > lim) return false;
  }
  return true;
}

export function findPath(T, x1, y1, x2, y2, veh) {
  const gw = T.gw, gh = T.gh, n = gw * gh, S = pf(n);
  const ci = v => Math.max(0, Math.min(gw - 1, Math.floor(v / CS))), cj = v => Math.max(0, Math.min(gh - 1, Math.floor(v / CS)));
  const si = ci(x1), sj = cj(y1);
  let goal = cj(y2) * gw + ci(x2), exact = true;
  if (cost(T, goal, veh) <= 0) { goal = nearestOk(T, ci(x2), cj(y2), veh); exact = false; if (goal < 0) return []; }
  const start = sj * gw + si;
  if (start === goal) return [[exact ? x2 : (goal % gw + 0.5) * CS, exact ? y2 : ((goal / gw | 0) + 0.5) * CS]];
  const gen = ++S.gen, g = S.g, from = S.from, stamp = S.stamp, shut = S.shut, hk = S.hk, hf = S.hf, m = hk.length;
  const gi = goal % gw, gj = goal / gw | 0, hmin = veh ? 0.6 : 0.8;
  let hn = 0;
  const push = (k, f) => {
    if (hn >= m) return;
    let i = hn++;
    while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hk[i] = hk[p]; hf[i] = hf[p]; i = p; }
    hk[i] = k; hf[i] = f;
  };
  const pop = () => {
    const top = hk[0], lk = hk[--hn], lf = hf[hn];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1; if (c >= hn) break;
      if (c + 1 < hn && hf[c + 1] < hf[c]) c++;
      if (hf[c] >= lf) break;
      hk[i] = hk[c]; hf[i] = hf[c]; i = c;
    }
    hk[i] = lk; hf[i] = lf;
    return top;
  };
  const heur = k => { const dx = Math.abs(k % gw - gi), dy = Math.abs((k / gw | 0) - gj); return hmin * (dx + dy - 0.586 * Math.min(dx, dy)); };
  g[start] = 0; stamp[start] = gen; from[start] = -1; push(start, heur(start));
  let found = false;
  while (hn > 0) {
    const k = pop();
    if (shut[k] === gen) continue;
    shut[k] = gen;
    if (k === goal) { found = true; break; }
    const i = k % gw, j = k / gw | 0, gk = g[k];
    for (let dj = -1; dj <= 1; dj++) {
      const nj = j + dj; if (nj < 0 || nj >= gh) continue;
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di; if (ni < 0 || ni >= gw) continue;
        const nk = nj * gw + ni;
        if (shut[nk] === gen) continue;
        const c = cost(T, nk, veh); if (c <= 0) continue;
        let step = c;
        if (di && dj) { if (cost(T, j * gw + ni, veh) <= 0 || cost(T, nj * gw + i, veh) <= 0) continue; step *= 1.4142; }
        const ng = gk + step;
        if (stamp[nk] !== gen || ng < g[nk]) { stamp[nk] = gen; g[nk] = ng; from[nk] = k; push(nk, ng + heur(nk)); }
      }
    }
  }
  if (!found) return [];
  const raw = [];
  for (let k = goal; k !== -1; k = from[k]) raw.push(k);
  raw.reverse();
  const pts = raw.map(k => [(k % gw + 0.5) * CS, ((k / gw | 0) + 0.5) * CS]);
  pts[0] = [x1, y1];
  if (exact) pts[pts.length - 1] = [x2, y2];
  // string pulling: skip ahead while the straight line is walkable and not costlier than the cells it replaces
  const out = [];
  let a = 0;
  while (a < pts.length - 1) {
    let lim = cost(T, raw[a], veh), b = a + 1;
    for (let c = a + 2; c < pts.length; c++) {
      lim = Math.max(lim, cost(T, raw[c - 1], veh), cost(T, raw[c], veh), 1);
      if (!walk(T, pts[a][0], pts[a][1], pts[c][0], pts[c][1], veh, lim)) break;
      b = c;
    }
    out.push(pts[b]); a = b;
  }
  return out;
}

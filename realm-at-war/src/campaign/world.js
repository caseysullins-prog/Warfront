// The campaign map at run time: terrain grid, elevation, provinces and pathfinding.
// Static data from src/data/map.json; nothing here is saved (it is rebuilt from the map file).
export const TERR = { SEA: 0, TEMPERATE: 1, FOREST: 2, MED: 3, STEPPE: 4, DESERT: 5, DRY: 6, FORD: 8 };
const MOVE_COST = { 1: 1, 2: 1.35, 3: 1, 4: 0.9, 5: 1.6, 6: 1.1, 8: 2.5 };

const unrle = (r, n) => {
  const a = new Uint8Array(n);
  let k = 0;
  for (let i = 0; i < r.length; i += 2) { a.fill(r[i], k, k + r[i + 1]); k += r[i + 1]; }
  return a;
};

export class World {
  constructor(m) {
    this.m = m;
    const n = m.cols * m.rows;
    this.W = m.W; this.H = m.H; this.cell = m.cell; this.cols = m.cols; this.rows = m.rows;
    this.terr = unrle(m.terr, n);
    this.prov = unrle(m.prov, n);
    this.towns = m.towns;
    this.adj = m.adj;
    this.buildElevation();
  }

  idx(x, z) {
    const c = Math.floor(x / this.cell), r = Math.floor(z / this.cell);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return c + r * this.cols;
  }
  terrAt(x, z) { const i = this.idx(x, z); return i < 0 ? 0 : this.terr[i]; }
  provAt(x, z) { const i = this.idx(x, z); return i < 0 ? 255 : this.prov[i]; }
  isLand(x, z) { const t = this.terrAt(x, z); return t !== 0 && t !== 8; }

  // elevation: rises away from the coast, plus mountain ridges and gentle noise
  buildElevation() {
    const { cols, rows, terr } = this, n = cols * rows;
    const d = new Float32Array(n).fill(1e9);
    const q = new Int32Array(n);
    let qh = 0, qt = 0;
    for (let i = 0; i < n; i++) if (terr[i] === 0 || terr[i] === 8) { d[i] = 0; q[qt++] = i; }
    while (qh < qt) {
      const i = q[qh++], c = i % cols, r = (i / cols) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
        const j = cc + rr * cols;
        if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q[qt++] = j; }
      }
    }
    this.coast = d;
    const ridge = new Float32Array(n);
    for (const rd of this.m.ridges) {
      for (let s = 0; s + 1 < rd.pts.length; s++) {
        const [ax, az] = rd.pts[s], [bx, bz] = rd.pts[s + 1];
        const minc = Math.max(0, Math.floor((Math.min(ax, bx) - 90) / this.cell)), maxc = Math.min(cols - 1, Math.ceil((Math.max(ax, bx) + 90) / this.cell));
        const minr = Math.max(0, Math.floor((Math.min(az, bz) - 90) / this.cell)), maxr = Math.min(rows - 1, Math.ceil((Math.max(az, bz) + 90) / this.cell));
        const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
        for (let r = minr; r <= maxr; r++) for (let c = minc; c <= maxc; c++) {
          const x = (c + 0.5) * this.cell, z = (r + 0.5) * this.cell;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
          const dd = Math.hypot(x - ax - dx * t, z - az - dz * t);
          const wob = 0.65 + 0.35 * Math.sin(x * 0.09 + z * 0.05) * Math.sin(z * 0.07 - x * 0.03);
          const e = rd.h * Math.exp(-((dd / (24 + 10 * wob)) ** 2)) * (0.75 + 0.5 * wob);
          const i = c + r * cols;
          if (e > ridge[i]) ridge[i] = e;
        }
      }
    }
    this.ridge = ridge;
    const h = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (terr[i] === 0 || terr[i] === 8) { h[i] = -Math.min(1, d[i] * 0.02); continue; }
      const c = i % cols, r = (i / cols) | 0;
      const hills = (Math.sin(c * 0.21) * Math.sin(r * 0.17 + c * 0.05) + Math.sin(c * 0.53 + r * 0.31) * 0.4) * 0.12 + 0.12;
      h[i] = Math.min(0.6, Math.sqrt(d[i]) * 0.09) + hills * Math.min(1, d[i] * 0.3) + ridge[i] * 4.2;
    }
    this.elev = h;
  }

  // smooth height for rendering and placing pieces (map units are ~2 km; heights are exaggerated)
  height(x, z) {
    const fx = x / this.cell - 0.5, fz = z / this.cell - 0.5;
    const c = Math.max(0, Math.min(this.cols - 2, Math.floor(fx))), r = Math.max(0, Math.min(this.rows - 2, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - c)), v = Math.max(0, Math.min(1, fz - r));
    const e = this.elev, i = c + r * this.cols;
    const a = e[i], b = e[i + 1], cc = e[i + this.cols], d = e[i + this.cols + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (cc * (1 - u) + d * u) * v;
  }

  cost(i, sea) {
    const t = this.terr[i];
    if (t === 0) return sea ? 0.55 : Infinity;
    const r = this.ridge[i];
    if (r > 2.9) return Infinity; // high peaks are impassable
    return (MOVE_COST[t] || 1) * (1 + r * 1.1);
  }

  // land regions connected without ships (straits count as land)
  components() {
    if (this.comp) return this.comp;
    const { cols, rows } = this, n = cols * rows;
    const comp = new Int32Array(n).fill(-1);
    const q = new Int32Array(n);
    let id = 0;
    for (let s = 0; s < n; s++) {
      if (comp[s] >= 0 || this.cost(s, false) === Infinity) continue;
      let h = 0, tl = 0; q[tl++] = s; comp[s] = id;
      while (h < tl) {
        const i = q[h++], c = i % cols, r = (i / cols) | 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const cc = c + dc, rr = r + dr;
          if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
          const j = cc + rr * cols;
          if (comp[j] < 0 && this.cost(j, false) !== Infinity) { comp[j] = id; q[tl++] = j; }
        }
      }
      id++;
    }
    return (this.comp = comp);
  }

  // A* over the grid. Returns { pts: [[x,z]...], costs: [cumulative] } or null.
  // opts.sea: may cross open sea (army sailing from a port). opts.block(i): cell blocked (enemy zones).
  path(x0, z0, x1, z1, opts = {}) {
    const { cols, rows } = this, n = cols * rows;
    const s = this.idx(x0, z0), g = this.idx(x1, z1);
    if (s < 0 || g < 0) return null;
    if (this.cost(g, opts.sea) === Infinity) return null;
    const comp = this.components();
    if (!opts.sea && comp[s] >= 0 && comp[s] !== comp[g]) return null;
    if (!this._g || this._g.length !== n) {
      this._g = new Float32Array(n); this._from = new Int32Array(n); this._seen = new Uint32Array(n); this._closed = new Uint32Array(n); this._gen = 0;
      this._hk = new Float32Array(n * 4); this._hv = new Int32Array(n * 4);
    }
    const G = this._g, from = this._from, seen = this._seen, closed = this._closed, hk = this._hk, hv = this._hv;
    const gen = ++this._gen;
    const gc = g % cols, gr = (g / cols) | 0;
    let hn = 0;
    const push = (f, i) => {
      if (hn >= hk.length) return;
      let k = hn++;
      while (k > 0) { const p = (k - 1) >> 1; if (hk[p] <= f) break; hk[k] = hk[p]; hv[k] = hv[p]; k = p; }
      hk[k] = f; hv[k] = i;
    };
    const pop = () => {
      const top = hv[0];
      hn--;
      if (hn > 0) {
        const f = hk[hn], v = hv[hn];
        let k = 0;
        for (;;) {
          let m = 2 * k + 1;
          if (m >= hn) break;
          if (m + 1 < hn && hk[m + 1] < hk[m]) m++;
          if (hk[m] >= f) break;
          hk[k] = hk[m]; hv[k] = hv[m]; k = m;
        }
        hk[k] = f; hv[k] = v;
      }
      return top;
    };
    const W = opts.sea ? 0.55 : 0.95; // heuristic: cheapest possible step
    G[s] = 0; seen[s] = gen; from[s] = -1;
    push(0, s);
    let found = false;
    while (hn > 0) {
      const i = pop();
      if (closed[i] === gen) continue;
      closed[i] = gen;
      if (i === g) { found = true; break; }
      const c = i % cols, r = (i / cols) | 0;
      const ti = this.terr[i];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
        const j = cc + rr * cols;
        if (closed[j] === gen) continue;
        let w = this.cost(j, opts.sea);
        if (w === Infinity) continue;
        if (opts.block && j !== g && opts.block(j)) continue;
        if (opts.sea && ti === 0 && this.terr[j] !== 0) w += 6; // landing from the sea
        const ng = G[i] + w * (dr && dc ? 1.414 : 1);
        if (seen[j] !== gen || ng < G[j]) {
          seen[j] = gen; G[j] = ng; from[j] = i;
          const dx = Math.abs(cc - gc), dz = Math.abs(rr - gr);
          push(ng + W * (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)) * 1.1, j);
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let i = g; i !== -1; i = from[i]) cells.push(i);
    cells.reverse();
    const pts = [], costs = [];
    for (const i of cells) { pts.push([((i % cols) + 0.5) * this.cell, (((i / cols) | 0) + 0.5) * this.cell]); costs.push(G[i] * this.cell); }
    pts[0] = [x0, z0]; pts[pts.length - 1] = [x1, z1];
    return { pts, costs };
  }
}

export async function loadWorld(url = new URL('../data/map.json', import.meta.url)) {
  let m;
  if (typeof window === 'undefined') {
    const fs = await import('node:fs');
    m = JSON.parse(fs.readFileSync(url, 'utf8'));
  } else m = await (await fetch(url)).json();
  return new World(m);
}

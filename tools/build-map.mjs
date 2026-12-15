// Builds src/data/world.json: projected region shapes, shared borders, label points.
// Run: node tools/build-map.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as topo from 'topojson-client';
import pc from 'polygon-clipping';
import polylabel from 'polylabel';
import { REGIONS, SPLIT, COUNTRY, DROP, HOME, SEA } from './regions.mjs';

const require = createRequire(import.meta.url);
const world = require('world-atlas/countries-110m.json');

// ---- projection: Miller cylindrical, map edge at the Bering Strait ----
const CUT = -169, R = 2000 / (2 * Math.PI), LAT0 = -58, LAT1 = 84;
const my = lat => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * Math.PI / 180));
const Y0 = -my(LAT1) * R;
const P = (lon, lat) => {
  if (lon < CUT) lon += 360;
  lat = Math.max(LAT0, Math.min(LAT1, lat));
  return [(lon - CUT) * Math.PI / 180 * R, -my(lat) * R - Y0];
};
const H = -my(LAT0) * R - Y0, W = 2000;
const r1 = v => Math.round(v * 10) / 10;

// ---- geometry helpers ----
const asMP = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
function projectMP(mp, home) {
  const out = [];
  const box = [[[0, -90], [360, -90], [360, 90], [0, 90], [0, -90]]];
  for (const poly of mp) {
    // unwrap so rings are continuous across the antimeridian, then measure from the map edge
    const ref = poly[0][0][0];
    const rings = poly.map(ring => { let prev = ref; return ring.map(([lo, la]) => { while (lo - prev > 180) lo -= 360; while (prev - lo > 180) lo += 360; prev = lo; return [lo - CUT, la]; }); });
    const mn = Math.min(...rings[0].map(c => c[0])), sh = -Math.floor(mn / 360) * 360;
    const base = rings.map(r => r.map(([x, y]) => [x + sh, y]));
    const parts = [...pc.intersection(base, box), ...pc.intersection(base.map(r => r.map(([x, y]) => [x - 360, y])), box)];
    for (const p of parts) {
      if (home) { const lons = p[0].map(c => c[0] + CUT); const m = (Math.min(...lons) + Math.max(...lons)) / 2; if (m < home[0] || m > home[1]) continue; }
      out.push(p.map(ring => ring.map(([l, la]) => [l * Math.PI / 180 * R, -my(Math.max(LAT0, Math.min(LAT1, la))) * R - Y0])));
    }
  }
  return out;
}
function clipHalf(poly, a, b) { // keep points closer to a than b (convex poly, Sutherland-Hodgman)
  const nx = b[0] - a[0], ny = b[1] - a[1], c = (b[0] ** 2 + b[1] ** 2 - a[0] ** 2 - a[1] ** 2) / 2;
  const f = p => c - (nx * p[0] + ny * p[1]); // >=0 inside
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
  }
  return out;
}
const area = ring => { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]); return Math.abs(s / 2); };

// ---- assign pieces to regions ----
const C = {}; for (const k in REGIONS) C[k] = P(REGIONS[k][1], REGIONS[k][2]);
const pieces = {}; for (const k in REGIONS) pieces[k] = [];
const countryLines = [];
const feats = topo.feature(world, world.objects.countries).features;
for (const f of feats) {
  const name = f.properties.name;
  if (DROP.has(name)) continue;
  const mp = projectMP(asMP(f.geometry), HOME[name]);
  if (!mp.length) continue;
  for (const poly of mp) countryLines.push(poly[0]);
  if (SPLIT[name]) {
    const ks = SPLIT[name];
    for (const k of ks) {
      let cell = [[-500, -500], [W + 500, -500], [W + 500, H + 500], [-500, H + 500]];
      for (const o of ks) if (o !== k) cell = clipHalf(cell, C[k], C[o]);
      const res = pc.intersection(mp, [[[...cell, cell[0]]]]);
      pieces[k].push(...res);
    }
  } else {
    let k = COUNTRY[name];
    if (!k) { // nearest region center
      const big = mp.reduce((a, b) => area(b[0]) > area(a[0]) ? b : a);
      const [x, y] = polylabel(big, 1);
      k = Object.keys(C).sort((a, b) => Math.hypot(C[a][0] - x, C[a][1] - y) - Math.hypot(C[b][0] - x, C[b][1] - y))[0];
      console.warn('unassigned', name, '->', k);
    }
    pieces[k].push(...mp);
  }
}

// ---- merge, label points ----
const regions = {};
for (const k in REGIONS) {
  if (!pieces[k].length) throw new Error('empty region ' + k);
  const u = pc.union(...pieces[k].map(p => [p]));
  const big = u.reduce((a, b) => area(b[0]) > area(a[0]) ? b : a);
  // label at the planned center when it lies on the region's land, else the pole of inaccessibility
  const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const home = u.find(p => inRing(C[k], p[0]) && !p.slice(1).some(h => inRing(C[k], h)));
  const [lx, ly] = home ? C[k] : polylabel(big, 0.5);
  const tot = u.reduce((s, p) => s + area(p[0]), 0);
  regions[k] = { n: REGIONS[k][0], lx: r1(lx), ly: r1(ly), a: Math.round(tot), polys: u };
}

// ---- shared borders by segment proximity ----
const EPS = 0.35, CELL = 8;
const segsOf = k => { const s = []; for (const poly of regions[k].polys) for (const ring of poly) for (let i = 0; i < ring.length - 1; i++) s.push([ring[i], ring[i + 1]]); return s; };
const SEGS = {}, GRID = {};
for (const k in regions) {
  SEGS[k] = segsOf(k); const g = new Map();
  for (const s of SEGS[k]) {
    const x0 = Math.floor(Math.min(s[0][0], s[1][0]) / CELL), x1 = Math.floor(Math.max(s[0][0], s[1][0]) / CELL);
    const y0 = Math.floor(Math.min(s[0][1], s[1][1]) / CELL), y1 = Math.floor(Math.max(s[0][1], s[1][1]) / CELL);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const key = x + ',' + y; if (!g.has(key)) g.set(key, []); g.get(key).push(s); }
  }
  GRID[k] = g;
}
const dseg = (p, [a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; let t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const near = (k, p) => { const c = GRID[k].get(Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL)); return c ? c.some(s => dseg(p, s) < EPS) : false; };
const keys = Object.keys(regions), borders = {}, land = [];
for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
  const a = keys[i], b = keys[j], lines = []; let len = 0;
  for (const poly of regions[a].polys) for (const ring of poly) {
    let cur = null;
    for (let s = 0; s < ring.length - 1; s++) {
      const p = ring[s], q = ring[s + 1], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (near(b, m) && near(b, p) && near(b, q)) { if (!cur) { cur = [p]; lines.push(cur); } cur.push(q); len += Math.hypot(q[0] - p[0], q[1] - p[1]); }
      else cur = null;
    }
  }
  if (len > 1) { borders[a + '|' + b] = lines.map(l => l.flatMap(p => [r1(p[0]), r1(p[1])])); land.push([a, b]); }
}

// ---- output ----
const flat = ring => ring.flatMap(p => [r1(p[0]), r1(p[1])]);
const out = {
  w: W, h: Math.round(H), proj: { cut: CUT, r: R, y0: Y0, lat0: LAT0, lat1: LAT1 },
  regions: Object.fromEntries(keys.map(k => [k, { n: regions[k].n, lx: regions[k].lx, ly: regions[k].ly, a: regions[k].a, p: regions[k].polys.map(poly => poly.map(flat)) }])),
  borders, land, sea: SEA,
  lines: countryLines.map(flat),
};
mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
const js = JSON.stringify(out);
writeFileSync(new URL('../src/data/world.json', import.meta.url), js);
console.log('regions', keys.length, 'land links', land.length, 'sea links', SEA.length, 'size', (js.length / 1024).toFixed(0) + 'KB');
console.log(land.map(l => l.join('-')).join(' '));

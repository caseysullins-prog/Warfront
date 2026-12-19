// Builds src/data/map.json: projected land/terrain grid, provinces, mountain ridges, settlement positions.
// Run: node tools/buildmap.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { feature } from 'topojson-client';
import { geoConicEqualArea, geoPath } from 'd3-geo';
import { SETTLEMENTS, RIDGES, STRAITS } from '../src/campaign/data.js';

const W = 3000, CELL = 6;
const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/land-50m.json', import.meta.url)));
const land = feature(topo, topo.objects.land);

const outline = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[]] } };
const ring = outline.geometry.coordinates[0];
for (let lon = -11; lon <= 58; lon += 1) ring.push([lon, 20.5]);
for (let lat = 20.5; lat <= 63; lat += 1) ring.push([58, lat]);
for (let lon = 58; lon >= -11; lon -= 1) ring.push([lon, 63]);
for (let lat = 63; lat >= 20.5; lat -= 1) ring.push([-11, lat]);
ring.push([-11, 20.5]);
ring.reverse();
const proj = geoConicEqualArea().parallels([32, 56]).rotate([-23, 0]).center([0, 42]);
proj.fitWidth(W, outline);
const [[bx0, by0], [bx1, by1]] = geoPath(proj).bounds(outline);
proj.translate([proj.translate()[0] - bx0, proj.translate()[1] - by0]);
const H = Math.ceil(by1 - by0);
const cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
console.log('map', W, H, 'grid', cols, rows);

// collect projected rings of the land
const rings = [];
let cur = null;
const ctx = { moveTo(x, y) { cur = [[x, y]]; rings.push(cur); }, lineTo(x, y) { cur.push([x, y]); }, closePath() {}, arc() {} };
geoPath(proj, ctx)(land);

// scanline fill (even-odd) at cell centres
const isLand = new Uint8Array(cols * rows);
for (let r = 0; r < rows; r++) {
  const y = (r + 0.5) * CELL;
  const xs = [];
  for (const rg of rings) {
    for (let i = 0, j = rg.length - 1; i < rg.length; j = i++) {
      const [x1, y1] = rg[i], [x2, y2] = rg[j];
      if ((y1 > y) !== (y2 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
    }
  }
  xs.sort((a, b) => a - b);
  for (let k = 0; k + 1 < xs.length; k += 2) {
    const c0 = Math.max(0, Math.ceil(xs[k] / CELL - 0.5)), c1 = Math.min(cols - 1, Math.floor(xs[k + 1] / CELL - 0.5));
    for (let c = c0; c <= c1; c++) isLand[c + r * cols] = 1;
  }
}

// ridges projected
const ridges = RIDGES.map(([h, pts]) => ({ h, pts: pts.map((p) => proj(p).map((v) => +v.toFixed(1))) }));
function ridgeAt(x, y) {
  let e = 0;
  for (const rd of ridges) {
    for (let i = 0; i + 1 < rd.pts.length; i++) {
      const [ax, ay] = rd.pts[i], [bx, by] = rd.pts[i + 1];
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
      const d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
      e = Math.max(e, rd.h * Math.exp(-((d / 28) ** 2)));
    }
  }
  return e;
}

// biomes by climate zone: 1 temperate, 2 forest, 3 mediterranean, 4 steppe, 5 desert, 6 dry
function biome(lon, lat) {
  const nile = lon > 30.6 && lon < 32.2 && lat > 24 && lat < 31.6;
  const delta = lon > 29.6 && lon < 32.6 && lat > 30 && lat < 31.7;
  const meso = lon > 42.5 && lon < 48.5 && lat > 30 && lat < 36.8 && Math.abs((lat - 30) - (lon - 42.5) * 0.85) < 3.2;
  if (nile || delta) return 3;
  if (meso) return 6;
  if (lat < 31.2 && lon < 0) return lat < 30.5 ? 5 : 6; // south of the Atlas
  if (lon > 9 && lon < 29.5 && lat < 32.4) return 5; // Libya
  if (lon >= 29.5 && lon < 35 && lat < 30.8) return 5; // Egypt, Sinai
  if (lon > 34.5 && lat < 30) return 5; // Arabia
  if (lon > 36.6 && lon < 43 && lat < 35.4 && lat >= 30) return 5; // Syrian desert
  if (lon > 52.5 && lat < 35) return 5; // Persian plateau
  if (lon > 48 && lat < 37) return 6;
  if (lon > 30 && lon < 39 && lat > 37.6 && lat < 40.3) return 4; // Anatolian plateau
  if (lon > 33 && lat > 44.5 && lat < 50.5) return 4; // Pontic steppe
  if (lon > 44 && lat > 41 && lat < 47) return 6;
  if (lat < 36.5 && lon < 12) return 6; // Maghreb
  if (lon < -1 && lon > -7 && lat > 38 && lat < 42.3) return 6; // Meseta
  if (lat > 56 || (lat > 52 && lon > 20) || (lat > 58)) return 2;
  if (lat < 44.2 || (lat < 46 && lon > 26)) return 3;
  return 1;
}

const terr = new Uint8Array(cols * rows);
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const i = c + r * cols;
  if (!isLand[i]) continue;
  const [lon, lat] = proj.invert([(c + 0.5) * CELL, (r + 0.5) * CELL]);
  terr[i] = biome(lon, lat);
}
// straits: code 8 = crossable water
for (const [a, b] of STRAITS) {
  const [ax, ay] = proj(a), [bx, by] = proj(b);
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2) + 2;
  for (let k = 0; k <= n; k++) {
    const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const c = Math.floor(x / CELL) + ox, r = Math.floor(y / CELL) + oy;
      const i = c + r * cols;
      if (c >= 0 && r >= 0 && c < cols && r < rows && !terr[i]) terr[i] = 8;
    }
  }
}

// settlements: snap onto land
const towns = SETTLEMENTS.map((s, i) => {
  let [x, y] = proj([s[1], s[2]]);
  let c = Math.floor(x / CELL), r = Math.floor(y / CELL);
  if (!terr[c + r * cols] || terr[c + r * cols] === 8) {
    let best = null, bd = Infinity;
    for (let dr = -6; dr <= 6; dr++) for (let dc = -6; dc <= 6; dc++) {
      const t = terr[c + dc + (r + dr) * cols];
      if (t && t !== 8 && dc * dc + dr * dr < bd) { bd = dc * dc + dr * dr; best = [c + dc, r + dr]; }
    }
    if (!best) throw new Error('no land near ' + s[0]);
    [c, r] = best; x = (c + 0.5) * CELL; y = (r + 0.5) * CELL;
  }
  return { i, x: +x.toFixed(1), z: +y.toFixed(1), c, r };
});

// provinces: grow from settlements over land, mountains slow the growth
const prov = new Uint8Array(cols * rows).fill(255);
const dist = new Float32Array(cols * rows).fill(Infinity);
const heap = [];
const push = (d, i, p) => { heap.push([d, i, p]); let k = heap.length - 1; while (k > 0) { const q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break; [heap[q], heap[k]] = [heap[k], heap[q]]; k = q; } };
const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
const ridgeCell = new Float32Array(cols * rows);
for (let i = 0; i < cols * rows; i++) if (terr[i]) ridgeCell[i] = ridgeAt(((i % cols) + 0.5) * CELL, (Math.floor(i / cols) + 0.5) * CELL);
for (const t of towns) { const i = t.c + t.r * cols; dist[i] = 0; push(0, i, t.i); }
while (heap.length) {
  const [d, i, p] = pop();
  if (d > dist[i] || prov[i] !== 255) { if (prov[i] !== 255) continue; }
  prov[i] = p;
  const c = i % cols, r = (i / cols) | 0;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const cc = c + dc, rr = r + dr;
    if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
    const j = cc + rr * cols;
    if (!terr[j] || prov[j] !== 255) continue;
    const nd = d + (dr && dc ? 1.414 : 1) * (1 + ridgeCell[j] * 1.5) * (terr[j] === 8 ? 3 : 1);
    if (nd < dist[j]) { dist[j] = nd; push(nd, j, p); }
  }
}
// far from any town is wilderness (254): no owner
for (let i = 0; i < cols * rows; i++) if (prov[i] !== 255 && dist[i] > 55) prov[i] = 254;
for (let i = 0; i < cols * rows; i++) {
  if (!terr[i] || prov[i] !== 255) continue;
  const x = (i % cols) * CELL, y = Math.floor(i / cols) * CELL;
  let best = 0, bd = Infinity;
  for (const t of towns) { const d = (t.x - x) ** 2 + (t.z - y) ** 2; if (d < bd) { bd = d; best = t.i; } }
  prov[i] = bd < (55 * CELL) ** 2 ? best : 254;
}

// adjacency between provinces (land borders and straits)
const adj = towns.map(() => new Set());
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const i = c + r * cols;
  if (prov[i] >= 254) continue;
  for (const j of [i + 1, i + cols]) {
    if (j >= cols * rows || prov[j] >= 254) continue;
    if (prov[j] !== prov[i]) { adj[prov[i]].add(prov[j]); adj[prov[j]].add(prov[i]); }
  }
}

const rle = (arr) => { const out = []; let v = arr[0], n = 0; for (const a of arr) { if (a === v) n++; else { out.push(v, n); v = a; n = 1; } } out.push(v, n); return out; };
mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
const out = { W, H: rows * CELL, cell: CELL, cols, rows, terr: rle(terr), prov: rle(prov), ridges, towns: towns.map((t) => [t.x, t.z]), adj: adj.map((s) => [...s]) };
writeFileSync(new URL('../src/data/map.json', import.meta.url), JSON.stringify(out));
console.log('provinces', towns.length, 'bytes', JSON.stringify(out).length);

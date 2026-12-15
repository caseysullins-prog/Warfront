// Canvas world map: real region shapes, pan / pinch / wheel zoom, tap to select,
// animated front lines, strength badges, names by zoom. Effects modules add layers via addLayer().
import { G, WORLD, RG, ED, SEA_SET, HQ, CAPITAL, MODE, busy } from '../core/state.js';
import { emit } from '../core/bus.js';

const W = WORLD.w, H = WORLD.h;
export const COL = { A: '#2d5f94', E: '#8f2f25', N: '#4b5342' };
const COL_HI = { A: '#3b78b8', E: '#b23b2e', N: '#606a55' };
export const BADGE = { A: '#4a90e2', E: '#e0513b', N: '#7d8471' };
// USA blue, Iron Pact red in every mode: swap the A/E colors when the player is the Iron Pact.
let palFor = '';
function syncPalette() {
  if (palFor === MODE.id) return; palFor = MODE.id; const s = MODE.id === 'pact';
  [[COL, '#2d5f94', '#8f2f25'], [COL_HI, '#3b78b8', '#b23b2e'], [BADGE, '#4a90e2', '#e0513b']].forEach(([o, b, r]) => { o.A = s ? r : b; o.E = s ? b : r; });
}

let cv, cx, wrap, dpr = 1, cw = 0, ch = 0;
export const cam = { x: 0, y: 0, z: 1 };
const layers = [];
export const addLayer = fn => layers.push(fn); // fn(ctx, V) drawn in world space, after fronts, before badges
const screenLayers = [];
export const addScreenLayer = fn => screenLayers.push(fn); // fn(ctx, V) in screen space, on top

// ---- precomputed geometry ----
const PATH = {}, LINES = new Path2D(), BORDER = {};
for (const k in WORLD.regions) {
  const p = new Path2D();
  for (const poly of WORLD.regions[k].p) for (const ring of poly) { p.moveTo(ring[0], ring[1]); for (let i = 2; i < ring.length; i += 2) p.lineTo(ring[i], ring[i + 1]); p.closePath(); }
  PATH[k] = p;
}
for (const l of WORLD.lines) { LINES.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) LINES.lineTo(l[i], l[i + 1]); LINES.closePath(); }
for (const key in WORLD.borders) {
  const p = new Path2D();
  for (const l of WORLD.borders[key]) { p.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) p.lineTo(l[i], l[i + 1]); }
  BORDER[key] = p;
}
const borderOf = (a, b) => BORDER[a + '|' + b] || BORDER[b + '|' + a];
const isSea = (a, b) => SEA_SET.has(a + '|' + b) || SEA_SET.has(b + '|' + a);
// Sea link curve; wraps around the map edge when shorter that way (Bering Strait, Pacific).
export function seaCurve(a, b) {
  let [, x1, y1] = RG[a], [, x2, y2] = RG[b];
  if (Math.abs(x2 - x1) > W / 2) { // two half-curves off the edges
    if (x1 > x2) [x1, y1, x2, y2] = [x2, y2, x1, y1];
    const ym = (y1 + y2) / 2;
    return [[x1, y1, x1 - 40, ym - 30, -20, ym], [x2, y2, x2 + 40, ym - 30, W + 20, ym]];
  }
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, d = Math.hypot(x2 - x1, y2 - y1);
  return [[x1, y1, mx - (y2 - y1) * 0.15, my + (x2 - x1) * 0.15 - d * 0.05, x2, y2]];
}
const hitCtx = document.createElement('canvas').getContext('2d');

// ---- camera ----
const zMin = () => Math.min(cw / W, ch / H);
const zMax = () => Math.max(zMin() * 12, 3);
function clamp() {
  cam.z = Math.max(zMin(), Math.min(zMax(), cam.z));
  const vw = cw / cam.z, vh = ch / cam.z;
  cam.x = vw >= W ? (W - vw) / 2 : Math.max(0, Math.min(W - vw, cam.x));
  cam.y = vh >= H ? (H - vh) / 2 : Math.max(0, Math.min(H - vh, cam.y));
}
export function zoomAt(sx, sy, f) { const wx = cam.x + sx / cam.z, wy = cam.y + sy / cam.z; cam.z *= f; clamp(); cam.x = wx - sx / cam.z; cam.y = wy - sy / cam.z; clamp(); }
export function fitKeys(keys, pad = 60) {
  const xs = keys.map(k => RG[k][1]), ys = keys.map(k => RG[k][2]);
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  cam.z = Math.min(cw / (x1 - x0), ch / (y1 - y0)); clamp();
  cam.x = (x0 + x1) / 2 - cw / cam.z / 2; cam.y = (y0 + y1) / 2 - ch / cam.z / 2; clamp();
}
export function centerOn(k, z) { if (z) cam.z = z; clamp(); cam.x = RG[k][1] - cw / cam.z / 2; cam.y = RG[k][2] - ch / cam.z / 2; clamp(); }
// Smooth camera flight to a region (or world point); cb runs on arrival.
let fly = null;
export function flyTo(k, z, ms = 700, cb) {
  const x = typeof k === 'string' ? RG[k][1] : k[0], y = typeof k === 'string' ? RG[k][2] : k[1];
  fly = { x0: cam.x + cw / cam.z / 2, y0: cam.y + ch / cam.z / 2, z0: cam.z, x, y, z1: Math.max(zMin(), Math.min(zMax(), z || cam.z)), t0: performance.now(), ms, cb };
}
function stepFly(now) {
  if (!fly) return; const f = fly, s = Math.min(1, (now - f.t0) / f.ms), e = s < 0.5 ? 2 * s * s : 1 - (-2 * s + 2) ** 2 / 2;
  cam.z = f.z0 * (f.z1 / f.z0) ** e; cam.x = f.x0 + (f.x - f.x0) * e - cw / cam.z / 2; cam.y = f.y0 + (f.y - f.y0) * e - ch / cam.z / 2; clamp();
  if (s >= 1) { fly = null; if (f.cb) f.cb(); }
}
export const toScreen = (x, y) => [(x - cam.x) * cam.z, (y - cam.y) * cam.z];

function resize() {
  const r = wrap.getBoundingClientRect(), cxw = cam.x + cw / cam.z / 2, cyw = cam.y + ch / cam.z / 2, first = !cw;
  cw = r.width; ch = r.height; dpr = Math.min(2.5, devicePixelRatio || 1);
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  if (first) fitKeys(MODE.view);
  else { clamp(); cam.x = cxw - cw / cam.z / 2; cam.y = cyw - ch / cam.z / 2; clamp(); }
}

// ---- hit testing ----
export function regionAt(sx, sy) {
  const wx = cam.x + sx / cam.z, wy = cam.y + sy / cam.z;
  for (const k in PATH) if (hitCtx.isPointInPath(PATH[k], wx, wy, 'evenodd')) return k;
  let best = null, bd = 34 / cam.z; // sea: snap to nearest badge
  for (const k in RG) { const d = Math.hypot(RG[k][1] - wx, RG[k][2] - wy); if (d < bd) { bd = d; best = k; } }
  return best;
}

// ---- input ----
function input() {
  const P = new Map(); let drag = false, t0 = 0, sx0 = 0, sy0 = 0, pinch = null;
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); const p = pos(e); P.set(e.pointerId, p);
    if (P.size === 1) { drag = false; t0 = performance.now(); [sx0, sy0] = p; }
    if (P.size === 2) { const [a, b] = [...P.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; drag = true; }
  });
  cv.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId)) return; const p = pos(e), old = P.get(e.pointerId); P.set(e.pointerId, p);
    if (P.size === 1) {
      if (!drag && Math.hypot(p[0] - sx0, p[1] - sy0) > 7) drag = true;
      if (drag) { cam.x -= (p[0] - old[0]) / cam.z; cam.y -= (p[1] - old[1]) / cam.z; clamp(); }
    } else if (P.size === 2 && pinch) {
      const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      cam.x -= (m[0] - pinch.m[0]) / cam.z; cam.y -= (m[1] - pinch.m[1]) / cam.z; clamp();
      if (pinch.d > 0) zoomAt(m[0], m[1], d / pinch.d);
      pinch = { d, m };
    }
  });
  const up = e => {
    if (!P.has(e.pointerId)) return; P.delete(e.pointerId);
    if (P.size < 2) pinch = null;
    if (P.size === 0 && !drag && performance.now() - t0 < 700 && e.type === 'pointerup') { const k = regionAt(sx0, sy0); if (k) { G.sel = k; emit('select', k); } else emit('map:blank'); }
    if (P.size === 1) { drag = true; } // finishing a pinch: never treat as tap
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); }, { passive: false });
}

// ---- rendering ----
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  stepFly(now); syncPalette();
  if (G.paused || document.hidden) { last = now; return; }
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const t = now / 1000, z = cam.z, S = G.S;
  const V = { z, dpr, t, dt, cw, ch, cam, toScreen,
    world: () => cx.setTransform(dpr * z, 0, 0, dpr * z, -cam.x * z * dpr, -cam.y * z * dpr),
    screen: () => cx.setTransform(dpr, 0, 0, dpr, 0, 0) };
  V.screen();
  cx.fillStyle = '#132029'; cx.fillRect(0, 0, cw, ch);
  V.world();
  // graticule
  cx.strokeStyle = 'rgba(160,200,220,.06)'; cx.lineWidth = 1 / z; cx.beginPath();
  for (let x = 0; x <= W; x += W / 24) { cx.moveTo(x, 0); cx.lineTo(x, H); }
  for (let y = 0; y <= H; y += W / 24) { cx.moveTo(0, y); cx.lineTo(W, y); }
  cx.stroke();
  // regions
  const pulse = 0.5 + 0.5 * Math.sin(t * 5);
  for (const k in PATH) {
    const r = S.r[k], bt = busy(k);
    cx.fillStyle = k === G.sel ? COL_HI[r.o] : COL[r.o]; cx.fill(PATH[k], 'evenodd');
    if (bt) { cx.fillStyle = `rgba(240,196,25,${0.08 + 0.14 * pulse})`; cx.fill(PATH[k], 'evenodd'); }
  }
  cx.strokeStyle = 'rgba(10,14,9,.55)'; cx.lineWidth = 0.7 / z; cx.stroke(LINES);
  for (const k in PATH) { cx.strokeStyle = 'rgba(10,14,9,.9)'; cx.lineWidth = 1.4 / z; cx.stroke(PATH[k]); }
  if (G.sel) { cx.strokeStyle = '#fff'; cx.lineWidth = 2.5 / z; cx.stroke(PATH[G.sel]); }
  // links and fronts
  cx.lineCap = 'round'; cx.lineJoin = 'round';
  for (const [a, b] of ED) {
    const oa = S.r[a].o, ob = S.r[b].o, fight = G.B.some(x => (x.from === a && x.to === b) || (x.from === b && x.to === a));
    const hostile = (oa === 'A' && ob === 'E') || (oa === 'E' && ob === 'A');
    if (isSea(a, b)) {
      cx.setLineDash([6 / z, 6 / z]); cx.lineDashOffset = fight || hostile ? -t * 30 / z : 0;
      cx.strokeStyle = fight ? '#f0c419' : hostile ? '#ff6a4a' : 'rgba(200,225,235,.22)'; cx.lineWidth = (fight ? 3 : hostile ? 2.4 : 1.3) / z;
      for (const c of seaCurve(a, b)) { cx.beginPath(); cx.moveTo(c[0], c[1]); cx.quadraticCurveTo(c[2], c[3], c[4], c[5]); cx.stroke(); }
      cx.setLineDash([]);
    } else if (fight || hostile) {
      const p = borderOf(a, b); if (!p) continue;
      cx.strokeStyle = fight ? 'rgba(240,196,25,.35)' : 'rgba(255,90,50,.30)'; cx.lineWidth = (fight ? 11 : 9) / z; cx.stroke(p);
      cx.setLineDash([8 / z, 6 / z]); cx.lineDashOffset = -t * (fight ? 60 : 24) / z;
      cx.strokeStyle = fight ? '#ffd84a' : '#ff6a3d'; cx.lineWidth = 3 / z; cx.stroke(p); cx.setLineDash([]);
    }
  }
  for (const fn of layers) { cx.save(); try { fn(cx, V); } catch (e) { console.error(e); } cx.restore(); V.world(); }
  // badges and names (screen space)
  V.screen();
  const showAll = z * 40 > 18;
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  for (const k in RG) {
    const [name, x, y] = RG[k], r = S.r[k], [sx, sy] = toScreen(x, y);
    if (sx < -60 || sy < -40 || sx > cw + 60 || sy > ch + 40) continue;
    const big = Math.sqrt(WORLD.regions[k].a) * z, small = big < 34 && k !== G.sel, R = small ? 8.5 : 12, bt = busy(k);
    if (bt) { cx.strokeStyle = `rgba(240,196,25,${0.35 + 0.65 * pulse})`; cx.lineWidth = 3; cx.beginPath(); cx.arc(sx, sy, R + 5, 0, 7); cx.stroke(); }
    cx.fillStyle = BADGE[r.o]; cx.strokeStyle = k === G.sel ? '#fff' : '#0b0f09'; cx.lineWidth = k === G.sel ? 3 : 2;
    cx.beginPath(); cx.arc(sx, sy, R, 0, 7); cx.fill(); cx.stroke();
    if (k === HQ || k === CAPITAL) star(sx, sy - R - 7, k === HQ ? '#f0c419' : '#ffb0a3');
    cx.fillStyle = '#fff'; cx.font = small ? '700 9.5px Oswald, Impact, sans-serif' : '700 12px Oswald, Impact, sans-serif'; cx.fillText(Math.round(r.p), sx, sy + 0.5);
    if (k === G.sel || big > 70 || (showAll && big > 38)) {
      cx.font = '600 11px Inter, system-ui, sans-serif'; cx.lineWidth = 3; cx.strokeStyle = 'rgba(12,18,22,.9)';
      cx.strokeText(name, sx, sy + R + 10); cx.fillStyle = '#e6eadf'; cx.fillText(name, sx, sy + R + 10);
    }
  }
  for (const fn of screenLayers) { cx.save(); try { fn(cx, V); } catch (e) { console.error(e); } cx.restore(); }
}
function star(x, y, c) {
  cx.fillStyle = c; cx.strokeStyle = '#0b0f09'; cx.lineWidth = 1; cx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.6 : 6.5; cx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  cx.closePath(); cx.fill(); cx.stroke();
}

export function initMap(canvas) {
  cv = canvas; wrap = canvas.parentElement; cx = cv.getContext('2d');
  resize(); new ResizeObserver(resize).observe(wrap);
  input(); requestAnimationFrame(frame);
}

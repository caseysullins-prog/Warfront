// Canvas world map: real region shapes, pan / pinch / wheel zoom, tap to select,
// animated front lines, strength badges, names by zoom. Effects modules add layers via addLayer().
import { G, WORLD, RG, ED, SEA_SET, HQ, CAPITAL, MODE, busy, SPC } from '../core/state.js';
import { emit } from '../core/bus.js';
import { TR, FAC_RAMP, loadTerrain, syncTerrain } from './terrain.js';

const W = WORLD.w, H = WORLD.h;
export const COL = { A: '#2a63a4', E: '#9e3125', N: '#66634c' };
const COL_HI = { A: '#3d82cc', E: '#c64231', N: '#827e62' };
export const BADGE = { A: '#4a90e2', E: '#e0513b', N: '#8d8a70' };
// USA blue, Iron Pact red in every mode: swap the A/E colors when the player is the Iron Pact.
let palFor = '';
// Region colour: World Conquest factions each have their own colour (fill d, selected h, badge c).
const colOf = (tab, k) => { const r = G.S.r[k]; return r.o === 'E' && MODE.fac ? MODE.fac[r.fc | 0][tab === BADGE ? 'c' : tab === COL_HI ? 'h' : 'd'] : tab[r.o]; };
// Terrain ramp per region: the faction's colours whichever side the player is (as syncPalette).
const rampOf = k => { const r = G.S.r[k]; if (r.o === 'N') return 'N';
  if (MODE.fac) return FAC_RAMP[(r.o === 'A' ? G.S.fac : r.fc) | 0] || 'A';
  return (r.o === 'A') === (MODE.id === 'pact') ? 'E' : 'A'; };
function syncPalette() {
  const me = MODE.me, key = MODE.id + (me ? me.n : ''); if (palFor === key) return; palFor = key; const s = MODE.id === 'pact';
  [[COL, '#2a63a4', '#9e3125', 'd'], [COL_HI, '#3d82cc', '#c64231', 'h'], [BADGE, '#4a90e2', '#e0513b', 'c']].forEach(([o, b, r, f]) => { o.A = me ? me[f] : s ? r : b; o.E = s ? b : r; });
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
const LAND = new Path2D(); for (const k in PATH) LAND.addPath(PATH[k]);
const hitCtx = document.createElement('canvas').getContext('2d');

// ---- camera ----
// The visible map band: the HUD and ticker cover the top, the bottom sheet the bottom (the UI sets these
// insets in screen px). p = the sheet's collapsed height, so the zoom limit stays put when the sheet opens.
const ins = { t: 0, b: 0, p: 0 };
const vh = () => Math.max(1, ch - ins.t - ins.b), cy = () => ins.t + vh() / 2; // band height, band centre (screen y)
export function setInsets(t, b, p = b) { ins.t = t; ins.b = b; ins.p = p; if (cw) clamp(); }
export const inBand = (k, m = 24) => { const [sx, sy] = toScreen(RG[k][1], RG[k][2]); return sx > m && sx < cw - m && sy > ins.t + m && sy < ch - ins.b - m; };
const zMin = () => Math.max(cw / W, (ch - ins.t - ins.p) / H); // the world always fills the band: no empty strips
const zMax = () => Math.max(zMin() * 12, 3);
function clamp() {
  cam.z = Math.max(zMin(), Math.min(zMax(), cam.z));
  const vw = cw / cam.z, top = ins.t / cam.z, vis = vh() / cam.z;
  cam.x = vw >= W ? (W - vw) / 2 : Math.max(0, Math.min(W - vw, cam.x));
  cam.y = vis >= H ? (H - vis) / 2 - top : Math.max(-top, Math.min(H - vis - top, cam.y));
}
export function zoomAt(sx, sy, f) { const wx = cam.x + sx / cam.z, wy = cam.y + sy / cam.z; cam.z *= f; clamp(); cam.x = wx - sx / cam.z; cam.y = wy - sy / cam.z; clamp(); }
export function fitKeys(keys, pad = 60) {
  const xs = keys.map(k => RG[k][1]), ys = keys.map(k => RG[k][2]);
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  cam.z = Math.min(cw / (x1 - x0), vh() / (y1 - y0)); clamp();
  cam.x = (x0 + x1) / 2 - cw / cam.z / 2; cam.y = (y0 + y1) / 2 - cy() / cam.z; clamp();
}
export function centerOn(k, z) { if (z) cam.z = z; clamp(); cam.x = RG[k][1] - cw / cam.z / 2; cam.y = RG[k][2] - cy() / cam.z; clamp(); }
// Smooth camera flight to a region (or world point); cb runs on arrival.
let fly = null;
export function flyTo(k, z, ms = 700, cb) {
  const x = typeof k === 'string' ? RG[k][1] : k[0], y = typeof k === 'string' ? RG[k][2] : k[1];
  fly = { x0: cam.x + cw / cam.z / 2, y0: cam.y + cy() / cam.z, z0: cam.z, x, y, z1: Math.max(zMin(), Math.min(zMax(), z || cam.z)), t0: performance.now(), ms, cb };
}
function stepFly(now) {
  if (!fly) return; const f = fly, s = Math.min(1, (now - f.t0) / f.ms), e = s < 0.5 ? 2 * s * s : 1 - (-2 * s + 2) ** 2 / 2;
  cam.z = f.z0 * (f.z1 / f.z0) ** e; cam.x = f.x0 + (f.x - f.x0) * e - cw / cam.z / 2; cam.y = f.y0 + (f.y - f.y0) * e - cy() / cam.z; clamp();
  if (s >= 1) { fly = null; if (f.cb) f.cb(); }
}
export const toScreen = (x, y) => [(x - cam.x) * cam.z, (y - cam.y) * cam.z];

function resize() {
  const r = wrap.getBoundingClientRect(), cxw = cam.x + cw / cam.z / 2, cyw = cam.y + cy() / cam.z, first = !cw;
  cw = r.width; ch = r.height; dpr = Math.min(2.5, devicePixelRatio || 1);
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  if (first) { fitKeys(MODE.view); if (HQ && !inBand(HQ, 80)) centerOn(HQ); } // the theatre does not fit a phone: start at HQ
  else { clamp(); cam.x = cxw - cw / cam.z / 2; cam.y = cyw - cy() / cam.z; clamp(); }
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
      if (!drag && Math.hypot(p[0] - sx0, p[1] - sy0) > (e.pointerType === 'touch' ? 12 : 7)) drag = true; // finger taps wobble: don't pan on them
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

// ---- static artwork (built once): ocean with coastal shelf glow, land relief/texture overlay ----
const CS = 1.5; let OCEAN = null, LANDFX = null, VIG = null, vigKey = '';
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function noise(w, h, amp, seed) { // black/white speckle with random alpha; upscaled smoothly it becomes soft mottling
  const c = mk(w, h), g = c.getContext('2d'), d = g.createImageData(w, h); let s = seed;
  for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = s / 2147483647; d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0.5 ? 255 : 0; d.data[i + 3] = Math.abs(v - 0.5) * 510 * amp; }
  g.putImageData(d, 0, 0); return c;
}
function buildArt() {
  OCEAN = mk(W * CS, H * CS); let g = OCEAN.getContext('2d'); g.setTransform(CS, 0, 0, CS, 0, 0); g.imageSmoothingQuality = 'high';
  let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0a2030'); gr.addColorStop(0.5, '#0f3247'); gr.addColorStop(1, '#081b29');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  gr = g.createRadialGradient(W / 2, H * 0.45, H * 0.1, W / 2, H * 0.45, W * 0.6); gr.addColorStop(0, 'rgba(46,122,160,.30)'); gr.addColorStop(0.6, 'rgba(20,60,90,0)'); gr.addColorStop(1, 'rgba(2,7,12,.72)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.drawImage(noise(48, 24, 0.20, 11), 0, 0, W, H); g.drawImage(noise(240, 120, 0.07, 5), 0, 0, W, H);
  for (const [blur, col] of [[34, 'rgba(52,150,190,.55)'], [10, 'rgba(130,215,235,.6)']]) {
    g.shadowColor = col; g.shadowBlur = blur * CS; g.fillStyle = '#123040';
    for (const k in PATH) g.fill(PATH[k], 'evenodd');
  }
  LANDFX = mk(W * CS, H * CS); g = LANDFX.getContext('2d'); g.setTransform(CS, 0, 0, CS, 0, 0); g.imageSmoothingQuality = 'high';
  g.drawImage(noise(40, 20, 0.24, 3), 0, 0, W, H); g.drawImage(noise(200, 100, 0.12, 9), 0, 0, W, H); g.drawImage(noise(1000, 501, 0.06, 21), 0, 0, W, H);
  gr = g.createLinearGradient(0, 0, W * 0.4, H); gr.addColorStop(0, 'rgba(255,255,255,.07)'); gr.addColorStop(1, 'rgba(0,0,0,.14)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#000'; g.fill(LAND, 'evenodd'); g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  for (const k in PATH) { // embossed rim: soft inner shadow, light from the top-left
    g.save(); g.clip(PATH[k], 'evenodd');
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8 * CS; g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1.5; g.stroke(PATH[k]);
    g.shadowColor = 'transparent'; g.shadowBlur = 0; g.lineWidth = 2.4;
    g.translate(1.3, 1.3); g.strokeStyle = 'rgba(255,255,255,.2)'; g.stroke(PATH[k]);
    g.translate(-2.6, -2.6); g.strokeStyle = 'rgba(0,0,0,.26)'; g.stroke(PATH[k]);
    g.restore();
  }
}
function vignette() {
  const key = cw + 'x' + ch; if (key === vigKey) return VIG; vigKey = key;
  const r = Math.hypot(cw, ch) / 2; VIG = cx.createRadialGradient(cw / 2, ch / 2, r * 0.45, cw / 2, ch / 2, r);
  VIG.addColorStop(0, 'rgba(0,0,0,0)'); VIG.addColorStop(1, 'rgba(0,4,8,.5)'); return VIG;
}
const rr = (x, y, w, h, r) => { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); };
const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
const FONT_N = '700 12px Oswald, Impact, sans-serif', FONT_S = '700 9.5px Oswald, Impact, sans-serif', FONT_L = '600 10.5px Oswald, Impact, sans-serif';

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
  if (TR.ready) { if (OCEAN) OCEAN = LANDFX = null; syncTerrain(rampOf); } else if (!OCEAN) buildArt();
  V.screen();
  cx.fillStyle = '#040b12'; cx.fillRect(0, 0, cw, ch);
  V.world();
  cx.drawImage(TR.ready ? TR.water : OCEAN, 0, 0, W, H);
  // graticule
  cx.strokeStyle = 'rgba(140,205,230,.075)'; cx.lineWidth = 1 / z; cx.beginPath();
  for (let x = 0; x <= W; x += W / 24) { cx.moveTo(x, 0); cx.lineTo(x, H); }
  for (let y = 0; y <= H; y += W / 24) { cx.moveTo(0, y); cx.lineTo(W, y); }
  cx.stroke();
  cx.lineJoin = 'round';
  // coast highlight (only the seaward half survives the fills)
  const pulse = 0.5 + 0.5 * Math.sin(t * 5), sel = G.sel && PATH[G.sel] ? G.sel : null;
  if (TR.ready) { // relief terrain; the selected region is lifted with a drop shadow and a light tint
    cx.drawImage(TR.land, 0, 0, W, H); cx.drawImage(TR.rim, 0, 0, W, H);
    if (sel) {
      cx.save(); cx.shadowColor = 'rgba(0,0,0,.75)'; cx.shadowBlur = 14 * dpr; cx.shadowOffsetY = 4 * dpr; cx.fillStyle = '#000'; cx.fill(PATH[sel], 'evenodd'); cx.restore();
      cx.save(); cx.clip(PATH[sel], 'evenodd'); cx.drawImage(TR.land, 0, 0, W, H); cx.drawImage(TR.rim, 0, 0, W, H); cx.fillStyle = 'rgba(255,255,255,.14)'; cx.fill(PATH[sel], 'evenodd'); cx.restore();
    }
  } else {
  cx.strokeStyle = 'rgba(160,225,240,.6)'; cx.lineWidth = 3.6 / z; cx.stroke(LAND);
  // regions
  for (const k in PATH) { if (k === sel) continue; cx.fillStyle = colOf(COL, k); cx.fill(PATH[k], 'evenodd'); }
  if (sel) { // lifted: drop shadow onto the neighbours
    cx.save(); cx.shadowColor = 'rgba(0,0,0,.7)'; cx.shadowBlur = 14 * dpr; cx.shadowOffsetY = 4 * dpr;
    cx.fillStyle = colOf(COL_HI, sel); cx.fill(PATH[sel], 'evenodd'); cx.restore();
  }
  cx.drawImage(LANDFX, 0, 0, W, H);
  }
  for (const k in PATH) if (busy(k)) { cx.fillStyle = `rgba(240,196,25,${0.08 + 0.14 * pulse})`; cx.fill(PATH[k], 'evenodd'); }
  cx.strokeStyle = 'rgba(6,10,10,.34)'; cx.lineWidth = 0.6 / z; cx.stroke(LINES);
  cx.strokeStyle = 'rgba(5,9,11,.88)'; cx.lineWidth = 1.15 / z; cx.stroke(LAND);
  if (sel) {
    cx.save(); cx.shadowColor = 'rgba(255,255,255,.95)'; cx.shadowBlur = (9 + 5 * pulse) * dpr;
    cx.strokeStyle = '#fff'; cx.lineWidth = 2.4 / z; cx.stroke(PATH[sel]); cx.restore();
  }
  // links and fronts
  cx.lineCap = 'round';
  for (const [a, b] of ED) {
    const oa = S.r[a].o, ob = S.r[b].o, fight = G.B.some(x => (x.from === a && x.to === b) || (x.from === b && x.to === a));
    const hostile = (oa === 'A' && ob === 'E') || (oa === 'E' && ob === 'A');
    if (isSea(a, b)) {
      const hot = fight || hostile;
      cx.setLineDash(hot ? [6 / z, 6 / z] : [1.5 / z, 5 / z]); cx.lineDashOffset = hot ? -t * 30 / z : 0;
      const curves = seaCurve(a, b), path = () => { for (const c of curves) { cx.beginPath(); cx.moveTo(c[0], c[1]); cx.quadraticCurveTo(c[2], c[3], c[4], c[5]); cx.stroke(); } };
      if (hot) { cx.strokeStyle = 'rgba(4,8,12,.55)'; cx.lineWidth = (fight ? 5.4 : 4.6) / z; path(); }
      cx.strokeStyle = fight ? '#ffd23a' : hostile ? '#ff6a4a' : 'rgba(180,225,240,.3)'; cx.lineWidth = (fight ? 3 : hostile ? 2.4 : 1.5) / z; path();
      cx.setLineDash([]);
    } else if (fight || hostile) {
      const p = borderOf(a, b); if (!p) continue;
      const c = fight ? '255,206,50' : '255,84,44';
      cx.strokeStyle = `rgba(${c},${0.16 + 0.1 * pulse})`; cx.lineWidth = (fight ? 17 : 13) / z; cx.stroke(p);
      cx.strokeStyle = `rgba(${c},.34)`; cx.lineWidth = (fight ? 9 : 7.5) / z; cx.stroke(p);
      cx.strokeStyle = 'rgba(24,6,2,.8)'; cx.lineWidth = 4.6 / z; cx.stroke(p);
      cx.setLineDash([8 / z, 6 / z]); cx.lineDashOffset = -t * (fight ? 60 : 24) / z;
      cx.strokeStyle = fight ? '#ffe26a' : '#ff7648'; cx.lineWidth = 2.8 / z; cx.stroke(p); cx.setLineDash([]);
    }
  }
  for (const fn of layers) { cx.save(); try { fn(cx, V); } catch (e) { console.error(e); } cx.restore(); V.world(); }
  // vignette, then badges and names (screen space)
  V.screen();
  cx.fillStyle = vignette(); cx.fillRect(0, 0, cw, ch);
  const showAll = z * 40 > 18, ls = 'letterSpacing' in cx;
  cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
  for (const k in RG) { // names first, so plates always sit on top
    const [name, x, y] = RG[k], [sx, sy] = toScreen(x, y);
    if (sx < -80 || sy < -40 || sx > cw + 80 || sy > ch + 40) continue;
    const isSel = k === G.sel, big = Math.sqrt(WORLD.regions[k].a) * z, h = big < 34 && !isSel ? 13 : 17, py = Math.round(sy - h / 2);
    const la = isSel ? 1 : showAll ? sat((big - 34) / 10) : sat((big - 62) / 14);
    if (la > 0.02) {
      const label = name.toUpperCase(), ly = py + h + 12;
      cx.globalAlpha = la; cx.font = FONT_L; if (ls) cx.letterSpacing = '1.2px';
      cx.lineWidth = 3.2; cx.strokeStyle = 'rgba(5,10,14,.92)'; cx.strokeText(label, sx, ly);
      cx.fillStyle = isSel ? '#fff' : '#dfe6e2'; cx.fillText(label, sx, ly);
      cx.globalAlpha = 1; if (ls) cx.letterSpacing = '0px';
    }
  }
  for (const k in RG) {
    const [name, x, y] = RG[k], r = S.r[k], [sx, sy] = toScreen(x, y);
    if (sx < -60 || sy < -40 || sx > cw + 60 || sy > ch + 40) continue;
    const isSel = k === G.sel, big = Math.sqrt(WORLD.regions[k].a) * z, small = big < 34 && !isSel, bt = busy(k), txt = '' + Math.round(r.p);
    cx.font = small ? FONT_S : FONT_N;
    const h = small ? 13 : 17, w = Math.max(small ? 19 : 25, cx.measureText(txt).width + (small ? 9 : 13)), px = Math.round(sx - w / 2), py = Math.round(sy - h / 2), rad = small ? 3 : 4;
    if (bt) { cx.strokeStyle = `rgba(240,196,25,${0.35 + 0.65 * pulse})`; cx.lineWidth = 2.5; rr(px - 4, py - 4, w + 8, h + 8, rad + 3); cx.stroke(); }
    // plate: shadow, dark casing with locator pin, side-colored face, gloss, type stripe
    cx.fillStyle = 'rgba(0,0,0,.4)'; rr(px - 1, py + 1, w + 2, h + 2, rad + 1); cx.fill();
    cx.fillStyle = isSel ? '#fff' : '#080d11';
    cx.beginPath(); cx.moveTo(sx - 4, py + h); cx.lineTo(sx, py + h + 4.5); cx.lineTo(sx + 4, py + h); cx.fill();
    rr(px - 1.5, py - 1.5, w + 3, h + 3, rad + 1.5); cx.fill();
    cx.fillStyle = colOf(BADGE, k); rr(px, py, w, h, rad); cx.fill();
    cx.save(); cx.clip();
    cx.fillStyle = 'rgba(255,255,255,.17)'; cx.fillRect(px, py, w, h * 0.46);
    cx.fillStyle = 'rgba(0,0,0,.2)'; cx.fillRect(px, py + h - 2.5, w, 2.5);
    cx.fillStyle = 'rgba(4,8,12,.42)'; cx.fillRect(px, py, small ? 2.5 : 3.5, h);
    cx.restore();
    cx.fillStyle = 'rgba(255,255,255,.85)'; cx.fillRect(px + (small ? 0.8 : 1.2), py + h / 2 - 1.5, small ? 1 : 1.2, 3);
    cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fillText(txt, sx + (small ? 1 : 1.5), sy + 1.5);
    cx.fillStyle = '#fff'; cx.fillText(txt, sx + (small ? 1 : 1.5), sy + 0.5);
    if (k === HQ) hqMark(sx, py - 10); else if (k === CAPITAL) flagMark(sx, py - 10, colOf(BADGE, k));
    if (SPC[k]) spMark(px + w + (small ? 7 : 9), sy, SPC[k], small ? 0.8 : 1);
  }
  for (const fn of screenLayers) { cx.save(); try { fn(cx, V); } catch (e) { console.error(e); } cx.restore(); }
}
// Key region marker beside the badge: oil drop, factory, or soldier, gold on a dark disc.
function spMark(x, y, t, s) {
  cx.save(); cx.translate(x, y); cx.scale(s, s);
  cx.fillStyle = 'rgba(0,0,0,.45)'; cx.beginPath(); cx.arc(0, 1, 7.5, 0, 7); cx.fill();
  cx.fillStyle = '#0a1016'; cx.strokeStyle = '#f0c419'; cx.lineWidth = 1.2; cx.beginPath(); cx.arc(0, 0, 6.6, 0, 7); cx.fill(); cx.stroke();
  cx.fillStyle = '#f0c419'; cx.beginPath();
  if (t === 'oil') { cx.moveTo(0, -4.2); cx.bezierCurveTo(1.5, -1.6, 3, 0, 3, 1.4); cx.arc(0, 1.4, 3, 0, Math.PI); cx.bezierCurveTo(-3, 0, -1.5, -1.6, 0, -4.2); }
  else if (t === 'ind') { cx.moveTo(-4, 3.5); cx.lineTo(-4, -0.5); cx.lineTo(-1.5, 1); cx.lineTo(-1.5, -0.5); cx.lineTo(1, 1); cx.lineTo(1, -3.8); cx.lineTo(3.8, -3.8); cx.lineTo(3.8, 3.5); cx.closePath(); }
  else { cx.arc(0, -2.2, 1.9, 0, 7); cx.moveTo(-3.3, 4); cx.quadraticCurveTo(-3.3, -0.4, 0, -0.4); cx.quadraticCurveTo(3.3, -0.4, 3.3, 4); cx.closePath(); }
  cx.fill(); cx.restore();
}
function roundel(x, y, ring) {
  cx.fillStyle = 'rgba(0,0,0,.4)'; cx.beginPath(); cx.arc(x, y + 1, 8.6, 0, 7); cx.fill();
  cx.fillStyle = '#0a1016'; cx.strokeStyle = ring; cx.lineWidth = 1.4; cx.beginPath(); cx.arc(x, y, 7.6, 0, 7); cx.fill(); cx.stroke();
}
function hqMark(x, y) { // command star
  roundel(x, y, '#f0c419'); cx.fillStyle = '#ffd53d'; cx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.3 : 5.6; cx.lineTo(x + Math.cos(a) * r, y + 0.3 + Math.sin(a) * r); }
  cx.closePath(); cx.fill();
}
function flagMark(x, y, c) { // enemy capital flag
  roundel(x, y, '#ffb0a3');
  cx.fillStyle = c; cx.strokeStyle = '#fff'; cx.lineWidth = 0.8; cx.beginPath();
  cx.moveTo(x - 2.6, y - 4.4); cx.quadraticCurveTo(x + 0.4, y - 5.6, x + 4.6, y - 3.6); cx.lineTo(x + 3.2, y - 1.6); cx.lineTo(x + 4.6, y + 0.4); cx.quadraticCurveTo(x + 0.4, y - 1.4, x - 2.6, y - 0.2);
  cx.closePath(); cx.fill(); cx.stroke();
  cx.strokeStyle = '#fff'; cx.lineWidth = 1.3; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(x - 2.8, y - 4.6); cx.lineTo(x - 2.8, y + 4.6); cx.stroke();
}

export function initMap(canvas) {
  cv = canvas; wrap = canvas.parentElement; cx = cv.getContext('2d');
  resize(); new ResizeObserver(resize).observe(wrap);
  input(); requestAnimationFrame(frame); loadTerrain(WORLD, PATH);
}

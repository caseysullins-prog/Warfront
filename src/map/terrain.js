// Shaded-relief terrain: art/map/water.webp under everything, land = shadow.webp (a grayscale index)
// recoloured through the owner's palette ramp and clipped to each region path. Cached in one land canvas;
// a region is repainted only when its ramp changes. If the art can't load or be read (file://), TR.ready
// stays false and the map keeps its flat colours.
const RAMPS = { // rows of intensity, r, g, b (from the art pack's map/palettes/*.ramp)
  A: [0, 8, 30, 57, 57, 15, 52, 94, 90, 27, 80, 140, 119, 45, 110, 186, 146, 69, 138, 205, 190, 121, 182, 231, 255, 189, 226, 255],
  E: [0, 67, 19, 19, 57, 98, 34, 27, 90, 149, 46, 34, 119, 187, 63, 43, 146, 218, 86, 52, 190, 239, 144, 99, 255, 247, 206, 154],
  F: [0, 58, 30, 24, 57, 81, 38, 27, 90, 111, 52, 40, 119, 138, 69, 51, 146, 185, 102, 68, 190, 209, 137, 93, 255, 240, 200, 156],
  N: [0, 40, 43, 33, 57, 54, 66, 44, 90, 82, 95, 60, 119, 129, 123, 78, 146, 184, 160, 112, 190, 201, 179, 136, 255, 241, 229, 192],
  O: [0, 72, 28, 14, 57, 102, 47, 21, 90, 141, 70, 24, 119, 170, 90, 36, 146, 210, 139, 57, 190, 245, 173, 87, 255, 255, 225, 162],
  P: [0, 36, 24, 55, 57, 57, 30, 92, 90, 76, 49, 131, 119, 108, 79, 164, 146, 146, 115, 202, 190, 179, 143, 218, 255, 228, 204, 253],
  T: [0, 8, 36, 37, 57, 13, 65, 64, 90, 24, 93, 89, 119, 35, 120, 111, 146, 59, 179, 166, 190, 108, 204, 183, 255, 200, 243, 220],
  Y: [0, 56, 49, 17, 57, 86, 72, 17, 90, 119, 100, 17, 119, 150, 130, 35, 146, 194, 166, 69, 190, 228, 196, 105, 255, 243, 222, 160],
};
export const FAC_RAMP = 'EAPOYTF'; // World Conquest faction index (FACTIONS order) -> ramp
const LUT = {};
for (const k in RAMPS) {
  const r = RAMPS[k], t = LUT[k] = new Uint32Array(256);
  for (let i = 0, j = 0; i < 256; i++) {
    while (r[j + 4] < i) j += 4;
    const f = (i - r[j]) / (r[j + 4] - r[j] || 1), c = n => Math.round(r[j + n] + (r[j + 4 + n] - r[j + n]) * f);
    t[i] = (255 << 24 | c(3) << 16 | c(2) << 8 | c(1)) >>> 0; // little-endian RGBA
  }
}
export const TR = { ready: false, water: null, land: null, rim: null };
// Painting is done on the CPU into LAND (a copy of the land canvas) and pushed with putImageData: Safari defers
// canvas-to-canvas draws and ignores the clip for clearRect, which garbled regions when many repainted at once.
let SH = null, LAND = null, MASK = null, sw = 0, sh = 0, s = 1, W = 1, PATHS = null;
const BOX = {}, drawn = {};
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export async function loadTerrain(world, paths, base = 'art/map/') {
  try {
    PATHS = paths; W = world.w;
    for (const k in world.regions) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const poly of world.regions[k].p) for (const ring of poly) for (let i = 0; i < ring.length; i += 2) {
        x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1]);
      }
      BOX[k] = [x0, y0, x1, y1];
    }
    const [water, shade] = await Promise.all([load(base + 'water.webp'), load(base + 'shadow.webp')]);
    sw = shade.width; sh = shade.height; s = sw / W;
    let c = canvas(sw, sh); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(shade, 0, 0);
    const d = g.getImageData(0, 0, sw, sh).data; SH = new Uint8Array(sw * sh);
    for (let i = 0; i < SH.length; i++) SH[i] = d[i * 4];
    c.width = c.height = 1; c = null;
    LAND = new Uint8ClampedArray(sw * sh * 4); MASK = canvas(1, 1);
    TR.land = canvas(sw, sh);
    // embossed rims (ownership never changes them): soft inner shadow, light from the top-left. World-size canvas.
    TR.rim = canvas(world.w, world.h); const r = TR.rim.getContext('2d'); r.lineJoin = 'round';
    for (const k in paths) {
      const P = paths[k]; r.save(); r.clip(P, 'evenodd');
      r.shadowColor = 'rgba(0,0,0,.55)'; r.shadowBlur = 6; r.strokeStyle = 'rgba(0,0,0,.35)'; r.lineWidth = 1.5; r.stroke(P);
      r.shadowColor = 'transparent'; r.shadowBlur = 0; r.lineWidth = 2;
      r.translate(1, 1); r.strokeStyle = 'rgba(255,255,255,.15)'; r.stroke(P);
      r.translate(-2, -2); r.strokeStyle = 'rgba(0,0,0,.2)'; r.stroke(P);
      r.restore();
    }
    TR.water = water; TR.ready = true;
  } catch (e) { console.warn('terrain art unavailable, using flat colours', e); }
}

function paint(k, L) {
  const b = BOX[k], lut = LUT[L];
  const px = Math.max(0, Math.floor(b[0] * s) - 2), py = Math.max(0, Math.floor(b[1] * s) - 2);
  const w = Math.min(sw, Math.ceil(b[2] * s) + 2) - px, h = Math.min(sh, Math.ceil(b[3] * s) + 2) - py;
  if (w <= 0 || h <= 0) return;
  MASK.width = w; MASK.height = h; // also clears it
  const mg = MASK.getContext('2d', { willReadFrequently: true });
  mg.setTransform(s, 0, 0, s, -px, -py); mg.fillStyle = '#fff'; mg.fill(PATHS[k], 'evenodd');
  const m = mg.getImageData(0, 0, w, h).data, out = new ImageData(w, h), o = out.data;
  for (let y = 0; y < h; y++) {
    const row = (py + y) * sw + px;
    for (let x = 0; x < w; x++) {
      const i = row + x, j = i * 4, q = (y * w + x) * 4, a = m[q + 3];
      if (a) {
        const c = lut[SH[i]];
        if (a === 255 || !LAND[j + 3]) { LAND[j] = c & 255; LAND[j + 1] = c >> 8 & 255; LAND[j + 2] = c >> 16 & 255; LAND[j + 3] = Math.max(a, LAND[j + 3]); }
        else { const f = a / 255, e = 1 - f; // anti-aliased edge: blend over what the neighbour left
          LAND[j] = (c & 255) * f + LAND[j] * e; LAND[j + 1] = (c >> 8 & 255) * f + LAND[j + 1] * e;
          LAND[j + 2] = (c >> 16 & 255) * f + LAND[j + 2] * e; LAND[j + 3] = Math.max(LAND[j + 3], a); }
      }
      o[q] = LAND[j]; o[q + 1] = LAND[j + 1]; o[q + 2] = LAND[j + 2]; o[q + 3] = LAND[j + 3];
    }
  }
  TR.land.getContext('2d').putImageData(out, px, py);
}
// Called every frame: repaint regions whose ramp letter changed (ownership, mode or faction switch).
export function syncTerrain(rampOf) {
  for (const k in PATHS) { const L = rampOf(k); if (drawn[k] !== L) { paint(k, L); drawn[k] = L; } }
}

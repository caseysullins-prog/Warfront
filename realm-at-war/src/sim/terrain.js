// Battlefield terrain: a seeded height field plus forest patches.
// Pure functions only, shared by the simulation (height bonus, slowdown) and the renderer.
import { makeRng } from './rng.js';

export const HALF = 500; // terrain is 1000 m square
export const PLAY = 420; // units that pass this line have left the field

export function makeTerrain(seed, opts = {}) {
  const R = makeRng((seed ^ 0x9e3779b9) >>> 0);
  const N = 64;
  const vals = new Float32Array(N * N);
  for (let i = 0; i < vals.length; i++) vals[i] = R();

  function noise(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    const xf = x - xi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    const a = vals[(xi & 63) + (zi & 63) * N];
    const b = vals[((xi + 1) & 63) + (zi & 63) * N];
    const c = vals[(xi & 63) + ((zi + 1) & 63) * N];
    const d = vals[((xi + 1) & 63) + ((zi + 1) & 63) * N];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  // A few broad hills give the field high ground to fight over.
  const hills = [];
  const nh = 2 + Math.floor(R() * 3);
  for (let i = 0; i < nh; i++) {
    hills.push({ x: (R() - 0.5) * 640, z: (R() - 0.5) * 560, r: 60 + R() * 90, h: 6 + R() * 14 });
  }
  const forests = [];
  for (let tries = 0; forests.length < (opts.forests ?? 6) && tries < 200; tries++) {
    const f = { x: (R() - 0.5) * 760, z: (R() - 0.5) * 600, r: 18 + R() * 30 };
    if (Math.abs(f.x) < 230 && Math.abs(Math.abs(f.z) - 220) < 90) continue; // keep deployment lines clear
    if (forests.some((g) => Math.hypot(g.x - f.x, g.z - f.z) < g.r + f.r + 20)) continue;
    forests.push(f);
  }

  function height(x, z) {
    let h = 9 * noise(x / 170 + 3.1, z / 170 + 7.7) + 3 * noise(x / 55 + 11, z / 55 + 5) + 0.8 * noise(x / 18, z / 18);
    for (const k of hills) {
      const d2 = ((x - k.x) ** 2 + (z - k.z) ** 2) / (k.r * k.r);
      h += k.h * Math.exp(-d2);
    }
    // the edge of the map rises into a rim so the horizon reads well
    const e = Math.max(Math.abs(x), Math.abs(z));
    if (e > PLAY) h += ((e - PLAY) / 20) ** 2;
    return h;
  }

  function forestAt(x, z) {
    for (const f of forests) if ((x - f.x) ** 2 + (z - f.z) ** 2 < f.r * f.r) return true;
    return false;
  }

  return { seed, height, forests, forestAt, hills };
}

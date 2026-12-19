// Formation helpers shared by the player's touch controls and the AI.
// A unit's anchor (x, z) is the centre of its FRONT rank; a is its facing angle.
// Forward = (sin a, cos a), right = (cos a, -sin a).
import { clamp } from './rng.js';

export const fwd = (a) => [Math.sin(a), Math.cos(a)];
export const right = (a) => [Math.cos(a), -Math.sin(a)];

export function spacingOf(u) {
  const T = u.T;
  return T.spacing * (u.stance === 'loose' ? 1.8 : u.stance === 'brace' ? 0.9 : 1);
}
export function rankGap(u) {
  return spacingOf(u) * (u.T.cls === 'cav' ? 1.6 : 1.05);
}
export function depthOf(u, files = u.files) {
  return Math.ceil(u.alive / Math.max(1, files)) * rankGap(u);
}
export function widthOf(u, files = u.files) {
  return Math.min(files, u.alive) * spacingOf(u);
}

const kindOf = (u) => (u.T.role === 'general' ? 'gen' : u.T.cls === 'cav' ? 'cav' : u.T.role === 'ranged' ? 'ranged' : 'front');

// Units laid along a line from A to B (the front edge). hint is a vector the line should face toward.
// Melee in front, missiles behind, horse on the flanks, the lord behind the centre.
export function lineLayout(units, A, B, hint, gap = 3) {
  let dx = B.x - A.x, dz = B.z - A.z;
  let len = Math.hypot(dx, dz);
  let a;
  if (len < 0.5) {
    a = Math.atan2(hint[0], hint[1]);
  } else {
    const p = [dz / len, -dx / len];
    a = p[0] * hint[0] + p[1] * hint[1] >= 0 ? Math.atan2(p[0], p[1]) : Math.atan2(-p[0], -p[1]);
  }
  const M = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
  const [fx, fz] = fwd(a), [rx, rz] = right(a);
  const at = (lat, back) => ({ x: M.x + rx * lat - fx * back, z: M.z + rz * lat - fz * back });

  const groups = { front: [], ranged: [], cav: [], gen: [] };
  for (const u of units) groups[kindOf(u)].push(u);
  if (!groups.front.length) { groups.front = groups.ranged; groups.ranged = []; }
  if (!groups.front.length && groups.cav.length) { groups.front = groups.cav; groups.cav = []; }
  if (!groups.front.length) { groups.front = groups.gen; groups.gen = []; }

  const out = [];
  // a row spread across the line; too short a line falls back to each unit's default width
  const row = (list, back) => {
    if (!list.length) return 0;
    const minW = list.reduce((s, u) => s + widthOf(u, u.T.files), 0) + gap * (list.length - 1);
    const span = Math.max(len, list.length === 1 && len > 4 ? 0 : minW);
    const totalMen = list.reduce((s, u) => s + u.alive * spacingOf(u), 0);
    let cursor = -span / 2, maxDepth = 0;
    for (const u of list) {
      const w = (span - gap * (list.length - 1)) * (u.alive * spacingOf(u)) / totalMen;
      const files = clamp(Math.round(w / spacingOf(u)), Math.min(u.alive, u.T.cls === 'cav' ? 4 : 6), u.alive);
      const real = files * spacingOf(u);
      const p = at(cursor + w / 2, back);
      out.push({ id: u.id, x: p.x, z: p.z, a, files });
      maxDepth = Math.max(maxDepth, depthOf(u, files));
      cursor += w + gap;
      void real;
    }
    return { span, maxDepth };
  };
  const f = row(groups.front, 0);
  let back = f.maxDepth + 8;
  const r = row(groups.ranged, back);
  if (r) back += r.maxDepth + 8;
  // cavalry on the flanks, alternating left and right
  let left = -f.span / 2 - gap, rightEdge = f.span / 2 + gap;
  groups.cav.forEach((u, i) => {
    const w = widthOf(u, u.T.files);
    if (i % 2 === 0) { const p = at(left - w / 2, 0); out.push({ id: u.id, x: p.x, z: p.z, a, files: u.T.files }); left -= w + gap * 2; }
    else { const p = at(rightEdge + w / 2, 0); out.push({ id: u.id, x: p.x, z: p.z, a, files: u.T.files }); rightEdge += w + gap * 2; }
  });
  groups.gen.forEach((u, i) => {
    const p = at(i * 25, back + 4);
    out.push({ id: u.id, x: p.x, z: p.z, a, files: u.T.files });
  });
  return out;
}

// Move a group to a point keeping its shape, turned to face the direction of travel.
export function groupLayout(units, dest, facing = null) {
  if (!units.length) return [];
  let cx = 0, cz = 0, sx = 0, sz = 0;
  for (const u of units) { cx += u.x; cz += u.z; sx += Math.sin(u.a); sz += Math.cos(u.a); }
  cx /= units.length; cz /= units.length;
  const a0 = Math.atan2(sx, sz);
  let a1 = facing;
  if (a1 == null) a1 = Math.hypot(dest.x - cx, dest.z - cz) > 15 ? Math.atan2(dest.x - cx, dest.z - cz) : a0;
  const d = a1 - a0, c = Math.cos(d), s = Math.sin(d);
  return units.map((u) => {
    const ox = u.x - cx, oz = u.z - cz;
    // rotate offset by d around Y (same convention as fwd/right)
    const nx = ox * c + oz * s, nz = -ox * s + oz * c;
    return { id: u.id, x: dest.x + nx, z: dest.z + nz, a: u.a + d, files: u.files };
  });
}

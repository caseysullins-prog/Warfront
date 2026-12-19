// Low-poly soldier, horse, weapon and tree models, built from primitives so the game ships no model files.
// Each model is in soldier-local space: standing at the origin, facing +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function part(geo, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 } = {}) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  geo.deleteAttribute('uv');
  geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz);
  geo.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r1, r2, h, s = 6) => new THREE.CylinderGeometry(r1, r2, h, s);

export function bodyGeo() {
  return mergeGeometries([
    part(box(0.15, 0.78, 0.2), '#5a4a3a', { x: -0.1, y: 0.39 }),
    part(box(0.15, 0.78, 0.2), '#5a4a3a', { x: 0.1, y: 0.39 }),
    part(cyl(0.2, 0.29, 0.42, 7), '#ffffff', { y: 0.92 }), // skirt of the tunic
    part(box(0.46, 0.5, 0.28), '#ffffff', { y: 1.3 }),
    part(box(0.13, 0.5, 0.14), '#e8e8e8', { x: -0.29, y: 1.27 }),
    part(box(0.13, 0.5, 0.14), '#e8e8e8', { x: 0.29, y: 1.27 }),
    part(box(0.48, 0.06, 0.3), '#3b2e22', { y: 1.07 }), // belt
  ]);
}
export function headGeo() {
  return mergeGeometries([
    part(new THREE.SphereGeometry(0.15, 7, 5), '#d9a982', { y: 1.7 }),
    part(new THREE.ConeGeometry(0.17, 0.26, 7), '#9aa0a8', { y: 1.86 }), // conical helm
    part(box(0.03, 0.14, 0.04), '#9aa0a8', { y: 1.69, z: 0.15 }), // nasal
  ]);
}
export function shieldGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.62);
  s.quadraticCurveTo(0.3, -0.15, 0.27, 0.2);
  s.quadraticCurveTo(0.2, 0.3, 0, 0.32);
  s.quadraticCurveTo(-0.2, 0.3, -0.27, 0.2);
  s.quadraticCurveTo(-0.3, -0.15, 0, -0.62);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false, curveSegments: 3 });
  return mergeGeometries([
    part(g, '#ffffff', { x: -0.36, y: 1.12, z: 0.18 }),
    part(box(0.05, 0.9, 0.02), '#c7a24a', { x: -0.36, y: 1.0, z: 0.23 }), // painted stripe
  ]);
}
// Weapons are built with the grip at the origin; the renderer places the hand and swings them.
export function weaponGeo(kind) {
  switch (kind) {
    case 'spear': return mergeGeometries([part(cyl(0.022, 0.022, 3.0, 5), '#7a5a36', { y: 0.7 }), part(new THREE.ConeGeometry(0.05, 0.26, 5), '#b8bec6', { y: 2.33 })]);
    case 'lance': return mergeGeometries([part(cyl(0.03, 0.025, 3.7, 5), '#c9b28a', { y: 1.1 }), part(new THREE.ConeGeometry(0.05, 0.25, 5), '#b8bec6', { y: 3.05 }), part(box(0.22, 0.14, 0.01), '#ffffff', { y: 2.7, x: 0.12 })]);
    case 'sword': return mergeGeometries([part(box(0.055, 0.85, 0.02), '#c9ced6', { y: 0.5 }), part(box(0.24, 0.04, 0.04), '#6a5030', { y: 0.07 }), part(box(0.04, 0.14, 0.04), '#3b2e22', { y: -0.03 })]);
    case 'axe': return mergeGeometries([part(cyl(0.025, 0.025, 1.1, 5), '#7a5a36', { y: 0.4 }), part(box(0.03, 0.26, 0.2), '#b8bec6', { y: 0.85, z: 0.1 })]);
    case 'bow': {
      const t = new THREE.TorusGeometry(0.62, 0.018, 4, 10, Math.PI * 0.75);
      return mergeGeometries([part(t, '#6b4a2a', { rz: Math.PI / 2 - Math.PI * 0.375, ry: Math.PI / 2 }), part(box(0.01, 1.1, 0.01), '#ddd6c4', { z: 0 })]);
    }
    case 'crossbow': return mergeGeometries([part(box(0.07, 0.07, 0.72), '#6b4a2a', { z: 0.2 }), part(box(0.68, 0.04, 0.05), '#555a60', { z: 0.52 })]);
  }
}
export function horseGeo() {
  return mergeGeometries([
    part(box(0.62, 0.7, 1.75), '#ffffff', { y: 1.38 }),
    part(box(0.32, 0.75, 0.38), '#ffffff', { y: 1.8, z: 0.95, rx: -0.55 }),
    part(box(0.26, 0.28, 0.62), '#ffffff', { y: 2.12, z: 1.28, rx: 0.35 }),
    part(box(0.13, 1.05, 0.15), '#3a2c20', { x: -0.22, y: 0.52, z: 0.68 }),
    part(box(0.13, 1.05, 0.15), '#3a2c20', { x: 0.22, y: 0.52, z: 0.68 }),
    part(box(0.13, 1.05, 0.15), '#3a2c20', { x: -0.22, y: 0.52, z: -0.68 }),
    part(box(0.13, 1.05, 0.15), '#3a2c20', { x: 0.22, y: 0.52, z: -0.68 }),
    part(box(0.12, 0.6, 0.12), '#2a2018', { y: 1.25, z: -0.95, rx: 0.4 }),
    part(box(0.66, 0.08, 0.5), '#5b3b22', { y: 1.76, z: -0.1 }), // saddle
  ]);
}
export function treeGeo() {
  return mergeGeometries([
    part(cyl(0.18, 0.28, 2.4, 5), '#5a4330', { y: 1.2 }),
    part(new THREE.ConeGeometry(2.0, 4.4, 6), '#ffffff', { y: 4.4 }),
    part(new THREE.ConeGeometry(1.5, 3.4, 6), '#e6e6e6', { y: 6.3 }),
  ]);
}
export function bushGeo() {
  return mergeGeometries([
    part(cyl(0.2, 0.3, 2.6, 5), '#5a4330', { y: 1.3 }),
    part(new THREE.IcosahedronGeometry(2.3, 0), '#ffffff', { y: 4.2 }),
  ]);
}
export function arrowGeo() {
  return mergeGeometries([part(box(0.03, 0.03, 0.9), '#5a4632'), part(box(0.1, 0.005, 0.16), '#e8e2d4', { z: -0.38 })]);
}

// ---------- sieges ----------
// A part placed by a full matrix (for ramps, ladders and other leaning pieces).
function partM(geo, color, m) {
  geo = part(geo, color);
  geo.applyMatrix4(m);
  return geo;
}
const prism = (w, h, d) => {
  // a gable roof: triangle across x, ridge along z, base at y = 0
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
};
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

// Everything that does not move in a settlement, merged into one mesh: walls, towers, gatehouses, stairs, houses.
export function settlementGeo(g, T, W) {
  const parts = [];
  const h0 = T.h0;
  const stone = W && W.stone;
  const wallCol = g.walls === 3 ? '#b1a993' : '#a49d8b';
  const loopPt = (p) => {
    const W2 = g.hw * 2, D2 = g.hd * 2, L = 2 * W2 + 2 * D2;
    p = ((p % L) + L) % L;
    const E = [
      [g.cx - g.hw, g.cz - g.hd, 1, 0, 0, -1, 0], [g.cx + g.hw, g.cz - g.hd, 0, 1, 1, 0, W2],
      [g.cx + g.hw, g.cz + g.hd, -1, 0, 0, 1, W2 + D2], [g.cx - g.hw, g.cz + g.hd, 0, -1, -1, 0, 2 * W2 + D2]];
    const e = p < W2 ? 0 : p < W2 + D2 ? 1 : p < 2 * W2 + D2 ? 2 : 3;
    const [sx, sz, dx, dz, nx, nz, P] = E[e];
    return [sx + dx * (p - P), sz + dz * (p - P), nx, nz, dx, dz];
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  // a box of size (len along the tangent, height, depth along the normal) at loop point, offset outward by lat
  const along = (x, z, tx, tz, len, y0, y1, dep, lat, nx, nz, col) => {
    const ry = Math.atan2(tx, tz) - Math.PI / 2;
    parts.push(part(box(len, y1 - y0, dep), col, { x: x + nx * lat, y: (y0 + y1) / 2, z: z + nz * lat, ry }));
  };
  if (g.walls) {
    const t = g.thick, walk = g.walk, top = g.top;
    const W2 = g.hw * 2, D2 = g.hd * 2;
    const Ps = [0, W2, W2 + D2, 2 * W2 + D2], lens = [W2, D2, W2, D2];
    for (let e = 0; e < 4; e++) {
      // stretches of wall between gates
      const cuts = g.gates.filter((G) => G.p > Ps[e] && G.p < Ps[e] + lens[e]).map((G) => [G.p - G.w / 2, G.p + G.w / 2]).sort((a, b) => a[0] - b[0]);
      const spans = [];
      let cur = Ps[e] - t / 2;
      for (const [a, b] of cuts) { spans.push([cur, a]); cur = b; }
      spans.push([cur, Ps[e] + lens[e] + t / 2]);
      for (const [a, b] of spans) {
        const len = b - a;
        if (len < 0.1) continue;
        const mid = (a + b) / 2;
        const [x, z, nx, nz, tx, tz] = loopPt(Math.min(Math.max(mid, Ps[e] + 0.01), Ps[e] + lens[e] - 0.01));
        // shift the corner overlap
        const shift = mid - Math.min(Math.max(mid, Ps[e] + 0.01), Ps[e] + lens[e] - 0.01);
        const cx = x + tx * shift, cz = z + tz * shift;
        if (stone) {
          along(cx, cz, tx, tz, len, h0 - 0.8, walk + h0, t, 0, nx, nz, shade(wallCol, 0.92 + ((e * 7 + Math.round(a)) % 5) * 0.03));
          along(cx, cz, tx, tz, len, walk + h0, walk + h0 + 0.75, 0.5, t / 2 - 0.25, nx, nz, wallCol);
          along(cx, cz, tx, tz, len, walk + h0, walk + h0 + 0.35, 0.35, -t / 2 + 0.18, nx, nz, shade(wallCol, 0.9));
          for (let k = 0.6; k < len - 0.6; k += 1.8) {
            const px = cx + tx * (k - len / 2), pz = cz + tz * (k - len / 2);
            along(px, pz, tx, tz, 0.9, walk + h0 + 0.75, top + h0, 0.5, t / 2 - 0.25, nx, nz, wallCol);
          }
        } else {
          along(cx, cz, tx, tz, len, h0 - 0.8, walk + h0, t, 0, nx, nz, '#6f5b3d');
          for (let k = 0.3; k < len; k += 0.62) {
            const px = cx + tx * (k - len / 2) + nx * (t / 2 - 0.2), pz = cz + tz * (k - len / 2) + nz * (t / 2 - 0.2);
            const hh = top + 0.3 + ((Math.round(k * 10) * 7) % 5) * 0.12;
            parts.push(part(new THREE.CylinderGeometry(0.27, 0.3, hh, 5, 1, true), '#8a6a44', { x: px, y: h0 - 0.4 + hh / 2, z: pz }));
            parts.push(part(new THREE.ConeGeometry(0.27, 0.6, 5, 1, true), '#7a5c3a', { x: px, y: h0 - 0.4 + hh + 0.3, z: pz }));
          }
        }
      }
    }
    // gatehouses: the walk continues over the gate
    for (const G of g.gates) {
      const lintel = stone ? 2.2 : 1.0;
      along(G.x, G.z, G.tx, G.tz, G.w + 0.4, walk + h0 - lintel, walk + h0, t, 0, G.nx, G.nz, stone ? shade(wallCol, 0.85) : '#5d4a32');
      if (stone) {
        along(G.x, G.z, G.tx, G.tz, G.w + 0.4, walk + h0, walk + h0 + 0.75, 0.5, t / 2 - 0.25, G.nx, G.nz, wallCol);
        for (let k = -G.w / 2 + 0.6; k < G.w / 2; k += 1.8) along(G.x + G.tx * k, G.z + G.tz * k, G.tx, G.tz, 0.9, walk + h0 + 0.75, top + h0, 0.5, t / 2 - 0.25, G.nx, G.nz, wallCol);
      }
    }
    // towers
    for (const Tw of g.towers) {
      const s = Tw.s, h = Tw.h + h0;
      if (stone) {
        const col = shade(wallCol, 1.04);
        parts.push(part(box(s, h - h0 + 0.8, s), col, { x: Tw.x, y: (h + h0 - 0.8) / 2, z: Tw.z }));
        for (let k = 0; k < 4; k++) {
          for (let m = -s / 2 + 0.5; m < s / 2 - 0.3; m += 1.6) {
            const [ox, oz] = k === 0 ? [m, -s / 2 + 0.25] : k === 1 ? [s / 2 - 0.25, m] : k === 2 ? [-m, s / 2 - 0.25] : [-s / 2 + 0.25, -m];
            parts.push(part(box(0.8, 1.0, 0.8), col, { x: Tw.x + ox, y: h + 0.5, z: Tw.z + oz }));
          }
        }
        // arrow slits
        const [, , nx, nz] = loopPt(Tw.p);
        for (let y = h0 + 3; y < h - 2; y += 3.2) parts.push(part(box(0.25, 1.1, 0.25), '#2a2622', { x: Tw.x + nx * (s / 2 + 0.02), y, z: Tw.z + nz * (s / 2 + 0.02) }));
      } else {
        parts.push(part(box(s, h - h0 + 0.8, s), '#7d6040', { x: Tw.x, y: (h + h0 - 0.8) / 2, z: Tw.z }));
        parts.push(part(new THREE.ConeGeometry(s * 0.8, 2.6, 4), '#6b4a2c', { x: Tw.x, y: h + 1.3, z: Tw.z, ry: Math.PI / 4 }));
      }
    }
    // stairs: a ramp along the inside of the wall
    for (const X of g.xp) {
      if (X.k !== 'stair') continue;
      const gx = (X.g[0][0] + X.g[1][0]) / 2, gz = (X.g[0][1] + X.g[1][1]) / 2;
      const [x, z, nx, nz, tx, tz] = loopPt(X.p);
      const ix = x - nx * (t / 2 + 0.7), iz = z - nz * (t / 2 + 0.7);
      const a = new THREE.Vector3(gx - tx * 3, h0, gz - tz * 3), b = new THREE.Vector3(ix + tx * 2, h0 + walk, iz + tz * 2);
      const len = a.distanceTo(b);
      v.copy(b).sub(a).normalize();
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v);
      m4.compose(a.clone().add(b).multiplyScalar(0.5), q, sc);
      parts.push(partM(box(1.8, 0.5, len), stone ? shade(wallCol, 0.8) : '#5d4a32', m4));
    }
  }
  // the plaza and the great buildings
  const P = g.plaza;
  parts.push(part(new THREE.CircleGeometry(P.r, 28), '#9b9384', { x: P.x, y: h0 + 0.26, z: P.z, rx: -Math.PI / 2 }));
  parts.push(part(cyl(0.8, 1.1, 1.2, 8), '#8c8475', { x: P.x, y: h0 + 0.6, z: P.z }));
  const walls = ['#d9cdb2', '#cbb994', '#e3dccb', '#b7a585', '#d2c4a4', '#a89a83'];
  const roofs = ['#9b4b30', '#a8874f', '#7d3d2a', '#b39758', '#5e5a60', '#8f4a33'];
  for (const B of g.bld) {
    const ry = B.rot ? Math.PI / 2 : 0;
    const y0 = h0 - 0.4;
    if (B.k === 'house') {
      parts.push(part(box(B.w, B.h + 0.4, B.d), walls[B.c % 6], { x: B.x, y: y0 + (B.h + 0.4) / 2, z: B.z, ry }));
      parts.push(part(prism(B.w + 0.6, B.w * 0.45, B.d + 0.4), roofs[B.c % 6], { x: B.x, y: y0 + B.h + 0.4, z: B.z, ry }));
      if (B.c % 3 === 0) parts.push(part(box(0.7, 1.6, 0.7), '#6e6152', { x: B.x + (B.rot ? 0 : B.w * 0.25), y: y0 + B.h + B.w * 0.3, z: B.z + (B.rot ? B.w * 0.25 : 0) }));
    } else if (B.k === 'hall') {
      parts.push(part(box(B.w, B.h, B.d), '#8a6a48', { x: B.x, y: y0 + B.h / 2, z: B.z }));
      parts.push(part(prism(B.w + 1, B.w * 0.5, B.d + 0.6), '#a8874f', { x: B.x, y: y0 + B.h, z: B.z }));
    } else if (B.k === 'church') {
      parts.push(part(box(B.w, B.h, B.d), '#d8d0bd', { x: B.x, y: y0 + B.h / 2, z: B.z }));
      parts.push(part(prism(B.w + 0.8, B.w * 0.55, B.d + 0.4), '#5e5a60', { x: B.x, y: y0 + B.h, z: B.z }));
      const tz = B.z - Math.sign(g.fs) * (B.d / 2 + 2.5);
      parts.push(part(box(5.5, B.h + 9, 5.5), '#cfc6b1', { x: B.x, y: y0 + (B.h + 9) / 2, z: tz }));
      parts.push(part(new THREE.ConeGeometry(4.2, 9, 4), '#5e5a60', { x: B.x, y: y0 + B.h + 13.5, z: tz, ry: Math.PI / 4 }));
      parts.push(part(box(0.3, 2.2, 0.3), '#c9a54a', { x: B.x, y: y0 + B.h + 19, z: tz }));
      parts.push(part(box(1.4, 0.3, 0.3), '#c9a54a', { x: B.x, y: y0 + B.h + 19.4, z: tz }));
    } else if (B.k === 'keep') {
      const col = '#a7a08f';
      parts.push(part(box(B.w, B.h, B.d), col, { x: B.x, y: y0 + B.h / 2, z: B.z }));
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        parts.push(part(box(4.2, B.h + 4, 4.2), shade(col, 1.05), { x: B.x + sx * (B.w / 2 - 1.4), y: y0 + (B.h + 4) / 2, z: B.z + sz * (B.d / 2 - 1.4) }));
        parts.push(part(new THREE.ConeGeometry(3.4, 4, 4), '#5e5a60', { x: B.x + sx * (B.w / 2 - 1.4), y: y0 + B.h + 6, z: B.z + sz * (B.d / 2 - 1.4), ry: Math.PI / 4 }));
      }
      for (let k = -B.w / 2 + 3.5; k < B.w / 2 - 3; k += 1.7) {
        parts.push(part(box(0.8, 1, 0.8), col, { x: B.x + k, y: y0 + B.h + 0.5, z: B.z - B.d / 2 + 0.4 }));
        parts.push(part(box(0.8, 1, 0.8), col, { x: B.x + k, y: y0 + B.h + 0.5, z: B.z + B.d / 2 - 0.4 }));
        parts.push(part(box(0.8, 1, 0.8), col, { x: B.x - B.d / 2 + 0.4, y: y0 + B.h + 0.5, z: B.z + k }));
        parts.push(part(box(0.8, 1, 0.8), col, { x: B.x + B.d / 2 - 0.4, y: y0 + B.h + 0.5, z: B.z + k }));
      }
      parts.push(part(box(2.4, 3.4, 0.3), '#4a3624', { x: B.x, y: y0 + 1.7, z: B.z - g.fs * (B.d / 2 + 0.1) }));
    }
  }
  return mergeGeometries(parts);
}

// gate leaves: two doors hinged at the sides, built at the origin facing +z (outward)
export function gateLeafGeo(w, h) {
  return mergeGeometries([
    part(box(w, h, 0.35), '#6b4a2a', { x: w / 2, y: h / 2 }),
    part(box(w, 0.18, 0.4), '#3a3836', { x: w / 2, y: h * 0.25 }),
    part(box(w, 0.18, 0.4), '#3a3836', { x: w / 2, y: h * 0.72 }),
  ]);
}
// a ladder of unit length along +y
export function ladderGeo() {
  const parts = [part(box(0.08, 1, 0.08), '#8a6a44', { x: -0.32, y: 0.5 }), part(box(0.08, 1, 0.08), '#8a6a44', { x: 0.32, y: 0.5 })];
  for (let k = 0.05; k < 1; k += 0.1) parts.push(part(box(0.62, 0.012, 0.05), '#9c7c52', { y: k }));
  return mergeGeometries(parts);
}
// a battering ram under a roof on wheels, facing +z; the log is a separate piece so it can swing
export function ramGeo() {
  const parts = [
    part(box(2.4, 0.25, 7.6), '#5d4630', { y: 0.7 }),
    part(prism(3.2, 1.6, 7.8), '#6e5434', { y: 2.5 }),
    part(prism(3.4, 1.7, 7.9), '#5e5a52', { y: 2.6 }),
  ];
  for (const sx of [-1, 1]) for (const sz of [-2.8, 0, 2.8]) {
    parts.push(part(box(0.2, 1.9, 0.2), '#5d4630', { x: sx * 1.3, y: 1.6, z: sz }));
    parts.push(part(cyl(0.55, 0.55, 0.25, 8), '#4a3624', { x: sx * 1.35, y: 0.55, z: sz, rz: Math.PI / 2 }));
  }
  return mergeGeometries(parts);
}
export function ramLogGeo() {
  return mergeGeometries([
    part(cyl(0.32, 0.32, 8.4, 7), '#7a5a36', { y: 1.6, rx: Math.PI / 2 }),
    part(cyl(0.38, 0.2, 0.7, 7), '#55585e', { y: 1.6, z: 4.5, rx: Math.PI / 2 }),
  ]);
}
// a siege tower of the given height, facing +z with its drawbridge at the front (separate piece)
export function siegeTowerGeo(h) {
  const parts = [part(box(4.6, 0.4, 5.6), '#4a3624', { y: 0.7 })];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(part(box(0.35, h, 0.35), '#5d4630', { x: sx * 2.1, y: h / 2 + 0.7, z: sz * 2.6 }));
  for (let y = 1.2; y < h; y += 2.2) {
    parts.push(part(box(4.4, 2.0, 0.12), y % 4.4 < 2.2 ? '#7a5c3a' : '#6b5032', { y: y + 1, z: -2.65 }));
    parts.push(part(box(0.12, 2.0, 5.2), '#7a5c3a', { x: -2.15, y: y + 1 }));
    parts.push(part(box(0.12, 2.0, 5.2), '#6e5434', { x: 2.15, y: y + 1 }));
  }
  parts.push(part(box(4.8, 0.3, 5.8), '#5d4630', { y: h + 0.7 }));
  for (let k = -2; k <= 2; k += 1) parts.push(part(box(0.6, 1.1, 0.3), '#6e5434', { x: k, y: h + 1.4, z: -2.8 }));
  for (const sx of [-1, 1]) for (const sz of [-1.8, 1.8]) parts.push(part(cyl(0.7, 0.7, 0.3, 8), '#3a2c20', { x: sx * 2.45, y: 0.7, z: sz, rz: Math.PI / 2 }));
  return mergeGeometries(parts);
}
export function bridgeGeo() {
  return part(box(3.6, 0.25, 3.2), '#7a5c3a', { y: 0, z: 1.6 });
}

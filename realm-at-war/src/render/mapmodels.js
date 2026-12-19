// Low-poly pieces for the campaign map: towns, castles and army figures.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function part(geo, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  geo.deleteAttribute('uv');
  geo.scale(s, s, s);
  geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz);
  geo.translate(x, y, z);
  const c = new THREE.Color(color), n = geo.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cone = (r, h, s = 4) => new THREE.ConeGeometry(r, h, s);
const cyl = (r1, r2, h, s = 8) => new THREE.CylinderGeometry(r1, r2, h, s);

const STONE = '#b9b2a2', WOOD = '#8a6a44', ROOF = '#9c4a32', ROOF2 = '#6b5a4a', PLASTER = '#e8dcc0', SAND = '#d8c49a', DOME = '#c9b48a';

function house(x, z, rot, s, east) {
  if (east) return [part(box(1.6, 1.2, 1.6), SAND, { x, y: 0.6 * s, z, ry: rot, s }), part(box(1.7, 0.15, 1.7), '#c8b080', { x, y: 1.25 * s, z, ry: rot, s })];
  return [part(box(1.4, 1.0, 2.0), PLASTER, { x, y: 0.5 * s, z, ry: rot, s }), part(cone(1.3, 0.9, 4), ROOF, { x, y: 1.45 * s, z, ry: rot + Math.PI / 4, s })];
}

// A walled ring of segments with towers. r: radius, n: segments, h: height
function ring(r, n, h, wood) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r, x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r;
    const len = Math.hypot(x1 - x0, z1 - z0);
    out.push(part(box(len, h, wood ? 0.35 : 0.6), wood ? WOOD : STONE, { x: (x0 + x1) / 2, y: h / 2, z: (z0 + z1) / 2, ry: -Math.atan2(z1 - z0, x1 - x0) }));
    if (!wood) out.push(part(cyl(0.7, 0.8, h * 1.45, 6), STONE, { x: x0, y: h * 0.72, z: z0 }), part(cone(0.95, 1.1, 6), ROOF2, { x: x0, y: h * 1.45 + 0.5, z: z0 }));
    else out.push(part(cyl(0.2, 0.2, h * 1.3, 4), WOOD, { x: x0, y: h * 0.65, z: z0 }));
  }
  return out;
}

export function settlementGeo(kind, level, culture) {
  const east = ['turk', 'arab', 'moor'].includes(culture);
  const greek = culture === 'greek' || culture === 'rus';
  const parts = [];
  let seed = level * 31 + (kind === 'castle' ? 7 : 3);
  const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (kind === 'castle') {
    const r = 2.2 + level * 0.7;
    if (level >= 1) parts.push(...ring(r, 6 + level, 1.3 + level * 0.35, level === 1));
    const kh = 2.4 + level * 0.8;
    parts.push(part(box(2.2, kh, 2.2), STONE, { y: kh / 2 }));
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(part(box(0.5, 0.5, 0.5), STONE, { x: dx * 0.9, y: kh + 0.25, z: dz * 0.9 }));
    for (let i = 0; i < level; i++) parts.push(...house((R() - 0.5) * r * 1.1, (R() - 0.5) * r * 1.1, R() * 3, 0.7, east));
  } else {
    const r = 2.6 + level * 1.1;
    const n = 4 + level * 4;
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r * 0.85;
      parts.push(...house(Math.cos(a) * d, Math.sin(a) * d, R() * 3, 0.8 + R() * 0.3, east));
    }
    // the great church, mosque or cathedral
    if (east) {
      parts.push(part(box(2.4, 1.8, 2.4), SAND, { y: 0.9 }), part(new THREE.SphereGeometry(1.1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), DOME, { y: 1.8 }));
      parts.push(part(cyl(0.25, 0.3, 4.2, 6), SAND, { x: 1.6, y: 2.1, z: 1.2 }), part(cone(0.35, 0.8, 6), DOME, { x: 1.6, y: 4.6, z: 1.2 }));
    } else if (greek) {
      parts.push(part(box(2.6, 2.0, 2.6), PLASTER, { y: 1.0 }), part(new THREE.SphereGeometry(1.0, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), culture === 'rus' ? '#d4a63a' : '#7c8a96', { y: 2.0 }));
    } else {
      parts.push(part(box(1.5, 1.8, 3.2), PLASTER, { y: 0.9 }), part(cone(1.4, 1.0, 4), ROOF2, { y: 2.3, ry: Math.PI / 4, s: 1 }));
      parts.push(part(box(0.9, 3.6, 0.9), PLASTER, { z: -1.6, y: 1.8 }), part(cone(0.75, 1.8, 4), ROOF2, { z: -1.6, y: 4.5, ry: Math.PI / 4 }));
    }
    if (level >= 2) parts.push(...ring(r + 0.6, 8 + level * 2, 0.9 + level * 0.35, level === 2));
  }
  return mergeGeometries(parts);
}

// army figure: a rider on a horse beside a tall banner; the banner cloth is a separate mesh for faction colours
export function armyGeo() {
  return mergeGeometries([
    part(cyl(2.0, 2.2, 0.35, 12), '#3a3024', { y: 0.17 }),
    part(box(0.9, 1.0, 2.4), '#ffffff', { y: 1.6, x: 0.6 }), // horse body (tinted)
    part(box(0.4, 1.0, 0.5), '#ffffff', { y: 2.2, x: 0.6, z: 1.3, rx: -0.5 }),
    part(box(0.35, 0.4, 0.8), '#ffffff', { y: 2.6, x: 0.6, z: 1.7, rx: 0.3 }),
    ...[[-0.3, 0.9], [0.3, 0.9], [-0.3, -0.9], [0.3, -0.9]].map(([dx, dz]) => part(box(0.2, 1.2, 0.2), '#2f241a', { x: 0.6 + dx, y: 0.7, z: dz })),
    part(box(0.6, 1.0, 0.45), '#d8d0c0', { x: 0.6, y: 2.6 }), // rider
    part(new THREE.SphereGeometry(0.25, 6, 4), '#c9b49a', { x: 0.6, y: 3.3 }),
    part(cyl(0.08, 0.08, 7.5, 5), '#4a3828', { x: -0.9, y: 3.9 }),
  ]);
}
export function bannerGeo() {
  const g = new THREE.PlaneGeometry(2.4, 3.2, 4, 1);
  g.translate(-0.9 + 1.2, 6.0, 0);
  return g;
}

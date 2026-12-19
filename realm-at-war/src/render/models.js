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

// Three.js campaign map: terrain with realm tints, province borders, towns, castles, army figures, paths.
import * as THREE from 'three';
import { FACTIONS } from '../campaign/data.js';
import { settlementGeo, armyGeo, bannerGeo } from './mapmodels.js';

const VS = 2.2; // vertical exaggeration
const BIOME = { 1: '#6f8f43', 2: '#3f6b35', 3: '#9a9a5a', 4: '#b3a668', 5: '#d9c28c', 6: '#b9a26c', 8: '#3c6d94' };

export class MapView {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 1, 9000);
    this.cam = { x: 1500, z: 1000, dist: 700, tdist: 700 };
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.anims = [];
    this.labels = [];
  }

  resize(w, h) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 58 : 42; this.camera.updateProjectionMatrix(); this.w = w; this.h = h; }

  hAt(x, z) { return Math.max(0, this.c.w.height(x, z)) * VS; }

  setCampaign(c, labelBox) {
    this.c = c;
    const w = c.w, scene = this.scene;
    scene.clear();
    scene.background = new THREE.Color('#1c3550');
    scene.fog = new THREE.Fog(0x8fa7b8, 2600, 7000);
    scene.add(new THREE.HemisphereLight(0xe8eef5, 0x4a3f2a, 1.7));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.0);
    sun.position.set(-800, 1400, -600);
    scene.add(sun);
    // sea
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(w.W * 3, w.H * 3), new THREE.MeshLambertMaterial({ color: 0x2c5d86, transparent: true, opacity: 0.88 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(w.W / 2, 0.05, w.H / 2);
    scene.add(sea);
    // deep-water floor beyond the mapped grid so the world edge does not show
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w.W * 3, w.H * 3), new THREE.MeshLambertMaterial({ color: new THREE.Color(0x4d8a9e).multiplyScalar(0.62) }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(w.W / 2, -2.5, w.H / 2);
    scene.add(floor);
    this.buildTerrain();
    this.buildBorders();
    // settlements
    this.towns = new THREE.Group();
    scene.add(this.towns);
    this.geoCache = {};
    this.townObjs = c.s.settlements.map(() => null);
    // armies
    this.armyGeo = armyGeo();
    this.bannerGeo = bannerGeo();
    this.armyObjs = new Map();
    this.armyGroup = new THREE.Group();
    scene.add(this.armyGroup);
    // selection ring, path, siege rings
    this.ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.2, 32), new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.9, depthTest: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 5; this.ring.visible = false;
    scene.add(this.ring);
    this.pathNow = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x8ef07a, depthTest: false, transparent: true }));
    this.pathLater = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xf0d35a, depthTest: false, transparent: true, opacity: 0.85 }));
    this.pathNow.renderOrder = this.pathLater.renderOrder = 6;
    this.pathNow.frustumCulled = this.pathLater.frustumCulled = false;
    scene.add(this.pathNow, this.pathLater);
    this.siegeRings = new THREE.Group();
    scene.add(this.siegeRings);
    // labels
    this.labelBox = labelBox;
    labelBox.innerHTML = '';
    this.labels = c.s.settlements.map((t) => {
      const el = document.createElement('div');
      el.className = 'mlabel';
      labelBox.appendChild(el);
      return el;
    });
    this.refresh();
  }

  buildTerrain() {
    const w = this.c.w, cols = w.cols, rows = w.rows;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(cols * rows * 3), col = new Float32Array(cols * rows * 3);
    this.baseCol = new Float32Array(cols * rows * 3);
    const c = new THREE.Color(), snow = new THREE.Color('#eef0f2'), rock = new THREE.Color('#8a8070'), shallow = new THREE.Color('#4d8a9e');
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const i = k + r * cols, x = (k + 0.5) * w.cell, z = (r + 0.5) * w.cell;
      const e = w.elev[i];
      const t = w.terr[i];
      pos[i * 3] = x; pos[i * 3 + 1] = (t === 0 || t === 8) ? Math.min(e * VS, 0) - 1.5 : e * VS; pos[i * 3 + 2] = z;
      if (t === 0 || t === 8) c.copy(shallow).multiplyScalar(Math.max(0.62, 0.9 + e * 0.5));
      else {
        // blend with neighbouring biomes for soft edges
        c.set(BIOME[t] || BIOME[1]);
        const n = Math.sin(k * 0.37 + Math.sin(r * 0.21) * 2) * Math.sin(r * 0.29 + k * 0.07);
        c.multiplyScalar(0.92 + n * 0.08);
        const ridge = w.ridge[i];
        if (ridge > 0.6) c.lerp(rock, Math.min(1, (ridge - 0.6) * 0.8));
        if (ridge > 2.2) c.lerp(snow, Math.min(1, (ridge - 2.2) * 1.2));
      }
      this.baseCol[i * 3] = c.r; this.baseCol[i * 3 + 1] = c.g; this.baseCol[i * 3 + 2] = c.b;
    }
    // smooth colours a little across biome borders
    const sm = new Float32Array(this.baseCol.length);
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const i = k + r * cols;
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dk = -1; dk <= 1; dk++) {
        const rr = r + dr, kk = k + dk;
        if (rr < 0 || kk < 0 || rr >= rows || kk >= cols) continue;
        const j = kk + rr * cols;
        if ((w.terr[j] === 0) !== (w.terr[i] === 0)) continue;
        sr += this.baseCol[j * 3]; sg += this.baseCol[j * 3 + 1]; sb += this.baseCol[j * 3 + 2]; n++;
      }
      sm[i * 3] = sr / n; sm[i * 3 + 1] = sg / n; sm[i * 3 + 2] = sb / n;
    }
    this.baseCol = sm;
    col.set(sm);
    const idx = [];
    for (let r = 0; r + 1 < rows; r++) for (let k = 0; k + 1 < cols; k++) {
      const i = k + r * cols;
      idx.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
    }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    this.terrain = new THREE.Mesh(g, this.mat);
    this.scene.add(this.terrain);
  }

  // province borders (thin) and realm borders (thick, faction coloured) along cell edges
  buildBorders() {
    if (this.borderLines) { this.scene.remove(this.borderLines, this.realmLines); this.borderLines.geometry.dispose(); this.realmLines.geometry.dispose(); }
    const w = this.c.w, s = this.c.s, cols = w.cols, rows = w.rows, cell = w.cell;
    const owner = (p) => (p < 254 ? s.settlements[p].owner : null);
    const thin = [], thick = [], tcol = [];
    const cc = new THREE.Color();
    const H = (x, z) => this.hAt(x, z) + 0.6;
    for (let r = 0; r < rows - 1; r++) for (let k = 0; k < cols - 1; k++) {
      const i = k + r * cols;
      const p = w.prov[i];
      if (p >= 254) continue;
      for (const [j, vert] of [[i + 1, true], [i + cols, false]]) {
        const q = w.prov[j];
        if (q >= 254 || q === p) continue;
        const x0 = vert ? (k + 1) * cell : k * cell, z0 = vert ? r * cell : (r + 1) * cell;
        const x1 = vert ? x0 : x0 + cell, z1 = vert ? z0 + cell : z0;
        const seg = [x0, H(x0, z0), z0, x1, H(x1, z1), z1];
        if (owner(p) !== owner(q)) {
          thick.push(...seg);
          cc.set(FACTIONS[owner(p)].color);
          tcol.push(cc.r, cc.g, cc.b, cc.r, cc.g, cc.b);
        } else thin.push(...seg);
      }
    }
    const mk = (pts, mat, colors) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); return new THREE.LineSegments(g, mat); };
    this.borderLines = mk(thin, new THREE.LineBasicMaterial({ color: 0x2a2418, transparent: true, opacity: 0.35 }));
    this.realmLines = mk(thick, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }), tcol);
    this.scene.add(this.borderLines, this.realmLines);
  }

  // ownership tint over the terrain
  tint() {
    const w = this.c.w, s = this.c.s, col = this.terrain.geometry.attributes.color;
    const cc = new THREE.Color();
    const fc = {};
    for (const id of Object.keys(FACTIONS)) fc[id] = new THREE.Color(FACTIONS[id].color);
    for (let i = 0; i < w.prov.length; i++) {
      const p = w.prov[i];
      const r = this.baseCol[i * 3], g = this.baseCol[i * 3 + 1], b = this.baseCol[i * 3 + 2];
      if (p >= 254) { col.array[i * 3] = r * 0.9; col.array[i * 3 + 1] = g * 0.9; col.array[i * 3 + 2] = b * 0.9; continue; }
      cc.copy(fc[s.settlements[p].owner]);
      const a = 0.22;
      col.array[i * 3] = r * (1 - a) + cc.r * a; col.array[i * 3 + 1] = g * (1 - a) + cc.g * a; col.array[i * 3 + 2] = b * (1 - a) + cc.b * a;
    }
    col.needsUpdate = true;
  }

  // call after anything changed hands or moved
  refresh() {
    const c = this.c, s = c.s;
    this.tint();
    this.buildBorders();
    s.settlements.forEach((t, i) => {
      const key = `${t.kind}${t.level}${t.culture}`;
      let o = this.townObjs[i];
      if (!o || o.key !== key) {
        if (o) this.towns.remove(o.mesh, o.flag);
        if (!this.geoCache[key]) this.geoCache[key] = settlementGeo(t.kind, t.level, t.culture);
        const mesh = new THREE.Mesh(this.geoCache[key], this.mat);
        mesh.position.set(t.x, this.hAt(t.x, t.z), t.z);
        mesh.scale.setScalar(1.15);
        const flag = new THREE.Mesh(this.bannerGeo, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }));
        flag.scale.setScalar(0.9);
        flag.position.set(t.x + 1.5, this.hAt(t.x, t.z) + 2.5, t.z);
        this.towns.add(mesh, flag);
        o = this.townObjs[i] = { key, mesh, flag };
      }
      o.flag.material.color.set(FACTIONS[t.owner].color);
    });
    // armies
    const live = new Set();
    for (const a of s.armies) {
      live.add(a.id);
      let o = this.armyObjs.get(a.id);
      if (!o) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(this.armyGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
        const flag = new THREE.Mesh(this.bannerGeo, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }));
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }));
        stripe.position.set(0.3, 6.1, 0.01);
        g.add(body, flag, stripe);
        this.armyGroup.add(g);
        o = { g, body, flag, stripe };
        this.armyObjs.set(a.id, o);
      }
      const F = FACTIONS[a.owner];
      o.flag.material.color.set(F.color); o.stripe.material.color.set(F.color2);
      o.body.material.color.set(F.color).lerp(new THREE.Color('#ffffff'), 0.55);
      const sc = 1.6 + Math.min(1.6, a.units.length / 10);
      o.g.scale.setScalar(sc);
      o.g.visible = a.inside < 0 || !!this.anims.find((q) => q.id === a.id);
      if (!this.anims.find((q) => q.id === a.id)) {
        const off = a.inside >= 0 ? 0 : 0;
        o.g.position.set(a.x + off, this.hAt(a.x, a.z), a.z);
      }
      o.a = a;
    }
    for (const [id, o] of this.armyObjs) if (!live.has(id)) { this.armyGroup.remove(o.g); this.armyObjs.delete(id); }
    // siege rings
    this.siegeRings.clear();
    for (const t of s.settlements) if (t.besieged) {
      const m = new THREE.Mesh(new THREE.RingGeometry(9, 10.5, 32), new THREE.MeshBasicMaterial({ color: 0xd43a2a, transparent: true, opacity: 0.85, depthTest: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(t.x, this.hAt(t.x, t.z) + 0.8, t.z); m.renderOrder = 4;
      this.siegeRings.add(m);
    }
  }

  animateArmy(id, pts, done) {
    if (!pts || pts.length < 2) { done?.(); return; }
    const o = this.armyObjs.get(id);
    if (!o) { done?.(); return; }
    let len = 0;
    const cum = [0];
    for (let k = 1; k < pts.length; k++) { len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); cum.push(len); }
    this.anims.push({ id, pts, cum, len, t: 0, T: Math.min(1.6, 0.25 + len / 260), done });
    o.g.visible = true;
  }

  setPath(pts, mpCost) {
    const now = [], later = [];
    if (pts) {
      for (let k = 0; k < pts.pts.length; k++) {
        const [x, z] = pts.pts[k];
        const v = [x, this.hAt(x, z) + 1.2, z];
        if (pts.costs[k] - pts.costs[0] <= mpCost) now.push(...v);
        else { if (!later.length && now.length) later.push(...now.slice(-3)); later.push(...v); }
      }
    }
    this.pathNow.geometry.setAttribute('position', new THREE.Float32BufferAttribute(now, 3));
    this.pathLater.geometry.setAttribute('position', new THREE.Float32BufferAttribute(later, 3));
  }

  focus(x, z, dist) { this.cam.x = x; this.cam.z = z; if (dist) this.cam.tdist = dist; }

  updateCamera(dt) {
    const c = this.cam, w = this.c.w;
    c.dist += (c.tdist - c.dist) * Math.min(1, dt * 8);
    c.x = Math.max(0, Math.min(w.W, c.x)); c.z = Math.max(0, Math.min(w.H, c.z));
    const t = Math.min(1, Math.max(0, (c.dist - 60) / 1800));
    const pitch = 0.62 + t * 0.6;
    const ty = this.hAt(c.x, c.z);
    this.camera.position.set(c.x, ty + Math.sin(pitch) * c.dist, c.z + Math.cos(pitch) * c.dist);
    this.camera.lookAt(c.x, ty, c.z);
  }

  render(dt, sel) {
    const s = this.c.s;
    // army movement animations
    for (const an of [...this.anims]) {
      an.t += dt;
      const o = this.armyObjs.get(an.id);
      const f = Math.min(1, an.t / an.T), d = f * an.len;
      let k = 1;
      while (k < an.cum.length - 1 && an.cum[k] < d) k++;
      const seg = an.cum[k] - an.cum[k - 1] || 1, u = (d - an.cum[k - 1]) / seg;
      const x = an.pts[k - 1][0] + (an.pts[k][0] - an.pts[k - 1][0]) * u, z = an.pts[k - 1][1] + (an.pts[k][1] - an.pts[k - 1][1]) * u;
      if (o) { o.g.position.set(x, this.hAt(x, z), z); o.g.rotation.y = Math.atan2(an.pts[k][0] - an.pts[k - 1][0], an.pts[k][1] - an.pts[k - 1][1]); }
      if (f >= 1) { this.anims.splice(this.anims.indexOf(an), 1); if (o && o.a.inside >= 0) o.g.visible = false; an.done?.(); }
    }
    // selection ring
    let rp = null;
    if (sel?.army != null) { const o = this.armyObjs.get(sel.army); if (o) rp = [o.g.position.x, o.g.position.z, 1]; const a = s.armies.find((q) => q.id === sel.army); if (a && a.inside >= 0) { const t = s.settlements[a.inside]; rp = [t.x, t.z, 2.4]; } }
    else if (sel?.settlement != null) { const t = s.settlements[sel.settlement]; rp = [t.x, t.z, 2.4]; }
    this.ring.visible = !!rp;
    if (rp) { this.ring.position.set(rp[0], this.hAt(rp[0], rp[1]) + 0.8, rp[1]); this.ring.scale.setScalar(rp[2] * (1 + Math.sin(performance.now() / 250) * 0.05)); }
    for (const o of this.armyObjs.values()) o.flag.rotation.y = Math.sin(performance.now() / 700 + o.a.id) * 0.15;
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  }

  placeLabels() {
    const s = this.c.s, v = new THREE.Vector3();
    const far = this.cam.dist;
    s.settlements.forEach((t, i) => {
      const el = this.labels[i];
      const f = s.factions[t.owner];
      const show = far < 900 || t.level >= 3 || f.capital === t.id;
      v.set(t.x, this.hAt(t.x, t.z) + 7, t.z).project(this.camera);
      if (!show || v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) { if (el.style.display !== 'none') el.style.display = 'none'; return; }
      el.style.display = '';
      const txt = `${t.name}${t.besieged ? ' ⚔' : ''}`;
      if (el._t !== txt + t.owner) { el._t = txt + t.owner; el.textContent = txt; el.style.borderColor = FACTIONS[t.owner].color; }
      el.style.transform = `translate(${((v.x + 1) / 2) * this.w}px, ${((1 - v.y) / 2) * this.h}px) translate(-50%, -100%)`;
    });
  }

  ground(sx, sy) {
    const ndc = new THREE.Vector3((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.camera);
    const o = this.camera.position, dir = ndc.sub(o).normalize();
    for (let t = 1; t < 9000; t += Math.max(1, t * 0.01)) {
      const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t;
      if (y <= this.hAt(x, z)) return { x, z };
    }
    return null;
  }

  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    return [((v.x + 1) / 2) * this.w, ((1 - v.y) / 2) * this.h];
  }

  pick(sx, sy) {
    const s = this.c.s;
    let best = null, bd = 34;
    for (const a of s.armies) {
      if (a.inside >= 0) continue;
      const o = this.armyObjs.get(a.id);
      if (!o) continue;
      const p = this.project(o.g.position.x, o.g.position.y + 4 * o.g.scale.y, o.g.position.z);
      if (!p) continue;
      const d = Math.hypot(sx - p[0], sy - p[1]);
      if (d < bd) { bd = d; best = { army: a.id }; }
    }
    for (const t of s.settlements) {
      const p = this.project(t.x, this.hAt(t.x, t.z) + 2, t.z);
      if (!p) continue;
      const d = Math.hypot(sx - p[0], sy - p[1]) + 4;
      if (d < bd) { bd = d; best = { settlement: t.id }; }
    }
    return best;
  }
}

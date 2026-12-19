// Three.js view of a battle: terrain, forests, every soldier as instanced low-poly models, arrows, banners.
import * as THREE from 'three';
import { HALF, PLAY } from '../sim/terrain.js';
import { fwd, right, spacingOf, depthOf } from '../sim/formation.js';
import { ICON } from '../sim/units.js';
import { bannerCanvas } from '../ui/icons.js';
import * as M from './models.js';
import { WALLS } from '../sim/siege.js';

const WEAPON = { general: 'sword', knights: 'lance', sergeants: 'lance', spears: 'spear', serjeants: 'spear', menAtArms: 'sword', axemen: 'axe', archers: 'bow', crossbows: 'crossbow' };

export class BattleView {
  constructor(canvas) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.5, 4000);
    this.cam = { x: 0, z: -300, dist: 150, yaw: 0, tdist: 150 };
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.tmp = new THREE.Matrix4(); this.tmp2 = new THREE.Matrix4(); this.loc = new THREE.Matrix4();
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.dummy = new THREE.Object3D();
    this.markers = [];
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 68 : 50;
    this.camera.updateProjectionMatrix();
    this.w = w; this.h = h;
  }

  // ---------- building the world ----------
  setBattle(b) {
    this.b = b;
    const scene = this.scene;
    scene.clear();
    const T = b.terrain;
    scene.fog = new THREE.Fog(0xc9d6dc, 420, 1500);
    scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x55482c, 1.6));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(-300, 420, -200);
    scene.add(sun);
    scene.add(this.sky());
    scene.add(this.terrainMesh(T));
    scene.add(this.trees(T));
    this.siege = b.s.siege ? this.buildSiege(b) : null;

    // soldiers
    const S = b.s.sol, U = b.s.units, n = S.x.length;
    this.prevX = Float32Array.from(S.x); this.prevZ = Float32Array.from(S.z); this.prevH = Float32Array.from(S.hd);
    const counts = { body: n, head: n, shield: 0, horse: 0 };
    const wcount = {};
    for (const u of U) {
      const k = WEAPON[u.type];
      wcount[k] = (wcount[k] || 0) + u.men;
      if (u.T.shield > 0) counts.shield += u.men;
      if (u.T.cls === 'cav') counts.horse += u.men;
    }
    const mk = (geo, count) => { const m = new THREE.InstancedMesh(geo, this.mat, Math.max(1, count)); m.frustumCulled = false; scene.add(m); return m; };
    this.mBody = mk(M.bodyGeo(), counts.body);
    this.mHead = mk(M.headGeo(), counts.head);
    this.mShield = mk(M.shieldGeo(), counts.shield);
    this.mHorse = mk(M.horseGeo(), counts.horse);
    this.mWeap = {};
    for (const k of Object.keys(wcount)) this.mWeap[k] = mk(M.weaponGeo(k), wcount[k]);
    // per-soldier slot in each instanced mesh
    this.iShield = new Int32Array(n).fill(-1); this.iHorse = new Int32Array(n).fill(-1); this.iWeap = new Int32Array(n);
    const used = { shield: 0, horse: 0 }, wused = {};
    const c = new THREE.Color(), c2 = new THREE.Color();
    for (const u of U) {
      const side = b.s.sides[u.side];
      const team = new THREE.Color(side.color), team2 = new THREE.Color(side.color2);
      const k = WEAPON[u.type];
      for (const i of u.soldiers) {
        const j = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const vary = 0.85 + Math.abs(j) * 0.25;
        if (u.T.role === 'general') c.copy(team2);
        else if (u.type === 'spears' || u.type === 'archers' || u.type === 'axemen') c.copy(team).lerp(c2.set('#8a7350'), 0.45);
        else c.copy(team);
        c.multiplyScalar(vary);
        this.mBody.setColorAt(i, c);
        this.mHead.setColorAt(i, c2.setScalar(0.9 + Math.abs(j) * 0.2));
        if (u.T.shield > 0) { this.iShield[i] = used.shield++; this.mShield.setColorAt(this.iShield[i], (i % 2 ? c2.copy(team) : c2.copy(team).lerp(team2, 0.15)).multiplyScalar(0.95)); }
        if (u.T.cls === 'cav') {
          this.iHorse[i] = used.horse++;
          const coat = ['#6b4a2e', '#4a3322', '#8a6a48', '#2e2420', '#9a8a78'][i % 5];
          this.mHorse.setColorAt(this.iHorse[i], u.type === 'sergeants' ? c2.set(coat) : c2.copy(team).lerp(team2, u.T.role === 'general' ? 0.5 : 0.1));
        }
        this.iWeap[i] = wused[k] = (wused[k] || 0);
        wused[k]++;
        this.mWeap[k].setColorAt(this.iWeap[i], c2.setScalar(1));
      }
    }
    for (const m of [this.mBody, this.mHead, this.mShield, this.mHorse, ...Object.values(this.mWeap)]) if (m.instanceColor) m.instanceColor.needsUpdate = true;

    // arrows
    this.mArrow = mk(M.arrowGeo(), 3000);
    this.mArrow.count = 0;
    // banners
    this.banners = U.map((u) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
      sp.renderOrder = 10;
      sp.center.set(0.5, 0);
      scene.add(sp);
      return { sp, key: '' };
    });
    // selection outlines and order previews
    const lineMat = (color, opacity) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false });
    this.selLines = new THREE.LineSegments(new THREE.BufferGeometry(), lineMat(0xffd25a, 0.95));
    this.prevLines = new THREE.LineSegments(new THREE.BufferGeometry(), lineMat(0xffffff, 0.85));
    this.selLines.renderOrder = this.prevLines.renderOrder = 9;
    this.selLines.frustumCulled = this.prevLines.frustumCulled = false;
    scene.add(this.selLines, this.prevLines);
    this.zone = this.zoneLine(b.s.sides[b.s.playerSide].zone);
    scene.add(this.zone);
    const p = b.s.playerSide;
    const mine = U.filter((u) => u.side === p);
    const cx = mine.reduce((a, u) => a + u.x, 0) / mine.length, cz = mine.reduce((a, u) => a + u.z, 0) / mine.length;
    this.cam.yaw = p ? Math.PI : 0;
    this.cam.x = cx; this.cam.z = cz + (p ? -20 : 20);
    this.cam.dist = this.cam.tdist = 130;
  }

  sky() {
    const g = new THREE.SphereGeometry(2500, 24, 12);
    const col = [];
    const top = new THREE.Color('#5d8fc4'), hor = new THREE.Color('#d9e3e4'), c = new THREE.Color();
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, pos.getY(i) / 2500);
      c.copy(hor).lerp(top, Math.pow(t, 0.55));
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  }

  terrainMesh(T) {
    const seg = 220;
    const g = new THREE.PlaneGeometry(HALF * 2.4, HALF * 2.4, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const SG = this.b.s.siege, street = new THREE.Color('#8b7a5c');
    const grass = new THREE.Color('#5f7d38'), dry = new THREE.Color('#93924f'), dirt = new THREE.Color('#7a6646'), dark = new THREE.Color('#3f5a2a'), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = T.height(x, z);
      pos.setY(i, h);
      const hx = T.height(x + 3, z) - h, hz = T.height(x, z + 3) - h;
      const slope = Math.hypot(hx, hz) / 3;
      const n = Math.sin(x * 0.043 + Math.sin(z * 0.031) * 2) * Math.sin(z * 0.052 + x * 0.011) * 0.5 + 0.5;
      c.copy(grass).lerp(dry, n * 0.55 + Math.min(0.3, h * 0.012));
      if (T.forestAt(x, z)) c.lerp(dark, 0.6);
      c.lerp(dirt, Math.min(1, slope * 2.2));
      if (SG) {
        // trodden earth inside the settlement and a road out of each gate
        const ins = Math.abs(x - SG.cx) < SG.hw + 4 && Math.abs(z - SG.cz) < SG.hd + 4;
        if (ins) c.lerp(street, 0.55 + 0.2 * n);
        for (const G of SG.gates.length ? SG.gates : [{ x: SG.cx, z: SG.frontZ, nx: 0, nz: -SG.fs, tx: 1, tz: 0 }]) {
          const rx = x - G.x, rz = z - G.z, out = rx * G.nx + rz * G.nz, lat = Math.abs(rx * G.tx + rz * G.tz);
          if (out > 0 && out < 260 && lat < 5 + out * 0.01) c.lerp(street, 0.6 * (1 - out / 300));
        }
      }
      if (Math.max(Math.abs(x), Math.abs(z)) > PLAY) c.multiplyScalar(0.86);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  }

  trees(T) {
    const group = new THREE.Group();
    const pts = [];
    let seed = T.seed * 7 + 3;
    const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const SG = this.b.s.siege;
    const clearOf = (x, z) => SG && Math.abs(x - SG.cx) < SG.hw + 50 && Math.abs(z - SG.cz) < SG.hd + 50;
    for (const f of T.forests) {
      const n = Math.floor((Math.PI * f.r * f.r) / 30);
      for (let k = 0; k < n; k++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * f.r;
        pts.push([f.x + Math.cos(a) * d, f.z + Math.sin(a) * d, 0.8 + R() * 0.6, R() < 0.55]);
      }
    }
    for (let k = 0; k < 260; k++) {
      const x = (R() - 0.5) * 1100, z = (R() - 0.5) * 1100;
      if (Math.abs(x) < 360 && Math.abs(z) < 380 && R() < 0.85) continue;
      if (clearOf(x, z)) continue;
      pts.push([x, z, 0.8 + R() * 0.7, R() < 0.5]);
    }
    const kinds = [[M.treeGeo(), pts.filter((p) => p[3])], [M.bushGeo(), pts.filter((p) => !p[3])]];
    const c = new THREE.Color();
    for (const [geo, list] of kinds) {
      const m = new THREE.InstancedMesh(geo, this.mat, list.length);
      list.forEach((p, i) => {
        this.dummy.position.set(p[0], T.height(p[0], p[1]) - 0.2, p[1]);
        this.dummy.rotation.set(0, p[0] * 13.1, 0);
        this.dummy.scale.setScalar(p[2]);
        this.dummy.updateMatrix();
        m.setMatrixAt(i, this.dummy.matrix);
        m.setColorAt(i, c.set(p[3] ? '#2f5226' : '#46682e').multiplyScalar(0.8 + (i % 7) * 0.05));
      });
      group.add(m);
    }
    return group;
  }

  zoneLine(Z) {
    const T = this.b.terrain, pts = [];
    const edge = (x0, z0, x1, z1) => { for (let k = 0; k < 60; k++) { const t = k / 60; const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; pts.push(new THREE.Vector3(x, T.height(x, z) + 0.6, z)); } };
    edge(Z.x0, Z.z0, Z.x1, Z.z0); edge(Z.x1, Z.z0, Z.x1, Z.z1); edge(Z.x1, Z.z1, Z.x0, Z.z1); edge(Z.x0, Z.z1, Z.x0, Z.z0);
    const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8 }));
    return l;
  }

  // ---------- per frame ----------
  beforeStep() {
    const S = this.b.s.sol;
    this.prevX.set(S.x); this.prevZ.set(S.z); this.prevH.set(S.hd);
  }

  updateCamera(dt) {
    const c = this.cam, T = this.b.terrain;
    c.dist += (c.tdist - c.dist) * Math.min(1, dt * 10);
    c.x = Math.max(-PLAY - 40, Math.min(PLAY + 40, c.x)); c.z = Math.max(-PLAY - 40, Math.min(PLAY + 40, c.z));
    const t = (c.dist - 18) / 600;
    const pitch = 0.3 + Math.min(1, Math.max(0, t)) * 0.75;
    const ty = T.height(c.x, c.z) + 1.5;
    const hx = -Math.sin(c.yaw) * Math.cos(pitch) * c.dist, hz = -Math.cos(c.yaw) * Math.cos(pitch) * c.dist;
    let y = ty + Math.sin(pitch) * c.dist;
    y = Math.max(y, T.height(c.x + hx, c.z + hz) + 3);
    this.camera.position.set(c.x + hx, y, c.z + hz);
    this.camera.lookAt(c.x, ty, c.z);
  }

  render(alpha, selected, preview, time, dt) {
    const b = this.b, S = b.s.sol, U = b.s.units, T = b.terrain;
    const lvA = S.lv, walk = b.s.siege ? b.s.siege.walk : 0;
    this.updateCamera(dt);
    const tmp = this.tmp, loc = this.loc, out = this.tmp2;
    const n = S.x.length;
    for (let i = 0; i < n; i++) {
      const u = U[S.u[i]], ty = u.T;
      const wk = WEAPON[u.type], wm = this.mWeap[wk];
      if (S.al[i] === 2) {
        this.mBody.setMatrixAt(i, this.zero); this.mHead.setMatrixAt(i, this.zero); wm.setMatrixAt(this.iWeap[i], this.zero);
        if (this.iShield[i] >= 0) this.mShield.setMatrixAt(this.iShield[i], this.zero);
        if (this.iHorse[i] >= 0) this.mHorse.setMatrixAt(this.iHorse[i], this.zero);
        continue;
      }
      const x = this.prevX[i] + (S.x[i] - this.prevX[i]) * alpha;
      const z = this.prevZ[i] + (S.z[i] - this.prevZ[i]) * alpha;
      let hd = S.hd[i];
      let dh = hd - this.prevH[i];
      if (dh > Math.PI) dh -= Math.PI * 2; else if (dh < -Math.PI) dh += Math.PI * 2;
      hd = this.prevH[i] + dh * alpha;
      const y = T.height(x, z) + (lvA && lvA[i] !== 0 ? lvA[i] * walk : 0);
      const cav = ty.cls === 'cav';
      if (S.al[i] === 0) {
        // the fallen
        tmp.makeRotationY(hd).setPosition(x, y, z);
        if (cav) {
          loc.makeRotationZ(Math.PI / 2).setPosition(0.75, 0.32, 0);
          this.mHorse.setMatrixAt(this.iHorse[i], out.multiplyMatrices(tmp, loc));
          loc.makeRotationX(-Math.PI / 2).setPosition(-1.2, 0.16, 0.3);
        } else loc.makeRotationX(-Math.PI / 2).setPosition(0, 0.16, 0);
        out.multiplyMatrices(tmp, loc);
        this.mBody.setMatrixAt(i, out); this.mHead.setMatrixAt(i, out);
        if (this.iShield[i] >= 0) this.mShield.setMatrixAt(this.iShield[i], out);
        wm.setMatrixAt(this.iWeap[i], this.zero);
        continue;
      }
      const sp2 = S.vx[i] * S.vx[i] + S.vz[i] * S.vz[i];
      const moving = sp2 > 0.4;
      const ph = time * (cav ? 9 : 9.5) + i * 1.7;
      const bob = moving ? Math.abs(Math.sin(ph)) * (cav ? 0.16 : 0.07) : 0;
      tmp.makeRotationY(hd).setPosition(x, y + bob, z);
      let riderY = 0;
      if (cav) {
        const pitchH = moving && sp2 > 30 ? Math.sin(ph * 2) * 0.05 : 0;
        loc.makeRotationX(pitchH);
        this.mHorse.setMatrixAt(this.iHorse[i], out.multiplyMatrices(tmp, loc));
        riderY = 0.95;
      }
      if (riderY) { loc.makeTranslation(0, riderY, -0.15); tmp.multiply(loc); }
      this.mBody.setMatrixAt(i, tmp); this.mHead.setMatrixAt(i, tmp);
      if (this.iShield[i] >= 0) this.mShield.setMatrixAt(this.iShield[i], tmp);
      // weapon pose
      const sw = S.sw[i];
      const f = sw > 0 ? 1 - sw / 0.45 : 0;
      const fighting = S.tg[i] >= 0;
      const braced = u.stance === 'brace';
      switch (wk) {
        case 'spear': {
          const down = fighting || braced || (u.engaged && u.order.k === 'attack');
          loc.makeRotationX(down ? 1.42 : 0.25);
          loc.setPosition(0.3, 1.18, 0.1 + (sw > 0 ? Math.sin(f * Math.PI) * 0.55 : 0) - (down ? 0.7 : 0));
          break;
        }
        case 'lance': {
          const couched = fighting || u.charge > 0 || (u.run && moving && u.order.k === 'attack');
          loc.makeRotationX(couched ? 1.5 : 0.15);
          loc.setPosition(0.28, 1.15, couched ? -0.9 + (sw > 0 ? Math.sin(f * Math.PI) * 0.4 : 0) : 0.1);
          break;
        }
        case 'sword': case 'axe': {
          const a = sw > 0 ? -0.9 + Math.sin(f * Math.PI * 0.9) * 2.6 : fighting ? -0.3 : 0.45;
          loc.makeRotationX(a); loc.setPosition(0.32, 1.1, 0.12);
          break;
        }
        case 'bow':
          if (fighting) { loc.makeRotationX(0.6); loc.setPosition(0.3, 1.1, 0.1); }
          else { loc.makeRotationY(0); loc.setPosition(-0.12, 1.4, 0.35); }
          break;
        case 'crossbow':
          loc.makeRotationX(fighting ? 0.4 : -0.1); loc.setPosition(0.12, 1.32, 0.12);
          break;
      }
      wm.setMatrixAt(this.iWeap[i], out.multiplyMatrices(tmp, loc));
    }
    for (const m of [this.mBody, this.mHead, this.mShield, this.mHorse, ...Object.values(this.mWeap)]) m.instanceMatrix.needsUpdate = true;

    // arrows in flight
    let a = 0;
    const d = this.dummy;
    for (const p of b.s.proj) {
      if (a >= 3000) break;
      const t = Math.min(1, (p.t + alpha * 0.05) / p.T);
      const dist = Math.hypot(p.x1 - p.x0, p.z1 - p.z0);
      const arc = Math.min(45, dist * (p.bolt ? 0.1 : 0.22));
      const h1 = p.y1 ?? T.height(p.x1, p.z1) + 0.8;
      const pos = (tt) => [p.x0 + (p.x1 - p.x0) * tt, p.y0 + (h1 - p.y0) * tt + arc * 4 * tt * (1 - tt), p.z0 + (p.z1 - p.z0) * tt];
      const [px, py, pz] = pos(t), [qx, qy, qz] = pos(Math.min(1, t + 0.02));
      d.position.set(px, py, pz);
      d.lookAt(qx + (qx === px && qz === pz ? 0.01 : 0), qy, qz);
      d.scale.setScalar(1);
      d.updateMatrix();
      this.mArrow.setMatrixAt(a++, d.matrix);
    }
    this.mArrow.count = a;
    this.mArrow.instanceMatrix.needsUpdate = true;

    // banners
    const sel = new Set(selected);
    U.forEach((u, k) => {
      const bn = this.banners[k];
      if (u.alive <= 0) { bn.sp.visible = false; return; }
      bn.sp.visible = true;
      const routing = u.state === 'rout' || u.state === 'shattered';
      const key = `${sel.has(u.id)}|${routing}|${u.state === 'waver'}`;
      if (key !== bn.key) {
        bn.key = key;
        const side = b.s.sides[u.side];
        if (bn.sp.material.map) bn.sp.material.map.dispose();
        const tex = new THREE.CanvasTexture(bannerCanvas(ICON[u.type], side.color, side.color2, { selected: sel.has(u.id), routing, waver: u.state === 'waver' }));
        tex.colorSpace = THREE.SRGBColorSpace;
        bn.sp.material.map = tex; bn.sp.material.needsUpdate = true;
      }
      const sc = Math.min(0.09, 0.045 + this.cam.dist / 9000) * (sel.has(u.id) ? 1.15 : 1);
      bn.sp.scale.set(sc * 0.75, sc, 1);
      bn.sp.material.sizeAttenuation = false;
      bn.sp.position.set(u.cx, T.height(u.cx, u.cz) + (u.T.cls === 'cav' ? 5 : 3.6) + this.upY(u), u.cz);
    });

    // selection outlines and previews
    this.rects(this.selLines, U.filter((u) => sel.has(u.id) && u.alive > 0).map((u) => ({ u, x: u.x, z: u.z, a: u.a, files: u.files })));
    const pv = (preview || []).map((p) => ({ u: U[p.id], ...p }));
    // show where moving units are headed
    for (const u of U) if (sel.has(u.id) && u.order.k === 'move' && !preview) pv.push({ u, x: u.order.x, z: u.order.z, a: u.order.a, files: u.order.files });
    this.rects(this.prevLines, pv);
    this.zone.visible = b.s.phase === 'deploy';
    if (this.siege) this.updateSiege(time);
    this.renderer.render(this.scene, this.camera);
  }

  upY(u) { return this.b.sg && this.b.sg.unitUp(u) ? this.b.s.siege.walk : 0; }

  rects(lines, list) {
    const T = this.b.terrain, pts = [];
    for (const r of list) {
      const u = r.u;
      const onWall = u.lv === 1 && r.x === u.x && r.z === u.z;
      const files = onWall ? u.wf : r.files;
      const w = Math.min(files, u.alive) * spacingOf(u), dpt = onWall ? Math.max(1, this.b.s.siege.thick - 1) : depthOf(u, files);
      const yo = onWall ? this.b.s.siege.walk : 0;
      const [fx, fz] = fwd(r.a), [rx, rz] = right(r.a);
      const P = (l, bk) => { const x = r.x + rx * l - fx * (onWall ? bk - dpt / 2 : bk), z = r.z + rz * l - fz * (onWall ? bk - dpt / 2 : bk); return [x, T.height(x, z) + 0.5 + yo, z]; };
      const c = [P(-w / 2, 0), P(w / 2, 0), P(w / 2, dpt), P(-w / 2, dpt)];
      // front edge thicker: draw it twice slightly apart, plus a facing tick
      const tip = P(0, -Math.min(6, w * 0.25));
      for (let k = 0; k < 4; k++) pts.push(...c[k], ...c[(k + 1) % 4]);
      pts.push(...P(-1.2, -0.2), ...tip, ...P(1.2, -0.2), ...tip);
    }
    lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    lines.geometry.computeBoundingSphere();
  }

  // ---------- picking ----------
  ground(sx, sy) {
    const ndc = new THREE.Vector3((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5);
    ndc.unproject(this.camera);
    const o = this.camera.position, dir = ndc.sub(o).normalize();
    const T = this.b.terrain;
    let prev = 0;
    for (let t = 1; t < 3000; t += Math.max(1, t * 0.02)) {
      const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t;
      if (y <= T.height(x, z)) {
        let lo = prev, hi = t;
        for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (o.y + dir.y * m <= T.height(o.x + dir.x * m, o.z + dir.z * m)) hi = m; else lo = m; }
        return { x: o.x + dir.x * hi, z: o.z + dir.z * hi };
      }
      prev = t;
    }
    return null;
  }

  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h];
  }

  pickUnit(sx, sy) {
    const b = this.b, S = b.s.sol, T = b.terrain;
    let best = null, bd = 30;
    for (const u of b.s.units) {
      if (u.alive <= 0) continue;
      const bh = T.height(u.cx, u.cz) + (u.T.cls === 'cav' ? 5 : 3.6) + this.upY(u);
      const p = this.project(u.cx, bh, u.cz);
      if (p) {
        // the banner is about 60px tall above its pole
        const dx = sx - p[0], dy = sy - (p[1] - 22);
        const d = Math.hypot(dx, dy * 0.7);
        if (d < bd) { bd = d; best = u; }
      }
      for (let q = 0; q < u.soldiers.length; q += 3) {
        const i = u.soldiers[q];
        if (S.al[i] !== 1) continue;
        const pp = this.project(S.x[i], T.height(S.x[i], S.z[i]) + 1 + (S.lv ? S.lv[i] * b.s.siege.walk : 0), S.z[i]);
        if (!pp) continue;
        const d = Math.hypot(sx - pp[0], sy - pp[1]) + 6;
        if (d < bd) { bd = d; best = u; }
      }
    }
    this.pickD = bd;
    return best;
  }

  // ---------- sieges ----------
  buildSiege(b) {
    const g = b.s.siege, T = b.terrain, scene = this.scene, W = WALLS[g.walls];
    const o = {};
    scene.add(new THREE.Mesh(M.settlementGeo(g, T, W), this.mat));
    const h0 = T.h0;
    // gates
    o.gates = g.gates.map((G) => {
      const grp = new THREE.Group();
      const h = W.stone ? g.walk - 2.2 : g.walk - 1.0;
      const geo = M.gateLeafGeo(G.w / 2, h + 0.6);
      const l = new THREE.Mesh(geo, this.mat), r = new THREE.Mesh(geo, this.mat);
      l.position.set(-G.w / 2, 0, 0); r.position.set(G.w / 2, 0, 0); r.scale.x = -1;
      grp.add(l, r);
      grp.position.set(G.x, h0 - 0.6, G.z);
      grp.rotation.y = Math.atan2(G.nx, G.nz);
      scene.add(grp);
      return { grp, l, r, open: 0 };
    });
    // ladders, rams and siege towers
    o.ladders = new THREE.InstancedMesh(M.ladderGeo(), this.mat, Math.max(2, (g.eq.ladders + g.ladders.length) * 2 + g.eng.length * 2 + 4));
    o.ladders.count = 0; o.ladders.frustumCulled = false;
    scene.add(o.ladders);
    o.eng = g.eng.map((E) => {
      const grp = new THREE.Group();
      let log = null, bridge = null;
      if (E.k === 'ram') {
        grp.add(new THREE.Mesh(M.ramGeo(), this.mat));
        log = new THREE.Mesh(M.ramLogGeo(), this.mat); grp.add(log);
      } else {
        const h = g.top + 1.2;
        grp.add(new THREE.Mesh(M.siegeTowerGeo(h), this.mat));
        bridge = new THREE.Group(); bridge.add(new THREE.Mesh(M.bridgeGeo(), this.mat));
        bridge.position.set(0, g.walk + 0.4, 2.9);
        grp.add(bridge);
      }
      scene.add(grp);
      return { grp, log, bridge };
    });
    // plaza capture ring and flag
    const P = g.plaza;
    o.ring = new THREE.Mesh(new THREE.RingGeometry(P.r - 0.9, P.r, 48), new THREE.MeshBasicMaterial({ color: 0xe7b54b, transparent: true, opacity: 0.75, depthWrite: false }));
    o.ring.rotation.x = -Math.PI / 2; o.ring.position.set(P.x, h0 + 0.35, P.z);
    o.fill = new THREE.Mesh(new THREE.RingGeometry(P.r - 0.9, P.r, 48, 1, 0, 0.001), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }));
    o.fill.rotation.x = -Math.PI / 2; o.fill.position.set(P.x, h0 + 0.4, P.z);
    o.pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 9, 5), new THREE.MeshLambertMaterial({ color: 0x5a4632 }));
    o.pole.position.set(P.x, h0 + 1.2 + 4.5, P.z);
    o.flagMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(b.s.sides[g.defender].color), side: THREE.DoubleSide });
    o.flag = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2), o.flagMat);
    o.flag.position.set(P.x + 1.65, h0 + 9.4, P.z);
    scene.add(o.ring, o.fill, o.pole, o.flag);
    o.capKey = -1;
    return o;
  }

  updateSiege(time) {
    const b = this.b, g = b.s.siege, T = b.terrain, o = this.siege, d = this.dummy;
    g.gates.forEach((G, k) => {
      const v = o.gates[k];
      v.grp.visible = !G.broken;
      const want = G.open ? 1.35 : 0;
      v.open += (want - v.open) * 0.08;
      v.l.rotation.y = -v.open; v.r.rotation.y = v.open;
    });
    // ladders: from the foot to the top of the wall face
    let n = 0;
    const up = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    for (const k of g.ladders) {
      const X = g.xp[k];
      const [x, z, nx, nz] = b.sg.loop.pt(X.p);
      for (let lane = 0; lane < X.lanes; lane++) {
        const fx = X.g[lane][0], fz = X.g[lane][1];
        // top: same lateral spot on the outer face
        const lat = (fx - x) * nx + (fz - z) * nz;
        const ox = fx - nx * (lat - g.thick / 2 - 0.15), oz = fz - nz * (lat - g.thick / 2 - 0.15);
        const y0 = T.height(fx, fz), y1 = T.h0 + g.top + 0.4;
        up.set(ox - fx, y1 - y0, oz - fz);
        const len = up.length();
        q.setFromUnitVectors(Y, up.normalize());
        d.position.set(fx, y0, fz); d.quaternion.copy(q); d.scale.set(1.2, len, 1.2);
        d.updateMatrix();
        o.ladders.setMatrixAt(n++, d.matrix);
      }
    }
    o.ladders.count = n;
    o.ladders.instanceMatrix.needsUpdate = true;
    d.quaternion.identity(); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
    g.eng.forEach((E, k) => {
      const v = o.eng[k];
      v.grp.position.set(E.x, T.height(E.x, E.z), E.z);
      v.grp.rotation.y = E.a;
      if (v.log) v.log.position.z = E.st === 'bash' ? 0.9 * Math.sin(Math.max(0, E.sw || 0) * Math.PI) - 0.4 : -0.4;
      if (v.bridge) v.bridge.rotation.x = E.st === 'dock' ? 0 : -Math.PI / 2;
    });
    // plaza: the ring fills in the attackers' colour as they hold it
    const f = g.capT / 60;
    const key = Math.round(f * 100);
    if (key !== o.capKey) {
      o.capKey = key;
      o.fill.geometry.dispose();
      o.fill.geometry = new THREE.RingGeometry(g.plaza.r - 0.9, g.plaza.r, 48, 1, Math.PI / 2, Math.max(0.001, f * Math.PI * 2));
      o.fill.material.color.set(b.s.sides[g.attacker].color);
      o.flagMat.color.set(b.s.sides[f >= 1 || b.s.siegeTaken ? g.attacker : g.defender].color);
    }
    o.flag.rotation.y = Math.sin(time * 1.7) * 0.25;
    o.ring.material.opacity = g.capT > 0 ? 0.55 + 0.3 * Math.sin(time * 5) : 0.75;
  }

  // what a tap on the screen hits: a gate, a stretch of wall (loop parameter), or nothing
  pickSiege(sx, sy) {
    const b = this.b, g = b.s.siege;
    if (!g || !g.walls) return null;
    const ndc = new THREE.Vector3((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.camera);
    const o = this.camera.position, dir = ndc.sub(o).normalize();
    const L = b.sg.loop;
    const test = (x, z, slack) => {
      for (let k = 0; k < g.gates.length; k++) {
        const G = g.gates[k];
        const rx = x - G.x, rz = z - G.z;
        if (Math.abs(rx * G.tx + rz * G.tz) < G.w / 2 + 3 && Math.abs(rx * G.nx + rz * G.nz) < g.thick / 2 + slack + 3) return { k: 'gate', g: k };
      }
      const [p, lat] = L.paramOf(x, z);
      if (Math.abs(lat) < g.thick / 2 + slack) return { k: 'wall', p, lat };
      return null;
    };
    // the top of the wall
    const Y = b.terrain.h0 + g.walk;
    if (Math.abs(dir.y) > 1e-4) {
      const t = (Y - o.y) / dir.y;
      if (t > 0) { const r = test(o.x + dir.x * t, o.z + dir.z * t, 1.2); if (r) return r; }
    }
    // the ground at its foot
    const gp = this.ground(sx, sy);
    return gp ? test(gp.x, gp.z, 6) : null;
  }

  camForward() {
    return [Math.sin(this.cam.yaw), Math.cos(this.cam.yaw)];
  }
}

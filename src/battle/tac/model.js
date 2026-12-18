// COMMAND BATTLE ("tac") — shared contract for all tac modules. Real-time squad tactics inspired by Close Combat-style games,
// scaled for a phone: 4-8 squads per side, <= ~70 bodies total, fixed 20 Hz sim, render at rAF.
//
// Files and owners (each module imports only what it needs from here and from the others' documented exports):
//   model.js    this file: shapes, constants, unit table. Agents may ADD fields/constants, never rename or remove.
//   geo.js      (sim agent)      grid queries: passable, coverAt, los, findPath
//   sim.js      (sim agent)      step(T, dt), order(T, sq, ord), callArty(T, side, kind, x, y), callAir(T, side, x, y), result(T)
//   scenario.js (scenario agent) makeBattle(o) -> T  (map generation + both forces)
//   ai.js       (scenario agent) aiStep(T, dt, side)  (enemy commander; also drives side 'A' when T.autoA, used by tests)
//   render.js   (render agent)   initRender(canvas), draw(T, dtReal)  (camera in T.cam)
//   index.js + hud.js (ui agent) startTac(o): overlay DOM, input, loop, HUD, result screen, test hook window.__tac
//
// o (from the campaign, same as the old battles): { mode:'atk'|'def', reg, A, D, comp?:{inf,tank,arty,heli,drone}, b? }
//   ecomp?: enemy comp override (tests); default derives it from D vs A.
//   A = player strength, D = enemy strength. Finish by calling ledResult(o, won, hpFrac, kills) from core/sim.js exactly once.
//
// WORLD: units are world pixels at zoom 1. Map is portrait: T.W x T.H (default 960 x 1600). Grid cell CS = 20 px.
// Player ('A') deploys at the bottom (high y), enemy ('E') at the top. Angles in radians, 0 = +x, PI/2 = +y (down).

export const CS = 20, MAP_W = 960, MAP_H = 1600, TICK = 0.05; // sim step in seconds
// terrain codes in T.c (Uint8Array gw*gh)
export const TR = { OPEN: 0, ROAD: 1, TREES: 2, BUILD: 3, WALL: 4, WATER: 5, CRATER: 6, RUBBLE: 7, HEDGE: 8, FIELD: 9, TRENCH: 10 };
// per terrain: cover (0..1 damage reduction for infantry in it), blk (0..1 LOS blocking per cell crossed), inf/veh move cost (0 = impassable)
export const TERR = [
  { n: 'open', cover: 0, blk: 0, inf: 1, veh: 1 },
  { n: 'road', cover: 0, blk: 0, inf: 0.8, veh: 0.6 },
  { n: 'trees', cover: 0.4, blk: 0.35, inf: 1.4, veh: 2.5 },
  { n: 'building', cover: 0.7, blk: 1, inf: 1.6, veh: 0 },
  { n: 'wall', cover: 0.55, blk: 0.25, inf: 1.8, veh: 0 },
  { n: 'water', cover: 0, blk: 0, inf: 0, veh: 0 },
  { n: 'crater', cover: 0.3, blk: 0, inf: 1.3, veh: 1.6 },
  { n: 'rubble', cover: 0.5, blk: 0.3, inf: 1.6, veh: 2 },
  { n: 'hedge', cover: 0.25, blk: 0.6, inf: 1.5, veh: 1.8 },
  { n: 'field', cover: 0.1, blk: 0.15, inf: 1.1, veh: 1.1 },
  { n: 'trench', cover: 0.6, blk: 0, inf: 1.15, veh: 2.2 }, // dug by defending infantry before the battle
];

// Squad kinds. men = bodies; rng px; rof shots/s per man; dmg vs infantry (hp is 1 per man); sup = suppression added per shot near target;
// at = anti-armor penetration (0 = can't hurt tanks); arm = vehicle armor {f,s,r} (front/side/rear, compare to at); spd px/s walking.
export const KIND = {
  rifle:  { n: 'Rifle squad',  men: 6, rng: 260, rof: 0.7, dmg: 0.16, sup: 4,  at: 0,   spd: 26, cost: 3 },
  mg:     { n: 'MG team',      men: 3, rng: 320, rof: 4,   dmg: 0.07, sup: 9,  at: 0,   spd: 20, cost: 3 },
  at:     { n: 'AT team',      men: 2, rng: 340, rof: 0.12,dmg: 0.5,  sup: 12, at: 9,   spd: 22, cost: 4 },
  mortar: { n: 'Mortar team',  men: 3, rng: 700, rof: 0.15,dmg: 0.6,  sup: 30, at: 1,   spd: 18, cost: 4, indirect: 1, minRng: 120 },
  sniper: { n: 'Sniper',       men: 1, rng: 460, rof: 0.25,dmg: 0.9,  sup: 10, at: 0,   spd: 24, cost: 3 },
  tank:   { n: 'Tank',         men: 0, rng: 420, rof: 0.22,dmg: 0.9,  sup: 30, at: 10,  spd: 40, cost: 8, veh: 1, hp: 3, arm: { f: 12, s: 7, r: 4 }, mg: 1 },
  ifv:    { n: 'IFV',          men: 0, rng: 340, rof: 1.2, dmg: 0.25, sup: 10, at: 5,   spd: 48, cost: 6, veh: 1, hp: 2, arm: { f: 7, s: 4, r: 3 } },
  // AIR (fly:1): straight-line movement over everything, sees over trees/buildings (LOS 1 to/from air), never captures flags, immune to
  // blasts/indirect fire, ignored by victory/strength counts. alt = altitude in px (render shadow offset).
  // heli: gun (rng/rof/dmg/sup, anti-infantry) + `msl` guided missiles (anti-armor, at, limited ammo); out of missiles (or ordered to
  //   retreat) -> flies to its pad (hx,hy) and rearms for `rearm` s (s.rr = 'go'|'arm', s.rt = seconds left), +1 hp repaired.
  heli:   { n: 'Attack helicopter', men: 0, rng: 380, rof: 2, dmg: 0.2, sup: 14, at: 13, spd: 90, cost: 7, veh: 1, fly: 1, alt: 16, hp: 3, arm: { f: 0, s: 0, r: 0 }, msl: 8, mslRng: 520, rearm: 30 },
  // drone: orbits its order point (r `orb`), reveals every enemy within `eye` of the orbit centre, fires one precision missile every `mcd` s
  drone:  { n: 'Recon-strike drone', men: 0, rng: 460, rof: 0, dmg: 0, sup: 0, at: 14, spd: 60, cost: 5, veh: 1, fly: 1, alt: 60, hp: 2, arm: { f: 0, s: 0, r: 0 }, orb: 110, eye: 430, mcd: 20 },
};
// chance per shot to hit an air target and damage per hit, by shooter kind (vs drone: only at/heli/ifv, chance x0.3). Tank = coax MG.
export const AA = { rifle: [0.05, 0.07], mg: [0.06, 0.05], at: [0.3, 1.0], sniper: [0.05, 0.15], tank: [0.06, 0.06], ifv: [0.15, 0.35], heli: [0.12, 0.3] };
// off-map support. Artillery fires RANGE_SHOTS spotting rounds (scatter shrinking) then a barrage.
export const SUPPORT = { arty: { cd: 45, delay: 4, rangeShots: 2, rounds: 8, r: 70 }, smoke: { cd: 25, delay: 3, life: 30, r: 60 }, air: { cd: 60, delay: 5, r: 90 },
  rkt: { cd: 75, delay: 3, rounds: 6, r: 45 } }; // rkt = rocket artillery (HIMARS/Tornado-S): no ranging, tight precise salvo, big vs vehicles
export const MORALE = { pin: 60, brk: 85, rec: 8 }; // suppression >= pin -> 'pinned' (no move, half fire); >= brk -> 'broken' (retreats); recovery per s out of fire

/* T (battle state) shape — scenario.js builds it, sim mutates it, render/hud read it:
T = {
  o, mode, bio:'temperate'|'desert'|'snow'|'urban'|'jungle', W, H, gw, gh,
  c: Uint8Array terrain, h: Float32Array height 0..1 (hills: higher sees over trees, +range), sm: Float32Array smoke density (sim writes),
  bld: [{ x, y, w, h, hp, roof:0|1 }],          // buildings (cells also marked BUILD); roof drawn unless own troops inside
  props: [{ k:'tree'|'rock'|'car'|'crate'|'sandbag'|'wire'|'tankTrap', x, y, a, s }], // decoration (render) — scenario places
  obj: [{ id:'A'|'B'|'C', name, x, y, r, own:'A'|'E'|null, cap:-1..1 }],   // capture flags; cap>0 drifts toward A
  dz: { A:{x,y,w,h}, E:{x,y,w,h} },            // deployment zones
  sq: [Squad], ent: [] (unused, reserved),
  shells: [{ side, kind:'he'|'smoke'|'mortar'|'ranging'|'bomb', x, y, t }],   // incoming, t = seconds to impact
  fx: [{ k:'tracer'|'flash'|'boom'|'smoke'|'dust'|'hit'|'shell', x, y, x2?, y2?, s?, life, l0 }], // transient visuals (sim pushes, render consumes, cap 300)
  wrecks: [{ x, y, a, k }], craters: [{ x, y, r }],
  sup: { A:{ arty:cdLeft, smoke, air, rkt, n:{arty,smoke,air,rkt} (uses left) }, E:{...} },
  msl: [{ side, kind:'rocket'|'missile', x, y (impact), sx, sy (launch), t (s to impact), t0 (flight time), tgt? }], // rockets/guided missiles in flight
  st: { A:{ arty, mortar, rkt, msl, air }, E:{...} },  // rounds landed per side (stats for tests/report)
  msgs: [{ t:'text', side, x?, y? , life }],   // callouts for HUD ("MG team pinned", "Tank knocked out")
  time, limit (s, e.g. 480), paused:0|1, speed:1|2, won:null|true|false, end:0|1,
  kills:{ A, E }, lost:{ A, E }, start:{ A: totalStrength, E },
  cam:{ x, y, z }, sel: [squad ids], autoA:0|1, seed,
  tpl: 'cross'|'ridge'|'river'|'town'|'forest' (map template), bridges: [{x,y,w,h}] (ROAD cells over the river), ai: { A?, E? } (ai.js private state),
};
Squad = {
  id, side, kind, name, x, y (squad centre), a,
  men: [{ x, y, a, hp:0..1, st:'ok'|'down'|'dead', cd, fire:0..1 (muzzle flash timer) }],   // [] for vehicles
  veh: null | { x, y, a, ta (turret angle), hp, cd, fire },
  ord: { t:'idle'|'move'|'fast'|'attack'|'hold'|'retreat'|'sneak', x, y, tgt (squad id), path:[[x,y],...] },
  sup:0..100, state:'ok'|'pinned'|'broken'|'routed'|'dead', ammo:0..1, vet:0..3,
  seen:0|1 (visible to the player; enemies outside LOS stay hidden as last-known ghost), lx, ly (last known pos),
  tgt (current target id), str (0..1 strength left),
  hx, hy (spawn/home position), dug?:1 (started dug in at an objective),
  msl? (heli missiles left), rr?:'go'|'arm' (heli rearming), rt? (rearm s left), oc?:{x,y} (drone orbit centre), mt? (drone s to next missile),
};
*/
export const alive = s => s.state !== 'dead';
export const sqById = (T, id) => T.sq.find(s => s.id === id);
export const cell = (T, x, y) => { const i = Math.floor(x / CS), j = Math.floor(y / CS); return i < 0 || j < 0 || i >= T.gw || j >= T.gh ? -1 : j * T.gw + i; };
export const terr = (T, x, y) => { const k = cell(T, x, y); return k < 0 ? TR.WATER : T.c[k]; };
export const rnd = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); // seeded RNG for map gen
/* sim additions (sim agent): Squad.seenE/lxE/lyE = E-side spotting of A squads (AI reads these); man.dt = time of death (bodies stay, fade by age);
   n0 = starting men; fx k 'plane' (x,y -> x2,y2 flight line, progress = 1 - life/l0); sim ages fx/msgs life each tick (render should not decrement);
   underscore fields on T/squads (_K, _t, _vis, ...) are sim scratch. T.c cells may turn into CRATER under shellfire. */

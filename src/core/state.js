// Strategic model: plain JSON state (saved) + shared runtime state (not saved).
import WORLD from '../data/world.json';

export { WORLD };
export const RANKS = ['Second Lieutenant', 'First Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel', 'Brigadier General', 'Major General', 'Lieutenant General', 'General'];
export const AB = ['2LT', '1LT', 'CPT', 'MAJ', 'LTC', 'COL', 'BG', 'MG', 'LTG', 'GEN'];
export const RXP = [0, 120, 320, 650, 1100, 1700, 2500, 3500, 4800, 6500];
// Units: c cost, p base strength, b building that trains it (its rank gate is the building's r).
export const U = {
  inf: { n: 'Infantry squad', c: 100, p: 1, b: 'barracks' },
  tank: { n: 'M1 Abrams', c: 500, p: 6, b: 'motor' },
  arty: { n: 'HIMARS', c: 900, p: 10, b: 'arty' },
  heli: { n: 'AH-64 Apache', c: 1400, p: 15, b: 'air' },
  drone: { n: 'MQ-9 Reaper', c: 3000, p: 32, b: 'drone' },
};
export const UK = Object.keys(U);
export const BL = {
  hq: { n: 'Command HQ', d: '+12 funds per second per level', c: 300, r: 0 },
  barracks: { n: 'Barracks', d: 'Trains infantry. +25% infantry strength per level', c: 250, r: 0 },
  motor: { n: 'Motor pool', d: 'Builds Abrams tanks. +25% tank strength per level', c: 900, r: 1 },
  aa: { n: 'AA defense', d: 'Cuts bomber raid damage by 25% per level', c: 700, r: 1 },
  arty: { n: 'Artillery park', d: 'Builds HIMARS launchers. +25% per level', c: 1600, r: 2 },
  air: { n: 'Airfield', d: 'Builds Apache helicopters. +25% per level', c: 2500, r: 3 },
  drone: { n: 'Drone ops', d: 'Builds Reaper drones. +25% per level', c: 6000, r: 5 },
};
// Abilities: r rank, c cost, cd cooldown (s), f share of enemy strength destroyed, m minimum damage.
export const ABL = {
  air: { n: 'Airstrike', d: 'Jets hit an enemy region: -15% strength', r: 1, c: 400, cd: 20, f: 0.15, m: 4 },
  para: { n: 'Paratroopers', d: 'Drop your picked force up to 2 regions behind the front', r: 2, c: 600, cd: 45 },
  missile: { n: 'Cruise missiles', d: 'Strike any enemy region: -30% strength', r: 4, c: 1500, cd: 40, f: 0.3, m: 10 },
  b2: { n: 'B-2 strike', d: 'Stealth bombers: -50% strength', r: 6, c: 4000, cd: 90, f: 0.5, m: 25 },
};
// Income per region per second (HANDOFF: US ~6, big European economies ~5, others 2-4).
export const INC = {
  use: 7, usm: 6, tex: 6, usw: 6, ala: 2, cnw: 3, cne: 3, mex: 3, cam: 2, col: 3, per: 2, bra: 4, arg: 3,
  uk: 5, fra: 5, ibe: 4, ger: 5, ita: 4, bal: 3, sca: 3, pol: 3, ukr: 3, tur: 4, mos: 6, vol: 4, sib: 3, rfe: 2,
  kaz: 3, mng: 2, lev: 3, irn: 3, sau: 4, maf: 2, egy: 3, sah: 2, eth: 2, con: 2, saf: 3, afp: 2, ind: 5,
  chn: 5, chs: 5, kor: 4, jpn: 5, sea: 3, phl: 2, ins: 3, aus: 4,
};
export const FORT = [600, 1500, 3500]; // fortify cost per level, +30% defense each

// Regions: key -> [name, labelX, labelY] in world units (map is WORLD.w x WORLD.h)
export const RG = {};
for (const k in WORLD.regions) { const r = WORLD.regions[k]; RG[k] = [r.n, r.lx, r.ly]; }
export const HQ = 'use', CAPITAL = 'mos';
export const ED = [...WORLD.land, ...WORLD.sea];
export const SEA_SET = new Set(WORLD.sea.map(([a, b]) => a + '|' + b));
export const NB = {};
for (const k in RG) NB[k] = [];
for (const [a, b] of ED) { if (!NB[a].includes(b)) NB[a].push(b); if (!NB[b].includes(a)) NB[b].push(a); }
export const TOTAL = Object.keys(RG).length;

// Starting map (HANDOFF step 3). [owner, strength]; others neutral.
export const START = {
  use: ['A', 20], usm: ['A', 8], tex: ['A', 8], usw: ['A', 8], ala: ['A', 8], cnw: ['A', 6], cne: ['A', 6],
  uk: ['A', 10], fra: ['A', 10], ibe: ['A', 7], ger: ['A', 12], ita: ['A', 8], sca: ['A', 12], jpn: ['A', 10], aus: ['A', 6],
  mos: ['E', 60], vol: ['E', 30], sib: ['E', 22], rfe: ['E', 22], kaz: ['E', 25], mng: ['E', 18],
  chn: ['N', 70], chs: ['N', 45], ind: ['N', 60], tur: ['N', 35], bra: ['N', 35],
};
export const ZERO = () => ({ inf: 0, tank: 0, arty: 0, heli: 0, drone: 0 });

export function fresh() {
  const r = {};
  for (const k in RG) {
    const s = START[k]; r[k] = { o: s ? s[0] : 'N', p: s ? s[1] : 14 + Math.round(Math.random() * 10) };
    if (r[k].o === 'A') r[k].comp = { ...ZERO(), inf: r[k].p };
  }
  return { v: 3, f: 800, xp: 0, t: 0, nx: 40, na: 12, nr: 150, ne: 8, b: { hq: 1, barracks: 1, motor: 0, aa: 0, arty: 0, air: 0, drone: 0 },
    res: { ...ZERO(), inf: 10 }, r, log: [], cd: { air: 0, para: 0, missile: 0, b2: 0 }, ord: [], sup: 180, won: 0, ts: Date.now() };
}

const KEY = 'warfront3';
function load(key = KEY) {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(key)); } catch (e) { /* storage blocked */ }
  if (!s || s.v !== 3 || !s.r || !s.b || Object.keys(RG).some(k => !s.r[k])) return null;
  return s;
}
// Saved: the model plus battles and moves in flight (so troops on the road survive a reload).
export const save = () => { try { G.S.ts = Date.now(); localStorage.setItem(KEY, JSON.stringify({ ...G.S, bt: G.B, mv: G.moves })); } catch (e) { /* ignore */ } };

// Shared runtime state. G.S is the saved model; the rest is per-session.
// B: active battles [{side:'A'|'E', from, to, atk, def, prog, t, dur, comp?(allied attackers), d0, ai?}]
// moves: things travelling [{side, kind:'convoy'|'reinf'|'para'|'bomber', from, to, t, dur, units, pw?, at?, ab?}]
const L0 = load();
export const G = { S: L0 || fresh(), B: (L0 && L0.bt) || [], moves: (L0 && L0.mv) || [], sel: null, force: ZERO(), paused: false, over: false, away: false };
delete G.S.bt; delete G.S.mv;

// ---- save slots (the autosave above is the running game; slots are manual snapshots) ----
const SLOT = n => KEY + '-slot' + n;
export function saveSlot(n) { try { save(); localStorage.setItem(SLOT(n), localStorage.getItem(KEY)); return true; } catch (e) { return false; } }
export function loadSlot(n) {
  const s = load(SLOT(n)); if (!s) return false;
  G.B = s.bt || []; G.moves = s.mv || []; delete s.bt; delete s.mv; s.ts = Date.now(); // no offline payout for slot time
  G.S = s; G.sel = null; G.force = ZERO(); G.over = false; save(); return true;
}
export function slotInfo(n) {
  const s = load(SLOT(n)); if (!s) return null;
  return { rank: rank0(s.xp), t: s.t, own: Object.values(s.r).filter(r => r.o === 'A').length, ts: s.ts };
}
export function clearSlot(n) { try { localStorage.removeItem(SLOT(n)); } catch (e) { /* ignore */ } }
const rank0 = xp => { let i = 0; while (i < 9 && xp >= RXP[i + 1]) i++; return i; };

// ---- derived helpers ----
export const rank = () => { let i = 0; while (i < 9 && G.S.xp >= RXP[i + 1]) i++; return i; };
// Strength of one unit: base x building level (+25%/level) x rank (+5%/rank).
export const sp = u => U[u].p * (1 + 0.25 * Math.max(0, (G.S.b[U[u].b] || 1) - 1)) * (1 + 0.05 * rank());
export const upw = u => (G.S.b[U[u].b] ? sp(u) : 0); // 0 = cannot recruit yet
export const cpow = c => UK.reduce((s, u) => s + (c[u] || 0) * sp(u), 0);
export const fpow = cpow;
export const scale = (c, f) => { for (const u of UK) c[u] = (c[u] || 0) * Math.max(0, f); return c; };
export const addc = (a, b, f = 1) => { for (const u of UK) a[u] = (a[u] || 0) + (b[u] || 0) * f; return a; };
export const sync = r => { if (r.comp) r.p = cpow(r.comp); if (!Number.isFinite(r.p) || r.p < 0) r.p = 0; };
// Remove x strength from a region (allied losses come off the composition proportionally).
export const hit = (r, x) => { if (r.comp) { scale(r.comp, r.p > 0 ? 1 - x / r.p : 0); sync(r); } else r.p = Math.max(0, r.p - x); };
// Unit mix for any region or strength (enemy/neutral: by strength and game time). For map tokens.
export function mix(p) {
  const t = Math.min(1, G.S.t / 1800), w = { inf: 1, tank: 0.3 + t, arty: p > 20 ? 0.2 + t * 0.6 : 0, heli: p > 35 ? 0.1 + t * 0.5 : 0, drone: p > 60 ? t * 0.4 : 0 };
  const sw = UK.reduce((s, u) => s + w[u], 0), c = ZERO();
  for (const u of UK) c[u] = p * w[u] / sw / U[u].p;
  return c;
}
export const compOf = k => { const r = G.S.r[k]; return r.comp || mix(r.p); };
export const cnt = o => Object.values(G.S.r).filter(x => x.o === o).length;
export const inc = () => { let s = 12 * (G.S.b.hq - 1); for (const k in G.S.r) if (G.S.r[k].o === 'A') s += (INC[k] || 2) * (G.S.r[k].req > G.S.t ? 0.5 : 1); return s; };
export const fm = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : Math.floor(n).toLocaleString();
export const nm = k => RG[k][0];
export const odds = (a, d) => a <= 0 ? 0 : a * a / (a * a + d * d);
export const front = k => NB[k].some(n => G.S.r[n].o === 'A');
export const busy = k => G.B.find(b => b.to === k);
// Travel time between two regions: 2-6 s by distance (map wraps east-west).
export function travel(a, b) {
  const [, x1, y1] = RG[a], [, x2, y2] = RG[b]; let dx = Math.abs(x1 - x2); dx = Math.min(dx, WORLD.w - dx);
  return Math.max(2, Math.min(6, 2 + Math.hypot(dx, y1 - y2) / 220));
}
// Hops from the nearest allied region (for paratroopers).
export function hops(k) { if (G.S.r[k].o === 'A') return 0; if (front(k)) return 1; return NB[k].some(front) ? 2 : 9; }

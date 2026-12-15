// Strategic model: plain JSON state (saved) + shared runtime state (not saved).
import WORLD from '../data/world.json';

export { WORLD };
export const RANKS = ['Second Lieutenant', 'First Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel', 'Brigadier General', 'Major General', 'Lieutenant General', 'General'];
export const AB = ['2LT', '1LT', 'CPT', 'MAJ', 'LTC', 'COL', 'BG', 'MG', 'LTG', 'GEN'];
export const RXP = [0, 100, 250, 500, 900, 1500, 2400, 3600, 5200, 7500];
export const U = {
  inf: { n: 'Infantry squad', c: 100, p: 1, b: 'barracks' },
  tank: { n: 'M1 Abrams', c: 600, p: 6, b: 'motor' },
  heli: { n: 'AH-64 Apache', c: 1500, p: 16, b: 'air' },
  drone: { n: 'MQ-9 Reaper', c: 3500, p: 40, b: 'drone' },
};
export const BL = {
  hq: { n: 'Command HQ', d: '+10 funds per second per level', c: 300, r: 0 },
  barracks: { n: 'Barracks', d: 'Trains infantry. +25% infantry strength per level', c: 250, r: 0 },
  motor: { n: 'Motor pool', d: 'Builds Abrams tanks. +25% tank strength per level', c: 900, r: 1 },
  air: { n: 'Airfield', d: 'Builds Apache helicopters. +25% per level', c: 2500, r: 3 },
  drone: { n: 'Drone ops', d: 'Builds Reaper drones. +25% per level', c: 6000, r: 5 },
};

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
  use: ['A', 14], usm: ['A', 8], tex: ['A', 8], usw: ['A', 8], ala: ['A', 4], cnw: ['A', 5], cne: ['A', 6],
  uk: ['A', 10], fra: ['A', 10], ibe: ['A', 7], ger: ['A', 12], ita: ['A', 8], sca: ['A', 7], jpn: ['A', 9], aus: ['A', 6],
  mos: ['E', 40], vol: ['E', 30], sib: ['E', 22], rfe: ['E', 22], kaz: ['E', 25], mng: ['E', 18],
  chn: ['N', 35], chs: ['N', 35], ind: ['N', 60], tur: ['N', 35], bra: ['N', 35],
};
export const ZERO = () => ({ inf: 0, tank: 0, heli: 0, drone: 0 });

export function fresh() {
  const r = {};
  for (const k in RG) { const s = START[k]; r[k] = { o: s ? s[0] : 'N', p: s ? s[1] : 6 + Math.round(Math.random() * 10) }; }
  return { v: 2, f: 800, xp: 0, t: 0, nx: 20, b: { hq: 1, barracks: 1, motor: 0, air: 0, drone: 0 }, res: { inf: 10, tank: 0, heli: 0, drone: 0 }, r, log: [] };
}

const KEY = 'warfront2';
function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* storage blocked */ }
  if (!s || !s.r || !s.b || Object.keys(RG).some(k => !s.r[k])) return null;
  return s;
}
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(G.S)); } catch (e) { /* ignore */ } };

// Shared runtime state. G.S is the saved model; the rest is per-session.
// B: active battles [{side:'A'|'E', from, to, atk, t, dur}]
export const G = { S: load() || fresh(), B: [], sel: null, force: ZERO(), paused: false, over: false };

// ---- derived helpers ----
export const rank = () => { let i = 0; while (i < 9 && G.S.xp >= RXP[i + 1]) i++; return i; };
export const upw = k => { const l = G.S.b[U[k].b]; return l ? U[k].p * (1 + 0.25 * (l - 1)) * (1 + 0.05 * rank()) : 0; };
export const cnt = o => Object.values(G.S.r).filter(x => x.o === o).length;
export const inc = () => 8 + 2 * cnt('A') + 10 * (G.S.b.hq - 1);
export const fm = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : Math.floor(n).toLocaleString();
export const nm = k => RG[k][0];
export const fpow = f => Object.keys(f).reduce((s, k) => s + f[k] * upw(k), 0);
export const odds = (a, d) => a <= 0 ? 0 : a * a / (a * a + d * d);
export const front = k => NB[k].some(n => G.S.r[n].o === 'A');
export const busy = k => G.B.find(b => b.to === k);

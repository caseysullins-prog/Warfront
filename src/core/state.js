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
  motor: { n: 'Motor pool', d: '', c: 900, r: 1 },
  aa: { n: 'AA defense', d: 'Cuts bomber raid damage by 25% per level', c: 700, r: 1 },
  arty: { n: 'Artillery park', d: '', c: 1600, r: 2 },
  air: { n: 'Airfield', d: '', c: 2500, r: 3 },
  drone: { n: 'Drone ops', d: '', c: 6000, r: 5 },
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
// Key regions: the holder (you or the AI) gets a bonus that stacks up to 3 of a kind, 2.5% each.
export const SPC = { tex: 'oil', sau: 'oil', sib: 'oil', col: 'oil', usm: 'ind', ger: 'ind', vol: 'ind', jpn: 'ind', ind: 'man', bra: 'man', ukr: 'man', chn: 'man' };
export const SPN = { oil: ['Oil fields', 'Vehicles 2.5% cheaper'], ind: ['Industrial hub', 'Buildings and research 2.5% cheaper'], man: ['Manpower centre', 'Infantry 2.5% cheaper'] };
const mineK = (k, o, fc) => G.S.r[k].o === o && (o === 'A' || (G.S.r[k].fc | 0) === (fc | 0));
export const spc = (t, o = 'A', fc) => Math.min(3, Object.keys(SPC).filter(k => SPC[k] === t && mineK(k, o, fc)).length);
export const spOff = (t, o, fc) => 1 - 0.025 * spc(t, o, fc); // small on purpose: the balance is tight
// World Conquest: holding a whole continent adds 4% income each, like Risk.
export const CONT = { 'North America': ['use', 'usm', 'tex', 'usw', 'ala', 'cnw', 'cne', 'mex', 'cam'], 'South America': ['col', 'per', 'bra', 'arg'],
  Europe: ['uk', 'fra', 'ibe', 'ger', 'ita', 'bal', 'sca', 'pol', 'ukr'], Africa: ['maf', 'egy', 'sah', 'eth', 'con', 'saf'], 'Middle East': ['tur', 'lev', 'irn', 'sau', 'afp'],
  'Russia and Central Asia': ['mos', 'vol', 'sib', 'rfe', 'kaz', 'mng'], 'Asia-Pacific': ['ind', 'chn', 'chs', 'kor', 'jpn', 'sea', 'phl', 'ins', 'aus'] };
export const contsOf = (o, fc) => MODE.fac ? Object.keys(CONT).filter(c => CONT[c].every(k => mineK(k, o, fc))) : [];
// Main export of each region; building its export building adds income. [building, $/s, cost] (both x MODE.incMul)
export const EXT = { oil: ['Oil refinery', 4, 1200], tech: ['Tech park', 5, 1800], mfg: ['Factory', 3, 900], min: ['Mine', 3, 900], grain: ['Farm co-op', 2, 500], trade: ['Port', 3, 1000] };
export const EXN = { oil: 'Oil', tech: 'Technology', mfg: 'Manufacturing', min: 'Minerals', grain: 'Grain', trade: 'Trade' };
export const EXP = { use: 'tech', usm: 'mfg', tex: 'oil', usw: 'tech', ala: 'oil', cnw: 'min', cne: 'mfg', mex: 'mfg', cam: 'grain', col: 'oil', per: 'min', bra: 'grain', arg: 'grain',
  uk: 'trade', fra: 'mfg', ibe: 'trade', ger: 'mfg', ita: 'mfg', bal: 'trade', sca: 'oil', pol: 'mfg', ukr: 'grain', tur: 'trade', mos: 'tech', vol: 'oil', sib: 'oil', rfe: 'min',
  kaz: 'oil', mng: 'min', lev: 'trade', irn: 'oil', sau: 'oil', maf: 'grain', egy: 'trade', sah: 'min', eth: 'grain', con: 'min', saf: 'min', afp: 'oil', ind: 'tech',
  chn: 'mfg', chs: 'mfg', kor: 'tech', jpn: 'tech', sea: 'trade', phl: 'grain', ins: 'oil', aus: 'min' };
// Tech tree: 4 branches x 4 tiers. Tier t needs rank t and the tier above. id = branch + tier ('a0'); 'doc' = faction doctrine.
export const TECH = {
  a: ['Armour', [['Hardened hulls', 'Tanks +15% strength'], ['Mass production', 'Tanks cost 20% less'], ['Reactive armour', 'Your troops take 10% less damage in battle'], ['Spearhead', 'Your attacks deal 20% more damage']]],
  f: ['Fires', [['Rapid reload', 'Support abilities recharge 25% faster'], ['Extended range', 'Airstrikes and missiles hit 25% harder'], ['Counter-battery', 'Your defenders deal 20% more damage'], ['Precision rounds', 'Artillery +25% strength']]],
  r: ['Air', [['Drone line', 'Drones cost 20% less'], ['Rotor crews', 'Helicopters +20% strength'], ['Air defence', 'Bomber raids do half damage'], ['Air superiority', 'Helicopters and drones +15% strength']]],
  e: ['Economy', [['Export logistics', 'Export buildings earn 25% more'], ['Industrial base', 'Export buildings cost 25% less'], ['Trade routes', 'All income +10%'], ['War bonds', '+$300 for every region you capture']]],
};
export const TC = [500, 1200, 2500, 4500, 8000], TD = [40, 70, 100, 140, 200]; // cost (x incMul) and seconds per tier; [4] = doctrine (needs rank 5 + two tier-4 techs)
// Doctrines by faction index (Operation Liberty uses the Atlantic Coalition's, Iron Tide the Iron Pact's).
export const DOC = [['Steel Avalanche', 'Tanks +25% strength'], ['Air Assault', 'Helicopters +30% strength, paratroopers recharge twice as fast'], ['Precision Fires', 'Airstrikes, missiles and bombers hit 50% harder'],
  ['Swarm Doctrine', 'Drones cost half'], ['Oil Wealth', 'Export buildings earn 50% more'], ['Jungle Warfare', 'Your regions defend 25% harder'], ['Bush War', 'Infantry +40% strength, your regions defend 20% harder']];
export const FORT = [600, 1500, 3500]; // fortify cost per level, +30% defense each

// Regions: key -> [name, labelX, labelY] in world units (map is WORLD.w x WORLD.h)
export const RG = {};
for (const k in WORLD.regions) { const r = WORLD.regions[k]; RG[k] = [r.n, r.lx, r.ly]; }
export let HQ = 'use', CAPITAL = 'mos';
export const ED = [...WORLD.land, ...WORLD.sea];
export const SEA_SET = new Set(WORLD.sea.map(([a, b]) => a + '|' + b));
export const NB = {};
for (const k in RG) NB[k] = [];
for (const [a, b] of ED) { if (!NB[a].includes(b)) NB[a].push(b); if (!NB[b].includes(a)) NB[b].push(a); }
export const TOTAL = Object.keys(RG).length;

// Starting maps. [owner, strength]; others neutral. 'A' is always the player, 'E' the enemy AI.
const BIG_NEUTRALS = { chn: ['N', 70], chs: ['N', 45], ind: ['N', 60], tur: ['N', 35], bra: ['N', 35] };
const START_PACT = {
  mos: ['A', 40], vol: ['A', 22], sib: ['A', 16], rfe: ['A', 14], kaz: ['A', 16], mng: ['A', 12],
  use: ['E', 60], usm: ['E', 20], tex: ['E', 18], usw: ['E', 18], ala: ['E', 10], cnw: ['E', 10], cne: ['E', 12],
  uk: ['E', 18], fra: ['E', 18], ibe: ['E', 12], ger: ['E', 22], ita: ['E', 14], sca: ['E', 16], jpn: ['E', 16], aus: ['E', 10], ...BIG_NEUTRALS,
};
export const START = {
  use: ['A', 20], usm: ['A', 8], tex: ['A', 8], usw: ['A', 8], ala: ['A', 8], cnw: ['A', 6], cne: ['A', 6],
  uk: ['A', 10], fra: ['A', 10], ibe: ['A', 7], ger: ['A', 12], ita: ['A', 8], sca: ['A', 12], jpn: ['A', 10], aus: ['A', 6],
  mos: ['E', 60], vol: ['E', 30], sib: ['E', 22], rfe: ['E', 22], kaz: ['E', 25], mng: ['E', 18],
  chn: ['N', 70], chs: ['N', 45], ind: ['N', 60], tur: ['N', 35], bra: ['N', 35],
};

// ---- game modes: same engine, different side, map, names and save ----
export const MODES = {
  liberty: { id: 'liberty', kit: 'liberty', n: 'Operation Liberty', side: 'USA', p: 'Allied', pp: 'the Allies', e: 'Iron Pact', hq: 'use', cap: 'mos', key: 'warfront3', start: START,
    core: ['mos', 'vol', 'sib', 'rfe', 'kaz', 'mng'], view: ['usw', 'use', 'uk', 'mos', 'tur', 'sca'], eProd: 1, eGap: 45,
    blurb: 'Lead the US-led Allies against the Iron Pact. Capture Moscow to win.',
    intro: 'War has broken out. The Iron Pact is pushing west and you have been handed a US command.',
    ranks: RANKS.slice(), ab: AB.slice(), units: { inf: 'Infantry squad', tank: 'M1A2 Abrams', arty: 'M142 HIMARS', heli: 'AH-64 Apache', drone: 'MQ-9 Reaper' }, b2: 'B-2 strike',
    short: { inf: 'Inf', tank: 'Abrams', arty: 'HIMARS', heli: 'Apache', drone: 'Reaper', at: 'Javelin' },
    kind: { inf: 'Infantry', tank: 'Main battle tank', arty: 'Rocket artillery', heli: 'Attack helicopter', drone: 'Strike drone' } },
  pact: { id: 'pact', kit: 'pact', n: 'Operation Iron Tide', side: 'Iron Pact', p: 'Iron Pact', pp: 'the Iron Pact', e: 'Atlantic Coalition', hq: 'mos', cap: 'use', key: 'warfront3-pact', start: START_PACT,
    core: ['use', 'usm', 'tex', 'usw', 'cne', 'uk'], view: ['ger', 'mos', 'kaz', 'tur', 'sca', 'ukr'], eProd: 2.5, incMul: 2, eGap: 45,
    blurb: 'Command the Iron Pact from Moscow and break the Atlantic Coalition. Capture the US East Coast to win.',
    intro: 'The Atlantic Coalition has mobilized on every front. You command the Iron Pact from Moscow.',
    ranks: ['Junior Lieutenant', 'Lieutenant', 'Senior Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel', 'Major General', 'Lieutenant General', 'Colonel General'],
    ab: ['JLT', 'LT', 'SLT', 'CPT', 'MAJ', 'LTC', 'COL', 'MG', 'LTG', 'CG'],
    units: { inf: 'Motor rifle squad', tank: 'T-90M Proryv', arty: 'Tornado-S', heli: 'Ka-52 Alligator', drone: 'S-70 Okhotnik' }, b2: 'Tu-160 strike',
    short: { inf: 'Rifles', tank: 'T-90M', arty: 'Tornado', heli: 'Ka-52', drone: 'Okhotnik', at: 'Kornet' },
    kind: { inf: 'Motor rifles', tank: 'Main battle tank', arty: 'Heavy rocket artillery', heli: 'Attack helicopter', drone: 'Stealth strike drone' } },
};
// World Conquest: same engine; you found your nation in any free region and take the world, slowly.
// One AI faction per continent; each starts with half of it (grown out from its core), the rest is neutral.
// Iron Pact stays first: older World Conquest saves have enemy regions without a faction tag (= faction 0).
// u: unit names [inf, tank, arty, heli, drone, anti-tank]; kit: which art/battle sprites they use; spec: signature unit (+25% strength).
const FACTIONS = [
  { n: 'Iron Pact', big: 1, /* big: as an AI, a war economy (+30% troops per $): it was overrun first in AI-only games */ c: '#e0513b', d: '#9e3125', h: '#c64231', core: 'mos', cont: ['mos', 'vol', 'sib', 'rfe', 'kaz', 'mng'], kit: 'pact', spec: 'tank',
    u: ['Motor rifle squad', 'T-90M Proryv', 'Tornado-S', 'Ka-52 Alligator', 'S-70 Okhotnik', 'Kornet'] },
  { n: 'Atlantic Coalition', c: '#4a90e2', d: '#2a63a4', h: '#3d82cc', core: 'use', cont: ['use', 'usm', 'tex', 'usw', 'ala', 'cnw', 'cne', 'mex', 'cam'], kit: 'liberty', spec: 'heli',
    u: ['Infantry squad', 'M1A2 Abrams', 'M142 HIMARS', 'AH-64 Apache', 'MQ-9 Reaper', 'Javelin'] },
  { n: 'Euro Accord', a: 'euro', c: '#9a7ae0', d: '#5f4a9c', h: '#7a62bd', core: 'ger', cont: ['uk', 'fra', 'ibe', 'ger', 'ita', 'bal', 'sca', 'pol', 'ukr'], kit: 'liberty', spec: 'arty',
    u: ['Panzergrenadiers', 'Leopard 2A7', 'M270 MARS II', 'Tiger UHT', 'Eurodrone', 'Spike'] },
  { n: 'Eastern Concord', a: 'east', c: '#e08a3b', d: '#9a5a1f', h: '#bd7230', core: 'chn', cont: ['chn', 'chs', 'kor', 'jpn', 'ind', 'sea', 'phl', 'ins', 'aus'], kit: 'pact', spec: 'drone',
    u: ['Mechanized infantry', 'Type 99A', 'PHL-16', 'Z-10', 'Wing Loong II', 'HJ-12'] },
  { n: 'Gulf Compact', a: 'gulf', c: '#d9c23b', d: '#8f7d20', h: '#b39e2c', core: 'sau', cont: ['tur', 'lev', 'irn', 'sau', 'afp'], kit: 'liberty', spec: 'drone',
    u: ['Commando squad', 'Altay', 'T-300 Kasirga', 'T129 ATAK', 'Bayraktar TB2', 'OMTAS'] },
  { n: 'Southern League', a: 'south', c: '#3bb3a6', d: '#23786f', h: '#2f968b', core: 'bra', cont: ['col', 'per', 'bra', 'arg'], kit: 'liberty', spec: 'arty',
    u: ['Fuzileiros', 'Leopard 1A5', 'Astros II', 'AS550 Fennec', 'Hermes 450', 'MSS-1.2'] },
  { n: 'Pan-African Front', a: 'afr', c: '#c9785a', d: '#86472f', h: '#a85d42', core: 'con', cont: ['maf', 'egy', 'sah', 'eth', 'con', 'saf'], kit: 'pact', spec: 'inf',
    u: ['Rifle company', 'Olifant Mk2', 'Bateleur', 'Rooivalk', 'Seeker 400', 'Ingwe'] },
];
MODES.world = { ...MODES.liberty, id: 'world', n: 'World Conquest', side: 'Free', p: 'your nation', pp: 'your nation', e: 'rival factions', key: 'warfront3-world', start: {}, fac: FACTIONS, hq: null,
  core: FACTIONS.map(f => f.core), view: ['usw', 'jpn', 'aus', 'bra', 'saf', 'uk'], incMul: 3, eGap: 120, all: 1,
  blurb: 'Seven factions each hold half a continent. Pick one and take the whole world.',
  intro: 'Choose your faction: tap any coloured territory on the map.' };
export let MODE = MODES.liberty;
export const setHQ = k => { HQ = k; };
function applyMode(id) {
  MODE = MODES[id] || MODES.liberty; HQ = MODE.hq || 'use'; CAPITAL = MODE.cap; KEY = MODE.key; MODE.coreSet = new Set(MODE.core);
  if (MODE.fac) Object.assign(MODE, { kit: 'liberty', spec: null, me: null }); // until a faction is picked (setFac)
  names();
}
// World Conquest: play as faction i (unit names, kit, signature unit, colour).
export function setFac(i) {
  const f = MODE.fac[i], K = MODES[f.kit], u = f.u, keys = ['inf', 'tank', 'arty', 'heli', 'drone'];
  Object.assign(MODE, { kit: f.kit, spec: f.spec, me: f, p: f.n, pp: 'the ' + f.n, ranks: K.ranks, ab: K.ab, kind: K.kind,
    units: Object.fromEntries(keys.map((k, j) => [k, u[j]])), short: { ...Object.fromEntries(keys.map((k, j) => [k, j ? u[j].split(' ')[0] : 'Inf'])), at: u[5] } });
  names();
}
function names() {
  RANKS.splice(0, 10, ...MODE.ranks); AB.splice(0, 10, ...MODE.ab);
  for (const u in MODE.units) U[u].n = MODE.units[u]; ABL.b2.n = MODE.b2;
  const sh = MODE.short; BL.motor.d = `Builds ${sh.tank} tanks. +25% tank strength per level`; BL.arty.d = `Builds ${sh.arty} launchers. +25% per level`;
  BL.air.d = `Builds ${sh.heli} helicopters. +25% per level`; BL.drone.d = `Builds ${sh.drone} drones. +25% per level`;
  ABL.b2.d = MODE.kit === 'pact' ? 'Strategic bombers: -50% strength' : 'Stealth bombers: -50% strength';
  // USA is always blue and the Iron Pact always red: when you play the Iron Pact, the player's color is red.
  if (typeof document !== 'undefined') { document.documentElement.classList.toggle('pact', MODE.id === 'pact'); document.documentElement.style.setProperty('--a', MODE.me ? MODE.me.c : ''); }
}
export const ZERO = () => ({ inf: 0, tank: 0, arty: 0, heli: 0, drone: 0 });

export function fresh() {
  const r = {};
  for (const k in RG) {
    const s = MODE.start[k]; r[k] = { o: s ? s[0] : 'N', p: s ? s[1] : 14 + Math.round(Math.random() * 10) };
    if (r[k].o === 'A') r[k].comp = { ...ZERO(), inf: r[k].p };
  }
  for (const [i, f] of (MODE.fac || []).entries()) { // each faction takes the half of its continent nearest its core
    const q = [f.core], seen = new Set(q);
    for (let n = 0; n < q.length; n++) for (const m of NB[q[n]]) if (f.cont.includes(m) && !seen.has(m)) { seen.add(m); q.push(m); }
    q.slice(0, Math.ceil(f.cont.length / 2)).forEach(k => { r[k] = { o: 'E', p: k === f.core ? 40 : 20, fc: i }; });
  }
  return { v: 3, mode: MODE.id, pick: MODE.all ? 1 : 0, f: 800, xp: 0, t: 0, nx: 40, na: 12, nr: 150, ne: 8, b: { hq: 1, barracks: 1, motor: 0, aa: 0, arty: 0, air: 0, drone: 0 },
    res: { ...ZERO(), inf: 10 }, r, log: [], cd: { air: 0, para: 0, missile: 0, b2: 0 }, ord: [], sup: 180, won: 0, tk: {}, rs: null, ai: {}, ts: Date.now() };
}

let KEY = 'warfront3';
const MODE_KEY = 'warfront-mode';
try { applyMode(localStorage.getItem(MODE_KEY) || 'liberty'); } catch (e) { applyMode('liberty'); }
function load(key = KEY) {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(key)); } catch (e) { /* storage blocked */ }
  if (!s || s.v !== 3 || !s.r || !s.b || Object.keys(RG).some(k => !s.r[k])) return null;
  s.tk = s.tk || {}; s.ai = s.ai || {}; return s;
}
// Saved: the model plus battles and moves in flight (so troops on the road survive a reload).
export const save = () => { try { G.S.ts = Date.now(); localStorage.setItem(KEY, JSON.stringify({ ...G.S, bt: G.B, mv: G.moves })); } catch (e) { /* ignore */ } };

// Shared runtime state. G.S is the saved model; the rest is per-session.
// B: active battles [{side:'A'|'E', from, to, atk, def, prog, t, dur, comp?(allied attackers), d0, ai?}]
// moves: things travelling [{side, kind:'convoy'|'reinf'|'para'|'bomber', from, to, t, dur, units, pw?, at?, ab?}]
const L0 = load();
export const G = { S: L0 || fresh(), B: (L0 && L0.bt) || [], moves: (L0 && L0.mv) || [], sel: null, force: ZERO(), paused: false, over: false, away: false };
delete G.S.bt; delete G.S.mv; if (G.S.hq) HQ = G.S.hq; if (MODE.fac && G.S.fac != null) setFac(G.S.fac);
// Switch game mode: loads that mode's autosave (or a fresh campaign). Callers emit 'change'.
export function setMode(id) {
  if (MODE.id !== id) save();
  applyMode(id); try { localStorage.setItem(MODE_KEY, MODE.id); } catch (e) { /* ignore */ }
  const s = load(); G.S = s || fresh(); G.B = (s && s.bt) || []; G.moves = (s && s.mv) || []; delete G.S.bt; delete G.S.mv;
  if (G.S.hq) HQ = G.S.hq; if (MODE.fac && G.S.fac != null) setFac(G.S.fac);
  G.sel = null; G.force = ZERO(); G.over = false; return !!s;
}

// ---- save slots (the autosave above is the running game; slots are manual snapshots) ----
const SLOT = n => KEY + '-slot' + n;
export function saveSlot(n) { try { save(); localStorage.setItem(SLOT(n), localStorage.getItem(KEY)); return true; } catch (e) { return false; } }
export function loadSlot(n) {
  const s = load(SLOT(n)); if (!s) return false;
  G.B = s.bt || []; G.moves = s.mv || []; delete s.bt; delete s.mv; s.ts = Date.now(); // slot time doesn't count as time away
  G.S = s; G.sel = null; G.force = ZERO(); G.over = false; save(); return true;
}
export function slotInfo(n) {
  const s = load(SLOT(n)); if (!s) return null;
  return { rank: rank0(s.xp), t: s.t, own: Object.values(s.r).filter(r => r.o === 'A').length, ts: s.ts };
}
const rank0 = xp => { let i = 0; while (i < 9 && xp >= RXP[i + 1]) i++; return i; };

// ---- derived helpers ----
export const rank = () => { let i = 0; while (i < 9 && G.S.xp >= RXP[i + 1]) i++; return i; };
// Strength of one unit: base x building level (+25%/level) x rank (+5%/rank).
// Tech of an owner ('A' = you, 'E' + faction index = an AI faction) and its doctrine number.
export const tkOf = (o, fc) => (o === 'A' ? G.S.tk : G.S.ai && G.S.ai[fc | 0] && G.S.ai[fc | 0].tk) || {};
export const docOf = (o, fc) => (o === 'A' ? (MODE.fac ? G.S.fac : MODE.id === 'pact' ? 0 : 1) : fc | 0);
export const hasDoc = (n, o = 'A', fc) => !!tkOf(o, fc).doc && docOf(o, fc) === n;
export const techName = id => id === 'doc' ? DOC[docOf('A')][0] : TECH[id[0]][1][+id[1]][0];
// Unit strength and cost bonuses from tech.
export const umul = (u, o = 'A', fc) => { const t = tkOf(o, fc), d = (n) => hasDoc(n, o, fc);
  return u === 'tank' ? (t.a0 ? 1.15 : 1) * (d(0) ? 1.25 : 1) : u === 'arty' ? (t.f3 ? 1.25 : 1) : u === 'heli' ? (t.r1 ? 1.2 : 1) * (t.r3 ? 1.15 : 1) * (d(1) ? 1.3 : 1)
    : u === 'drone' ? (t.r3 ? 1.15 : 1) : d(6) ? 1.4 : 1; };
export const uc = u => { const t = G.S.tk || {}; return Math.round(U[u].c * spOff(u === 'inf' ? 'man' : 'oil') * strain('A') * (1 - 0.4 * under('A')) * (u === 'tank' && t.a1 ? 0.8 : 1) * (u === 'drone' ? (t.r0 ? 0.8 : 1) * (hasDoc(3) ? 0.5 : 1) : 1)); };
export const sp = u => U[u].p * umul(u) * (MODE.spec === u ? 1.25 : 1) * (1 + 0.25 * Math.max(0, (G.S.b[U[u].b] || 1) - 1)) * (1 + 0.05 * rank());
export const upw = u => (G.S.b[U[u].b] ? sp(u) : 0); // 0 = cannot recruit yet
export const cpow = c => UK.reduce((s, u) => s + (c[u] || 0) * sp(u), 0);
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
// Income per second of an owner: regions + export buildings (+ your HQ). Same rules for you and the AI factions.
// Export buildings have 3 levels; each level adds the same income and costs twice the last.
export const exCost = (k, tk = G.S.tk || {}) => Math.round(EXT[EXP[k]][2] * (MODE.incMul || 1) * (tk.e1 ? 0.75 : 1) * 2 ** (G.S.r[k].ex || 0));
export const exRate = (k, o = 'A', fc) => EXT[EXP[k]][1] * (MODE.incMul || 1) * (tkOf(o, fc).e0 ? 1.25 : 1) * (hasDoc(4, o, fc) ? 1.5 : 1);
export const exInc = (k, o, fc) => (G.S.r[k].ex || 0) * exRate(k, o, fc);
// World Conquest: who holds most land, and how far behind an owner is (0..0.4). Underdogs get cheaper troops, faster research, more XP.
const owners = () => { const c = {}; for (const r of Object.values(G.S.r)) if (r.o !== 'N') { const id = r.o === 'A' ? 'A' : r.fc | 0; c[id] = (c[id] || 0) + 1; } return c; };
export const leader = () => { const c = owners(); let b = null; for (const id in c) if (b === null || c[id] > c[b]) b = id; return b === null ? null : { id: b, n: c[b], c }; };
export const under = (o, fc) => { if (!MODE.fac) return 0; const L = leader(); if (!L || L.n < 12) return 0; const n = L.c[o === 'A' ? 'A' : fc | 0] || 0; return Math.max(0, Math.min(0.4, (L.n - n) / L.n)); };
// Big empires pay more for every new unit: +3% per region past 8 (World Conquest).
export const strain = (o, fc) => { if (!MODE.fac) return 1; const n = owners()[o === 'A' ? 'A' : fc | 0] || 0; return 1 + 0.04 * Math.max(0, n - 8); };
export const incOf = (o, fc) => { let s = 0; const S = G.S;
  const n = MODE.fac ? Object.values(S.r).filter(r => r.o === o && (o === 'A' || (r.fc | 0) === (fc | 0))).length : 0, ext = n > 12 ? Math.sqrt(12 / n) : 1; // big empires are stretched thin
  const hm = MODE.fac && (o === 'A' ? MODE.me : MODE.fac[fc | 0]), home = k => hm && hm.cont.includes(k); // ...but never at home
  for (const k in S.r) { const r = S.r[k]; if (r.o !== o || (o === 'E' && (r.fc | 0) !== (fc | 0))) continue; s += (INC[k] || 2) * (MODE.incMul || 1) * (home(k) ? 1 : ext) * (r.req > S.t ? 0.5 : 1) + exInc(k, o, fc); }
  return s * (tkOf(o, fc).e2 ? 1.1 : 1) * (1 + 0.04 * contsOf(o, fc).length) + 12 * ((o === 'A' ? S.b.hq : ((S.ai || {})[fc | 0] || {}).hq || 1) - 1); }; // + HQ levels, the AI's too
export const inc = () => Math.round(incOf('A'));
export const fm = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : Math.floor(n).toLocaleString();
export const nm = k => RG[k][0];
// Name of the side holding enemy region k (World Conquest has several factions).
export const facN = k => (MODE.fac ? MODE.fac[G.S.r[k].fc | 0].n : MODE.e);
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

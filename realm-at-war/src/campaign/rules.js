// Campaign rules: buildings, recruitable units, money, growth, order. Tuning numbers live here.

export const TURNS_PER_YEAR = 2;
export const MOVE_PER_TURN = 150; // map units (~2 km each)
export const ARMY_MAX = 20;
export const VICTORY_SETTLEMENTS = 45;

export const LEVEL_NAMES = {
  city: ['Village', 'Town', 'Large Town', 'City', 'Large City'],
  castle: ['Motte and Bailey', 'Wooden Castle', 'Castle', 'Fortress', 'Citadel'],
};
export const POP_FOR_LEVEL = [0, 1200, 3000, 7000, 14000]; // population needed to upgrade into level i+1
export const LEVEL_COST = [0, 800, 1800, 3500, 6000];

// siege walls by settlement: castles are walled earlier
export function wallsOf(s) {
  return s.kind === 'castle' ? Math.min(3, s.level) : Math.min(3, Math.max(0, s.level - 1));
}

// building chains: per level { name, cost, turns }, minimum settlement level for each building level
export const BUILDINGS = {
  barracks: { label: 'Barracks', levels: [['Muster Field', 400, 1, 1], ['Barracks', 900, 2, 2], ['Garrison Quarters', 1800, 3, 3]] },
  range: { label: 'Archery Range', levels: [['Bowyer', 450, 1, 1], ['Archery Range', 1000, 2, 2], ['Marksmen Range', 2000, 3, 3]] },
  stables: { label: 'Stables', levels: [['Stables', 700, 2, 1], ['Knights Stables', 1500, 3, 2], ['Barons Stables', 3000, 4, 4]] },
  farms: { label: 'Farms', levels: [['Land Clearance', 500, 1, 1], ['Communal Farming', 1100, 2, 2], ['Crop Rotation', 2200, 3, 3]] },
  market: { label: 'Market', levels: [['Corn Exchange', 600, 1, 1], ['Market', 1300, 2, 2], ['Merchants Guild', 2600, 3, 3]] },
  temple: { label: 'Church', levels: [['Shrine', 400, 1, 1], ['Church', 1000, 2, 2], ['Cathedral', 2500, 4, 4]] },
  port: { label: 'Port', levels: [['Port', 800, 2, 1], ['Shipwright', 1800, 3, 3]], coastal: true },
};
export const TEMPLE_NAME = { catholic: 'Church', orthodox: 'Church', islam: 'Mosque', none: 'Shrine' };

// recruitable units: battle type, cost, upkeep, building requirement, castle only
// cultures may rename or swap units here as rosters grow
export const RECRUIT = [
  { type: 'spears', cost: 250, upkeep: 70, need: ['barracks', 1] },
  { type: 'archers', cost: 300, upkeep: 90, need: ['range', 1] },
  { type: 'axemen', cost: 420, upkeep: 110, need: ['barracks', 1], cultures: ['north', 'east', 'rus', 'west'] },
  { type: 'serjeants', cost: 450, upkeep: 120, need: ['barracks', 2] },
  { type: 'crossbows', cost: 480, upkeep: 130, need: ['range', 2] },
  { type: 'menAtArms', cost: 600, upkeep: 160, need: ['barracks', 2], castle: true },
  { type: 'menAtArms', cost: 650, upkeep: 160, need: ['barracks', 3] },
  { type: 'sergeants', cost: 600, upkeep: 160, need: ['stables', 1] },
  { type: 'knights', cost: 950, upkeep: 240, need: ['stables', 2], castle: true },
];

export function canRecruit(s, r, culture) {
  if (r.castle && s.kind !== 'castle') return false;
  if (r.cultures && !r.cultures.includes(culture)) return false;
  return (s.b[r.need[0]] || 0) >= r.need[1];
}
export function recruitOptions(s, culture) {
  const seen = new Set();
  return RECRUIT.filter((r) => canRecruit(s, r, culture) && !seen.has(r.type) && seen.add(r.type));
}
export const recruitSlots = (s) => Math.min(3, Math.ceil(s.level / 2));

export const UPKEEP = Object.fromEntries(RECRUIT.map((r) => [r.type, r.upkeep]));
UPKEEP.general = 60;

// money per turn from a settlement
export function income(s, f) {
  const taxRate = [0.6, 1, 1.4][s.tax ?? 1];
  const base = (s.pop / 100) * (s.kind === 'city' ? 5 : 3) * taxRate;
  const trade = (s.b.market || 0) * 90 * (s.kind === 'city' ? 1.4 : 0.8) + (s.b.port || 0) * 140 + s.level * 90 + 80;
  const farms = (s.b.farms || 0) * 25;
  const capitalBonus = f && f.capital === s.id ? 1.15 : 1;
  return Math.round((base + trade + farms) * capitalBonus * (s.order < 0.3 ? 0.2 : 1));
}

export function growth(s) {
  const tax = [0.006, 0, -0.006][s.tax ?? 1];
  return 0.008 + (s.b.farms || 0) * 0.005 + tax - (s.besieged ? 0.02 : 0) - Math.max(0, s.pop - 12000) / 1e6;
}

// public order 0..1.5: garrison and churches help, size, distance from the capital, taxes and conquest hurt
export function order(s, f, capital, garrisonMen, sameReligion) {
  let o = 1.0;
  o += Math.min(0.35, garrisonMen / 600);
  o += (s.b.temple || 0) * 0.12;
  o -= s.pop / 30000;
  o -= [-0.15, 0, 0.2][s.tax ?? 1];
  if (capital) o -= Math.min(0.4, Math.hypot(capital.x - s.x, capital.z - s.z) / 2500);
  if (!sameReligion) o -= 0.2;
  if (s.unrest) o -= s.unrest;
  if (s.kind === 'castle') o += 0.05;
  return Math.max(0, Math.min(1.5, o));
}

export const NAMES = {
  west: ['William', 'Robert', 'Henry', 'Richard', 'Hugh', 'Geoffrey', 'Baldwin', 'Godfrey', 'Raymond', 'Walter', 'Roger', 'Ralph', 'Odo', 'Stephen', 'Eustace', 'Tancred', 'Bohemond', 'Conrad', 'Frederick', 'Lothar', 'Louis', 'Philip', 'Alan', 'David', 'Malcolm', 'Duncan'],
  north: ['Eric', 'Sven', 'Knut', 'Harald', 'Magnus', 'Olaf', 'Niels', 'Valdemar', 'Ragnvald', 'Sigurd'],
  iberia: ['Alfonso', 'Sancho', 'Ramiro', 'Pedro', 'Garcia', 'Rodrigo', 'Fernando', 'Diego', 'Alvar', 'Raimundo'],
  italy: ['Roger', 'Guido', 'Enrico', 'Pietro', 'Ordelaffo', 'Vitale', 'Domenico', 'Simone', 'Tancredi', 'Ugo'],
  east: ['Coloman', 'Almos', 'Ladislaus', 'Boleslaw', 'Wladyslaw', 'Zbigniew', 'Bela', 'Geza', 'Stefan', 'Mieszko'],
  greek: ['Alexios', 'John', 'Isaac', 'Andronikos', 'Manuel', 'Nikephoros', 'Constantine', 'Michael', 'Theodore', 'George'],
  rus: ['Vladimir', 'Sviatopolk', 'Mstislav', 'Yaroslav', 'Oleg', 'Davyd', 'Igor', 'Vsevolod', 'Rostislav', 'Gleb'],
  turk: ['Kilij Arslan', 'Malik Shah', 'Barkiyaruq', 'Sanjar', 'Muhammad', 'Ridwan', 'Duqaq', 'Kerbogha', 'Danishmend', 'Artuk', 'Ilghazi', 'Toghtekin'],
  arab: ['al-Afdal', 'al-Mustali', 'Badr', 'Yusuf', 'Ali', 'Hasan', 'Umar', 'Ibrahim', 'Salih', 'Jawhar'],
  moor: ['Yusuf ibn Tashfin', 'Ali ibn Yusuf', 'Tashfin', 'Mazdali', 'Sir ibn Abi Bakr', 'Abu Bakr', 'Dawud', 'Tamim', 'Yahya', 'Ibrahim'],
};

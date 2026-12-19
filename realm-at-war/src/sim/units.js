// Unit types for the battle prototype (c. 1100). Stats are on a rough 0-20 scale.
// atk/def: melee skill. armor: reduces damage. shield: extra defence vs blows and arrows from the front.
// dmg: damage per hit (men have hp). charge: bonus while charging. morale: 0-100 base resolve.
// walk/run: m/s. spacing: metres between men. files: default men per rank.
export const TYPES = {
  general: {
    name: "Lord's Household", cls: 'cav', role: 'general', men: 20, hp: 16, atk: 9, def: 8, armor: 9, shield: 4,
    dmg: 7, ap: false, charge: 12, morale: 85, walk: 3.4, run: 10, spacing: 2.0, files: 10, reach: 2.2, rad: 0.9, mass: 5,
  },
  knights: {
    name: 'Mounted Knights', cls: 'cav', role: 'shock', men: 30, hp: 15, atk: 8, def: 6, armor: 8, shield: 4,
    dmg: 7, ap: false, charge: 14, morale: 72, walk: 3.4, run: 10.5, spacing: 2.0, files: 10, reach: 2.2, rad: 0.9, mass: 5,
  },
  sergeants: {
    name: 'Mounted Sergeants', cls: 'cav', role: 'shock', men: 30, hp: 13, atk: 6, def: 5, armor: 5, shield: 3,
    dmg: 5, ap: false, charge: 9, morale: 58, walk: 3.6, run: 11.5, spacing: 2.0, files: 10, reach: 2.2, rad: 0.9, mass: 4,
  },
  spears: {
    name: 'Spear Levy', cls: 'inf', role: 'line', men: 60, hp: 10, atk: 4, def: 8, armor: 3, shield: 4,
    dmg: 4, ap: false, charge: 3, morale: 46, walk: 3.0, run: 5.4, spacing: 1.3, files: 20, reach: 2.6, rad: 0.42, mass: 1,
    antiCav: 8, canBrace: true,
  },
  serjeants: {
    name: 'Spear Sergeants', cls: 'inf', role: 'line', men: 60, hp: 10, atk: 6, def: 10, armor: 6, shield: 5,
    dmg: 5, ap: false, charge: 4, morale: 62, walk: 3.0, run: 5.2, spacing: 1.3, files: 20, reach: 2.6, rad: 0.42, mass: 1,
    antiCav: 9, canBrace: true,
  },
  menAtArms: {
    name: 'Men-at-Arms', cls: 'inf', role: 'line', men: 50, hp: 11, atk: 9, def: 7, armor: 8, shield: 5,
    dmg: 6, ap: false, charge: 5, morale: 68, walk: 3.0, run: 5.0, spacing: 1.3, files: 17, reach: 1.7, rad: 0.42, mass: 1,
  },
  axemen: {
    name: 'Axemen', cls: 'inf', role: 'line', men: 50, hp: 10, atk: 9, def: 4, armor: 4, shield: 1,
    dmg: 7, ap: true, charge: 6, morale: 58, walk: 3.2, run: 5.8, spacing: 1.4, files: 17, reach: 1.7, rad: 0.42, mass: 1,
  },
  archers: {
    name: 'Archers', cls: 'inf', role: 'ranged', men: 60, hp: 9, atk: 3, def: 2, armor: 2, shield: 0,
    dmg: 3, ap: false, charge: 1, morale: 42, walk: 3.2, run: 5.8, spacing: 1.5, files: 30, reach: 1.6, rad: 0.42, mass: 1,
    range: 160, ammo: 26, reload: 6, mdmg: 5, map: false, accuracy: 0.03,
  },
  crossbows: {
    name: 'Crossbowmen', cls: 'inf', role: 'ranged', men: 50, hp: 10, atk: 4, def: 4, armor: 5, shield: 2,
    dmg: 4, ap: false, charge: 1, morale: 50, walk: 3.0, run: 5.0, spacing: 1.5, files: 25, reach: 1.6, rad: 0.42, mass: 1,
    range: 140, ammo: 22, reload: 10, mdmg: 9, map: true, accuracy: 0.022,
  },
};

export const ICON = {
  general: 'banner', knights: 'lance', sergeants: 'horse', spears: 'spear', serjeants: 'spear',
  menAtArms: 'sword', axemen: 'axe', archers: 'bow', crossbows: 'crossbow',
};

// Two armies for the first battle: a Norman-English host against a Scottish host on the border.
export const ARMIES = {
  england: {
    name: 'Kingdom of England', color: '#b3261e', color2: '#e8c35a',
    units: ['general', 'knights', 'knights', 'serjeants', 'spears', 'spears', 'menAtArms', 'menAtArms', 'archers', 'crossbows'],
  },
  scotland: {
    name: 'Kingdom of Scotland', color: '#1f4e9c', color2: '#eef1f6',
    units: ['general', 'sergeants', 'sergeants', 'spears', 'spears', 'spears', 'serjeants', 'serjeants', 'axemen', 'axemen', 'archers', 'archers'],
  },
};

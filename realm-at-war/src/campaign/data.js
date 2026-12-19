// Campaign start, 1100 AD: factions and settlements (lon, lat). Used by the map builder and the game.
export const START_YEAR = 1100;

// culture decides unit rosters and building looks
export const FACTIONS = {
  england:   { name: 'Kingdom of England', short: 'England', color: '#b3261e', color2: '#e8c35a', culture: 'west', religion: 'catholic', playable: true },
  scotland:  { name: 'Kingdom of Scotland', short: 'Scotland', color: '#1f4e9c', color2: '#eef1f6', culture: 'west', religion: 'catholic', playable: true },
  france:    { name: 'Kingdom of France', short: 'France', color: '#2a4fb8', color2: '#f0d36a', culture: 'west', religion: 'catholic', playable: true },
  hre:       { name: 'Holy Roman Empire', short: 'Holy Roman Empire', color: '#e0b628', color2: '#1b1b1b', culture: 'west', religion: 'catholic', playable: true },
  denmark:   { name: 'Kingdom of Denmark', short: 'Denmark', color: '#c43c3c', color2: '#ffffff', culture: 'north', religion: 'catholic', playable: true },
  castile:   { name: 'Kingdom of Leon and Castile', short: 'Castile', color: '#d4a017', color2: '#7a1a12', culture: 'iberia', religion: 'catholic', playable: true },
  aragon:    { name: 'Kingdom of Aragon', short: 'Aragon', color: '#e8c33a', color2: '#b5121b', culture: 'iberia', religion: 'catholic', playable: true },
  venice:    { name: 'Republic of Venice', short: 'Venice', color: '#7d1f2a', color2: '#e6c35c', culture: 'italy', religion: 'catholic', playable: true },
  sicily:    { name: 'County of Sicily', short: 'Sicily', color: '#3f7f6a', color2: '#f2e6c8', culture: 'italy', religion: 'catholic', playable: true },
  papacy:    { name: 'Papal States', short: 'Papal States', color: '#f2f0e6', color2: '#c9a227', culture: 'italy', religion: 'catholic', playable: false },
  hungary:   { name: 'Kingdom of Hungary', short: 'Hungary', color: '#4f8a3c', color2: '#d8262b', culture: 'east', religion: 'catholic', playable: true },
  poland:    { name: 'Duchy of Poland', short: 'Poland', color: '#e6e6e6', color2: '#c8102e', culture: 'east', religion: 'catholic', playable: true },
  jerusalem: { name: 'Kingdom of Jerusalem', short: 'Jerusalem', color: '#f4f1e8', color2: '#c9a227', culture: 'west', religion: 'catholic', playable: true },
  byzantium: { name: 'Byzantine Empire', short: 'Byzantium', color: '#6a2c8c', color2: '#f0c75e', culture: 'greek', religion: 'orthodox', playable: true },
  rus:       { name: 'Kievan Rus', short: 'Kievan Rus', color: '#2f6f9f', color2: '#f2c14e', culture: 'rus', religion: 'orthodox', playable: true },
  seljuks:   { name: 'Seljuk Sultanate', short: 'Seljuks', color: '#2e8b57', color2: '#f5e9c9', culture: 'turk', religion: 'islam', playable: true },
  fatimids:  { name: 'Fatimid Caliphate', short: 'Fatimids', color: '#1f9e7a', color2: '#ffffff', culture: 'arab', religion: 'islam', playable: true },
  almoravids:{ name: 'Almoravid Emirate', short: 'Almoravids', color: '#a0522d', color2: '#f3e3b5', culture: 'moor', religion: 'islam', playable: true },
  rebels:    { name: 'Independent Lords', short: 'Rebels', color: '#6d6a5f', color2: '#cfcab8', culture: 'west', religion: 'none', playable: false },
};

// [name, lon, lat, owner, kind, level, capital?, cultureOverride]
// kind: 'city' (trade, taxes) or 'castle' (better troops). level 1-5.
export const SETTLEMENTS = [
  ['London', -0.12, 51.5, 'england', 'city', 3, true],
  ['York', -1.08, 53.96, 'england', 'castle', 2],
  ['Nottingham', -1.15, 52.95, 'england', 'castle', 1],
  ['Exeter', -3.53, 50.72, 'england', 'castle', 1],
  ['Rouen', 1.1, 49.44, 'england', 'city', 2],
  ['Caernarfon', -4.27, 53.14, 'rebels', 'castle', 1],
  ['Dublin', -6.26, 53.35, 'rebels', 'city', 1],
  ['Cashel', -7.89, 52.52, 'rebels', 'castle', 1],
  ['Edinburgh', -3.19, 55.95, 'scotland', 'castle', 2, true],
  ['Inverness', -4.22, 57.48, 'scotland', 'castle', 1],
  ['Paris', 2.35, 48.86, 'france', 'city', 3, true],
  ['Angers', -0.55, 47.47, 'france', 'castle', 1],
  ['Dijon', 5.04, 47.32, 'france', 'castle', 1],
  ['Bruges', 3.22, 51.21, 'france', 'city', 2],
  ['Rennes', -1.68, 48.11, 'rebels', 'castle', 1],
  ['Bordeaux', -0.58, 44.84, 'rebels', 'city', 2],
  ['Toulouse', 1.44, 43.6, 'rebels', 'city', 2],
  ['Marseille', 5.37, 43.3, 'rebels', 'city', 1],
  ['Lyon', 4.83, 45.76, 'rebels', 'city', 1],
  ['Frankfurt', 8.68, 50.11, 'hre', 'city', 2, true],
  ['Cologne', 6.96, 50.94, 'hre', 'city', 2],
  ['Metz', 6.18, 49.12, 'hre', 'city', 1],
  ['Hamburg', 9.99, 53.55, 'hre', 'city', 1],
  ['Magdeburg', 11.63, 52.12, 'hre', 'castle', 1],
  ['Nuremberg', 11.08, 49.45, 'hre', 'castle', 2],
  ['Vienna', 16.37, 48.21, 'hre', 'castle', 1],
  ['Prague', 14.42, 50.08, 'hre', 'castle', 1],
  ['Zurich', 8.54, 47.37, 'hre', 'castle', 1],
  ['Milan', 9.19, 45.46, 'rebels', 'city', 2],
  ['Genoa', 8.93, 44.41, 'rebels', 'city', 2],
  ['Pisa', 10.4, 43.72, 'rebels', 'city', 1],
  ['Florence', 11.25, 43.77, 'rebels', 'city', 1],
  ['Bologna', 11.34, 44.49, 'rebels', 'city', 1],
  ['Venice', 12.33, 45.44, 'venice', 'city', 3, true],
  ['Zara', 15.23, 44.12, 'venice', 'castle', 1],
  ['Ragusa', 18.09, 42.65, 'venice', 'city', 1],
  ['Rome', 12.5, 41.9, 'papacy', 'city', 3, true],
  ['Ancona', 13.52, 43.62, 'papacy', 'castle', 1],
  ['Palermo', 13.36, 38.12, 'sicily', 'city', 2, true],
  ['Naples', 14.27, 40.85, 'sicily', 'city', 2],
  ['Bari', 16.87, 41.12, 'sicily', 'castle', 1],
  ['Reggio', 15.65, 38.11, 'sicily', 'castle', 1],
  ['Cagliari', 9.11, 39.22, 'rebels', 'city', 1],
  ['Ajaccio', 8.74, 41.92, 'rebels', 'castle', 1],
  ['Toledo', -4.02, 39.86, 'castile', 'city', 2, true],
  ['Leon', -5.57, 42.6, 'castile', 'castle', 2],
  ['Burgos', -3.7, 42.34, 'castile', 'castle', 1],
  ['Santiago', -8.54, 42.88, 'castile', 'city', 1],
  ['Coimbra', -8.43, 40.2, 'castile', 'castle', 1],
  ['Huesca', -0.41, 42.14, 'aragon', 'castle', 2, true],
  ['Pamplona', -1.64, 42.81, 'aragon', 'castle', 1],
  ['Barcelona', 2.17, 41.39, 'rebels', 'city', 2],
  ['Zaragoza', -0.88, 41.65, 'rebels', 'city', 2, false, 'moor'],
  ['Valencia', -0.38, 39.47, 'rebels', 'city', 1],
  ['Palma', 2.65, 39.57, 'rebels', 'city', 1, false, 'moor'],
  ['Lisbon', -9.14, 38.72, 'almoravids', 'city', 1],
  ['Seville', -5.98, 37.39, 'almoravids', 'city', 2],
  ['Cordoba', -4.78, 37.89, 'almoravids', 'city', 3],
  ['Granada', -3.6, 37.18, 'almoravids', 'castle', 2],
  ['Murcia', -1.13, 37.99, 'almoravids', 'castle', 1],
  ['Marrakesh', -7.99, 31.63, 'almoravids', 'city', 2, true],
  ['Fez', -5.0, 34.03, 'almoravids', 'city', 2],
  ['Tlemcen', -1.31, 34.88, 'almoravids', 'castle', 1],
  ['Algiers', 3.06, 36.75, 'rebels', 'castle', 1, false, 'moor'],
  ['Tunis', 10.18, 36.8, 'rebels', 'city', 2, false, 'moor'],
  ['Tripoli', 13.19, 32.89, 'rebels', 'city', 1, false, 'arab'],
  ['Barqa', 20.07, 32.11, 'rebels', 'castle', 1, false, 'arab'],
  ['Cairo', 31.24, 30.04, 'fatimids', 'city', 3, true],
  ['Alexandria', 29.92, 31.2, 'fatimids', 'city', 2],
  ['Asyut', 31.18, 27.18, 'fatimids', 'castle', 1],
  ['Ascalon', 34.57, 31.67, 'fatimids', 'castle', 1],
  ['Tyre', 35.2, 33.27, 'fatimids', 'city', 1],
  ['Jerusalem', 35.21, 31.77, 'jerusalem', 'city', 2, true],
  ['Antioch', 36.16, 36.2, 'jerusalem', 'city', 2],
  ['Edessa', 38.79, 37.16, 'jerusalem', 'castle', 1],
  ['Acre', 35.07, 32.93, 'rebels', 'city', 1, false, 'arab'],
  ['Tripoli of Syria', 35.84, 34.43, 'rebels', 'city', 1, false, 'arab'],
  ['Damascus', 36.29, 33.51, 'rebels', 'city', 2, false, 'turk'],
  ['Aleppo', 37.16, 36.2, 'rebels', 'city', 2, false, 'turk'],
  ['Medina', 39.61, 24.47, 'rebels', 'castle', 1, false, 'arab'],
  ['Mecca', 39.82, 21.42, 'rebels', 'city', 1, false, 'arab'],
  ['Baghdad', 44.36, 33.31, 'rebels', 'city', 3, false, 'arab'],
  ['Basra', 47.8, 30.5, 'rebels', 'city', 1, false, 'arab'],
  ['Diyarbakir', 40.23, 37.91, 'rebels', 'city', 1, false, 'turk'],
  ['Konya', 32.49, 37.87, 'seljuks', 'city', 2, true],
  ['Ankara', 32.86, 39.93, 'seljuks', 'castle', 1],
  ['Kayseri', 35.48, 38.73, 'seljuks', 'castle', 1],
  ['Erzurum', 41.27, 39.9, 'seljuks', 'castle', 1],
  ['Mosul', 43.13, 36.34, 'seljuks', 'city', 1],
  ['Tabriz', 46.29, 38.08, 'seljuks', 'city', 1],
  ['Hamadan', 48.51, 34.8, 'seljuks', 'castle', 1],
  ['Isfahan', 51.67, 32.65, 'seljuks', 'city', 2],
  ['Rayy', 51.43, 35.6, 'seljuks', 'city', 1],
  ['Tbilisi', 44.79, 41.72, 'rebels', 'castle', 1, false, 'greek'],
  ['Tarsus', 34.9, 36.92, 'rebels', 'castle', 1, false, 'greek'],
  ['Constantinople', 28.98, 41.01, 'byzantium', 'city', 4, true],
  ['Nicaea', 29.72, 40.43, 'byzantium', 'city', 1],
  ['Smyrna', 27.14, 38.42, 'byzantium', 'castle', 1],
  ['Attaleia', 30.71, 36.89, 'byzantium', 'castle', 1],
  ['Trebizond', 39.72, 41.0, 'byzantium', 'city', 1],
  ['Thessalonica', 22.94, 40.64, 'byzantium', 'city', 2],
  ['Athens', 23.73, 37.98, 'byzantium', 'city', 1],
  ['Dyrrachium', 19.45, 41.32, 'byzantium', 'castle', 1],
  ['Serdica', 23.32, 42.7, 'byzantium', 'castle', 1],
  ['Candia', 25.13, 35.34, 'byzantium', 'city', 1],
  ['Nicosia', 33.36, 35.17, 'byzantium', 'city', 1],
  ['Cherson', 33.49, 44.61, 'byzantium', 'city', 1],
  ['Ras', 20.5, 43.14, 'rebels', 'castle', 1, false, 'east'],
  ['Buda', 19.04, 47.5, 'hungary', 'city', 2, true],
  ['Zagreb', 15.98, 45.81, 'hungary', 'castle', 1],
  ['Kolozsvar', 23.6, 46.77, 'hungary', 'castle', 1],
  ['Krakow', 19.94, 50.06, 'poland', 'city', 2, true],
  ['Poznan', 16.93, 52.41, 'poland', 'castle', 1],
  ['Wroclaw', 17.04, 51.11, 'poland', 'castle', 1],
  ['Kiev', 30.52, 50.45, 'rus', 'city', 3, true],
  ['Novgorod', 31.27, 58.52, 'rus', 'city', 2],
  ['Smolensk', 32.05, 54.78, 'rus', 'castle', 1],
  ['Chernigov', 31.29, 51.49, 'rus', 'castle', 1],
  ['Halych', 24.73, 49.12, 'rus', 'castle', 1],
  ['Vladimir', 40.4, 56.13, 'rus', 'castle', 1],
  ['Polotsk', 28.8, 55.49, 'rebels', 'castle', 1, false, 'rus'],
  ['Sarkel', 39.7, 47.2, 'rebels', 'castle', 1, false, 'turk'],
  ['Riga', 24.1, 56.95, 'rebels', 'castle', 1, false, 'east'],
  ['Vilnius', 25.28, 54.69, 'rebels', 'castle', 1, false, 'east'],
  ['Truso', 20.5, 54.4, 'rebels', 'castle', 1, false, 'east'],
  ['Roskilde', 12.08, 55.64, 'denmark', 'city', 2, true],
  ['Lund', 13.19, 55.7, 'denmark', 'castle', 1],
  ['Aarhus', 10.2, 56.15, 'denmark', 'castle', 1],
  ['Oslo', 10.75, 59.91, 'rebels', 'castle', 1, false, 'north'],
  ['Bergen', 5.32, 60.39, 'rebels', 'castle', 1, false, 'north'],
  ['Uppsala', 17.64, 59.86, 'rebels', 'castle', 1, false, 'north'],
];

// historical wars at the start
export const WARS = [
  ['jerusalem', 'fatimids'], ['jerusalem', 'seljuks'], ['castile', 'almoravids'], ['byzantium', 'seljuks'],
  ['aragon', 'almoravids'], ['fatimids', 'seljuks'],
];

// mountain ranges as lon/lat polylines with peak height
export const RIDGES = [
  [3.2, [[-1.8, 43.1], [0, 42.7], [1.5, 42.6], [2.8, 42.4]]], // Pyrenees
  [3.4, [[5.9, 44.2], [6.9, 45.8], [8.0, 46.4], [10.0, 46.5], [12.0, 47.0], [14.0, 47.2], [15.8, 47.6]]], // Alps
  [2.2, [[9.0, 44.4], [11.0, 44.0], [13.0, 42.8], [14.5, 41.5], [16.0, 40.0], [16.2, 38.6]]], // Apennines
  [2.4, [[17.8, 49.2], [20.0, 49.4], [22.5, 48.8], [24.5, 47.8], [26.0, 46.2], [25.0, 45.5], [22.5, 45.3]]], // Carpathians
  [2.2, [[15.0, 45.5], [17.5, 44.0], [19.5, 42.6], [21.0, 41.0]]], // Dinarides
  [2.0, [[22.5, 43.0], [24.5, 42.8], [26.5, 42.7]]], // Balkan range
  [3.6, [[37.5, 44.6], [40.5, 43.5], [43.5, 42.6], [46.5, 41.5], [49.0, 40.5]]], // Caucasus
  [2.8, [[29.5, 36.5], [32.0, 36.6], [34.5, 37.2], [37.0, 37.8], [40.0, 38.5], [43.0, 38.4]]], // Taurus
  [2.4, [[33.0, 41.2], [36.5, 40.8], [40.0, 40.6], [42.0, 40.6]]], // Pontic
  [3.0, [[44.5, 37.8], [46.5, 35.5], [48.5, 33.5], [51.0, 31.0], [53.5, 29.0]]], // Zagros
  [2.2, [[50.0, 36.6], [53.0, 36.3], [56.0, 37.0]]], // Alborz
  [3.0, [[-9.0, 30.5], [-6.5, 31.5], [-4.5, 32.7], [-2.0, 33.5], [1.0, 34.6], [4.0, 35.5], [7.0, 35.6], [9.0, 35.8]]], // Atlas
  [1.8, [[35.6, 31.0], [35.9, 33.5], [36.2, 35.0]]], // Lebanon
  [2.0, [[37.0, 28.5], [38.5, 25.0], [40.0, 21.5]]], // Hejaz
  [2.4, [[6.0, 59.0], [8.0, 61.0], [10.0, 62.5], [13.0, 64.0]]], // Scandinavian
  [1.6, [[-4.8, 56.5], [-4.0, 57.2], [-5.0, 57.8]]], // Highlands
  [1.8, [[-6.5, 40.4], [-4.0, 40.6], [-2.5, 41.0]]], // Spanish central range
  [2.0, [[-3.8, 37.0], [-3.0, 37.1]]], // Sierra Nevada
  [1.4, [[2.5, 45.0], [3.0, 45.6]]], // Massif Central
];

// sea crossings armies can make without ships
export const STRAITS = [
  [[28.98, 41.06], [29.07, 41.0]], // Bosporus
  [[26.4, 40.2], [26.5, 40.05]], // Dardanelles
  [[15.6, 38.25], [15.66, 38.12]], // Messina
  [[-5.6, 36.0], [-5.55, 35.85]], // Gibraltar
  [[12.6, 56.0], [12.75, 55.95]], // Oresund
  [[36.4, 45.3], [36.6, 45.25]], // Kerch
];

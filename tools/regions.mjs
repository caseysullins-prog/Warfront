// Region plan (HANDOFF.md appendix A). Shared by the map build and the game.
// key: [name, lon, lat]
export const REGIONS = {
  use: ['US East Coast', -77, 39], usm: ['US Midwest', -93, 41], tex: ['Texas', -99, 31],
  usw: ['US West Coast', -120, 38], ala: ['Alaska', -152, 64], cnw: ['Western Canada', -118, 56],
  cne: ['Eastern Canada', -75, 50], mex: ['Mexico', -102, 23], cam: ['Central America', -86, 14],
  col: ['Colombia & Venezuela', -70, 6], per: ['Peru & Andes', -75, -10], bra: ['Brazil', -50, -10],
  arg: ['Argentina & Chile', -66, -34],
  uk: ['United Kingdom', -2, 53], fra: ['France', 2, 47], ibe: ['Spain & Portugal', -4, 40],
  ger: ['Germany & Benelux', 10, 51], ita: ['Italy', 12, 43], bal: ['Balkans', 22, 43],
  sca: ['Scandinavia', 15, 62], pol: ['Poland & Baltics', 21, 53], ukr: ['Ukraine', 31, 49],
  tur: ['Turkey', 35, 39],
  mos: ['Moscow', 38, 56], vol: ['Volga & Urals', 55, 56], sib: ['Siberia', 90, 62],
  rfe: ['Russian Far East', 140, 62], kaz: ['Kazakhstan', 67, 48], mng: ['Mongolia', 103, 46],
  lev: ['Levant & Iraq', 40, 33], irn: ['Iran', 54, 32], sau: ['Saudi Arabia & Gulf', 45, 24],
  maf: ['Morocco & Algeria', 0, 30], egy: ['Egypt & Libya', 22, 27], sah: ['Sahel & Nigeria', 8, 13],
  eth: ['Ethiopia & Kenya', 40, 5], con: ['Congo Basin', 22, -3], saf: ['Southern Africa', 25, -25],
  afp: ['Pakistan & Afghanistan', 67, 31], ind: ['India', 78, 21], chn: ['Northern China', 114, 37],
  chs: ['Southern China', 110, 26], kor: ['Korea', 127, 37], jpn: ['Japan', 138, 37],
  sea: ['Southeast Asia', 102, 15], phl: ['Philippines', 122, 12], ins: ['Indonesia', 113, -2],
  aus: ['Australia', 134, -25],
};

// Countries split between several regions (Voronoi of the region centers).
export const SPLIT = {
  'United States of America': ['use', 'usm', 'tex', 'usw', 'ala'],
  Canada: ['cnw', 'cne'], Russia: ['mos', 'vol', 'sib', 'rfe'], China: ['chn', 'chs'],
};

const G = {
  cne: 'Greenland',
  cam: 'Guatemala|Belize|Honduras|El Salvador|Nicaragua|Costa Rica|Panama|Cuba|Haiti|Dominican Rep.|Jamaica|Bahamas|Puerto Rico|Trinidad and Tobago',
  mex: 'Mexico', col: 'Colombia|Venezuela|Guyana|Suriname|Ecuador', per: 'Peru|Bolivia', bra: 'Brazil',
  arg: 'Argentina|Chile|Uruguay|Paraguay|Falkland Is.',
  uk: 'United Kingdom|Ireland', fra: 'France', ibe: 'Spain|Portugal',
  ger: 'Germany|Belgium|Netherlands|Luxembourg|Switzerland|Austria|Czechia', ita: 'Italy',
  bal: 'Slovenia|Croatia|Bosnia and Herz.|Serbia|Montenegro|Kosovo|Albania|Macedonia|Greece|Bulgaria|Romania|Hungary|Moldova',
  sca: 'Norway|Sweden|Finland|Denmark|Iceland', pol: 'Poland|Lithuania|Latvia|Estonia|Belarus|Slovakia',
  ukr: 'Ukraine', tur: 'Turkey|Cyprus|N. Cyprus|Georgia|Armenia|Azerbaijan',
  kaz: 'Kazakhstan|Uzbekistan|Turkmenistan|Kyrgyzstan|Tajikistan', mng: 'Mongolia',
  lev: 'Syria|Lebanon|Israel|Palestine|Jordan|Iraq', irn: 'Iran',
  sau: 'Saudi Arabia|Yemen|Oman|United Arab Emirates|Qatar|Kuwait',
  maf: 'Morocco|W. Sahara|Algeria|Tunisia', egy: 'Egypt|Libya',
  sah: 'Mauritania|Mali|Niger|Chad|Burkina Faso|Senegal|Gambia|Guinea-Bissau|Guinea|Sierra Leone|Liberia|Côte d\'Ivoire|Ghana|Togo|Benin|Nigeria',
  eth: 'Sudan|S. Sudan|Ethiopia|Eritrea|Djibouti|Somalia|Somaliland|Kenya|Uganda|Tanzania|Rwanda|Burundi',
  con: 'Cameroon|Central African Rep.|Eq. Guinea|Gabon|Congo|Dem. Rep. Congo|Angola|Zambia',
  saf: 'South Africa|Namibia|Botswana|Zimbabwe|Mozambique|Malawi|Lesotho|eSwatini|Madagascar',
  afp: 'Afghanistan|Pakistan', ind: 'India|Nepal|Bhutan|Bangladesh|Sri Lanka', chs: 'Taiwan',
  kor: 'North Korea|South Korea', jpn: 'Japan', sea: 'Myanmar|Thailand|Laos|Vietnam|Cambodia',
  phl: 'Philippines', ins: 'Indonesia|Malaysia|Brunei|Timor-Leste|Papua New Guinea',
  aus: 'Australia|New Zealand|Solomon Is.|Vanuatu|New Caledonia|Fiji',
};
export const COUNTRY = {};
for (const k in G) for (const n of G[k].split('|')) COUNTRY[n] = k;
export const DROP = new Set(['Antarctica', 'Fr. S. Antarctic Lands']);
// Keep only the home part of countries with far-away territories: [lonMin, lonMax]
export const HOME = { France: [-10, 20], Norway: [0, 35], Netherlands: [0, 10] };

export const SEA = 'use-uk uk-fra uk-sca ala-rfe jpn-kor jpn-rfe bra-sah ins-aus phl-chs usw-jpn ibe-maf ita-maf ita-egy egy-sau sau-eth phl-ins cne-uk sca-pol cam-col'
  .split(' ').map(s => s.split('-'));

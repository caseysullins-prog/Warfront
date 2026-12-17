// Faction battle art (art/tac/<id>/*.webp, north-facing). Loaded lazily, so a battle fetches only the armies it shows;
// until an image is ready (or if it fails) the renderer keeps drawing its own code-made units.
const C = {};
const ID = a => a === 'ru' ? 'ip' : a;
function img(a, f) {
  const k = ID(a) + '/' + f; let i = C[k];
  if (!i) { i = C[k] = new Image(); i.ok = 0; i.onload = () => { i.ok = 1; }; i.src = 'art/tac/' + k + '.webp'; }
  return i.ok ? i : null;
}
const sized = (i, s) => { i.w = i.naturalWidth * s; i.h = i.naturalHeight * s; return i; };
// tank / IFV pieces share a 384 px square, pivot at its centre: [hull centre x, y, hull length, muzzle y] in source px
const ANC = { us: { tank: [192.5, 195.5, 245, 19], ifv: [193, 197.5, 255, 46] }, ip: { tank: [192.5, 199, 240, 20], ifv: [188.5, 203, 246, 33] },
  euro: { tank: [191.5, 187.5, 221, 25], ifv: [195, 207, 208, 72] }, east: { tank: [191, 194, 218, 32], ifv: [193, 193, 204, 69] },
  gulf: { tank: [191.5, 195.5, 225, 38], ifv: [191.5, 214.5, 205, 88] }, south: { tank: [191.5, 194, 206, 41], ifv: [186, 212, 242, 142] },
  afr: { tank: [190, 198, 224, 32], ifv: [187.5, 240, 226, 110] } };
// vehicle pieces scaled so the hull is as long as the code-drawn one (model units); o = hull centre offset, mz = muzzle reach
export function vehArt(a, ifv) {
  const k = ifv ? 'ifv' : 'tank', h = img(a, k + '-hull'), t = img(a, k + '-turret'), g = img(a, k + '-gun'), an = ANC[ID(a)]?.[k];
  if (!h || !t || !g || !an) return null;
  const s = (ifv ? 27 : 32) / an[2]; [h, t, g].forEach(i => sized(i, s));
  return { h, t, g, ox: (an[0] - 192) * s, oy: (an[1] - 192) * s, mz: (192 - an[3]) * s };
}
const MAN = { r: 'rifle', mg: 'mg', at: 'at', sn: 'sniper', mo: 'mortar' };
export const manArt = (a, wp, prone) => { const i = img(a, prone ? 'prone' : MAN[wp] || 'rifle'); return i && sized(i, 0.09); };
// helicopter: 46 model units long; hub = how far forward of the image centre the main rotor sits
const HUB = { us: 0.376, ip: 0.404, euro: 0.419, east: 0.398, gulf: 0.391, south: 0.515, afr: 0.4 };
export function heliArt(a) { const i = img(a, 'heli'); return i && { i: sized(i, 46 / i.naturalHeight), hub: (0.5 - (HUB[ID(a)] ?? 0.4)) * 46 }; }
export const droneArt = a => { const i = img(a, 'drone'); return i && sized(i, 34 / i.naturalWidth); };

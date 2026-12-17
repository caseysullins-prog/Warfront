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
// Animation sheets (art/tac/anim): [cell px, frames, columns, seconds, loop]. Frames read left to right, then down.
const SH = {"us-advance":[160,16,4,0.64,1],"us-brace":[160,8,4,2.4,1],"us-fire":[160,8,4,0.24,0],"ip-advance":[160,16,4,0.64,1],"ip-brace":[160,8,4,2.4,1],"ip-fire":[160,8,4,0.24,0],"euro-advance":[160,16,4,0.64,1],"euro-brace":[160,8,4,2.4,1],"euro-fire":[160,8,4,0.24,0],"east-advance":[160,16,4,0.64,1],"east-brace":[160,8,4,2.4,1],"east-fire":[160,8,4,0.24,0],"gulf-advance":[160,16,4,0.64,1],"gulf-brace":[160,8,4,2.4,1],"gulf-fire":[160,8,4,0.24,0],"south-advance":[160,16,4,0.64,1],"south-brace":[160,8,4,2.4,1],"south-fire":[160,8,4,0.24,0],"afr-advance":[160,16,4,0.64,1],"afr-brace":[160,8,4,2.4,1],"afr-fire":[160,8,4,0.24,0],"rotor-four":[224,16,4,0.0462,1],"rotor-coaxial":[224,16,4,0.0616,1],"rotor-three":[224,16,4,0.0616,1],"rotor-five":[224,16,4,0.037,1],"impact":[160,24,6,1,0],"dust":[160,24,6,1.2,0],"flash":[160,8,4,0.15,0],"smoke":[160,24,6,2,0],"flame":[160,24,6,0.8,1],"splash":[160,24,6,0.8,0],"mg-shot":[192,16,4,0.25,0],"sniper-shot":[192,16,4,0.48,0],"at-shot":[192,16,4,0.8,0],"mortar-shot":[192,16,4,0.8,0],"prone-shot":[192,16,4,0.32,0]};
export function sheet(name) {
  const m = SH[name]; if (!m) return null; const i = img('anim', name); if (!i) return null;
  return { i, c: m[0], n: m[1], col: m[2], sec: m[3], loop: m[4] };
}
export const infSheet = (a, st) => sheet(ID(a) + '-' + st); // st: advance | brace | fire
export const ROTOR = { us: 'rotor-four', ip: 'rotor-coaxial', euro: 'rotor-four', east: 'rotor-five', gulf: 'rotor-five', south: 'rotor-three', afr: 'rotor-four' };
export const rotorSheet = a => sheet(ROTOR[ID(a)] || 'rotor-four');
// specialist shot overlays: muzzle (normalised in the static body image), flash size per 112 px of body height
export const SPEC = { mg: ['mg-shot', 0.57, 0.04, 45], sn: ['sniper-shot', 0.55, 0.04, 54], at: ['at-shot', 0.65, 0.08, 76], mo: ['mortar-shot', 0.64, 0.115, 86], prone: ['prone-shot', 0.55, 0.04, 44] };

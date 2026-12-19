// Unit icons drawn with canvas strokes: used on unit cards and on the banners above units.
export function drawIcon(ctx, kind, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s / 100, s / 100);
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const L = (pts) => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.stroke(); };
  const F = (pts) => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); };
  switch (kind) {
    case 'spear':
      L([-34, 38, 30, -26]); F([30, -26, 22, -44, 44, -40]); L([-20, 10, 0, 30]);
      break;
    case 'sword':
      L([-28, 34, 26, -20]); L([-30, 6, -6, 30]); F([26, -20, 38, -38, 20, -26]);
      L([-38, 42, -28, 34]);
      break;
    case 'axe':
      L([-30, 38, 22, -16]);
      ctx.beginPath(); ctx.moveTo(10, -30); ctx.quadraticCurveTo(42, -26, 40, 6); ctx.lineTo(20, -10); ctx.closePath(); ctx.fill();
      break;
    case 'bow':
      ctx.beginPath(); ctx.arc(-30, 0, 46, -1.05, 1.05); ctx.stroke();
      ctx.lineWidth = 3; L([-7, -40, -7, 40]); ctx.lineWidth = 6; L([-14, 0, 40, 0]); F([40, 0, 28, -8, 28, 8]);
      break;
    case 'crossbow':
      L([0, 40, 0, -30]); ctx.beginPath(); ctx.arc(0, -10, 38, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.lineWidth = 3; L([-31, -33, 0, -16, 31, -33]); ctx.lineWidth = 7; F([0, -44, -8, -30, 8, -30]);
      break;
    case 'lance':
    case 'horse':
      // horse head
      ctx.beginPath();
      ctx.moveTo(-28, 40); ctx.lineTo(-20, 0); ctx.quadraticCurveTo(-18, -30, 6, -36); ctx.lineTo(14, -46); ctx.lineTo(16, -32);
      ctx.quadraticCurveTo(34, -18, 38, 0); ctx.lineTo(30, 8); ctx.lineTo(10, -2); ctx.lineTo(10, 40); ctx.closePath(); ctx.fill();
      if (kind === 'lance') { ctx.lineWidth = 6; L([-44, 30, 44, -26]); F([44, -26, 30, -28, 38, -16]); }
      break;
    case 'banner':
      L([-26, 44, -26, -44]);
      F([-26, -40, 34, -40, 22, -22, 34, -4, -26, -4]);
      break;
  }
  ctx.restore();
}

// A heraldic flag for a unit banner: field colour, icon, and a ring for selection.
export function bannerCanvas(kind, color, color2, opts = {}) {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 128;
  const g = c.getContext('2d');
  const dim = opts.routing;
  g.fillStyle = '#2a2016'; g.fillRect(45, 0, 6, 128);
  g.beginPath(); g.moveTo(8, 8); g.lineTo(88, 8); g.lineTo(88, 82); g.lineTo(48, 104); g.lineTo(8, 82); g.closePath();
  g.fillStyle = dim ? '#77736c' : color; g.fill();
  g.lineWidth = opts.selected ? 8 : 4; g.strokeStyle = opts.selected ? '#ffd25a' : dim ? '#4a4740' : '#1a140e'; g.stroke();
  if (opts.waver) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill(); }
  drawIcon(g, kind, 48, 48, 58, dim ? '#d0ccc4' : color2);
  return c;
}

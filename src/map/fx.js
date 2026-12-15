// Map effects: attack arrows for active battles. (More action layers come in the swarm pass.)
import { G, RG } from '../core/state.js';
import { addLayer } from './mapview.js';

function arrow(cx, V, b) {
  const [, x1, y1] = RG[b.from], [, x2, y2] = RG[b.to];
  if (Math.abs(x2 - x1) > 1000) return; // wrap-around links: skip arrow
  const z = V.z, prog = 1 - b.t / b.dur;
  const mx = (x1 + x2) / 2 - (y2 - y1) * 0.2, my = (y1 + y2) / 2 + (x2 - x1) * 0.2;
  const P = s => [(1 - s) ** 2 * x1 + 2 * (1 - s) * s * mx + s * s * x2, (1 - s) ** 2 * y1 + 2 * (1 - s) * s * my + s * s * y2];
  const end = 0.25 + 0.6 * prog, col = b.side === 'A' ? '74,144,226' : '224,81,59';
  cx.lineCap = 'round';
  cx.strokeStyle = `rgba(${col},.85)`; cx.lineWidth = 7 / z; cx.beginPath();
  for (let i = 0; i <= 20; i++) { const [x, y] = P(end * i / 20); i ? cx.lineTo(x, y) : cx.moveTo(x, y); }
  cx.stroke();
  const [hx, hy] = P(end), [px, py] = P(end - 0.03), a = Math.atan2(hy - py, hx - px), s = 14 / z;
  cx.fillStyle = `rgb(${col})`; cx.strokeStyle = 'rgba(10,14,9,.8)'; cx.lineWidth = 1.5 / z; cx.beginPath();
  cx.moveTo(hx + Math.cos(a) * s, hy + Math.sin(a) * s);
  cx.lineTo(hx + Math.cos(a + 2.4) * s, hy + Math.sin(a + 2.4) * s);
  cx.lineTo(hx + Math.cos(a - 2.4) * s, hy + Math.sin(a - 2.4) * s);
  cx.closePath(); cx.fill(); cx.stroke();
}

export function initFx() {
  addLayer((cx, V) => { for (const b of G.B) if (b.from) arrow(cx, V, b); });
}
